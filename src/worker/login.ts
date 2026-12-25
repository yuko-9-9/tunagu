// お試し環境のログイン（wrangler.jsonc の env.demo。vars の LOGIN_MODE が "password"・"box"・"open" のときだけ使う）
//   本番は入口の Cloudflare Access で入るが、お試し環境は Access を使わず、管理画面で発行した ID とパスワードで入る
//   - アカウント・ログイン中の印（セッション）・失敗の回数は Boards（Durable Object）に持つ（boards.ts）
//   - パスワードは、発行するときにこちらで作る（ランダムの16文字）。人が決めた短いパスワードは使わないので、保存は SHA-256（塩つき）で足りる
//   - 最初の管理者だけは、シークレットの DEMO_ADMIN_ID・DEMO_ADMIN_PASSWORD で入る（npx wrangler secret put … --env demo）
//   - 印はクッキー tg_s（HttpOnly・Secure・SameSite=Lax）。ほかのサイトからの書きかえは、Origin を見て断る
//   - 同じ ID で5回まちがえると15分、同じ所から20回まちがえると15分、入れない
import type { Boards } from "./boards"; // 型だけ（boards.ts もこのファイルを読むので、中身は読まない）
import { userIdOf, type Me } from "./shared";

type LoginEnv = { LOGIN_MODE?: string; AUDIT?: string; DEMO_ADMIN_ID?: string; DEMO_ADMIN_PASSWORD?: string };
//   "box"（デモ版。demo.ts）は、入ったあと来た人ごとの箱になる。"open" は、管理者だけが /login から入る
export const isPasswordMode = (env: unknown): boolean => ["password", "box", "open"].includes(String((env as LoginEnv).LOGIN_MODE || ""));
export const auditOn = (env: unknown): boolean => String((env as LoginEnv).AUDIT || "") === "1";
export const COOKIE = "tg_s";
export const SESSION_DAYS = 7;
export const LOGIN_RE = /^[a-z0-9][a-z0-9._-]{1,31}$/; // ID：小文字の英数字と . _ -（2〜32文字）

export async function sha256(s: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const rand = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));
export const randomToken = (): string => btoa(String.fromCharCode(...rand(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
// 発行するパスワード：まぎらわしい字（0 O 1 l I）を入れない56種類から16文字（約93ビット）。読みやすいよう4文字ずつ - でつなぐ
const PW_CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newPassword(): string {
  const out: string[] = [];
  while (out.length < 16) for (const b of rand(32)) { if (b < 224 && out.length < 16) out.push(PW_CHARS[b % 56]); } // 224 = 56×4（かたよりを出さない）
  return out.join("").replace(/(.{4})(?=.)/g, "$1-");
}
export const normPw = (s: string): string => String(s || "").replace(/[\s-]/g, "");
export const newSalt = (): string => [...rand(16)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const pwHash = (salt: string, pw: string): Promise<string> => sha256(salt + ":" + normPw(pw));
// 長さで答えが変わらない比べ方
export function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function cookieOf(request: Request): string {
  const m = (request.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? m[1] : "";
}
const secure = (url: URL) => (url.protocol === "https:" ? "; Secure" : "");
export const setCookie = (token: string, url: URL): string => `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure(url)}`;
export const clearCookie = (url: URL): string => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(url)}`;

// 今のリクエストの人（クッキーの印から）。ID がそのまま email の代わり（人の id もそこから作る）
export async function whoAmIPassword(request: Request, registry: DurableObjectStub<Boards>, env: unknown): Promise<Me | null> {
  const token = cookieOf(request); if (!token) return null;
  const s = await registry.sessionOf(await sha256(token), String((env as LoginEnv).DEMO_ADMIN_ID || "").trim().toLowerCase()); // /login と同じ形にそろえる（前後の空白は外す）
  if (!s) return null;
  return { id: await userIdOf(s.login), email: s.login, idpName: s.name || "", admin: s.admin, login: s.login };
}

// ほかのサイトから送られた書きかえを断る（Origin がこのページと違うとき）
export function crossSite(request: Request, url: URL): boolean {
  const o = request.headers.get("origin");
  return !!o && o !== url.origin && (request.method !== "GET" || request.headers.get("upgrade") === "websocket");
}

// 戻り先（このサイトの中の道だけ）
// ログインしていなくても返すファイル（アイコンだけ。ログインの画面のタブにも出すため）
export const PUBLIC_FILES = ["/favicon.ico", "/favicon.svg", "/apple-touch-icon.png"];
export const safeNext = (s: string | null | undefined): string => (s && /^\/(?!\/)[^\s\\]*$/.test(s) && !s.startsWith("/login") ? s : "/");

// ログインの画面（外のファイルを読まない、これだけで完結する HTML）
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function loginPage(opts: { next: string; error?: string; audit: boolean; demo?: boolean; id?: string }): Response {
  const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>ログイン - Tunagu お試し環境</title>
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f4f6;color:#15171c;font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN",system-ui,sans-serif;font-size:14px;line-height:1.7;padding:20px}
.box{width:min(400px,100%);background:#fff;border:1px solid #e4e6eb;border-radius:16px;padding:28px 26px 24px;box-shadow:0 10px 30px rgba(16,18,27,.08)}
h1{font-size:20px;margin:0;letter-spacing:.04em;display:flex;align-items:center;gap:10px}h1 img{width:28px;height:28px;display:block}.sub{color:#5c6270;font-size:12.5px;margin:2px 0 18px}
label{display:block;font-size:12.5px;font-weight:700;margin:12px 0 4px}
input{width:100%;font:inherit;font-size:15px;padding:10px 12px;border:1px solid #cfd3da;border-radius:10px;background:#fff}
input:focus{outline:3px solid #3b4fd8;outline-offset:1px;border-color:#3b4fd8}
button{margin-top:18px;width:100%;font:inherit;font-weight:700;font-size:14.5px;padding:11px;border-radius:10px;border:0;background:#15171c;color:#fff;cursor:pointer}
button:hover{background:#333}.err{background:#fdecea;color:#a12a1f;border-radius:10px;padding:8px 12px;font-size:13px;margin:0 0 6px}
.note{color:#5c6270;font-size:12px;margin:16px 0 0;border-top:1px solid #e4e6eb;padding-top:12px}
</style></head><body>
<form class="box" method="post" action="/login">
<h1><img src="/favicon.svg" alt="">Tunagu</h1><p class="sub">${opts.demo ? "デモ版。お渡しした ID とパスワードで入れます" : "お試し環境"}</p>
${opts.error ? `<p class="err" role="alert">${esc(opts.error)}</p>` : ""}
<input type="hidden" name="next" value="${esc(opts.next)}">
<label for="id">ID</label><input id="id" name="id" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(opts.id || "")}"${opts.id ? "" : " autofocus"}>
<label for="pw">パスワード</label><input id="pw" name="password" type="password" autocomplete="current-password" required${opts.id ? " autofocus" : ""}>
<button type="submit">ログイン</button>
${opts.demo ? `<p class="note">だれがいつログインしたかを記録しています。図は、始めてから3日で自動で消えます。</p>` : opts.audit ? `<p class="note">このお試し環境では、改善のため、いつ・どの図で・何をしたかを記録しています。</p>` : ""}
</form></body></html>`;
  return new Response(html, { status: opts.error ? 401 : 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY" } });
}

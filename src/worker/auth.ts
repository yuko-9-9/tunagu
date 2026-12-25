// だれのリクエストかを確かめる・管理者か・Board に渡すときのヘッダー
import { peek, teamOf, tokenOf, verifyAccess } from "./access";
import { userIdOf, type Me } from "./shared";

// 管理者のメール（シークレット ADMIN_EMAILS。カンマ・空白区切り）
export function adminsOf(env: Env): string[] {
  return String((env as { ADMIN_EMAILS?: string }).ADMIN_EMAILS || "").toLowerCase().split(/[\s,;]+/).filter(Boolean);
}

// 今のリクエストの人。Cloudflare Access のログイン証明（JWT）を確かめて、そのメールを使う（access.ts）。
//   ctx.access は、静的ファイルを配る Worker には渡ってこない（Cloudflare の説明）ので、ヘッダーの証明を自分で確かめる。
//   手元で試すときだけ（.dev.vars の ALLOW_NO_ACCESS=1）?as=メール で人を切りかえられる
export async function whoAmI(request: Request, env: Env, ctx: unknown, url: URL): Promise<Me | null> {
  const ev = env as Env & { ALLOW_NO_ACCESS?: string; DEV_EMAIL?: string }; // 手元で試すときだけ（.dev.vars）
  let email: string | null = null, idpName = "";
  try {
    const v = await verifyAccess(tokenOf(request), env);
    if (v) { email = v.email; idpName = v.name; }
  } catch (_) {}
  if (!email) {
    try {
      const access = (ctx as { access?: { getIdentity?: () => Promise<{ email?: string; name?: string } | null> } } | undefined)?.access;
      if (access && typeof access.getIdentity === "function") {
        const idt = await access.getIdentity();
        if (idt && idt.email) { email = idt.email; idpName = idt.name || ""; }
      }
    } catch (_) {}
  }
  if (!email && ev.ALLOW_NO_ACCESS === "1") email = url.searchParams.get("as") || ev.DEV_EMAIL || "dev@example.com";
  if (!email) return null;
  const e = email.toLowerCase();
  return { id: await userIdOf(e), email: e, idpName, admin: adminsOf(env).includes(e) };
}

// ログインを確かめられなかったときの説明（設定がまだなら、何を入れればよいかも出す）
export function loginHelp(request: Request, env: Env): string {
  const token = tokenOf(request);
  if (!token) return "ログインを確かめられませんでした。入口の Cloudflare Access がまだ有効になっていないようです（README の手順5）";
  const team = teamOf(env.ACCESS_TEAM_DOMAIN), aud = String(env.ACCESS_AUD || "").trim();
  const seen = peek(token);
  const hint = seen ? `\n\nこのアプリに届いたログイン証明：\n  ACCESS_TEAM_DOMAIN = ${seen.team}\n  ACCESS_AUD = ${seen.aud.join(" / ")}` : "";
  if (!team || !aud) return "Cloudflare Access のログインは届いていますが、アプリの設定（wrangler.jsonc の vars の ACCESS_TEAM_DOMAIN と ACCESS_AUD）がまだです。下の値を入れて、もう一度 npm run deploy してください（README の手順5）" + hint;
  return "ログイン証明を確かめられませんでした。wrangler.jsonc の ACCESS_TEAM_DOMAIN・ACCESS_AUD が、下の値と合っているか見てください。合っているなら、いったんログインし直してください" + hint;
}

// 図へのリクエストを Board に渡すときのヘッダー。x-er-* は画面からは受け取らない（ここで付けたものだけ使う）
//   x-er-user：だれか／x-er-admin：管理者／x-er-quiet：管理者が、ふだん見られない図を開いている（ほかの人に出さない）
//   x-er-board：図の id（操作の記録で、どの図を直したかを残すため。同時に直す接続のときだけ）
//   x-er-box・x-er-ip：デモ版の箱の番号と IP（使った量を数えるため。demo.ts）
export function fwd(request: Request, me: Me, quiet: boolean, board = "", demo?: { box: string; ip: string } | null): Request {
  const h = new Headers(request.headers);
  for (const k of [...h.keys()]) if (k.toLowerCase().startsWith("x-er-")) h.delete(k);
  h.set("x-er-user", me.id);
  if (board) h.set("x-er-board", board);
  if (demo) { h.set("x-er-box", demo.box); h.set("x-er-ip", demo.ip); }
  if (me.admin) h.set("x-er-admin", "1");
  if (quiet) h.set("x-er-quiet", "1");
  return new Request(request, { headers: h });
}

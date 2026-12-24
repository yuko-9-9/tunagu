// Tunagu の裏側（Cloudflare Worker ＋ Durable Object）。道の振り分けは Hono（https://hono.dev）
//   /                       図の一覧（index.html。Svelte の画面：src/client/list）
//   /admin                  管理画面（admin.html。Svelte の画面：src/client/admin。管理者だけ。ほかの人には 404）
//   /b/<id>                 図の画面（ER図は editor.html（元は src/screens/er）、カンバンは kanban.html（元は src/screens/kanban）、
//                           フローチャート・付箋ボード・画面遷移図・自由ボードは flow.html（元は src/screens/flow）。種類は window.__flowKind で渡す）
//   /api/boards             図の一覧を返す（GET）／図を作る（POST { name, type, scope, share, emails }。type は TYPES のどれか）
//   公開範囲（scope）：みんな（all）／選んだ人だけ（some）／自分だけ（me）。変えられるのは図を作った人だけ（管理者はどの図も）。
//     見られない人には、一覧にも出ず、開けない（404）。中身・同時に直す接続・書き出し・履歴・画像も同じ決まりで止める
//   /api/boards/<id>        名前・種類・公開範囲を変える（PATCH { name, type, scope, share, emails }。前からの private: true/false も使える）／図を消す（DELETE）
//   /api/boards/<id>/share  公開範囲と、見られる人の一覧（GET）
//   /api/boards/<id>/mark   自分のお気に入り・一覧の先頭に固定（PUT { fav?, pin? }。人ごと。お気に入りの図は、外すまで自分では消せない）
//   /api/directory          一度ログインしたことのある人の一覧（「選んだ人だけ」で人を選ぶため）
//   /api/b/<id>/ws          図の画面とつなぎっぱなしにする通り道（WebSocket）。変更をみんなに配る
//   /api/b/<id>/export      図の中身を JSON で書き出す（図に置いている画像も入れる）
//   /api/b/<id>/import      図の中身を JSON で入れ直す（今ある中身は置きかわる。その前の中身は履歴に自動で残す）
//   /api/b/<id>/img         図に貼る画像を保存する（POST。中身は画像そのもの）→ { id }
//   /api/b/<id>/img/<画像>  画像を返す（GET）
//   /api/b/<id>/history     変更の履歴：一覧（GET）／版を残す（POST { label, auto, h, data }）
//   /api/b/<id>/history/<版> その版の中身（GET）／消す（DELETE）
//   /api/me                 自分のアカウント（GET）／名前とアイコンを変える（PUT { name, icon }）
//   /api/people?ids=a,b     ほかの人の名前とアイコン
//   /api/admin/boards       管理画面の中身（GET。管理者だけ）
//   お試し環境（wrangler.jsonc の env.demo。npm run deploy:demo → Worker「tunagu-demo」。図・人・記録は本番と別）だけ：
//   /login・/logout         ID とパスワードで入る・出る（src/worker/login.ts。入口の Cloudflare Access は使わない）
//   /api/admin/accounts     アカウントの一覧（GET）／発行（POST { login, name, admin, expires }）→ パスワードを1回だけ返す
//   /api/admin/accounts/<ID> 止める・戻す・期限・パスワードを作り直す（PATCH）／消す（DELETE）
//   /api/admin/audit        操作の記録（GET ?from&to&person&board&act。&format=csv で CSV）。AUDIT が "1" のときだけ記録する
//   デモ版（LOGIN_MODE が "box" か "open"。demo.ts・guard.ts）だけ：管理者でない人は、来た人ごとの箱（見本の図。3日で消える）に入る
//   /stop?why=…             使いすぎて止めたとき・箱がなくなったときの画面
//   /demo/restart           最初からやり直す（POST。今の箱を消す）
//   /api/admin/demo         デモ版の利用状況・止めている IP（GET）／止めるのをやめる（DELETE ?k=）
//   管理者：シークレット ADMIN_EMAILS（メールをカンマ区切り）に入っている人。どの図も見られて、公開範囲・名前を変えられる。
//     ふだん見られない図を開いたときは、ほかの人の「今見ている人」に出さず、カンバンの担当の候補（members）や開いたときの自動の履歴にも残さない
// ログインは入口の Cloudflare Access。メールアドレスで本人を確かめ、名前とアイコンはこのアプリで登録する
import { Hono, type Context } from "hono";
import { fwd, loginHelp, whoAmI } from "./auth";
import { LOGIN_RE, PUBLIC_FILES, auditOn, clearCookie, cookieOf, crossSite, isPasswordMode, loginPage, randomToken, safeNext, setCookie, sha256, whoAmIPassword } from "./login";
import { LIMITS, PERSONAS, DEMO_DAYS, boxCookie, boxName, boxOf, burnBox, gate, guardOf, ipKey, isBot, isDemo, isOpen, knownBox, personaOf, sampleOf, stopPage, stopStatus, stopUrl, type Why } from "./demo";
import { Guard } from "./guard";
import { Boards } from "./boards";
import { Board } from "./board";
import { EMAIL_RE, FLOW_FAMILY, ID_RE, IMG_ID_RE, IMG_MAX, IMG_TYPES, PAGE_OF, PERSON_RE, SHARE_MAX, isScope, isType, text, userIdOf, type Me, type Scope, type ShareEntry } from "./shared";
import type { AuditRow, MarkIn } from "../shared/types";
import { ACT_NAMES } from "../shared/acts";

export { Boards, Board, Guard }; // Durable Object（wrangler.jsonc の durable_objects）

type App = { Bindings: Env; Variables: { me: Me; demo: { box: string; ip: string } | null; registry: DurableObjectStub<Boards> } };
type C = Context<App>;
const app = new Hono<App>();

// 画面から届いた { scope, share, emails }（または前からの { private }）を、保存する形 { scope, entries: [[人の id, メール]] } にする
type ScopeIn = { scope?: unknown; private?: unknown; share?: unknown; emails?: unknown };
async function scopeFrom(body: ScopeIn | null): Promise<{ scope: Scope; entries: ShareEntry[] } | { error: string } | null> {
  if (!body || typeof body !== "object") return null;
  let scope: Scope | null = isScope(body.scope) ? body.scope : null;
  if (!scope && body.private !== undefined) scope = body.private ? "me" : "all";
  if (!scope) return null;
  const entries = new Map<string, string>();
  if (scope === "some") {
    for (const id of Array.isArray(body.share) ? body.share : []) if (typeof id === "string" && PERSON_RE.test(id)) entries.set(id, "");
    for (const e0 of Array.isArray(body.emails) ? body.emails : []) {
      const e = String(e0 || "").trim().toLowerCase();
      if (!EMAIL_RE.test(e) || e.length > 200) continue;
      const id = await userIdOf(e); if (!entries.has(id)) entries.set(id, e);
    }
  }
  if (entries.size > SHARE_MAX) return { error: `選べるのは ${SHARE_MAX} 人までです` };
  return { scope, entries: [...entries] };
}

// 図を見られるか（管理者は、図があればいつも見られる）／ふだんは見られない図を管理者が開いているか
const see = async (c: C, id: string): Promise<boolean> => { const me = c.get("me"), r = c.get("registry"); return ID_RE.test(id) && (me.admin ? await r.has(id) : await r.canSee(id, me.id)); };
const quietOf = async (c: C, id: string): Promise<boolean> => c.get("me").admin && !(await c.get("registry").canSee(id, c.get("me").id));
const notAllowed = () => text("使えない操作です", 405);
// 静的ファイル（画面の HTML）を、ブラウザに残さない形で返す（中身が変わるので、If-None-Match を渡さず条件なしで取る）
async function page(c: C, path: string): Promise<Response> {
  const asset = await c.env.ASSETS.fetch(new Request(new URL(path, c.req.url), { method: "GET" }));
  if (!asset.ok) return asset;
  const res = new Response(asset.body, asset); res.headers.delete("etag"); res.headers.set("cache-control", "no-store");
  return res;
}

// 操作の記録（お試し環境。AUDIT が "1" のときだけ。返事を待たせないよう、裏で書く）
const logA = (c: C, act: string, board = "", detail = "", ip = "") => {
  if (!auditOn(c.env) || c.get("demo")) return; // デモ版の来た人の箱は記録しない（3日で消えるため）
  const p = c.get("registry").audit(c.get("me") ? c.get("me").id : "", act, board, detail, ip);
  try { c.executionCtx.waitUntil(p); } catch (_) { /* 手元のテストなど */ }
};
const ipOf = (c: C) => c.req.header("cf-connecting-ip") || "";

// ---- デモ版（demo.ts）：どの道より先に、使いすぎていないかを確かめる ----
//   止めるときは、画面なら /stop へ、API なら x-tg-stop に /stop の道を入れて返す（画面が移る）
const stopped = (c: C, why: Why) => {
  const p = new URL(c.req.url).pathname;
  if (!p.startsWith("/api/")) return why === "gone" && c.req.method === "GET" ? new Response(null, { status: 302, headers: { location: "/", "cache-control": "no-store" } }) : stopPage(why);
  return new Response("デモを続けられません（" + stopUrl(why) + "）", { status: stopStatus(why), headers: { "content-type": "text/plain; charset=utf-8", "x-tg-stop": stopUrl(why), "cache-control": "no-store" } });
};
app.use("*", async (c, next) => {
  c.set("demo", null);
  if (!isDemo(c.env)) return next();
  const path = new URL(c.req.url).pathname;
  if (PUBLIC_FILES.includes(path)) return next();
  let why: Why;
  try { why = await gate(c.env, ipKey(c.req.raw)); } catch (e) { console.error(e); why = "day"; } // 門番に聞けない＝無料枠を使い切ったとき。通さない
  if (why) return stopped(c, why);
  await next();
  if (c.res.status !== 101) c.header("x-robots-tag", "noindex"); // 検索には出さない
});
app.get("/stop", (c) => (isDemo(c.env) ? stopPage(new URL(c.req.url).searchParams.get("why")) : text("見つかりません", 404)));
// 最初からやり直す：今の箱を消して、一覧へ（新しい箱は一覧を開いたときに作る）
app.post("/demo/restart", async (c) => {
  if (!isDemo(c.env)) return text("見つかりません", 404);
  const url = new URL(c.req.url), box = boxOf(c.req.raw);
  if (crossSite(c.req.raw, url)) return text("このページからは送れません", 403);
  if (await knownBox(c.env, box)) await burnBox(c.env, box);
  return new Response(null, { status: 303, headers: { location: "/", "set-cookie": boxCookie("", url), "cache-control": "no-store" } });
});
// 来た人ごとの箱に入る。だめなら、返す答え。login：渡した ID で入った人の ID
async function enterBox(c: C, url: URL, login?: string): Promise<Response | null> {
  const path = url.pathname, req = c.req.raw, ip = ipKey(req);
  let box = boxOf(req);
  if (!(await knownBox(c.env, box))) {
    if ((path !== "/" && path !== "/index.html") || req.method !== "GET") return stopped(c, "gone"); // 新しい箱を作るのは、一覧の画面を開いたときだけ
    const res = await page(c, "/");
    if (isBot(req)) return res;
    const r = await guardOf(c.env).mint(ip);
    if (!r.box) return stopped(c, r.why);
    box = r.box; res.headers.append("set-cookie", boxCookie(box, url));
    return res;
  }
  if (path === "/" || path === "/index.html") return page(c, "/");
  const registry = c.env.BOARDS.getByName(boxName(box)), board = (path.match(/^\/(?:b|api\/b|api\/boards)\/([A-Za-z0-9_-]{1,64})(?:\/|$)/) || [])[1] || "";
  const seed = await registry.enter(board);
  if (seed) await c.env.BOARD.getByName(board).fill(await sampleOf(seed.type, seed.name));
  if (path.startsWith("/api/") && !["GET", "HEAD"].includes(req.method) && !path.startsWith("/api/b/")) { // 図の中身（/api/b/）は Board が数える
    const why = await registry.spend({ w: 1, b: Number(req.headers.get("content-length") || 0) });
    if (why) return stopped(c, why);
    if (path === "/api/boards" && (await registry.count()) >= LIMITS.boards) return text(`デモ版で作れる図は ${LIMITS.boards} 個までです。使わない図を消してから作ってください`, 400);
  }
  c.set("registry", registry); c.set("demo", { box, ip }); c.set("me", { ...(await personaOf(url)), ...(login ? { login } : {}) });
  return null;
}

// ---- お試し環境のログイン（/login・/logout。ログインの確かめより先に受ける） ----
app.on(["GET", "POST"], "/login", async (c) => {
  if (!isPasswordMode(c.env)) return text("見つかりません", 404);
  const url = new URL(c.req.url), registry = c.env.BOARDS.getByName("all"), audit = auditOn(c.env);
  c.set("registry", registry);
  if (c.req.method === "GET") return loginPage({ next: safeNext(url.searchParams.get("next")), audit, demo: isDemo(c.env) });
  if (crossSite(c.req.raw, url)) return text("このページからは送れません", 403);
  const f = await c.req.formData().catch(() => null);
  const login = String((f && f.get("id")) || "").trim().toLowerCase(), password = String((f && f.get("password")) || ""), next = safeNext(String((f && f.get("next")) || ""));
  const ev = c.env as unknown as { DEMO_ADMIN_ID?: string; DEMO_ADMIN_PASSWORD?: string };
  const boot = { id: String(ev.DEMO_ADMIN_ID || "").trim().toLowerCase(), password: String(ev.DEMO_ADMIN_PASSWORD || "") };
  if (!LOGIN_RE.test(login) || !password || password.length > 200) return loginPage({ next, audit, demo: isDemo(c.env), id: login.slice(0, 32), error: "ID かパスワードが違います" });
  const token = randomToken(), r = await registry.login(login, password, await sha256(token), ipOf(c), boot);
  const me = { id: await userIdOf(login), email: login, idpName: "", admin: false, login };
  c.set("me", me);
  if (!r.ok) {
    logA(c, "login_fail", "", `ID：${login}${r.locked ? `（止めている間。あと${r.locked}分）` : ""}`, ipOf(c));
    return loginPage({ next, audit, demo: isDemo(c.env), id: login, error: r.locked ? `何度もまちがえたので、しばらく入れません（あと${r.locked}分）` : "ID かパスワードが違います" });
  }
  if (isDemo(c.env)) await registry.touchPerson({ ...me, idpName: r.name }); // 操作の記録に、どの ID かを出すため（箱に入る人は、ここの人の一覧に入らないので）
  logA(c, "login", "", "", ipOf(c));
  return new Response(null, { status: 303, headers: { location: next, "set-cookie": setCookie(token, url), "cache-control": "no-store" } });
});
app.on(["GET", "POST"], "/logout", async (c) => {
  if (!isPasswordMode(c.env)) return text("見つかりません", 404);
  const url = new URL(c.req.url), registry = c.env.BOARDS.getByName("all"), token = cookieOf(c.req.raw);
  c.set("registry", registry);
  if (token) { const login = await registry.logout(await sha256(token)); if (login) { c.set("me", { id: await userIdOf(login), email: login, idpName: "", admin: false, login }); logA(c, "logout"); } }
  return new Response(null, { status: 303, headers: { location: isOpen(c.env) ? "/" : "/login", "set-cookie": clearCookie(url), "cache-control": "no-store" } });
});

// ---- まず、だれか（ログイン）を確かめる。確かめられなければ、どの道も 401 ----
//   お試し環境：クッキーの印で確かめる。なければ、画面はログインへ（/login?next=…）、API は 401（x-tg-login: 1。画面がログインへ移る）
app.use("*", async (c, next) => {
  const registry = c.env.BOARDS.getByName("all"); // 図の一覧と、人（名前・アイコン）は1か所にまとめて持つ
  c.set("registry", registry);
  if (isPasswordMode(c.env)) {
    const url = new URL(c.req.url);
    if (PUBLIC_FILES.includes(url.pathname) && c.req.method === "GET") return c.env.ASSETS.fetch(c.req.raw); // アイコンは、ログインしていなくても返す
    if (crossSite(c.req.raw, url)) return text("このページからは送れません", 403);
    const me = await whoAmIPassword(c.req.raw, registry, c.env);
    if (isDemo(c.env) && (me ? !me.admin : isOpen(c.env))) { // デモ版：管理者でなければ、来た人ごとの箱（同じ ID を何人かに渡しても、箱はブラウザごとに別）
      const res = await enterBox(c, url, me?.login);
      return res ?? next();
    }
    if (!me) {
      if (url.pathname.startsWith("/api/")) return new Response("ログインしていません。入り直してください", { status: 401, headers: { "content-type": "text/plain; charset=utf-8", "x-tg-login": "1", "set-cookie": clearCookie(url) } });
      return new Response(null, { status: 302, headers: { location: "/login?next=" + encodeURIComponent(url.pathname + url.search), "cache-control": "no-store" } });
    }
    c.set("me", me);
    return next();
  }
  const me = await whoAmI(c.req.raw, c.env, c.executionCtx, new URL(c.req.url));
  if (!me) return text(loginHelp(c.req.raw, c.env), 401);
  c.set("me", me);
  await next();
});

// ---- 管理画面（管理者だけ。ほかの人には、ないものとして 404） ----
app.all("/admin", (c) => (c.get("me").admin ? page(c, "/admin") : text("見つかりません", 404)));
for (const p of ["/admin.html", "/admin/"]) app.all(p, (c) => (c.get("me").admin ? Response.redirect(new URL("/admin" + new URL(c.req.url).search, c.req.url).toString(), 302) : text("見つかりません", 404)));
app.all("/api/admin/boards", async (c) => {
  if (!c.get("me").admin) return text("見つかりません", 404);
  if (c.req.method !== "GET") return notAllowed();
  return Response.json({ ...(await c.get("registry").adminList(c.get("me").id)), mode: { password: isPasswordMode(c.env), audit: auditOn(c.env), open: isDemo(c.env) } });
});
// ---- デモ版の利用状況と、止めている IP（管理者だけ）。DELETE で止めるのをやめる（効くまで最長5分） ----
app.all("/api/admin/demo", async (c) => {
  if (!c.get("me").admin || !isDemo(c.env)) return text("見つかりません", 404);
  if (c.req.method === "GET") return Response.json(await guardOf(c.env).status());
  if (c.req.method !== "DELETE") return notAllowed();
  await guardOf(c.env).unblock(c.req.query("k") || "");
  return Response.json(await guardOf(c.env).status());
});
// ---- お試し環境：アカウント（管理者だけ） ----
const expiresOf = (v: unknown): string | null => { if (v === "" || v === null) return ""; const t = typeof v === "string" ? Date.parse(v) : NaN; return isNaN(t) ? null : new Date(t).toISOString(); };
app.all("/api/admin/accounts", async (c) => {
  if (!c.get("me").admin || !isPasswordMode(c.env)) return text("見つかりません", 404);
  const registry = c.get("registry");
  if (c.req.method === "GET") return Response.json(await registry.accounts());
  if (c.req.method === "POST") {
    const body = (await c.req.json().catch(() => ({}))) as { login?: unknown; name?: unknown; admin?: unknown; expires?: unknown };
    const login = String(body.login || "").trim().toLowerCase(), name = String(body.name || "").trim().slice(0, 40);
    if (!LOGIN_RE.test(login)) return text("ID は、小文字の英数字と . _ - で2〜32文字にしてください（はじめは英数字）", 400);
    const boot = String((c.env as unknown as { DEMO_ADMIN_ID?: string }).DEMO_ADMIN_ID || "").trim().toLowerCase();
    if (login === boot) return text("その ID は最初の管理者の ID なので使えません", 400);
    const expires = body.expires === undefined ? "" : expiresOf(body.expires);
    if (expires === null) return text("期限の日付を読めませんでした", 400);
    const r = await registry.issue(login, name, body.admin === true, expires);
    if (!r) return text("その ID はもう使われています", 409);
    logA(c, "account_new", "", `${login}${body.admin === true ? "（管理者）" : ""}`);
    return Response.json(r);
  }
  return notAllowed();
});
app.all("/api/admin/accounts/:login", async (c) => {
  if (!c.get("me").admin || !isPasswordMode(c.env)) return text("見つかりません", 404);
  const login = c.req.param("login").toLowerCase(), registry = c.get("registry");
  if (!LOGIN_RE.test(login)) return text("見つかりません", 404);
  if (c.req.method === "PATCH") {
    const body = (await c.req.json().catch(() => ({}))) as { disabled?: unknown; expires?: unknown; name?: unknown; admin?: unknown; reset?: unknown };
    const ch: { disabled?: boolean; expires?: string; name?: string; admin?: boolean; reset?: boolean } = {};
    if (typeof body.disabled === "boolean") ch.disabled = body.disabled;
    if (body.expires !== undefined) { const e = expiresOf(body.expires); if (e === null) return text("期限の日付を読めませんでした", 400); ch.expires = e; }
    if (typeof body.name === "string") ch.name = body.name.trim().slice(0, 40);
    if (typeof body.admin === "boolean") { if (login === c.get("me").login && !body.admin) return text("自分の管理者は外せません", 400); ch.admin = body.admin; }
    if (body.reset === true) ch.reset = true;
    if (ch.disabled && login === c.get("me").login) return text("自分は止められません", 400);
    const r = await registry.updateAccount(login, ch);
    if (!r) return text("見つかりません", 404);
    logA(c, "account_change", "", login + "：" + [ch.disabled === true ? "止めた" : ch.disabled === false ? "戻した" : "", ch.reset ? "パスワードを作り直した" : "", ch.expires !== undefined ? `期限 ${ch.expires ? ch.expires.slice(0, 10) : "なし"}` : "", ch.admin !== undefined ? (ch.admin ? "管理者にした" : "管理者を外した") : "", ch.name !== undefined ? "名前" : ""].filter(Boolean).join("・"));
    return Response.json(r);
  }
  if (c.req.method === "DELETE") {
    if (login === c.get("me").login) return text("自分は消せません", 400);
    if (!(await registry.deleteAccount(login))) return text("見つかりません", 404);
    logA(c, "account_delete", "", login);
    return Response.json({ ok: true });
  }
  return notAllowed();
});
// ---- 操作の記録（管理者だけ） ----
const CSV_HEAD = ["日時", "人", "ID", "操作", "図", "図の id", "くわしく", "IP"];
const csvCell = (v: string) => (/[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
const jst = (iso: string) => { const d = new Date(Date.parse(iso) + 9 * 3600000); return isNaN(+d) ? iso : d.toISOString().slice(0, 19).replace("T", " "); };
app.all("/api/admin/audit", async (c) => {
  if (!c.get("me").admin || !auditOn(c.env)) return text("見つかりません", 404);
  if (c.req.method !== "GET") return notAllowed();
  const q = (k: string) => c.req.query(k) || undefined, csv = c.req.query("format") === "csv";
  const rows = await c.get("registry").auditList({ from: q("from"), to: q("to"), person: q("person"), board: q("board"), act: q("act"), limit: csv ? 50000 : Number(q("limit")) || 2000 });
  if (!csv) return Response.json(rows);
  const NAMES = ACT_NAMES as Record<string, string>;
  const body = "\uFEFF" + [CSV_HEAD, ...rows.map((r: AuditRow) => [jst(r.at), r.who, r.login, NAMES[r.act] || r.act, r.bname, r.board, r.detail, r.ip])].map((l) => l.map((v) => csvCell(String(v ?? ""))).join(",")).join("\r\n") + "\r\n";
  return new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="tunagu-log-${jst(new Date().toISOString()).slice(0, 10)}.csv"`, "cache-control": "no-store" } });
});

// ---- 自分・人 ----
app.all("/api/me", async (c) => {
  const me = c.get("me"), registry = c.get("registry");
  const withAdmin = <T extends object>(r: T | null) => (me.admin && r ? { ...r, admin: true } : r); // 管理者には admin: true（上の帯に「管理者」と出す）
  if (c.req.method === "GET") { const p = withAdmin(await registry.touchPerson(me)); return Response.json(p && c.get("demo") ? { ...p, demo: { days: DEMO_DAYS, as: PERSONAS.find((x) => x.email === me.email)?.key || "", people: PERSONAS.map(({ key, name }) => ({ key, name })) }, ...(me.login ? { login: me.login } : {}) } : p && me.login ? { ...p, login: me.login } : p); } // お試し環境：ID も返す（ログアウトを出す）
  if (c.req.method === "PUT") {
    const body = (await c.req.json().catch(() => ({}))) as { name?: unknown; icon?: unknown };
    const name = String(body.name || "").trim().slice(0, 40);
    const icon = typeof body.icon === "string" ? body.icon : "";
    if (!name) return text("名前を入れてください", 400);
    if (icon && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(icon) || icon.length > 300000)) return text("アイコンの画像を読めませんでした", 400);
    await registry.touchPerson(me);
    logA(c, "profile", "", name);
    return Response.json(withAdmin(await registry.setProfile(me.id, name, icon)));
  }
  return notAllowed();
});
app.all("/api/people", async (c) => {
  const ids = (c.req.query("ids") || "").split(",").filter((x) => PERSON_RE.test(x)).slice(0, 200);
  return Response.json(await c.get("registry").people(ids));
});
app.all("/api/directory", async (c) => Response.json(await c.get("registry").directory()));

// ---- 図の一覧・作る ----
app.all("/api/boards", async (c) => {
  const me = c.get("me"), registry = c.get("registry");
  if (c.req.method === "GET") {
    const out = await registry.list(me.id, me.admin);
    // 管理者が、ふだん見られない図を開いているとき：上の帯のタブに、その図も足す（?with=<図の id>。adm: true）
    const w = c.req.query("with");
    if (me.admin && w && ID_RE.test(w) && !out.some((b) => b.id === w)) { const x = await registry.one(w, me.id, true); if (x) out.push({ ...x, adm: true } as typeof x); }
    return Response.json(out);
  }
  if (c.req.method === "POST") {
    const body = (await c.req.json().catch(() => ({}))) as ScopeIn & { name?: unknown; type?: unknown };
    const name = String(body.name || "").trim().slice(0, 200) || "名前のない図";
    const type = isType(body.type) ? body.type : "er";
    const sc = (await scopeFrom(body)) || { scope: "all" as const, entries: [] };
    if ("error" in sc) return text(sc.error, 400);
    const made = await registry.create(name, type, me.id, sc.scope, sc.entries);
    logA(c, "create", made.id, `${type}・${sc.scope === "all" ? "みんな" : sc.scope === "me" ? "自分だけ" : "選んだ人だけ"}`);
    return Response.json(made);
  }
  return notAllowed();
});
app.all("/api/boards/:id/share", async (c) => {
  const id = c.req.param("id");
  if (!(await see(c, id))) return text("図が見つかりません", 404);
  return Response.json(await c.get("registry").shareInfo(id, c.get("me").id, c.get("me").admin));
});

app.all("/api/boards/:id/mark", async (c) => {
  const id = c.req.param("id"), me = c.get("me");
  if (!(await see(c, id))) return text("図が見つかりません", 404);
  if (c.req.method !== "PUT") return notAllowed();
  const body = (await c.req.json().catch(() => ({}))) as MarkIn;
  const fav = typeof body.fav === "boolean" ? body.fav : undefined, pin = typeof body.pin === "boolean" ? body.pin : undefined;
  const r = await c.get("registry").setMark(me.id, id, fav, pin);
  if (fav !== undefined) logA(c, fav ? "fav" : "unfav", id);
  if (pin !== undefined) logA(c, pin ? "pin" : "unpin", id);
  return Response.json(r);
});

// ---- 図1枚：名前・種類・公開範囲を変える／消す ----
app.all("/api/boards/:id", async (c) => {
  const id = c.req.param("id"), me = c.get("me"), registry = c.get("registry");
  if (!(await see(c, id))) return text("図が見つかりません", 404);
  if (c.req.method === "PATCH") {
    const body = (await c.req.json().catch(() => ({}))) as ScopeIn & { name?: unknown; type?: unknown };
    const name = String(body.name || "").trim().slice(0, 200);
    const sc = await scopeFrom(body);
    if (sc && "error" in sc) return text(sc.error, 400);
    if (sc) { // 公開範囲：作った人だけ（管理者はどの図も）。作った人が記録されていない図（公開範囲の機能より前に作った図）は、最初に変えた人を作った人にする
      const owner = await registry.ownerOf(id);
      if (owner && owner !== me.id && !me.admin) return text("この図を作った人だけが変えられます", 403);
    }
    if (name) { const before = (await registry.one(id, me.id, true))?.name || ""; await registry.rename(id, name); if (before !== name) logA(c, "rename", id, `${before} → ${name}`); }
    if (body.type !== undefined) {
      const was = await registry.typeOf(id);
      if (!FLOW_FAMILY.includes(was as never) || !isType(body.type) || !FLOW_FAMILY.includes(body.type)) return text("この種類には変えられません", 400);
      await registry.setType(id, body.type);
      if (was !== body.type) logA(c, "type", id, `${was} → ${body.type}`);
    }
    if (sc) {
      if (!(await registry.ownerOf(id))) await registry.setOwner(id, me.id);
      const allowed = await registry.setScope(id, sc.scope, sc.entries);
      logA(c, "scope", id, sc.scope === "all" ? "みんな" : sc.scope === "me" ? "自分だけ" : `選んだ人だけ（${sc.entries.length}人）`);
      // 見られなくなった人が図を開いていたら、つなぎを切る（画面は一覧に戻る）
      if (allowed) await c.env.BOARD.getByName(id).kick(allowed);
    }
    return Response.json({ ok: true });
  }
  if (c.req.method === "DELETE") {
    if ((await registry.marksOf(me.id, id)).fav) return text("お気に入りにしている図は消せません。お気に入りを外してから消してください", 409);
    if (auditOn(c.env)) await registry.audit(me.id, "delete", id); // 消す前に書く（図の名前を残すため）
    await c.env.BOARD.getByName(id).wipe();
    await registry.remove(id);
    return Response.json({ ok: true });
  }
  return notAllowed();
});

// ---- 図の中身：同時に直す接続・書き出し・取り込み（Board に渡す） ----
app.all("/api/b/:id/:what{ws|export|import}", async (c) => {
  const id = c.req.param("id"), what = c.req.param("what");
  if (!(await see(c, id))) return text("図が見つかりません", 404);
  if (what === "ws" && c.req.header("Upgrade") !== "websocket") return text("WebSocket でつないでください", 426);
  if (what === "import") await c.get("registry").touch(id);
  const res = await c.env.BOARD.getByName(id).fetch(fwd(c.req.raw, c.get("me"), await quietOf(c, id), id, c.get("demo"))); // 図の中で、だれの書き込み・カーソルかを分かるようにする
  if (what === "import" && res.ok) logA(c, "import", id);
  if (what !== "export" || !res.ok) return res;
  logA(c, "export", id);
  // 書き出し：図の種類も入れておく（JSON から作るときに、ER図かフローチャートかを分かるように）
  const type = await c.get("registry").typeOf(id), out = { type, ...((await res.json()) as object) };
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${isType(type) ? type : "er"}-board.json"` } });
});

// ---- 変更の履歴 ----
const history = async (c: C) => {
  const id = c.req.param("id") || "";
  if (!(await see(c, id))) return text("図が見つかりません", 404);
  return c.env.BOARD.getByName(id).fetch(fwd(c.req.raw, c.get("me"), await quietOf(c, id), "", c.get("demo")));
};
app.all("/api/b/:id/history", history);
app.all("/api/b/:id/history/:hid{[A-Za-z0-9_-]{1,40}}", history);

// ---- 画像：保存（POST /img）と、返す（GET /img/<画像の id>）。どちらも図を見られる人だけ ----
const image = async (c: C) => {
  const id = c.req.param("id") || "", iid = c.req.param("iid");
  if (!(await see(c, id))) return text("図が見つかりません", 404);
  if (iid ? c.req.method !== "GET" || !IMG_ID_RE.test(iid) : c.req.method !== "POST") return notAllowed();
  if (!iid) {
    const type = String(c.req.header("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!IMG_TYPES.includes(type)) return text("PNG・JPEG・WebP・GIF の画像を送ってください", 415);
    if (Number(c.req.header("content-length") || 0) > IMG_MAX) return text("画像が大きすぎます（5MB まで）", 413);
  }
  const res = await c.env.BOARD.getByName(id).fetch(fwd(c.req.raw, c.get("me"), false, "", c.get("demo")));
  if (!iid && res.ok) logA(c, "img", id);
  return res;
};
app.all("/api/b/:id/img", image);
app.all("/api/b/:id/img/:iid", image);

// ---- 図の画面 ----
const board = async (c: C) => {
  const id = c.req.param("id") || "";
  if (!(await see(c, id))) return text("図が見つかりません。図の一覧（/）から開いてください", 404);
  const type = await c.get("registry").typeOf(id), path = PAGE_OF(type);
  const res = await page(c, path); // 図の画面のファイル（種類ごと）。種類はあとから変わるので、ブラウザに残さない
  if (!res.ok) return res;
  logA(c, "open", id);
  // 左上の「一覧」「ほかの図」（src/kit/nav.ts。アプリだけ）。フローチャートの画面は自由ボード・付箋ボード・画面遷移図でも使うので、どの種類かも教える
  return new HTMLRewriter().on("head", {
    element(e) {
      if (path === "/flow") e.prepend(`<script>window.__flowKind = ${JSON.stringify(type)};</script>`, { html: true });
      e.append(`<script src="/lib/share.js" defer></script><script src="/lib/nav.js" defer></script>`, { html: true }); // share.js：公開範囲を選ぶ部品（nav.js の ⋯ から使う）
    },
  }).transform(res);
};
app.all("/b/:id", board);
app.all("/b/:id/", board);

// お試し環境は、どの道も先にここ（Worker）を通る（ログインを確かめるため。wrangler.jsonc の env.demo の run_worker_first）。
//   API でなければ、画面のファイルを返す（本番では、ここに来るのは /api/ などで見つからなかったときだけ）
app.notFound((c) => (isPasswordMode(c.env) && !new URL(c.req.url).pathname.startsWith("/api/") ? c.env.ASSETS.fetch(c.req.raw) : text("見つかりません", 404)));

export default app;

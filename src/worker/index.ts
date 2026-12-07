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
//   管理者：シークレット ADMIN_EMAILS（メールをカンマ区切り）に入っている人。どの図も見られて、公開範囲・名前を変えられる。
//     ふだん見られない図を開いたときは、ほかの人の「今見ている人」に出さず、カンバンの担当の候補（members）や開いたときの自動の履歴にも残さない
// ログインは入口の Cloudflare Access。メールアドレスで本人を確かめ、名前とアイコンはこのアプリで登録する
import { Hono, type Context } from "hono";
import { fwd, loginHelp, whoAmI } from "./auth";
import { Boards } from "./boards";
import { Board } from "./board";
import { EMAIL_RE, FLOW_FAMILY, ID_RE, IMG_ID_RE, IMG_MAX, IMG_TYPES, PAGE_OF, PERSON_RE, SHARE_MAX, isScope, isType, text, userIdOf, type Me, type Scope, type ShareEntry } from "./shared";

export { Boards, Board }; // Durable Object（wrangler.jsonc の durable_objects）

type App = { Bindings: Env; Variables: { me: Me; registry: DurableObjectStub<Boards> } };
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

// ---- まず、だれか（ログイン）を確かめる。確かめられなければ、どの道も 401 ----
app.use("*", async (c, next) => {
  const me = await whoAmI(c.req.raw, c.env, c.executionCtx, new URL(c.req.url));
  if (!me) return text(loginHelp(c.req.raw, c.env), 401);
  c.set("me", me);
  c.set("registry", c.env.BOARDS.getByName("all")); // 図の一覧と、人（名前・アイコン）は1か所にまとめて持つ
  await next();
});

// ---- 管理画面（管理者だけ。ほかの人には、ないものとして 404） ----
app.all("/admin", (c) => (c.get("me").admin ? page(c, "/admin") : text("見つかりません", 404)));
for (const p of ["/admin.html", "/admin/"]) app.all(p, (c) => (c.get("me").admin ? Response.redirect(new URL("/admin" + new URL(c.req.url).search, c.req.url).toString(), 302) : text("見つかりません", 404)));
app.all("/api/admin/boards", async (c) => {
  if (!c.get("me").admin) return text("見つかりません", 404);
  if (c.req.method !== "GET") return notAllowed();
  return Response.json(await c.get("registry").adminList(c.get("me").id));
});

// ---- 自分・人 ----
app.all("/api/me", async (c) => {
  const me = c.get("me"), registry = c.get("registry");
  const withAdmin = <T extends object>(r: T | null) => (me.admin && r ? { ...r, admin: true } : r); // 管理者には admin: true（上の帯に「管理者」と出す）
  if (c.req.method === "GET") return Response.json(withAdmin(await registry.touchPerson(me)));
  if (c.req.method === "PUT") {
    const body = (await c.req.json().catch(() => ({}))) as { name?: unknown; icon?: unknown };
    const name = String(body.name || "").trim().slice(0, 40);
    const icon = typeof body.icon === "string" ? body.icon : "";
    if (!name) return text("名前を入れてください", 400);
    if (icon && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(icon) || icon.length > 300000)) return text("アイコンの画像を読めませんでした", 400);
    await registry.touchPerson(me);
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
    return Response.json(await registry.create(name, type, me.id, sc.scope, sc.entries));
  }
  return notAllowed();
});
app.all("/api/boards/:id/share", async (c) => {
  const id = c.req.param("id");
  if (!(await see(c, id))) return text("図が見つかりません", 404);
  return Response.json(await c.get("registry").shareInfo(id, c.get("me").id, c.get("me").admin));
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
    if (name) await registry.rename(id, name);
    if (body.type !== undefined) {
      const was = await registry.typeOf(id);
      if (!FLOW_FAMILY.includes(was as never) || !isType(body.type) || !FLOW_FAMILY.includes(body.type)) return text("この種類には変えられません", 400);
      await registry.setType(id, body.type);
    }
    if (sc) {
      if (!(await registry.ownerOf(id))) await registry.setOwner(id, me.id);
      const allowed = await registry.setScope(id, sc.scope, sc.entries);
      // 見られなくなった人が図を開いていたら、つなぎを切る（画面は一覧に戻る）
      if (allowed) await c.env.BOARD.getByName(id).kick(allowed);
    }
    return Response.json({ ok: true });
  }
  if (c.req.method === "DELETE") {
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
  const res = await c.env.BOARD.getByName(id).fetch(fwd(c.req.raw, c.get("me"), await quietOf(c, id))); // 図の中で、だれの書き込み・カーソルかを分かるようにする
  if (what !== "export" || !res.ok) return res;
  // 書き出し：図の種類も入れておく（JSON から作るときに、ER図かフローチャートかを分かるように）
  const type = await c.get("registry").typeOf(id), out = { type, ...((await res.json()) as object) };
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${isType(type) ? type : "er"}-board.json"` } });
});

// ---- 変更の履歴 ----
const history = async (c: C) => {
  const id = c.req.param("id") || "";
  if (!(await see(c, id))) return text("図が見つかりません", 404);
  return c.env.BOARD.getByName(id).fetch(fwd(c.req.raw, c.get("me"), await quietOf(c, id)));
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
  return c.env.BOARD.getByName(id).fetch(fwd(c.req.raw, c.get("me"), false));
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

app.notFound(() => text("見つかりません", 404));

export default app;

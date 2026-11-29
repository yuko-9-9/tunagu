// ER図アプリの裏側（Cloudflare Worker ＋ Durable Object）
//   /                       図の一覧（public/index.html）
//   /b/<id>                 図の画面（ER図は public/editor.html、カンバンは public/kanban.html、
//                           フローチャート・付箋ボード・画面遷移図は public/flow.html。種類は window.__flowKind で渡す）
//   /api/boards             図の一覧を返す（GET）／図を作る（POST { name, type, scope, share, emails }。type は TYPES のどれか）
//   公開範囲（scope）：みんな（all）／選んだ人だけ（some）／自分だけ（me）。変えられるのは図を作った人だけ。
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
//   /admin                  管理画面（すべての図：作った人・作った日・公開範囲・見られる人。管理者だけ。ほかの人には 404）
//   /api/admin/boards       管理画面の中身（GET。管理者だけ）
//   管理者：wrangler のシークレット ADMIN_EMAILS（メールをカンマ区切り）に入っている人。どの図も見られて、公開範囲・名前を変えられる。
//     ふだん見られない図を開いたときは、ほかの人の「今見ている人」に出さず、カンバンの担当の候補（members）や開いたときの自動の履歴にも残さない
// ログインは入口の Cloudflare Access。メールアドレスで本人を確かめ、名前とアイコンはこのアプリで登録する
import { DurableObject } from "cloudflare:workers";
import { verifyAccess, tokenOf, teamOf, peek } from "./access.js";

// 図の中身の入れ物（ER図：表・線、共通：枠・題名と schema・コメント・絵文字、フローチャート系：図形・矢印・付箋の票、
//   カンバン：列・カード、共通：members（図を開いた人。カンバンの担当者の候補））
//   カーソル（pres）は c（図の上の位置）と k（カンバンで開いているカード）だけ配る
const COLLS = ["tables", "edges", "frames", "meta", "comments", "reactions", "nodes", "links", "votes", "members", "cols", "cards", "notes"]; // notes：ER図の付箋
const TYPES = ["er", "flow", "board", "screen", "kanban", "free"]; // 図の種類（ER図・フローチャート・付箋ボード・画面遷移図・カンバン・自由ボード）
const FLOW_FAMILY = ["free", "flow", "board", "screen"]; // 同じ画面（/flow）で、あとから種類を変えられるもの
const SOCIAL = ["comments", "reactions", "votes", "members"]; // 履歴の版に入れないもの（人ごとの書き込み）
const CONTENT = COLLS.filter((c) => !SOCIAL.includes(c));
const HIST_KEEP = 40; // 履歴は新しいものから40件まで（多すぎたら自動のものから消す）
// 並びを決めた JSON（public/lib/history.js と同じ作り）と、そのハッシュ
const canon = (v) => (Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v === undefined ? null : v));
async function hashOf(data) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canon(data))); return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join(""); }
const PAGE_OF = (t) => (t === "er" ? "/editor" : t === "kanban" ? "/kanban" : "/flow"); // 図の種類 → 画面のファイル
const PRES_CAP = 200000; // カーソルの受け取りの1日の上限（図1枚ごと。受け取り20通で1リクエストなので、1万リクエスト分）

// メールアドレス → 利用者の id（メールそのものは出さない）
async function userIdOf(email) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.toLowerCase()));
  return "u_" + [...new Uint8Array(h)].slice(0, 10).map((b) => b.toString(16).padStart(2, "0")).join("");
}
// 今のリクエストの人。Cloudflare Access のログイン証明（JWT）を確かめて、そのメールを使う（src/access.js）。
//   ctx.access は、静的ファイルを配る Worker には渡ってこない（Cloudflare の説明）ので、ヘッダーの証明を自分で確かめる。
//   手元で試すときだけ（.dev.vars の ALLOW_NO_ACCESS=1）?as=メール で人を切りかえられる
async function whoAmI(request, env, ctx, url) {
  let email = null, idpName = "";
  try {
    const v = await verifyAccess(tokenOf(request), env);
    if (v) { email = v.email; idpName = v.name; }
  } catch (_) {}
  if (!email) {
    try {
      if (ctx && ctx.access && typeof ctx.access.getIdentity === "function") {
        const idt = await ctx.access.getIdentity();
        if (idt && idt.email) { email = idt.email; idpName = idt.name || ""; }
      }
    } catch (_) {}
  }
  if (!email && env.ALLOW_NO_ACCESS === "1") email = url.searchParams.get("as") || env.DEV_EMAIL || "dev@example.com";
  if (!email) return null;
  const e = email.toLowerCase();
  return { id: await userIdOf(e), email: e, idpName, admin: adminsOf(env).includes(e) };
}
// 管理者のメール（シークレット ADMIN_EMAILS。カンマ・空白区切り）
function adminsOf(env) { return String((env && env.ADMIN_EMAILS) || "").toLowerCase().split(/[\s,;]+/).filter(Boolean); }
// 図へのリクエストを Board に渡すときのヘッダー。x-er-* は画面からは受け取らない（ここで付けたものだけ使う）
//   x-er-user：だれか／x-er-admin：管理者／x-er-quiet：管理者が、ふだん見られない図を開いている（ほかの人に出さない）
function fwd(request, me, quiet) {
  const h = new Headers(request.headers);
  for (const k of [...h.keys()]) if (k.toLowerCase().startsWith("x-er-")) h.delete(k);
  h.set("x-er-user", me.id);
  if (me.admin) h.set("x-er-admin", "1");
  if (quiet) h.set("x-er-quiet", "1");
  return new Request(request, { headers: h });
}
// ログインを確かめられなかったときの説明（設定がまだなら、何を入れればよいかも出す）
function loginHelp(request, env) {
  const token = tokenOf(request);
  if (!token) return "ログインを確かめられませんでした。入口の Cloudflare Access がまだ有効になっていないようです（README の手順5）";
  const team = teamOf(env.ACCESS_TEAM_DOMAIN), aud = String(env.ACCESS_AUD || "").trim();
  const seen = peek(token);
  const hint = seen ? `\n\nこのアプリに届いたログイン証明：\n  ACCESS_TEAM_DOMAIN = ${seen.team}\n  ACCESS_AUD = ${seen.aud.join(" / ")}` : "";
  if (!team || !aud) return "Cloudflare Access のログインは届いていますが、アプリの設定（wrangler.jsonc の vars の ACCESS_TEAM_DOMAIN と ACCESS_AUD）がまだです。下の値を入れて、もう一度 npm run deploy してください（README の手順5）" + hint;
  return "ログイン証明を確かめられませんでした。wrangler.jsonc の ACCESS_TEAM_DOMAIN・ACCESS_AUD が、下の値と合っているか見てください。合っているなら、いったんログインし直してください" + hint;
}
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const text = (body, status = 200) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

// ---- 公開範囲 ----
//   boards.private の値：0＝みんな、1＝自分だけ、2＝選んだ人だけ（選んだ人は shares 表）
const SCOPES = { all: 0, me: 1, some: 2 };
const SCOPE_OF = (v) => (v === 1 ? "me" : v === 2 ? "some" : "all");
const PERSON_RE = /^u_[0-9a-f]{20}$/;
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
const SHARE_MAX = 100;
// 画面から届いた { scope, share, emails }（または前からの { private }）を、保存する形 { scope, entries: [[人の id, メール]] } にする
async function scopeFrom(body) {
  if (!body || typeof body !== "object") return null;
  let scope = typeof body.scope === "string" && SCOPES[body.scope] !== undefined ? body.scope : null;
  if (!scope && body.private !== undefined) scope = body.private ? "me" : "all";
  if (!scope) return null;
  const entries = new Map();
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
// 画像（図に貼るもの）。SVG は中で動く物を入れられるので受け付けない
const IMG_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const IMG_MAX = 5 * 1024 * 1024; // 1枚 5MB まで（画面で縮めてから送る。保存先の1行の上限は 8MB）
const IMG_ID_RE = /^i[0-9a-f]{16}$/;
function b64(buf) { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;
    const registry = env.BOARDS.getByName("all"); // 図の一覧と、人（名前・アイコン）は1か所にまとめて持つ
    const me = await whoAmI(request, env, ctx, url);
    if (!me) return text(loginHelp(request, env), 401);
    // 図を見られるか（管理者は、図があればいつも見られる）／ふだんは見られない図を管理者が開いているか
    const see = async (id) => ID_RE.test(id) && (me.admin ? await registry.has(id) : await registry.canSee(id, me.id));
    const quietOf = async (id) => me.admin && !(await registry.canSee(id, me.id));

    // 管理画面（管理者だけ。ほかの人には、ないものとして 404）
    if (p === "/admin" || p === "/admin.html" || p === "/admin/") {
      if (!me.admin) return text("見つかりません", 404);
      if (p !== "/admin") return Response.redirect(new URL("/admin" + url.search, url), 302);
      const asset = await env.ASSETS.fetch(new Request(new URL("/admin", url), { method: "GET" }));
      if (!asset.ok) return asset;
      const res = new Response(asset.body, asset); res.headers.delete("etag"); res.headers.set("cache-control", "no-store");
      return res;
    }
    if (p === "/api/admin/boards") {
      if (!me.admin) return text("見つかりません", 404);
      if (request.method !== "GET") return text("使えない操作です", 405);
      return Response.json(await registry.adminList(me.id));
    }

    if (p === "/api/me") {
      const withAdmin = (r) => (me.admin && r ? { ...r, admin: true } : r); // 管理者には admin: true（上の帯に「管理者」と出す）
      if (request.method === "GET") return Response.json(withAdmin(await registry.touchPerson(me)));
      if (request.method === "PUT") {
        const body = await request.json().catch(() => ({}));
        const name = String(body.name || "").trim().slice(0, 40);
        const icon = typeof body.icon === "string" ? body.icon : "";
        if (!name) return text("名前を入れてください", 400);
        if (icon && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(icon) || icon.length > 300000)) return text("アイコンの画像を読めませんでした", 400);
        await registry.touchPerson(me);
        return Response.json(withAdmin(await registry.setProfile(me.id, name, icon)));
      }
      return text("使えない操作です", 405);
    }
    if (p === "/api/people") {
      const ids = (url.searchParams.get("ids") || "").split(",").filter((x) => PERSON_RE.test(x)).slice(0, 200);
      return Response.json(await registry.people(ids));
    }
    if (p === "/api/directory") return Response.json(await registry.directory());

    if (p === "/api/boards") {
      if (request.method === "GET") {
        const out = await registry.list(me.id, me.admin);
        // 管理者が、ふだん見られない図を開いているとき：上の帯のタブに、その図も足す（?with=<図の id>。adm: true）
        const w = url.searchParams.get("with");
        if (me.admin && w && ID_RE.test(w) && !out.some((b) => b.id === w)) { const x = await registry.one(w, me.id, true); if (x) out.push({ ...x, adm: true }); }
        return Response.json(out);
      }
      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const name = String(body.name || "").trim().slice(0, 200) || "名前のない図";
        const type = TYPES.includes(body.type) ? body.type : "er";
        const sc = (await scopeFrom(body)) || { scope: "all", entries: [] };
        if (sc.error) return text(sc.error, 400);
        return Response.json(await registry.create(name, type, me.id, sc.scope, sc.entries));
      }
      return text("使えない操作です", 405);
    }

    let m = p.match(/^\/api\/boards\/([^/]+)\/share$/);
    if (m) {
      if (!(await see(m[1]))) return text("図が見つかりません", 404);
      return Response.json(await registry.shareInfo(m[1], me.id, me.admin));
    }

    m = p.match(/^\/api\/boards\/([^/]+)$/);
    if (m) {
      const id = m[1];
      if (!(await see(id))) return text("図が見つかりません", 404);
      if (request.method === "PATCH") {
        const body = await request.json().catch(() => ({}));
        const name = String(body.name || "").trim().slice(0, 200);
        const sc = await scopeFrom(body);
        if (sc && sc.error) return text(sc.error, 400);
        if (sc) { // 公開範囲：作った人だけ（管理者はどの図も）。作った人が記録されていない図（公開範囲の機能より前に作った図）は、最初に変えた人を作った人にする
          const owner = await registry.ownerOf(id);
          if (owner && owner !== me.id && !me.admin) return text("この図を作った人だけが変えられます", 403);
        }
        if (name) await registry.rename(id, name);
        if (body.type !== undefined) {
          const was = await registry.typeOf(id);
          if (!FLOW_FAMILY.includes(was) || !FLOW_FAMILY.includes(body.type)) return text("この種類には変えられません", 400);
          await registry.setType(id, body.type);
        }
        if (sc) {
          if (!(await registry.ownerOf(id))) await registry.setOwner(id, me.id);
          const allowed = await registry.setScope(id, sc.scope, sc.entries);
          // 見られなくなった人が図を開いていたら、つなぎを切る（画面は一覧に戻る）
          if (allowed) await env.BOARD.getByName(id).kick(allowed);
        }
        return Response.json({ ok: true });
      }
      if (request.method === "DELETE") {
        await env.BOARD.getByName(id).wipe();
        await registry.remove(id);
        return Response.json({ ok: true });
      }
      return text("使えない操作です", 405);
    }

    m = p.match(/^\/api\/b\/([^/]+)\/(ws|export|import)$/);
    if (m) {
      const [, id, what] = m;
      if (!(await see(id))) return text("図が見つかりません", 404);
      if (what === "ws" && request.headers.get("Upgrade") !== "websocket") return text("WebSocket でつないでください", 426);
      if (what === "import") await registry.touch(id);
      const res = await env.BOARD.getByName(id).fetch(fwd(request, me, await quietOf(id))); // 図の中で、だれの書き込み・カーソルかを分かるようにする
      if (what !== "export" || !res.ok) return res;
      // 書き出し：図の種類も入れておく（JSON から作るときに、ER図かフローチャートかを分かるように）
      const type = await registry.typeOf(id), out = { type, ...(await res.json()) };
      return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${TYPES.includes(type) ? type : "er"}-board.json"` } });
    }

    m = p.match(/^\/api\/b\/([^/]+)\/history(?:\/([A-Za-z0-9_-]{1,40}))?$/);
    if (m) {
      if (!(await see(m[1]))) return text("図が見つかりません", 404);
      return env.BOARD.getByName(m[1]).fetch(fwd(request, me, await quietOf(m[1])));
    }

    // 画像：保存（POST /img）と、返す（GET /img/<画像の id>）。どちらも図を見られる人だけ
    m = p.match(/^\/api\/b\/([^/]+)\/img(?:\/([^/]+))?$/);
    if (m) {
      const [, id, iid] = m;
      if (!(await see(id))) return text("図が見つかりません", 404);
      if (iid ? request.method !== "GET" || !IMG_ID_RE.test(iid) : request.method !== "POST") return text("使えない操作です", 405);
      if (!iid) {
        const type = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
        if (!IMG_TYPES.includes(type)) return text("PNG・JPEG・WebP・GIF の画像を送ってください", 415);
        if (Number(request.headers.get("content-length") || 0) > IMG_MAX) return text("画像が大きすぎます（5MB まで）", 413);
      }
      return env.BOARD.getByName(id).fetch(fwd(request, me, false));
    }

    m = p.match(/^\/b\/([^/]+)\/?$/);
    if (m) {
      if (!(await see(m[1]))) return text("図が見つかりません。図の一覧（/）から開いてください", 404);
      const type = await registry.typeOf(m[1]), page = PAGE_OF(type);
      // 図の画面のファイルを返す（種類ごと）。種類はあとから変わるので、ブラウザに残さない（If-None-Match を渡すと 304 で古い種類のまま開くため、条件なしで取る）
      const asset = await env.ASSETS.fetch(new Request(new URL(page, url), { method: "GET" }));
      if (!asset.ok) return asset;
      const res = new Response(asset.body, asset); res.headers.delete("etag"); res.headers.set("cache-control", "no-store");
      // 左上の「一覧」「ほかの図」（public/lib/nav.js。アプリだけ）。フローチャートの画面は自由ボード・付箋ボード・画面遷移図でも使うので、どの種類かも教える
      return new HTMLRewriter().on("head", { element(e) {
        if (page === "/flow") e.prepend(`<script>window.__flowKind = ${JSON.stringify(type)};</script>`, { html: true });
        e.append(`<script src="/lib/share.js" defer></script><script src="/lib/nav.js" defer></script>`, { html: true }); // share.js：公開範囲を選ぶ部品（nav.js の ⋯ から使う）
      } }).transform(res);
    }

    return text("見つかりません", 404);
  },
};

// 図の一覧（どんな図があるか）
export class Boards extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
    // 図の種類（あとから足した列。前からある図は ER図）
    if (!this.sql.exec("PRAGMA table_info(boards)").toArray().some((c) => c.name === "type")) this.sql.exec("ALTER TABLE boards ADD COLUMN type TEXT NOT NULL DEFAULT 'er'");
    // 作った人と、自分だけ（非公開）か（あとから足した列。前からある図は作った人が分からないので、非公開にはできない）
    const cols = this.sql.exec("PRAGMA table_info(boards)").toArray().map((c) => c.name);
    if (!cols.includes("owner")) this.sql.exec("ALTER TABLE boards ADD COLUMN owner TEXT NOT NULL DEFAULT ''");
    if (!cols.includes("private")) this.sql.exec("ALTER TABLE boards ADD COLUMN private INTEGER NOT NULL DEFAULT 0");
    this.sql.exec("CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '', idp_name TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)");
    // 「選んだ人だけ」の図を見られる人（作った人は入れない。作った人はいつも見られる）。email は、まだログインしたことのない人をメールで足したときだけ入る
    this.sql.exec("CREATE TABLE IF NOT EXISTS shares (board TEXT NOT NULL, person TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', PRIMARY KEY (board, person))");
  }
  personRow(id) { const r = this.sql.exec("SELECT id, email, name, icon, idp_name FROM people WHERE id = ?", id).toArray()[0]; return r ? { id: r.id, email: r.email, name: r.name || r.idp_name || "", icon: r.icon || "", needsSetup: !r.name } : null; }
  touchPerson(me) {
    this.sql.exec("INSERT INTO people (id, email, idp_name, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET email = excluded.email, idp_name = CASE WHEN excluded.idp_name <> '' THEN excluded.idp_name ELSE people.idp_name END", me.id, me.email, me.idpName || "", new Date().toISOString());
    return this.personRow(me.id);
  }
  setProfile(id, name, icon) { this.sql.exec("UPDATE people SET name = ?, icon = ?, updated_at = ? WHERE id = ?", name, icon, new Date().toISOString(), id); return this.personRow(id); }
  people(ids) { const out = {}; for (const id of ids) { const r = this.personRow(id); if (r) { delete r.needsSetup; out[id] = r; } } return out; }
  // 一度ログインしたことのある人の一覧（「選んだ人だけ」で人を選ぶため）
  directory() { return this.sql.exec("SELECT id, email, name, icon, idp_name FROM people ORDER BY CASE WHEN name = '' THEN 1 ELSE 0 END, name, email").toArray().map((r) => ({ id: r.id, email: r.email, name: r.name || r.idp_name || "", icon: r.icon || "" })); }
  // 見られる図だけ：みんなの図・自分が作った図・自分が選ばれている図
  static SEE = "(b.private = 0 OR b.owner = ? OR (b.private = 2 AND EXISTS (SELECT 1 FROM shares s WHERE s.board = b.id AND s.person = ?)))";
  // 一覧。mine は公開範囲を変えられるか（自分が作った図か、作った人が記録されていない図）。claim は作った人が記録されていない図（変えると自分が作った人になる）
  //   scope は公開範囲、shareN は「選んだ人だけ」で選ばれている人の数（作った人は入れない）。private は前からの形（みんな以外なら true）
  //   admin：管理者（どの図の公開範囲も変えられるので mine はいつも true。claim は作った人が記録されていない図のまま）
  static ROW = "b.id, b.name, b.type, b.owner, b.private, b.created_at AS createdAt, b.updated_at AS updatedAt, (SELECT COUNT(*) FROM shares s WHERE s.board = b.id) AS shareN";
  static shape(r, me, admin) { return { id: r.id, name: r.name, type: r.type, createdAt: r.createdAt, updatedAt: r.updatedAt, private: r.private !== 0, scope: SCOPE_OF(r.private), shareN: r.private === 2 ? r.shareN : 0, mine: !!admin || !r.owner || r.owner === me, claim: !r.owner, ...(admin && r.owner && r.owner !== me ? { other: true } : {}) }; }
  list(me, admin = false) {
    return this.sql.exec(`SELECT ${Boards.ROW} FROM boards b WHERE ${Boards.SEE} ORDER BY b.created_at DESC`, me, me).toArray().map((r) => Boards.shape(r, me, admin));
  }
  // 1枚だけ（見られるかは呼ぶ側で確かめる）
  one(id, me, admin = false) { const r = this.sql.exec(`SELECT ${Boards.ROW} FROM boards b WHERE b.id = ?`, id).toArray()[0]; return r ? Boards.shape(r, me, admin) : null; }
  // 管理画面：すべての図と、作った人・見られる人。人の名前・アイコンは people に1回だけ入れる（アイコンは大きいので）
  //   see：管理者がふだんから見られる図か（みんな・自分が作った・自分が選ばれている）
  adminList(me) {
    const boards = this.sql.exec(`SELECT b.id, b.name, b.type, b.owner, b.private, b.created_at AS createdAt, b.updated_at AS updatedAt, ${Boards.SEE} AS see FROM boards b ORDER BY b.created_at DESC`, me, me).toArray();
    const shares = new Map();
    for (const r of this.sql.exec("SELECT board, person, email FROM shares").toArray()) { if (!shares.has(r.board)) shares.set(r.board, []); shares.get(r.board).push({ id: r.person, email: r.email || "" }); }
    const people = {};
    for (const r of this.sql.exec("SELECT id, email, name, icon, idp_name FROM people").toArray()) people[r.id] = { name: r.name || r.idp_name || "", email: r.email, icon: r.icon || "" };
    return {
      me,
      boards: boards.map((b) => ({ id: b.id, name: b.name, type: b.type, createdAt: b.createdAt, updatedAt: b.updatedAt, scope: SCOPE_OF(b.private), owner: b.owner || null, share: b.private === 2 ? (shares.get(b.id) || []) : [], see: !!b.see })),
      people,
    };
  }
  has(id) { return this.sql.exec("SELECT 1 FROM boards WHERE id = ?", id).toArray().length > 0; }
  canSee(id, me) { return this.sql.exec(`SELECT 1 FROM boards b WHERE b.id = ? AND ${Boards.SEE}`, id, me, me).toArray().length > 0; }
  ownerOf(id) { const r = this.sql.exec("SELECT owner FROM boards WHERE id = ?", id).toArray()[0]; return r ? r.owner : null; }
  setOwner(id, owner) { this.sql.exec("UPDATE boards SET owner = ? WHERE id = ? AND owner = ''", owner, id); }
  // 公開範囲を変える。戻り値は、このあと図を開いていてよい人（みんななら null）
  setScope(id, scope, entries = []) {
    const owner = this.ownerOf(id) || "";
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("UPDATE boards SET private = ?, updated_at = ? WHERE id = ?", SCOPES[scope] || 0, new Date().toISOString(), id);
      this.sql.exec("DELETE FROM shares WHERE board = ?", id);
      if (scope === "some") for (const [person, email] of entries) if (person !== owner) this.sql.exec("INSERT OR IGNORE INTO shares (board, person, email) VALUES (?, ?, ?)", id, person, email || "");
    });
    if (scope === "all") return null;
    return [owner, ...(scope === "some" ? this.sql.exec("SELECT person FROM shares WHERE board = ?", id).toArray().map((r) => r.person) : [])].filter(Boolean);
  }
  // 公開範囲と、見られる人（名前・アイコン・メール。まだログインしたことのない人は、足したときのメール）
  shareInfo(id, me, admin = false) {
    const b = this.sql.exec("SELECT owner, private FROM boards WHERE id = ?", id).toArray()[0]; if (!b) return null;
    const person = (pid, email) => { const r = this.personRow(pid); return r ? { id: pid, name: r.name, icon: r.icon, email: r.email, joined: true } : { id: pid, name: "", icon: "", email: email || "", joined: false }; };
    const people = this.sql.exec("SELECT person, email FROM shares WHERE board = ?", id).toArray().map((r) => person(r.person, r.email));
    return { scope: SCOPE_OF(b.private), owner: b.owner ? person(b.owner, "") : null, people: b.private === 2 ? people : [], mine: !!admin || !b.owner || b.owner === me };
  }
  typeOf(id) { const r = this.sql.exec("SELECT type FROM boards WHERE id = ?", id).toArray()[0]; return r ? r.type : null; }
  create(name, type = "er", owner = "", scope = "all", entries = []) {
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    const now = new Date().toISOString(), sc = owner ? scope : "all"; // 作った人が分からないときは、みんなにしかできない
    this.sql.exec("INSERT INTO boards (id, name, type, owner, private, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)", id, name, type, owner || "", SCOPES[sc] || 0, now, now);
    if (sc === "some") for (const [person, email] of entries) if (person !== owner) this.sql.exec("INSERT OR IGNORE INTO shares (board, person, email) VALUES (?, ?, ?)", id, person, email || "");
    const shareN = sc === "some" ? this.sql.exec("SELECT COUNT(*) AS n FROM shares WHERE board = ?", id).toArray()[0].n : 0;
    return { id, name, type, createdAt: now, updatedAt: now, private: sc !== "all", scope: sc, shareN, mine: !!owner };
  }
  rename(id, name) { this.sql.exec("UPDATE boards SET name = ?, updated_at = ? WHERE id = ?", name, new Date().toISOString(), id); }
  setType(id, type) { this.sql.exec("UPDATE boards SET type = ?, updated_at = ? WHERE id = ?", type, new Date().toISOString(), id); }
  touch(id) { this.sql.exec("UPDATE boards SET updated_at = ? WHERE id = ?", new Date().toISOString(), id); }
  remove(id) { this.sql.exec("DELETE FROM boards WHERE id = ?", id); this.sql.exec("DELETE FROM shares WHERE board = ?", id); }
}

// 1つの図の中身（1件 = 1行。coll は入れ物の種類、id は表や線の id、data は中身の JSON）
export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (coll, id))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS counts (day TEXT PRIMARY KEY, n INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS hist (id TEXT PRIMARY KEY, at TEXT NOT NULL, by TEXT NOT NULL DEFAULT '', label TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL DEFAULT 0, auto INTEGER NOT NULL DEFAULT 0, h TEXT NOT NULL DEFAULT '', data TEXT NOT NULL)");
    // 図に貼った画像（図形の img にこの id が入る）。図形を消しても、履歴から戻せるように画像は残す（図を消すと全部消える）
    this.sql.exec("CREATE TABLE IF NOT EXISTS imgs (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, size INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT '', at TEXT NOT NULL)");
    this.pres = { day: "", n: 0, saved: 0 };
  }

  // 公開範囲が変わったとき：もう見られない人のつなぎを切る（4003。画面は一覧に戻る）。管理者は切らない
  kick(allowed) {
    const ok = new Set(allowed || []);
    for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (!a || (!a.admin && !ok.has(a.by))) { try { ws.close(4003, "forbidden"); } catch (_) {} } }
  }

  // ---- 画像 ----
  async image(request, url) {
    const iid = (url.pathname.match(/\/img\/([^/]+)$/) || [])[1];
    if (iid) {
      const r = this.sql.exec("SELECT mime, data FROM imgs WHERE id = ?", iid).toArray()[0];
      if (!r) return text("画像が見つかりません", 404);
      return new Response(r.data, { headers: { "content-type": r.mime, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
    }
    const mime = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!IMG_TYPES.includes(mime)) return text("PNG・JPEG・WebP・GIF の画像を送ってください", 415);
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return text("画像が空です", 400);
    if (buf.byteLength > IMG_MAX) return text("画像が大きすぎます（5MB まで）", 413);
    const id = "i" + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
    this.sql.exec("INSERT INTO imgs (id, mime, data, size, by, at) VALUES (?, ?, ?, ?, ?, ?)", id, mime, buf, buf.byteLength, request.headers.get("x-er-user") || "", new Date().toISOString());
    return Response.json({ id, size: buf.byteLength });
  }
  // 書き出し用：今の図形が使っている画像（JSON に入れるので base64）
  imagesInUse() {
    const ids = new Set();
    for (const r of this.sql.exec("SELECT data FROM docs WHERE coll = 'nodes'").toArray()) { try { const d = JSON.parse(r.data); if (d && typeof d.img === "string" && IMG_ID_RE.test(d.img)) ids.add(d.img); } catch (_) {} }
    const out = {};
    for (const id of ids) { const r = this.sql.exec("SELECT mime, data FROM imgs WHERE id = ?", id).toArray()[0]; if (r) out[id] = { mime: r.mime, data: b64(r.data) }; }
    return out;
  }
  // 取り込み：JSON に入っていた画像を保存する（同じ id がもうあれば、そのまま）
  putImages(images, by) {
    let n = 0;
    for (const [id, v] of Object.entries(images || {})) {
      if (!IMG_ID_RE.test(id) || !v || !IMG_TYPES.includes(v.mime) || typeof v.data !== "string") continue;
      let u; try { u = unb64(v.data); } catch (_) { continue; }
      if (!u.byteLength || u.byteLength > IMG_MAX) continue;
      this.sql.exec("INSERT OR IGNORE INTO imgs (id, mime, data, size, by, at) VALUES (?, ?, ?, ?, ?, ?)", id, v.mime, u.buffer, u.byteLength, by || "", new Date().toISOString());
      n++;
    }
    return n;
  }

  // カーソルの受け取りを数える（1日の上限を超えたら止める）。書き込みを減らすため、200通ごとに保存する
  countPres() {
    const day = new Date().toISOString().slice(0, 10);
    if (this.pres.day !== day) { const r = this.sql.exec("SELECT n FROM counts WHERE day = ?", day).toArray()[0]; this.pres = { day, n: r ? r.n : 0, saved: r ? r.n : 0 }; }
    this.pres.n++;
    if (this.pres.n - this.pres.saved >= 200) { this.sql.exec("INSERT INTO counts (day, n) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET n = excluded.n", day, this.pres.n); this.pres.saved = this.pres.n; }
    return this.pres.n <= (Number(this.env && this.env.PRES_CAP) || PRES_CAP); // 上限は wrangler.jsonc の vars で変えられる（PRES_CAP）
  }
  getDoc(coll, id) { const r = this.sql.exec("SELECT data FROM docs WHERE coll = ? AND id = ?", coll, id).toArray()[0]; return r ? JSON.parse(r.data) : null; }
  // コメント・絵文字・票は本人のものだけ書ける（解決済みにする・最初の書き込みの人がやりとりごと消す、は別に許す）
  //   票（votes）の id は「付箋の id.人の id」、members の id は人の id
  mayWrite(m, uid) {
    if (m.coll === "reactions") return m.type === "set" ? m.data.by === uid : m.id.endsWith("." + uid);
    if (m.coll === "votes") return !!uid && m.id.endsWith("." + uid) && (m.type !== "set" || m.data.by === uid);
    if (m.coll === "members") return !!uid && m.id === uid && (m.type !== "set" || m.data.by === uid);
    if (m.coll !== "comments") return true;
    const old = this.getDoc("comments", m.id);
    if (m.type === "set") return old ? old.author === m.data.author && (old.author === uid || (!old.thread && old.text === m.data.text)) : m.data.author === uid;
    if (!old) return true;
    if (old.author === uid) return true;
    const root = old.thread ? this.getDoc("comments", old.thread) : null;
    return !!(root && root.author === uid);
  }
  peersExcept(ws) {
    const out = [];
    for (const w of this.ctx.getWebSockets()) { if (w === ws) continue; const a = w.deserializeAttachment(); if (a && !a.quiet) out.push({ peer: a.peer, by: a.by, presence: a.pres || {} }); } // quiet（管理者がふだん見られない図を開いている）は出さない
    return out;
  }
  sendOthers(ws, msg) { const t = JSON.stringify(msg); for (const w of this.ctx.getWebSockets()) if (w !== ws) { try { w.send(t); } catch (_) {} } }

  // ---- 変更の履歴 ----
  histList() { return this.sql.exec("SELECT id, at, by, label, size, auto, h FROM hist ORDER BY at DESC").toArray().map((r) => ({ ...r, auto: !!r.auto })); }
  histAdd({ label, auto, h, data }, by) {
    const id = "h" + Date.now().toString(36) + crypto.randomUUID().replace(/-/g, "").slice(0, 6), text = JSON.stringify(data), at = new Date().toISOString();
    this.sql.exec("INSERT INTO hist (id, at, by, label, size, auto, h, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, at, by || "", String(label || "").slice(0, 80), text.length, auto ? 1 : 0, String(h || "").slice(0, 40), text);
    const all = this.histList();
    if (all.length > HIST_KEEP) for (const o of all.slice(HIST_KEEP).sort((a, b) => (a.auto === b.auto ? 0 : a.auto ? -1 : 1))) this.sql.exec("DELETE FROM hist WHERE id = ?", o.id);
    return { id, at, by: by || "", label: String(label || "").slice(0, 80), size: text.length, auto: !!auto, h: h || "" };
  }
  contentNow() { const out = {}; for (const d of this.allDocs()) if (CONTENT.includes(d.coll)) (out[d.coll] = out[d.coll] || {})[d.id] = d.data; return out; }
  async history(request, url) {
    const hid = (url.pathname.match(/\/history\/([A-Za-z0-9_-]+)$/) || [])[1], by = request.headers.get("x-er-user") || "";
    if (!hid && request.method === "GET") return Response.json(this.histList());
    if (!hid && request.method === "POST") {
      let body; try { body = await request.json(); } catch (_) { return text("JSON として読めません", 400); }
      if (!body || !body.data || typeof body.data !== "object") return text("中身がありません", 400);
      if (body.auto && request.headers.get("x-er-quiet") === "1") return Response.json({ skipped: true }); // 管理者がふだん見られない図を開いたとき：開いたときの自動の版は残さない
      const data = Object.fromEntries(Object.entries(body.data).filter(([c, v]) => CONTENT.includes(c) && v && typeof v === "object"));
      if (JSON.stringify(data).length > 8000000) return text("中身が大きすぎて残せません", 413);
      return Response.json(this.histAdd({ label: body.label, auto: !!body.auto, h: body.h, data }, by));
    }
    const r = hid && this.sql.exec("SELECT data FROM hist WHERE id = ?", hid).toArray()[0];
    if (!r) return text("その版は見つかりません", 404);
    if (request.method === "GET") return new Response(r.data, { headers: { "content-type": "application/json; charset=utf-8" } });
    if (request.method === "DELETE") { this.sql.exec("DELETE FROM hist WHERE id = ?", hid); return Response.json({ ok: true }); }
    return text("使えない操作です", 405);
  }

  allDocs() {
    return this.sql.exec("SELECT coll, id, data FROM docs").toArray().map((r) => ({ coll: r.coll, id: r.id, data: JSON.parse(r.data) }));
  }

  broadcast(msg) {
    const t = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(t); } catch (_) {} }
  }

  // 図を消すとき：つないでいる人を切って、中身を全部消す
  async wipe() {
    for (const ws of this.ctx.getWebSockets()) { try { ws.close(1000, "deleted"); } catch (_) {} }
    await this.ctx.storage.deleteAll();
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (/\/history(\/[^/]+)?$/.test(url.pathname)) return this.history(request, url);
    if (/\/img(\/[^/]+)?$/.test(url.pathname)) return this.image(request, url);
    if (url.pathname.endsWith("/export")) {
      const out = Object.fromEntries(COLLS.map((c) => [c, {}]));
      for (const d of this.allDocs()) out[d.coll][d.id] = d.data;
      const images = this.imagesInUse(); if (Object.keys(images).length) out.images = images; // 図に貼った画像（複製・バックアップから戻すときに使う）
      return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="er-board.json"' } });
    }
    if (url.pathname.endsWith("/import")) {
      if (request.method !== "POST") return text("POST で送ってください", 405);
      let body;
      try { body = await request.json(); } catch (_) { return text("JSON として読めません", 400); }
      if (!body || typeof body !== "object") return text("中身がありません", 400);
      // 入れ替える前の中身を、履歴に自動で残す（空でなければ）
      const before = this.contentNow();
      if (Object.entries(before).some(([c, m]) => c !== "meta" && Object.keys(m).length)) this.histAdd({ label: "入れ替え前（自動）", auto: true, h: await hashOf(before), data: before }, request.headers.get("x-er-user") || "");
      let n = 0;
      if (body.images && typeof body.images === "object") this.putImages(body.images, request.headers.get("x-er-user") || ""); // 画像は消さずに足すだけ（履歴から戻すときにも使う）
      this.ctx.storage.transactionSync(() => {
        this.sql.exec("DELETE FROM docs");
        for (const c of COLLS) {
          for (const [id, data] of Object.entries(body[c] || {})) {
            if (!data || typeof data !== "object") continue;
            this.sql.exec("INSERT INTO docs (coll, id, data) VALUES (?, ?, ?)", c, String(id), JSON.stringify(data));
            n++;
          }
        }
      });
      this.broadcast({ type: "snapshot", docs: this.allDocs() });
      return Response.json({ ok: true, count: n });
    }
    // ここまで来たら WebSocket。つないだ人に今の中身と、今見ている人を送る
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const att = { peer: crypto.randomUUID().replace(/-/g, "").slice(0, 12), by: request.headers.get("x-er-user") || null, pres: {} };
    if (request.headers.get("x-er-admin") === "1") att.admin = true; // 管理者（公開範囲が変わっても切らない）
    if (request.headers.get("x-er-quiet") === "1") att.quiet = true; // 管理者が、ふだん見られない図を開いている：ほかの人の「今見ている人」に出さない
    server.serializeAttachment(att);
    server.send(JSON.stringify({ type: "snapshot", docs: this.allDocs() }));
    server.send(JSON.stringify({ type: "hello", peer: att.peer, by: att.by, peers: this.peersExcept(server) }));
    if (!att.quiet) this.sendOthers(server, { type: "pres", peer: att.peer, by: att.by, presence: {} });
    return new Response(null, { status: 101, webSocket: client });
  }

  // 画面から届いた変更を保存して、つないでいる全員に配る
  async webSocketMessage(ws, message) {
    let m;
    try { m = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message)); } catch (_) { return; }
    const att = ws.deserializeAttachment() || {};
    if (m && m.type === "resync") { ws.send(JSON.stringify({ type: "snapshot", docs: this.allDocs() })); return; }
    if (m && m.type === "pres") {
      // カーソル：形を確かめて、ほかの人に配るだけ（保存しない）。quiet の人のカーソルは配らない
      if (att.quiet) return;
      if (!this.countPres()) { ws.send(JSON.stringify({ type: "pres-off" })); return; }
      const c = m.presence && Array.isArray(m.presence.c) && m.presence.c.length === 2 && m.presence.c.every((v) => typeof v === "number" && isFinite(v)) ? [Math.round(m.presence.c[0]), Math.round(m.presence.c[1])] : null;
      const k = m.presence && typeof m.presence.k === "string" && ID_RE.test(m.presence.k) ? m.presence.k : null; // カンバン：開いているカード
      att.pres = { ...(c ? { c } : {}), ...(k ? { k } : {}) };
      ws.serializeAttachment(att);
      this.sendOthers(ws, { type: "pres", peer: att.peer, by: att.by, presence: att.pres });
      return;
    }
    const reply = (ok, code) => ws.send(JSON.stringify({ type: "ack", req: m.req, ok, code }));
    if (!m || !COLLS.includes(m.coll) || typeof m.id !== "string" || !m.id || m.id.length > 200) return reply(false, "invalid_argument");
    if ((m.type === "set" && (!m.data || typeof m.data !== "object")) || ((m.type === "set" || m.type === "delete") && !this.mayWrite(m, att.by))) return reply(false, "invalid_argument");
    if (att.quiet && m.coll === "members") return reply(true); // quiet の人は、図を開いた人（カンバンの担当の候補）に入れない
    if (m.type === "set") {
      this.sql.exec("INSERT INTO docs (coll, id, data) VALUES (?, ?, ?) ON CONFLICT (coll, id) DO UPDATE SET data = excluded.data", m.coll, m.id, JSON.stringify(m.data));
      this.broadcast({ type: "change", coll: m.coll, id: m.id, data: m.data });
    } else if (m.type === "delete") {
      this.sql.exec("DELETE FROM docs WHERE coll = ? AND id = ?", m.coll, m.id);
      this.broadcast({ type: "change", coll: m.coll, id: m.id, data: null });
    } else return reply(false, "invalid_argument");
    reply(true);
  }

  async webSocketClose(ws, code, reason, wasClean) {
    const a = ws.deserializeAttachment();
    if (a && !a.quiet) this.sendOthers(ws, { type: "left", peer: a.peer });
  }
}

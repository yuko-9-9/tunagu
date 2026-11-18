// ER図アプリの裏側（Cloudflare Worker ＋ Durable Object）
//   /                       図の一覧（public/index.html）
//   /b/<id>                 図の画面（ER図は public/editor.html、カンバンは public/kanban.html、
//                           フローチャート・付箋ボード・画面遷移図は public/flow.html。種類は window.__flowKind で渡す）
//   /api/boards             図の一覧を返す（GET）／図を作る（POST { name, type }。type は TYPES のどれか）
//   図を作った人は、その図を「自分だけ」（非公開）にできる。非公開の図は、作った人以外には一覧にも出ず、開けない（404）
//   /api/boards/<id>        名前・種類・公開を変える（PATCH { name, type, private }。private は作った人だけ。type は自由ボード・フローチャート・付箋ボード・画面遷移図のあいだだけ）／図を消す（DELETE）
//   /api/b/<id>/ws          図の画面とつなぎっぱなしにする通り道（WebSocket）。変更をみんなに配る
//   /api/b/<id>/export      図の中身を JSON で書き出す
//   /api/b/<id>/import      図の中身を JSON で入れ直す（今ある中身は置きかわる。その前の中身は履歴に自動で残す）
//   /api/b/<id>/history     変更の履歴：一覧（GET）／版を残す（POST { label, auto, h, data }）
//   /api/b/<id>/history/<版> その版の中身（GET）／消す（DELETE）
//   /api/me                 自分のアカウント（GET）／名前とアイコンを変える（PUT { name, icon }）
//   /api/people?ids=a,b     ほかの人の名前とアイコン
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
  return { id: await userIdOf(email), email: email.toLowerCase(), idpName };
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;
    const registry = env.BOARDS.getByName("all"); // 図の一覧と、人（名前・アイコン）は1か所にまとめて持つ
    const me = await whoAmI(request, env, ctx, url);
    if (!me) return text(loginHelp(request, env), 401);

    if (p === "/api/me") {
      if (request.method === "GET") return Response.json(await registry.touchPerson(me));
      if (request.method === "PUT") {
        const body = await request.json().catch(() => ({}));
        const name = String(body.name || "").trim().slice(0, 40);
        const icon = typeof body.icon === "string" ? body.icon : "";
        if (!name) return text("名前を入れてください", 400);
        if (icon && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(icon) || icon.length > 300000)) return text("アイコンの画像を読めませんでした", 400);
        await registry.touchPerson(me);
        return Response.json(await registry.setProfile(me.id, name, icon));
      }
      return text("使えない操作です", 405);
    }
    if (p === "/api/people") {
      const ids = (url.searchParams.get("ids") || "").split(",").filter((x) => /^u_[0-9a-f]{20}$/.test(x)).slice(0, 200);
      return Response.json(await registry.people(ids));
    }

    if (p === "/api/boards") {
      if (request.method === "GET") return Response.json(await registry.list(me.id));
      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const name = String(body.name || "").trim().slice(0, 200) || "名前のない図";
        const type = TYPES.includes(body.type) ? body.type : "er";
        return Response.json(await registry.create(name, type, me.id, !!body.private));
      }
      return text("使えない操作です", 405);
    }

    let m = p.match(/^\/api\/boards\/([^/]+)$/);
    if (m) {
      const id = m[1];
      if (!ID_RE.test(id) || !(await registry.canSee(id, me.id))) return text("図が見つかりません", 404);
      if (request.method === "PATCH") {
        const body = await request.json().catch(() => ({}));
        const name = String(body.name || "").trim().slice(0, 200);
        if (name) await registry.rename(id, name);
        if (body.type !== undefined) {
          const was = await registry.typeOf(id);
          if (!FLOW_FAMILY.includes(was) || !FLOW_FAMILY.includes(body.type)) return text("この種類には変えられません", 400);
          await registry.setType(id, body.type);
        }
        if (body.private !== undefined) { // 自分だけ（非公開）⇔ みんな：作った人だけ。作った人が記録されていない図（公開範囲の機能より前に作った図）は、最初に変えた人を作った人にする
          const owner = await registry.ownerOf(id);
          if (owner && owner !== me.id) return text("この図を作った人だけが変えられます", 403);
          if (!owner) await registry.setOwner(id, me.id);
          await registry.setPrivate(id, !!body.private);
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
      if (!ID_RE.test(id) || !(await registry.canSee(id, me.id))) return text("図が見つかりません", 404);
      if (what === "ws" && request.headers.get("Upgrade") !== "websocket") return text("WebSocket でつないでください", 426);
      if (what === "import") await registry.touch(id);
      const h = new Headers(request.headers); h.set("x-er-user", me.id); // 図の中で、だれの書き込み・カーソルかを分かるようにする
      const res = await env.BOARD.getByName(id).fetch(new Request(request, { headers: h }));
      if (what !== "export" || !res.ok) return res;
      // 書き出し：図の種類も入れておく（JSON から作るときに、ER図かフローチャートかを分かるように）
      const type = await registry.typeOf(id), out = { type, ...(await res.json()) };
      return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${TYPES.includes(type) ? type : "er"}-board.json"` } });
    }

    m = p.match(/^\/api\/b\/([^/]+)\/history(?:\/([A-Za-z0-9_-]{1,40}))?$/);
    if (m) {
      if (!ID_RE.test(m[1]) || !(await registry.canSee(m[1], me.id))) return text("図が見つかりません", 404);
      const h = new Headers(request.headers); h.set("x-er-user", me.id);
      return env.BOARD.getByName(m[1]).fetch(new Request(request, { headers: h }));
    }

    m = p.match(/^\/b\/([^/]+)\/?$/);
    if (m) {
      if (!ID_RE.test(m[1]) || !(await registry.canSee(m[1], me.id))) return text("図が見つかりません。図の一覧（/）から開いてください", 404);
      const type = await registry.typeOf(m[1]), page = PAGE_OF(type);
      // 図の画面のファイルを返す（種類ごと）。種類はあとから変わるので、ブラウザに残さない（If-None-Match を渡すと 304 で古い種類のまま開くため、条件なしで取る）
      const asset = await env.ASSETS.fetch(new Request(new URL(page, url), { method: "GET" }));
      if (!asset.ok) return asset;
      const res = new Response(asset.body, asset); res.headers.delete("etag"); res.headers.set("cache-control", "no-store");
      // 左上の「一覧」「ほかの図」（public/lib/nav.js。アプリだけ）。フローチャートの画面は自由ボード・付箋ボード・画面遷移図でも使うので、どの種類かも教える
      return new HTMLRewriter().on("head", { element(e) {
        if (page === "/flow") e.prepend(`<script>window.__flowKind = ${JSON.stringify(type)};</script>`, { html: true });
        e.append(`<script src="/lib/nav.js" defer></script>`, { html: true });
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
  }
  personRow(id) { const r = this.sql.exec("SELECT id, email, name, icon, idp_name FROM people WHERE id = ?", id).toArray()[0]; return r ? { id: r.id, email: r.email, name: r.name || r.idp_name || "", icon: r.icon || "", needsSetup: !r.name } : null; }
  touchPerson(me) {
    this.sql.exec("INSERT INTO people (id, email, idp_name, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET email = excluded.email, idp_name = CASE WHEN excluded.idp_name <> '' THEN excluded.idp_name ELSE people.idp_name END", me.id, me.email, me.idpName || "", new Date().toISOString());
    return this.personRow(me.id);
  }
  setProfile(id, name, icon) { this.sql.exec("UPDATE people SET name = ?, icon = ?, updated_at = ? WHERE id = ?", name, icon, new Date().toISOString(), id); return this.personRow(id); }
  people(ids) { const out = {}; for (const id of ids) { const r = this.personRow(id); if (r) { delete r.needsSetup; out[id] = r; } } return out; }
  // 一覧：みんなの図と、自分が作った非公開の図。mine は公開範囲を変えられるか（自分が作った図か、作った人が記録されていない図）。claim は作った人が記録されていない図（変えると自分が作った人になる）
  list(me) { return this.sql.exec("SELECT id, name, type, owner, private, created_at AS createdAt, updated_at AS updatedAt FROM boards WHERE private = 0 OR owner = ? ORDER BY created_at DESC", me).toArray().map((r) => ({ id: r.id, name: r.name, type: r.type, createdAt: r.createdAt, updatedAt: r.updatedAt, private: !!r.private, mine: !r.owner || r.owner === me, claim: !r.owner })); }
  has(id) { return this.sql.exec("SELECT 1 FROM boards WHERE id = ?", id).toArray().length > 0; }
  canSee(id, me) { return this.sql.exec("SELECT 1 FROM boards WHERE id = ? AND (private = 0 OR owner = ?)", id, me).toArray().length > 0; }
  ownerOf(id) { const r = this.sql.exec("SELECT owner FROM boards WHERE id = ?", id).toArray()[0]; return r ? r.owner : null; }
  setOwner(id, owner) { this.sql.exec("UPDATE boards SET owner = ? WHERE id = ? AND owner = ''", owner, id); }
  setPrivate(id, on) { this.sql.exec("UPDATE boards SET private = ?, updated_at = ? WHERE id = ?", on ? 1 : 0, new Date().toISOString(), id); }
  typeOf(id) { const r = this.sql.exec("SELECT type FROM boards WHERE id = ?", id).toArray()[0]; return r ? r.type : null; }
  create(name, type = "er", owner = "", priv = false) {
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    const now = new Date().toISOString();
    this.sql.exec("INSERT INTO boards (id, name, type, owner, private, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)", id, name, type, owner || "", priv && owner ? 1 : 0, now, now);
    return { id, name, type, createdAt: now, updatedAt: now, private: !!(priv && owner), mine: !!owner };
  }
  rename(id, name) { this.sql.exec("UPDATE boards SET name = ?, updated_at = ? WHERE id = ?", name, new Date().toISOString(), id); }
  setType(id, type) { this.sql.exec("UPDATE boards SET type = ?, updated_at = ? WHERE id = ?", type, new Date().toISOString(), id); }
  touch(id) { this.sql.exec("UPDATE boards SET updated_at = ? WHERE id = ?", new Date().toISOString(), id); }
  remove(id) { this.sql.exec("DELETE FROM boards WHERE id = ?", id); }
}

// 1つの図の中身（1件 = 1行。coll は入れ物の種類、id は表や線の id、data は中身の JSON）
export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (coll, id))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS counts (day TEXT PRIMARY KEY, n INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS hist (id TEXT PRIMARY KEY, at TEXT NOT NULL, by TEXT NOT NULL DEFAULT '', label TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL DEFAULT 0, auto INTEGER NOT NULL DEFAULT 0, h TEXT NOT NULL DEFAULT '', data TEXT NOT NULL)");
    this.pres = { day: "", n: 0, saved: 0 };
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
    for (const w of this.ctx.getWebSockets()) { if (w === ws) continue; const a = w.deserializeAttachment(); if (a) out.push({ peer: a.peer, by: a.by, presence: a.pres || {} }); }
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
    if (url.pathname.endsWith("/export")) {
      const out = Object.fromEntries(COLLS.map((c) => [c, {}]));
      for (const d of this.allDocs()) out[d.coll][d.id] = d.data;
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
    server.serializeAttachment(att);
    server.send(JSON.stringify({ type: "snapshot", docs: this.allDocs() }));
    server.send(JSON.stringify({ type: "hello", peer: att.peer, by: att.by, peers: this.peersExcept(server) }));
    this.sendOthers(server, { type: "pres", peer: att.peer, by: att.by, presence: {} });
    return new Response(null, { status: 101, webSocket: client });
  }

  // 画面から届いた変更を保存して、つないでいる全員に配る
  async webSocketMessage(ws, message) {
    let m;
    try { m = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message)); } catch (_) { return; }
    const att = ws.deserializeAttachment() || {};
    if (m && m.type === "resync") { ws.send(JSON.stringify({ type: "snapshot", docs: this.allDocs() })); return; }
    if (m && m.type === "pres") {
      // カーソル：形を確かめて、ほかの人に配るだけ（保存しない）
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
    if (a) this.sendOthers(ws, { type: "left", peer: a.peer });
  }
}

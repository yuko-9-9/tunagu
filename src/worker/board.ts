// 1つの図の中身（1件 = 1行。coll は入れ物の種類、id は表や線の id、data は中身の JSON）。図1枚ごとに1つ
//   画面とは WebSocket でつなぎっぱなしにして、変更をつないでいる全員に配る（つなぎは休ませられる形：acceptWebSocket）
import { DurableObject } from "cloudflare:workers";
import { LIMITS, boxName, guardOf, type Spend, type Why } from "./demo";
import { COLLS, CONTENT, HIST_KEEP, ID_RE, IMG_ID_RE, IMG_MAX, IMG_TYPES, PRES_CAP, b64, hashOf, isColl, text, unb64, type Coll } from "./shared";

type Json = Record<string, unknown>;
type Doc = { coll: Coll; id: string; data: Json };
// WebSocket ごとに覚えておくこと（休ませても残る）
//   by：だれか／pres：カーソル／admin：管理者（公開範囲が変わっても切らない）
//   quiet：管理者が、ふだん見られない図を開いている（ほかの人の「今見ている人」に出さない）
//   box・ip・use：デモ版。箱の番号・IP・まだ伝えていない使った量（demo.ts）
//   b・t0・n・cm：操作の記録（お試し環境。AUDIT が "1"）。図の id・つないだ時刻・変えた数・そのうちコメント
type Att = { peer: string; by: string | null; pres: { c?: [number, number]; k?: string }; admin?: true; quiet?: true; b?: string; t0?: string; n?: number; cm?: number; box?: string; ip?: string; use?: Required<Spend> };
// 画面から届くもの
type Msg = { type?: string; req?: unknown; coll?: unknown; id?: unknown; data?: unknown; presence?: { c?: unknown; k?: unknown } };
type HistRow = { id: string; at: string; by: string; label: string; size: number; auto: boolean; h: string };

export class Board extends DurableObject<Env> {
  sql: SqlStorage;
  pres = { day: "", n: 0, saved: 0 };
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (coll, id))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS counts (day TEXT PRIMARY KEY, n INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS hist (id TEXT PRIMARY KEY, at TEXT NOT NULL, by TEXT NOT NULL DEFAULT '', label TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL DEFAULT 0, auto INTEGER NOT NULL DEFAULT 0, h TEXT NOT NULL DEFAULT '', data TEXT NOT NULL)");
    // 図に貼った画像（図形の img にこの id が入る）。図形を消しても、履歴から戻せるように画像は残す（図を消すと全部消える）
    this.sql.exec("CREATE TABLE IF NOT EXISTS imgs (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, size INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT '', at TEXT NOT NULL)");
  }
  att(ws: WebSocket): Att | null { return ws.deserializeAttachment() as Att | null; }

  // 公開範囲が変わったとき：もう見られない人のつなぎを切る（4003。画面は一覧に戻る）。管理者は切らない
  kick(allowed: string[] | null): void {
    const ok = new Set(allowed || []);
    for (const ws of this.ctx.getWebSockets()) { const a = this.att(ws); if (!a || (!a.admin && !ok.has(a.by || ""))) { try { ws.close(4003, "forbidden"); } catch (_) {} } }
  }

  // ---- 画像 ----
  async image(request: Request, url: URL): Promise<Response> {
    const iid = (url.pathname.match(/\/img\/([^/]+)$/) || [])[1];
    if (iid) {
      const r = this.sql.exec<{ mime: string; data: ArrayBuffer }>("SELECT mime, data FROM imgs WHERE id = ?", iid).toArray()[0];
      if (!r) return text("画像が見つかりません", 404);
      return new Response(r.data, { headers: { "content-type": r.mime, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
    }
    const mime = String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!IMG_TYPES.includes(mime)) return text("PNG・JPEG・WebP・GIF の画像を送ってください", 415);
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return text("画像が空です", 400);
    if (buf.byteLength > IMG_MAX) return text("画像が大きすぎます（5MB まで）", 413);
    const no = await this.pay(request, { w: 1, b: buf.byteLength }); if (no) return no;
    const id = "i" + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
    this.sql.exec("INSERT INTO imgs (id, mime, data, size, by, at) VALUES (?, ?, ?, ?, ?, ?)", id, mime, buf, buf.byteLength, request.headers.get("x-er-user") || "", new Date().toISOString());
    return Response.json({ id, size: buf.byteLength });
  }
  // 書き出し用：今の図形が使っている画像（JSON に入れるので base64）
  imagesInUse(): Record<string, { mime: string; data: string }> {
    const ids = new Set<string>();
    for (const r of this.sql.exec<{ data: string }>("SELECT data FROM docs WHERE coll = 'nodes'").toArray()) { try { const d = JSON.parse(r.data); if (d && typeof d.img === "string" && IMG_ID_RE.test(d.img)) ids.add(d.img); } catch (_) {} }
    const out: Record<string, { mime: string; data: string }> = {};
    for (const id of ids) { const r = this.sql.exec<{ mime: string; data: ArrayBuffer }>("SELECT mime, data FROM imgs WHERE id = ?", id).toArray()[0]; if (r) out[id] = { mime: r.mime, data: b64(r.data) }; }
    return out;
  }
  // 取り込み：JSON に入っていた画像を保存する（同じ id がもうあれば、そのまま）
  putImages(images: Record<string, { mime?: unknown; data?: unknown }>, by: string): number {
    let n = 0;
    for (const [id, v] of Object.entries(images || {})) {
      if (!IMG_ID_RE.test(id) || !v || typeof v.mime !== "string" || !IMG_TYPES.includes(v.mime) || typeof v.data !== "string") continue;
      let u: Uint8Array; try { u = unb64(v.data); } catch (_) { continue; }
      if (!u.byteLength || u.byteLength > IMG_MAX) continue;
      this.sql.exec("INSERT OR IGNORE INTO imgs (id, mime, data, size, by, at) VALUES (?, ?, ?, ?, ?, ?)", id, v.mime, u.buffer, u.byteLength, by || "", new Date().toISOString());
      n++;
    }
    return n;
  }

  // カーソルの受け取りを数える（1日の上限を超えたら止める）。書き込みを減らすため、200通ごとに保存する
  countPres(): boolean {
    const day = new Date().toISOString().slice(0, 10);
    if (this.pres.day !== day) { const r = this.sql.exec<{ n: number }>("SELECT n FROM counts WHERE day = ?", day).toArray()[0]; this.pres = { day, n: r ? r.n : 0, saved: r ? r.n : 0 }; }
    this.pres.n++;
    if (this.pres.n - this.pres.saved >= 200) { this.sql.exec("INSERT INTO counts (day, n) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET n = excluded.n", day, this.pres.n); this.pres.saved = this.pres.n; }
    return this.pres.n <= (Number((this.env as { PRES_CAP?: string }).PRES_CAP) || PRES_CAP); // 上限は wrangler.jsonc の vars で変えられる（PRES_CAP）
  }
  getDoc(coll: string, id: string): Json | null { const r = this.sql.exec<{ data: string }>("SELECT data FROM docs WHERE coll = ? AND id = ?", coll, id).toArray()[0]; return r ? JSON.parse(r.data) : null; }
  // コメント・絵文字・票は本人のものだけ書ける（解決済みにする・最初の書き込みの人がやりとりごと消す、は別に許す）
  //   票（votes）の id は「付箋の id.人の id」、members の id は人の id
  mayWrite(m: { type?: string; coll: Coll; id: string; data?: Json }, uid: string | null): boolean {
    const d = m.data || {};
    if (m.coll === "reactions") return m.type === "set" ? d.by === uid : m.id.endsWith("." + uid);
    if (m.coll === "votes") return !!uid && m.id.endsWith("." + uid) && (m.type !== "set" || d.by === uid);
    if (m.coll === "members") return !!uid && m.id === uid && (m.type !== "set" || d.by === uid);
    if (m.coll !== "comments") return true;
    const old = this.getDoc("comments", m.id);
    if (m.type === "set") return old ? old.author === d.author && (old.author === uid || (!old.thread && old.text === d.text)) : d.author === uid;
    if (!old) return true;
    if (old.author === uid) return true;
    const root = old.thread ? this.getDoc("comments", String(old.thread)) : null;
    return !!(root && root.author === uid);
  }
  peersExcept(ws: WebSocket) {
    const out: { peer: string; by: string | null; presence: Att["pres"] }[] = [];
    for (const w of this.ctx.getWebSockets()) { if (w === ws) continue; const a = this.att(w); if (a && !a.quiet) out.push({ peer: a.peer, by: a.by, presence: a.pres || {} }); } // quiet（管理者がふだん見られない図を開いている）は出さない
    return out;
  }
  sendOthers(ws: WebSocket, msg: unknown): void { const t = JSON.stringify(msg); for (const w of this.ctx.getWebSockets()) if (w !== ws) { try { w.send(t); } catch (_) {} } }

  // ---- 変更の履歴 ----
  histList(): HistRow[] { return this.sql.exec<Omit<HistRow, "auto"> & { auto: number }>("SELECT id, at, by, label, size, auto, h FROM hist ORDER BY at DESC").toArray().map((r) => ({ ...r, auto: !!r.auto })); }
  histAdd({ label, auto, h, data }: { label?: unknown; auto?: unknown; h?: unknown; data: unknown }, by: string): HistRow {
    const id = "h" + Date.now().toString(36) + crypto.randomUUID().replace(/-/g, "").slice(0, 6), txt = JSON.stringify(data), at = new Date().toISOString();
    this.sql.exec("INSERT INTO hist (id, at, by, label, size, auto, h, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, at, by || "", String(label || "").slice(0, 80), txt.length, auto ? 1 : 0, String(h || "").slice(0, 40), txt);
    const all = this.histList();
    if (all.length > HIST_KEEP) for (const o of all.slice(HIST_KEEP).sort((a, b) => (a.auto === b.auto ? 0 : a.auto ? -1 : 1))) this.sql.exec("DELETE FROM hist WHERE id = ?", o.id);
    return { id, at, by: by || "", label: String(label || "").slice(0, 80), size: txt.length, auto: !!auto, h: (h as string) || "" };
  }
  contentNow(): Partial<Record<Coll, Record<string, Json>>> {
    const out: Partial<Record<Coll, Record<string, Json>>> = {};
    for (const d of this.allDocs()) if (CONTENT.includes(d.coll)) (out[d.coll] = out[d.coll] || {})[d.id] = d.data;
    return out;
  }
  async history(request: Request, url: URL): Promise<Response> {
    const hid = (url.pathname.match(/\/history\/([A-Za-z0-9_-]+)$/) || [])[1], by = request.headers.get("x-er-user") || "";
    if (!hid && request.method === "GET") return Response.json(this.histList());
    if (!hid && request.method === "POST") {
      if (this.tooBig(request)) return text("中身が大きすぎて残せません", 413);
      let body: { label?: unknown; auto?: unknown; h?: unknown; data?: unknown };
      try { body = await request.json(); } catch (_) { return text("JSON として読めません", 400); }
      if (!body || !body.data || typeof body.data !== "object") return text("中身がありません", 400);
      if (body.auto && request.headers.get("x-er-quiet") === "1") return Response.json({ skipped: true }); // 管理者がふだん見られない図を開いたとき：開いたときの自動の版は残さない
      const data = Object.fromEntries(Object.entries(body.data).filter(([c, v]) => (CONTENT as readonly string[]).includes(c) && v && typeof v === "object"));
      if (JSON.stringify(data).length > 8000000) return text("中身が大きすぎて残せません", 413);
      const no = await this.pay(request, { w: 1, b: JSON.stringify(data).length }); if (no) return no;
      return Response.json(this.histAdd({ label: body.label, auto: !!body.auto, h: body.h, data }, by));
    }
    const r = hid && this.sql.exec<{ data: string }>("SELECT data FROM hist WHERE id = ?", hid).toArray()[0];
    if (!r) return text("その版は見つかりません", 404);
    if (request.method === "GET") return new Response(r.data, { headers: { "content-type": "application/json; charset=utf-8" } });
    if (request.method === "DELETE") { this.sql.exec("DELETE FROM hist WHERE id = ?", hid); return Response.json({ ok: true }); }
    return text("使えない操作です", 405);
  }

  allDocs(): Doc[] {
    return this.sql.exec<{ coll: Coll; id: string; data: string }>("SELECT coll, id, data FROM docs").toArray().map((r) => ({ coll: r.coll, id: r.id, data: JSON.parse(r.data) }));
  }
  broadcast(msg: unknown): void {
    const t = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(t); } catch (_) {} }
  }

  // ---- デモ版だけ：使った量を箱に伝える（x-er-box が付いているときだけ数える。demo.ts の LIMITS） ----
  // 先に伝える（取り込み・画像・履歴）。上限を超えていれば、保存しないで断る
  async pay(request: Request, s: Spend): Promise<Response | null> {
    const box = request.headers.get("x-er-box"); if (!box) return null;
    const why = await this.env.BOARDS.getByName(boxName(box)).spend(s);
    return why ? new Response(why === "day" ? "今日のデモの受け付けは終わりました。日本時間の朝9時すぎに、また使えます" : "このデモで使える量を超えました。上の「デモ版」の「最初からやり直す」で、新しく始められます", { status: 429, headers: { "content-type": "text/plain; charset=utf-8" } }) : null;
  }
  // 大きすぎる JSON は読まない
  tooBig(request: Request): boolean { return request.headers.has("x-er-box") && !(Number(request.headers.get("content-length") || NaN) <= LIMITS.importBytes); }
  // 見本の中身を入れる（はじめて開くとき。もう何かあれば何もしない）
  fill(content: Record<string, unknown>): void {
    if (this.sql.exec("SELECT 1 FROM docs LIMIT 1").toArray().length) return;
    this.ctx.storage.transactionSync(() => {
      for (const c of COLLS) for (const [id, data] of Object.entries((content[c] as Record<string, unknown>) || {})) this.sql.exec("INSERT INTO docs (coll, id, data) VALUES (?, ?, ?)", c, id, JSON.stringify(data));
    });
  }
  // 同時に直す接続：まとめて伝える（1通ずつ伝えると、伝えるだけで無料枠を使うため）。超えていたら切る（4008。画面は /stop へ）
  bursts = new WeakMap<WebSocket, { t: number; n: number }>();
  stop(ws: WebSocket, why: Why): void { try { ws.close(4008, why); } catch (_) {} }
  async meter(ws: WebSocket, add: Spend, last = false): Promise<void> {
    const a = this.att(ws); if (!a || !a.box) return;
    const u = { w: (a.use?.w || 0) + (add.w || 0), m: (a.use?.m || 0) + (add.m || 0), b: (a.use?.b || 0) + (add.b || 0) };
    const send = last ? u.w + u.m > 0 : u.w >= 25 || u.m >= 500 || u.b >= 200000;
    try { ws.serializeAttachment({ ...a, use: send ? { w: 0, m: 0, b: 0 } : u }); } catch (_) {}
    if (!send) return;
    const why = await this.env.BOARDS.getByName(boxName(a.box)).spend(u);
    if (why && !last) this.stop(ws, why);
  }
  // 画面ではありえない速さで届いたら切って、門番に知らせる。true なら、この1通は捨てる
  async flooded(ws: WebSocket): Promise<boolean> {
    const a = this.att(ws); if (!a || !a.box) return false;
    if (ws.readyState !== WebSocket.OPEN) return true;
    const now = Date.now(); let r = this.bursts.get(ws);
    if (!r || now - r.t > 10000) this.bursts.set(ws, (r = { t: now, n: 0 }));
    if (++r.n < LIMITS.burst) return false;
    this.stop(ws, "fast");
    if (r.n === LIMITS.burst) await guardOf(this.env).flood(a.ip || "");
    return true;
  }

  // 図を消すとき：つないでいる人を切って、中身を全部消す
  async wipe(): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) { try { ws.close(1000, "deleted"); } catch (_) {} }
    await this.ctx.storage.deleteAll();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (/\/history(\/[^/]+)?$/.test(url.pathname)) return this.history(request, url);
    if (/\/img(\/[^/]+)?$/.test(url.pathname)) return this.image(request, url);
    if (url.pathname.endsWith("/export")) {
      const out: Record<string, unknown> = Object.fromEntries(COLLS.map((c) => [c, {}]));
      for (const d of this.allDocs()) (out[d.coll] as Record<string, Json>)[d.id] = d.data;
      const images = this.imagesInUse(); if (Object.keys(images).length) out.images = images; // 図に貼った画像（複製・バックアップから戻すときに使う）
      return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="er-board.json"' } });
    }
    if (url.pathname.endsWith("/import")) {
      if (request.method !== "POST") return text("POST で送ってください", 405);
      if (this.tooBig(request)) return text("中身が大きすぎます", 413);
      let body: Record<string, unknown>;
      try { body = await request.json(); } catch (_) { return text("JSON として読めません", 400); }
      if (!body || typeof body !== "object") return text("中身がありません", 400);
      if (request.headers.has("x-er-box")) {
        const n = COLLS.reduce((s, c) => s + Object.keys((body[c] as object) || {}).length, 0);
        const no = n > LIMITS.boxWrites / 2 ? text("デモ版で一度に入れられる数を超えています", 413) : await this.pay(request, { w: n, b: Number(request.headers.get("content-length")) }); if (no) return no;
      }
      // 入れ替える前の中身を、履歴に自動で残す（空でなければ）
      const before = this.contentNow();
      if (Object.entries(before).some(([c, m]) => c !== "meta" && Object.keys(m || {}).length)) this.histAdd({ label: "入れ替え前（自動）", auto: true, h: await hashOf(before), data: before }, request.headers.get("x-er-user") || "");
      let n = 0;
      if (body.images && typeof body.images === "object") this.putImages(body.images as Record<string, { mime?: unknown; data?: unknown }>, request.headers.get("x-er-user") || ""); // 画像は消さずに足すだけ（履歴から戻すときにも使う）
      this.ctx.storage.transactionSync(() => {
        this.sql.exec("DELETE FROM docs");
        for (const c of COLLS) {
          for (const [id, data] of Object.entries((body[c] as Record<string, unknown>) || {})) {
            if (!data || typeof data !== "object") continue;
            this.sql.exec("INSERT INTO docs (coll, id, data) VALUES (?, ?, ?)", c, String(id), JSON.stringify(data));
            n++;
          }
        }
      });
      this.broadcast({ type: "snapshot", docs: this.allDocs() });
      return Response.json({ ok: true, count: n });
    }
    if (request.headers.has("x-er-box") && this.ctx.getWebSockets().length >= LIMITS.sockets) return text("デモ版で同時に開ける数を超えました。ほかのタブを閉じてください", 429);
    // ここまで来たら WebSocket。つないだ人に今の中身と、今見ている人を送る
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const att: Att = { peer: crypto.randomUUID().replace(/-/g, "").slice(0, 12), by: request.headers.get("x-er-user") || null, pres: {} };
    if (request.headers.get("x-er-admin") === "1") att.admin = true; // 管理者（公開範囲が変わっても切らない）
    if (request.headers.get("x-er-quiet") === "1") att.quiet = true; // 管理者が、ふだん見られない図を開いている：ほかの人の「今見ている人」に出さない
    if (this.auditing() && request.headers.get("x-er-board") && !request.headers.has("x-er-box")) { att.b = request.headers.get("x-er-board") || ""; att.t0 = new Date().toISOString(); att.n = 0; att.cm = 0; }
    if (request.headers.has("x-er-box")) { att.box = request.headers.get("x-er-box") || ""; att.ip = request.headers.get("x-er-ip") || ""; }
    server.serializeAttachment(att);
    server.send(JSON.stringify({ type: "snapshot", docs: this.allDocs() }));
    server.send(JSON.stringify({ type: "hello", peer: att.peer, by: att.by, peers: this.peersExcept(server) }));
    if (!att.quiet) this.sendOthers(server, { type: "pres", peer: att.peer, by: att.by, presence: {} });
    return new Response(null, { status: 101, webSocket: client });
  }

  // 画面から届いた変更を保存して、つないでいる全員に配る
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (await this.flooded(ws)) return;
    const size = typeof message === "string" ? message.length : message.byteLength;
    await this.meter(ws, this.handle(ws, message, size)); // 数えるのは保存したあと（待っている間に次の1通が先に進んで、順番が入れかわらないように）
  }
  // 戻り値：使った量（デモ版で数える）
  handle(ws: WebSocket, message: string | ArrayBuffer, size: number): Spend {
    const one: Spend = { m: 1 };
    let m: Msg;
    try { m = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message)); } catch (_) { return one; }
    const att: Att = this.att(ws) || { peer: "", by: null, pres: {} };
    if (m && m.type === "resync") { ws.send(JSON.stringify({ type: "snapshot", docs: this.allDocs() })); return { m: 50 }; } // 図ぜんぶを読むので、多めに数える
    if (m && m.type === "pres") {
      // カーソル：形を確かめて、ほかの人に配るだけ（保存しない）。quiet の人のカーソルは配らない
      if (att.quiet) return one;
      if (!this.countPres()) { ws.send(JSON.stringify({ type: "pres-off" })); return one; }
      const pc = m.presence && m.presence.c, pk = m.presence && m.presence.k;
      const c = Array.isArray(pc) && pc.length === 2 && pc.every((v) => typeof v === "number" && isFinite(v)) ? ([Math.round(pc[0]), Math.round(pc[1])] as [number, number]) : null;
      const k = typeof pk === "string" && ID_RE.test(pk) ? pk : null; // カンバン：開いているカード
      att.pres = { ...(c ? { c } : {}), ...(k ? { k } : {}) };
      ws.serializeAttachment(att);
      this.sendOthers(ws, { type: "pres", peer: att.peer, by: att.by, presence: att.pres });
      return one;
    }
    const reply = (ok: boolean, code?: string): Spend => { ws.send(JSON.stringify({ type: "ack", req: m.req, ok, code })); return one; };
    if (!m || !isColl(m.coll) || typeof m.id !== "string" || !m.id || m.id.length > 200) return reply(false, "invalid_argument");
    if (att.box && size > LIMITS.docBytes) return reply(false, "invalid_argument");
    const data = m.data && typeof m.data === "object" ? (m.data as Json) : null;
    const op = { type: m.type, coll: m.coll, id: m.id, ...(data ? { data } : {}) };
    if ((m.type === "set" && !data) || ((m.type === "set" || m.type === "delete") && !this.mayWrite(op, att.by))) return reply(false, "invalid_argument");
    if (att.quiet && m.coll === "members") return reply(true); // quiet の人は、図を開いた人（カンバンの担当の候補）に入れない
    if (m.type === "set") {
      this.sql.exec("INSERT INTO docs (coll, id, data) VALUES (?, ?, ?) ON CONFLICT (coll, id) DO UPDATE SET data = excluded.data", m.coll, m.id, JSON.stringify(data));
      this.broadcast({ type: "change", coll: m.coll, id: m.id, data });
    } else if (m.type === "delete") {
      this.sql.exec("DELETE FROM docs WHERE coll = ? AND id = ?", m.coll, m.id);
      this.broadcast({ type: "change", coll: m.coll, id: m.id, data: null });
    } else return reply(false, "invalid_argument");
    if (att.b) { att.n = (att.n || 0) + 1; if (m.coll === "comments") att.cm = (att.cm || 0) + 1; ws.serializeAttachment(att); } // 操作の記録：変えた数（閉じたときに1行にまとめて書く）
    reply(true);
    return { w: 1, m: 1, b: size };
  }
  auditing(): boolean { return String((this.env as { AUDIT?: string }).AUDIT || "") === "1"; }
  // 操作の記録：つないでいる間に変えたことを、閉じたときに1行で残す（1つずつ書くと、無料枠の書き込みを使いすぎるため）
  async logEdits(ws: WebSocket): Promise<void> {
    const a = this.att(ws);
    if (!a || !a.b || !a.n || !a.by || !this.auditing()) return;
    try { ws.serializeAttachment({ ...a, n: 0, cm: 0 }); } catch (_) {} // 閉じるときとエラーのときの2回書かないように
    const min = a.t0 ? Math.max(1, Math.round((Date.now() - Date.parse(a.t0)) / 60000)) : 0;
    const detail = `${a.n}か所を変えた${a.cm ? `（コメント ${a.cm}）` : ""}${min ? `・約${min}分` : ""}`;
    try { await this.env.BOARDS.getByName("all").audit(a.by, "edit", a.b, detail); } catch (_) {}
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const a = this.att(ws);
    if (a && !a.quiet) this.sendOthers(ws, { type: "left", peer: a.peer });
    await this.meter(ws, {}, true);
    await this.logEdits(ws);
  }
  async webSocketError(ws: WebSocket): Promise<void> { await this.logEdits(ws); }
}

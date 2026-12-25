// 図の一覧（どんな図があるか）と、人（名前・アイコン）。全体で1つだけ（名前 "all"）。デモ版だけ、来た人ごとに1つ（名前 "box:<番号>"。demo.ts）
import { DurableObject } from "cloudflare:workers";
import { SCOPES, SCOPE_OF, userIdOf, type BoardType, type Me, type Scope, type ShareEntry } from "./shared";
import type { Account, AdminList, AuditRow, BoardRow, Person, ShareInfo, SharePerson } from "../shared/types"; // 画面に返す形（画面と共通）
import { DEMO_TTL, LIMITS, PERSONAS, SAMPLES, guardOf, type Spend, type Why } from "./demo";
import { SESSION_DAYS, newPassword, newSalt, pwHash, same } from "./login";

// 保存している形（SQLite の行）
type BoardRowDb = { id: string; name: string; type: string; owner: string; private: number; createdAt: string; updatedAt: string; shareN: number; fav?: number; pin?: string };
type PersonRowDb = { id: string; email: string; name: string; icon: string; idp_name: string };

export class Boards extends DurableObject<Env> {
  sql: SqlStorage;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
    // 図の種類（あとから足した列。前からある図は ER図）
    if (!this.sql.exec<{ name: string }>("PRAGMA table_info(boards)").toArray().some((c) => c.name === "type")) this.sql.exec("ALTER TABLE boards ADD COLUMN type TEXT NOT NULL DEFAULT 'er'");
    // 作った人と、自分だけ（非公開）か（あとから足した列。前からある図は作った人が分からないので、非公開にはできない）
    const cols = this.sql.exec<{ name: string }>("PRAGMA table_info(boards)").toArray().map((c) => c.name);
    if (!cols.includes("owner")) this.sql.exec("ALTER TABLE boards ADD COLUMN owner TEXT NOT NULL DEFAULT ''");
    if (!cols.includes("private")) this.sql.exec("ALTER TABLE boards ADD COLUMN private INTEGER NOT NULL DEFAULT 0");
    this.sql.exec("CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '', idp_name TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)");
    // 「選んだ人だけ」の図を見られる人（作った人は入れない。作った人はいつも見られる）。email は、まだログインしたことのない人をメールで足したときだけ入る
    this.sql.exec("CREATE TABLE IF NOT EXISTS shares (board TEXT NOT NULL, person TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', PRIMARY KEY (board, person))");
    // お気に入り・先頭に固定（人ごと。pin は固定した時刻。どちらも外したら行を消す）
    this.sql.exec("CREATE TABLE IF NOT EXISTS marks (person TEXT NOT NULL, board TEXT NOT NULL, fav INTEGER NOT NULL DEFAULT 0, pin TEXT NOT NULL DEFAULT '', PRIMARY KEY (person, board))");
    // ---- お試し環境だけで使う表（本番では空のまま） ----
    // アカウント（login.ts）：ID・名前・パスワード（塩と SHA-256）・管理者か・期限（空なら無期限）・止めているか・最後に入った日時
    this.sql.exec("CREATE TABLE IF NOT EXISTS accounts (login TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', salt TEXT NOT NULL, hash TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expires TEXT NOT NULL DEFAULT '', disabled INTEGER NOT NULL DEFAULT 0, last_login TEXT NOT NULL DEFAULT '')");
    // ログイン中の印（クッキーの値そのものは持たず、SHA-256 だけ）
    this.sql.exec("CREATE TABLE IF NOT EXISTS sessions (h TEXT PRIMARY KEY, login TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, expires TEXT NOT NULL)");
    // ログインの失敗の回数（"id:<ID>"・"ip:<IP>" ごと）
    this.sql.exec("CREATE TABLE IF NOT EXISTS fails (k TEXT PRIMARY KEY, n INTEGER NOT NULL, first TEXT NOT NULL, until TEXT NOT NULL DEFAULT '')");
    // 操作の記録（AUDIT が "1" のときだけ書く。90日で消す）
    this.sql.exec("CREATE TABLE IF NOT EXISTS audit (seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, person TEXT NOT NULL DEFAULT '', act TEXT NOT NULL, board TEXT NOT NULL DEFAULT '', bname TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '')");
    this.sql.exec("CREATE INDEX IF NOT EXISTS audit_at ON audit (at)");
  }

  // ---- デモ版だけ：来た人ごとの箱 ----
  isBox(): boolean { return this.sql.exec("SELECT name FROM sqlite_master WHERE name = 'demo'").toArray().length > 0; }
  // 箱に入る。はじめてなら、見本の人と図の一覧を入れて、消す時刻を決める。
  //   図の中身は、その図をはじめて開くとき（board）に入れる（開かない図の分は書き込まない）。入れるものがあれば返す
  async enter(board: string): Promise<{ type: string; name: string } | null> {
    if (!this.isBox()) {
      const ids = await Promise.all(PERSONAS.map((p) => userIdOf(p.email))), t = Date.now(); // ここから下は、間に別のリクエストが入らない
      if (!this.isBox()) {
        this.ctx.storage.transactionSync(() => {
          this.sql.exec("CREATE TABLE demo (k INTEGER PRIMARY KEY, w INTEGER NOT NULL, m INTEGER NOT NULL, b INTEGER NOT NULL)");
          this.sql.exec("INSERT INTO demo (k, w, m, b) VALUES (1, 0, 0, 0)");
          this.sql.exec("CREATE TABLE seeds (board TEXT PRIMARY KEY)");
          PERSONAS.forEach((p, i) => this.sql.exec("INSERT INTO people (id, email, name, updated_at) VALUES (?, ?, ?, ?)", ids[i], p.email, p.name, new Date(t).toISOString()));
          SAMPLES.forEach((s, i) => {
            const id = this.create(s.name, s.type, ids[0]).id, at = new Date(t - i * 60000).toISOString(); // 一覧は新しい順なので、1分ずつ古くする
            this.sql.exec("UPDATE boards SET created_at = ?, updated_at = ? WHERE id = ?", at, at, id);
            this.sql.exec("INSERT INTO seeds (board) VALUES (?)", id);
          });
        });
        await this.ctx.storage.setAlarm(t + DEMO_TTL);
      }
    }
    if (!board) return null;
    const s = this.sql.exec<{ type: string; name: string }>("SELECT b.type, b.name FROM seeds s JOIN boards b ON b.id = s.board WHERE s.board = ?", board).toArray()[0];
    if (!s) return null;
    this.sql.exec("DELETE FROM seeds WHERE board = ?", board);
    return { type: s.type, name: s.name };
  }
  count(): number { return this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM boards").toArray()[0].n; }
  // 使った量を足す。箱の上限か、デモ版ぜんぶの1日の上限を超えていたら、わけを返す
  async spend(s: Spend): Promise<Why> {
    if (!this.isBox()) return "gone"; // 箱を消したあとに、開いていた図のつなぎが閉じたとき
    const d = this.sql.exec<{ w: number; m: number; b: number }>("SELECT w, m, b FROM demo WHERE k = 1").toArray()[0];
    if (d.w >= LIMITS.boxWrites || d.m >= LIMITS.boxMessages || d.b + (s.b || 0) > LIMITS.boxBytes) return "box";
    this.sql.exec("UPDATE demo SET w = w + ?, m = m + ?, b = b + ? WHERE k = 1", s.w || 0, s.m || 0, s.b || 0);
    return guardOf(this.env).spend(s);
  }
  // 箱ごと消す（図の中身も）。3日たったとき（alarm）と、「最初からやり直す」
  async burn(): Promise<void> {
    if (!this.isBox()) return; // 箱でないものは消さない
    for (const b of this.sql.exec<{ id: string }>("SELECT id FROM boards").toArray()) await this.env.BOARD.getByName(b.id).wipe();
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
  async alarm(): Promise<void> { await this.burn(); }

  // ---- 人 ----
  personRow(id: string): Person | null {
    const r = this.sql.exec<PersonRowDb>("SELECT id, email, name, icon, idp_name FROM people WHERE id = ?", id).toArray()[0];
    return r ? { id: r.id, email: r.email, name: r.name || r.idp_name || "", icon: r.icon || "", needsSetup: !r.name } : null;
  }
  touchPerson(me: Me): Person | null {
    this.sql.exec("INSERT INTO people (id, email, idp_name, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET email = excluded.email, idp_name = CASE WHEN excluded.idp_name <> '' THEN excluded.idp_name ELSE people.idp_name END", me.id, me.email, me.idpName || "", new Date().toISOString());
    return this.personRow(me.id);
  }
  setProfile(id: string, name: string, icon: string): Person | null {
    this.sql.exec("UPDATE people SET name = ?, icon = ?, updated_at = ? WHERE id = ?", name, icon, new Date().toISOString(), id);
    return this.personRow(id);
  }
  people(ids: string[]): Record<string, Person> {
    const out: Record<string, Person> = {};
    for (const id of ids) { const r = this.personRow(id); if (r) { delete r.needsSetup; out[id] = r; } }
    return out;
  }
  // 一度ログインしたことのある人の一覧（「選んだ人だけ」で人を選ぶため）
  directory(): Person[] {
    return this.sql.exec<PersonRowDb>("SELECT id, email, name, icon, idp_name FROM people ORDER BY CASE WHEN name = '' THEN 1 ELSE 0 END, name, email").toArray()
      .map((r) => ({ id: r.id, email: r.email, name: r.name || r.idp_name || "", icon: r.icon || "" }));
  }

  // ---- 図の一覧 ----
  // 見られる図だけ：みんなの図・自分が作った図・自分が選ばれている図（? には自分の id を2回）
  static SEE = "(b.private = 0 OR b.owner = ? OR (b.private = 2 AND EXISTS (SELECT 1 FROM shares s WHERE s.board = b.id AND s.person = ?)))";
  static ROW = "b.id, b.name, b.type, b.owner, b.private, b.created_at AS createdAt, b.updated_at AS updatedAt, (SELECT COUNT(*) FROM shares s WHERE s.board = b.id) AS shareN";
  // 自分のお気に入り・固定（? には自分の id を2回）
  static MARK = "COALESCE((SELECT m.fav FROM marks m WHERE m.board = b.id AND m.person = ?), 0) AS fav, COALESCE((SELECT m.pin FROM marks m WHERE m.board = b.id AND m.person = ?), '') AS pin";
  //   admin：管理者（どの図の公開範囲も変えられるので mine はいつも true。claim は作った人が記録されていない図のまま）
  static shape(r: BoardRowDb, me: string, admin: boolean): BoardRow {
    return {
      id: r.id, name: r.name, type: r.type, createdAt: r.createdAt, updatedAt: r.updatedAt,
      private: r.private !== 0, scope: SCOPE_OF(r.private), shareN: r.private === 2 ? r.shareN : 0,
      mine: !!admin || !r.owner || r.owner === me, claim: !r.owner,
      ...(admin && r.owner && r.owner !== me ? { other: true as const } : {}),
      ...(r.fav ? { fav: true } : {}), ...(r.pin ? { pin: r.pin } : {}),
    };
  }
  list(me: string, admin = false): BoardRow[] {
    return this.sql.exec<BoardRowDb>(`SELECT ${Boards.ROW}, ${Boards.MARK} FROM boards b WHERE ${Boards.SEE} ORDER BY b.created_at DESC`, me, me, me, me).toArray().map((r) => Boards.shape(r, me, admin));
  }
  // 1枚だけ（見られるかは呼ぶ側で確かめる）
  one(id: string, me: string, admin = false): BoardRow | null {
    const r = this.sql.exec<BoardRowDb>(`SELECT ${Boards.ROW}, ${Boards.MARK} FROM boards b WHERE b.id = ?`, me, me, id).toArray()[0];
    return r ? Boards.shape(r, me, admin) : null;
  }
  // 管理画面：すべての図と、作った人・見られる人。人の名前・アイコンは people に1回だけ入れる（アイコンは大きいので）
  //   see：管理者がふだんから見られる図か（みんな・自分が作った・自分が選ばれている）
  adminList(me: string): AdminList {
    const boards = this.sql.exec<Omit<BoardRowDb, "shareN"> & { see: number }>(`SELECT b.id, b.name, b.type, b.owner, b.private, b.created_at AS createdAt, b.updated_at AS updatedAt, ${Boards.SEE} AS see FROM boards b ORDER BY b.created_at DESC`, me, me).toArray();
    const shares = new Map<string, { id: string; email: string }[]>();
    for (const r of this.sql.exec<{ board: string; person: string; email: string }>("SELECT board, person, email FROM shares").toArray()) {
      if (!shares.has(r.board)) shares.set(r.board, []);
      shares.get(r.board)!.push({ id: r.person, email: r.email || "" });
    }
    const people: AdminList["people"] = {};
    for (const r of this.sql.exec<PersonRowDb>("SELECT id, email, name, icon, idp_name FROM people").toArray()) people[r.id] = { name: r.name || r.idp_name || "", email: r.email, icon: r.icon || "" };
    return {
      me,
      boards: boards.map((b) => ({ id: b.id, name: b.name, type: b.type, createdAt: b.createdAt, updatedAt: b.updatedAt, scope: SCOPE_OF(b.private), owner: b.owner || null, share: b.private === 2 ? shares.get(b.id) || [] : [], see: !!b.see })),
      people,
    };
  }
  has(id: string): boolean { return this.sql.exec("SELECT 1 FROM boards WHERE id = ?", id).toArray().length > 0; }
  canSee(id: string, me: string): boolean { return this.sql.exec(`SELECT 1 FROM boards b WHERE b.id = ? AND ${Boards.SEE}`, id, me, me).toArray().length > 0; }
  ownerOf(id: string): string | null { const r = this.sql.exec<{ owner: string }>("SELECT owner FROM boards WHERE id = ?", id).toArray()[0]; return r ? r.owner : null; }
  setOwner(id: string, owner: string): void { this.sql.exec("UPDATE boards SET owner = ? WHERE id = ? AND owner = ''", owner, id); }
  // 公開範囲を変える。戻り値は、このあと図を開いていてよい人（みんななら null）
  setScope(id: string, scope: Scope, entries: ShareEntry[] = []): string[] | null {
    const owner = this.ownerOf(id) || "";
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("UPDATE boards SET private = ?, updated_at = ? WHERE id = ?", SCOPES[scope] || 0, new Date().toISOString(), id);
      this.sql.exec("DELETE FROM shares WHERE board = ?", id);
      if (scope === "some") for (const [person, email] of entries) if (person !== owner) this.sql.exec("INSERT OR IGNORE INTO shares (board, person, email) VALUES (?, ?, ?)", id, person, email || "");
    });
    if (scope === "all") return null;
    return [owner, ...(scope === "some" ? this.sql.exec<{ person: string }>("SELECT person FROM shares WHERE board = ?", id).toArray().map((r) => r.person) : [])].filter(Boolean);
  }
  // 公開範囲と、見られる人（名前・アイコン・メール。まだログインしたことのない人は、足したときのメール）
  shareInfo(id: string, me: string, admin = false): ShareInfo | null {
    const b = this.sql.exec<{ owner: string; private: number }>("SELECT owner, private FROM boards WHERE id = ?", id).toArray()[0]; if (!b) return null;
    const person = (pid: string, email: string): SharePerson => { const r = this.personRow(pid); return r ? { id: pid, name: r.name, icon: r.icon, email: r.email, joined: true } : { id: pid, name: "", icon: "", email: email || "", joined: false }; };
    const people = this.sql.exec<{ person: string; email: string }>("SELECT person, email FROM shares WHERE board = ?", id).toArray().map((r) => person(r.person, r.email));
    return { scope: SCOPE_OF(b.private), owner: b.owner ? person(b.owner, "") : null, people: b.private === 2 ? people : [], mine: !!admin || !b.owner || b.owner === me };
  }
  typeOf(id: string): string | null { const r = this.sql.exec<{ type: string }>("SELECT type FROM boards WHERE id = ?", id).toArray()[0]; return r ? r.type : null; }
  create(name: string, type: BoardType = "er", owner = "", scope: Scope = "all", entries: ShareEntry[] = []): Omit<BoardRow, "claim"> {
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    const now = new Date().toISOString(), sc: Scope = owner ? scope : "all"; // 作った人が分からないときは、みんなにしかできない
    this.sql.exec("INSERT INTO boards (id, name, type, owner, private, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)", id, name, type, owner || "", SCOPES[sc] || 0, now, now);
    if (sc === "some") for (const [person, email] of entries) if (person !== owner) this.sql.exec("INSERT OR IGNORE INTO shares (board, person, email) VALUES (?, ?, ?)", id, person, email || "");
    const shareN = sc === "some" ? this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM shares WHERE board = ?", id).toArray()[0].n : 0;
    return { id, name, type, createdAt: now, updatedAt: now, private: sc !== "all", scope: sc, shareN, mine: !!owner };
  }
  rename(id: string, name: string): void { this.sql.exec("UPDATE boards SET name = ?, updated_at = ? WHERE id = ?", name, new Date().toISOString(), id); }
  setType(id: string, type: BoardType): void { this.sql.exec("UPDATE boards SET type = ?, updated_at = ? WHERE id = ?", type, new Date().toISOString(), id); }
  touch(id: string): void { this.sql.exec("UPDATE boards SET updated_at = ? WHERE id = ?", new Date().toISOString(), id); }
  remove(id: string): void { this.sql.exec("DELETE FROM boards WHERE id = ?", id); this.sql.exec("DELETE FROM shares WHERE board = ?", id); this.sql.exec("DELETE FROM marks WHERE board = ?", id); }
  // ---- お気に入り・先頭に固定（人ごと） ----
  marksOf(person: string, board: string): { fav: boolean; pin: string } {
    const r = this.sql.exec<{ fav: number; pin: string }>("SELECT fav, pin FROM marks WHERE person = ? AND board = ?", person, board).toArray()[0];
    return { fav: !!(r && r.fav), pin: (r && r.pin) || "" };
  }
  setMark(person: string, board: string, fav?: boolean, pin?: boolean): { fav: boolean; pin: string } {
    const now = this.marksOf(person, board);
    const f = fav === undefined ? now.fav : fav, p = pin === undefined ? now.pin : pin ? now.pin || new Date().toISOString() : "";
    if (!f && !p) this.sql.exec("DELETE FROM marks WHERE person = ? AND board = ?", person, board);
    else this.sql.exec("INSERT INTO marks (person, board, fav, pin) VALUES (?, ?, ?, ?) ON CONFLICT (person, board) DO UPDATE SET fav = excluded.fav, pin = excluded.pin", person, board, f ? 1 : 0, p);
    return { fav: f, pin: p };
  }

  // ---- お試し環境：アカウント（管理画面で発行。パスワードは発行したときに1回だけ返す） ----
  static ACC = "login, name, admin, created_at AS createdAt, expires, disabled, last_login AS lastLogin";
  static accShape = async (r: { login: string; name: string; admin: number; createdAt: string; expires: string; disabled: number; lastLogin: string }): Promise<Account> =>
    ({ login: r.login, name: r.name, admin: !!r.admin, createdAt: r.createdAt, expires: r.expires || "", disabled: !!r.disabled, lastLogin: r.lastLogin || "", person: await userIdOf(r.login) });
  async accounts(): Promise<Account[]> {
    const rows = this.sql.exec<{ login: string; name: string; admin: number; createdAt: string; expires: string; disabled: number; lastLogin: string }>(`SELECT ${Boards.ACC} FROM accounts ORDER BY created_at DESC`).toArray();
    return Promise.all(rows.map(Boards.accShape));
  }
  async account(login: string): Promise<Account | null> {
    const r = this.sql.exec<{ login: string; name: string; admin: number; createdAt: string; expires: string; disabled: number; lastLogin: string }>(`SELECT ${Boards.ACC} FROM accounts WHERE login = ?`, login).toArray()[0];
    return r ? Boards.accShape(r) : null;
  }
  async issue(login: string, name: string, admin: boolean, expires: string): Promise<{ account: Account; password: string } | null> {
    if (this.sql.exec("SELECT 1 FROM accounts WHERE login = ?", login).toArray().length) return null;
    const password = newPassword(), salt = newSalt();
    this.sql.exec("INSERT INTO accounts (login, name, salt, hash, admin, created_at, expires) VALUES (?, ?, ?, ?, ?, ?, ?)", login, name, salt, await pwHash(salt, password), admin ? 1 : 0, new Date().toISOString(), expires);
    return { account: (await this.account(login))!, password };
  }
  // 変える：止める・戻す・期限・名前・管理者か。reset なら新しいパスワードを作って返す（今のログインは切る）
  async updateAccount(login: string, ch: { disabled?: boolean; expires?: string; name?: string; admin?: boolean; reset?: boolean }): Promise<{ account: Account; password?: string } | null> {
    if (!this.sql.exec("SELECT 1 FROM accounts WHERE login = ?", login).toArray().length) return null;
    if (ch.disabled !== undefined) this.sql.exec("UPDATE accounts SET disabled = ? WHERE login = ?", ch.disabled ? 1 : 0, login);
    if (ch.expires !== undefined) this.sql.exec("UPDATE accounts SET expires = ? WHERE login = ?", ch.expires, login);
    if (ch.name !== undefined) this.sql.exec("UPDATE accounts SET name = ? WHERE login = ?", ch.name, login);
    if (ch.admin !== undefined) this.sql.exec("UPDATE accounts SET admin = ? WHERE login = ?", ch.admin ? 1 : 0, login);
    let password: string | undefined;
    if (ch.reset) { password = newPassword(); const salt = newSalt(); this.sql.exec("UPDATE accounts SET salt = ?, hash = ? WHERE login = ?", salt, await pwHash(salt, password), login); }
    if (ch.disabled || ch.reset || ch.admin !== undefined) this.sql.exec("DELETE FROM sessions WHERE login = ?", login); // 止めた・パスワードを変えた・権限を変えた人は、入り直し
    this.sql.exec("DELETE FROM fails WHERE k = ?", "id:" + login);
    return { account: (await this.account(login))!, ...(password ? { password } : {}) };
  }
  deleteAccount(login: string): boolean {
    const had = this.sql.exec("SELECT 1 FROM accounts WHERE login = ?", login).toArray().length > 0;
    this.sql.exec("DELETE FROM accounts WHERE login = ?", login); this.sql.exec("DELETE FROM sessions WHERE login = ?", login);
    return had;
  }
  // 失敗の回数：止めている間なら、あと何分か
  lockedFor(keys: string[]): number {
    const now = Date.now(); let m = 0;
    for (const k of keys) { const r = this.sql.exec<{ until: string }>("SELECT until FROM fails WHERE k = ?", k).toArray()[0]; if (r && r.until && Date.parse(r.until) > now) m = Math.max(m, Math.ceil((Date.parse(r.until) - now) / 60000)); }
    return m;
  }
  fail(k: string, max: number): void {
    const now = new Date(), r = this.sql.exec<{ n: number; first: string }>("SELECT n, first FROM fails WHERE k = ?", k).toArray()[0];
    const fresh = !r || now.getTime() - Date.parse(r.first) > 15 * 60000, n = fresh ? 1 : r.n + 1;
    const until = n >= max ? new Date(now.getTime() + 15 * 60000).toISOString() : "";
    this.sql.exec("INSERT INTO fails (k, n, first, until) VALUES (?, ?, ?, ?) ON CONFLICT (k) DO UPDATE SET n = excluded.n, first = excluded.first, until = excluded.until", k, n, fresh ? now.toISOString() : r.first, until);
  }
  // ログイン：ID とパスワードを確かめて、印（の SHA-256）を残す。admin は DEMO_ADMIN_ID・DEMO_ADMIN_PASSWORD のこと
  //   戻り値：ok（入れた）／locked（止めている。分）／bad（違う）
  async login(login: string, password: string, tokenHash: string, ip: string, boot: { id: string; password: string }): Promise<{ ok: true; admin: boolean; name: string } | { ok: false; locked?: number }> {
    const keys = ["id:" + login, "ip:" + ip], wait = this.lockedFor(keys);
    if (wait) return { ok: false, locked: wait };
    let who: { admin: boolean; name: string } | null = null;
    if (boot.id && boot.password && login === boot.id) {
      if (same(await pwHash("boot", password), await pwHash("boot", boot.password))) who = { admin: true, name: "" };
    } else {
      const a = this.sql.exec<{ name: string; salt: string; hash: string; admin: number; expires: string; disabled: number }>("SELECT name, salt, hash, admin, expires, disabled FROM accounts WHERE login = ?", login).toArray()[0];
      const hash = await pwHash(a ? a.salt : "none", password);
      if (a && same(hash, a.hash) && !a.disabled && !(a.expires && Date.parse(a.expires) < Date.now())) who = { admin: !!a.admin, name: a.name };
    }
    if (!who) { this.fail(keys[0], 5); this.fail(keys[1], 20); return { ok: false }; }
    this.sql.exec("DELETE FROM fails WHERE k = ?", keys[0]);
    const now = new Date();
    this.sql.exec("DELETE FROM sessions WHERE expires < ?", now.toISOString());
    this.sql.exec("INSERT INTO sessions (h, login, admin, expires) VALUES (?, ?, ?, ?)", tokenHash, login, who.admin ? 1 : 0, new Date(now.getTime() + SESSION_DAYS * 86400000).toISOString());
    this.sql.exec("UPDATE accounts SET last_login = ? WHERE login = ?", now.toISOString(), login);
    return { ok: true, ...who };
  }
  // 印から人へ（期限切れ・止めたアカウント・消したアカウントなら null）。bootId：今の DEMO_ADMIN_ID（変えたら前の管理者の印は使えない）
  sessionOf(tokenHash: string, bootId: string): { login: string; admin: boolean; name: string } | null {
    const s = this.sql.exec<{ login: string; admin: number; expires: string }>("SELECT login, admin, expires FROM sessions WHERE h = ?", tokenHash).toArray()[0];
    if (!s || Date.parse(s.expires) < Date.now()) return null;
    const a = this.sql.exec<{ name: string; admin: number; expires: string; disabled: number }>("SELECT name, admin, expires, disabled FROM accounts WHERE login = ?", s.login).toArray()[0];
    if (a) return a.disabled || (a.expires && Date.parse(a.expires) < Date.now()) ? null : { login: s.login, admin: !!a.admin, name: a.name };
    return bootId && s.login === bootId ? { login: s.login, admin: true, name: "" } : null;
  }
  logout(tokenHash: string): string { const r = this.sql.exec<{ login: string }>("SELECT login FROM sessions WHERE h = ?", tokenHash).toArray()[0]; this.sql.exec("DELETE FROM sessions WHERE h = ?", tokenHash); return r ? r.login : ""; }

  // ---- 操作の記録（お試し環境。AUDIT が "1"）。図の名前は、そのときの名前も残す（あとで消えても分かるように） ----
  purged = "";
  audit(person: string, act: string, board = "", detail = "", ip = ""): void {
    const now = new Date(), today = now.toISOString().slice(0, 10);
    if (this.purged !== today) { this.purged = today; this.sql.exec("DELETE FROM audit WHERE at < ?", new Date(now.getTime() - 90 * 86400000).toISOString()); }
    const bname = board ? (this.sql.exec<{ name: string }>("SELECT name FROM boards WHERE id = ?", board).toArray()[0] || { name: "" }).name : "";
    this.sql.exec("INSERT INTO audit (at, person, act, board, bname, detail, ip) VALUES (?, ?, ?, ?, ?, ?, ?)", now.toISOString(), person, act, board, bname, String(detail || "").slice(0, 300), ip);
  }
  // 新しい順。from・to は日時（ISO）、person は人の id、board は図の id、q は人・図・中身の文字
  auditList(f: { from?: string; to?: string; person?: string; board?: string; act?: string; limit?: number }): AuditRow[] {
    const w: string[] = [], a: (string | number)[] = [];
    if (f.from) { w.push("a.at >= ?"); a.push(f.from); }
    if (f.to) { w.push("a.at < ?"); a.push(f.to); }
    if (f.person) { w.push("a.person = ?"); a.push(f.person); }
    if (f.board) { w.push("a.board = ?"); a.push(f.board); }
    if (f.act) { w.push("a.act = ?"); a.push(f.act); }
    a.push(Math.max(1, Math.min(f.limit || 2000, 50000)));
    return this.sql.exec<Record<string, string>>(`SELECT a.at, a.person, COALESCE(NULLIF(p.name, ''), NULLIF(p.idp_name, ''), '') AS who, COALESCE(p.email, '') AS login, a.act, a.board, COALESCE(b.name, a.bname) AS bname, a.detail, a.ip
      FROM audit a LEFT JOIN people p ON p.id = a.person LEFT JOIN boards b ON b.id = a.board ${w.length ? "WHERE " + w.join(" AND ") : ""} ORDER BY a.seq DESC LIMIT ?`, ...a).toArray() as unknown as AuditRow[];
  }
}

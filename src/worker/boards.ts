// 図の一覧（どんな図があるか）と、人（名前・アイコン）。全体で1つだけ（名前 "all"）
import { DurableObject } from "cloudflare:workers";
import { SCOPES, SCOPE_OF, type BoardType, type Me, type Scope, type ShareEntry } from "./shared";
import type { AdminList, BoardRow, Person, ShareInfo, SharePerson } from "../shared/types"; // 画面に返す形（画面と共通）

// 保存している形（SQLite の行）
type BoardRowDb = { id: string; name: string; type: string; owner: string; private: number; createdAt: string; updatedAt: string; shareN: number };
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
  }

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
  //   admin：管理者（どの図の公開範囲も変えられるので mine はいつも true。claim は作った人が記録されていない図のまま）
  static shape(r: BoardRowDb, me: string, admin: boolean): BoardRow {
    return {
      id: r.id, name: r.name, type: r.type, createdAt: r.createdAt, updatedAt: r.updatedAt,
      private: r.private !== 0, scope: SCOPE_OF(r.private), shareN: r.private === 2 ? r.shareN : 0,
      mine: !!admin || !r.owner || r.owner === me, claim: !r.owner,
      ...(admin && r.owner && r.owner !== me ? { other: true as const } : {}),
    };
  }
  list(me: string, admin = false): BoardRow[] {
    return this.sql.exec<BoardRowDb>(`SELECT ${Boards.ROW} FROM boards b WHERE ${Boards.SEE} ORDER BY b.created_at DESC`, me, me).toArray().map((r) => Boards.shape(r, me, admin));
  }
  // 1枚だけ（見られるかは呼ぶ側で確かめる）
  one(id: string, me: string, admin = false): BoardRow | null {
    const r = this.sql.exec<BoardRowDb>(`SELECT ${Boards.ROW} FROM boards b WHERE b.id = ?`, id).toArray()[0];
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
  remove(id: string): void { this.sql.exec("DELETE FROM boards WHERE id = ?", id); this.sql.exec("DELETE FROM shares WHERE board = ?", id); }
}

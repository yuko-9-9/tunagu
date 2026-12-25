// デモ版の門番（全体で1つだけ。名前 "guard"）。demo.ts から呼ぶ
//   - 使いすぎた IP を止める（LIMITS.blockHours 時間）
//   - 箱の番号を発行する（ここで発行した番号でなければ、箱を開けない）
//   - デモ版ぜんぶの1日の量を数えて、上限に達したらその日は止める（本番と無料枠を分け合うため）
//   IP はそのまま残さず、ハッシュと、うしろを隠した形（203.0.113.* など）だけを持つ。止めていないものは、次の日に消す
import { DurableObject } from "cloudflare:workers";
import { DEMO_TTL, LIMITS, type Spend, type Why } from "./demo";
import type { DemoStatus } from "../shared/types";

type IpRow = { k: string; label: string; day: string; n: number; boxes: number; strikes: number; first: number; last: number; until: number };
type DayRow = { day: string; n: number; boxes: number; w: number; m: number; b: number; blocks: number };
const today = () => new Date().toISOString().slice(0, 10);
const tomorrow = () => Date.parse(today()) + 86400000;
const mask = (ip: string) => (ip.includes(":") ? ip.split(":").slice(0, 2).join(":") + ":*" : ip.replace(/\.\d+$/, ".*"));

export class Guard extends DurableObject<Env> {
  sql: SqlStorage;
  salt: string;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS ips (k TEXT PRIMARY KEY, label TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, boxes INTEGER NOT NULL DEFAULT 0, strikes INTEGER NOT NULL DEFAULT 0, first INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS boxes (id TEXT PRIMARY KEY, until INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, boxes INTEGER NOT NULL DEFAULT 0, w INTEGER NOT NULL DEFAULT 0, m INTEGER NOT NULL DEFAULT 0, b INTEGER NOT NULL DEFAULT 0, blocks INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS conf (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    const s = this.sql.exec<{ v: string }>("SELECT v FROM conf WHERE k = 'salt'").toArray()[0];
    this.salt = s ? s.v : crypto.randomUUID();
    if (!s) this.sql.exec("INSERT INTO conf (k, v) VALUES ('salt', ?)", this.salt);
  }

  private async key(ip: string): Promise<string> {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(this.salt + ip));
    return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  // 今日の行（なければ作って、いらなくなった行を消す）
  private day(): DayRow {
    const d = today(), get = () => this.sql.exec<DayRow>("SELECT * FROM days WHERE day = ?", d).toArray()[0];
    const r = get(); if (r) return r;
    this.sql.exec("INSERT INTO days (day) VALUES (?)", d);
    this.sql.exec("DELETE FROM days WHERE day < ?", new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10));
    this.sql.exec("DELETE FROM ips WHERE day < ? AND until < ?", d, Date.now());
    this.sql.exec("DELETE FROM boxes WHERE until < ?", Date.now());
    return get();
  }
  private row(k: string, ip: string): IpRow {
    const d = today(), r = this.sql.exec<IpRow>("SELECT * FROM ips WHERE k = ?", k).toArray()[0];
    if (!r) return { k, label: mask(ip), day: d, n: 0, boxes: 0, strikes: 0, first: 0, last: 0, until: 0 };
    return r.day === d ? r : { ...r, day: d, n: 0, boxes: 0 };
  }
  private save(r: IpRow): void {
    this.sql.exec("INSERT OR REPLACE INTO ips (k, label, day, n, boxes, strikes, first, last, until) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", r.k, r.label, r.day, r.n, r.boxes, r.strikes, r.first, r.last, r.until);
  }
  // 超えたのを1回と数える（1時間のうち）。LIMITS.strikes 回で止める。止めたら true
  private hit(r: IpRow, now: number): boolean {
    if (now - r.first > 3600000) { r.first = now; r.strikes = 0; }
    r.strikes++; r.last = now;
    return r.strikes >= LIMITS.strikes;
  }
  private block(r: IpRow, now: number): void {
    r.until = now + LIMITS.blockHours * 3600000; r.strikes = 0; r.first = 0;
    this.sql.exec("UPDATE days SET blocks = blocks + 1 WHERE day = ?", this.day().day);
  }

  // n 回のリクエストを足して、止めているかを返す。over：1分の上限を超えている（同じ1分を2回数えないよう、50秒あける）
  async visit(ip: string, n: number, over: boolean): Promise<{ why: Why; until: number }> {
    const k = await this.key(ip), now = Date.now(), d = this.day(), r = this.row(k, ip);
    if (r.until > now) return { why: "blocked", until: r.until };
    r.n += n;
    if (r.n > LIMITS.ipRequests || (over && now - r.last > 50000 && this.hit(r, now))) this.block(r, now);
    this.save(r);
    this.sql.exec("UPDATE days SET n = n + ? WHERE day = ?", n, d.day);
    if (r.until > now) return { why: "blocked", until: r.until };
    if (d.n + n > LIMITS.dayRequests) return { why: "day", until: tomorrow() };
    return { why: "", until: 0 };
  }
  // 同時に直す接続に、画面ではありえない速さで送ってきた
  async flood(ip: string): Promise<void> {
    const k = await this.key(ip), now = Date.now(), r = this.row(k, ip);
    if (r.until > now) return;
    if (this.hit(r, now)) this.block(r, now);
    this.save(r);
  }

  // ---- 箱 ----
  async mint(ip: string): Promise<{ box: string; why: Why }> {
    const k = await this.key(ip), d = this.day(), r = this.row(k, ip);
    if (d.boxes >= LIMITS.dayBoxes) return { box: "", why: "day" };
    if (r.boxes >= LIMITS.ipBoxes) return { box: "", why: "boxes" };
    r.boxes++; this.save(r);
    const box = crypto.randomUUID().replace(/-/g, "");
    this.sql.exec("INSERT INTO boxes (id, until) VALUES (?, ?)", box, Date.now() + DEMO_TTL);
    this.sql.exec("UPDATE days SET boxes = boxes + 1 WHERE day = ?", d.day);
    return { box, why: "" };
  }
  knows(box: string): number { const r = this.sql.exec<{ until: number }>("SELECT until FROM boxes WHERE id = ?", box).toArray()[0]; return r ? r.until : 0; }
  forget(box: string): void { this.sql.exec("DELETE FROM boxes WHERE id = ?", box); }

  // デモ版ぜんぶの1日の量に足す
  spend(s: Spend): Why {
    const d = this.day(), w = d.w + (s.w || 0), m = d.m + (s.m || 0), b = d.b + (s.b || 0);
    if (d.w >= LIMITS.dayWrites || d.m >= LIMITS.dayMessages || b > LIMITS.dayBytes) return "day";
    this.sql.exec("UPDATE days SET w = ?, m = ?, b = ? WHERE day = ?", w, m, b, d.day);
    return "";
  }

  // ---- 管理画面 ----
  status(): DemoStatus {
    this.day();
    return {
      days: this.sql.exec<DayRow>("SELECT * FROM days ORDER BY day DESC LIMIT 14").toArray(),
      blocked: this.sql.exec<{ k: string; label: string; until: number }>("SELECT k, label, until FROM ips WHERE until > ? ORDER BY until DESC LIMIT 200", Date.now()).toArray(),
      limits: { n: LIMITS.dayRequests, boxes: LIMITS.dayBoxes, w: LIMITS.dayWrites },
    };
  }
  unblock(k: string): void { this.sql.exec("DELETE FROM ips WHERE k = ?", k); }
}

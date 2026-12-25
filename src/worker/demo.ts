// デモ版（Worker「tunagu-demo」。wrangler.jsonc の env.demo）：外の人に触ってもらう形。
//   LOGIN_MODE が "box"：管理画面で発行した ID とパスワードを渡した人だけが入れる（login.ts）。"open" にすると、ログインなしでだれでも入れる
//   来た人ごとに専用の箱（Boards を1つ。名前 "box:<番号>"）を作り、見本の図を入れる。DEMO_DAYS 日たつと、図ごと消える（Boards の alarm）
//   箱の番号は門番（guard.ts）が発行して、クッキー tg_box に入れる。番号を知らない人は、ほかの人の箱を開けない
//   入る人は見本の3人。ふつうは「あなた」。?as=hanako・?as=ichiro を付けたタブは、その人になる（1人で同時に直すのを試せる）
//   上限は下の LIMITS。本番と無料枠（1日の上限）を分け合うので、デモ版だけで使い切らない数にしている
import type { BoardType } from "../shared/types";
import type { Boards } from "./boards";
import type { Guard } from "./guard";
import { userIdOf, type Me } from "./shared";

export const DEMO_DAYS = 3;
export const DEMO_TTL = DEMO_DAYS * 86400000;
export const LIMITS = {
  // 1つの箱
  boards: 15, // 図の数
  boxWrites: 2000, // 書きかえた回数（作ってから消えるまで）
  boxMessages: 60000, // 同時に直す接続で届いた数（カーソルも入る）
  boxBytes: 20 * 1024 * 1024, // 保存した大きさ（画像・履歴も入る）
  sockets: 8, // 1つの図を同時に開ける数
  docBytes: 512 * 1024, // 図形・カードなど1つの大きさ
  importBytes: 8 * 1024 * 1024, // 1回に送れる JSON の大きさ
  burst: 400, // 1つの接続から10秒に届いてよい数（画面が送るのは、多くて1秒に10通と少し）
  // 1つの IP（会社などでは、何人かが同じ IP になる）。1分の上限は wrangler.jsonc の DEMO_RATE
  ipRequests: 4000, // 1日のリクエスト。超えたら止める
  ipBoxes: 20, // 1日に作れる箱
  strikes: 3, // 1時間のうちに、1分の上限をこの回数超えたら止める
  blockHours: 24, // 止める時間
  // デモ版ぜんぶの1日（UTC の0時＝日本時間の朝9時に戻る）。無料枠は、リクエスト10万・書き込み10万行・保存 5GB
  dayRequests: 30000,
  dayBoxes: 200,
  dayWrites: 15000,
  dayMessages: 400000, // 20通で1リクエストと数えられる
  dayBytes: 400 * 1024 * 1024,
} as const;

// 使った量：書きかえた回数・届いた数・保存した大きさ
export type Spend = { w?: number; m?: number; b?: number };
// 止めたわけ（/stop?why=…）。空なら、止めていない
export type Why = "" | "blocked" | "fast" | "day" | "box" | "boxes" | "gone";

type DemoEnv = { LOGIN_MODE?: string; GUARD: DurableObjectNamespace<Guard>; DEMO_RATE?: { limit(o: { key: string }): Promise<{ success: boolean }> } };
const modeOf = (env: unknown) => String((env as DemoEnv).LOGIN_MODE || "");
export const isDemo = (env: unknown): boolean => ["box", "open"].includes(modeOf(env)); // デモ版か
export const isOpen = (env: unknown): boolean => modeOf(env) === "open"; // ログインなしで入れるか
const guardOf = (env: unknown) => (env as DemoEnv).GUARD.getByName("guard");
export { guardOf };
export const boxName = (box: string) => "box:" + box;

// ---- 見本の人と図 ----
export const PERSONAS = [
  { key: "", email: "you@tunagu-demo.invalid", name: "あなた" }, // メールは、だれにも届かない形（.invalid）
  { key: "hanako", email: "hanako@tunagu-demo.invalid", name: "山田 花子" },
  { key: "ichiro", email: "ichiro@tunagu-demo.invalid", name: "佐藤 一郎" },
] as const;
export async function personaOf(url: URL): Promise<Me> {
  const as = url.searchParams.get("as") || "", p = PERSONAS.find((x) => x.key === as) || PERSONAS[0];
  return { id: await userIdOf(p.email), email: p.email, idpName: "", admin: false };
}
export const SAMPLES: { type: BoardType; name: string }[] = [ // 一覧に出る順
  { type: "free", name: "会員特典のアイデア" },
  { type: "er", name: "ネットショップの表" },
  { type: "flow", name: "注文から出荷まで" },
  { type: "kanban", name: "サイトのリニューアル" },
  { type: "board", name: "今月のふりかえり" },
  { type: "screen", name: "買い物の画面" },
];
export async function sampleOf(type: string, name: string): Promise<Record<string, unknown>> {
  const { buildSample } = await import("./demo-kits"), c = buildSample(type, await userIdOf(PERSONAS[0].email)) || {};
  return { ...c, meta: { ...(c.meta || {}), page: { title: name, sub: "" } } };
}

// ---- クッキー（箱の番号） ----
const BOX_COOKIE = "tg_box";
export const BOX_RE = /^[0-9a-f]{32}$/;
export function boxOf(request: Request): string {
  const m = (request.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${BOX_COOKIE}=([0-9a-f]{32})(?:;|$)`));
  return m ? m[1] : "";
}
export const boxCookie = (box: string, url: URL): string => `${BOX_COOKIE}=${box}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${box ? DEMO_TTL / 1000 : 0}${url.protocol === "https:" ? "; Secure" : ""}`;

// ---- 門番に聞く（どのリクエストも、まずここを通る） ----
//   1分の上限は Cloudflare の Rate Limiting（DEMO_RATE。数えるのに Durable Object を使わない）。
//   止めている IP か・1日の合計は門番（Durable Object）に聞く。毎回は聞かず、この Worker の中で数えておいて、50回ごとか1分ごとにまとめて伝える
type Seen = { at: number; hit: number; n: number; until: number; why: Why };
const seen = new Map<string, Seen>();
const boxes = new Map<string, number>(); // 確かめた箱の番号 → 消える時刻
const trim = (m: Map<string, unknown>) => { if (m.size > 2000) for (const k of [...m.keys()].slice(0, 1000)) m.delete(k); };

// IP の数え方：IPv4 はそのまま。IPv6 は1つの契約に /64 がまるごと割り当てられるので、前半だけを見る
export function ipKey(request: Request): string {
  const ip = (request.headers.get("cf-connecting-ip") || "local").toLowerCase();
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::"), h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return full.slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(":") + "::/64";
}
export async function gate(env: unknown, ip: string): Promise<Why> {
  const now = Date.now(), e = env as DemoEnv;
  let s = seen.get(ip);
  if (s && s.until > now) return s.why;
  const over = e.DEMO_RATE ? !(await e.DEMO_RATE.limit({ key: ip })).success : false;
  s = seen.get(ip);
  if (!s) { trim(seen); s = { at: 0, hit: 0, n: 0, until: 0, why: "" }; seen.set(ip, s); }
  s.n++;
  const tell = over && now - s.hit > 10000; // 超えたことを門番に伝えるのは、10秒に1回まで
  if (tell || now - s.at > 60000 || s.n >= 50) {
    const n = s.n; s.n = 0; s.at = now; if (tell) s.hit = now;
    const r = await guardOf(env).visit(ip, n, tell);
    s.until = Math.min(r.until, now + 5 * 60000); s.why = r.why; // 5分ごとに聞き直す（管理画面で止めるのをやめたとき、すぐ戻るように）
    if (r.why) return r.why;
  }
  return over ? "fast" : "";
}
export async function knownBox(env: unknown, box: string): Promise<boolean> {
  if (!box) return false;
  let until = boxes.get(box);
  if (until === undefined) { until = await guardOf(env).knows(box); if (until) { trim(boxes); boxes.set(box, until); } }
  return until > Date.now();
}
export async function burnBox(env: Env, box: string): Promise<void> {
  boxes.delete(box);
  await guardOf(env).forget(box);
  await (env.BOARDS as DurableObjectNamespace<Boards>).getByName(boxName(box)).burn();
}
// 箱を作らない相手（検索の巡回・リンクのプレビュー）。画面だけ返す
export const isBot = (request: Request): boolean => /bot|crawl|spider|slurp|preview|facebookexternalhit|embed|curl|wget|python|headlesschrome-lighthouse/i.test(request.headers.get("user-agent") || "bot");

// ---- 止めたときの画面（/stop?why=…） ----
const WHY: Record<Exclude<Why, "">, { h: string; p: string; btn?: "new" | "back" }> = {
  blocked: { h: "このネットワークからの利用を止めています", p: `短い時間にとても多くのアクセスがあったため、最長${LIMITS.blockHours}時間、デモを開けないようにしています。会社や学校などでは、同じネットワークのほかの人の分も一緒に数えられます。時間をおいて開いてください。` },
  fast: { h: "アクセスが多すぎます", p: "1分ほど待ってから、もう一度開いてください。続けて何度も超えると、しばらく開けなくなります。", btn: "back" },
  day: { h: "今日のデモの受け付けは終わりました", p: "たくさん使われたため、デモ全体の1日の上限に達しました。日本時間の朝9時すぎに、また使えるようになります。" },
  box: { h: "このデモで使える量を超えました", p: "1人が直せる回数と、保存できる大きさには上限があります。「最初からやり直す」を押すと、今の図を消して、見本の図からもう一度始められます。", btn: "new" },
  boxes: { h: "新しいデモを始められませんでした", p: "このネットワークから今日始められるデモの数を超えました。日本時間の朝9時すぎに、また始められます。" },
  gone: { h: "このデモは終わりました", p: `デモの図は、始めてから${DEMO_DAYS}日で自動で消えます。もう一度、見本の図から始められます。くり返しこの画面が出るときは、ブラウザのクッキーが使えるようになっているか見てください。`, btn: "new" },
};
export const stopUrl = (why: Why) => "/stop?why=" + (why || "gone");
export const stopStatus = (why: Why) => (why === "blocked" ? 403 : why === "gone" ? 401 : 429);
export function stopPage(why0: string | null): Response {
  const why = (why0 && Object.prototype.hasOwnProperty.call(WHY, why0) ? why0 : "gone") as Exclude<Why, "">, w = WHY[why];
  const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${w.h} - Tunagu デモ版</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f4f6;color:#15171c;font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN",system-ui,sans-serif;font-size:14px;line-height:1.8;padding:20px}
.box{width:min(460px,100%);background:#fff;border:1px solid #e4e6eb;border-radius:16px;padding:26px;box-shadow:0 10px 30px rgba(16,18,27,.08)}
.b{display:flex;align-items:center;gap:8px;font-weight:700;letter-spacing:.04em}.b img{width:24px;height:24px}h1{font-size:18px;line-height:1.5;margin:16px 0 6px}p{margin:0;color:#4a5060}
button,a.go{display:block;text-align:center;text-decoration:none;margin-top:20px;width:100%;font:inherit;font-weight:700;padding:11px;border-radius:10px;border:0;background:#15171c;color:#fff;cursor:pointer}button:hover,a.go:hover{background:#333}
:focus-visible{outline:3px solid #3b4fd8;outline-offset:2px}
</style></head><body><main class="box"><div class="b"><img src="/favicon.svg" alt="">Tunagu デモ版</div><h1>${w.h}</h1><p>${w.p}</p>
${w.btn === "new" ? `<form method="post" action="/demo/restart"><button type="submit">最初からやり直す</button></form>` : w.btn === "back" ? `<a class="go" href="/">一覧を開く</a>` : ""}
</main></body></html>`;
  return new Response(html, { status: stopStatus(why), headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY" } });
}

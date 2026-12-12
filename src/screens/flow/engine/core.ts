// フローチャート系の画面の土台：画面の根・道具・図の種類・アイコン・状態（S・SEL・st）・中身の確かめ。ほかのモジュールを読み込まない

// ほかのモジュールからも書きかえる値（ES モジュールでは、読み込んだ let に代入できないので、ここにまとめる）
export const ST = {
  db: null,
  canWrite: false,
  queue: Promise.resolve(),
  pendingWrites: 0,
  view: { x: 80, y: 60, k: 1 },
  sel: null,
  lastRoutes: new Map(),
  lastSides: new Map(), // 矢印ごとの今の口の辺 { sa, sb }（route.ts の computeRoutes）
  linkOver: null, // 線の区間をドラッグ中の形（id → l.c）
  labOver: null, // 文言をドラッグ中の位置 { id, lt }
  labelPos: new Map(), // 矢印の文言の今の位置（id → [x, y]。文言を直す欄を出す所）
  labelBox: [], // 文言の四角（[x0, y0, x1, y1]）
  drag: null,
  spaceDown: false,
  editing: null,
  stkPal: false,
  stkDel: false,
  RC: { key: "", out: new Map() },
  nodesOver: null,
  IMGS: null,
  CLIP: null,
  clipArmed: false,
  ovTab: null,
  mmDraft: "",
  mmMsg: "",
  mmArm: false,
} as Record<string, any>;

export const FK = window.FlowKit;
// ROOT：ふつうは document。アーティファクトでは ER図と同じページの中に入れる（Shadow DOM）ので、その根
export const ROOT = window.__flowRoot || document;
export const APP_VIEW = "flow"; // この画面の種類（アーティファクトで ER図とフローチャートを切りかえるときに使う）
// 保存先などの入り口：アーティファクトでは、フローチャートごとの場所（flows/<id>/…）につなぐ部品が入る
export const FLOW_USE = (n?) => (window.__flowUse ? window.__flowUse(n) : window.claude.use(n));
export const $ = (id?: string): any => ROOT.getElementById(id); // 画面の要素（型はまだゆるく any）
export const esc = (s?) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const num = (v?) => typeof v === "number" && isFinite(v);
export const clone = (o?) => JSON.parse(JSON.stringify(o));
export const uid = (p?) => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const NS = "http://www.w3.org/2000/svg";
export function el(tag?, attrs?, parent?) { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }
export const svg = $("svg"), world = $("world"), stage = $("stage"), panel = $("panel");
export const gF = $("gF"), gE = $("gE"), gN = $("gN"), gL = $("gL"), gU = $("gU");
export const THEMES = FK.THEMES, SHAPES = FK.SHAPES, SHAPE_KEYS = FK.SHAPE_KEYS;
export const SNAP = 8;
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
// ---------- 図の種類（フローチャート・付箋ボード・画面遷移図）。同じ画面で、置く物・右の欄・ダブルクリックで置く物が変わる ----------
//   アプリでは、図の画面を返すときに Worker が window.__flowKind を入れる。アーティファクトでは、タブを切りかえるときに入れる
export const KINDS = {
  free: { name: "自由ボード", sub: "まだ決めていないとき。図形・付箋・画面・枠をなんでも置ける", dbl: "sticky", bg: "#eceef2", fg: "#33373d", icon: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18.5c2.5-6 5-9 7-9s2 4 4 4 3-3 5-6"/><circle cx="5" cy="6" r="1.6"/><rect x="15" y="15" width="5" height="5" rx="1"/></svg>' },
  flow: { name: "フローチャート", sub: "業務の流れ・分岐", dbl: "process", bg: "#fff1c7", fg: "#7a5600", icon: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="1" y="1.5" width="6" height="4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 10.5 14.5 13 12 15.5 9.5 13z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 5.5v3.5h8v1.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' },
  board: { name: "付箋ボード", sub: "ふりかえり・アイデア出し・投票", dbl: "sticky", bg: "#ffe3ec", fg: "#8c1f45", icon: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="1.2" y="1.2" width="8.6" height="8.6" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6 6h8.8v6l-2.8 2.8H6z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>' },
  screen: { name: "画面遷移図", sub: "画面ID・Figma のリンク付き", dbl: "screen", bg: "#e3edff", fg: "#1c3f8c", icon: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="1" y="1.5" width="8" height="6.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="10.5" y="7.5" width="4.5" height="7.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 8v3.8h3.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m7.6 10.6 1.4 1.2-1.4 1.2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>' },
};
export const kind = () => (KINDS[window.__flowKind] ? window.__flowKind : "flow");
export const LINKS = window.ErLinks || null; // 図どうしのリンク（src/kit/links.ts）
export const UI = window.UIKit; // アイコン・付箋の色・付箋の上のバー（src/kit/ui-kit.ts）
export const isBoard = () => kind() === "board", isScreen = () => kind() === "screen";
export const stickyFirst = () => isBoard() || kind() === "free"; // 付箋が主役の種類（付箋の ＋・Tab は「となりに付箋」）
// ---------- アイコン（24×24 の線の絵。どれもこのアプリのために描いたもの） ----------
export const ICONS = {
  user: ["人", '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.7 3.1-6.2 7-6.2s7 2.5 7 6.2"/>'],
  users: ["チーム", '<circle cx="9" cy="8.5" r="3"/><circle cx="16.6" cy="9.6" r="2.4"/><path d="M3.5 19.5c0-3.1 2.5-5.2 5.5-5.2s5.5 2.1 5.5 5.2"/><path d="M15.2 14.7c2.8-.3 5.3 1.4 5.3 4.4"/>'],
  store: ["店", '<path d="M4.5 9.2 6 4.5h12l1.5 4.7"/><path d="M4.5 9.2h15v10.3h-15z"/><path d="M4.5 9.2c0 1.5 1.1 2.5 2.5 2.5s2.5-1 2.5-2.5c0 1.5 1.1 2.5 2.5 2.5s2.5-1 2.5-2.5c0 1.5 1.1 2.5 2.5 2.5s2.5-1 2.5-2.5"/><path d="M10 19.5V15h4v4.5"/>'],
  monitor: ["画面", '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/>'],
  phone: ["スマホ", '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>'],
  mail: ["メール", '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.8 7 8.2 6 8.2-6"/>'],
  doc: ["書類", '<path d="M6.5 3h7.5l4 4v13.5h-11.5z"/><path d="M14 3v4h4M9.5 12h5M9.5 15.5h5"/>'],
  database: ["データ", '<ellipse cx="12" cy="6" rx="7" ry="2.6"/><path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6"/><path d="M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6"/>'],
  cloud: ["クラウド", '<path d="M7.2 18.5h9.9a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5 3.3 3.3 0 0 0 .2 6.5z"/>'],
  api: ["連携", '<path d="M9 7V3.5M15 7V3.5"/><path d="M6.5 7h11v3.5a5.5 5.5 0 0 1-11 0z"/><path d="M12 16v4.5"/>'],
  bot: ["自動", '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4.6V8"/><circle cx="12" cy="3.6" r="1"/><circle cx="9.5" cy="13" r="1.1"/><circle cx="14.5" cy="13" r="1.1"/><path d="M3 12.5v2.5M21 12.5v2.5"/>'],
  settings: ["設定", '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'],
  edit: ["入力", '<path d="m5 19 1-4.2 9.8-9.8a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L9.2 18z"/><path d="m14 6.8 3.2 3.2"/>'],
  search: ["探す", '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>'],
  check: ["完了", '<circle cx="12" cy="12" r="8.5"/><path d="m8.2 12.3 2.6 2.6 5-5.2"/>'],
  alert: ["注意", '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.2"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>'],
  close: ["中止", '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>'],
  clock: ["時間", '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'],
  calendar: ["日付", '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>'],
  bell: ["通知", '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'],
  chat: ["問い合わせ", '<path d="M4 5.5h16V16h-9l-4.5 3.5V16H4z"/>'],
  cart: ["購入", '<path d="M3 4h2.5l2.2 10.5h10l2-7.5H6.6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>'],
  card: ["決済", '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>'],
  yen: ["お金", '<circle cx="12" cy="12" r="8.5"/><path d="M8.8 7.5 12 12l3.2-4.5M12 12v5M9.3 12.4h5.4M9.3 14.9h5.4"/>'],
  box: ["商品", '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>'],
  truck: ["配送", '<path d="M3 6.5h11v10H3zM14 10h4l3 3.2v3.3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/>'],
  upload: ["取り込み", '<path d="M12 15V4.5M7.5 9 12 4.5 16.5 9"/><path d="M4.5 15.5v3A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>'],
  download: ["出力", '<path d="M12 4.5V15M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 15.5v3A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>'],
  lock: ["ログイン", '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'],
  flag: ["ゴール", '<path d="M5 21V4M5 4.5h11l-2.5 4 2.5 4H5"/>'],
  star: ["重要", '<path d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z"/>'],
  link: ["リンク", '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'],
};
export const ICON_KEYS = Object.keys(ICONS);
export const iconSvg = (k?) => (ICONS[k] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k][1]}</svg>` : "");
// ---------- 状態 ----------
// 保存先の入れ物：nodes（図形）・links（矢印）・frames（レーン・グループ）・meta（題名・持ち票）・votes（付箋の票）・comments・reactions
export const S = { nodes: new Map(), links: new Map(), frames: new Map(), meta: new Map(), votes: new Map(), get tables() { return this.nodes; }, get edges() { return this.links; } };
export const loaded = { nodes: false, links: false, frames: false };
export const SEL = new Set<string>(); // "n:id" "l:id" "f:id"
export const undoStack = [], redoStack = [];
export let hoverNode = null;
export const T = (id?) => { const n = S.nodes.get(id); return n ? { ...n, id } : null; };
export const F = (id?) => { const f = S.frames.get(id); return f ? { ...f, id } : null; };
export const QHIT = new Set<string>(); // 「図の中を探す」で当たった物の id（図形・レーン・グループ・矢印）。描くときに印を付ける（search.ts）
export const isGroup = (f?) => !!f && f.kind === "group";
export const nodeLabel = (id?) => { const n = S.nodes.get(id); if (!n) return "?"; const t0 = String(n.text || "").split("\n")[0].trim(), t = t0 ? (t0.length > 18 ? t0.slice(0, 18) + "…" : t0) : SHAPES[n.shape] ? SHAPES[n.shape].label : "図形"; return n.code ? n.code + " " + t : t; };
export const themeOf = (c?) => THEMES[c] || THEMES.blue;
export const selIds = (p?) => [...SEL].filter((k) => k[0] === p).map((k) => k.slice(2));
export const selOne = () => (SEL.size === 1 ? [...SEL][0] : null);
// ---------- 正しい中身か（ほかの人の書き込みも含めて確かめる） ----------
export const VALID = {
  nodes: (v?) => v && SHAPES[v.shape] && num(v.x) && num(v.y) && num(v.w) && num(v.h) && v.w > 0 && v.h > 0 && (v.text == null || typeof v.text === "string"),
  links: (v?) => v && v.a && v.b && typeof v.a.t === "string" && typeof v.b.t === "string",
  frames: (v?) => v && num(v.x) && num(v.y) && num(v.w) && num(v.h) && v.w > 0 && v.h > 0,
  meta: (v?) => v && typeof v === "object",
  votes: (v?) => v && typeof v.n === "string" && typeof v.by === "string",
};
export const SIDES = ["T", "R", "B", "L"];
export const normSide = (s?) => (SIDES.includes(s) ? s : null);

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  if (LINKS) LINKS.styleInto(ROOT);
  UI.styleInto(ROOT);
  UI.decorate(ROOT); // アイコンの関数 IC はコメントの部分（collab.ts）にある
  if (window.HelpKit && ROOT === document) window.HelpKit.setup({ kind: () => kind(), auto: true }); // 使い方（絵つき。src/kit/help.ts。アプリだけ）
}

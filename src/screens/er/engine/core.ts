// ER図の画面の土台：表の種類・枠の色・記号・画面の要素・状態（S・ST）・道具・中身の確かめ。ほかのモジュールを読み込まない

// ほかのモジュールからも書きかえる値（ES モジュールでは、読み込んだ let に代入できないので、ここにまとめる）
export const ST = {
  SCH: { tables: {}, edges: [], enums: {} },
  HAS_SCH: false,
  SCH_INFO: null,
  db: null,
  canWrite: false,
  sel: null,
  act: null,
  view: { x: 0, y: 0, k: 1 },
  fitted: false,
  panelDirty: false,
  showLogical: false,
  GEO: { rows: new Map(), ends: new Map() },
  lastRoutes: new Map(),
  stkPal: false,
  stkDel: false,
  noteEdit: null,
  gripFocus: null,
  seenIds: null,
  newQueue: [],
  newIdx: 0,
  multi: new Set<string>(), // いくつも選んでいるとき（ST.sel が { type: "multi" }）："t:表の id"・"n:付箋の id"・"f:枠の id"
} as Record<string, any>;
export const inMulti = (k: string) => ST.sel?.type === "multi" && ST.multi.has(k);

export const SCH_EMBED = (window.__erPage && window.__erPage.sch) || null; // 図に埋め込んだ比べる元（保存先に meta/schema がないときに使う。設計ボードツールの ATS 版はページに入れる：window.__erPage） // 保存先の meta/schema から読む（なければ比べない）
export const ROW_H = 24, HEAD_H = 38, HEAD_L = 50, PAD_B = 10, NS = "http://www.w3.org/2000/svg";
export const headH = (t?) => (t.label ? HEAD_L : HEAD_H); // 論理名があると見出しが2行になる（上に物理名、下に小さく論理名）
export const KIND = {
  transaction: { label: "トランザクション", base: "#12cdd4", head: "#42878a", color: "青" },
  master: { label: "マスタ", base: "#fff6b6", head: "#8a8142", color: "黄" },
  category: { label: "項目カテゴリ", base: "#ffc6c6", head: "#8a4242", color: "ピンク" },
  fixed: { label: "固定値のテーブル", base: "#6631d7", head: "#59428a", color: "紫" },
  junction: { label: "中間テーブル", base: "#808080", head: "#666666", color: "灰色" },
  view: { label: "view テーブル", base: "#1a1a1a", head: "#1a1a1a", color: "黒" },
};
export const FRAME_COLORS = (window.__erPage && window.__erPage.frameColors) || [ // くすみカラー12色。4番目は大枠の線の色（同じ色相の濃い色）。5番目があれば色の注記（設計ボードツールの ATS 版：window.__erPage）
  ["white", "Snow", "#ffffff", "#8a8a8a"],
  ["ivory", "Ivory", "#f8f8f4", "#7c7c6b"],
  ["greige", "Greige", "#e5e2dc", "#81796a"],
  ["oat", "Oat", "#e8ddc6", "#8d7748"],
  ["rose", "Dusty Rose", "#e6d2d2", "#956f70"],
  ["clay", "Clay", "#e9d6c8", "#977155"],
  ["pear", "Pear", "#ececba", "#7e7e4c"],
  ["sage", "Sage", "#d5ddca", "#72815a"],
  ["eucalyptus", "Eucalyptus", "#cad9d2", "#638275"],
  ["mist", "Mist", "#c1ced8", "#637e92"],
  ["dusk", "Dusk", "#cccfdf", "#737898"],
  ["heather", "Heather", "#cac1cf", "#85728f"]
];
export const FRAME_ALIAS = { gray: "greige", pink: "rose", apricot: "clay", sand: "oat", yellow: "pear", lime: "sage", green: "sage", mint: "eucalyptus", azure: "mist", blue: "dusk", lavender: "heather", stone: "oat", olive: "sage", slate: "greige" }; // 前の色の名前（明るい色だったころのキー）
export const frameKey = (key?) => FRAME_ALIAS[key] || key || "white";
export const frameFill = (key?) => (FRAME_COLORS.find((c) => c[0] === frameKey(key)) || FRAME_COLORS[0])[2];
export const frameDeep = (key?) => (FRAME_COLORS.find((c) => c[0] === frameKey(key)) || FRAME_COLORS[0])[3]; // 大枠の線の色（背景と同じ色相の濃い色）
export const KEYCOL = { PK: "#1a1a1a", FK: "#ff6464", UK: "#305bab" };
export const KEYS = ["", "PK", "FK", "UK", "FK,UK", "PK,FK"];
export const ENDS = [["none", "なし"], ["one", "‖ 必ず1件"], ["zeroOrOne", "|○ 0か1件"], ["zeroOrMany", "○< 0件以上"], ["oneOrMany", "|< 1件以上"]];
export const END_TEXT = { none: "記号なし", one: "必ず1件", zeroOrOne: "0か1件", zeroOrMany: "0件以上", oneOrMany: "1件以上" };
export const END_SYM = { none: "―", one: "‖", zeroOrOne: "|○", zeroOrMany: "○<", oneOrMany: "|<" };
export const $ = (id?: string): any => document.getElementById(id); // 画面の要素（型はまだゆるく any）
export const svg = $("svg"), world = $("world"), gF = $("gF"), gE = $("gE"), gT = $("gT"), gN = $("gN"), gL = $("gL"), gX = $("gX"); // gL: 線の文言（表より上に出す）
export const stage = $("stage"), panel = $("panel"), tip = $("tip");
export const S = { tables: new Map(), edges: new Map(), frames: new Map(), meta: new Map(), notes: new Map() }; // notes：付箋
export const overT = new Map(), overF = new Map(), overE = new Map();
export const loaded = { tables: false, edges: false, frames: false };
export const undoStack = [];
export const QHIT = new Set<string>(); // 「図の中を探す」で当たった物の id（表・列・付箋・大枠・線）。描くときに qhit の印を付ける（search.ts）
// ---------- helpers ----------
export const el = (tag?, attrs = {}, parent?) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
export const esc = (s?) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const clone = (o?) => JSON.parse(JSON.stringify(o));
export const uid = (p?) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const em = (s?, px?, f?) => [...String(s)].reduce((w, ch) => w + px * (/[A-Z]/.test(ch) ? 0.68 : /[ -~]/.test(ch) ? f : 1.0), 0);
// 列の論理名: 行に書いた論理名（r.l）があればそれ、なければ schema.prisma のコメント。上の「列の論理名」で表示・非表示（見る人ごとに覚える）
// 表の幅は、論理名を出していてもいなくても、論理名の分をいつも空けておく（切り替えで表の大きさ・線・枠が動かない。全員で同じ幅）
export const LG_PX = 11.5, LG_MAX = 180, LG_MIN = 96; // 論理名の文字の大きさ／いちばん長いときの幅（はみ出す分は … で切る）／論理名がまだ短い・ない表でも空けておく幅
export const clipText = (s?, px?, max?) => { if (em(s, px, 0.6) <= max) return s; let out = ""; for (const ch of s) { if (em(out + ch + "…", px, 0.6) > max) break; out += ch; } return out + "…"; };
// 行の高さ: 行の左右どちらかに線が2本以上つくと、線の数に合わせて行が高くなる（線の端は SPREAD ずつ離す）
export const SPREAD = 16;
export const rowsGeo = (t?) => ST.GEO.rows.get(t.id) || t.rows.map((r, i) => ({ top: headH(t) + i * ROW_H, h: ROW_H }));
export const H = (t?) => headH(t) + rowsGeo(t).reduce((a, r) => a + r.h, 0) + PAD_B;
export const rowCenter = (t?, i?) => { if (i < 0) return t.y + headH(t) / 2; const r = rowsGeo(t)[i]; return r ? t.y + r.top + r.h / 2 : t.y + headH(t) / 2; };
export const T = (id?) => { const t = S.tables.get(id); if (!t) return null; const o = overT.get(id); return { ...t, ...(o || {}), id }; };
export const F = (id?) => { const f = S.frames.get(id); if (!f) return null; const o = overF.get(id); return o ? { ...f, ...o } : f; };
export const E = (id?) => { const e = S.edges.get(id); if (!e) return null; const o = overE.get(id); return o ? { ...e, ...o, route: null } : e; };
export const rowIdx = (t?, rid?) => t.rows.findIndex((r) => r.id === rid);
export const rowName = (t?, rid?) => { const r = t.rows.find((x) => x.id === rid); return r ? r.n : null; };
// ---------- validation of shared data ----------
export const num = (v?) => typeof v === "number" && isFinite(v);
export const APP_VIEW = "er"; // この画面の種類（アーティファクトで ER図とフローチャートを切りかえるときに使う）
export function validTable(v?) { return v && typeof v.name === "string" && num(v.x) && num(v.y) && Array.isArray(v.rows) && v.rows.every((r) => r && typeof r.id === "string" && typeof r.n === "string"); }
export function validEdge(v?) { return v && v.a && v.b && typeof v.a.t === "string" && typeof v.b.t === "string"; }
export function validFrame(v?) { return v && num(v.x) && num(v.y) && num(v.w) && num(v.h); }
export const VALID = { tables: validTable, edges: validEdge, frames: validFrame, meta: (v?) => v && typeof v === "object", notes: (v?) => v && num(v.x) && num(v.y) && num(v.w) && num(v.h) && v.w > 0 && v.h > 0 && (v.text == null || typeof v.text === "string") && (v.fs == null || (num(v.fs) && v.fs >= 8 && v.fs <= 120)) }; // 文字の大きさは 8〜120px（src/kit/ui-kit.ts の FS_MIN・FS_MAX）
export function normTable(v?) { return { ...v, label: typeof v.label === "string" && v.label.trim() ? v.label : undefined, kind: KIND[v.kind] ? v.kind : "transaction", rows: v.rows.map((r) => ({ id: r.id, k: typeof r.k === "string" ? r.k : "", n: r.n, t: typeof r.t === "string" ? r.t : "", ...(typeof r.l === "string" && r.l.trim() ? { l: r.l } : {}) })) }; }

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  try { ST.showLogical = localStorage.getItem("er-show-logical") === "1"; } catch (_) {}
}

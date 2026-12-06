(() => {
"use strict";
const FK = window.FlowKit;
// ROOT：ふつうは document。アーティファクトでは ER図と同じページの中に入れる（Shadow DOM）ので、その根
const ROOT = window.__flowRoot || document;
const APP_VIEW = "flow"; // この画面の種類（アーティファクトで ER図とフローチャートを切りかえるときに使う）
// 保存先などの入り口：アーティファクトでは、フローチャートごとの場所（flows/<id>/…）につなぐ部品が入る
const FLOW_USE = (n) => (window.__flowUse ? window.__flowUse(n) : window.claude.use(n));
const $ = (id) => ROOT.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => typeof v === "number" && isFinite(v);
const clone = (o) => JSON.parse(JSON.stringify(o));
const uid = (p) => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const NS = "http://www.w3.org/2000/svg";
function el(tag, attrs, parent) { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }
const svg = $("svg"), world = $("world"), stage = $("stage"), panel = $("panel");
const gF = $("gF"), gE = $("gE"), gN = $("gN"), gL = $("gL"), gU = $("gU");
const THEMES = FK.THEMES, SHAPES = FK.SHAPES, SHAPE_KEYS = FK.SHAPE_KEYS;
const SNAP = 8;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/* ---------- 図の種類（フローチャート・付箋ボード・画面遷移図）。同じ画面で、置く物・右の欄・ダブルクリックで置く物が変わる ---------- */
//   アプリでは、図の画面を返すときに Worker が window.__flowKind を入れる。アーティファクトでは、タブを切りかえるときに入れる
const KINDS = {
  free: { name: "自由ボード", sub: "まだ決めていないとき。図形・付箋・画面・枠をなんでも置ける", dbl: "sticky", bg: "#eceef2", fg: "#33373d", icon: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18.5c2.5-6 5-9 7-9s2 4 4 4 3-3 5-6"/><circle cx="5" cy="6" r="1.6"/><rect x="15" y="15" width="5" height="5" rx="1"/></svg>' },
  flow: { name: "フローチャート", sub: "業務の流れ・分岐", dbl: "process", bg: "#fff1c7", fg: "#7a5600", icon: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="1" y="1.5" width="6" height="4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 10.5 14.5 13 12 15.5 9.5 13z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 5.5v3.5h8v1.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' },
  board: { name: "付箋ボード", sub: "ふりかえり・アイデア出し・投票", dbl: "sticky", bg: "#ffe3ec", fg: "#8c1f45", icon: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="1.2" y="1.2" width="8.6" height="8.6" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6 6h8.8v6l-2.8 2.8H6z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>' },
  screen: { name: "画面遷移図", sub: "画面ID・Figma のリンク付き", dbl: "screen", bg: "#e3edff", fg: "#1c3f8c", icon: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="1" y="1.5" width="8" height="6.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="10.5" y="7.5" width="4.5" height="7.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 8v3.8h3.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m7.6 10.6 1.4 1.2-1.4 1.2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>' },
};
const kind = () => (KINDS[window.__flowKind] ? window.__flowKind : "flow");
const LINKS = window.ErLinks || null; // 図どうしのリンク（src/kit/links.ts）
if (LINKS) LINKS.styleInto(ROOT);
const UI = window.UIKit; // アイコン・付箋の色・付箋の上のバー（src/kit/ui-kit.ts）
UI.styleInto(ROOT); UI.decorate(ROOT); // アイコンの関数 IC はコメントの部分（src/screens/collab_block.js）にある
UI.panelToggle({ panel, btn: $("pn-tog"), key: "flow", onChange: () => placeStk() }); // 右の欄を開け閉めする（人ごとに覚える）
const isBoard = () => kind() === "board", isScreen = () => kind() === "screen";
const stickyFirst = () => isBoard() || kind() === "free"; // 付箋が主役の種類（付箋の ＋・Tab は「となりに付箋」）
if (window.HelpKit && ROOT === document) window.HelpKit.setup({ kind: () => kind(), auto: true }); // 使い方（絵つき。src/kit/help.ts。アプリだけ）

/* ---------- アイコン（24×24 の線の絵。どれもこのアプリのために描いたもの） ---------- */
const ICONS = {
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
const ICON_KEYS = Object.keys(ICONS);
const iconSvg = (k) => (ICONS[k] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k][1]}</svg>` : "");

/* ---------- 状態 ---------- */
// 保存先の入れ物：nodes（図形）・links（矢印）・frames（レーン・グループ）・meta（題名・持ち票）・votes（付箋の票）・comments・reactions
const S = { nodes: new Map(), links: new Map(), frames: new Map(), meta: new Map(), votes: new Map(), get tables() { return this.nodes; }, get edges() { return this.links; } };
const loaded = { nodes: false, links: false, frames: false };
let db = null, canWrite = false, queue = Promise.resolve(), pendingWrites = 0;
let view = { x: 80, y: 60, k: 1 };
const SEL = new Set(); // "n:id" "l:id" "f:id"
let sel = null; // 何か選んでいるか（コメントの部分が見る）
const undoStack = [], redoStack = [];
let lastRoutes = new Map();
let drag = null, spaceDown = false, editing = null, hoverNode = null;
const T = (id) => { const n = S.nodes.get(id); return n ? { ...n, id } : null; };
const F = (id) => { const f = S.frames.get(id); return f ? { ...f, id } : null; };
const isGroup = (f) => !!f && f.kind === "group";
const nodeLabel = (id) => { const n = S.nodes.get(id); if (!n) return "?"; const t0 = String(n.text || "").split("\n")[0].trim(), t = t0 ? (t0.length > 18 ? t0.slice(0, 18) + "…" : t0) : SHAPES[n.shape] ? SHAPES[n.shape].label : "図形"; return n.code ? n.code + " " + t : t; };
const themeOf = (c) => THEMES[c] || THEMES.blue;
let stkPal = false, stkDel = false; // 付箋の上のバー：色を選ぶ欄・消すかの確かめ
function setSel(keys) {
  stkPal = false; stkDel = false;
  SEL.clear(); for (const k of keys || []) SEL.add(k);
  sel = SEL.size ? { size: SEL.size } : null;
  requestRender(); renderPanel(true);
}
const selIds = (p) => [...SEL].filter((k) => k[0] === p).map((k) => k.slice(2));
const selOne = () => (SEL.size === 1 ? [...SEL][0] : null);

/* ---------- 正しい中身か（ほかの人の書き込みも含めて確かめる） ---------- */
const VALID = {
  nodes: (v) => v && SHAPES[v.shape] && num(v.x) && num(v.y) && num(v.w) && num(v.h) && v.w > 0 && v.h > 0 && (v.text == null || typeof v.text === "string"),
  links: (v) => v && v.a && v.b && typeof v.a.t === "string" && typeof v.b.t === "string",
  frames: (v) => v && num(v.x) && num(v.y) && num(v.w) && num(v.h) && v.w > 0 && v.h > 0,
  meta: (v) => v && typeof v === "object",
  votes: (v) => v && typeof v.n === "string" && typeof v.by === "string",
};
const SIDES = ["T", "R", "B", "L"];
const normSide = (s) => (SIDES.includes(s) ? s : null);

/* ---------- 形を描く ---------- */
// 図形の外形（0,0 から w,h の中）。戻り値は SVG の path の d
function shapePath(shape, w, h, v) {
  const r = Math.min(10, w / 4, h / 4);
  const rr = (x, y, ww, hh, rad) => `M${x + rad},${y}H${x + ww - rad}A${rad},${rad} 0 0 1 ${x + ww},${y + rad}V${y + hh - rad}A${rad},${rad} 0 0 1 ${x + ww - rad},${y + hh}H${x + rad}A${rad},${rad} 0 0 1 ${x},${y + hh - rad}V${y + rad}A${rad},${rad} 0 0 1 ${x + rad},${y}Z`;
  switch (shape) {
    case "terminal": return rr(0, 0, w, h, h / 2);
    case "decision": { const k = 6, mx = w / 2, my = h / 2, a = Math.atan2(h / 2, w / 2), dx = k * Math.cos(a), dy = k * Math.sin(a);
      return `M${mx - dx},${dy}Q${mx},0 ${mx + dx},${dy}L${w - dx},${my - dy}Q${w},${my} ${w - dx},${my + dy}L${mx + dx},${h - dy}Q${mx},${h} ${mx - dx},${h - dy}L${dx},${my + dy}Q0,${my} ${dx},${my - dy}Z`; }
    case "data": { const s = Math.min(18, w / 6); return `M${s + 3},0H${w - 3}Q${w},0 ${w - 1},3L${w - s - 1},${h - 3}Q${w - s - 2},${h} ${w - s - 5},${h}H3Q0,${h} 1,${h - 3}L${s + 1},3Q${s + 2},0 ${s + 5},0Z`; }
    case "document": return `M${r},0H${w - r}A${r},${r} 0 0 1 ${w},${r}V${h - 12}C${w * 0.78},${h - 24} ${w * 0.56},${h - 2} ${w * 0.34},${h - 4}S${w * 0.08},${h - 16} 0,${h - 10}V${r}A${r},${r} 0 0 1 ${r},0Z`;
    case "database": { const ry = Math.min(10, h / 6); return `M0,${ry}A${w / 2},${ry} 0 0 1 ${w},${ry}V${h - ry}A${w / 2},${ry} 0 0 1 0,${h - ry}Z`; }
    case "delay": { const rad = Math.min(h / 2, w / 2); return `M6,0H${w - rad}A${rad},${h / 2} 0 0 1 ${w - rad},${h}H6Q0,${h} 0,${h - 6}V6Q0,0 6,0Z`; }
    case "prepare": { const s = Math.min(20, w / 6); return `M${s},0H${w - s}L${w},${h / 2}L${w - s},${h}H${s}L0,${h / 2}Z`; }
    case "circle": { const rad = Math.min(w, h) / 2; return `M${w / 2 - rad},${h / 2}A${rad},${rad} 0 1 1 ${w / 2 + rad},${h / 2}A${rad},${rad} 0 1 1 ${w / 2 - rad},${h / 2}Z`; }
    case "sticky": return `M2,0H${w - 2}Q${w},0 ${w},2V${h - 18}L${w - 18},${h}H2Q0,${h} 0,${h - 2}V2Q0,0 2,0Z`;
    case "screen": return rr(0, 0, w, h, v === "sp" ? 16 : v === "tb" ? 14 : 8);
    case "modal": return rr(0, 0, w, h, 10);
    case "mail": return rr(0, 0, w, h, 6);
    case "cloud": { // 雲（0〜1 の形を、幅・高さに合わせて広げる）
      const P = [[0.24, 0.97], ["C", 0.08, 0.97, 0.0, 0.83, 0.05, 0.68], ["C", 0.0, 0.52, 0.1, 0.38, 0.25, 0.4], ["C", 0.27, 0.18, 0.47, 0.04, 0.62, 0.15], ["C", 0.75, 0.02, 0.96, 0.11, 0.94, 0.34], ["C", 1.0, 0.43, 1.0, 0.66, 0.94, 0.75], ["C", 0.97, 0.9, 0.86, 0.98, 0.76, 0.97]];
      const f = (x, y) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`;
      return `M${f(...P[0])}` + P.slice(1).map((c) => `C${f(c[1], c[2])} ${f(c[3], c[4])} ${f(c[5], c[6])}`).join("") + "Z"; }
    case "person": { // 人：頭（円）と、上の丸い体
      const hr = Math.min(w * 0.26, h * 0.19), cx = w / 2, bt = hr * 2 + 6, R = Math.min(22, w / 2, (h - bt) / 2); // 肩は小さく丸める（横の矢印が体にくっつくように）
      return `M0,${h - 6}V${bt + R}A${R},${R} 0 0 1 ${R},${bt}H${w - R}A${R},${R} 0 0 1 ${w},${bt + R}V${h - 6}Q${w},${h} ${w - 6},${h}H6Q0,${h} 0,${h - 6}Z`
        + `M${cx - hr},${hr + 1}A${hr},${hr} 0 1 1 ${cx + hr},${hr + 1}A${hr},${hr} 0 1 1 ${cx - hr},${hr + 1}Z`; }
    case "subprocess": return rr(0, 0, w, h, 6);
    case "text": return `M0,0H${w}V${h}H0Z`;
    default: return rr(0, 0, w, h, r);
  }
}
// 外形のほかに描く線（データベースのふた、定義済み処理の縦線、画面の上の帯、付箋の折り返し）。n は図形（画面の種類・画面ID を見る）
function shapeExtras(g, shape, w, h, th, n) {
  if (shape === "database") { const ry = Math.min(10, h / 6); el("path", { d: `M0,${ry}A${w / 2},${ry} 0 0 0 ${w},${ry}A${w / 2},${ry} 0 0 0 0,${ry}Z`, fill: th.soft, stroke: th.stroke, "stroke-width": 1.6 }, g); }
  else if (shape === "subprocess") { el("path", { d: `M12,0V${h}M${w - 12},0V${h}`, stroke: th.stroke, "stroke-width": 1.4, fill: "none" }, g); }
  else if (shape === "modal") {
    // モーダル：上の帯と、右上の ×（閉じる）
    el("path", { d: `M10,0H${w - 10}A10,10 0 0 1 ${w},10V20H0V10A10,10 0 0 1 10,0Z`, fill: th.soft, stroke: "none" }, g);
    el("path", { d: `M0,20H${w}`, stroke: th.stroke, "stroke-width": 1.2, opacity: 0.55 }, g);
    el("path", { d: `M${w - 15},6.5l7,7M${w - 8},6.5l-7,7`, stroke: th.stroke, "stroke-width": 1.5, "stroke-linecap": "round", opacity: 0.8 }, g);
  } else if (shape === "mail") {
    // メール：封筒のふた
    el("path", { d: `M1.5,2L${w / 2},22L${w - 1.5},2`, fill: "none", stroke: th.stroke, "stroke-width": 1.3, "stroke-linejoin": "round", opacity: 0.75 }, g);
  } else if (shape === "screen" && n && n.dev === "tb") {
    // タブレット：上の帯と、まん中のカメラ
    el("path", { d: `M14,0H${w - 14}A14,14 0 0 1 ${w},14V20H0V14A14,14 0 0 1 14,0Z`, fill: th.soft, stroke: "none" }, g);
    el("path", { d: `M0,20H${w}`, stroke: th.stroke, "stroke-width": 1.2, opacity: 0.55 }, g);
    if (!n.code) el("circle", { cx: w / 2, cy: 10, r: 2.6, fill: th.stroke, opacity: 0.4 }, g);
  } else if (shape === "screen" && n && n.dev === "sp") {
    // スマホ：丸い角の帯と、まん中の受話口（画面ID があれば、そこに出す）
    el("path", { d: `M16,0H${w - 16}A16,16 0 0 1 ${w},16V22H0V16A16,16 0 0 1 16,0Z`, fill: th.soft, stroke: "none" }, g);
    el("path", { d: `M0,22H${w}`, stroke: th.stroke, "stroke-width": 1.2, opacity: 0.55 }, g);
    if (!n.code) el("rect", { x: w / 2 - 14, y: 8.5, width: 28, height: 5, rx: 2.5, fill: th.stroke, opacity: 0.35 }, g);
  } else if (shape === "screen") {
    el("path", { d: `M8,0H${w - 8}A8,8 0 0 1 ${w},8V18H0V8A8,8 0 0 1 8,0Z`, fill: th.soft, stroke: "none" }, g);
    el("path", { d: `M0,18H${w}`, stroke: th.stroke, "stroke-width": 1.2, opacity: 0.55 }, g);
    [10, 18, 26].forEach((x, i) => el("circle", { cx: x, cy: 9, r: 2.4, fill: ["#ef7b70", "#f2c14e", "#69c27e"][i] }, g));
  } else if (shape === "sticky") { el("path", { d: `M${w},${h - 18}L${w - 18},${h}V${h - 15}Q${w - 18},${h - 18} ${w - 15},${h - 18}Z`, fill: "#000", opacity: 0.09 }, g); }
}
const STICKY_C = UI.STICKY, STICKY = STICKY_C.yellow; // 付箋の色（こい色・蛍光も。ER図の付箋と同じ）
const STICKY_NAME = Object.fromEntries(Object.entries(STICKY_C).map(([k, v]) => [k, v.name]));
// 付箋の色：塗りは付箋の色、線などは同じ名前の色
// テキスト：背景（n.bg。付箋の色の名前。なければ透明）と文字の色（n.ink。なければ背景に合う色）
const textTheme = (n) => ({ ...themeOf("white"), ink: UI.inkOf(n.bg && STICKY_C[n.bg] ? n.bg : "none", n.ink) });
const stickyTheme = (c, ink) => ({ ...themeOf(c || "yellow"), fill: (STICKY_C[c] || STICKY).fill, ink: UI.inkOf(c, ink) }); // ink：付箋の文字の色（なければ付箋の色に合わせる）

/* ---------- 矢印の口（図形の上下左右のまん中） ---------- */
function portOf(n, side, off = 0) {
  const { x, y, w, h } = n;
  const lim = (len) => Math.max(-len * 0.32, Math.min(len * 0.32, off));
  if (side === "T") return [x + w / 2 + lim(w), y];
  if (side === "B") return [x + w / 2 + lim(w), y + h];
  if (side === "L") return [x, y + h / 2 + lim(h)];
  return [x + w, y + h / 2 + lim(h)];
}
const DIRV = { T: [0, -1], R: [1, 0], B: [0, 1], L: [-1, 0] };
const DIRI = { R: 0, L: 1, B: 2, T: 3 }; // 道を探すときの向きの番号（右・左・下・上）
const OPP = { T: "B", B: "T", L: "R", R: "L" };
// 2つの図形の位置から、自動でつなぐ辺を決める
function autoSides(A, B) {
  const ax = A.x + A.w / 2, ay = A.y + A.h / 2, bx = B.x + B.w / 2, by = B.y + B.h / 2, dx = bx - ax, dy = by - ay;
  const gapY = dy > 0 ? B.y - (A.y + A.h) : A.y - (B.y + B.h), gapX = dx > 0 ? B.x - (A.x + A.w) : A.x - (B.x + B.w);
  if (gapY >= 18 && (gapY >= gapX || gapX < 18)) return dy > 0 ? ["B", "T"] : ["T", "B"];
  if (gapX >= 18) return dx > 0 ? ["R", "L"] : ["L", "R"];
  return Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? ["B", "T"] : ["T", "B"]) : dx > 0 ? ["R", "L"] : ["L", "R"];
}

/* ---------- 矢印の道（図形をよけて直角に曲がる） ---------- */
function heapPush(hp, f, s) { hp.push([f, s]); let i = hp.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (hp[j][0] <= hp[i][0]) break; [hp[i], hp[j]] = [hp[j], hp[i]]; i = j; } }
function heapPop(hp) { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === i) break; [hp[i], hp[m]] = [hp[m], hp[i]]; i = m; } } return top; }
const R_BEND = 70;
// rects を M だけ広げてよけ、S0 から T0 まで（向き d0 で出て、向き dEnd で着く）、短くて曲がりの少ない道
function routeOne(rects, M, S0, d0, T0, dEnd) {
  const inf = rects.map((r) => [r[0] - M, r[1] - M, r[2] + M, r[3] + M]);
  const inside = (x, y) => inf.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
  if (inside(S0[0], S0[1]) || inside(T0[0], T0[1])) return null;
  const xs = [...new Set([S0[0], T0[0], ...inf.flatMap((r) => [r[0], r[2]])])].sort((a, b) => a - b);
  const ys = [...new Set([S0[1], T0[1], ...inf.flatMap((r) => [r[1], r[3]])])].sort((a, b) => a - b);
  // 2つの口の中ほどの線も候補にする（まっすぐな道がよく通る）
  const mx = (S0[0] + T0[0]) / 2, my = (S0[1] + T0[1]) / 2;
  if (!xs.includes(mx)) { xs.push(mx); xs.sort((a, b) => a - b); }
  if (!ys.includes(my)) { ys.push(my); ys.sort((a, b) => a - b); }
  const nx = xs.length, ny = ys.length;
  const rowB = ys.map((y) => inf.filter((r) => y > r[1] && y < r[3]));
  const colB = xs.map((x) => inf.filter((r) => x > r[0] && x < r[2]));
  const freeH = (j, a, b) => rowB[j].every((r) => Math.max(a, r[0]) >= Math.min(b, r[2]));
  const freeV = (i, a, b) => colB[i].every((r) => Math.max(a, r[1]) >= Math.min(b, r[3]));
  const si = xs.indexOf(S0[0]), sj = ys.indexOf(S0[1]), ti = xs.indexOf(T0[0]), tj = ys.indexOf(T0[1]);
  const N = nx * ny * 4, g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const DI = [1, -1, 0, 0], DJ = [0, 0, 1, -1], REV = [1, 0, 3, 2];
  const st0 = (sj * nx + si) * 4 + d0; g[st0] = 0;
  const hh = (i, j) => Math.abs(xs[i] - T0[0]) + Math.abs(ys[j] - T0[1]);
  const heap = []; heapPush(heap, hh(si, sj), st0);
  let best = Infinity, bestS = -1, pops = 0;
  while (heap.length && pops++ < 200000) {
    const [f, s] = heapPop(heap);
    if (f >= best) break;
    const d = s & 3, node = s >> 2, i = node % nx, j = (node - i) / nx, gs = g[s];
    if (f > gs + hh(i, j) + 1e-6) continue;
    if (i === ti && j === tj) { const tot = gs + (d === dEnd ? 0 : d === REV[dEnd] ? Infinity : R_BEND); if (tot < best) { best = tot; bestS = s; } continue; }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === REV[d]) continue;
      const i2 = i + DI[nd], j2 = j + DJ[nd];
      if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) continue;
      if (nd < 2 ? !freeH(j, Math.min(xs[i], xs[i2]), Math.max(xs[i], xs[i2])) : !freeV(i, Math.min(ys[j], ys[j2]), Math.max(ys[j], ys[j2]))) continue;
      const s2 = (j2 * nx + i2) * 4 + nd, c = gs + Math.abs(xs[i2] - xs[i]) + Math.abs(ys[j2] - ys[j]) + (nd === d ? 0 : R_BEND);
      if (c < g[s2]) { g[s2] = c; prev[s2] = s; heapPush(heap, c + hh(i2, j2), s2); }
    }
  }
  if (bestS < 0) return null;
  const pts = [];
  for (let s = bestS; s >= 0; s = prev[s]) { const node = s >> 2, i = node % nx, j = (node - i) / nx; pts.push([xs[i], ys[j]]); }
  return pts.reverse();
}
function simplify(pts) {
  const out = [], eq = (a, b) => Math.abs(a - b) < 0.01;
  for (const p of pts) {
    const b = out[out.length - 1];
    if (b && eq(b[0], p[0]) && eq(b[1], p[1])) continue;
    const a = out[out.length - 2];
    if (a && ((eq(a[0], b[0]) && eq(b[0], p[0])) || (eq(a[1], b[1]) && eq(b[1], p[1])))) { out[out.length - 1] = p.slice(); continue; }
    out.push(p.slice());
  }
  return out;
}
// よけない簡単な直角の道（ドラッグ中や、道が見つからないとき）
function elbow(P0, sa, P1, sb) {
  const st = 20, a = [P0[0] + DIRV[sa][0] * st, P0[1] + DIRV[sa][1] * st], b = [P1[0] + DIRV[sb][0] * st, P1[1] + DIRV[sb][1] * st];
  const va = sa === "T" || sa === "B", vb = sb === "T" || sb === "B";
  let mid;
  if (va && vb) { const my = (a[1] + b[1]) / 2; mid = [[a[0], my], [b[0], my]]; }
  else if (!va && !vb) { const mx = (a[0] + b[0]) / 2; mid = [[mx, a[1]], [mx, b[1]]]; }
  else if (va) mid = [[a[0], b[1]]];
  else mid = [[b[0], a[1]]];
  return simplify([P0, a, ...mid, b, P1]);
}
// 同じ所を通る線を少し離す
function spreadSegs(cl, vert) {
  const ax = vert ? 0 : 1;
  const n = cl.length, gap = 10, c = cl[0].c;
  cl.sort((u, v) => u.lo - v.lo);
  cl.forEach((s, i) => { const v = Math.max(s.min, Math.min(s.max, c + (i - (n - 1) / 2) * gap)); s.p[s.k][ax] = v; s.p[s.k + 1][ax] = v; });
}
function nudge(routes) {
  for (const vert of [true, false]) {
    const ax = vert ? 0 : 1, bx = 1 - ax, segs = [];
    for (const [, p] of routes) {
      const n = p.length - 1;
      for (let k = 1; k < n - 1; k++) {
        const a = p[k], b = p[k + 1];
        if ((Math.abs(a[0] - b[0]) < 0.01) !== vert) continue;
        const c = a[ax], lo = Math.min(a[bx], b[bx]), hi = Math.max(a[bx], b[bx]);
        if (hi - lo < 0.01) continue;
        const s = { p, k, c, lo, hi, min: -Infinity, max: Infinity };
        if (k === 1) { if (p[1][ax] > p[0][ax]) s.min = p[0][ax] + 14; else if (p[1][ax] < p[0][ax]) s.max = p[0][ax] - 14; }
        if (k + 1 === n - 1) { if (p[n - 1][ax] > p[n][ax]) s.min = Math.max(s.min, p[n][ax] + 14); else if (p[n - 1][ax] < p[n][ax]) s.max = Math.min(s.max, p[n][ax] - 14); }
        segs.push(s);
      }
    }
    segs.sort((u, v) => u.c - v.c || u.lo - v.lo);
    for (let i = 0; i < segs.length; ) {
      let j = i; while (j + 1 < segs.length && Math.abs(segs[j + 1].c - segs[i].c) < 0.5) j++;
      const same = segs.slice(i, j + 1).sort((u, v) => u.lo - v.lo);
      let cl = [same[0]], top = same[0].hi;
      for (let q = 1; q <= same.length; q++) {
        if (q < same.length && same[q].lo < top - 1) { cl.push(same[q]); top = Math.max(top, same[q].hi); continue; }
        if (cl.length > 1) spreadSegs(cl, vert);
        if (q < same.length) { cl = [same[q]]; top = same[q].hi; }
      }
      i = j + 1;
    }
  }
}
// 線ごとに、どの辺のどこにつくかを決める（同じ辺に何本も来たら、少しずつずらす）
function planLinks(nodesOver) {
  const nodeAt = (id) => (nodesOver && nodesOver.has(id) ? nodesOver.get(id) : S.nodes.get(id));
  const plans = [], bySide = new Map();
  for (const [id, l] of S.links) {
    const A = nodeAt(l.a.t), B = nodeAt(l.b.t); if (!A || !B) continue;
    let sa = normSide(l.a.s), sb = normSide(l.b.s);
    if (!sa || !sb) { const [x, y] = autoSides(A, B); sa = sa || x; sb = sb || y; }
    if (l.a.t === l.b.t && sa === sb) sb = sa === "R" ? "B" : "R";
    const p = { id, l, A, B, sa, sb };
    plans.push(p);
    for (const [end, nid, side, other] of [["a", l.a.t, sa, B], ["b", l.b.t, sb, A]]) {
      const k = nid + "|" + side; if (!bySide.has(k)) bySide.set(k, []);
      bySide.get(k).push({ p, end, toward: side === "T" || side === "B" ? other.x + other.w / 2 : other.y + other.h / 2 });
    }
  }
  // 分岐・準備・結合子は、1つの辺に1本だけ：重なったら（自動で決めた線を）空いている辺へ回す
  for (const [k, list] of [...bySide]) {
    if (list.length < 2) continue;
    const [nid, side] = k.split("|"), n = nodeAt(nid);
    if (!n || !["decision", "circle", "prepare"].includes(n.shape)) continue;
    const fixed = (x) => !!normSide(x.end === "a" ? x.p.l.a.s : x.p.l.b.s);
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    const score = (x, s) => { const o = x.end === "a" ? x.p.B : x.p.A, v = [o.x + o.w / 2 - cx, o.y + o.h / 2 - cy], l = Math.hypot(v[0], v[1]) || 1; return (DIRV[s][0] * v[0] + DIRV[s][1] * v[1]) / l; };
    // いちばん向きの合う1本は残す（固定の線は動かさない）
    const keep = list.filter(fixed).concat(list.filter((x) => !fixed(x)).sort((u, v) => score(v, side) - score(u, side))).slice(0, Math.max(1, list.filter(fixed).length));
    for (const x of list) {
      if (keep.includes(x) || fixed(x)) continue;
      const used = new Set(SIDES.filter((s) => (bySide.get(nid + "|" + s) || []).length));
      const free = SIDES.filter((s) => !used.has(s) && s !== side).sort((a, b) => score(x, b) - score(x, a));
      if (!free.length) continue;
      const ns = free[0];
      bySide.set(k, bySide.get(k).filter((y) => y !== x));
      if (!bySide.has(nid + "|" + ns)) bySide.set(nid + "|" + ns, []);
      bySide.get(nid + "|" + ns).push(x);
      x.p[x.end === "a" ? "sa" : "sb"] = ns;
    }
  }
  for (const [k, list] of bySide) {
    const [nid, side] = k.split("|"), n = nodeAt(nid);
    const single = n && (n.shape === "decision" || n.shape === "circle" || n.shape === "prepare");
    list.sort((u, v) => u.toward - v.toward || (u.p.id < v.p.id ? -1 : 1));
    list.forEach((x, i) => { x.p[x.end === "a" ? "oa" : "ob"] = single ? 0 : (i - (list.length - 1) / 2) * 16; });
  }
  return plans;
}
let RC = { key: "", out: new Map() };
function computeRoutes(nodesOver) {
  const plans = planLinks(nodesOver), out = new Map();
  const nodeAt = (id) => (nodesOver && nodesOver.has(id) ? nodesOver.get(id) : S.nodes.get(id));
  const rects = [...S.nodes.keys()].map((id) => { const n = nodeAt(id); return [n.x, n.y, n.x + n.w, n.y + n.h, id]; });
  if (nodesOver && nodesOver.size) {
    // ドラッグ中：動いている図形につながる線だけ、簡単な道で引き直す
    for (const p of plans) {
      const moved = nodesOver.has(p.l.a.t) || nodesOver.has(p.l.b.t);
      if (!moved && RC.out.has(p.id)) { out.set(p.id, RC.out.get(p.id).map((q) => q.slice())); continue; }
      out.set(p.id, elbow(portOf(p.A, p.sa, p.oa), p.sa, portOf(p.B, p.sb, p.ob), p.sb));
    }
    lastRoutes = out; return out;
  }
  const key = rects.map((r) => r.slice(0, 4).join(",")).join(";") + "|" + plans.map((p) => p.id + p.sa + p.sb + p.oa + "," + p.ob + p.l.a.t + p.l.b.t).join(";");
  if (key !== RC.key) {
    const res = new Map();
    for (const p of plans) {
      const P0 = portOf(p.A, p.sa, p.oa), P1 = portOf(p.B, p.sb, p.ob);
      let r = null;
      for (const [M, st] of [[14, 22], [6, 12]]) {
        const S0 = [P0[0] + DIRV[p.sa][0] * st, P0[1] + DIRV[p.sa][1] * st], T0 = [P1[0] + DIRV[p.sb][0] * st, P1[1] + DIRV[p.sb][1] * st];
        const obs = rects.map((q) => q.slice(0, 4));
        const path = routeOne(obs, M, S0, DIRI[p.sa], T0, DIRI[OPP[p.sb]]);
        if (path) { r = simplify([P0, ...path, P1]); break; }
      }
      res.set(p.id, r || elbow(P0, p.sa, P1, p.sb));
    }
    nudge(res);
    RC = { key, out: res };
  }
  for (const p of plans) out.set(p.id, RC.out.get(p.id).map((q) => q.slice()));
  lastRoutes = out;
  return out;
}
// 角を丸めた道
function roundPath(pts, rad = 9) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1];
    const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by), r = Math.min(rad, l1 / 2, l2 / 2);
    if (r < 0.5) { d += `L${bx},${by}`; continue; }
    const p1 = [bx - ((bx - ax) / l1) * r, by - ((by - ay) / l1) * r], p2 = [bx + ((cx - bx) / l2) * r, by + ((cy - by) / l2) * r];
    d += `L${p1[0].toFixed(1)},${p1[1].toFixed(1)}Q${bx},${by} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const z = pts[pts.length - 1]; d += `L${z[0]},${z[1]}`;
  return d;
}
function shorten(pts, atEnd, by) {
  const p = pts.map((q) => q.slice());
  const [i, j] = atEnd ? [p.length - 1, p.length - 2] : [0, 1];
  const dx = p[j][0] - p[i][0], dy = p[j][1] - p[i][1], l = Math.hypot(dx, dy) || 1, s = Math.min(by, l - 1);
  p[i][0] += (dx / l) * s; p[i][1] += (dy / l) * s;
  return p;
}
function arrowHead(g, tip, from, color, size = 11) {
  const dx = tip[0] - from[0], dy = tip[1] - from[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, w = size * 0.42;
  const bx = tip[0] - ux * size, by = tip[1] - uy * size;
  el("path", { class: "head", d: `M${tip[0]},${tip[1]}L${bx - uy * w},${by + ux * w}Q${tip[0] - ux * size * 0.72},${tip[1] - uy * size * 0.72} ${bx + uy * w},${by - ux * w}Z`, fill: color }, g);
}
function midOf(pts) { let best = 0, bl = -1; for (let j = 0; j < pts.length - 1; j++) { const l = Math.abs(pts[j + 1][0] - pts[j][0]) + Math.abs(pts[j + 1][1] - pts[j][1]); if (l > bl) { bl = l; best = j; } } const a = pts[best], b = pts[best + 1]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }

/* ---------- 描く ---------- */
let rq = 0, nodesOver = null;
function requestRender() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
function render() {
  renderFrames(); renderLinks(); renderNodes(); renderUI(); renderStk();
  placeCollab(); placeEditor();
  FUI.undoOff = !undoStack.length || !canWrite; FUI.redoOff = !redoStack.length || !canWrite; // 元に戻す・やり直す（Svelte の枠）
}
const curNode = (id) => (nodesOver && nodesOver.has(id) ? { ...nodesOver.get(id), id } : T(id));
const curFrame = (id) => (drag && drag.framesOver && drag.framesOver.has(id) ? { ...drag.framesOver.get(id), id } : F(id));
function renderFrames() {
  gF.textContent = "";
  const list = [...S.frames.keys()].map(curFrame).sort((a, b) => (isGroup(a) ? 1 : 0) - (isGroup(b) ? 1 : 0) || a.y - b.y);
  for (const f of list) {
    const th = themeOf(f.color || "gray"), on = SEL.has("f:" + f.id);
    const g = el("g", { class: "frm" + (on ? " sel" : ""), "data-fid": f.id, transform: `translate(${f.x},${f.y})` }, gF);
    if (isGroup(f)) {
      el("rect", { class: "body", width: f.w, height: f.h, rx: 16, fill: th.fill, "fill-opacity": 0.35 }, g);
      el("rect", { class: "outline", width: f.w, height: f.h, rx: 16, fill: "none", stroke: th.stroke, "stroke-opacity": 0.75, "stroke-width": 1.5, "stroke-dasharray": "7 5" }, g);
      el("rect", { class: "border", width: f.w, height: f.h, rx: 16 }, g);
      const label = f.label || "グループ", tw = FK.textWidth(label, 12.5, 700) + 22;
      const chip = el("g", { class: "head", transform: "translate(14,-13)" }, g);
      el("rect", { width: tw, height: 26, rx: 13, fill: th.soft, stroke: th.stroke, "stroke-opacity": 0.5 }, chip);
      const t = el("text", { x: 11, y: 17.5, "font-size": 12.5, "font-weight": 700, fill: th.ink }, chip); t.textContent = label;
    } else {
      const vert = f.dir === "v", HB = 44;
      el("rect", { class: "body", width: f.w, height: f.h, fill: th.fill, "fill-opacity": 0.42 }, g);
      el("rect", { class: "head", x: 0, y: 0, width: vert ? f.w : HB, height: vert ? HB : f.h, fill: th.soft }, g);
      el("rect", { class: "outline", width: f.w, height: f.h, fill: "none", stroke: th.stroke, "stroke-opacity": 0.45, "stroke-width": 1.2 }, g);
      el("path", { d: vert ? `M0,${HB}H${f.w}` : `M${HB},0V${f.h}`, stroke: th.stroke, "stroke-opacity": 0.35, "stroke-width": 1, "pointer-events": "none" }, g);
      el("rect", { class: "border", width: f.w, height: f.h }, g);
      const label = f.label || "レーン";
      if (vert) { const t = el("text", { x: f.w / 2, y: 28, "text-anchor": "middle", "font-size": 14, "font-weight": 700, fill: th.ink, "pointer-events": "none" }, g); t.textContent = label; }
      else { const t = el("text", { x: HB / 2, y: f.h / 2, "text-anchor": "middle", "dominant-baseline": "central", "writing-mode": "vertical-rl", "font-size": 14, "font-weight": 700, "letter-spacing": "0.08em", fill: th.ink, "pointer-events": "none" }, g); t.textContent = label; }
    }
  }
}
function renderLinks() {
  gE.textContent = ""; gL.textContent = "";
  const routes = computeRoutes(nodesOver);
  const ids = [...routes.keys()].sort((a, b) => (SEL.has("l:" + a) ? 1 : 0) - (SEL.has("l:" + b) ? 1 : 0));
  for (const id of ids) {
    const pts = routes.get(id), l = S.links.get(id); if (!pts || pts.length < 2 || !l) continue;
    const on = SEL.has("l:" + id), color = l.color && THEMES[l.color] ? THEMES[l.color].stroke : "#55554f";
    const g = el("g", { class: "link" + (on ? " sel" : ""), "data-eid": id }, gE);
    const head = l.arrow !== "none", tail = l.arrow === "both";
    let vp = pts; if (head) vp = shorten(vp, true, 8); if (tail) vp = shorten(vp, false, 8);
    el("path", { class: "vis", d: roundPath(vp), fill: "none", stroke: color, "stroke-width": l.bold ? 2.8 : 1.7, "stroke-dasharray": l.dash ? "6 5" : null, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
    if (head) arrowHead(g, pts[pts.length - 1], pts[pts.length - 2], on ? "#2563eb" : color, l.bold ? 13 : 11);
    if (tail) arrowHead(g, pts[0], pts[1], on ? "#2563eb" : color, l.bold ? 13 : 11);
    el("path", { class: "hit", d: roundPath(pts) }, g);
    if (l.label && !(editing && editing.kind === "l" && editing.id === id)) {
      const [mx, my] = midOf(pts), lines = String(l.label).split("\n"), tw = Math.max(...lines.map((s) => FK.textWidth(s, 12, 500))) + 14, th = lines.length * 17 + 6;
      const lg = el("g", { class: "lab" + (on ? " sel" : ""), "data-eid": id, transform: `translate(${mx - tw / 2},${my - th / 2})` }, gL);
      el("rect", { width: tw, height: th, rx: Math.min(10, th / 2), fill: "#fff", stroke: "#d8d8d1" }, lg); // 書き出した画像でも同じ見た目になるように、色は属性で持つ
      lines.forEach((s, i) => { const t = el("text", { x: tw / 2, y: 15.5 + i * 17, "text-anchor": "middle", "font-size": 12, fill: "#333" }, lg); t.textContent = s; });
    }
  }
}
function renderNodes() {
  gN.textContent = "";
  for (const id of nodeOrder()) { // 後ろから前へ（重なりの順番。flow.part2.js の nodeOrder）
    const n = curNode(id), th = n.shape === "sticky" ? stickyTheme(n.color, n.ink) : n.shape === "text" ? textTheme(n) : themeOf(n.color);
    const on = SEL.has("n:" + id);
    const g = el("g", { class: "node" + (on ? " sel" : "") + (editing && editing.kind === "n" && editing.id === id ? " editing" : "") + (drag && drag.target === id ? " target" : ""), "data-tid": id, transform: `translate(${n.x},${n.y})` }, gN);
    if (n.shape === "image") { drawImage(g, n, on); drawDeco(g, n, th, id); drawPorts(g, n); continue; } // 画像
    if (n.shape === "icon") { drawIconNode(g, n, id); drawDeco(g, n, th, id); drawPorts(g, n); continue; } // アイコン
    const body = el("g", { class: "body", filter: n.shape === "text" ? null : n.shape === "sticky" ? "url(#sh2)" : "url(#sh)" }, g);
    const isText = n.shape === "text";
    const tBg = isText && n.bg && STICKY_C[n.bg]; // テキストの背景（なければ透明）
    el("path", { class: "shape", d: shapePath(n.shape, n.w, n.h, n.dev), fill: isText ? (tBg ? tBg.fill : "transparent") : th.fill, stroke: isText ? (on && !tBg ? "#9db5ef" : "none") : n.shape === "sticky" ? "none" : th.stroke, "stroke-width": n.shape === "screen" || n.shape === "modal" ? 1.4 : 1.6, "stroke-dasharray": isText ? "4 3" : null, "stroke-linejoin": "round" }, body);
    shapeExtras(g, n.shape, n.w, n.h, th, n);
    drawLabel(g, n, th);
    drawDeco(g, n, th, id);
    drawPorts(g, n);
  }
}
// 矢印の口
function drawPorts(g, n) {
  if (canWrite) for (const s of SIDES) {
    const [px, py] = portOf({ x: 0, y: 0, w: n.w, h: n.h }, s);
    const pg = el("g", { class: "port", "data-port": s, transform: `translate(${px},${py})` }, g);
    el("circle", { class: "hit", r: 10 }, pg); el("circle", { class: "v", r: 4.6 }, pg);
  }
}
// 画像（n.img が画像の id。保存先は /api/b/<id>/img。アプリだけ）。比率を保ったまま枠の中に収める
let IMGS = null; // 画像の保存先（FLOW_USE("images")。使えないときは false）
function drawImage(g, n, on) {
  const body = el("g", { class: "body" }, g);
  const has = !!(IMGS && n.img); // 透明な所のある画像も選べるように、四角い当たりを置く（読み込めないときは灰色の箱）
  el("path", { class: "shape", d: `M0,0H${n.w}V${n.h}H0Z`, fill: has ? "transparent" : "#f3f4f6", stroke: has || on ? "none" : "#e2e4e9", "stroke-width": 1 }, body);
  if (has) el("image", { class: "pic", href: IMGS.url(n.img), "data-img": n.img, x: 0, y: 0, width: n.w, height: n.h, preserveAspectRatio: "xMidYMid meet" }, body);
  else { const t = el("text", { x: n.w / 2, y: n.h / 2, "text-anchor": "middle", "dominant-baseline": "central", "font-size": 12, fill: "#8a8f99", "pointer-events": "none" }, body); t.textContent = IMGS === false ? "画像（この画面では表示できません）" : "画像を読み込み中…"; }
}
// アイコン（アイコンの窓 src/kit/icons.ts から置いたもの）。n.svg は安全な形だけ残した SVG の中身。描くときにもう一度確かめる
const ICON_INK = { dark: "#1a1a1a", gray: "#6b7080", blue: "#1f4fd1", teal: "#1f9a9c", green: "#16794a", yellow: "#d09a12", orange: "#e2762a", red: "#c8102e", purple: "#7d58e6", white: "#ffffff" };
const ICON_INKS = [["dark", "黒"], ["gray", "灰"], ["blue", "青"], ["teal", "青緑"], ["green", "緑"], ["yellow", "黄"], ["orange", "橙"], ["red", "赤"], ["purple", "紫"], ["white", "白"]];
function drawIconNode(g, n, id) {
  const body = el("g", { class: "body" }, g);
  el("path", { class: "shape", d: `M0,0H${n.w}V${n.h}H0Z`, fill: "transparent", stroke: "none" }, body); // 当たり（透明な所も選べるように）
  const pic = window.IconKit && typeof n.svg === "string" ? window.IconKit.build(n.svg, n.vb, "ic" + id + "-") : null;
  if (!pic) { el("rect", { width: n.w, height: n.h, rx: 8, fill: "#f3f4f6", stroke: "#e2e4e9" }, body); const t = el("text", { x: n.w / 2, y: n.h / 2, "text-anchor": "middle", "dominant-baseline": "central", "font-size": 11, fill: "#8a8f99", "pointer-events": "none" }, body); t.textContent = "アイコン"; return; }
  pic.setAttribute("width", n.w); pic.setAttribute("height", n.h); pic.setAttribute("preserveAspectRatio", "xMidYMid meet"); pic.setAttribute("pointer-events", "none");
  if (n.mono !== false) pic.setAttribute("color", ICON_INK[n.ink] || ICON_INK.dark); // 1色のアイコンは currentColor を色にする
  body.appendChild(pic);
}
// 付箋ボードの付箋は、下に「書いた人」と票を出すので、文字の場所を少し上に
const boxOf = (n, hasIcon) => { const ib = FK.innerBox(n.shape, n.w, n.h, hasIcon); return n.shape === "sticky" && (isBoard() || n.by) ? { ...ib, h: Math.max(14, ib.h - 14) } : ib; };
// 図形の中の文字とアイコン
function drawLabel(g, n, th) {
  const fs = n.fs || 13.5, wt = n.bold || n.shape === "terminal" ? 700 : 500, hasIcon = !!(n.icon && ICONS[n.icon]);
  const top = hasIcon && (n.shape === "decision" || n.shape === "circle");
  const ib = boxOf(n, hasIcon && !top);
  if (hasIcon) {
    const ib0 = FK.innerBox(n.shape, n.w, n.h, false);
    const cx = top ? n.w / 2 : ib0.x + 13, cy = top ? ib.y + 10 : ib0.y + ib0.h / 2;
    const ig = el("g", { transform: `translate(${cx},${cy})`, "pointer-events": "none" }, g);
    el("circle", { r: 13.5, fill: th.soft }, ig);
    const inner = el("g", { transform: "translate(-9,-9) scale(.75)", fill: "none", stroke: th.ink, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, ig);
    inner.innerHTML = ICONS[n.icon][1];
  }
  const text = String(n.text || "");
  if (!text) return;
  const box = top ? { x: ib.x, y: ib.y + 26, w: ib.w, h: Math.max(14, ib.h - 26) } : ib;
  const lines = FK.wrap(text, box.w, fs, wt), lh = fs * FK.LINE_H;
  const maxLines = Math.max(1, Math.floor((box.h + 2) / lh));
  const shown = lines.length > maxLines ? lines.slice(0, maxLines).map((s, i) => (i === maxLines - 1 ? s.replace(/.$/, "…") : s)) : lines;
  // 縦の位置（n.valign：top・bottom。決めていなければ中央）
  const va = n.valign === "top" || n.valign === "bottom" ? n.valign : "middle", y0 = va === "top" ? box.y + lh / 2 : va === "bottom" ? box.y + box.h - shown.length * lh + lh / 2 : box.y + (box.h - shown.length * lh) / 2 + lh / 2;
  // 文字の位置（n.align：left・center・right。決めていなければ中央）
  const al = n.align === "left" || n.align === "right" ? n.align : "center", tx = al === "left" ? box.x : al === "right" ? box.x + box.w : box.x + box.w / 2;
  const t = el("text", { class: "txt", x: tx, "text-anchor": al === "left" ? "start" : al === "right" ? "end" : "middle", "font-size": fs, "font-weight": wt, fill: th.ink }, g);
  shown.forEach((s, i) => { const ts = el("tspan", { x: tx, y: y0 + i * lh, "dominant-baseline": "central" }, t); ts.textContent = s || " "; });
}
// 図形の飾り：画面ID・リンクの印・（付箋ボード）書いた人と票
const votesOf = (nid) => { const out = []; for (const v of S.votes.values()) if (v.n === nid && !out.includes(v.by)) out.push(v.by); return out; };
const canVote = () => canWrite && !!(typeof me !== "undefined" && me && me.id);
function drawDeco(g, n, th, id) {
  if ((n.shape === "screen" || n.shape === "modal") && n.code) {
    // 画面ID：スマホ・タブレットは帯のまん中、パソコンは右、モーダルは左（右は ×）
    const md = n.shape === "modal", mid = !md && (n.dev === "sp" || n.dev === "tb"), sp = n.dev === "sp";
    const t = el("text", { x: md ? 10 : mid ? n.w / 2 : n.w - (n.url ? 18 : 9), y: sp ? 15 : 13.5 - (md || mid ? 0 : 1), "text-anchor": md ? "start" : mid ? "middle" : "end", "font-size": 10.5, "font-weight": 700, "letter-spacing": "0.02em", fill: th.ink, "pointer-events": "none" }, g);
    t.textContent = n.code;
  }
  if (n.url) {
    const b = el("g", { class: "url-badge", "data-url": id, transform: `translate(${n.w - 2},2)` }, g);
    el("title", {}, b).textContent = "リンクを開く：" + n.url;
    el("circle", { r: 10.5, fill: "#fff", stroke: "#2563eb", "stroke-width": 1.4 }, b);
    const ic = el("g", { transform: "translate(-6.75,-6.75) scale(.5625)", fill: "none", stroke: "#2563eb", "stroke-width": 2.4, "stroke-linecap": "round", "stroke-linejoin": "round" }, b);
    ic.innerHTML = ICONS.link[1];
  }
  const refs = LINKS ? LINKS.clean(n.refs) : [];
  if (refs.length) {
    // ほかの図へのリンク（左上の角）。1つなら押すとそこへ、いくつもあれば選んで右の欄から
    const b = el("g", { class: "ref-badge", "data-refgo": id, transform: "translate(2,2)" }, g);
    el("title", {}, b).textContent = refs.length === 1 ? "ほかの図へ：" + (refs[0].bn || "図") + (refs[0].n ? " › " + refs[0].n : "") : `ほかの図へのリンク ${refs.length} 件（押すと右の欄に一覧）`;
    el("circle", { r: 10.5, fill: "#fff", stroke: "#7d58e6", "stroke-width": 1.4 }, b);
    el("path", { d: "M-1.5,-4.5H-4.5V4.5H4.5V1.5M0.5,-5H5V-0.5M5,-5L-0.5,0.5", fill: "none", stroke: "#7d58e6", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" }, b);
    if (refs.length > 1) { el("circle", { cx: 8, cy: -8, r: 6.5, fill: "#7d58e6" }, b); const t = el("text", { x: 8, y: -5, "text-anchor": "middle", "font-size": 9, "font-weight": 700, fill: "#fff" }, b); t.textContent = refs.length; }
  }
  if (n.shape !== "sticky") return;
  let x = 10; // 付箋：左下に書いた人の顔（どの種類の図でも）、付箋ボードならその右に票
  if (n.by) {
    const fg = el("g", { class: "by-face", transform: `translate(${x},${n.h - 27})` }, g);
    el("title", {}, fg).textContent = "書いた人：" + nameOf(n.by);
    el("circle", { cx: 9, cy: 9, r: 10, fill: "#fff", stroke: colorOf(n.by), "stroke-width": 1.4 }, fg);
    el("image", { href: faceOf(n.by), x: 0, y: 0, width: 18, height: 18, "clip-path": "url(#face)", preserveAspectRatio: "xMidYMid slice" }, fg);
    x += 25;
  }
  if (!isBoard()) return;
  const vs = votesOf(id), mine = !!(canVote() && vs.includes(me.id));
  if (!vs.length && !canVote()) return;
  const label = vs.length ? String(vs.length) : "+1", w = 23 + label.length * 7;
  const vg = el("g", { class: "vote" + (vs.length ? "" : " zero") + (mine ? " mine" : ""), "data-vote": id, transform: `translate(${x},${n.h - 26})` }, g);
  el("title", {}, vg).textContent = (vs.length ? `${vs.length} 票：${vs.map(nameOf).join("、")}` : "まだ票がありません") + (canVote() ? (mine ? "（押すと取り消す）" : "（押すと投票）") : "");
  el("rect", { width: w, height: 18, rx: 9, fill: mine ? "#2563eb" : "#ffffff", "fill-opacity": mine ? 1 : 0.9, stroke: mine ? "#2563eb" : "#c9c9c2" }, vg);
  el("circle", { cx: 9.5, cy: 9, r: 3.6, fill: mine ? "#ffffff" : "#2563eb" }, vg);
  const t = el("text", { x: 16, y: 13, "font-size": 11, "font-weight": 700, fill: mine ? "#ffffff" : "#1f3f8a" }, vg); t.textContent = label;
}
function renderUI() {
  gU.textContent = "";
  if (drag && drag.kind === "box") { const [x0, y0] = drag.start, [x1, y1] = drag.now; el("rect", { class: "ui-box", x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) }, gU); }
  if (drag && drag.kind === "link" && drag.ghost) el("path", { class: "ui-ghost", d: `M${drag.ghost[0][0]},${drag.ghost[0][1]}L${drag.ghost[1][0]},${drag.ghost[1][1]}` }, gU);
  if (drag && drag.guides) for (const gd of drag.guides) el("path", { class: "ui-guide", d: gd }, gU);
  if (!canWrite || editing) return;
  // 選んだ図形：枠と、大きさを変える角、次の図形を足す ＋
  const nIds = selIds("n"), one = selOne();
  for (const id of nIds) { const n = curNode(id); if (n) el("rect", { class: "ui-selbox", x: n.x - 4, y: n.y - 4, width: n.w + 8, height: n.h + 8, rx: 6 }, gU); }
  if (one && one[0] === "n" && !(drag && drag.kind === "move")) {
    const n = curNode(one.slice(2)); if (!n) return;
    for (const [cx, cy, c, cl] of [[n.x - 4, n.y - 4, "nw", "nwse"], [n.x + n.w + 4, n.y - 4, "ne", "nesw"], [n.x - 4, n.y + n.h + 4, "sw", "nesw"], [n.x + n.w + 4, n.y + n.h + 4, "se", "nwse"]])
      el("rect", { class: "ui-handle " + cl, x: cx - 4.5, y: cy - 4.5, width: 9, height: 9, rx: 2, "data-resize": c, "data-rid": n.id }, gU);
    // ＋ は、まだ矢印がついていない辺にだけ出す（文言や矢印と重ならないように）。付箋ボードの付箋は、右と下に「となりに付箋」
    const used = new Set(); for (const pl of planLinks(nodesOver)) { if (pl.l.a.t === n.id) used.add(pl.sa); if (pl.l.b.t === n.id) used.add(pl.sb); }
    const beside = stickyFirst() && n.shape === "sticky";
    if (n.shape !== "text" && (n.shape !== "sticky" || beside)) for (const s of beside ? ["R", "B"] : SIDES.filter((x) => !used.has(x))) {
      const [px, py] = portOf(n, s), d = DIRV[s], g = el("g", { class: "ui-plus", "data-plus": s, transform: `translate(${px + d[0] * 30},${py + d[1] * 30})` }, gU);
      el("title", {}, g).textContent = beside ? "となりに付箋を足す" : "次の図形を足す";
      el("circle", { r: 9 }, g); el("path", { d: "M-4,0H4M0,-4V4" }, g);
    }
  }
  if (one && one[0] === "f") {
    const f = curFrame(one.slice(2)); if (f) el("rect", { class: "ui-handle nwse", x: f.x + f.w - 5, y: f.y + f.h - 5, width: 10, height: 10, rx: 2, "data-fresize": f.id }, gU);
  }
  if (one && one[0] === "l") {
    const pts = lastRoutes.get(one.slice(2));
    if (pts && pts.length > 1) for (const [p, end] of [[pts[0], "a"], [pts[pts.length - 1], "b"]]) el("circle", { class: "ui-endpt", cx: p[0], cy: p[1], r: 6, "data-endpt": end, "data-lid": one.slice(2) }, gU);
  }
}

/*@@PART2@@*/
})();

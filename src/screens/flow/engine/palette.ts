// 左のパレット（並べるのは Palette.svelte。ここは中身と、押す・ドラッグで置く動き）
import { FUI } from "../ui.svelte";
import { $, NS, ROOT, SHAPES, ST, el, gU, isScreen, kind, stage, svg, themeOf } from "./core";
import { STICKY_NAME, shapeExtras, shapePath, stickyTheme } from "./shapes";
import { requestRender } from "./render";
import { toWorld, viewCenter } from "./view";
import { addFrame, addShapeAt, makeNode } from "./add";
import { openIconPicker } from "./paste";

// ---------- パレット ----------
// パレット・右の欄の小さな形：本物と同じ形を、小さく縮めて描く（dev が sp ならスマホの画面）
export function miniShape(shape?, color?, dev?) {
  if (shape === "icons") return ICONS_PAL; // アイコンを探す
  if (shape === "text") return `<svg viewBox="0 0 34 26" aria-hidden="true"><text x="17" y="17.5" text-anchor="middle" font-size="13" font-weight="700" fill="#3b3b37">Aa</text></svg>`;
  const sh = SHAPES[shape], th = shape === "sticky" ? { ...stickyTheme(color), stroke: "#d7b93a" } : themeOf(color || sh.color);
  const sp = shape === "screen" && dev === "sp", tb = shape === "screen" && dev === "tb";
  const MINI = { person: [86, 104], cloud: [150, 96], modal: [140, 100], mail: [150, 86] };
  const w = sp ? 66 : tb ? 92 : MINI[shape] ? MINI[shape][0] : shape === "circle" ? 64 : 150, h = sp ? 110 : tb ? 118 : MINI[shape] ? MINI[shape][1] : shape === "circle" ? 64 : shape === "decision" ? 96 : shape === "screen" || shape === "sticky" ? 104 : shape === "database" ? 92 : 70;
  const g = document.createElementNS(NS, "g");
  el("path", { d: shapePath(shape, w, h, sp ? "sp" : tb ? "tb" : null), fill: th.fill, stroke: shape === "sticky" ? "none" : th.stroke, "stroke-width": 1.5, "stroke-linejoin": "round" }, g);
  shapeExtras(g, shape, w, h, th, sp ? { dev: "sp" } : tb ? { dev: "tb" } : null);
  g.querySelectorAll<HTMLElement>("path, circle").forEach((n) => n.setAttribute("vector-effect", "non-scaling-stroke"));
  if (shape === "screen") g.querySelectorAll<HTMLElement>("circle").forEach((c) => c.setAttribute("r", 4 as any));
  return `<svg viewBox="-3 -3 ${w + 6} ${h + 6}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${g.innerHTML}</svg>`;
}
export const LANE_ICON = { lane: `<svg viewBox="0 0 34 26" aria-hidden="true"><rect x="1" y="2" width="32" height="22" rx="2" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><rect x="1" y="2" width="7" height="22" fill="#d3e2ff"/><path d="M1 13h32" stroke="#4a78e0" stroke-width="1.2"/><rect x="1" y="13" width="7" height="11" fill="#c8ecd9"/></svg>`,
  vlane: `<svg viewBox="0 0 34 26" aria-hidden="true"><rect x="2" y="1" width="30" height="24" rx="2" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><rect x="2" y="1" width="30" height="6" fill="#d3e2ff"/><path d="M17 1v24" stroke="#4a78e0" stroke-width="1.2"/></svg>`,
  group: `<svg viewBox="0 0 34 26" aria-hidden="true"><rect x="2" y="4" width="30" height="20" rx="5" fill="#f1f1ee" stroke="#7b7b74" stroke-width="1.2" stroke-dasharray="3 2"/><rect x="5" y="1.5" width="13" height="5" rx="2.5" fill="#e0e0da"/></svg>` };
// 図の種類ごとのパレット。"形:色"（付箋の色）・"screen:sp"（スマホの画面）・"screen:tb"（タブレット）のようにも書ける。"icons" はアイコンの窓
export const PALETTES = {
  flow: [["基本", ["terminal", "process", "decision", "data", "document", "database", "subprocess", "screen", "delay", "prepare", "circle", "person"]], ["付箋・メモ", ["sticky:yellow", "sticky:red", "sticky:blue", "text"]], ["区切り・アイコン", ["lane", "vlane", "group", "icons"]]],
  board: [["付箋", ["sticky:yellow", "sticky:orange", "sticky:red", "sticky:purple", "sticky:blue", "sticky:green"]], ["こい色・蛍光", ["sticky:crimson", "sticky:navy", "sticky:ink", "sticky:nyellow", "sticky:ngreen", "sticky:npink"]], ["メモ・アイコン", ["text", "circle", "icons"]], ["区切り", ["vlane", "lane", "group"]]],
  free: [["付箋", ["sticky:yellow", "sticky:red", "sticky:blue", "sticky:nyellow"]], ["図形", ["process", "decision", "terminal", "circle", "database", "document", "person", "cloud"]], ["画面", ["screen", "screen:sp", "screen:tb", "modal"]], ["メモ・区切り", ["text", "icons", "group", "vlane", "lane"]]],
  screen: [["画面", ["screen", "screen:sp", "screen:tb", "modal"]], ["外とのやりとり", ["person", "cloud", "mail", "document", "database"]], ["動き", ["terminal", "process", "decision", "circle"]], ["付箋・メモ", ["sticky:yellow", "sticky:red", "text", "icons"]], ["区切り", ["group", "vlane", "lane"]]],
};
export const ICONS_PAL = `<svg viewBox="0 0 34 26" aria-hidden="true"><rect x="3" y="1.5" width="12" height="10" rx="2.6" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><circle cx="25" cy="6.5" r="5" fill="#fff5d6" stroke="#d09a12" stroke-width="1.2"/><path d="M9 15.5l5.5 9.5h-11z" fill="#e6f6ee" stroke="#2e9a68" stroke-width="1.2" stroke-linejoin="round"/><path d="M25 15l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fde9ec" stroke="#d64560" stroke-width="1.1" stroke-linejoin="round"/></svg>`;
export const FRAME_LABEL = { lane: "レーン（横）", vlane: "レーン（縦）", group: "グループ（点線の囲み）" };
export function palInfo(key?) {
  const [k, v] = String(key).split(":");
  if (k === "icons") return { icons: true, label: "アイコンを探す" };
  if (!SHAPES[k]) return { frame: k, label: FRAME_LABEL[k] || k };
  const extra = k === "screen" ? (v ? { dev: v } : {}) : v ? { color: v } : {};
  const label = k === "sticky" && v ? `付箋（${STICKY_NAME[v] || v}）` : k === "screen" && (v === "sp" || v === "tb" || isScreen()) ? (v === "sp" ? "画面（スマホ）" : v === "tb" ? "画面（タブレット）" : "画面（パソコン）") : SHAPES[k].label;
  return { shape: k, extra, label };
}
export function renderPalette() { // 並べるのは Svelte（Palette.svelte）。ここは中身（形の小さな絵・名前・ヒントの下の段）を作る（ui.svelte.ts の FUI）
  FUI.palette = (PALETTES[kind()] || PALETTES.flow).map(([h, keys]) => ({ h, items: keys.filter((key) => key !== "icons" || (window.IconKit && window.IconKit.available())).map((key) => { /* アイコンの窓はアプリだけ */ const pi = palInfo(key); return { key, label: pi.label, svg: pi.icons ? ICONS_PAL : pi.shape ? miniShape(pi.shape, pi.extra.color, pi.extra.dev) : LANE_ICON[pi.frame], kbd: pi.icons ? "押すと探す窓が開きます" : pi.shape ? "クリック・ドラッグで置く" : "" }; }) }));
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  renderPalette();
  // 上に乗ったときのヒント（#tip）は Svelte（Palette.svelte）。押す・ドラッグで置くのはここ
  $("palette").addEventListener("pointerdown", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-pal]"); if (!b || !ST.canWrite) return;
    ev.preventDefault();
    ST.drag = { kind: "place", what: b.dataset.pal, sx: ev.clientX, sy: ev.clientY, moved: false };
    try { b.setPointerCapture(ev.pointerId); } catch (_) {}
  });
  $("palette").addEventListener("pointermove", (ev) => {
    if (!ST.drag || ST.drag.kind !== "place") return;
    if (!ST.drag.moved && Math.hypot(ev.clientX - ST.drag.sx, ev.clientY - ST.drag.sy) < 5) return;
    const pi = palInfo(ST.drag.what); if (pi.icons) return; // アイコンはドラッグしない（押すと窓）
    ST.drag.moved = true; FUI.tip.show = false; stage.classList.add("placing");
    const [wx, wy] = toWorld(ev);
    gU.textContent = "";
    if (pi.shape) { const nd = makeNode(pi.shape, wx, wy, pi.extra), th = pi.shape === "sticky" ? stickyTheme(nd.color) : themeOf(nd.color); const g = el("g", { transform: `translate(${nd.x},${nd.y})`, opacity: 0.55, "pointer-events": "none" }, gU); el("path", { d: shapePath(pi.shape, nd.w, nd.h, nd.dev), fill: th.fill, stroke: th.stroke, "stroke-width": 1.6, "stroke-dasharray": "5 4" }, g); }
  });
  $("palette").addEventListener("pointerup", (ev) => {
    if (!ST.drag || ST.drag.kind !== "place") return;
    const d = ST.drag; ST.drag = null; stage.classList.remove("placing");
    const r = svg.getBoundingClientRect(), over = ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom && !$("palette").contains(ROOT.elementFromPoint(ev.clientX, ev.clientY));
    const pi = palInfo(d.what);
    if (pi.icons) { FUI.tip.show = false; openIconPicker(); return; }
    if (pi.shape) { if (d.moved && over) { const [wx, wy] = toWorld(ev); addShapeAt(pi.shape, wx, wy, true, pi.extra); } else if (!d.moved) { const [cx, cy] = viewCenter(); addShapeAt(pi.shape, cx, cy, true, pi.extra); } else requestRender(); }
    else if (!d.moved || over) addFrame(pi.frame);
    else requestRender();
  });
}

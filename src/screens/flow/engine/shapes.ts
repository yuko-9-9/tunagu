// 図形の形（線の道・飾り）と、矢印の口（図形の上下左右のまん中）
import { UI, el, themeOf } from "./core";

// ---------- 形を描く ----------
// 図形の外形（0,0 から w,h の中）。戻り値は SVG の path の d
export function shapePath(shape?, w?, h?, v?) {
  const r = Math.min(10, w / 4, h / 4);
  const rr = (x?, y?, ww?, hh?, rad?) => `M${x + rad},${y}H${x + ww - rad}A${rad},${rad} 0 0 1 ${x + ww},${y + rad}V${y + hh - rad}A${rad},${rad} 0 0 1 ${x + ww - rad},${y + hh}H${x + rad}A${rad},${rad} 0 0 1 ${x},${y + hh - rad}V${y + rad}A${rad},${rad} 0 0 1 ${x + rad},${y}Z`;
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
      const f = (x?, y?) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`;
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
export function shapeExtras(g?, shape?, w?, h?, th?, n?) {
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
export const STICKY_C = UI.STICKY, STICKY = STICKY_C.yellow; // 付箋の色（こい色・蛍光も。ER図の付箋と同じ）
export const STICKY_NAME = Object.fromEntries(Object.entries(STICKY_C).map(([k, v]) => [k, v.name]));
// 付箋の色：塗りは付箋の色、線などは同じ名前の色
// テキスト：背景（n.bg。付箋の色の名前。なければ透明）と文字の色（n.ink。なければ背景に合う色）
export const textTheme = (n?) => ({ ...themeOf("white"), ink: UI.inkOf(n.bg && STICKY_C[n.bg] ? n.bg : "none", n.ink) });
export const stickyTheme = (c?, ink?) => ({ ...themeOf(c || "yellow"), fill: (STICKY_C[c] || STICKY).fill, ink: UI.inkOf(c, ink) }); // ink：付箋の文字の色（なければ付箋の色に合わせる）
// ---------- 矢印の口（図形の上下左右のまん中） ----------
export function portOf(n?, side?, off = 0) {
  const { x, y, w, h } = n;
  const lim = (len?) => Math.max(-len * 0.32, Math.min(len * 0.32, off));
  if (side === "T") return [x + w / 2 + lim(w), y];
  if (side === "B") return [x + w / 2 + lim(w), y + h];
  if (side === "L") return [x, y + h / 2 + lim(h)];
  return [x + w, y + h / 2 + lim(h)];
}
export const DIRV = { T: [0, -1], R: [1, 0], B: [0, 1], L: [-1, 0] };
export const DIRI = { R: 0, L: 1, B: 2, T: 3 }; // 道を探すときの向きの番号（右・左・下・上）
export const OPP = { T: "B", B: "T", L: "R", R: "L" };
// 2つの図形の位置から、自動でつなぐ辺を決める
export function autoSides(A?, B?) {
  const ax = A.x + A.w / 2, ay = A.y + A.h / 2, bx = B.x + B.w / 2, by = B.y + B.h / 2, dx = bx - ax, dy = by - ay;
  const gapY = dy > 0 ? B.y - (A.y + A.h) : A.y - (B.y + B.h), gapX = dx > 0 ? B.x - (A.x + A.w) : A.x - (B.x + B.w);
  if (gapY >= 18 && (gapY >= gapX || gapX < 18)) return dy > 0 ? ["B", "T"] : ["T", "B"];
  if (gapX >= 18) return dx > 0 ? ["R", "L"] : ["L", "R"];
  return Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? ["B", "T"] : ["T", "B"]) : dx > 0 ? ["R", "L"] : ["L", "R"];
}

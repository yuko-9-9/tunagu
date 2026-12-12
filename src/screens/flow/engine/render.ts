// 描く：レーン・矢印・図形・付箋の飾り（票など）。描き直しは requestRender でまとめる
import { FUI } from "../ui.svelte";
import { F, FK, ICONS, LINKS, QHIT, S, SEL, SIDES, ST, T, THEMES, el, gE, gF, gL, gN, gU, isBoard, isGroup, redoStack, selIds, selOne, stickyFirst, themeOf, undoStack } from "./core";
import { DIRV, STICKY_C, portOf, shapeExtras, shapePath, stickyTheme, textTheme } from "./shapes";
import { arrowHead, computeRoutes, midOf, planLinks, pointAlong, ptsToLines, roundPath, shorten } from "./route";
import { placeEditor } from "./textedit";
import { renderStk } from "./stk";
import { colorOf, faceOf, me, nameOf, placeCollab } from "./collab";
import { nodeOrder } from "./order";

// ---------- 描く ----------
export let rq = 0;
export function requestRender() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
export function render() {
  renderFrames(); renderLinks(); renderNodes(); renderUI(); renderStk();
  placeCollab(); placeEditor();
  FUI.undoOff = !undoStack.length || !ST.canWrite; FUI.redoOff = !redoStack.length || !ST.canWrite; // 元に戻す・やり直す（Svelte の枠）
}
export const curNode = (id?) => (ST.nodesOver && ST.nodesOver.has(id) ? { ...ST.nodesOver.get(id), id } : T(id));
export const curFrame = (id?) => (ST.drag && ST.drag.framesOver && ST.drag.framesOver.has(id) ? { ...ST.drag.framesOver.get(id), id } : F(id));
export function renderFrames() {
  gF.textContent = "";
  const list = [...S.frames.keys()].map(curFrame).sort((a, b) => (isGroup(a) ? 1 : 0) - (isGroup(b) ? 1 : 0) || a.y - b.y);
  for (const f of list) {
    const th = themeOf(f.color || "gray"), on = SEL.has("f:" + f.id);
    const g = el("g", { class: "frm" + (on ? " sel" : "") + (QHIT.has(f.id) ? " qhit" : ""), "data-fid": f.id, transform: `translate(${f.x},${f.y})` }, gF);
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
export function renderLinks() {
  gE.textContent = ""; gL.textContent = "";
  const routes = computeRoutes(ST.nodesOver);
  const ids = [...routes.keys()].sort((a, b) => (SEL.has("l:" + a) ? 1 : 0) - (SEL.has("l:" + b) ? 1 : 0));
  const labels = placeLabels(routes);
  for (const id of ids) {
    const pts = routes.get(id), l = S.links.get(id); if (!pts || pts.length < 2 || !l) continue;
    const on = SEL.has("l:" + id), color = l.color && THEMES[l.color] ? THEMES[l.color].stroke : "#55554f";
    const g = el("g", { class: "link" + (on ? " sel" : "") + (QHIT.has(id) ? " qhit" : ""), "data-eid": id }, gE);
    const head = l.arrow !== "none", tail = l.arrow === "both";
    let vp = pts; if (head) vp = shorten(vp, true, 8); if (tail) vp = shorten(vp, false, 8);
    el("path", { class: "vis", d: roundPath(vp), fill: "none", stroke: color, "stroke-width": l.bold ? 2.8 : 1.7, "stroke-dasharray": l.dash ? "6 5" : null, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
    if (head) arrowHead(g, pts[pts.length - 1], pts[pts.length - 2], on ? "#2563eb" : color, l.bold ? 13 : 11);
    if (tail) arrowHead(g, pts[0], pts[1], on ? "#2563eb" : color, l.bold ? 13 : 11);
    el("path", { class: "hit", d: roundPath(pts) }, g);
    const lp = labels.get(id);
    if (lp && !(ST.editing && ST.editing.kind === "l" && ST.editing.id === id)) {
      const { x: mx, y: my, tw, th, lines } = lp;
      const lg = el("g", { class: "lab" + (on ? " sel" : "") + (QHIT.has(id) ? " qhit" : "") + (ST.canWrite ? " can-move" : ""), "data-eid": id, "data-lab": id, transform: `translate(${mx - tw / 2},${my - th / 2})` }, gL);
      el("rect", { width: tw, height: th, rx: Math.min(10, th / 2), fill: "#fff", stroke: "#d8d8d1" }, lg); // 書き出した画像でも同じ見た目になるように、色は属性で持つ
      lines.forEach((s, i) => { const t = el("text", { x: tw / 2, y: 15.5 + i * 17, "text-anchor": "middle", "font-size": 12, fill: "#333" }, lg); t.textContent = s; });
    }
  }
}
// 矢印の文言の位置：ドラッグで決めた所（l.lt：線の長さの割合）があればそこ。なければ、ほかの文言・図形と重ならない所を、
//   いちばん長い区間のまん中 → ほかの区間のまん中 → 線のあちこち、の順に探す
export function placeLabels(routes?) {
  const out = new Map(), boxes = [];
  const hit = (b?) => boxes.some((o) => b.x - b.tw / 2 < o.x + o.tw / 2 + 4 && b.x + b.tw / 2 + 4 > o.x - o.tw / 2 && b.y - b.th / 2 < o.y + o.th / 2 + 3 && b.y + b.th / 2 + 3 > o.y - o.th / 2);
  const onNode = (b?) => [...S.nodes.keys()].some((nid) => { const n = curNode(nid); return n && b.x + b.tw / 2 > n.x && b.x - b.tw / 2 < n.x + n.w && b.y + b.th / 2 > n.y && b.y - b.th / 2 < n.y + n.h; });
  const todo = [];
  for (const [id, l] of S.links) {
    const pts = routes.get(id); if (!pts || pts.length < 2 || !l.label) continue;
    const lines = String(l.label).split("\n"), tw = Math.max(...lines.map((s) => FK.textWidth(s, 12, 500))) + 14, th = lines.length * 17 + 6;
    const lt = ST.labOver && ST.labOver.id === id ? ST.labOver.lt : l.lt;
    const base = { tw, th, lines };
    if (typeof lt === "number" && isFinite(lt)) { const [x, y] = pointAlong(pts, lt); const b = { ...base, x, y }; out.set(id, b); boxes.push(b); }
    else todo.push([id, pts, base]);
  }
  for (const [id, pts, base] of todo) {
    const segs = [];
    for (let j = 0; j < pts.length - 1; j++) segs.push([Math.abs(pts[j + 1][0] - pts[j][0]) + Math.abs(pts[j + 1][1] - pts[j][1]), j]);
    segs.sort((u, v) => v[0] - u[0]);
    const cands = segs.filter(([len]) => len > 8).map(([, j]) => [(pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2]);
    for (const f of [0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85]) cands.push(pointAlong(pts, f));
    if (!cands.length) cands.push(midOf(pts));
    const bs = cands.map(([x, y]) => ({ ...base, x, y }));
    const b = bs.find((x) => !hit(x) && !onNode(x)) || bs.find((x) => !hit(x)) || bs[0];
    out.set(id, b); boxes.push(b);
  }
  ST.labelPos = new Map([...out].map(([id, b]) => [id, [b.x, b.y]]));
  ST.labelBox = [...out.values()].map((b) => [b.x - b.tw / 2, b.y - b.th / 2, b.x + b.tw / 2, b.y + b.th / 2]); // 区間の持ち手を、文言と重ならない所に置くため
  return out;
}
export function renderNodes() {
  gN.textContent = "";
  for (const id of nodeOrder()) { // 後ろから前へ（重なりの順番。order.ts の nodeOrder）
    const n = curNode(id), th = n.shape === "sticky" ? stickyTheme(n.color, n.ink) : n.shape === "text" ? textTheme(n) : themeOf(n.color);
    const on = SEL.has("n:" + id);
    const g = el("g", { class: "node" + (on ? " sel" : "") + (ST.editing && ST.editing.kind === "n" && ST.editing.id === id ? " editing" : "") + (ST.drag && ST.drag.target === id ? " target" : ""), "data-tid": id, transform: `translate(${n.x},${n.y})` }, gN);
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
export function drawPorts(g?, n?) {
  if (ST.canWrite) for (const s of SIDES) {
    const [px, py] = portOf({ x: 0, y: 0, w: n.w, h: n.h }, s);
    const pg = el("g", { class: "port", "data-port": s, transform: `translate(${px},${py})` }, g);
    el("circle", { class: "hit", r: 10 }, pg); el("circle", { class: "v", r: 4.6 }, pg);
  }
}
// 画像（n.img が画像の id。保存先は /api/b/<id>/img。アプリだけ）。比率を保ったまま枠の中に収める
export function drawImage(g?, n?, on?) {
  const body = el("g", { class: "body" }, g);
  const has = !!(ST.IMGS && n.img); // 透明な所のある画像も選べるように、四角い当たりを置く（読み込めないときは灰色の箱）
  el("path", { class: "shape", d: `M0,0H${n.w}V${n.h}H0Z`, fill: has ? "transparent" : "#f3f4f6", stroke: has || on ? "none" : "#e2e4e9", "stroke-width": 1 }, body);
  if (has) el("image", { class: "pic", href: ST.IMGS.url(n.img), "data-img": n.img, x: 0, y: 0, width: n.w, height: n.h, preserveAspectRatio: "xMidYMid meet" }, body);
  else { const t = el("text", { x: n.w / 2, y: n.h / 2, "text-anchor": "middle", "dominant-baseline": "central", "font-size": 12, fill: "#8a8f99", "pointer-events": "none" }, body); t.textContent = ST.IMGS === false ? "画像（この画面では表示できません）" : "画像を読み込み中…"; }
}
// アイコン（アイコンの窓 src/kit/icons.ts から置いたもの）。n.svg は安全な形だけ残した SVG の中身。描くときにもう一度確かめる
export const ICON_INK = { dark: "#1a1a1a", gray: "#6b7080", blue: "#1f4fd1", teal: "#1f9a9c", green: "#16794a", yellow: "#d09a12", orange: "#e2762a", red: "#c8102e", purple: "#7d58e6", white: "#ffffff" };
export const ICON_INKS = [["dark", "黒"], ["gray", "灰"], ["blue", "青"], ["teal", "青緑"], ["green", "緑"], ["yellow", "黄"], ["orange", "橙"], ["red", "赤"], ["purple", "紫"], ["white", "白"]];
export function drawIconNode(g?, n?, id?) {
  const body = el("g", { class: "body" }, g);
  el("path", { class: "shape", d: `M0,0H${n.w}V${n.h}H0Z`, fill: "transparent", stroke: "none" }, body); // 当たり（透明な所も選べるように）
  const pic = window.IconKit && typeof n.svg === "string" ? window.IconKit.build(n.svg, n.vb, "ic" + id + "-") : null;
  if (!pic) { el("rect", { width: n.w, height: n.h, rx: 8, fill: "#f3f4f6", stroke: "#e2e4e9" }, body); const t = el("text", { x: n.w / 2, y: n.h / 2, "text-anchor": "middle", "dominant-baseline": "central", "font-size": 11, fill: "#8a8f99", "pointer-events": "none" }, body); t.textContent = "アイコン"; return; }
  pic.setAttribute("width", n.w); pic.setAttribute("height", n.h); pic.setAttribute("preserveAspectRatio", "xMidYMid meet"); pic.setAttribute("pointer-events", "none");
  if (n.mono !== false) pic.setAttribute("color", ICON_INK[n.ink] || ICON_INK.dark); // 1色のアイコンは currentColor を色にする
  body.appendChild(pic);
}
// 付箋ボードの付箋は、下に「書いた人」と票を出すので、文字の場所を少し上に
export const boxOf = (n?, hasIcon?) => { const ib = FK.innerBox(n.shape, n.w, n.h, hasIcon); return n.shape === "sticky" && (isBoard() || n.by) ? { ...ib, h: Math.max(14, ib.h - 14) } : ib; };
// 図形の中の文字とアイコン
export function drawLabel(g?, n?, th?) {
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
export const votesOf = (nid?) => { const out = []; for (const v of S.votes.values()) if (v.n === nid && !out.includes(v.by)) out.push(v.by); return out; };
export const canVote = () => ST.canWrite && !!(typeof me !== "undefined" && me && me.id);
export function drawDeco(g?, n?, th?, id?) {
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
export function renderUI() {
  gU.textContent = "";
  if (ST.drag && ST.drag.kind === "box") { const [x0, y0] = ST.drag.start, [x1, y1] = ST.drag.now; el("rect", { class: "ui-box", x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) }, gU); }
  if (ST.drag && ST.drag.kind === "link" && ST.drag.ghost) el("path", { class: "ui-ghost", d: `M${ST.drag.ghost[0][0]},${ST.drag.ghost[0][1]}L${ST.drag.ghost[1][0]},${ST.drag.ghost[1][1]}` }, gU);
  if (ST.drag && ST.drag.guides) for (const gd of ST.drag.guides) el("path", { class: "ui-guide", d: gd }, gU);
  for (const id of QHIT) { const n = curNode(id); if (n) el("rect", { class: "ui-qhit", x: n.x - 8, y: n.y - 8, width: n.w + 16, height: n.h + 16, rx: 10 }, gU); } // 「図の中を探す」で当たった図形（見るだけの人にも出す）
  if (!ST.canWrite || ST.editing) return;
  // 選んだ図形：枠と、大きさを変える角、次の図形を足す ＋
  const nIds = selIds("n"), one = selOne();
  for (const id of nIds) { const n = curNode(id); if (n) el("rect", { class: "ui-selbox", x: n.x - 4, y: n.y - 4, width: n.w + 8, height: n.h + 8, rx: 6 }, gU); }
  if (one && one[0] === "n" && !(ST.drag && ST.drag.kind === "move")) {
    const n = curNode(one.slice(2)); if (!n) return;
    for (const [cx, cy, c, cl] of [[n.x - 4, n.y - 4, "nw", "nwse"], [n.x + n.w + 4, n.y - 4, "ne", "nesw"], [n.x - 4, n.y + n.h + 4, "sw", "nesw"], [n.x + n.w + 4, n.y + n.h + 4, "se", "nwse"]])
      el("rect", { class: "ui-handle " + cl, x: cx - 4.5, y: cy - 4.5, width: 9, height: 9, rx: 2, "data-resize": c, "data-rid": n.id }, gU);
    // ＋ は、まだ矢印がついていない辺にだけ出す（文言や矢印と重ならないように）。付箋ボードの付箋は、右と下に「となりに付箋」
    const used = new Set(); for (const pl of planLinks(ST.nodesOver)) { if (pl.l.a.t === n.id) used.add(pl.sa); if (pl.l.b.t === n.id) used.add(pl.sb); }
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
    const pts = ST.lastRoutes.get(one.slice(2));
    // 区間ごとの持ち手（ドラッグで線を動かす。口につながる区間を動かすと、口の近くで折れ曲がりが増える）
    const sd = ST.lastSides.get(one.slice(2)), lines = pts && sd ? ptsToLines(pts, sd.sa) : null;
    if (pts && lines && !(ST.drag && ST.drag.kind === "seg" && ST.drag.moved)) {
      let j = 0;
      for (let q = 0; q < pts.length - 1; q++) {
        const a = pts[q], b = pts[q + 1], len = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]); if (len < 0.5) continue;
        const H = Math.abs(a[1] - b[1]) < 0.5, k = ST.view.k;
        // 持ち手は区間のまん中。文言と重なるなら、区間の 1/4・3/4 の所へ（文言もドラッグできるように）
        const at = (t?) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], pad = 12 / k;
        const free = (p?) => !(ST.labelBox || []).some((r) => p[0] > r[0] - pad && p[0] < r[2] + pad && p[1] > r[1] - pad && p[1] < r[3] + pad);
        const hp = [0.5, 0.25, 0.75, 0.12, 0.88].map(at).find(free) || at(0.5); // どこも重なるなら（短い線）まん中に。文言は持ち手の外側をつかめば動かせる
        if (hp && len * k >= 16) { const g = el("g", { class: "ui-seg " + (H ? "h" : "v"), "data-seg": j, "data-lid": one.slice(2), transform: `translate(${hp[0]},${hp[1]})` }, gU); el("rect", { x: (H ? -9 : -4) / k, y: (H ? -4 : -9) / k, width: (H ? 18 : 8) / k, height: (H ? 8 : 18) / k, rx: 4 / k }, g); }
        j++;
      }
    }
    if (pts && pts.length > 1) for (const [p, end] of [[pts[0], "a"], [pts[pts.length - 1], "b"]]) el("circle", { class: "ui-endpt", cx: p[0], cy: p[1], r: 6, "data-endpt": end, "data-lid": one.slice(2) }, gU);
  }
}

// 描く：大枠・グループ・線・表・付箋と、大枠・グループで絞る（ほかを薄くする）、列の論理名
import { $, E, F, LG_MAX, LG_MIN, LG_PX, QHIT, ROW_H, S, SPREAD, ST, T, clipText, el, em, esc, frameDeep, frameFill, frameKey, gE, gF, gL, gT, headH, inMulti, num, rowCenter, rowIdx, svg } from "./core";
import { schCol, schT } from "./schema";
import { renderEdges, renderTables } from "./route";
import { placeNoteEdit, renderNotes } from "./notes";
import { renderOverlay } from "./snap";
import { fitTo } from "./view";
import { framesMembers } from "./pointer";
import { updateHint } from "./panel";
import { placeCollab } from "./collab";

export const logicalOf = (tname?, r?) => { if (r.l && r.l.trim()) return r.l.trim(); const c = schCol(tname, r.n); return c ? c.doc || c.inline || "" : ""; };
export const logicalText = (t?, r?) => clipText(logicalOf(t.name, r), LG_PX, LG_MAX);
export const logicalShown = (t?, r?) => (ST.showLogical ? logicalText(t, r) : "");
export const nameColW = (t?) => Math.max(0, ...t.rows.map((r) => em(r.n + (schT(t.name) && !schCol(t.name, r.n) ? " ＊" : ""), 13, 0.6))); // 「＊」の分も空ける
export const logicalColW = (t?) => Math.max(LG_MIN, ...t.rows.map((r) => em(logicalText(t, r), LG_PX, 0.6)));
export const W = (t?) => Math.ceil(Math.max(240, em(t.name, 15, 0.64) + 32, em(t.label || "", 11.5, 0.64) + 32, 58 + nameColW(t) + 16 + logicalColW(t) + 18 + Math.max(0, ...t.rows.map((r) => em(r.t, 11, 0.6))) + 12) / 2) * 2;
// ---------- rendering ----------
export let raf = 0;
export const requestRender = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
// ---------- 大枠・グループで絞る（ほかを薄くする） ----------
export let focusFid = "";
export const focusSel = $("focus-sel");
export const inside = (g?, f?) => g.x >= f.x - 0.5 && g.y >= f.y - 0.5 && g.x + g.w <= f.x + f.w + 0.5 && g.y + g.h <= f.y + f.h + 0.5;
export function focusSets() {
  if (!focusFid || !S.frames.has(focusFid)) return null;
  const f = F(focusFid), mem = new Set(framesMembers(f)), keepT = new Set(mem), keepE = new Set();
  for (const [id, e] of S.edges) if (mem.has(e.a.t) || mem.has(e.b.t)) { keepE.add(id); keepT.add(e.a.t); keepT.add(e.b.t); }
  const keepF = new Set([...S.frames.keys()].filter((k) => k === focusFid || inside(F(k), f) || inside(f, F(k))));
  return { keepT, keepE, keepF, mem };
}
export function applyFocus() {
  if (focusFid && !S.frames.has(focusFid)) { focusFid = ""; }
  syncFocusOptions();
  const r = focusSets();
  svg.classList.toggle("focused", !!r);
  focusSel.classList.toggle("on", !!r);
  gT.querySelectorAll("[data-tid]").forEach((n) => { n.classList.toggle("dim", !!r && !r.keepT.has(n.dataset.tid)); n.classList.toggle("near", !!r && r.keepT.has(n.dataset.tid) && !r.mem.has(n.dataset.tid)); });
  gE.querySelectorAll("g[data-eid]").forEach((n) => n.classList.toggle("dim", !!r && !r.keepE.has(n.dataset.eid)));
  gL.querySelectorAll("[data-elab]").forEach((n) => n.classList.toggle("dim", !!r && !r.keepE.has(n.dataset.elab)));
  gF.querySelectorAll("[data-fid]").forEach((n) => n.classList.toggle("dim", !!r && !r.keepF.has(n.dataset.fid)));
}
export let focusSig = "";
export function syncFocusOptions() {
  // 大枠を上から順に、その中のグループを下に並べる
  const big = [...S.frames.keys()].filter((k) => !isGroup(F(k))).sort((a, b) => F(a).y - F(b).y || F(a).x - F(b).x);
  const grp = [...S.frames.keys()].filter((k) => isGroup(F(k))).sort((a, b) => F(a).y - F(b).y || F(a).x - F(b).x);
  const used = new Set(), items = [];
  for (const k of big) {
    items.push([k, "大枠：" + (F(k).label || "（名前なし）")]);
    for (const g of grp) if (!used.has(g) && inside(F(g), F(k))) { used.add(g); items.push([g, "　└ " + (F(g).label || "（名前なし）")]); }
  }
  for (const g of grp) if (!used.has(g)) items.push([g, "グループ：" + (F(g).label || "（名前なし）")]);
  const sig = items.map((x) => x.join("\u0001")).join("\u0002") + "|" + focusFid;
  if (sig === focusSig) return;
  focusSig = sig;
  focusSel.innerHTML = `<option value="">絞り込み：なし</option>` + items.map(([k, l]) => `<option value="${esc(k)}"${k === focusFid ? " selected" : ""}>${esc(l)}</option>`).join("");
}
export function render() {
  svg.classList.toggle("can-edit", ST.canWrite);
  computeGeo();
  renderFrames(); renderEdges(); renderTables(); renderNotes(); renderOverlay(); applyFocus(); placeCollab(); placeNoteEdit();
  updateHint();
}
export const isGroup = (f?) => !!f && f.kind === "group";
export function renderFrames() {
  gF.textContent = "";
  // 大枠を先に（大きい順）、グループ（点線）をその上に
  const ids = [...S.frames.keys()].sort((a, b) => { const fa = F(a), fb = F(b); return (isGroup(fa) as any) - (isGroup(fb) as any) || fb.w * fb.h - fa.w * fa.h; });
  for (const id of ids) {
    const f = F(id), grp = isGroup(f);
    const g = el("g", { class: "frm" + (grp ? " grp" : "") + ((ST.sel?.type === "frame" && ST.sel.id === id) || inMulti("f:" + id) ? " sel" : "") + (QHIT.has(id) ? " qhit" : ""), "data-fid": id }, gF);
    const fill = grp ? (f.color && frameKey(f.color) !== "white" ? frameFill(f.color) : "#ffffff") : frameFill(f.color); // グループは白で塗る（Miro の決まりと同じ）
    el("rect", { class: "box", x: f.x, y: f.y, width: f.w, height: f.h, rx: grp ? 14 : 10, fill, "fill-opacity": grp ? 0.82 : 1, stroke: grp ? "#4f5966" : frameDeep(f.color), "data-fbody": id }, g);
    el("rect", { class: "grab", x: f.x, y: f.y, width: f.w, height: grp ? 46 : 64, "data-flabel": id }, g);
    { // 左・右・下の辺も、つかむと枠ごと動かせる（線の内外にまたがる帯。表や線が上にあればそちらが優先）
      const t = Math.max(14, 16 / ST.view.k), h2 = t / 2;
      el("rect", { class: "grab edge", x: f.x - h2, y: f.y, width: t, height: f.h, "data-flabel": id }, g);
      el("rect", { class: "grab edge", x: f.x + f.w - h2, y: f.y, width: t, height: f.h, "data-flabel": id }, g);
      el("rect", { class: "grab edge", x: f.x - h2, y: f.y + f.h - h2, width: f.w + t, height: t, "data-flabel": id }, g);
      el("rect", { class: "grab edge", x: f.x - h2, y: f.y - h2, width: f.w + t, height: t, "data-flabel": id }, g);
    }
    const t = el("text", { class: grp ? "glab" : "lab", x: f.x + (grp ? 18 : 28), y: f.y + (grp ? 32 : 46) }, g); t.textContent = f.label || "（名前なし）"; t.style.pointerEvents = "none";
    if (ST.canWrite) {
      const hs = 12 / ST.view.k, isSel = ST.sel?.type === "frame" && ST.sel.id === id;
      const pts = isSel ? { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] } : { se: [1, 1] };
      for (const [dir, [fx, fy]] of Object.entries(pts)) el("rect", { class: "rs rs-" + dir, x: f.x + f.w * fx - hs / 2, y: f.y + f.h * fy - hs / 2, width: hs, height: hs, rx: hs / 5, "data-fresize": id, "data-dir": dir }, g);
    }
  }
}
export function pickSides(A?, B?) {
  const aL = A.x, aR = A.x + W(A), bL = B.x, bR = B.x + W(B);
  if (A.id !== B.id && bL >= aR + 40) return { sa: "R", sb: "L" };
  if (A.id !== B.id && bR <= aL - 40) return { sa: "L", sb: "R" };
  return { sa: "L", sb: "L" };
}
export function storedRoute(e?, A?, B?, ia?, ib?) {
  const r = e.route;
  if (!r || !Array.isArray(r.pts) || r.pts.length < 2 || !Array.isArray(r.ka) || !Array.isArray(r.kb)) return null;
  if (r.ka[2] !== ia || r.kb[2] !== ib) return null;
  const dax = A.x - r.ka[0], day = A.y - r.ka[1], dbx = B.x - r.kb[0], dby = B.y - r.kb[1];
  if (Math.abs(dax - dbx) > 0.5 || Math.abs(day - dby) > 0.5) return null;
  const pts = r.pts.map(([x, y]) => [x + dax, y + day]);
  const snap = (p?, t?) => { const L = t.x, R = t.x + W(t); p[0] = Math.abs(p[0] - L) < Math.abs(p[0] - R) ? L : R; };
  snap(pts[0], A); snap(pts[pts.length - 1], B);
  return pts;
}
export function elbow(p?, ya?, yb?) {
  const { A, B, sa, sb, e } = p, sh = p.shift || 0;
  const xa = sa === "R" ? A.x + W(A) : A.x, xb = sb === "R" ? B.x + W(B) : B.x;
  let mx;
  if (sa !== sb) {
    const lo = Math.min(xa, xb) + 26, hi = Math.max(xa, xb) - 26;
    mx = num(e.mx) ? e.mx : (xa + xb) / 2 + (xb > xa ? sh : -sh);
    mx = lo <= hi ? Math.max(lo, Math.min(hi, mx)) : (xa + xb) / 2;
    if (Math.abs(ya - yb) < 0.5) return [[xa, ya], [xb, yb]];
  } else {
    const edge = Math.min(xa, xb);
    mx = Math.min(num(e.mx) ? e.mx : edge - 36 - sh, edge - 26);
  }
  return [[xa, ya], [mx, ya], [mx, yb], [xb, yb]];
}
/* 手で動かした線: c = 縦・横・縦…の区間の位置（x,y,x…。数は奇数）。両端の横の区間は表の行につなぐ */
export const sideOf = (x?, t?) => (x >= t.x + W(t) / 2 ? "R" : "L");
export const manualC = (e?) => (Array.isArray(e.c) && e.c.every(num) && (e.c.length === 0 || e.c.length % 2 === 1) ? e.c : null);
export function manualPts(p?, ya?, yb?) {
  const { A, B, sa, sb } = p; let c = p.c;
  const xa = sa === "R" ? A.x + W(A) : A.x, xb = sb === "R" ? B.x + W(B) : B.x;
  if (!c.length) { if (Math.abs(ya - yb) < 0.5) return [[xa, ya], [xb, yb]]; c = [(xa + xb) / 2]; }
  const pts = [[xa, ya]]; let x = xa, y = ya;
  c.forEach((v, i) => { if (i % 2 === 0) { pts.push([v, y]); x = v; } else { pts.push([x, v]); y = v; } });
  pts.push([x, yb], [xb, yb]);
  return pts;
}
// 描いた折れ線 → 区間ごとの位置 L（L[0]=始点の横の高さ、最後=終点の横の高さ）
export const pathToL = (pts?) => pts.slice(0, -1).map((p, j) => (j % 2 === 0 ? p[1] : p[0]));
export function normalizeL(L?) {
  // 長さ0の区間を消して、前後の区間をつなぐ（折れ点が減る）
  let changed = true;
  while (changed && L.length > 2) {
    changed = false;
    for (let k = 1; k < L.length - 1; k++) {
      if (Math.abs(L[k - 1] - L[k + 1]) < 0.75) {
        if (L.length === 3) L.splice(1, 1);
        else if (k + 1 === L.length - 1) L.splice(k - 1, 2);
        else L.splice(k, 2);
        changed = true; break;
      }
    }
  }
  return L;
}
export function adaptStored(pts?, ya?, yb?) {
  const p = pts.map((q) => q.slice()), n = p.length - 1;
  if (n === 1) {
    if (Math.abs(ya - yb) < 0.5) { p[0][1] = ya; p[1][1] = yb; return p; }
    const mx = (p[0][0] + p[1][0]) / 2; return [[p[0][0], ya], [mx, ya], [mx, yb], [p[1][0], yb]];
  }
  p[0][1] = ya; p[1][1] = ya; p[n][1] = yb; p[n - 1][1] = yb;
  return p;
}
export function computeGeo() {
  // 1) 線ごとに、どの表のどの行の左右どちらにつくかを決める
  const plans = [], groups = new Map();
  const provY = (t?, i?) => (i < 0 ? t.y + headH(t) / 2 : t.y + headH(t) + i * ROW_H + ROW_H / 2);
  const join = (k?, item?) => { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(item); };
  for (const [id] of S.edges) {
    const e = E(id), A = T(e.a.t), B = T(e.b.t);
    if (!A || !B) continue;
    const ia = rowIdx(A, e.a.r), ib = rowIdx(B, e.b.r);
    const c = manualC(e);
    let p;
    if (c) p = { id, e, A, B, ia, ib, c, mode: "manual", ...(c.length ? { sa: sideOf(c[0], A), sb: sideOf(c[c.length - 1], B) } : pickSides(A, B)) };
    else p = { id, e, A, B, ia, ib, mode: "auto", ...pickSides(A, B) }; // 最初に入れた ELK の形（route）は使わず、毎回表をよけて引く
    // 並べる順: 線が向かう先の高さ（上へ行く線ほど上の端）
    const ya0 = provY(A, ia), yb0 = provY(B, ib);
    const toA = p.c && p.c.length > 1 ? p.c[1] : p.st && p.st.length > 3 ? p.st[2][1] : yb0;
    const toB = p.c && p.c.length > 1 ? p.c[p.c.length - 2] : p.st && p.st.length > 3 ? p.st[p.st.length - 3][1] : ya0;
    p.ka = `${A.id}|${ia}|${p.sa}`; p.kb = `${B.id}|${ib}|${p.sb}`;
    join(p.ka, { p, end: "a", to: toA, from: ya0 }); join(p.kb, { p, end: "b", to: toB, from: yb0 });
    plans.push(p);
  }
  // 2) 行の高さ: 左右で多いほうの本数に合わせる
  const rows = new Map();
  for (const [tid] of S.tables) {
    const t = S.tables.get(tid);
    let top = headH(t);
    rows.set(tid, t.rows.map((r, i) => {
      const n = Math.max((groups.get(`${tid}|${i}|L`) || []).length, (groups.get(`${tid}|${i}|R`) || []).length);
      const h = n <= 1 ? ROW_H : n * SPREAD + 8, g = { top, h }; top += h; return g;
    }));
  }
  ST.GEO = { rows, ends: new Map() };
  // 3) 端の高さと、自動の線の縦の位置のずらし
  for (const [k, list] of groups) {
    list.sort((u, v) => u.to - v.to || (u.p.id < v.p.id ? -1 : 1));
    const [tid, i] = k.split("|"), t = T(tid), cy = rowCenter(t, +i), n = list.length;
    let up = 0, down = list.filter((x) => x.to > x.from).length;
    list.forEach((x, j) => {
      const y = n === 1 ? cy : cy + (j - (n - 1) / 2) * SPREAD;
      ST.GEO.ends.set(`${x.p.id}|${x.end}`, y);
      if (x.end === "a") x.p.shift = (x.to <= x.from ? up++ : --down) * 8;
    });
  }
  return plans;
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  focusSel.onchange = () => {
    focusFid = focusSel.value;
    applyFocus();
    if (focusFid) { const f = F(focusFid); fitTo({ x: f.x, y: f.y, w: f.w, h: f.h }, 30); }
  };
}

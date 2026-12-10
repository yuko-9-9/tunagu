// 自動の線：表をよけて引き、重なった線を少しずらす
import { E, F, H, HEAD_H, KEYCOL, KIND, QHIT, S, ST, T, el, gE, gL, gT, headH, inMulti, overT, rowsGeo } from "./core";
import { edgeInSchema, schCol, schT } from "./schema";
import { W, computeGeo, elbow, isGroup, logicalShown, manualPts, nameColW, sideOf } from "./render";
import { NEWT } from "./newtables";

// ---------- 自動の線: 表をよけて引き、重なった線を少し離す ----------
export const R_M = 24, R_STUB = 32, R_BEND = 90, R_GAP = 12;
export let RC = { key: "", out: new Map(), anch: new Map() };
export function heapPush(h?, f?, s?) { h.push([f, s]); let i = h.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (h[j][0] <= h[i][0]) break; [h[i], h[j]] = [h[j], h[i]]; i = j; } }
export function heapPop(h?) { const top = h[0], last = h.pop(); if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[i], h[m]] = [h[m], h[i]]; i = m; } } return top; }
// 表を M だけ広げた長方形をよけて、S0 から T0 まで、短くて曲がる回数の少ない直角の道を探す
export function routeOne(rects?, M?, S0?, sdir?, T0?, tdir?) {
  const inf = rects.map((r) => [r[0] - M, r[1] - M, r[2] + M, r[3] + M]);
  const inside = (x?, y?) => inf.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
  if (inside(S0[0], S0[1]) || inside(T0[0], T0[1])) return null;
  const xs = [...new Set([S0[0], T0[0], ...inf.flatMap((r) => [r[0], r[2]])])].sort((a, b) => a - b);
  const ys = [...new Set([S0[1], T0[1], ...inf.flatMap((r) => [r[1], r[3]])])].sort((a, b) => a - b);
  const nx = xs.length, ny = ys.length;
  const rowB = ys.map((y) => inf.filter((r) => y > r[1] && y < r[3]));
  const colB = xs.map((x) => inf.filter((r) => x > r[0] && x < r[2]));
  const freeH = (j?, a?, b?) => rowB[j].every((r) => Math.max(a, r[0]) >= Math.min(b, r[2]));
  const freeV = (i?, a?, b?) => colB[i].every((r) => Math.max(a, r[1]) >= Math.min(b, r[3]));
  const si = xs.indexOf(S0[0]), sj = ys.indexOf(S0[1]), ti = xs.indexOf(T0[0]), tj = ys.indexOf(T0[1]);
  const N = nx * ny * 4, g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const DI = [1, -1, 0, 0], DJ = [0, 0, 1, -1], REV = [1, 0, 3, 2];
  const d0 = sdir > 0 ? 0 : 1, dEnd = tdir > 0 ? 0 : 1;
  const st0 = (sj * nx + si) * 4 + d0; g[st0] = 0;
  const hh = (i?, j?) => Math.abs(xs[i] - T0[0]) + Math.abs(ys[j] - T0[1]);
  const heap = []; heapPush(heap, hh(si, sj), st0);
  let best = Infinity, bestS = -1, pops = 0;
  while (heap.length && pops++ < 400000) {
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
export function simplify(pts?) {
  const out = [], eq = (a?, b?) => Math.abs(a - b) < 0.01;
  for (const p of pts) {
    const b = out[out.length - 1];
    if (b && eq(b[0], p[0]) && eq(b[1], p[1])) continue;
    const a = out[out.length - 2];
    if (a && ((eq(a[0], b[0]) && eq(b[0], p[0])) || (eq(a[1], b[1]) && eq(b[1], p[1])))) { out[out.length - 1] = p.slice(); continue; }
    out.push(p.slice());
  }
  return out;
}
export function autoRoute(p?, ya?, yb?, rects?) {
  const { A, B, sa, sb } = p;
  const xa = sa === "R" ? A.x + W(A) : A.x, xb = sb === "R" ? B.x + W(B) : B.x, da = sa === "R" ? 1 : -1, db = sb === "R" ? 1 : -1;
  for (const [M, stub] of [[R_M, R_STUB], [8, 16]]) {
    const S0 = [xa + da * stub, ya], T0 = [xb + db * stub, yb];
    if (Math.abs(S0[0] - T0[0]) < 0.01 && Math.abs(S0[1] - T0[1]) < 0.01) return null;
    const r = routeOne(rects, M, S0, da, T0, -db);
    if (r) return simplify([[xa, ya], ...r, [xb, yb]]);
  }
  return null;
}
// 同じ位置に重なった区間（別の線どうし）を、交差が少ない順に R_GAP ずつ離す
export function spreadSegs(cl?, vert?, rects?) {
  const ax = vert ? 0 : 1;
  const cross = (u?, v?) => { let n = 0; for (const [at, side] of u.att) if (side > 0 && at > v.lo + 0.5 && at < v.hi - 0.5) n++; for (const [at, side] of v.att) if (side < 0 && at > u.lo + 0.5 && at < u.hi - 0.5) n++; return n; };
  const ord = [];
  for (const s of cl) { let k = ord.length; while (k > 0 && cross(s, ord[k - 1]) < cross(ord[k - 1], s)) k--; ord.splice(k, 0, s); }
  const c = cl[0].c, L = Math.min(...cl.map((s) => s.lo)), H = Math.max(...cl.map((s) => s.hi));
  let lo = -Infinity, hi = Infinity;
  for (const r of rects) {
    const a0 = vert ? r[1] : r[0], a1 = vert ? r[3] : r[2], b0 = vert ? r[0] : r[1], b1 = vert ? r[2] : r[3];
    if (a0 >= H || a1 <= L) continue;
    if (b1 <= c) lo = Math.max(lo, b1 + 6); else if (b0 >= c) hi = Math.min(hi, b0 - 6);
  }
  const n = ord.length; let gap = R_GAP;
  if (isFinite(lo) && isFinite(hi) && hi - lo < gap * (n - 1)) gap = Math.max(2, (hi - lo) / (n - 1));
  let start = c - (gap * (n - 1)) / 2;
  if (start < lo) start = lo;
  if (start + gap * (n - 1) > hi) start = hi - gap * (n - 1);
  ord.forEach((s, i) => { const v = Math.max(s.min, Math.min(s.max, start + i * gap)); s.p[s.k][ax] = v; s.p[s.k + 1][ax] = v; });
}
export function nudge(routes?, rects?) {
  for (const vert of [true, false]) {
    const ax = vert ? 0 : 1, bx = 1 - ax, segs = [];
    for (const [, p] of routes) {
      const n = p.length - 1;
      for (let k = 1; k < n - 1; k++) {
        const a = p[k], b = p[k + 1];
        if ((Math.abs(a[0] - b[0]) < 0.01) !== vert) continue;
        const c = a[ax], lo = Math.min(a[bx], b[bx]), hi = Math.max(a[bx], b[bx]);
        if (hi - lo < 0.01) continue;
        const s = { p, k, c, lo, hi, att: [[a[bx], Math.sign(p[k - 1][ax] - c)], [b[bx], Math.sign(p[k + 2][ax] - c)]], min: -Infinity, max: Infinity };
        // 行から出てすぐの縦の区間は、表に寄せすぎない（線の端の記号が隠れないように）
        if (k === 1) { if (p[1][ax] > p[0][ax]) s.min = p[0][ax] + 22; else s.max = p[0][ax] - 22; }
        if (k + 1 === n - 1) { if (p[n - 1][ax] > p[n][ax]) s.min = Math.max(s.min, p[n][ax] + 22); else s.max = Math.min(s.max, p[n][ax] - 22); }
        segs.push(s);
      }
    }
    segs.sort((u, v) => u.c - v.c || u.lo - v.lo);
    for (let i = 0; i < segs.length; ) {
      let j = i; while (j + 1 < segs.length && Math.abs(segs[j + 1].c - segs[i].c) < 0.5) j++;
      const same = segs.slice(i, j + 1).sort((u, v) => u.lo - v.lo);
      let cl = [same[0]], top = same[0].hi;
      for (let q = 1; q <= same.length; q++) {
        if (q < same.length && same[q].lo < top + 4) { cl.push(same[q]); top = Math.max(top, same[q].hi); continue; }
        if (cl.length > 1) spreadSegs(cl, vert, rects);
        if (q < same.length) { cl = [same[q]]; top = same[q].hi; }
      }
      i = j + 1;
    }
  }
}
export function computeRoutes() {
  const plans = computeGeo(), out = new Map(), autos = [];
  const rects = [...S.tables.keys()].map((id) => { const t = T(id); return [t.x, t.y, t.x + W(t), t.y + H(t)]; });
  // 大枠・グループは、線の両端の表が入っていなければ、線がよけて通る（通れないときは、グループ → 大枠の順によけるのをやめる）
  const fr = (grp?) => [...S.frames.keys()].map((k) => F(k)).filter((f) => isGroup(f) === grp).map((f) => [f.x, f.y, f.x + f.w, f.y + f.h]);
  const bigF = fr(false), grpF = fr(true);
  const inF = (t?, r?) => { const cx = t.x + W(t) / 2, cy = t.y + H(t) / 2; return cx >= r[0] && cx <= r[2] && cy >= r[1] && cy <= r[3]; };
  const others = (p?, list?) => list.filter((r) => !inF(p.A, r) && !inF(p.B, r));
  const obst = (p?) => rects.concat(others(p, bigF), others(p, grpF));
  const obstBig = (p?) => rects.concat(others(p, bigF));
  for (const p of plans) {
    const ya = ST.GEO.ends.get(`${p.id}|a`), yb = ST.GEO.ends.get(`${p.id}|b`);
    if (p.mode === "manual") out.set(p.id, manualPts(p, ya, yb)); else autos.push([p, ya, yb]);
  }
  const anchor = (p?, ya?, yb?) => [p.sa === "R" ? p.A.x + W(p.A) : p.A.x, ya, p.sb === "R" ? p.B.x + W(p.B) : p.B.x, yb];
  if (overT.size) {
    // ドラッグ中: 動いていない線は前の形のまま。両端が同じだけ動いた線は平行移動、ほかは仮の折れ線
    for (const [p, ya, yb] of autos) {
      const raw = RC.out.get(p.id), an = RC.anch.get(p.id), now = anchor(p, ya, yb);
      const dx = an ? now[0] - an[0] : 0, dy = an ? now[1] - an[1] : 0;
      if (raw && an && Math.abs(now[2] - an[2] - dx) < 0.5 && Math.abs(now[3] - an[3] - dy) < 0.5) out.set(p.id, raw.map(([x, y]) => [x + dx, y + dy]));
      else out.set(p.id, elbow(p, ya, yb));
    }
  } else {
    const key = rects.map((r) => r.join(",")).join(";") + "|" + bigF.concat(grpF).map((r) => r.join(",")).join(";") + "|" + autos.map(([p, ya, yb]) => p.id + ":" + anchor(p, ya, yb).join(",") + p.sa + p.sb).join(";");
    if (key !== RC.key) {
      const res = new Map(), anch = new Map();
      for (const [p, ya, yb] of autos) { res.set(p.id, autoRoute(p, ya, yb, obst(p)) || autoRoute(p, ya, yb, obstBig(p)) || autoRoute(p, ya, yb, rects) || elbow(p, ya, yb)); anch.set(p.id, anchor(p, ya, yb)); }
      nudge(res, rects.concat(bigF, grpF));
      RC = { key, out: res, anch };
    }
    for (const [p] of autos) out.set(p.id, RC.out.get(p.id).map((q) => q.slice()));
  }
  ST.lastRoutes = out;
  return out;
}
export function unit(a?, b?) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }
export function marker(g?, p?, d?, type?) {
  const [px, py] = p, [dx, dy] = d, nx = -dy, ny = dx;
  const at = (a?, b?) => [px + dx * a + nx * b, py + dy * a + ny * b];
  const line = (a1?, b1?, a2?, b2?) => { const [x1, y1] = at(a1, b1), [x2, y2] = at(a2, b2); el("line", { class: "mk", x1, y1, x2, y2 }, g); };
  const dot = (a?) => { const [cx, cy] = at(a, 0); el("circle", { class: "mk dot", cx, cy, r: 4.6 }, g); };
  const foot = () => { line(13, 0, 0, -7.5); line(13, 0, 0, 7.5); line(13, 0, 0, 0); };
  if (type === "one") { line(8, -6.5, 8, 6.5); line(13.5, -6.5, 13.5, 6.5); }
  else if (type === "zeroOrOne") { line(8, -6.5, 8, 6.5); dot(18.5); }
  else if (type === "zeroOrMany") { foot(); dot(19.5); }
  else if (type === "oneOrMany") { foot(); line(18, -6.5, 18, 6.5); }
}
export function renderEdges() {
  gE.textContent = ""; gL.textContent = "";
  const routes = computeRoutes();
  const selT = ST.sel?.type === "table" ? ST.sel.id : null;
  const order = [...routes.keys()];
  if (ST.sel?.type === "edge" && routes.has(ST.sel.id)) { order.splice(order.indexOf(ST.sel.id), 1); order.push(ST.sel.id); }
  for (const id of order) {
    const pts = routes.get(id), e = E(id), A = T(e.a.t), B = T(e.b.t);
    const on = selT && (e.a.t === selT || e.b.t === selT);
    const cls = "edge" + ((!ST.HAS_SCH || edgeInSchema(e)) ? "" : " nos") + (on ? " on" : "") + (ST.sel?.type === "edge" && ST.sel.id === id ? " sel" : "") + (QHIT.has(id) ? " qhit" : "");
    const g = el("g", { class: cls, "data-eid": id }, gE);
    const d = "M" + pts.map((p) => p.map((v) => Math.round(v * 10) / 10).join(",")).join(" L");
    el("path", { class: "vis", d }, g);
    if (e.label) {
      // 文言は、表につながる端を除いたいちばん長い区間のまん中に出す
      const n = pts.length - 1; let bi = 0, bl = -1;
      for (let j = 0; j < n; j++) { if (n >= 3 && (j === 0 || j === n - 1)) continue; const l = Math.abs(pts[j + 1][0] - pts[j][0]) + Math.abs(pts[j + 1][1] - pts[j][1]); if (l > bl) { bl = l; bi = j; } }
      const a = pts[bi], b = pts[bi + 1], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, hz = Math.abs(a[1] - b[1]) < 0.5;
      const tx = el("text", { "data-elab": id, class: "elab" + (ST.sel?.type === "edge" && ST.sel.id === id ? " sel" : "") + (QHIT.has(id) ? " qhit" : ""), x: hz ? mx : mx + 8, y: hz ? my - 8 : my + 4, "text-anchor": hz ? "middle" : "start" }, gL); tx.textContent = e.label;
    }
    const pN = pts[pts.length - 1];
    marker(g, pts[0], [sideOf(pts[0][0], A) === "R" ? 1 : -1, 0], e.ea || "none");
    marker(g, pN, [sideOf(pN[0], B) === "R" ? 1 : -1, 0], e.eb || "none");
    el("path", { class: "hit", d, "data-eid": id }, g);
    if (ST.sel?.type === "edge" && ST.sel.id === id && ST.canWrite) {
      for (let j = 0; j < pts.length - 1; j++) {
        const [a, b] = [pts[j], pts[j + 1]];
        el("circle", { class: "seg " + (j % 2 === 0 ? "h" : "v"), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, r: 6, "data-seg": j, "data-sid": id }, g);
      }
    }
  }
}
export function keyTspans(text?, key?) {
  key.split(",").filter(Boolean).forEach((k, i) => {
    if (i) { const c = el("tspan", { fill: "#1a1a1a" }, text); c.textContent = ","; }
    const s = el("tspan", { fill: KEYCOL[k] || "#1a1a1a" }, text); s.textContent = k;
  });
}
export function renderTables() {
  gT.textContent = "";
  const ids = [...S.tables.keys()];
  const top = ST.act && (ST.act.type === "table") ? ST.act.id : ST.sel?.type === "table" ? ST.sel.id : null;
  if (top && S.tables.has(top)) { ids.splice(ids.indexOf(top), 1); ids.push(top); }
  for (const id of ids) {
    const t = T(id), k = KIND[t.kind] || KIND.transaction, w = W(t), h = H(t);
    const inSch = !!schT(t.name);
    const g = el("g", { class: "tbl" + ((ST.sel?.type === "table" && ST.sel.id === id) || inMulti("t:" + id) ? " sel" : "") + (ST.act?.type === "connect" && ST.act.drop === id ? " drop" : "") + (NEWT.has(id) ? " isnew" : "") + (QHIT.has(id) ? " qhit" : ""), transform: `translate(${t.x},${t.y})`, "data-tid": id }, gT);
    el("rect", { class: "ring", x: -3, y: -3, width: w + 6, height: h + 6, rx: 9 }, g);
    if (NEWT.has(id)) { const nb = el("g", { class: "newbadge", transform: `translate(${w + 3},-8) scale(${Math.max(1, 1 / ST.view.k)})` }, g); el("rect", { x: -48, y: -26, width: 48, height: 22, rx: 11 }, nb); const nt = el("text", { x: -24, y: -10.5, "text-anchor": "middle" }, nb); nt.textContent = "NEW"; }
    el("rect", { width: w, height: h, rx: 6, fill: "#ffffff" }, g);
    el("rect", { width: w, height: h, rx: 6, fill: k.base, "fill-opacity": 0.3 }, g);
    const hh = headH(t);
    el("path", { d: `M0,6 a6,6 0 0 1 6,-6 h${w - 12} a6,6 0 0 1 6,6 v${hh - 6} h${-w} z`, fill: k.head }, g);
    if (t.label) {
      const pn = el("text", { class: "hd", x: w / 2, y: 22, "text-anchor": "middle" }, g); pn.textContent = t.name;
      const lb = el("text", { class: "hd2", x: w / 2, y: 40, "text-anchor": "middle" }, g); lb.textContent = t.label;
    } else { const hd = el("text", { class: "hd", x: w / 2, y: HEAD_H / 2 + 5.5, "text-anchor": "middle" }, g); hd.textContent = t.name; }
    const rg0 = rowsGeo(t), lgX = 58 + nameColW(t) + 16;
    t.rows.forEach((r, i) => {
      const y = rg0[i].top, rh = rg0[i].h, ty0 = y + rh / 2 + 4.5;
      const rg = el("g", QHIT.has(r.id) ? { "data-rid": r.id, class: "qhit" } : { "data-rid": r.id }, g);
      el("rect", { x: 0, y, width: w, height: rh, fill: i % 2 ? "rgba(0,0,0,0.086)" : "transparent" }, rg);
      if (r.k) keyTspans(el("text", { class: "ky", x: 12, y: ty0 }, rg), r.k);
      const nos = inSch && !schCol(t.name, r.n);
      const nm = el("text", { class: "nm" + (nos ? " nos" : ""), x: 58, y: ty0 }, rg); nm.textContent = r.n + (nos ? " ＊" : "");
      const lgT = logicalShown(t, r);
      if (lgT) { const lg = el("text", { class: "lg", x: lgX, y: ty0 - 0.5 }, rg); lg.textContent = lgT; }
      const ty = el("text", { class: "ty", x: w - 12, y: ty0 - 0.5, "text-anchor": "end" }, rg); ty.textContent = r.t;
      el("circle", { class: "hdl", cx: 0, cy: y + rh / 2, r: 5.5, "data-hdl": "L" }, rg);
      el("circle", { class: "hdl", cx: w, cy: y + rh / 2, r: 5.5, "data-hdl": "R" }, rg);
    });
    const refs = window.ErLinks ? ErLinks.clean(t.refs) : [];
    if (refs.length) {
      // ほかの図へのリンク（左上の角）。1つなら押すとそこへ、いくつもあれば表を選んで右の欄から
      const b = el("g", { class: "ref-badge", "data-refgo": id, transform: "translate(0,0)" }, g);
      const tt = el("title", {}, b); tt.textContent = refs.length === 1 ? "ほかの図へ：" + (refs[0].bn || "図") + (refs[0].n ? " › " + refs[0].n : "") : `ほかの図へのリンク ${refs.length} 件（押すと右の欄に一覧）`;
      el("circle", { r: 11, fill: "#fff", stroke: "#7d58e6", "stroke-width": 1.5 }, b);
      el("path", { d: "M-1.5,-4.5H-4.5V4.5H4.5V1.5M0.5,-5H5V-0.5M5,-5L-0.5,0.5", fill: "none", stroke: "#7d58e6", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round" }, b);
      if (refs.length > 1) { el("circle", { cx: 8.5, cy: -8.5, r: 6.5, fill: "#7d58e6" }, b); const c = el("text", { x: 8.5, y: -5.5, "text-anchor": "middle", "font-size": 9, "font-weight": 700, fill: "#fff", style: "pointer-events:none" }, b); c.textContent = refs.length; }
    }
    if (ST.HAS_SCH && !inSch) {
      el("rect", { class: "nosbox", x: -7, y: -7, width: w + 14, height: h + 14, rx: 10 }, g);
      const l = el("text", { class: "noslab", x: 0, y: -13 }, g); l.textContent = "schema にない表";
    }
  }
}

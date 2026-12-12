// 矢印の道（図形をよけて直角に曲がる）
import { S, SIDES, ST, el, normSide } from "./core";
import { DIRI, DIRV, OPP, autoSides, portOf } from "./shapes";

// ---------- 矢印の道（図形をよけて直角に曲がる） ----------
export function heapPush(hp?, f?, s?) { hp.push([f, s]); let i = hp.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (hp[j][0] <= hp[i][0]) break; [hp[i], hp[j]] = [hp[j], hp[i]]; i = j; } }
export function heapPop(hp?) { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === i) break; [hp[i], hp[m]] = [hp[m], hp[i]]; i = m; } } return top; }
export const R_BEND = 70;
// rects を M だけ広げてよけ、S0 から T0 まで（向き d0 で出て、向き dEnd で着く）、短くて曲がりの少ない道
// used：先に引いた線の区間（{ h: [[y, x1, x2]…], v: [[x, y1, y2]…] }）。同じ所を通ると長さ × R_OVER だけ遠回りに数える（線が重ならないように）
export const R_OVER = 2.5, R_SPACE = 16;
export function routeOne(rects?, M?, S0?, d0?, T0?, dEnd?, used?) {
  const inf = rects.map((r) => [r[0] - M, r[1] - M, r[2] + M, r[3] + M]);
  const inside = (x?, y?) => inf.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
  if (inside(S0[0], S0[1]) || inside(T0[0], T0[1])) return null;
  const xs = [...new Set([S0[0], T0[0], ...inf.flatMap((r) => [r[0], r[2]])])].sort((a, b) => a - b);
  const ys = [...new Set([S0[1], T0[1], ...inf.flatMap((r) => [r[1], r[3]])])].sort((a, b) => a - b);
  // 2つの口の中ほどの線も候補にする（まっすぐな道がよく通る）
  const mx = (S0[0] + T0[0]) / 2, my = (S0[1] + T0[1]) / 2;
  if (!xs.includes(mx)) { xs.push(mx); xs.sort((a, b) => a - b); }
  if (!ys.includes(my)) { ys.push(my); ys.sort((a, b) => a - b); }
  // 先に引いた線のとなり（R_SPACE だけ離れた所）も通れるようにする
  const uh = used ? used.h : [], uv = used ? used.v : [];
  for (const [c] of uv) for (const v of [c - R_SPACE, c + R_SPACE]) if (!xs.includes(v)) xs.push(v);
  for (const [c] of uh) for (const v of [c - R_SPACE, c + R_SPACE]) if (!ys.includes(v)) ys.push(v);
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  const nx = xs.length, ny = ys.length;
  const rowB = ys.map((y) => inf.filter((r) => y > r[1] && y < r[3]));
  const colB = xs.map((x) => inf.filter((r) => x > r[0] && x < r[2]));
  const rowU = ys.map((y) => uh.filter((u) => Math.abs(u[0] - y) < 1)), colU = xs.map((x) => uv.filter((u) => Math.abs(u[0] - x) < 1));
  const over = (list?, a?, b?) => { let o = 0; for (const u of list) { const lo = Math.min(u[1], u[2]), hi = Math.max(u[1], u[2]); o += Math.max(0, Math.min(b, hi) - Math.max(a, lo)); } return o; };
  const freeH = (j?, a?, b?) => rowB[j].every((r) => Math.max(a, r[0]) >= Math.min(b, r[2]));
  const freeV = (i?, a?, b?) => colB[i].every((r) => Math.max(a, r[1]) >= Math.min(b, r[3]));
  const si = xs.indexOf(S0[0]), sj = ys.indexOf(S0[1]), ti = xs.indexOf(T0[0]), tj = ys.indexOf(T0[1]);
  const N = nx * ny * 4, g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const DI = [1, -1, 0, 0], DJ = [0, 0, 1, -1], REV = [1, 0, 3, 2];
  const st0 = (sj * nx + si) * 4 + d0; g[st0] = 0;
  const hh = (i?, j?) => Math.abs(xs[i] - T0[0]) + Math.abs(ys[j] - T0[1]);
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
      const ov = nd < 2 ? (rowU[j].length ? over(rowU[j], Math.min(xs[i], xs[i2]), Math.max(xs[i], xs[i2])) : 0) : colU[i].length ? over(colU[i], Math.min(ys[j], ys[j2]), Math.max(ys[j], ys[j2])) : 0;
      const s2 = (j2 * nx + i2) * 4 + nd, c = gs + Math.abs(xs[i2] - xs[i]) + Math.abs(ys[j2] - ys[j]) + (nd === d ? 0 : R_BEND) + ov * R_OVER;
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
// よけない簡単な直角の道（ドラッグ中や、道が見つからないとき）
export function elbow(P0?, sa?, P1?, sb?) {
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
export function spreadSegs(cl?, vert?) {
  const ax = vert ? 0 : 1;
  const n = cl.length, gap = 14, c = cl[0].c;
  cl.sort((u, v) => u.lo - v.lo);
  cl.forEach((s, i) => { const v = Math.max(s.min, Math.min(s.max, c + (i - (n - 1) / 2) * gap)); s.p[s.k][ax] = v; s.p[s.k + 1][ax] = v; });
}
export function nudge(routes?) {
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
export function planLinks(nodesOver?) {
  const nodeAt = (id?) => (nodesOver && nodesOver.has(id) ? nodesOver.get(id) : S.nodes.get(id));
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
    const fixed = (x?) => !!normSide(x.end === "a" ? x.p.l.a.s : x.p.l.b.s);
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    const score = (x?, s?) => { const o = x.end === "a" ? x.p.B : x.p.A, v = [o.x + o.w / 2 - cx, o.y + o.h / 2 - cy], l = Math.hypot(v[0], v[1]) || 1; return (DIRV[s][0] * v[0] + DIRV[s][1] * v[1]) / l; };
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
// ---------- 手で曲げた矢印（l.c）----------
//   線を区間ごとに見て、真ん中の区間の位置（横の区間なら y、縦の区間なら x）を順に l.c に持つ。最初と最後の区間は口の位置で決まる
//   図形を動かしても、口に近い区間がついてくるだけで、手で決めた区間はそのまま（ER図の線と同じ考え方）
export const isH = (s?) => s === "L" || s === "R";
export function manualOK(c?, sa?, sb?) { return Array.isArray(c) && c.length > 0 && c.every((v) => typeof v === "number" && isFinite(v)) && (c.length % 2 === 1) === (isH(sa) === isH(sb)); }
export function linesToPts(P0?, sa?, P1?, lines?) {
  const pts = [P0.slice()];
  for (let j = 0; j < lines.length - 1; j++) { const H = isH(sa) !== (j % 2 === 1); pts.push(H ? [lines[j + 1], lines[j]] : [lines[j], lines[j + 1]]); }
  pts.push(P1.slice());
  return pts;
}
export const manualLines = (P0?, sa?, P1?, sb?, c?) => [isH(sa) ? P0[1] : P0[0], ...c, isH(sb) ? P1[1] : P1[0]];
// 道（直角の点の並び）から、区間ごとの位置。最初の区間の向きが口と合わなければ null
export function ptsToLines(pts?, sa?) {
  const out = [];
  for (let j = 0; j < pts.length - 1; j++) {
    const a = pts[j], b = pts[j + 1], h = Math.abs(a[1] - b[1]) < 0.5, v = Math.abs(a[0] - b[0]) < 0.5;
    if (h && v) continue; // 長さ 0
    const H = h;
    if (out.length ? out[out.length - 1][0] === H : false) { continue; } // 同じ向きが続く（ないはず）
    out.push([H, H ? a[1] : a[0]]);
  }
  if (!out.length || out[0][0] !== isH(sa)) return null;
  return out.map((x) => x[1]);
}
export function computeRoutes(nodesOver?) {
  const plans = planLinks(nodesOver), out = new Map();
  ST.lastSides = new Map(plans.map((p) => [p.id, { sa: p.sa, sb: p.sb }]));
  // 手で曲げた矢印（ドラッグ中の形は ST.linkOver）
  const manual = new Map();
  for (const p of plans) {
    const c = (ST.linkOver && ST.linkOver.get(p.id)) || p.l.c;
    if (!manualOK(c, p.sa, p.sb)) continue;
    const P0 = portOf(p.A, p.sa, p.oa), P1 = portOf(p.B, p.sb, p.ob);
    manual.set(p.id, linesToPts(P0, p.sa, P1, manualLines(P0, p.sa, P1, p.sb, c)));
  }
  if (ST.linkOver && ST.linkOver.size && ST.RC.out.size) { // 線の区間をドラッグ中：ほかの線は前のまま（毎回すべて引き直すと重いので）
    for (const p of plans) { const m = manual.get(p.id) || ST.RC.out.get(p.id); if (m) out.set(p.id, m.map((q) => q.slice())); }
    ST.lastRoutes = out; return out;
  }
  const nodeAt = (id?) => (nodesOver && nodesOver.has(id) ? nodesOver.get(id) : S.nodes.get(id));
  const rects = [...S.nodes.keys()].map((id) => { const n = nodeAt(id); return [n.x, n.y, n.x + n.w, n.y + n.h, id]; });
  if (nodesOver && nodesOver.size) {
    // ドラッグ中：動いている図形につながる線だけ、簡単な道で引き直す
    for (const p of plans) {
      if (manual.has(p.id)) { out.set(p.id, manual.get(p.id)); continue; }
      const moved = nodesOver.has(p.l.a.t) || nodesOver.has(p.l.b.t);
      if (!moved && ST.RC.out.has(p.id)) { out.set(p.id, ST.RC.out.get(p.id).map((q) => q.slice())); continue; }
      out.set(p.id, elbow(portOf(p.A, p.sa, p.oa), p.sa, portOf(p.B, p.sb, p.ob), p.sb));
    }
    ST.lastRoutes = out; return out;
  }
  const key = rects.map((r) => r.slice(0, 4).join(",")).join(";") + "|" + plans.map((p) => p.id + p.sa + p.sb + p.oa + "," + p.ob + p.l.a.t + p.l.b.t + (manual.has(p.id) ? JSON.stringify(p.l.c) : "")).join(";");
  if (key !== ST.RC.key) {
    const res = new Map(), used = { h: [], v: [] };
    const addUsed = (pts?) => { for (let j = 0; j < pts.length - 1; j++) { const a = pts[j], b = pts[j + 1]; if (Math.abs(a[1] - b[1]) < 0.5 && Math.abs(a[0] - b[0]) >= 0.5) used.h.push([a[1], a[0], b[0]]); else if (Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) >= 0.5) used.v.push([a[0], a[1], b[1]]); } };
    for (const [, m] of manual) addUsed(m);
    for (const p of plans) {
      if (manual.has(p.id)) continue;
      const P0 = portOf(p.A, p.sa, p.oa), P1 = portOf(p.B, p.sb, p.ob);
      let r = null;
      for (const [M, st] of [[14, 22], [6, 12]]) {
        const S0 = [P0[0] + DIRV[p.sa][0] * st, P0[1] + DIRV[p.sa][1] * st], T0 = [P1[0] + DIRV[p.sb][0] * st, P1[1] + DIRV[p.sb][1] * st];
        const obs = rects.map((q) => q.slice(0, 4));
        const path = routeOne(obs, M, S0, DIRI[p.sa], T0, DIRI[OPP[p.sb]], used);
        if (path) { r = simplify([P0, ...path, P1]); break; }
      }
      r = r || elbow(P0, p.sa, P1, p.sb);
      res.set(p.id, r); addUsed(r);
    }
    nudge(res); // 自動の線だけ、同じ所を通るものを少し離す（手で曲げた線は動かさない）
    for (const [id, m] of manual) res.set(id, m);
    ST.RC = { key, out: res };
  }
  for (const p of plans) out.set(p.id, ST.RC.out.get(p.id).map((q) => q.slice()));
  ST.lastRoutes = out;
  return out;
}
// 角を丸めた道
export function roundPath(pts?, rad = 9) {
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
export function shorten(pts?, atEnd?, by?) {
  const p = pts.map((q) => q.slice());
  const [i, j] = atEnd ? [p.length - 1, p.length - 2] : [0, 1];
  const dx = p[j][0] - p[i][0], dy = p[j][1] - p[i][1], l = Math.hypot(dx, dy) || 1, s = Math.min(by, l - 1);
  p[i][0] += (dx / l) * s; p[i][1] += (dy / l) * s;
  return p;
}
export function arrowHead(g?, tip?, from?, color?, size = 11) {
  const dx = tip[0] - from[0], dy = tip[1] - from[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, w = size * 0.42;
  const bx = tip[0] - ux * size, by = tip[1] - uy * size;
  el("path", { class: "head", d: `M${tip[0]},${tip[1]}L${bx - uy * w},${by + ux * w}Q${tip[0] - ux * size * 0.72},${tip[1] - uy * size * 0.72} ${bx + uy * w},${by - ux * w}Z`, fill: color }, g);
}
// 線の長さの割合 f（0〜1）の所の点
export function pointAlong(pts?, f?) {
  const L = []; let tot = 0; for (let j = 0; j < pts.length - 1; j++) { const l = Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]); L.push(l); tot += l; }
  let d = Math.max(0, Math.min(1, f)) * tot;
  for (let j = 0; j < L.length; j++) { if (d <= L[j] || j === L.length - 1) { const t = L[j] ? Math.min(1, d / L[j]) : 0; return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t]; } d -= L[j]; }
  return pts[0].slice();
}
// 点 (x, y) にいちばん近い、線の上の所（長さの割合 0〜1）
export function fracAt(pts?, x?, y?) {
  let tot = 0, best = 0, bd = Infinity, acc = 0;
  for (let j = 0; j < pts.length - 1; j++) tot += Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
  for (let j = 0; j < pts.length - 1; j++) {
    const a = pts[j], b = pts[j + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (l * l))) : 0;
    const d = Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
    if (d < bd) { bd = d; best = acc + l * t; }
    acc += l;
  }
  return tot ? best / tot : 0.5;
}
export function midOf(pts?) { let best = 0, bl = -1; for (let j = 0; j < pts.length - 1; j++) { const l = Math.abs(pts[j + 1][0] - pts[j][0]) + Math.abs(pts[j + 1][1] - pts[j][1]); if (l > bl) { bl = l; best = j; } } const a = pts[best], b = pts[best + 1]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }

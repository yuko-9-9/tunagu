// 図の上での操作（選ぶ・動かす・大きさを変える・つなぐ・ダブルクリック）
import { F, KINDS, LINKS, ROOT, S, SEL, SHAPES, SIDES, ST, T, isGroup, isScreen, kind, selIds, selOne, stage, stickyFirst, svg, uid } from "./core";
import { setSel } from "./select";
import { DIRV, OPP, portOf } from "./shapes";
import { requestRender } from "./render";
import { fracAt, isH, manualOK, ptsToLines } from "./route";
import { applyView, toWorld } from "./view";
import { apply, putF, putL, putN, strip } from "./save";
import { addBeside, addNext, addShapeAt, devSize, makeNode, snap } from "./add";
import { commitEdit, startEdit } from "./textedit";
import { updateHint } from "./keys";
import { openUrl, renderPanel, toggleVote } from "./panel";
import { closeMenu } from "./arrange";

// ---------- 図の上での操作 ----------
export function hitInfo(target?) {
  const q = (s?) => (target && target.closest ? target.closest(s) : null);
  const vt = q("[data-vote]"); if (vt) return { t: "vote", id: vt.dataset.vote };
  const ub = q("[data-url]"); if (ub) return { t: "url", id: ub.dataset.url };
  const rb = q("[data-refgo]"); if (rb) return { t: "refgo", id: rb.dataset.refgo };
  const plus = q("[data-plus]"); if (plus) return { t: "plus", side: plus.dataset.plus };
  const rz = q("[data-resize]"); if (rz) return { t: "resize", id: rz.dataset.rid, corner: rz.dataset.resize };
  const frz = q("[data-fresize]"); if (frz) return { t: "fresize", id: frz.dataset.fresize };
  const sg = q("[data-seg]"); if (sg) return { t: "seg", id: sg.dataset.lid, j: +sg.dataset.seg };
  const ep = q("[data-endpt]"); if (ep) return { t: "endpt", id: ep.dataset.lid, end: ep.dataset.endpt };
  const port = q(".port"); const node = q(".node");
  if (port && node) return { t: "port", id: node.dataset.tid, side: port.dataset.port };
  if (node) return { t: "node", id: node.dataset.tid };
  const lb = q("[data-lab]"); if (lb) return { t: "lab", id: lb.dataset.lab };
  const lk = q("[data-eid]"); if (lk) return { t: "link", id: lk.dataset.eid };
  const fh = q(".frm .head, .frm .border"); if (fh) return { t: "frame", id: fh.closest(".frm").dataset.fid };
  return { t: "bg" };
}
export const nodeUnder = (cx?, cy?, except?) => { for (const n of ROOT.elementsFromPoint(cx, cy)) { const g = n.closest && n.closest<HTMLElement>(".node"); if (g && g.dataset.tid !== except && svg.contains(g)) return g.dataset.tid; } return null; };
export function nearestSide(n?, wx?, wy?) {
  let best = "T", bd = Infinity;
  for (const s of SIDES) { const [px, py] = portOf(n, s), d = Math.hypot(px - wx, py - wy); if (d < bd) { bd = d; best = s; } }
  return best;
}
// 枠（レーン・グループ）の中にある図形
export const insideFrame = (n?, f?) => { const cx = n.x + n.w / 2, cy = n.y + n.h / 2; return cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h; };
// 線の区間をつかんだとき：口につながる区間（または1本のまっすぐな線）なら、口の近くに折れ曲がりを2つ足してから動かす
export function startSegDrag(d?) {
  const L = d.lines, m = L ? L.length : 0; if (!m) { d.lines = null; return; }
  const stubA = isH(d.sa) ? d.P0[0] + 36 * DIRV[d.sa][0] : d.P0[1] + 36 * DIRV[d.sa][1];
  const stubB = isH(d.sb) ? d.P1[0] + 36 * DIRV[d.sb][0] : d.P1[1] + 36 * DIRV[d.sb][1];
  if (m === 1) { d.lines = [L[0], stubA, L[0], stubB, L[0]]; d.k = 2; }
  else if (d.j === 0) { d.lines = [L[0], stubA, L[0], ...L.slice(1)]; d.k = 2; }
  else if (d.j >= m - 1) { d.lines = [...L.slice(0, -1), L[m - 1], stubB, L[m - 1]]; d.k = m - 1; }
  else { d.lines = L.slice(); d.k = d.j; }
}
export function startPan(ev?, clickClears?) { ST.drag = { kind: "pan", sx: ev.clientX, sy: ev.clientY, vx: ST.view.x, vy: ST.view.y, moved: false, clickClears }; stage.classList.add("panning"); try { svg.setPointerCapture(ev.pointerId); } catch (_) {} }
export function endDrag(ev?) {
  const d = ST.drag; ST.drag = null; stage.classList.remove("panning", "linking"); updateHint();
  if (!d) return;
  const [wx, wy] = toWorld(ev);
  if (d.kind === "pan") { if (!d.moved && d.clickClears && SEL.size) setSel([]); return; }
  if (d.kind === "box") { renderPanel(true); requestRender(); return; }
  if (d.kind === "plus") { if (!d.id) return; const pn = S.nodes.get(d.id); if (stickyFirst() && pn && pn.shape === "sticky") addBeside(d.id, d.side); else addNext(d.id, d.side); return; }
  if (d.kind === "move") {
    ST.nodesOver = null;
    if (!d.moved) { if (!(ev.shiftKey || ev.metaKey) && SEL.size > 1) setSel([d.key]); requestRender(); return; }
    const [dx, dy] = d.d || [0, 0];
    if (!dx && !dy) { requestRender(); return; }
    const ch = d.nIds.map((id) => { const o = d.origN.get(id); return putN(id, { ...o, x: o.x + dx, y: o.y + dy }); }).concat(d.fIds.map((id) => { const o = d.origF.get(id); return putF(id, { ...o, x: o.x + dx, y: o.y + dy }); }));
    apply(growFrames(ch)); return;
  }
  if (d.kind === "resize") { ST.nodesOver = null; if (d.moved) { const n = { ...strip(d.orig) }, last = toWorld(ev); const fin: any = computeResize(d, last, ev); if (n.shape === "text") fin.fixw = true; apply(growFrames([putN(d.id, { ...n, ...fin })])); } else requestRender(); return; }
  if (d.kind === "fresize") { const f = d.framesOver.get(d.id); d.framesOver = null; if (f) apply([putF(d.id, f)]); else requestRender(); return; }
  if (d.kind === "link") {
    if (!d.moved) { setSel(["n:" + d.from]); return; }
    const t = d.target;
    if (t && t !== d.from) { const tn = T(t); apply([putL(uid("l"), { a: { t: d.from, s: d.side }, b: { t, s: nearestSide(tn, wx, wy) }, arrow: "end" })]); setSel(["n:" + t]); }
    else if (!t) {
      // 何もない所で離した：そこに新しい図形を足してつなぐ
      const A = T(d.from); let shape = A && A.shape !== "decision" && A.shape !== "terminal" && SHAPES[A.shape] && !["sticky", "text", "circle", "icon", "image"].includes(A.shape) ? A.shape : "process";
      if (stickyFirst() && A && A.shape === "sticky") shape = "sticky";
      if (isScreen() && A && ["screen", "modal", "terminal", "decision", "person"].includes(A.shape)) shape = "screen";
      const sh = (A.shape === shape && devSize(shape, A.dev)) || SHAPES[shape], nid = uid("n"), side = OPP[d.side];
      let cx = wx, cy = wy; const v = DIRV[side]; cx -= (v[0] * sh.w) / 2; cy -= (v[1] * sh.h) / 2;
      const link: any = { a: { t: d.from, s: d.side }, b: { t: nid, s: side }, arrow: "end" };
      if (A && A.shape === "decision") { const outs = [...S.links.values()].filter((l) => l.a.t === d.from).length; if (outs === 0) link.label = "はい"; else if (outs === 1) link.label = "いいえ"; }
      apply([putN(nid, makeNode(shape, cx, cy, shape === A.shape ? { color: A.color, ...(A.dev ? { dev: A.dev } : {}) } : {})), putL(uid("l"), link)]);
      setSel(["n:" + nid]); setTimeout(() => startEdit("n", nid), 30);
    } else requestRender();
    return;
  }
  if (d.kind === "seg") { // 線の区間を動かした：形（l.c）と、今の口の辺を残す
    const c = ST.linkOver && ST.linkOver.get(d.id), l = S.links.get(d.id); ST.linkOver = null;
    if (d.moved && c && l && manualOK(c, d.sa, d.sb)) apply([putL(d.id, { ...l, a: { ...l.a, s: d.sa }, b: { ...l.b, s: d.sb }, c })]); else requestRender();
    return;
  }
  if (d.kind === "lab") { // 文言を線にそって動かした：位置（線の長さの割合 l.lt）を残す
    const o = ST.labOver, l = S.links.get(d.id); ST.labOver = null;
    if (d.moved && o && l) apply([putL(d.id, { ...l, lt: o.lt })]); else requestRender();
    return;
  }
  if (d.kind === "endpt") {
    const t = d.target, l = S.links.get(d.id);
    if (t && l && d.moved) { const tn = T(t), nl = { ...l, [d.end]: { t, s: nearestSide(tn, wx, wy) } }; delete nl.c; apply([putL(d.id, nl)]); } // つなぎ直したら、手で曲げた形はやめる
    else requestRender();
  }
}
export function computeResize(d, [wx, wy]: any, ev?) {
  const o = d.orig, c = d.corner; let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
  const px = ev.altKey ? wx : snap(wx), py = ev.altKey ? wy : snap(wy);
  const ico = o.shape === "icon", mw = ico ? 16 : 40, mh = ico ? 16 : 28; // アイコンは小さくもできる
  if (c.includes("w")) x0 = Math.min(px, x1 - mw); else x1 = Math.max(px, x0 + mw);
  if (c.includes("n")) y0 = Math.min(py, y1 - mh); else y1 = Math.max(py, y0 + mh);
  if ((o.shape === "image" || ico) && !ev.shiftKey) { // 画像・アイコン：縦横の比率を保つ（⇧ を押していると自由に）
    const r = o.w / o.h; let w = x1 - x0, h = y1 - y0;
    if (w / h > r) w = h * r; else h = w / r;
    if (c.includes("w")) x0 = x1 - w; else x1 = x0 + w; if (c.includes("n")) y0 = y1 - h; else y1 = y0 + h;
  } else if (o.shape === "circle" || (ev.shiftKey && o.shape !== "image" && !ico)) { const s = Math.max(x1 - x0, y1 - y0); if (c.includes("w")) x0 = x1 - s; else x1 = x0 + s; if (c.includes("n")) y0 = y1 - s; else y1 = y0 + s; }
  return { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
}
// 図形が枠の線にかかったら、枠を広げて包む（同じ操作に入るので ⌘Z 1回で戻る）
export function growFrames(changes?) {
  const out = changes.slice(), grown = new Map();
  for (const c of changes) {
    if (c.coll !== "nodes" || !c.data) continue;
    const n = c.data;
    for (const [fid, f0] of S.frames) {
      if (!isGroup(f0)) continue; // レーンは広げない（となりのレーンと重なるので、大きさは手で変える）
      if (changes.some((x) => x.coll === "frames" && x.id === fid)) continue;
      const f = grown.get(fid) || f0;
      if (!insideFrame(n, f)) continue;
      const pad = isGroup(f) ? 20 : 24, head = isGroup(f) ? 30 : 44;
      const x0 = Math.min(f.x, n.x - (isGroup(f) || f.dir === "v" ? pad : pad + head)), y0 = Math.min(f.y, n.y - (isGroup(f) ? head : f.dir === "v" ? pad + head : pad));
      const x1 = Math.max(f.x + f.w, n.x + n.w + pad), y1 = Math.max(f.y + f.h, n.y + n.h + pad);
      if (x0 !== f.x || y0 !== f.y || x1 !== f.x + f.w || y1 !== f.y + f.h) grown.set(fid, { ...f, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }
  for (const [fid, f] of grown) out.push(putF(fid, f));
  return out;
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  svg.addEventListener("pointerdown", (ev) => {
    if (ST.editing) commitEdit();
    closeMenu();
    const [wx, wy] = toWorld(ev);
    if (ev.button === 1 || ev.button === 2 || ST.spaceDown) { if (ev.button === 2) return; startPan(ev); return; }
    if (ev.button !== 0) return;
    const h = hitInfo((ev.target as HTMLElement));
    if (h.t === "vote") { toggleVote(h.id); return; }
    if (h.t === "url") { openUrl(h.id); return; }
    if (h.t === "refgo") { const refs = LINKS ? LINKS.clean((S.nodes.get(h.id) || {}).refs) : []; if (refs.length === 1) LINKS.go(refs[0].b, refs[0].t); else setSel(["n:" + h.id]); return; }
    try { svg.setPointerCapture(ev.pointerId); } catch (_) {}
    if (!ST.canWrite && h.t !== "bg" && h.t !== "node" && h.t !== "link" && h.t !== "lab" && h.t !== "frame") return;
    if (h.t === "seg") { const pts = ST.lastRoutes.get(h.id), sd = ST.lastSides.get(h.id); if (pts && sd) ST.drag = { kind: "seg", id: h.id, j: h.j, sa: sd.sa, sb: sd.sb, P0: pts[0].slice(), P1: pts[pts.length - 1].slice(), lines: ptsToLines(pts, sd.sa), sx: ev.clientX, sy: ev.clientY, moved: false }; return; }
    if (h.t === "lab") { if (!(SEL.size === 1 && SEL.has("l:" + h.id))) setSel(["l:" + h.id]); if (ST.canWrite) ST.drag = { kind: "lab", id: h.id, sx: ev.clientX, sy: ev.clientY, moved: false }; return; }
    if (h.t === "plus") { const one = selOne(); ST.drag = { kind: "plus", side: h.side, id: one && one.slice(2), sx: ev.clientX, sy: ev.clientY }; return; }
    if (h.t === "resize" && ST.canWrite) { const n = T(h.id); ST.drag = { kind: "resize", id: h.id, corner: h.corner, start: [wx, wy], orig: n }; return; }
    if (h.t === "fresize" && ST.canWrite) { const f = F(h.id); ST.drag = { kind: "fresize", id: h.id, start: [wx, wy], orig: f, framesOver: new Map() }; return; }
    if (h.t === "endpt" && ST.canWrite) { ST.drag = { kind: "endpt", id: h.id, end: h.end, sx: ev.clientX, sy: ev.clientY, ghost: null }; stage.classList.add("linking"); return; }
    if (h.t === "port" && ST.canWrite) {
      const n = T(h.id); ST.drag = { kind: "link", from: h.id, side: h.side, sx: ev.clientX, sy: ev.clientY, moved: false, ghost: [portOf(n, h.side), [wx, wy]] };
      stage.classList.add("linking"); updateHint(); return;
    }
    if (h.t === "node" || h.t === "frame") {
      const key = (h.t === "node" ? "n:" : "f:") + h.id;
      if (ev.shiftKey || ev.metaKey) { const s = new Set(SEL); s.has(key) ? s.delete(key) : s.add(key); setSel([...s]); }
      else if (!SEL.has(key)) setSel([key]);
      if (!ST.canWrite) return;
      // 動かすもの：選んだ図形と、選んだ枠の中の図形
      const nIds = new Set(selIds("n")), fIds = selIds("f");
      for (const fid of fIds) { const f = F(fid); for (const [nid, n] of S.nodes) if (insideFrame(n, f)) nIds.add(nid); if (!isGroup(f)) for (const [gid, g] of S.frames) if (isGroup(g) && gid !== fid && insideFrame(g, f)) fIds.includes(gid) || fIds.push(gid); }
      ST.drag = { kind: "move", key, start: [wx, wy], sx: ev.clientX, sy: ev.clientY, moved: false, nIds: [...nIds], fIds, origN: new Map([...nIds].map((id) => [id, { ...S.nodes.get(id) }])), origF: new Map(fIds.map((id) => [id, { ...S.frames.get(id) }])), framesOver: new Map(), alt: ev.altKey };
      return;
    }
    if (h.t === "link") { setSel([(ev.shiftKey ? [...SEL] : []), "l:" + h.id].flat()); return; }
    // 何もない所：⇧ か ⌘ を押しながらなら囲んで選ぶ、そうでなければ図を動かす
    if (ev.shiftKey || ev.metaKey) { ST.drag = { kind: "box", start: [wx, wy], now: [wx, wy], base: new Set(SEL) }; return; }
    startPan(ev, true);
  });
  svg.addEventListener("pointermove", (ev) => {
    if (!ST.drag) { return; }
    const [wx, wy] = toWorld(ev);
    if (ST.drag.kind === "pan") { const dx = ev.clientX - ST.drag.sx, dy = ev.clientY - ST.drag.sy; if (Math.hypot(dx, dy) > 3) ST.drag.moved = true; ST.view.x = ST.drag.vx + dx; ST.view.y = ST.drag.vy + dy; applyView(); return; }
    if (ST.drag.kind === "box") { ST.drag.now = [wx, wy]; const [x0, y0] = ST.drag.start, x1 = Math.max(x0, wx), y1 = Math.max(y0, wy), xa = Math.min(x0, wx), ya = Math.min(y0, wy); const s = new Set<string>(ST.drag.base); for (const [id, n] of S.nodes) if (n.x + n.w / 2 >= xa && n.x + n.w / 2 <= x1 && n.y + n.h / 2 >= ya && n.y + n.h / 2 <= y1) s.add("n:" + id); for (const [id, f] of S.frames) if (f.x >= xa && f.x + f.w <= x1 && f.y >= ya && f.y + f.h <= y1) s.add("f:" + id); SEL.clear(); s.forEach((k) => SEL.add(k)); ST.sel = SEL.size ? { size: SEL.size } : null; requestRender(); return; }
    if (ST.drag.kind === "move") {
      if (!ST.drag.moved && Math.hypot(ev.clientX - ST.drag.sx, ev.clientY - ST.drag.sy) < 3) return;
      ST.drag.moved = true;
      let dx = wx - ST.drag.start[0], dy = wy - ST.drag.start[1];
      ST.drag.guides = [];
      const first = ST.drag.nIds.length ? ST.drag.origN.get(ST.drag.nIds[0]) : ST.drag.origF.get(ST.drag.fIds[0]);
      if (first && !ev.altKey) {
        if (ST.drag.nIds.length === 1 && !ST.drag.fIds.length) {
          // 1つだけ動かすとき：ほかの図形のまん中にそろえる（ピンクの線）
          const n = first, cx = n.x + dx + n.w / 2, cy = n.y + dy + n.h / 2, th = 6 / ST.view.k;
          let bx = null, by = null;
          for (const [id, o] of S.nodes) { if (id === ST.drag.nIds[0]) continue; const ox = o.x + o.w / 2, oy = o.y + o.h / 2; if (Math.abs(ox - cx) < th && (bx == null || Math.abs(ox - cx) < Math.abs(bx.v - cx))) bx = { v: ox, o }; if (Math.abs(oy - cy) < th && (by == null || Math.abs(oy - cy) < Math.abs(by.v - cy))) by = { v: oy, o }; }
          if (bx) { dx += bx.v - cx; ST.drag.guides.push(`M${bx.v},${Math.min(bx.o.y, n.y + dy) - 20}V${Math.max(bx.o.y + bx.o.h, n.y + dy + n.h) + 20}`); } else dx = snap(n.x + dx) - n.x;
          if (by) { dy += by.v - cy; ST.drag.guides.push(`M${Math.min(by.o.x, n.x + dx) - 20},${by.v}H${Math.max(by.o.x + by.o.w, n.x + dx + n.w) + 20}`); } else dy = snap(n.y + dy) - n.y;
        } else { dx = snap(first.x + dx) - first.x; dy = snap(first.y + dy) - first.y; }
      }
      ST.nodesOver = new Map(ST.drag.nIds.map((id) => { const o = ST.drag.origN.get(id); return [id, { ...o, x: o.x + dx, y: o.y + dy }]; }));
      ST.drag.framesOver = new Map(ST.drag.fIds.map((id) => { const o = ST.drag.origF.get(id); return [id, { ...o, x: o.x + dx, y: o.y + dy }]; }));
      ST.drag.d = [dx, dy];
      requestRender(); return;
    }
    if (ST.drag.kind === "resize") {
      ST.nodesOver = new Map([[ST.drag.id, { ...strip(ST.drag.orig), ...computeResize(ST.drag, [wx, wy], ev) }]]); ST.drag.moved = true;
      requestRender(); return;
    }
    if (ST.drag.kind === "fresize") {
      const o = ST.drag.orig; ST.drag.framesOver = new Map([[ST.drag.id, { ...strip(o), w: Math.max(isGroup(o) ? 120 : 160, snap(wx) - o.x), h: Math.max(isGroup(o) ? 80 : 100, snap(wy) - o.y) }]]); ST.drag.moved = true;
      requestRender(); return;
    }
    if (ST.drag.kind === "seg") {
      const d = ST.drag;
      if (!d.moved) { if (Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 3) return; d.moved = true; startSegDrag(d); if (!d.lines) { ST.drag = null; return; } }
      const H = isH(d.sa) !== (d.k % 2 === 1);
      let v = Math.round(H ? wy : wx);
      for (const n of [d.lines[d.k - 2], d.lines[d.k + 2]]) if (typeof n === "number" && Math.abs(n - v) * ST.view.k < 8) v = n; // となりの区間とそろえる
      d.lines[d.k] = v;
      ST.linkOver = new Map([[d.id, d.lines.slice(1, -1)]]);
      requestRender(); return;
    }
    if (ST.drag.kind === "lab") {
      if (!ST.drag.moved) { if (Math.hypot(ev.clientX - ST.drag.sx, ev.clientY - ST.drag.sy) < 3) return; ST.drag.moved = true; }
      const pts = ST.lastRoutes.get(ST.drag.id); if (!pts) return;
      ST.labOver = { id: ST.drag.id, lt: Math.round(fracAt(pts, wx, wy) * 1000) / 1000 };
      requestRender(); return;
    }
    if (ST.drag.kind === "link" || ST.drag.kind === "endpt") {
      if (Math.hypot(ev.clientX - ST.drag.sx, ev.clientY - ST.drag.sy) > 6) ST.drag.moved = true;
      const except = ST.drag.kind === "link" ? null : null;
      const t = nodeUnder(ev.clientX, ev.clientY, except);
      ST.drag.target = t;
      let from;
      if (ST.drag.kind === "link") from = portOf(T(ST.drag.from), ST.drag.side);
      else { const l = S.links.get(ST.drag.id), pts = ST.lastRoutes.get(ST.drag.id); from = ST.drag.end === "a" ? pts[pts.length - 1] : pts[0]; if (!l) return; }
      const tn = t ? T(t) : null;
      ST.drag.ghost = [from, tn ? portOf(tn, nearestSide(tn, wx, wy)) : [wx, wy]];
      requestRender(); return;
    }
    if (ST.drag.kind === "plus") { if (Math.hypot(ev.clientX - ST.drag.sx, ev.clientY - ST.drag.sy) > 6) { const n = T(ST.drag.id); if (n) { ST.drag = { kind: "link", from: ST.drag.id, side: ST.drag.side, sx: ST.drag.sx, sy: ST.drag.sy, moved: true, ghost: [portOf(n, ST.drag.side), [wx, wy]] }; stage.classList.add("linking"); } } }
  });
  svg.addEventListener("pointerup", (ev) => endDrag(ev));
  svg.addEventListener("pointercancel", () => { ST.drag = null; ST.nodesOver = null; ST.linkOver = null; ST.labOver = null; stage.classList.remove("panning", "linking"); requestRender(); });
  svg.addEventListener("dblclick", (ev) => {
    if (!ST.canWrite) return;
    // 1回目のクリックで選ぶと描き直すので、(ev.target as HTMLElement) は消えていることがある → 今その場所にあるもので決める
    const h = hitInfo(ROOT.elementFromPoint(ev.clientX, ev.clientY));
    if (h.t === "node") return startEdit("n", h.id);
    if (h.t === "link" || h.t === "lab") { setSel(["l:" + h.id]); return startEdit("l", h.id); }
    if (h.t === "frame") { setSel(["f:" + h.id]); return startEdit("f", h.id); }
    if (h.t === "bg") { const [wx, wy] = toWorld(ev); addShapeAt(KINDS[kind()].dbl, wx, wy); }
  });
  svg.addEventListener("contextmenu", (ev) => ev.preventDefault());
}

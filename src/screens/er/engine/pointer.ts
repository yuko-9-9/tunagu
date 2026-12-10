// 図の上での操作（選ぶ・動かす・大きさ・つなぐ・線を曲げる）とキーボード
import { $, APP_VIEW, END_SYM, END_TEXT, F, H, S, ST, T, clone, esc, inMulti, num, overE, overF, overT, panel, rowName, stage, svg, tip, uid } from "./core";
import { edgeInSchema } from "./schema";
import { W, isGroup, manualC, normalizeL, pathToL, requestRender, sideOf } from "./render";
import { commitNoteEdit, overN, putNote, startNoteEdit } from "./notes";
import { rectOf, snapBox, snapGuides } from "./snap";
import { applyView, toWorld } from "./view";
import { apply, setStatus, undo } from "./save";
import { deleteSelection, putEdge, putFrame, putTable } from "./edit";
import { renderPanel, select, tabState } from "./panel";

// ---------- pointer interactions ----------
export function framesMembers(f?) { return [...S.tables.keys()].map((id) => T(id)).filter((t) => { const cx = t.x + W(t) / 2, cy = t.y + H(t) / 2; return cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h; }).map((t) => t.id); }
export function frameAct(fid?, pt?) {
  const f = F(fid), mem = framesMembers(f), ms = new Set(mem);
  const inner = [...S.edges].filter(([, e]) => ms.has(e.a.t) && ms.has(e.b.t) && manualC(e) && e.c.length).map(([id, e]) => [id, e.c.slice()]);
  const subs = [...S.frames.keys()].filter((k) => k !== fid).map((k) => [k, F(k)]).filter(([, g]) => g.x >= f.x - 0.5 && g.y >= f.y - 0.5 && g.x + g.w <= f.x + f.w + 0.5 && g.y + g.h <= f.y + f.h + 0.5).map(([k, g]) => [k, g.x, g.y]);
  const notes = [...S.notes].filter(([, n]) => { const cx = n.x + n.w / 2, cy = n.y + n.h / 2; return cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h; }).map(([id, n]) => [id, n.x, n.y]); // 中の付箋も一緒に動かす
  return { type: "frame", id: fid, start: pt, orig: { x: f.x, y: f.y }, members: mem.map((id) => [id, S.tables.get(id).x, S.tables.get(id).y]), inner, subs, notes, moved: false };
}
// いくつも選ぶ：今選んでいるもの（ひとつでも）を "t:"・"n:"・"f:" のキーで
export function selKeys(): Set<string> {
  if (ST.sel?.type === "multi") return new Set(ST.multi);
  const p = { table: "t:", note: "n:", frame: "f:" }[ST.sel?.type];
  return new Set(p ? [p + ST.sel.id] : []);
}
// キーの集まりを選ぶ（0個：選ばない、1個：ふつうに選ぶ、2個以上：いくつも）
export function selectKeys(ks?: Set<string>) {
  const arr = [...ks];
  if (!arr.length) return select(null);
  if (arr.length === 1) { const k = arr[0]; return select({ type: { t: "table", n: "note", f: "frame" }[k[0]], id: k.slice(2) }); }
  ST.sel = { type: "multi" }; ST.multi = new Set(arr); ST.stkPal = false; ST.stkDel = false;
  requestRender(); renderPanel(true);
}
// いくつも選んだものをまとめて動かす。枠・グループは中の表・付箋・枠も一緒、両端とも動く線の手で曲げた形もずらす
export function multiAct(pt?, key?) {
  const tset = new Set<string>(), nset = new Set<string>(), fset = new Set<string>();
  for (const k of ST.multi) { const id = k.slice(2); if (k[0] === "t") tset.add(id); else if (k[0] === "n") nset.add(id); else if (k[0] === "f") fset.add(id); }
  for (const fid of [...fset]) { if (!S.frames.has(fid)) continue; const fa = frameAct(fid, pt); for (const [id] of fa.members) tset.add(id); for (const [id] of fa.subs) fset.add(id); for (const [id] of fa.notes) nset.add(id); }
  const pos = (m?, ids?) => [...ids].filter((id) => m.has(id)).map((id) => [id, m.get(id).x, m.get(id).y]);
  const inner = [...S.edges].filter(([, e]) => tset.has(e.a.t) && tset.has(e.b.t) && manualC(e) && e.c.length).map(([id, e]) => [id, e.c.slice()]);
  return { type: "multi", key, start: pt, tables: pos(S.tables, tset), notes: pos(S.notes, nset), frames: pos(S.frames, fset), inner, moved: false };
}
export function endAct(ev?) {
  if (!ST.act) return;
  const a = ST.act; ST.act = null;
  stage.classList.remove("panning");
  try { svg.releasePointerCapture(ev.pointerId); } catch (_) {}
  if (a.type === "table") {
    if (a.moved && overT.has(a.id)) { const o = overT.get(a.id); overT.clear(); apply([putTable(a.id, { ...clone(S.tables.get(a.id)), x: o.x, y: o.y })]); }
    if (!ST.sel || ST.sel.type !== "table" || ST.sel.id !== a.id) select({ type: "table", id: a.id }); else requestRender();
  } else if (a.type === "frame") {
    if (a.moved && overF.has(a.id)) {
      const o = overF.get(a.id);
      const ch = [putFrame(a.id, { ...clone(S.frames.get(a.id)), x: o.x, y: o.y })];
      for (const [id] of a.members) { const p = overT.get(id); if (p) ch.push(putTable(id, { ...clone(S.tables.get(id)), x: p.x, y: p.y })); }
      for (const [id] of a.inner) { const o = overE.get(id); if (o) ch.push(putEdge(id, { ...clone(S.edges.get(id)), c: o.c })); }
      for (const [id] of a.subs || []) { const o = overF.get(id); if (o) ch.push(putFrame(id, { ...clone(S.frames.get(id)), x: o.x, y: o.y })); }
      for (const [id] of a.notes || []) { const o = overN.get(id); if (o && S.notes.has(id)) ch.push(putNote(id, { ...clone(S.notes.get(id)), x: o.x, y: o.y })); }
      overF.clear(); overT.clear(); overE.clear(); overN.clear(); apply(ch);
    }
    select({ type: "frame", id: a.id });
  } else if (a.type === "fresize") {
    const o = overF.get(a.id); overF.clear();
    if (o && a.moved) apply([putFrame(a.id, { ...clone(S.frames.get(a.id)), x: o.x, y: o.y, w: o.w, h: o.h })]); else requestRender();
  } else if (a.type === "seg") {
    overE.clear();
    if (a.moved) { const e = clone(S.edges.get(a.id)); delete e.route; delete e.mx; e.c = normalizeL(a.L.slice()).slice(1, -1); apply([putEdge(a.id, e)]); }
    else requestRender();
  } else if (a.type === "connect") {
    const hit = document.elementFromPoint(ev.clientX, ev.clientY);
    const tb = hit && hit.closest && hit.closest<HTMLElement>("[data-tid]"), row = hit && hit.closest && hit.closest<HTMLElement>("[data-rid]");
    requestRender();
    if (tb) {
      const to = { t: tb.dataset.tid, r: row ? row.dataset.rid : null };
      if (!(to.t === a.from.t && to.r === a.from.r)) {
        const id = uid("e_");
        apply([putEdge(id, { a: { t: a.from.t, r: a.from.r }, b: to, ea: "one", eb: "zeroOrMany" })]);
        select({ type: "edge", id });
      }
    }
  } else if (a.type === "note") {
    const o = overN.get(a.id); overN.clear();
    if (a.moved && o && S.notes.has(a.id)) apply([putNote(a.id, { ...clone(S.notes.get(a.id)), x: o.x, y: o.y })]);
    if (!ST.sel || ST.sel.type !== "note" || ST.sel.id !== a.id) select({ type: "note", id: a.id }); else requestRender();
  } else if (a.type === "nresize") {
    const o = overN.get(a.id); overN.clear();
    if (o && a.moved && S.notes.has(a.id)) apply([putNote(a.id, { ...clone(S.notes.get(a.id)), ...o })]); else requestRender();
  } else if (a.type === "multi") {
    if (a.moved) {
      const ch = [];
      for (const [id] of a.tables) { const p = overT.get(id); if (p) ch.push(putTable(id, { ...clone(S.tables.get(id)), x: p.x, y: p.y })); }
      for (const [id] of a.frames) { const p = overF.get(id); if (p) ch.push(putFrame(id, { ...clone(S.frames.get(id)), x: p.x, y: p.y })); }
      for (const [id] of a.notes) { const p = overN.get(id); if (p && S.notes.has(id)) ch.push(putNote(id, { ...clone(S.notes.get(id)), x: p.x, y: p.y })); }
      for (const [id] of a.inner) { const o = overE.get(id); if (o) ch.push(putEdge(id, { ...clone(S.edges.get(id)), c: o.c })); }
      overT.clear(); overF.clear(); overN.clear(); overE.clear(); apply(ch);
    } else if (a.key && !a.mod) selectKeys(new Set([a.key])); // 動かさずに押しただけ（⇧・⌘ なし）：それだけを選ぶ
    else requestRender();
  } else if (a.type === "box") { if (a.now) selectKeys(new Set(ST.multi)); else requestRender(); } // 動かさずに押しただけなら、選んでいるものはそのまま
  else if (a.type === "edge") select({ type: "edge", id: a.id });
  else if (a.type === "pan" && !a.moved) select(null);
}
export function edgeSides(id?, pts?) {
  const e = S.edges.get(id), A = T(e.a.t), B = T(e.b.t);
  return { da: sideOf(pts[0][0], A) === "R" ? 1 : -1, db: sideOf(pts[pts.length - 1][0], B) === "R" ? 1 : -1 };
}
export function startSeg(a?, pt?) {
  const pts = ST.lastRoutes.get(a.id); if (!pts || pts.length < 2) return false;
  const L = pathToL(pts), m = pts.length - 1, { da, db } = edgeSides(a.id, pts);
  const xa = pts[0][0], xb = pts[m][0], ya = pts[0][1], yb = pts[m][1], Y = Math.round(pt[1]);
  if (m === 1) { a.L = [ya, xa + 36 * da, Y, xb + 36 * db, yb]; a.k = 2; }          // まっすぐな線: 2か所で折る
  else if (a.j === 0) { a.L = [ya, xa + 36 * da, Y, ...L.slice(1)]; a.k = 2; }        // 始点側の区間: 折れ点が2つ増える
  else if (a.j === m - 1) { a.L = [...L.slice(0, -1), Y, xb + 36 * db, yb]; a.k = a.L.length - 3; } // 終点側の区間
  else { a.L = L.slice(); a.k = a.j; }
  return true;
}
export function splitAt(id?, pt?) {
  const pts = ST.lastRoutes.get(id); if (!pts || pts.length < 2 || !ST.canWrite) return;
  let best = 0, bd = Infinity;
  for (let j = 0; j < pts.length - 1; j++) {
    const [a, b] = [pts[j], pts[j + 1]];
    const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * (b[0] - a[0]) + (pt[1] - a[1]) * (b[1] - a[1])) / (((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) || 1)));
    const d = Math.hypot(pt[0] - (a[0] + t * (b[0] - a[0])), pt[1] - (a[1] + t * (b[1] - a[1])));
    if (d < bd) { bd = d; best = j; }
  }
  const m = pts.length - 1, L = pathToL(pts), yb = pts[m][1];
  const [a, b] = [pts[best], pts[best + 1]], horiz = best % 2 === 0;
  const s = Math.sign(horiz ? b[0] - a[0] : b[1] - a[1]) || 1, p = Math.round(horiz ? pt[0] : pt[1]), v = L[best];
  let full;
  if (m === 1) full = [v, p - 20 * s, v, p + 20 * s, yb];
  else full = [...L.slice(0, best), v, p - 20 * s, v, p + 20 * s, v, ...L.slice(best + 1)];
  const e = clone(S.edges.get(id)); delete e.route; delete e.mx; e.c = full.slice(1, -1);
  apply([putEdge(id, e)]);
  select({ type: "edge", id });
}
// 枠を中身（表。大枠なら中のグループも）にちょうど合わせる
export function fitFrame(id?) {
  const f0 = S.frames.get(id); if (!f0 || !ST.canWrite) return false;
  const rs = framesMembers(F(id)).map((m) => { const t = T(m); return [t.x, t.y, t.x + W(t), t.y + H(t)]; });
  if (!isGroup(f0)) for (const k of S.frames.keys()) {
    if (k === id) continue; const g = F(k);
    if (isGroup(g) && g.x >= f0.x - 0.5 && g.y >= f0.y - 0.5 && g.x + g.w <= f0.x + f0.w + 0.5 && g.y + g.h <= f0.y + f0.h + 0.5) rs.push([g.x, g.y, g.x + g.w, g.y + g.h]);
  }
  if (!rs.length) { setStatus("idle", "中に表がないので、大きさを合わせられません"); return false; }
  const x0 = Math.min(...rs.map((r) => r[0])), y0 = Math.min(...rs.map((r) => r[1])), x1 = Math.max(...rs.map((r) => r[2])), y1 = Math.max(...rs.map((r) => r[3]));
  const [pl, pt, pb] = isGroup(f0) ? [40, 64, 40] : [64, 110, 64];
  const d = { ...clone(f0), x: Math.round(x0 - pl), y: Math.round(y0 - pt), w: Math.round(x1 - x0 + pl * 2), h: Math.round(y1 - y0 + pt + pb) };
  if (d.x === f0.x && d.y === f0.y && d.w === f0.w && d.h === f0.h) return false;
  apply([putFrame(id, d)]);
  return true;
}
export function edgeHover(ev?) {
  const eg = (ev.target as HTMLElement).closest && (ev.target as HTMLElement).closest<HTMLElement>(".hit");
  if (!eg) { tip.style.display = "none"; return; }
  const e = S.edges.get(eg.dataset.eid); if (!e) return;
  const A = S.tables.get(e.a.t), B = S.tables.get(e.b.t); if (!A || !B) return;
  const an = rowName(A, e.a.r), bn = rowName(B, e.b.r);
  const c = (s?) => `<code>${esc(s)}</code>`;
  tip.innerHTML = `${c(A.name + (an ? "." + an : ""))} ${END_SYM[e.ea || "none"]}―${END_SYM[e.eb || "none"]} ${c(B.name + (bn ? "." + bn : ""))}<br>${c(A.name)} 1件に ${c(B.name)} は${END_TEXT[e.eb || "none"]}／${c(B.name)} 1件に ${c(A.name)} は${END_TEXT[e.ea || "none"]}${(!ST.HAS_SCH || edgeInSchema(e)) ? "" : "<br>schema にない線"}`;
  const r = stage.getBoundingClientRect();
  tip.style.display = "block";
  tip.style.left = Math.min(ev.clientX - r.left + 14, r.width - tip.offsetWidth - 8) + "px";
  tip.style.top = Math.min(ev.clientY - r.top + 14, r.height - tip.offsetHeight - 8) + "px";
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  svg.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const rgo = (ev.target as HTMLElement).closest && (ev.target as HTMLElement).closest<HTMLElement>("[data-refgo]");
    if (rgo && window.ErLinks) { const refs = ErLinks.clean((S.tables.get(rgo.dataset.refgo) || {}).refs); if (refs.length === 1) ErLinks.go(refs[0].b, refs[0].t); else { tabState.tb = "links"; select({ type: "table", id: rgo.dataset.refgo }); } return; }
    const t = (ev.target as HTMLElement), pt = toWorld(ev);
    const q = (s?) => t.closest<HTMLElement>(s);
    const tb = q("[data-tid]"), hdl = q("[data-hdl]"), sg = q("[data-seg]"), fres = q("[data-fresize]"), flab = q("[data-flabel]"), eg = q("[data-eid]"), fbody = q("[data-fbody]");
    const fmove = flab ? flab.dataset.flabel : fbody && ST.sel?.type === "frame" && ST.sel.id === fbody.dataset.fbody ? fbody.dataset.fbody : null;
    tip.style.display = "none";
    if (ST.noteEdit) commitNoteEdit();
    const nrs = q("[data-nresize]"), nte = q("[data-nid]");
    // いくつも選ぶ：⇧・⌘ を押しながらクリックで足す・外す、あいている所をドラッグで囲む。選んでいるものをドラッグすると、まとめて動く
    const mod = ev.shiftKey || ev.metaKey || ev.ctrlKey;
    const hitKey = nrs || hdl || sg || fres ? null : nte ? "n:" + nte.dataset.nid : tb ? "t:" + tb.dataset.tid : flab ? "f:" + flab.dataset.flabel : fmove ? "f:" + fmove : null;
    if (mod && hitKey) {
      const ks = selKeys(); ks.has(hitKey) ? ks.delete(hitKey) : ks.add(hitKey);
      selectKeys(ks);
      ST.act = ST.sel?.type === "multi" && ST.multi.has(hitKey) ? { ...multiAct(pt, hitKey), mod: true } : null;
      if (ST.act) svg.setPointerCapture(ev.pointerId);
      return;
    }
    if (mod && !eg) { ST.act = { type: "box", start: pt, now: null, base: selKeys() }; svg.setPointerCapture(ev.pointerId); return; }
    if (hitKey && inMulti(hitKey)) { ST.act = multiAct(pt, hitKey); svg.setPointerCapture(ev.pointerId); return; }
    if (nrs && ST.canWrite) { const n = S.notes.get(nrs.dataset.nresize); ST.act = { type: "nresize", id: nrs.dataset.nresize, start: pt, orig: { w: n.w, h: n.h }, moved: false }; }
    else if (nte) { const n = S.notes.get(nte.dataset.nid); ST.act = { type: "note", id: nte.dataset.nid, start: pt, orig: { x: n.x, y: n.y }, moved: false }; }
    else if (hdl && tb && ST.canWrite) ST.act = { type: "connect", from: { t: tb.dataset.tid, r: hdl.closest<HTMLElement>("[data-rid]").dataset.rid, side: hdl.dataset.hdl }, cur: pt };
    else if (sg && ST.canWrite) ST.act = { type: "seg", id: sg.dataset.sid, j: +sg.dataset.seg, start: pt, moved: false };
    else if (fres && ST.canWrite) { const f = F(fres.dataset.fresize); ST.act = { type: "fresize", id: fres.dataset.fresize, dir: fres.dataset.dir || "se", start: pt, orig: { x: f.x, y: f.y, w: f.w, h: f.h }, moved: false }; }
    else if (flab) ST.act = frameAct(flab.dataset.flabel, pt);
    else if (tb) { const tt = S.tables.get(tb.dataset.tid); ST.act = { type: "table", id: tb.dataset.tid, start: pt, orig: { x: tt.x, y: tt.y }, moved: false }; }
    else if (eg) ST.act = { type: "edge", id: eg.dataset.eid };
    else if (fmove) ST.act = frameAct(fmove, pt);
    else ST.act = { type: "pan", sx: ev.clientX, sy: ev.clientY, vx: ST.view.x, vy: ST.view.y, moved: false };
    svg.setPointerCapture(ev.pointerId);
  });
  svg.addEventListener("pointermove", (ev) => {
    if (!ST.act) return edgeHover(ev);
    const pt = toWorld(ev);
    const dx = ST.act.start ? pt[0] - ST.act.start[0] : 0, dy = ST.act.start ? pt[1] - ST.act.start[1] : 0;
    const far = Math.hypot(dx, dy) * ST.view.k > 3;
    switch (ST.act.type) {
      case "table": if (!ST.canWrite) break; if (far) ST.act.moved = true; if (ST.act.moved) {
        const t0 = T(ST.act.id);
        ST.act.others = ST.act.others || [...S.tables.keys()].filter((k) => k !== ST.act.id).map((k) => rectOf(T(k)));
        const b = { x: ST.act.orig.x + dx, y: ST.act.orig.y + dy, w: W(t0), h: H(t0) }, sn = snapBox(b, ST.act.others, ev.altKey);
        const nb = { ...b, x: Math.round(b.x + sn.dx), y: Math.round(b.y + sn.dy) };
        ST.act.guides = ev.altKey ? null : snapGuides(nb, ST.act.others);
        overT.set(ST.act.id, { x: nb.x, y: nb.y }); requestRender(); } break;
      case "frame": if (!ST.canWrite) break; if (far) ST.act.moved = true; if (ST.act.moved) {
        const f0 = S.frames.get(ST.act.id), g0 = isGroup(f0), skip = new Set([ST.act.id, ...(ST.act.subs || []).map((x) => x[0])]);
        // グループはほかのグループと、大枠はほかの大枠とそろえる
        ST.act.others = ST.act.others || [...S.frames.keys()].filter((k) => !skip.has(k) && isGroup(S.frames.get(k)) === g0).map((k) => { const f = S.frames.get(k); return { x: f.x, y: f.y, w: f.w, h: f.h }; });
        const b = { x: ST.act.orig.x + dx, y: ST.act.orig.y + dy, w: f0.w, h: f0.h }, sn = snapBox(b, ST.act.others, ev.altKey);
        const ddx = Math.round(dx + sn.dx), ddy = Math.round(dy + sn.dy);
        ST.act.guides = ev.altKey ? null : snapGuides({ ...b, x: ST.act.orig.x + ddx, y: ST.act.orig.y + ddy }, ST.act.others);
        overF.set(ST.act.id, { x: ST.act.orig.x + ddx, y: ST.act.orig.y + ddy });
        for (const [id, x, y] of ST.act.members) overT.set(id, { x: x + ddx, y: y + ddy });
        for (const [id, c] of ST.act.inner) overE.set(id, { c: c.map((v, i) => v + (i % 2 === 0 ? ddx : ddy)) });
        for (const [id, x, y] of ST.act.subs || []) overF.set(id, { x: x + ddx, y: y + ddy });
        for (const [id, x, y] of ST.act.notes || []) overN.set(id, { x: x + ddx, y: y + ddy });
        requestRender(); } break;
      case "multi": if (!ST.canWrite) break; if (far) ST.act.moved = true; if (ST.act.moved) {
        const ddx = Math.round(dx), ddy = Math.round(dy);
        for (const [id, x, y] of ST.act.tables) overT.set(id, { x: x + ddx, y: y + ddy });
        for (const [id, x, y] of ST.act.frames) overF.set(id, { x: x + ddx, y: y + ddy });
        for (const [id, x, y] of ST.act.notes) overN.set(id, { x: x + ddx, y: y + ddy });
        for (const [id, c] of ST.act.inner) overE.set(id, { c: c.map((v, i) => v + (i % 2 === 0 ? ddx : ddy)) });
        requestRender(); } break;
      case "box": { // 囲んで選ぶ：表・付箋はまん中が中に入ったもの、枠・グループはすっぽり入ったもの
        if (!far && !ST.act.now) break;
        ST.act.now = pt;
        const [x0, y0] = ST.act.start, xa = Math.min(x0, pt[0]), xb = Math.max(x0, pt[0]), ya = Math.min(y0, pt[1]), yb = Math.max(y0, pt[1]);
        const inC = (x?, y?, w?, h?) => x + w / 2 >= xa && x + w / 2 <= xb && y + h / 2 >= ya && y + h / 2 <= yb;
        const ks = new Set<string>(ST.act.base);
        for (const id of S.tables.keys()) { const t = T(id); if (inC(t.x, t.y, W(t), H(t))) ks.add("t:" + id); }
        for (const [id, n] of S.notes) if (inC(n.x, n.y, n.w, n.h)) ks.add("n:" + id);
        for (const id of S.frames.keys()) { const f = F(id); if (f.x >= xa && f.y >= ya && f.x + f.w <= xb && f.y + f.h <= yb) ks.add("f:" + id); }
        ST.multi = ks; ST.sel = { type: "multi" }; requestRender(); break;
      }
      case "note": if (!ST.canWrite) break; if (far) ST.act.moved = true; if (ST.act.moved) { overN.set(ST.act.id, { x: Math.round(ST.act.orig.x + dx), y: Math.round(ST.act.orig.y + dy) }); requestRender(); } break;
      case "nresize": { if (!ST.canWrite) break; ST.act.moved = true; overN.set(ST.act.id, { w: Math.max(120, Math.round(ST.act.orig.w + dx)), h: Math.max(80, Math.round(ST.act.orig.h + dy)) }); requestRender(); break; }
      case "fresize": {
        ST.act.moved = true;
        const o = ST.act.orig, d = ST.act.dir, gr = isGroup(S.frames.get(ST.act.id)), mw = gr ? 140 : 200, mh = gr ? 90 : 120; let x = o.x, y = o.y, w = o.w, h = o.h;
        if (d.includes("e")) w = Math.max(mw, o.w + dx);
        if (d.includes("s")) h = Math.max(mh, o.h + dy);
        if (d.includes("w")) { w = Math.max(mw, o.w - dx); x = o.x + o.w - w; }
        if (d.includes("n")) { h = Math.max(mh, o.h - dy); y = o.y + o.h - h; }
        overF.set(ST.act.id, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }); requestRender(); break;
      }
      case "seg": {
        if (!ST.act.moved) { if (!far) break; if (!startSeg(ST.act, pt)) { ST.act = null; break; } ST.act.moved = true; }
        const horiz = ST.act.k % 2 === 0;
        let v = Math.round(horiz ? pt[1] : pt[0]);
        for (const n of [ST.act.L[ST.act.k - 2], ST.act.L[ST.act.k + 2]]) if (num(n) && Math.abs(n - v) * ST.view.k < 8) v = n; // となりとそろえる
        ST.act.L[ST.act.k] = v;
        overE.set(ST.act.id, { c: ST.act.L.slice(1, -1) });
        requestRender(); break;
      }
      case "connect": {
        ST.act.cur = pt;
        const hit = document.elementFromPoint(ev.clientX, ev.clientY);
        const tb = hit && hit.closest && hit.closest<HTMLElement>("[data-tid]");
        ST.act.drop = tb ? tb.dataset.tid : null;
        requestRender(); break;
      }
      case "pan": { const mx = ev.clientX - ST.act.sx, my = ev.clientY - ST.act.sy; if (Math.hypot(mx, my) > 4) { ST.act.moved = true; stage.classList.add("panning"); } if (ST.act.moved) { ST.view.x = ST.act.vx + mx; ST.view.y = ST.act.vy + my; applyView(); } break; }
    }
  });
  svg.addEventListener("pointerup", endAct);
  svg.addEventListener("pointercancel", (ev) => { overT.clear(); overF.clear(); overE.clear(); overN.clear(); ST.act = null; stage.classList.remove("panning"); requestRender(); });
  svg.addEventListener("pointerleave", () => { if (!ST.act) tip.style.display = "none"; });
  svg.addEventListener("dblclick", (ev) => {
    const hit = document.elementFromPoint(ev.clientX, ev.clientY) || (ev.target as HTMLElement);
    const tb = hit.closest<HTMLElement>("[data-tid]"), row = hit.closest<HTMLElement>("[data-rid]"), fl = hit.closest<HTMLElement>("[data-flabel]"), eg = hit.closest<HTMLElement>("[data-eid]"), sg = hit.closest<HTMLElement>("[data-seg]");
    const nh = hit.closest<HTMLElement>("[data-nid]"); if (nh) { select({ type: "note", id: nh.dataset.nid }); startNoteEdit(nh.dataset.nid); return; }
    if (eg && !sg) { splitAt(eg.dataset.eid, toWorld(ev)); return; }
    if (tb) { select({ type: "table", id: tb.dataset.tid }); setTimeout(() => { const i = row ? panel.querySelector(`.rowed[data-rid="${CSS.escape(row.dataset.rid)}"] input[data-f="n"]`) : $("p-name"); if (i) { i.focus(); i.select(); } }, 30); }
    else {
      // 枠：名前の文字の上なら名前を直す。それ以外（帯・線のあたり・中のあいている所）なら中身に合わせる
      const fb = hit.closest<HTMLElement>("[data-fbody]"), fid = fl ? fl.dataset.flabel : fb ? fb.dataset.fbody : null;
      if (!fid) return;
      const lab = svg.querySelector(`[data-fid="${CSS.escape(fid)}"] text`), r = lab && lab.getBoundingClientRect();
      const onName = fl && r && ev.clientX >= r.left - 4 && ev.clientX <= r.right + 4 && ev.clientY >= r.top - 6 && ev.clientY <= r.bottom + 6;
      if (onName) { select({ type: "frame", id: fid }); setTimeout(() => { const i = $("p-flabel"); if (i) { i.focus(); i.select(); } }, 30); }
      else { fitFrame(fid); select({ type: "frame", id: fid }); }
    }
  });
  document.addEventListener("keydown", (ev) => {
    if (window.__view && window.__view !== APP_VIEW) return; // 1つのページに ER図とフローチャートがあるとき、表に出ていない方は反応しない
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || "");
    if (typing) return;
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "z") { ev.preventDefault(); undo(); }
    else if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "a") { ev.preventDefault(); selectKeys(new Set([...[...S.tables.keys()].map((k) => "t:" + k), ...[...S.notes.keys()].map((k) => "n:" + k), ...[...S.frames.keys()].map((k) => "f:" + k)])); } // 全部を選ぶ
    else if ((ev.key === "Delete" || ev.key === "Backspace") && ST.sel) { ev.preventDefault(); deleteSelection(); }
    else if (ev.key === "Escape") select(null);
    else if (ev.key === "Enter" && ST.sel?.type === "note") { ev.preventDefault(); startNoteEdit(ST.sel.id); } // 付箋：Enter で書く
  });
}

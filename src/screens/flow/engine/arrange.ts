// 整える（自動で並べる）
import { FUI, FA } from "../ui.svelte";
import { FK, S, ST, T, isBoard, isGroup, selIds } from "./core";
import { votesOf } from "./render";
import { fitAll } from "./view";
import { apply, putF, putL, putN, setStatus, strip } from "./save";
import { insideFrame } from "./pointer";

// ---------- 整える（自動で並べる） ----------
// メニューは Svelte（FlowShell.svelte）。開いたときの中身と、押したときの動きをここで渡す（ui.svelte.ts の FA）
export function closeMenu() { FUI.arrOpen = false; }
// 付箋ボード：レーン・箱の中の付箋を、すき間なく並べる（byVotes なら票の多い順）
export function packBoard(byVotes?) {
  if (!ST.canWrite) return;
  const frames = [...S.frames].map(([id, f]) => ({ id, ...f })), small = frames.slice().sort((a, b) => a.w * a.h - b.w * b.h);
  const sts = [...S.nodes].filter(([, n]) => n.shape === "sticky").map(([id, n]) => ({ id, ...n }));
  const owner = new Map(); for (const n of sts) { const f = small.find((f) => insideFrame(n, f)); if (f) owner.set(n.id, f.id); }
  const ch = [], newH = new Map(), GAP = 16, PAD = 20;
  for (const f of frames) {
    const mem = sts.filter((n) => owner.get(n.id) === f.id); if (!mem.length) continue;
    mem.sort(byVotes ? (a, b) => votesOf(b.id).length - votesOf(a.id).length || a.y - b.y || a.x - b.x : (a, b) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x);
    const head = isGroup(f) ? 30 : f.dir === "v" ? 44 : 0, left = !isGroup(f) && f.dir !== "v" ? 44 : 0;
    const cw = Math.max(...mem.map((n) => n.w)), room = f.w - left - PAD * 2;
    const cols = Math.max(1, Math.floor((room + GAP) / (cw + GAP))), x0 = f.x + left + PAD + Math.max(0, (room - (cols * cw + (cols - 1) * GAP)) / 2);
    let y = f.y + head + PAD;
    for (let i = 0; i < mem.length; i += cols) {
      const row = mem.slice(i, i + cols), rh = Math.max(...row.map((n) => n.h));
      row.forEach((n, j) => ch.push(putN(n.id, { ...strip(n), x: Math.round(x0 + j * (cw + GAP)), y: Math.round(y) })));
      y += rh + GAP;
    }
    const need = Math.ceil(y - GAP + PAD - f.y); if (need > f.h) newH.set(f.id, need);
  }
  // 横にならんだ縦のレーンは、高さをそろえる
  if (newH.size) {
    const vl = frames.filter((f) => !isGroup(f) && f.dir === "v");
    for (const f of vl) if (newH.has(f.id)) for (const o of vl) if (Math.abs(o.y - f.y) < 2 && (newH.get(o.id) || o.h) < newH.get(f.id)) newH.set(o.id, newH.get(f.id));
  }
  for (const [fid, h] of newH) ch.push(putF(fid, { ...S.frames.get(fid), h }));
  if (ch.length) apply(ch);
}
// 付箋を格子に並べる（選んだ付箋。選んでいなければ、枠の外の付箋）
export function gridStickies() {
  if (!ST.canWrite) return;
  let ids = selIds("n").filter((id) => (S.nodes.get(id) || {}).shape === "sticky");
  if (ids.length < 2) ids = [...S.nodes].filter(([, n]) => n.shape === "sticky" && ![...S.frames.values()].some((f) => insideFrame(n, f))).map(([id]) => id);
  if (ids.length < 2) { setStatus("err", "並べる付箋が2枚以上ありません（付箋を選ぶか、枠の外に置いてください）"); return; }
  const ns = ids.map(T).sort((a, b) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x);
  const cols = Math.ceil(Math.sqrt(ns.length)), cw = Math.max(...ns.map((n) => n.w)), GAP = 16;
  const x0 = Math.min(...ns.map((n) => n.x)), y0 = Math.min(...ns.map((n) => n.y));
  let y = y0; const ch = [];
  for (let i = 0; i < ns.length; i += cols) { const row = ns.slice(i, i + cols), rh = Math.max(...row.map((n) => n.h)); row.forEach((n, j) => ch.push(putN(n.id, { ...strip(n), x: x0 + j * (cw + GAP), y }))); y += rh + GAP; }
  apply(ch);
}
export function arrangeNow(mode?) {
  if (mode === "pack" || mode === "packv") return packBoard(mode === "packv");
  if (mode === "grid") return gridStickies();
  if (!ST.canWrite || !S.nodes.size) return;
  const only = selIds("n").length > 1 ? new Set(selIds("n")) : null;
  const ids = [...S.nodes.keys()].filter((id) => !only || only.has(id));
  const ns = ids.map(T), b0 = { x: Math.min(...ns.map((n) => n.x)), y: Math.min(...ns.map((n) => n.y)) };
  const links = [...S.links.values()].filter((l) => ids.includes(l.a.t) && ids.includes(l.b.t)).map((l) => ({ a: l.a.t, b: l.b.t }));
  const ch = [];
  // グループ：前に中にいた図形を、並べたあとに包み直す
  const groups = [...S.frames].filter(([, f]) => isGroup(f)).map(([id, f]) => [id, f, ns.filter((n) => insideFrame(n, f)).map((n) => n.id)]);
  if (mode === "lanes") {
    const lanes = [...S.frames].filter(([, f]) => f.kind === "lane");
    const vert = lanes.filter(([, f]) => f.dir === "v").length > lanes.filter(([, f]) => f.dir !== "v").length;
    const use = lanes.filter(([, f]) => (f.dir === "v") === vert).sort((p, q) => (vert ? p[1].x - q[1].x : p[1].y - q[1].y));
    const laneOf = (n?) => { const hit = use.find(([, f]) => insideFrame(n, f)); return hit ? hit[0] : null; };
    const res = FK.arrange({ nodes: ns.map((n) => ({ id: n.id, w: n.w, h: n.h, lane: laneOf(n) })), links }, { dir: vert ? "TD" : "LR", lanes: use.map(([id]) => id), laneMin: vert ? 220 : 150 });
    const first = use[0] ? use[0][1] : { x: b0.x, y: b0.y }, ox = first.x, oy = first.y, HEAD = 44, PAD = 32;
    const sx = vert ? 0 : HEAD + PAD, sy = vert ? HEAD + PAD : 0;
    const pos = new Map(); for (const n of ns) { const p = res.pos.get(n.id); pos.set(n.id, { x: ox + p.x + sx, y: oy + p.y + sy }); }
    for (const n of ns) ch.push(putN(n.id, { ...strip(n), ...pos.get(n.id) }));
    const len = vert ? Math.max(...ns.map((n) => pos.get(n.id).y + n.h)) - oy + PAD : Math.max(...ns.map((n) => pos.get(n.id).x + n.w)) - ox + PAD;
    for (const L of res.lanes) { const hit = use.find(([id]) => id === L.id); if (!hit) continue; const [fid, f] = hit; ch.push(putF(fid, vert ? { ...f, x: ox + L.start, y: oy, w: L.size, h: Math.max(len, f.h * 0 + 200) } : { ...f, x: ox, y: oy + L.start, w: Math.max(len, 400), h: L.size })); }
  } else {
    const res = FK.arrange({ nodes: ns.map((n) => ({ id: n.id, w: n.w, h: n.h })), links }, { dir: mode });
    for (const n of ns) { const p = res.pos.get(n.id); ch.push(putN(n.id, { ...strip(n), x: Math.round(b0.x + p.x), y: Math.round(b0.y + p.y) })); }
  }
  const after = new Map(ch.filter((c) => c.coll === "nodes").map((c) => [c.id, c.data]));
  for (const [gid, g, mem] of groups) { const ms = mem.map((id) => after.get(id) || S.nodes.get(id)).filter(Boolean); if (!ms.length) continue; const x0 = Math.min(...ms.map((n) => n.x)) - 28, y0 = Math.min(...ms.map((n) => n.y)) - 44, x1 = Math.max(...ms.map((n) => n.x + n.w)) + 28, y1 = Math.max(...ms.map((n) => n.y + n.h)) + 28; ch.push(putF(gid, { ...g, x: x0, y: y0, w: x1 - x0, h: y1 - y0 })); }
  // 矢印のつなぐ辺は自動に戻す（並べ方が変わるので）
  for (const [lid, l] of S.links) if (ids.includes(l.a.t) && ids.includes(l.b.t) && (l.a.s || l.b.s || l.c)) { const nl = { ...l, a: { t: l.a.t }, b: { t: l.b.t } }; delete nl.c; ch.push(putL(lid, nl)); } // 並べ直したら、つなぐ辺と手で曲げた形は自動に戻す
  apply(ch);
  setTimeout(fitAll, 30);
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  FA.arrangeItems = () => {
    const lanes = [...S.frames.values()].filter((f) => f.kind === "lane");
    const hl = lanes.filter((f) => f.dir !== "v").length, vl = lanes.filter((f) => f.dir === "v").length;
    const hint = selIds("n").length > 1 ? "選んだ図形だけ" : "図の全部";
    const nSt = selIds("n").filter((id) => (S.nodes.get(id) || {}).shape === "sticky").length;
    const items = [];
    if (isBoard()) {
      if (S.frames.size) items.push({ a: "pack", label: "レーン・箱の中の付箋を並べる", small: "今の順" }, { a: "packv", label: "レーン・箱の中の付箋を並べる", small: "票の多い順" });
      items.push({ a: "grid", label: "付箋を格子に並べる", small: nSt > 1 ? "選んだ付箋" : "枠の外の付箋" });
    }
    if (!(isBoard() && !S.links.size)) {
      if (lanes.length) items.push({ a: "lanes", label: `${vl > hl ? "縦のレーン" : "横のレーン"}に沿って並べる`, small: hint });
      items.push({ a: "TD", label: "上から下へ並べる", small: hint }, { a: "LR", label: "左から右へ並べる", small: hint });
    }
    return items;
  };
  FA.arrange = (a?) => arrangeNow(a);
}

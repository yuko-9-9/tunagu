// 図形・レーンを足す
import { S, SHAPES, SNAP, ST, T, isScreen, selIds, stickyFirst, uid } from "./core";
import { setSel } from "./select";
import { OPP } from "./shapes";
import { contentBounds, viewCenter } from "./view";
import { apply, putF, putL, putN } from "./save";
import { startEdit } from "./textedit";
import { me } from "./collab";

// ---------- 図形を足す ----------
export function freeSpot(x?, y?, w?, h?, stepX?, stepY?) {
  const hit = (x0?, y0?) => [...S.nodes.values()].some((n) => x0 < n.x + n.w + 16 && x0 + w + 16 > n.x && y0 < n.y + n.h + 16 && y0 + h + 16 > n.y);
  for (let i = 0; i < 12 && hit(x, y); i++) { x += stepX; y += stepY; }
  return [x, y];
}
export const snap = (v?) => Math.round(v / SNAP) * SNAP;
// 画面ID の次の番号（S-01, S-02 …。前の画面ID の頭の文字を引きつぐ）
export function nextCode(more = []) {
  let pre = "S", max = 0;
  for (const c of [...[...S.nodes.values()].map((n) => n.code), ...more]) { const m = String(c || "").match(/^([A-Za-z]*)[-_]?(\d+)$/); if (m) { if (m[1]) pre = m[1]; max = Math.max(max, +m[2]); } }
  return pre + "-" + String(max + 1).padStart(2, "0");
}
export const SP = { w: 140, h: 240 }, TB = { w: 200, h: 264 }; // スマホ・タブレットの画面の大きさ
export const devSize = (shape?, dev?) => (shape === "screen" && dev === "sp" ? SP : shape === "screen" && dev === "tb" ? TB : null);
export const SCREEN_LIKE = ["screen", "modal"]; // 画面ID を付ける形
export function makeNode(shape?, cx?, cy?, extra: any = {}) {
  const sh = SHAPES[shape] || SHAPES.process, dz = devSize(shape, extra.dev);
  const w = dz ? dz.w : sh.w, h = dz ? dz.h : sh.h;
  const d: any = { shape, text: "", x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, color: sh.color, ...extra };
  if (!d.by && me && me.id) d.by = me.id; // 書いた人（付箋ボードで顔を出す）
  if (SCREEN_LIKE.includes(shape) && isScreen() && !d.code) d.code = nextCode();
  return d;
}
export function addShapeAt(shape?, cx?, cy?, edit = true, extra = {}) {
  if (!ST.canWrite) return;
  const id = uid("n"); let d = makeNode(shape, cx, cy, extra);
  const [x, y] = freeSpot(d.x, d.y, d.w, d.h, 24, 24); d.x = x; d.y = y;
  apply([putN(id, d)]);
  setSel(["n:" + id]);
  if (edit && shape !== "circle") setTimeout(() => startEdit("n", id), 30);
  return id;
}
// 選んだ図形の隣に、つながった次の図形を足す
export function addNext(fromId?, side?) {
  const A = T(fromId); if (!A || !ST.canWrite) return;
  let shape = ["process", "subprocess", "data", "document", "screen", "database", "delay", "prepare"].includes(A.shape) ? (A.shape === "database" || A.shape === "screen" || A.shape === "document" ? "process" : A.shape) : "process";
  if (isScreen() && ["screen", "modal", "terminal", "decision", "person"].includes(A.shape)) shape = "screen"; // 画面遷移図：画面の次は画面
  const base = makeNode(shape, 0, 0, shape === A.shape ? { color: A.color, ...(A.dev ? { dev: A.dev } : {}) } : {});
  const sh = { w: base.w, h: base.h }, gap = side === "T" || side === "B" ? 64 : 80;
  let x, y;
  if (side === "B") { x = A.x + A.w / 2 - sh.w / 2; y = A.y + A.h + gap; }
  else if (side === "T") { x = A.x + A.w / 2 - sh.w / 2; y = A.y - gap - sh.h; }
  else if (side === "R") { x = A.x + A.w + gap; y = A.y + A.h / 2 - sh.h / 2; }
  else { x = A.x - gap - sh.w; y = A.y + A.h / 2 - sh.h / 2; }
  // 並ぶ向きはまん中をそろえたまま（矢印がまっすぐになる）、もう一方だけマス目に合わせる
  const vert = side === "T" || side === "B";
  [x, y] = freeSpot(vert ? Math.round(x) : snap(x), vert ? snap(y) : Math.round(y), sh.w, sh.h, vert ? sh.w + 40 : 0, vert ? 0 : sh.h + 40);
  const nid = uid("n"), lid = uid("l");
  const link: any = { a: { t: fromId, s: side }, b: { t: nid, s: OPP[side] }, arrow: "end" };
  if (A.shape === "decision") { const outs = [...S.links.values()].filter((l) => l.a.t === fromId).length; if (outs === 0) link.label = "はい"; else if (outs === 1) link.label = "いいえ"; }
  apply([putN(nid, { ...base, x, y }), putL(lid, link)]);
  setSel(["n:" + nid]);
  setTimeout(() => startEdit("n", nid), 30);
}
// 付箋ボード：となり（右か下）に、同じ色・同じ大きさの付箋を足す（矢印ではつながない）
export function addBeside(fromId?, side?) {
  const A = T(fromId); if (!A || !ST.canWrite) return;
  const gap = 20;
  let x = side === "R" ? A.x + A.w + gap : A.x, y = side === "B" ? A.y + A.h + gap : A.y;
  [x, y] = freeSpot(x, y, A.w, A.h, side === "R" ? A.w + gap : 0, side === "B" ? A.h + gap : 0);
  const nid = uid("n"), d = makeNode("sticky", 0, 0, { color: A.color || "yellow" });
  apply([putN(nid, { ...d, x, y, w: A.w, h: A.h, ...(A.fs ? { fs: A.fs } : {}) })]);
  setSel(["n:" + nid]);
  setTimeout(() => startEdit("n", nid), 30);
}
// Tab で次を足す：付箋ボードの付箋は となり（Tab で右・⇧Tab で下）、それ以外はつながった次の図形（Tab で下・⇧Tab で右）
export function nextFrom(id?, shift?) {
  const n = S.nodes.get(id); if (!n) return;
  if (stickyFirst() && n.shape === "sticky") addBeside(id, shift ? "B" : "R"); else addNext(id, shift ? "R" : "B");
}
export function addFrame(kind?) {
  if (!ST.canWrite) return;
  const b = contentBounds(), id = uid("f");
  if (kind === "group") {
    const ns = selIds("n").map(T).filter(Boolean);
    let d;
    if (ns.length) { const x0 = Math.min(...ns.map((n) => n.x)) - 28, y0 = Math.min(...ns.map((n) => n.y)) - 40, x1 = Math.max(...ns.map((n) => n.x + n.w)) + 28, y1 = Math.max(...ns.map((n) => n.y + n.h)) + 28; d = { kind: "group", label: "グループ", x: x0, y: y0, w: x1 - x0, h: y1 - y0, color: "gray" }; }
    else { const [cx, cy] = viewCenter(); d = { kind: "group", label: "グループ", x: snap(cx - 200), y: snap(cy - 130), w: 400, h: 260, color: "gray" }; }
    apply([putF(id, d)]); setSel(["f:" + id]); setTimeout(() => startEdit("f", id), 30); return;
  }
  const vert = kind === "vlane", same = [...S.frames.values()].filter((f) => f.kind === "lane" && (f.dir === "v") === vert);
  const colors = ["blue", "green", "orange", "purple", "teal", "red", "yellow", "gray"], color = colors[same.length % colors.length];
  let d;
  if (same.length) {
    if (vert) { const last = same.reduce((a, f) => (f.x + f.w > a.x + a.w ? f : a)); d = { kind: "lane", dir: "v", label: "レーン", x: last.x + last.w, y: last.y, w: 260, h: last.h, color }; }
    else { const last = same.reduce((a, f) => (f.y + f.h > a.y + a.h ? f : a)); d = { kind: "lane", dir: "h", label: "レーン", x: last.x, y: last.y + last.h, w: last.w, h: 180, color }; }
  } else if (b) {
    d = vert ? { kind: "lane", dir: "v", label: "レーン", x: snap(b.x - 40), y: snap(b.y - 84), w: Math.max(260, snap(b.w + 80)), h: Math.max(480, snap(b.h + 124)), color }
      : { kind: "lane", dir: "h", label: "レーン", x: snap(b.x - 84), y: snap(b.y - 40), w: Math.max(900, snap(b.w + 124)), h: Math.max(180, snap(b.h + 80)), color };
  } else { const [cx, cy] = viewCenter(); d = vert ? { kind: "lane", dir: "v", label: "レーン", x: snap(cx - 130), y: snap(cy - 240), w: 260, h: 480, color } : { kind: "lane", dir: "h", label: "レーン", x: snap(cx - 450), y: snap(cy - 90), w: 900, h: 180, color }; }
  apply([putF(id, d)]); setSel(["f:" + id]); setTimeout(() => startEdit("f", id), 30);
}

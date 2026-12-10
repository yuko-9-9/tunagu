// 足す・消す・貼り付けなどの操作（表・付箋・グループ・大枠・線を整える）
import { $, APP_VIEW, F, S, ST, clone, num, stage, uid } from "./core";
import { schT } from "./schema";
import { manualC } from "./render";
import { fitNote, putNote, startNoteEdit } from "./notes";
import { toWorld, viewCenter } from "./view";
import { apply, setStatus } from "./save";
import { framesMembers } from "./pointer";
import { select } from "./panel";
import { freeSpot, goRect, goTable, noteLocalAdd } from "./newtables";
import { me } from "./collab";

// ---------- editing operations ----------
export const putTable = (id?, data?) => ({ coll: "tables", id, data });
export const putEdge = (id?, data?) => ({ coll: "edges", id, data });
export const putFrame = (id?, data?) => ({ coll: "frames", id, data });
export function edgesOfTable(tid?) { return [...S.edges].filter(([, e]) => e.a.t === tid || e.b.t === tid).map(([id]) => id); }
export function edgesOfRow(tid?, rid?) { return [...S.edges].filter(([, e]) => (e.a.t === tid && e.a.r === rid) || (e.b.t === tid && e.b.r === rid)).map(([id]) => id); }
export function deleteSelection() {
  if (!ST.sel || !ST.canWrite) return;
  if (ST.sel.type === "multi") { // いくつも選んでいるとき：表（つながる線も）・付箋・枠をまとめて消す（元に戻すは1回で）
    const ch = [], gone = new Set<string>();
    for (const k of ST.multi) { const id = k.slice(2); if (k[0] === "t" && S.tables.has(id)) { ch.push(putTable(id, null)); for (const e of edgesOfTable(id)) if (!gone.has(e)) { gone.add(e); ch.push(putEdge(e, null)); } } else if (k[0] === "n" && S.notes.has(id)) ch.push(putNote(id, null)); else if (k[0] === "f" && S.frames.has(id)) ch.push(putFrame(id, null)); }
    if (ch.length) apply(ch);
    select(null); return;
  }
  if (ST.sel.type === "table") apply([putTable(ST.sel.id, null), ...edgesOfTable(ST.sel.id).map((id) => putEdge(id, null))]);
  else if (ST.sel.type === "edge") apply([putEdge(ST.sel.id, null)]);
  else if (ST.sel.type === "frame") apply([putFrame(ST.sel.id, null)]);
  else if (ST.sel.type === "note") apply([putNote(ST.sel.id, null)]);
  select(null);
}
export function frameContents(fid?) {
  // 枠・グループの中身：中心が中に入っている表、すっぽり入っている枠・グループ、その表につながる線
  const f = F(fid), tables = framesMembers(f);
  const frames = [...S.frames.keys()].filter((k) => k !== fid).map((k) => [k, F(k)]).filter(([, g]) => g.x >= f.x - 0.5 && g.y >= f.y - 0.5 && g.x + g.w <= f.x + f.w + 0.5 && g.y + g.h <= f.y + f.h + 0.5).map(([k]) => k);
  const ts = new Set(tables), edges = [...S.edges].filter(([, e]) => ts.has(e.a.t) || ts.has(e.b.t)).map(([id]) => id);
  return { tables, frames, edges };
}
export function deleteFrameWithContents(fid?) {
  if (!ST.canWrite || !S.frames.has(fid)) return;
  const c = frameContents(fid);
  apply([putFrame(fid, null), ...c.frames.map((id) => putFrame(id, null)), ...c.tables.map((id) => putTable(id, null)), ...c.edges.map((id) => putEdge(id, null))]);
  select(null);
  setStatus("idle", `消しました（表 ${c.tables.length}・線 ${c.edges.length}${c.frames.length ? "・枠/グループ " + c.frames.length : ""}）。⌘Z で戻せます`);
}
export function schemaEdgeChanges(tid?) {
  // schema の @relation のうち、この表と盤面にある表を結ぶもので、まだ線がないもの
  const t = S.tables.get(tid); if (!t) return [];
  const byName = new Map([...S.tables].map(([id, v]) => [v.name, id]));
  const out = [];
  for (const s of ST.SCH.edges) {
    if (s.parent !== t.name && s.child !== t.name) continue;
    const pa = byName.get(s.parent), ch = byName.get(s.child);
    if (!pa || !ch) continue;
    const P = s.parent === t.name ? t : S.tables.get(pa), C = s.child === t.name ? t : S.tables.get(ch);
    const pr = P.rows.find((r) => r.n === s.parentCols[0]), cr = C.rows.find((r) => r.n === s.childCols[0]);
    if (!pr || !cr) continue;
    const dup = [...S.edges.values()].some((e) => (e.a.t === pa && e.a.r === pr.id && e.b.t === ch && e.b.r === cr.id) || (e.b.t === pa && e.b.r === pr.id && e.a.t === ch && e.a.r === cr.id));
    if (dup) continue;
    out.push(putEdge(uid("e_"), { a: { t: pa, r: pr.id }, b: { t: ch, r: cr.id }, ea: s.parentEnd, eb: s.childEnd }));
  }
  return out;
}
export function addTable(name?, rows?, kind?, at?) {
  const [cx, cy] = at || viewCenter();
  const id = name && !S.tables.has(name) && /^[A-Za-z0-9_\-.]+$/.test(name) ? name : uid("t_");
  const data = { name: name || "new_table", kind: kind || "transaction", x: Math.round(cx - 140), y: Math.round(cy - 40), rows: rows || [{ id: "id", k: "PK", n: "id", t: "String" }] };
  return { id, data };
}
// 貼り付け：ほかのアプリでコピーした文字を ⌘V → その文字で付箋を1枚作る（置く場所はマウスの位置。図の外なら画面のまん中）
export let ptrWorld = null;
export function addSchemaTable(name?) {
  const s = schT(name); if (!s) return;
  const td = PrismaER.tableData(ST.SCH, name), rows = td.rows;
  const { id, data } = addTable(name, rows, s.kind) as any;
  if (td.label) data.label = td.label;
  S.tables.set(id, data); // so schemaEdgeChanges can see it; apply() records undo from the state before
  const edges = schemaEdgeChanges(id);
  S.tables.delete(id);
  apply([putTable(id, data), ...edges]);
  noteLocalAdd(id);
  select({ type: "table", id }); goTable(id);
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  $("add-table").onclick = () => {
    if (!ST.canWrite) return;
    const { id, data } = addTable(null);
    apply([putTable(id, data)]);
    noteLocalAdd(id); select({ type: "table", id }); goTable(id); setTimeout(() => { const i = $("p-name"); if (i) { i.focus(); i.select(); } }, 30);
  };
  // 付箋：見ている所のまん中に置いて、すぐ文字を書く
  $("add-note").onclick = () => {
    if (!ST.canWrite) return;
    const id = uid("n_"), [cx, cy] = viewCenter();
    apply([putNote(id, { x: Math.round(cx - 100), y: Math.round(cy - 75), w: 200, h: 150, text: "", color: "yellow", ...(me && me.id ? { by: me.id } : {}) })]);
    select({ type: "note", id }); setTimeout(() => startNoteEdit(id), 30);
  };
  stage.addEventListener("pointermove", (ev) => { ptrWorld = toWorld(ev); }, true); // 付箋のバーなどの上でも、その下の図の位置
  stage.addEventListener("pointerleave", () => { ptrWorld = null; });
  document.addEventListener("paste", (ev) => {
    if (window.__view && window.__view !== APP_VIEW) return;
    const ae = document.activeElement; if (ae && (/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) || (ae as HTMLElement).isContentEditable)) return; // 文字を打っている欄は、ふつうの貼り付け
    if (!ST.canWrite || !ev.clipboardData) return;
    const txt = (ev.clipboardData.getData("text/plain") || "").replace(/\r\n?/g, "\n").replace(/\s+$/, "");
    if (!txt.trim()) { if ([...(ev.clipboardData.items || [])].some((i) => i.kind === "file" && /^image\//.test(i.type))) setStatus("err", "画像は、自由ボードなどフロー系の図に置けます"); return; }
    ev.preventDefault();
    const t = txt.slice(0, 2000);
    // 背景なしのテキスト（付箋の上のバーで、背景の色・文字の色・大きさ・位置を変えられる）。幅は文字に合わせる
    const by = me && me.id ? { by: me.id } : {}, d = fitNote({ x: 0, y: 0, w: 200, h: 40, text: t, color: "none", ...by });
    const [cx, cy] = ptrWorld || viewCenter(), id = uid("n_");
    d.x = Math.round(cx - d.w / 2); d.y = Math.round(cy - d.h / 2);
    apply([putNote(id, d)]);
    select({ type: "note", id });
    setStatus("idle", "貼った文字でテキストを作りました（背景・文字の色・大きさは上のバーから）");
  });
  $("add-group").onclick = () => {
    if (!ST.canWrite) return;
    const id = uid("g_"), [px, py] = freeSpot(480, 300, true);
    apply([putFrame(id, { label: "新しいグループ", kind: "group", x: px, y: py, w: 480, h: 300 })]);
    goRect(px, py, 480, 300);
    select({ type: "frame", id }); setTimeout(() => { const i = $("p-flabel"); if (i) { i.focus(); i.select(); } }, 30);
  };
  $("tidy").onclick = () => {
    if (!ST.canWrite) return;
    const ch = [...S.edges].filter(([, e]) => manualC(e) || num(e.mx)).map(([id, e]) => { const d = clone(e); delete d.c; delete d.mx; return putEdge(id, d); });
    if (!ch.length) { setStatus("idle", "手で曲げた線はありません"); return; }
    apply(ch);
  };
  $("add-frame").onclick = () => {
    if (!ST.canWrite) return;
    const id = uid("f_"), [px, py] = freeSpot(640, 400, false);
    apply([putFrame(id, { label: "新しい枠", x: px, y: py, w: 640, h: 400 })]);
    goRect(px, py, 640, 400);
    select({ type: "frame", id }); setTimeout(() => { const i = $("p-flabel"); if (i) { i.focus(); i.select(); } }, 30);
  };
}

// 比べる元（schema.prisma）：読み込み・表と列の比べ方・保存先の meta/schema
import { $, S, SCH_EMBED, ST, rowName } from "./core";
import { requestRender } from "./render";
import { fitAll } from "./view";
import { apply, setStatus } from "./save";
import { putEdge, putTable } from "./edit";
import { renderPanel } from "./panel";

// ---------- schema comparison ----------
export const schT = (name?) => ST.SCH.tables[name] || null;
export const schCol = (tname?, cname?) => { const s = schT(tname); return s ? s.columns.find((c) => c.name === cname) || null : null; };
export function edgeInSchema(e?) {
  const A = S.tables.get(e.a.t), B = S.tables.get(e.b.t);
  if (!A || !B) return false;
  const an = rowName(A, e.a.r), bn = rowName(B, e.b.r);
  return ST.SCH.edges.some((s) => (s.parent === A.name && s.parentCols[0] === an && s.child === B.name && s.childCols[0] === bn) || (s.parent === B.name && s.parentCols[0] === bn && s.child === A.name && s.childCols[0] === an));
}
// ---------- schema（比べる元）: 保存先の meta/schema ----------
export function applySchema() {
  let sc = S.meta.get("schema");
  if (!sc && SCH_EMBED) sc = SCH_EMBED;
  const ok = !!(sc && !sc.off && sc.tables && typeof sc.tables === "object");
  ST.SCH = ok ? { tables: sc.tables, edges: Array.isArray(sc.edges) ? sc.edges : [], enums: sc.enums || {} } : { tables: {}, edges: [], enums: {} };
  ST.HAS_SCH = ok; ST.SCH_INFO = ok ? { file: sc.file || "", at: sc.importedAt || "" } : null;
  requestRender(); renderPanel();
}
export let canDownload = false;
// schema.prisma を読む。図が空なら表と線も作る（自動で並べる）。図に中身があれば、比べる元だけ入れ替える
export function buildFromSchema(text?, fileName?) {
  if (!ST.canWrite) return;
  let sc;
  try { sc = PrismaER.parse(text); } catch (e) { setStatus("err", "schema.prisma として読めませんでした"); return; }
  const n = Object.keys(sc.tables).length;
  if (!n) { setStatus("err", "model が見つかりませんでした。schema.prisma か確かめてください"); return; }
  const ch = [], empty = !S.tables.size && !S.frames.size;
  if (empty) {
    const bd = PrismaER.buildBoard(sc);
    for (const [id, d] of Object.entries(bd.tables)) ch.push(putTable(id, d));
    for (const [id, d] of Object.entries(bd.edges)) ch.push(putEdge(id, d));
  }
  ch.push({ coll: "meta", id: "schema", data: { ...sc, file: fileName, importedAt: new Date().toISOString() } });
  apply(ch);
  if (empty) setTimeout(fitAll, 60);
  setStatus("idle", empty ? `schema から作りました（表 ${n}）` : `schema を読み込みました（表 ${n}）`);
}
// 書き出した JSON から作る（今の中身に重ねて入れる）
export function loadBoardJson(obj?) {
  if (!ST.canWrite) return;
  if (!obj || typeof obj !== "object" || !obj.tables) { setStatus("err", "書き出した JSON ではないようです（tables がありません）"); return; }
  const ch = [];
  for (const coll of ["tables", "edges", "frames", "meta"]) for (const [id, d] of Object.entries(obj[coll] || {})) if (d && typeof d === "object") ch.push({ coll, id, data: d });
  apply(ch); setTimeout(fitAll, 60);
  setStatus("idle", `読み込みました（${ch.length} 件）`);
}
export function boardJson() {
  const o = { tables: {}, edges: {}, frames: {}, meta: {}, notes: {} }; // 付箋（notes）も入れる
  for (const c of Object.keys(o)) for (const [id, d] of S[c]) o[c][id] = d;
  return JSON.stringify(o, null, 2);
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  $("sch-file").onchange = async (ev?) => {
    const f = (ev.target as HTMLInputElement).files[0]; (ev.target as HTMLInputElement).value = "";
    if (f) buildFromSchema(await f.text(), f.name);
  };
  $("json-file").onchange = async (ev?) => {
    const f = (ev.target as HTMLInputElement).files[0]; (ev.target as HTMLInputElement).value = "";
    if (!f) return;
    try { loadBoardJson(JSON.parse(await f.text())); } catch (e) { setStatus("err", "JSON として読めませんでした"); }
  };
  (async () => { try { canDownload = !!(window.claude && await window.claude.use("downloads")); if (canDownload) renderPanel(); } catch (_) {} })();
}

// 保存（書いている途中の変更は画面に重ねる）・元に戻す・やり直す
import { FUI } from "../ui.svelte";
import { $, S, SEL, ST, clone, num, redoStack, undoStack } from "./core";
import { render, requestRender } from "./render";
import { renderPanel } from "./panel";
import { maxZ } from "./order";

// ---------- 保存（書いている途中の変更は画面に重ねる） ----------
export function setStatus(kind?, text?) { // 知らせは Svelte の枠が描く（ui.svelte.ts の FUI）
  FUI.statusErr = kind === "err";
  FUI.status = text || ({ saving: "保存中…", saved: "保存しました", ro: "見るだけの表示です", idle: "" })[kind] || "";
  // 「保存しました」は2秒で消す（保存中・保存できなかったときは出したまま）
  clearTimeout((setStatus as any).t); if (kind === "saved" && !text) (setStatus as any).t = setTimeout(() => { if (FUI.status === "保存しました") FUI.status = ""; }, 2000);
}
export function writeOne(c?) {
  const ref = ST.db.doc(`${c.coll}/${c.id}`);
  const run = () => (c.data ? ref.set(c.data) : ref.delete());
  const attempt = (n?) => run().catch((e) => (e && (e.code === "unavailable" || e.code === "resource_exhausted") && n < 3 ? new Promise((r) => setTimeout(r, (400 + Math.random() * 600) * 2 ** n)).then(() => attempt(n + 1)) : Promise.reject(e)));
  return attempt(0);
}
export const PEND = new Map();
export function overlayPending(coll?, m?) { for (const [k, p] of PEND) { const i = k.indexOf("/"); if (k.slice(0, i) !== coll) continue; const id = k.slice(i + 1); if (p.data) m.set(id, p.data); else m.delete(id); } }
export function apply(changes?, pushUndo = true) {
  if (!ST.canWrite || !ST.db || !changes.length) return;
  // 新しく置いた図形は、いちばん前に（重なりの順番を一度でも変えた図だけ。z のない図は、置いた順のまま）
  if (pushUndo) { let top = null; for (const c of changes) if (c.coll === "nodes" && c.data && !S.nodes.has(c.id) && !num(c.data.z)) { if (top === null) top = maxZ(); if (top !== -Infinity) c.data = { ...c.data, z: ++top }; } }
  if (pushUndo) {
    undoStack.push(changes.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null })));
    if (undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
  }
  for (const c of changes) (c.data ? S[c.coll].set(c.id, c.data) : S[c.coll].delete(c.id));
  for (const k of [...SEL]) { const coll = { n: "nodes", l: "links", f: "frames" }[k[0]]; if (!S[coll].has(k.slice(2))) SEL.delete(k); }
  ST.sel = SEL.size ? { size: SEL.size } : null;
  requestRender(); renderPanel();
  ST.pendingWrites += changes.length; setStatus("saving");
  for (const c of changes) {
    const k = c.coll + "/" + c.id, tok = {}; PEND.set(k, { data: c.data, tok });
    const done = () => { const q = PEND.get(k); if (q && q.tok === tok) PEND.delete(k); };
    ST.queue = ST.queue.then(() => writeOne(c)).then(() => { done(); if (--ST.pendingWrites === 0) setStatus("saved"); else if (ST.pendingWrites > 5) setStatus("saving", `保存中…（残り ${ST.pendingWrites}）`); }, (e) => { done(); ST.pendingWrites--; writeFailed(e); });
  }
}
export function writeFailed(e?) {
  const code = e && e.code;
  if (code === "invalid_argument" || code === "not_granted" || code === "revoked") { ST.canWrite = false; setStatus("err", "保存できません（見るだけの表示です）"); render(); renderPanel(true); }
  else if (code === "quota_exceeded") setStatus("err", "保存先がいっぱいで保存できません");
  else if (code === "resource_exhausted") setStatus("err", "保存が混み合っています。少し待ってからもう一度操作してください");
  else setStatus("err", "保存できませんでした。もう一度操作してください");
}
export function undo() {
  const last = undoStack.pop(); if (!last) return;
  redoStack.push(last.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null })));
  apply(last, false);
}
export function redo() {
  const nxt = redoStack.pop(); if (!nxt) return;
  undoStack.push(nxt.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null })));
  apply(nxt, false);
}
export const putN = (id?, d?) => ({ coll: "nodes", id, data: d });
export const putL = (id?, d?) => ({ coll: "links", id, data: d });
export const putF = (id?, d?) => ({ coll: "frames", id, data: d });
export const strip = (o?) => { const d = { ...o }; delete d.id; return d; };

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  window.addEventListener("beforeunload", (ev) => { if (ST.pendingWrites > 0) { ev.preventDefault(); ev.returnValue = ""; } });
  $("undo").onclick = undo;
  $("redo").onclick = redo;
}

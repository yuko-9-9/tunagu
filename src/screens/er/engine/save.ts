// 保存（書いている途中の変更は画面に重ねる）・元に戻す
import { $, H, PAD_B, ROW_H, S, ST, clone, headH, undoStack } from "./core";
import { W, isGroup, render, requestRender } from "./render";
import { putFrame } from "./edit";
import { renderPanel } from "./panel";
import { renderHead } from "./head";

// ---------- saving ----------
export let queue = Promise.resolve(), pendingWrites = 0;
export function setStatus(kind?, text?) {
  const s = $("status");
  s.classList.toggle("err", kind === "err");
  s.textContent = text || ({ saving: "保存中…", saved: "保存しました", ro: "見るだけの表示です", idle: "" })[kind] || "";
  // 「保存しました」は2秒で消す（保存中・保存できなかったときは出したまま）
  clearTimeout((setStatus as any).t); if (kind === "saved" && !text) (setStatus as any).t = setTimeout(() => { if (s.textContent === "保存しました") s.textContent = ""; }, 2000);
}
export function writeOne(c?) {
  const ref = ST.db.doc(`${c.coll}/${c.id}`);
  const run = () => (c.data ? ref.set(c.data) : ref.delete());
  // 一時的に保存できない・混み合っているときは、間をあけて3回までやり直す
  const attempt = (n?) => run().catch((e) => (e && (e.code === "unavailable" || e.code === "resource_exhausted") && n < 3 ? new Promise((r) => setTimeout(r, (400 + Math.random() * 600) * 2 ** n)).then(() => attempt(n + 1)) : Promise.reject(e)));
  return attempt(0);
}
// 枠・グループの線に、表（グループなら大枠の線にグループ）が少しでもかかっていたら、枠を広げて包む。
// 完全に外へ出たものはそのまま。広げた分は同じ操作に入るので ⌘Z 1回で戻る
export function withCover(changes?) {
  const tab = new Map(S.tables), fr = new Map(S.frames);
  for (const c of changes) { if (c.coll === "tables") (c.data ? tab.set(c.id, c.data) : tab.delete(c.id)); if (c.coll === "frames") (c.data ? fr.set(c.id, c.data) : fr.delete(c.id)); }
  const todo = [];
  for (const c of changes) if (c.data && (c.coll === "tables" || c.coll === "frames")) {
    const o = S[c.coll].get(c.id), d = c.data;
    if (!o || o.x !== d.x || o.y !== d.y || o.w !== d.w || o.h !== d.h || (c.coll === "tables" && (o.rows?.length !== d.rows?.length || o.name !== d.name || o.label !== d.label))) todo.push([c.coll === "tables" ? "t" : "f", c.id]);
  }
  if (!todo.length) return changes;
  const rT = (id?) => {
    const t = { ...tab.get(id), id };
    const g = ST.GEO.rows.get(id), h = g && g.length === t.rows.length ? H(t) : headH(t) + t.rows.length * ROW_H + PAD_B;
    return [t.x, t.y, t.x + W(t), t.y + h];
  };
  const rF = (id?) => { const f = fr.get(id); return [f.x, f.y, f.x + f.w, f.y + f.h]; };
  const cross = (a?, b?) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1] && !(a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3]);
  const grown = new Map();
  const grow = (fid?, r?) => {
    const f = { ...fr.get(fid) }, [pl, pt, pb] = isGroup(f) ? [40, 64, 40] : [64, 110, 64];
    const x0 = Math.min(f.x, Math.round(r[0] - pl)), y0 = Math.min(f.y, Math.round(r[1] - pt)), x1 = Math.max(f.x + f.w, Math.round(r[2] + pl)), y1 = Math.max(f.y + f.h, Math.round(r[3] + pb));
    if (x0 === f.x && y0 === f.y && x1 === f.x + f.w && y1 === f.y + f.h) return false;
    Object.assign(f, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); fr.set(fid, f); grown.set(fid, f); return true;
  };
  for (let n = 0; todo.length && n < 300; n++) {
    const [kind, id] = todo.shift();
    if (kind === "t") {
      if (!tab.has(id)) continue;
      const r = rT(id);
      for (const fid of [...fr.keys()]) if (cross(r, rF(fid)) && grow(fid, r)) todo.push(["f", fid]);
    } else {
      if (!fr.has(id)) continue;
      const f = fr.get(id), g = isGroup(f);
      // グループが大枠の線にかかっていたら、大枠を広げる
      if (g) for (const pid of [...fr.keys()]) if (pid !== id && !isGroup(fr.get(pid)) && cross(rF(id), rF(pid)) && grow(pid, rF(id))) todo.push(["f", pid]);
      // この枠の線にかかっている表（大枠ならグループも）を包む
      for (const tid of tab.keys()) if (cross(rT(tid), rF(id))) grow(id, rT(tid));
      if (!g) for (const gid of fr.keys()) if (gid !== id && isGroup(fr.get(gid)) && cross(rF(gid), rF(id))) grow(id, rF(gid));
      if (grown.has(id) && g) for (const pid of [...fr.keys()]) if (pid !== id && !isGroup(fr.get(pid)) && cross(rF(id), rF(pid)) && grow(pid, rF(id))) todo.push(["f", pid]);
    }
  }
  if (!grown.size) return changes;
  const out = changes.map((c) => (c.coll === "frames" && grown.has(c.id) ? { ...c, data: grown.get(c.id) } : c));
  for (const [id, d] of grown) if (!changes.some((c) => c.coll === "frames" && c.id === id)) out.push(putFrame(id, d));
  return out;
}
// 書いている途中の変更（"入れ物/id" → 中身）。保存先から届いた中身に重ねて、書き終わるまで画面から消えないようにする
export const PEND = new Map();
export function overlayPending(coll?, m?, norm?) {
  for (const [k, p] of PEND) { const i = k.indexOf("/"); if (k.slice(0, i) !== coll) continue; const id = k.slice(i + 1); if (p.data) m.set(id, norm ? norm(p.data) : p.data); else m.delete(id); }
}
export function apply(changes?, pushUndo = true) {
  if (!ST.canWrite || !ST.db || !changes.length) return;
  if (pushUndo) changes = withCover(changes);
  if (pushUndo) {
    undoStack.push(changes.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null })));
    if (undoStack.length > 80) undoStack.shift();
  }
  for (const c of changes) (c.data ? S[c.coll].set(c.id, c.data) : S[c.coll].delete(c.id));
  requestRender();
  pendingWrites += changes.length; setStatus("saving");
  for (const c of changes) {
    const k = c.coll + "/" + c.id, tok = {}; PEND.set(k, { data: c.data, tok });
    const done = () => { const q = PEND.get(k); if (q && q.tok === tok) PEND.delete(k); };
    queue = queue.then(() => writeOne(c)).then(() => { done(); if (--pendingWrites === 0) setStatus("saved"); else if (pendingWrites > 5) setStatus("saving", `保存中…（残り ${pendingWrites}）`); }, (e) => { done(); pendingWrites--; writeFailed(e); });
  }
}
export function writeFailed(e?) {
  const code = e && e.code;
  if (code === "invalid_argument" || code === "not_granted" || code === "revoked") { ST.canWrite = false; setStatus("err", "保存できません（見るだけの表示です）"); render(); renderPanel(true); }
  else if (code === "quota_exceeded") setStatus("err", "保存先がいっぱいで保存できません。使っていない表や線を消してください");
  else if (code === "resource_exhausted") setStatus("err", "保存が混み合っています。少し待ってからもう一度操作してください");
  else setStatus("err", "保存できませんでした。もう一度操作してください");
}
export function undo() {
  const u = undoStack.pop();
  if (!u) return;
  apply(u.map((c) => ({ coll: c.coll, id: c.id, data: c.data })), false);
  if (ST.sel && !S[ST.sel.type === "table" ? "tables" : ST.sel.type === "edge" ? "edges" : "frames"].has(ST.sel.id)) ST.sel = null;
  renderHead();
  renderPanel(true);
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  window.addEventListener("beforeunload", (ev) => { if (pendingWrites > 0) { ev.preventDefault(); ev.returnValue = ""; } });
  $("undo").onclick = undo;
}

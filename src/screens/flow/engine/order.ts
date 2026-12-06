// 重なりの順番（前へ・後ろへ）
import { S, ST, num, selIds } from "./core";
import { apply, putN, setStatus } from "./save";

// ---------- 重なりの順番（前へ・後ろへ） ----------
// 図形の z（数）が大きいほど前。z のない図形は 0 で、同じ z どうしは置いた順。
// 最前面・最背面：選んだ図形をまとめて、いちばん前・いちばん後ろへ（選んだ物どうしの順番は保つ）
// 前へ・後ろへ：選んだ図形と重なっている図形のうち、すぐ前（後ろ）にある物の1つ前（後ろ）へ
export const zOf = (n?) => (n && num(n.z) ? n.z : 0);
export function maxZ() { let m = -Infinity, any = false; for (const n of S.nodes.values()) if (num(n.z)) { any = true; m = Math.max(m, n.z); } return any ? Math.max(m, 0) : -Infinity; }
// 描く順（後ろから前へ）
export function nodeOrder() { const ids = [...S.nodes.keys()], at = new Map(ids.map((id, i) => [id, i])); return ids.sort((a, b) => zOf(S.nodes.get(a)) - zOf(S.nodes.get(b)) || at.get(a) - at.get(b)); }
export const overlaps = (a?, b?) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export function reorder(op?) {
  if (!ST.canWrite) return;
  const ids = selIds("n"); if (!ids.length) return;
  const order = nodeOrder(), pos = new Map(order.map((id, i) => [id, i])), picked = new Set(ids);
  const mine = ids.slice().sort((a, b) => pos.get(a) - pos.get(b)); // 選んだ物の今の順（後ろから）
  const zs = order.map((id) => zOf(S.nodes.get(id))), ch = [];
  const put = (id?, z?) => { const n = S.nodes.get(id); if (n && n.z !== z) ch.push(putN(id, { ...n, z })); };
  if (op === "front") { let z = Math.max(0, ...zs); for (const id of mine) put(id, ++z); }
  else if (op === "back") { let z = Math.min(0, ...zs) - mine.length; for (const id of mine) put(id, z++); }
  else {
    const fwd = op === "forward";
    for (const id of fwd ? mine.slice().reverse() : mine) {
      const n = S.nodes.get(id), i = pos.get(id);
      // 重なっている、選んでいない図形のうち、すぐ前（後ろ）のもの
      let j = -1; for (let k = fwd ? i + 1 : i - 1; fwd ? k < order.length : k >= 0; k += fwd ? 1 : -1) { const o = S.nodes.get(order[k]); if (!picked.has(order[k]) && overlaps(n, o)) { j = k; break; } }
      if (j < 0) continue;
      const zj = zOf(S.nodes.get(order[j])), nb = order[j + (fwd ? 1 : -1)], zn = nb !== undefined ? zOf(S.nodes.get(nb)) : zj + (fwd ? 2 : -2);
      put(id, zn !== zj ? (zj + zn) / 2 : zj + (fwd ? 0.5 : -0.5));
    }
  }
  if (ch.length) { apply(ch); setStatus("idle", { front: "いちばん前にしました", back: "いちばん後ろにしました", forward: "1つ前にしました", backward: "1つ後ろにしました" }[op]); }
  else setStatus("idle", op === "forward" || op === "front" ? "これより前に重なっている物はありません" : "これより後ろに重なっている物はありません");
}

// 増えた表を見失わない（NEW の印・知らせ）
import { $, F, H, S, ST, T, esc, loaded, stage } from "./core";
import { W, isGroup, requestRender } from "./render";
import { contentBounds, fitTo, viewCenter } from "./view";
import { select } from "./panel";

// ---------- 増えた表を見失わない ----------
// 自分で足した表：その表まで画面を動かし、ピンクの枠を数秒点滅させる。
// ほかの人や Claude が足した表・前に開いたときから増えた表：画面の上に知らせを出し、「見に行く」で1つずつ案内。表には「NEW」が付く（5分で消える）
export const NEWT = new Map();
export const SEEN_KEY = () => "er-seen-tables:" + location.pathname + (window.__erDb ? window.__erDb.base() : ""); // ER図ごと（アーティファクトでは ER図をいくつも持てる）
export function loadSeen() { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY()) || "null"); return Array.isArray(v) ? new Set(v) : null; } catch (_) { return null; } }
export function saveSeen() { try { localStorage.setItem(SEEN_KEY(), JSON.stringify([...S.tables.keys()])); } catch (_) {} }
export function goTable(id?) { const t = T(id); if (!t) return; fitTo({ x: t.x - 160, y: t.y - 120, w: W(t) + 320, h: Math.min(H(t), 900) + 240 }, 30, 1); }
export function flagNew(id?, ms?) { const at = Date.now(); NEWT.set(id, at); setTimeout(() => { if (NEWT.get(id) === at) { NEWT.delete(id); requestRender(); } }, ms); }
export function noteLocalAdd(id?) { if (ST.seenIds) ST.seenIds.add(id); flagNew(id, 6000); requestRender(); saveSeen(); }
export function markNew(ids?, how?) {
  ids = ids.filter((id) => S.tables.has(id));
  if (!ids.length) return;
  for (const id of ids) flagNew(id, 5 * 60 * 1000);
  ST.newQueue = ids; ST.newIdx = 0;
  const box = $("newtoast"), names = ids.map((id) => { const t = S.tables.get(id); return t.label ? `${t.label}（${t.name}）` : t.name; });
  const head = how === "since" ? "前に開いたときから増えた表" : "表が追加されました";
  box.innerHTML = `<b>${esc(head)}：${ids.length}</b><span class="nt-names">${names.slice(0, 3).map(esc).join("、")}${names.length > 3 ? ` ほか${names.length - 3}` : ""}</span><button type="button" class="btn small primary" id="nt-go">見に行く${ids.length > 1 ? `（1/${ids.length}）` : ""}</button><button type="button" class="btn small" id="nt-close" aria-label="知らせを閉じる">×</button>`;
  box.hidden = false;
  $("nt-go").onclick = () => {
    const id = ST.newQueue[ST.newIdx % ST.newQueue.length];
    if (S.tables.has(id)) { select({ type: "table", id }); goTable(id); }
    ST.newIdx++;
    if (ST.newQueue.length > 1) $("nt-go").textContent = `次へ（${(ST.newIdx % ST.newQueue.length) + 1}/${ST.newQueue.length}）`;
  };
  $("nt-close").onclick = () => { box.hidden = true; };
  requestRender();
}
// 新しい枠・グループの置き場所：画面の真ん中に近くて、表（大枠なら枠・グループも、グループならほかのグループも）にかからない所
export function freeSpot(w?, h?, grp?) {
  const [cx, cy] = viewCenter(), M = 50;
  const rects = [...S.tables.keys()].map((k) => { const t = T(k); return [t.x, t.y, t.x + W(t), t.y + H(t)]; });
  for (const [k] of S.frames) { const f = F(k); if (!grp || isGroup(f)) rects.push([f.x, f.y, f.x + f.w, f.y + f.h]); }
  const free = (x?, y?) => rects.every((r) => x + w + M <= r[0] || x - M >= r[2] || y + h + M <= r[1] || y - M >= r[3]);
  const step = 60, N = 60, cand = [];
  for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) cand.push([i * step, j * step]);
  cand.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));
  for (const [dx, dy] of cand) { const x = Math.round(cx - w / 2 + dx), y = Math.round(cy - h / 2 + dy); if (free(x, y)) return [x, y]; }
  const b = contentBounds(); return b ? [Math.round(b.x + b.w + 200), Math.round(b.y)] : [Math.round(cx - w / 2), Math.round(cy - h / 2)];
}
export function goRect(x?, y?, w?, h?) {
  const r = stage.getBoundingClientRect(), sx = x * ST.view.k + ST.view.x, sy = y * ST.view.k + ST.view.y;
  if (sx >= 0 && sy >= 0 && sx + w * ST.view.k <= r.width && sy + h * ST.view.k <= r.height && ST.view.k >= 0.35) return; // もう見えている
  fitTo({ x: x - 240, y: y - 160, w: w + 480, h: h + 320 }, 30, 1);
}
export function checkNewTables() {
  if (!(loaded.tables && loaded.edges && loaded.frames)) return;
  const ids = [...S.tables.keys()];
  if (ST.seenIds === null) {
    const prev = loadSeen();
    ST.seenIds = new Set(ids);
    if (prev) { const added = ids.filter((id) => !prev.has(id)); if (added.length) markNew(added, "since"); }
    saveSeen(); return;
  }
  const added = ids.filter((id) => !ST.seenIds.has(id));
  for (const id of ids) ST.seenIds.add(id);
  if (added.length) markNew(added, "remote");
  saveSeen();
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  { const bk = document.querySelector<HTMLElement>("header .back"); if (bk && /^\/b\//.test(location.pathname)) bk.hidden = false; }
}

// 見る範囲（動かす・拡大・全体を表示）と、列の論理名の表示の切りかえ
import { $, F, H, S, ST, T, stage, svg, world } from "./core";
import { W, requestRender } from "./render";
import { placeNoteEdit } from "./notes";
import { renderPanel } from "./panel";
import { placeCollab } from "./collab";

// ---------- view ----------
export function applyView() { world.setAttribute("transform", `translate(${ST.view.x},${ST.view.y}) scale(${ST.view.k})`); const gs = 24 * ST.view.k; stage.style.backgroundSize = `${gs}px ${gs}px`; stage.style.backgroundPosition = `${ST.view.x % gs}px ${ST.view.y % gs}px`; placeCollab(); placeNoteEdit(); $("zv").textContent = Math.round(ST.view.k * 100) + "%"; if (S.frames.size) requestRender(); }
export function fitTo(b?, pad = 40, maxK = 1.2) {
  const r = stage.getBoundingClientRect();
  if (!b || b.w <= 0 || b.h <= 0) return;
  const k = Math.max(0.05, Math.min((r.width - pad * 2) / b.w, (r.height - pad * 2) / b.h, maxK));
  ST.view = { k, x: (r.width - b.w * k) / 2 - b.x * k, y: (r.height - b.h * k) / 2 - b.y * k };
  applyView();
}
export function contentBounds() {
  const xs = [], ys = [], xe = [], ye = [];
  for (const [id] of S.frames) { const f = F(id); xs.push(f.x); ys.push(f.y); xe.push(f.x + f.w); ye.push(f.y + f.h); }
  for (const [id] of S.tables) { const t = T(id); xs.push(t.x); ys.push(t.y); xe.push(t.x + W(t)); ye.push(t.y + H(t)); }
  for (const [, n] of S.notes) { xs.push(n.x); ys.push(n.y); xe.push(n.x + n.w); ye.push(n.y + n.h); }
  if (!xs.length) return null;
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xe) - x, h: Math.max(...ye) - y };
}
export const fitAll = () => fitTo(contentBounds(), 24);
export function zoomAt(f?, cx?, cy?) { const k = Math.max(0.05, Math.min(3, ST.view.k * f)); ST.view.x = cx - (cx - ST.view.x) * (k / ST.view.k); ST.view.y = cy - (cy - ST.view.y) * (k / ST.view.k); ST.view.k = k; applyView(); }
export function toWorld(ev?) { const r = svg.getBoundingClientRect(); return [(ev.clientX - r.left - ST.view.x) / ST.view.k, (ev.clientY - r.top - ST.view.y) / ST.view.k]; }
export function viewCenter() { const r = stage.getBoundingClientRect(); return [(r.width / 2 - ST.view.x) / ST.view.k, (r.height / 2 - ST.view.y) / ST.view.k]; }

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  stage.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const r = stage.getBoundingClientRect();
    if (ev.ctrlKey || ev.metaKey) zoomAt(Math.exp(-ev.deltaY * 0.01), ev.clientX - r.left, ev.clientY - r.top);
    else { ST.view.x -= ev.deltaX; ST.view.y -= ev.deltaY; applyView(); }
  }, { passive: false });
  $("z-in").onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1.25, r.width / 2, r.height / 2); };
  $("z-out").onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(0.8, r.width / 2, r.height / 2); };
  $("z-fit").onclick = fitAll;
  { // 列の論理名の表示・非表示（見る人ごとに覚える。保存先のデータは変えない）
    const tg = $("tog-logical");
    tg.checked = ST.showLogical;
    tg.addEventListener("change", () => {
      ST.showLogical = tg.checked;
      try { localStorage.setItem("er-show-logical", ST.showLogical ? "1" : "0"); } catch (_) {}
      requestRender(); renderPanel(true);
    });
  }
}

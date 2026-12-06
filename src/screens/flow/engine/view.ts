// 見る範囲（動かす・拡大・全体を見る）
import { FUI } from "../ui.svelte";
import { $, F, S, ST, T, isGroup, stage, svg, world } from "./core";
import { placeEditor } from "./textedit";
import { placeStk } from "./stk";
import { placeCollab } from "./collab";

// ---------- 見る範囲（動かす・拡大） ----------
export function applyView() {
  world.setAttribute("transform", `translate(${ST.view.x},${ST.view.y}) scale(${ST.view.k})`);
  const g = 24 * ST.view.k;
  stage.style.backgroundSize = `${g}px ${g}px`;
  stage.style.backgroundPosition = `${ST.view.x % g}px ${ST.view.y % g}px`;
  FUI.zoom = Math.round(ST.view.k * 100) + "%"; // 倍率（Svelte の枠が描く。ui.svelte.ts）
  placeCollab(); placeEditor(); placeStk();
}
export function fitTo(b?, pad = 60, maxK = 1) {
  const r = stage.getBoundingClientRect();
  if (!b || b.w <= 0 || b.h <= 0) return;
  const k = Math.max(0.1, Math.min((r.width - pad * 2 - 110) / b.w, (r.height - pad * 2) / b.h, maxK));
  ST.view = { k, x: (r.width + 100 - b.w * k) / 2 - b.x * k, y: (r.height - b.h * k) / 2 - b.y * k };
  applyView();
}
export function contentBounds() {
  const xs = [], ys = [], xe = [], ye = [];
  for (const [id] of S.frames) { const f = F(id); xs.push(f.x); ys.push(f.y - (isGroup(f) ? 14 : 0)); xe.push(f.x + f.w); ye.push(f.y + f.h); }
  for (const [id] of S.nodes) { const n = T(id); xs.push(n.x); ys.push(n.y); xe.push(n.x + n.w); ye.push(n.y + n.h); }
  if (!xs.length) return null;
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xe) - x, h: Math.max(...ye) - y };
}
export const fitAll = () => fitTo(contentBounds(), 40, 1);
export function zoomAt(f?, cx?, cy?) { const k = Math.max(0.1, Math.min(3, ST.view.k * f)); ST.view.x = cx - (cx - ST.view.x) * (k / ST.view.k); ST.view.y = cy - (cy - ST.view.y) * (k / ST.view.k); ST.view.k = k; applyView(); }
export function toWorld(ev?) { const r = svg.getBoundingClientRect(); return [(ev.clientX - r.left - ST.view.x) / ST.view.k, (ev.clientY - r.top - ST.view.y) / ST.view.k]; }
export function viewCenter() { const r = stage.getBoundingClientRect(); return [(r.width / 2 + 50 - ST.view.x) / ST.view.k, (r.height / 2 - ST.view.y) / ST.view.k]; }

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  $("z-in").onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1.2, r.width / 2, r.height / 2); };
  $("z-out").onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1 / 1.2, r.width / 2, r.height / 2); };
  $("z-fit").onclick = fitAll;
  svg.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect();
    if (ev.ctrlKey || ev.metaKey) zoomAt(Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.0105)), ev.clientX - r.left, ev.clientY - r.top);
    else { ST.view.x -= ev.shiftKey && !ev.deltaX ? ev.deltaY : ev.deltaX; ST.view.y -= ev.shiftKey && !ev.deltaX ? 0 : ev.deltaY; applyView(); }
  }, { passive: false });
}

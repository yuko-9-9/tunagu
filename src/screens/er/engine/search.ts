// 表を探す
import { $, S, esc } from "./core";
import { schT } from "./schema";
import { select } from "./panel";

// ---------- search ----------
export const q = $("q"), qlist = $("qlist");
export let hits = [], hi = 0;
export function drawHits() {
  qlist.innerHTML = hits.map(([id, t], i) => `<li role="option" aria-selected="${i === hi}" data-i="${i}">${esc(t.name)}${t.label ? ` <small style="display:inline">${esc(t.label)}</small>` : ""}<small>${esc((schT(t.name)?.doc || "").slice(0, 40))}</small></li>`).join("");
  qlist.hidden = !hits.length; q.setAttribute("aria-expanded", (hits.length > 0) as any);
  qlist.querySelectorAll("li").forEach((li) => (li.onmousedown = (ev?) => { ev.preventDefault(); pick(+li.dataset.i); }));
}
export function pick(i?) { const h = hits[i]; if (!h) return; q.value = h[1].name; hits = []; drawHits(); select({ type: "table", id: h[0] }, true); }

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  q.addEventListener("input", () => {
    const s = q.value.trim();
    hits = s ? [...S.tables].filter(([, t]) => t.name.toLowerCase().includes(s.toLowerCase()) || (t.label || "").includes(s) || (schT(t.name)?.doc || "").includes(s)).slice(0, 12) : [];
    hi = 0; drawHits();
  });
  q.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") { hi = Math.min(hi + 1, hits.length - 1); drawHits(); ev.preventDefault(); }
    else if (ev.key === "ArrowUp") { hi = Math.max(hi - 1, 0); drawHits(); ev.preventDefault(); }
    else if (ev.key === "Enter") { pick(hi); ev.preventDefault(); }
    else if (ev.key === "Escape") { hits = []; drawHits(); }
  });
  q.addEventListener("blur", () => setTimeout(() => { hits = []; drawHits(); }, 120));
}

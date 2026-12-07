// 題名と説明（meta/page）
import { $, APP_VIEW, S, ST } from "./core";
import { apply } from "./save";

// ---------- title & subtitle (meta/page) ----------
export const hTitle = $("h-title"), hSub = $("h-sub");
export const HEAD0 = { title: hTitle.value, sub: hSub.value };
export function renderHead() {
  const m = S.meta.get("page") || {};
  if (document.activeElement !== hTitle) hTitle.value = typeof m.title === "string" && m.title ? m.title : HEAD0.title;
  if (document.activeElement !== hSub) hSub.value = typeof m.sub === "string" ? m.sub : HEAD0.sub;
  hTitle.readOnly = hSub.readOnly = !ST.canWrite;
  if (!window.__view || window.__view === APP_VIEW) document.title = hTitle.value || "ER図";
}
export function saveHead() {
  if (!ST.canWrite || !ST.db) return;
  const d = { ...(S.meta.get("page") || {}), title: hTitle.value.trim() || HEAD0.title, sub: hSub.value.trim() };
  apply([{ coll: "meta", id: "page", data: d }]); renderHead();
  if (window.__onErTitle) window.__onErTitle(d.title); // アーティファクト：あとから作った ER図なら、一覧の名前も合わせる
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  for (const inp of [hTitle, hSub]) {
    inp.addEventListener("change", saveHead);
    inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") inp.blur(); else if (ev.key === "Escape") { inp.value = ""; inp.blur(); renderHead(); } });
  }
}

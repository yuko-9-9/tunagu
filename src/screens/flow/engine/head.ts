// 題名・変更の履歴・図の種類を変える
import { FUI, FA } from "../ui.svelte";
import { $, FLOW_USE, KINDS, ROOT, S, ST, VALID, clone, esc, kind, loaded, svg } from "./core";
import { setSel } from "./select";
import { requestRender } from "./render";
import { apply, setStatus } from "./save";
import { renderPalette } from "./palette";
import { pageTitle, renderPanel } from "./panel";
import { emptyCheck } from "./stk";
import { IC, me, nameOf } from "./collab";
import { refreshFaces } from "./start";

// ---------- 題名 ----------
export const titleIn = $("title");
export function renderHead() {
  if (ROOT.activeElement !== titleIn) titleIn.value = pageTitle(); titleIn.readOnly = !ST.canWrite;
  const K = KINDS[kind()], kb = $("kind"), sw = canSwitchKind();
  if (kb) FUI.kind = { set: true, html: K.icon + esc(K.name) + (sw ? IC("chevron", "sm") : ""), bg: K.bg, fg: K.fg, can: sw, title: sw ? "図の種類を変える（中身はそのまま）" : "" }; // 種類のボタン（Svelte の枠）
  svg.setAttribute("aria-label", K.name);
  if (!window.__view) document.title = pageTitle() + "｜" + K.name;
}
// ---------- 変更の履歴（src/kit/history.ts） ----------
export const CONTENT = ["nodes", "links", "frames", "meta"];
export const snapshotNow = () => Object.fromEntries(CONTENT.map((c) => [c, Object.fromEntries([...S[c]].map(([id, v]) => [id, clone(v)]))]));
export let histStore = null;
export async function getHist() {
  if (histStore) return histStore;
  let s = null; try { s = await FLOW_USE("history"); } catch (_) {} // アプリ：/api/b/<id>/history
  histStore = s || (window.ErHistory && ST.db ? window.ErHistory.dbStore(ST.db) : null); // アーティファクト：保存先の history
  return histStore;
}
export const histOpts = (store?) => ({
  store, snapshot: snapshotNow, kind: kind(), title: pageTitle(), me, nameOf, canWrite: ST.canWrite, save: window.__flowSave,
  restore: async (snap?) => { const ch = window.ErHistory.changesTo(snapshotNow(), snap, CONTENT).filter((c) => !c.data || VALID[c.coll](c.data)); setSel([]); apply(ch); return ch.length; },
});
// 開いたときの自動保存（読み込みが終わって少したってから。名前が分かってから）
export function autoHist() { setTimeout(async () => { const st = await getHist(); if (st && window.ErHistory && loaded.nodes) window.ErHistory.auto(histOpts(st)); }, 1500); }
// ---------- 図の種類を変える（自由ボード・フローチャート・付箋ボード・画面遷移図。中身は同じ形なのでそのまま） ----------
export const BOARD_ID = (location.pathname.match(/^\/b\/([A-Za-z0-9_-]+)/) || [])[1] || null;
export const canSwitchKind = () => ST.canWrite && !!(window.__onKindChange || BOARD_ID);
// 種類が変わったとき：置く物・右の欄・題名の印を作り直す（中身はそのまま）
export function rekind() { ST.ovTab = null; renderPalette(); renderHead(); renderPanel(true); requestRender(); emptyCheck(); refreshFaces(); }

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  titleIn.addEventListener("keydown", (ev) => { if (ev.key === "Enter") titleIn.blur(); if (ev.key === "Escape") { titleIn.value = pageTitle(); titleIn.blur(); } });
  titleIn.addEventListener("change", () => { const v = titleIn.value.trim(); if (!v || v === pageTitle()) { titleIn.value = pageTitle(); return; } const p = S.meta.get("page") || {}; apply([{ coll: "meta", id: "page", data: { ...p, title: v.slice(0, 200), sub: p.sub || "" } }]); renderHead(); if (window.__onFlowTitle) window.__onFlowTitle(v.slice(0, 200)); });
  if (/^\/b\//.test(location.pathname)) { const bk = $("back"); bk.hidden = false; bk.href = window.erProfile ? window.erProfile.withAs("/") : "/"; }
  $("hist").onclick = async () => { const st = await getHist(); if (!st || !window.ErHistory) { setStatus("err", "履歴が使えません"); return; } window.ErHistory.open(histOpts(st)); };
  // メニューは Svelte（FlowShell.svelte）。開いたときの中身と、選んだときの動きをここで渡す（ui.svelte.ts の FA）
  FA.canSwitchKind = canSwitchKind;
  FA.kindItems = () => Object.entries(KINDS).map(([k, v]) => ({ k, name: v.name, sub: v.sub || "", icon: v.icon, bg: v.bg, fg: v.fg, on: k === kind() }));
  FA.setKind = async (k?) => {
    if (k === kind()) return;
    try {
      if (window.__onKindChange) await window.__onKindChange(k); // アーティファクト：図の一覧（flows）に入れる
      else { const r = await fetch((window.erProfile ? window.erProfile.withAs : (u) => u)("/api/boards/" + BOARD_ID), { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: k }) }); if (!r.ok) throw new Error(await r.text()); }
    } catch (e) { setStatus("err", "種類を変えられませんでした"); return; }
    window.__flowKind = k; rekind(); setStatus("idle", KINDS[k].name + "にしました");
  };
}

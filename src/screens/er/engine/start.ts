// 読み込み（保存先につなぐ）・変更の履歴・設計ボードツールから使う入口（window.__erApp）
import { $, S, ST, VALID, clone, esc, loaded, normTable, panel, undoStack } from "./core";
import { applySchema } from "./schema";
import { requestRender } from "./render";
import { commitNoteEdit, placeStk } from "./notes";
import { applyView, fitAll } from "./view";
import { apply, overlayPending, pendingWrites, setStatus } from "./save";
import { renderPanel, select } from "./panel";
import { renderHead } from "./head";
import { NEWT, checkNewTables } from "./newtables";
import { CM, closeThread, initCollab, me, nameOf } from "./collab";

// ---------- data ----------
export function showMsg(html?) { $("msg").style.display = html ? "grid" : "none"; $("msgtext").innerHTML = html || ""; }
export function toolsState() { for (const k of ["add-table", "add-frame", "add-group", "add-note", "tidy", "undo"]) $(k).disabled = !ST.canWrite; }
// 図どうしのリンク：その表を選んで、まん中に（まだ読み込めていなければ、届いたら）
export let pendingFocus; // アプリ：/b/<id>#go-<表の id> で開いたとき
// ---------- 変更の履歴（src/kit/history.ts） ----------
export const CONTENT = ["tables", "edges", "frames", "meta", "notes"];
export const snapshotNow = () => Object.fromEntries(CONTENT.map((c) => [c, Object.fromEntries([...S[c]].map(([id, v]) => [id, clone(v)]))]));
export let histStore = null;
export async function getHist() {
  if (histStore) return histStore;
  let s = null; try { s = await window.claude.use("history"); } catch (_) {} // アプリ：/api/b/<id>/history
  histStore = s || (window.ErHistory && ST.db ? window.ErHistory.dbStore(ST.db) : null); // アーティファクト：保存先の history
  return histStore;
}
export const histOpts = (store?) => ({
  store, snapshot: snapshotNow, kind: "er", title: ($("h-title") && $("h-title").value) || "ER図", me, nameOf, canWrite: ST.canWrite, save: window.__flowSave,
  restore: async (snap?) => { const ch = window.ErHistory.changesTo(snapshotNow(), snap, CONTENT).filter((c) => !c.data || (VALID[c.coll] ? VALID[c.coll](c.data) : true)).map((c) => (c.coll === "tables" && c.data ? { ...c, data: normTable(c.data) } : c)); select(null); apply(ch); return ch.length; },
});
export function onData() {
  const all = loaded.tables && loaded.edges && loaded.frames;
  if (all && !ST.fitted) { ST.fitted = true; fitAll(); setTimeout(async () => { const st = await getHist(); if (st && window.ErHistory) window.ErHistory.auto(histOpts(st)); }, 1500); }
  if (all && pendingFocus && S.tables.has(pendingFocus)) { const f = pendingFocus; pendingFocus = null; select({ type: "table", id: f }, true); }
  if (all) showMsg(!S.tables.size && !S.frames.size ? "" : "");
  requestRender(); renderPanel();
}
export async function start() {
  toolsState(); renderPanel(true);
  if (!window.claude || typeof window.claude.use !== "function") { showMsg(window.__erUse ? "この表示では保存先が使えません。claude.ai で開いてください。" /* 設計ボードツール（window.__erUse がある）を claude.ai の外で開いたとき */ : "保存先につながりません。図の一覧から開き直してください。"); setStatus("err", "保存先が使えません"); return; }
  ST.db = await (window.__erUse ? window.__erUse("db") : window.claude.use("db")); // アーティファクトでは、ER図を切りかえられる入れ物（tools/artifact_erdb.js）
  if (!ST.db) { showMsg("保存先が使えません。サインインしているか確かめてください。"); setStatus("err", "保存先が使えません"); return; }
  try { const user = await window.claude.use("user"); const c = user ? await user.can("data.write") : null; ST.canWrite = c !== false; } catch (_) { ST.canWrite = true; }
  toolsState(); setStatus(ST.canWrite ? "idle" : "ro");
  const timer = setTimeout(() => { if (!(loaded.tables && loaded.edges && loaded.frames)) { showMsg("保存先にまだ届きません。通信の状態を確かめてください。"); setStatus("err", "読み込めていません"); } }, 10000);
  ST.db.collection("meta").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (VALID.meta(v)) m.set(d.id, v); } overlayPending("meta", m); S.meta = m; renderHead(); applySchema(); }, () => {});
  renderHead();
  for (const coll of ["tables", "edges", "frames"]) {
    ST.db.collection(coll).onSnapshot((snap) => {
      const m = new Map();
      for (const d of snap.docs) { const v = d.data(); if (VALID[coll](v)) m.set(d.id, coll === "tables" ? normTable(v) : v); }
      overlayPending(coll, m, coll === "tables" ? normTable : null);
      S[coll] = m;
      loaded[coll] = true;
      if (loaded.tables && loaded.edges && loaded.frames) { clearTimeout(timer); showMsg(""); if ($("status").textContent === "読み込み中…") setStatus(ST.canWrite ? "idle" : "ro"); }
      onData(); checkNewTables();
    }, (err) => { clearTimeout(timer); loaded[coll] = true; showMsg("保存先から読み込めませんでした（" + esc(err && err.code) + "）。"); setStatus("err", "読み込めませんでした"); });
  }
  // 付箋（なくても読み込みは終わる）
  ST.db.collection("notes").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (VALID.notes(v)) m.set(d.id, v); } overlayPending("notes", m); S.notes = m; if (ST.sel?.type === "note" && !m.has(ST.sel.id)) ST.sel = null; requestRender(); if (ST.sel?.type === "note") renderPanel(); }, () => {});
  initCollab();
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  pendingFocus = window.ErLinks && !window.__boards ? ErLinks.takeGo() : null;
  window.__erApp = {
    focus(id?) { if (loaded.tables && S.tables.has(id)) select({ type: "table", id }, true); else pendingFocus = id; },
    busy: () => pendingWrites > 0,
    // 別の ER図に切りかえる前に、表示と元に戻すの記録を空にする（中身は保存先から届き直す）
    reset() {
      if (ST.noteEdit) { ST.noteEdit = null; $("nted").hidden = true; }
      ST.sel = null; ST.act = null; ST.fitted = false; ST.stkPal = false; ST.stkDel = false; pendingFocus = null; ST.seenIds = null;
      NEWT.clear(); ST.newQueue = []; ST.newIdx = 0; $("newtoast").hidden = true; // 前の ER図の「表が追加されました」と NEW の印を持ちこさない（複製した ER図は表の id が同じなので）
      undoStack.length = 0;
      loaded.tables = loaded.edges = loaded.frames = false;
      for (const c of ["tables", "edges", "frames", "meta", "notes"]) S[c] = new Map();
      CM.list = new Map(); CM.reacts = new Map();
      if (typeof closeThread === "function") closeThread();
      renderHead(); applySchema(); requestRender(); renderPanel(true);
    },
  };
  if (!window.__boards) window.__focusHere = (id?) => window.__erApp.focus(id);
  if (window.ErLinks) ErLinks.styleInto(document);
  if (window.UIKit) { window.UIKit.styleInto(document); window.UIKit.decorate(document); }
  if (window.UIKit) window.UIKit.panelToggle({ panel, btn: $("pn-tog"), key: "er", onChange: () => { if (typeof placeStk === "function") placeStk(); } }); // 右の欄を開け閉めする（人ごとに覚える）
  $("hist").onclick = async () => { const st = await getHist(); if (!st || !window.ErHistory) { setStatus("err", "履歴が使えません"); return; } window.ErHistory.open(histOpts(st)); };
  { // 付箋の文字の欄
    const ta = $("nted");
    ta.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Escape" || ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter")) { ev.preventDefault(); commitNoteEdit(); } });
    ta.addEventListener("blur", () => setTimeout(() => { if (ST.noteEdit && document.activeElement !== ta && !$("stk").contains(document.activeElement)) commitNoteEdit(); }, 0));
    ta.addEventListener("pointerdown", (ev) => ev.stopPropagation());
  }
  window.addEventListener("resize", () => { if (!ST.sel) requestRender(); });
  applyView();
  start();
}

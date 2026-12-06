// 読み込み（保存先につなぐ）と、設計ボードツールから使う入口（window.__flowApp）
import { FUI } from "../ui.svelte";
import { FLOW_USE, LINKS, S, SEL, ST, VALID, esc, isBoard, loaded, redoStack, selOne, undoStack } from "./core";
import { requestRender } from "./render";
import { applyView, fitAll } from "./view";
import { PEND, overlayPending, setStatus } from "./save";
import { renderPalette } from "./palette";
import { cancelEdit } from "./textedit";
import { goNode, renderPanel } from "./panel";
import { autoHist, renderHead } from "./head";
import { emptyCheck, showMsg } from "./stk";
import { PROF, closeThread, cmMode, initCollab, openTh, resolveProfiles, setCmMode } from "./collab";

// ---------- 読み込み ----------
export let fitted = false;
export let pendingFocus; // アプリ：/b/<id>#go-<図形の id> で開いたとき
export async function start() {
  renderPanel(true);
  if (!window.__flowUse && (!window.claude || typeof window.claude.use !== "function")) { showMsg("保存先につながりません。図の一覧から開き直してください。"); setStatus("err", "保存先が使えません"); return; }
  ST.db = await FLOW_USE("db");
  try { ST.IMGS = (await FLOW_USE("images")) || false; } catch (_) { ST.IMGS = false; } // 画像の保存先（アプリだけ）
  if (!ST.db) { showMsg("保存先が使えません。"); setStatus("err", "保存先が使えません"); return; }
  try { const user = await FLOW_USE("user"); const c = user ? await user.can("data.write") : null; ST.canWrite = c !== false; } catch (_) { ST.canWrite = true; }
  setStatus(ST.canWrite ? "idle" : "ro"); renderHead();
  FUI.paletteOff = !ST.canWrite; FUI.arrangeOff = !ST.canWrite; // パレット・「整える」（Svelte の枠）
  const timer = setTimeout(() => { if (window.__flowUse && window.__view !== "flow") return; if (!(loaded.nodes && loaded.links && loaded.frames)) { showMsg("保存先にまだ届きません。通信の状態を確かめてください。"); setStatus("err", "読み込めていません"); } }, 10000);
  ST.db.collection("votes").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (VALID.votes(v)) m.set(d.id, v); } overlayPending("votes", m); S.votes = m; refreshFaces(); requestRender(); if (isBoard() && !ST.editing) renderPanel(); }, () => {});
  ST.db.collection("meta").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (VALID.meta(v)) m.set(d.id, v); } overlayPending("meta", m); S.meta = m; renderHead(); if (!SEL.size) renderPanel(); }, () => {});
  for (const coll of ["nodes", "links", "frames"]) {
    ST.db.collection(coll).onSnapshot((snap) => {
      const m = new Map();
      for (const d of snap.docs) { const v = d.data(); if (VALID[coll](v)) m.set(d.id, v); }
      overlayPending(coll, m);
      S[coll] = m; loaded[coll] = true;
      if (coll === "nodes") refreshFaces();
      for (const k of [...SEL]) { const c2 = { n: "nodes", l: "links", f: "frames" }[k[0]]; if (c2 === coll && !m.has(k.slice(2))) SEL.delete(k); }
      ST.sel = SEL.size ? { size: SEL.size } : null;
      if (loaded.nodes && loaded.links && loaded.frames) {
        clearTimeout(timer);
        if (FUI.status === "読み込み中…") setStatus(ST.canWrite ? "idle" : "ro");
        if (!fitted) { fitted = true; if (S.nodes.size || S.frames.size) fitAll(); autoHist(); }
        if (pendingFocus && S.nodes.has(pendingFocus)) { const f = pendingFocus; pendingFocus = null; goNode(f); } // 別の図のリンクから来たとき
        emptyCheck();
      }
      requestRender(); renderPanel();
    }, (err) => { clearTimeout(timer); loaded[coll] = true; showMsg("保存先から読み込めませんでした（" + esc(err && err.code) + "）。"); setStatus("err", "読み込めませんでした"); });
  }
  initCollab().then(refreshFaces);
}
// 付箋ボード：書いた人・投票した人の名前と顔を引く（まだ知らない人だけ）
export function refreshFaces() {
  if (!isBoard()) return;
  const ids = new Set(); for (const n of S.nodes.values()) if (n.by) ids.add(n.by); for (const v of S.votes.values()) ids.add(v.by);
  const need = [...ids].filter((id) => !PROF.has(id)); if (need.length) resolveProfiles(need).then(() => { requestRender(); if (!SEL.size || selOne()) renderPanel(); });
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  pendingFocus = LINKS && !window.__flowUse ? LINKS.takeGo() : null;
  window.addEventListener("resize", () => requestRender());
  // 別のフローチャートに切りかえるとき（アーティファクト）：手元の状態を空にして、全体を見る表示に戻す
  window.__flowApp = {
    busy: () => ST.pendingWrites > 0,
    reset() {
      if (ST.editing) cancelEdit();
      ST.drag = null; ST.nodesOver = null; ST.CLIP = null;
      SEL.clear(); ST.sel = null; undoStack.length = 0; redoStack.length = 0; PEND.clear();
      S.nodes = new Map(); S.links = new Map(); S.frames = new Map(); S.meta = new Map(); S.votes = new Map();
      loaded.nodes = loaded.links = loaded.frames = false; fitted = false; ST.RC = { key: "", out: new Map() };
      ST.mmDraft = ""; ST.mmMsg = ""; ST.mmArm = false; ST.ovTab = null; pendingFocus = null;
      if (typeof openTh !== "undefined" && openTh) closeThread();
      if (typeof cmMode !== "undefined" && cmMode) setCmMode(false);
      renderPalette(); // 図の種類（window.__flowKind）が変わったかもしれないので、置く物を作り直す
      showMsg(""); setStatus(ST.canWrite ? "idle" : "ro"); renderHead(); requestRender(); renderPanel(true);
    },
    refit() { requestRender(); if (S.nodes.size || S.frames.size) fitAll(); },
    // 図どうしのリンク：その図形を選んで、まん中に（まだ読み込めていなければ、届いたら）
    focus(id?) { if (S.nodes.has(id) && loaded.nodes) goNode(id); else pendingFocus = id; },
  };
  if (!window.__flowUse) window.__focusHere = (id?) => window.__flowApp.focus(id);
  applyView();
  start();
}

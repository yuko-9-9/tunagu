// キーボード
import { FUI } from "../ui.svelte";
import { $, APP_VIEW, ROOT, S, SEL, ST, clone, isBoard, isScreen, selIds, selOne, stage, uid } from "./core";
import { setSel } from "./select";
import { fitAll } from "./view";
import { apply, putF, putL, putN, redo, undo } from "./save";
import { nextCode, nextFrom } from "./add";
import { startEdit } from "./textedit";
import { toggleVote } from "./panel";
import { cmMode, me } from "./collab";
import { pasteWithoutEvent } from "./paste";
import { reorder } from "./order";

// ---------- キーボード ----------
export let pasteN = 0, pasteFallback = 0;
export function deleteSel() {
  if (!ST.canWrite || !SEL.size) return;
  const nIds = new Set(selIds("n")), ch = [];
  for (const id of nIds) ch.push(putN(id, null));
  for (const [lid, l] of S.links) if (SEL.has("l:" + lid) || nIds.has(l.a.t) || nIds.has(l.b.t)) ch.push(putL(lid, null));
  for (const id of selIds("f")) ch.push(putF(id, null));
  setSel([]); apply(ch);
}
export function copySel(cut?) {
  const nIds = new Set(selIds("n")); if (!nIds.size && !selIds("f").length) return;
  ST.CLIP = { nodes: [...nIds].map((id) => [id, clone(S.nodes.get(id))]), links: [...S.links].filter(([, l]) => nIds.has(l.a.t) && nIds.has(l.b.t)).map(([id, l]) => [id, clone(l)]), frames: selIds("f").map((id) => [id, clone(S.frames.get(id))]) };
  // ほかのアプリに貼ったときは、図形の文字になる。この画面に貼り戻したときは、mark で「この画面でコピーした物」と分かる
  ST.CLIP.mark = uid("clip"); ST.CLIP.text = [...nIds].map((id) => String((S.nodes.get(id) || {}).text || "").trim()).filter(Boolean).join("\n");
  pasteN = 0;
  if (cut) deleteSel();
}
export function paste() {
  if (!ST.CLIP || !ST.canWrite) return;
  pasteN++; const off = 32 * pasteN, map = new Map(), ch = [], keys = [];
  const codes = [];
  for (const [id, n] of ST.CLIP.nodes) {
    const nid = uid("n"), d = { ...n, x: n.x + off, y: n.y + off };
    if (me && me.id) d.by = me.id; // 貼った人が書いた付箋になる
    if (d.code && isScreen()) { d.code = nextCode(codes); codes.push(d.code); } // 画面ID は重ならないように振り直す
    map.set(id, nid); ch.push(putN(nid, d)); keys.push("n:" + nid);
  }
  for (const [, l] of ST.CLIP.links) ch.push(putL(uid("l"), { ...l, a: { ...l.a, t: map.get(l.a.t) }, b: { ...l.b, t: map.get(l.b.t) }, ...(Array.isArray(l.c) ? { c: l.c.map((v) => v + off) } : {}) })); // 手で曲げた形も、図形と同じだけずらす
  for (const [, f] of ST.CLIP.frames) { const fid = uid("f"); ch.push(putF(fid, { ...f, x: f.x + off, y: f.y + off })); keys.push("f:" + fid); }
  apply(ch); setSel(keys);
}
export function nudgeSel(dx?, dy?) {
  if (!ST.canWrite) return;
  const ch = selIds("n").map((id) => { const n = S.nodes.get(id); return putN(id, { ...n, x: n.x + dx, y: n.y + dy }); }).concat(selIds("f").map((id) => { const f = S.frames.get(id); return putF(id, { ...f, x: f.x + dx, y: f.y + dy }); }));
  if (ch.length) apply(ch);
}
export function updateHint() {
  if (cmMode) return; // 図の下のひとこと（Svelte の枠が描く）
  FUI.hint = ST.drag && ST.drag.kind === "link" ? "つなぎたい図形の上で離す／何もない所で離すと新しい図形" : "";
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  document.addEventListener("keydown", (ev) => {
    if (window.__view && window.__view !== APP_VIEW) return; // 1つのページに ER図とフローチャートがあるとき、表に出ていない方は反応しない
    const ae = ROOT.activeElement || (ROOT === document ? null : document.activeElement);
    const tag = ae && ae.tagName;
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(tag || "") || (ae && (ae as HTMLElement).isContentEditable);
    if (typing) return;
    const mod = ev.metaKey || ev.ctrlKey;
    if (ev.key === " " && !ST.spaceDown) { ST.spaceDown = true; stage.classList.add("panning"); ev.preventDefault(); return; }
    if (mod && (ev.key === "z" || ev.key === "Z")) { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
    if (mod && (ev.key === "y" || ev.key === "Y")) { ev.preventDefault(); redo(); return; }
    // ⌘C・⌘X・⌘V：ここでは止めない（このあとブラウザが copy・cut・paste を出すので、そこで受ける。下の「貼り付け」）
    if (mod && (ev.key === "c" || ev.key === "C")) { const was = ST.CLIP; copySel(false); ST.clipArmed = ST.CLIP !== was; return; }
    if (mod && (ev.key === "x" || ev.key === "X")) { const was = ST.CLIP; copySel(true); ST.clipArmed = ST.CLIP !== was; return; }
    if (mod && (ev.key === "v" || ev.key === "V")) { clearTimeout(pasteFallback); pasteFallback = setTimeout(pasteWithoutEvent, 80); return; }
    if (mod && (ev.key === "d" || ev.key === "D")) { ev.preventDefault(); copySel(false); paste(); return; }
    if (mod && (ev.code === "BracketRight" || ev.code === "BracketLeft")) { ev.preventDefault(); const up = ev.code === "BracketRight"; reorder(ev.altKey ? (up ? "front" : "back") : up ? "forward" : "backward"); return; }
    if (mod && (ev.key === "a" || ev.key === "A")) { ev.preventDefault(); setSel([...[...S.nodes.keys()].map((k) => "n:" + k), ...[...S.frames.keys()].map((k) => "f:" + k)]); return; }
    if (mod) return;
    if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); deleteSel(); return; }
    if (ev.key === "Escape") { if (SEL.size) setSel([]); return; }
    if (ev.key === "Enter") { const one = selOne(); if (one) { ev.preventDefault(); startEdit(one[0], one.slice(2)); } return; }
    if (ev.key === "Tab") { const one = selOne(); if (one && one[0] === "n") { ev.preventDefault(); nextFrom(one.slice(2), ev.shiftKey); } return; }
    if ((ev.key === "v" || ev.key === "V") && isBoard()) { const ids = selIds("n").filter((id) => (S.nodes.get(id) || {}).shape === "sticky"); if (ids.length) { ev.preventDefault(); ids.forEach(toggleVote); } return; }
    const ar = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (ar && SEL.size) { ev.preventDefault(); const s = ev.shiftKey ? 16 : 2; nudgeSel(ar[0] * s, ar[1] * s); return; }
    if (ev.key === "+" || ev.key === "=") { $("z-in").click(); return; }
    if (ev.key === "-") { $("z-out").click(); return; }
    if (ev.key === "!" || (ev.shiftKey && ev.code === "Digit1")) { fitAll(); return; }
  });
  document.addEventListener("keyup", (ev) => { if (window.__view && window.__view !== APP_VIEW) return; if (ev.key === " ") { ST.spaceDown = false; if (!ST.drag || ST.drag.kind !== "pan") stage.classList.remove("panning"); } });
  window.addEventListener("blur", () => { ST.spaceDown = false; stage.classList.remove("panning"); });
}

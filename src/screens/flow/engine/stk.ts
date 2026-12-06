// 付箋の上のバーと、図が空のときのお知らせ
import { FUI } from "../ui.svelte";
import { $, FK, S, ST, UI, isBoard, kind, loaded, selOne, stage } from "./core";
import { STICKY_C } from "./shapes";
import { canVote, curNode, votesOf } from "./render";
import { apply, putN } from "./save";
import { cancelEdit, commitEdit, startEdit } from "./textedit";
import { deleteSel } from "./keys";
import { renderPanel, toggleVote, votesLeft } from "./panel";
import { me } from "./collab";
import { fitText } from "./paste";

// ---------- 付箋の上のバー（色・書く・消す。付箋ボードなら投票も）。src/kit/ui-kit.ts ----------
export const stk = $("stk");
export function stkNode() { const one = selOne(); if (!one || one[0] !== "n") return null; const id = one.slice(2), n = S.nodes.get(id); return n && (n.shape === "sticky" || n.shape === "text") ? { id, n: curNode(id) } : null; } // 付箋とテキスト
export function renderStk() {
  const t = stkNode();
  if (!t || !ST.canWrite || (ST.drag && (ST.drag.kind === "move" || ST.drag.kind === "resize"))) { stk.hidden = true; stk.innerHTML = ""; return; }
  const vs = isBoard() ? votesOf(t.id) : null;
  const tx = t.n.shape === "text"; // テキスト：背景（なし・付箋の色）・文字の色・大きさ・位置。付箋の大きさのボタンは出さない
  stk.innerHTML = UI.stickyBarHtml({ label: tx ? "テキスト" : "付箋", clear: tx, color: tx ? (t.n.bg && STICKY_C[t.n.bg] ? t.n.bg : "none") : t.n.color, editing: !!(ST.editing && ST.editing.kind === "n" && ST.editing.id === t.id), menu: ST.stkPal || null, ink: t.n.ink, fs: t.n.fs, align: t.n.align, alignDef: "center", valign: t.n.valign, valignDef: "middle", w: tx ? null : t.n.w, h: t.n.h, confirm: ST.stkDel, vote: vs && !tx ? { n: vs.length, mine: !!(canVote() && vs.includes(me.id)), can: canVote() && (vs.includes(me.id) || votesLeft() !== 0) } : null });
  stk.hidden = false; placeStk();
}
export function placeStk() {
  if (stk.hidden) return; const t = stkNode(); if (!t) return;
  const k = ST.view.k, sx = t.n.x * k + ST.view.x, sy = t.n.y * k + ST.view.y, r = stage.getBoundingClientRect(), bar = stk.querySelector(".stk-bar"), bh = bar ? bar.offsetHeight : 40;
  let top = sy - bh - 14; if (top < 8) top = sy + t.n.h * k + 14;
  stk.style.left = Math.max(8, Math.min(sx, r.width - (stk.offsetWidth || 280) - 8)) + "px"; stk.style.top = top + "px";
}
// 文字の大きさを変える（8〜120px）。テキストは幅と高さを文字に合わせ、ほかは文字が入りきるように高さだけ伸ばす
export function setNodeFs(id?, v?) {
  const n = S.nodes.get(id); if (!n || !isFinite(v)) return;
  const fs = Math.max(UI.FS_MIN, Math.min(UI.FS_MAX, Math.round(v * 2) / 2)), d = { ...n, fs }; if (fs === 13.5) delete d.fs;
  if (d.shape === "text") fitText(d); else { const sz = FK.fitSize(d.shape, d.text, d.w, d.h, { fs: d.fs, icon: d.icon }); d.h = Math.max(d.h, sz.h); }
  apply([putN(id, d)]); renderPanel(true);
}
// ---------- 空のとき ----------
export function showMsg(html?) { FUI.msg = { html: html || "", empty: false, pe: /<(button|a|input|textarea|select)\b/i.test(html || "") ? null : "none" }; } // お知らせは Svelte の枠が描く。ボタンのないお知らせは、下の図へダブルクリックなどを通す
export function emptyCheck() {
  const EMPTY = {
    flow: `<b>まだ何もありません</b><br>左のパレットから図形を置くか、何もない所をダブルクリック。<br>右の欄の「Mermaid」タブに貼ると、まとめて作れます。`,
    board: `<b>まだ付箋がありません</b><br>左の色を押すか、何もない所をダブルクリック。<br>右の欄の「テンプレ」から、KPT などのレーンを作れます。`,
    free: `<b>まっさらなボードです</b><br>左のパレットから付箋・図形・画面・枠をなんでも置けます。<br>何もない所をダブルクリックすると付箋。種類は左上からあとで決められます。`,
    screen: `<b>まだ画面がありません</b><br>左の「画面」を押すか、何もない所をダブルクリック。<br>画面の青い丸から次の画面へドラッグすると、遷移の矢印になります。`,
  };
  if (loaded.nodes && loaded.frames && !S.nodes.size && !S.frames.size) { showMsg(ST.canWrite ? EMPTY[kind()] : "まだ何もありません"); FUI.msg.empty = true; }
  else if (FUI.msg.empty) showMsg(""); // 空のときのお知らせだけ消す（ほかのお知らせは残す）
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  // 文字の大きさを数字で（バーの「文字の大きさ」の欄）
  stk.addEventListener("change", (ev) => { const i = (ev.target as HTMLElement).closest<HTMLInputElement>("[data-stk-fsn]"), t = stkNode(); if (!i || !t || !ST.canWrite) return; setNodeFs(t.id, +i.value); renderStk(); });
  stk.addEventListener("keydown", (ev) => { if ((ev.target as HTMLElement).closest<HTMLElement>("[data-stk-fsn]")) { ev.stopPropagation(); if (ev.key === "Enter") (ev.target as HTMLElement).blur(); } });
  stk.addEventListener("pointerdown", (ev) => ev.stopPropagation());
  stk.addEventListener("mousedown", (ev) => ev.preventDefault()); // 書いている途中にバーを押しても、文字の欄から外れないように
  stk.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-stk], [data-stk-color], [data-stk-ink], [data-stk-fs], [data-stk-align], [data-stk-valign], [data-stk-size]"), t = stkNode(); if (!b || !t || !ST.canWrite) return;
    if (b.dataset.stkAlign) { const n = S.nodes.get(t.id); if (!n) return; const d = { ...n }; if (b.dataset.stkAlign === "center") delete d.align; else d.align = b.dataset.stkAlign; apply([putN(t.id, d)]); renderPanel(true); return renderStk(); } // 文字の位置（横）
    if (b.dataset.stkValign) { const n = S.nodes.get(t.id); if (!n) return; const d = { ...n }; if (b.dataset.stkValign === "middle") delete d.valign; else d.valign = b.dataset.stkValign; apply([putN(t.id, d)]); renderPanel(true); return renderStk(); } // 文字の位置（縦）
    if (b.dataset.stkColor) { // 付箋の色。テキストは背景（none＝なし）
      const n = S.nodes.get(t.id); if (!n) return;
      if (n.shape === "text") { const d = { ...n }; if (b.dataset.stkColor === "none") delete d.bg; else d.bg = b.dataset.stkColor; apply([putN(t.id, d)]); renderPanel(true); return renderStk(); }
      ST.stkPal = false; apply([putN(t.id, { ...n, color: b.dataset.stkColor })]); return;
    }
    if (b.dataset.stkInk) { const n = S.nodes.get(t.id); if (!n) return; const d = { ...n }; if (b.dataset.stkInk === "auto") delete d.ink; else d.ink = b.dataset.stkInk; apply([putN(t.id, d)]); return renderStk(); } // 文字の色
    // 文字の大きさ：文字が入りきるように高さだけ伸ばす。付箋の大きさ：よく使う大きさ（中心はそのまま）
    if (b.dataset.stkFs) { setNodeFs(t.id, +b.dataset.stkFs); return renderStk(); }
    if (b.dataset.stkSize) { const n = S.nodes.get(t.id), z = UI.STICKY_SIZES.find(([k]) => k === b.dataset.stkSize); if (!n || !z) return; const [, , w, h] = z, d = { ...n, x: n.x + (n.w - w) / 2, y: n.y + (n.h - h) / 2, w, h }; const sz = FK.fitSize(d.shape, d.text, d.w, d.h, { fs: d.fs, icon: d.icon }); d.h = Math.max(d.h, sz.h); apply([putN(t.id, d)]); renderPanel(true); return renderStk(); }
    const a = b.dataset.stk;
    if (a === "palette" || a === "fs" || a === "align" || a === "size") { ST.stkPal = ST.stkPal === a ? false : a; ST.stkDel = false; return renderStk(); }
    if (a === "edit") return startEdit("n", t.id);
    if (a === "done") { if (ST.editing) commitEdit(); return; }
    if (a === "vote") return toggleVote(t.id);
    if (a === "del") { ST.stkDel = true; ST.stkPal = false; return renderStk(); }
    if (a === "del-cancel") { ST.stkDel = false; return renderStk(); }
    if (a === "del-ok") { ST.stkDel = false; if (ST.editing) cancelEdit(); deleteSel(); }
  });
}

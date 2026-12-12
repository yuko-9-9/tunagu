// 図の上で文字を直す（図形・矢印の文言・レーンの名前）
import { $, FK, ICONS, ROOT, S, ST, UI, isGroup } from "./core";
import { STICKY, STICKY_C } from "./shapes";
import { midOf } from "./route";
import { boxOf, curFrame, curNode, requestRender } from "./render";
import { apply, putF, putL, putN } from "./save";
import { nextFrom } from "./add";
import { renderPanel } from "./panel";
import { placeStk } from "./stk";
import { fitText, openIconPicker } from "./paste";

// ---------- 文字を直す（図形・矢印の文言・レーンの名前） ----------
export const ted = $("ted");
export function startEdit(kind?, id?) {
  if (!ST.canWrite) return;
  const src = kind === "n" ? S.nodes.get(id) : kind === "l" ? S.links.get(id) : S.frames.get(id); if (!src) return;
  if (kind === "n" && src.shape === "image") return; // 画像には文字を書かない
  if (kind === "n" && src.shape === "icon") { openIconPicker(id); return; } // アイコン：ダブルクリックで別のアイコンに替える
  ST.editing = { kind, id, orig: kind === "n" ? src.text || "" : kind === "l" ? src.label || "" : src.label || "" };
  ted.value = ST.editing.orig; ted.hidden = false;
  requestRender(); placeEditor();
  ted.focus(); ted.select();
}
export function placeEditor() {
  if (!ST.editing) return;
  const k = ST.view.k, sx = (x?) => x * k + ST.view.x, sy = (y?) => y * k + ST.view.y;
  let x, y, w, h, fs = 13.5, align = "center", wt = 500, va = "middle";
  if (ST.editing.kind === "n") {
    const n = curNode(ST.editing.id); if (!n) return cancelEdit();
    fs = n.fs || 13.5; wt = n.bold || n.shape === "terminal" ? 700 : 500; align = n.align === "left" || n.align === "right" ? n.align : "center"; va = n.valign === "top" || n.valign === "bottom" ? n.valign : "middle";
    const ib = boxOf(n, !!(n.icon && ICONS[n.icon]) && !["decision", "circle"].includes(n.shape));
    x = n.x + ib.x; y = n.y + ib.y; w = ib.w; h = ib.h;
  } else if (ST.editing.kind === "l") {
    const pts = ST.lastRoutes.get(ST.editing.id); if (!pts) return cancelEdit();
    const [mx, my] = ST.labelPos.get(ST.editing.id) || midOf(pts); w = 150; h = 44; x = mx - w / 2; y = my - h / 2; fs = 12;
  } else {
    const f = curFrame(ST.editing.id); if (!f) return cancelEdit();
    if (isGroup(f)) { x = f.x + 14; y = f.y - 13; w = 200; h = 26; } else if (f.dir === "v") { x = f.x + 8; y = f.y + 8; w = f.w - 16; h = 28; } else { x = f.x + 4; y = f.y + 8; w = 120; h = 28; align = "left"; }
    fs = 13; wt = 700;
  }
  const lines = Math.max(1, ted.value.split("\n").length), lh = fs * 1.45;
  ted.style.left = sx(x) + "px"; ted.style.top = sy(y) + "px"; ted.style.width = w * k + "px"; ted.style.height = Math.max(h, lh * lines + 4) * k + "px";
  ted.style.fontSize = fs * k + "px"; ted.style.fontWeight = wt; ted.style.textAlign = align;
  ted.style.paddingTop = Math.max(0, va === "top" ? 0 : va === "bottom" ? h - lh * lines : (h - lh * lines) / 2) * k + "px";
  // 付箋は、付箋の色のまま直接書く（テキストは背景の色）
  const sn = ST.editing.kind === "n" ? S.nodes.get(ST.editing.id) : null, sc = sn && sn.shape === "sticky" ? STICKY_C[sn.color] || STICKY : sn && sn.shape === "text" && sn.bg ? STICKY_C[sn.bg] : null;
  ted.style.background = sc ? sc.fill : ""; ted.style.color = sc ? UI.inkOf(sn.shape === "text" ? sn.bg : sn.color, sn.ink) : sn && sn.shape === "text" && sn.ink ? UI.inkOf("none", sn.ink) : "";
  placeStk();
}
export function commitEdit() {
  if (!ST.editing) return;
  const e = ST.editing, v = ted.value.replace(/\s+$/, "");
  ST.editing = null; ted.hidden = true; if (ROOT.activeElement === ted) ted.blur(); // 隠したあとも文字の欄にいると、キーの操作が効かない
  if (v !== e.orig) {
    if (e.kind === "n") { const n = S.nodes.get(e.id); if (n) { if (n.shape === "text") apply([putN(e.id, fitText({ ...n, text: v }))]); else { const sz = FK.fitSize(n.shape, v, n.w, n.h, { fs: n.fs, icon: n.icon }); apply([putN(e.id, { ...n, text: v, h: Math.max(n.h, sz.h) })]); } } }
    else if (e.kind === "l") { const l = S.links.get(e.id); if (l) { const d = { ...l }; if (v) d.label = v; else delete d.label; apply([putL(e.id, d)]); } }
    else { const f = S.frames.get(e.id); if (f) apply([putF(e.id, { ...f, label: v })]); }
  }
  requestRender(); renderPanel(true);
}
export function cancelEdit() { ST.editing = null; ted.hidden = true; if (ROOT.activeElement === ted) ted.blur(); requestRender(); }

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  ted.addEventListener("input", placeEditor);
  ted.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Escape" || ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter")) { ev.preventDefault(); commitEdit(); }
    else if (ev.key === "Enter" && !ev.shiftKey && ST.editing && ST.editing.kind !== "n") { ev.preventDefault(); commitEdit(); }
    else if (ev.key === "Tab" && ST.editing && ST.editing.kind === "n") { ev.preventDefault(); const id = ST.editing.id; commitEdit(); nextFrom(id, ev.shiftKey); }
  });
  ted.addEventListener("blur", () => setTimeout(() => { if (ST.editing && ROOT.activeElement !== ted) commitEdit(); }, 0));
  ted.addEventListener("pointerdown", (ev) => ev.stopPropagation());
}

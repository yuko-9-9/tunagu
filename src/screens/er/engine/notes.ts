// 付箋（ER図の上のメモ）と、付箋の上のバー
import { $, QHIT, S, ST, clone, el, em, esc, gN, inMulti, panel, stage } from "./core";
import { requestRender } from "./render";
import { apply } from "./save";
import { renderPanel, select } from "./panel";
import { colorOf, faceOf, nameOf } from "./collab";

// ---------- 付箋（ER図の上のメモ。保存先は notes：{ x, y, w, h, text, color, by? }。色は付箋ボードと同じ） ----------
export const NOTE_C = Object.fromEntries(Object.entries(window.UIKit.STICKY).map(([k, v]) => [k, [v.fill, v.ink, v.name]])); // 付箋の色（src/kit/ui-kit.ts。こい色・蛍光も）
export const overN = new Map(); // ドラッグ中の付箋の位置・大きさ
export const NT = (id?) => { const n = S.notes.get(id); if (!n) return null; const o = overN.get(id); return { ...n, ...(o || {}), id }; };
export const putNote = (id?, data?) => ({ coll: "notes", id, data });
export const noteFs = (n?) => n.fs || 14; // 付箋の文字の大きさ（付箋の上のバーで変える）
export const noteAlign = (n?) => (n.align === "center" || n.align === "right" ? n.align : "left"); // 付箋の文字の位置（付箋の上のバー・右の欄で変える。決めていなければ左）
export const noteVAlign = (n?) => (n.valign === "middle" || n.valign === "bottom" ? n.valign : "top"); // 縦の位置（決めていなければ上）
export const noteClear = (n?) => n.color === "none"; // 背景なし（テキスト）：付箋の折り返し・書いた人の顔を出さない
// 縦の位置に合わせた、1行目までの余白（上 12・下は書いた人の顔のぶんをあける）
export function noteTop(n?, lines?) { const fs = noteFs(n), lh = Math.round(fs * 1.5), top = 12, bottom = n.by && !noteClear(n) ? 34 : 12, room = n.h - top - bottom - lines * lh, va = noteVAlign(n); return top + (va === "top" ? 0 : Math.max(0, va === "bottom" ? room : room / 2)); }
// 文字が入りきる大きさにする。背景なし（テキスト）は幅も文字に合わせ、付箋は高さだけ伸ばす
export function fitNote(d?) {
  const fs = noteFs(d), lh = Math.round(fs * 1.5), clear = noteClear(d);
  if (clear) { const longest = Math.max(0, ...String(d.text || "").split("\n").map((l) => em(l, fs, 0.58))); d.w = Math.max(60, Math.min(640, Math.round(longest + 32))); }
  const lines = wrapNote(d.text || " ", d.w - 24, fs).length, need = Math.ceil(lines * lh + (d.by && !clear ? 40 : 18) + Math.max(0, fs - 14) + 4);
  d.h = clear ? Math.max(30, need) : Math.max(d.h, need);
  return d;
}
export const withVAlign = (n?, a?) => { const d = { ...clone(n) }; if (a === "middle" || a === "bottom") d.valign = a; else delete d.valign; return d; };
// 文字の位置を変える（左は決めていないのと同じ）
export const withAlign = (n?, a?) => { const d = { ...clone(n) }; if (a === "center" || a === "right") d.align = a; else delete d.align; return d; };
export function wrapNote(text?, maxW?, fs = 14) {
  const out = [];
  for (const para of String(text || "").split("\n")) { let line = ""; for (const ch of para) { if (line && em(line + ch, fs, 0.58) > maxW) { out.push(line); line = ch; } else line += ch; } out.push(line); }
  return out;
}
export function renderNotes() {
  gN.textContent = "";
  for (const [id] of S.notes) {
    const n = NT(id), clear = noteClear(n), [fill] = clear ? ["transparent"] : NOTE_C[n.color] || NOTE_C.yellow, ink = window.UIKit.inkOf(n.color, n.ink), on = (ST.sel?.type === "note" && ST.sel.id === id) || inMulti("n:" + id), w = n.w, h = n.h;
    const g = el("g", { class: "note" + (on ? " sel" : "") + (clear ? " clear" : "") + (QHIT.has(id) ? " qhit" : ""), "data-nid": id, transform: `translate(${n.x},${n.y})` }, gN);
    if (clear) el("rect", { class: "nb", x: 0, y: 0, width: w, height: h, fill: "transparent" }, g); // 背景なし（テキスト）：選べるように透明な当たりだけ
    else {
      el("path", { class: "nb", d: `M2,0H${w - 2}Q${w},0 ${w},2V${h - 18}L${w - 18},${h}H2Q0,${h} 0,${h - 2}V2Q0,0 2,0Z`, fill }, g);
      el("path", { d: `M${w},${h - 18}L${w - 18},${h}V${h - 15}Q${w - 18},${h - 18} ${w - 15},${h - 18}Z`, fill: "#000", opacity: 0.09 }, g);
    }
    if (on) el("rect", { class: "nsel", x: -4, y: -4, width: w + 8, height: h + 8, rx: 6 }, g);
    if (!(ST.noteEdit && ST.noteEdit.id === id)) {
      const fs = noteFs(n), lh = Math.round(fs * 1.5), lines = wrapNote(n.text, w - 24, fs), max = Math.max(1, Math.floor((h - (n.by && !clear ? 40 : 18) - (fs - 14)) / lh));
      const shown = lines.length > max ? lines.slice(0, max).map((s, i) => (i === max - 1 ? s.slice(0, -1) + "…" : s)) : lines;
      // 文字の位置（n.align：center・right。決めていなければ左）
      const al = noteAlign(n), tx = al === "center" ? w / 2 : al === "right" ? w - 12 : 12;
      const t = el("text", { class: "ntx", x: tx, y: 0, fill: ink, style: `font-size:${fs}px`, "text-anchor": al === "center" ? "middle" : al === "right" ? "end" : "start" }, g);
      const y0 = noteTop(n, shown.length) + fs; // 縦の位置（上・中央・下）
      shown.forEach((s, i) => { const ts = el("tspan", { x: tx, y: y0 + i * lh }, t); ts.textContent = s || " "; });
    }
    if (n.by && !clear && typeof faceOf === "function") {
      const fg = el("g", { transform: `translate(10,${h - 28})` }, g);
      const tt = el("title", {}, fg); tt.textContent = "書いた人：" + nameOf(n.by);
      el("circle", { cx: 9, cy: 9, r: 10, fill: "#fff", stroke: colorOf(n.by), "stroke-width": 1.4 }, fg);
      el("image", { href: faceOf(n.by), x: 0, y: 0, width: 18, height: 18, "clip-path": "url(#face)", preserveAspectRatio: "xMidYMid slice" }, fg);
    }
    if (on && ST.canWrite && ST.sel?.type === "note") el("rect", { class: "nrs", x: w - 5, y: h - 5, width: 10, height: 10, rx: 2, "data-nresize": id }, g);
  }
  renderStk();
}
// 付箋の上のバー（色・書く・消す）。選んでいる付箋の上に出す
export function renderStk() {
  const box = $("stk"); if (!box) return;
  const id = ST.sel?.type === "note" ? ST.sel.id : null, n = id && NT(id);
  if (!n || !ST.canWrite || (ST.act && (ST.act.type === "note" || ST.act.type === "nresize"))) { box.hidden = true; box.innerHTML = ""; return; }
  box.innerHTML = window.UIKit.stickyBarHtml({ label: noteClear(n) ? "テキスト" : "付箋", clear: true, color: n.color, editing: !!(ST.noteEdit && ST.noteEdit.id === id), menu: ST.stkPal || null, ink: n.ink, fs: n.fs || 13.5, align: n.align, alignDef: "left", valign: n.valign, valignDef: "top", w: n.w, h: n.h, confirm: ST.stkDel });
  box.hidden = false; placeStk();
}
export function placeStk() {
  const box = $("stk"); if (!box || box.hidden) return;
  const id = ST.sel?.type === "note" ? ST.sel.id : null, n = id && NT(id); if (!n) return;
  const k = ST.view.k, sx = n.x * k + ST.view.x, sy = n.y * k + ST.view.y, r = stage.getBoundingClientRect();
  const bh = box.querySelector(".stk-bar") ? box.querySelector(".stk-bar").offsetHeight : 40;
  let top = sy - bh - 12; if (top < 8) top = sy + n.h * k + 12;
  box.style.left = Math.max(8, Math.min(sx, r.width - (box.offsetWidth || 260) - 8)) + "px"; box.style.top = top + "px";
}
// 付箋の文字を、付箋の上で直す（ダブルクリック。Esc・⌘Enter・外をクリックで決定）
export function startNoteEdit(id?) {
  if (!ST.canWrite) return; const n = S.notes.get(id); if (!n) return;
  const ta = $("nted"); ST.noteEdit = { id, orig: n.text || "" }; ta.value = n.text || ""; ta.hidden = false;
  ST.stkPal = false; ST.stkDel = false;
  placeNoteEdit(); requestRender(); ta.focus(); ta.select();
}
export function placeNoteEdit() {
  placeStk();
  const ta = $("nted"); if (!ST.noteEdit || !ta) return;
  const n = NT(ST.noteEdit.id); if (!n) { ST.noteEdit = null; ta.hidden = true; return; }
  const k = ST.view.k;
  Object.assign(ta.style, { left: n.x * k + ST.view.x + "px", top: n.y * k + ST.view.y + "px", width: n.w * k + "px", height: n.h * k + "px", fontSize: noteFs(n) * k + "px", lineHeight: 1.5, textAlign: noteAlign(n), padding: `${(noteTop(n, wrapNote(ta.value, n.w - 24, noteFs(n)).length) - 2) * k}px ${12 * k}px ${10 * k}px`, background: noteClear(n) ? "rgba(255,255,255,.9)" : (NOTE_C[n.color] || NOTE_C.yellow)[0], color: window.UIKit.inkOf(n.color, n.ink) });
}
export function commitNoteEdit() {
  const ta = $("nted"), e = ST.noteEdit; if (!e) return;
  ST.noteEdit = null; ta.hidden = true; if (document.activeElement === ta) ta.blur();
  const v = ta.value.replace(/\s+$/, "").slice(0, 2000), n = S.notes.get(e.id);
  if (n && v !== e.orig) apply([putNote(e.id, noteClear(n) ? fitNote({ ...clone(n), text: v }) : { ...clone(n), text: v })]); else requestRender(); // テキスト（背景なし）は大きさも文字に合わせる
  if (ST.sel?.type === "note") renderPanel(true);
}
// 右の欄：付箋は図の上で直接書く（色・消すは付箋の上のバー）ので、ここは使い方と書いた人だけ
export function panelNote(id?) {
  const n = S.notes.get(id), U = window.UIKit, I = U.icon, fs = n.fs || 13.5, sk = U.sizeKey(n.w, n.h);
  const first = String(n.text || "").split("\n")[0].trim();
  panel.innerHTML = `<div class="pn-head"><span class="pn-kind">${noteClear(n) ? I("text") + "テキスト（背景なし）" : I("sticky") + "付箋"}</span></div>
    <h2>${esc(first ? (first.length > 30 ? first.slice(0, 30) + "…" : first) : "（まだ何も書いていません）")}</h2>
    <p class="sub">文字は付箋の上で直接書きます（ダブルクリック・Enter）。色・文字の大きさ・付箋の大きさ・消すは、付箋の上のバーからもできます。</p>
    <section class="pn-sec"><h3>${I("textsize")}文字の大きさ</h3>
      <div class="nseg" role="group" aria-label="文字の大きさ">${U.FS.map(([v, t]) => `<button type="button" data-nfs="${v}" aria-pressed="${fs === v}"${ST.canWrite ? "" : " disabled"}>${t}</button>`).join("")}</div>
      <label class="nfsn">数字で <input type="number" id="n-fsn" min="${U.FS_MIN}" max="${U.FS_MAX}" step="1" value="${fs}"${ST.canWrite ? "" : " disabled"}> px</label></section>
    <section class="pn-sec"><h3>${I("alignL")}文字の位置</h3>
      <div class="nseg" role="group" aria-label="文字の位置">${U.ALIGNS.map(([v, t, ic]) => `<button type="button" data-nalign="${v}" aria-pressed="${noteAlign(n) === v}"${ST.canWrite ? "" : " disabled"}>${I(ic)}${t}</button>`).join("")}</div>
      <div class="nseg" role="group" aria-label="文字の縦の位置" style="margin-top:6px">${U.VALIGNS.map(([v, t, ic]) => `<button type="button" data-nvalign="${v}" aria-pressed="${noteVAlign(n) === v}"${ST.canWrite ? "" : " disabled"}>${I(ic)}${t}</button>`).join("")}</div></section>
    <section class="pn-sec"><h3>${I("resize")}付箋の大きさ<small>右下の □ をドラッグでも</small></h3>
      <div class="nseg" role="group" aria-label="付箋の大きさ">${U.STICKY_SIZES.map(([k, t, w, h]) => `<button type="button" data-nsize="${k}" aria-pressed="${sk === k}" title="${w}×${h}"${ST.canWrite ? "" : " disabled"}>${t}</button>`).join("")}</div>
      <p class="sub" style="margin-top:6px">今：幅 ${Math.round(n.w)} × 高さ ${Math.round(n.h)}</p></section>
    <div class="pn-foot">${n.by && typeof nameOf === "function" ? `<span class="who">${typeof faceOf === "function" ? `<img alt="" src="${esc(faceOf(n.by))}">` : ""}書いた人：${esc(nameOf(n.by))}</span>` : ""}${ST.canWrite ? `<button class="btn small danger" type="button" id="n-del">${I("trash")}消す</button>` : ""}</div>`;
  const pick = (attr?, cb?) => panel.querySelectorAll(`[${attr}]`).forEach((b) => (b.onclick = () => { if (ST.canWrite) cb(b); }));
  pick("data-nfs", (b) => setNoteFs(id, +b.dataset.nfs));
  pick("data-nalign", (b) => apply([putNote(id, withAlign(n, b.dataset.nalign))]));
  pick("data-nvalign", (b) => apply([putNote(id, withVAlign(n, b.dataset.nvalign))]));
  const nfi = $("n-fsn"); if (nfi) { nfi.onchange = () => setNoteFs(id, +nfi.value); nfi.onkeydown = (ev?) => { if (ev.key === "Enter") { ev.preventDefault(); nfi.blur(); } }; }
  pick("data-nsize", (b) => { const z = U.STICKY_SIZES.find(([k]) => k === b.dataset.nsize); if (!z) return; const [, , w, h] = z; apply([putNote(id, { ...clone(n), x: Math.round(n.x + (n.w - w) / 2), y: Math.round(n.y + (n.h - h) / 2), w, h })]); });
  const nd = $("n-del"); if (nd) nd.onclick = () => { ST.stkDel = true; ST.stkPal = false; renderStk(); }; // 消すかの確かめは付箋の上のバーで
}
// 付箋の文字の大きさを数字で（8〜120px）
export function setNoteFs(id?, v?) { const n = S.notes.get(id); if (!n || !isFinite(v)) return; const fs = Math.max(window.UIKit.FS_MIN, Math.min(window.UIKit.FS_MAX, Math.round(v * 2) / 2)), d = { ...clone(n) }; if (fs === 13.5) delete d.fs; else d.fs = fs; apply([putNote(id, fitNote(d))]); if (ST.noteEdit) placeNoteEdit(); }

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  $("stk").addEventListener("change", (ev) => { const i = (ev.target as HTMLElement).closest<HTMLInputElement>("[data-stk-fsn]"); if (!i || ST.sel?.type !== "note" || !ST.canWrite) return; setNoteFs(ST.sel.id, +i.value); renderStk(); });
  $("stk").addEventListener("keydown", (ev) => { if ((ev.target as HTMLElement).closest<HTMLElement>("[data-stk-fsn]")) { ev.stopPropagation(); if (ev.key === "Enter") (ev.target as HTMLElement).blur(); } });
  // 付箋の上のバーの操作
  $("stk").addEventListener("pointerdown", (ev) => ev.stopPropagation());
  $("stk").addEventListener("mousedown", (ev) => ev.preventDefault()); // 書いている途中にバーを押しても、文字の欄から外れないように
  $("stk").addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-stk], [data-stk-color], [data-stk-ink], [data-stk-fs], [data-stk-align], [data-stk-valign], [data-stk-size]"); if (!b || ST.sel?.type !== "note") return;
    const id = ST.sel.id, n = S.notes.get(id); if (!n) return;
    if (b.dataset.stkAlign) { apply([putNote(id, withAlign(n, b.dataset.stkAlign))]); if (ST.noteEdit) placeNoteEdit(); return renderStk(); } // 文字の位置
    if (b.dataset.stkValign) { apply([putNote(id, withVAlign(n, b.dataset.stkValign))]); if (ST.noteEdit) placeNoteEdit(); return renderStk(); } // 縦の位置
    if (b.dataset.stkColor) { ST.stkPal = false; apply([putNote(id, { ...clone(n), color: b.dataset.stkColor })]); return renderStk(); }
    if (b.dataset.stkInk) { const d = { ...clone(n) }; if (b.dataset.stkInk === "auto") delete d.ink; else d.ink = b.dataset.stkInk; apply([putNote(id, d)]); if (ST.noteEdit) placeNoteEdit(); return renderStk(); } // 文字の色
    // 文字の大きさ（中＝前からの 14px）・付箋の大きさ（中心はそのまま）
    if (b.dataset.stkFs) { setNoteFs(id, +b.dataset.stkFs); return renderStk(); }
    if (b.dataset.stkSize) { const z = window.UIKit.STICKY_SIZES.find(([k]) => k === b.dataset.stkSize); if (!z) return; const [, , w, h] = z; apply([putNote(id, { ...clone(n), x: Math.round(n.x + (n.w - w) / 2), y: Math.round(n.y + (n.h - h) / 2), w, h })]); if (ST.noteEdit) placeNoteEdit(); return renderStk(); }
    const a = b.dataset.stk;
    if (a === "palette" || a === "fs" || a === "align" || a === "size") { ST.stkPal = ST.stkPal === a ? false : a; ST.stkDel = false; return renderStk(); }
    if (a === "edit") return startNoteEdit(id);
    if (a === "done") return commitNoteEdit();
    if (a === "del") { ST.stkDel = true; ST.stkPal = false; return renderStk(); }
    if (a === "del-cancel") { ST.stkDel = false; return renderStk(); }
    if (a === "del-ok") { ST.stkDel = false; if (ST.noteEdit) { ST.noteEdit = null; $("nted").hidden = true; } apply([putNote(id, null)]); select(null); }
  });
}

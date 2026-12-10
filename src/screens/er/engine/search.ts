// 図の中を探す（上の「図の中を探す」の欄。⌘F・/ でも開く）
//   探すもの：表（物理名・論理名・schema のコメント）、列（物理名・論理名・型）、付箋の文字、大枠・グループの名前、線の文言
//   文字のそろえ方・並べ方は ../../find.ts（フローチャート系と共通）。当たった物は図の上でも黄色の印（QHIT）
import { $, APP_VIEW, F, H, QHIT, S, T, esc, world } from "./core";
import { schT } from "./schema";
import { select } from "./panel";
import { W, isGroup, logicalOf } from "./render";
import { fitTo } from "./view";
import { findItems, markHtml, type FindHit, type FindItem } from "../../find";

export const q = $("q"), qlist = $("qlist");
export const LIST_MAX = 100; // 一覧に出す数（図の上の印は全部に付ける）
export let hits: FindHit[] = [], all: FindHit[] = [], hi = 0, at = -1; // hi：一覧で選んでいる行、at：いま図で見ている行（Enter で次・前へ進む元）

function items(): FindItem[] {
  const out: FindItem[] = [];
  for (const [id, t] of S.tables) {
    out.push({ kind: "表", order: 0, id, main: t.name, sub: t.label || (schT(t.name)?.doc || "").slice(0, 40), fields: [t.name, t.label || "", schT(t.name)?.doc || ""], ref: { type: "table", id } });
    for (const r of t.rows) {
      const lg = logicalOf(t.name, r);
      out.push({ kind: "列", order: 1, id: r.id, main: r.n + (lg ? `（${lg}）` : ""), sub: t.name + (t.label ? `（${t.label}）` : ""), fields: [r.n, lg, r.t || ""], ref: { type: "row", id, rid: r.id } });
    }
  }
  for (const [id, n] of S.notes) { const tx = String(n.text || "").trim(); if (tx) out.push({ kind: "付箋", order: 2, id, main: tx.split("\n")[0].slice(0, 60), sub: tx.includes("\n") ? tx.split("\n").slice(1).join(" ").slice(0, 60) : "", fields: [tx], ref: { type: "note", id } }); }
  for (const [id, f] of S.frames) if (f.label) out.push({ kind: isGroup(f) ? "グループ" : "大枠", order: 3, id, main: f.label, fields: [f.label], ref: { type: "frame", id } });
  for (const [id, e] of S.edges) if (e.label) { const a = S.tables.get(e.a.t), b = S.tables.get(e.b.t); out.push({ kind: "線", order: 4, id, main: e.label, sub: `${a ? a.name : "?"} ― ${b ? b.name : "?"}`, fields: [e.label], ref: { type: "edge", id } }); }
  return out;
}
function mark() { // 図の上の印。描き直すと線の道を全部また計算して重いので、今ある図の class だけ付け替える（描き直したときは render 側が QHIT を見て付ける）
  QHIT.clear();
  for (const h of all) { QHIT.add(h.item.id); const r = h.item.ref as any; if (r.type === "row") QHIT.add(r.id); }
  world.querySelectorAll(".qhit").forEach((n: Element) => n.classList.remove("qhit"));
  if (QHIT.size) world.querySelectorAll("g[data-tid], g[data-rid], g[data-nid], g[data-fid], g[data-eid], text[data-elab]").forEach((n: SVGElement) => { const d = n.dataset; if (QHIT.has(d.tid || d.rid || d.nid || d.fid || d.eid || d.elab)) n.classList.add("qhit"); });
}
export function runSearch() {
  all = findItems(items(), q.value, Infinity); hits = all.slice(0, LIST_MAX);
  hi = 0; at = -1; mark(); drawHits();
}
export function drawHits() {
  const s = q.value;
  qlist.innerHTML = hits.length ? `<li class="q-count" role="presentation">${all.length > hits.length ? `${all.length} 件（上から ${hits.length} 件）` : all.length + " 件"}<span>${at < 0 ? "Enter で移る" : `${at + 1} 件目・Enter で次へ・⇧Enter で前へ`}</span></li>` + hits.map(({ item }, i) => `<li role="option" aria-selected="${i === hi}" data-i="${i}"><span class="q-kind">${esc(item.kind)}</span>${markHtml(item.main, s)}${item.sub ? `<small>${markHtml(item.sub, s)}</small>` : ""}</li>`).join("")
    : s.trim() ? `<li class="q-none" role="presentation">見つかりませんでした</li>` : "";
  qlist.hidden = !s.trim() || document.activeElement !== q; q.setAttribute("aria-expanded", (!qlist.hidden) as any);
  qlist.querySelectorAll("li[data-i]").forEach((li: HTMLElement) => (li.onmousedown = (ev) => { ev.preventDefault(); hi = at = +li.dataset.i; go(hi); drawHits(); }));
  const cur = qlist.querySelector('li[aria-selected="true"]'); if (cur) (cur as HTMLElement).scrollIntoView({ block: "nearest" });
}
// 当たった物へ移る（選んで、まん中に）
export function go(i: number) {
  const h = hits[i]; if (!h) return;
  const r = h.item.ref as any;
  if (r.type === "table" || r.type === "row") { select({ type: "table", id: r.id }, true); return; }
  if (r.type === "note") { const n = S.notes.get(r.id); if (n) fitTo({ x: n.x - 300, y: n.y - 200, w: n.w + 600, h: n.h + 400 }, 30, 1); select({ type: "note", id: r.id }); return; }
  if (r.type === "frame") { const f = F(r.id); if (f) fitTo({ x: f.x - 40, y: f.y - 60, w: f.w + 80, h: f.h + 100 }, 30, 1); select({ type: "frame", id: r.id }); return; }
  if (r.type === "edge") {
    const e = S.edges.get(r.id), a = e && T(e.a.t), b = e && T(e.b.t);
    if (a && b) { const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x + W(a), b.x + W(b)), y1 = Math.max(a.y + H(a), b.y + H(b)); fitTo({ x: x0 - 80, y: y0 - 80, w: x1 - x0 + 160, h: y1 - y0 + 160 }, 30, 1); }
    select({ type: "edge", id: r.id });
  }
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) q.placeholder = "図の中を探す（Ctrl+F）"; // 欄の中の書き方は Mac の ⌘F
  q.addEventListener("input", runSearch);
  q.addEventListener("focus", () => { if (q.value.trim()) runSearch(); });
  q.addEventListener("keydown", (ev) => {
    if (ev.isComposing) return; // 日本語の変換中の Enter などは、変換のため
    if (ev.key === "ArrowDown") { hi = Math.min(hi + 1, hits.length - 1); drawHits(); ev.preventDefault(); }
    else if (ev.key === "ArrowUp") { hi = Math.max(hi - 1, 0); drawHits(); ev.preventDefault(); }
    else if (ev.key === "Enter") { // 最初は一覧で選んでいる物へ。そのあとは Enter で次、⇧Enter で前へ（最後まで行くと最初に戻る）
      ev.preventDefault(); const n = hits.length; if (!n) return;
      const t = at < 0 || hi !== at ? hi : ev.shiftKey ? (at - 1 + n) % n : (at + 1) % n;
      hi = at = t; go(t); drawHits();
    }
    else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); q.value = ""; hits = []; all = []; mark(); drawHits(); q.blur(); }
  });
  q.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== q) { qlist.hidden = true; q.setAttribute("aria-expanded", "false"); } }, 120)); // 一覧は閉じる。図の上の印は、欄に文字があるあいだ残す
  // ⌘F（Ctrl+F）・/ で探す欄へ（ブラウザの「ページ内を探す」は、図の中の文字を探せないので）
  document.addEventListener("keydown", (ev) => {
    if (window.__view && window.__view !== APP_VIEW) return;
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || "") || (document.activeElement as HTMLElement)?.isContentEditable;
    const writing = document.activeElement?.tagName === "TEXTAREA" || (document.activeElement as HTMLElement)?.isContentEditable; // 文章を書いている欄では、⌘F はブラウザのまま
    if (((ev.metaKey || ev.ctrlKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "f" && !writing) || (ev.key === "/" && !typing && !ev.metaKey && !ev.ctrlKey)) { ev.preventDefault(); q.focus(); q.select(); if (q.value.trim()) runSearch(); }
  });
}

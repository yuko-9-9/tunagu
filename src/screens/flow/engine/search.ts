// 図の中を探す（上の「図の中を探す」の欄。⌘F・/ でも開く）
//   探すもの：図形・付箋・文字の中身と番号、レーン・グループの名前、矢印の文言
//   文字のそろえ方・並べ方は ../../find.ts（ER図と共通）。当たった物は図の上でも黄色の印（QHIT）
import { $, APP_VIEW, F, QHIT, ROOT, S, SHAPES, ST, T, esc, isGroup, isMac, world } from "./core";
import { renderUI } from "./render";
import { setSel } from "./select";
import { fitTo } from "./view";
import { findItems, markHtml, type FindHit, type FindItem } from "../../find";

export const q = $("q"), qlist = $("qlist");
export const LIST_MAX = 100; // 一覧に出す数（図の上の印は全部に付ける）
export let hits: FindHit[] = [], all: FindHit[] = [], hi = 0, at = -1; // hi：一覧で選んでいる行、at：いま図で見ている行（Enter で次・前へ進む元）

const KIND_OF = { sticky: "付箋", text: "文字", image: "画像", icon: "アイコン" };
function items(): FindItem[] {
  const out: FindItem[] = [];
  for (const [id, n] of S.nodes) {
    const lines = String(n.text || "").split("\n").map((s) => s.trim()).filter(Boolean), shape = SHAPES[n.shape] ? SHAPES[n.shape].label : "";
    if (!lines.length && !n.code) continue;
    const sub = [n.code, lines.slice(1).join(" "), KIND_OF[n.shape] ? "" : shape].filter(Boolean).join("　");
    out.push({ kind: KIND_OF[n.shape] || "図形", order: 0, id, main: (lines[0] || shape || "図形").slice(0, 80), sub: sub.slice(0, 80), fields: [lines.join(" "), n.code || "", n.url || ""], ref: { type: "n", id } });
  }
  for (const [id, f] of S.frames) if (f.label) out.push({ kind: isGroup(f) ? "グループ" : "レーン", order: 1, id, main: f.label, fields: [f.label], ref: { type: "f", id } });
  for (const [id, l] of S.links) if (l.label) {
    const a = S.nodes.get(l.a.t), b = S.nodes.get(l.b.t), nm = (n) => (n ? String(n.text || "").split("\n")[0].trim().slice(0, 20) || "図形" : "?");
    out.push({ kind: "矢印", order: 2, id, main: String(l.label).replace(/\n/g, " "), sub: `${nm(a)} → ${nm(b)}`, fields: [l.label], ref: { type: "l", id } });
  }
  return out;
}
function mark() { // 図の上の印。レーン・矢印は class を付け替え、図形は上の層（gU）に枠を描く（描き直すときは render 側も QHIT を見る）
  QHIT.clear();
  for (const h of all) QHIT.add(h.item.id);
  world.querySelectorAll(".qhit").forEach((n: Element) => n.classList.remove("qhit"));
  if (QHIT.size) world.querySelectorAll("g.frm[data-fid], g.link[data-eid], g.lab[data-eid]").forEach((n: SVGElement) => { const d = n.dataset; if (QHIT.has(d.fid || d.eid)) n.classList.add("qhit"); });
  renderUI();
}
export function runSearch() {
  all = findItems(items(), q.value, Infinity); hits = all.slice(0, LIST_MAX);
  hi = 0; at = -1; mark(); drawHits();
}
const focused = () => ROOT.activeElement === q;
export function drawHits() {
  const s = q.value;
  qlist.innerHTML = hits.length ? `<li class="q-count" role="presentation">${all.length > hits.length ? `${all.length} 件（上から ${hits.length} 件）` : all.length + " 件"}<span>${at < 0 ? "Enter で移る" : `${at + 1} 件目・Enter で次へ・⇧Enter で前へ`}</span></li>` + hits.map(({ item }, i) => `<li role="option" aria-selected="${i === hi}" data-i="${i}"><span class="q-kind">${esc(item.kind)}</span>${markHtml(item.main, s)}${item.sub ? `<small>${markHtml(item.sub, s)}</small>` : ""}</li>`).join("")
    : s.trim() ? `<li class="q-none" role="presentation">見つかりませんでした</li>` : "";
  qlist.hidden = !s.trim() || !focused(); q.setAttribute("aria-expanded", String(!qlist.hidden));
  qlist.querySelectorAll("li[data-i]").forEach((li: HTMLElement) => (li.onmousedown = (ev) => { ev.preventDefault(); hi = at = +li.dataset.i; go(hi); drawHits(); }));
  const cur = qlist.querySelector('li[aria-selected="true"]'); if (cur) (cur as HTMLElement).scrollIntoView({ block: "nearest" });
}
// 当たった物へ移る（選んで、まん中に。小さく表示しているときは 100% まで寄る）
export function go(i: number) {
  const h = hits[i]; if (!h) return;
  const r = h.item.ref as any, k = Math.max(ST.view.k, 1);
  if (r.type === "n") { const n = T(r.id); if (n) fitTo({ x: n.x + n.w / 2 - 1, y: n.y + n.h / 2 - 1, w: 2, h: 2 }, 0, k); setSel(["n:" + r.id]); return; } // 大きさは今のまま（小さいときだけ 100%）
  if (r.type === "f") { const f = F(r.id); if (f) fitTo({ x: f.x, y: f.y - 20, w: f.w, h: f.h + 20 }, 40, 1); setSel(["f:" + r.id]); return; }
  if (r.type === "l") {
    const l = S.links.get(r.id), a = l && T(l.a.t), b = l && T(l.b.t);
    if (a && b) { const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h); fitTo({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, 60, 1); }
    setSel(["l:" + r.id]);
  }
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  if (!isMac) q.placeholder = "図の中を探す（Ctrl+F）"; // 欄の中の書き方は Mac の ⌘F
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
  q.addEventListener("blur", () => setTimeout(() => { if (!focused()) { qlist.hidden = true; q.setAttribute("aria-expanded", "false"); } }, 120)); // 一覧は閉じる。図の上の印は、欄に文字があるあいだ残す
  // ⌘F（Ctrl+F）・/ で探す欄へ（ブラウザの「ページ内を探す」は、図の中の文字を探せないので）
  document.addEventListener("keydown", (ev) => {
    if (window.__view && window.__view !== APP_VIEW) return;
    const ae = ROOT.activeElement || (ROOT === document ? null : document.activeElement);
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(ae?.tagName || "") || (ae as HTMLElement)?.isContentEditable;
    const writing = ae?.tagName === "TEXTAREA" || (ae as HTMLElement)?.isContentEditable; // 文章を書いている欄では、⌘F はブラウザのまま
    if (((ev.metaKey || ev.ctrlKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "f" && !writing) || (ev.key === "/" && !typing && !ev.metaKey && !ev.ctrlKey)) { ev.preventDefault(); q.focus(); q.select(); if (q.value.trim()) runSearch(); }
  });
}

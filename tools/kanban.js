(() => {
"use strict";
/* ---------- カンバン ----------
   保存先の入れ物：cols（列 { name, order, color, wip?, done? }）・cards（カード { title, col, order, assignee?, due?, labels?, desc?, url?, by, at }）
     meta（page＝題名、labels＝ラベルの一覧 { list: [{ k, name, color }] }）・members（開いた人。担当の候補）・comments（カードのコメント）
   アーティファクトでは Shadow DOM の中に入る：ROOT は その根、保存先は KB_USE("db") → flows/<id>/… */
const KK = window.KanbanKit;
const ROOT = window.__kanbanRoot || document;
const APP_VIEW = "kanban";
if (window.HelpKit && ROOT === document) window.HelpKit.setup({ kind: "kanban", auto: true }); // 使い方（絵つき。public/lib/help.js。アプリだけ）
const KB_USE = (n) => (window.__kanbanUse ? window.__kanbanUse(n) : window.claude.use(n));
const $ = (id) => ROOT.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => typeof v === "number" && isFinite(v);
const clone = (o) => JSON.parse(JSON.stringify(o));
const uid = (p) => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const board = $("board"), drawer = $("drawer"), pop = $("pop"), ghost = $("ghost");
const COLORS = KK.COLORS, LC = KK.LABEL_COLORS;
const LINKS = window.ErLinks || null; // 図どうしのリンク（public/lib/links.js）
if (LINKS) LINKS.styleInto(ROOT);
const UI = window.UIKit, IC = (n, c) => UI.icon(n, c); // アイコン（public/lib/ui-kit.js）
UI.styleInto(ROOT); UI.decorate(ROOT);
const ICON = {
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16V16h-9l-4.5 3.5V16H4z"/></svg>',
  desc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9"/></svg>',
  ref: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H5v14h14v-5"/><path d="M13 4h7v7M20 4l-9 9"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
};

/* ---------- 状態 ---------- */
const S = { cols: new Map(), cards: new Map(), meta: new Map(), members: new Map(), comments: new Map() };
const loaded = { cols: false, cards: false };
let db = null, userNs = null, roomNs = null, me = null, canWrite = false, queue = Promise.resolve(), pendingWrites = 0;
const undoStack = [], redoStack = [];
let swapping = false, openCard = null, drag = null, composer = null, menu = null, delArm = null, editLabels = false, renaming = null, needRender = false;
const filter = { q: "", who: "", label: "" };
const VALID = {
  cols: (v) => v && typeof v.name === "string" && num(v.order),
  cards: (v) => v && typeof v.title === "string" && typeof v.col === "string" && num(v.order),
  meta: (v) => v && typeof v === "object",
  members: (v) => v && typeof v.by === "string",
  comments: (v) => v && typeof v.author === "string" && typeof v.text === "string" && typeof v.at === "string",
};

/* ---------- 人（名前・顔） ---------- */
const PROF = new Map();
const NOFACE = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#c9c9c4"/><circle cx="16" cy="13" r="5.5" fill="#fff"/><path d="M6 27c2-5 6-7 10-7s8 2 10 7" fill="#fff"/></svg>');
const nameOf = (id) => (PROF.get(id) && PROF.get(id).name) || (me && id === me.id ? me.name || "あなた" : "だれか");
const faceOf = (id) => (PROF.get(id) && PROF.get(id).avatarUrl) || NOFACE;
const colorOf = (id) => (PROF.get(id) && PROF.get(id).color) || "#8a8a83";
let profBusy = false;
async function resolveProfiles() {
  if (!userNs || typeof userNs.profiles !== "function" || profBusy) return;
  const ids = new Set([...S.members.keys()]);
  for (const c of S.cards.values()) { if (c.assignee) ids.add(c.assignee); if (c.by) ids.add(c.by); }
  for (const c of S.comments.values()) ids.add(c.author);
  for (const p of peersNow()) if (p.by) ids.add(p.by);
  const need = [...ids].filter((id) => id && !PROF.has(id)); if (!need.length) return;
  profBusy = true;
  try { const ps = await userNs.profiles(need); for (const id of need) if (ps && ps[id]) PROF.set(id, ps[id]); } catch (_) {}
  profBusy = false;
  render(); renderDrawer(); renderPeople();
}

/* ---------- 保存（書いている途中の変更は画面に重ねる） ---------- */
function setStatus(kind, text) {
  const s = $("status"); s.classList.toggle("err", kind === "err");
  s.textContent = text || ({ saving: "保存中…", saved: "保存しました", ro: "見るだけの表示です", idle: "" })[kind] || "";
  // 「保存しました」は2秒で消す（保存中・保存できなかったときは出したまま）
  clearTimeout(setStatus.t); if (kind === "saved" && !text) setStatus.t = setTimeout(() => { if (s.textContent === "保存しました") s.textContent = ""; }, 2000);
}
function writeOne(c) {
  const ref = db.doc(`${c.coll}/${c.id}`);
  const run = () => (c.data ? ref.set(c.data) : ref.delete());
  const attempt = (n) => run().catch((e) => (e && (e.code === "unavailable" || e.code === "resource_exhausted") && n < 3 ? new Promise((r) => setTimeout(r, (400 + Math.random() * 600) * 2 ** n)).then(() => attempt(n + 1)) : Promise.reject(e)));
  return attempt(0);
}
const PEND = new Map();
function overlayPending(coll, m) { for (const [k, p] of PEND) { const i = k.indexOf("/"); if (k.slice(0, i) !== coll) continue; const id = k.slice(i + 1); if (p.data) m.set(id, p.data); else m.delete(id); } }
window.addEventListener("beforeunload", (ev) => { if (pendingWrites > 0) { ev.preventDefault(); ev.returnValue = ""; } });
function apply(changes, pushUndo = true) {
  if (!canWrite || !db || !changes.length) return;
  if (pushUndo) {
    undoStack.push(changes.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null })));
    if (undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
  }
  for (const c of changes) (c.data ? S[c.coll].set(c.id, c.data) : S[c.coll].delete(c.id));
  if (openCard && !S.cards.has(openCard)) closeDrawer();
  render(); renderDrawer();
  pendingWrites += changes.length; setStatus("saving");
  for (const c of changes) {
    const k = c.coll + "/" + c.id, tok = {}; PEND.set(k, { data: c.data, tok });
    const done = () => { const q = PEND.get(k); if (q && q.tok === tok) PEND.delete(k); };
    queue = queue.then(() => writeOne(c)).then(() => { done(); if (--pendingWrites === 0) setStatus("saved"); else if (pendingWrites > 5) setStatus("saving", `保存中…（残り ${pendingWrites}）`); }, (e) => { done(); pendingWrites--; writeFailed(e); });
  }
}
function writeFailed(e) {
  const code = e && e.code;
  if (code === "invalid_argument" || code === "not_granted" || code === "revoked") { canWrite = false; setStatus("err", "保存できません（見るだけの表示です）"); render(); renderDrawer(true); }
  else if (code === "quota_exceeded") setStatus("err", "保存先がいっぱいで保存できません");
  else if (code === "resource_exhausted") setStatus("err", "保存が混み合っています。少し待ってからもう一度操作してください");
  else setStatus("err", "保存できませんでした。もう一度操作してください");
}
function undo() { const last = undoStack.pop(); if (!last) return; redoStack.push(last.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null }))); apply(last, false); }
function redo() { const nxt = redoStack.pop(); if (!nxt) return; undoStack.push(nxt.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null }))); apply(nxt, false); }
$("undo").onclick = undo; $("redo").onclick = redo;
const putCol = (id, d) => ({ coll: "cols", id, data: d });
const putCard = (id, d) => ({ coll: "cards", id, data: d });

/* ---------- 並び ---------- */
const colsSorted = () => [...S.cols].map(([id, c]) => ({ id, ...c })).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
const cardsIn = (cid) => [...S.cards].filter(([, c]) => c.col === cid).map(([id, c]) => ({ id, ...c })).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
const labelsList = () => { const m = S.meta.get("labels"); return m && Array.isArray(m.list) ? m.list.filter((l) => l && typeof l.k === "string" && typeof l.name === "string") : []; };
const strip = (o) => { const d = { ...o }; delete d.id; return d; };
// list（並んだもの）の at 番目に入れるときの order。間が詰まりすぎたら null（振り直しが要る）
function orderAt(list, at) {
  const prev = list[at - 1], next = list[at];
  if (prev && next) { const v = (prev.order + next.order) / 2; return v > prev.order && v < next.order && next.order - prev.order > 1e-6 ? v : null; }
  return prev ? prev.order + 1 : next ? next.order - 1 : 1;
}
// 列のカードを入れ替えて、order を 1, 2, 3 … に振り直す変更
function renumber(list, coll) { return list.map((x, i) => (coll === "cols" ? putCol : putCard)(x.id, { ...strip(x), order: i + 1 })); }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const addDays = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
function dueInfo(c, col) {
  if (!c.due || !/^\d{4}-\d{2}-\d{2}$/.test(c.due)) return null;
  const [y, m, d] = c.due.split("-").map(Number), now = today();
  const text = (y === new Date().getFullYear() ? "" : y + "/") + m + "/" + d;
  if (col && col.done) return { text, cls: "done", tip: "完了の列" };
  if (c.due < now) return { text, cls: "over", tip: "期限を過ぎています" };
  if (c.due <= addDays(now, 2)) return { text, cls: "soon", tip: c.due === now ? "今日が期限" : "期限が近い" };
  return { text, cls: "", tip: "期限" };
}
const commentsOf = (cid) => [...S.comments].filter(([, c]) => c.anchor && c.anchor.kind === "card" && c.anchor.id === cid).sort((a, b) => (a[1].at < b[1].at ? -1 : 1));
function visible(c) {
  if (filter.who === "__me" ? !(me && c.assignee === me.id) : filter.who === "__none" ? !!c.assignee : filter.who && c.assignee !== filter.who) return false;
  if (filter.label && !(c.labels || []).includes(filter.label)) return false;
  if (filter.q) {
    const q = filter.q.toLowerCase(), lb = labelsList().filter((l) => (c.labels || []).includes(l.k)).map((l) => l.name).join(" ");
    if (![c.title, c.desc, lb, c.assignee ? nameOf(c.assignee) : ""].join(" ").toLowerCase().includes(q)) return false;
  }
  return true;
}
const filtering = () => !!(filter.q || filter.who || filter.label);

/* ---------- 描く ---------- */
function cardHtml(c, col) {
  const lb = new Map(labelsList().map((l) => [l.k, l]));
  const chips = (c.labels || []).map((k) => lb.get(k)).filter(Boolean).map((l) => { const [bg, ink] = LC[l.color] || LC.gray; return `<span class="lbl-chip" style="background:${bg};color:${ink}">${esc(l.name)}</span>`; }).join("");
  const due = dueInfo(c, col), nc = commentsOf(c.id).length;
  const watch = peersNow().filter((p) => !p.isMe && p.presence && p.presence.k === c.id && sameView(p)).map((p) => p.by).filter(Boolean);
  const ft = (due ? `<span class="due ${due.cls}" title="${esc(due.tip)}">${ICON.cal}${esc(due.text)}</span>` : "")
    + (c.desc ? `<span title="説明あり">${ICON.desc}</span>` : "") + (c.url ? `<span title="リンクあり">${ICON.link}</span>` : "")
    + (LINKS && LINKS.clean(c.refs).length ? `<span title="ほかの図へのリンク ${LINKS.clean(c.refs).length} 件">${ICON.ref} ${LINKS.clean(c.refs).length}</span>` : "")
    + (nc ? `<span title="コメント ${nc} 件">${ICON.chat} ${nc}</span>` : "")
    + (watch.length || c.assignee ? `<span class="grow"></span>` : "")
    + (watch.length ? `<span class="watch" title="${esc([...new Set(watch)].map(nameOf).join("、"))} が開いています">${ICON.eye}${[...new Set(watch)].slice(0, 3).map((u) => `<img alt="" src="${esc(faceOf(u))}" style="--rc:${esc(colorOf(u))}">`).join("")}</span>` : "")
    + (c.assignee ? `<img class="who" alt="" title="担当：${esc(nameOf(c.assignee))}" src="${esc(faceOf(c.assignee))}" style="--rc:${esc(colorOf(c.assignee))}">` : "");
  return `<div class="card${openCard === c.id ? " open" : ""}${col && col.done ? " in-done" : ""}${visible(c) ? "" : " dim"}" data-card="${esc(c.id)}" tabindex="0" role="button" aria-label="${esc(c.title || "（題名なし）")}">`
    + (chips ? `<div class="lbls">${chips}</div>` : "") + `<div class="tt">${esc(c.title || "（題名なし）")}</div>` + (ft ? `<div class="ft">${ft}</div>` : "") + `</div>`;
}
function render() {
  if (drag) { needRender = true; return; }
  needRender = false;
  // スクロールの位置と、書いている途中のカードの欄を、描き直しても保つ
  const sx = board.scrollLeft, sy = new Map([...board.querySelectorAll("[data-cards]")].map((n) => [n.dataset.cards, n.scrollTop]));
  const cols = colsSorted(), active = ROOT.activeElement;
  const typing = active && active.closest && active.closest(".composer") ? { sel: active.selectionStart } : null;
  const rn0 = $("col-rn"), rnKeep = rn0 && renaming ? { v: rn0.value, a: rn0.selectionStart, b: rn0.selectionEnd, focus: active === rn0 } : null; // 列の名前を直している途中なら、その文字を保つ
  swapping = true; // 描き直しで消える欄の blur は、名前の確定にしない
  board.innerHTML = cols.map((col) => {
    const list = cardsIn(col.id), th = COLORS[col.color] || COLORS.gray, shown = list.filter(visible).length;
    const over = num(col.wip) && col.wip > 0 && list.length > col.wip;
    const name = renaming === col.id ? `<input id="col-rn" value="${esc(col.name)}" maxlength="60" aria-label="列の名前">` : esc(col.name || "（名前なし）");
    return `<section class="col" data-col="${esc(col.id)}" style="--c:${th.dot};--bg:${th.bg}" aria-label="${esc(col.name)}">
      <div class="col-head" data-colhead="${esc(col.id)}" title="${canWrite ? "ドラッグで列を動かす・ダブルクリックで名前を変える" : ""}"><span class="dot"></span><span class="nm">${name}</span>${col.done ? `<span class="done" title="この列のカードは期限を過ぎても赤くしない">完了</span>` : ""}<span class="n${over ? " over" : ""}" title="${over ? "上限を超えています" : "カードの数"}">${filtering() ? shown + "/" : ""}${list.length}${num(col.wip) && col.wip > 0 ? " / " + col.wip : ""}</span>${canWrite ? `<button class="more" type="button" data-colmore="${esc(col.id)}" aria-label="列の操作" title="列の操作">⋯</button>` : ""}</div>
      <div class="cards" data-cards="${esc(col.id)}">${list.map((c) => cardHtml(c, col)).join("")}</div>
      ${canWrite ? `<div class="add">${composer && composer.col === col.id ? `<div class="composer"><textarea id="cmp" placeholder="カードの題名（Enter で足す・Esc でやめる）" aria-label="新しいカードの題名">${esc(composer.text)}</textarea><div class="row"><button class="btn small primary" type="button" data-cmpok="1">足す</button><button class="btn small" type="button" data-cmpx="1">やめる</button></div></div>` : `<button class="add-btn" type="button" data-addcard="${esc(col.id)}">${IC("plus")}カードを足す</button>`}</div>` : ""}
    </section>`;
  }).join("") + (canWrite && cols.length ? `<button class="col-new" type="button" data-newcol="1">＋ 列を足す</button>` : "");
  swapping = false;
  board.scrollLeft = sx; for (const [k, v] of sy) { const n = board.querySelector(`[data-cards="${CSS.escape(k)}"]`); if (n) n.scrollTop = v; }
  const cmp = $("cmp");
  if (cmp && (typing || composer.focus)) { cmp.focus(); const p = typing ? typing.sel : cmp.value.length; cmp.setSelectionRange(p, p); composer.focus = false; }
  if (cmp) { cmp.oninput = () => { composer.text = cmp.value; }; cmp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); addFromComposer(); } else if (ev.key === "Escape") { composer = null; render(); } }; }
  const rn = $("col-rn");
  if (rn) { rn.focus(); if (rnKeep) { rn.value = rnKeep.v; rn.setSelectionRange(rnKeep.a, rnKeep.b); } else rn.select(); rn.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === "Enter" && !ev.isComposing) rn.blur(); if (ev.key === "Escape") { renaming = null; render(); } }; rn.onblur = () => { if (swapping || !rn.isConnected) return; const id = renaming; renaming = null; const v = rn.value.trim(); const c = S.cols.get(id); if (c && v && v !== c.name) apply([putCol(id, { ...c, name: v.slice(0, 60) })]); else render(); }; }
  // しぼっているとき：見えている数
  const all = S.cards.size, vis = [...S.cards].filter(([id, c]) => visible({ id, ...c })).length, cnt = $("f-cnt");
  cnt.textContent = `${vis} / ${all} 枚`; $("f-clear").hidden = !filtering(); $("f-clear").setAttribute("aria-label", `しぼり込みを解除（${vis} / ${all} 枚を表示中）`); // しぼっているときだけ「n / m 枚 ×」
  $("undo").disabled = !undoStack.length || !canWrite; $("redo").disabled = !redoStack.length || !canWrite;
  emptyCheck();
}
// 探す・しぼる：担当とラベルは、ボタンを押すと出る一覧から選ぶ（顔・色・枚数つき）
const fpop = $("f-pop"); let fOpen = null; // 開いている一覧（who・label）
const countOf = (fn) => [...S.cards.values()].filter(fn).length;
function whoItems() {
  const ids = [...new Set([...S.members.keys(), ...[...S.cards.values()].map((c) => c.assignee).filter(Boolean)])].filter((id) => !(me && id === me.id));
  return [
    { v: "", t: "全員", av: IC("users"), n: S.cards.size },
    ...(me && me.id ? [{ v: "__me", t: "自分（" + nameOf(me.id) + "）", img: faceOf(me.id), n: countOf((c) => c.assignee === me.id) }] : []),
    { v: "__none", t: "担当なし", av: IC("user"), n: countOf((c) => !c.assignee) },
    ...(ids.length ? [{ h: "メンバー" }] : []),
    ...ids.map((id) => ({ v: id, t: nameOf(id), img: faceOf(id), n: countOf((c) => c.assignee === id) })),
  ];
}
function labelItems() {
  return [{ v: "", t: "すべて", av: IC("tag"), n: S.cards.size }, ...labelsList().map((l) => ({ v: l.k, t: l.name, dot: (LC[l.color] || LC.gray)[0], n: countOf((c) => (c.labels || []).includes(l.k)) }))];
}
function renderFilters() {
  const ls = labelsList();
  if (filter.label && !ls.some((l) => l.k === filter.label)) filter.label = "";
  const w = filter.who, wv = w === "__me" ? `<img alt="" src="${esc(faceOf(me && me.id))}">自分` : w === "__none" ? "担当なし" : w ? `<img alt="" src="${esc(faceOf(w))}">${esc(nameOf(w))}` : "全員";
  const lb = ls.find((l) => l.k === filter.label), lv = lb ? `<span class="ldot" style="background:${(LC[lb.color] || LC.gray)[0]}"></span>${esc(lb.name)}` : "すべて";
  const fw = $("f-who"), fl = $("f-label");
  fw.innerHTML = `${IC("user")}<span class="k">担当</span><span class="v">${wv}</span>${IC("chevron", "sm")}`; fw.classList.toggle("on", !!w);
  fl.innerHTML = `${IC("tag")}<span class="k">ラベル</span><span class="v">${lv}</span>${IC("chevron", "sm")}`; fl.classList.toggle("on", !!filter.label);
  $("f-clear").hidden = !filtering();
  if (fOpen) drawPop();
}
function drawPop() {
  const items = fOpen === "who" ? whoItems() : labelItems(), cur = fOpen === "who" ? filter.who : filter.label;
  fpop.setAttribute("aria-label", fOpen === "who" ? "担当でしぼる" : "ラベルでしぼる");
  fpop.innerHTML = items.map((x) => x.h ? `<hr><div class="h">${esc(x.h)}</div>` : `<button type="button" role="option" data-fv="${esc(x.v)}" aria-selected="${cur === x.v}">${x.img ? `<img class="av" alt="" src="${esc(x.img)}">` : x.dot ? `<span class="ldot" style="background:${x.dot}"></span>` : `<span class="av">${x.av || ""}</span>`}<span class="nm">${esc(x.t)}</span><span class="ct">${x.n}</span>${cur === x.v ? IC("check", "ck") : `<span class="ck"></span>`}</button>`).join("");
}
function openPop(which, btn) {
  if (fOpen === which) return closePop();
  fOpen = which; drawPop(); fpop.hidden = false;
  $("f-who").setAttribute("aria-expanded", String(which === "who")); $("f-label").setAttribute("aria-expanded", String(which === "label"));
  const r = btn.getBoundingClientRect(); fpop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 260)) + "px"; fpop.style.top = r.bottom + 6 + "px";
  const sel = fpop.querySelector('[aria-selected="true"]') || fpop.querySelector("button"); if (sel) sel.focus();
}
function closePop(focusBack) { if (!fOpen) return; const b = $(fOpen === "who" ? "f-who" : "f-label"); fOpen = null; fpop.hidden = true; $("f-who").setAttribute("aria-expanded", "false"); $("f-label").setAttribute("aria-expanded", "false"); if (focusBack) b.focus(); }
$("f-who").addEventListener("click", (ev) => openPop("who", ev.currentTarget));
$("f-label").addEventListener("click", (ev) => openPop("label", ev.currentTarget));
fpop.addEventListener("click", (ev) => { const b = ev.target.closest("[data-fv]"); if (!b) return; if (fOpen === "who") filter.who = b.dataset.fv; else filter.label = b.dataset.fv; closePop(true); renderFilters(); render(); });
fpop.addEventListener("keydown", (ev) => {
  ev.stopPropagation();
  const bs = [...fpop.querySelectorAll("button")], i = bs.indexOf(ROOT.activeElement);
  if (ev.key === "Escape") { ev.preventDefault(); closePop(true); }
  else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); const n = bs[(i + (ev.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]; if (n) n.focus(); }
});
document.addEventListener("pointerdown", (ev) => { if (!fOpen) return; const t = ev.composedPath ? ev.composedPath()[0] : ev.target; if (!fpop.contains(t) && !$("f-who").contains(t) && !$("f-label").contains(t)) closePop(); }, true);
$("f-clear").addEventListener("click", () => { filter.q = ""; filter.who = ""; filter.label = ""; $("q").value = ""; renderFilters(); render(); });
$("q").addEventListener("input", (ev) => { filter.q = ev.target.value.trim(); $("f-clear").hidden = !filtering(); render(); });
$("q").addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Escape") { ev.target.value = ""; filter.q = ""; ev.target.blur(); renderFilters(); render(); } });

/* ---------- 足す ---------- */
function openComposer(cid) { if (!canWrite) return; composer = { col: cid, text: "", focus: true }; render(); const n = board.querySelector(`[data-col="${CSS.escape(cid)}"] .cards`); if (n) n.scrollTop = n.scrollHeight; }
function addFromComposer() {
  if (!composer) return;
  const t = composer.text.trim(); if (!t) { composer = null; render(); return; }
  const list = cardsIn(composer.col), id = uid("k");
  const d = { title: t.slice(0, 500), col: composer.col, order: list.length ? list[list.length - 1].order + 1 : 1, by: me && me.id ? me.id : undefined, at: new Date().toISOString() };
  if (!d.by) delete d.by;
  if (filter.label) d.labels = [filter.label]; // しぼっているラベル・担当は、足したカードにも付ける（すぐ見えなくならないように）
  if (filter.who && filter.who !== "__none") d.assignee = filter.who === "__me" ? me && me.id : filter.who;
  if (!d.assignee) delete d.assignee;
  composer = { col: composer.col, text: "", focus: true };
  apply([putCard(id, d)]);
}
function addCol(name) {
  if (!canWrite) return;
  const cols = colsSorted(), used = new Set(cols.map((c) => c.color)), color = Object.keys(COLORS).find((k) => !used.has(k)) || "gray";
  const id = uid("c"); renaming = id;
  apply([putCol(id, { name: name || "新しい列", color, order: cols.length ? cols[cols.length - 1].order + 1 : 1 })]);
  setTimeout(() => { board.scrollLeft = board.scrollWidth; }, 0);
}
function makeDefaults() { const d = KK.defaults(uid); apply(Object.entries(d.cols).map(([id, c]) => putCol(id, c)).concat(labelsList().length ? [] : [{ coll: "meta", id: "labels", data: d.meta.labels }])); }

/* ---------- 列の操作（⋯） ---------- */
function openMenu(html, anchor, kind) {
  pop.innerHTML = html; pop.hidden = false; menu = kind;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + "px"; pop.style.top = (r.bottom + 4 + h > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + "px";
}
function closeMenu() { pop.hidden = true; menu = null; delArm = null; }
function colMenuHtml(cid) {
  const c = S.cols.get(cid); if (!c) return "";
  const n = cardsIn(cid).length, i = colsSorted().findIndex((x) => x.id === cid), last = colsSorted().length - 1;
  return `<button class="it" type="button" data-cm="rename">${IC("rename")}名前を変える</button>
    <div class="sec">色</div><div class="sws">${Object.entries(COLORS).map(([k, t]) => `<button type="button" data-cm="color" data-v="${k}" aria-pressed="${(c.color || "gray") === k}" title="${t.name}" aria-label="${t.name}" style="background:${t.dot}"></button>`).join("")}</div>
    <div class="sec">カードの上限（WIP）</div><div class="wip"><input type="number" min="0" max="99" id="cm-wip" value="${num(c.wip) && c.wip > 0 ? c.wip : ""}" placeholder="なし"> 枚まで</div>
    <button class="it" type="button" data-cm="done">${c.done ? "✓ " : ""}完了の列（期限を過ぎても赤くしない）</button>
    <hr><button class="it" type="button" data-cm="left" ${i <= 0 ? "disabled" : ""}>← 左へ動かす</button><button class="it" type="button" data-cm="right" ${i >= last ? "disabled" : ""}>右へ動かす →</button>
    <hr><button class="it ${delArm === cid ? "armed" : "danger"}" type="button" data-cm="del">${IC("trash")}${delArm === cid ? `もう一度押すと消します${n ? `（中のカード ${n} 枚も）` : ""}` : "この列を消す"}</button>`;
}
pop.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-cm], [data-ex]"); if (!b) return;
  if (b.dataset.ex) { closeMenu(); return exportAs(b.dataset.ex); }
  const cid = menu && menu.startsWith("col:") ? menu.slice(4) : null, c = cid && S.cols.get(cid); if (!c) return;
  const a = b.dataset.cm;
  if (a === "rename") { closeMenu(); renaming = cid; render(); return; }
  if (a === "color") { apply([putCol(cid, { ...c, color: b.dataset.v })]); pop.innerHTML = colMenuHtml(cid); return; }
  if (a === "done") { const d = { ...c }; if (d.done) delete d.done; else d.done = true; apply([putCol(cid, d)]); pop.innerHTML = colMenuHtml(cid); return; }
  if (a === "left" || a === "right") { const cols = colsSorted(), i = cols.findIndex((x) => x.id === cid), j = a === "left" ? i - 1 : i + 1; if (j < 0 || j >= cols.length) return; [cols[i], cols[j]] = [cols[j], cols[i]]; apply(renumber(cols, "cols")); pop.innerHTML = colMenuHtml(cid); return; }
  if (a === "del") { if (delArm !== cid) { delArm = cid; pop.innerHTML = colMenuHtml(cid); return; } closeMenu(); apply([putCol(cid, null), ...cardsIn(cid).map((k) => putCard(k.id, null))]); }
});
pop.addEventListener("change", (ev) => {
  if (ev.target.id !== "cm-wip") return;
  const cid = menu && menu.startsWith("col:") ? menu.slice(4) : null, c = cid && S.cols.get(cid); if (!c) return;
  const v = Math.max(0, Math.min(99, Math.round(+ev.target.value || 0))), d = { ...c }; if (v) d.wip = v; else delete d.wip; apply([putCol(cid, d)]);
});
pop.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Escape") closeMenu(); if (ev.key === "Enter" && ev.target.id === "cm-wip") ev.target.blur(); });
document.addEventListener("pointerdown", (ev) => { const t = ev.composedPath ? ev.composedPath()[0] : ev.target; if (!pop.hidden && !pop.contains(t) && !(t.closest && t.closest("[data-colmore], #export"))) closeMenu(); }, true);
$("export").onclick = (ev) => {
  if (menu === "export") return closeMenu();
  openMenu(`<button class="it" type="button" data-ex="csv">${IC("download")}CSV（表計算ソフト向け）</button><button class="it" type="button" data-ex="json">${IC("download")}JSON（バックアップ・ほかのカンバンへの移し替え）</button>`, ev.currentTarget, "export");
};
function exportAs(kind) {
  const name = (pageTitle() || "kanban").replace(/[\\/:*?"<>|]/g, "_");
  const blob = kind === "csv" ? new Blob([KK.toCSV(S.cols, S.cards, labelsList(), nameOf)], { type: "text/csv" }) : new Blob([JSON.stringify({ type: "kanban", cols: Object.fromEntries(S.cols), cards: Object.fromEntries(S.cards), meta: Object.fromEntries(S.meta), members: Object.fromEntries(S.members), comments: Object.fromEntries(S.comments) }, null, 2)], { type: "application/json" });
  const fn = `${name}.${kind}`;
  if (window.__kanbanSave) return window.__kanbanSave(fn, blob);
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fn; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* ---------- 盤の上のクリック ---------- */
board.addEventListener("click", (ev) => {
  const t = ev.target;
  const ac = t.closest("[data-addcard]"); if (ac) return openComposer(ac.dataset.addcard);
  if (t.closest("[data-cmpok]")) return addFromComposer();
  if (t.closest("[data-cmpx]")) { composer = null; return render(); }
  if (t.closest("[data-newcol]")) return addCol();
  const mo = t.closest("[data-colmore]"); if (mo) { if (menu === "col:" + mo.dataset.colmore) return closeMenu(); delArm = null; openMenu(colMenuHtml(mo.dataset.colmore), mo, "col:" + mo.dataset.colmore); return; }
});
board.addEventListener("dblclick", (ev) => {
  const h = ev.target.closest(".col-head"); if (h && canWrite && !ev.target.closest("button")) { renaming = h.dataset.colhead; render(); return; }
  const cs = ev.target.closest(".cards"); if (cs && !ev.target.closest(".card") && canWrite) openComposer(cs.dataset.cards);
});
board.addEventListener("keydown", (ev) => { const c = ev.target.closest && ev.target.closest(".card"); if (c && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); openDrawer(c.dataset.card); } });

/* ---------- ドラッグ（カード：列の中・列から列へ／列：左右に） ---------- */
board.addEventListener("pointerdown", (ev) => {
  if (ev.button !== 0) return;
  const card = ev.target.closest(".card"), head = !card && ev.target.closest(".col-head");
  if (card) drag = { kind: "card", id: card.dataset.card, el: card, sx: ev.clientX, sy: ev.clientY, started: false };
  else if (head && canWrite && !ev.target.closest("button, input")) drag = { kind: "col", id: head.dataset.colhead, el: head.closest(".col"), sx: ev.clientX, sy: ev.clientY, started: false };
  else return;
  window.addEventListener("pointermove", onDragMove); window.addEventListener("pointerup", onDragEnd); window.addEventListener("pointercancel", onDragCancel);
});
function startDrag() {
  drag.started = true;
  const r = drag.el.getBoundingClientRect();
  drag.dx = drag.sx - r.left; drag.dy = drag.sy - r.top;
  ghost.innerHTML = ""; const cl = drag.el.cloneNode(true); cl.classList.remove("open"); ghost.appendChild(cl);
  ghost.style.width = r.width + "px"; ghost.hidden = false;
  drag.el.classList.add(drag.kind === "card" ? "dragging" : "col-ghost");
  if (pop && !pop.hidden) closeMenu();
}
function onDragMove(ev) {
  if (!drag) return;
  if (!drag.started) { if (!canWrite || Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 5) return; startDrag(); }
  ev.preventDefault();
  ghost.style.left = ev.clientX - drag.dx + "px"; ghost.style.top = ev.clientY - drag.dy + "px";
  board.querySelectorAll(".drop-mark, .col-mark").forEach((n) => n.remove());
  board.querySelectorAll(".drop-col").forEach((n) => n.classList.remove("drop-col"));
  const br = board.getBoundingClientRect();
  // 端に近いと、盤を横に動かす
  if (ev.clientX > br.right - 50) board.scrollLeft += 14; else if (ev.clientX < br.left + 50) board.scrollLeft -= 14;
  const cols = [...board.querySelectorAll(".col")];
  if (drag.kind === "card") {
    const col = cols.find((c) => { const r = c.getBoundingClientRect(); return ev.clientX >= r.left - 7 && ev.clientX <= r.right + 7; });
    drag.target = null; if (!col) return;
    col.classList.add("drop-col");
    const box = col.querySelector(".cards"), cr = box.getBoundingClientRect();
    if (ev.clientY > cr.bottom - 30) box.scrollTop += 12; else if (ev.clientY < cr.top + 30) box.scrollTop -= 12;
    const items = [...box.querySelectorAll(".card:not(.dim)")].filter((n) => n.dataset.card !== drag.id);
    let at = items.findIndex((n) => { const r = n.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; }); if (at < 0) at = items.length;
    const mark = document.createElement("div"); mark.className = "drop-mark";
    if (items[at]) box.insertBefore(mark, items[at]); else box.appendChild(mark);
    drag.target = { col: col.dataset.col, before: items[at] ? items[at].dataset.card : null };
  } else {
    const others = cols.filter((c) => c !== drag.el);
    let at = others.findIndex((c) => { const r = c.getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; }); if (at < 0) at = others.length;
    const mark = document.createElement("div"); mark.className = "col-mark";
    if (others[at]) board.insertBefore(mark, others[at]); else { const nw = board.querySelector(".col-new"); board.insertBefore(mark, nw || null); }
    drag.target = { before: others[at] ? others[at].dataset.col : null };
  }
}
function onDragEnd(ev) {
  const d = drag; detach(); drag = null;
  if (!d) return;
  if (!d.started) { if (d.kind === "card") openDrawer(d.id); render(); return; }
  ghost.hidden = true; ghost.innerHTML = "";
  if (!d.target) { render(); return; }
  if (d.kind === "card") moveCard(d.id, d.target.col, d.target.before);
  else moveCol(d.id, d.target.before);
  if (needRender) render();
}
function onDragCancel() { detach(); drag = null; ghost.hidden = true; ghost.innerHTML = ""; render(); }
function detach() { window.removeEventListener("pointermove", onDragMove); window.removeEventListener("pointerup", onDragEnd); window.removeEventListener("pointercancel", onDragCancel); }
// カードを列 col の、カード before の前（null なら最後）へ
function moveCard(id, col, before) {
  const c = S.cards.get(id); if (!c || !S.cols.has(col)) { render(); return; }
  const list = cardsIn(col).filter((x) => x.id !== id);
  let at = before ? list.findIndex((x) => x.id === before) : list.length; if (at < 0) at = list.length;
  const o = orderAt(list, at);
  if (o !== null) { if (c.col === col && c.order === o) { render(); return; } apply([putCard(id, { ...c, col, order: o })]); return; }
  list.splice(at, 0, { id, ...c, col }); apply(renumber(list, "cards"));
}
function moveCol(id, before) {
  const list = colsSorted().filter((x) => x.id !== id), c = S.cols.get(id); if (!c) return;
  let at = before ? list.findIndex((x) => x.id === before) : list.length; if (at < 0) at = list.length;
  const o = orderAt(list, at);
  if (o !== null) { if (c.order === o) { render(); return; } apply([putCol(id, { ...c, order: o })]); return; }
  list.splice(at, 0, { id, ...c }); apply(renumber(list, "cols"));
}

/* ---------- 右の欄（カードの中身） ---------- */
function openDrawer(id) { if (!S.cards.has(id)) return; openCard = id; editLabels = false; delArm = null; cmDelArm = null; drawer.hidden = false; renderDrawer(true); render(); sendPres(); }
function closeDrawer() { openCard = null; drawer.hidden = true; drawer.innerHTML = ""; render(); sendPres(); }
let cardDel = false, cmDelArm = null;
function renderDrawer(force) {
  if (!openCard) return;
  const c = S.cards.get(openCard); if (!c) { closeDrawer(); return; }
  const ae = ROOT.activeElement;
  if (!force && ae && drawer.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  const ro = !canWrite, col = S.cols.get(c.col), ls = labelsList();
  const people = [...new Set([...S.members.keys(), ...(c.assignee ? [c.assignee] : [])])];
  const watch = [...new Set(peersNow().filter((p) => !p.isMe && p.presence && p.presence.k === openCard && sameView(p)).map((p) => p.by).filter(Boolean))];
  const when = (iso) => { try { return new Date(iso).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (_) { return ""; } };
  const cms = commentsOf(openCard);
  drawer.innerHTML = `<div class="top"><textarea id="d-title" rows="1" aria-label="カードの題名" ${ro ? "readonly" : ""}>${esc(c.title)}</textarea><button class="x" type="button" id="d-close" aria-label="閉じる" title="閉じる（Esc）">${IC("close")}</button></div>
    <p class="sub">${col ? esc(col.name) : "（列なし）"}${c.by ? `・作った人 ${esc(nameOf(c.by))}` : ""}${c.at ? `・${esc(when(c.at))}` : ""}</p>
    ${watch.length ? `<div class="watching">${watch.map((u) => `<img alt="" src="${esc(faceOf(u))}">`).join("")}${esc(watch.map(nameOf).join("、"))} も見ています</div>` : ""}
    <div class="lbl">列</div><select id="d-col" ${ro ? "disabled" : ""}>${colsSorted().map((x) => `<option value="${esc(x.id)}"${x.id === c.col ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
    <div class="lbl">担当</div><div class="people-pick">${`<button type="button" class="none" data-who="" aria-pressed="${!c.assignee}" ${ro ? "disabled" : ""}>なし</button>`}${people.map((u) => `<button type="button" data-who="${esc(u)}" aria-pressed="${c.assignee === u}" ${ro ? "disabled" : ""}><img alt="" src="${esc(faceOf(u))}">${esc(nameOf(u))}${me && u === me.id ? "（自分）" : ""}</button>`).join("")}</div>
    <p class="note">担当の候補は、このカンバンを開いたことのある人です。</p>
    <div class="lbl">期限</div><div class="row"><input type="date" id="d-due" value="${esc(c.due || "")}" ${ro ? "readonly" : ""}>${c.due && !ro ? `<button class="btn small" type="button" id="d-due-x">期限をなくす</button>` : ""}${(() => { const di = dueInfo(c, col); return di && di.cls && di.cls !== "done" ? `<span class="note" style="margin:0;color:${di.cls === "over" ? "#a31d3a" : "#8a4708"}">${esc(di.tip)}</span>` : ""; })()}</div>
    <div class="lbl">ラベル${ro ? "" : `<button class="lnk" type="button" id="d-lbl-edit">${editLabels ? "終わる" : "ラベルを編集"}</button>`}</div>
    ${editLabels ? `<div class="lbl-edit">${ls.map((l) => { const [bg, ink] = LC[l.color] || LC.gray; return `<div class="r"><button type="button" class="sw" data-lcol="${esc(l.k)}" title="色を変える" aria-label="色を変える" style="background:${bg};box-shadow:inset 0 0 0 2px ${ink}"></button><input type="text" data-lname="${esc(l.k)}" value="${esc(l.name)}" maxlength="30" aria-label="ラベルの名前"><button type="button" class="del" data-ldel="${esc(l.k)}" title="このラベルを消す" aria-label="このラベルを消す">×</button></div>`; }).join("")}<div><button class="btn small" type="button" id="d-lbl-add">＋ ラベルを足す</button></div></div>`
      : `<div class="lbl-pick">${ls.length ? ls.map((l) => { const [bg, ink] = LC[l.color] || LC.gray; return `<button type="button" data-lbl="${esc(l.k)}" aria-pressed="${(c.labels || []).includes(l.k)}" style="background:${bg};color:${ink}" ${ro ? "disabled" : ""}>${esc(l.name)}</button>`; }).join("") : `<span class="note" style="margin:0">ラベルはまだありません</span>`}</div>`}
    <div class="lbl">説明</div><textarea class="desc" id="d-desc" placeholder="くわしい内容・メモ" ${ro ? "readonly" : ""}>${esc(c.desc || "")}</textarea>
    <div class="lbl">リンク</div><div class="row" style="flex-wrap:nowrap"><input type="text" id="d-url" value="${esc(c.url || "")}" placeholder="https://…（Figma・資料など）" ${ro ? "readonly" : ""}>${c.url ? `<button class="btn small" type="button" id="d-url-open" style="flex:none;white-space:nowrap">開く</button>` : ""}</div>
    ${LINKS ? `<div class="lbl">ほかの図へ</div><div id="d-refs">${LINKS.listHtml(c.refs, canWrite)}</div>` : ""}
    <div class="lbl">コメント${cms.length ? `（${cms.length}）` : ""}</div>
    <div class="cmts">${cms.map(([cid, m]) => `<div class="cmt"><img alt="" src="${esc(faceOf(m.author))}"><div><div class="h"><b>${esc(nameOf(m.author))}</b><span>${esc(when(m.at))}</span>${me && m.author === me.id && canWrite ? `<button type="button" class="cm-ib" data-cmdel="${esc(cid)}" title="消す" aria-label="消す">${IC("trash")}</button>` : ""}</div><div class="b">${esc(m.text)}</div>${cmDelArm === cid ? `<div class="cf" role="alert"><span>このコメントを消しますか？</span><span class="row"><button class="btn small" type="button" data-cmdel-x="1">やめる</button><button class="btn small danger-fill" type="button" data-cmdel-ok="${esc(cid)}">${IC("trash")}消す</button></span></div>` : ""}</div></div>`).join("")}</div>
    ${canWrite && me && me.id ? `<div class="cm-new" style="margin-top:10px"><textarea id="d-cm" placeholder="コメントを書く（${isMac ? "⌘" : "Ctrl"}＋Enter で送る）" aria-label="コメント"></textarea><div class="row" style="margin-top:6px"><button class="btn small primary" type="button" id="d-cm-send">${IC("send")}送信</button></div></div>` : ""}
    ${ro ? "" : `<div class="row" style="margin-top:22px"><button class="btn small" type="button" id="d-dup">${IC("copy")}複製</button><button class="btn small ${cardDel ? "armed" : "danger"}" type="button" id="d-del">${IC("trash")}${cardDel ? "もう一度押すと消します" : "カードを消す"}</button></div>`}`;
  wireDrawer();
  const ti = $("d-title"); ti.style.height = "auto"; ti.style.height = ti.scrollHeight + "px";
}
function editCard(fn) { if (!canWrite || !openCard) return; const c = S.cards.get(openCard); if (!c) return; const d = fn(clone(c)); if (JSON.stringify(d) !== JSON.stringify(c)) apply([putCard(openCard, d)]); renderDrawer(true); }
function editLabelsList(fn) { if (!canWrite) return; const list = fn(clone(labelsList())); apply([{ coll: "meta", id: "labels", data: { list } }]); renderFilters(); renderDrawer(true); }
function wireDrawer() {
  const q = (s) => drawer.querySelector(s), qa = (s) => drawer.querySelectorAll(s);
  q("#d-close").onclick = closeDrawer;
  const ti = q("#d-title");
  ti.oninput = () => { ti.style.height = "auto"; ti.style.height = ti.scrollHeight + "px"; };
  ti.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); ti.blur(); } if (ev.key === "Escape") { ti.value = (S.cards.get(openCard) || {}).title || ""; ti.blur(); } };
  ti.onchange = () => editCard((c) => ({ ...c, title: ti.value.trim().slice(0, 500) || c.title }));
  const sc = q("#d-col"); if (sc) sc.onchange = () => { const c = S.cards.get(openCard); if (!c || sc.value === c.col) return; const list = cardsIn(sc.value); apply([putCard(openCard, { ...c, col: sc.value, order: list.length ? list[list.length - 1].order + 1 : 1 })]); renderDrawer(true); };
  qa("[data-who]").forEach((b) => (b.onclick = () => editCard((c) => { if (b.dataset.who) c.assignee = b.dataset.who; else delete c.assignee; return c; })));
  const du = q("#d-due"); if (du) du.onchange = () => editCard((c) => { if (/^\d{4}-\d{2}-\d{2}$/.test(du.value)) c.due = du.value; else delete c.due; return c; });
  const dx = q("#d-due-x"); if (dx) dx.onclick = () => editCard((c) => { delete c.due; return c; });
  qa("[data-lbl]").forEach((b) => (b.onclick = () => editCard((c) => { const s = new Set(c.labels || []); s.has(b.dataset.lbl) ? s.delete(b.dataset.lbl) : s.add(b.dataset.lbl); const keep = labelsList().map((l) => l.k).filter((k) => s.has(k)); if (keep.length) c.labels = keep; else delete c.labels; return c; })));
  const le = q("#d-lbl-edit"); if (le) le.onclick = () => { editLabels = !editLabels; renderDrawer(true); };
  const keys = Object.keys(LC);
  qa("[data-lcol]").forEach((b) => (b.onclick = () => editLabelsList((list) => list.map((l) => (l.k === b.dataset.lcol ? { ...l, color: keys[(keys.indexOf(l.color) + 1) % keys.length] } : l)))));
  qa("[data-lname]").forEach((inp) => { inp.onchange = () => { const v = inp.value.trim().slice(0, 30); if (v) editLabelsList((list) => list.map((l) => (l.k === inp.dataset.lname ? { ...l, name: v } : l))); }; inp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === "Enter" && !ev.isComposing) inp.blur(); }; });
  qa("[data-ldel]").forEach((b) => (b.onclick = () => editLabelsList((list) => list.filter((l) => l.k !== b.dataset.ldel))));
  const la = q("#d-lbl-add"); if (la) la.onclick = () => editLabelsList((list) => { const used = new Set(list.map((l) => l.color)); list.push({ k: uid("l"), name: "新しいラベル", color: keys.find((k) => !used.has(k)) || "gray" }); return list; });
  const de = q("#d-desc"); if (de) { de.onchange = () => editCard((c) => { const v = de.value.replace(/\s+$/, "").slice(0, 10000); if (v) c.desc = v; else delete c.desc; return c; }); de.onkeydown = (ev) => ev.stopPropagation(); }
  const du2 = q("#d-url"); if (du2) { du2.onchange = () => editCard((c) => { let v = du2.value.trim().slice(0, 2000); if (v && !/^https?:\/\//i.test(v) && /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v)) v = "https://" + v; if (v && /^https?:\/\//i.test(v)) c.url = v; else delete c.url; return c; }); du2.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); du2.blur(); } }; }
  const uo = q("#d-url-open"); if (uo) uo.onclick = () => { const c = S.cards.get(openCard); if (c && /^https?:\/\//i.test(c.url || "")) { const w = window.open(c.url, "_blank", "noopener,noreferrer"); if (!w) setStatus("err", "リンクを開けませんでした（この表示では新しいタブを開けないようです）"); } };
  const rf = q("#d-refs"); if (rf && LINKS) LINKS.wire(rf, (S.cards.get(openCard) || {}).refs, (refs) => editCard((c) => { if (refs.length) c.refs = refs; else delete c.refs; return c; }), () => renderDrawer());
  const cm = q("#d-cm"), send = () => { const t = cm.value.trim(); if (!t || !me || !me.id) return; const id = uid("m"); apply([{ coll: "comments", id, data: { author: me.id, text: t.slice(0, 5000), at: new Date().toISOString(), anchor: { kind: "card", id: openCard, x: 0, y: 0 } } }], false); cm.value = ""; renderDrawer(true); const n = $("d-cm"); if (n) n.focus(); };
  if (cm) { cm.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); send(); } }; q("#d-cm-send").onclick = send; }
  qa("[data-cmdel]").forEach((b) => (b.onclick = () => { cmDelArm = b.dataset.cmdel; renderDrawer(true); })); // 消すかを確かめる欄を出す
  qa("[data-cmdel-x]").forEach((b) => (b.onclick = () => { cmDelArm = null; renderDrawer(true); }));
  qa("[data-cmdel-ok]").forEach((b) => (b.onclick = () => { const id = b.dataset.cmdelOk; cmDelArm = null; apply([{ coll: "comments", id, data: null }], false); }));
  const dd = q("#d-dup"); if (dd) dd.onclick = () => { const c = S.cards.get(openCard); if (!c) return; const list = cardsIn(c.col), i = list.findIndex((x) => x.id === openCard), id = uid("k"); const o = orderAt(list, i + 1); const d = { ...clone(c), title: c.title + "（コピー）", order: o === null ? c.order + 0.5 : o, at: new Date().toISOString() }; if (me && me.id) d.by = me.id; apply([putCard(id, d)]); openDrawer(id); };
  const dl = q("#d-del"); if (dl) dl.onclick = () => { if (!cardDel) { cardDel = true; renderDrawer(true); setTimeout(() => { if (cardDel) { cardDel = false; renderDrawer(); } }, 4000); return; } cardDel = false; const id = openCard; closeDrawer(); apply([putCard(id, null)]); };
}

/* ---------- 今見ている人 ---------- */
function peersNow() { try { return roomNs ? roomNs.peers() : []; } catch (_) { return []; } }
const viewKey = () => window.__viewKey || "";
const sameView = (p) => (p.presence && (p.presence.v || "")) === viewKey();
function sendPres() { if (roomNs) roomNs.presence({ k: openCard || null, ...(window.__viewKey ? { v: window.__viewKey } : {}) }).catch(() => {}); }
function renderPeople() {
  const box = $("people"), seen = new Map();
  for (const p of peersNow()) { if (p.kind && p.kind !== "viewer") continue; if (!p.isMe && !sameView(p)) continue; const id = p.by || "peer:" + p.peer; if (!seen.has(id) || p.isMe) seen.set(id, p); }
  if (me && me.id && !seen.has(me.id)) seen.set(me.id, { isMe: true, by: me.id });
  const arr = [...seen].sort((a, b) => (a[1].isMe ? -1 : b[1].isMe ? 1 : 0)), shown = arr.slice(0, 6);
  box.innerHTML = shown.map(([id, p]) => { const real = !id.startsWith("peer:"), nm = (real ? nameOf(id) : "だれか") + (p.isMe ? "（あなた）" : ""); return `<button type="button" data-person="${esc(id)}" title="${esc(nm)}" aria-label="${esc(nm)}" style="border-color:${esc(real ? colorOf(id) : "#c9c9c4")}"><img alt="" src="${esc(real ? faceOf(id) : NOFACE)}"></button>`; }).join("") + (arr.length > 6 ? `<span class="more">+${arr.length - 6}</span>` : "");
  box.hidden = !arr.length;
}
$("people").addEventListener("click", (ev) => { const b = ev.target.closest("[data-person]"); if (b && me && b.dataset.person === me.id && window.erProfile) window.erProfile.open(); });

/* ---------- キーボード ---------- */
document.addEventListener("keydown", (ev) => {
  if (window.__view && window.__view !== APP_VIEW) return; // 1つのページにいくつも図があるとき、表に出ていないものは反応しない
  const ae = ROOT.activeElement || (ROOT === document ? null : document.activeElement);
  if (ae && (/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) || ae.isContentEditable)) return;
  const mod = ev.metaKey || ev.ctrlKey;
  if (mod && (ev.key === "z" || ev.key === "Z")) { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
  if (mod && (ev.key === "y" || ev.key === "Y")) { ev.preventDefault(); redo(); return; }
  if (mod) return;
  if (ev.key === "Escape") { if (!pop.hidden) closeMenu(); else if (openCard) closeDrawer(); else if (composer) { composer = null; render(); } return; }
  if (ev.key === "/") { ev.preventDefault(); $("q").focus(); return; }
  if ((ev.key === "n" || ev.key === "N") && canWrite) { const c = colsSorted()[0]; if (c) { ev.preventDefault(); openComposer(c.id); } return; }
});

/* ---------- 変更の履歴（public/lib/history.js） ---------- */
const CONTENT = ["cols", "cards", "meta"];
const snapshotNow = () => Object.fromEntries(CONTENT.map((c) => [c, Object.fromEntries([...S[c]].map(([id, v]) => [id, clone(v)]))]));
let histStore = null;
async function getHist() {
  if (histStore) return histStore;
  let s = null; try { s = await KB_USE("history"); } catch (_) {}
  histStore = s || (window.ErHistory && db ? window.ErHistory.dbStore(db) : null);
  return histStore;
}
const histOpts = (store) => ({
  store, snapshot: snapshotNow, kind: "kanban", title: pageTitle(), me, nameOf, canWrite, save: window.__kanbanSave,
  restore: async (snap) => { const ch = window.ErHistory.changesTo(snapshotNow(), snap, CONTENT).filter((c) => !c.data || VALID[c.coll](c.data)); apply(ch); return ch.length; },
});
$("hist").onclick = async () => { const st = await getHist(); if (!st || !window.ErHistory) { setStatus("err", "履歴が使えません"); return; } window.ErHistory.open(histOpts(st)); };
let autoDone = false;
function autoHist() { if (autoDone) return; autoDone = true; setTimeout(async () => { const st = await getHist(); if (st && window.ErHistory) window.ErHistory.auto(histOpts(st)); }, 1500); }

/* ---------- 題名・空のとき ---------- */
const titleIn = $("title");
const pageTitle = () => { const p = S.meta.get("page"); return (p && p.title) || "カンバン"; };
function renderHead() { if (ROOT.activeElement !== titleIn) titleIn.value = pageTitle(); titleIn.readOnly = !canWrite; if (!window.__view) document.title = pageTitle() + "｜カンバン"; }
titleIn.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") titleIn.blur(); if (ev.key === "Escape") { titleIn.value = pageTitle(); titleIn.blur(); } });
titleIn.addEventListener("change", () => { const v = titleIn.value.trim(); if (!v || v === pageTitle()) { titleIn.value = pageTitle(); return; } const p = S.meta.get("page") || {}; apply([{ coll: "meta", id: "page", data: { ...p, title: v.slice(0, 200), sub: p.sub || "" } }]); renderHead(); if (window.__onFlowTitle) window.__onFlowTitle(v.slice(0, 200)); });
if (/^\/b\//.test(location.pathname)) { const bk = $("back"); bk.hidden = false; bk.href = window.erProfile ? window.erProfile.withAs("/") : "/"; }
function showMsg(html) { const m = $("msg"); m.hidden = !html; m.firstElementChild.innerHTML = html || ""; const b = m.querySelector("[data-defaults]"); if (b) b.onclick = makeDefaults; }
function emptyCheck() {
  const m = $("msg");
  if (loaded.cols && !S.cols.size) showMsg(canWrite ? `<b>まだ列がありません</b><br>ふつうの4列（やること・進行中・確認待ち・完了）とラベルを作るか、上の「＋ 列」で1つずつ足してください。<br><button class="btn primary" type="button" data-defaults="1">4列を作る</button>` : "まだ列がありません");
  else if (m.firstElementChild.innerHTML.startsWith("<b>まだ列")) showMsg("");
}

/* ---------- 読み込み ---------- */
async function start() {
  render();
  if (!window.__kanbanUse && (!window.claude || typeof window.claude.use !== "function")) { showMsg("保存先につながりません。図の一覧から開き直してください。"); setStatus("err", "保存先が使えません"); return; }
  db = await KB_USE("db");
  if (!db) { showMsg("保存先が使えません。"); setStatus("err", "保存先が使えません"); return; }
  try { userNs = await KB_USE("user"); } catch (_) { userNs = null; }
  try { me = userNs && typeof userNs.me === "function" ? await userNs.me() : null; } catch (_) { me = null; }
  try { const c = userNs ? await userNs.can("data.write") : null; canWrite = c !== false; } catch (_) { canWrite = true; }
  if (me && me.id) PROF.set(me.id, { id: me.id, name: me.name, avatarUrl: me.avatarUrl, color: me.color, email: me.email });
  setStatus(canWrite ? "idle" : "ro"); renderHead();
  subscribe();
  try { roomNs = await KB_USE("room"); } catch (_) { roomNs = null; }
  if (roomNs) roomNs.onPeers(() => { renderPeople(); render(); renderDrawer(); resolveProfiles(); }, () => { roomNs = null; renderPeople(); });
  renderPeople(); sendPres();
  if (window.erProfile) window.erProfile.ensure(); // 名前をまだ登録していなければ聞く（Cloudflare 版）
}
let unsubs = [], joined = false;
let pendingFocus = LINKS && !window.__kanbanUse ? LINKS.takeGo() : null; // アプリ：/b/<id>#go-<カードの id> で開いたとき
// そのカードを開いて、見える所までスクロール（しぼっていて見えないときは、しぼりを外す）
function focusCard(id) {
  if (!S.cards.has(id)) return;
  const c = S.cards.get(id); if (!visible({ id, ...c })) { filter.q = ""; filter.who = ""; filter.label = ""; $("q").value = ""; renderFilters(); }
  openDrawer(id);
  const n = board.querySelector(`[data-card="${CSS.escape(id)}"]`); if (n) n.scrollIntoView({ block: "nearest", inline: "center" });
}
function subscribe() {
  unsubs.forEach((u) => { try { u(); } catch (_) {} }); unsubs = [];
  const timer = setTimeout(() => { if (window.__kanbanUse && window.__view !== APP_VIEW) return; if (!(loaded.cols && loaded.cards)) { showMsg("保存先にまだ届きません。通信の状態を確かめてください。"); setStatus("err", "読み込めていません"); } }, 10000);
  for (const coll of ["cols", "cards", "meta", "members", "comments"]) {
    unsubs.push(db.collection(coll).onSnapshot((snap) => {
      const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (VALID[coll](v)) m.set(d.id, v); }
      overlayPending(coll, m); S[coll] = m;
      if (coll in loaded) loaded[coll] = true;
      if (loaded.cols && loaded.cards) { clearTimeout(timer); if ($("status").textContent === "読み込み中…") setStatus(canWrite ? "idle" : "ro"); autoHist(); }
      if (coll === "meta") renderHead();
      if (coll === "members" && !joined && canWrite && me && me.id && !m.has(me.id)) { joined = true; apply([{ coll: "members", id: me.id, data: { by: me.id, at: new Date().toISOString() } }], false); } // 開いた人を担当の候補に
      if (openCard && !S.cards.has(openCard)) closeDrawer();
      if (pendingFocus && loaded.cards && S.cards.has(pendingFocus)) { const f = pendingFocus; pendingFocus = null; setTimeout(() => focusCard(f), 0); } // 別の図のリンクから来たとき
      renderFilters(); render(); renderDrawer(); resolveProfiles();
    }, (err) => { clearTimeout(timer); if (coll in loaded) loaded[coll] = true; showMsg("保存先から読み込めませんでした（" + esc(err && err.code) + "）。"); setStatus("err", "読み込めませんでした"); }));
  }
}
// 別のカンバンに切りかえるとき（アーティファクト）：手元の状態を空にする
window.__kanbanApp = {
  busy: () => pendingWrites > 0,
  reset() {
    drag = null; composer = null; renaming = null; closeMenu(); openCard = null; drawer.hidden = true; drawer.innerHTML = ""; editLabels = false; cardDel = false;
    undoStack.length = 0; redoStack.length = 0; PEND.clear(); joined = false;
    S.cols = new Map(); S.cards = new Map(); S.meta = new Map(); S.members = new Map(); S.comments = new Map();
    loaded.cols = loaded.cards = false; pendingFocus = null; autoDone = false; filter.q = ""; filter.who = ""; filter.label = ""; $("q").value = "";
    showMsg(""); setStatus(canWrite ? "idle" : "ro"); renderHead(); renderFilters(); render(); sendPres();
  },
  focus(id) { if (loaded.cards && S.cards.has(id)) focusCard(id); else pendingFocus = id; },
};
if (!window.__kanbanUse) window.__focusHere = (id) => window.__kanbanApp.focus(id);
renderFilters();
start();
})();

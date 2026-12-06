// カンバンの状態と動き（前の kanban.js をそのまま移したもの）。画面（*.svelte）は、ここの「〜の形」（boardView など）を読んで描く
//   保存先の入れ物：cols（列 { name, order, color, wip?, done? }）・cards（カード { title, col, order, assignee?, due?, labels?, desc?, url?, refs?, by, at }）
//     meta（page＝題名、labels＝ラベルの一覧 { list: [{ k, name, color }] }）・members（開いた人。担当の候補）・comments（カードのコメント）
//   描き直しのきっかけ：前の render()・renderDrawer()・renderFilters()・renderPeople() は、V の数を1つ増やす。画面はその数が変わったときだけ形を作り直す
//   （右の欄は、中の欄に書いている途中なら作り直さない。前と同じ）
//   設計ボードツールでは Shadow DOM の中に入る：ROOT はその根、保存先は KB_USE("db") → flows/<id>/…
import { tick } from "svelte";

export type Coll = "cols" | "cards" | "meta" | "members" | "comments";
export interface Col { name: string; order: number; color?: string; wip?: number; done?: boolean }
export interface Card { title: string; col: string; order: number; assignee?: string; due?: string; labels?: string[]; desc?: string; url?: string; refs?: unknown[]; by?: string; at?: string }
export interface Label { k: string; name: string; color: string }
export interface Comment { author: string; text: string; at: string; anchor?: { kind: string; id: string; x: number; y: number } }
interface Member { by: string; at?: string }
interface Prof { id?: string; name?: string; avatarUrl?: string; color?: string; email?: string }
interface Me extends Prof { id: string }
interface Snap { docs: { id: string; data(): any }[] }
interface Db {
  collection(c: string): { onSnapshot(ok: (s: Snap) => void, err?: (e: any) => void): () => void };
  doc(path: string): { set(d: unknown): Promise<unknown>; delete(): Promise<unknown> };
}
interface UserNs { me?(): Promise<Me | null>; can(p: string): Promise<boolean>; profiles?(ids: string[]): Promise<Record<string, Prof>> }
interface Peer { peer?: string; by?: string; isMe?: boolean; kind?: string; presence?: { k?: string | null; v?: string } }
interface RoomNs { peers(): Peer[]; presence(p: object): Promise<unknown>; onPeers(f: () => void, onLeave?: () => void): () => void }
type Change = { coll: Coll; id: string; data: any };
type CardV = Card & { id: string };
type ColV = Col & { id: string };

export const KK = window.KanbanKit;
export const ROOT: Document | ShadowRoot = window.__kanbanRoot || document;
export const APP_VIEW = "kanban";
const KB_USE = (n: string) => (window.__kanbanUse ? window.__kanbanUse(n) : window.claude!.use(n));
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const num = (v: unknown): v is number => typeof v === "number" && isFinite(v);
export const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o));
export const uid = (p: string) => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
export const COLORS: Record<string, { dot: string; bg: string; name: string }> = KK.COLORS;
export const LC: Record<string, [string, string]> = KK.LABEL_COLORS;
export const LINKS = window.ErLinks || null; // 図どうしのリンク（src/kit/links.ts）
export const UI = window.UIKit;
export const IC = (n: string, c?: string) => UI.icon(n, c); // アイコン（src/kit/ui-kit.ts）
export const ICON = {
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16V16h-9l-4.5 3.5V16H4z"/></svg>',
  desc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9"/></svg>',
  ref: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H5v14h14v-5"/><path d="M13 4h7v7M20 4l-9 9"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
};

/* ---------- 描き直しのきっかけと、画面から直接読む状態 ---------- */
export const V = $state({ board: 0, drawer: 0, filters: 0, people: 0, head: 0, menu: 0 });
export const ST = $state({
  status: "読み込み中…", statusErr: false, msg: "",
  menu: null as string | null, menuPos: { left: 0, top: 0 }, // 列の操作・出力の窓（#pop）
  fOpen: null as "who" | "label" | null, fPos: { left: 0, top: 0 }, // しぼる一覧（#f-pop）
  // ドラッグ中の印
  dragId: null as string | null, dragKind: null as "card" | "col" | null, mark: null as { col: string; before: string | null } | null, colMark: null as { before: string | null } | null, dropCol: null as string | null,
});

/* ---------- 状態 ---------- */
export const S = { cols: new Map<string, Col>(), cards: new Map<string, Card>(), meta: new Map<string, any>(), members: new Map<string, Member>(), comments: new Map<string, Comment>() };
const map = (c: Coll) => S[c] as Map<string, any>;
const loaded = { cols: false, cards: false };
let db: Db | null = null, userNs: UserNs | null = null, roomNs: RoomNs | null = null, queue: Promise<unknown> = Promise.resolve(), pendingWrites = 0;
export let me: Me | null = null, canWrite = false;
const undoStack: Change[][] = [], redoStack: Change[][] = [];
export let openCard: string | null = null, composer: { col: string; text: string; focus: boolean } | null = null, delArm: string | null = null, editLabels = false, renaming: string | null = null;
let needRender = false;
export let cardDel = false, cmDelArm: string | null = null;
export const filter = { q: "", who: "", label: "" };
const VALID: Record<Coll, (v: any) => boolean> = {
  cols: (v) => v && typeof v.name === "string" && num(v.order),
  cards: (v) => v && typeof v.title === "string" && typeof v.col === "string" && num(v.order),
  meta: (v) => v && typeof v === "object",
  members: (v) => v && typeof v.by === "string",
  comments: (v) => v && typeof v.author === "string" && typeof v.text === "string" && typeof v.at === "string",
};
export const setComposerText = (t: string) => { if (composer) composer.text = t; };

/* ---------- 人（名前・顔） ---------- */
const PROF = new Map<string, Prof>();
export const NOFACE = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#c9c9c4"/><circle cx="16" cy="13" r="5.5" fill="#fff"/><path d="M6 27c2-5 6-7 10-7s8 2 10 7" fill="#fff"/></svg>');
export const nameOf = (id: string) => (PROF.get(id) && PROF.get(id)!.name) || (me && id === me.id ? me.name || "あなた" : "だれか");
export const faceOf = (id: string | undefined | null) => (id && PROF.get(id) && PROF.get(id)!.avatarUrl) || NOFACE;
export const colorOf = (id: string) => (PROF.get(id) && PROF.get(id)!.color) || "#8a8a83";
let profBusy = false;
async function resolveProfiles() {
  if (!userNs || typeof userNs.profiles !== "function" || profBusy) return;
  const ids = new Set<string>([...S.members.keys()]);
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
let statusTimer: ReturnType<typeof setTimeout> | undefined;
export function setStatus(kind: string, text?: string) {
  ST.statusErr = kind === "err";
  ST.status = text || ({ saving: "保存中…", saved: "保存しました", ro: "見るだけの表示です", idle: "" } as Record<string, string>)[kind] || "";
  // 「保存しました」は2秒で消す（保存中・保存できなかったときは出したまま）
  clearTimeout(statusTimer); if (kind === "saved" && !text) statusTimer = setTimeout(() => { if (ST.status === "保存しました") ST.status = ""; }, 2000);
}
function writeOne(c: Change) {
  const ref = db!.doc(`${c.coll}/${c.id}`);
  const run = () => (c.data ? ref.set(c.data) : ref.delete());
  const attempt = (n: number): Promise<unknown> => run().catch((e) => (e && (e.code === "unavailable" || e.code === "resource_exhausted") && n < 3 ? new Promise((r) => setTimeout(r, (400 + Math.random() * 600) * 2 ** n)).then(() => attempt(n + 1)) : Promise.reject(e)));
  return attempt(0);
}
const PEND = new Map<string, { data: any; tok: object }>();
function overlayPending(coll: Coll, m: Map<string, any>) { for (const [k, p] of PEND) { const i = k.indexOf("/"); if (k.slice(0, i) !== coll) continue; const id = k.slice(i + 1); if (p.data) m.set(id, p.data); else m.delete(id); } }
window.addEventListener("beforeunload", (ev) => { if (pendingWrites > 0) { ev.preventDefault(); ev.returnValue = ""; } });
export function apply(changes: Change[], pushUndo = true) {
  if (!canWrite || !db || !changes.length) return;
  if (pushUndo) {
    undoStack.push(changes.map((c) => ({ coll: c.coll, id: c.id, data: map(c.coll).has(c.id) ? clone(map(c.coll).get(c.id)) : null })));
    if (undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
  }
  for (const c of changes) (c.data ? map(c.coll).set(c.id, c.data) : map(c.coll).delete(c.id));
  if (openCard && !S.cards.has(openCard)) closeDrawer();
  render(); renderDrawer();
  pendingWrites += changes.length; setStatus("saving");
  for (const c of changes) {
    const k = c.coll + "/" + c.id, tok = {}; PEND.set(k, { data: c.data, tok });
    const done = () => { const q = PEND.get(k); if (q && q.tok === tok) PEND.delete(k); };
    queue = queue.then(() => writeOne(c)).then(() => { done(); if (--pendingWrites === 0) setStatus("saved"); else if (pendingWrites > 5) setStatus("saving", `保存中…（残り ${pendingWrites}）`); }, (e) => { done(); pendingWrites--; writeFailed(e); });
  }
}
function writeFailed(e: any) {
  const code = e && e.code;
  if (code === "invalid_argument" || code === "not_granted" || code === "revoked") { canWrite = false; setStatus("err", "保存できません（見るだけの表示です）"); render(); renderDrawer(true); }
  else if (code === "quota_exceeded") setStatus("err", "保存先がいっぱいで保存できません");
  else if (code === "resource_exhausted") setStatus("err", "保存が混み合っています。少し待ってからもう一度操作してください");
  else setStatus("err", "保存できませんでした。もう一度操作してください");
}
const snapOf = (cs: Change[]) => cs.map((c) => ({ coll: c.coll, id: c.id, data: map(c.coll).has(c.id) ? clone(map(c.coll).get(c.id)) : null }));
export function undo() { const last = undoStack.pop(); if (!last) return; redoStack.push(snapOf(last)); apply(last, false); }
export function redo() { const nxt = redoStack.pop(); if (!nxt) return; undoStack.push(snapOf(nxt)); apply(nxt, false); }
const putCol = (id: string, d: Col | null): Change => ({ coll: "cols", id, data: d });
const putCard = (id: string, d: Card | null): Change => ({ coll: "cards", id, data: d });

/* ---------- 並び ---------- */
export const colsSorted = (): ColV[] => [...S.cols].map(([id, c]) => ({ id, ...c })).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
export const cardsIn = (cid: string): CardV[] => [...S.cards].filter(([, c]) => c.col === cid).map(([id, c]) => ({ id, ...c })).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
export const labelsList = (): Label[] => { const m = S.meta.get("labels"); return m && Array.isArray(m.list) ? m.list.filter((l: any) => l && typeof l.k === "string" && typeof l.name === "string") : []; };
const strip = <T extends { id: string }>(o: T) => { const d: any = { ...o }; delete d.id; return d as Omit<T, "id">; };
// list（並んだもの）の at 番目に入れるときの order。間が詰まりすぎたら null（振り直しが要る）
function orderAt(list: { order: number }[], at: number): number | null {
  const prev = list[at - 1], next = list[at];
  if (prev && next) { const v = (prev.order + next.order) / 2; return v > prev.order && v < next.order && next.order - prev.order > 1e-6 ? v : null; }
  return prev ? prev.order + 1 : next ? next.order - 1 : 1;
}
// 列のカードを入れ替えて、order を 1, 2, 3 … に振り直す変更
function renumber(list: (ColV | CardV)[], coll: "cols" | "cards") { return list.map((x, i) => (coll === "cols" ? putCol(x.id, { ...(strip(x) as Col), order: i + 1 }) : putCard(x.id, { ...(strip(x) as Card), order: i + 1 }))); }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const addDays = (iso: string, n: number) => { const [y, m, d] = iso.split("-").map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
export function dueInfo(c: Card, col: Col | undefined) {
  if (!c.due || !/^\d{4}-\d{2}-\d{2}$/.test(c.due)) return null;
  const [y, m, d] = c.due.split("-").map(Number), now = today();
  const text = (y === new Date().getFullYear() ? "" : y + "/") + m + "/" + d;
  if (col && col.done) return { text, cls: "done", tip: "完了の列" };
  if (c.due < now) return { text, cls: "over", tip: "期限を過ぎています" };
  if (c.due <= addDays(now, 2)) return { text, cls: "soon", tip: c.due === now ? "今日が期限" : "期限が近い" };
  return { text, cls: "", tip: "期限" };
}
export const commentsOf = (cid: string) => [...S.comments].filter(([, c]) => c.anchor && c.anchor.kind === "card" && c.anchor.id === cid).sort((a, b) => (a[1].at < b[1].at ? -1 : 1));
export function visible(c: CardV) {
  if (filter.who === "__me" ? !(me && c.assignee === me.id) : filter.who === "__none" ? !!c.assignee : filter.who && c.assignee !== filter.who) return false;
  if (filter.label && !(c.labels || []).includes(filter.label)) return false;
  if (filter.q) {
    const q = filter.q.toLowerCase(), lb = labelsList().filter((l) => (c.labels || []).includes(l.k)).map((l) => l.name).join(" ");
    if (![c.title, c.desc, lb, c.assignee ? nameOf(c.assignee) : ""].join(" ").toLowerCase().includes(q)) return false;
  }
  return true;
}
export const filtering = () => !!(filter.q || filter.who || filter.label);

/* ---------- 描き直し（前の render() など） ---------- */
export function render() {
  if (drag) { needRender = true; return; } // ドラッグ中（押してから離すまで）は、終わってから描き直す
  needRender = false;
  V.board++;
  emptyCheck();
}
export function renderDrawer(force = false) {
  if (!openCard) return;
  if (!S.cards.has(openCard)) { closeDrawer(); return; }
  const ae = (ROOT as Document).activeElement, drawer = ROOT.getElementById("drawer");
  if (!force && ae && drawer && drawer.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  V.drawer++;
}
export const renderFilters = () => { const ls = labelsList(); if (filter.label && !ls.some((l) => l.k === filter.label)) filter.label = ""; V.filters++; };
export const renderPeople = () => { V.people++; };
export const renderHead = () => { V.head++; };
const renderMenu = () => { V.menu++; };

/* ---------- 画面に渡す形 ---------- */
export interface CardView {
  id: string; title: string; open: boolean; inDone: boolean; dim: boolean;
  chips: { name: string; bg: string; ink: string }[];
  due: { text: string; cls: string; tip: string } | null; desc: boolean; url: boolean; refs: number; comments: number;
  watch: { names: string; faces: { src: string; color: string }[] } | null; who: { name: string; src: string; color: string } | null;
}
export interface ColView {
  id: string; name: string; dot: string; bg: string; done: boolean; over: boolean; nText: string; renaming: boolean;
  cards: CardView[]; composer: { text: string } | null;
}
function cardView(c: CardV, col: Col): CardView {
  const lb = new Map(labelsList().map((l) => [l.k, l]));
  const chips = (c.labels || []).map((k) => lb.get(k)).filter((l): l is Label => !!l).map((l) => { const [bg, ink] = LC[l.color] || LC.gray; return { name: l.name, bg, ink }; });
  const watchIds = peersNow().filter((p) => !p.isMe && p.presence && p.presence.k === c.id && sameView(p)).map((p) => p.by).filter((x): x is string => !!x);
  const uniq = [...new Set(watchIds)];
  const refs = LINKS ? LINKS.clean(c.refs).length : 0;
  return {
    id: c.id, title: c.title || "（題名なし）", open: openCard === c.id, inDone: !!(col && col.done), dim: !visible(c), chips, due: dueInfo(c, col), desc: !!c.desc, url: !!c.url, refs, comments: commentsOf(c.id).length,
    watch: uniq.length ? { names: uniq.map(nameOf).join("、"), faces: uniq.slice(0, 3).map((u) => ({ src: faceOf(u), color: colorOf(u) })) } : null,
    who: c.assignee ? { name: nameOf(c.assignee), src: faceOf(c.assignee), color: colorOf(c.assignee) } : null,
  };
}
export function boardView() {
  const cols: ColView[] = colsSorted().map((col) => {
    const list = cardsIn(col.id), th = COLORS[col.color!] || COLORS.gray, shown = list.filter(visible).length;
    const over = num(col.wip) && col.wip > 0 && list.length > col.wip;
    return {
      id: col.id, name: col.name, dot: th.dot, bg: th.bg, done: !!col.done, over, renaming: renaming === col.id,
      nText: `${filtering() ? shown + "/" : ""}${list.length}${num(col.wip) && col.wip > 0 ? " / " + col.wip : ""}`,
      cards: list.map((c) => cardView(c, col)), composer: composer && composer.col === col.id ? { text: composer.text } : null,
    };
  });
  const all = S.cards.size, vis = [...S.cards].filter(([id, c]) => visible({ id, ...c })).length;
  return { cols, canWrite, filtering: filtering(), cnt: `${vis} / ${all} 枚`, clearLabel: `しぼり込みを解除（${vis} / ${all} 枚を表示中）`, undoOff: !undoStack.length || !canWrite, redoOff: !redoStack.length || !canWrite };
}
// 探す・しぼる：担当とラベルは、ボタンを押すと出る一覧から選ぶ（顔・色・枚数つき）
const countOf = (fn: (c: Card) => boolean) => [...S.cards.values()].filter(fn).length;
type PopItem = { h: string } | { v: string; t: string; n: number; img?: string; dot?: string; av?: string };
function whoItems(): PopItem[] {
  const ids = [...new Set([...S.members.keys(), ...[...S.cards.values()].map((c) => c.assignee).filter((x): x is string => !!x)])].filter((id) => !(me && id === me.id));
  return [
    { v: "", t: "全員", av: IC("users"), n: S.cards.size },
    ...(me && me.id ? [{ v: "__me", t: "自分（" + nameOf(me.id) + "）", img: faceOf(me.id), n: countOf((c) => c.assignee === me!.id) }] : []),
    { v: "__none", t: "担当なし", av: IC("user"), n: countOf((c) => !c.assignee) },
    ...(ids.length ? [{ h: "メンバー" }] : []),
    ...ids.map((id) => ({ v: id, t: nameOf(id), img: faceOf(id), n: countOf((c) => c.assignee === id) })),
  ];
}
function labelItems(): PopItem[] {
  return [{ v: "", t: "すべて", av: IC("tag"), n: S.cards.size }, ...labelsList().map((l) => ({ v: l.k, t: l.name, dot: (LC[l.color] || LC.gray)[0], n: countOf((c) => (c.labels || []).includes(l.k)) }))];
}
export function filterView() {
  const ls = labelsList(), w = filter.who, lb = ls.find((l) => l.k === filter.label);
  return {
    who: w === "__me" ? { img: faceOf(me && me.id), text: "自分" } : w === "__none" ? { img: "", text: "担当なし" } : w ? { img: faceOf(w), text: nameOf(w) } : { img: "", text: "全員" },
    whoOn: !!w,
    label: lb ? { dot: (LC[lb.color] || LC.gray)[0], text: lb.name } : { dot: "", text: "すべて" },
    labelOn: !!filter.label,
    pop: ST.fOpen ? { aria: ST.fOpen === "who" ? "担当でしぼる" : "ラベルでしぼる", items: ST.fOpen === "who" ? whoItems() : labelItems(), cur: ST.fOpen === "who" ? filter.who : filter.label } : null,
  };
}
export function openPop(which: "who" | "label", btn: HTMLElement) {
  if (ST.fOpen === which) return closePop();
  ST.fOpen = which; V.filters++;
  const r = btn.getBoundingClientRect(); ST.fPos = { left: Math.max(8, Math.min(r.left, window.innerWidth - 260)), top: r.bottom + 6 };
  tick().then(() => { const fpop = ROOT.getElementById("f-pop"); if (!fpop) return; const sel = fpop.querySelector<HTMLElement>('[aria-selected="true"]') || fpop.querySelector<HTMLElement>("button"); if (sel) sel.focus(); });
}
export function closePop(focusBack?: boolean) { if (!ST.fOpen) return; const b = ROOT.getElementById(ST.fOpen === "who" ? "f-who" : "f-label"); ST.fOpen = null; V.filters++; if (focusBack && b) b.focus(); }
export function pickFilter(v: string) { if (ST.fOpen === "who") filter.who = v; else filter.label = v; closePop(true); renderFilters(); render(); }
export function clearFilters() { filter.q = ""; filter.who = ""; filter.label = ""; const q = ROOT.getElementById("q") as HTMLInputElement | null; if (q) q.value = ""; renderFilters(); render(); }
export function setQuery(v: string) { filter.q = v.trim(); render(); }

/* ---------- 足す ---------- */
export function openComposer(cid: string) {
  if (!canWrite) return; composer = { col: cid, text: "", focus: true }; render();
  tick().then(() => { const n = ROOT.querySelector(`[data-col="${CSS.escape(cid)}"] .cards`); if (n) n.scrollTop = n.scrollHeight; });
}
export const takeComposerFocus = () => { if (composer && composer.focus) { composer.focus = false; return true; } return false; };
export function closeComposer() { composer = null; render(); }
export function addFromComposer() {
  if (!composer) return;
  const t = composer.text.trim(); if (!t) { composer = null; render(); return; }
  const list = cardsIn(composer.col), id = uid("k");
  const d: Card = { title: t.slice(0, 500), col: composer.col, order: list.length ? list[list.length - 1].order + 1 : 1, by: me && me.id ? me.id : undefined, at: new Date().toISOString() };
  if (!d.by) delete d.by;
  if (filter.label) d.labels = [filter.label]; // しぼっているラベル・担当は、足したカードにも付ける（すぐ見えなくならないように）
  if (filter.who && filter.who !== "__none") d.assignee = filter.who === "__me" ? (me && me.id) || undefined : filter.who;
  if (!d.assignee) delete d.assignee;
  composer = { col: composer.col, text: "", focus: true };
  apply([putCard(id, d)]);
}
export function addCol(name?: string) {
  if (!canWrite) return;
  const cols = colsSorted(), used = new Set(cols.map((c) => c.color)), color = Object.keys(COLORS).find((k) => !used.has(k)) || "gray";
  const id = uid("c"); renaming = id;
  apply([putCol(id, { name: name || "新しい列", color, order: cols.length ? cols[cols.length - 1].order + 1 : 1 })]);
  setTimeout(() => { const board = ROOT.getElementById("board"); if (board) board.scrollLeft = board.scrollWidth; }, 0);
}
export function makeDefaults() { const d = KK.defaults(uid); apply(Object.entries(d.cols).map(([id, c]) => putCol(id, c as Col)).concat(labelsList().length ? [] : [{ coll: "meta", id: "labels", data: d.meta.labels }])); }

/* ---------- 列の名前を直す ---------- */
export function startRename(cid: string) { renaming = cid; render(); }
export function cancelRename() { renaming = null; render(); }
// 名前の欄から出たとき（Enter でも）。消えた欄（描き直しやEsc）から来たときは何もしない
export function commitRename(cid: string, value: string) {
  if (renaming !== cid) return;
  renaming = null; const v = value.trim(); const c = S.cols.get(cid);
  if (c && v && v !== c.name) apply([putCol(cid, { ...c, name: v.slice(0, 60) })]); else render();
}

/* ---------- 列の操作（⋯）・出力 ---------- */
export function openMenu(anchor: HTMLElement, kind: string) {
  ST.menu = kind; renderMenu();
  tick().then(() => {
    const pop = ROOT.getElementById("pop"); if (!pop) return;
    const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    ST.menuPos = { left: Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)), top: r.bottom + 4 + h > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4 };
  });
}
export function closeMenu() { ST.menu = null; delArm = null; renderMenu(); }
export function toggleColMenu(cid: string, anchor: HTMLElement) { if (ST.menu === "col:" + cid) return closeMenu(); delArm = null; openMenu(anchor, "col:" + cid); }
export function toggleExport(anchor: HTMLElement) { if (ST.menu === "export") return closeMenu(); openMenu(anchor, "export"); }
export function colMenuView() {
  const cid = ST.menu && ST.menu.startsWith("col:") ? ST.menu.slice(4) : null, c = cid ? S.cols.get(cid) : undefined; if (!cid || !c) return null;
  const n = cardsIn(cid).length, list = colsSorted(), i = list.findIndex((x) => x.id === cid), last = list.length - 1;
  return {
    cid, done: !!c.done, color: c.color || "gray", wip: num(c.wip) && c.wip > 0 ? String(c.wip) : "",
    swatches: Object.entries(COLORS).map(([k, t]) => ({ k, name: t.name, dot: t.dot })),
    leftOff: i <= 0, rightOff: i >= last, armed: delArm === cid, delText: delArm === cid ? `もう一度押すと消します${n ? `（中のカード ${n} 枚も）` : ""}` : "この列を消す",
  };
}
export function colMenuAction(a: string, v?: string) {
  const cid = ST.menu && ST.menu.startsWith("col:") ? ST.menu.slice(4) : null, c = cid ? S.cols.get(cid) : undefined; if (!cid || !c) return;
  if (a === "rename") { closeMenu(); renaming = cid; render(); return; }
  if (a === "color") { apply([putCol(cid, { ...c, color: v })]); renderMenu(); return; }
  if (a === "done") { const d = { ...c }; if (d.done) delete d.done; else d.done = true; apply([putCol(cid, d)]); renderMenu(); return; }
  if (a === "left" || a === "right") { const cols = colsSorted(), i = cols.findIndex((x) => x.id === cid), j = a === "left" ? i - 1 : i + 1; if (j < 0 || j >= cols.length) return; [cols[i], cols[j]] = [cols[j], cols[i]]; apply(renumber(cols, "cols")); renderMenu(); return; }
  if (a === "del") { if (delArm !== cid) { delArm = cid; renderMenu(); return; } closeMenu(); apply([putCol(cid, null), ...cardsIn(cid).map((k) => putCard(k.id, null))]); }
}
export function setWip(raw: string) {
  const cid = ST.menu && ST.menu.startsWith("col:") ? ST.menu.slice(4) : null, c = cid ? S.cols.get(cid) : undefined; if (!cid || !c) return;
  const v = Math.max(0, Math.min(99, Math.round(+raw || 0))), d = { ...c }; if (v) d.wip = v; else delete d.wip; apply([putCol(cid, d)]);
}
export function exportAs(kind: "csv" | "json") {
  const name = (pageTitle() || "kanban").replace(/[\\/:*?"<>|]/g, "_");
  const blob = kind === "csv" ? new Blob([KK.toCSV(S.cols, S.cards, labelsList(), nameOf)], { type: "text/csv" }) : new Blob([JSON.stringify({ type: "kanban", cols: Object.fromEntries(S.cols), cards: Object.fromEntries(S.cards), meta: Object.fromEntries(S.meta), members: Object.fromEntries(S.members), comments: Object.fromEntries(S.comments) }, null, 2)], { type: "application/json" });
  const fn = `${name}.${kind}`;
  if (window.__kanbanSave) return window.__kanbanSave(fn, blob);
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fn; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* ---------- ドラッグ（カード：列の中・列から列へ／列：左右に） ---------- */
type Drag = { kind: "card" | "col"; id: string; el: HTMLElement; sx: number; sy: number; started: boolean; dx?: number; dy?: number; target?: { col?: string; before: string | null } | null };
let drag: Drag | null = null;
export function dragStart(ev: PointerEvent) {
  if (ev.button !== 0) return;
  const t = ev.target as Element, card = t.closest<HTMLElement>(".card"), head = !card && t.closest<HTMLElement>(".col-head");
  if (card) drag = { kind: "card", id: card.dataset.card!, el: card, sx: ev.clientX, sy: ev.clientY, started: false };
  else if (head && canWrite && !t.closest("button, input")) drag = { kind: "col", id: head.dataset.colhead!, el: head.closest<HTMLElement>(".col")!, sx: ev.clientX, sy: ev.clientY, started: false };
  else return;
  window.addEventListener("pointermove", onDragMove); window.addEventListener("pointerup", onDragEnd); window.addEventListener("pointercancel", onDragCancel);
}
function startDrag(d: Drag) {
  d.started = true;
  const ghost = ROOT.getElementById("ghost")!;
  const r = d.el.getBoundingClientRect();
  d.dx = d.sx - r.left; d.dy = d.sy - r.top;
  ghost.innerHTML = ""; const cl = d.el.cloneNode(true) as HTMLElement; cl.classList.remove("open"); ghost.appendChild(cl);
  ghost.style.width = r.width + "px"; ghost.hidden = false;
  ST.dragId = d.id; ST.dragKind = d.kind; // カードは dragging、列は col-ghost の印（画面が付ける）
  if (ST.menu) closeMenu();
}
function onDragMove(ev: PointerEvent) {
  const d = drag; if (!d) return;
  if (!d.started) { if (!canWrite || Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 5) return; startDrag(d); }
  ev.preventDefault();
  const ghost = ROOT.getElementById("ghost")!, board = ROOT.getElementById("board")!;
  ghost.style.left = ev.clientX - d.dx! + "px"; ghost.style.top = ev.clientY - d.dy! + "px";
  const br = board.getBoundingClientRect();
  // 端に近いと、盤を横に動かす
  if (ev.clientX > br.right - 50) board.scrollLeft += 14; else if (ev.clientX < br.left + 50) board.scrollLeft -= 14;
  const cols = [...board.querySelectorAll<HTMLElement>(".col")];
  if (d.kind === "card") {
    const col = cols.find((c) => { const r = c.getBoundingClientRect(); return ev.clientX >= r.left - 7 && ev.clientX <= r.right + 7; });
    d.target = null; ST.mark = null; ST.dropCol = null; if (!col) return;
    ST.dropCol = col.dataset.col!;
    const box = col.querySelector<HTMLElement>(".cards")!, cr = box.getBoundingClientRect();
    if (ev.clientY > cr.bottom - 30) box.scrollTop += 12; else if (ev.clientY < cr.top + 30) box.scrollTop -= 12;
    const items = [...box.querySelectorAll<HTMLElement>(".card:not(.dim)")].filter((n) => n.dataset.card !== d.id);
    let at = items.findIndex((n) => { const r = n.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; }); if (at < 0) at = items.length;
    d.target = { col: col.dataset.col!, before: items[at] ? items[at].dataset.card! : null };
    ST.mark = { col: d.target.col!, before: d.target.before };
  } else {
    const others = cols.filter((c) => c !== d.el);
    let at = others.findIndex((c) => { const r = c.getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; }); if (at < 0) at = others.length;
    d.target = { before: others[at] ? others[at].dataset.col! : null };
    ST.colMark = { before: d.target.before };
  }
}
function endMarks() { ST.mark = null; ST.colMark = null; ST.dropCol = null; ST.dragId = null; ST.dragKind = null; const ghost = ROOT.getElementById("ghost"); if (ghost) { ghost.hidden = true; ghost.innerHTML = ""; } }
function onDragEnd() {
  const d = drag; detach(); drag = null;
  if (!d) return;
  if (!d.started) { if (d.kind === "card") openDrawer(d.id); render(); return; }
  endMarks();
  if (!d.target) { render(); return; }
  if (d.kind === "card") moveCard(d.id, d.target.col!, d.target.before);
  else moveCol(d.id, d.target.before);
  if (needRender) render();
}
function onDragCancel() { detach(); drag = null; endMarks(); render(); }
function detach() { window.removeEventListener("pointermove", onDragMove); window.removeEventListener("pointerup", onDragEnd); window.removeEventListener("pointercancel", onDragCancel); }
// カードを列 col の、カード before の前（null なら最後）へ
function moveCard(id: string, col: string, before: string | null) {
  const c = S.cards.get(id); if (!c || !S.cols.has(col)) { render(); return; }
  const list = cardsIn(col).filter((x) => x.id !== id);
  let at = before ? list.findIndex((x) => x.id === before) : list.length; if (at < 0) at = list.length;
  const o = orderAt(list, at);
  if (o !== null) { if (c.col === col && c.order === o) { render(); return; } apply([putCard(id, { ...c, col, order: o })]); return; }
  list.splice(at, 0, { id, ...c, col }); apply(renumber(list, "cards"));
}
function moveCol(id: string, before: string | null) {
  const list = colsSorted().filter((x) => x.id !== id), c = S.cols.get(id); if (!c) return;
  let at = before ? list.findIndex((x) => x.id === before) : list.length; if (at < 0) at = list.length;
  const o = orderAt(list, at);
  if (o !== null) { if (c.order === o) { render(); return; } apply([putCol(id, { ...c, order: o })]); return; }
  list.splice(at, 0, { id, ...c }); apply(renumber(list, "cols"));
}

/* ---------- 右の欄（カードの中身） ---------- */
export function openDrawer(id: string) { if (!S.cards.has(id)) return; openCard = id; editLabels = false; delArm = null; cmDelArm = null; renderDrawer(true); render(); sendPres(); }
export function closeDrawer() { openCard = null; V.drawer++; render(); sendPres(); }
const when = (iso: string) => { try { return new Date(iso).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (_) { return ""; } };
export function drawerView() {
  if (!openCard) return null;
  const c = S.cards.get(openCard); if (!c) return null;
  const ro = !canWrite, col = S.cols.get(c.col), ls = labelsList();
  const people = [...new Set([...S.members.keys(), ...(c.assignee ? [c.assignee] : [])])];
  const watch = [...new Set(peersNow().filter((p) => !p.isMe && p.presence && p.presence.k === openCard && sameView(p)).map((p) => p.by).filter((x): x is string => !!x))];
  const di = dueInfo(c, col);
  return {
    id: openCard, ro, title: c.title, sub: `${col ? col.name : "（列なし）"}${c.by ? `・作った人 ${nameOf(c.by)}` : ""}${c.at ? `・${when(c.at)}` : ""}`,
    watch: watch.length ? { faces: watch.map((u) => faceOf(u)), names: watch.map(nameOf).join("、") } : null,
    cols: colsSorted().map((x) => ({ id: x.id, name: x.name })), col: c.col,
    assignee: c.assignee || "", people: people.map((u) => ({ id: u, name: nameOf(u) + (me && u === me.id ? "（自分）" : ""), src: faceOf(u) })),
    due: c.due || "", dueTip: di && di.cls && di.cls !== "done" ? { text: di.tip, color: di.cls === "over" ? "#a31d3a" : "#8a4708" } : null,
    editLabels, labels: ls.map((l) => { const [bg, ink] = LC[l.color] || LC.gray; return { k: l.k, name: l.name, bg, ink, on: (c.labels || []).includes(l.k) }; }),
    desc: c.desc || "", url: c.url || "", refs: c.refs, links: !!LINKS,
    comments: commentsOf(openCard).map(([cid, m]) => ({ id: cid, face: faceOf(m.author), name: nameOf(m.author), when: when(m.at), text: m.text, mine: !!(me && m.author === me.id && canWrite), arm: cmDelArm === cid })),
    canComment: !!(canWrite && me && me.id), cardDel,
  };
}
export function editCard(fn: (c: Card) => Card) { if (!canWrite || !openCard) return; const c = S.cards.get(openCard); if (!c) return; const d = fn(clone(c)); if (JSON.stringify(d) !== JSON.stringify(c)) apply([putCard(openCard, d)]); renderDrawer(true); }
export function editLabelsList(fn: (list: Label[]) => Label[]) { if (!canWrite) return; const list = fn(clone(labelsList())); apply([{ coll: "meta", id: "labels", data: { list } }]); renderFilters(); renderDrawer(true); }
export function toggleEditLabels() { editLabels = !editLabels; renderDrawer(true); }
export function moveOpenCardTo(col: string) { const c = openCard ? S.cards.get(openCard) : undefined; if (!openCard || !c || col === c.col) return; const list = cardsIn(col); apply([putCard(openCard, { ...c, col, order: list.length ? list[list.length - 1].order + 1 : 1 })]); renderDrawer(true); }
export function sendComment(text: string) { const t = text.trim(); if (!t || !me || !me.id || !openCard) return false; const id = uid("m"); apply([{ coll: "comments", id, data: { author: me.id, text: t.slice(0, 5000), at: new Date().toISOString(), anchor: { kind: "card", id: openCard, x: 0, y: 0 } } }], false); renderDrawer(true); return true; }
export function armCommentDel(id: string | null) { cmDelArm = id; renderDrawer(true); }
export function deleteComment(id: string) { cmDelArm = null; apply([{ coll: "comments", id, data: null }], false); }
export function duplicateCard() {
  const c = openCard ? S.cards.get(openCard) : undefined; if (!openCard || !c) return;
  const list = cardsIn(c.col), i = list.findIndex((x) => x.id === openCard), id = uid("k"); const o = orderAt(list, i + 1);
  const d: Card = { ...clone(c), title: c.title + "（コピー）", order: o === null ? c.order + 0.5 : o, at: new Date().toISOString() }; if (me && me.id) d.by = me.id;
  apply([putCard(id, d)]); openDrawer(id);
}
export function deleteCard() {
  if (!cardDel) { cardDel = true; renderDrawer(true); setTimeout(() => { if (cardDel) { cardDel = false; renderDrawer(); } }, 4000); return; }
  cardDel = false; const id = openCard; closeDrawer(); if (id) apply([putCard(id, null)]);
}
export function openUrl() { const c = openCard ? S.cards.get(openCard) : undefined; if (c && /^https?:\/\//i.test(c.url || "")) { const w = window.open(c.url, "_blank", "noopener,noreferrer"); if (!w) setStatus("err", "リンクを開けませんでした（この表示では新しいタブを開けないようです）"); } }
export const openCardTitle = () => (openCard && S.cards.get(openCard)?.title) || "";
export const openCardRefs = () => (openCard ? S.cards.get(openCard)?.refs : undefined);

/* ---------- 今見ている人 ---------- */
function peersNow(): Peer[] { try { return roomNs ? roomNs.peers() : []; } catch (_) { return []; } }
const viewKey = () => window.__viewKey || "";
const sameView = (p: Peer) => (p.presence && (p.presence.v || "")) === viewKey();
export function sendPres() { if (roomNs) roomNs.presence({ k: openCard || null, ...(window.__viewKey ? { v: window.__viewKey } : {}) }).catch(() => {}); }
export function peopleView() {
  const seen = new Map<string, Peer>();
  for (const p of peersNow()) { if (p.kind && p.kind !== "viewer") continue; if (!p.isMe && !sameView(p)) continue; const id = p.by || "peer:" + p.peer; if (!seen.has(id) || p.isMe) seen.set(id, p); }
  if (me && me.id && !seen.has(me.id)) seen.set(me.id, { isMe: true, by: me.id });
  const arr = [...seen].sort((a, b) => (a[1].isMe ? -1 : b[1].isMe ? 1 : 0)), shown = arr.slice(0, 6);
  return {
    list: shown.map(([id, p]) => { const real = !id.startsWith("peer:"), nm = (real ? nameOf(id) : "だれか") + (p.isMe ? "（あなた）" : ""); return { id, name: nm, color: real ? colorOf(id) : "#c9c9c4", src: real ? faceOf(id) : NOFACE }; }),
    more: arr.length > 6 ? arr.length - 6 : 0, hidden: !arr.length,
  };
}
export function clickPerson(id: string) { if (me && id === me.id && window.erProfile) window.erProfile.open(); }

/* ---------- キーボード ---------- */
export function onKey(ev: KeyboardEvent) {
  if (window.__view && window.__view !== APP_VIEW) return; // 1つのページにいくつも図があるとき、表に出ていないものは反応しない
  const ae = (ROOT as Document).activeElement || (ROOT === document ? null : document.activeElement);
  if (ae && (/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) || (ae as HTMLElement).isContentEditable)) return;
  const mod = ev.metaKey || ev.ctrlKey;
  if (mod && (ev.key === "z" || ev.key === "Z")) { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
  if (mod && (ev.key === "y" || ev.key === "Y")) { ev.preventDefault(); redo(); return; }
  if (mod) return;
  if (ev.key === "Escape") { if (ST.menu) closeMenu(); else if (openCard) closeDrawer(); else if (composer) { composer = null; render(); } return; }
  if (ev.key === "/") { ev.preventDefault(); (ROOT.getElementById("q") as HTMLInputElement).focus(); return; }
  if ((ev.key === "n" || ev.key === "N") && canWrite) { const c = colsSorted()[0]; if (c) { ev.preventDefault(); openComposer(c.id); } return; }
}

/* ---------- 変更の履歴（src/kit/history.ts） ---------- */
const CONTENT: Coll[] = ["cols", "cards", "meta"];
const snapshotNow = () => Object.fromEntries(CONTENT.map((c) => [c, Object.fromEntries([...map(c)].map(([id, v]) => [id, clone(v)]))]));
let histStore: any = null;
async function getHist() {
  if (histStore) return histStore;
  let s = null; try { s = await KB_USE("history"); } catch (_) {}
  histStore = s || (window.ErHistory && db ? window.ErHistory.dbStore(db) : null);
  return histStore;
}
const histOpts = (store: any) => ({
  store, snapshot: snapshotNow, kind: "kanban", title: pageTitle(), me, nameOf, canWrite, save: window.__kanbanSave,
  restore: async (snap: any) => { const ch = (window.ErHistory!.changesTo(snapshotNow(), snap, CONTENT) as Change[]).filter((c) => !c.data || VALID[c.coll](c.data)); apply(ch); return ch.length; },
});
export async function openHistory() { const st = await getHist(); if (!st || !window.ErHistory) { setStatus("err", "履歴が使えません"); return; } window.ErHistory.open(histOpts(st)); }
let autoDone = false;
function autoHist() { if (autoDone) return; autoDone = true; setTimeout(async () => { const st = await getHist(); if (st && window.ErHistory) window.ErHistory.auto(histOpts(st)); }, 1500); }

/* ---------- 題名・空のとき ---------- */
export const pageTitle = () => { const p = S.meta.get("page"); return (p && p.title) || "カンバン"; };
export function setTitle(raw: string) {
  const v = raw.trim(); if (!v || v === pageTitle()) return false;
  const p = S.meta.get("page") || {}; apply([{ coll: "meta", id: "page", data: { ...p, title: v.slice(0, 200), sub: p.sub || "" } }]); renderHead(); if (window.__onFlowTitle) window.__onFlowTitle(v.slice(0, 200));
  return true;
}
export const headView = () => ({ title: pageTitle(), ro: !canWrite });
function showMsg(html: string) { ST.msg = html || ""; }
function emptyCheck() {
  if (loaded.cols && !S.cols.size) showMsg(canWrite ? `<b>まだ列がありません</b><br>ふつうの4列（やること・進行中・確認待ち・完了）とラベルを作るか、上の「＋ 列」で1つずつ足してください。<br><button class="btn primary" type="button" data-defaults="1">4列を作る</button>` : "まだ列がありません");
  else if (ST.msg.startsWith("<b>まだ列")) showMsg("");
}

/* ---------- 読み込み ---------- */
export async function start() {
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
  if (window.erProfile) window.erProfile.ensure(); // 名前をまだ登録していなければ聞く（アプリ）
}
let unsubs: (() => void)[] = [], joined = false;
let pendingFocus: string | null = LINKS && !window.__kanbanUse ? LINKS.takeGo() : null; // アプリ：/b/<id>#go-<カードの id> で開いたとき
// そのカードを開いて、見える所までスクロール（しぼっていて見えないときは、しぼりを外す）
function focusCard(id: string) {
  if (!S.cards.has(id)) return;
  const c = S.cards.get(id)!; if (!visible({ id, ...c })) { filter.q = ""; filter.who = ""; filter.label = ""; const q = ROOT.getElementById("q") as HTMLInputElement | null; if (q) q.value = ""; renderFilters(); }
  openDrawer(id);
  tick().then(() => { const n = ROOT.querySelector(`#board [data-card="${CSS.escape(id)}"]`); if (n) n.scrollIntoView({ block: "nearest", inline: "center" }); });
}
function subscribe() {
  unsubs.forEach((u) => { try { u(); } catch (_) {} }); unsubs = [];
  const timer = setTimeout(() => { if (window.__kanbanUse && window.__view !== APP_VIEW) return; if (!(loaded.cols && loaded.cards)) { showMsg("保存先にまだ届きません。通信の状態を確かめてください。"); setStatus("err", "読み込めていません"); } }, 12000);
  for (const coll of ["cols", "cards", "meta", "members", "comments"] as Coll[]) {
    unsubs.push(db!.collection(coll).onSnapshot((snap) => {
      const m = new Map<string, any>(); for (const d of snap.docs) { const v = d.data(); if (VALID[coll](v)) m.set(d.id, v); }
      overlayPending(coll, m); (S as Record<Coll, Map<string, any>>)[coll] = m;
      if (coll in loaded) loaded[coll as "cols" | "cards"] = true;
      if (loaded.cols && loaded.cards) { clearTimeout(timer); if (ST.status === "読み込み中…") setStatus(canWrite ? "idle" : "ro"); autoHist(); }
      if (coll === "meta") renderHead();
      if (coll === "members" && !joined && canWrite && me && me.id && !m.has(me.id)) { joined = true; apply([{ coll: "members", id: me.id, data: { by: me.id, at: new Date().toISOString() } }], false); } // 開いた人を担当の候補に
      if (openCard && !S.cards.has(openCard)) closeDrawer();
      if (pendingFocus && loaded.cards && S.cards.has(pendingFocus)) { const f = pendingFocus; pendingFocus = null; setTimeout(() => focusCard(f), 0); } // 別の図のリンクから来たとき
      renderFilters(); render(); renderDrawer(); resolveProfiles();
    }, (err) => { clearTimeout(timer); if (coll in loaded) loaded[coll as "cols" | "cards"] = true; showMsg("保存先から読み込めませんでした（" + esc(err && err.code) + "）。"); setStatus("err", "読み込めませんでした"); }));
  }
}
// 別のカンバンに切りかえるとき（設計ボードツール）：手元の状態を空にする
export const appApi = {
  busy: () => pendingWrites > 0,
  reset() {
    if (drag) { detach(); drag = null; endMarks(); }
    composer = null; renaming = null; closeMenu(); openCard = null; editLabels = false; cardDel = false;
    undoStack.length = 0; redoStack.length = 0; PEND.clear(); joined = false;
    S.cols = new Map(); S.cards = new Map(); S.meta = new Map(); S.members = new Map(); S.comments = new Map();
    loaded.cols = loaded.cards = false; pendingFocus = null; autoDone = false; filter.q = ""; filter.who = ""; filter.label = ""; const q = ROOT.getElementById("q") as HTMLInputElement | null; if (q) q.value = "";
    showMsg(""); setStatus(canWrite ? "idle" : "ro"); V.drawer++; renderHead(); renderFilters(); render(); sendPres();
  },
  focus(id: string) { if (loaded.cards && S.cards.has(id)) focusCard(id); else pendingFocus = id; },
};

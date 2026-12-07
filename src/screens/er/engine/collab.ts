// コメント（吹き出し・やりとり・一覧）と、今見ている人のカーソル
import { $, APP_VIEW, F, S, ST, T, esc, num, panel, stage, svg, uid } from "./core";
import { isGroup } from "./render";
import { fitTo, toWorld } from "./view";
import { setStatus } from "./save";
import { renderPanel, updateHint } from "./panel";

// ---------- コメント（吹き出し）と、今見ている人のカーソル ----------
// コメントは保存先の comments に1件ずつ入れる（thread が空なら最初の書き込み＝吹き出し。返信は thread に最初の書き込みの id）。
// 絵文字は reactions に「1人 × 1つの絵文字 × 1件」で入れる（同時に押してもぶつからない）。
// 名前とアイコンは保存しない。書いた人の id から、そのつど引く（アーティファクトなら claude.ai のアカウント）
export const EMOJI = ["👍", "❤️", "😂", "🎉", "👀", "🙏", "✅", "🤔"];
export const CM = { list: new Map(), reacts: new Map(), loaded: false };
export const PROF = new Map(), PROF_RETRY = new Map();
export let me = null, userNs = null, roomNs = null, canComment = false, cmMode = false, openTh = null, cmFilter = "open", cmQuery = "", cmSort = "old", emoOpen = null, delArm = null, pinDrag = null, pinJustDragged = 0;
export const NOFACE = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#c9c9c4"/><circle cx="16" cy="13" r="5.5" fill="#fff"/><path d="M6 27c2-5 6-7 10-7s8 2 10 7" fill="#fff"/></svg>');
export const nameOf = (id?) => (PROF.get(id) && PROF.get(id).name) || (me && id === me.id ? me.name || "あなた" : "だれか");
export const faceOf = (id?) => (PROF.get(id) && PROF.get(id).avatarUrl) || (me && id === me.id && me.avatarUrl) || NOFACE;
export const colorOf = (id?) => (PROF.get(id) && PROF.get(id).color) || (me && id === me.id && me.color) || "#6b6b6b";
export const mailOf = (id?) => (PROF.get(id) && PROF.get(id).email) || "";
export async function resolveProfiles(ids?) {
  if (!userNs || typeof userNs.profiles !== "function") return;
  const want = [...new Set<string>(ids.filter(Boolean))]; if (!want.length) return;
  let ps; try { ps = await userNs.profiles(want); } catch (_) { return; }
  let changed = false;
  for (const id of want) { const n = ps && ps[id], o = PROF.get(id); if (n && (!o || o.name !== n.name || o.avatarUrl !== n.avatarUrl || o.color !== n.color || o.email !== n.email)) { PROF.set(id, n); changed = true; } }
  if (changed) redrawCollab();
  // 名前がまだ分からない人（登録したばかりなど）は、少しあとにもう一度引く（1人5回まで）
  const blank = want.filter((id) => !(ps && ps[id] && ps[id].name) && (PROF_RETRY.get(id) || 0) < 5);
  if (blank.length) { blank.forEach((id) => PROF_RETRY.set(id, (PROF_RETRY.get(id) || 0) + 1)); setTimeout(() => resolveProfiles(blank), 4000); }
}
export const validCm = (v?) => v && typeof v.author === "string" && typeof v.text === "string" && v.text.length <= 5000 && typeof v.at === "string" && (v.thread ? typeof v.thread === "string" : !!(v.anchor && typeof v.anchor === "object" && num(v.anchor.x) && num(v.anchor.y)));
export const validRx = (v?) => v && typeof v.comment === "string" && Number.isInteger(v.e) && v.e >= 0 && v.e < EMOJI.length && typeof v.by === "string";
// 最初の書き込みだけ消したやりとり（返信が残っている）は「消されました」と出す。返信もなくなったら、やりとりごと出さない
export const hasReplies = (rid?) => { for (const c of CM.list.values()) if (c.thread === rid) return true; return false; };
export const rootsAll = () => [...CM.list].filter(([id, c]) => !c.thread && !(c.removed && !hasReplies(id))).sort((a, b) => (a[1].at < b[1].at ? 1 : -1));
export const repliesOf = (rid?) => [...CM.list].filter(([, c]) => c.thread === rid).sort((a, b) => (a[1].at < b[1].at ? -1 : 1));
export const reactsOf = (cid?) => { const m = EMOJI.map(() => []); for (const [, r] of CM.reacts) if (r.comment === cid) m[r.e].push(r.by); return m; };
export function edgeName(eid?) { const e = S.edges.get(eid); if (!e) return ""; const A = S.tables.get(e.a.t), B = S.tables.get(e.b.t); return `${A ? A.name : "?"} ― ${B ? B.name : "?"}`; }
// 線の上の位置を「線の長さの何割の所か」で持つ（線の形が変わっても、だいたい同じ所に付く）
export function segLens(pts?) { const L = []; for (let j = 0; j < pts.length - 1; j++) L.push(Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1])); return L; }
export function closestFrac(pts?, x?, y?) {
  const L = segLens(pts), total = L.reduce((a, b) => a + b, 0); if (!total) return 0.5;
  let best = Infinity, bestS = 0, acc = 0;
  for (let j = 0; j < L.length; j++) {
    const [ax, ay] = pts[j], [bx, by] = pts[j + 1], l = L[j];
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (l * l))) : 0;
    const d = Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)));
    if (d < best) { best = d; bestS = acc + t * l; }
    acc += l;
  }
  return bestS / total;
}
export function pointAtFrac(pts?, f?) {
  const L = segLens(pts), total = L.reduce((a, b) => a + b, 0); let s = Math.max(0, Math.min(1, f)) * total;
  for (let j = 0; j < L.length; j++) { if (s <= L[j] || j === L.length - 1) { const t = L[j] ? Math.min(1, s / L[j]) : 0; return [pts[j][0] + t * (pts[j + 1][0] - pts[j][0]), pts[j][1] + t * (pts[j + 1][1] - pts[j][1])]; } s -= L[j]; }
  return pts[0];
}
export function midOf(pts?) { let best = 0, bl = -1; for (let j = 0; j < pts.length - 1; j++) { const l = Math.abs(pts[j + 1][0] - pts[j][0]) + Math.abs(pts[j + 1][1] - pts[j][1]); if (l > bl) { bl = l; best = j; } } const a = pts[best], b = pts[best + 1]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
// 吹き出しの位置（図の座標）。表・枠に付けたものは、表・枠を動かすとついていく。対象が消えたら、付けたときの場所に残す
export function anchorPoint(a?) {
  if (a.kind === "table") { const t = T(a.id); if (t) return [t.x + (a.dx || 0), t.y + (a.dy || 0), true]; }
  else if (a.kind === "frame") { const f = F(a.id); if (f) return [f.x + (a.dx || 0), f.y + (a.dy || 0), true]; }
  else if (a.kind === "edge") { const pts = ST.lastRoutes.get(a.id); if (pts && pts.length > 1) { const m = num(a.f) ? pointAtFrac(pts, a.f) : midOf(pts); return [m[0], m[1], true]; } }
  else return [a.x, a.y, true];
  return [a.x, a.y, false];
}
export function targetText(a?) {
  const [, , ok] = anchorPoint(a);
  if (a.kind === "canvas") return "図の上";
  const now = a.kind === "table" ? (S.tables.get(a.id) || {}).name : a.kind === "frame" ? ((S.frames.get(a.id) || {}).label || "（名前なし）") : edgeName(a.id);
  const word = a.kind === "table" ? "表" : a.kind === "frame" ? (isGroup(S.frames.get(a.id)) ? "グループ" : "枠") : "線";
  return ok ? `${word} ${now}` : `${word} ${a.label || ""}（消えました）`;
}
export const toScreen = (wx?, wy?) => [wx * ST.view.k + ST.view.x, wy * ST.view.k + ST.view.y];
export function when(iso?) {
  const t = new Date(iso), d = (Date.now() - t.getTime()) / 1000;
  if (!isFinite(d)) return "";
  if (d < 60) return "今";
  if (d < 3600) return Math.floor(d / 60) + "分前";
  if (d < 86400) return Math.floor(d / 3600) + "時間前";
  return t.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
// ---- 吹き出し（ピン） ----
export function renderPins() {
  const box = $("pins"); if (!box) return;
  if (pinDrag) { pinDrag.dirty = true; return; } // ドラッグ中は描き直さない（離したあとに描く）
  const show = rootsAll().filter(([id, c]) => !c.resolved || (openTh && openTh.id === id));
  box.innerHTML = show.map(([id, c]) => {
    const n = repliesOf(id).length, [, , ok] = anchorPoint(c.anchor);
    return `<button type="button" class="cm-pin${c.resolved ? " resolved" : ""}${ok ? "" : " lost"}${openTh && openTh.id === id ? " on" : ""}" data-pin="${esc(id)}" aria-label="${esc(c.removed ? "消されたコメントへの返信" : nameOf(c.author) + " のコメント：" + c.text.slice(0, 40))}"><img alt="" draggable="false" src="${esc(faceOf(c.removed && n ? repliesOf(id)[0][1].author : c.author))}">${n ? `<span class="n">${n + (c.removed ? 0 : 1)}</span>` : ""}</button>`;
  }).join("") + (openTh && openTh.draft ? `<span class="cm-pin draft" data-pin="__draft" aria-hidden="true"><img alt="" draggable="false" src="${esc(me ? faceOf(me.id) : NOFACE)}"></span>` : "");
  placeCollab();
  resolveProfiles(show.map(([, c]) => c.author));
}
export function pinWorld(id?) { if (id === "__draft") return openTh && openTh.draft ? [openTh.draft.x, openTh.draft.y] : null; const c = CM.list.get(id); if (!c || !c.anchor) return null; const [x, y] = anchorPoint(c.anchor); return [x, y]; }
export function placeCollab() {
  const box = $("pins"); if (!box) return;
  box.querySelectorAll("[data-pin]").forEach((p) => { const w = pinWorld(p.dataset.pin); if (!w) return; const [sx, sy] = toScreen(w[0], w[1]); p.style.left = sx + "px"; p.style.top = sy + "px"; });
  placeThread(); placeCursors();
}
// ---- やりとり（スレッド） ----
export function closeThread() { openTh = null; emoOpen = null; delArm = null; renderPins(); renderThread(); markListCurrent(); }
export function openThread(id?) { openTh = { id }; emoOpen = null; delArm = null; renderPins(); renderThread(); markListCurrent(); }
export function goComment(id?) {
  const c = CM.list.get(id); if (!c) return;
  const rid = c.thread || id, r = CM.list.get(rid); if (!r) return;
  const [x, y] = anchorPoint(r.anchor);
  fitTo({ x: x - 260, y: y - 220, w: 620, h: 440 }, 30, 1);
  openTh = { id: rid, hl: id }; emoOpen = null; delArm = null; // hl：一覧で選んだ書き込み（やりとりの中で目立たせる）
  renderPins(); renderThread();
  requestAnimationFrame(() => { const m = $("thread").querySelector(`[data-mid="${CSS.escape(id)}"]`); if (m) m.scrollIntoView({ block: "nearest" }); });
  markListCurrent();
}
export const CM_MAC = /Mac|iPhone|iPad/.test(navigator.platform);
export const IC = (n?, c?) => (window.UIKit ? window.UIKit.icon(n, c) : ""); // アイコン（src/kit/ui-kit.ts）
export function msgHtml(id?, c?, isRoot?) {
  if (c.removed) return `<div class="cm-msg removed" data-mid="${esc(id)}"><span class="cm-av gone">${IC("trash")}</span><div class="cm-main"><div class="txt gone">このコメントは消されました</div></div></div>`;
  const rx = reactsOf(id), mine = me && c.author === me.id;
  const chips = rx.map((by, e) => (by.length ? `<button type="button" class="cm-rx" data-rx="${e}" data-cid="${esc(id)}" aria-pressed="${!!(me && by.includes(me.id))}" data-tip="${esc(EMOJI[e] + " " + by.map(nameOf).join("、"))}" aria-label="${esc(EMOJI[e] + "：" + by.map(nameOf).join("、"))}"><span class="rx-f" aria-hidden="true">${by.slice(0, 3).map((u) => `<img alt="" src="${esc(faceOf(u))}">`).join("")}</span>${EMOJI[e]} ${by.length}</button>` : "")).join("");
  const tools = (canComment ? `<button type="button" class="cm-ib" data-act="emo" data-cid="${esc(id)}" aria-label="絵文字を付ける" title="絵文字を付ける">${IC("smile")}</button>` : "")
    + (mine ? `<button type="button" class="cm-ib" data-act="edit" data-cid="${esc(id)}" aria-label="直す" title="直す">${IC("edit")}</button><button type="button" class="cm-ib danger" data-act="del" data-cid="${esc(id)}" aria-label="消す" title="消す">${IC("trash")}</button>` : "");
  return `<div class="cm-msg${openTh.hl === id ? " hl" : ""}${delArm === id ? " arming" : ""}" data-mid="${esc(id)}">
    <img class="cm-av" alt="" src="${esc(faceOf(c.author))}">
    <div class="cm-main">
      <div class="who"><b title="${esc(mailOf(c.author))}">${esc(nameOf(c.author))}</b><time datetime="${esc(c.at)}">${esc(when(c.at))}</time>${c.edited ? `<span class="ed">編集済み</span>` : ""}${tools ? `<span class="cm-tools-r">${tools}</span>` : ""}</div>
      ${openTh.edit === id ? `<div class="cm-edit"><textarea id="th-edit" aria-label="コメントを直す">${esc(c.text)}</textarea><div class="bar"><span class="sub">${CM_MAC ? "⌘" : "Ctrl"}＋Enter で保存</span><span class="btns"><button class="btn small" type="button" data-act="cancel-edit">やめる</button><button class="btn small primary" type="button" data-act="save-edit" data-cid="${esc(id)}">${IC("check")}保存</button></span></div></div>` : `<div class="txt">${esc(c.text)}</div>`}
      ${chips ? `<div class="acts">${chips}</div>` : ""}
      ${emoOpen === id ? `<div class="cm-emo" role="group" aria-label="絵文字">${EMOJI.map((em, e) => `<button type="button" data-rx="${e}" data-cid="${esc(id)}" aria-label="${em}">${em}</button>`).join("")}</div>` : ""}
      ${delArm === id ? `<div class="cm-confirm" role="alert"><span>${isRoot && hasReplies(id) ? "このコメントを消しますか？（返信は残ります）" : "このコメントを消しますか？"}</span><span class="btns"><button type="button" class="btn small" data-act="del-cancel">やめる</button><button type="button" class="btn small danger-fill" data-act="del-ok" data-cid="${esc(id)}">${IC("trash")}消す</button></span></div>` : ""}
    </div>
  </div>`;
}
export function renderThread() {
  const box = $("thread"); if (!box) return;
  if (!openTh) { box.hidden = true; box.innerHTML = ""; return; }
  const keep = document.activeElement && box.contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA" ? { id: document.activeElement.id, v: (document.activeElement as HTMLTextAreaElement).value, s: (document.activeElement as HTMLTextAreaElement).selectionStart } : null;
  const mod = CM_MAC ? "⌘" : "Ctrl";
  const composer = (ph?, act?, ok?) => `<div class="th-new"><img class="cm-av me" alt="" src="${esc(me && me.id ? faceOf(me.id) : NOFACE)}"><div class="th-in"><textarea id="th-text" placeholder="${ph}" aria-label="${ph}"${ok ? "" : " disabled"}></textarea><div class="bar"><span class="sub">${ok ? `${mod}＋Enter で送信` : "コメントを書く権限がありません（見るだけの権限か、サインインしていません）"}</span><button class="btn small primary" type="button" data-act="${act}"${ok ? "" : " disabled"}>${IC("send")}送信</button></div></div></div>`;
  if (openTh.draft) {
    box.innerHTML = `<div class="th-top"><span class="ttl">${IC("chat")}<span>${esc(targetText(openTh.draft))}</span></span><button type="button" class="cm-ib" data-act="close" aria-label="閉じる" title="閉じる（Esc）">${IC("close")}</button></div>
      <div class="th-hint">新しいコメント</div>${composer("コメントを書く", "post", canComment)}`;
  } else {
    const rid = openTh.id, r = CM.list.get(rid);
    if (!r) { openTh = null; box.hidden = true; return; }
    const reps = repliesOf(rid), armT = delArm === "thread:" + rid, owner = canComment && me && r.author === me.id;
    box.innerHTML = `<div class="th-top"><span class="ttl">${IC("chat")}<span>${esc(targetText(r.anchor))}</span></span>
        ${canComment ? `<button type="button" class="cm-pill${r.resolved ? "" : " ok"}" data-act="resolve" title="${r.resolved ? "未解決に戻す" : "解決済みにする"}">${r.resolved ? IC("reopen") + "未解決に戻す" : IC("resolve") + "解決"}</button>` : ""}
        ${owner ? `<button type="button" class="cm-ib danger" data-act="delthread" aria-label="やりとりを消す" title="やりとりを消す（返信もふくめて全部）">${IC("trash")}</button>` : ""}
        <button type="button" class="cm-ib" data-act="close" aria-label="閉じる" title="閉じる（Esc）">${IC("close")}</button></div>
      ${armT ? `<div class="cm-confirm top" role="alert"><span>${reps.length ? `返信 ${reps.length} 件もふくめて、` : ""}このやりとりを全部消しますか？</span><span class="btns"><button type="button" class="btn small" data-act="delthread-cancel">やめる</button><button type="button" class="btn small danger-fill" data-act="delthread-ok">${IC("trash")}全部消す</button></span></div>` : ""}
      ${r.resolved ? `<div class="th-res">${IC("resolve")}${esc(nameOf(r.resolvedBy || ""))} が解決済みにしました</div>` : ""}
      <div class="th-body">${msgHtml(rid, r, true)}${reps.map(([id, c]) => msgHtml(id, c, false)).join("")}</div>
      ${composer("返信する", "reply", canComment)}`;
    resolveProfiles([r.author, r.resolvedBy, ...reps.map(([, c]) => c.author), ...[...CM.reacts.values()].filter((x) => x.comment === rid || reps.some(([id]) => id === x.comment)).map((x) => x.by)]);
  }
  box.hidden = false;
  if (keep) { const t = document.getElementById(keep.id) as HTMLTextAreaElement; if (t) { t.value = keep.v; t.focus(); try { t.setSelectionRange(keep.s, keep.s); } catch (_) {} } }
  placeThread();
}
export function placeThread(at?) {
  const box = $("thread"); if (!box || box.hidden || !openTh) return;
  if (!at && pinDrag && pinDrag.moved && openTh.id === pinDrag.id) return; // ドラッグ中は pointermove が位置を決める
  const w = at ? null : pinWorld(openTh.draft ? "__draft" : openTh.id); if (!at && !w) return;
  const [sx, sy] = at || toScreen(w[0], w[1]), r = stage.getBoundingClientRect(), bw = box.offsetWidth || 320, bh = box.offsetHeight || 200;
  let x = sx + 44, y = sy - 40;
  if (x + bw > r.width - 8) x = Math.max(8, sx - bw - 12);
  y = Math.max(8, Math.min(y, r.height - bh - 8));
  box.style.left = x + "px"; box.style.top = y + "px";
}
export const CM_PEND = new Map(), CM_Q = new Map(); // "comments/id" → { data, tok }／書き込みの順番待ち
export function cmWrite(path?, data?) {
  const tok = {}; CM_PEND.set(path, { data, tok });
  const run = async () => {
    try { const ref = ST.db.doc(path); await (data ? ref.set(data) : ref.delete()); }
    catch (e) { setStatus("err", "コメントを保存できませんでした" + (e && (e.code === "not_granted" || e.code === "invalid_argument") ? "（書く権限がないようです）" : "")); }
    finally { const q = CM_PEND.get(path); if (q && q.tok === tok) CM_PEND.delete(path); }
  };
  const next = (CM_Q.get(path) || Promise.resolve()).then(run);
  CM_Q.set(path, next);
  return next;
}
export function overlayCm(coll?, m?) { for (const [k, q] of CM_PEND) { const i = k.indexOf("/"); if (k.slice(0, i) !== coll) continue; const id = k.slice(i + 1); if (q.data) m.set(id, q.data); else m.delete(id); } }
export function putCm(id?, data?) { if (data) CM.list.set(id, data); else CM.list.delete(id); redrawCollab(); return cmWrite("comments/" + id, data); }
export function putRx(id?, data?) { if (data) CM.reacts.set(id, data); else CM.reacts.delete(id); redrawCollab(); return cmWrite("reactions/" + id, data); }
// 吹き出しをドラッグで動かす：離した所の下にある表・線・枠に付け直す（何もない所なら図の上）
export const svgHitAt = (cx?, cy?) => document.elementsFromPoint(cx, cy).find((n) => n !== svg && svg.contains(n)) || null;
export function markDrop(hit?) {
  svg.querySelectorAll(".cm-drop").forEach((n) => n.classList.remove("cm-drop"));
  const g = hit && hit.closest ? hit.closest("[data-tid],[data-eid],[data-fid]") : null;
  if (g) g.classList.add("cm-drop");
}
export function endPinDrag(ev?, cancel?) {
  if (!pinDrag) return;
  const d = pinDrag; pinDrag = null;
  markDrop(null);
  if (d.moved && !cancel) {
    pinJustDragged = Date.now();
    const r = stage.getBoundingClientRect(), wx = (ev.clientX - r.left - ST.view.x) / ST.view.k, wy = (ev.clientY - r.top - ST.view.y) / ST.view.k;
    const c = CM.list.get(d.id);
    if (c) { putCm(d.id, { ...c, anchor: anchorFor(svgHitAt(ev.clientX, ev.clientY), wx, wy) }); return; }
  }
  if (d.dirty || d.moved) renderPins();
}
// ---- コメントを付ける（コメントのモード） ----
export function setCmMode(on?) {
  cmMode = !!on;
  $("cm-mode").setAttribute("aria-pressed", String(cmMode));
  stage.classList.toggle("commenting", cmMode);
  if (cmMode) { const h = $("hint"); if (h) h.textContent = "コメント：付けたい表・線・枠、または図の上をクリック／Esc でやめる"; } else updateHint();
  if (!cmMode && openTh && openTh.draft) closeThread();
}
export function anchorFor(hit?, wx?, wy?) {
  const q = (s?) => (hit && hit.closest ? hit.closest(s) : null);
  const tb = q("[data-tid]"), eg = q("[data-eid]"), fr = q("[data-fid]");
  let a;
  if (tb && S.tables.has(tb.dataset.tid)) { const t = T(tb.dataset.tid); a = { kind: "table", id: t.id, dx: Math.round(wx - t.x), dy: Math.round(wy - t.y), label: t.name }; }
  else if (eg && S.edges.has(eg.dataset.eid)) { const pts = ST.lastRoutes.get(eg.dataset.eid); a = { kind: "edge", id: eg.dataset.eid, label: edgeName(eg.dataset.eid) }; if (pts && pts.length > 1) a.f = Math.round(closestFrac(pts, wx, wy) * 10000) / 10000; }
  else if (fr && S.frames.has(fr.dataset.fid)) { const f = F(fr.dataset.fid); a = { kind: "frame", id: fr.dataset.fid, dx: Math.round(wx - f.x), dy: Math.round(wy - f.y), label: f.label || "" }; }
  else a = { kind: "canvas" };
  a.x = Math.round(wx); a.y = Math.round(wy);
  return a;
}
// ---- コメントの一覧（右の欄のタブ） ----
export const openCount = () => rootsAll().filter(([, c]) => !c.resolved).length;
// 一覧の1行＝1つの書き込み（最初の書き込みも返信も）。解決済みかどうかは、そのやりとりで決まる
export function cmRows() {
  const rows = [];
  for (const [id, c] of CM.list) { if (c.removed) continue; const rid = c.thread || id, root = CM.list.get(rid); if (root && root.anchor) rows.push({ id, c, rid, root }); }
  return rows;
}
export const cmStatusOk = (row?) => (cmFilter === "open" ? !row.root.resolved : cmFilter === "done" ? !!row.root.resolved : true);
export function cmMatch(row?, q?) {
  if (!q) return true;
  return [row.c.text, nameOf(row.c.author), targetText(row.root.anchor)].some((t) => String(t).toLowerCase().includes(q));
}
// 見つかった言葉に印（<mark>）を付ける
export function markText(text?, q?) {
  const t = String(text); if (!q) return esc(t);
  const low = t.toLowerCase(); let out = "", i = 0, k;
  while ((k = low.indexOf(q, i)) >= 0) { out += esc(t.slice(i, k)) + "<mark>" + esc(t.slice(k, k + q.length)) + "</mark>"; i = k + q.length; }
  return out + esc(t.slice(i));
}
export function commentItemsHtml() {
  const q = cmQuery.trim().toLowerCase();
  const rows = cmRows().filter((r) => cmStatusOk(r) && cmMatch(r, q)).sort((a, b) => (a.c.at < b.c.at ? -1 : a.c.at > b.c.at ? 1 : 0) * (cmSort === "old" ? 1 : -1));
  resolveProfiles(rows.map((r) => r.c.author).concat(rows.map((r) => r.root.author)));
  const total = cmRows().length;
  if (!rows.length) return `<p class="sub">${!total ? "まだコメントはありません。上の「💬 コメント」（C キー）を押して、図の上をクリックすると書けます" : q ? `「${esc(cmQuery.trim())}」に当てはまるコメントはありません` : "この絞り込みに当てはまるコメントはありません"}</p>`;
  return `${q ? `<p class="sub" style="margin:0 0 6px">${rows.length} 件</p>` : ""}<ul class="cm-list">${rows.map(({ id, c, root }) => {
    const rx = reactsOf(id).reduce((n, by) => n + by.length, 0);
    return `<li><button type="button" class="cm-item${root.resolved ? " resolved" : ""}${openTh && openTh.hl === id ? " cur" : ""}" data-gocm="${esc(id)}"><img alt="" src="${esc(faceOf(c.author))}"><span class="b">
      <span class="h"><b>${markText(nameOf(c.author), q)}</b>・${esc(when(c.at))}${c.edited ? "・編集済み" : ""}${rx ? `・絵文字 ${rx}` : ""}</span>
      ${c.thread ? `<span class="re">↳ ${root.removed ? "消されたコメントへの返信" : `${esc(nameOf(root.author))}「${esc(root.text.slice(0, 24))}${root.text.length > 24 ? "…" : ""}」への返信`}</span>` : ""}
      <span class="t">${markText(c.text, q)}</span>
      <span class="tg">${markText(targetText(root.anchor), q)}${root.resolved ? "・解決済み" : ""}</span>
    </span></button></li>`;
  }).join("")}</ul>`;
}
export function commentListHtml() {
  const rows = cmRows(), n = (k?) => rows.filter((r) => (k === "open" ? !r.root.resolved : k === "done" ? !!r.root.resolved : true)).length;
  const f = (k?, l?) => `<button type="button" class="btn small" data-cmf="${k}" aria-pressed="${cmFilter === k}">${l} ${n(k)}</button>`;
  const so = (k?, l?) => `<button type="button" class="cm-lnk" data-cms="${k}" aria-pressed="${cmSort === k}">${l}</button>`;
  return `<div class="cm-filter" role="group" aria-label="絞り込み">${f("open", "未解決")}${f("done", "解決済み")}${f("all", "すべて")}</div>
    <div class="cm-tools"><input type="search" id="cm-q" class="cm-search" placeholder="コメントを探す（本文・名前・対象）" aria-label="コメントを探す" value="${esc(cmQuery)}" autocomplete="off"><span class="cm-sort" role="group" aria-label="並び">${so("old", "古い順")}${so("new", "新しい順")}</span></div>
    <div id="cm-results">${commentItemsHtml()}</div>`;
}
export function refreshCommentResults() { const r = $("cm-results"); if (r) r.innerHTML = commentItemsHtml(); }
export function markListCurrent() { panel.querySelectorAll(".cm-item").forEach((b) => b.classList.toggle("cur", !!(openTh && openTh.hl === b.dataset.gocm))); }
export function wireCommentList() {
  panel.querySelectorAll("[data-cmf]").forEach((b) => (b.onclick = () => { cmFilter = b.dataset.cmf; renderPanel(true); }));
  panel.querySelectorAll("[data-cms]").forEach((b) => (b.onclick = () => { cmSort = b.dataset.cms; renderPanel(true); }));
  const qi = $("cm-q"); if (qi) qi.oninput = () => { cmQuery = qi.value; refreshCommentResults(); };
  const res = $("cm-results"); if (res) res.onclick = (ev?) => { const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-gocm]"); if (b) goComment(b.dataset.gocm); };
}
// ---- 今見ている人とカーソル ----
export const CUR = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2 1.5l13 6.2-5.6 1.4-2.2 5.4z" fill="currentColor" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
export function peersNow() { try { return roomNs ? roomNs.peers() : []; } catch (_) { return []; } }
export const peerId = (p?) => p.by || (p.presence && typeof p.presence.u === "string" ? p.presence.u : null);
export function renderCursors() {
  const box = $("cursors"); if (!box) return;
  const ps = peersNow().filter((p) => p.kind === "viewer" && !p.isMe && p.presence && Array.isArray(p.presence.c) && num(p.presence.c[0]) && num(p.presence.c[1]) && (p.presence.v || "") === (window.__viewKey || "") && (!window.__view || typeof APP_VIEW === "undefined" || window.__view === APP_VIEW));
  const have = new Set();
  for (const p of ps) {
    have.add(p.peer);
    let n = box.querySelector(`[data-peer="${CSS.escape(p.peer)}"]`);
    if (!n) { n = document.createElement("div"); n.className = "cm-cur"; n.dataset.peer = p.peer; n.innerHTML = CUR + "<span></span>"; box.appendChild(n); }
    const id = peerId(p);
    n.style.color = colorOf(id); n.querySelector("span").style.background = colorOf(id); n.querySelector("span").textContent = id ? nameOf(id) : "だれか";
    n.dataset.x = p.presence.c[0]; n.dataset.y = p.presence.c[1];
  }
  box.querySelectorAll("[data-peer]").forEach((n) => { if (!have.has(n.dataset.peer)) n.remove(); });
  placeCursors();
  resolveProfiles(ps.map(peerId));
}
export function placeCursors() {
  const box = $("cursors"); if (!box) return;
  box.querySelectorAll("[data-peer]").forEach((n) => { const [sx, sy] = toScreen(+n.dataset.x, +n.dataset.y); n.style.left = sx + "px"; n.style.top = sy + "px"; });
}
export function renderPeople() {
  const box = $("people"); if (!box) return;
  const seen = new Map();
  for (const p of peersNow()) { if (p.kind !== "viewer") continue; const id = peerId(p) || "peer:" + p.peer; if (!seen.has(id) || p.isMe) seen.set(id, p); }
  if (me && me.id && !seen.has(me.id)) seen.set(me.id, { isMe: true, by: me.id, presence: {} });
  const arr = [...seen].sort((a, b) => (a[1].isMe ? -1 : b[1].isMe ? 1 : 0));
  const shown = arr.slice(0, 6);
  box.innerHTML = shown.map(([id, p]) => { const real = !id.startsWith("peer:"); const nm = p.isMe ? `${real ? nameOf(id) : "あなた"}（あなた）` : real ? nameOf(id) : "だれか"; return `<button type="button" data-person="${esc(id)}" title="${esc(nm + (real && mailOf(id) ? " " + mailOf(id) : ""))}" aria-label="${esc(nm)}" style="border-color:${esc(real ? colorOf(id) : "#c9c9c4")}"><img alt="" src="${esc(real ? faceOf(id) : NOFACE)}"></button>`; }).join("") + (arr.length > 6 ? `<span class="more">+${arr.length - 6}</span>` : "");
  box.hidden = !arr.length;
  resolveProfiles(arr.map(([id]) => id).filter((id) => !id.startsWith("peer:")));
}
export let lastSent = 0;
// ---- まとめて描き直す・つなぐ ----
export function redrawCollab() {
  renderPins(); renderThread(); renderPeople(); renderCursors();
  const cmTab = panel.querySelector('[data-tabgroup="ov"][data-tab="cm"]');
  if (cmTab && !ST.sel) { if (document.activeElement && document.activeElement.id === "cm-q") refreshCommentResults(); else renderPanel(); }
}
export async function initCollab() {
  try { userNs = await window.claude.use("user"); } catch (_) { userNs = null; }
  try { me = userNs && typeof userNs.me === "function" ? await userNs.me() : null; } catch (_) { me = null; }
  let cw = null; try { cw = userNs && typeof userNs.can === "function" ? await userNs.can("data.write") : null; } catch (_) {}
  canComment = !!(me && me.id) && cw !== false; // 見るだけの人（Viewer）は書けない
  if (me && me.id) PROF.set(me.id, { id: me.id, name: me.name, avatarUrl: me.avatarUrl, color: me.color, email: me.email });
  ST.db.collection("comments").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (validCm(v)) m.set(d.id, v); } overlayCm("comments", m); CM.list = m; CM.loaded = true; if (openTh && openTh.id && !m.has(openTh.id)) openTh = null; redrawCollab(); }, () => {});
  ST.db.collection("reactions").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (validRx(v)) m.set(d.id, v); } overlayCm("reactions", m); CM.reacts = m; redrawCollab(); }, () => {});
  try { roomNs = await window.claude.use("room"); } catch (_) { roomNs = null; }
  if (roomNs) roomNs.onPeers(() => { renderPeople(); renderCursors(); }, () => { roomNs = null; renderPeople(); renderCursors(); });
  renderPeople();
  if (window.erProfile) window.erProfile.ensure(); // 名前をまだ登録していなければ聞く（Cloudflare 版）
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  $("thread").addEventListener("wheel", (ev) => ev.stopPropagation());
  $("thread").addEventListener("pointerdown", (ev) => ev.stopPropagation());
  $("thread").addEventListener("keydown", (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") { ev.preventDefault(); const b = $("thread").querySelector((ev.target as HTMLElement).id === "th-edit" ? '[data-act="save-edit"]' : '[data-act="post"],[data-act="reply"]'); if (b) b.click(); }
  });
  $("thread").addEventListener("click", async (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return;
    const act = b.dataset.act, cid = b.dataset.cid;
    if (b.dataset.rx != null && cid) {
      if (!canComment || !me || !me.id) return;
      const e = +b.dataset.rx, rid = `${cid}.${e}.${me.id}`;
      emoOpen = null;
      putRx(rid, CM.reacts.has(rid) ? null : { comment: cid, e, by: me.id });
      return;
    }
    if (act === "close") return closeThread();
    if (act === "emo") { emoOpen = emoOpen === cid ? null : cid; return renderThread(); }
    if (act === "post") {
      const t = $("th-text").value.trim(); if (!t || !openTh || !openTh.draft || !me || !me.id) return;
      const id = uid("c_"); const anchor = openTh.draft;
      openTh = { id };
      await putCm(id, { anchor, author: me.id, text: t.slice(0, 5000), at: new Date().toISOString() });
      return;
    }
    if (act === "reply") {
      const t = $("th-text").value.trim(); if (!t || !openTh || !openTh.id || !me || !me.id) return;
      $("th-text").value = "";
      await putCm(uid("c_"), { thread: openTh.id, author: me.id, text: t.slice(0, 5000), at: new Date().toISOString() });
      return;
    }
    if (act === "resolve") {
      const r = CM.list.get(openTh.id); if (!r) return;
      const d = { ...r }; if (r.resolved) { delete d.resolved; delete d.resolvedBy; delete d.resolvedAt; } else { d.resolved = true; d.resolvedBy = me && me.id; d.resolvedAt = new Date().toISOString(); }
      return putCm(openTh.id, d);
    }
    if (act === "edit") { openTh.edit = cid; renderThread(); setTimeout(() => { const t = $("th-edit"); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 10); return; }
    if (act === "cancel-edit") { delete openTh.edit; return renderThread(); }
    if (act === "save-edit") { const c = CM.list.get(cid), t = $("th-edit").value.trim(); delete openTh.edit; if (!c || !t) return renderThread(); return putCm(cid, { ...c, text: t.slice(0, 5000), edited: new Date().toISOString() }); }
    // 絵文字も消す（Cloudflare 版は自分の絵文字しか消せないので、自分の分だけ）
    const dropRx = (ids?) => { for (const [x, r] of [...CM.reacts]) if (ids.includes(r.comment) && (!window.erProfile || (me && r.by === me.id))) putRx(x, null); };
    if (act === "del") { delArm = cid; emoOpen = null; return renderThread(); } // 消すかを確かめる欄を出す
    if (act === "del-cancel" || act === "delthread-cancel") { delArm = null; return renderThread(); }
    if (act === "del-ok") {
      // 1件だけ消す。最初の書き込みに返信があれば、「消されました」にして返信は残す
      delArm = null;
      const c = CM.list.get(cid); if (!c) return;
      dropRx([cid]);
      if (c.thread) {
        await putCm(cid, null);
        const root = CM.list.get(c.thread);
        if (root && root.removed && !hasReplies(c.thread)) { openTh = null; if (me && root.author === me.id) return putCm(c.thread, null); redrawCollab(); } // 返信がなくなったら片付ける
        return;
      }
      if (hasReplies(cid)) { const d = { ...c, text: "", removed: true, removedAt: new Date().toISOString() }; delete d.edited; return putCm(cid, d); }
      openTh = null;
      return putCm(cid, null);
    }
    if (act === "delthread") { if (openTh && openTh.id) { delArm = "thread:" + openTh.id; renderThread(); } return; }
    if (act === "delthread-ok") {
      // やりとりごと消す（最初に書いた人だけ）
      const rid = openTh && openTh.id, r = rid && CM.list.get(rid); if (!r || !me || r.author !== me.id) return;
      delArm = null;
      const ids = [rid, ...repliesOf(rid).map(([id]) => id)];
      openTh = null; dropRx(ids);
      for (const id of ids.slice(1)) putCm(id, null);
      return putCm(rid, null);
    }
  });
  $("pins").addEventListener("click", (ev) => {
    if (Date.now() - pinJustDragged < 400) return; // ドラッグで動かした直後のクリックでは開かない
    const p = (ev.target as HTMLElement).closest<HTMLElement>("[data-pin]"); if (!p || p.dataset.pin === "__draft") return;
    if (openTh && openTh.id === p.dataset.pin) closeThread(); else openThread(p.dataset.pin);
  });
  $("pins").addEventListener("dragstart", (ev) => ev.preventDefault()); // 画像として引きずられないように
  $("pins").addEventListener("pointerdown", (ev) => {
    ev.stopPropagation();
    const p = (ev.target as HTMLElement).closest<HTMLElement>("[data-pin]");
    if (!p || p.dataset.pin === "__draft" || ev.button !== 0 || !canComment || !CM.list.has(p.dataset.pin)) return;
    ev.preventDefault();
    pinDrag = { id: p.dataset.pin, el: p, sx: ev.clientX, sy: ev.clientY, moved: false };
    try { p.setPointerCapture(ev.pointerId); } catch (_) {}
  });
  $("pins").addEventListener("pointermove", (ev) => {
    if (!pinDrag) return;
    if (!pinDrag.moved && Math.hypot(ev.clientX - pinDrag.sx, ev.clientY - pinDrag.sy) < 4) return;
    pinDrag.moved = true;
    const r = stage.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    pinDrag.el.classList.add("dragging");
    pinDrag.el.style.left = x + "px"; pinDrag.el.style.top = y + "px";
    markDrop(svgHitAt(ev.clientX, ev.clientY));
    if (openTh && openTh.id === pinDrag.id) placeThread([x, y]);
  });
  $("pins").addEventListener("pointerup", (ev) => endPinDrag(ev, false));
  $("pins").addEventListener("pointercancel", (ev) => endPinDrag(ev, true));
  $("cm-mode").onclick = () => setCmMode(!cmMode);
  svg.addEventListener("pointerdown", (ev) => {
    if (!cmMode || ev.button !== 0) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    const [wx, wy] = toWorld(ev);
    const a = anchorFor((ev.target as HTMLElement), wx, wy);
    openTh = { draft: a }; emoOpen = null; delArm = null;
    renderPins(); renderThread();
    setTimeout(() => { const t = $("th-text"); if (t) t.focus(); }, 20);
  }, true);
  document.addEventListener("keydown", (ev) => {
    if (window.__view && typeof APP_VIEW !== "undefined" && window.__view !== APP_VIEW) return; // 1つのページに ER図とフローチャートがあるとき、表に出ていない方は反応しない
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || "");
    if (ev.key === "Escape" && (openTh || cmMode)) {
      if (typing && !$("thread").contains(document.activeElement)) return;
      ev.stopImmediatePropagation();
      if (openTh) closeThread(); else setCmMode(false);
      return;
    }
    if (!typing && !ev.metaKey && !ev.ctrlKey && !ev.altKey && (ev.key === "c" || ev.key === "C")) { ev.preventDefault(); setCmMode(!cmMode); }
  }, true);
  $("people").addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-person]"); if (!b) return;
    if (me && b.dataset.person === me.id && window.erProfile) { window.erProfile.open(); return; } // 自分の名前・アイコンを変える（Cloudflare 版）
    const p = peersNow().find((x) => !x.isMe && (peerId(x) || "peer:" + x.peer) === b.dataset.person && x.presence && Array.isArray(x.presence.c));
    if (p) { const [x, y] = p.presence.c; fitTo({ x: x - 300, y: y - 200, w: 600, h: 400 }, 30, 1); }
  });
  stage.addEventListener("pointermove", (ev) => {
    if (!roomNs) return;
    const [x, y] = toWorld(ev);
    roomNs.presence({ c: [Math.round(x), Math.round(y)], u: me && me.id ? me.id : null, ...(window.__viewKey ? { v: window.__viewKey } : {}) }).catch(() => {});
  });
  stage.addEventListener("pointerleave", () => { if (roomNs) roomNs.presence({ c: null }).catch(() => {}); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && roomNs) roomNs.presence({ c: null }).catch(() => {}); });
}

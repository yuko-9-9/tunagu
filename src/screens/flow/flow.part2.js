/* ---------- 見る範囲（動かす・拡大） ---------- */
function applyView() {
  world.setAttribute("transform", `translate(${view.x},${view.y}) scale(${view.k})`);
  const g = 24 * view.k;
  stage.style.backgroundSize = `${g}px ${g}px`;
  stage.style.backgroundPosition = `${view.x % g}px ${view.y % g}px`;
  FUI.zoom = Math.round(view.k * 100) + "%"; // 倍率（Svelte の枠が描く。ui.svelte.ts）
  placeCollab(); placeEditor(); placeStk();
}
function fitTo(b, pad = 60, maxK = 1) {
  const r = stage.getBoundingClientRect();
  if (!b || b.w <= 0 || b.h <= 0) return;
  const k = Math.max(0.1, Math.min((r.width - pad * 2 - 110) / b.w, (r.height - pad * 2) / b.h, maxK));
  view = { k, x: (r.width + 100 - b.w * k) / 2 - b.x * k, y: (r.height - b.h * k) / 2 - b.y * k };
  applyView();
}
function contentBounds() {
  const xs = [], ys = [], xe = [], ye = [];
  for (const [id] of S.frames) { const f = F(id); xs.push(f.x); ys.push(f.y - (isGroup(f) ? 14 : 0)); xe.push(f.x + f.w); ye.push(f.y + f.h); }
  for (const [id] of S.nodes) { const n = T(id); xs.push(n.x); ys.push(n.y); xe.push(n.x + n.w); ye.push(n.y + n.h); }
  if (!xs.length) return null;
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xe) - x, h: Math.max(...ye) - y };
}
const fitAll = () => fitTo(contentBounds(), 40, 1);
function zoomAt(f, cx, cy) { const k = Math.max(0.1, Math.min(3, view.k * f)); view.x = cx - (cx - view.x) * (k / view.k); view.y = cy - (cy - view.y) * (k / view.k); view.k = k; applyView(); }
function toWorld(ev) { const r = svg.getBoundingClientRect(); return [(ev.clientX - r.left - view.x) / view.k, (ev.clientY - r.top - view.y) / view.k]; }
function viewCenter() { const r = stage.getBoundingClientRect(); return [(r.width / 2 + 50 - view.x) / view.k, (r.height / 2 - view.y) / view.k]; }
$("z-in").onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1.2, r.width / 2, r.height / 2); };
$("z-out").onclick = () => { const r = stage.getBoundingClientRect(); zoomAt(1 / 1.2, r.width / 2, r.height / 2); };
$("z-fit").onclick = fitAll;
svg.addEventListener("wheel", (ev) => {
  ev.preventDefault();
  const r = svg.getBoundingClientRect();
  if (ev.ctrlKey || ev.metaKey) zoomAt(Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.0105)), ev.clientX - r.left, ev.clientY - r.top);
  else { view.x -= ev.shiftKey && !ev.deltaX ? ev.deltaY : ev.deltaX; view.y -= ev.shiftKey && !ev.deltaX ? 0 : ev.deltaY; applyView(); }
}, { passive: false });

/* ---------- 保存（書いている途中の変更は画面に重ねる） ---------- */
function setStatus(kind, text) { // 知らせは Svelte の枠が描く（ui.svelte.ts の FUI）
  FUI.statusErr = kind === "err";
  FUI.status = text || ({ saving: "保存中…", saved: "保存しました", ro: "見るだけの表示です", idle: "" })[kind] || "";
  // 「保存しました」は2秒で消す（保存中・保存できなかったときは出したまま）
  clearTimeout(setStatus.t); if (kind === "saved" && !text) setStatus.t = setTimeout(() => { if (FUI.status === "保存しました") FUI.status = ""; }, 2000);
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
  // 新しく置いた図形は、いちばん前に（重なりの順番を一度でも変えた図だけ。z のない図は、置いた順のまま）
  if (pushUndo) { let top = null; for (const c of changes) if (c.coll === "nodes" && c.data && !S.nodes.has(c.id) && !num(c.data.z)) { if (top === null) top = maxZ(); if (top !== -Infinity) c.data = { ...c.data, z: ++top }; } }
  if (pushUndo) {
    undoStack.push(changes.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null })));
    if (undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
  }
  for (const c of changes) (c.data ? S[c.coll].set(c.id, c.data) : S[c.coll].delete(c.id));
  for (const k of [...SEL]) { const coll = { n: "nodes", l: "links", f: "frames" }[k[0]]; if (!S[coll].has(k.slice(2))) SEL.delete(k); }
  sel = SEL.size ? { size: SEL.size } : null;
  requestRender(); renderPanel();
  pendingWrites += changes.length; setStatus("saving");
  for (const c of changes) {
    const k = c.coll + "/" + c.id, tok = {}; PEND.set(k, { data: c.data, tok });
    const done = () => { const q = PEND.get(k); if (q && q.tok === tok) PEND.delete(k); };
    queue = queue.then(() => writeOne(c)).then(() => { done(); if (--pendingWrites === 0) setStatus("saved"); else if (pendingWrites > 5) setStatus("saving", `保存中…（残り ${pendingWrites}）`); }, (e) => { done(); pendingWrites--; writeFailed(e); });
  }
}
function writeFailed(e) {
  const code = e && e.code;
  if (code === "invalid_argument" || code === "not_granted" || code === "revoked") { canWrite = false; setStatus("err", "保存できません（見るだけの表示です）"); render(); renderPanel(true); }
  else if (code === "quota_exceeded") setStatus("err", "保存先がいっぱいで保存できません");
  else if (code === "resource_exhausted") setStatus("err", "保存が混み合っています。少し待ってからもう一度操作してください");
  else setStatus("err", "保存できませんでした。もう一度操作してください");
}
function undo() {
  const last = undoStack.pop(); if (!last) return;
  redoStack.push(last.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null })));
  apply(last, false);
}
function redo() {
  const nxt = redoStack.pop(); if (!nxt) return;
  undoStack.push(nxt.map((c) => ({ coll: c.coll, id: c.id, data: S[c.coll].has(c.id) ? clone(S[c.coll].get(c.id)) : null })));
  apply(nxt, false);
}
$("undo").onclick = undo; $("redo").onclick = redo;
const putN = (id, d) => ({ coll: "nodes", id, data: d });
const putL = (id, d) => ({ coll: "links", id, data: d });
const putF = (id, d) => ({ coll: "frames", id, data: d });
const strip = (o) => { const d = { ...o }; delete d.id; return d; };

/* ---------- 図形を足す ---------- */
function freeSpot(x, y, w, h, stepX, stepY) {
  const hit = (x0, y0) => [...S.nodes.values()].some((n) => x0 < n.x + n.w + 16 && x0 + w + 16 > n.x && y0 < n.y + n.h + 16 && y0 + h + 16 > n.y);
  for (let i = 0; i < 12 && hit(x, y); i++) { x += stepX; y += stepY; }
  return [x, y];
}
const snap = (v) => Math.round(v / SNAP) * SNAP;
// 画面ID の次の番号（S-01, S-02 …。前の画面ID の頭の文字を引きつぐ）
function nextCode(more = []) {
  let pre = "S", max = 0;
  for (const c of [...[...S.nodes.values()].map((n) => n.code), ...more]) { const m = String(c || "").match(/^([A-Za-z]*)[-_]?(\d+)$/); if (m) { if (m[1]) pre = m[1]; max = Math.max(max, +m[2]); } }
  return pre + "-" + String(max + 1).padStart(2, "0");
}
const SP = { w: 140, h: 240 }, TB = { w: 200, h: 264 }; // スマホ・タブレットの画面の大きさ
const devSize = (shape, dev) => (shape === "screen" && dev === "sp" ? SP : shape === "screen" && dev === "tb" ? TB : null);
const SCREEN_LIKE = ["screen", "modal"]; // 画面ID を付ける形
function makeNode(shape, cx, cy, extra = {}) {
  const sh = SHAPES[shape] || SHAPES.process, dz = devSize(shape, extra.dev);
  const w = dz ? dz.w : sh.w, h = dz ? dz.h : sh.h;
  const d = { shape, text: "", x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, color: sh.color, ...extra };
  if (!d.by && me && me.id) d.by = me.id; // 書いた人（付箋ボードで顔を出す）
  if (SCREEN_LIKE.includes(shape) && isScreen() && !d.code) d.code = nextCode();
  return d;
}
function addShapeAt(shape, cx, cy, edit = true, extra = {}) {
  if (!canWrite) return;
  const id = uid("n"); let d = makeNode(shape, cx, cy, extra);
  const [x, y] = freeSpot(d.x, d.y, d.w, d.h, 24, 24); d.x = x; d.y = y;
  apply([putN(id, d)]);
  setSel(["n:" + id]);
  if (edit && shape !== "circle") setTimeout(() => startEdit("n", id), 30);
  return id;
}
// 選んだ図形の隣に、つながった次の図形を足す
function addNext(fromId, side) {
  const A = T(fromId); if (!A || !canWrite) return;
  let shape = ["process", "subprocess", "data", "document", "screen", "database", "delay", "prepare"].includes(A.shape) ? (A.shape === "database" || A.shape === "screen" || A.shape === "document" ? "process" : A.shape) : "process";
  if (isScreen() && ["screen", "modal", "terminal", "decision", "person"].includes(A.shape)) shape = "screen"; // 画面遷移図：画面の次は画面
  const base = makeNode(shape, 0, 0, shape === A.shape ? { color: A.color, ...(A.dev ? { dev: A.dev } : {}) } : {});
  const sh = { w: base.w, h: base.h }, gap = side === "T" || side === "B" ? 64 : 80;
  let x, y;
  if (side === "B") { x = A.x + A.w / 2 - sh.w / 2; y = A.y + A.h + gap; }
  else if (side === "T") { x = A.x + A.w / 2 - sh.w / 2; y = A.y - gap - sh.h; }
  else if (side === "R") { x = A.x + A.w + gap; y = A.y + A.h / 2 - sh.h / 2; }
  else { x = A.x - gap - sh.w; y = A.y + A.h / 2 - sh.h / 2; }
  // 並ぶ向きはまん中をそろえたまま（矢印がまっすぐになる）、もう一方だけマス目に合わせる
  const vert = side === "T" || side === "B";
  [x, y] = freeSpot(vert ? Math.round(x) : snap(x), vert ? snap(y) : Math.round(y), sh.w, sh.h, vert ? sh.w + 40 : 0, vert ? 0 : sh.h + 40);
  const nid = uid("n"), lid = uid("l");
  const link = { a: { t: fromId, s: side }, b: { t: nid, s: OPP[side] }, arrow: "end" };
  if (A.shape === "decision") { const outs = [...S.links.values()].filter((l) => l.a.t === fromId).length; if (outs === 0) link.label = "はい"; else if (outs === 1) link.label = "いいえ"; }
  apply([putN(nid, { ...base, x, y }), putL(lid, link)]);
  setSel(["n:" + nid]);
  setTimeout(() => startEdit("n", nid), 30);
}
// 付箋ボード：となり（右か下）に、同じ色・同じ大きさの付箋を足す（矢印ではつながない）
function addBeside(fromId, side) {
  const A = T(fromId); if (!A || !canWrite) return;
  const gap = 20;
  let x = side === "R" ? A.x + A.w + gap : A.x, y = side === "B" ? A.y + A.h + gap : A.y;
  [x, y] = freeSpot(x, y, A.w, A.h, side === "R" ? A.w + gap : 0, side === "B" ? A.h + gap : 0);
  const nid = uid("n"), d = makeNode("sticky", 0, 0, { color: A.color || "yellow" });
  apply([putN(nid, { ...d, x, y, w: A.w, h: A.h, ...(A.fs ? { fs: A.fs } : {}) })]);
  setSel(["n:" + nid]);
  setTimeout(() => startEdit("n", nid), 30);
}
// Tab で次を足す：付箋ボードの付箋は となり（Tab で右・⇧Tab で下）、それ以外はつながった次の図形（Tab で下・⇧Tab で右）
function nextFrom(id, shift) {
  const n = S.nodes.get(id); if (!n) return;
  if (stickyFirst() && n.shape === "sticky") addBeside(id, shift ? "B" : "R"); else addNext(id, shift ? "R" : "B");
}
function addFrame(kind) {
  if (!canWrite) return;
  const b = contentBounds(), id = uid("f");
  if (kind === "group") {
    const ns = selIds("n").map(T).filter(Boolean);
    let d;
    if (ns.length) { const x0 = Math.min(...ns.map((n) => n.x)) - 28, y0 = Math.min(...ns.map((n) => n.y)) - 40, x1 = Math.max(...ns.map((n) => n.x + n.w)) + 28, y1 = Math.max(...ns.map((n) => n.y + n.h)) + 28; d = { kind: "group", label: "グループ", x: x0, y: y0, w: x1 - x0, h: y1 - y0, color: "gray" }; }
    else { const [cx, cy] = viewCenter(); d = { kind: "group", label: "グループ", x: snap(cx - 200), y: snap(cy - 130), w: 400, h: 260, color: "gray" }; }
    apply([putF(id, d)]); setSel(["f:" + id]); setTimeout(() => startEdit("f", id), 30); return;
  }
  const vert = kind === "vlane", same = [...S.frames.values()].filter((f) => f.kind === "lane" && (f.dir === "v") === vert);
  const colors = ["blue", "green", "orange", "purple", "teal", "red", "yellow", "gray"], color = colors[same.length % colors.length];
  let d;
  if (same.length) {
    if (vert) { const last = same.reduce((a, f) => (f.x + f.w > a.x + a.w ? f : a)); d = { kind: "lane", dir: "v", label: "レーン", x: last.x + last.w, y: last.y, w: 260, h: last.h, color }; }
    else { const last = same.reduce((a, f) => (f.y + f.h > a.y + a.h ? f : a)); d = { kind: "lane", dir: "h", label: "レーン", x: last.x, y: last.y + last.h, w: last.w, h: 180, color }; }
  } else if (b) {
    d = vert ? { kind: "lane", dir: "v", label: "レーン", x: snap(b.x - 40), y: snap(b.y - 84), w: Math.max(260, snap(b.w + 80)), h: Math.max(480, snap(b.h + 124)), color }
      : { kind: "lane", dir: "h", label: "レーン", x: snap(b.x - 84), y: snap(b.y - 40), w: Math.max(900, snap(b.w + 124)), h: Math.max(180, snap(b.h + 80)), color };
  } else { const [cx, cy] = viewCenter(); d = vert ? { kind: "lane", dir: "v", label: "レーン", x: snap(cx - 130), y: snap(cy - 240), w: 260, h: 480, color } : { kind: "lane", dir: "h", label: "レーン", x: snap(cx - 450), y: snap(cy - 90), w: 900, h: 180, color }; }
  apply([putF(id, d)]); setSel(["f:" + id]); setTimeout(() => startEdit("f", id), 30);
}

/* ---------- パレット ---------- */
// パレット・右の欄の小さな形：本物と同じ形を、小さく縮めて描く（dev が sp ならスマホの画面）
function miniShape(shape, color, dev) {
  if (shape === "icons") return ICONS_PAL; // アイコンを探す
  if (shape === "text") return `<svg viewBox="0 0 34 26" aria-hidden="true"><text x="17" y="17.5" text-anchor="middle" font-size="13" font-weight="700" fill="#3b3b37">Aa</text></svg>`;
  const sh = SHAPES[shape], th = shape === "sticky" ? { ...stickyTheme(color), stroke: "#d7b93a" } : themeOf(color || sh.color);
  const sp = shape === "screen" && dev === "sp", tb = shape === "screen" && dev === "tb";
  const MINI = { person: [86, 104], cloud: [150, 96], modal: [140, 100], mail: [150, 86] };
  const w = sp ? 66 : tb ? 92 : MINI[shape] ? MINI[shape][0] : shape === "circle" ? 64 : 150, h = sp ? 110 : tb ? 118 : MINI[shape] ? MINI[shape][1] : shape === "circle" ? 64 : shape === "decision" ? 96 : shape === "screen" || shape === "sticky" ? 104 : shape === "database" ? 92 : 70;
  const g = document.createElementNS(NS, "g");
  el("path", { d: shapePath(shape, w, h, sp ? "sp" : tb ? "tb" : null), fill: th.fill, stroke: shape === "sticky" ? "none" : th.stroke, "stroke-width": 1.5, "stroke-linejoin": "round" }, g);
  shapeExtras(g, shape, w, h, th, sp ? { dev: "sp" } : tb ? { dev: "tb" } : null);
  g.querySelectorAll("path, circle").forEach((n) => n.setAttribute("vector-effect", "non-scaling-stroke"));
  if (shape === "screen") g.querySelectorAll("circle").forEach((c) => c.setAttribute("r", 4));
  return `<svg viewBox="-3 -3 ${w + 6} ${h + 6}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${g.innerHTML}</svg>`;
}
const LANE_ICON = { lane: `<svg viewBox="0 0 34 26" aria-hidden="true"><rect x="1" y="2" width="32" height="22" rx="2" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><rect x="1" y="2" width="7" height="22" fill="#d3e2ff"/><path d="M1 13h32" stroke="#4a78e0" stroke-width="1.2"/><rect x="1" y="13" width="7" height="11" fill="#c8ecd9"/></svg>`,
  vlane: `<svg viewBox="0 0 34 26" aria-hidden="true"><rect x="2" y="1" width="30" height="24" rx="2" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><rect x="2" y="1" width="30" height="6" fill="#d3e2ff"/><path d="M17 1v24" stroke="#4a78e0" stroke-width="1.2"/></svg>`,
  group: `<svg viewBox="0 0 34 26" aria-hidden="true"><rect x="2" y="4" width="30" height="20" rx="5" fill="#f1f1ee" stroke="#7b7b74" stroke-width="1.2" stroke-dasharray="3 2"/><rect x="5" y="1.5" width="13" height="5" rx="2.5" fill="#e0e0da"/></svg>` };
// 図の種類ごとのパレット。"形:色"（付箋の色）・"screen:sp"（スマホの画面）・"screen:tb"（タブレット）のようにも書ける。"icons" はアイコンの窓
const PALETTES = {
  flow: [["基本", ["terminal", "process", "decision", "data", "document", "database", "subprocess", "screen", "delay", "prepare", "circle", "person"]], ["付箋・メモ", ["sticky:yellow", "sticky:red", "sticky:blue", "text"]], ["区切り・アイコン", ["lane", "vlane", "group", "icons"]]],
  board: [["付箋", ["sticky:yellow", "sticky:orange", "sticky:red", "sticky:purple", "sticky:blue", "sticky:green"]], ["こい色・蛍光", ["sticky:crimson", "sticky:navy", "sticky:ink", "sticky:nyellow", "sticky:ngreen", "sticky:npink"]], ["メモ・アイコン", ["text", "circle", "icons"]], ["区切り", ["vlane", "lane", "group"]]],
  free: [["付箋", ["sticky:yellow", "sticky:red", "sticky:blue", "sticky:nyellow"]], ["図形", ["process", "decision", "terminal", "circle", "database", "document", "person", "cloud"]], ["画面", ["screen", "screen:sp", "screen:tb", "modal"]], ["メモ・区切り", ["text", "icons", "group", "vlane", "lane"]]],
  screen: [["画面", ["screen", "screen:sp", "screen:tb", "modal"]], ["外とのやりとり", ["person", "cloud", "mail", "document", "database"]], ["動き", ["terminal", "process", "decision", "circle"]], ["付箋・メモ", ["sticky:yellow", "sticky:red", "text", "icons"]], ["区切り", ["group", "vlane", "lane"]]],
};
const ICONS_PAL = `<svg viewBox="0 0 34 26" aria-hidden="true"><rect x="3" y="1.5" width="12" height="10" rx="2.6" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><circle cx="25" cy="6.5" r="5" fill="#fff5d6" stroke="#d09a12" stroke-width="1.2"/><path d="M9 15.5l5.5 9.5h-11z" fill="#e6f6ee" stroke="#2e9a68" stroke-width="1.2" stroke-linejoin="round"/><path d="M25 15l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fde9ec" stroke="#d64560" stroke-width="1.1" stroke-linejoin="round"/></svg>`;
const FRAME_LABEL = { lane: "レーン（横）", vlane: "レーン（縦）", group: "グループ（点線の囲み）" };
function palInfo(key) {
  const [k, v] = String(key).split(":");
  if (k === "icons") return { icons: true, label: "アイコンを探す" };
  if (!SHAPES[k]) return { frame: k, label: FRAME_LABEL[k] || k };
  const extra = k === "screen" ? (v ? { dev: v } : {}) : v ? { color: v } : {};
  const label = k === "sticky" && v ? `付箋（${STICKY_NAME[v] || v}）` : k === "screen" && (v === "sp" || v === "tb" || isScreen()) ? (v === "sp" ? "画面（スマホ）" : v === "tb" ? "画面（タブレット）" : "画面（パソコン）") : SHAPES[k].label;
  return { shape: k, extra, label };
}
function renderPalette() {
  $("palette").innerHTML = (PALETTES[kind()] || PALETTES.flow).map(([h, keys]) => `<div class="ph">${h}</div>` + keys.filter((key) => key !== "icons" || (window.IconKit && window.IconKit.available())).map((key) => { /* アイコンの窓はアプリだけ */ const pi = palInfo(key); return `<button type="button" data-pal="${key}" aria-label="${esc(pi.label)}">${pi.icons ? ICONS_PAL : pi.shape ? miniShape(pi.shape, pi.extra.color, pi.extra.dev) : LANE_ICON[pi.frame]}</button>`; }).join("")).join("");
}
renderPalette();
const tip = $("tip");
$("palette").addEventListener("pointerover", (ev) => {
  const b = ev.target.closest("[data-pal]"); if (!b) { tip.hidden = true; return; }
  const pi = palInfo(b.dataset.pal), r = b.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  tip.innerHTML = esc(pi.label) + (pi.icons ? "<kbd>押すと探す窓が開きます</kbd>" : pi.shape ? "<kbd>クリック・ドラッグで置く</kbd>" : "");
  tip.style.left = r.right - sr.left + 8 + "px"; tip.style.top = r.top - sr.top + r.height / 2 + "px"; tip.hidden = false;
});
$("palette").addEventListener("pointerleave", () => (tip.hidden = true));
$("palette").addEventListener("pointerdown", (ev) => {
  const b = ev.target.closest("[data-pal]"); if (!b || !canWrite) return;
  ev.preventDefault();
  drag = { kind: "place", what: b.dataset.pal, sx: ev.clientX, sy: ev.clientY, moved: false };
  try { b.setPointerCapture(ev.pointerId); } catch (_) {}
});
$("palette").addEventListener("pointermove", (ev) => {
  if (!drag || drag.kind !== "place") return;
  if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 5) return;
  const pi = palInfo(drag.what); if (pi.icons) return; // アイコンはドラッグしない（押すと窓）
  drag.moved = true; tip.hidden = true; stage.classList.add("placing");
  const [wx, wy] = toWorld(ev);
  gU.textContent = "";
  if (pi.shape) { const nd = makeNode(pi.shape, wx, wy, pi.extra), th = pi.shape === "sticky" ? stickyTheme(nd.color) : themeOf(nd.color); const g = el("g", { transform: `translate(${nd.x},${nd.y})`, opacity: 0.55, "pointer-events": "none" }, gU); el("path", { d: shapePath(pi.shape, nd.w, nd.h, nd.dev), fill: th.fill, stroke: th.stroke, "stroke-width": 1.6, "stroke-dasharray": "5 4" }, g); }
});
$("palette").addEventListener("pointerup", (ev) => {
  if (!drag || drag.kind !== "place") return;
  const d = drag; drag = null; stage.classList.remove("placing");
  const r = svg.getBoundingClientRect(), over = ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom && !$("palette").contains(ROOT.elementFromPoint(ev.clientX, ev.clientY));
  const pi = palInfo(d.what);
  if (pi.icons) { tip.hidden = true; openIconPicker(); return; }
  if (pi.shape) { if (d.moved && over) { const [wx, wy] = toWorld(ev); addShapeAt(pi.shape, wx, wy, true, pi.extra); } else if (!d.moved) { const [cx, cy] = viewCenter(); addShapeAt(pi.shape, cx, cy, true, pi.extra); } else requestRender(); }
  else if (!d.moved || over) addFrame(pi.frame);
  else requestRender();
});

/* ---------- 文字を直す（図形・矢印の文言・レーンの名前） ---------- */
const ted = $("ted");
function startEdit(kind, id) {
  if (!canWrite) return;
  const src = kind === "n" ? S.nodes.get(id) : kind === "l" ? S.links.get(id) : S.frames.get(id); if (!src) return;
  if (kind === "n" && src.shape === "image") return; // 画像には文字を書かない
  if (kind === "n" && src.shape === "icon") { openIconPicker(id); return; } // アイコン：ダブルクリックで別のアイコンに替える
  editing = { kind, id, orig: kind === "n" ? src.text || "" : kind === "l" ? src.label || "" : src.label || "" };
  ted.value = editing.orig; ted.hidden = false;
  requestRender(); placeEditor();
  ted.focus(); ted.select();
}
function placeEditor() {
  if (!editing) return;
  const k = view.k, sx = (x) => x * k + view.x, sy = (y) => y * k + view.y;
  let x, y, w, h, fs = 13.5, align = "center", wt = 500, va = "middle";
  if (editing.kind === "n") {
    const n = curNode(editing.id); if (!n) return cancelEdit();
    fs = n.fs || 13.5; wt = n.bold || n.shape === "terminal" ? 700 : 500; align = n.align === "left" || n.align === "right" ? n.align : "center"; va = n.valign === "top" || n.valign === "bottom" ? n.valign : "middle";
    const ib = boxOf(n, !!(n.icon && ICONS[n.icon]) && !["decision", "circle"].includes(n.shape));
    x = n.x + ib.x; y = n.y + ib.y; w = ib.w; h = ib.h;
  } else if (editing.kind === "l") {
    const pts = lastRoutes.get(editing.id); if (!pts) return cancelEdit();
    const [mx, my] = midOf(pts); w = 150; h = 44; x = mx - w / 2; y = my - h / 2; fs = 12;
  } else {
    const f = curFrame(editing.id); if (!f) return cancelEdit();
    if (isGroup(f)) { x = f.x + 14; y = f.y - 13; w = 200; h = 26; } else if (f.dir === "v") { x = f.x + 8; y = f.y + 8; w = f.w - 16; h = 28; } else { x = f.x + 4; y = f.y + 8; w = 120; h = 28; align = "left"; }
    fs = 13; wt = 700;
  }
  const lines = Math.max(1, ted.value.split("\n").length), lh = fs * 1.45;
  ted.style.left = sx(x) + "px"; ted.style.top = sy(y) + "px"; ted.style.width = w * k + "px"; ted.style.height = Math.max(h, lh * lines + 4) * k + "px";
  ted.style.fontSize = fs * k + "px"; ted.style.fontWeight = wt; ted.style.textAlign = align;
  ted.style.paddingTop = Math.max(0, va === "top" ? 0 : va === "bottom" ? h - lh * lines : (h - lh * lines) / 2) * k + "px";
  // 付箋は、付箋の色のまま直接書く（テキストは背景の色）
  const sn = editing.kind === "n" ? S.nodes.get(editing.id) : null, sc = sn && sn.shape === "sticky" ? STICKY_C[sn.color] || STICKY : sn && sn.shape === "text" && sn.bg ? STICKY_C[sn.bg] : null;
  ted.style.background = sc ? sc.fill : ""; ted.style.color = sc ? UI.inkOf(sn.shape === "text" ? sn.bg : sn.color, sn.ink) : sn && sn.shape === "text" && sn.ink ? UI.inkOf("none", sn.ink) : "";
  placeStk();
}
function commitEdit() {
  if (!editing) return;
  const e = editing, v = ted.value.replace(/\s+$/, "");
  editing = null; ted.hidden = true; if (ROOT.activeElement === ted) ted.blur(); // 隠したあとも文字の欄にいると、キーの操作が効かない
  if (v !== e.orig) {
    if (e.kind === "n") { const n = S.nodes.get(e.id); if (n) { if (n.shape === "text") apply([putN(e.id, fitText({ ...n, text: v }))]); else { const sz = FK.fitSize(n.shape, v, n.w, n.h, { fs: n.fs, icon: n.icon }); apply([putN(e.id, { ...n, text: v, h: Math.max(n.h, sz.h) })]); } } }
    else if (e.kind === "l") { const l = S.links.get(e.id); if (l) { const d = { ...l }; if (v) d.label = v; else delete d.label; apply([putL(e.id, d)]); } }
    else { const f = S.frames.get(e.id); if (f) apply([putF(e.id, { ...f, label: v })]); }
  }
  requestRender(); renderPanel(true);
}
function cancelEdit() { editing = null; ted.hidden = true; if (ROOT.activeElement === ted) ted.blur(); requestRender(); }
ted.addEventListener("input", placeEditor);
ted.addEventListener("keydown", (ev) => {
  ev.stopPropagation();
  if (ev.key === "Escape" || ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter")) { ev.preventDefault(); commitEdit(); }
  else if (ev.key === "Enter" && !ev.shiftKey && editing && editing.kind !== "n") { ev.preventDefault(); commitEdit(); }
  else if (ev.key === "Tab" && editing && editing.kind === "n") { ev.preventDefault(); const id = editing.id; commitEdit(); nextFrom(id, ev.shiftKey); }
});
ted.addEventListener("blur", () => setTimeout(() => { if (editing && ROOT.activeElement !== ted) commitEdit(); }, 0));
ted.addEventListener("pointerdown", (ev) => ev.stopPropagation());

/* ---------- 図の上での操作 ---------- */
function hitInfo(target) {
  const q = (s) => (target && target.closest ? target.closest(s) : null);
  const vt = q("[data-vote]"); if (vt) return { t: "vote", id: vt.dataset.vote };
  const ub = q("[data-url]"); if (ub) return { t: "url", id: ub.dataset.url };
  const rb = q("[data-refgo]"); if (rb) return { t: "refgo", id: rb.dataset.refgo };
  const plus = q("[data-plus]"); if (plus) return { t: "plus", side: plus.dataset.plus };
  const rz = q("[data-resize]"); if (rz) return { t: "resize", id: rz.dataset.rid, corner: rz.dataset.resize };
  const frz = q("[data-fresize]"); if (frz) return { t: "fresize", id: frz.dataset.fresize };
  const ep = q("[data-endpt]"); if (ep) return { t: "endpt", id: ep.dataset.lid, end: ep.dataset.endpt };
  const port = q(".port"); const node = q(".node");
  if (port && node) return { t: "port", id: node.dataset.tid, side: port.dataset.port };
  if (node) return { t: "node", id: node.dataset.tid };
  const lk = q("[data-eid]"); if (lk) return { t: "link", id: lk.dataset.eid };
  const fh = q(".frm .head, .frm .border"); if (fh) return { t: "frame", id: fh.closest(".frm").dataset.fid };
  return { t: "bg" };
}
const nodeUnder = (cx, cy, except) => { for (const n of ROOT.elementsFromPoint(cx, cy)) { const g = n.closest && n.closest(".node"); if (g && g.dataset.tid !== except && svg.contains(g)) return g.dataset.tid; } return null; };
function nearestSide(n, wx, wy) {
  let best = "T", bd = Infinity;
  for (const s of SIDES) { const [px, py] = portOf(n, s), d = Math.hypot(px - wx, py - wy); if (d < bd) { bd = d; best = s; } }
  return best;
}
// 枠（レーン・グループ）の中にある図形
const insideFrame = (n, f) => { const cx = n.x + n.w / 2, cy = n.y + n.h / 2; return cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h; };
svg.addEventListener("pointerdown", (ev) => {
  if (editing) commitEdit();
  closeMenu();
  const [wx, wy] = toWorld(ev);
  if (ev.button === 1 || ev.button === 2 || spaceDown) { if (ev.button === 2) return; startPan(ev); return; }
  if (ev.button !== 0) return;
  const h = hitInfo(ev.target);
  if (h.t === "vote") { toggleVote(h.id); return; }
  if (h.t === "url") { openUrl(h.id); return; }
  if (h.t === "refgo") { const refs = LINKS ? LINKS.clean((S.nodes.get(h.id) || {}).refs) : []; if (refs.length === 1) LINKS.go(refs[0].b, refs[0].t); else setSel(["n:" + h.id]); return; }
  try { svg.setPointerCapture(ev.pointerId); } catch (_) {}
  if (!canWrite && h.t !== "bg" && h.t !== "node" && h.t !== "link" && h.t !== "frame") return;
  if (h.t === "plus") { const one = selOne(); drag = { kind: "plus", side: h.side, id: one && one.slice(2), sx: ev.clientX, sy: ev.clientY }; return; }
  if (h.t === "resize" && canWrite) { const n = T(h.id); drag = { kind: "resize", id: h.id, corner: h.corner, start: [wx, wy], orig: n }; return; }
  if (h.t === "fresize" && canWrite) { const f = F(h.id); drag = { kind: "fresize", id: h.id, start: [wx, wy], orig: f, framesOver: new Map() }; return; }
  if (h.t === "endpt" && canWrite) { drag = { kind: "endpt", id: h.id, end: h.end, sx: ev.clientX, sy: ev.clientY, ghost: null }; stage.classList.add("linking"); return; }
  if (h.t === "port" && canWrite) {
    const n = T(h.id); drag = { kind: "link", from: h.id, side: h.side, sx: ev.clientX, sy: ev.clientY, moved: false, ghost: [portOf(n, h.side), [wx, wy]] };
    stage.classList.add("linking"); updateHint(); return;
  }
  if (h.t === "node" || h.t === "frame") {
    const key = (h.t === "node" ? "n:" : "f:") + h.id;
    if (ev.shiftKey || ev.metaKey) { const s = new Set(SEL); s.has(key) ? s.delete(key) : s.add(key); setSel([...s]); }
    else if (!SEL.has(key)) setSel([key]);
    if (!canWrite) return;
    // 動かすもの：選んだ図形と、選んだ枠の中の図形
    const nIds = new Set(selIds("n")), fIds = selIds("f");
    for (const fid of fIds) { const f = F(fid); for (const [nid, n] of S.nodes) if (insideFrame(n, f)) nIds.add(nid); if (!isGroup(f)) for (const [gid, g] of S.frames) if (isGroup(g) && gid !== fid && insideFrame(g, f)) fIds.includes(gid) || fIds.push(gid); }
    drag = { kind: "move", key, start: [wx, wy], sx: ev.clientX, sy: ev.clientY, moved: false, nIds: [...nIds], fIds, origN: new Map([...nIds].map((id) => [id, { ...S.nodes.get(id) }])), origF: new Map(fIds.map((id) => [id, { ...S.frames.get(id) }])), framesOver: new Map(), alt: ev.altKey };
    return;
  }
  if (h.t === "link") { setSel([(ev.shiftKey ? [...SEL] : []), "l:" + h.id].flat()); return; }
  // 何もない所：⇧ を押しながらなら囲んで選ぶ、そうでなければ図を動かす
  if (ev.shiftKey) { drag = { kind: "box", start: [wx, wy], now: [wx, wy], base: new Set(SEL) }; return; }
  startPan(ev, true);
});
function startPan(ev, clickClears) { drag = { kind: "pan", sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y, moved: false, clickClears }; stage.classList.add("panning"); try { svg.setPointerCapture(ev.pointerId); } catch (_) {} }
svg.addEventListener("pointermove", (ev) => {
  if (!drag) { return; }
  const [wx, wy] = toWorld(ev);
  if (drag.kind === "pan") { const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy; if (Math.hypot(dx, dy) > 3) drag.moved = true; view.x = drag.vx + dx; view.y = drag.vy + dy; applyView(); return; }
  if (drag.kind === "box") { drag.now = [wx, wy]; const [x0, y0] = drag.start, x1 = Math.max(x0, wx), y1 = Math.max(y0, wy), xa = Math.min(x0, wx), ya = Math.min(y0, wy); const s = new Set(drag.base); for (const [id, n] of S.nodes) if (n.x + n.w / 2 >= xa && n.x + n.w / 2 <= x1 && n.y + n.h / 2 >= ya && n.y + n.h / 2 <= y1) s.add("n:" + id); for (const [id, f] of S.frames) if (f.x >= xa && f.x + f.w <= x1 && f.y >= ya && f.y + f.h <= y1) s.add("f:" + id); SEL.clear(); s.forEach((k) => SEL.add(k)); sel = SEL.size ? { size: SEL.size } : null; requestRender(); return; }
  if (drag.kind === "move") {
    if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 3) return;
    drag.moved = true;
    let dx = wx - drag.start[0], dy = wy - drag.start[1];
    drag.guides = [];
    const first = drag.nIds.length ? drag.origN.get(drag.nIds[0]) : drag.origF.get(drag.fIds[0]);
    if (first && !ev.altKey) {
      if (drag.nIds.length === 1 && !drag.fIds.length) {
        // 1つだけ動かすとき：ほかの図形のまん中にそろえる（ピンクの線）
        const n = first, cx = n.x + dx + n.w / 2, cy = n.y + dy + n.h / 2, th = 6 / view.k;
        let bx = null, by = null;
        for (const [id, o] of S.nodes) { if (id === drag.nIds[0]) continue; const ox = o.x + o.w / 2, oy = o.y + o.h / 2; if (Math.abs(ox - cx) < th && (bx == null || Math.abs(ox - cx) < Math.abs(bx.v - cx))) bx = { v: ox, o }; if (Math.abs(oy - cy) < th && (by == null || Math.abs(oy - cy) < Math.abs(by.v - cy))) by = { v: oy, o }; }
        if (bx) { dx += bx.v - cx; drag.guides.push(`M${bx.v},${Math.min(bx.o.y, n.y + dy) - 20}V${Math.max(bx.o.y + bx.o.h, n.y + dy + n.h) + 20}`); } else dx = snap(n.x + dx) - n.x;
        if (by) { dy += by.v - cy; drag.guides.push(`M${Math.min(by.o.x, n.x + dx) - 20},${by.v}H${Math.max(by.o.x + by.o.w, n.x + dx + n.w) + 20}`); } else dy = snap(n.y + dy) - n.y;
      } else { dx = snap(first.x + dx) - first.x; dy = snap(first.y + dy) - first.y; }
    }
    nodesOver = new Map(drag.nIds.map((id) => { const o = drag.origN.get(id); return [id, { ...o, x: o.x + dx, y: o.y + dy }]; }));
    drag.framesOver = new Map(drag.fIds.map((id) => { const o = drag.origF.get(id); return [id, { ...o, x: o.x + dx, y: o.y + dy }]; }));
    drag.d = [dx, dy];
    requestRender(); return;
  }
  if (drag.kind === "resize") {
    nodesOver = new Map([[drag.id, { ...strip(drag.orig), ...computeResize(drag, [wx, wy], ev) }]]); drag.moved = true;
    requestRender(); return;
  }
  if (drag.kind === "fresize") {
    const o = drag.orig; drag.framesOver = new Map([[drag.id, { ...strip(o), w: Math.max(isGroup(o) ? 120 : 160, snap(wx) - o.x), h: Math.max(isGroup(o) ? 80 : 100, snap(wy) - o.y) }]]); drag.moved = true;
    requestRender(); return;
  }
  if (drag.kind === "link" || drag.kind === "endpt") {
    if (Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) > 6) drag.moved = true;
    const except = drag.kind === "link" ? null : null;
    const t = nodeUnder(ev.clientX, ev.clientY, except);
    drag.target = t;
    let from;
    if (drag.kind === "link") from = portOf(T(drag.from), drag.side);
    else { const l = S.links.get(drag.id), pts = lastRoutes.get(drag.id); from = drag.end === "a" ? pts[pts.length - 1] : pts[0]; if (!l) return; }
    const tn = t ? T(t) : null;
    drag.ghost = [from, tn ? portOf(tn, nearestSide(tn, wx, wy)) : [wx, wy]];
    requestRender(); return;
  }
  if (drag.kind === "plus") { if (Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) > 6) { const n = T(drag.id); if (n) { drag = { kind: "link", from: drag.id, side: drag.side, sx: drag.sx, sy: drag.sy, moved: true, ghost: [portOf(n, drag.side), [wx, wy]] }; stage.classList.add("linking"); } } }
});
svg.addEventListener("pointerup", (ev) => endDrag(ev));
svg.addEventListener("pointercancel", () => { drag = null; nodesOver = null; stage.classList.remove("panning", "linking"); requestRender(); });
function endDrag(ev) {
  const d = drag; drag = null; stage.classList.remove("panning", "linking"); updateHint();
  if (!d) return;
  const [wx, wy] = toWorld(ev);
  if (d.kind === "pan") { if (!d.moved && d.clickClears && SEL.size) setSel([]); return; }
  if (d.kind === "box") { renderPanel(true); requestRender(); return; }
  if (d.kind === "plus") { if (!d.id) return; const pn = S.nodes.get(d.id); if (stickyFirst() && pn && pn.shape === "sticky") addBeside(d.id, d.side); else addNext(d.id, d.side); return; }
  if (d.kind === "move") {
    nodesOver = null;
    if (!d.moved) { if (!(ev.shiftKey || ev.metaKey) && SEL.size > 1) setSel([d.key]); requestRender(); return; }
    const [dx, dy] = d.d || [0, 0];
    if (!dx && !dy) { requestRender(); return; }
    const ch = d.nIds.map((id) => { const o = d.origN.get(id); return putN(id, { ...o, x: o.x + dx, y: o.y + dy }); }).concat(d.fIds.map((id) => { const o = d.origF.get(id); return putF(id, { ...o, x: o.x + dx, y: o.y + dy }); }));
    apply(growFrames(ch)); return;
  }
  if (d.kind === "resize") { nodesOver = null; if (d.moved) { const n = { ...strip(d.orig) }, last = toWorld(ev); const fin = computeResize(d, last, ev); if (n.shape === "text") fin.fixw = true; apply(growFrames([putN(d.id, { ...n, ...fin })])); } else requestRender(); return; }
  if (d.kind === "fresize") { const f = d.framesOver.get(d.id); d.framesOver = null; if (f) apply([putF(d.id, f)]); else requestRender(); return; }
  if (d.kind === "link") {
    if (!d.moved) { setSel(["n:" + d.from]); return; }
    const t = d.target;
    if (t && t !== d.from) { const tn = T(t); apply([putL(uid("l"), { a: { t: d.from, s: d.side }, b: { t, s: nearestSide(tn, wx, wy) }, arrow: "end" })]); setSel(["n:" + t]); }
    else if (!t) {
      // 何もない所で離した：そこに新しい図形を足してつなぐ
      const A = T(d.from); let shape = A && A.shape !== "decision" && A.shape !== "terminal" && SHAPES[A.shape] && !["sticky", "text", "circle", "icon", "image"].includes(A.shape) ? A.shape : "process";
      if (stickyFirst() && A && A.shape === "sticky") shape = "sticky";
      if (isScreen() && A && ["screen", "modal", "terminal", "decision", "person"].includes(A.shape)) shape = "screen";
      const sh = (A.shape === shape && devSize(shape, A.dev)) || SHAPES[shape], nid = uid("n"), side = OPP[d.side];
      let cx = wx, cy = wy; const v = DIRV[side]; cx -= (v[0] * sh.w) / 2; cy -= (v[1] * sh.h) / 2;
      const link = { a: { t: d.from, s: d.side }, b: { t: nid, s: side }, arrow: "end" };
      if (A && A.shape === "decision") { const outs = [...S.links.values()].filter((l) => l.a.t === d.from).length; if (outs === 0) link.label = "はい"; else if (outs === 1) link.label = "いいえ"; }
      apply([putN(nid, makeNode(shape, cx, cy, shape === A.shape ? { color: A.color, ...(A.dev ? { dev: A.dev } : {}) } : {})), putL(uid("l"), link)]);
      setSel(["n:" + nid]); setTimeout(() => startEdit("n", nid), 30);
    } else requestRender();
    return;
  }
  if (d.kind === "endpt") {
    const t = d.target, l = S.links.get(d.id);
    if (t && l && d.moved) { const tn = T(t); apply([putL(d.id, { ...l, [d.end]: { t, s: nearestSide(tn, wx, wy) } })]); }
    else requestRender();
  }
}
function computeResize(d, [wx, wy], ev) {
  const o = d.orig, c = d.corner; let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
  const px = ev.altKey ? wx : snap(wx), py = ev.altKey ? wy : snap(wy);
  const ico = o.shape === "icon", mw = ico ? 16 : 40, mh = ico ? 16 : 28; // アイコンは小さくもできる
  if (c.includes("w")) x0 = Math.min(px, x1 - mw); else x1 = Math.max(px, x0 + mw);
  if (c.includes("n")) y0 = Math.min(py, y1 - mh); else y1 = Math.max(py, y0 + mh);
  if ((o.shape === "image" || ico) && !ev.shiftKey) { // 画像・アイコン：縦横の比率を保つ（⇧ を押していると自由に）
    const r = o.w / o.h; let w = x1 - x0, h = y1 - y0;
    if (w / h > r) w = h * r; else h = w / r;
    if (c.includes("w")) x0 = x1 - w; else x1 = x0 + w; if (c.includes("n")) y0 = y1 - h; else y1 = y0 + h;
  } else if (o.shape === "circle" || (ev.shiftKey && o.shape !== "image" && !ico)) { const s = Math.max(x1 - x0, y1 - y0); if (c.includes("w")) x0 = x1 - s; else x1 = x0 + s; if (c.includes("n")) y0 = y1 - s; else y1 = y0 + s; }
  return { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
}
// 図形が枠の線にかかったら、枠を広げて包む（同じ操作に入るので ⌘Z 1回で戻る）
function growFrames(changes) {
  const out = changes.slice(), grown = new Map();
  for (const c of changes) {
    if (c.coll !== "nodes" || !c.data) continue;
    const n = c.data;
    for (const [fid, f0] of S.frames) {
      if (!isGroup(f0)) continue; // レーンは広げない（となりのレーンと重なるので、大きさは手で変える）
      if (changes.some((x) => x.coll === "frames" && x.id === fid)) continue;
      const f = grown.get(fid) || f0;
      if (!insideFrame(n, f)) continue;
      const pad = isGroup(f) ? 20 : 24, head = isGroup(f) ? 30 : 44;
      const x0 = Math.min(f.x, n.x - (isGroup(f) || f.dir === "v" ? pad : pad + head)), y0 = Math.min(f.y, n.y - (isGroup(f) ? head : f.dir === "v" ? pad + head : pad));
      const x1 = Math.max(f.x + f.w, n.x + n.w + pad), y1 = Math.max(f.y + f.h, n.y + n.h + pad);
      if (x0 !== f.x || y0 !== f.y || x1 !== f.x + f.w || y1 !== f.y + f.h) grown.set(fid, { ...f, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }
  for (const [fid, f] of grown) out.push(putF(fid, f));
  return out;
}
svg.addEventListener("dblclick", (ev) => {
  if (!canWrite) return;
  // 1回目のクリックで選ぶと描き直すので、ev.target は消えていることがある → 今その場所にあるもので決める
  const h = hitInfo(ROOT.elementFromPoint(ev.clientX, ev.clientY));
  if (h.t === "node") return startEdit("n", h.id);
  if (h.t === "link") { setSel(["l:" + h.id]); return startEdit("l", h.id); }
  if (h.t === "frame") { setSel(["f:" + h.id]); return startEdit("f", h.id); }
  if (h.t === "bg") { const [wx, wy] = toWorld(ev); addShapeAt(KINDS[kind()].dbl, wx, wy); }
});
svg.addEventListener("contextmenu", (ev) => ev.preventDefault());

/* ---------- キーボード ---------- */
let CLIP = null, pasteN = 0, clipArmed = false, pasteFallback = 0;
function deleteSel() {
  if (!canWrite || !SEL.size) return;
  const nIds = new Set(selIds("n")), ch = [];
  for (const id of nIds) ch.push(putN(id, null));
  for (const [lid, l] of S.links) if (SEL.has("l:" + lid) || nIds.has(l.a.t) || nIds.has(l.b.t)) ch.push(putL(lid, null));
  for (const id of selIds("f")) ch.push(putF(id, null));
  setSel([]); apply(ch);
}
function copySel(cut) {
  const nIds = new Set(selIds("n")); if (!nIds.size && !selIds("f").length) return;
  CLIP = { nodes: [...nIds].map((id) => [id, clone(S.nodes.get(id))]), links: [...S.links].filter(([, l]) => nIds.has(l.a.t) && nIds.has(l.b.t)).map(([id, l]) => [id, clone(l)]), frames: selIds("f").map((id) => [id, clone(S.frames.get(id))]) };
  // ほかのアプリに貼ったときは、図形の文字になる。この画面に貼り戻したときは、mark で「この画面でコピーした物」と分かる
  CLIP.mark = uid("clip"); CLIP.text = [...nIds].map((id) => String((S.nodes.get(id) || {}).text || "").trim()).filter(Boolean).join("\n");
  pasteN = 0;
  if (cut) deleteSel();
}
function paste() {
  if (!CLIP || !canWrite) return;
  pasteN++; const off = 32 * pasteN, map = new Map(), ch = [], keys = [];
  const codes = [];
  for (const [id, n] of CLIP.nodes) {
    const nid = uid("n"), d = { ...n, x: n.x + off, y: n.y + off };
    if (me && me.id) d.by = me.id; // 貼った人が書いた付箋になる
    if (d.code && isScreen()) { d.code = nextCode(codes); codes.push(d.code); } // 画面ID は重ならないように振り直す
    map.set(id, nid); ch.push(putN(nid, d)); keys.push("n:" + nid);
  }
  for (const [, l] of CLIP.links) ch.push(putL(uid("l"), { ...l, a: { ...l.a, t: map.get(l.a.t) }, b: { ...l.b, t: map.get(l.b.t) } }));
  for (const [, f] of CLIP.frames) { const fid = uid("f"); ch.push(putF(fid, { ...f, x: f.x + off, y: f.y + off })); keys.push("f:" + fid); }
  apply(ch); setSel(keys);
}
function nudgeSel(dx, dy) {
  if (!canWrite) return;
  const ch = selIds("n").map((id) => { const n = S.nodes.get(id); return putN(id, { ...n, x: n.x + dx, y: n.y + dy }); }).concat(selIds("f").map((id) => { const f = S.frames.get(id); return putF(id, { ...f, x: f.x + dx, y: f.y + dy }); }));
  if (ch.length) apply(ch);
}
document.addEventListener("keydown", (ev) => {
  if (window.__view && window.__view !== APP_VIEW) return; // 1つのページに ER図とフローチャートがあるとき、表に出ていない方は反応しない
  const ae = ROOT.activeElement || (ROOT === document ? null : document.activeElement);
  const tag = ae && ae.tagName;
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(tag || "") || (ae && ae.isContentEditable);
  if (typing) return;
  const mod = ev.metaKey || ev.ctrlKey;
  if (ev.key === " " && !spaceDown) { spaceDown = true; stage.classList.add("panning"); ev.preventDefault(); return; }
  if (mod && (ev.key === "z" || ev.key === "Z")) { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
  if (mod && (ev.key === "y" || ev.key === "Y")) { ev.preventDefault(); redo(); return; }
  // ⌘C・⌘X・⌘V：ここでは止めない（このあとブラウザが copy・cut・paste を出すので、そこで受ける。下の「貼り付け」）
  if (mod && (ev.key === "c" || ev.key === "C")) { const was = CLIP; copySel(false); clipArmed = CLIP !== was; return; }
  if (mod && (ev.key === "x" || ev.key === "X")) { const was = CLIP; copySel(true); clipArmed = CLIP !== was; return; }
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
document.addEventListener("keyup", (ev) => { if (window.__view && window.__view !== APP_VIEW) return; if (ev.key === " ") { spaceDown = false; if (!drag || drag.kind !== "pan") stage.classList.remove("panning"); } });
window.addEventListener("blur", () => { spaceDown = false; stage.classList.remove("panning"); });

function updateHint() {
  const h = $("hint"); if (!h) return;
  if (cmMode) return;
  h.textContent = drag && drag.kind === "link" ? "つなぎたい図形の上で離す／何もない所で離すと新しい図形" : "";
}

/*@@PART3@@*/

/* ---------- 貼り付け（ほかのアプリの画像・文字も） ----------
   ⌘V：この画面でコピーした図形があり、クリップボードの中身がそれのままなら、今までどおり図形を貼る。
       画像なら画像を置く（フロー系の画面。保存先は /api/b/<id>/img）。文字なら、その文字で付箋を1枚作る。置く場所はマウスの位置
   画像のファイルを図の上にドラッグしても置ける */
const CLIP_TYPE = "application/x-tunagu";
let ptrWorld = null; // マウスがいる図の上の位置（図の外に出たら null）
stage.addEventListener("pointermove", (ev) => { ptrWorld = toWorld(ev); }, true); // 付箋のバーなどの上でも、その下の図の位置
stage.addEventListener("pointerleave", () => { ptrWorld = null; });
const pastePoint = () => ptrWorld || viewCenter();
const typingNow = () => { const ae = ROOT.activeElement || (ROOT === document ? null : document.activeElement); return !!ae && (/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) || ae.isContentEditable); };
const myView = () => !(window.__view && window.__view !== APP_VIEW);
document.addEventListener("copy", (ev) => onCopy(ev, false));
document.addEventListener("cut", (ev) => onCopy(ev, true));
function onCopy(ev) {
  if (!myView() || typingNow() || !clipArmed || !CLIP) return;
  clipArmed = false;
  try { if (CLIP.text) ev.clipboardData.setData("text/plain", CLIP.text); ev.clipboardData.setData(CLIP_TYPE, CLIP.mark); ev.preventDefault(); } catch (_) {}
}
document.addEventListener("paste", (ev) => {
  if (!myView() || typingNow()) return;
  clearTimeout(pasteFallback);
  const cd = ev.clipboardData; if (!cd) return;
  ev.preventDefault();
  const files = [...(cd.items || [])].filter((i) => i.kind === "file" && /^image\//.test(i.type)).map((i) => i.getAsFile()).filter(Boolean);
  const mark = cd.getData(CLIP_TYPE), txt = cd.getData("text/plain") || "";
  if (CLIP && (mark === CLIP.mark || (txt && txt === CLIP.text))) return paste(); // この画面でコピーした図形
  if (files.length && !txt.trim()) return addImages(files, pastePoint());
  if (txt.trim()) return addTextSticky(txt, pastePoint());
  if (files.length) return addImages(files, pastePoint());
  if (CLIP) paste();
});
// paste が届かないブラウザ（何も選んでいない所の ⌘V を出さないもの）：この画面でコピーした図形があればそれ、なければクリップボードを読む
async function pasteWithoutEvent() {
  if (!myView() || typingNow() || !canWrite) return;
  if (CLIP) return paste();
  if (!navigator.clipboard || !navigator.clipboard.read) return;
  try {
    const items = await navigator.clipboard.read(), at = pastePoint();
    for (const it of items) {
      const im = it.types.find((t) => /^image\//.test(t)); if (im) { const b = await it.getType(im); return addImages([new File([b], "貼り付けた画像", { type: im })], at); }
      if (it.types.includes("text/plain")) { const t = await (await it.getType("text/plain")).text(); if (t.trim()) return addTextSticky(t, at); }
    }
  } catch (_) {}
}
// テキスト（Figma のような文字だけの物）：幅は文字に合わせる（角で幅を変えたら fixw。そのあとは幅のまま、高さだけ合わせる）
const TEXT_MAXW = 640;
function fitText(d) {
  const fs = d.fs || 13.5, wt = d.bold ? 700 : 500, ib = FK.innerBox("text", 200, 200), padX = 200 - ib.w, padY = 200 - ib.h;
  if (!d.fixw) { const one = Math.max(0, ...String(d.text || "").split("\n").map((l) => FK.textWidth(l, fs, wt))); d.w = Math.max(40, Math.min(TEXT_MAXW, Math.ceil(one + padX + 6))); }
  const lines = FK.wrap(d.text || " ", d.w - padX, fs, wt).length; d.h = Math.max(28, Math.ceil(lines * fs * FK.LINE_H + padY + 2));
  return d;
}
// 文字 → テキスト1つ（背景なし。あとで背景の色・文字の色・大きさを変えられる）
function addTextSticky(text, [cx, cy]) {
  if (!canWrite) return;
  const t = String(text).replace(/\r\n?/g, "\n").replace(/\s+$/, "").slice(0, 5000);
  const id = uid("n"), d = fitText(makeNode("text", cx, cy, { text: t }));
  d.x = snap(cx - d.w / 2); d.y = snap(cy - d.h / 2);
  if (!ptrWorld) { const [x, y] = freeSpot(d.x, d.y, d.w, d.h, 24, 24); d.x = x; d.y = y; } // マウスの位置に貼るときは、重なってもその場所に（画面のまん中のときだけ、空いた所へ）
  apply([putN(id, d)]); setSel(["n:" + id]);
  setStatus("idle", "貼った文字でテキストを作りました（背景・文字の色・大きさは上のバーから）");
}
// 画像 → 縮めて保存して、図に置く（いくつかなら横に並べる）
const IMG_MAXD = 2000, IMG_SEND_MAX = 4.5 * 1024 * 1024;
// アイコンの窓（src/kit/icons.ts）。replaceId があれば、そのアイコンを替える（大きさの高さはそのまま、幅は比率で）
function openIconPicker(replaceId) {
  if (!canWrite) return;
  if (!window.IconKit) { setStatus("err", "アイコンの窓が使えません（ページを開き直してください）"); return; }
  const old = replaceId ? S.nodes.get(replaceId) : null;
  window.IconKit.open({ title: old ? "別のアイコンに替える" : "アイコンを探して置く", root: ROOT, onPick: (ic) => {
    const r = ic.w / ic.h || 1, data = { svg: ic.svg, vb: ic.vb, src: ic.src, lic: ic.lic, set: ic.set, mono: ic.mono };
    if (old) {
      const o = S.nodes.get(replaceId); if (!o) return;
      const h = o.h, w = Math.max(16, Math.round(h * r)), d = { ...strip(o), ...data, x: Math.round(o.x + (o.w - w) / 2), w, h };
      if (!ic.mono) delete d.ink; else if (!d.ink) d.ink = "dark";
      apply([putN(replaceId, d)]); setSel(["n:" + replaceId]); return;
    }
    const h = 64, w = Math.max(16, Math.round(h * r)), [cx, cy] = viewCenter();
    const d = { shape: "icon", text: "", ...data, x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, color: "white" };
    if (ic.mono) d.ink = "dark";
    if (me && me.id) d.by = me.id;
    const [x, y] = freeSpot(d.x, d.y, d.w, d.h, 24, 24); d.x = x; d.y = y;
    const id = uid("n"); apply([putN(id, d)]); setSel(["n:" + id]);
  } });
}
async function shrinkImage(file) {
  const bmp = await createImageBitmap(file);
  let w = bmp.width, h = bmp.height;
  const keep = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) && w <= IMG_MAXD && h <= IMG_MAXD && file.size <= (file.type === "image/gif" ? IMG_SEND_MAX : 1.5 * 1024 * 1024);
  if (keep) { if (bmp.close) bmp.close(); return { blob: file, w, h }; } // 小さいものはそのまま（GIF の動きも残す）
  const k = Math.min(1, IMG_MAXD / Math.max(w, h)); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.drawImage(bmp, 0, 0, w, h); if (bmp.close) bmp.close();
  const enc = (type, q) => new Promise((res) => c.toBlob(res, type, q));
  let blob = await enc("image/webp", 0.86);
  if (!blob || blob.type !== "image/webp") blob = file.type === "image/png" ? await enc("image/png") : null; // WebP にできないブラウザ：PNG は PNG のまま
  if (!blob || blob.size > IMG_SEND_MAX) { x.globalCompositeOperation = "destination-over"; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); blob = await enc("image/jpeg", 0.85); }
  if (blob && blob.size > IMG_SEND_MAX) blob = await enc("image/jpeg", 0.7);
  return { blob, w, h };
}
async function addImages(files, [cx, cy], atPtr = !!ptrWorld) {
  if (!canWrite) return;
  if (!IMGS || !IMGS.upload) { setStatus("err", "この画面では画像を置けません"); return; }
  const list = [...files].filter((f) => f && /^image\/(png|jpeg|webp|gif)$/.test(f.type)).slice(0, 12);
  if (!list.length) { setStatus("err", "置ける画像は PNG・JPEG・WebP・GIF です"); return; }
  setStatus("saving", list.length > 1 ? `画像を保存しています…（${list.length} 枚）` : "画像を保存しています…");
  const ch = [], keys = []; let nx = null, ny = null, fail = 0; // 2枚目からは、1枚目の右に並べる
  for (const f of list) {
    try {
      const { blob, w: iw, h: ih } = await shrinkImage(f);
      if (!blob || blob.size > IMG_SEND_MAX) throw new Error("画像が大きすぎます");
      const imgId = await IMGS.upload(blob);
      const k = Math.min(1, 480 / iw, 360 / ih), w = Math.max(40, Math.round(iw * k)), h = Math.max(28, Math.round(ih * k)); // 図の上では大きくても 480×360 に
      const id = uid("n"), d = { shape: "image", img: imgId, iw, ih, text: "", x: nx === null ? snap(cx - w / 2) : nx, y: ny === null ? snap(cy - h / 2) : ny, w, h, color: "white" };
      if (f.name && f.name !== "image.png" && f.name !== "貼り付けた画像") d.name = String(f.name).slice(0, 120);
      if (me && me.id) d.by = me.id;
      if (!keys.length) { if (!atPtr) { const [fx, fy] = freeSpot(d.x, d.y, w, h, 24, 24); d.x = fx; d.y = fy; } ny = d.y; } // マウスの位置なら、重なってもその場所に
      nx = snap(d.x + w + 24); ch.push(putN(id, d)); keys.push("n:" + id);
    } catch (e) { fail++; console.error(e); }
  }
  if (ch.length) { apply(ch); setSel(keys); }
  setStatus(fail ? "err" : "idle", fail ? `置けなかった画像があります（${fail} 枚）` : ch.length > 1 ? `画像を ${ch.length} 枚置きました` : "画像を置きました");
}
// 画像のファイルを図の上にドラッグ
stage.addEventListener("dragover", (ev) => { if (!canWrite || !ev.dataTransfer || ![...ev.dataTransfer.types].includes("Files")) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; stage.classList.add("dropping"); });
stage.addEventListener("dragleave", (ev) => { if (ev.target === stage || !stage.contains(ev.relatedTarget)) stage.classList.remove("dropping"); });
stage.addEventListener("drop", (ev) => {
  stage.classList.remove("dropping");
  if (!canWrite || !ev.dataTransfer || !ev.dataTransfer.files.length) return;
  ev.preventDefault();
  const files = [...ev.dataTransfer.files].filter((f) => /^image\//.test(f.type));
  if (files.length) addImages(files, toWorld(ev), true); else setStatus("err", "置けるのは画像のファイルだけです");
});

/* ---------- 重なりの順番（前へ・後ろへ） ----------
   図形の z（数）が大きいほど前。z のない図形は 0 で、同じ z どうしは置いた順。
   最前面・最背面：選んだ図形をまとめて、いちばん前・いちばん後ろへ（選んだ物どうしの順番は保つ）
   前へ・後ろへ：選んだ図形と重なっている図形のうち、すぐ前（後ろ）にある物の1つ前（後ろ）へ */
const zOf = (n) => (n && num(n.z) ? n.z : 0);
function maxZ() { let m = -Infinity, any = false; for (const n of S.nodes.values()) if (num(n.z)) { any = true; m = Math.max(m, n.z); } return any ? Math.max(m, 0) : -Infinity; }
// 描く順（後ろから前へ）
function nodeOrder() { const ids = [...S.nodes.keys()], at = new Map(ids.map((id, i) => [id, i])); return ids.sort((a, b) => zOf(S.nodes.get(a)) - zOf(S.nodes.get(b)) || at.get(a) - at.get(b)); }
const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function reorder(op) {
  if (!canWrite) return;
  const ids = selIds("n"); if (!ids.length) return;
  const order = nodeOrder(), pos = new Map(order.map((id, i) => [id, i])), picked = new Set(ids);
  const mine = ids.slice().sort((a, b) => pos.get(a) - pos.get(b)); // 選んだ物の今の順（後ろから）
  const zs = order.map((id) => zOf(S.nodes.get(id))), ch = [];
  const put = (id, z) => { const n = S.nodes.get(id); if (n && n.z !== z) ch.push(putN(id, { ...n, z })); };
  if (op === "front") { let z = Math.max(0, ...zs); for (const id of mine) put(id, ++z); }
  else if (op === "back") { let z = Math.min(0, ...zs) - mine.length; for (const id of mine) put(id, z++); }
  else {
    const fwd = op === "forward";
    for (const id of fwd ? mine.slice().reverse() : mine) {
      const n = S.nodes.get(id), i = pos.get(id);
      // 重なっている、選んでいない図形のうち、すぐ前（後ろ）のもの
      let j = -1; for (let k = fwd ? i + 1 : i - 1; fwd ? k < order.length : k >= 0; k += fwd ? 1 : -1) { const o = S.nodes.get(order[k]); if (!picked.has(order[k]) && overlaps(n, o)) { j = k; break; } }
      if (j < 0) continue;
      const zj = zOf(S.nodes.get(order[j])), nb = order[j + (fwd ? 1 : -1)], zn = nb !== undefined ? zOf(S.nodes.get(nb)) : zj + (fwd ? 2 : -2);
      put(id, zn !== zj ? (zj + zn) / 2 : zj + (fwd ? 0.5 : -0.5));
    }
  }
  if (ch.length) { apply(ch); setStatus("idle", { front: "いちばん前にしました", back: "いちばん後ろにしました", forward: "1つ前にしました", backward: "1つ後ろにしました" }[op]); }
  else setStatus("idle", op === "forward" || op === "front" ? "これより前に重なっている物はありません" : "これより後ろに重なっている物はありません");
}

// コピー・貼り付け（ほかのアプリの画像・文字も）・画像のドロップ
import { APP_VIEW, FK, ROOT, S, ST, stage, uid } from "./core";
import { setSel } from "./select";
import { toWorld, viewCenter } from "./view";
import { apply, putN, setStatus, strip } from "./save";
import { freeSpot, makeNode, snap } from "./add";
import { paste, pasteFallback } from "./keys";
import { me } from "./collab";

// ---------- 貼り付け（ほかのアプリの画像・文字も） ----------
// ⌘V：この画面でコピーした図形があり、クリップボードの中身がそれのままなら、今までどおり図形を貼る。
// 画像なら画像を置く（フロー系の画面。保存先は /api/b/<id>/img）。文字なら、その文字で付箋を1枚作る。置く場所はマウスの位置
// 画像のファイルを図の上にドラッグしても置ける
export const CLIP_TYPE = "application/x-tunagu";
export let ptrWorld = null; // マウスがいる図の上の位置（図の外に出たら null）
export const pastePoint = () => ptrWorld || viewCenter();
export const typingNow = () => { const ae = ROOT.activeElement || (ROOT === document ? null : document.activeElement); return !!ae && (/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) || (ae as HTMLElement).isContentEditable); };
export const myView = () => !(window.__view && window.__view !== APP_VIEW);
export function onCopy(ev?, _cut?) { // _cut：呼ぶ側が渡す（中では使わない）
  if (!myView() || typingNow() || !ST.clipArmed || !ST.CLIP) return;
  ST.clipArmed = false;
  try { if (ST.CLIP.text) ev.clipboardData.setData("text/plain", ST.CLIP.text); ev.clipboardData.setData(CLIP_TYPE, ST.CLIP.mark); ev.preventDefault(); } catch (_) {}
}
// paste が届かないブラウザ（何も選んでいない所の ⌘V を出さないもの）：この画面でコピーした図形があればそれ、なければクリップボードを読む
export async function pasteWithoutEvent() {
  if (!myView() || typingNow() || !ST.canWrite) return;
  if (ST.CLIP) return paste();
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
export const TEXT_MAXW = 640;
export function fitText(d?) {
  const fs = d.fs || 13.5, wt = d.bold ? 700 : 500, ib = FK.innerBox("text", 200, 200), padX = 200 - ib.w, padY = 200 - ib.h;
  if (!d.fixw) { const one = Math.max(0, ...String(d.text || "").split("\n").map((l) => FK.textWidth(l, fs, wt))); d.w = Math.max(40, Math.min(TEXT_MAXW, Math.ceil(one + padX + 6))); }
  const lines = FK.wrap(d.text || " ", d.w - padX, fs, wt).length; d.h = Math.max(28, Math.ceil(lines * fs * FK.LINE_H + padY + 2));
  return d;
}
// 文字 → テキスト1つ（背景なし。あとで背景の色・文字の色・大きさを変えられる）
export function addTextSticky(text, [cx, cy]: any) {
  if (!ST.canWrite) return;
  const t = String(text).replace(/\r\n?/g, "\n").replace(/\s+$/, "").slice(0, 5000);
  const id = uid("n"), d = fitText(makeNode("text", cx, cy, { text: t }));
  d.x = snap(cx - d.w / 2); d.y = snap(cy - d.h / 2);
  if (!ptrWorld) { const [x, y] = freeSpot(d.x, d.y, d.w, d.h, 24, 24); d.x = x; d.y = y; } // マウスの位置に貼るときは、重なってもその場所に（画面のまん中のときだけ、空いた所へ）
  apply([putN(id, d)]); setSel(["n:" + id]);
  setStatus("idle", "貼った文字でテキストを作りました（背景・文字の色・大きさは上のバーから）");
}
// 画像 → 縮めて保存して、図に置く（いくつかなら横に並べる）
export const IMG_MAXD = 2000, IMG_SEND_MAX = 4.5 * 1024 * 1024;
// アイコンの窓（src/kit/icons.ts）。replaceId があれば、そのアイコンを替える（大きさの高さはそのまま、幅は比率で）
export function openIconPicker(replaceId?) {
  if (!ST.canWrite) return;
  if (!window.IconKit) { setStatus("err", "アイコンの窓が使えません（ページを開き直してください）"); return; }
  const old = replaceId ? S.nodes.get(replaceId) : null;
  window.IconKit.open({ title: old ? "別のアイコンに替える" : "アイコンを探して置く", root: ROOT, onPick: (ic?) => {
    const r = ic.w / ic.h || 1, data = { svg: ic.svg, vb: ic.vb, src: ic.src, lic: ic.lic, set: ic.set, mono: ic.mono };
    if (old) {
      const o = S.nodes.get(replaceId); if (!o) return;
      const h = o.h, w = Math.max(16, Math.round(h * r)), d: any = { ...strip(o), ...data, x: Math.round(o.x + (o.w - w) / 2), w, h };
      if (!ic.mono) delete d.ink; else if (!d.ink) d.ink = "dark";
      apply([putN(replaceId, d)]); setSel(["n:" + replaceId]); return;
    }
    const h = 64, w = Math.max(16, Math.round(h * r)), [cx, cy] = viewCenter();
    const d: any = { shape: "icon", text: "", ...data, x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, color: "white" };
    if (ic.mono) d.ink = "dark";
    if (me && me.id) d.by = me.id;
    const [x, y] = freeSpot(d.x, d.y, d.w, d.h, 24, 24); d.x = x; d.y = y;
    const id = uid("n"); apply([putN(id, d)]); setSel(["n:" + id]);
  } });
}
export async function shrinkImage(file?) {
  const bmp = await createImageBitmap(file);
  let w = bmp.width, h = bmp.height;
  const keep = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) && w <= IMG_MAXD && h <= IMG_MAXD && file.size <= (file.type === "image/gif" ? IMG_SEND_MAX : 1.5 * 1024 * 1024);
  if (keep) { if (bmp.close) bmp.close(); return { blob: file, w, h }; } // 小さいものはそのまま（GIF の動きも残す）
  const k = Math.min(1, IMG_MAXD / Math.max(w, h)); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.drawImage(bmp, 0, 0, w, h); if (bmp.close) bmp.close();
  const enc = (type?, q?) => new Promise<Blob | null>((res) => c.toBlob(res, type, q));
  let blob = await enc("image/webp", 0.86);
  if (!blob || blob.type !== "image/webp") blob = file.type === "image/png" ? await enc("image/png") : null; // WebP にできないブラウザ：PNG は PNG のまま
  if (!blob || blob.size > IMG_SEND_MAX) { x.globalCompositeOperation = "destination-over"; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); blob = await enc("image/jpeg", 0.85); }
  if (blob && blob.size > IMG_SEND_MAX) blob = await enc("image/jpeg", 0.7);
  return { blob, w, h };
}
export async function addImages(files, [cx, cy]: any, atPtr = !!ptrWorld) {
  if (!ST.canWrite) return;
  if (!ST.IMGS || !ST.IMGS.upload) { setStatus("err", "この画面では画像を置けません"); return; }
  const list: any[] = [...files].filter((f) => f && /^image\/(png|jpeg|webp|gif)$/.test(f.type)).slice(0, 12);
  if (!list.length) { setStatus("err", "置ける画像は PNG・JPEG・WebP・GIF です"); return; }
  setStatus("saving", list.length > 1 ? `画像を保存しています…（${list.length} 枚）` : "画像を保存しています…");
  const ch = [], keys = []; let nx = null, ny = null, fail = 0; // 2枚目からは、1枚目の右に並べる
  for (const f of list) {
    try {
      const { blob, w: iw, h: ih } = await shrinkImage(f);
      if (!blob || blob.size > IMG_SEND_MAX) throw new Error("画像が大きすぎます");
      const imgId = await ST.IMGS.upload(blob);
      const k = Math.min(1, 480 / iw, 360 / ih), w = Math.max(40, Math.round(iw * k)), h = Math.max(28, Math.round(ih * k)); // 図の上では大きくても 480×360 に
      const id = uid("n"), d: any = { shape: "image", img: imgId, iw, ih, text: "", x: nx === null ? snap(cx - w / 2) : nx, y: ny === null ? snap(cy - h / 2) : ny, w, h, color: "white" };
      if (f.name && f.name !== "image.png" && f.name !== "貼り付けた画像") d.name = String(f.name).slice(0, 120);
      if (me && me.id) d.by = me.id;
      if (!keys.length) { if (!atPtr) { const [fx, fy] = freeSpot(d.x, d.y, w, h, 24, 24); d.x = fx; d.y = fy; } ny = d.y; } // マウスの位置なら、重なってもその場所に
      nx = snap(d.x + w + 24); ch.push(putN(id, d)); keys.push("n:" + id);
    } catch (e) { fail++; console.error(e); }
  }
  if (ch.length) { apply(ch); setSel(keys); }
  setStatus(fail ? "err" : "idle", fail ? `置けなかった画像があります（${fail} 枚）` : ch.length > 1 ? `画像を ${ch.length} 枚置きました` : "画像を置きました");
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  stage.addEventListener("pointermove", (ev) => { ptrWorld = toWorld(ev); }, true); // 付箋のバーなどの上でも、その下の図の位置
  stage.addEventListener("pointerleave", () => { ptrWorld = null; });
  document.addEventListener("copy", (ev) => onCopy(ev, false));
  document.addEventListener("cut", (ev) => onCopy(ev, true));
  document.addEventListener("paste", (ev) => {
    if (!myView() || typingNow()) return;
    clearTimeout(pasteFallback);
    const cd = ev.clipboardData; if (!cd) return;
    ev.preventDefault();
    const files = [...(cd.items || [])].filter((i) => i.kind === "file" && /^image\//.test(i.type)).map((i) => i.getAsFile()).filter(Boolean);
    const mark = cd.getData(CLIP_TYPE), txt = cd.getData("text/plain") || "";
    if (ST.CLIP && (mark === ST.CLIP.mark || (txt && txt === ST.CLIP.text))) return paste(); // この画面でコピーした図形
    if (files.length && !txt.trim()) return addImages(files, pastePoint());
    if (txt.trim()) return addTextSticky(txt, pastePoint());
    if (files.length) return addImages(files, pastePoint());
    if (ST.CLIP) paste();
  });
  // 画像のファイルを図の上にドラッグ
  stage.addEventListener("dragover", (ev) => { if (!ST.canWrite || !ev.dataTransfer || ![...ev.dataTransfer.types].includes("Files")) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; stage.classList.add("dropping"); });
  stage.addEventListener("dragleave", (ev) => { if (ev.target === stage || !stage.contains(ev.relatedTarget)) stage.classList.remove("dropping"); });
  stage.addEventListener("drop", (ev) => {
    stage.classList.remove("dropping");
    if (!ST.canWrite || !ev.dataTransfer || !ev.dataTransfer.files.length) return;
    ev.preventDefault();
    const files = [...ev.dataTransfer.files].filter((f) => /^image\//.test(f.type));
    if (files.length) addImages(files, toWorld(ev), true); else setStatus("err", "置けるのは画像のファイルだけです");
  });
}

// 画像（PNG・SVG）で書き出す
import { NS, SEL, ST, gE, gF, gL, gN, svg } from "./core";
import { render, requestRender } from "./render";
import { contentBounds } from "./view";
import { setStatus } from "./save";
import { pageTitle } from "./panel";

// ---------- 画像で書き出す ----------
// 図に置いた画像は、URL のままだと書き出したファイルで見えないので、中身（data: URL）にする
export const imgData = new Map();
export async function inlineImages(root?) {
  for (const im of root.querySelectorAll("image.pic")) {
    const href = im.getAttribute("href"), key = im.getAttribute("data-img") || href;
    try {
      if (!imgData.has(key)) { const bl = await (await fetch(href)).blob(); imgData.set(key, await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(bl); })); }
      im.setAttribute("href", imgData.get(key));
    } catch (_) {}
  }
}
export async function exportImage(type?) {
  const b = contentBounds(); if (!b) return;
  const keep = new Set(SEL), ed = ST.editing; SEL.clear(); ST.sel = null; ST.editing = null; render();
  const pad = 32, W = Math.ceil(b.w + pad * 2), H = Math.ceil(b.h + pad * 2);
  const out = document.createElementNS(NS, "svg");
  out.setAttribute("xmlns", NS); out.setAttribute("width", W as any); out.setAttribute("height", H as any); out.setAttribute("viewBox", `${b.x - pad} ${b.y - pad} ${W} ${H}`);
  out.innerHTML = `<style>text{font-family:"Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif}</style>` + svg.querySelector("defs").outerHTML + `<rect x="${b.x - pad}" y="${b.y - pad}" width="${W}" height="${H}" fill="#ffffff"/>`;
  for (const g of [gF, gE, gN, gL]) out.appendChild(g.cloneNode(true));
  out.querySelectorAll<HTMLElement>(".port, .hit, .border, .vote.zero, .ref-badge").forEach((n) => n.remove());
  SEL.clear(); keep.forEach((k) => SEL.add(k)); ST.sel = SEL.size ? { size: SEL.size } : null; ST.editing = ed; requestRender();
  await inlineImages(out);
  const text = new XMLSerializer().serializeToString(out), name = (pageTitle() || "flowchart").replace(/[\\/:*?"<>|]/g, "_");
  const dl = (blob?, ext?) => { if (window.__flowSave) return window.__flowSave(`${name}.${ext}`, blob); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name}.${ext}`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  if (type === "svg") return dl(new Blob([text], { type: "image/svg+xml" }), "svg");
  const img = new Image(), scale = 2;
  img.onload = () => { const c = document.createElement("canvas"); c.width = W * scale; c.height = H * scale; const x = c.getContext("2d"); x.scale(scale, scale); x.drawImage(img, 0, 0); c.toBlob((bl) => bl && dl(bl, "png"), "image/png"); };
  img.onerror = () => setStatus("err", "画像にできませんでした");
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text);
}

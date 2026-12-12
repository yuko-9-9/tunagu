// 右の欄（形は Panel.svelte・PanelOverview.svelte。ここは何を出すかと、出したあとの動き）・使い方の絵・Mermaid・テンプレ・投票・画面一覧
import { flushSync } from "svelte";
import { FUI, FA } from "../ui.svelte";
import { F, FK, ICONS, ICON_KEYS, KINDS, LINKS, ROOT, S, SEL, SHAPES, ST, T, THEMES, UI, clone, esc, iconSvg, isBoard, isMac, isScreen, kind, loaded, nodeLabel, panel, selIds, selOne, stage, uid } from "./core";
import { setSel } from "./select";
import { STICKY_C, STICKY_NAME, stickyTheme } from "./shapes";
import { ICON_INK, ICON_INKS, canVote, votesOf } from "./render";
import { applyView, contentBounds, fitTo } from "./view";
import { apply, putF, putL, putN, setStatus, strip } from "./save";
import { SCREEN_LIKE, addFrame, devSize, nextCode, snap } from "./add";
import { ICONS_PAL, LANE_ICON, miniShape } from "./palette";
import { insideFrame } from "./pointer";
import { copySel, deleteSel, paste } from "./keys";
import { exportImage } from "./exportimg";
import { setNodeFs } from "./stk";
import { commentListHtml, faceOf, me, nameOf, openCount, wireCommentList } from "./collab";
import { fitText, openIconPicker } from "./paste";
import { reorder } from "./order";

// ---------- 右の欄 ----------
// 形は Svelte（Panel.svelte・PanelOverview.svelte）。ここは何を出すか（ui.svelte.ts の FUI.panel）を決めて、出したあとに操作をつなぐ（wirePanel）
export let panelV = 0;
export function renderPanel(force?) {
  const ae = ROOT.activeElement;
  if (!force && ae && panel.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  if (ae && panel.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) (ae as HTMLElement).blur(); // 選び直しで右の欄が入れかわる前に、書きかけの欄を確定する（入れかえの途中で欄が消えて change が出ると、Svelte が止まる：state_unsafe_mutation）
  const nIds = selIds("n"), lIds = selIds("l"), fIds = selIds("f");
  const base = { ro: !ST.canWrite, board: isBoard(), screen: isScreen() };
  let p;
  if (nIds.length === 1 && SEL.size === 1) {
    const id = nIds[0], n = S.nodes.get(id); if (!n) return;
    const st = n.shape === "sticky", bst = isBoard() && st;
    p = { mode: "node", id, n: clone(n), scr: SCREEN_LIKE.includes(n.shape), refs: LINKS ? LINKS.listHtml(n.refs, ST.canWrite) : null,
      by: st && n.by ? { name: nameOf(n.by), face: faceOf(n.by) } : null, vote: bst ? voteInfo(id) : null };
  } else if (nIds.length > 1 || (nIds.length && SEL.size > 1)) {
    const one = (k?, d?) => { const a = new Set(nIds.map((id) => (S.nodes.get(id) || {})[k] || d)); return a.size === 1 ? [...a][0] : undefined; };
    p = { mode: "multi", count: nIds.length, allSt: nIds.every((id) => (S.nodes.get(id) || {}).shape === "sticky"), align: one("align", "center"), valign: one("valign", "middle") };
  } else if (lIds.length === 1 && SEL.size === 1) {
    const l = S.links.get(lIds[0]); if (!l) return;
    p = { mode: "link", l: clone(l), from: nodeLabel(l.a.t), to: nodeLabel(l.b.t) };
  } else if (fIds.length === 1 && SEL.size === 1) {
    const f = S.frames.get(fIds[0]); if (!f) return;
    p = { mode: "frame", f: clone(f) };
  } else if (SEL.size) p = { mode: "count", count: SEL.size };
  else {
    const tabs = TABS[kind()] || TABS.flow;
    const curTab = tabs.some(([k]) => k === ST.ovTab) ? ST.ovTab : defTab();
    if (loaded.nodes && loaded.frames) ST.ovTab = curTab; // 読み込みが終わってから決める（空に見えている間に決めない）
    const stickies = [...S.nodes.values()].filter((n) => n.shape === "sticky").length, screens = [...S.nodes.values()].filter((n) => SCREEN_LIKE.includes(n.shape)).length;
    const stats = isBoard() ? [[stickies, "付箋"], [validVotes().length, "票"], [S.frames.size, "レーン・箱"]] : isScreen() ? [[screens, "画面"], [S.links.size, "遷移の矢印"], [S.frames.size, "グループ・レーン"]] : [[S.nodes.size, "図形"], [S.links.size, "矢印"], [S.frames.size, "レーン・グループ"]];
    const pane = { help: () => ({ html: helpHtml() }), mm: () => ({ draft: ST.mmDraft, msg: ST.mmMsg, arm: ST.mmArm }), ex: exportInfo, cm: () => ({ html: commentListHtml() }), tpl: () => ({ tpls: Object.entries(FK.TEMPLATES).map(([k, t]) => ({ k, name: t.name, desc: t.desc, svg: tplMini(t) })) }), vote: voteList, scr: screenList }[curTab]();
    p = { mode: "overview", title: pageTitle(), stats, tabs, tab: curTab, cmOpen: openCount() || null, pane };
  }
  FUI.panel = { v: ++panelV, ...base, ...p };
  flushSync(); // 形を出し切ってから、操作をつなぐ
  wirePanel();
}
export const pageTitle = () => { const p = S.meta.get("page"); return (p && p.title) || KINDS[kind()].name; };
// 右の欄のタブ（図の種類ごと）。使い方は「？」だけにして最後に
export const TABS = {
  flow: [["mm", "Mermaid"], ["ex", "書き出す"], ["cm", "コメント"], ["help", ""]],
  board: [["tpl", "テンプレ"], ["vote", "投票"], ["ex", "出力"], ["cm", "コメント"], ["help", ""]],
  screen: [["scr", "画面一覧"], ["mm", "Mermaid"], ["ex", "出力"], ["cm", "コメント"], ["help", ""]],
  free: [["tpl", "テンプレ"], ["mm", "Mermaid"], ["ex", "出力"], ["cm", "コメント"], ["help", ""]],
};
// 最初に開くタブ：空なら作り方（テンプレ・Mermaid）、中身があればコメント（付箋ボードは投票、画面遷移図は画面一覧）
export function defTab() {
  const empty = !S.nodes.size && !S.frames.size, k = kind();
  if (k === "board") return empty ? "tpl" : "vote";
  if (k === "screen") return "scr";
  if (k === "free") return empty ? "tpl" : "cm";
  return empty ? "mm" : "cm";
}
/* 右の欄の「？」：ER図の「記号の見方」のように、絵で見せる（形・矢印・区切り・印）。その下に操作の一覧（helpOps） */
export const HD = (c?, ic?, t?) => `<h3 class="hd" style="--hc:${c}"><svg viewBox="0 0 16 16" aria-hidden="true">${ic}</svg>${t}</h3>`;
export const HD_IC = {
  shapes: '<rect x="1.5" y="2" width="6" height="5" rx="1.2"/><path d="M12 1.8l3 3-3 3-3-3z"/><rect x="1.5" y="9.5" width="6" height="5" rx="2.5"/><path d="M9.2 14.2l2-4.6h3.6l-2 4.6z"/>',
  screen: '<rect x="1" y="2" width="9.5" height="7" rx="1.2"/><path d="M1 4.2h9.5"/><rect x="11.5" y="4" width="3.8" height="7.5" rx="1"/>',
  out: '<circle cx="5" cy="4.2" r="2.2"/><path d="M1.5 12c0-2.1 1.6-3.5 3.5-3.5s3.5 1.4 3.5 3.5"/><path d="M10 12h4.3a1.7 1.7 0 0 0 .2-3.4 2.4 2.4 0 0 0-4.6.6 1.4 1.4 0 0 0 .1 2.8z"/>',
  arrow: '<path d="M1.5 8h11"/><path d="M10 5l3 3-3 3"/>',
  lane: '<rect x="1.5" y="2.5" width="13" height="11" rx="1.2"/><path d="M1.5 8h13M4.5 2.5v11"/>',
  badge: '<circle cx="8" cy="8" r="6"/><path d="M6.4 9.6a1.6 1.6 0 0 0 2.3 0l1.4-1.4a1.6 1.6 0 0 0-2.3-2.3l-.4.4"/>',
  sticky: '<path d="M2 2h12v8.5L10.5 14H2z"/><path d="M14 10.5h-3.5V14"/>',
  vote: '<rect x="1.5" y="5" width="13" height="6.5" rx="3.25"/><circle cx="5" cy="8.25" r="1.3"/>',
  tpl: '<rect x="1.5" y="2" width="4" height="12" rx="1"/><rect x="6" y="2" width="4" height="12" rx="1"/><rect x="10.5" y="2" width="4" height="12" rx="1"/>',
  kind: '<path d="M2 4.5h12M2 8h8M2 11.5h5"/><path d="M11 10l2 2 2-2"/>',
  key: '<rect x="1.5" y="4" width="13" height="8.5" rx="1.6"/><path d="M4 7h1M7 7h1M10 7h1M5 10h6"/>',
};
export const PIC = (inner?) => `<span class="pic">${inner}</span>`;
export const LROW = (pic?, name?, desc?) => `<div class="row">${PIC(pic)}<div><b>${name}</b>${desc ? `<small>${desc}</small>` : ""}</div></div>`;
export const ARR = (o: any = {}) => { const c = "#4a5568", w = o.bold ? 3 : 1.7, hd = o.bold ? 6 : 4.5;
  return `<svg viewBox="0 0 46 30" aria-hidden="true"><path d="M${o.both ? 9 : 4} 15H${o.none ? 42 : 36}" stroke="${c}" stroke-width="${w}" ${o.dash ? 'stroke-dasharray="5 4"' : ""} fill="none"/>${o.none ? "" : `<path d="M42 15l-8-${hd}v${hd * 2}z" fill="${c}"/>`}${o.both ? `<path d="M4 15l8-${hd}v${hd * 2}z" fill="${c}"/>` : ""}${o.label ? `<rect x="10" y="8" width="26" height="14" rx="7" fill="#fff" stroke="#d8d8d1"/><text x="23" y="18.3" font-size="8" text-anchor="middle" fill="#333">文言</text>` : ""}</svg>`; };
export const BADGE = (kindB?) => kindB === "url" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="2" y="7" width="34" height="21" rx="4" fill="#fff" stroke="#3c3c38" stroke-width="1.2"/><circle cx="36" cy="8" r="7" fill="#fff" stroke="#2563eb" stroke-width="1.3"/><g transform="translate(31.5,3.5) scale(.375)" fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linecap="round">${ICONS.link[1]}</g></svg>`
  : kindB === "ref" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="10" y="7" width="34" height="21" rx="4" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><circle cx="10" cy="8" r="7" fill="#fff" stroke="#7d58e6" stroke-width="1.3"/><path d="M8.8,5H6.8V11H12.8V9M9.8,4.6H13V7.8M13,4.6L9.4,8.2" fill="none" stroke="#7d58e6" stroke-width="1.1" stroke-linecap="round"/></svg>`
  : kindB === "code" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="2" y="3" width="42" height="25" rx="4" fill="#fff" stroke="#3c3c38" stroke-width="1.2"/><path d="M6 3h34a4 4 0 0 1 4 4v3H2V7a4 4 0 0 1 4-4z" fill="#ecece7"/><text x="41" y="9.2" font-size="6.5" font-weight="700" text-anchor="end" fill="#1a1a1a">S-01</text></svg>`
  : kindB === "icon" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="3" y="5" width="40" height="20" rx="3" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><circle cx="12" cy="15" r="6" fill="#d3e2ff"/><g transform="translate(8,11) scale(.33)" fill="none" stroke="#1c3f8c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICONS.user[1]}</g><rect x="21" y="13" width="16" height="4" rx="2" fill="#1c3f8c" opacity=".5"/></svg>`
  : kindB === "face" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><path d="M6 2h34v20l-6 6H6z" fill="#fff3a8"/><circle cx="13" cy="20" r="5.5" fill="#fff" stroke="#e2762a" stroke-width="1.2"/><circle cx="13" cy="18.6" r="1.8" fill="#e2762a"/><path d="M9.6 23.2c.9-1.6 2-2.2 3.4-2.2s2.5.6 3.4 2.2" fill="#e2762a"/></svg>`
  : kindB === "vote" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="6.5" fill="#fff" stroke="#c9c9c2"/><circle cx="9" cy="14.5" r="2.4" fill="#2563eb"/><text x="16" y="17.6" font-size="8" font-weight="700" fill="#1f3f8a">3</text><rect x="25" y="8" width="18" height="13" rx="6.5" fill="#2563eb"/><circle cx="31" cy="14.5" r="2.4" fill="#fff"/><text x="38" y="17.6" font-size="8" font-weight="700" fill="#fff">4</text></svg>`
  : kindB === "kind" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="2" y="8" width="42" height="14" rx="5" fill="#eceef2"/><text x="6" y="18" font-size="7" font-weight="700" fill="#33373d">自由 ▾</text><path d="M30 15h10M37 12l3 3-3 3" stroke="#8a8f99" stroke-width="1.2" fill="none"/></svg>` : "";
export const MS = (k?, color?, dev?) => miniShape(k, color, dev);
export const SHAPE_MEAN = { terminal: "流れのはじめと終わり", process: "作業・手順", decision: "はい／いいえで分かれる", data: "データを入れる・出す", document: "紙・PDF・帳票", database: "保存しておく所", subprocess: "別の所で決めた手順", screen: "人が見る画面", delay: "待つ・時間がたつ", prepare: "前もってすること", circle: "離れた所をつなぐ印", person: "だれがするか" };
export const LANES_LEGEND = () => HD("#4a78e0", HD_IC.lane, "区切り") + `<div class="legend">${LROW(LANE_ICON.lane, "レーン（横）", "名前の帯をドラッグすると中の物ごと動く")}${LROW(LANE_ICON.vlane, "レーン（縦）", "担当ごと・段階ごとに分ける")}${LROW(LANE_ICON.group, "グループ", "点線で囲んでまとめる")}</div>`;
export const ARROW_LEGEND = (screen?) => HD("#4a5568", HD_IC.arrow, screen ? "遷移の矢印" : "矢印") + `<div class="legend two">${LROW(ARR(), "実線")}${LROW(ARR({ dash: true }), "点線")}${LROW(ARR({ bold: true }), "太線")}${LROW(ARR({ both: true }), "両向き")}</div>
  <div class="legend">${LROW(ARR({ label: true }), "文言", screen ? "「ログインを押す」など。矢印をダブルクリックで書く" : "矢印をダブルクリックで書く。分岐からは「はい」「いいえ」")}</div><p class="note" style="margin:2px 0 0">線の種類・矢印の向き・つなぐ辺は、矢印をクリック → 右の欄で変えられます。</p>`;
export const ICON_ROW = () => (window.IconKit && window.IconKit.available() ? LROW(ICONS_PAL, "アイコン", "パレットの「アイコンを探す」から。無料のアイコンを置ける") : "");
export const BADGE_LEGEND = (screen?) => HD("#2563eb", HD_IC.badge, "図形の印") + `<div class="legend">${screen ? LROW(BADGE("code"), "画面ID", "置くと S-01 から順に付く。右の欄で直す。「画面一覧」タブで振り直し") : ""}${LROW(BADGE("url"), "リンク", "右の欄の「リンク」に Figma などの URL。押すと開く")}${LROW(BADGE("ref"), "ほかの図へ", "ER図など、ほかの図とつなぐ。押すとその図へ")}${screen ? "" : LROW(BADGE("icon"), "図形のアイコン", "図形をクリック → 右の欄の「アイコン」")}</div>`;
export function helpLegend() {
  const k = kind();
  if (k === "board") {
    const sw = Object.keys(STICKY_C).filter((c) => c !== "white").map((c) => `<span class="sw" style="background:${STICKY_C[c].fill}" title="${esc(STICKY_NAME[c])}"></span>`).join("");
    return HD("#b8860b", HD_IC.sticky, "付箋") + `<div class="stk-sws-help">${sw}</div><p class="note" style="margin:6px 0 0">色に決まりはありません。左のパレットか、付箋を選ぶと出る上のバーの色から選べます（やさしい色・こい色・蛍光）。</p>
      <div class="legend">${LROW(BADGE("face"), "書いた人", "付箋の左下の顔。マウスを乗せると名前")}${LROW(BADGE("vote"), "票", "押すと投票（V）、もう一度で取り消し。自分が入れた票は青")}${ICON_ROW()}</div>`
      + HD("#2e9a68", HD_IC.tpl, "テンプレ") + `<div class="legend">${Object.values(FK.TEMPLATES).map((t) => LROW(tplMini(t), esc(t.name), esc(t.desc))).join("")}</div><p class="note" style="margin:2px 0 0">右の欄の「テンプレ」タブから足せます。</p>`
      + LANES_LEGEND();
  }
  if (k === "screen") {
    return HD("#1c3f8c", HD_IC.screen, "画面") + `<div class="legend">${LROW(MS("screen"), "パソコン")}${LROW(MS("screen", null, "sp"), "スマホ")}${LROW(MS("screen", null, "tb"), "タブレット", "端末は右の欄で切りかえ")}${LROW(MS("modal"), "モーダル・ダイアログ", "画面の上に出る小さな窓（確認・入力）。画面ID も付く")}</div>`
      + HD("#1f9a9c", HD_IC.out, "外とのやりとり") + `<div class="legend">${LROW(MS("person"), "人・利用者", "だれが使うか（会員・管理者など）")}${LROW(MS("cloud"), "外部サービス", "決済・SNS ログイン・ほかのシステム")}${LROW(MS("mail"), "メール・通知", "送るメール・プッシュ通知")}${LROW(MS("document"), "書類・帳票", "出力する PDF・CSV")}${LROW(MS("database"), "データベース", "保存しておく所")}${ICON_ROW()}</div>`
      + HD("#7a5600", HD_IC.shapes, "動き") + `<div class="legend">${["terminal", "process", "decision", "circle"].map((s) => LROW(MS(s), esc(SHAPES[s].label), SHAPE_MEAN[s])).join("")}</div>`
      + ARROW_LEGEND(true) + BADGE_LEGEND(true);
  }
  if (k === "free") {
    const items = [["sticky", "付箋"], ["process", "処理"], ["decision", "分岐"], ["terminal", "開始・終了"], ["database", "データベース"], ["document", "書類・帳票"], ["person", "人・利用者"], ["cloud", "外部サービス"], ["screen", "画面"], ["modal", "モーダル"]];
    return HD("#33373d", HD_IC.shapes, "置ける物") + `<div class="legend two">${items.map(([s, t]) => LROW(MS(s, s === "sticky" ? "yellow" : null), t)).join("")}</div><div class="legend">${LROW(miniShape("text"), "テキスト", "背景なしの文字")}${ICON_ROW()}</div>`
      + HD("#5c6270", HD_IC.kind, "種類を決める") + `<div class="legend">${LROW(BADGE("kind"), "自由ボード ▾", "左上から、フローチャート・付箋ボード・画面遷移図に変えられる（中身はそのまま）")}</div>`
      + ARROW_LEGEND(false) + LANES_LEGEND();
  }
  // フローチャート
  return HD("#7a5600", HD_IC.shapes, "図形の意味") + `<div class="legend">${["terminal", "process", "decision", "data", "document", "database", "subprocess", "screen", "delay", "prepare", "circle", "person"].map((s) => LROW(MS(s), esc(SHAPES[s].label), SHAPE_MEAN[s])).join("")}${ICON_ROW()}</div>`
    + ARROW_LEGEND(false) + LANES_LEGEND() + BADGE_LEGEND(false);
}
export function helpHtml() { return helpLegend() + HD("#4b5563", HD_IC.key, "操作") + helpOps(); }
export function helpOps() {
  const k = (s?) => `<kbd class="k">${s}</kbd>`, mod = isMac ? "⌘" : "Ctrl";
  const other = `<li><b>その他</b><span>${k(mod + "Z")} 元に戻す・${k("⇧" + mod + "Z")} やり直す・${k(mod + "C")}／${k(mod + "V")}／${k(mod + "D")}・${k("Delete")} 消す・${k("C")} コメント</span></li>`;
  const pasteLi = `<li><b>貼り付け</b><span>ほかのアプリでコピーした文字は ${k(mod + "V")} でテキストに（背景・文字の色・大きさは上のバーから）${ST.IMGS === false ? "" : `、画像は ${k(mod + "V")} かファイルをドラッグで置けます`}（マウスの位置）。文字の位置（左・中央・右、上・中央・下）は上のバーか右の欄で</span></li>
    <li><b>重なり</b><span>${k(mod + "]")} 前へ・${k(mod + "[")} 後ろへ・${k("⌥" + mod + "]")} 最前面・${k("⌥" + mod + "[")} 最背面。右の欄の「重なり」でも</span></li>`;
  const view = `<li><b>図を動かす</b><span>何もない所をドラッグ、2本指でスクロール。拡大は ${k(mod)}＋スクロールかピンチ。${k("⇧1")} で全体</span></li>`;
  if (isBoard()) return `<ul class="help">
    <li><b>付箋を置く</b><span>左の色を押すかドラッグ。何もない所をダブルクリックでも置けます</span></li>
    <li><b>続けて書く</b><span>書いている途中に ${k("Tab")} で右、${k("⇧Tab")} で下に同じ色の付箋。付箋を選ぶと出る ＋ でも</span></li>
    <li><b>投票</b><span>付箋の下の ● を押す（${k("V")} でも）。もう一度押すと取り消し。「投票」タブで票の多い順と、ひとりの持ち票</span></li>
    <li><b>テンプレ</b><span>KPT・ふりかえりなどのレーンを「テンプレ」タブから。レーンの名前の帯をドラッグすると中の付箋ごと動きます</span></li>
    <li><b>整える</b><span>上の「整える」で、レーン・箱の中の付箋をすき間なく並べます（票の多い順にも）</span></li>
    <li><b>書いた人</b><span>付箋の左下の顔。マウスを乗せると名前</span></li>
    <li><b>選ぶ</b><span>クリック。${k("⇧")} を押しながらで足す・何もない所を ${k("⇧")}＋ドラッグで囲む。${k(mod + "A")} で全部</span></li>
    ${pasteLi}${view}${other}
  </ul>`;
  if (kind() === "free") return `<ul class="help">
    <li><b>置く</b><span>左のパレットから、付箋・図形・画面・枠・アイコンをなんでも置けます。何もない所をダブルクリックで付箋</span></li>
    <li><b>付箋</b><span>付箋を選ぶと上にバーが出ます（色・書く・消す）。書いている途中の ${k("Tab")} で次の図形</span></li>
    <li><b>つなぐ</b><span>図形にマウスを乗せると出る青い丸から、相手へドラッグ</span></li>
    <li><b>種類を決める</b><span>左上の「自由ボード ▾」から、フローチャート・付箋ボード・画面遷移図に変えられます（中身はそのまま）</span></li>
    ${pasteLi}${view}${other}
  </ul>`;
  if (isScreen()) return `<ul class="help">
    <li><b>画面を置く</b><span>左の「画面」（パソコン・スマホ・タブレット・モーダル）を押すかドラッグ。何もない所をダブルクリックでも置けます</span></li>
    <li><b>外とのやりとり</b><span>人・利用者、外部サービス、メール・通知、書類・帳票、データベースを左の「外とのやりとり」から</span></li>
    <li><b>画面ID</b><span>置くと S-01 から順に付きます（モーダルにも）。右の欄で直せます。「画面一覧」タブで、並び順に振り直せます</span></li>
    <li><b>遷移</b><span>画面にマウスを乗せると出る青い丸から、次の画面へドラッグ。何もない所で離すと新しい画面。矢印には「ログインを押す」のような文言を</span></li>
    <li><b>次の画面</b><span>画面を選ぶと出る ＋（${k("Tab")} で下、${k("⇧Tab")} で右）</span></li>
    <li><b>Figma</b><span>右の欄の「リンク」に Figma の URL を入れると、画面の角にリンクの印が出て、押すと開きます</span></li>
    <li><b>アイコン</b><span>左の「アイコンを探す」から、無料のアイコンを探して置けます</span></li>
    <li><b>文字</b><span>ダブルクリックか ${k("Enter")}。${k("Esc")} か外をクリックで決定</span></li>
    ${pasteLi}${view}${other}
  </ul>`;
  return `<ul class="help">
    <li><b>図形を置く</b><span>左のパレットからクリックかドラッグ。何もない所をダブルクリックでも置けます</span></li>
    <li><b>つなぐ</b><span>図形にマウスを乗せると出る青い丸から、相手の図形へドラッグ。何もない所で離すと、つながった新しい図形ができます</span></li>
    <li><b>次の図形</b><span>図形を選ぶと出る ＋ を押す（${k("Tab")} で下、${k("⇧Tab")} で右）。分岐からは「はい」「いいえ」が付きます</span></li>
    <li><b>文字</b><span>ダブルクリックか ${k("Enter")}。${k("Esc")} か外をクリックで決定</span></li>
    <li><b>選ぶ</b><span>クリック。${k("⇧")} を押しながらで足す・何もない所を ${k("⇧")}＋ドラッグで囲む。${k(mod + "A")} で全部</span></li>
    <li><b>動かす</b><span>ドラッグ（ほかの図形のまん中にそろうとピンクの線）。矢印キーで少しずつ。${k("⌥")} を押すとマス目に合わせない</span></li>
    <li><b>図を動かす</b><span>何もない所をドラッグ、2本指でスクロール。拡大は ${k(mod)}＋スクロールかピンチ。${k("⇧1")} で全体</span></li>
    <li><b>レーン</b><span>パレットの「区切り」から。名前の帯をドラッグすると中の図形ごと動きます</span></li>
    <li><b>整える</b><span>上の「整える」で、矢印のつながりから自動で並べます（レーンがあればレーンに沿って）</span></li>
    ${pasteLi}
    <li><b>その他</b><span>${k(mod + "Z")} 元に戻す・${k("⇧" + mod + "Z")} やり直す・${k(mod + "C")}／${k(mod + "V")}／${k(mod + "D")}・${k("Delete")} 消す・${k("C")} コメント</span></li>
  </ul>`;
}
// 付箋ボード：テンプレ
export function tplMini(t?) {
  if (t.grid) return `<svg viewBox="0 0 54 36" aria-hidden="true">${t.grid.map(([, c], i) => `<rect x="${2 + (i % 2) * 26}" y="${2 + Math.floor(i / 2) * 17}" width="24" height="15" rx="3" fill="${THEMES[c].fill}" stroke="${THEMES[c].stroke}" stroke-width="1" stroke-dasharray="3 2"/>`).join("")}</svg>`;
  const n = t.lanes.length, w = 50 / n;
  return `<svg viewBox="0 0 54 36" aria-hidden="true">${t.lanes.map(([, c], i) => `<rect x="${2 + i * w}" y="2" width="${w}" height="32" fill="${THEMES[c].fill}" stroke="${THEMES[c].stroke}" stroke-width=".8"/><rect x="${2 + i * w}" y="2" width="${w}" height="7" fill="${THEMES[c].soft}"/><rect x="${4 + i * w}" y="12" width="${Math.max(4, w - 8)}" height="6" rx="1" fill="${STICKY_C.yellow.fill}" stroke="#d7b93a" stroke-width=".5"/>`).join("")}</svg>`;
}
export function addTemplate(key?) {
  if (!ST.canWrite) return;
  const b = contentBounds(), x0 = b ? snap(b.x + b.w + 80) : 0, y0 = b ? snap(b.y) : 0;
  const fr = FK.template(key, x0, y0, uid), list = Object.values(fr); if (!list.length) return;
  apply(Object.entries(fr).map(([id, d]) => putF(id, d)));
  const x1 = Math.max(...list.map((f) => f.x + f.w)), y1 = Math.max(...list.map((f) => f.y + f.h));
  fitTo({ x: x0, y: y0 - 14, w: x1 - x0, h: y1 - y0 + 14 }, 40, 1);
}
// 付箋ボード：投票
export const validVotes = () => [...S.votes].filter(([, v]) => (S.nodes.get(v.n) || {}).shape === "sticky");
export const myVoteIds = () => (me && me.id ? validVotes().filter(([, v]) => v.by === me.id).map(([id]) => id) : []);
export const voteMax = () => { const v = S.meta.get("vote"); return v && Number.isInteger(v.max) && v.max > 0 ? v.max : 0; };
export const votesLeft = () => (voteMax() ? Math.max(0, voteMax() - myVoteIds().length) : -1); // -1 は「制限なし」
export function toggleVote(nid?) {
  if (!canVote() || (S.nodes.get(nid) || {}).shape !== "sticky") return;
  const id = nid + "." + me.id;
  if (S.votes.has(id)) apply([{ coll: "votes", id, data: null }], false);
  else {
    if (votesLeft() === 0) { setStatus("err", `持ち票（${voteMax()} 票）を使い切りました。ほかの票を取り消すと投票できます`); return; }
    apply([{ coll: "votes", id, data: { n: nid, by: me.id, at: new Date().toISOString() } }], false);
  }
  renderPanel(true);
}
export function voteInfo(nid?) { // 付箋を1つ選んだとき（付箋ボード）の投票
  const vs = votesOf(nid), mine = !!(canVote() && vs.includes(me.id));
  return { count: vs.length, mine, can: canVote(), left: votesLeft(), voters: vs.map((u) => ({ name: nameOf(u), face: faceOf(u) })) };
}
export function voteList() { // 投票のタブ
  const ranked = [...S.nodes].filter(([, n]) => n.shape === "sticky").map(([id, n]) => [id, n, votesOf(id)]).filter((x) => x[2].length).sort((a, b) => b[2].length - a[2].length || a[1].y - b[1].y);
  return { max: voteMax(), left: votesLeft(), can: canVote(), mine: myVoteIds().length > 0, ranked: ranked.map(([id, n, vs]) => ({ id, fill: stickyTheme(n.color).fill, label: nodeLabel(id), faces: vs.slice(0, 4).map((u) => faceOf(u)), count: vs.length })) };
}
// 画面遷移図：画面一覧
export const natural = (a?, b?) => String(a || "").localeCompare(String(b || ""), "ja", { numeric: true });
export function screenList() { // 画面一覧のタブ
  const list = [...S.nodes].filter(([, n]) => SCREEN_LIKE.includes(n.shape)).sort((a, b) => (a[1].code ? 0 : 1) - (b[1].code ? 0 : 1) || natural(a[1].code, b[1].code) || a[1].y - b[1].y || a[1].x - b[1].x);
  const cnt = (id?, end?) => [...S.links.values()].filter((l) => l[end].t === id).length;
  return { list: list.map(([id, n]) => ({ id, code: n.code || "—", t: String(n.text || "").split("\n")[0].trim() || "（名前なし）", out: cnt(id, "a"), in: cnt(id, "b"), url: !!n.url, sp: n.dev === "sp" })), link: iconSvg("link"), phone: iconSvg("phone") };
}
export function renumberScreens() {
  if (!ST.canWrite) return;
  const list = [...S.nodes].filter(([, n]) => SCREEN_LIKE.includes(n.shape)).map(([id, n]) => ({ id, ...n })).sort((a, b) => Math.round(a.y / 60) - Math.round(b.y / 60) || a.x - b.x);
  const pre = ((list.map((n) => String(n.code || "").match(/^([A-Za-z]+)/)).find(Boolean) || [])[1]) || "S";
  const ch = list.map((n, i) => { const code = pre + "-" + String(i + 1).padStart(2, "0"); return n.code === code ? null : putN(n.id, { ...strip(n), code }); }).filter(Boolean);
  if (ch.length) apply(ch);
}
// その図形のところへ移る（大きさはそのまま、まん中に）
export function goNode(id?) {
  const n = T(id); if (!n) return;
  const r = stage.getBoundingClientRect();
  ST.view.x = (r.width + 100) / 2 - (n.x + n.w / 2) * ST.view.k; ST.view.y = r.height / 2 - (n.y + n.h / 2) * ST.view.k;
  applyView(); setSel(["n:" + id]);
}
// リンクを開く（http・https だけ）
export function openUrl(id?) {
  const n = S.nodes.get(id), u = n && String(n.url || "");
  if (!/^https?:\/\//i.test(u)) return;
  const w = window.open(u, "_blank", "noopener,noreferrer");
  if (!w) setStatus("err", "リンクを開けませんでした（この表示では新しいタブを開けないようです）。右の欄の URL をコピーして開いてください");
}
export function exportInfo() { // 書き出しのタブ（アプリは JSON をサーバーから、設計ボードツールはページで作って保存）
  const bid = (location.pathname.match(/^\/b\/([^/]+)/) || [])[1];
  return { json: bid ? (window.erProfile ? window.erProfile.withAs : (u) => u)("/api/b/" + bid + "/export") : null, save: !!window.__flowSave };
}
export function wirePanel() {
  const one = selOne(), nIds = selIds("n");
  const q = (s?) => panel.querySelector(s), qa = (s?) => panel.querySelectorAll(s);
  const ohp = q("#open-help-pic"); if (ohp) ohp.onclick = () => window.HelpKit.open("kind"); // 使い方（絵つき）
  const editNodes = (fn?) => { if (!ST.canWrite) return; const ch = nIds.map((id) => { const n = S.nodes.get(id); return n ? putN(id, fn({ ...n })) : null; }).filter(Boolean); if (ch.length) apply(ch); renderPanel(true); };
  qa("[data-tabgroup=ov]").forEach((b) => (b.onclick = () => { ST.ovTab = b.dataset.tab; renderPanel(true); }));
  const selTab = q('[data-tabgroup=ov][aria-selected="true"]'); if (selTab && selTab.dataset.tab === "cm" && !SEL.size) wireCommentList();
  const del = q("#p-del"); if (del) del.onclick = deleteSel;
  // 図形
  const pt = q("#p-text"); if (pt) pt.onchange = () => editNodes((n) => { const sz = FK.fitSize(n.shape, pt.value, n.w, n.h, { fs: n.fs, icon: n.icon }); n.text = pt.value; n.h = Math.max(n.h, sz.h); return n; });
  qa("#p-shapes [data-shape]").forEach((b) => (b.onclick = () => editNodes((n) => { if (n.shape === "image" || n.shape === "icon") return n; /* 画像・アイコンはほかの形にしない */ const old = SHAPES[n.shape], nw = SHAPES[b.dataset.shape]; if (n.w === old.w && n.h === old.h) { n.x += (n.w - nw.w) / 2; n.y += (n.h - nw.h) / 2; n.w = nw.w; n.h = nw.h; } if (n.color === old.color) n.color = nw.color; n.shape = b.dataset.shape; return n; })));
  qa("#p-colors [data-color]").forEach((b) => (b.onclick = () => editNodes((n) => ({ ...n, color: b.dataset.color }))));
  qa("#p-icons [data-icon]").forEach((b) => (b.onclick = () => editNodes((n) => { if (b.dataset.icon) n.icon = b.dataset.icon; else delete n.icon; const sz = FK.fitSize(n.shape, n.text, n.w, n.h, { fs: n.fs, icon: n.icon }); n.h = Math.max(n.h, sz.h); return n; })));
  qa("[data-fs]").forEach((b) => (b.onclick = () => editNodes((n) => { n.fs = +b.dataset.fs; if (n.fs === 13.5) delete n.fs; if (n.shape === "text") return fitText(n); const sz = FK.fitSize(n.shape, n.text, n.w, n.h, { fs: n.fs, icon: n.icon }); n.h = Math.max(n.h, sz.h); return n; })));
  qa("[data-psize]").forEach((b) => (b.onclick = () => editNodes((n) => { const z = UI.STICKY_SIZES.find(([k]) => k === b.dataset.psize); if (!z) return n; const [, , w, h] = z; n.x += (n.w - w) / 2; n.y += (n.h - h) / 2; n.w = w; n.h = h; const sz = FK.fitSize(n.shape, n.text, n.w, n.h, { fs: n.fs, icon: n.icon }); n.h = Math.max(n.h, sz.h); return n; })));
  qa("[data-talign]").forEach((b) => (b.onclick = () => editNodes((n) => { if (b.dataset.talign === "center") delete n.align; else n.align = b.dataset.talign; return n; })));
  qa("[data-layer]").forEach((b) => (b.onclick = () => reorder(b.dataset.layer)));
  qa("#p-tbg [data-tbg]").forEach((b) => (b.onclick = () => editNodes((n) => { if (b.dataset.tbg) n.bg = b.dataset.tbg; else delete n.bg; return n; })));
  qa("#p-tink [data-tink]").forEach((b) => (b.onclick = () => editNodes((n) => { if (b.dataset.tink) n.ink = b.dataset.tink; else delete n.ink; return n; })));
  qa("[data-tvalign]").forEach((b) => (b.onclick = () => editNodes((n) => { if (b.dataset.tvalign === "middle") delete n.valign; else n.valign = b.dataset.tvalign; return n; })));
  const pfn = q("#p-fsn"); if (pfn) { pfn.onchange = () => { if (nIds.length === 1) setNodeFs(nIds[0], +pfn.value); }; pfn.onkeydown = (ev?) => { if (ev.key === "Enter") { ev.preventDefault(); pfn.blur(); } }; }
  const pb = q("#p-bold"); if (pb) pb.onclick = () => editNodes((n) => { if (n.bold) delete n.bold; else n.bold = true; return n.shape === "text" ? fitText(n) : n; });
  const pw = q("#p-w"), ph = q("#p-h"); if (pw) pw.onchange = () => editNodes((n) => ({ ...n, w: Math.max(40, +pw.value || n.w) })); if (ph) ph.onchange = () => editNodes((n) => ({ ...n, h: Math.max(28, +ph.value || n.h) }));
  const pr = q("#p-ratio"); if (pr) pr.onclick = () => editNodes((n) => (n.iw && n.ih ? { ...n, h: Math.max(28, Math.round(n.w * n.ih / n.iw)) } : n));
  const pn = q("#p-nat"); if (pn) pn.onclick = () => editNodes((n) => (n.iw && n.ih ? { ...n, x: Math.round(n.x + (n.w - n.iw) / 2), y: Math.round(n.y + (n.h - n.ih) / 2), w: n.iw, h: n.ih } : n));
  const pf = q("#p-fit"); if (pf) pf.onclick = () => editNodes((n) => { const sz = FK.fitSize(n.shape, n.text, null, null, { fs: n.fs, icon: n.icon }); return { ...n, w: sz.w, h: sz.h }; });
  const pd = q("#p-dup"); if (pd) pd.onclick = () => { copySel(false); paste(); };
  const pc = q("#p-code"); if (pc) { pc.onchange = () => editNodes((n) => { const v = pc.value.trim().slice(0, 20); if (v) n.code = v; else delete n.code; return n; }); pc.onkeydown = (ev?) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pc.blur(); } }; }
  qa("[data-dev]").forEach((b) => (b.onclick = () => editNodes((n) => {
    // 端末を変える。大きさを変えていなければ、その端末の大きさに（まん中はそのまま）
    const v = b.dataset.dev, std = (d?) => devSize("screen", d) || SHAPES.screen, was = std(n.dev), to = std(v);
    if (v) n.dev = v; else delete n.dev;
    if (n.w === was.w && n.h === was.h) { n.x += (n.w - to.w) / 2; n.w = to.w; n.h = to.h; }
    return n;
  })));
  // アイコン：色・大きさ・替える
  qa("[data-iink]").forEach((b) => (b.onclick = () => editNodes((n) => (n.shape === "icon" ? { ...n, ink: b.dataset.iink } : n))));
  qa("[data-isz]").forEach((b) => (b.onclick = () => editNodes((n) => {
    if (n.shape !== "icon") return n;
    const z = +b.dataset.isz, r = n.w / n.h, w = r >= 1 ? z : Math.round(z * r), h = r >= 1 ? Math.round(z / r) : z;
    return { ...n, x: Math.round(n.x + (n.w - w) / 2), y: Math.round(n.y + (n.h - h) / 2), w, h };
  })));
  const pir = q("#p-ireplace"); if (pir) pir.onclick = () => { const id = [...SEL].find((k) => k.startsWith("n:")); if (id) openIconPicker(id.slice(2)); };
  const pu = q("#p-url"); if (pu) { pu.onchange = () => editNodes((n) => { let v = pu.value.trim().slice(0, 2000); if (v && !/^https?:\/\//i.test(v) && /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v)) v = "https://" + v; if (v && /^https?:\/\//i.test(v)) n.url = v; else delete n.url; return n; }); pu.onkeydown = (ev?) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pu.blur(); } }; }
  const puo = q("#p-url-open"); if (puo && nIds.length === 1) puo.onclick = () => openUrl(nIds[0]);
  const prf = q("#p-refs"); if (prf && LINKS && nIds.length === 1) { const nid = nIds[0]; LINKS.wire(prf, (S.nodes.get(nid) || {}).refs, (refs) => { const n = S.nodes.get(nid); if (!n || !ST.canWrite) return; const d = { ...n }; if (refs.length) d.refs = refs; else delete d.refs; apply([putN(nid, d)]); renderPanel(true); }, () => renderPanel()); }
  const pv = q("#p-vote"); if (pv && nIds.length === 1) pv.onclick = () => toggleVote(nIds[0]);
  // 付箋ボード・画面遷移図のタブ
  qa("[data-tpl]").forEach((b) => (b.onclick = () => addTemplate(b.dataset.tpl)));
  qa("[data-vmax]").forEach((b) => (b.onclick = () => { const p = S.meta.get("vote") || {}; apply([{ coll: "meta", id: "vote", data: { ...p, max: +b.dataset.vmax } }]); renderPanel(true); }));
  const vc = q("#v-clear"); if (vc) vc.onclick = () => { const ids = myVoteIds(); if (ids.length) apply(ids.map((id) => ({ coll: "votes", id, data: null })), false); renderPanel(true); };
  qa("[data-go]").forEach((b) => (b.onclick = () => goNode(b.dataset.go)));
  const sr = q("#scr-renum"); if (sr) sr.onclick = () => { renumberScreens(); renderPanel(true); };
  qa("[data-align]").forEach((b) => (b.onclick = () => {
    const ns = nIds.map(T).filter(Boolean); if (ns.length < 2) return; const a = b.dataset.align;
    const v = a === "l" ? Math.min(...ns.map((n) => n.x)) : a === "r" ? Math.max(...ns.map((n) => n.x + n.w)) : a === "t" ? Math.min(...ns.map((n) => n.y)) : a === "b" ? Math.max(...ns.map((n) => n.y + n.h)) : a === "c" ? ns.reduce((s, n) => s + n.x + n.w / 2, 0) / ns.length : ns.reduce((s, n) => s + n.y + n.h / 2, 0) / ns.length;
    apply(ns.map((n) => { const d = strip(n); if (a === "l") d.x = v; if (a === "r") d.x = v - n.w; if (a === "c") d.x = Math.round(v - n.w / 2); if (a === "t") d.y = v; if (a === "b") d.y = v - n.h; if (a === "m") d.y = Math.round(v - n.h / 2); return putN(n.id, d); }));
  }));
  qa("[data-dist]").forEach((b) => (b.onclick = () => {
    const ax = b.dataset.dist, ns = nIds.map(T).filter(Boolean).sort((p, q2) => (ax === "x" ? p.x - q2.x : p.y - q2.y)); if (ns.length < 3) return;
    const len = (n?) => (ax === "x" ? n.w : n.h), pos = (n?) => (ax === "x" ? n.x : n.y);
    const total = pos(ns[ns.length - 1]) + len(ns[ns.length - 1]) - pos(ns[0]), gap = (total - ns.reduce((s, n) => s + len(n), 0)) / (ns.length - 1);
    let p = pos(ns[0]); apply(ns.map((n) => { const d = strip(n); d[ax] = Math.round(p); p += len(n) + gap; return putN(n.id, d); }));
  }));
  const pg = q("#p-group"); if (pg) pg.onclick = () => addFrame("group");
  // 矢印
  const editLink = (fn?) => { if (!ST.canWrite || !one || one[0] !== "l") return; const id = one.slice(2), l = S.links.get(id); if (!l) return; apply([putL(id, fn(clone(l)))]); renderPanel(true); };
  const pl = q("#p-label"); if (pl) { pl.onchange = () => editLink((l) => { if (pl.value.trim()) l.label = pl.value.trim(); else delete l.label; return l; }); pl.onkeydown = (ev?) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pl.blur(); } }; }
  qa("[data-line]").forEach((b) => (b.onclick = () => editLink((l) => { delete l.dash; delete l.bold; if (b.dataset.line === "dash") l.dash = true; if (b.dataset.line === "bold") l.bold = true; return l; })));
  qa("[data-arrow]").forEach((b) => (b.onclick = () => editLink((l) => ({ ...l, arrow: b.dataset.arrow }))));
  const pfl = q("#p-flip"); if (pfl) pfl.onclick = () => editLink((l) => { const nl = { ...l, a: l.b, b: l.a }; if (Array.isArray(l.c)) nl.c = l.c.slice().reverse(); if (typeof l.lt === "number") nl.lt = Math.round((1 - l.lt) * 1000) / 1000; return nl; });
  const pla = q("#p-lauto"); if (pla) pla.onclick = () => editLink((l) => { delete l.c; delete l.lt; return l; });
  qa("[data-lcolor]").forEach((b) => (b.onclick = () => editLink((l) => { if (b.dataset.lcolor) l.color = b.dataset.lcolor; else delete l.color; return l; })));
  qa("[data-side]").forEach((b) => (b.onclick = () => editLink((l) => { const e = b.dataset.side; l[e] = { t: l[e].t }; if (b.dataset.v) l[e].s = b.dataset.v; delete l.c; return l; }))); // 辺を変えたら、手で曲げた形はやめる
  // レーン・グループ
  const editFrame = (fn?) => { if (!ST.canWrite || !one || one[0] !== "f") return; const id = one.slice(2), f = S.frames.get(id); if (!f) return; apply([putF(id, fn({ ...f }))]); renderPanel(true); };
  const pfl2 = q("#p-flabel"); if (pfl2) { pfl2.onchange = () => editFrame((f) => ({ ...f, label: pfl2.value })); pfl2.onkeydown = (ev?) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pfl2.blur(); } }; }
  qa("[data-fkind]").forEach((b) => (b.onclick = () => editFrame((f) => { const k = b.dataset.fkind; if (k === "group") { f.kind = "group"; delete f.dir; } else { f.kind = "lane"; f.dir = k === "vlane" ? "v" : "h"; } return f; })));
  qa("[data-fcolor]").forEach((b) => (b.onclick = () => editFrame((f) => ({ ...f, color: b.dataset.fcolor }))));
  const pfs = q("#p-fsel"); if (pfs) pfs.onclick = () => { const f = F(one.slice(2)); setSel([...S.nodes].filter(([, n]) => insideFrame(n, f)).map(([id]) => "n:" + id)); };
  // Mermaid
  const mt = q("#mm-text"); if (mt) mt.oninput = () => { ST.mmDraft = mt.value; ST.mmArm = false; };
  const mAdd = q("#mm-add"); if (mAdd) mAdd.onclick = () => importMermaid(false);
  const mRep = q("#mm-replace"); if (mRep) mRep.onclick = () => { if (!ST.mmArm) { ST.mmArm = true; renderPanel(true); return; } ST.mmArm = false; importMermaid(true); };
  for (const id of ["#mm-out", "#mm-out2"]) { const b = q(id); if (b) b.onclick = async () => { ST.mmDraft = FK.toMermaid(boardObj(), { dir: b.dataset.dir }); try { await navigator.clipboard.writeText(ST.mmDraft); ST.mmMsg = "✓ 書き出して、コピーしました"; } catch (_) { ST.mmMsg = "書き出しました（コピーはできませんでした。欄から選んでコピーしてください）"; } renderPanel(true); }; }
  // 書き出し
  const ep = q("#ex-png"); if (ep) ep.onclick = () => exportImage("png");
  const es = q("#ex-svg"); if (es) es.onclick = () => exportImage("svg");
  const ej = q("#ex-json"); if (ej) ej.onclick = () => { const name = (pageTitle() || "flowchart").replace(/[\\/:*?"<>|]/g, "_"); window.__flowSave(`${name}.json`, new Blob([JSON.stringify({ type: kind(), ...boardObj(), votes: Object.fromEntries(S.votes), meta: Object.fromEntries(S.meta) }, null, 2)])); };
}
export const boardObj = () => ({ nodes: Object.fromEntries(S.nodes), links: Object.fromEntries(S.links), frames: Object.fromEntries(S.frames) });
export function importMermaid(replace?) {
  const g = FK.parseMermaid(ST.mmDraft);
  if (!g.nodes.length) { ST.mmMsg = "図形が見つかりませんでした。flowchart TD のような1行目と、A --> B のような行があるか見てください"; renderPanel(true); return; }
  if (isScreen()) FK.asScreens(g); // 画面遷移図：四角は画面にする
  const b = contentBounds();
  const ox = replace || !b ? 0 : Math.round(b.x + b.w + 120), oy = replace || !b ? 0 : Math.round(b.y);
  const res = FK.layout(g, { x: ox, y: oy, idFor: (p?) => uid(p) });
  if (isScreen()) { const m = (replace ? "S-01" : nextCode()).match(/^([A-Za-z]*)-(\d+)$/); FK.codeScreens(res.nodes, +m[2], m[1] || "S"); }
  for (const d of Object.values(res.nodes)) if (me && me.id) d.by = me.id;
  const ch = [];
  if (replace) { for (const id of S.nodes.keys()) ch.push(putN(id, null)); for (const id of S.links.keys()) ch.push(putL(id, null)); for (const id of S.frames.keys()) ch.push(putF(id, null)); }
  for (const [id, d] of Object.entries(res.frames)) ch.push(putF(id, d));
  for (const [id, d] of Object.entries(res.nodes)) ch.push(putN(id, d));
  for (const [id, d] of Object.entries(res.links)) ch.push(putL(id, d));
  setSel([]); apply(ch);
  ST.mmMsg = `✓ 図形 ${Object.keys(res.nodes).length}・矢印 ${Object.keys(res.links).length}${Object.keys(res.frames).length ? "・レーン " + Object.keys(res.frames).length : ""} を作りました` + (g.errors.length ? `（読めなかった行：${g.errors.length}。${g.errors[0]}）` : "");
  renderPanel(true);
  const xs = Object.values(res.nodes).concat(Object.values(res.frames));
  const x0 = Math.min(...xs.map((n) => n.x)), y0 = Math.min(...xs.map((n) => n.y)), x1 = Math.max(...xs.map((n) => n.x + n.w)), y1 = Math.max(...xs.map((n) => n.y + n.h));
  fitTo({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, 40, 1);
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  FA.mini = (k?, c?, d?) => miniShape(k, c, d);
  FA.icons = () => ICON_KEYS.map((k) => ({ k, label: ICONS[k][0], svg: iconSvg(k) }));
  FA.iconInks = () => ICON_INKS.map(([k, t]) => ({ k, t, c: ICON_INK[k] }));
}

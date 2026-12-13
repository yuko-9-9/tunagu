// 画面の共通の部品：アイコン（線の絵）・付箋の色・付箋の上のバー
//   UIKit.icon(名前)       アイコンの SVG（文字列）。ボタンの中に入れる
//   UIKit.decorate(root)   data-ic="名前" を付けた要素の先頭にアイコンを入れる（HTML に書いたボタン用）
//   UIKit.STICKY           付箋の色 { キー: { fill, ink, name } }。STICKY_GROUPS で「やさしい色・こい色・蛍光」に分ける
//   UIKit.stickyBarHtml(o) 付箋の上に出すバー（色・書く・文字の大きさ・文字の位置・大きさ・消す。付箋ボードなら投票も）
//   UIKit.ALIGNS           文字の位置（左・中央・右）の選択肢。UIKit.VALIGNS は縦（上・中央・下）
//   UIKit.styleInto(root)  共通の CSS を入れる（アーティファクトでは Shadow DOM の中にも）
(function (root: Window) {
  "use strict";
  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    trash: '<path d="M4 7h16M9.5 7V4.8h5V7"/><path d="M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7"/><path d="M10 11v6M14 11v6"/>',
    edit: '<path d="m5 19 1-4.2 9.8-9.8a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L9.2 18z"/><path d="m14 6.8 3.2 3.2"/>',
    more: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
    download: '<path d="M12 4.5V15M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 15.5v3A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
    upload: '<path d="M12 15V4.5M7.5 9 12 4.5 16.5 9"/><path d="M4.5 15.5v3A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
    home: '<path d="M4 11.2 12 4.5l8 6.7"/><path d="M6 9.6V19.5h4.5v-5.2h3v5.2H18V9.6"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.2 4.2v4h4"/><path d="M12 7.5v4.8l3.2 2"/>',
    chat: '<path d="M4.5 5.5h15V16h-8.5l-4.5 3.5V16h-2z"/>',
    sticky: '<path d="M5 4.5h14v9.5l-5 5H5z"/><path d="M14 19v-4.5a.5.5 0 0 1 .5-.5H19"/>',
    table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M9 9.5v10"/>',
    frame: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9h7"/>',
    group: '<rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke-dasharray="3 2.4"/>',
    undo: '<path d="M8.5 5 4.5 9l4 4"/><path d="M5 9h9.5a5 5 0 0 1 0 10H11"/>',
    redo: '<path d="M15.5 5l4 4-4 4"/><path d="M19 9H9.5a5 5 0 0 0 0 10H13"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.6v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
    send: '<path d="M4.5 12 19.5 4.5 15 19.5l-3.2-6.3z"/><path d="m11.8 13.2 7.7-8.7"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2a4.5 4.5 0 0 0 7 0"/><circle cx="9.3" cy="10" r=".7" fill="currentColor"/><circle cx="14.7" cy="10" r=".7" fill="currentColor"/>',
    resolve: '<circle cx="12" cy="12" r="8.5"/><path d="m8.2 12.3 2.6 2.6 5-5.2"/>',
    reopen: '<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4"/><path d="M4.4 4.6v4h4"/>',
    wand: '<path d="m4.5 19.5 10-10"/><path d="m13 6 1.5-1.5L16 6l-1.5 1.5zM18 4v2M17 5h2M19.5 10v2M18.5 11h2M9 3.5v2M8 4.5h2"/>',
    open: '<path d="M10 5H5.5v13.5H19V14"/><path d="M13.5 4.5H19.5V10.5M19.5 4.5l-9 9"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>',
    swap: '<path d="M7 7h12l-3.5-3.5M17 17H5l3.5 3.5"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
    vote: '<circle cx="12" cy="12" r="5" fill="currentColor"/>',
    flow: '<rect x="3.5" y="3.5" width="9" height="6" rx="1.8"/><path d="M17.5 13.5 21 17l-3.5 3.5L14 17z"/><path d="M8 9.5v4.5h6"/>',
    screen: '<rect x="2.5" y="4" width="12" height="9.5" rx="1.8"/><rect x="16" y="9.5" width="5.5" height="10.5" rx="1.6"/><path d="M8.5 13.5v3.5H13"/>',
    kanban: '<rect x="3.5" y="4" width="5" height="16" rx="1.4"/><rect x="9.5" y="4" width="5" height="11" rx="1.4"/><rect x="15.5" y="4" width="5" height="7.5" rx="1.4"/>',
    er: '<rect x="2.5" y="3.5" width="8" height="10" rx="1.5"/><rect x="13.5" y="10.5" width="8" height="10" rx="1.5"/><path d="M10.5 8h3v3"/>',
    board: '<rect x="3" y="3" width="11" height="11" rx="1.2"/><path d="M9.5 9.5H21v8l-3.5 3.5H9.5z"/>',
    free: '<path d="M4 18.5c2.5-6 5-9 7-9s2 4 4 4 3-3 5-6"/><circle cx="5" cy="6" r="1.6"/><rect x="15" y="15" width="5" height="5" rx="1"/>',
    rename: '<path d="M4 7.5V5h16v2.5M12 5v14M9 19h6"/>',
    user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5a7 7 0 0 1 14 0"/>',
    users: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M15.5 6.2a3 3 0 0 1 0 5.8M17 14.2a5.5 5.5 0 0 1 3.5 4.8"/>',
    tag: '<path d="M4 12.6V5a1 1 0 0 1 1-1h7.6l7.4 7.4-7.6 7.6z"/><circle cx="8.6" cy="8.6" r="1.4"/>',
    shield: '<path d="M12 3.2 5 5.8v5.6c0 4.3 2.9 7.8 7 9.4 4.1-1.6 7-5.1 7-9.4V5.8z"/><path d="m9 12.2 2.1 2.1 4-4.2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    unlock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2"/>',
    panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/>',
    pin: '<path d="M9.5 4.5h5l-.8 5.2 3.3 3.3H7l3.3-3.3z"/><path d="M12 13v6.5"/>',
    star: '<path d="M12 3.8l2.5 5.1 5.6.8-4.05 3.95.95 5.6-5-2.65-5 2.65.95-5.6L3.9 9.7l5.6-.8z"/>', // お気に入り（中を塗るのは CSS で）
    resize: '<path d="M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5 13.5 10.5M4.5 19.5l6-6"/>',
    textsize: '<path d="M3.5 18.5 8.3 6h1.4l4.8 12.5M5.3 14h7.4"/><path d="M15 18.5l2.6-6.8h.8l2.6 6.8M15.9 16.3h4.2"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5.5-5 4 3.5 2.5-2 4 3.5"/>',
    userplus: '<circle cx="10" cy="8.5" r="3.4"/><path d="M3.5 19.5a6.5 6.5 0 0 1 13 0"/><path d="M18.5 8.5v6M15.5 11.5h6"/>',
    alignL: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
    alignC: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
    alignR: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
    valignT: '<path d="M4 4.5h16"/><rect x="8" y="7.5" width="8" height="9" rx="1.6"/>',
    valignM: '<path d="M3.5 12H7M17 12h3.5"/><rect x="8" y="7.5" width="8" height="9" rx="1.6"/>',
    valignB: '<path d="M4 19.5h16"/><rect x="8" y="7.5" width="8" height="9" rx="1.6"/>',
    toFront: '<rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" fill-opacity=".22"/><path d="M15 5.5V4H4v11h1.5"/><path d="M12 6.5V4M4 12h2.5"/>',
    forward: '<rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" fill-opacity=".22"/><path d="M15 6V4H4v11h2"/>',
    backward: '<rect x="4" y="4" width="11" height="11" rx="2"/><path d="M18 9h2v11H9v-2" fill="none"/><path d="M15 15h3v3" opacity=".5"/>',
    toBack: '<rect x="4" y="4" width="11" height="11" rx="2"/><path d="M18 9h2v11H9v-2"/><path d="M12 20v-2M20 12h-2"/>',
    sparkle: '<path d="M12 3.5 13.8 9 19.5 10.5 13.8 12 12 17.5 10.2 12 4.5 10.5 10.2 9z"/><path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    text: '<path d="M5 6.5V5h14v1.5M12 5v14M9.5 19h5"/>',
  };
  const icon = (name: string, cls?: string): string => (ICONS[name] ? `<svg class="ui-ic${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>` : "");
  function decorate(r?: ParentNode) { (r || document).querySelectorAll<HTMLElement>("[data-ic]").forEach((n) => { if (n.querySelector<HTMLElement>(":scope > .ui-ic")) return; n.insertAdjacentHTML("afterbegin", icon(n.dataset.ic)); }); }

  // ---- 付箋の色（白い文字の「こい色」と「蛍光」も） ----
  const STICKY = {
    yellow: { fill: "#fff3a8", ink: "#4d3d00", name: "黄" }, orange: { fill: "#ffd9b0", ink: "#6b3500", name: "橙" }, red: { fill: "#ffd0dc", ink: "#7a1730", name: "ピンク" },
    purple: { fill: "#e5d8ff", ink: "#3f2481", name: "紫" }, blue: { fill: "#d3e6ff", ink: "#173f7a", name: "青" }, green: { fill: "#cdf1d7", ink: "#0f5530", name: "緑" },
    teal: { fill: "#c7eeee", ink: "#0b4f50", name: "青緑" }, gray: { fill: "#e9e9e4", ink: "#33332f", name: "灰" }, white: { fill: "#ffffff", ink: "#1a1a1a", name: "白" },
    crimson: { fill: "#d1203f", ink: "#ffffff", name: "赤（こい）" }, vorange: { fill: "#e8590c", ink: "#ffffff", name: "橙（こい）" }, forest: { fill: "#1d7a46", ink: "#ffffff", name: "緑（こい）" },
    navy: { fill: "#1f3f99", ink: "#ffffff", name: "紺" }, violet: { fill: "#6a32d8", ink: "#ffffff", name: "紫（こい）" }, ink: { fill: "#26262b", ink: "#ffffff", name: "墨" },
    nyellow: { fill: "#f2ff3d", ink: "#1a1a1a", name: "蛍光イエロー" }, ngreen: { fill: "#4dff88", ink: "#08321a", name: "蛍光グリーン" }, npink: { fill: "#ff5cc8", ink: "#1a1a1a", name: "蛍光ピンク" },
    norange: { fill: "#ff9a1f", ink: "#1a1a1a", name: "蛍光オレンジ" }, ncyan: { fill: "#2ff0ff", ink: "#03343a", name: "蛍光ブルー" },
  };
  const STICKY_GROUPS: [string, string[]][] = [["やさしい色", ["yellow", "orange", "red", "purple", "blue", "green", "teal", "gray"]], ["こい色（白い文字）", ["crimson", "vorange", "forest", "navy", "violet", "ink"]], ["蛍光", ["nyellow", "ngreen", "npink", "norange", "ncyan"]]];
  const sticky = (c) => STICKY[c] || (c === "none" ? CLEAR : STICKY.yellow);
  const CLEAR = { fill: "transparent", ink: "#1a1a1a", name: "なし（透明）" }; // テキスト・付箋の「背景なし」
  // 付箋の文字の色（自動＝付箋の色に合う色。こい色なら白）
  const INKS: [string, string, string | null][] = [["", "自動", null], ["dark", "黒", "#1a1a1a"], ["white", "白", "#ffffff"], ["red", "赤", "#c8102e"], ["blue", "青", "#1f4fd1"], ["green", "緑", "#16794a"], ["gray", "灰", "#6b7080"]];
  const INK = Object.fromEntries(INKS.filter(([k]) => k).map(([k, , v]) => [k, v]));
  const inkOf = (color, ink) => INK[ink] || sticky(color).ink;
  // 文字の大きさ（付箋・図形で同じ段階）と、付箋の大きさ（よく使う大きさ。ドラッグでも変えられる）
  const FS: [number, string][] = [[12, "小"], [13.5, "中"], [16, "大"], [20, "特大"], [28, "見出し"], [40, "大見出し"]];
  const FS_MIN = 8, FS_MAX = 120; // 数字で入れるときの範囲
  const STICKY_SIZES: [string, string, number, number][] = [["s", "小", 128, 96], ["m", "中", 168, 120], ["l", "大", 240, 170], ["xl", "特大", 320, 230]];
  // 文字の位置（左・中央・右）。付箋・図形・テキストの n.align。決めていない図形は、画面ごとの決まった位置（フロー系は中央、ER図の付箋は左）
  const ALIGNS: [string, string, string][] = [["left", "左", "alignL"], ["center", "中央", "alignC"], ["right", "右", "alignR"]];
  // 縦の位置（n.valign：top・middle・bottom）。決めていなければ、フロー系は中央、ER図の付箋は上
  const VALIGNS: [string, string, string][] = [["top", "上", "valignT"], ["middle", "中央", "valignM"], ["bottom", "下", "valignB"]];
  const sizeKey = (w: number, h: number): string | null => (STICKY_SIZES.find(([, , sw, sh]) => Math.round(w) === sw && Math.round(h) === sh) || [null])[0];
  // 文字（英数字は Geist、日本語は LINE Seed JP。どちらも Google Fonts）
  const FONT = '"Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif';
  const FONT_HREF = "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=LINE+Seed+JP:wght@400;700;800&display=swap";
  // 色を選ぶ欄（data-stk-color="キー"）
  const inksHtml = (color, ink) => `<div class="stk-gh">文字の色</div><div class="stk-sws">${INKS.map(([k, t, v]) => `<button type="button" class="stk-sw ink${(ink || "") === k ? " on" : ""}" data-stk-ink="${k || "auto"}" title="文字の色：${t}" aria-label="文字の色：${t}" aria-pressed="${(ink || "") === k}" style="background:${color === "none" ? "#fff" : sticky(color).fill};color:${v || sticky(color).ink}">${k ? "あ" : "自"}</button>`).join("")}</div>`;
  const noneSw = (cur) => `<div class="stk-gh">背景</div><div class="stk-sws"><button type="button" class="stk-sw none${cur === "none" ? " on" : ""}" data-stk-color="none" title="なし（透明）" aria-label="背景：なし（透明）" aria-pressed="${cur === "none"}">${cur === "none" ? icon("check") : ""}</button></div>`;
  const swatchesHtml = (cur) => STICKY_GROUPS.map(([h, keys]) => `<div class="stk-gh">${h}</div><div class="stk-sws">${keys.map((k) => `<button type="button" class="stk-sw${(cur || "yellow") === k ? " on" : ""}" data-stk-color="${k}" title="${STICKY[k].name}" aria-label="付箋の色：${STICKY[k].name}" aria-pressed="${(cur || "yellow") === k}" style="background:${STICKY[k].fill};color:${STICKY[k].ink}">${(cur || "yellow") === k ? icon("check") : ""}</button>`).join("")}</div>`).join("");
  // 付箋の上のバー：o = { color, editing, menu（palette・fs・align・size のどれを開いているか）, confirm, fs, align, alignDef・valign, valignDef（決めていないときの位置）, w, h, vote: { n, mine, can },
  //   label（「付箋」「テキスト」）, clear（背景「なし」を選べる。テキスト・ER図の付箋） }
  //   文字の大きさは、決まった大きさのほかに数字でも入れられる（data-stk-fsn。change で受ける）
  function stickyBarHtml(o) {
    const menu = o.menu || (o.palette === true ? "palette" : o.palette || null), fs = o.fs || 13.5, sk = sizeKey(o.w, o.h), al = o.align || o.alignDef || "center", alI = (ALIGNS.find(([k]) => k === al) || ALIGNS[1])[2];
    const va = o.valign || o.valignDef || "middle", lb = o.label || "付箋";
    if (o.confirm) return `<div class="stk-bar confirm" role="toolbar" aria-label="${lb}"><span class="stk-q">この${lb}を消しますか？</span><button type="button" class="stk-b danger" data-stk="del-ok">${icon("trash")}消す</button><button type="button" class="stk-b" data-stk="del-cancel">やめる</button></div>`;
    const c = sticky(o.color);
    return `<div class="stk-bar" role="toolbar" aria-label="${lb}">
      <button type="button" class="stk-b col" data-stk="palette" aria-expanded="${menu === "palette"}" title="${o.clear ? "背景と文字の色" : "色を変える"}" aria-label="${o.clear ? "背景と文字の色" : "色を変える"}"><span class="stk-dot${o.color === "none" ? " none" : ""}" style="background:${o.color === "none" ? "#fff" : c.fill};color:${inkOf(o.color, o.ink)}">あ</span>${icon("chevron", "sm")}</button>
      <span class="stk-sep"></span>
      ${o.editing ? `<button type="button" class="stk-b primary" data-stk="done" title="書き終わる（Esc）">${icon("check")}決定</button>` : `<button type="button" class="stk-b" data-stk="edit" title="付箋に書く（ダブルクリック・Enter でも）">${icon("edit")}書く</button>`}
      <button type="button" class="stk-b" data-stk="fs" aria-expanded="${menu === "fs"}" title="文字の大きさ" aria-label="文字の大きさ">${icon("textsize")}${icon("chevron", "sm")}</button>
      <button type="button" class="stk-b" data-stk="align" aria-expanded="${menu === "align"}" title="文字の位置（左・中央・右）" aria-label="文字の位置">${icon(alI)}${icon("chevron", "sm")}</button>
      ${o.w ? `<button type="button" class="stk-b" data-stk="size" aria-expanded="${menu === "size"}" title="付箋の大きさ（右下の角をドラッグでも）" aria-label="付箋の大きさ">${icon("resize")}${icon("chevron", "sm")}</button>` : ""}
      ${o.vote ? `<button type="button" class="stk-b${o.vote.mine ? " on" : ""}" data-stk="vote" ${o.vote.can ? "" : "disabled"} title="${o.vote.mine ? "投票を取り消す" : "投票する（V）"}">${icon("vote", "sm")}${o.vote.n || ""}${o.vote.mine ? " 投票済み" : " 投票"}</button>` : ""}
      <span class="stk-sep"></span>
      <button type="button" class="stk-b icon danger" data-stk="del" title="この${lb}を消す" aria-label="この${lb}を消す">${icon("trash")}</button>
    </div>${menu === "palette" ? `<div class="stk-pal" role="group" aria-label="${o.clear ? "背景と文字の色" : "付箋の色"}">${o.clear ? noneSw(o.color) : ""}${swatchesHtml(o.color === "none" ? "-" : o.color)}${inksHtml(o.color, o.ink)}</div>` : ""}${menu === "fs" ? `<div class="stk-pal stk-row" role="group" aria-label="文字の大きさ"><div class="stk-gh">文字の大きさ<label class="stk-fsn">数字で<input type="number" data-stk-fsn="1" min="${FS_MIN}" max="${FS_MAX}" step="1" value="${fs}" aria-label="文字の大きさ（px）">px</label></div><div class="stk-opts">${FS.map(([v, t]) => `<button type="button" class="stk-opt${fs === v ? " on" : ""}" data-stk-fs="${v}" aria-pressed="${fs === v}"><span class="smp" style="font-size:${Math.min(v, 24)}px">あ</span>${t}</button>`).join("")}</div></div>` : ""}${menu === "align" ? `<div class="stk-pal stk-row" role="group" aria-label="文字の位置"><div class="stk-gh">横</div><div class="stk-opts">${ALIGNS.map(([k, t, ic]) => `<button type="button" class="stk-opt${al === k ? " on" : ""}" data-stk-align="${k}" aria-pressed="${al === k}">${icon(ic)}${t}</button>`).join("")}</div><div class="stk-gh">縦</div><div class="stk-opts">${VALIGNS.map(([k, t, ic]) => `<button type="button" class="stk-opt${va === k ? " on" : ""}" data-stk-valign="${k}" aria-pressed="${va === k}">${icon(ic)}${t}</button>`).join("")}</div></div>` : ""}${menu === "size" ? `<div class="stk-pal stk-row" role="group" aria-label="付箋の大きさ"><div class="stk-gh">付箋の大きさ<small>右下の角をドラッグすると自由に</small></div><div class="stk-opts">${STICKY_SIZES.map(([k, t, w, h]) => `<button type="button" class="stk-opt${sk === k ? " on" : ""}" data-stk-size="${k}" aria-pressed="${sk === k}" title="${w}×${h}"><span class="box" style="width:${Math.round(w / 9)}px;height:${Math.round(h / 9)}px"></span>${t}</button>`).join("")}</div></div>` : ""}`;
  }
  const SKIN = `
/* ---- 共通の見た目（ER図・フローチャート系・カンバン。各画面の CSS のあとに入る） ---- */
header { min-height: 54px; background: rgba(255,255,255,.94); backdrop-filter: saturate(1.4) blur(10px); -webkit-backdrop-filter: saturate(1.4) blur(10px); border-bottom: 1px solid var(--rule); }
.btn { min-height: 32px; border: 1px solid #dfe2e8; background: #fff; border-radius: 9px; padding: 4px 12px; font-family: inherit; font-weight: 600; font-size: 12.5px; color: var(--ink); box-shadow: 0 1px 1px rgba(16,18,27,.04); display: inline-flex; align-items: center; gap: 6px; transition: background .12s, border-color .12s; }
.btn:hover:not(:disabled) { background: #f5f6f8; border-color: #cdd2da; }
.btn.primary { background: #15171c; border-color: #15171c; color: #fff; }
.btn.primary:hover:not(:disabled) { background: #2b2e36; border-color: #2b2e36; }
.btn.small { min-height: 28px; padding: 3px 9px; font-size: 12px; border-radius: 8px; }
.btn.icon { min-width: 32px; padding: 4px 7px; justify-content: center; }
.btn.danger { color: var(--danger); border-color: #f1cdc8; }
.btn.danger:hover:not(:disabled) { background: #fdf2f0; }
.btn.armed, .btn.danger.armed, .btn.danger-fill { background: var(--danger); color: #fff; border-color: var(--danger); }
.btn[aria-pressed="true"] { background: #eef1ff; border-color: #c3cbf6; color: #2a3bb5; }
.btn .ui-ic { width: 16px; height: 16px; }
#panel { background: var(--panel); }
#panel h2 { font-size: 16px; font-weight: 700; letter-spacing: .01em; text-wrap: balance; }
#panel input[type=text], #panel input[type=number], #panel textarea, #panel select { border: 1px solid #dfe2e8; border-radius: 9px; transition: border-color .12s, box-shadow .12s; }
#panel input[type=text]:focus, #panel input[type=number]:focus, #panel textarea:focus, #panel select:focus { outline: none; border-color: var(--focus); box-shadow: 0 0 0 3px rgba(59,79,216,.14); }
#panel .seg { border: 0; background: #f1f2f5; border-radius: 9px; padding: 2px; gap: 2px; display: inline-flex; overflow: visible; }
#panel .seg button { border: 0; background: none; border-radius: 7px; padding: 4px 10px; font-weight: 600; color: var(--muted); }
#panel .seg button:hover { background: rgba(255,255,255,.7); color: var(--ink); }
#panel .seg button[aria-pressed="true"] { background: #fff; color: var(--ink); font-weight: 700; box-shadow: 0 1px 2px rgba(16,18,27,.1), 0 0 0 1px rgba(16,18,27,.04); }
.tabs { display: flex; gap: 2px; background: #f1f2f5; border: 0; border-radius: 10px; padding: 3px; margin: 14px 0 8px; flex-wrap: nowrap; }
.tabs button { flex: 1 1 auto; border: 0; background: none; border-radius: 8px; padding: 6px 8px; font-family: inherit; font-size: 12.5px; font-weight: 600; color: var(--muted); cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
.tabs button:hover { color: var(--ink); background: rgba(255,255,255,.6); }
.tabs button[aria-selected="true"] { background: #fff; color: var(--ink); font-weight: 700; box-shadow: 0 1px 2px rgba(16,18,27,.1), 0 0 0 1px rgba(16,18,27,.04); }
.tabs button[aria-selected="true"]::after { display: none; }
.tabs button .ui-ic { width: 15px; height: 15px; }
.tabs .n { display: inline-block; min-width: 18px; padding: 0 5px; border-radius: 9px; background: #e4e6eb; color: #4a4f5a; font-size: 11px; font-weight: 700; text-align: center; margin: 0; }
.tabs button[aria-selected="true"] .n { background: #3b4fd8; color: #fff; }
.stat, .stats { background: #f6f7f9; border-radius: 12px; }
/* 右の欄のまとまり */
.pn-head { display: flex; align-items: center; gap: 8px; margin: 0 0 4px; }
.pn-kind { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 700; color: var(--muted); background: #f1f2f5; border-radius: 6px; padding: 2px 8px; }
.pn-kind .ui-ic { width: 14px; height: 14px; }
.pn-sec { border-top: 1px solid var(--rule); margin-top: 16px; padding-top: 12px; }
.pn-sec > h3 { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: var(--ink); margin: 0 0 4px; letter-spacing: .02em; }
.pn-sec > h3 .ui-ic { width: 15px; height: 15px; color: var(--muted); }
.pn-sec > h3 small { font-weight: 400; color: var(--muted); margin-left: auto; }
.pn-foot { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; border-top: 1px solid var(--rule); margin-top: 18px; padding-top: 14px; }
.pn-foot .who { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); margin-right: auto; }
.pn-foot .who img { width: 20px; height: 20px; border-radius: 50%; object-fit: cover; }
details.pn-more > summary { cursor: pointer; list-style: none; display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--muted); padding: 6px 0; }
details.pn-more > summary::-webkit-details-marker { display: none; }
details.pn-more > summary .ui-ic { width: 14px; height: 14px; transform: rotate(-90deg); transition: transform .15s; }
details.pn-more[open] > summary .ui-ic { transform: none; }
.pn-tog[aria-pressed="false"] { color: var(--muted); }
`;
  const CSS = `
.ui-ic { width: 16px; height: 16px; flex: none; vertical-align: -3px; }
.ui-ic.sm { width: 12px; height: 12px; }
.stk { position: absolute; z-index: 11; display: grid; gap: 6px; justify-items: start; }
.stk[hidden] { display: none; }
.stk-bar { display: flex; align-items: center; gap: 2px; background: #1f1f22; color: #fff; border-radius: 10px; padding: 4px; box-shadow: 0 8px 24px rgba(0,0,0,.22); font-family: var(--font, ${FONT}); font-size: 12.5px; white-space: nowrap; }
.stk-b { display: inline-flex; align-items: center; gap: 5px; border: 0; background: none; color: #fff; font: inherit; padding: 6px 9px; border-radius: 7px; cursor: pointer; }
.stk-b:hover:not(:disabled) { background: rgba(255,255,255,.14); }
.stk-b:disabled { opacity: .45; cursor: default; }
.stk-b.icon { padding: 6px 7px; }
.stk-b.primary { background: #2f6bff; }
.stk-b.primary:hover { background: #2457d6; }
.stk-b.on { background: #2f6bff; }
.stk-b.danger:hover { background: #d23b3b; }
.stk-bar.confirm .stk-b.danger { background: #d23b3b; }
.stk-q { padding: 0 8px 0 6px; }
.stk-b.col { padding: 4px 6px; gap: 3px; }
.stk-dot { width: 20px; height: 20px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.7); display: grid; place-items: center; font-size: 10.5px; font-weight: 700; line-height: 1; }
.stk-sep { width: 1px; height: 20px; background: rgba(255,255,255,.18); margin: 0 2px; }
.stk-pal { background: #fff; border: 1px solid #e4e4df; border-radius: 12px; padding: 8px 10px 10px; box-shadow: 0 12px 30px rgba(0,0,0,.18); font-family: var(--font, ${FONT}); }
.stk-gh { font-size: 10.5px; font-weight: 700; color: #8a8a83; margin: 4px 0 4px; letter-spacing: .04em; }
.stk-sws { display: flex; gap: 6px; flex-wrap: wrap; max-width: 260px; }
.stk-sw { width: 26px; height: 26px; border-radius: 7px; border: 0; cursor: pointer; padding: 0; display: grid; place-items: center; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); }
.stk-sw:hover { transform: scale(1.1); }
.stk-sw.on { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #2f6bff; }
.stk-sw .ui-ic { width: 14px; height: 14px; }
.stk-sw.ink { font-size: 13px; font-weight: 700; font-family: inherit; }
.stk-gh small { font-weight: 400; margin-left: 6px; letter-spacing: 0; }
.stk-opts { display: flex; gap: 4px; align-items: stretch; }
.stk-opt { display: grid; justify-items: center; align-content: end; gap: 4px; min-width: 50px; border: 1px solid transparent; background: #f6f7f9; border-radius: 9px; padding: 6px 6px 5px; font: inherit; font-size: 11.5px; color: #3b3f48; cursor: pointer; }
.stk-opt:hover { background: #eef0f4; }
.stk-opt.on { background: #eef1ff; border-color: #3b4fd8; color: #2a3bb5; font-weight: 700; }
.stk-opt .smp { line-height: 1; font-weight: 700; }
.stk-opt .ui-ic { width: 18px; height: 18px; }
.stk-opt { white-space: nowrap; }
.stk-sw.none { background: #fff linear-gradient(135deg, transparent 46%, #e5484d 46%, #e5484d 54%, transparent 54%) !important; box-shadow: inset 0 0 0 1px rgba(0,0,0,.18); color: #15171c; }
.stk-sw.none.on { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #2f6bff; }
.stk-dot.none { background: #fff linear-gradient(135deg, transparent 44%, #e5484d 44%, #e5484d 56%, transparent 56%) !important; color: #15171c !important; }
.stk-fsn { float: right; display: inline-flex; align-items: center; gap: 4px; font-weight: 400; color: #5c6270; letter-spacing: 0; }
.stk-fsn input { width: 54px; font: inherit; font-size: 12px; padding: 2px 6px; border: 1px solid #d5d8de; border-radius: 6px; color: #15171c; }
.stk-opt .box { display: block; background: #ffe98a; border-radius: 2px; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); }
${SKIN}`;
  function styleInto(r?: Document | ShadowRoot | HTMLElement) {
    const host = !r || r === document ? document.head : r;
    if (host.querySelector && host.querySelector<HTMLElement>("style[data-uikit]")) return;
    const st = document.createElement("style"); st.dataset.uikit = "1"; st.textContent = CSS; host.appendChild(st);
  }
  // ---- 図の種類（名前・アイコン・色。一覧・タブ・切りかえで同じ見た目にする） ----
  const KINDS = {
    free: { name: "自由ボード", ic: "free", bg: "#eceef2", fg: "#33373d", sub: "まだ決めていないとき。付箋・図形・画面・枠をなんでも置けて、あとから種類を決められる" },
    er: { name: "ER図", ic: "er", bg: "#e3f1f1", fg: "#2a6466", sub: "表・列・つながり。schema.prisma から作れる" },
    flow: { name: "フローチャート", ic: "flow", bg: "#fff1c7", fg: "#7a5600", sub: "業務の流れ・分岐。Mermaid から作れる" },
    board: { name: "付箋ボード", ic: "board", bg: "#ffe3ec", fg: "#8c1f45", sub: "ふりかえり・アイデア出し。テンプレと投票" },
    screen: { name: "画面遷移図", ic: "screen", bg: "#e3edff", fg: "#1c3f8c", sub: "画面と遷移。画面ID・Figma のリンク付き" },
    kanban: { name: "カンバン", ic: "kanban", bg: "#dff4e8", fg: "#17603f", sub: "列とカード。担当・期限・ラベル・コメント" },
  };
  const kind = (k) => KINDS[k] || KINDS.er;
  // 右の欄の開け閉め（人ごと・画面の種類ごとに覚える）。panel：欄、btn：上のボタン、key：覚える名前、onChange：大きさが変わったとき
  function panelToggle({ panel, btn, key, onChange }) {
    const k = "er-panel-closed:" + key;
    let closed = false; try { closed = localStorage.getItem(k) === "1"; } catch (_) {}
    const set = (c, save) => { closed = c; panel.hidden = c; btn.setAttribute("aria-pressed", String(!c)); btn.title = c ? "右の欄を出す" : "右の欄をしまう"; btn.setAttribute("aria-label", btn.title); if (save) { try { localStorage.setItem(k, c ? "1" : "0"); } catch (_) {} if (onChange) onChange(c); } };
    btn.addEventListener("click", () => set(!closed, true));
    set(closed, false);
    return { open: () => set(false, true), close: () => set(true, true), get closed() { return closed; } };
  }
  root.UIKit = { ICONS, icon, decorate, STICKY, STICKY_GROUPS, sticky, swatchesHtml, stickyBarHtml, INKS, inkOf, CSS, styleInto, KINDS, kind, FS, FS_MIN, FS_MAX, ALIGNS, VALIGNS, STICKY_SIZES, sizeKey, FONT, FONT_HREF, panelToggle };
})(typeof window !== "undefined" ? window : globalThis as any);

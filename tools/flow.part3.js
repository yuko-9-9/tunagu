/* ---------- 右の欄 ---------- */
let ovTab = null, mmDraft = "", mmMsg = "", mmArm = false;
const SHAPE_BTNS = (cur) => SHAPE_KEYS.map((k) => `<button type="button" data-shape="${k}" aria-pressed="${cur === k}" title="${esc(SHAPES[k].label)}" aria-label="${esc(SHAPES[k].label)}">${miniShape(k)}</button>`).join("");
const STICKY_SW = (cur) => Object.keys(STICKY_C).filter((k) => k !== "white").map((k) => `<button type="button" data-color="${k}" aria-pressed="${(cur || "yellow") === k}" title="${STICKY_NAME[k]}" aria-label="付箋の色：${STICKY_NAME[k]}" style="background:${STICKY_C[k].fill};box-shadow:0 0 0 1px rgba(0,0,0,.14)${(cur || "yellow") === k ? ",0 0 0 3px #2563eb" : ""}"></button>`).join("");
const SWATCHES = (cur, attr = "data-color") => Object.entries(THEMES).map(([k, t]) => `<button type="button" ${attr}="${k}" aria-pressed="${cur === k}" title="${t.name}" aria-label="${t.name}" style="background:${t.fill};box-shadow:0 0 0 1px ${t.stroke}${cur === k ? ",0 0 0 3px #2563eb" : ""}"></button>`).join("");
const ICON_BTNS = (cur) => `<button type="button" data-icon="" aria-pressed="${!cur}" title="なし" aria-label="アイコンなし">なし</button>` + ICON_KEYS.map((k) => `<button type="button" data-icon="${k}" aria-pressed="${cur === k}" title="${esc(ICONS[k][0])}" aria-label="${esc(ICONS[k][0])}">${iconSvg(k)}</button>`).join("");
// 文字の位置（左・中央・右）。決めていない図形は中央
// テキストの背景（なし＝透明、付箋の色）と文字の色
const TEXT_SW = (n) => `<div class="lbl">背景</div><div class="swatches" id="p-tbg"><button type="button" data-tbg="" aria-pressed="${!n.bg}" title="なし（透明）" aria-label="背景：なし（透明）" style="background:#fff linear-gradient(135deg,transparent 45%,#e5484d 45%,#e5484d 55%,transparent 55%)"></button>${Object.keys(STICKY_C).map((k) => `<button type="button" data-tbg="${k}" aria-pressed="${n.bg === k}" title="${STICKY_NAME[k]}" aria-label="背景：${STICKY_NAME[k]}" style="background:${STICKY_C[k].fill}"></button>`).join("")}</div>
  <div class="lbl">文字の色</div><div class="swatches" id="p-tink">${UI.INKS.map(([k, t, v]) => `<button type="button" data-tink="${k}" aria-pressed="${(n.ink || "") === k}" title="${t}" aria-label="文字の色：${t}" style="background:${v || UI.inkOf(n.bg || "none")}"></button>`).join("")}</div>`;
// 重なりの順番（flow.part2.js の reorder。⌘] ⌘[ ⌥⌘] ⌥⌘[ でも）
const LAYER_SEC = () => `<section class="pn-sec"><h3>${IC("toFront")}重なり<small>${isMac ? "⌘] ⌘[・⌥⌘] ⌥⌘[" : "Ctrl+] Ctrl+[・Alt+Ctrl+] Alt+Ctrl+["}</small></h3><div class="row"><span class="seg" role="group" aria-label="重なりの順番">${[["front", "toFront", "最前面"], ["forward", "forward", "前へ"], ["backward", "backward", "後ろへ"], ["back", "toBack", "最背面"]].map(([v, ic, t]) => `<button type="button" data-layer="${v}" title="${t}へ">${IC(ic)}${t}</button>`).join("")}</span></div></section>`;
const VALIGN_SEG = (cur) => `<span class="seg" role="group" aria-label="文字の縦の位置">${UI.VALIGNS.map(([v, t, ic]) => `<button type="button" data-tvalign="${v}" aria-pressed="${cur === undefined ? false : (cur || "middle") === v}" title="文字を${t === "中央" ? "縦の中央" : t}に">${IC(ic)}${t}</button>`).join("")}</span>`;
const FSN_IN = (fs) => `<label class="fsn">数字で <input type="number" id="p-fsn" min="${UI.FS_MIN}" max="${UI.FS_MAX}" step="1" value="${fs || 13.5}"> px</label>`;
const TALIGN_SEG = (cur) => `<span class="seg" role="group" aria-label="文字の位置">${UI.ALIGNS.map(([v, t, ic]) => `<button type="button" data-talign="${v}" aria-pressed="${cur === undefined ? false : (cur || "center") === v}" title="文字を${t}に">${IC(ic)}${t}</button>`).join("")}</span>`;
const SIDE_SEG = (end, cur) => `<span class="seg" role="group">${[["", "自動"], ["T", "上"], ["R", "右"], ["B", "下"], ["L", "左"]].map(([v, t]) => `<button type="button" data-side="${end}" data-v="${v}" aria-pressed="${(cur || "") === v}">${t}</button>`).join("")}</span>`;
// 画像を1つ選んだとき：大きさ（元の比率・元の大きさに戻す）とリンク
function imagePanel(n, ro) {
  const nat = n.iw && n.ih ? `${n.iw}×${n.ih}` : "";
  return `<div class="pn-head"><span class="pn-kind">${IC("image")}画像</span></div>
    <h2>${esc(n.name || "画像")}</h2>
    <p class="sub">角をドラッグすると、縦横の比率を保ったまま大きさを変えられます（⇧ を押しながらだと自由に）。ほかのアプリでコピーした画像は ⌘V、画像のファイルは図の上にドラッグで置けます。</p>
    <section class="pn-sec"><h3>${IC("resize")}大きさ${nat ? `<small>元の画像：${nat}</small>` : ""}</h3>
      <div class="row"><label>幅 <input type="number" id="p-w" value="${Math.round(n.w)}" min="40" step="8"></label><label>高さ <input type="number" id="p-h" value="${Math.round(n.h)}" min="28" step="8"></label></div>
      <div class="row" style="margin-top:8px">${n.iw && n.ih ? `<button class="btn small" type="button" id="p-ratio">元の比率に戻す</button><button class="btn small" type="button" id="p-nat">元の大きさ</button>` : ""}</div></section>
    <section class="pn-sec"><h3>${IC("link")}リンク</h3>
      <div class="lbl">URL<small>Figma・資料など。角の印から開けます</small></div><div class="row" style="flex-wrap:nowrap"><input type="text" id="p-url" value="${esc(n.url || "")}" placeholder="https://www.figma.com/…" ${ro ? "readonly" : ""}>${n.url ? `<button class="btn small" type="button" id="p-url-open" style="flex:none;white-space:nowrap">${IC("open")}開く</button>` : ""}</div>
      ${LINKS ? `<div class="lbl">ほかの図へ<small>押すとその図を開きます</small></div><div id="p-refs">${LINKS.listHtml(n.refs, canWrite)}</div>` : ""}</section>
    ${LAYER_SEC()}
    <div class="pn-foot"><button class="btn small" type="button" id="p-dup">${IC("copy")}複製</button><button class="btn small danger" type="button" id="p-del">${IC("trash")}消す</button></div>`;
}
// アイコンを1つ選んだとき：色（1色のアイコンだけ）・大きさ・替える・出どころ
const ICON_SIZES = [["s", "小", 32], ["m", "中", 64], ["l", "大", 96], ["xl", "特大", 160]];
function iconPanel(n, ro) {
  const name = String(n.src || "").split(":").pop() || "アイコン";
  const cur = Math.round(Math.max(n.w, n.h));
  return `<div class="pn-head"><span class="pn-kind">${IC("sparkle")}アイコン</span></div>
    <h2>${esc(name)}</h2>
    <p class="sub">角をドラッグすると、比率を保ったまま大きさを変えられます。ダブルクリックで別のアイコンに替えられます。</p>
    ${n.mono !== false ? `<section class="pn-sec"><h3>${IC("sticky")}色</h3><div class="swatches" id="p-iink">${ICON_INKS.map(([k, t]) => `<button type="button" data-iink="${k}" aria-pressed="${(n.ink || "dark") === k}" title="${t}" aria-label="アイコンの色：${t}" style="background:${ICON_INK[k]};box-shadow:0 0 0 1px ${k === "white" ? "#c9c9c2" : ICON_INK[k]}${(n.ink || "dark") === k ? ",0 0 0 3px #2563eb" : ""}" ${ro ? "disabled" : ""}></button>`).join("")}</div></section>`
      : `<section class="pn-sec"><h3>${IC("sticky")}色</h3><p class="note" style="margin:0">色つきのアイコンなので、色は変えられません。</p></section>`}
    <section class="pn-sec"><h3>${IC("resize")}大きさ</h3>
      <div class="row" style="margin-bottom:8px"><span class="seg" role="group" aria-label="アイコンの大きさ">${ICON_SIZES.map(([k, t, z]) => `<button type="button" data-isz="${z}" aria-pressed="${cur === z}" title="${z}px" ${ro ? "disabled" : ""}>${t}</button>`).join("")}</span></div>
      <div class="row"><label>幅 <input type="number" id="p-w" value="${Math.round(n.w)}" min="16" step="8"></label><label>高さ <input type="number" id="p-h" value="${Math.round(n.h)}" min="16" step="8"></label></div></section>
    <section class="pn-sec"><h3>${IC("sparkle")}アイコン</h3>
      ${ro ? "" : `<div class="row"><button class="btn small" type="button" id="p-ireplace">${IC("search")}別のアイコンに替える</button></div>`}
      <p class="note">${esc(n.set || String(n.src || "").split(":")[0])}${n.lic ? `・ライセンス ${esc(n.lic)}` : ""}${window.IconKit && window.IconKit.local && window.IconKit.local() ? "" : "（Iconify から）"}</p></section>
    <section class="pn-sec"><h3>${IC("link")}リンク</h3>
      <div class="lbl">URL<small>Figma・資料など。角の印から開けます</small></div><div class="row" style="flex-wrap:nowrap"><input type="text" id="p-url" value="${esc(n.url || "")}" placeholder="https://www.figma.com/…" ${ro ? "readonly" : ""}>${n.url ? `<button class="btn small" type="button" id="p-url-open" style="flex:none;white-space:nowrap">${IC("open")}開く</button>` : ""}</div></section>
    ${LAYER_SEC()}
    <div class="pn-foot"><button class="btn small" type="button" id="p-dup">${IC("copy")}複製</button><button class="btn small danger" type="button" id="p-del">${IC("trash")}消す</button></div>`;
}
function renderPanel(force) {
  const ae = ROOT.activeElement;
  if (!force && ae && panel.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  const nIds = selIds("n"), lIds = selIds("l"), fIds = selIds("f");
  const ro = !canWrite;
  let h = "";
  if (nIds.length === 1 && SEL.size === 1) {
    const n = S.nodes.get(nIds[0]); if (!n) return;
    if (n.shape === "image") h = imagePanel(n, ro); else if (n.shape === "icon") h = iconPanel(n, ro); else {
    const st = n.shape === "sticky", scr = SCREEN_LIKE.includes(n.shape), bst = isBoard() && st;
    const title = n.shape === "modal" ? SHAPES.modal.label : scr ? (n.dev === "sp" ? "画面（スマホ）" : n.dev === "tb" ? "画面（タブレット）" : isScreen() ? "画面（パソコン）" : SHAPES.screen.label) : st ? "付箋" : SHAPES[n.shape].label;
    const first = String(n.text || "").split("\n")[0].trim(), sk = UI.sizeKey(n.w, n.h);
    const fsSeg = `<span class="seg" role="group" aria-label="文字の大きさ">${UI.FS.map(([v, t]) => `<button type="button" data-fs="${v}" aria-pressed="${(n.fs || 13.5) === v}">${t}</button>`).join("")}</span>`;
    const shapes = `<div class="grid-shapes" id="p-shapes">${SHAPE_BTNS(n.shape)}</div>`;
    h = `<div class="pn-head"><span class="pn-kind">${IC(st ? "sticky" : scr ? "screen" : "flow")}${esc(st ? "付箋" : scr ? title : "図形：" + SHAPES[n.shape].label)}</span>${scr && n.code ? `<span class="code-chip">${esc(n.code)}</span>` : ""}</div>
      <h2>${esc(first ? (first.length > 30 ? first.slice(0, 30) + "…" : first) : st ? "（まだ何も書いていません）" : title)}</h2>
      <p class="sub">${st ? "文字は付箋の上で直接書きます（ダブルクリック・Enter）。色・文字・大きさ・消すは、付箋の上のバーからもできます。" + (bst ? "書いている途中の Tab で右、⇧Tab で下に付箋を足せます。" : "") : "ダブルクリックか Enter で、図の上で文字を直せます。Tab で下に次の" + (isScreen() && scr ? "画面" : "図形") + "。"}</p>
      ${scr ? `<section class="pn-sec"><h3>${IC("screen")}画面</h3><div class="lbl">画面ID</div><input type="text" id="p-code" value="${esc(n.code || "")}" maxlength="20" placeholder="例: S-01" ${ro ? "readonly" : ""}>
        ${n.shape === "screen" ? `<div class="lbl">端末</div><div class="row"><span class="seg" role="group">${[["", "パソコン"], ["sp", "スマホ"], ["tb", "タブレット"]].map(([v, t]) => `<button type="button" data-dev="${v}" aria-pressed="${(n.dev || "") === v}">${t}</button>`).join("")}</span></div>` : ""}</section>` : ""}
      <section class="pn-sec"><h3>${IC("textsize")}文字</h3>
        ${st ? "" : `<textarea id="p-text" aria-label="${scr ? "画面の名前" : "文字"}" ${ro ? "readonly" : ""}>${esc(n.text || "")}</textarea>`}
        <div class="row" style="margin-top:${st ? 0 : 8}px">${fsSeg}<span class="seg"><button type="button" id="p-bold" aria-pressed="${!!n.bold}"><b>B</b> 太字</button></span></div>
        <div class="row" style="margin-top:8px">${FSN_IN(n.fs)}</div>
        <div class="row" style="margin-top:8px">${TALIGN_SEG(n.align)}${VALIGN_SEG(n.valign)}</div></section>
      ${bst ? `<section class="pn-sec"><h3>${IC("vote")}投票</h3>${voteBlock(nIds[0])}</section>` : ""}
      ${st ? "" : `<section class="pn-sec"><h3>${IC("frame")}見た目</h3>
        <div class="lbl">形</div>${shapes}
        ${n.shape === "text" ? TEXT_SW(n) : `<div class="lbl">色</div><div class="swatches" id="p-colors">${SWATCHES(n.color)}</div>
        <details class="pn-more"${n.icon ? " open" : ""}><summary>${IC("chevron")}アイコン（${n.icon && ICONS[n.icon] ? esc(ICONS[n.icon][0]) : "なし"}）</summary><div class="grid-icons" id="p-icons">${ICON_BTNS(n.icon)}</div></details>`}</section>`}
      <section class="pn-sec"><h3>${IC("resize")}大きさ${st ? "<small>右下の角をドラッグでも</small>" : ""}</h3>
        ${st ? `<div class="row" style="margin-bottom:8px"><span class="seg" role="group" aria-label="付箋の大きさ">${UI.STICKY_SIZES.map(([k, t, w, h2]) => `<button type="button" data-psize="${k}" aria-pressed="${sk === k}" title="${w}×${h2}">${t}</button>`).join("")}</span></div>` : ""}
        <div class="row"><label>幅 <input type="number" id="p-w" value="${Math.round(n.w)}" min="40" step="8"></label><label>高さ <input type="number" id="p-h" value="${Math.round(n.h)}" min="28" step="8"></label><button class="btn small" type="button" id="p-fit">文字に合わせる</button></div></section>
      <section class="pn-sec"><h3>${IC("link")}リンク</h3>
        <div class="lbl">URL<small>Figma・資料など。角の印から開けます</small></div><div class="row" style="flex-wrap:nowrap"><input type="text" id="p-url" value="${esc(n.url || "")}" placeholder="https://www.figma.com/…" ${ro ? "readonly" : ""}>${n.url ? `<button class="btn small" type="button" id="p-url-open" style="flex:none;white-space:nowrap">${IC("open")}開く</button>` : ""}</div>
        ${LINKS ? `<div class="lbl">ほかの図へ<small>押すとその図を開きます</small></div><div id="p-refs">${LINKS.listHtml(n.refs, canWrite)}</div>` : ""}</section>
      ${st && !isBoard() ? `<details class="pn-more"><summary>${IC("chevron")}付箋をほかの形にする</summary>${shapes}</details>` : ""}
      ${LAYER_SEC()}
      <div class="pn-foot">${st && n.by ? `<span class="who"><img alt="" src="${esc(faceOf(n.by))}">${esc(nameOf(n.by))}</span>` : ""}<button class="btn small" type="button" id="p-dup">${IC("copy")}複製</button><button class="btn small danger" type="button" id="p-del">${IC("trash")}消す</button></div>`;
    }
  } else if (nIds.length > 1 || (nIds.length && SEL.size > 1)) {
    const allSt = nIds.every((id) => (S.nodes.get(id) || {}).shape === "sticky");
    h = `<div class="pn-head"><span class="pn-kind">${IC("group")}まとめて</span></div><h2>${nIds.length} 個の${allSt ? "付箋" : "図形"}</h2><p class="sub">⇧ を押しながらクリック・ドラッグで、選ぶものを足せます。</p>
      ${isBoard() && allSt ? "" : `<div class="lbl">形</div><div class="grid-shapes" id="p-shapes">${SHAPE_BTNS(null)}</div>`}
      <div class="lbl">色</div><div class="swatches" id="p-colors">${allSt ? STICKY_SW(null) : SWATCHES(null)}</div>
      <div class="lbl">そろえる</div><div class="row"><span class="seg" role="group">${[["l", "左"], ["c", "横の中央"], ["r", "右"]].map(([v, t]) => `<button type="button" data-align="${v}">${t}</button>`).join("")}</span><span class="seg" role="group">${[["t", "上"], ["m", "縦の中央"], ["b", "下"]].map(([v, t]) => `<button type="button" data-align="${v}">${t}</button>`).join("")}</span></div>
      <div class="lbl">文字の位置</div><div class="row">${TALIGN_SEG((() => { const a = new Set(nIds.map((id) => (S.nodes.get(id) || {}).align || "center")); return a.size === 1 ? [...a][0] : undefined; })())}${VALIGN_SEG((() => { const a = new Set(nIds.map((id) => (S.nodes.get(id) || {}).valign || "middle")); return a.size === 1 ? [...a][0] : undefined; })())}</div>
      <div class="lbl">重なり</div><div class="row"><span class="seg" role="group" aria-label="重なりの順番">${[["front", "toFront", "最前面"], ["forward", "forward", "前へ"], ["backward", "backward", "後ろへ"], ["back", "toBack", "最背面"]].map(([v, ic, t]) => `<button type="button" data-layer="${v}">${IC(ic)}${t}</button>`).join("")}</span></div>
      <div class="lbl">間を同じにする</div><div class="row"><span class="seg"><button type="button" data-dist="x">横に</button><button type="button" data-dist="y">縦に</button></span><button class="btn small" type="button" id="p-group">グループで囲む</button></div>
      <div class="pn-foot"><button class="btn small danger" type="button" id="p-del">${IC("trash")}消す</button></div>`;
  } else if (lIds.length === 1 && SEL.size === 1) {
    const l = S.links.get(lIds[0]); if (!l) return;
    h = `<div class="pn-head"><span class="pn-kind">${IC("link")}矢印</span></div><h2>矢印</h2><p class="sub">${esc(nodeLabel(l.a.t))} → ${esc(nodeLabel(l.b.t))}<br>両端の白い丸をドラッグすると、つなぎ直せます。</p>
      <div class="lbl">文言</div><input type="text" id="p-label" value="${esc(l.label || "")}" placeholder="例: はい／いいえ" ${ro ? "readonly" : ""}>
      <div class="lbl">線</div><div class="row"><span class="seg" role="group"><button type="button" data-line="solid" aria-pressed="${!l.dash && !l.bold}"><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="1.6"/></svg>実線</button><button type="button" data-line="dash" aria-pressed="${!!l.dash}"><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.5"/></svg>点線</button><button type="button" data-line="bold" aria-pressed="${!!l.bold && !l.dash}"><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="3.2"/></svg>太線</button></span></div>
      <div class="lbl">矢印</div><div class="row"><span class="seg" role="group">${[["end", "→ 終わりに"], ["both", "↔ 両方"], ["none", "なし"]].map(([v, t]) => `<button type="button" data-arrow="${v}" aria-pressed="${(l.arrow || "end") === v}">${t}</button>`).join("")}</span><button class="btn small" type="button" id="p-flip" title="向きを逆にする">⇄ 逆向き</button></div>
      <div class="lbl">色</div><div class="swatches" id="p-lcolors"><button type="button" data-lcolor="" aria-pressed="${!l.color}" title="標準" aria-label="標準" style="background:#55554f"></button>${Object.entries(THEMES).filter(([k]) => k !== "white").map(([k, t]) => `<button type="button" data-lcolor="${k}" aria-pressed="${l.color === k}" title="${t.name}" aria-label="${t.name}" style="background:${t.stroke}"></button>`).join("")}</div>
      <div class="lbl">つなぐ辺</div><div class="row" style="gap:4px 8px"><span style="font-size:12px;color:var(--muted);width:34px">始点</span>${SIDE_SEG("a", l.a.s)}</div><div class="row" style="gap:4px 8px;margin-top:6px"><span style="font-size:12px;color:var(--muted);width:34px">終点</span>${SIDE_SEG("b", l.b.s)}</div>
      <div class="pn-foot"><button class="btn small danger" type="button" id="p-del">${IC("trash")}消す</button></div>`;
  } else if (fIds.length === 1 && SEL.size === 1) {
    const f = S.frames.get(fIds[0]); if (!f) return;
    const kind = isGroup(f) ? "group" : f.dir === "v" ? "vlane" : "lane";
    h = `<div class="pn-head"><span class="pn-kind">${IC(isGroup(f) ? "group" : "frame")}${isGroup(f) ? "グループ" : "レーン"}</span></div><h2>${esc(f.label || (isGroup(f) ? "グループ" : "レーン"))}</h2><p class="sub">名前の帯をドラッグすると、中の図形ごと動きます。右下の角で大きさを変えられます。</p>
      <div class="lbl">名前</div><input type="text" id="p-flabel" value="${esc(f.label || "")}" ${ro ? "readonly" : ""}>
      <div class="lbl">種類</div><div class="row"><span class="seg" role="group">${[["lane", "横のレーン"], ["vlane", "縦のレーン"], ["group", "グループ"]].map(([v, t]) => `<button type="button" data-fkind="${v}" aria-pressed="${kind === v}">${t}</button>`).join("")}</span></div>
      <div class="lbl">色</div><div class="swatches" id="p-fcolors">${SWATCHES(f.color || "gray", "data-fcolor")}</div>
      <div class="pn-foot"><button class="btn small" type="button" id="p-fsel">中の図形を選ぶ</button><button class="btn small danger" type="button" id="p-del">${IC("trash")}消す（中の図形は残す）</button></div>`;
  } else if (SEL.size) {
    h = `<h2>${SEL.size} 個を選んでいます</h2><div class="row" style="margin-top:12px"><button class="btn small danger" type="button" id="p-del">${IC("trash")}消す</button></div>`;
  } else {
    const tabs = TABS[kind()] || TABS.flow;
    const curTab = tabs.some(([k]) => k === ovTab) ? ovTab : defTab();
    if (loaded.nodes && loaded.frames) ovTab = curTab; // 読み込みが終わってから決める（空に見えている間に決めない）
    const tab = (k, t, n) => `<button type="button" role="tab" data-tabgroup="ov" data-tab="${k}" aria-selected="${curTab === k}"${t ? "" : ' title="使い方" aria-label="使い方"'}>${t || IC("help")}${n ? `<span class="n">${n}</span>` : ""}</button>`;
    const stickies = [...S.nodes.values()].filter((n) => n.shape === "sticky").length, screens = [...S.nodes.values()].filter((n) => SCREEN_LIKE.includes(n.shape)).length;
    const stats = isBoard() ? [[stickies, "付箋"], [validVotes().length, "票"], [S.frames.size, "レーン・箱"]] : isScreen() ? [[screens, "画面"], [S.links.size, "遷移の矢印"], [S.frames.size, "グループ・レーン"]] : [[S.nodes.size, "図形"], [S.links.size, "矢印"], [S.frames.size, "レーン・グループ"]];
    const body = { help: () => (window.HelpKit ? `<div class="row" style="margin-top:12px"><button class="btn small" type="button" id="open-help-pic">${IC("help")}使い方を絵で見る</button></div>` : "") + helpHtml(), mm: mermaidHtml, ex: exportHtml, cm: commentListHtml, tpl: tplHtml, vote: voteHtml, scr: screensHtml };
    h = `<h2>${esc(pageTitle())}</h2>
      <div class="stats">${stats.map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join("")}</div>
      <div class="tabs" role="tablist">${tabs.map(([k, t]) => tab(k, t, k === "cm" ? openCount() || null : null)).join("")}</div>
      <div class="pane">${body[curTab]()}</div>`;
  }
  panel.innerHTML = h;
  wirePanel();
}
const pageTitle = () => { const p = S.meta.get("page"); return (p && p.title) || KINDS[kind()].name; };
// 右の欄のタブ（図の種類ごと）。使い方は「？」だけにして最後に
const TABS = {
  flow: [["mm", "Mermaid"], ["ex", "書き出す"], ["cm", "コメント"], ["help", ""]],
  board: [["tpl", "テンプレ"], ["vote", "投票"], ["ex", "出力"], ["cm", "コメント"], ["help", ""]],
  screen: [["scr", "画面一覧"], ["mm", "Mermaid"], ["ex", "出力"], ["cm", "コメント"], ["help", ""]],
  free: [["tpl", "テンプレ"], ["mm", "Mermaid"], ["ex", "出力"], ["cm", "コメント"], ["help", ""]],
};
// 最初に開くタブ：空なら作り方（テンプレ・Mermaid）、中身があればコメント（付箋ボードは投票、画面遷移図は画面一覧）
function defTab() {
  const empty = !S.nodes.size && !S.frames.size, k = kind();
  if (k === "board") return empty ? "tpl" : "vote";
  if (k === "screen") return "scr";
  if (k === "free") return empty ? "tpl" : "cm";
  return empty ? "mm" : "cm";
}
/* 右の欄の「？」：ER図の「記号の見方」のように、絵で見せる（形・矢印・区切り・印）。その下に操作の一覧（helpOps） */
const HD = (c, ic, t) => `<h3 class="hd" style="--hc:${c}"><svg viewBox="0 0 16 16" aria-hidden="true">${ic}</svg>${t}</h3>`;
const HD_IC = {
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
const PIC = (inner) => `<span class="pic">${inner}</span>`;
const LROW = (pic, name, desc) => `<div class="row">${PIC(pic)}<div><b>${name}</b>${desc ? `<small>${desc}</small>` : ""}</div></div>`;
const ARR = (o = {}) => { const c = "#4a5568", w = o.bold ? 3 : 1.7, hd = o.bold ? 6 : 4.5;
  return `<svg viewBox="0 0 46 30" aria-hidden="true"><path d="M${o.both ? 9 : 4} 15H${o.none ? 42 : 36}" stroke="${c}" stroke-width="${w}" ${o.dash ? 'stroke-dasharray="5 4"' : ""} fill="none"/>${o.none ? "" : `<path d="M42 15l-8-${hd}v${hd * 2}z" fill="${c}"/>`}${o.both ? `<path d="M4 15l8-${hd}v${hd * 2}z" fill="${c}"/>` : ""}${o.label ? `<rect x="10" y="8" width="26" height="14" rx="7" fill="#fff" stroke="#d8d8d1"/><text x="23" y="18.3" font-size="8" text-anchor="middle" fill="#333">文言</text>` : ""}</svg>`; };
const BADGE = (kindB) => kindB === "url" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="2" y="7" width="34" height="21" rx="4" fill="#fff" stroke="#3c3c38" stroke-width="1.2"/><circle cx="36" cy="8" r="7" fill="#fff" stroke="#2563eb" stroke-width="1.3"/><g transform="translate(31.5,3.5) scale(.375)" fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linecap="round">${ICONS.link[1]}</g></svg>`
  : kindB === "ref" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="10" y="7" width="34" height="21" rx="4" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><circle cx="10" cy="8" r="7" fill="#fff" stroke="#7d58e6" stroke-width="1.3"/><path d="M8.8,5H6.8V11H12.8V9M9.8,4.6H13V7.8M13,4.6L9.4,8.2" fill="none" stroke="#7d58e6" stroke-width="1.1" stroke-linecap="round"/></svg>`
  : kindB === "code" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="2" y="3" width="42" height="25" rx="4" fill="#fff" stroke="#3c3c38" stroke-width="1.2"/><path d="M6 3h34a4 4 0 0 1 4 4v3H2V7a4 4 0 0 1 4-4z" fill="#ecece7"/><text x="41" y="9.2" font-size="6.5" font-weight="700" text-anchor="end" fill="#1a1a1a">S-01</text></svg>`
  : kindB === "icon" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="3" y="5" width="40" height="20" rx="3" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.2"/><circle cx="12" cy="15" r="6" fill="#d3e2ff"/><g transform="translate(8,11) scale(.33)" fill="none" stroke="#1c3f8c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICONS.user[1]}</g><rect x="21" y="13" width="16" height="4" rx="2" fill="#1c3f8c" opacity=".5"/></svg>`
  : kindB === "face" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><path d="M6 2h34v20l-6 6H6z" fill="#fff3a8"/><circle cx="13" cy="20" r="5.5" fill="#fff" stroke="#e2762a" stroke-width="1.2"/><circle cx="13" cy="18.6" r="1.8" fill="#e2762a"/><path d="M9.6 23.2c.9-1.6 2-2.2 3.4-2.2s2.5.6 3.4 2.2" fill="#e2762a"/></svg>`
  : kindB === "vote" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="6.5" fill="#fff" stroke="#c9c9c2"/><circle cx="9" cy="14.5" r="2.4" fill="#2563eb"/><text x="16" y="17.6" font-size="8" font-weight="700" fill="#1f3f8a">3</text><rect x="25" y="8" width="18" height="13" rx="6.5" fill="#2563eb"/><circle cx="31" cy="14.5" r="2.4" fill="#fff"/><text x="38" y="17.6" font-size="8" font-weight="700" fill="#fff">4</text></svg>`
  : kindB === "kind" ? `<svg viewBox="0 0 46 30" aria-hidden="true"><rect x="2" y="8" width="42" height="14" rx="5" fill="#eceef2"/><text x="6" y="18" font-size="7" font-weight="700" fill="#33373d">自由 ▾</text><path d="M30 15h10M37 12l3 3-3 3" stroke="#8a8f99" stroke-width="1.2" fill="none"/></svg>` : "";
const MS = (k, color, dev) => miniShape(k, color, dev);
const SHAPE_MEAN = { terminal: "流れのはじめと終わり", process: "作業・手順", decision: "はい／いいえで分かれる", data: "データを入れる・出す", document: "紙・PDF・帳票", database: "保存しておく所", subprocess: "別の所で決めた手順", screen: "人が見る画面", delay: "待つ・時間がたつ", prepare: "前もってすること", circle: "離れた所をつなぐ印", person: "だれがするか" };
const LANES_LEGEND = () => HD("#4a78e0", HD_IC.lane, "区切り") + `<div class="legend">${LROW(LANE_ICON.lane, "レーン（横）", "名前の帯をドラッグすると中の物ごと動く")}${LROW(LANE_ICON.vlane, "レーン（縦）", "担当ごと・段階ごとに分ける")}${LROW(LANE_ICON.group, "グループ", "点線で囲んでまとめる")}</div>`;
const ARROW_LEGEND = (screen) => HD("#4a5568", HD_IC.arrow, screen ? "遷移の矢印" : "矢印") + `<div class="legend two">${LROW(ARR(), "実線")}${LROW(ARR({ dash: true }), "点線")}${LROW(ARR({ bold: true }), "太線")}${LROW(ARR({ both: true }), "両向き")}</div>
  <div class="legend">${LROW(ARR({ label: true }), "文言", screen ? "「ログインを押す」など。矢印をダブルクリックで書く" : "矢印をダブルクリックで書く。分岐からは「はい」「いいえ」")}</div><p class="note" style="margin:2px 0 0">線の種類・矢印の向き・つなぐ辺は、矢印をクリック → 右の欄で変えられます。</p>`;
const ICON_ROW = () => (window.IconKit && window.IconKit.available() ? LROW(ICONS_PAL, "アイコン", "パレットの「アイコンを探す」から。無料のアイコンを置ける") : "");
const BADGE_LEGEND = (screen) => HD("#2563eb", HD_IC.badge, "図形の印") + `<div class="legend">${screen ? LROW(BADGE("code"), "画面ID", "置くと S-01 から順に付く。右の欄で直す。「画面一覧」タブで振り直し") : ""}${LROW(BADGE("url"), "リンク", "右の欄の「リンク」に Figma などの URL。押すと開く")}${LROW(BADGE("ref"), "ほかの図へ", "ER図など、ほかの図とつなぐ。押すとその図へ")}${screen ? "" : LROW(BADGE("icon"), "図形のアイコン", "図形をクリック → 右の欄の「アイコン」")}</div>`;
function helpLegend() {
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
function helpHtml() { return helpLegend() + HD("#4b5563", HD_IC.key, "操作") + helpOps(); }
function helpOps() {
  const k = (s) => `<kbd class="k">${s}</kbd>`, mod = isMac ? "⌘" : "Ctrl";
  const other = `<li><b>その他</b><span>${k(mod + "Z")} 元に戻す・${k("⇧" + mod + "Z")} やり直す・${k(mod + "C")}／${k(mod + "V")}／${k(mod + "D")}・${k("Delete")} 消す・${k("C")} コメント</span></li>`;
  const pasteLi = `<li><b>貼り付け</b><span>ほかのアプリでコピーした文字は ${k(mod + "V")} でテキストに（背景・文字の色・大きさは上のバーから）${IMGS === false ? "" : `、画像は ${k(mod + "V")} かファイルをドラッグで置けます`}（マウスの位置）。文字の位置（左・中央・右、上・中央・下）は上のバーか右の欄で</span></li>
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
function mermaidHtml() {
  return `<p class="sub" style="margin-top:12px">Mermaid の <code>flowchart</code> を貼ると、図形と矢印を自動で並べて作ります。<code>subgraph</code> はレーンになります（TD なら縦、LR なら横）。</p>
    <textarea class="code" id="mm-text" spellcheck="false" placeholder="flowchart TD&#10;  A([開始]) --> B[受け付ける]&#10;  B --> C{在庫はある？}&#10;  C -->|はい| D[[出荷する]]&#10;  C -->|いいえ| E[/取り寄せる/]">${esc(mmDraft)}</textarea>
    <div class="row" style="margin-top:8px"><button class="btn small primary" type="button" id="mm-add" ${canWrite ? "" : "disabled"}>図に足す</button><button class="btn small${mmArm ? " armed" : ""}" type="button" id="mm-replace" ${canWrite ? "" : "disabled"}>${mmArm ? "もう一度押すと置きかえ" : "今の図と置きかえる"}</button></div>
    <div class="note ${mmMsg.startsWith("✓") ? "ok" : ""}" id="mm-msg">${esc(mmMsg)}</div>
    <div class="lbl">今の図を Mermaid にする</div>
    <div class="row"><button class="btn small" type="button" id="mm-out" data-dir="TD">縦（TD）で書き出す</button><button class="btn small" type="button" id="mm-out2" data-dir="LR">横（LR）</button></div>
    <p class="note">書き出すと上の欄に入り、コピーもされます。アイコン・色・位置は Mermaid には入りません。</p>`;
}
// 付箋ボード：テンプレ
function tplMini(t) {
  if (t.grid) return `<svg viewBox="0 0 54 36" aria-hidden="true">${t.grid.map(([, c], i) => `<rect x="${2 + (i % 2) * 26}" y="${2 + Math.floor(i / 2) * 17}" width="24" height="15" rx="3" fill="${THEMES[c].fill}" stroke="${THEMES[c].stroke}" stroke-width="1" stroke-dasharray="3 2"/>`).join("")}</svg>`;
  const n = t.lanes.length, w = 50 / n;
  return `<svg viewBox="0 0 54 36" aria-hidden="true">${t.lanes.map(([, c], i) => `<rect x="${2 + i * w}" y="2" width="${w}" height="32" fill="${THEMES[c].fill}" stroke="${THEMES[c].stroke}" stroke-width=".8"/><rect x="${2 + i * w}" y="2" width="${w}" height="7" fill="${THEMES[c].soft}"/><rect x="${4 + i * w}" y="12" width="${Math.max(4, w - 8)}" height="6" rx="1" fill="${STICKY_C.yellow.fill}" stroke="#d7b93a" stroke-width=".5"/>`).join("")}</svg>`;
}
function tplHtml() {
  return `<p class="sub" style="margin-top:12px">押すと、今ある物の右にレーン（または4つの箱）を足します。付箋はその中に置いてください。</p>
    <div class="tpl-list">${Object.entries(FK.TEMPLATES).map(([k, t]) => `<button type="button" class="tpl" data-tpl="${k}" ${canWrite ? "" : "disabled"}>${tplMini(t)}<span><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></span></button>`).join("")}</div>`;
}
function addTemplate(key) {
  if (!canWrite) return;
  const b = contentBounds(), x0 = b ? snap(b.x + b.w + 80) : 0, y0 = b ? snap(b.y) : 0;
  const fr = FK.template(key, x0, y0, uid), list = Object.values(fr); if (!list.length) return;
  apply(Object.entries(fr).map(([id, d]) => putF(id, d)));
  const x1 = Math.max(...list.map((f) => f.x + f.w)), y1 = Math.max(...list.map((f) => f.y + f.h));
  fitTo({ x: x0, y: y0 - 14, w: x1 - x0, h: y1 - y0 + 14 }, 40, 1);
}
// 付箋ボード：投票
const validVotes = () => [...S.votes].filter(([, v]) => (S.nodes.get(v.n) || {}).shape === "sticky");
const myVoteIds = () => (me && me.id ? validVotes().filter(([, v]) => v.by === me.id).map(([id]) => id) : []);
const voteMax = () => { const v = S.meta.get("vote"); return v && Number.isInteger(v.max) && v.max > 0 ? v.max : 0; };
const votesLeft = () => (voteMax() ? Math.max(0, voteMax() - myVoteIds().length) : -1); // -1 は「制限なし」
function toggleVote(nid) {
  if (!canVote() || (S.nodes.get(nid) || {}).shape !== "sticky") return;
  const id = nid + "." + me.id;
  if (S.votes.has(id)) apply([{ coll: "votes", id, data: null }], false);
  else {
    if (votesLeft() === 0) { setStatus("err", `持ち票（${voteMax()} 票）を使い切りました。ほかの票を取り消すと投票できます`); return; }
    apply([{ coll: "votes", id, data: { n: nid, by: me.id, at: new Date().toISOString() } }], false);
  }
  renderPanel(true);
}
function voteBlock(nid) {
  const vs = votesOf(nid), mine = !!(canVote() && vs.includes(me.id)), left = votesLeft();
  return `<div class="lbl">投票<span>${vs.length} 票</span></div>
    <div class="row"><button class="btn small${mine ? " primary" : ""}" type="button" id="p-vote" ${canVote() && (mine || left !== 0) ? "" : "disabled"}>${mine ? "● 投票済み（押すと取り消す）" : "● 投票する（V）"}</button>${canVote() && left >= 0 ? `<span class="note" style="margin:0">残り ${left} 票</span>` : ""}</div>
    ${vs.length ? `<div class="voters">${vs.map((u) => `<img alt="${esc(nameOf(u))}" title="${esc(nameOf(u))}" src="${esc(faceOf(u))}">`).join("")}</div>` : ""}`;
}
function voteHtml() {
  const ranked = [...S.nodes].filter(([, n]) => n.shape === "sticky").map(([id, n]) => [id, n, votesOf(id)]).filter((x) => x[2].length).sort((a, b) => b[2].length - a[2].length || a[1].y - b[1].y);
  const max = voteMax(), left = votesLeft();
  return `<div class="lbl">ひとりの持ち票</div><div class="row"><span class="seg" role="group">${[[0, "制限なし"], [3, "3票"], [5, "5票"], [10, "10票"]].map(([v, t]) => `<button type="button" data-vmax="${v}" aria-pressed="${max === v}" ${canWrite ? "" : "disabled"}>${t}</button>`).join("")}</span></div>
    <p class="note">${canVote() ? (left >= 0 ? `あなたの残り：<b>${left}</b> 票。` : "") + "付箋の下の ● を押すと投票、もう一度押すと取り消し。" : "見るだけの表示では投票できません。"}</p>
    <div class="lbl">票の多い順</div>${ranked.length ? `<ol class="rank">${ranked.map(([id, n, vs]) => `<li><button type="button" data-go="${esc(id)}"><span class="sw" style="background:${stickyTheme(n.color).fill}"></span><span class="t">${esc(nodeLabel(id))}</span><span class="faces">${vs.slice(0, 4).map((u) => `<img alt="" src="${esc(faceOf(u))}">`).join("")}</span><b>${vs.length}</b></button></li>`).join("")}</ol>` : `<p class="note">まだ票がありません。</p>`}
    ${myVoteIds().length ? `<div class="row" style="margin-top:12px"><button class="btn small" type="button" id="v-clear">自分の票を全部取り消す</button></div>` : ""}`;
}
// 画面遷移図：画面一覧
const natural = (a, b) => String(a || "").localeCompare(String(b || ""), "ja", { numeric: true });
function screensHtml() {
  const list = [...S.nodes].filter(([, n]) => SCREEN_LIKE.includes(n.shape)).sort((a, b) => (a[1].code ? 0 : 1) - (b[1].code ? 0 : 1) || natural(a[1].code, b[1].code) || a[1].y - b[1].y || a[1].x - b[1].x);
  const cnt = (id, end) => [...S.links.values()].filter((l) => l[end].t === id).length;
  return `<p class="sub" style="margin-top:12px">画面ID の順。押すとその画面へ移ります。→ は出ていく遷移、← は入ってくる遷移の数。</p>
    ${list.length ? `<ol class="rank">${list.map(([id, n]) => { const t = String(n.text || "").split("\n")[0].trim() || "（名前なし）"; return `<li><button type="button" data-go="${esc(id)}"><span class="code-chip">${esc(n.code || "—")}</span><span class="t">${esc(t)}</span><small>→${cnt(id, "a")} ←${cnt(id, "b")}</small>${n.url ? `<span class="lk" title="リンクあり">${iconSvg("link")}</span>` : ""}${n.dev === "sp" ? `<span class="lk" title="スマホ">${iconSvg("phone")}</span>` : ""}</button></li>`; }).join("")}</ol>` : `<p class="note">まだ画面がありません。</p>`}
    <div class="row" style="margin-top:12px"><button class="btn small" type="button" id="scr-renum" ${canWrite && list.length ? "" : "disabled"}>画面ID を振り直す（上から・左から）</button></div>
    <p class="note">振り直すと、頭の文字（S など）はそのままで、番号だけ 01 から付け直します。⌘Z で戻せます。</p>`;
}
function renumberScreens() {
  if (!canWrite) return;
  const list = [...S.nodes].filter(([, n]) => SCREEN_LIKE.includes(n.shape)).map(([id, n]) => ({ id, ...n })).sort((a, b) => Math.round(a.y / 60) - Math.round(b.y / 60) || a.x - b.x);
  const pre = ((list.map((n) => String(n.code || "").match(/^([A-Za-z]+)/)).find(Boolean) || [])[1]) || "S";
  const ch = list.map((n, i) => { const code = pre + "-" + String(i + 1).padStart(2, "0"); return n.code === code ? null : putN(n.id, { ...strip(n), code }); }).filter(Boolean);
  if (ch.length) apply(ch);
}
// その図形のところへ移る（大きさはそのまま、まん中に）
function goNode(id) {
  const n = T(id); if (!n) return;
  const r = stage.getBoundingClientRect();
  view.x = (r.width + 100) / 2 - (n.x + n.w / 2) * view.k; view.y = r.height / 2 - (n.y + n.h / 2) * view.k;
  applyView(); setSel(["n:" + id]);
}
// リンクを開く（http・https だけ）
function openUrl(id) {
  const n = S.nodes.get(id), u = n && String(n.url || "");
  if (!/^https?:\/\//i.test(u)) return;
  const w = window.open(u, "_blank", "noopener,noreferrer");
  if (!w) setStatus("err", "リンクを開けませんでした（この表示では新しいタブを開けないようです）。右の欄の URL をコピーして開いてください");
}
function exportHtml() {
  const bid = (location.pathname.match(/^\/b\/([^/]+)/) || [])[1];
  return `<p class="sub" style="margin-top:12px">資料に貼るときは画像、バックアップやほかの図への移し替えは JSON を使います。</p>
    <div class="row"><button class="btn small" type="button" id="ex-png">画像（PNG）</button><button class="btn small" type="button" id="ex-svg">画像（SVG）</button>${bid ? `<a class="btn small" href="${esc((window.erProfile ? window.erProfile.withAs : (u) => u)("/api/b/" + bid + "/export"))}" download>JSON（控え）</a>` : window.__flowSave ? `<button class="btn small" type="button" id="ex-json">JSON（控え）</button>` : ""}</div>
    <p class="note">画像は、図の全体（選んでいる所だけでなく）を白い背景で書き出します。PNG は2倍の細かさです。</p>`;
}
function wirePanel() {
  const one = selOne(), nIds = selIds("n");
  const q = (s) => panel.querySelector(s), qa = (s) => panel.querySelectorAll(s);
  const ohp = q("#open-help-pic"); if (ohp) ohp.onclick = () => window.HelpKit.open("kind"); // 使い方（絵つき）
  const editNodes = (fn) => { if (!canWrite) return; const ch = nIds.map((id) => { const n = S.nodes.get(id); return n ? putN(id, fn({ ...n })) : null; }).filter(Boolean); if (ch.length) apply(ch); renderPanel(true); };
  qa("[data-tabgroup=ov]").forEach((b) => (b.onclick = () => { ovTab = b.dataset.tab; renderPanel(true); }));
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
  const pfn = q("#p-fsn"); if (pfn) { pfn.onchange = () => { if (nIds.length === 1) setNodeFs(nIds[0], +pfn.value); }; pfn.onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); pfn.blur(); } }; }
  const pb = q("#p-bold"); if (pb) pb.onclick = () => editNodes((n) => { if (n.bold) delete n.bold; else n.bold = true; return n.shape === "text" ? fitText(n) : n; });
  const pw = q("#p-w"), ph = q("#p-h"); if (pw) pw.onchange = () => editNodes((n) => ({ ...n, w: Math.max(40, +pw.value || n.w) })); if (ph) ph.onchange = () => editNodes((n) => ({ ...n, h: Math.max(28, +ph.value || n.h) }));
  const pr = q("#p-ratio"); if (pr) pr.onclick = () => editNodes((n) => (n.iw && n.ih ? { ...n, h: Math.max(28, Math.round(n.w * n.ih / n.iw)) } : n));
  const pn = q("#p-nat"); if (pn) pn.onclick = () => editNodes((n) => (n.iw && n.ih ? { ...n, x: Math.round(n.x + (n.w - n.iw) / 2), y: Math.round(n.y + (n.h - n.ih) / 2), w: n.iw, h: n.ih } : n));
  const pf = q("#p-fit"); if (pf) pf.onclick = () => editNodes((n) => { const sz = FK.fitSize(n.shape, n.text, null, null, { fs: n.fs, icon: n.icon }); return { ...n, w: sz.w, h: sz.h }; });
  const pd = q("#p-dup"); if (pd) pd.onclick = () => { copySel(false); paste(); };
  const pc = q("#p-code"); if (pc) { pc.onchange = () => editNodes((n) => { const v = pc.value.trim().slice(0, 20); if (v) n.code = v; else delete n.code; return n; }); pc.onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pc.blur(); } }; }
  qa("[data-dev]").forEach((b) => (b.onclick = () => editNodes((n) => {
    // 端末を変える。大きさを変えていなければ、その端末の大きさに（まん中はそのまま）
    const v = b.dataset.dev, std = (d) => devSize("screen", d) || SHAPES.screen, was = std(n.dev), to = std(v);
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
  const pu = q("#p-url"); if (pu) { pu.onchange = () => editNodes((n) => { let v = pu.value.trim().slice(0, 2000); if (v && !/^https?:\/\//i.test(v) && /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v)) v = "https://" + v; if (v && /^https?:\/\//i.test(v)) n.url = v; else delete n.url; return n; }); pu.onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pu.blur(); } }; }
  const puo = q("#p-url-open"); if (puo && nIds.length === 1) puo.onclick = () => openUrl(nIds[0]);
  const prf = q("#p-refs"); if (prf && LINKS && nIds.length === 1) { const nid = nIds[0]; LINKS.wire(prf, (S.nodes.get(nid) || {}).refs, (refs) => { const n = S.nodes.get(nid); if (!n || !canWrite) return; const d = { ...n }; if (refs.length) d.refs = refs; else delete d.refs; apply([putN(nid, d)]); renderPanel(true); }, () => renderPanel()); }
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
    const len = (n) => (ax === "x" ? n.w : n.h), pos = (n) => (ax === "x" ? n.x : n.y);
    const total = pos(ns[ns.length - 1]) + len(ns[ns.length - 1]) - pos(ns[0]), gap = (total - ns.reduce((s, n) => s + len(n), 0)) / (ns.length - 1);
    let p = pos(ns[0]); apply(ns.map((n) => { const d = strip(n); d[ax] = Math.round(p); p += len(n) + gap; return putN(n.id, d); }));
  }));
  const pg = q("#p-group"); if (pg) pg.onclick = () => addFrame("group");
  // 矢印
  const editLink = (fn) => { if (!canWrite || !one || one[0] !== "l") return; const id = one.slice(2), l = S.links.get(id); if (!l) return; apply([putL(id, fn(clone(l)))]); renderPanel(true); };
  const pl = q("#p-label"); if (pl) { pl.onchange = () => editLink((l) => { if (pl.value.trim()) l.label = pl.value.trim(); else delete l.label; return l; }); pl.onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pl.blur(); } }; }
  qa("[data-line]").forEach((b) => (b.onclick = () => editLink((l) => { delete l.dash; delete l.bold; if (b.dataset.line === "dash") l.dash = true; if (b.dataset.line === "bold") l.bold = true; return l; })));
  qa("[data-arrow]").forEach((b) => (b.onclick = () => editLink((l) => ({ ...l, arrow: b.dataset.arrow }))));
  const pfl = q("#p-flip"); if (pfl) pfl.onclick = () => editLink((l) => ({ ...l, a: l.b, b: l.a }));
  qa("[data-lcolor]").forEach((b) => (b.onclick = () => editLink((l) => { if (b.dataset.lcolor) l.color = b.dataset.lcolor; else delete l.color; return l; })));
  qa("[data-side]").forEach((b) => (b.onclick = () => editLink((l) => { const e = b.dataset.side; l[e] = { t: l[e].t }; if (b.dataset.v) l[e].s = b.dataset.v; return l; })));
  // レーン・グループ
  const editFrame = (fn) => { if (!canWrite || !one || one[0] !== "f") return; const id = one.slice(2), f = S.frames.get(id); if (!f) return; apply([putF(id, fn({ ...f }))]); renderPanel(true); };
  const pfl2 = q("#p-flabel"); if (pfl2) { pfl2.onchange = () => editFrame((f) => ({ ...f, label: pfl2.value })); pfl2.onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); pfl2.blur(); } }; }
  qa("[data-fkind]").forEach((b) => (b.onclick = () => editFrame((f) => { const k = b.dataset.fkind; if (k === "group") { f.kind = "group"; delete f.dir; } else { f.kind = "lane"; f.dir = k === "vlane" ? "v" : "h"; } return f; })));
  qa("[data-fcolor]").forEach((b) => (b.onclick = () => editFrame((f) => ({ ...f, color: b.dataset.fcolor }))));
  const pfs = q("#p-fsel"); if (pfs) pfs.onclick = () => { const f = F(one.slice(2)); setSel([...S.nodes].filter(([, n]) => insideFrame(n, f)).map(([id]) => "n:" + id)); };
  // Mermaid
  const mt = q("#mm-text"); if (mt) mt.oninput = () => { mmDraft = mt.value; mmArm = false; };
  const mAdd = q("#mm-add"); if (mAdd) mAdd.onclick = () => importMermaid(false);
  const mRep = q("#mm-replace"); if (mRep) mRep.onclick = () => { if (!mmArm) { mmArm = true; renderPanel(true); return; } mmArm = false; importMermaid(true); };
  for (const id of ["#mm-out", "#mm-out2"]) { const b = q(id); if (b) b.onclick = async () => { mmDraft = FK.toMermaid(boardObj(), { dir: b.dataset.dir }); try { await navigator.clipboard.writeText(mmDraft); mmMsg = "✓ 書き出して、コピーしました"; } catch (_) { mmMsg = "書き出しました（コピーはできませんでした。欄から選んでコピーしてください）"; } renderPanel(true); }; }
  // 書き出し
  const ep = q("#ex-png"); if (ep) ep.onclick = () => exportImage("png");
  const es = q("#ex-svg"); if (es) es.onclick = () => exportImage("svg");
  const ej = q("#ex-json"); if (ej) ej.onclick = () => { const name = (pageTitle() || "flowchart").replace(/[\\/:*?"<>|]/g, "_"); window.__flowSave(`${name}.json`, new Blob([JSON.stringify({ type: kind(), ...boardObj(), votes: Object.fromEntries(S.votes), meta: Object.fromEntries(S.meta) }, null, 2)])); };
}
const boardObj = () => ({ nodes: Object.fromEntries(S.nodes), links: Object.fromEntries(S.links), frames: Object.fromEntries(S.frames) });
function importMermaid(replace) {
  const g = FK.parseMermaid(mmDraft);
  if (!g.nodes.length) { mmMsg = "図形が見つかりませんでした。flowchart TD のような1行目と、A --> B のような行があるか見てください"; renderPanel(true); return; }
  if (isScreen()) FK.asScreens(g); // 画面遷移図：四角は画面にする
  const b = contentBounds();
  const ox = replace || !b ? 0 : Math.round(b.x + b.w + 120), oy = replace || !b ? 0 : Math.round(b.y);
  const res = FK.layout(g, { x: ox, y: oy, idFor: (p) => uid(p) });
  if (isScreen()) { const m = (replace ? "S-01" : nextCode()).match(/^([A-Za-z]*)-(\d+)$/); FK.codeScreens(res.nodes, +m[2], m[1] || "S"); }
  for (const d of Object.values(res.nodes)) if (me && me.id) d.by = me.id;
  const ch = [];
  if (replace) { for (const id of S.nodes.keys()) ch.push(putN(id, null)); for (const id of S.links.keys()) ch.push(putL(id, null)); for (const id of S.frames.keys()) ch.push(putF(id, null)); }
  for (const [id, d] of Object.entries(res.frames)) ch.push(putF(id, d));
  for (const [id, d] of Object.entries(res.nodes)) ch.push(putN(id, d));
  for (const [id, d] of Object.entries(res.links)) ch.push(putL(id, d));
  setSel([]); apply(ch);
  mmMsg = `✓ 図形 ${Object.keys(res.nodes).length}・矢印 ${Object.keys(res.links).length}${Object.keys(res.frames).length ? "・レーン " + Object.keys(res.frames).length : ""} を作りました` + (g.errors.length ? `（読めなかった行：${g.errors.length}。${g.errors[0]}）` : "");
  renderPanel(true);
  const xs = Object.values(res.nodes).concat(Object.values(res.frames));
  const x0 = Math.min(...xs.map((n) => n.x)), y0 = Math.min(...xs.map((n) => n.y)), x1 = Math.max(...xs.map((n) => n.x + n.w)), y1 = Math.max(...xs.map((n) => n.y + n.h));
  fitTo({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, 40, 1);
}

/* ---------- 整える（自動で並べる） ---------- */
const menu = $("arr-menu");
function closeMenu() { menu.hidden = true; }
$("arrange").onclick = (ev) => {
  ev.stopPropagation();
  if (!menu.hidden) return closeMenu();
  const lanes = [...S.frames.values()].filter((f) => f.kind === "lane");
  const hl = lanes.filter((f) => f.dir !== "v").length, vl = lanes.filter((f) => f.dir === "v").length;
  const hint = selIds("n").length > 1 ? "選んだ図形だけ" : "図の全部";
  const nSt = selIds("n").filter((id) => (S.nodes.get(id) || {}).shape === "sticky").length;
  const boardItems = isBoard() ? (S.frames.size ? `<button type="button" data-arr="pack">レーン・箱の中の付箋を並べる<small>今の順</small></button><button type="button" data-arr="packv">レーン・箱の中の付箋を並べる<small>票の多い順</small></button>` : "")
    + `<button type="button" data-arr="grid">付箋を格子に並べる<small>${nSt > 1 ? "選んだ付箋" : "枠の外の付箋"}</small></button>` : "";
  menu.innerHTML = boardItems + (isBoard() && !S.links.size ? "" : (lanes.length ? `<button type="button" data-arr="lanes">${vl > hl ? "縦のレーン" : "横のレーン"}に沿って並べる<small>${hint}</small></button>` : "")
    + `<button type="button" data-arr="TD"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="6" y="1.5" width="6" height="3.5" rx="1"/><rect x="6" y="13" width="6" height="3.5" rx="1"/><path d="M9 5v8"/></svg>上から下へ並べる<small>${hint}</small></button>`
    + `<button type="button" data-arr="LR"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.5" y="7" width="4" height="4" rx="1"/><rect x="12.5" y="7" width="4" height="4" rx="1"/><path d="M5.5 9h7"/></svg>左から右へ並べる<small>${hint}</small></button>`);
  const r = $("arrange").getBoundingClientRect(), sr = stage.getBoundingClientRect();
  menu.style.left = Math.max(8, r.left - sr.left) + "px"; menu.style.top = "8px"; menu.hidden = false;
};
document.addEventListener("click", (ev) => { const t = ev.composedPath ? ev.composedPath()[0] : ev.target; if (!menu.hidden && !menu.contains(t) && t !== $("arrange")) closeMenu(); });
menu.addEventListener("click", (ev) => { const b = ev.target.closest("[data-arr]"); if (!b) return; closeMenu(); arrangeNow(b.dataset.arr); });
// 付箋ボード：レーン・箱の中の付箋を、すき間なく並べる（byVotes なら票の多い順）
function packBoard(byVotes) {
  if (!canWrite) return;
  const frames = [...S.frames].map(([id, f]) => ({ id, ...f })), small = frames.slice().sort((a, b) => a.w * a.h - b.w * b.h);
  const sts = [...S.nodes].filter(([, n]) => n.shape === "sticky").map(([id, n]) => ({ id, ...n }));
  const owner = new Map(); for (const n of sts) { const f = small.find((f) => insideFrame(n, f)); if (f) owner.set(n.id, f.id); }
  const ch = [], newH = new Map(), GAP = 16, PAD = 20;
  for (const f of frames) {
    const mem = sts.filter((n) => owner.get(n.id) === f.id); if (!mem.length) continue;
    mem.sort(byVotes ? (a, b) => votesOf(b.id).length - votesOf(a.id).length || a.y - b.y || a.x - b.x : (a, b) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x);
    const head = isGroup(f) ? 30 : f.dir === "v" ? 44 : 0, left = !isGroup(f) && f.dir !== "v" ? 44 : 0;
    const cw = Math.max(...mem.map((n) => n.w)), room = f.w - left - PAD * 2;
    const cols = Math.max(1, Math.floor((room + GAP) / (cw + GAP))), x0 = f.x + left + PAD + Math.max(0, (room - (cols * cw + (cols - 1) * GAP)) / 2);
    let y = f.y + head + PAD;
    for (let i = 0; i < mem.length; i += cols) {
      const row = mem.slice(i, i + cols), rh = Math.max(...row.map((n) => n.h));
      row.forEach((n, j) => ch.push(putN(n.id, { ...strip(n), x: Math.round(x0 + j * (cw + GAP)), y: Math.round(y) })));
      y += rh + GAP;
    }
    const need = Math.ceil(y - GAP + PAD - f.y); if (need > f.h) newH.set(f.id, need);
  }
  // 横にならんだ縦のレーンは、高さをそろえる
  if (newH.size) {
    const vl = frames.filter((f) => !isGroup(f) && f.dir === "v");
    for (const f of vl) if (newH.has(f.id)) for (const o of vl) if (Math.abs(o.y - f.y) < 2 && (newH.get(o.id) || o.h) < newH.get(f.id)) newH.set(o.id, newH.get(f.id));
  }
  for (const [fid, h] of newH) ch.push(putF(fid, { ...S.frames.get(fid), h }));
  if (ch.length) apply(ch);
}
// 付箋を格子に並べる（選んだ付箋。選んでいなければ、枠の外の付箋）
function gridStickies() {
  if (!canWrite) return;
  let ids = selIds("n").filter((id) => (S.nodes.get(id) || {}).shape === "sticky");
  if (ids.length < 2) ids = [...S.nodes].filter(([, n]) => n.shape === "sticky" && ![...S.frames.values()].some((f) => insideFrame(n, f))).map(([id]) => id);
  if (ids.length < 2) { setStatus("err", "並べる付箋が2枚以上ありません（付箋を選ぶか、枠の外に置いてください）"); return; }
  const ns = ids.map(T).sort((a, b) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x);
  const cols = Math.ceil(Math.sqrt(ns.length)), cw = Math.max(...ns.map((n) => n.w)), GAP = 16;
  const x0 = Math.min(...ns.map((n) => n.x)), y0 = Math.min(...ns.map((n) => n.y));
  let y = y0; const ch = [];
  for (let i = 0; i < ns.length; i += cols) { const row = ns.slice(i, i + cols), rh = Math.max(...row.map((n) => n.h)); row.forEach((n, j) => ch.push(putN(n.id, { ...strip(n), x: x0 + j * (cw + GAP), y }))); y += rh + GAP; }
  apply(ch);
}
function arrangeNow(mode) {
  if (mode === "pack" || mode === "packv") return packBoard(mode === "packv");
  if (mode === "grid") return gridStickies();
  if (!canWrite || !S.nodes.size) return;
  const only = selIds("n").length > 1 ? new Set(selIds("n")) : null;
  const ids = [...S.nodes.keys()].filter((id) => !only || only.has(id));
  const ns = ids.map(T), b0 = { x: Math.min(...ns.map((n) => n.x)), y: Math.min(...ns.map((n) => n.y)) };
  const links = [...S.links.values()].filter((l) => ids.includes(l.a.t) && ids.includes(l.b.t)).map((l) => ({ a: l.a.t, b: l.b.t }));
  const ch = [];
  // グループ：前に中にいた図形を、並べたあとに包み直す
  const groups = [...S.frames].filter(([, f]) => isGroup(f)).map(([id, f]) => [id, f, ns.filter((n) => insideFrame(n, f)).map((n) => n.id)]);
  if (mode === "lanes") {
    const lanes = [...S.frames].filter(([, f]) => f.kind === "lane");
    const vert = lanes.filter(([, f]) => f.dir === "v").length > lanes.filter(([, f]) => f.dir !== "v").length;
    const use = lanes.filter(([, f]) => (f.dir === "v") === vert).sort((p, q) => (vert ? p[1].x - q[1].x : p[1].y - q[1].y));
    const laneOf = (n) => { const hit = use.find(([, f]) => insideFrame(n, f)); return hit ? hit[0] : null; };
    const res = FK.arrange({ nodes: ns.map((n) => ({ id: n.id, w: n.w, h: n.h, lane: laneOf(n) })), links }, { dir: vert ? "TD" : "LR", lanes: use.map(([id]) => id), laneMin: vert ? 220 : 150 });
    const first = use[0] ? use[0][1] : { x: b0.x, y: b0.y }, ox = first.x, oy = first.y, HEAD = 44, PAD = 32;
    const sx = vert ? 0 : HEAD + PAD, sy = vert ? HEAD + PAD : 0;
    const pos = new Map(); for (const n of ns) { const p = res.pos.get(n.id); pos.set(n.id, { x: ox + p.x + sx, y: oy + p.y + sy }); }
    for (const n of ns) ch.push(putN(n.id, { ...strip(n), ...pos.get(n.id) }));
    const len = vert ? Math.max(...ns.map((n) => pos.get(n.id).y + n.h)) - oy + PAD : Math.max(...ns.map((n) => pos.get(n.id).x + n.w)) - ox + PAD;
    for (const L of res.lanes) { const hit = use.find(([id]) => id === L.id); if (!hit) continue; const [fid, f] = hit; ch.push(putF(fid, vert ? { ...f, x: ox + L.start, y: oy, w: L.size, h: Math.max(len, f.h * 0 + 200) } : { ...f, x: ox, y: oy + L.start, w: Math.max(len, 400), h: L.size })); }
  } else {
    const res = FK.arrange({ nodes: ns.map((n) => ({ id: n.id, w: n.w, h: n.h })), links }, { dir: mode });
    for (const n of ns) { const p = res.pos.get(n.id); ch.push(putN(n.id, { ...strip(n), x: Math.round(b0.x + p.x), y: Math.round(b0.y + p.y) })); }
  }
  const after = new Map(ch.filter((c) => c.coll === "nodes").map((c) => [c.id, c.data]));
  for (const [gid, g, mem] of groups) { const ms = mem.map((id) => after.get(id) || S.nodes.get(id)).filter(Boolean); if (!ms.length) continue; const x0 = Math.min(...ms.map((n) => n.x)) - 28, y0 = Math.min(...ms.map((n) => n.y)) - 44, x1 = Math.max(...ms.map((n) => n.x + n.w)) + 28, y1 = Math.max(...ms.map((n) => n.y + n.h)) + 28; ch.push(putF(gid, { ...g, x: x0, y: y0, w: x1 - x0, h: y1 - y0 })); }
  // 矢印のつなぐ辺は自動に戻す（並べ方が変わるので）
  for (const [lid, l] of S.links) if (ids.includes(l.a.t) && ids.includes(l.b.t) && (l.a.s || l.b.s)) ch.push(putL(lid, { ...l, a: { t: l.a.t }, b: { t: l.b.t } }));
  apply(ch);
  setTimeout(fitAll, 30);
}

/* ---------- 画像で書き出す ---------- */
// 図に置いた画像は、URL のままだと書き出したファイルで見えないので、中身（data: URL）にする
const imgData = new Map();
async function inlineImages(root) {
  for (const im of root.querySelectorAll("image.pic")) {
    const href = im.getAttribute("href"), key = im.getAttribute("data-img") || href;
    try {
      if (!imgData.has(key)) { const bl = await (await fetch(href)).blob(); imgData.set(key, await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(bl); })); }
      im.setAttribute("href", imgData.get(key));
    } catch (_) {}
  }
}
async function exportImage(type) {
  const b = contentBounds(); if (!b) return;
  const keep = new Set(SEL), ed = editing; SEL.clear(); sel = null; editing = null; render();
  const pad = 32, W = Math.ceil(b.w + pad * 2), H = Math.ceil(b.h + pad * 2);
  const out = document.createElementNS(NS, "svg");
  out.setAttribute("xmlns", NS); out.setAttribute("width", W); out.setAttribute("height", H); out.setAttribute("viewBox", `${b.x - pad} ${b.y - pad} ${W} ${H}`);
  out.innerHTML = `<style>text{font-family:"Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif}</style>` + svg.querySelector("defs").outerHTML + `<rect x="${b.x - pad}" y="${b.y - pad}" width="${W}" height="${H}" fill="#ffffff"/>`;
  for (const g of [gF, gE, gN, gL]) out.appendChild(g.cloneNode(true));
  out.querySelectorAll(".port, .hit, .border, .vote.zero, .ref-badge").forEach((n) => n.remove());
  SEL.clear(); keep.forEach((k) => SEL.add(k)); sel = SEL.size ? { size: SEL.size } : null; editing = ed; requestRender();
  await inlineImages(out);
  const text = new XMLSerializer().serializeToString(out), name = (pageTitle() || "flowchart").replace(/[\\/:*?"<>|]/g, "_");
  const dl = (blob, ext) => { if (window.__flowSave) return window.__flowSave(`${name}.${ext}`, blob); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name}.${ext}`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  if (type === "svg") return dl(new Blob([text], { type: "image/svg+xml" }), "svg");
  const img = new Image(), scale = 2;
  img.onload = () => { const c = document.createElement("canvas"); c.width = W * scale; c.height = H * scale; const x = c.getContext("2d"); x.scale(scale, scale); x.drawImage(img, 0, 0); c.toBlob((bl) => bl && dl(bl, "png"), "image/png"); };
  img.onerror = () => setStatus("err", "画像にできませんでした");
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text);
}

/* ---------- 題名 ---------- */
const titleIn = $("title");
function renderHead() {
  if (ROOT.activeElement !== titleIn) titleIn.value = pageTitle(); titleIn.readOnly = !canWrite;
  const K = KINDS[kind()], kb = $("kind"), sw = canSwitchKind();
  if (kb) { kb.innerHTML = K.icon + esc(K.name) + (sw ? IC("chevron", "sm") : ""); kb.style.background = K.bg; kb.style.color = K.fg; kb.classList.toggle("can", sw); kb.title = sw ? "図の種類を変える（中身はそのまま）" : ""; kb.disabled = !sw; }
  svg.setAttribute("aria-label", K.name);
  if (!window.__view) document.title = pageTitle() + "｜" + K.name;
}
titleIn.addEventListener("keydown", (ev) => { if (ev.key === "Enter") titleIn.blur(); if (ev.key === "Escape") { titleIn.value = pageTitle(); titleIn.blur(); } });
titleIn.addEventListener("change", () => { const v = titleIn.value.trim(); if (!v || v === pageTitle()) { titleIn.value = pageTitle(); return; } const p = S.meta.get("page") || {}; apply([{ coll: "meta", id: "page", data: { ...p, title: v.slice(0, 200), sub: p.sub || "" } }]); renderHead(); if (window.__onFlowTitle) window.__onFlowTitle(v.slice(0, 200)); });
if (/^\/b\//.test(location.pathname)) { const bk = $("back"); bk.hidden = false; bk.href = window.erProfile ? window.erProfile.withAs("/") : "/"; }

/* ---------- 変更の履歴（public/lib/history.js） ---------- */
const CONTENT = ["nodes", "links", "frames", "meta"];
const snapshotNow = () => Object.fromEntries(CONTENT.map((c) => [c, Object.fromEntries([...S[c]].map(([id, v]) => [id, clone(v)]))]));
let histStore = null;
async function getHist() {
  if (histStore) return histStore;
  let s = null; try { s = await FLOW_USE("history"); } catch (_) {} // アプリ：/api/b/<id>/history
  histStore = s || (window.ErHistory && db ? window.ErHistory.dbStore(db) : null); // アーティファクト：保存先の history
  return histStore;
}
const histOpts = (store) => ({
  store, snapshot: snapshotNow, kind: kind(), title: pageTitle(), me, nameOf, canWrite, save: window.__flowSave,
  restore: async (snap) => { const ch = window.ErHistory.changesTo(snapshotNow(), snap, CONTENT).filter((c) => !c.data || VALID[c.coll](c.data)); setSel([]); apply(ch); return ch.length; },
});
$("hist").onclick = async () => { const st = await getHist(); if (!st || !window.ErHistory) { setStatus("err", "履歴が使えません"); return; } window.ErHistory.open(histOpts(st)); };
// 開いたときの自動保存（読み込みが終わって少したってから。名前が分かってから）
function autoHist() { setTimeout(async () => { const st = await getHist(); if (st && window.ErHistory && loaded.nodes) window.ErHistory.auto(histOpts(st)); }, 1500); }

/* ---------- 図の種類を変える（自由ボード・フローチャート・付箋ボード・画面遷移図。中身は同じ形なのでそのまま） ---------- */
const BOARD_ID = (location.pathname.match(/^\/b\/([A-Za-z0-9_-]+)/) || [])[1] || null;
const canSwitchKind = () => canWrite && !!(window.__onKindChange || BOARD_ID);
const kindMenu = $("kind-menu");
$("kind").onclick = (ev) => {
  ev.stopPropagation(); if (!canSwitchKind()) return;
  if (!kindMenu.hidden) { kindMenu.hidden = true; return; }
  kindMenu.innerHTML = Object.entries(KINDS).map(([k, v]) => `<button type="button" class="kd${k === kind() ? " on" : ""}" data-kind="${k}"><span class="ic" style="background:${v.bg};color:${v.fg}">${v.icon}</span><span><b>${esc(v.name)}${k === kind() ? "（いま）" : ""}</b><small>${esc(v.sub || "")}</small></span></button>`).join("");
  const r = $("kind").getBoundingClientRect(), sr = stage.getBoundingClientRect();
  kindMenu.style.left = Math.max(8, r.left - sr.left) + "px"; kindMenu.style.top = "8px"; kindMenu.hidden = false;
};
kindMenu.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-kind]"); if (!b) return;
  kindMenu.hidden = true; const k = b.dataset.kind; if (k === kind()) return;
  try {
    if (window.__onKindChange) await window.__onKindChange(k); // アーティファクト：図の一覧（flows）に入れる
    else { const r = await fetch((window.erProfile ? window.erProfile.withAs : (u) => u)("/api/boards/" + BOARD_ID), { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: k }) }); if (!r.ok) throw new Error(await r.text()); }
  } catch (e) { setStatus("err", "種類を変えられませんでした"); return; }
  window.__flowKind = k; rekind(); setStatus("idle", KINDS[k].name + "にしました");
});
document.addEventListener("click", (ev) => { const t = ev.composedPath ? ev.composedPath()[0] : ev.target; if (!kindMenu.hidden && !kindMenu.contains(t) && !$("kind").contains(t)) kindMenu.hidden = true; });
// 種類が変わったとき：置く物・右の欄・題名の印を作り直す（中身はそのまま）
function rekind() { ovTab = null; renderPalette(); renderHead(); renderPanel(true); requestRender(); emptyCheck(); refreshFaces(); }

/* ---------- 付箋の上のバー（色・書く・消す。付箋ボードなら投票も）。public/lib/ui-kit.js ---------- */
const stk = $("stk");
function stkNode() { const one = selOne(); if (!one || one[0] !== "n") return null; const id = one.slice(2), n = S.nodes.get(id); return n && (n.shape === "sticky" || n.shape === "text") ? { id, n: curNode(id) } : null; } // 付箋とテキスト
function renderStk() {
  const t = stkNode();
  if (!t || !canWrite || (drag && (drag.kind === "move" || drag.kind === "resize"))) { stk.hidden = true; stk.innerHTML = ""; return; }
  const vs = isBoard() ? votesOf(t.id) : null;
  const tx = t.n.shape === "text"; // テキスト：背景（なし・付箋の色）・文字の色・大きさ・位置。付箋の大きさのボタンは出さない
  stk.innerHTML = UI.stickyBarHtml({ label: tx ? "テキスト" : "付箋", clear: tx, color: tx ? (t.n.bg && STICKY_C[t.n.bg] ? t.n.bg : "none") : t.n.color, editing: !!(editing && editing.kind === "n" && editing.id === t.id), menu: stkPal || null, ink: t.n.ink, fs: t.n.fs, align: t.n.align, alignDef: "center", valign: t.n.valign, valignDef: "middle", w: tx ? null : t.n.w, h: t.n.h, confirm: stkDel, vote: vs && !tx ? { n: vs.length, mine: !!(canVote() && vs.includes(me.id)), can: canVote() && (vs.includes(me.id) || votesLeft() !== 0) } : null });
  stk.hidden = false; placeStk();
}
function placeStk() {
  if (stk.hidden) return; const t = stkNode(); if (!t) return;
  const k = view.k, sx = t.n.x * k + view.x, sy = t.n.y * k + view.y, r = stage.getBoundingClientRect(), bar = stk.querySelector(".stk-bar"), bh = bar ? bar.offsetHeight : 40;
  let top = sy - bh - 14; if (top < 8) top = sy + t.n.h * k + 14;
  stk.style.left = Math.max(8, Math.min(sx, r.width - (stk.offsetWidth || 280) - 8)) + "px"; stk.style.top = top + "px";
}
// 文字の大きさを数字で（バーの「文字の大きさ」の欄）
stk.addEventListener("change", (ev) => { const i = ev.target.closest("[data-stk-fsn]"), t = stkNode(); if (!i || !t || !canWrite) return; setNodeFs(t.id, +i.value); renderStk(); });
stk.addEventListener("keydown", (ev) => { if (ev.target.closest("[data-stk-fsn]")) { ev.stopPropagation(); if (ev.key === "Enter") ev.target.blur(); } });
// 文字の大きさを変える（8〜120px）。テキストは幅と高さを文字に合わせ、ほかは文字が入りきるように高さだけ伸ばす
function setNodeFs(id, v) {
  const n = S.nodes.get(id); if (!n || !isFinite(v)) return;
  const fs = Math.max(UI.FS_MIN, Math.min(UI.FS_MAX, Math.round(v * 2) / 2)), d = { ...n, fs }; if (fs === 13.5) delete d.fs;
  if (d.shape === "text") fitText(d); else { const sz = FK.fitSize(d.shape, d.text, d.w, d.h, { fs: d.fs, icon: d.icon }); d.h = Math.max(d.h, sz.h); }
  apply([putN(id, d)]); renderPanel(true);
}
stk.addEventListener("pointerdown", (ev) => ev.stopPropagation());
stk.addEventListener("mousedown", (ev) => ev.preventDefault()); // 書いている途中にバーを押しても、文字の欄から外れないように
stk.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-stk], [data-stk-color], [data-stk-ink], [data-stk-fs], [data-stk-align], [data-stk-valign], [data-stk-size]"), t = stkNode(); if (!b || !t || !canWrite) return;
  if (b.dataset.stkAlign) { const n = S.nodes.get(t.id); if (!n) return; const d = { ...n }; if (b.dataset.stkAlign === "center") delete d.align; else d.align = b.dataset.stkAlign; apply([putN(t.id, d)]); renderPanel(true); return renderStk(); } // 文字の位置（横）
  if (b.dataset.stkValign) { const n = S.nodes.get(t.id); if (!n) return; const d = { ...n }; if (b.dataset.stkValign === "middle") delete d.valign; else d.valign = b.dataset.stkValign; apply([putN(t.id, d)]); renderPanel(true); return renderStk(); } // 文字の位置（縦）
  if (b.dataset.stkColor) { // 付箋の色。テキストは背景（none＝なし）
    const n = S.nodes.get(t.id); if (!n) return;
    if (n.shape === "text") { const d = { ...n }; if (b.dataset.stkColor === "none") delete d.bg; else d.bg = b.dataset.stkColor; apply([putN(t.id, d)]); renderPanel(true); return renderStk(); }
    stkPal = false; apply([putN(t.id, { ...n, color: b.dataset.stkColor })]); return;
  }
  if (b.dataset.stkInk) { const n = S.nodes.get(t.id); if (!n) return; const d = { ...n }; if (b.dataset.stkInk === "auto") delete d.ink; else d.ink = b.dataset.stkInk; apply([putN(t.id, d)]); return renderStk(); } // 文字の色
  // 文字の大きさ：文字が入りきるように高さだけ伸ばす。付箋の大きさ：よく使う大きさ（中心はそのまま）
  if (b.dataset.stkFs) { setNodeFs(t.id, +b.dataset.stkFs); return renderStk(); }
  if (b.dataset.stkSize) { const n = S.nodes.get(t.id), z = UI.STICKY_SIZES.find(([k]) => k === b.dataset.stkSize); if (!n || !z) return; const [, , w, h] = z, d = { ...n, x: n.x + (n.w - w) / 2, y: n.y + (n.h - h) / 2, w, h }; const sz = FK.fitSize(d.shape, d.text, d.w, d.h, { fs: d.fs, icon: d.icon }); d.h = Math.max(d.h, sz.h); apply([putN(t.id, d)]); renderPanel(true); return renderStk(); }
  const a = b.dataset.stk;
  if (a === "palette" || a === "fs" || a === "align" || a === "size") { stkPal = stkPal === a ? false : a; stkDel = false; return renderStk(); }
  if (a === "edit") return startEdit("n", t.id);
  if (a === "done") { if (editing) commitEdit(); return; }
  if (a === "vote") return toggleVote(t.id);
  if (a === "del") { stkDel = true; stkPal = false; return renderStk(); }
  if (a === "del-cancel") { stkDel = false; return renderStk(); }
  if (a === "del-ok") { stkDel = false; if (editing) cancelEdit(); deleteSel(); }
});

/* ---------- 空のとき ---------- */
function showMsg(html) { const m = $("msg"); delete m.dataset.empty; m.hidden = !html; m.firstElementChild.innerHTML = html || ""; m.firstElementChild.style.pointerEvents = /<(button|a|input|textarea|select)\b/i.test(html || "") ? "" : "none"; } // ボタンのないお知らせは、下の図へダブルクリックなどを通す
function emptyCheck() {
  const EMPTY = {
    flow: `<b>まだ何もありません</b><br>左のパレットから図形を置くか、何もない所をダブルクリック。<br>右の欄の「Mermaid」タブに貼ると、まとめて作れます。`,
    board: `<b>まだ付箋がありません</b><br>左の色を押すか、何もない所をダブルクリック。<br>右の欄の「テンプレ」から、KPT などのレーンを作れます。`,
    free: `<b>まっさらなボードです</b><br>左のパレットから付箋・図形・画面・枠をなんでも置けます。<br>何もない所をダブルクリックすると付箋。種類は左上からあとで決められます。`,
    screen: `<b>まだ画面がありません</b><br>左の「画面」を押すか、何もない所をダブルクリック。<br>画面の青い丸から次の画面へドラッグすると、遷移の矢印になります。`,
  };
  if (loaded.nodes && loaded.frames && !S.nodes.size && !S.frames.size) { showMsg(canWrite ? EMPTY[kind()] : "まだ何もありません"); $("msg").dataset.empty = "1"; }
  else if ($("msg").dataset.empty) { showMsg(""); delete $("msg").dataset.empty; } // 空のときのお知らせだけ消す（ほかのお知らせは残す）
}

/*@@COLLAB@@*/

/* ---------- 読み込み ---------- */
let fitted = false;
let pendingFocus = LINKS && !window.__flowUse ? LINKS.takeGo() : null; // アプリ：/b/<id>#go-<図形の id> で開いたとき
async function start() {
  renderPanel(true);
  if (!window.__flowUse && (!window.claude || typeof window.claude.use !== "function")) { showMsg("保存先につながりません。図の一覧から開き直してください。"); setStatus("err", "保存先が使えません"); return; }
  db = await FLOW_USE("db");
  try { IMGS = (await FLOW_USE("images")) || false; } catch (_) { IMGS = false; } // 画像の保存先（アプリだけ）
  if (!db) { showMsg("保存先が使えません。"); setStatus("err", "保存先が使えません"); return; }
  try { const user = await FLOW_USE("user"); const c = user ? await user.can("data.write") : null; canWrite = c !== false; } catch (_) { canWrite = true; }
  setStatus(canWrite ? "idle" : "ro"); renderHead();
  $("palette").hidden = !canWrite; $("arrange").disabled = !canWrite;
  const timer = setTimeout(() => { if (window.__flowUse && window.__view !== "flow") return; if (!(loaded.nodes && loaded.links && loaded.frames)) { showMsg("保存先にまだ届きません。通信の状態を確かめてください。"); setStatus("err", "読み込めていません"); } }, 10000);
  db.collection("votes").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (VALID.votes(v)) m.set(d.id, v); } overlayPending("votes", m); S.votes = m; refreshFaces(); requestRender(); if (isBoard() && !editing) renderPanel(); }, () => {});
  db.collection("meta").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (VALID.meta(v)) m.set(d.id, v); } overlayPending("meta", m); S.meta = m; renderHead(); if (!SEL.size) renderPanel(); }, () => {});
  for (const coll of ["nodes", "links", "frames"]) {
    db.collection(coll).onSnapshot((snap) => {
      const m = new Map();
      for (const d of snap.docs) { const v = d.data(); if (VALID[coll](v)) m.set(d.id, v); }
      overlayPending(coll, m);
      S[coll] = m; loaded[coll] = true;
      if (coll === "nodes") refreshFaces();
      for (const k of [...SEL]) { const c2 = { n: "nodes", l: "links", f: "frames" }[k[0]]; if (c2 === coll && !m.has(k.slice(2))) SEL.delete(k); }
      sel = SEL.size ? { size: SEL.size } : null;
      if (loaded.nodes && loaded.links && loaded.frames) {
        clearTimeout(timer);
        if ($("status").textContent === "読み込み中…") setStatus(canWrite ? "idle" : "ro");
        if (!fitted) { fitted = true; if (S.nodes.size || S.frames.size) fitAll(); autoHist(); }
        if (pendingFocus && S.nodes.has(pendingFocus)) { const f = pendingFocus; pendingFocus = null; goNode(f); } // 別の図のリンクから来たとき
        emptyCheck();
      }
      requestRender(); renderPanel();
    }, (err) => { clearTimeout(timer); loaded[coll] = true; showMsg("保存先から読み込めませんでした（" + esc(err && err.code) + "）。"); setStatus("err", "読み込めませんでした"); });
  }
  initCollab().then(refreshFaces);
}
// 付箋ボード：書いた人・投票した人の名前と顔を引く（まだ知らない人だけ）
function refreshFaces() {
  if (!isBoard()) return;
  const ids = new Set(); for (const n of S.nodes.values()) if (n.by) ids.add(n.by); for (const v of S.votes.values()) ids.add(v.by);
  const need = [...ids].filter((id) => !PROF.has(id)); if (need.length) resolveProfiles(need).then(() => { requestRender(); if (!SEL.size || selOne()) renderPanel(); });
}
window.addEventListener("resize", () => requestRender());
// 別のフローチャートに切りかえるとき（アーティファクト）：手元の状態を空にして、全体を見る表示に戻す
window.__flowApp = {
  busy: () => pendingWrites > 0,
  reset() {
    if (editing) cancelEdit();
    drag = null; nodesOver = null; CLIP = null;
    SEL.clear(); sel = null; undoStack.length = 0; redoStack.length = 0; PEND.clear();
    S.nodes = new Map(); S.links = new Map(); S.frames = new Map(); S.meta = new Map(); S.votes = new Map();
    loaded.nodes = loaded.links = loaded.frames = false; fitted = false; RC = { key: "", out: new Map() };
    mmDraft = ""; mmMsg = ""; mmArm = false; ovTab = null; pendingFocus = null;
    if (typeof openTh !== "undefined" && openTh) closeThread();
    if (typeof cmMode !== "undefined" && cmMode) setCmMode(false);
    renderPalette(); // 図の種類（window.__flowKind）が変わったかもしれないので、置く物を作り直す
    showMsg(""); setStatus(canWrite ? "idle" : "ro"); renderHead(); requestRender(); renderPanel(true);
  },
  refit() { requestRender(); if (S.nodes.size || S.frames.size) fitAll(); },
  // 図どうしのリンク：その図形を選んで、まん中に（まだ読み込めていなければ、届いたら）
  focus(id) { if (S.nodes.has(id) && loaded.nodes) goNode(id); else pendingFocus = id; },
};
if (!window.__flowUse) window.__focusHere = (id) => window.__flowApp.focus(id);
applyView();
start();

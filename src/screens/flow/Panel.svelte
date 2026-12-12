<!-- 右の欄（フローチャート系）。何を出すかは engine/panel.ts の renderPanel が FUI.panel に入れる（v が変わるたびに欄を作り直す。前の innerHTML と同じ）
     押したとき・書いたときの動きは、出したあとに engine/panel.ts の wirePanel がつなぐ（id・data-* は前と同じ）。何も選んでいないときは PanelOverview.svelte -->
<svelte:options runes />
<script lang="ts">
  import { FA, FUI } from "./ui.svelte";
  import PanelOverview from "./PanelOverview.svelte";

  const UI = window.UIKit, FK = window.FlowKit;
  const IC = (n: string, c?: string) => UI.icon(n, c);
  const tf = (x: unknown): "true" | "false" => (x ? "true" : "false"); // aria-pressed などの "true"・"false"（前と同じく、いつも書く）
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const LAYERS = [["front", "toFront", "最前面"], ["forward", "forward", "前へ"], ["backward", "backward", "後ろへ"], ["back", "toBack", "最背面"]];
  const SIDES = [["", "自動"], ["T", "上"], ["R", "右"], ["B", "下"], ["L", "左"]];
  const DEVS = [["", "パソコン"], ["sp", "スマホ"], ["tb", "タブレット"]];
  const ARROWS = [["end", "→ 終わりに"], ["both", "↔ 両方"], ["none", "なし"]];
  const FKINDS = [["lane", "横のレーン"], ["vlane", "縦のレーン"], ["group", "グループ"]];
  const ICON_SIZES: [string, string, number][] = [["s", "小", 32], ["m", "中", 64], ["l", "大", 96], ["xl", "特大", 160]];
  const STICKY = UI.STICKY;
  const themes = () => Object.entries(FK.THEMES) as [string, { name: string; fill: string; stroke: string }][];
  const ring = (on: boolean) => (on ? ",0 0 0 3px #2563eb" : "");
</script>

{#snippet layerSec()}
  <section class="pn-sec"><h3>{@html IC("toFront")}重なり<small>{isMac ? "⌘] ⌘[・⌥⌘] ⌥⌘[" : "Ctrl+] Ctrl+[・Alt+Ctrl+] Alt+Ctrl+["}</small></h3><div class="row"><span class="seg" role="group" aria-label="重なりの順番">{#each LAYERS as [v, ic, t]}<button type="button" data-layer={v} title="{t}へ">{@html IC(ic)}{t}</button>{/each}</span></div></section>
{/snippet}
{#snippet valignSeg(cur: string | undefined)}
  <span class="seg" role="group" aria-label="文字の縦の位置">{#each UI.VALIGNS as [v, t, ic]}<button type="button" data-tvalign={v} aria-pressed={tf(cur === undefined ? false : (cur || "middle") === v)} title="文字を{t === "中央" ? "縦の中央" : t}に">{@html IC(ic)}{t}</button>{/each}</span>
{/snippet}
{#snippet talignSeg(cur: string | undefined)}
  <span class="seg" role="group" aria-label="文字の位置">{#each UI.ALIGNS as [v, t, ic]}<button type="button" data-talign={v} aria-pressed={tf(cur === undefined ? false : (cur || "center") === v)} title="文字を{t}に">{@html IC(ic)}{t}</button>{/each}</span>
{/snippet}
{#snippet sideSeg(end: string, cur: string | undefined)}
  <span class="seg" role="group">{#each SIDES as [v, t]}<button type="button" data-side={end} data-v={v} aria-pressed={tf((cur || "") === v)}>{t}</button>{/each}</span>
{/snippet}
{#snippet shapesGrid(cur: string | null)}
  <div class="grid-shapes" id="p-shapes">{#each FK.SHAPE_KEYS as k}<button type="button" data-shape={k} aria-pressed={tf(cur === k)} title={FK.SHAPES[k].label} aria-label={FK.SHAPES[k].label}>{@html FA.mini(k)}</button>{/each}</div>
{/snippet}
{#snippet swatches(cur: string | null, attr: string)}
  {#each themes() as [k, t]}<button type="button" {...{ [attr]: k }} aria-pressed={tf(cur === k)} title={t.name} aria-label={t.name} style="background:{t.fill};box-shadow:0 0 0 1px {t.stroke}{ring(cur === k)}"></button>{/each}
{/snippet}
{#snippet stickySw(cur: string | null)}
  {#each Object.keys(STICKY).filter((k) => k !== "white") as k}<button type="button" data-color={k} aria-pressed={tf((cur || "yellow") === k)} title={STICKY[k].name} aria-label="付箋の色：{STICKY[k].name}" style="background:{STICKY[k].fill};box-shadow:0 0 0 1px rgba(0,0,0,.14){ring((cur || "yellow") === k)}"></button>{/each}
{/snippet}
{#snippet urlRow(n: Record<string, any>, ro: boolean)}
  <div class="lbl">URL<small>Figma・資料など。角の印から開けます</small></div><div class="row" style="flex-wrap:nowrap"><input type="text" id="p-url" value={n.url || ""} placeholder="https://www.figma.com/…" readonly={ro}>{#if n.url}<button class="btn small" type="button" id="p-url-open" style="flex:none;white-space:nowrap">{@html IC("open")}開く</button>{/if}</div>
{/snippet}
{#snippet refsBlock(refs: string | null)}
  {#if refs !== null}<div class="lbl">ほかの図へ<small>押すとその図を開きます</small></div><div id="p-refs">{@html refs}</div>{/if}
{/snippet}
{#snippet dupDel()}
  <button class="btn small" type="button" id="p-dup">{@html IC("copy")}複製</button><button class="btn small danger" type="button" id="p-del">{@html IC("trash")}消す</button>
{/snippet}
{#snippet sizeRow(n: Record<string, any>, min: number, minH: number)}
  <label>幅 <input type="number" id="p-w" value={Math.round(n.w)} min={min} step="8"></label><label>高さ <input type="number" id="p-h" value={Math.round(n.h)} min={minH} step="8"></label>
{/snippet}

<aside id="panel" aria-label="編集">{#key FUI.panel.v}{@const P = FUI.panel}
  {#if P.mode === "node" && P.n.shape === "image"}
    {@const n = P.n}{@const nat = n.iw && n.ih ? `${n.iw}×${n.ih}` : ""}
    <div class="pn-head"><span class="pn-kind">{@html IC("image")}画像</span></div>
    <h2>{n.name || "画像"}</h2>
    <p class="sub">角をドラッグすると、縦横の比率を保ったまま大きさを変えられます（⇧ を押しながらだと自由に）。ほかのアプリでコピーした画像は ⌘V、画像のファイルは図の上にドラッグで置けます。</p>
    <section class="pn-sec"><h3>{@html IC("resize")}大きさ{#if nat}<small>元の画像：{nat}</small>{/if}</h3>
      <div class="row">{@render sizeRow(n, 40, 28)}</div>
      <div class="row" style="margin-top:8px">{#if n.iw && n.ih}<button class="btn small" type="button" id="p-ratio">元の比率に戻す</button><button class="btn small" type="button" id="p-nat">元の大きさ</button>{/if}</div></section>
    <section class="pn-sec"><h3>{@html IC("link")}リンク</h3>{@render urlRow(n, P.ro)}{@render refsBlock(P.refs)}</section>
    {@render layerSec()}
    <div class="pn-foot">{@render dupDel()}</div>
  {:else if P.mode === "node" && P.n.shape === "icon"}
    {@const n = P.n}{@const cur = Math.round(Math.max(n.w, n.h))}{@const ink = n.ink || "dark"}
    <div class="pn-head"><span class="pn-kind">{@html IC("sparkle")}アイコン</span></div>
    <h2>{String(n.src || "").split(":").pop() || "アイコン"}</h2>
    <p class="sub">角をドラッグすると、比率を保ったまま大きさを変えられます。ダブルクリックで別のアイコンに替えられます。</p>
    {#if n.mono !== false}<section class="pn-sec"><h3>{@html IC("sticky")}色</h3><div class="swatches" id="p-iink">{#each FA.iconInks() as it}<button type="button" data-iink={it.k} aria-pressed={tf(ink === it.k)} title={it.t} aria-label="アイコンの色：{it.t}" style="background:{it.c};box-shadow:0 0 0 1px {it.k === "white" ? "#c9c9c2" : it.c}{ring(ink === it.k)}" disabled={P.ro}></button>{/each}</div></section>
    {:else}<section class="pn-sec"><h3>{@html IC("sticky")}色</h3><p class="note" style="margin:0">色つきのアイコンなので、色は変えられません。</p></section>{/if}
    <section class="pn-sec"><h3>{@html IC("resize")}大きさ</h3>
      <div class="row" style="margin-bottom:8px"><span class="seg" role="group" aria-label="アイコンの大きさ">{#each ICON_SIZES as [, t, z]}<button type="button" data-isz={z} aria-pressed={tf(cur === z)} title="{z}px" disabled={P.ro}>{t}</button>{/each}</span></div>
      <div class="row">{@render sizeRow(n, 16, 16)}</div></section>
    <section class="pn-sec"><h3>{@html IC("sparkle")}アイコン</h3>
      {#if !P.ro}<div class="row"><button class="btn small" type="button" id="p-ireplace">{@html IC("search")}別のアイコンに替える</button></div>{/if}
      <p class="note">{n.set || String(n.src || "").split(":")[0]}{n.lic ? `・ライセンス ${n.lic}` : ""}{window.IconKit && window.IconKit.local && window.IconKit.local() ? "" : "（Iconify から）"}</p></section>
    <section class="pn-sec"><h3>{@html IC("link")}リンク</h3>{@render urlRow(n, P.ro)}</section>
    {@render layerSec()}
    <div class="pn-foot">{@render dupDel()}</div>
  {:else if P.mode === "node"}
    {@const n = P.n}{@const st = n.shape === "sticky"}{@const scr = P.scr}{@const bst = P.board && st}
    {@const title = n.shape === "modal" ? FK.SHAPES.modal.label : scr ? (n.dev === "sp" ? "画面（スマホ）" : n.dev === "tb" ? "画面（タブレット）" : P.screen ? "画面（パソコン）" : FK.SHAPES.screen.label) : st ? "付箋" : FK.SHAPES[n.shape].label}
    {@const first = String(n.text || "").split("\n")[0].trim()}{@const sk = UI.sizeKey(n.w, n.h)}
    {@const ic = n.icon ? FA.icons().find((x) => x.k === n.icon) : undefined}
    <div class="pn-head"><span class="pn-kind">{@html IC(st ? "sticky" : scr ? "screen" : "flow")}{st ? "付箋" : scr ? title : "図形：" + FK.SHAPES[n.shape].label}</span>{#if scr && n.code}<span class="code-chip">{n.code}</span>{/if}</div>
    <h2>{first ? (first.length > 30 ? first.slice(0, 30) + "…" : first) : st ? "（まだ何も書いていません）" : title}</h2>
    <p class="sub">{st ? "文字は付箋の上で直接書きます（ダブルクリック・Enter）。色・文字・大きさ・消すは、付箋の上のバーからもできます。" + (bst ? "書いている途中の Tab で右、⇧Tab で下に付箋を足せます。" : "") : "ダブルクリックか Enter で、図の上で文字を直せます。Tab で下に次の" + (P.screen && scr ? "画面" : "図形") + "。"}</p>
    {#if scr}<section class="pn-sec"><h3>{@html IC("screen")}画面</h3><div class="lbl">画面ID</div><input type="text" id="p-code" value={n.code || ""} maxlength="20" placeholder="例: S-01" readonly={P.ro}>
      {#if n.shape === "screen"}<div class="lbl">端末</div><div class="row"><span class="seg" role="group">{#each DEVS as [v, t]}<button type="button" data-dev={v} aria-pressed={tf((n.dev || "") === v)}>{t}</button>{/each}</span></div>{/if}</section>{/if}
    <section class="pn-sec"><h3>{@html IC("textsize")}文字</h3>
      {#if !st}<textarea id="p-text" aria-label={scr ? "画面の名前" : "文字"} readonly={P.ro} value={n.text || ""}></textarea>{/if}
      <div class="row" style="margin-top:{st ? 0 : 8}px"><span class="seg" role="group" aria-label="文字の大きさ">{#each UI.FS as [v, t]}<button type="button" data-fs={v} aria-pressed={tf((n.fs || 13.5) === v)}>{t}</button>{/each}</span><span class="seg"><button type="button" id="p-bold" aria-pressed={tf(n.bold)}><b>B</b> 太字</button></span></div>
      <div class="row" style="margin-top:8px"><label class="fsn">数字で <input type="number" id="p-fsn" min={UI.FS_MIN} max={UI.FS_MAX} step="1" value={n.fs || 13.5}> px</label></div>
      <div class="row" style="margin-top:8px">{@render talignSeg(n.align)}{@render valignSeg(n.valign)}</div></section>
    {#if bst && P.vote}{@const V = P.vote}<section class="pn-sec"><h3>{@html IC("vote")}投票</h3><div class="lbl">投票<span>{V.count} 票</span></div>
      <div class="row"><button class="btn small" class:primary={V.mine} type="button" id="p-vote" disabled={!(V.can && (V.mine || V.left !== 0))}>{V.mine ? "● 投票済み（押すと取り消す）" : "● 投票する（V）"}</button>{#if V.can && V.left >= 0}<span class="note" style="margin:0">残り {V.left} 票</span>{/if}</div>
      {#if V.count}<div class="voters">{#each V.voters as u}<img alt={u.name} title={u.name} src={u.face}>{/each}</div>{/if}</section>{/if}
    {#if !st}<section class="pn-sec"><h3>{@html IC("frame")}見た目</h3>
      <div class="lbl">形</div>{@render shapesGrid(n.shape)}
      {#if n.shape === "text"}<div class="lbl">背景</div><div class="swatches" id="p-tbg"><button type="button" data-tbg="" aria-pressed={tf(!n.bg)} title="なし（透明）" aria-label="背景：なし（透明）" style="background:#fff linear-gradient(135deg,transparent 45%,#e5484d 45%,#e5484d 55%,transparent 55%)"></button>{#each Object.keys(STICKY) as k}<button type="button" data-tbg={k} aria-pressed={tf(n.bg === k)} title={STICKY[k].name} aria-label="背景：{STICKY[k].name}" style="background:{STICKY[k].fill}"></button>{/each}</div>
        <div class="lbl">文字の色</div><div class="swatches" id="p-tink">{#each UI.INKS as [k, t, v]}<button type="button" data-tink={k} aria-pressed={tf((n.ink || "") === k)} title={t} aria-label="文字の色：{t}" style="background:{v || UI.inkOf(n.bg || "none")}"></button>{/each}</div>
      {:else}<div class="lbl">色</div><div class="swatches" id="p-colors">{@render swatches(n.color, "data-color")}</div>
        <details class="pn-more" open={!!n.icon}><summary>{@html IC("chevron")}アイコン（{ic ? ic.label : "なし"}）</summary><div class="grid-icons" id="p-icons"><button type="button" data-icon="" aria-pressed={tf(!n.icon)} title="なし" aria-label="アイコンなし">なし</button>{#each FA.icons() as it}<button type="button" data-icon={it.k} aria-pressed={tf(n.icon === it.k)} title={it.label} aria-label={it.label}>{@html it.svg}</button>{/each}</div></details>{/if}</section>{/if}
    <section class="pn-sec"><h3>{@html IC("resize")}大きさ{#if st}<small>右下の角をドラッグでも</small>{/if}</h3>
      {#if st}<div class="row" style="margin-bottom:8px"><span class="seg" role="group" aria-label="付箋の大きさ">{#each UI.STICKY_SIZES as [k, t, w, h2]}<button type="button" data-psize={k} aria-pressed={tf(sk === k)} title="{w}×{h2}">{t}</button>{/each}</span></div>{/if}
      <div class="row">{@render sizeRow(n, 40, 28)}<button class="btn small" type="button" id="p-fit">文字に合わせる</button></div></section>
    <section class="pn-sec"><h3>{@html IC("link")}リンク</h3>{@render urlRow(n, P.ro)}{@render refsBlock(P.refs)}</section>
    {#if st && !P.board}<details class="pn-more"><summary>{@html IC("chevron")}付箋をほかの形にする</summary>{@render shapesGrid(n.shape)}</details>{/if}
    {@render layerSec()}
    <div class="pn-foot">{#if P.by}<span class="who"><img alt="" src={P.by.face}>{P.by.name}</span>{/if}{@render dupDel()}</div>
  {:else if P.mode === "multi"}
    <div class="pn-head"><span class="pn-kind">{@html IC("group")}まとめて</span></div><h2>{P.count} 個の{P.allSt ? "付箋" : "図形"}</h2><p class="sub">⇧ を押しながらクリック・ドラッグで、選ぶものを足せます。</p>
    {#if !(P.board && P.allSt)}<div class="lbl">形</div>{@render shapesGrid(null)}{/if}
    <div class="lbl">色</div><div class="swatches" id="p-colors">{#if P.allSt}{@render stickySw(null)}{:else}{@render swatches(null, "data-color")}{/if}</div>
    <div class="lbl">そろえる</div><div class="row"><span class="seg" role="group">{#each [["l", "左"], ["c", "横の中央"], ["r", "右"]] as [v, t]}<button type="button" data-align={v}>{t}</button>{/each}</span><span class="seg" role="group">{#each [["t", "上"], ["m", "縦の中央"], ["b", "下"]] as [v, t]}<button type="button" data-align={v}>{t}</button>{/each}</span></div>
    <div class="lbl">文字の位置</div><div class="row">{@render talignSeg(P.align)}{@render valignSeg(P.valign)}</div>
    <div class="lbl">重なり</div><div class="row"><span class="seg" role="group" aria-label="重なりの順番">{#each LAYERS as [v, ic, t]}<button type="button" data-layer={v}>{@html IC(ic)}{t}</button>{/each}</span></div>
    <div class="lbl">間を同じにする</div><div class="row"><span class="seg"><button type="button" data-dist="x">横に</button><button type="button" data-dist="y">縦に</button></span><button class="btn small" type="button" id="p-group">グループで囲む</button></div>
    <div class="pn-foot"><button class="btn small danger" type="button" id="p-del">{@html IC("trash")}消す</button></div>
  {:else if P.mode === "link"}
    {@const l = P.l}
    <div class="pn-head"><span class="pn-kind">{@html IC("link")}矢印</span></div><h2>矢印</h2><p class="sub">{P.from} → {P.to}<br>両端の白い丸をドラッグすると、つなぎ直せます。線の上の小さな四角をドラッグすると線を動かせます。文言はドラッグすると線にそって動きます。</p>
    <div class="lbl">文言</div><input type="text" id="p-label" value={l.label || ""} placeholder="例: はい／いいえ" readonly={P.ro}>
    <div class="lbl">線</div><div class="row"><span class="seg" role="group"><button type="button" data-line="solid" aria-pressed={tf(!l.dash && !l.bold)}><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="1.6"/></svg>実線</button><button type="button" data-line="dash" aria-pressed={tf(l.dash)}><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.5"/></svg>点線</button><button type="button" data-line="bold" aria-pressed={tf(l.bold && !l.dash)}><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="3.2"/></svg>太線</button></span></div>
    <div class="lbl">矢印</div><div class="row"><span class="seg" role="group">{#each ARROWS as [v, t]}<button type="button" data-arrow={v} aria-pressed={tf((l.arrow || "end") === v)}>{t}</button>{/each}</span><button class="btn small" type="button" id="p-flip" title="向きを逆にする">⇄ 逆向き</button></div>
    <div class="lbl">色</div><div class="swatches" id="p-lcolors"><button type="button" data-lcolor="" aria-pressed={tf(!l.color)} title="標準" aria-label="標準" style="background:#55554f"></button>{#each themes().filter(([k]) => k !== "white") as [k, t]}<button type="button" data-lcolor={k} aria-pressed={tf(l.color === k)} title={t.name} aria-label={t.name} style="background:{t.stroke}"></button>{/each}</div>
    <div class="lbl">つなぐ辺</div><div class="row" style="gap:4px 8px"><span style="font-size:12px;color:var(--muted);width:34px">始点</span>{@render sideSeg("a", l.a.s)}</div><div class="row" style="gap:4px 8px;margin-top:6px"><span style="font-size:12px;color:var(--muted);width:34px">終点</span>{@render sideSeg("b", l.b.s)}</div>
    {#if !P.ro && (l.c || l.lt != null)}<div class="lbl">形</div><div class="row"><button class="btn small" type="button" id="p-lauto" title="手で動かした線の形と文言の位置を、自動に戻します">{@html IC("wand")}線の形・文言の位置を自動に戻す</button></div>{/if}
    <div class="pn-foot"><button class="btn small danger" type="button" id="p-del">{@html IC("trash")}消す</button></div>
  {:else if P.mode === "frame"}
    {@const f = P.f}{@const g = f.kind === "group"}{@const fk = g ? "group" : f.dir === "v" ? "vlane" : "lane"}
    <div class="pn-head"><span class="pn-kind">{@html IC(g ? "group" : "frame")}{g ? "グループ" : "レーン"}</span></div><h2>{f.label || (g ? "グループ" : "レーン")}</h2><p class="sub">名前の帯をドラッグすると、中の図形ごと動きます。右下の角で大きさを変えられます。</p>
    <div class="lbl">名前</div><input type="text" id="p-flabel" value={f.label || ""} readonly={P.ro}>
    <div class="lbl">種類</div><div class="row"><span class="seg" role="group">{#each FKINDS as [v, t]}<button type="button" data-fkind={v} aria-pressed={tf(fk === v)}>{t}</button>{/each}</span></div>
    <div class="lbl">色</div><div class="swatches" id="p-fcolors">{@render swatches(f.color || "gray", "data-fcolor")}</div>
    <div class="pn-foot"><button class="btn small" type="button" id="p-fsel">中の図形を選ぶ</button><button class="btn small danger" type="button" id="p-del">{@html IC("trash")}消す（中の図形は残す）</button></div>
  {:else if P.mode === "count"}
    <h2>{P.count} 個を選んでいます</h2><div class="row" style="margin-top:12px"><button class="btn small danger" type="button" id="p-del">{@html IC("trash")}消す</button></div>
  {:else if P.mode === "overview"}
    <PanelOverview {P} />
  {/if}
{/key}</aside>

<!-- フローチャート系の画面（自由ボード・フローチャート・付箋ボード・画面遷移図）の枠。中身を描く・付箋の上のバー・コメント欄などは、動き（engine。TypeScript。main.ts が、この枠を出したあとに読み込む）が入れる
     上の道具のバーの「変わるところ」（種類・元に戻す・コメント・保存の知らせ・今見ている人・倍率）、パレット（Palette.svelte）・右の欄（Panel.svelte）・ヒント・お知らせ・図の種類と「整える」のメニューは ui.svelte.ts の FUI から描く。
     ほかは動き（engine）が中身を入れる（id は前と同じ） -->
<svelte:options runes />
<script lang="ts">
  import { FA, FUI } from "./ui.svelte";
  import Palette from "./Palette.svelte";
  import Panel from "./Panel.svelte";

  let stage: HTMLElement | undefined = $state(), kindBtn: HTMLElement | undefined = $state(), arrBtn: HTMLElement | undefined = $state();
  let kindMenu: HTMLElement | undefined = $state(), arrMenu: HTMLElement | undefined = $state();
  const leftOf = (b: HTMLElement | undefined) => (b && stage ? Math.max(8, b.getBoundingClientRect().left - stage.getBoundingClientRect().left) : 8); // メニューは押したボタンの下に出す

  // 図の種類のメニュー・「整える」のメニュー：開いたときの中身を engine からもらう（FA）
  function toggleKind() {
    if (!FA.canSwitchKind()) return;
    if (FUI.kindOpen) { FUI.kindOpen = false; return; }
    FUI.kindItems = FA.kindItems(); FUI.kindX = leftOf(kindBtn); FUI.kindOpen = true;
  }
  function toggleArr() {
    if (FUI.arrOpen) { FUI.arrOpen = false; return; }
    FUI.arrItems = FA.arrangeItems(); FUI.arrX = leftOf(arrBtn); FUI.arrOpen = true;
  }
  function pickKind(k: string) { FUI.kindOpen = false; FA.setKind(k); }
  function pickArr(a: string) { FUI.arrOpen = false; FA.arrange(a); }
  // メニューの外を押したら閉じる（Shadow DOM の中でも、押した物は composedPath の最初）。2つのボタンを押したときは、どちらのメニューもそのまま（前の作りと同じ）
  function docClick(ev: MouseEvent) {
    const t = (ev.composedPath ? ev.composedPath()[0] : ev.target) as Node;
    if (kindBtn?.contains(t) || arrBtn?.contains(t)) return;
    if (FUI.arrOpen && !arrMenu?.contains(t)) FUI.arrOpen = false;
    if (FUI.kindOpen && !kindMenu?.contains(t)) FUI.kindOpen = false;
  }
  const px = (x: number | null) => (x == null ? undefined : x + "px");
</script>

<svelte:document onclick={docClick} />

<header>
  <a class="back" id="back" href="/" hidden>← 図の一覧</a>
  <button class="kind" class:can={FUI.kind.can} id="kind" type="button" bind:this={kindBtn} onclick={toggleKind} aria-haspopup="menu" style:background={FUI.kind.bg} style:color={FUI.kind.fg} title={FUI.kind.title} disabled={FUI.kind.set ? !FUI.kind.can : undefined}>{@html FUI.kind.html}</button>
  <input class="t-in" id="title" aria-label="図の題名" value="フローチャート" autocomplete="off">
  <div class="tools">
    <button class="btn icon" id="undo" type="button" title="元に戻す（⌘Z）" aria-label="元に戻す" disabled={FUI.undoOff}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3 2.5 6l3 3"/><path d="M2.8 6H10a3.5 3.5 0 0 1 0 7H7"/></svg></button>
    <button class="btn icon" id="redo" type="button" title="やり直す（⇧⌘Z）" aria-label="やり直す" disabled={FUI.redoOff}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 3l3 3-3 3"/><path d="M13.2 6H6a3.5 3.5 0 0 0 0 7h3"/></svg></button>
    <span class="sep"></span>
    <button class="btn" id="arrange" type="button" bind:this={arrBtn} onclick={toggleArr} disabled={FUI.arrangeOff} title="矢印のつながりで自動で並べる"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="5" y="1.5" width="6" height="3.5" rx="1"/><rect x="1.5" y="11" width="5" height="3.5" rx="1"/><rect x="9.5" y="11" width="5" height="3.5" rx="1"/><path d="M8 5v3M4 11V8h8v3"/></svg>整える</button>
    <button class="btn" id="cm-mode" type="button" aria-pressed={FUI.cmMode} title="コメント（C）" data-ic="chat">コメント</button>
    <button class="btn" id="hist" type="button" title="変更の履歴（版を残す・戻す）"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 8a5.8 5.8 0 1 0 1.7-4.1"/><path d="M2 2.5v2.6h2.6"/><path d="M8 5v3.2l2.2 1.4"/></svg>履歴</button>
    <div class="search">
      <input id="q" type="search" placeholder="図の中を探す（⌘F）" autocomplete="off" aria-label="図の中を探す（図形・付箋・文字・レーン・グループ・矢印の文言）" title="図形・付箋・文字・レーン・グループ・矢印の文言から探します。Enter で次へ、⇧Enter で前へ、Esc で消す" role="combobox" aria-expanded="false" aria-controls="qlist">
      <ul id="qlist" role="listbox" hidden></ul>
    </div>
    <span class="status" class:err={FUI.statusErr} id="status" role="status">{FUI.status}</span>
    <div id="people" hidden={FUI.peopleHidden}>{#each FUI.people as p (p.id)}<button type="button" data-person={p.id} title={p.title} aria-label={p.label} style="border-color:{p.color}"><img alt="" src={p.src}></button>{/each}{#if FUI.peopleMore}<span class="more">+{FUI.peopleMore}</span>{/if}</div>
    <button class="btn icon pn-tog" id="pn-tog" type="button" data-ic="panel" aria-pressed="true" title="右の欄をしまう"></button>
  </div>
</header>
<main>
  <div id="stage" bind:this={stage}>
    <svg id="svg" aria-label="フローチャート" role="img">
      <defs>
        <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.6" flood-color="#1e1e14" flood-opacity=".10"/><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#1e1e14" flood-opacity=".07"/></filter>
        <clipPath id="face" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath>
        <filter id="sh2" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#5a4400" flood-opacity=".16"/><feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#5a4400" flood-opacity=".08"/></filter>
      </defs>
      <g id="world">
        <g id="gF"></g><g id="gE"></g><g id="gN"></g><g id="gL"></g><g id="gU"></g>
      </g>
    </svg>
    <Palette {stage} />
    <div id="tip" hidden={!FUI.tip.show} style:left={FUI.tip.left || undefined} style:top={FUI.tip.top || undefined}>{FUI.tip.label}{#if FUI.tip.kbd}<kbd>{FUI.tip.kbd}</kbd>{/if}</div>
    <div class="zoomer">
      <button type="button" id="z-out" aria-label="縮小" title="縮小（−）">−</button><span id="zv">{FUI.zoom}</span><button type="button" id="z-in" aria-label="拡大" title="拡大（＋）">＋</button>
      <button type="button" id="z-fit" aria-label="全体を見る" title="全体を見る（⇧1）"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg></button>
    </div>
    <div id="hint">{FUI.hint}</div>
    <textarea id="ted" hidden spellcheck="false" aria-label="図形の文字"></textarea>
    <div class="stk" id="stk" hidden></div>
    <div class="menu" id="kind-menu" hidden={!FUI.kindOpen} role="menu" bind:this={kindMenu} style:left={px(FUI.kindX)} style:top={FUI.kindX == null ? undefined : "8px"}>{#each FUI.kindItems as it (it.k)}<button type="button" class="kd" class:on={it.on} data-kind={it.k} onclick={() => pickKind(it.k)}><span class="ic" style="background:{it.bg};color:{it.fg}">{@html it.icon}</span><span><b>{it.name}{it.on ? "（いま）" : ""}</b><small>{it.sub}</small></span></button>{/each}</div>
    <div id="pins"></div>
    <div id="cursors"></div>
    <div id="thread" hidden></div>
    <div id="msg" hidden={!FUI.msg.html} data-empty={FUI.msg.empty ? "1" : undefined}><div style:pointer-events={FUI.msg.pe ?? undefined}>{@html FUI.msg.html}</div></div>
    <div class="menu" id="arr-menu" hidden={!FUI.arrOpen} role="menu" bind:this={arrMenu} style:left={px(FUI.arrX)} style:top={FUI.arrX == null ? undefined : "8px"}>{#each FUI.arrItems as it (it.a)}<button type="button" data-arr={it.a} onclick={() => pickArr(it.a)}>{#if it.a === "TD"}<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="6" y="1.5" width="6" height="3.5" rx="1"/><rect x="6" y="13" width="6" height="3.5" rx="1"/><path d="M9 5v8"/></svg>{:else if it.a === "LR"}<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.5" y="7" width="4" height="4" rx="1"/><rect x="12.5" y="7" width="4" height="4" rx="1"/><path d="M5.5 9h7"/></svg>{/if}{it.label}<small>{it.small}</small></button>{/each}</div>
  </div>
  <Panel />
</main>

<!-- カンバンの画面（/b/<図>。設計ボードツールでは Shadow DOM の中）。上に道具のバー、まん中に列が横に並ぶ、カードを押すと右に詳しい欄
     動きと状態は store.svelte.ts。id・class は前の画面（kanban.js）と同じ（上の帯 nav.ts・確かめる道具・設計ボードツールが使う） -->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import * as K from "./store.svelte";
  import { ST, V } from "./store.svelte";
  import Card from "./Card.svelte";
  import Drawer from "./Drawer.svelte";

  const IC = K.IC;
  const bv = $derived.by(() => { V.board; return K.boardView(); });
  const fv = $derived.by(() => { V.filters; return K.filterView(); });
  const pv = $derived.by(() => { V.people; return K.peopleView(); });
  const dv = $derived.by(() => { V.drawer; return K.drawerView(); });
  const cm = $derived.by(() => { V.menu; V.board; return ST.menu && ST.menu.startsWith("col:") ? K.colMenuView() : null; });

  let titleIn = $state<HTMLInputElement>(), qIn = $state<HTMLInputElement>(), boardEl = $state<HTMLElement>();

  // 題名（上の帯 nav.ts が、この欄をほかの場所へ動かすことがある。動かされても、ここから値を入れる）
  $effect(() => {
    V.head; const h = K.headView(); if (!titleIn) return;
    if ((K.ROOT as Document).activeElement !== titleIn) titleIn.value = h.title;
    titleIn.readOnly = h.ro;
    if (!window.__view) document.title = h.title + "｜カンバン";
  });
  // 描いたあと：足す欄に文字と、開いたときのフォーカス
  $effect(() => {
    bv;
    tick().then(() => {
      const cmp = K.ROOT.getElementById("cmp") as HTMLTextAreaElement | null; if (!cmp) return;
      const want = K.composer ? K.composer.text : ""; if (cmp.value !== want) cmp.value = want;
      if (K.takeComposerFocus()) { cmp.focus(); const p = cmp.value.length; cmp.setSelectionRange(p, p); }
    });
  });

  function titleKey(ev: KeyboardEvent) { ev.stopPropagation(); if (!titleIn) return; if (ev.key === "Enter") titleIn.blur(); if (ev.key === "Escape") { titleIn.value = K.pageTitle(); titleIn.blur(); } }
  function titleChange() { if (titleIn && !K.setTitle(titleIn.value)) titleIn.value = K.pageTitle(); }
  function qKey(ev: KeyboardEvent) { ev.stopPropagation(); if (ev.key === "Escape" && qIn) { qIn.value = ""; K.filter.q = ""; qIn.blur(); K.renderFilters(); K.render(); } }
  function popKey(ev: KeyboardEvent) {
    ev.stopPropagation();
    const fpop = K.ROOT.getElementById("f-pop")!, bs = [...fpop.querySelectorAll<HTMLElement>("button")], i = bs.indexOf((K.ROOT as Document).activeElement as HTMLElement);
    if (ev.key === "Escape") { ev.preventDefault(); K.closePop(true); }
    else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); const n = bs[(i + (ev.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]; if (n) n.focus(); }
  }
  // 盤の上のクリック・ダブルクリック・キー（前と同じく、盤でまとめて受ける）
  function boardClick(ev: MouseEvent) {
    const t = ev.target as Element;
    const ac = t.closest<HTMLElement>("[data-addcard]"); if (ac) return K.openComposer(ac.dataset.addcard!);
    if (t.closest("[data-cmpok]")) return K.addFromComposer();
    if (t.closest("[data-cmpx]")) return K.closeComposer();
    if (t.closest("[data-newcol]")) return K.addCol();
    const mo = t.closest<HTMLElement>("[data-colmore]"); if (mo) return K.toggleColMenu(mo.dataset.colmore!, mo);
  }
  function boardDbl(ev: MouseEvent) {
    const t = ev.target as Element;
    const h = t.closest<HTMLElement>(".col-head"); if (h && K.canWrite && !t.closest("button")) { K.startRename(h.dataset.colhead!); return; }
    const cs = t.closest<HTMLElement>(".cards"); if (cs && !t.closest(".card") && K.canWrite) K.openComposer(cs.dataset.cards!);
  }
  function boardKey(ev: KeyboardEvent) { const c = (ev.target as Element).closest && (ev.target as Element).closest<HTMLElement>(".card"); if (c && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); K.openDrawer(c.dataset.card!); } }
  function cmpKey(ev: KeyboardEvent) { ev.stopPropagation(); if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); K.addFromComposer(); } else if (ev.key === "Escape") K.closeComposer(); }
  // 列の名前の欄：出てきたら選んだ状態に。名前は出てきたときの値から（あとで変わっても、書いている途中の文字は消さない）
  function renameInit(n: HTMLInputElement, name: string) { n.value = name; n.focus(); n.select(); }
  function renameKey(ev: KeyboardEvent & { currentTarget: HTMLInputElement }) { ev.stopPropagation(); if (ev.key === "Enter" && !ev.isComposing) ev.currentTarget.blur(); if (ev.key === "Escape") K.cancelRename(); }
  function msgClick(ev: MouseEvent) { if ((ev.target as Element).closest("[data-defaults]")) K.makeDefaults(); }
  function popClick(ev: MouseEvent) {
    const b = (ev.target as Element).closest<HTMLElement>("[data-cm], [data-ex]"); if (!b) return;
    if (b.dataset.ex) { K.closeMenu(); K.exportAs(b.dataset.ex as "csv" | "json"); return; }
    K.colMenuAction(b.dataset.cm!, b.dataset.v);
  }

  onMount(() => {
    K.UI.decorate(K.ROOT === document ? document.body : (K.ROOT as ShadowRoot));
    // 開いている一覧・窓の外を押したら閉じる
    const outside = (ev: PointerEvent) => {
      const t = (ev.composedPath ? ev.composedPath()[0] : ev.target) as Element;
      const fpop = K.ROOT.getElementById("f-pop"), pop = K.ROOT.getElementById("pop");
      if (ST.fOpen && fpop && !fpop.contains(t) && !K.ROOT.getElementById("f-who")!.contains(t) && !K.ROOT.getElementById("f-label")!.contains(t)) K.closePop();
      if (ST.menu && pop && !pop.contains(t) && !(t.closest && t.closest("[data-colmore], #export"))) K.closeMenu();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", K.onKey);
    return () => { document.removeEventListener("pointerdown", outside, true); document.removeEventListener("keydown", K.onKey); };
  });
  const back = /^\/b\//.test(location.pathname); // アプリの図の画面なら「← 図の一覧」を出す
</script>

<header>
  <a class="back" id="back" href={back && window.erProfile ? window.erProfile.withAs("/") : "/"} hidden={!back}>← 図の一覧</a>
  <span class="kind"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="1" y="1.5" width="4" height="13" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="6" y="1.5" width="4" height="9" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="1.5" width="4" height="6" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>カンバン</span>
  <input class="t-in" id="title" aria-label="カンバンの題名" value="カンバン" autocomplete="off" bind:this={titleIn} onkeydown={titleKey} onchange={titleChange}>
  <div class="tools">
    <div class="find" role="search">
      <label class="fq" data-ic="search"><input type="search" id="q" placeholder="カードを探す" aria-label="カードを探す" autocomplete="off" bind:this={qIn} oninput={(e) => K.setQuery(e.currentTarget.value)} onkeydown={qKey}><kbd title="/ キーでここへ">/</kbd></label>
      <button type="button" class="fbtn" class:on={fv.whoOn} id="f-who" aria-haspopup="listbox" aria-expanded={ST.fOpen === "who"} title="担当でしぼる" onclick={(e) => K.openPop("who", e.currentTarget)}>{@html IC("user")}<span class="k">担当</span><span class="v">{#if fv.who.img}<img alt="" src={fv.who.img}>{/if}{fv.who.text}</span>{@html IC("chevron", "sm")}</button>
      <button type="button" class="fbtn" class:on={fv.labelOn} id="f-label" aria-haspopup="listbox" aria-expanded={ST.fOpen === "label"} title="ラベルでしぼる" onclick={(e) => K.openPop("label", e.currentTarget)}>{@html IC("tag")}<span class="k">ラベル</span><span class="v">{#if fv.label.dot}<span class="ldot" style="background:{fv.label.dot}"></span>{/if}{fv.label.text}</span>{@html IC("chevron", "sm")}</button>
      <button type="button" class="fclear" id="f-clear" hidden={!bv.filtering} title="しぼり込みをやめて、全部のカードを出す" aria-label={bv.clearLabel} onclick={K.clearFilters}><span class="cnt" id="f-cnt">{bv.cnt}</span><span class="x" data-ic="close"></span></button>
    </div>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
    <div class="fpop" id="f-pop" role="listbox" hidden={!fv.pop} aria-label={fv.pop ? fv.pop.aria : undefined} style="left:{ST.fPos.left}px;top:{ST.fPos.top}px" onclick={(e) => { const b = (e.target as Element).closest<HTMLElement>("[data-fv]"); if (b) K.pickFilter(b.dataset.fv!); }} onkeydown={popKey}>
      {#if fv.pop}{#each fv.pop.items as x, i (i)}{#if "h" in x}<hr><div class="h">{x.h}</div>{:else}<button type="button" role="option" data-fv={x.v} aria-selected={fv.pop.cur === x.v}>{#if x.img}<img class="av" alt="" src={x.img}>{:else if x.dot}<span class="ldot" style="background:{x.dot}"></span>{:else}<span class="av">{@html x.av || ""}</span>{/if}<span class="nm">{x.t}</span><span class="ct">{x.n}</span>{#if fv.pop.cur === x.v}{@html IC("check", "ck")}{:else}<span class="ck"></span>{/if}</button>{/if}{/each}{/if}
    </div>
    <span class="sep"></span>
    <button class="btn icon" id="undo" type="button" title="元に戻す（⌘Z）" aria-label="元に戻す" disabled={bv.undoOff} onclick={K.undo}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3 2.5 6l3 3"/><path d="M2.8 6H10a3.5 3.5 0 0 1 0 7H7"/></svg></button>
    <button class="btn icon" id="redo" type="button" title="やり直す（⇧⌘Z）" aria-label="やり直す" disabled={bv.redoOff} onclick={K.redo}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 3l3 3-3 3"/><path d="M13.2 6H6a3.5 3.5 0 0 0 0 7h3"/></svg></button>
    <button class="btn" id="export" type="button" aria-haspopup="menu" data-ic="download" onclick={(e) => K.toggleExport(e.currentTarget)}>出力</button>
    <button class="btn" id="hist" type="button" title="変更の履歴（版を残す・戻す）" data-ic="history" onclick={K.openHistory}>履歴</button>
    <span class="status" class:err={ST.statusErr} id="status" role="status">{ST.status}</span>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div id="people" hidden={pv.hidden} onclick={(e) => { const b = (e.target as Element).closest<HTMLElement>("[data-person]"); if (b) K.clickPerson(b.dataset.person!); }}>{#each pv.list as p (p.id)}<button type="button" data-person={p.id} title={p.name} aria-label={p.name} style="border-color:{p.color}"><img alt="" src={p.src}></button>{/each}{#if pv.more}<span class="more">+{pv.more}</span>{/if}</div>
  </div>
</header>
<main>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div id="board" aria-label="カンバン" bind:this={boardEl} onclick={boardClick} ondblclick={boardDbl} onkeydown={boardKey} onpointerdown={K.dragStart}>
    {#each bv.cols as col (col.id)}
      {#if ST.colMark && ST.colMark.before === col.id}<div class="col-mark"></div>{/if}
      <section class="col" class:drop-col={ST.dropCol === col.id} class:col-ghost={ST.dragKind === "col" && ST.dragId === col.id} data-col={col.id} style="--c:{col.dot};--bg:{col.bg}" aria-label={col.name}>
        <div class="col-head" data-colhead={col.id} title={bv.canWrite ? "ドラッグで列を動かす・ダブルクリックで名前を変える" : ""}><span class="dot"></span><span class="nm">{#if col.renaming}<input id="col-rn" maxlength="60" aria-label="列の名前" use:renameInit={col.name} onkeydown={renameKey} onblur={(e) => K.commitRename(col.id, e.currentTarget.value)}>{:else}{col.name || "（名前なし）"}{/if}</span>{#if col.done}<span class="done" title="この列のカードは期限を過ぎても赤くしない">完了</span>{/if}<span class="n" class:over={col.over} title={col.over ? "上限を超えています" : "カードの数"}>{col.nText}</span>{#if bv.canWrite}<button class="more" type="button" data-colmore={col.id} aria-label="列の操作" title="列の操作">⋯</button>{/if}</div>
        <div class="cards" data-cards={col.id}>
          {#each col.cards as c (c.id)}
            {#if ST.mark && ST.mark.col === col.id && ST.mark.before === c.id}<div class="drop-mark"></div>{/if}
            <Card {c} />
          {/each}
          {#if ST.mark && ST.mark.col === col.id && ST.mark.before === null}<div class="drop-mark"></div>{/if}
        </div>
        {#if bv.canWrite}<div class="add">{#if col.composer}<div class="composer"><textarea id="cmp" placeholder="カードの題名（Enter で足す・Esc でやめる）" aria-label="新しいカードの題名" oninput={(e) => K.setComposerText(e.currentTarget.value)} onkeydown={cmpKey}></textarea><div class="row"><button class="btn small primary" type="button" data-cmpok="1">足す</button><button class="btn small" type="button" data-cmpx="1">やめる</button></div></div>{:else}<button class="add-btn" type="button" data-addcard={col.id}>{@html IC("plus")}カードを足す</button>{/if}</div>{/if}
      </section>
    {/each}
    {#if ST.colMark && ST.colMark.before === null}<div class="col-mark"></div>{/if}
    {#if bv.canWrite && bv.cols.length}<button class="col-new" type="button" data-newcol="1">＋ 列を足す</button>{/if}
  </div>
  <aside id="drawer" hidden={!dv} aria-label="カードの中身">{#key V.drawer}{#if dv}<Drawer d={dv} />{/if}{/key}</aside>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div id="msg" hidden={!ST.msg} onclick={msgClick}><div>{@html ST.msg}</div></div>
</main>
<div id="ghost" hidden></div>
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
<div class="pop" id="pop" hidden={!ST.menu} role="menu" style="left:{ST.menuPos.left}px;top:{ST.menuPos.top}px" onclick={popClick} onchange={(e) => { const t = e.target as HTMLInputElement; if (t.id === "cm-wip") K.setWip(t.value); }} onkeydown={(e) => { e.stopPropagation(); if (e.key === "Escape") K.closeMenu(); const t = e.target as HTMLInputElement; if (e.key === "Enter" && t.id === "cm-wip") t.blur(); }}>
  {#key V.menu}
    {#if ST.menu === "export"}
      <button class="it" type="button" data-ex="csv">{@html IC("download")}CSV（表計算ソフト向け）</button><button class="it" type="button" data-ex="json">{@html IC("download")}JSON（バックアップ・ほかのカンバンへの移し替え）</button>
    {:else if cm}
      <button class="it" type="button" data-cm="rename">{@html IC("rename")}名前を変える</button>
      <div class="sec">色</div><div class="sws">{#each cm.swatches as s (s.k)}<button type="button" data-cm="color" data-v={s.k} aria-pressed={cm.color === s.k} title={s.name} aria-label={s.name} style="background:{s.dot}"></button>{/each}</div>
      <div class="sec">カードの上限（WIP）</div><div class="wip"><input type="number" min="0" max="99" id="cm-wip" value={cm.wip} placeholder="なし"> 枚まで</div>
      <button class="it" type="button" data-cm="done">{cm.done ? "✓ " : ""}完了の列（期限を過ぎても赤くしない）</button>
      <hr><button class="it" type="button" data-cm="left" disabled={cm.leftOff}>← 左へ動かす</button><button class="it" type="button" data-cm="right" disabled={cm.rightOff}>右へ動かす →</button>
      <hr><button class="it {cm.armed ? "armed" : "danger"}" type="button" data-cm="del">{@html IC("trash")}{cm.delText}</button>
    {/if}
  {/key}
</div>

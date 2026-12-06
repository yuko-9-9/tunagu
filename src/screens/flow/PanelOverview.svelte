<!-- 右の欄で、何も選んでいないとき：図の題名・数・タブ（Mermaid・書き出す・コメント・テンプレ・投票・画面一覧・使い方）
     中身は engine/panel.ts の renderPanel が P に入れる。使い方の絵（helpHtml）とコメントの一覧（engine/collab.ts）は、まだ engine が作る HTML のまま -->
<svelte:options runes />
<script lang="ts">
  import type { PanelVM } from "./ui.svelte";

  let { P }: { P: Extract<PanelVM, { mode: "overview" }> } = $props();
  const IC = (n: string) => window.UIKit.icon(n);
  const MM_PH = "flowchart TD\n  A([開始]) --> B[受け付ける]\n  B --> C{在庫はある？}\n  C -->|はい| D[[出荷する]]\n  C -->|いいえ| E[/取り寄せる/]";
  const VMAX: [number, string][] = [[0, "制限なし"], [3, "3票"], [5, "5票"], [10, "10票"]];
  const pane = $derived(P.pane);
</script>

<h2>{P.title}</h2>
<div class="stats">{#each P.stats as [v, t]}<div><b>{v}</b><span>{t}</span></div>{/each}</div>
<div class="tabs" role="tablist">{#each P.tabs as [k, t]}<button type="button" role="tab" data-tabgroup="ov" data-tab={k} aria-selected={P.tab === k ? "true" : "false"} title={t ? undefined : "使い方"} aria-label={t ? undefined : "使い方"}>{#if t}{t}{:else}{@html IC("help")}{/if}{#if k === "cm" && P.cmOpen}<span class="n">{P.cmOpen}</span>{/if}</button>{/each}</div>
<div class="pane">
  {#if P.tab === "help"}
    {#if window.HelpKit}<div class="row" style="margin-top:12px"><button class="btn small" type="button" id="open-help-pic">{@html IC("help")}使い方を絵で見る</button></div>{/if}{@html pane.html}
  {:else if P.tab === "mm"}
    <p class="sub" style="margin-top:12px">Mermaid の <code>flowchart</code> を貼ると、図形と矢印を自動で並べて作ります。<code>subgraph</code> はレーンになります（TD なら縦、LR なら横）。</p>
    <textarea class="code" id="mm-text" spellcheck="false" placeholder={MM_PH} value={pane.draft}></textarea>
    <div class="row" style="margin-top:8px"><button class="btn small primary" type="button" id="mm-add" disabled={P.ro}>図に足す</button><button class="btn small" class:armed={pane.arm} type="button" id="mm-replace" disabled={P.ro}>{pane.arm ? "もう一度押すと置きかえ" : "今の図と置きかえる"}</button></div>
    <div class="note" class:ok={pane.msg.startsWith("✓")} id="mm-msg">{pane.msg}</div>
    <div class="lbl">今の図を Mermaid にする</div>
    <div class="row"><button class="btn small" type="button" id="mm-out" data-dir="TD">縦（TD）で書き出す</button><button class="btn small" type="button" id="mm-out2" data-dir="LR">横（LR）</button></div>
    <p class="note">書き出すと上の欄に入り、コピーもされます。アイコン・色・位置は Mermaid には入りません。</p>
  {:else if P.tab === "ex"}
    <p class="sub" style="margin-top:12px">資料に貼るときは画像、バックアップやほかの図への移し替えは JSON を使います。</p>
    <div class="row"><button class="btn small" type="button" id="ex-png">画像（PNG）</button><button class="btn small" type="button" id="ex-svg">画像（SVG）</button>{#if pane.json}<a class="btn small" href={pane.json} download>JSON（控え）</a>{:else if pane.save}<button class="btn small" type="button" id="ex-json">JSON（控え）</button>{/if}</div>
    <p class="note">画像は、図の全体（選んでいる所だけでなく）を白い背景で書き出します。PNG は2倍の細かさです。</p>
  {:else if P.tab === "cm"}
    {@html pane.html}
  {:else if P.tab === "tpl"}
    <p class="sub" style="margin-top:12px">押すと、今ある物の右にレーン（または4つの箱）を足します。付箋はその中に置いてください。</p>
    <div class="tpl-list">{#each pane.tpls as t}<button type="button" class="tpl" data-tpl={t.k} disabled={P.ro}>{@html t.svg}<span><b>{t.name}</b><small>{t.desc}</small></span></button>{/each}</div>
  {:else if P.tab === "vote"}
    <div class="lbl">ひとりの持ち票</div><div class="row"><span class="seg" role="group">{#each VMAX as [v, t]}<button type="button" data-vmax={v} aria-pressed={pane.max === v ? "true" : "false"} disabled={P.ro}>{t}</button>{/each}</span></div>
    <p class="note">{#if pane.can}{#if pane.left >= 0}あなたの残り：<b>{pane.left}</b> 票。{/if}付箋の下の ● を押すと投票、もう一度押すと取り消し。{:else}見るだけの表示では投票できません。{/if}</p>
    <div class="lbl">票の多い順</div>{#if pane.ranked.length}<ol class="rank">{#each pane.ranked as r}<li><button type="button" data-go={r.id}><span class="sw" style="background:{r.fill}"></span><span class="t">{r.label}</span><span class="faces">{#each r.faces as f}<img alt="" src={f}>{/each}</span><b>{r.count}</b></button></li>{/each}</ol>{:else}<p class="note">まだ票がありません。</p>{/if}
    {#if pane.mine}<div class="row" style="margin-top:12px"><button class="btn small" type="button" id="v-clear">自分の票を全部取り消す</button></div>{/if}
  {:else if P.tab === "scr"}
    <p class="sub" style="margin-top:12px">画面ID の順。押すとその画面へ移ります。→ は出ていく遷移、← は入ってくる遷移の数。</p>
    {#if pane.list.length}<ol class="rank">{#each pane.list as s}<li><button type="button" data-go={s.id}><span class="code-chip">{s.code}</span><span class="t">{s.t}</span><small>→{s.out} ←{s.in}</small>{#if s.url}<span class="lk" title="リンクあり">{@html pane.link}</span>{/if}{#if s.sp}<span class="lk" title="スマホ">{@html pane.phone}</span>{/if}</button></li>{/each}</ol>{:else}<p class="note">まだ画面がありません。</p>{/if}
    <div class="row" style="margin-top:12px"><button class="btn small" type="button" id="scr-renum" disabled={P.ro || !pane.list.length}>画面ID を振り直す（上から・左から）</button></div>
    <p class="note">振り直すと、頭の文字（S など）はそのままで、番号だけ 01 から付け直します。⌘Z で戻せます。</p>
  {/if}
</div>

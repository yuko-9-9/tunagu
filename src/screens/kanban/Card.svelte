<!-- カード1枚（列の中）。押す・ドラッグは盤（KanbanApp.svelte）がまとめて受ける -->
<script lang="ts">
  import { ICON, ST, type CardView } from "./store.svelte";
  let { c }: { c: CardView } = $props();
  const ft = $derived(!!(c.due || c.desc || c.url || c.refs || c.comments || c.watch || c.who));
</script>

<div class="card" class:open={c.open} class:in-done={c.inDone} class:dim={c.dim} class:dragging={ST.dragKind === "card" && ST.dragId === c.id} data-card={c.id} tabindex="0" role="button" aria-label={c.title}>
  {#if c.chips.length}<div class="lbls">{#each c.chips as l, i (i)}<span class="lbl-chip" style="background:{l.bg};color:{l.ink}">{l.name}</span>{/each}</div>{/if}
  <div class="tt">{c.title}</div>
  {#if ft}
    <div class="ft">
      {#if c.due}<span class="due {c.due.cls}" title={c.due.tip}>{@html ICON.cal}{c.due.text}</span>{/if}
      {#if c.desc}<span title="説明あり">{@html ICON.desc}</span>{/if}
      {#if c.url}<span title="リンクあり">{@html ICON.link}</span>{/if}
      {#if c.refs}<span title="ほかの図へのリンク {c.refs} 件">{@html ICON.ref} {c.refs}</span>{/if}
      {#if c.comments}<span title="コメント {c.comments} 件">{@html ICON.chat} {c.comments}</span>{/if}
      {#if c.watch || c.who}<span class="grow"></span>{/if}
      {#if c.watch}<span class="watch" title="{c.watch.names} が開いています">{@html ICON.eye}{#each c.watch.faces as f, i (i)}<img alt="" src={f.src} style="--rc:{f.color}">{/each}</span>{/if}
      {#if c.who}<img class="who" alt="" title="担当：{c.who.name}" src={c.who.src} style="--rc:{c.who.color}">{/if}
    </div>
  {/if}
</div>

<!-- 一覧のカード1枚（押すと図を開く。右下の ⋯ で名前・複製・公開範囲・バックアップ・消す） -->
<script lang="ts">
  import Icon from "../lib/Icon.svelte";
  import { withAs } from "../lib/api";
  import { fmt, kindOf } from "../lib/dom";
  import type { BoardRow } from "../../shared/types";
  let { b, menuOpen, onmore }: { b: BoardRow; menuOpen: boolean; onmore: (btn: HTMLButtonElement) => void } = $props();
  const k = $derived(window.UIKit.KINDS[kindOf(b.type)]);
  const L = $derived(window.ShareKit.label(b));
</script>

<article class="cd" data-id={b.id}>
  <a class="open" href={withAs("/b/" + b.id)} aria-label="{b.name}（{k.name}）を開く">
    <div class="thumb" style:background={k.bg} style:color={k.fg}><Icon name={k.ic} /><span class="go"><Icon name="open" />開く</span></div>
    <div class="body">
      <div class="name">{@html window.ShareKit.badge(b)}{b.name}</div>
      <div class="meta"><span class="kd" style:background={k.bg} style:color={k.fg}>{k.name}</span>{#if b.private}<span class="priv" title="公開範囲：{L.text}"><Icon name={L.ic} />{L.scope === "some" ? (b.shareN || 0) + 1 + "人" : "自分だけ"}</span>{/if}<span>更新 {fmt(b.updatedAt)}</span></div>
    </div>
  </a>
  <button type="button" class="more" data-more={b.id} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="{b.name} の操作" title="名前を変える・複製・バックアップ・消す" onclick={(ev) => { ev.stopPropagation(); onmore(ev.currentTarget); }}><Icon name="more" /></button>
</article>

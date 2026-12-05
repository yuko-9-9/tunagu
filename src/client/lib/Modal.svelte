<!-- ダイアログの中身の枠（題名・×）。外側の暗い幕（#modal）は呼ぶ側に置く -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";
  let { title, ic = "", cls = "", children }: { title: string; ic?: string; cls?: string; children: Snippet } = $props();
</script>

<div class="box {cls}" role="dialog" aria-modal="true" aria-labelledby="m-h">
  <div class="box-top"><h2 id="m-h">{#if ic}<Icon name={ic} />{/if}{title}</h2><button type="button" class="x" data-x="1" aria-label="閉じる"><Icon name="close" /></button></div>
  {@render children()}
</div>

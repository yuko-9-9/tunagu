<!-- 人の顔（アイコンがなければ、名前の頭文字に色） -->
<script lang="ts">
  import { colorFor, type P } from "./util";
  let { p, title = "" }: { p: P; title?: string } = $props();
</script>

{#if p.icon}<img class="face" alt="" src={p.icon} {title}>{:else}<span class="face" style:background={colorFor(p.id || p.email)} {title}>{[...String(p.name || p.email || "?")][0] || "?"}</span>{/if}

<!-- アップデート情報（public/lib/releases.js の TG_RELEASES。新しい順） -->
<script lang="ts">
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import type { Release } from "../../lib/legacy";
  let { rel, seen }: { rel: Release[]; seen: string } = $props();
  const ymd = (d: string) => String(d || "").replace(/-/g, "/");
</script>

<Modal title="アップデート情報" ic="sparkle">
  <p class="lead">Tunagu に増えた機能です。新しい順に並んでいます。</p>
  <div class="rel">
    {#each rel as r, i (r.date)}
      <section><h3>{ymd(r.date)}{#if i === 0 && r.date > seen}<span class="nw">NEW</span>{/if}</h3><ul>
        {#each r.items as [ic, t, d], j (j)}<li><span class="ic"><Icon name={ic} /></span><span><b>{t}</b><small>{d}</small></span></li>{/each}
      </ul></section>
    {/each}
  </div>
  <div class="bar" style="margin-top:16px"><span class="msg"></span><button type="button" class="btn primary" data-x="1"><Icon name="check" />閉じる</button></div>
</Modal>

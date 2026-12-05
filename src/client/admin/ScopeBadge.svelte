<!-- 公開範囲のアイコン（share.js の色：みんな＝灰・選んだ人だけ＝青・作った人だけ＝橙） -->
<script lang="ts">
  import Icon from "../lib/Icon.svelte";
  let { scope, ic }: { scope: string; ic: string } = $props();
</script>

<span class="sk-badge sk-{scope}" aria-hidden="true"><Icon name={ic} /></span>

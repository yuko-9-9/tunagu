<!-- 左のパレット（置ける物）。中身（形の小さな絵・名前）は動き（engine/palette.ts の renderPalette）が FUI.palette に入れる
     押す・ドラッグで置くのは engine/palette.ts（#palette の pointerdown など）。ここは並べるのと、上に乗ったときのヒント（#tip）だけ -->
<svelte:options runes />
<script lang="ts">
  import { FUI, type PalItem } from "./ui.svelte";

  let { stage }: { stage: HTMLElement | undefined } = $props();
  const byKey = $derived(new Map<string, PalItem>(FUI.palette.flatMap((g) => g.items.map((it) => [it.key, it] as [string, PalItem]))));

  function over(ev: PointerEvent) {
    const b = (ev.target as Element).closest<HTMLElement>("[data-pal]");
    const it = b && byKey.get(b.dataset.pal || "");
    if (!b || !it || !stage) { FUI.tip.show = false; return; }
    const r = b.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    FUI.tip = { show: true, label: it.label, kbd: it.kbd, left: r.right - sr.left + 8 + "px", top: r.top - sr.top + r.height / 2 + "px" };
  }
</script>

<!-- svelte-ignore a11y_interactive_supports_focus（中のボタンにフォーカスが入る。前と同じ形のまま） -->
<div id="palette" role="toolbar" aria-label="図形" hidden={FUI.paletteOff} onpointerover={over} onpointerleave={() => (FUI.tip.show = false)}>{#each FUI.palette as g (g.h)}<div class="ph">{g.h}</div>{#each g.items as it (it.key)}<button type="button" data-pal={it.key} aria-label={it.label}>{@html it.svg}</button>{/each}{/each}</div>

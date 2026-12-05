<!-- アイコン（src/kit/ui-kit.ts の線の絵。名前は ui-kit.js の ICONS） -->
<script lang="ts">
  let { name, cls = "" }: { name: string; cls?: string } = $props();
</script>

{@html window.UIKit.icon(name, cls)}

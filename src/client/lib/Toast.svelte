<!-- 知らせ（toasts.svelte.ts の toast() で出す） -->
<script lang="ts">
  import Icon from "./Icon.svelte";
  import { toastState } from "./toasts.svelte";
</script>

<div id="toast" role="status" hidden={!toastState.shown}><Icon name={toastState.ic} />{toastState.text}</div>

<!-- 名前を変える（相手には知らせない） -->
<script lang="ts">
  import { onMount } from "svelte";
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import { api } from "../../lib/api";
  import { isEnter } from "../../lib/dom";
  import { toast } from "../../lib/toasts.svelte";
  import type { AdminBoard } from "../../../shared/types";
  let { b, onclose, ondone }: { b: AdminBoard; onclose: () => void; ondone: () => void } = $props();
  // svelte-ignore state_referenced_locally
  let name = $state(b.name), msg = $state(""), busy = $state(false);
  let input: HTMLInputElement;
  onMount(() => setTimeout(() => { input.focus(); input.select(); }, 20));
  async function go() {
    const v = name.trim(); if (!v || v === b.name) return onclose();
    busy = true;
    try { await api(`/api/boards/${b.id}`, { method: "PATCH", body: JSON.stringify({ name: v }) }); onclose(); toast("名前を変えました", "rename"); ondone(); }
    catch (e) { msg = "変えられませんでした：" + (e as Error).message; busy = false; }
  }
</script>

<Modal title="名前を変える" ic="rename">
  <label class="f">名前<input type="text" id="m-name" bind:value={name} bind:this={input} maxlength="200" autocomplete="off" onkeydown={(ev) => isEnter(ev) && go()}></label>
  <div class="bar" style="margin-top:14px"><span class="msg" class:err={!!msg} id="m-msg" role="status">{msg}</span><button type="button" class="btn" data-x="1">やめる</button><button type="button" class="btn primary" id="m-ok" disabled={busy} onclick={go}><Icon name="check" />変える</button></div>
</Modal>

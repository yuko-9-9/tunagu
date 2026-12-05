<!-- 消す（中身・コメント・履歴も全部消えて、元に戻せない。先にバックアップを保存できる） -->
<script lang="ts">
  import { onMount } from "svelte";
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import { api, withAs } from "../../lib/api";
  import { toast } from "../../lib/toasts.svelte";
  import type { BoardRow } from "../../../shared/types";
  let { b, onclose, ondone }: { b: BoardRow; onclose: () => void; ondone: () => void } = $props();
  let msg = $state(""), busy = $state(false);
  let cancel: HTMLButtonElement;
  onMount(() => setTimeout(() => cancel.focus(), 20));
  async function go() {
    busy = true;
    try { await api(`/api/boards/${b.id}`, { method: "DELETE" }); onclose(); toast("消しました", "trash"); ondone(); }
    catch (e) { msg = "消せませんでした：" + (e as Error).message; busy = false; }
  }
</script>

<Modal title="この図を消しますか？" ic="trash" cls="sm">
  <div class="note warn"><Icon name="trash" /><span>「{b.name}」を消すと、中身・コメント・履歴も全部消えて、元に戻せません。</span></div>
  <p class="lead">念のため残すなら、先に <a href={withAs("/api/b/" + b.id + "/export")} download>バックアップを保存</a> してください。</p>
  <div class="bar"><span class="msg" class:err={!!msg} id="m-msg" role="status">{msg}</span><button type="button" class="btn" data-x="1" id="m-cancel" bind:this={cancel}>やめる</button><button type="button" class="btn danger" id="m-ok" disabled={busy} onclick={go}><Icon name="trash" />消す</button></div>
</Modal>

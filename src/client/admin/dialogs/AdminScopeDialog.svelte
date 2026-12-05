<!-- 公開範囲（public/lib/share.js。作った人がほかの人なら「作った人（名前）」の言い方。相手には知らせない） -->
<script lang="ts">
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import ScopePicker from "../../lib/ScopePicker.svelte";
  import { api } from "../../lib/api";
  import { toast } from "../../lib/toasts.svelte";
  import type { ShareCtl } from "../../lib/legacy";
  import type { AdminBoard, ShareInfo } from "../../../shared/types";
  let { b, info, meId, onclose, ondone }: { b: AdminBoard; info: ShareInfo; meId: string; onclose: () => void; ondone: () => void } = $props();
  // ダイアログは開くたびに作り直すので、開いたときの値でよい
  // svelte-ignore state_referenced_locally
  const cx = window.ShareKit.ctx(info, meId);
  let ctl = $state<ShareCtl | null>(null), msg = $state(""), busy = $state(false);
  async function go() {
    if (!ctl) return;
    const pr = ctl.problem(); if (pr) { ctl.showProblem(pr); return; }
    const v = ctl.value(); busy = true;
    try { await api(`/api/boards/${b.id}`, { method: "PATCH", body: JSON.stringify(v) }); onclose(); toast(window.ShareKit.done(v, cx.who), window.ShareKit.label(v).ic); ondone(); }
    catch (e) { msg = "変えられませんでした：" + (e as Error).message; busy = false; }
  }
</script>

<Modal title="公開範囲" ic="lock">
  <p class="lead">「{b.name}」を見られる人を選びます。{cx.who ? `作った人：${cx.who}` : info.owner ? "作った人：あなた" : ""}</p>
  {#if !info.owner}<div class="note"><Icon name="user" /><span>この図は、公開範囲の機能より前に作ったので、作った人が記録されていません。変えると、あなたが作った人として記録されます。</span></div>{/if}
  <ScopePicker id="m-scope" scope={info.scope} people={info.people} meId={cx.meId} who={cx.who} bind:ctl />
  <div class="bar" style="margin-top:14px"><span class="msg" class:err={!!msg} id="m-msg" role="status">{msg}</span><button type="button" class="btn" data-x="1">やめる</button><button type="button" class="btn primary" id="m-ok" disabled={busy} onclick={go}><Icon name="check" />変える</button></div>
</Modal>

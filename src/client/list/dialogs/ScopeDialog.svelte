<!-- 公開範囲（みんな／選んだ人だけ／自分だけ）。選ぶ部品は public/lib/share.js。変えられるのは作った人だけ（管理者はどの図も）
     ほかの人が作った図（管理者が変えるとき）は「作った人（名前）」の言い方にする -->
<script lang="ts">
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import ScopePicker from "../../lib/ScopePicker.svelte";
  import { api, myId } from "../../lib/api";
  import { toast } from "../../lib/toasts.svelte";
  import type { ShareCtl } from "../../lib/legacy";
  import type { BoardRow, ShareInfo } from "../../../shared/types";
  let { b, info, onclose, ondone }: { b: BoardRow; info: ShareInfo; onclose: () => void; ondone: () => void } = $props();
  // ダイアログは開くたびに作り直すので、開いたときの値でよい
  // svelte-ignore state_referenced_locally
  const cx = window.ShareKit.ctx(info, myId());
  let ctl = $state<ShareCtl | null>(null), msg = $state(""), busy = $state(false);
  async function go() {
    if (!ctl) return;
    const pr = ctl.problem(); if (pr) { ctl.showProblem(pr); return; }
    const v = ctl.value(); busy = true;
    try { await api(`/api/boards/${b.id}`, { method: "PATCH", body: JSON.stringify(v) }); onclose(); toast(window.ShareKit.done(v, cx.who), window.ShareKit.label(v).ic); ondone(); }
    catch (e) { msg = "変えられませんでした：" + (e as Error).message; busy = false; }
  }
</script>

<Modal title="公開範囲" ic="lock" cls="sm">
  <p class="lead">「{b.name}」を見られる人を選びます。{cx.who ? `作った人：${cx.who}` : "変えられるのは、この図を作った人だけです。"}</p>
  {#if b.claim}<div class="note"><Icon name="user" /><span>この図は、公開範囲の機能より前に作ったので、作った人が記録されていません。変えると、あなたが作った人として記録され、そのあとはあなただけが変えられます。</span></div>{/if}
  <ScopePicker id="m-scope" scope={info.scope} people={info.people} meId={cx.meId} who={cx.who} bind:ctl />
  <div class="bar" style="margin-top:14px"><span class="msg" class:err={!!msg} id="m-msg" role="status">{msg}</span><button type="button" class="btn" data-x="1">やめる</button><button type="button" class="btn primary" id="m-ok" disabled={busy} onclick={go}><Icon name="check" />変える</button></div>
</Modal>

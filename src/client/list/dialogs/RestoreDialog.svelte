<!-- バックアップから戻す（今の中身は、図の「履歴」に「入れ替え前（自動）」として残る） -->
<script lang="ts">
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import { api } from "../../lib/api";
  import { kindOf } from "../../lib/dom";
  import { toast } from "../../lib/toasts.svelte";
  import { FAM_KEY, famOf } from "../modes";
  import type { BoardRow } from "../../../shared/types";
  let { b, onclose, ondone }: { b: BoardRow; onclose: () => void; ondone: () => void } = $props();
  // ダイアログは開くたびに作り直すので、開いたときの値でよい
  // svelte-ignore state_referenced_locally
  const k = window.UIKit.KINDS[kindOf(b.type)];
  let files = $state<FileList | null>(null), msg = $state(""), err = $state(false), busy = $state(false);
  async function go() {
    msg = ""; err = false;
    try {
      const content = JSON.parse(await files![0].text());
      if (!content || !content[FAM_KEY[famOf(b.type)]]) throw new Error(`${k.name}のバックアップではないようです`);
      delete content.type;
      busy = true; msg = "戻しています…";
      const r = await api<{ count: number }>(`/api/b/${b.id}/import`, { method: "POST", body: JSON.stringify(content) });
      onclose(); toast(`中身を戻しました（${r.count} 件）`); ondone();
    } catch (e) { err = true; msg = "戻せませんでした：" + (e as Error).message; busy = false; }
  }
</script>

<Modal title="バックアップから戻す" ic="upload" cls="sm">
  <p class="lead">「{b.name}」の中身を、前に「バックアップを保存」で保存した JSON ファイルの中身に置きかえます。</p>
  <div class="note"><Icon name="history" /><span>今の中身は、この図の「履歴」に「入れ替え前（自動）」として残ります。まちがえても、履歴から戻せます。</span></div>
  <label class="file"><Icon name="upload" /><input type="file" id="m-file" accept=".json,application/json" aria-label="バックアップのファイル（{k.name}）" bind:files></label>
  <div class="bar"><span class="msg" class:err id="m-msg" role="status">{msg}</span><button type="button" class="btn" data-x="1">やめる</button><button type="button" class="btn primary" id="m-ok" disabled={busy || !(files && files[0])} onclick={go}><Icon name="upload" />中身を戻す</button></div>
</Modal>

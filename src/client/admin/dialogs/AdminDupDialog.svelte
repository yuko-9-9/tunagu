<!-- 複製する（一覧の画面の「複製する」と同じ。コメントは選んだときだけ。公開範囲はもとの図と同じで、作った人はあなた） -->
<script lang="ts">
  import { onMount } from "svelte";
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import { api } from "../../lib/api";
  import { isEnter } from "../../lib/dom";
  import { toast } from "../../lib/toasts.svelte";
  import type { AdminBoard, AdminList, BoardRow, ScopeValue } from "../../../shared/types";
  import { personOf } from "../util";
  let { b, data, meId, onclose, ondone }: { b: AdminBoard; data: AdminList; meId: string; onclose: () => void; ondone: (id: string) => void } = $props();
  // svelte-ignore state_referenced_locally
  let name = $state(b.name + " のコピー"), withCm = $state(false), msg = $state(""), err = $state(false), busy = $state(false);
  let input: HTMLInputElement;
  // svelte-ignore state_referenced_locally
  const sc = b.scope === "some" ? "公開範囲は「選んだ人だけ」で、もとの図を見られる人（もとの図を作った人も）が見られます。" : b.scope === "me" ? "もとの図は「作った人だけ」なので、複製は「自分だけ」（あなただけが見られる）になります。" : "公開範囲は「みんな」です。";
  onMount(() => setTimeout(() => { input.focus(); input.select(); }, 20));
  function scopeForCopy(): ScopeValue {
    if (b.scope !== "some") return { scope: b.scope };
    const ps = [...b.share.map((s) => personOf(data, s.id, s.email)), ...(b.owner ? [personOf(data, b.owner)] : [])].filter((p) => p.id !== meId);
    return { scope: "some", share: ps.filter((p) => p.joined).map((p) => p.id), emails: ps.filter((p) => !p.joined && p.email).map((p) => p.email) };
  }
  async function go() {
    const nm = name.trim().slice(0, 200) || b.name + " のコピー";
    busy = true; err = false; msg = "複製しています…";
    try {
      const content = await api<Record<string, unknown> & { type?: string; meta?: Record<string, unknown> & { page?: Record<string, unknown> } }>(`/api/b/${b.id}/export`);
      const type = content.type || b.type; delete content.type;
      if (!withCm) for (const c of ["comments", "reactions", "votes"]) delete content[c];
      content.meta = { ...(content.meta || {}), page: { ...((content.meta || {}).page || {}), title: nm } };
      const nb = await api<BoardRow>("/api/boards", { method: "POST", body: JSON.stringify({ name: nm, type, ...scopeForCopy() }) });
      await api(`/api/b/${nb.id}/import`, { method: "POST", body: JSON.stringify(content) });
      onclose(); toast("複製しました", "copy"); ondone(nb.id);
    } catch (e) { err = true; msg = "複製できませんでした：" + (e as Error).message; busy = false; }
  }
</script>

<Modal title="複製する" ic="copy">
  <p class="lead">「{b.name}」と同じ中身の図をもう1つ作ります。変更の履歴は引き継ぎません。複製した図は、あなたが作った図になります。{sc}</p>
  <label class="f">新しい図の名前<input type="text" id="m-name" bind:value={name} bind:this={input} maxlength="200" autocomplete="off" onkeydown={(ev) => isEnter(ev) && go()}></label>
  <label class="check"><input type="checkbox" id="m-cm" bind:checked={withCm}><span><b>コメントも引き継ぐ</b><small>返信・リアクション・投票も一緒に写します</small></span></label>
  <div class="bar" style="margin-top:14px"><span class="msg" class:err id="m-msg" role="status">{msg}</span><button type="button" class="btn" data-x="1">やめる</button><button type="button" class="btn primary" id="m-ok" disabled={busy} onclick={go}><Icon name="copy" />複製する</button></div>
</Modal>

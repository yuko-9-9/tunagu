<!-- 複製する（中身を写した新しい図を作る。コメントは選んだときだけ。公開範囲は、もとの図と同じ） -->
<script lang="ts">
  import { onMount } from "svelte";
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import { api, myId } from "../../lib/api";
  import { isEnter } from "../../lib/dom";
  import { toast } from "../../lib/toasts.svelte";
  import type { BoardRow, ScopeValue, ShareInfo } from "../../../shared/types";
  let { b, onclose, ondone }: { b: BoardRow; onclose: () => void; ondone: (newId: string) => void } = $props();
  // ダイアログは開くたびに作り直すので、開いたときの値でよい
  // svelte-ignore state_referenced_locally
  let name = $state(b.name + " のコピー"), withCm = $state(false), msg = $state(""), err = $state(false), busy = $state(false);
  let input: HTMLInputElement;
  onMount(() => setTimeout(() => { input.focus(); input.select(); }, 20));
  // もとの図の公開範囲をそのまま写す（「選んだ人だけ」なら同じ人。もとの図を作った人も入れる）
  async function scopeForCopy(): Promise<ScopeValue> {
    const sc = window.ShareKit.label(b).scope; if (sc !== "some") return { scope: sc };
    const info = await api<ShareInfo>(`/api/boards/${b.id}/share`), me = myId(), ps = [...info.people, ...(info.owner ? [info.owner] : [])].filter((p) => p.id !== me);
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
      const nb = await api<BoardRow>("/api/boards", { method: "POST", body: JSON.stringify({ name: nm, type, ...(await scopeForCopy()) }) });
      await api(`/api/b/${nb.id}/import`, { method: "POST", body: JSON.stringify(content) });
      onclose(); toast("複製しました", "copy"); ondone(nb.id);
    } catch (e) { err = true; msg = "複製できませんでした：" + (e as Error).message; busy = false; }
  }
</script>

<Modal title="複製する" ic="copy" cls="sm">
  <p class="lead">「{b.name}」と同じ中身の図をもう1つ作ります。変更の履歴は引き継ぎません。</p>
  <label class="f">新しい図の名前<input type="text" id="m-name" bind:value={name} bind:this={input} maxlength="200" autocomplete="off" onkeydown={(ev) => isEnter(ev) && go()}></label>
  <label class="check"><input type="checkbox" id="m-cm" bind:checked={withCm}><span><b>コメントも引き継ぐ</b><small>返信・リアクション・投票も一緒に写します</small></span></label>
  <div class="bar"><span class="msg" class:err id="m-msg" role="status">{msg}</span><button type="button" class="btn" data-x="1">やめる</button><button type="button" class="btn primary" id="m-ok" disabled={busy} onclick={go}><Icon name="copy" />複製する</button></div>
</Modal>

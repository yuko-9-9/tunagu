<!-- カードの ⋯ のメニュー（開く・お気に入り・先頭に固定・名前を変える・複製する・公開範囲を変える・バックアップを保存・バックアップから戻す・この図を消す） -->
<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "../lib/Icon.svelte";
  import { withAs } from "../lib/api";
  import type { BoardRow } from "../../shared/types";
  import type { Op } from "./modes";
  let { b, anchor, onop }: { b: BoardRow; anchor: HTMLElement; onop: (op: Op) => void } = $props();
  let menu: HTMLDivElement;
  let left = $state(0), top = $state(0);
  const L = $derived(window.ShareKit.label(b));
  // ボタンの下（入りきらなければ上）に出して、最初の項目にフォーカス
  onMount(() => {
    const r = anchor.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8));
    top = r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - 4 - h) : r.bottom + 4;
    (menu.querySelector("a, button") as HTMLElement | null)?.focus();
  });
  function key(ev: KeyboardEvent) {
    const items = [...menu.querySelectorAll<HTMLElement>("a, button:not(:disabled)")], i = items.indexOf(document.activeElement as HTMLElement);
    if (ev.key === "ArrowDown") { ev.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (ev.key === "ArrowUp") { ev.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  }
</script>

<div class="menu" id="menu" role="menu" tabindex="-1" bind:this={menu} style:left="{left}px" style:top="{top}px" onkeydown={key}>
  <a role="menuitem" href={withAs("/b/" + b.id)}><Icon name="open" />開く</a>
  <button type="button" role="menuitem" data-op="fav" onclick={() => onop("fav")}><Icon name="star" />{b.fav ? "お気に入りから外す" : "お気に入りに入れる"}</button>
  <button type="button" role="menuitem" data-op="pin" onclick={() => onop("pin")}><Icon name="pin" /><span>{b.pin ? "先頭の固定を外す" : "一覧の先頭に固定する"}<small>自分の一覧とタブだけ</small></span></button>
  <hr>
  <button type="button" role="menuitem" data-op="rename" onclick={() => onop("rename")}><Icon name="rename" />名前を変える</button>
  <button type="button" role="menuitem" data-op="dup" onclick={() => onop("dup")}><Icon name="copy" />複製する</button>
  {#if b.mine}<button type="button" role="menuitem" data-op="scope" onclick={() => onop("scope")}><Icon name={L.ic} /><span>公開範囲を変える<small>今：{L.text}</small></span></button>{/if}
  <hr>
  <a role="menuitem" href={withAs("/api/b/" + b.id + "/export")} download data-op="dl" onclick={() => onop("dl")}><Icon name="download" /><span>バックアップを保存<small>今の中身を JSON ファイルに</small></span></a>
  <button type="button" role="menuitem" data-op="restore" onclick={() => onop("restore")}><Icon name="upload" /><span>バックアップから戻す<small>保存した JSON で、この図の中身を置きかえる</small></span></button>
  <hr>
  {#if b.fav}<button type="button" role="menuitem" class="danger" data-op="delete" disabled title="お気に入りを外すと消せます"><Icon name="trash" /><span>この図を消す<small>お気に入りを外すと消せます</small></span></button>
  {:else}<button type="button" role="menuitem" class="danger" data-op="delete" onclick={() => onop("delete")}><Icon name="trash" />この図を消す</button>{/if}
</div>

<!-- 図の一覧（/）。上の帯の2段目（図のタブ）は src/kit/nav.ts が足す（main.ts で、この画面を出したあとに読み込む） -->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Icon from "../lib/Icon.svelte";
  import Toast from "../lib/Toast.svelte";
  import { api, withAs } from "../lib/api";
  import { kindOf } from "../lib/dom";
  import { toast } from "../lib/toasts.svelte";
  import type { BoardRow, MeInfo, ShareInfo } from "../../shared/types";
  import BoardCard from "./BoardCard.svelte";
  import BoardMenu from "./BoardMenu.svelte";
  import CreateDialog from "./dialogs/CreateDialog.svelte";
  import RenameDialog from "./dialogs/RenameDialog.svelte";
  import RestoreDialog from "./dialogs/RestoreDialog.svelte";
  import ScopeDialog from "./dialogs/ScopeDialog.svelte";
  import DupDialog from "./dialogs/DupDialog.svelte";
  import DeleteDialog from "./dialogs/DeleteDialog.svelte";
  import UpdatesDialog from "./dialogs/UpdatesDialog.svelte";
  import { MODES, ORDER, type Op } from "./modes";

  const K = window.UIKit.KINDS;
  // ---- 一覧 ----
  let boards = $state<BoardRow[]>([]), loaded = $state(false), loadErr = $state("");
  let q = $state(""), only = $state(""), favOnly = $state(false);
  let nk = $state("free"); // 新しい図の種類（前に選んだものを覚えておく）
  async function load() {
    boards = await api<BoardRow[]>("/api/boards"); loaded = true;
    window.dispatchEvent(new CustomEvent("tg:boards", { detail: $state.snapshot(boards) })); // 上の図のタブ（nav.js）にも知らせる
  }
  const counts = $derived.by(() => { const c: Record<string, number> = {}; for (const b of boards) c[kindOf(b.type)] = (c[kindOf(b.type)] || 0) + 1; return c; });
  const favN = $derived(boards.filter((b) => b.fav).length);
  // 並び：先頭に固定した図（固定した順）→ ほかの図（更新の新しい順）
  const shown = $derived.by(() => {
    const s = q.trim().toLowerCase();
    return boards.filter((b) => (!only || kindOf(b.type) === only) && (!favOnly || b.fav) && (!s || String(b.name).toLowerCase().includes(s)))
      .sort((a, b) => (a.pin ? 0 : 1) - (b.pin ? 0 : 1) || (a.pin && b.pin ? String(a.pin).localeCompare(String(b.pin)) : String(b.updatedAt).localeCompare(String(a.updatedAt))));
  });
  // お気に入り・先頭に固定（人ごと。サーバーに残す。先に画面を変えて、だめなら戻す）
  async function mark(b: BoardRow, what: "fav" | "pin") {
    const on = what === "fav" ? !b.fav : !b.pin, before = { fav: b.fav, pin: b.pin };
    const put = (v: Partial<BoardRow>) => { const i = boards.findIndex((x) => x.id === b.id); if (i >= 0) boards[i] = { ...boards[i], ...v }; };
    put(what === "fav" ? { fav: on } : { pin: on ? new Date().toISOString() : undefined });
    try {
      const r = await api<{ fav: boolean; pin: string }>(`/api/boards/${b.id}/mark`, { method: "PUT", body: JSON.stringify({ [what]: on }) });
      put({ fav: r.fav, pin: r.pin || undefined });
      window.dispatchEvent(new CustomEvent("tg:boards", { detail: $state.snapshot(boards) })); // 上のタブの並びも変える
      toast(what === "fav" ? (on ? "お気に入りに入れました（お気に入りの間は消せません）" : "お気に入りから外しました") : on ? "一覧とタブの先頭に固定しました" : "先頭の固定を外しました", what === "fav" ? "star" : "pin");
    } catch (e) { put(before); toast("変えられませんでした：" + (e as Error).message, "close"); }
  }
  const newKind = $derived(only && MODES[only] ? only : ""); // 種類でしぼっているときは、その種類の図を作るカード

  // ---- ⋯ のメニュー ----
  let menu = $state<{ b: BoardRow; btn: HTMLElement } | null>(null);
  function openMenu(b: BoardRow, btn: HTMLElement) { if (menu && menu.b.id === b.id) return closeMenu(); menu = { b, btn }; }
  function closeMenu(focus = false) { const btn = menu && menu.btn; menu = null; if (focus && btn) btn.focus(); }
  async function onop(op: Op) {
    const b = menu!.b; closeMenu();
    if (op === "dl") return toast("バックアップを保存しました", "download");
    if (op === "fav" || op === "pin") return mark(b, op);
    if (op === "scope") {
      let info: ShareInfo = { scope: window.ShareKit.label(b).scope, owner: null, people: [], mine: true };
      try { info = await api<ShareInfo>(`/api/boards/${b.id}/share`); } catch (_) {}
      return open({ kind: "scope", b, info });
    }
    open({ kind: op, b } as Dialog);
  }

  // ---- ダイアログ ----
  type Dialog = { kind: "create" } | { kind: "updates" } | { kind: "rename" | "restore" | "dup" | "delete"; b: BoardRow } | { kind: "scope"; b: BoardRow; info: ShareInfo };
  let dialog = $state<Dialog | null>(null);
  let lastFocus: Element | null = null;
  function open(d: Dialog) { closeMenu(); lastFocus = document.activeElement; dialog = d; }
  function closeDialog() { dialog = null; if (lastFocus && (lastFocus as HTMLElement).isConnected) (lastFocus as HTMLElement).focus(); }
  function openCreate(k?: string) { if (k) nk = k; open({ kind: "create" }); }
  function modalClick(ev: MouseEvent) { const t = ev.target as HTMLElement; if (t === ev.currentTarget || t.closest("[data-x]")) closeDialog(); }
  async function afterDup(id: string) { await load(); await tick(); (document.querySelector(`.cd[data-id="${id}"] a.open`) as HTMLElement | null)?.focus(); }

  // ---- アップデート情報（src/kit/releases.ts）。まだ見ていない新しい日付があれば「NEW!」 ----
  const REL = window.TG_RELEASES || [], REL_KEY = "tg-release-seen";
  const relSeen = () => { try { return localStorage.getItem(REL_KEY) || ""; } catch (_) { return ""; } };
  let seen = $state(relSeen());
  const ymd = (d: string) => String(d || "").replace(/-/g, "/");
  const isNewRel = $derived(REL.length > 0 && REL[0].date > seen);
  let seenAtOpen = $state(""); // 開いたときまでに見ていた日付（ダイアログの中の「NEW」に使う）
  function openUpdates() { seenAtOpen = seen; open({ kind: "updates" }); try { localStorage.setItem(REL_KEY, REL[0].date); } catch (_) {} seen = REL[0].date; }

  // ---- 自分のアカウント（名前・アイコン）。まだ名前がなければ最初に聞く ----
  let me = $state<MeInfo | null>(null);
  const FACE0 = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#c9c9c4"/></svg>');

  function keydown(ev: KeyboardEvent) {
    if (ev.key !== "Escape") return;
    if (dialog) return closeDialog();
    if (menu) closeMenu(true);
  }
  function pointerdown(ev: PointerEvent) { const t = ev.target as HTMLElement; if (menu && !t.closest("#menu") && !t.closest("[data-more]")) closeMenu(); }

  onMount(() => {
    window.__tgOpenCreate = () => openCreate(); // 上の帯の「＋ 新しい図」から
    if (new URLSearchParams(location.search).get("gone")) { const u = new URL(location.href); u.searchParams.delete("gone"); history.replaceState(null, "", u.pathname + u.search + u.hash); setTimeout(() => toast("その図は、公開範囲が変わって見られなくなりました", "lock"), 300); }
    load().then(() => { if (location.hash === "#new") { history.replaceState(null, "", location.pathname + location.search); openCreate(); } })
      .catch((e) => { loaded = true; loadErr = "一覧を読めませんでした：" + (e as Error).message; });
    window.erProfile.ensure().then((m) => { if (m) me = m; });
  });
</script>

<svelte:document onkeydown={keydown} onpointerdowncapture={pointerdown} />

<div class="topbar"><div class="in">
  <a class="brand" href={withAs("/")} title="図の一覧"><img class="logo" src="/favicon.svg" alt="" width="22" height="22">Tunagu</a><!-- 左上：Tunagu のアイコン（public/favicon.svg） -->
  <span class="grow"></span>
  <button type="button" id="me" title="名前とアイコンを変える" hidden={!me} onclick={() => window.erProfile.open()}><img alt="" src={me ? me.icon || FACE0 : FACE0}><span>{me ? me.name || me.email : ""}</span></button>
  {#if me && me.login}<a class="logout" id="logout" href="/logout">ログアウト</a>{/if}<!-- お試し環境（ID とパスワードで入る）だけ -->
</div></div>
<main>
  <div class="head">
    <div><h1>すべての図</h1><p>ER図・フローチャート・付箋ボード・画面遷移図・カンバンを、ひとつの場所でまとめて扱います。開いている人どうしで同時に直せて、変更はすぐ保存されます。</p></div>
    <button type="button" class="upd" id="upd" hidden={!REL.length} title="アップデート情報（増えた機能の一覧）" onclick={openUpdates}>
      {#if REL.length}{#if isNewRel}<span class="nw">NEW!</span>{:else}<Icon name="sparkle" />{/if}<span>{ymd(REL[0].date)} アップデート</span><span class="dt">{isNewRel ? "新しい機能が増えました" : "増えた機能を見る"}</span>{/if}
    </button>
  </div>
  <div class="tools" id="tools" hidden={!boards.length}>
    <label class="search"><Icon name="search" /><input id="q" type="search" placeholder="図の名前で探す" aria-label="図の名前で探す" autocomplete="off" bind:value={q}></label>
    <div class="chips" id="chips" role="group" aria-label="種類でしぼる">
      {#if boards.length}
        <button type="button" class="chip" data-only="" aria-pressed={!only} onclick={() => (only = "")}>すべて <span class="n">{boards.length}</span></button>
        {#if favN || favOnly}<button type="button" class="chip fav" data-favonly="1" aria-pressed={favOnly} title="お気に入りだけ（種類のしぼりと一緒に使えます）" onclick={() => (favOnly = !favOnly)}><Icon name="star" />お気に入り <span class="n">{favN}</span></button>{/if}
        {#each ORDER.filter((k) => counts[k]) as k (k)}<button type="button" class="chip" data-only={k} aria-pressed={only === k} onclick={() => (only = k)}><Icon name={K[k].ic} />{K[k].name} <span class="n">{counts[k]}</span></button>{/each}
      {/if}
    </div>
  </div>
  <div id="list">
    {#if loadErr}
      <p class="none" style="white-space:pre-wrap">{loadErr}</p>
    {:else if loaded && !boards.length}
      <div class="empty"><div class="ics">{#each ["free", "er", "flow", "kanban"] as k (k)}<span style:background={K[k].bg} style:color={K[k].fg}><Icon name={K[k].ic} /></span>{/each}</div>
        <h2>まだ図がありません</h2><p>種類が決まっていなければ「自由ボード」で作って、あとから種類を決められます。</p>
        <button type="button" class="btn primary" data-new="1" onclick={() => openCreate()}><Icon name="plus" />新しい図を作る</button></div>
    {:else if loaded}
      <div class="grid">
        <button type="button" class="newcd" data-new="1" data-nk={newKind || undefined} onclick={() => openCreate(newKind || undefined)}><Icon name="plus" /><span>{newKind ? K[newKind].name + "を作る" : "新しい図を作る"}<small>{newKind ? K[newKind].sub : "迷ったら自由ボード。種類はあとで決められます"}</small></span></button>
        {#each shown as b (b.id)}<BoardCard {b} menuOpen={!!menu && menu.b.id === b.id} onmore={(btn) => openMenu(b, btn)} onfav={() => mark(b, "fav")} />{/each}
      </div>
      {#if !shown.length}<p class="none">当てはまる図がありません。</p>{/if}
    {/if}
  </div>
</main>

{#if menu}<BoardMenu b={menu.b} anchor={menu.btn} {onop} />{/if}
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="modal" id="modal" hidden={!dialog} onclick={modalClick}>
  {#if dialog}
    {#if dialog.kind === "create"}<CreateDialog {boards} bind:nk />
    {:else if dialog.kind === "updates"}<UpdatesDialog rel={REL} seen={seenAtOpen} />
    {:else if dialog.kind === "rename"}<RenameDialog b={dialog.b} onclose={closeDialog} ondone={load} />
    {:else if dialog.kind === "restore"}<RestoreDialog b={dialog.b} onclose={closeDialog} ondone={load} />
    {:else if dialog.kind === "scope"}<ScopeDialog b={dialog.b} info={dialog.info} onclose={closeDialog} ondone={load} />
    {:else if dialog.kind === "dup"}<DupDialog b={dialog.b} onclose={closeDialog} ondone={afterDup} />
    {:else if dialog.kind === "delete"}<DeleteDialog b={dialog.b} onclose={closeDialog} ondone={load} />
    {/if}
  {/if}
</div>
<Toast />

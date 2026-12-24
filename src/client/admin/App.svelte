<!-- 管理画面（/admin。管理者だけ。src/worker が、管理者でなければ 404 を返す）
     すべての図：作った人・作った日・最後に変えた日・公開範囲・見られる人。公開範囲・名前・複製は、ここからできる（相手には知らせない）
     お試し環境（ID とパスワードで入る）だけ：「アカウント」（Accounts.svelte）・「操作の記録」（Audit.svelte）のタブも出す -->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Icon from "../lib/Icon.svelte";
  import Toast from "../lib/Toast.svelte";
  import { api, withAs } from "../lib/api";
  import { kindOf } from "../lib/dom";
  import { toast } from "../lib/toasts.svelte";
  import type { AdminBoard, AdminList, MeInfo, ShareInfo } from "../../shared/types";
  import Face from "./Face.svelte";
  import ScopeBadge from "./ScopeBadge.svelte";
  import AdminScopeDialog from "./dialogs/AdminScopeDialog.svelte";
  import AdminRenameDialog from "./dialogs/AdminRenameDialog.svelte";
  import AdminDupDialog from "./dialogs/AdminDupDialog.svelte";
  import Accounts from "./Accounts.svelte";
  import Audit from "./Audit.svelte";
  import Demo from "./Demo.svelte";
  import { ago, day, nameOfP, ownerOf, personOf, scopeOf } from "./util";

  const K = window.UIKit.KINDS;
  const ORDER = ["free", "er", "flow", "board", "screen", "kanban"];
  window.ShareKit.style(); // 公開範囲のアイコンの色（share.js）

  let data = $state<AdminList>({ boards: [], people: {}, me: "" }), loaded = $state(false), loadErr = $state("");
  let filt = $state("all"), q = $state(""), kind = $state(""), sort = $state("created");
  const FILTERS: [string, string, string | null, (b: AdminBoard) => boolean][] = [
    ["all", "すべての図", "grid", () => true],
    ["s-all", "みんな", null, (b) => b.scope === "all"],
    ["s-some", "選んだ人だけ", null, (b) => b.scope === "some"],
    ["s-me", "作った人だけ", null, (b) => b.scope === "me"],
    ["noown", "作った人の記録なし", "user", (b) => !b.owner],
  ];
  const hay = (b: AdminBoard) => [b.name, K[kindOf(b.type)].name, ...[ownerOf(data, b)].filter(Boolean).flatMap((p) => [p!.name, p!.email]), ...b.share.flatMap((s) => { const p = personOf(data, s.id, s.email); return [p.name, p.email]; })].join(" ").toLowerCase();
  const rows = $derived.by(() => {
    const s = q.trim().toLowerCase(), f = FILTERS.find(([k]) => k === filt)![3];
    const list = data.boards.filter((b) => f(b) && (!kind || kindOf(b.type) === kind) && (!s || hay(b).includes(s)));
    const nameKey = (b: AdminBoard) => nameOfP(ownerOf(data, b)) || "￿";
    const by: Record<string, (a: AdminBoard, b: AdminBoard) => number> = {
      created: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
      updated: (a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)),
      owner: (a, b) => nameKey(a).localeCompare(nameKey(b), "ja") || String(b.createdAt).localeCompare(String(a.createdAt)),
      name: (a, b) => String(a.name).localeCompare(String(b.name), "ja"),
    };
    return list.sort(by[sort] || by.created);
  });
  async function load() { data = await api<AdminList>("/api/admin/boards"); loaded = true; }
  // タブ（お試し環境だけ）：すべての図／アカウント／操作の記録。URL の #accounts・#log でも開く
  let tab = $state(location.hash === "#accounts" ? "accounts" : location.hash === "#log" ? "log" : location.hash === "#demo" ? "demo" : "boards");
  const TABS = $derived([["boards", "すべての図", "grid"], ...(data.mode && data.mode.password ? [["accounts", "アカウント", "users"]] : []), ...(data.mode && data.mode.audit ? [["log", "操作の記録", "history"]] : []), ...(data.mode && data.mode.open ? [["demo", "デモの利用状況", "shield"]] : [])] as [string, string, string][]);
  const HEAD: Record<string, [string, string]> = {
    boards: ["管理画面：すべての図", "だれが・いつ作ったか、公開範囲、見られる人の一覧です。ここで公開範囲や名前を変えても、ほかの人には知らせません。"],
    accounts: ["管理画面：アカウント", "デモに入る ID とパスワードを発行します。渡す相手ごとに分けておくと、いつ入ったかが分かり、もれたときもその ID だけ止められます。同じ ID で何人入っても、図は別々です。"],
    log: ["管理画面：操作の記録", "だれが・いつ・どの図で・何をしたかの記録です。"],
    demo: ["管理画面：デモの利用状況", "デモが使われた量と、使いすぎで止めている IP です。デモの図の中身は、ここからは見られません。"],
  };
  function setTab(t: string) { tab = t; history.replaceState(null, "", t === "boards" ? location.pathname + location.search : "#" + t); }

  // ---- ダイアログ ----
  type Dialog = { kind: "scope"; b: AdminBoard; info: ShareInfo } | { kind: "rename" | "dup"; b: AdminBoard };
  let dialog = $state<Dialog | null>(null), lastFocus: Element | null = null;
  const myId = () => (window.erProfile && window.erProfile.me() ? window.erProfile.me()!.id : data.me);
  function open(d: Dialog) { lastFocus = document.activeElement; dialog = d; }
  function closeDialog() { dialog = null; if (lastFocus && (lastFocus as HTMLElement).isConnected) (lastFocus as HTMLElement).focus(); }
  function modalClick(ev: MouseEvent) { const t = ev.target as HTMLElement; if (t === ev.currentTarget || t.closest("[data-x]")) closeDialog(); }
  async function openScope(b: AdminBoard) {
    let info: ShareInfo;
    try { info = await api<ShareInfo>(`/api/boards/${b.id}/share`); } catch (e) { return toast("読めませんでした：" + (e as Error).message, "close"); }
    open({ kind: "scope", b, info });
  }
  async function afterDup(id: string) {
    await load(); await tick();
    const row = document.querySelector(`tr[data-id="${id}"]`); if (row) { row.scrollIntoView({ block: "center" }); (row.querySelector(".nm a") as HTMLElement | null)?.focus(); }
  }

  let me = $state<MeInfo | null>(null);
  const FACE0 = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#c9c9c4"/></svg>');
  onMount(() => {
    load().catch((e) => { loaded = true; loadErr = "読めませんでした：" + (e as Error).message; });
    window.erProfile.ensure().then((m) => { if (m) me = m; });
  });
</script>

<svelte:window onfocus={() => { if (!dialog) load().catch(() => {}); }} />

<div class="topbar"><div class="in">
  <a class="brand" href={withAs("/")} title="図の一覧"><img class="logo" src="/favicon.svg" alt="" width="22" height="22">Tunagu</a>
  <span class="grow"></span>
  <button type="button" id="me" title="名前とアイコンを変える" hidden={!me} onclick={() => window.erProfile.open()}><img alt="" src={me ? me.icon || FACE0 : FACE0}><span>{me ? me.name || me.email : ""}</span></button>
  {#if me && me.login}<a class="logout" id="logout" href="/logout">ログアウト</a>{/if}
</div></div>
<main>
  <div class="head">
    <span class="mark" aria-hidden="true"><Icon name="shield" /></span>
    <div><h1>{HEAD[tab][0]}</h1><p>{HEAD[tab][1]}</p></div>
  </div>
  {#if TABS.length > 1}
    <div class="tabs" role="tablist" aria-label="管理画面の中身">
      {#each TABS as [k, t, ic] (k)}<button type="button" role="tab" class="tab" data-tab={k} aria-selected={tab === k} onclick={() => setTab(k)}><Icon name={ic} />{t}</button>{/each}
    </div>
  {/if}
  {#if tab === "accounts" && data.mode && data.mode.password}<Accounts />
  {:else if tab === "log" && data.mode && data.mode.audit}<Audit />
  {:else if tab === "demo" && data.mode && data.mode.open}<Demo />
  {:else}
  <div class="stats" id="stats" role="group" aria-label="公開範囲でしぼる">
    {#each FILTERS as [k, t, ic, f] (k)}
      <button type="button" class="stat" data-f={k} aria-pressed={filt === k} onclick={() => (filt = k)}><span class="t">{#if k.startsWith("s-")}{@const L = scopeOf({ scope: k.slice(2) as AdminBoard["scope"], share: [], owner: null })}<ScopeBadge scope={L.scope} ic={L.ic} />{:else}<Icon name={ic || "grid"} />{/if}{t}</span><b>{data.boards.filter(f).length}</b></button>
    {/each}
  </div>
  <div class="tools">
    <label class="search"><Icon name="search" /><input id="q" type="search" placeholder="図の名前・作った人・見られる人でさがす" aria-label="さがす" autocomplete="off" bind:value={q}></label>
    <select class="sel" id="kind" aria-label="種類でしぼる" bind:value={kind}>
      <option value="">すべての種類</option>
      {#each ORDER as t (t)}<option value={t}>{K[t].name}</option>{/each}
    </select>
    <select class="sel" id="sort" aria-label="並べ方" bind:value={sort}>
      <option value="created">作った日が新しい順</option>
      <option value="updated">最後に変えた日が新しい順</option>
      <option value="owner">作った人の順</option>
      <option value="name">名前の順</option>
    </select>
    <span class="count" id="count">{loaded ? `${rows.length} / ${data.boards.length} 件` : ""}</span>
  </div>
  <div class="tbl-wrap"><table>
    <thead><tr><th>図</th><th>作った人</th><th>作った日</th><th>公開範囲と見られる人</th><th style="text-align:right">変える</th></tr></thead>
    <tbody id="rows">
      {#if !loaded}<tr><td colspan="5" class="none">読み込み中…</td></tr>
      {:else if loadErr}<tr><td colspan="5" class="none" style="white-space:pre-wrap">{loadErr}</td></tr>
      {:else if !rows.length}<tr><td colspan="5" class="none">{data.boards.length ? "当てはまる図がありません" : "図がまだありません"}</td></tr>
      {:else}
        {#each rows as b (b.id)}
          {@const k = K[kindOf(b.type)]}
          {@const o = ownerOf(data, b)}
          {@const L = scopeOf(b)}
          {@const ps = b.share.map((s) => personOf(data, s.id, s.email))}
          {@const all = [...(o ? [o] : []), ...ps]}
          {@const wait = ps.filter((p) => !p.joined).length}
          <tr data-id={b.id}>
            <td><div class="nm"><span class="ic" style:--kc={k.fg} style:--kb={k.bg}><Icon name={k.ic} /></span><span><a href={withAs("/b/" + b.id)}>{b.name || k.name}</a><small>{k.name}</small></span>{#if !b.see}<span class="nosee" title="ほかの人の公開範囲の図（管理者なので見られます）"><Icon name="shield" /></span>{/if}</div></td>
            <td>{#if o}<div class="who"><Face p={o} title={o.email} /><span class="t"><b>{nameOfP(o)}</b><small>{o.email}</small></span></div>{:else}<span class="muted" title="公開範囲の機能より前に作った図">記録なし</span>{/if}</td>
            <td class="date" title="作った日：{day(b.createdAt)}／最後に変えた日：{day(b.updatedAt)}">{day(b.createdAt)}<small>最後に変えた日：{ago(b.updatedAt)}</small></td>
            <td><span class="scope"><ScopeBadge scope={L.scope} ic={L.ic} />{L.text}</span>
              {#if b.scope === "me" && !o}<div class="can"><span class="muted">だれも見られません</span></div>
              {:else if b.scope === "some"}<div class="can"><div class="faces" title={all.map((p) => nameOfP(p) + (p.joined ? "" : "（まだログインしていない）")).join("、")}>{#each all.slice(0, 6) as p (p.id)}<Face {p} title={nameOfP(p)} />{/each}<span class="names">{all.slice(0, 3).map(nameOfP).join("・")}{all.length > 3 ? ` ほか${all.length - 3}人` : ""}</span>{#if wait}<span class="wait">未ログイン {wait}</span>{/if}</div></div>{/if}
            </td>
            <td><div class="ops">
              <button type="button" class="op" data-op="scope" onclick={() => openScope(b)}><Icon name="lock" />公開範囲</button>
              <button type="button" class="op" data-op="rename" onclick={() => open({ kind: "rename", b })}><Icon name="rename" />名前</button>
              <button type="button" class="op" data-op="dup" onclick={() => open({ kind: "dup", b })}><Icon name="copy" />複製</button>
              <a class="op" href={withAs("/b/" + b.id)}><Icon name="open" />開く</a>
            </div></td>
          </tr>
        {/each}
      {/if}
    </tbody>
  </table></div>
  <p class="legend"><span class="nosee" aria-hidden="true"><Icon name="shield" /></span>ほかの人の公開範囲で、ふだんはあなたに見えない図（管理者なので見られます）</p>
  {/if}
</main>
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="modal" id="modal" hidden={!dialog} onclick={modalClick} onkeydown={(ev) => ev.key === "Escape" && closeDialog()}>
  {#if dialog}
    {#if dialog.kind === "scope"}<AdminScopeDialog b={dialog.b} info={dialog.info} meId={myId()} onclose={closeDialog} ondone={load} />
    {:else if dialog.kind === "rename"}<AdminRenameDialog b={dialog.b} onclose={closeDialog} ondone={load} />
    {:else if dialog.kind === "dup"}<AdminDupDialog b={dialog.b} {data} meId={myId()} onclose={closeDialog} ondone={afterDup} />
    {/if}
  {/if}
</div>
<Toast />

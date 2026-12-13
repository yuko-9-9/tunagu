<!-- 管理画面の「操作の記録」（お試し環境だけ。だれが・いつ・どの図で・何をしたか。90日で消える）
     図の中の細かい変更は、図を閉じたときに「○か所を変えた・約○分」の1行にまとめて残る -->
<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "../lib/Icon.svelte";
  import { api, withAs } from "../lib/api";
  import { ACT_NAMES } from "../../shared/acts";
  import type { AuditRow } from "../../shared/types";
  import { day } from "./util";

  const NAMES = ACT_NAMES as Record<string, string>;
  const iso = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  let from = $state(iso(new Date(Date.now() - 6 * 86400000))), to = $state(iso(new Date())), person = $state(""), act = $state(""), q = $state("");
  let rows = $state<AuditRow[]>([]), loaded = $state(false), err = $state("");
  // 日付（この端末の時刻）→ 送る形。to はその日の終わりまで
  const params = () => {
    const p = new URLSearchParams();
    if (from) p.set("from", new Date(from + "T00:00:00").toISOString());
    if (to) p.set("to", new Date(new Date(to + "T00:00:00").getTime() + 86400000).toISOString());
    if (person) p.set("person", person);
    if (act) p.set("act", act);
    return p;
  };
  async function load() { err = ""; try { rows = await api<AuditRow[]>("/api/admin/audit?" + params().toString()); } catch (e) { err = "読めませんでした：" + (e as Error).message; } loaded = true; }
  const csvHref = $derived.by(() => { void from; void to; void person; void act; const p = params(); p.set("format", "csv"); return withAs("/api/admin/audit?" + p.toString()); });
  // 人の選択肢（今の記録に出てくる人）
  const known = new Map<string, string>(); // これまでに出てきた人（人でしぼっても、選択肢から消えないように）
  const people = $derived.by(() => { for (const r of rows) if (r.person && !known.has(r.person)) known.set(r.person, r.who ? `${r.who}（${r.login}）` : r.login || r.person); return [...known].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label, "ja")); });
  const shown = $derived.by(() => { const s = q.trim().toLowerCase(); return s ? rows.filter((r) => [r.who, r.login, r.bname, r.detail, NAMES[r.act] || r.act].join(" ").toLowerCase().includes(s)) : rows; });
  const kind = (a: string) => (a.startsWith("login_fail") ? "bad" : a.startsWith("login") || a === "logout" ? "in" : a === "delete" || a === "account_delete" ? "del" : a.startsWith("account") ? "acc" : "");
  onMount(load);
</script>

<section class="audit">
  <div class="tools">
    <label class="f inl">から<input type="date" id="l-from" bind:value={from} onchange={load}></label>
    <label class="f inl">まで<input type="date" id="l-to" bind:value={to} onchange={load}></label>
    <select class="sel" id="l-person" aria-label="人でしぼる" bind:value={person} onchange={load}>
      <option value="">すべての人</option>
      {#each people as p (p.id)}<option value={p.id}>{p.label}</option>{/each}
    </select>
    <select class="sel" id="l-act" aria-label="操作でしぼる" bind:value={act} onchange={load}>
      <option value="">すべての操作</option>
      {#each Object.entries(NAMES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
    </select>
    <label class="search"><Icon name="search" /><input id="l-q" type="search" placeholder="人・図・くわしくでさがす" aria-label="さがす" autocomplete="off" bind:value={q}></label>
    <a class="btn" id="l-csv" href={csvHref} download><Icon name="download" />CSV で保存</a>
    <span class="count" id="l-count">{loaded ? `${shown.length} 件` : ""}</span>
  </div>
  <div class="tbl-wrap"><table>
    <thead><tr><th>日時</th><th>人</th><th>操作</th><th>図</th><th>くわしく</th></tr></thead>
    <tbody id="l-rows">
      {#if !loaded}<tr><td colspan="5" class="none">読み込み中…</td></tr>
      {:else if err}<tr><td colspan="5" class="none">{err}</td></tr>
      {:else if !shown.length}<tr><td colspan="5" class="none">この期間の記録はありません</td></tr>
      {:else}
        {#each shown as r, i (r.at + i)}
          <tr data-act={r.act}>
            <td class="date">{day(r.at)}</td>
            <td><div class="who"><span class="t"><b>{r.who || r.login || "—"}</b>{#if r.who && r.login}<small>{r.login}</small>{/if}</span></div></td>
            <td><span class="act {kind(r.act)}">{NAMES[r.act] || r.act}</span></td>
            <td>{#if r.board}{#if r.act === "delete"}<span>{r.bname || r.board}</span><small class="muted">（消した図）</small>{:else}<a href={withAs("/b/" + r.board)}>{r.bname || r.board}</a>{/if}{:else}<span class="muted">—</span>{/if}</td>
            <td class="det">{r.detail}{#if r.ip}<small class="muted">{r.ip}</small>{/if}</td>
          </tr>
        {/each}
      {/if}
    </tbody>
  </table></div>
  <p class="legend">90日より前の記録は自動で消えます。図の中の変更は、図を閉じたときに「○か所を変えた・約○分」の1行にまとめて残ります。時刻はこの端末の時刻で出します（CSV は日本時間）。</p>
</section>

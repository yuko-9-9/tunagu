<!-- 管理画面の「デモの利用状況」（デモ版だけ）：日ごとに使われた量と、使いすぎで止めている IP -->
<script lang="ts">
  import { onMount } from "svelte";
  import { api } from "../lib/api";
  import { toast } from "../lib/toasts.svelte";
  import type { DemoStatus } from "../../shared/types";

  let s = $state<DemoStatus | null>(null), err = $state("");
  onMount(() => { api<DemoStatus>("/api/admin/demo").then((r) => (s = r)).catch((e) => (err = (e as Error).message)); });
  const num = (n: number) => n.toLocaleString("ja-JP");
  const at = (t: number) => new Date(t).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  async function unblock(k: string, label: string) {
    try { s = await api<DemoStatus>("/api/admin/demo?k=" + encodeURIComponent(k), { method: "DELETE" }); toast(`${label} を止めるのをやめました（効くまで最長5分）`); }
    catch (e) { toast("変えられませんでした：" + (e as Error).message, "close"); }
  }
</script>

{#if err}<p class="muted">読めませんでした：{err}</p>
{:else if s}
  <h2 class="demo-h">日ごとの利用</h2>
  <div class="tbl-wrap"><table>
    <thead><tr><th>日（朝9時に切りかわる）</th><th>始めたデモ</th><th>アクセス</th><th>書きかえ</th><th>止めた IP</th></tr></thead>
    <tbody>{#each s.days as d (d.day)}<tr><td>{d.day}</td><td>{num(d.boxes)} / {num(s.limits.boxes)}</td><td>{num(d.n)} / {num(s.limits.n)}</td><td>{num(d.w)} / {num(s.limits.w)}</td><td>{num(d.blocks)}</td></tr>{/each}</tbody>
  </table></div>
  <h2 class="demo-h">止めている IP</h2>
  <div class="tbl-wrap"><table>
    <thead><tr><th>IP（うしろは隠しています）</th><th>いつまで</th><th style="text-align:right">変える</th></tr></thead>
    <tbody>
      {#each s.blocked as b (b.k)}<tr><td>{b.label}</td><td>{at(b.until)}</td><td style="text-align:right"><button type="button" class="btn" onclick={() => unblock(b.k, b.label)}>止めるのをやめる</button></td></tr>
      {:else}<tr><td colspan="3" class="none">止めている IP はありません</td></tr>{/each}
    </tbody>
  </table></div>
{/if}

<style>.demo-h { font-size: 15px; margin: 22px 0 8px; }</style>

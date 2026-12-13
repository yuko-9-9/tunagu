<!-- 管理画面の「アカウント」（お試し環境だけ。ID とパスワードで入る人を発行する）
     パスワードはこちらで作って、発行したときと作り直したときに1回だけ出す（あとからは見られない） -->
<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "../lib/Icon.svelte";
  import { api } from "../lib/api";
  import { toast } from "../lib/toasts.svelte";
  import type { Account, AccountIssued } from "../../shared/types";
  import { day } from "./util";

  let list = $state<Account[]>([]), loaded = $state(false), msg = $state(""), busy = $state(false);
  const plus = (d: number) => { const t = new Date(Date.now() + d * 86400000); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
  let login = $state(""), name = $state(""), until = $state(plus(14)), admin = $state(false);
  let shown = $state<{ login: string; name: string; password: string; again?: boolean } | null>(null); // 発行したばかりのパスワード（閉じたら消える）
  let confirmDel = $state("");
  // 期限は、その日の終わり（日本時間なら 23:59）まで使える
  const endOf = (d: string) => (d ? new Date(d + "T23:59:59").toISOString() : "");
  const dateOf = (iso: string) => { if (!iso) return ""; const t = new Date(iso); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
  const stateOf = (a: Account) => (a.disabled ? "止めている" : a.expires && Date.parse(a.expires) < Date.now() ? "期限切れ" : "使える");
  async function load() { list = await api<Account[]>("/api/admin/accounts"); loaded = true; }
  async function issue() {
    const id = login.trim().toLowerCase();
    if (!id) { msg = "ID を入れてください"; return; }
    busy = true; msg = "";
    try {
      const r = await api<AccountIssued>("/api/admin/accounts", { method: "POST", body: JSON.stringify({ login: id, name: name.trim(), admin, expires: endOf(until) }) });
      shown = { login: r.account.login, name: r.account.name, password: r.password };
      login = ""; name = ""; admin = false; await load();
    } catch (e) { msg = (e as Error).message; }
    busy = false;
  }
  async function change(a: Account, body: Record<string, unknown>, done: string) {
    try {
      const r = await api<{ account: Account; password?: string }>(`/api/admin/accounts/${encodeURIComponent(a.login)}`, { method: "PATCH", body: JSON.stringify(body) });
      if (r.password) shown = { login: a.login, name: a.name, password: r.password, again: true };
      toast(done, "check"); await load();
    } catch (e) { toast("変えられませんでした：" + (e as Error).message, "close"); }
  }
  async function remove(a: Account) {
    if (confirmDel !== a.login) { confirmDel = a.login; return; }
    confirmDel = "";
    try { await api(`/api/admin/accounts/${encodeURIComponent(a.login)}`, { method: "DELETE" }); toast("消しました", "trash"); await load(); }
    catch (e) { toast("消せませんでした：" + (e as Error).message, "close"); }
  }
  // 相手に送る文（URL・ID・パスワード）
  const message = (s: { login: string; password: string }) => `Tunagu お試し環境\n${location.origin}/login\nID：${s.login}\nパスワード：${s.password}`;
  async function copy() { if (!shown) return; try { await navigator.clipboard.writeText(message(shown)); toast("コピーしました", "copy"); } catch (_) { toast("コピーできませんでした。選んでコピーしてください", "close"); } }
  onMount(() => { load().catch((e) => { loaded = true; msg = "読めませんでした：" + (e as Error).message; }); });
</script>

<section class="acc">
  <form class="acc-new" onsubmit={(ev) => { ev.preventDefault(); issue(); }}>
    <h2><Icon name="userplus" />アカウントを発行する</h2>
    <div class="acc-row">
      <label class="f">ID（ログインに使う。小文字の英数字と . _ -）<input type="text" id="a-login" bind:value={login} maxlength="32" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="taro"></label>
      <label class="f">名前（一覧に出る。本人があとで変えられる）<input type="text" id="a-name" bind:value={name} maxlength="40" autocomplete="off" placeholder="山田 太郎"></label>
      <label class="f">期限（この日まで使える。空なら無期限）<input type="date" id="a-until" bind:value={until}></label>
    </div>
    <label class="check"><input type="checkbox" id="a-admin" bind:checked={admin}><span><b>管理者にする</b><small>すべての図を見られて、アカウントの発行と操作の記録も見られます</small></span></label>
    <div class="bar"><span class="msg" class:err={!!msg} id="a-msg" role="status">{msg}</span><button type="submit" class="btn primary" id="a-issue" disabled={busy}><Icon name="plus" />発行する</button></div>
  </form>

  {#if shown}
    <div class="acc-issued" role="status" id="a-issued">
      <div class="t"><Icon name="lock" /><b>{shown.again ? "パスワードを作り直しました" : "発行しました"}：{shown.name || shown.login}</b></div>
      <pre id="a-text">{message(shown)}</pre>
      <p class="muted">パスワードは、この欄を閉じると二度と出せません（忘れたら作り直します）。相手に送ったら閉じてください。</p>
      <div class="bar"><button type="button" class="btn" onclick={() => (shown = null)}>閉じる</button><button type="button" class="btn primary" id="a-copy" onclick={copy}><Icon name="copy" />コピーする</button></div>
    </div>
  {/if}

  <div class="tbl-wrap"><table>
    <thead><tr><th>ID・名前</th><th>状態</th><th>期限</th><th>最後に入った日</th><th>作った日</th><th style="text-align:right">変える</th></tr></thead>
    <tbody id="a-rows">
      {#if !loaded}<tr><td colspan="6" class="none">読み込み中…</td></tr>
      {:else if !list.length}<tr><td colspan="6" class="none">まだアカウントがありません。上で発行してください。</td></tr>
      {:else}
        {#each list as a (a.login)}
          {@const st = stateOf(a)}
          <tr data-login={a.login}>
            <td><div class="who"><span class="t"><b>{a.login}{#if a.admin}<span class="adm" title="管理者"><Icon name="shield" /></span>{/if}</b><small>{a.name || "名前なし"}</small></span></div></td>
            <td><span class="st" class:off={st !== "使える"}>{st}</span></td>
            <td class="date"><input type="date" class="until" aria-label="{a.login} の期限" value={dateOf(a.expires)} onchange={(ev) => change(a, { expires: endOf((ev.currentTarget as HTMLInputElement).value) }, "期限を変えました")}></td>
            <td class="date">{a.lastLogin ? day(a.lastLogin) : "まだ"}</td>
            <td class="date">{day(a.createdAt)}</td>
            <td><div class="ops">
              {#if a.disabled}<button type="button" class="op" data-op="enable" onclick={() => change(a, { disabled: false }, "使えるようにしました")}><Icon name="unlock" />戻す</button>
              {:else}<button type="button" class="op" data-op="disable" onclick={() => change(a, { disabled: true }, "止めました")}><Icon name="lock" />止める</button>{/if}
              <button type="button" class="op" data-op="reset" onclick={() => change(a, { reset: true }, "パスワードを作り直しました")}><Icon name="rename" />パスワードを作り直す</button>
              <button type="button" class="op danger" data-op="delete" onclick={() => remove(a)} onblur={() => setTimeout(() => (confirmDel = ""), 200)}><Icon name="trash" />{confirmDel === a.login ? "もう一度押すと消す" : "消す"}</button>
            </div></td>
          </tr>
        {/each}
      {/if}
    </tbody>
  </table></div>
  <p class="legend">止めた・消したアカウントでは、もう入れません（開いたままの図は、閉じるか読み込み直したときに出されます）。消しても、その人が作った図と操作の記録は残ります。</p>
</section>

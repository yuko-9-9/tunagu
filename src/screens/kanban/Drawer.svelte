<!-- 右の欄（開いたカードの中身）。描き直すたびに作り直す（前と同じ。書いている途中の欄があるときは、store の renderDrawer が描き直さない） -->
<script lang="ts">
  import { tick } from "svelte";
  import * as K from "./store.svelte";
  import type { Card, Label } from "./store.svelte";
  type DV = NonNullable<ReturnType<typeof K.drawerView>>;
  let { d }: { d: DV } = $props();
  const IC = K.IC, keys = Object.keys(K.LC);

  const grow = (n: HTMLTextAreaElement) => { n.style.height = "auto"; n.style.height = n.scrollHeight + "px"; };
  function titleKey(ev: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
    ev.stopPropagation(); const ti = ev.currentTarget;
    if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); ti.blur(); }
    if (ev.key === "Escape") { ti.value = K.openCardTitle(); ti.blur(); }
  }
  const setWho = (u: string) => K.editCard((c) => { if (u) c.assignee = u; else delete c.assignee; return c; });
  const setDue = (v: string) => K.editCard((c) => { if (/^\d{4}-\d{2}-\d{2}$/.test(v)) c.due = v; else delete c.due; return c; });
  const toggleLabel = (k: string) => K.editCard((c) => { const s = new Set(c.labels || []); s.has(k) ? s.delete(k) : s.add(k); const keep = K.labelsList().map((l) => l.k).filter((x) => s.has(x)); if (keep.length) c.labels = keep; else delete c.labels; return c; });
  const cycleColor = (k: string) => K.editLabelsList((list) => list.map((l) => (l.k === k ? { ...l, color: keys[(keys.indexOf(l.color) + 1) % keys.length] } : l)));
  function renameLabel(k: string, raw: string) { const v = raw.trim().slice(0, 30); if (v) K.editLabelsList((list) => list.map((l) => (l.k === k ? { ...l, name: v } : l))); }
  const delLabel = (k: string) => K.editLabelsList((list) => list.filter((l) => l.k !== k));
  const addLabel = () => K.editLabelsList((list: Label[]) => { const used = new Set(list.map((l) => l.color)); list.push({ k: K.uid("l"), name: "新しいラベル", color: keys.find((x) => !used.has(x)) || "gray" }); return list; });
  const setDesc = (raw: string) => K.editCard((c) => { const v = raw.replace(/\s+$/, "").slice(0, 10000); if (v) c.desc = v; else delete c.desc; return c; });
  const setUrl = (raw: string) => K.editCard((c: Card) => { let v = raw.trim().slice(0, 2000); if (v && !/^https?:\/\//i.test(v) && /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v)) v = "https://" + v; if (v && /^https?:\/\//i.test(v)) c.url = v; else delete c.url; return c; });
  // ほかの図へのリンク（src/kit/links.ts の部品をそのまま使う）
  function refsBox(box: HTMLElement) {
    const L = K.LINKS; if (!L) return;
    box.innerHTML = L.listHtml(d.refs as any[], !d.ro);
    L.wire(box, d.refs as any[], (refs) => K.editCard((c) => { if (refs.length) c.refs = refs; else delete c.refs; return c; }), () => K.renderDrawer());
  }
  let cm = $state<HTMLTextAreaElement>();
  function send() { if (cm && K.sendComment(cm.value)) tick().then(() => { const n = K.ROOT.getElementById("d-cm"); if (n) n.focus(); }); }
</script>

<div class="top"><textarea id="d-title" rows="1" aria-label="カードの題名" readonly={d.ro} value={d.title} use:grow oninput={(e) => grow(e.currentTarget)} onkeydown={titleKey} onchange={(e) => { const v = e.currentTarget.value; K.editCard((c) => ({ ...c, title: v.trim().slice(0, 500) || c.title })); }}></textarea><button class="x" type="button" id="d-close" aria-label="閉じる" title="閉じる（Esc）" onclick={K.closeDrawer}>{@html IC("close")}</button></div>
<p class="sub">{d.sub}</p>
{#if d.watch}<div class="watching">{#each d.watch.faces as f, i (i)}<img alt="" src={f}>{/each}{d.watch.names} も見ています</div>{/if}
<div class="lbl">列</div><select id="d-col" disabled={d.ro} onchange={(e) => K.moveOpenCardTo(e.currentTarget.value)}>{#each d.cols as x (x.id)}<option value={x.id} selected={x.id === d.col}>{x.name}</option>{/each}</select>
<div class="lbl">担当</div><div class="people-pick"><button type="button" class="none" data-who="" aria-pressed={!d.assignee} disabled={d.ro} onclick={() => setWho("")}>なし</button>{#each d.people as u (u.id)}<button type="button" data-who={u.id} aria-pressed={d.assignee === u.id} disabled={d.ro} onclick={() => setWho(u.id)}><img alt="" src={u.src}>{u.name}</button>{/each}</div>
<p class="note">担当の候補は、このカンバンを開いたことのある人です。</p>
<div class="lbl">期限</div><div class="row"><input type="date" id="d-due" value={d.due} readonly={d.ro} onchange={(e) => setDue(e.currentTarget.value)}>{#if d.due && !d.ro}<button class="btn small" type="button" id="d-due-x" onclick={() => setDue("")}>期限をなくす</button>{/if}{#if d.dueTip}<span class="note" style="margin:0;color:{d.dueTip.color}">{d.dueTip.text}</span>{/if}</div>
<div class="lbl">ラベル{#if !d.ro}<button class="lnk" type="button" id="d-lbl-edit" onclick={K.toggleEditLabels}>{d.editLabels ? "終わる" : "ラベルを編集"}</button>{/if}</div>
{#if d.editLabels}
  <div class="lbl-edit">{#each d.labels as l (l.k)}<div class="r"><button type="button" class="sw" data-lcol={l.k} title="色を変える" aria-label="色を変える" style="background:{l.bg};box-shadow:inset 0 0 0 2px {l.ink}" onclick={() => cycleColor(l.k)}></button><input type="text" data-lname={l.k} value={l.name} maxlength="30" aria-label="ラベルの名前" onchange={(e) => renameLabel(l.k, e.currentTarget.value)} onkeydown={(e) => { e.stopPropagation(); if (e.key === "Enter" && !e.isComposing) e.currentTarget.blur(); }}><button type="button" class="del" data-ldel={l.k} title="このラベルを消す" aria-label="このラベルを消す" onclick={() => delLabel(l.k)}>×</button></div>{/each}<div><button class="btn small" type="button" id="d-lbl-add" onclick={addLabel}>＋ ラベルを足す</button></div></div>
{:else}
  <div class="lbl-pick">{#if d.labels.length}{#each d.labels as l (l.k)}<button type="button" data-lbl={l.k} aria-pressed={l.on} style="background:{l.bg};color:{l.ink}" disabled={d.ro} onclick={() => toggleLabel(l.k)}>{l.name}</button>{/each}{:else}<span class="note" style="margin:0">ラベルはまだありません</span>{/if}</div>
{/if}
<div class="lbl">説明</div><textarea class="desc" id="d-desc" placeholder="くわしい内容・メモ" readonly={d.ro} value={d.desc} onchange={(e) => setDesc(e.currentTarget.value)} onkeydown={(e) => e.stopPropagation()}></textarea>
<div class="lbl">リンク</div><div class="row" style="flex-wrap:nowrap"><input type="text" id="d-url" value={d.url} placeholder="https://…（Figma・資料など）" readonly={d.ro} onchange={(e) => setUrl(e.currentTarget.value)} onkeydown={(e) => { e.stopPropagation(); if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }}>{#if d.url}<button class="btn small" type="button" id="d-url-open" style="flex:none;white-space:nowrap" onclick={K.openUrl}>開く</button>{/if}</div>
{#if d.links}<div class="lbl">ほかの図へ</div><div id="d-refs" use:refsBox></div>{/if}
<div class="lbl">コメント{#if d.comments.length}（{d.comments.length}）{/if}</div>
<div class="cmts">{#each d.comments as m (m.id)}<div class="cmt"><img alt="" src={m.face}><div><div class="h"><b>{m.name}</b><span>{m.when}</span>{#if m.mine}<button type="button" class="cm-ib" data-cmdel={m.id} title="消す" aria-label="消す" onclick={() => K.armCommentDel(m.id)}>{@html IC("trash")}</button>{/if}</div><div class="b">{m.text}</div>{#if m.arm}<div class="cf" role="alert"><span>このコメントを消しますか？</span><span class="row"><button class="btn small" type="button" data-cmdel-x="1" onclick={() => K.armCommentDel(null)}>やめる</button><button class="btn small danger-fill" type="button" data-cmdel-ok={m.id} onclick={() => K.deleteComment(m.id)}>{@html IC("trash")}消す</button></span></div>{/if}</div></div>{/each}</div>
{#if d.canComment}<div class="cm-new" style="margin-top:10px"><textarea id="d-cm" bind:this={cm} placeholder="コメントを書く（{K.isMac ? "⌘" : "Ctrl"}＋Enter で送る）" aria-label="コメント" onkeydown={(e) => { e.stopPropagation(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}></textarea><div class="row" style="margin-top:6px"><button class="btn small primary" type="button" id="d-cm-send" onclick={send}>{@html IC("send")}送信</button></div></div>{/if}
{#if !d.ro}<div class="row" style="margin-top:22px"><button class="btn small" type="button" id="d-dup" onclick={K.duplicateCard}>{@html IC("copy")}複製</button><button class="btn small {d.cardDel ? "armed" : "danger"}" type="button" id="d-del" onclick={K.deleteCard}>{@html IC("trash")}{d.cardDel ? "もう一度押すと消します" : "カードを消す"}</button></div>{/if}

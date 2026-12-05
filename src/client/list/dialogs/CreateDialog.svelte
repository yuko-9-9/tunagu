<!-- 新しい図を作る（種類 → 名前 → 公開範囲。作り方は「ほかの作り方」の中：テンプレート・schema.prisma・Mermaid・バックアップ） -->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Modal from "../../lib/Modal.svelte";
  import Icon from "../../lib/Icon.svelte";
  import ScopePicker from "../../lib/ScopePicker.svelte";
  import { api, myId, withAs } from "../../lib/api";
  import { kindOf, isEnter } from "../../lib/dom";
  import type { Content, ShareCtl } from "../../lib/legacy";
  import type { BoardRow } from "../../../shared/types";
  import { FAM_KEY, MODES, ORDER, famOf, type Mode } from "../modes";

  let { boards, nk = $bindable("free") }: { boards: BoardRow[]; nk?: string } = $props();
  const K = window.UIKit.KINDS;
  const TEMPLATES = Object.entries(window.FlowKit.TEMPLATES);

  let name = $state("");
  let sample = $state(false);
  let mode = $state<Mode>("blank");
  let tpl = $state(TEMPLATES[0] ? TEMPLATES[0][0] : "");
  let schemaText = $state("");
  let mmText = $state("");
  let schemaFiles = $state<FileList | null>(null);
  let jsonFiles = $state<FileList | null>(null);
  let msg = $state(""), err = $state(false), busy = $state(false);
  let howOpen = $state(false);
  let shareCtl = $state<ShareCtl | null>(null);
  let nameIn: HTMLInputElement, kindsEl: HTMLDivElement;

  const modes = $derived(MODES[nk]);
  const placeholder = $derived(K[nk].name + " " + (boards.filter((b) => kindOf(b.type) === nk).length + 1));
  const sampleDesc = $derived(window.ErSamples ? (window.ErSamples.desc[nk] || "") + "。あとで消せます" : "");
  // 種類を変えたとき、その種類に無い作り方なら「空から」に戻す
  $effect(() => { if (!modes.some(([v]) => v === mode)) mode = "blank"; });
  const curLabel = $derived("（今：" + (modes.find(([v]) => v === mode) || modes[0])[1] + "）");

  onMount(() => { setTimeout(() => nameIn && nameIn.focus(), 20); });

  function pick(k: string) { nk = k; }
  async function kindsKey(ev: KeyboardEvent) {
    if (!["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(ev.key)) return;
    ev.preventDefault();
    const i = ORDER.indexOf(nk), d = ev.key === "ArrowDown" || ev.key === "ArrowRight" ? 1 : -1;
    nk = ORDER[(i + d + ORDER.length) % ORDER.length];
    await tick();
    (kindsEl.querySelector(`[data-kind="${nk}"]`) as HTMLElement | null)?.focus();
  }
  function clearErr() { if (err) { err = false; msg = ""; } }

  async function make() {
    msg = ""; err = false;
    const type = nk, title = name.trim() || placeholder;
    const scp = shareCtl ? shareCtl.problem() : "";
    if (scp) { shareCtl!.showProblem(scp); err = true; msg = scp; return; }
    let content: Content;
    try {
      const fam = famOf(type), m = sample ? "sample" : mode;
      const meId = myId() || undefined;
      if (m === "sample") {
        const c = window.ErSamples ? window.ErSamples.build(type, { me: meId }) : null;
        if (!c) throw new Error("この種類のサンプルはありません");
        content = c; content.meta = { ...(content.meta || {}) };
      } else if (m === "json") {
        const f = jsonFiles && jsonFiles[0];
        if (!f) throw new Error("バックアップのファイルを選んでください");
        content = JSON.parse(await f.text());
        if (!content || typeof content !== "object" || !content[FAM_KEY[fam]]) {
          const other = content && (Object.keys(FAM_KEY) as (keyof typeof FAM_KEY)[]).find((k) => content[FAM_KEY[k]]);
          const t = content && typeof content.type === "string" ? content.type : "";
          throw new Error(other ? `${t && K[t] ? K[t].name : other === "er" ? "ER図" : other === "kanban" ? "カンバン" : "フローチャート"}のバックアップです。上で種類を選び直してください` : "バックアップ（JSON）ではないようです");
        }
        delete content.type;
      } else if (fam === "kanban") {
        const d = window.KanbanKit.defaults();
        content = { cols: d.cols, cards: {}, meta: { labels: d.meta.labels } };
      } else if (fam === "flow") {
        if (m === "mm") {
          const g = window.FlowKit.parseMermaid(mmText);
          if (!g.nodes.length) throw new Error("図形が見つかりませんでした。flowchart TD のような1行目と、A --> B のような行があるか見てください");
          if (type === "screen") window.FlowKit.asScreens(g);
          const res = window.FlowKit.layout(g, {});
          if (type === "screen") window.FlowKit.codeScreens(res.nodes);
          content = { nodes: res.nodes, links: res.links, frames: res.frames, meta: {} };
        } else if (m === "tpl") {
          content = { nodes: {}, links: {}, frames: window.FlowKit.template(tpl, 0, 0), meta: {} };
        } else content = { nodes: {}, links: {}, frames: {}, meta: {} };
      } else if (m === "blank") content = { tables: {}, edges: {}, frames: {}, meta: {} };
      else {
        const f = schemaFiles && schemaFiles[0], txt = f ? await f.text() : schemaText;
        if (!txt.trim()) throw new Error("schema.prisma のファイルを選ぶか、中身を貼り付けてください");
        const sch = window.PrismaER.parse(txt);
        if (!Object.keys(sch.tables).length) throw new Error("model が見つかりませんでした");
        content = { ...window.PrismaER.buildBoard(sch), meta: { schema: { ...sch, file: f ? f.name : "schema.prisma（貼り付け）", importedAt: new Date().toISOString() } } };
      }
      const meta = content.meta || {}, page = meta.page || {};
      content.meta = { ...meta, page: { ...page, title, sub: page.sub || "" } };
      busy = true; msg = "作っています…";
      const b = await api<BoardRow>("/api/boards", { method: "POST", body: JSON.stringify({ name: title, type, ...(shareCtl ? shareCtl.value() : { scope: "all" }) }) });
      await api(`/api/b/${b.id}/import`, { method: "POST", body: JSON.stringify(content) });
      location.href = withAs(`/b/${b.id}`);
    } catch (e) {
      err = true; msg = "作れませんでした：" + (e instanceof Error ? e.message : String(e));
      busy = false;
      if (mode !== "blank") howOpen = true;
    }
  }
</script>

<Modal title="新しい図を作る">
  <p class="lead">種類を選んでください。決まっていなければ「自由ボード」で作って、あとから種類を変えられます（ER図・カンバン以外）。</p>
  <div class="kinds" role="radiogroup" aria-label="図の種類" id="m-kinds" bind:this={kindsEl} onkeydown={kindsKey} tabindex="-1">
    {#each ORDER as k (k)}
      <button type="button" class="kind" role="radio" data-kind={k} aria-checked={nk === k} onclick={() => pick(k)}>
        {#if k === "free"}<span class="rec">迷ったらこれ</span>{/if}<span class="ic" style:background={K[k].bg} style:color={K[k].fg}><Icon name={K[k].ic} /></span><span><b>{K[k].name}</b><small>{K[k].sub}</small></span>
      </button>
    {/each}
  </div>
  <label class="f">名前（あとで変えられます）<input type="text" id="m-name" autocomplete="off" maxlength="200" {placeholder} bind:value={name} bind:this={nameIn} onkeydown={(ev) => isEnter(ev) && make()}></label>
  <label class="check"><input type="checkbox" id="m-sample" bind:checked={sample}><span><b>サンプル入りで作る</b><small id="m-sample-d">{sampleDesc}</small></span></label>
  <div class="f" style="display:grid;gap:4px;font-size:12px;color:var(--muted);margin-bottom:14px">公開範囲（あとで変えられます）<ScopePicker id="m-scope" scope="all" meId={myId()} bind:ctl={shareCtl} onChange={clearErr} /></div>
  <details class="how" id="m-how" hidden={sample} bind:open={howOpen}><summary><Icon name="chevron" />ほかの作り方 <span class="cur" id="m-cur">{curLabel}</span></summary>
    <div class="modes" role="radiogroup" aria-label="作り方" id="m-modes">
      {#each modes as [v, t, sub] (v)}<label><input type="radio" name="mode" value={v} bind:group={mode}>{t}<small>{sub}</small></label>{/each}
    </div>
    <div class="src" id="src-schema" hidden={mode !== "schema"}>
      <label class="f">schema.prisma のファイル<input type="file" id="schema-file" accept=".prisma,text/plain" bind:files={schemaFiles}></label>
      <label class="f">またはここに貼り付け<textarea id="schema-text" placeholder={"model User {\n  id    String @id\n  ...\n}"} bind:value={schemaText}></textarea></label>
    </div>
    <div class="src" id="src-mm" hidden={mode !== "mm"}>
      <label class="f">Mermaid の flowchart を貼り付け<textarea id="mm-text" placeholder={"flowchart TD\n  A([開始]) --> B[注文を受ける]\n  B --> C{在庫はある？}\n  C -->|はい| D[[出荷する]]\n  C -->|いいえ| E[/取り寄せる/]"} bind:value={mmText}></textarea></label>
      <p class="lead" style="margin:-4px 0 0">subgraph はレーンになります（TD なら縦、LR なら横）。</p>
    </div>
    <div class="src" id="src-tpl" hidden={mode !== "tpl"}><div class="tpls" role="radiogroup" aria-label="テンプレート">
      {#each TEMPLATES as [k, t] (k)}<label><input type="radio" name="tpl" value={k} bind:group={tpl}>{t.name}<small>{t.desc}</small></label>{/each}
    </div></div>
    <div class="src" id="src-json" hidden={mode !== "json"}><label class="file"><Icon name="upload" /><input type="file" id="json-file" accept=".json,application/json" aria-label="バックアップのファイル" bind:files={jsonFiles}></label></div>
  </details>
  <div class="bar"><span class="msg" class:err id="m-msg" role="status">{msg}</span><button type="button" class="btn" data-x="1">やめる</button><button type="button" class="btn primary" id="m-make" disabled={busy} onclick={make}><Icon name="plus" />作る</button></div>
</Modal>

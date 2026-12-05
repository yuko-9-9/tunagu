<!-- 公開範囲（みんな／選んだ人だけ／自分だけ）を選ぶ部品。中身は public/lib/share.js の ShareKit（図の画面の上の帯と同じもの）
     ctl に ShareKit の操作（value・problem・showProblem）が入る -->
<script lang="ts">
  import { onMount } from "svelte";
  import type { Scope, SharePerson } from "../../shared/types";
  import type { ShareCtl } from "./legacy";
  import { api } from "./api";
  let { id, scope = "all", who = "", people = [], meId, onChange, ctl = $bindable(null) }: { id: string; scope?: Scope; who?: string; people?: SharePerson[]; meId: string | null; onChange?: () => void; ctl?: ShareCtl | null } = $props();
  let root: HTMLDivElement;
  onMount(() => {
    root.innerHTML = window.ShareKit.html(scope, who);
    ctl = window.ShareKit.mount(root, { scope, people, meId, who, api, onChange });
  });
</script>

<div {id} bind:this={root}></div>

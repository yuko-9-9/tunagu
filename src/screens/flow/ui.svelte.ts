// フローチャート系の画面で、Svelte の枠（FlowShell.svelte）が描く「変わるところ」。前の作り（flow.*.js・collab_block.js）が、ここに入れる
export const FUI = $state({
  zoom: "100%", // 倍率（右下）
  status: "読み込み中…", statusErr: false, // 保存の知らせ
  undoOff: false, redoOff: false, // 元に戻す・やり直す
  kind: { set: false, html: "", bg: undefined as string | undefined, fg: undefined as string | undefined, can: false, title: undefined as string | undefined }, // 図の種類のボタン
  cmMode: false, // コメントのボタン
  people: [] as { id: string; title: string; label: string; color: string; src: string }[], peopleMore: 0, peopleHidden: true, // 今見ている人
});

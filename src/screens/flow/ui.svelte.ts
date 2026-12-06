// フローチャート系の画面で、Svelte の部品（FlowShell.svelte ほか）と前の作り（flow.*.js・collab_block.js）が受け渡すもの
//   FUI … Svelte が描く「変わるところ」。前の作りがここに入れると、Svelte が描き直す
//   FA  … Svelte の部品から前の作りを呼ぶ入口。前の作りが動き出すときに中身を入れる（flow.part3.js）

export type PalItem = { key: string; label: string; svg: string; kbd: string }; // パレットの1つ（kbd はヒントの下の段）
export type PalGroup = { h: string; items: PalItem[] };
export type KindItem = { k: string; name: string; sub: string; icon: string; bg: string; fg: string; on: boolean }; // 図の種類のメニュー
export type ArrItem = { a: string; label: string; small: string }; // 「整える」のメニュー

export const FUI = $state({
  zoom: "100%", // 倍率（右下）
  status: "読み込み中…", statusErr: false, // 保存の知らせ
  undoOff: false, redoOff: false, // 元に戻す・やり直す
  kind: { set: false, html: "", bg: undefined as string | undefined, fg: undefined as string | undefined, can: false, title: undefined as string | undefined }, // 図の種類のボタン
  cmMode: false, // コメントのボタン
  people: [] as { id: string; title: string; label: string; color: string; src: string }[], peopleMore: 0, peopleHidden: true, // 今見ている人
  palette: [] as PalGroup[], paletteOff: false, arrangeOff: false, // 左のパレット（書けない人には出さない）・「整える」のボタン
  tip: { show: false, label: "", kbd: "", left: "", top: "" }, // パレットのヒント
  hint: "", // 図の下のひとこと（矢印をつないでいる途中・コメントを付けるとき）
  msg: { html: "", empty: false, pe: null as string | null }, // 図のまん中のお知らせ（empty：空のときのお知らせ。pe：ボタンのないお知らせは下の図に操作を通す）
  kindOpen: false, kindX: null as number | null, kindItems: [] as KindItem[], // 図の種類のメニュー（開いたときの中身）
  arrOpen: false, arrX: null as number | null, arrItems: [] as ArrItem[], // 「整える」のメニュー
});

export const FA = {
  canSwitchKind: (): boolean => false,
  kindItems: (): KindItem[] => [],
  setKind: async (_k: string): Promise<void> => {},
  arrangeItems: (): ArrItem[] => [],
  arrange: (_a: string): void => {},
};

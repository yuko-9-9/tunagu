// フローチャート系の画面で、Svelte の部品（FlowShell.svelte ほか）と動き（engine。TypeScript）が受け渡すもの
//   FUI … Svelte が描く「変わるところ」。engine がここに入れると、Svelte が描き直す
//   FA  … Svelte の部品から engine を呼ぶ入口。engine が動き出すときに中身を入れる（panel.ts・arrange.ts・head.ts）

export type PalItem = { key: string; label: string; svg: string; kbd: string }; // パレットの1つ（kbd はヒントの下の段）
export type PalGroup = { h: string; items: PalItem[] };
export type KindItem = { k: string; name: string; sub: string; icon: string; bg: string; fg: string; on: boolean }; // 図の種類のメニュー
export type ArrItem = { a: string; label: string; small: string }; // 「整える」のメニュー
// 右の欄（Panel.svelte）：何を出すか。engine/panel.ts の renderPanel が、描き直すたびに v を1つ増やして入れる（v が変わると欄を作り直す）
type Obj = Record<string, any>;
export type VoteInfo = { count: number; mine: boolean; can: boolean; left: number; voters: { name: string; face: string }[] };
export type PanelVM = { v: number; ro: boolean; board: boolean; screen: boolean } & (
  | { mode: "none" }
  | { mode: "node"; id: string; n: Obj; scr: boolean; refs: string | null; by: { name: string; face: string } | null; vote: VoteInfo | null } // 図形を1つ
  | { mode: "multi"; count: number; allSt: boolean; align?: string; valign?: string } // 図形をいくつか
  | { mode: "link"; l: Obj; from: string; to: string } // 矢印
  | { mode: "frame"; f: Obj } // レーン・グループ
  | { mode: "count"; count: number } // 矢印とレーンなど
  | { mode: "overview"; title: string; stats: [number, string][]; tabs: [string, string][]; tab: string; cmOpen: number | null; pane: Obj } // 何も選んでいない（図のこと・タブ）
);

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
  panel: { v: 0, ro: false, board: false, screen: false, mode: "none" } as PanelVM, // 右の欄
});

export const FA = {
  canSwitchKind: (): boolean => false,
  kindItems: (): KindItem[] => [],
  setKind: async (_k: string): Promise<void> => {},
  arrangeItems: (): ArrItem[] => [],
  arrange: (_a: string): void => {},
  mini: (_shape: string, _color?: string, _dev?: string): string => "", // 形の小さな絵（パレットと同じ）
  icons: (): { k: string; label: string; svg: string }[] => [], // 図形に付けるアイコン
  iconInks: (): { k: string; t: string; c: string }[] => [], // アイコン（1色）の色
};

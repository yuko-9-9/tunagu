// コメントの色（ER図・フローチャート系で共通）。やりとりの最初の書き込みに color（キー）で持つ。色なしは持たない
//   吹き出しの色・コメントのやりとりの上の色ボタン・右の欄の一覧の色の絞り込みに使う
export const CM_COLORS: [key: string, label: string, color: string][] = [
  ["red", "赤", "#e5484d"],
  ["orange", "オレンジ", "#f08c00"],
  ["yellow", "黄", "#e2b100"],
  ["green", "緑", "#2f9e5b"],
  ["blue", "青", "#3b6fd8"],
  ["purple", "紫", "#8a5cd0"],
];
export const cmColor = (key: unknown) => CM_COLORS.find((c) => c[0] === key) || null;

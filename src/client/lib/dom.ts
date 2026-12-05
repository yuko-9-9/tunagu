// 小さな道具
export const fmt = (iso: string): string => { // 一覧の「更新 11/30 14:03」（今年でなければ年月日）
  try { const d = new Date(iso), now = new Date(); return d.toLocaleString("ja-JP", d.getFullYear() === now.getFullYear() ? { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" } : { year: "numeric", month: "numeric", day: "numeric" }); } catch (_) { return ""; }
};
export const kindOf = (t: string): string => (window.UIKit.KINDS[t] ? t : "er");
// 日本語の入力の途中（変換中）の Enter は、決定の Enter として扱わない
export const isEnter = (ev: KeyboardEvent): boolean => ev.key === "Enter" && !ev.isComposing;

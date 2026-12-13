// 図の種類ごとの作り方（src/worker/shared.ts の TYPES と同じ種類。fam は中身の形）
export type Mode = "blank" | "tpl" | "schema" | "mm" | "json";
const JSON_MODE: [Mode, string, string] = ["json", "バックアップ（JSON）から", "「バックアップを保存」で保存したファイル"];
export const MODES: Record<string, [Mode, string, string][]> = {
  free: [["blank", "空から作る", "付箋・図形・画面・枠をなんでも"], ["tpl", "テンプレートから", "KPT・ふりかえり などのレーン付き"], JSON_MODE],
  er: [["blank", "空から作る", "表・線を自分で足していく"], ["schema", "schema.prisma から", "表・列・線を自動で並べる"], JSON_MODE],
  flow: [["blank", "空から作る", "図形・矢印を自分で置いていく"], ["mm", "Mermaid から", "flowchart の文章から自動で並べる"], JSON_MODE],
  board: [["blank", "空から作る", "付箋を自由に貼っていく"], ["tpl", "テンプレートから", "KPT・ふりかえり などのレーン付き"], JSON_MODE],
  screen: [["blank", "空から作る", "画面と遷移の矢印を置いていく"], ["mm", "Mermaid から", "四角を画面にして自動で並べる"], JSON_MODE],
  kanban: [["blank", "ふつうの4列で作る", "やること・進行中・確認待ち・完了"], JSON_MODE],
};
export const ORDER = ["free", "er", "flow", "board", "screen", "kanban"];
const FAM: Record<string, "er" | "flow" | "kanban"> = { er: "er", kanban: "kanban", free: "flow", flow: "flow", board: "flow", screen: "flow" };
export const FAM_KEY = { er: "tables", flow: "nodes", kanban: "cols" } as const; // JSON の中にあるはずのもの
export const famOf = (t: string) => FAM[t] || "er";
// カードの ⋯ のメニューの項目
export type Op = "rename" | "dup" | "scope" | "dl" | "restore" | "delete" | "fav" | "pin";

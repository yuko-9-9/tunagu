// 図の中を探す（ER図・フローチャート系で共通）：文字のそろえ方・当たり方・並べ方
//   ・全角／半角、大文字／小文字、カタカナ／ひらがなの違いは見ない（「ＩＤ」「id」、「オーダー」「おーだー」は同じ）
//   ・空白・_・-・・ は見ない（「order_item」「OrderItem」「order item」は同じ）
//   ・空白で区切ると、全部の言葉を含むものだけ（「user email」→ user 表の email 列）
//   ・並べ方：名前がぴったり → 名前の頭から → 名前の途中 → ほかの欄（論理名・説明・型など）。同じなら種類の順、短い順

export type FindItem = {
  kind: string; // 種類（表・列・付箋・図形 など。一覧に出す）
  order: number; // 種類の並び（小さいほど上）
  id: string; // 図の上の物の id（印を付ける・移るのに使う）
  main: string; // 一覧の1行目（名前など）
  sub?: string; // 一覧の2行目（どの表の列か など）
  fields: string[]; // 探す欄（先頭がいちばん大事。main と同じものを先頭に）
  ref?: unknown; // 移るときに使うもの（画面ごと）
};
export type FindHit = { item: FindItem; score: number };

export const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)) // カタカナ → ひらがな
    .replace(/[\s_\-‐－・･]/g, "");

export const terms = (q: string) => String(q || "").normalize("NFKC").split(/\s+/).map(norm).filter(Boolean);

// 1つの物の点数（小さいほど上）。当たらなければ -1
export function scoreItem(item: FindItem, ts: string[]): number {
  if (!ts.length) return -1;
  const fs = item.fields.map(norm);
  let total = 0;
  for (const t of ts) {
    let best = -1;
    fs.forEach((f, i) => {
      if (!f) return;
      const k = f === t ? 0 : f.startsWith(t) ? 1 : f.includes(t) ? 2 : -1;
      if (k < 0) return;
      const sc = Math.min(i, 3) * 3 + k;
      if (best < 0 || sc < best) best = sc;
    });
    if (best < 0) return -1;
    total += best;
  }
  return total;
}

export function findItems(items: FindItem[], q: string, limit = 50): FindHit[] {
  const ts = terms(q);
  if (!ts.length) return [];
  const out: FindHit[] = [];
  for (const item of items) { const score = scoreItem(item, ts); if (score >= 0) out.push({ item, score }); }
  out.sort((a, b) => a.score - b.score || a.item.order - b.item.order || a.item.main.length - b.item.main.length || a.item.main.localeCompare(b.item.main, "ja"));
  return out.slice(0, limit);
}

// 一覧に出す文字で、当たったところを <mark> で囲む（HTML）。探すときと同じそろえ方で当て、元の文字に印を付ける
const escH = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
export function markHtml(text: string, q: string): string {
  const chars = [...String(text ?? "")];
  const ts = terms(q);
  if (!ts.length) return escH(chars.join(""));
  let ns = "";
  const map: number[] = []; // そろえた文字の位置 → 元の文字の位置
  chars.forEach((c, i) => { const n = norm(c); for (let k = 0; k < n.length; k++) map.push(i); ns += n; });
  const on = new Array(chars.length).fill(false);
  for (const t of ts) {
    let i = ns.indexOf(t);
    while (i >= 0) { for (let k = map[i]; k <= map[i + t.length - 1]; k++) on[k] = true; i = ns.indexOf(t, i + t.length); } // 間の _ や空白も含めて囲む
  }
  let out = "", open = false;
  chars.forEach((c, i) => {
    if (on[i] && !open) { out += "<mark>"; open = true; }
    if (!on[i] && open) { out += "</mark>"; open = false; }
    out += escH(c);
  });
  return out + (open ? "</mark>" : "");
}

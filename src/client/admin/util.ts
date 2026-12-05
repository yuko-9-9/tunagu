// 管理画面の小さな道具
import type { AdminBoard, AdminList } from "../../shared/types";

const pad = (n: number) => String(n).padStart(2, "0");
// 日時：2026/11/29 14:03
export const day = (iso: string): string => { const d = new Date(iso); return isNaN(+d) ? "" : `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// 「3日前」など
export const ago = (iso: string): string => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000; if (!isFinite(s)) return "";
  if (s < 60) return "たった今"; if (s < 3600) return Math.floor(s / 60) + "分前"; if (s < 86400) return Math.floor(s / 3600) + "時間前";
  if (s < 86400 * 31) return Math.floor(s / 86400) + "日前"; if (s < 86400 * 365) return Math.floor(s / 86400 / 30) + "か月前"; return Math.floor(s / 86400 / 365) + "年前";
};
// 人の顔の色（アイコンがないとき。share.js と同じ決め方）
const PALETTE = ["#c2410c", "#1d4ed8", "#047857", "#7c3aed", "#b45309", "#be123c", "#0e7490", "#4d7c0f", "#a21caf", "#334155"];
export const colorFor = (id: string): string => { let h = 0; for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };

export interface P { id: string; name: string; email: string; icon: string; joined: boolean }
export const personOf = (data: AdminList, id: string, email = ""): P => { const p = data.people[id]; return p ? { id, ...p, joined: true } : { id, name: "", email: email || "", icon: "", joined: false }; };
export const ownerOf = (data: AdminList, b: AdminBoard): P | null => (b.owner ? personOf(data, b.owner) : null);
export const nameOfP = (p: P | null): string => (p ? p.name || p.email || "名前なし" : "");
// 公開範囲の言葉（この画面では「自分だけ」を「作った人だけ」と言う）
export const scopeOf = (b: Pick<AdminBoard, "scope" | "share" | "owner">) =>
  b.scope === "some" ? { scope: "some", text: `選んだ人だけ（${b.share.length + (b.owner ? 1 : 0)}人）`, ic: "userplus" } : b.scope === "me" ? { scope: "me", text: "作った人だけ", ic: "lock" } : { scope: "all", text: "みんな", ic: "users" };

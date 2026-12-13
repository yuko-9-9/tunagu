// サーバー（Worker と Durable Object）で共通に使う決まりと小さな道具

// 図の中身の入れ物（ER図：表・線、共通：枠・題名と schema・コメント・絵文字、フローチャート系：図形・矢印・付箋の票、
//   カンバン：列・カード、共通：members（図を開いた人。カンバンの担当者の候補）、notes：ER図の付箋）
//   カーソル（pres）は c（図の上の位置）と k（カンバンで開いているカード）だけ配る
export const COLLS = ["tables", "edges", "frames", "meta", "comments", "reactions", "nodes", "links", "votes", "members", "cols", "cards", "notes"] as const;
export type Coll = (typeof COLLS)[number];
export const isColl = (v: unknown): v is Coll => typeof v === "string" && (COLLS as readonly string[]).includes(v);

// 図の種類（ER図・フローチャート・付箋ボード・画面遷移図・カンバン・自由ボード）
export const TYPES: readonly BoardType[] = ["er", "flow", "board", "screen", "kanban", "free"];
export const isType = (v: unknown): v is BoardType => typeof v === "string" && (TYPES as readonly string[]).includes(v);
// 同じ画面（/flow）で、あとから種類を変えられるもの
export const FLOW_FAMILY: readonly BoardType[] = ["free", "flow", "board", "screen"];
// 履歴の版に入れないもの（人ごとの書き込み）
export const SOCIAL: readonly Coll[] = ["comments", "reactions", "votes", "members"];
export const CONTENT: readonly Coll[] = COLLS.filter((c) => !SOCIAL.includes(c));
export const HIST_KEEP = 40; // 履歴は新しいものから40件まで（多すぎたら自動のものから消す）
// 図の種類 → 画面のファイル
export const PAGE_OF = (t: string | null): string => (t === "er" ? "/editor" : t === "kanban" ? "/kanban" : "/flow");
export const PRES_CAP = 200000; // カーソルの受け取りの1日の上限（図1枚ごと。受け取り20通で1リクエストなので、1万リクエスト分）

// 並びを決めた JSON（src/kit/history.ts と同じ作り）と、そのハッシュ
export const canon = (v: unknown): string =>
  Array.isArray(v)
    ? "[" + v.map(canon).join(",") + "]"
    : v && typeof v === "object"
      ? "{" + Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canon((v as Record<string, unknown>)[k])).join(",") + "}"
      : JSON.stringify(v);
export async function hashOf(data: unknown): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canon(data)));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// メールアドレス → 利用者の id（メールそのものは出さない）
export async function userIdOf(email: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.toLowerCase()));
  return "u_" + [...new Uint8Array(h)].slice(0, 10).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const text = (body: string, status = 200): Response => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

// ---- 公開範囲 ----
//   boards.private の値：0＝みんな、1＝自分だけ、2＝選んだ人だけ（選んだ人は shares 表）
export const SCOPES: Record<Scope, number> = { all: 0, me: 1, some: 2 };
export type { Scope, BoardType } from "../shared/types";
import type { Scope, BoardType } from "../shared/types";
export const isScope = (v: unknown): v is Scope => typeof v === "string" && Object.prototype.hasOwnProperty.call(SCOPES, v);
export const SCOPE_OF = (v: number): Scope => (v === 1 ? "me" : v === 2 ? "some" : "all");
export const PERSON_RE = /^u_[0-9a-f]{20}$/;
export const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
export const SHARE_MAX = 100;
// 「選んだ人だけ」で見られる人：[人の id, メール（まだログインしたことのない人をメールで足したときだけ）]
export type ShareEntry = [string, string];

// 画像（図に貼るもの）。SVG は中で動く物を入れられるので受け付けない
export const IMG_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const IMG_MAX = 5 * 1024 * 1024; // 1枚 5MB まで（画面で縮めてから送る。保存先の1行の上限は 8MB）
export const IMG_ID_RE = /^i[0-9a-f]{16}$/;
export function b64(buf: ArrayBuffer): string {
  const u = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000)));
  return btoa(s);
}
export function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

// 今のリクエストの人
export interface Me {
  id: string; // u_ ＋ メールのハッシュ
  email: string;
  idpName: string; // ログイン（Access）が教えてくれた名前
  admin: boolean; // 管理者（シークレット ADMIN_EMAILS に入っている。お試し環境では、管理者として発行したアカウントか DEMO_ADMIN_ID）
  login?: string; // お試し環境（ID とパスワードで入る）の ID。このときは email にも ID を入れる
}

// まだ Svelte／TypeScript に置き換えていない共通の部品（public/lib/*.js）を、型つきで使うための入口。
//   どれも <script src="/lib/…"> で先に読み込まれて、window に入っている（ER図・フローチャート・カンバンの画面と、設計ボードツールでも使っているので、まだそのまま）
import type { BoardRow, MeInfo, Scope, ScopeValue, SharePerson } from "../../shared/types";

export interface Kind { name: string; ic: string; fg: string; bg: string; sub: string }
export interface UIKitApi {
  icon(name: string, cls?: string): string; // アイコンの SVG（文字列）
  KINDS: Record<string, Kind>; // 図の種類ごとの名前・アイコン・色
  decorate(root: ParentNode): void; // data-ic の付いた要素にアイコンを入れる
}
export interface ShareCtl { scope(): Scope; value(): ScopeValue; problem(): string; showProblem(t: string): void }
export interface ShareKitApi {
  html(cur: Scope, who?: string): string;
  mount(root: HTMLElement, o: { scope: Scope; people: SharePerson[]; meId: string | null; who?: string; api: (path: string, opts?: RequestInit) => Promise<unknown>; onChange?: () => void }): ShareCtl;
  label(b: Partial<BoardRow> | ScopeValue): { scope: Scope; text: string; short: string; ic: string };
  badge(b: Partial<BoardRow>): string;
  style(): void;
  done(v: ScopeValue, who?: string): string;
  ctx(info: { owner?: SharePerson | null }, myId: string | null): { meId: string | null; who: string };
}
export interface ProfileApi { open(): void; ensure(): Promise<MeInfo | null>; me(): MeInfo | null; withAs(u: string): string }
type Content = Record<string, unknown> & { meta?: Record<string, unknown> & { page?: { title?: string; sub?: string } } };
export interface FlowKitApi {
  TEMPLATES: Record<string, { name: string; desc: string }>;
  parseMermaid(text: string): { nodes: unknown[] } & Record<string, unknown>;
  asScreens(g: unknown): void;
  layout(g: unknown, o: object): { nodes: Record<string, unknown>; links: Record<string, unknown>; frames: Record<string, unknown> };
  codeScreens(nodes: Record<string, unknown>): void;
  template(k: string, x: number, y: number): Record<string, unknown>;
}
export interface Release { date: string; items: [string, string, string][] }

declare global {
  interface Window {
    UIKit: UIKitApi;
    ShareKit: ShareKitApi;
    erProfile: ProfileApi;
    FlowKit: FlowKitApi;
    KanbanKit: { defaults(): { cols: Record<string, unknown>; meta: { labels: unknown } } };
    PrismaER: { parse(text: string): { tables: Record<string, unknown> } & Record<string, unknown>; buildBoard(sch: unknown): Content };
    ErSamples?: { build(type: string, o: { me?: string }): Content | null; desc: Record<string, string> };
    TG_RELEASES?: Release[];
    __tgOpenCreate?: () => void; // 上の帯（nav.js）の「＋ 新しい図」から
  }
}
export type { Content };

export const UI = () => window.UIKit;
export const SK = () => window.ShareKit;
export const profile = () => window.erProfile;

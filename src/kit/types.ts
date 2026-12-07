// 共通の部品（src/kit/*.ts）が window に入れるものの型。部品どうし・Svelte の画面（src/client/lib/legacy.ts）・型の確かめで使う
//   部品はどれも「ふつうの script」（import・export なし）なので、ここで Window に足して、ほかのファイルから型つきで使えるようにする
//   このファイルは型だけ（画面には出さない。vite/kit.ts が外す）
import type { BoardRow, MeInfo, Scope, ScopeValue, SharePerson } from "../shared/types";

type Html = string; // HTML の文字列
type Data = Record<string, any>; // 図の中身（入れ物ごとの { id: 物 }）。形は図の種類ごとに違う
export type Content = Record<string, unknown> & { meta?: Record<string, unknown> & { page?: { title?: string; sub?: string } } };

// ---- ui-kit.ts：アイコン・付箋の色・文字の色と大きさ・図の種類 ----
export interface Kind { name: string; ic: string; fg: string; bg: string; sub: string; [k: string]: any }
export interface StickyColor { fill: string; ink: string; name: string; [k: string]: any }
export interface UIKitApi {
  ICONS: Record<string, string>;
  icon(name: string, cls?: string): Html; // アイコンの SVG（文字列）
  decorate(root: ParentNode): void; // data-ic の付いた要素にアイコンを入れる
  STICKY: Record<string, StickyColor>;
  STICKY_GROUPS: [string, string[]][];
  sticky(c?: string): StickyColor;
  swatchesHtml(cur?: string): Html;
  stickyBarHtml(o: Record<string, any>): Html;
  INKS: [string, string, string | null][];
  inkOf(color?: string, ink?: string): string;
  CSS: string;
  styleInto(root?: Document | ShadowRoot | HTMLElement): void; // 見た目（CSS）を入れる。ないときは document
  KINDS: Record<string, Kind>; // 図の種類ごとの名前・アイコン・色
  kind(k: string): Kind;
  FS: [number, string][];
  FS_MIN: number;
  FS_MAX: number;
  ALIGNS: [string, string, string][];
  VALIGNS: [string, string, string][];
  STICKY_SIZES: [string, string, number, number][];
  sizeKey(w: number, h: number): string | null; // どの大きさでもなければ null
  FONT: string;
  FONT_HREF: string;
  panelToggle(o: { panel: HTMLElement; btn: HTMLElement; key: string; onChange?: (open: boolean) => void }): any;
  [k: string]: any;
}

// ---- share.ts：公開範囲を選ぶ部品 ----
export interface ShareCtl { scope(): Scope; value(): ScopeValue; problem(): string; showProblem(t: string): void }
export interface ShareKitApi {
  OPTS: [string, string, string, string][]; // [公開範囲, アイコン, 名前, 説明]
  html(cur: Scope, who?: string): Html;
  mount(root: HTMLElement, o: { scope: Scope; people: SharePerson[]; meId: string | null; who?: string; api: (path: string, opts?: RequestInit) => Promise<unknown>; onChange?: () => void }): ShareCtl;
  label(b: Partial<BoardRow> | ScopeValue): { scope: Scope; text: string; short: string; ic: string };
  badge(b: Partial<BoardRow>): Html;
  style(): void;
  done(v: ScopeValue, who?: string): string;
  ctx(info: { owner?: SharePerson | null }, myId: string | null): { meId: string | null; who: string };
}

// ---- profile.ts：名前とアイコン ----
export interface ProfileApi { open(): Promise<void>; ensure(): Promise<MeInfo | null>; me(): MeInfo | null; withAs(u: string): string }

// ---- flow-kit.ts：フローチャート系の図形・Mermaid・並べ方 ----
export interface FlowKitApi {
  THEMES: Record<string, any>;
  SHAPES: Record<string, any>;
  SHAPE_KEYS: string[];
  STICKY: Record<string, any>;
  TEMPLATES: Record<string, { name: string; desc: string; [k: string]: any }>;
  template(key: string, x0?: number, y0?: number, idFor?: (kind: string) => string): Data;
  asScreens(g: any): void;
  codeScreens(nodes: Record<string, any>, from?: number, pre?: string): void;
  textWidth(s: string, size?: number, weight?: number): number;
  wrap(text: string, maxW: number, size?: number, weight?: number): string[];
  innerBox(shape: string, w: number, h: number, hasIcon?: boolean): any;
  fitSize(shape: string, text: string, w0: number, h0: number, opt?: Record<string, any>): any;
  LINE_H: number;
  parseMermaid(text: string): { nodes: any[] } & Record<string, any>;
  arrange(graph: any, opt?: Record<string, any>): any;
  layout(g: any, opt?: Record<string, any>): { nodes: Record<string, any>; links: Record<string, any>; frames: Record<string, any> };
  toMermaid(board: any, opt?: Record<string, any>): string;
  [k: string]: any;
}

// ---- kanban-kit.ts ----
export interface KanbanKitApi {
  COLORS: Record<string, any>;
  LABEL_COLORS: Record<string, any>;
  defaults(idFor?: (kind: string) => string): { cols: Record<string, any>; meta: { labels: any } };
  toCSV(cols: any, cards: any, labels: any, nameOf: (id: string) => string): string;
}

// ---- prisma-er.ts：schema.prisma を読んで ER図にする ----
export interface PrismaERApi {
  parse(text: string): { tables: Record<string, any> } & Record<string, any>;
  buildBoard(sch: any, opts?: Record<string, any>): Content;
  tableData(sch: any, n: any): any;
}

// ---- samples.ts：サンプル入りの図 ----
export interface ErSamplesApi { kinds: string[]; desc: Record<string, string>; build(type: string, o?: { me?: string; [k: string]: any }): Content | null }

// ---- releases.ts：アップデート情報 ----
export interface Release { date: string; items: [string, string, string][] }

// ---- help.ts：使い方（絵つき）の窓 ----
export interface HelpKitApi {
  setup(o?: Record<string, any>): void;
  addCards(kind: string, cards: any[], lead?: string): void;
  open(which?: string): void;
  close(): void;
  button(label?: string): HTMLElement;
  NAMES: Record<string, string>;
  isOpen(): boolean;
}

// ---- icons.ts：アイコンを探す窓 ----
export interface IconKitApi {
  open(opt?: Record<string, any>): any;
  build(svg: string, vb: string, idPrefix?: string): SVGSVGElement | null; // 確かめた形だけの <svg>（読めなければ null）
  sanitize(body: string): string;
  available(): boolean;
  local(): string | null; // ページの中のアイコン集の名前（なければ null）
  GROUPS: any[];
  OK_LIC: Set<string>;
}

// ---- links.ts：図どうしのリンク ----
export interface ErLinksApi {
  KIND: Record<string, any>;
  kindIcon(k: string): string;
  here(): any;
  boards(): Promise<any[]>;
  items(id: string, type: string): Promise<any[]>;
  itemsFrom(type: string, data: any): any[];
  go(b: any, t?: any): void;
  takeGo(): any;
  pick(): Promise<any>;
  listHtml(refs: any[], canWrite?: boolean): Html;
  wire(box: HTMLElement, refs: any[], onChange: (refs: any[]) => void, rerender?: () => void): void;
  styleInto(root: Document | ShadowRoot): void;
  clean(refs: any): any[];
  refreshNames(after?: () => void): void;
}

// ---- history.ts：変更の履歴 ----
export interface ErHistoryApi {
  open(opt: Record<string, any>): void;
  auto(opt: Record<string, any>): Promise<void>;
  dbStore(db: any): any;
  diff(now: any, snap: any): any;
  changesTo(now: any, snap: any, colls?: string[]): any;
  hashOf(data: any): Promise<string>;
  canon(v: any): string;
}

// ---- claude-shim.ts：画面と保存先をつなぐ（claude.ai のアーティファクトと同じ形） ----
export interface ClaudeApi { use(name: string): Promise<any> }

declare global {
  // ER図の画面（src/screens/er/engine）が window. を付けずに使う共通の部品（ふつうの script が window に入れるので、そのまま届く）
  var PrismaER: PrismaERApi;
  var ErLinks: ErLinksApi | undefined;
  // 型を書いていない値の入れ物（図の中身・設定など）。部品の中で、まだ細かく型を書いていないところに使う
  type Dict = Record<string, any>;
  interface Window {
    UIKit: UIKitApi;
    ShareKit: ShareKitApi;
    erProfile: ProfileApi;
    FlowKit: FlowKitApi;
    KanbanKit: KanbanKitApi;
    PrismaER: PrismaERApi;
    ErSamples?: ErSamplesApi;
    TG_RELEASES?: Release[];
    HelpKit?: HelpKitApi;
    IconKit?: IconKitApi;
    ErLinks?: ErLinksApi;
    ErHistory?: ErHistoryApi;
    claude?: ClaudeApi;
    __tgOpenCreate?: () => void; // 上の帯（nav.ts）の「＋ 新しい図」から一覧の「新しい図を作る」を開く
    // 図の画面と上の帯（nav.ts）・図どうしのリンク（links.ts）の受け渡し。設計ボードツールでは tools/artifact_flows.js が入れる
    __view?: string;
    __boards?: () => Promise<any[]>;
    __boardItems?: (id: string, type: string) => Promise<any[]>;
    __boardHere?: () => any;
    __focusHere?: (t: any) => void;
    __goto?: (b: any, t?: any) => void;
    // アイコン集（設計ボードツールではページと一緒に出す。icons.ts が読む）
    __iconPack?: any;
    __iconPackUrl?: string;
    __iconPackNames?: string;
    // カンバンの画面（src/screens/kanban）。設計ボードツールでは tools/artifact_host.js の __mkHost が Shadow DOM の根・保存先・書き出しを入れる
    __kanbanRoot?: ShadowRoot;
    __kanbanUse?: (name: string) => Promise<any>;
    __kanbanSave?: (filename: string, blob: Blob) => Promise<void>;
    __kanbanApp?: { busy(): boolean; reset(): void; focus(id: string): void };
    __flowRoot?: ShadowRoot; // フローチャート系の画面（src/screens/flow）。設計ボードツールでは __mkHost が入れる
    __flowUse?: (name: string) => Promise<any>;
    __flowKind?: string; // 図の種類（free・flow・board・screen）。アプリは src/worker が入れる
    __viewKey?: string; // 設計ボードツールで今出ている図（今見ている人を図ごとに分ける）
    __onFlowTitle?: (title: string) => void; // 図の題名を変えたとき（設計ボードツールのタブの名前）
    __onKindChange?: (kind: string) => Promise<void> | void; // 図の種類を変えたとき（設計ボードツール：図の一覧に入れる）
    __flowSave?: (filename: string, blob: Blob) => Promise<void>; // 書き出し（設計ボードツールの downloads）
    __flowApp?: { busy(): boolean; reset(): void; refit(): void; focus(id: string): void }; // 設計ボードツールから使う入口（src/screens/flow/engine/start.ts）
    __erUse?: (name: string) => Promise<any>; // ER図の保存先などの入り口（設計ボードツール：tools/artifact_erdb.js。ER図をいくつも持つため）
    __erDb?: { setBoard(b: string | null): void; base(): string };
    __erApp?: { focus(id: string): void; busy(): boolean; reset(): void; [k: string]: any }; // 設計ボードツールから使う入口（src/screens/er/engine/start.ts）
    __onErTitle?: (title: string) => void; // ER図の題名を変えたとき（設計ボードツールのタブの名前）
    __erPage?: { title?: string; sub?: string; sch?: any; frameColors?: any[] }; // 設計ボードツールのページごとの ER図の題名・説明・比べる元・枠の色（vite/artifact.ts が入れる）
  }
}

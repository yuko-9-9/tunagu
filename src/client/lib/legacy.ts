// まだ Svelte に置き換えていない共通の部品（src/kit/*.ts）を、Svelte の画面から型つきで使うための入口。
//   部品は <script src="/lib/…"> で先に読み込まれて、window に入っている（ER図・フローチャート・カンバンの画面と、設計ボードツールでも使っているので、この形のまま）
//   型は src/kit/types.ts（Window に足してある）
export type { Content, Kind, ProfileApi, Release, ShareCtl, ShareKitApi, UIKitApi } from "../../kit/types";

export const UI = () => window.UIKit;
export const SK = () => window.ShareKit;
export const profile = () => window.erProfile;

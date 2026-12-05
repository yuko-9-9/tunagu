// サーバー（src/worker）と画面（src/client）で共通に使う形。API が返す JSON の形をここで決める
export type Scope = "all" | "some" | "me"; // 公開範囲：みんな／選んだ人だけ／自分だけ
export type BoardType = "er" | "flow" | "board" | "screen" | "kanban" | "free"; // 図の種類

// 人（名前・アイコンはこのアプリで登録。メールはログインのもの）
export interface Person { id: string; email: string; name: string; icon: string; needsSetup?: boolean }
// /api/me（管理者には admin: true）
export interface MeInfo extends Person { admin?: true }

// /api/boards の1行
export interface BoardRow {
  id: string; name: string; type: string; createdAt: string; updatedAt: string;
  private: boolean; // 前からの形（みんな以外なら true）
  scope: Scope; // 公開範囲
  shareN: number; // 「選んだ人だけ」で選ばれている人の数（作った人は入れない）
  mine: boolean; // 公開範囲を変えられるか
  claim: boolean; // 作った人が記録されていない図（変えると自分が作った人になる）
  other?: true; // 管理者の一覧だけ：ほかの人が作った図
  adm?: true; // 管理者が、ふだん見られない図を開いているとき（?with=）
}

// /api/boards/<id>/share
export interface SharePerson { id: string; name: string; icon: string; email: string; joined: boolean }
export interface ShareInfo { scope: Scope; owner: SharePerson | null; people: SharePerson[]; mine: boolean }

// /api/admin/boards（管理画面）
export interface AdminBoard { id: string; name: string; type: string; createdAt: string; updatedAt: string; scope: Scope; owner: string | null; share: { id: string; email: string }[]; see: boolean }
export interface AdminList { me: string; boards: AdminBoard[]; people: Record<string, { name: string; email: string; icon: string }> }

// 公開範囲を変える・図を作るときに送るもの
export interface ScopeValue { scope: Scope; share?: string[]; emails?: string[] }

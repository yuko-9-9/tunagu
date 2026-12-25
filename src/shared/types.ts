// サーバー（src/worker）と画面（src/client）で共通に使う形。API が返す JSON の形をここで決める
export type Scope = "all" | "some" | "me"; // 公開範囲：みんな／選んだ人だけ／自分だけ
export type BoardType = "er" | "flow" | "board" | "screen" | "kanban" | "free"; // 図の種類

// 人（名前・アイコンはこのアプリで登録。メールはログインのもの）
export interface Person { id: string; email: string; name: string; icon: string; needsSetup?: boolean }
// /api/me（管理者には admin: true。お試し環境（ID とパスワードで入る）では login に ID が入る）
export interface MeInfo extends Person { admin?: true; login?: string; demo?: DemoInfo }
// デモ版（ログインなし）だけ：図が消えるまでの日数・今の人（people の key）・切りかえられる見本の人
export interface DemoInfo { days: number; as: string; people: { key: string; name: string }[] }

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
  fav?: boolean; // 自分のお気に入り（人ごと。お気に入りの間は、自分では消せない）
  pin?: string; // 自分の一覧の先頭に固定した時刻（人ごと。固定していなければ無い）
}
// /api/boards/<id>/mark（お気に入り・先頭に固定。人ごと）
export interface MarkIn { fav?: boolean; pin?: boolean }

// /api/boards/<id>/share
export interface SharePerson { id: string; name: string; icon: string; email: string; joined: boolean }
export interface ShareInfo { scope: Scope; owner: SharePerson | null; people: SharePerson[]; mine: boolean }

// /api/admin/boards（管理画面）
export interface AdminBoard { id: string; name: string; type: string; createdAt: string; updatedAt: string; scope: Scope; owner: string | null; share: { id: string; email: string }[]; see: boolean }
export interface AdminList { me: string; boards: AdminBoard[]; people: Record<string, { name: string; email: string; icon: string }>; mode?: AdminMode }
// この環境の入り方：password＝お試し環境（管理画面で発行した ID とパスワード）、audit＝操作を記録している
export interface AdminMode { password: boolean; audit: boolean; open?: boolean }
// /api/admin/demo（デモ版の利用状況。open のときだけ）：日ごとの量（n：リクエスト、boxes：始めた人、w：書きかえ、blocks：止めた数）と、止めている IP
export interface DemoStatus {
  days: { day: string; n: number; boxes: number; w: number; m: number; b: number; blocks: number }[];
  blocked: { k: string; label: string; until: number }[];
  limits: { n: number; boxes: number; w: number };
}

// /api/admin/accounts（お試し環境のアカウント。パスワードは発行したときに1回だけ返す）
export interface Account { login: string; name: string; admin: boolean; createdAt: string; expires: string; disabled: boolean; lastLogin: string; person: string }
export interface AccountIssued { account: Account; password: string }

// /api/admin/audit（操作の記録）
export interface AuditRow { at: string; person: string; who: string; login: string; act: string; board: string; bname: string; detail: string; ip: string }

// 公開範囲を変える・図を作るときに送るもの
export interface ScopeValue { scope: Scope; share?: string[]; emails?: string[] }

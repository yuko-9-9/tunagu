# Tunagu（Cloudflare 版）

みんなで同時に直せる ER 図・フローチャート・付箋ボード・画面遷移図・カンバンのアプリ。プロジェクトを問わず使える。図はいくつでも作れて、一覧の「新しい図を作る」で種類を選ぶ。

**使っている技術**：TypeScript ／ Svelte 5（画面）／ Vite 8（組み立て）／ Hono（サーバーの道の振り分け）／ Cloudflare Workers ＋ Durable Objects（SQLite）／ Cloudflare Access（ログイン）。素の JavaScript から段階的に置き換えている途中（下の「構成」の「置き換えの進み具合」）。

## ER図

作り方は3つ。

| 作り方 | どうなるか |
|---|---|
| 空から作る | 表・線を自分で足していく。schema は要らない |
| schema.prisma から | 表・列・線（@relation）を読み取って、自動で並べる。schema との違い（schema にない表・列・線、図にない表）も見られる |
| 書き出した JSON から | ほかの図の「書き出す」で保存したファイルから、同じ中身の図を作る |

空から作った図にも、あとから schema.prisma を読み込める（右の欄の「schema を読み込む」タブ）。読み込んでも図の中身は変わらず、違いの印が付くだけ。図にない表は「図に足す」で1つずつ足せる。

いくつも選ぶ：⇧ か ⌘ を押しながらクリックで足す・外す、押しながらあいている所をドラッグで囲む（表・付箋はまん中が入った物、枠はすっぽり入った物）、⌘A で全部。選んだどれかをドラッグでまとめて動かす（枠は中の表も一緒）、Delete でまとめて消す（元に戻すは1回で）。

付箋：上の「＋ 付箋」で図の上にメモを貼れる（ダブルクリックで文字、ドラッグで動かす、右下の □ で大きさ、色は7色、左下に書いた人の顔）。枠を動かすと中の付箋も一緒に動く。背景はフローチャートと同じドット。

## フローチャート

| 作り方 | どうなるか |
|---|---|
| 空から作る | 左のパレットから図形を置いて、矢印でつなぐ |
| Mermaid から | `flowchart TD`／`LR` の文章から、図形と矢印を自動で並べる。`subgraph` はレーンになる（TD なら縦、LR なら横） |
| 書き出した JSON から | ほかのフローチャートの「書き出す」で保存したファイル |

| 機能 | 中身 |
|---|---|
| 付箋 | パレットの「付箋・メモ」（黄・ピンク・青。色は右の欄で変えられる）。左下に書いた人の顔 |
| 図形（13種類） | 開始・終了、処理、分岐、入力・出力、書類・帳票、データベース、定義済み処理、画面、待ち・時間、準備、結合子、付箋、テキスト。色は9色、アイコンは32種類（このアプリ用に描いた線の絵） |
| 矢印 | 図形にマウスを乗せると出る青い丸から、相手へドラッグ。何もない所で離すと、つながった新しい図形ができる。図形をよけて直角に曲がる。文言・実線／点線／太線・向き・色・つなぐ辺を変えられる。矢印を選ぶと線の上に小さな四角が出て、ドラッグで線を動かせる（形は `l.c`。口につながる区間を動かすと口の近くに折れ曲がりが2つ増える。右の欄の「自動に戻す」で消す）。文言はドラッグで線にそって動く（位置は `l.lt`：線の長さの割合）。自動で引く線は、先に引いた線と同じ所を通ると遠回りに数えて重なりにくくする（`route.ts` の R_OVER） |
| 次の図形 | 図形を選ぶと、矢印のついていない辺に ＋ が出る。押すとつながった図形ができる（Tab で下、⇧Tab で右）。分岐からは「はい」「いいえ」が付く |
| レーン・グループ | パレットの「区切り」から。横のレーン・縦のレーン・点線のグループ。名前の帯をドラッグすると中の図形ごと動く |
| 整える | 上の「整える」で、矢印のつながりから自動で並べる（上から下／左から右／レーンに沿って） |
| Mermaid | 右の欄の「Mermaid」タブで、貼り付けて図に足す・置きかえる。今の図を Mermaid にして書き出す（アイコン・色・位置は入らない） |
| 書き出す | 右の欄の「書き出す」タブで、画像（PNG・SVG）と JSON |
| コメント・カーソル | ER図と同じ（図形・矢印・レーンに吹き出しを付けられる） |

## 付箋ボード

フローチャートと同じ画面で、置く物と右の欄が付箋向けになる。作り方は「空から」「テンプレートから」「書き出した JSON から」。

| 機能 | 中身 |
|---|---|
| 付箋 | 左の6色から置く。何もない所をダブルクリックでも。書いている途中に Tab で右、⇧Tab で下に同じ色の付箋 |
| 書いた人 | 付箋の左下に顔（マウスを乗せると名前） |
| 投票 | 付箋の下の ● を押す（V キーでも）。もう一度押すと取り消し。右の欄の「投票」タブで票の多い順と、ひとりの持ち票（制限なし・3・5・10） |
| テンプレ | KPT・ふりかえり・4L・Start / Stop / Continue・アイデア出し・優先度（4つの箱） |
| 整える | レーン・箱の中の付箋をすき間なく並べる（今の順／票の多い順）。付箋を格子に並べる |

## 画面遷移図

フローチャートと同じ画面で、画面の図形が中心になる。作り方は「空から」「Mermaid から（四角は画面になる）」「書き出した JSON から」。

| 機能 | 中身 |
|---|---|
| 画面 | パソコンとスマホの2種類。置くと画面ID（S-01 から順に）が上の帯に付く。右の欄で画面ID・名前・端末を直せる |
| 遷移 | 画面の青い丸から次の画面へドラッグ。何もない所で離すと新しい画面 |
| 一覧 | 右の欄の「一覧」タブで、画面ID の順に並べて見る。出ていく・入ってくる遷移の数。画面ID を上から・左から振り直せる |
| リンク | どの図形にも Figma などの URL を付けられる（右の欄の「リンク」）。角の印を押すと新しいタブで開く。フローチャート・付箋ボードでも同じ |

## カンバン

| 機能 | 中身 |
|---|---|
| 列 | 最初はやること・進行中・確認待ち・完了。「＋ 列」で足す。名前（ダブルクリック）・色・カードの上限（WIP）・完了の列・左右へ・消すは ⋯ から。見出しをドラッグで並べ替え |
| カード | 「＋ カードを足す」（N キーで1列目）。Enter で続けて足せる。ドラッグで列の中・列から列へ |
| カードの中身 | 押すと右に欄。題名・列・担当（このカンバンを開いたことのある人）・期限（近いと橙、過ぎると赤）・ラベル（名前と色は編集できる）・説明・リンク・コメント |
| しぼる | 上の「探す」（/ キー）・担当・ラベル |
| 今見ている人 | 右上に顔。ほかの人が開いているカードには目の印と顔 |
| 出力 | CSV（表計算ソフト向け）と JSON |

## 図どうしのリンク

ER図の表・フローチャート系の図形・カンバンのカードに、ほかの図（とその中の表・図形・カード）へのリンクを付けられる。

| 機能 | 中身 |
|---|---|
| 付ける | 右の欄の「ほかの図へ」（ER図は表の「ほかの図」タブ）の「＋ ほかの図へのリンクを足す」→ 図を選ぶ → 中の物を選ぶ（図ぜんたいでもよい） |
| たどる | 一覧のリンクを押す。表・図形の左上の印からも（1つならそこへ、いくつもあれば右の欄に一覧）。開いた図では、その物が選ばれてまん中に出る |
| アドレス | `/b/<図のid>#go-<表・図形・カードの id>` で開くと、その物が選ばれる |

## 変更の履歴

どの図にも、上に「履歴」ボタン。図の中身を「版」として残し、あとから違いを見たり、戻したりできる（コメント・絵文字・票は版に入らない）。

| 機能 | 中身 |
|---|---|
| 残す | 「今の状態を残す」（名前を付けられる）。開いたときに、前の版から3時間たっていて中身が変わっていれば自動で残す。戻す前・一覧の「中身を入れ替える」の前にも自動で残す |
| 違いを見る | その版に戻すと、何が戻る・消える・変わるか（表・図形・カードの名前つき） |
| 戻す | 2回押しで戻す。画面の「元に戻す」（⌘Z）でも戻せる |
| 書き出す | その版の JSON（「書き出した JSON から」で図を作れる） |
| 件数 | 新しいものから40件（多すぎたら自動のものから消す） |

アプリでは版は図ごとの Durable Object の別の表に入る（`/api/b/<id>/history`）。

## みんなで使うための機能

| 機能 | 中身 |
|---|---|
| アカウント | ログインは入口の Cloudflare Access（許可したメールの人だけ入れる）。初めて入ったときに名前とアイコンを登録し、あとから右上の自分のアイコンで変えられる |
| コメント | 上の「💬 コメント」（C キー）→ 表・線・枠、または図の上をクリックすると吹き出し。表・枠に付けた吹き出しは、表・枠を動かすとついていく |
| やりとり | 吹き出しを押すと、返信・絵文字（8種類）・直す・消す・解決。ほかの人の書き込みもすぐに出る。他人のコメントは直せない（解決だけはだれでもできる） |
| 消す | 書き込みの「消す」は、その1件だけ（もう一度押して確かめる）。最初の書き込みを消しても返信は残り、「このコメントは消されました」と出る。最初に書いた人は、上の「やりとりを消す」で返信ごと全部消せる（これも、もう一度押して確かめる） |
| コメントの一覧 | 右の欄の「コメント」タブ。未解決・解決済み・すべて。押すとその場所へ移動して吹き出しが開く |
| 吹き出しの色 | やりとりの上の ● で、吹き出しに6色（赤・オレンジ・黄・緑・青・紫）の目印。だれでも変えられる（解決と同じ）。一覧は色で絞れて、検索でも色の名前で当たる（色の一覧は `src/screens/cmcolor.ts`） |
| やりとりの見え方 | 外をクリックすると閉じる（ドラッグで図を動かしたときと、書きかけの文字があるときは閉じない）。絵文字を選ぶ欄・消す確認・付いた絵文字の名前は、やりとりの手前に浮かせて出す。直しているあいだは返信の欄をしまう。Esc は、浮いた欄 → 直すのをやめる → 閉じる、の順 |
| 図の中を探す | 上の「図の中を探す」（⌘F・/）。ER図は表・列（物理名・論理名・型）・付箋・枠・線の文言、フロー系は図形・付箋・文字・レーン・矢印の文言。全角半角・カタカナひらがな・大文字小文字・_ や - の違いは見ない。当たった物は図の上で黄色。Enter で次へ・⇧Enter で前へ・Esc で消す（共通の部分は `src/screens/find.ts`） |
| 今見ている人・カーソル | 右上に今開いている人のアイコン。図の上にほかの人のカーソルと名前。アイコンを押すとその人のカーソルの所へ移動 |
| 公開範囲 | 図ごとに「みんな／選んだ人だけ／自分だけ」。変えられるのは作った人だけ（一覧のカードの ⋯、図の上のタブの ⋯）。「選んだ人だけ」は、一度ログインしたことのある人の一覧から選ぶか、メールで足す。見られない人には一覧に出ず、開けない（中身・同時に直す接続・書き出し・履歴・画像も同じ）。図を開いている人が見られなくなったら、その人の画面は一覧に戻る |
| 文字の位置 | 付箋・図形・テキストの文字を左・中央・右、上・中央・下に。付箋の上のバー、または右の欄の「文字」。いくつか選んでいるときは、まとめて変えられる |
| テキスト | 背景なし（透明）か好きな色の背景、文字の色、文字の大きさ（決まった大きさか数字で 8〜120px）。幅は文字に合わせる（角で幅を変えると、その幅のまま） |
| 重なり | 最前面・前へ・後ろへ・最背面（フロー系の図）。右の欄の「重なり」か ⌘] ⌘[ ⌥⌘] ⌥⌘[。図形の z が大きいほど前 |
| アップデート情報 | 一覧の右上の「NEW! 日付 アップデート」から、増えた機能の一覧（`src/kit/releases.ts`。新しいものを上に足す）。まだ見ていない新しい日付があると NEW! |
| お気に入り・先頭に固定 | 一覧のカードの右上の ☆ でお気に入り。お気に入りの図は、その人が外すまでその人には消せない（サーバーも 409 で断る。ほかの人が消すのは止めない）。一覧の「お気に入り」チップでしぼる（種類と一緒に使える）。⋯ の「一覧の先頭に固定する」で一覧（固定した順）とタブの先頭へ。どちらも人ごと（`marks` 表。`PUT /api/boards/<id>/mark`）。設計ボードツールでは `data/users/<自分>/marks` の1文書に入れる（自分しか読めない場所） |
| 公開範囲のアイコン | 一覧のカード・上のタブ・図の画面の題名の前に、みんな（灰）・選んだ人だけ（青）・自分だけ（橙の鍵）。図の画面のアイコンを押すと公開範囲を変えられる（作った人だけ） |
| 貼り付け | ほかのアプリでコピーした文字を図の上で ⌘V → その文字で背景なしのテキストを1つ（マウスの位置。ER図でも）。画像は ⌘V か、ファイルを図の上にドラッグ（フロー系の図だけ）。この画面でコピーした図形は、今までどおり図形として貼られる |
| 画像 | 長い辺 2000px までに縮めて、図1枚ごとの保存先（SQLite）に入れる（1枚 5MB まで）。角のドラッグは縦横の比率を保つ（⇧ で自由に）。バックアップ・複製・画像の書き出しにも入る |

カーソルは、送る回数を 0.1 秒に1回までに間引き、図1枚ごとに1日 20万通（Cloudflare の数え方で1万リクエスト分）を超えたらその日は止める（日本時間の朝9時に戻る）。上限は `wrangler.jsonc` に `"vars": { "PRES_CAP": "100000" }` のように書くと変えられる。

メンバーを足す・外すのは Cloudflare の管理画面（手順5で付けた Access の、入ってよい人の設定）で行う。

Cloudflare の無料プラン（Workers・Durable Objects・Zero Trust）だけで動く。

## 構成

### 全体

```
ブラウザ ──(HTTPS)──▶ Cloudflare Access（ログイン。入ってよい人だけ通す）
                         │
                         ▼
               Worker（src/worker。Hono で道を振り分ける）
               ├─ /, /lib/…, /editor など ……… 画面のファイル（dist/client）をそのまま返す
               ├─ /admin ………………………… 管理画面（管理者だけ。ほかの人には 404）
               ├─ /b/<図> ………………………… 図の種類に合った画面を返す（上の帯 nav.js を差し込む）
               ├─ /api/… ………………………… 一覧・人・公開範囲 → Durable Object「Boards」（1つだけ。SQLite）
               └─ /api/b/<図>/ws など ………… 図の中身・同時に直す接続・履歴・画像 → Durable Object「Board」（図1枚ごと。SQLite）
```

- 同時に直す：図の画面は `/api/b/<図>/ws` と WebSocket でつなぎっぱなしにする。変更・コメント・カーソルは Board がつないでいる全員に配る（Cloudflare の WebSocket Hibernation の形。`ctx.acceptWebSocket`）
- 画面と保存先のつなぎ：図の画面は claude.ai のアーティファクトと同じ形（`window.claude.use("db")` など）で保存先を使う。アプリでは `src/kit/claude-shim.ts` がそれを WebSocket と API に置きかえる。だから同じ画面が、アプリと設計ボードツール（アーティファクト）の両方で動く
- 型は `src/shared/types.ts` に置いて、サーバーと画面で同じものを使う（API が返す JSON の形）

### フォルダ

| 場所 | やること |
|---|---|
| `src/worker/index.ts` | サーバーの入口。Hono で道を振り分ける（ログインの確認 → 各 API）。道の一覧はファイルの頭に書いてある |
| `src/worker/boards.ts` | Durable Object「Boards」：図の一覧・人（名前とアイコン）・「選んだ人だけ」の人 |
| `src/worker/board.ts` | Durable Object「Board」：図1枚の中身・同時に直す接続（WebSocket）・変更の履歴・画像 |
| `src/worker/auth.ts`・`access.ts` | だれのリクエストか（Cloudflare Access のログイン証明を確かめる）・管理者か |
| `src/worker/demo.ts`・`guard.ts` | デモ版：来た人ごとの箱・見本の図・上限（`demo.ts`）と、使いすぎた IP を止めて1日の量を数える Durable Object「Guard」（`guard.ts`） |
| `src/worker/shared.ts` | サーバーで使う決まり（図の種類・公開範囲・画像の上限など） |
| `src/shared/types.ts` | サーバーと画面で共通の型 |
| `kanban.html`・`flow.html` | 図の画面の入口（`/b/<図>` で、種類がカンバンなら kanban.html、フローチャート・付箋ボード・画面遷移図・自由ボードなら flow.html をサーバーが返す）。中身は `src/screens/kanban`・`src/screens/flow` |
| `index.html`・`src/client/list/` | 図の一覧（Svelte）。作る・名前・複製・公開範囲・バックアップ・消す・アップデート情報 |
| `admin.html`・`src/client/admin/` | 管理画面（Svelte）。すべての図・作った人・公開範囲・見られる人 |
| `src/client/lib/` | Svelte の画面で共通の部品（アイコン・ダイアログの枠・知らせ・公開範囲を選ぶ部品・API）。`legacy.ts` は、`src/kit` の部品を Svelte から型つきで使う入口 |
| `src/kit/` | 画面で共通の部品（TypeScript）：`ui-kit.ts`（アイコン・色）、`nav.ts`（上の帯）、`share.ts`（公開範囲を選ぶ部品）、`profile.ts`（名前とアイコン）、`help.ts`（使い方）、`icons.ts`（アイコンの窓）、`history.ts`（変更の履歴）、`links.ts`（図どうしのリンク）、`flow-kit.ts`・`kanban-kit.ts`・`prisma-er.ts`・`samples.ts`・`releases.ts`、`claude-shim.ts`（図の画面と保存先・人・カーソル・履歴・画像（Cloudflare）をつなぐ）。どれも window に入れる形（ER図・フローチャート・カンバンの画面と設計ボードツールが使うため）。型は `types.ts` |
| `src/screens/` | 図の画面の元：`kanban/`（カンバン。Svelte。`KanbanApp.svelte`・`Card.svelte`・`Drawer.svelte`、動きと状態は `store.svelte.ts`、見た目は `kanban.css`、入口は `main.ts`）、`flow/`（フローチャート・付箋ボード・画面遷移図・自由ボード。枠は Svelte の `FlowShell.svelte`（上の道具のバー・図の種類と「整える」のメニュー・ヒント・お知らせ）、左のパレットは `Palette.svelte`、右の欄は `Panel.svelte`（何も選んでいないときの題名・数・タブは `PanelOverview.svelte`）。動き（図を描く・選ぶ・保存・コメントなど）は TypeScript の `engine/`（`core.ts` に状態、`render.ts` が描く、`panel.ts` が右の欄に何を出すか、`collab.ts` がコメントとカーソル など。どのファイルも頭に役目を書いてある）。Svelte が描く値は `ui.svelte.ts` の `FUI`、Svelte から engine を呼ぶ入口は `FA`。見た目は `flow.css`、入口は `main.ts`。付箋の上のバー・コメント欄、右の欄の操作は、まだ engine が作る HTML・つなぐ動き） |
| `editor.html`・`src/screens/er/` | ER図の画面（`/b/<図>` で種類が ER図のとき、サーバーが返す）。枠は Svelte の `ErShell.svelte`（前の HTML のまま）、見た目は `er.css`、動きは TypeScript の `engine/`（`core.ts` に状態、`render.ts` が描く、`panel.ts` が右の欄、`collab.ts` がコメントとカーソル など。どのファイルも頭に役目を書いてある）、入口は `main.ts` |
| `public/favicon.svg`・`favicon.ico`・`apple-touch-icon.png` | アプリのアイコン（ブラウザのタブ・ブックマーク・iPhone のホーム画面）。「ワイヤー」：紫のグラデーションに、2つの点をなめらかな線でつなぐ形（2026-12-13 に5案から選んだ）。元は favicon.svg で、ico（16・32・48px）と png（180px）はそれを書き出したもの。設計ボードツールには入れない |
| `public/lib/`・`public/claude-shim.js` | 組み立てるときに `vite/plugin.ts` が書き出すもの（`src/kit` の型を消した JavaScript）。GitHub に上げない。直すのは元のほう |
| `vite/` | 組み立てに足した処理：`plugin.ts`（上の書き出し。`npm run dev` の間は元を直すと書き出し直す。`npm run build` のときは、設計ボードツール用に ER図・フローチャート系・カンバンをそれぞれ1つの JavaScript（`dist/artifact/er.js`・`flow.js`・`kanban.js`）にまとめ、`artifact.ts` がそれを入れたページを作る。`flowModules()` は、フローチャート系の見た目（`virtual:flow-css`）を画面に渡す）、`artifact.ts`（設計ボードツールのページを組み立てる。前の `tools/make_artifact.py`）、`kit.ts`（型を消す。行と列がもとの .ts と同じになる）、`screens.ts`（フローチャート系の見た目に、コメントの見た目を ER図から入れる） |
| `tools/artifact_*.js` | 設計ボードツール（claude.ai のアーティファクト）のページの道具：ER図の保存先の切りかえ（`artifact_erdb.js`）、図の画面の入れ物（`artifact_host.js`）、上のタブと図の一覧（`artifact_flows.js`）、アップデート情報（`artifact_releases.js`。ATS 版だけ）。ページは `npm run build` が作る（`vite/artifact.ts`） |
| `vite.config.ts` | 組み立ての設定（Svelte と Cloudflare の Vite プラグイン） |
| `wrangler.jsonc` | Worker の設定（名前＝URL・Durable Object・Access の値・どの道を先にサーバーが受け取るか） |
| `tsconfig.json`・`tsconfig.worker.json`・`tsconfig.kit.json`・`tsconfig.engine.json`・`tsconfig.node.json` | 型の決まり（Svelte の画面／サーバー／共通の部品／図の画面の動き（フローチャート系・ER図の engine）／組み立て） |
| `worker-configuration.d.ts` | Cloudflare の型（`npm run types` で作り直す。wrangler.jsonc を変えたら作り直す） |
| `.dev.vars` | 手元で試すときだけ使う設定（Access なしで動かす・管理者）。公開には使われず、GitHub にも上げない |

URL：一覧は `/`、図は `/b/<図のid>`（どの種類も同じ形）、管理画面は `/admin`。

### コマンド

| コマンド | やること |
|---|---|
| `npm run dev` | 手元で動かす（http://localhost:8787）。画面を直すとすぐ反映。※ この形では、公開範囲を変えたときに見られなくなった人の接続が切れない（Cloudflare の Vite プラグインの手元のサーバーが、サーバーから閉じた WebSocket を画面に伝えないため。2026-12 に確認） |
| `npm run dev:full` | 組み立ててから `wrangler dev` で動かす（http://localhost:8787）。本番とまったく同じ通り道。画面を直したら、止めてもう一度 |
| `npm run check` | 型を確かめる（Svelte の画面は svelte-check、サーバー・共通の部品・図の画面の動き・組み立ては tsc） |
| `npm run build` | `dist/` に組み立てる（`dist/client` が画面のファイル、`dist/tunagu` が Worker、`dist/artifact` が設計ボードツール：`page/index.html` が汎用版、`ATS版` は下の「8.」）。`ARTIFACT_ICONPACK=<アイコン集> npm run build` で、ページの横に iconpack.json も置く |
| `npm run deploy` | 組み立てて、Cloudflare に公開する |
| `npm run deploy:demo` | デモ版（Worker「tunagu-demo」）に公開する（下の「9.」） |
| `npm run dev:demo` | デモ版の形で、手元で動かす（http://localhost:8787） |
| `npm run types` | Cloudflare の型（`worker-configuration.d.ts`）を作り直す |

### 置き換えの進み具合（素の JavaScript → TypeScript ＋ Svelte）

| 段階 | 中身 | 状態 |
|---|---|---|
| 1 | サーバーを TypeScript ＋ Hono に。組み立てを Vite に。一覧と管理画面を Svelte に | 済み（2026-12-05） |
| 2 | 共通の部品（`src/kit`）を TypeScript に。図の画面の組み立て（前の `make_flow.py`・`make_kanban.py`）を Vite に | 済み（2026-12-05。共通の部品の型は少しゆるめ：下） |
| 3 | カンバンの画面を Svelte に | 済み（2026-12-05。アプリと設計ボードツールの両方） |
| 4 | フローチャート系の画面の枠（パレット・右の欄・ダイアログ）を Svelte に。描く部分は TypeScript | 済み（2026-12-07：画面の入口を Vite に。枠・上の道具のバー・パレット・図の種類と「整える」のメニュー・ヒント・お知らせ・右の欄の形を Svelte に。動き（描く部分も）を TypeScript のモジュール（`src/screens/flow/engine`）に。アプリと設計ボードツールの両方。付箋の上のバー・コメント欄の形と、右の欄などの操作は、今は TypeScript の動きが作る HTML のまま） |
| 5 | ER図の画面の枠を Svelte に。描く部分は TypeScript | 済み（2026-12-07：画面の入口を Vite に、枠（前の HTML のまま）を Svelte に、動きを TypeScript のモジュール（`src/screens/er/engine`）に。設計ボードツールも同じもの） |
| 6 | 設計ボードツール（アーティファクト）の組み立てを Vite に（`make_artifact.py` をやめる）。上の帯（`nav.js`）を Svelte に | 済み（2026-12-07：`npm run build` がページまで作る（`vite/artifact.ts`）。ER図もアプリと同じ `src/screens/er` から。上の帯は TypeScript（`src/kit/nav.ts`）のまま） |

共通の部品の型（`tsconfig.kit.json`）：まだ素の JavaScript の画面と一緒に動くので、はじめは「型を書いていない引数は any」「null かもしれないものの確かめはしない」の2つをゆるめている。各画面を置き換える段階で強める。2段目では動きは変えていない（型を消した JavaScript が前と同じ構文なのを確かめた）

カンバン（3段目）：前の `kanban.js` の動きと状態は `store.svelte.ts` にそのまま移し、画面を Svelte にした。前の「描き直す関数」（render など）は、数（`V`）を1つ増やす形にして、画面はその数が変わったときに形を作り直す。設計ボードツールでは、同じ画面を1つの JavaScript（`dist/artifact/kanban.js`。見た目も中に入っている）にまとめて、Shadow DOM の中に入れる

フローチャート系（4段目の途中まで）：画面の枠（`FlowShell.svelte`）を先に出し、そのあと動き（`engine/`）が id で要素を探して中身を入れる。Svelte にした部分は、engine が `FUI` の値を変えると Svelte が描き直す。メニューを開いたときの中身や、選んだときの動きは、engine が `FA` に入れた関数を Svelte が呼ぶ。右の欄は、engine が何を出すか（選んだ物の中身・タブ）を `FUI.panel` に入れ、Svelte が形を作ったあと（`flushSync`）、engine がボタンや欄に動きをつなぐ（`wirePanel`。id・data-* は前と同じ）。

フローチャート系・ER図の動き（`engine/`）は、前の素の JavaScript（1つの大きな関数）を、見出しごとに TypeScript のモジュールに分けたもの。中身は前と同じで、ほかのモジュールからも書きかえる値は `core.ts` の `ST` にまとめた（ES モジュールでは、読み込んだ `let` に代入できないため）。読み込んですぐ動かす処理（ボタンにつなぐ・読み込みを始めるなど）は各モジュールの `init()` に入れて、`index.ts` が前と同じ順で呼ぶ。型の決まり（`tsconfig.engine.json`）は、共通の部品と同じく少しゆるめ。欄は描き直すたびに作り直す（前の innerHTML と同じ）。設計ボードツールでは、カンバンと同じく1つの JavaScript（`dist/artifact/flow.js`）にまとめて Shadow DOM の中に入れる

置き換えるときの決まり：見た目と動きは変えない（id・class も同じにして、前からの確認の道具がそのまま通るようにする）。図を描く部分（表・線・図形・付箋）は、細かく速く動かすので Svelte にせず TypeScript で書く。

### schema.prisma の読み方
- `model` → 表（`@@map` があればその名前）、`view` → 表（黒）、`enum` → 列の型の選択肢
- 列：`@map` の名前、型（enum は「enum」、`?` は null 可、`[]` はリスト）、`@id`・`@@id` → PK、`@relation(fields: …)` の列 → FK、`@unique` → UK
- 線：`@relation(fields: […], references: […])` 1つにつき1本。外部キーが必須なら親側「必ず1件」、null 可なら「0か1件」。子側は、外部キーの列が一意なら「0か1件」、そうでなければ「0件以上」
- 表の色：`view` → 黒、`///` コメントに「マスタ」→ 黄、「中間テーブル」とあるか、外部キー2本の組で一意（`@@unique`・`@@id`）→ 灰、ほか → 青。紫（固定値）・ピンク（項目カテゴリ）は自動では付かないので、画面で選ぶ
- 表の論理名：`///` コメントの最初の文が16文字以内なら使う
- 列の並び：キーの列（PK・FK・UK）を先に、あとは schema の順
- 並べ方：線でつながる表どうしを1つのまとまりにして、親 → 子 の順に左から右へ。どことも線がない表は下にまとめる
- 1つのファイルだけ読む。schema を複数のファイルに分けているときは、1つにまとめて貼り付ける

---

## 手順

### 1. 準備（最初の1回だけ）

1. Cloudflare のアカウントを作る：https://dash.cloudflare.com/sign-up/workers-and-pages
2. ターミナルで Node.js の版を確かめる
   ```bash
   node -v
   ```
   `v22.12.0` 以上なら OK（wrangler 4.171・Vite 8 の条件）。それより古いときは Node.js を新しくする

### 2. フォルダを置いて、部品を入れる

1. ソースは GitHub の `yuko-9-9/tunagu`（Private）。`~/dev/practice/tunagu` に置いている（はじめはチャットで受け取った zip を開いて置いた。もとの名前は er-editor）
2. ターミナルで
   ```bash
   cd ~/dev/practice/tunagu
   npm install
   ```

### 3. 手元で動かしてみる

```bash
npm run dev
```
- ブラウザで http://localhost:8787 を開くと、図の一覧が出る（一覧・管理画面は、ファイルを直すとすぐ画面に反映される）
- 公開範囲を変えたときの動き（見られなくなった人が一覧に戻される）まで確かめるときは `npm run dev:full`（上の「コマンド」）
- 「新しい図を作る」で、空から・schema.prisma から作ってみる
- 手元では Access がないので、URL の後ろに `?as=メールアドレス` を付けると人を切りかえられる（例：http://localhost:8787/?as=a@example.com と、別のウィンドウで ?as=b@example.com）。公開したアプリでは使えない
- 2人で同じ図を開いて、片方で表を足す・コメントを書く・マウスを動かすと、もう片方にすぐ出る
- 止めるときは、ターミナルで `Ctrl + C`
- 手元で作った図は、このフォルダの `.wrangler` に入る（本番とは別）

### 4. インターネットに公開する

```bash
npm run deploy
```
- 先に `dist/` へ組み立ててから（Vite）、それを公開する（wrangler は `dist/tunagu/wrangler.json` を使う）
- 初めてのときは、ブラウザが開いて Cloudflare へのログインと許可を求められる → 許可する
- workers.dev のサブドメインをまだ決めていないときは、ここで決めるよう案内される
- 終わると `https://tunagu.<サブドメイン>.workers.dev` の URL が出る（今は `https://tunagu.nyarumi.workers.dev`）

⚠️ この時点では、URL を知っている人なら誰でも開ける。図を作る前に、次の5で鍵をかける。

### 5. 入口に鍵をかける（Cloudflare Access）

**Worker の画面の上の「Access」タブ（Worker ごとの Access、「Protect this Worker behind Access」）は使わない。** Cloudflare の説明に、Worker ごとの Access では WebSocket（このアプリの同時編集・コメント・カーソルの通り道）が 403 で断られる、静的ファイルを配る Worker（このアプリ）には `ctx.access` が渡らない、とある。代わりに、URL（ホスト名）ごとの Access（Zero Trust の self-hosted のアプリ）を使う。2026-11 の管理画面で、次の手順で動いた。

1. Zero Trust をまだ使っていなければ：Workers & Pages → `tunagu` → 上のタブの **Access** → **Set up Zero Trust**。チーム名を決めて、プランは **Free**（支払い情報の登録は要るが、Free は $0・50人まで）。登録が済んだら、その画面のボタンは押さない
2. 入ってよい人の決まり：Zero Trust → **Access controls** → **Policies** → **Add a policy**。名前（例 `Tunagu members`）、Action は **Allow**、Include の **Emails** に入ってよい人のメールアドレス（会社のドメインごとなら **Emails ending in**）
3. 鍵：Zero Trust → **Access controls** → **Applications** → **Create new application** → **Self-hosted and private** → **Continue**。名前（例 `Tunagu`）を入れ、Public hostnames で Subdomain に `tunagu`、Domain に `<サブドメイン>.workers.dev` を選ぶ（選べないときは **Switch to custom input** で `tunagu.<サブドメイン>.workers.dev` を入れる。頭の `tunagu.` まで正しく）。Access policies の **Add current policies** で 2 の決まりを選んで保存
4. ログインの方法：Zero Trust → **Integrations** → **Identity providers** → **Add an identity provider** → **One-time PIN**（メールにコードが届く。決まりに入っているアドレスにだけ送られる）
5. シークレットウィンドウで URL を開く → Cloudflare のログイン画面 → ログインする
6. 一覧のところに「アプリの設定（…ACCESS_TEAM_DOMAIN と ACCESS_AUD）がまだです」と、入れる2つの値が出る
7. `wrangler.jsonc` の `vars` に、その2つを入れる
   ```jsonc
   "vars": {
     "ACCESS_TEAM_DOMAIN": "xxxx.cloudflareaccess.com",
     "ACCESS_AUD": "（出た長い英数字）"
   },
   ```
8. もう一度 `npm run deploy` → 開き直して、名前とアイコンの登録画面が出れば完了
9. 図を1つ作って開き、右上に自分のアイコンが出て、表を動かして開き直しても残っていれば、WebSocket も通っている

- 人を足す・外すのは 2 の決まりの Emails。保存した時点で効く（deploy は要らない）
- deploy し直しが要るのは、3 の鍵を作り直したとき（AUD が変わる）と、チーム名を変えたとき（ACCESS_TEAM_DOMAIN が変わる）だけ。どちらも開いたときに新しい値が画面に出る
- Workers の Domains タブの workers.dev の行の「Preview」は切っておく（鍵は本番の URL にだけかけてあるため）
- アプリは、Access が付けてくるログイン証明（`Cf-Access-Jwt-Assertion`）の署名・期限・チーム・AUD を確かめて、メールを取り出す（`src/worker/access.ts`）

### 6. 使う

- 一覧の「新しい図を作る」で作る
- 一覧の「書き出す」で、図の中身を JSON に保存できる（控え・ほかのアプリへの移し替え用）
- 「中身を入れ替える」は、書き出した JSON で図の中身を置きかえる（今の中身は消える）
- 「消す」は図ごと消す。元に戻せないので、先に「書き出す」
- 図の題名を変えると、一覧の名前も変わる

### 7. 直したくなったら

- 一覧 → `src/client/list/`／管理画面 → `src/client/admin/`／ER図 → `src/screens/er/`（動きは `engine/`）／カンバン → `src/screens/kanban/`（Svelte）／フローチャート系 → `src/screens/flow/`／共通の部品 → `src/kit/`（schema の読み方は `prisma-er.ts`）／サーバー・保存のしくみ → `src/worker/`
- 直したら `npm run check` で型を確かめて、もう一度 `npm run deploy`
- 図の中身は Durable Object 側に保存されていて、画面のファイルとは別

### 8. アーティファクト（claude.ai）にも同じ画面を入れる

ER図の画面と同じものは、claude.ai のアーティファクト（汎用版と ATS 版）にもある。機能を足したら、このアプリと2つのアーティファクトの3つに入れる。

- フローチャート・付箋ボード・画面遷移図・カンバンは、アーティファクトでは ER図と同じページの上のタブ（「ER図」「＋ 新しい図」）から作る。いくつでも作れて、中身は `flows/<id>/…` に入る（画面は Shadow DOM の中。入れ物は `tools/artifact_host.js`、タブは `tools/artifact_flows.js`）
- 作り方：`npm run build` で `dist/artifact/page/index.html`（汎用版）ができる。ATS 版は `ARTIFACT_ATS=<ATS の旧ページ> npm run build` で `dist/artifact/ats/index.html` もできる（ATS の旧ページは Obsidian の ATS/ER図エディタ/ER図エディタ 公開版 index.html。ATS の schema が入っているので、このリポジトリには入れない。dist/ も GitHub に上げない）。アイコン集は `ARTIFACT_ICONPACK=<tools/make_iconpack.py で作ったファイル>` を足すと、それぞれのページの横に iconpack.json として置く（出すときは index.html と一緒に）
- ATS 版のページだけの値（ER図の題名・説明・比べる元・枠の色の注記）は、ページの `window.__erPage` に入れ、ER図の画面が読む。ATS 版には、このアプリのこと（名前・置き場所など）を書かない（組み立てるときに確かめて、残っていたら止まる）
- コメントとカーソルの部分は、ER図の画面（`src/screens/er/engine/collab.ts`）と、フローチャート系（`src/screens/flow/engine/collab.ts`。図形・矢印・レーンの言葉に直したもの）にそれぞれある。直すときは両方

### 9. デモ版（渡した ID とパスワードで触ってもらう）

本番とは別の Worker「tunagu-demo」（https://tunagu-demo.<サブドメイン>.workers.dev 。`wrangler.jsonc` の `env.demo`）。中身は同じ Tunagu で、データは本番とは別の Durable Object に入る。本番の図や、本番でログインした人の名前・メールは見えない。

- **渡した人だけが入れる**：管理画面の「アカウント」で ID とパスワードを発行して渡す（期限・止める・作り直すもできる）。同じ ID を何人かに渡してもよい
- **来た人ごとの箱**：入ると、ブラウザごとに別の箱（見本の図6つ）に「あなた」として入る。箱の番号はサーバーが作ってクッキーに入れるので、ほかの人の箱は開けない
- **ひとりで同時編集を試せる**：上の「デモ版 ▾」から、山田 花子・佐藤 一郎として別のタブで開ける（`?as=hanako`・`?as=ichiro`）
- **3日で消える**：箱を作ってから3日で、図・画像・履歴ごと消える（Durable Object の alarm）。「デモ版 ▾ → 最初からやり直す」なら、すぐ消して見本に戻る

**使いすぎ・攻撃への備え**（数は `src/worker/demo.ts` の `LIMITS` と、`wrangler.jsonc` の `ratelimits`）

| 何を | 上限 | 超えたとき |
|---|---|---|
| 1つの IP の1分のアクセス | 240 回（Cloudflare の場所ごとの、おおよその数） | その間は断る。1時間に3回超えたら、その IP を24時間止める |
| 1つの IP の1日のアクセス | 4,000 回 | 24時間止める |
| 同時に直す接続に届く数 | 10秒に 400 通 | 接続を切る。1時間に3回で、24時間止める（止まるまで最長1分） |
| 1つの IP が1日に始められるデモ | 20 個 | 次の朝9時まで、新しく始められない |
| 1つの箱 | 図 15 個・書きかえ 2,000 回・保存 20MB | 「最初からやり直す」の案内を出す |
| デモ版ぜんぶの1日 | アクセス 3万・始めたデモ 200・書きかえ 1.5万・保存 400MB | 次の朝9時まで、デモ版を閉じる |

- IP は、ハッシュと、うしろを隠した形だけを残す。IPv6 は前半（/64）で数える。会社などの同じ IP の人は、合わせて数える
- 無料枠（1日10万リクエストなど）はアカウント全体のもので、本番や、ほかのアプリと分け合う。デモ版ぜんぶの上限は、使い切らないように決めたもの。ただし、止めた相手への「断る返事」も Workers の1リクエストに数えられるので、たくさんの IP からの大きな攻撃までは防げない。そのときは Workers & Pages → `tunagu-demo` → Settings → Domains & Routes で workers.dev を切る
- 図の画面の部品（JS・CSS・アイコン）は Worker を通さないので、リクエストには数えられない

- 同じ ID で5回まちがえると、その ID は15分入れない。同じ IP から20回でも15分入れない
- ログインなしでだれでも触れる形にするときは、`wrangler.jsonc` の `LOGIN_MODE` を `open` にして出し直す

**管理者**：同じログインの画面から、シークレットの `DEMO_ADMIN_ID`・`DEMO_ADMIN_PASSWORD` で入る。管理画面（/admin）の「デモの利用状況」で、日ごとの量と止めている IP を見て、止めるのをやめられる（効くまで最長5分）。2026-12-23 までのお試し環境の図・操作の記録は管理者だけが見られる。そのころ発行したアカウントも使えるが、管理者でなければ、入るのは新しい箱。箱の中の操作は記録せず、ログインだけ残す。

```
npm run deploy:demo
npx wrangler secret put DEMO_ADMIN_ID --name tunagu-demo
npx wrangler secret put DEMO_ADMIN_PASSWORD --name tunagu-demo
```

- この Worker には Cloudflare Access を付けない（付けると、デモの前に Access のログインが出る）
- 手元で試すとき：`npm run dev:demo`。管理者の ID とパスワードは `.dev.vars` に `DEMO_ADMIN_ID=`・`DEMO_ADMIN_PASSWORD=` で入れる（GitHub には上げない）

---

## 無料プランの上限（2026-11 時点の公式ページ）

| サービス | 上限 |
|---|---|
| Workers | 画面のファイルの配信は無料・無制限。処理は1日10万リクエスト |
| Durable Objects | 1日10万リクエスト、SQLite の書き込み1日10万行、保存はアカウントで 5GB |
| Zero Trust（Access） | 50人まで $0 |

1日の上限は UTC の0時（日本時間の朝9時）に戻る。

## うまくいかないとき

| 症状 | 見るところ |
|---|---|
| `npm run dev` で Node.js の版のエラー | 1-2 の `node -v`。22.12.0 以上にする |
| `Address already in use` | ほかで 8787 番を使っている。`npm run dev -- --port 8790` で別の番号に |
| 図の画面に「保存先につながりません」 | 一覧から開き直す（図の URL は `/b/<図のid>`） |
| 「ログインを確かめられませんでした」 | 手順5の Cloudflare Access を有効にする（手元では `.dev.vars` があるか） |
| 「アプリの設定…がまだです」 | 手順5の5・6。画面に出た2つの値を `wrangler.jsonc` に入れて deploy |
| 「ログイン証明を確かめられませんでした」 | `wrangler.jsonc` の2つの値が画面に出た値と同じか。同じなら、シークレットウィンドウでログインし直す |
| 一覧は出るのに、図の画面で「保存先につながりません」が続く | Worker の「Access」タブ（Worker ごとの Access）が有効になっていないか。WebSocket が断られる。手順5のとおり Zero Trust の Applications で URL ごとに付ける |
| 「図が見つかりません」 | 消した図か、URL の打ち間違い |
| schema から作ると「model が見つかりませんでした」 | schema.prisma の中身か確かめる。複数ファイルなら1つにまとめて貼る |

## 出典

- Cloudflare Workers の始め方：https://developers.cloudflare.com/workers/get-started/guide/
- Workers の料金：https://developers.cloudflare.com/workers/platform/pricing/
- 静的ファイル（assets・run_worker_first）：https://developers.cloudflare.com/workers/static-assets/
- Durable Objects の始め方（exports の書き方）：https://developers.cloudflare.com/durable-objects/get-started/
- Durable Objects の WebSocket（Hibernation API）：https://developers.cloudflare.com/durable-objects/best-practices/websockets/
- Durable Objects の料金：https://developers.cloudflare.com/durable-objects/platform/pricing
- Access をワンクリックで付ける：https://developers.cloudflare.com/changelog/2025-10-03-one-click-access-for-workers
- Zero Trust のプラン：https://www.cloudflare.com/plans/sase-zero-trust.md
- Workers と Cloudflare Access（Worker ごとの Access の WebSocket・静的ファイルの制限、ログインした人のメールの受け取り方）：https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- Access の self-hosted のアプリ：https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/
- One-time PIN：https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/
- Mermaid の flowchart の書き方：https://mermaid.js.org/syntax/flowchart.html
- Durable Objects の上限：https://developers.cloudflare.com/durable-objects/platform/limits
- Cloudflare の Vite プラグイン：https://developers.cloudflare.com/workers/vite-plugin/ （静的ファイル：https://developers.cloudflare.com/workers/vite-plugin/reference/static-assets/ 、wrangler dev からの移り方：https://developers.cloudflare.com/workers/vite-plugin/reference/migrating-from-wrangler-dev/ ）
- Hono を Durable Objects と使う：https://hono.dev/examples/cloudflare-durable-objects
- Svelte：https://svelte.dev/docs/svelte/overview
- Rate Limiting（`ratelimits`。場所ごとのおおよその数）：https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ （2026-12-24 に確認）
- Wrangler の環境（env。別の名前の Worker になる）：https://developers.cloudflare.com/workers/wrangler/environments/ 、Durable Objects と環境：https://developers.cloudflare.com/durable-objects/reference/environments/ 、Vite プラグインでの環境の選び方（CLOUDFLARE_ENV）：https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/ （2026-12-13 に確認）
- 型を消して JavaScript にする（ts-blank-space。行・列がもとと同じ）：https://github.com/bloomberg/ts-blank-space （2026-12-05 に確認）
- HTML の `vite-ignore`（Vite でまとめない印）：https://vite.dev/guide/features.html （2026-12-05 に確認）
- 型の作り方（wrangler types）：https://developers.cloudflare.com/workers/languages/typescript/

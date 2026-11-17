# ER図エディタ（Cloudflare 版）

みんなで同時に直せる ER 図とフローチャートのアプリ。プロジェクトを問わず使える。図はいくつでも作れて、一覧の「新しい図を作る」で種類（ER図／フローチャート）を選ぶ。

## ER図

作り方は3つ。

| 作り方 | どうなるか |
|---|---|
| 空から作る | 表・線を自分で足していく。schema は要らない |
| schema.prisma から | 表・列・線（@relation）を読み取って、自動で並べる。schema との違い（schema にない表・列・線、図にない表）も見られる |
| 書き出した JSON から | ほかの図の「書き出す」で保存したファイルから、同じ中身の図を作る |

空から作った図にも、あとから schema.prisma を読み込める（右の欄の「schema を読み込む」タブ）。読み込んでも図の中身は変わらず、違いの印が付くだけ。図にない表は「図に足す」で1つずつ足せる。

## フローチャート

| 作り方 | どうなるか |
|---|---|
| 空から作る | 左のパレットから図形を置いて、矢印でつなぐ |
| Mermaid から | `flowchart TD`／`LR` の文章から、図形と矢印を自動で並べる。`subgraph` はレーンになる（TD なら縦、LR なら横） |
| 書き出した JSON から | ほかのフローチャートの「書き出す」で保存したファイル |

| 機能 | 中身 |
|---|---|
| 図形（13種類） | 開始・終了、処理、分岐、入力・出力、書類・帳票、データベース、定義済み処理、画面、待ち・時間、準備、結合子、付箋、テキスト。色は9色、アイコンは32種類（このアプリ用に描いた線の絵） |
| 矢印 | 図形にマウスを乗せると出る青い丸から、相手へドラッグ。何もない所で離すと、つながった新しい図形ができる。図形をよけて直角に曲がる。文言・実線／点線／太線・向き・色・つなぐ辺を変えられる |
| 次の図形 | 図形を選ぶと、矢印のついていない辺に ＋ が出る。押すとつながった図形ができる（Tab で下、⇧Tab で右）。分岐からは「はい」「いいえ」が付く |
| レーン・グループ | パレットの「区切り」から。横のレーン・縦のレーン・点線のグループ。名前の帯をドラッグすると中の図形ごと動く |
| 整える | 上の「整える」で、矢印のつながりから自動で並べる（上から下／左から右／レーンに沿って） |
| Mermaid | 右の欄の「Mermaid」タブで、貼り付けて図に足す・置きかえる。今の図を Mermaid にして書き出す（アイコン・色・位置は入らない） |
| 書き出す | 右の欄の「書き出す」タブで、画像（PNG・SVG）と JSON |
| コメント・カーソル | ER図と同じ（図形・矢印・レーンに吹き出しを付けられる） |

## みんなで使うための機能

| 機能 | 中身 |
|---|---|
| アカウント | ログインは入口の Cloudflare Access（許可したメールの人だけ入れる）。初めて入ったときに名前とアイコンを登録し、あとから右上の自分のアイコンで変えられる |
| コメント | 上の「💬 コメント」（C キー）→ 表・線・枠、または図の上をクリックすると吹き出し。表・枠に付けた吹き出しは、表・枠を動かすとついていく |
| やりとり | 吹き出しを押すと、返信・絵文字（8種類）・直す・消す・解決。ほかの人の書き込みもすぐに出る。他人のコメントは直せない（解決だけはだれでもできる） |
| コメントの一覧 | 右の欄の「コメント」タブ。未解決・解決済み・すべて。押すとその場所へ移動して吹き出しが開く |
| 今見ている人・カーソル | 右上に今開いている人のアイコン。図の上にほかの人のカーソルと名前。アイコンを押すとその人のカーソルの所へ移動 |

カーソルは、送る回数を 0.1 秒に1回までに間引き、図1枚ごとに1日 20万通（Cloudflare の数え方で1万リクエスト分）を超えたらその日は止める（日本時間の朝9時に戻る）。上限は `wrangler.jsonc` に `"vars": { "PRES_CAP": "100000" }` のように書くと変えられる。

メンバーを足す・外すのは Cloudflare の管理画面（手順5で付けた Access の、入ってよい人の設定）で行う。

Cloudflare の無料プラン（Workers・Durable Objects・Zero Trust）だけで動く。

## しくみ

| ファイル | やること |
|---|---|
| `public/index.html` | 図の一覧と「新しい図を作る」 |
| `public/editor.html` | ER図の画面（表・線・枠・グループの編集） |
| `public/flow.html` | フローチャートの画面。`tools/make_flow.py` で作る（元は `tools/flow.src.html`・`flow.main.js`・`flow.part2.js`・`flow.part3.js`、コメントの部分は `tools/collab_block.js`）。直すときは元を直して `python3 tools/make_flow.py .` |
| `public/lib/flow-kit.js` | フローチャートの図形と色の決まり、Mermaid の読み書き、自動で並べる |
| `public/lib/prisma-er.js` | schema.prisma を読んで、表・列・線にする。表を自動で並べる |
| `public/claude-shim.js` | 図の画面と保存先・人・カーソル（Cloudflare）をつなぐ |
| `public/lib/profile.js` | 名前とアイコンの登録画面 |
| `.dev.vars` | 手元で試すときだけ使う設定（Access なしで動かす）。公開には使われない |
| `src/access.js` | Cloudflare Access のログイン証明を確かめて、メールを取り出す |
| `src/index.js` | 裏側。図の一覧には種類（er／flow）を持ち、`/b/<id>` で種類に合った画面を返す。図の一覧と人（Boards）、図1枚ごとの中身・コメント（Board）を SQLite に保存し、変更とカーソルをつないでいる全員に配る |
| `wrangler.jsonc` | アプリの名前（URL になる）など |

URL：一覧は `/`、図は `/b/<図のid>`（ER図もフローチャートも同じ形）。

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
   `v22.12.0` 以上なら OK（同梱の wrangler 4.163.0 の条件）。それより古いときは Node.js を新しくする

### 2. フォルダを置いて、部品を入れる

1. チャットで受け取った `er-editor.zip` をダブルクリックで開き、できた `er-editor` フォルダを `~/dev/projects/` に移す
2. ターミナルで
   ```bash
   cd ~/dev/projects/er-editor
   npm install
   ```

### 3. 手元で動かしてみる

```bash
npm run dev
```
- ブラウザで http://localhost:8787 を開くと、図の一覧が出る
- 「新しい図を作る」で、空から・schema.prisma から作ってみる
- 手元では Access がないので、URL の後ろに `?as=メールアドレス` を付けると人を切りかえられる（例：http://localhost:8787/?as=a@example.com と、別のウィンドウで ?as=b@example.com）。公開したアプリでは使えない
- 2人で同じ図を開いて、片方で表を足す・コメントを書く・マウスを動かすと、もう片方にすぐ出る
- 止めるときは、ターミナルで `Ctrl + C`
- 手元で作った図は、このフォルダの `.wrangler` に入る（本番とは別）

### 4. インターネットに公開する

```bash
npm run deploy
```
- 初めてのときは、ブラウザが開いて Cloudflare へのログインと許可を求められる → 許可する
- workers.dev のサブドメインをまだ決めていないときは、ここで決めるよう案内される
- 終わると `https://er-editor.<サブドメイン>.workers.dev` の URL が出る

⚠️ この時点では、URL を知っている人なら誰でも開ける。図を作る前に、次の5で鍵をかける。

### 5. 入口に鍵をかける（Cloudflare Access）

**Worker の画面の上の「Access」タブ（Worker ごとの Access、「Protect this Worker behind Access」）は使わない。** Cloudflare の説明に、Worker ごとの Access では WebSocket（このアプリの同時編集・コメント・カーソルの通り道）が 403 で断られる、静的ファイルを配る Worker（このアプリ）には `ctx.access` が渡らない、とある。代わりに、URL（ホスト名）ごとの Access（Zero Trust の self-hosted のアプリ）を使う。2026-11 の管理画面で、次の手順で動いた。

1. Zero Trust をまだ使っていなければ：Workers & Pages → `er-editor` → 上のタブの **Access** → **Set up Zero Trust**。チーム名を決めて、プランは **Free**（支払い情報の登録は要るが、Free は $0・50人まで）。登録が済んだら、その画面のボタンは押さない
2. 入ってよい人の決まり：Zero Trust → **Access controls** → **Policies** → **Add a policy**。名前（例 `er-editor members`）、Action は **Allow**、Include の **Emails** に入ってよい人のメールアドレス（会社のドメインごとなら **Emails ending in**）
3. 鍵：Zero Trust → **Access controls** → **Applications** → **Create new application** → **Self-hosted and private** → **Continue**。Public hostnames で **Switch to custom input** を押して `er-editor.<サブドメイン>.workers.dev` を入れる（`er-` まで正しく）。Access policies の **Add current policies** で 2 の決まりを選んで保存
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
- アプリは、Access が付けてくるログイン証明（`Cf-Access-Jwt-Assertion`）の署名・期限・チーム・AUD を確かめて、メールを取り出す（`src/access.js`）

### 6. 使う

- 一覧の「新しい図を作る」で作る
- 一覧の「書き出す」で、図の中身を JSON に保存できる（控え・ほかのアプリへの移し替え用）
- 「中身を入れ替える」は、書き出した JSON で図の中身を置きかえる（今の中身は消える）
- 「消す」は図ごと消す。元に戻せないので、先に「書き出す」
- 図の題名を変えると、一覧の名前も変わる

### 7. 直したくなったら

- 画面を直す → `public/editor.html`／一覧 → `public/index.html`／schema の読み方 → `public/lib/prisma-er.js`／保存のしくみ → `src/index.js`
- 直したら、もう一度 `npm run deploy`
- 図の中身は Durable Object 側に保存されていて、画面のファイルとは別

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

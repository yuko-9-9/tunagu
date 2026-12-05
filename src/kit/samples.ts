/* サンプル入りで作るときの中身（それっぽい例）。図の種類ごとに、保存先の入れ物 → { id: 中身 } を返す
   ErSamples.build(kind, { me }) … kind：free・flow・board・screen・kanban・er
   使う部品：FlowKit（src/kit/flow-kit.ts）・KanbanKit（kanban-kit.js）・PrismaER（prisma-er.js）。中身はネットショップの例 */
(function (root: Window) {
  "use strict";
  const rid = (p) => p + Math.random().toString(36).slice(2, 9);
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const note = (text, color, x, y, w = 168, h = 120, by) => ({ shape: "sticky", text, color, x, y, w, h, ...(by ? { by } : {}) });
  const fromMermaid = (src, screens?) => {
    const g = root.FlowKit.parseMermaid(src);
    if (screens) root.FlowKit.asScreens(g);
    const res = root.FlowKit.layout(g, {});
    if (screens) root.FlowKit.codeScreens(res.nodes);
    return { nodes: res.nodes, links: res.links, frames: res.frames };
  };
  const SAMPLES = {
    // フローチャート：注文から出荷まで（分岐とやり直しのループ）
    flow: () => fromMermaid(`flowchart TD
  A([注文を受ける]) --> B[在庫を確認する]
  B --> C{在庫はある？}
  C -->|はい| D[出荷の準備をする]
  C -->|いいえ| E[/お客さまに入荷予定を連絡/]
  E --> F[入荷を待つ]
  F --> B
  D --> G[[配送業者に引き渡す]]
  G --> H([完了])`),
    // 画面遷移図：ネットショップで買うまで（矢印に操作の文言）
    screen: () => fromMermaid(`flowchart LR
  subgraph 探す
    A[ログイン] -->|ログインする| B[トップ]
    B -->|商品を探す| C[商品一覧]
    C -->|商品を選ぶ| D[商品詳細]
  end
  subgraph 買う
    E[カート] -->|購入手続きへ| F[注文内容の確認]
    F -->|注文する| G[注文完了]
  end
  D -->|カートに入れる| E
  B -->|マイページへ| H[マイページ]`, true),
    // 付箋ボード：KPT のふりかえり（レーンの中に付箋）
    board: (o) => {
      const frames = root.FlowKit.template("kpt", 0, 0), nodes = {};
      const lanes = Object.values(frames).sort((a, b) => a.x - b.x);
      const items = [
        [["朝会が15分で終わるようになった", "yellow"], ["レビューの返事が早い", "yellow"]],
        [["仕様の確認待ちで手が止まる", "red"], ["テスト環境がよく落ちる", "red"]],
        [["仕様の確認は週1でまとめて聞く", "blue"], ["テスト環境の担当を決める", "blue"]],
      ];
      lanes.forEach((ln, i) => (items[i] || []).forEach(([t, c], j) => { nodes[rid("n")] = note(t, c, ln.x + 116, ln.y + 70 + j * 150, 168, 120, o.me); }));
      return { nodes, links: {}, frames };
    },
    // 自由ボード：アイデア出し（付箋の箱 → 次にやること）
    free: (o) => {
      const frames: Record<string, any> = {}, nodes = {}, links = {};
      frames[rid("f")] = { kind: "group", label: "新しい会員特典のアイデア", color: "yellow", x: 0, y: 0, w: 600, h: 330 };
      const a = rid("n"), b = rid("n"), c = rid("n"), d = rid("n"), e = rid("n");
      nodes[a] = note("誕生日月にポイント2倍", "yellow", 24, 56, 168, 120, o.me);
      nodes[b] = note("初回購入で送料無料", "orange", 214, 56, 168, 120, o.me);
      nodes[c] = note("レビューを書くと次回10%オフ", "npink", 404, 56, 168, 120, o.me);
      nodes[d] = note("いちばん反応がよさそうなのは？", "navy", 214, 196, 168, 110, o.me);
      nodes[e] = { shape: "process", text: "次の定例で1つに決める", color: "blue", x: 690, y: 223, w: 176, h: 64 };
      links[rid("l")] = { a: { t: d }, b: { t: e } };
      return { nodes, links, frames };
    },
    // カンバン：サイトのリニューアル（ラベル・期限・説明つき）
    kanban: (o) => {
      const d = root.KanbanKit.defaults(), ids = Object.entries(d.cols).sort((x, y) => x[1].order - y[1].order).map(([id]) => id), cards = {};
      const add = (col, order, title, extra = {}) => { cards[rid("k")] = { title, col: ids[col], order, at: new Date().toISOString(), ...(o.me ? { by: o.me } : {}), ...extra }; };
      add(0, 1, "決済のテストをする", { labels: ["l1"], due: day(2), desc: "テスト用のカードで、支払いと返金を一通り試す" });
      add(0, 2, "トップページの文言を直す", { labels: ["l4"] });
      add(0, 3, "商品写真の差し替え", { due: day(7) });
      add(1, 1, "商品一覧の並び順を変える", { labels: ["l4"], ...(o.me ? { assignee: o.me } : {}), desc: "人気順・新着順を選べるようにする" });
      add(2, 1, "お問い合わせフォームが送れない", { labels: ["l2", "l1"], due: day(1) });
      add(3, 1, "サイトマップを作る");
      return { cols: d.cols, cards, meta: { labels: d.meta.labels } };
    },
    // ER図：会員・商品・注文
    er: () => {
      const sch = root.PrismaER.parse(`model User {
  id        String   @id
  name      String
  email     String   @unique
  orders    Order[]
  createdAt DateTime
}
model Product {
  id     String      @id
  name   String
  price  Int
  items  OrderItem[]
}
model Order {
  id        String      @id
  userId    String
  user      User        @relation(fields: [userId], references: [id])
  status    OrderStatus
  items     OrderItem[]
  createdAt DateTime
}
model OrderItem {
  id        String  @id
  orderId   String
  productId String
  quantity  Int
  order     Order   @relation(fields: [orderId], references: [id])
  product   Product @relation(fields: [productId], references: [id])
}
enum OrderStatus {
  PENDING
  PAID
  SHIPPED
}`);
      const b: { tables?: Dict } & Dict = root.PrismaER.buildBoard(sch);
      const KIND = { User: "master", Product: "master", Order: "transaction", OrderItem: "junction" }; // 表の色（種類）：会員・商品はマスタ、注文はトランザクション、明細は中間テーブル
      for (const t of Object.values(b.tables || {})) if (KIND[t.name]) t.kind = KIND[t.name];
      return { tables: b.tables || {}, edges: b.edges || {}, frames: b.frames || {} };
    },
  };
  root.ErSamples = {
    kinds: Object.keys(SAMPLES),
    // 何が入るかの説明（作る画面に出す）
    desc: { free: "アイデア出しの付箋と、次にやること", flow: "注文から出荷までの流れ（分岐あり）", board: "KPT のふりかえり（付箋つき）", screen: "ネットショップで買うまでの画面遷移", kanban: "サイトのリニューアルのタスク（ラベル・期限つき）", er: "会員・商品・注文の表とつながり" },
    build(kind, o = {}) { const f = SAMPLES[kind]; return f ? f(o) : null; },
  };
})(typeof window !== "undefined" ? window : globalThis as any);

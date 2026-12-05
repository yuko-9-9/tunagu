/* アイコンの窓（アプリ「Tunagu」。フローチャート・付箋ボード・画面遷移図・自由ボードで使う）
   Iconify の公開 API（https://api.iconify.design）から、無料で使えるアイコン集を探して、図に置く。
   - 出すアイコン集は、ライセンスが MIT・Apache-2.0・ISC・CC0-1.0 のものだけ（GROUPS）。API が返すライセンスでも確かめて、ほかは出さない
   - SVG は、決まった形（path・circle など）と決まった属性だけ残す（sanitize）。図に描くときにもう一度確かめる（build）。
     図の中身はほかの人も書けるので、描く側で必ず確かめる
   IconKit.open({ title, onPick(icon), root })  窓を開く。icon = { svg, vb, w, h, src: "tabler:home", set: "Tabler Icons", lic: "MIT", mono }
   IconKit.build(svg, vb, idPrefix)           図に描く <svg> を作る（だめなら null）
   IconKit.sanitize(body)                     安全な形だけ残した文字列（だめなら null）
   ページに window.__iconPack（tools/make_iconpack.py で作るアイコン集）か、そのファイルの場所 window.__iconPackUrl があれば、
   外のサイトには行かず、その中から探す（アーティファクト。ファイルは窓を初めて開いたときに読む。名前は window.__iconPackNames）
   IconKit.available()                        窓が使えるか（アイコン集がある、または外のサイトに行ける画面）
   IconKit.local()                            ページの中のアイコン集の名前（なければ null） */
(function () {
  "use strict";
  const API = "https://api.iconify.design";
  const NS = "http://www.w3.org/2000/svg", XL = "http://www.w3.org/1999/xlink";
  const OK_LIC = new Set(["MIT", "Apache-2.0", "ISC", "CC0-1.0"]);
  // アイコン集（ライセンスは 2026-11-28 に Iconify の /collections で確かめたもの）
  const GROUPS: [string, string, string[]][] = [
    ["line", "線・面のアイコン", ["lucide", "tabler", "material-symbols", "mdi", "ph", "heroicons", "carbon", "ri", "bi", "fluent", "iconoir", "mingcute", "hugeicons"]],
    ["color", "カラー・絵文字", ["fluent-emoji-flat", "noto", "flat-color-icons"]],
    ["logo", "サービスのロゴ", ["logos", "simple-icons", "devicon", "skill-icons"]],
  ];
  // すぐ探せる言葉（日本語の見出し → 英語の探す言葉）
  const TOPICS = {
    line: [["人", "user"], ["家・ホーム", "home"], ["画面・端末", "monitor"], ["メール・通知", "mail"], ["ファイル", "file"], ["お金・買い物", "cart"], ["場所・移動", "map pin"], ["矢印", "arrow"], ["設定", "settings"], ["チェック", "check"], ["グラフ", "chart"], ["データ", "database"], ["鍵・安全", "lock"], ["時間", "clock"]],
    color: [["顔", "face"], ["人", "person"], ["動物", "cat"], ["食べ物", "cake"], ["天気", "sun"], ["乗り物", "automobile"], ["建物", "house"], ["道具", "wrench"], ["しるし", "check"], ["お祝い", "party"]],
    logo: [["Google", "google"], ["Slack", "slack"], ["GitHub", "github"], ["Figma", "figma"], ["AWS", "aws"], ["LINE", "line"], ["Microsoft", "microsoft"], ["Apple", "apple"], ["Stripe", "stripe"], ["Notion", "notion"], ["Shopify", "shopify"], ["X（Twitter）", "x"]],
  };
  // 日本語で入れたとき、英語に直して探す（よく使う言葉だけ）
  const JA = {
    "家": "house", "ホーム": "home", "人": "user", "ユーザー": "user", "利用者": "user", "会員": "user", "管理者": "admin", "チーム": "users", "グループ": "users", "顔": "face",
    "メール": "mail", "手紙": "mail", "通知": "bell", "ベル": "bell", "チャット": "chat", "メッセージ": "message", "問い合わせ": "help", "電話": "phone",
    "設定": "settings", "歯車": "gear", "検索": "search", "探す": "search", "虫眼鏡": "search", "カート": "cart", "買い物": "shopping", "お金": "money", "円": "yen", "支払い": "payment", "決済": "credit card", "クレジットカード": "credit card", "財布": "wallet", "銀行": "bank", "請求": "invoice", "領収書": "receipt",
    "時計": "clock", "時間": "clock", "カレンダー": "calendar", "日付": "calendar", "予定": "calendar",
    "ファイル": "file", "書類": "document", "資料": "document", "フォルダ": "folder", "画像": "image", "写真": "photo", "カメラ": "camera", "動画": "video", "音楽": "music", "本": "book",
    "スマホ": "smartphone", "携帯": "smartphone", "タブレット": "tablet", "パソコン": "laptop", "PC": "computer", "画面": "monitor", "モニター": "monitor", "端末": "device",
    "クラウド": "cloud", "データベース": "database", "データ": "database", "サーバー": "server", "API": "api", "コード": "code", "ロボット": "robot", "AI": "ai",
    "鍵": "lock", "ロック": "lock", "セキュリティ": "shield", "安全": "shield", "ログイン": "login", "ログアウト": "logout", "パスワード": "password",
    "星": "star", "お気に入り": "star", "ハート": "heart", "いいね": "thumbs up", "チェック": "check", "完了": "check", "OK": "check", "バツ": "close", "閉じる": "close", "警告": "warning", "注意": "alert", "情報": "info", "ヘルプ": "help", "はてな": "help",
    "矢印": "arrow", "上": "arrow up", "下": "arrow down", "右": "arrow right", "左": "arrow left", "戻る": "arrow back", "更新": "refresh",
    "グラフ": "chart", "チャート": "chart", "地図": "map", "場所": "location", "位置": "location", "車": "car", "トラック": "truck", "配送": "truck", "飛行機": "airplane", "電車": "train",
    "店": "store", "お店": "store", "会社": "building", "ビル": "building", "学校": "school", "病院": "hospital", "工場": "factory",
    "編集": "edit", "ペン": "pen", "鉛筆": "pencil", "削除": "trash", "ゴミ箱": "trash", "追加": "plus", "プラス": "plus", "マイナス": "minus", "ダウンロード": "download", "アップロード": "upload", "共有": "share", "リンク": "link", "コピー": "copy", "印刷": "print",
    "猫": "cat", "ねこ": "cat", "犬": "dog", "いぬ": "dog", "食べ物": "food", "ご飯": "food", "コーヒー": "coffee", "天気": "weather", "太陽": "sun", "晴れ": "sun", "月": "moon", "雨": "rain", "雲": "cloud", "雪": "snow",
    "旗": "flag", "ゴール": "flag", "ロケット": "rocket", "電球": "lightbulb", "アイデア": "lightbulb", "ギフト": "gift", "プレゼント": "gift", "お祝い": "party", "QR": "qr code", "バーコード": "barcode", "タグ": "tag", "ラベル": "tag",
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const hasJa = (s) => /[぀-ヿ㐀-鿿]/.test(s);
  function toQuery(q) {
    q = String(q || "").trim(); if (!q) return "";
    if (JA[q]) return JA[q];
    if (hasJa(q)) { const k = Object.keys(JA).sort((a, b) => b.length - a.length).find((k) => q.includes(k)); if (k) return JA[k]; }
    return q;
  }

  /* ---------- 安全な形だけ残す ---------- */
  const EL = new Set(["g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "defs", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "use"]);
  const AT = new Set(["d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "fx", "fy", "fr", "width", "height", "points", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "fill-rule", "clip-rule", "opacity", "fill-opacity", "stroke-opacity", "transform", "id", "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod", "clip-path", "mask", "maskUnits", "maskContentUnits", "clipPathUnits", "href", "color", "vector-effect", "paint-order"]);
  const MAX_LEN = 120000, MAX_EL = 3000;
  function okVal(name, v) {
    if (v.length > 20000) return false;
    if (name === "href") return /^#[\w.:-]+$/.test(v); // 同じアイコンの中だけを指す
    if (/url\(/i.test(v)) return /^url\(\s*#[\w.:-]+\s*\)$/i.test(v); // url(#…) だけ
    if (name === "transform" || name === "gradientTransform") return /^[a-zA-Z0-9\s.,()+-]*$/.test(v);
    return !/[<>"'`\\]|javascript:|expression|@import/i.test(v);
  }
  // body（SVG の中身の文字）を読んで、許した形・属性だけの木を作る。数えすぎ・読めないときは null
  function cleanTree(body) {
    if (typeof body !== "string" || !body || body.length > MAX_LEN) return null;
    let doc;
    try { doc = new DOMParser().parseFromString(`<svg xmlns="${NS}" xmlns:xlink="${XL}">${body}</svg>`, "image/svg+xml"); } catch (_) { return null; }
    if (!doc || doc.getElementsByTagName("parsererror").length || !doc.documentElement || doc.documentElement.localName !== "svg") return null;
    const out = document.createElementNS(NS, "g"); let count = 0, bad = false;
    const copy = (src: Node, dst: Element) => {
      for (const c of Array.from(src.childNodes as NodeListOf<Element>)) {
        if (c.nodeType !== 1) continue; // 文字・コメントは入れない
        if (c.namespaceURI !== NS || !EL.has(c.localName)) continue;
        if (++count > MAX_EL) { bad = true; return; }
        const e = document.createElementNS(NS, c.localName);
        for (const a of Array.from(c.attributes)) {
          const name = a.localName === "href" && (a.namespaceURI === XL || !a.namespaceURI) ? "href" : a.namespaceURI ? null : a.name;
          if (!name || !AT.has(name)) continue;
          const v = String(a.value).trim();
          if (!okVal(name, v)) continue;
          e.setAttribute(name, v);
        }
        if (c.localName === "use" && !e.getAttribute("href")) continue; // 中を指さない use は捨てる
        dst.appendChild(e);
        copy(c, e);
      }
    };
    copy(doc.documentElement, out);
    return bad || !out.childNodes.length ? null : out;
  }
  function sanitize(body) {
    const t = cleanTree(body); if (!t) return null;
    const ser = new XMLSerializer();
    return Array.from(t.childNodes).map((n) => ser.serializeToString(n).replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "")).join("");
  }
  const okVb = (vb) => typeof vb === "string" && /^-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+$/.test(vb.trim());
  // 図に描く <svg>。中の id は、図の中でぶつからないように頭に idPrefix を付ける
  const TREES = new Map<string, Element | null>(); // 確かめた木を覚えておく（図は何度も描き直すので）
  function build(svg, vb, idPrefix) {
    let t0 = TREES.get(svg);
    if (t0 === undefined) { t0 = cleanTree(svg); if (TREES.size > 400) TREES.clear(); TREES.set(svg, t0); }
    if (!t0) return null;
    const t = t0.cloneNode(true) as Element;
    const pre = String(idPrefix || "ik-").replace(/[^\w-]/g, "");
    const ids = new Set(); t.querySelectorAll<HTMLElement>("[id]").forEach((e) => ids.add(e.getAttribute("id")));
    if (ids.size) t.querySelectorAll<HTMLElement>("*").forEach((e) => {
      for (const a of Array.from(e.attributes)) {
        let v = a.value;
        if (a.name === "id" && ids.has(v)) v = pre + v;
        else if (a.name === "href" && v[0] === "#" && ids.has(v.slice(1))) v = "#" + pre + v.slice(1);
        else if (/url\(/i.test(v)) v = v.replace(/url\(\s*#([\w.:-]+)\s*\)/gi, (m, k) => (ids.has(k) ? `url(#${pre}${k})` : m));
        if (v !== a.value) e.setAttribute(a.name, v);
      }
    });
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", okVb(vb) ? vb.trim() : "0 0 24 24");
    while (t.firstChild) s.appendChild(t.firstChild);
    return s;
  }

  /* ---------- ページの中のアイコン集（アーティファクト） ---------- */
  const pack = () => (window.__iconPack && window.__iconPack.groups ? window.__iconPack : null);
  const packMode = () => !!(pack() || window.__iconPackUrl);
  let loading = null;
  function loadPack() { // 置いてあるファイルを読む（1回だけ）
    if (pack() || !window.__iconPackUrl) return Promise.resolve();
    if (!loading) loading = fetch(window.__iconPackUrl).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then((j) => { window.__iconPack = j; }).catch((e) => { loading = null; throw e; });
    return loading;
  }
  const local = () => { if (window.__iconPackNames) return window.__iconPackNames; const p = pack(); if (!p) return null; const ns = []; for (const g of Object.values(p.groups)) for (const st of g) if (!ns.includes(st.name)) ns.push(st.name); return ns.join("・"); };
  const available = () => packMode() || !window.__view; // アーティファクト（window.__view がある）は外のサイトに届かない
  function localSearch(q, group) {
    const toks = String(q).toLowerCase().split(/[\s_-]+/).filter(Boolean); if (!toks.length) return [];
    const whole = toks.join("-"), hit = [], seen = new Set();
    for (const st of pack().groups[group] || []) {
      if (!OK_LIC.has(st.lic)) continue;
      for (const n of [...Object.keys(st.icons), ...Object.keys(st.aliases || {})]) {
        if (!toks.every((t) => n.includes(t))) continue;
        const real = st.icons[n] ? n : st.aliases[n], key = st.prefix + ":" + real; if (!st.icons[real] || seen.has(key)) continue;
        seen.add(key); hit.push([(n === whole ? 0 : n.startsWith(toks[0]) ? 1 : 2) * 1000 + n.length, st, real]);
      }
    }
    hit.sort((a, b) => a[0] - b[0]);
    return hit.slice(0, 96).map(([, st, n]) => {
      const key = st.prefix + ":" + n; if (cache.has(key)) return cache.get(key);
      const ic = st.icons[n], w = ic.w || st.w, h = ic.h || st.h, svg = sanitize(ic.b); if (!svg) return null;
      const o = { svg, vb: `0 0 ${w} ${h}`, w, h, src: key, set: st.name, lic: st.lic, mono: st.mono !== false }; cache.set(key, o); return o;
    }).filter(Boolean);
  }

  /* ---------- Iconify から読む ---------- */
  const cache = new Map(); // "prefix:name" → icon
  async function getJson(url) { const r = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }
  async function search(q, group) {
    if (packMode()) { await loadPack(); return localSearch(q, group); }
    const g = GROUPS.find((x) => x[0] === group) || GROUPS[0];
    const j = await getJson(`${API}/search?query=${encodeURIComponent(q)}&limit=96&prefixes=${g[2].join(",")}`);
    const cols = j.collections || {}, allowed = new Set(g[2]);
    const names = (j.icons || []).filter((s) => { const p = s.split(":")[0]; const c = cols[p]; return allowed.has(p) && c && c.license && OK_LIC.has(c.license.spdx); });
    // アイコン集ごとに中身をまとめて読む（1つの集で1回）
    const by = new Map(); for (const s of names) { const [p, n] = s.split(":"); if (!by.has(p)) by.set(p, []); by.get(p).push(n); }
    await Promise.all([...by].map(async ([p, list]) => {
      const need = list.filter((n) => !cache.has(p + ":" + n)); if (!need.length) return;
      const d = await getJson(`${API}/${encodeURIComponent(p)}.json?icons=${need.map(encodeURIComponent).join(",")}`);
      const c = cols[p];
      for (const n of need) {
        let ic = d.icons && d.icons[n], al = d.aliases && d.aliases[n];
        if (!ic && al && d.icons) ic = d.icons[al.parent];
        if (!ic || typeof ic.body !== "string") continue;
        const w = ic.width || d.width || 16, h = ic.height || d.height || 16, left = ic.left || d.left || 0, top = ic.top || d.top || 0;
        const svg = sanitize(ic.body); if (!svg) continue;
        cache.set(p + ":" + n, { svg, vb: `${left} ${top} ${w} ${h}`, w, h, src: p + ":" + n, set: c.name || p, lic: c.license.spdx, mono: !c.palette });
      }
    }));
    return names.map((s) => cache.get(s)).filter(Boolean);
  }

  /* ---------- 最近使ったアイコン（この人のブラウザだけ） ---------- */
  const RK = "tg-icon-recent";
  function recent() {
    try { const a = JSON.parse(localStorage.getItem(RK) || "[]"); return Array.isArray(a) ? a.filter((x) => x && typeof x.src === "string" && sanitize(x.svg) === x.svg && okVb(x.vb)).slice(0, 24) : []; } catch (_) { return []; }
  }
  function remember(ic) { try { const a = recent().filter((x) => x.src !== ic.src); a.unshift(ic); localStorage.setItem(RK, JSON.stringify(a.slice(0, 24))); } catch (_) {} }

  /* ---------- 窓 ---------- */
  const CSS = `
.ik-back { position: fixed; inset: 0; z-index: 210; background: rgba(30,32,36,.38); display: grid; place-items: center; padding: 20px; font-family: "Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif; color: #15171c; }
.ik { background: #fff; border-radius: 14px; width: min(760px, 100%); max-height: calc(100vh - 40px); display: flex; flex-direction: column; box-shadow: 0 18px 60px rgba(0,0,0,.25); overflow: hidden; }
.ik-top { display: flex; align-items: center; gap: 12px; padding: 16px 18px 8px; }
.ik-top h2 { margin: 0; font-size: 17px; flex: 1; }
.ik-x { border: 0; background: #f1f2f5; border-radius: 8px; width: 32px; height: 32px; cursor: pointer; font-size: 18px; line-height: 1; color: #3b3f48; }
.ik-x:hover { background: #e4e6eb; }
.ik-sr { display: flex; gap: 8px; padding: 4px 18px 10px; }
.ik-sr input { flex: 1; font: inherit; font-size: 14px; padding: 8px 12px; border: 1px solid #d5d8de; border-radius: 10px; outline: none; }
.ik-sr input:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,.15); }
.ik-sr button { font: inherit; font-size: 13px; font-weight: 600; border: 0; background: #2563eb; color: #fff; border-radius: 10px; padding: 0 16px; cursor: pointer; }
.ik-gr { display: flex; gap: 4px; padding: 0 18px 8px; flex-wrap: wrap; }
.ik-gr button { font: inherit; font-size: 12.5px; font-weight: 600; border: 1px solid #d5d8de; background: #fff; color: #3b3f48; border-radius: 999px; padding: 5px 12px; cursor: pointer; }
.ik-gr button[aria-pressed="true"] { background: #15171c; border-color: #15171c; color: #fff; }
.ik-tp { display: flex; gap: 6px; padding: 0 18px 10px; flex-wrap: wrap; }
.ik-tp button { font: inherit; font-size: 12px; border: 0; background: #f1f2f5; color: #3b3f48; border-radius: 8px; padding: 4px 10px; cursor: pointer; }
.ik-tp button:hover, .ik-tp button[aria-pressed="true"] { background: #e3edff; color: #1c3f8c; }
.ik-body { overflow: auto; padding: 4px 18px 12px; min-height: 240px; border-top: 1px solid #eceef2; }
.ik-h { font-size: 11px; font-weight: 700; color: #7a7f8a; letter-spacing: .05em; margin: 10px 0 6px; }
.ik-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 6px; }
.ik-grid button { aspect-ratio: 1; border: 1px solid transparent; background: #fafafb; border-radius: 10px; cursor: pointer; display: grid; place-items: center; padding: 0; color: #1a1a1a; }
.ik-grid button:hover, .ik-grid button:focus-visible { border-color: #9db5ef; background: #f1f5ff; outline: none; }
.ik-grid svg { width: 30px; height: 30px; }
.ik-msg { color: #5c6270; font-size: 13px; padding: 28px 4px; text-align: center; line-height: 1.7; }
.ik-ft { border-top: 1px solid #eceef2; padding: 10px 18px 12px; font-size: 11.5px; color: #6b7080; line-height: 1.6; display: flex; gap: 12px; align-items: baseline; }
.ik-ft .ik-cur { flex: 1; min-width: 0; color: #15171c; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ik-ft a { color: inherit; }
`;
  let styled = false;
  function open(opt: Dict = {}) {
    if (!styled) { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); styled = true; }
    const last = document.activeElement as HTMLElement;
    const back = document.createElement("div"); back.className = "ik-back";
    back.innerHTML = `<div class="ik" role="dialog" aria-modal="true" aria-labelledby="ik-h">
      <div class="ik-top"><h2 id="ik-h">${esc(opt.title || "アイコンを探して置く")}</h2><button type="button" class="ik-x" aria-label="閉じる（Esc）" title="閉じる（Esc）">×</button></div>
      <form class="ik-sr"><input type="search" placeholder="探す（例：家・メール・人・user・cloud）" aria-label="アイコンを探す" autocomplete="off"><button type="submit">探す</button></form>
      <div class="ik-gr" role="group" aria-label="アイコンの種類">${GROUPS.map(([k, t]) => `<button type="button" data-g="${k}">${esc(t)}</button>`).join("")}</div>
      <div class="ik-tp" role="group" aria-label="よく使う言葉"></div>
      <div class="ik-body" aria-live="polite"></div>
      <div class="ik-ft"><span class="ik-cur">押すと図に置きます</span><span>${packMode() ? `アイコン：このページに入れた無料のアイコン集（${esc(local())}）` : `アイコン：<a href="https://iconify.design/" target="_blank" rel="noopener noreferrer">Iconify</a> の無料のアイコン集（ライセンスが MIT・Apache-2.0・ISC・CC0 のものだけ）`}</span></div>
    </div>`;
    document.body.appendChild(back);
    const $ = <T extends HTMLElement = HTMLElement>(s: string) => back.querySelector<T>(s), input = $<HTMLInputElement>("input"), body = $(".ik-body"), tp = $(".ik-tp"), cur = $(".ik-cur");
    let group = "line", items = [], seq = 0, topic = null, timer = 0;
    const close = () => { clearTimeout(timer); back.remove(); document.removeEventListener("keydown", onKey, true); if (last && last.focus) try { last.focus(); } catch (_) {} };
    const onKey = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); } };
    document.addEventListener("keydown", onKey, true);
    back.addEventListener("pointerdown", (ev) => { if (ev.target === back) close(); });
    $(".ik-x").onclick = close;
    const cell = (ic, i) => `<button type="button" data-i="${i}" title="${esc(ic.src.split(":")[1])}（${esc(ic.set)}）" aria-label="${esc(ic.src.split(":")[1])}"></button>`;
    // 中身は文字で入れず、確かめた SVG を要素として入れる
    const fill = (grid: HTMLElement, list, off) => grid.querySelectorAll<HTMLElement>("button[data-i]").forEach((b) => { const ic = list[+b.dataset.i - off]; const s = ic && build(ic.svg, ic.vb, "pv" + b.dataset.i + "-"); if (s) b.appendChild(s); });
    function drawTopics() { tp.innerHTML = TOPICS[group].map(([t, q]) => `<button type="button" data-q="${esc(q)}" aria-pressed="${topic === q}">${esc(t)}</button>`).join(""); back.querySelectorAll<HTMLElement>(".ik-gr button").forEach((b) => b.setAttribute("aria-pressed", (b.dataset.g === group) as any)); }
    function show(list, head, msg?) {
      const rc = !input.value.trim() && !topic ? recent() : [];
      items = [...rc, ...list];
      body.innerHTML = (rc.length ? `<div class="ik-h">最近使ったアイコン</div><div class="ik-grid" data-g="rc">${rc.map((ic, i) => cell(ic, i)).join("")}</div>` : "")
        + (head ? `<div class="ik-h">${esc(head)}</div>` : "") + (msg ? `<div class="ik-msg">${msg}</div>` : `<div class="ik-grid" data-g="rs">${list.map((ic, i) => cell(ic, rc.length + i)).join("")}</div>`);
      const g1 = body.querySelector<HTMLElement>('[data-g="rc"]'), g2 = body.querySelector<HTMLElement>('[data-g="rs"]');
      if (g1) fill(g1, rc, 0); if (g2) fill(g2, list, rc.length);
    }
    async function run(raw, label?) {
      const q = toQuery(raw); const my = ++seq;
      if (!q) { show([], "", "上の欄に探したい言葉を入れるか、下の言葉を押してください。"); return; }
      body.innerHTML = `<div class="ik-msg">探しています…</div>`;
      try {
        const list = await search(q, group); if (my !== seq) return;
        const note = hasJa(raw) && q !== raw.trim() ? `「${raw.trim()}」→ ${q}` : label || q;
        if (!list.length) show([], "", `見つかりませんでした（${esc(note)}）。<br>日本語は、よく使う言葉だけ英語に直して探します。英語でも試してください（例：home・user・mail・cloud）。`);
        else show(list, `${note} の結果（${list.length}）`);
      } catch (e: any) {
        if (my !== seq) return;
        show([], "", packMode() ? "アイコンを読めませんでした。ページを開き直してください。" : "アイコンのサイト（Iconify）につながりませんでした。ネットワークを確かめて、もう一度押してください。");
      }
    }
    $(".ik-sr").onsubmit = (ev) => { ev.preventDefault(); clearTimeout(timer); topic = null; drawTopics(); run(input.value); };
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { topic = null; drawTopics(); run(input.value); }, 450); });
    back.querySelector<HTMLElement>(".ik-gr").onclick = (ev) => { const b = (ev.target as Element).closest<HTMLElement>("[data-g]"); if (!b) return; group = b.dataset.g; topic = input.value.trim() ? null : TOPICS[group][0][1]; drawTopics(); run(input.value.trim() || topic, input.value.trim() ? "" : TOPICS[group][0][0]); };
    tp.onclick = (ev) => { const b = (ev.target as Element).closest<HTMLElement>("[data-q]"); if (!b) return; topic = b.dataset.q; input.value = ""; drawTopics(); run(topic, b.textContent); };
    body.addEventListener("mouseover", (ev) => { const b = (ev.target as Element).closest<HTMLElement>("button[data-i]"); const ic = b && items[+b.dataset.i]; cur.textContent = ic ? `${ic.src.split(":")[1]}・${ic.set}・${ic.lic}` : "押すと図に置きます"; });
    body.addEventListener("click", (ev) => { const b = (ev.target as Element).closest<HTMLElement>("button[data-i]"); const ic = b && items[+b.dataset.i]; if (!ic) return; remember(ic); close(); if (opt.onPick) opt.onPick({ ...ic }); });
    topic = TOPICS.line[0][1]; drawTopics(); run(topic, TOPICS.line[0][0]);
    setTimeout(() => input.focus(), 30);
    return { close };
  }

  window.IconKit = { open, build, sanitize, available, local, GROUPS, OK_LIC };
})();

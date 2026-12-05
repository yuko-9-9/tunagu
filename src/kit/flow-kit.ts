// フローチャートの共通の部品（図の画面 flow.html と、一覧の「Mermaid から作る」で使う）
//   FlowKit.SHAPES      図形の種類（名前・最初の大きさ・最初の色・Mermaid での書き方）
//   FlowKit.THEMES      色（塗り・線・文字・薄い色）
//   FlowKit.parseMermaid(text)   Mermaid の flowchart を読む → { dir, nodes, links, groups }
//   FlowKit.layout(graph, opt)   段に分けて並べる → { nodes, links, frames }（保存する形）
//   FlowKit.toMermaid(board)     図の中身 → Mermaid の文章
//   FlowKit.fitSize(shape, text) 文字が入る大きさ
(function (root: Window) {
  "use strict";

  const THEMES = {
    blue:   { name: "青",   fill: "#eaf1ff", stroke: "#4a78e0", ink: "#1c3f8c", soft: "#d3e2ff" },
    green:  { name: "緑",   fill: "#e6f6ee", stroke: "#2e9a68", ink: "#17603f", soft: "#c8ecd9" },
    yellow: { name: "黄",   fill: "#fff5d6", stroke: "#d09a12", ink: "#7a5600", soft: "#ffe7a3" },
    orange: { name: "橙",   fill: "#ffeedf", stroke: "#e2762a", ink: "#8a3e07", soft: "#ffd7b5" },
    red:    { name: "赤",   fill: "#fde9ec", stroke: "#d64560", ink: "#8c1f33", soft: "#f9cbd4" },
    purple: { name: "紫",   fill: "#f1ebff", stroke: "#7d58e6", ink: "#47278f", soft: "#dccfff" },
    teal:   { name: "青緑", fill: "#e3f6f6", stroke: "#1f9a9c", ink: "#0e5b5c", soft: "#bfeaea" },
    gray:   { name: "灰",   fill: "#f1f1ee", stroke: "#7b7b74", ink: "#3b3b37", soft: "#e0e0da" },
    white:  { name: "白",   fill: "#ffffff", stroke: "#3c3c38", ink: "#1a1a1a", soft: "#ecece7" },
  };

  // mm：Mermaid の書き方（{ open, close } か、@{ shape } の名前）
  const SHAPES = {
    terminal:   { label: "開始・終了",   w: 150, h: 54,  color: "green",  mm: ["([", "])"] },
    process:    { label: "処理",         w: 168, h: 64,  color: "blue",   mm: ["[", "]"] },
    decision:   { label: "分岐",         w: 176, h: 104, color: "yellow", mm: ["{", "}"] },
    data:       { label: "入力・出力",   w: 176, h: 64,  color: "purple", mm: ["[/", "/]"] },
    document:   { label: "書類・帳票",   w: 168, h: 72,  color: "orange", mm: "doc" },
    database:   { label: "データベース", w: 150, h: 84,  color: "teal",   mm: ["[(", ")]"] },
    subprocess: { label: "定義済み処理", w: 176, h: 64,  color: "blue",   mm: ["[[", "]]"] },
    screen:     { label: "画面",         w: 176, h: 104, color: "white",  mm: "curv-trap" },
    // 画面遷移図で使う形（2026-11-28）。人・外部サービス・メールは Mermaid に近い形がないので、角の丸い四角で書き出す
    modal:      { label: "モーダル・ダイアログ", w: 168, h: 112, color: "white", mm: "win-pane" },
    person:     { label: "人・利用者",   w: 104, h: 120, color: "gray",   mm: ["(", ")"] },
    cloud:      { label: "外部サービス", w: 184, h: 108, color: "teal",   mm: ["(", ")"] },
    mail:       { label: "メール・通知", w: 168, h: 84,  color: "orange", mm: ["(", ")"] },
    delay:      { label: "待ち・時間",   w: 156, h: 60,  color: "red",    mm: "delay" },
    prepare:    { label: "準備",         w: 172, h: 60,  color: "purple", mm: ["{{", "}}"] },
    circle:     { label: "結合子",       w: 64,  h: 64,  color: "gray",   mm: ["((", "))"] },
    sticky:     { label: "付箋",         w: 168, h: 120, color: "yellow", mm: "notch-rect" },
    text:       { label: "テキスト",     w: 160, h: 40,  color: "white",  mm: "text" },
    // 画像：貼り付け・ドラッグで置く（アプリだけ）。形のボタンには出さない（hidden）。Mermaid では文字だけの四角にする
    image:      { label: "画像",         w: 240, h: 160, color: "white",  mm: ["[", "]"], hidden: true },
    // アイコン：アイコンの窓（src/kit/icons.ts）から置く。形のボタンには出さない。Mermaid には書き出さない
    icon:       { label: "アイコン",     w: 64,  h: 64,  color: "white",  mm: ["[", "]"], hidden: true },
  };
  const SHAPE_KEYS = Object.keys(SHAPES).filter((k) => !SHAPES[k].hidden); // 形のボタンに出すもの

  // ---- 文字の幅を測る（ブラウザなら canvas、ないときは文字数で見積もる） ----
  let ctx = null;
  function textWidth(s, size = 13.5, weight = 500) {
    try {
      if (!ctx && typeof document !== "undefined") ctx = document.createElement("canvas").getContext("2d");
      if (ctx) { ctx.font = `${weight} ${size}px "Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif`; return ctx.measureText(s).width; }
    } catch (_) {}
    let w = 0; for (const ch of String(s)) w += /[\u0000-ÿ]/.test(ch) ? size * 0.56 : size; return w;
  }
  // 決まった幅に収まるように行を分ける（\n はそこで改行。英数字の語はなるべく切らない）
  function wrap(text, maxW, size = 13.5, weight = 500) {
    const out = [];
    for (const para of String(text || "").split("\n")) {
      if (!para) { out.push(""); continue; }
      const tokens = para.match(/[A-Za-z0-9_\-.,:;!?'"()/@#%&+=]+|\s+|./gu) || [];
      let line = "";
      for (const tk of tokens) {
        const t = line + tk;
        if (textWidth(t, size, weight) <= maxW || !line) {
          if (textWidth(t, size, weight) > maxW && !line) { // 1語が長すぎる：文字ごとに切る
            for (const ch of tk) { if (textWidth(line + ch, size, weight) > maxW && line) { out.push(line); line = ch; } else line += ch; }
          } else line = t;
        } else { out.push(line.replace(/\s+$/, "")); line = tk.replace(/^\s+/, ""); }
      }
      out.push(line);
    }
    return out;
  }
  // 図形の中で文字を置ける幅（形ごとの余白）
  function innerBox(shape, w, h, hasIcon) {
    let l = 14, r = 14, t = 10, b = 10;
    if (shape === "decision") { l = r = w * 0.2; t = b = h * 0.2; }
    else if (shape === "data") { l = r = 24; }
    else if (shape === "prepare") { l = r = 22; }
    else if (shape === "database") { t = 22; b = 12; }
    else if (shape === "screen") { t = 24; }
    else if (shape === "modal") { t = 26; }
    else if (shape === "mail") { t = 28; b = 8; }
    else if (shape === "cloud") { l = r = w * 0.15; t = h * 0.3; b = h * 0.1; }
    else if (shape === "person") { const hr = Math.min(w * 0.26, h * 0.19); l = r = 10; t = hr * 2 + 12; b = 8; }
    else if (shape === "document") { b = 18; }
    else if (shape === "subprocess") { l = r = 20; }
    else if (shape === "delay") { r = 24; }
    else if (shape === "circle") { l = r = w * 0.16; t = b = h * 0.16; }
    else if (shape === "sticky") { l = r = 14; t = 14; b = 18; }
    else if (shape === "terminal") { l = r = 22; }
    if (hasIcon && !["decision", "circle"].includes(shape)) l += 30;
    return { x: l, y: t, w: Math.max(20, w - l - r), h: Math.max(14, h - t - b) };
  }
  const LINE_H = 1.45;
  // 文字が入るように、幅と高さを決める（今より小さくはしない）
  function fitSize(shape, text, w0, h0, opt: Dict = {}) {
    const sh = SHAPES[shape] || SHAPES.process, fs = opt.fs || 13.5;
    let w = w0 || sh.w, h = h0 || sh.h;
    if (shape === "circle") return { w, h };
    const one = Math.max(...String(text || "").split("\n").map((s) => textWidth(s, fs)), 0);
    const ib = innerBox(shape, w, h, opt.icon);
    if (!w0 && one > ib.w) w = Math.min(shape === "sticky" ? 220 : 280, Math.round(w + (one - ib.w) + 4));
    const ib2 = innerBox(shape, w, h, opt.icon), lines = wrap(text, ib2.w, fs).length;
    const need = Math.ceil(lines * fs * LINE_H) + (h - ib2.h) + 2;
    if (need > h) h = Math.round(shape === "decision" ? need * 1.1 : need);
    return { w, h };
  }

  // ---- Mermaid を読む ----
  const MM_ALIAS = {
    rect: "process", rectangle: "process", proc: "process", process: "process", rounded: "process", event: "process",
    stadium: "terminal", pill: "terminal", terminal: "terminal",
    diam: "decision", decision: "decision", diamond: "decision", question: "decision",
    "lean-r": "data", "lean-right": "data", "in-out": "data", "lean-l": "data", "lean-left": "data", "out-in": "data",
    doc: "document", document: "document", docs: "document", "lin-doc": "document", "tag-doc": "document",
    cyl: "database", cylinder: "database", database: "database", db: "database", "h-cyl": "database", "lin-cyl": "database",
    "fr-rect": "subprocess", "framed-rectangle": "subprocess", subproc: "subprocess", subprocess: "subprocess", subroutine: "subprocess",
    "curv-trap": "screen", "curved-trapezoid": "screen", display: "screen", browser: "screen", console: "screen",
    "win-pane": "modal", "window-pane": "modal", "internal-storage": "modal", cloud: "cloud", person: "person",
    delay: "delay", "half-rounded-rectangle": "delay",
    hex: "prepare", hexagon: "prepare", prepare: "prepare",
    circle: "circle", circ: "circle", "sm-circ": "circle", "f-circ": "circle", "dbl-circ": "circle", "framed-circle": "circle",
    "notch-rect": "sticky", card: "sticky", "notched-rectangle": "sticky",
    text: "text",
  };
  // [開き, 閉じ, 形]（長いものから試す）
  const BRACKETS = [
    ["(((", ")))", "circle"], ["([", "])", "terminal"], ["[[", "]]", "subprocess"], ["[(", ")]", "database"], ["((", "))", "circle"],
    ["{{", "}}", "prepare"], ["[/", "/]", "data"], ["[\\", "\\]", "data"], ["[/", "\\]", "process"], ["[\\", "/]", "process"],
    ["[", "]", "process"], ["(", ")", "process"], ["{", "}", "decision"], [">", "]", "process"],
  ];
  function cleanLabel(s) {
    let t = String(s).trim();
    if (/^".*"$/s.test(t)) t = t.slice(1, -1);
    if (/^`.*`$/s.test(t)) t = t.slice(1, -1);
    return t.replace(/<br\s*\/?>/gi, "\n").replace(/#quot;/g, '"').replace(/#lt;/g, "<").replace(/#gt;/g, ">").replace(/#amp;/g, "&").replace(/\\n/g, "\n").trim();
  }
  const ID_RE = /^[\p{L}\p{N}_][\p{L}\p{N}_\-.]*/u;
  function parseMermaid(src) {
    const lines = String(src || "").replace(/\r/g, "").split("\n");
    let dir = "TD", started = false;
    const nodes = new Map(), links = [], groups = [], stack = [];
    const touch = (id) => { if (!nodes.has(id)) nodes.set(id, { id, text: id, shape: "process", explicit: false }); return nodes.get(id); };
    const errors = [];
    // 1行を ; で分ける（"…" の中の ; は分けない）
    const stmts = [];
    lines.forEach((ln, i) => {
      let cur = "", q = false;
      for (const ch of ln) { if (ch === '"') q = !q; if (ch === ";" && !q) { stmts.push([cur, i + 1]); cur = ""; } else cur += ch; }
      stmts.push([cur, i + 1]);
    });
    for (let [raw, lineNo] of stmts) {
      let s = raw.replace(/%%.*$/, "").trim();
      if (!s) continue;
      if (!started) {
        const m = s.match(/^(flowchart|graph)\s*(TB|TD|BT|LR|RL)?\s*$/i);
        if (m) { started = true; const d = (m[2] || "TD").toUpperCase(); dir = d === "LR" || d === "RL" ? "LR" : "TD"; continue; }
        if (/^---/.test(s) || /^(title|config|---)/i.test(s)) continue;
        started = true; // 先頭の flowchart が無くても読む
      }
      if (/^(classDef|class|style|linkStyle|click|accTitle|accDescr|direction)\b/i.test(s)) continue;
      let m;
      if ((m = s.match(/^subgraph\s+(.*)$/i))) {
        let rest = m[1].trim(), id, label;
        const b = rest.match(/^([^\s\[]+)\s*\[(.*)\]\s*$/);
        if (b) { id = b[1]; label = cleanLabel(b[2]); } else { label = cleanLabel(rest); id = /^[\w-]+$/.test(rest) ? rest : "sg" + groups.length; }
        const g = { id, label, members: [] }; groups.push(g); stack.push(g);
        continue;
      }
      if (/^end$/i.test(s)) { stack.pop(); continue; }
      // ノード・矢印の並び： A --> B -->|x| C & D
      let pos = 0, prev = [], pendingEdge = null, ok = true;
      const take = (re) => { const mm = s.slice(pos).match(re); if (mm) pos += mm[0].length; return mm; };
      const ws = () => take(/^\s*/);
      const readNode = () => {
        ws();
        const mm = s.slice(pos).match(ID_RE); if (!mm) return null;
        let id = mm[0];
        // A-->B のように id のすぐ後ろに矢印が続くとき、id に - が食い込まないようにする
        const arrowIn = id.search(/-{2,}|-\.|={2,}/); if (arrowIn > 0) id = id.slice(0, arrowIn);
        pos += id.length;
        const n = touch(id);
        // 形と文字
        if (s.slice(pos).startsWith("@{")) {
          const end = s.indexOf("}", pos); const body = s.slice(pos + 2, end); pos = end + 1;
          const sh = body.match(/shape\s*:\s*([\w-]+)/), lb = body.match(/label\s*:\s*("(?:[^"\\]|\\.)*"|[^,}]+)/);
          if (sh && MM_ALIAS[sh[1]]) n.shape = MM_ALIAS[sh[1]];
          if (lb) n.text = cleanLabel(lb[1]);
          n.explicit = true;
        } else {
          for (const [o, c, shape] of BRACKETS) {
            if (!s.startsWith(o, pos)) continue;
            // 閉じ：引用符の中は飛ばす
            let i = pos + o.length, q = false, found = -1;
            for (; i < s.length; i++) { const ch = s[i]; if (ch === '"') q = !q; if (!q && s.startsWith(c, i)) { found = i; break; } }
            if (found < 0) continue;
            n.text = cleanLabel(s.slice(pos + o.length, found)); n.shape = shape; n.explicit = true;
            pos = found + c.length; break;
          }
        }
        take(/^:::[\w-]+/);
        if (stack.length) { const g = stack[stack.length - 1]; if (!g.members.includes(id)) g.members.push(id); }
        return id;
      };
      const readGroup = () => { const ids = []; for (;;) { const id = readNode(); if (!id) return ids.length ? ids : null; ids.push(id); ws(); if (!take(/^&/)) return ids; } };
      const readEdge = (): Dict => {
        ws();
        let mm;
        const mk = (left, body, head, label) => ({ both: !!left && !!head, arrow: !!head || !!left, dash: body.includes("."), thick: body.includes("="), label: label ? cleanLabel(label) : "" });
        if ((mm = take(/^(<)?--\s+(.+?)\s+-{2,}([>ox])?/))) return mk(mm[1], "--", mm[3], mm[2]);
        if ((mm = take(/^(<)?-\.\s+(.+?)\s+\.-+([>ox])?/))) return mk(mm[1], ".", mm[3], mm[2]);
        if ((mm = take(/^(<)?==\s+(.+?)\s+={2,}([>ox])?/))) return mk(mm[1], "=", mm[3], mm[2]);
        if ((mm = take(/^(<|[ox])?(-\.+-|-{2,}|={2,})([>ox])?(?:\|([^|]*)\|)?/))) return mk(mm[1] === "<" ? "<" : "", mm[2], mm[3], mm[4]);
        if ((mm = take(/^~~~+/))) return { invisible: true };
        return null;
      };
      // [id]@ の矢印の名前（e1@-->）は読み飛ばす
      prev = readGroup();
      if (!prev) { errors.push(`${lineNo} 行目を読めませんでした：${raw.trim().slice(0, 40)}`); continue; }
      for (;;) {
        ws(); if (pos >= s.length) break;
        take(/^[\w-]+@(?=[-=<.~])/);
        const e = readEdge(); if (!e) { ok = false; break; }
        const next = readGroup(); if (!next) { ok = false; break; }
        if (!e.invisible) for (const a of prev) for (const b of next) links.push({ a, b, ...e });
        prev = next;
      }
      if (!ok) errors.push(`${lineNo} 行目の途中から読めませんでした：${raw.trim().slice(0, 40)}`);
    }
    return { dir, nodes: [...nodes.values()], links, groups: groups.filter((g) => g.members.length), errors };
  }

  // ---- 段に分けて並べる（縦 TD・横 LR。レーンがあれば、レーンごとの帯に入れる） ----
  // graph: { nodes:[{id,w,h,lane?}], links:[{a,b}] }、opt: { dir, lanes:[id...] } → { pos: Map(id → {x,y}), lanes: [{id,y,h}|{id,x,w}] }
  function arrange(graph, opt: Dict = {}) {
    const dir = opt.dir === "LR" ? "LR" : "TD";
    const ids = graph.nodes.map((n) => n.id), byId = new Map<string, any>(graph.nodes.map((n) => [n.id, n]));
    const out = new Map<string, any[]>(ids.map((id) => [id, []])), inn = new Map<string, any[]>(ids.map((id) => [id, []]));
    const E = graph.links.filter((l) => byId.has(l.a) && byId.has(l.b) && l.a !== l.b);
    for (const l of E) { out.get(l.a).push(l.b); inn.get(l.b).push(l.a); }
    // 1) 輪になっている矢印を1本ずつ逆向きに見て、上から下への順を作る
    const state = new Map(), rev = new Set(), order = [];
    const visit = (v) => { state.set(v, 1); for (const w of out.get(v)) { if (state.get(w) === 1) rev.add(v + "\u0000" + w); else if (!state.get(w)) visit(w); } state.set(v, 2); order.push(v); };
    const roots = ids.filter((v) => !inn.get(v).length);
    for (const v of roots.concat(ids)) if (!state.get(v)) visit(v);
    const DE = E.filter((l) => !rev.has(l.a + "\u0000" + l.b)).map((l) => [l.a, l.b]).concat(E.filter((l) => rev.has(l.a + "\u0000" + l.b)).map((l) => [l.b, l.a]));
    const dOut = new Map<string, any[]>(ids.map((id) => [id, []])), dIn = new Map<string, any[]>(ids.map((id) => [id, []]));
    for (const [a, b] of DE) { dOut.get(a).push(b); dIn.get(b).push(a); }
    // 2) 段（いちばん長い道の長さ）
    const rank = new Map();
    for (const v of order.slice().reverse()) rank.set(v, Math.max(0, ...dIn.get(v).map((u) => (rank.has(u) ? rank.get(u) + 1 : 0))));
    // 段が飛ぶ矢印には、間に見えない点を入れて並び順を決める
    const layers = [];
    const put = (v, r) => { (layers[r] = layers[r] || []).push(v); };
    for (const v of ids) put(v, rank.get(v));
    const vAdj = new Map(), vRank = new Map(rank), vLane = new Map(ids.map((id) => [id, byId.get(id).lane ?? null]));
    const addAdj = (a, b) => { if (!vAdj.has(a)) vAdj.set(a, { up: [], down: [] }); if (!vAdj.has(b)) vAdj.set(b, { up: [], down: [] }); vAdj.get(a).down.push(b); vAdj.get(b).up.push(a); };
    let dn = 0;
    for (const [a, b] of DE) {
      let prev = a; const ra = rank.get(a), rb = rank.get(b);
      for (let r = ra + 1; r < rb; r++) { const d = "\u0001" + dn++; vRank.set(d, r); vLane.set(d, vLane.get(a)); put(d, r); addAdj(prev, d); prev = d; }
      addAdj(prev, b);
    }
    for (const v of ids) if (!vAdj.has(v)) vAdj.set(v, { up: [], down: [] });
    // 3) 段の中の並び：上下の段のつながりの平均で並べ直す（何回か上下に）
    const order0 = opt.lanes || opt.groupOrder || null; // レーン（帯）か、グループ（並び順だけ）
    const laneIdx = (v) => { const l = vLane.get(v); const k = order0 ? order0.indexOf(l) : -1; return k < 0 ? (order0 ? order0.length : 0) : k; };
    layers.forEach((L) => L.sort((a, b) => laneIdx(a) - laneIdx(b)));
    const posIn = new Map(); const reindex = () => layers.forEach((L) => L.forEach((v, i) => posIn.set(v, i)));
    reindex();
    for (let it = 0; it < 12; it++) {
      const down = it % 2 === 0, rng = down ? [...layers.keys()].slice(1) : [...layers.keys()].reverse().slice(1);
      for (const r of rng) {
        const L = layers[r]; if (!L) continue;
        const bc = new Map<string, number>(L.map((v) => { const nb = (down ? vAdj.get(v).up : vAdj.get(v).down).map((u) => posIn.get(u)).filter((x) => x != null); return [v, nb.length ? nb.reduce((s, x) => s + x, 0) / nb.length : posIn.get(v)]; }));
        L.sort((a, b) => laneIdx(a) - laneIdx(b) || bc.get(a) - bc.get(b));
        L.forEach((v, i) => posIn.set(v, i));
      }
    }
    // 4) 座標。TD は段＝縦（y）、段の中＝横（x）。LR は入れかえる
    const along = (v) => (byId.has(v) ? (dir === "TD" ? byId.get(v).h : byId.get(v).w) : 0); // 段の向きの大きさ
    const across = (v) => (byId.has(v) ? (dir === "TD" ? byId.get(v).w : byId.get(v).h) : 12);
    const GAP_L = opt.layerGap || (dir === "TD" ? 70 : 90), GAP_N = opt.nodeGap || (dir === "TD" ? 56 : 40);
    const lp = []; let acc = 0;
    layers.forEach((L, r) => { const m = Math.max(0, ...(L || []).map(along)); lp[r] = acc + m / 2; acc += m + GAP_L; });
    const c = new Map(); // 段の中の位置（中心）
    if (opt.lanes && opt.lanes.length) {
      // レーンごとの帯：段ごとにレーンの中で積む → レーンの高さは一番多い段に合わせる
      const nL = opt.lanes.length + 1, need = new Array(nL).fill(0);
      layers.forEach((L) => { const sum = new Array(nL).fill(0); (L || []).forEach((v) => { if (!byId.has(v)) return; const k = laneIdx(v); sum[k] += (sum[k] ? GAP_N : 0) + across(v); }); sum.forEach((s, k) => (need[k] = Math.max(need[k], s))); });
      const PADL = opt.lanePad || 36, laneBox = []; let top = 0;
      for (let k = 0; k < nL; k++) { if (k === nL - 1 && !need[k]) break; const h = Math.max(opt.laneMin || 150, need[k] + PADL * 2); laneBox.push({ k, top, h }); top += h; }
      layers.forEach((L) => {
        for (let k = 0; k < nL; k++) {
          const vs = (L || []).filter((v) => byId.has(v) && laneIdx(v) === k); if (!vs.length) continue;
          const box = laneBox.find((b) => b.k === k), tot = vs.reduce((s, v) => s + across(v), 0) + GAP_N * (vs.length - 1);
          let p = box.top + box.h / 2 - tot / 2; vs.forEach((v) => { c.set(v, p + across(v) / 2); p += across(v) + GAP_N; });
        }
        (L || []).forEach((v) => { if (!byId.has(v)) { const k = laneIdx(v), box = laneBox.find((b) => b.k === k) || laneBox[0]; c.set(v, box ? box.top + box.h / 2 : 0); } });
      });
      const lanesOut = laneBox.map((b) => ({ id: b.k < opt.lanes.length ? opt.lanes[b.k] : null, start: b.top, size: b.h }));
      return finish(lanesOut);
    }
    // 段の中：まず詰めて置き、つながる相手の真ん中へ寄せる（重ならないように）
    layers.forEach((L) => { let p = 0; (L || []).forEach((v) => { c.set(v, p + across(v) / 2); p += across(v) + GAP_N; }); });
    for (let it = 0; it < 24; it++) {
      const down = it % 2 === 0;
      const rs = down ? [...layers.keys()] : [...layers.keys()].reverse();
      for (const r of rs) {
        const L = layers[r]; if (!L || !L.length) continue;
        const want = L.map((v) => { const nb = vAdj.get(v).up.concat(vAdj.get(v).down).map((u) => c.get(u)).filter((x) => x != null); return nb.length ? nb.sort((a, b) => a - b)[Math.floor((nb.length - 1) / 2)] * 0.5 + nb.reduce((s, x) => s + x, 0) / nb.length * 0.5 : c.get(v); });
        L.forEach((v, i) => c.set(v, c.get(v) * 0.3 + want[i] * 0.7));
        // 重なりを直す（左から、右から）
        for (let i = 1; i < L.length; i++) { const min = c.get(L[i - 1]) + (across(L[i - 1]) + across(L[i])) / 2 + GAP_N * (byId.has(L[i]) && byId.has(L[i - 1]) ? 1 : 0.4); if (c.get(L[i]) < min) c.set(L[i], min); }
        for (let i = L.length - 2; i >= 0; i--) { const max = c.get(L[i + 1]) - (across(L[i + 1]) + across(L[i])) / 2 - GAP_N * (byId.has(L[i]) && byId.has(L[i + 1]) ? 1 : 0.4); if (c.get(L[i]) > max) c.set(L[i], max); }
      }
    }
    // 仕上げ：1本だけでつながる上下の図形を、まっすぐにそろえる（矢印がまっすぐになる）
    const fix = (L) => {
      for (let i = 1; i < L.length; i++) { const min = c.get(L[i - 1]) + (across(L[i - 1]) + across(L[i])) / 2 + GAP_N * (byId.has(L[i]) && byId.has(L[i - 1]) ? 1 : 0.4); if (c.get(L[i]) < min) c.set(L[i], min); }
      for (let i = L.length - 2; i >= 0; i--) { const max = c.get(L[i + 1]) - (across(L[i + 1]) + across(L[i])) / 2 - GAP_N * (byId.has(L[i]) && byId.has(L[i + 1]) ? 1 : 0.4); if (c.get(L[i]) > max) c.set(L[i], max); }
    };
    for (let pass = 0; pass < 5; pass++) {
      const down = pass % 2 === 0, rs = down ? [...layers.keys()] : [...layers.keys()].reverse();
      for (const r of rs) {
        const L = layers[r]; if (!L || !L.length) continue;
        for (const v of L) {
          const nb = down ? vAdj.get(v).up : vAdj.get(v).down; if (nb.length !== 1) continue;
          const u = nb[0], sib = (down ? vAdj.get(u).down : vAdj.get(u).up).slice().sort((a, b) => c.get(a) - c.get(b));
          if (sib[Math.floor((sib.length - 1) / 2)] === v || sib.length === 1) c.set(v, c.get(u));
        }
        fix(L);
      }
    }
    return finish(null);
    function finish(lanesOut) {
      const pos = new Map();
      let minC = Infinity; for (const v of ids) minC = Math.min(minC, c.get(v) - across(v) / 2);
      if (lanesOut) minC = 0;
      for (const v of ids) {
        const n = byId.get(v), a = lp[rank.get(v)], b = c.get(v) - minC;
        pos.set(v, dir === "TD" ? { x: Math.round(b - n.w / 2), y: Math.round(a - n.h / 2) } : { x: Math.round(a - n.w / 2), y: Math.round(b - n.h / 2) });
      }
      return { pos, lanes: lanesOut, extent: acc - GAP_L };
    }
  }

  // Mermaid（または同じ形の graph）から、保存する形の図を作る
  function layout(graph, opt: Dict = {}) {
    const dir = (opt.dir || graph.dir) === "LR" ? "LR" : "TD";
    const ox = opt.x || 0, oy = opt.y || 0;
    const nodes: Dict = {}, links = {}, frames = {};
    const nid = new Map();
    const sizes = graph.nodes.map((n) => {
      const shape = SHAPES[n.shape] ? n.shape : "process";
      const { w, h } = fitSize(shape, n.text, null, null, {});
      return { id: n.id, w, h, shape, text: n.text };
    });
    // subgraph はレーンにする（TD なら縦の列、LR なら横の行）。どのレーンにも入らない図形は「そのほか」のレーン
    const hasG = !!(graph.groups && graph.groups.length);
    const laneOf = new Map(); if (hasG) for (const g of graph.groups) for (const m of g.members) if (!laneOf.has(m)) laneOf.set(m, g.id);
    const res = arrange({ nodes: sizes.map((s) => ({ ...s, lane: hasG ? laneOf.get(s.id) ?? null : null })), links: graph.links }, { dir, lanes: hasG ? graph.groups.map((g) => g.id) : null, laneMin: dir === "TD" ? 220 : 150 });
    const HEAD = 44, PAD = 32; // レーンの名前の帯の太さ、帯の内側の余白
    const sx = hasG && dir === "LR" ? HEAD + PAD : 0, sy = hasG && dir === "TD" ? HEAD + PAD : 0;
    sizes.forEach((s, i) => {
      const id = opt.idFor ? opt.idFor("n") : "n" + (i + 1).toString(36) + Math.random().toString(36).slice(2, 6);
      nid.set(s.id, id);
      const p = res.pos.get(s.id);
      nodes[id] = { shape: s.shape, text: s.text, x: ox + p.x + sx, y: oy + p.y + sy, w: s.w, h: s.h, color: SHAPES[s.shape].color };
    });
    graph.links.forEach((l, i) => {
      const a = nid.get(l.a), b = nid.get(l.b); if (!a || !b) return;
      const id = opt.idFor ? opt.idFor("l") : "l" + (i + 1).toString(36) + Math.random().toString(36).slice(2, 6);
      const d: Dict = { a: { t: a }, b: { t: b } };
      if (l.label) d.label = l.label;
      if (l.dash) d.dash = true;
      if (l.thick) d.bold = true;
      d.arrow = l.both ? "both" : l.arrow === false ? "none" : "end";
      links[id] = d;
    });
    if (hasG && res.lanes) {
      const xs = Object.values(nodes);
      const colors = ["blue", "green", "orange", "purple", "teal", "red", "yellow", "gray"];
      const len = dir === "TD" ? Math.max(...xs.map((n) => n.y + n.h)) - oy + PAD : Math.max(...xs.map((n) => n.x + n.w)) - ox + PAD;
      res.lanes.forEach((L, i) => {
        const g = graph.groups.find((x) => x.id === L.id);
        const id = opt.idFor ? opt.idFor("f") : "f" + i + Math.random().toString(36).slice(2, 6);
        const base = { kind: "lane", label: g ? g.label : "そのほか", color: colors[i % colors.length] };
        frames[id] = dir === "TD" ? { ...base, dir: "v", x: ox + L.start, y: oy, w: L.size, h: len } : { ...base, dir: "h", x: ox, y: oy + L.start, w: len, h: L.size };
      });
    }
    return { nodes, links, frames, dir };
  }

  // ---- Mermaid に書き出す ----
  function toMermaid(board, opt: Dict = {}) {
    const nodes = Object.fromEntries(Object.entries(board.nodes || {}).filter(([, n]) => n && n.shape !== "icon")), links = board.links || {}, frames = board.frames || {}; // アイコンは Mermaid に入れない
    const dir = opt.dir || "TD";
    const ids = new Map(); let k = 0;
    for (const id of Object.keys(nodes)) ids.set(id, "n" + ++k);
    const q = (s) => '"' + String(s || "").replace(/&/g, "#amp;").replace(/"/g, "#quot;").replace(/</g, "#lt;").replace(/>/g, "#gt;").replace(/\n/g, "<br>") + '"';
    const nodeStr = (id) => {
      const n = nodes[id], sh = SHAPES[n.shape] || SHAPES.process, mid = ids.get(id);
      if (n.shape === "image") return `${mid}[${q("画像" + (n.name ? "：" + n.name : ""))}]`;
      if (Array.isArray(sh.mm)) return `${mid}${sh.mm[0]}${q(n.text)}${sh.mm[1]}`;
      return `${mid}@{ shape: ${sh.mm}, label: ${q(n.text)} }`;
    };
    const inside = (n, f) => { const cx = n.x + n.w / 2, cy = n.y + n.h / 2; return cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h; };
    const out = [`flowchart ${dir}`], done = new Set();
    const fs = Object.entries(frames).sort((a, b) => a[1].y - b[1].y || a[1].x - b[1].x);
    fs.forEach(([fid, f], i) => {
      const ms = Object.keys(nodes).filter((id) => !done.has(id) && inside(nodes[id], f));
      if (!ms.length) return;
      out.push(`  subgraph s${i + 1}[${q(f.label || (f.kind === "lane" ? "レーン" : "グループ"))}]`);
      for (const id of ms.sort((a, b) => nodes[a].y - nodes[b].y || nodes[a].x - nodes[b].x)) { out.push("    " + nodeStr(id)); done.add(id); }
      out.push("  end");
    });
    for (const id of Object.keys(nodes).sort((a, b) => nodes[a].y - nodes[b].y || nodes[a].x - nodes[b].x)) if (!done.has(id)) out.push("  " + nodeStr(id));
    for (const l of Object.values(links)) {
      const a = ids.get(l.a && l.a.t), b = ids.get(l.b && l.b.t); if (!a || !b) continue;
      const body = l.dash ? "-.-" : l.bold ? "===" : "---";
      let op = l.arrow === "none" ? body : (l.arrow === "both" ? "<" : "") + (l.dash ? "-.->" : l.bold ? "==>" : "-->");
      if (l.arrow === "both" && !l.dash && !l.bold) op = "<-->";
      if (l.arrow === "both" && l.dash) op = "<-.->";
      if (l.arrow === "both" && l.bold) op = "<==>";
      out.push(`  ${a} ${op}${l.label ? "|" + q(l.label) + "|" : ""} ${b}`);
    }
    return out.join("\n") + "\n";
  }

  // ---- 付箋の色（付箋ボード・フローチャートの付箋で使う。色の名前は THEMES と同じ） ----
  const STICKY = {
    yellow: { fill: "#fff3a8", ink: "#4d3d00" }, orange: { fill: "#ffd9b0", ink: "#6b3500" }, red: { fill: "#ffd0dc", ink: "#7a1730" },
    purple: { fill: "#e5d8ff", ink: "#3f2481" }, blue: { fill: "#d3e6ff", ink: "#173f7a" }, green: { fill: "#cdf1d7", ink: "#0f5530" },
    teal: { fill: "#c7eeee", ink: "#0b4f50" }, gray: { fill: "#e9e9e4", ink: "#33332f" }, white: { fill: "#ffffff", ink: "#1a1a1a" },
  };

  // ---- 付箋ボードのテンプレート（縦のレーン、または4つの箱） ----
  const TEMPLATES = {
    kpt:    { name: "KPT", desc: "続けること・困ったこと・次に試すこと", lanes: [["Keep（続けること）", "green"], ["Problem（困ったこと）", "red"], ["Try（次に試すこと）", "blue"]] },
    retro:  { name: "ふりかえり", desc: "よかったこと・もやもや・次にやること", lanes: [["よかったこと", "green"], ["もやもや・困ったこと", "orange"], ["次にやること", "blue"]] },
    fourl:  { name: "4L", desc: "よかった・学んだ・足りなかった・ほしかった", lanes: [["Liked（よかった）", "green"], ["Learned（学んだ）", "blue"], ["Lacked（足りなかった）", "orange"], ["Longed for（ほしかった）", "purple"]] },
    ssc:    { name: "Start / Stop / Continue", desc: "始めること・やめること・続けること", lanes: [["Start（始める）", "blue"], ["Stop（やめる）", "red"], ["Continue（続ける）", "green"]] },
    idea:   { name: "アイデア出し", desc: "問い・アイデア・まとめ", lanes: [["問い・テーマ", "purple"], ["アイデア", "yellow"], ["まとめ・次の一歩", "green"]] },
    matrix: { name: "優先度（急ぎ×大事）", desc: "4つの箱に付箋を分ける", grid: [["すぐやる（急ぎ・大事）", "red"], ["計画してやる（大事）", "blue"], ["短く済ませる・任せる（急ぎ）", "orange"], ["やらない", "gray"]] },
  };
  // テンプレートの枠を作る（x, y が左上）。戻り値は { 枠の id: 枠の中身 }
  function template(key, x0 = 0, y0 = 0, idFor) {
    const t = TEMPLATES[key]; if (!t) return {};
    const id = idFor || ((p) => p + Math.random().toString(36).slice(2, 9));
    const out = {};
    if (t.lanes) t.lanes.forEach(([label, color], i) => { out[id("f")] = { kind: "lane", dir: "v", label, color, x: x0 + i * 400, y: y0, w: 400, h: 720 }; });
    if (t.grid) t.grid.forEach(([label, color], i) => { out[id("f")] = { kind: "group", label, color, x: x0 + (i % 2) * 520, y: y0 + Math.floor(i / 2) * 400, w: 480, h: 360 }; });
    return out;
  }

  // ---- 画面遷移図：Mermaid の四角（処理）を画面にする／画面ID を上から・左から振る（from 番から） ----
  function asScreens(g) { for (const n of g.nodes) if (n.shape === "process" || n.shape === "subprocess") n.shape = "screen"; return g; }
  function codeScreens(nodes, from = 1, pre = "S") {
    Object.values(nodes).filter((n) => (n.shape === "screen" || n.shape === "modal") && !n.code).sort((a, b) => Math.round(a.y / 60) - Math.round(b.y / 60) || a.x - b.x).forEach((n, i) => (n.code = pre + "-" + String(from + i).padStart(2, "0")));
    return nodes;
  }

  root.FlowKit = { THEMES, SHAPES, SHAPE_KEYS, STICKY, TEMPLATES, template, asScreens, codeScreens, textWidth, wrap, innerBox, fitSize, LINE_H, parseMermaid, arrange, layout, toMermaid };
})(typeof window !== "undefined" ? window : globalThis as any);

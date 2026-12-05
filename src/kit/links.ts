// 図どうしのリンク：表・図形・カードに「ほかの図（とその中の表・図形・カード）」へのリンクを付ける・たどる
//   付けたリンクは、その物の refs に入れる：[{ b: 図の id, t?: 中の物の id, n?: 物の名前（付けたとき）, bn?: 図の名前（付けたとき）, k?: 図の種類 }]
//   ErLinks.boards()           図の一覧 [{ id, name, type }]
//   ErLinks.items(id, type)    図の中の物 [{ id, label, sub }]（ER図は表、フローチャート系は図形、カンバンはカード）
//   ErLinks.go(b, t)           その図を開いて、その物を選ぶ
//   ErLinks.pick()             リンク先を選ぶ画面 → { b, t, n, bn, k } か null
//   ErLinks.listHtml(refs, canWrite) / ErLinks.wire(box, refs, onChange)   右の欄に出す一覧と、その操作
//   アプリ（Cloudflare）では /api/boards と /api/b/<id>/export を使い、別の図は /b/<id>#go-<物の id> で開く。
//   アーティファクトでは、ページの部品（window.__boards・__boardItems・__goto・__boardHere。tools/artifact_flows.js）を使う
(function () {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const AS = new URLSearchParams(location.search).get("as");
  const withAs = (u) => (AS ? u + (u.includes("?") ? "&" : "?") + "as=" + encodeURIComponent(AS) : u);
  const KIND = {
    er: { name: "ER図", fg: "#2a6466", bg: "#e3f1f1", icon: '<rect x="1" y="2" width="6" height="8" rx="1.2"/><rect x="9" y="6" width="6" height="8" rx="1.2"/><path d="M7 6h2"/>' },
    flow: { name: "フローチャート", fg: "#7a5600", bg: "#fff1c7", icon: '<rect x="1" y="1.5" width="6" height="4" rx="1.2"/><path d="M12 10.5 14.5 13 12 15.5 9.5 13z"/><path d="M4 5.5v3.5h8v1.5"/>' },
    board: { name: "付箋ボード", fg: "#8c1f45", bg: "#ffe3ec", icon: '<rect x="1.2" y="1.2" width="8.6" height="8.6" rx="1"/><path d="M6 6h8.8v6l-2.8 2.8H6z"/>' },
    screen: { name: "画面遷移図", fg: "#1c3f8c", bg: "#e3edff", icon: '<rect x="1" y="1.5" width="8" height="6.5" rx="1.2"/><rect x="10.5" y="7.5" width="4.5" height="7.5" rx="1.2"/><path d="M5 8v3.8h3.6"/>' },
    kanban: { name: "カンバン", fg: "#17603f", bg: "#dff4e8", icon: '<rect x="1" y="1.5" width="4" height="13" rx="1.2"/><rect x="6" y="1.5" width="4" height="9" rx="1.2"/><rect x="11" y="1.5" width="4" height="6" rx="1.2"/>' },
  };
  const kindIcon = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true">${(KIND[k] || KIND.flow).icon}</svg>`;
  const SHAPE_NAME = { terminal: "開始・終了", process: "処理", decision: "分岐", data: "入力・出力", document: "書類・帳票", database: "データベース", subprocess: "定義済み処理", screen: "画面", delay: "待ち・時間", prepare: "準備", circle: "結合子", sticky: "付箋", text: "テキスト" };

  // ---- いまの図 ----
  const here = () => (window.__boardHere ? window.__boardHere() : (location.pathname.match(/^\/b\/([A-Za-z0-9_-]+)/) || [])[1] || null);

  // ---- 図の一覧と中身 ----
  let boardsCache = null, boardsAt = 0;
  async function boards() {
    if (window.__boards) return window.__boards();
    if (boardsCache && Date.now() - boardsAt < 15000) return boardsCache;
    const r = await fetch(withAs("/api/boards")); if (!r.ok) throw new Error(await r.text());
    boardsCache = (await r.json()).map((b) => ({ id: b.id, name: b.name, type: b.type || "er" })); boardsAt = Date.now();
    return boardsCache;
  }
  const famOf = (t) => (t === "er" ? "er" : t === "kanban" ? "kanban" : "flow");
  // 図の中身（保存の形のまま）から、選べる物の一覧を作る
  function itemsFrom(type, data) {
    const fam = famOf(type), out = [];
    if (fam === "er") for (const [id, t] of Object.entries(data.tables || {})) { if (t && typeof t.name === "string") out.push({ id, label: t.name, sub: t.label || "", y: t.y || 0, x: t.x || 0 }); }
    else if (fam === "kanban") {
      const cols = data.cols || {};
      for (const [id, c] of Object.entries(data.cards || {})) if (c && typeof c.title === "string") { const col = cols[c.col]; out.push({ id, label: c.title, sub: col ? col.name : "", y: (col ? col.order : 0) * 1e4 + (c.order || 0), x: 0 }); }
    } else for (const [id, n] of Object.entries(data.nodes || {})) {
      if (!n || typeof n.shape !== "string") continue;
      const t = String(n.text || "").split("\n")[0].trim();
      out.push({ id, label: (n.code ? n.code + " " : "") + (t || SHAPE_NAME[n.shape] || "図形"), sub: SHAPE_NAME[n.shape] || "", y: n.y || 0, x: n.x || 0 });
    }
    return out.sort((a, b) => (fam === "flow" ? Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x : fam === "kanban" ? a.y - b.y : a.label.localeCompare(b.label, "ja")));
  }
  async function items(id, type) {
    if (window.__boardItems) return itemsFrom(type, await window.__boardItems(id, type));
    const r = await fetch(withAs("/api/b/" + id + "/export")); if (!r.ok) throw new Error(await r.text());
    return itemsFrom(type, await r.json());
  }
  function go(b, t) {
    if (window.__goto) return window.__goto(b, t);
    if (b === here()) { if (t && window.__focusHere) window.__focusHere(t); return; }
    location.href = withAs("/b/" + encodeURIComponent(b)) + (t ? "#go-" + encodeURIComponent(t) : "");
  }
  // アプリ：/b/<id>#go-<物の id> で開いたとき、その物の id（1回だけ。読んだらアドレスから消す）
  function takeGo() {
    const m = location.hash.match(/^#go-([A-Za-z0-9_.-]+)$/); if (!m) return null;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
    return decodeURIComponent(m[1]);
  }

  // ---- 右の欄の一覧 ----
  const CSS = `
.erl-list { display: grid; gap: 4px; margin: 2px 0 0; padding: 0; list-style: none; }
.erl-list li { display: flex; align-items: center; gap: 6px; }
.erl-go { flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; border: 1px solid #e6e6e1; background: #fff; border-radius: 8px; padding: 5px 8px; font: inherit; font-size: 12.5px; cursor: pointer; color: #1a1a1a; text-align: left; }
.erl-go:hover { border-color: #b9c9ee; background: #f5f8ff; }
.erl-go .ic { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 5px; flex: none; }
.erl-go .ic svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linejoin: round; }
.erl-go .tx { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.erl-go .tx small { color: #6b6b66; margin-left: 4px; }
.erl-go.gone { color: #8a8a83; }
.erl-del { border: 0; background: none; color: #8a8a83; cursor: pointer; font-size: 15px; padding: 2px 4px; border-radius: 5px; }
.erl-del:hover { color: #c0392b; background: #fbeceb; }
.erl-add { margin-top: 6px; border: 1px dashed #c9c9c4; background: none; border-radius: 8px; padding: 5px 10px; font: inherit; font-size: 12px; cursor: pointer; color: #2f5fd0; }
.erl-add:hover { border-color: #2f5fd0; background: #f5f8ff; }`;
  function styleInto(root?: Document | ShadowRoot | HTMLElement) {
    const host = !root || root === document ? document.head : root;
    if (host.querySelector && host.querySelector<HTMLElement>("style[data-erl]")) return;
    const st = document.createElement("style"); st.dataset.erl = "1"; st.textContent = CSS; host.appendChild(st);
  }
  const liveName = new Map(); // 図の id → 今の名前（一覧を引けたら）
  let liveReady = false;
  function refreshNames(after) { boards().then((list) => { liveName.clear(); for (const b of list) liveName.set(b.id, b); liveReady = true; if (after) after(); }).catch(() => {}); }
  const valid = (r) => r && typeof r.b === "string" && r.b.length <= 80 && (r.t == null || typeof r.t === "string");
  const clean = (refs) => (Array.isArray(refs) ? refs.filter(valid).slice(0, 30) : []);
  function listHtml(refs, canWrite) {
    const list = clean(refs);
    return `<ul class="erl-list">${list.map((r, i) => {
      const live = liveName.get(r.b), gone = liveReady && !live, k = (live && live.type) || r.k || "flow", meta = KIND[k] || KIND.flow;
      const bn = live ? live.name : r.bn || "図";
      return `<li><button type="button" class="erl-go${gone ? " gone" : ""}" data-erl-go="${i}" title="${esc(gone ? "この図は見つかりません（消えたかもしれません）" : "開く：" + bn + (r.n ? " › " + r.n : ""))}"><span class="ic" style="background:${meta.bg};color:${meta.fg}">${kindIcon(k)}</span><span class="tx">${esc(bn)}${r.b === here() ? "（この図）" : ""}${r.n ? `<small>› ${esc(r.n)}</small>` : r.t ? "" : `<small>（図ぜんたい）</small>`}</span></button>${canWrite ? `<button type="button" class="erl-del" data-erl-del="${i}" title="リンクを外す" aria-label="リンクを外す">×</button>` : ""}</li>`;
    }).join("")}</ul>${list.length ? "" : `<p style="margin:2px 0 0;font-size:11.5px;color:#6b6b66">ほかの図（とその中の表・図形・カード）へのリンクを付けられます。</p>`}${canWrite ? `<button type="button" class="erl-add" data-erl-add="1">＋ ほかの図へのリンクを足す</button>` : ""}`;
  }
  // box の中のボタンをつなぐ。onChange(新しい refs) で保存してもらう。rerender は名前が分かったときの描き直し
  function wire(box: HTMLElement, refs, onChange, rerender?) {
    if (!box) return;
    const list = clean(refs);
    if (!liveReady) refreshNames(rerender);
    box.querySelectorAll<HTMLElement>("[data-erl-go]").forEach((b) => (b.onclick = () => { const r = list[+b.dataset.erlGo]; if (r) go(r.b, r.t); }));
    box.querySelectorAll<HTMLElement>("[data-erl-del]").forEach((b) => (b.onclick = () => { const i = +b.dataset.erlDel; onChange(list.filter((_, j) => j !== i)); }));
    const add = box.querySelector<HTMLElement>("[data-erl-add]");
    if (add) add.onclick = async () => { const r = await pick(); if (r && !list.some((x) => x.b === r.b && (x.t || "") === (r.t || ""))) onChange([...list, r]); };
  }

  // ---- リンク先を選ぶ画面（ページの上に重ねる。アーティファクトでも Shadow DOM の外に出す） ----
  const PCSS = `
.erl-modal { position: fixed; inset: 0; z-index: 90; background: rgba(30,32,36,.38); display: grid; place-items: center; padding: 20px; font-family: "Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif; }
.erl-box { background: #fff; border-radius: 14px; width: min(480px, 100%); max-height: min(620px, 92vh); display: flex; flex-direction: column; box-shadow: 0 18px 60px rgba(0,0,0,.25); color: #1a1a1a; overflow: hidden; }
.erl-top { display: flex; align-items: center; gap: 8px; padding: 14px 16px 6px; }
.erl-top b { font-size: 15px; flex: 1; }
.erl-top button { border: 0; background: none; font-size: 20px; line-height: 1; cursor: pointer; color: #6b6b66; padding: 2px 6px; border-radius: 6px; }
.erl-top button:hover { background: #f0f0ec; color: #1a1a1a; }
.erl-crumb { padding: 0 16px; font-size: 12px; color: #6b6b66; display: flex; align-items: center; gap: 6px; min-height: 20px; }
.erl-crumb button { border: 0; background: none; color: #2f5fd0; cursor: pointer; font: inherit; font-size: 12px; padding: 0; }
.erl-q { margin: 8px 16px; font: inherit; font-size: 13.5px; border: 1px solid #cfcfc9; border-radius: 8px; padding: 7px 10px; }
.erl-q:focus { outline: 2px solid #2f5fd0; outline-offset: 0; border-color: #2f5fd0; }
.erl-rows { overflow: auto; padding: 0 10px 12px; display: grid; gap: 2px; }
.erl-row { display: flex; align-items: center; gap: 10px; border: 0; background: none; border-radius: 8px; padding: 7px 8px; font: inherit; font-size: 13px; cursor: pointer; color: #1a1a1a; text-align: left; width: 100%; }
.erl-row:hover, .erl-row.cur { background: #eef3ff; }
.erl-row .ic { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; flex: none; }
.erl-row .ic svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linejoin: round; }
.erl-row .tx { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.erl-row small { color: #6b6b66; font-size: 11.5px; white-space: nowrap; }
.erl-row.whole { color: #2f5fd0; font-weight: 700; }
.erl-msg { padding: 8px 18px 14px; font-size: 12.5px; color: #6b6b66; }`;
  let pcssDone = false;
  function pick(): Promise<any> {
    if (!pcssDone) { const st = document.createElement("style"); st.textContent = PCSS; document.head.appendChild(st); pcssDone = true; }
    return new Promise((resolve) => {
      const back = document.activeElement as HTMLElement;
      const m = document.createElement("div"); m.className = "erl-modal";
      m.innerHTML = `<div class="erl-box" role="dialog" aria-modal="true" aria-labelledby="erl-h"><div class="erl-top"><b id="erl-h">ほかの図へのリンクを足す</b><button type="button" class="erl-x" aria-label="閉じる">×</button></div><div class="erl-crumb"></div><input class="erl-q" type="search" placeholder="探す" aria-label="探す"><div class="erl-rows" role="listbox"></div><div class="erl-msg" hidden></div></div>`;
      document.body.appendChild(m);
      const q = m.querySelector<HTMLInputElement>(".erl-q"), rows = m.querySelector<HTMLElement>(".erl-rows"), crumb = m.querySelector<HTMLElement>(".erl-crumb"), msg = m.querySelector<HTMLElement>(".erl-msg");
      let step = "board", bl = [], board = null, its = [], cur = 0, shown = [];
      // 開いている間は、キーを下の画面に渡さない（Esc で閉じる。フォーカスが画面の外にあっても）
      const onKey = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); done(null); } else if (!m.contains(ev.target)) ev.stopPropagation(); };
      document.addEventListener("keydown", onKey, true);
      const done = (v) => { document.removeEventListener("keydown", onKey, true); m.remove(); try { if (back && back.focus) back.focus(); } catch (_) {} resolve(v); };
      const say = (t) => { msg.hidden = !t; msg.textContent = t || ""; };
      function draw() {
        const s = q.value.trim().toLowerCase();
        if (step === "board") {
          crumb.innerHTML = "リンク先の図を選んでください";
          shown = bl.filter((b) => !s || b.name.toLowerCase().includes(s)).map((b) => ({ b }));
          rows.innerHTML = shown.map((x, i) => { const k = KIND[x.b.type] || KIND.flow; return `<button type="button" class="erl-row${i === cur ? " cur" : ""}" data-i="${i}" role="option"><span class="ic" style="background:${k.bg};color:${k.fg}">${kindIcon(x.b.type)}</span><span class="tx">${esc(x.b.name)}${x.b.id === here() ? "（この図）" : ""}</span><small>${esc(k.name)}</small></button>`; }).join("");
          say(bl.length ? (shown.length ? "" : "見つかりません") : "");
        } else {
          crumb.innerHTML = `<button type="button" class="erl-back">‹ 図を選び直す</button><span>${esc(board.name)} の中から選ぶ</span>`;
          crumb.querySelector<HTMLElement>(".erl-back").onclick = () => { step = "board"; q.value = ""; cur = 0; draw(); q.focus(); };
          shown = [{ whole: true }, ...its.filter((it) => !s || (it.label + " " + it.sub).toLowerCase().includes(s)).map((it) => ({ it }))];
          rows.innerHTML = shown.map((x, i) => x.whole ? `<button type="button" class="erl-row whole${i === cur ? " cur" : ""}" data-i="${i}" role="option"><span class="tx">図ぜんたいへのリンク</span></button>` : `<button type="button" class="erl-row${i === cur ? " cur" : ""}" data-i="${i}" role="option"><span class="tx">${esc(x.it.label)}</span><small>${esc(x.it.sub)}</small></button>`).join("");
          say(its.length ? "" : "この図にはまだ何もありません（図ぜんたいへのリンクは付けられます）");
        }
        const c = rows.querySelector<HTMLElement>(".cur"); if (c) c.scrollIntoView({ block: "nearest" });
      }
      async function choose(i) {
        const x = shown[i]; if (!x) return;
        if (step === "board") {
          board = x.b; step = "item"; q.value = ""; cur = 0; its = []; draw(); say("読み込み中…");
          try { its = await items(board.id, board.type); } catch (e: any) { say("読み込めませんでした：" + (e && e.message ? e.message : e)); return; }
          draw(); q.focus(); return;
        }
        if (x.whole) return done({ b: board.id, bn: board.name, k: board.type });
        done({ b: board.id, t: x.it.id, n: x.it.label.slice(0, 80), bn: board.name, k: board.type });
      }
      rows.addEventListener("click", (ev) => { const b = (ev.target as Element).closest<HTMLElement>("[data-i]"); if (b) choose(+b.dataset.i); });
      q.addEventListener("input", () => { cur = 0; draw(); });
      m.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "ArrowDown") { ev.preventDefault(); cur = Math.min(shown.length - 1, cur + 1); draw(); }
        else if (ev.key === "ArrowUp") { ev.preventDefault(); cur = Math.max(0, cur - 1); draw(); }
        else if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); choose(cur); }
      });
      m.addEventListener("pointerdown", (ev) => { if (ev.target === m) done(null); });
      m.querySelector<HTMLElement>(".erl-x").onclick = () => done(null);
      say("読み込み中…"); draw(); q.focus();
      boards().then((list) => { bl = list; liveName.clear(); for (const b of list) liveName.set(b.id, b); liveReady = true; draw(); }).catch((e) => say("図の一覧を読めませんでした：" + (e && e.message ? e.message : e)));
    });
  }
  window.ErLinks = { KIND, kindIcon, here, boards, items, itemsFrom, go, takeGo, pick, listHtml, wire, styleInto, clean, refreshNames };
})();

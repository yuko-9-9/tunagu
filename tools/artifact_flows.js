/* ---------- アーティファクト：ER図と同じページに、ほかの図（自由ボード・フローチャート・付箋ボード・画面遷移図・カンバン）を入れる ----------
   上に「図の切りかえ」のタブ（⌂ 一覧／ER図／各図／＋ 新しい図）。一覧はカードで図を並べる（開く・名前・複製・バックアップ・消す）。
   ER図はこのページの元の画面、ほかは Shadow DOM の中の画面（フローチャート系は src/screens/flow/flow.*.js、カンバンは src/screens/kanban/kanban.js。入れ物は tools/artifact_host.js）。
   保存先：flows（図の一覧。{ name, at, kind }。kind は free・flow・board・screen・kanban）、
           flows/<id>/nodes・links・frames・meta・comments・reactions・votes・members・cols・cards（図ごとの中身）、
           flows/<id>/history・histv/<版>/z（変更の履歴。ER図はページの直下の history・histv）
           自分だけの図（非公開）は data/users/<自分の id>/<id>（一覧の1行）と data/users/<自分の id>/<id>/<入れ物>（中身）。
           data/users/<id>/ はその人しか読めない場所（アーティファクトの決まり）なので、ほかの人には一覧にも出ない
   アドレス：#home（一覧）・#er・#flow-<id>。window.__homeFirst なら、アドレスがないとき一覧から */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const IC = (n, c) => (window.UIKit ? window.UIKit.icon(n, c) : "");
  const host = $("flow-host"), khost = $("kanban-host");
  const bar = document.createElement("nav"), home = document.createElement("div"), pop = document.createElement("div"), modal = document.createElement("div");
  bar.id = "views"; bar.setAttribute("aria-label", "図の切りかえ");
  home.id = "home-view"; home.hidden = true;
  pop.id = "views-pop"; pop.className = "views-pop"; pop.hidden = true;
  modal.id = "views-modal"; modal.hidden = true;
  document.body.insertBefore(bar, document.body.firstChild);
  bar.after(home);
  document.body.appendChild(pop); document.body.appendChild(modal);
  const erParts = [...document.querySelectorAll("body > header, body > main")];
  // 使い方（絵つき。src/kit/help.ts）：今出ている図の種類のカードと「どの図でも共通」。ボタンは上の帯の右はし
  if (window.HelpKit) window.HelpKit.setup({ env: "artifact", auto: true, seenKeys: ["er-help-seen"],
    kind: () => (window.__view === "er" ? "er" : window.__view === "kanban" ? "kanban" : window.__view === "flow" ? window.__flowKind || "flow" : null) });
  const SUBS = ["nodes", "links", "frames", "meta", "comments", "reactions", "votes", "members", "cols", "cards", "tables", "edges", "notes", "history"]; // tables・edges・notes はあとから作った ER図
  // 図の種類（er は このページの ER図。作れるのは er 以外）
  const KINDS = window.UIKit.KINDS; // 名前・アイコン・色（src/kit/ui-kit.ts）
  const NEW_KINDS = ["free", "er", "flow", "board", "screen", "kanban"]; // ER図もいくつでも作れる（ページの ER図は1枚目）
  const kindOf = (f) => (f && KINDS[f.kind] ? f.kind : "flow");
  // mainGone：最初の ER図（ページの直下）を一覧・タブに出さない（保存先の pageopts/er に { hidden: true }。中身は消さずに残す。戻すときはその文書を消す）
  let mainGone = false, loadedP = false;
  let raw = null, uid = null, shared = new Map(), mine = new Map(), loadedS = false, loadedM = false, canWrite = false, flows = new Map(), cur = null, renaming = null, popFor = null, delArm = null, loadedOnce = false;
  let homeQ = "", homeKind = "", homeFav = false, newKind = "free";
  // お気に入り・先頭に固定（人ごと。data/users/<自分>/marks に { fav: { 図: 1 }, pin: { 図: 固定した時刻 } }。自分しか読めない場所）
  let marks = { fav: {}, pin: {} }, markQ = Promise.resolve();
  const marksOn = () => !!(raw && uid && canWrite && loadedM);
  const isFav = (id) => marksOn() && !!marks.fav[id], pinAt = (id) => (marksOn() && marks.pin[id]) || "";
  const pinFirst = (arr, idOf) => arr.map((x, i) => [x, i]).sort((a, b) => { const pa = pinAt(idOf(a[0])), pb = pinAt(idOf(b[0])); return (pa ? 0 : 1) - (pb ? 0 : 1) || (pa && pb ? String(pa).localeCompare(String(pb)) : 0) || a[1] - b[1]; }).map((x) => x[0]);
  const fresh = new Set(); // 作った直後で、まだ保存先から届いていない図
  // その図の中身の場所・一覧の1行の場所（非公開なら自分だけの場所）
  const privBase = (id) => `data/users/${uid}/${id}`;
  const B = (id) => ((flows.get(id) || {}).priv ? privBase(id) : `flows/${id}`);
  const listData = (f) => { const o = { name: f.name, at: f.at, kind: f.kind }; if (f.by) o.by = f.by; return o; };
  const isMine = (f) => !!(f && uid && (f.priv || f.by === uid || !f.by)); // 作った人が記録されていない図（前の版で作った図）は、最初に公開範囲を変えた人が作った人になる
  // 公開範囲のアイコン（みんな＝灰の人たち・自分だけ＝橙の鍵）。このページの ER図はいつも「みんな」
  const scopeOf = (id) => (id !== "er" && (flows.get(id) || {}).priv ? "me" : "all");
  const SCOPE_TXT = { all: "みんな", me: "自分だけ" }, SCOPE_IC = { all: "users", me: "lock" };
  const badge = (id) => { const sc = scopeOf(id); return `<span class="sk-badge sk-${sc}" title="公開範囲：${SCOPE_TXT[sc]}" role="img" aria-label="公開範囲：${SCOPE_TXT[sc]}">${IC(SCOPE_IC[sc])}</span>`; };
  // 公開範囲（みんな／自分だけ）を選ぶ部品
  let newScope = "all";
  const scopeHtml = (cur) => `<div class="scope" role="radiogroup" aria-label="公開範囲">${[["all", "users", "みんな", "このページを開ける人全員が見られます"], ["me", "lock", "自分だけ", "ほかの人の一覧には出ず、開けません"]].map(([v, ic, t, d]) => `<button type="button" role="radio" data-scope="${v}" aria-checked="${cur === v}">${IC(ic)}<span><b>${t}</b><small>${d}</small></span></button>`).join("")}</div>`;

  // ---- 見た目（タブ・一覧・作る画面） ----
  const st = document.createElement("style");
  st.textContent = `
#views { gap: 2px; }
#views .vt-help { flex: none; display: flex; align-items: center; padding: 0 12px; border-left: 1px solid var(--rule); height: 46px; }
#views .vt.home { padding-left: 10px; padding-right: 12px; }
#views .vt .ui-ic { width: 15px; height: 15px; }
#views .vt.add { display: inline-flex; align-items: center; gap: 5px; }
#home-view { flex: 1; min-height: 0; overflow: auto; background: var(--canvas); }
#home-view[hidden] { display: none; }
.hm { max-width: 1080px; margin: 0 auto; padding: 28px 24px 60px; }
.hm-top { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 18px; }
.hm-top h1 { font-size: 24px; font-weight: 700; letter-spacing: .01em; margin: 0 0 6px; color: var(--ink); }
.hm-top p { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.75; max-width: 62ch; }
.hm-btn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #cfcfc9; background: #fff; border-radius: 10px; padding: 9px 14px; font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; color: var(--ink); white-space: nowrap; }
.hm-btn:hover { background: #f3f3ef; }
.hm-btn.primary { background: #15171c; color: #fff; border-color: #15171c; }
.hm-btn.primary:hover { background: #333; }
.hm-btn:disabled { opacity: .45; cursor: default; }
.hm-tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 16px; }
.hm-search { display: flex; align-items: center; gap: 6px; background: #fff; border: 1px solid #d6d6d0; border-radius: 10px; padding: 0 10px; color: #8a8a83; min-width: 240px; }
.hm-search input { border: 0; outline: none; font: inherit; font-size: 13px; padding: 8px 0; flex: 1; background: none; color: var(--ink); }
.hm-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.hm-chip { display: inline-flex; align-items: center; gap: 5px; border: 1px solid #d6d6d0; background: #fff; border-radius: 16px; padding: 5px 11px; font: inherit; font-size: 12.5px; cursor: pointer; color: #33332f; }
.hm-chip[aria-pressed="true"] { background: #15171c; color: #fff; border-color: #15171c; }
.hm-chip .ui-ic { width: 14px; height: 14px; }
.hm-chip .n { font-size: 11px; opacity: .7; }
.hm-priv { display: inline-flex; align-items: center; gap: 3px; font-weight: 700; color: #5c6270; background: #eef0f3; border-radius: 5px; padding: 0 6px 0 4px; }
.hm-priv .ui-ic { width: 12px; height: 12px; }
#views .vt .lk { display: inline-grid; color: #8a8f99; }
#views .vt .lk .ui-ic { width: 12px; height: 12px; }
.vm-check b .ui-ic { width: 14px; height: 14px; vertical-align: -2px; }
.hm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 14px; }
.hm-card { position: relative; background: #fff; border: 1px solid #e4e4df; border-radius: 14px; overflow: hidden; cursor: pointer; transition: box-shadow .15s, transform .15s; text-align: left; }
.hm-card:hover { box-shadow: 0 10px 26px rgba(20,20,10,.12); transform: translateY(-1px); }
.hm-card:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.hm-thumb { height: 96px; display: grid; place-items: center; background-image: radial-gradient(circle, rgba(0,0,0,.07) 1px, transparent 1.3px) !important; background-size: 14px 14px !important; }
.hm-thumb .ui-ic { width: 26px; height: 26px; stroke-width: 1.8; background: #fff; border-radius: 12px; padding: 11px; box-sizing: content-box; box-shadow: 0 1px 2px rgba(16,18,27,.08), 0 6px 16px rgba(16,18,27,.08); }
.hm-body { padding: 10px 14px 12px; }
.hm-name { font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-right: 26px; }
.hm-meta { display: flex; align-items: center; gap: 8px; margin-top: 4px; font-size: 11.5px; color: var(--muted); }
.hm-kind { font-weight: 700; border-radius: 5px; padding: 0 6px; }
.hm-more { position: absolute; right: 8px; bottom: 12px; width: 30px; height: 30px; border: 0; background: none; border-radius: 8px; cursor: pointer; color: #6b6b66; display: grid; place-items: center; }
.hm-more:hover { background: #f0f0ec; color: var(--ink); }
.hm-new small { display: block; font-weight: 400; font-size: 11.5px; color: var(--muted); margin-top: 2px; padding: 0 20px; text-wrap: balance; }
.hm-new span { display: grid; justify-items: center; text-align: center; }
.hm-new { border: 2px dashed #d3d7de; background: rgba(255,255,255,.5); border-radius: 14px; display: grid; place-items: center; align-content: center; gap: 4px; min-height: 150px; font: inherit; font-size: 13.5px; font-weight: 700; color: #55554f; cursor: pointer; }
.hm-new:hover { border-color: var(--focus); color: var(--focus); background: #f5f8ff; }
.hm-new .ui-ic { width: 28px; height: 28px; }
.hm-empty { color: var(--muted); padding: 30px 0; }
.views-pop button { display: flex; align-items: center; gap: 8px; }
.views-pop button .ui-ic { width: 15px; height: 15px; flex: none; }
.views-pop button small { display: block; font-size: 11px; color: var(--muted); line-height: 1.4; }
.views-pop hr { border: 0; border-top: 1px solid var(--rule); margin: 4px 2px; }
.views-pop button:disabled { opacity: .55; cursor: not-allowed; } .views-pop button:disabled:hover { background: none; }
#views .vt-sep { flex: none; width: 1px; height: 22px; background: #d5d8de; margin: 0 4px; }
.hm-fav { position: absolute; right: 8px; top: 8px; width: 30px; height: 30px; border: 0; border-radius: 8px; background: rgba(255,255,255,.85); color: #8a8a83; cursor: pointer; display: grid; place-items: center; box-shadow: 0 1px 2px rgba(16,18,27,.08); }
.hm-fav .ui-ic { width: 17px; height: 17px; }
.hm-fav:hover { color: #c98a00; background: #fff; }
.hm-fav[aria-pressed="true"] { color: #e2a400; }
.hm-fav[aria-pressed="true"] .ui-ic { fill: currentColor; }
.hm-thumb { position: relative; }
.hm-pinb { position: absolute; left: 10px; top: 10px; display: inline-flex; align-items: center; gap: 3px; font-size: 11px; font-weight: 700; color: #3b4fd8; background: rgba(255,255,255,.9); border-radius: 8px; padding: 2px 8px 2px 5px; }
.hm-thumb .hm-pinb .ui-ic { width: 13px; height: 13px; padding: 0; background: none; box-shadow: none; border-radius: 0; stroke-width: 2; }
.hm-card.pinned { border-color: #c9d2f5; }
.hm-chip.fav .ui-ic { color: #e2a400; }
.hm-chip.fav[aria-pressed="true"] .ui-ic { color: #ffd34d; fill: currentColor; }
#views-modal { position: fixed; inset: 0; z-index: 80; background: rgba(30,32,36,.38); display: grid; place-items: center; padding: 20px; }
#views-modal[hidden] { display: none; }
.vm-box { background: #fff; border-radius: 16px; width: min(640px, 100%); max-height: 92vh; overflow: auto; box-shadow: 0 18px 60px rgba(0,0,0,.25); padding: 20px 22px 18px; }
.vm-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.vm-top h2 { font-size: 17px; margin: 0; display: flex; align-items: center; gap: 8px; }
.vm-top h2 .ui-ic { width: 19px; height: 19px; }
.vm-bar .ui-ic, .hm-btn .ui-ic { width: 16px; height: 16px; }
.vm-x { border: 0; background: none; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; color: #6b6b66; display: grid; place-items: center; }
.vm-x:hover { background: #f0f0ec; color: var(--ink); }
.vm-lead { margin: 0 0 14px; color: var(--muted); font-size: 12.5px; }
.vm-kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; margin-bottom: 14px; }
.vm-kind { display: flex; gap: 12px; align-items: center; border: 1.5px solid #e4e4df; border-radius: 12px; padding: 10px 12px; background: #fff; cursor: pointer; text-align: left; font: inherit; color: var(--ink); position: relative; }
.vm-kind:hover { border-color: #b9c9ee; background: #f8faff; }
.vm-kind[aria-pressed="true"] { border-color: var(--focus); background: #eef3ff; box-shadow: inset 0 0 0 1px var(--focus); }
.vm-kind .ic { width: 40px; height: 40px; border-radius: 10px; display: grid; place-items: center; flex: none; }
.vm-kind .ic .ui-ic { width: 22px; height: 22px; }
.vm-kind b { display: block; font-size: 13.5px; }
.vm-kind small { display: block; font-size: 11.5px; color: var(--muted); line-height: 1.5; margin-top: 2px; }
.vm-kind .rec { position: absolute; top: -8px; right: 10px; font-size: 10.5px; font-weight: 700; background: #15171c; color: #fff; border-radius: 8px; padding: 1px 7px; }
.vm-name { display: grid; gap: 4px; font-size: 12px; color: var(--muted); margin-bottom: 14px; }
.scope { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 4px; }
.scope button { display: flex; gap: 10px; align-items: flex-start; text-align: left; border: 1.5px solid var(--rule); background: #fff; border-radius: 12px; padding: 10px 12px; font: inherit; color: var(--ink); cursor: pointer; }
.scope button:hover { border-color: #b9c9ee; background: #f8faff; }
.scope button[aria-checked="true"] { border-color: var(--focus); background: #eef3ff; box-shadow: inset 0 0 0 1px var(--focus); }
.scope button .ui-ic { width: 18px; height: 18px; margin-top: 1px; color: #4a5060; flex: none; }
.scope b { display: block; font-size: 13.5px; }
.scope small { display: block; font-size: 11.5px; color: var(--muted); line-height: 1.5; }
.vm-check { display: flex; gap: 10px; align-items: flex-start; border: 1px solid var(--rule); border-radius: 10px; padding: 10px 12px; margin: -4px 0 14px; cursor: pointer; font-size: 13px; }
.vm-check input { margin-top: 3px; width: 16px; height: 16px; accent-color: var(--focus); }
.vm-check small { display: block; font-size: 11.5px; color: var(--muted); }
.vm-name input { font: inherit; font-size: 14px; padding: 9px 11px; border: 1px solid #cfcfc9; border-radius: 9px; color: var(--ink); }
.vm-bar { display: flex; justify-content: flex-end; gap: 8px; }
.vm-q { font-size: 14px; margin: 4px 0 16px; line-height: 1.7; }
.hm-btn.danger { background: var(--danger); color: #fff; border-color: var(--danger); }
.sk-badge { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 5px; flex: none; vertical-align: -3px; margin-right: 6px; }
.sk-badge .ui-ic { width: 13px !important; height: 13px !important; }
#views .vt .sk-badge { margin-right: -2px; }
.sk-all { color: #8a8f99; background: #f1f2f5; }
.sk-me { color: #a24a06; background: #fff0dc; }
.vm-note { display: flex; gap: 8px; align-items: flex-start; background: #f5f7fb; border-radius: 10px; padding: 10px 12px; font-size: 12.5px; margin: 0 0 14px; line-height: 1.6; }
.vm-note .ui-ic { width: 17px; height: 17px; color: var(--focus); margin-top: 2px; flex: none; }
.sc-btn { flex: none; display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 8px; cursor: pointer; padding: 0; }
.sc-btn .ui-ic { width: 16px; height: 16px; }
.sc-btn:hover { filter: brightness(.95); box-shadow: 0 0 0 1px rgba(16,18,27,.12); }
.sc-btn.sk-all { color: #6b717d; background: #f1f2f5; } .sc-btn.sk-me { color: #a24a06; background: #fff0dc; }
.hm-upd { flex: none; display: inline-flex; align-items: center; gap: 8px; border: 1px solid #dfe3f5; background: #fff; border-radius: 999px; padding: 6px 14px 6px 8px; font: inherit; font-size: 12.5px; font-weight: 600; color: var(--ink); cursor: pointer; box-shadow: 0 1px 2px rgba(16,18,27,.05); }
.hm-upd:hover { border-color: #b9c4ee; background: #f8f9ff; }
.hm-upd .ui-ic { width: 15px; height: 15px; color: #3b4fd8; }
.hm-upd .nw, .vm-rel h3 .nw { background: linear-gradient(135deg, #ff5a7a, #ff8a3d); color: #fff; font-size: 10.5px; font-weight: 800; letter-spacing: .06em; border-radius: 999px; padding: 2px 8px; }
.hm-upd .dt { color: var(--muted); font-weight: 500; }
.vm-rel { display: grid; gap: 18px; margin: 6px 0 16px; }
.vm-rel h3 { display: flex; align-items: center; gap: 8px; font-size: 13.5px; margin: 0 0 8px; }
.vm-rel ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.vm-rel li { display: grid; grid-template-columns: 34px 1fr; gap: 10px; align-items: start; background: #f8f9fb; border: 1px solid #eceef2; border-radius: 12px; padding: 10px 12px; }
.vm-rel li .ic { width: 34px; height: 34px; border-radius: 9px; background: #eef1ff; color: #3b4fd8; display: grid; place-items: center; }
.vm-rel li .ic .ui-ic { width: 18px; height: 18px; }
.vm-rel li b { display: block; font-size: 13.5px; }
.vm-rel li small { display: block; font-size: 12px; color: var(--muted); line-height: 1.6; }
.sc-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: #1a1a1a; color: #fff; border-radius: 10px; padding: 9px 16px; font-size: 13px; box-shadow: 0 8px 24px rgba(0,0,0,.2); z-index: 120; display: flex; align-items: center; gap: 8px; max-width: calc(100vw - 40px); }
.sc-toast[hidden] { display: none; }
.sc-toast .ui-ic { width: 17px; height: 17px; flex: none; }`;
  document.head.appendChild(st);

  // ---- 表示の切りかえ ----
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function show(v, fromHash) {
    if (v !== "er" && v !== "home" && !flows.has(v)) v = mainGone ? "home" : "er";
    if (v === "er" && mainGone) { v = "home"; if (location.hash !== "#home") location.hash = "home"; } // 出さないことにした最初の ER図（#er）は一覧へ。アドレスも #home に
    if (v === cur) { render(); return; }
    // 書いている途中の変更があれば、書き終わるまで待つ（別の図に書かないように）
    const busy = () => (window.__flowApp && window.__flowApp.busy()) || (window.__kanbanApp && window.__kanbanApp.busy()) || (window.__erApp && window.__erApp.busy && window.__erApp.busy());
    for (let i = 0; i < 40 && busy(); i++) await wait(100);
    closePop();
    const kind = v === "er" || v === "home" ? v : kindOf(flows.get(v));
    if (kind !== "kanban" && window.__kanbanDb) window.__kanbanDb.setFlow(null);
    if (kind === "er" || kind === "kanban" || kind === "home") { if (window.__flowDb) window.__flowDb.setFlow(null); }
    home.hidden = kind !== "home";
    if (kind === "home") {
      window.__view = "home"; window.__viewKey = "home";
      host.hidden = true; khost.hidden = true; erParts.forEach((n) => (n.style.display = "none"));
      if (!fromHash) location.hash = "home";
    } else if (kind === "er") {
      // ER図：ページの ER図はページの直下、あとから作った ER図はその図の場所。切りかえるときは表示を空にしてから
      const at = v === "er" ? "" : B(v) + "/";
      if (window.__erDb && window.__erDb.base() !== at) { if (window.__erApp && window.__erApp.reset) window.__erApp.reset(); window.__erDb.setBoard(at); }
      window.__view = "er"; window.__viewKey = v === "er" ? "er" : "er:" + v;
      host.hidden = true; khost.hidden = true; erParts.forEach((n) => (n.style.display = ""));
      if (!fromHash) location.hash = v === "er" ? "er" : "flow-" + v;
    } else if (kind === "kanban") {
      window.__view = "kanban"; window.__viewKey = "kanban:" + v;
      if (window.__kanbanApp) window.__kanbanApp.reset();
      erParts.forEach((n) => (n.style.display = "none")); host.hidden = true; khost.hidden = false;
      window.__kanbanDb.setFlow(v, B(v));
      if (!fromHash) location.hash = "flow-" + v;
    } else {
      window.__flowKind = kind; // 自由ボード・付箋ボード・画面遷移図も、同じ画面で種類を切りかえる
      window.__view = "flow"; window.__viewKey = "flow:" + v;
      if (window.__flowApp) window.__flowApp.reset();
      erParts.forEach((n) => (n.style.display = "none")); khost.hidden = true; host.hidden = false;
      window.__flowDb.setFlow(v, B(v));
      if (!fromHash) location.hash = "flow-" + v;
    }
    cur = v;
    const ws = window.__wsName || erTitle(); // ページの名前（汎用版は「図ワークスペース」）
    document.title = v === "er" ? (window.__wsName ? erTitle() + "｜" + ws : erTitle()) : kind === "er" ? (flows.get(v).name || "ER図") + "｜" + ws : v === "home" ? (window.__wsName ? ws : "図の一覧｜" + ws) : (flows.get(v).name || KINDS[kind].name) + "｜" + ws;
    window.dispatchEvent(new Event("resize"));
    render();
  }
  const ER_DEFAULT = ($("h-title") && $("h-title").value) || "ER図";
  let mainTitle = null; // ページの ER図の題名（保存先の meta/page）
  const erTitle = () => mainTitle || ER_DEFAULT;
  document.querySelector("title").dataset.orig = document.title;
  const fromHash = () => { const h = location.hash.replace(/^#/, ""), m = h.match(/^flow-([A-Za-z0-9_-]+)$/); show(m ? m[1] : h === "home" ? "home" : h === "er" ? "er" : window.__homeFirst || mainGone ? "home" : "er", true); };
  window.addEventListener("hashchange", fromHash);

  // ---- タブ ----
  const sorted = () => [...flows].sort((a, b) => String(a[1].at || "").localeCompare(String(b[1].at || "")) || (a[0] < b[0] ? -1 : 1));
  const nameOfBoard = (id) => (id === "er" ? erTitle() : (flows.get(id) || {}).name || KINDS[kindOf(flows.get(id))].name);
  function render() {
    if (renaming && $("views-rn")) return; // 名前を直している間は描き直さない（欄が消えて入力が切れないように）
    const tab = (v, name, k) => {
      const on = cur === v, icon = IC(KINDS[k].ic);
      if (renaming === v) return `<span class="vt-grp on"><span class="vt on"><span class="ic">${icon}</span><input id="views-rn" value="${esc(name)}" aria-label="図の名前" maxlength="200"></span></span>`;
      const more = on && canWrite ? `<button type="button" class="vt-more" data-more="${esc(v)}" aria-label="この図の操作" title="${v === "er" ? "複製・バックアップ" : "名前を変える・複製・バックアップ・消す"}">${IC("more")}</button>` : ""; // 最初の ER図は、複製とバックアップだけ
      return `<span class="vt-grp${on ? " on" : ""}"><button type="button" class="vt" data-v="${esc(v)}" ${on ? 'aria-current="page"' : ""} title="${esc(name)}（${KINDS[k].name}）"><span class="ic" style="--kc:${KINDS[k].fg};--kb:${KINDS[k].bg}">${icon}</span>${badge(v)}<span class="nm">${esc(name)}</span></button>${more}</span>`;
    };
    // 左はしの「一覧」はいつもここ（横にスクロールしても動かない）。図のタブとは見た目を分ける
    bar.innerHTML = `<div class="vt-pin"><button type="button" class="vt home" data-v="home" ${cur === "home" ? 'aria-current="page"' : ""} title="図の一覧（いつも左はしにあります）"><span class="ic">${IC("grid")}</span><span class="nm">一覧</span></button></div>`
      + `<div class="vt-tabs">${(() => { // 先頭に固定した図（固定した順）→ ほかの図（作った順。ページの ER図はその先頭）
        const all = pinFirst([...(mainGone ? [] : [["er", "ER図", "er"]]), ...sorted().map(([id, f]) => [id, f.name || KINDS[kindOf(f)].name, kindOf(f)])], (x) => x[0]);
        const pn = all.filter((x) => pinAt(x[0])).length;
        return all.map((x, i) => tab(x[0], x[1], x[2]) + (pn && i === pn - 1 && i < all.length - 1 ? `<span class="vt-sep" aria-hidden="true"></span>` : "")).join("");
      })()}`
      + (canWrite ? `<button type="button" class="vt add" data-add="1" title="新しい図を作る">${IC("plus")}新しい図</button>` : "") + `</div>`;
    const rn = $("views-rn");
    if (rn) {
      rn.focus(); rn.select();
      rn.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === "Enter") rn.blur(); if (ev.key === "Escape") { renaming = null; render(); } };
      rn.onblur = () => { if (!rn.isConnected) return; const id = renaming; renaming = null; const v = rn.value.trim(); if (id && v && flows.get(id) && v !== flows.get(id).name) rename(id, v); render(); };
    }
    if (window.HelpKit) { const w = document.createElement("div"); w.className = "vt-help"; w.appendChild(window.HelpKit.button()); bar.appendChild(w); }
    if (cur === "home") renderHome();
    drawScopeBtn();
  }
  bar.addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.v) return show(b.dataset.v);
    if (b.dataset.add) return openCreate();
    if (b.dataset.more) return openMenu(b.dataset.more, b);
  });
  bar.addEventListener("dblclick", (ev) => { const b = ev.target.closest("[data-v]"); if (b && b.dataset.v !== "er" && b.dataset.v !== "home" && canWrite) { renaming = b.dataset.v; render(); } });

  // ---- 一覧（カード） ----
  function renderHome() {
    const keep = document.activeElement && document.activeElement.id === "hm-q" ? document.activeElement.selectionStart : null;
    const when = (iso) => { try { return new Date(iso).toLocaleDateString("ja-JP", { year: "numeric", month: "numeric", day: "numeric" }); } catch (_) { return ""; } };
    const items = pinFirst([...(mainGone ? [] : [{ id: "er", name: erTitle(), kind: "er", at: null }]), ...sorted().reverse().map(([id, f]) => ({ id, name: f.name || KINDS[kindOf(f)].name, kind: kindOf(f), at: f.at, priv: !!f.priv }))], (x) => x.id);
    const favN = items.filter((x) => isFav(x.id)).length; if (!marksOn()) homeFav = false;
    const q = homeQ.trim().toLowerCase(), shown = items.filter((x) => (!homeKind || x.kind === homeKind) && (!homeFav || isFav(x.id)) && (!q || x.name.toLowerCase().includes(q)));
    const cnt = {}; for (const x of items) cnt[x.kind] = (cnt[x.kind] || 0) + 1;
    const chip = (k, label, icon) => `<button type="button" class="hm-chip" data-hk="${k}" aria-pressed="${homeKind === k}">${icon ? IC(icon) : ""}${label} <span class="n">${k ? cnt[k] : items.length}</span></button>`;
    home.innerHTML = `<div class="hm">
      <div class="hm-top"><div><h1>図の一覧</h1><p>ER図・フローチャート・付箋ボード・画面遷移図・カンバンを、ひとつの場所でまとめて扱います。開いている人どうしで同時に直せて、変更はすぐ保存されます。</p></div>${updBtn()}</div>
      <div class="hm-tools"><label class="hm-search">${IC("search")}<input id="hm-q" type="search" placeholder="図の名前で探す" value="${esc(homeQ)}" aria-label="図の名前で探す"></label>
        <div class="hm-chips" role="group" aria-label="種類でしぼる">${chip("", "すべて")}${favN || homeFav ? `<button type="button" class="hm-chip fav" data-hfav="1" aria-pressed="${homeFav}" title="お気に入りだけ（種類のしぼりと一緒に使えます）">${IC("star")}お気に入り <span class="n">${favN}</span></button>` : ""}${Object.entries(KINDS).filter(([k]) => cnt[k]).map(([k, v]) => chip(k, v.name, v.ic)).join("")}</div></div>
      <div class="hm-grid">${canWrite ? (() => { const nk = homeKind && NEW_KINDS.includes(homeKind) ? homeKind : ""; return `<button type="button" class="hm-new" data-new="1"${nk ? ` data-nk="${nk}"` : ""}>${IC("plus")}<span>${nk ? KINDS[nk].name + "を作る" : "新しい図を作る"}<small>${nk ? KINDS[nk].sub : "迷ったら自由ボード。種類はあとで決められます"}</small></span></button>`; })() : ""}${shown.map((x) => { const K = KINDS[x.kind], fv = isFav(x.id), pn = !!pinAt(x.id); return `<article class="hm-card${pn ? " pinned" : ""}" data-open="${esc(x.id)}" tabindex="0" role="link" aria-label="${esc(x.name)}（${K.name}）を開く">
          <div class="hm-thumb" style="background:${K.bg};color:${K.fg}">${IC(K.ic)}${pn ? `<span class="hm-pinb" title="一覧の先頭に固定しています">${IC("pin")}固定</span>` : ""}</div>
          ${marksOn() ? `<button type="button" class="hm-fav" data-fav="${esc(x.id)}" aria-pressed="${fv}" aria-label="${fv ? "お気に入りから外す" : "お気に入りに入れる"}" title="${fv ? "お気に入りから外す" : "お気に入りに入れる（お気に入りの間は消せません）"}">${IC("star")}</button>` : ""}
          <div class="hm-body"><div class="hm-name">${badge(x.id)}${esc(x.name)}</div><div class="hm-meta"><span class="hm-kind" style="background:${K.bg};color:${K.fg}">${K.name}</span>${x.priv ? `<span class="hm-priv">${IC("lock")}自分だけ</span>` : ""}${moving.has(x.id) ? "<span>切りかえ中…</span>" : x.at ? `<span>作成 ${esc(when(x.at))}</span>` : x.id === "er" ? "<span>このページの ER図</span>" : ""}</div></div>
          <button type="button" class="hm-more" data-more="${esc(x.id)}" aria-label="${esc(x.name)} の操作" title="${x.id === "er" ? "複製・バックアップ" : "名前を変える・複製・バックアップ・消す"}">${IC("more")}</button></article>`; }).join("")}</div>
      ${shown.length ? "" : `<p class="hm-empty">当てはまる図がありません。</p>`}</div>`;
    const qi = $("hm-q"); qi.oninput = () => { homeQ = qi.value; renderHome(); };
    if (keep != null) { qi.focus(); qi.setSelectionRange(keep, keep); }
  }
  home.addEventListener("click", (ev) => {
    const t = ev.target;
    const more = t.closest("[data-more]"); if (more) { ev.stopPropagation(); return openMenu(more.dataset.more, more); }
    const fv = t.closest("[data-fav]"); if (fv) { ev.stopPropagation(); return setMark(fv.dataset.fav, "fav"); }
    if (t.closest("[data-hfav]")) { homeFav = !homeFav; return renderHome(); }
    const nw = t.closest("[data-new]"); if (nw) { if (nw.dataset.nk) newKind = nw.dataset.nk; return openCreate(); }
    const hk = t.closest("[data-hk]"); if (hk) { homeKind = hk.dataset.hk; return renderHome(); }
    if (t.closest("[data-upd]")) return releasesDialog();
    const card = t.closest("[data-open]"); if (card) return show(card.dataset.open);
  });
  home.addEventListener("keydown", (ev) => { const card = ev.target.closest && ev.target.closest("[data-open]"); if (card && ev.target === card && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); show(card.dataset.open); } });

  // ---- ⋯ のメニュー（開く・名前を変える・複製・バックアップ・消す） ----
  function openMenu(id, btn) {
    popFor = id; delArm = null;
    const r = btn.getBoundingClientRect();
    drawPop(); pop.hidden = false;
    const w = pop.offsetWidth, h = pop.offsetHeight; // 入りきらなければ左・上にずらす
    pop.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + "px";
    pop.style.top = (r.bottom + 4 + h > window.innerHeight - 8 ? Math.max(8, r.top - 4 - h) : r.bottom + 4) + "px";
  }
  function drawPop() {
    const id = popFor, isEr = id === "er";
    const fv = isFav(id);
    pop.innerHTML = (cur !== id ? `<button type="button" data-p="open">${IC("open")}開く</button>` : "")
      + (marksOn() ? `<button type="button" data-p="fav">${IC("star")}${fv ? "お気に入りから外す" : "お気に入りに入れる"}</button><button type="button" data-p="pin">${IC("pin")}<span>${pinAt(id) ? "先頭の固定を外す" : "一覧の先頭に固定する"}<small>自分の一覧とタブだけ</small></span></button><hr>` : "")
      + (!isEr && canWrite ? `<button type="button" data-p="rename">${IC("rename")}名前を変える</button>` : "")
      + (canWrite ? `<button type="button" data-p="dup">${IC("copy")}複製する</button>` : "") // 最初の ER図も複製できる（新しい ER図として flows/<id>/ に作る）
      + (!isEr && canWrite && isMine(flows.get(id)) ? `<button type="button" data-p="scope">${IC((flows.get(id) || {}).priv ? "lock" : "users")}<span>公開範囲を変える<small>今：${(flows.get(id) || {}).priv ? "自分だけ" : "みんな"}</small></span></button>` : "")
      + `<hr><button type="button" data-p="dl">${IC("download")}<span>バックアップを保存<small>今の中身を JSON ファイルに</small></span></button>`
      + (!isEr && canWrite ? (fv ? `<hr><button type="button" data-p="del" class="danger" disabled title="お気に入りを外すと消せます">${IC("trash")}<span>この図を消す<small>お気に入りを外すと消せます</small></span></button>` : `<hr><button type="button" data-p="del" class="danger">${IC("trash")}この図を消す</button>`) : "");
  }
  function closePop() { pop.hidden = true; popFor = null; delArm = null; }
  pop.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-p]"); if (!b || !popFor || b.disabled) return;
    const id = popFor, p = b.dataset.p;
    if (p === "fav" || p === "pin") { closePop(); return setMark(id, p); }
    if (p === "open") { closePop(); return show(id); }
    if (p === "rename") { closePop(); if (cur === "home") return renameDialog(id); renaming = id; render(); return; }
    if (p === "dl") { closePop(); return download(id); }
    if (p === "dup") { closePop(); return dupDialog(id); }
    if (p === "scope") { closePop(); return scopeDialog(id); }
    if (p === "del") { closePop(); return deleteDialog(id); }
  });
  document.addEventListener("pointerdown", (ev) => { if (!pop.hidden && !pop.contains(ev.target) && !ev.target.closest("[data-more], [data-add]")) closePop(); }, true);

  // ---- 作る画面（種類を選ぶ。迷ったら自由ボード） ----
  function openCreate() {
    if (!canWrite) return; closePop(); newScope = "all";
    modal.innerHTML = `<div class="vm-box" role="dialog" aria-modal="true" aria-labelledby="vm-h">
      <div class="vm-top"><h2 id="vm-h">新しい図を作る</h2><button type="button" class="vm-x" data-x="1" aria-label="閉じる">${IC("close")}</button></div>
      <p class="vm-lead">種類を選んでください。まだ決まっていなければ「自由ボード」で作って、あとから種類を変えられます（カンバン以外）。</p>
      <div class="vm-kinds" role="radiogroup" aria-label="図の種類">${NEW_KINDS.map((k) => { const K = KINDS[k]; return `<button type="button" class="vm-kind" role="radio" data-kind="${k}" aria-pressed="${newKind === k}" aria-checked="${newKind === k}">${k === "free" ? `<span class="rec">迷ったらこれ</span>` : ""}<span class="ic" style="background:${K.bg};color:${K.fg}">${IC(K.ic)}</span><span><b>${K.name}</b><small>${esc(K.sub)}</small></span></button>`; }).join("")}</div>
      <label class="vm-name">名前（あとで変えられます）<input id="vm-name" maxlength="200" placeholder="${esc(KINDS[newKind].name)} ${[...flows.values()].filter((f) => kindOf(f) === newKind).length + 1}"></label>
      ${window.ErSamples ? `<label class="vm-check"><input type="checkbox" id="vm-sample"><span><b>サンプル入りで作る</b><small id="vm-sample-d">${esc(window.ErSamples.desc[newKind] || "")}。あとで消せます</small></span></label>` : ""}
      ${uid ? `<div class="vm-name">公開範囲（あとで変えられます）${scopeHtml(newScope)}</div>` : ""}
      <div class="vm-bar"><button type="button" class="hm-btn" data-x="1">やめる</button><button type="button" class="hm-btn primary" data-make="1">${IC("plus")}作る</button></div></div>`;
    modal.hidden = false; setTimeout(() => { const n = $("vm-name"); if (n) n.focus(); }, 20);
  }
  function renameDialog(id) {
    modal.innerHTML = `<div class="vm-box" role="dialog" aria-modal="true" aria-labelledby="vm-h" style="width:min(440px,100%)">
      <div class="vm-top"><h2 id="vm-h">名前を変える</h2><button type="button" class="vm-x" data-x="1" aria-label="閉じる">${IC("close")}</button></div>
      <label class="vm-name">名前<input id="vm-name" maxlength="200" value="${esc(nameOfBoard(id))}"></label>
      <div class="vm-bar"><button type="button" class="hm-btn" data-x="1">やめる</button><button type="button" class="hm-btn primary" data-rn="${esc(id)}">${IC("check")}変える</button></div></div>`;
    modal.hidden = false; setTimeout(() => { const n = $("vm-name"); if (n) { n.focus(); n.select(); } }, 20);
  }
  function deleteDialog(id) {
    if (isFav(id)) return toast("お気に入りの間は消せません。先にお気に入りを外してください", "star");
    modal.innerHTML = `<div class="vm-box" role="dialog" aria-modal="true" aria-labelledby="vm-h" style="width:min(460px,100%)">
      <div class="vm-top"><h2 id="vm-h">${IC("trash")}この図を消しますか？</h2><button type="button" class="vm-x" data-x="1" aria-label="閉じる">${IC("close")}</button></div>
      <p class="vm-q">「${esc(nameOfBoard(id))}」を消すと、中身・コメント・履歴も全部消えて、元に戻せません。</p>
      <div class="vm-bar"><button type="button" class="hm-btn" data-dl="${esc(id)}" style="margin-right:auto">${IC("download")}先にバックアップを保存</button><button type="button" class="hm-btn" data-x="1" id="vm-cancel">やめる</button><button type="button" class="hm-btn danger" data-delok="${esc(id)}">${IC("trash")}消す</button></div></div>`;
    modal.hidden = false; setTimeout(() => { const c = $("vm-cancel"); if (c) c.focus(); }, 20);
  }
  // 公開範囲を変える（作った人だけ）
  function scopeDialog(id) {
    const f = flows.get(id); if (!f) return;
    modal.innerHTML = `<div class="vm-box" role="dialog" aria-modal="true" aria-labelledby="vm-h" style="width:min(460px,100%)">
      <div class="vm-top"><h2 id="vm-h">${IC("lock")}公開範囲</h2><button type="button" class="vm-x" data-x="1" aria-label="閉じる">${IC("close")}</button></div>
      <p class="vm-lead">「${esc(nameOfBoard(id))}」を見られる人を選びます。変えられるのは、この図を作った人だけです。</p>
      ${f.by ? "" : `<div class="vm-note">${IC("user")}<span>この図は、公開範囲の機能より前に作ったので、作った人が記録されていません。変えると、あなたが作った人として記録され、そのあとはあなただけが変えられます。</span></div>`}
      ${scopeHtml(f.priv ? "me" : "all")}
      <div class="vm-bar" style="margin-top:14px"><button type="button" class="hm-btn" data-x="1">やめる</button><button type="button" class="hm-btn primary" data-scopeok="${esc(id)}">${IC("check")}変える</button></div></div>`;
    modal.hidden = false; setTimeout(() => { const c = modal.querySelector('[data-scope][aria-checked="true"]'); if (c) c.focus(); }, 20); // Esc で閉じられるように、画面の中へ
  }
  function dupDialog(id) {
    modal.innerHTML = `<div class="vm-box" role="dialog" aria-modal="true" aria-labelledby="vm-h" style="width:min(460px,100%)">
      <div class="vm-top"><h2 id="vm-h">${IC("copy")}複製する</h2><button type="button" class="vm-x" data-x="1" aria-label="閉じる">${IC("close")}</button></div>
      <p class="vm-lead">「${esc(nameOfBoard(id))}」と同じ中身の図をもう1つ作ります。変更の履歴は引き継ぎません。</p>
      <label class="vm-name">新しい図の名前<input id="vm-name" maxlength="200" value="${esc(nameOfBoard(id) + " のコピー")}"></label>
      <label class="vm-check"><input type="checkbox" id="vm-cm"><span><b>コメントも引き継ぐ</b><small>${id === "er" || kindOf(flows.get(id)) === "er" ? "返信・リアクションも一緒に写します" : "返信・リアクション・投票も一緒に写します"}</small></span></label>
      <div class="vm-bar"><button type="button" class="hm-btn" data-x="1">やめる</button><button type="button" class="hm-btn primary" data-dup="${esc(id)}">${IC("copy")}複製する</button></div></div>`;
    modal.hidden = false; setTimeout(() => { const n = $("vm-name"); if (n) { n.focus(); n.select(); } }, 20);
  }
  const closeModal = () => { modal.hidden = true; modal.innerHTML = ""; };
  // ---- アップデート情報（window.__artReleases。まだ見ていない新しい日付があれば「NEW!」） ----
  const REL = window.__artReleases || [], REL_KEY = "art-release-seen:" + (location.pathname || "");
  const relSeen = () => { try { return localStorage.getItem(REL_KEY) || ""; } catch (_) { return ""; } };
  const ymd = (d) => String(d || "").replace(/-/g, "/");
  function updBtn() {
    if (!REL.length) return "";
    const last = REL[0].date, isNew = last > relSeen();
    return `<button type="button" class="hm-upd" data-upd="1" title="アップデート情報（増えた機能の一覧）">${isNew ? `<span class="nw">NEW!</span>` : IC("sparkle")}<span>${esc(ymd(last))} アップデート</span><span class="dt">${isNew ? "新しい機能が増えました" : "増えた機能を見る"}</span></button>`;
  }
  function releasesDialog() {
    const seen = relSeen();
    modal.innerHTML = `<div class="vm-box" role="dialog" aria-modal="true" aria-labelledby="vm-h">
      <div class="vm-top"><h2 id="vm-h">${IC("sparkle")}アップデート情報</h2><button type="button" class="vm-x" data-x="1" aria-label="閉じる">${IC("close")}</button></div>
      <p class="vm-lead">このページに増えた機能です。新しい順に並んでいます。</p>
      <div class="vm-rel">${REL.map((r) => `<section><h3>${esc(ymd(r.date))}${r === REL[0] && r.date > seen ? `<span class="nw">NEW</span>` : ""}</h3><ul>${r.items.map(([ic, t, d]) => `<li><span class="ic">${IC(ic)}</span><span><b>${esc(t)}</b><small>${esc(d)}</small></span></li>`).join("")}</ul></section>`).join("")}</div>
      <div class="vm-bar"><button type="button" class="hm-btn primary" data-x="1" id="vm-cancel">${IC("check")}閉じる</button></div></div>`;
    modal.hidden = false; setTimeout(() => { const c = $("vm-cancel"); if (c) c.focus({ preventScroll: true }); const bx = modal.querySelector(".vm-box"); if (bx) bx.scrollTop = 0; }, 20); // 上（新しい物）から読めるように
    try { localStorage.setItem(REL_KEY, REL[0].date); } catch (_) {}
    if (cur === "home") renderHome();
  }
  // ---- 知らせ（下に数秒） ----
  const toastEl = document.createElement("div"); toastEl.className = "sc-toast"; toastEl.setAttribute("role", "status"); toastEl.hidden = true; document.body.appendChild(toastEl);
  let toastT = null;
  const toast = (text, ic = "check") => { toastEl.innerHTML = IC(ic) + esc(text); toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.hidden = true), 3600); };
  // ---- 題名の前の公開範囲のボタン（押すと公開範囲を変える。作った人だけ） ----
  const SC_CSS = `.sc-btn { flex: none; display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 8px; cursor: pointer; padding: 0; }
.sc-btn svg { width: 16px; height: 16px; }
.sc-btn:hover { filter: brightness(.95); box-shadow: 0 0 0 1px rgba(16,18,27,.12); }
.sc-btn.sk-all { color: #6b717d; background: #f1f2f5; } .sc-btn.sk-me { color: #a24a06; background: #fff0dc; }`;
  const scBtns = new WeakMap();
  function scopeBtnFor(root, input) {
    let b = scBtns.get(input); if (b && b.isConnected) return b;
    const w = document.createElement("span"); w.className = "sc-tw";
    w.style.cssText = "display:flex;align-items:center;gap:6px;min-width:0;flex:" + (getComputedStyle(input).flex || "0 1 auto");
    input.parentNode.insertBefore(w, input);
    b = document.createElement("button"); b.type = "button"; b.className = "sc-btn";
    w.append(b, input); input.style.flex = "1 1 auto"; input.style.minWidth = "0";
    if (root !== document && !root.querySelector("style[data-sc]")) { const s2 = document.createElement("style"); s2.dataset.sc = "1"; s2.textContent = SC_CSS; root.appendChild(s2); }
    b.addEventListener("click", () => {
      const f = flows.get(cur);
      if (cur !== "er" && cur !== "home" && canWrite && isMine(f)) return scopeDialog(cur);
      toast(cur === "er" ? "このページの ER図は、このページを開ける人全員が見られます" : `公開範囲：${SCOPE_TXT[scopeOf(cur)]}（変えられるのは、この図を作った人だけです）`, SCOPE_IC[scopeOf(cur)]);
    });
    scBtns.set(input, b); return b;
  }
  function drawScopeBtn() {
    if (!cur || cur === "home") return;
    const kind = cur === "er" ? "er" : kindOf(flows.get(cur));
    let root = document, inp = null;
    if (kind === "er") inp = $("h-title");
    else { const h = kind === "kanban" ? khost : host; root = h && h.shadowRoot; inp = root && root.getElementById("title"); }
    if (!inp || !inp.parentNode) return;
    const b = scopeBtnFor(root, inp), sc = scopeOf(cur), can = cur !== "er" && canWrite && isMine(flows.get(cur));
    const t = `公開範囲：${SCOPE_TXT[sc]}${can ? "（押すと変えられます）" : ""}`;
    b.className = "sc-btn sk-" + sc; b.innerHTML = IC(SCOPE_IC[sc]); b.title = t; b.setAttribute("aria-label", t);
  }
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal || ev.target.closest("[data-x]")) return closeModal();
    const sc = ev.target.closest("[data-scope]"); if (sc) { const v = sc.dataset.scope; sc.parentElement.querySelectorAll("[data-scope]").forEach((b) => b.setAttribute("aria-checked", String(b === sc))); if (modal.querySelector("[data-make]")) newScope = v; return; }
    const so = ev.target.closest("[data-scopeok]"); if (so) { const chosen = (modal.querySelector('[data-scope][aria-checked="true"]') || {}).dataset; closeModal(); return setPrivate(so.dataset.scopeok, !!chosen && chosen.scope === "me"); }
    const k = ev.target.closest("[data-kind]"); if (k) { newKind = k.dataset.kind; modal.querySelectorAll("[data-kind]").forEach((b) => { b.setAttribute("aria-pressed", String(b.dataset.kind === newKind)); b.setAttribute("aria-checked", String(b.dataset.kind === newKind)); }); const n = $("vm-name"); if (n) n.placeholder = KINDS[newKind].name + " " + ([...flows.values()].filter((f) => kindOf(f) === newKind).length + 1); const sd = $("vm-sample-d"); if (sd && window.ErSamples) sd.textContent = (window.ErSamples.desc[newKind] || "") + "。あとで消せます"; return; }
    if (ev.target.closest("[data-make]")) { const n = $("vm-name"); const name = n ? n.value.trim() : "", sample = !!($("vm-sample") || {}).checked, priv = !!uid && newScope === "me"; closeModal(); return create(newKind, name, { sample, priv }); }
    const du = ev.target.closest("[data-dup]"); if (du) { const nm = (($("vm-name") || {}).value || "").trim(), cm = !!($("vm-cm") || {}).checked; closeModal(); return duplicate(du.dataset.dup, nm, cm); }
    const dk = ev.target.closest("[data-delok]"); if (dk) { closeModal(); return remove(dk.dataset.delok); }
    const dd = ev.target.closest("[data-dl]"); if (dd) return download(dd.dataset.dl);
    const rb = ev.target.closest("[data-rn]"); if (rb) { const v = ($("vm-name") || {}).value || ""; closeModal(); if (v.trim()) rename(rb.dataset.rn, v.trim()); }
  });
  modal.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Escape") closeModal();
    if (ev.key === "Enter" && ev.target.id === "vm-name" && !ev.isComposing) { const b = modal.querySelector("[data-make], [data-rn], [data-dup]"); if (b) b.click(); }
  });

  // ---- 作る・名前を変える・種類を変える・複製・バックアップ・消す ----
  async function create(kind, name, opt = {}) {
    if (!raw || !canWrite) return;
    kind = NEW_KINDS.includes(kind) ? kind : "free";
    const id = "f" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4), priv = !!(opt.priv && uid);
    name = (name || "").slice(0, 200) || KINDS[kind].name + " " + ([...flows.values()].filter((f) => kindOf(f) === kind).length + 1);
    const meta = { name, at: new Date().toISOString(), kind, ...(uid ? { by: uid } : {}) }, base = priv ? privBase(id) : `flows/${id}`;
    flows.set(id, { ...meta, ...(priv ? { priv: true } : {}) }); fresh.add(id); render();
    try {
      await raw.doc(base).set(meta);
      await raw.doc(`${base}/meta/page`).set({ title: name, sub: "" });
      // サンプル入り（src/kit/samples.ts）か、カンバンならふつうの4列とラベル
      if (kind === "er" && window.__hasEmbedSchema) await raw.doc(`${base}/meta/schema`).set({ off: true }); // ATS の schema とは比べない（新しい ER図なので）
      const content = opt.sample && window.ErSamples ? window.ErSamples.build(kind, { me: uid }) : kind === "kanban" && window.KanbanKit ? (() => { const d = window.KanbanKit.defaults(); return { cols: d.cols, meta: { labels: d.meta.labels } }; })() : null;
      if (content) for (const [c, docs] of Object.entries(content)) for (const [did, d] of Object.entries(docs || {})) await raw.doc(`${base}/${c}/${did}`).set(d);
    } catch (e) { flows.delete(id); fresh.delete(id); render(); return; }
    await show(id);
  }
  async function rename(id, name) {
    const f = flows.get(id); if (!f || !raw) return;
    flows.set(id, { ...f, name }); render();
    if (cur === id) document.title = name + "｜" + (window.__wsName || erTitle());
    try { await raw.doc(B(id)).set(listData({ ...f, name })); await raw.doc(`${B(id)}/meta/page`).set({ title: name, sub: "" }); } catch (_) {}
  }
  window.__onErTitle = (name) => { if (cur === "er" || !flows.get(cur) || kindOf(flows.get(cur)) !== "er") return; window.__onFlowTitle(name); };
  // 図の中で題名を変えたら、タブの名前も合わせる
  window.__onFlowTitle = (name) => { const id = cur; const f = flows.get(id); if (!f || !raw || f.name === name) return; flows.set(id, { ...f, name }); render(); raw.doc(B(id)).set(listData({ ...f, name })).catch(() => {}); };
  // フローチャート系の画面で種類を変えたとき（自由ボード ⇔ フローチャート ⇔ 付箋ボード ⇔ 画面遷移図。中身はそのまま）
  window.__onKindChange = async (k) => {
    const id = cur, f = flows.get(id); if (!f || !raw || !KINDS[k] || k === "kanban" || k === "er") throw new Error("変えられません");
    flows.set(id, { ...f, kind: k }); render();
    await raw.doc(B(id)).set(listData({ ...f, kind: k }));
  };
  const once = (path) => new Promise((res) => { if (!raw) return res({}); let un = null, done = false; un = raw.collection(path).onSnapshot((snap) => { if (done) return; done = true; const o = {}; for (const d of snap.docs) o[d.id] = d.data(); res(o); setTimeout(() => un && un(), 0); }, () => res({})); });
  // 複製：中身（図形・矢印・枠・題名・列・カード・メンバー）を新しい図に写す。コメントを選んだら、返信・リアクション・投票も
  //   最初の ER図（id "er"。中身はページの直下）は、表・線・枠・題名・付箋（コメントを選んだら、コメント・リアクションも）を、新しい ER図（みんな）に写す
  async function duplicate(id, name, withComments) {
    const isEr = id === "er", f = isEr ? { kind: "er" } : flows.get(id); if (!f || !raw || !canWrite) return;
    const kind = kindOf(f), nid = "f" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4), at = new Date().toISOString();
    name = (name || "").slice(0, 200) || nameOfBoard(id) + " のコピー";
    const priv = !!f.priv, meta = { name, at, kind, ...(uid ? { by: uid } : {}) }, from = isEr ? "" : B(id), to = priv ? privBase(nid) : `flows/${nid}`;
    const src = (c) => (isEr ? c : `${from}/${c}`);
    flows.set(nid, { ...meta, ...(priv ? { priv: true } : {}) }); fresh.add(nid); render();
    const colls = isEr ? ["tables", "edges", "frames", "meta", "notes", ...(withComments ? ["comments", "reactions"] : [])]
      : ["nodes", "links", "frames", "meta", "cols", "cards", "members", "tables", "edges", "notes", ...(withComments ? ["comments", "reactions", "votes"] : [])];
    try {
      await raw.doc(to).set(meta);
      for (const c of colls) for (const [did, d] of Object.entries(await once(src(c)))) await raw.doc(`${to}/${c}/${did}`).set(c === "meta" && did === "page" ? { ...d, title: name } : d);
      if (!(await once(`${to}/meta`)).page) await raw.doc(`${to}/meta/page`).set({ title: name, sub: "" });
    } catch (e) { flows.delete(nid); fresh.delete(nid); render(); try { await raw.doc(to).delete(); } catch (_) {} }
  }
  // バックアップ（JSON）：その図の中身を書き出す（履歴は入れない）
  async function download(id) {
    const isEr = id === "er", out = { type: isEr ? "er" : kindOf(flows.get(id)) };
    const erKind = isEr || kindOf(flows.get(id)) === "er";
    const colls = erKind ? ["tables", "edges", "frames", "meta", "notes", "comments", "reactions"] : SUBS.filter((c) => c !== "history" && !["tables", "edges", "notes"].includes(c));
    for (const c of colls) out[c] = await once(isEr ? c : `${B(id)}/${c}`);
    const name = nameOfBoard(id).replace(/[\\/:*?"<>|]/g, "_") + ".json";
    if (window.__flowSave) window.__flowSave(name, new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
  }
  const idsOf = (path) => new Promise((res) => { if (!raw) return res([]); let un = null; un = raw.collection(path).onSnapshot((snap) => { res(snap.docs.map((d) => d.id)); setTimeout(() => un && un(), 0); }, () => res([])); });
  // その場所の中身（変更の履歴の中身 histv/<版>/z/d も）を全部消す
  async function wipe(base) {
    for (const hid of await idsOf(`${base}/history`)) { try { await raw.doc(`${base}/histv/${hid}/z/d`).delete(); } catch (_) {} }
    for (const c of SUBS) for (const did of await idsOf(`${base}/${c}`)) { try { await raw.doc(`${base}/${c}/${did}`).delete(); } catch (_) {} }
  }
  async function remove(id) {
    if (!raw || isFav(id)) return;
    const base = B(id);
    if (marks.pin[id]) { const pin = { ...marks.pin }; delete pin[id]; marks = { ...marks, pin }; markQ = markQ.then(() => raw.doc(privBase("marks")).set(marks)).catch(() => {}); }
    if (cur === id) await show("home");
    fresh.delete(id); flows.delete(id); render();
    await wipe(base);
    try { await raw.doc(base).delete(); } catch (_) {}
  }
  // お気に入り・先頭に固定を変える（画面を先に変えて保存。保存は1つずつ順に）
  function setMark(id, what) {
    if (!marksOn()) return;
    const on = what === "fav" ? !marks.fav[id] : !marks.pin[id];
    const next = { fav: { ...marks.fav }, pin: { ...marks.pin } };
    if (what === "fav") { if (on) next.fav[id] = 1; else delete next.fav[id]; } else if (on) next.pin[id] = new Date().toISOString(); else delete next.pin[id];
    marks = next; render(); if (!pop.hidden) drawPop();
    toast(what === "fav" ? (on ? "お気に入りに入れました（お気に入りの間は消せません）" : "お気に入りから外しました") : on ? "一覧とタブの先頭に固定しました" : "先頭の固定を外しました", what === "fav" ? "star" : "pin");
    markQ = markQ.then(() => raw.doc(privBase("marks")).set(marks)).catch(() => toast("保存できませんでした。もう一度試してください", "close"));
  }
  // 自分だけに見せる（非公開）⇔ みんなに見せる：中身を全部、もう一方の場所へ写してから、もとの場所を消す。作った人だけ
  const moving = new Set();
  async function setPrivate(id, priv) {
    const f = flows.get(id); if (!f || !raw || !uid || !isMine(f) || !!f.priv === priv || moving.has(id)) return;
    moving.add(id); render();
    const from = B(id), to = priv ? privBase(id) : `flows/${id}`;
    try {
      for (const c of SUBS) for (const [did, d] of Object.entries(await once(`${from}/${c}`))) await raw.doc(`${to}/${c}/${did}`).set(d);
      for (const hid of await idsOf(`${from}/history`)) { const z = await once(`${from}/histv/${hid}/z`); if (z.d) await raw.doc(`${to}/histv/${hid}/z/d`).set(z.d); }
      const meta = listData({ ...f, by: f.by || uid });
      await raw.doc(to).set(meta);
      flows.set(id, { ...meta, ...(priv ? { priv: true } : {}) }); fresh.add(id);
      if (cur === id) { const k = kindOf(flows.get(id)); if (k === "kanban") window.__kanbanDb.setFlow(id, to); else window.__flowDb.setFlow(id, to); }
      await wipe(from);
      try { await raw.doc(from).delete(); } catch (_) {}
    } finally { moving.delete(id); render(); }
  }

  // ---- 図どうしのリンク（src/kit/links.ts が使う）：図の一覧・図の中身・その図のその物へ移る ----
  window.__boardHere = () => cur;
  window.__boards = async () => [...(mainGone ? [] : [{ id: "er", name: erTitle(), type: "er" }]), ...sorted().map(([id, f]) => ({ id, name: f.name || KINDS[kindOf(f)].name, type: kindOf(f) }))];
  window.__boardItems = async (id, type) => {
    if (id === "er") return { tables: await once("tables") };
    if (type === "kanban") return { cards: await once(`${B(id)}/cards`), cols: await once(`${B(id)}/cols`) };
    if (type === "er") return { tables: await once(`${B(id)}/tables`) };
    return { nodes: await once(`${B(id)}/nodes`) };
  };
  window.__goto = async (b, t) => {
    await show(b);
    if (!t) return;
    const k = cur === "er" ? "er" : kindOf(flows.get(cur)), app = k === "er" ? window.__erApp : k === "kanban" ? window.__kanbanApp : window.__flowApp;
    if (cur === b && app && app.focus) app.focus(t);
  };

  // ---- 読み込み ----
  (async () => {
    try { raw = await window.claude.use("db"); } catch (_) { raw = null; }
    try { const u = await window.claude.use("user"); const c = u ? await u.can("data.write") : null; canWrite = !!raw && c !== false; try { uid = u && u.id ? await u.id() : null; } catch (_) { uid = null; } } catch (_) { canWrite = !!raw; }
    render();
    if (!raw) { if (!loadedOnce) { loadedOnce = true; fromHash(); } return; }
    const rowOf = (v, priv) => ({ name: typeof v.name === "string" ? v.name : "", at: v.at, ...(KINDS[v.kind] ? { kind: v.kind } : {}), ...(typeof v.by === "string" ? { by: v.by } : {}), ...(priv ? { priv: true } : {}) });
    const merge = () => {
      if (!loadedS || !loadedM || !loadedP) return;
      const m = new Map([...shared, ...mine]);
      for (const id of [...fresh]) { const want = flows.get(id); if (m.has(id) && want && !!m.get(id).priv === !!want.priv) fresh.delete(id); else if (want) m.set(id, want); }
      flows = m;
      if (!loadedOnce) { loadedOnce = true; fromHash(); return; }
      if ((cur !== "er" && cur !== "home" && !flows.has(cur)) || (cur === "er" && mainGone)) show("home"); else render();
    };
    raw.collection("pageopts").onSnapshot((snap) => { const d = snap.docs.find((x) => x.id === "er"); mainGone = !!(d && d.data() && d.data().hidden); loadedP = true; merge(); }, () => { loadedP = true; merge(); });
    raw.collection("meta").onSnapshot((snap) => { const pg = snap.docs.find((d) => d.id === "page"); const t = pg && pg.data() && pg.data().title; mainTitle = typeof t === "string" && t.trim() ? t : null; render(); }, () => {});
    raw.collection("flows").onSnapshot((snap) => {
      const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (v && typeof v === "object") m.set(d.id, rowOf(v, false)); }
      shared = m; loadedS = true; merge();
    }, () => { loadedS = true; merge(); });
    if (uid) raw.collection("data/users/" + uid).onSnapshot((snap) => {
      const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (v && typeof v === "object" && /^f/.test(d.id) && KINDS[v.kind]) m.set(d.id, rowOf(v, true)); }
      const mk = snap.docs.find((d) => d.id === "marks"), mv = mk && mk.data(); // お気に入り・先頭に固定
      const obj = (o, ok) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([k, v]) => /^[A-Za-z0-9_-]{1,64}$/.test(k) && ok(v)));
      marks = { fav: obj(mv && mv.fav, (v) => v === 1 || v === true), pin: obj(mv && mv.pin, (v) => typeof v === "string" && v.length < 40) };
      mine = m; loadedM = true; merge();
    }, () => { loadedM = true; merge(); });
    else loadedM = true;
  })();
  render();
})();

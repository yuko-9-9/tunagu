/* アプリ「Tunagu」の上の帯。アーティファクト（ボードエディタ）の上のタブと同じ形にする（アプリだけ）
   1段目：Tunagu のアイコンと名前（一覧へ。アイコンは public/favicon.svg）。図の画面だけ（一覧の画面は src/client/list/App.svelte の .topbar が1段目）
   2段目：左はしに固定の「一覧」、その右に図のタブ（先頭に固定した図（固定した順）→ほかの図（作った順））、いちばん右に「＋ 新しい図」
   いま開いている図のタブには ⋯（お気に入り・先頭に固定・名前を変える・複製する・公開範囲を変える・バックアップを保存・この図を消す。お気に入りの間は消せない）
   図の一覧は /api/boards から読む（開いたとき・画面に戻ったとき・30秒ごと。一覧の画面では src/client/list/App.svelte が読んだものを tg:boards で受け取る）
   管理者（/api/me の admin）には、1段目の右に「管理者｜管理画面」を出す（押すと /admin）。ほかの人には何も出さない
   管理者が、ふだん見られない図を開いたときは、その図のタブも出す（/api/boards?with=<図>。タブに盾の印） */
(() => {
  "use strict";
  const BRAND = "Tunagu";
  const m = location.pathname.match(/^\/b\/([^/]+)/);
  const here = m ? decodeURIComponent(m[1]) : null; // null＝一覧の画面（管理画面も）
  const onAdmin = location.pathname === "/admin"; // 管理画面
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const withAs = (u) => (window.erProfile ? window.erProfile.withAs(u) : u);
  const CSS = `
.tg { flex: none; position: relative; z-index: 45; background: #fff; font-family: "Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif; color: #15171c; line-height: 1.5; }
.tg .ui-ic { width: 16px; height: 16px; flex: none; }
.tg-top { display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 16px; border-bottom: 1px solid #e4e6eb; }
.tg-brand { display: inline-flex; align-items: center; gap: 10px; font-weight: 700; font-size: 15px; letter-spacing: .04em; color: #15171c; text-decoration: none; border-radius: 8px; padding: 4px 6px; margin-left: -6px; }
.tg-brand:hover { background: #f4f5f7; }
.tg-admin { display: inline-flex; align-items: center; gap: 0; height: 30px; border-radius: 999px; background: #1d2540; color: #fff; text-decoration: none; font: 600 12.5px "Geist", "LINE Seed JP", "Hiragino Sans", system-ui, sans-serif; white-space: nowrap; flex: none; box-shadow: 0 1px 2px rgba(16,24,40,.18); }
.tg-admin b { display: inline-flex; align-items: center; gap: 6px; padding: 0 10px 0 9px; font-weight: 700; letter-spacing: .04em; }
.tg-admin b .ui-ic { width: 15px; height: 15px; color: #fbbf24; }
.tg-admin span { padding: 0 12px 0 10px; border-left: 1px solid rgba(255,255,255,.28); color: #dfe4f3; font-weight: 500; }
.tg-admin:hover { background: #2b3660; }
.tg-admin[aria-current="page"] span { color: #fff; text-decoration: underline; text-underline-offset: 3px; }
.tg-demo { display: inline-flex; align-items: center; gap: 5px; height: 30px; border: 1px solid #f0c36a; border-radius: 999px; background: #fff6df; color: #7a4d00; font: 700 12.5px "Geist", "LINE Seed JP", "Hiragino Sans", system-ui, sans-serif; padding: 0 11px; cursor: pointer; white-space: nowrap; flex: none; }
.tg-demo:hover, .tg-demo[aria-expanded="true"] { background: #ffecc0; }
.tg-demo .ui-ic { width: 14px; height: 14px; }
.tg-demo-m { max-width: min(320px, calc(100vw - 16px)); } .tg-demo-m p { margin: 4px 10px 6px; font-size: 12px; color: #4a5060; line-height: 1.7; }
.tg-row .vt .vt-adm { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 5px; background: #1d2540; color: #fbbf24; flex: none; margin-right: -2px; }
.tg-row .vt .vt-adm .ui-ic { width: 12px; height: 12px; }
.tg-brand .ui-ic { width: 18px; height: 18px; color: #3b3f48; }
.tg-brand .logo { width: 22px; height: 22px; flex: none; display: block; }
.tg-row { display: flex; align-items: center; min-height: 46px; background: #fff; border-bottom: 1px solid #e4e6eb; }
.tg-row .vt-pin { flex: none; display: flex; align-items: center; padding: 0 10px; height: 46px; border-right: 1px solid #e4e6eb; }
.tg-row .vt-tabs { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; padding: 0 10px; overflow-x: auto; scrollbar-width: thin; height: 46px; }
.tg-row .vt { display: inline-flex; align-items: center; gap: 7px; border: 0; background: none; padding: 6px 10px; border-radius: 9px; font: inherit; font-size: 12.5px; font-weight: 600; color: #5c6270; cursor: pointer; white-space: nowrap; max-width: 240px; text-decoration: none; }
.tg-row .vt:hover:not([aria-current="page"]) { background: #f4f5f7; color: #15171c; }
.tg-row .vt .ic { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; color: var(--kc, #5c6270); background: var(--kb, transparent); flex: none; }
.tg-row .vt .ic .ui-ic { width: 14px; height: 14px; }
.tg-row .vt .nm { overflow: hidden; text-overflow: ellipsis; }
.tg-row .vt .sk-badge { margin: 0 -2px 0 0; width: 18px; height: 18px; }
.tg-tw { display: flex; align-items: center; gap: 4px; min-width: 0; }
.tg-scope { flex: none; display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 8px; cursor: pointer; padding: 0; }
.tg-scope .ui-ic { width: 16px; height: 16px; }
.tg-scope:hover { filter: brightness(.95); box-shadow: 0 0 0 1px rgba(16,18,27,.12); }
.tg-scope.sk-all { color: #6b717d; background: #f1f2f5; } .tg-scope.sk-some { color: #2a3bb5; background: #e7ebff; } .tg-scope.sk-me { color: #a24a06; background: #fff0dc; }
.tg-row .vt-grp { display: inline-flex; align-items: center; border-radius: 10px; flex: none; }
.tg-row .vt-grp.on { background: #fff; box-shadow: 0 1px 2px rgba(16,18,27,.1), 0 0 0 1px #e1e4ea; }
.tg-row .vt-grp.on .vt { color: #15171c; font-weight: 700; }
.tg-row .vt-more { border: 0; background: none; border-radius: 7px; margin: 0 4px 0 -4px; padding: 4px 5px; cursor: pointer; color: #7a7f8a; display: grid; place-items: center; }
.tg-row .vt-more:hover, .tg-row .vt-more[aria-expanded="true"] { color: #15171c; background: #f1f2f5; }
.tg-row .vt.home { background: #f1f2f5; color: #15171c; font-weight: 700; padding: 6px 12px 6px 9px; }
.tg-row .vt.home .ic { width: 18px; height: 18px; background: none; color: inherit; }
.tg-row .vt.home .ic .ui-ic { width: 16px; height: 16px; }
.tg-row .vt.home:hover:not([aria-current="page"]) { background: #e8eaee; }
.tg-row .vt.home[aria-current="page"] { background: #15171c; color: #fff; }
.tg-row .vt.add { color: #3b4fd8; font-weight: 700; margin-left: 2px; flex: none; }
.tg-row .vt.add .ui-ic { width: 15px; height: 15px; }
.tg-row .none { font-size: 12px; color: #8a8f99; padding: 0 6px; white-space: nowrap; }
.tg-menu { position: fixed; z-index: 95; background: #fff; border: 1px solid #e4e6eb; border-radius: 12px; box-shadow: 0 14px 36px rgba(0,0,0,.16); padding: 6px; display: grid; min-width: 240px; font-family: "Geist", "LINE Seed JP", "Hiragino Sans", system-ui, sans-serif; line-height: 1.5; }
.tg-menu[hidden] { display: none; }
.tg-menu button, .tg-menu a { display: flex; align-items: center; gap: 10px; border: 0; background: none; font: inherit; font-size: 13.5px; padding: 8px 10px; border-radius: 8px; cursor: pointer; text-align: left; color: #15171c; text-decoration: none; }
.tg-menu button:hover, .tg-menu a:hover, .tg-menu button:focus-visible, .tg-menu a:focus-visible { background: #f1f1ed; outline: none; }
.tg-menu .ui-ic { width: 17px; height: 17px; color: #55554f; flex: none; }
.tg-menu small { display: block; font-size: 11px; color: #5c6270; line-height: 1.4; }
.tg-menu .danger, .tg-menu .danger .ui-ic { color: #c0392b; }
.tg-menu hr { border: 0; border-top: 1px solid #e4e6eb; margin: 4px 2px; }
.tg-menu button:disabled { opacity: .55; cursor: not-allowed; } .tg-menu button:disabled:hover { background: none; }
.tg-row .vt-sep { flex: none; width: 1px; height: 22px; background: #d5d8de; margin: 0 4px; }
.tg-modal { position: fixed; inset: 0; z-index: 100; background: rgba(30,32,36,.4); display: grid; place-items: center; padding: 20px; font-family: "Geist", "LINE Seed JP", "Hiragino Sans", system-ui, sans-serif; color: #15171c; line-height: 1.7; font-size: 14px; }
.tg-modal[hidden] { display: none; }
.tg-modal .box { background: #fff; border-radius: 16px; width: min(460px, 100%); max-height: 92vh; overflow: auto; box-shadow: 0 18px 60px rgba(0,0,0,.25); padding: 20px 22px 18px; }
.tg-modal .box-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 4px; }
.tg-modal h2 { font-size: 17px; margin: 0; display: flex; align-items: center; gap: 8px; }
.tg-modal h2 .ui-ic { width: 18px; height: 18px; }
.tg-modal .x { border: 0; background: none; width: 34px; height: 34px; border-radius: 8px; cursor: pointer; color: #6b6b66; display: grid; place-items: center; }
.tg-modal .x:hover { background: #f0f0ec; color: #15171c; }
.tg-modal .lead { margin: 0 0 14px; color: #5c6270; font-size: 12.5px; }
.tg-modal label.f { display: grid; gap: 4px; font-size: 12px; color: #5c6270; margin-bottom: 12px; }
.tg-modal label.f input { font: inherit; font-size: 14px; color: #15171c; border: 1px solid #d6d9e0; border-radius: 10px; padding: 8px 11px; }
.tg-modal label.f input:focus { outline: none; border-color: #3b4fd8; box-shadow: 0 0 0 3px rgba(59,79,216,.15); }
.tg-modal .check { display: flex; gap: 10px; align-items: flex-start; border: 1px solid #e4e6eb; border-radius: 10px; padding: 10px 12px; margin: 0 0 14px; cursor: pointer; font-size: 13px; }
.tg-modal .check input { margin-top: 3px; width: 16px; height: 16px; accent-color: #3b4fd8; }
.tg-modal .check small, .tg-modal .scope small { display: block; font-size: 11.5px; color: #5c6270; line-height: 1.5; }
.tg-modal .scope { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 2px 0 14px; }
.tg-modal .scope button { display: flex; gap: 10px; align-items: flex-start; text-align: left; border: 1.5px solid #e4e6eb; background: #fff; border-radius: 12px; padding: 10px 12px; font: inherit; color: #15171c; cursor: pointer; }
.tg-modal .scope button:hover { border-color: #b9c9ee; background: #f8faff; }
.tg-modal .scope button[aria-checked="true"] { border-color: #3b4fd8; background: #eef3ff; box-shadow: inset 0 0 0 1px #3b4fd8; }
.tg-modal .scope .ui-ic { width: 18px; height: 18px; margin-top: 1px; color: #4a5060; flex: none; }
.tg-modal .scope b { display: block; font-size: 13.5px; }
.tg-modal .note { display: flex; gap: 8px; align-items: flex-start; background: #f5f7fb; border-radius: 10px; padding: 10px 12px; font-size: 12.5px; margin: 0 0 14px; line-height: 1.6; }
.tg-modal .note .ui-ic { width: 17px; height: 17px; color: #3b4fd8; margin-top: 2px; flex: none; }
.tg-modal .note.warn { background: #fdf0ee; } .tg-modal .note.warn .ui-ic { color: #c0392b; }
.tg-modal .bar { display: flex; justify-content: flex-end; align-items: center; gap: 8px; }
.tg-modal .msg { margin-right: auto; font-size: 12.5px; min-height: 1.4em; } .tg-modal .msg.err { color: #c0392b; }
.tg-modal .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid #dfe2e8; background: #fff; border-radius: 10px; padding: 8px 14px; font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; color: #15171c; white-space: nowrap; }
.tg-modal .btn:hover:not(:disabled) { background: #f1f1ed; }
.tg-modal .btn.primary { background: #15171c; color: #fff; border-color: #15171c; } .tg-modal .btn.primary:hover:not(:disabled) { background: #333; }
.tg-modal .btn.danger { background: #c0392b; color: #fff; border-color: #c0392b; } .tg-modal .btn.danger:hover:not(:disabled) { background: #a93226; }
.tg-modal .btn:disabled { opacity: .45; cursor: default; }
.tg-modal .btn .ui-ic { width: 17px; height: 17px; }
.tg-modal a { color: #3b4fd8; }
.tg-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: #1a1a1a; color: #fff; border-radius: 10px; padding: 9px 16px; font: 13px "Geist", "LINE Seed JP", system-ui, sans-serif; box-shadow: 0 8px 24px rgba(0,0,0,.2); z-index: 110; display: flex; align-items: center; gap: 8px; }
.tg-toast[hidden] { display: none; }
.tg-toast .ui-ic { width: 17px; height: 17px; }`;

  function start() {
    const UI = window.UIKit; if (!UI) return;
    const IC = (n) => UI.icon(n), K = UI.KINDS;
    const SK: Window["ShareKit"] = window.ShareKit || { label: (b) => (b && b.private ? { scope: "me", text: "自分だけ", ic: "lock" } : { scope: "all", text: "みんな", ic: "users" }), badge: () => "", html: () => "", mount: () => ({ problem: () => "公開範囲の部品を読めませんでした。ページを読み直してください", showProblem() {}, value: () => ({}) }), done: () => "" } as any;
    const kindOf = (t) => (K[t] ? t : "er");
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

    // ---- 帯を置く ----
    const row = document.createElement("nav");
    row.className = "tg-row"; row.setAttribute("aria-label", "図の切りかえ");
    let wrap: HTMLElement;
    const topbar = !here && document.querySelector<HTMLElement>(".topbar");
    if (topbar) { topbar.appendChild(row); wrap = topbar; } // 一覧の画面：.topbar（⌂ Tunagu・自分のアイコン）の下にくっつける
    else {
      wrap = document.createElement("div"); wrap.className = "tg";
      wrap.innerHTML = `<div class="tg-top"><a class="tg-brand" href="${esc(withAs("/"))}" title="図の一覧へ"><img class="logo" src="/favicon.svg" alt="" width="22" height="22">${esc(BRAND)}</a><span style="flex:1"></span></div>`;
      if (window.HelpKit) wrap.querySelector<HTMLElement>(".tg-top").appendChild(window.HelpKit.button()); // 使い方（絵つき。src/kit/help.ts）
      wrap.appendChild(row);
      document.body.prepend(wrap);
      document.querySelectorAll<HTMLElement>("a.back").forEach((a) => { a.hidden = true; a.style.display = "none"; });
    }
    if (!here) document.querySelectorAll<HTMLElement>(".topbar a.brand").forEach((a) => a.setAttribute("href", withAs("/")));
    if (topbar && window.HelpKit && !onAdmin) { const me = topbar.querySelector<HTMLElement>("#me"), b = window.HelpKit.button(); if (me) me.parentNode.insertBefore(b, me); else topbar.querySelector<HTMLElement>(".in").appendChild(b); } // 一覧の右上にも「使い方」

    // ---- 管理者：1段目の右に「管理者｜管理画面」（押すと /admin）。/api/me の admin を見て出す（ほかの人には出さない） ----
    function drawAdmin(me) {
      if (!me || !me.admin || document.querySelector<HTMLElement>(".tg-admin")) return;
      const a = document.createElement("a"); a.className = "tg-admin"; a.href = withAs("/admin");
      a.title = "管理者としてログインしています。押すと、すべての図の一覧（管理画面）を開きます";
      a.innerHTML = `<b>${IC("shield")}管理者</b><span>管理画面</span>`;
      if (onAdmin) a.setAttribute("aria-current", "page");
      const host = topbar ? topbar.querySelector<HTMLElement>(".in") : wrap.querySelector<HTMLElement>(".tg-top");
      const before = host.querySelector<HTMLElement>(".hk-btn, #me"); // 「使い方」とアカウントの左
      if (before) host.insertBefore(a, before); else host.appendChild(a);
    }
    // ---- デモ版（ログインなし。/api/me の demo）：1段目の右に「デモ版 ▾」。ほかの人として開く・最初からやり直す ----
    function drawDemo(me) {
      if (!me || !me.demo || document.querySelector<HTMLElement>(".tg-demo")) return;
      const D = me.demo, now = D.people.find((p) => p.key === D.as) || D.people[0];
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "tg-demo";
      btn.setAttribute("aria-haspopup", "true"); btn.setAttribute("aria-expanded", "false");
      btn.innerHTML = `デモ版${D.as ? `：${esc(now.name)}` : ""}${IC("chevron")}`;
      const pop = document.createElement("div"); pop.className = "tg-menu tg-demo-m"; pop.hidden = true;
      const url = (key) => { const u = new URL(location.href); if (key) u.searchParams.set("as", key); else u.searchParams.delete("as"); return u.pathname + u.search; };
      pop.innerHTML = `<p>ログインなしで自由に触れます。図はこのブラウザだけのもので、ほかの人には見えません。始めてから${D.days}日で消えます。</p><hr>
        ${D.people.filter((p) => p.key !== D.as).map((p) => `<a href="${esc(url(p.key))}" target="_blank" rel="noopener">${IC("users")}<span>「${esc(p.name)}」として開く<small>新しいタブで。並べると、2人で同時に直す様子を試せます</small></span></a>`).join("")}
        <hr><button type="button" class="danger" data-restart="1">${IC("history")}<span>最初からやり直す<small>今の図をすべて消して、見本の図に戻します</small></span></button>`;
      document.body.appendChild(pop);
      const close = (focus?) => { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); if (focus) btn.focus(); };
      btn.addEventListener("click", () => {
        if (!pop.hidden) return close();
        pop.hidden = false; btn.setAttribute("aria-expanded", "true");
        const r = btn.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + "px"; pop.style.top = r.bottom + 6 + "px";
      });
      pop.addEventListener("click", (ev) => {
        if ((ev.target as Element).closest<HTMLElement>("a")) return close();
        const b = (ev.target as Element).closest<HTMLElement>("[data-restart]"); if (!b) return;
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.querySelector<HTMLElement>("span").innerHTML = "もう一度押すと、すべて消えます<small>元に戻せません</small>"; return; }
        const f = document.createElement("form"); f.method = "post"; f.action = "/demo/restart"; document.body.appendChild(f); f.submit();
      });
      for (const el of [btn, pop] as HTMLElement[]) el.addEventListener("keydown", (ev) => { if (pop.hidden) return; ev.stopPropagation(); if (ev.key === "Escape") { ev.preventDefault(); close(true); } });
      document.addEventListener("pointerdown", (ev) => { if (!pop.hidden && !pop.contains(ev.target as Node) && !btn.contains(ev.target as Node)) close(); }, true);
      const host = topbar ? topbar.querySelector<HTMLElement>(".in") : wrap.querySelector<HTMLElement>(".tg-top"), before = host.querySelector<HTMLElement>(".hk-btn, #me");
      if (before) host.insertBefore(btn, before); else host.appendChild(btn);
    }
    window.addEventListener("tg:me", (ev) => { drawAdmin((ev as CustomEvent).detail); drawDemo((ev as CustomEvent).detail); });
    if (window.erProfile && window.erProfile.me()) { drawAdmin(window.erProfile.me()); drawDemo(window.erProfile.me()); }

    // ---- タブ ----
    let list = null, sig = "", centered = false;
    const titleIn = here ? document.querySelector<HTMLInputElement>("#h-title, header #title") : null; // 図の画面の題名の欄（ER図は #h-title）
    const nameOf = (b) => (b.id === here && titleIn && titleIn.value.trim()) || b.name || K[kindOf(b.type)].name;
    function render() {
      const keep = centered && row.querySelector<HTMLElement>(".vt-tabs") ? row.querySelector<HTMLElement>(".vt-tabs").scrollLeft : null;
      const tab = (b) => {
        const on = b.id === here, k = K[kindOf(b.type)], name = nameOf(b);
        return `<span class="vt-grp${on ? " on" : ""}"><a class="vt" href="${esc(withAs("/b/" + b.id))}" ${on ? 'aria-current="page"' : ""} title="${esc(name)}（${k.name}）${b.adm ? "。管理者として開いています" : ""}"><span class="ic" style="--kc:${k.fg};--kb:${k.bg}">${IC(k.ic)}</span>${b.adm ? `<span class="vt-adm" role="img" aria-label="管理者として開いています">${IC("shield")}</span>` : ""}${SK.badge(b)}<span class="nm">${esc(name)}</span></a>${on ? `<button type="button" class="vt-more" aria-haspopup="menu" aria-expanded="false" aria-label="この図の操作">${IC("more")}</button>` : ""}</span>`;
      };
      const pinN = list ? list.filter((b) => b.pin).length : 0;
      const tabs = list === null ? `<span class="none">読み込み中…</span>` : list.map((b, i) => tab(b) + (pinN && i === pinN - 1 && i < list.length - 1 ? `<span class="vt-sep" aria-hidden="true"></span>` : "")).join("");
      row.innerHTML = `<div class="vt-pin"><a class="vt home" href="${esc(withAs("/"))}" ${here || onAdmin ? "" : 'aria-current="page"'} title="図の一覧（いつも左はしにあります）"><span class="ic">${IC("grid")}</span><span class="nm">一覧</span></a></div>`
        + `<div class="vt-tabs">${tabs}<a class="vt add" href="${esc(withAs("/#new"))}" data-add="1">${IC("plus")}新しい図</a></div>`;
      const strip = row.querySelector<HTMLElement>(".vt-tabs");
      if (keep !== null) strip.scrollLeft = keep;
      else if (list !== null) { centered = true; const on = row.querySelector<HTMLElement>(".vt-grp.on"); if (on) strip.scrollLeft = Math.max(0, on.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + on.offsetWidth / 2); }
    }
    function setList(arr) {
      const next = (arr || []).slice().sort((a, b) => (a.pin ? 0 : 1) - (b.pin ? 0 : 1) || (a.pin && b.pin ? String(a.pin).localeCompare(String(b.pin)) : 0) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || (a.id < b.id ? -1 : 1));
      const s = JSON.stringify(next.map((b) => [b.id, b.name, b.type, b.private, b.scope, b.shareN, b.mine, b.claim, b.adm, b.other, b.fav, b.pin]));
      if (s === sig && list) return; sig = s; list = next; render(); drawScope();
    }
    async function load() {
      try { const res = await fetch(withAs("/api/boards" + (here ? "?with=" + encodeURIComponent(here) : ""))); const stop = res.headers.get("x-tg-stop"); if (stop) return location.replace(stop); if (res.ok) setList(await res.json()); else if (list === null) setList([]); }
      catch (_) { if (list === null) setList([]); }
    }
    render(); load();
    window.addEventListener("tg:boards", (ev) => setList((ev as CustomEvent).detail)); // 一覧の画面が読み直したとき
    window.addEventListener("focus", load);
    setInterval(() => { if (document.visibilityState === "visible") load(); }, 30000);
    if (titleIn) titleIn.addEventListener("input", () => { const nm = row.querySelector<HTMLElement>(".vt-grp.on .nm"); if (nm) nm.textContent = nameOf(list.find((b) => b.id === here) || {}); });

    row.addEventListener("click", (ev) => {
      const add = (ev.target as Element).closest<HTMLElement>("[data-add]");
      if (add && !here && typeof window.__tgOpenCreate === "function") { ev.preventDefault(); return window.__tgOpenCreate(); }
      const more = (ev.target as Element).closest<HTMLElement>(".vt-more"); if (more) { ev.preventDefault(); return menu.hidden ? openMenu(more) : closeMenu(); }
    });
    // 今の図のタブをダブルクリック → 題名の欄で名前を直す（アーティファクトのタブと同じ）
    row.addEventListener("dblclick", (ev) => { if ((ev.target as Element).closest<HTMLElement>(".vt-grp.on .vt")) { ev.preventDefault(); renameHere(); } });

    // ---- 図の画面：題名の前に公開範囲のアイコン（押すと公開範囲を変える。変えられるのは作った人だけ） ----
    let scopeBtn = null;
    function drawScope() {
      const b = here && titleIn ? (list || []).find((x) => x.id === here) : null; if (!b) return;
      if (!scopeBtn) {
        const w = document.createElement("span"); w.className = "tg-tw"; w.style.flex = getComputedStyle(titleIn).flex;
        titleIn.parentNode.insertBefore(w, titleIn);
        scopeBtn = document.createElement("button"); scopeBtn.type = "button";
        w.append(scopeBtn, titleIn); titleIn.style.flex = "1 1 auto"; titleIn.style.minWidth = "0";
        scopeBtn.addEventListener("click", () => { const c = cur(); if (!c) return; if (c.mine) openScope(); else toast(`公開範囲：${SK.label(c).text}（変えられるのは、この図を作った人だけです）`, SK.label(c).ic); });
      }
      const L = SK.label(b), t = `公開範囲：${L.text}${b.mine ? "（押すと変えられます）" : ""}`;
      scopeBtn.className = "tg-scope sk-" + L.scope; scopeBtn.innerHTML = IC(L.ic); scopeBtn.title = t; scopeBtn.setAttribute("aria-label", t);
    }

    // ---- ⋯ のメニュー（今の図だけ） ----
    const menu = document.createElement("div"); menu.className = "tg-menu"; menu.setAttribute("role", "menu"); menu.hidden = true; document.body.appendChild(menu);
    let menuBtn = null;
    const cur = () => (list || []).find((b) => b.id === here);
    function openMenu(btn?) {
      const b = cur(); if (!b) return;
      menuBtn = btn; btn.setAttribute("aria-expanded", "true");
      menu.innerHTML = `<button type="button" role="menuitem" data-op="fav">${IC("star")}${b.fav ? "お気に入りから外す" : "お気に入りに入れる"}</button>
        <button type="button" role="menuitem" data-op="pin">${IC("pin")}<span>${b.pin ? "先頭の固定を外す" : "一覧の先頭に固定する"}<small>自分の一覧とタブだけ</small></span></button>
        <hr>
        <button type="button" role="menuitem" data-op="rename">${IC("rename")}名前を変える</button>
        <button type="button" role="menuitem" data-op="dup">${IC("copy")}複製する</button>
        ${b.mine ? `<button type="button" role="menuitem" data-op="scope">${IC(SK.label(b).ic)}<span>公開範囲を変える<small>今：${esc(SK.label(b).text)}</small></span></button>` : ""}
        <hr>
        <a role="menuitem" href="${esc(withAs("/api/b/" + here + "/export"))}" download data-op="dl">${IC("download")}<span>バックアップを保存<small>今の中身を JSON ファイルに</small></span></a>
        <hr>
        ${b.fav ? `<button type="button" role="menuitem" class="danger" data-op="delete" disabled title="お気に入りを外すと消せます">${IC("trash")}<span>この図を消す<small>お気に入りを外すと消せます</small></span></button>`
          : `<button type="button" role="menuitem" class="danger" data-op="delete">${IC("trash")}この図を消す</button>`}`;
      menu.hidden = false;
      const r = btn.getBoundingClientRect(), w = menu.offsetWidth;
      menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px"; menu.style.top = r.bottom + 6 + "px";
      menu.querySelector<HTMLElement>("button, a").focus();
    }
    function closeMenu(focus?) { menu.hidden = true; if (menuBtn) { menuBtn.setAttribute("aria-expanded", "false"); if (focus) menuBtn.focus(); } menuBtn = null; }
    menu.addEventListener("click", (ev) => {
      const it = (ev.target as Element).closest<HTMLElement>("[data-op]"); if (!it || (it as HTMLButtonElement).disabled) return;
      const op = it.dataset.op; closeMenu();
      if (op === "dl") return toast("バックアップを保存しました", "download");
      if (op === "fav" || op === "pin") return markHere(op);
      if (op === "rename") return renameHere();
      if (op === "dup") return openDup();
      if (op === "scope") return openScope();
      if (op === "delete") return openDelete();
    });
    menu.addEventListener("keydown", (ev) => {
      ev.stopPropagation(); // 図の画面のショートカットに渡さない
      const items = [...menu.querySelectorAll<HTMLElement>("a, button:not(:disabled)")], i = items.indexOf(document.activeElement as HTMLElement);
      if (ev.key === "Escape") { ev.preventDefault(); closeMenu(true); }
      if (ev.key === "ArrowDown") { ev.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (ev.key === "ArrowUp") { ev.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
    document.addEventListener("pointerdown", (ev) => { if (!menu.hidden && !menu.contains(ev.target as Node) && !(ev.target as Element).closest<HTMLElement>(".vt-more")) closeMenu(); }, true);

    // ---- ダイアログ・知らせ ----
    const modal = document.createElement("div"); modal.className = "tg-modal"; modal.hidden = true; document.body.appendChild(modal);
    const toastEl = document.createElement("div"); toastEl.className = "tg-toast"; toastEl.setAttribute("role", "status"); toastEl.hidden = true; document.body.appendChild(toastEl);
    let toastT = null, lastFocus = null;
    function toast(text, ic = "check") { toastEl.innerHTML = IC(ic) + esc(text); toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.hidden = true), 3200); }
    const $m = <T extends HTMLElement = HTMLElement>(sel: string) => modal.querySelector<T>(sel);
    function openModal(title, ic, body) {
      lastFocus = document.activeElement;
      modal.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="tg-mh"><div class="box-top"><h2 id="tg-mh">${IC(ic)}${esc(title)}</h2><button type="button" class="x" data-x="1" aria-label="閉じる">${IC("close")}</button></div>${body}</div>`;
      modal.hidden = false;
    }
    function closeModal() { modal.hidden = true; modal.innerHTML = ""; if (lastFocus && lastFocus.isConnected) lastFocus.focus(); }
    modal.addEventListener("click", (ev) => {
      if (ev.target === modal || (ev.target as Element).closest<HTMLElement>("[data-x]")) return closeModal();
      const sc = (ev.target as Element).closest<HTMLElement>("[data-scope]"); if (sc) sc.parentElement.querySelectorAll<HTMLElement>("[data-scope]").forEach((x) => x.setAttribute("aria-checked", String(x === sc)));
    });
    modal.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Escape") { ev.preventDefault(); closeModal(); } });
    const bar = (okIc, okText, cls = "primary") => `<div class="bar"><span class="msg" id="tg-msg" role="status"></span><button type="button" class="btn" data-x="1" id="tg-cancel">やめる</button><button type="button" class="btn ${cls}" id="tg-ok">${IC(okIc)}${okText}</button></div>`;
    const fail = (text, e) => { const msg = $m("#tg-msg"); msg.className = "msg err"; msg.textContent = text + "：" + (e && e.message ? e.message : e); $m<HTMLButtonElement>("#tg-ok").disabled = false; };
    async function api(path, opts: Dict = {}) {
      const res = await fetch(withAs(path), { ...opts, headers: { "content-type": "application/json", ...(opts.headers || {}) } });
      if (!res.ok) throw new Error((await res.text()) || res.status as any);
      return res.json();
    }

    // 名前を変える：図の画面の題名の欄で直す（題名を直すと一覧の名前も変わる）
    function renameHere() {
      if (!titleIn) return;
      titleIn.focus(); titleIn.select();
    }
    // 複製する（一覧の画面の「複製する」と同じ）
    function openDup() {
      const b = cur(); if (!b) return; const name0 = nameOf(b);
      openModal("複製する", "copy", `<p class="lead">「${esc(name0)}」と同じ中身の図をもう1つ作ります。変更の履歴は引き継ぎません。</p>
        <label class="f">新しい図の名前<input type="text" id="tg-name" value="${esc(name0 + " のコピー")}" maxlength="200" autocomplete="off"></label>
        <label class="check"><input type="checkbox" id="tg-cm"><span><b>コメントも引き継ぐ</b><small>返信・リアクション・投票も一緒に写します</small></span></label>${bar("copy", "複製する")}`);
      const go = async () => {
        const name = $m<HTMLInputElement>("#tg-name").value.trim().slice(0, 200) || name0 + " のコピー", withCm = $m<HTMLInputElement>("#tg-cm").checked, msg = $m("#tg-msg");
        $m<HTMLButtonElement>("#tg-ok").disabled = true; msg.className = "msg"; msg.textContent = "複製しています…";
        try {
          const content = await api(`/api/b/${here}/export`); const type = content.type || b.type; delete content.type;
          if (!withCm) for (const c of ["comments", "reactions", "votes"]) delete content[c];
          content.meta = { ...(content.meta || {}), page: { ...((content.meta || {}).page || {}), title: name } };
          const nb = await api("/api/boards", { method: "POST", body: JSON.stringify({ name, type, ...(await scopeForCopy(b)) }) }); // 複製は、もとの図と同じ公開範囲
          await api(`/api/b/${nb.id}/import`, { method: "POST", body: JSON.stringify(content) });
          closeModal(); toast("複製しました。上のタブに足しました", "copy"); load();
        } catch (e: any) { fail("複製できませんでした", e); }
      };
      $m<HTMLButtonElement>("#tg-ok").onclick = go; $m<HTMLInputElement>("#tg-name").addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.isComposing) go(); });
      setTimeout(() => { $m<HTMLInputElement>("#tg-name").focus(); $m<HTMLInputElement>("#tg-name").select(); }, 20);
    }
    // 公開範囲（みんな／選んだ人だけ／自分だけ。src/kit/share.ts）。作った人が記録されていない図（公開範囲の機能より前に作った図）は、最初に変えた人が作った人になる
    const myId = () => (window.erProfile && window.erProfile.me() ? window.erProfile.me().id : null);
    async function openScope() {
      const b = cur(); if (!b) return;
      let info: Partial<import("../shared/types").ShareInfo> = { scope: SK.label(b).scope, people: [] };
      try { info = await api(`/api/boards/${here}/share`); } catch (_) {}
      const cx = SK.ctx ? SK.ctx(info, myId()) : { meId: myId(), who: "" }; // ほかの人が作った図（管理者が変えるとき）は「作った人（名前）」の言い方にする
      openModal("公開範囲", "lock", `<p class="lead">「${esc(nameOf(b))}」を見られる人を選びます。${cx.who ? `作った人：${esc(cx.who)}` : "変えられるのは、この図を作った人だけです。"}</p>
        ${b.claim ? `<div class="note">${IC("user")}<span>この図は、公開範囲の機能より前に作ったので、作った人が記録されていません。変えると、あなたが作った人として記録され、そのあとはあなただけが変えられます。</span></div>` : ""}
        <div id="tg-scope">${SK.html(info.scope, cx.who)}</div>${bar("check", "変える")}`);
      const ctl = SK.mount($m("#tg-scope"), { scope: info.scope, people: info.people, meId: cx.meId, who: cx.who, api });
      $m<HTMLButtonElement>("#tg-ok").onclick = async () => {
        const pr = ctl.problem(); if (pr) { ctl.showProblem(pr); return; }
        const v = ctl.value(); $m<HTMLButtonElement>("#tg-ok").disabled = true;
        try { await api(`/api/boards/${here}`, { method: "PATCH", body: JSON.stringify(v) }); closeModal(); toast(SK.done(v, cx.who), SK.label(v).ic); load(); }
        catch (e: any) { fail("変えられませんでした", e); }
      };
    }
    // 複製するとき：もとの図の公開範囲をそのまま写す（「選んだ人だけ」なら同じ人。もとの図を作った人も入れる）
    async function scopeForCopy(b) {
      const sc = SK.label(b).scope; if (sc !== "some") return { scope: sc };
      const info = await api(`/api/boards/${b.id}/share`), me = myId(), ps = [...info.people, ...(info.owner ? [info.owner] : [])].filter((p) => p.id !== me);
      return { scope: "some", share: ps.filter((p) => p.joined).map((p) => p.id), emails: ps.filter((p) => !p.joined && p.email).map((p) => p.email) };
    }
    // お気に入り・先頭に固定（人ごと。サーバーに残す）
    async function markHere(what) {
      const b = cur(); if (!b) return;
      const on = what === "fav" ? !b.fav : !b.pin;
      try {
        const r = await api(`/api/boards/${here}/mark`, { method: "PUT", body: JSON.stringify({ [what]: on }) });
        setList(list.map((x) => (x.id === here ? { ...x, fav: r.fav, pin: r.pin || undefined } : x)));
        toast(what === "fav" ? (on ? "お気に入りに入れました（お気に入りの間は消せません）" : "お気に入りから外しました") : on ? "一覧とタブの先頭に固定しました" : "先頭の固定を外しました", what === "fav" ? "star" : "pin");
      } catch (e: any) { toast("変えられませんでした：" + (e && e.message || ""), "close"); }
    }
    // この図を消す → 一覧へ
    function openDelete() {
      const b = cur(); if (!b) return;
      if (b.fav) return toast("お気に入りの間は消せません。先にお気に入りを外してください", "star");
      openModal("この図を消しますか？", "trash", `<div class="note warn">${IC("trash")}<span>「${esc(nameOf(b))}」を消すと、中身・コメント・履歴も全部消えて、元に戻せません。</span></div>
        <p class="lead">念のため残すなら、先に <a href="${esc(withAs("/api/b/" + here + "/export"))}" download>バックアップを保存</a> してください。</p>${bar("trash", "消す", "danger")}`);
      $m<HTMLButtonElement>("#tg-ok").onclick = async () => {
        $m<HTMLButtonElement>("#tg-ok").disabled = true;
        try { await api(`/api/boards/${here}`, { method: "DELETE" }); location.href = withAs("/"); }
        catch (e: any) { fail("消せませんでした", e); }
      };
      setTimeout(() => $m("#tg-cancel").focus(), 20);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

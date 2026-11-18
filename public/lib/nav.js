/* 図の画面（/b/<id>）の左上：「⌂ 一覧」と「ほかの図へ移る」。アプリだけ（src/index.js が /b/ の画面に入れる）
   今までの「← 図の一覧」（a.back）の場所に出す。一覧は開いたときに /api/boards から読む */
(() => {
  "use strict";
  const m = location.pathname.match(/^\/b\/([^/]+)/); if (!m) return;
  const here = m[1];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const withAs = (u) => (window.erProfile ? window.erProfile.withAs(u) : u);
  const CSS = `
.ernav { display: inline-flex; align-items: center; gap: 2px; background: #f1f1ed; border-radius: 10px; padding: 2px; position: relative; flex: none; font-family: inherit; }
.ernav a, .ernav > button { display: inline-flex; align-items: center; gap: 5px; border: 0; background: none; border-radius: 8px; padding: 4px 9px; font: inherit; font-size: 12.5px; font-weight: 700; color: #3b3b37; text-decoration: none; cursor: pointer; white-space: nowrap; line-height: 1.5; }
.ernav a:hover, .ernav > button:hover, .ernav > button[aria-expanded="true"] { background: #fff; color: #1a1a1a; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.ernav .ui-ic { width: 16px; height: 16px; }
.ernav .sep { width: 1px; height: 16px; background: #d6d6d0; }
.ernav-pop { position: fixed; z-index: 90; width: 320px; max-height: min(70vh, 520px); display: flex; flex-direction: column; background: #fff; border: 1px solid #e2e2de; border-radius: 12px; box-shadow: 0 14px 36px rgba(0,0,0,.18); font-family: "Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif; font-size: 13px; color: #1a1a1a; }
.ernav-pop[hidden] { display: none; }
.ernav-pop .s { display: flex; align-items: center; gap: 6px; margin: 8px; padding: 0 9px; border: 1px solid #d6d6d0; border-radius: 9px; color: #8a8a83; }
.ernav-pop .s:focus-within { border-color: #305bab; }
.ernav-pop .s input { border: 0; outline: none; font: inherit; font-size: 13px; padding: 7px 0; flex: 1; background: none; color: #1a1a1a; }
.ernav-pop ul { list-style: none; margin: 0; padding: 0 6px 6px; overflow: auto; flex: 1; }
.ernav-pop li a { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 8px; color: inherit; text-decoration: none; }
.ernav-pop li a:hover, .ernav-pop li a:focus-visible, .ernav-pop li a.act { background: #f1f1ed; outline: none; }
.ernav-pop li a[aria-current="page"] { background: #eef3ff; }
.ernav-pop .k { width: 28px; height: 28px; border-radius: 7px; display: grid; place-items: center; flex: none; }
.ernav-pop .k .ui-ic { width: 16px; height: 16px; }
.ernav-pop .n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
.ernav-pop .t { font-size: 11px; color: #6b6b66; white-space: nowrap; }
.ernav-pop .lk { display: inline-grid; color: #8a8f99; } .ernav-pop .lk .ui-ic { width: 13px; height: 13px; }
.ernav-pop .f { border-top: 1px solid #e2e2de; padding: 6px; display: grid; gap: 2px; }
.ernav-pop .f a { display: flex; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 8px; color: inherit; text-decoration: none; font-weight: 700; }
.ernav-pop .f a:hover, .ernav-pop .f a:focus-visible { background: #f1f1ed; outline: none; }
.ernav-pop .f .ui-ic { width: 16px; height: 16px; }
.ernav-pop .none { padding: 10px 12px; color: #6b6b66; }`;
  function start() {
    const UI = window.UIKit; if (!UI) return;
    const IC = (n) => UI.icon(n);
    const back = document.querySelector("a.back"); if (!back) return;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const nav = document.createElement("nav");
    nav.className = "ernav"; nav.setAttribute("aria-label", "図の移動");
    nav.innerHTML = `<a href="${esc(withAs("/"))}" title="図の一覧へ">${IC("grid")}一覧</a><span class="sep" aria-hidden="true"></span><button type="button" aria-haspopup="dialog" aria-expanded="false" title="ほかの図へ移る">${IC("swap")}ほかの図${IC("chevron")}</button>`;
    back.hidden = true; back.style.display = "none";
    back.after(nav);
    // ER図の画面では、題名の上の行に置く
    if (getComputedStyle(back.parentElement).display === "block") nav.style.marginBottom = "4px";
    const pop = document.createElement("div"); pop.className = "ernav-pop"; pop.hidden = true; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "ほかの図へ移る");
    pop.innerHTML = `<label class="s">${IC("search")}<input type="search" placeholder="図の名前で探す" aria-label="図の名前で探す"></label><ul></ul><div class="f"><a href="${esc(withAs("/#new"))}">${IC("plus")}新しい図を作る</a><a href="${esc(withAs("/"))}">${IC("grid")}図の一覧を開く</a></div>`;
    document.body.appendChild(pop);
    const btn = nav.querySelector("button"), inp = pop.querySelector("input"), ul = pop.querySelector("ul");
    let list = null, act = -1;
    const draw = () => {
      if (!list) { ul.innerHTML = `<li class="none">読み込み中…</li>`; return; }
      const q = inp.value.trim().toLowerCase();
      const shown = list.filter((b) => !q || String(b.name).toLowerCase().includes(q));
      act = Math.min(act, shown.length - 1);
      ul.innerHTML = shown.length ? shown.map((b, i) => { const k = UI.kind(b.type); return `<li><a href="${esc(withAs("/b/" + b.id))}"${b.id === here ? ' aria-current="page"' : ""}${i === act ? ' class="act"' : ""}><span class="k" style="background:${k.bg};color:${k.fg}">${IC(k.ic)}</span><span class="n">${esc(b.name)}</span>${b.private ? `<span class="lk" title="自分だけ（非公開）">${IC("lock")}</span>` : ""}<span class="t">${b.id === here ? "今の図" : k.name}</span></a></li>`; }).join("") : `<li class="none">当てはまる図がありません</li>`;
    };
    const place = () => { const r = btn.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(r.left, innerWidth - 328)) + "px"; pop.style.top = r.bottom + 6 + "px"; };
    const open = async () => {
      pop.hidden = false; btn.setAttribute("aria-expanded", "true"); inp.value = ""; act = -1; place(); draw(); inp.focus();
      try { const res = await fetch(withAs("/api/boards")); list = res.ok ? (await res.json()).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))) : []; } catch (_) { list = []; }
      draw();
    };
    const close = (focus) => { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); if (focus) btn.focus(); };
    btn.addEventListener("click", () => (pop.hidden ? open() : close()));
    inp.addEventListener("input", () => { act = 0; draw(); });
    pop.addEventListener("keydown", (ev) => {
      ev.stopPropagation(); // 図の画面のショートカットに渡さない
      const items = [...ul.querySelectorAll("a")];
      if (ev.key === "Escape") { ev.preventDefault(); close(true); }
      else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (!items.length) return; act = (act + (ev.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; draw(); const a = ul.querySelectorAll("a")[act]; if (a) a.scrollIntoView({ block: "nearest" }); }
      else if (ev.key === "Enter" && ev.target === inp && !ev.isComposing) { const a = items[act >= 0 ? act : 0]; if (a) { ev.preventDefault(); location.href = a.href; } }
    });
    document.addEventListener("pointerdown", (ev) => { if (!pop.hidden && !pop.contains(ev.target) && !btn.contains(ev.target)) close(); }, true);
    window.addEventListener("resize", () => { if (!pop.hidden) place(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

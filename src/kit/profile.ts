// 自分のアカウント（名前・アイコン）を登録・変更する画面（Cloudflare 版だけ）。メールアドレスは Cloudflare Access のログインのもの
(() => {
  const AS = new URLSearchParams(location.search).get("as");
  const withAs = (u) => (AS ? u + (u.includes("?") ? "&" : "?") + "as=" + encodeURIComponent(AS) : u);
  const css = `
#erp { position: fixed; inset: 0; z-index: 80; display: none; place-items: center; background: rgba(30,32,36,.38); padding: 20px; font-family: "Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif; }
#erp.open { display: grid; }
#erp .box { background: #fff; border-radius: 14px; width: min(420px, 100%); padding: 20px 22px; box-shadow: 0 18px 60px rgba(0,0,0,.25); color: #1a1a1a; }
#erp h2 { font-size: 17px; margin: 0 0 4px; }
#erp p { margin: 0 0 14px; color: #595959; font-size: 12.5px; line-height: 1.6; }
#erp .row { display: flex; gap: 14px; align-items: center; margin-bottom: 14px; }
#erp .face { width: 72px; height: 72px; border-radius: 50%; object-fit: cover; background: #eee; flex: none; }
#erp label { display: grid; gap: 4px; font-size: 12px; color: #595959; margin-bottom: 12px; }
#erp input[type=text] { font: inherit; font-size: 14px; padding: 7px 10px; border: 1px solid #c9c9c4; border-radius: 7px; color: #1a1a1a; }
#erp .mail { font-size: 13px; color: #1a1a1a; word-break: break-all; }
#erp .bar { display: flex; gap: 8px; justify-content: flex-end; margin-top: 6px; }
#erp button { font: inherit; font-size: 13px; padding: 6px 12px; border-radius: 7px; border: 1px solid #c9c9c4; background: #fff; cursor: pointer; }
#erp button.primary { background: #1a1a1a; color: #fff; border-color: #1a1a1a; }
#erp .err { color: #c0392b; font-size: 12.5px; min-height: 1.4em; }`;
  let me = null, icon = "", root: HTMLElement = null;
  function build() {
    if (root) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    root = document.createElement("div"); root.id = "erp"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-labelledby", "erp-h");
    root.innerHTML = `<div class="box">
      <h2 id="erp-h">あなたのアカウント</h2>
      <p>コメントやカーソルに出る名前とアイコンです。メールアドレスはログイン（Cloudflare Access）のものを使います。</p>
      <div class="row"><img class="face" id="erp-face" alt="アイコン"><div><div class="mail" id="erp-mail"></div><label style="margin:8px 0 0">アイコンの画像<input type="file" id="erp-file" accept="image/*"></label></div></div>
      <label>名前<input type="text" id="erp-name" maxlength="40" autocomplete="name" placeholder="例: 鳴海"></label>
      <div class="err" id="erp-err" role="status"></div>
      <div class="bar"><button type="button" id="erp-cancel">あとで</button><button type="button" class="primary" id="erp-save">保存</button></div>
    </div>`;
    document.body.appendChild(root);
    root.querySelector<HTMLElement>("#erp-cancel").onclick = close;
    root.addEventListener("keydown", (ev) => { if (ev.key === "Escape") close(); });
    root.querySelector<HTMLInputElement>("#erp-file").onchange = async (ev) => {
      const f = (ev.target as HTMLInputElement).files[0]; if (!f) return;
      try { icon = await shrink(f); root.querySelector<HTMLImageElement>("#erp-face").src = icon; } catch (_) { root.querySelector<HTMLElement>("#erp-err").textContent = "画像を読めませんでした"; }
    };
    root.querySelector<HTMLElement>("#erp-save").onclick = save;
  }
  // 画像を 128px の正方形に縮めて、data: URL にする（保存は1人数 KB〜十数 KB）
  function shrink(file): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const S = 128, c = document.createElement("canvas"); c.width = S; c.height = S;
        const s = Math.min(img.width, img.height), g = c.getContext("2d");
        g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, S, S);
        URL.revokeObjectURL(url);
        let d = c.toDataURL("image/webp", 0.85); if (!d.startsWith("data:image/webp")) d = c.toDataURL("image/jpeg", 0.85);
        resolve(d);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
      img.src = url;
    });
  }
  // 読んだら tg:me で知らせる（src/kit/nav.ts が、管理者なら上の帯に「管理者」を出す）
  async function load() {
    const r = await fetch(withAs("/api/me"));
    if (r.status === 401 && r.headers.get("x-tg-login")) { location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search + location.hash); throw new Error("login"); } // お試し環境：ログインが切れた
    if (r.headers.get("x-tg-stop")) location.replace(r.headers.get("x-tg-stop")); // デモ版：使いすぎ・箱がなくなった
    if (!r.ok) throw new Error(await r.text()); me = await r.json(); try { window.dispatchEvent(new CustomEvent("tg:me", { detail: me })); } catch (_) {} return me; }
  async function open() {
    build();
    if (!me) await load();
    icon = me.icon || "";
    root.querySelector<HTMLElement>("#erp-mail").textContent = me.demo ? "" : me.email || "";
    if (me.demo) root.querySelector<HTMLElement>("p").textContent = `コメントやカーソルに出る名前とアイコンです。デモ版なので、${me.demo.days}日で消えます。本名は入れなくて大丈夫です。`;
    root.querySelector<HTMLInputElement>("#erp-name").value = me.name || "";
    root.querySelector<HTMLImageElement>("#erp-face").src = icon || "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#c9c9c4"/></svg>');
    root.querySelector<HTMLElement>("#erp-err").textContent = "";
    root.classList.add("open");
    setTimeout(() => root.querySelector<HTMLInputElement>("#erp-name").focus(), 30);
  }
  function close() { if (root) root.classList.remove("open"); }
  async function save() {
    const name = root.querySelector<HTMLInputElement>("#erp-name").value.trim();
    if (!name) { root.querySelector<HTMLElement>("#erp-err").textContent = "名前を入れてください"; return; }
    const r = await fetch(withAs("/api/me"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, icon }) });
    if (!r.ok) { root.querySelector<HTMLElement>("#erp-err").textContent = "保存できませんでした：" + (await r.text()); return; }
    me = await r.json(); close();
    location.reload(); // 名前とアイコンを画面じゅうに出し直す
  }
  // 名前をまだ登録していなければ、最初に聞く
  async function ensure() { try { await load(); if (me.needsSetup) open(); } catch (_) {} return me; }
  window.erProfile = { open, ensure, me: () => me, withAs };
})();

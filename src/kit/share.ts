/* 公開範囲（みんな／選んだ人だけ／自分だけ）を選ぶ部品。一覧の画面（src/client/list/ の ScopePicker.svelte）と、図の画面の上の帯（src/kit/nav.ts）で使う（アプリだけ）
   ShareKit.html(今の公開範囲, who)   選ぶボタン3つと、「選んだ人だけ」のときに出す人の選び方
   ShareKit.mount(根, { scope, people, meId, who, api, onChange })  動きを付ける。戻り値の value() で { scope, share, emails }、problem() で足りないことの説明
   ShareKit.ctx(/api/boards/<id>/share の答え, 自分の id)  → { meId, who }。ほかの人が作った図を変えるとき（管理者）は、meId に作った人の id、who に作った人の名前が入る
     who があるときは「あなた」ではなく「作った人（who）」の言い方にする（mount の meId は、人の一覧から外す人＝作った人）
   ShareKit.label(図)                 一覧・メニューに出す言葉とアイコン（{ text, ic }）
   ShareKit.badge(図)                 題名の前に出す、公開範囲のアイコン（みんな＝灰の人たち・選んだ人だけ＝青の人＋・自分だけ＝橙の鍵）
   人の選び方：一度ログインしたことのある人（/api/directory）から選ぶ。まだログインしたことのない人は、メールで足す
   （そもそもアプリに入れる人は、Cloudflare Access の決まりで決まる。ここで選んでも、そこに入っていない人は入れない） */
(() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const IC = (n) => (window.UIKit ? window.UIKit.icon(n) : "");
  const OPTS: [string, string, string, string][] = [["all", "users", "みんな", "一覧を開ける人全員"], ["some", "userplus", "選んだ人だけ", "選んだ人とあなた"], ["me", "lock", "自分だけ", "あなただけ"]];
  const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
  const PALETTE = ["#c2410c", "#1d4ed8", "#047857", "#7c3aed", "#b45309", "#be123c", "#0e7490", "#4d7c0f", "#a21caf", "#334155"];
  const colorFor = (id) => { let h = 0; for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
  const face = (p) => (p.icon ? `<img class="sk-face" alt="" src="${esc(p.icon)}">` : `<span class="sk-face" style="background:${colorFor(p.id || p.email)}">${esc([...String(p.name || p.email || "?")][0] || "?")}</span>`);
  const CSS = `
.sk-badge { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 5px; flex: none; vertical-align: -3px; margin-right: 6px; }
.sk-badge .ui-ic { width: 13px; height: 13px; }
.sk-all { color: #8a8f99; background: #f1f2f5; }
.sk-some { color: #2a3bb5; background: #e7ebff; }
.sk-me { color: #a24a06; background: #fff0dc; }
.scope.sk3 { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
.scope.sk3 button { flex-direction: column; gap: 6px !important; padding: 10px 11px !important; }
.scope.sk3 b { white-space: nowrap; }
.sk-pick { margin: 10px 0 2px; border: 1px solid #e4e6eb; border-radius: 12px; padding: 10px 12px 12px; background: #fafbfc; display: grid; gap: 8px; }
.sk-pick[hidden] { display: none; }
.sk-h { font-size: 12px; font-weight: 700; color: #15171c; display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.sk-h small { font-weight: 400; color: #5c6270; font-size: 11.5px; }
.sk-h .sk-n { margin-left: auto; font-weight: 600; color: #3b4fd8; }
.sk-q, .sk-mail { font: inherit; font-size: 13px; padding: 6px 10px; border: 1px solid #d5d8de; border-radius: 8px; background: #fff; color: #15171c; width: 100%; box-sizing: border-box; }
.sk-list { display: grid; gap: 2px; max-height: 196px; overflow-y: auto; background: #fff; border: 1px solid #e4e6eb; border-radius: 9px; padding: 4px; }
.sk-p { display: flex; align-items: center; gap: 9px; padding: 5px 7px; border-radius: 7px; cursor: pointer; font-size: 13px; color: #15171c; }
.sk-p:hover { background: #f4f5f7; }
.sk-p input { margin: 0; width: 16px; height: 16px; accent-color: #3b4fd8; flex: none; }
.sk-p .sk-t { min-width: 0; display: grid; line-height: 1.35; }
.sk-p .sk-t b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sk-p .sk-t small { color: #5c6270; font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sk-face { width: 24px; height: 24px; border-radius: 50%; flex: none; object-fit: cover; display: inline-grid; place-items: center; color: #fff; font-size: 11.5px; font-weight: 700; }
.sk-none { font-size: 12px; color: #5c6270; padding: 8px; }
.sk-add { display: flex; gap: 6px; }
.sk-add .sk-mail { flex: 1; min-width: 0; }
.sk-add button { flex: none; font: inherit; font-size: 12.5px; font-weight: 600; border: 1px solid #d5d8de; background: #fff; border-radius: 8px; padding: 0 12px; cursor: pointer; color: #15171c; }
.sk-add button:hover { background: #f4f5f7; }
.sk-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.sk-chips:empty { display: none; }
.sk-chip { display: inline-flex; align-items: center; gap: 6px; background: #eef1ff; color: #2a3bb5; border-radius: 999px; padding: 3px 4px 3px 10px; font-size: 12px; }
.sk-chip small { color: #5c6270; }
.sk-chip button { border: 0; background: none; cursor: pointer; color: inherit; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; padding: 0; }
.sk-chip button:hover { background: rgba(42,59,181,.12); }
.sk-chip .ui-ic { width: 12px; height: 12px; }
.sk-err { font-size: 12px; color: #c0392b; min-height: 0; }
.sk-err:empty { display: none; }
.sk-note { font-size: 11.5px; color: #5c6270; line-height: 1.55; margin: 0; }`;
  let styled = false;
  function style() { if (styled) return; styled = true; const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); }

  // 一覧・メニューに出す言葉（b は /api/boards の1行）
  function label(b) {
    const sc = b && (b.scope || (b.private ? "me" : "all"));
    if (sc === "some") return { scope: sc, text: `選んだ人だけ（${(b.shareN || 0) + 1}人）`, short: "選んだ人だけ", ic: "userplus" };
    if (sc === "me") return b.other ? { scope: sc, text: "作った人だけ", short: "作った人だけ", ic: "lock" } : { scope: sc, text: "自分だけ", short: "自分だけ", ic: "lock" }; // other：ほかの人が作った図（管理者の一覧だけに付く）
    return { scope: "all", text: "みんな", short: "みんな", ic: "users" };
  }
  function badge(b) { style(); const L = label(b); return `<span class="sk-badge sk-${L.scope}" title="公開範囲：${esc(L.text)}" role="img" aria-label="公開範囲：${esc(L.text)}">${IC(L.ic)}</span>`; }
  // 作った人がほかの人のとき（who）の言い方
  const OPTS_OTHER = [["all", "users", "みんな", "一覧を開ける人全員"], ["some", "userplus", "選んだ人だけ", "選んだ人と作った人"], ["me", "lock", "作った人だけ", "作った人だけ"]];
  function ctx(info, myId) { const o = info && info.owner; return o && o.id && o.id !== myId ? { meId: o.id, who: o.name || o.email || "作った人" } : { meId: myId, who: "" }; }
  function html(cur, who?) {
    style();
    return `<div class="scope sk3" role="radiogroup" aria-label="公開範囲">${(who ? OPTS_OTHER : OPTS).map(([v, ic, t, d]) => `<button type="button" role="radio" data-scope="${v}" aria-checked="${(cur || "all") === v}">${IC(ic)}<span><b>${t}</b><small>${d}</small></span></button>`).join("")}</div>
      <div class="sk-pick" ${cur === "some" ? "" : "hidden"}>
        <div class="sk-h">見られる人<small>${who ? `作った人（${esc(who)}）` : "作った人（あなた）"}は、いつも見られます</small><span class="sk-n"></span></div>
        <input type="search" class="sk-q" placeholder="名前・メールでさがす" aria-label="人をさがす">
        <div class="sk-list" role="group" aria-label="見られる人を選ぶ"><div class="sk-none">読み込み中…</div></div>
        <div class="sk-add"><input type="email" class="sk-mail" placeholder="まだ一覧にいない人のメール" aria-label="メールで足す" autocomplete="off"><button type="button" class="sk-add-b">足す</button></div>
        <div class="sk-chips"></div>
        <div class="sk-err" role="status"></div>
        <p class="sk-note">一覧に出るのは、このアプリに一度ログインしたことのある人です。メールで足した人も、Cloudflare Access の「入ってよい人」に入っていないと、アプリそのものに入れません。</p>
      </div>`;
  }
  // root：html() を入れた要素。o = { scope, people（/api/boards/<id>/share の people）, meId, api（JSON を取る関数） }
  function mount(root: HTMLElement, o: Dict = {}) {
    style();
    const pick = root.querySelector<HTMLElement>(".sk-pick"), list = root.querySelector<HTMLElement>(".sk-list"), qIn = root.querySelector<HTMLInputElement>(".sk-q"), mail = root.querySelector<HTMLInputElement>(".sk-mail"), chips = root.querySelector<HTMLElement>(".sk-chips"), err = root.querySelector<HTMLElement>(".sk-err"), nEl = root.querySelector<HTMLElement>(".sk-n");
    const chosen = new Set<string>(), emails = new Map<string, string>(); // emails：まだログインしたことのない人 { メール → 人の id（分かれば） }
    for (const p of o.people || []) { if (p.joined) chosen.add(p.id); else if (p.email) emails.set(p.email, p.id); }
    let dir = null, loading = null;
    const scope = () => ((root.querySelector<HTMLElement>('[data-scope][aria-checked="true"]') || {} as Dict).dataset || {}).scope || "all";
    const others = () => (dir || []).filter((p) => p.id !== o.meId);
    function count() { const n = chosen.size + emails.size; nEl.textContent = n ? `${n}人を選んでいます` : ""; }
    function drawList() {
      if (!dir) return;
      const q = qIn.value.trim().toLowerCase(), ps = others().filter((p) => !q || String(p.name).toLowerCase().includes(q) || String(p.email).toLowerCase().includes(q));
      list.innerHTML = ps.length ? ps.map((p) => `<label class="sk-p"><input type="checkbox" value="${esc(p.id)}" ${chosen.has(p.id) ? "checked" : ""}>${face(p)}<span class="sk-t"><b>${esc(p.name || p.email)}</b><small>${esc(p.name ? p.email : "名前はまだ登録していません")}</small></span></label>`).join("")
        : `<div class="sk-none">${others().length ? "当てはまる人がいません。" : "ほかにログインしたことのある人がまだいません。下の欄からメールで足せます。"}</div>`;
      count();
    }
    function drawChips() { chips.innerHTML = [...emails.keys()].map((e) => `<span class="sk-chip">${esc(e)}<small>まだログインしていない人</small><button type="button" data-unmail="${esc(e)}" aria-label="${esc(e)} を外す">${IC("close")}</button></span>`).join(""); count(); }
    async function load() {
      if (dir || loading) return loading;
      loading = (async () => { try { dir = await o.api("/api/directory"); } catch (e: any) { dir = []; list.innerHTML = `<div class="sk-none">人の一覧を読めませんでした：${esc(e.message || e)}</div>`; return; } drawList(); })();
      return loading;
    }
    function addMail() {
      const e = mail.value.trim().toLowerCase(); err.textContent = "";
      if (!e) return;
      if (!EMAIL_RE.test(e)) { err.textContent = "メールアドレスの形になっていません"; return; }
      const hit = others().find((p) => String(p.email).toLowerCase() === e);
      if (hit) chosen.add(hit.id); else if ((dir || []).some((p) => p.id === o.meId && String(p.email).toLowerCase() === e)) { err.textContent = o.who ? `${o.who}（作った人）は、いつも見られます` : "あなた（作った人）は、いつも見られます"; return; } else emails.set(e, null);
      mail.value = ""; drawList(); drawChips(); if (o.onChange) o.onChange();
    }
    function sync() { const on = scope() === "some"; pick.hidden = !on; if (on) load(); }
    root.addEventListener("click", (ev) => {
      const sc = (ev.target as Element).closest<HTMLElement>("[data-scope]");
      if (sc) { sc.parentElement.querySelectorAll<HTMLElement>("[data-scope]").forEach((x) => x.setAttribute("aria-checked", String(x === sc))); sync(); if (scope() === "some") setTimeout(() => qIn.focus(), 0); return; }
      const um = (ev.target as Element).closest<HTMLElement>("[data-unmail]"); if (um) { emails.delete(um.dataset.unmail); drawChips(); return; }
      if ((ev.target as Element).closest<HTMLElement>(".sk-add-b")) addMail();
    });
    list.addEventListener("change", (ev) => { const cb = (ev.target as Element).closest<HTMLInputElement>('input[type="checkbox"]'); if (!cb) return; if (cb.checked) chosen.add(cb.value); else chosen.delete(cb.value); count(); err.textContent = ""; if (o.onChange) o.onChange(); });
    qIn.addEventListener("input", drawList);
    mail.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); ev.stopPropagation(); addMail(); } });
    drawChips(); sync();
    return {
      scope,
      value: () => { const sc = scope(); return sc === "some" ? { scope: sc, share: [...chosen], emails: [...emails.keys()] } : { scope: sc }; },
      problem: () => (scope() === "some" && !chosen.size && !emails.size ? (o.who ? "見られる人を1人以上選んでください（作った人だけなら「作った人だけ」）" : "見られる人を1人以上選んでください（あなただけなら「自分だけ」）") : ""),
      showProblem(t) { err.textContent = t || ""; },
    };
  }
  // 変えたあとに出す知らせ
  const done = (v, who?) => (v.scope === "some" ? `選んだ人だけに見せるようにしました（${(v.share || []).length + (v.emails || []).length + 1}人）` : v.scope === "me" ? (who ? "作った人だけに見せるようにしました" : "自分だけに見せるようにしました") : "みんなに見せるようにしました");
  window.ShareKit = { OPTS, html, mount, label, badge, style, done, ctx };
})();

// 変更の履歴：図の中身（コメント・絵文字・票・開いた人は除く）を「版」として残す・違いを見る・戻す・書き出す
//   ErHistory.open(opt)   履歴の画面を開く（ページの上に重ねる。アーティファクトでも Shadow DOM の外に出す）
//   ErHistory.auto(opt)   開いたときの自動保存（前の版から3時間たっていて、中身が変わっていたら）
//   opt = { store, snapshot(), restore(data), kind, title, me, nameOf, canWrite, save(filename, blob) }
//     store：保存先。アプリは window.claude.use("history")（src/worker/index.ts の /api/b/<id>/history）、
//            アーティファクトは ErHistory.dbStore(db)（db の history に一覧、histv/<版の id>/z に中身を gzip＋base64 で）
//     snapshot()：今の中身 { 入れ物: { id: 中身 } }。restore(data)：その中身に戻す（画面の「元に戻す」で戻せるように、画面側の保存で）
(function () {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const KEEP = 40, AUTO_GAP = 3 * 3600 * 1000;
  // 並びを決めた JSON（同じ中身なら同じ文字になる）と、そのハッシュ
  const canon = (v) => (Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v === undefined ? null : v));
  async function hashOf(data) {
    try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canon(data))); return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join(""); }
    catch (_) { let h = 0; const s = canon(data); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return "x" + h.toString(16); }
  }
  const isEmpty = (data) => Object.entries(data).every(([c, m]) => c === "meta" || !m || !Object.keys(m).length);

  // ---- アーティファクトの保存先（db の history と histv/<id>/z） ----
  async function gz(text) {
    if (typeof CompressionStream === "undefined") return { j: text };
    const s = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
    const buf = new Uint8Array(await new Response(s).arrayBuffer());
    let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)       );
    return { z: btoa(bin) };
  }
  async function ungz(doc) {
    if (doc.j) return doc.j;
    const bin = atob(doc.z), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  }
  const once = (db, path)                           => new Promise((res) => { let un = null, done = false; un = db.collection(path).onSnapshot((snap) => { if (done) return; done = true; res(snap.docs.map((d) => [d.id, d.data()])); setTimeout(() => un && un(), 0); }, () => { done = true; res([]); }); });
  function dbStore(db) {
    return {
      async list() { return (await once(db, "history")).filter(([, v]) => v && typeof v.at === "string").map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.at < b.at ? 1 : -1)); },
      async get(id) { const d = (await once(db, `histv/${id}/z`)).find(([k]) => k === "d"); if (!d) throw new Error("この版の中身が見つかりません"); return JSON.parse(await ungz(d[1])); },
      async save(v) {
        const id = "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text = JSON.stringify(v.data), packed = await gz(text);
        if ((packed.z || packed.j).length > 900000) throw new Error("中身が大きすぎて保存できません");
        await db.doc(`histv/${id}/z/d`).set(packed);
        const row = { at: new Date().toISOString(), by: v.by || "", label: String(v.label || "").slice(0, 80), size: text.length, auto: !!v.auto, h: v.h || "" };
        await db.doc(`history/${id}`).set(row);
        // 多すぎたら古いものから消す（自動のものから）
        const all = await this.list();
        if (all.length > KEEP) { const old = all.slice(KEEP).sort((a, b) => (a.auto === b.auto ? 0 : a.auto ? -1 : 1)); for (const o of old) await this.remove(o.id).catch(() => {}); }
        return { id, ...row };
      },
      async remove(id) { await db.doc(`histv/${id}/z/d`).delete().catch(() => {}); await db.doc(`history/${id}`).delete(); },
    };
  }

  // ---- 違い（この版に戻すと、何が戻る・消える・変わるか） ----
  const WORD = { tables: "表", edges: "線", nodes: "図形", links: "矢印", frames: "枠", cols: "列", cards: "カード", meta: "題名など" };
  function nameOf(coll, v) {
    if (!v) return "";
    if (coll === "tables") return v.name || "";
    if (coll === "nodes") return (v.code ? v.code + " " : "") + String(v.text || "").split("\n")[0].trim().slice(0, 24);
    if (coll === "cards") return String(v.title || "").slice(0, 24);
    if (coll === "cols") return v.name || "";
    if (coll === "frames") return v.label || "";
    if (coll === "meta") return "";
    return "";
  }
  function diff(now, snap) {
    const out = [];
    for (const coll of [...new Set([...Object.keys(snap), ...Object.keys(now)])]) {
      const a = now[coll] || {}, b = snap[coll] || {}, back = [], gone = [], changed = [];
      for (const id of Object.keys(b)) { if (!(id in a)) back.push(nameOf(coll, b[id])); else if (canon(a[id]) !== canon(b[id])) changed.push(nameOf(coll, b[id])); }
      for (const id of Object.keys(a)) if (!(id in b)) gone.push(nameOf(coll, a[id]));
      if (back.length || gone.length || changed.length) out.push({ coll, word: WORD[coll] || coll, back, gone, changed });
    }
    return out;
  }
  const list8 = (arr) => { const n = arr.filter(Boolean); return n.length ? "（" + n.slice(0, 8).map(esc).join("、") + (n.length > 8 ? " ほか" : "") + "）" : ""; };
  function diffHtml(d) {
    if (!d.length) return `<p class="erh-d">今と同じ中身です。</p>`;
    return `<ul class="erh-d">${d.map((x) => `<li><b>${esc(x.word)}</b>${x.back.length ? `<span class="p">${x.back.length} 戻る</span>${list8(x.back)}` : ""}${x.gone.length ? `<span class="m">${x.gone.length} 消える</span>${list8(x.gone)}` : ""}${x.changed.length ? `<span class="c">${x.changed.length} 変わる</span>${list8(x.changed)}` : ""}</li>`).join("")}</ul>`;
  }

  // ---- 自動保存（開いたとき） ----
  async function auto(opt) {
    if (!opt.store || !opt.canWrite) return null;
    try {
      const data = opt.snapshot(); if (isEmpty(data)) return null;
      const h = await hashOf(data), list = await opt.store.list(), last = list[0];
      if (last && (last.h === h || Date.now() - Date.parse(last.at) < AUTO_GAP)) return null;
      return await opt.store.save({ label: "自動（開いたとき）", auto: true, h, data, by: opt.me && opt.me.id });
    } catch (_) { return null; }
  }

  // ---- 履歴の画面 ----
  const CSS = `
.erh-modal { position: fixed; inset: 0; z-index: 90; background: rgba(30,32,36,.38); display: grid; place-items: center; padding: 20px; font-family: "Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif; }
.erh-box { background: #fff; border-radius: 14px; width: min(620px, 100%); max-height: min(720px, 92vh); display: flex; flex-direction: column; box-shadow: 0 18px 60px rgba(0,0,0,.25); color: #1a1a1a; overflow: hidden; font-size: 13px; }
.erh-top { display: flex; align-items: center; gap: 8px; padding: 16px 18px 4px; }
.erh-top b { font-size: 16px; flex: 1; }
.erh-x { border: 0; background: none; font-size: 20px; line-height: 1; cursor: pointer; color: #6b6b66; padding: 2px 6px; border-radius: 6px; }
.erh-x:hover { background: #f0f0ec; color: #1a1a1a; }
.erh-sub { padding: 0 18px; color: #6b6b66; font-size: 12px; line-height: 1.6; margin: 0; }
.erh-new { display: flex; gap: 6px; padding: 12px 18px 10px; border-bottom: 1px solid #ececE7; }
.erh-new input { flex: 1; font: inherit; font-size: 13px; border: 1px solid #cfcfc9; border-radius: 8px; padding: 6px 10px; }
.erh-btn { border: 1px solid #cfcfc9; background: #fff; border-radius: 8px; padding: 5px 10px; font: inherit; font-size: 12.5px; cursor: pointer; color: #1a1a1a; white-space: nowrap; }
.erh-btn:hover:not(:disabled) { background: #f0f0ec; }
.erh-btn:disabled { opacity: .45; cursor: default; }
.erh-btn.primary { background: #1a1a1a; color: #fff; border-color: #1a1a1a; }
.erh-btn.primary:hover:not(:disabled) { background: #333; }
.erh-btn.danger { color: #c0392b; border-color: #e9bdb7; }
.erh-btn.armed { background: #c0392b; color: #fff; border-color: #c0392b; }
.erh-list { overflow: auto; padding: 6px 12px 14px; }
.erh-row { border-radius: 10px; padding: 10px 8px; border-bottom: 1px solid #f0f0ec; }
.erh-row:last-child { border-bottom: 0; }
.erh-h { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.erh-h .when { font-weight: 700; font-variant-numeric: tabular-nums; }
.erh-h .lb { color: #1a1a1a; }
.erh-h .tag { font-size: 10.5px; font-weight: 700; border-radius: 5px; padding: 0 6px; background: #ececE7; color: #55554f; }
.erh-h .tag.man { background: #e3edff; color: #1c3f8c; }
.erh-h .who { color: #6b6b66; font-size: 12px; }
.erh-h .sz { color: #8a8a83; font-size: 11.5px; margin-left: auto; }
.erh-ops { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 7px; }
.erh-d { margin: 8px 0 0; padding: 8px 10px 8px 26px; background: #f6f6f3; border-radius: 8px; font-size: 12px; line-height: 1.7; color: #33332f; }
p.erh-d { padding-left: 10px; }
.erh-d b { margin-right: 6px; }
.erh-d .p, .erh-d .m, .erh-d .c { font-weight: 700; border-radius: 5px; padding: 0 5px; margin-right: 2px; margin-left: 6px; }
.erh-d .p { background: #d9f3e3; color: #17603f; }
.erh-d .m { background: #fde2e7; color: #a31d3a; }
.erh-d .c { background: #fff0bf; color: #7a5600; }
.erh-msg { padding: 10px 18px 14px; font-size: 12.5px; color: #6b6b66; }
.erh-msg.ok { color: #17603f; }
.erh-msg.err { color: #c0392b; }`;
  let cssDone = false;
  function open(opt) {
    if (!cssDone) { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }
    const back = document.activeElement               ;
    const m = document.createElement("div"); m.className = "erh-modal";
    m.innerHTML = `<div class="erh-box" role="dialog" aria-modal="true" aria-labelledby="erh-h"><div class="erh-top"><b id="erh-h">変更の履歴</b><button type="button" class="erh-x" aria-label="閉じる">×</button></div>
      <p class="erh-sub">「${esc(opt.title || "")}」の中身を、版として残しておけます。開いたときに、前の版から3時間たっていて中身が変わっていれば自動で残し、戻す前にも残します（新しいものから ${KEEP} 件まで）。コメントと票は版に入りません。</p>
      ${opt.canWrite ? `<div class="erh-new"><input type="text" class="erh-name" maxlength="80" placeholder="版の名前（例: レビュー前）" aria-label="版の名前"><button type="button" class="erh-btn primary erh-save">今の状態を残す</button></div>` : ""}
      <div class="erh-list" role="list"></div><div class="erh-msg" role="status"></div></div>`;
    document.body.appendChild(m);
    const listEl = m.querySelector             (".erh-list"), msg = m.querySelector             (".erh-msg");
    let rows = [], openDiff = null, armed = null, delArmed = null, busy = false;
    const say = (t, cls ) => { msg.className = "erh-msg" + (cls ? " " + cls : ""); msg.textContent = t || ""; };
    // 開いている間は、キーを下の画面に渡さない（Esc で閉じる。フォーカスが画面の外にあっても）
    const onKey = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); } else if (!m.contains(ev.target)) ev.stopPropagation(); };
    document.addEventListener("keydown", onKey, true);
    const close = () => { document.removeEventListener("keydown", onKey, true); m.remove(); try { if (back && back.focus) back.focus(); } catch (_) {} };
    const when = (iso) => { try { return new Date(iso).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (_) { return iso; } };
    const kb = (n) => (n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
    function draw() {
      listEl.innerHTML = rows.length ? rows.map((r) => `<div class="erh-row" role="listitem" data-id="${esc(r.id)}"><div class="erh-h"><span class="when">${esc(when(r.at))}</span><span class="tag${r.auto ? "" : " man"}">${r.auto ? "自動" : "手動"}</span><span class="lb">${esc(r.label || "")}</span><span class="who">${r.by ? esc(opt.nameOf ? opt.nameOf(r.by) : "") : ""}</span><span class="sz">${r.size ? kb(r.size) : ""}</span></div>
        <div class="erh-ops"><button type="button" class="erh-btn" data-op="diff">${openDiff && openDiff.id === r.id ? "違いを閉じる" : "今との違いを見る"}</button>${opt.canWrite ? `<button type="button" class="erh-btn ${armed === r.id ? "armed" : ""}" data-op="restore">${armed === r.id ? "もう一度押すと、この版に戻します" : "この版に戻す"}</button>` : ""}<button type="button" class="erh-btn" data-op="dl">書き出す（JSON）</button>${opt.canWrite ? `<button type="button" class="erh-btn ${delArmed === r.id ? "armed" : "danger"}" data-op="del">${delArmed === r.id ? "もう一度押すと消します" : "消す"}</button>` : ""}</div>
        ${openDiff && openDiff.id === r.id ? openDiff.html : ""}</div>`).join("") : `<p class="erh-sub" style="padding:14px 6px">まだ版がありません。${opt.canWrite ? "上の「今の状態を残す」で残せます。" : ""}</p>`;
    }
    async function load() { try { rows = await opt.store.list(); draw(); } catch (e     ) { say("履歴を読めませんでした：" + (e && e.message ? e.message : e), "err"); } }
    async function saveNow(label, auto) { const data = opt.snapshot(); return opt.store.save({ label, auto, h: await hashOf(data), data, by: opt.me && opt.me.id }); }
    listEl.addEventListener("click", async (ev) => {
      const b = (ev.target           ).closest             ("[data-op]"); if (!b || busy) return;
      const id = b.closest             ("[data-id]").dataset.id, r = rows.find((x) => x.id === id); if (!r) return;
      const op = b.dataset.op;
      if (op !== "restore") armed = null; if (op !== "del") delArmed = null;
      try {
        if (op === "diff") {
          if (openDiff && openDiff.id === id) { openDiff = null; draw(); return; }
          busy = true; say("読み込み中…"); const snap = await opt.store.get(id); busy = false; say("");
          openDiff = { id, html: diffHtml(diff(opt.snapshot(), snap)) }; draw(); return;
        }
        if (op === "dl") {
          busy = true; const snap = await opt.store.get(id); busy = false;
          const name = String(opt.title || "board").replace(/[\\/:*?"<>|]/g, "_") + "-" + r.at.slice(0, 16).replace(/[-:T]/g, "");
          const blob = new Blob([JSON.stringify({ type: opt.kind, ...snap }, null, 2)], { type: "application/json" });
          if (opt.save) await opt.save(name + ".json", blob); else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name + ".json"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
          return;
        }
        if (op === "del") { if (delArmed !== id) { delArmed = id; draw(); return; } delArmed = null; busy = true; await opt.store.remove(id); busy = false; if (openDiff && openDiff.id === id) openDiff = null; say("消しました"); await load(); return; }
        if (op === "restore") {
          if (armed !== id) { armed = id; draw(); return; }
          armed = null; busy = true; say("戻しています…");
          const snap = await opt.store.get(id);
          await saveNow("戻す前（自動）", true).catch(() => null); // 戻す前の状態も残す
          const n = await opt.restore(snap); busy = false; openDiff = null;
          say(`${when(r.at)} の版に戻しました（${n} か所）。画面の「元に戻す」（⌘Z）でも戻せます。`, "ok");
          await load(); return;
        }
      } catch (e     ) { busy = false; say("できませんでした：" + (e && e.message ? e.message : e), "err"); }
    });
    const sv = m.querySelector                   (".erh-save");
    if (sv) sv.onclick = async () => {
      if (busy) return; busy = true; sv.disabled = true; say("残しています…");
      try { const nm = m.querySelector                  (".erh-name"); await saveNow(nm.value.trim() || "手動で保存", false); nm.value = ""; say("残しました", "ok"); await load(); nm.focus(); }
      catch (e     ) { say("残せませんでした：" + (e && e.message ? e.message : e), "err"); }
      busy = false; sv.disabled = false;
    };
    m.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter" && (ev.target           ).classList.contains("erh-name") && !ev.isComposing) sv && sv.click(); });
    m.addEventListener("pointerdown", (ev) => { if (ev.target === m) close(); });
    m.querySelector             (".erh-x").onclick = close;
    say("読み込み中…"); load().then(() => { if (msg.textContent === "読み込み中…") say(""); });
    const f = m.querySelector             (".erh-name") || m.querySelector             (".erh-x"); f.focus();
  }
  // 戻すときの変更（今 → この版）：{ coll, id, data|null } の並び。colls は戻す入れ物
  function changesTo(now, snap, colls) {
    const ch = [];
    for (const coll of colls) {
      const a = now[coll] || {}, b = snap[coll] || {};
      for (const id of Object.keys(a)) if (!(id in b)) ch.push({ coll, id, data: null });
      for (const id of Object.keys(b)) if (!(id in a) || canon(a[id]) !== canon(b[id])) ch.push({ coll, id, data: b[id] });
    }
    return ch;
  }
  window.ErHistory = { open, auto, dbStore, diff, changesTo, hashOf, canon };
})();

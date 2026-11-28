/* ---------- アーティファクト：図の画面（フローチャート系・カンバン）を入れる場所（Shadow DOM）と、図ごとの保存先 ----------
   window.__mkHost({ host, css, markup, root, use, db, save }) を画面ごとに1回呼ぶ。
     root：Shadow DOM の根を入れる名前（例 __flowRoot）、use：保存先などの入り口（例 __flowUse）、
     db：図を切りかえる部品（例 __flowDb.setFlow(id)）、save：書き出し（downloads の機能）
   保存先：collection("nodes") → flows/<id>/nodes（自分だけの図は data/users/<自分>/<id>/nodes）。切りかえると、見張っている先もつなぎ直す */
window.__mkHost = (o) => {
  "use strict";
  const host = document.getElementById(o.host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${o.css}</style><div class="app">${o.markup}</div>`;
  window[o.root] = root;
  let raw = null, fid = null, base = null; // base：その図の中身の場所
  const subs = new Set();
  const attach = (s) => {
    if (s.un) { try { s.un(); } catch (_) {} s.un = null; }
    if (raw && base) s.un = raw.collection(`${base}/${s.c}`).onSnapshot(s.ok, s.err);
  };
  const db = {
    collection: (c) => ({ onSnapshot(ok, err) { const s = { c, ok, err, un: null }; subs.add(s); attach(s); return () => { subs.delete(s); if (s.un) s.un(); }; } }),
    doc: (path) => {
      const b = base; // 書き込みは、その時に開いている図へ
      const ref = () => (b && raw ? raw.doc(`${b}/${path}`) : null);
      return { set: (d) => (ref() ? ref().set(d) : Promise.reject({ code: "unavailable" })), delete: () => (ref() ? ref().delete() : Promise.reject({ code: "unavailable" })) };
    },
  };
  const ready = (async () => { try { raw = await window.claude.use("db"); } catch (_) { raw = null; } return raw; })();
  window[o.use] = async (n) => {
    if (n === "db") { await ready; return raw ? db : null; }
    if (n === "images") return images();
    return window.claude.use(n);
  };
  window[o.db] = { setFlow(id, at) { const nb = id ? at || `flows/${id}` : null; if (fid === id && base === nb) return; fid = id; base = nb; subs.forEach(attach); } };
  // 図に貼る画像：アーティファクトの assets（アップロード）に入れ、図形には asset の id を持つ。見るのは /_blob/<id>（アップロードできない人も見られる）
  let imgApi = null;
  function images() {
    if (imgApi) return imgApi;
    const urls = new Map(); // このページで置いた画像は、返ってきた url をそのまま使う
    imgApi = (async () => {
      let a = null; try { a = await window.claude.use("assets"); } catch (_) { a = null; }
      const api = { url: (id) => urls.get(id) || "/_blob/" + encodeURIComponent(id) };
      if (a) api.upload = async (blob) => { const r = await a.upload(blob); if (r && r.url) urls.set(r.id, r.url); return r.id; };
      return api;
    })();
    return imgApi;
  }
  // 画像・JSON・CSV の書き出し：アーティファクトの枠では、downloads の機能から渡す
  window[o.save] = async (filename, blob) => {
    try { const dl = await window.claude.use("downloads"); if (!dl) throw { code: "unavailable" }; await dl.save({ filename, data: blob }); }
    catch (e) { if (!(e && e.code === "declined")) { const st = root.getElementById("status"); if (st) { st.classList.add("err"); st.textContent = "書き出せませんでした（この表示では保存できないようです）"; } } }
  };
};

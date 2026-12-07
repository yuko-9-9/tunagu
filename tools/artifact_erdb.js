/* ---------- アーティファクト：ER図の保存先を切りかえる（ER図をいくつも作れるように） ----------
   ページの ER図（最初からある1枚）はページの直下（tables・edges…）、あとから作った ER図は flows/<id>/…（自分だけなら data/users/<自分>/<id>/…）。
   ER図の画面（tools/er_legacy.html。アプリは src/screens/er）は window.__erUse("db") でこの入れ物を受け取り、window.__erDb.setBoard(場所) で中身が入れかわる */
(() => {
  "use strict";
  let raw = null, base = ""; // base：""（ページの直下）か "flows/<id>/" など
  const subs = new Set();
  const attach = (s) => { if (s.un) { try { s.un(); } catch (_) {} s.un = null; } if (raw) s.un = raw.collection(base + s.c).onSnapshot(s.ok, s.err); };
  const db = {
    collection: (c) => ({ onSnapshot(ok, err) { const s = { c, ok, err, un: null }; subs.add(s); attach(s); return () => { subs.delete(s); if (s.un) s.un(); }; } }),
    doc: (path) => { const b = base; const ref = () => raw.doc(b + path); return { set: (d) => ref().set(d), delete: () => ref().delete() }; }, // 書き込みは、その時に開いている ER図へ
  };
  const ready = (async () => { for (let i = 0; i < 100 && !(window.claude && window.claude.use); i++) await new Promise((r) => setTimeout(r, 50)); try { raw = await window.claude.use("db"); } catch (_) { raw = null; } return raw; })();
  window.__erUse = async (n) => { if (n === "db") { await ready; return raw ? db : null; } return window.claude.use(n); };
  window.__erDb = { setBoard(b) { const nb = b ? b.replace(/\/?$/, "/") : ""; if (nb === base) return; base = nb; subs.forEach(attach); }, base: () => base };
})();

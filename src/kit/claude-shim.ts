// ER図の画面は claude.ai の中でも動く作りで、保存・人・カーソルに window.claude.use("db" / "user" / "room") を使う。
// このファイルは、その代わりに Cloudflare の /api/b/<図のid>/ws（Durable Object）と /api/me・/api/people を使う小さな部品。
// 画面側が使う形（collection().onSnapshot、doc().set／delete、user.me／profiles／can、room.presence／peers／onPeers）だけ用意する。
// アプリだけのもの：use("history")（変更の履歴）、use("images")（図に貼る画像の保存と URL）。公開範囲が変わって見られなくなったら一覧に戻る。
(() => {
  const mm = location.pathname.match(/^\/b\/([A-Za-z0-9_-]+)/);
  if (!mm) return; // 図の URL でなければ何もしない（画面に「保存先につながりません」と出る）
  const BOARD = mm[1];
  // 手元で試すときだけ使う「?as=メール」（本番では Cloudflare Access のメールが使われ、これは無視される）
  const AS = new URLSearchParams(location.search).get("as");
  const withAs = (u) => (AS ? u + (u.includes("?") ? "&" : "?") + "as=" + encodeURIComponent(AS) : u);

  const COLLS = ["tables", "edges", "frames", "meta", "comments", "reactions", "nodes", "links", "votes", "members", "cols", "cards", "notes"]; // src/worker/shared.ts の COLLS と同じ
  const store = new Map(COLLS.map((c) => [c, new Map()])); // 手元に持つ図の中身
  const subs = new Map(COLLS.map((c) => [c, new Set<any>()])); // 変更を知らせる相手
  const pending = new Map(); // 返事待ちの保存
  const outbox = []; // つながっていない間にためておく保存
  let ws = null, ready = false, reqNo = 0, retryMs = 500;

  const copy = (v) => JSON.parse(JSON.stringify(v));
  const snap = (c) => ({ docs: [...store.get(c)].map(([id, v]) => ({ id, data: () => copy(v) })) });
  const notify = (c) => { for (const s of subs.get(c)) { try { s.ok(snap(c)); } catch (e: any) { console.error(e); } } };
  const put = (c, id, data) => (data ? store.get(c).set(id, copy(data)) : store.get(c).delete(id));

  // ---- 今見ている人（カーソル） ----
  let myPeer = null, myId = null, myPres: Record<string, any> = {}, presOff = false, presTimer = 0, presLast = 0;
  const others = new Map(); // peer → { peer, by, presence, updatedAt }
  const peerSubs = new Set<any>();
  let peersCache = Object.freeze([]);
  function rebuildPeers() {
    const me = { peer: myPeer || "me", by: myId, isMe: true, sameTab: true, kind: "viewer", guest: false, presence: Object.freeze({ ...myPres }), updatedAt: Date.now() };
    peersCache = Object.freeze([me, ...[...others.values()].map((o) => Object.freeze({ peer: o.peer, by: o.by, isMe: !!(o.by && o.by === myId), sameTab: false, kind: "viewer", guest: false, presence: Object.freeze(o.presence || {}), updatedAt: o.updatedAt }))]);
    for (const f of peerSubs) { try { f({ peers: peersCache, joined: [], left: [], updated: [] }); } catch (e: any) { console.error(e); } }
  }
  function sendPres() {
    presTimer = 0;
    if (presOff || !ws || ws.readyState !== 1) return;
    presLast = Date.now();
    ws.send(JSON.stringify({ type: "pres", presence: myPres }));
  }
  // 送るのは 0.1 秒に1回まで（動いている間の最後の位置は必ず送る）
  function schedulePres() { if (presTimer) return; const wait = Math.max(0, 100 - (Date.now() - presLast)); presTimer = setTimeout(sendPres, wait); }

  function connect() {
    ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + withAs("/api/b/" + BOARD + "/ws"));
    ws.onopen = () => { retryMs = 500; while (outbox.length && ws.readyState === 1) ws.send(outbox.shift()); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.type === "snapshot") {
        for (const c of COLLS) store.get(c).clear();
        for (const d of m.docs) if (store.has(d.coll)) store.get(d.coll).set(d.id, d.data);
        ready = true;
        COLLS.forEach(notify);
      } else if (m.type === "change") {
        if (!store.has(m.coll)) return;
        put(m.coll, m.id, m.data);
        notify(m.coll);
      } else if (m.type === "ack") {
        const p = pending.get(m.req); if (!p) return;
        pending.delete(m.req);
        if (m.ok) p.resolve();
        else { p.reject({ code: m.code || "unknown" }); try { ws.send(JSON.stringify({ type: "resync" })); } catch (_) {} } // 断られた書き込みを手元から消すため、今の中身をもらい直す
      } else if (m.type === "hello") {
        myPeer = m.peer; myId = m.by || myId; others.clear();
        for (const o of m.peers || []) others.set(o.peer, { ...o, updatedAt: Date.now() });
        rebuildPeers();
        if (myPres.c) schedulePres();
      } else if (m.type === "pres") {
        others.set(m.peer, { peer: m.peer, by: m.by, presence: m.presence || {}, updatedAt: Date.now() });
        rebuildPeers();
      } else if (m.type === "left") {
        others.delete(m.peer); rebuildPeers();
      } else if (m.type === "pres-off") {
        presOff = true; // 今日の上限に達したので、カーソルを送るのをやめる（日本時間の朝9時に戻る）
      }
    };
    ws.onclose = (ev) => {
      // 返事を待っていた保存は「一時的に保存できない」として返す（画面側がやり直す）
      for (const [, p] of pending) p.reject({ code: "unavailable" });
      pending.clear(); others.clear(); rebuildPeers();
      if (ev && ev.code === 4008) return location.replace("/stop?why=" + encodeURIComponent(ev.reason || "box")); // デモ版：使える量を超えた
      if (ev && ev.code === 4003) return gone(); // 公開範囲が変わって、この図を見られなくなった
      // つなぎ直す前に、まだこの図を見られるか確かめる（見られなければ一覧へ。通信が切れているだけなら、間をあけてつなぎ直す）
      const wait = retryMs; retryMs = Math.min(retryMs * 2, 10000);
      setTimeout(() => fetch(withAs("/api/boards/" + BOARD + "/share")).then((r) => { const stop = r.headers.get("x-tg-stop"); if (stop) location.replace(stop); else if (r.status === 404) gone(); else connect(); }).catch(() => connect()), wait);
    };
  }

  // 見られなくなった図：一覧に戻る（一覧の画面で知らせを出す）
  function gone() { location.replace(withAs("/?gone=1")); }

  function send(msg) {
    return new Promise((resolve, reject) => {
      msg.req = ++reqNo;
      pending.set(msg.req, { resolve, reject });
      const text = JSON.stringify(msg);
      if (ws && ws.readyState === 1) ws.send(text); else outbox.push(text);
    });
  }

  const db = {
    collection: (c) => ({
      onSnapshot(ok, err) {
        if (!subs.has(c)) { if (err) err({ code: "invalid_argument" }); return () => {}; }
        const s = { ok, err };
        subs.get(c).add(s);
        if (ready) ok(snap(c));
        return () => subs.get(c).delete(s);
      },
    }),
    doc: (path) => {
      const [c, id] = String(path).split("/");
      return {
        set: (data) => {
          if (store.has(c)) { put(c, id, data); notify(c); }
          // 題名を変えたら、図の一覧の名前も合わせる
          if (c === "meta" && id === "page" && data && typeof data.title === "string") fetch(withAs("/api/boards/" + BOARD), { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: data.title }) }).catch(() => {});
          return send({ type: "set", coll: c, id, data });
        },
        delete: () => { if (store.has(c)) { put(c, id, null); notify(c); } return send({ type: "delete", coll: c, id }); },
      };
    },
  };

  // ---- 人：名前とアイコンは /api/me・/api/people から（Cloudflare Access のメールで本人を確かめている） ----
  const PALETTE = ["#c2410c", "#1d4ed8", "#047857", "#7c3aed", "#b45309", "#be123c", "#0e7490", "#4d7c0f", "#a21caf", "#334155"];
  const colorFor = (id) => { let h = 0; for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
  const initials = (name, color) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="${color}"/><text x="16" y="21.5" font-size="15" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#fff">${String([...String(name || "?")][0] || "?").replace(/[<&>"]/g, "")}</text></svg>`);
  const toProfile = (r, meId) => ({ id: r.id, name: r.name || "", avatarUrl: r.icon || initials(r.name || r.email, colorFor(r.id)), color: colorFor(r.id), email: r.email || null, isMe: r.id === meId, guest: false });
  let meP = null;
  const profCache = new Map(); // id → { at, p }
  const getMe = () => (meP = meP || fetch(withAs("/api/me")).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const user = {
    me: async () => { const r = await getMe(); if (!r) return { id: null, name: "", avatarUrl: initials("?", "#999"), color: "#999", email: null, isOwner: false, canEdit: false }; myId = r.id; const p = toProfile(r, r.id); return { ...p, isOwner: false, canEdit: true }; },
    id: async () => { const r = await getMe(); return r ? r.id : null; },
    can: async () => true,
    canEdit: async () => true,
    isOwner: async () => false,
    profiles: async (ids) => {
      const list = [...new Set([].concat(ids).filter(Boolean))], now = Date.now(), r = await getMe(), meId = r ? r.id : null;
      // 名前がある人は1分、まだ名前がない人は3秒たったら取り直す
      const need = list.filter((id) => { const e = profCache.get(id); return !e || now - e.at > (e.p.name ? 60000 : 3000); });
      if (need.length) {
        try { const got = await fetch(withAs("/api/people?ids=" + need.map(encodeURIComponent).join(","))).then((x) => x.json()); for (const id of need) profCache.set(id, { at: now, p: got[id] ? toProfile(got[id], meId) : { id, name: "", avatarUrl: initials("?", colorFor(id)), color: colorFor(id), email: null, isMe: false, guest: false } }); } catch (_) {}
      }
      return Object.fromEntries(list.map((id) => [id, (profCache.get(id) || { p: { id, name: "", avatarUrl: initials("?", colorFor(id)), color: colorFor(id), email: null, isMe: id === meId, guest: false } }).p]));
    },
  };

  const room = {
    presence: async (patch) => { for (const k in patch) { if (patch[k] === null) delete myPres[k]; else myPres[k] = patch[k]; } rebuildPeers(); schedulePres(); },
    peers: () => peersCache,
    onPeers: (f) => { peerSubs.add(f); setTimeout(() => f({ peers: peersCache, joined: peersCache, left: [], updated: [] }), 0); return () => peerSubs.delete(f); },
    connected: () => !!(ws && ws.readyState === 1),
  };

  // ---- 変更の履歴（/api/b/<id>/history。src/kit/history.ts が使う） ----
  const hjson = (r) => (r.ok ? r.json() : r.text().then((t) => Promise.reject(new Error(t || r.status))));
  const history = {
    list: () => fetch(withAs("/api/b/" + BOARD + "/history")).then(hjson),
    get: (id) => fetch(withAs("/api/b/" + BOARD + "/history/" + encodeURIComponent(id))).then(hjson),
    save: (v) => fetch(withAs("/api/b/" + BOARD + "/history"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(v) }).then(hjson),
    remove: (id) => fetch(withAs("/api/b/" + BOARD + "/history/" + encodeURIComponent(id)), { method: "DELETE" }).then(hjson),
  };

  // ---- 図に貼る画像（/api/b/<id>/img。フローチャート系の画面が使う） ----
  const images = {
    url: (id) => withAs("/api/b/" + BOARD + "/img/" + encodeURIComponent(id)),
    upload: async (blob) => {
      const r = await fetch(withAs("/api/b/" + BOARD + "/img"), { method: "POST", headers: { "content-type": blob.type }, body: blob });
      if (!r.ok) throw new Error((await r.text()) || r.status as any);
      return (await r.json()).id;
    },
  };

  window.claude = { use: async (name) => (name === "db" ? db : name === "user" ? user : name === "room" ? room : name === "history" ? history : name === "images" ? images : null) };
  getMe().then((r) => { if (r) { myId = r.id; rebuildPeers(); } });
  connect();
})();

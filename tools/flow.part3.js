/* ---------- 右の欄 ---------- */
let ovTab = "help", mmDraft = "", mmMsg = "", mmArm = false;
const SHAPE_BTNS = (cur) => SHAPE_KEYS.map((k) => `<button type="button" data-shape="${k}" aria-pressed="${cur === k}" title="${esc(SHAPES[k].label)}" aria-label="${esc(SHAPES[k].label)}">${miniShape(k)}</button>`).join("");
const SWATCHES = (cur, attr = "data-color") => Object.entries(THEMES).map(([k, t]) => `<button type="button" ${attr}="${k}" aria-pressed="${cur === k}" title="${t.name}" aria-label="${t.name}" style="background:${t.fill};box-shadow:0 0 0 1px ${t.stroke}${cur === k ? ",0 0 0 3px #2563eb" : ""}"></button>`).join("");
const ICON_BTNS = (cur) => `<button type="button" data-icon="" aria-pressed="${!cur}" title="なし" aria-label="アイコンなし">なし</button>` + ICON_KEYS.map((k) => `<button type="button" data-icon="${k}" aria-pressed="${cur === k}" title="${esc(ICONS[k][0])}" aria-label="${esc(ICONS[k][0])}">${iconSvg(k)}</button>`).join("");
const SIDE_SEG = (end, cur) => `<span class="seg" role="group">${[["", "自動"], ["T", "上"], ["R", "右"], ["B", "下"], ["L", "左"]].map(([v, t]) => `<button type="button" data-side="${end}" data-v="${v}" aria-pressed="${(cur || "") === v}">${t}</button>`).join("")}</span>`;
function renderPanel(force) {
  const ae = document.activeElement;
  if (!force && ae && panel.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  const nIds = selIds("n"), lIds = selIds("l"), fIds = selIds("f");
  const ro = !canWrite;
  let h = "";
  if (nIds.length === 1 && SEL.size === 1) {
    const n = S.nodes.get(nIds[0]); if (!n) return;
    h = `<h2>${esc(SHAPES[n.shape].label)}</h2><p class="sub">ダブルクリックか Enter で、図の上で文字を直せます。Tab で下に次の図形。</p>
      <div class="lbl">文字</div><textarea id="p-text" ${ro ? "readonly" : ""}>${esc(n.text || "")}</textarea>
      <div class="lbl">形</div><div class="grid-shapes" id="p-shapes">${SHAPE_BTNS(n.shape)}</div>
      <div class="lbl">色</div><div class="swatches" id="p-colors">${SWATCHES(n.color)}</div>
      <div class="lbl">アイコン</div><div class="grid-icons" id="p-icons">${ICON_BTNS(n.icon)}</div>
      <div class="lbl">文字の大きさ</div><div class="row"><span class="seg" role="group">${[[12, "小"], [13.5, "中"], [16, "大"], [20, "特大"]].map(([v, t]) => `<button type="button" data-fs="${v}" aria-pressed="${(n.fs || 13.5) === v}">${t}</button>`).join("")}</span><span class="seg"><button type="button" id="p-bold" aria-pressed="${!!n.bold}"><b>B</b> 太字</button></span></div>
      <div class="lbl">大きさ</div><div class="row"><label>幅 <input type="number" id="p-w" value="${Math.round(n.w)}" min="40" step="8"></label><label>高さ <input type="number" id="p-h" value="${Math.round(n.h)}" min="28" step="8"></label><button class="btn small" type="button" id="p-fit">文字に合わせる</button></div>
      <div class="row" style="margin-top:18px"><button class="btn small" type="button" id="p-dup">複製（⌘D）</button><button class="btn small danger" type="button" id="p-del">消す</button></div>`;
  } else if (nIds.length > 1 || (nIds.length && SEL.size > 1)) {
    h = `<h2>${nIds.length} 個の図形</h2><p class="sub">⇧ を押しながらクリック・ドラッグで、選ぶものを足せます。</p>
      <div class="lbl">形</div><div class="grid-shapes" id="p-shapes">${SHAPE_BTNS(null)}</div>
      <div class="lbl">色</div><div class="swatches" id="p-colors">${SWATCHES(null)}</div>
      <div class="lbl">そろえる</div><div class="row"><span class="seg" role="group">${[["l", "左"], ["c", "横の中央"], ["r", "右"]].map(([v, t]) => `<button type="button" data-align="${v}">${t}</button>`).join("")}</span><span class="seg" role="group">${[["t", "上"], ["m", "縦の中央"], ["b", "下"]].map(([v, t]) => `<button type="button" data-align="${v}">${t}</button>`).join("")}</span></div>
      <div class="lbl">間を同じにする</div><div class="row"><span class="seg"><button type="button" data-dist="x">横に</button><button type="button" data-dist="y">縦に</button></span><button class="btn small" type="button" id="p-group">グループで囲む</button></div>
      <div class="row" style="margin-top:18px"><button class="btn small danger" type="button" id="p-del">消す</button></div>`;
  } else if (lIds.length === 1 && SEL.size === 1) {
    const l = S.links.get(lIds[0]); if (!l) return;
    h = `<h2>矢印</h2><p class="sub">${esc(nodeLabel(l.a.t))} → ${esc(nodeLabel(l.b.t))}<br>両端の白い丸をドラッグすると、つなぎ直せます。</p>
      <div class="lbl">文言</div><input type="text" id="p-label" value="${esc(l.label || "")}" placeholder="例: はい／いいえ" ${ro ? "readonly" : ""}>
      <div class="lbl">線</div><div class="row"><span class="seg" role="group"><button type="button" data-line="solid" aria-pressed="${!l.dash && !l.bold}"><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="1.6"/></svg>実線</button><button type="button" data-line="dash" aria-pressed="${!!l.dash}"><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.5"/></svg>点線</button><button type="button" data-line="bold" aria-pressed="${!!l.bold && !l.dash}"><svg viewBox="0 0 18 14"><path d="M1 7h16" stroke="currentColor" stroke-width="3.2"/></svg>太線</button></span></div>
      <div class="lbl">矢印</div><div class="row"><span class="seg" role="group">${[["end", "→ 終わりに"], ["both", "↔ 両方"], ["none", "なし"]].map(([v, t]) => `<button type="button" data-arrow="${v}" aria-pressed="${(l.arrow || "end") === v}">${t}</button>`).join("")}</span><button class="btn small" type="button" id="p-flip" title="向きを逆にする">⇄ 逆向き</button></div>
      <div class="lbl">色</div><div class="swatches" id="p-lcolors"><button type="button" data-lcolor="" aria-pressed="${!l.color}" title="標準" aria-label="標準" style="background:#55554f"></button>${Object.entries(THEMES).filter(([k]) => k !== "white").map(([k, t]) => `<button type="button" data-lcolor="${k}" aria-pressed="${l.color === k}" title="${t.name}" aria-label="${t.name}" style="background:${t.stroke}"></button>`).join("")}</div>
      <div class="lbl">つなぐ辺</div><div class="row" style="gap:4px 8px"><span style="font-size:12px;color:var(--muted);width:34px">始点</span>${SIDE_SEG("a", l.a.s)}</div><div class="row" style="gap:4px 8px;margin-top:6px"><span style="font-size:12px;color:var(--muted);width:34px">終点</span>${SIDE_SEG("b", l.b.s)}</div>
      <div class="row" style="margin-top:18px"><button class="btn small danger" type="button" id="p-del">消す</button></div>`;
  } else if (fIds.length === 1 && SEL.size === 1) {
    const f = S.frames.get(fIds[0]); if (!f) return;
    const kind = isGroup(f) ? "group" : f.dir === "v" ? "vlane" : "lane";
    h = `<h2>${isGroup(f) ? "グループ" : "レーン"}</h2><p class="sub">名前の帯をドラッグすると、中の図形ごと動きます。右下の角で大きさを変えられます。</p>
      <div class="lbl">名前</div><input type="text" id="p-flabel" value="${esc(f.label || "")}" ${ro ? "readonly" : ""}>
      <div class="lbl">種類</div><div class="row"><span class="seg" role="group">${[["lane", "横のレーン"], ["vlane", "縦のレーン"], ["group", "グループ"]].map(([v, t]) => `<button type="button" data-fkind="${v}" aria-pressed="${kind === v}">${t}</button>`).join("")}</span></div>
      <div class="lbl">色</div><div class="swatches" id="p-fcolors">${SWATCHES(f.color || "gray", "data-fcolor")}</div>
      <div class="row" style="margin-top:18px"><button class="btn small" type="button" id="p-fsel">中の図形を選ぶ</button><button class="btn small danger" type="button" id="p-del">消す（中の図形は残す）</button></div>`;
  } else if (SEL.size) {
    h = `<h2>${SEL.size} 個を選んでいます</h2><div class="row" style="margin-top:12px"><button class="btn small danger" type="button" id="p-del">消す</button></div>`;
  } else {
    const nc = S.nodes.size, lc = S.links.size, fc = S.frames.size;
    const tab = (k, t, n) => `<button type="button" role="tab" data-tabgroup="ov" data-tab="${k}" aria-selected="${ovTab === k}">${t}${n ? `<span class="n">${n}</span>` : ""}</button>`;
    h = `<h2>${esc(pageTitle())}</h2>
      <div class="stats"><div><b>${nc}</b><span>図形</span></div><div><b>${lc}</b><span>矢印</span></div><div><b>${fc}</b><span>レーン・グループ</span></div></div>
      <div class="tabs" role="tablist">${tab("help", "使い方")}${tab("mm", "Mermaid")}${tab("ex", "書き出す")}${tab("cm", "コメント", openCount() || null)}</div>
      <div class="pane"${ovTab === "help" ? "" : " hidden"}>${helpHtml()}</div>
      <div class="pane"${ovTab === "mm" ? "" : " hidden"}>${mermaidHtml()}</div>
      <div class="pane"${ovTab === "ex" ? "" : " hidden"}>${exportHtml()}</div>
      <div class="pane"${ovTab === "cm" ? "" : " hidden"}>${ovTab === "cm" ? commentListHtml() : ""}</div>`;
  }
  panel.innerHTML = h;
  wirePanel();
}
const pageTitle = () => { const p = S.meta.get("page"); return (p && p.title) || "フローチャート"; };
function helpHtml() {
  const k = (s) => `<kbd class="k">${s}</kbd>`, mod = isMac ? "⌘" : "Ctrl";
  return `<ul class="help">
    <li><b>図形を置く</b><span>左のパレットからクリックかドラッグ。何もない所をダブルクリックでも置けます</span></li>
    <li><b>つなぐ</b><span>図形にマウスを乗せると出る青い丸から、相手の図形へドラッグ。何もない所で離すと、つながった新しい図形ができます</span></li>
    <li><b>次の図形</b><span>図形を選ぶと出る ＋ を押す（${k("Tab")} で下、${k("⇧Tab")} で右）。分岐からは「はい」「いいえ」が付きます</span></li>
    <li><b>文字</b><span>ダブルクリックか ${k("Enter")}。${k("Esc")} か外をクリックで決定</span></li>
    <li><b>選ぶ</b><span>クリック。${k("⇧")} を押しながらで足す・何もない所を ${k("⇧")}＋ドラッグで囲む。${k(mod + "A")} で全部</span></li>
    <li><b>動かす</b><span>ドラッグ（ほかの図形のまん中にそろうとピンクの線）。矢印キーで少しずつ。${k("⌥")} を押すとマス目に合わせない</span></li>
    <li><b>図を動かす</b><span>何もない所をドラッグ、2本指でスクロール。拡大は ${k(mod)}＋スクロールかピンチ。${k("⇧1")} で全体</span></li>
    <li><b>レーン</b><span>パレットの「区切り」から。名前の帯をドラッグすると中の図形ごと動きます</span></li>
    <li><b>整える</b><span>上の「整える」で、矢印のつながりから自動で並べます（レーンがあればレーンに沿って）</span></li>
    <li><b>その他</b><span>${k(mod + "Z")} 元に戻す・${k("⇧" + mod + "Z")} やり直す・${k(mod + "C")}／${k(mod + "V")}／${k(mod + "D")}・${k("Delete")} 消す・${k("C")} コメント</span></li>
  </ul>`;
}
function mermaidHtml() {
  return `<p class="sub" style="margin-top:12px">Mermaid の <code>flowchart</code> を貼ると、図形と矢印を自動で並べて作ります。<code>subgraph</code> はレーンになります（TD なら縦、LR なら横）。</p>
    <textarea class="code" id="mm-text" spellcheck="false" placeholder="flowchart TD&#10;  A([開始]) --> B[受け付ける]&#10;  B --> C{在庫はある？}&#10;  C -->|はい| D[[出荷する]]&#10;  C -->|いいえ| E[/取り寄せる/]">${esc(mmDraft)}</textarea>
    <div class="row" style="margin-top:8px"><button class="btn small primary" type="button" id="mm-add" ${canWrite ? "" : "disabled"}>図に足す</button><button class="btn small${mmArm ? " armed" : ""}" type="button" id="mm-replace" ${canWrite ? "" : "disabled"}>${mmArm ? "もう一度押すと置きかえ" : "今の図と置きかえる"}</button></div>
    <div class="note ${mmMsg.startsWith("✓") ? "ok" : ""}" id="mm-msg">${esc(mmMsg)}</div>
    <div class="lbl">今の図を Mermaid にする</div>
    <div class="row"><button class="btn small" type="button" id="mm-out" data-dir="TD">縦（TD）で書き出す</button><button class="btn small" type="button" id="mm-out2" data-dir="LR">横（LR）</button></div>
    <p class="note">書き出すと上の欄に入り、コピーもされます。アイコン・色・位置は Mermaid には入りません。</p>`;
}
function exportHtml() {
  const bid = (location.pathname.match(/^\/b\/([^/]+)/) || [])[1];
  return `<p class="sub" style="margin-top:12px">資料に貼るときは画像、控えやほかの図への移し替えは JSON を使います。</p>
    <div class="row"><button class="btn small" type="button" id="ex-png">画像（PNG）</button><button class="btn small" type="button" id="ex-svg">画像（SVG）</button>${bid ? `<a class="btn small" href="${esc((window.erProfile ? window.erProfile.withAs : (u) => u)("/api/b/" + bid + "/export"))}" download>JSON（控え）</a>` : ""}</div>
    <p class="note">画像は、図の全体（選んでいる所だけでなく）を白い背景で書き出します。PNG は2倍の細かさです。</p>`;
}
function wirePanel() {
  const one = selOne(), nIds = selIds("n");
  const q = (s) => panel.querySelector(s), qa = (s) => panel.querySelectorAll(s);
  const editNodes = (fn) => { if (!canWrite) return; const ch = nIds.map((id) => { const n = S.nodes.get(id); return n ? putN(id, fn({ ...n })) : null; }).filter(Boolean); if (ch.length) apply(ch); renderPanel(true); };
  qa("[data-tabgroup=ov]").forEach((b) => (b.onclick = () => { ovTab = b.dataset.tab; renderPanel(true); }));
  if (ovTab === "cm" && !SEL.size) wireCommentList();
  const del = q("#p-del"); if (del) del.onclick = deleteSel;
  // 図形
  const pt = q("#p-text"); if (pt) pt.onchange = () => editNodes((n) => { const sz = FK.fitSize(n.shape, pt.value, n.w, n.h, { fs: n.fs, icon: n.icon }); n.text = pt.value; n.h = Math.max(n.h, sz.h); return n; });
  qa("#p-shapes [data-shape]").forEach((b) => (b.onclick = () => editNodes((n) => { const old = SHAPES[n.shape], nw = SHAPES[b.dataset.shape]; if (n.w === old.w && n.h === old.h) { n.x += (n.w - nw.w) / 2; n.y += (n.h - nw.h) / 2; n.w = nw.w; n.h = nw.h; } if (n.color === old.color) n.color = nw.color; n.shape = b.dataset.shape; return n; })));
  qa("#p-colors [data-color]").forEach((b) => (b.onclick = () => editNodes((n) => ({ ...n, color: b.dataset.color }))));
  qa("#p-icons [data-icon]").forEach((b) => (b.onclick = () => editNodes((n) => { if (b.dataset.icon) n.icon = b.dataset.icon; else delete n.icon; const sz = FK.fitSize(n.shape, n.text, n.w, n.h, { fs: n.fs, icon: n.icon }); n.h = Math.max(n.h, sz.h); return n; })));
  qa("[data-fs]").forEach((b) => (b.onclick = () => editNodes((n) => { n.fs = +b.dataset.fs; if (n.fs === 13.5) delete n.fs; const sz = FK.fitSize(n.shape, n.text, n.w, n.h, { fs: n.fs, icon: n.icon }); n.h = Math.max(n.h, sz.h); return n; })));
  const pb = q("#p-bold"); if (pb) pb.onclick = () => editNodes((n) => { if (n.bold) delete n.bold; else n.bold = true; return n; });
  const pw = q("#p-w"), ph = q("#p-h"); if (pw) pw.onchange = () => editNodes((n) => ({ ...n, w: Math.max(40, +pw.value || n.w) })); if (ph) ph.onchange = () => editNodes((n) => ({ ...n, h: Math.max(28, +ph.value || n.h) }));
  const pf = q("#p-fit"); if (pf) pf.onclick = () => editNodes((n) => { const sz = FK.fitSize(n.shape, n.text, null, null, { fs: n.fs, icon: n.icon }); return { ...n, w: sz.w, h: sz.h }; });
  const pd = q("#p-dup"); if (pd) pd.onclick = () => { copySel(false); paste(); };
  qa("[data-align]").forEach((b) => (b.onclick = () => {
    const ns = nIds.map(T).filter(Boolean); if (ns.length < 2) return; const a = b.dataset.align;
    const v = a === "l" ? Math.min(...ns.map((n) => n.x)) : a === "r" ? Math.max(...ns.map((n) => n.x + n.w)) : a === "t" ? Math.min(...ns.map((n) => n.y)) : a === "b" ? Math.max(...ns.map((n) => n.y + n.h)) : a === "c" ? ns.reduce((s, n) => s + n.x + n.w / 2, 0) / ns.length : ns.reduce((s, n) => s + n.y + n.h / 2, 0) / ns.length;
    apply(ns.map((n) => { const d = strip(n); if (a === "l") d.x = v; if (a === "r") d.x = v - n.w; if (a === "c") d.x = Math.round(v - n.w / 2); if (a === "t") d.y = v; if (a === "b") d.y = v - n.h; if (a === "m") d.y = Math.round(v - n.h / 2); return putN(n.id, d); }));
  }));
  qa("[data-dist]").forEach((b) => (b.onclick = () => {
    const ax = b.dataset.dist, ns = nIds.map(T).filter(Boolean).sort((p, q2) => (ax === "x" ? p.x - q2.x : p.y - q2.y)); if (ns.length < 3) return;
    const len = (n) => (ax === "x" ? n.w : n.h), pos = (n) => (ax === "x" ? n.x : n.y);
    const total = pos(ns[ns.length - 1]) + len(ns[ns.length - 1]) - pos(ns[0]), gap = (total - ns.reduce((s, n) => s + len(n), 0)) / (ns.length - 1);
    let p = pos(ns[0]); apply(ns.map((n) => { const d = strip(n); d[ax] = Math.round(p); p += len(n) + gap; return putN(n.id, d); }));
  }));
  const pg = q("#p-group"); if (pg) pg.onclick = () => addFrame("group");
  // 矢印
  const editLink = (fn) => { if (!canWrite || !one || one[0] !== "l") return; const id = one.slice(2), l = S.links.get(id); if (!l) return; apply([putL(id, fn(clone(l)))]); renderPanel(true); };
  const pl = q("#p-label"); if (pl) { pl.onchange = () => editLink((l) => { if (pl.value.trim()) l.label = pl.value.trim(); else delete l.label; return l; }); pl.onkeydown = (ev) => { if (ev.key === "Enter") pl.blur(); }; }
  qa("[data-line]").forEach((b) => (b.onclick = () => editLink((l) => { delete l.dash; delete l.bold; if (b.dataset.line === "dash") l.dash = true; if (b.dataset.line === "bold") l.bold = true; return l; })));
  qa("[data-arrow]").forEach((b) => (b.onclick = () => editLink((l) => ({ ...l, arrow: b.dataset.arrow }))));
  const pfl = q("#p-flip"); if (pfl) pfl.onclick = () => editLink((l) => ({ ...l, a: l.b, b: l.a }));
  qa("[data-lcolor]").forEach((b) => (b.onclick = () => editLink((l) => { if (b.dataset.lcolor) l.color = b.dataset.lcolor; else delete l.color; return l; })));
  qa("[data-side]").forEach((b) => (b.onclick = () => editLink((l) => { const e = b.dataset.side; l[e] = { t: l[e].t }; if (b.dataset.v) l[e].s = b.dataset.v; return l; })));
  // レーン・グループ
  const editFrame = (fn) => { if (!canWrite || !one || one[0] !== "f") return; const id = one.slice(2), f = S.frames.get(id); if (!f) return; apply([putF(id, fn({ ...f }))]); renderPanel(true); };
  const pfl2 = q("#p-flabel"); if (pfl2) { pfl2.onchange = () => editFrame((f) => ({ ...f, label: pfl2.value })); pfl2.onkeydown = (ev) => { if (ev.key === "Enter") pfl2.blur(); }; }
  qa("[data-fkind]").forEach((b) => (b.onclick = () => editFrame((f) => { const k = b.dataset.fkind; if (k === "group") { f.kind = "group"; delete f.dir; } else { f.kind = "lane"; f.dir = k === "vlane" ? "v" : "h"; } return f; })));
  qa("[data-fcolor]").forEach((b) => (b.onclick = () => editFrame((f) => ({ ...f, color: b.dataset.fcolor }))));
  const pfs = q("#p-fsel"); if (pfs) pfs.onclick = () => { const f = F(one.slice(2)); setSel([...S.nodes].filter(([, n]) => insideFrame(n, f)).map(([id]) => "n:" + id)); };
  // Mermaid
  const mt = q("#mm-text"); if (mt) mt.oninput = () => { mmDraft = mt.value; mmArm = false; };
  const mAdd = q("#mm-add"); if (mAdd) mAdd.onclick = () => importMermaid(false);
  const mRep = q("#mm-replace"); if (mRep) mRep.onclick = () => { if (!mmArm) { mmArm = true; renderPanel(true); return; } mmArm = false; importMermaid(true); };
  for (const id of ["#mm-out", "#mm-out2"]) { const b = q(id); if (b) b.onclick = async () => { mmDraft = FK.toMermaid(boardObj(), { dir: b.dataset.dir }); try { await navigator.clipboard.writeText(mmDraft); mmMsg = "✓ 書き出して、コピーしました"; } catch (_) { mmMsg = "書き出しました（コピーはできませんでした。欄から選んでコピーしてください）"; } renderPanel(true); }; }
  // 書き出し
  const ep = q("#ex-png"); if (ep) ep.onclick = () => exportImage("png");
  const es = q("#ex-svg"); if (es) es.onclick = () => exportImage("svg");
}
const boardObj = () => ({ nodes: Object.fromEntries(S.nodes), links: Object.fromEntries(S.links), frames: Object.fromEntries(S.frames) });
function importMermaid(replace) {
  const g = FK.parseMermaid(mmDraft);
  if (!g.nodes.length) { mmMsg = "図形が見つかりませんでした。flowchart TD のような1行目と、A --> B のような行があるか見てください"; renderPanel(true); return; }
  const b = contentBounds();
  const ox = replace || !b ? 0 : Math.round(b.x + b.w + 120), oy = replace || !b ? 0 : Math.round(b.y);
  const res = FK.layout(g, { x: ox, y: oy, idFor: (p) => uid(p) });
  const ch = [];
  if (replace) { for (const id of S.nodes.keys()) ch.push(putN(id, null)); for (const id of S.links.keys()) ch.push(putL(id, null)); for (const id of S.frames.keys()) ch.push(putF(id, null)); }
  for (const [id, d] of Object.entries(res.frames)) ch.push(putF(id, d));
  for (const [id, d] of Object.entries(res.nodes)) ch.push(putN(id, d));
  for (const [id, d] of Object.entries(res.links)) ch.push(putL(id, d));
  setSel([]); apply(ch);
  mmMsg = `✓ 図形 ${Object.keys(res.nodes).length}・矢印 ${Object.keys(res.links).length}${Object.keys(res.frames).length ? "・レーン " + Object.keys(res.frames).length : ""} を作りました` + (g.errors.length ? `（読めなかった行：${g.errors.length}。${g.errors[0]}）` : "");
  renderPanel(true);
  const xs = Object.values(res.nodes).concat(Object.values(res.frames));
  const x0 = Math.min(...xs.map((n) => n.x)), y0 = Math.min(...xs.map((n) => n.y)), x1 = Math.max(...xs.map((n) => n.x + n.w)), y1 = Math.max(...xs.map((n) => n.y + n.h));
  fitTo({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, 40, 1);
}

/* ---------- 整える（自動で並べる） ---------- */
const menu = $("arr-menu");
function closeMenu() { menu.hidden = true; }
$("arrange").onclick = (ev) => {
  ev.stopPropagation();
  if (!menu.hidden) return closeMenu();
  const lanes = [...S.frames.values()].filter((f) => f.kind === "lane");
  const hl = lanes.filter((f) => f.dir !== "v").length, vl = lanes.filter((f) => f.dir === "v").length;
  const hint = selIds("n").length > 1 ? "選んだ図形だけ" : "図の全部";
  menu.innerHTML = (lanes.length ? `<button type="button" data-arr="lanes">${vl > hl ? "縦のレーン" : "横のレーン"}に沿って並べる<small>${hint}</small></button>` : "")
    + `<button type="button" data-arr="TD"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="6" y="1.5" width="6" height="3.5" rx="1"/><rect x="6" y="13" width="6" height="3.5" rx="1"/><path d="M9 5v8"/></svg>上から下へ並べる<small>${hint}</small></button>`
    + `<button type="button" data-arr="LR"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.5" y="7" width="4" height="4" rx="1"/><rect x="12.5" y="7" width="4" height="4" rx="1"/><path d="M5.5 9h7"/></svg>左から右へ並べる<small>${hint}</small></button>`;
  const r = $("arrange").getBoundingClientRect(), sr = stage.getBoundingClientRect();
  menu.style.left = Math.max(8, r.left - sr.left) + "px"; menu.style.top = "8px"; menu.hidden = false;
};
document.addEventListener("click", (ev) => { if (!menu.hidden && !menu.contains(ev.target) && ev.target !== $("arrange")) closeMenu(); });
menu.addEventListener("click", (ev) => { const b = ev.target.closest("[data-arr]"); if (!b) return; closeMenu(); arrangeNow(b.dataset.arr); });
function arrangeNow(mode) {
  if (!canWrite || !S.nodes.size) return;
  const only = selIds("n").length > 1 ? new Set(selIds("n")) : null;
  const ids = [...S.nodes.keys()].filter((id) => !only || only.has(id));
  const ns = ids.map(T), b0 = { x: Math.min(...ns.map((n) => n.x)), y: Math.min(...ns.map((n) => n.y)) };
  const links = [...S.links.values()].filter((l) => ids.includes(l.a.t) && ids.includes(l.b.t)).map((l) => ({ a: l.a.t, b: l.b.t }));
  const ch = [];
  // グループ：前に中にいた図形を、並べたあとに包み直す
  const groups = [...S.frames].filter(([, f]) => isGroup(f)).map(([id, f]) => [id, f, ns.filter((n) => insideFrame(n, f)).map((n) => n.id)]);
  if (mode === "lanes") {
    const lanes = [...S.frames].filter(([, f]) => f.kind === "lane");
    const vert = lanes.filter(([, f]) => f.dir === "v").length > lanes.filter(([, f]) => f.dir !== "v").length;
    const use = lanes.filter(([, f]) => (f.dir === "v") === vert).sort((p, q) => (vert ? p[1].x - q[1].x : p[1].y - q[1].y));
    const laneOf = (n) => { const hit = use.find(([, f]) => insideFrame(n, f)); return hit ? hit[0] : null; };
    const res = FK.arrange({ nodes: ns.map((n) => ({ id: n.id, w: n.w, h: n.h, lane: laneOf(n) })), links }, { dir: vert ? "TD" : "LR", lanes: use.map(([id]) => id), laneMin: vert ? 220 : 150 });
    const first = use[0] ? use[0][1] : { x: b0.x, y: b0.y }, ox = first.x, oy = first.y, HEAD = 44, PAD = 32;
    const sx = vert ? 0 : HEAD + PAD, sy = vert ? HEAD + PAD : 0;
    const pos = new Map(); for (const n of ns) { const p = res.pos.get(n.id); pos.set(n.id, { x: ox + p.x + sx, y: oy + p.y + sy }); }
    for (const n of ns) ch.push(putN(n.id, { ...strip(n), ...pos.get(n.id) }));
    const len = vert ? Math.max(...ns.map((n) => pos.get(n.id).y + n.h)) - oy + PAD : Math.max(...ns.map((n) => pos.get(n.id).x + n.w)) - ox + PAD;
    for (const L of res.lanes) { const hit = use.find(([id]) => id === L.id); if (!hit) continue; const [fid, f] = hit; ch.push(putF(fid, vert ? { ...f, x: ox + L.start, y: oy, w: L.size, h: Math.max(len, f.h * 0 + 200) } : { ...f, x: ox, y: oy + L.start, w: Math.max(len, 400), h: L.size })); }
  } else {
    const res = FK.arrange({ nodes: ns.map((n) => ({ id: n.id, w: n.w, h: n.h })), links }, { dir: mode });
    for (const n of ns) { const p = res.pos.get(n.id); ch.push(putN(n.id, { ...strip(n), x: Math.round(b0.x + p.x), y: Math.round(b0.y + p.y) })); }
  }
  const after = new Map(ch.filter((c) => c.coll === "nodes").map((c) => [c.id, c.data]));
  for (const [gid, g, mem] of groups) { const ms = mem.map((id) => after.get(id) || S.nodes.get(id)).filter(Boolean); if (!ms.length) continue; const x0 = Math.min(...ms.map((n) => n.x)) - 28, y0 = Math.min(...ms.map((n) => n.y)) - 44, x1 = Math.max(...ms.map((n) => n.x + n.w)) + 28, y1 = Math.max(...ms.map((n) => n.y + n.h)) + 28; ch.push(putF(gid, { ...g, x: x0, y: y0, w: x1 - x0, h: y1 - y0 })); }
  // 矢印のつなぐ辺は自動に戻す（並べ方が変わるので）
  for (const [lid, l] of S.links) if (ids.includes(l.a.t) && ids.includes(l.b.t) && (l.a.s || l.b.s)) ch.push(putL(lid, { ...l, a: { t: l.a.t }, b: { t: l.b.t } }));
  apply(ch);
  setTimeout(fitAll, 30);
}

/* ---------- 画像で書き出す ---------- */
function exportImage(type) {
  const b = contentBounds(); if (!b) return;
  const keep = new Set(SEL), ed = editing; SEL.clear(); sel = null; editing = null; render();
  const pad = 32, W = Math.ceil(b.w + pad * 2), H = Math.ceil(b.h + pad * 2);
  const out = document.createElementNS(NS, "svg");
  out.setAttribute("xmlns", NS); out.setAttribute("width", W); out.setAttribute("height", H); out.setAttribute("viewBox", `${b.x - pad} ${b.y - pad} ${W} ${H}`);
  out.innerHTML = `<style>text{font-family:"Noto Sans JP","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif}</style>` + svg.querySelector("defs").outerHTML + `<rect x="${b.x - pad}" y="${b.y - pad}" width="${W}" height="${H}" fill="#ffffff"/>`;
  for (const g of [gF, gE, gN, gL]) out.appendChild(g.cloneNode(true));
  out.querySelectorAll(".port, .hit, .border").forEach((n) => n.remove());
  SEL.clear(); keep.forEach((k) => SEL.add(k)); sel = SEL.size ? { size: SEL.size } : null; editing = ed; requestRender();
  const text = new XMLSerializer().serializeToString(out), name = (pageTitle() || "flowchart").replace(/[\\/:*?"<>|]/g, "_");
  const dl = (blob, ext) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name}.${ext}`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  if (type === "svg") return dl(new Blob([text], { type: "image/svg+xml" }), "svg");
  const img = new Image(), scale = 2;
  img.onload = () => { const c = document.createElement("canvas"); c.width = W * scale; c.height = H * scale; const x = c.getContext("2d"); x.scale(scale, scale); x.drawImage(img, 0, 0); c.toBlob((bl) => bl && dl(bl, "png"), "image/png"); };
  img.onerror = () => setStatus("err", "画像にできませんでした");
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text);
}

/* ---------- 題名 ---------- */
const titleIn = $("title");
function renderHead() { if (document.activeElement !== titleIn) titleIn.value = pageTitle(); titleIn.readOnly = !canWrite; document.title = pageTitle() + "｜フローチャート"; }
titleIn.addEventListener("keydown", (ev) => { if (ev.key === "Enter") titleIn.blur(); if (ev.key === "Escape") { titleIn.value = pageTitle(); titleIn.blur(); } });
titleIn.addEventListener("change", () => { const v = titleIn.value.trim(); if (!v || v === pageTitle()) { titleIn.value = pageTitle(); return; } const p = S.meta.get("page") || {}; apply([{ coll: "meta", id: "page", data: { ...p, title: v.slice(0, 200), sub: p.sub || "" } }]); renderHead(); });
if (/^\/b\//.test(location.pathname)) { const bk = $("back"); bk.hidden = false; bk.href = window.erProfile ? window.erProfile.withAs("/") : "/"; }

/* ---------- 空のとき ---------- */
function showMsg(html) { const m = $("msg"); m.hidden = !html; m.firstElementChild.innerHTML = html || ""; }
function emptyCheck() {
  if (loaded.nodes && loaded.frames && !S.nodes.size && !S.frames.size) showMsg(canWrite ? `<b>まだ何もありません</b><br>左のパレットから図形を置くか、何もない所をダブルクリック。<br>右の欄の「Mermaid」タブに貼ると、まとめて作れます。` : "まだ何もありません");
  else if ($("msg").firstElementChild.innerHTML.startsWith("<b>まだ")) showMsg("");
}

/*@@COLLAB@@*/

/* ---------- 読み込み ---------- */
let fitted = false;
async function start() {
  renderPanel(true);
  if (!window.claude || typeof window.claude.use !== "function") { showMsg("保存先につながりません。図の一覧から開き直してください。"); setStatus("err", "保存先が使えません"); return; }
  db = await window.claude.use("db");
  if (!db) { showMsg("保存先が使えません。"); setStatus("err", "保存先が使えません"); return; }
  try { const user = await window.claude.use("user"); const c = user ? await user.can("data.write") : null; canWrite = c !== false; } catch (_) { canWrite = true; }
  setStatus(canWrite ? "idle" : "ro"); renderHead();
  $("palette").hidden = !canWrite; $("arrange").disabled = !canWrite;
  const timer = setTimeout(() => { if (!(loaded.nodes && loaded.links && loaded.frames)) { showMsg("保存先にまだ届きません。通信の状態を確かめてください。"); setStatus("err", "読み込めていません"); } }, 10000);
  db.collection("meta").onSnapshot((snap) => { const m = new Map(); for (const d of snap.docs) { const v = d.data(); if (VALID.meta(v)) m.set(d.id, v); } overlayPending("meta", m); S.meta = m; renderHead(); if (!SEL.size) renderPanel(); }, () => {});
  for (const coll of ["nodes", "links", "frames"]) {
    db.collection(coll).onSnapshot((snap) => {
      const m = new Map();
      for (const d of snap.docs) { const v = d.data(); if (VALID[coll](v)) m.set(d.id, v); }
      overlayPending(coll, m);
      S[coll] = m; loaded[coll] = true;
      for (const k of [...SEL]) { const c2 = { n: "nodes", l: "links", f: "frames" }[k[0]]; if (c2 === coll && !m.has(k.slice(2))) SEL.delete(k); }
      sel = SEL.size ? { size: SEL.size } : null;
      if (loaded.nodes && loaded.links && loaded.frames) {
        clearTimeout(timer);
        if ($("status").textContent === "読み込み中…") setStatus(canWrite ? "idle" : "ro");
        if (!fitted) { fitted = true; if (S.nodes.size || S.frames.size) fitAll(); }
        emptyCheck();
      }
      requestRender(); renderPanel();
    }, (err) => { clearTimeout(timer); loaded[coll] = true; showMsg("保存先から読み込めませんでした（" + esc(err && err.code) + "）。"); setStatus("err", "読み込めませんでした"); });
  }
  initCollab();
}
window.addEventListener("resize", () => requestRender());
applyView();
start();

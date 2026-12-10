// 選んだ物と右の欄・使い方の窓
import { $, APP_VIEW, ENDS, END_SYM, END_TEXT, FRAME_COLORS, H, KEYCOL, KEYS, KIND, S, SCH_EMBED, ST, T, clone, esc, frameKey, loaded, panel, rowName, uid } from "./core";
import { boardJson, buildFromSchema, canDownload, edgeInSchema, schCol, schT } from "./schema";
import { W, isGroup, requestRender } from "./render";
import { panelNote } from "./notes";
import { fitAll, fitTo } from "./view";
import { apply, setStatus } from "./save";
import { addSchemaTable, deleteFrameWithContents, deleteSelection, edgesOfRow, edgesOfTable, frameContents, putEdge, putFrame, putTable, schemaEdgeChanges } from "./edit";
import { fitFrame, framesMembers } from "./pointer";
import { commentListHtml, openCount, wireCommentList } from "./collab";

// ---------- selection & panel ----------
export function select(s?, pan?) {
  if (!(s && ST.sel && s.type === ST.sel.type && s.id === ST.sel.id)) { ST.stkPal = false; ST.stkDel = false; }
  ST.sel = s;
  if (!s || s.type !== "multi") ST.multi.clear(); // ひとつを選んだら、いくつも選んでいたのはやめる
  if (s && pan && s.type === "table") { const t = T(s.id); if (t) fitTo({ x: t.x - 300, y: t.y - 200, w: W(t) + 600, h: H(t) + 400 }, 30, 1); }
  requestRender(); renderPanel(true);
}
export function opts(list?, cur?) { return list.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join(""); }
// 列の型の選択肢（Prisma の型。? = null 可、[] = リスト）。一覧にない型が入っている行は、その型を先頭に残す
export const TYPE_GROUPS: [string, string[]][] = [
  ["文字", ["String", "String?", "String[]"]],
  ["数値", ["Int", "Int?", "Int[]", "BigInt", "BigInt?", "Float", "Float?", "Decimal", "Decimal?"]],
  ["真偽", ["Boolean", "Boolean?"]],
  ["日時", ["DateTime", "DateTime?"]],
  ["選択肢", ["enum", "enum?", "enum[]"]],
  ["その他", ["Json", "Json?", "Bytes", "Bytes?"]],
];
export function typeOpts(cur?) {
  const known = TYPE_GROUPS.some(([, ts]) => ts.includes(cur));
  const one = (v?) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(v)}</option>`;
  return (known ? "" : `<option value="${esc(cur)}" selected>${esc(cur || "（なし）")}</option>`) + TYPE_GROUPS.map(([g, ts]) => `<optgroup label="${esc(g)}">${ts.map(one).join("")}</optgroup>`).join("");
}
export const dis = () => (ST.canWrite ? "" : " disabled");
export function renderPanel(force?) {
  if (!force && panel.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { ST.panelDirty = true; return; }
  ST.panelDirty = false;
  if (ST.sel?.type === "table" && S.tables.has(ST.sel.id)) panelTable(ST.sel.id);
  else if (ST.sel?.type === "edge" && S.edges.has(ST.sel.id)) panelEdge(ST.sel.id);
  else if (ST.sel?.type === "frame" && S.frames.has(ST.sel.id)) panelFrame(ST.sel.id);
  else if (ST.sel?.type === "note" && S.notes.has(ST.sel.id)) panelNote(ST.sel.id);
  else if (ST.sel?.type === "multi" && ST.multi.size) panelMulti();
  else { ST.sel = null; panelOverview(); }
}
// いくつも選んでいるとき（⇧・⌘ を押しながらクリック、または囲んで選ぶ）
export function panelMulti() {
  const ks = [...ST.multi], n = (p?) => ks.filter((k) => k.startsWith(p)).length;
  const parts = [[n("t:"), "表"], [n("n:"), "付箋"], [n("f:"), "枠・グループ"]].filter(([c]) => c).map(([c, l]) => `${l} ${c}`).join("、");
  panel.innerHTML = `<h2>${ks.length} 個を選んでいます</h2><p class="sub">${esc(parts)}</p>
    ${howbox([["一緒に動かす", "選んだどれかをドラッグ（枠・グループは中の表も一緒）"], ["足す・外す", "<kbd>⇧</kbd> か <kbd>⌘</kbd> を押しながらクリック"], ["囲んで選ぶ", "<kbd>⇧</kbd> か <kbd>⌘</kbd> を押しながら、あいている所をドラッグ"], ["消す", "<kbd>Delete</kbd>（枠・グループは中の表を残す）"], ["やめる", "<kbd>Esc</kbd>、またはあいている所をクリック"]])}`;
}
export function enumHtml(c?) {
  const en = ST.SCH.enums[c.type];
  return en ? `<details class="enum"><summary>${esc(c.type)} の値（${en.values.length}）</summary><ul>${en.values.map((v) => `<li><code>${esc(v.name)}</code>${v.note ? " … " + esc(v.note) : ""}</li>`).join("")}</ul></details>` : "";
}
export function keyHtml(key?) { return String(key || "").split(",").filter(Boolean).map((k) => `<span style="color:${KEYCOL[k] || "#1a1a1a"}">${esc(k)}</span>`).join(","); }
export function panelTable(id?) {
  if (!ST.HAS_SCH && tabState.tb === "schema") tabState.tb = "rows";
  const t = S.tables.get(id), s = schT(t.name);
  const onBoard = new Set(t.rows.map((r) => r.n));
  const missing = s ? s.columns.filter((c) => !onBoard.has(c.name)) : [];
  const extraN = s ? t.rows.filter((r) => !schCol(t.name, r.n)).length : 0;
  const rel = edgesOfTable(id).map((eid) => { const e = S.edges.get(eid), other = S.tables.get(e.a.t === id ? e.b.t : e.a.t); return { eid, e, other }; }).filter((x) => x.other);
  panel.innerHTML = `
    <h2>表</h2>
    ${howbox([["動かす", "表をドラッグ"], ["つなぐ", "行の横の ○ を、相手の表へドラッグ"], ["消す", "<kbd>Delete</kbd>、または一番下の赤いボタン"]])}
    <label class="f">物理名（表の名前）<input type="text" class="mono" id="p-name" value="${esc(t.name)}"${dis()}></label>
    <label class="f">論理名（空なら出さない）<input type="text" id="p-label" value="${esc(t.label || "")}" placeholder="例: 顧客"${dis()}></label>
    <label class="f">種類（色）<select id="p-kind"${dis()}>${opts(Object.entries(KIND).map(([k, v]) => [k, `${v.color}・${v.label}`]), t.kind)}</select></label>
    ${tabsHtml("tb", [["rows", "列", t.rows.length], ...(ST.HAS_SCH ? [["schema", "schema との違い", s ? missing.length + extraN : null, true]] : []), ["edges", "この表の線", rel.length], ...(window.ErLinks ? [["links", "ほかの図", ErLinks.clean(t.refs).length || null]] : [])])}
    ${pane("tb", "rows", `
    <h3 class="hd" style="--hc:#2f6f72;margin-top:14px"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.8" y="2" width="12.4" height="12" rx="1.6"/><path d="M1.8 5.8h12.4M1.8 9.5h12.4M5.5 5.8V14"/></svg>行（キー・列名・型）</h3>
    <div class="rowhead"><span>キー</span><span>列名${ST.showLogical ? "（下は論理名）" : ""}</span><span>型</span><span></span></div>
    ${ST.showLogical ? `<p class="sub" style="margin:0 0 6px;font-size:11.5px">論理名が空の列は、schema.prisma のコメントを薄い字で出しています（書くとそちらが優先）</p>` : ""}
    <div id="p-rows">${t.rows.map((r, i) => `
      <div class="rowed" data-rid="${esc(r.id)}" data-i="${i}">
        <select data-f="k" aria-label="キー"${dis()}>${opts(KEYS.map((k) => [k, k || "—"]), r.k)}</select>
        <input type="text" class="mono" data-f="n" value="${esc(r.n)}" aria-label="列名"${dis()}>
        <select class="mono" data-f="t" aria-label="型"${dis()}>${typeOpts(r.t)}</select>
        <span class="ops"><button type="button" class="grip" data-op="grip" aria-label="${esc(r.n)} の並べ替え（ドラッグ、または ↑↓ キー）" title="ドラッグで並べ替え（↑↓ キーでも動きます）"${dis()}>⠿</button><button type="button" data-op="del" aria-label="消す"${dis()}>×</button></span>
        ${ST.showLogical ? `<input type="text" class="lgin" data-f="l" value="${esc(r.l || "")}" placeholder="${esc((schCol(t.name, r.n)?.doc || schCol(t.name, r.n)?.inline || "論理名（例: 表示名）"))}" aria-label="${esc(r.n)} の論理名"${dis()}>` : ""}
        ${s && !schCol(t.name, r.n) ? `<span class="nos">schema にない列</span>` : ""}
      </div>`).join("")}</div>
    <div class="bar"><button class="btn small" type="button" id="p-addrow"${dis()}>＋ 行を追加</button></div>`)}
    ${pane("tb", "schema", `
    ${s ? `<p class="sub" style="margin-top:14px">${esc(s.doc || "（schema.prisma にコメントなし）")}<br>Prisma のモデル名: <code>${esc(s.model)}</code></p>` : `<p class="warn" style="margin-top:14px">この名前の表は schema.prisma にありません（自分で足した表）</p>`}
    ${s ? `<h3 class="hd" style="--hc:#a6560c"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v11M3.2 5.2l9.6 5.6M12.8 5.2l-9.6 5.6"/></svg>schema にない列（＊付き）（${extraN}）</h3>${extraN ? `<p class="sub">${t.rows.filter((r) => !schCol(t.name, r.n)).map((r) => `<code>${esc(r.n)}</code>`).join("、")}</p>` : `<p class="sub">なし</p>`}` : ""}
    ${s ? `<h3 class="hd" style="--hc:#2556c4"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.8" y="2" width="9" height="9" rx="1.4" stroke-dasharray="2 1.6"/><path d="M12 9.5v5M9.5 12h5"/></svg>schema にある列で、まだ載せていない列（${missing.length}）</h3>
      ${missing.length ? `<ul class="list">${missing.map((c) => `<li><span><b style="font-size:11px">${keyHtml(c.key)}</b> <code>${esc(c.name)}</code> <span class="sub">${esc(c.typeShort)}・${esc(c.doc || c.inline)}</span></span><button class="btn small" type="button" data-addcol="${esc(c.name)}"${dis()}>＋</button></li>`).join("")}</ul>` : `<p class="sub">全部載っています</p>`}
      <details><summary>schema.prisma の列の説明（${s.columns.length}）</summary>
      <table class="cols"><thead><tr><th>キー</th><th>列名・型</th><th>説明</th></tr></thead><tbody>${s.columns.map((c) => `<tr><td class="k">${keyHtml(c.key)}</td><td><code>${esc(c.name)}</code><div class="t">${esc(c.type)}${c.list ? "[]" : ""}${c.nullable ? "?（null 可）" : ""}</div></td><td>${esc(c.doc || c.inline)}${[c.db ? "@db." + c.db : "", c.default != null ? "初期値 " + c.default : ""].filter(Boolean).length ? `<div class="sub">${esc([c.db ? "@db." + c.db : "", c.default != null ? "初期値 " + c.default : ""].filter(Boolean).join("／"))}</div>` : ""}${enumHtml(c)}</td></tr>`).join("")}</tbody></table>
      ${s.uniques.length ? `<p class="sub">組み合わせで一意（@@unique）: ${s.uniques.map((u) => `<code>${esc(u.columns.join(" ＋ "))}</code>`).join("、")}</p>` : ""}
      </details>` : ""}`)}
    ${pane("tb", "edges", `
    <h3 class="hd" style="--hc:#6b4fa3;margin-top:14px"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="2" width="5.5" height="5" rx="1"/><rect x="9.5" y="9" width="5.5" height="5" rx="1"/><path d="M6.5 4.5h2.5a1.5 1.5 0 0 1 1.5 1.5v3"/></svg>この表の線（${rel.length}）</h3>
    ${rel.length ? `<ul class="list">${rel.map(({ eid, e, other }) => `<li><span><button class="link" type="button" data-gotable="${esc(e.a.t === id ? e.b.t : e.a.t)}">${esc(other.name)}</button>${other.label ? ` <span class="sub">${esc(other.label)}</span>` : ""} <span class="sub">${END_SYM[e.ea || "none"]}―${END_SYM[e.eb || "none"]}${(!ST.HAS_SCH || edgeInSchema(e)) ? "" : "・schema にない線"}</span></span><button class="btn small" type="button" data-goedge="${esc(eid)}">線を選ぶ</button></li>`).join("")}</ul>` : `<p class="sub">なし。行の左右の○から、別の表の行へドラッグするとつなげます</p>`}`)}
    ${window.ErLinks ? pane("tb", "links", `<p class="sub" style="margin-top:14px">ほかの図（とその中の表・図形・カード）へのリンク。押すとその図を開きます。表の左上の印からも開けます。</p><div id="p-refs">${ErLinks.listHtml(t.refs, ST.canWrite)}</div>`) : ""}
    <div class="bar" style="margin-top:18px"><button class="btn danger" type="button" id="p-del"${dis()}>この表を消す</button></div>`;
  const upd = (mut?) => { const d = clone(S.tables.get(id)); mut(d); apply([putTable(id, d)]); };
  if (window.ErLinks) ErLinks.wire($("p-refs"), t.refs, (refs) => { if (!ST.canWrite) return; upd((d) => { if (refs.length) d.refs = refs; else delete d.refs; }); renderPanel(true); }, () => renderPanel());
  $("p-name").onchange = (ev?) => { const v = (ev.target as HTMLInputElement).value.trim(); if (v) upd((d) => (d.name = v)); renderPanel(true); };
  $("p-kind").onchange = (ev?) => upd((d) => (d.kind = (ev.target as HTMLInputElement).value));
  $("p-label").onchange = (ev?) => { const v = (ev.target as HTMLInputElement).value.trim(); upd((d) => { if (v) d.label = v; else delete d.label; }); };
  $("p-rows").addEventListener("change", (ev) => {
    const rowEl = (ev.target as HTMLElement).closest<HTMLElement>(".rowed"); if (!rowEl) return;
    const i = +rowEl.dataset.i, f = (ev.target as HTMLElement).dataset.f;
    upd((d) => { const v = f === "k" ? (ev.target as HTMLInputElement).value : (ev.target as HTMLInputElement).value.trim(); if (f === "l" && !v) delete d.rows[i].l; else d.rows[i][f] = v; });
    if (f === "n") renderPanel(true);
  });
  $("p-rows").addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>("button[data-op]"); if (!b) return;
    const i = +b.closest<HTMLElement>(".rowed").dataset.i, op = b.dataset.op;
    const d = clone(S.tables.get(id));
    if (op === "up" && i > 0) [d.rows[i - 1], d.rows[i]] = [d.rows[i], d.rows[i - 1]];
    else if (op === "down" && i < d.rows.length - 1) [d.rows[i + 1], d.rows[i]] = [d.rows[i], d.rows[i + 1]];
    else if (op === "del") { const rid = d.rows[i].id; d.rows.splice(i, 1); apply([putTable(id, d), ...edgesOfRow(id, rid).map((e) => putEdge(e, null))]); renderPanel(true); return; }
    else return;
    apply([putTable(id, d)]); renderPanel(true);
  });
  // 列の並べ替え：行の ⠿ をドラッグ（⠿ を選んで ↑↓ キーでも動く）
  const moveRow = (from?, to?, focus?) => {
    const d = clone(S.tables.get(id));
    if (from === to || from < 0 || to < 0 || from >= d.rows.length || to >= d.rows.length) return;
    const [r] = d.rows.splice(from, 1); d.rows.splice(to, 0, r);
    if (focus) ST.gripFocus = { rid: r.id, until: Date.now() + 1500 };
    apply([putTable(id, d)]); renderPanel(true);
  };
  if (ST.gripFocus && Date.now() < ST.gripFocus.until) { const g = panel.querySelector(`.rowed[data-rid="${CSS.escape(ST.gripFocus.rid)}"] .grip`); if (g) g.focus(); }
  const rowsBox = $("p-rows");
  rowsBox.addEventListener("keydown", (ev) => {
    const g = (ev.target as HTMLElement).closest && (ev.target as HTMLElement).closest<HTMLElement>(".grip"); if (!g || !ST.canWrite) return;
    const i = +g.closest<HTMLElement>(".rowed").dataset.i;
    if (ev.key === "ArrowUp") { ev.preventDefault(); moveRow(i, i - 1, true); }
    else if (ev.key === "ArrowDown") { ev.preventDefault(); moveRow(i, i + 1, true); }
  });
  rowsBox.addEventListener("pointerdown", (ev) => {
    const g = (ev.target as HTMLElement).closest && (ev.target as HTMLElement).closest<HTMLElement>(".grip"); if (!g || !ST.canWrite || ev.button !== 0) return;
    ev.preventDefault();
    const rowEl = g.closest<HTMLElement>(".rowed"), from = +rowEl.dataset.i, rows = [...rowsBox.querySelectorAll(".rowed")];
    rowEl.classList.add("dragging"); document.body.classList.add("row-dragging");
    let to = from;
    const onMove = (e?) => {
      let p = 0; for (const r of rows) { const b = r.getBoundingClientRect(); if (e.clientY > b.top + b.height / 2) p++; }
      to = p > from ? p - 1 : p;
      rows.forEach((r, k) => { r.classList.toggle("drop-above", to !== from && p < rows.length && k === p); r.classList.toggle("drop-below", to !== from && p === rows.length && k === rows.length - 1); });
      const pb = panel.getBoundingClientRect(); if (e.clientY < pb.top + 40) panel.scrollTop -= 14; else if (e.clientY > pb.bottom - 40) panel.scrollTop += 14;
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp);
      document.body.classList.remove("row-dragging"); rows.forEach((r) => r.classList.remove("dragging", "drop-above", "drop-below"));
      if (to !== from) moveRow(from, to, false);
    };
    window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp);
  });
  $("p-addrow").onclick = () => { const rid = uid("r_"); upd((d) => d.rows.push({ id: rid, k: "", n: "new_column", t: "String" })); renderPanel(true); setTimeout(() => { const i = panel.querySelector(`.rowed[data-rid="${rid}"] input[data-f="n"]`); if (i) { i.focus(); i.select(); } }, 20); };
  panel.querySelectorAll("[data-addcol]").forEach((b) => (b.onclick = () => {
    const c = s.columns.find((x) => x.name === b.dataset.addcol); if (!c) return;
    const d = clone(S.tables.get(id));
    const order = s.columns.map((x) => x.name);
    const pos = order.indexOf(c.name);
    let at = d.rows.length;
    for (let i = 0; i < d.rows.length; i++) { const p = order.indexOf(d.rows[i].n); if (p > pos) { at = i; break; } }
    const rid = d.rows.some((r) => r.id === c.name) ? uid("r_") : c.name;
    d.rows.splice(at, 0, { id: rid, k: c.key, n: c.name, t: c.typeShort });
    const before = S.tables.get(id); S.tables.set(id, d);
    const edges = schemaEdgeChanges(id); S.tables.set(id, before);
    apply([putTable(id, d), ...edges]); renderPanel(true);
  }));
  wireGo();
  $("p-del").onclick = deleteSelection;
}
export function panelEdge(id?) {
  const e = S.edges.get(id), A = S.tables.get(e.a.t), B = S.tables.get(e.b.t);
  const an = A ? rowName(A, e.a.r) : null, bn = B ? rowName(B, e.b.r) : null;
  panel.innerHTML = `
    <h2>線</h2>
    ${howbox([["曲げる", "線の上の ○ をドラッグ（ダブルクリックで折れ点を足す）"], ["戻す", "下の「線の形を自動に戻す」"], ["消す", "<kbd>Delete</kbd>、または一番下の赤いボタン"]])}
    <p><button class="link" type="button" data-gotable="${esc(e.a.t)}">${esc(A ? A.name : "（消えた表）")}</button><span class="sub">${an ? "." + esc(an) : "（見出し）"}</span><br>　―<br><button class="link" type="button" data-gotable="${esc(e.b.t)}">${esc(B ? B.name : "（消えた表）")}</button><span class="sub">${bn ? "." + esc(bn) : "（見出し）"}</span></p>
    ${ST.HAS_SCH ? `<p class="${edgeInSchema(e) ? "sub" : "warn"}">${edgeInSchema(e) ? "schema.prisma の @relation にある線です" : "schema.prisma にない線です（自分で足した線）"}</p>` : ""}
    <label class="f">線の文言（なんの線か。線の上に出ます）<input type="text" id="p-elabel" value="${esc(e.label || "")}" placeholder="例: 注文する"${dis()}></label>
    <label class="f">${esc(A ? A.name : "")} 側の記号<select id="p-ea"${dis()}>${opts(ENDS, e.ea || "none")}</select></label>
    <label class="f">${esc(B ? B.name : "")} 側の記号<select id="p-eb"${dis()}>${opts(ENDS, e.eb || "none")}</select></label>
    <p class="sub">${A && B ? `${esc(A.name)} 1件に ${esc(B.name)} は${END_TEXT[e.eb || "none"]}／${esc(B.name)} 1件に ${esc(A.name)} は${END_TEXT[e.ea || "none"]}` : ""}</p>
    <div class="bar">
      <button class="btn small" type="button" id="p-swap"${dis()}>記号を入れ替える</button>
      <button class="btn small" type="button" id="p-auto"${dis()}>線の形を自動に戻す</button>
    </div>
    <h3 class="hd" style="--hc:#6b4fa3"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 12.5h3.5V5H10v5.5h4"/><circle cx="5.5" cy="5" r="1.3" fill="currentColor"/><circle cx="10" cy="10.5" r="1.3" fill="currentColor"/></svg>線の形</h3>
    <ul class="howto">
      <li>ふだんは自動で、表をよけて引きます。表を動かすと引き直します</li>
      <li>線を選ぶと、区間ごとに ○ が出ます。○ をドラッグすると、その区間が動きます（その線は手で曲げた線になり、自動では引き直しません）</li>
      <li>表につながる端の区間を動かすと、折れ点が2つ増えて回り道になります</li>
      <li>線の上をダブルクリックすると、そこに折れ点が増えます（出っぱりを作れる）</li>
      <li>区間をとなりの区間にそろえると、折れ点が消えます</li>
    </ul>
    <div class="bar"><button class="btn danger" type="button" id="p-del"${dis()}>この線を消す</button></div>`;
  const upd = (mut?) => { const d = clone(S.edges.get(id)); mut(d); apply([putEdge(id, d)]); renderPanel(true); };
  $("p-elabel").onchange = (ev?) => upd((d) => { const v = (ev.target as HTMLInputElement).value.trim(); if (v) d.label = v; else delete d.label; });
  $("p-ea").onchange = (ev?) => upd((d) => (d.ea = (ev.target as HTMLInputElement).value));
  $("p-eb").onchange = (ev?) => upd((d) => (d.eb = (ev.target as HTMLInputElement).value));
  $("p-swap").onclick = () => upd((d) => { [d.ea, d.eb] = [d.eb, d.ea]; });
  $("p-auto").onclick = () => upd((d) => { delete d.mx; delete d.route; delete d.c; });
  $("p-del").onclick = deleteSelection;
  wireGo();
}
export function panelFrame(id?) {
  const f = S.frames.get(id), grp = isGroup(f), fc = frameContents(id);
  panel.innerHTML = `
    <h2>${grp ? "グループ" : "枠"}</h2>
    ${howbox([["動かす", "名前の帯か、枠の線（上下左右）をドラッグ（中の表も一緒）"], ["大きさ", "角や辺の □ をドラッグ／線のあたりかあいている所をダブルクリックで中身に合わせる"], ["消す", "<kbd>Delete</kbd>（中の表は残る）／中身ごと消すなら一番下の赤いボタン"]])}
    <label class="f">${grp ? "グループの名前（点線の左上に出ます）" : "枠の名前"}<input type="text" id="p-flabel" value="${esc(f.label || "")}"${dis()}></label>
    <label class="f">見た目<select id="p-fkind"${dis()}><option value="frame"${grp ? "" : " selected"}>大枠（実線・背景の色）</option><option value="group"${grp ? " selected" : ""}>グループ（点線）</option></select></label>
    <div class="f" style="margin-top:12px;font-size:12px;color:var(--muted)">${grp ? "中の色（Snow は色なし）" : "背景の色（枠の線は同じ色の濃い色）"}
      <div class="swatches" role="group" aria-label="枠の背景の色">${FRAME_COLORS.map(([k, n, c, , note]) => `<button type="button" data-fcolor="${k}" style="background:${c}" title="${esc(note || c)}" aria-pressed="${frameKey(f.color) === k}"${dis()}>${n}</button>`).join("")}</div>
    </div>
    <div class="bar"><button class="btn small" type="button" id="p-ffit"${dis()}>中身に合わせる（入っている表 ${framesMembers(f).length}）</button></div>
    <p class="sub">選んでいる${grp ? "グループ" : "枠"}は、あいている所・上の帯・まわりの線のあたりをドラッグすると、中の表${grp ? "" : "やグループ"}ごと動きます。四隅と辺の □ で大きさを変えられます。表が枠の線にかかったら、枠は自動で広がって包みます（完全に外へ出した表はそのまま）。「中身に合わせる」は、中に入っている表がちょうど収まる大きさにします（自動では変わりません）。</p>
    <div class="bar"><button class="btn danger" type="button" id="p-del"${dis()}>この${grp ? "グループ" : "枠"}を消す（中の表は残る）</button></div>
    <div class="bar"><button class="btn danger" type="button" id="p-delall"${dis()}${fc.tables.length + fc.frames.length ? "" : " disabled"}>この${grp ? "グループ" : "枠"}を中身ごと消す（表 ${fc.tables.length}・線 ${fc.edges.length}${fc.frames.length ? "・枠/グループ " + fc.frames.length : ""}）</button></div>
    <p class="sub">「中身ごと消す」は2回押すと消えます。消したあとも <kbd>⌘</kbd>＋<kbd>Z</kbd> で戻せます。</p>`;
  $("p-fkind").onchange = (ev?) => { const d = clone(S.frames.get(id)); if ((ev.target as HTMLInputElement).value === "group") d.kind = "group"; else delete d.kind; apply([putFrame(id, d)]); renderPanel(true); };
  $("p-flabel").onchange = (ev?) => { const d = clone(S.frames.get(id)); d.label = (ev.target as HTMLInputElement).value.trim(); apply([putFrame(id, d)]); };
  $("p-ffit").onclick = () => { fitFrame(id); renderPanel(true); };
  panel.querySelectorAll("[data-fcolor]").forEach((b) => (b.onclick = () => { const d = clone(S.frames.get(id)); if (b.dataset.fcolor === "white") delete d.color; else d.color = b.dataset.fcolor; apply([putFrame(id, d)]); renderPanel(true); }));
  $("p-del").onclick = deleteSelection;
  { const b = $("p-delall"); let armed = 0, tm = 0; const label = b.textContent;
    b.onclick = () => {
      if (armed) { clearTimeout(tm); deleteFrameWithContents(id); return; }
      armed = 1; b.textContent = "もう一度押すと、中身ごと消えます"; b.classList.add("armed");
      tm = setTimeout(() => { armed = 0; if (b.isConnected) { b.textContent = label; b.classList.remove("armed"); } }, 4000);
    }; }
}
export function symSvg(type?) {
  const s = [];
  const L = (x1?, y1?, x2?, y2?) => s.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#333" stroke-width="1.7"/>`);
  const C = (cx?) => s.push(`<circle cx="${cx}" cy="11" r="4.6" fill="#fff" stroke="#333" stroke-width="1.7"/>`);
  s.push(`<rect x="44" y="1" width="12" height="20" rx="2" fill="#b8f0f2" stroke="#42878a"/>`);
  L(4, 11, 44, 11);
  if (type === "one") { L(36, 4.5, 36, 17.5); L(30.5, 4.5, 30.5, 17.5); }
  else if (type === "zeroOrOne") { L(36, 4.5, 36, 17.5); C(25.5); }
  else if (type === "zeroOrMany") { L(31, 11, 44, 3.5); L(31, 11, 44, 18.5); C(24.5); }
  else if (type === "oneOrMany") { L(31, 11, 44, 3.5); L(31, 11, 44, 18.5); L(26, 4.5, 26, 17.5); }
  else if (type === "dash") { s.length = 0; s.push(`<line x1="4" y1="11" x2="52" y2="11" stroke="#c76a12" stroke-width="1.9" stroke-dasharray="8 5"/>`); }
  return `<svg viewBox="0 0 56 22" aria-hidden="true">${s.join("")}</svg>`;
}
// 下のヒント: 選んでいる物でできることを出す
export function updateHint() {
  const h = $("hint"); if (!h) return;
  const t = !ST.sel ? "表・線・枠をクリックすると、右の欄で直せます／あいている所のドラッグで画面を動かす／⌘＋スクロールで拡大・縮小"
    : ST.sel.type === "table" ? "ドラッグで移動（近くの表にそろう。⌥ を押すとそろえない）／行の左右の ○ から相手の表へドラッグで線／Delete で表を消す／Esc で選ぶのをやめる"
    : ST.sel.type === "edge" ? "○ をドラッグで形を変える／ダブルクリックで折れ点／Delete で線を消す／Esc で選ぶのをやめる"
    : ST.sel.type === "multi" ? "選んだどれかをドラッグでまとめて動かす／⇧・⌘＋クリックで足す・外す／Delete でまとめて消す／Esc で選ぶのをやめる"
    : isGroup(S.frames.get(ST.sel.id)) ? "帯・点線のあたり・あいている所をドラッグで移動／□ で大きさ／Delete でグループを消す（中の表は残る）"
    : "帯・枠の線のあたり・あいている所をドラッグで移動（中の表ごと）／□ で大きさ／Delete で枠を消す（中の表は残る）";
  if (h.textContent !== t) h.textContent = t;
}
// 使い方（絵つき）: 「？ 使い方」ボタン、右の欄のボタン、初めて開いたときに出す
//   どの画面とも同じ窓（src/kit/help.ts）に、ER図のカードと「どの図でも共通」を出す。HelpKit がないときは、この画面の中の窓
export const helpEl = $("help");
export const HK = window.HelpKit || null;
export function openHelp() { if (HK) return HK.open("kind"); helpEl.classList.add("open"); $("help-close").focus(); }
export function closeHelp() { helpEl.classList.remove("open"); try { localStorage.setItem("er-help-seen", "1"); } catch (_) {} }
export function howbox(rows?) { return `<div class="howbox">${rows.map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join("")}</div>`; }
// 右の欄のタブ（選んだタブは描き直しても残る）
export const tabState = { ov: null, tb: "rows" }; // ov は最初に開いたとき決める（コメントがあればコメント、なければ記号の見方）
export function tabsHtml(group?, items?) {
  return `<div class="tabs" role="tablist">${items.map(([k, label, n, warn]) => `<button type="button" role="tab" data-tabgroup="${group}" data-tab="${k}" aria-selected="${tabState[group] === k}">${label}${n != null ? `<span class="n${warn && n ? " warn" : ""}">${n}</span>` : ""}</button>`).join("")}</div>`;
}
export const pane = (group?, k?, html?) => `<div class="tabpane" role="tabpanel" data-panegroup="${group}" data-pane="${k}"${tabState[group] === k ? "" : " hidden"}>${html}</div>`;
export function panelOverview() {
  const boardNames = new Set([...S.tables.values()].map((t) => t.name));
  const extraTables = [...S.tables].filter(([, t]) => !schT(t.name));
  const extraRows = [];
  for (const [id, t] of S.tables) if (schT(t.name)) for (const r of t.rows) if (!schCol(t.name, r.n)) extraRows.push([id, t.name, r.n]);
  const extraEdges = [...S.edges].filter(([, e]) => S.tables.has(e.a.t) && S.tables.has(e.b.t) && !edgeInSchema(e));
  const missingTables = Object.keys(ST.SCH.tables).filter((n) => !boardNames.has(n));
  const empty = !S.tables.size && !S.frames.size;
  const diffN = extraTables.length + extraRows.length + extraEdges.length + missingTables.length;
  panel.innerHTML = `
    <h2>ER図</h2>
    <div class="stat">
      <div><strong>${S.tables.size}</strong><span>表</span></div>
      <div><strong>${S.edges.size}</strong><span>線</span></div>
      <div><strong>${[...S.frames.values()].filter((f) => !isGroup(f)).length}</strong><span>大枠</span></div>
      <div><strong>${[...S.frames.values()].filter(isGroup).length}</strong><span>グループ</span></div>
    </div>
    ${empty && loaded.tables ? (ST.canWrite ? `<div class="start">
      <h3>はじめ方</h3>
      <p class="sub" style="margin:0">まだ何もありません。「＋ 表」から1つずつ作るか、下から読み込んで作れます。</p>
      <div class="bar"><button class="btn small primary" type="button" id="start-schema">schema.prisma から作る</button><button class="btn small" type="button" id="start-paste">貼り付けて作る</button><button class="btn small" type="button" id="start-json">バックアップ（JSON）から</button>${window.ErSamples ? `<button class="btn small" type="button" id="start-sample">${window.UIKit.icon("wand")}サンプルを入れる</button>` : ""}</div>
      <div id="start-paste-box" hidden><textarea id="start-text" aria-label="schema.prisma の中身" placeholder="model User {&#10;  id  String @id&#10;}"></textarea><div class="bar"><button class="btn small primary" type="button" id="start-paste-go">この中身で作る</button></div></div>
    </div>` : `<p class="sub" style="margin-top:12px">まだ何もありません。</p>`) : ""}
    ${(tabState.ov = tabState.ov || (openCount() ? "cm" : "use"), "")}${tabsHtml("ov", [["cm", "コメント", openCount() || null], ["diff", ST.HAS_SCH ? "schema との違い" : "schema", ST.HAS_SCH ? diffN : null, true], ["use", "記号の見方"], ["ex", "書き出す"]])}
    ${pane("ov", "use", `
    <h3 class="hd" style="--hc:#2f6f72"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2" width="5.5" height="5.5" rx="1.2"/><rect x="9" y="2" width="5.5" height="5.5" rx="1.2"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.2"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.2"/></svg>表の色（種類）</h3>
    <div class="legend two">${Object.values(KIND).map((k) => `<div class="row"><div class="swatch" style="background:${k.head}">${k.color}</div><div>${k.label}</div></div>`).join("")}</div>
    <h3 class="hd" style="--hc:#8a6a12"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5" cy="8" r="3"/><path d="M8 8h6.5M12 8v2.5M14.5 8v2"/></svg>キー</h3>
    <div class="legend">
      <div class="row"><b style="color:${KEYCOL.PK}">PK</b><div>主キー。その表の1行を1つに決める列</div></div>
      <div class="row"><b style="color:${KEYCOL.FK}">FK</b><div>外部キー。ほかの表の行を指す列</div></div>
      <div class="row"><b style="color:${KEYCOL.UK}">UK</b><div>一意。同じ値が2回入らない列</div></div>
    </div>
    <h3 class="hd" style="--hc:#6b4fa3"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8h8M9.5 8l5-4.5M9.5 8l5 4.5M9.5 8h5"/><path d="M5 5v6"/></svg>線の端の記号</h3>
    <div class="legend">
      <div class="row">${symSvg("one")}<div>必ず1件</div></div>
      <div class="row">${symSvg("zeroOrOne")}<div>0か1件</div></div>
      <div class="row">${symSvg("zeroOrMany")}<div>0件以上</div></div>
      <div class="row">${symSvg("oneOrMany")}<div>1件以上</div></div>
      ${ST.HAS_SCH ? `<div class="row">${symSvg("dash")}<div>schema にない線（オレンジの点線）</div></div>` : ""}
    </div>
    <p class="sub" style="margin-top:16px"><button class="btn small" type="button" id="open-help">${window.UIKit.icon("help")}使い方を絵で見る</button></p>
`)}
    ${pane("ov", "ex", `
    <h3 class="hd" style="--hc:#4b5563;margin-top:14px">${window.UIKit.icon("download")}図の中身を書き出す</h3>
    <p class="sub">表・線・枠・付箋・題名と schema を JSON のバックアップにします。新しい図の「バックアップ（JSON）から」で読み込めます。</p>
    <div class="bar">${canDownload ? `<button class="btn small" type="button" id="exp-save">${window.UIKit.icon("download")}JSON を保存</button>` : ""}<button class="btn small" type="button" id="exp-copy">${window.UIKit.icon("copy")}JSON をコピー</button></div>
`)}
    ${pane("ov", "diff", ST.HAS_SCH ? `
    <p class="sub" style="margin-top:14px">読み込んだ schema.prisma と図を比べています。schema にないものには印が付きます。</p>
    <ul class="list">
      <li><span>schema にない表（点線で囲み）</span><b>${extraTables.length}</b></li>
      <li><span>schema にない列（＊付き）</span><b>${extraRows.length}</b></li>
      <li><span>schema にない線（オレンジの点線）</span><b>${extraEdges.length}</b></li>
      <li><span>schema にあるのに図にない表</span><b>${missingTables.length}</b></li>
    </ul>
    ${extraTables.length ? `<p class="sub">schema にない表: ${extraTables.map(([id, t]) => `<button class="link" type="button" data-gotable="${esc(id)}">${esc(t.name)}</button>`).join("、")}</p>` : ""}
    ${extraRows.length ? `<p class="sub">schema にない列: ${extraRows.map(([id, tn, rn]) => `<button class="link" type="button" data-gotable="${esc(id)}">${esc(tn)}.${esc(rn)}</button>`).join("、")}</p>` : ""}
    ${missingTables.length ? `<details${missingTables.length < 8 ? " open" : ""}><summary>図にない schema の表（${missingTables.length}）</summary><ul class="list" style="margin-top:6px">${missingTables.map((n) => `<li><code>${esc(n)}</code><button class="btn small" type="button" data-addtable="${esc(n)}"${dis()}>図に足す</button></li>`).join("")}</ul></details>` : ""}
    <h3 class="hd" style="--hc:#4b5563"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.5 1.8V5h3M6 8h4.5M6 10.5h4.5"/></svg>比べている schema</h3>
    <p class="sub"><code>${esc(ST.SCH_INFO && ST.SCH_INFO.file || "schema.prisma")}</code>${ST.SCH_INFO && ST.SCH_INFO.at ? `（${esc(new Date(ST.SCH_INFO.at).toLocaleString("ja-JP"))} に読み込み）` : ""}。表 ${Object.keys(ST.SCH.tables).length}・@relation ${ST.SCH.edges.length}。名前は DB 上の名前（@@map・@map）。</p>
    <div class="bar"><button class="btn small" type="button" id="sch-load"${dis()}>schema を読み込み直す</button><button class="btn small danger" type="button" id="sch-drop"${dis()}>比べるのをやめる</button></div>` : `
    <p class="sub" style="margin-top:14px">schema.prisma を読み込むと、図と比べて、schema にない表・列・線に印を付けたり、図にない表を足したりできます。読み込んでも図の中身は変わりません。</p>
    <div class="bar"><button class="btn small primary" type="button" id="sch-load"${dis()}>schema.prisma を読み込む</button></div>`)}
    ${pane("ov", "cm", commentListHtml())}`;
  panel.querySelectorAll("[data-addtable]").forEach((b) => (b.onclick = () => addSchemaTable(b.dataset.addtable)));
  const sl = $("sch-load"); if (sl) sl.onclick = () => $("sch-file").click();
  wireCommentList();
  const sd = $("sch-drop"); if (sd) { let armed = 0; sd.onclick = () => { if (!armed) { armed = 1; sd.textContent = "もう一度押すと、比べるのをやめます（図の中身は変わりません）"; sd.classList.add("armed"); return; } apply([{ coll: "meta", id: "schema", data: SCH_EMBED ? { off: true } : null }]); }; }
  const st = $("start-schema"); if (st) st.onclick = () => $("sch-file").click();
  const sp = $("start-paste"); if (sp) sp.onclick = () => { $("start-paste-box").hidden = false; $("start-text").focus(); };
  const spg = $("start-paste-go"); if (spg) spg.onclick = () => buildFromSchema($("start-text").value, "schema.prisma（貼り付け）");
  const sj = $("start-json"); if (sj) sj.onclick = () => $("json-file").click();
  // サンプル（会員・商品・注文）を入れる。図が空のときだけ
  const ss = $("start-sample"); if (ss) ss.onclick = () => {
    if (!ST.canWrite || S.tables.size || S.frames.size) return;
    const c = window.ErSamples.build("er"), ch = [];
    for (const [id, d] of Object.entries(c.tables)) ch.push(putTable(id, d));
    for (const [id, d] of Object.entries(c.edges)) ch.push(putEdge(id, d));
    apply(ch); setTimeout(fitAll, 60); setStatus("idle", "サンプルを入れました（表 " + Object.keys(c.tables).length + "）");
  };
  const es = $("exp-save"); if (es) es.onclick = async () => { try { const dl = await window.claude.use("downloads"); await dl.save({ filename: "er-board.json", data: boardJson() }); } catch (e) { setStatus("err", "保存できませんでした。「JSON をコピー」を使ってください"); } };
  const ec = $("exp-copy"); if (ec) ec.onclick = async () => { try { await navigator.clipboard.writeText(boardJson()); setStatus("idle", "JSON をコピーしました"); } catch (e) { setStatus("err", "コピーできませんでした"); } };
  wireGo();
}
export function wireGo() {
  panel.querySelectorAll("[data-gotable]").forEach((b) => (b.onclick = () => { if (S.tables.has(b.dataset.gotable)) select({ type: "table", id: b.dataset.gotable }, true); }));
  panel.querySelectorAll("[data-goedge]").forEach((b) => (b.onclick = () => select({ type: "edge", id: b.dataset.goedge })));
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  panel.addEventListener("focusout", () => setTimeout(() => { if (ST.panelDirty && !panel.contains(document.activeElement)) renderPanel(); }, 0));
  if (HK) { const cs = helpEl.querySelector(".cards"), ld = helpEl.querySelector(".lead"); HK.addCards("er", (cs ? cs.innerHTML : null) as any, ld ? ld.innerHTML : null); if (!window.__view) HK.setup({ kind: "er", auto: true, seenKeys: ["er-help-seen"] }); } // アーティファクトでは、ページの上の帯（tools/artifact_flows.js）が setup する
  $("help-btn").onclick = () => openHelp();
  $("help-close").onclick = closeHelp;
  helpEl.addEventListener("click", (ev) => { if (ev.target === helpEl) closeHelp(); });
  document.addEventListener("keydown", (ev) => { if (window.__view && window.__view !== APP_VIEW) return; if (ev.key === "Escape" && helpEl.classList.contains("open")) { ev.stopImmediatePropagation(); closeHelp(); } }, true);
  try { if (!HK && !localStorage.getItem("er-help-seen")) setTimeout(openHelp, 600); } catch (_) {}
  panel.addEventListener("click", (ev) => { if ((ev.target as HTMLElement).closest && (ev.target as HTMLElement).closest<HTMLElement>("#open-help")) openHelp(); });
  panel.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest && (ev.target as HTMLElement).closest<HTMLElement>("[data-tabgroup]"); if (!b) return;
    const g = b.dataset.tabgroup; tabState[g] = b.dataset.tab;
    panel.querySelectorAll(`[data-tabgroup="${g}"]`).forEach((x) => x.setAttribute("aria-selected", (x === b) as any));
    panel.querySelectorAll(`[data-panegroup="${g}"]`).forEach((p) => (p.hidden = p.dataset.pane !== b.dataset.tab));
  });
}

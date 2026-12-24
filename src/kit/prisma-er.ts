// schema.prisma を読んで、ER図の材料（表・列・線・enum）にする部品。
// 使い方: PrismaER.parse(テキスト) → schema の写し（画面の「schema との違い」で使う形）
//         PrismaER.buildBoard(schema の写し) → 図の中身 { tables, edges, frames }（表を自動で並べる）
(() => {
  // 行の中の // コメントを、文字列の中を避けて切り出す
  function splitComment(s) {
    let q = false;
    for (let i = 0; i < s.length - 1; i++) {
      const ch = s[i];
      if (ch === "\\") { i++; continue; }
      if (ch === '"') q = !q;
      else if (!q && ch === "/" && s[i + 1] === "/") return [s.slice(0, i).trim(), s.slice(i + 2).replace(/^\/+/, "").trim()];
    }
    return [s.trim(), ""];
  }
  // @map("x") / @map(name: "x") / @@map("x") の名前
  const mapName = (s, at) => { const m = s.match(new RegExp(at + '\\(\\s*(?:name\\s*:\\s*)?"([^"]+)"')); return m ? m[1] : null; };
  // [a, b(sort: Desc)] → ["a", "b"]
  const fieldList = (inner) => inner.split(",").map((x) => x.replace(/\(.*\)/, "").trim()).filter(Boolean);

  function parse(text) {
    const src = String(text).replace(/\r\n?/g, "\n").split("\n");
    const models = [], enums = {};
    let doc = [];
    for (let i = 0; i < src.length; i++) {
      const s = src[i].trim();
      if (s.startsWith("///")) { doc.push(s.slice(3).trim()); continue; }
      const m = s.match(/^(model|enum|view)\s+(\w+)\s*\{/);
      if (m) {
        const [, kind, name] = m, body = [];
        i++;
        while (i < src.length && src[i].trim() !== "}") { body.push(src[i]); i++; }
        if (kind === "enum") {
          const values = [];
          for (const b of body) {
            const bs = b.trim();
            if (!bs || bs.startsWith("//") || bs.startsWith("@@")) continue;
            const [code, note] = splitComment(bs);
            const vm = code.match(/^(\w+)/);
            if (vm) values.push({ name: vm[1], note });
          }
          enums[name] = { values };
        } else models.push({ name, isView: kind === "view", doc: doc.join(" "), body });
        doc = [];
        continue;
      }
      if (s === "") doc = [];
    }
    const modelNames = new Set(models.map((m) => m.name));

    const tables = models.map((m) => {
      const cols = [], rels = [], uniques = [], ids = [];
      let tableName = m.name, fdoc = [];
      for (const raw of m.body) {
        const line = raw.trim();
        if (!line) { fdoc = []; continue; }
        if (line.startsWith("///")) { fdoc.push(line.slice(3).trim()); continue; }
        if (line.startsWith("//")) continue;
        const [s, inline] = splitComment(line);
        if (s.startsWith("@@")) {
          const mp = mapName(s, "@@map"); if (mp) tableName = mp;
          const um = s.match(/^@@unique\(\s*(?:fields\s*:\s*)?\[([^\]]+)\]/); if (um) uniques.push(fieldList(um[1]));
          const im = s.match(/^@@id\(\s*(?:fields\s*:\s*)?\[([^\]]+)\]/); if (im) ids.push(...fieldList(im[1]));
          fdoc = [];
          continue;
        }
        const fm = s.match(/^(\w+)\s+(\w+(?:\.\w+)?(?:\("[^"]*"\))?)(\[\])?(\?)?\s*(.*)$/);
        if (!fm) { fdoc = []; continue; }
        const [, fname, typ, isList, opt, attrs] = fm;
        if (modelNames.has(typ)) {
          const rm = attrs.match(/@relation\(([^)]*)\)/);
          if (rm && /fields\s*:/.test(rm[1])) {
            const body = rm[1];
            rels.push({
              field: fname, parent: typ, optional: !!opt,
              fields: fieldList(body.match(/fields\s*:\s*\[([^\]]+)\]/)[1]),
              references: fieldList((body.match(/references\s*:\s*\[([^\]]+)\]/) || [, ""])[1]),
            });
          }
          fdoc = [];
          continue;
        }
        const words = attrs.split(/\s+/);
        const dbt = attrs.match(/@db\.(\w+(?:\([^)]*\))?)/);
        const dflt = attrs.match(/@default\((.*?)\)(?=\s+@|\s*$)/);
        cols.push({
          field: fname, name: mapName(attrs, "@map") || fname, type: typ, list: !!isList, nullable: !!opt,
          db: dbt ? dbt[1] : null, default: dflt ? dflt[1] : null,
          pk: words.includes("@id"), soloPk: words.includes("@id"), unique: words.includes("@unique"),
          doc: fdoc.join(" "), inline,
        });
        fdoc = [];
      }
      for (const c of cols) if (ids.includes(c.field)) c.pk = true;
      return { model: m.name, name: tableName, isView: m.isView, doc: m.doc, cols, rels, uniques, ids };
    });

    const byModel = new Map(tables.map((t) => [t.model, t]));
    for (const t of tables) {
      const fm = new Map(t.cols.map((c) => [c.field, c]));
      for (const r of t.rels) for (const f of r.fields) { const c = fm.get(f); if (c) c.fk = true; }
    }
    const edges = [];
    for (const t of tables) {
      const fm = new Map(t.cols.map((c) => [c.field, c]));
      for (const r of t.rels) {
        const p = byModel.get(r.parent); if (!p) continue;
        const fcols = r.fields.map((f) => fm.get(f)).filter(Boolean); if (!fcols.length) continue;
        const pm = new Map(p.cols.map((c) => [c.field, c]));
        const required = fcols.every((c) => !c.nullable);
        const key = [...r.fields].sort().join(",");
        const unique = fcols.length === 1 ? fcols[0].unique || fcols[0].soloPk : t.uniques.some((u) => [...u].sort().join(",") === key) || (t.ids.length && [...t.ids].sort().join(",") === key);
        edges.push({
          id: `${t.name}.${r.field}`, parent: p.name, child: t.name,
          parentCols: r.references.map((x) => (pm.get(x) || { name: x }).name), childCols: fcols.map((c) => c.name),
          parentEnd: required ? "one" : "zeroOrOne", childEnd: unique ? "zeroOrOne" : "zeroOrMany",
        });
      }
    }

    const out = { tables: {}, edges: edges.map(({ id, ...e }) => e), edgeIds: edges.map((e) => e.id), enums };
    for (const t of tables) {
      const fm = new Map(t.cols.map((c) => [c.field, c]));
      const fk = new Set(t.cols.filter((c) => c.fk).map((c) => c.name));
      const uq = t.uniques.map((u) => ({ columns: u.map((f) => (fm.get(f) || { name: f }).name) }));
      const idCols = t.ids.map((f) => (fm.get(f) || { name: f }).name);
      const twoFk = [...uq.map((u) => u.columns), idCols].some((cols) => cols.length === 2 && cols.every((c) => fk.has(c)));
      // 表の種類（色）: view → 黒、コメントに「マスタ」→ 黄、「中間テーブル」か外部キー2本の組で一意（@@unique・@@id）→ 灰、ほか → 青
      const kind = t.isView ? "view" : /マスタ/.test(t.doc) ? "master" : /中間テーブル/.test(t.doc) || twoFk ? "junction" : "transaction";
      out.tables[t.name] = {
        model: t.model, doc: t.doc, kind,
        columns: t.cols.map((c) => ({
          name: c.name,
          key: [["PK", c.pk], ["FK", c.fk], ["UK", c.unique]].filter(([, on]) => on).map(([k]) => k).join(","),
          typeShort: (enums[c.type] ? "enum" : c.type) + (c.list ? "[]" : "") + (c.nullable ? "?" : ""),
          type: c.type, list: c.list, nullable: c.nullable, db: c.db, default: c.default, doc: c.doc, inline: c.inline,
        })),
        uniques: uq,
      };
    }
    return out;
  }

  // ---- 図の中身を作る（表を自動で並べる） ----
  const em = (s, px, f) => [...String(s)].reduce((w, ch) => w + px * (/[A-Z]/.test(ch) ? 0.68 : /[ -~]/.test(ch) ? f : 1.0), 0);
  const estW = (name, label, rows, sch) => Math.ceil(Math.max(240, em(name, 15, 0.64) + 32, em(label || "", 11.5, 0.64) + 32,
    58 + Math.max(0, ...rows.map((r) => em(r.n, 13, 0.6))) + 16 + Math.max(96, ...rows.map((r) => { const c = sch.columns.find((x) => x.name === r.n); return Math.min(180, em((c && (c.doc || c.inline)) || "", 11.5, 0.6)); })) + 18 + Math.max(0, ...rows.map((r) => em(r.t, 11, 0.6))) + 12) / 2) * 2;
  // 高さ: 1つの行に線が何本もつくと、画面ではその行が高くなる（本数×16＋8）。多めに見積もる
  const estH = (label, rows, hits) => (label ? 50 : 38) + rows.reduce((a, r) => { const n = hits.get(r.n) || 0; return a + (n <= 1 ? 24 : n * 16 + 8); }, 0) + 10;
  // 表の論理名: コメントの最初の文が16文字以内なら使う
  const labelOf = (doc) => { const s = String(doc || "").split(/[。\n]/)[0].trim(); return s && [...s].length <= 16 ? s : undefined; };

  // schema の1つの表 → 図の表（キーの列を先に、あとは schema の順）
  function tableData(sch, n) {
    const t = sch.tables[n]; if (!t) return null;
    const keyCols = t.columns.filter((c) => c.key), rest = t.columns.filter((c) => !c.key);
    const rows = [...keyCols, ...rest].map((c) => ({ id: c.name, k: c.key, n: c.name, t: c.typeShort }));
    const label = labelOf(t.doc);
    return { name: n, ...(label ? { label } : {}), kind: t.kind, rows };
  }

  function buildBoard(sch, opts = {}) {
    const names = Object.keys(sch.tables);
    const tables: Record<string, any> = {}, size = {}, hits = new Map(names.map((n) => [n, new Map()]));
    const hit = (t, c) => { const m = hits.get(t); if (m) m.set(c, (m.get(c) || 0) + 1); };
    for (const e of sch.edges) { hit(e.parent, e.parentCols[0]); hit(e.child, e.childCols[0]); }
    for (const n of names) {
      const d = tableData(sch, n);
      tables[n] = { ...d, x: 0, y: 0 };
      size[n] = { w: estW(n, d.label, d.rows, sch.tables[n]), h: estH(d.label, d.rows, hits.get(n)) };
    }
    // 親 → 子 の向きで段（列）を決める。つながりごとに分けて、上から下へ並べる
    const kids = new Map(names.map((n) => [n, new Set<string>()])), pars = new Map(names.map((n) => [n, new Set<string>()]));
    for (const e of sch.edges) if (e.parent !== e.child && kids.has(e.parent) && kids.has(e.child)) { kids.get(e.parent).add(e.child); pars.get(e.child).add(e.parent); }
    const seen = new Set(), comps = [];
    for (const n of names) {
      if (seen.has(n)) continue;
      const comp = [], st = [n]; seen.add(n);
      while (st.length) { const x = st.pop(); comp.push(x); for (const y of [...kids.get(x), ...pars.get(x)]) if (!seen.has(y)) { seen.add(y); st.push(y); } }
      comps.push(comp);
    }
    comps.sort((a, b) => b.length - a.length);
    const GAP_X = 160, GAP_Y = 70, GAP_COMP = 260;
    let top = 0;
    const singles = comps.filter((c) => c.length === 1).map((c) => c[0]);
    for (const comp of comps.filter((c) => c.length > 1)) {
      const layer = new Map<string, number>(comp.map((n) => [n, 0]));
      for (let k = 0; k < comp.length; k++) { let ch = false; for (const n of comp) for (const c of kids.get(n)) if (layer.get(c) < layer.get(n) + 1 && layer.get(n) + 1 < comp.length) { layer.set(c, layer.get(n) + 1); ch = true; } if (!ch) break; }
      const cols = [];
      for (const n of comp) { const l = layer.get(n); (cols[l] = cols[l] || []).push(n); }
      let x = 0, maxH = 0;
      cols.forEach((col) => {
        if (!col) return;
        col.sort((a, b) => a.localeCompare(b));
        let y = top, w = 0;
        for (const n of col) { tables[n].x = x; tables[n].y = y; y += size[n].h + GAP_Y; w = Math.max(w, size[n].w); }
        maxH = Math.max(maxH, y - top); x += w + GAP_X;
      });
      top += maxH + GAP_COMP;
    }
    // どことも線がない表は、下にまとめて横に並べる
    if (singles.length) {
      singles.sort((a, b) => a.localeCompare(b));
      let x = 0, y = top, rowH = 0;
      const lineW = Math.max(2400, ...Object.values(tables).map((t) => t.x + 400));
      for (const n of singles) {
        if (x > 0 && x + size[n].w > lineW) { x = 0; y += rowH + GAP_Y; rowH = 0; }
        tables[n].x = x; tables[n].y = y; x += size[n].w + GAP_X; rowH = Math.max(rowH, size[n].h);
      }
    }
    const edges = {};
    sch.edges.forEach((e, i) => {
      if (!tables[e.parent] || !tables[e.child]) return;
      const id = (sch.edgeIds && sch.edgeIds[i]) || `${e.child}.${e.childCols[0]}`;
      edges[id] = { a: { t: e.parent, r: e.parentCols[0] }, b: { t: e.child, r: e.childCols[0] }, ea: e.parentEnd, eb: e.childEnd };
    });
    return { tables, edges, frames: {} };
  }

  (typeof window !== "undefined" ? window : globalThis as any).PrismaER = { parse, buildBoard, tableData };
})();

// 図の画面のうち、いくつかのファイルを1枚にまとめて作るもの（前は tools/make_flow.py・make_kanban.py）
//   /flow.html   … フローチャート・付箋ボード・画面遷移図・自由ボードの画面
//                  元：src/screens/flow/flow.src.html（HTML と CSS）、flow.main.js・flow.part2.js・flow.part3.js（動き）
//                  コメントとカーソル：src/screens/collab_block.js（ER図の画面と同じもの）を、図形・矢印・レーン向けの言葉に直して入れる
//                  コメントの見た目の CSS は public/editor.html（ER図の画面）から取る
//   /kanban.html … カンバンの画面。元：src/screens/kanban/kanban.src.html（HTML と CSS）、kanban.js（動き）
//   どちらも動きは1つの <script> の中に入れる（設計ボードツールでは、この中身を Shadow DOM の中に入れて使うため）
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (root: string, ...p: string[]) => readFileSync(join(root, ...p), "utf8");
const count = (s: string, part: string) => s.split(part).length - 1;
const all = (s: string, a: string, b: string) => s.split(a).join(b); // 全部を置きかえる（b の中の $ などをそのまま使う）

// old がちょうど n 件あることを確かめてから置きかえる（元のファイルが変わって、置きかえる場所がずれたら止める）
function rep(s: string, old: string, neu: string, n = 1): string {
  const c = count(s, old);
  if (c !== n) throw new Error(`${JSON.stringify(old.slice(0, 60))}: ${c} 件（${n} 件のはず）`);
  return all(s, old, neu);
}

export function buildFlow(root: string): string {
  const src = read(root, "src", "screens", "flow", "flow.src.html");
  const main = read(root, "src", "screens", "flow", "flow.main.js");
  const p2 = read(root, "src", "screens", "flow", "flow.part2.js");
  const p3 = read(root, "src", "screens", "flow", "flow.part3.js");
  const block = read(root, "src", "screens", "collab_block.js");
  const editor = read(root, "public", "editor.html");

  // ---- コメントの部分を、フローチャートの言葉に ----
  let b = block;
  b = rep(b, 'function edgeName(eid) { const e = S.edges.get(eid); if (!e) return ""; const A = S.tables.get(e.a.t), B = S.tables.get(e.b.t); return `${A ? A.name : "?"} ― ${B ? B.name : "?"}`; }',
    'function edgeName(eid) { const e = S.links.get(eid); if (!e) return ""; return `${nodeLabel(e.a.t)} → ${nodeLabel(e.b.t)}`; }');
  b = rep(b, "(S.tables.get(a.id) || {}).name", "nodeLabel(a.id)");
  b = rep(b, 'const word = a.kind === "table" ? "表" : a.kind === "frame" ? (isGroup(S.frames.get(a.id)) ? "グループ" : "枠") : "線";',
    'const word = a.kind === "table" ? "図形" : a.kind === "frame" ? (isGroup(S.frames.get(a.id)) ? "グループ" : "レーン") : "矢印";');
  b = rep(b, "label: t.name };", "label: nodeLabel(t.id) };");
  b = rep(b, '"コメント：付けたい表・線・枠、または図の上をクリック／Esc でやめる"', '"コメント：付けたい図形・矢印・レーン、または図の上をクリック／Esc でやめる"');
  // 設計ボードツールでは Shadow DOM の中に入るので、document ではなく ROOT から探す。保存先・人・ルームは FLOW_USE から
  for (const [a, z] of [["document.getElementById(", "ROOT.getElementById("], ["document.activeElement", "ROOT.activeElement"], ["document.elementsFromPoint(", "ROOT.elementsFromPoint("], ["window.claude.use(", "FLOW_USE("]]) {
    if (!b.includes(a)) throw new Error(`collab_block.js に ${a} がない`);
    b = all(b, a, z);
  }
  const nTable = count(b, '"table"');
  if (nTable !== 4) throw new Error(`collab_block.js の "table" が ${nTable} 件（4 件のはず）`);
  b = all(b, '"table"', '"node"'); // 吹き出しを付けた先の種類（図形）

  // ---- コメントの見た目（ER図の画面の CSS から） ----
  const lines = editor.split("\n");
  const grab = (first: string, last: string) => {
    const i = lines.findIndex((l) => l.startsWith(first));
    const j = lines.findIndex((l, k) => k >= i && l.startsWith(last));
    if (i < 0 || j < 0) throw new Error(`editor.html に ${first} 〜 ${last} がない`);
    return lines.slice(i, j + 1).join("\n");
  };
  let css = grab(".tabs {", '.tabs button[aria-selected="true"] .n') + "\n" + grab('#cm-mode[aria-pressed="true"]', ".edge.cm-drop .vis");
  css = css.split("\n").filter((l) => !/^\.(tbl|frm|edge)\.cm-drop/.test(l)).join("\n");
  css = all(css, "#stage.commenting svg { cursor: crosshair !important; }", "#stage.commenting > svg, #stage.commenting > svg * { cursor: crosshair !important; }");

  const js = rep(main, "/*@@PART2@@*/", rep(p2, "/*@@PART3@@*/", rep(p3, "/*@@COLLAB@@*/", b)));
  return rep(rep(src, "/*@@COLLAB_CSS@@*/", css), "/*@@MAIN@@*/", js);
}

export function buildKanban(root: string): string {
  const src = read(root, "src", "screens", "kanban", "kanban.src.html");
  const js = read(root, "src", "screens", "kanban", "kanban.js");
  if (count(src, "/*@@KANBAN@@*/") !== 1 || js.toLowerCase().includes("</script")) throw new Error("kanban.src.html の /*@@KANBAN@@*/ が1つではないか、kanban.js に </script がある");
  return all(src, "/*@@KANBAN@@*/", js);
}

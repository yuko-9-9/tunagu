// フローチャート系の画面（自由ボード・フローチャート・付箋ボード・画面遷移図）の見た目を組み立てる（前は tools/make_flow.py）
//   flowCss … src/screens/flow/flow.css に、コメントの見た目を src/screens/er/er.css（ER図の画面）から取って入れたもの（vite/plugin.ts の flowModules が virtual:flow-css として出す）
//   画面の枠は Svelte（src/screens/flow/FlowShell.svelte ほか）、動きは TypeScript（src/screens/flow/engine）。入口は src/screens/flow/main.ts（アプリはルートの flow.html、設計ボードツールは dist/artifact/flow.js）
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

export function flowCss(root: string): string {
  const src = read(root, "src", "screens", "flow", "flow.css"), editor = read(root, "src", "screens", "er", "er.css");
  // ---- コメントの見た目（ER図の画面の CSS から） ----
  const lines = editor.split("\n");
  const grab = (first: string, last: string) => {
    const i = lines.findIndex((l) => l.startsWith(first));
    const j = lines.findIndex((l, k) => k >= i && l.startsWith(last));
    if (i < 0 || j < 0) throw new Error(`er.css に ${first} 〜 ${last} がない`);
    return lines.slice(i, j + 1).join("\n");
  };
  let css = grab(".tabs {", '.tabs button[aria-selected="true"] .n') + "\n" + grab('#cm-mode[aria-pressed="true"]', ".edge.cm-drop .vis");
  css = css.split("\n").filter((l) => !/^\.(tbl|frm|edge)\.cm-drop/.test(l)).join("\n");
  css = all(css, "#stage.commenting svg { cursor: crosshair !important; }", "#stage.commenting > svg, #stage.commenting > svg * { cursor: crosshair !important; }");
  return rep(src, "/*@@COLLAB_CSS@@*/", css);
}

// 元にするファイル（npm run dev の間に直したら作り直す）
export const flowSources = (root: string) => [join(root, "src", "screens", "flow", "flow.css"), join(root, "src", "screens", "er", "er.css")];

// カンバンの画面の入口。アプリ（kanban.html）と設計ボードツール（Shadow DOM の中。tools/make_artifact.py が入れる）の両方で使う
//   見た目（kanban.css）はここで入れる：アプリは document の head、設計ボードツールは Shadow DOM の中（:root → :host、body → .app に直して）
import { flushSync, mount } from "svelte";
import css from "./kanban.css?inline";
import App from "./KanbanApp.svelte";
import * as K from "./store.svelte";

const ROOT = K.ROOT;
function shadowCss(c: string) {
  c = c.replace(":root {", ":host {");
  if (!c.includes("html, body { height: 100%; margin: 0; }\n")) throw new Error("kanban.css の html, body の行が見つかりません");
  c = c.replace("html, body { height: 100%; margin: 0; }\n", "");
  const out = c.replace(/^body \{/m, ".app { height: 100%;");
  if (out === c) throw new Error("kanban.css の body の行が見つかりません");
  return out;
}
const st = document.createElement("style");
if (ROOT === document) { st.textContent = css; document.head.appendChild(st); }
else { st.textContent = shadowCss(css); (ROOT as ShadowRoot).prepend(st); }
if (window.HelpKit && ROOT === document) window.HelpKit.setup({ kind: "kanban", auto: true }); // 使い方（絵つき。src/kit/help.ts。アプリだけ）
if (K.LINKS) K.LINKS.styleInto(ROOT);
K.UI.styleInto(ROOT);

const target = ROOT === document ? document.body : (ROOT as ShadowRoot).querySelector<HTMLElement>(".app")!;
mount(App, { target });
flushSync(); // 上の帯（nav.ts）が題名の欄を探す前に、画面を出しておく

window.__kanbanApp = K.appApi; // 設計ボードツール：別のカンバンに切りかえるとき（tools/artifact_flows.js）
if (!window.__kanbanUse) window.__focusHere = (id) => K.appApi.focus(id);
K.renderFilters();
K.start();

// カンバンの画面の入口。アプリ（kanban.html）と設計ボードツール（Shadow DOM の中。tools/make_artifact.py が入れる）の両方で使う
//   見た目（kanban.css）はここで入れる（../style.ts）
import { flushSync, mount } from "svelte";
import css from "./kanban.css?inline";
import App from "./KanbanApp.svelte";
import * as K from "./store.svelte";
import { injectCss } from "../style";

const ROOT = K.ROOT;
injectCss(ROOT, css, "kanban.css");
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

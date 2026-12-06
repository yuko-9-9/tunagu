// フローチャート系の画面の枠（Svelte）を出す。動き（engine/index.ts）は、これを読み込んだあとに動く（main.ts の import の順）
import { flushSync, mount } from "svelte";
import css from "virtual:flow-css";
import { injectCss } from "../style";
import FlowShell from "./FlowShell.svelte";

const ROOT: Document | ShadowRoot = window.__flowRoot || document;
injectCss(ROOT, css, "flow.css");
const target = ROOT === document ? document.body : (ROOT as ShadowRoot).querySelector<HTMLElement>(".app")!;
mount(FlowShell, { target });
flushSync(); // 動き（engine）が id で要素を探す前に、枠を出しておく

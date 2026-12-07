// ER図の画面の枠（Svelte）を出す。動き（engine/index.ts）は、これを読み込んだあとに動く（main.ts の import の順）
import { flushSync, mount } from "svelte";
import css from "./er.css?inline";
import { injectCss } from "../style";
import ErShell from "./ErShell.svelte";

injectCss(document, css, "er.css");
mount(ErShell, { target: document.body });
flushSync(); // 動き（engine）が id で要素を探す前に、枠を出しておく

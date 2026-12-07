// ER図の画面の枠（Svelte）を出す。動き（engine/index.ts）は、これを読み込んだあとに動く（main.ts・artifact.ts の import の順）
import { flushSync, mount } from "svelte";
import ErShell from "./ErShell.svelte";

mount(ErShell, { target: document.body });
flushSync(); // 動き（engine）が id で要素を探す前に、枠を出しておく

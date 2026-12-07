// ER図の画面の入口（アプリの editor.html）
//   1. 見た目を入れる（shell.ts）  2. 枠（Svelte。mount.ts）を出す  3. 動き（TypeScript。engine/index.ts）を、前と同じ順で動かす
import "./shell";
import "./mount";
import "./engine/index";

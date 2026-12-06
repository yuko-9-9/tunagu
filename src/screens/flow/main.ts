// フローチャート系の画面（自由ボード・フローチャート・付箋ボード・画面遷移図）の入口。アプリ（flow.html）と設計ボードツール（Shadow DOM の中。tools/make_artifact.py が入れる）の両方で使う
//   1. 枠（Svelte。shell.ts）を出す  2. 動き（TypeScript。engine/index.ts）を、前の作りと同じ順で動かす
import "./shell";
import "./engine/index";

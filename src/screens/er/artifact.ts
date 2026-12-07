// 設計ボードツール（claude.ai のアーティファクト）の ER図の入口。npm run build が dist/artifact/er.js にまとめ、vite/artifact.ts がページに入れる
//   見た目（er.css）は vite/artifact.ts がページの head に入れる。題名・説明・比べる元（ATS 版）は、ページの window.__erPage から
import "./mount";
import "./engine/index";

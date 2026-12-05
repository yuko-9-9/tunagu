// 共通の部品（src/kit/*.ts）を、画面がそのまま <script src> で読める JavaScript にする
//   型の部分だけを空白に置きかえる（ts-blank-space）。行と列がもとの .ts と同じになるので、ブラウザのエラーの場所がそのまま .ts の場所になる
//   部品はどれも (function () { … window.UIKit = … })() の形の「ふつうの script」（import・export を使わない）。
//   ER図・フローチャート・カンバンの画面（まだ素の JavaScript）と設計ボードツールが、window に入ったものを使うため
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import tsBlankSpace from "ts-blank-space";

// URL → もとの .ts。/lib/<名前>.js と、/claude-shim.js（アプリだけ。図の画面と保存先をつなぐ）
export function kitFiles(root: string): Map<string, string> {
  const dir = join(root, "src", "kit");
  const out = new Map<string, string>();
  for (const f of readdirSync(dir).sort()) {
    if (!f.endsWith(".ts") || f.endsWith(".d.ts") || f === "types.ts") continue; // types.ts は型だけ（画面には出さない）
    const name = f.slice(0, -3);
    out.set(name === "claude-shim" ? "/claude-shim.js" : `/lib/${name}.js`, join(dir, f));
  }
  return out;
}

export function compileKit(file: string): string {
  const src = readFileSync(file, "utf8");
  const errs: string[] = [];
  const js = tsBlankSpace(src, (node) => errs.push(`${file}: 型を消せない書き方（${node.getText().slice(0, 60)}）`));
  if (errs.length) throw new Error(errs.join("\n")); // enum・namespace など、型を消すだけでは JavaScript にならない書き方は使わない
  return js;
}

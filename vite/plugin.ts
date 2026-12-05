// まだ素の JavaScript の画面のための Vite プラグイン
//   共通の部品（src/kit/*.ts → public/lib/*.js・public/claude-shim.js）と、まとめて作る図の画面（src/screens → public/flow.html・public/kanban.html）を
//   Vite が動き出すときに public/ に書き出す。public/ の中身は、npm run dev ではそのまま返され、npm run build では dist/client にコピーされる（URL は前と同じ）
//   書き出したファイルは GitHub に上げない（.gitignore）。直すのは src/kit・src/screens のほう
//   npm run dev の間に元のファイルを直すと、書き出し直す（public/ が変わると、Vite が開いている画面を読み直す）
//   （手元のサーバーで Worker が図の画面の HTML を読むとき（env.ASSETS）は、ファイルとしてあるものしか読めないので、その場で作って返す形にはしていない）
import type { Plugin } from "vite";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { compileKit, kitFiles } from "./kit.ts";
import { buildFlow, buildKanban } from "./screens.ts";

// 書き出すもの：public/ の中の場所 → 作り方
export function outputs(root: string): Map<string, () => string> {
  const out = new Map<string, () => string>();
  for (const [url, file] of kitFiles(root)) out.set(url.slice(1), () => compileKit(file));
  out.set("flow.html", () => buildFlow(root));
  out.set("kanban.html", () => buildKanban(root));
  return out;
}

export function writeOutputs(root: string): string[] {
  const changed: string[] = [];
  for (const [rel, make] of outputs(root)) {
    const dst = join(root, "public", rel);
    const body = make();
    if (existsSync(dst) && readFileSync(dst, "utf8") === body) continue; // 同じなら書かない（画面を読み直さないように）
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, body);
    changed.push(rel);
  }
  return changed;
}

export function legacyPages(): Plugin {
  let root = process.cwd();
  return {
    name: "tunagu-legacy-pages",
    configResolved(c) {
      root = c.root;
      writeOutputs(root);
    },
    configureServer(server) {
      const watched = [join(root, "src", "kit") + sep, join(root, "src", "screens") + sep, join(root, "public", "editor.html")];
      server.watcher.add(watched);
      server.watcher.on("change", (f) => {
        if (!watched.some((w) => f.startsWith(w))) return;
        try {
          const changed = writeOutputs(root);
          if (changed.length) server.config.logger.info(`書き出し直した：${changed.map((r) => "public/" + r).join("・")}`, { timestamp: true });
        } catch (e) {
          server.config.logger.error(String(e), { timestamp: true }); // 元のファイルの書きかけなどで作れないときは、前のものを残す
        }
      });
    },
  };
}

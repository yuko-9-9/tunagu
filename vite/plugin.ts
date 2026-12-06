// まだ素の JavaScript の画面のための Vite プラグイン
//   共通の部品（src/kit/*.ts → public/lib/*.js・public/claude-shim.js）を
//   Vite が動き出すときに public/ に書き出す。public/ の中身は、npm run dev ではそのまま返され、npm run build では dist/client にコピーされる（URL は前と同じ）
//   書き出したファイルは GitHub に上げない（.gitignore）。直すのは src/kit・src/screens のほう
//   npm run dev の間に元のファイルを直すと、書き出し直す（public/ が変わると、Vite が開いている画面を読み直す）
//   （手元のサーバーで Worker が図の画面の HTML を読むとき（env.ASSETS）は、ファイルとしてあるものしか読めないので、その場で作って返す形にはしていない）
import type { Plugin } from "vite";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { compileKit, kitFiles } from "./kit.ts";
import { flowCss, flowLegacy, flowSources } from "./screens.ts";

// 書き出すもの：public/ の中の場所 → 作り方
export function outputs(root: string): Map<string, () => string> {
  const out = new Map<string, () => string>();
  for (const [url, file] of kitFiles(root)) out.set(url.slice(1), () => compileKit(file));
  return out;
}

// 前に書き出していて、今は別の作り方になったもの（残っていると、新しい画面の代わりに組み立てに入ってしまう）
const STALE = ["kanban.html", "flow.html"]; // 2026-12-05 からカンバン・フローチャート系はルートの kanban.html・flow.html（Svelte）

export function writeOutputs(root: string): string[] {
  const changed: string[] = [];
  for (const rel of STALE) { const p = join(root, "public", rel); if (existsSync(p)) { rmSync(p); changed.push(rel + "（古いものを消した）"); } }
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
    // npm run build のとき：設計ボードツール用に、Svelte の図の画面を1つの JavaScript にまとめる（dist/artifact。tools/make_artifact.py が読む）
    async closeBundle() {
      if (this.environment.name !== "client") return;
      await buildArtifactBundles(root);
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

// 設計ボードツール（claude.ai のアーティファクト）には、外のファイルを置けないので、画面ごとに1つの JavaScript（すぐ動く形）にまとめる
//   カンバン：dist/artifact/kanban.js（src/screens/kanban/main.ts。window.__kanbanRoot などは tools/artifact_host.js が先に入れる）
export async function buildArtifactBundles(root: string) {
  const { build } = await import("vite");
  const { svelte } = await import("@sveltejs/vite-plugin-svelte");
  for (const [name, entry] of [["kanban", "src/screens/kanban/main.ts"], ["flow", "src/screens/flow/main.ts"]]) {
    await build({
      configFile: false, root, logLevel: "warn", publicDir: false,
      plugins: [svelte(), flowModules()],
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      build: {
        outDir: join(root, "dist", "artifact"), emptyOutDir: name === "kanban", copyPublicDir: false, minify: true,
        cssMinify: false, // 見た目は元のまま入れる（main.ts が Shadow DOM 用に :root・body の行を書きかえるため）
        lib: { entry: join(root, entry), formats: ["iife"], name: name === "kanban" ? "KanbanScreen" : "FlowScreen", fileName: () => name + ".js" },
      },
    });
  }
}

// フローチャート系の画面のうち、まだ前の作りのところ（vite/screens.ts が組み立てる）を、モジュールとして出す
//   virtual:flow-css    … 見た目（文字）
//   virtual:flow-legacy … 動き（前の作り）。Svelte の部品と受け渡す ui.svelte.ts の FUI・FA と、Svelte の flushSync（右の欄を出し切ってから操作をつなぐ）を、頭で読み込む
export function flowModules(): Plugin {
  let root = process.cwd();
  const IDS: Record<string, string> = { "virtual:flow-css": "\0virtual:flow-css", "virtual:flow-legacy": "\0virtual:flow-legacy" };
  return {
    name: "tunagu-flow-modules",
    configResolved(c) { root = c.root; },
    resolveId(id) { return IDS[id] ?? null; },
    load(id) {
      if (id !== IDS["virtual:flow-css"] && id !== IDS["virtual:flow-legacy"]) return null;
      for (const f of flowSources(root)) this.addWatchFile(f);
      if (id === IDS["virtual:flow-css"]) return "export default " + JSON.stringify(flowCss(root)) + ";";
      return `import { flushSync } from "svelte";\nimport { FUI, FA } from ${JSON.stringify(join(root, "src", "screens", "flow", "ui.svelte.ts"))};\n` + flowLegacy(root);
    },
  };
}

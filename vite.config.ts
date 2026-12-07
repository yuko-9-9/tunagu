// 画面の組み立て（Vite）。Svelte の画面（一覧・管理画面）と、Cloudflare の Worker（src/worker）を一緒に組み立てる
//   npm run dev       … 手元で動かす（画面の変更はすぐ反映。Worker と Durable Object も、本番と同じ仕組み（workerd）で動く）
//   npm run dev:full  … 組み立ててから wrangler dev で動かす（本番とまったく同じ通り道。公開範囲を変えたときに接続が切れるのも確かめられる）
//   npm run build  … dist/ に組み立てる（dist/client が画面のファイル、dist/tunagu が Worker）
//   public/ の中身は、そのまま dist/client にコピーされる。どれも vite/plugin.ts が書き出したもの（共通の部品 src/kit → public/lib/*.js・public/claude-shim.js）
//   カンバン（src/screens/kanban）は kanban.html、フローチャート系（src/screens/flow）は flow.html、ER図（src/screens/er）は editor.html。設計ボードツール用に、画面ごとに1つの JavaScript にまとめたもの（dist/artifact/）も作る
import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { cloudflare } from "@cloudflare/vite-plugin";
import { flowModules, legacyPages } from "./vite/plugin.ts";

export default defineConfig({
  plugins: [legacyPages(), flowModules(), svelte(), cloudflare()],
  server: { port: 8787 }, // 前と同じ http://localhost:8787 で開けるように
  environments: {
    client: {
      build: {
        rollupOptions: {
          input: { index: "index.html", admin: "admin.html", kanban: "kanban.html", flow: "flow.html", editor: "editor.html" }, // 画面の入口（Svelte と TypeScript）
        },
      },
    },
  },
});

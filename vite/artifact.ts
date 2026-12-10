// 設計ボードツール（claude.ai のアーティファクト）のページを組み立てる（前は tools/make_artifact.py）。npm run build の最後に vite/plugin.ts が呼ぶ
//   1枚の HTML に、共通の部品（public/lib/*.js。元は src/kit）と、図の画面（dist/artifact/er.js・flow.js・kanban.js。元は src/screens）と、
//   ページの道具（tools/artifact_*.js）を入れる。保存先はアーティファクトの db
//   出すもの：
//     dist/artifact/page/index.html … 汎用版（ボードエディタ（汎用版））
//     dist/artifact/ats/index.html  … ATS 版（設計ボードツール）。ARTIFACT_ATS に ATS の旧ページ（Obsidian の ATS/ER図エディタ/ER図エディタ 公開版 index.html）か ats_extra.json の場所を入れたときだけ
//                                     （ATS の schema が入っているので、このリポジトリには入れない。dist/ は GitHub に上げない）
//   アイコン集：ARTIFACT_ICONPACK に tools/make_iconpack.py で作ったファイルの場所を入れると、iconpack.json としてページの横に置く（出すときは index.html と一緒に）
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const read = (...p: string[]) => readFileSync(join(...p), "utf8");
// 文字の中の </script（ページの <script> が途中で終わらないように）。共通の部品にはもともとないことを確かめる
const scriptSafe = (t: string) => t.replace(/<\/(script)/gi, "<\\/$1");
function noScriptEnd(t: string, name: string) { if (t.toLowerCase().includes("</script")) throw new Error(`${name} に </script がある`); return t; }

// 上の帯（一覧と図のタブ）・図の画面の入れ物の見た目（ER図の見た目のあとに入れる）
const VIEWS_CSS = `
/* ---- 上の帯：左はしに固定の「一覧」、その右に図のタブ ---- */
#views { display: flex; align-items: center; gap: 0; padding: 0; background: #fff; border-bottom: 1px solid var(--rule); flex: none; min-height: 46px; position: relative; z-index: 30; }
#views .vt-pin { flex: none; display: flex; align-items: center; padding: 0 10px 0 10px; height: 46px; border-right: 1px solid var(--rule); background: #fff; }
#views .vt-tabs { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; padding: 0 10px; overflow-x: auto; scrollbar-width: thin; height: 46px; }
#views .vt { display: inline-flex; align-items: center; gap: 7px; border: 0; background: none; padding: 6px 10px; border-radius: 9px; font: inherit; font-size: 12.5px; font-weight: 600; color: #5c6270; cursor: pointer; white-space: nowrap; max-width: 240px; }
#views .vt:hover:not([aria-current="page"]) { background: #f4f5f7; color: var(--ink); }
#views .vt .ic { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; color: var(--kc, #5c6270); background: var(--kb, transparent); flex: none; }
#views .vt .ic .ui-ic { width: 14px; height: 14px; }
#views .vt .nm { overflow: hidden; text-overflow: ellipsis; }
#views .vt-grp { display: inline-flex; align-items: center; border-radius: 10px; flex: none; }
#views .vt-grp.on { background: #fff; box-shadow: 0 1px 2px rgba(16,18,27,.1), 0 0 0 1px #e1e4ea; }
#views .vt-grp.on .vt { color: var(--ink); font-weight: 700; }
#views .vt input { font: inherit; font-size: 12.5px; font-weight: 700; border: 1px solid var(--focus); border-radius: 6px; padding: 2px 6px; width: 180px; }
#views .vt-more { border: 0; background: none; border-radius: 7px; margin: 0 4px 0 -4px; padding: 4px 5px; cursor: pointer; color: #7a7f8a; display: grid; place-items: center; }
#views .vt-more:hover { color: var(--ink); background: #f1f2f5; }
#views .vt.home { background: #f1f2f5; color: var(--ink); font-weight: 700; padding: 6px 12px 6px 9px; }
#views .vt.home .ic { width: 18px; height: 18px; background: none; color: inherit; }
#views .vt.home .ic .ui-ic { width: 16px; height: 16px; }
#views .vt.home:hover:not([aria-current="page"]) { background: #e8eaee; }
#views .vt.home[aria-current="page"] { background: #15171c; color: #fff; }
#views .vt.add { color: var(--focus); font-weight: 700; margin-left: 2px; flex: none; }
#views .vt.add .ui-ic { width: 15px; height: 15px; }
#flow-host, #kanban-host { flex: 1; min-height: 0; }
#flow-host[hidden], #kanban-host[hidden] { display: none; }
.views-pop { position: fixed; z-index: 60; background: #fff; border: 1px solid var(--rule); border-radius: 12px; box-shadow: 0 14px 36px rgba(16,18,27,.16); padding: 6px; display: grid; min-width: 220px; }
.views-pop[hidden] { display: none; }
.views-pop button { border: 0; background: none; font: inherit; font-size: 13px; padding: 8px 10px; border-radius: 8px; cursor: pointer; text-align: left; color: var(--ink); }
.views-pop button:hover { background: #f4f5f7; }
.views-pop .danger { color: var(--danger); }
.views-pop .armed { background: var(--danger); color: #fff; }
.views-pop .armed:hover { background: #a93226; }
`;

// ATS 版：題名の下の説明・比べる元（schema）・枠の色の Figma の注記を、ATS の旧ページ（または ats_extra.json）から
function atsExtra(src: string) {
  if (src.endsWith(".json")) {
    const ex = JSON.parse(readFileSync(src, "utf8"));
    return { sub: ex.sub as string, sch: ex.sch, meta: ex.meta, fc: ex.frame_colors_js as string };
  }
  const old = readFileSync(src, "utf8");
  const pick = (re: RegExp, what: string) => { const m = old.match(re); if (!m) throw new Error(`ATS の旧ページに ${what} がない`); return m; };
  return {
    sub: pick(/<input id="h-sub" class="s-in" aria-label="題名の下の説明" value="([^"]*)"/, "説明")[1],
    sch: JSON.parse(pick(/^const SCH = (.*);$/m, "SCH")[1]),
    meta: JSON.parse(pick(/^const META = (.*);$/m, "META")[1]),
    fc: pick(/^const FRAME_COLORS = \[[\s\S]*?^\];/m, "FRAME_COLORS")[0],
  };
}
// const FRAME_COLORS = [ … ]; の文字 → 配列（行のコメントと、最後の , を除いて JSON として読む）
const frameColors = (src: string) => JSON.parse(src.replace(/^const FRAME_COLORS = /, "").replace(/;\s*$/, "").replace(/\/\/[^\n]*/g, "").replace(/,(\s*\])/g, "$1"));

function page(root: string, ats: string | null) {
  const lib = (n: string) => noScriptEnd(read(root, "public", "lib", n + ".js"), n + ".js");
  const tool = (n: string) => read(root, "tools", n);
  const bundle = (n: string) => scriptSafe(read(root, "dist", "artifact", n + ".js"));
  let erPage: Record<string, unknown> | null = null, title = "ボードエディタ（汎用版）"; // ER図だけでなく、いろいろな図をまとめて扱うので
  if (ats) {
    const ex = atsExtra(ats);
    const sch = { ...ex.sch, file: `shirushi-inc/ats-console の packages/database/prisma/schema.prisma（dev・${ex.meta.head}、schema の最終変更 ${ex.meta.schemaCommit}）`, importedAt: "" };
    erPage = { title: "ATS Console ER図", sub: ex.sub, sch, frameColors: frameColors(ex.fc) }; // このページの ER図の題名は「ATS Console ER図」のまま
    title = "設計ボードツール"; // 会社で使うページの名前
  }
  const icp = process.env.ARTIFACT_ICONPACK;
  let ipack = "";
  if (icp) { // アイコンの窓：アーティファクトからは外のサイトに届かないので、アイコン集はページと一緒に出す（約 1MB なので、窓を初めて開いたときに読む）
    const ip = JSON.parse(readFileSync(icp, "utf8")), names: string[] = [];
    for (const g of Object.values(ip.groups) as { name: string }[][]) for (const st of g) if (!names.includes(st.name)) names.push(st.name);
    ipack = `<script>window.__iconPackUrl = "iconpack.json"; window.__iconPackNames = ${JSON.stringify(names.join("・"))};</script>\n`;
  }
  const S = (t: string) => `<script>\n${t}\n</script>\n`;
  let s = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<script>window.__view = "er"; window.__viewKey = "er"; // 今出ている図（er・home・flow・kanban）
${ats ? 'window.__hasEmbedSchema = true; window.__wsName = "設計ボードツール"; // ATS の schema が入っている。ページの名前' : 'window.__homeFirst = true; window.__wsName = "ボードエディタ（汎用版）"; // 汎用版は図の一覧から。ページの名前'}
</script>
${erPage ? `<script>window.__erPage = ${JSON.stringify(erPage).replace(/<\//g, "<\\/")}; // ER図の題名・説明・比べる元・枠の色</script>\n` : ""}${S(tool("artifact_erdb.js"))}${S(lib("prisma-er"))}${S(lib("ui-kit"))}${S(lib("flow-kit"))}${S(lib("kanban-kit"))}${S(lib("samples"))}${S(lib("links"))}${S(lib("history"))}${S(lib("help"))}${ipack}${S(lib("icons"))}<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="claude:search" content="ER図・フローチャート・付箋ボード・画面遷移図・カンバンを、みんなで一緒に描いて直せる設計用のボード。表と列、矢印、付箋、枠を置いて、コメントと絵文字でやりとりする。図の中を言葉で探したり、いくつも選んでまとめて動かしたりできる。ホワイトボードやER図エディタに近い道具。">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=LINE+Seed+JP:wght@400;700;800&display=swap" rel="stylesheet">
<style>
${read(root, "src", "screens", "er", "er.css")}${VIEWS_CSS}</style>
</head>
<body>
${S(bundle("er"))}<div id="flow-host" hidden></div>
<div id="kanban-host" hidden></div>
${S(tool("artifact_host.js"))}<script>window.__mkHost({ host: "flow-host", css: "", markup: "", root: "__flowRoot", use: "__flowUse", db: "__flowDb", save: "__flowSave" });</script>
${S(bundle("flow"))}<script>window.__mkHost({ host: "kanban-host", css: "", markup: "", root: "__kanbanRoot", use: "__kanbanUse", db: "__kanbanDb", save: "__kanbanSave" });</script>
${S(bundle("kanban"))}${ats ? S(tool("artifact_releases.js")) : ""}${S(tool("artifact_flows.js"))}</body>
</html>
`;
  if (ats) {
    // 会社で使うページ（ATS）には、別に作っているアプリのことを書かない：コメントのうちアプリの話のものを消し、名前の入った値を言いかえる
    const KW = /Tunagu|tunagu|Cloudflare|Worker\b|workers\.dev|er-editor|アプリ（|アプリ：|アプリだけ|アプリ版|アプリでは|アプリは|\/api\/|Access/;
    s = s.split("application/x-tunagu").join("application/x-board-editor");
    s = s.replace(/(?:(?<=^)|(?<=\s))\/\*[\s\S]*?\*\//gm, (c) => (KW.test(c) ? "/* */" : c));
    s = s.split("\n").map((ln) => { const m = ln.match(/(?:(?<=^)|(?<=[\s;{}(),]))\/\/(?!\/).*$/); return m && KW.test(m[0]) ? ln.slice(0, m.index).trimEnd() : ln; }).join("\n");
    const left = s.match(/.{0,40}(?:Tunagu|tunagu|Cloudflare|Worker\b|workers\.dev|er-editor|アプリ（|アプリ：|アプリだけ|アプリ版|アプリでは|アプリは).{0,40}/);
    if (left) throw new Error("ATS 版にアプリのことが残っている：" + left[0]);
  }
  return s;
}

export function buildArtifactPages(root: string) {
  const outs: [string, string | null][] = [["page", null]];
  if (process.env.ARTIFACT_ATS) outs.push(["ats", process.env.ARTIFACT_ATS]);
  for (const [dir, ats] of outs) {
    const d = join(root, "dist", "artifact", dir);
    mkdirSync(d, { recursive: true });
    const html = page(root, ats);
    writeFileSync(join(d, "index.html"), html);
    const icp = process.env.ARTIFACT_ICONPACK;
    if (icp && existsSync(icp)) copyFileSync(icp, join(d, "iconpack.json"));
    console.log(`設計ボードツール：dist/artifact/${dir}/index.html（${html.length} 文字${ats ? "、ATS 版：" + basename(ats) : ""}）`);
  }
}

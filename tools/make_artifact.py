"""アプリの組み立てた画面（dist/client）→ claude.ai のアーティファクト用の1枚の HTML（保存先はアーティファクトの db。共通の部品を中に入れる）
   npm run build のあとで：python3 tools/make_artifact.py <アプリのフォルダ> <出力> [--ats <ats_extra.json か、ATS の旧ページ index.html>]   … --ats は ATS 用（題名・説明・埋め込みの schema・Figma の色の注記）
   ATS の旧ページは Obsidian の ATS/ER図エディタ/ER図エディタ 公開版 index.html（ATS の schema が入っているので、リポジトリには入れない）
   ER図の画面（dist/client/editor.html）に、フローチャート・付箋ボード・画面遷移図（dist/client/flow.html と同じ画面）、カンバン（dist/artifact/kanban.js。アプリの kanban.html と同じ Svelte の画面）も入れる。
   共通の部品は dist/client/lib/*.js（元は src/kit/*.ts）、flow.html・kanban.html は vite/plugin.ts が作ったもの"""
import sys, re, json
root, dst = sys.argv[1], sys.argv[2]
ats_src = sys.argv[4] if len(sys.argv) > 4 and sys.argv[3] == "--ats" else None
s = open(f"{root}/dist/client/editor.html", encoding="utf-8").read()
lib = open(f"{root}/dist/client/lib/prisma-er.js", encoding="utf-8").read()
def rep(a, b):
    global s
    assert s.count(a) == 1, (a[:60], s.count(a)); s = s.replace(a, b)
rep('<script src="/claude-shim.js"></script>\n', "")
rep('<script src="/lib/profile.js"></script>\n', "")
rep('<script src="/lib/prisma-er.js"></script>', "<script>\n" + lib + "\n</script>")
links = open(f"{root}/dist/client/lib/links.js", encoding="utf-8").read()  # 図どうしのリンク（ER図・フローチャート系・カンバンで使う）
assert "</script" not in links.lower()
rep('<script src="/lib/links.js"></script>', "<script>\n" + links + "\n</script>")
hist = open(f"{root}/dist/client/lib/history.js", encoding="utf-8").read()  # 変更の履歴（ER図・フローチャート系・カンバンで使う）
assert "</script" not in hist.lower()
rep('<script src="/lib/history.js"></script>', "<script>\n" + hist + "\n</script>")
uikit = open(f"{root}/dist/client/lib/ui-kit.js", encoding="utf-8").read()  # アイコン・付箋の色・付箋のバー（ER図・フローチャート系・カンバンで使う）
assert "</script" not in uikit.lower()
rep('<script src="/lib/ui-kit.js"></script>', "<script>\n" + uikit + "\n</script>")
# 使い方（絵つき）とアイコンの窓。アーティファクトからは外のサイトに届かないので、アイコン集はページと一緒に出す（ICONPACK=tools/make_iconpack.py で作ったファイル）
import os
helpjs = open(f"{root}/dist/client/lib/help.js", encoding="utf-8").read()
iconsjs = open(f"{root}/dist/client/lib/icons.js", encoding="utf-8").read()
assert "</script" not in helpjs.lower() and "</script" not in iconsjs.lower()
# アイコン集は大きい（約 1MB）ので、ページの横に iconpack.json として置き、窓を初めて開いたときに読む（出すときは index.html と一緒に）
ipack_info = None
if os.environ.get("ICONPACK"):
    import shutil
    ip = json.load(open(os.environ["ICONPACK"], encoding="utf-8"))
    names = []
    for g in ip["groups"].values():
        for st in g:
            if st["name"] not in names: names.append(st["name"])
    shutil.copyfile(os.environ["ICONPACK"], os.path.join(os.path.dirname(os.path.abspath(dst)), "iconpack.json"))
    ipack_info = "window.__iconPackUrl = \"iconpack.json\"; window.__iconPackNames = " + json.dumps("・".join(names), ensure_ascii=False) + ";"
rep('<script src="/lib/help.js"></script>', "<script>\n" + helpjs + "\n</script>\n" + ("<script>" + ipack_info + "</script>\n" if ipack_info else "") + "<script>\n" + iconsjs + "\n</script>")
rep('showMsg("保存先につながりません。図の一覧から開き直してください。")', 'showMsg("この表示では保存先が使えません。claude.ai で開いてください。")')
if not ats_src:
    WS = "ボードエディタ（汎用版）"  # ER図だけでなく、いろいろな図をまとめて扱うので（アプリの名前は「つなぐ」）
    rep('<title>ER図</title>', f'<title>{WS}</title>')  # ER図の題名は「ER図」のまま
else:
    if ats_src.endswith(".json"):
        ex = json.load(open(ats_src, encoding="utf-8"))
        sub, sch, meta, fc_old = ex["sub"], ex["sch"], ex["meta"], ex["frame_colors_js"]
    else:
        old = open(ats_src, encoding="utf-8").read()
        sub = re.search(r'<input id="h-sub" class="s-in" aria-label="題名の下の説明" value="([^"]*)"', old).group(1)
        sch = json.loads(re.search(r"^const SCH = (.*);$", old, re.M).group(1))
        meta = json.loads(re.search(r"^const META = (.*);$", old, re.M).group(1))
        fc_old = re.search(r"^const FRAME_COLORS = \[.*?^\];", old, re.M | re.S).group(0)
    rep('<title>ER図</title>', '<title>設計ボードツール</title>')  # 会社で使うページの名前（このページの ER図の題名は「ATS Console ER図」のまま）
    rep('value="ER図"', 'value="ATS Console ER図"')
    rep('value="" placeholder="説明（クリックで書けます）"', f'value="{sub}" placeholder="説明（クリックで書けます）"')
    sch["file"] = f"shirushi-inc/ats-console の packages/database/prisma/schema.prisma（dev・{meta['head']}、schema の最終変更 {meta['schemaCommit']}）"
    sch["importedAt"] = ""
    rep("const SCH_EMBED = null;", "const SCH_EMBED = " + json.dumps(sch, ensure_ascii=False, separators=(",", ":")) + ";")
    # 枠の色の Figma の注記（ATS だけ）
    fc_new = re.search(r"^const FRAME_COLORS = \[.*?^\];", s, re.M | re.S).group(0)
    s = s.replace(fc_new, fc_old)
# ---- フローチャート：同じページの上にタブを出し、フローチャートの画面（dist/client/flow.html と同じもの）を Shadow DOM の中に入れる ----
import pathlib
tools = pathlib.Path(__file__).resolve().parent
flow = open(f"{root}/dist/client/flow.html", encoding="utf-8").read()
kit = open(f"{root}/dist/client/lib/flow-kit.js", encoding="utf-8").read()
fcss = re.search(r"<style>\n(.*?)</style>", flow, re.S).group(1)
fmarkup = re.search(r"<body>\n(.*?)<script>\n", flow, re.S).group(1)
fjs = re.search(r"<script>\n(.*?)</script>\n</body>", flow, re.S).group(1)
assert "</script" not in fjs.lower() and "</script" not in kit.lower()
def shadow_css(css):  # :root → :host、body → .app（Shadow DOM の中で同じ見た目に）
    css = css.replace(":root {", ":host {", 1)
    assert "html, body { height: 100%; margin: 0; }\n" in css
    css = css.replace("html, body { height: 100%; margin: 0; }\n", "")
    css, n = re.subn(r"^body \{", ".app { height: 100%;", css, count=1, flags=re.M); assert n == 1
    return css
fcss = shadow_css(fcss)
kkit = open(f"{root}/dist/client/lib/kanban-kit.js", encoding="utf-8").read()
# カンバン（Svelte）：npm run build が作る dist/artifact/kanban.js（見た目も中に入っていて、Shadow DOM の中に自分で入れる）。HTML も CSS も渡さない
kjs = open(f"{root}/dist/artifact/kanban.js", encoding="utf-8").read()
kjs = re.sub(r"</(script)", r"<\\/\1", kjs, flags=re.I)  # 文字の中の </script（ページの <script> が途中で終わらないように）
kcss, kmarkup = "", ""
assert "</script" not in kjs.lower() and "</script" not in kkit.lower()
host_js = (tools / "artifact_host.js").read_text(encoding="utf-8")
flows_js = (tools / "artifact_flows.js").read_text(encoding="utf-8")
js_str = lambda t: json.dumps(t, ensure_ascii=False).replace("</", "<\\/")
VIEWS_CSS = """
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
"""
rep("</style>", VIEWS_CSS + "</style>") if s.count("</style>") == 1 else None
assert VIEWS_CSS in s, "</style> が1つではない"
erdb = (tools / "artifact_erdb.js").read_text(encoding="utf-8")  # ER図の保存先を切りかえる入れ物（ER図の画面より先に読む）
rep('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>window.__view = "er"; window.__viewKey = "er"; // 今出ている図（er・home・flow・kanban）\n' + ('window.__hasEmbedSchema = true; window.__wsName = "設計ボードツール"; // ATS の schema が入っている。ページの名前\n' if ats_src else 'window.__homeFirst = true; window.__wsName = "ボードエディタ（汎用版）"; // 汎用版は図の一覧から。ページの名前\n') + '</script>\n<script>\n' + erdb + '\n</script>')
# 図の部品（フローチャート・カンバン）とサンプルは、ER図の画面の頭で読み込む（サンプル入りで作る・ER図のサンプルで使う）
samples = open(f"{root}/dist/client/lib/samples.js", encoding="utf-8").read()
assert "</script" not in samples.lower()
rep('<script src="/lib/flow-kit.js"></script>', "<script>\n" + kit + "\n</script>")
rep('<script src="/lib/kanban-kit.js"></script>', "<script>\n" + kkit + "\n</script>")
rep('<script src="/lib/samples.js"></script>', "<script>\n" + samples + "\n</script>")
tail = ('<div id="flow-host" hidden></div>\n<div id="kanban-host" hidden></div>\n'
        "<script>\n" + host_js + "\n</script>\n"
        "<script>window.__mkHost({ host: \"flow-host\", css: " + js_str(fcss) + ", markup: " + js_str(fmarkup) + ", root: \"__flowRoot\", use: \"__flowUse\", db: \"__flowDb\", save: \"__flowSave\" });</script>\n"
        "<script>\n" + fjs + "</script>\n"
        "<script>window.__mkHost({ host: \"kanban-host\", css: " + js_str(kcss) + ", markup: " + js_str(kmarkup) + ", root: \"__kanbanRoot\", use: \"__kanbanUse\", db: \"__kanbanDb\", save: \"__kanbanSave\" });</script>\n"
        "<script>\n" + kjs + "</script>\n"
        + ("<script>\n" + (tools / "artifact_releases.js").read_text(encoding="utf-8") + "\n</script>\n" if ats_src else "")  # アップデート情報（会社で使うページだけ）
        + "<script>\n" + flows_js + "\n</script>\n</body>")
rep("</body>", tail)
assert s.startswith("<!DOCTYPE html>")
if ats_src:
    # 会社で使うページ（ATS）には、別に作っているアプリのことを書かない：コメントのうちアプリの話のものを消し、名前の入った値を言いかえる
    KW = re.compile(r"Tunagu|tunagu|Cloudflare|Worker\b|workers\.dev|er-editor|アプリ（|アプリ：|アプリだけ|アプリ版|アプリでは|アプリは|/api/|Access")
    s = s.replace("application/x-tunagu", "application/x-board-editor")
    s = re.sub(r"(?:(?<=^)|(?<=\s))/\*[\s\S]*?\*/", lambda m: "/* */" if KW.search(m.group(0)) else m.group(0), s, flags=re.M)
    out = []
    for ln in s.split("\n"):
        m = re.search(r"(?:(?<=^)|(?<=[\s;{}(),]))//(?!/).*$", ln)
        if m and KW.search(m.group(0)): ln = ln[:m.start()].rstrip()
        out.append(ln)
    s = "\n".join(out)
    left = re.findall(r".{0,40}(?:Tunagu|tunagu|Cloudflare|Worker\b|workers\.dev|er-editor|アプリ（|アプリ：|アプリだけ|アプリ版|アプリでは|アプリは).{0,40}", s)
    assert not left, left[:5]
open(dst, "w", encoding="utf-8").write(s)
print("ok", len(s))

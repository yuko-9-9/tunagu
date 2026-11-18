#!/usr/bin/env python3
# フローチャートの画面 public/flow.html を作る
#   元: tools/flow.src.html（HTML と CSS）、tools/flow.main.js・flow.part2.js・flow.part3.js（動き）
#   コメントとカーソル: tools/collab_block.js（ER図の画面と同じもの）を、図形・矢印・レーン向けの言葉に直して入れる
#   コメントの見た目の CSS は public/editor.html から取る
# 使い方: python3 tools/make_flow.py <er-app のフォルダ>
import re, sys, pathlib

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
tools = root / "tools"
src = (tools / "flow.src.html").read_text()
main = (tools / "flow.main.js").read_text()
p2 = (tools / "flow.part2.js").read_text()
p3 = (tools / "flow.part3.js").read_text()
block = (tools / "collab_block.js").read_text()
editor = (root / "public" / "editor.html").read_text()

def rep(s, old, new, count=1):
    n = s.count(old)
    assert n == count, f"{old[:60]!r}: {n} 件（{count} 件のはず）"
    return s.replace(old, new)

# ---- コメントの部分を、フローチャートの言葉に ----
b = block
b = rep(b, 'function edgeName(eid) { const e = S.edges.get(eid); if (!e) return ""; const A = S.tables.get(e.a.t), B = S.tables.get(e.b.t); return `${A ? A.name : "?"} ― ${B ? B.name : "?"}`; }',
        'function edgeName(eid) { const e = S.links.get(eid); if (!e) return ""; return `${nodeLabel(e.a.t)} → ${nodeLabel(e.b.t)}`; }')
b = rep(b, '(S.tables.get(a.id) || {}).name', 'nodeLabel(a.id)')
b = rep(b, 'const word = a.kind === "table" ? "表" : a.kind === "frame" ? (isGroup(S.frames.get(a.id)) ? "グループ" : "枠") : "線";',
        'const word = a.kind === "table" ? "図形" : a.kind === "frame" ? (isGroup(S.frames.get(a.id)) ? "グループ" : "レーン") : "矢印";')
b = rep(b, 'label: t.name };', 'label: nodeLabel(t.id) };')
b = rep(b, '"コメント：付けたい表・線・枠、または図の上をクリック／Esc でやめる"', '"コメント：付けたい図形・矢印・レーン、または図の上をクリック／Esc でやめる"')
# アーティファクトでは Shadow DOM の中に入るので、document ではなく ROOT から探す。保存先・人・ルームは FLOW_USE から
for a, z in [("document.getElementById(", "ROOT.getElementById("), ("document.activeElement", "ROOT.activeElement"), ("document.elementsFromPoint(", "ROOT.elementsFromPoint("), ("window.claude.use(", "FLOW_USE(")]:
    assert a in b, a
    b = b.replace(a, z)
n_table = b.count('"table"')
b = b.replace('"table"', '"node"')  # 吹き出しを付けた先の種類（図形）
assert n_table == 4, n_table

# ---- コメントの見た目（ER図の画面の CSS から） ----
lines = editor.split("\n")
def grab(first, last):
    i = next(k for k, l in enumerate(lines) if l.startswith(first))
    j = next(k for k, l in enumerate(lines) if k >= i and l.startswith(last))
    return "\n".join(lines[i:j + 1])
css = grab(".tabs {", '.tabs button[aria-selected="true"] .n') + "\n" + grab('#cm-mode[aria-pressed="true"]', ".edge.cm-drop .vis")
css = "\n".join(l for l in css.split("\n") if not re.match(r"^\.(tbl|frm|edge)\.cm-drop", l))
css = css.replace("#stage.commenting svg { cursor: crosshair !important; }", "#stage.commenting > svg, #stage.commenting > svg * { cursor: crosshair !important; }")

js = rep(main, "/*@@PART2@@*/", rep(p2, "/*@@PART3@@*/", rep(p3, "/*@@COLLAB@@*/", b)))
out = rep(rep(src, "/*@@COLLAB_CSS@@*/", css), "/*@@MAIN@@*/", js)
(root / "public" / "flow.html").write_text(out)
print("public/flow.html", len(out), "bytes")

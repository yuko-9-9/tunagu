#!/usr/bin/env python3
# カンバンの画面 public/kanban.html を作る（元: tools/kanban.src.html の HTML と CSS、tools/kanban.js の動き）
# 使い方: python3 tools/make_kanban.py <er-app のフォルダ>
import sys, pathlib
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
src = (root / "tools" / "kanban.src.html").read_text()
js = (root / "tools" / "kanban.js").read_text()
assert src.count("/*@@KANBAN@@*/") == 1 and "</script" not in js.lower()
out = src.replace("/*@@KANBAN@@*/", js)
(root / "public" / "kanban.html").write_text(out)
print("public/kanban.html", len(out), "bytes")

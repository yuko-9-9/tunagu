#!/usr/bin/env python3
"""アーティファクトに入れるアイコン集（アーティファクトからは外のサイトに届かないので、ページの中に入れる）
   元：Iconify の npm のパッケージ（@iconify-json/<名前>）。ライセンスが MIT・Apache-2.0・ISC・CC0-1.0 のものだけ
   使い方：
     npm i --prefix /tmp/ij @iconify-json/lucide @iconify-json/fluent-emoji-flat @iconify-json/logos @iconify-json/simple-icons
     python3 tools/make_iconpack.py /tmp/ij /tmp/iconpack.json
   できたファイルを make_artifact.py に ICONPACK=/tmp/iconpack.json で渡す（window.__iconPack になる。public/lib/icons.js が使う）"""
import json, sys, pathlib

src, dst = pathlib.Path(sys.argv[1]) / "node_modules" / "@iconify-json", sys.argv[2]
OK = {"MIT", "Apache-2.0", "ISC", "CC0-1.0"}

# 色つきの絵文字・ロゴは数が多く重いので、よく使うものだけ
EMOJI = """grinning-face smiling-face-with-smiling-eyes thinking-face face-with-tears-of-joy crying-face angry-face person-raising-hand technologist office-worker
person-tipping-hand busts-in-silhouette bust-in-silhouette cat-face dog-face red-heart star glowing-star fire sparkles party-popper trophy 1st-place-medal thumbs-up
thumbs-down clapping-hands folded-hands check-mark-button cross-mark warning red-question-mark light-bulb rocket calendar spiral-calendar alarm-clock hourglass-done
money-bag credit-card shopping-cart package delivery-truck house office-building convenience-store e-mail envelope bell mobile-phone laptop desktop-computer key locked
unlocked magnifying-glass-tilted-left gear hammer-and-wrench wrench memo bookmark-tabs clipboard file-folder bar-chart chart-increasing chart-decreasing pushpin
round-pushpin world-map automobile airplane sun cloud umbrella-with-rain-drops snowflake hot-beverage hamburger birthday-cake speech-balloon thought-balloon robot
seedling stop-sign construction green-circle yellow-circle red-circle eyes hundred-points chequered-flag books graduation-cap hospital school factory""".split()
LOGOS = """google-icon slack-icon github-icon figma aws microsoft-icon apple stripe notion-icon shopify twitter x facebook instagram-icon youtube-icon zoom-icon
google-gmail google-drive google-calendar google-meet google-cloud microsoft-teams salesforce hubspot jira confluence trello asana miro-icon docker-icon kubernetes
react nextjs-icon nodejs-icon typescript-icon javascript python php laravel ruby go java mysql postgresql prisma firebase supabase-icon vercel-icon netlify-icon
heroku-icon nginx redis mongodb-icon graphql openai-icon claude-icon paypal tiktok-icon linkedin-icon discord-icon whatsapp-icon dropbox box chrome safari
android-icon apple-app-store google-play-icon visa mastercard""".split()
SIMPLE = "line microsoftexcel microsoftword microsoftpowerpoint amazon rakuten yahoo qiita zenn note".split()

def take(prefix, names=None):
    d = json.loads((src / prefix / "icons.json").read_text())
    info = json.loads((src / prefix / "info.json").read_text())
    lic = info["license"]["spdx"]
    assert lic in OK, (prefix, lic)
    icons, aliases = d["icons"], d.get("aliases", {})
    out, al = {}, {}
    for n in (names or list(icons)):
        ic = icons.get(n) or (icons.get(aliases[n]["parent"]) if n in aliases else None)
        if not ic: continue
        out[n] = {"b": ic["body"], **({"w": ic["width"]} if "width" in ic else {}), **({"h": ic["height"]} if "height" in ic else {})}
    if not names: al = {a: v["parent"] for a, v in aliases.items() if v.get("parent") in out and not any(k in v for k in ("rotate", "hFlip", "vFlip"))}
    return {"prefix": prefix, "name": info["name"], "lic": lic, "mono": not info.get("palette", False), "w": d.get("width", 16), "h": d.get("height", 16), "icons": out, "aliases": al}

pack = {"groups": {
    "line": [take("lucide")],
    "color": [take("fluent-emoji-flat", EMOJI)],
    "logo": [take("logos", LOGOS), take("simple-icons", SIMPLE)],
}}
s = json.dumps(pack, ensure_ascii=False, separators=(",", ":"))
assert "</script" not in s.lower()
pathlib.Path(dst).write_text(s)
print(dst, len(s), "bytes", {g: sum(len(x["icons"]) for x in v) for g, v in pack["groups"].items()})

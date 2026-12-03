"""フルーツなげっこ: 3つのソースを1つのHTMLにまとめる。

使い方 (このフォルダで):  python build.py
→ 同じフォルダの「フルーツなげっこ.html」を上書きします。
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "フルーツなげっこ.html"

# ブラウザで直接開けるようにするためのページの外枠 (公開版と同じ)
HEAD = (
    '<!doctype html><html lang="ja"><head><meta charset=utf8>'
    '<meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">'
    '<style>:root{color-scheme:light;box-sizing:border-box;'
    'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
    'html{scroll-padding-top:env(safe-area-inset-top,0px)}'
    'body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}'
    'img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}'
    '</style></head><body>\n'
)
FOOT = '\n</body></html>'

# logic.js の最後の行は Node.js でAI同士を対戦させるとき用なので、HTMLでは外す
NODE_EXPORT = "if (typeof module !== 'undefined') module.exports = G;"


def main():
    template = (HERE / "template.html").read_text(encoding="utf-8")
    logic = (HERE / "logic.js").read_text(encoding="utf-8").replace(NODE_EXPORT, "")
    game = (HERE / "game.js").read_text(encoding="utf-8")
    page = template.replace("/*LOGIC*/", logic).replace("/*GAME*/", game)
    OUT.write_text(HEAD + page + FOOT, encoding="utf-8", newline="\n")
    print(f"wrote {OUT.name} ({OUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()

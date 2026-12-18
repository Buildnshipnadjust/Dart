#!/usr/bin/env python3
"""Assemble src/ into one self-contained dart-traveler.html (and index.html).

  python tools/build.py

The source is split into small files so each part can be read and changed on
its own. Visitors only ever get the one built file."""
import pathlib, re, sys, json
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
shell = (SRC / "shell.html").read_text(encoding="utf8")
css = (SRC / "app.css").read_text(encoding="utf8")
parts = sorted((SRC / "js").glob("*.js"))
js = "".join(p.read_text(encoding="utf8") for p in parts)
if "</script" in js.lower():
    sys.exit("a script contains </script>, which would end the page early")
html = shell.replace("/*{{CSS}}*/", css).replace("/*{{JS}}*/", js)
version = re.search(r'version: "([\d.]+)"', js).group(1)
(ROOT / "index.html").write_text(html, encoding="utf8")
out = ROOT / "versions" / ("v" + version + ".html")
out.write_text(html, encoding="utf8")
print("built v%s · %d files · %d KB" % (version, len(parts), len(html.encode()) // 1024))

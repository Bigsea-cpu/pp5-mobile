"""Bundle index.html + data.js + engine.js + app.js into one portable HTML file."""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "PrimerPremier5-Mobile.html")
html = open(os.path.join(HERE, "index.html"), encoding="utf-8").read()
# The single-file build is meant for file:// use, where a static
# <link rel="manifest"> only produces a CORS error in the console; the
# multi-file site (index.html) keeps it for PWA installation.
html = html.replace('<link rel="manifest" href="manifest.webmanifest">', '<!-- manifest link omitted in single-file build -->')
for name in ("data.js", "engine.js", "app.js", "primers.js", "tools.js"):
    js = open(os.path.join(HERE, name), encoding="utf-8").read().replace("</script", "<\\/script")
    html = html.replace('<script src="%s"></script>' % name, "<script>\n%s\n</script>" % js)
assert "<script src=" not in html, "unresolved script reference"
open(OUT, "w", encoding="utf-8").write(html)
print("bundled:", OUT, os.path.getsize(OUT), "bytes")

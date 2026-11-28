"""Génère un fichier HTML unique (démo autonome) : CSS, JS et images intégrés.
Usage : python3 tools/build-single.py sortie.html"""
import base64, re, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / "index.html").read_text(encoding="utf-8")
b64 = lambda p: "data:image/png;base64," + base64.b64encode((root / p).read_bytes()).decode()
assets = {p: b64(p) for p in ["assets/logo-blanc.png", "assets/logo-couleur.png", "assets/symbole-blanc.png", "assets/icone-512.png"]}
html = html.replace('<link rel="stylesheet" href="css/style.css">', "<style>\n" + (root / "css/style.css").read_text(encoding="utf-8") + "\n</style>")
html = re.sub(r'\s*<link rel="manifest"[^>]*>', "", html)
html = re.sub(r'\s*<script src="https://cdn[^"]*supabase[^"]*"></script>', "", html)
def inline(m):
    js = (root / m.group(1)).read_text(encoding="utf-8")
    if m.group(1) == "js/poster.js":
        js = 'window.ASSETS={logo:"%s",symbol:"%s",logoColor:"%s"};\n' % (assets["assets/logo-blanc.png"], assets["assets/symbole-blanc.png"], assets["assets/logo-couleur.png"]) + js
    return "<script>\n" + js.replace("</script", "<\\/script") + "\n</script>"
html = re.sub(r'<script src="(js/[^"]+)"></script>', inline, html)
for p, d in assets.items(): html = html.replace(f'"{p}"', f'"{d}"')
if "--artifact" in sys.argv:  # sans squelette doctype/html/head/body
    html = re.sub(r"<!doctype html>|</?html[^>]*>|</?head>|</?body>", "", html, flags=re.I)
    html = re.sub(r'\s*<meta (charset|name="viewport")[^>]*>', "", html)
pathlib.Path(sys.argv[1]).write_text(html, encoding="utf-8")
print("ok", len(html) // 1024, "Ko")

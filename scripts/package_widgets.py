"""Build MathWidgets Studio and its portable gallery from local sources."""

import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

if __package__:
    from .build_widget_themes import check_themes
else:
    from build_widget_themes import check_themes


ROOT = Path(__file__).resolve().parents[1]
WIDGETS = ROOT / "widgets"
STUDIO = WIDGETS / "_studio"
STYLES = ("studio.css", "learn.css", "assist.css")
SCRIPTS = ("studio.js", "files.js", "catalog.js", "assist.js", "css-editor.js",
           "course.js", "learning.js", "projects.js", "workspace.js")


def build_studio(gallery):
    """Embed the real sources so the editor and its previews work over file://."""
    library = gallery["math-widgets.js"].read_text()
    # The gallery also has slide-only scenes. Only embed Studio's own cards.
    html = (STUDIO / "template.html").read_text()
    cards = html.split('<nav id="examples"', 1)[1].split("</nav>", 1)[0]
    sources = {tag: gallery[f"examples/{tag}.js"].read_text()
               for tag in re.findall(r'<a id="([a-z0-9-]+)"', cards)}
    # The numbered comments in the complete example also delimit the three
    # shorter, independently editable stages. Validate before writing either kit.
    path = sources["shortest-path"]
    markers = list(re.finditer(r"^  // (\d+)\. ", path, re.MULTILINE))
    if [m[1] for m in markers] != ["1", "2", "3", "4"]:
        raise ValueError("Keep the four numbered lesson steps in examples/shortest-path.js.")
    for key, marker in zip(("path-draw", "path-measure", "path-reflect"), markers[1:]):
        sources[key] = path[:marker.start()].rstrip() + "\n});\n"
    sheets = {p.stem: p.read_text() for name, p in gallery.items()
              if name.startswith("examples/") and p.suffix == ".css" and p.stem in sources}
    lessons = json.loads((STUDIO / "lessons.json").read_text())
    data = json.dumps({"sources": sources, "styles": sheets, "lessons": lessons},
                      ensure_ascii=False, sort_keys=True)
    html = html.replace("<!-- MATHWIDGETS_LOGO -->", (WIDGETS / "mathwidgets.svg").read_text().strip())
    css = "\n".join((STUDIO / name).read_text() for name in STYLES)
    js = "\n".join((STUDIO / name).read_text() for name in SCRIPTS)
    html = html.replace("/* STUDIO_CSS */", css)
    if "</script" in library.lower():
        raise ValueError("The browser library must be safe to embed in a script element.")
    html = html.replace("/* WIDGET_LIBRARY */", library)
    html = html.replace("/* STUDIO_JS */", "(() => {\n  'use strict';\n" + js + "\n})();")
    return html.replace("/* SOURCE_DATA */", data.replace("<", r"\u003c"))


def relative_files(root, paths):
    return {p.relative_to(root).as_posix(): p for p in paths if p.is_file() and not p.name.startswith(".")}


def portable_bytes(source):
    """Use a small local shell for the two Jekyll pages in developer exports."""
    if source not in (WIDGETS / "index.html", WIDGETS / "reference.html"):
        return source.read_bytes()
    page = source.read_text()
    if not page.startswith("---\n"):
        return page.encode()  # Already standalone. A code sample can contain its own YAML.
    front, html = page.split("\n---\n", 1)
    title = next(line[7:] for line in front.splitlines() if line.startswith("title: "))
    html = html.replace('href="../learning/mathwidgets/', 'href="https://keivan-mirzaei.com/learning/mathwidgets/')
    template = (STUDIO / "standalone.html").read_text()
    if source.name == "reference.html":
        # An inline module works over file:// without fetching the site's assets.
        css = (ROOT / "assets/css/learning.css").read_text()
        rails = (ROOT / "assets/js/lib/path-rails.mjs").read_text()
        strip = (ROOT / "assets/js/lib/problem-number-strip.mjs").read_text()
        template = template.replace("</style>", css + "</style>")
        html += (f'<script type="module">\n{rails}\n{strip}\n'
                 'setupTopicNavigation({ alignTopicTrack, focusTopic, enableProblemNumberStrip });\n</script>\n')
    return template.replace("<!-- TITLE -->", title).replace("<!-- CONTENT -->", html).encode()


def write_archive(destination, files):
    with ZipFile(destination, "w") as archive:
        for name, source in sorted(files.items()):
            entry = ZipInfo(name)  # Fixed time, mode, and member order for reproducible archives.
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, portable_bytes(source), compress_type=ZIP_DEFLATED)


def gallery_files():
    names = ("index.html", "reference.html", "three-cups.html", "gallery.css", "gallery.js", "reference.js",
             "mathwidgets.svg", "build.mjs", "LICENSE", "math-widgets.mjs", "math-widgets.js", "math-widgets.d.ts", "mathjax-svg.js")
    files = {name: WIDGETS / name for name in names}
    for pattern in ("examples/*.js", "examples/*.css", "themes/*.css", "src/*.mjs", "src/*.d.mts",
                    "authoring/*.mjs", "authoring/*.css"):
        files.update(relative_files(WIDGETS, WIDGETS.glob(pattern)))
    # Retain the original local editor samples outside the public catalog.
    files.update(relative_files(STUDIO, STUDIO.glob("examples/*")))
    return files


def build(extra_archives=None):
    """Stage all downloads before replacing the existing files."""
    check_themes()
    gallery = gallery_files()
    archives = {WIDGETS / "math-widgets.zip": {}}
    archives.update(extra_archives or {})
    with TemporaryDirectory(dir=WIDGETS, prefix=".authoring-kits-") as tmp:
        staged = Path(tmp)
        studio = staged / "scenes.html"
        studio.write_text(build_studio(gallery))
        gallery["scenes.html"] = studio
        for destination, additions in archives.items():
            write_archive(staged / destination.name, {**additions, **gallery})
        studio.replace(WIDGETS / "scenes.html")
        for destination in archives:
            (staged / destination.name).replace(destination)


if __name__ == "__main__":
    build()

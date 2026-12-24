import json
import re
from pathlib import Path
import shutil
import subprocess
import sys
import unittest
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT / "presentations/write-a-talk"
EXTENSION = KIT / "_extensions/mathslides"
WIDGETS = ROOT / "widgets"


class AuthoringDownloads(unittest.TestCase):
    def shared_widgets(self):
        filenames = [
            "gradient-descent.js", "riemann-sums.js", "three-cups.js",
            "thales-demo.js", "bezier-lab.js", "descent-lab.js",
            "gaussian-kl.js", "fourier-waves.js", "cups-scene.js", "transform-lab.js",
            "shortest-path.js", "mirror-lab.js", "field-lab.js", "field-lab.css",
            "tangent-lab.js", "integral-lab.js", "matrix-lab.js", "space-lab.js", "rose-lab.js",
            "layout-lab.js", "layout-lab.css", "descent-lab.css", "theme-lab.js",
        ]
        files = {name: WIDGETS / name for name in ("math-widgets.js", "mathjax-svg.js")}
        files.update({f"examples/{name}": WIDGETS / "examples" / name for name in filenames})
        files.update({f"themes/{path.name}": path for path in (WIDGETS / "themes").glob("*.css")})
        return files

    def check_archive(self, download, files):
        with ZipFile(download) as archive:
            self.assertEqual(archive.namelist(), sorted(files))
            for name, path in files.items():
                with self.subTest(name=name):
                    self.assertEqual(archive.getinfo(name).date_time, (1980, 1, 1, 0, 0, 0))
                    data = archive.read(name)
                    if name in ("index.html", "reference.html"):
                        self.assertTrue(data.startswith(b"<!doctype html>"))
                        self.assertNotIn(b"layout: default", data)
                        content = path.read_text().split("\n---\n", 1)[1].replace("../learning/mathwidgets/", "https://keivan-mirzaei.com/learning/mathwidgets/")
                        self.assertIn(content.encode(), data)
                    else:
                        self.assertEqual(data, path.read_bytes(), "Refresh the archive for this project.")

    def test_mathslides_contains_only_framework_talks_examples_and_readme(self):
        files = {name: path for name, path in self.shared_widgets().items() if name.startswith("examples/")}
        files["js-widgets.qmd"] = WIDGETS / "js-widgets.qmd"
        files["README.md"] = ROOT / "docs/presentations/mathslides.md"
        self.assertIn("https://github.com/Keivan-Mirzaei/Keivan-Mirzaei.github.io/tree/main/widgets", files["README.md"].read_text())
        for pattern in ("*.qmd", "widgets/*.js", "_extensions/mathslides/*"):
            for resource in KIT.glob(pattern):
                if resource.is_file() and not resource.name.startswith("."):
                    files[resource.relative_to(KIT).as_posix()] = resource
        self.check_archive(KIT / "mathslides.zip", files)

    def studio_files(self):
        files = self.shared_widgets()
        for name in ("index.html", "reference.html", "scenes.html", "three-cups.html", "gallery.css", "gallery.js", "reference.js",
                     "mathwidgets.svg", "build.mjs", "LICENSE", "math-widgets.mjs", "math-widgets.d.ts"):
            files[name] = WIDGETS / name
        for resource in (WIDGETS / "_studio/examples").glob("*"):
            files[f"examples/{resource.name}"] = resource
        for resource in (WIDGETS / "src").glob("*.m[jt]s"):
            files[resource.relative_to(WIDGETS).as_posix()] = resource
        for name in ("three-cups.mjs", "three-cups-controller.mjs", "three-cups.css"):
            files[f"authoring/{name}"] = WIDGETS / "authoring" / name
        return files

    def test_widget_gallery_contains_both_library_formats_and_their_sources(self):
        self.check_archive(WIDGETS / "math-widgets.zip", self.studio_files())

    def test_slide_demo_embeds_the_current_library_and_all_declared_examples(self):
        source = (WIDGETS / "js-widgets.qmd").read_text()
        scripts = re.search(r"widgets: \[(.*?)\]", source)[1].split(", ")
        slides = (WIDGETS / "js-widgets.html").read_text()
        self.assertEqual(scripts[0], "math-widgets.js")
        for name in scripts:
            with self.subTest(script=name):
                code = (WIDGETS / name).read_text().strip()
                self.assertEqual(slides.count(code), 1, "Refresh the examples in js-widgets.html")

    def test_offline_theme_matches_editable_calgary_css(self):
        subprocess.run([sys.executable, ROOT / "scripts/build_widget_themes.py", "--check"], check=True)
        result = subprocess.run(
            ["node", "--input-type=module", "-e",
             "import calgary from './src/theme-css.mjs'; process.stdout.write(calgary);"],
            cwd=WIDGETS, check=True, capture_output=True, text=True,
        )
        self.assertEqual(result.stdout, (WIDGETS / "themes/calgary.css").read_text())
        self.assertNotIn("@import", result.stdout)
        self.assertIn((WIDGETS / "LICENSE").read_text().strip(), (WIDGETS / "math-widgets.js").read_text())

    def test_offline_editor_contains_the_exact_runnable_sources(self):
        page = (WIDGETS / "scenes.html").read_text()
        self.assertIn((WIDGETS / "mathwidgets.svg").read_text().strip(), page)
        source = page.split('<script id="sources" type="application/json">')[1].split('</script>')[0]
        data = json.loads(source)
        library = page.split('<script id="widget-library">')[1].split('</script>')[0]
        self.assertEqual(library, (WIDGETS / "math-widgets.js").read_text())
        for sheet in (WIDGETS / "examples").glob("*.css"):
            if sheet.stem in data["sources"]:
                self.assertEqual(data["styles"][sheet.stem], sheet.read_text())
        cards = page.split('<nav id="examples"', 1)[1].split("</nav>", 1)[0]
        self.assertEqual(len(data["sources"]), 20 + 3)  # cards plus the three reflection steps
        for name, code in data["sources"].items():
            if name.startswith("path-"):
                self.assertIn(f'id="{name}"', page)
                continue
            file = WIDGETS / "examples" / (name + ".js")
            if not file.exists():
                file = WIDGETS / "_studio/examples" / file.name
            self.assertEqual(file.read_text(), code)
            self.assertIn(f'href="#{name}"', cards)
            self.assertIn(f'id="{name}"', cards)


@unittest.skipUnless(shutil.which("pandoc"), "Needs Pandoc's Lua interpreter")
class MathPlotCompiler(unittest.TestCase):
    def compile(self, source):
        return subprocess.run(
            ["pandoc", "lua", "-e",
             'error = function() end; local c = dofile("compiler.lua"); '
             'io.write(pandoc.json.encode(c.compile(io.read("*a"), 1)))'],
            cwd=EXTENSION, input=source, capture_output=True, text=True,
        )

    def test_power_binds_before_negation_and_associates_to_the_right(self):
        result = self.compile("x: -2 .. 2\ny: -1 .. 1\nf(x) = -x^2^3")
        self.assertEqual(result.returncode, 0, result.stderr)
        expression = json.loads(result.stdout)["statements"][0]["expr"]
        self.assertEqual(expression, ["neg", ["^", ["var", "x"], ["^", ["num", 2], ["num", 3]]]])

    def test_errors_identify_the_line_the_author_should_edit(self):
        for line in ["y: 0 .. 5", "f(x) = missing + x", "t = play(0, 4, 5, 1)", "a = 2*"]:
            with self.subTest(line=line):
                result = self.compile("x: 0 .. 6\ny: -1 .. 1\n" + line)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Figure 1, mathplot line 3:", result.stderr)

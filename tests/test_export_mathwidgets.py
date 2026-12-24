from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from scripts.export_mathwidgets import ROOT, export


class StandaloneMathWidgets(unittest.TestCase):
    def test_export_contains_only_the_project_and_rebuilds_the_offline_course(self):
        with TemporaryDirectory() as tmp:
            project = export(Path(tmp) / "MathWidgets")
            files = {p.relative_to(project).as_posix() for p in project.rglob("*") if p.is_file()}
            self.assertEqual({name.split("/")[0] for name in files}, {
                ".github", ".gitignore", "LICENSE", "README.md", "scripts", "tests", "widgets",
            })
            self.assertEqual((project / "LICENSE").read_bytes(), (ROOT / "LICENSE").read_bytes())
            self.assertIn(".github/workflows/checks.yml", files)
            self.assertIn("tests/math-widgets.test.mjs", files)
            self.assertIn("widgets/_studio/lessons.json", files)
            self.assertNotIn("scripts/package_mathslides.py", files)
            self.assertFalse(any(name.endswith((".liquid", ".qmd", ".zip")) for name in files))
            self.assertNotIn("widgets/js-widgets.html", files)

            archive = export(Path(tmp) / "source.zip")
            with ZipFile(archive) as source:
                self.assertEqual(set(source.namelist()), {"MathWidgets/" + name for name in files})
                for name in files:
                    self.assertEqual(source.read("MathWidgets/" + name), (project / name).read_bytes(), name)

            subprocess.run([sys.executable, "-B", "scripts/package_widgets.py"], cwd=project, check=True)
            self.assertEqual((project / "widgets/scenes.html").read_bytes(), (ROOT / "widgets/scenes.html").read_bytes())
            with ZipFile(project / "widgets/math-widgets.zip") as standalone, ZipFile(ROOT / "widgets/math-widgets.zip") as site:
                self.assertEqual(standalone.namelist(), site.namelist())
                for name in site.namelist():
                    self.assertEqual(standalone.read(name), site.read(name), name)

    def test_export_never_replaces_a_directory_or_archive(self):
        with TemporaryDirectory() as tmp:
            archive = Path(tmp) / "existing.zip"
            archive.write_bytes(b"keep this")
            for path in (Path(tmp), archive):
                with self.assertRaises(FileExistsError):
                    export(path)
            self.assertEqual(archive.read_bytes(), b"keep this")

"""Rebuild the library, example gallery, lessons and slide kit."""

import argparse
from html import escape
import os
from pathlib import Path
import shutil
import subprocess

from package_widgets import ROOT, WIDGETS, build


def check_library(repository):
    """Compare against a local checkout without requiring GitHub access in CI."""
    # Each repository has its own build driver. Compare what authors actually use.
    common = {"LICENSE", "math-widgets.js", "math-widgets.d.ts", "mathjax-svg.js", "themes/calgary.css"}
    for directory in (repository, WIDGETS):
        common.update("src/" + p.name for p in (directory / "src").iterdir()
                      if p.suffix in {".mjs", ".mts"})
    for name in sorted(common):
        if (repository / name).read_bytes() != (WIDGETS / name).read_bytes():
            raise SystemExit(f"Library mismatch in widgets/{name}")
    for folder, target in (("gallery", "examples"), ("studio", "_studio/examples")):
        for source in (repository / "examples" / folder).iterdir():
            if source.suffix in {".js", ".css"} and source.read_bytes() != (WIDGETS / target / source.name).read_bytes():
                raise SystemExit(f"Example mismatch in widgets/{target}/{source.name}")
    if (repository / "examples/lessons/lessons.json").read_bytes() != (WIDGETS / "_studio/lessons.json").read_bytes():
        raise SystemExit("Lesson content differs from MathWidgets.")
    example = (repository / "README.md").read_text().partition("```html\n")[2].partition("\n```")[0]
    if not example or escape(example, quote=False) not in (WIDGETS / "reference.html").read_text():
        raise SystemExit("The README example and the API guide differ.")
    print(f"Verified {len(common)} library files, examples, lessons and the README example.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-library", type=Path, metavar="REPO",
                        help="Compare with a MathWidgets checkout without rebuilding.")
    options = parser.parse_args()
    if options.check_library:
        check_library(options.check_library)
        return

    esbuild = shutil.which(os.environ.get("ESBUILD", "esbuild"))
    if not esbuild:
        raise SystemExit("Install esbuild or set ESBUILD to the path to its executable.")

    # Use the same entry point, MIT notice and CSS embedding as the standalone library.
    subprocess.run(["node", "widgets/build.mjs"], cwd=ROOT, check=True)
    subprocess.run([
        esbuild, "widgets/authoring/three-cups.mjs", "--bundle", "--format=iife", "--target=es2022",
        "--loader:.css=text", "--outfile=widgets/examples/three-cups.js",
    ], cwd=ROOT, check=True)
    build()  # Local development files are excluded from the site.
    if (ROOT / "scripts/package_mathslides.py").is_file():
        from package_mathslides import build as build_slides
        build_slides()
        subprocess.run(["node", ROOT / "scripts/build_widget_course.mjs"], check=True)


if __name__ == "__main__":
    main()

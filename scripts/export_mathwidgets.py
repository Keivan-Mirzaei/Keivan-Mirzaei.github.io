"""Export a standalone MathWidgets source tree or ZIP without touching Git."""

import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

if __package__:
    from .package_widgets import (
        ROOT, SCRIPTS, STUDIO, STYLES, WIDGETS, build_studio, check_themes, gallery_files, portable_bytes, write_archive,
    )
else:
    from package_widgets import (
        ROOT, SCRIPTS, STUDIO, STYLES, WIDGETS, build_studio, check_themes, gallery_files, portable_bytes, write_archive,
    )


def project_files():
    """Share the gallery manifest and add only the files needed to develop it."""
    templates = ROOT / "docs/mathwidgets"
    files = {
        "README.md": templates / "README.md.in",
        "LICENSE": ROOT / "LICENSE",
        ".gitignore": templates / "gitignore",
        ".github/workflows/checks.yml": templates / "checks.yml",
    }
    gallery = gallery_files()
    files.update({"widgets/" + name: path for name, path in gallery.items()})
    files["widgets/scenes.html"] = WIDGETS / "scenes.html"
    for name in ("template.html", "standalone.html", "lessons.json", *STYLES, *SCRIPTS):
        files["widgets/_studio/" + name] = STUDIO / name
    for name in ("build_widget_themes.py", "build_widgets.py", "package_widgets.py"):
        files["scripts/" + name] = ROOT / "scripts" / name
    for path in (ROOT / "tests").glob("math-*.mjs"):
        files["tests/" + path.name] = path

    for path in files.values():
        if not path.is_file() or path.resolve() != path:
            raise ValueError(f"Expected a regular project file at {path}")
    check_themes()
    if files["widgets/scenes.html"].read_text() != build_studio(gallery):
        raise ValueError("Studio is out of date. Run python3 scripts/build_widgets.py first.")
    return files


def export(destination):
    destination = Path(destination).expanduser().absolute()
    if destination.exists() or destination.is_symlink():
        raise FileExistsError(f"Choose a new export path. {destination} already exists.")
    files = project_files()
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.suffix.lower() == ".zip":
        with destination.open("xb") as stream:
            write_archive(stream, {"MathWidgets/" + name: path for name, path in files.items()})
    else:
        with TemporaryDirectory(dir=destination.parent) as tmp:
            project = Path(tmp) / "MathWidgets"
            for name, source in files.items():
                target = project / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(portable_bytes(source))
            project.rename(destination)
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="A new project directory or a new .zip file")
    try:
        print(export(parser.parse_args().destination))
    except (OSError, ValueError) as error:
        parser.error(str(error))

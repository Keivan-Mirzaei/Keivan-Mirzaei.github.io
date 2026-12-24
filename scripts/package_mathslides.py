"""Package MathSlides talks and examples independently of the MathWidgets library."""

from pathlib import Path
from tempfile import TemporaryDirectory

if __package__:
    from .package_widgets import ROOT, WIDGETS, relative_files, write_archive
else:
    from package_widgets import ROOT, WIDGETS, relative_files, write_archive


WORKSHOP = ROOT / "presentations/write-a-talk"


def build():
    slides = {
        "README.md": ROOT / "docs/presentations/mathslides.md",
        "js-widgets.qmd": WIDGETS / "js-widgets.qmd",
    }
    for name in ("gaussian-kl.qmd", "one-step.qmd", "waves.qmd", "widgets.qmd", "widgets/fraction-strip.js"):
        slides[name] = WORKSHOP / name
    slides.update(relative_files(WORKSHOP, WORKSHOP.glob("_extensions/mathslides/*")))
    for pattern in ("examples/*.js", "examples/*.css"):
        slides.update(relative_files(WIDGETS, WIDGETS.glob(pattern)))
    with TemporaryDirectory(dir=WORKSHOP, prefix=".mathslides-") as tmp:
        archive = Path(tmp) / "mathslides.zip"
        write_archive(archive, slides)
        archive.replace(WORKSHOP / "mathslides.zip")


if __name__ == "__main__":
    build()

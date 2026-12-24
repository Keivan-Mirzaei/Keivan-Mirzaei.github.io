"""Check the offline Calgary theme or regenerate it with the library's own build."""

import argparse
import json
from pathlib import Path
import subprocess

WIDGETS = Path(__file__).resolve().parents[1] / "widgets"


def check_themes():
    """Require the embedded string to match the editable stylesheet exactly."""
    css = (WIDGETS / "themes/calgary.css").read_text(encoding="utf-8")
    module = WIDGETS / "src/theme-css.mjs"
    if "@import" in css.lower():
        raise SystemExit("Calgary must be self-contained for offline use.")
    if module.is_file():
        source = module.read_text(encoding="utf-8").partition("export default ")[2].strip()
        if source.endswith(";") and json.loads(source[:-1]) == css:
            return
    raise SystemExit("Calgary changed. Run python3 scripts/build_widgets.py to refresh the library and downloads.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the embedded stylesheet without rebuilding.")
    if parser.parse_args().check:
        check_themes()
    else:
        subprocess.run(["node", WIDGETS / "build.mjs"], check=True)

"""Pack predictor.html and src/ into a .zip to hand out. Python 3.8+ standard library only. Usage:

    python make_zip.py                          # dist/SalaryPredictor-YYYY-MM-DD.zip
    python make_zip.py --with-sources           # also data/, update_data.py and README.md
    python make_zip.py -o my.zip
    python make_zip.py --site _site             # public web copy in a folder, see below

dist/ is in .gitignore.

Real company rates are kept out of the repository in private/company_rates.csv (also gitignored) and are filled into the
archive only: its src/data.js, and data/ with sources.

--site DIR writes the public web copy (GitHub Pages) into DIR instead: predictor.html, the same page as index.html,
privacy.html, src/ and the service worker sw.js. It never adds company rates.
"""

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TOP = "SalaryPredictor"
PRIVATE_RATES = ROOT / "private" / "company_rates.csv"


def files(with_sources):
    yield ROOT / "predictor.html"
    yield from sorted(p for p in (ROOT / "src").rglob("*") if p.is_file())
    if with_sources:  # for people who want to rebuild src/data.js themselves
        yield from sorted(p for p in (ROOT / "data").rglob("*") if p.is_file())
        yield ROOT / "update_data.py"
        yield ROOT / "README.md"


def with_version(html, version):
    """Add ?v=<version> to the page's own scripts and styles. GitHub Pages lets browsers reuse a file for 10 minutes,
    so without it a page from a new release could run with scripts and styles of the previous one."""
    return re.sub(rb'((?:src|href)="src/[^"?]+\.(?:js|css))"', rb'\1?v=' + version.encode() + b'"', html)


def write_site(out):
    """The public web copy: no company rates."""
    if out.exists() and any(out.iterdir()):
        sys.exit(f"{out} must be empty or not exist.")
    content = {p.relative_to(ROOT).as_posix(): p.read_bytes() for p in files(False)}
    digest = hashlib.sha256()
    for rel, data in content.items():
        digest.update(rel.encode() + b"\0" + data)
    version = digest.hexdigest()[:12]
    cached = ["./", "index.html"] + [f"{rel}?v={version}" if rel.endswith((".js", ".css")) else rel for rel in content]
    content["predictor.html"] = content["index.html"] = with_version(content["predictor.html"], version)
    # linked from Google's sign-in screen
    content["privacy.html"] = with_version((ROOT / "privacy.html").read_bytes(), version)
    for rel, data in content.items():
        dest = out / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    # The service worker sits at the site root so it controls the whole site. It gets the file list to keep for
    # offline use and a version that changes with any file, so browsers pick up each release.
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    for line, value in (('const VERSION = "dev";', version), ('const FILES = ["./"];', cached)):
        if sw.count(line) != 1:
            sys.exit(f"sw.js must contain exactly one line {line!r}.")
        sw = sw.replace(line, f"{line.split('=')[0]}= {json.dumps(value)};")
    (out / "sw.js").write_text(sw, encoding="utf-8")
    print(f"Wrote {out}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--with-sources", action="store_true", help="also include data/, update_data.py and README.md")
    ap.add_argument("-o", "--output", help="archive path (default: dist/SalaryPredictor-YYYY-MM-DD.zip)")
    ap.add_argument("--site", metavar="DIR", help="write the public web copy into DIR instead of an archive")
    args = ap.parse_args()

    if args.site:
        return write_site(Path(args.site))
    out = Path(args.output) if args.output else ROOT / "dist" / f"{TOP}-{dt.date.today().isoformat()}.zip"
    out.parent.mkdir(parents=True, exist_ok=True)

    rates = PRIVATE_RATES.exists()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for p in files(args.with_sources):
            rel = p.relative_to(ROOT).as_posix()
            data = p.read_bytes()
            if rel == "src/data.js" and rates:
                import update_data  # next to this script, standard library only
                data = update_data.data_js_text(PRIVATE_RATES).encode("utf-8")
            elif rel == "data/company_rates.csv" and rates:
                data = PRIVATE_RATES.read_bytes()
            z.writestr(f"{TOP}/{rel}", data)

    print(f"Wrote {out}")
    print(f"Company rates: {'from private/company_rates.csv' if rates else 'as in the repository'}")


if __name__ == "__main__":
    main()

"""Pack predictor.html and src/ into a .zip to hand out. Python 3.8+ standard library only. Usage:

    python make_zip.py                          # dist/SalaryPredictor-YYYY-MM-DD.zip
    python make_zip.py --with-sources           # also data/, update_data.py and README.md
    python make_zip.py -o my.zip
    python make_zip.py --site _site             # public web copy in a folder, see below

dist/ is in .gitignore.

Values kept out of the repository go in private/ (also gitignored) and are filled into the archive only:
    private/company_rates.csv   real company rates: embedded in the archive's src/data.js (and data/ with sources)
    private/scheme.json         pay-scheme defaults for SAL_DEFAULTS, e.g. {"fixed": "0.5", "lower": "50", ...}

--site DIR writes the public web copy (GitHub Pages) into DIR instead: predictor.html, the same page as index.html,
privacy.html, src/ and the service worker sw.js, with SAL_DEFAULTS from private/scheme.json if it exists. It never adds company
rates.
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
PRIVATE_SCHEME = ROOT / "private" / "scheme.json"
SALARY_JS = "src/js/salary.js"
SCHEME_KEYS = ("fixed", "lower", "base", "upper", "yMin", "yMax", "mode")


def with_scheme(text):
    """salary.js with the SAL_DEFAULTS values from private/scheme.json."""
    scheme = json.loads(PRIVATE_SCHEME.read_text(encoding="utf-8"))
    bad = [k for k in scheme if k not in SCHEME_KEYS]
    if bad:
        sys.exit(f"{PRIVATE_SCHEME.name}: unknown keys {bad}; allowed: {', '.join(SCHEME_KEYS)}")
    rows = text.split("\n")
    at = [i for i, line in enumerate(rows) if line.startswith("const SAL_DEFAULTS = {")]
    if len(at) != 1:
        sys.exit(f"{SALARY_JS} must contain exactly one line starting with 'const SAL_DEFAULTS = {{'.")
    for k, v in scheme.items():
        rows[at[0]], n = re.subn(rf'\b{k}: "[^"]*"', lambda _: f"{k}: {json.dumps(str(v))}", rows[at[0]])
        if n != 1:
            sys.exit(f"{SALARY_JS}: SAL_DEFAULTS has no {k}.")
    return "\n".join(rows)


def files(with_sources):
    yield ROOT / "predictor.html"
    yield from sorted(p for p in (ROOT / "src").rglob("*") if p.is_file())
    if with_sources:  # for people who want to rebuild src/data.js themselves
        yield from sorted(p for p in (ROOT / "data").rglob("*") if p.is_file())
        yield ROOT / "update_data.py"
        yield ROOT / "README.md"


def write_site(out):
    """The public web copy: no company rates, only the pay-scheme defaults."""
    if out.exists() and any(out.iterdir()):
        sys.exit(f"{out} must be empty or not exist.")
    scheme = PRIVATE_SCHEME.exists()
    digest = hashlib.sha256()
    cached = ["./", "index.html"]
    for p in files(False):
        rel = p.relative_to(ROOT).as_posix()
        data = p.read_bytes()
        if rel == SALARY_JS and scheme:
            data = with_scheme(data.decode("utf-8")).encode("utf-8")
        dest = out / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        digest.update(rel.encode() + b"\0" + data)
        cached.append(rel)
    (out / "index.html").write_bytes((ROOT / "predictor.html").read_bytes())
    (out / "privacy.html").write_bytes((ROOT / "privacy.html").read_bytes())  # linked from Google's sign-in screen
    # The service worker sits at the site root so it controls the whole site. It gets the file list to keep for
    # offline use and a version that changes with any file, so browsers pick up each release.
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    for line, value in (('const VERSION = "dev";', digest.hexdigest()[:12]), ('const FILES = ["./"];', cached)):
        if sw.count(line) != 1:
            sys.exit(f"sw.js must contain exactly one line {line!r}.")
        sw = sw.replace(line, f"{line.split('=')[0]}= {json.dumps(value)};")
    (out / "sw.js").write_text(sw, encoding="utf-8")
    print(f"Wrote {out}")
    print(f"Pay-scheme defaults: {'from private/scheme.json' if scheme else 'as in the repository'}")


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

    rates, scheme = PRIVATE_RATES.exists(), PRIVATE_SCHEME.exists()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for p in files(args.with_sources):
            rel = p.relative_to(ROOT).as_posix()
            data = p.read_bytes()
            if rel == SALARY_JS and scheme:
                data = with_scheme(data.decode("utf-8")).encode("utf-8")
            elif rel == "src/data.js" and rates:
                import update_data  # next to this script, standard library only
                data = update_data.data_js_text(PRIVATE_RATES).encode("utf-8")
            elif rel == "data/company_rates.csv" and rates:
                data = PRIVATE_RATES.read_bytes()
            z.writestr(f"{TOP}/{rel}", data)

    print(f"Wrote {out}")
    print(f"Company rates: {'from private/company_rates.csv' if rates else 'as in the repository'}")
    print(f"Pay-scheme defaults: {'from private/scheme.json' if scheme else 'as in the repository'}")


if __name__ == "__main__":
    main()

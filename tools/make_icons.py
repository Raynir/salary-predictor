"""Draw the app icons into src/icons/: a rising chart line on the accent color. Standard library only.

    python tools/make_icons.py

Writes icon-192.png, icon-512.png (rounded, transparent corners), icon-maskable-512.png and apple-touch-icon.png
(full square; the phone applies its own mask) and favicon.svg. Replace them with your own images if you like.
"""

import math
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "icons"
BG = (0x2A, 0x78, 0xD6)  # --accent in src/styles.css
FG = (0xFF, 0xFF, 0xFF)
LINE = [(0.18, 0.74), (0.40, 0.52), (0.56, 0.62), (0.82, 0.30)]  # in the content box, y down
DOT = 0.085  # radius of the dot at the end of the line
WIDTH = 0.1  # stroke width


def png(path, size, pixels):
    rows = b"".join(b"\0" + bytes(pixels[y * size * 4:(y + 1) * size * 4]) for y in range(size))
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


def seg_dist(px, py, a, b):
    (ax, ay), (bx, by) = a, b
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def rounded_box_dist(px, py, size, radius):
    """Signed distance to a square of `size` with corner `radius` (negative inside)."""
    h = size / 2
    qx, qy = abs(px - h) - (h - radius), abs(py - h) - (h - radius)
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - radius


def draw(size, corner, inset):
    """corner: corner radius as a share of the size (0 = full square); inset: content box margin share."""
    pts = [((inset + x * (1 - 2 * inset)) * size, (inset + y * (1 - 2 * inset)) * size) for x, y in LINE]
    scale = (1 - 2 * inset) * size
    half, dot = WIDTH * scale / 2, DOT * scale
    out = bytearray()
    for y in range(size):
        for x in range(size):
            px, py = x + 0.5, y + 0.5
            bg = 1.0 if corner == 0 else max(0.0, min(1.0, 0.5 - rounded_box_dist(px, py, size, corner * size)))
            d = min(seg_dist(px, py, pts[i], pts[i + 1]) for i in range(len(pts) - 1))
            fg = max(0.0, min(1.0, half - d + 0.5))
            fg = max(fg, max(0.0, min(1.0, dot - math.hypot(px - pts[-1][0], py - pts[-1][1]) + 0.5)))
            fg *= bg
            out += bytes(round(BG[i] * (1 - fg) + FG[i] * fg) for i in range(3)) + bytes([round(255 * bg)])
    return out


def svg():
    pts = " ".join(f"{(0.16 + x * 0.68) * 64:.1f},{(0.16 + y * 0.68) * 64:.1f}" for x, y in LINE)
    ex, ey = ((0.16 + c * 0.68) * 64 for c in LINE[-1])
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
            f'<rect width="64" height="64" rx="14" fill="#2a78d6"/>'
            f'<polyline points="{pts}" fill="none" stroke="#fff" stroke-width="{WIDTH * 0.68 * 64:.1f}" '
            f'stroke-linecap="round" stroke-linejoin="round"/>'
            f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="{DOT * 0.68 * 64:.1f}" fill="#fff"/></svg>\n')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, size, corner, inset in (
        ("icon-192.png", 192, 0.22, 0.16),
        ("icon-512.png", 512, 0.22, 0.16),
        ("icon-maskable-512.png", 512, 0, 0.24),  # content inside the 80% safe zone
        ("apple-touch-icon.png", 180, 0, 0.18),
    ):
        png(OUT / name, size, draw(size, corner, inset))
        print("wrote", OUT / name)
    (OUT / "favicon.svg").write_text(svg(), encoding="utf-8")
    print("wrote", OUT / "favicon.svg")


if __name__ == "__main__":
    main()

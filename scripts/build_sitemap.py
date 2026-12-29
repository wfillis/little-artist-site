"""Writes src/sitemap.xml from the pictures linked on the home page.

The deploy workflow runs this, so a new picture is listed without a manual step.
"""
import re
import sys
from pathlib import Path

SITE = "https://littleartistgallery.com/"
SRC = Path(__file__).resolve().parent.parent / "src"


def build(html: str) -> str:
    pictures = list(dict.fromkeys(re.findall(r'href="(assets/art/picture-\d+\.jpg)"', html)))
    if not pictures:
        raise ValueError("no pictures found on the home page")
    missing = [p for p in pictures if not (SRC / p).is_file()]
    if missing:
        raise ValueError(f"linked pictures are missing: {missing}")
    images = "".join(f"\n    <image:image><image:loc>{SITE}{p}</image:loc></image:image>" for p in pictures)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
        ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
        f"  <url>\n    <loc>{SITE}</loc>{images}\n  </url>\n"
        f"  <url>\n    <loc>{SITE}signup.html</loc>\n  </url>\n"
        "</urlset>\n"
    )


if __name__ == "__main__":
    try:
        text = build((SRC / "index.html").read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        sys.exit(f"sitemap not built: {error}")
    (SRC / "sitemap.xml").write_text(text, encoding="utf-8")
    print(f"sitemap built: {text.count('<image:image>')} pictures")

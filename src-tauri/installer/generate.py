"""Draws the two bitmaps of the Windows installer (src-tauri/installer/*.bmp).

    python src-tauri/installer/generate.py

Needs Pillow and the Segoe UI fonts that come with Windows. NSIS wants 24-bit BMPs with no
transparency, so everything is flattened onto a solid background. Sizes are the ones Tauri documents:
header 150 x 57, sidebar 164 x 314. The wizard is drawn at 100% scale and Windows stretches it, so
the pictures are drawn at 3x and shrunk for smooth edges.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ICON = HERE.parent.parent / "assets" / "icon.png"
FONTS = Path("C:/Windows/Fonts")
SCALE = 3

DARK = (18, 18, 18)
SUN = (74, 22, 14)
RED = (179, 45, 28)
LIGHT = (240, 240, 240)
GREY = (184, 184, 184)
INK = (24, 24, 24)


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / name), size * SCALE)


def icon(size: int) -> Image.Image:
    return Image.open(ICON).convert("RGBA").resize((size * SCALE, size * SCALE), Image.LANCZOS)


def finish(image: Image.Image, size: tuple[int, int], path: Path) -> None:
    flat = image.resize(size, Image.LANCZOS).convert("RGB")
    flat.save(path, format="BMP")
    print(f"{path.name}: {flat.size[0]} x {flat.size[1]}")


def header() -> None:
    w, h = 150 * SCALE, 57 * SCALE
    image = Image.new("RGB", (w, h), (255, 255, 255))
    glyph = icon(38)
    image.paste(glyph, (14 * SCALE, (h - glyph.height) // 2), glyph)
    draw = ImageDraw.Draw(image)
    draw.text((58 * SCALE, h // 2), "KanaType", font=font("segoeuib.ttf", 17), fill=INK, anchor="lm")
    finish(image, (150, 57), HERE / "header.bmp")


def sidebar() -> None:
    w, h = 164 * SCALE, 314 * SCALE
    image = Image.new("RGB", (w, h), DARK)
    draw = ImageDraw.Draw(image)
    r = 86 * SCALE
    draw.ellipse((-r // 2, -r // 2, r + r // 2, r + r // 2), fill=SUN)
    glyph = icon(64)
    image.paste(glyph, (20 * SCALE, 28 * SCALE), glyph)
    draw.text((20 * SCALE, 112 * SCALE), "KanaType", font=font("segoeuib.ttf", 24), fill=LIGHT)
    lines = ["Learn kana and", "JLPT kanji, one", "character at a time."]
    for i, line in enumerate(lines):
        draw.text((20 * SCALE, (150 + i * 19) * SCALE), line, font=font("segoeui.ttf", 12), fill=GREY)
    for i, name in enumerate(("Windows", "Linux", "Android")):
        y = (232 + i * 26) * SCALE
        fill = RED if i == 0 else None
        draw.rectangle((20 * SCALE, y, 98 * SCALE, y + 20 * SCALE), fill=fill, outline=RED if i == 0 else LIGHT, width=SCALE)
        draw.text((59 * SCALE, y + 10 * SCALE), name, font=font("segoeuib.ttf", 11), fill=LIGHT, anchor="mm")
    finish(image, (164, 314), HERE / "sidebar.bmp")


if __name__ == "__main__":
    header()
    sidebar()

"""a grid collage of several pictures, and cutting one picture into equal tiles."""
from __future__ import annotations

import math
from dataclasses import dataclass

from PIL import Image, ImageOps

from .common import MAX_PIXELS, flatten, hex_to_rgb

RATIOS = {"1:1": (1, 1), "4:3": (4, 3), "3:4": (3, 4), "3:2": (3, 2), "2:3": (2, 3), "16:9": (16, 9), "9:16": (9, 16)}
MAX_IMAGES = 60
MAX_SIDE = 16000


@dataclass
class CollageOptions:
    columns: int = 0                 # 0 = pick a nice number
    cell_width: int = 600
    ratio: str = "1:1"
    fit: str = "cover"               # cover crops to fill the cell, contain shows the whole picture
    gap: int = 12
    margin: int = 12
    background: str = "#ffffff"
    transparent: bool = False
    fmt: str = "jpg"                 # jpg | png
    quality: int = 90

    @classmethod
    def from_dict(cls, raw: dict | None) -> "CollageOptions":
        raw = raw or {}
        options = cls()
        for key in ("columns", "cell_width", "gap", "margin", "quality"):
            setattr(options, key, int(round(float(raw.get(key, getattr(options, key))))))
        options.ratio, options.fit = str(raw.get("ratio", options.ratio)), str(raw.get("fit", options.fit))
        options.background, options.fmt = str(raw.get("background", options.background)), str(raw.get("fmt", options.fmt))
        options.transparent = bool(raw.get("transparent", options.transparent))
        if options.ratio not in RATIOS:
            raise ValueError("Unknown cell shape")
        if options.fit not in ("cover", "contain") or options.fmt not in ("jpg", "png"):
            raise ValueError("Unknown fit or format")
        options.columns = min(12, max(0, options.columns))
        options.cell_width = min(2000, max(60, options.cell_width))
        options.gap, options.margin = min(200, max(0, options.gap)), min(400, max(0, options.margin))
        options.quality = min(100, max(1, options.quality))
        hex_to_rgb(options.background)
        if options.transparent and options.fmt == "jpg":
            options.fmt = "png"  # jpg has no transparency
        return options


def make_collage(pictures: list[Image.Image], options: CollageOptions) -> Image.Image:
    if len(pictures) < 2:
        raise ValueError("Choose at least two pictures.")
    if len(pictures) > MAX_IMAGES:
        raise ValueError(f"A collage can have up to {MAX_IMAGES} pictures.")
    count = len(pictures)
    columns = options.columns or math.ceil(math.sqrt(count))
    columns = min(columns, count)
    rows = math.ceil(count / columns)
    ratio_w, ratio_h = RATIOS[options.ratio]
    cell_w = options.cell_width
    cell_h = max(1, round(cell_w * ratio_h / ratio_w))
    width = columns * cell_w + (columns - 1) * options.gap + 2 * options.margin
    height = rows * cell_h + (rows - 1) * options.gap + 2 * options.margin
    if max(width, height) > MAX_SIDE or width * height > MAX_PIXELS:
        raise ValueError("That collage would be too large. Use a smaller cell width or fewer columns.")
    colour = hex_to_rgb(options.background)
    sheet = Image.new("RGBA", (width, height), (0, 0, 0, 0) if options.transparent else colour + (255,))
    for index, picture in enumerate(pictures):
        row, column = divmod(index, columns)
        cell = picture.convert("RGBA")
        cell = ImageOps.fit(cell, (cell_w, cell_h), Image.LANCZOS) if options.fit == "cover" else ImageOps.contain(cell, (cell_w, cell_h), Image.LANCZOS)
        x = options.margin + column * (cell_w + options.gap) + (cell_w - cell.width) // 2
        y = options.margin + row * (cell_h + options.gap) + (cell_h - cell.height) // 2
        sheet.alpha_composite(cell, (x, y))
    return sheet if options.transparent else flatten(sheet, colour)


@dataclass
class SplitOptions:
    rows: int = 2
    columns: int = 2
    fmt: str = "png"                 # png | jpg | webp
    quality: int = 92

    @classmethod
    def from_dict(cls, raw: dict | None) -> "SplitOptions":
        raw = raw or {}
        options = cls()
        for key in ("rows", "columns", "quality"):
            setattr(options, key, int(round(float(raw.get(key, getattr(options, key))))))
        options.fmt = str(raw.get("fmt", options.fmt))
        if options.fmt not in ("png", "jpg", "webp"):
            raise ValueError("Format must be png, jpg or webp")
        options.rows, options.columns = min(20, max(1, options.rows)), min(20, max(1, options.columns))
        if options.rows * options.columns < 2:
            raise ValueError("Use at least 2 tiles.")
        options.quality = min(100, max(1, options.quality))
        return options


def split_sheet(picture: Image.Image, options: SplitOptions) -> list[tuple[str, Image.Image]]:
    """[(name without extension, tile)] left to right, top to bottom. edges are shared exactly, no pixel is lost."""
    width, height = picture.size
    if width < options.columns or height < options.rows:
        raise ValueError("The picture is too small for that many tiles.")
    tiles = []
    for row in range(options.rows):
        for column in range(options.columns):
            box = (column * width // options.columns, row * height // options.rows,
                   (column + 1) * width // options.columns, (row + 1) * height // options.rows)
            tiles.append((f"tile-r{row + 1}-c{column + 1}", picture.crop(box)))
    return tiles


# ---- free canvas: pictures placed by hand, positions as fractions of the canvas
MIN_ITEM = 0.03        # no picture can be smaller than 3% of the canvas on a side
MAX_ITEMS = 60


@dataclass
class CanvasItem:
    file: int                      # index into the uploaded pictures
    x: float                       # top-left, 0..1 of the canvas
    y: float
    w: float
    h: float
    fit: str = "cover"
    radius: float = 0.0            # 0..50 (% of the picture's shorter side; 50 = round)
    border: float = 0.0            # 0..0.03 of the canvas width, drawn inside the picture's box
    border_colour: str = "#ffffff"


@dataclass
class CanvasOptions:
    width: int = 1080
    height: int = 1080
    background: str = "#ffffff"
    transparent: bool = False
    fmt: str = "jpg"
    quality: int = 92
    items: list = None             # drawn in this order, so later ones sit on top

    @classmethod
    def from_dict(cls, raw: dict | None, picture_count: int) -> "CanvasOptions":
        raw = raw or {}
        options = cls()
        options.width, options.height = (min(8000, max(200, int(round(float(raw.get(key, 1080)))))) for key in ("width", "height"))
        options.quality = min(100, max(1, int(round(float(raw.get("quality", options.quality))))))
        options.background, options.fmt = str(raw.get("background", options.background)), str(raw.get("fmt", options.fmt))
        options.transparent = bool(raw.get("transparent", False))
        if options.fmt not in ("jpg", "png"):
            raise ValueError("Format must be jpg or png")
        if options.transparent:
            options.fmt = "png"
        hex_to_rgb(options.background)
        if options.width * options.height > MAX_PIXELS:
            raise ValueError("That canvas is too large.")
        listed = raw.get("items")
        if not isinstance(listed, list) or not 1 <= len(listed) <= MAX_ITEMS:
            raise ValueError(f"Place between 1 and {MAX_ITEMS} pictures on the canvas.")
        options.items = []
        for entry in listed:
            item = CanvasItem(file=int(entry["file"]), x=float(entry["x"]), y=float(entry["y"]), w=float(entry["w"]), h=float(entry["h"]),
                              fit=str(entry.get("fit", "cover")), radius=float(entry.get("radius", 0)), border=float(entry.get("border", 0)),
                              border_colour=str(entry.get("border_colour", "#ffffff")))
            if not 0 <= item.file < picture_count:
                raise ValueError("A placed picture is missing from the upload.")
            if item.fit not in ("cover", "contain"):
                raise ValueError("Unknown fit")
            hex_to_rgb(item.border_colour)
            item.w, item.h = min(1.0, max(MIN_ITEM, item.w)), min(1.0, max(MIN_ITEM, item.h))     # the rules: not too small, not bigger than the canvas
            item.x, item.y = min(1 - item.w, max(0.0, item.x)), min(1 - item.h, max(0.0, item.y))  # and always inside it
            item.radius, item.border = min(50.0, max(0.0, item.radius)), min(0.03, max(0.0, item.border))
            options.items.append(item)
        return options


def _rounded_mask(size: tuple[int, int], radius: float) -> Image.Image:
    """anti-aliased rounded rectangle, drawn 4x bigger and shrunk."""
    from PIL import ImageDraw
    scale = 4
    big = Image.new("L", (size[0] * scale, size[1] * scale), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, size[0] * scale - 1, size[1] * scale - 1), radius=radius * scale, fill=255)
    return big.resize(size, Image.LANCZOS)


def make_canvas(pictures: list[Image.Image], options: CanvasOptions) -> Image.Image:
    from PIL import ImageChops
    colour = hex_to_rgb(options.background)
    sheet = Image.new("RGBA", (options.width, options.height), (0, 0, 0, 0) if options.transparent else colour + (255,))
    for item in options.items:
        w, h = max(1, round(item.w * options.width)), max(1, round(item.h * options.height))
        x, y = round(item.x * options.width), round(item.y * options.height)
        border = round(item.border * options.width)
        border = min(border, (min(w, h) - 1) // 2)
        radius = item.radius / 100 * min(w, h)
        inner_w, inner_h = w - 2 * border, h - 2 * border
        picture = picture_fit(pictures[item.file], (inner_w, inner_h), item.fit)
        mask = _rounded_mask((inner_w, inner_h), max(0.0, radius - border))
        picture.putalpha(ImageChops.multiply(picture.getchannel("A"), mask))
        tile = Image.new("RGBA", (w, h), hex_to_rgb(item.border_colour) + (255,)) if border else Image.new("RGBA", (w, h), (0, 0, 0, 0))
        if border:
            tile.putalpha(_rounded_mask((w, h), radius))
        tile.alpha_composite(picture, (border, border))
        sheet.alpha_composite(tile, (x, y))
    return sheet if options.transparent else flatten(sheet, colour)


def picture_fit(picture: Image.Image, size: tuple[int, int], fit: str) -> Image.Image:
    """RGBA picture exactly `size`; contain leaves the spare area transparent."""
    cell = picture.convert("RGBA")
    if fit == "cover":
        return ImageOps.fit(cell, size, Image.LANCZOS)
    contained = ImageOps.contain(cell, size, Image.LANCZOS)
    holder = Image.new("RGBA", size, (0, 0, 0, 0))
    holder.alpha_composite(contained, ((size[0] - contained.width) // 2, (size[1] - contained.height) // 2))
    return holder

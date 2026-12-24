"""Generate PWA icons (192/512/180/maskable) for PP5 Mobile."""
import math
import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "icons")
os.makedirs(OUT, exist_ok=True)

S = 1024
A = (43, 92, 217)     # --accent #2b5cd9
B = (21, 53, 140)     # deep blue
W = (255, 255, 255)


def lerp(c1, c2, t):
    return tuple(int(round(c1[i] + (c2[i] - c1[i]) * t)) for i in range(3))


def base():
    img = Image.new("RGB", (S, S), A)
    px = img.load()
    for y in range(S):
        for x in range(S):
            t = (x * 0.45 + y * 0.55) / S
            px[x, y] = lerp(A, B, t)
    return img


def helix(img, alpha=52):
    """Two crossing sine strands with rungs, drawn behind the text."""
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    cy = S * 0.50
    amp = S * 0.23
    wl = S * 0.72
    n = 4  # half turns
    step = 4
    top, bot = [], []
    for x in range(0, S + step, step):
        ph = 2 * math.pi * x / wl
        top.append((x, cy - amp * math.sin(ph)))
        bot.append((x, cy + amp * math.sin(ph)))
    for pts in (top, bot):
        ld.line(pts, fill=W + (alpha,), width=26, joint="curve")
    for i in range(0, len(top), 26):
        x1, y1 = top[i]
        x2, y2 = bot[i]
        if abs(y1 - y2) > 34:
            ld.line([(x1, y1), (x2, y2)], fill=W + (int(alpha * 0.8),), width=16)
    return Image.alpha_composite(img, layer)


def with_text(img, scale=1.0, sub=True):
    d = ImageDraw.Draw(img)
    font_path = r"C:\Windows\Fonts\arialbd.ttf"
    if not os.path.exists(font_path):
        font_path = r"C:\Windows\Fonts\segoeuib.ttf"
    f1 = ImageFont.truetype(font_path, int(360 * scale))
    txt = "PP5"
    bb = d.textbbox((0, 0), txt, font=f1)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    x = (S - tw) / 2 - bb[0]
    y = S * 0.445 - th / 2 - bb[1] - (26 * scale if sub else 0)
    d.text((x, y), txt, font=f1, fill=W + (255,))
    # accent underline + MOBILE caption
    lw = int(tw * 0.62)
    lx = (S - lw) / 2
    ly = y + bb[3] + int(36 * scale)
    d.rounded_rectangle([lx, ly, lx + lw, ly + int(20 * scale)], radius=int(10 * scale), fill=(255, 255, 255, 220))
    if sub:
        f2 = ImageFont.truetype(font_path, int(74 * scale))
        cap = "M O B I L E"
        cb = d.textbbox((0, 0), cap, font=f2)
        cw = cb[2] - cb[0]
        d.text(((S - cw) / 2 - cb[0], ly + int(62 * scale)), cap, font=f2, fill=(255, 255, 255, 205))
    return img


def make(scale=1.0, sub=True):
    img = helix(base().convert("RGBA"))
    return with_text(img, scale, sub)


def save(img, name, size):
    img.convert("RGB").resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)
    print("saved", name, size)


full = make(1.0, True)
save(full, "icon-512.png", 512)
save(full, "icon-192.png", 192)
save(full, "icon-180.png", 180)
mask = make(0.78, True)
save(mask, "icon-512-maskable.png", 512)

#!/usr/bin/env python3
"""tools/make_icons.py — draws the app icon (Somchai's head on a purple-to-pink tile) and writes the PNGs in icons/.
Run from the repo root:  python3 tools/make_icons.py      (needs Pillow; the PNGs are committed, the game never runs this)

  icon-192.png / icon-512.png     rounded square, transparent corners          (manifest, purpose "any")
  maskable-192.png / -512.png     full-bleed square, the head inside the safe zone (manifest, purpose "maskable")
  apple-touch-icon.png (180)      full-bleed square, no transparency
  favicon-32.png                  the browser tab
"""
import os
from PIL import Image, ImageDraw, ImageFilter

S = 1024  # drawn large, scaled down
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(len(a)))


def background():
    """deep purple (top left) to hot pink (bottom right), with a soft glow low in the middle"""
    top, bot = (0x2a, 0x0f, 0x3e), (0xff, 0x2e, 0x88)
    g = Image.new('RGB', (256, 256))
    px = g.load()
    for y in range(256):
        for x in range(256):
            t = (x * 0.32 + y * 0.68) / 255
            t = min(1.0, t * 1.18)
            t = t * t * (3 - 2 * t) * 0.6 + t * 0.4
            px[x, y] = lerp(top, bot, t)
    g = g.resize((S, S), Image.BICUBIC).convert('RGBA')
    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse((S * 0.1, S * 0.42, S * 0.9, S * 1.2), fill=(255, 110, 180, 60))
    g.alpha_composite(glow.filter(ImageFilter.GaussianBlur(S * 0.09)))
    # faint speed streaks behind the head
    st = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(st)
    for y, x0, x1, a in ((0.2, 0.02, 0.3, 70), (0.29, 0.0, 0.2, 50), (0.74, 0.74, 1.0, 60), (0.83, 0.8, 0.98, 45)):
        d.rounded_rectangle((S * x0, S * y, S * x1, S * (y + 0.018)), radius=S * 0.009, fill=(25, 227, 255, a))
    g.alpha_composite(st.filter(ImageFilter.GaussianBlur(S * 0.004)))
    return g


def head(k=1.0):
    """Somchai: shaved head, sunglasses with a pink streak (left lens) and a cyan one (right), gold bridge,
    moustache, smirk, gold chain. Drawn on a transparent layer, centred, `k` = scale about the centre."""
    L = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(L)
    P = lambda x, y: (S * (0.5 + (x - 0.5) * k), S * (0.5 + (y - 0.5) * k))
    box = lambda x0, y0, x1, y1: (*P(x0, y0), *P(x1, y1))
    W = lambda w: max(1, int(S * w * k))
    skin, shade, dark, line = (0xc6, 0x86, 0x52), (0xa8, 0x6a, 0x3c), (0x8a, 0x52, 0x2c), (0x3a, 0x1c, 0x10)
    gold, gold_d, gold_l = (0xff, 0xcf, 0x3a), (0xc8, 0x8a, 0x12), (0xff, 0xf0, 0xa8)

    # soft shadow under everything
    sh = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse(box(0.2, 0.17, 0.82, 0.93), fill=(30, 6, 40, 70))
    L.alpha_composite(sh.filter(ImageFilter.GaussianBlur(S * 0.03)))
    d = ImageDraw.Draw(L)

    # neck + shirt collar, then the gold chain along the bottom
    d.polygon([P(0.38, 0.7), P(0.62, 0.7), P(0.66, 0.9), P(0.34, 0.9)], fill=shade)
    d.pieslice(box(0.14, 0.8, 0.86, 1.22), 180, 360, fill=(0x1a, 0x0c, 0x2a))
    d.polygon([P(0.36, 0.82), P(0.5, 0.97), P(0.64, 0.82), P(0.6, 0.8), P(0.5, 0.9), P(0.4, 0.8)], fill=shade)
    for i in range(11):  # chain links on a shallow arc
        t = i / 10
        x = 0.33 + 0.34 * t
        y = 0.845 + 0.075 * (1 - (2 * t - 1) ** 2)
        d.ellipse(box(x - 0.024, y - 0.019, x + 0.024, y + 0.019), fill=gold_d)
        d.ellipse(box(x - 0.018, y - 0.014, x + 0.018, y + 0.014), fill=gold)
        d.ellipse(box(x - 0.012, y - 0.012, x - 0.002, y - 0.003), fill=gold_l)
    d.rounded_rectangle(box(0.468, 0.915, 0.532, 0.985), radius=W(0.012), fill=gold_d)  # the amulet
    d.rounded_rectangle(box(0.476, 0.922, 0.524, 0.978), radius=W(0.009), fill=gold)

    # ears
    for sx in (-1, 1):
        d.ellipse(box(0.5 + sx * 0.27 - 0.045, 0.44, 0.5 + sx * 0.27 + 0.045, 0.6), fill=shade)
        d.ellipse(box(0.5 + sx * 0.268 - 0.022, 0.475, 0.5 + sx * 0.268 + 0.022, 0.565), fill=dark)
    # the head: a broad shaved dome over a heavy jaw
    d.ellipse(box(0.235, 0.13, 0.765, 0.72), fill=skin)
    d.rounded_rectangle(box(0.262, 0.4, 0.738, 0.8), radius=W(0.17), fill=skin)
    # shading down the right side and under the jaw, stubble shadow on the scalp
    m = Image.new('L', (S, S), 0)
    md = ImageDraw.Draw(m)
    md.ellipse(box(0.235, 0.13, 0.765, 0.72), fill=255)
    md.rounded_rectangle(box(0.262, 0.4, 0.738, 0.8), radius=W(0.17), fill=255)
    sd = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    s2 = ImageDraw.Draw(sd)
    s2.ellipse(box(0.56, 0.1, 0.95, 0.9), fill=(*dark, 150))
    s2.ellipse(box(0.25, 0.7, 0.75, 0.9), fill=(*dark, 120))
    s2.ellipse(box(0.22, 0.08, 0.78, 0.34), fill=(0x6a, 0x40, 0x2a, 70))
    sd = sd.filter(ImageFilter.GaussianBlur(S * 0.035 * k))
    # the highlight on the shaved head (upper left), a smaller one on the cheek
    hl = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    h2 = ImageDraw.Draw(hl)
    h2.ellipse(box(0.31, 0.165, 0.5, 0.29), fill=(255, 236, 200, 215))
    h2.ellipse(box(0.29, 0.56, 0.37, 0.64), fill=(255, 220, 180, 90))
    h2.ellipse(box(0.6, 0.2, 0.7, 0.27), fill=(255, 140, 200, 80))  # a touch of the neon behind him
    hl = hl.filter(ImageFilter.GaussianBlur(S * 0.022 * k))
    both = Image.alpha_composite(sd, hl)
    both.putalpha(Image.composite(both.getchannel('A'), Image.new('L', (S, S), 0), m))
    L.alpha_composite(both)
    d = ImageDraw.Draw(L)

    # eyebrows over the glasses
    d.line([P(0.29, 0.405), P(0.36, 0.375), P(0.455, 0.39)], fill=line, width=W(0.02), joint='curve')
    d.line([P(0.545, 0.385), P(0.64, 0.36), P(0.71, 0.385)], fill=line, width=W(0.02), joint='curve')
    # sunglasses: two black lenses, gold bridge and gold arms
    black = (0x0a, 0x08, 0x12)
    d.line([P(0.25, 0.455), P(0.3, 0.45)], fill=gold_d, width=W(0.018))
    d.line([P(0.7, 0.45), P(0.75, 0.455)], fill=gold_d, width=W(0.018))
    for x0, x1 in ((0.275, 0.478), (0.522, 0.725)):
        d.rounded_rectangle(box(x0, 0.415, x1, 0.56), radius=W(0.05), fill=black)
        d.rounded_rectangle(box(x0, 0.415, x1, 0.47), radius=W(0.025), fill=black)
    d.rounded_rectangle(box(0.468, 0.428, 0.532, 0.462), radius=W(0.012), fill=gold_d)
    d.rounded_rectangle(box(0.47, 0.431, 0.53, 0.452), radius=W(0.01), fill=gold)
    # the streaks: pink across the left lens, cyan across the right, each clipped to its lens
    for (x0, x1), col in (((0.275, 0.478), (255, 46, 136)), ((0.522, 0.725), (25, 227, 255))):
        lm = Image.new('L', (S, S), 0)
        ImageDraw.Draw(lm).rounded_rectangle(box(x0 + 0.012, 0.427, x1 - 0.012, 0.548), radius=W(0.04), fill=255)
        stl = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        q = ImageDraw.Draw(stl)
        q.polygon([P(x0 + 0.02, 0.56), P(x0 + 0.075, 0.56), P(x0 + 0.15, 0.41), P(x0 + 0.095, 0.41)], fill=(*col, 235))
        q.polygon([P(x0 + 0.105, 0.56), P(x0 + 0.128, 0.56), P(x0 + 0.203, 0.41), P(x0 + 0.18, 0.41)], fill=(*col, 150))
        g2 = stl.filter(ImageFilter.GaussianBlur(S * 0.012 * k))
        for layer in (g2, stl):
            layer.putalpha(Image.composite(layer.getchannel('A'), Image.new('L', (S, S), 0), lm))
            L.alpha_composite(layer)
    d = ImageDraw.Draw(L)
    # nose
    d.line([P(0.5, 0.56), P(0.488, 0.615)], fill=dark, width=W(0.014))
    d.arc(box(0.455, 0.585, 0.545, 0.645), 20, 160, fill=dark, width=W(0.014))
    # moustache: thick, drooping at the ends
    ms = (0x1c, 0x12, 0x10)
    d.polygon([P(0.5, 0.648), P(0.42, 0.652), P(0.365, 0.675), P(0.338, 0.725), P(0.375, 0.71), P(0.43, 0.695), P(0.5, 0.688),
               P(0.57, 0.695), P(0.625, 0.71), P(0.662, 0.725), P(0.635, 0.675), P(0.58, 0.652)], fill=ms)
    # the smirk: a line pulled up on his left (our right), a dimple at the end
    d.line([P(0.43, 0.735), P(0.5, 0.748), P(0.565, 0.738), P(0.605, 0.712)], fill=line, width=W(0.016), joint='curve')
    d.line([P(0.6, 0.698), P(0.618, 0.722)], fill=line, width=W(0.012))
    d.line([P(0.46, 0.772), P(0.53, 0.776)], fill=shade, width=W(0.012))
    return L


def rounded(img, r):
    m = Image.new('L', img.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, img.size[0] - 1, img.size[1] - 1), radius=int(img.size[0] * r), fill=255)
    out = img.copy()
    out.putalpha(m)
    return out


def rim(img, r):
    """a thin light edge inside the rounded tile"""
    e = Image.new('RGBA', img.size, (0, 0, 0, 0))
    w = int(S * 0.012)
    ImageDraw.Draw(e).rounded_rectangle((w // 2, w // 2, S - 1 - w // 2, S - 1 - w // 2), radius=int(S * r) - w // 2, outline=(255, 190, 225, 110), width=w)
    out = img.copy()
    out.alpha_composite(e)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    bg = background()
    full = bg.copy(); full.alpha_composite(head(1.0))          # the head fills the tile
    safe = bg.copy(); safe.alpha_composite(head(0.8))          # maskable: everything inside the middle 80 %
    tile = rounded(rim(full, 0.22), 0.22)
    save = lambda im, name, n: im.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, name))
    save(tile, 'icon-512.png', 512)
    save(tile, 'icon-192.png', 192)
    save(safe.convert('RGB'), 'maskable-512.png', 512)
    save(safe.convert('RGB'), 'maskable-192.png', 192)
    save(full.convert('RGB'), 'apple-touch-icon.png', 180)
    save(tile, 'favicon-32.png', 32)
    print('icons written to', os.path.normpath(OUT))


if __name__ == '__main__':
    main()

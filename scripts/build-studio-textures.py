"""Derive flat, web-sized 3D textures from the catalogue artwork.

Reads assets/finishes (never modified) and writes assets/studio/*.webp:
floors/ceilings are squared up, doors and panels are cropped to their face.
Run: python3 scripts/build-studio-textures.py
"""
import json, re
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'assets/finishes', ROOT / 'assets/studio'
RNG = np.random.default_rng(7)

# Same measured trapezoids the 2D cabin preview uses.
module = (ROOT / 'assets/cabin-preview.mjs').read_text(encoding='utf8')
PLANES = {k: json.loads(v) for k, v in re.findall(r"'(CD-\d+)': (\[\[.*?\]\]),", module)}
DOORS = {  # opening of the two leaves: left, top, right, bottom in source pixels
    'ld-glass': (224, 52, 822, 1428), 'ld-standard': (226, 152, 798, 1502),
    'sd-005': (222, 232, 810, 1420), 'sd-006': (212, 208, 820, 1434), 'sd-007': (236, 184, 804, 1444),
    'sd-008': (228, 190, 810, 1360), 'sd-101': (246, 268, 804, 1390), 'sd-102': (242, 300, 798, 1348),
    'sd-103': (178, 282, 780, 1430), 'sd-104': (238, 284, 810, 1386),
}
PANELS = {'cop-01': ('cop', (232, 50, 537, 1996)), 'cop-02': ('cop', (232, 40, 498, 2130)),
          'hb-01': ('hall-buttons', (202, 54, 524, 2100)), 'hb-02': ('hall-buttons', (124, 184, 594, 2040))}

def save(array, path, quality=86):
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(array, 0, 255).astype('uint8')).save(path, 'WEBP', quality=quality, method=6)

def coefficients(quad, size):
    """PIL perspective coefficients: output square -> source quad (tl, tr, br, bl)."""
    square = [(0, 0), (size, 0), (size, size), (0, size)]
    rows, rhs = [], []
    for (u, v), (x, y) in zip(square, quad):
        rows += [[u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]]; rhs += [x, y]
    return np.linalg.solve(np.array(rows, float), np.array(rhs, float))

def white_marble(h, w):
    noise = Image.fromarray((RNG.random((h // 40 + 2, w // 10 + 2)) * 255).astype('uint8')).resize((w, h), Image.BICUBIC)
    vein = np.abs(np.asarray(noise, float) / 255 - .5) * 2
    return 236 - 26 * np.exp(-(vein * 9) ** 2)[..., None] * np.array([1, .98, .94])

def floors():
    for f in sorted((SRC / 'floors').glob('*.png')):
        im = Image.open(f).convert('RGBA')
        if f.stem.startswith('mg-'):  # plain stone: central sample, tiled at runtime
            w, h = im.size
            im = im.convert('RGB').crop((14, 8, w - 14, h - 8)).resize((768, 496), Image.LANCZOS)
            save(np.asarray(im.filter(ImageFilter.UnsharpMask(2.2, 90, 2)), float), OUT / f'floors/{f.stem}.webp', 82); continue
        alpha = np.asarray(im.getchannel('A')) > 128
        rows, cols = np.where(alpha.mean(1) > .04)[0], np.where(alpha.mean(0) > .04)[0]
        im = im.crop((cols[0] + 1, rows[0] + 1, cols[-1], rows[-1])).resize((1024, 1024), Image.LANCZOS)
        a = np.asarray(im, float); solid = np.clip((a[..., 3:] - 60) / 150, 0, 1)
        # Background removal ate the white marble; put white marble back in the gaps.
        rgb = Image.fromarray((a[..., :3] * solid + white_marble(1024, 1024) * (1 - solid)).clip(0, 255).astype('uint8'))
        rgb = np.asarray(rgb.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.UnsharpMask(5, 130, 2)), float)
        grain = np.asarray(Image.fromarray((RNG.random((512, 512)) * 255).astype('uint8')).resize((1024, 1024), Image.BICUBIC), float)
        save(rgb + (grain[..., None] - 127) * .07, OUT / f'floors/{f.stem}.webp')

def ceilings():
    for code, quad in PLANES.items():
        im = Image.open(SRC / f'ceilings/{code.lower()}.png').convert('RGBA')
        base = Image.new('RGBA', im.size, (60, 60, 64, 255)); base.alpha_composite(im)
        k = 6; big = base.convert('RGB').resize((im.width * k, im.height * k), Image.LANCZOS)
        flat = big.transform((1024, 1024), Image.PERSPECTIVE, coefficients([(x * k, y * k) for x, y in quad], 1024), Image.BICUBIC)
        rgb = np.asarray(flat, float); lum = rgb.mean(2) / 255
        light = np.clip((lum - .66) / .14, 0, 1); light = light * light * (3 - 2 * light)
        dark = np.asarray(flat.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(3)), float)
        save(dark * (1 - light[..., None]) + 250 * light[..., None], OUT / f'ceilings/{code.lower()}.webp')
        save(light * 255, OUT / f'ceilings/{code.lower()}-light.webp', 80)

def faces():
    for name, box in DOORS.items():
        im = Image.open(SRC / f'landing-doors/{name}.png').convert('RGB').crop(box)
        save(np.asarray(im.resize((768, 1536), Image.LANCZOS), float), OUT / f'doors/{name}.webp', 84)
    for name, (folder, box) in PANELS.items():
        im = Image.open(SRC / f'{folder}/{name}.png').convert('RGB').crop(box)
        save(np.asarray(im.resize((round(1400 * im.width / im.height), 1400), Image.LANCZOS), float), OUT / f'panels/{name}.webp', 86)

def thumbs():
    def one(source, name, box=None, height=150):
        im = Image.open(source).convert('RGBA'); im = im.crop(box) if box else im.crop(im.getchannel('A').getbbox())
        white = Image.new('RGBA', im.size, 'white'); white.alpha_composite(im); white = white.convert('RGB')
        white.thumbnail((240, height), Image.LANCZOS); path = OUT / f'thumbs/{name}.webp'
        path.parent.mkdir(parents=True, exist_ok=True); white.save(path, 'WEBP', quality=80, method=6)
    for f in (ROOT / 'assets/decorations').glob('*.webp'): one(f, f.stem, height=190)
    for f in (OUT / 'floors').glob('*.webp'): one(f, f.stem)
    for f in (SRC / 'ceilings').glob('*.png'): one(f, f.stem)
    for f in (SRC / 'handrails-v2').glob('*.png'): one(f, f.stem.replace('-straight-v2', ''))
    for name in DOORS: one(SRC / f'landing-doors/{name}.png', name)
    for name in PANELS: one(OUT / f'panels/{name}.webp', name)

if __name__ == '__main__':
    floors(); ceilings(); faces(); thumbs()
    files = list(OUT.rglob('*.webp')); print(len(files), 'textures', sum(f.stat().st_size for f in files) // 1024, 'KB')

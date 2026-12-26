"""Stone, wood and wall pictures for the 3D cabins: writes assets/studio/stone/*.webp.

Run: python scripts/stones.py [names...]     (needs numpy and opencv-python-headless)

Stones are drawn from periodic noise, so they tile without a seam. The decorative panels are cut from this
collection's own product photographs (assets/decorations), straightened, with the lamp light evened out.
Sizes in metres are listed in assets/cabin-designs.mjs. They follow the pictures by eye and are not samples.
"""
import sys
from multiprocessing import Pool
from pathlib import Path
import cv2, numpy as np

ROOT = Path(__file__).resolve().parents[1]; OUT, PHOTO = ROOT / 'assets/studio/stone', ROOT / 'assets/decorations'
N = 1024
FX, FY = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N)

def noise(seed, scale, slope=2.2, stretch=1, angle=0):
    """Periodic noise with mean 0 and deviation 1. `scale`: features across the picture; stretched along `angle` degrees."""
    a = np.radians(angle); u, v = FX * np.cos(a) + FY * np.sin(a), -FX * np.sin(a) + FY * np.cos(a); f = np.hypot(u * stretch, v) / scale
    w = np.fft.fft2(np.random.default_rng(seed).normal(size=(N, N))) / (1 + f ** 2) ** (slope / 2 + .5); w[0, 0] = 0
    n = np.fft.ifft2(w).real; return ((n - n.mean()) / n.std()).astype('f4')

def warp(img, dx, dy, px):
    y, x = np.mgrid[0:N, 0:N].astype('f4'); return cv2.remap(img, (x + dx * px) % N, (y + dy * px) % N, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)

def veins(seed, scale, width, angle=40, stretch=2.2, bend=40, broken=.6, slope=4.5):
    """Long lines along the zero crossings of a smooth noise, wandering a little and fading in and out. 0..1"""
    n = warp(noise(seed, scale, slope, stretch, angle), noise(seed + 1, 3, 4.5), noise(seed + 2, 3, 4.5), bend); n = warp(n, noise(seed + 3, 16, 3.6), noise(seed + 4, 16, 3.6), 5)
    gy, gx = np.gradient(n); d = np.abs(n) / (np.hypot(gx, gy) + 2e-3)  # distance to the line in pixels
    show = np.clip(noise(seed + 5, 4, 3) * .8 + 1 - broken, 0, 1); w = width * (.25 + show * (.8 + .35 * noise(seed + 6, 14, 3))).clip(.2); return np.exp(-(d / w) ** 1.6) * show

def runs(seed, u, v, width, bend=.16, broken=.4):
    """A few veins that cross the whole slab: lines of the direction (u, v), whole numbers so that they meet at the edges. 0..1"""
    y, x = np.mgrid[0:N, 0:N].astype('f4') / N; n = u * x + v * y + bend * noise(seed, 2.2, 4) + bend * .28 * noise(seed + 1, 7, 3.2) + bend * .05 * noise(seed + 2, 40, 2.4)
    off = np.abs(n - np.round(n)); gy, gx = np.gradient(np.sin(2 * np.pi * n) / (2 * np.pi)); d = off / (np.hypot(gx, gy) + 4e-4)
    show = np.clip(noise(seed + 3, 4, 3) * .7 + 1.15 - broken, 0, 1); w = width * (.3 + show * (.8 + .4 * noise(seed + 4, 9, 3))).clip(.18); return np.exp(-(d / w) ** 1.5) * show

rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], 'f4')
mix = lambda a, b, k: a + (b - a) * np.clip(k, 0, 1)[..., None]
flat = lambda h: np.broadcast_to(rgb(h), (N, N, 3)).astype('f4')
def ramp(n, stops):
    out = np.zeros((N, N, 3), 'f4'); at = [s[0] for s in stops]; cols = np.array([rgb(s[1]) for s in stops])
    for k in range(3): out[..., k] = np.interp(n, at, cols[:, k])
    return out

def carrara():
    c = ramp(noise(1, 7, 2.4, 1.6, 40), [(-2, '#dcdcda'), (0, '#eeeeec'), (2, '#f8f8f6')])
    c = mix(c, rgb('#b9bbbd'), cv2.GaussianBlur(veins(10, 9, 9, 38, 2.4, 60, .45), (0, 0), 6) * .45)
    for s, scale, w, k in ((10, 9, 2.0, .34), (20, 14, 1.2, .26), (30, 22, .8, .2)): c = mix(c, rgb('#85898d'), veins(s, scale, w, 38, 2.4, 60, .5) * k)
    return c
def statuario():
    c = ramp(noise(2, 5, 2.6, 1.6, 35), [(-2, '#e4e4e4'), (0, '#f2f2f1'), (2, '#fafaf9')]); bold = runs(47, 1, 2, 9)
    c = mix(c, rgb('#c4c6c9'), cv2.GaussianBlur(runs(47, 1, 2, 30), (0, 0), 9) * .62); c = mix(c, rgb('#8d9196'), bold * (.62 + .2 * noise(48, 30))); c = mix(c, rgb('#6d7278'), runs(47, 1, 2, 2) * .5)
    c = mix(c, rgb('#9da1a6'), runs(57, 2, 3, 2.2, .2, .55) * .6); return mix(c, rgb('#b2b5b9'), runs(67, -1, 3, 1.6, .22, .8) * .6)
def pale():
    c = ramp(noise(3, 5, 2.6, 1.4, 40), [(-2, '#e5e3e0'), (0, '#efeeeb'), (2, '#f7f6f4')]); c = mix(c, rgb('#c3c0bb'), cv2.GaussianBlur(veins(61, 5, 7, 34, 2.8, 70, .55), (0, 0), 3) * .6)
    return mix(c, rgb('#b3b0ab'), veins(61, 5, 1.6, 34, 2.8, 70, .55) * .7 + veins(66, 11, 1, 34, 2.4, 60, .75) * .5)
def nero():
    c = ramp(noise(4, 14, 1.8), [(-2, '#0b0b0c'), (0, '#141415'), (2, '#232324')]); return mix(c, rgb('#b9b6b0'), veins(71, 7, 1.7, 30, 1.5, 70, .8) * .8 + veins(76, 14, 1, 120, 1.3, 60, .95) * .6)
def verde():
    c = ramp(noise(5, 12, 1.7) + .4 * noise(6, 40, 1.4), [(-2, '#0a1411'), (0, '#14231d'), (1.6, '#263c33'), (2.6, '#3b544a')]); patch = np.clip(noise(7, 9, 2.2) - 1.25, 0, 1)
    c = mix(c, rgb('#8fa69b'), patch * .5); return mix(c, rgb('#c9d3cd'), veins(81, 10, 2.6, 25, 1.4, 80, .5) * .9 + veins(86, 18, 1, 100, 1.2, 60, .85) * .6)
def forest():
    c = ramp(noise(8, 12, 1.7) + .4 * noise(9, 40, 1.4), [(-2, '#0f1513'), (0, '#1b2622'), (2, '#2f3d37')]); return mix(c, rgb('#86a398'), veins(91, 11, 1.1, 30, 1.5, 70, .75) * .75 + veins(96, 20, .8, 110, 1.2, 50, .85) * .5)
def brown():
    c = ramp(noise(11, 11, 1.8) + .5 * noise(12, 44, 1.4), [(-2.2, '#241510'), (0, '#3d271c'), (2, '#5d4030')]); return mix(c, rgb('#b99a7c'), veins(101, 10, 1.2, 30, 1.3, 70, .75) * .7 + veins(106, 22, .8, 100, 1.2, 50, .85) * .5)
def chestnut():
    c = ramp(noise(11, 11, 1.8) + .5 * noise(12, 44, 1.4), [(-2.2, '#5a2f17'), (0, '#874b27'), (2, '#a9683a')]); return mix(c, rgb('#dca36e'), veins(101, 10, 1.3, 30, 1.3, 70, .75) * .8 + veins(106, 22, .8, 100, 1.2, 50, .85) * .5)
def cream():
    c = ramp(noise(13, 8, 1.6) + .35 * noise(14, 60, 1.2), [(-2.4, '#dccdb2'), (0, '#ebdfc8'), (2.2, '#f5ecda')]); return mix(c, rgb('#c5ae8a'), veins(111, 14, .9, 30, 1.2, 60, .85) * .45)
def ivory():
    c = ramp(noise(15, 8, 1.6) + .35 * noise(16, 60, 1.2), [(-2.4, '#d2cabd'), (0, '#e2dbcf'), (2.2, '#eee9df')]); return mix(c, rgb('#b5a893'), veins(116, 12, 1, 30, 1.2, 60, .8) * .5)
def amber():
    n = noise(17, 5, 1.9, 5, 4) + .5 * noise(18, 20, 1.6, 6, 3); c = ramp(n, [(-2.4, '#e2a660'), (0, '#f0c688'), (2.2, '#f9dfb0')]); return mix(c, rgb('#fbe5b8'), veins(121, 9, 2, 5, 3.4, 40, .7, 2.4) * .45)
def onyx():
    c = ramp(noise(19, 5, 1.8), [(-2.2, '#a45c17'), (0, '#c47d2b'), (2.2, '#dca050')]); return mix(c, rgb('#f6d294'), veins(131, 7, 1.7, 30, 1.2, 90, .55) * .75 + veins(136, 14, 1, 120, 1.2, 60, .8) * .55)
def rosso():
    c = ramp(noise(20, 12, 1.6) + .5 * noise(21, 50, 1.3), [(-2.2, '#9c4a22'), (0, '#c2703d'), (2.2, '#db9561')]); return mix(c, rgb('#eebd90'), veins(141, 13, 1.4, 30, 1.2, 60, .7) * .6)
def grey():
    n = noise(22, 16, 1.5, 3.2, 35) + .7 * noise(23, 55, 1.3, 4, 38); c = ramp(n, [(-2.8, '#827e7a'), (0, '#96928e'), (2.8, '#aca8a3')]); return mix(c, rgb('#c9c5c0'), veins(151, 13, 1.5, 35, 2.6, 60, .5) * .5 + veins(156, 26, .9, 38, 2.4, 40, .6) * .4)
def mist():
    n = noise(24, 4, 2, 3, 28) + .25 * noise(25, 30, 1.6, 3, 28); c = ramp(n, [(-2.2, '#86827e'), (0, '#a19d98'), (2.2, '#bdb9b4')]); return mix(c, rgb('#cfccc6'), veins(161, 5, 2, 28, 3, 60, .7) * .3)
def granite():
    a = noise(26, 95, 3.4); b = noise(27, 130, 3.4); c = ramp(a, [(-1.2, '#5d5f62'), (-.4, '#8e9092'), (.5, '#c6c7c7'), (1.4, '#e6e6e5')]); return mix(c, rgb('#2b2c2f'), np.clip((b - .75) * 5, 0, 1) * .85)
def carpet():
    a = noise(28, 85, 3); b = noise(29, 70, 3); c = ramp(a, [(-1.6, '#7c5a1e'), (-.3, '#b18a3f'), (.8, '#d3b066'), (2, '#efd799')]); return mix(c, rgb('#5a3d12'), np.clip((b - .9) * 4, 0, 1) * .6)
def terrazzo():
    c = ramp(noise(31, 60, 1.6), [(-2, '#a9a6a1'), (0, '#b8b5b0'), (2, '#c6c3be')]).copy(); r = np.random.default_rng(5)
    for _ in range(330):
        p = np.stack([np.sort(r.uniform(0, 6.283, 6))] * 2, 1); q = r.uniform(4, 15) * np.stack([np.cos(p[:, 0]), .7 * np.sin(p[:, 0])], 1); at = r.uniform(0, N, 2); t = rgb(['#8b8782', '#dedbd6', '#77736e', '#cfccc6', '#96928c'][r.integers(5)])
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): cv2.fillPoly(c, [np.round((q + at + [ox, oy]) * 8).astype('i4')], [float(v) for v in t], cv2.LINE_AA, 3)
    return c
def hammered():
    n = warp(noise(32, 26, 3), noise(33, 14), noise(34, 14), 26); gy, gx = np.gradient(cv2.GaussianBlur(n, (0, 0), 1.6)); shade = np.clip((gx + gy) * 3.2, -1, 1)  # relief drawn as soft side light
    c = flat('#b9a48d') * (1 + .16 * shade[..., None]); return mix(c, rgb('#cdb9a2'), np.clip(noise(35, 5) * .3 + .2, 0, 1))
def linen(): return ramp(noise(36, 90, 1.4) + .5 * noise(37, 5), [(-2.6, '#d8d0c8'), (0, '#e4ddd5'), (2.6, '#eee9e2')])

def panel(code, corners, w, h, blur, keep=1.0, gain=1.0, level=None, tint=None):
    """A flat piece of a product photo: corners (tl, tr, br, bl) as shares of the picture, w x h pixels; the slow light over it removed."""
    im = cv2.cvtColor(cv2.imread(str(PHOTO / f'{code}.webp')), cv2.COLOR_BGR2RGB).astype('f4'); H, W = im.shape[:2]
    m = cv2.getPerspectiveTransform(np.array([(x * W, y * H) for x, y in corners], 'f4'), np.array([(0, 0), (w, 0), (w, h), (0, h)], 'f4')); p = cv2.warpPerspective(im, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 255)
    g = p.mean(2) + 2; slow = cv2.GaussianBlur(g, (0, 0), blur, borderType=cv2.BORDER_REPLICATE); target = level or np.exp(np.log(g).mean()); p = p * (1 + keep * (target / slow - 1))[..., None] * gain
    if tint: p = p.mean(2, keepdims=True) * np.array(tint, 'f4')  # the lamps' colour taken out
    soft = cv2.GaussianBlur(p, (0, 0), 1.6); return np.clip(p + .45 * (p - soft), 0, 255)

def onetone(): return panel('sc-c79', [(.330, .30), (.675, .30), (.675, .868), (.330, .868)], 560, 1000, 80, 1, level=224, tint=(1.01, 1, .985))
def arabescato(): return panel('sc-h209', [(.305, .30), (.688, .30), (.688, .79), (.305, .79)], 520, 1000, 60, .95, level=212, tint=(1.01, 1, .985))
def feather(): return panel('sc-h216', [(.316, .22), (.683, .22), (.683, .779), (.316, .779)], 560, 1120, 150, .7, gain=1.2)
def azurite(): return panel('sc-h218', [(.310, .192), (.695, .192), (.695, .845), (.310, .845)], 560, 1280, 260, .35, gain=1.42)
def dune(): return panel('sc-h219', [(.442, .226), (.698, .226), (.698, .812), (.442, .812)], 400, 1280, 150, .7)

def medallion():
    """The round inlay of SC-H212: its scrolls traced from the photo's floor, the key pattern around them drawn."""
    im = cv2.imread(str(PHOTO / 'sc-h212.webp')).astype('f4'); xc, top, k, depth = 426, 1050 - 262, 1720 / 1000 * 1.2035 / 2, 1396  # vanishing point and scale of the floor in the picture
    y, x = np.mgrid[0:N, 0:N].astype('f4'); u, v = (x / N * 2 - 1) * .419, 1396 / 573 - (y / N) * .838; t = depth / v
    def look(u, t): return cv2.remap(im, (u * t * k + xc).astype('f4'), ((t - 435) * k + 1050).astype('f4'), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    p = look(u, t); seen = np.clip((765 - t) / 14, 0, 1)[..., None]; p = p * seen + p[::-1, ::-1] * (1 - seen)  # the front quarter lies outside the photo: turned round from the rear
    r = np.hypot(x / N - .5, y / N - .5) * 2; a = np.arctan2(y / N - .5, x / N - .5); g = cv2.GaussianBlur(p.mean(2), (0, 0), 3.2)
    brown_, white, sand = chestnut() * np.array([.62, .55, .5]), carrara(), cream() * np.array([1, .88, .66]); edge = lambda d: np.clip(d * N * .5 + .5, 0, 1)
    out = mix(white, brown_, np.clip((np.interp(r, [0, .7], [128, 128]) - g) / 9 + .5, 0, 1) * edge(.70 - r)); out = mix(out, sand, edge(.80 - r) * edge(r - .715)); line = lambda q, w: edge(w - np.abs(r - q))
    s = (a / (2 * np.pi) * 34) % 1; q = (r - .835) / .115; at = lambda s0, s1, q0, q1: np.minimum.reduce([edge((s - s0) * .165), edge((s1 - s) * .165), edge((q - q0) * .115), edge((q1 - q) * .115)])
    key = np.maximum.reduce([at(0, .16, 0, 1), at(0, .80, .84, 1), at(.64, .80, .30, 1), at(.32, .80, .30, .46), at(.32, .48, .30, .64), at(0, 1, 0, .14)])
    ring = np.maximum.reduce([line(.71, .006), line(.806, .006), line(.978, .010), key * edge(.955 - r) * edge(r - .83)]); return mix(out, brown_, ring)

STONES = {f.__name__: f for f in (carrara, statuario, pale, nero, verde, forest, brown, chestnut, cream, ivory, amber, onyx, rosso, grey, mist, granite, carpet, terrazzo, hammered, linen, onetone, arabescato, feather, azurite, dune, medallion)}
def save(name):
    im = np.clip(STONES[name](), 0, 255).astype('u1'); path = OUT / f'{name}.webp'; cv2.imwrite(str(path), cv2.cvtColor(im, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, 82])
    v = im / 255; mean = np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).mean((0, 1)); return f'{name:10} {path.stat().st_size // 1024:4} KB  average {[round(float(q), 4) for q in mean]}'
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True); cv2.setNumThreads(1)
    with Pool(4) as pool: print(*pool.map(save, sys.argv[1:] or STONES), sep='\n')

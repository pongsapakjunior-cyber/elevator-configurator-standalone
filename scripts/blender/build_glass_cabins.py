"""Models the outside of the glass & observation cabins in Blender: assets/studio/parts/shell-<cabin>.glb.

Run: python build_glass_cabins.py [cabin ...]

Same axes and helpers as build_parts.py: metres, x right, y up, z towards the doors, so the glass front is -z.
Shapes follow the product pictures by eye and are not manufacturing data. The viewer fits them to the quoted car:
  top*    starts at the ceiling         base*   starts at the floor
  tall*   one metre tall, stretched to the car height
  post*   like tall, but keeps its own thickness when the car is wider or deeper
A name with "front" in it is hidden when the camera looks into the cabin through the glass.
"""
import math, sys
import bpy, bmesh
from build_parts import OUT, RD, RW, V, box, circle, export, finish, join, prism, reset, sweep

W, D = RW / 2, RD / 2          # inside of the car
T = .03                        # wall thickness outside it
SEAM = .004

# ---------------------------------------------------------------- shapes
def solid(plan, y0, y1, mat, bevel=.003, angle=32):
    """Upright solid over a plan [(x, z)]. Either end may slope: pass a function of (x, z)."""
    y = lambda f, p: f(*p) if callable(f) else f
    bm = bmesh.new(); a = [bm.verts.new(V(p[0], y(y0, p), p[1])) for p in plan]; b = [bm.verts.new(V(p[0], y(y1, p), p[1])) for p in plan]; n = len(plan)
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    return finish(bm, 'solid', mat, bevel, angle=angle)

def loft(rings, mat, bevel=.003, angle=20):
    """Skin through closed rings [(x, y, z)] of equal length, capped at both ends."""
    bm = bmesh.new(); rows = [[bm.verts.new(V(*p)) for p in r] for r in rings]; n = len(rings[0])
    for a, b in zip(rows, rows[1:]):
        for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1]); return finish(bm, 'loft', mat, bevel, angle=angle)

def sheet(path, y0, y1, mat, angle=32):
    """Thin upright surface along an open path [(x, z)]."""
    y = lambda f, p: f(*p) if callable(f) else f
    bm = bmesh.new(); a = [bm.verts.new(V(p[0], y(y0, p), p[1])) for p in path]; b = [bm.verts.new(V(p[0], y(y1, p), p[1])) for p in path]
    for i in range(len(path) - 1): bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    return finish(bm, 'sheet', mat, 0, angle=angle)

def band(path, depth, y0, y1, mat, bevel=.0025, angle=32):
    """Wall of some thickness along an open path, built outwards from it."""
    outer = offset(path, depth); return solid(list(path) + outer[::-1], y0, y1, mat, bevel, angle)

def offset(path, d, closed=False):
    """Move a path sideways, away from the cabin (paths run from +x round the front to -x)."""
    out, n = [], len(path)
    for i, p in enumerate(path):
        a = path[i - 1] if i or closed else None; b = path[(i + 1) % n] if i < n - 1 or closed else None
        def normal(u, w): dx, dz = w[0] - u[0], w[1] - u[1]; l = math.hypot(dx, dz) or 1; return (-dz / l, dx / l)
        ns = [normal(a, p)] if a and not b else [normal(p, b)] if b and not a else [normal(a, p), normal(p, b)]
        if len(ns) == 1: m = ns[0]
        else: (ax, az), (bx, bz) = ns; k = 1 + ax * bx + az * bz; m = ((ax + bx) / k, (az + bz) / k)
        out.append((p[0] + m[0] * d, p[1] + m[1] * d))
    return out

rect_plan = lambda x, z0, z1: [(x, z1), (x, z0), (-x, z0), (-x, z1)]  # +x side, front, -x side
def round_plan(x, zc, rz, z1, n=56): return [(x, z1)] + [(x * math.cos(math.pi * i / n), zc - rz * math.sin(math.pi * i / n)) for i in range(n + 1)] + [(-x, z1)]
def facet_plan(x, z0, z1, c): return [(x, z1), (x, z0 + c), (x - c, z0), (-x + c, z0), (-x, z0 + c), (-x, z1)]
def cover(plan, y0, y1, mat, bevel=.003, angle=32): return solid(plan, y0, y1, mat, bevel, angle)
def frame_band(plan, y0, y1, mat, d=T, bevel=.003, angle=32): return band(plan, d, y0, y1, mat, bevel, angle)
def pipe(path, y, r, mat, n=14): return sweep('pipe', [(x, y(x, z) if callable(y) else y, z) for x, z in path], circle(r, n), mat)
def oval(x, y, z, a, b, mat, n=40): return solid([(x + a * math.cos(2 * math.pi * i / n), z + b * math.sin(2 * math.pi * i / n)) for i in range(n)], lambda px, pz: y(px, pz) - .002, lambda px, pz: y(px, pz) + .002, mat, 0)

def node(name, parts, at=None):
    """Join parts into one named node. Posts are placed by their own centre, so they stay slim."""
    ob = join(name, parts)
    for l in ob.data.uv_layers.active.data: l.uv = l.uv * .5  # half a repeat per metre keeps the compact format within range
    if at:
        from mathutils import Matrix
        ob.data.transform(Matrix.Translation(-V(at[0], 0, at[1]))); ob.location = V(at[0], 0, at[1])
    return ob
def drop(ob, y):
    """Keep every coordinate within a metre of its node, as the compact format needs."""
    from mathutils import Matrix
    ob.data.transform(Matrix.Translation(-V(0, y, 0))); ob.location = ob.location + V(0, y, 0); return ob

def ribbed_box(x, z0, z1, mat='satin', pitch=.115):
    """Folded steel panels on the sides of the car behind the glass, one metre tall."""
    parts = []; n = max(2, round((z1 - z0) / pitch)); step = (z1 - z0) / n
    for s in (-1, 1):
        a, b = sorted((s * x, s * (x + .012))); parts.append(box('panel', a, b, 0, 1, z0, z1, 'graphite', 0))
        for i in range(n): c, e = sorted((s * (x + .012), s * (x + .03))); parts.append(box('rib', c, e, 0, 1, z0 + i * step + .01, z0 + (i + 1) * step - .01, mat, .003))
    return parts

# ---------------------------------------------------------------- cabins
def sse_210():
    """Rectangular glass car in a brushed silver frame; each side has a steel panel between two panes."""
    x, z0, z1 = W, -D, D + .05; plan = rect_plan(x, z0, z1); out = offset(plan, T)
    node('top', [frame_band(plan, -.06, .42, 'satin', .034), cover(out, .40, .424, 'satin'), frame_band(offset(plan, .006), -.064, -.058, 'graphite', .02, 0)])
    node('base', [frame_band(plan, -.30, .05, 'satin', .034), cover(out, -.30, -.27, 'satin')])
    for i, (px, pz) in enumerate(((x + .002, z0 - .002), (-x - .002, z0 - .002))):
        s = 1 if px > 0 else -1
        node(f'post_front{i}', [box('post', min(px - s * .055, px + s * .036), max(px - s * .055, px + s * .036), 0, 1, pz - .036, pz + .03, 'satin', .003), box('line', px - s * .058 - .002, px - s * .058 + .002, 0, 1, pz - .03, pz + .02, 'black', 0)], (px, pz))
    for i, s in enumerate((-1, 1)):
        for j, (a, b, m) in enumerate(((-.17, .17, 'satin'), (.60, z1, 'satin'))): node(f'tall_side{i}{j}', [box('panel', *sorted((s * (x + .002), s * (x + .026))), 0, 1, a, b, m, .002)] + [box('line', *sorted((s * (x - .004), s * (x + .028))), 0, 1, q - .006, q + .006, 'black', .001) for q in (a, b) if q < .7])
        node(f'tall_glass{i}', [sheet([(s * (x + .010), a), (s * (x + .010), b)], 0, 1, 'glass') for a, b in ((z0 + .02, -.17), (.17, .60))])
    node('tall_glass_front', [sheet([(x - .05, z0 - .008), (-x + .05, z0 - .008)], 0, 1, 'glass')])

def drum(metal, slope, height, depth):
    """Curved glass car: steel box behind, metal drums above and below, a glass bay between."""
    zs, zc, rz = .10, -.05, D - .05; plan = round_plan(W, zc, rz, zs); out = offset(plan, .035); closed = out
    lo, hi = -.80, zs  # front and back of the drums
    k = lambda z: (z - lo) / (hi - lo)
    if slope: top = lambda x, z: height * (.36 + .64 * k(z)); low = lambda x, z: -depth * (.36 + .64 * k(z))
    else: top, low = height, -depth
    ring = lambda f, e: (lambda x, z: f(x, z) + e) if callable(f) else f + e
    return plan, out, top, low, ring

def bay(plan, mullion, angles=(40, 140)):
    """Curved glass with its uprights. Angles run round the glass from the +x side."""
    node('tall_glass_front', [sheet(offset(plan, .012), 0, 1, 'glass')])
    curve = plan[1:-1]; n = len(curve) - 1
    for i, a in enumerate(angles):
        px, pz = offset(curve, .014)[round(a / 180 * n)]; t = math.atan2(pz + .05, px); c, s = math.cos(t), math.sin(t); hw, hd = .021, .012
        node(f'post_front{i}', [solid([(px + c * d - s * w, pz + s * d + c * w) for w, d in ((-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd))], 0, 1, mullion, .003)], (px, pz))

def sse_240():
    """Curved glass between golden drums cut on a slope, three oval lights in each slope."""
    plan, out, top, low, ring = drum('gold', True, .98, .98)
    lights = lambda f, e: [oval(0, lambda x, z: f(x, z) + e, z, .085, .05, 'line') for z in (-.60, -.33, -.06)]
    a = node('top', [frame_band(plan, -.05, ring(top, -.02), 'gold', .035), cover(out, ring(top, -.03), top, 'golddark'), *lights(top, .001), frame_band(offset(plan, .004), -.056, -.048, 'golddark', .02, 0)]); drop(a, .45)
    b = node('base', [frame_band(plan, ring(low, .02), .045, 'gold', .035), cover(out, low, ring(low, .03), 'golddark'), *lights(low, -.001)]); drop(b, -.45)
    bay(plan, 'gold'); rear()

def rear():
    """The straight part of the car behind the drums."""
    node('tall_back', ribbed_box(W + .002, .10, D + .05)); lid = [(-W - .032, .10), (W + .032, .10), (W + .032, D + .05), (-W - .032, D + .05)]
    node('top_back', [solid(lid, .035, .07, 'satin')]); node('base_back', [solid(lid, -.09, -.004, 'satin')])

def sse_260():
    """Round steel car with a glass bay and three golden rings on each drum."""
    plan, out, top, low, ring = drum('satin', False, .84, .80)
    hoop = lambda y: [pipe(offset(plan, .038), y + i * .068, .009, 'gold') for i in (-1, 0, 1)]
    line = lambda y: frame_band(offset(plan, .016), y - .004, y + .004, 'graphite', .021, 0)
    a = node('top', [frame_band(plan, -.05, .148, 'steel', .035), frame_band(plan, .156, .84, 'satin', .035), line(.152), cover(offset(plan, .034), .815, .842, 'graphite'), *hoop(.58)]); drop(a, .4)
    b = node('base', [frame_band(plan, -.148, .045, 'steel', .035), frame_band(plan, -.80, -.156, 'satin', .035), line(-.152), cover(offset(plan, .034), -.802, -.77, 'graphite'), *hoop(-.56)]); drop(b, -.4)
    bay(plan, 'steel'); rear()

def sc_h206():
    """Home lift framed in mirror gold, with smoked glass sides."""
    x, z0, z1 = W, -D, D + .05; plan = rect_plan(x, z0, z1); out = offset(plan, T)
    node('top', [frame_band(plan, -.045, .07, 'goldmirror', .034), cover(out, .052, .074, 'goldmirror')]); node('base', [frame_band(plan, -.10, .035, 'goldmirror', .034), cover(out, -.10, -.07, 'goldmirror')])
    for i, s in enumerate((-1, 1)):
        px, pz = s * (x - .004), z0 + .004
        node(f'post_front{i}', [box('post', *sorted((px - s * .034, px + s * .034)), 0, 1, pz - .034, pz + .034, 'goldmirror', .003)], (px, pz))
        for j, z in enumerate((-.38, .30, .66)): node(f'post_side{i}{j}', [box('post', *sorted((px - s * (.012 if j < 2 else .03), px + s * .034)), 0, 1, z - .016, z + .016, 'goldmirror', .0025)], (px, z))
        node(f'tall_glass{i}', [sheet([(s * (x + .008), a), (s * (x + .008), b)], 0, 1, 'smoke') for a, b in ((z0 + .035, -.395), (-.364, .284), (.316, .645))]); node(f'tall_side{i}', [box('panel', *sorted((s * (x + .002), s * (x + .026))), 0, 1, .676, z1, 'goldmirror', .002)])
    node('tall_glass_front', [sheet([(x - .035, z0 + .004), (-x + .035, z0 + .004)], 0, 1, 'glass')])

def glass_square():
    """Square brushed silver car, open to the front through a single sheet of glass."""
    x, z0, z1 = W, -D, D + .05; plan = rect_plan(x, z0, z1); out = offset(plan, T); toe = offset(plan, T - .055)
    drop(node('top', [cover(out, .74, .77, 'satin'), frame_band(plan, -.08, .765, 'satin')]), .35)
    drop(node('base', [frame_band(plan, -1.04, .06, 'satin'), loft([[(px, -1.12, pz) for px, pz in toe], [(px, -1.035, pz) for px, pz in out]], 'satin')]), -.5)
    for i, s in enumerate((-1, 1)): node(f'tall_side{i}', [box('panel', *sorted((s * (x + .002), s * (x + T))), 0, 1, z0 + .01, z1, 'satin', .001)])
    node('tall_glass_front', [sheet([(x + .004, z0 - .018), (-x - .004, z0 - .018)], 0, 1, 'glass')])

def glass_dark():
    """Square dark car with lit outlines; glass to the front and on the control panel side."""
    x, z0, z1 = W, -D, D + .05; plan = rect_plan(x, z0, z1); out = offset(plan, T); f = z0 - T
    def outline(y0, y1, e=.10, t=.010): X = x + T - e; return [box('lit', a, b, c, d, f - .003, f + .004, 'line', .0015) for a, b, c, d in ((-X, X, y0 - t, y0 + t), (-X, X, y1 - t, y1 + t), (-X - t, -X + t, y0, y1), (X - t, X + t, y0, y1))]
    drop(node('top', [cover(out, .74, .77, 'dark'), frame_band(plan, -.08, .765, 'dark'), *outline(.05, .66)]), .35)
    drop(node('base', [cover(out, -1.10, -1.07, 'dark'), frame_band(plan, -1.095, .06, 'dark'), *outline(-.98, -.08)]), -.5)
    for i, s in enumerate((-1, 1)):
        for j, z in enumerate((z0 - .002, z1 - .03)): node(f'post_{"front" if j == 0 else "back"}{i}', [box('post', *sorted((s * (x - .026), s * (x + T))), 0, 1, z - .028, z + .03, 'dark', .002)], (s * x, z))
    node('tall_side0', [box('panel', x + .002, x + T, 0, 1, z0 + .02, z1, 'dark', .001)])
    node('tall_glass0', [sheet([(-x - .016, z0 + .02), (-x - .016, z1 - .05)], 0, 1, 'glass')]); node('tall_glass_front', [sheet([(x - .02, z0 - .014), (-x + .02, z0 - .014)], 0, 1, 'glass')])

FACET = .42
def glass_white():
    """White faceted car: glass on five sides, bodies tapering to the wall above and below."""
    x, z0, z1 = W, -D, D + .05; plan = facet_plan(x, z0, z1, FACET); out = offset(plan, T)
    def ring(k, y): return [(px * k, y, z1 + (pz - z1) * k) for px, pz in out]
    seam = lambda y: frame_band(offset(plan, .01), y - .006, y + .006, 'warm', .014, 0)
    drop(node('top', [frame_band(plan, -.08, .155, 'white', T), frame_band(plan, .167, .44, 'white', T), seam(.161), loft([ring(1, .438), ring(.64, .78)], 'white')]), .35)
    drop(node('base', [frame_band(plan, -.20, .06, 'white', T), frame_band(plan, -.55, -.212, 'white', T), seam(-.206), loft([ring(.6, -1.20), ring(1, -.548)], 'white')]), -.55)
    g = offset(plan, .008); node('tall_glass_front', [sheet([(g[0][0], .02)] + g[1:5] + [(g[5][0], .02)], 0, 1, 'glass', 8)])
    for i, (px, pz) in enumerate(offset(plan, .006)[1:5]): node(f'post_front{i}', [solid([(px + .023 * math.cos(a), pz + .023 * math.sin(a)) for a in (2 * math.pi * j / 24 for j in range(24))], 0, 1, 'white', 0, angle=40)], (px, pz))
    for i, s in enumerate((-1, 1)): node(f'tall_side{i}', [box('panel', *sorted((s * (x + .002), s * (x + T))), 0, 1, .02, z1, 'white', .002)])
    wall = [node('tall_wall', [box('wall', -x - .12, x + .12, 0, 1, z1, z1 + .04, 'white', .003)])]
    drop(node('top_wall', [box('wall', -x - .12, x + .12, 0, .80, z1, z1 + .04, 'white', .003)]), .35); drop(node('base_wall', [box('wall', -x - .12, x + .12, -1.22, 0, z1, z1 + .04, 'white', .003)]), -.55)

def glass_round():
    """Round brushed steel car, cut on a slope above and below, with a black and steel double line."""
    x, zc, rz, z1 = W, -.05, D - .05, D + .05; plan = round_plan(x, zc, rz, z1); out = offset(plan, .032); k = lambda z: (z + D + .03) / (z1 + D + .03)
    top = lambda px, pz: .30 + .52 * k(pz); low = lambda px, pz: -.56 - .62 * k(pz); up = lambda f, e: (lambda a, b: f(a, b) + e)
    line = lambda y: [frame_band(offset(plan, .006), y, y + .046, 'black', .018, 0), pipe(offset(plan, .027), y + .023, .006, 'steel', 8)]
    drop(node('top', [frame_band(plan, -.10, .13, 'satin', .032), *line(.13), frame_band(plan, .176, up(top, -.02), 'satin', .032), cover(out, up(top, -.03), top, 'satin')]), .4)
    drop(node('base', [frame_band(plan, -.12, .06, 'satin', .032), *line(-.166), frame_band(plan, up(low, .02), -.166, 'satin', .032), cover(out, low, up(low, .03), 'satin')]), -.55)
    n = len(plan); g = offset(plan, .012); node('tall_glass_front', [sheet([(g[1][0], .14)] + g[1:-1] + [(g[-2][0], .14)], 0, 1, 'glass')])
    curve = offset(plan[1:-1], .012)
    for i, a in enumerate((25, 90, 155)): px, pz = curve[round(a / 180 * (len(curve) - 1))]; r = .016 if a == 90 else .009; node(f'post_front{i}', [solid([(px + r * math.cos(q), pz + r * math.sin(q)) for q in (2 * math.pi * j / 20 for j in range(20))], 0, 1, 'steel', 0, angle=40)], (px, pz))
    for i, s in enumerate((-1, 1)): node(f'tall_side{i}', [box('panel', *sorted((s * (x + .002), s * (x + .03))), 0, 1, .14, z1, 'satin', .002)])

def home(frame, head=.28, foot=.17):
    """Home lift: glass walls in a square metal frame, with a column for the control tablet and a slim light either side of it."""
    x, z0, z1 = W, -D, D + .05; plan = rect_plan(x, z0, z1); out = offset(plan, .045)
    node('top', [frame_band(plan, -.05, head, frame, .045), cover(out, head - .02, head + .004, frame)]); node('base', [frame_band(plan, -foot, .05, frame, .045), cover(out, -foot, -foot + .03, frame)])
    for i, s in enumerate((-1, 1)):
        for j, z in enumerate((z0 - .005, z1 - .035)): node(f'post_{"front" if j == 0 else "back"}{i}', [box('post', *sorted((s * (x - .035), s * (x + .035))), 0, 1, z - (.030 if j == 0 else .045), z + (.04 if j == 0 else .034), frame, .003)], (s * x, z))
        a, b = (-.14, .16) if s < 0 else (.12, .40)  # the tablet column is on the right as you face the doors
        node(f'tall_side{i}', [box('panel', *sorted((s * (x + .002), s * (x + .045))), 0, 1, a, b, frame, .002)])
        node(f'tall_glass{i}', [sheet([(s * (x + .014), c), (s * (x + .014), e)], 0, 1, 'glass') for c, e in ((z0 + .03, a), (b, z1 - .08))])
        for j, z in enumerate((a, b)):
            node(f'post_edge{i}{j}', [box('stile', *sorted((s * (x - .006), s * (x + .03))), 0, 1, z - .012, z + .012, frame, .002)] + ([box('lit', -x + .0065, -x + .0095, 0, 1, z - .004, z + .004, 'line', 0)] if s < 0 else []), (s * x, z))
    node('tall_glass_front', [sheet([(x - .03, z0 - .010), (-x + .03, z0 - .010)], 0, 1, 'glass')])

CABINS = {'sc-h224': lambda: home('ink', .16), 'sc-h225': lambda: home('taupe'), 'sc-h226': lambda: home('silver'), 'sc-h227': lambda: home('umber'), 'sse-210': sse_210, 'sse-240': sse_240, 'sse-260': sse_260, 'sc-h206': sc_h206, 'glass-square': glass_square, 'glass-dark': glass_dark, 'glass-white': glass_white, 'glass-round': glass_round}
if __name__ == '__main__':
    for name in sys.argv[1:] or CABINS:
        reset(); CABINS[name](); export(f'shell-{name}')
        tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
        print(f'SHELL {name:13} {tris:6} triangles {(OUT / f"shell-{name}.glb").stat().st_size // 1024:4} KB', flush=True)

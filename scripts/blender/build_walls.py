"""Models the wall panels of the SC-C and SC-H cabins in Blender and exports them to assets/studio/parts/wall-*.glb.

Run: python build_walls.py            (needs node, which reads the layouts from assets/cabin-studio-walls.mjs)
     python build_walls.py c001 ...   (only the named cabins)

Each file holds the nodes back_*, side_* and, where the walls differ, right_*. A wall lies in its own plane: x along it, y up, z into the cabin,
drawn 1.6 (back) or 1.5 (side) wide and 2.4 high; the viewer stretches it. `round_` nodes keep their shape. The material `wall` is the painted wall.
"""
import json, math, subprocess, sys
import bpy, bmesh
import build_parts as b
from build_parts import box, lathe, sweep, finish, join, rect, circle, V

H = 2.4; UV = lambda W: dict(uv=(W, H)); BIG = 1.25  # drawn at 1/1.25 so every coordinate fits the compact format
WALLS = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import('./assets/cabin-studio-walls.mjs').then(m => console.log(JSON.stringify(m.WALLS)))"], cwd=b.ROOT, capture_output=True, text=True, check=True).stdout)
Y = lambda v: (0.5 - v) * H  # share of the height from the ceiling down, about the middle

def ribbed(x0, x1, y0, y1, pitch, depth, W, along='y'):
    """A sheet of round flutes standing along y, or lying along x."""
    a0, a1 = (x0, x1) if along == 'y' else (y0, y1); n = round((a1 - a0) / pitch); p = (a1 - a0) / n; bm = bmesh.new(); prev = None
    for i in range(n * 6 + 1):
        a = a0 + p * i / 6; z = .001 + depth * abs(math.sin(math.pi * i / 6)) ** .7; q = [(a, y0, z), (a, y1, z)] if along == 'y' else [(x0, a, z), (x1, a, z)]; row = [bm.verts.new(V(*c)) for c in q]
        if prev: bm.faces.new((prev[0], row[0], row[1], prev[1]))
        prev = row
    return finish(bm, 'flutes', 'wall', angle=70, **UV(W))

def wall(kind, spec, W):
    """Panels, joints and light lines of one wall."""
    out, lit, x = [], [], -W / 2; lines = [l[0] for l in spec.get('lights', [])]; at = 0
    near = lambda u: any(abs(u - l) < .012 for l in lines) and not spec.get('thin')
    for col in spec['cols']:
        share, finishing, etch, extra = (col + [None] * 4)[:4]; w = share * W; proud = (extra or {}).get('out', 0); a = x + (.008 if near(at) else .0015); c = x + w - (.008 if near(at + share) else .0015); t = proud or .0035
        if extra and extra.get('tiles'):
            nx, ny = extra['tiles']
            for i in range(nx):
                for j in range(ny): out.append(box('tile', x + w * i / nx + .002, x + w * (i + 1) / nx - .002, -H / 2 + H * j / ny + .002, -H / 2 + H * (j + 1) / ny - .002, 0, .007, 'wall', .0016, segments=1, **UV(W)))
        elif spec.get('joints') and proud:
            cuts = [0] + spec['joints'] + [1]; g = spec['gap'] / 2
            for p, q in zip(cuts, cuts[1:]): out.append(box('slab', a, c, Y(q) + (g if q < 1 else 0), Y(p) - (g if p else 0), 0, proud, 'wall', .002, **UV(W)))
        elif etch == 'flutes':
            out += [box('panel', a, c, Y(.13), H / 2, 0, t, 'wall', .0012, segments=1, **UV(W)), box('panel', a, c, -H / 2, Y(.865), 0, t, 'wall', .0012, segments=1, **UV(W)), ribbed(a, c, Y(.865), Y(.13), .0205, .0055, W)]
        elif etch == 'louvre': out.append(ribbed(a, c, -H / 2, H / 2, .031, .0035, W, 'x'))
        else: out.append(box('panel', a, c, -H / 2 + (.034 if proud else 0), H / 2 - (.012 if proud else 0), 0, t, 'wall', .003 if proud else .0012, segments=3 if proud else 1, **UV(W)))
        x += w; at += share
    for u, v0, v1 in spec.get('lights', []):
        cx = (u - .5) * W; k = .0022 if spec.get('thin') else .0038; lit.append(box('line', cx - k, cx + k, Y(v1), Y(v0), 0, .0052 if spec.get('thin') else .003, 'line', .0008, segments=1))
        if not spec.get('thin'):
            for s in (-1, 1): out.append(box('lip', cx + s * .0058 - .0012, cx + s * .0058 + .0012, Y(v1), Y(v0), 0, .008, 'steel', .0006, segments=1))
    node(f'{kind}_panels', out); node(f'{kind}_light', lit)

def node(name, objects, y=0):
    """Join, then store at 1/BIG of its size; the node carries the scale."""
    if not objects: return
    for o in objects:
        if o['uv'] == 'world': o['uv'] = (H, H)  # plain metal: any even mapping within 0..1 does
    o = join(name, objects)
    for v in o.data.vertices: v.co /= BIG
    o.scale = (BIG,) * 3; o.location = V(0, H / 2 + y, 0); return o

def medallion(kind, r):
    """SC-C12: a carved disc of petals and scrolls."""
    ringed = lambda q, w, h: lathe('ring', [(q - w, .003), (q - w * .7, h), (q + w * .7, h), (q + w, .003)], 'satin', 72, 'z')
    parts = [lathe('disc', [(0, .006), (r * .97, .006), (r, .004), (r, 0)], 'satin', 72, 'z'), ringed(r * .95, .006, .014), ringed(r * .60, .004, .012), ringed(r * .24, .004, .012), lathe('boss', [(0, .019), (r * .08, .0175), (r * .15, .013), (r * .18, .006)], 'steel', 36, 'z')]
    def leaf(cx, cy, a, l, w, h):
        bm = bmesh.new(); rows = []
        for i in range(9):
            t = i / 8; half = w * math.sin(math.pi * t ** .8) + 1e-4; rows.append([bm.verts.new(V(cx + math.cos(a) * l * (t - .5) - math.sin(a) * q * half, cy + math.sin(a) * l * (t - .5) + math.cos(a) * q * half, .006 + h * (1 - q * q) * math.sin(math.pi * t) ** .5)) for q in (-1, -.5, 0, .5, 1)])
        for p, q in zip(rows, rows[1:]):
            for i in range(4): bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
        return finish(bm, 'leaf', 'steel', angle=80)
    for i in range(12): a = math.tau * i / 12; parts.append(leaf(math.cos(a) * r * .42, math.sin(a) * r * .42, a, r * .32, r * .075, .010))
    for i in range(16):
        a = math.tau * i / 16; cx, cy = math.cos(a) * r * .775, math.sin(a) * r * .775; s = 1 if i % 2 else -1
        curl = [(cx + r * .105 * (1 - k / 22) * math.cos(a + s * k * .42), cy + r * .105 * (1 - k / 22) * math.sin(a + s * k * .42), .007) for k in range(19)]
        parts.append(sweep('scroll', curl, circle(.0042, 8), 'steel', up=(0, 0, 1)))
    for o in parts: o['uv'] = (1, 1)
    o = join(f'{kind}_round_medallion', parts); o.location = V(0, H * (1 - .37), .002)

def slot(x0, x1, v, tall, lit_edge):
    """A recessed handle: dark trough, metal lips and, on some, a light line under the upper lip."""
    y = Y(v); parts = [box('trough', x0, x1, y - tall / 2, y + tall / 2, 0, .0042, 'black', 0), box('lip', x0 - .004, x1 + .004, y + tall / 2, y + tall / 2 + .005, 0, .013, 'ink', .001), box('lip', x0 - .004, x1 + .004, y - tall / 2 - .005, y - tall / 2, 0, .013, 'ink', .001)]
    for x in (x0, x1): parts.append(box('lip', x - .004, x + .001, y - tall / 2, y + tall / 2, 0, .009, 'ink', .001))
    return parts, [box('line', x0 + .01, x1 - .01, y + tall / 2 - .006, y + tall / 2 - .001, .0045, .009, 'line', 0)] if lit_edge else []

def build(style):
    spec = WALLS[style]
    for kind, W in (('back', b.RW), ('side', b.RD), ('right', b.RD)):
        if spec.get(kind): wall(kind, spec[kind], W)
    W = b.RW
    if style == 'w-c12': medallion('back', .2); medallion('side', .2)
    if style == 'w-c80':  # copper ledge across the cream panel, two seams above it
        x = .265 * W; parts = [box('ledge', -x, x, Y(.64) - .011, Y(.64) + .011, 0, .034, 'copper', .003, segments=3), box('foot', -x, x, -H / 2 + .034, -H / 2 + .05, 0, .014, 'copper', .002)]
        for s in (-1, 1): parts += [box('seam', s * x * .69 - .0035, s * x * .69 + .0035, Y(.64) + .011, H / 2 - .012, .008, .0145, 'copper', .001), box('edge', s * x - .004, s * x + .004, -H / 2 + .034, H / 2 - .012, 0, .0145, 'copper', .001)]
        node('back_ledge', parts)
    if style in ('w-h214', 'w-h215'):
        parts, lit = slot(-.76, .24, .59, .045, True) if style == 'w-h214' else slot(-.52, .10, .60, .05, False); node('back_rail_slot', parts); node('back_rail_light', lit)
    if style == 'w-h217':  # dark rail with a lamp under it
        y = Y(.605); node('back_rail_bar', [box('bar', -.72, .27, y - .022, y + .022, .004, .05, 'ebony', .004, segments=3)]); node('back_rail_light', [box('line', -.71, .26, y - .0265, y - .0225, .012, .04, 'line', 0)])

if __name__ == '__main__':
    for style in [f'w-{n}' for n in sys.argv[1:]] or WALLS:
        b.reset(); build(style); name = 'wall-sc-' + style[2:]; b.export(name)
        tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
        print(f'PART {name:14} {tris:6} triangles {(b.OUT / (name + ".glb")).stat().st_size // 1024:4} KB', flush=True)

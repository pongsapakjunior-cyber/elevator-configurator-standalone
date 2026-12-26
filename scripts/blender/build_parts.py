"""Models the 3D cabin's and the machine room's parts in Blender and exports them to assets/studio/parts/*.glb.

Run: python build_parts.py            (needs the official `bpy` package, tested with 5.3.1)
     python build_parts.py cd-004 ... (only the named parts)

Everything is written in the viewer's axes (metres, x right, y up, z towards the doors) and turned
into Blender's z-up axes on creation. Materials carry only a name; the viewer supplies the surface.
Shapes follow the catalogue pictures by eye and are not manufacturing data.
"""
import json, math, struct, sys
from pathlib import Path
import bpy, bmesh, numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/studio/parts'
RW, RD = 1.6, 1.5  # reference cabin the ceilings are drawn at; the viewer stretches them to the quoted size
V = lambda x, y, z: Vector((x, -z, y))

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)

def finish(bm, name, mat, bevel=0.0, segments=2, angle=35, uv=None):
    """bmesh -> object, with optional bevel, clean shading and planar UVs."""
    mesh = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(mesh); bm.free()
    ob = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(ob); mesh.materials.append(material(mat))
    if bevel:
        m = ob.modifiers.new('bevel', 'BEVEL'); m.width = bevel; m.segments = segments; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40); m.harden_normals = False
    ob['shade'] = angle; ob['uv'] = uv or 'world'
    return ob

def solidify(ob):
    """Apply modifiers, smooth by angle, add UVs in metres (or the panel photo's UVs)."""
    deps = bpy.context.evaluated_depsgraph_get(); mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(deps)); ob.modifiers.clear(); ob.data = mesh
    for p in mesh.polygons: p.use_smooth = True
    mesh.set_sharp_from_angle(angle=math.radians(ob['shade']))
    m = ob.modifiers.new('normals', 'WEIGHTED_NORMAL'); m.mode = 'FACE_AREA'; m.weight = 100; m.keep_sharp = True  # keeps large flat faces flat
    bpy.context.view_layer.update(); mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); ob.modifiers.clear(); ob.data = mesh
    layer = mesh.uv_layers.get('UVMap') or mesh.uv_layers.new(name='UVMap'); mode = ob['uv']
    for p in mesh.polygons:
        n = p.normal
        for li in p.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co; x, y, z = co.x, co.z, -co.y
            if mode == 'keep': break
            if mode != 'world': w, h = mode; layer.data[li].uv = (x / w + 0.5, y / h + 0.5)
            elif abs(n.z) > 0.6: layer.data[li].uv = (x, z)
            elif abs(n.x) > 0.6: layer.data[li].uv = (z, y)
            else: layer.data[li].uv = (x, y)
    for key in ('shade', 'uv'): del ob[key]

def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.002, **k):
    bm = bmesh.new(); vs = [bm.verts.new(V(x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)): bm.faces.new([vs[i] for i in f])
    return finish(bm, name, mat, bevel, **k)

def lathe(name, profile, mat, seg=32, axis='y', at=(0, 0, 0), **k):
    """Revolve (radius, height) points about an axis; a zero radius closes the shape."""
    bm = bmesh.new(); rings = []
    place = (lambda r, h, a: V(at[0] + r * math.cos(a), at[1] + h, at[2] + r * math.sin(a))) if axis == 'y' else (lambda r, h, a: V(at[0] + r * math.cos(a), at[1] + r * math.sin(a), at[2] + h)) if axis == 'z' else (lambda r, h, a: V(at[0] + h, at[1] + r * math.cos(a), at[2] + r * math.sin(a)))
    for r, h in profile: rings.append([bm.verts.new(place(0, h, 0))] if r == 0 else [bm.verts.new(place(r, h, 2 * math.pi * i / seg)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1: bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
            else: bm.faces.new((a[i], a[j], b[j], b[i]))
    return finish(bm, name, mat, **k)

def sweep(name, path, section, mat, caps=True, up=(0, 1, 0), **k):
    """Carry a closed 2D section along a path. Section x is sideways, y follows `up`."""
    pts = [Vector(p) for p in path]; bm = bmesh.new(); rings = []; up = Vector(up)
    for i, p in enumerate(pts):
        a = (p - pts[i - 1]).normalized() if i else None; b = (pts[i + 1] - p).normalized() if i < len(pts) - 1 else None
        t = ((a or b) + (b or a)).normalized(); side = t.cross(up).normalized(); top = side.cross(t).normalized()
        stretch = 1 / max(0.35, (a or t).dot(t)); rings.append([bm.verts.new(V(*(p + side * (sx * stretch) + top * sy))) for sx, sy in section])
    n = len(section)
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if caps: bm.faces.new(rings[0]); bm.faces.new(rings[-1][::-1])
    return finish(bm, name, mat, **k)

circle = lambda r, n=20: [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
rect = lambda w, h: [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
def soft(w, h, r, n=3):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        pts += [(cx + r * math.cos(math.radians(a0 + 90 * i / n)), cy + r * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)]
    return pts

def join(name, objects):
    """Merge objects into one node; each keeps its own material slot."""
    for o in objects: solidify(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1: bpy.ops.object.join()
    objects[0].name = name; objects[0].data.name = name; return objects[0]

def compact(path):
    """Halve the download: every coordinate is within +-1 m, so 16 bits (0.03 mm) are plenty."""
    raw = path.read_bytes(); n = struct.unpack_from('<I', raw, 12)[0]; g = json.loads(raw[20:20 + n]); body = raw[28 + n:]; out, views = bytearray(), []
    kinds = {i: k for m in g['meshes'] for p in m['primitives'] for k, i in p['attributes'].items()}
    for i, a in enumerate(g['accessors']):
        v = g['bufferViews'][a['bufferView']]; width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; start = v.get('byteOffset', 0) + a.pop('byteOffset', 0)
        if i in kinds:
            data = np.frombuffer(body, '<f4', a['count'] * width, start).reshape(-1, width).copy()
            if kinds[i] == 'TEXCOORD_0': data[:, 1] = 1 - data[:, 1]  # v upwards, as the viewer's own textures use
            assert abs(data).max() <= 1.0001, (path.name, kinds[i], abs(data).max())
            top, kind, code = (127, 'i1', 5120) if kinds[i] == 'NORMAL' else (32767, '<i2', 5122); q = np.round(np.clip(data, -1, 1) * top).astype(kind)
            if width == 3: q = np.pad(q, ((0, 0), (0, 1)))
            a.update(componentType=code, normalized=True); a.pop('min', None); a.pop('max', None)
            if kinds[i] == 'POSITION': a.update(min=q[:, :3].min(0).tolist(), max=q[:, :3].max(0).tolist())
            blob, extra = q.tobytes(), {'byteStride': q.dtype.itemsize * q.shape[1], 'target': 34962}
        else: blob, extra = body[start:start + a['count'] * {5123: 2, 5125: 4, 5121: 1}[a['componentType']]], {'target': 34963}
        a['bufferView'] = len(views); views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(blob), **extra}); out += blob + b'\0' * (-len(blob) % 4)
    g.update(bufferViews=views, buffers=[{'byteLength': len(out)}], extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
    for m in g.get('materials', []): m.pop('pbrMetallicRoughness', None); m.pop('doubleSided', None)
    text = json.dumps(g, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    path.write_bytes(struct.pack('<4sIIII', b'glTF', 2, 28 + len(text) + len(out), len(text), 0x4E4F534A) + text + struct.pack('<II', len(out), 0x004E4942) + bytes(out))

def export(name, uv=True):
    OUT.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / f'{name}.glb'), export_format='GLB', export_yup=True, export_apply=False, export_animations=False, export_texcoords=uv, export_materials='EXPORT', export_extras=False, export_cameras=False, export_lights=False)
    compact(OUT / f'{name}.glb')

# ---------------------------------------------------------------- ceilings
X = lambda u: (u - 0.5) * RW
Z = lambda v: (v - 0.5) * RD
S6 = [(u, v) for u in (0.075, 0.925) for v in (0.12, 0.5, 0.88)]
S4 = [(u, v) for u in (0.12, 0.88) for v in (0.16, 0.84)]
def lens(u0, u1, v, half): return [(X(u0), Z(v))] + [(X(u0 + (u1 - u0) * i / 12), Z(v) + half * math.sin(math.pi * i / 12)) for i in range(1, 12)] + [(X(u1), Z(v))] + [(X(u1 - (u1 - u0) * i / 12), Z(v) - half * math.sin(math.pi * i / 12)) for i in range(1, 12)]

def ring(u, v, r, n=48): return [(X(u) + r * math.cos(2 * math.pi * i / n), Z(v) + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def meander(u0, v0, u1, v1, n, k):
    """Greek key running round a rectangle: n turns along each side, k metres deep."""
    x0, x1, z0, z1 = X(u0), X(u1), Z(v0), Z(v1); out = []
    for (ax, az), (bx, bz) in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
        L = math.hypot(bx - ax, bz - az); dx, dz = (bx - ax) / L, (bz - az) / L; p = (L - 2 * k) / n
        for i in range(n): out.append([(ax + dx * (k + (i + a) * p) - dz * b * k, az + dz * (k + (i + a) * p) + dx * b * k) for a, b in ((0, 0), (0, 1), (.78, 1), (.78, .36), (.36, .36), (.36, .68))])
        out.append([(ax, az), (bx, bz)])
    return out
def apart(points, inside):
    """Cut a line where it would cross a lit opening."""
    out, run = [], []
    for q in points:
        if inside(*q): out.append(run); run = []
        else: run.append(q)
    return [r for r in out + [run] if len(r) > 1]
def dense(a, b, n=60): return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]
in_box = lambda u0, v0, u1, v1: lambda x, z: X(u0) - .006 < x < X(u1) + .006 and Z(v0) - .006 < z < Z(v1) + .006
DIAMOND = [(0, -.32), (.33, -.02), (0, .28), (-.33, -.02)]; in_diamond = lambda x, z: abs(x) / .345 + abs(z + .02) / .315 < 1
def streams():  # the ribbons of SC-C001, carried over the ceiling
    out = []
    for i in range(9):
        x0 = -.40 + i * .1; line = [(max(-.42, min(.42, x0 + (.03 + .035 * ((i * 7) % 5) / 4) * math.sin(t * (.11 + .02 * (i % 3)) + i * 1.7))), Z(t / 60)) for t in range(61)]
        out += [(r, .011 if i % 3 else .004) for r in apart(line, in_box(.265, .28, .735, .66))]
    return out
def lit_frame(u0, v0, u1, v1, w, e=.0004): return [(u0, v0, u1, v0 + w / RD), (u0, v1 - w / RD, u1, v1), (u0, v0 + w / RD + e, u0 + w / RW, v1 - w / RD - e), (u1 - w / RW, v0 + w / RD + e, u1, v1 - w / RD - e)]  # openings that touch exactly leave Blender without a plate
def ray(i, cz=-.12, n=28):  # one lit slot of the sunburst ceiling
    a = 2 * math.pi * (i + .5) / n; c, s = math.cos(a), math.sin(a); lo, hi, b = .25, .5 if i % 2 else .56, .0095
    return [(c * q - s * w * b, cz + s * q + c * w * b) for q, w in ((lo, -1), (hi, -1), (hi, 1), (lo, 1))]

# plate: main surface; holes: lit openings (u0,v0,u1,v1[,corner radius]); bands: raised strips; bars: thin rails across an opening
CEILINGS = {
    'panel': dict(plate='satin', holes=[(.2, .2, .8, .8, .01)], spots=S4, spot=.036),
    'square': dict(plate='white', holes=[(.32, .29, .68, .71, .05)], spots=[(u, v) for u in (.09, .91) for v in (.12, .88)], vents=[(.15, .5), (.85, .5)]),
    'arch': dict(plate='wood', holes=[(.13, .08, .87, .92, .03)], vault=.09, across=[.3, .7], barmat='wood', barw=.022),
    'slats': dict(plate='mirrordark', lenses=[(.24, .76, .26 + .12 * i, .035) for i in range(5)], slots=[(u, v, .16, .05) for u in (.1, .9) for v in (.14, .5, .86)]),
    'cargo': dict(plate='satin', holes=[(.1, .14, .3, .34), (.7, .14, .9, .34), (.1, .66, .3, .86), (.7, .66, .9, .86)], fan=True, seams=[.5]),
    'sc-c06': dict(plate='gold', holes=[(.03, .04, .47, .48), (.53, .04, .97, .48), (.03, .52, .47, .96), (.53, .52, .97, .96)], bands=[(.485, .0, .515, 1, 'golddark', .018)], spots=[]),
    'sc-c07': dict(plate='satin', holes=[(.17, .17, .83, .83, .02)], vault=.08, along=[.17 + .66 * i / 5 for i in range(1, 5)], across=[.17 + .66 * i / 5 for i in range(1, 5)], barw=.008, spots=[(.08, .1), (.5, .08), (.92, .1), (.08, .5), (.92, .5), (.08, .9), (.5, .92), (.92, .9)]),
    'sc-c102': dict(plate='satin', holes=[(.2, .2, .8, .8, .01)], star=True, louvres=True),
    'sc-c103': dict(plate='satin', holes=[(.2, .2, .8, .8, .01)], star=True, spots=[(.1, .1), (.9, .1), (.1, .9), (.9, .9)]),
    'sc-c104': dict(plate='satin', holes=[(.04, .08, .43, .92), (.57, .08, .96, .92)], waves=[.18, .3, .42, .54, .66, .78], spots=[(.5, v) for v in (.14, .38, .62, .86)]),
    'cd-001': dict(plate='graphite', holes=[(.15, .07, .85, .93)], triple_along=[.24, .76], triple_across=[.15, .85], spots=S6),
    'cd-003': dict(plate='satin', holes=[(.02, .02, .36, .98), (.64, .02, .98, .98)], across=[.34, .67], barw=.03, spots=[(.5, .2), (.5, .5), (.5, .8)], spot=.05),
    'cd-004': dict(plate='graphite', holes=[(.22, .03, .78, .97)], vault=.1, triple_along=[.5], triple_across=[.5], spots=S6),
    'cd-005': dict(plate='gold', holes=[(.025, .03, .42, .97), (.58, .03, .975, .97)], across=[.5], barw=.012, bands=[(.42, .0, .58, 1, 'navy', .012)], spots=[(.5, .2), (.5, .8)], spot=.05),
    'cd-010': dict(plate='bronze', holes=[(.23, .02, .77, .98)], vault=.1, glow='goldglow', barmat='gold', triple_along=[.5], triple_across=[.5], spots=[(u, v) for u in (.11, .89) for v in (.17, .5, .83)]),
    'cd-012': dict(plate='satin', holes=[(.02, .03, .41, .97), (.59, .03, .98, .97)], across=[.53], barw=.014, bands=[(.41, .0, .59, 1, 'satin', .014)], spots=[(.5, .2), (.5, .8)], spot=.046),
    'cd-013': dict(plate='satin', holes=[(.27, .06, .73, .94)], coffer=.05, along=[.31, .69], across=[.12, .5, .88], barw=.01, spots=S4, spot=.046),
    'cd-014': dict(plate='satin', holes=[(.26, .08, .74, .92)], coffer=.05, across=[.5], barw=.012, spots=S4, spot=.046),
    'cd-016': dict(plate='graphite', holes=[(.015, .02, .455, .98), (.545, .02, .985, .98)], along=[.235, .765], across=[.34, .66], barw=.007, bands=[(.46, .0, .54, 1, 'mirrordark', .02)]),
    'cd-018': dict(plate='marble', holes=[(.015, .03, .37, .97), (.63, .03, .985, .97), (.43, .08, .57, .92)], across=[.5], skip=2, barw=.012, bands=[(.37, 0, .43, 1, 'marble', .016), (.57, 0, .63, 1, 'marble', .016)], lattice=(.43, .08, .57, .92)),
    'cd-019': dict(plate='wood', holes=[(.27, .05, .73, .325, .06), (.27, .3625, .73, .6375, .06), (.27, .675, .73, .95, .06)], slots=[(u, v, .2, .035) for u in (.12, .88) for v in (.19, .5, .81)]),
    # Glass & observation cabins: the viewer trims these to the shape of the glass.
    'sse-210': dict(plate='satin', holes=[(.24, .2, .76, .8, .004)], slots=[(u, v, .075, .075) for u in (.1, .9) for v in (.14, .5, .86)]),
    'sse-240': dict(plate='satin', slots=[(u, v, .2, .2) for u in (.24, .5, .76) for v in (.21, .5, .79)]),
    'sse-260': dict(plate='satin', polys=[ring(.5, .467, .27)], spots=[(.5 + .33 * math.cos(math.radians(a)), .467 + .352 * math.sin(math.radians(a))) for a in range(22, 382, 45)], spot=.034),
    'sc-h206': dict(plate='black', holes=[(.07, .02, .27, .98), (.73, .02, .93, .98)]),
    'glass-square': dict(plate='charcoal', holes=[(a, c, b, d) for a, b in ((.045, .42), (.58, .955)) for c, d in ((.045, .49), (.51, .955))], spots=[(.5, .29), (.5, .71)], spot=.034),
    'glass-dark': dict(plate='charcoal', holes=[(a, c, b, d) for a, b in ((.19, .255), (.27, .73), (.745, .81)) for c, d in ((.07, .49), (.51, .93))], spots=[(u, v) for u in (.095, .905) for v in (.22, .78)], spot=.034),
    'glass-white': dict(plate='charcoal', polys=[[(-.61, .55), (-.61, -.25), (-.30, -.56), (.30, -.56), (.61, -.25), (.61, .55)]], grid=[(-.008, .008, -.56, .55), (-.55, .55, -.29, -.274), (-.61, .61, -.008, .008), (-.61, .61, .27, .286)], slots=[(u, .36 + i * .087, .085, .036) for u in (.06, .94) for i in range(6)]),
    'glass-round': dict(plate='champagne', polys=[ray(i) for i in range(28)], spots=[(.5, .42), (.13, .78), (.87, .78)], spot=.05, rings=[(0, -.12, .115), (0, -.12, .165)]),
    # Cabins from the website's design pages.
    'sc-c61': dict(plate='gold', holes=[(.03, .03, .455, .97), (.545, .03, .97, .97)], along=[.2425, .7575], across=[.265, .5, .735], barw=.012, barmat='golddark', bands=[(.465, 0, .535, 1, 'gold', .022)]),
    'sc-c71': dict(plate='copper', holes=[(.11, a, .89, a + .22) for a in (.09, .39, .69)]),
    'sc-c13': dict(plate='steel', holes=[(.025, .03, .345, .97), (.655, .03, .975, .97)], across=[.34, .66], barw=.026, barmat='black', bands=[(.352, 0, .648, 1, 'black', .012)], spots=[(.5, v) for v in (.1, .26, .42, .58, .74, .9)], spot=.036),
    'sc-c042': dict(plate='charcoal', holes=[(a, c, b, d) for a, b in ((.03, .4925), (.5075, .97)) for c, d in ((.03, .325), (.34, .66), (.675, .97))]),
    'sc-h224': dict(plate='artglow', slots=[(.5, .035, 1.5, .014), (.5, .965, 1.5, .014), (.03, .5, .014, 1.374), (.97, .5, .014, 1.374)]),
    'sc-h225': dict(plate='taupe', spots=S4, spot=.03),
    'sc-h226': dict(plate='silver', slots=[(.5, .11, 1.27, .034), (.5, .89, 1.27, .034), (.11, .5, .034, 1.12), (.89, .5, .034, 1.12)]),
    'sc-h227': dict(plate='artglow'),
    # The rest of the SC-C collection and the SC-H home lifts.
    # strokes: thin bars (points, width, material[, height]); frames and panels hang below the plate; halo: light washing over the plate; cove: raised centre lit from its edge
    'sc-c001': dict(plate='graphite', through=True, bands=[(.23, 0, .77, 1, 'mirrordark', .002)], holes=[(.265, .28, .735, .66)], spots=S6, strokes=[(p, w, 'white', -.0036) for p, w in streams()]),
    'sc-c002': dict(plate='graphite', through=True, bands=[(.24, 0, .76, 1, 'mirrordark', .002)], polys=[DIAMOND], spots=S6, strokes=[([(s * x, -.75), (s * x, .75)], .0035, 'white', -.0036) for x in (.255, .30, .37) for s in (-1, 1)]),
    'sc-c003': dict(plate='graphite', through=True, bands=[(.23, 0, .77, 1, 'mirrordark', .002)], polys=[DIAMOND], spots=S6, strokes=[(r, .015, 'white', -.0036) for i in range(16) for r in apart(dense((-.4 + i * .0533, -.75), (-.4 + i * .0533, .75)), in_diamond)]),
    'sc-c004': dict(plate='satin', through=True, bands=[(.22, 0, .78, 1, 'mirrordark', .002)], holes=[(.27, .27, .73, .67)], spots=S6, strokes=[(r, w, 'white', -.0036) for cx, cz, q, w in ((0, -.48, .30, .004), (0, -.48, .22, .02), (0, .52, .30, .004), (0, .52, .2, .012), (-.1, .5, .38, .003)) for r in apart([(cx + q * math.cos(math.radians(a)), cz + q * math.sin(math.radians(a))) for a in range(-160, 170, 6)], lambda x, z: abs(x) > .44 or abs(z) > .745 or in_box(.27, .27, .73, .67)(x, z))]),
    'sc-c015': dict(plate='copper', frames=[(.17, .12, .83, .88, .055, .055, 'gold')], panels=[(.2, .15, .8, .85, -.012, -.002, 'goldmirror')], bulbs=[(.245, .2, .755, .8, 7, 6, .03, -.012)], spots=[(.085, .5), (.915, .5)], spot=.05),
    'sc-c037': dict(plate='graphite', holes=[(a, .07, a + .052, .93) for a in (.05, .125, .2, .748, .823, .898)], bands=[(.33, 0, .67, 1, 'mirrordark', .01)], strokes=[([(-.27, -.72 + i * .036), (.27, -.72 + i * .036)], .012, 'charcoal', -.013) for i in range(41)], spots=[(.5, .2), (.5, .5), (.5, .8)], spot=.05),
    'sc-c12': dict(plate='graphite', holes=[(.2, .05, .8, .95)], vault=.1, triple_along=[.5], triple_across=[.27, .73], spots=S6),
    'sc-c51': dict(plate='satin', holes=[(.08, .05, .452, .95), (.548, .05, .92, .95)], across=[.35, .65], barw=.01, bands=[(.466, 0, .534, 1, 'steel', .02)], strokes=[([(-.105, z), (.105, z)], .03, 'steel', -.012) for z in (-.45, -.15, .15, .45)]),
    'sc-c52': dict(plate='graphite', holes=[(.12, .09, .88, .91)], coffer=.012, strokes=[(p, .012, 'graphite', .012) for p in meander(.155, .13, .845, .87, 9, .055)] + [([(0, -.6), (0, .6)], .006, 'graphite', .014), ([(-.6, 0), (.6, 0)], .006, 'graphite', .014)], plaques=[([(0, -.17), (.18, 0), (0, .17), (-.18, 0)], 'charcoal', .002, .012)]),
    'sc-c54': dict(plate='charcoal', holes=[(a, c, a + .27, c + .27) for a in (.06, .365, .67) for c in (.06, .365, .67)], across=[c + .27 * i / 7 for c in (.06, .365, .67) for i in range(1, 7)], barw=.016, barmat='white'),
    'sc-c55': dict(plate='graphite', holes=[(a, c, a + .25, c + .265) for a in (.045, .705) for c in (.06, .3675, .675)], bands=[(.34, 0, .66, 1, 'mirrordark', .01)], frames=[(.38, .2, .62, .8, .012, .018, 'steel')], strokes=[([(-.165, -.42 + i * .042), (.165, -.42 + i * .042)], .016, 'steel', -.013) for i in range(21)], spots=[(.5, .1), (.5, .5), (.5, .9)]),
    'sc-c56': dict(plate='satin', spots=S4 + [(.5, .5)], spot=.05, along_seams=[.3, .7], vents=[(.06, .3), (.06, .7), (.94, .3), (.94, .7)]),
    'sc-c58': dict(plate='satin', holes=[(.19, .1, .81, .37, .008), (.19, .63, .81, .9, .008)], coffer=.02, spots=S6),
    'sc-c59': dict(plate='graphite', holes=lit_frame(.05, .05, .95, .95, .1) + [(.27, .25, .73, .75)], strokes=[(p, .012, 'graphite', .008) for p in ([(-.37, -.19), (.37, -.19)], [(-.37, .19), (.37, .19)], [(-.18, -.375), (-.18, .375)], [(.18, -.375), (.18, .375)], [(-.09, -.19), (-.09, .19)], [(.09, -.19), (.09, .19)], [(-.18, 0), (.18, 0)])], spots=[(.205, .2), (.795, .2), (.205, .8), (.795, .8)], spot=.03),
    'sc-c72': dict(plate='gold', holes=[(.21, .07, .79, .93)], coffer=.015, dots=[(u, .06 + i * .04, .0085) for u in (.145, .17, .83, .855) for i in range(23)], spots=S6),
    'sc-c73': dict(plate='white', holes=[(.07, .06, .37, .94)] + [(a, c, a + .035, d) for a, c, d in ((.47, .06, .62), (.55, .06, .94), (.63, .3, .94), (.71, .06, .74), (.79, .2, .94), (.87, .06, .5))]),
    'sc-c74': dict(plate='silver', holes=[(.244, .0, .254, 1), (.746, .0, .756, 1)], spots=[(.5, .5)], spot=.03),
    'sc-c75': dict(plate='satin', holes=[(.23, .06, .77, .94)], bands=[(.045, .06, .18, .94, 'black', .002), (.82, .06, .955, .94, 'black', .002)], strokes=[([(s * .72, -.63 + i * .03), (s * .52, -.63 + i * .03)], .009, 'graphite', -.006) for s in (-1, 1) for i in range(43)]),
    'sc-c76': dict(plate='satin', holes=[(.1, .06, .33, .94), (.67, .06, .9, .94)], bands=[(.39, 0, .61, 1, 'mirrordark', .008)], spots=[(.5, .18), (.5, .5), (.5, .82)], spot=.046),
    'sc-c77': dict(plate='black', holes=[(.05, .46, .6, .95), (.63, .24, .95, .95), (.05, .05, .42, .42), (.45, .24, .6, .42), (.45, .05, .95, .2)]),
    'sc-c78': dict(plate='black', holes=[(.025, .025, .975, .975)], panels=[(.13, .13, .87, .87, -.05, -.02, 'ink')], squares=[(u, v, .055) for u in (.24, .76) for v in (.24, .76)], squarey=-.05),
    'sc-c79': dict(plate='taupe', through=True, panels=[(.13, .11, .87, .89, -.045, -.03, 'taupe')], rim=(.15, .13, .85, .87, -.028), halo=[(.13, .11, .87, .89, .12, -.0008)], spots=[(u, v) for u in (.3, .7) for v in (.3, .7)], spotdrop=.045, spot=.036),
    'sc-c80': dict(plate='umber', holes=[(.1, .06, .9, .94)]),
    'sc-h209': dict(plate='mirrordark', holes=[(.24, .22, .76, .8)], spots=[(.5, .1), (.5, .91), (.1, .5), (.9, .5)], spot=.046),
    'sc-h212': dict(plate='copper', holes=[(.24, .1, .76, .9)], across=[.5], barmat='copper', spots=S4),
    'sc-h214': dict(plate='ink', holes=lit_frame(.055, .055, .945, .945, .008), spots=[(.5, .5)], spot=.046),
    'sc-h215': dict(plate='white', frames=[(0, 0, 1, 1, .022, .006, 'black')], spots=[(.5, .5)], spot=.046),
    'sc-h216': dict(plate='white', cove=(.2, .16, .8, .84, .075), spots=[(.1, .5), (.9, .5)], spot=.046),
    'sc-h217': dict(plate='putty', bands=[(.645, .0, .675, 1, 'black', .002)], strokes=[([(.256, a), (.256, b)], .026, 'glow', -.0045) for a, b in ((-.62, -.24), (-.1, .06), (.2, .58))], spots=[(.25, .5)], spot=.04),
    'sc-h218': dict(plate='putty', holes=[(.285, 0, .297, 1), (.703, 0, .715, 1)], bands=[(.305, 0, .695, 1, 'azurite', .004)], strokes=[([(-.8, -.16), (.8, -.16)], .012, 'steel', -.008)], spots=[(.5, .62)], spot=.046),
    'sc-h219': dict(plate='putty', holes=[(.004, 0, .016, 1), (.984, 0, .996, 1), (.29, .08, .312, .92)], halo=[(.0165, -.1, .9835, 1.1, -.16, -.0008)], spots=[(.7, .5)], spot=.046),
    'cd-020': dict(plate='steel', holes=[(.07, .08, .73, .26), (.77, .08, .93, .7), (.24, .3, .73, .7), (.07, .3, .2, .92), (.24, .74, .93, .92)], coffer=.03),
}
for n in CEILINGS:
    if n.startswith(('sc-c0', 'sc-c1', 'sc-c5', 'sc-c7', 'sc-c8', 'sc-h2')) and n not in ('sc-c06', 'sc-c07', 'sc-c102', 'sc-c103', 'sc-c104', 'sc-c13', 'sc-c042', 'sc-c71', 'sc-h206', 'sc-h224', 'sc-h225', 'sc-h226', 'sc-h227'): CEILINGS[n]['lens'] = True
def prism(outline, y0, y1):
    bm = bmesh.new(); a = [bm.verts.new(V(x, y0, z)) for x, z in outline]; b = [bm.verts.new(V(x, y1, z)) for x, z in outline]; n = len(outline)
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

def outline(h):
    u0, v0, u1, v1 = h[:4]; r = h[4] if len(h) > 4 else 0; w, d = (u1 - u0) * RW, (v1 - v0) * RD; cx, cz = X((u0 + u1) / 2), Z((v0 + v1) / 2)
    return [(cx + a, cz + b) for a, b in (soft(w, d, r, 6) if r else rect(w, d))]

def wash(u0, v0, u1, v1, reach, y):
    """Soft light on the plate around an edge (reach < 0: inside it); u runs from the edge outwards."""
    x0, x1, z0, z1 = X(u0), X(u1), Z(v0), Z(v1); r = reach; inner = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]; outer = [(x0 - r, z0 - r), (x1 + r, z0 - r), (x1 + r, z1 + r), (x0 - r, z1 + r)]
    inner, outer = ([(max(-RW / 2, min(RW / 2, x)), max(-RD / 2, min(RD / 2, z))) for x, z in q] for q in (inner, outer)); bm = bmesh.new(); layer = bm.loops.layers.uv.new('UVMap')
    for i in range(4):
        j = (i + 1) % 4; f = bm.faces.new([bm.verts.new(V(x, y, z)) for x, z in (inner[i], inner[j], outer[j], outer[i])])
        for l, u in zip(f.loops, (0, 0, 1, 1)): l[layer].uv = (u, .5)
    return finish(bm, 'halo', 'halo', uv='keep')

def hangings(s, cut, lit):
    """Everything a ceiling carries below or above its plate besides the lit openings."""
    out = []; level = T_PLATE + s.get('coffer', 0) - .02
    for st in s.get('strokes', []):
        path, w, mat = st[:3]; y = st[3] if len(st) > 3 else level; bar = sweep('stroke', [(x, y, z) for x, z in path], rect(w, .004), mat); (lit if mat == 'glow' else out).append(bar)
    for u0, v0, u1, v1, w, d, mat in s.get('frames', []):
        for a, b, c, e in ((X(u0), X(u1), Z(v0), Z(v0) + w), (X(u0), X(u1), Z(v1) - w, Z(v1)), (X(u0), X(u0) + w, Z(v0) + w, Z(v1) - w), (X(u1) - w, X(u1), Z(v0) + w, Z(v1) - w)): out.append(box('frame', a, b, -d, .002, c, e, mat, min(.003, d / 3), segments=3))
    for u0, v0, u1, v1, y0, y1, mat in s.get('panels', []):
        p = box('panel', X(u0), X(u1), y0, y1, Z(v0), Z(v1), mat, .003, segments=3); out.append(p)
        if s.get('through'): b = p.modifiers.new('cut', 'BOOLEAN'); b.object = cut; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; p.modifiers.move(1, 0)
    for pts, mat, y0, y1 in s.get('plaques', []): out.append(finish(prism(pts, y0, y1), 'plaque', mat, .002))
    for u0, v0, u1, v1, nx, nz, r, y in s.get('bulbs', []):
        for i in range(nx):
            for j in range(nz):
                at = (X(u0 + (u1 - u0) * i / (nx - 1)), y, Z(v0 + (v1 - v0) * j / (nz - 1)))
                lit.append(lathe('bulb', [(r * math.cos(math.radians(a)), -r * math.sin(math.radians(a))) for a in range(0, 90, 18)] + [(0, -r)], 'glow', 16, 'y', at)); out.append(lathe('cup', [(r * 1.22, .001), (r * 1.2, -.006), (r * 1.02, -.007)], 'gold', 16, 'y', at))
    for u, v, r in s.get('dots', []): lit.append(lathe('dot', [(r, -.0006), (r * .8, -.003), (0, -.004)], 'spot', 12, 'y', (X(u), 0, Z(v))))
    for u, v, w in s.get('squares', []):
        y = s.get('squarey', 0); x, z = X(u), Z(v); lit.append(box('lamp', x - w * .38, x + w * .38, y - .0025, y, z - w * .38, z + w * .38, 'spot', 0))
        for a, b, c, e in ((-.5, .5, -.5, -.38), (-.5, .5, .38, .5), (-.5, -.38, -.38, .38), (.38, .5, -.38, .38)): out.append(box('trim', x + a * w, x + b * w, y - .005, y, z + c * w, z + e * w, 'chrome', .001))
    if s.get('rim'):  # lamps hidden above a floating panel
        u0, v0, u1, v1, y = s['rim']
        for a, b, c, e in ((X(u0), X(u1), Z(v0), Z(v0) + .012), (X(u0), X(u1), Z(v1) - .012, Z(v1)), (X(u0), X(u0) + .012, Z(v0), Z(v1)), (X(u1) - .012, X(u1), Z(v0), Z(v1))): lit.append(box('rim', a, b, y, y + .006, c, e, 'glow', 0))
    for h in s.get('halo', []): out.append(wash(*h))
    if s.get('cove'):
        u0, v0, u1, v1, rise = s['cove']; k = .03; out.append(box('dome', X(u0) - k, X(u1) + k, rise, rise + .006, Z(v0) - k, Z(v1) + k, s['plate'], 0)); out.append(wash(u0 - .012, v0 - .012, u1 + .012, v1 + .012, -.24, rise - .001))
        for a, b, c, e in ((X(u0) - k, X(u1) + k, Z(v0) - k, Z(v0) - k + .004), (X(u0) - k, X(u1) + k, Z(v1) + k - .004, Z(v1) + k), (X(u0) - k, X(u0) - k + .004, Z(v0) - k, Z(v1) + k), (X(u1) + k - .004, X(u1) + k, Z(v0) - k, Z(v1) + k)): lit.append(box('cove', a, b, T_PLATE + .004, rise - .012, c, e, 'glow', 0))
    return out

T_PLATE = 0.03
def ceiling(name):
    s = CEILINGS[name]; parts, lit = [], []; T = 0.03
    plate = box('plate', -RW / 2, RW / 2, 0, T, -RD / 2, RD / 2, s['plate'], 0.0016)
    holes = [outline(h) for h in s.get('holes', [])]; cutters = list(holes) + [lens(a, b, v, k) for a, b, v, k in s.get('lenses', [])]
    cutters += [[(X(u) + a, Z(v) + b) for a, b in soft(w, d, 0.006)] for u, v, w, d in s.get('slots', [])] + s.get('polys', [])
    if s.get('cove'): cutters.append(outline(s['cove'][:4]))
    spots, sr = s.get('spots', []), s.get('spot', 0.042)
    bm = bmesh.new()
    for c in cutters + [[(X(u) + sr * .8 * math.cos(i * math.pi / 16), Z(v) + sr * .8 * math.sin(i * math.pi / 16)) for i in range(32)] for u, v in spots]:
        p = prism(c, -0.05, T + 0.05); m = bpy.data.meshes.new('t'); p.to_mesh(m); p.free(); bm.from_mesh(m)
    cut = finish(bm, 'cut', 'cut')
    mod = plate.modifiers.new('cut', 'BOOLEAN'); mod.object = cut; mod.operation = 'DIFFERENCE'; mod.solver = 'EXACT'; plate.modifiers.move(1, 0)
    for u0, v0, u1, v1, mat, drop in s.get('bands', []):
        band = box('band', X(u0), X(u1), -drop, 0.012, Z(v0), Z(v1), mat, 0.004, segments=3)
        if spots or s.get('through'): b = band.modifiers.new('cut', 'BOOLEAN'); b.object = cut; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; band.modifiers.move(1, 0)
        parts.append(band)
    parts.insert(0, plate); rise, depth = s.get('vault', 0), T + s.get('coffer', 0); drop = max([b[5] for b in s.get('bands', [])] or [0])
    # Light diffusers sit above the plate; vaulted ones curve upwards.
    height = lambda u, h: depth - 0.012 + rise * math.sin(math.pi * min(1, max(0, (u - h[0]) / (h[2] - h[0]))))
    for i, h in enumerate(s.get('holes', [])):
        bm = bmesh.new(); n = 24 if rise else 1; e = 0.004; prev = None
        for k in range(n + 1):
            u = h[0] + (h[2] - h[0]) * k / n; x = X(u) + (-e if k == 0 else e if k == n else 0); row = [bm.verts.new(V(x, height(u, h), Z(h[1]) - e)), bm.verts.new(V(x, height(u, h), Z(h[3]) + e))]
            if prev: bm.faces.new((prev[0], row[0], row[1], prev[1]))
            prev = row
        g = finish(bm, 'glow', s.get('glow', 'glow')); lit.append(g)
        if rise or depth > T:  # side walls of the recess
            for z in (Z(h[1]), Z(h[3])):
                bm = bmesh.new(); low = [bm.verts.new(V(X(h[0] + (h[2] - h[0]) * k / 24), T - .004, z)) for k in range(25)]; top = [bm.verts.new(V(X(h[0] + (h[2] - h[0]) * k / 24), height(h[0] + (h[2] - h[0]) * k / 24, h) + .002, z)) for k in range(25)]
                for k in range(24): bm.faces.new((low[k], low[k + 1], top[k + 1], top[k]))
                parts.append(finish(bm, 'reveal', s['plate'] if s['plate'] != 'graphite' else 'satin'))
            if depth > T:
                for x in (X(h[0]), X(h[2])): parts.append(box('reveal', x - .0015, x + .0015, T - .004, depth, Z(h[1]), Z(h[3]), s['plate'], 0))
    if s.get('lenses') or s.get('slots') or s.get('polys'):
        lit.append(box('glow', X(.01), X(.99), .005, .007, Z(.02), Z(.98), 'glow', 0))
    parts += hangings(s, cut, lit)
    bw, bm_ = s.get('barw', .009), s.get('barmat', 'steel')
    trip = lambda c: [c - .024, c, c + .024]
    along = [(u, bw) for u in s.get('along', [])] + [(x, .010) for u in s.get('triple_along', []) for x in trip(u)]
    across = [(v, bw) for v in s.get('across', [])] + [(x, .010) for v in s.get('triple_across', []) for x in trip(v)]
    for i, h in enumerate(s.get('holes', [])):
        if s.get('skip') == i: continue
        level = (lambda u: height(u, h) - 0.012) if rise else (lambda u: depth - 0.02)
        for u, w in along:
            if h[0] < u < h[2]: parts.append(box('bar', X(u) - w / 2, X(u) + w / 2, level(u) - .006, level(u) + .006, Z(h[1]), Z(h[3]), bm_, .0015))
        for v, w in across:
            if h[1] < v < h[3]: parts.append(sweep('bar', [(X(h[0] + (h[2] - h[0]) * k / 24), level(h[0] + (h[2] - h[0]) * k / 24), Z(v)) for k in range(25 if rise else 2)] if rise else [(X(h[0]), level(0), Z(v)), (X(h[2]), level(0), Z(v))], rect(w, .012), bm_, bevel=.0015))
        for v in s.get('waves', []):
            for flip in (1, -1): parts.append(sweep('bar', [(X(h[0] + (h[2] - h[0]) * k / 48), level(0), Z(v) + flip * .012 * math.sin(k / 48 * math.pi * 6)) for k in range(0, 49, 2)], rect(.006, .008), 'steel'))
        if s.get('star'):
            c = [(X(.5), Z(.5))]; e0, e1 = X(.2), X(.8); f0, f1 = Z(.2), Z(.8)
            for sx in (-1, 1):
                for off in (0, .02, .04):
                    parts.append(sweep('bar', [(sx * (.05 + off + .22 * abs(t) ** 1.8), level(0), t * (f1)) for t in [i / 16 - 1 for i in range(33)]], rect(.008, .01), 'steel'))
                    parts.append(sweep('bar', [(t * e1, level(0) - .002, sx * (.05 + off + .22 * abs(t) ** 1.8)) for t in [i / 16 - 1 for i in range(33)]], rect(.008, .01), 'steel'))
    if s.get('louvres'):
        for u in (.1, .9):
            for i in range(15): parts.append(box('louvre', X(u) - .07, X(u) + .07, -.012, .004, Z(.14 + i * .051) - .008, Z(.14 + i * .051) + .008, 'steel', .003))
    if s.get('lattice'):
        u0, v0, u1, v1 = s['lattice']; w = (u1 - u0) * RW; n = 6; step = (v1 - v0) * RD / n
        for i in range(n):
            z = Z(v0) + step * (i + .5); cx = X((u0 + u1) / 2); q = [(cx, z - step * .42), (cx + w * .28, z), (cx, z + step * .42), (cx - w * .28, z)]
            for a, b in zip(q, q[1:] + q[:1]): parts.append(sweep('bar', [(a[0], .008, a[1]), (b[0], .008, b[1])], rect(.007, .012), 'steel'))
            for sx in (-1, 1): parts.append(sweep('bar', [(cx + sx * w * .28, .008, z), (cx + sx * w * .5, .008, z)], rect(.007, .012), 'steel'))
    for u, v in s.get('vents', []):
        for i in range(5): parts.append(box('vent', X(u) + (i - 2) * .016 - .004, X(u) + (i - 2) * .016 + .004, -.0012, .002, Z(v) - .13, Z(v) + .13, 'black', 0))
    for x0, x1, z0, z1 in s.get('grid', []): parts.append(box('bar', x0, x1, -.003, .004, z0, z1, 'black', 0))
    for x, z, r in s.get('rings', []): parts.append(lathe('ring', [(r - .005, .001), (r - .004, -.004), (r + .004, -.004), (r + .005, .001)], 'steel', 56, 'y', (x, 0, z)))
    for u in s.get('along_seams', []): parts.append(box('seam', X(u) - .002, X(u) + .002, -.0006, .002, -RD / 2, RD / 2, 'black', 0))
    for u in s.get('seams', []): parts.append(box('seam', X(u) - .002, X(u) + .002, -.0006, .002, -RD / 2, RD / 2, 'black', 0))
    if s.get('fan'):
        for r in (.03, .055, .08, .105): parts.append(lathe('fan', [(r - .005, -.004), (r + .005, -.004), (r + .005, .002), (r - .005, .002), (r - .005, -.004)], 'steel'))
        parts.append(lathe('fan', [(0, -.0008), (.112, -.0008), (.112, .001)], 'black'))
    whole = join('ceiling', parts); join('light', lit) if lit else None
    assert len(whole.data.polygons) > 5, f'{name}: the plate was lost while cutting'
    bpy.data.objects.remove(cut)
    for i, (u, v) in enumerate(spots):  # round fittings stay round: the viewer cancels the cabin stretch on these nodes
        ring = lathe('ring', [(sr * .80, .018), (sr * .82, 0), (sr * .86, -.004), (sr, -.0045), (sr * 1.08, -.003), (sr * 1.1, .0015)], 'chrome', 40)
        if s.get('lens'): inner, light = [(sr * .82, .001), (sr * .74, .006)], [(sr * .76, .0055), (0, .0055)]  # a frosted lens close to the face
        else: inner, light = [(sr * .82, .001), (sr * .56, .02)], [(sr * .57, .0195), (0, .0195)]
        cone = lathe('cone', inner, 'reflector', 40); lamp = lathe('lamp', light, 'lens' if s.get('lens') else 'spot', 40)
        o = join(f'spot_{i}', [ring, cone, lamp]); o.location = V(X(u), -s['spotdrop'] if 'spotdrop' in s else -drop if s.get('bands') and any(b[0] < u < b[2] for b in s['bands']) else 0, Z(v))
    stray = [o.name for o in bpy.data.objects if o.name not in ('ceiling', 'light') and not o.name.startswith('spot_')]
    assert not stray, f'{name}: pieces left loose in the middle of the ceiling: {stray}'

# ---------------------------------------------------------------- handrails: x along the wall, z away from it
AX = 0.066
def arc(cx, cz, r, a0, a1, n=12, y=0): return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), y, cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def rose(mat, y=0, x=0, r=.03): return lathe('rose', [(0, .0075), (r * .8, .0075), (r * .95, .006), (r, .003), (r, 0)], mat, 36, 'z', (x, y, 0))
def elbow(mat, r, y=0): # wall rose, curved arm, saddle under the bar
    drop = r + .034; path = [(0, y - drop, .004)] + [(0, y - drop + .022 - .022 * math.cos(math.radians(a)), AX - .022 + .022 * math.sin(math.radians(a))) for a in range(0, 91, 10)] + [(0, y - r + .002, AX)]
    return [rose(mat, y - drop), sweep('arm', path, circle(.0075, 16), mat, up=(1, 0, 0)), box('saddle', -.02, .02, y - r - .004, y - r + .003, AX - .009, AX + .009, mat, .002)]
def standoff(mat, r, y=0): return [rose(mat, y, 0, .021), lathe('post', [(.0095, .004), (.0095, AX - r * .6)], mat, 20, 'z', (0, y, 0))]
bar = lambda x0, x1, r, mat, y=0, name='bar': lathe(name, [(r, x0), (r, x1)], mat, 32, 'x', (0, y, AX))
dome = lambda x, r, mat, y=0, k=.35: lathe('dome', [(0, x - r * k)] + [(r * math.sin(math.radians(a)), x - r * k * math.cos(math.radians(a))) for a in range(15, 91, 15)], mat, 32, 'x', (0, y, AX))
collar = lambda x0, x1, r, mat, y=0: lathe('collar', [(r * .97, x0), (r * 1.1, x0 + .0015), (r * 1.13, x0 + .004), (r * 1.13, x1 - .004), (r * 1.1, x1 - .0015), (r * .97, x1)], mat, 32, 'x', (0, y, AX))
openend = lambda x, r, mat, y=0: [lathe('rim', [(r, x + .002), (r * .97, x), (r * .86, x), (r * .84, x + .004)], mat, 32, 'x', (0, y, AX)), lathe('bore', [(r * .85, x + .003), (0, x + .003)], 'black', 32, 'x', (0, y, AX))]
def flat_return(h, t, mat):
    r = .045; path = [(t / 2, 0, 0)] + [(t / 2 + r - r * math.cos(math.radians(a)), 0, AX - r + r * math.sin(math.radians(a))) for a in range(0, 91, 9)] + [(.16, 0, AX)]
    return sweep('bar', path, rect(t, h), mat, bevel=.0022)
RAILS = {  # name: (end pieces, end length, 1 m middle, bracket)
    'hr-05': lambda: ([bar(.002, .1, .019, 'steel'), *openend(0, .019, 'steel')], [bar(0, 1, .019, 'steel')], elbow('steel', .019)),
    'hr-06': lambda: ([p for y in (-.052, 0, .052) for p in (bar(.002, .1, .016, 'steel', y), *openend(0, .016, 'steel', y))], [bar(0, 1, .016, 'steel', y) for y in (-.052, 0, .052)], [box('spine', -.006, .006, -.075, .075, AX - .03, AX - .014, 'steel', .003), *standoff('steel', .05, -.03), *standoff('steel', .05, .03)]),
    'hr-08-1': lambda: ([box('bar', 0, .1, -.03, .03, AX - .006, AX + .006, 'satinbar', .0025)], [box('bar', 0, 1, -.03, .03, AX - .006, AX + .006, 'satinbar', 0)], standoff('steel', .006)),
    'hr-08': lambda: ([flat_return(.052, .008, 'satinbar')], [box('bar', 0, 1, -.026, .026, AX - .004, AX + .004, 'satinbar', 0)], []),
    'hr-09': lambda: ([bar(.002, .2, .019, 'steel'), *openend(0, .019, 'steel'), collar(.196, .206, .019, 'rubber')], [bar(0, 1, .0205, 'rubber')], elbow('steel', .019)),
    'hr-10': lambda: ([sweep('bar', [(0.019, 0, .002)] + [(.019 + .047 - .047 * math.cos(math.radians(a)), 0, AX - .047 + .047 * math.sin(math.radians(a))) for a in range(0, 91, 7)] + [(.16, 0, AX)], circle(.019, 28), 'chrome'), rose('chrome', 0, .019, .036)], [bar(0, 1, .019, 'chrome')], []),
    'hr-17': lambda: ([bar(0, .1, .0175, 'brass'), dome(0, .0175, 'brass')], [bar(0, 1, .0175, 'brass')], standoff('brass', .0175)),
    'hr-18': lambda: ([bar(0, .2, .0185, 'brass'), dome(0, .0185, 'brass'), collar(.188, .204, .0185, 'brass')], [bar(0, 1, .0165, 'crystal'), bar(0, 1, .005, 'crystalcore')], []),
    'hr-19': lambda: ([bar(0, .1, .0205, 'timber'), dome(0, .0205, 'timber', 0, .25)], [bar(0, 1, .0205, 'timber')], [collar(-.035, .035, .0205, 'brass'), *standoff('brass', .0205)]),
    'hr-20': lambda: ([p for y in (-.036, 0, .036) for p in (bar(0, .1, .0105, 'chrome', y), dome(0, .0115, 'brass', y, .6))], [bar(0, 1, .0105, 'chrome', y) for y in (-.036, 0, .036)], [collar(-.009, .009, .0125, 'brass', y) for y in (-.036, 0, .036)] + [box('spine', -.008, .008, -.05, .05, AX - .024, AX - .012, 'brass', .003), *standoff('brass', .03)]),
}
ENDS = {'hr-08': .16, 'hr-10': .16, 'hr-09': .2, 'hr-18': .2}
def rail(name):
    end, mid, bracket = RAILS[name]()
    join('end', end); join('mid', mid)
    if name == 'hr-18': bracket = standoff('brass', .0185)
    if bracket: join('bracket', bracket)

# ---------------------------------------------------------------- operating panels, from the flattened photos
PANELS = {  # size in metres, picture size, buttons (x, y, r, lift), screens (x0, y0, x1, y1), keys
    'cop-01': (1.28, 219, 1400, [(110, 540, 16, .5), (72, 627, 19, .6), (147, 627, 19, .6), (110, 769, 19, .6), (110, 879, 19, .6), (110, 987, 19, .6), (72, 1116, 19, .6), (147, 1116, 19, .6)], [(57, 90, 167, 284)], [(71, 1277, 20), (149, 1277, 20)]),
    'cop-02': (1.28, 178, 1400, [(88, 532, 25, 2.4)] + [(x, y, 23, 2.4) for y in (596, 661, 725, 789, 851, 913, 975, 1036, 1161) for x in (52, 124)] + [(88, 1098, 23, 2.4)], [(27, 126, 149, 343)], [(52, 1222, 21), (124, 1222, 21)]),
    'tablet': (.30, 520, 900, [], [(28, 28, 492, 872)], []),
    'hb-01': (.34, 220, 1400, [(108, 1010, 71, .5), (108, 1212, 71, .5)], [(24, 129, 194, 361)], [(108, 33, 9), (108, 1359, 9)]),
    'hb-02': (.30, 355, 1400, [(176, 912, 58, 1.6), (176, 1088, 58, 1.6)], [], []),
}
def panel(name):
    H, pw, ph, buttons, screens, keys = PANELS[name]; k = H / ph; W = pw * k; uv = (W, H); T = .012 if name.startswith('cop') else .016
    P = lambda x, y: ((x - pw / 2) * k, (ph / 2 - y) * k); parts = []
    if name == 'hb-02':
        parts += [box('face', -W / 2, W / 2, -H / 2, (ph / 2 - 616) * k, 0, T, 'face', .0012, uv=uv), box('glass', -W / 2, W / 2, (ph / 2 - 613) * k, H / 2, 0, T + .0015, 'blackglass', .0012, uv=uv)]
    else: parts.append(box('face', -W / 2, W / 2, -H / 2, H / 2, 0, T, 'face', .0016, segments=3, uv=uv))
    for x0, y0, x1, y1 in screens:
        a, b = P(x0, y0), P(x1, y1); parts.append(box('screen', a[0], b[0], b[1], a[1], T - .002, T + .0009, 'screen', .0006, uv=uv))
    for x, y, r, lift in buttons:
        cx, cy = P(x, y); R, l = r * k, lift / 1000; parts.append(lathe('button', [(R, T - .001), (R, T + l * .6), (R * .95, T + l), (R * .8, T + l), (0, T + l * .92)], 'button', 32, 'z', (cx, cy, 0), uv=uv))
    for x, y, r in keys:
        cx, cy = P(x, y); R = r * k; parts.append(lathe('key', [(R, T - .001), (R, T + .0012), (R * .9, T + .0022), (R * .5, T + .0024), (0, T + .0022)], 'button', 28, 'z', (cx, cy, 0), uv=uv))
    join('panel', parts)

# ---------------------------------------------------------------- one-metre trims, stretched along one axis by the viewer
def trims():
    prof = lambda name, pts, mat, along, **k: finish(_extrude(pts, along), name, mat, **k)
    def _extrude(pts, along):
        bm = bmesh.new(); f = {'x': lambda a, b, t: V(t, a, b), 'y': lambda a, b, t: V(a, t, b), 'z': lambda a, b, t: V(a, b, t)}[along]
        a = [bm.verts.new(f(p[0], p[1], 0)) for p in pts]; b = [bm.verts.new(f(p[0], p[1], 1)) for p in pts]; n = len(pts)
        bm.faces.new(a); bm.faces.new(b[::-1])
        for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
        return bm
    # Skirting (y, z): recessed foot, bevelled top. Runs along x, wall at z=0.
    join('skirting', [prof('s', [(0, 0), (0, .008), (.012, .008), (.012, .014), (.088, .014), (.094, .011), (.096, .006), (.096, 0)], 'satin', 'x')])
    # Shadow line and trim where wall meets ceiling (y down from the ceiling).
    join('cornice', [prof('c', [(-.004, 0), (-.004, .005), (-.018, .005), (-.018, .013), (-.030, .013), (-.034, .009), (-.034, 0)], 'satin', 'x')])
    # Rounded corner post (x, z) for the back corners.
    q = [(0, 0), (.034, 0)] + [(.034 - .034 * math.sin(math.radians(a)) * 1.0 + 0, .034 - .034 * math.cos(math.radians(a))) for a in range(0, 91, 9)][1:] + [(0, .034)]
    join('corner', [prof('p', q, 'satin', 'y', angle=60)])
    # Door surround (x outwards from the opening, z towards the lobby).
    arch = [(0, -.09), (0, .016), (.004, .02), (.056, .02), (.06, .016), (.06, 0), (.06, -.09)]
    join('jamb', [prof('j', arch, 'satin', 'y', angle=50)]); join('head', [prof('h', [(p[0], p[1]) for p in arch], 'satin', 'x', angle=50)])
    # Grooved aluminium threshold (y, z).
    pts = [(-.02, 0), (0, 0)]; z = .012
    for _ in range(3): pts += [(0, z), (-.009, z + .001), (-.009, z + .008), (0, z + .009)]; z += .016
    pts += [(0, .062), (-.02, .062)]; join('sill', [prof('t', pts, 'alu', 'x', angle=20)])
    # Rubber edge for door leaves.
    join('seal', [prof('e', [(-.003, -.004), (.003, -.004), (.003, .004), (-.003, .004)], 'black', 'y')])


# ---------------------------------------------------------------- Step 1 machine room: schematic, not a manufacturer's product
def extrude_y(outline, y0, y1): return prism(outline, y0, y1)

def machine_room():
    ring = lambda r, n, y0, y1, mat, seg=6, size=.012: [lathe('bolt', [(0, y1), (size * .9, y1), (size, y1 - .002), (size, y0)], mat, seg, 'y', (r * math.cos(2 * math.pi * (i + .5) / n), 0, r * math.sin(2 * math.pi * (i + .5) / n))) for i in range(n)]
    # Motor: shaft along y (towards the sheave = +y), up = +x. Real frames carry their cooling fins lengthways.
    fins = 52; outline = []
    for i in range(fins):
        a = 2 * math.pi * i / fins; h = .5 * 2 * math.pi / fins
        for t, r in ((-.5, .368), (-.24, .372), (-.2, .403), (.2, .403), (.24, .372)): outline.append(((r) * math.cos(a + t * 2 * h), r * math.sin(a + t * 2 * h)))
    parts = [finish(extrude_y(outline, -.255, .27), 'body', 'machine', angle=30)]
    parts.append(lathe('front', [(0, .375), (.12, .375), (.135, .368), (.14, .335), (.2, .33), (.3, .318), (.372, .312), (.408, .305), (.414, .298), (.414, .272), (.408, .265), (.3, .265)], 'machine', 56))
    parts.append(lathe('cowl', [(.36, -.245), (.398, -.25), (.402, -.256), (.402, -.398), (.392, -.422), (.366, -.434), (.235, -.434), (.228, -.43)], 'machine', 56))
    parts.append(lathe('dark', [(.0, -.41), (.3, -.41)], 'black', 48))
    for r in (.05, .085, .12, .155, .19, .225): parts.append(lathe('grille', [(r, -.431), (r + .011, -.431), (r + .011, -.424), (r, -.424), (r, -.431)], 'machine', 28))
    for i in range(6):
        a = math.pi * i / 3; c, q = math.cos(a), math.sin(a); parts.append(sweep('spoke', [(.04 * c, -.427, .04 * q), (.24 * c, -.427, .24 * q)], rect(.012, .008), 'machine'))
    parts.append(lathe('encoder', [(0, -.52), (.058, -.52), (.064, -.514), (.064, -.43)], 'black', 40)); parts.append(lathe('encoderring', [(.066, -.452), (.066, -.446), (.063, -.446), (.063, -.452), (.066, -.452)], 'steel', 40))
    parts += ring(.392, 8, .30, .318, 'steel'); parts += ring(.105, 6, .37, .382, 'steel', size=.009)
    parts += [box('terminal', .372, .535, -.135, .135, -.12, .12, 'machine', .012, segments=3), box('lid', .533, .56, -.143, .143, -.128, .128, 'machine', .008, segments=3)]
    for a in (-.118, .118):
        for b in (-.103, .103): parts.append(lathe('screw', [(0, .0), (.009, .0), (.009, -.006)], 'steel', 12, 'x', (.563, a, b)))
    for a in (-.07, 0, .07): parts.append(lathe('gland', [(0, .038), (.012, .038), (.016, .032), (.024, .03), (.024, 0)], 'black', 12, 'z', (.46, a, .118))); parts.append(sweep('lead', [(.46, a, .15), (.455, a - .01, .22), (.38, a - .03, .33), (.2, a - .05, .43), (-.05, a - .06, .46), (-.38, a - .06, .47)], circle(.0105, 10), 'black'))
    parts.append(sweep('eye', [(.44 + .034 * math.cos(math.radians(t)), .21, .034 * math.sin(math.radians(t))) for t in range(0, 361, 20)], circle(.009, 10), 'steel', caps=False, up=(0, 1, 0)))
    parts.append(box('nameplate', -.05, .05, -.09, .09, .398, .407, 'plate', .001)); join('motor', parts)

    # Traction sheave drawn at radius 1, saved at 0.9 (the viewer scales it): four undercut grooves, webbed wheel, yellow guard edges.
    pts = [(.88, -.19), (1.034, -.19), (1.034, -.176)]
    for c in (-.15, -.05, .05, .15): pts += [(1.034, c - .019), (1.0, c - .011), (.982, c - .006), (.982, c + .006), (1.0, c + .011), (1.034, c + .019)]
    pts += [(1.034, .19), (.88, .19), (.86, .16), (.86, -.16), (.88, -.19)]
    rim = lathe('rim', [(r, y) for r, y in pts], 'iron', 64); edge = [lathe('edge', [(.935, s * .1905), (1.0345, s * .1905), (1.0345, s * .178)], 'safety', 64) for s in (-1, 1)]
    web = lathe('web', [(0, .03), (.88, .03), (.88, -.03), (0, -.03)], 'iron', 72); bm = bmesh.new()
    for i in range(6):
        a = math.pi * i / 3; p = prism([(.55 * math.cos(a) + .19 * math.cos(t * math.pi / 14), .55 * math.sin(a) + .19 * math.sin(t * math.pi / 14)) for t in range(28)], -.1, .1); m = bpy.data.meshes.new('t'); p.to_mesh(m); p.free(); bm.from_mesh(m)
    cut = finish(bm, 'cut', 'iron'); mod = web.modifiers.new('cut', 'BOOLEAN'); mod.object = cut; mod.operation = 'DIFFERENCE'; mod.solver = 'EXACT'
    hub = lathe('hub', [(0, .2), (.12, .2), (.13, .19), (.2, .175), (.24, .15), (.24, -.15), (.2, -.175), (.13, -.19), (.12, -.2), (0, -.2)], 'iron', 48)
    solidify(web); bpy.data.objects.remove(cut); web['shade'], web['uv'] = 35, 'world'
    wheel = join('sheave', [rim, web, hub, *edge, *ring(.185, 8, .16, .186, 'steel', size=.016)])
    for v in wheel.data.vertices: v.co.x *= .9; v.co.y *= .9
    for uv in wheel.data.uv_layers[0].data: uv.uv *= .9

    # Controller cabinet, 800 x 2000 x 400, centred.
    d = .2; parts = [box('shell', -.4, .4, -1, 1, -d, d - .018, 'cabinet', .006, segments=3), box('foot', -.392, .392, -1, -.93, -d + .004, d - .012, 'black', .001)]
    for s in (-1, 1):
        x0, x1 = (-.394, -.0025) if s < 0 else (.0025, .394); parts.append(box('door', x0, x1, -.922, .992, d - .02, d, 'cabinet', .004, segments=3))
        for y in (-.7, .02, .74): parts.append(lathe('hinge', [(0, .035), (.008, .035), (.008, -.035), (0, -.035)], 'steel', 14, 'y', (s * .398, y, d - .004)))
        for group in (-.82, .62):
            for i in range(9): parts.append(box('louvre', s * .2 - .11, s * .2 + .11, group + i * .02, group + i * .02 + .007, d - .001, d + .005, 'cabinet', 0)); parts.append(box('slot', s * .2 - .108, s * .2 + .108, group + i * .02 - .006, group + i * .02, d - .001, d + .0008, 'black', 0))
    parts += [box('handle', .03, .062, -.12, .12, d, d + .012, 'black', .004), box('lever', .037, .055, -.095, .06, d + .012, d + .03, 'steel', .005, segments=3), lathe('lock', [(0, .008), (.011, .008), (.012, 0)], 'steel', 20, 'z', (.046, .092, d + .011))]
    for i, mat in enumerate(('lampgreen', 'lampgreen', 'lampred')): parts += [lathe('ring', [(.017, 0), (.017, .006), (.0125, .008)], 'steel', 24, 'z', (-.32 + i * .055, .49, d)), lathe('lamp', [(0, .0135), (.009, .011), (.0125, .006), (.0125, 0)], mat, 24, 'z', (-.32 + i * .055, .49, d))]
    for x in (-.32, .32): parts.append(sweep('eye', [(x + .022 * math.cos(math.radians(t)), .972 + .022 * math.sin(math.radians(t)), 0) for t in range(0, 361, 24)], circle(.005, 8), 'steel', caps=False, up=(0, 0, 1)))
    join('cabinet', parts)

    # Machine bed, 1900 x 150 x 1600: two I-beams on cross channels with a base plate.
    ibeam = [(-.05, -.075), (.05, -.075), (.05, -.064), (.006, -.06), (.006, .06), (.05, .064), (.05, .075), (-.05, .075), (-.05, .064), (-.006, .06), (-.006, -.06), (-.05, -.064)]
    parts = [sweep('beam', [(-.95, 0, z), (.95, 0, z)], ibeam, 'machinedark', angle=25) for z in (-.72, 0, .72)] + [sweep('cross', [(x, -.006, -.71), (x, -.006, .71)], [(a, b * .86) for a, b in ibeam], 'machinedark', angle=25) for x in (-.86, .86)]
    parts.append(box('plate', -.72, .92, .066, .0755, -.7, .7, 'machinedark', .002))
    for x in (-.86, .86):
        for z in (-.72, .72): parts.append(box('pad', x - .07, x + .07, -.0755, -.066, z - .07, z + .07, 'black', .002)); parts.append(lathe('bolt', [(0, .092), (.014, .092), (.014, .074)], 'steel', 6, 'y', (x, 0, z)))
    join('bed', parts)

    # Overspeed governor: small grooved wheel in a bracket; wheel axis = x, centred on the wheel.
    parts = [lathe('wheel', [(.05, -.02), (.135, -.02), (.16, -.022), (.164, -.018), (.156, -.004), (.156, .004), (.164, .018), (.16, .022), (.135, .02), (.05, .02)], 'safety', 56, 'x'), lathe('hub', [(0, -.045), (.035, -.045), (.04, -.04), (.04, .04), (.035, .045), (0, .045)], 'steel', 32, 'x')]
    parts += [box('web', -.006, .006, -.012, .012, -.14, .14, 'iron', .002), box('web', -.006, .006, -.14, .14, -.012, .012, 'iron', .002)]
    for s in (-1, 1): parts.append(box('cheek', s * .05 - .004, s * .05 + .004, -.45, .03, -.045, .045, 'machinedark', .003))
    parts += [box('base', -.075, .075, -.45, -.438, -.12, .12, 'machinedark', .003), box('switch', -.035, .035, .1, .2, -.2, -.13, 'machine', .006, segments=3), box('guard', -.052, .052, -.2, -.188, -.05, .05, 'machinedark', .002)]
    join('governor', parts)

BUILDERS = {**{n: lambda n=n: ceiling(n) for n in CEILINGS}, **{n: lambda n=n: rail(n) for n in RAILS}, **{n: lambda n=n: panel(n) for n in PANELS}, 'trims': trims, 'machine-room': machine_room}
if __name__ == '__main__':
    for name in sys.argv[1:] or BUILDERS:
        reset(); BUILDERS[name](); export(name)
        tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
        print(f'PART {name:9} {tris:6} triangles {(OUT / (name + ".glb")).stat().st_size // 1024:4} KB', flush=True)

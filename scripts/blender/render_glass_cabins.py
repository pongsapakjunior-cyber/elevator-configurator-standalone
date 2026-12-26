"""Models the glass & observation cabins in Blender and renders their collection pictures.

Run: python render_glass_cabins.py [name ...] [--draft] [--out DIR]   writes assets/decorations/<name>.webp

Follows the "Door & Cabin Decoration (Glass & Observation)" brochure page by eye: shapes, ceilings and finishes.
Not manufacturing data. Metres; x = width, -y = towards the viewer, z = up; the cabin floor is z = 0.
"""
import math, sys
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
GLASS0, GLASS1 = .1, 2.2   # the glazed band
HEAD, SOFFIT = 3.05, 2.28  # top of the upper fascia, ceiling height

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()

MATS = {}
def material(name):
    if name in MATS: return MATS[name]
    m = MATS[name] = bpy.data.materials.new(name); m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links; b = nodes['Principled BSDF']
    def put(**k):
        for key, value in k.items(): b.inputs[key.replace('_', ' ')].default_value = (*value, 1) if isinstance(value, tuple) else value
    if name in ('satin', 'steel', 'wall', 'dark'):  # sheet metal, finely brushed along the height
        base, rough = {'satin': ((.62, .62, .63), .36), 'steel': ((.70, .70, .71), .2), 'wall': ((.74, .745, .75), .24), 'dark': ((.05, .051, .053), .34)}[name]
        put(Base_Color=base, Metallic=.55 if name == 'dark' else 1.0, Roughness=rough)
        at, scale, noise, ramp = (nodes.new(t) for t in ('ShaderNodeTexCoord', 'ShaderNodeMapping', 'ShaderNodeTexNoise', 'ShaderNodeMapRange'))
        scale.inputs['Scale'].default_value = (260, 260, 3); noise.inputs['Detail'].default_value = 3
        ramp.inputs['To Min'].default_value, ramp.inputs['To Max'].default_value = rough - .035, rough + .035
        links.new(at.outputs['Object'], scale.inputs['Vector']); links.new(scale.outputs['Vector'], noise.inputs['Vector'])
        links.new(noise.outputs['Fac'], ramp.inputs['Value']); links.new(ramp.outputs['Result'], b.inputs['Roughness'])
    elif name == 'white': put(Base_Color=(.80, .795, .775), Roughness=.38, Coat_Weight=.25, Coat_Roughness=.2)
    elif name == 'warm': put(Base_Color=(.66, .585, .47), Metallic=.35, Roughness=.42)
    elif name == 'frame': put(Base_Color=(.06, .06, .062), Metallic=.4, Roughness=.4)
    elif name == 'black': put(Base_Color=(.012, .012, .013), Roughness=.35)
    elif name == 'floor': put(Base_Color=(.46, .455, .44), Roughness=.25)
    elif name in ('light', 'spot', 'line', 'ray'):
        put(Base_Color=(1, 1, 1), Emission_Color=(1, .985, .95), Emission_Strength={'light': 4.2, 'spot': 9, 'line': 5, 'ray': 2.8}[name])
    elif name == 'glass':  # single clear sheet: see-through, with a reflection that grows at a glance
        nodes.remove(b); clear, gloss, mix, rim = (nodes.new(t) for t in ('ShaderNodeBsdfTransparent', 'ShaderNodeBsdfGlossy', 'ShaderNodeMixShader', 'ShaderNodeFresnel'))
        clear.inputs['Color'].default_value = (.93, .955, .95, 1); gloss.inputs['Roughness'].default_value = .015; rim.inputs['IOR'].default_value = 1.38
        links.new(rim.outputs['Fac'], mix.inputs[0]); links.new(clear.outputs[0], mix.inputs[1]); links.new(gloss.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], nodes['Material Output'].inputs['Surface'])
    return m

def mesh(name, verts, faces, mat, bevel=0, smooth=32):
    data = bpy.data.meshes.new(name); data.from_pydata(verts, [], faces); data.validate()
    import bmesh; bm = bmesh.new(); bm.from_mesh(data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(data); bm.free()
    data.materials.append(material(mat)); data.shade_smooth(); data.set_sharp_from_angle(angle=math.radians(smooth))
    ob = bpy.data.objects.new(name, data); bpy.context.scene.collection.objects.link(ob)
    if bevel:
        m = ob.modifiers.new('bevel', 'BEVEL'); m.width, m.segments, m.limit_method, m.angle_limit, m.harden_normals = bevel, 3, 'ANGLE', math.radians(smooth), True
    return ob
def loft(rings, mat, bevel=0, caps=True, smooth=32):
    """Skin through closed rings of the same number of points."""
    n = len(rings[0]); verts = [p for r in rings for p in r]; faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(rings) - 1) for i in range(n)]
    if caps: faces += [tuple(range(n)), tuple(range(len(verts) - n, len(verts)))]
    return mesh('loft', verts, faces, mat, bevel, smooth)
def prism(plan, z0, z1, mat, bevel=.004, smooth=32):
    """Upright solid over a plan; either end may be a sloping plane, given as a function of (x, y)."""
    z = lambda f, x, y: f(x, y) if callable(f) else f
    return loft([[(x, y, z(z0, x, y)) for x, y in plan], [(x, y, z(z1, x, y)) for x, y in plan]], mat, bevel, smooth=smooth)
def box(x0, x1, y0, y1, z0, z1, mat, bevel=.003): return prism([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, mat, bevel)
def sheet(path, z0, z1, mat, smooth=32):
    n = len(path); return mesh('sheet', [(x, y, z) for z in (z0, z1) for x, y in path], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], mat, 0, smooth)
def tube(path, r, mat, closed=False):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = '3D', r, 6, True
    s = c.splines.new('POLY'); s.points.add(len(path) - 1); s.use_cyclic_u = closed
    for p, q in zip(s.points, path): p.co = (*q, 1)
    s.use_smooth = True; ob = bpy.data.objects.new('tube', c); c.materials.append(material(mat)); bpy.context.scene.collection.objects.link(ob); return ob
def disc(x, y, z, r, mat, h=.004, n=40): return prism([(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n)], z - h, z, mat, 0)
def inset(plan, d):
    """Move every side of a convex, anticlockwise plan inwards."""
    out, n = [], len(plan)
    for i in range(n):
        (ax, ay), (bx, by), (cx, cy) = plan[i - 1], plan[i], plan[(i + 1) % n]
        u, w = Vector((bx - ax, by - ay)).normalized(), Vector((cx - bx, cy - by)).normalized(); p, q = Vector((-u.y, u.x)), Vector((-w.y, w.x)); m = (p + q) / (1 + p.dot(q)); out.append((bx + m.x * d, by + m.y * d))
    return out

def interior(w, y0, y1, left=True, right=True, front=None):
    """Steel walls, a closed two-panel door on the back wall, control panel, floor and handrail."""
    h, t = SOFFIT, .012
    if left: box(-w / 2 - t, -w / 2, y0, y1, 0, h, 'wall', 0)
    if right: box(w / 2, w / 2 + t, y0, y1, 0, h, 'wall', 0)
    box(-w / 2, w / 2, y1, y1 + t, 0, h, 'wall', 0)
    dw, dh = .9, 2.1
    box(-dw / 2 - .03, dw / 2 + .03, y1 - .006, y1, dh, dh + .035, 'dark', .001)
    for s in (-1, 1):
        box(*sorted((s * dw / 2, s * (dw / 2 + .03))), y1 - .006, y1, 0, dh + .035, 'dark', .001); box(*sorted((s * .0025, s * dw / 2)), y1 - .003, y1 + .001, .01, dh, 'steel', .001)
    box(-.0025, .0025, y1 - .002, y1, 0, dh, 'black', 0)
    cx = dw / 2 + .03 + (w / 2 - dw / 2 - .03) / 2; box(cx - .075, cx + .075, y1 - .014, y1, .85, 1.95, 'steel', .002); box(cx - .045, cx + .045, y1 - .0155, y1 - .013, 1.66, 1.86, 'black', 0)
    for k in range(8): b = disc(0, 0, .003, .014, 'spot' if k == 2 else 'dark', .003, 20); b.rotation_euler = (math.pi / 2, 0, 0); b.location = (cx, y1 - .014, 1.02 + k * .068)
    z, g = .92, .06; path = [(-w / 2 + g, y1 - .22, z), *[(x, y, z) for x, y in front], (w / 2 - g, y1 - .22, z)]; tube(path, .017, 'steel')
    for x, y, _ in (path[0], path[-1]): tube([(x, y, z), (math.copysign(w / 2, x), y, z)], .012, 'steel')

def panel_light(plan, z, mat='light'): return prism(plan, z - .004, z, mat, 0)
rect = lambda x0, x1, y0, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]

def square_silver():
    w, y0, y1 = 1.5, -.72, .72; interior(w - .06, y0 + .02, y1 - .03, front=[(-w / 2 + .1, y0 + .1), (w / 2 - .1, y0 + .1)])
    out = rect(-w / 2, w / 2, y0, y1); small = inset(out, .06)
    prism(out, SOFFIT - .08, HEAD, 'satin'); loft([[(*p, -1.12) for p in small], [(*p, -1.05) for p in out], [(*p, GLASS0) for p in out]], 'satin', .003)
    for s in (-1, 1): box(*sorted((s * (w / 2 - .016), s * w / 2)), y0 + .012, y1, GLASS0, GLASS1, 'satin', .001)
    sheet([(-w / 2 + .004, y0 + .006), (w / 2 - .004, y0 + .006)], GLASS0 - .01, GLASS1 + .01, 'glass')
    # Two light panels, each in two halves, either side of a dark strip with spotlights.
    z = SOFFIT - .085; prism(rect(-w / 2 + .02, w / 2 - .02, y0 + .02, y1 - .02), z, z + .01, 'frame', 0)
    for s in (-1, 1):
        for a, b in ((y0 + .06, -.014), (.014, y1 - .06)): panel_light(rect(*sorted((s * .12, s * (w / 2 - .06))), a, b), z)
        disc(0, s * .32, z - .001, .026, 'spot'); disc(0, s * .32, z, .036, 'steel')

def square_dark():
    w, y0, y1 = 1.5, -.72, .72; interior(w - .06, y0 + .02, y1 - .03, right=False, front=[(-w / 2 + .1, y0 + .1), (w / 2 - .1, y0 + .1)])
    out = rect(-w / 2, w / 2, y0, y1); prism(out, SOFFIT - .08, HEAD, 'dark'); prism(out, -1.1, GLASS0, 'dark')
    for x, y in ((-w / 2, y0), (w / 2 - .055, y0), (-w / 2, y1 - .055), (w / 2 - .055, y1 - .055)): box(x, x + .055, y, y + .055, GLASS0 - .01, GLASS1 + .01, 'dark', .002)
    box(-w / 2, -w / 2 + .014, y0 + .05, y1, GLASS0, GLASS1, 'dark', 0)
    sheet([(-w / 2 + .05, y0 + .01), (w / 2 - .05, y0 + .01)], GLASS0 - .01, GLASS1 + .01, 'glass'); sheet([(w / 2 - .01, y0 + .05), (w / 2 - .01, y1 - .05)], GLASS0 - .01, GLASS1 + .01, 'glass')
    t = .011  # the lit rectangles on the front
    for z0, z1 in ((SOFFIT + .04, HEAD - .09), (-1.0, GLASS0 - .1)):
        x = w / 2 - .09
        for a in ((-x, x, z0, z0 + t * 2), (-x, x, z1 - t * 2, z1), (-x, -x + t * 2, z0, z1), (x - t * 2, x, z0, z1)): box(a[0], a[1], y0 - .003, y0 + .004, a[2], a[3], 'line', 0)
    z = SOFFIT - .085; prism(rect(-w / 2 + .02, w / 2 - .02, y0 + .02, y1 - .02), z, z + .01, 'frame', 0)
    xs = [-.46, -.36, .36, .46]; ys = [y0 + .1, 0, y1 - .1]
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(ys, ys[1:]): panel_light(rect(a + .01, b - .01, c + .01, d - .01), z)
    for sx in (-1, 1):
        for y in (-.42, .42): disc(sx * .6, y, z - .001, .024, 'spot'); disc(sx * .6, y, z, .034, 'steel')

def faceted_white():
    w, c, y0, y1 = 1.64, .42, -.86, .6
    plan = [(-w / 2 + c, y0), (w / 2 - c, y0), (w / 2, y0 + c), (w / 2, y1), (-w / 2, y1), (-w / 2, y0 + c)]
    f = inset(plan, .1); interior(w - .06, y0 + c + .24, y1 - .02, front=[f[5], f[0], f[1], f[2]])
    def taper(k, dy=0): return [(x * k, y1 + (y - y1) * k) for x, y in plan]  # shrinks towards the back wall
    seam = inset(plan, .006)
    for zs in ((SOFFIT - .08, 2.44), (2.448, 2.72), (-.2, GLASS0), (-.56, -.208)): prism(plan, *zs, 'white', .003)
    prism(seam, 2.43, 2.46, 'warm', 0); prism(seam, -.215, -.19, 'warm', 0)
    loft([[(*p, 2.72) for p in plan], [(*p, HEAD) for p in taper(.62)]], 'white', .004, smooth=20); loft([[(*p, -1.22) for p in taper(.6)], [(*p, -.56) for p in plan]], 'white', .004, smooth=20)
    box(-w / 2 - .09, w / 2 + .09, y1, y1 + .05, -1.24, HEAD, 'white', .004)
    g = inset(plan, .02); path = [(g[4][0], y1), g[5], g[0], g[1], g[2], (g[3][0], y1)]
    sheet([(-w / 2 + .02, y1 - .3), g[5], g[0], g[1], g[2], (w / 2 - .02, y1 - .3)], GLASS0 - .01, GLASS1 + .01, 'glass', 10)
    for x, y in (g[5], g[0], g[1], g[2]): prism([(x + .024 * math.cos(a), y + .024 * math.sin(a)) for a in (2 * math.pi * i / 24 for i in range(24))], GLASS0 - .01, GLASS1 + .01, 'white', 0)
    for s in (-1, 1): box(*sorted((s * (w / 2 - .012), s * w / 2)), y0 + c + .24, y1, GLASS0, GLASS1, 'white', .002)
    z = SOFFIT - .085; prism(inset(plan, .02), z, z + .01, 'frame', 0); lamp = inset(plan, .2); panel_light(lamp, z)
    x0, x1, a0, a1 = lamp[5][0], lamp[2][0], lamp[0][1], lamp[3][1]
    box(-.012, .012, a0, a1, z - .008, z, 'frame', 0)
    for k in (1, 2, 3): y = a0 + (a1 - a0) * k / 4; e = min(x1, lamp[1][0] + max(0, y - a0)); box(-e, e, y - .01, y + .01, z - .008, z, 'frame', 0)
    for s in (-1, 1):
        for k in range(6): y = y0 + c + .05 + k * .13; box(*sorted((s * (w / 2 - .15), s * (w / 2 - .07))), y, y + .035, z - .003, z, 'ray', 0)

def round_steel():
    r, y1, n = .8, .62, 72; arc = lambda q, k=n: [(q * math.cos(a), q * math.sin(a) - .02) for a in (math.pi + math.pi * i / k for i in range(k + 1))]
    plan = arc(r) + [(r, y1), (-r, y1)]; ring = lambda d: arc(r - d) + [(r - d, y1), (-r + d, y1)]
    interior(2 * r - .06, .28, y1 - .02, front=arc(r - .1, 24))
    # Upper and lower drums, cut on a slope; a black double line runs round each next to a plain band.
    prism(plan, SOFFIT - .1, 2.46, 'satin', .003); prism(plan, 2.5, lambda x, y: 2.66 + .8 * (y + r) / (y1 + r), 'satin', .003)
    prism(plan, -.12, GLASS0, 'satin', .003); prism(plan, lambda x, y: -.56 - .95 * (y + r) / (y1 + r), -.16, 'satin', .003)
    for z in (2.46, -.16): prism(ring(.008), z - .002, z + .042, 'black', 0); prism(ring(.001), z + .016, z + .024, 'steel', 0)
    sheet([(-r + .015, .3)] + arc(r - .015) + [(r - .015, .3)], GLASS0 - .01, GLASS1 + .01, 'glass')
    for a in (-90 + 24, -90 - 48, -90 + 84): x, y = (r - .015) * math.cos(math.radians(a)), (r - .015) * math.sin(math.radians(a)) - .02; disc(x, y, GLASS1 + .01, .019 if a == -66 else .005, 'steel', GLASS1 - GLASS0 + .02, 24)
    for s in (-1, 1): box(*sorted((s * (r - .02), s * r)), .28, y1, GLASS0, GLASS1, 'satin', .002)
    # Champagne ceiling: a lens in the middle and 28 lit rays.
    z = SOFFIT - .105; prism(ring(.02), z, z + .01, 'warm', 0); cy = -.12
    disc(0, cy, z - .004, .09, 'spot'); disc(0, cy, z - .002, .105, 'steel'); disc(0, cy, z - .0012, .165, 'steel'); disc(0, cy, z - .0018, .155, 'warm')
    for k in range(28):
        a = 2 * math.pi * (k + .5) / 28; u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a)); lo, hi, b = .24, .49 if k % 2 else .55, .0095
        prism([(u[0] * q + v[0] * s * b, cy + u[1] * q + v[1] * s * b) for q, s in ((lo, -1), (hi, -1), (hi, 1), (lo, 1))], z - .002, z, 'ray', 0)
    for s in (-1, 1): disc(s * .58, .42, z - .002, .022, 'spot'); disc(s * .58, .42, z - .001, .032, 'steel')

TURN = {'glass-square': 17, 'glass-dark': 28}  # how far round to the right each one is seen from, degrees
CABINS = {'glass-square': square_silver, 'glass-dark': square_dark, 'glass-white': faceted_white, 'glass-round': round_steel}

def frame(scene, cam, o, margin=.955):
    """Zoom and shift so the whole cabin fills the picture, whatever its height."""
    from bpy_extras.object_utils import world_to_camera_view as see
    bpy.context.view_layer.update(); at = [see(scene, o, m.matrix_world @ v.co) for m in scene.objects if m.type == 'MESH' for v in m.data.vertices]
    x0, x1, y0, y1 = min(p.x for p in at), max(p.x for p in at), min(p.y for p in at), max(p.y for p in at); k = margin / max(x1 - x0, y1 - y0); ratio = scene.render.resolution_x / scene.render.resolution_y
    cam.lens *= k; cam.shift_x, cam.shift_y = ((x0 + x1) / 2 - .5) * k * ratio, ((y0 + y1) / 2 - .5) * k

def studio(name, out, draft):
    scene = bpy.context.scene; world = scene.world = bpy.data.worlds.new('studio'); world.use_nodes = True
    nodes, links, sky = world.node_tree.nodes, world.node_tree.links, world.node_tree.nodes['Background']
    at, split, angle, ramp = (nodes.new(t) for t in ('ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeMath', 'ShaderNodeValToRGB')); angle.operation = 'ARCTAN2'
    turn01 = nodes.new('ShaderNodeMapRange'); turn01.inputs['From Min'].default_value, turn01.inputs['From Max'].default_value = -math.pi, math.pi
    links.new(at.outputs['Generated'], split.inputs[0]); links.new(split.outputs['Y'], angle.inputs[0]); links.new(split.outputs['X'], angle.inputs[1]); links.new(angle.outputs[0], turn01.inputs['Value']); links.new(turn01.outputs['Result'], ramp.inputs[0]); links.new(ramp.outputs[0], sky.inputs[0])
    stops = [(0, .55), (.10, .95), (.17, .16), (.235, .75), (.30, .22), (.36, 1.0), (.44, .30), (.52, .6), (1, .55)]; ramp.color_ramp.interpolation = 'EASE'  # -y, the viewer's side, is .25
    while len(ramp.color_ramp.elements) < len(stops): ramp.color_ramp.elements.new(.5)
    for stop, (p, v) in zip(ramp.color_ramp.elements, stops): stop.position, stop.color = p, (v, v * 1.01, v * 1.03, 1)
    sky.inputs[1].default_value = .62
    def soft(at, look, size, power, tint=(1, 1, 1)):
        l = bpy.data.lights.new('soft', 'AREA'); l.shape, l.size, l.size_y, l.energy = 'RECTANGLE', *size, power; l.color = tint; o = bpy.data.objects.new('soft', l); o.location = at
        o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(o)
    soft((-4.2, -3.2, 1.6), (0, 0, .9), (1.1, 5), 210); soft((4.6, -2.2, 2.4), (0, 0, .9), (.8, 5), 120); soft((.6, -4.5, 5.6), (0, 0, 1.6), (3, 1.6), 130); soft((.5, -3.6, -3.6), (0, 0, -.6), (3, 2), 70, (1, .90, .76))
    cam = bpy.data.cameras.new('camera'); cam.lens, cam.sensor_fit, cam.sensor_height = 70, 'VERTICAL', 36; o = bpy.data.objects.new('camera', cam); scene.collection.objects.link(o); scene.camera = o
    turn, low, far, aim = math.radians(TURN.get(name, 25)), math.radians(22), 9.3, Vector((0, -.05, .93))
    o.location = aim + far * Vector((math.sin(turn) * math.cos(low), -math.cos(turn) * math.cos(low), -math.sin(low))); o.rotation_euler = (aim - o.location).to_track_quat('-Z', 'Y').to_euler()
    r = scene.render; r.engine, r.film_transparent, r.resolution_x, r.resolution_y, r.resolution_percentage = 'CYCLES', True, 867, 1300, 40 if draft else 100
    frame(scene, cam, o); c = scene.cycles; c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold, c.use_denoising, c.max_bounces, c.transparent_max_bounces = 'CPU', 48 if draft else 160, True, .02, True, 10, 24
    c.sample_clamp_indirect = 6; scene.view_settings.view_transform, scene.view_settings.look, scene.view_settings.exposure = 'AgX', 'AgX - Medium High Contrast', .35 - (.17 if name == 'glass-white' else 0)  # white paint needs less light to show its facets
    r.image_settings.file_format, r.image_settings.color_mode, r.filepath = 'PNG', 'RGBA', str(out); bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    args = sys.argv[1:]; draft = '--draft' in args; folder = Path(args[args.index('--out') + 1]) if '--out' in args else None
    for name in [a for a in args if a in CABINS] or list(CABINS):
        reset(); CABINS[name](); png = (folder or ROOT / 'assets/decorations') / f'{name}.png'; studio(name, png, draft)
        if not folder:
            from PIL import Image; Image.open(png).save(png.with_suffix('.webp'), quality=90, method=6); png.unlink()

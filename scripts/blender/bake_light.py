"""Works out how each ceiling lights the cabin, path traced with Blender Cycles.

Writes assets/studio/light/<name>.webp: four 128 px tiles (floor, back wall, door wall, side wall) of incoming light,
stored as a square root and scaled so 1.0 is the brightest point, plus light/index.json with the scale factors.
Run after build_parts.py:  python bake_light.py [names...]
"""
import fcntl, json, math, sys
from pathlib import Path
import bpy, numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]; PARTS, OUT = ROOT / 'assets/studio/parts', ROOT / 'assets/studio/light'
N = 128
EMIT = {'glow': ((1, 1, 1), 4.5), 'goldglow': ((1, .8, .5), 1.6), 'spot': ((1, .95, .88), 12), 'line': ((1, .95, .88), 9), 'lens': ((1, .95, .88), 2), 'artglow': ((.5, .6, 1), .9)}
V = lambda x, y, z: Vector((x, -z, y))

def principled(name, color, rough=.6, emission=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = rough
    if emission: b.inputs['Emission Color'].default_value = (*emission[0], 1); b.inputs['Emission Strength'].default_value = emission[1]
    return m

def receiver(w, h, d, image, open_front=False):
    """The four lit faces, unwrapped onto a 2 x 2 tile sheet. Both side walls share a tile."""
    quads = [  # corners in tile order (0,0) (1,0) (1,1) (0,1), then the tile
        ([(-w/2, 0, -d/2), (w/2, 0, -d/2), (w/2, 0, d/2), (-w/2, 0, d/2)], (0, 0)),
        ([(-w/2, 0, -d/2), (w/2, 0, -d/2), (w/2, h, -d/2), (-w/2, h, -d/2)], (1, 0)),
        ([(-w/2, 0, d/2), (w/2, 0, d/2), (w/2, h, d/2), (-w/2, h, d/2)], (0, 1)),
        ([(w/2, 0, -d/2), (w/2, 0, d/2), (w/2, h, d/2), (w/2, h, -d/2)], (1, 1))]
    verts, faces, uvs = [], [], []
    for pts, (tx, ty) in quads:
        k = len(verts); verts += [V(*p) for p in pts]; faces.append([k, k + 1, k + 2, k + 3]); uvs += [((tx + a) / 2, (ty + b) / 2) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
    mesh = bpy.data.meshes.new('room'); mesh.from_pydata(verts, [], faces); layer = mesh.uv_layers.new(name='UVMap')
    for i, l in enumerate(mesh.loops): layer.data[i].uv = uvs[l.vertex_index]
    centre = V(0, h / 2, 0)
    for p in mesh.polygons:
        if p.normal.dot(centre - p.center) < 0: p.flip()
    ob = bpy.data.objects.new('room', mesh); bpy.context.scene.collection.objects.link(ob)
    m = principled('room', (.62, .62, .6)); node = m.node_tree.nodes.new('ShaderNodeTexImage'); node.image = image; m.node_tree.nodes.active = node; mesh.materials.append(m)
    other = bpy.data.meshes.new('left'); other.from_pydata([V(-w/2, 0, -d/2), V(-w/2, 0, d/2), V(-w/2, h, d/2), V(-w/2, h, -d/2)], [], [(0, 1, 2, 3)]); other.materials.append(principled('plain', (.62, .62, .6)))
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('left', other)); return ob

def spotlight(x, y, z, watts, angle=78, tilt=None):
    l = bpy.data.lights.new('s', 'SPOT'); l.energy = watts; l.spot_size = math.radians(angle); l.spot_blend = .55; l.shadow_soft_size = .02; l.color = (1, .96, .9)
    o = bpy.data.objects.new('s', l); o.location = V(x, y, z); bpy.context.scene.collection.objects.link(o)

def bake(name, ob, image, samples):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = False; s.cycles.max_bounces = 6; s.render.threads_mode = 'FIXED'; s.render.threads = 1; s.render.bake.margin = 0
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0)
    a = np.array(image.pixels[:], dtype=np.float32).reshape(2 * N, 2 * N, 4)[..., :3]
    out = np.zeros_like(a)
    for ty in (0, 1):
        for tx in (0, 1):
            t = a[ty * N:(ty + 1) * N, tx * N:(tx + 1) * N]; t = np.minimum(t, np.percentile(t, 99.7))
            k = np.exp(-np.linspace(-2, 2, 9) ** 2 / 2); k /= k.sum()  # light blur removes sampling noise
            for axis in (0, 1): p = np.pad(t, [(4, 4) if i == axis else (0, 0) for i in range(3)], mode='edge'); t = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), axis, p)
            out[ty * N:(ty + 1) * N, tx * N:(tx + 1) * N] = t
    top, mean = float(out.max()), float(out.mean()); png = bpy.data.images.new('out', 2 * N, 2 * N); png.colorspace_settings.name = 'Non-Color'
    px = np.ones((2 * N, 2 * N, 4), np.float32); px[..., :3] = np.sqrt(np.clip(out / top, 0, 1)); png.pixels = px.ravel(); OUT.mkdir(parents=True, exist_ok=True)
    png.filepath_raw = str(OUT / f'{name}.webp'); png.file_format = 'WEBP'; png.save(quality=92); return round(top / mean, 4)

def wall_lights(name, w, d):
    """The light lines modelled in the walls shine into the cabin too."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(PARTS / f'wall-{name}.glb')); new = [o for o in bpy.data.objects if o not in before]; right = any(o.name.startswith('right_') for o in new)
    for o in new:
        if not o.name.split('.')[0].endswith('light'): bpy.data.objects.remove(o); continue
        for slot in o.material_slots: slot.material = principled('wall line', (1, 1, 1), emission=EMIT['line'])
        kind = o.name.split('_')[0]; places = [(0, -d / 2, 0)] if kind == 'back' else [(w / 2, 0, -90)] * (kind == 'side') + [(-w / 2, 0, 90)] * (kind == 'right' or (kind == 'side' and not right))
        for i, (x, z, turn) in enumerate(places):
            c = o if i == 0 else o.copy()
            if i: bpy.context.scene.collection.objects.link(c)
            mirror = turn == 90; c.rotation_mode = 'XYZ'; up = c.location.z; c.rotation_euler = (0, 0, math.radians(turn)); c.location = V(x, up, z)
            if mirror: c.scale.x *= -1  # layouts run from the rear corner to the door on both sides

def cabin(name, samples=128):
    bpy.ops.wm.read_factory_settings(use_empty=True); w, d, h = 1.6, 1.5, 2.4
    bpy.ops.import_scene.gltf(filepath=str(PARTS / f'{name}.glb'))
    for m in bpy.data.materials:
        k = m.name.split('.')[0]
        principled(m.name, {'wood': (.3, .13, .06), 'gold': (.7, .5, .2), 'graphite': (.16, .16, .17), 'navy': (.03, .05, .1), 'bronze': (.2, .13, .05), 'marble': (.03, .03, .03), 'mirrordark': (.3, .3, .31), 'charcoal': (.05, .05, .055), 'black': (.02, .02, .02), 'umber': (.05, .035, .025), 'ink': (.03, .03, .032), 'putty': (.45, .41, .37), 'azurite': (.03, .03, .035), 'silver': (.6, .59, .57), 'champagne': (.55, .48, .36), 'copper': (.55, .26, .12), 'taupe': (.12, .11, .10), 'artglow': (.03, .03, .04)}.get(k, (.6, .6, .6)), emission=EMIT.get(k))
    for o in [o for o in bpy.data.objects if o.name.startswith('halo')]: bpy.data.objects.remove(o)
    spots = [o.location.copy() for o in bpy.data.objects if o.name.startswith('spot_')]
    for o in list(bpy.data.objects): o.location.z += h
    for p in spots: spotlight(p.x, h - .004 + p.z, -p.y, 16)
    if (PARTS / f'wall-{name}.glb').exists(): wall_lights(name, w, d)
    image = bpy.data.images.new('bake', 2 * N, 2 * N, float_buffer=True); ob = receiver(w, h, d, image); return bake(name, ob, image, samples)

def lobby(samples=128):
    """The landing outside: a corridor lit by a row of downlights close to the lift wall."""
    bpy.ops.wm.read_factory_settings(use_empty=True); w, d, h = 4.2, 3.4, 2.9
    image = bpy.data.images.new('bake', 2 * N, 2 * N, float_buffer=True); ob = receiver(w, h, d, image)
    mesh = bpy.data.meshes.new('roof'); mesh.from_pydata([V(-w/2, h, -d/2), V(w/2, h, -d/2), V(w/2, h, d/2), V(-w/2, h, d/2)], [], [(0, 1, 2, 3)]); mesh.materials.append(principled('roof', (.8, .8, .78))); bpy.context.scene.collection.objects.link(bpy.data.objects.new('roof', mesh))
    for x in (-1.45, -.48, .48, 1.45):
        for z in (-1.35, .5): spotlight(x, h - .01, z, 60, 84)
    a = bpy.data.lights.new('a', 'AREA'); a.energy = 26; a.shape = 'RECTANGLE'; a.size, a.size_y = 2.6, .5; o = bpy.data.objects.new('a', a); o.location = V(0, h - .02, .1); bpy.context.scene.collection.objects.link(o)
    return bake('lobby', ob, image, samples)

if __name__ == '__main__':
    names = sys.argv[1:] or sorted(p.stem for p in PARTS.glob('*.glb') if not p.stem.startswith(('hr-', 'cop-', 'hb-', 'trims', 'lift', 'machine-', 'shell-', 'tablet', 'wall-'))) + ['lobby']
    index = OUT / 'index.json'; gains = json.loads(index.read_text()) if index.exists() else {}
    for n in names: gains[n] = lobby() if n == 'lobby' else cabin(n, 700 if n == 'slats' else 128); print('LIGHT', n, gains[n], flush=True)
    with open(OUT / 'index.json', 'a+') as f:  # several bakes may run side by side
        fcntl.flock(f, fcntl.LOCK_EX); f.seek(0); old = f.read(); done = {**(json.loads(old) if old else {}), **{n: gains[n] for n in names}}; f.seek(0); f.truncate(); f.write(json.dumps(dict(sorted(done.items())), indent=1) + '\n')

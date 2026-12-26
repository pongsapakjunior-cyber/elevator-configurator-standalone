"""Renders what a glass cabin looks out on: a calm morning skyline from a few floors up.

Run: python render_outlook.py [--draft]   writes assets/studio/outlook.webp (198 degrees wide, on a cylinder)
"""
import math, random, sys
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[2]; DRAFT = '--draft' in sys.argv; R = random.Random(23); EYE = 27
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene

def material(name, color, rough=.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; return m
def facade(name, wall, glass, bay, floor):
    """Rows of windows worked out from the position, so no picture is needed."""
    m = material(name, wall); t = m.node_tree; b = t.nodes['Principled BSDF']; N = lambda k, **a: [n := t.nodes.new(k), [setattr(n, q, v) for q, v in a.items()]][0]
    def M(op, a, c=0.):
        n = N('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, c)):
            if hasattr(v, 'node'): t.links.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[0]
    at, nm = N('ShaderNodeSeparateXYZ'), N('ShaderNodeSeparateXYZ'); o = N('ShaderNodeTexCoord'); t.links.new(o.outputs['Object'], at.inputs[0]); t.links.new(o.outputs['Normal'], nm.inputs[0])
    side = M('GREATER_THAN', M('ABSOLUTE', nm.outputs[0]), .5); u = M('ADD', M('MULTIPLY', at.outputs[1], side), M('MULTIPLY', at.outputs[0], M('SUBTRACT', 1., side)))
    pane = M('MULTIPLY', M('MULTIPLY', M('GREATER_THAN', M('FRACT', M('DIVIDE', u, bay)), .16), M('GREATER_THAN', M('FRACT', M('DIVIDE', at.outputs[2], floor)), .3)), M('LESS_THAN', M('ABSOLUTE', nm.outputs[2]), .5))
    mix = N('ShaderNodeMix', data_type='RGBA'); t.links.new(pane, mix.inputs[0]); mix.inputs[6].default_value, mix.inputs[7].default_value = (*wall, 1), (*glass, 1); t.links.new(mix.outputs[2], b.inputs['Base Color'])
    t.links.new(M('SUBTRACT', .75, M('MULTIPLY', pane, .68)), b.inputs['Roughness']); return m
FACES = [facade('a', (.62, .60, .56), (.10, .15, .19), 3.2, 3.5), facade('b', (.42, .47, .50), (.09, .15, .20), 1.9, 3.6), facade('c', (.70, .69, .66), (.12, .17, .20), 4.2, 3.3), facade('d', (.30, .36, .41), (.10, .17, .23), 1.6, 3.8), facade('e', (.55, .47, .40), (.09, .12, .15), 2.6, 3.4)]
def block(x, y, w, d, h, mat, turn):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.location = (x, y, h / 2); o.rotation_euler[2] = turn; o.data.materials.append(mat)

ground = material('ground', (.20, .21, .20)); bpy.ops.mesh.primitive_plane_add(size=6000); bpy.context.object.data.materials.append(ground)
park = material('park', (.10, .17, .06), .95); bpy.ops.mesh.primitive_circle_add(radius=98, fill_type='NGON', location=(0, 60, .05)); bpy.context.object.data.materials.append(park)
path = material('path', (.62, .58, .50)); bpy.ops.mesh.primitive_torus_add(major_radius=30, minor_radius=2.2, location=(0, 74, -2.08)); bpy.context.object.data.materials.append(path)
for near, far, low, high, count in ((95, 150, 14, 38, 22), (170, 280, 30, 85, 30), (320, 620, 50, 190, 46)):
    for k in range(count):
        a = math.radians(-105 + 210 * (k + R.uniform(-.35, .35)) / (count - 1)); r = R.uniform(near, far); w = R.uniform(16, 30) * (1 + r / 700)
        if near < 100 and abs(math.degrees(a)) < 14: continue  # keep the middle open to the skyline
        block(math.sin(a) * r, math.cos(a) * r, w, R.uniform(14, 26) * (1 + r / 900), R.uniform(low, high), R.choice(FACES), R.uniform(-.5, .5))
leaves = [material(f'leaf{i}', c, .9) for i, c in enumerate(((.09, .17, .045), (.12, .20, .055), (.07, .14, .05)))]; trunk = material('trunk', (.12, .09, .06))
crowns = []
for i in range(3):  # three crowns of clustered foliage, used again and again
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1); o = bpy.context.object; tex = bpy.data.textures.new('t', 'CLOUDS'); tex.noise_scale = .42; tex.noise_depth = 4; m = o.modifiers.new('d', 'DISPLACE'); m.texture, m.strength, m.texture_coords = tex, .8, 'GLOBAL'
    fine = bpy.data.textures.new('f', 'CLOUDS'); fine.noise_scale = .09; m = o.modifiers.new('f', 'DISPLACE'); m.texture, m.strength, m.texture_coords = fine, .3, 'GLOBAL'; o.location = (i * 7, 0, 0); bpy.context.view_layer.update()
    crowns.append(bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))); bpy.data.objects.remove(o); crowns[-1].materials.append(leaves[i])
for k in range(300):
    a = math.radians(R.uniform(-108, 108)); r = 38 + 92 * R.random() ** .8; x, y = math.sin(a) * r, math.cos(a) * r
    if abs(math.hypot(x, y - 74) - 30) < 4: continue
    h = R.uniform(4.5, 8.5); o = bpy.data.objects.new('crown', R.choice(crowns)); scene.collection.objects.link(o); s = R.uniform(2.4, 4.2); o.scale = (s, s, s * R.uniform(.8, 1.1)); o.location = (x, y, h); o.rotation_euler[2] = R.uniform(0, 6.3)
    bpy.ops.mesh.primitive_cylinder_add(radius=.2, depth=h, location=(x, y, h / 2), vertices=8); bpy.context.object.data.materials.append(trunk)

world = scene.world = bpy.data.worlds.new('sky'); world.use_nodes = True; t = world.node_tree; back = t.nodes['Background']
at, z, ramp = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeValToRGB'); t.links.new(at.outputs['Generated'], z.inputs[0]); t.links.new(z.outputs[2], ramp.inputs[0])
for p, c in ((.0, (.86, .89, .92)), (.07, (.70, .82, .94)), (.24, (.38, .62, .90)), (.6, (.18, .40, .78))): e = ramp.color_ramp.elements.new(p); e.color = (*c, 1)
ramp.color_ramp.elements.remove(ramp.color_ramp.elements[-1])
cloud, stretch, lift, mix = t.nodes.new('ShaderNodeTexNoise'), t.nodes.new('ShaderNodeMapping'), t.nodes.new('ShaderNodeMapRange'), t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; stretch.inputs['Scale'].default_value = (2.2, 2.2, 9); cloud.inputs['Detail'].default_value = 7; cloud.inputs['Roughness'].default_value = .55
lift.inputs['From Min'].default_value, lift.inputs['From Max'].default_value, lift.inputs['To Max'].default_value = .5, .78, .75
t.links.new(at.outputs['Generated'], stretch.inputs[0]); t.links.new(stretch.outputs[0], cloud.inputs['Vector']); t.links.new(cloud.outputs[0], lift.inputs[0]); t.links.new(lift.outputs[0], mix.inputs[0]); t.links.new(ramp.outputs[0], mix.inputs[6]); mix.inputs[7].default_value = (.97, .97, .97, 1); t.links.new(mix.outputs[2], back.inputs[0]); back.inputs[1].default_value = .95
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy, sun.angle, sun.color = 3.4, .02, (1, .92, .80); o = bpy.data.objects.new('sun', sun); o.rotation_euler = (math.radians(56), 0, math.radians(-58)); scene.collection.objects.link(o)

cam = bpy.data.cameras.new('camera'); cam.type = 'PANO'; o = bpy.data.objects.new('camera', cam); o.location = (0, 0, EYE); o.rotation_euler = (math.pi / 2, 0, 0); scene.collection.objects.link(o); scene.camera = o; cam.clip_end = 5000
cam.panorama_type = 'CENTRAL_CYLINDRICAL'; half = math.radians(99); cam.central_cylindrical_range_u_min, cam.central_cylindrical_range_u_max = -half, half; cam.central_cylindrical_range_v_min, cam.central_cylindrical_range_v_max = -.75, .75
r = scene.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 2048, round(2048 * 1.5 / (2 * half)), 40 if DRAFT else 100
c = scene.cycles; c.device, c.samples, c.use_denoising, c.max_bounces = 'CPU', 16 if DRAFT else 24, True, 4
# Morning haze: far things fade into the colour of the sky.
for m in bpy.data.materials:
    if not m.node_tree: continue
    t = m.node_tree; far, k, air, mixed = t.nodes.new('ShaderNodeCameraData'), t.nodes.new('ShaderNodeMapRange'), t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeMixShader'); k.inputs['From Min'].default_value, k.inputs['From Max'].default_value, k.inputs['To Max'].default_value = 60, 1000, .62
    air.inputs[0].default_value = (.70, .79, .89, 1); t.links.new(far.outputs['View Distance'], k.inputs[0]); t.links.new(k.outputs[0], mixed.inputs[0]); t.links.new(t.nodes['Principled BSDF'].outputs[0], mixed.inputs[1]); t.links.new(air.outputs[0], mixed.inputs[2]); t.links.new(mixed.outputs[0], t.nodes['Material Output'].inputs[0])
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = .25
png = ROOT / 'assets/studio/outlook.png'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'PNG'; r.filepath = str(png); bpy.ops.render.render(write_still=True)
import subprocess  # Blender's own Python has no Pillow; a slight softness puts the city behind the glass, out of focus
subprocess.run(['python3', '-c', 'import sys; from PIL import Image, ImageFilter; Image.open(sys.argv[1]).convert("RGB").filter(ImageFilter.GaussianBlur(1.1)).save(sys.argv[2], quality=84, method=6)', str(png), str(png.with_suffix('.webp'))], check=True); png.unlink()

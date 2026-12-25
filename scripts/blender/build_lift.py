"""Models the lift itself in Blender: rails, car frame, door gear, counterweight, buffers, pit and drive parts.

Run: python build_lift.py             writes assets/studio/parts/lift.glb

Same helpers, axes and rules as build_parts.py. Every node is centred on the plain shape it stands in for and drawn at
that shape's size (given in the comments), so the viewer (assets/lift-parts.mjs) only places it. Long members are one
metre of constant section; their fixings are separate nodes, so nothing is ever distorted by a quoted size.
Shapes are typical of the trade and schematic; they are not a manufacturer's product.
"""
import math, sys
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_parts import OUT, V, box, circle, export, extrude_y, finish, join, lathe, rect, reset, soft, sweep

def fillet(points, r, n=2):
    """Round every corner of a closed outline, as folded sheet and rolled steel have."""
    out = []
    for i, p in enumerate(points):
        a, b = points[i - 1], points[(i + 1) % len(points)]; u = (a[0] - p[0], a[1] - p[1]); w = (b[0] - p[0], b[1] - p[1]); lu, lw = math.hypot(*u), math.hypot(*w); k = min(r, lu * .45, lw * .45)
        s, e = (p[0] + u[0] / lu * k, p[1] + u[1] / lu * k), (p[0] + w[0] / lw * k, p[1] + w[1] / lw * k)
        for t in range(n + 1): t /= n; out.append(((1 - t) ** 2 * s[0] + 2 * t * (1 - t) * p[0] + t * t * e[0], (1 - t) ** 2 * s[1] + 2 * t * (1 - t) * p[1] + t * t * e[1]))
    return out

# One metre along x: section (z, y). Along y: section (x, z). Along z: section (-x, y).
def along_x(name, section, mat, x0=-.5, x1=.5, **k): return sweep(name, [(x0, 0, 0), (x1, 0, 0)], section, mat, up=(0, 1, 0), angle=k.pop('angle', 32), **k)
def along_y(name, section, mat, y0=-.5, y1=.5, **k): return sweep(name, [(0, y0, 0), (0, y1, 0)], section, mat, up=(0, 0, 1), angle=k.pop('angle', 32), **k)
def channel(depth, height, t, r=.004): # a C lying on its back edge: web at -depth/2, flanges towards +depth/2; (depth, height)
    d, h = depth / 2, height / 2; return fillet([(-d, -h), (d, -h), (d, -h + t), (-d + t, -h + t), (-d + t, h - t), (d, h - t), (d, h), (-d, h)], r)
swap = lambda section: [(b, a) for a, b in section][::-1]
flip = lambda section: [(-a, b) for a, b in section][::-1]

def bolt(x, y, z, axis='z', out=1, r=.009, mat='steel', washer=True):
    """Hex bolt with washer; its seat is at (x, y, z) and the head points along +/- axis."""
    h = r * 1.15; w = r * .28 if washer else 0; parts = [lathe('head', [(0, out * (w + h)), (r * .86, out * (w + h)), (r, out * (w + h * .82)), (r, out * w)], mat, 6, axis, (x, y, z))]
    if washer: parts.append(lathe('washer', [(r * .5, out * w), (r * 1.55, out * w), (r * 1.6, 0)], mat, 14, axis, (x, y, z)))
    return parts
def spring(r, wire, length, turns, mat, axis='y', at=(0, 0, 0), seg=14, sides=8):
    n = int(turns * seg); pts = []
    for i in range(n + 1):
        a, h = 2 * math.pi * turns * i / n, length * (i / n - .5); c, s = r * math.cos(a), r * math.sin(a)
        pts.append({'y': (at[0] + c, at[1] + h, at[2] + s), 'x': (at[0] + h, at[1] + c, at[2] + s)}[axis])
    return sweep('spring', pts, circle(wire, sides), mat, up=(0, 1, 0) if axis == 'x' else (.02, 1, .03), angle=60)
def plate(outline, y0, y1, mat, at=(0, 0, 0), axis='y', bevel=.0012):
    """Flat plate cut to an outline, thickness along an axis. axis y: outline (x, z); z: (x, y); x: (z, y)."""
    ob = finish(extrude_y(outline, y0, y1), 'plate', mat, bevel, 1)
    for v in ob.data.vertices:
        x, y, z = v.co.x, v.co.z, -v.co.y
        if axis == 'z': x, y, z = x, z, y
        elif axis == 'x': x, y, z = y, z, x
        v.co = V(x + at[0], y + at[1], z + at[2])
    import bmesh; bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free(); return ob
disc = lambda r, n=28, cx=0, cy=0: [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def holes(ob, cutters):
    """Cut round holes: cutters are (x, y, z, radius, axis)."""
    from build_parts import solidify
    for x, y, z, r, axis in cutters:
        cut = lathe('cut', [(0, .2), (r, .2), (r, -.2), (0, -.2)], 'black', 18, axis, (x, y, z)); m = ob.modifiers.new('cut', 'BOOLEAN'); m.object = cut; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; ob[f'c{len(ob.modifiers)}'] = cut.name
    names = [ob[k] for k in list(ob.keys()) if k.startswith('c')]; shade = ob['shade']
    for k in [k for k in ob.keys() if k.startswith('c')]: del ob[k]
    solidify(ob); [bpy.data.objects.remove(bpy.data.objects[n]) for n in names]; ob['shade'], ob['uv'] = shade, 'world'; return ob

def rails():
    # T rail, 1 m: foot 20 x 140 on the wall at +x, planed blade towards -x to 80 mm from the foot's centre.
    foot = fillet([(.01, -.07), (.01, .07), (-.001, .07), (-.0085, .02), (-.0085, -.02), (-.001, -.07)], .0015, 1)
    neck = [(-.006, -.012), (-.006, .012), (-.02, .0055), (-.045, .005), (-.045, -.005), (-.02, -.0055)]
    blade = fillet([(-.04, -.005), (-.04, .005), (-.044, .008), (-.08, .008), (-.08, -.008), (-.044, -.008)], .0012, 1)
    join('rail', [along_y('foot', foot, 'rail'), along_y('neck', neck, 'rail'), along_y('blade', blade, 'steel')])
    # Joint between two rail lengths, 360 high: two plates on the foot, eight bolts, and the hairline between the lengths.
    parts = [box('line', -.0808, .0, -.0006, .0006, -.0085, .0085, 'black', 0)]
    for s in (-1, 1):
        parts.append(box('plate', -.021, -.0085, -.18, .18, s * .046 - .022, s * .046 + .022, 'galvanised', .002, segments=1))
        for y in (-.135, -.05, .05, .135): parts += bolt(-.021, y, s * .046, 'x', -1, .0085)
    join('rail_joint', parts)
    # Bracket, 60 x 140 x 300: wall angles either side of the rail, a shelf, and two forged clips on the rail foot.
    parts = []
    for s in (-1, 1):
        parts += [box('wall', .022, .03, -.07, .07, *sorted((s * .078, s * .15)), 'galvanised', .002, segments=1), box('shelf', -.03, .03, -.07, -.062, *sorted((s * .078, s * .15)), 'galvanised', .002, segments=1)]
        parts.append(plate([(-.028, -.062), (.022, -.062), (.022, .055)], s * .146 - .003, s * .146 + .003, 'galvanised', axis='z', at=(0, 0, 0)))
        parts += bolt(.022, .025, s * .112, 'x', -1, .011)
        parts.append(box('clip', .0, .02, -.02, .02, *sorted((s * .052, s * .098)), 'iron', .005, segments=2)); parts += bolt(.0, 0, s * .083, 'x', -1, .0085)
    parts.append(box('strap', .0205, .0285, -.07, -.045, -.15, .15, 'galvanised', .0015, segments=1)); join('rail_bracket', parts)

def car_frame():
    join('stile', [along_y('c', fillet([(-.025, -.07), (.025, -.07), (.025, -.063), (-.018, -.063), (-.018, .063), (.025, .063), (.025, .07), (-.025, .07)], .004), 'galvanised')]) # 50 x 1 m x 140, web towards the cabin
    join('crosshead', [along_x('c', channel(.08, .18, .008), 'galvanised')])      # 1 m x 180 x 80, web at -z
    join('plank', [along_x('a', [(a - .045, b) for a, b in flip(channel(.05, .15, .008))], 'galvanised'), along_x('b', [(a + .045, b) for a, b in channel(.05, .15, .008)], 'galvanised'), along_x('p', [(a, b - .071) for a, b in rect(.15, .008)], 'galvanised')]) # 1 m x 150 x 160
    # Plates that join stile and beam: 120 x 200 x 12, six bolts.
    parts = [plate(fillet([(-.06, -.1), (.06, -.1), (.06, .06), (.03, .1), (-.03, .1), (-.06, .06)], .008), -.006, .006, 'galvanised', axis='z')]
    for x in (-.034, .034):
        for y in (-.07, 0, .055): parts += bolt(x, y, .006, 'z', 1, .0095)
    join('gusset', parts)
    # Progressive safety gear, one side (rail towards +x): housing, two jaws and the lift lever. About 120 x 170 x 150.
    parts = [box('back', -.06, -.045, -.085, .085, -.075, .075, 'machinedark', .003), box('top', -.05, .06, .07, .085, -.075, .075, 'machinedark', .003), box('bottom', -.05, .06, -.085, -.07, -.075, .075, 'machinedark', .003)]
    for s in (-1, 1):
        parts += [box('block', -.04, .058, -.07, .07, *sorted((s * .03, s * .072)), 'safety', .006, segments=2), plate([(-.03, -.055), (.054, -.055), (.054, .055), (.0, .055)], *sorted((s * .0125, s * .03)), 'steel', axis='z')]
        parts += bolt(.01, .085, s * .05, 'y', 1, .008) + bolt(.01, -.03, s * .072, 'z', s, .008)
    parts += [box('lever', -.1, -.05, -.012, .012, -.006, .006, 'steel', .002), lathe('rod', [(0, .075), (.006, .075), (.006, -.02), (0, -.02)], 'steel', 10, 'y', (-.095, 0, 0))]; join('safety_gear', parts)
    # Sliding guide shoe (rail towards +x): the arm is stretched, the head is not. Head 80 x 180 x 200.
    parts = [box('base', -.04, -.028, -.09, .09, -.1, .1, 'machinedark', .003)]
    for s in (-1, 1):
        parts += [box('jaw', -.028, .04, -.055, .055, *sorted((s * .0135, s * .045)), 'machinedark', .008, segments=2), box('liner', -.01, .0405, -.052, .052, *sorted((s * .0085, s * .0145)), 'safety', .001, segments=1), plate([(-.028, 0), (.02, 0), (-.028, .035)], *sorted((s * .025, s * .033)), 'machinedark', axis='z', at=(0, .055, 0))]
        for y in (-.072, .072): parts += bolt(-.028, y, s * .075, 'x', 1, .009)
    parts += [box('cup', -.026, .022, .06, .115, -.022, .022, 'lampred', .006, segments=2), box('lid', -.027, .023, .113, .121, -.023, .023, 'black', .003, segments=1), box('wick', .02, .036, .085, .097, -.012, .012, 'weight', .003, segments=1)]; join('shoe_head', parts)
    parts = [box('tube', -.5, .5, -.05, .05, -.06, .06, 'machinedark', .002)]; join('shoe_arm', parts)
    # Platform: 120 high edge channel, joists, and the floor plate (all one metre or one square metre).
    join('platform_edge', [along_x('c', channel(.05, .112, .006), 'galvanised')]); join('joist', [along_x('c', channel(.04, .08, .005), 'bracket')]); join('sheet', [box('sheet', -.5, .5, -.5, .5, -.5, .5, 'galvanised', 0)])
    join('pad', [box('steel', -.045, .045, .012, .018, -.045, .045, 'steel', .001, segments=1), lathe('rubber', [(0, .012), (.036, .012), (.04, 0), (.036, -.014), (0, -.014)], 'black', 20)])
    # Toe guard below the car sill, 1200 x 750 x 20: folded edges, two ribs and the bent foot.
    parts = [box('sheet', -.6, .6, -.33, .375, -.001, .001, 'galvanised', 0), plate([(-.6, 0), (.6, 0), (.58, .062), (-.58, .062)], -.001, .001, 'galvanised', axis='z', at=(0, -.33, 0))]
    foot = parts[-1]
    for v in foot.data.vertices: y = v.co.z; v.co.z = -.33 - (y + .33) * .86; v.co.y += (y + .33) * .5
    for x in (-.6, .6): parts.append(box('fold', *sorted((x, x * .997)), -.33, .375, -.022, .001, 'galvanised', .0008, segments=1))
    for x in (-.28, .28): parts.append(sweep('rib', [(x, -.31, -.001), (x, .36, -.001)], fillet([(-.03, 0), (-.018, -.016), (.018, -.016), (.03, 0)], .003, 1), 'galvanised', up=(0, 0, 1)))
    for x in (-.5, -.17, .17, .5): parts += bolt(x, .35, .001, 'z', 1, .007)
    join('apron', parts)
    # Stiffener on the outside of the cabin walls: 1 m high hat section, 50 wide, standing 22 proud (towards +x).
    join('rib', [along_y('hat', [(-.002, -.02), (.02, -.015), (.02, .015), (-.002, .02)], 'galvanised')])
    # Roof: guard-rail post (1 m, tube 30), its foot, one metre of rail, hatch 500 x 20 x 600, inspection station 280 x 160 x 140.
    join('tube', [along_y('t', circle(.5, 18), 'galvanised', angle=60)])
    join('post_foot', [box('foot', -.045, .045, 0, .008, -.035, .035, 'galvanised', .002, segments=1), lathe('collar', [(.0155, .05), (.021, .05), (.022, .046), (.022, .008)], 'galvanised', 20), *bolt(-.032, .008, 0, 'y', 1, .007), *bolt(.032, .008, 0, 'y', 1, .007)])
    join('tee', [lathe('collar', [(.0155, .026), (.021, .026), (.022, .022), (.022, -.022), (.021, -.026), (.0155, -.026)], 'galvanised', 20), *bolt(.021, 0, 0, 'x', 1, .0055, washer=False)]); join('post_cap', [lathe('cap', [(0, .012), (.01, .011), (.0165, .004), (.0165, -.004)], 'black', 18)])
    parts = [box('frame', -.25, .25, -.01, .002, -.3, .3, 'galvanised', .002, segments=1), box('lid', -.232, .232, .002, .012, -.282, .282, 'cabinet', .004, segments=2)]
    for z in (-.18, .18): parts += [lathe('hinge', [(0, .04), (.008, .04), (.008, -.04), (0, -.04)], 'steel', 12, 'z', (-.236, .012, z))]
    parts += [sweep('grip', [(.15, .012, -.05), (.15, .042, -.05), (.15, .042, .05), (.15, .012, .05)], circle(.006, 10), 'steel', up=(1, 0, 0)), lathe('lock', [(0, .02), (.016, .02), (.018, .012)], 'black', 18, 'y', (.2, 0, 0)), plate([(-.05, -.03), (.05, -.03), (.05, .03), (-.05, .03)], .012, .0128, 'safety', at=(-.02, 0, 0))]; join('hatch', parts)
    parts = [box('body', -.14, .14, -.08, .062, -.07, .07, 'cabinet', .008, segments=2), box('lid', -.142, .142, .062, .078, -.072, .072, 'cabinet', .006, segments=2), box('legend', -.128, .128, .078, .0788, -.058, .058, 'black', 0)]
    parts += [lathe('guard', [(.03, .0785), (.034, .0785), (.034, .088), (.03, .088)], 'safety', 28, 'y', (-.088, 0, 0)), lathe('stem', [(.012, .0785), (.012, .096)], 'black', 18, 'y', (-.088, 0, 0)), lathe('stop', [(0, .116), (.014, .114), (.024, .105), (.026, .098), (.022, .094), (0, .094)], 'red', 28, 'y', (-.088, 0, 0))]
    for i, x in enumerate((-.028, .012, .052)): parts += [lathe('ring', [(.0135, .0785), (.0135, .084), (.0105, .086)], 'steel', 20, 'y', (x, 0, .022)), lathe('button', [(0, .0885), (.0095, .087), (.0105, .0785)], ('cabinet', 'cabinet', 'lampgreen')[i], 20, 'y', (x, 0, .022))]
    parts += [lathe('knobring', [(.017, .0785), (.017, .085), (.013, .087)], 'steel', 22, 'y', (.1, 0, .02)), box('knob', .0955, .1045, .085, .101, .002, .038, 'black', .002), box('socket', -.03, .065, .0785, .087, -.05, -.012, 'black', .003)]
    for x in (-.1, .1): parts.append(lathe('gland', [(0, .032), (.006, .032), (.008, .026), (.014, .024), (.014, 0)], 'black', 12, 'z', (x, -.03, .07)))
    parts.append(sweep('lead', [(-.1, -.03, .1), (-.1, -.05, .15), (-.13, -.075, .2), (-.2, -.078, .24)], circle(.006, 8), 'black')); join('roof_station', parts)

def doors():
    # Sill: 1 m of extruded aluminium, 50 high, 100 deep, three grooves and a worn nose.
    top = [(-.05, .025)]
    for c in (-.026, .0, .026): top += [(c - .0055, .025), (c - .0055, .009), (c + .0055, .009), (c + .0055, .025)]
    join('sill', [along_x('s', fillet([(-.05, -.025), (.05, -.025), (.05, .025)][::1] + top[::-1], .0012, 1), 'aluminium')])
    join('sill_angle', [along_x('a', fillet([(-.03, .05), (.03, .05), (.03, .043), (-.022, .043), (-.022, -.05), (-.03, -.05)], .003, 1), 'galvanised')])
    join('sill_support', [box('leg', -.03, .03, -.05, .043, .022, .03, 'galvanised', .002, segments=1), plate([(-.022, .043), (.024, .043), (.024, -.045)], -.004, .004, 'galvanised', axis='x'), *bolt(0, -.02, .022, 'z', -1, .009)])
    # Door leaves, 500 x 2100 x 24, visible face at +z: rolled edges, folded ends, two hat ribs and sill shoes on the other side.
    join('leaf', [box('skin', -.25, .25, -1, 1, 0, .012, 'stainless', .0012, segments=1), box('back', -.249, .249, -1, 1, -.012, 0, 'galvanised', .002, segments=1)])
    join('leaf_rib', [along_y('hat', fillet([(-.024, .002), (-.017, -.013), (.017, -.013), (.024, .002)][::-1], .003), 'galvanised')])
    join('leaf_shoe', [box('foot', -.03, .03, -.016, .012, -.0035, .0035, 'black', .0015, segments=1), box('plate', -.034, .034, .0, .034, -.0115, -.0085, 'steel', .001, segments=1), *bolt(-.02, .019, -.0115, 'z', -1, .0048, washer=False), *bolt(.02, .019, -.0115, 'z', -1, .0048, washer=False)])
    # Light curtain edge, 1 m high, 20 x 34: black extrusion with the lens strip towards the opening (-x).
    join('curtain', [along_y('body', fillet([(-.007, -.017), (.01, -.017), (.01, .017), (-.007, .017)], .003), 'black'), along_y('lens', fillet([(-.01, -.009), (-.006, -.011), (-.006, .011), (-.01, .009)], .002, 1), 'lens')])
    # Door coupler, 160 x 500 x 25: two vanes on a parallel linkage.
    parts = [box('back', -.05, .05, -.2, .2, -.0125, -.0085, 'galvanised', .001, segments=1)]
    for s in (-1, 1): parts += [box('vane', *sorted((s * .038, s * .042)), -.25, .25, -.006, .03, 'steel', .0015, segments=1), box('fold', *sorted((s * .042, s * .062)), -.24, .24, -.006, -.002, 'steel', .001, segments=1)]
    for y in (-.15, .15): parts += [sweep('link', [(-.04, y - .03, .002), (.04, y + .03, .002)], rect(.018, .005), 'iron', up=(0, 1, 0)), *bolt(0, y, .004, 'z', 1, .009), *bolt(-.04, y - .03, .004, 'z', 1, .006), *bolt(.04, y + .03, .004, 'z', 1, .006)]
    parts += [box('arm', -.02, .02, .2, .236, -.008, .008, 'machinedark', .003, segments=1), spring(.008, .0016, .11, 9, 'steel', at=(.0, .085, .012), seg=10, sides=5)]; join('coupler', parts)
    # Hanger plate, 1 m wide x 1 m high x 8 (scaled to the leaf), its roller (radius 45, 30 wide, axis y) and the adjusting bolts.
    join('hanger', [box('plate', -.5, .5, -.5, .5, -.5, .5, 'galvanised', 0)]); join('hanger_bolts', [*bolt(0, 0, 0, 'z', 1, .0095), box('slot', -.007, .007, -.02, .02, -.0004, .0004, 'black', 0)])
    join('roller', [lathe('tyre', [(.03, -.011), (.041, -.011), (.045, -.007), (.039, -.0035), (.0385, 0), (.039, .0035), (.045, .007), (.041, .011), (.03, .011)], 'black', 32), lathe('race', [(.0, .0095), (.0125, .0095), (.0135, .0085), (.029, .0085), (.03, .0095), (.0315, .0095), (.0315, -.0095), (0, -.0095)], 'steel', 28), *bolt(0, .0095, 0, 'y', 1, .0105, washer=False), lathe('stub', [(0, -.017), (.011, -.017), (.011, -.0095)], 'steel', 14)])
    join('kick_roller', [lathe('r', [(0, -.009), (.012, -.009), (.0135, -.006), (.0135, .006), (.012, .009), (0, .009)], 'steel', 18)])
    # Landing door header, 1 m. Origin: wall face (z = 0) and roller centre (y = 0). Beam against the wall, open to the shaft.
    join('header', [along_x('beam', fillet([(-.004, -.1), (-.004, .075), (-.072, .075), (-.072, .056), (-.066, .056), (-.066, .068), (-.011, .068), (-.011, -.093), (-.03, -.093), (-.03, -.1)][::-1], .003, 1), 'galvanised')])
    # Its rolled running rail, 1 m: the roller's groove sits on the lip at (0, -.039); the leg reaches back towards the wall.
    join('track', [along_x('rail', fillet([(-.005, -.044), (0, -.039), (.005, -.044), (.005, -.068), (.036, -.068), (.036, -.076), (-.005, -.076)][::-1], .0012, 1), 'steel')])
    parts = [box('cheek', -.004, .004, -.1, .075, -.09, -.004, 'galvanised', .002, segments=1), lathe('pulley', [(0, .005), (.028, .005), (.034, .009), (.036, .008), (.03, 0), (.036, -.008), (.034, -.009), (.028, -.005), (0, -.005)], 'black', 28, 'z', (-.05, .022, -.08)), box('fold', -.03, 0, -.01, .055, -.072, -.069, 'galvanised', .001, segments=1), *bolt(-.05, .022, -.085, 'z', -1, .007)]; join('header_end', parts)
    parts = [box('base', -.08, .08, -.06, -.054, -.04, .035, 'galvanised', .001, segments=1), box('contact', -.075, -.005, -.05, .045, -.036, .03, 'cabinet', .006, segments=2), box('window', -.066, -.014, -.01, .036, -.0375, -.035, 'lens', .001, segments=1)]
    parts += [plate(fillet([(-.01, -.018), (.085, -.018), (.085, .024), (.066, .024), (.066, .002), (-.01, .012)], .003, 1), -.004, .004, 'steel', axis='z', at=(0, -.018, -.012)), *bolt(.012, -.02, -.016, 'z', -1, .008), lathe('gland', [(0, .02), (.005, .02), (.01, .012), (.01, 0)], 'black', 12, 'y', (-.04, .045, 0))]; join('lock', parts)
    join('closer', [spring(.012, .0024, .5, 34, 'steel', 'x', seg=8, sides=4)])
    # Frame round the opening, folded stainless: jamb 80 x 1 m x 260 (opening towards +x) and lintel 1 m x 80 x 260.
    jamb = fillet([(-.04, .13), (.04, .13), (.04, -.13), (.0, -.13), (.0, -.126), (.036, -.126), (.036, .126), (-.036, .126), (-.036, .104), (-.04, .104)], .0025, 2)
    join('jamb', [along_y('j', jamb[::-1], 'stainless')]); join('lintel', [along_x('l', [(z, -x) for x, z in jamb], 'stainless')])
    # Lit parts of the landing: display frame 340 x 140 x 20 and lantern 80 x 160 x 20; their lamps stay live in the viewer.
    parts = [box('back', -.168, .168, -.068, .068, -.01, .006, 'black', .003, segments=1)]
    for s in (-1, 1): parts += [box('side', *sorted((s * .134, s * .17)), -.07, .07, -.01, .0135, 'stainless', .003, segments=2), box('bar', -.135, .135, *sorted((s * .04, s * .07)), -.01, .0135, 'stainless', .003, segments=2)]
    join('display', parts); parts = [box('back', -.038, .038, -.078, .078, -.01, .006, 'black', .003, segments=1)]
    for s in (-1, 1): parts += [box('side', *sorted((s * .027, s * .04)), -.08, .08, -.01, .0135, 'stainless', .003, segments=2), box('bar', -.028, .028, *sorted((s * .062, s * .08)), -.01, .0135, 'stainless', .003, segments=2)]
    join('lantern', parts)

def operator():
    """Car door operator; z = 0 is the middle of its backing panel, +z faces the landing, as in model-detail.mjs."""
    join('op_beam', [along_x('beam', fillet([(-.012, -.115), (.04, -.115), (.04, -.108), (-.004, -.108), (-.004, .2), (.02, .2), (.02, .208), (-.03, .208), (-.03, .19), (-.024, .19), (-.024, .2), (-.012, .2)], .003, 1), 'dark'), along_x('rail', fillet([(-.005, -.016), (.036, -.016), (.036, -.008), (.034, -.004), (.034, .007), (.029, .012), (.024, .007), (.024, -.006), (-.005, -.006)], .0012, 1), 'steel')])
    parts = [lathe('wheel', [(.0, -.008), (.09, -.008), (.106, -.014), (.114, -.014), (.111, -.009), (.111, .009), (.114, .014), (.106, .014), (.098, .008), (.09, .004), (.04, .004), (.036, .012), (0, .012)], 'safety', 56, 'z'), lathe('hub', [(0, .032), (.02, .032), (.024, .028), (.024, .01)], 'dark', 28, 'z'), *bolt(0, 0, .032, 'z', 1, .012)]
    for i in range(5): a = 2 * math.pi * i / 5; parts.append(lathe('hole', [(0, .0046), (.017, .0046), (.0185, .0035)], 'black', 18, 'z', (.066 * math.cos(a), .066 * math.sin(a), 0)))
    join('op_wheel', parts)
    join('op_return', [lathe('wheel', [(0, -.012), (.034, -.012), (.034, -.009), (.03, -.008), (.03, .008), (.034, .009), (.034, .012), (.014, .012), (.012, .006), (0, .006)], 'dark', 32, 'z'), *bolt(0, 0, .006, 'z', 1, .01), box('slide', -.05, .035, -.018, .018, -.075, -.066, 'galvanised', .002, segments=1)])
    fins = []
    for i in range(24):
        a = 2 * math.pi * i / 24; h = math.pi / 24
        for t, r in ((-.6, .053), (-.3, .062), (.3, .062), (.6, .053)): fins.append((r * math.cos(a + t * h), r * math.sin(a + t * h)))
    body = plate(fins, -.07, .05, 'machine', axis='z', bevel=0)
    parts = [body, lathe('front', [(.018, .066), (.05, .064), (.063, .058), (.064, .05), (.064, .046), (.05, .046)], 'steel', 40, 'z'), lathe('cap', [(0, -.092), (.05, -.092), (.058, -.086), (.06, -.07), (.05, -.07)], 'black', 36, 'z'), lathe('pulley', [(0, .112), (.022, .112), (.025, .109), (.025, .106), (.021, .104), (.021, .09), (.025, .088), (.025, .085), (.01, .083), (.01, .066)], 'dark', 28, 'z')]
    for i in range(4): a = math.pi * (i + .5) / 2; parts += bolt(.048 * math.cos(a), .048 * math.sin(a), .064, 'z', 1, .005, washer=False)
    parts += [box('foot', -.085, .085, -.17, .02, -.076, -.068, 'galvanised', .003, segments=1), box('plug', -.03, .03, .055, .085, -.06, -.01, 'black', .004, segments=1), sweep('lead', [(-.028, .07, -.05), (-.06, .068, -.058), (-.088, .03, -.062), (-.092, -.03, -.062), (-.09, -.12, -.06)], circle(.006, 8), 'black')]; join('op_motor', parts)
    parts = [box('case', -.095, .095, -.08, .08, -.05, .045, 'machine', .006, segments=2), box('lid', -.09, .09, -.075, .075, .044, .052, 'cabinet', .003, segments=1), box('label', -.055, .02, .018, .056, .052, .0525, 'plate', 0), lathe('led', [(0, .056), (.004, .055), (.005, .052)], 'lampgreen', 12, 'z', (.06, .04, 0))]
    for i in range(6): parts.append(box('fin', -.085, .085, .08, .092, -.042 + i * .015, -.038 + i * .015, 'machine', 0))
    for x in (-.06, -.02, .02, .06): parts.append(lathe('gland', [(0, -.024), (.005, -.024), (.009, -.016), (.009, 0)], 'black', 10, 'y', (x, -.08, 0)))
    for x in (-.083, .083):
        for y in (-.068, .068): parts.append(lathe('screw', [(0, .0545), (.004, .0545), (.004, .052)], 'steel', 10, 'z', (x, y, 0)))
    join('op_control', parts)
    join('op_mount', [plate(fillet([(-.055, -.105), (.055, -.105), (.055, -.095), (-.045, .08), (-.045, .105), (-.055, .105)], .003, 1), -.004, .004, 'galvanised', axis='x', at=(-.028, 0, 0)), plate(fillet([(-.055, -.105), (.055, -.105), (.055, -.095), (-.045, .08), (-.045, .105), (-.055, .105)], .003, 1), -.004, .004, 'galvanised', axis='x', at=(.028, 0, 0)), box('back', -.032, .032, -.105, .105, -.055, -.048, 'galvanised', .001, segments=1), box('foot', -.032, .032, -.105, -.098, -.055, .055, 'galvanised', .001, segments=1), *bolt(0, .06, -.048, 'z', 1, .009), *bolt(0, -.03, -.048, 'z', 1, .009)])
    join('belt', [along_x('b', fillet([(-.006, -.0025), (.006, -.0025), (.006, .0025), (-.006, .0025)], .001, 1), 'black')]); join('op_duct', [along_x('d', fillet([(-.009, -.011), (.009, -.011), (.009, .011), (-.009, .011)], .003, 1), 'cabinet')])

def counterweight():
    join('cwt_stile', [along_y('c', fillet([(-.03, -.05), (.03, -.05), (.03, -.043), (-.023, -.043), (-.023, .043), (.03, .043), (.03, .05), (-.03, .05)], .003), 'galvanised')])  # 60 x 1 m x 100, open towards +x (the weights)
    join('cwt_beam', [along_x('c', channel(.1, .12, .008), 'galvanised')])                # 1 m x 120 x 100
    # Filler weight, 720 x 125 x 90: cast block with chamfered edges, ends notched for the frame, a hand recess and a cast mark.
    out = fillet([(-.36, -.028), (-.335, -.028), (-.335, -.045), (.335, -.045), (.335, -.028), (.36, -.028), (.36, .028), (.335, .028), (.335, .045), (-.335, .045), (-.335, .028), (-.36, .028)], .004, 1)
    parts = [finish(extrude_y(out, -.0605, .0605), 'block', 'weight', .004, 1)]
    for s in (-1, 1): parts += [box('recess', *sorted((s * .2, s * .29)), -.018, .02, .0448, .0454, 'black', 0), box('mark', -.075, .075, -.022, .024, .0445, .0466, 'weight', .0015, segments=1)]
    bpy.data.objects.remove(parts.pop()); join('filler', parts)
    join('rod', [along_y('r', circle(.5, 14), 'steel', angle=60)]); join('rod_nut', [*bolt(0, 0, 0, 'y', 1, .017), lathe('end', [(0, .055), (.0085, .055), (.0095, .05), (.0095, .02)], 'steel', 12)])
    # Counterweight guide shoe, 160 x 160 x 80 (rail blade at the middle, along z).
    parts = [box('base', -.08, .08, -.08, .08, .024, .036, 'machinedark', .003, segments=1)]
    for s in (-1, 1):
        parts += [box('jaw', *sorted((s * .0135, s * .042)), -.05, .05, -.036, .024, 'machinedark', .006, segments=2), box('liner', *sorted((s * .0085, s * .0145)), -.047, .047, -.0365, .005, 'safety', .001, segments=1)]
        for y in (-.058, .058): parts += bolt(s * .062, y, .024, 'z', -1, .008)
    join('cwt_shoe', parts)
    # Rope end, 260 high: wedge socket, threaded rod, spring between cups, lock nuts and split pin. The rope arrives at the top.
    parts = [plate(fillet([(-.013, .13), (.013, .13), (.024, .045), (.014, .02), (-.014, .02), (-.024, .045)], .003, 2), -.012, .012, 'iron', axis='z'), lathe('pin', [(0, .019), (.006, .019), (.007, .016), (.007, -.016), (.006, -.019), (0, -.019)], 'steel', 14, 'z', (0, .035, 0)), lathe('rod', [(0, .03), (.0085, .03), (.0085, -.13), (0, -.13)], 'steel', 14)]
    parts += [lathe('cup', [(.009, -.006), (.022, -.006), (.022, -.012), (.018, -.013)], 'steel', 22), spring(.0165, .0032, .062, 5.5, 'dark', at=(0, -.045, 0), seg=14, sides=7), lathe('cup', [(.009, -.084), (.022, -.084), (.022, -.078), (.018, -.077)], 'steel', 22), *bolt(0, -.084, 0, 'y', -1, .0135, washer=False), *bolt(0, -.1, 0, 'y', -1, .0135, washer=False)]; join('rope_end', parts)
    parts = [box('plate', -.25, .25, -.02, .02, -.07, .07, 'galvanised', .003, segments=1)]
    for x in (-.21, .21):
        for z in (-.045, .045): parts += bolt(x, .02, z, 'y', 1, .01)
    join('hitch_plate', parts)
    # Pulley cheek, 160 deep, 1 m high (scaled), and its flanged bearing; shaft along x.
    join('cheek', [plate(fillet([(-.08, -.5), (.08, -.5), (.08, -.2), (.055, .47), (.03, .5), (-.03, .5), (-.055, .47), (-.08, -.2)], .01, 2), -.006, .006, 'machinedark', axis='x')])
    parts = [lathe('flange', [(0, .038), (.026, .038), (.03, .034), (.034, .016), (.058, .013), (.06, .006)], 'machine', 32, 'x')]
    for a in range(4): t = math.pi * (a + .5) / 2; parts += bolt(.0125, .045 * math.sin(t), .045 * math.cos(t), 'x', 1, .0065, washer=False)
    join('flange', parts)
    # Two-groove rope pulley: radius 1 where the rope runs (saved at 0.9), grooves at +-50 mm along y, 190 mm wide.
    pts = [(.3, -.03), (.82, -.03), (.86, -.05), (.86, -.092), (1.08, -.095)]
    for c in (-.05, .05): pts += [(1.08, c - .02), (.97, c - .007), (.96, c), (.97, c + .007), (1.08, c + .02)]
    pts += [(1.08, .095), (.86, .092), (.86, .05), (.82, .03), (.3, .03)]
    wheel = join('pulley', [lathe('wheel', pts, 'iron', 48), lathe('hub', [(0, .09), (.2, .09), (.24, .08), (.3, .03), (.3, -.03), (.24, -.08), (.2, -.09), (0, -.09)], 'steel', 28), *[lathe('hole', [(0, y), (.13, y)], 'black', 20, 'y', (.56 * math.cos(math.pi * k / 3), 0, .56 * math.sin(math.pi * k / 3))) for k in range(6) for y in (-.031, .031)]])
    for v in wheel.data.vertices: v.co.x *= .9; v.co.y *= .9

def pit():
    # Oil buffer: base 300 x 60 x 300, body (unit radius .09, 1 m), collar, chromed rod (radius .05), return spring and striker 200 x 30 x 200.
    parts = [box('plate', -.15, .15, -.03, -.012, -.15, .15, 'machinedark', .003, segments=1), lathe('ring', [(.09, .03), (.104, .03), (.112, .022), (.118, -.012)], 'red', 40)]
    for s in (-1, 1):
        for z in (-1, 1): parts += bolt(s * .12, -.012, z * .12, 'y', 1, .014)
    join('buffer_base', parts); join('buffer_tube', [along_y('t', circle(.09, 40), 'red', angle=60, caps=False)])
    parts = [lathe('collar', [(.052, .034), (.07, .034), (.074, .03), (.076, .014), (.098, .012), (.101, .008), (.101, -.012), (.098, -.016), (.09, -.018)], 'machinedark', 44)]
    for i in range(6): a = math.pi * (i + .5) / 3; parts += bolt(.087 * math.cos(a), .012, .087 * math.sin(a), 'y', 1, .007, washer=False)
    join('buffer_collar', parts); join('buffer_rod', [along_y('r', circle(.05, 36), 'steel', angle=60)]); join('buffer_spring', [spring(.072, .0055, 1, 9, 'dark', seg=24, sides=8)])
    parts = [box('plate', -.1, .1, -.015, .0, -.1, .1, 'machinedark', .003, segments=1), lathe('rubber', [(0, .017), (.078, .017), (.086, .011), (.088, 0)], 'black', 36), lathe('cup', [(.05, -.04), (.08, -.04), (.082, -.036), (.082, -.015)], 'machinedark', 36)]; join('striker', parts)
    parts = [sweep('pipe', [(.088, -.1, 0), (.112, -.1, 0), (.112, .1, 0), (.088, .1, 0)], circle(.006, 10), 'steel', up=(0, 0, 1)), box('glass', .105, .119, -.05, .05, -.007, .007, 'lens', .002, segments=1), lathe('plug', [(0, .012), (.009, .012), (.009, 0)], 'steel', 6, 'x', (.1, .13, 0))]; join('oil_gauge', parts)
    angle = fillet([(-.025, -.025), (.025, -.025), (.025, -.019), (-.019, -.019), (-.019, .025), (-.025, .025)], .002, 1); join('angle', [along_y('a', angle, 'machinedark')])
    parts = [box('plate', -.5, .5, -.006, .006, -.5, .5, 'machinedark', 0)]; join('stand_plate', parts)
    # Stop station on the pit wall (wall at -x), plate 20 x 240 x 160: enclosure, mushroom button, socket and light switch.
    parts = [box('box', -.01, .045, -.12, .12, -.08, .08, 'cabinet', .008, segments=2), box('field', .0448, .0456, -.105, .105, -.066, .066, 'safety', 0), lathe('collar', [(.03, .045), (.03, .052), (.024, .054)], 'black', 28, 'x', (0, .045, 0)), lathe('stop', [(0, .088), (.018, .086), (.03, .076), (.032, .068), (.027, .064), (0, .064)], 'red', 32, 'x', (0, .045, 0)), lathe('stem', [(.013, .05), (.013, .066)], 'black', 18, 'x', (0, .045, 0)), lathe('socket', [(0, .047), (.024, .047), (.026, .052), (.03, .052), (.032, .046)], 'black', 28, 'x', (0, -.058, .026)), box('rocker', .045, .053, -.078, -.04, -.052, -.026, 'cabinet', .002, segments=1)]
    for s in (-1, 1): parts.append(lathe('gland', [(0, .026), (.006, .026), (.011, .018), (.011, 0)], 'black', 12, 'y', (.018, .12, s * .035))); parts.append(sweep('pipe', [(.018, .14, s * .035), (.006, .2, s * .035), (.004, .5, s * .035)], circle(.0075, 10), 'galvanised', up=(0, 0, 1)))
    join('stop_station', parts)
    # Bulkhead lamp, 360 x 50 x 80, wall at -z: base, lens and wire guard.
    parts = [box('base', -.18, .18, -.04, .04, -.04, -.012, 'cabinet', .008, segments=2), box('lens', -.165, .165, -.029, .029, -.014, .03, 'lamp', .012, segments=3)]
    for x in (-.11, 0, .11): parts.append(sweep('wire', [(x, -.038, -.014), (x, -.036, .03), (x, -.02, .039), (x, .02, .039), (x, .036, .03), (x, .038, -.014)], circle(.0022, 6), 'steel', up=(1, 0, 0)))
    parts.append(sweep('wire', [(-.172, 0, -.014), (-.17, 0, .03), (-.155, 0, .041), (.155, 0, .041), (.17, 0, .03), (.172, 0, -.014)], circle(.0022, 6), 'steel', up=(0, 1, 0))); join('bulkhead', parts)
    # Ladder: rung 350 along y (axis of the plain cylinder), wall bracket (wall at -x).
    join('rung', [along_y('r', soft(.03, .03, .006, 2), 'galvanised', -.175, .175, angle=40)]); join('ladder_rail', [along_y('r', fillet([(-.012, -.025), (.012, -.025), (.012, .025), (-.012, .025)], .003, 2), 'galvanised')])
    join('ladder_bracket', [box('arm', -.09, 0, -.02, .02, -.003, .003, 'galvanised', .001, segments=1), box('wall', -.09, -.084, -.045, .045, -.025, .025, 'galvanised', .0015, segments=1), *bolt(-.084, .028, .0, 'x', 1, .008), *bolt(-.084, -.028, .0, 'x', 1, .008)])
    # Grooved wheel, radius .16, 60 wide, axis x (governor tension pulley), and its weighted frame.
    join('groove_wheel', [lathe('wheel', [(.05, -.012), (.12, -.012), (.135, -.02), (.16, -.022), (.164, -.018), (.154, -.004), (.154, .004), (.164, .018), (.16, .022), (.135, .02), (.12, .012), (.05, .012)], 'iron', 52, 'x'), lathe('hub', [(0, -.036), (.024, -.036), (.05, -.026), (.052, -.012), (.052, .012), (.05, .026), (.024, .036), (0, .036)], 'steel', 28, 'x')])
    parts = [box('cheek', s * .04 - .003, s * .04 + .003, -.2, .03, -.02, .02, 'machinedark', .002, segments=1) for s in (-1, 1)]
    parts += [box('weight', -.075, .075, -.31, -.2, -.11, .11, 'weight', .008, segments=2), box('strap', -.046, .046, -.202, -.18, -.03, .03, 'machinedark', .003, segments=1), *bolt(.043, 0, 0, 'x', 1, .013), *bolt(-.043, 0, 0, 'x', -1, .013)]; join('tension', parts)
    parts = [box('box', -.06, .052, -.15, .15, -.08, .08, 'cabinet', .006, segments=2), box('lid', -.066, -.058, -.144, .144, -.074, .074, 'cabinet', .003, segments=1)]
    for s in (-1, 1):
        for y in (-.128, .128): parts.append(lathe('screw', [(0, -.0685), (.005, -.0685), (.006, -.066)], 'steel', 10, 'x', (0, y, s * .06)))
        parts.append(lathe('gland', [(0, -.034), (.008, -.034), (.015, -.022), (.015, 0)], 'black', 12, 'y', (0, -.15, s * .035)))
    parts.append(box('label', -.0668, -.066, .03, .09, -.05, .05, 'safety', 0)); join('junction', parts)

def drive():
    i = fillet([(-.5, -.5), (.5, -.5), (.5, -.42), (.045, -.4), (.045, .4), (.5, .42), (.5, .5), (-.5, .5), (-.5, .42), (-.045, .4), (-.045, -.4), (-.5, -.42)], .02, 2); join('ibeam', [along_x('i', i, 'machinedark')]) # unit depth and height
    parts = [box('deck', -.5, .5, -.5, .1, -.5, .5, 'galvanised', 0)]; join('deck', parts)
    # Floor bar grid, 200 x 30 x 200, tiled over the service platform.
    parts = [box('bar', -.1, .1, -.015, .015, -.1 + k * .034, -.096 + k * .034, 'galvanised', 0) for k in range(6)] + [box('cross', x - .002, x + .002, -.004, .014, -.1, .1, 'galvanised', 0) for x in (-.075, -.025, .025, .075)]; join('grating', parts)
    # Plummer block (shaft along y, up = +x), radius .14, 240 long.
    parts = [lathe('ring', [(.075, -.075), (.118, -.075), (.13, -.06), (.13, .06), (.118, .075), (.075, .075), (.075, .055), (.0, .055)], 'machine', 48), lathe('seal', [(0, -.055), (.075, -.055), (.08, -.075)], 'black', 32), box('sole', -.14, -.112, -.055, .055, -.19, .19, 'machine', .006, segments=2), box('split', -.004, .004, -.066, .066, -.142, .142, 'machinedark', .002, segments=1), lathe('nipple', [(0, .025), (.005, .025), (.006, .012), (.009, .01), (.009, 0)], 'safety', 12, 'x', (.13, 0, 0))]
    for s in (-1, 1): parts += [box('ear', -.13, .05, -.045, .045, *sorted((s * .1, s * .15)), 'machine', .012, segments=2), *bolt(.05, 0, s * .135, 'x', 1, .013), *bolt(-.112, 0, s * .172, 'x', 1, .012)]
    join('plummer', parts)
    # Fabricated support, unit box: two side plates, top and bottom plates, and a centre rib (used under bearing and motor).
    parts = [box('top', -.5, .5, .42, .5, -.5, .5, 'machinedark', 0), box('foot', -.5, .5, -.5, -.42, -.5, .5, 'machinedark', 0), box('rib', -.44, .44, -.42, .42, -.03, .03, 'machinedark', 0)] + [box('side', *sorted((s * .36, s * .44)), -.42, .42, -.46, .46, 'machinedark', 0) for s in (-1, 1)]; join('support', parts)
    # Brake disc, radius 1, 30 thick, with cooling slots; and the brake caliper, 160 x 200 x 300, disc in the slot along the middle.
    parts = [lathe('disc', [(.3, .015), (.97, .015), (1, .011), (1, -.011), (.97, -.015), (.3, -.015)], 'steel', 72), lathe('bell', [(0, .034), (.28, .034), (.33, .026), (.36, .0152)], 'iron', 48), lathe('bell', [(0, -.034), (.28, -.034), (.33, -.026), (.36, -.0152)], 'iron', 48)]
    for k in range(12):
        for r in (.55, .72, .88): a = 2 * math.pi * (k + r) / 12; parts += [lathe('hole', [(0, s * .0156), (.028, s * .0156)], 'black', 12, 'y', (r * math.cos(a), 0, r * math.sin(a))) for s in (-1, 1)]
    join('disc', parts)
    parts = [box('bridge', -.08, .08, .035, .1, -.13, .13, 'red', .014, segments=2)]
    for s in (-1, 1):
        parts += [box('arm', *sorted((s * .022, s * .08)), -.1, .06, -.15, .15, 'red', .012, segments=2), box('pad', *sorted((s * .0155, s * .024)), -.085, .01, -.1, .1, 'black', .002, segments=1), lathe('magnet', [(0, s * .125), (.05, s * .125), (.058, s * .118), (.058, s * .08)], 'machinedark', 32, 'x', (0, -.02, 0))]
        for z in (-.105, .105): parts += bolt(s * .08, -.02, z, 'x', s, .012)
    parts += [lathe('eye', [(0, .124), (.012, .124), (.016, .118), (.016, .1)], 'steel', 16, 'y', (0, 0, 0)), sweep('lead', [(.1, -.06, .05), (.13, -.1, .09), (.12, -.1, .2), (.05, -.09, .28)], circle(.007, 8), 'black')]; join('caliper', parts)
    # Gearless machine for lifts without a machine room; same place and axis as the motor: shaft along y (sheave = +y), up = +x.
    parts = [lathe('stator', [(.0, .3), (.2, .3), (.22, .29), (.3, .275), (.36, .27), (.375, .262)] + [q for k in range(9) for q in ((.375, .245 - k * .054), (.398, .242 - k * .054), (.398, .224 - k * .054), (.375, .22 - k * .054))] + [(.375, -.24), (.37, -.262), (.33, -.275), (.16, -.285), (.0, -.285)], 'machine', 48)]
    parts += [lathe('flange', [(.375, .285), (.405, .285), (.41, .28), (.41, .262), (.375, .262)], 'machinedark', 48), lathe('nose', [(0, .375), (.12, .375), (.13, .368), (.135, .3)], 'steel', 40), lathe('encoder', [(0, -.35), (.052, -.35), (.06, -.342), (.064, -.285)], 'black', 36), lathe('coil', [(.14, -.32), (.24, -.32), (.25, -.312), (.25, -.27)], 'red', 48)]
    for k in range(8): a = 2 * math.pi * (k + .5) / 8; parts += bolt(.31 * math.cos(a), -.277, .31 * math.sin(a), 'y', -1, .013, washer=False) + bolt(.392 * math.cos(a), .285, .392 * math.sin(a), 'y', 1, .01, washer=False)
    parts += [box('terminal', .36, .5, -.12, .12, -.13, .13, 'machine', .014, segments=2), box('lid', .498, .52, -.126, .126, -.136, .136, 'machinedark', .006, segments=2), box('nameplate', -.05, .05, -.07, .07, .394, .403, 'plate', .001, segments=1), sweep('eye', [(.41 + .032 * math.cos(math.radians(t)), .19, .032 * math.sin(math.radians(t))) for t in range(0, 361, 24)], circle(.009, 8), 'steel', caps=False, up=(0, 1, 0))]
    for z in (-.07, 0, .07): parts.append(lathe('gland', [(0, -.04), (.012, -.04), (.02, -.028), (.02, 0)], 'black', 12, 'y', (.44, -.12, z)))
    for s in (-1, 1): parts.append(plate(fillet([(-.42, s * .05), (-.42, s * .4), (-.385, s * .4), (-.12, s * .37), (-.2, s * .05)], .01, 1), -.2, .2, 'machine', bevel=.004))
    join('gearless', parts)
    # Cable tray, 200 long x 50 x 140, slotted, repeated along its run; and a flat steel bar of unit size for small plates.
    parts = [along_x('t', fillet([(-.07, .025), (-.07, -.025), (.07, -.025), (.07, .025), (.067, .025), (.067, -.022), (-.067, -.022), (-.067, .025)], .0015, 1), 'galvanised', -.1, .1)]
    for z in (-.04, 0, .04): parts.append(box('slot', -.04, .04, -.0216, -.0214, z - .005, z + .005, 'black', 0))
    for k, z in enumerate((-.045, -.026, -.006, .014, .036)): parts.append(sweep('cable', [(-.1, -.012 + (k % 2) * .001, z), (.1, -.012 + (k % 2) * .001, z)], circle((.0085, .0075, .009, .007, .0085)[k], 8), 'black', angle=60, caps=False))
    join('tray', parts); join('bar', [box('bar', -.5, .5, -.5, .5, -.5, .5, 'machinedark', 0)])

if __name__ == '__main__':
    reset()
    for build in (rails, car_frame, doors, operator, counterweight, pit, drive): build()
    export('lift', uv=False)  # the viewer's metal surfaces are placed by position, so no UVs are needed
    print(" ".join(f"{o.name}:{sum(len(p.vertices) - 2 for p in o.data.polygons)}" for o in sorted(bpy.data.objects, key=lambda o: o.name)))
    print('LIFT', len(bpy.data.objects), 'parts', sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons), 'triangles', (OUT / 'lift.glb').stat().st_size // 1024, 'KB')

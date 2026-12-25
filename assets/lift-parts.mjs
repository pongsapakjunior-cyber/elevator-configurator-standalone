// Puts the Blender-modelled lift parts (scripts/blender/build_lift.py) where the plain shapes of the Step 1 model stand.
// Sizes and positions are read from those shapes after the layout is settled, so every quoted size, roping, machine type
// and counterweight side is followed. Presentation only: nothing here writes a dimension, a setting or a URL.
const { PI } = Math, TALL = 12; // taller towers keep simple landings and rail brackets, which are a pixel wide there

export function createLiftParts(THREE, skins, hidden) {
  const decoded = new WeakMap(), v = new THREE.Vector3(), normal = new THREE.Matrix3();
  /** The part's surfaces as plain numbers, by material. */
  function pieces(file, name) {
    if (!decoded.has(file)) decoded.set(file, new Map()); const known = decoded.get(file); if (known.has(name)) return known.get(name);
    const node = file.getObjectByName(name), list = []; if (!node) throw Error(`no part called ${name}`);
    node.traverse(o => { if (!o.isMesh) return; const { position: p, normal: n } = o.geometry.attributes, at = new Float32Array(p.count * 3), out = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { at.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); out.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3); } list.push({ skin: o.material.name, at, out, index: o.geometry.index.array }); });
    known.set(name, list); return list;
  }
  /** Position, turn and stretch in one matrix. A negative stretch mirrors the part. */
  const place = (x = 0, y = 0, z = 0, { s = [1, 1, 1], r = [0, 0, 0] } = {}) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));

  /** Collects parts that move together and joins them into one mesh per material. */
  function collect(file) {
    const wanted = new Map();
    return {
      put(name, matrix, as) { for (const piece of pieces(file, name)) { const key = as || piece.skin; if (!wanted.has(key)) wanted.set(key, []); wanted.get(key).push([piece, matrix]); } return this; },
      join() {
        return [...wanted].map(([skin, list]) => {
          let points = 0, corners = 0; for (const [p] of list) { points += p.at.length / 3; corners += p.index.length; }
          const position = new Float32Array(points * 3), facing = new Float32Array(points * 3), index = new Uint32Array(corners); let a = 0, b = 0;
          for (const [p, m] of list) {
            const start = a, flip = m.determinant() < 0; normal.getNormalMatrix(m);
            for (let i = 0; i < p.at.length; i += 3, a++) { v.fromArray(p.at, i).applyMatrix4(m).toArray(position, a * 3); v.fromArray(p.out, i).applyMatrix3(normal).normalize().toArray(facing, a * 3); }
            for (let i = 0; i < p.index.length; i += 3) { index[b++] = start + p.index[i]; index[b++] = start + p.index[i + (flip ? 2 : 1)]; index[b++] = start + p.index[i + (flip ? 1 : 2)]; }
          }
          const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(facing, 3)); geometry.setIndex(new THREE.BufferAttribute(index, 1));
          return { skin, geometry };
        });
      },
    };
  }
  const mount = (parent, name, joined, turn = 0) => { for (const { skin, geometry } of joined) { const mesh = new THREE.Mesh(geometry, skins[skin] || skins.galvanised); mesh.name = `${name}_${skin}`; mesh.rotation.y = turn; parent.add(mesh); } };

  return function dress(file, model, params) {
    const rig = model.userData.rig, d = rig.dims, { yc, floors, car, cwt } = rig, { cw, cd, CH, dw, dh, zc, zF, zB, W, PIT } = d, twoOne = params.roping === 2, mrl = params.elevatorType === 'mrl', fine = floors.length <= TALL;
    const everything = new Map(); model.traverse(o => { if (!everything.has(o.name)) everything.set(o.name, o); o.updateMatrix(); });
    const get = name => everything.get(name), all = test => [...everything.values()].filter(o => test.test(o.name)), size = o => o.geometry.parameters;
    const inside = (host, x, y, z, more) => host.matrix.clone().multiply(place(x, y, z, more));
    const gone = test => all(test).forEach(o => { o.visible = o.userData.presentationOriginalVisible = false; });
    const drop = test => model.traverse(o => { if (!o.isInstancedMesh || !o.userData.partNames) return; const none = new THREE.Matrix4().makeScale(0, 0, 0); let changed = false; o.userData.partNames.forEach((name, i) => { if (test.test(name)) { o.setMatrixAt(i, none); changed = true; } }); if (changed) o.instanceMatrix.needsUpdate = true; });
    const shaft = collect(file), landing = collect(file), sling = collect(file), roof = collect(file), weight = collect(file);
    const tube = (bag, host) => bag.put('tube', inside(host, 0, 0, 0, { s: [size(host).radiusTop * 2, size(host).height, size(host).radiusTop * 2] }));

    // Guide rails, their joints and brackets. The part's wall side is +x.
    for (const kind of ['car', 'cwt']) for (const k of ['l', 'r']) {
      const foot = get(`${kind}_rail_foot_${k}`), turn = kind === 'car' ? (k === 'l' ? PI : 0) : PI / 2;
      shaft.put('rail', inside(foot, 0, 0, 0, { s: [1, size(foot).height, 1], r: [0, turn, 0] }));
      for (const joint of all(new RegExp(`^${kind}_rail_fishplate_${k}_`))) shaft.put('rail_joint', inside(foot, 0, joint.position.y - foot.position.y, 0, { r: [0, turn, 0] }));
      if (fine) for (const bracket of all(new RegExp(`^${kind}_rail_bracket_${k}_`))) {
        const at = inside(bracket, 0, 0, 0, { r: [0, turn, 0] }), gap = kind === 'car' ? W - Math.abs(bracket.position.x) - 0.03 : 0; shaft.put('rail_bracket', at);
        if (gap > 0.012) for (const z of [-0.115, 0.115]) shaft.put('bar', at.clone().multiply(place(0.03 + gap / 2, -0.062, z, { s: [gap, 0.008, 0.06] })), 'galvanised').put('bar', at.clone().multiply(place(0.026 + gap, 0, z, { s: [0.008, 0.14, 0.07] })), 'galvanised');
      }
    }
    gone(/^(car|cwt)_rail_(foot|blade|fishplate)_/); if (fine) gone(/^(car|cwt)_rail_(bracket|clip)_/);

    // Car frame, platform, guide shoes and safety gear.
    const platform = get('car_platform'), { width: pw, depth: pd } = size(platform), py = platform.position.y, frameW = size(get('car_safety_plank')).width, stile = cw / 2 + 0.045, top = yc + CH;
    sling.put('sheet', place(0, py + 0.056, zc, { s: [pw, 0.008, pd] }));
    for (const s of [-1, 1]) sling.put('platform_edge', place(0, py - 0.004, zc + s * (pd / 2 - 0.025), { s: [pw, 1, 1], r: [0, s > 0 ? PI : 0, 0] })).put('platform_edge', place(s * (pw / 2 - 0.025), py - 0.004, zc, { s: [pd, 1, 1], r: [0, -s * PI / 2, 0] }));
    for (let i = 1, n = Math.max(2, Math.round(pd / 0.4)); i < n; i++) sling.put('joist', place(0, py + 0.012, zc - pd / 2 + pd * i / n, { s: [pw - 0.06, 1, 1] }));
    for (const x of [-1, 1]) for (const z of [-0.045, 0.045]) sling.put('pad', place(x * pw * 0.32, py - 0.0875, zc + z, { s: [0.8, 1.53, 0.8] }));
    sling.put('plank', place(0, yc - 0.25, zc, { s: [frameW, 1, 1] }));
    for (const s of [-1, 1]) {
      sling.put('crosshead', place(0, top + 0.45, zc + s * 0.1, { s: [frameW, 1, 1], r: [0, s > 0 ? 0 : PI, 0] })).put('stile', place(s * stile, yc + CH / 2 + 0.1, zc, { s: [1, CH + 0.8, 1], r: [0, s > 0 ? 0 : PI, 0] }));
      for (const y of [yc - 0.2, top + 0.43]) for (const f of [-1, 1]) sling.put('gusset', place(s * stile, y, zc + f * 0.08, { r: [0, f > 0 ? 0 : PI, 0] }));
      const rail = get(`car_rail_foot_${s < 0 ? 'l' : 'r'}`), tip = Math.abs(rail.position.x) - 0.08, edge = cw / 2 + 0.07, r = [0, s > 0 ? 0 : PI, 0];
      const arm = (y, to) => { if (to - edge > 0.005) sling.put('shoe_arm', place(s * (edge + to) / 2, y, zc, { s: [to - edge, 1, 1] })); };
      for (const y of [yc - 0.25, top + 0.4]) { sling.put('shoe_head', place(s * tip, y, zc, { r })); arm(y, tip - 0.04); }
      if (PIT > 0.56) { const y = yc - 0.435; sling.put('safety_gear', place(s * tip, y, zc, { r })).put('bar', place(s * stile, yc - 0.39, zc, { s: [0.05, 0.19, 0.12] })); arm(y, tip - 0.055); }
    }
    const apron = get('car_apron'); sling.put('apron', place(0, apron.position.y, apron.position.z, { s: [size(apron).width / 1.2, 1, 1] }));
    const sill = (bag, host, floor, rear) => bag.put('sill', place(host.position.x, floor - 0.025, host.position.z, { s: [size(host).width, 1, 1], r: [0, rear ? PI : 0, 0] }));
    sill(sling, get('car_sill'), yc + 0.022); if (get('cab_rear_sill')) sill(sling, get('cab_rear_sill'), yc + 0.022, true);
    gone(/^car_(platform|safety_plank|crosshead_|stile_|guide_shoe_|apron|sill$)|^cab_rear_sill$/); drop(/^(sling_|(front|rear)_car_sill_|roof_)/);

    // Cabin roof; the Cabin view takes it away together with the ceiling.
    const deck = top + 0.06, hatch = get('car_exit_hatch'), station = get('car_top_station'), lamp = get('car_top_light');
    for (const post of all(/^car_top_stanchion_/)) { const { x, z } = post.position; tube(roof, post); roof.put('post_foot', place(x, deck, z)).put('tee', place(x, top + 0.8, z)); }
    all(/^car_top_(rail|midrail)_/).forEach(host => tube(roof, host)); roof.put('tube', place(0, top + 0.8, zc - cd / 2 + 0.05, { s: [0.024, cw - 0.1, 0.024], r: [0, 0, PI / 2] })).put('sheet', place(0, top + 0.11, zc - cd / 2 + 0.05, { s: [cw - 0.1, 0.1, 0.003] }));
    roof.put('hatch', place(hatch.position.x, deck + 0.01, hatch.position.z, { s: [1, 1, size(hatch).depth / 0.6] })).put('roof_station', place(station.position.x, station.position.y, station.position.z)).put('bulkhead', place(lamp.position.x, deck + 0.033, lamp.position.z, { s: [0.83, 0.83, 0.83], r: [-PI / 2, 0, 0] }));
    for (const z of [-cd / 2 + 0.14, cd / 2 - 0.1]) roof.put('rib', place(0, deck, zc + z, { s: [1, cw - 0.02, 1], r: [0, 0, PI / 2] }));
    gone(/^car_(top_|exit_hatch)/);
    for (const [name, length, out] of [['cab_wall_left', cd, PI], ['cab_wall_right', cd, 0], ['cab_wall_back', cw, PI / 2]]) {
      const wall = get(name), ribs = collect(file), n = Math.max(2, Math.round(length / 0.36)); if (!wall) continue; const o = 0.0075, back = name === 'cab_wall_back';
      for (let i = 0; i < n; i++) { const along = -length / 2 + length * (i + 0.5) / n; ribs.put('rib', place(back ? along : out ? -o : o, 0, back ? -o : along, { s: [1, CH - 0.08, 1], r: [0, out, 0] })); } mount(wall, `real_${name}_ribs`, ribs.join());
    }

    // Rope ends under their hitch plates, or pulleys when the ropes turn round on the car (2:1).
    const endRopes = (bag, hosts, base, ropeAt) => {
      const [a, b] = [hosts[0].position, hosts.at(-1).position], along = Math.abs(a.x - b.x) > 0.01; bag.put('hitch_plate', place((a.x + b.x) / 2, base + 0.01, (a.z + b.z) / 2, { s: [1, 0.5, 1], r: [0, along ? 0 : PI / 2, 0] }));
      for (const { position: p } of hosts) bag.put('rope_end', place(p.x, base + 0.006, p.z)).put('tube', place(p.x, (base + 0.11 + ropeAt) / 2, p.z, { s: [0.016, ropeAt - base - 0.11, 0.016] }), 'rope');
    };
    /** Pulleys between cheeks standing on `base`. The cylinder's own axis gives the direction of the shaft. */
    const pulleys = (bag, hosts, offsets, cheeks, base, deep = 1) => { for (const host of hosts) {
      const R = size(host).radiusTop, y = host.position.y, along = Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(host.quaternion).x) > 0.5, foot = Math.min(base, y - 0.1), h = y + 0.07 - foot;
      const at = (k, height, more = {}) => place(host.position.x + (along ? k : 0), height, host.position.z + (along ? 0 : k), { s: more.s, r: [0, (along ? 0 : -PI / 2) + (more.flip ? PI : 0), 0] });
      for (const k of offsets) bag.put('pulley', inside(host, 0, k, 0, { s: [R / 0.9, 1, R / 0.9] })); for (const k of cheeks) bag.put('cheek', at(k, foot + h / 2, { s: [1, h, deep] })).put('flange', at(k, y, { s: [1, Math.min(1, deep), Math.min(1, deep)], flip: k < 0 }));
      const span = Math.max(...cheeks) - Math.min(...cheeks) + 0.06; bag.put('bar', at((Math.max(...cheeks) + Math.min(...cheeks)) / 2, foot + 0.006, { s: [span, 0.012, 0.16 * deep] }));
    } };
    const crown = top + 0.54, wheels = all(/^car_diverter_sheave_/);
    if (wheels.length) { const side = Math.abs(wheels[0].position.x - wheels[1].position.x) < 0.01; if (side) wheels.forEach(w => pulleys(sling, [w], [0], [w.position.z > zc ? 0.115 : -0.115], crown)); else pulleys(sling, wheels, [0], [-0.115, 0.115], crown); } else endRopes(sling, all(/^rope_shackle_\d/), crown, top + 0.85);
    gone(/^(car_diverter_|rope_shackle)/);

    // Counterweight. Its frame may be turned and slimmed for a side position, so everything follows the shapes' own axes.
    for (const [name, turn] of [['left', 0], ['right', PI]]) { const h = get(`cwt_stile_${name}`), rod = get(`cwt_tie_rod_${name}`), H = size(rod).height; weight.put('cwt_stile', inside(h, 0, 0, 0, { s: [1, size(h).height, 1], r: [0, turn, 0] })).put('rod', inside(rod, 0, 0, 0, { s: [0.02, H, 0.02] })).put('rod_nut', inside(rod, 0, H / 2 - 0.05, 0)).put('rod_nut', inside(rod, 0, 0.05 - H / 2, 0, { r: [PI, 0, 0] })); }
    for (const name of ['top', 'bottom']) { const h = get(`cwt_${name}_channel`); weight.put('cwt_beam', inside(h, 0, 0, 0, { s: [size(h).width, 1, 1] })); }
    for (const h of all(/^cwt_filler_/)) weight.put('filler', inside(h, 0, 0, 0, { s: [(size(h).width + 0.06) / 0.72, 1.02, 1] }));
    for (const h of all(/^cwt_guide_shoe_/)) weight.put('cwt_shoe', inside(h)).put('bar', inside(h, h.name.includes('_l_') ? 0.11 : -0.11, 0, 0.03, { s: [0.07, 0.12, 0.012] }));
    const hitch = get('cwt_hitch_plate'), head = hitch.position.y - 0.02, turning = get('cwt_diverter_sheave');
    if (turning) pulleys(weight, [turning], [-0.1, 0.1], [-0.215, 0.215], head, Math.min(1, size(turning).radiusTop * 1.5 / 0.16)); else { const ends = all(/^cwt_shackle_/); endRopes(weight, ends, head, ends[0].position.y + 0.12); }
    gone(/^cwt_(stile|top_channel|bottom_channel|filler|tie_rod|guide_shoe|hitch|shackle|diverter)/);

    // Pit: oil buffers, ladder, stop station, lights and the governor's tension weight.
    const buffer = (body, plunger, base, y0) => {
      const k = Math.min(1, body.scale.x, body.scale.z), h = size(body).height * body.scale.y, H = size(plunger).height * plunger.scale.y, { x, z } = body.position, neck = body.position.y + h / 2, end = plunger.position.y + H / 2, free = end - neck - 0.034;
      shaft.put('buffer_base', place(x, y0 + 0.03, z, { s: [base, 1, base] })).put('buffer_tube', place(x, body.position.y, z, { s: [k, h, k] })).put('buffer_collar', place(x, neck, z, { s: [k, 1, k] })).put('buffer_rod', place(x, plunger.position.y, z, { s: [k, H, k] })).put('striker', place(x, end + 0.015, z, { s: [k, 1, k] }));
      if (free > 0.05) shaft.put('buffer_spring', place(x, neck + 0.034 + free / 2, z, { s: [k, free, k] })); if (h > 0.34) shaft.put('oil_gauge', place(x, body.position.y, z, { s: [k, 1, k] }));
    };
    for (const i of [0, 1]) { buffer(get(`car_buffer_${i}`), get(`car_buffer_plunger_${i}`), 1, 0); const h = get(`car_buffer_channel_${i}`); shaft.put('crosshead', place(h.position.x, h.position.y, h.position.z, { s: [0.36, 0.78, 1] })); }
    const stand = get('cwt_buffer_pedestal'), { width: sw, height: sh, depth: sd } = size(stand), slim = stand.scale.z, wide = Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(stand.quaternion).x) > 0.5;
    buffer(get('cwt_buffer'), get('cwt_buffer_plunger'), Math.min(1, (sw < sd ? sw : sd * slim) / 0.3), sh);
    for (const y of [0.006, sh - 0.006]) shaft.put('stand_plate', inside(stand, 0, y - sh / 2, 0, { s: [sw, 1, sd] }));
    for (const x of [-1, 1]) for (const z of [-1, 1]) shaft.put('angle', inside(stand, x * (sw / 2 - 0.025), 0, z * (sd / 2 - 0.025), { s: [-x, sh, -z] }));
    for (let y = 0.7; y < sh - 0.3; y += 0.7) for (const s of [-1, 1]) shaft.put('bar', inside(stand, 0, y - sh / 2, s * (sd / 2 - 0.004), { s: [sw, 0.05, 0.006] })).put('bar', inside(stand, s * (sw / 2 - 0.004), y - sh / 2, 0, { s: [0.006, 0.05, sd] }));
    gone(/^(car|cwt)_buffer/);
    for (const h of all(/^pit_ladder_rail_/)) { shaft.put('ladder_rail', inside(h, 0, 0, 0, { s: [1, size(h).height, 1] })); for (const y of [0.4, PIT - 0.35]) if (PIT > 0.9) shaft.put('ladder_bracket', place(h.position.x, y, h.position.z)); }
    all(/^pit_ladder_rung_/).forEach(h => shaft.put('rung', inside(h))); const stop = get('pit_stop_switch_plate').position, low = get('pit_light').position, box = get('junction_box').position, tail = get('governor_tension_sheave').position, beam = get('separator_beam');
    shaft.put('stop_station', place(stop.x, stop.y, stop.z)).put('bulkhead', place(0.04 - W, low.y, low.z, { r: [0, PI / 2, 0] })).put('junction', place(box.x, box.y, box.z)).put('ibeam', inside(beam, 0, 0, 0, { s: [size(beam).width, size(beam).height, size(beam).depth] }));
    all(/^hoistway_light_/).forEach(h => shaft.put('bulkhead', place(h.position.x, h.position.y, zB + 0.04)));
    const line = get('governor_rope'), railX = Math.abs(get('car_rail_foot_r').position.x); shaft.put('groove_wheel', place(tail.x, tail.y, tail.z)).put('tension', place(tail.x, tail.y, tail.z)).put('bar', place(tail.x + 0.055, tail.y, (tail.z + zc + 0.06) / 2, { s: [0.01, 0.04, tail.z - zc - 0.02] })).put('bar', place((tail.x + 0.055 + railX) / 2, tail.y, zc + 0.075, { s: [Math.max(0.02, railX - tail.x - 0.03), 0.04, 0.012] })).put('tube', place(line.position.x, line.position.y, 2 * tail.z - line.position.z, { s: [0.01, size(line).height, 0.01] }), 'rope');
    gone(/^(pit_(ladder|stop|light)|hoistway_light_|governor_tension_|junction_box|separator_beam)/);

    // Drive: bearing block, brake, supports and cable trays; a gearless machine when there is no machine room.
    const onto = (host, name, fill) => { const bag = collect(file); fill(bag); mount(host, `real_${name}`, bag.join()); host.material = hidden; };
    const bearing = get('bearing_housing_left'), pedestal = get('bearing_pedestal_left'), foot = get('motor_foot'), frame = get('brake_frame'), disc = get('brake_disc'), R = size(disc).radiusTop, under = size(pedestal).height - 0.14;
    shaft.put('plummer', inside(bearing)).put('support', inside(foot, 0, 0, 0, { s: [size(foot).width, size(foot).height, size(foot).depth] })).put('ibeam', inside(frame, 0, 0, 0, { s: [size(frame).height, size(frame).width, size(frame).depth], r: [0, 0, PI / 2] })); if (under > 0.03) shaft.put('support', inside(pedestal, 0, -0.07, 0, { s: [size(pedestal).width, under, size(pedestal).depth] }));
    onto(disc, 'brake_disc', bag => bag.put('disc', place(0, 0, 0, { s: [R, 1, R] }))); onto(get('brake_caliper_top'), 'brake_caliper', bag => bag.put('caliper', place())); onto(get('brake_caliper_bottom'), 'brake_caliper', bag => bag.put('caliper', place(0, 0, 0, { r: [0, 0, PI] })));
    if (mrl) onto(get('motor_housing'), 'gearless', bag => bag.put('gearless', place()));
    const girder = (host, count) => { const { width: w, height: h, depth: k } = size(host), long = w > k, thick = Math.min(0.12, (long ? k : w) / count); for (let i = 0; i < count; i++) { const o = count === 1 ? 0 : (i ? 1 : -1) * ((long ? k : w) - thick) / 2; shaft.put('ibeam', inside(host, long ? 0 : o, 0, long ? o : 0, { s: [long ? w : k, h, thick], r: [0, long ? 0 : PI / 2, 0] })); } };
    if (mrl) {
      girder(get('mrl_machine_beam'), 2); const floor = get('mrl_service_platform'), { width: w, depth: k } = size(floor), nx = Math.max(1, Math.round(w / 0.2)), nz = Math.max(1, Math.round(k / 0.2));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) shaft.put('grating', inside(floor, -w / 2 + w * (i + 0.5) / nx, 0.012, -k / 2 + k * (j + 0.5) / nz, { s: [w / nx / 0.2, 1, k / nz / 0.2] }));
      for (const s of [-1, 1]) shaft.put('bar', inside(floor, 0, 0, s * k / 2, { s: [w, 0.06, 0.006] }), 'galvanised').put('bar', inside(floor, s * w / 2, 0, 0, { s: [0.006, 0.06, k] }), 'galvanised');
    }
    if (twoOne) {
      girder(get('deadend_beam'), 1); for (const name of ['car', 'cwt']) { const h = get(`deadend_hitch_${name}`); shaft.put('bar', inside(h, 0, 0, 0, { s: [size(h).width, 0.03, size(h).depth] }), 'galvanised'); }
      for (const fall of [...rig.ropesCar, ...rig.ropesCwt]) if (/deadend/.test(fall.mesh.name)) shaft.put('rope_end', place(fall.mesh.position.x, fall.topY + 0.012, fall.mesh.position.z, { r: [PI, 0, 0] }));
    }
    for (const h of all(/^cable_tray_/)) { const { width: w, depth: k } = size(h), long = Math.max(w, k), n = Math.max(1, Math.round(long / 0.2)), turn = w > k ? 0 : PI / 2; for (let i = 0; i < n; i++) { const o = -long / 2 + long * (i + 0.5) / n; shaft.put('tray', inside(h, turn ? 0 : o, 0, turn ? o : 0, { s: [long / n / 0.2, 1, 1], r: [0, turn, 0] })); } }
    gone(/^(bearing_|motor_foot|brake_(frame|disc_vent)|mrl_|deadend_|cable_tray_)/);

    // Doors. A leaf carries its folds, ribs, hanger, rollers and sill shoes, so all of them slide with it.
    const leaves = [...rig.hoistDoors, ...rig.carDoors].filter(o => /^(rear_)?(hoistway|car)_door_[\d_]+$/.test(o.mesh.name)), made = new Map(), tiers = [...new Set(rig.carDoors.filter(o => /^car_door_\d+$/.test(o.mesh.name)).map(o => +(o.mesh.position.z).toFixed(4)))].sort((a, b) => a - b);
    const lift = 0.014; // clear gap above the sill
    for (const { mesh: leaf, x0 } of leaves) {
      const carDoor = /car_door/.test(leaf.name), rear = leaf.name.startsWith('rear_'), number = +leaf.name.split('_').at(-1); if (!carDoor && !fine) continue;
      const { width: w, height: h, depth: t } = size(leaf), tier = carDoor ? Math.max(0, tiers.indexOf(+(rear ? 2 * zc - leaf.position.z : leaf.position.z).toFixed(4))) : 0, center = d.doorType === 'center', edge = carDoor && tier === 0 ? (center ? -Math.sign(x0) : 1) : 0, coupled = carDoor && !rear && number === 0;
      const gap = carDoor ? lift + 0.02 : lift, key = [carDoor, w, h, t, tier, edge, coupled].join();
      if (!made.has(key)) {
        // Drawn as a landing leaf: finished face +z, gear behind it. A car leaf is the same thing turned round, so its x is mirrored.
        const bag = collect(file), H = h - gap, up = gap / 2, reach = carDoor ? 0.054 + tier * 0.03 : 0.02, y = h / 2 + (carDoor ? 0.241 : 0.16), front = reach + 0.017, wide = Math.max(0.12, w - 0.06);
        bag.put('leaf', place(0, up, 0, { s: [w / 0.5, H / 2, t / 0.024] })); for (const x of [-0.24, 0.24]) bag.put('leaf_rib', place(x * w, up, -t / 2, { s: [1, H - 0.16, 1] }));
        bag.put('hanger', place(0, (h / 2 + y + 0.03) / 2, -front, { s: [wide, y + 0.03 - h / 2, 0.005] })).put('hanger', place(0, h / 2 + 0.0025, -front / 2, { s: [wide, 0.005, front] }));
        for (const x of [-0.3, 0.3]) { bag.put('roller', place(x * w, y, -reach, { r: [-PI / 2, 0, 0] })).put('hanger_bolts', place(x * w, y - 0.09, -front - 0.0025, { r: [0, PI, 0] })); if (w > 0.2) bag.put('leaf_shoe', place(x * w, gap - h / 2, 0, { s: [1, 1, Math.min(1, t / 0.024)] })); }
        if (edge) bag.put('curtain', place(-edge * (w / 2 - 0.012), up, 0, { s: [1, H - 0.08, 1], r: [0, edge > 0 ? 0 : PI, 0] })); if (coupled) bag.put('coupler', place(0, h / 2 - 0.4, -t / 2 - 0.019, { r: [0, PI, 0], s: [Math.min(1, w / 0.2), 1, 1] }));
        made.set(key, bag.join());
      }
      mount(leaf, `real_${leaf.name}`, made.get(key), carDoor !== rear ? PI : 0); leaf.material = hidden;
      const face = leaf.children.find(o => o.name === `${leaf.name}_finish`); if (face) { face.scale.y = (h - lift) / h; face.position.y = lift / 2; }
    }
    gone(/^car_door_(hanger|roller|gib|safety_edge|clutch|track)|^detail_(rear_)?car_door_/);

    // Car door operator, in the same place and length as the coded one it replaces.
    for (const [label, sign, z] of [['front', 1, zc + cd / 2], ['rear', -1, zc - cd / 2]]) {
      const op = get(`detail_${label}_door_operator`); if (!op) continue; op.children.forEach(o => { o.visible = o.userData.presentationOriginalVisible = false; }); op.position.z = z + sign * 0.045;
      const bag = collect(file), length = op.userData.operatorLengthMM / 1000, half = length / 2, wheelX = half - 0.145, returnX = 0.065 - half, out = (tiers.length - 1) * 0.03, belt = 0.06 + out, motorX = wheelX - Math.min(0.29, length * 0.2), boxX = -Math.min(0.16, half * 0.3), high = Math.max(0.281, CH - dh - 0.04), raised = high - 0.281;
      bag.put('op_beam', place(0, 0, 0, { s: [length, 1, 1] })); tiers.slice(1).forEach((_, i) => bag.put('track', place(0, 0.051, 0.029 + (i + 1) * 0.03, { s: [length, 1, -1] })));
      const run = (ax, ay, bx, by, k = 1, at = belt) => bag.put('belt', place((ax + bx) / 2, (ay + by) / 2, at, { s: [Math.hypot(bx - ax, by - ay), 1, k], r: [0, 0, Math.atan2(by - ay, bx - ax)] })), tangent = Math.acos((0.032 - 0.114) / Math.max(0.25, wheelX - returnX));
      bag.put('op_wheel', place(wheelX, 0.054, belt + 0.004)).put('op_return', place(returnX, 0.054, belt)); for (const s of [-1, 1]) { const nx = Math.cos(tangent), ny = s * Math.sin(tangent); run(returnX + 0.032 * nx, 0.054 + 0.032 * ny, wheelX + 0.111 * nx, 0.054 + 0.111 * ny); run(motorX + s * 0.022, high, wheelX + s * 0.036, 0.06, 0.8, belt + 0.02); }
      bag.put('op_motor', place(motorX, high, belt - 0.077)).put('op_control', place(boxX, high + 0.012, -0.03)).put('op_duct', place(0, 0.176, 0.008, { s: [Math.max(0.15, length * 0.35), 1, 1] }));
      if (raised > 0.01) for (const x of [motorX, boxX]) bag.put('bar', place(x, 0.2 + raised / 2, -0.02, { s: [0.12, raised + 0.02, 0.006] }), 'galvanised');
      for (const x of [0.09 - half, half - 0.09]) bag.put('op_mount', place(x, -0.05, -0.028, { s: [1, 0.6, 0.28] })); mount(op, `real_${label}_operator`, bag.join());
    }

    // Landings: folded frames, sills on their brackets, door headers with tracks and lock, displays.
    if (fine) floors.forEach((y, i) => { for (const rear of params.entrances === 2 ? [false, true] : [false]) {
      const at = name => get(`${rear ? 'rear_' : ''}${name}_${i}`), m = rear ? -1 : 1, wall = rear ? zB : zF, step = at('landing_sill'), width = size(step).width;
      for (const [name, s] of [['door_jamb_left', 1], ['door_jamb_right', -1]]) landing.put('jamb', place(at(name).position.x, y + dh / 2, at(name).position.z, { s: [s, dh, m] })); const over = at('door_header'); landing.put('lintel', place(0, over.position.y, over.position.z, { s: [size(over).width, 1, m] }));
      sill(landing, step, y + 0.008, rear); landing.put('sill_angle', place(0, y - 0.092, wall - m * 0.03, { s: [width, 1, 1], r: [0, rear ? 0 : PI, 0] })); for (let k = 0, n = Math.max(2, Math.round(width / 0.5)); k < n; k++) landing.put('sill_support', place(-width / 2 + width * (k + 0.5) / n, y - 0.092, wall - m * 0.03, { s: [1, 1, m] }));
      const host = get(`door_hanger_track_${i}`), long = size(host).width * host.scale.x, x0 = Math.max(host.position.x - long / 2, 0.01 - W), x1 = Math.min(host.position.x + long / 2, W - 0.01), L = x1 - x0, x = (x0 + x1) / 2, line = y + dh + 0.16, near = [...new Set(leaves.filter(o => o.floor === i && o.mesh.name.startsWith('rear_') === rear && /hoistway/.test(o.mesh.name)).map(o => +Math.abs(wall - o.mesh.position.z).toFixed(4)))], depth = Math.max(1, (Math.max(...near) + 0.045) / 0.072);
      landing.put('header', place(x, line, wall, { s: [L, 1, m * depth] })); for (const z of near) landing.put('track', place(x, line, wall - m * (z + 0.02), { s: [L - 0.02, 1, m] })); for (const s of [-1, 1]) landing.put('header_end', place(s > 0 ? x1 : x0, line, wall, { s: [s, 1, m * depth] }));
      landing.put('lock', place(Math.max(x0 + 0.12, -(dw / 2 + 0.3)), line + 0.135, wall - m * 0.05, { s: [1, 1, m] })).put('closer', place(Math.min(x1 - 0.3, dw / 2), line + 0.1, wall - m * 0.045));
      if (!rear) for (const [name, part] of [['position_indicator', 'display'], ['hall_lantern', 'lantern']]) { const { x, y, z } = at(name).position; landing.put(part, place(x, y, z)); }
    } });
    if (fine) { gone(/^(rear_)?(door_(jamb|header|hanger|roller|track|interlock|closer)|landing_sill|sill_support)|^(position_indicator|hall_lantern)_\d/); drop(/^(rear_)?landing_sill_/); }
    const inCar = get('cab_transom_indicator'); if (inCar) onto(inCar, 'car_indicator', bag => bag.put('display', place(0, 0, 0, { s: [0.7, 0.71, 0.7], r: [0, PI, 0] })));

    mount(model, 'real_shaft', shaft.join()); mount(model, 'real_landings', landing.join()); mount(car, 'real_sling', sling.join()); mount(car, 'cab_ceiling_frame_roof', roof.join()); mount(cwt, 'real_weight', weight.join());
  };
}

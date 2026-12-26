// Blender-modelled parts for the 3D cabin: loading, stretching to the quoted size, and surfaces.
// The shapes come from scripts/blender/build_parts.py, which also documents the units and axes.
const REF = { w: 1.6, d: 1.5 }; // cabin size the ceilings are drawn at

export function createParts(THREE, GLTFLoader, base) {
  const loader = new GLTFLoader(), files = new Map();
  const load = name => {
    if (!files.has(name)) files.set(name, loader.loadAsync(`${base}parts/${name}.glb`).then(gltf => gltf.scene).catch(error => { files.delete(name); throw error; }));
    return files.get(name);
  };
  /** A fresh copy of one node. Geometry is shared between copies, so it is never disposed with a cabin. */
  const copy = (file, name, skin) => {
    const source = file.getObjectByName(name); if (!source) return null;
    const node = source.clone(); node.traverse(o => { if (o.isMesh) o.material = skin(o.material.name); }); return node;
  };

  function ceiling(file, { w, d }, skin, keep = () => true) {
    const group = new THREE.Group(), sx = w / REF.w, sz = d / REF.d; group.scale.set(sx, 1, sz);
    for (const source of file.children) {
      if (source.name.startsWith('spot_') && !keep(source.position.x * sx, source.position.z * sz)) continue; // outside a curved cabin
      const node = copy(file, source.name, skin);
      if (source.name.startsWith('spot_')) node.scale.set(1 / sx, 1, 1 / sz); // downlights stay round
      group.add(node);
    }
    return group;
  }

  /** Handrail of any length: two end pieces, a stretched middle and evenly spaced brackets. */
  function rail(file, length, end, skin) {
    const group = new THREE.Group(), left = copy(file, 'end', skin), right = copy(file, 'end', skin), middle = copy(file, 'mid', skin);
    left.position.x = -length / 2; right.position.x = length / 2; right.scale.x = -1;
    middle.position.x = -length / 2 + end; middle.scale.x = Math.max(0.01, length - 2 * end); group.add(left, right, middle);
    const inset = Math.min(end * 0.5 + 0.06, length / 4), count = Math.max(2, Math.round((length - 2 * inset) / 0.7) + 1);
    for (let i = 0; i < count; i++) { const b = copy(file, 'bracket', skin); if (!b) break; b.position.x = -length / 2 + inset + (i / (count - 1)) * (length - 2 * inset); group.add(b); }
    return group;
  }

  /** The same rail bent along a line [[x, z]] that runs with the cabin on its left, following curved or angled glass. */
  function bentRail(file, line, end, skin) {
    const group = new THREE.Group(), reach = 0.066, n = line.length; // the bar's distance from the wall in every rail model
    const along = line.slice(1).map(([x, z], i) => { const dx = x - line[i][0], dz = z - line[i][1], l = Math.hypot(dx, dz); return { dx: dx / l, dz: dz / l }; });
    const inward = i => { const a = along[Math.max(0, i - 1)], b = along[Math.min(n - 2, i)], k = 1 + a.dx * b.dx + a.dz * b.dz; return [-(a.dz + b.dz) / k, (a.dx + b.dx) / k]; };
    const axis = line.map(([x, z], i) => { const [ix, iz] = inward(i); return [x + ix * reach, z + iz * reach]; });
    const put = (name, at, i, shift, stretch) => { const node = copy(file, name, skin); if (!node) return; const { dx, dz } = along[i]; node.position.set(at[0] + dz * reach + dx * shift, 0, at[1] - dx * reach + dz * shift); node.rotation.y = Math.atan2(-dz, dx); if (stretch) node.scale.x = stretch; group.add(node); return node; };
    for (let i = 0; i < n - 1; i++) {
      const length = Math.hypot(axis[i + 1][0] - axis[i][0], axis[i + 1][1] - axis[i][1]), first = i === 0, last = i === n - 2, from = first ? end : -0.002, to = last ? length - end : length + 0.002;
      put('mid', axis[i], i, from, Math.max(0.004, to - from));
      if (first) { put('end', axis[i], i, 0); put('bracket', axis[i], i, end * 0.5 + 0.06); }
      if (last) { put('end', axis[i + 1], i, 0).scale.x = -1; put('bracket', axis[i + 1], i, -end * 0.5 - 0.06); }
    }
    return group;
  }

  /** The outside of a glass cabin, stretched to the car: `top` parts ride on the ceiling, `tall` and `post` parts reach from floor to ceiling. */
  function shell(file, { w, d, h }, ref, skin) {
    const group = new THREE.Group(), front = [], rear = [], sx = w / ref.w, sz = d / ref.d; group.scale.set(sx, 1, sz);
    for (const source of file.children) {
      const node = copy(file, source.name, skin), kind = source.name.match(/^[a-z]+/)[0];
      if (kind === 'top') node.position.y += h; else if (kind === 'tall') node.scale.y = h; else if (kind === 'post') node.scale.set(1 / sx, h, 1 / sz);
      if (source.name.includes('front')) front.push(node); if (source.name.endsWith('wall')) rear.push(node); group.add(node);
    }
    return { group, front, rear };
  }

  /** One-metre trim profile, stretched along its own axis. */
  const trim = (file, name, axis, length, skin) => { const node = copy(file, name, skin); node.scale[axis] = length; return node; };
  return { load, copy, ceiling, rail, bentRail, shell, trim };
}

/** Straight-grained veneer, one metre square; tiles in both directions. */
export function woodCanvas(tones) {
  const size = 512, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), c = canvas.getContext('2d');
  let seed = 71; const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  c.fillStyle = tones[0]; c.fillRect(0, 0, size, size);
  for (let i = 0; i < 520; i++) {
    const x = random() * size, bend = (random() - 0.5) * 10; c.strokeStyle = random() > 0.5 ? tones[1] : tones[2]; c.globalAlpha = 0.06 + random() * 0.16; c.lineWidth = 0.6 + random() * 2.2;
    for (const shift of [-size, 0, size]) { c.beginPath(); c.moveTo(x + shift, 0); c.bezierCurveTo(x + shift + bend, size * 0.33, x + shift - bend, size * 0.66, x + shift, size); c.stroke(); }
  }
  return canvas;
}

/** Materials for the modelled parts, by the names Blender gave them. `wrap` finishes each one for its room. */
export function surfaces(THREE, { wrap, keep, tiled, art, stone }) {
  const made = {}, M = (color, metalness, roughness, extra = {}) => wrap(new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...extra }));
  const lit = (color, k) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.set(color).multiplyScalar(k); return keep(m); };
  const wood = tones => tiled(woodCanvas(tones));
  const halo = () => { // light fading over a plate from a hidden lamp
    const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 4 }), c = canvas.getContext('2d'), g = c.createLinearGradient(0, 0, 64, 0); for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(255,244,226,${0.95 * (1 - i / 8) ** 2.2})`);
    c.fillStyle = g; c.fillRect(0, 0, 64, 4); return keep(new THREE.MeshBasicMaterial({ map: tiled(canvas), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  };
  const recipes = {
    halo, putty: () => M('#cdc4b8', 0, 0.5), ebony: () => M('#ffffff', 0, 0.4, { map: wood(['#3b2a21', '#241812', '#54402f']) }), azurite: () => M('#ffffff', 0, 0.12, stone ? { map: stone('azurite') } : { color: '#2a2c30' }),
    satin: () => M('#cfcfce', 1, 0.38), steel: () => M('#d9dad9', 1, 0.2), satinbar: () => M('#ecebe8', 1, 0.36, { envMapIntensity: 1.5 }), chrome: () => M('#ececec', 1, 0.07), alu: () => M('#b4b6b8', 1, 0.4),
    white: () => M('#e9e7e2', 0, 0.5), reflector: () => M('#ffffff', 1, 0.16, { side: THREE.DoubleSide }), black: () => M('#0b0b0d', 0, 0.55, { side: THREE.DoubleSide }), graphite: () => M('#55565b', 1, 0.36), mirrordark: () => M('#8b8b92', 1, 0.1),
    gold: () => M('#e2c27e', 1, 0.26), golddark: () => M('#a07c42', 1, 0.3), navy: () => M('#26395e', 0.7, 0.32), bronze: () => M('#7d5a25', 1, 0.36), marble: () => M('#2b2826', 0.3, 0.12), brass: () => M('#e4ba68', 1, 0.18), rubber: () => M('#131415', 0, 0.62),
    wood: () => M('#ffffff', 0, 0.36, { map: wood(['#c2946a', '#8a5a36', '#dcb087']) }), timber: () => M('#ffffff', 0, 0.26, { map: wood(['#5f2513', '#371208', '#8a4526']) }),
    crystal: () => M('#f6fbff', 0, 0.04, { transparent: true, opacity: 0.34, envMapIntensity: 1.7 }), crystalcore: () => M('#ffffff', 0.4, 0.05, { transparent: true, opacity: 0.55 }),
    copper: () => M('#bd9069', 1, 0.24), ink: () => M('#232325', 0.55, 0.34), taupe: () => M('#66625c', 0.7, 0.36), silver: () => M('#d3d1cc', 0.6, 0.38), umber: () => M('#3a3029', 0.7, 0.32),
    artglow: () => M('#050507', 0, 0.07, { emissive: '#ffffff', emissiveMap: art, emissiveIntensity: 1.5, side: THREE.DoubleSide }), // a printed, back-lit ceiling
    charcoal: () => M('#2c2d30', 0.6, 0.42), champagne: () => M('#cdb894', 0.75, 0.4), warm: () => M('#b59a6c', 0.8, 0.38), dark: () => M('#454547', 0.6, 0.36), goldmirror: () => M('#e3b45c', 1, 0.12),
    glass: () => M('#0b1211', 0, 0.02, { opacity: 0.07, envMapIntensity: 0.6 }), smoke: () => M('#0a0908', 0, 0.03, { opacity: 0.8, envMapIntensity: 0.4 }), line: () => lit('#fffaf0', 2.4),
    glow: () => lit('#fffdf8', 1.9), goldglow: () => lit('#eccb8c', 0.7), spot: () => lit('#fff3e0', 5), lens: () => lit('#fff8ec', 3.2), cut: () => M('#777777', 1, 0.4),
  };
  return name => (made[name] ||= (recipes[name] || recipes.satin)());
}

/** Operating panels keep their photographed artwork on modelled buttons. */
export function panelSurfaces(THREE, map, wrap) {
  const glow = k => ({ emissive: '#ffffff', emissiveMap: map, emissiveIntensity: k }), made = {};
  const recipes = { face: { metalness: 0.35, roughness: 0.36, ...glow(0.1) }, button: { metalness: 0.5, roughness: 0.24, ...glow(0.12) }, screen: { metalness: 0, roughness: 0.08, ...glow(0.75) }, blackglass: { metalness: 0, roughness: 0.05, ...glow(0.6) } };
  return name => (recipes[name] ? made[name] ||= wrap(new THREE.MeshPhysicalMaterial({ map, ...recipes[name] })) : wrap(new THREE.MeshStandardMaterial({ color: '#c9cac9', metalness: 1, roughness: 0.3 })));
}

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

  function ceiling(file, { w, d }, skin) {
    const group = new THREE.Group(), sx = w / REF.w, sz = d / REF.d; group.scale.set(sx, 1, sz);
    for (const source of file.children) {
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

  /** One-metre trim profile, stretched along its own axis. */
  const trim = (file, name, axis, length, skin) => { const node = copy(file, name, skin); node.scale[axis] = length; return node; };
  return { load, copy, ceiling, rail, trim };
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
export function surfaces(THREE, { wrap, keep, tiled }) {
  const made = {}, M = (color, metalness, roughness, extra = {}) => wrap(new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...extra }));
  const lit = (color, k) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.set(color).multiplyScalar(k); return keep(m); };
  const wood = tones => tiled(woodCanvas(tones));
  const recipes = {
    satin: () => M('#cfcfce', 1, 0.38), steel: () => M('#d9dad9', 1, 0.2), satinbar: () => M('#ecebe8', 1, 0.36, { envMapIntensity: 1.5 }), chrome: () => M('#ececec', 1, 0.07), alu: () => M('#b4b6b8', 1, 0.4),
    white: () => M('#e9e7e2', 0, 0.5), reflector: () => M('#ffffff', 1, 0.16, { side: THREE.DoubleSide }), black: () => M('#0b0b0d', 0, 0.55, { side: THREE.DoubleSide }), graphite: () => M('#55565b', 1, 0.36), mirrordark: () => M('#8b8b92', 1, 0.1),
    gold: () => M('#e2c27e', 1, 0.26), golddark: () => M('#a07c42', 1, 0.3), navy: () => M('#26395e', 0.7, 0.32), bronze: () => M('#7d5a25', 1, 0.36), marble: () => M('#2b2826', 0.3, 0.12), brass: () => M('#e4ba68', 1, 0.18), rubber: () => M('#131415', 0, 0.62),
    wood: () => M('#ffffff', 0, 0.36, { map: wood(['#c2946a', '#8a5a36', '#dcb087']) }), timber: () => M('#ffffff', 0, 0.26, { map: wood(['#5f2513', '#371208', '#8a4526']) }),
    crystal: () => M('#f6fbff', 0, 0.04, { transparent: true, opacity: 0.34, envMapIntensity: 1.7 }), crystalcore: () => M('#ffffff', 0.4, 0.05, { transparent: true, opacity: 0.55 }),
    glow: () => lit('#fffdf8', 1.9), goldglow: () => lit('#eccb8c', 0.7), spot: () => lit('#fff3e0', 5), cut: () => M('#777777', 1, 0.4),
  };
  return name => (made[name] ||= (recipes[name] || recipes.satin)());
}

/** Operating panels keep their photographed artwork on modelled buttons. */
export function panelSurfaces(THREE, map, wrap) {
  const glow = k => ({ emissive: '#ffffff', emissiveMap: map, emissiveIntensity: k }), made = {};
  const recipes = { face: { metalness: 0.35, roughness: 0.36, ...glow(0.1) }, button: { metalness: 0.5, roughness: 0.24, ...glow(0.12) }, screen: { metalness: 0, roughness: 0.08, ...glow(0.75) }, blackglass: { metalness: 0, roughness: 0.05, ...glow(0.6) } };
  return name => (recipes[name] ? made[name] ||= wrap(new THREE.MeshPhysicalMaterial({ map, ...recipes[name] })) : wrap(new THREE.MeshStandardMaterial({ color: '#c9cac9', metalness: 1, roughness: 0.3 })));
}

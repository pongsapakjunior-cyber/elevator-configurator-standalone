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

// Dresses the Step 1 model: real surfaces, daylight falling into the shaft, the customer's own finishes and
// Blender-modelled machine parts. Presentation only: it never writes a dimension, a setting or a URL.
import { HANDRAILS, resolveLook } from './cabin-studio-data.mjs';
import { createParts, panelSurfaces, surfaces } from './cabin-studio-parts.mjs';
import { createLiftParts } from './lift-parts.mjs';
import { paintedFloor, softShadow, wallCanvas } from './cabin-studio-paint.mjs';
import { WALLS, loadStones, stonesFor, stonesReady } from './cabin-studio-walls.mjs';

const BASE = new URL('./studio/', import.meta.url).href;
const DETAILED_FLOORS = 12; // taller towers keep simple hall buttons, which are a pixel wide there

/** Tileable grey-scale grain: cast concrete with board joints and tie holes, floor tiles, or handled metal. */
function grain(kind) {
  const size = 512, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), c = canvas.getContext('2d');
  let seed = kind === 'tile' ? 9 : 41; const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const wrapped = (x, y, r, draw) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) if (x + dx > -r && x + dx < size + r && y + dy > -r && y + dy < size + r) draw(x + dx, y + dy); };
  c.fillStyle = '#e6e6e6'; c.fillRect(0, 0, size, size);
  if (kind === 'metal') {
    c.fillStyle = '#c9c9c9'; c.fillRect(0, 0, size, size);
    for (let i = 0; i < 70; i++) { const x = random() * size, y = random() * size, r = 24 + random() * 80, tone = random() > 0.5 ? '255,255,255' : '150,150,150', a = 0.02 + random() * 0.045; wrapped(x, y, r, (u, v) => { const g = c.createRadialGradient(u, v, 0, u, v, r); g.addColorStop(0, `rgba(${tone},${a})`); g.addColorStop(1, `rgba(${tone},0)`); c.fillStyle = g; c.fillRect(u - r, v - r, 2 * r, 2 * r); }); }
    for (let i = 0; i < 1500; i++) { const x = random() * size, y = random() * size, h = 40 + random() * 220; c.fillStyle = random() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(110,110,110,.05)'; for (const dy of [0, -size]) c.fillRect(x, y + dy, 1, h); }
  } else if (kind === 'tile') {
    for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256]]) { const v = 224 + random() * 14; c.fillStyle = `rgb(${v},${v},${v - 2})`; c.fillRect(x, y, 256, 256); }
    for (let i = 0; i < 5200; i++) { c.fillStyle = random() > 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(110,104,96,.10)'; const r = 1 + random() * 3; c.fillRect(random() * size, random() * size, r, r); }
    c.fillStyle = '#a9a5a0'; for (const k of [0, 256]) { c.fillRect(k - 1, 0, 2.5, size); c.fillRect(0, k - 1, size, 2.5); } c.fillRect(size - 1, 0, 1, size); c.fillRect(0, size - 1, size, 1);
  } else {
    for (let i = 0; i < 120; i++) { const x = random() * size, y = random() * size, r = 30 + random() * 90, a = 0.02 + random() * 0.045, tone = random() > 0.5 ? '255,255,255' : '70,68,64'; wrapped(x, y, r, (u, v) => { const g = c.createRadialGradient(u, v, 0, u, v, r); g.addColorStop(0, `rgba(${tone},${a})`); g.addColorStop(1, `rgba(${tone},0)`); c.fillStyle = g; c.fillRect(u - r, v - r, 2 * r, 2 * r); }); }
    for (let i = 0; i < 9000; i++) { c.fillStyle = random() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(40,40,40,.08)'; c.fillRect(random() * size, random() * size, 1.4, 1.4); }
    for (let i = 0; i < 46; i++) { const x = random() * size, y = random() * size, r = 0.4 + random() * 0.9; c.fillStyle = 'rgba(50,48,46,.28)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(60,58,54,.42)'; c.fillRect(0, 255, size, 2); c.fillRect(0, 0, 2, size); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 257, size, 1); c.fillRect(2, 0, 1, size);
    for (const x of [128, 384]) for (const y of [64, 192, 320, 448]) { c.fillStyle = 'rgba(48,46,44,.42)'; c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); }
  }
  return canvas;
}

export function createModelRealism(THREE, GLTFLoader, stage, { onChange } = {}) {
  const shared = m => { m.userData.sharedPresentation = true; return m; }, parts = createParts(THREE, GLTFLoader, BASE), loader = new THREE.TextureLoader(), files = new Map();
  const texture = (source, repeat) => { const t = new THREE.CanvasTexture(source); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const plain = source => { const t = texture(source); t.colorSpace = THREE.NoColorSpace; return t; };
  const picture = path => { if (!files.has(path)) files.set(path, loader.loadAsync(BASE + path).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }).catch(error => { files.delete(path); throw error; })); return files.get(path); };

  // Soft studio daylight for reflections: a bright ceiling, a tall window on the open side, a darker floor.
  { const room = new THREE.Scene(), add = (color, k, w, h, d, x, y, z, side = THREE.FrontSide) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ side })); m.material.color.set(color).multiplyScalar(k); m.position.set(x, y, z); room.add(m); };
    add('#c9c9c7', 0.5, 12, 9, 12, 0, 0, 0, THREE.BackSide); add('#8f8b84', 0.45, 11.8, 0.1, 11.8, 0, -4.4, 0); add('#ffffff', 3.4, 5, 0.1, 5, 0, 4.3, 0); add('#fffdf9', 2.4, 0.1, 6, 3.4, 5.8, 0.6, 1.6); add('#fbfbfa', 1.25, 3.2, 6, 0.1, -2.4, 0.4, 5.8); add('#26282b', 1, 0.1, 7, 0.7, 5.7, 0, -1.4); add('#26282b', 1, 0.8, 7, 0.1, 1.2, 0, 5.7);
    const pmrem = new THREE.PMREMGenerator(stage._renderer); stage._scene.environment = pmrem.fromScene(room, 0.03).texture; pmrem.dispose(); room.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }

  // Every surface knows where in the building it is: deep shaft corners and slab undersides receive less daylight.
  const place = { uShaft: { value: new THREE.Vector4(1, -1, 1, 10) }, uIndoors: { value: 1 }, uCabin: { value: new THREE.Vector4(1, 1, 2.4, 0) }, uCabinZ: { value: 0 } }, grains = { concrete: { value: texture(grain('concrete'), true) }, tile: { value: texture(grain('tile'), true) }, metal: { value: texture(grain('metal'), true) } };
  let inShaft = 1, traced = 0; const shadeNow = () => { place.uIndoors.value = inShaft * (1 - 0.85 * traced); }; // traced light replaces most of the estimate
  const located = (material, { kind, tile = 1, lobby, indoors } = {}) => {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, place, kind ? { uGrain: grains[kind] } : {}, lobby ? { uPaint: { value: new THREE.Color(lobby) } } : {});
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 storey; varying vec3 vAt, vOut; varying vec2 vStorey;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 at = vec4(transformed, 1.0); vec3 facing = objectNormal;
          #ifdef USE_INSTANCING
            at = instanceMatrix * at; facing = mat3(instanceMatrix) * facing;
          #endif
          vAt = (modelMatrix * at).xyz; vOut = mat3(modelMatrix) * facing; vStorey = storey;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vAt, vOut; varying vec2 vStorey; uniform vec4 uShaft, uCabin; uniform float uIndoors, uCabinZ; ${kind ? 'uniform sampler2D uGrain;' : ''} ${lobby ? 'uniform vec3 uPaint;' : ''}
          float hem(float gap, float reach, float amount) { return 1.0 - amount * exp(-max(gap, 0.0) / reach); }
          float lamplight(vec3 p, vec3 n) { // brighter under the lamps, softer into corners and along the skirting
            vec3 q = vec3(p.x, p.y - uCabin.w, p.z - uCabinZ); float o = mix(0.8, 1.06, clamp(q.y / uCabin.z, 0.0, 1.0));
            if (abs(n.x) < 0.5) o *= hem(uCabin.x - abs(q.x), 0.12, 0.32);
            if (abs(n.z) < 0.5) o *= hem(uCabin.y - abs(q.z), 0.12, 0.32);
            if (abs(n.y) < 0.5) o *= hem(q.y, 0.14, 0.38) * hem(uCabin.z - q.y, 0.08, 0.3);
            return o;
          }
          float daylight(vec3 p, vec3 n) {
            float w = uShaft.x, back = uShaft.y, front = uShaft.z, top = uShaft.w;
            if (vStorey.x > 0.5 && (p.z > front + 0.1 ? n.z > -0.5 : p.z < back - 0.1 && n.z < 0.5)) return hem(vStorey.x - 1.0, 0.14, 0.3) * hem(vStorey.y - 1.0, 0.55, 0.5);
            if (abs(p.x) < w + 0.03 && p.z > back - 0.03 && p.z < front + 0.03 && p.y < top + 0.03 && p.y > 0.25) {
              if (p.z > front - 0.2 && n.z > 0.5) return 0.88; // landing doors face the lobby
              float o = mix(0.4, 1.0, smoothstep(-w, w * 1.05, p.x));
              if (abs(n.x) < 0.5) o *= hem(p.x + w, 0.32, 0.4);
              if (abs(n.z) < 0.5) o *= hem(p.z - back, 0.32, 0.4) * hem(front - p.z, 0.32, 0.4);
              if (abs(n.y) < 0.5) o *= hem(p.y - 0.3, 0.45, 0.45) * hem(top - p.y, 0.7, 0.5);
              return o;
            }
            float gap = p.z > front ? p.z - front - 0.2 : back - 0.2 - p.z;
            if (gap > -0.03 && p.y < top - 0.2) return n.y > 0.5 ? hem(gap, 0.24, 0.42) : n.y < -0.5 ? 0.55 * hem(gap, 0.4, 0.4) : 1.0;
            return 1.0;
          }`);
      if (kind) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          ${lobby ? 'if (vStorey.x > 0.5 && vStorey.y > 1.02 && abs(vOut.y) > 0.5) discard; // hidden joints between wall pieces' : ''}
          vec3 way = abs(normalize(vOut)); vec2 flatAt = way.y > 0.6 ? vAt.xz : way.x > 0.6 ? vAt.zy : vAt.xy;
          vec3 speck = texture2D(uGrain, flatAt / ${tile.toFixed(3)}).rgb;
          ${lobby ? 'if (vStorey.x > 0.5 && ((vAt.z > uShaft.z + 0.19 && vOut.z > -0.5 && abs(vOut.x) < 0.5) || (vAt.z < uShaft.y - 0.19 && vOut.z < 0.5 && abs(vOut.x) < 0.5))) diffuseColor.rgb = uPaint; else' : ''}
          diffuseColor.rgb *= speck * ${kind === 'metal' ? '1.27' : '1.22'};`);
      if (kind === 'metal') shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n          roughnessFactor = clamp(roughnessFactor * (1.0 + (0.5 - texture2D(uGrain, flatAt / 1.7).r * 0.63) * 2.2), 0.12, 1.0);');
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          float day = ${indoors ? 'lamplight(vAt, normalize(vOut))' : 'mix(1.0, daylight(vAt, normalize(vOut)), uIndoors)'};
          reflectedLight.directDiffuse *= day; reflectedLight.indirectDiffuse *= day; reflectedLight.directSpecular *= day; reflectedLight.indirectSpecular *= mix(day, 1.0, 0.25);`);
    };
    material.customProgramCacheKey = () => `located:${kind || ''}:${tile}:${lobby ? 1 : 0}:${indoors ? 1 : 0}`;
    return shared(material);
  };
  const M = (color, metalness, roughness, extra = {}, where) => located(new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra }), where);
  const shell = M('#8d8c89', 0, 0.94, {}, { kind: 'concrete', tile: 2.4, lobby: '#e6e1d8' });
  const skins = { // metals carry faint handling marks and rolling lines
    concrete: M('#a3a19d', 0, 0.92, {}, { kind: 'concrete', tile: 2.4 }), floor: M('#a89f92', 0, 0.26, {}, { kind: 'tile', tile: 1.2 }),
    galvanised: M('#bfc2c3', 0.8, 0.46, { envMapIntensity: 1.25 }, { kind: 'metal', tile: 0.7 }), rail: M('#a9adb0', 1, 0.34, { envMapIntensity: 1.2 }, { kind: 'metal', tile: 0.7 }), bracket: M('#8c9194', 0.7, 0.5, {}, { kind: 'metal', tile: 0.7 }), stainless: M('#dcdbd8', 1, 0.3, { envMapIntensity: 1.6 }, { kind: 'metal', tile: 0.7 }), painted: M('#6d7276', 0.35, 0.5, {}, { kind: 'metal', tile: 0.7 }), dark: M('#2c2f32', 0.35, 0.52, {}, { kind: 'metal', tile: 0.7 }),
    iron: M('#5d6265', 0.5, 0.48, {}, { kind: 'metal', tile: 0.7 }), weight: M('#73767a', 0.35, 0.7, {}, { kind: 'metal', tile: 0.7 }), rubber: M('#17181a', 0, 0.72), rope: M('#a0a3a5', 0.9, 0.42), red: M('#b8261d', 0, 0.42), lamp: M('#ffffff', 0, 0.5, { emissive: '#fff6e4', emissiveIntensity: 1.3 }),
    machine: M('#5a6268', 0.3, 0.42), machinedark: M('#495055', 0.3, 0.48, {}, { kind: 'metal', tile: 0.7 }), steel: M('#d2d4d4', 1, 0.3, { envMapIntensity: 1.5 }, { kind: 'metal', tile: 0.7 }), safety: M('#e0ab1c', 0.05, 0.42), black: M('#141517', 0, 0.6), plate: M('#d9dadb', 0.9, 0.35), cabinet: M('#c4c8c9', 0.1, 0.44, {}, { kind: 'metal', tile: 0.7 }),
    aluminium: M('#c6c9ca', 0.95, 0.36, { envMapIntensity: 1.3 }, { kind: 'metal', tile: 0.7 }), lens: M('#8fa6b0', 0.1, 0.16),
    lampgreen: shared(new THREE.MeshBasicMaterial({ color: '#3ecf74' })), lampred: M('#a81c18', 0, 0.35),
  };
  const byMaterial = { concrete: 'concrete', painted_steel: 'bracket', stainless: 'stainless', safety_red: 'red', rubber_black: 'rubber', wire_rope: 'rope', cast_iron: 'iron', lamp: 'lamp', floor_finish: 'floor', galvanized: 'galvanised',
    detail_powder_coat: 'dark', detail_rubber: 'black', detail_satin_steel: 'stainless', detail_machined_edge: 'steel', detail_operator_wheel: 'safety', detail_stop_button: 'red' };
  const byName = [[/^(car|cwt)_rail_(foot|blade)/, 'rail'], [/^cwt_filler/, 'weight'], [/^(cwt_|car_(platform|safety_plank|crosshead|stile|apron|top_station|exit|diverter))/, 'galvanised'], [/^car_buffer_(base|channel|striker)/, 'machinedark'], [/^(motor_|machine_bed|bearing_pedestal|deadend|rope_kerb|separator|mrl_)/, 'machinedark'], [/^landing_nosing/, 'floor'], [/^(door_hanger|door_track|door_interlock|sill_support)/, 'galvanised']];
  const hidden = shared(new THREE.MeshBasicMaterial({ visible: false })), dressLift = createLiftParts(THREE, skins, hidden);

  // Indoor surfaces are lit by the cabin's own lamps, so they ignore the shaft's shade.
  const indoors = m => { m.envMapIntensity = 1.75; return located(m, { indoors: true }); };
  const lamps = surfaces(THREE, { wrap: indoors, keep: shared, tiled: art => texture(art, true) }), hall = surfaces(THREE, { wrap: m => located(m), keep: shared, tiled: art => texture(art, true) });
  const shade = shared(new THREE.MeshBasicMaterial({ map: plain(softShadow()), transparent: true, opacity: 0.5, depthWrite: false })), groundShade = shared(shade.clone()); groundShade.opacity = 0.42;
  const signCanvas = Object.assign(document.createElement('canvas'), { width: 260, height: 70 }), signMap = texture(signCanvas), sign = shared(new THREE.MeshBasicMaterial({ map: signMap, toneMapped: false })); let shown = '';
  /** The landing displays all show where the car is, as real ones do. */
  function showFloor(floor, direction = 0) {
    const text = `${floor}|${direction}`; if (text === shown) return; shown = text; const c = signCanvas.getContext('2d');
    c.fillStyle = '#0c0d0e'; c.fillRect(0, 0, 260, 70); c.fillStyle = '#ff6a3a'; c.font = '700 60px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(floor), direction ? 150 : 130, 38);
    if (direction) { c.beginPath(); const y = direction > 0 ? [52, 18] : [18, 52]; c.moveTo(62, y[0]); c.lineTo(102, y[0]); c.lineTo(82, y[1]); c.fill(); } signMap.needsUpdate = true;
  }
  showFloor(1);

  const doorSkin = located(new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.36, envMapIntensity: 1.2 })), panels = new Map();
  const panelSkin = (id, map, wrap) => { if (!panels.has(id)) panels.set(id, panelSurfaces(THREE, map, wrap)); return panels.get(id); };

  let painted = { key: '' }, token = 0;
  /** Wall and floor artwork is repainted only when the finish or the cabin size changes. */
  function paint(look, w, d, h) {
    const key = [look.wall, look.color, look.trim, look.floor, w, d, h].join('|'); if (painted.key === key) return painted;
    painted.own?.forEach(o => o.dispose()); const own = [], keep = o => { own.push(o); return o; };
    const stones = stonesFor(look.wall, look.floor), late = !stonesReady(stones), redraw = [], swap = (map, source) => { map.image = source; map.needsUpdate = true; };
    const wall = (W, part) => {
      const draw = () => wallCanvas(look.wall, look.color, look.trim, W, h, part), art = draw(), map = keep(texture(art.colour)), surface = keep(plain(art.surface)), relief = keep(plain(art.relief));
      if (late) redraw.push(() => { const next = draw(); swap(map, next.colour); swap(surface, next.surface); swap(relief, next.relief); });
      return keep(indoors(new THREE.MeshPhysicalMaterial({ map, roughnessMap: surface, metalnessMap: surface, bumpMap: relief, bumpScale: 1.2, roughness: 1, metalness: 1 })));
    };
    if (late) loadStones(stones).then(() => { if (painted.key !== key) return; for (const again of redraw) again(); onChange?.(); }).catch(() => {}); // average colours until the stone pictures are here
    return painted = { key, own, redraw, late, swap, back: wall(w, 'back'), side: wall(d, WALLS[look.wall] ? 'right' : 'side'), floor: keep(indoors(new THREE.MeshPhysicalMaterial({ roughness: 0.22, metalness: look.floor === 'checker' ? 0.8 : 0, clearcoat: 0.4, clearcoatRoughness: 0.1 }))), keep };
  }

  function dress(model, params) {
    const rig = model.userData.rig, d = rig.dims, mine = ++token, look = resolveLook(params), { cw, cd, CH, dw, dh, zc, zF, zB } = d, yc = rig.yc, y0 = d.offsetY, alive = () => mine === token;
    place.uShaft.value.set(d.W, zB, zF, d.TOP + y0); place.uCabin.value.set(cw / 2, cd / 2, CH, yc + y0); place.uCabinZ.value = zc;
    const get = name => model.getObjectByName(name), hide = test => model.traverse(o => { if (test.test(o.name)) o.visible = o.userData.presentationOriginalVisible = false; }), quad = (w, h) => new THREE.PlaneGeometry(w, h);
    const add = (parent, name, geometry, material, x, y, z, rx = 0, ry = 0) => { const m = new THREE.Mesh(geometry, material); m.name = name; m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m; };
    model.traverse(o => {
      if (!o.isMesh) return; const swap = byName.find(([test]) => test.test(o.name))?.[1] || byMaterial[o.material.name]; if (swap && o.material.name !== 'brand_logo') o.material = skins[swap];
      const landing = /^(rear_|front_)wall_(left|right|header)_(\d+)$/.exec(o.name); // how far each point is from its own floor and the slab above
      if (landing) { const i = +landing[3], floor = rig.floors[i], above = i < rig.floors.length - 1 ? rig.floors[i + 1] - 0.3 : d.TOP, p = o.geometry.attributes.position, s = new Float32Array(p.count * 2); if (landing[2] !== 'header') o.scale.y = (dh + 0.006) / dh; for (let k = 0; k < p.count; k++) { const y = o.position.y + p.getY(k); s[k * 2] = 1 + Math.max(0, y - floor); s[k * 2 + 1] = 1 + Math.max(0, above - y); } o.geometry.setAttribute('storey', new THREE.BufferAttribute(s, 2)); }
    });
    // The section plane also trims the landings, so the open side shows the car. The front wall closes up to the roof.
    const section = Math.max(d.W + 0.02, dw / 2 + 0.74), top = rig.floors.length - 1;
    model.traverse(o => {
      if (!o.isMesh) return;
      if (/^(rear_)?(landing_(slab|finish|nosing)|(front_)?wall_(right|header))_\d+$/.test(o.name)) { const w = o.geometry.parameters.width, x0 = o.position.x - w / 2, x1 = /wall_/.test(o.name) ? section : Math.min(o.position.x + w / 2, section); o.scale.x = (x1 - x0) / w; o.position.x = (x0 + x1) / 2; }
      if (new RegExp(`^(rear_|front_)wall_header_${top}$`).test(o.name)) { const h = o.geometry.parameters.height, y = o.position.y - h / 2, next = d.TOP - y; if (next > h) { const s = o.geometry.attributes.storey, p = o.geometry.attributes.position; o.scale.y = next / h; o.position.y = y + next / 2; for (let k = 0; k < p.count; k++) { const at = o.position.y + p.getY(k) * o.scale.y; s.setXY(k, 1 + at - rig.floors[top], 1 + d.TOP - at); } } }
    });
    // The side wall stops at the front and rear walls, and the pit gets its own front wall.
    const side = get('wall_left'), depth = side.geometry.parameters.depth, end0 = zB - (params.entrances === 2 ? 0 : 0.2); side.scale.z = (zF - end0) / depth; side.position.z = (zF + end0) / 2;
    add(model, 'front_wall_pit', new THREE.BoxGeometry(section + d.W + 0.2, d.PIT - 0.3, 0.2), shell, (section - d.W - 0.2) / 2, (d.PIT - 0.3) / 2, zF + 0.1);
    if (params.entrances === 2) add(model, 'rear_wall_pit', new THREE.BoxGeometry(section + d.W + 0.2, d.PIT - 0.3, 0.2), shell, (section - d.W - 0.2) / 2, (d.PIT - 0.3) / 2, zB - 0.1);
    hide(/^door_kick_plate_/);
    const drop = names => model.traverse(o => { if (!o.isInstancedMesh || !o.userData.partNames) return; const none = new THREE.Matrix4().makeScale(0, 0, 0); let changed = false; o.userData.partNames.forEach((n, i) => { if (names.has(n)) { o.setMatrixAt(i, none); changed = true; } }); if (changed) o.instanceMatrix.needsUpdate = true; });

    // Cabin: the customer's walls, floor, ceiling, handrail and panel inside the existing envelope.
    const cab = new THREE.Group(), art = paint(look, cw, cd, CH), through = params.entrances === 2; cab.name = 'cab_dressing'; cab.position.set(0, yc, zc); rig.car.add(cab);
    hide(/^(cab_wall_joint_|cab_ceiling_|cab_downlight_|cab_mirror|cab_brand_plate|cop_|car_operating_panel|cab_handrail|cab_floor_inlay|cab_skirting_)/);
    drop(new Set(['side_skirting_shadow', 'side_ceiling_reveal', 'satin_panel_edge', 'cabin_lower_vent', 'rear_panel_reveal', 'rear_skirting_shadow', 'floor_perimeter_reveal', 'cop_button_bezel', 'cop_auxiliary_bezel']));
    if (!through) add(cab, 'cab_wall_finish_back', quad(cw, CH), art.back, 0, CH / 2, -cd / 2 + 0.002);
    const flank = add(cab, 'cab_wall_finish_left', quad(cd, CH), art.side, -cw / 2 + 0.002, CH / 2, 0, 0, Math.PI / 2); if (WALLS[look.wall]) flank.scale.x = -1; // drawn from the rear corner to the door
    const floor = add(cab, 'cab_floor_covering', quad(cw, cd), art.floor, 0, 0.0245, 0, -Math.PI / 2);
    const covering = map => { if (floor.material.map !== map) { floor.material.map = map; floor.material.needsUpdate = true; onChange?.(); } };
    if (/^(fl|hm|mg)-/.test(look.floor)) picture(`floors/${look.floor}.webp`).then(source => { if (!alive() || art.floor.map) return; let map = source; if (look.floor.startsWith('mg-')) { map = art.keep(source.clone()); map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping; map.repeat.set(cw / 0.6, cd / 0.39); map.needsUpdate = true; } covering(map); }).catch(() => {});
    else if (!art.floor.map) { const map = art.keep(texture(paintedFloor(look.floor, cw, cd))); if (art.late) art.redraw.push(() => art.swap(map, paintedFloor(look.floor, cw, cd))); covering(map); }

    // Landings: the chosen door picture across the leaves, a live position display and a real call button.
    model.traverse(o => { if (/^position_indicator_lamp_/.test(o.name)) o.material = sign; if (/^detail_(rear_)?hoistway_door_/.test(o.name)) o.visible = false; });
    const code = id => id.toLowerCase(), leaves = []; model.traverse(o => { if (/^(rear_)?hoistway_door_\d+_\d+$/.test(o.name)) leaves.push(o); });
    const faces = new Map(), records = new Map(rig.hoistDoors.map(r => [r.mesh, r]));
    for (const leaf of leaves) {
      const rear = leaf.name.startsWith('rear_'), { width: w, depth } = leaf.geometry.parameters, x0 = records.get(leaf).x0, key = `${rear}${x0}`;
      if (!faces.has(key)) { const g = quad(w - 0.004, dh), uv = g.attributes.uv, a = (x0 - w / 2 + dw / 2) / dw, b = w / dw; for (let i = 0; i < uv.count; i++) uv.setX(i, rear ? a + (1 - uv.getX(i)) * b : a + uv.getX(i) * b); faces.set(key, g); }
      add(leaf, `${leaf.name}_finish`, faces.get(key), doorSkin, 0, 0, (rear ? -1 : 1) * (depth / 2 + 0.003), 0, rear ? Math.PI : 0);
    }
    picture(`doors/${code(look.landingDoor || 'LD-STANDARD')}.webp`).then(map => { if (alive()) { doorSkin.map = map; doorSkin.needsUpdate = true; onChange?.(); } }).catch(() => {});

    // Soft contact shade under the building and the machine-room equipment.
    const ground = add(model, 'model_ground_shade', quad(d.sw + 3.4, d.sd + 3.4), groundShade, 0.15, -0.312, 0.1, -Math.PI / 2); ground.renderOrder = -1;
    const under = (name, x, z, w, depth) => add(model, name, quad(w, depth), shade, x, d.TOP + 0.303, z, -Math.PI / 2);
    const bed = get('machine_bedplate'), cabinet = get('controller_cabinet'), governor = get('governor_sheave'), roofed = params.elevatorType !== 'mrl';
    if (roofed) { const g = bed.geometry.parameters; under('machine_shade_bed', bed.position.x, bed.position.z, g.width + 0.5, g.depth + 0.5); const k = cabinet.geometry.parameters; under('machine_shade_cabinet', cabinet.position.x, cabinet.position.z, k.width + 0.4, k.depth + 0.45); under('machine_shade_governor', governor.position.x, governor.position.z, 0.4, 0.5); }

    // Modelled parts replace the plain shapes but keep their exact position, size and movement.
    const swapIn = (file, node, host, scale) => { if (!host) return; const part = parts.copy(file, node, name => skins[name] || skins.machine); part.name = `real_${node}`; part.position.set(0, 0, 0); part.scale.set(...scale); host.add(part); host.material = hidden; };
    const done = [
      parts.load('lift').then(file => { if (alive()) dressLift(file, model, params); }),
      parts.load('machine-room').then(file => {
        if (!alive()) return; const R = get('traction_sheave').geometry.parameters.radiusTop, c = cabinet.geometry.parameters, b = bed.geometry.parameters;
        if (roofed) swapIn(file, 'motor', get('motor_housing'), [1, 1, 1]); swapIn(file, 'sheave', get('traction_sheave'), [R / 0.9, 1, R / 0.9]); swapIn(file, 'cabinet', cabinet, [c.width / 0.8, c.height / 2, c.depth / 0.4]); swapIn(file, 'bed', bed, [b.width / 1.9, b.height / 0.15, b.depth / 1.6]);
        const over = new THREE.Group(); over.name = 'real_governor_place'; over.position.copy(governor.position); model.add(over); over.add(parts.copy(file, 'governor', name => skins[name] || skins.machine)); governor.material = hidden;
        hide(/^(motor_(fin_|terminal|nameplate|lifting|end_bell)|encoder$|sheave_(groove|hub|spoke)|machine_shaft|governor_(stand|switch)|controller_(door_seam|lamp|vent|handle|plinth))/);
      }),
      parts.load(look.ceiling).then(file => { if (alive()) { const top = parts.ceiling(file, { w: cw, d: cd }, lamps); top.name = 'cab_ceiling_finish'; top.position.y = CH; cab.add(top); } }),
      look.handrail && parts.load(code(look.handrail)).then(file => {
        if (!alive()) return; const end = HANDRAILS[look.handrail], hang = (name, length, x, z, turn) => { const r = parts.rail(file, length, end, lamps); r.name = name; r.position.set(x, 0.9, z); r.rotation.y = turn; cab.add(r); };
        if (!through && look.railOn !== 'sides') hang('cab_handrail_back', cw - 0.24, 0, -cd / 2 + 0.002, 0); if (look.railOn !== 'rear' || through) hang('cab_handrail_left', cd - 0.4, -cw / 2 + 0.002, 0, Math.PI / 2);
      }),
      Promise.all([parts.load(code(look.cop || 'COP-01')), picture(`panels/${code(look.cop || 'COP-01')}.webp`)]).then(([file, map]) => {
        if (!alive()) return; const side = (cw - dw) / 2, width = 1.28 * map.image.width / map.image.height, onReturn = side > width + 0.05, panel = parts.copy(file, 'panel', panelSkin(look.cop || 'COP-01', map, indoors)); panel.name = 'cab_panel';
        panel.position.set(onReturn ? -(dw / 2 + side / 2) : -cw / 2 + 0.003, 1.24, onReturn ? cd / 2 - 0.017 : cd / 2 - 0.12 - width / 2); panel.rotation.y = onReturn ? Math.PI : Math.PI / 2; cab.add(panel);
      }),
      rig.floors.length <= DETAILED_FLOORS && Promise.all([parts.load(code(look.hallButton || 'HB-01')), picture(`panels/${code(look.hallButton || 'HB-01')}.webp`)]).then(([file, map]) => {
        if (!alive()) return; const skin = panelSkin(look.hallButton || 'HB-01', map, m => located(m)); hide(/^hall_(fixture|button_up|button_down)_/); drop(new Set(['hall_button_bezel', 'hall_button_arrow', 'hall_fixture_screw']));
        rig.floors.forEach((y, i) => { const b = parts.copy(file, 'panel', skin); b.name = `hall_button_real_${i}`; b.position.set(dw / 2 + 0.6, y + 1.1, zF + 0.201); model.add(b); });
      }),
    ].filter(Boolean).map(work => work.catch(error => console.warn('Model part not loaded:', error.message)).then(() => { if (alive()) onChange?.(); }));
    model.userData.dressed = Promise.all(done);
  }
  return { dress, shell, showFloor, followCar(y) { place.uCabin.value.w = y; }, setIndoors(on) { inShaft = on ? 1 : 0; shadeNow(); }, setTraced(k) { traced = k; shadeNow(); } };
}

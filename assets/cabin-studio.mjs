// Photo-style 3D cabin, built at the quoted size. Renders only when something changes.
import { HANDRAILS, cabinSize, doorLeaves, planRide, resolveLook } from './cabin-studio-data.mjs';
import { createParts, woodCanvas } from './cabin-studio-parts.mjs';

const BASE = new URL('./studio/', import.meta.url).href;
const PX = 420; // painted wall resolution, pixels per metre

/** Paints one wall face: colour, roughness (g) with metalness (b), and height for the joints. Units are metres. */
function wallCanvas(style, color, trim, W, H, part) {
  const make = () => Object.assign(document.createElement('canvas'), { width: Math.max(8, Math.round(W * PX)), height: Math.max(8, Math.round(H * PX)) });
  const colour = make(), surface = make(), relief = make(), c = colour.getContext('2d'), s = surface.getContext('2d'), z = relief.getContext('2d');
  for (const k of [c, s, z]) k.scale(colour.width / W, colour.height / H);
  z.fillStyle = '#fff'; z.fillRect(0, 0, W, H);
  const orm = (r, m) => `rgb(0,${Math.round(r * 255)},${Math.round(m * 255)})`;
  const rect = (x, y, w, h, fill, r = 0.4, m = 1) => { if (fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); } s.fillStyle = orm(r, m); s.fillRect(x, y, w, h); };
  const seam = x => { // folded sheet edges either side of a 4 mm joint
    s.globalCompositeOperation = 'lighten'; s.fillStyle = 'rgb(0,112,0)'; s.fillRect(x - 0.01, 0, 0.02, H); s.globalCompositeOperation = 'source-over'; // a fold is never mirror-smooth, or it glitters
    c.fillStyle = 'rgba(14,14,16,.82)'; c.fillRect(x - 0.002, 0, 0.004, H); s.fillStyle = orm(0.8, 0.4); s.fillRect(x - 0.002, 0, 0.004, H);
    const g = z.createLinearGradient(x - 0.009, 0, x + 0.009, 0); for (const [at, v] of [[0, 255], [0.25, 225], [0.45, 60], [0.55, 60], [0.75, 225], [1, 255]]) g.addColorStop(at, `rgb(${v},${v},${v})`);
    z.fillStyle = g; z.fillRect(x - 0.009, 0, 0.018, H);
  };
  let seed = Math.round(W * 1000) + style.length * 97;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const hairline = (amount = 0.045) => {
    const step = 1 / PX;
    for (let x = 0; x < W; x += step) {
      const v = random(); c.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * amount})` : `rgba(0,0,0,${(0.5 - v) * amount})`; c.fillRect(x, 0, step, H);
      s.fillStyle = v > 0.5 ? `rgba(0,255,255,${(v - 0.5) * 0.05})` : `rgba(0,0,255,${(0.5 - v) * 0.06})`; s.fillRect(x, 0, step, H);
    }
  };
  const panels = n => { for (let i = 0; i < n; i++) { const v = random() - 0.5; c.fillStyle = v > 0 ? `rgba(255,255,255,${v * 0.09})` : `rgba(0,0,0,${-v * 0.09})`; c.fillRect((W * i) / n, 0, W / n, H); if (i) seam((W * i) / n); } };
  const count = Math.max(2, Math.round(W / 0.5)), door = part === 'door', plain = part === 'return';
  const etch = (path, width) => { for (const [k, st] of [[c, 'rgba(255,255,255,.62)'], [s, orm(0.62, 0.85)]]) { k.strokeStyle = st; k.lineWidth = width; k.lineCap = 'round'; k.beginPath(); path(k); k.stroke(); } };
  const flower = (x, y, r, solid) => {
    if (solid) for (const [k, f] of [[c, 'rgba(246,246,242,.9)'], [s, orm(0.6, 0.7)]]) { k.fillStyle = f; k.beginPath(); k.arc(x, y, r, 0, 7); k.fill(); }
    for (const [k, f] of [[c, solid ? 'rgba(70,68,62,.8)' : 'rgba(255,240,200,.55)'], [s, orm(solid ? 0.12 : 0.66, 1)]]) {
      k.strokeStyle = k.fillStyle = f; k.lineWidth = r * 0.035;
      for (const q of solid ? [0.95, 0.42] : [0.98, 0.72]) { k.beginPath(); k.arc(x, y, r * q, 0, 7); k.stroke(); }
      const petals = solid ? 12 : 34;
      for (let i = 0; i < petals; i++) {
        k.save(); k.translate(x, y); k.rotate((i / petals) * Math.PI * 2);
        k.beginPath(); k.ellipse(r * (solid ? 0.68 : 0.85), 0, r * (solid ? 0.2 : 0.1), r * (solid ? 0.075 : 0.035), solid ? 0 : 0.7, 0, 7); k.fill();
        if (solid) { k.beginPath(); k.ellipse(r * 0.22, 0, r * 0.14, r * 0.045, 0, 0, 7); k.fill(); }
        k.restore();
      }
    }
  };
  rect(0, 0, W, H, color);
  if (plain) { hairline(); return { colour, surface, relief }; }
  if (style === 'panels') { hairline(); if (!door) panels(count); }
  else if (style === 'satin') { rect(0, 0, W, H, color, 0.5, 0.75); hairline(0.03); if (!door) panels(2); }
  else if (style === 'acrylic') {
    hairline(); if (!door) { rect(W * 0.27, 0, W * 0.46, H, '#d4d6d6', 0.09); for (const x of [0.3, 0.66]) rect(W * x, 0, W * 0.045, H, '#f3f5f4', 0.55, 0.1); seam(W * 0.27); seam(W * 0.73); }
  } else if (style === 'gold-ring') {
    rect(0, 0, W, H, color, 0.34); hairline(0.06); if (!door) { rect(W * 0.24, 0, W * 0.52, H, '#e3c987', 0.14); seam(W * 0.24); seam(W * 0.76); }
    flower(W / 2, H * 0.36, Math.min(W * (door ? 0.36 : 0.19), 0.3), false);
  } else if (style === 'rosette') {
    hairline(); if (!door) { rect(W * 0.2, 0, W * 0.6, H, '#e2e1db', 0.05); for (const x of [0.29, 0.42, 0.55, 0.67]) rect(W * x, 0, W * 0.04, H, '#efeee8', 0.5, 0.8); seam(W * 0.2); seam(W * 0.8); flower(W / 2, H * 0.32, Math.min(W * 0.18, 0.27), true); }
  } else if (style === 'walnut') {
    if (door) hairline(); else {
      const n = Math.max(4, Math.round(W / 0.24));
      for (let i = 0; i < n; i++) {
        const x = (W * i) / n, mirror = n > 4 && (i === Math.floor(n / 2));
        if (mirror) { rect(x, 0, W / n, H, '#dcdcd8', 0.05); seam(x); seam(x + W / n); continue; }
        rect(x, 0, W / n, H, ['#c4976e', '#cb9f76', '#bd9067'][i % 3], 0.36, 0);
        for (let g = 0; g < 70; g++) { const gx = x + random() * (W / n), a = random(); c.strokeStyle = `rgba(${a > 0.5 ? '112,68,40' : '226,176,134'},${0.08 + random() * 0.2})`; c.lineWidth = 0.0012 + random() * 0.003; c.beginPath(); c.moveTo(gx, 0); c.bezierCurveTo(gx + (random() - 0.5) * 0.03, H * 0.3, gx + (random() - 0.5) * 0.03, H * 0.7, gx + (random() - 0.5) * 0.012, H); c.stroke(); }
        if (i) seam(x);
      }
    }
  } else if (style === 'bands') {
    const tones = [['#4a4a4c', 0.1], ['#a9a9a6', 0.42], ['#8d8c89', 0.36], ['#b3b2ae', 0.45], ['#6e6d6b', 0.3], ['#a3a29f', 0.42], ['#54545a', 0.12], ['#9a9996', 0.4]];
    const heights = [0.09, 0.12, 0.2, 0.15, 0.13, 0.12, 0.05, 0.14]; let y = 0;
    heights.forEach((h, i) => { rect(0, y * H, W, h * H + 0.002, tones[i][0], tones[i][1]); y += h; });
    for (let i = 0; i < 520; i++) { const v = random(); c.fillStyle = v > 0.5 ? `rgba(255,255,255,${random() * 0.13})` : `rgba(0,0,0,${random() * 0.16})`; c.fillRect(random() * W - 0.2, random() * H, 0.2 + random() * W, 0.0016 + random() * 0.003); }
  } else if (style === 'lines' || style === 'ribs') {
    hairline(); const w = style === 'ribs' ? 0.085 : 0.12;
    for (let x = w / 2; x < W; x += w) rect(x, 0, w * 0.5, H, style === 'ribs' ? '#f2f3f3' : '#b4b1a9', style === 'ribs' ? 0.55 : 0.18, style === 'ribs' ? 0.7 : 1);
    if (style === 'lines') for (let x = 0.02; x < W; x += w / 5) etch(k => { k.moveTo(x, 0); k.lineTo(x, H); }, 0.0022);
  } else if (style === 'broken') {
    rect(0, 0, W, H, '#b2b4b7', 0.22); hairline(0.05); const row = 0.05;
    for (let i = 0, y = 0.03; y < H; i++, y += row) { const wave = 0.17 + 0.1 * Math.sin(i * 0.36) + 0.05 * Math.sin(i * 1.9); for (const [x, w] of [[0, wave], [0.5 - wave * 0.55, wave * 0.85], [1 - wave, wave]]) if (!(door && x > 0 && x < 0.6)) rect(W * x, y, W * w, row * 0.42, '#f4f5f4', 0.6, 0.55); }
  } else if (style === 'waves') {
    hairline(0.05); for (let x = 0.01; x < W; x += 0.028) etch(k => { k.moveTo(x, 0); for (let y = 0; y <= H; y += 0.06) k.lineTo(x + Math.sin(y * 5 + x * 9) * 0.008, y); }, 0.0016);
    for (const y of [0.43, 0.47, 0.51]) { const g = c.createLinearGradient(0, H * y, 0, H * (y + 0.03)); g.addColorStop(0, '#6d6f71'); g.addColorStop(0.4, '#ffffff'); g.addColorStop(1, '#8c8e90'); c.fillStyle = g; c.fillRect(0, H * y, W, H * 0.03); }
  } else if (style === 'plates') { rect(0, 0, W, H, color, 0.44, 0.9); hairline(0.06); if (!door) panels(Math.max(2, Math.round(W / 0.9))); }
  return { colour, surface, relief };
}

/** Floors that belong to a collection photo but have no catalogue code. */
function paintedFloor(name, W, D) {
  const size = 1024, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), c = canvas.getContext('2d');
  const speckle = (n, tones) => { for (let i = 0; i < n; i++) { c.fillStyle = tones[i % tones.length]; const r = 1 + Math.random() * 3; c.fillRect(Math.random() * size, Math.random() * size, r, r); } };
  if (name === 'granite-frame') {
    c.fillStyle = '#a9a9a8'; c.fillRect(0, 0, size, size); speckle(42000, ['rgba(255,255,255,.4)', 'rgba(40,40,42,.32)', 'rgba(90,90,92,.4)']);
    c.fillStyle = '#16211b'; for (const [a, b, w, h] of [[0.1, 0.1, 0.8, 0.055], [0.1, 0.845, 0.8, 0.055], [0.1, 0.1, 0.055, 0.8], [0.845, 0.1, 0.055, 0.8], [0, 0, 0.1, 0.1], [0.9, 0, 0.1, 0.1], [0, 0.9, 0.1, 0.1], [0.9, 0.9, 0.1, 0.1]]) c.fillRect(a * size, b * size, w * size, h * size);
  } else if (name === 'checker') {
    c.fillStyle = '#9ea1a4'; c.fillRect(0, 0, size, size); const nx = Math.round(W / 0.045), ny = Math.round(D / 0.045), sx = size / nx, sy = size / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { c.save(); c.translate((i + 0.5) * sx, (j + 0.5) * sy); c.rotate((i + j) % 2 ? 0.785 : -0.785); c.fillStyle = 'rgba(232,234,236,.75)'; c.beginPath(); c.ellipse(0, 0, sx * 0.44, sx * 0.13, 0, 0, 7); c.fill(); c.restore(); }
  } else { c.fillStyle = '#cfcbc3'; c.fillRect(0, 0, size, size); speckle(26000, ['rgba(255,255,255,.16)', 'rgba(120,112,100,.10)', 'rgba(170,160,146,.14)', 'rgba(90,86,80,.06)']); }
  return canvas;
}

/** Soft-edged dark patch: contact shade behind rails and panels. */
function softShadow() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), c = canvas.getContext('2d'), image = c.createImageData(128, 128), fade = t => { const u = Math.min(1, Math.min(t, 1 - t) / 0.32); return u * u * (3 - 2 * u); };
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) image.data[(y * 128 + x) * 4 + 3] = 255 * fade((x + 0.5) / 128) * fade((y + 0.5) / 128);
  c.putImageData(image, 0, 0); return canvas;
}

export function createCabinStudio(THREE, { OrbitControls, GLTFLoader }, host, { onFrame } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping; 
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement; canvas.className = 'studio-canvas'; canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img'); host.append(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.05, 40);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.09, minPolarAngle: 0.7, maxPolarAngle: 2.05, rotateSpeed: 0.55 });
  const pmrem = new THREE.PMREMGenerator(renderer), softener = new THREE.PMREMGenerator(renderer), cubeOf = size => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cube = cubeOf(512), bounce = cubeOf(256);
  // One lit room: its bounds, and the light Blender traced for it (floor, back, front and side tiles).
  const room = () => ({ uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uLight: { value: null }, uGain: { value: 1 } });
  const box = room(), lobby = room(), parts = createParts(THREE, GLTFLoader, BASE);
  let gains = null; const loadGains = () => (gains ||= fetch(`${BASE}light/index.json`).then(r => { if (!r.ok) throw new Error(`Light data ${r.status}`); return r.json(); }).catch(error => { gains = null; throw error; }));
  const meter = new THREE.WebGLCubeRenderTarget(32), OUTSIDE = 0.95; let indoor = OUTSIDE;
  const textures = new Map(), loader = new THREE.TextureLoader();
  const load = (path, data = false) => {
    if (!textures.has(path)) textures.set(path, loader.loadAsync(BASE + path).then(t => { t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; return t; }).catch(error => { textures.delete(path); throw error; }));
    return textures.get(path);
  };
  const fromCanvas = (source, data = false) => { const t = new THREE.CanvasTexture(source); t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

  // Reflections are corrected for the room's box shape, and every surface picks up the traced light.
  const boxed = (material, bounds = box) => {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, bounds);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      const envChunk = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
        'vec3 inv = 1.0 / (abs(reflectVec) + 1e-4) * sign(reflectVec + 1e-5); vec3 p = clamp(vRoom, uLo, uHi); vec3 far = max((uHi - p) * inv, (uLo - p) * inv); vec3 hitDir = p + reflectVec * min(min(far.x, far.y), far.z) - uMid; vec4 envMapColor = textureCubeUV( envMap, envMapRotation * normalize(hitDir), roughness ); envMapColor.rgb = mix(vec3(dot(envMapColor.rgb, vec3(0.3, 0.59, 0.11))), envMapColor.rgb, 0.72);');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vRoom; uniform vec3 uLo, uHi, uMid; uniform sampler2D uLight; uniform float uGain;
          vec3 lightTile(vec2 at, vec2 tile) { vec3 v = texture2D(uLight, (tile + clamp(at, 0.006, 0.994)) * 0.5).rgb; return v * v * uGain; }`)
        .replace('#include <envmap_physical_pars_fragment>', envChunk)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          vec3 face = inverseTransformDirection(normal, viewMatrix), part = face * face, at = (vRoom - uLo) / (uHi - uLo);
          vec3 traced = part.x * lightTile(at.zy, vec2(1.0)) + part.z * (face.z > 0.0 ? lightTile(at.xy, vec2(1.0, 0.0)) : lightTile(at.xy, vec2(0.0, 1.0))) + part.y * (face.y > 0.0 ? lightTile(at.xz, vec2(0.0)) : vec3(0.8));
          traced += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012;
          float level = dot(traced, vec3(0.3333)); traced = mix(vec3(level), traced, 0.4) * (1.35 / (1.0 + 0.35 * level)); // cameras balance for the lamps and roll off highlights
          reflectedLight.indirectDiffuse *= traced;
          reflectedLight.indirectSpecular *= mix(vec3(1.0), traced, 0.6 * smoothstep(0.04, 0.34, material.roughness));`);
    };
    material.customProgramCacheKey = () => 'cabin-room';
    return material;
  };

  const neutral = (() => { // soft lobby lighting; also the first bounce inside the cabin
    const room = new THREE.Scene(), add = (color, intensity, w, h, d, x, y, z, side) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ side: side ?? THREE.FrontSide })); m.material.color.set(color).multiplyScalar(intensity); m.position.set(x, y, z); room.add(m); };
    add('#b9b4ab', 0.62, 10, 6, 10, 0, 0, 0, THREE.BackSide); add('#ffffff', 5, 4, 0.1, 4, 0, 2.8, 0); add('#ffffff', 1.6, 0.1, 2.4, 4, -4.8, 0.4, 0); add('#e8eef5', 1.4, 0.1, 2.4, 4, 4.8, 0.4, 0);
    return pmrem.fromScene(room, 0.02).texture;
  })();
  scene.environment = neutral;

  let cabin = null, state = null, env = null, token = 0, dirty = false, raf = 0, ride = null, view = 'doors', glide = null, active = true, doorOpen = 0, size = null;
  const invalidate = () => { dirty = true; if (!raf && active) raf = requestAnimationFrame(tick); };

  async function build(config) {
    const look = resolveLook(config), S = cabinSize(config), { w, d, h, dw, dh } = S, group = new THREE.Group(), own = [], reflective = [];
    const walls = { back: new THREE.Group(), left: new THREE.Group(), right: new THREE.Group(), front: new THREE.Group() }, landing = new THREE.Group();
    group.add(...Object.values(walls), landing);
    const inside = m => { reflective.push(m); own.push(m); return boxed(m); }, plainMat = o => { const m = new THREE.MeshStandardMaterial(o); own.push(m); return m; };
    const outside = m => { own.push(m); return boxed(m, lobby); };
    const mesh = (parent, geometry, material, x = 0, y = 0, z = 0) => { own.push(geometry); const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; };
    const place = (parent, node, x, y, z, turn = 0) => { node.position.set(x, y, z); node.rotation.y = turn; parent.add(node); return node; };
    const plane = (a, b) => new THREE.PlaneGeometry(a, b), block = (a, b, c) => new THREE.BoxGeometry(a, b, c);
    const code = id => id.toLowerCase(), isCode = id => /^(fl|hm|mg)-/.test(id), copCode = code(look.cop || 'COP-01'), hallCode = code(look.hallButton || 'HB-01');
    const [ceilFile, trimFile, railFile, copFile, hallFile, floorMap, copMap, hallMap, landMap, light, lobbyLight, gain] = await Promise.all([
      parts.load(look.ceiling), parts.load('trims'), look.handrail ? parts.load(code(look.handrail)) : null, parts.load(copCode), parts.load(hallCode),
      isCode(look.floor) ? load(`floors/${look.floor}.webp`) : null, load(`panels/${copCode}.webp`), load(`panels/${hallCode}.webp`), load(`doors/${code(look.landingDoor || 'LD-STANDARD')}.webp`),
      load(`light/${look.ceiling}.webp`, true), load('light/lobby.webp', true), loadGains(),
    ]);

    const wallSkin = (W, H, part) => {
      const art = wallCanvas(look.wall, look.color, look.trim, W, H, part), map = fromCanvas(art.colour), surface = fromCanvas(art.surface, true), relief = fromCanvas(art.relief, true); own.push(map, surface, relief);
      return inside(new THREE.MeshPhysicalMaterial({ map, roughnessMap: surface, metalnessMap: surface, bumpMap: relief, bumpScale: 1.2, roughness: 1, metalness: 1, anisotropy: look.wall === 'walnut' ? 0 : 0.55 }));
    };
    // Surfaces for the Blender parts, by the names they carry. `at` decides which room lights them.
    const skins = at => {
      const made = {}, M = (color, metalness, roughness, extra = {}) => { const m = new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...extra }); return at === 'cabin' ? inside(m) : outside(m); };
      const lit = (color, k) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.set(color).multiplyScalar(k); own.push(m); return m; };
      const wood = tones => { const map = fromCanvas(woodCanvas(tones)); map.wrapS = map.wrapT = THREE.RepeatWrapping; own.push(map); return map; };
      const recipes = {
        satin: () => M('#cfcfce', 1, 0.38), steel: () => M('#d9dad9', 1, 0.2), satinbar: () => M('#ecebe8', 1, 0.36, { envMapIntensity: 1.5 }), chrome: () => M('#ececec', 1, 0.07), alu: () => M('#b4b6b8', 1, 0.4),
        white: () => M('#e9e7e2', 0, 0.5), reflector: () => M('#ffffff', 1, 0.16, { side: THREE.DoubleSide }), black: () => M('#0b0b0d', 0, 0.55, { side: THREE.DoubleSide }), graphite: () => M('#55565b', 1, 0.36), mirrordark: () => M('#8b8b92', 1, 0.1),
        gold: () => M('#e2c27e', 1, 0.26), golddark: () => M('#a07c42', 1, 0.3), navy: () => M('#26395e', 0.7, 0.32), bronze: () => M('#7d5a25', 1, 0.36), marble: () => M('#2b2826', 0.3, 0.12), brass: () => M('#e4ba68', 1, 0.18), rubber: () => M('#131415', 0, 0.62),
        wood: () => M('#ffffff', 0, 0.36, { map: wood(['#c2946a', '#8a5a36', '#dcb087']) }), timber: () => M('#ffffff', 0, 0.26, { map: wood(['#5f2513', '#371208', '#8a4526']) }),
        crystal: () => M('#f6fbff', 0, 0.04, { transparent: true, opacity: 0.34, envMapIntensity: 1.7 }), crystalcore: () => M('#ffffff', 0.4, 0.05, { transparent: true, opacity: 0.55 }),
        glow: () => lit('#fffdf8', 1.9), goldglow: () => lit('#eccb8c', 0.7), spot: () => lit('#fff3e0', 5), cut: () => M('#777777', 1, 0.4),
      };
      return name => (made[name] ||= (recipes[name] || recipes.satin)());
    };
    const panelSkins = (map, base) => { // operating panels keep their photographed artwork on modelled buttons
      const glow = k => ({ emissive: '#ffffff', emissiveMap: map, emissiveIntensity: k }), made = {};
      const recipes = { face: { metalness: 0.35, roughness: 0.36, ...glow(0.1) }, button: { metalness: 0.5, roughness: 0.24, ...glow(0.12) }, screen: { metalness: 0, roughness: 0.08, ...glow(0.75) }, blackglass: { metalness: 0, roughness: 0.05, ...glow(0.6) } };
      return name => (recipes[name] ? made[name] ||= base(new THREE.MeshPhysicalMaterial({ map, ...recipes[name] })) : base(new THREE.MeshStandardMaterial({ color: '#c9cac9', metalness: 1, roughness: 0.3 })));
    };
    const skin = skins('cabin'), hallSkinOf = skins('lobby');
    const shadeMap = fromCanvas(softShadow()); own.push(shadeMap);
    const shade = (parent, W, H, x, y, z, turn, opacity) => { const m = new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, opacity, depthWrite: false, toneMapped: false }); own.push(m); const p = mesh(parent, plane(W, H), m, x, y, z); p.rotation.y = turn; return p; };

    const sideSkin = wallSkin(d, h, 'side');
    mesh(walls.back, plane(w, h), wallSkin(w, h, 'back'), 0, h / 2, -d / 2);
    mesh(walls.left, plane(d, h), sideSkin, w / 2, h / 2, 0).rotation.y = -Math.PI / 2;
    mesh(walls.right, plane(d, h), sideSkin, -w / 2, h / 2, 0).rotation.y = Math.PI / 2;
    // Skirting, ceiling shadow line and rounded back corners.
    const slim = t => { if (t.name.startsWith('skirting')) t.scale.y = 0.62; return t; };
    for (const [name, y] of [['skirting', 0], ['cornice', h]]) {
      place(walls.back, slim(parts.trim(trimFile, name, 'x', w, skin)), -w / 2, y, -d / 2);
      place(walls.right, slim(parts.trim(trimFile, name, 'x', d, skin)), -w / 2, y, d / 2, Math.PI / 2); place(walls.left, slim(parts.trim(trimFile, name, 'x', d, skin)), w / 2, y, -d / 2, -Math.PI / 2);
    }
    for (const s of [-1, 1]) { const post = parts.trim(trimFile, 'corner', 'y', h, skin); post.scale.x = -s; place(walls.back, post, s * w / 2, 0, -d / 2); }

    // Front: two returns, a transom and the car doors behind them.
    const side = (w - dw) / 2, returnSkin = wallSkin(Math.max(side, 0.05), h, 'return'), front = d / 2, layout = doorLeaves(config, dw), tiers = 1 + Math.max(...layout.map(l => l.tier));
    const carSill = 0.03 + 0.03 * tiers, zw = front + carSill + 0.03 + 0.03 * tiers + 0.105; // landing wall face
    for (const s of [-1, 1]) { mesh(walls.front, plane(side, h), returnSkin, s * (dw / 2 + side / 2), h / 2, front).rotation.y = Math.PI; mesh(walls.front, block(0.004, dh, carSill), skin('graphite'), s * (dw / 2 + 0.002), dh / 2, front + 0.002 + carSill / 2); }
    mesh(walls.front, plane(dw + 0.002, h - dh), wallSkin(dw, Math.max(h - dh, 0.05), 'return'), 0, dh + (h - dh) / 2, front).rotation.y = Math.PI;
    mesh(walls.front, block(dw, 0.004, carSill), skin('graphite'), 0, dh + 0.002, front + 0.002 + carSill / 2);
    for (const s of [-1, 1]) if (side > 0.06) { const k = slim(parts.trim(trimFile, 'skirting', 'x', side, skin)); place(walls.front, k, s > 0 ? w / 2 : -dw / 2, 0, front, Math.PI); }
    place(walls.front, parts.trim(trimFile, 'cornice', 'x', w, skin), w / 2, h, front, Math.PI);

    const leaves = [], doorSkin = wallSkin(dw, dh, 'door'), landingSkin = outside(new THREE.MeshPhysicalMaterial({ map: landMap, metalness: 0.55, roughness: 0.36, envMapIntensity: 1.35 })), edge = skin('steel'), hallEdge = hallSkinOf('steel');
    const leafGeometry = (leaf, height, flip) => { // each leaf carries its own slice of the full door picture
      const g = plane(leaf.w - 0.003, height), uv = g.attributes.uv, a = (leaf.x0 - leaf.w / 2 + dw / 2) / dw, b = leaf.w / dw;
      for (let i = 0; i < uv.count; i++) uv.setX(i, flip ? a + (1 - uv.getX(i)) * b : a + uv.getX(i) * b); return g;
    };
    for (const leaf of layout) {
      const car = new THREE.Group(), hall = new THREE.Group(); car.position.set(leaf.x0, dh / 2, front + 0.034 + leaf.tier * 0.03); hall.position.set(leaf.x0, dh / 2, zw - 0.108 - leaf.tier * 0.03);
      mesh(car, leafGeometry(leaf, dh, true), doorSkin).rotation.y = Math.PI; mesh(car, block(leaf.w - 0.003, dh, 0.022), edge, 0, 0, 0.0115);
      mesh(hall, leafGeometry(leaf, dh, false), landingSkin); mesh(hall, block(leaf.w - 0.003, dh, 0.022), hallEdge, 0, 0, -0.0115);
      const meeting = Math.sign(leaf.travel || 1) * (leaf.w / 2 - 0.0005); // rubber on the closing edge
      for (const g of [car, hall]) { const seal = parts.trim(trimFile, 'seal', 'y', dh, skin); place(g, seal, -meeting, -dh / 2, g === car ? 0.003 : -0.003); }
      walls.front.add(car); landing.add(hall); leaves.push([leaf, car, hall]);
    }
    const sill = (at, depth, kind) => { const t = parts.trim(trimFile, 'sill', 'x', dw + 0.06, kind); t.scale.z = depth / 0.062; place(group, t, -(dw + 0.06) / 2, 0, at); };
    sill(front, carSill, skin); sill(front + carSill + 0.03, zw - 0.06 - (front + carSill + 0.03), hallSkinOf);
    mesh(group, block(dw + 0.1, 0.02, 0.06), skin('black'), 0, -0.05, front + carSill + 0.015);

    // Control panel: beside the door where it fits, otherwise on the side wall.
    const ch = 1.28, cw = (ch * copMap.image.width) / copMap.image.height, onReturn = side > cw + 0.05, cop = parts.copy(copFile, 'panel', panelSkins(copMap, inside)), copWall = onReturn ? walls.front : walls.right;
    const cx = onReturn ? -(dw / 2 + side / 2) : -w / 2, cz = onReturn ? front : front - 0.12 - cw / 2, turn = onReturn ? Math.PI : Math.PI / 2;
    place(copWall, cop, cx, 1.24, cz, turn); shade(copWall, cw + 0.07, ch + 0.07, onReturn ? cx : cx + 0.0015, 1.232, onReturn ? cz - 0.0015 : cz, turn, 0.5);

    // Ceiling, its canopy, and the floor.
    const top = parts.ceiling(ceilFile, { w, d }, skin); top.position.y = h; group.add(top);
    const canopy = plainMat({ color: look.wall === 'gold-ring' ? '#d9b66a' : '#c3c5c7', metalness: 0.9, roughness: 0.42, envMapIntensity: 1.5 });
    for (const s of [-1, 1]) { mesh(group, block(w + 0.05, 0.17, 0.02), canopy, 0, h + 0.085, s * (d / 2 + 0.012)); mesh(group, block(0.02, 0.17, d + 0.03), canopy, s * (w / 2 + 0.012), h + 0.085, 0); }
    mesh(group, block(w + 0.05, 0.01, d + 0.05), canopy, 0, h + 0.175, 0); mesh(group, block(w + 0.05, 0.05, d + 0.02), canopy, 0, -0.028, -0.02);
    const checker = look.floor === 'checker'; let fmap = floorMap;
    if (!fmap) { fmap = fromCanvas(paintedFloor(look.floor, w, d)); own.push(fmap); }
    else if (look.floor.startsWith('mg-')) { fmap = floorMap.clone(); fmap.wrapS = fmap.wrapT = THREE.MirroredRepeatWrapping; fmap.repeat.set(w / 0.6, d / 0.39); fmap.needsUpdate = true; own.push(fmap); }
    const floor = mesh(group, plane(w, d), inside(new THREE.MeshPhysicalMaterial({ map: fmap, metalness: checker ? 0.8 : 0, roughness: checker ? 0.45 : 0.2, clearcoat: checker ? 0 : 0.5, clearcoatRoughness: 0.08 }))); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    if (checker) for (const z of [-d * 0.3, d * 0.3]) for (let i = 0; i < 10; i++) mesh(group, block(w * 0.07, 0.05, 0.09), plainMat({ color: i % 2 ? '#1c1c1e' : '#e2b51c', roughness: 0.6 }), (i - 4.5) * w * 0.07, 0.025, z);

    if (railFile) {
      const y = 0.9, end = HANDRAILS[look.handrail], tall = look.handrail === 'HR-06' || look.handrail === 'HR-20' ? 0.26 : 0.17, short = d - (onReturn ? 0.3 : 0.55), z = onReturn ? 0 : -0.125;
      const hang = (wall, length, x, zz, t) => { const g = parts.rail(railFile, length, end, skin); g.traverse(o => { o.castShadow = true; }); place(wall, g, x, y, zz, t); const n = [Math.sin(t) * 0.002, Math.cos(t) * 0.002]; shade(wall, length + 0.12, tall, x + n[0], y - 0.05, zz + n[1], t, 0.2); };
      hang(walls.back, w - 0.24, 0, -d / 2, 0); hang(walls.left, d - 0.3, w / 2, 0, -Math.PI / 2); hang(walls.right, short, -w / 2, z, Math.PI / 2);
    }

    // Landing: wall, door surround, hall button, floor sign, corridor.
    const wallPaint = outside(new THREE.MeshStandardMaterial({ color: '#fbf8f1', roughness: 0.9 })), LW = Math.max(w, dw) + 2.4, LH = 2.9, outer = (LW - dw) / 2;
    for (const s of [-1, 1]) {
      mesh(landing, plane(outer, LH), wallPaint, s * (dw / 2 + outer / 2), LH / 2, zw);
      const jamb = parts.trim(trimFile, 'jamb', 'y', dh + 0.06, hallSkinOf); jamb.scale.x = s; place(landing, jamb, s * dw / 2, 0, zw); shade(landing, 0.2, dh + 0.1, s * (dw / 2 + 0.06), dh / 2, zw + 0.0015, 0, 0.32);
    }
    mesh(landing, plane(dw + 0.006, LH - dh), wallPaint, 0, dh + (LH - dh) / 2, zw); place(landing, parts.trim(trimFile, 'head', 'x', dw, hallSkinOf), -dw / 2, dh, zw);
    const pocket = plainMat({ color: '#141416', roughness: 0.9, envMapIntensity: 0.2 }), pz = zw - 0.125 - 0.03 * tiers; // unlit shaft behind the frame
    for (const s of [-1, 1]) mesh(landing, plane(0.5, dh + 0.5), pocket, s * (dw / 2 + 0.25), (dh + 0.5) / 2, pz); mesh(landing, plane(dw, 0.5), pocket, 0, dh + 0.25, pz);
    const lobbyMap = fromCanvas(paintedFloor('stone', 4, 4)); lobbyMap.wrapS = lobbyMap.wrapT = THREE.RepeatWrapping; lobbyMap.repeat.set(3, 2); own.push(lobbyMap);
    const depth = 3.4, ground = mesh(landing, plane(LW, depth + 0.06), outside(new THREE.MeshPhysicalMaterial({ map: lobbyMap, color: '#b3b2b0', roughness: 0.26, clearcoat: 0.4, clearcoatRoughness: 0.12 })), 0, -0.002, zw + depth / 2 - 0.03); ground.rotation.x = -Math.PI / 2;
    mesh(landing, plane(LW, LH), outside(new THREE.MeshStandardMaterial({ color: '#d9d3c7', roughness: 0.95 })), 0, LH / 2, zw + depth).rotation.y = Math.PI;
    for (const s of [-1, 1]) { const m = mesh(landing, plane(depth, LH), wallPaint, s * LW / 2, LH / 2, zw + depth / 2); m.rotation.y = -s * Math.PI / 2; }
    const roof = mesh(landing, plane(LW, depth), plainMat({ color: '#f4f2ee', roughness: 0.95, emissive: '#ffffff', emissiveIntensity: 0.25 }), 0, LH, zw + depth / 2); roof.rotation.x = Math.PI / 2;
    const hh = look.hallButton === 'HB-02' ? 0.3 : 0.34, hw = (hh * hallMap.image.width) / hallMap.image.height, bx = dw / 2 + 0.32;
    place(landing, parts.copy(hallFile, 'panel', panelSkins(hallMap, outside)), bx, 1.15, zw); shade(landing, hw + 0.05, hh + 0.05, bx, 1.144, zw + 0.0015, 0, 0.5);
    const signCanvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), signMap = fromCanvas(signCanvas); own.push(signMap);
    const signMat = plainMat({ map: signMap, transparent: true, roughness: 0.8 });
    mesh(landing, plane(0.62, 0.62), signMat, 0, 1.62, zw + depth - 0.01).rotation.y = Math.PI; mesh(landing, plane(0.3, 0.3), signMat, bx, 1.78, zw + 0.006);
    const sign = n => { const k = signCanvas.getContext('2d'); k.clearRect(0, 0, 256, 256); k.fillStyle = '#26282b'; k.font = '600 210px system-ui, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(String(n), 128, 138); signMap.needsUpdate = true; };

    // Seen from inside, the corridor may show only through the doorway: this frame hides the rest without drawing itself.
    const mask = new THREE.Group(), blind = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); own.push(blind); group.add(mask);
    for (const s of [-1, 1]) { mesh(mask, plane(8, 20), blind, s * (w / 2 + 4.03), 0, front + 0.024); mesh(mask, plane(w + 0.06, 8), blind, 0, s > 0 ? h + 4.02 : -4.02, front + 0.024); }
    for (const m of mask.children) m.renderOrder = -1;

    const lamp = new THREE.SpotLight('#ffffff', 1.5, 0, 1.25, 1, 1.4); lamp.position.set(0, h - 0.04, 0); lamp.target.position.set(0, 0, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.radius = 5; lamp.shadow.bias = -0.0015; lamp.shadow.camera.near = 0.1; lamp.shadow.camera.far = h + 0.2;
    group.add(lamp, lamp.target);
    for (const g of [walls.back, walls.left, walls.right]) g.children[0].receiveShadow = true;
    return { group, walls, landing, mask, leaves, own, reflective, look, sign, config, S, zw, light: [light, gain[look.ceiling]], lobbyLight: [lobbyLight, gain.lobby], lobbySize: { LW, LH, depth } };
  }

  const setDoor = open => { doorOpen = open; for (const [leaf, car, hall] of cabin?.leaves || []) car.position.x = hall.position.x = leaf.x0 + leaf.travel * open; };
  const showSides = all => {
    if (!cabin) return; const { w, d } = cabin.S, p = camera.position, outside = view === 'landing';
    cabin.walls.back.visible = all || p.z > -d / 2; cabin.walls.left.visible = all || p.x < w / 2; cabin.walls.right.visible = all || p.x > -w / 2;
    cabin.walls.front.visible = all || outside || p.z < d / 2; cabin.landing.visible = !all && (outside || (p.z < d / 2 && doorOpen > 0.001));
    cabin.mask.visible = cabin.landing.visible && !outside;
  };
  const capture = () => { // three passes, so metal reflects metal reflecting metal; always from neutral, so nothing of the previous cabin stays behind
    const started = performance.now();
    const { h } = cabin.S, middle = new THREE.Vector3(0, h * 0.5, 0), keep = doorOpen; setDoor(0); showSides(true);
    renderer.shadowMap.needsUpdate = true;
    let seen = neutral; const spent = [env];
    for (const [target, filter] of [[bounce, softener], [bounce, softener], [cube, pmrem]]) { // the early bounces need less detail
      for (const m of cabin.reflective) m.envMap = seen;
      const probe = new THREE.CubeCamera(0.02, 20, target); probe.position.copy(middle); probe.update(renderer, scene); env = filter.fromCubemap(target.texture); seen = env.texture; spent.push(env);
    }
    for (const m of cabin.reflective) m.envMap = seen;
    for (const o of spent) if (o !== env) o?.dispose();
    // Expose like a camera: meter the four walls and settle them at the same mid-grey in every cabin.
    const eye = new THREE.CubeCamera(0.02, 20, meter), pixels = new Uint8Array(32 * 32 * 4); let sum = 0, count = 0; eye.position.copy(middle); eye.update(renderer, scene);
    for (const face of [0, 1, 4, 5]) { renderer.readRenderTargetPixels(meter, 0, 0, 32, 32, pixels, face); for (let i = 0; i < pixels.length; i += 4) { sum += Math.log(0.004 + (pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11) / 255); count++; } }
    const mean = Math.exp(sum / count); indoor = mean > 0.005 ? Math.min(4, Math.max(0.45, 0.86 * (0.41 / mean) ** 0.85)) : 0.86; setDoor(keep);
    if (performance.now() - started > 1500) renderer.setPixelRatio(1); // reading the meter waited for the GPU, so this is the true cost
  };

  const pose = name => {
    const { w, d, h } = cabin.S, aspect = camera.aspect, t = Math.tan((camera.fov * Math.PI) / 360), fit = (W, H) => Math.max(H / (2 * t), W / (2 * t * aspect));
    if (name === 'back') return [[0, 1.42, d / 2 + fit(w * 0.86, h * 0.86)], [0, h * 0.49, 0]];
    if (name === 'corner') { const r = fit(Math.hypot(w, d) * 1.16, h * 1.72); return [[0.62 * r, 1.0, -0.86 * r], [0, h * 0.5, 0]]; }
    if (name === 'floor') { const k = fit(w * 1.12, h * 0.95); return [[w * 0.12, h * 0.9, -d / 2 - k * 0.72], [0, h * 0.2, d * 0.02]]; }
    if (name === 'landing') return [[0.12, 1.35, cabin.zw + Math.min(3.2, fit(cabin.S.dw + 0.95, cabin.S.dh + 0.85))], [0.1, 1.0, cabin.zw]];
    return [[0, 1.42, -d / 2 - fit(w * 0.86, h * 0.86)], [0, h * 0.49, 0]];
  };
  const limit = () => { const far = camera.position.distanceTo(controls.target); controls.minDistance = Math.min(0.9, far); controls.maxDistance = far * 1.5; controls.minAzimuthAngle = view === 'landing' ? -0.9 : -Infinity; controls.maxAzimuthAngle = view === 'landing' ? 0.9 : Infinity; };
  const exposure = name => (name === 'landing' ? OUTSIDE : indoor);
  function setView(name, animate = true) {
    view = name; if (!cabin) return; const [p, q] = pose(name).map(v => new THREE.Vector3(...v)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    Object.assign(controls, { minDistance: 0, maxDistance: Infinity, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity });
    if (name === 'landing' && !ride) setDoor(0);
    if (animate && !calm) glide = { light: renderer.toneMappingExposure, from: camera.position.clone(), look: controls.target.clone(), p, q, start: performance.now() };
    else { renderer.toneMappingExposure = exposure(name); camera.position.copy(p); controls.target.copy(q); controls.update(); limit(); }
    invalidate();
  }
  function tick(now) {
    raf = 0; if (!active || !cabin) return;
    if (glide) { const u = Math.min(1, (now - glide.start) / 750), e = u * u * (3 - 2 * u); camera.position.lerpVectors(glide.from, glide.p, e); controls.target.lerpVectors(glide.look, glide.q, e); renderer.toneMappingExposure = glide.light + (exposure(view) - glide.light) * e; if (u === 1) { glide = null; limit(); } dirty = true; }
    if (ride) {
      const s = ride.plan.at((now - ride.start) / 1000); setDoor(s.door); if (s.door === 0) cabin.sign(ride.plan.to + 1); onFrame?.({ ...s, plan: ride.plan });
      if (s.done) { const { resolve } = ride; ride = null; resolve(); } dirty = true;
    }
    if (controls.update()) dirty = true;
    if (dirty) { dirty = false; showSides(false); renderer.render(scene, camera); if (!raf) raf = requestAnimationFrame(tick); }
  }
  controls.addEventListener('change', invalidate); controls.addEventListener('start', () => { if (glide) renderer.toneMappingExposure = exposure(view); glide = null; });
  const resize = () => { const r = host.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; const first = !size || Math.abs(size - r.width / r.height) > 0.02; renderer.setSize(r.width, r.height, false); camera.aspect = size = r.width / r.height; camera.updateProjectionMatrix(); if (first && cabin && !ride) setView(view, false); if (cabin) { showSides(false); renderer.render(scene, camera); } };
  const observer = new ResizeObserver(resize); observer.observe(host);
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); host.dispatchEvent(new CustomEvent('studio-lost')); });

  return {
    canvas, get ready() { return !!cabin; }, get view() { return view; }, get riding() { return !!ride; },
    async update(config) {
      const key = JSON.stringify([resolveLook(config), cabinSize(config), config.doorType, config.doorPanels]); if (key === state) return true;
      const mine = ++token, next = await build(config);
      if (mine !== token) { for (const o of next.own) o.dispose(); return false; }
      const fresh = !cabin, resized = cabin && JSON.stringify(cabin.S) !== JSON.stringify(next.S), old = cabin; state = key;
      if (old) { scene.remove(old.group); for (const o of old.own) o.dispose(); }
      cabin = next; scene.add(cabin.group); cabin.sign(1);
      const { w, d, h } = cabin.S; box.uLo.value.set(-w / 2, 0, -d / 2); box.uHi.value.set(w / 2, h, d / 2); box.uMid.value.set(0, h * 0.5, 0);
      const { LW, LH, depth } = cabin.lobbySize, { zw } = cabin; lobby.uLo.value.set(-LW / 2, 0, zw); lobby.uHi.value.set(LW / 2, LH, zw + depth); lobby.uMid.value.set(0, LH / 2, zw + depth / 2);
      for (const [r, [map, gain]] of [[box, cabin.light], [lobby, cabin.lobbyLight]]) { r.uLight.value = map; r.uGain.value = gain; }
      capture(); resize(); if (fresh || resized) setView(view, false); else if (!glide) renderer.toneMappingExposure = exposure(view); invalidate(); return true;
    },
    setView, setActive(on) { active = on; if (on) invalidate(); },
    ride(config, from, to) { if (!cabin || ride) return Promise.resolve(); cabin.sign(from + 1); setDoor(1); return new Promise(resolve => { ride = { plan: planRide(config, from, to), start: performance.now(), resolve }; invalidate(); }); },
    closeDoors() { setDoor(0); invalidate(); },
    dispose() { observer.disconnect(); cancelAnimationFrame(raf); for (const o of cabin?.own || []) o.dispose(); env?.dispose(); cube.dispose(); bounce.dispose(); meter.dispose(); pmrem.dispose(); softener.dispose(); renderer.dispose(); canvas.remove(); },
  };
}

// Photo-style 3D cabin, built at the quoted size. Renders only when something changes.
import { HANDRAILS, cabinSize, doorLeaves, planRide, resolveLook } from './cabin-studio-data.mjs';

const BASE = new URL('./studio/', import.meta.url).href;
const PX = 420; // painted wall resolution, pixels per metre

/** Paints one wall face: colour, plus roughness (g) and metalness (b). Units are metres. */
function wallCanvas(style, color, trim, W, H, part) {
  const make = () => Object.assign(document.createElement('canvas'), { width: Math.max(8, Math.round(W * PX)), height: Math.max(8, Math.round(H * PX)) });
  const colour = make(), surface = make(), c = colour.getContext('2d'), s = surface.getContext('2d');
  for (const k of [c, s]) k.scale(colour.width / W, colour.height / H);
  const orm = (r, m) => `rgb(0,${Math.round(r * 255)},${Math.round(m * 255)})`;
  const rect = (x, y, w, h, fill, r = 0.34, m = 1) => { if (fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); } s.fillStyle = orm(r, m); s.fillRect(x, y, w, h); };
  const seam = x => { c.fillStyle = 'rgba(20,20,22,.72)'; c.fillRect(x - 0.0018, 0, 0.0036, H); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 0.0018, 0, 0.0016, H); };
  let seed = Math.round(W * 1000) + style.length * 97;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const hairline = (amount = 0.07) => {
    const step = 1 / PX;
    for (let x = 0; x < W; x += step) {
      const v = random(); c.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * amount})` : `rgba(0,0,0,${(0.5 - v) * amount})`; c.fillRect(x, 0, step, H);
      s.fillStyle = v > 0.5 ? `rgba(0,255,255,${(v - 0.5) * 0.05})` : `rgba(0,0,255,${(0.5 - v) * 0.06})`; s.fillRect(x, 0, step, H);
    }
  };
  const panels = n => { for (let i = 1; i < n; i++) seam((W * i) / n); };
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
  if (plain) { hairline(); return { colour, surface }; }
  if (style === 'panels') { hairline(); if (!door) panels(count); }
  else if (style === 'satin') { rect(0, 0, W, H, color, 0.5, 0.75); hairline(0.03); if (!door) panels(2); }
  else if (style === 'acrylic') {
    hairline(); if (!door) { rect(W * 0.27, 0, W * 0.46, H, '#d4d6d6', 0.09); for (const x of [0.3, 0.66]) rect(W * x, 0, W * 0.045, H, '#f3f5f4', 0.55, 0.1); seam(W * 0.27); seam(W * 0.73); }
  } else if (style === 'gold-ring') {
    rect(0, 0, W, H, color, 0.3); hairline(0.09); if (!door) { rect(W * 0.24, 0, W * 0.52, H, '#dcb468', 0.14); seam(W * 0.24); seam(W * 0.76); }
    flower(W / 2, H * 0.36, Math.min(W * (door ? 0.36 : 0.19), 0.3), false);
  } else if (style === 'rosette') {
    hairline(); if (!door) { rect(W * 0.2, 0, W * 0.6, H, '#e2e1db', 0.05); for (const x of [0.29, 0.42, 0.55, 0.67]) rect(W * x, 0, W * 0.04, H, '#efeee8', 0.5, 0.8); seam(W * 0.2); seam(W * 0.8); flower(W / 2, H * 0.32, Math.min(W * 0.18, 0.27), true); }
  } else if (style === 'walnut') {
    if (door) hairline(); else {
      const n = Math.max(4, Math.round(W / 0.24));
      for (let i = 0; i < n; i++) {
        const x = (W * i) / n, mirror = n > 4 && (i === Math.floor(n / 2));
        if (mirror) { rect(x, 0, W / n, H, '#dcdcd8', 0.05); seam(x); seam(x + W / n); continue; }
        rect(x, 0, W / n, H, ['#b27448', '#ba7c4e', '#aa6c42'][i % 3], 0.36, 0);
        for (let g = 0; g < 70; g++) { const gx = x + random() * (W / n), a = random(); c.strokeStyle = `rgba(${a > 0.5 ? '92,46,22' : '214,150,104'},${0.08 + random() * 0.2})`; c.lineWidth = 0.0012 + random() * 0.003; c.beginPath(); c.moveTo(gx, 0); c.bezierCurveTo(gx + (random() - 0.5) * 0.03, H * 0.3, gx + (random() - 0.5) * 0.03, H * 0.7, gx + (random() - 0.5) * 0.012, H); c.stroke(); }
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
    for (let x = w / 2; x < W; x += w) rect(x, 0, w * 0.5, H, style === 'ribs' ? '#f2f3f3' : '#8f8c83', style === 'ribs' ? 0.55 : 0.1, style === 'ribs' ? 0.7 : 1);
    if (style === 'lines') for (let x = 0.02; x < W; x += w / 5) etch(k => { k.moveTo(x, 0); k.lineTo(x, H); }, 0.0022);
  } else if (style === 'broken') {
    rect(0, 0, W, H, '#8d8f92', 0.14); hairline(0.05); const row = 0.05;
    for (let i = 0, y = 0.03; y < H; i++, y += row) { const wave = 0.17 + 0.1 * Math.sin(i * 0.36) + 0.05 * Math.sin(i * 1.9); for (const [x, w] of [[0, wave], [0.5 - wave * 0.55, wave * 0.85], [1 - wave, wave]]) if (!(door && x > 0 && x < 0.6)) rect(W * x, y, W * w, row * 0.42, '#f4f5f4', 0.6, 0.55); }
  } else if (style === 'waves') {
    hairline(0.05); for (let x = 0.01; x < W; x += 0.028) etch(k => { k.moveTo(x, 0); for (let y = 0; y <= H; y += 0.06) k.lineTo(x + Math.sin(y * 5 + x * 9) * 0.008, y); }, 0.0016);
    for (const y of [0.43, 0.47, 0.51]) { const g = c.createLinearGradient(0, H * y, 0, H * (y + 0.03)); g.addColorStop(0, '#6d6f71'); g.addColorStop(0.4, '#ffffff'); g.addColorStop(1, '#8c8e90'); c.fillStyle = g; c.fillRect(0, H * y, W, H * 0.03); }
  } else if (style === 'plates') { rect(0, 0, W, H, color, 0.44, 0.9); hairline(0.06); if (!door) panels(Math.max(2, Math.round(W / 0.9))); }
  return { colour, surface };
}

/** Ceilings and floors that belong to a collection photo but have no catalogue code. */
function paintedPlane(name, W, D) {
  const size = 1024, make = () => Object.assign(document.createElement('canvas'), { width: size, height: size });
  const colour = make(), light = make(), c = colour.getContext('2d'), l = light.getContext('2d');
  const speckle = (n, tones) => { for (let i = 0; i < n; i++) { c.fillStyle = tones[i % tones.length]; const r = 1 + Math.random() * 3; c.fillRect(Math.random() * size, Math.random() * size, r, r); } };
  l.fillStyle = '#000'; l.fillRect(0, 0, size, size);
  const lamp = (x, y, w, h, r = 0) => { for (const k of [c, l]) { k.fillStyle = '#fff'; k.beginPath(); k.roundRect(x * size, y * size, w * size, h * size, r * size); k.fill(); } };
  const spot = (x, y, r = 0.022) => { for (const k of [c, l]) { k.fillStyle = '#fff'; k.beginPath(); k.ellipse(x * size, y * size, r * size / Math.max(0.6, W / D), r * size, 0, 0, 7); k.fill(); } };
  if (name === 'stone') { c.fillStyle = '#cfcbc3'; c.fillRect(0, 0, size, size); speckle(26000, ['rgba(255,255,255,.16)', 'rgba(120,112,100,.10)', 'rgba(170,160,146,.14)', 'rgba(90,86,80,.06)']); }
  else if (name === 'granite-frame') {
    c.fillStyle = '#a9a9a8'; c.fillRect(0, 0, size, size); speckle(42000, ['rgba(255,255,255,.4)', 'rgba(40,40,42,.32)', 'rgba(90,90,92,.4)']);
    c.fillStyle = '#16211b'; for (const [a, b, w, h] of [[0.1, 0.1, 0.8, 0.055], [0.1, 0.845, 0.8, 0.055], [0.1, 0.1, 0.055, 0.8], [0.845, 0.1, 0.055, 0.8], [0, 0, 0.1, 0.1], [0.9, 0, 0.1, 0.1], [0, 0.9, 0.1, 0.1], [0.9, 0.9, 0.1, 0.1]]) c.fillRect(a * size, b * size, w * size, h * size);
  } else if (name === 'checker') {
    c.fillStyle = '#9ea1a4'; c.fillRect(0, 0, size, size); const nx = Math.round(W / 0.045), ny = Math.round(D / 0.045), sx = size / nx, sy = size / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { c.save(); c.translate((i + 0.5) * sx, (j + 0.5) * sy); c.rotate((i + j) % 2 ? 0.785 : -0.785); c.fillStyle = 'rgba(232,234,236,.75)'; c.beginPath(); c.ellipse(0, 0, sx * 0.44, sx * 0.13, 0, 0, 7); c.fill(); c.restore(); }
  } else {
    c.fillStyle = name === 'arch' ? '#74401f' : name === 'square' ? '#e4e3df' : name === 'cargo' ? '#8b8e92' : '#c3c3c1'; c.fillRect(0, 0, size, size);
    if (name === 'panel') { lamp(0.2, 0.2, 0.6, 0.6); for (const x of [0.08, 0.92]) for (const y of [0.09, 0.91]) spot(x, y); }
    if (name === 'square') { lamp(0.32, 0.3, 0.36, 0.4, 0.04); for (const x of [0.09, 0.91]) for (const y of [0.12, 0.88]) spot(x, y); c.fillStyle = '#4c4c4a'; for (const x of [0.13, 0.85]) for (let i = 0; i < 4; i++) c.fillRect((x + i * 0.007) * size, 0.42 * size, 3, 0.16 * size); }
    if (name === 'arch') { lamp(0.13, 0.08, 0.74, 0.84, 0.05); c.strokeStyle = 'rgba(190,176,158,.8)'; c.lineWidth = 7; for (const y of [0.3, 0.7]) { c.beginPath(); c.moveTo(0.13 * size, y * size); c.quadraticCurveTo(size / 2, (y + 0.05) * size, 0.87 * size, y * size); c.stroke(); } }
    if (name === 'slats') { for (let i = 0; i < 5; i++) { const y = (0.26 + i * 0.12) * size; for (const k of [c, l]) { k.fillStyle = '#fff'; k.beginPath(); k.moveTo(0.24 * size, y); k.quadraticCurveTo(size / 2, y - 26, 0.76 * size, y); k.quadraticCurveTo(size / 2, y + 26, 0.24 * size, y); k.fill(); } } for (const x of [0.1, 0.9]) for (const y of [0.12, 0.5, 0.88]) lamp(x - 0.04, y - 0.02, 0.08, 0.04, 0.01); }
    if (name === 'cargo') { for (const x of [0.12, 0.68]) for (const y of [0.16, 0.66]) lamp(x, y, 0.2, 0.18); c.strokeStyle = 'rgba(40,42,46,.55)'; c.lineWidth = 3; for (const x of [0.5]) { c.beginPath(); c.moveTo(x * size, 0); c.lineTo(x * size, size); c.stroke(); } }
  }
  return { colour, light };
}

export function createCabinStudio(THREE, OrbitControls, host, { onFrame } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.86;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement; canvas.className = 'studio-canvas'; canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img'); host.append(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.05, 40);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.09, minPolarAngle: 0.7, maxPolarAngle: 2.05, rotateSpeed: 0.55 });
  const pmrem = new THREE.PMREMGenerator(renderer), cube = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const box = { uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() } };
  const textures = new Map(), loader = new THREE.TextureLoader();
  const load = (path, data = false) => {
    if (!textures.has(path)) textures.set(path, loader.loadAsync(BASE + path).then(t => { t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; return t; }).catch(error => { textures.delete(path); throw error; }));
    return textures.get(path);
  };
  const fromCanvas = (source, data = false) => { const t = new THREE.CanvasTexture(source); t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

  // Reflections are corrected for the cabin's box shape, and corners get soft contact shade.
  const boxed = material => {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, box);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      const envChunk = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
        'vec3 inv = 1.0 / (abs(reflectVec) + 1e-4) * sign(reflectVec + 1e-5); vec3 p = clamp(vRoom, uLo, uHi); vec3 far = max((uHi - p) * inv, (uLo - p) * inv); vec3 hitDir = p + reflectVec * min(min(far.x, far.y), far.z) - uMid; vec4 envMapColor = textureCubeUV( envMap, envMapRotation * normalize(hitDir), roughness );');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom; uniform vec3 uLo, uHi, uMid;')
        .replace('#include <envmap_physical_pars_fragment>', envChunk)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          vec3 face = abs(inverseTransformDirection(normal, viewMatrix)), lo = smoothstep(vec3(0.0), vec3(0.5), vRoom - uLo), hi = smoothstep(vec3(0.0), vec3(0.5), uHi - vRoom);
          vec3 shade = mix(vec3(0.62), vec3(1.0), lo * mix(hi, vec3(1.0), vec3(0.0, 0.6, 0.0))); shade = mix(shade, vec3(1.0), face * face); float contact = shade.x * shade.y * shade.z;
          reflectedLight.indirectDiffuse *= contact; reflectedLight.directDiffuse *= mix(1.0, contact, 0.6); reflectedLight.indirectSpecular *= mix(1.0, contact, 0.6);`);
    };
    material.customProgramCacheKey = () => 'cabin-box';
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
    const metal = (color, roughness = 0.24, extra = {}) => inside(new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, ...extra }));
    const mesh = (parent, geometry, material, x = 0, y = 0, z = 0) => { own.push(geometry); const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; };
    const plane = (a, b) => new THREE.PlaneGeometry(a, b), block = (a, b, c) => new THREE.BoxGeometry(a, b, c);
    const code = id => id.toLowerCase(), isCode = id => /^(cd|fl|hm|mg)-/.test(id);
    const handrail = HANDRAILS[look.handrail];
    const [ceilMap, ceilLight, floorMap, copMap, hallMap, landMap] = await Promise.all([
      isCode(look.ceiling) ? load(`ceilings/${look.ceiling}.webp`) : null, isCode(look.ceiling) ? load(`ceilings/${look.ceiling}-light.webp`, true) : null,
      isCode(look.floor) ? load(`floors/${look.floor}.webp`) : null, load(`panels/${code(look.cop || 'COP-01')}.webp`), load(`panels/${code(look.hallButton || 'HB-01')}.webp`), load(`doors/${code(look.landingDoor || 'LD-STANDARD')}.webp`),
    ]);

    const wallSkin = (W, H, part) => {
      const art = wallCanvas(look.wall, look.color, look.trim, W, H, part), map = fromCanvas(art.colour), surface = fromCanvas(art.surface, true); own.push(map, surface);
      return inside(new THREE.MeshPhysicalMaterial({ map, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1, anisotropy: look.wall === 'walnut' ? 0 : 0.55 }));
    };
    const sideSkin = wallSkin(d, h, 'side'), trim = metal(look.trim, 0.3), dark = metal('#3b3c3f', 0.4);
    mesh(walls.back, plane(w, h), wallSkin(w, h, 'back'), 0, h / 2, -d / 2);
    mesh(walls.left, plane(d, h), sideSkin, w / 2, h / 2, 0).rotation.y = -Math.PI / 2;
    mesh(walls.right, plane(d, h), sideSkin, -w / 2, h / 2, 0).rotation.y = Math.PI / 2;
    // Kick plates.
    mesh(walls.back, block(w, 0.09, 0.012), dark, 0, 0.045, -d / 2 + 0.006);
    mesh(walls.left, block(0.012, 0.09, d), dark, w / 2 - 0.006, 0.045, 0); mesh(walls.right, block(0.012, 0.09, d), dark, -w / 2 + 0.006, 0.045, 0);

    // Front: two returns, a transom and the car doors behind them.
    const side = (w - dw) / 2, returnSkin = wallSkin(Math.max(side, 0.05), h, 'return'), front = d / 2;
    for (const s of [-1, 1]) mesh(walls.front, plane(side, h), returnSkin, s * (dw / 2 + side / 2), h / 2, front).rotation.y = Math.PI;
    mesh(walls.front, plane(dw, h - dh), wallSkin(dw, Math.max(h - dh, 0.05), 'return'), 0, dh + (h - dh) / 2, front).rotation.y = Math.PI;
    for (const s of [-1, 1]) mesh(walls.front, block(0.012, dh, 0.045), trim, s * (dw / 2 + 0.005), dh / 2, front + 0.0245);
    mesh(walls.front, block(dw, 0.012, 0.045), trim, 0, dh + 0.005, front + 0.0245);
    const leaves = [], doorSkin = wallSkin(dw, dh, 'door'), layout = doorLeaves(config, dw);
    const landingSkin = plainMat({ map: landMap, metalness: 0.42, roughness: 0.42, envMapIntensity: 1.7 }), z0 = front + 0.05, zLanding = front + 0.05 + 0.035 * Math.max(1, layout.length) + 0.09;
    const leafGeometry = (leaf, height, flip) => { // each leaf carries its own slice of the full door picture
      const g = plane(leaf.w - 0.003, height), uv = g.attributes.uv, a = (leaf.x0 - leaf.w / 2 + dw / 2) / dw, b = leaf.w / dw;
      for (let i = 0; i < uv.count; i++) uv.setX(i, flip ? a + (1 - uv.getX(i)) * b : a + uv.getX(i) * b); return g;
    };
    for (const leaf of layout) {
      const car = mesh(walls.front, leafGeometry(leaf, dh, true), doorSkin, leaf.x0, dh / 2, z0 + leaf.tier * 0.03); car.rotation.y = Math.PI;
      const hall = mesh(landing, leafGeometry(leaf, dh, false), landingSkin, leaf.x0, dh / 2, zLanding - 0.02 - leaf.tier * 0.02);
      const back = mesh(landing, plane(leaf.w, dh), plainMat({ color: '#8b8d90', metalness: 0.7, roughness: 0.5 }), leaf.x0, dh / 2, hall.position.z - 0.004); back.rotation.y = Math.PI;
      leaves.push([leaf, car, hall, back]);
    }
    mesh(group, block(dw + 0.1, 0.02, zLanding - front), plainMat({ color: '#a9abad', metalness: 1, roughness: 0.38 }), 0, -0.01, (front + zLanding) / 2);

    // Control panel: beside the door where it fits, otherwise on the side wall.
    const ch = 1.28, cw = (ch * copMap.image.width) / copMap.image.height, onReturn = side > cw + 0.05;
    const cop = new THREE.Group(); mesh(cop, block(cw, ch, 0.014), trim, 0, 0, 0.007);
    mesh(cop, plane(cw - 0.004, ch - 0.004), inside(new THREE.MeshStandardMaterial({ map: copMap, metalness: 0.15, roughness: 0.4, emissive: '#ffffff', emissiveMap: copMap, emissiveIntensity: 0.12 })), 0, 0, 0.0146);
    cop.position.set(onReturn ? -(dw / 2 + side / 2) : -w / 2, 1.24, onReturn ? front : front - 0.12 - cw / 2); cop.rotation.y = onReturn ? Math.PI : Math.PI / 2;
    (onReturn ? walls.front : walls.right).add(cop);

    // Ceiling and floor.
    const painted = name => { const art = paintedPlane(name, w, d), out = { map: fromCanvas(art.colour), light: fromCanvas(art.light, true) }; own.push(out.map, out.light); return out; };
    const c = ceilMap ? { map: ceilMap, light: ceilLight } : painted(look.ceiling), warm = ['arch', 'cd-010', 'cd-019'].includes(look.ceiling) || look.ceilingTint;
    const ceiling = mesh(group, plane(w, d), inside(new THREE.MeshStandardMaterial({ map: c.map, color: look.ceilingTint || '#ffffff', metalness: 0.35, roughness: 0.4, emissive: warm ? '#fff0d8' : '#ffffff', emissiveMap: c.light, emissiveIntensity: 2.7 })), 0, h, 0); ceiling.rotation.x = Math.PI / 2;
    let fmap = floorMap, plate = look.floor === 'checker';
    if (!fmap) fmap = painted(look.floor).map;
    else if (look.floor.startsWith('mg-')) { fmap = floorMap.clone(); fmap.wrapS = fmap.wrapT = THREE.MirroredRepeatWrapping; fmap.repeat.set(w / 0.6, d / 0.39); fmap.needsUpdate = true; own.push(fmap); }
    const floor = mesh(group, plane(w, d), inside(new THREE.MeshStandardMaterial({ map: fmap, metalness: plate ? 0.8 : 0, roughness: plate ? 0.45 : 0.16 })), 0, 0, 0); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    if (plate) for (const z of [-d * 0.3, d * 0.3]) for (let i = 0; i < 10; i++) mesh(group, block(w * 0.07, 0.05, 0.09), plainMat({ color: i % 2 ? '#1c1c1e' : '#e2b51c', roughness: 0.6 }), (i - 4.5) * w * 0.07, 0.025, z);
    const shell = plainMat({ color: look.wall === 'gold-ring' ? '#b98a35' : '#a4a6a8', metalness: 0.85, roughness: 0.35 });
    mesh(group, block(w + 0.05, 0.05, d + 0.05), shell, 0, -0.028, 0); mesh(group, block(w + 0.05, 0.11, d + 0.05), shell, 0, h + 0.058, 0);

    if (handrail) {
      const kinds = { brass: metal('#d6a549', 0.2), rubber: inside(new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.55 })), timber: inside(new THREE.MeshStandardMaterial({ color: '#6b2f16', roughness: 0.28 })), crystal: inside(new THREE.MeshPhysicalMaterial({ color: '#f4fbff', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.5, envMapIntensity: 1.6 })), steel: metal('#dcdddc', 0.18) };
      const bar = kinds[handrail.bar] || kinds.steel, bracket = kinds[handrail.brackets] || (handrail.bar === 'brass' ? kinds.brass : kinds.steel), off = 0.062;
      const make = length => {
        const g = new THREE.Group(), r = handrail.r || 0.02;
        const tube = (material, radius, len, x, y, z = off) => { const m = mesh(g, new THREE.CylinderGeometry(radius, radius, len, 24), material, x, y, z); m.rotation.z = Math.PI / 2; return m; };
        for (const y of handrail.bars) {
          if (handrail.flat) mesh(g, block(length, handrail.flat, 0.012), bar, 0, y, off);
          else { tube(bar, r, length, 0, y); if (handrail.sleeve) tube(kinds[handrail.sleeve], r * 1.18, length * 0.78, 0, y); }
          if (handrail.returns) for (const s of [-1, 1]) {
            if (handrail.flat) mesh(g, block(0.012, handrail.flat, off), bar, s * (length / 2 - 0.006), y, off / 2);
            else { const t = mesh(g, new THREE.TorusGeometry(off, r, 14, 18, Math.PI / 2), bar, s * length / 2, y, 0); t.rotation.set(-Math.PI / 2, 0, s > 0 ? 0 : Math.PI / 2); t.rotation.x = Math.PI / 2; if (s < 0) t.rotation.z = Math.PI / 2; }
          } else if (!handrail.flat) for (const s of [-1, 1]) mesh(g, new THREE.SphereGeometry(r * 1.02, 18, 12), handrail.bar === 'timber' ? kinds.brass : bar, s * length / 2, y, off);
        }
        const n = Math.max(2, Math.round(length / 0.7)), tall = Math.max(...handrail.bars) - Math.min(...handrail.bars);
        for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * (length - 0.26); const arm = mesh(g, new THREE.CylinderGeometry(0.009, 0.009, off, 14), bracket, x, 0, off / 2); arm.rotation.x = Math.PI / 2; const rose = mesh(g, new THREE.CylinderGeometry(0.026, 0.026, 0.007, 22), bracket, x, 0, 0.004); rose.rotation.x = Math.PI / 2; if (tall) mesh(g, block(0.012, tall, 0.012), bracket, x, 0, off - 0.012); }
        g.traverse(o => { o.castShadow = true; }); return g;
      };
      const y = 0.9, backRail = make(w - 0.24); backRail.position.set(0, y, -d / 2); walls.back.add(backRail);
      const len = d - (onReturn ? 0.3 : 0.55), a = make(d - 0.3), b = make(len);
      a.position.set(w / 2, y, 0); a.rotation.y = -Math.PI / 2; walls.left.add(a); b.position.set(-w / 2, y, onReturn ? 0 : -0.125); b.rotation.y = Math.PI / 2; walls.right.add(b);
    }

    // Landing: wall, door frame, hall button, floor sign, corridor.
    const wallPaint = plainMat({ color: '#f3efe7', roughness: 0.92, envMapIntensity: 1.5 }), frame = plainMat({ color: '#c9cac9', metalness: 1, roughness: 0.3 }), LW = Math.max(w, dw) + 2.4, LH = 2.9, zw = zLanding;
    const outer = (LW - dw) / 2, wide = [], corridor = []; // hidden or narrowed when looking out from the cabin
    for (const s of [-1, 1]) { wide.push(mesh(landing, plane(outer, LH), wallPaint, s * (dw / 2 + outer / 2), LH / 2, zw)); mesh(landing, block(0.07, dh + 0.07, 0.11), frame, s * (dw / 2 + 0.035), (dh + 0.07) / 2, zw - 0.02); }
    wide.push(mesh(landing, plane(dw, LH - dh), wallPaint, 0, dh + (LH - dh) / 2, zw)); mesh(landing, block(dw + 0.14, 0.07, 0.11), frame, 0, dh + 0.035, zw - 0.02);
    const lobbyArt = paintedPlane('stone', 4, 4), lobbyMap = fromCanvas(lobbyArt.colour); lobbyMap.wrapS = lobbyMap.wrapT = THREE.RepeatWrapping; lobbyMap.repeat.set(3, 2); own.push(lobbyMap);
    const depth = 3.4, ground = mesh(landing, plane(LW, depth), plainMat({ map: lobbyMap, roughness: 0.3 }), 0, -0.002, zw + depth / 2); ground.rotation.x = -Math.PI / 2; corridor.push(ground);
    mesh(landing, plane(LW, LH), plainMat({ color: '#d8d2c6', roughness: 0.95 }), 0, LH / 2, zw + depth).rotation.y = Math.PI;
    for (const s of [-1, 1]) { const m = mesh(landing, plane(depth, LH), wallPaint, s * LW / 2, LH / 2, zw + depth / 2); m.rotation.y = -s * Math.PI / 2; wide.push(m); }
    const roof = mesh(landing, plane(LW, depth), plainMat({ color: '#f4f2ee', roughness: 0.95, emissive: '#ffffff', emissiveIntensity: 0.25 }), 0, LH, zw + depth / 2); roof.rotation.x = Math.PI / 2; corridor.push(roof);
    const hh = look.hallButton === 'HB-02' ? 0.3 : 0.34, hw = (hh * hallMap.image.width) / hallMap.image.height;
    mesh(landing, block(hw, hh, 0.014), frame, dw / 2 + 0.32, 1.15, zw + 0.007); mesh(landing, plane(hw, hh), plainMat({ map: hallMap, metalness: 0.2, roughness: 0.4, emissive: '#ffffff', emissiveMap: hallMap, emissiveIntensity: 0.1 }), dw / 2 + 0.32, 1.15, zw + 0.0146);
    const signCanvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), signMap = fromCanvas(signCanvas); own.push(signMap);
    const signMat = plainMat({ map: signMap, transparent: true, roughness: 0.8 });
    mesh(landing, plane(0.62, 0.62), signMat, 0, 1.62, zw + depth - 0.01).rotation.y = Math.PI; mesh(landing, plane(0.3, 0.3), signMat, dw / 2 + 0.32, 1.78, zw + 0.006);
    const sign = n => { const k = signCanvas.getContext('2d'); k.clearRect(0, 0, 256, 256); k.fillStyle = '#26282b'; k.font = '600 210px system-ui, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(String(n), 128, 138); signMap.needsUpdate = true; };

    const lamp = new THREE.SpotLight('#ffffff', 2.6, 0, 1.25, 1, 1.4); lamp.position.set(0, h - 0.04, 0); lamp.target.position.set(0, 0, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.radius = 5; lamp.shadow.bias = -0.0015; lamp.shadow.camera.near = 0.1; lamp.shadow.camera.far = h + 0.2;
    group.add(lamp, lamp.target);
    for (const g of [walls.back, walls.left, walls.right]) g.children[0].receiveShadow = true;
    return { group, walls, landing, wide, corridor, leaves, own, reflective, look, sign, config, S, zw };
  }

  const setDoor = open => { doorOpen = open; for (const [leaf, car, hall, back] of cabin?.leaves || []) car.position.x = hall.position.x = back.position.x = leaf.x0 + leaf.travel * open; };
  const showSides = all => {
    if (!cabin) return; const { w, d } = cabin.S, p = camera.position, outside = view === 'landing';
    cabin.walls.back.visible = all || p.z > -d / 2; cabin.walls.left.visible = all || p.x < w / 2; cabin.walls.right.visible = all || p.x > -w / 2;
    cabin.walls.front.visible = all || outside || p.z < d / 2; cabin.landing.visible = !all && (outside || (p.z < d / 2 && doorOpen > 0.001));
    for (const m of cabin.wide) m.visible = outside; for (const m of cabin.corridor) m.scale.x = outside ? 1 : 0.5;
  };
  const capture = () => { // two passes: the second lets metal reflect metal
    const { h } = cabin.S, probe = new THREE.CubeCamera(0.02, 20, cube), keep = doorOpen; probe.position.set(0, h * 0.5, 0); setDoor(0); showSides(true);
    renderer.shadowMap.needsUpdate = true;
    for (let i = 0; i < 2; i++) { for (const m of cabin.reflective) m.envMap = env?.texture || neutral; probe.update(renderer, scene); const next = pmrem.fromCubemap(cube.texture); env?.dispose(); env = next; }
    for (const m of cabin.reflective) m.envMap = env.texture; setDoor(keep);
  };

  const pose = name => {
    const { w, d, h } = cabin.S, aspect = camera.aspect, t = Math.tan((camera.fov * Math.PI) / 360), fit = (W, H) => Math.max(H / (2 * t), W / (2 * t * aspect));
    if (name === 'back') return [[0, 1.42, d / 2 + fit(w * 0.86, h * 0.86)], [0, h * 0.49, 0]];
    if (name === 'corner') { const r = fit(Math.hypot(w, d) * 1.12, h * 1.5); return [[0.62 * r, 1.0, -0.86 * r], [0, h * 0.46, 0]]; }
    if (name === 'floor') { const k = fit(w * 1.12, h * 0.95); return [[w * 0.12, h * 0.9, -d / 2 - k * 0.72], [0, h * 0.2, d * 0.02]]; }
    if (name === 'landing') return [[0.12, 1.35, cabin.zw + Math.min(3.2, fit(cabin.S.dw + 0.95, cabin.S.dh + 0.85))], [0.1, 1.0, cabin.zw]];
    return [[0, 1.42, -d / 2 - fit(w * 0.86, h * 0.86)], [0, h * 0.49, 0]];
  };
  const limit = () => { const far = camera.position.distanceTo(controls.target); controls.minDistance = Math.min(0.9, far); controls.maxDistance = far * 1.5; controls.minAzimuthAngle = view === 'landing' ? -0.9 : -Infinity; controls.maxAzimuthAngle = view === 'landing' ? 0.9 : Infinity; };
  function setView(name, animate = true) {
    view = name; if (!cabin) return; const [p, q] = pose(name).map(v => new THREE.Vector3(...v)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    Object.assign(controls, { minDistance: 0, maxDistance: Infinity, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity });
    if (name === 'landing' && !ride) setDoor(0);
    if (animate && !calm) glide = { from: camera.position.clone(), look: controls.target.clone(), p, q, start: performance.now() };
    else { camera.position.copy(p); controls.target.copy(q); controls.update(); limit(); }
    invalidate();
  }
  function tick(now) {
    raf = 0; if (!active || !cabin) return;
    if (glide) { const u = Math.min(1, (now - glide.start) / 750), e = u * u * (3 - 2 * u); camera.position.lerpVectors(glide.from, glide.p, e); controls.target.lerpVectors(glide.look, glide.q, e); if (u === 1) { glide = null; limit(); } dirty = true; }
    if (ride) {
      const s = ride.plan.at((now - ride.start) / 1000); setDoor(s.door); if (s.door === 0) cabin.sign(ride.plan.to + 1); onFrame?.({ ...s, plan: ride.plan });
      if (s.done) { const { resolve } = ride; ride = null; resolve(); } dirty = true;
    }
    if (controls.update()) dirty = true;
    if (dirty) { dirty = false; showSides(false); renderer.render(scene, camera); if (!raf) raf = requestAnimationFrame(tick); }
  }
  controls.addEventListener('change', invalidate); controls.addEventListener('start', () => { glide = null; });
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
      capture(); resize(); if (fresh || resized) setView(view, false); invalidate(); return true;
    },
    setView, setActive(on) { active = on; if (on) invalidate(); },
    ride(config, from, to) { if (!cabin || ride) return Promise.resolve(); cabin.sign(from + 1); setDoor(1); return new Promise(resolve => { ride = { plan: planRide(config, from, to), start: performance.now(), resolve }; invalidate(); }); },
    closeDoors() { setDoor(0); invalidate(); },
    dispose() { observer.disconnect(); cancelAnimationFrame(raf); for (const o of cabin?.own || []) o.dispose(); renderer.dispose(); canvas.remove(); },
  };
}

// Photo-style 3D cabin, built at the quoted size. Renders only when something changes.
import { GLASS_REF, HANDRAILS, PHOTO_LIGHT, cabinSize, doorLeaves, glassLine, insideGlass, planRide, resolveLook } from './cabin-studio-data.mjs';
import { createParts, panelSurfaces, surfaces } from './cabin-studio-parts.mjs';
import { brushedMetal, paintedFloor, softShadow, wallCanvas } from './cabin-studio-paint.mjs';
import { WALLS, loadStones, pictures, proud, stonesFor } from './cabin-studio-walls.mjs';

const BASE = new URL('./studio/', import.meta.url).href;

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
  const room = () => ({ uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uLight: { value: null }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uPlan: { value: new THREE.Vector4() } });
  const box = room(), lobby = room(), parts = createParts(THREE, GLTFLoader, BASE);
  let gains = null; const loadGains = () => (gains ||= fetch(`${BASE}light/index.json`).then(r => { if (!r.ok) throw new Error(`Light data ${r.status}`); return r.json(); }).catch(error => { gains = null; throw error; }));
  const meter = new THREE.WebGLCubeRenderTarget(32), OUTSIDE = 0.95; let indoor = OUTSIDE, photo = 0.41;
  const textures = new Map(), loader = new THREE.TextureLoader();
  const load = (path, data = false) => {
    if (!textures.has(path)) textures.set(path, loader.loadAsync(BASE + path).then(t => { t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; return t; }).catch(error => { textures.delete(path); throw error; }));
    return textures.get(path);
  };
  const fromCanvas = (source, data = false) => { const t = new THREE.CanvasTexture(source); t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

  // Floors and ceilings are drawn square; in a curved or angled glass cabin they stop at the glass. uPlan: shape, then the numbers that draw it.
  const TRIM = `uniform vec4 uPlan;
    void trimToGlass(vec3 at, vec3 lo, vec3 hi) {
      if (uPlan.x < 0.5) return; float ax = min(1.0, abs(at.x) / hi.x);
      float front = uPlan.x < 1.5 ? uPlan.y - uPlan.z * sqrt(1.0 - ax * ax) : lo.z + uPlan.y * max(0.0, (ax - uPlan.z) / (1.0 - uPlan.z));
      if (at.z < front - 0.004) discard;
    }`;
  const trimmed = material => { // for the lamps, which take no light themselves
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { uPlan: box.uPlan, uLo: box.uLo, uHi: box.uHi });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRoom; uniform vec3 uLo, uHi; ${TRIM}`).replace('#include <map_fragment>', 'trimToGlass(vRoom, uLo, uHi);\n#include <map_fragment>');
    };
    material.customProgramCacheKey = () => 'cabin-lamp'; return material;
  };
  // Reflections are corrected for the room's box shape, and every surface picks up the traced light.
  const boxed = (material, bounds = box) => {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, bounds);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      const envChunk = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
        'vec3 inv = 1.0 / (abs(reflectVec) + 1e-4) * sign(reflectVec + 1e-5); vec3 p = clamp(vRoom, uLo, uHi); vec3 far = max((uHi - p) * inv, (uLo - p) * inv); vec3 hitDir = p + reflectVec * min(min(far.x, far.y), far.z) - uMid; vec4 envMapColor = textureCubeUV( envMap, envMapRotation * normalize(hitDir), roughness ); envMapColor.rgb = mix(vec3(dot(envMapColor.rgb, vec3(0.3, 0.59, 0.11))), envMapColor.rgb, 0.72);');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vRoom; uniform vec3 uLo, uHi, uMid; uniform sampler2D uLight; uniform vec3 uGain; ${TRIM}
          vec3 lightTile(vec2 at, vec2 tile) { vec3 v = texture2D(uLight, (tile + clamp(at, 0.006, 0.994)) * 0.5).rgb; return v * v * uGain; }`)
        .replace('#include <map_fragment>', 'trimToGlass(vRoom, uLo, uHi);\n#include <map_fragment>')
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

  // The studio's lamps stand a few metres away, so a flat steel panel shows their light falling off across it.
  const staged = (material, extra) => {
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );',
        'vec3 inv = 1.0 / (abs(reflectVec) + 1e-4) * sign(reflectVec + 1e-5), far = max((4.2 - vRoom) * inv, (-4.2 - vRoom) * inv); vec4 envMapColor = textureCubeUV( envMap, envMapRotation * normalize(vRoom - vec3(0.0, 1.2, 0.0) + reflectVec * min(min(far.x, far.y), far.z)), roughness );'));
      extra?.(shader);
    };
    material.customProgramCacheKey = () => (extra ? 'cabin-pane' : 'cabin-shell'); return material;
  };

  const neutral = (() => { // soft lobby lighting; also the first bounce inside the cabin
    const room = new THREE.Scene(), add = (color, intensity, w, h, d, x, y, z, side) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ side: side ?? THREE.FrontSide })); m.material.color.set(color).multiplyScalar(intensity); m.position.set(x, y, z); room.add(m); };
    add('#b9b4ab', 0.62, 10, 6, 10, 0, 0, 0, THREE.BackSide); add('#ffffff', 5, 4, 0.1, 4, 0, 2.8, 0); add('#ffffff', 1.6, 0.1, 2.4, 4, -4.8, 0.4, 0); add('#e8eef5', 1.4, 0.1, 2.4, 4, 4.8, 0.4, 0);
    return pmrem.fromScene(room, 0.02).texture;
  })();
  scene.environment = neutral;
  const gallery = (() => { // the photographer's studio around a glass cabin: tall soft lamps with dark between them, which is what makes metal read as metal
    const room = new THREE.Scene(), add = (level, w, h, d, x, y, z, side = THREE.FrontSide, color = '#ffffff') => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ side })); m.material.color.set(color).multiplyScalar(level); m.position.set(x, y, z); m.lookAt(0, y, 0); room.add(m); };
    add(0.55, 24, 18, 24, 0, 0, 0, THREE.BackSide, '#c9cfd4');
    for (const [angle, width, level] of [[-28, 1.5, 3.4], [22, 3.4, 1.7], [64, 1.2, 3.6], [108, 3, 1.5], [-80, 3.2, 1.6], [-122, 1.4, 2.6], [150, 3, 1.4]]) { const a = (angle * Math.PI) / 180; add(level, width, 13, 0.1, 9 * Math.sin(a), 0, -9 * Math.cos(a)); }
    for (const angle of [-52, 42, 86, -101]) { const a = (angle * Math.PI) / 180; add(0.12, 1.5, 13, 0.1, 9.2 * Math.sin(a), 0, -9.2 * Math.cos(a)); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(9, 0.1, 9), new THREE.MeshBasicMaterial()); top.material.color.multiplyScalar(2.4); top.position.y = 8; room.add(top);
    return pmrem.fromScene(room, 0.012).texture;
  })();

  let cabin = null, state = null, env = null, token = 0, dirty = false, raf = 0, ride = null, view = 'doors', glide = null, active = true, doorOpen = 0, size = null, climbed = 0;
  const invalidate = () => { dirty = true; if (!raf && active) raf = requestAnimationFrame(tick); };

  async function build(config) {
    const look = resolveLook(config), { glass } = look, S = cabinSize(config), { w, d, h, dw, dh } = S, sx = w / GLASS_REF.w, sz = d / GLASS_REF.d, group = new THREE.Group(), own = [], reflective = [];
    const walls = { back: new THREE.Group(), left: new THREE.Group(), right: new THREE.Group(), front: new THREE.Group() }, landing = new THREE.Group();
    group.add(...Object.values(walls), landing);
    const inside = m => { reflective.push(m); own.push(m); return boxed(m); }, plainMat = o => { const m = new THREE.MeshStandardMaterial(o); own.push(m); return m; };
    const outside = m => { own.push(m); return boxed(m, lobby); };
    const mesh = (parent, geometry, material, x = 0, y = 0, z = 0) => { own.push(geometry); const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; };
    const place = (parent, node, x, y, z, turn = 0) => { node.position.set(x, y, z); node.rotation.y = turn; parent.add(node); return node; };
    const plane = (a, b) => new THREE.PlaneGeometry(a, b), block = (a, b, c) => new THREE.BoxGeometry(a, b, c);
    const code = id => id.toLowerCase(), isCode = id => /^(fl|hm|mg)-/.test(id), copCode = code(look.cop || 'COP-01'), hallCode = code(look.hallButton || 'HB-01'), tablet = !!glass?.tablet && !look.cop;
    const [ceilFile, trimFile, railFile, copFile, hallFile, floorMap, copMap, hallMap, landMap, light, lobbyLight, gain, shellFile, outlookMap, tabletFile, tabletMap, art, wallFile] = await Promise.all([
      parts.load(look.ceiling), parts.load('trims'), look.handrail ? parts.load(code(look.handrail)) : null, parts.load(copCode), parts.load(hallCode),
      isCode(look.floor) ? load(`floors/${look.floor}.webp`) : null, load(`panels/${copCode}.webp`), load(`panels/${hallCode}.webp`), load(`doors/${code(look.landingDoor || 'LD-STANDARD')}.webp`),
      load(`light/${look.ceiling}.webp`, true), load('light/lobby.webp', true), loadGains(), glass ? parts.load(`shell-${look.cabin.toLowerCase()}`) : null, glass ? load('outlook.webp') : null,
      tablet ? parts.load('tablet') : null, tablet ? load('panels/tablet.webp') : null, /^sc-h22[47]$/.test(look.ceiling) ? load(`light/${look.ceiling}-art.webp`) : null,
      WALLS[look.wall] ? parts.load(`wall-sc-${look.wall.slice(2)}`) : null, loadStones([...stonesFor(look.wall, look.floor), ...(look.ceiling === 'sc-h218' ? ['azurite'] : [])]),
    ]);

    const wallSkin = (W, H, part) => {
      const art = wallCanvas(look.wall, look.color, look.trim, W, H, part), map = fromCanvas(art.colour), surface = fromCanvas(art.surface, true), relief = fromCanvas(art.relief, true); own.push(map, surface, relief);
      const glow = art.glow ? fromCanvas(art.glow) : null; if (glow) own.push(glow);
      return inside(new THREE.MeshPhysicalMaterial({ map, roughnessMap: surface, metalnessMap: surface, bumpMap: relief, bumpScale: 1.2, roughness: 1, metalness: 1, anisotropy: look.wall === 'walnut' || /^w-h/.test(look.wall) ? 0 : 0.55, ...(glow ? { emissive: '#ffffff', emissiveMap: glow, emissiveIntensity: 1.1 } : {}) }));
    };
    // Surfaces for the Blender parts, by the names they carry. `at` decides which room lights them.
    const tiled = art => { const map = fromCanvas(art); map.wrapS = map.wrapT = THREE.RepeatWrapping; own.push(map); return map; }, keep = m => { own.push(m); return m; };
    const fitted = map => { const t = map.clone(); t.repeat.set(1 / 1.62, 1 / 1.52); t.offset.set(0.5, 0.5); t.needsUpdate = true; own.push(t); return t; }; // one picture across the whole ceiling
    const skins = at => surfaces(THREE, { wrap: at === 'cabin' ? inside : outside, keep: at === 'cabin' && glass ? m => keep(trimmed(m)) : keep, tiled, art: art && fitted(art), stone: name => tiled(pictures.get(name)) }), panelSkins = (map, base) => panelSurfaces(THREE, map, base);
    const skin = skins('cabin'), edging = name => skin(name === 'satin' && look.metal ? look.metal : name), hallSkinOf = skins('lobby');
    const shadeMap = fromCanvas(softShadow()); own.push(shadeMap);
    const shade = (parent, W, H, x, y, z, turn, opacity) => { const m = new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, opacity, depthWrite: false, toneMapped: false }); own.push(m); const p = mesh(parent, plane(W, H), m, x, y, z); p.rotation.y = turn; return p; };

    const shellSkin = [], frontGlass = [], rearWall = [];
    if (glass) { // the Blender shell, lit by the studio around it, and steel only where the car has steel walls
      const brushed = fromCanvas(brushedMetal(), true); brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping; brushed.repeat.set(2, 2); own.push(brushed);
      const pane = m => { Object.assign(m, { transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); return staged(m, shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor.rgb = max(vec3(0.0), gl_FragColor.rgb);'); }); };
      const wrap = m => { own.push(m); shellSkin.push(m); m.envMap = gallery; m.userData.shine = m.envMapIntensity; if (m.opacity < 1) return pane(m); if (m.metalness > 0.5 && m.roughness > 0.18) { m.roughnessMap = brushed; m.roughness *= 1.15; } return staged(m); };
      const shellSkins = surfaces(THREE, { wrap, keep, tiled }), shell = parts.shell(shellFile, { w, d, h }, GLASS_REF, shellSkins); group.add(shell.group); frontGlass.push(...shell.front); rearWall.push(...shell.rear);
      for (const [wall, spans, s] of [[walls.left, glass.left, 1], [walls.right, glass.right, -1]]) for (const [a, b] of spans) {
        const length = (b - a) * sz, middle = ((a + b) / 2) * sz, panel = mesh(wall, plane(length, h), wallSkin(length, h, length < 0.4 ? 'return' : 'side'), s * w / 2, h / 2, middle); panel.rotation.y = -s * Math.PI / 2; panel.receiveShadow = true;
        for (const [name, y] of [['skirting', 0], ['cornice', h]]) { const t = parts.trim(trimFile, name, 'x', length, skin); if (!y) t.scale.y = 0.62; place(wall, t, s * w / 2, y, s > 0 ? a * sz : b * sz, -s * Math.PI / 2); }
      }
    }
    const sideSkin = glass ? null : wallSkin(d, h, 'side'), farSkin = WALLS[look.wall]?.right ? wallSkin(d, h, 'right') : sideSkin, backSkin = glass ? null : wallSkin(w, h, 'back');
    if (!glass) mesh(walls.back, plane(w, h), backSkin, 0, h / 2, -d / 2);
    if (!glass) mesh(walls.left, plane(d, h), sideSkin, w / 2, h / 2, 0).rotation.y = -Math.PI / 2;
    if (!glass) { const far = mesh(walls.right, plane(d, h), farSkin, -w / 2, h / 2, 0); far.rotation.y = Math.PI / 2; if (wallFile) far.scale.x = -1; } // these layouts run from the rear corner to the door on both sides
    if (wallFile) for (const source of wallFile.children) { // Blender panels, joints and light lines over the painted walls
      const [kind, ...rest] = source.name.split('_'), what = rest.join('_'), length = kind === 'back' ? w : d; if (what.startsWith('rail') && look.chosenRail) continue;
      const hang = (wall, paint, x, z, turn, flip) => { const node = parts.copy(wallFile, source.name, name => (name === 'wall' ? paint : skin(name))), carrier = new THREE.Group(); if (!what.startsWith('round')) carrier.scale.set(flip * length / (kind === 'back' ? GLASS_REF.w : GLASS_REF.d), h / GLASS_REF.h, 1); else node.position.y *= h / GLASS_REF.h; carrier.add(node); place(wall, carrier, x, 0, z, turn); };
      if (kind === 'back') hang(walls.back, backSkin, 0, -d / 2, 0, 1); if (kind === 'side') hang(walls.left, sideSkin, w / 2, 0, -Math.PI / 2, 1);
      if (kind === 'right' || (kind === 'side' && farSkin === sideSkin)) hang(walls.right, farSkin, -w / 2, 0, Math.PI / 2, -1);
    }
    // Skirting, ceiling shadow line and rounded back corners.
    const slim = t => { if (t.name.startsWith('skirting')) t.scale.y = 0.62; return t; };
    if (!glass) for (const [name, y] of [['skirting', 0], ['cornice', h]]) {
      place(walls.back, slim(parts.trim(trimFile, name, 'x', w, edging)), -w / 2, y, -d / 2);
      place(walls.right, slim(parts.trim(trimFile, name, 'x', d, edging)), -w / 2, y, d / 2, Math.PI / 2); place(walls.left, slim(parts.trim(trimFile, name, 'x', d, edging)), w / 2, y, -d / 2, -Math.PI / 2);
    }
    if (!glass) for (const s of [-1, 1]) { const post = parts.trim(trimFile, 'corner', 'y', h, edging); post.scale.x = -s; place(walls.back, post, s * w / 2, 0, -d / 2); }

    // Front: two returns, a transom and the car doors behind them.
    const side = (w - dw) / 2, returnSkin = wallSkin(Math.max(side, 0.05), h, 'return'), front = d / 2, layout = doorLeaves(config, dw), tiers = 1 + Math.max(...layout.map(l => l.tier));
    const carSill = 0.03 + 0.03 * tiers, zw = front + carSill + 0.03 + 0.03 * tiers + 0.105; // landing wall face
    for (const s of [-1, 1]) { mesh(walls.front, plane(side, h), returnSkin, s * (dw / 2 + side / 2), h / 2, front).rotation.y = Math.PI; mesh(walls.front, block(0.004, dh, carSill), skin('graphite'), s * (dw / 2 + 0.002), dh / 2, front + 0.002 + carSill / 2); }
    mesh(walls.front, plane(dw + 0.002, h - dh), wallSkin(dw, Math.max(h - dh, 0.05), 'return'), 0, dh + (h - dh) / 2, front).rotation.y = Math.PI;
    mesh(walls.front, block(dw, 0.004, carSill), skin('graphite'), 0, dh + 0.002, front + 0.002 + carSill / 2);
    for (const s of [-1, 1]) if (side > 0.06) { const k = slim(parts.trim(trimFile, 'skirting', 'x', side, edging)); place(walls.front, k, s > 0 ? w / 2 : -dw / 2, 0, front, Math.PI); }
    place(walls.front, parts.trim(trimFile, 'cornice', 'x', w, edging), w / 2, h, front, Math.PI);

    const leaves = [], doorSkin = wallSkin(dw, dh, 'door'), landingSkin = outside(new THREE.MeshPhysicalMaterial({ map: landMap, metalness: 0.55, roughness: 0.36, envMapIntensity: 1.35 })), edge = skin('steel'), hallEdge = hallSkinOf('steel');
    const leafGeometry = (leaf, height, flip) => { // each leaf carries its own slice of the full door picture
      const g = plane(leaf.w - 0.003, height), uv = g.attributes.uv, a = (leaf.x0 - leaf.w / 2 + dw / 2) / dw, b = leaf.w / dw;
      for (let i = 0; i < uv.count; i++) uv.setX(i, flip ? a + (1 - uv.getX(i)) * b : a + uv.getX(i) * b); return g;
    };
    for (const leaf of layout) {
      const car = new THREE.Group(), hall = new THREE.Group(), clear = glass?.doors, clearHall = clear && !look.landingDoor; car.position.set(leaf.x0, dh / 2, front + 0.034 + leaf.tier * 0.03); hall.position.set(leaf.x0, dh / 2, zw - 0.108 - leaf.tier * 0.03);
      const framed = (parent, frame) => { // a sheet of glass in a slim black frame
        const lw = leaf.w - 0.003, e = 0.016; for (const s of [-1, 1]) { mesh(parent, block(e, dh, 0.026), frame, s * (lw - e) / 2, 0, 0); mesh(parent, block(lw, e * 1.6, 0.026), frame, 0, s * (dh - e * 1.6) / 2, 0); }
        const sheet = new THREE.MeshPhysicalMaterial({ color: '#0b1211', roughness: 0.03, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }); mesh(parent, plane(lw, dh), inside(sheet));
      };
      if (clear) framed(car, skin(glass.frame || 'charcoal')); else { mesh(car, leafGeometry(leaf, dh, true), doorSkin).rotation.y = Math.PI; mesh(car, block(leaf.w - 0.003, dh, 0.022), edge, 0, 0, 0.0115); }
      if (clearHall) framed(hall, hallSkinOf(glass.frame || 'charcoal')); else { mesh(hall, leafGeometry(leaf, dh, false), landingSkin); mesh(hall, block(leaf.w - 0.003, dh, 0.022), hallEdge, 0, 0, -0.0115); }
      const meeting = Math.sign(leaf.travel || 1) * (leaf.w / 2 - 0.0005); // rubber on the closing edge
      for (const g of [car, hall]) { const seal = parts.trim(trimFile, 'seal', 'y', dh, skin); place(g, seal, -meeting, -dh / 2, g === car ? 0.003 : -0.003); }
      walls.front.add(car); landing.add(hall); leaves.push([leaf, car, hall]);
    }
    const sill = (at, depth, kind) => { const t = parts.trim(trimFile, 'sill', 'x', dw + 0.06, kind); t.scale.z = depth / 0.062; place(group, t, -(dw + 0.06) / 2, 0, at); };
    sill(front, carSill, skin); sill(front + carSill + 0.03, zw - 0.06 - (front + carSill + 0.03), hallSkinOf);
    mesh(group, block(dw + 0.1, 0.02, 0.06), skin('black'), 0, -0.05, front + carSill + 0.015);

    // Control panel: beside the door where it fits, otherwise on the side wall.
    const ch = 1.28, cw = (ch * copMap.image.width) / copMap.image.height, onReturn = side > cw + 0.05, cop = parts.copy(copFile, 'panel', panelSkins(copMap, inside)), copWall = onReturn ? walls.front : walls.right;
    const cx = onReturn ? -(dw / 2 + side / 2) : -w / 2, cz = onReturn ? front : front - 0.12 - cw / 2, lift = onReturn ? 0 : proud(look.wall, 'right'), turn = onReturn ? Math.PI : Math.PI / 2;
    if (tablet) place(walls.right, parts.copy(tabletFile, 'panel', panelSkins(tabletMap, inside)), -w / 2, 1.3, glass.tablet * sz, Math.PI / 2);
    else { place(copWall, cop, cx + lift, 1.24, cz, turn); shade(copWall, cw + 0.07, ch + 0.07, onReturn ? cx : cx + lift + (lift ? 0.0045 : 0.0015), 1.232, onReturn ? cz - 0.0015 : cz, turn, 0.5); }

    // Ceiling, its canopy, and the floor.
    const top = parts.ceiling(ceilFile, { w, d }, skin, glass ? (x, z) => insideGlass(glass.plan, S, x, z - 0.05) : undefined); top.position.y = h; group.add(top);
    const canopy = plainMat({ color: look.wall === 'gold-ring' ? '#d9b66a' : look.metal ? look.color : '#c3c5c7', metalness: 0.9, roughness: 0.42, envMapIntensity: 1.5 });
    if (!glass) for (const s of [-1, 1]) { mesh(group, block(w + 0.05, 0.17, 0.02), canopy, 0, h + 0.085, s * (d / 2 + 0.012)); mesh(group, block(0.02, 0.17, d + 0.03), canopy, s * (w / 2 + 0.012), h + 0.085, 0); }
    if (!glass) { mesh(group, block(w + 0.05, 0.01, d + 0.05), canopy, 0, h + 0.175, 0); mesh(group, block(w + 0.05, 0.05, d + 0.02), canopy, 0, -0.028, -0.02); }
    const checker = look.floor === 'checker'; let fmap = floorMap;
    if (!fmap) { fmap = fromCanvas(paintedFloor(look.floor, w, d)); own.push(fmap); }
    else if (look.floor.startsWith('mg-')) { fmap = floorMap.clone(); fmap.wrapS = fmap.wrapT = THREE.MirroredRepeatWrapping; fmap.repeat.set(w / 0.6, d / 0.39); fmap.needsUpdate = true; own.push(fmap); }
    const floor = mesh(group, plane(w, d), inside(new THREE.MeshPhysicalMaterial({ map: fmap, metalness: checker ? 0.8 : 0, roughness: checker ? 0.45 : 0.2, clearcoat: checker ? 0 : 0.5, clearcoatRoughness: 0.08 }))); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    if (checker) for (const z of [-d * 0.3, d * 0.3]) for (let i = 0; i < 10; i++) mesh(group, block(w * 0.07, 0.05, 0.09), plainMat({ color: i % 2 ? '#1c1c1e' : '#e2b51c', roughness: 0.6 }), (i - 4.5) * w * 0.07, 0.025, z);

    if (railFile) {
      const y = 0.9, end = HANDRAILS[look.handrail], tall = look.handrail === 'HR-06' || look.handrail === 'HR-20' ? 0.26 : 0.17, short = d - (onReturn ? 0.3 : 0.55), z = onReturn ? 0 : -0.125;
      const railSkin = look.railMetal ? name => skin(/^(steel|satinbar|brass)$/.test(name) ? look.railMetal : name) : skin, on = look.railOn, back = proud(look.wall, 'back'), flank = proud(look.wall, 'side');
      const hang = (wall, length, x, zz, t) => { const g = parts.rail(railFile, length, end, railSkin); g.traverse(o => { o.castShadow = true; }); place(wall, g, x, y, zz, t); const n = [Math.sin(t) * 0.002, Math.cos(t) * 0.002]; shade(wall, length + 0.12, tall, x + n[0], y - 0.05, zz + n[1], t, 0.2); };
      if (glass && glass.plan !== 'rect') { const from = 0.4 * sz, bent = parts.bentRail(railFile, glassLine(glass.plan, S, from), end, skin); bent.position.y = y; group.add(bent); }
      else if (on !== 'sides') hang(walls.back, w - 0.24, 0, -d / 2 + back, 0); if (on !== 'rear' && (!glass || glass.plan === 'rect')) { hang(walls.left, d - 0.3, w / 2 - flank, 0, -Math.PI / 2); hang(walls.right, short, flank - w / 2, z, Math.PI / 2); }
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

    // What a glass cabin looks out on, seen only through its glass.
    const outlook = new THREE.Group(), blinds = new THREE.Group(); group.add(outlook, blinds);
    if (glass) {
      const sky = new THREE.MeshBasicMaterial({ map: outlookMap, side: THREE.BackSide }); sky.color.setScalar(1.5); own.push(sky);
      const far = mesh(outlook, new THREE.CylinderGeometry(15, 15, 22.5, 64, 1, true, Math.PI * 0.45, Math.PI * 1.1), sky, 0, 1.5, 0);
      for (const s of [-1, 1]) { mesh(blinds, plane(20, 40), blind, s * (w / 2 + 10), 0, d / 2 + 0.002); mesh(blinds, plane(w, 20), blind, 0, s > 0 ? h + 10 : -10, d / 2 + 0.002); }
      for (const m of blinds.children) m.renderOrder = -1;
    }

    const lamp = new THREE.SpotLight('#ffffff', 1.5, 0, 1.25, 1, 1.4); lamp.position.set(0, h - 0.04, 0); lamp.target.position.set(0, 0, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.radius = 5; lamp.shadow.bias = -0.0015; lamp.shadow.camera.near = 0.1; lamp.shadow.camera.far = h + 0.2;
    group.add(lamp, lamp.target);
    for (const g of [walls.back, walls.left, walls.right]) if (g.children[0]) g.children[0].receiveShadow = true;
    return { group, walls, landing, mask, outlook, blinds, shellSkin, frontGlass, rearWall, leaves, own, reflective, look, sign, config, S, zw, light: [light, look.lamp.map(k => k * gain[look.ceiling])], lobbyLight: [lobbyLight, [gain.lobby, gain.lobby, gain.lobby]], lobbySize: { LW, LH, depth } };
  }

  const setDoor = open => { doorOpen = open; for (const [leaf, car, hall] of cabin?.leaves || []) car.position.x = hall.position.x = leaf.x0 + leaf.travel * open; };
  const showSides = all => {
    if (!cabin) return; const { w, d } = cabin.S, p = camera.position, outside = view === 'landing', { glass } = cabin.look;
    cabin.walls.back.visible = all || p.z > -d / 2; cabin.walls.left.visible = all || !!glass || p.x < w / 2; cabin.walls.right.visible = all || !!glass || p.x > -w / 2;
    for (const o of cabin.frontGlass) o.visible = all || view !== 'doors' || p.z > -d / 2;
    for (const o of cabin.rearWall) o.visible = all || (view === 'corner' && p.z < d / 2); // the wall behind the car
    cabin.outlook.visible = cabin.blinds.visible = !all && view === 'back' && p.z > 0;
    cabin.walls.front.visible = all || outside || p.z < d / 2; cabin.landing.visible = !all && (outside || (p.z < d / 2 && (doorOpen > 0.001 || !!glass?.doors)));
    cabin.mask.visible = cabin.landing.visible && !outside;
  };
  const capture = () => { // three passes, so metal reflects metal reflecting metal; always from neutral, so nothing of the previous cabin stays behind
    const started = performance.now();
    const { h } = cabin.S, middle = new THREE.Vector3(0, h * 0.5, 0), keep = doorOpen; setDoor(0); showSides(true);
    renderer.shadowMap.needsUpdate = true;
    let seen = neutral; const spent = [env]; scene.background = cabin.look.glass ? gallery : null; // daylight comes in through the glass
    for (const [target, filter] of [[bounce, softener], [bounce, softener], [cube, pmrem]]) { // the early bounces need less detail
      for (const m of cabin.reflective) m.envMap = seen;
      const probe = new THREE.CubeCamera(0.02, 20, target); probe.position.copy(middle); probe.update(renderer, scene); env = filter.fromCubemap(target.texture); seen = env.texture; spent.push(env);
    }
    for (const m of cabin.reflective) m.envMap = seen;
    for (const o of spent) if (o !== env) o?.dispose();
    // Expose like the photographer: meter the four walls and settle them as bright as in this cabin's product photo.
    const eye = new THREE.CubeCamera(0.02, 20, meter), pixels = new Uint8Array(32 * 32 * 4); let sum = 0, count = 0; eye.position.copy(middle); eye.update(renderer, scene);
    scene.background = null;
    for (const face of [0, 1, 4, 5]) { renderer.readRenderTargetPixels(meter, 0, 0, 32, 32, pixels, face); for (let i = 0; i < pixels.length; i += 4) { sum += Math.log(0.004 + (pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11) / 255); count++; } }
    const mean = Math.exp(sum / count); indoor = mean > 0.005 ? Math.min(4, Math.max(0.45, 0.86 * (photo / mean) ** 0.85)) : 0.86; setDoor(keep);
    for (const m of cabin.shellSkin) m.envMapIntensity = m.userData.shine * 0.95 / indoor; // the outside keeps its own brightness whatever the cabin's exposure
    if (performance.now() - started > 1500) renderer.setPixelRatio(1); // reading the meter waited for the GPU, so this is the true cost
  };

  const pose = name => {
    const { w, d, h } = cabin.S, { glass } = cabin.look, aspect = camera.aspect, lens = name === 'corner' && glass ? 30 : 58, t = Math.tan((lens * Math.PI) / 360), fit = (W, H) => Math.max(H / (2 * t), W / (2 * t * aspect));
    if (name === 'back') return [[0, 1.42, d / 2 + fit(w * 0.86, h * 0.86)], [0, h * 0.49, 0]];
    if (name === 'corner' && glass) { // the whole car from outside, long lens
      const tall = Math.max(1, host.clientHeight), above = 36, below = 84, free = Math.max(0.6, (tall - above - below) / tall); // the buttons lie over the picture: keep the car between them
      const r = fit(Math.hypot(w, d) * 1.02, ((h + glass.above + glass.below) * 1.1) / free) + d / 2, a = (glass.turn * Math.PI) / 180, e = (glass.lift * Math.PI) / 180, y = (h + glass.above - glass.below) / 2 - (1 - free) * r * t * ((below - above) / (below + above));
      return [[r * Math.sin(a) * Math.cos(e), y + r * Math.sin(e), -r * Math.cos(a) * Math.cos(e)], [0, y, 0], lens];
    }
    if (name === 'corner') { const r = fit(Math.hypot(w, d) * 1.16, h * 1.72); return [[0.62 * r, 1.0, -0.86 * r], [0, h * 0.5, 0]]; }
    if (name === 'floor') { const k = fit(w * 1.12, h * 0.95); return [[w * 0.12, h * 0.9, -d / 2 - k * 0.72], [0, h * 0.2, d * 0.02]]; }
    if (name === 'landing') return [[0.12, 1.35, cabin.zw + Math.min(3.2, fit(cabin.S.dw + 0.95, cabin.S.dh + 0.85))], [0.1, 1.0, cabin.zw]];
    return [[0, 1.42, -d / 2 - fit(w * 0.86, h * 0.86)], [0, h * 0.49, 0]];
  };
  const zoom = fov => { if (fov && Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); } };
  const limit = () => { if (view === 'corner' && cabin.look.glass) { const far = camera.position.distanceTo(controls.target); Object.assign(controls, { minDistance: far * 0.45, maxDistance: far * 1.3, minAzimuthAngle: Math.PI - 1.75, maxAzimuthAngle: 1.75 - Math.PI }); return; } const far = camera.position.distanceTo(controls.target); controls.minDistance = Math.min(0.9, far); controls.maxDistance = far * 1.5; controls.minAzimuthAngle = view === 'landing' ? -0.9 : -Infinity; controls.maxAzimuthAngle = view === 'landing' ? 0.9 : Infinity; };
  const exposure = name => (name === 'landing' ? OUTSIDE : indoor);
  function setView(name, animate = true) {
    view = name; if (!cabin) return; const [at, to, fov = 58] = pose(name), p = new THREE.Vector3(...at), q = new THREE.Vector3(...to), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    Object.assign(controls, { minDistance: 0, maxDistance: Infinity, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity });
    if (name === 'landing' && !ride) setDoor(0);
    if (animate && !calm) glide = { light: renderer.toneMappingExposure, from: camera.position.clone(), look: controls.target.clone(), lens: camera.fov, fov, p, q, start: performance.now() };
    else { glide = null; zoom(fov); renderer.toneMappingExposure = exposure(name); camera.position.copy(p); controls.target.copy(q); controls.update(); limit(); }
    invalidate();
  }
  function tick(now) {
    raf = 0; if (!active || !cabin) return;
    if (glide) { const u = Math.min(1, (now - glide.start) / 750), e = u * u * (3 - 2 * u); camera.position.lerpVectors(glide.from, glide.p, e); controls.target.lerpVectors(glide.look, glide.q, e); zoom(glide.lens + (glide.fov - glide.lens) * e); renderer.toneMappingExposure = glide.light + (exposure(view) - glide.light) * e; if (u === 1) { glide = null; limit(); } dirty = true; }
    if (ride) {
      const s = ride.plan.at((now - ride.start) / 1000); setDoor(s.door); if (s.door === 0) cabin.sign(ride.plan.to + 1); climbed = s.y; cabin.outlook.position.y = -Math.min(7, climbed * 0.35); onFrame?.({ ...s, plan: ride.plan });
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
      const kind = l => (l?.glass ? 'glass' : 'room'), changed = !old || kind(old.look) !== kind(next.look), turned = next.look.glass && view === 'corner' && old?.look.cabin !== next.look.cabin; cabin = next; photo = PHOTO_LIGHT[resolveLook(config).cabin]; scene.add(cabin.group); cabin.sign(1);
      const { w, d, h } = cabin.S; box.uLo.value.set(-w / 2, 0, -d / 2); box.uHi.value.set(w / 2, h, d / 2); box.uMid.value.set(0, h * 0.5, 0);
      const { LW, LH, depth } = cabin.lobbySize, { zw } = cabin; lobby.uLo.value.set(-LW / 2, 0, zw); lobby.uHi.value.set(LW / 2, LH, zw + depth); lobby.uMid.value.set(0, LH / 2, zw + depth / 2);
      const { glass } = cabin.look, sz = d / GLASS_REF.d, zc = GLASS_REF.roundFrom * sz; // see trimToGlass
      box.uPlan.value.set(...(glass?.plan === 'round' ? [1, zc, zc + d / 2, 0] : glass?.plan === 'facet' ? [2, GLASS_REF.facet * sz, 1 - GLASS_REF.facet / (GLASS_REF.w / 2), 0] : [0, 0, 0, 0]));
      for (const [r, [map, gain]] of [[box, cabin.light], [lobby, cabin.lobbyLight]]) { r.uLight.value = map; r.uGain.value.fromArray(gain); }
      capture(); resize(); if (changed) setView(glass ? 'corner' : 'doors', false); else if (fresh || resized || turned) setView(view, false); else if (!glide) renderer.toneMappingExposure = exposure(view); invalidate(); return true;
    },
    setView, setActive(on) { active = on; if (on) invalidate(); },
    ride(config, from, to) { if (!cabin || ride) return Promise.resolve(); cabin.sign(from + 1); setDoor(1); return new Promise(resolve => { ride = { plan: planRide(config, from, to), start: performance.now(), resolve }; invalidate(); }); },
    closeDoors() { setDoor(0); invalidate(); },
    dispose() { observer.disconnect(); cancelAnimationFrame(raf); for (const o of cabin?.own || []) o.dispose(); env?.dispose(); cube.dispose(); bounce.dispose(); meter.dispose(); gallery.dispose(); pmrem.dispose(); softener.dispose(); renderer.dispose(); canvas.remove(); },
  };
}

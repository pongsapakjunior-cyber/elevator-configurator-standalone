// Traced daylight for the Step 1 model. Every frame a few more light directions (sky, sun, floor bounce) are
// tested against the real geometry and averaged, so shadows are soft and fall where they would on site.
// Slow devices keep the ordinary picture. Nothing here touches the model, the settings or a URL.
const TILES = 8, ENOUGH = 56, SKIP = /rope|cable|shade|model_plan_outline|hitch/;

export function createModelLight(THREE, stage, { onStrength } = {}) {
  const renderer = stage._renderer, gl = renderer.getContext(), able = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const clear = new THREE.Color(), size = new THREE.Vector2(), v = new THREE.Vector3(), m = new THREE.Matrix4(), screen = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); sheet.frustumCulled = false; screen.add(sheet);
  const caster = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), casters = new THREE.Scene(); casters.matrixWorldAutoUpdate = false;
  const lamp = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10), toUnit = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const U = { tDepth: { value: null }, tPast: { value: null }, tMaps: { value: null }, toMap: { value: Array.from({ length: TILES }, () => new THREE.Matrix4()) }, light: { value: Array.from({ length: TILES }, () => new THREE.Vector4()) }, toWorld: { value: new THREE.Matrix4() }, toPast: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, pastEye: { value: new THREE.Vector3() }, texel: { value: 0.01 }, keep: { value: ENOUGH }, step_: { value: new THREE.Vector2() }, carAt: { value: new THREE.Vector3() }, carHalf: { value: new THREE.Vector3(1, 1, 1) }, carMoved: { value: 0 }, tColor: { value: null }, tLight: { value: null }, strength: { value: 0 }, rest: { value: 0 } };
  const vertexShader = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const place = 'uniform sampler2D tDepth; uniform mat4 toWorld; varying vec2 at; vec3 world(vec2 uv) { vec4 p = toWorld * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }';
  const trace = new THREE.ShaderMaterial({ uniforms: U, vertexShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fragmentShader: `${place}
    uniform sampler2D tPast, tMaps; uniform mat4 toMap[${TILES}], toPast; uniform vec4 light[${TILES}]; uniform vec3 eye, pastEye, carAt, carHalf; uniform float texel, keep, carMoved, rest; uniform vec2 step_;
    vec3 side(vec3 p, vec2 d) { vec3 a = world(at + d) - p, b = p - world(at - d); return dot(a, a) < dot(b, b) ? a : b; }
    void main() {
      if (texture2D(tDepth, at).r >= 1.0) { gl_FragColor = rest > 0.5 ? texture2D(tPast, at) : vec4(1.0, 1.0, 0.0, 6.0e4); return; }
      vec3 p = world(at), n = normalize(cross(side(p, vec2(step_.x, 0.0)), side(p, vec2(0.0, step_.y)))); if (dot(n, eye - p) < 0.0) n = -n;
      vec3 q = p + n * (0.006 + texel * 1.5); vec2 sum = vec2(0.0);
      for (int i = 0; i < ${TILES}; i++) {
        float facing = dot(n, light[i].xyz); if (facing < 0.03) continue;
        vec3 s = (toMap[i] * vec4(q, 1.0)).xyz; float open = 1.0;
        if (all(greaterThan(s.xy, vec2(0.002))) && all(lessThan(s.xy, vec2(0.998)))) open = step(s.z, texture2D(tMaps, (s.xy + vec2(mod(float(i), 4.0), floor(float(i) / 4.0))) / vec2(4.0, 2.0)).r);
        sum += light[i].w * facing * vec2(open, 1.0);
      }
      vec3 inCar = step(abs(p - carAt), carHalf); vec3 was = p; was.y -= carMoved * inCar.x * inCar.y * inCar.z;
      vec4 c = toPast * vec4(was, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5; float far = distance(p, eye), farWas = distance(was, pastEye); vec4 past = texture2D(tPast, uv);
      if (rest > 0.5) past = texture2D(tPast, at); // the camera only trembles within one pixel, which smooths every edge
      bool known = rest > 0.5 ? past.b > 0.5 : all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) && past.b > 0.5 && abs(past.a - farWas) < 0.01 * farWas + 0.02;
      float count = known ? min(past.b, keep) : 0.0; gl_FragColor = vec4(mix(past.rg, sum, 1.0 / (count + 1.0)), count + 1.0, far); if (!known) gl_FragColor.rg = sum;
    }` });
  const finish = new THREE.ShaderMaterial({ uniforms: U, vertexShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: `${place}
    uniform sampler2D tColor, tLight; uniform vec3 carAt, carHalf; uniform vec2 step_; uniform float strength;
    vec2 lit(vec2 d) { vec4 l = texture2D(tLight, at + d * step_); return l.b > 0.5 ? l.rg : vec2(0.0); }
    void main() {
      vec4 c = texture2D(tColor, at); if (c.a <= 0.0) { gl_FragColor = vec4(0.0); return; }
      vec2 l = lit(vec2(0.0)) * 2.0 + lit(vec2(1.0, 0.0)) + lit(vec2(-1.0, 0.0)) + lit(vec2(0.0, 1.0)) + lit(vec2(0.0, -1.0)); // edges share their neighbours' light, as their colour does
      float open = l.g > 0.0 ? clamp(l.r / l.g, 0.0, 1.0) : 1.0;
      vec3 inside = smoothstep(vec3(0.03), vec3(-0.01), abs(world(at) - carAt) - carHalf); open = mix(open, 0.68 + 0.32 * open, inside.x * inside.y * inside.z); // the cabin has its own lamps
      gl_FragColor = vec4(c.rgb / c.a * mix(vec3(1.0), mix(vec3(0.13, 0.14, 0.165), vec3(1.09, 1.075, 1.05), open), strength), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a);
    }` });

  // While the view rests, slightly shifted pictures are averaged as well.
  const blend = new THREE.ShaderMaterial({ uniforms: U, vertexShader, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor, fragmentShader: 'uniform sampler2D tColor; varying vec2 at; void main() { gl_FragColor = texture2D(tColor, at); }' });
  let proven = 0, picture, past, next, maps, calm, tile = 0, model, dirty = true, movers = [], reach = new THREE.Sphere(), index = 0, still = 0, strength = 0, last = 0, carY = 0, signature = '', on = true, level = able ? 'wait' : 'off';
  const times = [], pastView = new THREE.Matrix4();
  const free = () => { for (const t of [picture, past, next, maps, calm]) { t?.depthTexture?.dispose(); t?.dispose(); } picture = past = next = maps = calm = null; };
  function targets(w, h) {
    if (picture?.width === w && picture.height === h) return; free();
    const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    picture = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    calm = new THREE.WebGLRenderTarget(w, h, half); past = new THREE.WebGLRenderTarget(w, h, half); next = new THREE.WebGLRenderTarget(w, h, half); tile = stage.clientWidth < 700 ? 512 : 1024;
    maps = new THREE.WebGLRenderTarget(tile * 4, tile * 2, { depthTexture: new THREE.DepthTexture(tile * 4, tile * 2, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); still = 0;
    renderer.setRenderTarget(past); renderer.clear(); renderer.setRenderTarget(null);
  }
  /** Everything solid, merged into one mesh per moving part so testing a light direction stays cheap. */
  function gather() {
    dirty = false; for (const c of movers) c.mesh.geometry.dispose(); casters.clear(); movers = []; model = stage._object; if (!model) return;
    const rig = model.userData.rig, own = new Map([[rig.car, []], [rig.cwt, []], [model, []]]); if (rig.floors.length <= 12) for (const d of [...rig.hoistDoors, ...rig.carDoors]) own.set(d.mesh, []);
    model.updateMatrixWorld(true); const back = new Map([...own.keys()].map(o => [o, new THREE.Matrix4().copy(o.matrixWorld).invert()])), one = new THREE.Matrix4();
    model.traverseVisible(o => {
      const p = o.geometry?.attributes?.position; if (!o.isMesh || !p || SKIP.test(o.name) || Array.isArray(o.material) || !o.material.visible || o.material.transparent) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); let mover = o; while (!own.has(mover)) mover = mover.parent;
      const base = m.multiplyMatrices(back.get(mover), o.matrixWorld).clone(), n = o.isInstancedMesh ? o.count : 1;
      for (let i = 0; i < n; i++) { const at = o.isInstancedMesh ? (o.getMatrixAt(i, one), new THREE.Matrix4().multiplyMatrices(base, one)) : base; if (o.geometry.boundingSphere.radius * at.getMaxScaleOnAxis() < 0.03) continue; own.get(mover).push([o.geometry, at]); }
    });
    for (const [mover, list] of own) {
      let points = 0, corners = 0; for (const [g] of list) { points += g.attributes.position.count; corners += g.index ? g.index.count : g.attributes.position.count; } if (!points) continue;
      const position = new Float32Array(points * 3), order = new Uint32Array(corners); let a = 0, b = 0;
      for (const [g, at] of list) { const p = g.attributes.position, start = a; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(at).toArray(position, a * 3); a++; } if (g.index) for (let i = 0; i < g.index.count; i++) order[b++] = start + g.index.getX(i); else for (let i = 0; i < p.count; i++) order[b++] = start + i; }
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setIndex(new THREE.BufferAttribute(order, 1)); geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, caster); mesh.matrixAutoUpdate = false; casters.add(mesh); movers.push({ mover, mesh }); if (mover === model) reach.copy(geometry.boundingSphere).applyMatrix4(model.matrixWorld);
    }
  }
  const sun = new THREE.Vector3(), tangent = new THREE.Vector3(), other = new THREE.Vector3();
  function aim(i) { // six directions around the sky and floor, two inside the sun
    const k = index++, a = (0.5 + k * 0.7548776662466927) % 1, b = (0.5 + k * 0.5698402909980532) % 1, turn = b * Math.PI * 2, L = U.light.value[i];
    if (i % 4 === 3) { const r = 0.1 * Math.sqrt(a); v.copy(sun).addScaledVector(tangent, r * Math.cos(turn)).addScaledVector(other, r * Math.sin(turn)).normalize(); L.w = 0.62; } else { const y = 1 - 1.75 * a, r = Math.sqrt(1 - y * y); v.set(r * Math.cos(turn), y, r * Math.sin(turn)); L.w = y > 0 ? 0.7 + 0.4 * y : 0.32; }
    L.x = v.x; L.y = v.y; L.z = v.z;
  }
  function shine(camera) {
    for (const { mover, mesh } of movers) mesh.matrixWorld.copy(mover.matrixWorld);
    const target = stage._controls.target, zoom = camera.position.distanceTo(target) * Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.aspect) * 1.5, radius = Math.min(reach.radius * 1.02, Math.max(1.6, zoom)), centre = other.clone().copy(target).lerp(reach.center, Math.min(1, radius / reach.radius) ** 4), depth = centre.distanceTo(reach.center) + reach.radius * 1.4 + 2;
    sun.copy(stage._key.position).sub(stage._key.target.position).normalize(); tangent.set(sun.z, 0, -sun.x).normalize(); other.crossVectors(sun, tangent);
    Object.assign(lamp, { left: -radius, right: radius, top: radius, bottom: -radius, near: 0.01, far: depth * 2 }); lamp.updateProjectionMatrix(); U.texel.value = 2 * radius / tile;
    const wasClear = renderer.autoClear; renderer.autoClear = false; maps.viewport.set(0, 0, tile * 4, tile * 2); renderer.setRenderTarget(maps); renderer.clear();
    for (let i = 0; i < TILES; i++) {
      aim(i); const L = U.light.value[i]; lamp.position.set(L.x, L.y, L.z).multiplyScalar(depth).add(centre); lamp.up.set(0, Math.abs(L.y) > 0.95 ? 0 : 1, Math.abs(L.y) > 0.95 ? 1 : 0); lamp.lookAt(centre); lamp.updateMatrixWorld();
      U.toMap.value[i].multiplyMatrices(toUnit, lamp.projectionMatrix).multiply(lamp.matrixWorldInverse); maps.viewport.set((i % 4) * tile, Math.floor(i / 4) * tile, tile, tile); renderer.setRenderTarget(maps); renderer.render(casters, lamp);
    }
    renderer.autoClear = wasClear;
  }
  const pass = (material, target) => { sheet.material = material; renderer.setRenderTarget(target); renderer.render(screen, flat); };
  const plain = () => renderer.render(stage._scene, stage._camera);

  /** One picture. Returns early when nothing has moved and the light has settled, which also saves battery. */
  function render() {
    const now = performance.now(), took = now - last; last = now; if (document.visibilityState === 'visible' && took < 4000) { times.push(took); if (times.length > 14) times.shift(); }
    const camera = stage._camera, usual = times.length === 14 ? [...times].sort((a, b) => a - b)[7] : 0;
    if (level === 'wait' && usual) level = usual < 60 ? 'live' : 'off'; else if (level === 'live' && usual > 55) level = 'rest'; else if (level === 'rest' && usual > 220) level = 'off';
    if (level === 'wait' || level === 'off' || !on || !camera.isPerspectiveCamera || !stage._object) { if (strength) { strength = 0; onStrength?.(0); } plain(); return; }
    renderer.getDrawingBufferSize(size); const fresh = picture?.width !== size.x || picture.height !== size.y; targets(size.x, size.y); if (dirty || model !== stage._object) { gather(); still = 0; }
    camera.updateMatrixWorld(); const rig = model.userData.rig, y = rig.car.position.y, d = rig.dims, sign = `${camera.matrixWorld.elements.map(n => n.toFixed(5))}|${camera.projectionMatrix.elements.map(n => n.toFixed(5))}|${y.toFixed(4)}|${rig.carDoors[0]?.mesh.position.x.toFixed(4)}`;
    const moved = sign !== signature; signature = sign; still = moved || fresh ? 0 : still + 1; if (still > ENOUGH && strength === 1) return;
    // Slower devices show the traced light only once the picture rests.
    const wanted = level === 'live' || still > 6 ? 1 : 0, was = strength; strength = wanted ? Math.min(1, strength + (level === 'live' ? 0.08 : 0.05)) : Math.max(0, strength - 0.25); if (strength !== was) onStrength?.(strength);
    if (!strength) { plain(); return; }
    const still_ = Math.min(still, ENOUGH), straight = m.copy(camera.projectionMatrix).clone(), e = camera.projectionMatrix.elements;
    if (still_) { e[8] += (((0.5 + still_ * 0.7548776662466927) % 1) - 0.5) * 2 / size.x; e[9] += (((0.5 + still_ * 0.5698402909980532) % 1) - 0.5) * 2 / size.y; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
    renderer.setRenderTarget(picture); plain();
    U.carAt.value.set(0, rig.yc + y + d.CH / 2 + model.position.y, d.zc); U.carHalf.value.set(d.cw / 2 + 0.03, d.CH / 2 + 0.03, d.cd / 2 + 0.03); U.carMoved.value = y - carY; carY = y;
    U.tDepth.value = picture.depthTexture; U.tColor.value = picture.texture; U.rest.value = still_ && !fresh ? 1 : 0; U.toWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); U.eye.value.setFromMatrixPosition(camera.matrixWorld);
    if (still <= ENOUGH) {
      shine(camera); U.tMaps.value = maps.depthTexture; U.tPast.value = past.texture; U.toPast.value.copy(pastView); U.step_.value.set(1 / size.x, 1 / size.y); U.keep.value = still ? ENOUGH : 14;
      pass(trace, next); [past, next] = [next, past]; pastView.multiplyMatrices(straight, camera.matrixWorldInverse); U.pastEye.value.copy(U.eye.value);
    }
    camera.projectionMatrix.copy(straight); camera.projectionMatrixInverse.copy(straight).invert();
    const cleared = renderer.autoClear; renderer.autoClear = false; blend.blendAlpha = 1 / (still_ + 1); pass(blend, calm); renderer.autoClear = cleared; U.tColor.value = calm.texture;
    U.tLight.value = past.texture; U.strength.value = strength; pass(finish, null);
    if (proven < 3 && ++proven && gl.getError()) { level = 'off'; strength = 0; onStrength?.(0); free(); plain(); } // unsupported graphics: keep the ordinary picture
  }
  const loop = () => { stage._controls.update(); render(); }; stage._loop = loop; renderer.setAnimationLoop(loop);
  return { refresh() { dirty = true; still = 0; }, setOn(value) { on = value; still = 0; }, /** For checks and pictures on machines without a graphics card. */ force(value) { level = value; }, get level() { return level; }, get settled() { return still > ENOUGH; } };
}

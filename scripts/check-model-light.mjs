// Step 1 traced light: shade falls where it should, the picture settles and rests, slow machines keep the plain view.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const origin = process.env.MODEL_QA_ORIGIN || 'http://127.0.0.1:4173', browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errors = [];
const lift = { capacity: 450, speed: 1, carW: 1800, carD: 1500, carH: 2400, shaftW: 2500, shaftD: 2100, doorW: 1100, doorH: 2100, pit: 1400, overhead: 4300, floors: 3, floorHeights: [3400, 3400], cabinStyle: 'SC-C08', handrailFinish: 'HR-09', cabinSelected: 1 };
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 640 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(e.message)); page.on('console', c => { if (c.type() === 'error' || /not loaded|WebGL.*error|THREE\.WebGLProgram/i.test(c.text())) errors.push(c.text()); });
  await page.goto(`${origin}/?c=${Buffer.from(JSON.stringify(lift)).toString('base64url')}&panel=0`);
  await page.waitForFunction(() => document.querySelector('three-d-stage')?._object?.userData.dressed, null, { timeout: 45000 });
  await page.evaluate(() => document.querySelector('three-d-stage')._object.userData.dressed);
  if (await page.locator('#playView').getAttribute('aria-pressed') === 'true') await page.locator('#playView').click();
  const url = page.url(), spec = await page.locator('#spec').innerText();
  const names = await page.evaluate(() => { const o = document.querySelector('three-d-stage')._object, has = n => { let found = !!o.getObjectByName(n); if (n.endsWith('_')) o.traverse(x => { found ||= x.isMesh && x.visible && x.name.startsWith(n); }); return found; }; return ['real_motor', 'real_sheave', 'real_cabinet', 'cab_wall_finish_back', 'cab_handrail_back', 'cab_ceiling_finish', 'cab_panel', 'hall_button_real_0', 'real_shaft_', 'real_sling_', 'real_weight_', 'real_front_operator_'].filter(n => !has(n)); });
  if (names.length) throw Error('Modelled parts are missing: ' + names);
  const result = await page.evaluate(async () => {
    const s = document.querySelector('three-d-stage'), r = s._renderer, model = s._object, rig = model.userData.rig, gl = r.getContext(); r.setAnimationLoop(null);
    const read = p => { const v = p.clone(); v.y += model.position.y; v.project(s._camera); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, out = new Uint8Array(4 * 25); gl.readPixels(Math.round((v.x + 1) / 2 * w) - 2, Math.round((v.y + 1) / 2 * h) - 2, 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, out); let sum = 0; for (let i = 0; i < 100; i += 4) sum += out[i] + out[i + 1] + out[i + 2]; return sum / 75; };
    const V = model.position.constructor, wall = y => new V(-rig.dims.W * 0.93, y, rig.dims.zF + 0.2), at = { open: wall(rig.floors[1] + 1.2), shade: wall(rig.floors[2] - 0.42) };
    s.light.force('off'); s._loop(); const plain = { open: read(at.open), shade: read(at.shade) }; const all = () => { const out = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, out); return out; }, first = all();
    s.light.force('live'); let frames = 0; while (!s.light.settled && frames < 90) { s.light.force('live'); s._loop(); frames++; }
    const traced = { open: read(at.open), shade: read(at.shade) }, second = all(), before = r.info.render.frame; let change = 0, solid = 0; for (let i = 0; i < first.length; i += 4) if (first[i + 3] > 250) { solid++; if (Math.abs(first[i + 1] - second[i + 1]) > 12) change++; } for (let i = 0; i < 5; i++) { s.light.force('live'); s._loop(); }
    return { plain, traced, changed: change / solid, frames, settled: s.light.settled, resting: r.info.render.frame === before, gl: gl.getError(), shadowMap: r.shadowMap.enabled };
  });
  if (result.gl || result.shadowMap) throw Error('Graphics state is wrong: ' + JSON.stringify(result));
  if (!result.settled || !result.resting) throw Error('The picture must settle and then stop drawing: ' + JSON.stringify(result));
  if (result.changed < 0.05) throw Error('Traced light made no visible difference: ' + JSON.stringify(result));
  if (result.traced.shade > result.traced.open * 0.88 || result.traced.open < 120) throw Error('The wall under a landing must be shaded and the open wall bright: ' + JSON.stringify(result));
  await page.evaluate(() => { const s = document.querySelector('three-d-stage'); s.light.force('wait'); s._renderer.setAnimationLoop(s._loop); });
  await page.waitForFunction(() => document.querySelector('three-d-stage').light.level !== 'wait', null, { timeout: 45000 });
  if (page.url() !== url || await page.locator('#spec').innerText() !== spec) throw Error('Light must not change the URL or the specification');
  if (errors.length) throw Error('Page errors: ' + errors.join('\n'));
  console.log('PASS traced light', JSON.stringify(result), 'level on this machine:', await page.evaluate(() => document.querySelector('three-d-stage').light.level));
} finally { await browser.close(); }

// Browser check for the 3D cabin: customer picks, quoted reset, ride, dashboard embed and the photo fallback.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const origin = process.env.CABIN_STUDIO_QA_ORIGIN || 'http://127.0.0.1:4192';
const output = new URL('../output/cabin-studio/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const quote = { capacity: 450, speed: 1, carW: 1800, carD: 1500, carH: 2400, doorW: 1100, floors: 3, cabinStyle: 'SC-C-A', cabinSelected: 1 };
const customer = `${origin}/?c=${encode(quote)}&panel=0&page=decoration`;
const open = async (url, setup) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message)); page.setDefaultTimeout(60_000); await setup?.(page);
  await page.goto(url, { waitUntil: 'domcontentloaded' }); return { page, errors, close: () => context.close() };
};
const settled = (page, shown = '') => page.waitForFunction(shown => document.querySelector('.studio-canvas')?.getAttribute('aria-label')?.includes(shown) && !document.querySelector('.decor-preview').classList.contains('is-loading'), shown);
const param = (page, key) => new URL(page.url()).searchParams.get(key);

const only = process.argv[2];
const checks = {
  async 'customer picks, quoted reset and ride'() {
    const { page, errors, close } = await open(customer); await settled(page);
    assert.equal(await page.locator('.decor-preview').evaluate(e => e.classList.contains('is-3d')), true);
    assert.equal(param(page, 'b'), null, 'an unchanged quotation keeps its original link'); const original = page.url();
    assert.match(await page.locator('.picker-facts').textContent(), /450 kg.*1 m\/s.*3 .*floors.*1800 × 1500 × 2400 mm/);
    assert.equal(await page.locator('#manufacturerStep').count() ? await page.locator('#manufacturerStep').isVisible() : false, false, 'factory step stays out of the customer view');
    await page.locator('[data-tab="handrailFinish"]').tap(); await page.locator('[data-pick="HR-19"]').tap(); await page.waitForFunction(() => document.querySelector('.picker-status').textContent.includes('HR-19')); await settled(page);
    assert.match(param(page, 'b'), /^SC-C-A~/); assert.match(await page.locator('.picker-status').textContent(), /HR-19/);
    await page.locator('.decor-preview').screenshot({ path: fileURLToPath(new URL('picked.png', output)) });
    await page.locator('.picker-reset').tap(); await settled(page); assert.equal(page.url(), original, 'reset returns to the quoted link');
    await page.locator('.studio-ride').tap(); await page.waitForFunction(() => document.querySelector('.studio-hud strong').textContent === '3' && document.querySelector('.studio-ride').disabled);
    assert.match(await page.locator('.studio-speed').textContent(), /^1(\.0)? m\/s$/); await page.waitForFunction(() => !document.querySelector('.studio-ride').disabled);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); assert.deepEqual(errors, []); await close();
  },
  async 'a cabin looks the same however the customer reached it'() {
    // Reflections and exposure are worked out per cabin; nothing of the previous cabin may stay behind.
    const picture = async (page, name) => { await page.waitForFunction(() => getComputedStyle(document.querySelector('.studio-canvas')).opacity === '1' && getComputedStyle(document.querySelector('.studio-canvas')).filter === 'none'); return (await page.locator('.studio-canvas').screenshot({ path: fileURLToPath(new URL(`${name}.png`, output)) })).toString('base64'); };
    const wood = `${origin}/?c=${encode({ ...quote, cabinStyle: 'SC-C08' })}&panel=0&page=decoration`;
    const [direct, switched] = await Promise.all([open(wood), open(customer)]); await settled(direct.page, 'SC-C08'); const expected = await picture(direct.page, 'direct');
    await settled(switched.page); await switched.page.locator('[data-pick="SC-C08"]').tap(); await settled(switched.page, 'SC-C08'); const actual = await picture(switched.page, 'switched');
    const difference = await direct.page.evaluate(async ([a, b]) => {
      const pixels = async data => { const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode(); const c = document.createElement('canvas'); c.width = 60; c.height = 60; const x = c.getContext('2d'); x.drawImage(image, 0, 0, 60, 60); return x.getImageData(0, 0, 60, 60).data; };
      const [p, q] = await Promise.all([pixels(a), pixels(b)]); let sum = 0; for (let i = 0; i < p.length; i++) sum += Math.abs(p[i] - q[i]); return sum / (p.length * 0.75);
    }, [expected, actual]);
    console.log(`  average colour difference ${difference.toFixed(2)} of 255`); assert.ok(difference < 1, `the same cabin differs by ${difference.toFixed(1)} of 255`);
    assert.deepEqual([...direct.errors, ...switched.errors], []); await direct.close(); await switched.close();
  },
  async 'when the cabin 3D cannot start, the photo and picker still work'() {
    // The model page takes the first WebGL context; a phone short of memory refuses the second.
    const { page, errors, close } = await open(customer, page => page.addInitScript(() => { let made = 0; const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) && ++made > 1 ? null : get.call(this, kind, ...rest); }; }));
    await page.waitForFunction(() => document.querySelector('.decor-preview')?.classList.contains('no-3d')); await page.waitForFunction(() => { const i = document.querySelector('#decorPreviewImage'); return i.complete && i.naturalWidth > 0; });
    assert.equal(await page.locator('#decorPreviewImage').isVisible(), true); await page.locator('[data-tab="floorFinish"]').tap(); await page.locator('[data-pick="HM-702"]').tap();
    await page.waitForFunction(() => new URL(location.href).searchParams.get('b')); assert.deepEqual(errors, []); await close();
  },
  async 'glass cabins keep their photograph'() {
    const { page, errors, close } = await open(`${origin}/?c=${encode({ ...quote, cabinStyle: 'SSE-210' })}&panel=0&page=decoration`);
    await page.waitForFunction(() => document.querySelector('.decor-preview')?.classList.contains('no-3d')); assert.equal(await page.locator('#decorPreviewImage').isVisible(), true); assert.deepEqual(errors, []); await close();
  },
  async 'the dashboard embed opens on the photo, without the customer panel'() {
    const { page, errors, close } = await open('about:blank', page => page.route(`${origin}/embed-test`, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><iframe src="${origin}/?embed=1&page=decoration&parentOrigin=${encodeURIComponent(origin)}&instanceId=t" style="width:1100px;height:800px"></iframe>` })));
    await page.goto(`${origin}/embed-test`); const frame = page.frameLocator('iframe'); await frame.locator('[data-mode="photo"][aria-pressed="true"]').waitFor();
    assert.equal(await frame.locator('.picker').count(), 0); assert.equal(await frame.locator('.studio-canvas').count(), 0, 'no 3D is loaded until asked for'); assert.deepEqual(errors, []); await close();
  },
};
try {
  const results = await Promise.allSettled(Object.entries(checks).filter(([name]) => !only || name.includes(only)).map(async ([name, run]) => { await run(); console.log(`PASS ${name}`); }));
  const failed = results.filter(r => r.status === 'rejected'); failed.forEach(r => console.error(r.reason)); assert.equal(failed.length, 0);
} finally { await browser.close(); }

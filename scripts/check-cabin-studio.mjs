// Browser check for the 3D cabin: the customer's read-only list, the ride, staff changes, the quotation embed and the photo fallback.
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
const chosen = `${origin}/?c=${encode({ ...quote, cabinStyle: 'SC-C08', ceilingFinish: 'CD-010', floorFinish: 'HM-702', handrailFinish: 'HR-19' })}&panel=0&page=decoration`;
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
  async 'the customer sees what was chosen, cannot change it, and can ride'() {
    const { page, errors, close } = await open(chosen); await settled(page); const original = page.url();
    assert.equal(await page.locator('.decor-preview').evaluate(e => e.classList.contains('is-3d')), true);
    assert.match(await page.locator('.chosen-facts').textContent(), /450\s+kg.*1(\.0)?\s+m\/s.*3\s.*floors.*1800\s×\s1500\s×\s2400\smm/);
    assert.deepEqual(await page.locator('.chosen-list li b').evaluateAll(all => all.map(b => b.textContent).filter(text => /^[A-Z]{2,3}-/.test(text))), ['SC-C08', 'CD-010', 'HM-702', 'HR-19']);
    assert.equal(await page.locator('.chosen button, .chosen input, .chosen select, [data-pick]').count(), 0, 'nothing to select on the customer page');
    assert.equal(await page.locator('#manufacturerStep').isVisible(), false, 'factory step stays out of the customer view');
    await page.locator('.chosen').screenshot({ path: fileURLToPath(new URL('chosen.png', output)) });
    await page.locator('.studio-ride').tap(); await page.waitForFunction(() => document.querySelector('.studio-hud strong').textContent === '3' && document.querySelector('.studio-ride').disabled);
    assert.match(await page.locator('.studio-speed').textContent(), /^1(\.0)? m\/s$/); await page.waitForFunction(() => !document.querySelector('.studio-ride').disabled);
    assert.equal(page.url(), original, 'looking around never changes the link'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); assert.deepEqual(errors, []); await close();
  },
  async 'a cabin looks the same however staff reached it'() {
    // Reflections and exposure are worked out per cabin; nothing of the previous cabin may stay behind.
    const picture = async (page, name) => { await page.waitForFunction(() => getComputedStyle(document.querySelector('.studio-canvas')).opacity === '1' && getComputedStyle(document.querySelector('.studio-canvas')).filter === 'none'); return (await page.locator('.studio-canvas').screenshot({ path: fileURLToPath(new URL(`${name}.png`, output)) })).toString('base64'); };
    const staff = config => `${origin}/?c=${encode(config)}&page=decoration`, wood = staff({ ...quote, cabinStyle: 'SC-C08' });
    const [direct, switched] = await Promise.all([open(wood), open(staff(quote))]); await settled(direct.page, 'SC-C08'); const expected = await picture(direct.page, 'direct');
    await settled(switched.page); await switched.page.locator('#cabinStyle').selectOption('SC-C08'); await settled(switched.page, 'SC-C08'); const actual = await picture(switched.page, 'switched');
    const difference = await direct.page.evaluate(async ([a, b]) => {
      const pixels = async data => { const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode(); const c = document.createElement('canvas'); c.width = 60; c.height = 60; const x = c.getContext('2d'); x.drawImage(image, 0, 0, 60, 60); return x.getImageData(0, 0, 60, 60).data; };
      const [p, q] = await Promise.all([pixels(a), pixels(b)]); let sum = 0; for (let i = 0; i < p.length; i++) sum += Math.abs(p[i] - q[i]); return sum / (p.length * 0.75);
    }, [expected, actual]);
    console.log(`  average colour difference ${difference.toFixed(2)} of 255`); assert.ok(difference < 1, `the same cabin differs by ${difference.toFixed(1)} of 255`);
    assert.deepEqual([...direct.errors, ...switched.errors], []); await direct.close(); await switched.close();
  },
  async 'when the cabin 3D cannot start, the photo and the list still work'() {
    // The model page takes the first WebGL context; a phone short of memory refuses the second.
    const { page, errors, close } = await open(customer, page => page.addInitScript(() => { let made = 0; const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) && ++made > 1 ? null : get.call(this, kind, ...rest); }; }));
    await page.waitForFunction(() => document.querySelector('.decor-preview')?.classList.contains('no-3d')); await page.waitForFunction(() => { const i = document.querySelector('#decorPreviewImage'); return i.complete && i.naturalWidth > 0; });
    assert.equal(await page.locator('#decorPreviewImage').isVisible(), true); assert.match(await page.locator('.chosen-list').textContent(), /SC-C-A/); assert.deepEqual(errors, []); await close();
  },
  async 'a glass cabin opens from the outside, looks out while it rides and ends at the doors'() {
    const { page, errors, close } = await open(`${origin}/?c=${encode({ ...quote, cabinStyle: 'SSE-240' })}&panel=0&page=decoration`); await settled(page, 'SSE-240'); const original = page.url();
    const views = page.locator('[data-view]:visible'), pressed = view => page.waitForFunction(view => document.querySelector('[data-view][aria-pressed="true"]')?.dataset.view === view, view);
    assert.deepEqual(await views.evaluateAll(all => all.map(b => b.dataset.view)), ['corner', 'doors', 'back', 'landing']); await pressed('corner');
    await page.locator('.studio-ride').tap(); await pressed('back'); await pressed('doors'); await page.waitForFunction(() => !document.querySelector('.studio-ride').disabled);
    assert.equal(page.url(), original); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); assert.deepEqual(errors, []); await close();
  },
  async 'staff can go between ordinary and glass cabins'() {
    const { page, errors, close } = await open(`${origin}/?c=${encode(quote)}&page=decoration`); await settled(page, 'SC-C-A'); const first = () => page.locator('[data-view]').first().getAttribute('data-view'), room = await first();
    for (const [id, view] of [['SC-H224', 'corner'], ['SC-C61', room]]) { await page.locator('#cabinStyle').selectOption(id); await settled(page, id); assert.equal(await first(), view, id); assert.equal(await page.locator('.decor-preview').evaluate(e => e.classList.contains('is-3d')), true, id); }
    assert.deepEqual(errors, []); await close();
  },
  async 'the dashboard embed opens on the photo, without the customer panel'() {
    const { page, errors, close } = await open('about:blank', page => page.route(`${origin}/embed-test`, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><iframe src="${origin}/?embed=1&page=decoration&parentOrigin=${encodeURIComponent(origin)}&instanceId=t" style="width:1100px;height:800px"></iframe>` })));
    await page.goto(`${origin}/embed-test`); const frame = page.frameLocator('iframe'); await frame.locator('[data-mode="photo"][aria-pressed="true"]').waitFor();
    assert.equal(await frame.locator('.chosen').count(), 0); assert.equal(await frame.locator('.studio-canvas').count(), 0, 'no 3D is loaded until asked for'); assert.deepEqual(errors, []); await close();
  },
};
try {
  const results = await Promise.allSettled(Object.entries(checks).filter(([name]) => !only || name.includes(only)).map(async ([name, run]) => { await run(); console.log(`PASS ${name}`); }));
  const failed = results.filter(r => r.status === 'rejected'); failed.forEach(r => console.error(r.reason)); assert.equal(failed.length, 0);
} finally { await browser.close(); }

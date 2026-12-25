// Browser check for what staff enter and keep: door height, floors not all measured, job, Save and Saved lifts, and what a customer then sees.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const origin = process.env.MODEL_QA_ORIGIN || 'http://127.0.0.1:4192', output = new URL('../output/lift-entry/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url'), decode = url => JSON.parse(Buffer.from(new URL(url).searchParams.get('c'), 'base64url').toString());
const quote = { project: 'Test Tower', liftNo: 'L-01', capacity: 1000, speed: 1.5, elevatorType: 'mrl', roping: 2, carW: 1400, carD: 1600, carH: 2400, doorW: 900, doorH: 2100, shaftW: 2100, shaftD: 2000, pit: 1500, overhead: 4500, floors: 4, floorToFloor: 3400, cabinStyle: 'SC-C08', cabinSelected: 1 };
const start = async (viewport = { width: 1440, height: 900 }) => {
  const context = await browser.newContext({ viewport }), page = await context.newPage(), errors = []; page.setDefaultTimeout(60_000); page.on('pageerror', error => errors.push(error.message));
  const open = async url => { await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => document.querySelector('three-d-stage')?._object?.userData.modelDetails); if (await page.locator('#play').isVisible()) await page.evaluate(() => { const button = document.getElementById('play'); if (button.textContent === 'Pause') button.click(); }); };
  return { page, open, close: async () => { assert.deepEqual(errors, []); await context.close(); } };
};
const spec = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#spec > div')].filter(row => !row.hidden).map(row => [row.querySelector('dt').textContent, row.querySelector('dd').textContent])));
// The page redraws 250 ms after typing. A later timer in the page itself can only fire after that redraw, however busy the computer is.
const settled = page => page.evaluate(() => new Promise(done => setTimeout(() => setTimeout(done, 150), 350))), saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('schneider.lifts.v1') || '[]'));
const checks = {
  async 'door height: typed, drawn, sent and refused when it cannot be a door'() {
    const { page, open, close } = await start(); await open(`${origin}/?c=${encode(quote)}`); assert.equal(await page.locator('#doorH').inputValue(), '2100');
    await page.locator('#doorH').fill('2350'); await settled(page); assert.equal((await spec(page)).Door, '900 wide × 2,350 high'); assert.equal(decode(page.url()).doorH, 2350);
    const leaf = await page.evaluate(() => document.querySelector('three-d-stage')._object.userData.rig.params.doorH); assert.equal(leaf, 2350);
    await page.locator('#doorH').fill('23'); await settled(page); assert.equal(await page.locator('#doorHError').isVisible(), true); assert.equal(decode(page.url()).doorH, 2350);
    await page.locator('#doorH').fill('2000'); await settled(page); assert.equal(await page.locator('#doorHError').isVisible(), false); const link = await page.evaluate(() => { document.getElementById('qr').click(); const url = document.getElementById('qrUrl').textContent; document.getElementById('qrClose').click(); return url; });
    await open(link); assert.equal((await spec(page)).Door, '900 wide × 2,000 high', 'the customer sees the same height'); await close();
  },
  async 'floors: total travel and one measured floor are enough for twenty stops'() {
    const { page, open, close } = await start(); await open(`${origin}/?c=${encode({ ...quote, floors: 20 })}`);
    await page.locator('#floorHeightMode').selectOption('part'); await page.locator('#travelMeasured').fill('66613'); await page.locator('#floorSummary').click(); await page.locator('#fh0').fill('4500'); await settled(page);
    assert.match(await page.locator('#floorSummary').textContent(), /1 of 19/); assert.match(await page.locator('#floorModeHelp').textContent(), /18 floors not measured/); assert.equal(await page.locator('#fh1').inputValue(), '');
    let rows = await spec(page); assert.equal(rows['Travel / stops'], '66,613 mm / 20'); assert.equal(rows['Floor 1 → 2'], '4,500'); assert.match(rows['Floor 2 → 20'], /^About 3,45\d each, not measured$/);
    await page.locator('.model-sidebar').screenshot({ path: fileURLToPath(new URL('floors.png', output)) });
    const config = decode(page.url()); assert.equal(config.floorHeightMode, 'individual'); assert.equal(config.floorHeights.reduce((a, b) => a + b, 0), 66613); assert.equal(config.unmeasured.floors.length, 18);
    await page.reload(); await page.waitForFunction(() => document.querySelector('three-d-stage')?._object); assert.equal(await page.locator('#floorHeightMode').inputValue(), 'part'); assert.equal(await page.locator('#travelMeasured').inputValue(), '66613'); assert.deepEqual([await page.locator('#fh0').inputValue(), await page.locator('#fh1').inputValue()], ['4500', '']); assert.deepEqual(await spec(page), rows);
    await page.locator('#manufacturerStep').click(); assert.match(await page.locator('#manufacturerChecks').textContent(), /18 of 19 floor heights are not measured/); assert.match(await page.locator('#manufacturerSheets').textContent(), /≈345/);
    await page.locator('#modelStep').click(); await page.locator('#travelMeasured').fill(''); await settled(page); rows = await spec(page); assert.match(rows['Travel / stops'], /^About /);
    await page.locator('#floorHeightMode').selectOption('uniform'); await settled(page); assert.equal((await spec(page))['Travel / stops'], '64,600 mm / 20'); await close();
  },
  async 'job: duplex and modernization reach the customer and the factory drawing'() {
    const { page, open, close } = await start(); await open(`${origin}/?c=${encode(quote)}`); const plain = await spec(page); assert.ok(!('Work' in plain) && !('Lifts' in plain)); assert.ok(!('job' in decode(page.url())));
    await page.locator('#jobLifts').selectOption('2'); await page.locator('#jobWork').selectOption('modernization'); await page.locator('[data-keep="carRails"]').check(); await settled(page); const rows = await spec(page);
    assert.deepEqual([rows.Work, rows.Lifts, rows['Existing parts that stay']], ['Modernization', 'Duplex, 2 identical lifts', 'Car guide rails']);
    const link = await page.evaluate(() => { document.getElementById('qr').click(); const url = document.getElementById('qrUrl').textContent; document.getElementById('qrClose').click(); return url; });
    await page.locator('#manufacturerStep').click(); for (const button of await page.locator('#manufacturerViews button').all()) { await button.click(); assert.equal(await page.locator('#manufacturerSheets svg').count(), 1); } await page.locator('#manufacturerViews [data-view="all"]').click();
    assert.match(await page.locator('#manufacturerSheets').textContent(), /Total shaft W 4400\*/); await page.screenshot({ path: fileURLToPath(new URL('factory.png', output)) });
    await open(link); assert.deepEqual(await spec(page), rows); await open(`${origin}/?c=${encode({ ...quote, manufacturer: { layout: 'duplex', divider: 180, fields: {} } })}`); assert.equal(await page.locator('#jobLifts').inputValue(), '2', 'older duplex links'); await close();
  },
  async 'saved lifts: from a link by itself, typed with Save, searched, opened, deleted'() {
    const { page, open, close } = await start(); await open(`${origin}/`); assert.match(await page.locator('.save-status').textContent(), /Not saved yet/); assert.equal((await saved(page)).length, 0);
    await page.locator('#project').fill('Typed House'); await page.locator('#capacity').fill('630'); await settled(page); assert.equal((await saved(page)).length, 0, 'a typed lift waits for Save'); await page.locator('#saveLift').click(); assert.match(await page.locator('.save-status').textContent(), /^Saved today/);
    await page.locator('#pit').fill('1550'); await settled(page); assert.match(await page.locator('.save-status').textContent(), /Changes not saved/); await page.reload(); await page.waitForFunction(() => document.querySelector('three-d-stage')?._object); await settled(page); assert.equal((await saved(page)).length, 1, 'reloading a typed lift does not count as opening one');
    await open(`${origin}/?c=${encode(quote)}`); let list = await saved(page); assert.deepEqual(list.map(entry => entry.config.project), ['Test Tower', 'Typed House']); await open(`${origin}/?c=${encode(quote)}`); assert.equal((await saved(page)).length, 2, 'the same quotation is kept once');
    await page.locator('#shaftW').fill('2150'); await settled(page); await page.locator('#shaftW').fill('2200'); await settled(page); list = await saved(page); assert.deepEqual(list.map(entry => entry.config.shaftW), [2200, 2100, 2500], 'the quoted numbers stay, the changed ones are kept beside them');
    await page.locator('#savedLifts').click(); await page.locator('#liftSearch').fill('typed 630'); assert.equal(await page.locator('#savedList li').count(), 1); await page.locator('#savedDialog').screenshot({ path: fileURLToPath(new URL('search.png', output)) });
    await page.locator('#liftSearch').fill('zzz'); assert.match(await page.locator('.saved-note').textContent(), /No saved lift matches/); await page.locator('#liftSearch').fill(''); assert.equal(await page.locator('#savedList li').count(), 3); await page.screenshot({ path: fileURLToPath(new URL('saved.png', output)) });
    await page.locator('#savedList li').nth(2).getByRole('button', { name: /Delete/ }).click(); assert.equal((await saved(page)).length, 2); await page.getByRole('button', { name: 'Undo' }).click(); assert.equal((await saved(page)).length, 3);
    await page.locator('#savedList .saved-open').nth(2).click(); await page.waitForFunction(() => document.getElementById('project')?.value === 'Typed House' && document.querySelector('three-d-stage')?._object); assert.equal(await page.locator('#capacity').inputValue(), '630'); assert.equal((await saved(page)).length, 3); await close();
  },
  async 'customers: nothing is kept on their phone; a staff phone keeps the quotation it scans'() {
    const customer = await start({ width: 390, height: 844 }), url = `${origin}/?c=${encode(quote)}&panel=0`; await customer.open(url); assert.equal((await saved(customer.page)).length, 0); assert.equal(await customer.page.locator('#saveBar').isVisible(), false); await customer.close();
    const staff = await start({ width: 390, height: 844 }); await staff.open(`${origin}/`); for (const id of ['#saveLift', '#savedLifts']) { const box = await staff.page.locator(id).boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 390 && box.height >= 44, id); } assert.equal(await staff.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'the staff page fits a phone');
    await staff.open(url); assert.deepEqual((await saved(staff.page)).map(entry => entry.config.project), ['Test Tower']); assert.equal(await staff.page.locator('#saveBar').isVisible(), false); await staff.close();
  },
  async 'Thai for staff: every page, while typing, and back to English with the same link'() {
    const { page, open, close } = await start(); await open(`${origin}/?c=${encode({ ...quote, project: 'Plan', floors: 3 })}`); const url = page.url(), english = await spec(page);
    assert.equal(await page.locator('#language').textContent(), 'ไทย'); await page.locator('#language').click(); assert.equal(await page.locator('label[for="doorH"]').textContent(), 'ความสูงประตู'); assert.equal(await page.locator('#saveLift').textContent(), 'บันทึก');
    let rows = await spec(page); assert.equal(rows['ชื่อโครงการ'], 'Plan', 'names are never translated'); assert.equal(rows['ประตู'], 'กว้าง 900 × สูง 2,100'); assert.equal(page.url(), url);
    await page.locator('#pit').fill('1000'); await page.locator('#doorH').fill('2200'); await settled(page); rows = await spec(page); assert.equal(rows['ประตู'], 'กว้าง 900 × สูง 2,200'); assert.match(await page.locator('#notes').textContent(), /บ่อตื้นขนาดนี้ต้องให้วิศวกรตรวจ/); await page.locator('#pit').fill('1500'); await page.locator('#doorH').fill('2100'); await settled(page);
    // Whatever Latin text is left must be a code, a unit, a name, or stand beside its own Thai.
    const left = () => page.evaluate(() => { const found = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walker.nextNode()) { const node = walker.currentNode, box = node.parentElement; if (box.closest('script,style,svg,[translate="no"],body [lang="th"],body [lang="en"],option,.manufacturer-sheets') || !box.checkVisibility()) continue; if ([box, box.parentElement].some(e => [...e.children].some(child => child.lang === 'th'))) continue; if (/[A-Za-z]{4,}/.test(node.data) && !/[\u0e00-\u0e7f]/.test(node.data) && !/^[A-Z0-9-]+$/.test(node.data.trim())) found.push(node.data.trim()); } return found; });
    assert.deepEqual(await left(), []); await page.screenshot({ path: fileURLToPath(new URL('thai-model.png', output)) });
    await page.locator('#decorationStep').click(); assert.deepEqual(await left(), []); await page.locator('#manufacturerStep').click(); assert.deepEqual(await left(), []); assert.match(await page.locator('#manufacturerSheets').textContent(), /Elevator specification/, 'the factory reads English'); await page.screenshot({ path: fileURLToPath(new URL('thai-factory.png', output)) });
    await page.locator('#modelStep').click(); await page.locator('#savedLifts').click(); await page.locator('#liftSearch').fill('ไม่มีห้องเครื่อง'); assert.ok(await page.locator('#savedList li').count() > 0, 'Thai words find lifts too'); assert.deepEqual(await left(), []); await page.keyboard.press('Escape');
    await page.reload(); await page.waitForFunction(() => document.querySelector('three-d-stage')?._object); assert.equal(await page.locator('#language').textContent(), 'EN', 'the choice is remembered'); await page.locator('#language').click(); await settled(page); assert.deepEqual(await spec(page), english); assert.deepEqual(decode(page.url()), decode(url));
    await page.locator('#language').click(); await open(`${origin}/?c=${encode(quote)}&panel=0`); assert.equal(await page.locator('#language').isVisible(), false); assert.ok('Capacity' in await spec(page), 'the customer page does not change'); await close();
  },
};
try {
  const only = process.argv[2], results = await Promise.allSettled(Object.entries(checks).filter(([name]) => !only || name.includes(only)).map(async ([name, run]) => { await run(); console.log(`PASS ${name}`); }));
  const failed = results.filter(result => result.status === 'rejected'); failed.forEach(result => console.error(result.reason)); assert.equal(failed.length, 0);
} finally { await browser.close(); }

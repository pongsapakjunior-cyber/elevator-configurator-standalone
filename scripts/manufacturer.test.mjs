import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FACTORY_FIELDS, manufacturerModel, renderManufacturerSheets, sanitizeManufacturer, usedManufacturer, jobOf } from '../assets/manufacturer.mjs';
import { factoryViews, renderFactoryView } from '../assets/factory-drawing.mjs';
import { factoryGeometry } from '../assets/factory-geometry.mjs';
import { DRAWN, typicalFactory } from '../assets/factory-data.mjs';

// Technical test lift, no real project.
const lift = { project: 'โครงการทดสอบ', modelName: 'SEL(MRL)1000', elevatorType: 'mrl', capacity: 1000, speed: 1, roping: 2, carW: 1400, carD: 1600, carH: 2400, doorW: 900, doorH: 2100, doorType: 'center', doorPanels: 2, entrances: 1, shaftW: 2100, shaftD: 2000, pit: 1500, overhead: 4500, floors: 7, floorToFloor: 4000 };
const mr = { ...lift, modelName: '', elevatorType: 'mr', capacity: 1150, carW: 1600, shaftW: 2060, shaftD: 2260, pit: 2060, overhead: 5340, floors: 18 };
const variants = { mrl: lift, mr, direct: { ...mr, roping: 1 }, duplex: { ...mr, job: { lifts: 2 } }, duplexMrl: { ...lift, job: { lifts: 2 } }, modernization: { ...lift, job: { modernization: true, keep: ['carRails', 'cwtRails', 'machine'] } }, through: { ...mr, entrances: 2 }, side: { ...lift, doorType: 'side', doorPanels: 3 }, home: { ...lift, capacity: 320, speed: 0.4, carW: 900, carD: 1100, doorW: 700, shaftW: 1450, shaftD: 1500, pit: 600, overhead: 3300, floors: 2 }, tall: { ...mr, floors: 40 }, empty: {} };
const sheet = config => { const sheets = renderManufacturerSheets(config); assert.equal(sheets.length, 1, 'one combined drawing'); return sheets[0]; };
const texts = svg => [...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map(match => match[1]);
const bound = (svg, attribute, key) => [...svg.matchAll(new RegExp(`<text\\b[^>]*\\b${attribute}="${key}"[^>]*>([^<]*)</text>`, 'g'))].map(match => match[1]);
const shows = (svg, attribute, expected) => { for (const [key, value] of Object.entries(expected)) { const found = bound(svg, attribute, key); assert.ok(found.length && found.every(text => text.endsWith(value)), `${key}: expected ${value}, drawn ${found.join(' / ') || 'nothing'}`); } };

test('every kind of lift gives one clean sheet and clean single views', () => {
  for (const [name, config] of Object.entries(variants)) {
    const before = JSON.stringify(config), svg = sheet(config), model = manufacturerModel(config);
    for (const drawing of [svg, ...factoryViews(model).map(([view]) => renderFactoryView(model, FACTORY_FIELDS, view))]) {
      assert.equal(drawing.match(/<svg\b/g).length, 1, name); assert.doesNotMatch(drawing, /NaN|undefined|Infinity|\[object/, name); assert.doesNotMatch(drawing, /<script|<foreignObject|https?:\/\/(?!www\.w3\.org)/, name);
    }
    assert.match(svg, /FOR MANUFACTURER REVIEW/); assert.match(svg, /NOT FOR CONSTRUCTION/); assert.equal(JSON.stringify(config), before, 'the caller’s lift is not changed');
  }
});
test('typed sizes appear everywhere exactly as entered', () => {
  const svg = sheet({ ...lift, shaftW: 2137, shaftD: 2079, carW: 1433, carD: 1517, carH: 2461, doorW: 973, doorH: 2131, pit: 1523, overhead: 4511, capacity: 1037, speed: 1.25, floors: 4, floorHeightMode: 'individual', floorHeights: [3011, 3127, 3239] });
  shows(svg, 'data-dimension', { shaftW: '2137', shaftD: '2079', carW: '1433', carD: '1517', carH: '2461', doorW: '973', doorH: '2131', pit: '1523', overhead: '4511', travel: '9377' });
  shows(svg, 'data-field', { capacity: '1037', speed: '1.25', travel: '9377', totalHeight: '15411' });
  shows(svg, 'data-floor', { 1: '3011', 2: '3127', 3: '3239', 4: '4511', PIT: '1523' });
});
test('the drawing is to scale: a wider shaft or car moves the lines, not only the numbers', () => {
  const at = change => factoryGeometry(manufacturerModel({ ...lift, ...change }));
  const base = at({}); assert.deepEqual([base.W, base.D, base.carW, base.carD], [2100, 2000, 1400, 1600]);
  assert.equal(at({ shaftW: 2300 }).W, 2300); assert.equal(at({ carD: 1500 }).carRear - at({ carD: 1500 }).carFront, 1500);
  // Same layout as the factory's own sheet for this size: 890 | 1005 | 205 across, 1005 | 995 deep.
  assert.deepEqual([base.carX, base.cwtX - base.carX, base.W - base.cwtX, base.axis, base.D - base.axis], [890, 1005, 205, 1005, 995]);
  assert.equal(base.doorX - base.openingW / 2, 440);
});
test('usual factory values carry a star, typed ones do not, unknown ones say TBC', () => {
  const plain = sheet(lift); shows(plain, 'data-field', { motorModel: '*', motorPower: '*', controller: 'TBC', contractNo: 'TBC' });
  assert.match(plain, /\* Usual value from earlier factory drawings/);
  const typed = sheet({ ...lift, manufacturer: { fields: { motorPower: '7.1', carRG: '1487', r1: '96' } } });
  shows(typed, 'data-field', { motorPower: '7.1', r1: '96' }); shows(typed, 'data-dimension', { carRG: 'Car RG 1487' });
  const direct = sheet({ ...mr, roping: 1 }); shows(direct, 'data-field', { motorModel: 'TBC', motorPower: 'TBC', r1: 'TBC' });
  assert.deepEqual(typicalFactory({}).motorModel, undefined);
});
test('machine room and roping change what is drawn', () => {
  const withRoom = sheet(mr), without = sheet(lift);
  assert.match(withRoom, /M\/R plan layout/); assert.match(withRoom, /M\/R door/); assert.match(without, /Top floor plan layout/); assert.doesNotMatch(without, /M\/R plan layout|M\/R door/);
  assert.match(without, /Roping 2:1/); assert.match(sheet({ ...mr, roping: 1 }), /Roping 1:1/);
});
test('duplex draws two shafts side by side and adds up the bank', () => {
  const svg = sheet(variants.duplex); shows(svg, 'data-dimension', { bankWidth: '4320*', divider: '200*' }); assert.ok(bound(svg, 'data-dimension', 'carW').length >= 2); assert.match(svg, /Duplex, 2 identical lifts/);
  shows(sheet({ ...variants.duplex, manufacturer: { divider: 250 } }), 'data-dimension', { bankWidth: '4370', divider: '250' });
  assert.doesNotMatch(sheet(mr), /data-dimension="bankWidth"/);
  assert.equal(jobOf({ manufacturer: { layout: 'duplex', divider: 200 } }).lifts, 2, 'links made before the job form still open as a duplex');
});
test('a modernization shows which parts stay and does not invent values for them', () => {
  const svg = sheet(variants.modernization); assert.match(svg, /Modernization/); assert.match(svg, /Existing parts that stay/); assert.match(svg, /check every size on site/);
  shows(svg, 'data-field', { motorModel: 'Existing', motorPower: 'Existing', carRail: 'Existing' }); assert.doesNotMatch(sheet(lift), /Existing parts that stay/);
});
test('floors nobody measured are marked, and the measured travel stays plain', () => {
  const heights = [4500, 3400, 3400], part = travel => sheet({ ...lift, floors: 4, floorHeightMode: 'individual', floorHeights: heights, unmeasured: { floors: [1, 2], travel } });
  shows(part(true), 'data-floor', { 1: '4500', 2: '≈3400', 3: '≈3400' }); shows(part(true), 'data-field', { travel: '11300' }); assert.doesNotMatch(bound(part(true), 'data-field', 'travel')[0], /≈/);
  shows(part(false), 'data-field', { travel: '≈11300', totalHeight: '≈17300' }); assert.match(part(true), /2 of 3 floor heights are not measured yet/);
  assert.equal(manufacturerModel({ ...lift, floorHeightMode: 'individual', floorHeights: [3000] }).travel, null); shows(sheet({ ...lift, floorHeightMode: 'individual', floorHeights: [3000] }), 'data-field', { travel: 'TBC', totalHeight: 'TBC' });
});
test('forty floors keep every height on the sheet', () => {
  const heights = Array.from({ length: 39 }, (_, i) => 2801 + i * 7), svg = sheet({ ...mr, floors: 40, floorHeightMode: 'individual', floorHeights: heights });
  heights.forEach((height, i) => shows(svg, 'data-floor', { [i + 1]: String(height) }));
});
test('sizes that do not fit are pointed out, not corrected', () => {
  const issues = change => factoryGeometry(manufacturerModel({ ...lift, ...change })).issues.join(' ');
  assert.equal(issues({}), ''); assert.match(issues({ carW: 2050 }), /leaves no room/); assert.match(issues({ carD: 1950 }), /shaft is 2000 mm deep/); assert.match(issues({ overhead: 3000 }), /above the car roof/); assert.match(issues({ carW: 1700 }), /beside the car/);
});
test('everything supplied is kept, and text cannot break the drawing', () => {
  const fields = Object.fromEntries(FACTORY_FIELDS.map(([key], i) => [key, `E${i}_${key}`])), long = 'รายละเอียด '.repeat(100) + 'LAST';
  const svg = sheet({ ...lift, project: 'New & <Project>', manufacturer: { divider: 200, fields }, job: { lifts: 2 }, quotationContext: { quoteNo: 'QT-1', specifications: [['Requirement', long], ['Second', '<script>alert(1)</script> & "x"']] } }), all = texts(svg).join('').replace(/\s/g, '');
  for (const [key, value] of Object.entries(fields)) assert.ok(all.includes(value), key);
  assert.ok(all.includes(long.replace(/\s/g, ''))); assert.ok(all.includes('QT-1')); assert.match(svg, /New &amp; &lt;Project&gt;/); assert.doesNotMatch(svg, /<script/); assert.match(svg, /&lt;script&gt;/);
});
test('factory entries: unique, optional, trimmed, and only those filled in go into a link', () => {
  assert.equal(new Set(FACTORY_FIELDS.map(([key]) => key)).size, FACTORY_FIELDS.length);
  const state = sanitizeManufacturer({ divider: 200, layout: 'duplex', fields: { motorPower: ' 4.5 ', r1: '', unknown: 'x', motorModel: 'x'.repeat(300) } });
  assert.deepEqual(Object.keys(state.fields).sort(), ['motorModel', 'motorPower']); assert.equal(state.fields.motorPower, '4.5'); assert.equal(state.fields.motorModel.length, 240); assert.deepEqual(sanitizeManufacturer(JSON.parse(JSON.stringify(state))), state);
  assert.equal(sanitizeManufacturer({ divider: -5 }).divider, ''); assert.equal(sanitizeManufacturer({ divider: 3000 }).divider, ''); assert.equal(usedManufacturer(sanitizeManufacturer()), false); assert.equal(usedManufacturer(state), true);
});
test('no decoration choices and no lifting hooks on the factory drawing', () => {
  const svg = sheet({ ...lift, cabinStyle: 'SC-C08', ceilingFinish: 'CD-004', floorFinish: 'MG-03', copFinish: 'COP-01', manufacturer: { fields: { hook: 'LEGACY-2000' } } });
  assert.doesNotMatch(svg, /hook|SC-C08|CD-004|MG-03|COP-01/i); assert.ok(!FACTORY_FIELDS.some(([key, label]) => /hook/i.test(key + label))); assert.ok(DRAWN.sillGap > 0);
});

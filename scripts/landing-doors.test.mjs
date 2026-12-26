import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { LANDING_DOOR_OPTIONS, normalizeLandingDoorFinish } from '../assets/landing-doors.mjs';
import { packSafety, unpackSafety } from '../assets/safety-spec.mjs';
import { packJob, unpackJob } from '../assets/job-scope.mjs';
import { quotedPersons, usualPersons } from '../assets/lift-range.mjs';
import { packUnmeasured, unpackUnmeasured } from '../assets/floor-heights.mjs';

test('landing door catalog contains the eight supplied catalog options and two photo references', () => {
  assert.deepEqual(LANDING_DOOR_OPTIONS.map(item => item.id), [
    'SD-005', 'SD-006', 'SD-007', 'SD-008', 'SD-101', 'SD-102', 'SD-103', 'SD-104', 'LD-GLASS', 'LD-STANDARD',
  ]);
  assert.ok(LANDING_DOOR_OPTIONS.every(item => !('price' in item) && !('dimensions' in item)));
});

test('missing/invalid legacy values remain optional, known values normalize safely', () => {
  for (const value of [undefined, null, '', 'none', 'unknown', '<img>', {}, 0]) assert.equal(normalizeLandingDoorFinish(value), 'none');
  for (const { id } of LANDING_DOOR_OPTIONS) assert.equal(normalizeLandingDoorFinish(` ${id.toLowerCase()} `), id);
});

test('compact v2 key positions stay backward compatible and unselected doors keep legacy payload', async () => {
  const source = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const match = source.match(/const COMPACT_CONFIG_KEYS = \[([\s\S]*?)\n  \];/);
  const keys = Array.from(match[1].matchAll(/'([a-zA-Z]+)'/g), item => item[1]);
  assert.deepEqual(keys.slice(28, 32), ['floorHeights', 'cabinSelected', 'elevatorType', 'landingDoorFinish']);
  assert.deepEqual(keys.slice(32), ['safety', 'persons', 'job', 'unmeasured'], 'new keys go after these, never between');
  assert.equal(keys[21], 'cabinStyle');
  assert.equal(keys[30], 'elevatorType');
});

const span = (source, start, end) => {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from !== -1 && to !== -1, start);
  return source.slice(from, to + end.length);
};
const codecs = source => {
  source = source.replace(/\r\n/g, '\n');
  const context = vm.createContext({ TextEncoder, TextDecoder, btoa, atob, normalizeLandingDoorFinish, packSafety, unpackSafety, packJob, unpackJob, packUnmeasured, unpackUnmeasured, quotedPersons, usualPersons });
  const code = [
    span(source, 'const DEFAULTS = {', '\n};'),
    span(source, 'const COMPACT_CONFIG_KEYS = [', '\n  ];'),
    ...['encodeConfig', 'decodeConfig', 'compactConfigValue', 'encodeCompactConfig', 'decodeCompactConfig'].map(name => span(source, `const ${name} =`, '\n  };')),
    'globalThis.codecs = { encodeConfig, decodeConfig, encodeCompactConfig, decodeCompactConfig };',
  ].join('\n');
  vm.runInContext(code, context, { timeout: 1000 });
  return context.codecs;
};

test('all cabin choices have local images and preserve selections in full and compact links', async () => {
  const source = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const catalog = source.slice(source.indexOf('const CABIN_OPTIONS = ['), source.indexOf('const CEILING_OPTIONS = ['));
  const entries = [...catalog.matchAll(/id: '([^']+)', image: '([^']+)'/g)];
  const expected = ['SC-C-A', 'SC-C-D', 'SC-C05', 'SC-C06', 'SC-C07', 'SC-C08', 'SC-C101', 'SC-C102', 'SC-C103', 'SC-C104',
    'CAR-ELEVATOR', 'BED-ELEVATOR', 'SSE-210', 'SSE-240', 'SC-H206', 'SSE-260',
    'GLASS-SQUARE', 'GLASS-DARK', 'GLASS-WHITE', 'GLASS-ROUND',
    'SC-C61', 'SC-C71', 'SC-C13', 'SC-C042', 'SC-H224', 'SC-H225', 'SC-H226', 'SC-H227',
    'SC-C001', 'SC-C002', 'SC-C003', 'SC-C004', 'SC-C015', 'SC-C037', 'SC-C12', 'SC-C51', 'SC-C52', 'SC-C54', 'SC-C55', 'SC-C56', 'SC-C58', 'SC-C59', 'SC-C72', 'SC-C73',
    'SC-C74', 'SC-C75', 'SC-C76', 'SC-C77', 'SC-C78', 'SC-C79', 'SC-C80', 'SC-H209', 'SC-H212', 'SC-H214', 'SC-H215', 'SC-H216', 'SC-H217', 'SC-H218', 'SC-H219'];
  assert.deepEqual(entries.map(entry => entry[1]), expected);
  const current = codecs(source);
  for (const [, cabinStyle, file] of entries) {
    assert.equal(file, cabinStyle.toLowerCase() + '.webp');
    const bytes = await readFile(new URL('../assets/decorations/' + file, import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    const selection = { cabinStyle, cabinSelected: 1, ceilingFinish: 'CD-004', floorFinish: 'MG-03', landingDoorFinish: 'LD-GLASS' };
    const full = current.decodeConfig(current.encodeConfig(selection));
    const compact = current.decodeCompactConfig(current.encodeCompactConfig(selection));
    for (const [key, value] of Object.entries(selection)) {
      assert.equal(full[key], value);
      assert.equal(compact[key], value);
    }
  }
});

test('shipped codecs retain old QR payloads and round-trip every landing door', async () => {
  const source = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const oldSource = execFileSync('git', ['show', 'cd5ca44:index.html'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
  const old = codecs(oldSource), current = codecs(source);
  const original = { project: 'ประตูชั้น / Tower A', modelName: 'SEL-630', capacity: 630, cabinStyle: 'SC-C101', ceilingFinish: 'CD-003', floorFinish: 'MG-03', elevatorType: 'mrl', floors: 4 };
  const legacy = old.encodeCompactConfig(original);
  assert.equal(current.encodeCompactConfig(original), legacy);
  assert.equal(current.encodeCompactConfig({ ...original, landingDoorFinish: 'none' }), legacy);
  assert.deepEqual(JSON.parse(JSON.stringify(current.decodeCompactConfig(legacy))), JSON.parse(JSON.stringify(old.decodeCompactConfig(legacy))));
  for (const { id } of LANDING_DOOR_OPTIONS) {
    const encoded = current.encodeCompactConfig({ ...original, landingDoorFinish: id });
    const decoded = current.decodeCompactConfig(encoded);
    assert.equal(decoded.landingDoorFinish, id);
    assert.equal(decoded.project, original.project);
    assert.equal(decoded.elevatorType, 'mrl');
    assert.deepEqual(Array.from(current.decodeConfig(encoded)).slice(0, -1), Array.from(current.decodeConfig(legacy)));
    const full = current.decodeConfig(current.encodeConfig({ ...original, landingDoorFinish: id }));
    assert.equal(full.landingDoorFinish, id);
  }
});

test('ordinary lifts keep the code printed on their quotation; new details are added only when used', async () => {
  const source = await readFile(new URL('../index.html', import.meta.url), 'utf8'), current = codecs(source);
  const old = codecs(execFileSync('git', ['show', 'a7c9e41:index.html'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', maxBuffer: 2 ** 24 }));
  const plain = value => JSON.parse(JSON.stringify(value)); let count = 0;
  for (const elevatorType of ['mr', 'mrl']) for (const roping of [1, 2]) for (const [doorType, doorPanels] of [['center', 2], ['center', 4], ['side', 3]]) for (const floors of [{ floors: 3, floorToFloor: 3400 }, { floors: 4, floorHeightMode: 'individual', floorHeights: [4500, 3200, 3300], floorDimensionDisplay: 'hide' }]) for (const landingDoorFinish of ['none', 'SD-104']) {
    const lift = { project: 'ทดสอบ', capacity: 1000, speed: 1.5, elevatorType, roping, doorType, doorPanels, ...floors, cabinStyle: 'SC-C08', cabinSelected: 1, landingDoorFinish }, code = old.encodeCompactConfig(lift);
    assert.equal(current.encodeCompactConfig(lift), code); assert.deepEqual(plain(current.decodeCompactConfig(code)), plain(old.decodeCompactConfig(code))); count++;
  }
  assert.equal(count, 48);
  const extra = { floors: 4, floorHeightMode: 'individual', floorHeights: [4500, 3200, 3200], persons: 17, job: { modernization: true, keep: ['carRails'], lifts: 2 }, unmeasured: { floors: [1, 2], travel: true }, safety: { brochure: 'https://example.com/b.pdf', items: [], extra: [] } };
  const back = plain(current.decodeCompactConfig(current.encodeCompactConfig(extra))); for (const key of Object.keys(extra)) assert.deepEqual(back[key], extra[key], key);
  assert.equal(plain(old.decodeCompactConfig(current.encodeCompactConfig(extra))).floorHeights.length, 3, 'the page now online still opens a new code');
});

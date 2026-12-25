// What staff enter and keep: floor heights, job, speed and load, safety list, saved lifts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { floorLines, packUnmeasured, sanitizeUnmeasured, shareFloors, unpackUnmeasured } from '../assets/floor-heights.mjs';
import { PARTS, isUsualJob, jobText, packJob, sanitizeJob, unpackJob } from '../assets/job-scope.mjs';
import { SPEEDS, isSpeed, metresPerMinute, quotedPersons, speedText, usualPersons } from '../assets/lift-range.mjs';
import { SAFETY_GROUPS, brochureLink, packSafety, sanitizeSafety, unpackSafety } from '../assets/safety-spec.mjs';
import { createHistory, describeLift, staffDevice } from '../assets/lift-history.mjs';

const sum = list => list.reduce((a, b) => a + b, 0);
test('floors: the measured travel stays exact however many floors share it', () => {
  for (const [count, travel, given] of [[19, 64337, []], [19, 64337, [4512]], [2, 6801, []], [39, 117001, [, , 3300, , 2999]]]) {
    const { heights, unmeasured, problem } = shareFloors({ count, travel, given }); assert.equal(sum(heights), travel); assert.equal(heights.length, count); assert.equal(problem, '');
    given.forEach((height, i) => { assert.equal(heights[i], height); assert.ok(!unmeasured.floors.includes(i)); }); assert.equal(unmeasured.travel, true); assert.equal(unmeasured.floors.length, count - given.filter(Boolean).length);
  }
});
test('floors: without a travel the usual height is taken, and numbers that clash are pointed out', () => {
  const usual = shareFloors({ count: 4, usual: 3200, given: ['', 4000] }); assert.deepEqual(usual.heights, [3200, 4000, 3200, 3200]); assert.deepEqual(usual.unmeasured, { floors: [0, 2, 3], travel: false });
  assert.equal(shareFloors({ count: 2, given: [3000, 3100] }).unmeasured, null); assert.match(shareFloors({ count: 2, travel: 7000, given: [3000, 3100] }).problem, /add up to 6100/);
  const short = shareFloors({ count: 3, travel: 5000, usual: 3000, given: [4000] }); assert.match(short.problem, /Check the total travel/); assert.equal(short.unmeasured.travel, false, 'a travel that cannot be right is not shown as measured');
});
test('floors: the short link and the list keep what was not measured', () => {
  for (const value of [{ floors: [0], travel: false }, { floors: [1, 2, 38], travel: true }, { floors: Array.from({ length: 39 }, (_, i) => i), travel: true }]) assert.deepEqual(unpackUnmeasured(packUnmeasured(value)), value);
  for (const bad of [0, null, -4, 1.5, 'x', 1]) assert.equal(unpackUnmeasured(bad), null); assert.equal(packUnmeasured(null), 0); assert.equal(sanitizeUnmeasured({ floors: [9] }, 3), null);
  assert.deepEqual(floorLines([4500, 3400, 3400, 3000], { floors: [1, 2], travel: true }), [['Floor 1 → 2', '4,500'], ['Floor 2 → 4', 'About 3,400 each, not measured'], ['Floor 4 → 5', '3,000']]);
  assert.deepEqual(floorLines([3400, 3400], null), [['Floor 1 → 2', '3,400'], ['Floor 2 → 3', '3,400']]);
});
test('job: every combination survives the short link; one new lift adds nothing', () => {
  assert.equal(packJob({}), 0); assert.ok(isUsualJob(sanitizeJob(null)));
  for (const lifts of [1, 2]) for (const modernization of [false, true]) for (const keep of [[], ['carRails'], PARTS.map(([key]) => key)]) { const job = sanitizeJob({ lifts, modernization, keep }); assert.deepEqual(unpackJob(packJob(job)), job); }
  assert.deepEqual(sanitizeJob({ keep: ['machine'] }).keep, [], 'a new lift keeps no old parts'); assert.equal(jobText(sanitizeJob({ modernization: true, keep: ['machine', 'nonsense'] })).kept, 'Traction machine');
  for (const bad of [-1, 'x', 2 ** 40, null]) assert.ok(isUsualJob(unpackJob(bad)));
});
test('range: speeds and persons as quoted', () => {
  assert.equal(Math.max(...SPEEDS), 2.5); assert.ok(SPEEDS.includes(0.4)); assert.equal(speedText(1), '1.0 m/s'); assert.equal(speedText(1.75), '1.75 m/s'); assert.equal(metresPerMinute(1.5), 90);
  assert.ok(isSpeed('3')); for (const bad of ['', 0, -1, 'fast', 40]) assert.equal(isSpeed(bad), false);
  assert.equal(usualPersons(450), 6); assert.equal(quotedPersons('17'), 17); for (const bad of [0, -3, 2.5, 'x', 999]) assert.equal(quotedPersons(bad), 0);
});
test('safety: only what staff ticked, only https brochures, and no clause numbers', () => {
  const ids = SAFETY_GROUPS.flatMap(group => group.items.map(([id]) => id)), value = { brochure: 'https://example.com/b.pdf', items: ids, extra: ['ราวจับสองด้าน'] };
  assert.equal(new Set(ids).size, ids.length); assert.deepEqual(unpackSafety(packSafety(value)), sanitizeSafety(value)); assert.equal(packSafety(null), 0); assert.equal(sanitizeSafety({ items: ['made-up'] }), null);
  for (const bad of ['javascript:alert(1)', 'http://example.com', 'https://user:pw@example.com', 'x', '']) assert.equal(brochureLink(bad), '');
  assert.doesNotMatch(JSON.stringify(SAFETY_GROUPS), /\b5\.\d+\.\d+/);
});

const store = (limit = Infinity) => { const data = {}; return { data, getItem: key => data[key] ?? null, setItem(key, value) { if (value.length > limit) throw new Error('full'); data[key] = value; } }; };
const lift = (more = {}) => ({ project: 'Test Tower', liftNo: 'L-01', location: 'Bangkok', elevatorType: 'mrl', capacity: 1000, speed: 1, floors: 8, roping: 2, shaftW: 2100, shaftD: 2000, carW: 1400, carD: 1600, doorW: 900, cabinStyle: 'SC-C08', ...more });
const clock = () => { let t = Date.UTC(2026, 0, 1); return () => new Date(t += 60000); };
test('saved lifts: the same numbers are kept once, other numbers beside them', () => {
  const history = createHistory(store(), clock()), first = history.save(lift(), 'link'), again = history.save({ ...lift(), project: 'Test Tower' }, 'link'); assert.equal(first.id, again.id); assert.notEqual(first.saved, again.saved);
  const { project, ...rest } = lift(); assert.equal(history.save({ ...rest, project }, 'manual').id, first.id, 'key order does not matter'); assert.equal(history.list()[0].source, 'manual');
  history.save(lift({ shaftW: 2200 }), 'manual'); assert.deepEqual(history.list().map(entry => entry.config.shaftW), [2200, 2100]);
  const change = history.save(lift({ pit: 1 }), 'link'); history.save(lift({ pit: 2 }), 'link', change.id); assert.deepEqual(history.list().map(entry => entry.config.pit), [2, undefined, undefined]);
});
test('saved lifts: search by name, number, quotation, load, type and finish', () => {
  const history = createHistory(store(), clock()); history.save(lift(), 'link'); history.save(lift({ project: 'บ้านทดสอบ', liftNo: '', elevatorType: 'mr', capacity: 450, roping: 1, job: { lifts: 2 }, quotationContext: { quoteNo: 'QT-7' } }), 'manual'); history.save(lift({ project: 'Old Mall', job: { modernization: true, keep: [] } }), 'manual');
  const names = query => history.search(query).map(entry => entry.config.project).sort();
  assert.deepEqual(names('tower l-01'), ['Test Tower']); assert.deepEqual(names('บ้าน'), ['บ้านทดสอบ']); assert.deepEqual(names('qt-7'), ['บ้านทดสอบ']); assert.deepEqual(names('duplex'), ['บ้านทดสอบ']); assert.deepEqual(names('modernization'), ['Old Mall']);
  assert.deepEqual(names('mrl 1000'), ['Old Mall', 'Test Tower']); assert.deepEqual(names('2100 1000 kg'), ['Old Mall', 'Test Tower']); assert.equal(names('sc-c08').length, 3); assert.equal(names('').length, 3); assert.equal(names('nothing here').length, 0);
});
test('saved lifts: delete and undo, damaged or full storage', () => {
  const storage = store(), history = createHistory(storage, clock()), a = history.save(lift(), 'link'); history.save(lift({ floors: 9 }), 'link'); history.remove(a.id); assert.equal(history.list().length, 1); history.restore(a); assert.deepEqual(history.list().map(entry => entry.config.floors), [9, 8]);
  storage.data['schneider.lifts.v1'] = '{broken'; assert.deepEqual(history.list(), []); assert.ok(history.save(lift(), 'manual'));
  const small = createHistory(store(2200), clock()), mine = small.save(lift({ floors: 2 }), 'manual'); for (let i = 3; i < 12; i++) small.save(lift({ floors: i }), 'link');
  assert.ok(small.list().some(entry => entry.id === mine.id), 'a lift saved by hand is never dropped to make room'); assert.equal(small.list()[0].config.floors, 11);
  assert.equal(createHistory(store(10)).save(lift(), 'manual'), null); assert.equal(staffDevice.known({ getItem() { throw new Error('blocked'); } }), false);
  const many = createHistory(store(), clock()); for (let i = 0; i < 320; i++) many.save(lift({ pit: i }), 'link'); assert.equal(many.list().length, 300);
});
test('saved lifts: the summary reads naturally with little filled in', () => {
  assert.equal(describeLift(lift()).name, 'Test Tower, lift L-01'); assert.equal(describeLift(lift({ project: '', liftNo: '' })).name, 'No project name'); assert.equal(describeLift(lift()).duty, 'MRL, 1,000 kg, 1.0 m/s, 8 stops, 2:1');
});

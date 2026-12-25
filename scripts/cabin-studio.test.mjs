import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import * as studio from '../assets/cabin-studio-data.mjs'; import { estimateFlightSeconds } from '../assets/speed-recommendation.mjs';
const root = fileURLToPath(new URL('../assets/', import.meta.url)), near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('the ride never exceeds the quoted speed and matches the speed planner', () => {
  for (const [d, v] of [[3.4, 1], [0.3, 1], [6.8, 1.75], [30, 2.5]]) {
    const run = studio.flight(d, v); near(run.duration, estimateFlightSeconds(d, v)); near(run.at(run.duration), d);
    for (let t = 0, last = 0; t <= run.duration; t += 0.01) { const y = run.at(t); assert.ok(y >= last - 1e-9 && (y - last) / 0.01 <= v + 1e-3); last = y; }
  }
});
test('a ride uses the quoted floor heights with doors shut while moving, in both directions', () => {
  const c = { floorHeights: [3400, 4200], speed: 1 };
  for (const [a, b] of [[0, 2], [2, 0]]) { const p = studio.planRide(c, a, b); near(p.distance, 7.6); assert.equal(p.at(0).door, 1); assert.equal(p.at(p.total / 2).door, 0); const end = p.at(p.total); assert.deepEqual([end.floor, end.door, end.done], [b, 1, true]); }
});
test('door leaves cover the opening when closed and clear it when open', () => {
  for (const doorType of ['center', 'side']) for (const doorPanels of doorType === 'center' ? [2, 4] : [2, 3]) {
    const l = studio.doorLeaves({ doorType, doorPanels }, 1.1); near(l.reduce((n, x) => n + x.w, 0), 1.1);
    for (const x of l) assert.ok(Math.abs(x.x0 + x.travel) - x.w / 2 >= 0.55 - 1e-9);
  }
});
test('quoted finishes survive a round trip and bad links are ignored', () => {
  const q = studio.pickFinishes({ cabinStyle: 'SC-C08', floorFinish: 'HM-702', cabinSelected: 1 });
  assert.deepEqual(studio.decodeQuoted(studio.encodeQuoted(q)), q); assert.deepEqual(studio.changedFinishes(q, { ...q, floorFinish: 'none' }), ['floorFinish']);
  for (const bad of ['', null, 'x', '<img>~a~a~a~a~a~a~1', 'a~a~a']) assert.equal(studio.decodeQuoted(bad), null);
});
test('selected finishes override the collection look; glass cabins keep their photo', () => {
  assert.equal(studio.resolveLook({ cabinStyle: 'SC-C06' }).floor, 'hm-702'); assert.equal(studio.resolveLook({ cabinStyle: 'SC-C06', floorFinish: 'FL-023', ceilingFinish: 'none' }).floor, 'fl-023');
  for (const id of ['SSE-210', 'SSE-240', 'SC-H206', 'SSE-260']) assert.equal(studio.hasStudio(id), false);
});
test('load check flags an oversized car only', () => {
  assert.equal(studio.loadAreaCheck({ capacity: 450, carW: 1800, carD: 1500 }).ok, false); assert.equal(studio.loadAreaCheck({ capacity: 1000, carW: 1600, carD: 1500 }).ok, true); assert.equal(studio.loadAreaCheck({}), null);
});
test('every catalogue finish has its 3D part, texture, light and thumbnail', () => {
  const gains = JSON.parse(readFileSync(`${root}studio/light/index.json`));
  const has = p => assert.ok(existsSync(`${root}studio/${p}.webp`), p), part = p => assert.ok(existsSync(`${root}studio/parts/${p}.glb`), p);
  for (const f of readdirSync(`${root}finishes/floors`).filter(f => f.endsWith('.png'))) { has(`floors/${f.slice(0, -4)}`); has(`thumbs/${f.slice(0, -4)}`); }
  for (const f of readdirSync(`${root}finishes/ceilings`).filter(f => f.endsWith('.png'))) { const n = f.slice(0, -4); has(`light/${n}`); part(n); has(`thumbs/${n}`); }
  for (const f of readdirSync(`${root}finishes/landing-doors`).filter(f => /\.(png|webp)$/.test(f))) { const n = f.replace(/\..*/, ''); has(`doors/${n}`); has(`thumbs/${n}`); }
  for (const id of Object.keys(studio.HANDRAILS)) { has(`thumbs/${id.toLowerCase()}`); part(id.toLowerCase()); }
  for (const f of [...readdirSync(`${root}finishes/cop`), ...readdirSync(`${root}finishes/hall-buttons`)].filter(f => /^(cop|hb)-\d+\.png$/.test(f))) { const n = f.slice(0, -4); has(`panels/${n}`); part(n); }
  for (const l of Object.values(studio.CABIN_LOOKS)) { if (/^(fl|hm|mg)-/.test(l.floor)) has(`floors/${l.floor}`); has(`light/${l.ceiling}`); part(l.ceiling); assert.ok(gains[l.ceiling] > 1, l.ceiling); }
  part('trims'); has('light/lobby'); assert.ok(gains.lobby > 1);
});

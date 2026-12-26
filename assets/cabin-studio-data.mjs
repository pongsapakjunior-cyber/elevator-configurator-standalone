// Pure data and arithmetic behind the 3D cabin. No DOM, no Three.js, no writes.
// Wall styles approximate each collection photo; they are not a material spec.
const steel = '#c6c7c5', bright = '#e6e7e6';
export const CABIN_LOOKS = Object.freeze({
  'SC-C-A': { wall: 'panels', color: '#d2d1cf', ceiling: 'panel', floor: 'stone' },
  'SC-C-D': { wall: 'satin', color: '#e4e5e6', ceiling: 'square', floor: 'stone' },
  'SC-C05': { wall: 'acrylic', color: '#c4c6c6', ceiling: 'cd-003', floor: 'granite-frame', rail: 'HR-05' },
  'SC-C06': { wall: 'gold-ring', color: '#ead39c', trim: '#ead39c', ceiling: 'sc-c06', floor: 'hm-702', rail: 'HR-19' },
  'SC-C07': { wall: 'rosette', color: '#c4c2bb', ceiling: 'sc-c07', floor: 'hm-798', rail: 'HR-08' },
  'SC-C08': { wall: 'walnut', color: steel, ceiling: 'arch', floor: 'stone' },
  'SC-C101': { wall: 'bands', color: '#b9bbbc', ceiling: 'slats', floor: 'hm-702', rail: 'HR-08' },
  'SC-C102': { wall: 'lines', color: '#c9c7be', ceiling: 'sc-c102', floor: 'hm-785', rail: 'HR-08' },
  'SC-C103': { wall: 'broken', color: '#b7b9bb', ceiling: 'sc-c103', floor: 'hm-7113', rail: 'HR-08' },
  'SC-C104': { wall: 'waves', color: bright, ceiling: 'sc-c104', floor: 'hm-7110', rail: 'HR-08' },
  // From the website's design pages.
  'SC-C61': { wall: 'gold-lines', color: '#d6ba84', trim: '#e6c98c', ceiling: 'sc-c61', floor: 'cream-inlay', rail: 'HR-17' },
  'SC-C71': { wall: 'copper', color: '#b98d68', trim: '#cfa883', ceiling: 'sc-c71', floor: 'cream-border', rail: 'HR-17' },
  'SC-C13': { wall: 'mirror-strips', color: '#b9babb', ceiling: 'sc-c13', floor: 'hm-702', rail: 'HR-05' },
  'SC-C042': { wall: 'mesh', color: '#a3a5a7', ceiling: 'sc-c042', floor: 'marble-line', rail: 'HR-05' },
  'CAR-ELEVATOR': { wall: 'plates', color: '#aeb2b8', ceiling: 'cargo', floor: 'checker' },
  'BED-ELEVATOR': { wall: 'ribs', color: '#d3d6d8', ceiling: 'sc-c103', floor: 'hm-7113', rail: 'HR-08' },
  // Glass & observation cabins. `glass` describes the car around the room; lengths are at the size the Blender shells are drawn (GLASS_REF).
  'SSE-210': { wall: 'satin', color: '#cfd1d2', ceiling: 'sse-210', floor: 'mg-28', rail: 'HR-05', glass: { plan: 'rect', left: [[-0.17, 0.17], [0.6, 0.75]], right: [[-0.17, 0.17], [0.6, 0.75]], above: 0.42, below: 0.3, turn: 34, lift: -2 } },
  'SSE-240': { wall: 'satin', color: '#cfd1d2', ceiling: 'sse-240', floor: 'marble', rail: 'HR-05', glass: { plan: 'round', left: [[0.1, 0.75]], right: [[0.1, 0.75]], above: 0.98, below: 0.98, turn: 46, lift: 0 } },
  'SC-H206': { wall: 'goldframe', color: '#d9b878', trim: '#e0bd77', ceiling: 'sc-h206', floor: 'fl-013', glass: { plan: 'rect', left: [[0.676, 0.75]], right: [[0.676, 0.75]], above: 0.08, below: 0.1, turn: 20, lift: 0, doors: true } },
  'SSE-260': { wall: 'satin', color: '#cfd1d2', ceiling: 'sse-260', floor: 'marble', rail: 'HR-06', glass: { plan: 'round', left: [[0.1, 0.75]], right: [[0.1, 0.75]], above: 0.84, below: 0.8, turn: 46, lift: 0 } },
  'SC-H224': { wall: 'satin', color: '#2a2a2c', ceiling: 'sc-h224', floor: 'mg-02', glass: { plan: 'rect', left: [[0.12, 0.4]], right: [[-0.14, 0.16]], above: 0.16, below: 0.17, turn: 38, lift: -4, doors: true, frame: 'ink', tablet: 0.01 } },
  'SC-H225': { wall: 'satin', color: '#77726b', ceiling: 'sc-h225', floor: 'plain-stone', glass: { plan: 'rect', left: [[0.12, 0.4]], right: [[-0.14, 0.16]], above: 0.28, below: 0.17, turn: 38, lift: -4, doors: true, frame: 'taupe', tablet: 0.01 } },
  'SC-H226': { wall: 'satin', color: '#d2d0cb', ceiling: 'sc-h226', floor: 'plain-stone', glass: { plan: 'rect', left: [[0.12, 0.4]], right: [[-0.14, 0.16]], above: 0.28, below: 0.17, turn: 38, lift: -4, doors: true, frame: 'silver', tablet: 0.01 } },
  'SC-H227': { wall: 'satin', color: '#4a3e35', ceiling: 'sc-h227', floor: 'mg-02', glass: { plan: 'rect', left: [[0.12, 0.4]], right: [[-0.14, 0.16]], above: 0.28, below: 0.17, turn: 38, lift: -4, doors: true, frame: 'umber', tablet: 0.01 } },
  'GLASS-SQUARE': { wall: 'satin', color: '#d8d9da', ceiling: 'glass-square', floor: 'stone', rail: 'HR-05', glass: { plan: 'rect', left: [[-0.75, 0.75]], right: [[-0.75, 0.75]], above: 0.77, below: 1.12, turn: -18, lift: -15 } },
  'GLASS-DARK': { wall: 'satin', color: '#d8d9da', ceiling: 'glass-dark', floor: 'stone', rail: 'HR-05', glass: { plan: 'rect', left: [[-0.75, 0.75]], right: [], above: 0.77, below: 1.1, turn: -30, lift: -15 } },
  'GLASS-WHITE': { wall: 'satin', color: '#d8d9da', ceiling: 'glass-white', floor: 'stone', rail: 'HR-05', glass: { plan: 'facet', left: [[0.02, 0.75]], right: [[0.02, 0.75]], above: 0.8, below: 1.22, turn: -26, lift: -15 } },
  'GLASS-ROUND': { wall: 'satin', color: '#d8d9da', ceiling: 'glass-round', floor: 'stone', rail: 'HR-05', glass: { plan: 'round', left: [[0.14, 0.75]], right: [[0.14, 0.75]], above: 0.82, below: 1.18, turn: -26, lift: -15 } },
});
/** Car size the Blender shells are drawn at, and where the curved and angled glass begins. */
export const GLASS_REF = Object.freeze({ w: 1.6, d: 1.5, h: 2.4, roundFrom: -0.05, facet: 0.42 });
export const isGlass = id => !!CABIN_LOOKS[id]?.glass;

/** Inside line of the glass, from the -x side round the front to the +x side: [x, z] in metres. */
export function glassLine(plan, { w, d }, from = 0, steps = 40) {
  const x = w / 2, z = -d / 2, sz = d / GLASS_REF.d, out = [[-x, from]];
  if (plan === 'round') { const zc = GLASS_REF.roundFrom * sz; for (let i = 0; i <= steps; i++) { const a = Math.PI * (1 - i / steps); out.push([x * Math.cos(a), zc - (zc - z) * Math.sin(a)]); } }
  else if (plan === 'facet') { const cx = GLASS_REF.facet * (w / GLASS_REF.w), cz = GLASS_REF.facet * sz; out.push([-x, z + cz], [-x + cx, z], [x - cx, z], [x, z + cz]); }
  else out.push([-x, z], [x, z]);
  out.push([x, from]); return out;
}
/** Is this point of the floor or ceiling inside the glass? */
export function insideGlass(plan, { w, d }, x, z) {
  const ax = Math.abs(x) / (w / 2), sz = d / GLASS_REF.d;
  if (ax > 1 || Math.abs(z) > d / 2) return false;
  if (plan === 'round') { const zc = GLASS_REF.roundFrom * sz; return z >= zc - (zc + d / 2) * Math.sqrt(1 - ax * ax); }
  if (plan === 'facet') { const k = 1 - GLASS_REF.facet / (GLASS_REF.w / 2); return z >= -d / 2 + GLASS_REF.facet * sz * Math.max(0, (ax - k) / (1 - k)); }
  return true;
}
/** Average wall brightness of each product photograph (linear, geometric mean): the 3D camera exposes for the same. */
export const PHOTO_LIGHT = Object.freeze({ 'SC-C-A': 0.51, 'SC-C-D': 0.6, 'SC-C05': 0.29, 'SC-C06': 0.25, 'SC-C07': 0.25, 'SC-C08': 0.19, 'SC-C101': 0.3, 'SC-C102': 0.39, 'SC-C103': 0.43, 'SC-C104': 0.51, 'CAR-ELEVATOR': 0.3, 'BED-ELEVATOR': 0.27, 'SSE-210': 0.42, 'SSE-240': 0.42, 'SC-H206': 0.42, 'SSE-260': 0.42, 'SC-C61': 0.24, 'SC-C71': 0.2, 'SC-C13': 0.3, 'SC-C042': 0.26, 'SC-H224': 0.34, 'SC-H225': 0.38, 'SC-H226': 0.42, 'SC-H227': 0.34, 'GLASS-SQUARE': 0.42, 'GLASS-DARK': 0.38, 'GLASS-WHITE': 0.42, 'GLASS-ROUND': 0.38 });
export const hasStudio = id => Object.hasOwn(CABIN_LOOKS, id);

/** Length in metres of each rail's modelled end piece; the middle stretches to the cabin. */
export const HANDRAILS = Object.freeze({ 'HR-05': 0.1, 'HR-06': 0.1, 'HR-08-1': 0.1, 'HR-08': 0.16, 'HR-09': 0.2, 'HR-10': 0.16, 'HR-17': 0.1, 'HR-18': 0.2, 'HR-19': 0.1, 'HR-20': 0.1 });

const clean = value => (!value || String(value).toLowerCase() === 'none' ? null : String(value).toUpperCase());

/** What the 3D cabin shows. An unselected finish falls back to the collection photo's own. */
export function resolveLook(config = {}) {
  const cabin = hasStudio(config.cabinStyle) ? config.cabinStyle : 'SC-C-A', look = CABIN_LOOKS[cabin];
  const ceiling = clean(config.ceilingFinish), floor = clean(config.floorFinish);
  return {
    cabin, glass: look.glass || null, wall: look.wall, color: look.color, trim: look.trim || steel,
    ceiling: ceiling ? ceiling.toLowerCase() : look.ceiling,
    floor: floor ? floor.toLowerCase() : look.floor,
    handrail: clean(config.handrailFinish) || look.rail || null,
    cop: clean(config.copFinish), hallButton: clean(config.hallButtonFinish), landingDoor: clean(config.landingDoorFinish),
  };
}

const number = (value, fallback) => (Number.isFinite(+value) && +value > 0 ? +value : fallback);
/** Interior in metres, from the quoted millimetres. */
export function cabinSize(config = {}) {
  const w = number(config.carW, 1400) / 1000, d = number(config.carD, 1400) / 1000, h = number(config.carH, 2400) / 1000;
  return { w, d, h, dw: Math.min(number(config.doorW, 800) / 1000, w - 0.1), dh: Math.min(number(config.doorH, 2100) / 1000, h - 0.1) };
}

/** Door leaves: closed centre x, travel when open, width, stacking tier. Matches the shaft model. */
export function doorLeaves({ doorType, doorPanels }, dw) {
  const count = Math.max(1, Math.round(number(doorPanels, 2))), out = [];
  if (doorType === 'side') {
    const w = dw / count;
    for (let j = 0; j < count; j++) out.push({ w, x0: dw / 2 - (j + 0.5) * w, travel: -(dw - j * w), tier: j });
  } else {
    const k = Math.max(1, Math.round(count / 2)), w = dw / 2 / k;
    for (const s of [-1, 1]) for (let j = 0; j < k; j++) out.push({ w, x0: s * (j + 0.5) * w, travel: s * (k - j) * w, tier: j });
  }
  return out;
}

export const RIDE = Object.freeze({ doorClose: 3, doorOpen: 2.5, start: 0.5, acceleration: 0.7, jerk: 0.8 });

/** Jerk-limited rest-to-rest journey: smooth start and stop, never above the quoted speed. */
export function flight(distance, speed, acceleration = RIDE.acceleration, jerk = RIDE.jerk) {
  const D = Math.abs(distance);
  if (!(D > 0) || !(speed > 0)) return { duration: 0, peak: 0, at: () => 0 };
  const ramp = v => (v >= acceleration ** 2 / jerk ? [acceleration / jerk, v / acceleration - acceleration / jerk] : [Math.sqrt(v / jerk), 0]);
  const rampTime = v => { const [tj, ta] = ramp(v); return 2 * tj + ta; };
  let peak = speed;
  if (speed * rampTime(speed) > D) { // too short to reach the quoted speed
    let lo = 0, hi = speed;
    for (let i = 0; i < 60; i++) { peak = (lo + hi) / 2; if (peak * rampTime(peak) > D) hi = peak; else lo = peak; }
  }
  const [tj, ta] = ramp(peak), up = 2 * tj + ta, a = jerk * tj, cruise = Math.max(0, (D - peak * up) / peak);
  const rise = t => {
    if (t <= tj) return jerk * t ** 3 / 6;
    const p1 = jerk * tj ** 3 / 6, v1 = jerk * tj ** 2 / 2;
    if (t <= tj + ta) { const u = t - tj; return p1 + v1 * u + a * u * u / 2; }
    const u = t - tj - ta, p2 = p1 + v1 * ta + a * ta * ta / 2, v2 = v1 + a * ta;
    return p2 + v2 * u + a * u * u / 2 - jerk * u ** 3 / 6;
  };
  const duration = 2 * up + cruise;
  return { duration, peak, at: t => (t <= 0 ? 0 : t >= duration ? D : t < up ? rise(t) : t < up + cruise ? rise(up) + peak * (t - up) : D - rise(duration - t)) };
}

/** One trip between two landings: doors close, travel at the quoted speed, doors open. */
export function planRide(config, from, to) {
  const heights = config.floorHeights?.length ? config.floorHeights : Array(Math.max(1, (config.floors || 2) - 1)).fill(config.floorToFloor || 3000);
  const levels = heights.reduce((all, h) => [...all, all.at(-1) + h / 1000], [0]);
  const distance = Math.abs(levels[to] - levels[from]), run = flight(distance, +config.speed || 1), sign = Math.sign(levels[to] - levels[from]);
  const depart = RIDE.doorClose + RIDE.start, arrive = depart + run.duration, total = arrive + RIDE.doorOpen;
  const ease = u => u * u * (3 - 2 * u);
  return {
    from, to, distance, speed: +config.speed || 1, flightSeconds: run.duration, total,
    at(t) {
      const y = levels[from] + sign * run.at(t - depart);
      const door = t < RIDE.doorClose ? 1 - ease(Math.max(0, t) / RIDE.doorClose) : t < arrive ? 0 : ease(Math.min(1, (t - arrive) / RIDE.doorOpen));
      let floor = 0; levels.forEach((level, i) => { if (Math.abs(level - y) < Math.abs(levels[floor] - y)) floor = i; });
      return { y, door, floor, direction: t >= RIDE.doorClose && t < arrive ? sign : 0, done: t >= total };
    },
  };
}

// EN 81-20 Table 6, maximum car area for a rated load (kg, m²); straight-line between rows.
const AREA = [[100, 0.37], [180, 0.58], [225, 0.7], [300, 0.9], [375, 1.1], [400, 1.17], [450, 1.3], [525, 1.45], [600, 1.6], [630, 1.66], [675, 1.75], [750, 1.9], [800, 2], [825, 2.05], [900, 2.2], [975, 2.35], [1000, 2.4], [1050, 2.5], [1125, 2.65], [1200, 2.8], [1250, 2.9], [1275, 2.95], [1350, 3.1], [1425, 3.25], [1500, 3.4], [1600, 3.56], [2000, 4.2], [2500, 5]];
/** Staff-only sanity check: is this car larger than its rated load allows? */
export function loadAreaCheck({ capacity, carW, carD }) {
  const load = +capacity, area = (carW * carD) / 1e6;
  if (!(load >= 100) || !(area > 0)) return null;
  const interpolate = (x, i, o) => { const n = AREA.findIndex(r => r[i] >= x); if (n < 0) return null; if (!n) return AREA[0][o]; const [p, q] = [AREA[n - 1], AREA[n]]; return p[o] + (q[o] - p[o]) * (x - p[i]) / (q[i] - p[i]); };
  const limit = load > 2500 ? 5 + (load - 2500) / 100 * 0.16 : interpolate(load, 0, 1);
  const needed = area > 5 ? 2500 + (area - 5) / 0.16 * 100 : interpolate(area, 1, 0);
  return { area, limit, neededKg: Math.ceil(needed / 25) * 25, ok: area <= limit + 0.005 };
}

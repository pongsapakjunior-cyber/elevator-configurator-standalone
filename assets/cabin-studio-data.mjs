// Pure data and arithmetic behind the 3D cabin. No DOM, no Three.js, no writes.
// Wall styles approximate each collection photo; they are not a material spec.
const steel = '#c6c7c5', bright = '#e6e7e6';
export const CABIN_LOOKS = Object.freeze({
  'SC-C-A': { wall: 'panels', color: '#cfcfcc', ceiling: 'panel', floor: 'stone' },
  'SC-C-D': { wall: 'satin', color: '#dddbd5', ceiling: 'square', floor: 'stone' },
  'SC-C05': { wall: 'acrylic', color: '#b4b6b6', ceiling: 'cd-003', floor: 'granite-frame', rail: 'HR-05' },
  'SC-C06': { wall: 'gold-ring', color: '#e6c67c', trim: '#e6c67c', ceiling: 'cd-012', tint: '#f0d394', floor: 'hm-702', rail: 'HR-19' },
  'SC-C07': { wall: 'rosette', color: '#c4c2bb', ceiling: 'cd-016', floor: 'hm-798', rail: 'HR-08' },
  'SC-C08': { wall: 'walnut', color: steel, ceiling: 'arch', floor: 'stone' },
  'SC-C101': { wall: 'bands', color: '#b9bbbc', ceiling: 'slats', floor: 'hm-702', rail: 'HR-08' },
  'SC-C102': { wall: 'lines', color: '#c9c7be', ceiling: 'cd-004', floor: 'hm-785', rail: 'HR-08' },
  'SC-C103': { wall: 'broken', color: '#b7b9bb', ceiling: 'cd-004', floor: 'hm-7113', rail: 'HR-08' },
  'SC-C104': { wall: 'waves', color: bright, ceiling: 'cd-018', floor: 'hm-7110', rail: 'HR-08' },
  'CAR-ELEVATOR': { wall: 'plates', color: '#aeb2b8', ceiling: 'cargo', floor: 'checker' },
  'BED-ELEVATOR': { wall: 'ribs', color: '#d3d6d8', ceiling: 'cd-004', floor: 'hm-7113', rail: 'HR-08' },
});
/** Curved and full-glass cabins keep their photograph. */
export const hasStudio = id => Object.hasOwn(CABIN_LOOKS, id);

export const HANDRAILS = Object.freeze({
  'HR-05': { bars: [0], r: 0.019 }, 'HR-06': { bars: [-0.05, 0, 0.05], r: 0.016 },
  'HR-08-1': { bars: [0], flat: 0.06 }, 'HR-08': { bars: [0], flat: 0.05, returns: true },
  'HR-09': { bars: [0], r: 0.02, sleeve: 'rubber' }, 'HR-10': { bars: [0], r: 0.019, returns: true },
  'HR-17': { bars: [0], r: 0.018, bar: 'brass' }, 'HR-18': { bars: [0], r: 0.018, bar: 'brass', sleeve: 'crystal' },
  'HR-19': { bars: [0], r: 0.021, bar: 'timber', brackets: 'brass' }, 'HR-20': { bars: [-0.045, 0, 0.045], r: 0.011, brackets: 'brass' },
});

const clean = value => (!value || String(value).toLowerCase() === 'none' ? null : String(value).toUpperCase());

/** What the 3D cabin shows. An unselected finish falls back to the collection photo's own. */
export function resolveLook(config = {}) {
  const cabin = hasStudio(config.cabinStyle) ? config.cabinStyle : 'SC-C-A', look = CABIN_LOOKS[cabin];
  const ceiling = clean(config.ceilingFinish), floor = clean(config.floorFinish);
  return {
    cabin, wall: look.wall, color: look.color, trim: look.trim || steel,
    ceiling: ceiling ? ceiling.toLowerCase() : look.ceiling, ceilingTint: ceiling ? null : look.tint || null,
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

export const STUDIO_KEYS = Object.freeze(['cabinStyle', 'ceilingFinish', 'floorFinish', 'handrailFinish', 'copFinish', 'landingDoorFinish', 'hallButtonFinish']);
/** The customer-visible choices. cabinSelected is 0 while SC-C-A is only a starting picture, not a quoted cabin. */
export const pickFinishes = config => ({ ...Object.fromEntries(STUDIO_KEYS.map(k => [k, k === 'cabinStyle' ? config[k] || 'SC-C-A' : clean(config[k]) || 'none'])), cabinSelected: Number(config.cabinSelected) ? 1 : 0 });
export const encodeQuoted = finishes => [...STUDIO_KEYS.map(k => finishes[k]), finishes.cabinSelected ? 1 : 0].join('~');
export function decodeQuoted(text) {
  const parts = String(text || '').split('~');
  if (parts.length !== STUDIO_KEYS.length + 1 || !parts.every(p => /^[A-Za-z0-9-]{1,20}$/.test(p))) return null;
  return { ...Object.fromEntries(STUDIO_KEYS.map((k, i) => [k, parts[i]])), cabinSelected: parts.at(-1) === '1' ? 1 : 0 };
}
export const changedFinishes = (quoted, current) => STUDIO_KEYS.filter(k => quoted[k] !== current[k]);

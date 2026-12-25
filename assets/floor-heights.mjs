// Floor heights when not every floor was measured. On a tall building staff often have the total travel and one or
// two floors only: those numbers stay exact, the rest are shared out evenly and marked as not measured everywhere.
const positive = value => { const n = Math.round(Number(value)); return Number.isFinite(n) && n > 0 ? n : 0; };
const LEAST = 2000; // an even share below this means the numbers do not fit together

/** `given[i]` is the measured height from stop i+1 to i+2, or 0/blank. Returns whole millimetres that add up to `travel`. */
export function shareFloors({ count, travel = 0, usual = 3000, given = [] }) {
  const heights = Array.from({ length: count }, (_, i) => positive(given[i])), open = heights.flatMap((height, i) => (height ? [] : [i]));
  const total = positive(travel), known = heights.reduce((a, b) => a + b, 0), each = total && open.length ? Math.floor((total - known) / open.length) : 0;
  let problem = '';
  if (total && !open.length && known !== total) problem = `The floors add up to ${known} mm, but the total travel is ${total} mm.`;
  if (total && open.length && each < LEAST) problem = `The measured floors leave too little for the other ${open.length}. Check the total travel.`;
  const fits = each >= LEAST, spare = fits ? total - known - each * open.length : 0;
  open.forEach((floor, i) => { heights[floor] = fits ? each + (i < spare ? 1 : 0) : positive(usual) || 3000; });
  return { heights, unmeasured: open.length ? { floors: open, travel: fits } : null, problem };
}
/** {floors: indexes not measured, travel: true when the total was measured}, or null when every floor was. */
export function sanitizeUnmeasured(value, count = 39) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.floors)) return null;
  const floors = Array.from({ length: Math.min(39, count) }, (_, i) => i).filter(i => value.floors.includes(i));
  return floors.length ? { floors, travel: value.travel === true } : null;
}
/** One whole number for the short link; 0 when every floor was measured. */
export const packUnmeasured = value => { const known = sanitizeUnmeasured(value); return known ? known.floors.reduce((sum, i) => sum + 2 ** (i + 1), known.travel ? 1 : 0) : 0; };
export const unpackUnmeasured = code => (Number.isSafeInteger(code) && code > 1 ? sanitizeUnmeasured({ travel: code % 2 === 1, floors: Array.from({ length: 39 }, (_, i) => i).filter(i => Math.floor(code / 2 ** (i + 1)) % 2 === 1) }) : null);

/** Lines for the specification: measured floors one by one, neighbours that were not measured in one line. */
export function floorLines(heights, unmeasured) {
  const lines = [], number = value => Math.round(value).toLocaleString('en-US');
  for (let i = 0; i < heights.length; i++) {
    if (!unmeasured?.floors.includes(i)) { lines.push([`Floor ${i + 1} → ${i + 2}`, number(heights[i])]); continue; }
    let last = i; while (unmeasured.floors.includes(last + 1) && last + 1 < heights.length) last++;
    lines.push([`Floor ${i + 1} → ${last + 2}`, `About ${number(heights[i])}${last > i ? ' each' : ''}, not measured`]); i = last;
  }
  return lines;
}

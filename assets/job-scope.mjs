// New lift or modernization, one lift or two identical ones, and for a modernization which parts stay.
// ORDER is part of the link format: append only.
export const PARTS = Object.freeze([
  ['machine', 'Traction machine'], ['controller', 'Controller'], ['carRails', 'Car guide rails'], ['cwtRails', 'Counterweight guide rails'], ['counterweight', 'Counterweight'], ['carFrame', 'Car frame'],
  ['cabin', 'Cabin'], ['carDoor', 'Car door and operator'], ['landingDoors', 'Landing doors and frames'], ['ropes', 'Ropes and governor'], ['buffers', 'Buffers and pit equipment'], ['fixtures', 'Car panel and hall buttons'],
].map(Object.freeze));
const KEYS = PARTS.map(([key]) => key);

/** {modernization, keep, lifts}; keep lists the existing parts that stay. */
export function sanitizeJob(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {}, modernization = source.modernization === true;
  return { modernization, keep: modernization && Array.isArray(source.keep) ? KEYS.filter(key => source.keep.includes(key)) : [], lifts: +source.lifts === 2 ? 2 : 1 };
}
export const isUsualJob = job => !job.modernization && job.lifts === 1;
/** One number for the short link; 0 is one new lift. */
export function packJob(value) {
  const job = sanitizeJob(value);
  return (job.lifts === 2 ? 1 : 0) + (job.modernization ? 2 : 0) + job.keep.reduce((bits, key) => bits + 2 ** (KEYS.indexOf(key) + 2), 0);
}
export function unpackJob(code) {
  const bits = Number.isInteger(code) && code > 0 && code < 2 ** 30 ? code : 0;
  return sanitizeJob({ lifts: bits & 1 ? 2 : 1, modernization: !!(bits & 2), keep: KEYS.filter((_, i) => bits & (1 << (i + 2))) });
}
export function jobText(job) {
  const lifts = job.lifts === 2 ? 'Duplex, 2 identical lifts' : 'Single lift';
  if (!job.modernization) return { work: 'New lift', lifts, kept: '' };
  return { work: 'Modernization', lifts, kept: job.keep.length ? PARTS.filter(([key]) => job.keep.includes(key)).map(([, name]) => name).join(', ') : 'None, all parts new' };
}

/** Form part: two selects already in the page, and a tick list that appears for a modernization. */
export function mountJob({ work, lifts, parts, onChange }) {
  parts.innerHTML = `<legend>Existing parts that stay</legend>${PARTS.map(([key, name]) => `<label><input type="checkbox" data-keep="${key}"> ${name}</label>`).join('')}`;
  const value = () => sanitizeJob({ modernization: work.value === 'modernization', lifts: +lifts.value, keep: [...parts.querySelectorAll('[data-keep]:checked')].map(input => input.dataset.keep) });
  const show = () => { parts.hidden = work.value !== 'modernization'; };
  for (const element of [work, lifts, parts]) element.addEventListener('change', event => { event.stopPropagation(); show(); onChange(value()); });
  return { value, fill(next) { const job = sanitizeJob(next); work.value = job.modernization ? 'modernization' : 'new'; lifts.value = String(job.lifts); for (const input of parts.querySelectorAll('[data-keep]')) input.checked = job.keep.includes(input.dataset.keep); show(); } };
}

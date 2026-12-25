// The range the quotations use. Speeds are quoted in metres per minute there and metres per second here.
export const SPEEDS = Object.freeze([0.3, 0.4, 0.5, 0.75, 1, 1.5, 1.75, 2, 2.5]);
export const SPEED_MAX = 10;
export const metresPerMinute = speed => Math.round(speed * 600) / 10;
export const speedText = speed => `${+(+speed).toFixed(2) === +(+speed).toFixed(1) ? (+speed).toFixed(1) : (+speed).toFixed(2)} m/s`;
export const isSpeed = value => value !== '' && Number.isFinite(+value) && +value > 0 && +value <= SPEED_MAX;

// Persons as written on the quotations for each rated load; other loads use 75 kg a person.
const PERSONS = { 320: 4, 350: 4, 400: 5, 450: 6, 550: 8, 630: 8, 700: 10, 750: 11, 800: 12, 900: 13, 1000: 15, 1050: 15, 1250: 18, 1350: 17, 1600: 24 };
export const usualPersons = capacity => PERSONS[+capacity] || Math.max(1, Math.round(capacity / 75));
/** A number staff typed because this quotation differs, or 0 to use the usual one. */
export const quotedPersons = value => (Number.isInteger(+value) && +value > 0 && +value <= 200 ? +value : 0);

/** Fill the speed list, and keep any other quoted speed instead of dropping it. */
export function setSpeed(select, value) {
  if (!isSpeed(value)) return false;
  const speed = +(+value).toFixed(3);
  if (![...select.options].some(option => +option.value === speed)) {
    const option = new Option(`${speedText(speed)} (${metresPerMinute(speed)} m/min)`, String(speed)), next = [...select.options].find(o => !(+o.value < speed));
    select.insertBefore(option, next || null);
  }
  select.value = String(speed); return true;
}
/** List of usual speeds plus a box for any other. */
export function mountSpeed(select) {
  const chosen = select.value; select.replaceChildren(new Option('Other speed…', 'other'));
  for (const speed of SPEEDS) setSpeed(select, speed);
  setSpeed(select, chosen || 1); let last = select.value;
  const box = document.createElement('div'); box.className = 'unit'; box.dataset.unit = 'm/s'; box.hidden = true;
  const input = Object.assign(document.createElement('input'), { className: 'input', id: 'speedOther', type: 'number', min: 0.1, max: SPEED_MAX, step: 0.05 }); input.setAttribute('aria-label', 'Other speed in metres per second');
  box.append(input); select.after(box);
  select.addEventListener('change', event => {
    if (select.value !== 'other') { last = select.value; box.hidden = true; return; }
    event.stopPropagation(); select.value = last; box.hidden = false; input.value = last; input.select();
  });
  select.addEventListener('input', event => { if (select.value === 'other') event.stopPropagation(); });
  input.addEventListener('input', () => { if (setSpeed(select, input.value)) last = select.value; });
}

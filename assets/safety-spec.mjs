// Safety and standards part of the specification: a brochure link, a checklist staff fill in, or both.
// The customer only ever sees what staff ticked for this lift; nothing is assumed.
export const SAFETY_GROUPS = [
  { th: 'มาตรฐานอ้างอิง', en: 'Standards', items: [
    ['en81-20', 'EN 81-20', 'Passenger and goods passenger lifts'], ['en81-50', 'EN 81-50', 'Design and tests of lift components'],
    ['en81-28', 'EN 81-28', 'Remote alarm'], ['en81-70', 'EN 81-70', 'Accessibility, including persons with disability'],
    ['en81-73', 'EN 81-73', 'Behaviour in the event of fire'], ['iso9001', 'ISO 9001', 'Quality management'] ] },
  { th: 'การเคลื่อนที่ของลิฟต์', en: 'Lift travel', items: [
    ['governor', 'ตัวควบคุมความเร็วเกิน', 'Overspeed governor'], ['gear', 'เครื่องนิรภัยจับราง', 'Safety gear'], ['brake', 'เบรกเครื่องลิฟต์', 'Machine brake'],
    ['up-speed', 'ป้องกันความเร็วเกินขาขึ้น', 'Ascending car overspeed protection'], ['ucm', 'ป้องกันลิฟต์เคลื่อนขณะประตูเปิด', 'Unintended car movement protection'],
    ['limits', 'สวิตช์จำกัดระยะบนและล่าง', 'Final limit switches'], ['buffers', 'อุปกรณ์กันกระแทกในบ่อลิฟต์', 'Pit buffers'] ] },
  { th: 'ประตู', en: 'Doors', items: [
    ['curtain', 'ม่านแสงกันประตูหนีบ', 'Door light curtain'], ['locks', 'ระบบล็อกประตูชั้น', 'Landing door locks'],
    ['unlock', 'กุญแจเปิดประตูชั้นฉุกเฉิน', 'Emergency unlocking of landing doors'], ['apron', 'แผ่นกันตกใต้ลิฟต์', 'Car apron'] ] },
  { th: 'ในห้องโดยสาร', en: 'In the cabin', items: [
    ['overload', 'สัญญาณเตือนน้ำหนักเกิน', 'Overload warning'], ['alarm', 'ปุ่มแจ้งเหตุและอินเตอร์คอม', 'Emergency alarm and intercom'], ['light', 'ไฟฉุกเฉิน', 'Emergency light'],
    ['rescue', 'จอดชั้นใกล้ที่สุดเมื่อไฟดับ', 'Automatic rescue on power failure'], ['fire', 'กลับชั้นหลักเมื่อเกิดเพลิงไหม้', 'Return to the main floor in a fire'] ] },
  { th: 'งานบำรุงรักษา', en: 'Maintenance', items: [
    ['stop', 'สวิตช์หยุดในบ่อลิฟต์และบนหลังคาลิฟต์', 'Stop switches in the pit and on the car roof'], ['inspection', 'ชุดควบคุมสำหรับตรวจซ่อม', 'Inspection control'],
    ['shaft-light', 'ไฟแสงสว่างในช่องลิฟต์', 'Shaft lighting'], ['balustrade', 'ราวกันตกบนหลังคาลิฟต์', 'Car roof balustrade'] ] },
];
// Printed QR codes store each tick by its place in this list, so only ever add to the end.
const ORDER = ['en81-20', 'en81-50', 'en81-28', 'en81-70', 'en81-73', 'iso9001', 'governor', 'gear', 'brake', 'up-speed', 'ucm', 'limits', 'buffers', 'curtain', 'locks', 'unlock', 'apron', 'overload', 'alarm', 'light', 'rescue', 'fire', 'stop', 'inspection', 'shaft-light', 'balustrade'];
const EXTRA_LINES = 6, EXTRA_TEXT = 240, LINK_TEXT = 300; // keeps the QR readable

/** A usable https link, or ''. The link opens from the customer's page, so no other scheme is accepted. */
export function brochureLink(value) {
  try { const url = new URL(String(value ?? '').trim()); return url.protocol === 'https:' && !url.username && url.href.length <= LINK_TEXT ? url.href : ''; } catch { return ''; }
}
/** What was filled in, or null when there is nothing to show. */
export function sanitizeSafety(value) {
  if (!value || typeof value !== 'object') return null;
  const brochure = brochureLink(value.brochure), items = ORDER.filter(id => Array.isArray(value.items) && value.items.includes(id));
  let room = EXTRA_TEXT;
  const extra = (Array.isArray(value.extra) ? value.extra : []).map(line => String(line ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, EXTRA_LINES)
    .map(line => { const kept = line.slice(0, room); room -= kept.length; return kept; }).filter(Boolean);
  return brochure || items.length || extra.length ? { brochure, items, extra } : null;
}
export const packSafety = value => { const s = sanitizeSafety(value); return s ? [s.brochure || 0, s.items.reduce((sum, id) => sum + 2 ** ORDER.indexOf(id), 0), ...s.extra] : 0; };
export const unpackSafety = packed => (Array.isArray(packed) ? sanitizeSafety({ brochure: packed[0], items: ORDER.filter((id, i) => Math.floor(packed[1] / 2 ** i) % 2 === 1), extra: packed.slice(2) }) : null);

const element = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const thai = text => element('span', { lang: 'th', textContent: text });

/** Staff form in `form`, customer's read-only section in `view`. */
export function mountSafety({ form, view, clean }) {
  let state = null;
  const link = element('input', { className: 'input', id: 'brochure', type: 'url', placeholder: 'https://', autocomplete: 'off' });
  const linkError = element('p', { className: 'safety-warning', hidden: true, textContent: 'Use a full link that starts with https://' });
  const extra = element('textarea', { className: 'input', id: 'safetyExtra', rows: 3, maxLength: EXTRA_TEXT }), warning = element('p', { className: 'safety-warning', hidden: true });
  const boxes = new Map(), count = element('span', { className: 'safety-count' });
  const collect = () => {
    linkError.hidden = !link.value.trim() || !!brochureLink(link.value);
    state = sanitizeSafety({ brochure: link.value, items: [...boxes].filter(([, box]) => box.checked).map(([id]) => id), extra: extra.value.split('\n') }); countUp();
  };
  const countUp = () => { count.textContent = state?.items.length ? `${state.items.length} ticked` : 'None ticked'; };
  const fill = value => {
    state = sanitizeSafety(value); link.value = state?.brochure || ''; extra.value = state?.extra.join('\n') || ''; linkError.hidden = true;
    for (const [id, box] of boxes) box.checked = !!state?.items.includes(id); countUp();
  };
  if (!clean) {
    const groups = SAFETY_GROUPS.map(group => {
      const all = element('button', { type: 'button', className: 'safety-all', textContent: 'Tick all' }), own = group.items.map(([id, name, detail]) => {
        const box = element('input', { type: 'checkbox', value: id }); boxes.set(id, box);
        return element('label', {}, box, element('span', {}, thai(name), element('small', { textContent: detail })));
      });
      all.setAttribute('aria-label', `Tick all: ${group.en}`);
      all.onclick = () => { for (const [id] of group.items) boxes.get(id).checked = true; form.dispatchEvent(new Event('input', { bubbles: true })); };
      return element('fieldset', {}, element('legend', {}, thai(group.th), ` ${group.en}`), all, ...own, ...(group.en === 'Standards' ? [warning] : []));
    });
    const summary = element('summary', {}, 'Safety checklist ', count);
    form.append(element('div', { className: 'field' }, element('label', { htmlFor: 'brochure', textContent: 'Brochure link' }), link, linkError),
      element('details', { className: 'safety-list' }, summary, element('p', { textContent: 'Tick only what this lift has. The customer sees this list with the quotation.' }), ...groups,
        element('div', { className: 'field' }, element('label', { htmlFor: 'safetyExtra', textContent: 'Other items, one per line' }), extra)));
    form.addEventListener('input', collect);
  }
  countUp();
  const show = () => {
    view.hidden = !clean || !state; view.replaceChildren(); if (view.hidden) return;
    view.append(element('h2', {}, thai('ความปลอดภัยและมาตรฐาน'), element('small', { textContent: 'Safety and standards' })));
    if (state.brochure) view.append(element('a', { className: 'btn btn-secondary', href: state.brochure, target: '_blank', rel: 'noopener noreferrer' }, thai('เปิดโบรชัวร์'), ' Open the brochure'));
    const list = (title, rows) => rows.length && view.append(element('h3', {}, ...title), element('ul', {}, ...rows));
    for (const group of SAFETY_GROUPS) list([thai(group.th), ` ${group.en}`], group.items.filter(([id]) => state.items.includes(id)).map(([, name, detail]) => element('li', {}, thai(name), element('small', { textContent: detail }))));
    list([thai('รายการอื่น'), ' Other items'], state.extra.map(line => element('li', { textContent: line })));
  };
  return {
    value: () => state, fill,
    /** `load` is the EN 81-20 car-area check, so staff cannot claim that standard without seeing a conflict. */
    update(load) {
      show(); warning.hidden = !(load && !load.ok && state?.items.includes('en81-20'));
      if (!warning.hidden) warning.textContent = `Check before you claim EN 81-20: it allows up to ${load.limit.toFixed(2)} m² for this load, and this car is ${load.area.toFixed(2)} m².`;
    },
  };
}

// Saved lifts: what staff opened from a quotation or saved by hand, searchable later.
// Kept in this browser only. `createHistory` takes any storage with getItem/setItem, so a shared store can replace it.
import { jobOf } from './manufacturer.mjs';
import { speedText } from './lift-range.mjs';

const KEY = 'schneider.lifts.v1', STAFF = 'schneider.staff', LIMIT = 300;
const text = value => String(value ?? '').trim();
/** Same lift, same numbers: keys in any order, blanks left out. */
const same = value => (Array.isArray(value) ? value.map(same) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().filter(key => value[key] != null && value[key] !== '').map(key => [key, same(value[key])])) : value);
const print = config => JSON.stringify(same(config));

export function createHistory(storage, now = () => new Date()) {
  const list = () => { try { const kept = JSON.parse(storage.getItem(KEY) || '[]'); return Array.isArray(kept) ? kept.filter(entry => entry?.id && entry.config && typeof entry.config === 'object') : []; } catch { return []; } };
  // The browser may be full: give up the oldest lifts that saved themselves, never one saved by hand.
  const write = entries => {
    const kept = [...entries], drop = () => { const at = kept.findLastIndex(entry => entry.source !== 'manual'); if (at < 1) return false; kept.splice(at, 1); return true; };
    while (kept.length > LIMIT && drop());
    for (;;) { try { storage.setItem(KEY, JSON.stringify(kept)); return true; } catch { if (!drop()) return false; } }
  };
  return {
    list,
    /** Newest first. The same numbers are kept once; `id` updates that entry instead of adding one. */
    save(config, source, id) {
      const entries = list(), code = print(config), twin = entries.find(entry => print(entry.config) === code), at = twin ?? entries.find(entry => entry.id === id);
      const entry = { id: at?.id ?? `${now().getTime().toString(36)}${Math.random().toString(36).slice(2, 7)}`, saved: now().toISOString(), source: at?.source === 'manual' ? 'manual' : source, config: JSON.parse(JSON.stringify(config)) };
      return write([entry, ...entries.filter(other => other.id !== entry.id)]) ? entry : null;
    },
    remove(id) { return write(list().filter(entry => entry.id !== id)); },
    restore(entry) { return write([...list().filter(other => other.id !== entry.id), entry].sort((a, b) => (a.saved < b.saved ? 1 : -1))); },
    search(query) { const words = text(query).toLowerCase().replaceAll('ลิฟท์', 'ลิฟต์').split(/\s+/).filter(Boolean); return list().filter(entry => { const found = searchText(entry); return words.every(word => found.includes(word)); }); },
  };
}

/** The lines shown for one saved lift. */
export function describeLift(config) {
  const job = jobOf(config), number = value => Number(value).toLocaleString('en-US'), quote = text(config.quotationContext?.quoteNo);
  const name = text(config.project) || text(config.modelName) || 'No project name', lift = text(config.liftNo);
  return {
    name: lift ? `${name}, lift ${lift}` : name, place: [quote && `Quotation ${quote}`, text(config.location)].filter(Boolean).join(', '),
    duty: [config.elevatorType === 'mrl' ? 'MRL' : 'MR', `${number(config.capacity)} kg`, speedText(config.speed), `${config.floors} stops`, `${config.roping === 2 ? 2 : 1}:1`, job.lifts === 2 && 'duplex', job.modernization && 'modernization'].filter(Boolean).join(', '),
    sizes: `Shaft ${number(config.shaftW)} × ${number(config.shaftD)}, car ${number(config.carW)} × ${number(config.carD)}, door ${number(config.doorW)}${config.doorH ? ` × ${number(config.doorH)}` : ''}`,
  };
}
const FINISHES = ['cabinStyle', 'ceilingFinish', 'floorFinish', 'handrailFinish', 'hallButtonFinish', 'copFinish', 'controllerFinish', 'landingDoorFinish'];
const searchText = ({ config }) => {
  const job = jobOf(config), lines = Object.values(describeLift(config)).join(' '), finishes = FINISHES.map(key => text(config[key])).filter(value => value && value !== 'none');
  return [lines, lines.replace(/,/g, ''), ...(job.modernization ? ['modernisation', 'ปรับปรุงลิฟต์เดิม'] : ['new lift', 'ลิฟต์ใหม่']), job.lifts === 2 && 'ลิฟต์คู่', config.elevatorType === 'mrl' ? 'ไม่มีห้องเครื่อง' : 'มีห้องเครื่อง', text(config.modelName), config.pit, config.overhead, config.carH, ...finishes].filter(Boolean).join(' ').toLowerCase().replaceAll('ลิฟท์', 'ลิฟต์'); // both spellings are common
};

/** A phone or computer that has opened the editor belongs to staff; a customer's never has. */
export const staffDevice = { mark(storage) { try { storage.setItem(STAFF, '1'); } catch { /* private window */ } }, known(storage) { try { return storage.getItem(STAFF) === '1'; } catch { return false; } } };

const element = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const when = iso => { const date = new Date(iso), today = new Date().toDateString() === date.toDateString(), clock = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); return today ? `today ${clock}` : `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} ${clock}`; };

/**
 * Save button, status and the searchable list.
 * `opened`: this lift came from a link, so it saves itself, first as it came and then, if changed, as one more entry.
 */
export function mountHistory({ bar, history, opened, silent, read, open }) {
  let visit = null, original = null, last = null, pending = '';
  const status = element('span', { className: 'save-status', role: 'status' }), save = element('button', { type: 'button', className: 'btn btn-primary', id: 'saveLift', textContent: 'Save' }), show = element('button', { type: 'button', className: 'btn btn-secondary', id: 'savedLifts', textContent: 'Saved lifts' });
  const say = (message, state) => { status.textContent = message; status.dataset.state = state; };
  const keep = source => {
    const config = read(); if (!config) return false;
    const before = new Set(history.list().map(entry => entry.id)), entry = history.save(config, source, source === 'link' ? visit : null);
    if (!entry) { say('This browser could not save the lift', 'failed'); return false; }
    // Changes keep updating the one entry they made. What was opened, or saved by hand, is never overwritten.
    if (source === 'manual') { original = entry.id; visit = null; } else if (!original) original = entry.id; else if (!before.has(entry.id)) visit = entry.id;
    last = print(config); say(`Saved ${when(entry.saved)}`, 'saved'); return true;
  };
  const changed = () => {
    const config = read(); if (!config) return;
    const code = print(config); if (code === last || code === pending) return;
    if (opened) { keep('link'); return; }
    pending = code; say(last ? 'Changes not saved' : 'Not saved yet', 'open');
  };
  if (silent) return { changed };

  const search = element('input', { type: 'search', className: 'input', id: 'liftSearch', placeholder: 'Project, lift no., quotation, 1000 kg, MRL, duplex…', autocomplete: 'off' });
  const list = element('ul', { className: 'saved-list', id: 'savedList' }), note = element('p', { className: 'saved-note', role: 'status' }), close = element('button', { type: 'button', className: 'btn btn-ghost', textContent: 'Close' });
  search.setAttribute('aria-label', 'Search saved lifts');
  const dialog = element('dialog', { className: 'saved-dialog', id: 'savedDialog' }, element('div', { className: 'saved-head' }, element('h2', { textContent: 'Saved lifts' }), close), search, note, list, element('p', { className: 'saved-foot', textContent: 'Saved on this phone or computer only. Clearing the browser data removes them.' }));
  dialog.setAttribute('aria-label', 'Saved lifts');
  const draw = (message = '') => {
    const all = history.list().length, found = history.search(search.value);
    note.replaceChildren(message || (!all ? 'No lifts saved yet. A lift opened from a quotation link saves itself; for one you type, press Save.' : found.length ? `${found.length} of ${all} lifts` : 'No saved lift matches. Try fewer words.'));
    list.replaceChildren(...found.map(entry => {
      const lines = describeLift(entry.config), go = element('button', { type: 'button', className: 'saved-open' }, element('b', { textContent: lines.name, translate: false }), ...(lines.place ? [element('span', { textContent: lines.place, translate: false })] : []), ...[lines.duty, lines.sizes].map(line => element('span', { textContent: line })), element('small', { textContent: `${entry.source === 'manual' ? 'Saved by hand' : 'Saved from its link'}, ${when(entry.saved)}` }));
      const drop = element('button', { type: 'button', className: 'btn btn-ghost', textContent: 'Delete' }); drop.setAttribute('aria-label', `Delete ${lines.name}`);
      go.onclick = () => open(entry.config);
      drop.onclick = () => { history.remove(entry.id); const undo = element('button', { type: 'button', className: 'btn btn-ghost', textContent: 'Undo' }); undo.onclick = () => { history.restore(entry); draw(); search.focus(); }; draw(); note.replaceChildren(`${lines.name} deleted. `, undo); undo.focus(); };
      return element('li', {}, go, drop);
    }));
  };
  dialog.dataset.planningOnly = ''; search.oninput = () => draw();
  show.onclick = () => { search.value = ''; draw(); dialog.showModal(); search.focus(); };
  close.onclick = () => dialog.close(); dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  save.onclick = () => { if (keep('manual')) { pending = ''; save.textContent = 'Saved'; setTimeout(() => { save.textContent = 'Save'; }, 1600); } };
  bar.append(status, save, show); document.body.append(dialog); say(opened ? '' : 'Not saved yet', 'open');
  return { changed };
}

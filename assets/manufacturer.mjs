import { MAIN_FIELDS, OLDER_FIELDS, FACTORY_FIELDS } from './factory-fields.mjs';
import { factoryViews, renderFactorySheet, renderFactoryView } from './factory-drawing.mjs';
import { factoryGeometry, factoryValues } from './factory-geometry.mjs';
import { sanitizeJob } from './job-scope.mjs';
import { sanitizeUnmeasured } from './floor-heights.mjs';
export { FACTORY_FIELDS };

const clean = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, 240) : '';
const positive = value => value !== '' && value != null && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

/** Divider between two lifts and whatever the factory gave; empty fields are left out so links stay short. */
export function sanitizeManufacturer(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {}, divider = positive(source.divider);
  const fields = FACTORY_FIELDS.map(([key]) => [key, clean(source.fields?.[key])]).filter(([, text]) => text);
  return { divider: divider && divider <= 2000 ? divider : '', fields: Object.fromEntries(fields) };
}
export const usedManufacturer = state => !!state && (!!state.divider || Object.keys(state.fields).length > 0);
/** Links made before the job form kept the arrangement with the factory entries. */
export const jobOf = config => sanitizeJob(config.job ?? { lifts: config.manufacturer?.layout === 'duplex' ? 2 : 1 });

export function manufacturerModel(config = {}) {
  const p = Object.fromEntries(['shaftW', 'shaftD', 'carW', 'carD', 'carH', 'doorW', 'doorH', 'pit', 'overhead', 'capacity', 'speed', 'floors', 'roping', 'entrances', 'doorPanels'].map(key => [key, positive(config[key])]));
  const count = p.floors && Number.isInteger(p.floors) && p.floors <= 40 ? p.floors : null;
  const heights = Array.from({ length: count ? count - 1 : 0 }, (_, i) => positive(config.floorHeightMode === 'individual' ? config.floorHeights?.[i] : config.floorToFloor));
  const travel = heights.length && heights.every(v => v != null) ? heights.reduce((a, b) => a + b, 0) : null;
  const manufacturer = sanitizeManufacturer(config.manufacturer), job = jobOf(config), context = config.quotationContext || {};
  const known = Array.isArray(context.specifications) ? context.specifications.slice(0, 100).map(row => Array.isArray(row) ? [clean(row[0]), typeof row[1] === 'string' ? row[1].trim().slice(0, 12000) : clean(row[1])] : []).filter(row => row.length === 2 && row[1]) : [];
  return {
    ...p, floors: count, heights, travel, unmeasured: config.floorHeightMode === 'individual' ? sanitizeUnmeasured(config.unmeasured, heights.length) : null, manufacturer, job, duplex: job.lifts === 2, known,
    totalHeight: travel != null && p.pit != null && p.overhead != null ? travel + p.pit + p.overhead : null,
    project: clean(config.project), model: clean(config.modelName), location: clean(config.location), liftNo: clean(config.liftNo), quotation: clean(context.quoteNo), quotationDate: clean(context.quoteDate),
    type: ['mr', 'mrl'].includes(config.elevatorType) ? config.elevatorType : null,
    doorCode: ['center', 'side'].includes(config.doorType) ? config.doorType : null,
    doorType: config.doorType === 'side' ? 'Side opening' : 'Centre opening',
  };
}
export const renderManufacturerSheets = config => [renderFactorySheet(manufacturerModel(config), FACTORY_FIELDS)];

export function createManufacturerUI(host, onChange) {
  let config = {}, state = sanitizeManufacturer(), sheets = [], shown = 'all', valid = false, exporting = false, pdfUrl = null;
  host.innerHTML = `<div class="manufacturer-tools" data-planning-only>
    <div class="manufacturer-head"><div><h1>Manufacturer drawing</h1><p>Drawn to scale from the sizes of this lift. A * marks a usual value from earlier factory drawings, until you type the value for this lift.</p></div>
    <div class="manufacturer-actions"><button type="button" id="manufacturerPdf">Export PDF</button><button type="button" id="manufacturerDownload">Download SVG</button><button type="button" id="manufacturerLink">Copy manufacturer link</button></div></div>
    <p class="manufacturer-notice" id="manufacturerNotice" role="status"></p><ul class="manufacturer-checks" id="manufacturerChecks" hidden></ul>
    <details><summary>Values from the factory</summary><div class="manufacturer-fields"><label id="manufacturerDividerField">Divider between the two lifts (mm)<input id="manufacturerDivider" type="number" min="1" max="2000" placeholder="200*"></label>${MAIN_FIELDS.map(([key, label]) => `<label>${escapeXml(label)}<input data-factory="${key}" placeholder="TBC" maxlength="240"></label>`).join('')}${OLDER_FIELDS.map(([key, label]) => `<label hidden>${escapeXml(label)}<input data-factory="${key}" maxlength="240"></label>`).join('')}</div></details>
  </div>
  <div class="manufacturer-views" id="manufacturerViews" role="group" aria-label="Part of the drawing"></div><div class="manufacturer-sheets" id="manufacturerSheets"></div>`;
  const $ = id => host.querySelector('#' + id), divider = $('manufacturerDivider'), notice = $('manufacturerNotice'), pdfButton = $('manufacturerPdf'), views = $('manufacturerViews'), inputs = [...host.querySelectorAll('[data-factory]')];
  const printStyle = document.createElement('style'); host.append(printStyle);
  const clearPdf = () => { if (pdfUrl) { URL.revokeObjectURL(pdfUrl); pdfUrl = null; } notice.querySelector('a')?.remove(); };
  const paint = model => { $('manufacturerSheets').innerHTML = `<article class="manufacturer-sheet" data-view="${shown}">${shown === 'all' ? sheets[0] : renderFactoryView(model, FACTORY_FIELDS, shown)}</article>`; };
  const render = () => {
    clearPdf();
    const model = manufacturerModel({ ...config, manufacturer: state }), values = factoryValues(model), issues = factoryGeometry(model, values).issues, list = [['all', 'Whole sheet'], ...factoryViews(model)];
    sheets = [renderFactorySheet(model, FACTORY_FIELDS)];
    if (!list.some(([key]) => key === shown)) shown = 'all';
    views.innerHTML = list.map(([key, name]) => `<button type="button" data-view="${key}" aria-pressed="${key === shown}">${name}</button>`).join('');
    for (const input of inputs) if (!values.typed(input.dataset.factory)) input.placeholder = values.text(input.dataset.factory);
    $('manufacturerDividerField').hidden = !model.duplex;
    const checks = $('manufacturerChecks'); checks.hidden = !issues.length; checks.innerHTML = issues.map(issue => `<li>${escapeXml(issue)}</li>`).join('');
    paint(model);
    const [, width, height] = sheets[0].match(/width="([^"]+)" height="([^"]+)"/); printStyle.textContent = `@media print{@page manufacturer{size:${width} ${height};margin:0}}`;
  };
  const enable = value => { valid = value; pdfButton.disabled = !value || exporting; for (const id of ['manufacturerDownload', 'manufacturerLink']) $(id).disabled = !value; };
  const ready = () => valid && divider.reportValidity() && !!sheets[0];
  views.addEventListener('click', event => { const button = event.target.closest('[data-view]'); if (!button || !valid) return; shown = button.dataset.view; for (const other of views.children) other.setAttribute('aria-pressed', String(other === button)); paint(manufacturerModel({ ...config, manufacturer: state })); });
  host.querySelector('.manufacturer-tools').addEventListener('input', () => {
    state = sanitizeManufacturer({ divider: divider.value, fields: Object.fromEntries(inputs.map(input => [input.dataset.factory, input.value])) });
    divider.setCustomValidity(divider.value && !state.divider ? 'Enter a divider thickness up to 2000 mm' : '');
    render(); onChange(state);
  });
  const filename = () => `${(config.project || 'Schneider-Lift').replace(/[<>:"/\\|?*]/g, '-').slice(0, 80)}-manufacturer`;
  $('manufacturerDownload').onclick = () => { if (!ready()) return; const url = URL.createObjectURL(new Blob([sheets[0]], { type: 'image/svg+xml' })), a = document.createElement('a'); a.href = url; a.download = filename() + '.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); notice.textContent = 'Drawing downloaded as one SVG sheet.'; };
  pdfButton.onclick = async () => {
    if (exporting || !ready()) return;
    clearPdf(); exporting = true; enable(valid); notice.textContent = 'Preparing one-page PDF…'; const svg = sheets[0], name = filename();
    try {
      const { exportManufacturerPdf } = await import('./manufacturer-pdf.mjs'), result = await exportManufacturerPdf(svg, { filename: name + '.pdf', download: false });
      if (svg !== sheets[0] || !valid) throw new Error('The lift changed. Please export the current drawing again.');
      pdfUrl = URL.createObjectURL(result.blob); notice.textContent = 'One-page PDF ready. '; const link = document.createElement('a'); link.href = pdfUrl; link.download = result.filename; link.textContent = 'Download PDF'; notice.append(link); link.click();
    } catch (error) { notice.textContent = 'PDF export failed: ' + (error?.message || 'Please try again.'); } finally { exporting = false; enable(valid); }
  };
  $('manufacturerLink').onclick = async () => {
    if (!ready()) return;
    try {
      const bytes = new TextEncoder().encode(JSON.stringify({ ...config, manufacturer: state })); let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
      const url = new URL(location.pathname, location.origin); url.searchParams.set('c', btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')); url.searchParams.set('page', 'manufacturer');
      await navigator.clipboard.writeText(url.href); notice.textContent = 'Manufacturer link copied.';
    } catch { notice.textContent = 'Copy the browser address to share this drawing.'; }
  };
  return {
    update(next, warnings = []) {
      enable(true); config = next; state = sanitizeManufacturer(next.manufacturer);
      if (document.activeElement !== divider) divider.value = state.divider;
      for (const input of inputs) { const value = state.fields[input.dataset.factory] || ''; if (document.activeElement !== input) input.value = value; if (OLDER_FIELDS.some(([key]) => key === input.dataset.factory)) input.closest('label').hidden = !value; }
      notice.replaceChildren(...(warnings.length ? ['Please review: ', ...warnings.flatMap(warning => [warning, ' '])] : [])); render();
    },
    invalidate(message) { enable(false); clearPdf(); sheets = []; notice.textContent = message; $('manufacturerSheets').replaceChildren(); views.replaceChildren(); },
    get value() { return state; },
  };
}

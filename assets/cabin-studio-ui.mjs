// Decoration-page controls around the 3D cabin: views, ride, and the customer's finish picker.
import { changedFinishes, hasStudio, pickFinishes } from './cabin-studio-data.mjs';

const TABS = [
  ['cabinStyle', 'ห้องโดยสาร', 'Cabin', 'doors'], ['ceilingFinish', 'ฝ้าเพดาน', 'Ceiling', 'doors'], ['floorFinish', 'พื้น', 'Floor', 'floor'],
  ['handrailFinish', 'ราวจับ', 'Handrail', 'back'], ['copFinish', 'แผงปุ่มในลิฟต์', 'Control panel', 'doors'],
  ['landingDoorFinish', 'ประตูชั้น', 'Landing door', 'landing'], ['hallButtonFinish', 'ปุ่มเรียก', 'Hall button', 'landing'],
];
const VIEWS = [['doors', 'ด้านประตู', 'Doors'], ['back', 'ผนังหลัง', 'Back wall'], ['corner', 'มุมกว้าง', 'Corner'], ['landing', 'หน้าลิฟต์', 'Landing']];
const thumb = id => new URL(`./studio/thumbs/${id.toLowerCase()}.webp`, import.meta.url).href;
const two = (th, en) => `<b lang="th">${th}</b><small lang="en">${en}</small>`;
// The choice of 3D or photo lasts for the visit. Storage can be blocked, which is fine.
const remembered = () => { try { return sessionStorage.getItem('cabin-view') === 'photo' ? 'photo' : null; } catch { return null; } };
const remember = mode => { try { sessionStorage.setItem('cabin-view', mode); } catch { /* private browsing */ } };
const node = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export function mountCabinStudio({ preview, main, clean, embedded, quoted, cabins, libraries, onPick, onCopy }) {
  const customer = clean && !embedded;
  const root = node(`<div class="studio">
    <div class="studio-host"></div>
    <p class="studio-wait" role="status">${two('กำลังเตรียมห้องโดยสาร…', 'Preparing your cabin…')}</p>
    <div class="studio-top"><div class="studio-mode" role="group" aria-label="Preview type"><button type="button" data-mode="3d">3D</button><button type="button" data-mode="photo">${two('ภาพถ่าย', 'Photo')}</button></div>
      <button type="button" class="studio-ride">${two('ลองขึ้นลิฟต์', 'Take a ride')}</button></div>
    <div class="studio-hud" aria-live="off" hidden><span class="studio-arrow"></span><strong></strong><span class="studio-speed"></span></div>
    <div class="studio-views" role="group" aria-label="Camera view">${VIEWS.map(([id, th, en]) => `<button type="button" data-view="${id}">${two(th, en)}</button>`).join('')}</div>
  </div>`);
  preview.prepend(root);
  const $ = q => root.querySelector(q), host = $('.studio-host'), hud = $('.studio-hud'), rideButton = $('.studio-ride');
  let studio = null, loading = null, config = null, active = false, mode = embedded ? 'photo' : remembered() || '3d', broken = false, tab = 'cabinStyle', floor = 0, drawn = '';

  const effective = () => (mode === '3d' && !broken && config && hasStudio(config.cabinStyle) ? '3d' : 'photo');
  const paint = () => {
    const now = effective(); preview.classList.toggle('is-3d', now === '3d'); preview.classList.toggle('no-3d', broken || !!config && !hasStudio(config.cabinStyle));
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === now)));
    root.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(!!studio && b.dataset.view === studio.view)));
    studio?.setActive(active && now === '3d');
  };
  const fail = error => { console.warn('3D cabin unavailable; showing the photo instead.', error); broken = true; paint(); };
  const show = async () => {
    paint(); if (!active || effective() !== '3d') return;
    try {
      loading ||= Promise.all([import('three'), import('three/addons/controls/OrbitControls.js'), import('three/addons/loaders/GLTFLoader.js'), import('./cabin-studio.mjs')]).then(([THREE, orbit, gltf, module]) => module.createCabinStudio(THREE, { OrbitControls: orbit.OrbitControls, GLTFLoader: gltf.GLTFLoader }, host, { onFrame }));
      studio = await loading; paint(); preview.classList.add('is-loading'); await new Promise(r => setTimeout(r, 20));
      const label = `3D view of ${config.cabinStyle}, ${config.carW} × ${config.carD} × ${config.carH} mm`; studio.canvas.setAttribute('aria-label', label);
      if (await studio.update(config)) preview.classList.remove('is-loading'); paint();
    } catch (error) { preview.classList.remove('is-loading'); fail(error); }
  };
  host.addEventListener('studio-lost', () => fail(new Error('WebGL context lost')));

  const levels = () => (config.floorHeights?.length || Math.max(1, (config.floors || 2) - 1)) + 1;
  const onFrame = s => { hud.querySelector('strong').textContent = s.floor + 1; hud.querySelector('.studio-arrow').textContent = s.direction > 0 ? '▲' : s.direction < 0 ? '▼' : ''; };
  rideButton.onclick = async () => {
    if (!studio?.ready || studio.riding) return;
    const top = levels() - 1, from = floor > top ? 0 : floor, to = from === 0 ? top : 0; studio.setView('doors'); paint();
    hud.querySelector('.studio-speed').textContent = `${(+config.speed).toFixed(2).replace(/0$/, '')} m/s`; hud.hidden = false; rideButton.disabled = true;
    try { await studio.ride(config, from, to); floor = to; await new Promise(r => setTimeout(r, 1800)); } finally { hud.hidden = true; rideButton.disabled = false; if (!studio.riding) studio.closeDoors(); }
  };
  root.addEventListener('click', event => {
    const view = event.target.closest('[data-view]'), next = event.target.closest('[data-mode]');
    if (view && studio && !studio.riding) { studio.setView(view.dataset.view); paint(); }
    if (next) { mode = next.dataset.mode; if (!embedded) remember(mode); show(); }
  });

  // Customer panel: finishes can change, size and performance cannot.
  const panel = customer ? node(`<section class="picker" aria-label="Choose finishes">
    <header><h1>${two('แต่งลิฟต์ของคุณ', 'Decorate your lift')}</h1><p class="picker-facts"></p></header>
    <div class="picker-tabs" role="tablist">${TABS.map(([key, th, en]) => `<button type="button" role="tab" id="tab-${key}" data-tab="${key}" aria-controls="pickerOptions">${two(th, en)}</button>`).join('')}</div>
    <div class="picker-options" id="pickerOptions" role="tabpanel"></div>
    <footer><p class="picker-status" role="status"></p><p class="picker-price"><span lang="th">การเปลี่ยนวัสดุอาจมีผลต่อราคา</span> · Changing finishes may change the price.</p>
      <div><button type="button" class="picker-reset">${two('กลับแบบที่เสนอราคา', 'Back to quoted')}</button><button type="button" class="picker-copy">${two('คัดลอกลิงก์แบบของฉัน', 'Copy my design link')}</button></div></footer>
  </section>`) : null;
  const optionsFor = key => key === 'cabinStyle' ? cabins : [{ id: 'none' }, ...libraries.find(l => `${l.category}Finish` === key).options];
  const drawPanel = () => {
    if (!panel || !config) return;
    const now = pickFinishes(config), changed = changedFinishes(quoted, now), facts = `${(+config.capacity).toLocaleString('en-US')} kg · ${Math.max(1, Math.round(config.capacity / 75))} คน/persons · ${config.speed} m/s · ${levels()} ชั้น/floors · ${config.carW} × ${config.carD} × ${config.carH} mm`;
    panel.querySelector('.picker-facts').textContent = facts;
    panel.querySelectorAll('[data-tab]').forEach(b => { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); b.classList.toggle('changed', changed.includes(b.dataset.tab)); });
    const list = panel.querySelector('.picker-options');
    if (drawn !== tab) {
      drawn = tab; list.setAttribute('aria-labelledby', `tab-${tab}`); list.classList.toggle('tall', ['cabinStyle', 'landingDoorFinish'].includes(tab)); list.scrollTop = 0;
      list.innerHTML = optionsFor(tab).map(o => `<button type="button" data-pick="${o.id}">${o.id === 'none' ? `<span class="pick-none" aria-hidden="true"></span>${two('ยังไม่ระบุ', 'Not specified')}` : `<img src="${thumb(o.id)}" alt="" loading="lazy"><b>${o.id}</b>`}${quoted[tab] !== o.id || o.id === 'none' ? '' : tab === 'cabinStyle' && !quoted.cabinSelected ? '<em><span lang="th">แบบเริ่มต้น</span> Starting design</em>' : '<em><span lang="th">ในใบเสนอราคา</span> Quoted</em>'}</button>`).join('');
    }
    list.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pick === now[tab])));
    panel.querySelector('.picker-status').innerHTML = changed.length ? `<b lang="th">เปลี่ยน ${changed.length} รายการ</b> · ${changed.map(k => `${TABS.find(t => t[0] === k)[2]}: ${now[k] === 'none' ? 'not specified' : now[k]}`).join(', ')}` : '<b lang="th">ตรงตามใบเสนอราคา</b> · Same as your quotation';
    panel.querySelector('.picker-reset').disabled = !changed.length;
  };
  if (panel) {
    document.body.classList.add('studio-customer'); main.append(panel);
    panel.addEventListener('click', event => {
      const t = event.target.closest('[data-tab]'), pick = event.target.closest('[data-pick]');
      const look = key => { const view = TABS.find(x => x[0] === key)[3]; if (studio?.ready && !studio.riding && studio.view !== view) studio.setView(view); paint(); };
      if (t) { tab = t.dataset.tab; drawPanel(); look(tab); t.scrollIntoView({ inline: 'center', block: 'nearest' }); }
      if (pick) { onPick({ [tab]: pick.dataset.pick }); look(tab); }
      if (event.target.closest('.picker-reset')) onPick({ ...quoted });
      if (event.target.closest('.picker-copy')) onCopy();
    });
  }
  return {
    update(next) { config = next; drawPanel(); show(); },
    setActive(on) { active = on; show(); },
  };
}

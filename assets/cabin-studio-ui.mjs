// Decoration-page controls around the 3D cabin: views, ride, and the customer's list of chosen finishes.
import { hasStudio, isGlass } from './cabin-studio-data.mjs';
import { metresPerMinute, speedText, usualPersons } from './lift-range.mjs';

const PARTS = [
  ['cabinStyle', 'ห้องโดยสาร', 'Cabin'], ['ceilingFinish', 'ฝ้าเพดาน', 'Ceiling'], ['floorFinish', 'พื้น', 'Floor'], ['handrailFinish', 'ราวจับ', 'Handrail'],
  ['copFinish', 'แผงปุ่มในลิฟต์', 'Control panel'], ['landingDoorFinish', 'ประตูชั้น', 'Landing door'], ['hallButtonFinish', 'ปุ่มเรียก', 'Hall button'], ['controllerFinish', 'ชุดควบคุม', 'Controller'],
];
const VIEWS = [['doors', 'ด้านประตู', 'Doors'], ['back', 'ผนังหลัง', 'Back wall'], ['corner', 'มุมกว้าง', 'Corner'], ['landing', 'หน้าลิฟต์', 'Landing']];
// A glass cabin is looked at from outside first, and the view back is the view out.
const GLASS_VIEWS = [['corner', 'ด้านนอก', 'Outside'], ['doors', 'ภายใน', 'Inside'], ['back', 'มองออกไป', 'View out'], ['landing', 'หน้าลิฟต์', 'Landing']];
export const productPhoto = id => new URL(`./studio/photos/${id.toLowerCase()}.webp`, import.meta.url).href;
const two = (th, en) => `<b lang="th">${th}</b><small lang="en">${en}</small>`;
// The choice of 3D or photo lasts for the visit. Storage can be blocked, which is fine.
const remembered = () => { try { return sessionStorage.getItem('cabin-view') === 'photo' ? 'photo' : null; } catch { return null; } };
const remember = mode => { try { sessionStorage.setItem('cabin-view', mode); } catch { /* private browsing */ } };
const node = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export function mountCabinStudio({ preview, main, clean, embedded, cabins, libraries }) {
  const customer = clean && !embedded;
  const root = node(`<div class="studio">
    <div class="studio-host"></div>
    <p class="studio-wait" role="status">${two('กำลังเตรียมห้องโดยสาร…', 'Preparing your cabin…')}</p>
    <div class="studio-top"><div class="studio-mode" role="group" aria-label="Preview type"><button type="button" data-mode="3d">3D</button><button type="button" data-mode="photo">${two('ภาพถ่าย', 'Photo')}</button></div>
      <button type="button" class="studio-ride">${two('ลองขึ้นลิฟต์', 'Take a ride')}</button></div>
    <div class="studio-hud" aria-live="off" hidden><span class="studio-arrow"></span><strong></strong><span class="studio-speed"></span></div>
    <div class="studio-views" role="group" aria-label="Camera view"></div>
  </div>`);
  preview.prepend(root);
  const $ = q => root.querySelector(q), host = $('.studio-host'), hud = $('.studio-hud'), rideButton = $('.studio-ride');
  let studio = null, loading = null, config = null, active = false, views = null, mode = embedded ? 'photo' : remembered() || '3d', broken = false, floor = 0;

  const effective = () => (mode === '3d' && !broken && config && hasStudio(config.cabinStyle) ? '3d' : 'photo');
  const paint = () => {
    const now = effective(); preview.classList.toggle('is-3d', now === '3d'); preview.classList.toggle('no-3d', broken || !!config && !hasStudio(config.cabinStyle));
    const wanted = isGlass(config?.cabinStyle) ? GLASS_VIEWS : VIEWS;
    if (views !== wanted) { views = wanted; $('.studio-views').innerHTML = views.map(([id, th, en]) => `<button type="button" data-view="${id}">${two(th, en)}</button>`).join(''); }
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
  let looking = false;
  const onFrame = s => {
    if (isGlass(config.cabinStyle)) { // the doors close, the view goes by, the doors open
      const travelling = s.direction !== 0; if (travelling !== looking) { looking = travelling; studio.setView(travelling ? 'back' : 'doors'); paint(); }
    } hud.querySelector('strong').textContent = s.floor + 1; hud.querySelector('.studio-arrow').textContent = s.direction > 0 ? '▲' : s.direction < 0 ? '▼' : ''; };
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

  // Customer view: what was chosen in the meeting, to check against the quotation. Nothing here changes it.
  const panel = customer ? node(`<section class="chosen" aria-labelledby="chosenTitle">
    <header><h1 id="chosenTitle">${two('วัสดุที่คุณเลือก', 'Your selected finishes')}</h1><p class="chosen-note"><b lang="th">ตามใบเสนอราคา</b> As in your quotation</p><p class="chosen-facts"></p></header>
    <ul class="chosen-list"></ul>
  </section>`) : null;
  if (panel) { document.body.classList.add('studio-customer'); main.append(panel); }
  const drawPanel = () => {
    if (!panel) return;
    const job = [config.project, config.liftNo && `Lift ${config.liftNo}`].map(text => String(text || '').trim()).filter(Boolean).join(', ');
    const facts = `${(+config.capacity).toLocaleString('en-US')} kg · ${config.persons || usualPersons(config.capacity)} คน/persons · ${speedText(config.speed)} (${metresPerMinute(config.speed)} m/min) · ${levels()} ชั้น/floors · ${config.carW} × ${config.carD} × ${config.carH} mm`;
    // Keep each fact on one line.
    panel.querySelector('.chosen-facts').textContent = (job ? `${job} · ${facts}` : facts).replace(/(?<=[\d×]) | (?=×)/g, '\u00a0');
    panel.querySelector('.chosen-list').innerHTML = PARTS.map(([key, th, en]) => {
      const cabin = key === 'cabinStyle', option = (cabin ? cabins : libraries.find(l => `${l.category}Finish` === key).options).find(o => o.id === config[key]);
      if (!option) return ''; // left open in the meeting: not on the quotation, so not on this list
      const name = option.group.split(' · ')[0], open = cabin && !Number(config.cabinSelected);
      return `<li data-part="${key}"><span class="chosen-photo"><img src="${productPhoto(option.id)}" alt="${option.id} ${name}"></span><div><p class="chosen-part"><span lang="th">${th}</span> ${en}</p><b>${option.id}</b><p>${name}</p>${cabin ? `<p>${option.description}</p>` : ''}${open ? '<p class="chosen-open"><span lang="th">แบบเริ่มต้น</span> Starting design</p>' : ''}</div></li>`;
    }).join('');
  };
  return {
    update(next) { config = next; drawPanel(); show(); },
    setActive(on) { active = on; show(); },
  };
}

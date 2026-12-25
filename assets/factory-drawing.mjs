// The factory sheet: A3, every view to the scale printed beside its title, from the sizes entered for this lift.
import { createPen, wrap, textWidth, fitScale, CONCRETE, DRAWING_DEFS, INK, LINE } from './drawing-pen.mjs';
import { DRAWN } from './factory-data.mjs';
import { factoryGeometry, factoryValues, show } from './factory-geometry.mjs';
import { jobText, PARTS } from './job-scope.mjs';
import { LOGO } from './factory-logo.mjs';

const SHEET = { width: 4200, height: 2970 }, FONT = "Arial,Helvetica,'Leelawadee UI','Noto Sans Thai',Tahoma,sans-serif";
const STEEL = '#c9cecc', DARK = '#3a3f3d', PALE = '#f4f5f4', WALL = 200;
const view = (ox, oy, scale) => { const k = 10 / scale; return { k, scale, X: x => ox + x * k, Y: y => oy - y * k }; };
const box = (pen, v, x0, y0, x1, y1, weight = LINE.thin, fill = 'none', dash) => pen.rect(v.X(x0), v.Y(y1), (x1 - x0) * v.k, (y1 - y0) * v.k, weight, fill, ...(dash == null ? [] : [dash]));
const about = (m, text) => (m.unmeasured && !m.unmeasured.travel && text !== 'TBC' ? `≈${text}` : text); // rests on floors nobody measured yet
const size = (key, value, name = '', star = '') => ({ key, name, text: value == null ? 'TBC' : `${Math.round(value)}${star}` });

/* ---------- plan parts ---------- */
function rail(pen, v, x, y, dx, dy, big = 1) { // T-rail, blade towards (dx,dy)
  const f = 45 * big, b = 62 * big, t = 9 * big, at = (along, out) => [v.X(x + dx * along - dy * out), v.Y(y + dy * along + dx * out)];
  pen.poly([at(-b, -f), at(-b, f), at(-b + 2 * t, f), at(-b + 2 * t, t), at(0, t), at(0, -t), at(-b + 2 * t, -t), at(-b + 2 * t, -f)], LINE.dim, DARK);
}
function doors(pen, v, g, x0, front, landing) { // one set of leaves with its sill, seen from above
  const sign = front ? 1 : -1, base = front ? 0 : g.D, at = y => base + sign * y, y0 = landing ? 4 : g.sill + g.gap, y1 = landing ? g.sill : g.sill + g.gap + Math.min(DRAWN.carDoor, g.sill + 5), cx = x0 + g.doorX;
  box(pen, v, cx - g.headLeft, Math.min(at(y0), at(y1)), cx + g.headRight, Math.max(at(y0), at(y1)), LINE.thin, '#fff');
  const n = g.panels, tracks = g.side ? n : Math.max(1, n / 2), depth = (y1 - y0) / (tracks + 0.6), leaf = g.doorW / n;
  for (let i = 0; i < n; i++) {
    const track = g.side ? i : (i < n / 2 ? n / 2 - 1 - i : i - n / 2), a = cx - g.doorW / 2 + i * leaf, y = y0 + depth * (0.3 + track);
    box(pen, v, a - (i ? 12 : 25), Math.min(at(y), at(y + depth * 0.62)), a + leaf + (i === n - 1 ? 25 : 12), Math.max(at(y), at(y + depth * 0.62)), LINE.dim, DARK);
  }
}
function counterweight(pen, v, g, x0) {
  const x = x0 + g.cwtX, y = g.cwtY, half = g.cwtRG / 2, deep = 85, along = g.cwt === 'rear';
  const put = (a0, b0, a1, b1, ...style) => along ? box(pen, v, x + a0, y + b0, x + a1, y + b1, ...style) : box(pen, v, x + b0, y + a0, x + b1, y + a1, ...style);
  put(-half + 30, -deep, half - 30, deep, LINE.edge, '#fff'); put(-half + 80, -deep + 20, half - 80, deep - 20, LINE.dim, 'url(#fs-hatch)');
  for (const s of [-1, 1]) if (along) rail(pen, v, x + s * half, y, -s, 0, 0.85); else rail(pen, v, x, y + s * half, 0, -s, 0.85);
}
function car(pen, v, g, x0) {
  const wall = 32, l = x0 + g.carX - g.carW / 2, r = l + g.carW, dl = x0 + g.doorX - g.doorW / 2, dr = dl + g.doorW, f = g.carFront, b = g.carRear, p = (x, y) => [v.X(x), v.Y(y)];
  box(pen, v, l, f, r, b, 0, PALE);
  const front = [[dl, f], [dl, f - 40], [l - wall, f - 40], [l - wall, b + wall]], back = g.through ? null : [r + wall, b + wall];
  if (g.through) {
    pen.poly([[dl, f], [dl, f - 40], [l - wall, f - 40], [l - wall, b + 40], [dl, b + 40], [dl, b], [l, b], [l, f]].map(q => p(...q)), LINE.edge, STEEL);
    pen.poly([[dr, f], [dr, f - 40], [r + wall, f - 40], [r + wall, b + 40], [dr, b + 40], [dr, b], [r, b], [r, f]].map(q => p(...q)), LINE.edge, STEEL);
  } else pen.poly([...front, back, [r + wall, f - 40], [dr, f - 40], [dr, f], [r, f], [r, b], [l, b], [l, f]].map(q => p(...q)), LINE.edge, STEEL);
}
function carRails(pen, v, g, x0) {
  for (const s of [-1, 1]) {
    const tip = x0 + g.carX + s * g.carRG / 2, wallAt = s < 0 ? x0 : g.cwt === 'side' ? x0 + g.cwtX - 130 : x0 + g.W;
    if (Math.abs(wallAt - tip) > 80) box(pen, v, Math.min(wallAt, tip + s * 62), g.axis - 70, Math.max(wallAt, tip + s * 62), g.axis + 70, LINE.dim, '#fff');
    rail(pen, v, tip, g.axis, -s, 0);
  }
  if (g.cwt === 'side') box(pen, v, x0 + g.cwtX + 110, g.cwtY - g.cwtRG / 2 - 70, x0 + g.W, g.cwtY - g.cwtRG / 2 + 10, LINE.dim, '#fff'), box(pen, v, x0 + g.cwtX + 110, g.cwtY + g.cwtRG / 2 - 10, x0 + g.W, g.cwtY + g.cwtRG / 2 + 70, LINE.dim, '#fff');
  else for (const s of [-1, 1]) box(pen, v, x0 + g.cwtX + s * (g.cwtRG / 2 + 95) - 45, g.cwtY - 20, x0 + g.cwtX + s * (g.cwtRG / 2 + 95) + 45, g.D, LINE.dim, '#fff');
}
function shaftWalls(pen, v, g, openings) {
  const parts = [[-WALL, -WALL, 0, g.D + WALL], [g.bank, -WALL, g.bank + WALL, g.D + WALL]], lifts = g.divider ? [0, g.W + g.divider] : [0];
  const cuts = openings ? lifts.map(x => [x + g.doorX - g.openingW / 2, x + g.doorX + g.openingW / 2]) : [];
  const solid = (y0, y1, holes) => { let from = -WALL; for (const [a, b] of holes) { parts.push([from, y0, a, y1]); from = b; } parts.push([from, y0, g.bank + WALL, y1]); };
  solid(-WALL, 0, cuts); solid(g.D, g.D + WALL, g.through ? cuts : []);
  for (const part of parts) box(pen, v, ...part, 0, CONCRETE);
  box(pen, v, 0, 0, g.bank, g.D, 0, '#fff'); // one clean outline over the joints
  pen.rect(v.X(-WALL), v.Y(g.D + WALL), (g.bank + 2 * WALL) * v.k, (g.D + 2 * WALL) * v.k, LINE.thin); pen.rect(v.X(0), v.Y(g.D), g.bank * v.k, g.D * v.k, LINE.cut);
  const gap = (a, b, y0, y1) => { pen.rect(v.X(a), v.Y(y1) - 3, (b - a) * v.k, (y1 - y0) * v.k + 6, 0, '#fff', ''); pen.line(v.X(a), v.Y(y0), v.X(a), v.Y(y1), LINE.cut); pen.line(v.X(b), v.Y(y0), v.X(b), v.Y(y1), LINE.cut); };
  for (const [a, b] of cuts) { gap(a, b, -WALL, 0); if (g.through) gap(a, b, g.D, g.D + WALL); }
  if (g.divider) box(pen, v, g.W, 0, g.W + g.divider, g.D, LINE.edge, CONCRETE);
}

function shaftPlan(pen, area, m, g, keep) {
  const v = fitView(area, g.bank + 2 * WALL, g.D + 2 * WALL, { left: 165, right: 150, top: 175, bottom: 190 }), lifts = g.divider ? [0, g.W + g.divider] : [0], n = key => key == null ? null : key;
  shaftWalls(pen, v, g, true);
  lifts.forEach((x0, i) => {
    pen.existing(keep('carRails') || keep('cwtRails'), () => carRails(pen, v, g, x0));
    pen.existing(keep('counterweight'), () => counterweight(pen, v, g, x0));
    pen.existing(keep('cabin'), () => car(pen, v, g, x0));
    for (const front of g.through ? [true, false] : [true]) { pen.existing(keep('landingDoors'), () => doors(pen, v, g, x0, front, true)); pen.existing(keep('carDoor'), () => doors(pen, v, g, x0, front, false)); }
    const cx = v.X(x0 + g.carX), ay = v.Y(g.axis), pad = v.X(x0 + g.cwtX), py = v.Y(g.cwtY);
    pen.existing(keep('buffers'), () => { pen.rect(cx - 130 * v.k, ay - 130 * v.k, 260 * v.k, 260 * v.k, LINE.dim, '#fff'); pen.circle(cx, ay, 62 * v.k, LINE.edge, '#fff'); pen.circle(pad, py, 48 * v.k, LINE.edge, '#fff'); });
    pen.centre(v.X(x0 + 20), ay, v.X(x0 + g.W - 20), ay); pen.centre(cx, v.Y(-60), cx, v.Y(g.D + 60));
    if (g.cwt === 'side') pen.centre(pad, v.Y(g.cwtY - g.cwtRG / 2 - 130), pad, v.Y(g.D + 60)); else pen.centre(v.X(x0 + g.cwtX - g.cwtRG / 2 - 150), py, v.X(x0 + g.cwtX + g.cwtRG / 2 + 150), py);
    if (Math.abs(g.doorX - g.carX) > 4) pen.centre(v.X(x0 + g.doorX), v.Y(-WALL - 40), v.X(x0 + g.doorX), v.Y(g.carFront + 120));
    pen.leader([[cx + 40 * v.k, ay + 40 * v.k], [cx + 210 * v.k, ay + 210 * v.k]], 'R3', { size: 22 });
    pen.leader(g.cwt === 'side' ? [[pad + 34 * v.k, py - 34 * v.k], [v.X(x0 + g.W) + 8, py - 150 * v.k]] : [[pad + 30 * v.k, py + 30 * v.k], [pad + 230 * v.k, py - 40 * v.k]], 'R4', { size: 22 });
    // inside the car
    const inner = [v.X(x0 + g.carX - g.carW / 2), v.X(x0 + g.carX + g.carW / 2)];
    pen.chain(inner, v.Y(g.carRear - g.carD * 0.17), [size('carW', m.carW, 'Car W')]);
    pen.chain([v.X(x0 + g.carX - g.carRG / 2), v.X(x0 + g.carX + g.carRG / 2)], v.Y(g.axis - g.carD * 0.21), [{ key: 'carRG', name: 'Car RG', text: values(m).text('carRG') }], { from: ay });
    pen.chain([v.Y(g.carRear), v.Y(g.carFront)], v.X(x0 + g.carX - g.carW * 0.36), [size('carD', m.carD, 'Car D')], { upright: true });
    const rg = { key: 'counterweightRG', name: 'CWT RG', text: values(m).text('counterweightRG') };
    if (g.cwt === 'side' && !g.divider) pen.chain([v.Y(g.cwtY + g.cwtRG / 2), v.Y(g.cwtY - g.cwtRG / 2)], v.X(g.W + WALL) + 34, [rg], { upright: true, from: v.X(x0 + g.cwtX) });
    else if (g.cwt === 'side') pen.chain([v.Y(g.cwtY + g.cwtRG / 2), v.Y(g.cwtY - g.cwtRG / 2)], v.X(x0 + g.cwtX) - Math.min(48, (g.cwtX - g.carX - g.carW / 2) * v.k - 8), [rg], { upright: true, size: 19 });
    else pen.chain([v.X(x0 + g.cwtX - g.cwtRG / 2), v.X(x0 + g.cwtX + g.cwtRG / 2)], v.Y(g.D + WALL) - 34, [rg], { from: py });
    // above and below
    const top = v.Y(g.D + WALL);
    pen.chain([x0, x0 + g.carX, x0 + g.W].map(v.X), top - (g.cwt === 'side' ? 84 : 76), [size('carCentreLeft', g.carX, '', '*'), size('carCentreRight', g.W - g.carX, '', '*')], { from: top });
    if (g.cwt === 'side') pen.chain([x0 + g.carX, x0 + g.cwtX, x0 + g.W].map(v.X), top - 36, [size('counterweightCentre', g.cwtX - g.carX, '', '*'), size('counterweightWall', g.W - g.cwtX, '', '*')], { from: top, small: -1 });
    const low = v.Y(-WALL), d0 = x0 + g.doorX - g.doorW / 2, o0 = x0 + g.doorX - g.openingW / 2;
    pen.chain([d0, d0 + g.doorW].map(v.X), low + 38, [size('doorW', m.doorW, 'Door')], { from: v.Y(0) });
    pen.chain([x0, o0, o0 + g.openingW, x0 + g.W].map(v.X), low + 80, [size('returnLeft', o0 - x0, '', '*'), { key: 'openingWidth', name: 'Entrance', text: values(m).text('openingWidth') }, size('returnRight', x0 + g.W - o0 - g.openingW, '', '*')], { from: low });
    pen.chain([x0, x0 + g.W].map(v.X), low + 122, [size('shaftW', m.shaftW, 'Shaft W')], { from: low });
    if (g.divider) pen.text(v.X(x0 + g.W / 2), top - 124, `Lift ${i + 1}`, { size: 26 });
  });
  const low = v.Y(-WALL), l = v.X(-WALL), r = v.X(g.bank + WALL);
  if (g.divider) {
    const star = m.manufacturer.divider ? '' : '*';
    pen.chain([g.W, g.W + g.divider].map(v.X), low + 122, [size('divider', g.divider, '', star)], { from: low, small: -1 });
    pen.chain([0, g.bank].map(v.X), low + 164, [size('bankWidth', m.shaftW == null ? null : g.bank, 'Total shaft W', star)], { from: low });
  }
  pen.chain([v.Y(g.D), v.Y(0)], l - 108, [size('shaftD', m.shaftD, 'Shaft D')], { upright: true, from: l });
  pen.chain([v.Y(g.D), v.Y(g.axis), v.Y(0)], l - 62, [size('axisRear', g.D - g.axis, '', '*'), size('axisFront', g.axis, '', '*')], { upright: true, from: l });
  const door = [v.Y(g.carFront), v.Y(g.sill + g.gap), v.Y(g.sill), v.Y(0)];
  pen.chain(door, r + 24, [size('carDoorDepth', DRAWN.carDoor, '', '*'), { key: 'sillGap', name: '', text: values(m).text('sillGap') }, { key: 'landingSillDepth', name: '', text: values(m).text('landingSillDepth') }], { upright: true, from: r, size: 19 });
  if (g.cwt === 'rear') pen.chain([v.Y(g.D), v.Y(g.cwtY), v.Y(g.axis)], r + 24, [size('counterweightRear', g.D - g.cwtY, '', '*'), size('axisCounterweight', g.cwtY - g.axis, '', '*')], { upright: true, from: r });
  pen.title(v.X(g.bank / 2), low + (g.divider ? 240 : 200), 'Shaft plan layout', `1:${v.scale}`);
}
let current = null; // values of the sheet being drawn
const values = m => current?.m === m ? current.values : (current = { m, values: factoryValues(m) }).values;

function fitView(area, width, height, margin) {
  const w = area.w - margin.left - margin.right, h = area.h - margin.top - margin.bottom - 60, scale = fitScale(width, height, w, h), k = 10 / scale;
  return view(area.x + margin.left + (w - width * k) / 2 + WALL * k, area.y + margin.top + (h + height * k) / 2 - WALL * k, scale);
}

/* ---------- machine level ---------- */
function machinePlan(pen, area, m, g, keep) {
  const mr = m.type !== 'mrl', v = fitView(area, g.bank + 2 * WALL, g.D + 2 * WALL, { left: 160, right: 120, top: 130, bottom: 90 }), lifts = g.divider ? [0, g.W + g.divider] : [0];
  shaftWalls(pen, v, g, false);
  const direct = m.roping === 1;
  lifts.forEach((x0, i) => {
    const cx = x0 + g.carX, wx = x0 + g.cwtX, hole = (x, y) => { box(pen, v, x - 100, y - 100, x + 100, y + 100, LINE.edge, '#fff', '10 6'); pen.line(v.X(x - 100), v.Y(y - 100), v.X(x + 100), v.Y(y + 100), LINE.dim); };
    if (!mr) pen.existing(keep('cabin'), () => box(pen, v, cx - g.carW / 2 - 32, g.carFront - 40, cx + g.carW / 2 + 32, g.carRear + 32, LINE.dim, 'none', '14 8'));
    if (mr) { hole(cx, g.axis); hole(wx, g.cwtY); box(pen, v, x0 + 40, g.axis + 170, x0 + 100, g.axis + 230, LINE.edge); }
    pen.existing(keep('machine'), () => {
      const beam = (a, b, c, d) => { box(pen, v, a, b, c, d, LINE.edge, '#fff'); const wide = c - a > d - b; pen.line(v.X(wide ? a : (a + c) / 2 - 8), v.Y(wide ? (b + d) / 2 - 8 : b), v.X(wide ? c : (a + c) / 2 - 8), v.Y(wide ? (b + d) / 2 - 8 : d), LINE.dim); pen.line(v.X(wide ? a : (a + c) / 2 + 8), v.Y(wide ? (b + d) / 2 + 8 : b), v.X(wide ? c : (a + c) / 2 + 8), v.Y(wide ? (b + d) / 2 + 8 : d), LINE.dim); };
      const reach = 130;
      if (!mr && g.cwt === 'side') { for (const s of [-70, 110]) beam(Math.min(wx + s - 45, x0 + g.W - 95), -reach, Math.min(wx + s + 45, x0 + g.W - 5), g.D + reach); }
      else if (g.cwt === 'rear') for (const s of [-220, 220]) beam(cx + s - 50, -reach, cx + s + 50, g.D + reach);
      else for (const s of [-220, 220]) beam(x0 - reach, g.axis + s - 50, x0 + g.W + (g.divider ? 40 : reach), g.axis + s + 50);
      // gearless machine: sheave on the rope line, body beside it
      const along = g.cwt === 'rear', my = along ? (g.axis + g.cwtY) / 2 : g.axis, mx = along ? cx : mr ? (cx + wx) / 2 : wx - 20, turn = mr ? along : false;
      const part = (a, b, c, d, ...style) => turn ? box(pen, v, mx + a, my + b, mx + c, my + d, ...style) : mr ? box(pen, v, mx + b, my + a, mx + d, my + c, ...style) : box(pen, v, mx + a, my + b, mx + c, my + d, ...style);
      part(-250, -230, -40, 230, LINE.edge, STEEL); part(-300, -90, -250, 90, LINE.thin, DARK); part(-30, -210, 60, 210, LINE.edge, '#fff');
      for (let n = -18; n <= 48; n += 11) turn || !mr ? pen.line(v.X(mx + n), v.Y(my - 205), v.X(mx + n), v.Y(my + 205), LINE.dim) : pen.line(v.X(mx - 205), v.Y(my + n), v.X(mx + 205), v.Y(my + n), LINE.dim);
      if (!direct) { // 2:1: both rope ends are fixed here
        const hitch = (x, y) => { box(pen, v, x - 130, y - 65, x + 130, y + 65, LINE.edge, '#fff'); for (const q of [-75, -25, 25, 75]) pen.circle(v.X(x + q), v.Y(y), 15 * v.k, LINE.dim, DARK); };
        if (mr && along) { hitch(cx, g.axis - 230); hitch(cx - 340, g.cwtY); } else if (mr) { hitch(cx, g.axis - 60); hitch(wx, g.axis + 330); } else if (along) { hitch(cx, g.axis - 130); hitch(cx + 330, g.cwtY); } else { hitch(cx - g.carRG / 2 + 40, g.axis - 180); hitch(wx - 10, g.axis + 420); }
      } else if (mr) { const y = along ? g.cwtY - 160 : g.axis, x = along ? cx : wx - 160; box(pen, v, x - (along ? 45 : 170), y - (along ? 170 : 45), x + (along ? 45 : 170), y + (along ? 170 : 45), LINE.edge, '#fff'); }
    });
    if (mr) {
      const bx = Math.min(cx + 290, x0 + g.W - 520);
      pen.existing(keep('controller'), () => { box(pen, v, bx, 90, bx + 500, 390, LINE.edge, '#fff'); pen.text(v.X(bx + 250), v.Y(215), 'Controller', { size: 17 }); });
    }
    pen.centre(v.X(x0 + 20), v.Y(g.axis), v.X(x0 + g.W - 20), v.Y(g.axis)); pen.centre(v.X(cx), v.Y(-WALL - 30), v.X(cx), v.Y(g.D + WALL + 30));
    const top = v.Y(g.D + WALL), low = v.Y(-WALL);
    pen.chain([x0, cx, x0 + g.W].map(v.X), top - 96, [size('machineCentreLeft', g.carX, '', '*'), size('machineCentreRight', g.W - g.carX, '', '*')], { from: top });
    if (g.cwt === 'rear') pen.chain([cx - 220, cx, cx + 220].map(v.X), top - 30, [size('beam', 220, '', '*'), size('beam', 220, '', '*')], { from: top, small: -1 });
    else if (!mr) pen.chain([cx, wx, x0 + g.W].map(v.X), top - 36, [size('beamCentre', wx - cx, '', '*'), size('beamWall', g.W - g.cwtX, '', '*')], { from: top, small: -1 });
    pen.chain([x0, x0 + g.W].map(v.X), low + 44, [size('shaftW', m.shaftW, 'Shaft W')], { from: low });
    if (g.divider) pen.text(v.X(x0 + g.W / 2), top - 136, `Lift ${i + 1}`, { size: 26 });
    const mark = (x, y, name, anchor = 'middle') => pen.text(v.X(x), v.Y(y), name, { size: 24, bold: true, halo: true, anchor });
    if (!mr && g.cwt === 'side') { mark(wx - 150, g.D + 60, 'R2'); mark(wx - 150, -100, 'R1'); }
    else if (g.cwt === 'rear') { mark(cx, g.D + 60, 'R1'); mark(cx, -100, 'R2'); } else { mark(x0 - 100, g.axis - 20, 'R1'); mark(x0 + g.W + (g.divider ? -70 : 100), g.axis - 20, 'R2'); }
  });
  const l = v.X(-WALL), r = v.X(g.bank + WALL), low = v.Y(-WALL), wind = g.D * 0.72;
  if (g.divider) { const star = m.manufacturer.divider ? '' : '*'; pen.chain([g.W, g.W + g.divider].map(v.X), low + 44, [size('divider', g.divider, '', star)], { from: low, small: -1 }); }
  const opening = (y0, y1) => box(pen, v, -WALL, y0, 0, y1, LINE.edge, '#fff');
  if (mr) { // machine-room door in the side wall, opening outwards
    if (g.cwt === 'side') { // the beams rest on the side walls, so the door goes in the front wall
      box(pen, v, 60, -WALL, 1060, 0, LINE.edge, '#fff'); pen.line(v.X(60), v.Y(-WALL), v.X(-360), v.Y(-WALL - 380), LINE.edge); pen.leader([[v.X(-200), v.Y(-WALL - 236)], [v.X(-WALL) - 40, v.Y(-WALL - 90)]], ['M/R door', '1000 × 2100*', 'opens outward'], { size: 17, anchor: 'end' });
    } else { opening(60, 1060); pen.line(v.X(-WALL), v.Y(60), v.X(-WALL - 420), v.Y(420), LINE.edge); pen.leader([[v.X(-WALL - 220), v.Y(250)], [v.X(-WALL - 220), low + 60]], ['M/R door 1000 × 2100*', 'opens outward'], { size: 17, anchor: 'start' }); }
  }
  if (!mr || g.D >= 1700) {
    const c = mr ? Math.max(g.cwt === 'side' ? g.axis + 520 : 1360, wind) : wind; opening(c - 250, c + 250); pen.line(v.X(-WALL / 2), v.Y(c - 250), v.X(-WALL / 2), v.Y(c + 250), LINE.thin);
    pen.leader([[v.X(-WALL / 2), v.Y(c + 150)], [v.X(-WALL) - 24, v.Y(c + 330)]], ['Ventilation', 'window', '500 × 500*'], { size: 17, anchor: 'end' });
  }
  pen.chain([v.Y(g.D), v.Y(g.axis), v.Y(0)], r + 34, [size('axisRear', g.D - g.axis, '', '*'), size('axisFront', g.axis, '', '*')], { upright: true, from: r });
  pen.chain([v.Y(g.D), v.Y(0)], r + 84, [size('shaftD', m.shaftD, mr ? 'M/R D' : 'Shaft D')], { upright: true, from: r });
  pen.title(v.X(g.bank / 2), low + 132, mr ? 'M/R plan layout' : 'Top floor plan layout', `1:${v.scale}`);
}

/* ---------- hoistway section ---------- */
function section(pen, area, m, g, keep) {
  const mr = m.type !== 'mrl', pit = m.pit ?? 1500, over = m.overhead ?? 4200, slab = 300, room = mr ? DRAWN.machineRoom : 0;
  const floors = m.floors ?? 2, rises = m.heights.length ? m.heights.map(h => h ?? 3400) : [3400], levels = rises.reduce((all, h) => [...all, all.at(-1) + h], [0]), T = levels.at(-1);
  const bottom = -pit - 250, top = T + over + 250 + (mr ? room + 200 : 0), across = g.D + 2 * WALL + 480, paperW = area.w - 330, paperH = area.h - 90;
  let zA = Infinity, zB = Infinity, skip = 0, scale = fitScale(across, top - bottom, paperW, paperH);
  if (scale > 60) { const a = Math.max(g.openingH + 150, Math.min(levels[1] - 320, 3400)), b = Math.max(T - 1300, Math.min(T - 360, levels.at(-2) + g.openingH + 80)); if (b - a > 700) { zA = a; zB = b; skip = b - a - 260; scale = fitScale(across, top - bottom - skip, paperW, paperH); } }
  const k = 10 / scale, x0 = area.x + 190 + (480 + WALL) * k + Math.max(0, (paperW - across * k) / 2), yTop = area.y + Math.max(0, (paperH - (top - bottom - skip) * k) / 2);
  const X = y => x0 + y * k, Y = z => yTop + (top - (z >= zB ? z : Math.min(z, zA) + skip)) * k, seen = z => z <= zA || z >= zB;
  const piece = (a, b, z0, z1, ...style) => { for (const [lo, hi] of zA === Infinity ? [[z0, z1]] : [[z0, Math.min(z1, zA)], [Math.max(z0, zB), z1]]) if (hi > lo) pen.rect(X(a), Y(hi), (b - a) * k, Y(lo) - Y(hi), ...style); };
  const lines = (y, z0, z1, weight, dash) => { for (const [lo, hi] of zA === Infinity ? [[z0, z1]] : [[z0, Math.min(z1, zA)], [Math.max(z0, zB), z1]]) if (hi > lo) pen.line(X(y), Y(lo), X(y), Y(hi), weight, ...(dash == null ? [] : [dash])); };
  const wall = (a, b, open) => { let from = bottom + 250; const end = T + over; for (const z of open ? levels : []) { piece(a, b, from, z, 0, CONCRETE, ''); lines(a, from, z, LINE.thin); lines(b, from, z, LINE.cut); from = z + g.openingH; if (seen(z)) { pen.line(X(a), Y(z), X(b), Y(z), LINE.cut); pen.line(X(a), Y(z + g.openingH), X(b), Y(z + g.openingH), LINE.cut); } } piece(a, b, from, end, 0, CONCRETE, ''); lines(a, from, end, open ? LINE.thin : LINE.thin); lines(b, from, end, LINE.thin); lines(open ? b : a, from, end, LINE.cut); };
  piece(0, g.D, -pit, T + over, 0, '#fff', '');
  wall(-WALL, 0, true); if (g.through) wall(g.D + WALL, g.D, true); else wall(g.D, g.D + WALL, false);
  piece(-WALL, g.D + WALL, bottom, -pit, LINE.cut, CONCRETE, '');
  for (const [i, z] of levels.entries()) if (seen(z) && seen(z - slab)) {
    pen.rect(X(-WALL - 480), Y(z), 480 * k, slab * k, 0, CONCRETE, ''); pen.line(X(-WALL - 480), Y(z), X(-WALL), Y(z), LINE.cut); pen.line(X(-WALL - 480), Y(z - slab), X(-WALL), Y(z - slab), LINE.thin);
    const n = i + 1, tx = X(-WALL - 470); if (seen(z + 900)) { pen.poly([[tx, Y(z) - 13], [tx + 14, Y(z) - 13], [tx + 7, Y(z) - 1]], LINE.dim, '#fff', true, ''); pen.text(tx + 18, Y(z) - 5, `${n} FL`, { size: 19, anchor: 'start', halo: true }); }
  }
  // rails, ropes, counterweight and buffers stand in the shaft behind the car
  const buffer = Math.min(750, Math.max(200, pit * 0.42)), free = Math.max(0, over - g.carH), hang = Math.min(520, Math.max(170, free * 0.3)), deck = mr ? T + over + 250 : Math.min(Math.max(T + over - 1000, T + g.carH + hang + 130), T + over - 560), railTop = mr ? T + over - 60 : deck, cwtHigh = Math.min(2600, Math.max(1500, m.carH ?? 2400)), cwtZ = -pit + buffer + Math.min(300, pit * 0.12), side = g.cwt === 'side';
  pen.existing(keep('carRails'), () => { lines(g.axis - 45, -pit, railTop, LINE.dim); lines(g.axis + 45, -pit, railTop, LINE.dim); });
  if (!side) pen.existing(keep('cwtRails'), () => { lines(g.cwtY - 38, -pit, railTop, LINE.dim); lines(g.cwtY + 38, -pit, railTop, LINE.dim); });
  const carZ = T, carTop = carZ + g.carH, sheaveZ = carTop + hang, yoke = hang * 0.62, guard = Math.min(700, free * 0.55), spinZ = deck + (mr ? 620 : 330), direct = m.roping === 1, R = 200;
  const rope = (pts) => pen.poly(pts.map(([y, z]) => [X(y), Y(z)]), LINE.dim, 'none', false);
  pen.existing(keep('counterweight'), () => {
    const half = side ? g.cwtRG / 2 - 60 : 85, dash = side ? '12 7' : undefined;
    piece(g.cwtY - half, g.cwtY + half, cwtZ, cwtZ + cwtHigh, LINE.edge, side ? 'none' : '#fff', dash); if (!side) piece(g.cwtY - half + 18, g.cwtY + half - 18, cwtZ + 100, cwtZ + cwtHigh - 260, LINE.dim, 'url(#fs-hatch)'); 
    if (!direct && !side) pen.circle(X(g.cwtY), Y(cwtZ + cwtHigh + 90), 80 * k, LINE.edge, '#fff');
  });
  pen.existing(keep('buffers'), () => {
    const stand = (y, high) => { const half = 62; piece(y - 130, y + 130, -pit, -pit + 40, LINE.edge, DARK); piece(y - half, y + half, -pit + 40, -pit + high * 0.62, LINE.edge, '#fff'); piece(y - 34, y + 34, -pit + high * 0.62, -pit + high, LINE.edge, STEEL); piece(y - 60, y + 60, -pit + high, -pit + high + 24, LINE.edge, DARK); };
    stand(g.axis, buffer); stand(side ? Math.min(g.D - 180, g.axis + 480) : g.cwtY, buffer * 0.85);
  });
  // ladder in the pit
  for (const y of [70, 110]) lines(y, -pit + 60, 900, LINE.dim); for (let z = -pit + 200; z < 850; z += 280) if (seen(z)) pen.line(X(70), Y(z), X(110), Y(z), LINE.dim);
  // doors
  for (const z of levels) if (seen(z) && seen(z + g.doorH + 300)) pen.existing(keep('landingDoors'), () => {
    for (const f of g.through ? [1, -1] : [1]) { const at = y => f > 0 ? y : g.D - y, p = (a, b, z0, z1, ...s) => piece(Math.min(at(a), at(b)), Math.max(at(a), at(b)), z0, z1, ...s); p(g.sill - 48, g.sill - 14, z, z + g.doorH + 40, LINE.edge, STEEL); p(6, g.sill, z - 45, z, LINE.thin, DARK); p(4, g.sill, z + g.doorH + 50, z + g.doorH + 290, LINE.thin, '#fff'); p(0, 40, z - 330, z - 45, LINE.dim, '#fff'); }
  });
  // the car at the top floor
  pen.existing(keep('carFrame'), () => { piece(g.carFront - 60, g.carRear + 40, carZ - 190, carZ - 40, LINE.edge, STEEL); piece(g.axis - 65, g.axis + 65, carZ - 330, carTop + yoke, LINE.thin, '#fff'); piece(g.axis - 95, g.axis + 95, carTop + yoke * 0.55, carTop + yoke, LINE.edge, STEEL); piece(g.axis - 95, g.axis + 95, carZ - 360, carZ - 190, LINE.edge, STEEL); });
  pen.existing(keep('cabin'), () => { piece(g.carFront, g.carRear, carZ - 40, carZ, LINE.edge, DARK); piece(g.carFront, g.carRear, carZ, carTop, LINE.edge, '#fbfcfb'); piece(g.carRear, g.carRear + 32, carZ, carTop, LINE.thin, STEEL); piece(g.carFront - 10, g.carRear + 32, carTop, carTop + 45, LINE.edge, STEEL); for (const y of [g.carRear - 40, g.carFront + g.carD * 0.62]) piece(y - 14, y + 14, carTop + 45, carTop + 45 + guard, LINE.dim, '#fff'); piece(g.carFront + g.carD * 0.62, g.carRear - 26, carTop + 15 + guard, carTop + 45 + guard, LINE.dim, '#fff'); });
  pen.existing(keep('carDoor'), () => { for (const f of g.through ? [1, -1] : [1]) { const at = y => f > 0 ? y : g.D - y, p = (a, b, z0, z1, ...s) => piece(Math.min(at(a), at(b)), Math.max(at(a), at(b)), z0, z1, ...s); const y = g.sill + g.gap; p(y + 12, y + 44, carZ, carZ + g.doorH + 40, LINE.edge, STEEL); p(y, y + 80, carZ - 45, carZ, LINE.thin, DARK); p(y, y + 110, carZ + g.doorH + 60, carZ + g.doorH + 320, LINE.thin, '#fff'); p(y + 6, y + 14, carZ - 45 - Math.min(750, pit * 0.5), carZ - 45, LINE.thin, DARK); } });
  // machine and ropes
  if (mr) {
    const z = T + over; piece(-WALL, g.D + WALL, z, z + 250, LINE.cut, CONCRETE, '');
    piece(-WALL, 0, z + 250, z + 250 + room, 0, CONCRETE, ''); piece(g.D, g.D + WALL, z + 250, z + 250 + room, 0, CONCRETE, ''); piece(0, g.D, z + 250, z + 250 + room, LINE.cut, '#fff', ''); lines(-WALL, z + 250, z + 250 + room, LINE.thin, ''); lines(g.D + WALL, z + 250, z + 250 + room, LINE.thin, '');
    piece(-WALL, g.D + WALL, z + 250 + room, z + 450 + room, LINE.cut, CONCRETE, '');
    for (const y of [g.axis, side ? null : g.cwtY]) if (y != null) piece(y - 100, y + 100, z - 4, z + 254, 0, '#fff', '');
    pen.existing(keep('machine'), () => { piece(-60, g.D + 60, deck + 150, deck + 330, LINE.edge, '#fff'); piece(-60, g.D + 60, deck + 166, deck + 314, LINE.dim, 'none'); for (const y of [40, g.D - 40]) piece(y - 70, y + 70, deck, deck + 150, LINE.edge, CONCRETE, ''); });
    pen.existing(keep('controller'), () => { const y = 120; piece(y, y + 300, deck, deck + 1700, LINE.edge, '#fff'); pen.line(X(y + 270), Y(deck + 60), X(y + 270), Y(deck + 1640), LINE.dim); });
  } else {
    piece(-WALL, g.D + WALL, T + over, T + over + 250, LINE.cut, CONCRETE, '');
    pen.existing(keep('machine'), () => { piece(-90, g.D + 90, deck, deck + 150, LINE.edge, '#fff'); piece(-90, g.D + 90, deck + 14, deck + 136, LINE.dim, 'none'); });
  }
  const spinY = side ? g.axis : g.axis + R, reach = g.cwtY - g.axis, turnR = 150;
  pen.existing(keep('machine'), () => {
    if (side) { const z = spinZ + (mr ? 60 : 0); piece(g.axis - 230, g.axis + 230, z - 170, z + 230, LINE.edge, STEEL); piece(g.axis - 45, g.axis + 45, z - 210, z + 210, LINE.edge, '#fff'); for (const q of [-30, -15, 0, 15, 30]) lines(g.axis + q, z - 205, z + 205, LINE.dim); piece(g.axis + 230, g.axis + 290, z - 80, z + 80, LINE.thin, DARK); }
    else {
      pen.circle(X(spinY), Y(spinZ), (R + 40) * k, LINE.edge, STEEL); pen.circle(X(spinY), Y(spinZ), R * k, LINE.edge, '#fff'); pen.circle(X(spinY), Y(spinZ), 60 * k, LINE.edge, DARK);
      if (reach > 2 * R + 20) pen.circle(X(g.cwtY - turnR), Y(spinZ - 420), turnR * k, LINE.edge, '#fff');
    }
  });
  pen.existing(keep('ropes'), () => {
    const carEnd = direct ? carTop + yoke : sheaveZ, cwtEnd = cwtZ + cwtHigh + (direct ? 0 : 90), spread = [-24, -8, 8, 24];
    if (side) { for (const q of spread) rope([[g.axis + q, carEnd], [g.axis + q, spinZ - 170]]); }
    else {
      for (const q of [-10, 0, 10]) rope([[g.axis + q, carEnd], [g.axis + q, spinZ]]);
      let from = [g.cwtY, spinZ];
      if (reach > 2 * R + 20) { const c = [g.cwtY - turnR, spinZ - 420], dy = c[0] - spinY, dz = c[1] - spinZ, dist = Math.hypot(dy, dz), tilt = Math.asin((R - turnR) / dist), a = Math.atan2(dz, dy) + Math.PI / 2 - tilt; rope([[spinY + R * Math.cos(a), spinZ + R * Math.sin(a)], [c[0] + turnR * Math.cos(a), c[1] + turnR * Math.sin(a)]]); from = [g.cwtY, c[1]]; }
      for (const q of [-10, 0, 10]) lines(g.cwtY + q, cwtEnd, from[1], LINE.dim);
    }
    if (!direct) { pen.circle(X(g.axis), Y(sheaveZ), Math.min(110, hang * 0.36) * k, LINE.edge, '#fff'); pen.circle(X(g.axis), Y(sheaveZ), 30 * k, LINE.dim, DARK); }
  });
  // lights at both ends and every 7 m at most
  for (const z of [-pit + 500, T + over - 500]) { const x = X(g.D) - 16, y = Y(z); pen.circle(x, y, 9, LINE.thin, '#fff'); pen.line(x - 6, y - 6, x + 6, y + 6, LINE.dim, ''); pen.line(x - 6, y + 6, x + 6, y - 6, LINE.dim, ''); }
  if (zA !== Infinity) { const y = (Y(zA) + Y(zB)) / 2, l = X(-WALL) - 90, r = X(g.D + WALL) + 30, mid = X(g.D * 0.3); pen.rect(l, Y(zB), r - l, Y(zA) - Y(zB), 0, '#fff', ''); for (const d of [-1, 1]) { const at = d < 0 ? Y(zB) : Y(zA); pen.poly([[l, at], [mid - 26, at], [mid - 10, at - 22], [mid + 10, at + 22], [mid + 26, at], [r, at]], LINE.thin, 'none', false, ''); } pen.text(mid + 34, y + 7, `${floors} stops, floor heights in the table`, { size: 17, anchor: 'start' }); }
  const l = X(-WALL - 480), r = X(g.D + WALL);
  if (m.carH != null) pen.chain([Y(carTop), Y(carZ)], X(g.carRear) - 26, [size('carH', m.carH, 'Car H')], { upright: true });
  pen.chain([Y(g.doorH), Y(0)], l - 16, [size('doorH', m.doorH, 'Door H')], { upright: true, from: l });
  pen.chain([Y(g.openingH), Y(0)], l - 62, [{ key: 'openingHeight', name: 'Entrance H', text: values(m).text('openingHeight') }], { upright: true, from: l });
  pen.chain([Y(T + over), Y(T), Y(0), Y(-pit)], l - 112, [size('overhead', m.overhead, 'Overhead'), { key: 'travel', name: 'Travel', text: about(m, show(m.travel)) }, size('pit', m.pit, 'Pit')], { upright: true, from: l });
  if (mr) pen.chain([Y(T + over + 250 + room), Y(T + over + 250)], l - 112, [size('machineRoom', room, 'M/R H', '*')], { upright: true, from: X(-WALL) });
  pen.chain([Y(T + over), Y(T + over - 500)], r + 34, [size('lightTop', 500)], { upright: true, from: r }); pen.chain([Y(-pit + 500), Y(-pit)], r + 34, [size('lightBottom', 500)], { upright: true, from: r });
  const between = [Y(T + over - 500), Y(-pit + 500)]; pen.chain(between, r + 78, [{ key: 'lighting', name: 'Shaft lighting, distance', text: '≤ 7000' }], { upright: true, from: r }); pen.chain([Y(T + over), Y(-pit)], r + 122, [{ key: 'ringBeam', name: 'Ring beam or embedded iron, distance', text: '≤ 2000' }], { upright: true, from: r });
  const base = Y(bottom), foot = side ? Math.min(g.D - 180, g.axis + 480) : g.cwtY; for (const [y, name] of [[g.axis, 'R3'], [foot, 'R4']]) { pen.line(X(y), base + 4, X(y), base + 38, LINE.edge, ''); pen.poly([[X(y), base + 4], [X(y) - 6, base + 18], [X(y) + 6, base + 18]], 0, INK, true, ''); pen.text(X(y) + 8, base + 36, name, { size: 22, anchor: 'start' }); }
  pen.title(X(g.D / 2), Math.min(area.y + area.h - 14, base + 116), 'Hoistway section layout', `1:${scale}`);
}

/* ---------- entrance, head of the shaft in 3D, roping ---------- */
function entrance(pen, area, m, g) {
  const across = g.openingW + 900, high = g.openingH + 700, w = area.w - 250, h = area.h - 150, scale = fitScale(across, high, w, h), k = 10 / scale, v = view(area.x + 150 + (w - across * k) / 2 + 300 * k, area.y + 20 + (h + high * k) / 2 - 150 * k, scale), W = g.openingW, H = g.openingH;
  box(pen, v, -300, -150, W + 600, 0, 0, CONCRETE); pen.line(v.X(-300), v.Y(0), v.X(W + 600), v.Y(0), LINE.cut);
  box(pen, v, -300, 0, 0, H + 550, 0, CONCRETE); box(pen, v, W, 0, W + 600, H + 550, 0, CONCRETE); box(pen, v, 0, H, W, H + 550, 0, CONCRETE);
  pen.poly([[0, 0], [0, H], [W, H], [W, 0]].map(([x, z]) => [v.X(x), v.Y(z)]), LINE.cut, 'none', false);
  const side = (W - g.doorW) / 2; pen.poly([[side, 0], [side, g.doorH], [W - side, g.doorH], [W - side, 0]].map(([x, z]) => [v.X(x), v.Y(z)]), LINE.thin, 'none', false, '14 8'); pen.centre(v.X(W / 2), v.Y(-120), v.X(W / 2), v.Y(H + 120));
  for (const [z, name] of [[DRAWN.hallButton, ['Hall button', 'wire hole φ30']], [DRAWN.hallButton + DRAWN.fireBox, ['Fire box wire hole', '(base floor only)']]]) { pen.circle(v.X(W + 150), v.Y(z), Math.max(5, 30 * k), LINE.edge, '#fff'); pen.leader([[v.X(W + 150) - 8, v.Y(z)], [v.X(W) - 26, v.Y(z)]], name, { size: 17, anchor: 'end' }); }
  pen.chain([v.X(0), v.X(W)], v.Y(-150) + 34, [{ key: 'openingWidth', name: 'Entrance W', text: values(m).text('openingWidth') }], { from: v.Y(0) });
  pen.chain([v.X(W), v.X(W + 150)], v.Y(H + 550) - 16, [size('buttonOffset', 150)], { from: v.Y(DRAWN.hallButton + DRAWN.fireBox), small: -1 });
  pen.chain([v.Y(H), v.Y(0)], v.X(-300) - 74, [{ key: 'openingHeight', name: 'Entrance H', text: values(m).text('openingHeight') }], { upright: true, from: v.X(-300) });
  pen.chain([v.Y(g.doorH), v.Y(0)], v.X(-300) - 30, [size('doorH', m.doorH, 'Door H')], { upright: true, from: v.X(-300) });
  pen.chain([DRAWN.hallButton + DRAWN.fireBox, DRAWN.hallButton, 0].map(v.Y), v.X(W + 600) + 26, [size('fireBoxHeight', DRAWN.fireBox), size('hallButtonHeight', DRAWN.hallButton)], { upright: true, from: v.X(W + 600) });
  pen.title(v.X(W / 2), v.Y(-150) + 116, 'Preserved door entrance', `1:${scale}`);
  pen.text(v.X(W / 2), v.Y(-150) + 156, 'Heights from the finished floor, decoration included', { size: 17 });
}
function headroom(pen, area, m, g, keep) { // the head of the shaft with its side wall cut away
  const mr = m.type !== 'mrl', over = m.overhead ?? 4200, C = Math.cos(Math.PI / 6), S = 0.5, W = g.W, D = g.D, t = WALL, H = Math.max(over, g.openingH + 300), base = -300, extra = mr ? 1000 : 0, porch = 420, cut = Math.min(1000, H * 0.25);
  const spanX = (W + D + 2 * t + porch) * C, spanY = (W + D + 2 * t + porch) * S + H - base + extra, w = area.w - 230, h = area.h - 150, scale = fitScale(spanX, spanY, w, h), k = 10 / scale;
  const ox = area.x + 110 + (w - spanX * k) / 2 + (t + porch + t) * C * k, oy = area.y + 40 + (h + spanY * k) / 2 + base * k - (W + 2 * t + porch) * S * k;
  const P = (x, y, z) => [ox + (x + y) * C * k, oy + ((x - y) * S - z) * k], face = (pts, weight, fill, dash) => pen.poly(pts.map(p => P(...p)), weight, fill, true, ...(dash == null ? [] : [dash]));
  const solid = (x0, y0, z0, x1, y1, z1, front = '#fff', side = '#e3e7e5', top = '#f7f8f7', weight = LINE.thin) => { face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], weight, top); face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], weight, front); face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], weight, side); };
  const line = (a, b, weight = LINE.thin) => pen.line(...P(...a), ...P(...b), weight), side = g.cwt === 'side', free = Math.max(0, H - g.carH), hang = Math.min(480, free * 0.3), deck = mr ? H + 250 : Math.min(Math.max(H - 1000, g.carH + hang + 130), H - 560);
  // far walls, then what stands in the shaft from the back to the front
  face([[0, 0, H], [0, D, H], [0, D, base], [0, 0, base]], LINE.thin, '#e6e9e8', ''); face([[0, D, H], [W, D, H], [W, D, base], [0, D, base]], LINE.thin, '#f1f3f2', '');
  if (!mr) face([[0, D * 0.4, H - 900], [0, D * 0.4 + 500, H - 900], [0, D * 0.4 + 500, H - 400], [0, D * 0.4, H - 400]], LINE.thin, '#4a504e', '');
  const railTop = mr ? H : deck, rails = (x, y) => solid(x - 20, y - 45, base, x + 20, y + 45, railTop, STEEL, '#aeb5b2', '#fff', LINE.dim);
  const weights = () => { pen.existing(keep('cwtRails'), () => { for (const s of [1, -1]) if (side) rails(g.cwtX, g.cwtY + s * g.cwtRG / 2); else rails(g.cwtX - s * g.cwtRG / 2, g.cwtY); }); };
  if (!side) weights();
  pen.existing(keep('carRails'), () => rails(g.carX - g.carRG / 2 - 30, g.axis));
  const l = g.carX - g.carW / 2 - 32, r = g.carX + g.carW / 2 + 32, f = g.carFront - 40, b = g.carRear + 32, roof = g.carH + 45, guard = Math.min(700, free * 0.5);
  pen.existing(keep('cabin'), () => { solid(l, f, -60, r, b, roof, '#fff', '#dfe4e2', '#eef1f0', LINE.edge); for (const [p, q] of [[[l + 40, b - 40], [r - 40, b - 40]], [[l + 40, g.axis + 160], [l + 40, b - 40]], [[r - 40, g.axis + 160], [r - 40, b - 40]]]) { line([...p, roof + guard], [...q, roof + guard]); line([...p, roof + guard / 2], [...q, roof + guard / 2], LINE.dim); line([...p, roof], [...p, roof + guard]); line([...q, roof], [...q, roof + guard]); } });
  pen.existing(keep('carFrame'), () => { solid(r, g.axis - 65, -250, r + 26, g.axis + 65, roof + hang * 0.6, STEEL, '#b9c0bd'); solid(l - 20, g.axis - 60, roof + hang * 0.3, r + 26, g.axis + 60, roof + hang * 0.6, STEEL, '#b9c0bd'); });
  pen.existing(keep('ropes'), () => { for (const q of [-30, 0, 30]) line([g.carX + q, g.axis, roof + hang * 0.6], [g.carX + q, g.axis, deck], LINE.dim); });
  pen.existing(keep('carRails'), () => rails(g.carX + g.carRG / 2 + 30, g.axis));
  if (side) weights();
  const machine = z => pen.existing(keep('machine'), () => {
    const along = !side, x = side ? g.cwtX : g.carX, ends = mr ? 0 : t * 0.6;
    if (mr && side) { for (const s of [220, -220]) solid(0, g.axis + s - 50, z, W, g.axis + s + 50, z + 200, STEEL, '#b9c0bd'); const mx = (g.carX + g.cwtX) / 2; solid(mx - 230, g.axis + 40, z + 200, mx + 230, g.axis + 250, z + 640, STEEL, '#aeb5b2'); solid(mx - 210, g.axis - 60, z + 215, mx + 210, g.axis + 30, z + 625, DARK, '#565d5a'); return; }
    for (const s of along ? [-220, 220] : [-80, 70]) solid(x + s - 40, -ends, z, x + s + 40, D + ends, z + 180, STEEL, '#b9c0bd');
    const my = along ? (g.axis + g.cwtY) / 2 : g.axis; solid(x - 250, my - 220, z + 180, x - 30, my + 220, z + 600, STEEL, '#aeb5b2'); solid(x - 20, my - 200, z + 195, x + 60, my + 200, z + 585, DARK, '#565d5a', '#8b9390'); for (const q of [0, 15, 30, 45]) line([x - 20 + q * 1.4, my - 200, z + 585], [x - 20 + q * 1.4, my + 200, z + 585], LINE.dim);
  });
  if (!mr) machine(deck);
  // cut walls
  const rim = mr ? null : '#8d9592';
  face([[W, D, cut], [W, D, H], [W + t, D, H], [W + t, D, cut]], LINE.thin, '#f1f3f2', ''); face([[W + t, D, cut], [W + t, D + t, cut], [W + t, D + t, H], [W + t, D, H]], LINE.cut, CONCRETE, '');
  if (rim) { face([[-t, D, H], [W + t, D, H], [W + t, D + t, H], [-t, D + t, H]], LINE.edge, rim, ''); face([[-t, -t, H], [0, 0, H], [0, D, H], [-t, D, H]], LINE.edge, rim, ''); }
  face([[W, 0, cut], [W + t, 0, cut], [W + t, D + t, cut], [W, D, cut]], LINE.edge, CONCRETE, ''); face([[W + t, -t, base], [W + t, D + t, base], [W + t, D + t, cut], [W + t, -t, cut]], LINE.edge, '#d4d9d7', '');
  face([[-t, -t, base], [W + t, -t, base], [W + t, -t, H], [-t, -t, H]], LINE.edge, CONCRETE, ''); face([[W + t, -t, cut], [W + t, 0, cut], [W + t, 0, H], [W + t, -t, H]], LINE.cut, CONCRETE, '');
  if (rim) face([[-t, -t, H], [W + t, -t, H], [W + t, 0, H], [0, 0, H]], LINE.edge, rim, '');
  if (mr) { // machine-room floor with its rope holes, the machine standing on it
    const top = H + 250; face([[-t, -t, H], [W + t, -t, H], [W + t, -t, top], [-t, -t, top]], LINE.edge, CONCRETE, ''); face([[W + t, -t, H], [W + t, D + t, H], [W + t, D + t, top], [W + t, -t, top]], LINE.edge, CONCRETE, ''); face([[-t, -t, top], [W + t, -t, top], [W + t, D + t, top], [-t, D + t, top]], LINE.cut, '#eef0ef', '');
    for (const [x, y] of [[g.carX, g.axis], [g.cwtX, g.cwtY]]) face([[x - 100, y - 100, top], [x + 100, y - 100, top], [x + 100, y + 100, top], [x - 100, y + 100, top]], LINE.edge, INK, ''); machine(top);
  }
  // front: floor, entrance, hall button and, for MRL, the controller recess
  const a = g.doorX - g.openingW / 2, e = a + g.openingW, open = pts => face(pts, LINE.edge, '#2b302e', '');
  open([[a, -t, 0], [e, -t, 0], [e, -t, g.openingH], [a, -t, g.openingH]]); face([[a + 90, -t, 0], [e - 20, -t, 0], [e - 20, -t, g.openingH - 60], [a + 90, -t, g.openingH - 60]], LINE.thin, '#e9edeb', '');
  for (let i = 1; i < g.panels; i++) { const x = a + 90 + (g.openingW - 110) * i / g.panels; line([x, -t, 0], [x, -t, g.openingH - 60]); }
  solid(-t, -t - porch, base, W + t, -t, 0, CONCRETE, '#d4d9d7', '#fbfcfb');
  pen.circle(...P(Math.min(e + 130, W + t - 60), -t, DRAWN.hallButton), 6, LINE.thin, '#fff');
  const ey = area.y + area.h - 96;
  if (!mr) {
    const x = e + 260 + 400 < W + t ? e + 260 : a - 560 > -t ? a - 560 : null;
    if (x != null) { open([[x, -t, 300], [x + 400, -t, 300], [x + 400, -t, 1800], [x, -t, 1800]]); face([[x + 60, -t, 300], [x + 400, -t, 300], [x + 400, -t, 1760], [x + 60, -t, 1760]], LINE.thin, '#e9edeb', ''); }
    const note = x == null ? ['Controller cabinet: no room for its W400 × H1500*', 'recess beside this door, place it outside the shaft'] : ['Controller recess W400 × H1500*,', 'or the cabinet outside the shaft'];
    if (x == null) pen.text(area.x + area.w - 40, ey, note[0], { size: 17, anchor: 'end' }), pen.text(area.x + area.w - 40, ey + 20, note[1], { size: 17, anchor: 'end' }); else { const q = P(x + 200, -t, 700), right = Math.max(q[0] + 60, P(W + t, -t, 0)[0] + 24); pen.leader([q, [right, ey - 30]], note, { size: 17 }); }
  }
  const slant = (from, to, o, label) => { const A = P(...from), B = P(...to), a1 = [A[0] + o[0], A[1] + o[1]], b1 = [B[0] + o[0], B[1] + o[1]], turn = Math.atan2(b1[1] - a1[1], b1[0] - a1[0]) * 180 / Math.PI; for (const [p, q] of [[A, a1], [B, b1]]) pen.line(...p, q[0] + o[0] * 0.12, q[1] + o[1] * 0.12, LINE.dim, ''); pen.line(...a1, ...b1, LINE.dim, ''); const dx = b1[0] - a1[0], dy = b1[1] - a1[1], d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d; for (const [p, s] of [[a1, 1], [b1, -1]]) pen.poly([p, [p[0] + s * ux * 15 - uy * 3.4, p[1] + s * uy * 15 + ux * 3.4], [p[0] + s * ux * 15 + uy * 3.4, p[1] + s * uy * 15 - ux * 3.4]], 0, INK, true, ''); pen.text((a1[0] + b1[0]) / 2 + uy * 7, (a1[1] + b1[1]) / 2 - ux * 7, `${label.name} ${label.text}`, { size: 21, turn, halo: true, 'data-dimension': label.key }); };
  const top = mr ? H + 250 : H, lift = mr ? 118 : 46; slant([0, D + t, top], [W, D + t, top], [lift * 0.7, -lift], size('shaftW', m.shaftW, 'Shaft W')); slant([-t, 0, top], [-t, D, top], [-34, -46], size('shaftD', m.shaftD, 'Shaft D'));
  const edge = P(W + t, D + t, 0)[0]; pen.chain([P(W + t, D + t, over)[1], P(W + t, D + t, 0)[1]], edge + 56, [size('overhead', m.overhead, 'Overhead')], { upright: true, from: edge });
  const near = P(-t, -t, 0)[0]; pen.chain([P(-t, -t, g.openingH)[1], P(-t, -t, 0)[1]], near - 40, [{ key: 'openingHeight', name: 'Entrance H', text: values(m).text('openingHeight') }], { upright: true, from: near });
  pen.title(area.x + area.w / 2, area.y + area.h - 20, 'Overhead 3D layout', `1:${scale}, side wall cut away`);
}
function roping(pen, area, m, keep) {
  const x = area.x + area.w / 2, y = area.y, direct = m.roping === 1, known = m.roping != null, R = 44, carX = x - R, cwtX = x + R + 34, sy = y + 80;
  pen.existing(keep('machine'), () => { pen.circle(x, sy, R, LINE.edge, STEEL); pen.circle(x, sy, 12, LINE.edge, DARK); if (cwtX - carX > 2 * R + 6) pen.circle(cwtX - 24, sy + 62, 24, LINE.edge, '#fff'); });
  const carY = y + 300, cwtY = y + 250;
  pen.existing(keep('ropes'), () => {
    const tangent = [[x + R * 0.86, sy - R * 0.5], [cwtX - 3, sy + 50]];
    pen.line(...tangent[0], ...tangent[1], LINE.edge);
    if (direct) { pen.line(carX, sy, carX, carY - 20, LINE.edge); pen.line(cwtX, sy + 62, cwtX, cwtY - 16, LINE.edge); }
    else { pen.line(carX, sy, carX, carY - 44, LINE.edge); pen.line(carX - 44, y + 20, carX - 44, carY - 44, LINE.edge); pen.rect(carX - 66, y + 8, 44, 12, LINE.edge, DARK); pen.circle(carX - 22, carY - 44, 22, LINE.edge, '#fff'); pen.line(cwtX, sy + 62, cwtX, cwtY - 36, LINE.edge); pen.line(cwtX + 40, y + 20, cwtX + 40, cwtY - 36, LINE.edge); pen.rect(cwtX + 18, y + 8, 44, 12, LINE.edge, DARK); pen.circle(cwtX + 20, cwtY - 36, 20, LINE.edge, '#fff'); }
  });
  const c = direct ? carX : carX - 22, w = direct ? cwtX : cwtX + 20; pen.rect(c - 62, carY - 20, 124, 130, LINE.cut, PALE); pen.text(c, carY + 54, 'Car', { size: 24 }); pen.rect(w - 26, cwtY - 14, 52, 170, LINE.cut, 'url(#fs-hatch)'); pen.text(w, cwtY + 182, 'CWT', { size: 22 });
  pen.title(x, area.y + 500, known ? `Roping ${m.roping}:1` : 'Roping TBC'); pen.text(x, area.y + 542, direct ? 'Ropes fixed on car and CWT' : 'Rope ends fixed at the top', { size: 17 });
}

/* ---------- tables ---------- */
const REQUESTS = ['M/R temperature +5 to +40 °C.', 'M/R humidity below 85% at 25 °C.', 'M/R free of flammable, explosive and corrosive gases.', 'Power supply fluctuation ±7%. If more, please check with us.', 'M/R floor can bear 700 kg/m².', 'M/R has a switch box for main and lighting power, with yellow and green building earth wire.', 'Hoistway horizontal size is clearance by plumb line. Vertical deviation 0 to +50 mm.', 'All preserved entrances: vertical deviation 0 to 20 mm.', 'Hoistway is only for the elevator.', 'Pit base is plain concrete and waterproof.', 'Hoistway without access for people.', 'Door entrance wall thickness 250 mm or less. If more, please check with us.', 'Elevator intercom connects to the monitor room.', 'Others as in the construction requests.'];
const FIELD_ROWS = ['motorModel', 'motorPower', 'ratedCurrent', 'supply', 'lightingPower', 'controller', 'ropes', 'sheave', 'carRail', 'counterweightRail', 'r1', 'r2', 'r3', 'r4', 'minimumFloorDistance', 'elevatorName', 'contractNo', 'productNo'];
const ON_VIEWS = ['carRG', 'counterweightRG', 'openingWidth', 'openingHeight', 'sillGap', 'landingSillDepth'];

function floorTable(pen, m, bottom) {
  const count = Math.max(22, m.floors ?? 2), step = 40, x = 70, widths = [90, 95, 115], top = bottom - 332 - (count + 2) * step;
  const cell = (cx, y, text, options) => pen.text(cx, y, text, { size: 23, ...options }), middle = [x + 45, x + 137, x + 242];
  const names = [...Array.from({ length: count }, (_, i) => String(count - i)), 'G', 'PIT'];
  names.forEach((name, row) => {
    const y = top + row * step, floor = +name; pen.rect(x, y, 300, step, LINE.thin); if (floor === m.floors) pen.rect(x, y, 300, step, 0, '#e8f1ed');
    const value = name === 'PIT' ? show(m.pit) : floor && m.floors && floor < m.floors ? `${m.unmeasured?.floors.includes(floor - 1) ? '≈' : ''}${show(m.heights[floor - 1])}` : floor && floor === m.floors ? show(m.overhead) : '';
    cell(middle[0], y + 29, name); if (floor && floor <= (m.floors ?? 0)) cell(middle[1], y + 29, '●', { size: 16 }); if (value) cell(middle[2], y + 29, value, { 'data-floor': name });
  });
  const y = top + names.length * step; for (const line of [x + widths[0], x + widths[0] + widths[1]]) pen.line(line, top, line, y + 70, LINE.thin);
  pen.rect(x, y, 300, 70); [['Bldg.', 'floor'], ['Serve', 'floor'], ['Floor', 'height']].forEach((pair, i) => pair.forEach((word, j) => cell(middle[i], y + 30 + j * 25, word, { size: 20 })));
  pen.rect(x, y + 70, 300, 42); cell(x + 150, y + 99, `Top row ${m.floors ?? ''}: overhead`, { size: 19 });
  [['M', 'Base', 'floor'], ['E', 'Emerg.', 'door'], ['N', 'Non-stop', 'door']].forEach(([mark, a, b], i) => { pen.rect(x + i * 100, y + 112, 100, 110); cell(x + 50 + i * 100, y + 144, mark); cell(x + 50 + i * 100, y + 176, a, { size: 18 }); cell(x + 50 + i * 100, y + 198, b, { size: 18 }); });
  pen.rect(x, y + 222, 300, 55); cell(x + 150, y + 257, 'Scale unit: mm'); pen.rect(x, y + 277, 300, 55); cell(x + 150, y + 311, "Don't scale the drawing", { size: 20 });
  return top;
}
function specification(pen, m, g, job) {
  const x = 3500, width = 630, split = 250, step = 51, v = values(m), text = v.text, mrl = m.type === 'mrl', known = m.type != null;
  let y = 70; pen.text(x + width / 2, y + 48, 'Elevator specification', { size: 42 }); y += 68;
  const line = (name, value, key) => {
    let s = 23; const room = width - split - 14, lines = textWidth(value, s) <= room ? [value] : wrap(value, room, s = 18), high = Math.max(step, lines.length * 21 + 10);
    pen.rect(x, y, split, high); pen.rect(x + split, y, width - split, high); pen.text(x + split / 2, y + high / 2 + 7, name, { size: textWidth(name, 21) > split - 10 ? 18 : 21 });
    lines.forEach((part, i) => pen.text(x + split + (width - split) / 2, y + high / 2 + s * 0.36 - (lines.length - 1) * 10.5 + i * 21, part, { size: s, 'data-field': key })); y += high;
  };
  const ordinary = g.carD <= g.carW * 1.4 && (m.capacity ?? 0) <= 2000, floors = m.floors ? `${m.floors}/${m.floors}/${m.floors * (g.through ? 2 : 1)}` : 'TBC';
  line('Work', job.work, 'work'); line('Arrangement', job.lifts, 'arrangement');
  line('Type', known ? `Traction, ${mrl ? 'MRL' : 'MR'} (${mrl ? 'no machine room' : 'machine room'})` : 'TBC', 'elevatorType');
  line('Name', v.typed('elevatorName') ? text('elevatorName') : ordinary ? 'Passenger elevator*' : 'TBC', 'elevatorName'); line('Model', show(m.model), 'model'); line('Roping', m.roping ? `${m.roping} : 1` : 'TBC', 'roping');
  line('Contract no.', text('contractNo'), 'contractNo'); line('Product no.', text('productNo'), 'productNo');
  line('Rated load kg', show(m.capacity), 'capacity'); line('Rated speed m/s', m.speed == null ? 'TBC' : Number.isInteger(m.speed) ? m.speed.toFixed(1) : String(m.speed), 'speed'); line('Floor/stop/door', floors, 'stops'); line('Travelling height', about(m, show(m.travel)), 'travel'); line('Total height', about(m, show(m.totalHeight)), 'totalHeight'); line('Min. floor distance', text('minimumFloorDistance'), 'minimumFloorDistance');
  line('Car dimension mm', `W${show(m.carW)} × D${show(m.carD)} × H${show(m.carH)}`, 'car'); line('Door opening', m.doorCode ? `${m.doorType}, ${m.doorPanels ?? '?'} panel${m.doorPanels === 1 ? '' : 's'}${g.through ? ', front and rear' : ''}` : 'TBC', 'doorType'); line('Door width mm', show(m.doorW), 'doorW'); line('Door height mm', show(m.doorH), 'doorH');
  for (const [name, key] of [['T/M model', 'motorModel'], ['Motor power kW', 'motorPower'], ['Rated current A', 'ratedCurrent'], ['Voltage V', 'supply'], ['Lighting power', 'lightingPower'], ['Controller', 'controller'], ['Ropes', 'ropes'], ['Sheave dia. mm', 'sheave'], ['Car guide rail', 'carRail'], ['CWT guide rail', 'counterweightRail']]) line(name, text(key), key);
  line('OH height mm', show(m.overhead), 'overhead'); line('Pit depth mm', show(m.pit), 'pit');
  pen.rect(x, y, width, 42); pen.text(x + width / 2, y + 29, 'Support bearing point data (kN)', { size: 21 }); y += 42;
  for (const [name, key] of [['Machine beam R1', 'r1'], ['Machine beam R2', 'r2'], ['Pit, car side R3', 'r3'], ['Pit, CWT side R4', 'r4']]) line(name, text(key), key);
  const room = 2470 - y - 48, lines = size => REQUESTS.flatMap((request, i) => wrap(`${i + 1}. ${request}`, width - 20, size)); let small = 20; while (small > 12 && lines(small).length * small * 1.24 > room) small -= 0.5;
  pen.text(x + width / 2, y + 32, 'Technology requests', { size: 21 }); lines(small).forEach((part, i) => pen.text(x + 10, y + 34 + (i + 1) * small * 1.24, part, { size: small, anchor: 'start' }));
  // title block
  y = 2480; const row = (name, value, key, high = 46) => { const s = textWidth(value, 21) > width - 190 ? 15 : 21, lines = wrap(value, width - 190, s).slice(0, 2); pen.rect(x, y, width, high); pen.text(x + 10, y + high / 2 + 7, name, { size: 19, anchor: 'start' }); lines.forEach((part, i) => pen.text(x + 180, y + high / 2 + 7 - (lines.length - 1) * 9 + i * 18, part, { size: s, anchor: 'start', 'data-field': key })); y += high; };
  row('Project', show(m.project), 'project'); row('Location', show(m.location), 'location', 40); row('Lift no.', show(m.liftNo), 'liftNo', 40); row('Quotation', [m.quotation || 'TBC', m.quotationDate].filter(Boolean).join('  '), 'quotation', 40);
  pen.rect(x, y, 330, 126); pen.text(x + 165, y + 34, 'Elevator shaft plan layout', { size: 20 }); pen.text(x + 10, y + 90, 'Construction no:', { size: 19, anchor: 'start' });
  ['', 'Sign', 'Date'].forEach((name, c) => ['', 'Design', 'Check'].forEach((job, r) => { pen.rect(x + 330 + c * 100, y + r * 42, 100, 42); const word = r ? (c ? '' : job) : name; if (word) pen.text(x + 380 + c * 100, y + r * 42 + 28, word, { size: 18 }); })); y += 126;
  pen.rect(x, y, width, 2900 - y); const w = 330, h = w * LOGO.height / LOGO.width; pen.raw(`<image x="${x + 14}" y="${(y + (2900 - y - h) / 2).toFixed(1)}" width="${w}" height="${h.toFixed(1)}" href="${LOGO.href}"/>`); pen.text(x + w + 34, y + 44, 'Schneider Lift', { size: 23, anchor: 'start' }); pen.text(x + w + 34, y + 72, '(Thailand) Co., Ltd.', { size: 23, anchor: 'start' });
}
function approval(pen, m, notes, job, kept) {
  pen.rect(2700, 70, 800, 92); pen.text(3100, 108, 'FOR MANUFACTURER REVIEW', { size: 30, bold: true }); pen.text(3100, 143, 'NOT FOR CONSTRUCTION. Valid only with the stamp “INSTALLATION PURPOSE”', { size: 19 });
  const y = 2620; pen.rect(1420, y, 830, 280); pen.rect(2250, y, 620, 280); pen.rect(2870, y, 630, 280);
  let ty = y + 28; const say = (text, options = {}) => wrap(text, 806, 17).forEach(part => { if (ty < y + 276) pen.text(1432, ty, part, { size: 17, anchor: 'start', ...options }); ty += 20.5; });
  say('* Usual value from earlier factory drawings. The manufacturer confirms it for this lift.'); say('TBC: not known yet. Sizes without * are the sizes entered for this lift.'); if (m.unmeasured) say(`≈ Floor height not measured yet, ${m.unmeasured.travel ? 'shared out evenly from the total travel' : 'usual height taken'}. Measure on site before production.`, { bold: true });
  if (job.kept) { say(`Modernization. Existing parts that stay${kept ? ' (grey, dashed)' : ''}: ${job.kept}.`, { bold: true }); say('Existing shaft: check every size on site before production.'); }
  for (const note of notes) say(`Check: ${note}`, { bold: true });
  pen.text(2262, y + 34, 'Confirm by client:', { size: 22, anchor: 'start' }); pen.text(2262, y + 84, 'Sign:', { size: 22, anchor: 'start' }); pen.line(2250, y + 110, 2870, y + 110); pen.text(2262, y + 142, 'Stamp:', { size: 22, anchor: 'start' }); ['Y', 'M', 'D'].forEach((letter, i) => pen.text(2470 + i * 120, y + 262, letter, { size: 22 }));
  wrap('This drawing is confirmed completely. Any change is written in the change log.', 600, 18).forEach((part, i) => pen.text(2882, y + 32 + i * 23, part, { size: 18, anchor: 'start' })); pen.line(2870, y + 110, 3500, y + 110); pen.text(2882, y + 142, 'Change log:', { size: 22, anchor: 'start' });
}

/** Drawing for one configuration. `labels` names the factory fields for the list of extra details. */
export function drawFactorySheet(m, labels) {
  current = { m, values: factoryValues(m) };
  const v = current.values, g = factoryGeometry(m, v), pen = createPen(), job = jobText(m.job), keep = key => m.job.keep.includes(key), kept = m.job.keep.some(key => PARTS.some(([k]) => k === key)), typed = m.manufacturer.fields;
  const extra = [...m.known.map(([name, value]) => [name, value]), ...labels.filter(([key]) => typed[key] && !FIELD_ROWS.includes(key) && !ON_VIEWS.includes(key)).map(([key, name]) => [name, typed[key]])];
  const areas = m.duplex
    ? { section: { x: 400, y: 100, w: 1010, h: 2770 }, plan: { x: 1430, y: 1340, w: 2060, h: 1250 }, top: { x: 1430, y: 190, w: 1400, h: 1130 }, entrance: { x: 2840, y: 190, w: 650, h: 1130 }, roping: { x: 70, y: 110, w: 300, h: 560 } }
    : { section: { x: 400, y: 100, w: 1010, h: 2770 }, plan: { x: 1430, y: 100, w: 1130, h: 1230 }, top: { x: 2560, y: 190, w: 930, h: 1140 }, head: { x: 1430, y: 1370, w: 1200, h: 1220 }, entrance: { x: 2660, y: 1370, w: 830, h: 1220 }, roping: { x: 70, y: 110, w: 300, h: 560 } };
  section(pen, areas.section, m, g, keep); shaftPlan(pen, areas.plan, m, g, keep); machinePlan(pen, areas.top, m, g, keep); entrance(pen, areas.entrance, m, g); if (areas.head) headroom(pen, areas.head, m, g, keep);
  roping(pen, areas.roping, m, keep); floorTable(pen, m, 2900); specification(pen, m, g, job); approval(pen, m, g.issues, job, kept);
  let height = SHEET.height;
  if (extra.length) { // long supplied details continue below the drawing, on the same sheet
    const size = 20, columns = 3, width = (SHEET.width - 140 - 60) / columns, rows = extra.flatMap(([name, value]) => wrap(`${name}: ${value}`, width - 10, size)), per = Math.ceil(rows.length / columns), top = SHEET.height - 20;
    height = top + 110 + per * 27 + 60; pen.text(70, top + 50, 'Supplied project and factory details', { size: 30, anchor: 'start' });
    rows.forEach((row, i) => pen.text(70 + Math.floor(i / per) * (width + 30), top + 96 + (i % per) * 27, row, { size, anchor: 'start', 'data-detail': 'supplied' })); pen.rect(70, top, SHEET.width - 140, height - top - 50, LINE.edge);
  }
  pen.rect(40, 40, SHEET.width - 80, height - 80, LINE.thin); pen.rect(70, 70, SHEET.width - 140, SHEET.height - 140, LINE.cut); pen.line(3500, 70, 3500, 2900, LINE.cut);
  return { markup: pen.toString(), height, areas, geometry: g };
}
const wrapSvg = (markup, x, y, width, height, physical = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}"${physical ? ` width="${width / 10}mm" height="${height / 10}mm"` : ''} font-family="${FONT}" role="img" aria-label="Manufacturer drawing"><defs>${DRAWING_DEFS}</defs><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="white"/>${markup}</svg>`;
export function renderFactorySheet(m, labels) { const sheet = drawFactorySheet(m, labels); return wrapSvg(sheet.markup, 0, 0, SHEET.width, sheet.height); }
export const factoryViews = m => [['plan', 'Shaft plan'], ['top', m.type === 'mrl' ? 'Top floor plan' : 'Machine room plan'], ['section', 'Hoistway section'], ['entrance', 'Door entrance'], ...(m.duplex ? [] : [['head', 'Overhead 3D']])];
export function renderFactoryView(m, labels, name) { const sheet = drawFactorySheet(m, labels), { x, y, w, h } = sheet.areas[name] || sheet.areas.plan; return wrapSvg(sheet.markup, x, y, w, h, false); }

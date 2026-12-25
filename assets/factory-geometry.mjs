// Where everything sits in the shaft, in mm. Origin: inside front-left corner of the shaft, y towards the rear.
import { DRAWN, typicalFactory } from './factory-data.mjs';

const clamp = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));
const number = value => { const n = Number(String(value ?? '').replace(/\s*(mm|kn|kw|a)\.?$/i, '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
const show = value => value == null || value === '' ? 'TBC' : String(value);

// For a modernization, values of a part that stays are the existing ones, never a usual value.
const PART_VALUES = { machine: ['motorModel', 'motorPower', 'ratedCurrent', 'sheave'], controller: ['controller'], ropes: ['ropes'], carRails: ['carRail'], cwtRails: ['counterweightRail'] };

/** Text for one factory value: what staff typed, else the typical value marked *, else TBC. */
export function factoryValues(m) {
  const typical = typicalFactory({ elevatorType: m.type, capacity: m.capacity, speed: m.speed, roping: m.roping, carW: m.carW, doorW: m.doorW, doorH: m.doorH, doorType: m.doorCode });
  const typed = m.manufacturer.fields, stays = {};
  for (const [part, keys] of Object.entries(PART_VALUES)) if (m.job.keep.includes(part)) for (const key of keys) { stays[key] = 'Existing'; delete typical[key]; }
  if (m.job.keep.includes('carRails')) delete typical.carRG; if (m.job.keep.includes('cwtRails')) delete typical.counterweightRG; // measured on site
  return {
    text: key => typed[key] || stays[key] || (typical[key] ? `${typical[key]}*` : 'TBC'),
    number: key => typed[key] ? number(typed[key]) : number(typical[key]),
    typed: key => !!typed[key], known: key => !!(typed[key] || typical[key]),
  };
}

export function factoryGeometry(m, values = factoryValues(m)) {
  const W = m.shaftW ?? 2000, D = m.shaftD ?? 2000, carW = m.carW ?? 1400, carD = m.carD ?? 1400, carH = m.carH ?? 2400, doorW = m.doorW ?? 900, doorH = m.doorH ?? 2100;
  const through = m.entrances === 2, issues = [];
  const sill = values.number('landingSillDepth') ?? DRAWN.landingCentre, gap = values.number('sillGap') ?? DRAWN.sillGap;
  const carFront = sill + gap + DRAWN.carDoor, axis = carFront + carD / 2, carRear = carFront + carD;
  const beside = W - carW, behind = D - carRear - (through ? DRAWN.carDoor + gap + sill : 0);
  const asked = values.text('counterweight');
  const cwt = through ? 'side' : /rear|back|หลัง/i.test(asked) ? 'rear' : /side|left|right|ข้าง/i.test(asked) ? 'side'
    : m.type === 'mrl' ? (beside >= DRAWN.sideRoom || behind < DRAWN.rearRoom ? 'side' : 'rear')
      : (behind >= DRAWN.rearRoom || beside < DRAWN.sideRoom ? 'rear' : 'side');
  const carRG = values.number('carRG') ?? carW + DRAWN.railAllowance;
  const cwtLimit = cwt === 'rear' ? W - 260 : D - sill - 260;
  const cwtRG = clamp(values.number('counterweightRG') ?? (cwt === 'rear' ? carW * 0.72 : carD * 0.68), 400, Math.max(500, cwtLimit));
  const left = cwt === 'side' ? clamp(beside * 0.27, Math.min(100, beside / 3), 250) : beside / 2;
  const five = value => Math.round(value / 5) * 5, carX = cwt === 'side' ? five(left + carW / 2) : W / 2, right = W - carX - carW / 2;
  const cwtX = cwt === 'side' ? five(W - Math.max(90, (right - 100) / 2)) : carX;
  const cwtY = cwt === 'side' ? clamp(axis + 60, sill + cwtRG / 2 + 90, D - cwtRG / 2 - 90) : D - five(clamp(behind * 0.45, 90, 220));
  const side = m.doorCode === 'side', panels = m.doorPanels ?? 2;
  const headLeft = side ? doorW / 2 + 60 : doorW + 10, headRight = side ? doorW / 2 + doorW / panels + 80 : doorW + 10;
  const shift = Math.max(0, (carW - doorW) / 2);
  const doorX = Math.round(clamp(clamp(carX, headLeft + 80, W - headRight - 80), carX - shift, carX + shift) / 5) * 5;
  const openingW = values.number('openingWidth') ?? doorW + DRAWN.entranceWider, openingH = values.number('openingHeight') ?? doorH + DRAWN.entranceHigher;
  const divider = m.duplex ? m.manufacturer.divider || DRAWN.divider : 0;

  if (carW + 100 > W) issues.push(`Car ${carW} mm wide in a ${W} mm shaft leaves no room for rails and walls.`);
  if (behind < 0) issues.push(`Doors and a ${carD} mm deep car need ${Math.round(D - behind)} mm; the shaft is ${D} mm deep.`);
  else if (cwt === 'rear' && behind < DRAWN.rearRoom) issues.push(`${Math.round(behind)} mm is left behind the car. A rear counterweight usually needs about ${DRAWN.rearRoom} mm.`);
  if (through && behind > 60) issues.push(`${Math.round(behind)} mm is left between the car and the rear door. With doors front and rear the car is usually about ${Math.round(carD + behind)} mm deep here.`);
  if (m.overhead && m.overhead - carH < 800) issues.push(`${Math.round(m.overhead - carH)} mm is left above the car roof at the top floor. The factory must confirm this overhead.`);
  if (cwt === 'side' && beside < DRAWN.sideRoom) issues.push(`${Math.round(beside)} mm is left beside the car. A side counterweight usually needs about ${DRAWN.sideRoom} mm.`);
  if (headLeft + headRight > W) issues.push(`The door header is about ${headLeft + headRight} mm wide; the shaft is ${W} mm.`);
  const lowest = Math.min(...m.heights.map(h => h ?? Infinity)), least = values.number('minimumFloorDistance') ?? doorH + DRAWN.floorAboveDoor;
  if (lowest < least) issues.push(`The lowest floor height is ${lowest} mm. The door needs at least ${least} mm.`);
  if (m.unmeasured) issues.push(`${m.unmeasured.floors.length} of ${m.heights.length} floor heights are not measured yet. Measure them before the factory makes rails and landing doors.`);
  return { W, D, carW, carD, carH, doorW, doorH, through, sill, gap, carFront, carRear, axis, carX, carRG, cwt, cwtRG, cwtX, cwtY, doorX, headLeft, headRight, openingW, openingH, divider, side, panels, issues, behind, beside, bank: m.duplex ? 2 * W + divider : W };
}
export { show, number };

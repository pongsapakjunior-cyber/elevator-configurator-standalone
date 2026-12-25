// What the factory's own shaft drawings say, by lift type, rated load and speed. Everything here is
// "typical": the sheet marks it with * until staff type the value the factory gave for this lift.
const row = (type, capacity, speed, motorModel, motorPower, ratedCurrent, loads, extra = {}) => Object.freeze({ type, capacity, speed, motorModel, motorPower, ratedCurrent, loads, ...extra });
export const FACTORY_LIFTS = Object.freeze([
  row('mrl', 320, 0.4, 'FAXI200-1', 1.7, 4.5, null),
  row('mrl', 320, 1, 'FAXI200-1', 2.7, 6.2, null),
  row('mrl', 450, 1, 'MONA200', 2.9, 7, [100, 80, 140, 130]),
  row('mr', 630, 1, 'MCK200', 4.2, 10, [55, 50, 80, 68], { counterweightRG: 880 }),
  row('mrl', 630, 1, 'MONA320', 4, 10, [100, 80, 140, 130]),
  row('mrl', 1000, 1, 'MONA320', 6.4, 16, [100, 80, 140, 130], { counterweightRG: 1180 }), // two drawings; the higher loads
  row('mrl', 1150, 1, 'MONA320', 7.4, 18, [50, 40, 70, 65]),
  row('mr', 1150, 2, 'MCK200', 15, 33, [55, 50, 80, 68], { counterweightRG: 1180 }),
  row('mrl', 1600, 1.5, 'MCK300E', 15.6, 35, [100, 80, 140, 130], { counterweightRG: 880 }),
  row('mr', 1800, 2, 'MCK500E', 26, 59, [85, 80, 100, 98], { counterweightRG: 1380, carRail: 'T90/B', counterweightRail: 'T89-1/B' }),
]);
/** Gearless 2:1 machine, half-balanced counterweight. 0.76 reproduces the drawings up to 1.5 m/s within 5%. */
export const motorPowerFor = (capacity, speed) => 0.5 * capacity * 9.81 * speed / 0.76 / 1000;

// Clearances repeated on every drawing, in mm.
export const DRAWN = Object.freeze({ sillGap: 30, landingCentre: 85, landingSide: 134, carDoor: 90, entranceWider: 200, entranceHigher: 100, floorAboveDoor: 400, hallButton: 1200, fireBox: 600, railAllowance: 100, ringBeams: 2000, lighting: 7000, rearRoom: 300, sideRoom: 550, machineRoom: 2800, divider: 200 });

/** Typical values for this lift, as text, for every field the drawings can answer. Unknown stays absent. */
export function typicalFactory({ elevatorType, capacity, speed, roping, carW, doorW, doorH, doorType } = {}) {
  const out = {}, put = (key, value) => { if (value != null && value !== '') out[key] = String(value); };
  put('sillGap', DRAWN.sillGap);
  if (doorW) put('openingWidth', doorW + DRAWN.entranceWider);
  if (doorH) { put('openingHeight', doorH + DRAWN.entranceHigher); put('minimumFloorDistance', doorH + DRAWN.floorAboveDoor); }
  if (carW) put('carRG', carW + DRAWN.railAllowance);
  if (doorType) put('landingSillDepth', doorType === 'side' ? DRAWN.landingSide : DRAWN.landingCentre);
  put('supply', '380 V ±7%, 50 Hz, 3-phase, 5-wire'); put('lightingPower', 'AC 220 V, 50 Hz');
  if (+roping === 1) return out; // every drawing on file is 2:1 gearless, so nothing is assumed for a 1:1 machine
  const type = elevatorType === 'mrl' ? 'mrl' : 'mr', same = FACTORY_LIFTS.filter(lift => lift.capacity === capacity), near = lift => Math.abs(lift.speed - speed) < 0.01;
  const machine = same.find(lift => lift.type === type && near(lift)) || same.find(near), structure = same.find(lift => lift.type === type);
  if (machine) { if (machine.type === type) put('motorModel', machine.motorModel); put('motorPower', machine.motorPower); put('ratedCurrent', machine.ratedCurrent); }
  else if (capacity && speed) put('motorPower', motorPowerFor(capacity, speed).toFixed(1));
  if (structure) { structure.loads?.forEach((load, i) => put(`r${i + 1}`, load)); for (const key of ['counterweightRG', 'carRail', 'counterweightRail']) put(key, structure[key]); }
  return out;
}

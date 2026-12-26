// Paints the walls and floors of the SC-C and SC-H cabins whose panels differ from place to place. Canvas drawing, no Three.js.
// Their layouts are in cabin-designs.mjs; scripts/blender/build_walls.py models the same layouts as real panels, joints and light slots.
import { ETCHES } from './cabin-etch.mjs';
import { BASES, FLOORS, STONES, WALLS } from './cabin-designs.mjs';
export { FLOORS, WALLS };

// What a panel is made of. m = metal, r = roughness; `stone` lays a picture over it, tinted.
export const FINISHES = {
  mirror: { c: '#b9bbbd', r: 0.04 }, dark: { c: '#7d7d7c', r: 0.035 }, black: { c: '#262628', r: 0.04 }, smoke: { c: '#878786', r: 0.12 }, gilt: { c: '#cf9a3e', r: 0.06 }, bronze: { c: '#5a4b45', r: 0.05 }, goldtile: { c: '#d2b782', r: 0.3 },
  frame: { c: '#a9a7a4', r: 0.28 }, lacquer: { c: '#e2d8ca', r: 0.42, m: 0.05 }, ink: { c: '#4a4341', r: 0.42, m: 0.45 }, ash: { c: '#b4adab', r: 0.42, m: 0.5 }, leather: { c: '#dfd9d2', r: 0.45, m: 0 },
  honey: { stone: 'amber', r: 0.14, tint: '#e4db95' }, rosewood: { stone: 'walnut', r: 0.34, tint: '#a08078' }, ebony: { stone: 'walnut', r: 0.4, tint: '#7a5a48' }, fawn: { stone: 'oak', r: 0.4, tint: '#d9c4b8', wash: 'rgba(152,130,122,.74)' }, birch: { stone: 'oak', r: 0.42, tint: '#fff', wash: 'rgba(232,225,217,.78)' },
};
const stoneOf = f => (STONES[f] ? { stone: f, r: 0.14 } : FINISHES[f] || {});
/** How far the panels of a wall stand out: rails and operating panels are fixed on top of them. */
export const proud = (style, part) => Math.max(0, ...(WALLS[style]?.[part] || WALLS[style]?.side)?.cols.map(col => col[3]?.out || 0) || []);

/** Names of the stone pictures a wall style and a floor need. */
export function stonesFor(style, floor) {
  const spec = WALLS[style], names = new Set(FLOORS[floor]?.stones || []);
  for (const wall of spec ? [spec.back, spec.side, spec.right] : []) for (const [, finish] of wall?.cols || []) { const s = stoneOf(finish).stone; if (s) names.add(s); }
  return [...names];
}

/** Stone and wood pictures, shared by the 3D cabin and the Step 1 model. Until one has arrived its average colour stands in. */
export const pictures = new Map(); const asked = new Map();
export function loadStones(names) {
  return Promise.all(names.map(name => {
    if (!asked.has(name)) asked.set(name, (async () => { const image = new Image(); image.src = new URL(`./studio/stone/${name}.webp`, import.meta.url).href; await image.decode(); pictures.set(name, image); })().catch(error => { asked.delete(name); throw error; }));
    return asked.get(name);
  }));
}
export const stonesReady = names => names.every(name => pictures.has(name));

const PX = 480; // painted resolution, pixels per metre
const orm = (r, m) => `rgb(0,${Math.round(r * 255)},${Math.round(m * 255)})`;
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(8, Math.round(w)), height: Math.max(8, Math.round(h)) });
const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** Lays a stone over the current path's box. Without its picture (Step 1's small model) the average colour stands in. */
function layStone(c, name, x, y, w, h, shift = 0) {
  const [size, average] = STONES[name], picture = pictures.get(name); if (!picture) { c.fillStyle = average; c.fillRect(x, y, w, h); return; }
  if (size === 'fit') { c.drawImage(picture, x, y, w, h); return; }
  const [sw, sh] = Array.isArray(size) ? size : [size, size], p = c.createPattern(picture, 'repeat'); p.setTransform(new DOMMatrix([sw / picture.width, 0, 0, sh / picture.height, shift, shift * 0.7])); c.fillStyle = p; c.fillRect(x, y, w, h);
}

/** Paints one wall of WALLS: colour, roughness (g) with metalness (b), height, and the light its LED lines throw. */
export function paintWall(style, color, W, H, part) {
  const spec = WALLS[style], colour = make(W * PX, H * PX), surface = make(W * PX, H * PX), relief = make(W * PX, H * PX), c = colour.getContext('2d', { willReadFrequently: true }), s = surface.getContext('2d', { willReadFrequently: true }), z = relief.getContext('2d', { willReadFrequently: true });
  for (const k of [c, s, z]) k.scale(colour.width / W, colour.height / H);
  z.fillStyle = '#fff'; z.fillRect(0, 0, W, H);
  let seed = 7 + Math.round(W * 1000); const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const metal = (x, w, fill, r, m = 1) => {
    c.fillStyle = fill; c.fillRect(x, 0, w, H); s.fillStyle = orm(r, m); s.fillRect(x, 0, w, H); if (r < 0.2) return;
    const step = 1 / PX, tone = m > 0.6 ? 0.045 : 0.02; for (let q = x; q < x + w; q += step) { const v = random(); c.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * tone})` : `rgba(0,0,0,${(0.5 - v) * tone})`; c.fillRect(q, 0, step, H); s.fillStyle = v > 0.5 ? `rgba(0,255,255,${(v - 0.5) * 0.05})` : `rgba(0,0,255,${(0.5 - v) * 0.06})`; s.fillRect(q, 0, step, H); }
  };
  const etched = (name, x, w) => { // blends the pattern's matt, bright and raised areas into the panel below it
    const e = ETCHES[name], X0 = Math.round((x / W) * colour.width), X1 = Math.round(((x + w) / W) * colour.width), n = Math.max(1, X1 - X0), h = colour.height, mask = make(n, h), g = mask.getContext('2d', { willReadFrequently: true });
    g.scale(n / w, h / H); g.fillStyle = 'rgb(0,255,0)'; g.fillRect(0, 0, w, H); e.draw(g, w, H);
    const m = g.getImageData(0, 0, n, h), a = c.getImageData(X0, 0, n, h), b = s.getImageData(X0, 0, n, h), q = z.getImageData(X0, 0, n, h), to = e.color.map(v => 255 * Math.min(1, v * 1.12)), rough = (e.rough[0] + 0.14) * 255;
    for (let i = 0; i < m.data.length; i += 4) { const matt = m.data[i] / 255, bright = m.data[i + 1] / 255; for (let k = 0; k < 3; k++) a.data[i + k] = (a.data[i + k] + (to[k] - a.data[i + k]) * matt) * (0.25 + 0.75 * bright); b.data[i + 1] += (rough - b.data[i + 1]) * matt; b.data[i + 2] += (225 - b.data[i + 2]) * matt; if (e.relief) q.data[i] = q.data[i + 1] = q.data[i + 2] = 90 + m.data[i + 2] * 0.64; }
    c.putImageData(a, X0, 0); s.putImageData(b, X0, 0); if (e.relief) z.putImageData(q, X0, 0);
  };
  const seam = (x, y, w, h) => { c.fillStyle = 'rgba(14,13,13,.86)'; c.fillRect(x, y, w, h); s.fillStyle = orm(0.8, 0.3); s.fillRect(x, y, w, h); z.fillStyle = '#505050'; z.fillRect(x, y, w, h); };
  const wall = part === 'door' ? null : spec[part === 'right' && !spec.right ? 'side' : part], base = BASES[style] || {};
  metal(0, W, color, base.r ?? 0.4, base.m ?? 1);
  if (part === 'door' && spec.door) for (const half of [0, 1]) etched(spec.door, (W / 2) * half, W / 2);
  if (!wall) return { colour, surface, relief };
  let x = 0; const edges = [];
  wall.cols.forEach(([share, finish, etch], i) => {
    const w = share * W, f = stoneOf(finish);
    if (f.stone) {
      layStone(c, f.stone, x, 0, w, H, i * 0.37);
      if (f.tint) { c.globalCompositeOperation = 'multiply'; c.fillStyle = f.tint; c.fillRect(x, 0, w, H); c.globalCompositeOperation = 'source-over'; }
      if (f.wash) { c.fillStyle = f.wash; c.fillRect(x, 0, w, H); }
      s.fillStyle = orm(f.r, 0); s.fillRect(x, 0, w, H);
    } else if (finish) metal(x, w, f.c, f.r, f.m ?? 1);
    if (finish === 'goldtile') for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(${random() > 0.5 ? '255,226,150' : '120,78,20'},${random() * 0.10})`; c.fillRect(x + random() * w, random() * H, 0.012, 0.012); }
    if (etch) etched(etch, x, w);
    x += w; if (i < wall.cols.length - 1) edges.push(x);
  });
  const tiles = wall.cols.findIndex(k => k[3]?.tiles); // flat stand-in for the modelled tiles
  if (tiles >= 0) { const x0 = wall.cols.slice(0, tiles).reduce((a, k) => a + k[0], 0) * W, w = wall.cols[tiles][0] * W, [nx, ny] = wall.cols[tiles][3].tiles; for (let i = 1; i < nx; i++) seam(x0 + (w * i) / nx - 0.002, 0, 0.004, H); for (let j = 1; j < ny; j++) seam(x0, (H * j) / ny - 0.002, w, 0.004); }
  for (const e of edges) if (!wall.lights?.some(l => Math.abs(l[0] * W - e) < 0.02)) seam(e - 0.0015, 0, 0.003, H);
  if (wall.joints) { let at = 0; wall.cols.forEach(([share, finish], i) => { const w = share * W; if (finish && finish !== 'black') for (const y of wall.joints) seam(at, y * H - wall.gap / 2, w, wall.gap); at += w; }); }
  if (!wall.lights) return { colour, surface, relief };
  const glow = make(W * 120, H * 120), g = glow.getContext('2d'); g.scale(glow.width / W, glow.height / H); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
  for (const [u, from, to] of wall.lights) { // light washing over the wall beside each line
    const at = u * W, reach = wall.thin ? 0.03 : 0.17, k = wall.thin ? 0.12 : 0.5, y0 = from * H, h = (to - from) * H, f = g.createLinearGradient(at - reach, 0, at + reach, 0), warm = '255,240,220';
    for (let i = 0; i <= 10; i++) { const d = Math.abs(i / 5 - 1); f.addColorStop(i / 10, `rgba(${warm},${k * (1 - d) ** 2.4})`); } g.fillStyle = f; g.fillRect(at - reach, y0, 2 * reach, h);
  }
  return { colour, surface, relief, glow };
}
/** Inlaid floor: one square picture stretched over the car. */
export function paintFloor(name, W, D) {
  const size = 1280, canvas = make(size, size), c = canvas.getContext('2d'), edge = 'rgba(40,34,28,.42)'; c.scale(size / W, size / D); let turn = 0;
  const t = {
    W, D, u: Math.min(W, D), fill(n, k = 1) { c.save(); if (k !== 1) c.scale(1 / k, 1 / k); layStone(c, n, 0, 0, W * k, D * k); c.restore(); }, tint(fill) { c.fillStyle = fill; c.fillRect(0, 0, W, D); },
    lay(n, boxes) { turn += 0.31; for (const [x, y, w, h] of boxes) { layStone(c, n, x, y, w, h, turn); c.strokeStyle = edge; c.lineWidth = 0.0012; c.strokeRect(x, y, w, h); } },
    clip(n, path, shift) { c.save(); c.beginPath(); path(); c.closePath(); c.clip(); layStone(c, n, 0, 0, W, D, shift); c.restore(); c.beginPath(); path(); c.closePath(); c.strokeStyle = edge; c.lineWidth = 0.0016; c.stroke(); },
    poly(n, points, shift = 0.4) { t.clip(n, () => points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))), shift); },
    disc(n, x, y, r) { c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); layStone(c, n, x - r, y - r, 2 * r, 2 * r); c.restore(); },
    joint(x0, y0, x1, y1) { c.strokeStyle = edge; c.lineWidth = 0.0018; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); },
    round(from, r, w, fill) { c.strokeStyle = fill; c.lineWidth = w; c.beginPath(); c.roundRect(from, from, W - 2 * from, D - 2 * from, r); c.stroke(); },
    shade(from) { for (let i = 0; i < 6; i++) { c.strokeStyle = 'rgba(40,20,5,.10)'; c.lineWidth = 0.004 * (i + 1); c.strokeRect(from, from, W - 2 * from, D - 2 * from); } }, // the carpet lies a little lower than the stone
    greyed(x, w) { c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,.7)'; c.fillRect(x, 0, w, D); c.restore(); },
  };
  FLOORS[name].draw(t); return canvas;
}

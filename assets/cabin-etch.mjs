/**
 * Etched wall patterns of the SC-C and SC-H collections, drawn after the product photographs.
 * The same file is used by the lift configurator and by the website's 3D studio (its scripts/studio/cabins.py copies it); change it here.
 *
 * Every pattern is drawn in metres on a sheet w wide and h high (y runs down from the ceiling).
 * Three channels: red = matt etching, green = brightness of the bare metal, blue = height.
 */
const TAU = Math.PI * 2, ink = (r, g = 1, b = 0) => `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
const dice = seed => () => { seed = Math.imul(seed ^ (seed >>> 15), seed | 1); seed ^= seed + Math.imul(seed ^ (seed >>> 7), seed | 61); return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296; };
const bar = (g, x, y, w, h) => g.fillRect(x, y, w, h);
const line = (g, width, ...points) => { g.lineWidth = width; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const diamond = (g, x, y, a, b) => { g.beginPath(); g.moveTo(x, y - b); g.lineTo(x + a, y); g.lineTo(x, y + b); g.lineTo(x - a, y); g.closePath(); g.fill(); };
const arc = (g, x, y, r, width, a = 0, b = TAU) => { g.lineWidth = width; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
const pale = { px: [900, 900], color: [0.78, 0.775, 0.76], rough: [0.36, 0.36], haze: 0.66 };

export const ETCHES = {
  // SC-C001: long ribbons that drift from floor to ceiling
  ribbons: { ...pale, draw(g, w, h) {
    const r = dice(23); g.fillStyle = ink(1);
    for (let i = 0; i < 17; i++) {
      const wide = i % 3 !== 2, x0 = w * (0.04 + 0.92 * ((i * 0.618 + 0.1) % 1)), A = w * (0.035 + 0.075 * r()), l = h * (0.75 + 0.7 * r()), p = r() * TAU, lean = w * (r() - 0.5) * 0.16, thick = wide ? 0.004 + 0.0062 * r() : 0.0014, from = r() < 0.45 ? -0.05 : h * 0.3 * r(), points = [];
      for (let y = from; y <= h + 0.02; y += 0.02) { const t = (y - from) / (h - from), k = thick * (0.45 + 0.75 * t) * Math.min(1, (y - from) / 0.5 + 0.1), x = x0 + A * Math.sin((y / l) * TAU + p) + lean * (t - 0.5); points.push([Math.min(w - 0.004, Math.max(0.004, x)), y, k]); }
      g.beginPath(); points.forEach(([x, y, k], j) => (j ? g.lineTo(x - k, y) : g.moveTo(x - k, y))); for (const [x, y, k] of points.reverse()) g.lineTo(x + k, y); g.closePath(); g.fill();
    } } },
  // SC-C002: a few fine upright lines beside each edge
  edges: { ...pale, draw(g, w, h) { g.fillStyle = ink(0.85); for (const [x, t] of [[0.045, 0.0026], [0.095, 0.0026], [0.172, 0.0036], [0.2, 0.002]]) for (const s of [x, 1 - x]) bar(g, w * s - t / 2, 0, t, h); } },
  // SC-C003: even upright stripes across the whole panel
  blinds: { ...pale, draw(g, w, h) { const n = Math.max(6, Math.round(w / 0.053)), p = w / n; for (let i = 0; i < n; i++) { g.fillStyle = ink(0.95); bar(g, (i + 0.5) * p - 0.0085, 0, 0.017, h); g.fillStyle = ink(0.3, 0.55); bar(g, (i + 0.5) * p - 0.0012, 0, 0.0024, h); } } },
  // SC-C004: round emblem over an upright bar and scattered crosses
  emblem: { ...pale, draw(g, w, h) {
    const x = w / 2, y = h * 0.285, k = Math.min(w / 0.86, 1.1); g.strokeStyle = g.fillStyle = ink(0.75);
    arc(g, x, y, 0.36 * k, 0.003, 0.25, 2.2); arc(g, x, y, 0.36 * k, 0.003, 2.6, 5.4); arc(g, x, y, 0.33 * k, 0.0022, 3.3, 6.9); arc(g, x, y, 0.30 * k, 0.012, 1.9, 2.75); arc(g, x, y, 0.43 * k, 0.0024, 0.9, 2.3); arc(g, x, y, 0.22 * k, 0.0022);
    g.fillStyle = ink(0.42); arc(g, x, y, 0.23 * k, 0.07 * k, 0.12, 1.45); g.strokeStyle = ink(0.42); arc(g, x, y, 0.225 * k, 0.062 * k, 0.15, 1.42); arc(g, x, y, 0.225 * k, 0.05 * k, 4.95, 5.7);
    for (const [a, b] of [[1.62, 3.1], [3.2, 4.66]]) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, 0.165 * k, a, b); g.closePath(); g.fill(); }
    g.strokeStyle = ink(0.8); g.lineWidth = 0.0028; g.strokeRect(x + 0.02 * k, y - 0.15 * k, 0.11 * k, 0.12 * k); line(g, 0.0024, [x, h * 0.03], [x, h * 0.62]); line(g, 0.0024, [x - 0.4 * k, y], [x + 0.4 * k, y]);
    g.fillStyle = ink(0.62); bar(g, w * 0.385, h * 0.61, w * 0.115, h * 0.39);
    for (const [u, a, b, t] of [[0.62, 0.42, 0.93, 0.003], [0.67, 0.53, 0.88, 0.005], [0.76, 0.7, 0.96, 0.003], [0.82, 0.66, 0.9, 0.004], [0.85, 0.5, 0.78, 0.002], [0.58, 0.72, 0.97, 0.002], [0.28, 0.68, 0.94, 0.002], [0.2, 0.8, 0.97, 0.002]]) line(g, t, [w * u, h * a], [w * u, h * b]);
    for (const [v, a, b, t] of [[0.548, 0.71, 0.92, 0.003], [0.72, 0.55, 0.88, 0.003], [0.79, 0.02, 0.36, 0.002], [0.7, 0.7, 0.8, 0.004], [0.86, 0.6, 0.9, 0.002]]) line(g, t, [w * a, h * v], [w * b, h * v]);
  } },
  // SC-C037: fine level lines over the full height
  shade: { ...pale, draw(g, w, h) { const n = Math.round(h / 0.0235), p = h / n; for (let i = 0; i < n; i++) { g.fillStyle = ink(0.8); bar(g, 0, i * p, w, p * 0.46); } } },
  // SC-C12: an upright matt bar, open in the middle for the carved medallion
  column: { ...pale, draw(g, w, h) { const t = Math.min(0.1, w * 0.13), x = w / 2 - t / 2; g.fillStyle = ink(0.95); bar(g, x, 0, t, h * 0.205); bar(g, x, h * 0.515, t, h * 0.485); for (const s of [-1, 1]) { g.fillStyle = ink(0.24); bar(g, w * (0.5 + s * 0.35) - 0.026, 0, 0.052, h); } g.fillStyle = ink(0); g.beginPath(); g.arc(w / 2, h * 0.37, Math.min(0.215, w * 0.42), 0, TAU); g.fill(); } },
  // SC-C51: matt pipes whose dark gaps end in points, lower towards the middle
  organ: { ...pale, draw(g, w, h) {
    const n = 8, p = w / n; g.fillStyle = ink(1); bar(g, 0, 0, w, h * 0.985); g.fillStyle = ink(0, 0.8);
    for (let i = 0; i <= n; i++) {
      const x = i * p, deep = h * (0.485 - 0.011 * Math.abs(i - n / 2)), a = i % n ? p * 0.29 : p * 0.12, thin = 0.0032;
      g.beginPath(); g.moveTo(x - a, 0); g.lineTo(x - a, deep - a * 1.1); g.lineTo(x - thin, deep); g.lineTo(x - thin, h); g.lineTo(x + thin, h); g.lineTo(x + thin, deep); g.lineTo(x + a, deep - a * 1.1); g.lineTo(x + a, 0); g.closePath(); g.fill();
      if (i % n) bar(g, x - 0.006, h * 0.86, 0.012, h * 0.13);
    }
    g.fillStyle = ink(1); for (const y of [0.074, 0.132]) bar(g, 0, h * y, w, 0.006); g.fillStyle = ink(0, 0.3); for (const y of [0.074, 0.132]) for (const s of [0, 1]) bar(g, w * (s ? 0.72 : 0), h * y - 0.004, w * 0.28, 0.014);
  } },
  // SC-C52: a string of diamonds, the largest at eye level
  diamonds: { ...pale, draw(g, w, h) { const x = w / 2, k = Math.min(1, w / 0.6); g.fillStyle = ink(0.95); bar(g, x - 0.0016, h * 0.1, 0.0032, h * 0.78); bar(g, x - 0.29 * k, h * 0.283 - 0.0014, 0.58 * k, 0.0028); for (const [y, a, b] of [[0.12, 0.05, 0.062], [0.283, 0.118, 0.142], [0.458, 0.056, 0.07], [0.592, 0.056, 0.07], [0.728, 0.056, 0.07], [0.868, 0.056, 0.07]]) diamond(g, x, h * y, a * k, b * k); } },
  // SC-C55: a framed panel of level lines
  ladder: { ...pale, draw(g, w, h) { const i = w * 0.13, f = w * 0.2, n = Math.round((h * 0.94) / 0.036), p = (h * 0.94) / n; g.strokeStyle = g.fillStyle = ink(0.95); g.lineWidth = 0.008; g.strokeRect(i, h * 0.012, w - 2 * i, h * 0.976); for (let k = 0; k < n; k++) bar(g, f, h * 0.032 + k * p, w - 2 * f, p * 0.42); } },
  // SC-C56: diagonal net
  net: { ...pale, color: [0.62, 0.59, 0.55], draw(g, w, h) { const p = 0.05; for (const [t, c] of [[0.0074, ink(0.1, 0.32)], [0.0034, ink(0.95)]]) { g.strokeStyle = c; g.lineWidth = t; g.beginPath(); for (let x = -h; x < w + h; x += p) { g.moveTo(x, 0); g.lineTo(x + h * 1.15, h); g.moveTo(x + h * 0.15, 0); g.lineTo(x - h, h); } g.stroke(); } } },
  // SC-C58: close level ribs
  louvre: { ...pale, draw(g, w, h) { const n = Math.round(h / 0.031), p = h / n; for (let i = 0; i < n; i++) { g.fillStyle = ink(0.95); bar(g, 0, i * p, w, p * 0.5); g.fillStyle = ink(0, 0.42); bar(g, 0, i * p + p * 0.5, w, p * 0.12); } } },
  // SC-C59: window lattice of nested rectangles
  lattice: { ...pale, draw(g, w, h) {
    const W = Math.min(w * 0.8, 0.68), x0 = (w - W) / 2, y0 = h * 0.175, H = h * 0.61, X = u => x0 + W * u, Y = v => y0 + H * v; g.strokeStyle = ink(0.95); g.lineJoin = 'miter'; g.lineCap = 'square';
    const path = (...q) => line(g, 0.0165, ...q.map(([u, v]) => [X(u), Y(v)])), box = (a, b, c, d) => path([a, b], [c, b], [c, d], [a, d], [a, b]);
    box(0.28, 0.375, 0.72, 0.625); box(0.14, 0.265, 0.86, 0.735); path([0, 0], [0, 1]); path([1, 0], [1, 1]); for (const u of [0, 0.86]) { path([u, 0.43], [u + 0.14, 0.43]); path([u, 0.57], [u + 0.14, 0.57]); }
    for (const f of [v => v, v => 1 - v]) { path([0, f(0)], [0.3, f(0)]); path([0.7, f(0)], [1, f(0)]); path([0.3, f(-0.03)], [0.3, f(0.06)], [0.7, f(0.06)], [0.7, f(-0.03)]); path([0, f(0.11)], [0.42, f(0.11)], [0.42, f(0.155)]); path([1, f(0.11)], [0.58, f(0.11)], [0.58, f(0.155)]); path([0.16, f(0)], [0.16, f(0.215)], [0.3, f(0.215)], [0.3, f(0.155)], [0.7, f(0.155)], [0.7, f(0.215)], [0.84, f(0.215)], [0.84, f(0)]); path([0, f(0.215)], [0.16, f(0.215)]); path([1, f(0.215)], [0.84, f(0.215)]); path([0.5, f(0.06)], [0.5, f(0.11)]); path([0.4, f(0.265)], [0.4, f(0.375)]); path([0.6, f(0.265)], [0.6, f(0.375)]); }
  } },
  // SC-C72: chains of rings and hexagons
  chain: { ...pale, color: [0.86, 0.7, 0.38], draw(g, w, h) {
    const n = Math.max(3, Math.round(w / 0.086)), p = w / n, q = p * 0.866; g.lineJoin = 'round';
    for (const [t, c] of [[0.0105, ink(0.15, 0.4)], [0.0055, ink(1)]]) { g.strokeStyle = c; for (let j = -1; j * q < h + p; j++) for (let i = -1; i <= n; i++) { const x = (i + (j % 2 ? 1 : 0.5)) * p, y = j * q; g.lineWidth = t; g.beginPath(); for (let k = 0; k <= 6; k++) { const a = (k / 6) * TAU + Math.PI / 6; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * p * 0.47, y + Math.sin(a) * p * 0.47); } g.stroke(); arc(g, x, y, p * 0.235, t); } }
  } },
  // SC-C73: hair-fine slanting lines on grey mirror
  slant: { ...pale, color: [0.6, 0.605, 0.61], draw(g, w, h) { g.strokeStyle = ink(0.75); g.lineWidth = 0.0042; g.beginPath(); for (let y = -w * 0.3; y < h; y += 0.0155) { g.moveTo(0, y); g.lineTo(w, y + w * 0.3); } g.stroke(); } },
  // SC-C54 (doors) and SC-C75: upright flutes between two plain bands
  flutes: { ...pale, color: [0.66, 0.655, 0.645], rough: [0.3, 0.2], relief: 0.0022, draw(g, w, h) { const n = Math.round(w / 0.0205), p = w / n, y = h * 0.13, l = h * 0.735; for (let i = 0; i < n; i++) { const f = g.createLinearGradient(i * p, 0, (i + 1) * p, 0); f.addColorStop(0, ink(0.1, 0.34, 0)); f.addColorStop(0.3, ink(0.6, 0.9, 0.8)); f.addColorStop(0.5, ink(0.7, 1, 1)); f.addColorStop(0.75, ink(0.5, 0.78, 0.8)); f.addColorStop(1, ink(0.1, 0.34, 0)); g.fillStyle = f; bar(g, i * p, y, p + 0.0004, l); } } },
  // SC-C76: contour lines of two mountain ranges
  contour: { ...pale, draw(g, w, h) {
    g.strokeStyle = ink(1); const wave = (u, k, s) => Math.sin(u * 5.2 + s) * 0.34 + Math.sin(u * 11 + s * 2.1 + k * 0.10) * 0.2 + Math.sin(u * 19 + s * 3.7 - k * 0.16) * 0.08;
    const range = (n, top, foot, s, size) => { for (let i = 0; i < n; i++) { const k = i / (n - 1); g.lineWidth = 0.0034 - 0.0012 * k; g.beginPath(); for (let j = 0; j <= 60; j++) { const u = j / 60, a = top(u) + wave(u, i, s) * size * (1 - k * 0.45), b = foot(u) + wave(u + 0.13, i, s + 1.4) * size * 0.8, y = h * (a + (b - a) * k); g[j ? 'lineTo' : 'moveTo'](w * u, y); } g.stroke(); } };
    range(19, u => 0.135 + 0.05 * Math.abs(u - 0.45), u => 0.27 + 0.13 * u ** 2.4, 0.7, 0.07); range(24, u => 0.55 + 0.07 * u, u => 0.86 - 0.02 * u, 2.9, 0.075);
  } },
  // SC-H212: gilt scales on black
  scales: { ...pale, color: [0.66, 0.44, 0.3], rough: [0.3, 0.3], haze: 0.5, draw(g, w, h) {
    const n = 2, p = w / n, q = p * 0.72; g.strokeStyle = ink(1); g.lineCap = 'round';
    for (let j = 0; j * q < h + p; j++) for (let i = -1; i <= n; i++) { const x = (i + (j % 2 ? 1 : 0.5)) * p, y = j * q; arc(g, x, y, p * 0.46, 0.0062, 0.1, Math.PI - 0.1); arc(g, x, y, p * 0.25, 0.0048, 0.2, Math.PI - 0.2); line(g, 0.0045, [x, y + p * 0.05], [x, y + p * 0.2]); for (const s of [-1, 1]) arc(g, x + s * p * 0.13, y + p * 0.02, p * 0.075, 0.0036, s > 0 ? 2.2 : -0.9, s > 0 ? 6.2 : 3.1); }
    g.fillStyle = ink(1); for (const x of [0, w - 0.007]) bar(g, x, 0, 0.007, h);
  } },
  // SC-H212: ring of scrolls hanging in the middle of the mirror
  wreath: { ...pale, color: [0.8, 0.56, 0.42], rough: [0.28, 0.28], haze: 0.45, draw(g, w, h) {
    const x = w / 2, y = h * 0.37, R = Math.min(0.235, w * 0.34), r = dice(3); g.fillStyle = ink(1); g.beginPath(); g.arc(x, y, R, 0, TAU); g.arc(x, y, R * 0.5, 0, TAU, true); g.fill(); bar(g, x - 0.0022, 0, 0.0044, y - R); g.strokeStyle = ink(0, 0.12); arc(g, x, y, R * 0.93, R * 0.028); arc(g, x, y, R * 0.57, R * 0.028); g.lineCap = 'round';
    for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU, m = R * 0.75, cx = x + Math.cos(a) * m, cy = y + Math.sin(a) * m, turn = a + (i % 2 ? 0.6 : 3.4); arc(g, cx, cy, R * 0.105, R * 0.038, turn, turn + 4.1); arc(g, cx, cy, R * 0.035, R * 0.05); const b = a + TAU / 26; arc(g, x + Math.cos(b) * R * (0.68 + 0.12 * r()), y + Math.sin(b) * R * (0.68 + 0.12 * r()), R * 0.07, R * 0.03, b, b + 2.6); }
  } },
};

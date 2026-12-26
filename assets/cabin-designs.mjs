/**
 * Walls and floors of the SC-C and SC-H cabins, measured on the product photographs. Data only.
 * The same file is used by the lift configurator and by the website's 3D studio (its scripts/studio/cabins.py copies it); change it here.
 */

/** Pictures in studio/stone: size in metres of one tile ('fit' = one picture across the panel), and the average colour. */
export const STONES = {
  carrara: [1.3, '#e8e8e6'], statuario: [1.9, '#e9e9e9'], pale: [1.7, '#ecebe8'], nero: [0.9, '#1a1a1a'], verde: [0.8, '#2a3732'], forest: [0.9, '#1d332d'], brown: [0.8, '#432d20'], chestnut: [0.7, '#874d28'],
  cream: [1.2, '#e9dcc6'], ivory: [1.2, '#e0d9cd'], amber: [1.1, '#ebb76c'], onyx: [1.0, '#c47f32'], rosso: [0.7, '#bf7240'], grey: [1.1, '#97938e'], mist: [1.6, '#a19d98'], granite: [0.6, '#9c9e9f'], carpet: [0.5, '#b38c45'], terrazzo: [0.8, '#b7b4af'],
  hammered: [0.55, '#bda892'], linen: [1, '#cfc6ba'], oak: [[0.99, 1.748], '#b18c61'], walnut: [[0.99, 1.748], '#70503a'],
  onetone: ['fit', '#dcdad7'], arabescato: ['fit', '#ccc8c4'], feather: ['fit', '#918a7f'], azurite: ['fit', '#2a2c30'], dune: ['fit', '#77787a'], medallion: ['fit', '#c0b8b0'],
};

const three = (a, finish, etch) => [[a, ''], [1 - 2 * a, finish, etch], [a, '']];
const lit = (x, y0 = 0, y1 = 1) => [x, y0, y1];

/**
 * One entry per cabin. `back` runs from the photo's left to its right, `side` from the rear corner to the door; `right` is the -x wall where it differs.
 * Columns: [share of the width, finish ('' = the cabin's own metal), etched pattern, { out: metres proud of the wall }].
 * lights: [x, from, to] upright light lines, joints: level joints as shares of the height, gap: their width in metres.
 */
export const WALLS = {
  'w-c001': { back: { cols: three(0.23, 'dark', 'ribbons') }, side: { cols: three(0.32, 'dark') } },
  'w-c002': { back: { cols: three(0.24, 'dark', 'edges') }, side: { cols: three(0.32, 'dark') } },
  'w-c003': { back: { cols: three(0.23, 'dark', 'blinds') }, side: { cols: three(0.32, 'dark') } },
  'w-c004': { back: { cols: three(0.22, 'dark', 'emblem') }, side: { cols: three(0.32, 'dark') } },
  'w-c015': { back: { cols: [[0.23, ''], [0.54, 'goldtile', null, { tiles: [7, 17] }], [0.23, '']] }, side: { cols: [[0.1, ''], [0.8, 'honey', null, { out: 0.008 }], [0.1, '']], joints: [0.2, 0.4, 0.6, 0.8], gap: 0.005 } },
  'w-c037': { back: { cols: three(0.14, 'dark', 'shade') }, side: { cols: three(0.32, 'dark') } },
  'w-c12': { back: { cols: three(0.22, 'dark', 'column') }, side: { cols: three(0.3, 'dark', 'column') } },
  'w-c51': { back: { cols: three(0.23, 'dark', 'organ') }, side: { cols: three(0.24, 'dark', 'organ') } },
  'w-c52': { back: { cols: three(0.23, 'dark', 'diamonds') }, side: { cols: three(0.32, 'dark', 'diamonds') } },
  'w-c54': { back: { cols: [[0.26, 'mirror'], [0.48, 'mirror'], [0.26, 'mirror']] }, side: { cols: [[0.5, ''], [0.5, '']] }, door: 'flutes' },
  'w-c55': { back: { cols: three(0.22, 'dark', 'ladder') }, side: { cols: three(0.2, 'dark', 'ladder') } },
  'w-c56': { back: { cols: three(0.225, 'mirror', 'net') }, side: { cols: three(0.33, 'mirror', 'net') } },
  'w-c58': { back: { cols: three(0.225, 'dark', 'louvre') }, side: { cols: [[0.32, ''], [0.05, 'dark', 'louvre'], [0.31, 'dark'], [0.32, '']] } },
  'w-c59': { back: { cols: three(0.225, 'dark', 'lattice') }, side: { cols: three(0.24, 'dark', 'lattice') } },
  'w-c72': { back: { cols: [[0.15, ''], [0.07, 'gilt'], [0.56, 'gilt', 'chain'], [0.07, 'gilt'], [0.15, '']] }, side: { cols: [[0.3, ''], [0.08, 'gilt', 'chain'], [0.32, 'gilt'], [0.3, '']] } },
  'w-c73': { back: { cols: [[0.24, 'smoke'], [0.76, 'smoke', 'slant']] }, side: { cols: [[0.5, 'smoke', 'slant'], [0.5, 'smoke', 'slant']] } },
  'w-c74': { back: { cols: [[0.23, ''], [0.54, 'mirror'], [0.23, '']], lights: [lit(0.23), lit(0.77)] }, side: { cols: [[0.29, ''], [0.29, ''], [0.42, 'dark']], lights: [lit(0.58)] } },
  'w-c75': { back: { cols: three(0.235, '', 'flutes') }, side: { cols: [[0.24, ''], [0.52, '', 'flutes'], [0.24, '']] } },
  'w-c76': { back: { cols: three(0.22, 'dark', 'contour') }, side: { cols: three(0.32, 'dark') } },
  'w-c77': { back: { cols: three(0.215, 'black'), lights: [[0.222, 0, 0.3], [0.262, 0, 0.5], [0.305, 0, 0.585], [0.35, 0, 0.3], [0.393, 0, 0.435], [0.59, 0.515, 1], [0.633, 0.65, 1], [0.677, 0.365, 1], [0.72, 0.455, 1], [0.763, 0.65, 1]], thin: true }, side: { cols: three(0.32, 'black') } },
  'w-c78': { back: { cols: [[0.41, 'mist', null, { out: 0.012 }], [0.18, 'black'], [0.41, 'mist', null, { out: 0.012 }]], joints: [0.105, 0.215, 0.325, 0.435, 0.545, 0.655, 0.765, 0.875], gap: 0.017, whole: [1] }, side: { cols: [[1, 'mist', null, { out: 0.012 }]], joints: [0.105, 0.215, 0.325, 0.435, 0.545, 0.655, 0.765, 0.875], gap: 0.017 } },
  'w-c79': { back: { cols: [[0.19, ''], [0.62, 'onetone', null, { out: 0.02 }], [0.19, '']], lights: [lit(0.19), lit(0.81)] }, side: { cols: [[0.42, ''], [0.58, '']] } },
  'w-c80': { back: { cols: [[0.235, ''], [0.53, 'leather', null, { out: 0.01 }], [0.235, '']] }, side: { cols: [[0.36, ''], [0.24, 'bronze'], [0.4, '']] } },
  'w-h209': { back: { cols: [[0.05, 'frame'], [0.9, 'arabescato', null, { out: 0.008 }], [0.05, 'frame']] }, side: { cols: [[0.22, 'dark'], [0.03, 'frame'], [0.55, 'rosewood', null, { out: 0.012 }], [0.03, 'frame'], [0.17, 'dark']] } },
  'w-h212': { back: { cols: [[0.165, ''], [0.11, 'black', 'scales'], [0.45, 'bronze', 'wreath'], [0.11, 'black', 'scales'], [0.165, '']] }, side: { cols: [[0.34, ''], [0.09, 'black', 'scales'], [0.2, 'dark'], [0.37, '']] } },
  'w-h214': { back: { cols: [[0.685, 'ink'], [0.315, 'ash']] }, side: { cols: [[0.14, 'ink'], [0.3, 'ash'], [0.56, 'ink']] } },
  'w-h215': { back: { cols: [[0.68, 'fawn'], [0.32, 'pale']] }, side: { cols: [[0.12, 'fawn'], [0.32, 'pale'], [0.56, 'fawn']] } },
  'w-h216': { back: { cols: [[0.165, 'lacquer'], [0.67, 'feather', null, { out: 0.02 }], [0.165, 'lacquer']], lights: [lit(0.165), lit(0.835)] }, side: { cols: [[0.62, 'lacquer'], [0.38, 'mirror']] } },
  'w-h217': { back: { cols: [[0.68, 'linen'], [0.32, 'ebony', null, { out: 0.015 }]], lights: [lit(0.68)] }, side: { cols: [[0.5, 'ebony'], [0.5, 'ebony']] }, right: { cols: [[1, 'linen']] } },
  'w-h218': { back: { cols: [[0.185, 'linen'], [0.63, 'azurite', null, { out: 0.02 }], [0.185, 'linen']], lights: [lit(0.185), lit(0.815)] }, side: { cols: [[0.12, 'linen'], [0.28, 'ebony'], [0.6, 'linen']] } },
  'w-h219': { back: { cols: [[0.39, 'birch'], [0.485, 'dune', null, { out: 0.02 }], [0.125, 'birch']], lights: [lit(0.39), lit(0.875)] }, side: { cols: [[0.14, 'birch'], [0.86, 'hammered']] } },
};

/** How polished a cabin's own metal is, where it is not brushed steel. */
export const BASES = { 'w-c74': { r: 0.5, m: 0.55 }, 'w-c79': { r: 0.36, m: 0.6 }, 'w-c80': { r: 0.4, m: 0.9 }, 'w-c73': { r: 0.2 }, 'w-h214': { r: 0.42, m: 0.45 }, 'w-h215': { r: 0.4, m: 0 }, 'w-h216': { r: 0.42, m: 0.05 }, 'w-h217': { r: 0.5, m: 0 }, 'w-h218': { r: 0.5, m: 0 }, 'w-h219': { r: 0.5, m: 0 } };


/* ── floors ── t.W x t.D metres, t.u the shorter side; y runs from the rear wall to the doors. */
const frame = (t, name, from, wide) => t.lay(name, [[from, from, t.W - 2 * from, wide], [from, t.D - from - wide, t.W - 2 * from, wide], [from, from + wide, wide, t.D - 2 * (from + wide)], [t.W - from - wide, from + wide, wide, t.D - 2 * (from + wide)]]);
const inside = (t, name, from) => t.lay(name, [[from, from, t.W - 2 * from, t.D - 2 * from]]);
const cornered = (stone, line) => ({ stones: [stone, line], draw(t) { const a = 0.15 * t.u, b = 0.105 * t.u; t.fill(stone); frame(t, line, a, b); t.lay(line, [[0, 0, a, a], [t.W - a, 0, a, a], [0, t.D - a, a, a], [t.W - a, t.D - a, a, a]]); for (const x of [a, t.W - a]) { t.joint(x, 0, x, a); t.joint(x, t.D - a, x, t.D); } for (const y of [a, t.D - a]) { t.joint(0, y, a, y); t.joint(t.W - a, y, t.W, y); } } });
export const FLOORS = {
  'carrara-nero': cornered('carrara', 'nero'), 'carrara-forest': cornered('carrara', 'forest'), 'carrara-verde': cornered('carrara', 'verde'),
  'amber-carpet': { stones: ['rosso', 'chestnut', 'carpet'], draw(t) { t.fill('rosso'); t.tint('rgba(255,226,200,.45)'); frame(t, 'chestnut', 0.135 * t.u, 0.04 * t.u); inside(t, 'carpet', 0.175 * t.u); t.tint('rgba(255,236,214,.12)'); t.shade(0.175 * t.u); } },
  'stepped': { stones: ['carrara', 'nero'], draw(t) {
    const { u, W, D } = t, ring = (i, k, o) => [[i + k, i, W - 2 * (i + k), o], [i + k, D - i - o, W - 2 * (i + k), o], [i, i + k, o, D - 2 * (i + k)], [W - i - o, i + k, o, D - 2 * (i + k)], ...[[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([a, b]) => { const p = (x, y, w, h) => [a ? W - x - w : x, b ? D - y - h : y, w, h]; return [p(i, i + k, k + o, o), p(i + k, i, o, k + o)]; })];
    t.fill('carrara'); frame(t, 'nero', 0, 0.075 * u); t.lay('nero', ring(0.075 * u - 0.001, 0.055 * u, 0.02 * u)); t.lay('nero', ring(0.115 * u, 0.055 * u, 0.026 * u));
  } },
  'granite-ring': { stones: ['granite', 'carrara'], draw(t) { t.fill('granite'); inside(t, 'carrara', 0.15 * t.u); const a = 0.21; t.lay('granite', [[t.W * 0.5 - a * t.u * 0.75, t.D * 0.5 - a * t.u * 0.75, 1.5 * a * t.u, 1.5 * a * t.u]]); } },
  'forest-diamond': { stones: ['forest', 'carrara'], draw(t) { t.fill('forest'); inside(t, 'carrara', 0.165 * t.u); t.poly('forest', [[t.W / 2, t.D * 0.5 - 0.2 * t.u], [t.W / 2 + 0.21 * t.u, t.D / 2], [t.W / 2, t.D * 0.5 + 0.2 * t.u], [t.W / 2 - 0.21 * t.u, t.D / 2]]); } },
  'fine-lines': { stones: ['statuario', 'nero'], draw(t) { t.fill('statuario'); const a = 0.075 * t.u, b = 0.011, y = 0.17 * t.u; t.lay('nero', [[a, a, t.W - 2 * a, b], [a, y, t.W - 2 * a, b], [a, a, b, y - a + b], [t.W - a - b, a, b, y - a + b], [a, y + 0.03 * t.u, t.W - 2 * a, b], [a, t.D - a - b, t.W - 2 * a, b], [a, y + 0.03 * t.u, b, t.D - a - y - 0.03 * t.u], [t.W - a - b, y + 0.03 * t.u, b, t.D - a - y - 0.03 * t.u]]); } },
  'square-diamond': { stones: ['statuario', 'nero'], draw(t) { const k = 0.27 * t.u, x = t.W / 2, y = t.D / 2; t.fill('statuario'); t.lay('nero', [[x - k, y - k, 2 * k, 2 * k]]); t.poly('statuario', [[x, y - k], [x + k, y], [x, y + k], [x - k, y]], 0.4); } },
  'double-frame': { stones: ['cream', 'nero'], draw(t) { t.fill('cream'); frame(t, 'nero', 0.12 * t.u, 0.05 * t.u); frame(t, 'nero', 0.192 * t.u, 0.022 * t.u); } },
  'ivory-tiles': { stones: ['brown', 'nero', 'ivory'], draw(t) { t.fill('brown'); frame(t, 'nero', 0.15 * t.u, 0.042 * t.u); inside(t, 'ivory', 0.192 * t.u); t.joint(t.W / 2, 0.192 * t.u, t.W / 2, t.D - 0.192 * t.u); t.joint(0.192 * t.u, t.D / 2, t.W - 0.192 * t.u, t.D / 2); } },
  'one-line': { stones: ['statuario', 'nero'], draw(t) { t.fill('statuario'); frame(t, 'nero', 0.11 * t.u, 0.016); } },
  'amber-strips': { stones: ['brown', 'cream', 'amber'], draw(t) { const { u, W, D } = t, b = 0.085 * u; t.fill('brown'); t.lay('amber', [[b, b, W - 2 * b, D - 2 * b]]); for (const s of [0, 1]) { const strip = (name, x, w) => t.lay(name, [[s ? W - x - w : x, b, w, D - 2 * b]]); strip('cream', b, 0.022 * u); strip('cream', 0.205 * u, 0.02 * u); strip('brown', 0.225 * u, 0.05 * u); strip('cream', 0.275 * u, 0.02 * u); } } },
  'pale': { stones: ['pale'], draw(t) { t.fill('pale'); } },
  'veined': { stones: ['statuario'], draw(t) { t.fill('statuario', 0.75); } },
  'cream-brown': { stones: ['chestnut', 'cream'], draw(t) { t.fill('chestnut'); t.tint('rgba(70,40,24,.35)'); inside(t, 'cream', 0.09 * t.u); } },
  'verde-frame': { stones: ['carrara', 'verde'], draw(t) { t.fill('carrara'); frame(t, 'verde', 0.12 * t.u, 0.095 * t.u); } },
  'grey': { stones: ['grey'], draw(t) { t.fill('grey'); } },
  'terrazzo-strip': { stones: ['ivory', 'terrazzo'], draw(t) { t.fill('ivory'); t.tint('rgba(190,188,186,.45)'); t.lay('terrazzo', [[t.W * 0.41, 0, t.W * 0.18, t.D]]); } },
  'grey-line': { stones: ['grey'], draw(t) { t.fill('grey'); t.round(0.075 * t.u, 0.12 * t.u, 0.011, '#1c1a19'); } },
  'grey-bars': { stones: ['grey', 'brown'], draw(t) { t.fill('grey'); const n = 5; for (let i = 0; i < n; i++) { t.lay('brown', [[t.W * 0.2, t.D * (0.075 + i * 0.2), t.W * 0.6, 0.05 * t.u]]); } t.greyed(t.W * 0.2, t.W * 0.6); } },
  'ivory-line': { stones: ['ivory', 'brown'], draw(t) { t.fill('ivory'); frame(t, 'brown', 0.09 * t.u, 0.036 * t.u); } },
  'medallion': { stones: ['chestnut', 'carrara', 'medallion'], draw(t) { t.fill('chestnut'); const b = 0.062 * t.u; inside(t, 'carrara', b); const r = Math.min(t.W, t.D) / 2 - b; t.disc('medallion', t.W / 2, t.D / 2, r * 0.985); } },
};

// Painted surfaces shared by the 3D cabin and the Step 1 model. Canvas drawing only, no Three.js.
import { FLOORS, WALLS, paintFloor, paintWall } from './cabin-studio-walls.mjs';

const PX = 420; // painted wall resolution, pixels per metre

/** Paints one wall face: colour, roughness (g) with metalness (b), and height for the joints. Units are metres. */
export function wallCanvas(style, color, trim, W, H, part) {
  if (WALLS[style]) return paintWall(style, color, W, H, part);
  const make = () => Object.assign(document.createElement('canvas'), { width: Math.max(8, Math.round(W * PX)), height: Math.max(8, Math.round(H * PX)) });
  const colour = make(), surface = make(), relief = make(), c = colour.getContext('2d'), s = surface.getContext('2d'), z = relief.getContext('2d');
  for (const k of [c, s, z]) k.scale(colour.width / W, colour.height / H);
  z.fillStyle = '#fff'; z.fillRect(0, 0, W, H);
  const orm = (r, m) => `rgb(0,${Math.round(r * 255)},${Math.round(m * 255)})`;
  const rect = (x, y, w, h, fill, r = 0.4, m = 1) => { if (fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); } s.fillStyle = orm(r, m); s.fillRect(x, y, w, h); };
  const seam = x => { // folded sheet edges either side of a 4 mm joint
    s.globalCompositeOperation = 'lighten'; s.fillStyle = 'rgb(0,112,0)'; s.fillRect(x - 0.01, 0, 0.02, H); s.globalCompositeOperation = 'source-over'; // a fold is never mirror-smooth, or it glitters
    c.fillStyle = 'rgba(14,14,16,.82)'; c.fillRect(x - 0.002, 0, 0.004, H); s.fillStyle = orm(0.8, 0.4); s.fillRect(x - 0.002, 0, 0.004, H);
    const g = z.createLinearGradient(x - 0.009, 0, x + 0.009, 0); for (const [at, v] of [[0, 255], [0.25, 225], [0.45, 60], [0.55, 60], [0.75, 225], [1, 255]]) g.addColorStop(at, `rgb(${v},${v},${v})`);
    z.fillStyle = g; z.fillRect(x - 0.009, 0, 0.018, H);
  };
  let seed = Math.round(W * 1000) + style.length * 97;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const hairline = (amount = 0.045) => {
    const step = 1 / PX;
    for (let x = 0; x < W; x += step) {
      const v = random(); c.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * amount})` : `rgba(0,0,0,${(0.5 - v) * amount})`; c.fillRect(x, 0, step, H);
      s.fillStyle = v > 0.5 ? `rgba(0,255,255,${(v - 0.5) * 0.05})` : `rgba(0,0,255,${(0.5 - v) * 0.06})`; s.fillRect(x, 0, step, H);
    }
  };
  const panels = n => { for (let i = 0; i < n; i++) { const v = random() - 0.5; c.fillStyle = v > 0 ? `rgba(255,255,255,${v * 0.09})` : `rgba(0,0,0,${-v * 0.09})`; c.fillRect((W * i) / n, 0, W / n, H); if (i) seam((W * i) / n); } };
  const count = Math.max(2, Math.round(W / 0.5)), door = part === 'door', plain = part === 'return';
  const etch = (path, width) => { for (const [k, st] of [[c, 'rgba(255,255,255,.62)'], [s, orm(0.62, 0.85)]]) { k.strokeStyle = st; k.lineWidth = width; k.lineCap = 'round'; k.beginPath(); path(k); k.stroke(); } };
  const flower = (x, y, r, solid) => {
    if (solid) for (const [k, f] of [[c, 'rgba(246,246,242,.9)'], [s, orm(0.6, 0.7)]]) { k.fillStyle = f; k.beginPath(); k.arc(x, y, r, 0, 7); k.fill(); }
    for (const [k, f] of [[c, solid ? 'rgba(70,68,62,.8)' : 'rgba(255,240,200,.55)'], [s, orm(solid ? 0.12 : 0.66, 1)]]) {
      k.strokeStyle = k.fillStyle = f; k.lineWidth = r * 0.035;
      for (const q of solid ? [0.95, 0.42] : [0.98, 0.72]) { k.beginPath(); k.arc(x, y, r * q, 0, 7); k.stroke(); }
      const petals = solid ? 12 : 34;
      for (let i = 0; i < petals; i++) {
        k.save(); k.translate(x, y); k.rotate((i / petals) * Math.PI * 2);
        k.beginPath(); k.ellipse(r * (solid ? 0.68 : 0.85), 0, r * (solid ? 0.2 : 0.1), r * (solid ? 0.075 : 0.035), solid ? 0 : 0.7, 0, 7); k.fill();
        if (solid) { k.beginPath(); k.ellipse(r * 0.22, 0, r * 0.14, r * 0.045, 0, 0, 7); k.fill(); }
        k.restore();
      }
    }
  };
  rect(0, 0, W, H, color);
  if (plain) { hairline(); return { colour, surface, relief }; }
  if (style === 'panels') { hairline(); if (!door) panels(count); }
  else if (style === 'satin') { rect(0, 0, W, H, color, 0.5, 0.75); hairline(0.03); if (!door) panels(2); }
  else if (style === 'acrylic') {
    hairline(); if (!door) { rect(W * 0.27, 0, W * 0.46, H, '#d4d6d6', 0.09); for (const x of [0.3, 0.66]) rect(W * x, 0, W * 0.045, H, '#f3f5f4', 0.55, 0.1); seam(W * 0.27); seam(W * 0.73); }
  } else if (style === 'gold-ring') {
    rect(0, 0, W, H, color, 0.34); hairline(0.06); if (!door) { rect(W * 0.24, 0, W * 0.52, H, '#e3c987', 0.14); seam(W * 0.24); seam(W * 0.76); }
    flower(W / 2, H * 0.36, Math.min(W * (door ? 0.36 : 0.19), 0.3), false);
  } else if (style === 'rosette') {
    hairline(); if (!door) { rect(W * 0.2, 0, W * 0.6, H, '#e2e1db', 0.05); for (const x of [0.29, 0.42, 0.55, 0.67]) rect(W * x, 0, W * 0.04, H, '#efeee8', 0.5, 0.8); seam(W * 0.2); seam(W * 0.8); flower(W / 2, H * 0.32, Math.min(W * 0.18, 0.27), true); }
  } else if (style === 'walnut') {
    if (door) hairline(); else {
      const n = Math.max(4, Math.round(W / 0.24));
      for (let i = 0; i < n; i++) {
        const x = (W * i) / n, mirror = n > 4 && (i === Math.floor(n / 2));
        if (mirror) { rect(x, 0, W / n, H, '#dcdcd8', 0.05); seam(x); seam(x + W / n); continue; }
        rect(x, 0, W / n, H, ['#c4976e', '#cb9f76', '#bd9067'][i % 3], 0.36, 0);
        for (let g = 0; g < 70; g++) { const gx = x + random() * (W / n), a = random(); c.strokeStyle = `rgba(${a > 0.5 ? '112,68,40' : '226,176,134'},${0.08 + random() * 0.2})`; c.lineWidth = 0.0012 + random() * 0.003; c.beginPath(); c.moveTo(gx, 0); c.bezierCurveTo(gx + (random() - 0.5) * 0.03, H * 0.3, gx + (random() - 0.5) * 0.03, H * 0.7, gx + (random() - 0.5) * 0.012, H); c.stroke(); }
        if (i) seam(x);
      }
    }
  } else if (style === 'bands') {
    const tones = [['#4a4a4c', 0.1], ['#a9a9a6', 0.42], ['#8d8c89', 0.36], ['#b3b2ae', 0.45], ['#6e6d6b', 0.3], ['#a3a29f', 0.42], ['#54545a', 0.12], ['#9a9996', 0.4]];
    const heights = [0.09, 0.12, 0.2, 0.15, 0.13, 0.12, 0.05, 0.14]; let y = 0;
    heights.forEach((h, i) => { rect(0, y * H, W, h * H + 0.002, tones[i][0], tones[i][1]); y += h; });
    for (let i = 0; i < 520; i++) { const v = random(); c.fillStyle = v > 0.5 ? `rgba(255,255,255,${random() * 0.13})` : `rgba(0,0,0,${random() * 0.16})`; c.fillRect(random() * W - 0.2, random() * H, 0.2 + random() * W, 0.0016 + random() * 0.003); }
  } else if (style === 'lines' || style === 'ribs') {
    hairline(); const w = style === 'ribs' ? 0.085 : 0.12;
    for (let x = w / 2; x < W; x += w) rect(x, 0, w * 0.5, H, style === 'ribs' ? '#f2f3f3' : '#b4b1a9', style === 'ribs' ? 0.55 : 0.18, style === 'ribs' ? 0.7 : 1);
    if (style === 'lines') for (let x = 0.02; x < W; x += w / 5) etch(k => { k.moveTo(x, 0); k.lineTo(x, H); }, 0.0022);
  } else if (style === 'broken') {
    rect(0, 0, W, H, '#b2b4b7', 0.22); hairline(0.05); const row = 0.05;
    for (let i = 0, y = 0.03; y < H; i++, y += row) { const wave = 0.17 + 0.1 * Math.sin(i * 0.36) + 0.05 * Math.sin(i * 1.9); for (const [x, w] of [[0, wave], [0.5 - wave * 0.55, wave * 0.85], [1 - wave, wave]]) if (!(door && x > 0 && x < 0.6)) rect(W * x, y, W * w, row * 0.42, '#f4f5f4', 0.6, 0.55); }
  } else if (style === 'waves') {
    hairline(0.05); for (let x = 0.01; x < W; x += 0.028) etch(k => { k.moveTo(x, 0); for (let y = 0; y <= H; y += 0.06) k.lineTo(x + Math.sin(y * 5 + x * 9) * 0.008, y); }, 0.0016);
    for (const y of [0.43, 0.47, 0.51]) { const g = c.createLinearGradient(0, H * y, 0, H * (y + 0.03)); g.addColorStop(0, '#6d6f71'); g.addColorStop(0.4, '#ffffff'); g.addColorStop(1, '#8c8e90'); c.fillStyle = g; c.fillRect(0, H * y, W, H * 0.03); }
  } else if (style === 'gold-lines') { // bronze mirror crossed by champagne lines, each with a short bar
    hairline(0.06); const x = door ? 0 : W * 0.27, w = W - 2 * x; rect(x, 0, w, H, '#9a7440', 0.09);
    for (let i = 0; i < 7; i++) { const y = H * (0.12 + i * 0.128), at = x + w * (door ? 0.24 : i % 2 ? 0.14 : 0.44), l = w * (door ? 0.52 : 0.42); rect(x, y, w, 0.006, '#f0dcae', 0.3); rect(at, y - 0.009, l, 0.024, '#f3e2b8', 0.4, 0.8); }
    if (!door) { seam(x); seam(W - x); }
  } else if (style === 'copper') { // brushed centre panel between narrow mirror strips
    hairline(0.06); if (!door) { for (const x of [0.17, 0.71]) { rect(W * x, 0, W * 0.12, H, '#8f6748', 0.05); seam(W * x); seam(W * (x + 0.12)); } }
  } else if (style === 'mirror-strips') { // mirror centre with matt ribbons and fine lines over its lower half
    hairline(); const x = door ? 0 : W * 0.3, w = W - 2 * x; rect(x, 0, w, H, '#c9cbcd', 0.05);
    for (let y = H * 0.56; y < H * 0.8; y += 0.013) rect(x, y, w, 0.005, '#eceeee', 0.5, 0.7);
    if (!door) { for (const k of [0.04, 0.8]) rect(x + w * k, 0, w * 0.16, H, '#dfe0e0', 0.5, 0.8); seam(x); seam(W - x); }
  } else if (style === 'mesh') { // fine honeycomb pressed into mirror steel
    const cell = 0.016, tile = document.createElement('canvas'), n = Math.round(cell * PX * 2); tile.width = n; tile.height = Math.round(n * 1.72); const k = tile.getContext('2d');
    for (const [c2, back, dot] of [[c, '#8d9093', '#d3d6d8'], [s, orm(0.14, 1), orm(0.42, 1)], [z, '#9a9a9a', '#ffffff']]) {
      k.fillStyle = back; k.fillRect(0, 0, tile.width, tile.height); k.fillStyle = dot; const q = tile.width, t = tile.height; for (const [px, py] of [[0, 0], [q, 0], [0, t], [q, t], [q / 2, t / 2]]) { k.beginPath(); k.ellipse(px, py, q * 0.33, q * 0.28, 0, 0, 7); k.fill(); }
      const p = c2.createPattern(tile, 'repeat'); p.setTransform(new DOMMatrix().scale(cell / q)); c2.fillStyle = p; c2.fillRect(0, 0, W, H);
    }
    if (!door) { for (const x of [0.14, 0.74]) { rect(W * x, 0, W * 0.12, H, '#6d7073', 0.05); z.fillStyle = '#fff'; z.fillRect(W * x, 0, W * 0.12, H); seam(W * x); seam(W * (x + 0.12)); } }
  } else if (style === 'goldframe') { rect(0, 0, W, H, color, 0.16); hairline(0.03);
  } else if (style === 'plates') { rect(0, 0, W, H, color, 0.44, 0.9); hairline(0.06); if (!door) panels(Math.max(2, Math.round(W / 0.9))); }
  return { colour, surface, relief };
}

/** Floors that belong to a collection photo but have no catalogue code. */
export function paintedFloor(name, W, D) {
  if (FLOORS[name]) return paintFloor(name, W, D);
  const size = 1024, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), c = canvas.getContext('2d');
  const speckle = (n, tones) => { for (let i = 0; i < n; i++) { c.fillStyle = tones[i % tones.length]; const r = 1 + Math.random() * 3; c.fillRect(Math.random() * size, Math.random() * size, r, r); } };
  if (name === 'granite-frame') {
    c.fillStyle = '#a9a9a8'; c.fillRect(0, 0, size, size); speckle(42000, ['rgba(255,255,255,.4)', 'rgba(40,40,42,.32)', 'rgba(90,90,92,.4)']);
    c.fillStyle = '#16211b'; for (const [a, b, w, h] of [[0.1, 0.1, 0.8, 0.055], [0.1, 0.845, 0.8, 0.055], [0.1, 0.1, 0.055, 0.8], [0.845, 0.1, 0.055, 0.8], [0, 0, 0.1, 0.1], [0.9, 0, 0.1, 0.1], [0, 0.9, 0.1, 0.1], [0.9, 0.9, 0.1, 0.1]]) c.fillRect(a * size, b * size, w * size, h * size);
  } else if (name === 'checker') {
    c.fillStyle = '#9ea1a4'; c.fillRect(0, 0, size, size); const nx = Math.round(W / 0.045), ny = Math.round(D / 0.045), sx = size / nx, sy = size / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { c.save(); c.translate((i + 0.5) * sx, (j + 0.5) * sy); c.rotate((i + j) % 2 ? 0.785 : -0.785); c.fillStyle = 'rgba(232,234,236,.75)'; c.beginPath(); c.ellipse(0, 0, sx * 0.44, sx * 0.13, 0, 0, 7); c.fill(); c.restore(); }
  } else if (name === 'cream-inlay' || name === 'cream-border') { // cream stone in a dark marble border; the inlay adds five small squares
    let seed = 17; const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646, sx = size / W, sy = size / D, b = 0.13;
    c.fillStyle = '#2f1d12'; c.fillRect(0, 0, size, size); for (let i = 0; i < 150; i++) { c.strokeStyle = `rgba(214,176,128,${0.08 + random() * 0.3})`; c.lineWidth = 0.6 + random() * 1.6; let x = random() * size, y = random() * size; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (random() - 0.5) * 80; y += (random() - 0.5) * 80; c.lineTo(x, y); } c.stroke(); }
    c.fillStyle = '#ecdcbd'; c.fillRect(b * sx, b * sy, size - 2 * b * sx, size - 2 * b * sy); c.save(); c.beginPath(); c.rect(b * sx, b * sy, size - 2 * b * sx, size - 2 * b * sy); c.clip();
    c.filter = 'blur(9px)'; for (let i = 0; i < 120; i++) { c.fillStyle = i % 2 ? 'rgba(255,246,226,.3)' : 'rgba(196,164,116,.16)'; c.beginPath(); c.ellipse(random() * size, random() * size, 12 + random() * 60, 8 + random() * 30, random() * 3, 0, 7); c.fill(); } c.restore();
    if (name === 'cream-inlay') for (const [x, y] of [[0.5, 0.5], [0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]]) { c.fillStyle = '#2f1d12'; c.fillRect(x * size - 0.055 * sx, y * size - 0.055 * sy, 0.11 * sx, 0.11 * sy); }
  } else if (name === 'plain-stone') { c.fillStyle = '#ddd5c8'; c.fillRect(0, 0, size, size); speckle(9000, ['rgba(255,255,255,.18)', 'rgba(150,138,120,.08)', 'rgba(120,108,90,.05)']);
  } else if (name === 'marble' || name === 'marble-line') { // pale slabs with fine grey veins
    let seed = 9; const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    c.fillStyle = '#e4e4e2'; c.fillRect(0, 0, size, size); c.filter = 'blur(26px)';
    for (let i = 0; i < 46; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.4)' : 'rgba(178,182,186,.22)'; c.beginPath(); c.ellipse(random() * size, random() * size, 40 + random() * 190, 20 + random() * 60, 0.7, 0, 7); c.fill(); }
    for (let i = 0; i < 30; i++) {
      c.filter = i % 3 ? 'blur(1.2px)' : 'blur(5px)'; c.strokeStyle = `rgba(128,134,140,${0.1 + random() * 0.2})`; c.lineWidth = i % 3 ? 1 + random() * 1.6 : 5 + random() * 7;
      let x = random() * size * 1.3 - size * 0.3, y = random() * size; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) { x += 30 + random() * 80; y += (random() - 0.32) * 90; c.lineTo(x, y); } c.stroke();
    }
    c.filter = 'none'; c.fillStyle = 'rgba(120,122,124,.4)'; for (const at of [0.5]) { c.fillRect(size * at - 1, 0, 2, size); c.fillRect(0, size * at - 1, size, 2); }
    if (name === 'marble-line') { c.strokeStyle = '#17181a'; const sx = size / W, sy = size / D; c.lineWidth = 0.022 * sx; c.strokeRect(0.17 * sx, 0.17 * sy, size - 0.34 * sx, size - 0.34 * sy); }
  } else { c.fillStyle = '#cfcbc3'; c.fillRect(0, 0, size, size); speckle(26000, ['rgba(255,255,255,.16)', 'rgba(120,112,100,.10)', 'rgba(170,160,146,.14)', 'rgba(90,86,80,.06)']); }
  return canvas;
}

/** Soft-edged dark patch: contact shade behind rails and panels. */
export function softShadow() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), c = canvas.getContext('2d'), image = c.createImageData(128, 128), fade = t => { const u = Math.min(1, Math.min(t, 1 - t) / 0.32); return u * u * (3 - 2 * u); };
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) image.data[(y * 128 + x) * 4 + 3] = 255 * fade((x + 0.5) / 128) * fade((y + 0.5) / 128);
  c.putImageData(image, 0, 0); return canvas;
}

/** Fine upright brush marks for sheet metal: roughness in the green channel; tiles in both directions. */
export function brushedMetal() {
  const size = 512, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), c = canvas.getContext('2d'); let seed = 31; const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  c.fillStyle = 'rgb(0,205,255)'; c.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) { const x = random() * size, y = random() * size, l = 60 + random() * 300, g = random() > 0.5 ? 255 : 150; c.fillStyle = `rgba(0,${g},255,${0.05 + random() * 0.12})`; const t = 0.5 + random() * 1.2; c.fillRect(x, y, t, l); c.fillRect(x, y - size, t, l); }
  return canvas;
}

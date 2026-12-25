// Small SVG drafting kit for the factory sheet. Sheet unit is 0.1 mm of paper.
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const r = n => +(+n).toFixed(1);
const attributes = set => Object.entries(set).map(([key, value]) => value == null || value === '' || value === false ? '' : ` ${key}="${typeof value === 'number' ? r(value) : escape(value)}"`).join('');
const NO_WIDTH = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u200B]/;
export const INK = '#101010', OLD = '#7d8683';
export const LINE = Object.freeze({ cut: 5, edge: 3, thin: 2, dim: 1.4 });

export const textWidth = (text, size) => [...String(text)].reduce((sum, c) => sum + (NO_WIDTH.test(c) ? 0 : /[\u0E00-\u0E7F]/.test(c) ? 0.66 : /[MW@%×]/.test(c) ? 0.86 : /[A-Z0-9*≤≥+±]/.test(c) ? 0.61 : /[iljtfrI.,:;'|() ]/.test(c) ? 0.33 : 0.54), 0) * size;
export function wrap(text, width, size) {
  const lines = [];
  for (const paragraph of String(text ?? '').split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/(\s+)/)) {
      if (textWidth(line + word, size) <= width) { line += word; continue; }
      if (line.trim()) lines.push(line.trim());
      line = '';
      if (/^\s*$/.test(word)) continue;
      for (const c of word) { // a word longer than the line, or Thai without spaces
        if (!NO_WIDTH.test(c) && textWidth(line + c, size) > width) { lines.push(line); line = ''; }
        line += c;
      }
    }
    if (line.trim()) lines.push(line.trim());
  }
  return lines;
}

export function createPen() {
  const out = [];
  let ink = INK, dashed = '';
  const pen = {
    raw: markup => out.push(markup),
    toString: () => out.join(''),
    /** Everything drawn inside is an existing part that stays: grey and dashed. */
    existing(on, draw) { const before = [ink, dashed]; if (on) { ink = OLD; dashed = '12 7'; } draw(); [ink, dashed] = before; },
    line(x1, y1, x2, y2, width = LINE.thin, dash = dashed) { out.push(`<line${attributes({ x1, y1, x2, y2, stroke: ink, 'stroke-width': width, 'stroke-dasharray': dash })}/>`); },
    rect(x, y, width, height, weight = LINE.thin, fill = 'none', dash = dashed) { out.push(`<rect${attributes({ x: Math.min(x, x + width), y: Math.min(y, y + height), width: Math.abs(width), height: Math.abs(height), fill, stroke: weight ? ink : 'none', 'stroke-width': weight || null, 'stroke-dasharray': dash })}/>`); },
    poly(points, weight = LINE.thin, fill = 'none', closed = true, dash = dashed) { out.push(`<path${attributes({ d: points.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)} ${r(y)}`).join('') + (closed ? 'Z' : ''), fill, stroke: weight ? ink : 'none', 'stroke-width': weight || null, 'stroke-dasharray': dash, 'stroke-linejoin': 'round' })}/>`); },
    circle(cx, cy, radius, weight = LINE.thin, fill = 'none') { out.push(`<circle${attributes({ cx, cy, r: Math.max(0.5, radius), fill, stroke: ink, 'stroke-width': weight, 'stroke-dasharray': dashed })}/>`); },
    text(x, y, value, { size = 22, anchor = 'middle', turn = 0, bold = false, fill = INK, halo = false, ...data } = {}) {
      out.push(`<text${attributes({ x, y, 'font-size': size, 'text-anchor': anchor === 'middle' ? 'middle' : anchor, 'font-weight': bold ? 700 : null, fill, transform: turn ? `rotate(${turn} ${r(x)} ${r(y)})` : null, ...(halo ? { stroke: '#fff', 'stroke-width': size * 0.28, 'paint-order': 'stroke' } : {}), ...data })}>${escape(value)}</text>`);
    },
    title(x, y, value, note = '') {
      const size = 40, width = textWidth(value, size);
      pen.text(x, y, value, { size }); pen.line(x - width / 2, y + 12, x + width / 2, y + 12, LINE.edge, '');
      if (note) pen.text(x + width / 2 + 22, y, note, { size: 22, anchor: 'start' });
    },
    leader(points, value, { size = 20, anchor = 'start', ...data } = {}) {
      pen.poly(points, LINE.dim, 'none', false, '');
      const [x, y] = points.at(-1), lines = [].concat(value);
      lines.forEach((line, i) => pen.text(x + (anchor === 'start' ? 6 : -6), y + 7 + i * (size + 3), line, { size, anchor, halo: true, ...data }));
    },
    centre(x1, y1, x2, y2) { pen.line(x1, y1, x2, y2, LINE.dim, '26 6 5 6'); },
    /** Chain of dimensions. points along x (or y when upright), all in sheet units; labels: {name, text, key}. */
    chain(points, at, labels, { from = at, upright = false, size = 21, small = 1 } = {}) {
      const put = (a, b) => upright ? [b, a] : [a, b];
      const seg = (a1, b1, a2, b2) => { const [x1, y1] = put(a1, b1), [x2, y2] = put(a2, b2); pen.line(x1, y1, x2, y2, LINE.dim, ''); };
      const away = Math.sign(at - from) || 1;
      for (const [i, p] of points.entries()) { const start = Array.isArray(from) ? from[i] : from; if (Math.abs(at - start) > 8) seg(p, start + away * 5, p, at + away * 8); }
      const tight = []; // numbers wider than their own span: fanned out beside the line, each on a short leader
      labels.forEach((label, i) => {
        if (!label) return;
        const a = Math.min(points[i], points[i + 1]), b = Math.max(points[i], points[i + 1]), span = b - a, mid = (a + b) / 2;
        const tip = (p, side) => { const q = p + side * 15; pen.poly([put(p, at), put(q, at - 3.4), put(q, at + 3.4)], 0, INK, true, ''); };
        const text = label.text, full = label.name ? `${label.name} ${text}` : text, data = { 'data-dimension': label.key };
        if (span > textWidth(text, size) + 8) {
          seg(a, at, b, at); if (span > 36) { tip(a, 1); tip(b, -1); } else { tip(a, -1); tip(b, 1); }
          const [x, y] = put(mid, at - 6);
          pen.text(x, y, span > textWidth(full, size) + 24 ? full : text, { size, turn: upright ? -90 : 0, halo: true, ...data });
        } else { seg(a, at, b, at); for (const end of [a, b]) { const [x, y] = put(end, at); pen.line(x - 5, y + 5, x + 5, y - 5, LINE.edge, ''); } tight.push({ mid, text, data }); }
      });
      const pitch = tight.length ? (upright ? size + 3 : Math.max(...tight.map(item => textWidth(item.text, size))) + 8) : 0, sorted = tight.sort((a, b) => a.mid - b.mid), centre = sorted.reduce((sum, item) => sum + item.mid, 0) / (sorted.length || 1);
      const close = sorted.some((item, i) => i && item.mid - sorted[i - 1].mid < pitch);
      sorted.forEach((item, i) => {
        const place = close ? centre + (i - (sorted.length - 1) / 2) * pitch : item.mid, reach = small * (upright ? 30 : 18), [x1, y1] = put(item.mid, at), [x2, y2] = put(place, at + reach);
        pen.line(x1, y1, x2, y2, LINE.dim, '');
        if (upright) pen.text(x2 + small * 4, y2 + size * 0.36, item.text, { size, anchor: small > 0 ? 'start' : 'end', halo: true, ...item.data }); else pen.text(x2, y2 + (small > 0 ? size * 0.85 : -4), item.text, { size, halo: true, ...item.data });
      });
    },
  };
  return pen;
}

/** Concrete: small stones on pale grey, as on the factory's own sheets. */
export const CONCRETE = 'url(#fs-concrete)';
export const DRAWING_DEFS = `<pattern id="fs-concrete" width="46" height="46" patternUnits="userSpaceOnUse"><rect width="46" height="46" fill="#ededeb"/><path d="M8 9l7-3 1 7zM30 26l8 1-5 6zM12 34l5-4 2 6z" fill="none" stroke="#555" stroke-width="1.3"/><g fill="#444"><circle cx="26" cy="8" r="1.3"/><circle cx="39" cy="14" r="1"/><circle cx="6" cy="22" r="1.1"/><circle cx="20" cy="20" r="1"/><circle cx="25" cy="41" r="1.2"/><circle cx="41" cy="40" r="1"/><circle cx="4" cy="42" r="1"/></g></pattern><pattern id="fs-hatch" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="11" stroke="#333" stroke-width="1.5"/></pattern>`;
/** Smallest usual drafting scale at which width × height mm fits the paper area. */
export const SCALES = Object.freeze([20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500]);
export const fitScale = (width, height, paperWidth, paperHeight) => SCALES.find(scale => width * 10 / scale <= paperWidth && height * 10 / scale <= paperHeight) || SCALES.at(-1);

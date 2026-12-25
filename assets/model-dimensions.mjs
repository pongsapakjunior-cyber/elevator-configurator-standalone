// Dimension lines and labels around the elevator model. Lines are drawn in 3D outside the
// building; labels are HTML in the side margins, joined to their line by a thin leader.
const INK = 0x3b4044, KEY = 0x006b4f; // key sizes (car and door) in the brand green
const mm = v => Math.round(v * 1000).toLocaleString('en-US'), whole = v => Math.round(v).toLocaleString('en-US');

export function buildDimensions(THREE, model, labelLayer, opts = {}) {
  const { dims: d, floors, params: P } = model.userData.rig, y0 = d.offsetY, V = (x, y, z) => new THREE.Vector3(x, y + y0, z);
  // The model may be drawn within buildable limits; labels carry the numbers that were entered.
  const Q = { shaftW: d.sw * 1000, shaftD: d.sd * 1000, pit: d.PIT * 1000, overhead: d.OH * 1000, carW: d.cw * 1000, carD: d.cd * 1000, carH: d.CH * 1000, doorW: d.dw * 1000, doorH: d.dh * 1000, ...P.given };
  const g = new THREE.Group(); g.name = 'dimensions';
  const thin = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.34 }), ink = new THREE.LineBasicMaterial({ color: INK }), key = new THREE.LineBasicMaterial({ color: KEY });
  const inkTip = new THREE.MeshBasicMaterial({ color: INK }), keyTip = new THREE.MeshBasicMaterial({ color: KEY }), tip = new THREE.ConeGeometry(0.024, 0.13, 10), up = new THREE.Vector3(0, 1, 0);
  const labels = []; labelLayer.innerHTML = '<svg class="dim-leaders" aria-hidden="true"></svg>'; const svg = labelLayer.firstElementChild;
  const line = (a, b, mat) => g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat));
  const label = (at, name, value, column, extra = {}) => {
    const el = document.createElement('div'); el.className = `dim dim-${column}${extra.accent ? ' dim-accent' : ''}`;
    const title = document.createElement('span'), text = document.createElement('b'); title.textContent = name; text.textContent = value; el.append(title, ' ', text);
    const leader = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); if (extra.accent) leader.setAttribute('class', 'accent');
    labelLayer.append(el); svg.append(leader); labels.push({ el, leader, at, column, ...extra });
  };
  /** Line from a to b with arrow tips, and thin witness lines back to the building. */
  const dim = (a, b, fromA, fromB, accent) => {
    const along = b.clone().sub(a).normalize(); line(a, b, accent ? key : ink);
    if (fromA) line(fromA, a.clone().add(a.clone().sub(fromA).setLength(0.1)), thin); if (fromB) line(fromB, b.clone().add(b.clone().sub(fromB).setLength(0.1)), thin);
    for (const [at, dir] of [[a, along.clone().negate()], [b, along]]) { const c = new THREE.Mesh(tip, accent ? keyTip : inkTip); c.position.copy(at).addScaledVector(dir, -0.065); c.quaternion.setFromUnitVectors(up, dir); g.add(c); }
    return a.clone().add(b).multiplyScalar(0.5);
  };

  const wall = 0.2, hall = d.zF + wall + 1.2, side = d.W + wall + 0.4, top = floors.length - 1, x = -side - 0.45;
  // Left: pit, every floor height, overhead.
  const chain = (from, to, name, value, extra) => label(dim(V(x, from, hall), V(x, to, hall), V(-side, from, hall), to === d.TOP ? V(-side, to, hall) : null), name, value, 'left', extra);
  chain(0, floors[0], 'Pit', whole(Q.pit));
  if (opts.showFloorDimensions !== false) for (let i = 0; i < top; i++) if (!opts.unmeasured?.floors.includes(i)) chain(floors[i], floors[i + 1], `Floor ${i + 1}–${i + 2}`, mm(d.FH[i]), { optional: true });
  chain(floors[top], d.TOP, 'Overhead', whole(Q.overhead));
  // Below: shaft width and depth.
  const base = -0.3, low = base - 0.42, rear = d.zB - wall;
  label(dim(V(-d.W, low, d.zF + wall), V(d.W, low, d.zF + wall), V(-d.W, base, d.zF + wall), V(d.W, base, d.zF + wall)), 'Shaft width', whole(Q.shaftW), 'below', { lean: -1 });
  label(dim(V(d.W + wall, low, d.zF), V(d.W + wall, low, d.zB), V(d.W + wall, base, d.zF), V(d.W + wall, base, d.zB)), 'Shaft depth', whole(Q.shaftD), 'below', { lean: 1 });
  // Right: total travel, then the car and its door, which ride with the car.
  const tx = d.W + wall + 0.5, travel = opts.travel != null ? opts.travel / 1000 : floors[top] - floors[0];
  dim(V(tx, floors[0], rear), V(tx, floors[top], rear), V(d.W + wall, floors[0], rear), V(d.W + wall, floors[top], rear));
  label(V(tx, floors[0] + Math.min(0.25, d.PIT * 0.2), rear), 'Travel', `${opts.unmeasured && !opts.unmeasured.travel ? 'about ' : ''}${mm(travel)}`, 'right');
  const yc = model.userData.rig.yc, rail = d.cw / 2 + 0.12;
  label(V(d.cw / 2, yc + d.CH * 0.62, d.zc - d.cd / 2), 'Cabin W × D × H', `${whole(Q.carW)} × ${whole(Q.carD)} × ${whole(Q.carH)}`, 'right', { accent: true, rides: true, order: -1 });
  label(V(rail, yc + d.CH * 0.2, d.zc + d.cd / 2), 'Door opening', `${whole(Q.doorW)} × ${whole(Q.doorH)}`, 'right', { accent: true, rides: true, order: -1 });

  const reach = [];
  for (const z of [hall, rear - (P.entrances === 2 ? 1 : 0)]) for (const s of [-1, 1]) reach.push(V(s * side, base, z), V(s * side, d.TOP, z));
  g.userData = { labels, svg, reach, car: model.userData.rig.car, edge: { left: V(x, d.TOP / 2, hall), right: V(tx, d.TOP / 2, rear) } };
  return g;
}

/** Place labels in the margins once per frame: columns left and right of the building, stacked without overlaps. */
export function updateLabels(dimGroup, camera, renderer, THREE, limit = () => Infinity) {
  if (!dimGroup) return;
  const { labels, reach, edge, car, svg } = dimGroup.userData, w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight, v = (dimGroup.userData.scratch ||= new THREE.Vector3());
  const project = (p, rise = 0) => { v.copy(p); v.y += rise; v.project(camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, on: v.z < 1 }; };
  let min = Infinity, max = -Infinity; for (const p of [...reach, edge.left, edge.right]) { const s = project(p); min = Math.min(min, s.x); max = Math.max(max, s.x); }
  const key = `${w}|${h}|${Math.round(car.position.y * 400)}|${camera.matrixWorldInverse.elements.map(n => n.toFixed(4))}|${camera.projectionMatrix.elements.map(n => n.toFixed(4))}`;
  if (key === dimGroup.userData.key) return; dimGroup.userData.key = key;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const gap = w < 600 ? 7 : 16, placed = [], floor = limit() - 6; // labels stay above the controls
  for (const L of labels) {
    if (!L.w) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; if (!L.w) dimGroup.userData.key = ''; }
    const s = project(L.at, L.rides ? car.position.y : 0); L.s = s;
    L.show = s.on && s.y > -20 && s.y < h + 20 && s.x > -40 && s.x < w + 40;
    L.y = L.column === 'below' ? s.y + 14 : s.y - L.h / 2;
    L.x = L.column === 'left' ? min - gap - L.w : L.column === 'right' ? max + gap : s.x + (L.lean < 0 ? -L.w + 8 : -8);
    L.x = Math.max(6, Math.min(w - L.w - 6, L.x));
  }
  const order = labels.filter(L => L.show).sort((a, b) => (a.optional ? 1 : 0) - (b.optional ? 1 : 0) || (a.order || 0) - (b.order || 0) || a.y - b.y);
  for (const L of order) {
    const clash = () => placed.find(p => L.x < p.x + p.w + 4 && L.x + L.w + 4 > p.x && L.y < p.y + p.h + 3 && L.y + L.h + 3 > p.y), home = L.y; let hit, tries = 0;
    let way = 0; if (!L.optional && L.y + L.h > floor) { L.y = floor - L.h; way = -1; }
    while ((hit = clash()) && tries++ < 20) {
      const up = way ? way < 0 : (L.optional ? home : L.y) <= hit.y; L.y = up ? hit.y - L.h - 3 : hit.y + hit.h + 3;
      if (!up && L.y + L.h > floor) { way = -1; L.y = hit.y - L.h - 3; } else if (!way && tries > 6) way = 1;
    }
    if (L.optional && (hit || Math.abs(L.y - home) > 14)) { L.show = false; continue; }
    placed.push(L);
  }
  for (const L of labels) {
    L.el.style.visibility = L.show ? '' : 'hidden'; L.leader.style.display = L.show ? '' : 'none'; if (!L.show) continue;
    L.el.style.transform = `translate(${L.x.toFixed(1)}px,${L.y.toFixed(1)}px)`;
    const mid = L.y + L.h / 2, from = L.column === 'left' ? [L.x + L.w, mid] : L.column === 'right' ? [L.x, mid] : [L.x + (L.lean < 0 ? L.w - 8 : 8), L.y];
    L.leader.setAttribute('points', `${from[0].toFixed(1)},${from[1].toFixed(1)} ${L.s.x.toFixed(1)},${L.s.y.toFixed(1)}`);
  }
}

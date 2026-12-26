// Hides for the animals, dropped in like toys: drag to move, Shift and the wheel
// (while holding) to turn, right-click or "Take out" to remove. Shapes are in
// the model's own units; the longest side is scaled to `size`. `room` is how far
// it is from the middle of the inside to the floor or roof. Who moves in, and how,
// is in 88_shelter.js.

// A lumpy, rounded block of rock. Its dark edge is drawn with smoothed normals,
// so that it stays whole.
function boulder(kit, size, at, seed, color = '#747d89') {
  const half = size.map((value) => value / 2);
  const geometry = new THREE.IcosahedronGeometry(1, 3);
  const position = geometry.attributes.position;
  const smooth = new Float32Array(position.count * 3);
  const point = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index);
    const lump = 1 + 0.07 * Math.sin(point.x * 5.1 + seed) * Math.cos(point.y * 4.3 + seed * 2)
      + 0.05 * Math.sin(point.z * 8.7 + point.x * 3.1 + seed * 3);
    const shaped = [point.x, point.y, point.z].map((value, place) => Math.sign(value) * Math.abs(value) ** 0.45 * half[place] * lump);
    position.setXYZ(index, ...shaped);
    new THREE.Vector3(...shaped.map((value, place) => value / (half[place] * half[place]))).normalize().toArray(smooth, index * 3);
  }
  geometry.computeVertexNormals();
  const rim = geometry.clone();
  rim.setAttribute('normal', new THREE.BufferAttribute(smooth, 3));
  fillAttribute(rim, 'thick', 1, () => 1);
  const material = makeFlatMaterial(color, { accent: '#929ba6', speckle: 2.6, caustics: 0.6 });
  foodPart(kit.group, geometry, material, null, { at }).add(new THREE.Mesh(rim, kit.outline));
}

// A crooked length of wood with rounded ends.
function limb(kit, points, radius, color) {
  toyPart(kit, tube(points, radius), color);
  for (const at of [points[0], points[points.length - 1]]) toyPart(kit, new THREE.SphereGeometry(radius * 1.02, 10, 8), color, { at });
}
const beadsAlong = (points, radius, count) => new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)))
  .getPoints(count).map((point) => bead(point.toArray(), radius));

const latheLine = (line) => line.map(([x, y]) => new THREE.Vector2(x, y));
const CAVE = [[[0.8, 1.7, 3.0], [-1.55, 0.85, 0]], [[0.8, 1.6, 2.8], [1.55, 0.8, -0.1]],
  [[3.0, 1.7, 0.8], [0, 0.85, -1.35]], [[4.2, 0.75, 3.4], [0, 1.95, -0.1]]];
const ARCH = [[[0.95, 2.0, 1.2], [-1.35, 1.0, 0]], [[0.95, 1.85, 1.3], [1.35, 0.92, 0]], [[3.9, 0.85, 1.4], [0, 2.2, 0]]];
const CREVICE = [[[4.0, 0.5, 2.6], [0, 0.25, 0]], [[3.0, 0.7, 0.6], [-0.1, 0.8, -0.95]],
  [[0.6, 0.7, 1.5], [-1.65, 0.8, -0.2]], [[3.9, 0.55, 2.4], [0.15, 1.38, -0.1]]];
const WHORL = [[0.03, -1.3], [0.2, -0.85], [0.42, -0.35], [0.62, 0.2], [0.8, 0.75], [0.86, 1.15]];
const ROOT = [
  { points: [[-2.5, 0.2, 0.2], [-1.2, 0.85, 0], [0, 1.15, -0.1], [1.2, 0.9, 0.1], [2.5, 0.25, -0.3]], radius: 0.3, beads: 14 },
  { points: [[0, 1.15, -0.1], [0.2, 0.75, 0.75], [0.5, 0.15, 1.3]], radius: 0.2, beads: 6 },
  { points: [[-1.2, 0.85, 0], [-1.0, 0.45, -0.85], [-1.15, 0.12, -1.3]], radius: 0.18, beads: 6 },
  { points: [[1.2, 0.9, 0.1], [1.55, 1.5, 0.5], [1.95, 1.7, 0.85]], radius: 0.14, beads: 6 },
];
const domeLine = Array.from({ length: 7 }, (unused, index) => {
  const angle = index / 6 * (Math.PI / 2);
  return [Math.cos(angle) * 0.72, Math.sin(angle) * 0.72 + 0.2];
});

const buildBlocks = (blocks, seed) => (kit) => blocks.forEach(([size, at], place) => boulder(kit, size, at, seed + place));
const blockShell = (blocks) => blocks.map(([size, at]) => slab(size.map((value) => value * 0.92), at));

const HIDES = [
  { id: 'hide-cave', name: 'rock cave', size: 4.8, hollow: 'side', room: 0.85,
    note: 'Real: octopuses make their dens among rocks.',
    build: buildBlocks(CAVE, 1), shell: blockShell(CAVE),
    mouth: [way([0, 0.7, 2.0], [0, 0.7, -0.6], 0.9)] },
  { id: 'hide-arch', name: 'rock arch', size: 4.2, hollow: 'side', room: 0.85,
    note: `${GUESS}a roof to sit under, open at both sides.`,
    build: buildBlocks(ARCH, 5), shell: blockShell(ARCH),
    mouth: [way([0, 0.8, 1.2], [0, 0.8, 0], 0.8), way([0, 0.8, -1.2], [0, 0.8, 0], 0.8)] },
  { id: 'hide-crevice', name: 'crevice stones', size: 4.2, hollow: 'side', room: 0.3,
    note: `${GUESS}a narrow gap to squeeze into.`,
    build: buildBlocks(CREVICE, 9), shell: blockShell(CREVICE),
    mouth: [way([0.5, 0.8, 1.6], [0.3, 0.8, -0.3], 0.3)] },
  { id: 'hide-pot', name: 'clay pot on its side', size: 4.0, hollow: 'side', room: 0.65,
    note: 'Real: octopuses den in pots, and fishers catch them with clay pots.',
    build(kit) {
      toyPart(kit, new THREE.LatheGeometry(latheLine(POT_LINE), 28), '#b5653f', { turn: [Math.PI / 2, 0, 0] }, false, THREE.DoubleSide);
      toyPart(kit, new THREE.TorusGeometry(0.5, 0.06, 8, 32), '#8f4a2c', { at: [0, 0, 0.74] });
    },
    shell: [turned(POT_LINE, 0.09, { axis: 'z' })],
    mouth: [way([0, 0, 1.0], [0, 0, -0.3], 0.4)] },
  { id: 'hide-tube', name: 'hiding tube', size: 3.0, hollow: 'side', room: 0.42,
    note: 'Real: in tanks a crayfish wants a cave or tube of its own, and a mantis shrimp will take a tube.',
    build(kit) {
      toyPart(kit, new THREE.CylinderGeometry(0.45, 0.45, 3, 22, 1, true), '#8a6f5a', { turn: [0, 0, Math.PI / 2] }, false, THREE.DoubleSide);
      for (const end of [-1.5, 1.5]) toyPart(kit, new THREE.TorusGeometry(0.45, 0.06, 8, 28), '#6c5444', { at: [end, 0, 0], turn: [0, Math.PI / 2, 0] });
    },
    shell: [turned([[0.45, -1.5], [0.45, 1.5]], 0.1, { axis: 'x' })],
    mouth: [way([1.65, 0, 0], [0.7, 0, 0], 0.4), way([-1.65, 0, 0], [-0.7, 0, 0], 0.4)] },
  { id: 'hide-shell', name: 'big sea shell', size: 3.4, hollow: 'side', room: 0.75,
    note: 'Real: some octopuses den in big empty shells.',
    build(kit) {
      const lay = { turn: [0, 0, -Math.PI / 2] };
      toyPart(kit, new THREE.LatheGeometry(latheLine(WHORL), 26), '#e5c9a8', lay, false, THREE.DoubleSide);
      toyPart(kit, new THREE.LatheGeometry(latheLine(WHORL.map(([out, height]) => [out * 0.93, height])), 26), '#e8a9a0', lay, false, THREE.BackSide);
      for (const [out, height] of WHORL.slice(1)) {
        toyPart(kit, new THREE.TorusGeometry(out, 0.05, 8, 32), '#b88a66', { at: [height, 0, 0], turn: [0, Math.PI / 2, 0] });
        toyPart(kit, new THREE.ConeGeometry(out * 0.14, out * 0.4, 8), '#b88a66', { at: [height, out * 1.12, 0] });
      }
    },
    shell: [turned(WHORL, 0.09, { axis: 'x' })],
    mouth: [way([1.35, 0, 0], [0.1, 0, 0], 0.65)] },
  { id: 'hide-coconut', name: 'coconut with a doorway', size: 2.2, hollow: 'side', room: 0.55,
    note: 'Real: veined octopuses (another species) carry coconut shells to shelter in.',
    build(kit) {
      const cap = (radius) => new THREE.SphereGeometry(radius, 24, 10, 0, TAU, 0, Math.PI / 2);
      const wall = (radius) => new THREE.CylinderGeometry(radius, radius, 0.42, 30, 1, true, 0.6, TAU - 1.2);
      toyPart(kit, cap(0.72), '#6b4a2e', { at: [0, 0.2, 0] }, false, THREE.DoubleSide);
      toyPart(kit, cap(0.66), '#e8dcc4', { at: [0, 0.2, 0] }, false, THREE.BackSide);
      toyPart(kit, wall(0.72), '#6b4a2e', {}, false, THREE.DoubleSide);
      toyPart(kit, wall(0.66), '#e8dcc4', {}, false, THREE.BackSide);
    },
    shell: [turned(domeLine, 0.09), ...Array.from({ length: 12 }, (unused, index) => {
      const angle = 0.75 + index / 11 * (TAU - 1.5);
      return bead([Math.sin(angle) * 0.69, 0, Math.cos(angle) * 0.69], 0.2);
    })],
    mouth: [way([0, 0, 1.0], [0, 0.05, -0.1], 0.38)] },
  { id: 'hide-root', name: 'driftwood root', size: 5.0, hollow: 'side', room: 0.5,
    note: `${GUESS}cover to creep under.`,
    build(kit) { ROOT.forEach((part, place) => limb(kit, part.points, part.radius, place % 2 ? '#7a5a3a' : '#6e5034')); },
    shell: ROOT.flatMap((part) => beadsAlong(part.points, part.radius, part.beads)),
    mouth: [way([-0.4, 0.35, 1.6], [-0.4, 0.35, -0.2], 0.4)] },
];
TOYS.push(...HIDES.map((hide) => Object.assign(hide, { float: 'sink', heavy: true, hide: true })));

// ---- turning ----
// Turned about the upright the way anything is turned by hand (28_physics.js),
// so that what you see, the solid other things rest on and the outline animals
// feel (`entry.turn`) go round together. The angle is kept in how the hide lies,
// and so is saved with it.
function turnHide(model, angle) {
  world.physics.rotate(model.entry, new THREE.Quaternion().setFromAxisAngle(AXIS_UP, angle));
}

let lastHide = null;                // the one the "Turn it" button turns
const plainAddToy = things.addToy.bind(things);
things.addToy = (id, kept) => {
  const model = plainAddToy(id, kept);   // the toy limit is not for what was in the tank already
  if (model?.toy.hide) lastHide = model;
  return model;
};

holder.addEventListener('pointerdown', (event) => {
  if (event.target !== canvas) return;
  const thing = under(event).rock?.thing;
  if (thing?.toy?.hide) lastHide = thing;
}, { capture: true });
holder.addEventListener('wheel', (event) => {
  const model = press?.plane && press.found.rock?.thing;
  if (!event.shiftKey || !model?.toy?.hide) return;
  event.preventDefault();
  event.stopPropagation();          // not a change of size
  press.dragging = true;
  turnHide(model, Math.sign(event.deltaY || event.deltaX) * Math.PI / 24);
}, { capture: true, passive: false });

// ---- the panel ----
{
  const list = make('select', { id: 'hideKind' });
  list.setAttribute('aria-label', 'Hide');
  list.append(...HIDES.map((hide) => make('option', { value: hide.id, textContent: hide.name[0].toUpperCase() + hide.name.slice(1) })));
  const drop = make('button', { type: 'button', id: 'dropHide', textContent: 'Drop it in' });
  drop.addEventListener('click', () => dropToy(list.value));
  const turn = make('button', { type: 'button', id: 'turnHide', textContent: 'Turn it' });
  turn.title = 'Turns the hide you last dropped in or touched';
  turn.addEventListener('click', () => { if (things.models.includes(lastHide)) turnHide(lastHide, Math.PI / 8); });
  const row = make('div', { className: 'row' });
  row.style.marginTop = '6px';
  row.append(drop, turn);
  document.getElementById('playToy').closest('.row').after(make('h2', { textContent: 'Hides' }), list, row,
    make('div', { className: 'small', textContent: 'Drag to move. While holding one, Shift and the wheel turns it.' }));
}

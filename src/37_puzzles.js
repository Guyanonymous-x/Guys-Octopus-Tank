// Stones it can carry, puzzles with food shut inside, and turning your own model
// into a food box. A "box" is anything with something shut in it: `model.box` says
// how it opens, how far it has got and what is inside.

const STONE_COLOURS = ['#8a8178', '#6f7886', '#94877a', '#7b6f66', '#a09384'];
const STONE = {
  id: 'pebble', name: 'stone', float: 'sink', size: 1.6, stone: true, heavy: true,
  note: 'In this app loose stones can be carried, and built into a wall round its den.',
  build(kit) { toyPart(kit, slabGeometry(0.6), this.color, { size: [1.25, 0.7, 0.95] }); },
};

// A clear part with no dark back-face shell, so you can see what is inside.
function glassPart(kit, geometry, color, place = {}, side = THREE.DoubleSide) {
  const material = makeFlatMaterial(color, { alpha: 0.34, caustics: 0.3, side });
  return foodPart(kit.group, geometry, material, null, place);
}

function jarBody(kit) {
  glassPart(kit, new THREE.CylinderGeometry(0.52, 0.52, 1.1, 22), '#d8f4f0');
  for (const height of [-0.55, 0.52]) toyPart(kit, new THREE.TorusGeometry(0.52, 0.035, 8, 32), '#7fb7b2', { at: [0, height, 0], turn: [Math.PI / 2, 0, 0] });
  const lid = new THREE.Group();
  lid.position.set(0, 0.66, 0);
  const inner = { group: lid, paint: kit.paint, outline: kit.outline };
  toyPart(inner, new THREE.CylinderGeometry(0.56, 0.56, 0.2, 22), '#c0392b');
  for (let ridge = 0; ridge < 6; ridge++) {
    const angle = ridge / 6 * TAU;
    toyPart(inner, new THREE.BoxGeometry(0.09, 0.22, 0.09), '#f2c12e', { at: [Math.cos(angle) * 0.55, 0, Math.sin(angle) * 0.55] });
  }
  toyPart(inner, new THREE.BoxGeometry(0.62, 0.05, 0.12), '#f2c12e', { at: [0, 0.12, 0] }, false);
  kit.group.add(lid);
  Object.assign(kit.group.userData, { lid, lidY: 0.66, floorY: -0.45, inside: [0, -0.2, 0] });
}

// Ready-made puzzles. `how` is the way it opens, `seconds` how long a first try
// at the working part takes, `shrink` how much the creature is made smaller to fit.
const PUZZLES = [
  { id: 'jar', name: 'crab jar', float: 'sink', size: 2.7, heavy: true, puzzle: true, how: 'unscrew', food: 'crab', shrink: 0.85, seconds: 14,
    note: 'A screw-lid jar with a creature inside.', build: jarBody },
  { id: 'latch', name: 'latch box', float: 'sink', size: 2.7, heavy: true, puzzle: true, how: 'latch', food: 'shrimp', shrink: 1, seconds: 12,
    note: 'A box with a sliding bar holding its lid shut.',
    build(kit) {
      glassPart(kit, new THREE.BoxGeometry(1.4, 0.7, 1.0), '#dcd6f7');
      for (const height of [-0.35, 0.35]) {
        for (const across of [-0.5, 0.5]) toyPart(kit, new THREE.BoxGeometry(1.46, 0.07, 0.07), '#7a68b8', { at: [0, height, across] });
        for (const along of [-0.7, 0.7]) toyPart(kit, new THREE.BoxGeometry(0.07, 0.07, 1.0), '#7a68b8', { at: [along, height, 0] });
      }
      const hinge = new THREE.Group();
      hinge.position.set(0, 0.38, -0.52);
      const inner = { group: hinge, paint: kit.paint, outline: kit.outline };
      toyPart(inner, new THREE.BoxGeometry(1.48, 0.12, 1.08), '#9b7fd4', { at: [0, 0.07, 0.52] });
      kit.group.add(hinge);
      const bar = new THREE.Group();
      bar.position.set(0, 0.55, 0.42);
      const rod = { group: bar, paint: kit.paint, outline: kit.outline };
      toyPart(rod, new THREE.CylinderGeometry(0.07, 0.07, 1.0, 10), '#f2c12e', { turn: [0, 0, Math.PI / 2] });
      toyPart(rod, new THREE.SphereGeometry(0.13, 12, 10), '#e4533f', { at: [0.5, 0, 0] });
      kit.group.add(bar);
      Object.assign(kit.group.userData, { hinge, bar, inside: [0, -0.08, 0] });
    } },
  { id: 'tube', name: 'corked tube', float: 'sink', size: 3.3, heavy: true, puzzle: true, how: 'cork', food: 'clam', shrink: 0.65, seconds: 11,
    note: 'A clear tube closed with a cork.',
    build(kit) {
      glassPart(kit, new THREE.CylinderGeometry(0.44, 0.44, 2.2, 20, 1, true), '#d8f4f0', { turn: [0, 0, Math.PI / 2] });
      toyPart(kit, new THREE.CircleGeometry(0.44, 20), '#5d8f8a', { at: [-1.1, 0, 0], turn: [0, -Math.PI / 2, 0] }, false, THREE.DoubleSide);
      for (const end of [-1.1, 1.1]) toyPart(kit, new THREE.TorusGeometry(0.44, 0.05, 8, 28), '#5d8f8a', { at: [end, 0, 0], turn: [0, Math.PI / 2, 0] });
      const cork = new THREE.Group();
      cork.position.set(1.2, 0, 0);
      const inner = { group: cork, paint: kit.paint, outline: kit.outline };
      toyPart(inner, new THREE.CylinderGeometry(0.46, 0.38, 0.4, 18), '#c79b62', { turn: [0, 0, -Math.PI / 2] });
      kit.group.add(cork);
      Object.assign(kit.group.userData, { cork, corkX: 1.2, floorY: -0.2, inside: [0.1, -0.15, 0] });
    } },
  { id: 'balljar', name: 'ball jar', float: 'sink', size: 2.5, heavy: true, puzzle: true, how: 'unscrew', holds: 'pingpong', seconds: 10,
    note: 'No food here: a jar with a ball in it, to work at and then play with.',
    build(kit) {
      jarBody(kit);
      const ball = toyPart(kit, new THREE.SphereGeometry(0.3, 18, 14), '#f6f3ea', { at: [0, -0.15, 0] });
      kit.group.userData.ball = ball;
    } },
];

// Which way your own model has to be opened goes by its shape.
function boxStyle(model) {
  const { x, y, z } = model.unit;              // its sides, the longest counted as 1
  if (y > 0.95 && Math.max(x, z) < 0.65) return 'tip';          // standing tall
  if (Math.min(x, z) < 0.42) return 'drag';    // long and thin
  if (y < 0.45) return 'lift';                 // flat
  if (Math.abs(x - z) < 0.2) return 'twist';   // about as wide one way as the other
  return 'pry';
}

// Shows a box opened this far (0 shut, 1 open).
function poseBox(model, amount) {
  const box = model.box;
  if (!box) return;
  const { lid, lidY, floorY, hinge, bar, cork, corkX, ball } = model.parts;
  if (ball) ball.visible = !!box.holds && !box.open;
  if (box.how === 'unscrew' && lid) {
    lid.position.set(box.open ? 1.15 : 0, box.open ? floorY : lidY + amount * 0.14, box.open ? 0.35 : 0);
    lid.rotation.set(box.open ? 0.25 : 0, amount * TAU * 2.5, 0);
  } else if (box.how === 'latch' && bar) {
    bar.position.x = Math.min(1, amount * 2) * 1.05;
    hinge.rotation.x = -Math.max(0, amount * 2 - 1) * 2;
  } else if (box.how === 'cork' && cork) {
    if (box.open) { cork.position.set(corkX + 0.55, floorY, 0.7); cork.rotation.set(0, Math.PI / 2, 0); }
    else { cork.position.set(corkX + amount * 0.3, 0, 0); cork.rotation.set(Math.sin(amount * 30) * 0.14, 0, 0); }
  }
}

// A gold ring floating over your own model, so you can see there is food in it.
function boxMarker(model) {
  if (model.marker || model.toy?.puzzle) return;
  model.marker = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.08, 8, 24), new THREE.MeshBasicMaterial({ color: '#ffd35a' }));
  model.marker.position.y = model.entry.radii.y + 0.45;
  model.group.add(model.marker);
}

Object.assign(Things.prototype, {
  addStone(x, z, size = 1.35 + Math.random() * 0.55) {
    const color = STONE_COLOURS[Math.floor(Math.random() * STONE_COLOURS.length)];
    const model = this.place({ ...STONE, size, color }, 'a stone');
    if (!model) return null;
    const center = model.entry.center;
    center.set(x, this.world.floorHeight(x, z) + 3 + Math.random() * 2, z);
    model.home.copy(center);
    model.turnY = Math.random() * TAU;
    model.draw();
    return model;
  },

  addPuzzle(id, alive = true, kept = false) {
    const puzzle = PUZZLES.find((entry) => entry.id === id);
    if (!puzzle) return null;
    const model = this.place(puzzle, `the ${puzzle.name}`, kept);
    if (!model) return null;
    const center = model.entry.center;
    center.set((Math.random() - 0.5) * 10, this.world.floorHeight(0, 2) + 6, 0.5 + Math.random() * 4);
    model.home.copy(center);
    this.shutIn(model, puzzle.food ?? 'crab', alive);
    model.draw();
    return model;
  },

  // Shuts a creature (or the puzzle's ball) inside a puzzle, toy or model.
  shutIn(model, kind, alive) {
    if (model.box?.food) this.removeFood(model.box.food);
    const box = { how: model.toy?.puzzle ? model.toy.how : boxStyle(model), holds: model.toy?.holds ?? null, progress: 0, open: false, food: null, ignoreUntil: 0 };
    model.box = box;
    if (!box.holds) {
      const food = this.addFood(kind, alive, model.entry.center.clone());
      food.boxed = model;
      food.group.visible = !!model.toy?.puzzle; // you can see into the ready-made ones
      box.food = food;
    }
    boxMarker(model);
    poseBox(model, 0);
    return box;
  },

  // The box is open: whatever was in it comes out beside it.
  openBox(model, toward) {
    const box = model.box;
    box.open = true;
    poseBox(model, 1);
    if (model.marker) { model.marker.removeFromParent(); model.marker = null; }
    const entry = model.entry;
    const out = toward.clone().sub(entry.center).setY(0).normalize();
    const spot = entry.center.clone().addScaledVector(out, reachAlong(entry, out) + 0.3);
    spot.y = this.world.floorHeight(spot.x, spot.z) + 0.5;
    const food = box.food;
    if (food) {
      food.boxed = null;
      food.group.visible = true;
      food.group.scale.setScalar(1);
      food.position.copy(spot);
      food.lastPosition.copy(spot);
      box.food = null;
      return food;
    }
    const ball = this.addToy(box.holds, true); // it was in the jar already
    if (ball) {
      ball.entry.center.copy(entry.center).y += tallOf(entry) + 0.4;
      ball.letGo();
    }
    return ball;
  },
});

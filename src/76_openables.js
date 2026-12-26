// Things with lids, hollow things, and what it does with them: taking lids off and
// putting them back, reaching inside, comparing two things, and making up games.
// Lines that start "In this app" say what the app invents or simplifies.
const vec = (values) => new THREE.Vector3(...values);

// ---- hollow shapes ----
// A hollow thing is a list of pieces in the model's own units. A "turned" piece
// is a line of [distance from an axis, height along it] points spun round that
// axis; a "slab" is a box. `lid` pieces are not there while the lid is off.
function turned(line, thick, { at = [0, 0, 0], axis = 'y', lid = false } = {}) {
  return { line, half: thick / 2, at: vec(at), axis, lid };
}
function slab(size, at, { lid = false } = {}) {
  const half = vec(size).multiplyScalar(0.5);
  return { min: vec(at).sub(half), max: vec(at).add(half), lid };
}
const bead = (at, radius) => turned([[0, 0]], radius * 2, { at });

const AXIS_ORDER = { x: ['x', 'y', 'z'], y: ['y', 'x', 'z'], z: ['z', 'x', 'y'] }; // along, across, across

// Each of these moves `point` out of a piece and returns how deep it was (0 = clear).
function pushFromTurned(point, radius, piece, normal) {
  const [along, first, second] = AXIS_ORDER[piece.axis];
  const height = point[along] - piece.at[along];
  const sideA = point[first] - piece.at[first];
  const sideB = point[second] - piece.at[second];
  const out = Math.hypot(sideA, sideB);
  const reach = piece.half + radius;
  let best = reach;
  let nearOut = 0;
  let nearHeight = 0;
  for (let index = 0; index < Math.max(1, piece.line.length - 1); index++) {
    const from = piece.line[index];
    const to = piece.line[index + 1] ?? from;
    const spanOut = to[0] - from[0];
    const spanUp = to[1] - from[1];
    const length = spanOut * spanOut + spanUp * spanUp;
    const part = length ? clamp(((out - from[0]) * spanOut + (height - from[1]) * spanUp) / length, 0, 1) : 0;
    const gap = Math.hypot(out - from[0] - spanOut * part, height - from[1] - spanUp * part);
    if (gap < best) { best = gap; nearOut = from[0] + spanOut * part; nearHeight = from[1] + spanUp * part; }
  }
  if (best >= reach) return 0;
  const faceOut = best > 1e-6 ? (out - nearOut) / best : 0;
  const faceHeight = best > 1e-6 ? (height - nearHeight) / best : 1;
  const newOut = Math.max(0, nearOut + faceOut * reach);
  const cosine = out > 1e-6 ? sideA / out : 1;
  const sine = out > 1e-6 ? sideB / out : 0;
  point[first] = piece.at[first] + cosine * newOut;
  point[second] = piece.at[second] + sine * newOut;
  point[along] = piece.at[along] + nearHeight + faceHeight * reach;
  normal[first] = cosine * faceOut;
  normal[second] = sine * faceOut;
  normal[along] = faceHeight;
  return reach - best;
}

const slabNear = new THREE.Vector3();
function pushFromSlab(point, radius, piece, normal) {
  slabNear.copy(point).clamp(piece.min, piece.max);
  const gap = slabNear.distanceTo(point);
  if (gap >= radius) return 0;
  if (gap > 1e-6) {
    normal.subVectors(point, slabNear).divideScalar(gap);
    point.copy(slabNear).addScaledVector(normal, radius);
    return radius - gap;
  }
  let least = Infinity; // right inside it: out through the nearest face
  let face = 'y';
  let way = 1;
  for (const axis of ['x', 'y', 'z']) {
    for (const [edge, sign] of [[piece.min[axis], -1], [piece.max[axis], 1]]) {
      const depth = Math.abs(point[axis] - edge);
      if (depth < least) { least = depth; face = axis; way = sign; }
    }
  }
  normal.set(0, 0, 0)[face] = way;
  point[face] = (way > 0 ? piece.max[face] : piece.min[face]) + way * radius;
  return least + radius;
}

// From the model's own units to the tank, and back.
function toWorld(thing, local, out = new THREE.Vector3()) {
  out.copy(local).sub(thing.middle).multiplyScalar(thing.size * thing.base);
  // A jointed thing bends: its way in goes with its middle piece.
  const link = thing.soft && thing.entry.links?.[Math.floor(thing.entry.links.length / 2)];
  return link ? out.applyQuaternion(link.turn).add(link.center)
    : out.applyQuaternion(thing.group.quaternion).add(thing.group.position);
}
function toLocal(thing, world, out = new THREE.Vector3()) {
  return out.copy(world).sub(thing.group.position).applyQuaternion(thing.inverse)
    .divideScalar(thing.size * thing.base).add(thing.middle);
}

// World.collide calls this for anything with a `shell`, instead of its rounded shape.
const shellPoint = new THREE.Vector3();
const shellNormal = new THREE.Vector3();
const shellFace = new THREE.Vector3();
function shellCollide(rock, point, radius, contact) {
  const thing = rock.thing;
  const far = thing.size * 0.9 + radius;
  if (point.distanceToSquared(rock.center) > far * far) return false;
  const small = radius / (thing.size * thing.base);
  toLocal(thing, point, shellPoint);
  let depth = 0;
  for (const piece of thing.shell) {
    if (piece.lid && thing.lidOpen) continue;
    const pushed = piece.line ? pushFromTurned(shellPoint, small, piece, shellNormal) : pushFromSlab(shellPoint, small, piece, shellNormal);
    if (pushed > depth) { depth = pushed; shellFace.copy(shellNormal); }
  }
  if (depth <= 0) return false;
  toWorld(thing, shellPoint, point);
  if (contact) {
    contact.hard = true;
    contact.solid = rock;
    contact.depth = depth * thing.size * thing.base;
    contact.normal.copy(shellFace).applyQuaternion(thing.group.quaternion).normalize();
  }
  return true;
}

Object.defineProperties(Model.prototype, {
  shell: { get() { return this.toy?.shell; } },
  lidOpen: { get() { return !!this.lidOff || !!this.box?.open; } },
  middle: { get() { return (this.middlePoint ??= this.fitted.children[0].position.clone().negate()); } },
  inverse: { get() { return (this.inverseTurn ??= new THREE.Quaternion()); } },
});

const plainModelDraw = Model.prototype.draw;
Model.prototype.draw = function () {
  plainModelDraw.call(this);
  if (this.shell) this.inverse.copy(this.group.quaternion).invert();
};

// A small thing put inside another stays with it until taken out or tipped out.
function stow(thing, holder, local) {
  thing.stowedIn = holder;
  thing.stowSpot = local.clone();
  thing.velocity.set(0, 0, 0);
  thing.falling = false;
}

const FLIPPED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
const plainModelUpdate = Model.prototype.update;
Model.prototype.update = function (dt, octopus) {
  const holder = this.stowedIn;
  if (holder) {
    const gone = !this.world.rocks.includes(holder.entry);
    const tipped = !holder.covering && new THREE.Vector3(0, 1, 0).applyQuaternion(holder.group.quaternion).y < 0.25;
    if (!gone && !tipped && !this.carried && !this.dragged) {
      toWorld(holder, this.stowSpot, this.entry.center);
      this.draw();
      return;
    }
    this.stowedIn = null;
    if (!this.carried && !this.dragged) {             // it rolls out beside it
      const out = this.entry.center.clone().sub(holder.entry.center).setY(0);
      if (out.lengthSq() < 0.01) out.set(0, 0, 1);
      out.normalize();
      this.entry.center.addScaledVector(out, reachAlong(holder.entry, out) + widthOf(this.entry));
      this.falling = true;
    }
  }
  plainModelUpdate.call(this, dt, octopus);
  if (this.covering) this.tumble.copy(this.turnFor(FLIPPED)); // turned over something, and left there
  if (this.box?.how === 'lidpot' && !this.box.open) poseLid(this, this.box.progress);
  if (this.steadyFor > 0) { this.steadyFor -= dt; this.velocity.multiplyScalar(Math.exp(-6 * dt)); }
  if (this.shell) this.draw();
};

// While it works at something it holds it steady, so its own arms do not shove it away.
const steady = (thing) => { thing.steadyFor = 0.25; };
const plainNudge = Model.prototype.nudge;
Model.prototype.nudge = function (push) { if (!this.stowedIn && !(this.steadyFor > 0)) plainNudge.call(this, push); };

// ---- lids ----
// A lid is built round its own middle, so the same parts serve on and off.
const LIDS = {
  pill: { name: 'pill bottle cap', y: 0.49, width: 0.5, seconds: 4, screw: true,
    build(kit) { toyPart(kit, new THREE.CylinderGeometry(0.25, 0.25, 0.18, 16), '#f8f8f4'); } },
  halfbottle: { name: 'bottle cap', y: 1.0, width: 0.32, seconds: 4, screw: true,
    build(kit) { toyPart(kit, new THREE.CylinderGeometry(0.17, 0.17, 0.16, 14), '#2e6fb5'); } },
  jar: { name: 'jar lid', y: 0.52, width: 1.0, seconds: 5, screw: true,
    build(kit) {
      toyPart(kit, new THREE.CylinderGeometry(0.48, 0.48, 0.14, 22), '#c0392b');
      for (let ridge = 0; ridge < 6; ridge++) {
        const angle = ridge / 6 * TAU;
        toyPart(kit, new THREE.BoxGeometry(0.08, 0.16, 0.08), '#f2c12e', { at: [Math.cos(angle) * 0.47, 0, Math.sin(angle) * 0.47] });
      }
      toyPart(kit, new THREE.BoxGeometry(0.52, 0.04, 0.1), '#f2c12e', { at: [0, 0.09, 0] }, false);
    } },
  pot: { name: 'pot lid', y: 0.8, width: 1.1, seconds: 3, screw: false,
    build(kit) {
      toyPart(kit, new THREE.CylinderGeometry(0.47, 0.55, 0.1, 24), '#c2744c');
      toyPart(kit, new THREE.SphereGeometry(0.12, 12, 10), '#8f4a2c', { at: [0, 0.12, 0] });
    } },
};

function fitLid(kit, lid) {
  const group = new THREE.Group();
  group.position.y = lid.y;
  lid.build({ group, paint: kit.paint, outline: kit.outline });
  kit.group.add(group);
  Object.assign(kit.group.userData, { lid: group, lidY: lid.y });
}

// Turned this far on its way off (0 on, 1 free).
function poseLid(thing, amount) {
  const lid = thing.parts.lid;
  lid.position.set(0, thing.toy.lid.y + amount * 0.14, 0);
  lid.rotation.set(0, thing.toy.lid.screw ? amount * TAU * 2.5 : 0, 0);
}
const lidSpot = (thing) => toWorld(thing, thing.parts.lid.position);

Object.assign(Things.prototype, {
  // The lid comes off as a thing of its own, to carry about and put back.
  takeLid(holder, at) {
    const lid = holder.toy.lid;
    const size = Math.max(0.4, lid.width * holder.size * holder.base);
    const model = this.place({ id: `${holder.toy.id}-lid`, name: lid.name, float: 'sink', size, isLid: true,
      note: 'In this app a lid can be carried about and put back on.', build: lid.build }, `the ${lid.name}`);
    model.entry.center.copy(at);
    model.home.copy(at);
    model.lidOf = holder;
    model.draw();
    holder.lidOff = model;
    holder.parts.lid.visible = false;
    return model;
  },

  seatLid(holder) {
    const lid = holder.lidOff;
    if (lid && this.world.rocks.includes(lid.entry)) this.removeSolid(lid.entry);
    holder.lidOff = null;
    holder.parts.lid.visible = true;
    poseLid(holder, 0);
  },
});

// By your hand: the lid off, or back on.
Things.prototype.toggleLid = function (model) {
  if (!model.toy?.lid || model.toy.puzzle || model.box) return false;
  if (model.lidOff) { this.seatLid(model); return true; }
  const at = toWorld(model, model.parts.lid.position);
  const lid = this.takeLid(model, at.setY(at.y + 0.5).add(new THREE.Vector3(0, 0, 0.5)));
  lid.falling = true;
  return true;
};
// A loose lid let go over its own jar or bottle goes back on.
Things.prototype.seatIfOver = function (lid) {
  const holder = lid.lidOf;
  if (!holder || holder.lidOff !== lid || !this.world.rocks.includes(holder.entry)) return false;
  const seat = toWorld(holder, holder.parts.lid.position);
  const flat = Math.hypot(lid.entry.center.x - seat.x, lid.entry.center.z - seat.z);
  if (flat > 0.35 + holder.entry.radii.x * 0.4 || Math.abs(lid.entry.center.y - seat.y) > 2.5) return false;
  this.seatLid(holder);
  return true;
};

// Food hidden in a lidded toy is got at by unscrewing it, and the lid ends up loose.
const plainShutIn = Things.prototype.shutIn;
Things.prototype.shutIn = function (model, kind, alive) {
  const lidded = model.toy?.lid && !model.toy.puzzle;
  if (lidded && model.lidOff) this.seatLid(model);
  const box = plainShutIn.call(this, model, kind, alive);
  if (lidded) { box.how = model.toy.lid.screw ? 'unscrew' : 'lidpot'; model.parts.floorY = -0.45; poseBox(model, 0); }
  return box;
};
PUZZLE_WORDS.lidpot = [['Pulling at the side of it: no way in there', 'Rocking it: the lid stays on'], 'Working the lid off'];
const plainOpenBox = Things.prototype.openBox;
Things.prototype.openBox = function (model, toward) {
  const got = plainOpenBox.call(this, model, toward);
  if (model.toy?.lid && !model.toy.puzzle) {
    model.box = null;
    const lid = this.takeLid(model, lidSpot(model));
    // Down beside it, not back on top.
    const side = model.entry.center.clone().sub(toward).setY(0).normalize().applyAxisAngle(AXIS_UP, Math.PI / 2);
    lid.entry.center.copy(model.entry.center).addScaledVector(side, reachAlong(model.entry, side) + lid.entry.radii.x + 0.3).setY(model.entry.center.y + 0.6);
    lid.home.copy(lid.entry.center);
    lid.draw();
  }
  return got;
};

// ---- the built-in things, made hollow ----
const openTube = (radius, height) => new THREE.CylinderGeometry(radius, radius, height, 24, 1, true);
const hoop = (kit, radius, height, color, thick = 0.035) => toyPart(kit, new THREE.TorusGeometry(radius, thick, 8, 32), color,
  { at: [0, height, 0], turn: [Math.PI / 2, 0, 0] });
const floorDisc = (kit, radius, height, color) => glassPart(kit, new THREE.CircleGeometry(radius, 24), color,
  { at: [0, height, 0], turn: [-Math.PI / 2, 0, 0] });
const toyCalled = (id) => TOYS.find((toy) => toy.id === id);
// `mouth`: each way in, with a point just outside it, one deep inside, and its width.
const way = (at, deep, radius) => ({ at: vec(at), deep: vec(deep), radius });

Object.assign(toyCalled('pill'), {
  size: 1.4, hollow: 'up', lid: LIDS.pill,
  build(kit) {
    glassPart(kit, openTube(0.22, 0.8), '#f09a3c');
    floorDisc(kit, 0.22, -0.4, '#d9822b');
    toyPart(kit, openTube(0.228, 0.36), '#f4efe2', {}, false, THREE.DoubleSide);
    hoop(kit, 0.22, 0.4, '#b8661c', 0.02);
    fitLid(kit, this.lid);
  },
  shell: [turned([[0, -0.4], [0.22, -0.4], [0.22, 0.4]], 0.05), turned([[0, 0.49], [0.25, 0.49]], 0.18, { lid: true })],
  mouth: [way([0, 0.45, 0], [0, -0.2, 0], 0.2)],
});

Object.assign(toyCalled('halfbottle'), {
  hollow: 'up', lid: LIDS.halfbottle,
  build(kit) {
    glassPart(kit, openTube(0.36, 1.2), '#a9ded6');
    floorDisc(kit, 0.36, -0.6, '#a9ded6');
    glassPart(kit, openTube(0.355, 0.55), '#3f8fb0', { at: [0, -0.3, 0] });
    glassPart(kit, new THREE.CylinderGeometry(0.14, 0.36, 0.34, 20, 1, true), '#a9ded6', { at: [0, 0.76, 0] });
    hoop(kit, 0.14, 0.93, '#6aa8a0', 0.025);
    fitLid(kit, this.lid);
  },
  shell: [turned([[0, -0.6], [0.36, -0.6], [0.36, 0.6], [0.14, 0.93]], 0.06), turned([[0, 1.0], [0.16, 1.0]], 0.16, { lid: true })],
  mouth: [way([0, 0.96, 0], [0, 0.4, 0], 0.12)],
});

Object.assign(toyCalled('jar'), {
  size: 2.3, hollow: 'up', lid: LIDS.jar,
  build(kit) {
    glassPart(kit, openTube(0.45, 0.9), '#d8f4f0');
    floorDisc(kit, 0.45, -0.45, '#bfe3e0');
    for (const height of [-0.45, 0.45]) hoop(kit, 0.45, height, '#7fb7b2');
    fitLid(kit, this.lid);
  },
  shell: [turned([[0, -0.45], [0.45, -0.45], [0.45, 0.45]], 0.07), turned([[0, 0.52], [0.48, 0.52]], 0.14, { lid: true })],
  mouth: [way([0, 0.5, 0], [0, -0.25, 0], 0.42)],
});

const POT_LINE = [[0.01, -0.7], [0.45, -0.68], [0.72, -0.3], [0.74, 0.15], [0.52, 0.52], [0.4, 0.62], [0.5, 0.74]];
Object.assign(toyCalled('pot'), {
  size: 2.6, lid: LIDS.pot,
  build(kit) {
    const line = POT_LINE.map(([x, y]) => new THREE.Vector2(x, y));
    toyPart(kit, new THREE.LatheGeometry(line, 28), '#b5653f', {}, false, THREE.DoubleSide);
    hoop(kit, 0.5, 0.74, '#8f4a2c', 0.06);
    fitLid(kit, this.lid);
  },
  shell: [turned(POT_LINE, 0.09), turned([[0, 0.8], [0.54, 0.8]], 0.1, { lid: true })],
  mouth: [way([0, 0.82, 0], [0, -0.3, 0], 0.4)],
});

Object.assign(toyCalled('coconut'), {
  shell: [turned(Array.from({ length: 7 }, (unused, index) => {
    const angle = -Math.PI / 2 + index / 6 * (Math.PI / 2);
    return [Math.cos(angle) * 0.715, Math.sin(angle) * 0.715];
  }), 0.09)],
  mouth: [way([0, 0.1, 0], [0, -0.45, 0], 0.66)],
});

Object.assign(toyCalled('pipe'), {
  shell: [turned([[0.55, -1.2], [0.55, 1.2]], 0.1, { axis: 'x' })],
  mouth: [way([1.3, 0, 0], [0.5, 0, 0], 0.5), way([-1.3, 0, 0], [-0.5, 0, 0], 0.5)],
});

Object.assign(toyCalled('ring'), {
  size: 1.9,
  shell: [turned([[0.55, 0]], 0.28)],
  mouth: [way([0, 0.3, 0], [0, -0.35, 0], 0.4)],
});

// The chain is five jointed links (36_toys.js), so the links themselves are its
// walls. An arm tip can still be threaded through the middle ring.
Object.assign(toyCalled('chain'), {
  hollow: 'side',
  mouth: [way([0, 0, 0.3], [0, 0, -0.25], 0.2)],
});

// The snail shell gets an open mouth to push an arm tip into.
const SNAIL_WHORL = Array.from({ length: 14 }, (unused, place) => {
  const angle = place * 0.62;
  const out = 0.05 + place * 0.027;
  return { at: [Math.cos(angle) * out, Math.sin(angle) * out, place * 0.012], size: 0.07 + place * 0.026 };
});
const SNAIL_LIP = [-0.45, SNAIL_WHORL[13].at[1], SNAIL_WHORL[13].at[2]];
Object.assign(toyCalled('snail'), {
  size: 1.8, hollow: 'side',
  build(kit) {
    SNAIL_WHORL.forEach((bit, place) => toyPart(kit, new THREE.SphereGeometry(bit.size, 14, 10), place % 2 ? '#c9a77c' : '#b08a62', { at: bit.at }));
    const flare = [new THREE.Vector2(0.27, 0), new THREE.Vector2(0.3, 0.2), new THREE.Vector2(0.4, 0.45)];
    toyPart(kit, new THREE.LatheGeometry(flare, 22), '#d9bd92', { at: SNAIL_LIP, turn: [0, 0, Math.PI / 2] }, false, THREE.DoubleSide);
    toyPart(kit, new THREE.CircleGeometry(0.26, 18), '#4a3220', { at: [SNAIL_LIP[0] - 0.04, SNAIL_LIP[1], SNAIL_LIP[2]], turn: [0, -Math.PI / 2, 0] }, false);
  },
  shell: [...SNAIL_WHORL.slice(4).map((bit) => bead(bit.at, bit.size)),
    turned([[0.28, 0], [0.4, -0.45]], 0.07, { at: SNAIL_LIP, axis: 'x' })],
  mouth: [way([SNAIL_LIP[0] - 0.55, SNAIL_LIP[1], SNAIL_LIP[2]], [SNAIL_LIP[0] - 0.1, SNAIL_LIP[1], SNAIL_LIP[2]], 0.3)],
});

// The puzzles: the same lids and catches, now with real walls.
function hollowJarBody(kit) {
  glassPart(kit, openTube(0.52, 1.1), '#d8f4f0');
  floorDisc(kit, 0.52, -0.55, '#d8f4f0');
  for (const height of [-0.55, 0.55]) hoop(kit, 0.52, height, '#7fb7b2');
  fitLid(kit, { ...LIDS.jar, y: 0.66, build: (inner) => {
    inner.group.scale.set(1.15, 1.4, 1.15);
    LIDS.jar.build(inner);
  } });
  Object.assign(kit.group.userData, { floorY: -0.45, inside: [0, -0.2, 0] });
}
const puzzleCalled = (id) => PUZZLES.find((puzzle) => puzzle.id === id);
const JAR_SHELL = [turned([[0, -0.55], [0.52, -0.55], [0.52, 0.55]], 0.07), turned([[0, 0.66], [0.56, 0.66]], 0.2, { lid: true })];
const JAR_MOUTH = [way([0, 0.62, 0], [0, -0.3, 0], 0.48)];
Object.assign(puzzleCalled('jar'), { hollow: 'up', build: hollowJarBody, shell: JAR_SHELL, mouth: JAR_MOUTH });
Object.assign(puzzleCalled('balljar'), {
  hollow: 'up', shell: JAR_SHELL, mouth: JAR_MOUTH,
  build(kit) {
    hollowJarBody(kit);
    kit.group.userData.ball = toyPart(kit, new THREE.SphereGeometry(0.3, 18, 14), '#f6f3ea', { at: [0, -0.2, 0] });
  },
});
Object.assign(puzzleCalled('latch'), {
  hollow: 'up',
  shell: [slab([1.4, 0.07, 1.0], [0, -0.35, 0]), slab([0.07, 0.7, 1.0], [-0.7, 0, 0]), slab([0.07, 0.7, 1.0], [0.7, 0, 0]),
    slab([1.4, 0.7, 0.07], [0, 0, -0.5]), slab([1.4, 0.7, 0.07], [0, 0, 0.5]), slab([1.48, 0.12, 1.08], [0, 0.45, 0], { lid: true })],
  mouth: [way([0, 0.5, 0], [0, -0.15, 0], 0.45)],
});
Object.assign(puzzleCalled('tube'), {
  hollow: 'side',
  shell: [turned([[0.44, -1.1], [0.44, 1.1]], 0.07, { axis: 'x' }), turned([[0, -1.1], [0.44, -1.1]], 0.07, { axis: 'x' }),
    turned([[0, 1.2], [0.44, 1.2]], 0.3, { axis: 'x', lid: true })],
  mouth: [way([1.25, 0, 0], [0.2, 0, 0], 0.4)],
});

// ---- what kind of thing is it ----
const lidOn = (entry) => !!entry.thing.toy?.lid && !entry.thing.toy.puzzle && !entry.thing.lidOff && !entry.thing.box;
// Nothing gets into a mouth that is pressed down on the sand.
const canReachInto = (thing) => !!thing.toy?.mouth && !(thing.toy.lid && !thing.toy.puzzle && !thing.lidOpen) && !(thing.box && !thing.box.open)
  && thing.toy.mouth.some((mouth) => mouthFaces(thing, mouth) > -0.7);
// Which way a way in faces, as the thing lies now (1 straight up, -1 into the sand).
const mouthFaces = (thing, mouth) => toWorld(thing, mouth.at).sub(toWorld(thing, mouth.deep)).normalize().y;
const opensUp = (thing) => canReachInto(thing) && !thing.soft && mouthFaces(thing, thing.toy.mouth[0]) > 0.75;
const lidLoose = (entry) => !!entry.thing.lidOff && entry.thing.world.rocks.includes(entry.thing.lidOff.entry);
const sunk = (entry) => entry.thing.buoyancy === 'sink';
const smallLoose = (entry) => entry.thing.size3 < 0.62 && !entry.thing.box && !entry.thing.stowedIn && !entry.thing.toy?.isLid;
const mouthWidth = (thing) => thing.toy.mouth[0].radius * thing.size * thing.base;
const plainName = (entry) => entry.name.replace(/^the /, '');

// ---- arms ----
// Where a reaching arm should head: over the opening first, then down inside.
const wayOut = new THREE.Vector3();
const wayDeep = new THREE.Vector3();
function guideIn(arm, thing, mouth, out) {
  const opening = toWorld(thing, mouth.at, out);
  const deep = toWorld(thing, mouth.deep, wayDeep);
  wayOut.subVectors(opening, deep);
  const length = wayOut.length();
  wayOut.divideScalar(length || 1);
  const tip = arm.nodes[arm.segments];
  const rel = tip.clone().sub(deep);
  const along = rel.dot(wayOut);
  const off = rel.addScaledVector(wayOut, -along).length();
  if (off < mouth.radius * thing.size * thing.base * 1.15 && along < length + 0.6) return out.copy(deep);
  if (Math.abs(wayOut.y) < 0.5) out.y += 0.25; // a tip coming in from the side sags a little
  return out.addScaledVector(wayOut, 0.45);
}

// Where it stands to reach in. A side-on opening (pipe, snail shell) needs it close
// beside the thing, not off one end.
function reachSpot(brain, entry) {
  const thing = entry.thing;
  if (opensUp(thing)) return standBeside(brain.world, brain.octopus, entry, 1.4);
  const mouth = thing.toy.mouth[0];
  const axis = toWorld(thing, mouth.at).sub(toWorld(thing, mouth.deep)).setY(0).normalize();
  if (axis.lengthSq() < 0.5) axis.set(1, 0, 0);   // the way in faces up or down: any side will do
  const side = new THREE.Vector3(axis.z, 0, -axis.x);
  if (side.dot(brain.octopus.position.clone().sub(entry.center)) < 0) side.negate();
  const spot = entry.center.clone().addScaledVector(side, reachAlong(entry, side) + 0.9);
  if (thing.toy.mouth.length === 1) spot.addScaledVector(axis, reachAlong(entry, axis));
  spot.x = clamp(spot.x, -TANK.width / 2 + 2.6, TANK.width / 2 - 2.6);
  spot.z = clamp(spot.z, -TANK.depth / 2 + 2.6, TANK.depth / 2 - 2.6);
  spot.y = brain.world.floorHeight(spot.x, spot.z);
  return spot;
}
// True once it is standing there.
function goReach(brain, entry, plan) {
  const octopus = brain.octopus;
  if (opensUp(entry.thing)) return approach(brain, entry, plan);
  const spot = (plan.stand ??= reachSpot(brain, entry));
  if ((flatGap(spot, octopus.position) < 1.1 || plan.clock > 22) && octopus.mode !== 'land' && octopus.mode !== 'swim') {
    octopus.settle();
    return true;
  }
  goTo(brain, spot);
  return false;
}

const plainRubSpot = OctopusArm.prototype.rubSpot;
OctopusArm.prototype.rubSpot = function (rock, time, out) {
  const thing = rock.thing;
  if (this.through === rock && thing?.toy?.mouth && canReachInto(thing)) {
    const mouths = thing.toy.mouth;
    return guideIn(this, thing, mouths[this.index % mouths.length], out);
  }
  return plainRubSpot.call(this, rock, time, out);
};

function reachIn(octopus, thing, mouth) {
  const opening = toWorld(thing, mouth.at);
  const [arm] = octopus.nearestArms(opening, 3).filter((limb) => limb.activity !== 'thread');
  if (arm) arm.start('thread', { target: opening, situation: 'cautious' });
  return arm ? { arm, mouth } : null;
}
function guideArms(reaching, thing) {
  steady(thing);
  for (const { arm, mouth } of reaching) if (arm.activity === 'thread') guideIn(arm, thing, mouth, arm.target);
}
function restArms(reaching = []) {
  for (const item of reaching) if (item && item.arm.activity === 'thread') item.arm.start('rest');
}

// One arm takes hold of a spot (a lid); move `point` and the arm goes with it.
function holdOn(arm, point) {
  if (!arm) return;
  arm.aim.copy(point);
  arm.gripIndex = Math.round(clamp(arm.nodes[0].distanceTo(point) / arm.segment + 1, 5, arm.segments - 3));
  arm.tipAway.copy(point).sub(arm.nodes[0]).setY(0).normalize().setY(0.6).normalize();
}
function takeHold(octopus, point) {
  const [arm] = octopus.nearestArms(point, 1);
  if (arm) { arm.start('grip', { situation: 'carry' }); holdOn(arm, point); }
  return arm;
}
function letGoArm(arm) { if (arm?.activity === 'grip') arm.start('rest'); }

// ---- getting there ----
// True once it is beside a thing: it walks to one on the sand, jets up to one above.
function approach(brain, entry, plan) {
  const octopus = brain.octopus;
  if (!sunk(entry)) {
    plan.side ??= new THREE.Vector3(octopus.position.x - entry.center.x, 0, octopus.position.z - entry.center.z + 0.01).normalize();
    const spot = entry.center.clone().addScaledVector(plan.side, 1.6);
    const sand = brain.world.surfaceHeight(spot.x, spot.z);
    spot.y = clamp(entry.center.y - 1.8, sand + 1.2, TANK.height - 2.3);
    octopus.hoverAt(spot);
    const gap = octopus.position.distanceTo(entry.center);
    return gap < 3.6 || (plan.clock > 9 && gap < 6);
  }
  if (flatGap(entry.center, octopus.position) < widthOf(entry) + 2.8 && octopus.mode !== 'land' && octopus.mode !== 'swim') {
    octopus.settle();
    return true;
  }
  if (!entry.thing.falling) goTo(brain, standBeside(brain.world, octopus, entry, 1.6));
  return false;
}

// Gets hold of a thing, bringing a floating one down. True once it has it low down.
function fetchThing(brain, entry, plan, dt) {
  const octopus = brain.octopus;
  if (octopus.grasped?.entry !== entry) {
    if (approach(brain, entry, plan)) { octopus.grasp(entry, 2); plan.lowered = 0; }
    return false;
  }
  plan.lowered += dt;
  if (sunk(entry)) {
    octopus.holdAt(carryPoint(brain.world, octopus, entry, 0.8), dt, 7);
    return plan.lowered > 1.2;
  }
  const ground = brain.world.floorHeight(octopus.position.x, octopus.position.z);
  octopus.hoverAt(new THREE.Vector3(octopus.position.x, ground + 1.3, octopus.position.z));
  octopus.holdAt(inFront(octopus, entry, 0.1, 1), dt, 5);
  if ((octopus.position.y - ground < 2.2 && entry.center.y - ground < 4) || plan.lowered > 9) { octopus.settle(); return true; }
  return false;
}

// Stands a little taller beside a thing, to get an arm over its rim.
function lookIn(brain, thing) {
  const octopus = brain.octopus;
  const opening = toWorld(thing, thing.toy.mouth[0].at);
  const sand = brain.world.floorHeight(octopus.position.x, octopus.position.z);
  octopus.raise = clamp(opening.y - sand - 0.7, 0, 1.8);
  octopus.openFront = 0.5;
  octopus.faceOn = true;
}

const stepper = (plan) => (stage) => { plan.stage = stage; plan.clock = 0; };

Object.assign(WHY, {
  lid: 'In this app it grips a lid with its suckers and works it off.',
  lidBack: 'In this app it brings the lid back and puts it on again.',
  peek: 'In this app it reaches into hollow things to feel what is in there.',
  compare: 'In this app it goes from one thing to the other to tell them apart.',
  invent: 'In this app it makes up games of its own out of what is in the tank.',
});

Object.assign(BEHAVIOURS, {
  // Feel round a lid, grip it, twist or lift it off, set it down, look inside.
  openLid: {
    situation: 'cautious',
    needs: 'No lid to take off: drop in the screw-lid jar, the clay pot, the pill bottle or the half-filled bottle.',
    ready: (brain) => !!brain.pickThing(lidOn),
    start(brain, chosen) {
      const entry = chosen ?? brain.pickThing(lidOn);
      if (!entry) { brain.begin('rest'); return; }
      brain.plan = { entry, stage: 'go', clock: 0 };
      brain.left = 70;
      entry.thing.handledAt = brain.octopus.time;
      brain.say(`Going over to ${entry.name}`, WHY.lid);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const entry = plan.entry;
      const thing = entry.thing;
      const step = stepper(plan);
      brain.left -= dt;
      plan.clock += dt;
      if (brain.lost(entry) || brain.left <= 0 || (!plan.lid && !lidOn(entry))) return true;
      octopus.focus.copy(entry.center);
      if (plan.stage === 'go') {
        if (approach(brain, entry, plan)) {
          if (!sunk(entry)) { octopus.grasp(entry, 2); plan.anchor = entry.center.clone(); }
          step('feel');
        }
        return false;
      }
      if (plan.anchor) octopus.holdAt(plan.anchor, dt, 6); // up in the water: held still
      else lookIn(brain, thing);
      steady(thing);
      const lid = thing.toy.lid;
      if (plan.stage === 'feel') {
        brain.rubOver(entry, dt, 3);
        brain.say(`Feeling round the lid of ${entry.name}`, WHY.taste);
        if (plan.clock > 3) { octopus.stopRubbing(); plan.arm = takeHold(octopus, lidSpot(thing)); step('grip'); }
      } else if (plan.stage === 'grip') {
        holdOn(plan.arm, lidSpot(thing));
        brain.say('Getting its suckers round the lid', WHY.lid);
        if (plan.clock > 1.6) step('turn');
      } else if (plan.stage === 'turn') {
        const practice = octopus.memory.lids ?? 0;
        const done = clamp(plan.clock / (lid.seconds / (1 + 0.4 * Math.min(practice, 3))), 0, 1);
        poseLid(thing, done);
        holdOn(plan.arm, lidSpot(thing));
        brain.say(`${lid.screw ? 'Twisting' : 'Lifting'} the lid off ${entry.name}`, practice ? WHY.practice : WHY.lid);
        if (done >= 1) {
          plan.from = lidSpot(thing);
          plan.lid = brain.things.takeLid(thing, plan.from);
          octopus.memory.lids = practice + 1;
          if (plan.anchor) { plan.lid.letGo(); letGoArm(plan.arm); step('watch'); return false; }
          plan.lid.carried = true;
          const side = entry.center.clone().sub(octopus.position).setY(0).normalize().applyAxisAngle(AXIS_UP, Math.PI / 2);
          plan.to = entry.center.clone().addScaledVector(side, reachAlong(entry, side) + plan.lid.entry.radii.x + 0.3);
          plan.to.y = brain.world.floorHeight(plan.to.x, plan.to.z) + tallOf(plan.lid.entry);
          step('aside');
        }
      } else if (plan.stage === 'aside') {
        if (!brain.world.rocks.includes(plan.lid.entry)) return true;
        const part = smooth(0, 1.6, plan.clock);
        plan.lid.entry.center.lerpVectors(plan.from, plan.to, part);
        plan.lid.entry.center.y += Math.sin(Math.PI * part) * 0.8;
        holdOn(plan.arm, plan.lid.entry.center);
        brain.say('Setting the lid down beside it', WHY.lid);
        if (plan.clock > 1.8) { plan.lid.letGo(); letGoArm(plan.arm); step('watch'); }
      } else {
        brain.say(plan.anchor ? `The lid is off: watching it sink from ${entry.name}` : `It has got the lid off ${entry.name}`, WHY.lid);
        if (plan.clock < 1.8) return false;
        if (brain.lidGame?.entry === entry) { brain.begin('shutLid', entry); return false; }
        if (!plan.anchor) { brain.begin('reachInside', entry); return false; }
        return true;
      }
      return false;
    },
    stop(brain) {
      const { octopus, plan } = brain;
      letGoArm(plan?.arm);
      if (plan?.lid?.carried) plan.lid.letGo();
      else if (plan?.entry && !plan.lid && plan.entry.thing.toy?.lid && !plan.entry.thing.lidOff) poseLid(plan.entry.thing, 0);
      octopus.ungrasp();
      octopus.stopRubbing();
      if (octopus.mode === 'hover') octopus.parachute();
    },
  },

  // Fetch a loose lid, carry it back, set it on and screw it down.
  shutLid: {
    situation: 'playing',
    needs: 'No loose lid: first let it take one off.',
    ready: (brain) => !!brain.pickThing(lidLoose),
    start(brain, chosen) {
      const entry = chosen && lidLoose(chosen) ? chosen : brain.pickThing(lidLoose);
      if (!entry) { brain.lidGame = null; brain.begin('rest'); return; }
      brain.plan = { entry, lid: entry.thing.lidOff, stage: 'go', clock: 0 };
      brain.left = 90;
      brain.say(`Going to fetch the ${brain.plan.lid.toy.name}`, WHY.lidBack);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const { entry, lid } = plan;
      const thing = entry.thing;
      const step = stepper(plan);
      brain.left -= dt;
      plan.clock += dt;
      if (brain.lost(entry) || brain.left <= 0) return true;
      if (!plan.seated && (brain.lost(lid.entry) || thing.lidOff !== lid)) return true;
      if (plan.anchor) octopus.holdAt(plan.anchor, dt, 6);
      if (plan.stage === 'go') {
        octopus.focus.copy(lid.entry.center);
        if (approach(brain, lid.entry, plan)) { plan.arm = takeHold(octopus, lid.entry.center); step('pick'); }
        return false;
      }
      octopus.focus.copy(entry.center);
      const carried = () => {
        const spot = inFront(octopus, lid.entry, 0.5, 0.7);
        spot.y = Math.max(spot.y, brain.world.surfaceHeight(spot.x, spot.z) + 0.8);
        lid.entry.center.lerp(spot, ease(5, dt));
        holdOn(plan.arm, lid.entry.center);
      };
      if (plan.stage === 'pick') {
        holdOn(plan.arm, lid.entry.center);
        brain.say(`Taking hold of the ${lid.toy.name}`, WHY.taste);
        if (plan.clock > 1.2) { lid.carried = true; plan.side = null; step('bring'); }
      } else if (plan.stage === 'bring') {
        carried();
        brain.say(`Carrying the ${lid.toy.name} back to ${entry.name}`, WHY.lidBack);
        if (approach(brain, entry, plan) || plan.clock > 30) {
          if (!sunk(entry)) { octopus.grasp(entry, 2); plan.anchor = entry.center.clone(); }
          plan.from = lid.entry.center.clone();
          step('seat');
        }
      } else if (plan.stage === 'seat') {
        if (!plan.anchor) lookIn(brain, thing);
        const seat = toWorld(thing, new THREE.Vector3(0, thing.toy.lid.y + 0.14, 0));
        const part = smooth(0, 2, plan.clock);
        lid.entry.center.lerpVectors(plan.from, seat, part);
        lid.entry.center.y += Math.sin(Math.PI * part) * 0.9;
        holdOn(plan.arm, lid.entry.center);
        brain.say(`Setting the lid back on ${entry.name}`, WHY.lidBack);
        if (plan.clock > 2.2) {
          brain.things.seatLid(thing);
          plan.seated = true;
          poseLid(thing, 1);
          step('screw');
        }
      } else {
        if (!plan.anchor) lookIn(brain, thing);
        const done = clamp(plan.clock / 2.2, 0, 1);
        poseLid(thing, 1 - done);
        holdOn(plan.arm, lidSpot(thing));
        brain.say(thing.toy.lid.screw ? 'Screwing the lid back down' : 'Pressing the lid home', WHY.lidBack);
        if (plan.clock > 2.8) {
          const game = brain.lidGame;
          if (game?.entry === entry) {
            game.rounds--;
            if (game.rounds > 0) { brain.begin('openLid', entry); return false; }
            brain.lidGame = null;
            brain.tell(`That game is over: ${game.title}.`);
          }
          return true;
        }
      }
      return false;
    },
    stop(brain) {
      const { octopus, plan } = brain;
      letGoArm(plan?.arm);
      if (plan?.seated) poseLid(plan.entry.thing, 0);
      else if (plan?.lid?.carried) plan.lid.letGo();
      octopus.ungrasp();
      if (octopus.mode === 'hover') octopus.parachute();
    },
  },

  // Look into a hollow thing, reach in (from both ends of a pipe), take out what is there.
  reachInside: {
    situation: 'cautious',
    needs: 'Nothing open to reach into: drop in the pipe, the coconut shell, the snail shell, or let it take a lid off.',
    ready: (brain) => !!brain.pickThing((entry) => sunk(entry) && canReachInto(entry.thing)),
    start(brain, chosen) {
      const entry = chosen ?? brain.pickThing((item) => sunk(item) && canReachInto(item.thing));
      if (!entry) { brain.begin('rest'); return; }
      brain.plan = { entry, stage: 'go', clock: 0, reaching: [] };
      brain.left = 60;
      entry.thing.handledAt = brain.octopus.time;
      brain.say(`Going over to ${entry.name}`, WHY.peek);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const entry = plan.entry;
      const thing = entry.thing;
      const step = stepper(plan);
      brain.left -= dt;
      plan.clock += dt;
      if (brain.lost(entry) || brain.left <= 0 || !canReachInto(thing)) return true;
      octopus.focus.copy(entry.center);
      if (plan.stage === 'go') {
        if (goReach(brain, entry, plan)) step('peer');
        return false;
      }
      const mouths = thing.toy.mouth;
      lookIn(brain, thing);
      if (plan.stage === 'peer') {
        octopus.focus.copy(toWorld(thing, mouths[0].deep));
        brain.say(`Peering into ${entry.name}`, WHY.peek);
        if (plan.clock > 1.8) {
          plan.reaching = mouths.map((mouth) => reachIn(octopus, thing, mouth)).filter(Boolean);
          step('in');
        }
      } else if (plan.stage === 'in') {
        guideArms(plan.reaching, thing);
        brain.say(mouths.length > 1 ? `Reaching in from both ends of ${entry.name}` : `Reaching down into ${entry.name}`, WHY.peek);
        const found = brain.world.rocks.find((rock) => rock.thing?.stowedIn === thing);
        if (found && plan.clock > 3.5) { restArms(plan.reaching); plan.found = found; octopus.grasp(found, 2); step('out'); }
        else if (plan.clock > (mouths.length > 1 ? 11 : 8)) {
          entry.novelty = Math.max(0, entry.novelty - 0.25);
          return true;
        }
      } else {
        if (!octopus.grasped) return true;
        const above = toWorld(thing, mouths[0].at);
        above.y += tallOf(plan.found) + 0.3;
        octopus.holdAt(plan.clock < 1.6 ? above : inFront(octopus, plan.found, 0.3, 1), dt, 4);
        brain.say(`It has found ${plan.found.name} in there and brings it out`, WHY.peek);
        if (plan.clock > 3.4) return true;
      }
      return false;
    },
    stop(brain) {
      restArms(brain.plan?.reaching);
      brain.octopus.ungrasp();
      brain.octopus.stopRubbing();
    },
  },

  // Two things, side by side in its arms: how are they alike, how not?
  compare: {
    situation: 'playing',
    needs: 'It needs two things on the sand to compare.',
    ready: (brain) => !!brain.pickPair(),
    start(brain) {
      const pair = brain.pickPair();
      if (!pair) { brain.begin('rest'); return; }
      const [first, second] = pair;
      brain.plan = { first, second, stage: 'go', clock: 0, next: 0, words: compareWords(first, second) };
      brain.left = 90;
      brain.octopus.memory.compared = `${first.name}|${second.name}`;
      brain.say(`Going to compare ${first.name} with ${second.name}`, WHY.compare);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const { first, second } = plan;
      const step = stepper(plan);
      brain.left -= dt;
      plan.clock += dt;
      if (brain.lost(first) || brain.lost(second) || brain.left <= 0) return true;
      const apart = flatGap(first.center, second.center);
      const room = widthOf(first) + widthOf(second);
      if (plan.stage === 'go') {
        // Far apart: it brings the one it can lift over to the other first.
        if (apart > room + 3.4 && canLift(second, octopus)) { step('fetch'); return false; }
        const between = first.center.clone().lerp(second.center, 0.5);
        const side = new THREE.Vector3(second.center.z - first.center.z, 0, first.center.x - second.center.x).normalize();
        if (side.dot(octopus.position.clone().sub(between)) < 0) side.negate();
        const spot = between.addScaledVector(side, 1.9);
        spot.x = clamp(spot.x, -TANK.width / 2 + 2.6, TANK.width / 2 - 2.6);
        spot.z = clamp(spot.z, -TANK.depth / 2 + 2.6, TANK.depth / 2 - 2.6);
        spot.y = brain.world.floorHeight(spot.x, spot.z);
        octopus.focus.copy(first.center);
        if ((flatGap(spot, octopus.position) < 1.3 || plan.clock > 25) && octopus.mode !== 'land') { octopus.settle(); step('feel'); }
        else goTo(brain, spot);
        return false;
      }
      if (plan.stage === 'fetch') {
        octopus.focus.copy(second.center);
        brain.say(`Fetching ${second.name} to set beside ${first.name}`, WHY.compare);
        if (fetchThing(brain, second, plan, dt)) step('bring');
        return false;
      }
      if (plan.stage === 'bring') {
        if (!octopus.grasped) return true;
        const spot = standBeside(brain.world, octopus, first, 2);
        octopus.holdAt(carryPoint(brain.world, octopus, second, 1.2), dt, 6);
        octopus.focus.copy(first.center);
        brain.say(`Carrying ${second.name} over to ${first.name}`, WHY.compare);
        if (flatGap(first.center, octopus.position) < room + 1.8 || plan.clock > 25) { octopus.settle(); step('beside'); }
        else goTo(brain, spot, 'carry');
        return false;
      }
      if (plan.stage === 'beside') {
        const side = first.center.clone().sub(octopus.position).setY(0).normalize().applyAxisAngle(AXIS_UP, Math.PI / 2);
        const spot = first.center.clone().addScaledVector(side, room + 0.3);
        spot.y = brain.world.floorHeight(spot.x, spot.z) + tallOf(second) * 0.92;
        octopus.holdAt(spot, dt, 4);
        brain.say(`Setting ${second.name} down beside ${first.name}`, WHY.compare);
        if (plan.clock > 1.6) { octopus.ungrasp(); step('go'); }
        return false;
      }
      const look = Math.floor(plan.clock / 1.3) % 2 ? second : first;
      octopus.focus.copy(look.center);
      octopus.faceOn = true;
      plan.next -= dt;
      if (plan.next <= 0) {
        plan.next = 0.6;
        for (const entry of [first, second]) {
          const busy = octopus.arms.filter((arm) => arm.activity === 'rub' && arm.wrapRock === entry).length;
          const arm = octopus.nearestArms(entry.center, 6).find((limb) => limb.activity !== 'rub');
          if (arm && busy < 2) arm.start('rub', { rock: entry, duration: 2.5 + Math.random() * 2, situation: 'playing' });
        }
      }
      const line = Math.floor(plan.clock / 3.2);
      brain.say(plan.words[Math.min(line, plan.words.length - 1)], WHY.compare);
      if (line >= plan.words.length) {
        for (const entry of [first, second]) entry.novelty = Math.max(0, entry.novelty - 0.15);
        return true;
      }
      return false;
    },
    stop(brain) {
      brain.octopus.ungrasp();
      brain.octopus.stopRubbing();
    },
  },

  // A game of its own: what it can play depends on what is in the tank.
  game: {
    situation: 'playing',
    needs: 'It needs things to play with: a jar, pot or coconut shell and a marble or cork, the pipe, or anything with a lid.',
    ready: (brain) => brain.games().length > 0,
    start(brain, chosen) {
      const list = brain.games();
      const game = chosen ?? (list.length ? weightedPick(list, (item) => 1 + Math.min(brain.plays(item), 3) * 0.6) : null);
      if (!game) { brain.begin('rest'); return; }
      const plays = brain.plays(game);
      const memory = (brain.octopus.memory.games ??= {});
      memory[game.title] = plays + 1;
      const rounds = 2 + Math.min(plays, 2);
      if (plays) brain.tell(`Its own game again (time ${plays + 1}): ${game.title}, ${rounds} rounds and quicker.`);
      else brain.tell(`Making up a new game: ${game.title}.`);
      if (game.kind === 'lid') {
        brain.lidGame = { entry: game.holder, rounds, title: game.title };
        brain.begin('openLid', game.holder);
        return;
      }
      brain.plan = { ...game, stage: 'fetch', clock: 0, round: 1, rounds, haste: 1 / (1 + 0.25 * Math.min(plays, 3)), end: 0, reaching: [] };
      brain.left = 200;
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const { toy, holder, kind } = plan;
      brain.left -= dt;
      plan.clock += dt;
      if (brain.lost(toy) || brain.lost(holder) || brain.left <= 0) return true;
      const step = stepper(plan);
      const title = `Its game, ${plan.title} (round ${plan.round} of ${plan.rounds})`;
      const say = (words) => brain.say(`${title}: ${words}`, WHY.invent);
      const next = () => {
        restArms(plan.reaching);
        octopus.ungrasp();
        if (plan.round >= plan.rounds) return true;
        plan.round++;
        plan.side = null;
        step('fetch');
        return false;
      };
      return kind === 'hide' ? playHiding(brain, dt, step, say, next) : playPutting(brain, dt, step, say, next);
    },
    stop(brain) {
      const { octopus, plan } = brain;
      restArms(plan?.reaching);
      if (plan?.holder?.thing?.covering) {
        plan.holder.thing.covering = false;
        if (plan.toy.thing.stowedIn) { plan.toy.thing.stowedIn = null; plan.toy.thing.falling = true; }
      }
      octopus.ungrasp();
      octopus.stopRubbing();
      if (octopus.mode === 'hover') octopus.parachute();
    },
  },
});

// Into a container and out again, or through the pipe.
function playPutting(brain, dt, step, say, next) {
  const { octopus, plan } = brain;
  const { toy, holder, kind } = plan;
  const thing = holder.thing;
  const clock = plan.clock / plan.haste;
  const name = plainName(toy);
  if (!canReachInto(thing)) return true;
  if (plan.stage === 'fetch') {
    octopus.focus.copy(toy.center);
    say(toy.thing.buoyancy === 'sink' ? `fetching the ${name}` : `up to catch the ${name} and pull it down`);
    if (fetchThing(brain, toy, plan, dt)) step('carry');
    return false;
  }
  const mouths = thing.toy.mouth;
  const enter = kind === 'pipe' ? mouths[(plan.round + 1) % 2] : mouths[0];
  const leave = kind === 'pipe' ? mouths[plan.round % 2] : mouths[0];
  const above = () => {
    const spot = toWorld(thing, enter.at);
    if (kind !== 'pipe') spot.y += tallOf(toy) + 0.35;
    return spot;
  };
  octopus.focus.copy(plan.stage === 'carry' ? holder.center : toy.center);
  if (plan.stage === 'carry') {
    if (!octopus.grasped) return true;
    octopus.holdAt(carryPoint(brain.world, octopus, toy, 0.9), dt, 7);
    say(`taking the ${name} to ${holder.name}`);
    const stand = reachSpot(brain, holder);
    if (flatGap(stand, octopus.position) < 1.3 || plan.clock > 30) { octopus.settle(); step('over'); }
    else goTo(brain, stand, 'carry');
    return false;
  }
  lookIn(brain, thing);
  steady(thing);
  if (plan.stage === 'over') {
    if (!octopus.grasped) return true;
    octopus.holdAt(above(), dt, 4);
    say(kind === 'pipe' ? `lining the ${name} up with the end of the pipe` : `holding the ${name} over ${holder.name}`);
    if (clock > 1.8) step(kind === 'pipe' ? 'through' : 'down');
  } else if (plan.stage === 'down') {
    if (!octopus.grasped) return true;
    octopus.holdAt(toWorld(thing, enter.deep), dt, 5);
    say(toy.thing.buoyancy === 'sink' ? `lowering the ${name} into ${holder.name}` : `pushing the ${name} right down inside`);
    if (clock > 1.4) {
      octopus.ungrasp();
      if (toy.thing.buoyancy === 'sink') {
        stow(toy.thing, thing, thing.toy.mouth[0].deep);
        step('peer');
      } else step('popped');
    }
  } else if (plan.stage === 'popped') {
    say(`letting go and watching the ${name} pop out`);
    if ((toy.center.y > toy.thing.home.y - 0.9 && clock > 1.5) || clock > 7) return next();
  } else if (plan.stage === 'peer') {
    octopus.focus.copy(toWorld(thing, enter.deep));
    say('peering in after it');
    if (clock > 2) { plan.reaching = [reachIn(octopus, thing, enter)].filter(Boolean); step('fish'); }
  } else if (plan.stage === 'fish') {
    guideArms(plan.reaching, thing);
    say(`feeling about inside for the ${name}`);
    if (clock > 3) { restArms(plan.reaching); octopus.grasp(toy, 2); step('lift'); }
  } else if (plan.stage === 'lift') {
    if (!octopus.grasped) return true;
    octopus.holdAt(clock < 1.5 ? above() : inFront(octopus, toy, 0.2, 1), dt, 4);
    say(`got it: the ${name} comes out again`);
    if (clock > 3) return next();
  } else if (plan.stage === 'through') {
    if (!octopus.grasped) return true;
    const from = toWorld(thing, enter.at);
    const to = toWorld(thing, leave.at);
    // Out past the end, so that it comes to rest on the sand and not on the pipe.
    const beyond = to.clone().sub(holder.center).setY(0).normalize();
    const past = beyond.clone().multiplyScalar(reachAlong(holder, beyond) + widthOf(toy) + 0.1).add(holder.center);
    past.y = to.y;
    const part = smooth(0, 3.2, clock);
    octopus.holdAt(part < 0.8 ? from.lerp(to, part / 0.8) : to.lerp(past, (part - 0.8) / 0.2), dt, 8);
    if (!plan.reaching.length) plan.reaching = [reachIn(octopus, thing, leave)].filter(Boolean);
    guideArms(plan.reaching, thing);
    say(`sliding the ${name} through ${holder.name} and catching it at the other end`);
    if (clock > 4) { plan.reaching = []; return next(); }
  }
  return false;
}

// Turn a shell over something, look away, then "find" it.
function playHiding(brain, dt, step, say, next) {
  const { octopus, plan } = brain;
  const { toy, holder } = plan;
  const shell = holder.thing;
  const clock = plan.clock / plan.haste;
  const name = plainName(toy);
  const ground = () => brain.world.floorHeight(toy.center.x, toy.center.z);
  if (plan.stage === 'fetch') {
    octopus.focus.copy(holder.center);
    say(`picking up ${holder.name}`);
    if (fetchThing(brain, holder, plan, dt)) step('carry');
  } else if (plan.stage === 'carry') {
    if (!octopus.grasped) return true;
    octopus.focus.copy(toy.center);
    octopus.holdAt(carryPoint(brain.world, octopus, holder, 0.8).setY(ground() + 2), dt, 6);
    shell.tumble.slerp(shell.turnFor(FLIPPED), ease(3, dt));
    say(`turning the shell over and taking it to the ${name}`);
    if (flatGap(toy.center, octopus.position) < 3 || plan.clock > 30) { octopus.settle(); step('cover'); }
    else goTo(brain, standBeside(brain.world, octopus, toy, 1.6), 'carry');
  } else if (plan.stage === 'cover') {
    if (!octopus.grasped) return true;
    octopus.focus.copy(toy.center);
    shell.tumble.slerp(shell.turnFor(FLIPPED), ease(6, dt));
    const down = new THREE.Vector3(toy.center.x, ground() + tallOf(holder) * 0.95, toy.center.z);
    octopus.holdAt(clock < 1.2 ? down.clone().setY(down.y + 1.2) : down, dt, 5);
    say(`putting the shell down over the ${name}`);
    if (clock > 2.6) {
      shell.covering = true;
      shell.tumble.copy(shell.turnFor(FLIPPED));
      shell.draw();
      stow(toy.thing, shell, toLocal(shell, toy.center));
      octopus.ungrasp();
      step('away');
    }
  } else if (plan.stage === 'away') {
    octopus.focus.copy(brain.viewer);
    say('looking away, as if it has no idea where it went');
    if (clock > 3.5) { octopus.grasp(holder, 2); step('find'); }
  } else {
    if (!octopus.grasped && clock < 2.5) return true; // nothing to lift it with
    if (shell.covering) {
      shell.covering = false;
      toy.thing.stowedIn = null;
      toy.thing.falling = true;
    }
    octopus.focus.copy(toy.center);
    shell.tumble.slerp(shell.turnFor(UNTURNED), ease(3, dt)); // and rolls it the right way up again
    const side = toy.center.clone().sub(octopus.position).setY(0).normalize().applyAxisAngle(AXIS_UP, Math.PI / 2);
    const spot = toy.center.clone().addScaledVector(side, 1.6);
    spot.y = ground() + (clock < 1.5 ? 2.2 : tallOf(holder) * 0.92);
    octopus.holdAt(spot, dt, 4);
    say(`lifting the shell: there is the ${name}`);
    if (clock > 2.6) {
      octopus.ungrasp();
      if (clock < 4) octopus.reachFor(toy.center.clone(), 0.8, 'playing');
      if (clock > 4.2) return next();
    }
  }
  return false;
}

// What it can tell apart, as lines for the status panel.
function shapeWord(thing) {
  const { x, y, z } = thing.unit;
  if (y < 0.45) return 'flat';
  if (Math.min(x, z) < 0.6 * Math.max(x, z)) return 'long';
  return 'rounded';
}
function compareWords(first, second) {
  const [one, two] = [first.thing, second.thing];
  const lines = [`Feeling ${first.name} and ${second.name} at the same time`];
  const ratio = one.size3 / two.size3;
  lines.push(ratio > 1.25 ? `${first.name} is bigger than ${second.name}`
    : ratio < 0.8 ? `${second.name} is bigger than ${first.name}` : 'The two are much the same size');
  const hollow = [!!one.toy?.mouth, !!two.toy?.mouth];
  if (hollow[0] !== hollow[1]) lines.push(`Its arms can get inside ${hollow[0] ? first.name : second.name}, not the other`);
  else lines.push(hollow[0] ? 'Both are hollow: its arms can get inside' : 'Neither has a way in');
  const lids = [!!one.toy?.lid, !!two.toy?.lid];
  if (lids[0] || lids[1]) lines.push(lids[0] && lids[1] ? 'Both have a lid to work at' : `Only ${lids[0] ? first.name : second.name} has a lid`);
  const shapes = [shapeWord(one), shapeWord(two)];
  lines.push(shapes[0] === shapes[1] ? `Both feel ${shapes[0]}` : `One feels ${shapes[0]}, the other ${shapes[1]}`);
  return lines.map((line) => line[0].toUpperCase() + line.slice(1));
}

Object.assign(Brain.prototype, {
  // A thing that passes `test` and is free to be handled; newer to it, likelier.
  pickThing(test) {
    const list = this.world.rocks.filter((entry) => entry.thing && !entry.thing.dragged && !entry.thing.falling
      && !entry.thing.carried && !entry.thing.stowedIn && test(entry));
    return list.length ? weightedPick(list, (entry) => 0.2 + entry.novelty) : null;
  },

  // Two things on the sand, the more alike the likelier, not the same pair twice running.
  pickPair() {
    const list = this.world.rocks.filter((entry) => entry.thing?.toy && sunk(entry) && !entry.thing.dragged && !entry.thing.falling
      && !entry.thing.carried && !entry.thing.stowedIn && !this.inWall(entry));
    const pairs = [];
    for (const first of list) {
      for (const second of list) {
        if (first === second || first.thing.toy.id === second.thing.toy.id) continue;
        if (this.octopus.memory.compared === `${first.name}|${second.name}`) continue;
        const alike = (!!first.thing.toy.mouth === !!second.thing.toy.mouth ? 1 : 0)
          + (shapeWord(first.thing) === shapeWord(second.thing) ? 1 : 0) + (first.thing.toy.lid && second.thing.toy.lid ? 2 : 0);
        const near = flatGap(first.center, second.center) < 7 ? 2 : 1;
        pairs.push({ pair: [first, second], weight: (0.3 + alike) * near });
      }
    }
    return pairs.length ? weightedPick(pairs, (item) => item.weight).pair : null;
  },

  // Every game the things in the tank allow just now.
  games() {
    const free = this.world.rocks.filter((entry) => entry.thing?.toy && !entry.thing.dragged && !entry.thing.falling
      && !entry.thing.carried && !entry.thing.stowedIn);
    const small = free.filter((entry) => smallLoose(entry) && canLift(entry, this.octopus));
    const list = [];
    for (const holder of free.filter(sunk)) {
      const thing = holder.thing;
      if (lidOn(holder)) list.push({ kind: 'lid', toy: holder, holder, title: `lid off, lid on, with ${holder.name}` });
      if (!canReachInto(thing)) continue;
      for (const toy of small) {
        if (toy === holder || toy.radii.x > mouthWidth(thing) + 0.1) continue;
        const name = plainName(toy);
        if (thing.toy.id === 'pipe') {
          if (sunk(toy)) list.push({ kind: 'pipe', toy, holder, title: `${name} through ${holder.name}` });
        } else if (opensUp(thing)) {
          list.push({ kind: 'drop', toy, holder, title: `${name} down ${holder.name}` });
        }
      }
    }
    const cover = free.find((entry) => entry.thing.toy.id === 'coconut' && canLift(entry, this.octopus));
    if (cover) {
      for (const toy of small.filter(sunk)) list.push({ kind: 'hide', toy, holder: cover, title: `hide the ${plainName(toy)} under the shell` });
    }
    return list;
  },

  plays(game) { return this.octopus.memory.games?.[game.title] ?? 0; },

  // Free arms run over a thing.
  rubOver(entry, dt, most) {
    const octopus = this.octopus;
    this.plan.next = (this.plan.next ?? 0) - dt;
    if (this.plan.next > 0) return;
    this.plan.next = 0.7;
    const arm = octopus.nearestArms(entry.center, 6).find((limb) => limb.activity !== 'rub');
    if (arm && octopus.arms.filter((limb) => limb.activity === 'rub').length < most) {
      arm.start('rub', { rock: entry, duration: 2 + Math.random() * 2, situation: 'playing' });
    }
  },

  // One of the buttons.
  tryNow(name) {
    if (this.octopus.meal) { this.tell('It will do that when it has finished eating.'); return; }
    this.order = 'roam';
    this.noHunt = 25;
    this.lidGame = null;
    this.leave();               // put down whatever it holds first
    this.current = null;
    this.octopus.armsDoIdle();
    if (BEHAVIOURS[name].ready(this)) this.begin(name);
    else { this.begin('rest'); this.tell(BEHAVIOURS[name].needs); }
  },
});

// ---- how these fit into what it already does ----
const MINE = ['openLid', 'shutLid', 'reachInside', 'compare', 'game'];

const plainChoose = Brain.prototype.choose;
Brain.prototype.choose = function () {
  this.lidGame = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const name = plainChoose.call(this);
    const ready = BEHAVIOURS[name].ready;
    if (!ready || ready(this)) return name;
  }
  return 'explore';
};

const plainMood = Brain.prototype.moodNow;
Brain.prototype.moodNow = function () {
  return !this.mood && !this.octopus.meal && MINE.includes(this.current) ? 'curious' : plainMood.call(this);
};

// Feeling a lidded or hollow thing, it often goes on to the lid or the inside.
const plainVisit = BEHAVIOURS.visit.update;
BEHAVIOURS.visit.update = function (brain, dt) {
  const plan = brain.plan;
  const rock = plan?.interest?.rock;
  if (rock?.thing && plan.stage === 'feel' && (plan.felt ?? 0) > 2.2 && !plan.decided) {
    plan.decided = true;
    if (lidOn(rock) && Math.random() < 0.75) { brain.begin('openLid', rock); return false; }
    if (sunk(rock) && canReachInto(rock.thing) && Math.random() < 0.6) { brain.begin('reachInside', rock); return false; }
  }
  return plainVisit.call(this, brain, dt);
};

// Pulling a floating ring or chain about, it pushes an arm through it.
const plainTug = BEHAVIOURS.tug.update;
BEHAVIOURS.tug.update = function (brain, dt) {
  const plan = brain.plan;
  const thing = plan.entry.thing;
  if (plan.stage === 'drag' && canReachInto(thing)) {
    plan.reaching ??= [reachIn(brain.octopus, thing, thing.toy.mouth[0])].filter(Boolean);
    guideArms(plan.reaching, thing);
  } else if (plan.reaching) {
    restArms(plan.reaching);
    plan.reaching = null;
  }
  return plainTug.call(this, brain, dt);
};
const plainTugStop = BEHAVIOURS.tug.stop;
BEHAVIOURS.tug.stop = function (brain) {
  restArms(brain.plan?.reaching ?? []);
  plainTugStop.call(this, brain);
};

for (const profile of OCTOPUS_PROFILES.values()) {
  Object.assign(profile.behaviours, { openLid: 1.1, shutLid: 0.9, reachInside: 1.1, compare: 0.9, game: 1.6 });
}

// ---- buttons ----
{
  const panel = document.getElementById('controls');
  const before = [...panel.querySelectorAll('h2')].find((heading) => heading.textContent === 'Your 3D models');
  const heading = document.createElement('h2');
  heading.textContent = 'Lids and games';
  const row = document.createElement('div');
  row.className = 'row';
  for (const [name, label, title] of [
    ['openLid', 'Open a lid', 'It takes the lid off a jar, pot or bottle'],
    ['shutLid', 'Put a lid back', 'It fetches a loose lid and puts it on again'],
    ['reachInside', 'Look inside', 'It reaches into something hollow'],
    ['compare', 'Compare two', 'It sets two things side by side and feels both'],
    ['game', 'Make up a game', 'It invents a game out of what is in the tank'],
  ]) {
    const button = document.createElement('button');
    button.id = `do-${name}`;
    button.textContent = label;
    button.title = title;
    button.addEventListener('click', () => window.tank.brain?.tryNow(name));
    row.append(button);
  }
  panel.insertBefore(heading, before);
  panel.insertBefore(row, before);
}

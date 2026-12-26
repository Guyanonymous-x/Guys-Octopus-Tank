// Real-world physics in the tank, done by Rapier (Apache 2.0, built in by
// build.js): weight, the water's lift and drag, things resting on one another and
// tipping over onto a side, chains and ropes that sag and drape. One tank unit is
// about 10 cm, so a mass of 1 is a litre of water.
//
// Animals and their arms ask the rounded shapes in 30_tank.js and 32_scenery.js.
// What moves the things about is here. `entry.center` and `entry.turn` stay the
// live answer: code that writes them (an arm carrying a thing, your pointer) is
// followed, and otherwise the physics writes them.
const GRAVITY = 98.1;                 // 9.81 metres a second a second
const ADDED_MASS = 0.5;               // the water a moving thing has to shove along with it
const WATER_DRAG = 0.55;              // half the drag coefficient of a lumpy body
const waterTop = () => TANK.height - 0.15;

// How dense each thing is beside water (1 neither sinks nor floats). A thing
// shut with air in it is counted with its air. Real materials, rounded.
const DENSITY = {
  pebble: 2.6, stone: 2.6, marble: 2.5, snail: 2.4, jar: 1.9, pot: 2.0, coconut: 1.25, pipe: 1.4,
  bricks: 1.15, latch: 1.4, tube: 1.3, balljar: 1.7,
  pill: 0.55, halfbottle: 1.0, pingpong: 0.09, cork: 0.24, ring: 0.5, duck: 0.35, stick: 0.65,
  softball: 1.0, rope: 1.3, chain: 1.35, ribbon: 1.02, star: 1.0,
  'pill-lid': 1.15, 'halfbottle-lid': 1.15, 'jar-lid': 3.5, 'pot-lid': 2.0,
};
const FLOODED_DENSITY = 1.35;         // an open bottle full of water: its plastic sinks it
const OWN_DENSITY = 1.24;             // a model of your own: a 3D print (PLA)
const ROCK_DENSITY = 2.6;
const SECTORS = 6;                    // flat pieces round a hollow wall
const TOP_SPEED = 20;                 // two metres a second: more than anything here really does

// Ways a floating thing comes to lie by itself: `up` is a side that keeps
// uppermost (weighted below), `flat` an axis that keeps level.
const POISE = {
  duck: { up: [0, 1, 0] }, halfbottle: { up: [0, 1, 0] },
  ring: { up: [0, 1, 0] }, pill: { flat: [0, 1, 0] }, cork: { flat: [-0.932, 0.362, 0] }, stick: { flat: [1, 0, 0] },
};

// Directions all round, to find the outermost points of a shape.
const HULL_WAYS = (() => {
  const ways = [];
  for (let first = -1; first <= 1; first++) for (let second = -1; second <= 1; second++) {
    for (let third = -1; third <= 1; third++) if (first || second || third) ways.push([first, second, third]);
  }
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let index = 0; index < 90; index++) {
    const height = 1 - 2 * (index + 0.5) / 90;
    const ring = Math.sqrt(1 - height * height);
    ways.push([Math.cos(golden * index) * ring, height, Math.sin(golden * index) * ring]);
  }
  return ways;
})();

// Enough of a cloud of points (a flat list of x, y, z) for its convex hull.
function outermost(points) {
  if (points.length <= 360) return new Float32Array(points);
  const chosen = new Set();
  for (const [wayX, wayY, wayZ] of HULL_WAYS) {
    let best = -Infinity;
    let found = 0;
    for (let index = 0; index < points.length; index += 3) {
      const reach = points[index] * wayX + points[index + 1] * wayY + points[index + 2] * wayZ;
      if (reach > best) { best = reach; found = index; }
    }
    chosen.add(found);
  }
  const kept = new Float32Array(chosen.size * 3);
  let place = 0;
  for (const index of chosen) {
    kept[place++] = points[index];
    kept[place++] = points[index + 1];
    kept[place++] = points[index + 2];
  }
  return kept;
}

const physicsScratch = {
  point: new THREE.Vector3(), other: new THREE.Vector3(), axis: new THREE.Vector3(),
  turn: new THREE.Quaternion(), matrix: new THREE.Matrix4(),
};

class Physics {
  constructor(world) {
    startPhysicsNow();
    this.world = world;
    this.records = new Map();           // entry -> what the physics keeps of it
    this.size = '';
    this.walls = [];
    this.space = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    // Rapier puts a body to sleep when it stays slower than 0.4 `lengthUnit`s a
    // second. Things drift and sink slowly in water, so that has to be a low speed
    // here (8 cm a second), yet not so low that a pile never stops shivering; its
    // own tolerances, scaled the same way, are set to suit units of 10 cm.
    this.space.lengthUnit = 2;
    this.space.integrationParameters.normalizedAllowedLinearError = 0.005;
    this.space.integrationParameters.normalizedPredictionDistance = 0.01;
    this.space.numSolverIterations = 6;
    this.stepTime = 0;                  // ms the last step took
    this.fit();
  }

  // ---- the sand and the glass (made again if the tank is resized) ----
  fit() {
    const size = `${TANK.width} ${TANK.depth} ${TANK.height}`;
    if (size === this.size) return;
    this.size = size;
    for (const collider of this.walls) this.space.removeCollider(collider, true);
    const columns = Math.round(TANK.width * 3);
    const rows = Math.round(TANK.depth * 3);
    const heights = new Float32Array((rows + 1) * (columns + 1));
    for (let column = 0; column <= columns; column++) {
      for (let row = 0; row <= rows; row++) {
        heights[column * (rows + 1) + row] = this.world.floorHeight((column / columns - 0.5) * TANK.width, (row / rows - 0.5) * TANK.depth);
      }
    }
    const sand = RAPIER.ColliderDesc.heightfield(rows, columns, heights, { x: TANK.width, y: 1, z: TANK.depth }).setFriction(0.9);
    const pane = (halfWidth, halfHeight, halfDepth, x, y, z) => RAPIER.ColliderDesc.cuboid(halfWidth, halfHeight, halfDepth)
      .setTranslation(x, y, z).setFriction(0.2);
    const wide = TANK.width / 2;
    const deep = TANK.depth / 2;
    const tall = TANK.height;
    this.walls = [sand,
      pane(2, tall, deep + 4, -wide - 2, tall / 2, 0), pane(2, tall, deep + 4, wide + 2, tall / 2, 0),
      pane(wide + 4, tall, 2, 0, tall / 2, -deep - 2), pane(wide + 4, tall, 2, 0, tall / 2, deep + 2),
      pane(wide + 4, 2, deep + 4, 0, tall + 2.4, 0),                       // nothing leaves the water
      pane(wide + 4, 2, deep + 4, 0, -SAND_DEPTH - 2.6, 0),                // nor sinks through the sand bed
    ].map((desc) => this.space.createCollider(desc));
    for (const record of this.records.values()) for (const body of this.bodiesOf(record)) body.wakeUp();
  }

  bodiesOf(record) { return record.links ? record.links.map((link) => link.body) : [record.body]; }

  // ---- what is in the tank ----
  // One of the tank's own rocks: part of the ground until you take it up.
  addRock(entry) {
    const body = this.space.createRigidBody(RAPIER.RigidBodyDesc.fixed()
      .setTranslation(entry.center.x, entry.center.y, entry.center.z));
    const points = outermost(entry.mesh.geometry.attributes.position.array);
    const collider = this.space.createCollider(RAPIER.ColliderDesc.convexHull(points).setFriction(0.85).setRestitution(0), body);
    collider.setDensity(ROCK_DENSITY + ADDED_MASS);
    entry.span = entry.radii.clone();
    this.records.set(entry, {
      entry, model: null, body, mode: 'fixed', loose: false, still: 1,
      last: entry.center.clone(), lastTurn: entry.turn.clone(), velocity: new THREE.Vector3(),
    });
  }

  addModel(model) {
    const entry = model.entry;
    const center = entry.center;
    const record = {
      entry, model, mode: 'free', still: 0, fresh: true, shape: '', colliders: [],
      last: center.clone(), lastTurn: model.lie.clone(), velocity: new THREE.Vector3(), heldVelocity: new THREE.Vector3(),
    };
    entry.span = entry.radii.clone();
    if (model.soft) this.addLinks(record);
    else {
      record.body = this.space.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(center.x, center.y, center.z).setRotation(model.lie));
      this.shape(record);
    }
    this.records.set(entry, record);
  }

  // A chain, a rope or a ribbon: short pieces, each joined to the next.
  addLinks(record) {
    const model = record.model;
    const scale = model.size * model.base;
    const center = record.entry.center;
    // It arrives stretched out, pointing any way.
    const way = new THREE.Quaternion().setFromAxisAngle(AXIS_UP, record.yaw ??= Math.random() * TAU);
    record.links = model.soft.map((group) => {
      const { x, radius, half, joint, flat } = group.userData.link;
      const at = new THREE.Vector3((x - model.middle.x) * scale, 0, 0).applyQuaternion(way).add(center);
      const body = this.space.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z)
        .setRotation(way).setAdditionalSolverIterations(2));
      // Square in section, not round: rope and chain bed down where they land,
      // where a row of little rollers would run off every rounded stone.
      const desc = flat
        ? RAPIER.ColliderDesc.cuboid(half * scale, Math.max(0.03, radius * scale), flat * scale)
        : RAPIER.ColliderDesc.cuboid((half + radius * 0.5) * scale, radius * scale * 0.85, radius * scale * 0.85);
      const collider = this.space.createCollider(desc.setFriction(0.8).setRestitution(0), body);
      const density = DENSITY[model.toy.id] ?? 1.2;
      collider.setDensity(density + ADDED_MASS);
      const radiusOut = radius * scale;
      return { body, group, joint: joint * scale, center: at, radius: radiusOut, turn: way.clone(), area: Math.PI * radiusOut * radiusOut + 2 * radiusOut * half * scale };
    });
    record.joints = record.links.slice(1).map((link, index) => {
      const before = record.links[index];
      const joint = this.space.createImpulseJoint(RAPIER.JointData.spherical(
        { x: before.joint, y: 0, z: 0 }, { x: -link.joint, y: 0, z: 0 }), before.body, link.body, true);
      joint.setContactsEnabled(false);
      return joint;
    });
    record.entry.links = record.links;
    record.shape = `${model.size}`;
    this.measure(record);
  }

  remove(entry) {
    const record = this.records.get(entry);
    if (!record) return;
    this.records.delete(entry);
    for (const body of this.bodiesOf(record)) this.space.removeRigidBody(body);
    this.wakeNear(entry.center, entry.radii);
  }

  // ---- shapes ----
  // The points of a model's solid parts, in its own units, about its middle.
  points(model) {
    const points = [];
    const spot = physicsScratch.point;
    const visit = (part, matrix) => {
      if (!part.visible) return;
      part.updateMatrix();
      const here = new THREE.Matrix4().multiplyMatrices(matrix, part.matrix);
      if (part.isMesh) {
        const position = part.geometry.attributes.position;
        for (let index = 0; index < position.count; index++) {
          spot.fromBufferAttribute(position, index).applyMatrix4(here);
          points.push(spot.x, spot.y, spot.z);
        }
      }
      for (const child of part.children) visit(child, here);
    };
    for (const child of model.fitted.children) visit(child, new THREE.Matrix4());
    return points;
  }

  // The pieces of a hollow thing's walls, so that things can go in and lie inside.
  walledShapes(model, scale) {
    const middle = model.middle;
    const shapes = [];
    const hull = (list) => {
      const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(list));
      if (desc) shapes.push(desc);
    };
    for (const piece of model.shell) {
      if (piece.lid && model.lidOpen) continue;
      if (!piece.line) {
        const half = physicsScratch.point.subVectors(piece.max, piece.min).multiplyScalar(scale / 2);
        const at = physicsScratch.other.addVectors(piece.min, piece.max).multiplyScalar(0.5).sub(middle).multiplyScalar(scale);
        shapes.push(RAPIER.ColliderDesc.cuboid(Math.max(0.03, half.x), Math.max(0.03, half.y), Math.max(0.03, half.z)).setTranslation(at.x, at.y, at.z));
        continue;
      }
      const [along, first, second] = AXIS_ORDER[piece.axis];
      const place = (out, height, angle) => {
        const local = { x: 0, y: 0, z: 0 };
        local[along] = piece.at[along] + height;
        local[first] = piece.at[first] + Math.cos(angle) * out;
        local[second] = piece.at[second] + Math.sin(angle) * out;
        return [(local.x - middle.x) * scale, (local.y - middle.y) * scale, (local.z - middle.z) * scale];
      };
      const thick = Math.max(piece.half, 0.035 / scale);
      if (piece.line.length === 1 && piece.line[0][0] === 0) {         // a bead
        const [atX, atY, atZ] = place(0, piece.line[0][1], 0);
        shapes.push(RAPIER.ColliderDesc.ball(thick * scale).setTranslation(atX, atY, atZ));
        continue;
      }
      // (A finely drawn wall is followed by every other point: fewer pieces.)
      const line = piece.line.length > 4 ? piece.line.filter((point, index) => index % 2 === 0 || index === piece.line.length - 1) : piece.line;
      for (let index = 0; index < Math.max(1, line.length - 1); index++) {
        const from = line[index];
        const to = line[index + 1] ?? from;
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const section = length
          ? [from, to].flatMap(([out, height]) => {
            const acrossOut = -(to[1] - from[1]) / length * thick;
            const acrossUp = (to[0] - from[0]) / length * thick;
            return [[out + acrossOut, height + acrossUp], [out - acrossOut, height - acrossUp]];
          })
          : [[from[0] - thick, from[1]], [from[0] + thick, from[1]], [from[0], from[1] - thick], [from[0], from[1] + thick]];
        for (let sector = 0; sector < SECTORS; sector++) {
          const list = [];
          for (const angle of [sector / SECTORS * TAU, (sector + 1) / SECTORS * TAU]) {
            for (const [out, height] of section) list.push(...place(Math.max(0, out), height, angle));
          }
          hull(list);
        }
      }
    }
    return shapes;
  }

  shapeKey(model) { return `${model.size} ${model.shell && model.lidOpen ? 'open' : ''} ${model.parts.lid?.visible === false ? 'bare' : ''}`; }

  // Builds (or builds again, after a change of size or of lid) a thing's shape.
  shape(record) {
    const { model, body } = record;
    const scale = model.size * model.base;
    for (const collider of record.colliders) this.space.removeCollider(collider, false);
    let shapes;
    if (model.shell) shapes = this.walledShapes(model, scale);
    else {
      const points = this.points(model);
      for (let index = 0; index < points.length; index++) points[index] *= scale;
      const desc = points.length >= 12 ? RAPIER.ColliderDesc.convexHull(outermost(points)) : null;
      shapes = [desc ?? RAPIER.ColliderDesc.ball(Math.max(0.15, model.size * 0.3))];
    }
    const friction = model.toy?.stone ? 0.85 : model.toy?.id === 'marble' ? 0.25 : 0.65;
    record.colliders = shapes.map((desc) => this.space.createCollider(desc.setFriction(friction).setRestitution(0.05), body));
    const volume = record.colliders.reduce((sum, collider) => sum + collider.volume(), 0);
    record.volume = volume;
    const density = this.densityOf(model);
    for (const collider of record.colliders) collider.setDensity(density + ADDED_MASS);
    // (A flooded or emptied thing keeps its mass; only its weight in water changes.)
    record.builtDensity = density;
    body.recomputeMassPropertiesFromColliders();
    const half = [model.unit.x, model.unit.y, model.unit.z].map((side) => side * model.size / 2).sort((first, second) => first - second);
    record.area = Math.PI * Math.max(0.05, half[0]) * Math.max(0.05, half[1]);
    if (model.toy?.id === 'marble' || model.size3 < 0.6) body.enableCcd(true);
    record.shape = this.shapeKey(model);
    body.wakeUp();
  }

  densityOf(model) {
    if (!model.toy) return OWN_DENSITY;
    const own = DENSITY[model.toy.id] ?? (model.toy.float === 'float' ? 0.5 : model.toy.float === 'hang' ? 1 : OWN_DENSITY);
    return model.flood ? own + (FLOODED_DENSITY - own) * model.flood : own;
  }

  // ---- one step ----
  step(dt) {
    const began = performance.now();
    this.fit();
    this.space.timestep = dt;
    for (const record of this.records.values()) this.prepare(record, dt);
    this.space.step();
    for (const record of this.records.values()) this.settle(record, dt);
    this.rest();
    this.stepTime = performance.now() - began;
  }

  // How many pieces are moving (not asleep).
  stirring() {
    let awake = 0;
    for (const record of this.records.values()) {
      for (const body of this.bodiesOf(record)) if (body.isDynamic() && body.isEnabled() && !body.isSleeping()) awake++;
    }
    return awake;
  }

  // (`handled`: your hand keeps hold of a thing for a moment while you turn it.)
  modeOf(record) {
    const model = record.model;
    if (!model) return record.entry.dragged || record.handled > 0 ? 'held' : record.loose ? 'free' : 'fixed';
    return model.stowedIn ? 'stowed' : model.dragged || model.carried || model.covering || record.handled > 0 ? 'held' : 'free';
  }

  // Taking hold, letting go, and being shut away.
  change(record, mode) {
    const { entry, model } = record;
    const was = record.mode;
    record.mode = mode;
    record.fresh = false;             // it has been handled: it is where it is meant to be
    if (record.links) {
      for (const link of record.links) link.body.setEnabled(mode !== 'stowed');
      if (mode === 'held') {
        let nearest = record.links[Math.floor(record.links.length / 2)];
        for (const link of record.links) if (link.center.distanceToSquared(entry.center) < nearest.center.distanceToSquared(entry.center)) nearest = link;
        record.grip = nearest;
        record.gripAt = nearest.center.clone().sub(entry.center);
        nearest.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      } else if (record.grip) {
        record.grip.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        record.grip = null;
      }
      for (const link of record.links) link.body.wakeUp();
      if (model) model.falling = mode === 'free';
      return;
    }
    const body = record.body;
    if (was === 'stowed') body.setEnabled(true);
    if (mode === 'stowed') { body.setEnabled(false); return; }
    const center = entry.center;
    if (mode === 'held') {
      if (!model) record.loose = true;
      body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      body.setTranslation(center, true);
      record.heldVelocity?.set(0, 0, 0);
      this.wakeNear(record.last, entry.radii);
      return;
    }
    // Let go: it lies the way it was being held, and falls from there.
    if (model) {
      model.orient();
      model.lie.copy(model.group.quaternion);
      model.tumble.identity();
      model.twisted = 0;
      model.orient();
      model.falling = true;
    }
    body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    if (!model) body.recomputeMassPropertiesFromColliders(); // (it was part of the ground until now)
    body.setTranslation(center, true);
    body.setRotation(model ? model.lie : entry.turn, true);
    const thrown = record.heldVelocity ?? physicsScratch.point.set(0, 0, 0);
    if (thrown.length() > 4) thrown.setLength(4);
    if (model) thrown.add(model.velocity);    // (a float let go low down is given a push up)
    body.setLinvel(thrown, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    record.velocity.copy(thrown);
    model?.velocity.copy(thrown);
    record.lastTurn.copy(model ? model.lie : entry.turn);
    record.last.copy(center);
    record.still = 0;
  }

  prepare(record, dt) {
    const { entry, model } = record;
    if (record.handled > 0) record.handled -= dt;
    const mode = this.modeOf(record);
    if (mode !== record.mode) this.change(record, mode);
    if (model && model.flood !== record.flood) {          // taking in water: it is not at rest
      record.flood = model.flood;
      for (const body of this.bodiesOf(record)) body.wakeUp();
    }
    if (model && record.shape !== (record.links ? `${model.size}` : this.shapeKey(model))) {
      if (record.links) this.resizeLinks(record);
      else this.shape(record);
    }
    if (record.links) { this.prepareLinks(record, dt); return; }
    const body = record.body;
    const center = entry.center;
    if (mode === 'stowed') return;
    if (mode === 'held') {
      model?.draw();
      const moved = center.distanceToSquared(record.last);
      if (moved > 4) body.setTranslation(center, true);       // put somewhere else at once
      body.setNextKinematicTranslation(center);
      body.setNextKinematicRotation(entry.turn);
      (record.heldVelocity ??= new THREE.Vector3()).subVectors(center, record.last).divideScalar(dt);
      if (moved > 1e-4) this.wakeNear(center, entry.radii);
      record.last.copy(center);
      return;
    }
    const moved = center.distanceToSquared(record.last) > 1e-8;
    if (mode === 'fixed') {
      if (moved) {
        body.setTranslation(center, true);
        this.wakeNear(record.last, entry.radii);
        record.last.copy(center);
      }
      return;
    }
    if (record.fresh) this.clearRoom(record);
    if (moved || record.fresh) {                              // put somewhere else by hand or by code
      body.setTranslation(center, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (!record.fresh) this.wakeNear(record.last, entry.radii);
      record.last.copy(center);
      record.still = 0;
    }
    record.fresh = false;
    const lie = model ? model.lie : entry.turn;
    if (Math.abs(lie.dot(record.lastTurn)) < 0.999999) {      // turned by hand or by code
      body.setRotation(lie, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      record.lastTurn.copy(lie);
      record.still = 0;
    }
    if (model) {
      if (model.velocity.distanceToSquared(record.velocity) > 1e-8) {
        body.setLinvel(model.velocity, true);
        record.velocity.copy(model.velocity);
      }
      if (model.spin) {
        const turning = body.angvel();
        body.setAngvel({ x: turning.x, y: turning.y + model.spin, z: turning.z }, true);
        model.spin = 0;
      }
    }
    if (body.isSleeping() && !(model?.pop > 0)) return;
    this.water(record, dt);
  }

  // The water: it holds things up, holds them back, and carries the light ones home.
  water(record, dt) {
    const { entry, model, body } = record;
    const center = entry.center;
    const half = Math.max(0.05, entry.span.y / 1.1);
    const submerged = clamp((waterTop() - (center.y - half)) / (2 * half), 0, 1);
    const density = model ? this.densityOf(model) : ROCK_DENSITY;
    body.setGravityScale((density - submerged) / ((record.builtDensity ?? ROCK_DENSITY) + ADDED_MASS), false);
    const speed = record.velocity.length();
    const mass = body.mass() || 1;
    const atTop = submerged < 1 ? 1.6 : 0;                    // the surface takes the bob out of it
    const nearlyStill = speed < 0.6 ? 2.5 : 0;                // the last shiver dies, and a pile sleeps
    body.setLinearDamping(0.35 + atTop + nearlyStill + WATER_DRAG * (record.area ?? entry.radii.x * entry.radii.z * 2.5) * speed / mass);
    const turning = body.angvel();
    body.setAngularDamping(1.4 + atTop + nearlyStill + 0.35 * Math.hypot(turning.x, turning.y, turning.z));
    if (!model || model.buoyancy === 'sink') return;
    // A gentle current brings floating and hanging things back to where they were.
    const push = physicsScratch.other.set(0, 0, 0);
    const awayX = model.home.x - center.x;
    const awayZ = model.home.z - center.z;
    if (Math.hypot(awayX, awayZ) > 0.6) push.set(clamp(awayX, -3, 3) * 0.55, 0, clamp(awayZ, -3, 3) * 0.55);
    if (model.buoyancy === 'hang') {
      const awayY = model.home.y - center.y;
      if (Math.abs(awayY) > 0.2) push.y = clamp(awayY, -1.6, 1.6) * 1.8;
    }
    if (model.pop > 0) {                                      // let go low down: it shoots back up
      model.pop -= dt;
      push.y += 7;
      if (center.y >= model.home.y - 0.6) { model.pop = 0; model.surfaced = true; }
    }
    if (push.lengthSq() > 0) {
      const velocity = body.linvel();
      body.setLinvel({ x: velocity.x + push.x * dt, y: velocity.y + push.y * dt, z: velocity.z + push.z * dt }, true);
    }
    this.poise(record, dt);
  }

  // A floating thing rights itself to the way it naturally lies.
  poise(record, dt) {
    const { model, body } = record;
    const poise = POISE[model.toy?.id];
    if (!poise || model.flood > 0.5) return;
    const { axis, other } = physicsScratch;
    axis.set(...(poise.up ?? poise.flat)).applyQuaternion(model.lie);
    if (poise.up) other.set(0, 1, 0);
    else {
      other.set(axis.x, 0, axis.z);
      if (other.lengthSq() < 1e-4) other.set(1, 0, 0);
      other.normalize();
    }
    const off = axis.angleTo(other);
    if (off < 0.06) return;
    axis.cross(other);
    if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
    axis.normalize().multiplyScalar(off * 9 * dt);
    const turning = body.angvel();
    body.setAngvel({ x: turning.x + axis.x, y: turning.y + axis.y, z: turning.z + axis.z }, true);
  }

  // After the step: where everything now is.
  settle(record, dt) {
    const { entry, model } = record;
    if (record.links) { this.settleLinks(record, dt); return; }
    const body = record.body;
    if (record.mode !== 'free') {
      if (record.mode === 'fixed') return;
      if (model) model.falling = false;
      else this.draw(record);
      return;
    }
    if (body.isSleeping()) {
      if (model) model.falling = false;
      record.still = 1;
      return;
    }
    const turn = body.rotation();
    const speed = this.rein(body, entry.center, dt);
    const velocity = body.linvel();
    record.velocity.set(velocity.x, velocity.y, velocity.z);
    this.keepInside(record);
    record.last.copy(entry.center);
    const turning = body.angvel();
    if (speed < 0.6 && Math.hypot(turning.x, turning.y, turning.z) < 1.2) record.still += dt;
    else record.still = 0;
    if (model) {
      model.velocity.copy(record.velocity);
      model.lie.set(turn.x, turn.y, turn.z, turn.w);
      record.lastTurn.copy(model.lie);
      model.draw();                 // (where it is drawn is also where arms feel its walls)
      if (model.buoyancy !== 'sink' || record.still > 0.2) model.falling = false;
      else if (speed > 1.6) model.falling = true;
    } else {
      entry.turn.set(turn.x, turn.y, turn.z, turn.w);
      record.lastTurn.copy(entry.turn);
      this.draw(record);
    }
  }

  // A big heap never quite stops shivering by itself: one stone or other in it is
  // always twitching, and one twitch keeps the whole heap awake. When nothing has
  // really moved for half a second and nearly all of it has lain still for two,
  // the whole of it is laid to rest at the same moment. (Never a part of it: a
  // sleeping stone among waking ones is thrown out when they wake it.)
  rest() {
    const lying = [];
    let long = 0;
    for (const record of this.records.values()) {
      if (record.links || record.mode !== 'free' || record.body.isSleeping()) continue;
      if (record.model && record.model.buoyancy !== 'sink') continue; // the water still moves it
      if (record.still < 0.5) return; // falling, rolling or just let go
      lying.push(record.body);
      if (record.still > 2) long++;
    }
    if (long && long >= lying.length * 0.95) for (const body of lying) body.sleep();
  }

  // Takes `center` (where a piece was before the step) to where it is now. A small
  // thing squeezed in a crowd can be shot out of it absurdly fast, which water
  // would never allow: it goes no further in a step than something fast could.
  // Gives back its speed.
  rein(body, center, dt) {
    const at = body.translation();
    const velocity = body.linvel();
    let speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    if (speed > TOP_SPEED) {
      body.setLinvel({ x: velocity.x * TOP_SPEED / speed, y: velocity.y * TOP_SPEED / speed, z: velocity.z * TOP_SPEED / speed }, true);
      speed = TOP_SPEED;
    }
    const moved = Math.hypot(at.x - center.x, at.y - center.y, at.z - center.z);
    if (moved > TOP_SPEED * dt) {
      center.lerp(physicsScratch.point.set(at.x, at.y, at.z), TOP_SPEED * dt / moved);
      body.setTranslation(center, true);
    } else center.set(at.x, at.y, at.z);
    return speed;
  }

  // Nothing ever ends up outside the glass or under the sand, whatever pushed it.
  keepInside(record) {
    const center = record.entry.center;
    const floor = this.world.floorHeight(center.x, center.z);
    if (Math.abs(center.x) <= TANK.width / 2 && Math.abs(center.z) <= TANK.depth / 2
      && center.y > floor - 0.2 && center.y <= TANK.height + 0.4 && Number.isFinite(center.x + center.y + center.z)) return;
    if (!Number.isFinite(center.x + center.y + center.z)) center.copy(record.last);
    this.world.keepIn(center, Math.min(1, record.entry.radii.y));
    record.body.setTranslation(center, true);
    record.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    record.velocity.set(0, 0, 0);
  }

  // A rock's drawn shape follows it.
  draw(record) {
    const { entry } = record;
    for (const mesh of [entry.mesh, entry.rim]) {
      mesh.position.copy(entry.center);
      if (mesh !== entry.mesh) mesh.quaternion.copy(entry.turn);
    }
    refreshSpan(entry);
  }

  // ---- chains, ropes, ribbons ----
  resizeLinks(record) {
    for (const link of record.links) this.space.removeRigidBody(link.body);
    record.grip = null;
    this.addLinks(record);
    record.mode = 'free';
    record.last.copy(record.entry.center);
  }

  prepareLinks(record, dt) {
    const { entry, model } = record;
    const center = entry.center;
    if (record.mode === 'stowed') return;
    if (record.fresh) { this.clearRoom(record); record.fresh = false; }
    const moved = center.distanceToSquared(record.last) > 1e-8;
    if (moved && record.mode !== 'held') {                    // moved all of a piece
      const shift = physicsScratch.other.subVectors(center, record.last);
      for (const link of record.links) {
        link.center.add(shift);
        this.world.keepIn(link.center, link.radius);
        link.body.setTranslation(link.center, true);
        link.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
    record.last.copy(center);
    if (record.mode === 'held' && record.grip) {
      record.gripAt.multiplyScalar(Math.exp(-3 * dt));
      record.grip.body.setNextKinematicTranslation(physicsScratch.point.copy(center).add(record.gripAt));
    }
    const push = model.velocity.distanceToSquared(record.velocity) > 1e-8
      ? physicsScratch.other.subVectors(model.velocity, record.velocity) : null;
    const density = this.densityOf(model);
    for (const link of record.links) {
      const body = link.body;
      if (push) {
        const velocity = body.linvel();
        body.setLinvel({ x: velocity.x + push.x * 0.6, y: velocity.y + push.y * 0.6, z: velocity.z + push.z * 0.6 }, true);
      }
      if (body.isSleeping()) continue;
      body.setGravityScale((density - 1) / (density + ADDED_MASS), false);
      const velocity = body.linvel();
      const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
      body.setLinearDamping(1.2 + WATER_DRAG * link.area * speed / (body.mass() || 1));
      body.setAngularDamping(5);
      if (model.buoyancy === 'hang' && record.mode === 'free') {
        const awayX = clamp(model.home.x - center.x, -2, 2);
        const awayZ = clamp(model.home.z - center.z, -2, 2);
        const awayY = clamp(model.home.y - center.y, -1.6, 1.6);
        if (Math.hypot(awayX, awayY, awayZ) > 0.5) {
          body.setLinvel({ x: velocity.x + awayX * 0.5 * dt, y: velocity.y + awayY * 1.8 * dt, z: velocity.z + awayZ * 0.5 * dt }, true);
        }
      }
    }
    if (push) record.velocity.copy(model.velocity);
  }

  settleLinks(record, dt) {
    const { model, entry } = record;
    if (record.mode === 'stowed') return;
    let awake = false;
    let speed = 0;
    for (const link of record.links) {
      if (link.body.isSleeping()) continue;
      awake = true;
      const turn = link.body.rotation();
      link.turn.set(turn.x, turn.y, turn.z, turn.w);
      if (link.body.isDynamic()) speed = Math.max(speed, this.rein(link.body, link.center, dt));
      else link.center.copy(link.body.translation());        // the piece in your hand
      const at = link.center;
      if (at.y < this.world.floorHeight(at.x, at.z) - 0.1 || Math.abs(at.x) > TANK.width / 2 || Math.abs(at.z) > TANK.depth / 2) {
        this.world.keepIn(link.center, link.radius);
        link.body.setTranslation(link.center, true);
        link.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
    if (record.mode === 'free') {
      if (speed < 0.45) record.still += dt;
      else record.still = 0;
      if (!awake || model.buoyancy !== 'sink' || record.still > 0.2) model.falling = false;
      else if (speed > 1.6) model.falling = true;
      // Joints never quite stop shivering by themselves: a chain that has all
      // but lain still this long is laid to rest, and so is a ribbon that has
      // stopped where it hangs (the current that stirs it is only drawn).
      const settled = model.buoyancy === 'sink' || entry.center.distanceTo(model.home) < 1.5;
      if (awake && settled && record.still > 1.5) for (const link of record.links) link.body.sleep();
    } else model.falling = false;
    if (awake) { this.measure(record); model.draw(); }
    record.velocity.set(0, 0, 0);
    model.velocity.set(0, 0, 0);
  }

  // The middle and the reach of a thing made of links.
  measure(record) {
    const { entry, links } = record;
    if (record.mode !== 'held') {
      entry.center.set(0, 0, 0);
      for (const link of links) entry.center.add(link.center);
      entry.center.divideScalar(links.length);
      record.last.copy(entry.center);
    }
    let reachX = 0.3;
    let reachY = 0.3;
    let reachZ = 0.3;
    for (const link of links) {
      reachX = Math.max(reachX, Math.abs(link.center.x - entry.center.x) + link.radius);
      reachY = Math.max(reachY, Math.abs(link.center.y - entry.center.y) + link.radius);
      reachZ = Math.max(reachZ, Math.abs(link.center.z - entry.center.z) + link.radius);
    }
    entry.radii.set(reachX, reachY, reachZ);
    refreshSpan(entry);
  }

  // ---- neighbours ----
  // A thing new to the tank starts above whatever is already where it was put,
  // so that it lands on it and is not wedged inside it.
  clearRoom(record) {
    const entry = record.entry;
    const center = entry.center;
    if (record.model.stowedIn || record.model.dragged || record.model.carried) return;
    const reach = entry.radii;
    for (let round = 0; round < 40; round++) {
      let above = -Infinity;
      for (const other of this.records.values()) {
        if (other === record || other.fresh || other.mode === 'stowed') continue;
        const near = other.entry;
        const span = near.span;
        if (Math.abs(near.center.x - center.x) >= (span.x + reach.x) * 0.8 || Math.abs(near.center.z - center.z) >= (span.z + reach.z) * 0.8) continue;
        if (Math.abs(near.center.y - center.y) >= (span.y + reach.y) * 0.85) continue;
        above = Math.max(above, near.center.y + span.y * 0.9 + reach.y);
      }
      if (above === -Infinity) return;
      center.y = above + 0.05;
      if (center.y > TANK.height - reach.y) break;
    }
    // No room above: somewhere else along the sand.
    center.set((Math.random() - 0.5) * (TANK.width - 4), TANK.height - 1 - reach.y, (Math.random() - 0.5) * (TANK.depth - 4));
    if (record.links) return;
    record.model.home.x = center.x;
    record.model.home.z = center.z;
  }

  // Wakes what was resting on or against something that has gone.
  wakeNear(center, reach) {
    for (const record of this.records.values()) {
      if (record.mode !== 'free') continue;
      const near = record.entry;
      if (Math.abs(near.center.x - center.x) > near.span.x + reach.x + 0.4) continue;
      if (Math.abs(near.center.z - center.z) > near.span.z + reach.z + 0.4) continue;
      if (near.center.y < center.y - near.span.y - reach.y - 0.4) continue;
      for (const body of this.bodiesOf(record)) body.wakeUp();
      record.still = 0;
    }
  }

  // ---- by your hand ----
  // Turns a thing (a quaternion about its own middle). A thing lying by itself
  // is lifted a little and kept for a moment, so that several turns add up, and
  // then let go to settle the way its weight takes it.
  rotate(entry, turn) {
    const record = this.records.get(entry);
    if (!record || record.links || record.mode === 'stowed') return false;
    const { model } = record;
    const before = entry.span.y;
    const gripped = !!(model ? model.dragged || model.carried || model.covering : entry.dragged);
    if (model) {
      if (gripped) model.tumble.premultiply(turn);
      else model.lie.premultiply(turn);
      model.draw();
    } else {
      entry.turn.premultiply(turn);
      record.loose = true;
      this.draw(record);
    }
    if (!gripped) {
      entry.center.y += Math.max(0, entry.span.y - before) + (record.handled > 0 ? 0 : 0.25);
      record.handled = 1.2;
    }
    return true;
  }

  // Puts one of the tank's own rocks where a saved tank had it.
  placeRock(entry, pose) {
    const record = this.records.get(entry);
    if (!record || !pose) return;
    record.loose = true;
    entry.center.fromArray(pose);
    entry.turn.fromArray(pose, 3);
    record.mode = 'free';
    record.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    record.body.recomputeMassPropertiesFromColliders();
    record.body.setTranslation(entry.center, true);
    record.body.setRotation(entry.turn, true);
    record.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    record.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    record.last.copy(entry.center);
    record.lastTurn.copy(entry.turn);
    this.draw(record);
  }

  // A rock taken back into the ground (a saved tank from before it was moved).
  fixRock(entry) {
    const record = this.records.get(entry);
    if (!record || !record.loose) return;
    record.loose = false;
    record.mode = 'fixed';
    record.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    entry.turn.identity();
    record.body.setRotation(entry.turn, true);
    record.lastTurn.copy(entry.turn);
    entry.rim.quaternion.identity();
    entry.span.copy(entry.radii);
    record.last.set(Infinity, 0, 0);                          // so that its place is taken up again
  }

  // A thing put back exactly as a saved tank had it (`links`: a chain or rope's pieces).
  keep(entry, links) {
    const record = this.records.get(entry);
    if (!record) return;
    const { model } = record;
    record.fresh = false;
    if (record.links) {
      if (links?.length === record.links.length * 7) {
        record.links.forEach((link, index) => {
          link.center.fromArray(links, index * 7);
          link.turn.fromArray(links, index * 7 + 3);
          link.body.setTranslation(link.center, true);
          link.body.setRotation(link.turn, true);
          link.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        });
        this.measure(record);
        model.draw();
      }
      return;
    }
    record.body.setTranslation(entry.center, true);
    record.body.setRotation(model.lie, true);
    record.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    record.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    record.last.copy(entry.center);
    record.lastTurn.copy(model.lie);
    record.velocity.set(0, 0, 0);
    model.velocity.set(0, 0, 0);
  }

  pose(entry) {
    return this.records.get(entry)?.loose ? [...entry.center.toArray(), ...entry.turn.toArray()] : null;
  }

  // For tests and timing.
  report() {
    let bodies = 0;
    for (const record of this.records.values()) bodies += this.bodiesOf(record).length;
    return { things: this.records.size, bodies, awake: this.stirring(), colliders: this.space.colliders.len(), ms: Math.round(this.stepTime * 100) / 100 };
  }
}

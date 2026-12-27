// The whole animal: where its body is, how it travels, and what each arm is told.

// The four panes of glass, for climbing: which way each one lies from the middle
// of the tank, how the octopus turns to lie on it, and which way is its right.
const GLASS_WALLS = {
  front: { side: 'front', axis: 'z', other: 'x', sign: 1, yaw: 0, along: 1 },
  back: { side: 'back', axis: 'z', other: 'x', sign: -1, yaw: Math.PI, along: -1 },
  left: { side: 'left', axis: 'x', other: 'z', sign: -1, yaw: -Math.PI / 2, along: 1 },
  right: { side: 'right', axis: 'x', other: 'z', sign: 1, yaw: Math.PI / 2, along: -1 },
};
const wallHalf = (axis) => (axis === 'x' ? TANK.width : TANK.depth) / 2;

// Is this spot inside a den in a hide (or up to `before` in front of its door)?
// `half` is half its width, `depth` how far in from the door, `roof` how high.
function inDen(home, spot, before = 0, over = 0) {
  const ahead = (spot.x - home.door.x) * home.out.x + (spot.z - home.door.z) * home.out.z;
  const aside = Math.abs((spot.x - home.door.x) * home.out.z - (spot.z - home.door.z) * home.out.x);
  return ahead < before && ahead > -home.depth && aside < home.half && spot.y < home.roof + over;
}

class Octopus {
  constructor(scene, world, profile, start = new THREE.Vector3(0, 2, 2)) {
    this.world = world;
    this.profile = profile;
    this.time = 0;
    this.group = new THREE.Group();
    scene.add(this.group);

    const look = profile.look;
    const outline = makeOutlineMaterial(look.outline, 0.055 * profile.body.scale);
    this.materials = {
      skin: makeSkinMaterial(look),
      web: makeSkinMaterial(look, { side: THREE.DoubleSide, paleBack: true }),
      collar: makeSkinMaterial(look, { side: THREE.DoubleSide }),
      lid: makeSkinMaterial(look),              // round the eyes, so they can darken on their own
      outline,
      sucker: makeSkinMaterial({ ...look, pattern: 'plain', skin: look.suckerRim, belly: look.sucker }, { side: THREE.DoubleSide }),
    };

    this.position = start.clone();
    this.position.y = world.surfaceHeight(start.x, start.z) + profile.motion.rideHeight;
    this.velocity = new THREE.Vector3();
    this.heading = 0;
    // 'settle', 'crawl', 'swim', 'land', 'pounce', 'chase', 'strike', 'hover', 'squeeze' or 'climb'
    this.mode = 'settle';
    this.narrow = 0;               // 0 = its own shape, 1 = squeezed thin
    this.passage = null;           // while squeezing through the gap
    this.climbing = null;          // while on the glass
    this.near = { share: 0, other: 0, x: 0, y: 0, z: 0, distance: 0 };
    this.goal = new THREE.Vector3().copy(this.position);
    this.focus = new THREE.Vector3(0, 6, 30);
    this.trail = new THREE.Vector3(0, -1, 0);
    this.travel = new THREE.Vector3(0, 0, 1);
    this.pose = null;              // 'flatfish' or 'lionfish' while a mimic copies one
    this.flat = 0;                 // 1 = body pressed flat, gliding like a flatfish
    this.swimBlend = 0;
    this.pulse = 0;
    this.jetClock = 0;
    this.pushClock = 0;
    this.weight = 1;               // 1 = resting on things, small = free in open water
    this.excitement = 0;
    this.normalSpeed = 1;          // the arm speed slider, 1 = 100%
    this.arrived = true;
    this.gait = 'crawl';           // or 'stalk', creeping up on prey
    this.hunger = 0.55;            // 0 = full, 1 = very hungry
    this.meal = null;              // the food it is holding
    this.prey = null;              // the food it is after
    this.strikeAim = new THREE.Vector3(0, 0, 1);
    this.things = null;            // where leftovers go; the brain sets it
    this.webBoost = 0;
    // Set by what it is doing; each is eased so nothing jumps.
    this.raise = 0;                // extra height off the sand
    this.raised = 0;
    this.openFront = 0;            // 1 = front of the web drawn back, to show what is under it
    this.opened = 0;
    this.crouch = 0;               // 1 = pulled down low (hiding, sleeping)
    this.crouched = 0;
    this.within = false;           // inside the hide it dens in
    this.underRoof = null;
    this.denned = 0;               // 1 = lying in there, its body laid back
    this.faceOn = false;           // turn right round to what it is looking at
    this.grasped = null;           // the thing its arms are holding: { entry, arms }
    this.mood = 'calm';            // what its skin shows (62_skin.js)
    this.skinMood = '';
    this.skinClock = 0;
    this.skinWord = '';
    this.matching = 'the sand';
    this.flash = 0;                // seconds of a startled colour
    this.shut = 0;                 // 1 = eyes closed
    this.shutting = 0;
    this.bumpiness = 0.7;
    this.ringColour = new THREE.Color(profile.skin.ring);
    this.situationNow = null;      // set by what it is doing, for the status line
    this.memory = { spot: 0, solved: {} }; // what this one has learnt
    this.ink = profile.ink.clouds;
    this.turn = new THREE.Quaternion();
    this.bodySpheres = [{ center: new THREE.Vector3(), radius: 0 }, { center: new THREE.Vector3(), radius: 0 }];

    this.body = new OctopusBody(profile, this.group, this.materials);
    this.body.crown.position.copy(this.position);
    this.updateBodySpheres();

    this.suckerGeometry = makeSuckerGeometry(look);
    this.arms = Array.from({ length: profile.arms.count }, (unused, index) => new OctopusArm(index, this));
    for (const arm of this.arms) {
      arm.layOut(this, world);
      arm.buildMeshes(this.group, this.materials.skin, outline, this.materials.sucker, this.suckerGeometry);
    }
    this.lastPosition = new THREE.Vector3();
    this.lastQuaternion = new THREE.Quaternion();
    this.keptPosition = new THREE.Vector3();
    this.keptQuaternion = new THREE.Quaternion();
    for (let step = 0; step < 240; step++) this.update(1 / 60);
    this.remember();
  }

  // ---- drawing between steps ----

  remember() {
    for (const arm of this.arms) arm.remember();
    this.lastPosition.copy(this.body.crown.position);
    this.lastQuaternion.copy(this.body.crown.quaternion);
  }

  // Puts the head back where the simulation has it, after a frame is drawn.
  restore() {
    this.body.crown.position.copy(this.keptPosition);
    this.body.crown.quaternion.copy(this.keptQuaternion);
  }

  dispose() {
    this.ungrasp();
    if (this.meal) Object.assign(this.meal.food, { held: false, holder: null });
    this.group.removeFromParent();
    this.group.traverse((thing) => thing.geometry?.dispose());
    for (const material of Object.values(this.materials)) material.dispose();
  }

  // ---- where the arms join and which way their suckers face ----

  radial(angle, out) {
    out.set(Math.sin(angle), 0, Math.cos(angle)).applyQuaternion(this.body.crown.quaternion);
    return out;
  }

  // With something under its mouth to be seen, the arms shift back round the
  // body, the front pair most, leaving a window in front.
  splay(angle) {
    const fromFront = Math.atan2(Math.sin(angle), Math.cos(angle));
    return Math.sign(fromFront) * (Math.PI - Math.abs(fromFront)) * 0.25 * this.opened;
  }

  armBase(arm, base, direction, oral) {
    const angle = arm.angle + this.splay(arm.angle);
    const sine = Math.sin(angle);
    const cosine = Math.cos(angle);
    const ring = this.body.headRadius * 0.56;
    const swim = this.swimBlend;
    const turn = this.body.crown.quaternion;
    const shape = this.body.crown.scale;
    base.set(sine * ring * shape.x, -this.body.headRadius * 0.08, cosine * ring * shape.z).applyQuaternion(turn).add(this.body.crown.position);
    direction.set(sine * lerp(1, 0.28, swim), lerp(-0.4, -1, swim), cosine * lerp(1, 0.28, swim)).normalize().applyQuaternion(turn);
    oral.set(-sine * swim, -(1 - swim) - 0.001, -cosine * swim).normalize().applyQuaternion(turn);
    oral.addScaledVector(direction, -oral.dot(direction)).normalize();
  }

  suckerSide(arm, out) {
    if (['swim', 'chase', 'strike'].includes(this.mode)) return this.radial(arm.angle, out).negate();
    if (this.mode === 'climb') { // toward the pane it is on
      const { axis, sign } = this.climbing.wall;
      out.set(0, 0, 0)[axis] = sign;
      return out;
    }
    return out.set(0, -1, 0);
  }

  updateBodySpheres() {
    const crown = this.body.crown;
    const [head, mantle] = this.bodySpheres;
    const thinner = 1 - 0.3 * this.narrow;
    head.center.set(0, this.body.headRadius * 0.45, 0).applyQuaternion(crown.quaternion).add(crown.position);
    head.radius = this.body.headRadius * 0.95 * thinner;
    const mantleMesh = this.body.mantle;
    mantle.center.set(0, this.body.mantleLength * 0.55, 0)
      .applyQuaternion(mantleMesh.quaternion).add(mantleMesh.position).multiply(crown.scale)
      .applyQuaternion(crown.quaternion).add(crown.position);
    mantle.radius = this.body.mantleWidth * 0.95 * thinner;
  }

  pushOutOfBody(point, radius) {
    let touched = false;
    for (const sphere of this.bodySpheres) {
      const room = sphere.radius + radius * 0.6;
      const distanceSquared = point.distanceToSquared(sphere.center);
      if (distanceSquared < room * room && distanceSquared > 1e-6) {
        point.sub(sphere.center).multiplyScalar(room / Math.sqrt(distanceSquared)).add(sphere.center);
        touched = true;
      }
    }
    return touched;
  }

  // ---- orders from the brain ----

  crawlTo(point, gait = 'crawl') {
    // Up the glass or high in the water, it comes down first.
    // Measured from the same ground it rides on: beside a tall rock that is the
    // rock, and judging from the sand instead made it float down for ever.
    const above = this.position.y - this.groundBelow();
    if (this.mode === 'climb' || above > 3.8) {
      if (this.mode !== 'land') this.parachute();
      return;
    }
    for (const arm of this.arms) if (['trail', 'spread', 'strike', 'wrap', 'climb', 'thread'].includes(arm.activity)) arm.start('rest');
    this.gait = gait;
    this.goal.copy(point);
    this.mode = 'crawl';
    this.arrived = false;
  }

  swimTo(point) {
    this.goal.copy(point);
    this.goal.x = clamp(point.x, -TANK.width / 2 + 3.5, TANK.width / 2 - 3.5);
    this.goal.z = clamp(point.z, -TANK.depth / 2 + 3.5, TANK.depth / 2 - 3.5);
    this.mode = 'swim';
    this.arrived = false;
    this.jetClock = 0;
    this.cruise = clamp(this.position.y + 3.5 + Math.random() * 2.5, 5, TANK.height - 3.5);
    this.gait = 'crawl';
    for (const arm of this.arms) if (!arm.holding) arm.start('trail');
  }

  settle() {
    this.gait = 'crawl';
    if (['swim', 'hover', 'climb', 'chase', 'strike'].includes(this.mode)) this.parachute();
    else if (this.mode === 'crawl' || this.mode === 'pounce') this.mode = 'settle';
    else if (this.mode === 'squeeze') { this.mode = 'settle'; this.armsDo('rest'); }
  }

  // Drifts down with arms and web spread.
  parachute() {
    this.mode = 'land';
    this.landClock = 0;
    this.arrived = false;
    this.armsDo('spread');
  }

  // Holds itself in mid-water, near something floating.
  hoverAt(point) {
    if (this.mode !== 'hover') {
      this.mode = 'hover';
      this.jetClock = 0;
      this.armsDo('rest');
    }
    this.goal.copy(point);
    this.arrived = false;
  }

  // Goes through the gap between the tall stones; `direction` is +1 or -1 along z.
  startSqueeze(direction) {
    this.mode = 'squeeze';
    this.arrived = false;
    this.velocity.set(0, 0, 0);
    this.passage = { direction, clock: 0, sent: 0 };
    this.armsDo('trail', { situation: 'crawl' });
  }

  // Two arms first, then two more, then two more.
  threadArms(pair) {
    const floor = this.world.floorHeight(GAP.x, GAP.z);
    for (const index of [pair, this.arms.length - 1 - pair]) {
      const arm = this.arms[index];
      if (arm.holding) continue;
      const target = new THREE.Vector3(GAP.x + (index < 4 ? 0.12 : -0.12), floor + 0.35 + pair * 0.25, GAP.z + this.passage.direction * 3.2);
      arm.start('thread', { target, situation: 'crawl' });
    }
  }

  // The sand at the foot of a pane, `along` it.
  floorAtWall(wall, along) {
    const spot = { [wall.axis]: wall.sign * (wallHalf(wall.axis) - 1), [wall.other]: along };
    return this.world.floorHeight(spot.x, spot.z);
  }

  // Up a pane of glass, holding with its suckers: the front one to show you, or
  // whichever one `prey` is on, following it.
  startClimb(side = 'front', prey = null) {
    const wall = GLASS_WALLS[side];
    this.mode = 'climb';
    this.arrived = false;
    const room = wallHalf(wall.other) - (prey ? 2.4 : 7);
    const along = clamp((prey ?? this).position[wall.other], -room, room);
    const floor = this.floorAtWall(wall, along);
    this.climbing = {
      wall, prey, along, height: prey ? Math.max(floor + 1.8, this.position.y) : floor + 2.2, top: TANK.height - 5.4,
      resting: 0, next: 0, last: null,
    };
    for (const arm of this.arms) if (!arm.holding) arm.start('climb', { target: this.holdSpot(arm), situation: 'crawl' });
  }

  // Where this arm would like its next hold on the glass.
  holdSpot(arm) {
    const reach = arm.length * 0.62;
    const { wall } = this.climbing;
    const room = wallHalf(wall.other) - 0.5;
    const floor = this.floorAtWall(wall, this.position[wall.other]) + 0.2;
    const spot = new THREE.Vector3();
    spot[wall.other] = clamp(this.position[wall.other] + wall.along * Math.sin(arm.angle) * reach, -room, room);
    spot[wall.axis] = wall.sign * (wallHalf(wall.axis) - 0.1);
    spot.y = clamp(this.position.y + Math.cos(arm.angle) * reach + 0.9, floor, TANK.height - 0.8);
    return spot;
  }

  // One arm at a time takes a new hold: whichever is furthest from where it should be.
  newHold() {
    let chosen = null;
    let furthest = 0;
    for (const arm of this.arms) {
      if (arm.holding || arm.activity === 'reach' || arm === this.climbing.last) continue;
      const off = arm.nodes[arm.segments].distanceTo(this.holdSpot(arm)) + Math.cos(arm.angle) * 0.6 + Math.random();
      if (off > furthest) { chosen = arm; furthest = off; }
    }
    if (chosen) chosen.start('climb', { target: this.holdSpot(chosen), situation: 'crawl' });
    this.climbing.last = chosen;
  }

  // An idle arm curls round a rock, model or toy.
  wrapAround(rock) {
    if (this.arms.filter((arm) => arm.activity === 'wrap').length >= 2) return;
    const arm = this.nearestArms(rock.center, 3).find((entry) => entry.activity === 'rest' || entry.activity === 'probe');
    if (arm && rock.center.distanceTo(arm.nodes[0]) < arm.length * 0.85) {
      arm.start('wrap', { rock, duration: 5 + Math.random() * 4 });
    }
  }

  // Every arm that is not holding food.
  armsDo(activity, options) {
    for (const arm of this.arms) if (!arm.holding) arm.start(activity, options);
  }

  // Stops arms that are busy, leaving swimming arms and held food alone.
  armsDoIdle() {
    for (const arm of this.arms) if (!['trail', 'spread'].includes(arm.activity) && !arm.holding) arm.start('rest');
  }

  // ---- taking hold of things ----

  // Arms take hold of a thing. It then goes wherever they hold it, until let go.
  grasp(entry, count = 3) {
    this.ungrasp();
    if (entry.thing.holder && entry.thing.holder !== this) return; // another has it
    const arms = this.nearestArms(entry.center, count);
    for (const arm of arms) arm.start('haul', { rock: entry, situation: 'carry' });
    entry.thing.carried = true;
    entry.thing.holder = this;
    this.grasped = { entry, arms };
  }

  // Moves what it holds toward a spot, never through the glass or the sand.
  holdAt(point, dt, rate = 4) {
    const held = this.grasped?.entry;
    if (!held) return;
    held.center.lerp(point, ease(rate, dt));
    const center = held.center;
    const span = held.span ?? held.radii;           // how far it reaches as it lies
    center.x = clamp(center.x, -TANK.width / 2 + span.x, TANK.width / 2 - span.x);
    center.z = clamp(center.z, -TANK.depth / 2 + span.z, TANK.depth / 2 - span.z);
    center.y = clamp(center.y, this.world.floorHeight(center.x, center.z) + span.y * 0.9, TANK.height - 0.3);
  }

  ungrasp() {
    if (!this.grasped) return;
    const { entry, arms } = this.grasped;
    entry.thing.holder = null;
    entry.thing.letGo();
    for (const arm of arms) if (arm.activity === 'haul') arm.start('rest');
    this.grasped = null;
  }

  // ---- the mouth (hunting and eating are in 65_meals.js) ----

  mouth(out) {
    return out.set(0, -this.body.headRadius * 0.35, 0).applyQuaternion(this.body.crown.quaternion).add(this.body.crown.position);
  }

  // The free arm that points most nearly at a spot, skipping `taken` ones.
  nearestArms(point, count) {
    const toward = new THREE.Vector3().subVectors(point, this.position).setY(0).normalize();
    const radial = new THREE.Vector3();
    return this.arms
      .filter((arm) => !arm.holding)
      .map((arm) => ({ arm, score: this.radial(arm.angle, radial).dot(toward) - (arm.activity === 'push' ? 2 : 0) }))
      .sort((first, second) => second.score - first.score)
      .slice(0, count)
      .map((entry) => entry.arm);
  }

  reachFor(point, hold = 1.2, situation = null) {
    const [arm] = this.nearestArms(point, 3).sort(() => Math.random() - 0.5);
    if (arm && arm.activity !== 'reach') arm.start('reach', { target: point, duration: hold, situation });
    return arm;
  }

  feel(point, count = 2, situation = null) {
    for (const arm of this.nearestArms(point, count + 1)) {
      if (arm.busy || Math.random() < 0.25) continue;
      const spot = point.clone();
      spot.x += (Math.random() - 0.5) * 1.4;
      spot.z += (Math.random() - 0.5) * 1.4;
      spot.y += (Math.random() - 0.3) * 0.9;
      arm.start('probe', { target: spot, duration: 1.8 + Math.random() * 2.8, situation });
    }
  }

  // Idle arms wander off and touch whatever is near them.
  fidget() {
    const arm = this.arms[Math.floor(Math.random() * this.arms.length)];
    if (arm.busy || arm.activity !== 'rest') return;
    const radial = this.radial(arm.angle + (Math.random() - 0.5) * 0.9, new THREE.Vector3());
    const spot = this.position.clone().addScaledVector(radial, arm.length * (0.45 + Math.random() * 0.4));
    spot.y = this.world.surfaceHeight(spot.x, spot.z) + (Math.random() < 0.3 ? 1.2 : 0.1);
    arm.start('probe', { target: spot, duration: 1.5 + Math.random() * 3 });
  }

  // ---- how fast ----

  situationOf(arm) {
    if (arm.situation) return arm.situation;
    if (this.mode === 'hover') return 'playing';
    if (arm.activity === 'trail' || arm.activity === 'spread') return 'swim';
    if (this.mode === 'crawl') return this.gait;
    if (arm.activity === 'rest') return 'rest';
    if (this.excitement > 0.15) return 'eager';
    return arm.activity === 'reach' ? 'reach' : 'explore';
  }

  // Slider speed, times how quick this kind is, times its share for the situation.
  speedFor(situation) {
    return this.normalSpeed * this.profile.motion.pace * (this.profile.tempo[situation] ?? 1);
  }

  // What most sets the arms' speed at this moment, for the status line.
  mainSituation() {
    if (this.situationNow && !this.meal) return this.situationNow;
    if (this.mode === 'pounce' || this.mode === 'strike') return 'strike';
    if (this.mode === 'swim' || this.mode === 'land' || this.mode === 'chase') return 'swim';
    if (this.mode === 'crawl') return this.gait;
    if (this.mode === 'squeeze' || this.mode === 'climb') return 'crawl';
    if (this.mode === 'hover') return 'playing';
    if (this.meal) return this.meal.arm.situation;
    const busy = this.arms.find((arm) => arm.activity !== 'rest');
    return busy ? this.situationOf(busy) : 'rest';
  }

  // ---- travelling ----

  // Where it is by the hide it dens in (`denAt`, creatures/octopus/30_den.js):
  // `within` once it has gone in by the mouth and until it is out again, and
  // `underRoof` the hide whose roof is not ground to it, from the doorstep on.
  feelDen() {
    const home = this.denAt?.door ? this.denAt : null;
    this.underRoof = null;
    if (!home) { this.within = false; return; }
    const homing = flatGap(this.goal, home) < 1.6;
    // (Once in, a push up against the roof does not put it out on top.)
    const inside = inDen(home, this.position, 0, this.within ? 1.5 : 0);
    this.within = inside && (this.within || homing);
    if (this.within || (homing && inDen(home, this.position, 3))) this.underRoof = this.denHide?.entry ?? null;
  }

  // Going in or out it keeps to the middle of the doorway, clear of the walls.
  keepToDoor(dt) {
    if (!this.underRoof) return;
    const { door, out } = this.denAt;
    const aside = (this.position.x - door.x) * out.z - (this.position.z - door.z) * out.x;
    const drift = this.velocity.x * out.z - this.velocity.z * out.x;
    const push = -clamp(aside, -1, 1) * 5 * dt - drift * ease(3, dt);
    this.velocity.x += out.z * push;
    this.velocity.z -= out.x * push;
  }

  // Inside its den and bound for somewhere else, it goes out by the door first.
  leavingBy(goal) {
    return this.within && !inDen(this.denAt, goal) && flatGap(goal, this.denAt) > 1.6 ? this.denAt.porch : null;
  }

  // The ground it rides on: what is under it, or just ahead if that is higher.
  groundBelow() {
    // In the hide it dens in, or on its way in, it goes along the floor inside, not over the roof.
    const skip = this.underRoof ?? undefined;
    return Math.max(
      this.within ? this.denAt.floor : -Infinity,
      this.world.surfaceHeight(this.position.x, this.position.z, skip),
      this.world.surfaceHeight(this.position.x + this.travel.x * 1.6, this.position.z + this.travel.z * 1.6, skip));
  }

  moveBody(dt) {
    const motion = this.profile.motion;
    const velocity = this.velocity;
    this.feelDen();
    const ground = this.groundBelow();
    const toGoal = new THREE.Vector3().subVectors(this.goal, this.position);
    const porch = ['crawl', 'swim', 'hover', 'pounce'].includes(this.mode) ? this.leavingBy(this.goal) : null;
    if (porch) toGoal.set(porch.x - this.position.x, 0, porch.z - this.position.z);
    let pulse = 0;

    if (this.mode === 'crawl') {
      toGoal.y = 0;
      const distance = toGoal.length();
      const wanted = toGoal.normalize();
      this.travel.copy(wanted);
      // Quicker arms, quicker crawl. A stalk is slow and careful.
      const gait = this.gait === 'stalk' ? Math.max(this.speedFor('stalk'), this.speedFor('crawl') * 0.5) : this.speedFor('crawl');
      this.schedulePushes(wanted, dt * gait);
      for (const arm of this.arms) {
        if (arm.activity === 'push' && arm.phase === 'shove') {
          const shove = new THREE.Vector3().subVectors(this.position, arm.anchor).setY(0).normalize();
          velocity.addScaledVector(shove, 2.0 * motion.crawlSpeed * gait * dt);
        }
      }
      velocity.addScaledVector(wanted, 1.3 * motion.crawlSpeed * gait * dt);
      this.keepToDoor(dt);
      if (distance < 0.9 && !porch) { this.mode = 'settle'; this.arrived = true; }
    }

    if (this.mode === 'pounce') {
      if (this.prey?.present) this.goal.copy(this.prey.position);
      this.pounceClock += dt;
      const quick = this.speedFor('strike') / 3.6;
      const over = porch ? toGoal.clone() : new THREE.Vector3(this.goal.x, this.goal.y + 0.8, this.goal.z).sub(this.position);
      velocity.addScaledVector(over, 15 * quick * quick * dt);
      velocity.multiplyScalar(Math.exp(-5 * quick * dt));
      this.travel.copy(over).setY(0).normalize();
      pulse = Math.max(0, Math.sin(Math.PI * this.pounceClock / 0.7));
      if (this.pounceClock > 1.5 / quick || (this.pounceClock > 0.5 && over.length() < 0.5)) {
        this.mode = 'settle';
        this.arrived = true;
      }
    } else if (this.mode === 'swim') {
      const flat = Math.hypot(toGoal.x, toGoal.z);
      // Climb while far off, come down as it gets close.
      toGoal.y = porch ? 0 : (flat > 5 ? this.cruise : this.goal.y + 2) - this.position.y;
      toGoal.y *= 2.4; // rise first, then travel
      const aim = toGoal.normalize();
      this.jetClock += dt;
      const phase = this.jetClock % motion.jetPeriod;
      if (phase < 0.8) {
        pulse = Math.sin(Math.PI * phase / 0.8);
        velocity.addScaledVector(aim, 11 * motion.jetStrength * pulse * dt);
      }
      velocity.multiplyScalar(Math.exp(-0.8 * dt)); // a glide between pulses
      velocity.y -= 0.35 * dt;
      if (velocity.lengthSq() > 0.3) this.travel.copy(velocity).normalize();
      this.trail.copy(this.travel).negate();
      if ((flat < 2.6 && !porch) || this.jetClock > 20) {
        this.mode = 'land';
        this.armsDo('spread');
        this.landClock = 0;
      }
    } else if (this.mode === 'chase') {
      pulse = this.moveChase(dt);
    } else if (this.mode === 'strike') {
      pulse = this.moveStrike(dt);
    } else if (this.mode === 'hover') {
      velocity.addScaledVector(toGoal, 2.2 * dt);
      velocity.multiplyScalar(Math.exp(-2.2 * dt));
      if (velocity.length() > 3.2) velocity.setLength(3.2);
      this.jetClock += dt;
      const phase = this.jetClock % motion.jetPeriod;
      if (phase < 0.6 && toGoal.length() > 0.8) pulse = 0.6 * Math.sin(Math.PI * phase / 0.6);
    } else if (this.mode === 'squeeze') {
      const passage = this.passage;
      passage.clock += dt;
      if (passage.sent < 3 && passage.clock > passage.sent * 1.3) this.threadArms(passage.sent++);
      const past = (this.position.z - GAP.z) * passage.direction; // below 0 before the gap
      const creeping = passage.clock < 3.6 ? 0 : Math.abs(past) < 1.4 ? 0.45 : 0.85;
      velocity.x = (GAP.x - this.position.x) * 1.5;
      velocity.z += (passage.direction * creeping - velocity.z) * ease(4, dt);
      velocity.y += (this.world.floorHeight(this.position.x, this.position.z) + 1.05 - this.position.y) * 11 * dt;
      velocity.y *= Math.exp(-5.5 * dt);
      this.trail.set(0, 0, -passage.direction);
      // Once through the middle, the leading arms drop back to follow.
      if (past > 0.6) for (const arm of this.arms) if (arm.activity === 'thread') arm.start('trail', { situation: 'crawl' });
      if (past > GAP.run) { this.mode = 'settle'; this.arrived = true; this.armsDo('rest'); }
      else if (passage.clock > 25) { this.mode = 'settle'; this.arrived = true; this.armsDo('rest'); }
    } else if (this.mode === 'climb') {
      const climb = this.climbing;
      const { axis, other, sign } = climb.wall;
      const glass = sign * (wallHalf(axis) - 0.65);
      velocity[other] = (climb.along - this.position[other]) * 1.2;
      velocity[axis] = (glass - this.position[axis]) * 1.4;
      const onIt = (this.position[axis] - glass) * sign > -0.4;
      if (climb.prey) { // after it: along the pane, and up or down to just under it
        const room = wallHalf(other) - 2.4;
        climb.along = clamp(climb.prey.position[other], -room, room);
        const wanted = clamp(climb.prey.position.y - 1.4, this.floorAtWall(climb.wall, climb.along) + 1.8, TANK.height - 2);
        if (onIt) climb.height += clamp(wanted - climb.height, -0.9 * dt, 0.9 * dt);
      } else if (onIt) climb.height = Math.min(climb.top, climb.height + 0.42 * dt);
      velocity.y = clamp((climb.height - this.position.y) * 2, -1.5, 1.5);
      climb.next -= dt;
      if (climb.next <= 0) { climb.next = 0.75; this.newHold(); }
      if (!climb.prey && climb.height >= climb.top) climb.resting += dt;
      if (climb.resting > 3) this.parachute();
    } else {
      velocity.x *= Math.exp(-(this.mode === 'land' ? 1.1 : 2.1) * dt);
      velocity.z *= Math.exp(-(this.mode === 'land' ? 1.1 : 2.1) * dt);
      const low = this.mode === 'crawl' && this.gait === 'stalk' ? 0.7 : 1; // hugs the sand
      // inside the hide it dens in, it keeps low under the roof
      const ducked = this.within ? Math.max(this.crouched, 0.8) : this.crouched;
      // and lying up there it draws back to the middle of it
      if (this.within && this.crouch > 0.3 && this.mode === 'settle') {
        velocity.x += clamp(this.denAt.x - this.position.x, -0.7, 0.7) * 2.4 * dt;
        velocity.z += clamp(this.denAt.z - this.position.z, -0.7, 0.7) * 2.4 * dt;
      }
      let rest = ground + motion.rideHeight * this.profile.body.scale * low * (1 - 0.45 * ducked) + this.raised;
      if (this.mode === 'settle') rest += Math.sin(this.time * 0.7) * 0.06 - 0.12;
      if (this.mode === 'land') {
        // Parachutes down with arms and web spread.
        velocity.y += (clamp((rest - this.position.y) * 1.3, -2.2, 2) - velocity.y) * ease(2.2, dt);
        this.landClock = (this.landClock ?? 0) + dt;
        if (Math.abs(this.position.y - rest) < 0.35 || this.landClock > Math.max(7, TANK.height / 2)) {
          this.mode = 'settle';
          this.arrived = true;
          this.armsDo('rest');
        }
      } else {
        velocity.y += (rest - this.position.y) * 11 * dt;
        velocity.y *= Math.exp(-5.5 * dt);
      }
    }
    this.pulse += (pulse - this.pulse) * ease(5, dt);

    this.position.addScaledVector(velocity, dt);
    // Only a climber goes right up to the glass; after that it eases back.
    if (this.mode === 'climb') this.offGlass = true;
    if (this.offGlass) {
      let close = false;
      for (const axis of ['x', 'z']) {
        const half = wallHalf(axis);
        const limit = half - 2.4;
        if (this.mode !== 'climb' && Math.abs(this.position[axis]) > limit) {
          this.position[axis] += (Math.sign(this.position[axis]) * limit - this.position[axis]) * ease(2.5, dt);
          close = true;
        }
        this.position[axis] = clamp(this.position[axis], 0.5 - half, half - 0.5);
      }
      if (this.mode !== 'climb' && !close) this.offGlass = false;
    } else {
      this.position.x = clamp(this.position.x, -TANK.width / 2 + 2.4, TANK.width / 2 - 2.4);
      const front = TANK.depth / 2 - 2.4;
      if (this.position.z > front) this.position.z += (front - this.position.z) * ease(2.5, dt);
      this.position.z = clamp(this.position.z, -front, TANK.depth / 2 - 0.5);
    }
    const floor = this.world.floorHeight(this.position.x, this.position.z) + 0.7 * (this.within ? Math.min(1, this.profile.body.scale) : 1);
    this.position.y = clamp(this.position.y, floor, TANK.height - 2);
  }

  // Crawling has no fixed rhythm: whichever trailing arms are free take turns shoving.
  schedulePushes(wanted, dt) {
    this.pushClock -= dt;
    if (this.pushClock > 0) return;
    this.pushClock = 0.3 + Math.random() * 0.5;
    const shoving = this.arms.filter((arm) => arm.activity === 'push').length;
    if (shoving >= 3) return;
    const radial = new THREE.Vector3();
    const choices = this.arms
      .filter((arm) => arm.activity !== 'push' && arm.activity !== 'reach' && !arm.holding)
      .map((arm) => ({ arm, score: this.radial(arm.angle, radial).dot(wanted) + Math.random() * 0.7 }))
      .filter((entry) => entry.score < 0.45)
      .sort((first, second) => first.score - second.score);
    if (choices.length) choices[0].arm.start('push');
  }

  orient(dt) {
    if (this.mode !== 'hover') this.pose = null;
    const gliding = this.pose === 'flatfish'; // mantle first too, but slow and level
    const jetting = this.mode === 'swim' || this.mode === 'chase' || gliding; // mantle first
    const swimTarget = gliding ? 1 : jetting ? smooth(0.2, 1.8, this.velocity.length()) * 0.85 + 0.15 : 0;
    this.swimBlend += (swimTarget - this.swimBlend) * ease(jetting ? 3.5 : this.mode === 'strike' ? 5 : 1.8, dt);
    const weightTarget = jetting ? 0.12 : this.mode === 'hover' || this.mode === 'strike' ? 0.15 : this.mode === 'climb' ? 0.2
      : this.mode === 'land' || this.mode === 'pounce' ? 0.35 : 1;
    this.weight += (weightTarget - this.weight) * ease(2.5, dt);

    // Head and mantle narrow as they pass the slit.
    const thin = this.mode === 'squeeze' ? 1 - smooth(0.7, 2.1, Math.abs(this.position.z - GAP.z)) : 0;
    this.narrow += (thin - this.narrow) * ease(4, dt);
    // Gliding mantle first its own z points up, so pressing z flattens it.
    this.flat += ((gliding ? 1 : 0) - this.flat) * ease(3, dt);
    this.body.crown.scale.set((1 - 0.38 * this.narrow) * (1 + 0.2 * this.flat), 1 - 0.06 * this.narrow,
      (1 + 0.3 * this.narrow) * (1 - 0.4 * this.flat));

    // Which way the face points. Crawling does not care: it can go any way.
    let wantedHeading = this.heading;
    if (jetting) {
      if (Math.hypot(this.travel.x, this.travel.z) > 0.1) wantedHeading = Math.atan2(-this.travel.x, -this.travel.z);
    } else if (this.mode === 'strike') {
      wantedHeading = Math.atan2(this.strikeAim.x, this.strikeAim.z);
    } else if (this.mode === 'squeeze') {
      wantedHeading = this.passage.direction > 0 ? 0 : Math.PI;
    } else if (this.mode === 'climb') {
      wantedHeading = 0; // head up the pane
    } else {
      const toFocus = Math.atan2(this.focus.x - this.position.x, this.focus.z - this.position.z);
      const off = Math.atan2(Math.sin(toFocus - this.heading), Math.cos(toFocus - this.heading));
      if (Math.abs(off) > (this.meal || this.faceOn ? 0.15 : 0.9)) wantedHeading = toFocus; // eats facing you
    }
    const turning = Math.atan2(Math.sin(wantedHeading - this.heading), Math.cos(wantedHeading - this.heading));
    const quick = jetting || this.mode === 'strike' ? 2.4 : this.mode === 'squeeze' || this.mode === 'climb' ? 2 : 1;
    this.heading += clamp(turning, -1, 1) * this.profile.motion.turnRate * quick * dt;

    // Against the glass its underside faces out, so its back points into the tank.
    const wall = this.mode === 'climb' ? this.climbing.wall : null;
    const onGlass = !!wall && wall.sign * this.position[wall.axis] > wallHalf(wall.axis) - 2.6;
    const up = onGlass ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(this.velocity.x * 0.06, 1, this.velocity.z * 0.06).normalize();
    up.lerp(this.travel, this.swimBlend).normalize();
    // Striking, its underside and arms lead.
    if (this.mode === 'strike') up.copy(AXIS_UP).addScaledVector(this.strikeAim, -1.1).normalize();
    const target = this.turn.setFromUnitVectors(AXIS_UP, up)
      .multiply(new THREE.Quaternion().setFromAxisAngle(AXIS_UP, this.heading));
    // Worked out for the front pane, then turned round to the one it is on.
    if (onGlass && wall.yaw) target.premultiply(new THREE.Quaternion().setFromAxisAngle(AXIS_UP, wall.yaw));
    const crown = this.body.crown;
    crown.quaternion.slerp(target, ease(this.mode === 'climb' ? 2.2 : 4.5, dt));
    crown.position.copy(this.position);
  }

  // Every pair of arm pieces that comes too close, its own arm included.
  // Calls visit(armA, piece, armB, other, room) with this.near filled in.
  closePairs(visit, share) {
    const arms = this.arms;
    const boxes = this.boxes ??= arms.map((arm) => ({ middle: new Float32Array(arm.segments * 3), low: new THREE.Vector3(), high: new THREE.Vector3() }));
    arms.forEach((arm, order) => {
      const { middle, low, high } = boxes[order];
      low.set(Infinity, Infinity, Infinity);
      high.set(-Infinity, -Infinity, -Infinity);
      for (let piece = 4; piece < arm.segments; piece++) {
        const from = arm.nodes[piece];
        const to = arm.nodes[piece + 1];
        middle[piece * 3] = (from.x + to.x) / 2;
        middle[piece * 3 + 1] = (from.y + to.y) / 2;
        middle[piece * 3 + 2] = (from.z + to.z) / 2;
        low.min(from).min(to);
        high.max(from).max(to);
      }
      low.subScalar(arm.radii[4]);
      high.addScalar(arm.radii[4]);
    });
    for (let first = 0; first < arms.length; first++) {
      for (let second = first; second < arms.length; second++) {
        const boxA = boxes[first];
        const boxB = boxes[second];
        if (first !== second && (boxA.low.x > boxB.high.x || boxB.low.x > boxA.high.x || boxA.low.y > boxB.high.y
          || boxB.low.y > boxA.high.y || boxA.low.z > boxB.high.z || boxB.low.z > boxA.high.z)) continue;
        const armA = arms[first];
        const armB = arms[second];
        for (let piece = 4; piece < armA.segments; piece++) {
          // Its own arm counts only five joints or more further along.
          for (let other = first === second ? piece + 6 : 4; other < armB.segments; other++) {
            const room = (armA.radii[piece] + armA.radii[piece + 1] + armB.radii[other] + armB.radii[other + 1]) * 0.5 * share;
            const reach = room + (armA.segment + armB.segment) * 0.65;
            const acrossX = boxA.middle[piece * 3] - boxB.middle[other * 3];
            const acrossY = boxA.middle[piece * 3 + 1] - boxB.middle[other * 3 + 1];
            const acrossZ = boxA.middle[piece * 3 + 2] - boxB.middle[other * 3 + 2];
            if (acrossX * acrossX + acrossY * acrossY + acrossZ * acrossZ > reach * reach) continue;
            if (this.closest(armA.nodes[piece], armA.nodes[piece + 1], armB.nodes[other], armB.nodes[other + 1]) < room) {
              visit(armA, piece, armB, other, room);
            }
          }
        }
      }
    }
  }

  // Nearest points of two arm pieces: how far along each, and the line between.
  closest(startA, endA, startB, endB) {
    const ax = endA.x - startA.x, ay = endA.y - startA.y, az = endA.z - startA.z;
    const bx = endB.x - startB.x, by = endB.y - startB.y, bz = endB.z - startB.z;
    const rx = startA.x - startB.x, ry = startA.y - startB.y, rz = startA.z - startB.z;
    const lengthA = ax * ax + ay * ay + az * az || 1e-9;
    const lengthB = bx * bx + by * by + bz * bz || 1e-9;
    const alongB = bx * rx + by * ry + bz * rz;
    const alongA = ax * rx + ay * ry + az * rz;
    const lean = ax * bx + ay * by + az * bz;
    const spread = lengthA * lengthB - lean * lean;
    let share = spread > 1e-9 ? clamp((lean * alongB - alongA * lengthB) / spread, 0, 1) : 0;
    let other = (lean * share + alongB) / lengthB;
    if (other < 0) { other = 0; share = clamp(-alongA / lengthA, 0, 1); }
    else if (other > 1) { other = 1; share = clamp((lean - alongA) / lengthA, 0, 1); }
    const near = this.near;
    near.share = share;
    near.other = other;
    near.x = rx + ax * share - bx * other;
    near.y = ry + ay * share - by * other;
    near.z = rz + az * share - bz * other;
    near.distance = Math.sqrt(near.x * near.x + near.y * near.y + near.z * near.z);
    return near.distance;
  }

  // Arms push each other aside so they do not pass through one another.
  separateArms() {
    this.closePairs((armA, piece, armB, other, room) => {
      const near = this.near;
      const distance = near.distance;
      const push = (room - distance) * 0.14;
      const x = distance > 1e-4 ? near.x / distance : 0;
      const y = distance > 1e-4 ? near.y / distance : 1;
      const z = distance > 1e-4 ? near.z / distance : 0;
      const move = (node, amount) => { node.x += x * amount; node.y += y * amount; node.z += z * amount; };
      move(armA.nodes[piece], push * (1 - near.share));
      move(armA.nodes[piece + 1], push * near.share);
      move(armB.nodes[other], -push * (1 - near.other));
      move(armB.nodes[other + 1], -push * near.other);
    }, 0.95);
  }

  // How many places two different arms pass deep through each other (for testing).
  crossings() {
    let count = 0;
    this.closePairs((armA, piece, armB) => { if (armA !== armB) count++; }, 0.4);
    return count;
  }

  update(dt) {
    const steps = 2;
    const small = dt / steps;
    for (let step = 0; step < steps; step++) {
      this.time += small;
      this.moveBody(small);
      this.orient(small);
      this.updateBodySpheres();
      for (const arm of this.arms) {
        arm.tempo += (this.speedFor(this.situationOf(arm)) - arm.tempo) * ease(2.5, small);
        arm.think(this, this.world, small * arm.tempo);
        arm.step(this, this.world, small * arm.tempo);
      }
      this.separateArms();
      this.updateMeal(small);
    }
    const covering = this.mode === 'pounce' || this.mode === 'strike' || this.meal?.stage === 'gather';
    this.webBoost += ((covering ? 0.7 : 0) - this.webBoost) * ease(3, dt);
    const atMouth = !!this.meal?.atMouth;
    this.raised += (Math.max(this.raise, atMouth ? DRILL_RAISE : 0) - this.raised) * ease(2.5, dt);
    this.opened += (Math.max(this.openFront, atMouth ? 1 : 0) - this.opened) * ease(3, dt);
    this.crouched += (this.crouch - this.crouched) * ease(1.8, dt);
    this.denned += ((this.within ? 1 : 0) - this.denned) * ease(1.8, dt);
    this.hunger = Math.min(1, this.hunger + dt / 300);
    this.body.animate(this, dt);
    this.updateSkin(dt);
    this.excitement += (0 - this.excitement) * ease(0.4, dt);
  }

  // `amount` is how far the frame is from the last step toward the newest one.
  draw(amount = 1) {
    const crown = this.body.crown;
    this.keptPosition.copy(crown.position);
    this.keptQuaternion.copy(crown.quaternion);
    crown.position.lerpVectors(this.lastPosition, this.keptPosition, amount);
    crown.quaternion.slerpQuaternions(this.lastQuaternion, this.keptQuaternion, amount);
    for (const arm of this.arms) {
      arm.blend(amount);
      arm.draw();
    }
    this.body.drawWeb(this, this.world);
    this.body.drawCollar(this);
  }

  writeShadows(shadows) {
    let slot = 0;
    for (const sphere of this.bodySpheres) shadows[slot++].set(sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius * 1.05);
    for (const arm of this.arms) {
      for (let place = 1; place <= 5; place++) {
        const joint = Math.round(place / 5.3 * arm.segments);
        const node = arm.nodes[joint];
        shadows[slot++].set(node.x, node.y, node.z, arm.radiusAt(joint / arm.segments) * 1.6 + 0.12);
        if (slot >= shadows.length) return;
      }
    }
    while (slot < shadows.length) shadows[slot++].set(0, -100, 0, 0);
  }
}

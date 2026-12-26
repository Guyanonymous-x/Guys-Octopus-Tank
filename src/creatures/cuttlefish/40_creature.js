// One cuttlefish: how it moves, holds its arms, changes its skin and is drawn.
// What it decides is in 50_states.js, how it hunts in 60_hunt.js, and what it
// does about others in 70_social.js. Those set where it wants to go (`goal`,
// `speed`, `face`), whether it lies on the bottom (`ground`, `burialWanted`),
// and how its arms and skin look (`pose`, `skinName`); this file carries it out.

// How the eight arms are held. `pairs` changes one pair (0 the back pair, 3 the
// lowest); `spread` outward, `gather` back toward the middle along the arm,
// `curl` in at the tips, `lift` up, `droop` down, `back` folded back, `out` sideways.
const CUTTLE_POSE_PLAIN = { spread: 0.2, gather: 0.16, curl: 0.05, lift: 0.02, droop: 0.2, back: 0, out: 0, reach: 1, wiggle: 0.04 };
const CUTTLE_POSES = {
  swim: {},
  rest: { spread: 0.32, gather: 0.08, curl: 0.2, lift: 0, droop: 0.5, reach: 0.95, wiggle: 0.015 },
  attend: { spread: 0.14, gather: 0.14, curl: 0, droop: 0.1, pairs: { 0: { lift: 0.5, curl: 0.15 } } },
  gather: { spread: 0.09, gather: 0.09, curl: 0, lift: -0.02, droop: 0.04, wiggle: 0.015 },
  spread: { spread: 1, gather: 0.3, curl: -0.12, droop: 0.6, reach: 1.12 },
  wrap: { spread: 0.72, gather: 0.92, curl: 0.55, droop: 0.08, wiggle: 0.08 },
  eyespot: { spread: 0.55, droop: 0.3, curl: 0.1, wiggle: 0.01, pairs: { 0: { lift: 1.55, spread: 0.22, curl: 0.3, droop: 0, reach: 1.2 } } },
  zebra: { spread: 0.22, droop: 0.12, curl: 0, pairs: { 0: { lift: 0.65, curl: 0.25 }, 3: { out: 0.85, spread: 0.25, droop: 0.25, reach: 1.12, curl: -0.05 } } },
  grab: { spread: 0.5, gather: 0.26, curl: 0.1, droop: 0.1, reach: 1.06, wiggle: 0.12 },
  rake: {},
};
const CUTTLE_POSE_KEYS = Object.keys(CUTTLE_POSE_PLAIN);

// Skin: colours and patterns for each thing it does. A colour left out is its own.
const CUTTLE_SKINS = {
  own: { grain: 0.35, mottle: 0.34, papillae: 0.22, word: 'relaxed, lightly mottled' },
  uniform: { match: 0.8, grain: 0.75, mottle: 0.04, papillae: 0.12, word: 'even (uniform)' },
  mottled: { match: 0.75, grain: 0.4, mottle: 0.92, papillae: 0.85, word: 'mottled' },
  disruptive: { match: 0.45, grain: 0.2, mottle: 0.14, disrupt: 1, papillae: 0.5, word: 'bold blocks (disruptive)' },
  attend: { grain: 0.3, mottle: 0.6, armDark: 0.5, papillae: 0.45, shade: 0.2, word: 'darkening' },
  cloud: { grain: 0.15, mottle: 0.1, cloud: 0.95, papillae: 0.3, pale: 0.3, word: 'passing cloud' },
  eyespot: { pale: 0.85, eyespot: 1, armDark: 1, papillae: 0, flat: 1, word: 'pale with two eye spots' },
  zebra: { zebra: 1, armDark: 0.15, papillae: 0.2, flat: 0.5, word: 'intense zebra' },
  pale: { pale: 0.8, grain: 0.15, mottle: 0.1, papillae: 0.05, word: 'pale' },
  dark: { shade: 0.45, mottle: 0.5, grain: 0.3, papillae: 0.7, armDark: 0.4, word: 'dark' },
  eating: { shade: 0.15, mottle: 0.55, grain: 0.3, papillae: 0.35, word: 'mottled, feeding' },
  ill: { pale: 0.55, grain: 0.15, mottle: 0.18, papillae: 0.03, word: 'washed out' },
};

function cuttlePalette(traits) {
  const tone = (hex) => {
    const colour = new THREE.Color(hex);
    colour.r = clamp(colour.r * (1 + traits.shade * 0.55), 0, 1);
    colour.b = clamp(colour.b * (1 - traits.shade * 0.75), 0, 1);
    return colour;
  };
  const male = traits.sex === 'male';
  return {
    skin: tone(male ? '#a8906a' : '#b39a6e'), dark: tone('#5b4129'), light: tone('#eadcb6'), belly: new THREE.Color('#efe7d3'),
  };
}

class CuttlefishCreature extends Creature {
  constructor(cast, record, at) {
    super(cast, 'cuttlefish', record);
    const traits = record.traits;
    const state = record.state ?? {};
    this.traits = traits;
    this.size = traits.size;
    this.male = traits.sex === 'male';
    this.radius = 1.45 * this.size;
    this.position.copy(at);
    this.world.keepIn(this.position, 2 * this.size);
    this.lastPosition.copy(this.position);
    this.heading = Math.random() * TAU;
    this.pitch = 0;
    this.roll = 0;
    this.quaternion = new THREE.Quaternion();
    this.lastQuaternion = new THREE.Quaternion();
    this.palette = cuttlePalette(traits);
    this.look = new CuttleShape(this.scene, this.palette, traits, record.seed ?? 1);
    this.look.root.scale.setScalar(this.size);
    this.inkStore = new CuttleInk(this.scene);
    this.grit = new CuttleGrit(this.scene, this.world);

    // What it keeps from one day to the next.
    this.hunger = Number.isFinite(state.hunger) ? clamp(state.hunger, 0, 1) : 0.45;
    this.lampLearnt = Number.isFinite(state.lamp) ? clamp(state.lamp, 0, 1) : 0;
    this.ink = Number.isFinite(state.ink) ? clamp(state.ink, 0, traits.ink) : traits.ink;
    this.usedToDead = !!state.dead;

    // What it wants to do, set by its states.
    this.goal = this.position.clone();
    this.speed = 0;
    this.face = null;              // a point to look at, or null to look where it goes
    this.headingOffset = 0;        // a quarter turn to show its side
    this.ground = false;
    this.burialWanted = 0;
    this.burial = 0;
    this.sandWanted = 0;
    this.sandCover = 0;
    this.pose = 'swim';
    this.skinName = 'own';
    this.skinOverride = null;      // the flashes of active sleep
    this.lidWanted = 0;
    this.lid = 0;
    this.focus = this.position.clone().add(new THREE.Vector3(0, 0, 6));
    this.reach = 0;                // how far the tentacles are out, 0 to 1
    this.reachAt = this.position.clone();
    this.jetting = 0;
    this.pulse = 0;                // 1 at a jet of the funnel: it is heard
    this.rock = 0;                 // rocking while it blows sand
    this.meal = null;
    this.flickLeft = 0;
    this.hurtLeft = 0;

    this.armParams = CUTTLE_ARMS.map((arm) => this.poseFor(arm, 'swim'));
    this.armPoints = CUTTLE_ARMS.map(() => Array.from({ length: CUTTLE_ARM_RINGS }, () => new THREE.Vector3()));
    this.clubPoints = [0, 1].map(() => Array.from({ length: CUTTLE_CLUB_RINGS }, () => new THREE.Vector3()));
    this.spheres = [0, 1, 2, 3].map(() => ({ center: new THREE.Vector3(), radius: 0 }));
    this.finPhases = [Math.random() * TAU, Math.random() * TAU];
    this.finWave = 0.07;
    this.flare = 0;
    this.flat = 0;
    this.papillae = 0.2;
    this.skinClock = 0;
    this.skinWanted = null;
    this.skinWord = CUTTLE_SKINS.own.word;
    this.breath = Math.random() * TAU;

    // What it decides.
    this.state = 'arrive';
    this.plan = {};
    this.stateClock = 0;
    this.senseClock = Math.random() * 0.2;
    this.settleAt = cast.clock + 18 + Math.random() * 12; // by day, when it goes to bury
    this.calm = new WeakMap();     // animal -> until when it is not minded
    this.tapsFelt = 0;
    this.signalAt = -1000;
    this.signalUsed = true;
    this.waited = 0;               // how long it has held out for a favourite
    this.heldOut = false;
    this.viewer = cast.viewer;
    this.pointerUntil = 0;
    this.pointerSpot = new THREE.Vector3();

    this.turnTo(1000);
    this.updateSpheres();
    this.enter('arrive');
    this.skinStep(100);
    this.armStep(100);
    this.lastQuaternion.copy(this.quaternion);
    this.draw(1);
  }

  get focusPoint() { return this.position; }
  get bodySpheres() { return this.spheres; }

  // ---- states ----
  enter(name, plan = {}) {
    CUTTLE_STATES[this.state]?.stop?.(this);
    this.state = name;
    this.plan = plan;
    this.stateClock = 0;
    // What a state does not set is as usual.
    this.face = null;
    this.headingOffset = 0;
    this.ground = false;
    this.speed = 0;
    this.gait = 'crawl';
    this.mode = 'settle';
    this.skinOverride = null;
    this.pushable = true;
    this.lidWanted = 0;
    this.pose = 'swim';
    this.skinName = 'own';
    if (name !== 'buried' && name !== 'bury') {
      this.burialWanted = 0;
      this.sandWanted = 0;
      // Coming up out of the sand in a hurry stirs it.
      if (this.burial > 0.5) this.grit.throw(this.toWorld(cuttleScratch.point.set(0, 0.3, 0)), AXIS_UP, 24, 2);
    }
    CUTTLE_STATES[name].start?.(this, plan);
  }

  say(doing, why = '') {
    this.doing = doing;
    this.why = why;
  }

  // ---- the frame it is built in ----
  toWorld(local, out = new THREE.Vector3()) {
    return out.copy(local).multiplyScalar(this.size).applyQuaternion(this.quaternion).add(this.position);
  }

  toLocal(point, out = new THREE.Vector3()) {
    return out.copy(point).sub(this.position).applyQuaternion(cuttleScratch.turn.copy(this.quaternion).invert()).divideScalar(this.size);
  }

  forward(out = new THREE.Vector3()) { return out.set(Math.sin(this.heading), 0, Math.cos(this.heading)); }

  get height() { return this.position.y - this.world.surfaceHeight(this.position.x, this.position.z); }

  // Is this open sand, with nothing on it, big enough to dig into?
  sandAt(x, z, room = 1.4 * this.size) {
    const world = this.world;
    for (const [shiftX, shiftZ] of [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]]) {
      if (world.surfaceHeight(x + shiftX, z + shiftZ) - world.floorHeight(x + shiftX, z + shiftZ) > 0.15) return false;
    }
    return true;
  }

  // A patch of open sand near `near`, clear of the glass and the others.
  findSand(near = this.position, radius = 7) {
    const limitX = TANK.width / 2 - 2.6 * this.size;
    const limitZ = TANK.depth / 2 - 2.6 * this.size;
    for (let attempt = 0; attempt < 50; attempt++) {
      const wide = attempt < 25 ? radius : TANK.width;
      const x = clamp(near.x + (Math.random() - 0.5) * 2 * wide, -limitX, limitX);
      const z = clamp(near.z + (Math.random() - 0.5) * 2 * wide, -limitZ, limitZ);
      if (!this.sandAt(x, z)) continue;
      if (this.cast.members.some((other) => other !== this && Math.hypot(other.position.x - x, other.position.z - z) < this.radius + other.radius)) continue;
      return new THREE.Vector3(x, this.world.floorHeight(x, z), z);
    }
    return randomSandSpot(this.world, 4);
  }

  // Somewhere to swim to, `height` above whatever is under it.
  openWater(low = 1.6, high = 4.5) {
    const margin = 3 * this.size;
    const x = (Math.random() - 0.5) * (TANK.width - margin * 2);
    const z = (Math.random() - 0.5) * (TANK.depth - margin * 2);
    const spot = new THREE.Vector3(x, 0, z);
    spot.y = Math.min(TANK.height - 2, this.world.surfaceHeight(x, z) + low + Math.random() * (high - low));
    return spot;
  }

  // ---- every step ----
  remember() {
    super.remember();
    this.lastQuaternion.copy(this.quaternion);
  }

  think(dt) {
    const appetite = this.traits.appetite;
    this.hunger = Math.min(1, this.hunger + dt * appetite / CUTTLE_HUNGER_SECONDS);
    this.ink = Math.min(this.traits.ink, this.ink + dt / 45);
    this.tapsFelt = Math.max(0, this.tapsFelt - dt / 40);
    this.hurtLeft = Math.max(0, this.hurtLeft - dt);
    this.flickLeft = Math.max(0, this.flickLeft - dt);
    if (!this.signalUsed && this.cast.clock - this.signalAt > 30 && !this.meal && this.state !== 'hunt') {
      this.signalUsed = true;                       // the lamp with nothing after it
      this.lampLearnt = Math.max(0, this.lampLearnt - 0.12);
    }
    this.stateClock += dt;
    if (this.fighting) return;
    this.senseClock -= dt;
    if (this.senseClock <= 0) {
      this.senseClock = 0.2;
      this.lookAround();
    }
    if (CUTTLE_STATES[this.state].update?.(this, dt) === true) this.chooseNext();
  }

  update(dt) {
    this.pulse = Math.max(0, this.pulse - dt * 2.5);
    this.move(dt);
    this.turnTo(dt);
    this.keepOut(dt);
    this.updateSpheres();
    this.armStep(dt);
    this.skinStep(dt);
    this.bodyStep(dt);
    this.holdFood();
    this.inkStore.update(dt);
    this.grit.update(dt);
  }

  move(dt) {
    const position = this.position;
    const velocity = this.velocity;
    const sick = this.strain > 0.5 ? 0.45 : 1;
    const share = this.speedShare * sick;
    if (this.jetting > 0) {
      this.jetting -= dt;
      velocity.multiplyScalar(Math.exp(-0.95 * dt));
    } else {
      const toward = cuttleScratch.point.subVectors(this.goal, position);
      if (this.ground) toward.y = 0;
      const distance = toward.length();
      const wanted = Math.min(this.speed * share, distance * 1.7);
      if (distance > 1e-4) toward.multiplyScalar(wanted / distance);
      velocity.lerp(toward, ease(this.speed > 2 ? 6 : 2.4, dt));
    }
    position.addScaledVector(velocity, dt);
    const floor = this.world.surfaceHeight(position.x, position.z);
    if (this.ground) {
      const lift = lerp(0.27, -0.1, this.burial) * this.size;   // half sunk when buried
      position.y += (floor + lift - position.y) * ease(2.2, dt);
      velocity.y = 0;
    } else {
      // Swimming, it rises over what is ahead.
      const aheadX = position.x + velocity.x * 1.2;
      const aheadZ = position.z + velocity.z * 1.2;
      const clear = Math.max(floor, this.world.surfaceHeight(aheadX, aheadZ)) + 0.55 * this.size;
      if (clear > position.y) position.y += Math.min(clear - position.y, 2.6 * dt);
      position.y = Math.max(position.y, this.world.floorHeight(position.x, position.z) + 0.35 * this.size);
    }
    if (!Number.isFinite(position.x + position.y + position.z)) {
      position.set(0, 3, 0);
      velocity.set(0, 0, 0);
    }
  }

  turnTo(dt) {
    let wanted = this.heading;
    const flat = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.face) {
      const awayX = this.face.x - this.position.x;
      const awayZ = this.face.z - this.position.z;
      if (Math.hypot(awayX, awayZ) > 0.3) wanted = Math.atan2(awayX, awayZ) + this.headingOffset;
    } else if (flat > 0.2) wanted = Math.atan2(this.velocity.x, this.velocity.z);
    const turn = Math.atan2(Math.sin(wanted - this.heading), Math.cos(wanted - this.heading));
    const most = (this.jetting > 0 ? 5 : 2.2) * dt;
    this.turning = clamp(turn, -most, most);
    this.heading += this.turning;

    let tilt = 0;
    if (this.ground) {
      const reach = 1.4 * this.size;
      const forward = this.forward(cuttleScratch.other);
      const nose = this.world.surfaceHeight(this.position.x + forward.x * reach, this.position.z + forward.z * reach);
      const tail = this.world.surfaceHeight(this.position.x - forward.x * reach, this.position.z - forward.z * reach);
      tilt = clamp(-Math.atan2(nose - tail, reach * 2), -0.4, 0.4);
    } else if (this.face && this.headingOffset === 0) {
      const away = Math.hypot(this.face.x - this.position.x, this.face.z - this.position.z);
      tilt = clamp(Math.atan2(this.position.y - this.face.y, away), -0.3, 0.55); // nose down on what it eyes
    } else tilt = clamp(-this.velocity.y * 0.22, -0.3, 0.3);
    this.pitch += (tilt + Math.sin(this.rock) * 0.07 - this.pitch) * ease(5, dt);
    this.roll = this.ground ? 0 : Math.sin(this.cast.clock * 0.9 + this.finPhases[0] * 0.02) * 0.025;
    this.quaternion.setFromEuler(cuttleEuler.set(this.pitch, this.heading, this.roll, 'YXZ'));
  }

  // It goes round and over solid things, and stays in the water.
  keepOut(dt) {
    this.updateSpheres();
    const halfWidth = TANK.width / 2;
    const halfDepth = TANK.depth / 2;
    for (const sphere of this.spheres) {
      const { center, radius } = sphere;
      const surface = this.world.nearestSurface(center, { glass: false });
      if (surface.entry && surface.gap < radius * 0.7) {
        const push = cuttleScratch.third.copy(surface.normal).multiplyScalar((radius * 0.7 - surface.gap) * ease(8, dt));
        if (this.ground && push.y < 0) push.y = 0;
        this.position.add(push);
      }
      const overX = Math.abs(center.x) - (halfWidth - radius);
      if (overX > 0) this.position.x -= Math.sign(center.x) * overX;
      const overZ = Math.abs(center.z) - (halfDepth - radius);
      if (overZ > 0) this.position.z -= Math.sign(center.z) * overZ;
    }
    this.position.x = clamp(this.position.x, -halfWidth + 0.6, halfWidth - 0.6);
    this.position.z = clamp(this.position.z, -halfDepth + 0.6, halfDepth - 0.6);
    this.position.y = Math.min(this.position.y, TANK.height - 0.8 * this.size);
  }

  updateSpheres() {
    // Tail, middle, head, and the arms in front.
    const places = [[0, 0.02, -0.82, 0.46], [0, 0.04, 0.12, 0.58], [0, 0.02, 1.3, 0.46], [0, 0, 2.05, 0.34]];
    places.forEach(([x, y, z, radius], index) => {
      this.toWorld(cuttleScratch.point.set(x, y, z), this.spheres[index].center);
      this.spheres[index].radius = radius * this.size;
    });
  }

  // The shape wanted of one arm in a pose.
  poseFor(arm, name) {
    const pose = CUTTLE_POSES[name] ?? {};
    const own = pose.pairs?.[arm.pair] ?? {};
    const wanted = {};
    for (const key of CUTTLE_POSE_KEYS) wanted[key] = own[key] ?? pose[key] ?? CUTTLE_POSE_PLAIN[key];
    return wanted;
  }

  armStep(dt) {
    const time = this.cast.clock;
    const amount = ease(7, dt);
    const near = this.burial < 0.15 && this.height < 1.6 * this.size;
    const direction = cuttleScratch.first;
    CUTTLE_ARMS.forEach((arm, index) => {
      const params = this.armParams[index];
      const wanted = this.poseFor(arm, this.pose);
      if (this.pose === 'rake' && arm.pair >= 1) {   // sweeping sand back over itself
        const sweep = Math.sin(time * 6 + arm.pair * 1.3 + arm.side);
        Object.assign(wanted, { spread: 0.9, out: 0.6 + 0.3 * sweep, back: 0.45 + 0.5 * sweep, lift: 0.35 + 0.35 * sweep, gather: 0, curl: 0.15, droop: 0.1, reach: 1.05 });
      }
      for (const key of CUTTLE_POSE_KEYS) params[key] += (wanted[key] - params[key]) * amount;
      const points = this.armPoints[index];
      const step = CUTTLE_SHAPE.arms[arm.pair] * this.traits.armLength * params.reach / (CUTTLE_ARM_RINGS - 1);
      points[0].copy(arm.base);
      for (let joint = 1; joint < CUTTLE_ARM_RINGS; joint++) {
        const share = joint / (CUTTLE_ARM_RINGS - 1);
        direction.set(0, 0, 1 - params.back * share * 1.8);
        direction.addScaledVector(arm.radial, params.spread - params.gather * share * 1.8 - params.curl * smooth(0.4, 1, share) * 2.1);
        direction.x += arm.side * params.out + Math.sin(time * 1.7 + index * 2.1 + share * 3) * params.wiggle * share * 3;
        direction.y += params.lift * (1 - 0.3 * share) - params.droop * share * share * 1.1
          + Math.cos(time * 1.3 + index * 1.4 + share * 4) * params.wiggle * share * 3;
        points[joint].copy(points[joint - 1]).addScaledVector(direction.normalize(), step);
      }
      if (!near) return;
      for (let joint = 2; joint < CUTTLE_ARM_RINGS; joint++) { // arms lie on what is there
        const world = this.toWorld(points[joint], cuttleScratch.other);
        const floor = this.world.surfaceHeight(world.x, world.z) + cuttleArmRadius(joint / (CUTTLE_ARM_RINGS - 1)) * this.size;
        if (world.y < floor && floor - world.y < 1.2) {
          world.y = floor;
          this.toLocal(world, points[joint]);
        }
      }
    });
    if (this.reach > 0.03) this.clubStep();
  }

  // The two tentacles, from their pockets under the eyes to `reachAt`.
  clubStep() {
    const target = this.toLocal(this.reachAt, new THREE.Vector3());
    const from = new THREE.Vector3();
    const middle = new THREE.Vector3();
    const far = new THREE.Vector3();
    this.clubPoints.forEach((points, index) => {
      const side = index ? 1 : -1;
      from.set(side * 0.12, -0.06, 1.34);
      far.copy(target);
      far.x += side * 0.09;
      const away = far.distanceTo(from);
      const most = CUTTLE_SHAPE.tentacleReach;
      if (away > most) far.lerpVectors(from, far, most / away);
      middle.lerpVectors(from, far, 0.45);
      middle.x += side * 0.14;
      middle.z = Math.max(middle.z, from.z + 0.5);
      for (let joint = 0; joint < CUTTLE_CLUB_RINGS; joint++) {
        const share = joint / (CUTTLE_CLUB_RINGS - 1) * this.reach;
        const left = 1 - share;
        points[joint].set(0, 0, 0).addScaledVector(from, left * left).addScaledVector(middle, 2 * left * share).addScaledVector(far, share * share);
      }
    });
  }

  // What is under and round it, to match: V2_RESEARCH.md (M 6, 7).
  background() {
    let solids = 0;
    let bold = null;
    let nearest = null;
    let gapNearest = 1.4 * this.size;
    for (const entry of this.world.solids()) {
      if (entry.thing?.carried || entry.thing?.adrift) continue;
      const reach = Math.max(entry.radii.x, entry.radii.z);
      const gap = Math.hypot(entry.center.x - this.position.x, entry.center.z - this.position.z) - reach;
      if (gap > 1.4 * this.size) continue;
      solids++;
      const colour = colourOf(entry);
      const bright = (colour.r * 0.3 + colour.g * 0.6 + colour.b * 0.1);
      // A thing about the size of its own white square, lighter or darker than
      // the sand, calls up the blocked pattern.
      if (reach > 0.35 && reach < 1.7 && Math.abs(bright - 0.68) > 0.16) bold = entry;
      if (gap < gapNearest) { nearest = entry; gapNearest = gap; }
    }
    const weed = this.world.plants().find((plant) => Math.hypot(plant.center.x - this.position.x, plant.center.z - this.position.z) < plant.radius + 1.8);
    // It takes on what it sees round it: the thing together with the sand it is on.
    const among = (colour, share) => new THREE.Color(SAND_COLOUR).lerp(colour, share);
    if (bold && solids <= 2) return { pattern: 'disruptive', colour: among(colourOf(bold), 0.4), name: bold.name };
    if (nearest) return { pattern: 'mottled', colour: among(colourOf(nearest), 0.55), name: nearest.name };
    if (weed) return { pattern: 'mottled', colour: among(new THREE.Color(WEED_COLOUR), 0.6), name: weed.name };
    return { pattern: 'uniform', colour: new THREE.Color(SAND_COLOUR), name: 'the sand' };
  }

  skinTargets(name) {
    let around = null;
    let chosen = name;
    if (name === 'hide') {
      around = this.background();
      chosen = around.pattern;
    }
    const style = CUTTLE_SKINS[chosen] ?? CUTTLE_SKINS.own;
    const wanted = {
      skin: this.palette.skin.clone(), dark: this.palette.dark.clone(), light: this.palette.light.clone(), belly: this.palette.belly.clone(),
      papillae: style.papillae ?? 0.2, flat: style.flat ?? 0,
    };
    for (const key of CUTTLE_PATTERNS) wanted[key] = style[key] ?? 0;
    if (style.match) {
      around ??= this.background();
      const amount = style.match * this.traits.camouflage;
      wanted.skin.lerp(around.colour, amount);
      wanted.dark.lerp(around.colour.clone().multiplyScalar(0.55), amount * 0.85);
      wanted.light.lerp(around.colour.clone().lerp(new THREE.Color('#fff6df'), name === 'hide' && chosen === 'disruptive' ? 0.75 : 0.28), amount);
    }
    this.matched = around?.name ?? null;
    if (style.pale) {
      const pale = new THREE.Color('#e7ddc4');
      wanted.skin.lerp(pale, style.pale);
      wanted.dark.lerp(pale, style.pale * 0.55);
      wanted.light.lerp(new THREE.Color('#f7f1e0'), style.pale);
    }
    if (style.shade) {
      wanted.skin.lerp(wanted.dark, style.shade);
    }
    this.skinWord = style.word + (around ? `, matching ${around.name}` : '');
    return wanted;
  }

  skinStep(dt) {
    this.skinClock -= dt;
    let name = this.skinOverride ?? this.skinName;
    if (this.hurtLeft > 0 && name !== 'zebra' && name !== 'pale' && name !== 'eyespot') name = 'dark'; // a display is kept up
    if (this.strain > 0.5 && !this.fighting) name = 'ill';
    if (this.skinClock <= 0 || name !== this.skinShown) {
      this.skinClock = 0.25;
      this.skinShown = name;
      this.skinWanted = this.skinTargets(name);
    }
    const wanted = this.skinWanted;
    const uniforms = this.look.uniforms;
    const amount = ease(9, dt);           // real ones change in well under a second
    uniforms.skinColor.value.lerp(wanted.skin, amount);
    uniforms.darkColor.value.lerp(wanted.dark, amount);
    uniforms.lightColor.value.lerp(wanted.light, amount);
    uniforms.bellyColor.value.lerp(wanted.belly, amount);
    for (const key of CUTTLE_PATTERNS) uniforms[key].value += (wanted[key] - uniforms[key].value) * amount;
    uniforms.flick.value = this.flickLeft > 0 ? 0.85 : 0;
    this.papillae += (wanted.papillae - this.papillae) * ease(5, dt);
    this.flat += (wanted.flat - this.flat) * ease(6, dt);
  }

  bodyStep(dt) {
    const toward = (value, wanted, rate) => value + clamp(wanted - value, -rate * dt, rate * dt);
    this.burial = toward(this.burial, this.burialWanted, this.burialWanted > this.burial ? 0.22 : 0.9);
    this.sandCover = toward(this.sandCover, this.sandWanted, this.sandWanted > this.sandCover ? 0.3 : 1.4);
    this.lid += (this.lidWanted - this.lid) * ease(3, dt);
    const speed = this.velocity.length();
    let wave = 0.055 + Math.min(0.05, speed * 0.03);
    let beat = 3.2 + speed * 3.5;
    if (this.ground) { wave = this.burial > 0.3 ? 0.004 : speed > 0.1 ? 0.04 : 0.016; beat = 1.6; }
    if (this.jetting > 0) wave = 0.012;                // fins wrap close for a jet
    this.finWave += (wave - this.finWave) * ease(4, dt);
    const flare = this.skinName === 'zebra' || this.skinName === 'eyespot' ? 1 : 0;
    this.flare += (flare - this.flare) * ease(4, dt);
    // Turning, the two fins run their waves opposite ways.
    const spin = (this.turning ?? 0) / Math.max(dt, 1e-4);
    const opposite = Math.abs(spin) > 0.5 && speed < 0.5 ? Math.sign(spin) : 0;
    const back = this.velocity.dot(this.forward(cuttleScratch.other)) < -0.15 ? -1 : 1;
    this.finPhases[0] += dt * beat * (opposite ? opposite : back);
    this.finPhases[1] += dt * beat * (opposite ? -opposite : back);
    this.breath += dt * (this.ground ? 2.2 : 3.4);
    this.rock += dt * (this.state === 'bury' && this.stateClock < 4 ? 14 : 0);
    if (!(this.state === 'bury' && this.stateClock < 4)) this.rock = 0;

    // The funnel pushes water the way it is not going.
    const local = cuttleScratch.third.copy(this.velocity).applyQuaternion(cuttleScratch.turn.copy(this.quaternion).invert());
    if (local.lengthSq() > 0.6) local.normalize().negate();
    else local.set(0, -0.25, 1);
    local.y = Math.min(local.y, -0.18);
    this.look.aimFunnel(local.normalize(), dt);
  }

  // What it holds sits among its arms, in front of the mouth.
  holdFood() {
    const meal = this.meal;
    if (!meal) return;
    const food = meal.food;
    if (!food.present) { this.meal = null; return; }
    const mouth = this.toWorld(cuttleScratch.point.set(0, -0.04, CUTTLE_SHAPE.mouth + 0.22 + 0.2 * food.radius / this.size), cuttleScratch.other);
    if (meal.stage === 'pull') mouth.lerp(this.reachAt, this.reach);
    food.position.copy(mouth);
    // Head first toward the mouth, a crab with its belly to the beak.
    food.group.quaternion.copy(this.quaternion).multiply(cuttleScratch.turn.setFromEuler(cuttleEuler.set(food.kind === 'crab' ? -1.1 : 0, Math.PI, 0, 'YXZ')));
  }

  // ---- drawing ----
  draw(amount) {
    const root = this.look.root;
    root.position.lerpVectors(this.lastPosition, this.position, amount);
    root.quaternion.slerpQuaternions(this.lastQuaternion, this.quaternion, amount);
    const breathe = Math.sin(this.breath) * 0.018;
    this.look.trunk.scale.set(1 + breathe + this.flat * 0.1, 1 - breathe - this.flat * 0.2, 1);
    this.look.drawFins(this.finPhases, this.finWave, this.flare);
    this.look.drawArms(this.armPoints, this.reach > 0.03 ? this.clubPoints : null);
    const light = SHARED.ambient.value;
    const dim = (light.r + light.g + light.b) / 3 < 0.62 ? 1 : 0;
    this.look.drawEyes(this.toLocal(this.focus, new THREE.Vector3()), this.lid, dim, 1 / 30);
    this.look.setPapillae(this.papillae);
    this.look.setSand(this.sandCover);
    this.inkStore.draw();
    this.grit.draw();
  }

  halt() { this.dropFood(); }

  dispose() {
    this.look.dispose();
    this.inkStore.dispose();
    this.grit.dispose();
  }

  // ---- what others can know of it ----
  activity() {
    if (this.fighting) return 'fighting';
    if (this.meal) return 'eating';
    if (this.state === 'hunt') return 'hunting';
    if (this.state === 'buried') return this.lidWanted > 0.5 ? 'sleeping' : 'hiding';
    if (this.state === 'flee') return 'fleeing';
    if (this.state === 'display' || this.state === 'posture') return 'displaying';
    return this.velocity.length() > 0.25 ? 'swimming' : 'resting';
  }

  // Lying still in its camouflage or in the sand, prey does not see it for what it is.
  menaceTo(foodKind) {
    if (regardOf(this, foodKind) !== 'prey') return null;
    if (this.burial > 0.5 && this.state !== 'hunt') return null;
    if (this.ground && this.velocity.lengthSq() < 0.02 && this.state !== 'hunt') return null;
    return this;
  }

  stirPoints() {
    if (this.height > 1.2 * this.size) return [];
    const points = this.armPoints.map((arm, index) => ({ key: arm[CUTTLE_ARM_RINGS - 3], point: this.toWorld(arm[CUTTLE_ARM_RINGS - 3]), radius: 0.07 * this.size, place: index }));
    points.push({ key: this.spheres[0], point: this.spheres[0].center, radius: 0.4 * this.size });
    return points;
  }

  nearness(spot) {
    return Math.min(...this.spheres.map((sphere) => sphere.center.distanceTo(spot) - sphere.radius));
  }

  lookingAt() {
    if (this.pointerUntil > this.cast.clock) return 'your pointer';
    if (this.focus.distanceTo(this.cast.viewer) < 2) return 'you';
    const other = this.cast.members.find((member) => member !== this && member.position.distanceTo(this.focus) < 1.5);
    if (other) return other.name;
    const food = this.things.food.find((piece) => !piece.boxed && piece.position.distanceTo(this.focus) < 1.2);
    return food ? `the ${food.spec.name}` : null;
  }

  status() {
    const speed = this.velocity.length();
    const moving = this.burial > 0.5 ? 'buried' : this.jetting > 0 ? 'jetting' : this.ground ? 'on the bottom'
      : this.gait === 'stalk' && speed > 0.1 ? 'creeping' : speed > 0.3 ? 'swimming with its fins' : 'hovering on its fins';
    const looking = this.lookingAt();
    return {
      doing: this.doing,
      why: this.why,
      pace: `${moving} · it is ${hungerWord(this.hunger)} · ${this.things.daylight.part.name} · skin: ${this.skinWord}`
        + (looking && this.lid < 0.5 ? ` · looking at ${looking}` : '')
        + (this.strain > 0.2 ? ' · ill' : this.health < 0.9 ? ' · hurt' : ''),
      learnt: `What it has learnt about the lamp: ${Math.round(this.lampLearnt * 100)}%`,
    };
  }

  saveState() { return { hunger: this.hunger, lamp: this.lampLearnt, ink: this.ink, dead: this.usedToDead }; }
}

const cuttleEuler = new THREE.Euler();

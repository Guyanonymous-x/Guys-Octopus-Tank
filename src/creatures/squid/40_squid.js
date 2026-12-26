// One bigfin reef squid: how it lives from step to step and how it swims. Its
// hunting is in 50_hunt.js, its alarm in 55_alarm.js, the signals between squid
// in 60_social.js and its moves in a fight in 70_fights.js.
const SQUID_MANTLE = 1.8;                 // tank units: 18 cm, a grown one (R: 8 to 20 cm and up)
const SQUID_POSE = ['pale', 'dark', 'banded', 'refusal', 'courting', 'spread', 'raise', 'wiggle', 'hold', 'reach', 'flap', 'fold', 'funnel'];
const squidScratch = { point: new THREE.Vector3(), other: new THREE.Vector3(), ahead: new THREE.Vector3(), turn: new THREE.Quaternion(), euler: new THREE.Euler() };

const squidFacing = (yaw, pitch, into = new THREE.Vector3()) => into.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
const squidYawTo = (away) => Math.atan2(away.x, away.z);
const squidPitchTo = (away) => -Math.atan2(away.y, Math.hypot(away.x, away.z));

class SquidCreature extends Creature {
  constructor(cast, record, at) {
    super(cast, 'squid', record);
    this.readTraits();
    this.length = SQUID_MANTLE * this.traits.size;          // of the mantle
    this.radius = this.length * 0.34;
    const random = seededRandom((record.seed ?? 1) * 131 + 7);
    this.world.keepIn(this.position.copy(at), 1.2);
    this.position.y = clamp(Math.max(this.position.y, this.world.surfaceHeight(this.position.x, this.position.z) + 1.4), 1, TANK.height - 1.5);
    this.lastPosition.copy(this.position);
    const mate = cast.ofKind('squid')[0];
    this.yaw = mate ? mate.yaw : (random() < 0.5 ? 1 : -1) * Math.PI / 2 + (random() - 0.5) * 0.6;
    this.pitch = 0;
    this.lastYaw = this.yaw;
    this.lastPitch = 0;
    this.faceYaw = this.yaw;
    this.facePitch = 0;
    this.turnRate = 2.2;
    this.accel = 1.8;
    this.desire = new THREE.Vector3();

    const state = record.state ?? {};
    const kept = (value, low, high, otherwise) => (Number.isFinite(value) ? clamp(value, low, high) : otherwise);
    this.hunger = kept(state.hunger, 0, 1, 0.3 + random() * 0.25);
    this.ink = kept(state.ink, 0, this.traits.ink, this.traits.ink);
    this.memory = { lamp: kept(state.lamp, 0, 1, 0), deadFood: kept(state.deadFood, 0, 1, 0.3), taps: kept(state.taps, 0, 8, 0) };

    this.alarmed = null;                  // what has frightened it, while it has
    this.plan = null;                    // hunting, going to the lamp, looking
    this.meal = null;
    this.social = null;
    this.signalFor = 0;                   // showing a threat
    this.courtIn = 15 + random() * 60;
    this.beaten = 0;                      // seconds it stays out of contests after losing one
    this.foodIn = random();
    this.senseIn = random() * 0.25;
    this.near = [];
    this.seenGaps = new WeakMap();
    this.gazeAt = new THREE.Vector3();
    this.gazeFor = 0;
    this.noteWords = null;
    this.noteFor = 0;
    this.noHunt = 0;
    this.pulse = 0;                       // a jet squirt (the sound listens for it)
    this.flash = 0;
    this.own = random() * 100;            // its own beat
    this.wavePhase = random() * TAU;
    this.breathPhase = random() * TAU;
    this.pose = Object.fromEntries(SQUID_POSE.map((name) => [name, 0]));
    this.want = { ...this.pose };
    this.restPose();
    Object.assign(this.pose, this.want);
    this.holdAt = new THREE.Vector3(0, -0.01, 0.68);
    this.strikeAt = new THREE.Vector3(0, -0.02, 1.5);
    this.figure = new SquidFigure(this.scene, this.traits, this.length, record.seed ?? 1);
    this.blob = new SquidInkBlob(this.scene);
    this.spheres = [{ center: new THREE.Vector3(), radius: this.length * 0.23 }, { center: new THREE.Vector3(), radius: this.length * 0.15 },
      { center: new THREE.Vector3(), radius: this.length * 0.11 }];
    this.stirKey = {};
    this.placeSpheres();
    this.say('Settling into the water', '');
    this.draw(1);
  }

  readTraits() {
    const values = this.record.traits ?? {};
    this.traits = Object.fromEntries(SQUID_TRAITS.map((trait) => [trait.key, held(trait, values[trait.key])]));
  }

  get male() { return this.traits.sex === 'male'; }
  get ill() { return this.strain > 0.5; }
  // Nothing has hold of its attention: it can lead, court or look about.
  get free() { return !this.fighting && !this.alarmed && !this.meal && this.plan?.kind !== 'hunt' && this.health > 0.3; }
  get favourite() { return this.traits.food === 'any' ? null : this.traits.food; }
  get speed() { return this.velocity.length(); }

  say(doing, why) {
    this.doing = doing;
    this.why = why;
  }

  // Words that stay a few seconds over whatever it is doing.
  note(doing, why, seconds = 4) {
    this.noteWords = [doing, why];
    this.noteFor = seconds;
  }

  // A spot on its own body, in the tank; and a spot in the tank, on its body.
  toWorld(x, y, z, into = new THREE.Vector3()) {
    squidScratch.turn.setFromEuler(squidScratch.euler.set(this.pitch, this.yaw, 0, 'YXZ'));
    const wide = this.length * this.traits.girth;
    return into.set(x * wide, y * wide, z * this.length).applyQuaternion(squidScratch.turn).add(this.position);
  }

  toLocal(point, into = new THREE.Vector3()) {
    squidScratch.turn.setFromEuler(squidScratch.euler.set(this.pitch, this.yaw, 0, 'YXZ')).invert();
    const wide = this.length * this.traits.girth;
    into.copy(point).sub(this.position).applyQuaternion(squidScratch.turn);
    return into.set(into.x / wide, into.y / wide, into.z / this.length);
  }

  // Arms together in a point, clear skin with glinting spots.
  restPose() {
    Object.assign(this.want, {
      pale: this.ill ? 0.75 : 0.06, dark: 0, banded: 0, refusal: 0, courting: 0,
      spread: 0.02, raise: 0, wiggle: 1, hold: 0, reach: 0, flap: 0.047, fold: 0, funnel: this.funnelWanted ?? 0,
    });
  }

  // ---- deciding ----
  think(dt) {
    const part = this.things.daylight.part.id;
    const appetite = this.traits.appetite * ({ day: 0.8, dusk: 1.5, night: 1.15, dawn: 1 }[part] ?? 1);
    this.hunger = Math.min(1, this.hunger + dt * appetite / 340);
    this.ink = Math.min(this.traits.ink, this.ink + dt / 75);
    this.memory.taps = Math.max(0, this.memory.taps - dt / 45);
    for (const timer of ['signalFor', 'noteFor', 'gazeFor', 'courtIn', 'beaten', 'noHunt']) this[timer] = Math.max(0, this[timer] - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.book = squidSchools(this.cast, dt);
    this.school = this.book.schools.get(this.order);
    this.pushable = !this.meal;
    if (this.fighting) return;                      // the fight moves it (70_fights.js)
    this.accel = 1.8;
    this.turnRate = 2.2;
    this.mode = 'settle';
    this.gait = 'crawl';
    this.restPose();
    this.senseIn -= dt;
    if (this.senseIn <= 0) { this.senseIn = 0.25; this.sense(0.25); }
    if (this.alarmed) this.alarmStep(dt);
    else if (this.meal) this.eatStep(dt);
    else if (this.plan?.kind === 'hunt') this.huntStep(dt);
    else {
      this.socialThink(dt);
      this.foodIn -= dt;
      if (this.foodIn <= 0) { this.foodIn = 0.45; this.lookForFood(); }
      if (this.plan?.kind === 'hunt') this.huntStep(dt);
      else if (this.plan?.kind === 'lamp') this.lampStep(dt);
      else if (this.social) this.socialStep(dt);
      else if (this.plan?.kind === 'look') this.lookStep(dt);
      else this.schoolStep(dt);
    }
    if (this.watching?.until > this.cast.clock && !this.alarmed && !this.meal && this.plan?.kind !== 'hunt') {
      Object.assign(this.want, { banded: 0.6, spread: 0.12, raise: 0.3 });
      this.say(`Keeps an eye on the ${this.watching.name}`, 'Squid watch a possible hunter with their arms spread and skin marked, ready to jet.');
    }
    if (this.signalFor > 0 && !this.alarmed) {
      Object.assign(this.want, { dark: 0.75, spread: 0.4, raise: 0.55, banded: 0.4 });
      if (!this.social && !this.meal) this.say('Shows a dark threat pattern, arms spread', 'Squid in a school warn each other off without leaving it.');
    }
    if (this.ill) this.want.pale = Math.max(this.want.pale, 0.7);
    if (this.noteFor > 0 && this.noteWords) this.say(...this.noteWords);
  }

  // Keeps its place in the school, facing as the front one does.
  schoolStep(dt, { quiet = false } = {}) {
    const school = this.school;
    if (!school) return;
    if (this.book.all.length === 1) { this.aloneStep(dt, quiet); return; }
    const spot = school.spotFor(this, squidScratch.point);
    const away = spot.clone().sub(this.position);
    const gap = away.length();
    const bob = this.cast.clock * 0.55 + this.own;
    this.desire.copy(school.velocity).addScaledVector(away, 0.55);
    this.desire.x += noise1(bob) * 0.09;
    this.desire.y += noise1(bob + 40) * 0.09;
    this.desire.z += noise1(bob + 80) * 0.09;
    this.desire.clampLength(0, (1.2 + Math.min(gap, 8) * 0.28) * this.pace);
    if (gap > 5) this.faceTravel(this.desire);
    else {
      this.faceYaw = school.yawFor(this);
      this.facePitch = clamp(-this.velocity.y * 0.22, -0.3, 0.3);
    }
    this.mode = this.speed > 1.15 ? 'swim' : 'settle';
    if (quiet) return;
    const leads = school.leader === this;
    const moving = school.moving || this.speed > 0.7;
    const part = school.dayPart();
    if (school.wary > 0) this.want.banded = 0.45;
    if (this.order === 'display' && this.male) Object.assign(this.want, { courting: 0.7, raise: 0.12 });
    if (this.ill) this.say('Hangs low and pale: the water is wrong', 'Bigfin reef squid come from warm, fully salt sea (cultured at 26 to 28 degrees C).');
    else if (gap > 5) this.say('Hurrying back to the school', 'Squid on their own are easy to pick off; they close up with the others.');
    else if (leads) {
      this.say(moving ? `Leads the school ${school.backward ? 'tail first' : 'arms first'}` : 'At the front of the school, hovering',
        'In a school of reef squid some lead at the front and others follow.');
    } else if (moving) {
      this.say(`Swims with the school, ${school.backward ? 'tail first' : 'arms first'}`,
        school.backward ? 'The funnel points forward, so the jet drives it tail first; reef squid swim either way round.'
          : 'They turn after the front one, one just behind another, all facing the same way.');
    } else {
      this.say('Hovers in the school', part === 'day' ? 'By day a school hangs quietly, holding station with rippling fins (this daily round is a guess).'
        : 'All face the same way, a body length or so apart, rippling their fins.');
    }
  }

  aloneStep(dt, quiet) {
    const school = this.school;
    const spot = squidScratch.point.copy(school.anchor);
    spot.y = Math.min(spot.y, this.world.floorHeight(spot.x, spot.z) + 4.5);
    this.desire.copy(spot).sub(this.position).multiplyScalar(0.5).add(school.velocity).clampLength(0, 1.4 * this.pace);
    if (this.desire.length() > 0.5) this.faceTravel(this.desire);
    else { this.faceYaw = school.yaw; this.facePitch = 0; }
    this.want.banded = 0.25;
    if (!quiet) this.say('Hovers by itself, low and watchful', 'Reef squid live in schools; one alone is not natural. Add a school for company.');
  }

  // Turns to go the way it is moving: arms first, or tail first if that is nearer.
  faceTravel(velocity) {
    if (velocity.lengthSq() < 0.04) return;
    const travel = squidYawTo(velocity);
    const ahead = Math.abs(squidTurn(this.yaw, travel)) < 1.85;
    this.faceYaw = ahead ? travel : travel + Math.PI;
    this.facePitch = clamp(squidPitchTo(velocity) * (ahead ? 0.6 : -0.6), -0.45, 0.45);
  }

  lampStep(dt) {
    const plan = this.plan;
    plan.clock += dt;
    const feeding = this.things.feeding;
    const spot = squidScratch.point.copy(feeding.position);
    spot.x += Math.sin(this.own) * 1.8;
    spot.z += Math.cos(this.own) * 1.8;
    spot.y += 3.2 + Math.sin(this.own * 2) * 0.8;
    this.desire.copy(spot).sub(this.position).clampLength(0, 2 * this.pace);
    const look = feeding.position.clone().sub(this.position);
    if (look.length() > 4) this.faceTravel(this.desire);
    else { this.faceYaw = squidYawTo(look); this.facePitch = clamp(squidPitchTo(look) * 0.6, -0.5, 0.6); }
    this.gazeAt.copy(feeding.position);
    this.gazeFor = 0.3;
    this.want.banded = 0.3;
    this.say('Goes to the feeding ring to wait', 'It has learnt that the flash means food there. (Squid can learn; this lamp lesson is the app\'s.)');
    if (plan.clock > plan.seconds) {
      this.plan = null;
      this.memory.lamp = Math.max(0, this.memory.lamp - 0.02);
    }
  }

  lookStep(dt) {
    const plan = this.plan;
    plan.seconds -= dt;
    const target = plan.entry ? plan.entry.center : plan.at;
    this.schoolStep(dt, { quiet: true });
    const away = target.clone().sub(this.position);
    this.faceYaw = squidYawTo(away);
    this.facePitch = clamp(squidPitchTo(away), -0.55, 0.55);
    this.gazeAt.copy(target);
    this.gazeFor = 0.3;
    this.want.banded = 0.3;
    this.say(plan.words, plan.why);
    if (plan.seconds <= 0 || (plan.entry && !this.world.rocks.includes(plan.entry))) this.plan = null;
  }

  // ---- moving ----
  // Keeps off the glass, the sand, rocks, things, weed and one another.
  steerClear() {
    const push = squidScratch.ahead.set(0, 0, 0);
    const ahead = squidScratch.other.copy(this.velocity).multiplyScalar(0.8).add(this.position);
    const room = 0.85 + this.length * 0.25;
    const surface = this.world.nearestSurface(ahead);
    if (surface.gap < room) push.addScaledVector(surface.normal, (room - Math.max(surface.gap, -0.5)) * 1.9);
    if (ahead.y > TANK.height - 1.3) push.y -= (ahead.y - (TANK.height - 1.3)) * 2;
    for (const plant of this.book?.plants ?? []) {
      const acrossX = this.position.x - plant.center.x;
      const acrossZ = this.position.z - plant.center.z;
      const flat = Math.hypot(acrossX, acrossZ) || 1;
      if (flat < plant.radius + 0.7 && this.position.y < plant.center.y + plant.height) {
        push.x += acrossX / flat * (plant.radius + 0.7 - flat) * 1.6;
        push.z += acrossZ / flat * (plant.radius + 0.7 - flat) * 1.6;
      }
    }
    // One another: a squid is long and thin, so the room is longer than it is wide.
    const facing = squidFacing(this.yaw, this.pitch);
    for (const mate of this.book?.all ?? []) {
      if (mate === this) continue;
      const apartX = this.position.x - mate.position.x;
      const apartY = this.position.y - mate.position.y;
      const apartZ = this.position.z - mate.position.z;
      const distance = Math.hypot(apartX, apartY, apartZ);
      if (distance > 3.6) continue;
      const along = apartX * facing.x + apartY * facing.y + apartZ * facing.z;
      const side = Math.sqrt(Math.max(0, distance * distance - along * along));
      const near = Math.hypot(along / (this.length * 1.5), side / (this.length * 0.68)) / (0.5 + 0.5 * (this.school?.tightness ?? 1));
      if (near >= 1) continue;
      const force = (1 - near) * 2.6 / (distance || 1);
      if (distance < 1e-3) push.x += this.own > 50 ? 1 : -1;
      push.x += apartX * force;
      push.y += apartY * force * 1.4;
      push.z += apartZ * force;
    }
    for (const { creature, room: keep } of this.near) {
      const distance = creature.position.distanceTo(this.position);
      if (distance >= keep || distance < 1e-3) continue;
      const force = (keep - distance) * 0.55 / distance;
      push.x += (this.position.x - creature.position.x) * force;
      push.y += Math.abs(this.position.y - creature.position.y) * force + (keep - distance) * 0.18;
      push.z += (this.position.z - creature.position.z) * force;
    }
    return push.clampLength(0, 3.5);
  }

  // Whatever it swims into stops it: mantle, tail, head and arm tips.
  constrain() {
    const facing = squidFacing(this.yaw, this.pitch);
    for (const [along, girth] of [[0, 0.27], [-0.54, 0.09], [0.55, 0.15], [1.0, 0.05]]) {
      const probe = squidScratch.point.copy(this.position).addScaledVector(facing, along * this.length);
      const surface = this.world.nearestSurface(probe);
      const room = girth * this.length;
      if (surface.gap >= room) continue;
      this.position.addScaledVector(surface.normal, room - surface.gap);
      const into = this.velocity.dot(surface.normal);
      if (into < 0) this.velocity.addScaledVector(surface.normal, -into);
    }
    this.world.keepIn(this.position, 0.45);
    this.position.y = Math.min(this.position.y, TANK.height - 0.55 - Math.abs(facing.y) * this.length * 0.6);
  }

  placeSpheres() {
    const facing = squidFacing(this.yaw, this.pitch);
    [-0.12, 0.5, -0.47].forEach((along, place) => this.spheres[place].center.copy(this.position).addScaledVector(facing, along * this.length));
  }

  update(dt) {
    const desired = this.steerClear().add(this.desire);
    this.velocity.lerp(desired, ease(this.accel, dt));
    this.position.addScaledVector(this.velocity, dt);
    const turn = squidTurn(this.yaw, this.faceYaw) * ease(3.5, dt);
    this.yaw += clamp(turn, -this.turnRate * dt, this.turnRate * dt);
    this.pitch += clamp((clamp(this.facePitch, -1.05, 1.05) - this.pitch) * ease(3.5, dt), -1.8 * dt, 1.8 * dt);
    this.constrain();
    this.placeSpheres();
    this.carryMeal(dt);
    this.animate(dt);
    this.blob.update(dt, this.world);
  }

  animate(dt) {
    const pose = this.pose;
    const pace = this.speed;
    const facing = squidFacing(this.yaw, this.pitch, squidScratch.point);
    const forward = this.velocity.dot(facing);
    // The funnel points back to go arms first, forward to go tail first.
    this.funnelWanted = forward > 0.35 ? 1 : 0;
    this.want.fold = Math.max(this.want.fold, smooth(2.6, 4.5, pace));
    this.want.flap = lerp(this.want.flap, 0.052, smooth(0.1, 1, pace) * (1 - this.want.fold));
    for (const name of SQUID_POSE) {
      const rate = name === 'reach' ? 30 : name === 'pale' || name === 'dark' || name === 'banded' ? 7 : 5;
      pose[name] += (this.want[name] - pose[name]) * ease(rate, dt);
    }
    this.wavePhase = (this.wavePhase + dt * (3.2 + pace * 2.6) * (forward < -0.1 ? -1 : 1)) % (TAU * 100);
    this.breathPhase = (this.breathPhase + dt * (3.4 + pace * 1.6 + (this.alarmed ? 4 : 0))) % (TAU * 100);
    this.pulse = Math.max(0, this.pulse - dt * 2.2);
  }

  // ---- drawing ----
  remember() {
    super.remember();
    this.lastYaw = this.yaw;
    this.lastPitch = this.pitch;
  }

  draw(amount) {
    const group = this.figure.group;
    group.position.lerpVectors(this.lastPosition, this.position, amount);
    group.rotation.set(lerp(this.lastPitch, this.pitch, amount), this.lastYaw + squidTurn(this.lastYaw, this.yaw) * amount, 0, 'YXZ');
    const uniforms = this.figure.uniforms;
    const pose = this.pose;
    for (const name of ['dark', 'banded', 'refusal', 'courting', 'spread', 'raise', 'wiggle', 'hold', 'reach', 'flap', 'fold', 'funnel']) {
      uniforms[name].value = pose[name];
    }
    uniforms.pale.value = Math.max(pose.pale, this.flash > 0 ? 0.7 : 0);
    uniforms.wave.value = this.wavePhase;
    uniforms.steer.value = clamp(squidTurn(this.yaw, this.faceYaw) * 3, -1.6, 1.6) + 0.5;
    const beat = Math.sin(this.breathPhase);
    uniforms.breath.value = 0.025 + 0.03 * beat + this.pulse * 0.14;
    uniforms.holdAt.value.copy(this.holdAt);
    uniforms.strikeAt.value.copy(this.strikeAt);
    // The eyes turn to what it is watching.
    if (this.gazeFor > 0) this.toLocal(this.gazeAt, uniforms.gaze.value).normalize();
    else uniforms.gaze.value.set(0, 0, 0.3);
    this.blob.draw();
  }

  // ---- what others can know of it ----
  get bodySpheres() { return this.spheres; }
  stirPoints() {
    const low = this.position.y - this.world.floorHeight(this.position.x, this.position.z) < 1.1;
    return low ? [{ key: this.stirKey, point: this.spheres[1].center, radius: 0.2 }] : [];
  }
  nearness(spot) { return Math.min(...this.spheres.map((sphere) => sphere.center.distanceTo(spot) - sphere.radius)); }

  // Food keeps clear of one that is hunting or passing low over it.
  menaceTo(foodKind) {
    if (regardOf(this, foodKind) !== 'prey') return null;
    const low = this.position.y - this.world.floorHeight(this.position.x, this.position.z) < 4;
    return low || this.plan?.kind === 'hunt' ? this : null;
  }

  activity() {
    if (this.fighting) return 'fighting';
    if (this.meal) return 'eating';
    if (this.alarmed && this.alarmed.clock >= 0 && this.alarmed.stage !== 'wary') return 'fleeing';
    if (this.plan?.kind === 'hunt') return 'hunting';
    return this.speed > 0.55 ? 'swimming' : 'resting';
  }

  get pace() { return clamp(this.speedShare, 0.25, 2.5); }

  halt() {
    this.dropFood();
    this.endSocial();
    this.plan = null;
  }

  dispose() {
    this.figure.dispose();
    this.blob.dispose();
  }

  saveState() {
    return { hunger: this.hunger, ink: this.ink, lamp: this.memory.lamp, deadFood: this.memory.deadFood, taps: this.memory.taps };
  }
}

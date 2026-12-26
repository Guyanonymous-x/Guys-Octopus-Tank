// What it notices and how it takes fright, and what you do to the tank. A scared
// school bunches up, jets away tail first, may leave blobs of ink, turns pale and
// closes up again (V2_RESEARCH.md, section 2: R 32, M 44; the times are a guess).
const SQUID_JET_SPEED = 7.5;               // tank units a second: about four body lengths
const SQUID_KEEP = { octopus: 4.2, cuttlefish: 3.2, mantis: 2.8, urchin: 1.9 };  // room it gives, plus their size

Object.assign(SquidCreature.prototype, {
  // Four times a second: who is near, and is anything coming at it?
  sense() {
    this.near = [];
    for (const other of this.cast.around(this, 11)) {
      const { creature, kind, distance, regard } = other;
      if (kind === 'squid') continue;
      const keep = (SQUID_KEEP[kind] ?? 2) + Math.min(creature.radius, 1.6);
      this.near.push({ creature, room: regard === 'threat' ? keep : keep * 0.65 });
      if (regard !== 'threat' || this.fighting) continue;
      // Only something coming this way is an attack; a hunter busy elsewhere is not.
      const closing = creature.velocity.dot(this.position.clone().sub(creature.position).normalize());
      const lunging = creature.mode === 'pounce' || creature.mode === 'strike' || creature.mode === 'chase';
      const rushing = closing > 1.5 || (lunging && closing > 0.3) || (other.activity === 'hunting' && closing > 0.9);
      if (this.alarmed && !(rushing && this.alarmed.stage === 'wary')) continue;
      const nerve = 1.35 - this.traits.boldness * 0.6;
      const reach = (rushing ? 4.6 : 2.6) * nerve + creature.radius * 0.6;
      const name = `the ${kind === 'octopus' ? 'octopus' : creature.def.name.toLowerCase()}`;
      if (distance < reach && rushing) this.scare(creature.position, 0.9, name);
      else if (distance < reach && !this.alarmed && this.cast.clock > (this.sizedUp?.get(creature) ?? 0)) {
        // A quiet one close by startles the school once; after that it is only given room.
        for (const mate of this.cast.ofKind('squid')) (mate.sizedUp ??= new WeakMap()).set(creature, this.cast.clock + 120);
        this.scare(creature.position, 0.55, name);
      } else if (distance < reach + 3.5) {
        // Watches it, fins spread, ready.
        this.gazeAt.copy(creature.position);
        this.gazeFor = 0.6;
        this.watching = { name: creature.def.name.toLowerCase(), until: this.cast.clock + 0.6 };
      }
    }
    for (const model of this.things.models) {
      if (!model.falling && !model.dragged) continue;
      const gap = model.entry.center.distanceTo(this.position) - Math.max(model.entry.radii.x, model.entry.radii.z);
      if (gap < 0.2) continue;
      if (model.falling && gap < 3.5 && model.entry.center.y > this.position.y - 1) this.scare(model.entry.center, 0.8, `${model.entry.name} coming down`);
      else if (gap < 1.6) this.scare(model.entry.center, 0.5, `${model.entry.name} pushing close`);
    }
  },

  // Frighten this one, and the others of its school a moment after.
  scare(from, level, what = 'something') {
    if (this.fighting) return;
    this.startAlarm(from, level, what, Math.random() * 0.08);
    if (level < 0.35) return;
    for (const mate of this.cast.ofKind('squid')) {
      if (mate === this || mate.fighting || mate.position.distanceTo(this.position) > 12) continue;
      mate.startAlarm(from, level * 0.92, what, 0.08 + Math.random() * 0.25);
    }
  },

  startAlarm(from, level, what, delay) {
    this.gazeAt.copy(from);
    this.gazeFor = 1.2;
    if (level < 0.35) { this.flash = 0.5; return; }
    if (this.alarmed && this.alarmed.stage !== 'wary' && this.alarmed.level >= level) return;
    this.endSocial();
    this.plan = null;
    if (this.meal && level >= 0.85) this.dropFood();
    this.alarmed = { from: from.clone(), level, what, stage: 'bunch', clock: -delay, pulse: 0, way: new THREE.Vector3(), inked: false };
  },

  // The clearest way to go from what frightened it.
  fleeWay(from) {
    const away = this.position.clone().sub(from).setY(0);
    if (away.lengthSq() < 0.01) away.set(Math.sin(this.own), 0, Math.cos(this.own));
    const middle = Math.atan2(away.x, away.z);
    let best = null;
    let bestScore = -Infinity;
    const point = new THREE.Vector3();
    for (let turn = -7; turn <= 7; turn++) {
      const yaw = middle + turn * 0.4;
      for (const climb of [0.25, -0.1, 0.55]) {
        const way = squidFacing(yaw, -climb);
        let clear = 0;
        for (let step = 1; step <= 5; step++) {
          point.copy(this.position).addScaledVector(way, step * 1.5);
          const inside = this.world.inTank(point, 0.8) && point.y < TANK.height - 0.8;
          if (!inside || this.world.nearestSurface(point, { glass: false }).gap < 0.6) break;
          clear = step;
        }
        const score = clear * 0.7 + Math.cos(turn * 0.4) * 2.2 - Math.abs(climb - 0.25) * 0.6 + Math.random() * 0.3;
        if (score > bestScore) { bestScore = score; best = way; }
      }
    }
    return best;
  },

  leaveInk(toward) {
    if (this.ink < 1) return false;
    this.ink -= 1;
    const at = this.toWorld(0, -0.1, 0.62);
    this.blob.leave(at, this.yaw, this.pitch, this.length * 0.85, toward.clone().multiplyScalar(0.7));
    if (typeof tankSound !== 'undefined') tankSound.play('ink');
    return true;
  },

  squirtJet() {
    this.pulse = 1;
  },

  alarmStep(dt) {
    const alarm = this.alarmed;
    alarm.clock += dt;
    if (alarm.clock < 0) { this.schoolStep(dt); return; }
    const toThreat = alarm.from.clone().sub(this.position);
    this.gazeAt.copy(alarm.from);
    this.gazeFor = 0.4;
    if (alarm.stage === 'bunch') {
      this.faceYaw = squidYawTo(toThreat);
      this.facePitch = clamp(squidPitchTo(toThreat), -0.6, 0.6);
      this.turnRate = 8;
      this.desire.copy(this.velocity).multiplyScalar(0.3);
      Object.assign(this.want, { pale: 0.35, banded: 0.6, spread: 0, wiggle: 0.2 });
      this.say(`Startled by ${alarm.what}: pulls its arms together`, 'In a school, one squid taking fright sets off the rest at once.');
      if (alarm.clock < 0.22) return;
      alarm.way.copy(this.fleeWay(alarm.from));
      alarm.stage = 'jet';
      alarm.clock = 0;
      alarm.burst = lerp(0.7, 1.7, alarm.level) * (0.85 + Math.random() * 0.3);
      // At least one of a frightened school inks; the others only now and then.
      const inkedAlready = this.cast.ofKind('squid').some((mate) => mate !== this && mate.blob.alive && mate.blob.age < 2);
      alarm.inked = alarm.level > 0.6 && (!inkedAlready || Math.random() < 0.3) && this.leaveInk(alarm.way.clone().negate());
      this.flash = 1.2;
      this.squirtJet();
    }
    if (alarm.stage === 'jet') {
      const speed = SQUID_JET_SPEED * this.traits.jet * clamp(this.pace, 0.4, 1.6) * (1 - 0.45 * alarm.clock / alarm.burst);
      this.desire.copy(alarm.way).multiplyScalar(speed);
      this.accel = 10;
      this.turnRate = 10;
      // Tail first: the head stays toward what it fled from.
      this.faceYaw = squidYawTo(alarm.way) + Math.PI;
      this.facePitch = clamp(-squidPitchTo(alarm.way), -0.6, 0.6);
      this.mode = 'swim';
      Object.assign(this.want, { pale: 0.9, spread: 0, wiggle: 0.1, fold: 1 });
      alarm.pulse += dt;
      if (alarm.pulse > 0.45) { alarm.pulse = 0; this.squirtJet(); }
      this.say(alarm.inked ? 'Jets away tail first, leaving a blob of ink' : 'Jets away tail first',
        alarm.inked ? 'The blue-black blob is about its own size: an attacker may go for that instead.'
          : 'Water squirted forward through the funnel shoots it backward.');
      if (alarm.clock < alarm.burst) return;
      alarm.stage = 'wary';
      alarm.clock = 0;
      alarm.lasts = lerp(6, 18, alarm.level) * (1.35 - this.traits.boldness * 0.7);
      this.regroup(alarm.lasts);
    }
    if (alarm.stage === 'wary') {
      this.schoolStep(dt, { quiet: true });
      const left = 1 - alarm.clock / alarm.lasts;
      Object.assign(this.want, { pale: 0.75 * Math.max(0, left - 0.25), banded: 0.55 * left });
      this.say('Keeps close to the others, still pale and watchful', 'After a fright a school closes up again and stays wary for a while.');
      if (alarm.clock >= alarm.lasts) this.alarmed = null;
    }
  },

  // The school gathers again where its members have ended up.
  regroup(seconds) {
    const school = this.school;
    if (!school) return;
    const middle = new THREE.Vector3();
    for (const member of school.members) middle.addScaledVector(member.position, 1 / school.members.length);
    this.world.keepIn(middle, 2);
    middle.y = clamp(Math.max(middle.y, this.world.surfaceHeight(middle.x, middle.z) + 2), 1.5, TANK.height - 2);
    school.anchor.copy(middle);
    school.goal.copy(middle);
    school.velocity.set(0, 0, 0);
    school.goalIn = seconds;
    school.wary = seconds;
  },

  // ---- what you do to the tank ----
  tapped(spot) {
    if (this.fighting) return;
    const distance = spot.distanceTo(this.position);
    if (distance > 11) return;
    this.memory.taps = Math.min(8, this.memory.taps + 1);
    this.gazeAt.copy(spot);
    this.gazeFor = 1.5;
    if (this.memory.taps > 4.2) {
      this.flash = 0.35;
      this.note('Looks toward the tapping, and no longer runs', 'Animals stop fleeing a harmless thing that keeps happening (habituation).', 3);
    } else if (distance < 6) this.scare(spot, distance < 3.5 ? 0.85 : 0.65, 'a tap on the glass');
    else this.startAlarm(spot, 0.2, 'a tap', 0);
  },

  stoneDropped(model) {
    const distance = model.entry.center.distanceTo(this.position);
    if (distance < 9) this.scare(model.entry.center, distance < 5 ? 1 : 0.6, 'a big stone');
  },

  noticeModel(entry) {
    if (!entry || this.fighting || this.alarmed || this.meal || this.plan?.kind === 'hunt') return;
    if (entry.center.distanceTo(this.position) > 10 || this.traits.curiosity < 0.3) return;
    this.plan = {
      kind: 'look', entry, seconds: 2 + this.traits.curiosity * 5,
      words: `Turns to look at ${entry.name}`, why: 'A squid studies a new thing from a little way off; it has no use for it.',
    };
  },

  playNow() {
    const toy = this.things.models.filter((model) => !model.carried)
      .sort((first, second) => first.entry.center.distanceTo(this.position) - second.entry.center.distanceTo(this.position))[0];
    if (!toy) { this.note('There is nothing to look at', 'Squid have not been reported to play; they do watch things.', 3); return; }
    this.plan = {
      kind: 'look', entry: toy.entry, seconds: 6,
      words: `Watches ${toy.entry.name}`, why: 'No play has been reported in squid: it watches, and keeps its distance.',
    };
  },

  heardSignal() {
    if (this.fighting || this.alarmed || this.meal) return;
    this.gazeAt.copy(this.things.feeding.position);
    this.gazeFor = 2;
    if (this.memory.lamp > 0.25 && !this.ill) this.plan = { kind: 'lamp', clock: 0, seconds: 11 + Math.random() * 7 };
    else this.note('Notices the flash of the lamp', 'It has not yet learnt what the flash means: feed it at the ring a few times.', 3);
  },

  callTo(point) {
    const school = this.school ?? squidSchools(this.cast, 0).schools.get(this.order);
    if (!school) return;
    const spot = point.clone();
    this.world.keepIn(spot, 2);
    spot.y = clamp(Math.max(spot.y + 3, this.world.surfaceHeight(spot.x, spot.z) + 2.5), 2, TANK.height - 2);
    school.called = { point: spot, seconds: 20 };
    if (!this.alarmed) this.note('Swims over to where you clicked', 'The school goes as one.', 3);
  },

  command(order) {
    if (this.order === order) return;
    this.order = order;
    this.endSocial();
    if (this.plan?.kind !== 'hunt') this.plan = null;
    if (order === 'hunt') {
      this.noHunt = 0;
      this.keen = this.cast.clock + 90;
      this.foodIn = 0.2;
    }
  },

  forget(entry) { if (this.plan?.entry === entry) this.plan = null; },
  watchesPointer() { return !this.meal && !this.alarmed && !this.fighting && this.plan?.kind !== 'hunt'; },
  watchPointer(spot) {
    this.gazeAt.copy(spot);
    this.gazeFor = 0.3;
  },
  setSpeed(share) { this.speedShare = share; },

  // ---- the words in the panel ----
  status() {
    const looking = this.lookingAt();
    const skin = this.pose.pale > 0.5 ? 'pale' : this.pose.refusal > 0.5 ? 'dark "no" pattern' : this.pose.courting > 0.5 ? 'courting pattern'
      : this.pose.dark > 0.45 ? 'dark display' : this.pose.banded > 0.35 ? 'banded' : 'clear, with glinting spots';
    const doing = this.fighting ? this.doing || 'In a contest' : this.doing;
    return {
      doing,
      why: this.why,
      pace: `it is ${hungerWord(this.hunger)} · ${this.things.daylight.part.name} · skin: ${skin}`
        + (looking ? ` · watching ${looking}` : '') + (this.strain > 0.2 ? ' · ill' : this.health < 0.9 ? ' · hurt' : ''),
      learnt: `What it has learnt about the lamp: ${Math.round(this.memory.lamp * 100)}%`,
    };
  },

  lookingAt() {
    if (this.gazeFor <= 0) return null;
    const at = this.gazeAt;
    if (at.distanceTo(this.cast.viewer) < 2) return 'you';
    const other = this.cast.members.find((member) => member !== this && member.position.distanceTo(at) < 1.2);
    if (other) return other.name;
    const food = this.things.food.find((piece) => !piece.boxed && piece.position.distanceTo(at) < 1.2);
    if (food) return `the ${food.spec.name}`;
    const rock = this.world.rocks.find((entry) => entry.center.distanceTo(at) < Math.max(entry.radii.x, entry.radii.z) + 0.4);
    return rock ? rock.name : null;
  },
});

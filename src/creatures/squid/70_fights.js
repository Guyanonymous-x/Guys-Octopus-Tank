// Its moves in a fight (34_fights.js keeps the order). Two kinds come up: a
// contest between males, side by side with patterns showing and fins beating,
// which the loser leaves (R: section "Fights between two of the same kind", the
// length a guess); and an octopus trying to catch one, where all the squid wants
// is to be gone: ink and jet (this part is a guess).
Object.assign(SquidCreature.prototype, {
  canFight() { return this.health > 0.3 && !this.meal && !this.alarmed; },
  stillFighting() { return true; },
  fightStrength() {
    return 0.34 * this.traits.size * (0.7 + this.traits.boldness * 0.6) * (this.male ? 1 : 0.85) * this.health;
  },

  // Near enough for the other to touch it at all.
  withinReach(other) { return this.position.distanceTo(other.position) <= this.radius + other.radius + 1.4; },

  // Two of its own kind have a contest, unless one of them means to eat the other.
  contest(other) { return other.kind === 'squid' && !this.canEat(other) && !other.canEat(this); },

  fightStart(other) {
    if (this.meal) this.dropFood();
    if (!this.contest(other)) this.endSocial();
    this.plan = null;
    this.alarmed = null;
    this.fled = null;
    this.restPose();
  },

  // Everything a fight move does begins from a clear head.
  fightPose(other) {
    this.restPose();
    this.gazeAt.copy(other.position);
    this.gazeFor = 0.4;
    this.accel = 2.4;
    this.turnRate = 3;
    this.mode = 'settle';
  },

  // Gets away fast, tail first.
  jetFrom(other, ink) {
    if (!this.fled) {
      this.fled = this.fleeWay(other.position);
      if (ink) this.leaveInk(this.fled.clone().negate());
      this.squirtJet();
      this.flash = 1;
    }
    this.desire.copy(this.fled).multiplyScalar(SQUID_JET_SPEED * this.traits.jet * 0.85);
    this.accel = 9;
    this.turnRate = 9;
    this.faceYaw = squidYawTo(this.fled) + Math.PI;
    this.facePitch = clamp(-squidPitchTo(this.fled), -0.6, 0.6);
    this.mode = 'swim';
    Object.assign(this.want, { pale: 0.9, fold: 1, wiggle: 0.1 });
  },

  fightApproach(other, dt) {
    this.fightPose(other);
    if (!this.contest(other)) {
      const toward = other.position.clone().sub(this.position);
      this.desire.copy(toward).clampLength(0, 2 * this.pace);
      this.faceTravel(this.desire);
      this.say(`Goes for ${other.name}`, 'A hungry squid sometimes takes another animal much smaller than itself.');
      return this.withinReach(other);
    }
    const side = other.position.clone().sub(this.position).dot(squidRight(other.yaw)) > 0 ? -1 : 1;
    const gap = this.swimBeside(other, side, 1.25);
    Object.assign(this.want, { courting: 0.7, dark: 0.3, raise: 0.3 });
    this.say(`Moves up beside ${other.name}`, 'A male that will not give way swims up alongside the other.');
    return gap < 0.9;
  },

  fightDisplay(other, dt) {
    this.fightPose(other);
    if (this.canEat(other)) {                  // creeping up: it must not be seen coming
      this.desire.copy(other.position).sub(this.position).clampLength(0, 1.4 * this.pace);
      this.faceTravel(this.desire);
      Object.assign(this.want, { banded: 0.5, raise: 0.25 });
      this.say(`Creeps up on ${other.name}`, 'A starving squid sometimes takes a much smaller animal, a smaller squid among them.');
      return;
    }
    if (this.contest(other)) {
      const fight = this.fighting;
      const side = this.position.clone().sub(other.position).dot(squidRight(other.yaw)) < 0 ? -1 : 1;
      this.swimBeside(other, side, 1.15);
      if (fight?.sides[0] === other) this.faceYaw = other.yaw;
      else this.faceYaw = this.yaw;
      Object.assign(this.want, { courting: 0.8, dark: 0.55, spread: 0.2, raise: 0.55, flap: 0.075 });
      this.say(`Side by side with ${other.name}, both showing their patterns`,
        'Male reef squid size each other up side by side before anything comes to blows.');
      return;
    }
    // Something that hunts it: it does not wait to be reached. One of its own
    // school is not expected, so then it is often taken by surprise.
    const wary = other.kind === 'squid' ? Math.random() < dt * 0.25
      : this.position.distanceTo(other.position) < 6.5 || Math.random() < dt * 0.6;
    if (!this.fled && wary) {
      this.jetFrom(other, this.withinReach(other) || Math.random() < 0.5);
    }
    if (this.fled) {
      this.jetFrom(other, false);
      this.say(`Jets away from ${other.name}`, 'Big eyes: a squid usually sees a hunter coming and is gone.');
    } else {
      this.desire.set(0, 0, 0);
      Object.assign(this.want, { banded: 0.8, spread: 0.3, raise: 0.6 });
      this.say(`Watches ${other.name} with its arms spread`, 'It shows a threat pattern, ready to jet.');
    }
  },

  fightWilling(other) { return this.canEat(other) || (this.contest(other) && this.traits.boldness > 0.25); },

  fightAttack(other, dt) {
    this.fightPose(other);
    if (this.canEat(other)) {                  // its arms and tentacles round what it has caught
      this.desire.copy(other.position).sub(this.position).clampLength(0, 2.4 * this.pace);
      this.faceTravel(this.desire);
      Object.assign(this.want, { reach: 0.8, spread: 0.3 });
      this.say(`Seizes ${other.name} with its tentacles`, 'A squid catches with its two long tentacles and holds with its arms.');
      return this.withinReach(other) ? dt * 0.3 : 0;
    }
    if (!this.contest(other)) return 0;
    const side = this.position.clone().sub(other.position).dot(squidRight(other.yaw)) < 0 ? -1 : 1;
    this.swimBeside(other, side, 0.95);
    if (this.fighting?.sides[0] !== other) this.faceYaw = this.yaw;
    Object.assign(this.want, { courting: 0.6, dark: 0.8, spread: 0.35, raise: 0.6, flap: 0.11 });
    this.say(`Beats fins against ${other.name}`, 'Contesting males strike at each other with their fins.');
    return dt * 0.022 * clamp(this.fightStrength() / Math.max(0.05, other.fightStrength()), 0.5, 2);
  },

  hurt(harm, by) {
    if (harm <= 0 || (by && !this.withinReach(by))) return;   // it cannot be touched from there
    this.health = Math.max(0, this.health - harm);
    this.flash = 0.4;
  },

  givesUp(other) {
    if (!this.contest(other)) return this.health < 0.65;
    return (this.fighting?.clock ?? 0) > 1 + this.traits.boldness * 2.5 && this.fightStrength() <= other.fightStrength();
  },

  // In a hunter's grip, or nearly: a squid is slippery and fast. A much bigger
  // squid's tentacles are harder to get out of.
  escapes(hunter, dt) { return !this.withinReach(hunter) || Math.random() < dt * (hunter.kind === 'squid' ? 0.2 : 1.1) * this.traits.jet; },

  fightRetreat(other, dt, clock) {
    this.fightPose(other);
    if (!this.contest(other)) {
      this.jetFrom(other, true);
      this.say(`Inks and jets clear of ${other.name}`, 'A blob of ink is left behind for the hunter; the squid is off tail first.');
      return clock > 1.6;
    }
    const away = this.position.clone().sub(other.position).setY(0);
    if (away.lengthSq() < 0.01) away.set(1, 0, 0);
    this.desire.copy(away.setLength(1.9)).setY(-0.2);
    this.faceTravel(this.desire);
    this.want.pale = 0.6;
    this.say('Pales and drops back: it has lost the contest', 'The loser leaves its place; a contest rarely hurts either.');
    return clock > 2;
  },

  fightEat(other, dt, clock) {
    this.fightPose(other);
    this.desire.multiplyScalar(0.9);
    other.position.copy(this.toWorld(0, -0.01, 0.72));
    Object.assign(this.want, { hold: 0.9, banded: 0.4 });
    this.holdAt.set(0, -0.01, 0.72);
    this.say(`Eats ${other.name}`, other.kind === 'squid' ? 'Reef squid sometimes eat smaller squid.' : 'Mantis shrimps are among what reef squid eat.');
    return clock > 6;
  },

  fightOver(outcome, other, fight) {
    this.fled = null;
    this.desire.set(0, 0, 0);
    if (outcome === 'eaten') {
      if (fight?.winner === this) this.hunger = Math.max(0, this.hunger - 0.6);
      return;
    }
    if (other.kind !== 'squid' || other.canEat(this) || fight?.how === 'eaten') {
      // Still on edge for a while.
      if (outcome === 'broken off') return;
      this.alarmed = { from: other.position.clone(), level: 0.7, what: other.name, stage: 'wary', clock: 0, lasts: 12, pulse: 0, way: new THREE.Vector3(), inked: false };
      return;
    }
    if (fight?.loser === this) {
      this.endSocial();
      this.beaten = 150;
      this.note('Gives up and drops back in the school', 'The loser of a contest drops out of line.', 4);
    } else if (fight?.winner === this) {
      // A challenger that wins takes the female's side.
      if (this.social?.role === 'rival') {
        const female = other.social?.mate;
        other.endSocial();
        this.social = null;
        if (female && !female.alarmed) {
          this.social = { role: 'guard', mate: female, clock: 0, side: 1, facing: 0, lasts: 40 };
          female.social = { role: 'guarded', mate: this, clock: 0 };
        }
      }
      this.signalFor = 1.5;
      this.note('Wins the contest and keeps his place by the female', 'The bigger or bolder male usually holds on.', 4);
    } else this.courtIn = 45;
  },

  squareUp() { this.signalFor = 2.5; },
  giveWay(other) { this.scare(other.position, 0.45, other.name); },
});

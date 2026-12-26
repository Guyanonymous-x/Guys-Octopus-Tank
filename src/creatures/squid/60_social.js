// What squid signal to one another with their skin and arms: courting, mating,
// the female's "no" pattern, a male guarding his mate, contests between males and
// short threats inside the school (V2_RESEARCH.md, section 2 and "Fights
// between two of the same kind": R 37, M 38; the times and odds are a guess).
const SQUID_CONTEST = { approach: 6, display: 4, clash: 4, part: 4 };   // seconds
const SQUID_STARVED = 0.85;   // hunger above which it takes a much smaller animal
const squidRight = (yaw) => new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

Object.assign(SquidCreature.prototype, {
  endSocial() {
    const social = this.social;
    this.social = null;
    if (social?.mate.social?.mate === this) social.mate.social = null;
  },

  // Very hungry, it now and then takes a much smaller squid, or a small mantis
  // shrimp caught out of its burrow (V2_RESEARCH.md, sections 2 and 6).
  preyOnSmaller(dt) {
    if (this.hunger <= SQUID_STARVED || this.ill || this.school?.wary > 0 || !this.canFight() || Math.random() > dt * 0.1) return false;
    const small = this.cast.around(this, 5).find((sensed) => (sensed.kind === 'squid' || sensed.kind === 'mantis') && sensed.regard === 'prey'
      && !['hiding', 'resting', 'sleeping'].includes(sensed.kind === 'mantis' ? sensed.activity : ''));
    if (!small) return false;
    this.endSocial();
    return !!this.cast.startFight(this, small.creature, { approach: 6, display: 0.8, clash: 5 });
  },

  // Whether anything new starts between this one and another.
  socialThink(dt) {
    if (this.preyOnSmaller(dt)) return;
    const social = this.social;
    if (social) {
      const { mate } = social;
      const gone = !this.cast.members.includes(mate) || mate.fighting || mate.alarmed || mate.order !== this.order
        || (social.role === 'rival' ? mate.social?.role !== 'guard' : mate.social?.mate !== this);
      if (gone) this.endSocial();
      return;
    }
    if (this.order === 'display') this.courtIn = Math.min(this.courtIn, 9);
    const calm = !this.school?.wary && !this.ill && !this.plan && this.order !== 'hunt' && this.health > 0.7;
    if (!this.male || !calm) return;
    const mates = this.book.all.filter((mate) => mate !== this && mate.order === this.order && mate.free && !mate.ill);
    // Now and then two males warn each other off in passing.
    this.scuffleIn = (this.scuffleIn ?? 4 + Math.random() * 14) - dt;
    if (this.scuffleIn <= 0) {
      this.scuffleIn = 9 + Math.random() * 22;
      const other = mates.find((mate) => mate.male && mate.position.distanceTo(this.position) < 3);
      if (other) { this.signalFor = 1.8; other.signalFor = 1.4; }
    }
    if (this.courtIn > 0 || this.beaten > 0 || this.hunger > 0.65) return;
    const females = mates.filter((mate) => !mate.male && mate.position.distanceTo(this.position) < 9)
      .sort((first, second) => first.position.distanceTo(this.position) - second.position.distanceTo(this.position));
    const unclaimed = females.find((female) => !female.social);
    if (unclaimed) {
      // She accepts a big male more readily; a hungry one says no.
      const chance = clamp(0.55 + (this.traits.size - unclaimed.traits.size) * 1.2, 0.2, 0.85);
      const refused = unclaimed.hunger > 0.6 || Math.random() > chance;
      const side = this.position.clone().sub(unclaimed.position).dot(squidRight(unclaimed.yaw)) < 0 ? -1 : 1;
      this.social = { role: 'court', mate: unclaimed, clock: 0, alongside: 0, refused, side };
      unclaimed.social = { role: 'courted', mate: this, clock: 0, refused };
      this.courtIn = 55 + Math.random() * 80;
      return;
    }
    const guarded = females.find((female) => female.social?.role === 'guarded');
    if (guarded && this.traits.boldness > 0.45) {
      this.social = { role: 'rival', mate: guarded.social.mate, clock: 0 };
      this.courtIn = 55 + Math.random() * 80;
    } else this.courtIn = 8;
  },

  // Swims beside `other`, facing as it does.
  swimBeside(other, side, apart, lift = 0) {
    const spot = squidRight(other.yaw).multiplyScalar(side * apart).add(other.position);
    spot.y += lift;
    this.world.keepIn(spot, 0.8);
    const away = spot.sub(this.position);
    const gap = away.length();
    this.desire.copy(other.velocity).addScaledVector(away, 1.3).clampLength(0, 2.1 * this.pace);
    if (gap < 4) { this.faceYaw = other.yaw; this.facePitch = other.pitch * 0.5; }
    else this.faceTravel(this.desire);
    return gap;
  },

  socialStep(dt) {
    const social = this.social;
    const { mate } = social;
    social.clock += dt;
    this.schoolStep(dt, { quiet: true });
    this.gazeAt.copy(mate.position);
    this.gazeFor = 0.4;
    if (social.role === 'court') {
      if (this.swimBeside(mate, social.side, 1.35, -0.1) < 0.9) social.alongside += dt;
      Object.assign(this.want, { courting: 1, raise: 0.18, flap: 0.06 });
      this.say('Courts a female: draws alongside showing his pattern', 'A male reef squid swims beside a female and signals to her with his skin.');
      if (social.refused && social.alongside > 3.5) {
        this.endSocial();
        this.note('Draws off: she showed him her "no" pattern', 'A dark pattern on the female means no, and the male gives up.', 4);
      } else if (!social.refused && social.alongside > 6) {
        social.role = 'mating';
        social.clock = 0;
        mate.social = { role: 'mating', mate: this, clock: 0, female: true };
      } else if (social.clock > 26) this.endSocial();
    } else if (social.role === 'courted') {
      const near = mate.position.distanceTo(this.position) < 2.8;
      if (social.refused && near && social.clock > 2) {
        this.want.refusal = 1;
        this.desire.addScaledVector(this.position.clone().sub(mate.position).setY(0).normalize(), 0.7);
        this.say('Shows the dark "no" pattern and edges away', 'A female that will not mate shows a dark pattern to the male.');
      } else this.say(social.refused ? 'Watches the male coming alongside' : 'Lets the male swim alongside', 'She holds her place while he signals.');
    } else if (social.role === 'mating') {
      if (social.female) {
        this.desire.multiplyScalar(0.4);
        this.say('Mating', 'Reef squid mate swimming, the male reaching his arms to the female.');
        return;
      }
      this.swimBeside(mate, social.side, 0.75, -0.35);
      Object.assign(this.want, { courting: 0.8, spread: 0.25, raise: 0.55 });
      this.say('Mating: reaches his arms to her', 'He passes her a packet of sperm with one arm; it takes seconds.');
      if (social.clock < 5) return;
      social.role = 'guard';
      social.clock = 0;
      social.facing = 0;
      social.lasts = 35 + Math.random() * 55;
      mate.social = { role: 'guarded', mate: this, clock: 0 };
    } else if (social.role === 'guard') {
      const rival = this.book.all.filter((other) => other !== this && other !== mate && other.male && other.order === this.order
        && other.free && !(other.beaten > 0) && other.position.distanceTo(mate.position) < 2.7)   // one that gave way is let be
        .sort((first, second) => first.position.distanceTo(mate.position) - second.position.distanceTo(mate.position))[0];
      if (rival) {
        // Puts himself between her and the other male.
        const between = rival.position.clone().sub(mate.position).setY(0).setLength(1.3).add(mate.position);
        this.world.keepIn(between, 0.8);
        this.desire.copy(mate.velocity).addScaledVector(between.sub(this.position), 1.3).clampLength(0, 2.1 * this.pace);
        this.faceYaw = mate.yaw;
        this.facePitch = 0;
        this.gazeAt.copy(rival.position);
        Object.assign(this.want, { dark: 0.6, raise: 0.5, spread: 0.3, courting: 0.4 });
        this.say('Guards his mate: shows the other male a dark display', 'The male stays by the female and keeps other males off.');
        if (rival.position.distanceTo(this.position) < 3.6) {
          social.facing += dt;
          rival.signalFor = 0.3;
          rival.gazeAt.copy(this.position);
          rival.gazeFor = 0.3;
        }
        if (social.facing > 2.6) {
          social.facing = 0;
          if (rival.traits.boldness > 0.4 && !rival.beaten && this.cast.startFight(rival, this, SQUID_CONTEST)) return;
          rival.endSocial();
          rival.beaten = 90;
          rival.note('Gives way to the guarding male', 'Most contests end with one squid dropping back.', 4);
        }
      } else {
        this.swimBeside(mate, social.side, 1.35);
        Object.assign(this.want, { courting: 0.35 });
        this.say('Guards his mate, swimming beside her', 'After mating a male reef squid stays close to the female.');
      }
      if (social.clock > social.lasts) this.endSocial();
    } else if (social.role === 'guarded') {
      this.say('Swims on, her mate keeping guard beside her', 'The male stays close and keeps other males off.');
    } else {
      const female = mate.social.mate;
      const side = mate.position.clone().sub(female.position).dot(squidRight(female.yaw)) < 0 ? 1 : -1;
      this.swimBeside(female, side, 1.6);
      Object.assign(this.want, { courting: 0.6, raise: 0.25, dark: 0.25 });
      this.say('Challenges for a guarded female', 'Males contest a female: side by side, showing their patterns.');
      if (social.clock > 16) this.endSocial();
    }
  },
});

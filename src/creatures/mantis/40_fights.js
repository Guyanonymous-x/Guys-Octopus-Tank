// Fights. Against its own kind it is mostly show and rule: clubs spread, then
// turns at striking the other's curled tail, and the one that lands more blows
// wins (studied in relatives: V2_RESEARCH.md). Against an octopus or anything
// else it stands in its door and hits.

const MANTIS_TURN = 1.4; // seconds each, at the other's tail

MANTIS_STATES.fight = { step() {} };

Object.assign(MantisCreature.prototype, {
  canFight() { return this.health > 0.3 && this.strain < 0.8 && !this.shut && !(this.atHome && this.depth > 0.75); },

  stillFighting() { return this.state === 'fight'; },

  // About 1 for a middling one; more on its own doorstep.
  fightStrength() {
    return this.span ** 2 * Math.sqrt(this.traits.force / 900) * (0.6 + 0.67 * this.traits.boldness) * this.health
      * (this.defending ? 1.25 : 1);
  },

  fightStart(other, fight) {
    const defending = !!this.burrow && this.burrow.built >= 1 && this.doorGap(this.position) < 2.8;
    if (this.meal) { this.things.letGo(this.meal.food); this.meal = null; }
    this.begin('fight');
    this.defending = defending;
    if (defending && other.kind === 'mantis' && !fight.homeOf) fight.homeOf = this;
    this.bout = { blows: 0, turn: -1, again: -1, extra: false, wait: 0.3 };
    this.grabbed = false;
    this.grabAt = null;
    this.met.set(other, this.cast.clock);
    this.still();
  },

  // Whether, and when, a hunter gets its arms or jaws round it before it has
  // driven the hunter off. In its own doorway this is much harder.
  decideGrab(other) {
    if (!other.canEat?.(this)) return Infinity;
    const ratio = other.fightStrength() / Math.max(0.05, this.fightStrength());
    const chance = clamp(0.22 * ratio * ratio * (this.defending ? 0.5 : 1.7), 0.04, 0.8);
    return Math.random() < chance ? 0.5 + Math.random() * 2.5 : Infinity;
  },

  fightApproach(other) {
    this.still();
    const near = flatGap(other.position, this.position) <= this.radius + other.radius + 0.7;
    this.spreadWant = 0.7;
    if (this.inside > 0 && !near) this.comeOut(3);
    // It comes only a little way out from its door.
    if (!near && this.inside === 0 && (!this.defending || this.doorGap(other.position) < 4.5)) {
      this.walkTo(other.position, 'hurry', this.radius + other.radius + 0.55);
    } else this.lookToward(other.position);
    this.attendTo(other.position, 0.5);
    this.say(`Comes at ${other.name}`, MANTIS_WHY.defend);
    return near;
  },

  fightDisplay(other) {
    this.still();
    this.lookToward(other.position);
    this.attendTo(other.position, 0.5);
    this.spreadWant = 1;
    this.pitchWant = 0.22;
    this.peekWant = 1;
    this.say(`Spreads its clubs at ${other.name}`, other.kind === 'octopus' ? MANTIS_WHY.octopus : MANTIS_WHY.defend);
  },

  // Against its own kind it hardly ever settles by show alone.
  fightWilling(other) { return this.fightStrength() > other.fightStrength() * (other.kind === 'mantis' ? 0.45 : 0.3); },

  fightAttack(other, dt, clock) {
    this.still();
    const bout = this.bout;
    const gap = flatGap(other.position, this.position);
    const ratio = this.fightStrength() / Math.max(0.05, other.fightStrength());
    this.lookToward(other.position);
    this.attendTo(other.position, 0.5);
    this.peekWant = 1;

    if (other.kind === 'mantis') {
      const contact = this.radius + other.radius * 0.8 + 0.1;
      const turn = Math.floor(clock / MANTIS_TURN);
      const phase = clock % MANTIS_TURN;
      if (gap > contact + 0.2 && (this.inside > 0)) this.comeOut(3);
      if (turn % 2 !== this.fighting.sides.indexOf(this)) {   // its turn to take it
        this.curlWant = 1;
        this.pitchWant = 0.6;
        if (gap > contact + 0.25) this.walkTo(other.position, 'walk', contact);
        this.say(`Takes ${other.name}'s blows on its curled tail`, MANTIS_WHY.ritual);
        return 0;
      }
      if (gap > contact + 0.1) this.walkTo(other.position, 'hurry', contact);
      this.cockWant = phase < 0.42 ? 1 : 0;
      this.say(`Strikes at ${other.name}'s tail`, MANTIS_WHY.ritual);
      const harm = 0.026 * clamp(ratio * ratio, 0.5, 4);
      if (phase >= 0.42 && bout.turn < turn && gap < contact + 0.7) {
        bout.turn = turn;
        bout.extra = Math.random() < clamp(ratio - 0.55, 0.08, 0.9);
        bout.blows++;
        this.blow(other.position);
        return harm;
      }
      if (bout.extra && phase >= 0.9 && bout.turn === turn && bout.again < turn) {
        bout.again = turn;
        bout.blows++;
        this.blow(other.position);
        return harm;
      }
      return 0;
    }

    const reach = this.reach + other.radius * 0.72;
    this.grabAt ??= this.decideGrab(other);
    if (clock >= this.grabAt && gap < reach + 1.5) this.grabbed = true;
    if (this.grabbed) {                         // held: it thrashes and can hardly strike
      this.curlWant = 0.7 + Math.sin(this.cast.clock * 19) * 0.3;
      this.flinch = 0.2;
      this.say(`Caught in the grip of ${other.name}`, MANTIS_WHY.octopus);
      return 0;
    }
    if (gap > reach + 0.15) {
      if (this.inside > 0) this.comeOut(4);
      if (!this.defending || this.doorGap(other.position) < 5) this.walkTo(other.position, 'dash', reach);
    }
    bout.wait -= dt;
    this.cockWant = bout.wait < 0.3 ? 1 : 0;
    this.spreadWant = bout.wait > 0.45 ? 0.5 : 0;
    this.say(`Hits out at ${other.name}`, other.kind === 'octopus' ? MANTIS_WHY.octopus : MANTIS_WHY.defend);
    if (bout.wait > 0 || gap > reach + 0.8) return 0;
    bout.wait = 0.7 + Math.random() * 0.5;
    bout.blows++;
    this.blow(other.position);
    return 0.078 * clamp(ratio, 0.4, 2.2) * Math.sqrt(this.traits.force / 900);
  },

  hurt(harm) {
    this.health = Math.max(0, this.health - harm - (this.grabbed ? 0.012 : 0));
    if (harm > 0.012) this.flinch = 0.22;
  },

  // Against its own kind: the one behind in blows, once each has had two turns.
  givesUp(other) {
    if (other.kind === 'mantis' && this.fighting) {
      const turn = Math.floor(this.fighting.clock / MANTIS_TURN);
      const phase = this.fighting.clock % MANTIS_TURN;
      if (turn >= 4 && turn % 2 === 0 && phase < 0.4 && (this.bout?.blows ?? 0) < (other.bout?.blows ?? 0)) return true;
      return this.health < 0.45;
    }
    return this.health < 0.5;
  },

  // Taken hold of by something that would eat it: a flick of the tail and away.
  escapes(hunter, dt) {
    if (this.grabbed) return Math.random() < dt * 0.12;    // now and then it slips free
    const ratio = hunter.fightStrength() / Math.max(0.05, this.fightStrength());
    if (this.health > 0.72 && ratio < 2) return false;
    return Math.random() < dt * (this.defending ? 1.6 : 0.45);
  },

  fightRetreat(other, dt, clock) {
    this.still();
    if (clock < 0.8) {                          // coils up first
      this.curlWant = 0.85;
      this.lookToward(other.position);
      this.say(`Beaten by ${other.name}: coils up`, MANTIS_WHY.lost);
      return false;
    }
    this.pulse = 1;
    if (other.kind !== 'mantis' && this.burrow && this.burrow.built >= 1 && this.doorGap(this.position) < 5) {
      this.say(`Gets back down its burrow from ${other.name}`, MANTIS_WHY.octopus);
      if (this.inside === 0 && flatGap(this.burrow.porch(this.stand), this.position) > 0.4) {
        this.walkTo(this.burrow.porch(this.stand), 'dash');
        return false;
      }
      this.insideWant = 1;
      this.insideRate = 4;
      this.depthWant = 1;
      this.depthRate = 4;
      return this.inside >= 1 && this.depth > 0.85;
    }
    if (this.inside > 0) this.comeOut(4);
    else {
      const away = new THREE.Vector3().subVectors(this.position, other.position).setY(0);
      if (away.lengthSq() < 0.05) away.set(1, 0, 0);
      const goal = away.setLength(8).add(this.position);
      this.world.keepIn(goal, 1.5);
      this.walkTo(goal, 'swim');
      this.swimAt = 1.2;
    }
    this.say(`Beaten: it gets away from ${other.name}`, MANTIS_WHY.lost);
    return flatGap(other.position, this.position) > 6.5 || clock > 4;
  },

  fightEat() { return true; },                  // it eats no other animal here

  fightOver(outcome, other, fight) {
    this.met.set(other, this.cast.clock);
    this.defending = false;
    this.bout = null;
    this.grabbed = false;
    this.grabAt = null;
    this.peekWant = 0;
    if (outcome === 'eaten' && fight?.winner !== this) return;
    if (this.state !== 'fight') return;
    const lost = (outcome === 'retreated' || outcome === 'backed down') && fight?.winner !== this;
    if (lost && other.kind === 'mantis' && fight.homeOf === this && this.burrow) {
      // Turned out of its own house: the winner has it.
      const house = this.burrow;
      this.burrow = null;
      this.inside = 0;
      this.insideWant = 0;
      this.depth = 0;
      this.position.y = Math.max(this.position.y, this.world.floorHeight(this.position.x, this.position.z) + this.stand);
      other.takeBurrow(house);
      this.begin('seek', { why: 'It has lost its burrow to another, so it goes to dig one elsewhere.' });
    } else if (lost && this.atHome) this.begin('hide', { seconds: 7, what: other.name });
    else if (this.burrow) this.begin('return', { flee: lost });
    else this.begin('seek');
  },

  takeBurrow(house) {
    if (this.burrow === house) return;
    if (this.burrow) this.ruins.push({ burrow: this.burrow, left: 14 });
    this.burrow = house;
    this.inside = 0;
    this.insideWant = 0;
    this.restless = false;
    this.begin('return');
  },

  squareUp(other) {
    if (!this.fighting && !this.shut && !this.meal && ['home', 'forage', 'return', 'wait'].includes(this.state)) this.begin('display', { other });
  },

  giveWay(other) { this.startle(other.position, 0.5, other.name); },
});

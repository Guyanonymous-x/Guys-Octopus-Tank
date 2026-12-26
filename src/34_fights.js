// A fight between two animals, of one kind or two: one comes up, both show
// themselves, they strike or grapple, one is hurt, and it gets away or (if the
// other eats its kind) is eaten. This keeps only the order and the time; what
// each does at each step is its own kind's (the fight methods of Creature in
// 33_creatures.js).

const FIGHT_TIMES = { approach: 10, display: 3, clash: 8, part: 6, eat: 8 }; // seconds at most (display: exactly)

// Rough weights in kilograms of grown ones at the usual size: the app's own
// estimates, used only to say who is big enough to take whom. The rule
// (V2_RESEARCH.md, section 6): a predator tries an animal only if it weighs less
// than about half as much as itself (about four fifths of its length).
const USUAL_KILOS = { octopus: 2.5, cuttlefish: 1.5, squid: 0.4, mantis: 0.08, urchin: 0.1 };
const OCTOPUS_KILOS = { common: 2.5, mimic: 0.3, giantpacific: 18 };
const MANTIS_USUAL_SIZE = 1.3;             // its size slider is its length, not a share

function weightOf(creature) {
  const size = creature.record?.traits?.size;
  if (creature.kind === 'octopus') return (OCTOPUS_KILOS[creature.record?.species] ?? USUAL_KILOS.octopus) * (size ?? 1) ** 3;
  if (creature.kind === 'mantis') return USUAL_KILOS.mantis * ((size ?? MANTIS_USUAL_SIZE) / MANTIS_USUAL_SIZE) ** 3;
  return (USUAL_KILOS[creature.kind] ?? 1) * (size ?? 1) ** 3;
}
const muchSmaller = (one, other) => weightOf(one) < weightOf(other) * 0.5;

class Fight {
  constructor(cast, first, second, times = {}) {
    this.cast = cast;
    this.sides = [first, second];          // the first one started it
    this.times = { ...FIGHT_TIMES, ...times };
    this.phase = 'approach';
    this.clock = 0;
    this.winner = null;
    this.loser = null;
    this.outcome = null;                   // 'avoided', 'backed down', 'retreated', 'eaten', 'drawn' or 'broken off'
  }

  get over() { return this.outcome !== null; }
  other(side) { return side === this.sides[0] ? this.sides[1] : this.sides[0]; }

  begin() {
    const [first, second] = this.sides;
    first.fighting = this;
    second.fighting = this;
    first.fightStart(second, this);
    second.fightStart(first, this);
  }

  step(phase) { this.phase = phase; this.clock = 0; }

  decide(loser, outcome) {
    this.loser = loser;
    this.winner = this.other(loser);
    this.how = outcome;
    // One that eats slowly (an octopus carries its catch home) says how long.
    if (outcome === 'eaten' && this.winner.eatSeconds) this.times.eat = this.winner.eatSeconds;
    this.step(outcome === 'eaten' ? 'eat' : 'part');
  }

  update(dt) {
    if (this.over) return;
    const [first, second] = this.sides;
    if (!first.stillFighting(this) || !second.stillFighting(this)) { this.end('broken off'); return; }
    this.clock += dt;
    if (this.phase === 'approach') {
      second.fightDisplay(first, dt, 0);
      if (first.fightApproach(second, dt)) this.step('display');
      else if (this.clock > this.times.approach) this.end('avoided');
    } else if (this.phase === 'display') {
      first.fightDisplay(second, dt, this.clock);
      second.fightDisplay(first, dt, this.clock);
      if (this.clock < this.times.display) return;
      // What is being hunted cannot just back down.
      const unwilling = [second, first].find((side) => !side.fightWilling(this.other(side)) && !this.other(side).canEat(side));
      if (unwilling) this.decide(unwilling, 'backed down');
      else this.step('clash');
    } else if (this.phase === 'clash') {
      for (const side of this.sides) {
        const foe = this.other(side);
        foe.hurt(side.fightAttack(foe, dt, this.clock), side);
        if (foe.health <= 0.05 && side.canEat(foe)) { this.decide(foe, 'eaten'); return; }
        if (side.canEat(foe) && foe.escapes(side, dt)) { this.decide(foe, 'retreated'); return; }
        if (foe.givesUp(side) && !side.canEat(foe)) { this.decide(foe, 'retreated'); return; }
      }
      if (this.clock > this.times.clash) this.end('drawn');
    } else if (this.phase === 'part') {
      this.winner.fightDisplay(this.loser, dt, this.clock);
      if (this.loser.fightRetreat(this.winner, dt, this.clock) || this.clock > this.times.part) this.end(this.how);
    } else if (this.winner.fightEat(this.loser, dt, this.clock) || this.clock > this.times.eat) {
      const eaten = this.loser;
      this.end('eaten');
      this.cast.remove(eaten);             // the last animal in the tank is never taken
    }
  }

  end(outcome) {
    if (this.over) return;
    this.outcome = outcome;
    this.cast.fights = this.cast.fights.filter((fight) => fight !== this);
    for (const side of this.sides) {
      side.fighting = null;
      side.fightOver(outcome, this.other(side), this);
    }
  }
}

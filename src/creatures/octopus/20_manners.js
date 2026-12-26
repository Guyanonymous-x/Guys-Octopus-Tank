// How an octopus behaves toward other animals, and how it fights: all of it in
// this one file, so it is easy to change. What it does follows V2_RESEARCH.md,
// sections 5 to 7: neighbours mostly leave each other be, strangers are sized up,
// a dark one stands its ground and a pale one gives way, wrestling is rare, and
// one is eaten only by another more than twice its weight (34_fights.js). The
// numbers (how often, how long, how near) are the app's own.
const MANNERS = {
  notices: 10,          // tank units: how near another is when it is taken notice of
  close: 6,             // near enough to have it out
  again: 25,            // seconds before it does anything about the same one again (twice as long for a neighbour it knows)
  grapple: 0.06,        // chance that two dark ones that meet come to wrestling
  stranger: 2.5,        // times as likely with one it hardly knows
  known: 3,             // meetings after which another is a familiar neighbour
  warnSeconds: 4,       // how long one stands tall
  giveWaySeconds: 6,    // how long one takes itself off
  foodRange: 7,         // how near the food both must be for the weaker to leave it
  shunSeconds: 14,      // how long it then leaves that piece alone
  flees: 0.6,           // how great a fright a threatening animal is (1 = big)
  attacksWhenHungry: 0.75, // hunger above which it goes for an animal it regards as prey
  denRoom: 5,           // another this near its den is in its way
  throwEvery: 60,       // seconds at least between two blasts of sand at a neighbour
  haulSeconds: 24,      // how long it has another animal it has caught, at most (hours in real life)
};

Object.assign(WHY, {
  square: 'An octopus that means to stand its ground turns dark, stands tall and spreads its web.',
  giveWay: 'A pale octopus gives way to a dark one, and most meetings end without a touch.',
  apart: 'Neighbouring octopuses usually leave each other be.',
  probe: 'A stranger is touched sooner and more than a neighbour it knows.',
  leave: 'In this app a weaker octopus leaves food to a stronger one.',
  closing: 'Two that meet may come to blows.',
  grapple: 'They wrestle with their arms until one has had enough; this is rare.',
  retreat: 'The beaten one inks and jets off; here it heals in a few minutes.',
  throwing: 'Gloomy octopuses in Australia blast silt and shells at a neighbour with the siphon; the app lets the others do it too.',
  hunts: 'Octopuses sometimes catch and eat smaller animals, smaller octopuses among them.',
  shrinks: 'It is far the smaller, and a big octopus may eat a small one.',
  haul: 'A caught animal is wrapped in the arms and web and carried to the den to be eaten.',
  spines: 'It keeps clear of an urchin’s spines.',
});

// The animals it sizes up by weight: who is prey, who is to be feared.
const OCTOPUS_SIZES_UP = new Set(['octopus', 'cuttlefish', 'squid', 'mantis']);
function octopusRegard(creature, otherKind, other) {
  if (!other || !OCTOPUS_SIZES_UP.has(otherKind)) return undefined;
  if (muchSmaller(other, creature)) return 'prey';
  const outmatched = muchSmaller(creature, other);
  if (otherKind === 'octopus') return outmatched ? 'threat' : 'rival';
  if (otherKind === 'cuttlefish') return outmatched ? 'threat' : 'neutral';
  return 'neutral';
}
CREATURE_KINDS.get('octopus').regard = octopusRegard;

// What it is doing when it will take notice of another.
const AT_EASE = new Set(['rest', 'watch', 'explore', 'visit', 'swim', 'crawl', 'play', 'carry']);

Object.assign(BEHAVIOURS, {
  // Stands its ground before another, and feels out one it hardly knows.
  square: {
    start(brain, other) {
      const octopus = brain.octopus;
      const creature = brain.creature;
      brain.plan = { other, clock: 0, probe: (creature.knows.get(other) ?? 0) <= MANNERS.known };
      octopus.settle();
      octopus.armsDo('spread', { situation: 'startle' });
      brain.say(`Stands tall and dark before ${other.name}`, WHY.square);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      plan.clock += dt;
      octopus.focus.copy(plan.other.position);
      octopus.faceOn = true;
      octopus.raise = 1.4;
      brain.mood = 'hunting';
      if (plan.probe && plan.clock > 1.5 && octopus.position.distanceTo(plan.other.position) < MANNERS.close) {
        plan.probe = false;
        octopus.reachFor(plan.other.position.clone(), 0.7);
        brain.say(`Reaches out an arm to feel ${plan.other.name}`, WHY.probe);
      }
      return plan.clock > MANNERS.warnSeconds;
    },
    stop(brain) { untuck(brain.octopus); },
  },

  // Takes itself off.
  giveway: {
    start(brain, other) {
      const octopus = brain.octopus;
      const away = new THREE.Vector3().subVectors(octopus.position, other.position).setY(0);
      if (away.lengthSq() < 0.1) away.set(1, 0, 0);
      const spines = other.kind === 'urchin';
      const spot = octopus.position.clone().addScaledVector(away.normalize(), spines ? 3.5 : 8);
      brain.world.keepIn(spot, 4);
      spot.y = brain.world.floorHeight(spot.x, spot.z);
      brain.plan = { other, spot, clock: 0 };
      octopus.settle();
      octopus.crawlTo(spot);
      brain.say(spines ? 'Draws back from the urchin’s spines' : `Gives way to ${other.name}`, spines ? WHY.spines : WHY.giveWay);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      plan.clock += dt;
      brain.mood = 'quiet';
      octopus.focus.copy(plan.other.position);
      if (plan.clock > MANNERS.giveWaySeconds || flatGap(plan.spot, octopus.position) < 1.5) return true;
      if (octopus.mode === 'settle') octopus.crawlTo(plan.spot);
      return false;
    },
  },

  // Blasts sand and bits of shell at a neighbour, three puffs from the siphon.
  throwsilt: {
    start(brain, other) {
      brain.plan = { other, clock: 0, blasts: 0 };
      brain.octopus.settle();
      brain.say(`Blasts sand and shells at ${other.name}`, WHY.throwing);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      plan.clock += dt;
      octopus.focus.copy(plan.other.position);
      octopus.faceOn = true;
      if (plan.blasts < 3 && plan.clock > 0.6 + plan.blasts * 0.25) {
        const share = [0.35, 0.65, 0.92][plan.blasts++];
        const from = octopus.position;
        const at = plan.other.position;
        window.tank?.sand?.puff(lerp(from.x, at.x, share), lerp(from.z, at.z, share), 14, 0.5 + share);
      }
      return plan.clock > 2.5;
    },
  },

  // Held here while 34_fights.js runs the fight; the moves are below.
  fight: {
    start(brain) {
      brain.octopus.settle();
      brain.noHunt = 2;
    },
    update(brain) {
      brain.noHunt = 2;
      return !brain.creature.fighting;
    },
  },
});

Object.assign(OctopusCreature.prototype, {
  // ---- what it does about the others, looked at twice a second ----
  manners(dt) {
    this.mannersClock -= dt;
    if (this.mannersClock > 0) return;
    this.mannersClock = 0.5;
    this.knows ??= new WeakMap();             // another octopus -> times they have met
    if (this.cast.members.length < 2) return;
    this.ownDen();
    const brain = this.brain;
    if (this.fighting || this.body.meal || !['roam', 'rest'].includes(brain.order)) return;
    if (brain.current === 'hunt') { this.yieldFood(); return; }
    if (!AT_EASE.has(brain.current) || ['squeeze', 'climb'].includes(this.body.mode)) return;
    for (const sensed of this.cast.around(this, MANNERS.notices)) {
      const other = sensed.creature;
      if (sensed.kind === 'urchin') {
        if (sensed.distance < this.radius * 0.6 + other.radius && ['rest', 'explore', 'crawl'].includes(brain.current)) {
          brain.begin('giveway', other);
          return;
        }
        continue;
      }
      const familiar = (this.knows.get(other) ?? 0) > MANNERS.known;
      if (this.cast.clock - (this.met.get(other) ?? -Infinity) < MANNERS.again * (familiar ? 2 : 1)) continue;
      if (sensed.regard === 'threat') {
        this.met.set(other, this.cast.clock);
        this.scare(sensed.position, MANNERS.flees, sensed.name);
        return;
      }
      // Hunger makes it hunt other animals; it turns on another octopus only
      // when starving, the point where it would take the tank's own snails too.
      if (sensed.regard === 'prey' && this.body.hunger >= (sensed.kind === 'octopus' ? STARVING : MANNERS.attacksWhenHungry)) {
        this.met.set(other, this.cast.clock);
        if (this.cast.startFight(this, other)) return;
      }
      if (sensed.regard === 'rival' && sensed.distance <= MANNERS.close && !other.fighting) {
        this.quarrel(other);
        return;
      }
    }
  },

  // No two keep house in the same den. The six usual places come first
  // (73_errands.js); more octopuses than that take the emptiest spot of sand.
  ownDen() {
    if (this.body.denHide) return;                 // a hide of its own (30_den.js)
    const others = this.cast.ofKind('octopus');
    const mine = this.body.denAt;
    const shared = others.some((other) => other !== this && others.indexOf(other) < others.indexOf(this)
      && Math.hypot(other.body.denAt.x - mine.x, other.body.denAt.z - mine.z) < 2);
    if (!shared) return;
    let best = null;
    let room = -1;
    for (const across of [-1, -0.5, 0, 0.5, 1]) {
      for (const along of [-1, 0, 1]) {
        const spot = { x: across * (TANK.width / 2 - 4), z: along * (TANK.depth / 2 - 3) };
        const gap = Math.min(...others.filter((other) => other !== this).map((other) => Math.hypot(other.body.denAt.x - spot.x, other.body.denAt.z - spot.z)));
        const blocked = this.world.blockedBy(new THREE.Vector3(spot.x, this.world.floorHeight(spot.x, spot.z) + 1.2, spot.z), 1);
        if (!blocked && gap > room) { best = spot; room = gap; }
      }
    }
    if (best) this.body.denAt = best;
  },

  // Two of a size close together. Mostly nothing comes of it but keeping apart;
  // strangers, or two meeting by a den, size each other up: each turns dark if it
  // means to stand its ground and pale if not, and two dark ones may wrestle.
  quarrel(other) {
    this.met.set(other, this.cast.clock);
    other.met?.set(this, this.cast.clock);
    other.knows ??= new WeakMap();
    const meetings = this.knows.get(other) ?? 0;
    this.knows.set(other, meetings + 1);
    other.knows.set(this, meetings + 1);
    const stranger = meetings < MANNERS.known;
    const boldness = (creature) => creature.body?.profile.temperament.boldness ?? 0.6;
    const den = (creature) => denSpot(this.world, creature.body);
    const nearDen = (visitor, owner) => flatGap(visitor.position, den(owner)) < MANNERS.denRoom;
    const atHome = (creature) => flatGap(creature.position, den(creature)) < 3;
    const standing = (creature) => creature.fightStrength() * (atHome(creature) ? 1.25 : 1);
    const [stronger, weaker] = standing(this) >= standing(other) ? [this, other] : [other, this];
    const atStake = nearDen(stronger, weaker) || nearDen(weaker, stronger);
    // The owner of a den blasts sand at one that will not leave its doorstep.
    for (const [owner, visitor] of [[this, other], [other, this]]) {
      if (atHome(owner) && nearDen(visitor, owner) && AT_EASE.has(owner.brain?.current)
        && this.cast.clock - (owner.threwAt ?? -Infinity) > MANNERS.throwEvery && Math.random() < 0.5) {
        owner.throwSilt(visitor);
        visitor.giveWay(owner);
        return;
      }
    }
    if (!stranger && !atStake) {
      weaker.giveWay(stronger, `Leaves ${stronger.name} be and moves off`);
      return;
    }
    // One that has been beaten by the other gives way to it from then on.
    const dark = !weaker.yieldsTo?.has(stronger)
      && Math.random() < boldness(weaker) * clamp(standing(weaker) / Math.max(0.05, standing(stronger)), 0, 1);
    if (!dark) {
      stronger.squareUp(weaker);
      weaker.giveWay(stronger);
      return;
    }
    const chance = MANNERS.grapple * (stranger ? MANNERS.stranger : 1) * (atStake ? 2 : 1);
    if (Math.random() < chance && this.cast.startFight(stronger, weaker)) return;
    stronger.squareUp(weaker);
    weaker.squareUp(stronger);
  },

  // Sand and bits of shell blown at a neighbour (the behaviour is above).
  throwSilt(other) {
    this.threwAt = this.cast.clock;
    this.brain.begin('throwsilt', other);
  },

  // The weaker of two after the same piece of food leaves it.
  yieldFood() {
    const food = this.brain.plan?.food;
    if (!food || food.held) return;
    const stronger = this.cast.ofKind('octopus').find((other) => other !== this && other.brain.current === 'hunt'
      && other.brain.plan?.food === food && other.fightStrength() > this.fightStrength()
      && other.position.distanceTo(food.position) < MANNERS.foodRange
      && this.position.distanceTo(food.position) < MANNERS.foodRange);
    if (!stronger) return;
    this.things.shun(food, this.body, MANNERS.shunSeconds);
    this.body.endStrike();
    this.brain.begin('giveway', stronger);
    this.brain.say(`Leaves the ${food.label} to ${stronger.name}`, WHY.leave);
  },

  squareUp(other) {
    if (!this.body.meal && AT_EASE.has(this.brain.current)) this.brain.begin('square', other);
  },
  giveWay(other, words = null) {
    if (this.body.meal || !AT_EASE.has(this.brain.current)) return;
    this.brain.begin('giveway', other);
    if (words) this.brain.say(words, WHY.apart);
  },

  // ---- fighting ----
  fightStrength() {
    const { profile } = this.body;
    return profile.body.scale * (0.5 + profile.temperament.boldness) * (profile.own?.strength ?? 1) * this.health;
  },
  canFight() {
    return this.health > 0.3 && !this.body.meal && !['squeeze', 'climb'].includes(this.body.mode)
      && !['flee', 'freeze'].includes(this.brain.current);
  },
  stillFighting() { return this.brain.current === 'fight'; },
  fightStart(other) {
    this.brain.order = 'roam';                  // an order would take it off the fight
    this.brain.lookAt = null;
    this.brain.begin('fight', other);
    this.lashClock = 0;
    this.repath = 0;
    this.fled = false;
    this.haul = null;
    this.lunged = false;
    this.eatSeconds = this.canEat(other) ? MANNERS.haulSeconds : 0;
  },
  // How far its arms get it at another: a swimmer well above is out of reach.
  inReach(other, extra = 2.2) { return this.position.distanceTo(other.position) <= this.radius + other.radius + extra; },
  fightApproach(other, dt) {
    const body = this.body;
    body.focus.copy(other.position);
    body.faceOn = true;
    const close = flatGap(other.position, body.position) <= this.radius + other.radius + 1;
    if (close && this.inReach(other, 1.8)) {
      body.settle();
      return true;
    }
    this.repath -= dt;
    if (flatGap(other.position, body.position) < 6 && other.position.y - body.position.y > 2 && !this.lunged && this.canEat(other)) {
      this.lunged = true;                       // one jet up at it
      body.swimTo(other.position.clone());
      this.repath = 1.5;
    } else if (this.repath <= 0 || body.mode === 'settle') {
      this.repath = 0.5;
      body.crawlTo(other.position.clone());
    }
    this.brain.say(`Closing in on ${other.name}`, this.canEat(other) ? WHY.hunts : WHY.closing);
    return false;
  },
  fightDisplay(other) {
    const body = this.body;
    body.focus.copy(other.position);
    body.faceOn = true;
    if (this.canEat(other)) {
      this.brain.mood = 'stalking';
      this.brain.say(`Creeps up on ${other.name}`, WHY.hunts);
      return;
    }
    if (other.canEat(this)) {
      this.brain.mood = 'frightened';
      this.brain.say(`Shrinks from ${other.name}`, WHY.shrinks);
      return;
    }
    const bigger = this.fightStrength() >= other.fightStrength();
    if (bigger) body.raise = 1.5;
    this.brain.mood = bigger ? 'hunting' : 'warning';
    this.brain.say(bigger ? `Stands tall and dark before ${other.name}` : `Warning ${other.name} off`,
      bigger ? WHY.square : WHY.warning);
  },
  fightWilling(other) { return this.canEat(other) || this.fightStrength() > other.fightStrength() * 0.7; },
  fightAttack(other, dt) {
    const body = this.body;
    body.focus.copy(other.position);
    body.faceOn = true;
    if (!this.inReach(other, 1.5) && body.mode !== 'crawl' && body.mode !== 'swim') body.crawlTo(other.position.clone());
    this.lashClock -= dt;
    if (this.lashClock <= 0) {
      this.lashClock = 0.4 + Math.random() * 0.6;
      body.reachFor(other.position.clone(), 0.8, 'strike');
    }
    const strength = this.fightStrength();
    const eats = this.canEat(other);
    this.brain.mood = strength >= other.fightStrength() ? 'hunting' : 'frightened';
    if (eats) this.brain.say(`Seizes ${other.name} with its arms`, WHY.hunts);
    else if (strength > other.fightStrength() * 1.1 && this.health > 0.8) this.brain.say(`Throws an arm round ${other.name}`, WHY.grapple);
    else this.brain.say(`Grappling with ${other.name}`, WHY.grapple);
    if (!this.inReach(other)) return 0;         // its arms do not get there
    // A soft animal in its arms is soon overpowered. A mantis shrimp is armoured
    // and strikes back, so it takes as long as any wrestling: long enough for its
    // blows to drive an octopus off now and then (V2_RESEARCH.md, section 6).
    const soft = eats && other.kind !== 'mantis';
    return dt * (soft ? 0.16 : 0.07) * clamp(strength / Math.max(0.05, other.fightStrength()), 0.3, 3);
  },
  hurt(harm) {
    this.health = Math.max(0, this.health - harm);
    if (Math.random() < harm * 6) this.body.flash = 0.5;
  },
  givesUp() { return this.health < 0.65; },
  // Caught by one that would eat it: out of reach, or now and then away behind its ink.
  escapes(hunter, dt) {
    if (this.position.distanceTo(hunter.position) > this.radius + hunter.radius + 2.5) return true;
    return this.body.ink >= 1 && Math.random() < dt * 0.14 * this.health;
  },
  fightRetreat(other) {
    const body = this.body;
    if (!this.fled) {
      this.fled = true;
      const away = new THREE.Vector3().subVectors(body.position, other.position).setY(0);
      if (away.lengthSq() < 0.1) away.set(1, 0, 0);
      if (body.ink >= 1) {
        body.ink -= 1;
        this.things.ink.squirt(body.position, away.clone().normalize().negate());
      }
      const spot = body.position.clone().addScaledVector(away.normalize(), 11);
      this.world.keepIn(spot, 4);
      spot.y = this.world.floorHeight(spot.x, spot.z);
      body.swimTo(spot);
    }
    this.brain.mood = 'quiet';
    this.brain.say(`Beaten: it gets away from ${other.name}`, WHY.retreat);
    return flatGap(other.position, body.position) > 9 || (body.mode === 'settle' && this.fled);
  },
  // Wraps what it has caught, takes it home and eats it there.
  fightEat(other, dt, clock) {
    const body = this.body;
    const den = denSpot(this.world, body);
    this.haul ??= { home: null };
    if (this.haul.home === null && clock >= 3 && (flatGap(body.position, den) < 1.8 || clock > MANNERS.haulSeconds * 0.55)) this.haul.home = clock;
    if (clock < 3) {
      if (!this.haul.wrapped) { this.haul.wrapped = true; body.settle(); body.armsDo('spread', { situation: 'toMouth' }); }
      this.brain.say(`Wraps ${other.name} in its arms and web`, WHY.haul);
    } else if (this.haul.home === null) {
      if (body.mode === 'settle') { untuck(body); body.crawlTo(den); }
      this.brain.say(`Carries ${other.name} home to its den`, WHY.haul);
    } else {
      if (!this.haul.sat) { this.haul.sat = true; body.settle(); }
      this.brain.say(`Eats ${other.name} in its den, the arm tips first`, WHY.haul);
    }
    this.brain.mood = 'resting';
    // What it holds goes where it goes, under the web.
    const under = this.position.clone();
    under.y = Math.max(this.world.floorHeight(under.x, under.z) + 0.2, under.y - 0.5);
    other.position.copy(under);
    other.velocity?.set(0, 0, 0);
    other.goal?.copy?.(under);
    other.desire?.set?.(0, 0, 0);
    other.crawler?.position.copy(under);
    if (other.kind === 'octopus') {
      other.body.settle();
      other.brain.mood = 'quiet';
      other.brain.say(`Caught by ${this.name}`, WHY.shrinks);
    }
    return this.haul.home !== null && clock - this.haul.home > 10;
  },
  fightOver(outcome, other, fight) {
    this.met.set(other, this.cast.clock);
    this.eatSeconds = 0;
    this.haul = null;
    untuck(this.body);
    if (outcome === 'eaten' && fight?.winner === this) this.body.hunger = Math.max(0, this.body.hunger - 0.7);
    // The beaten one remembers who beat it: groups settle into a pecking order.
    if (other.kind === 'octopus' && fight?.winner === other && (outcome === 'retreated' || outcome === 'backed down')) {
      (this.yieldsTo ??= new WeakSet()).add(other);
    }
    if (this.brain.current !== 'fight') return;    // something else has its attention
    this.brain.begin('rest');
    this.brain.noHunt = 3;
  },
});

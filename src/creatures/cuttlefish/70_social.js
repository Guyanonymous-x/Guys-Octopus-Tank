// The others in the tank: watching them, hiding and startle displays, jetting off
// behind ink, the males' zebra quarrels and the moves of a fight.

// Hunters that hunt by sight get the eye spots; real cuttlefish do not waste
// them on hunters that go by smell (V2_RESEARCH.md, section 1).
const CUTTLE_SIGHT_HUNTERS = ['octopus', 'squid', 'cuttlefish', 'mantis', 'fish'];

// How it takes another animal. Undefined leaves it to what that kind says.
// Who can take whom goes by weight (34_fights.js): under half of its own.
function cuttleRegard(creature, otherKind, other) {
  if (!other) return undefined;
  const starved = creature.hunger > 0.8;
  if (otherKind === 'octopus') {
    if (muchSmaller(other, creature)) return starved ? 'prey' : 'neutral';
    return 'threat';
  }
  if (otherKind === 'cuttlefish') {
    if (muchSmaller(other, creature) && starved) return 'prey';
    if (muchSmaller(creature, other)) return 'threat';
    return creature.male && other.male ? 'rival' : 'neutral';
  }
  if (otherKind === 'squid') return muchSmaller(other, creature) && starved ? 'prey' : 'neutral';
  if (otherKind === 'mantis') {
    // Only a big cuttlefish takes a small mantis shrimp, by surprise, out in the
    // open; in its burrow the mantis shrimp wins.
    const out = !['hiding', 'resting', 'sleeping'].includes(other.activity());
    const small = (other.record?.traits?.size ?? MANTIS_USUAL_SIZE) <= 1.1;
    return small && creature.size >= 1.15 && starved && out ? 'prey' : 'neutral';
  }
  return undefined;
}

Object.assign(CUTTLE_STATES, {
  // Freezes and takes on the look of the bottom, watching.
  alarm: {
    start(animal, plan) {
      plan.low = animal.height < 1.8 * animal.size;
      animal.goal.copy(animal.position);
      if (plan.low) animal.goal.y = animal.world.surfaceHeight(animal.position.x, animal.position.z);
      animal.speed = CUTTLE_SPEED.drift;
      animal.ground = plan.low;
      animal.pose = 'rest';
      animal.skinName = 'hide';
      animal.say(`Keeps very still: it has seen ${plan.threat.name}`, CUTTLE_WHY.alarm);
    },
    update(animal) {
      const { threat } = animal.plan;
      if (!animal.cast.members.includes(threat)) return true;
      animal.ground = animal.plan.low;
      animal.face = threat.position;
      animal.focus.copy(threat.position);
      if (animal.gapTo(threat) > 10) return true;
      if (animal.stateClock > 12) {                  // it has done nothing for a while
        animal.calm.set(threat, animal.cast.clock + 30);
        return true;
      }
      return false;
    },
  },

  // Flattened and pale, two false eyes, the back pair of arms raised.
  display: {
    start(animal, plan) {
      animal.displayedAt = animal.cast.clock;
      animal.startles = (animal.startles ?? 0) + 1;
      animal.speed = CUTTLE_SPEED.drift * 2;
      animal.pose = 'eyespot';
      animal.skinName = 'eyespot';
      animal.goal.copy(animal.position);
      animal.goal.y = Math.max(animal.position.y, animal.world.surfaceHeight(animal.position.x, animal.position.z) + 1.1 * animal.size);
      animal.say(`Shows its eye spots to ${plan.threat.name}`, CUTTLE_WHY.eyespot);
    },
    update(animal, dt) {
      const { threat } = animal.plan;
      if (!animal.cast.members.includes(threat)) return true;
      animal.face = threat.position;
      animal.focus.copy(threat.position);
      // It backs off slowly, still facing the hunter.
      const away = new THREE.Vector3(animal.position.x - threat.position.x, 0, animal.position.z - threat.position.z).normalize();
      animal.goal.x = animal.position.x + away.x;
      animal.goal.z = animal.position.z + away.z;
      animal.world.keepIn(animal.goal, 1.5 * animal.size);
      const gap = animal.gapTo(threat);
      if (gap > 6) animal.enter('alarm', { threat });
      else if (animal.stateClock > 5) {
        if (gap < 3) animal.flee(threat);
        else animal.enter('alarm', { threat });
      }
      return false;
    },
  },

  // Jetting away, tail first, facing what it flees.
  flee: {
    start(animal, plan) {
      plan.jets = 1;
      animal.skinName = 'pale';
      animal.pose = 'gather';
      animal.mode = 'swim';
      animal.flees = (animal.flees ?? 0) + 1;
      if (plan.ink) animal.releaseInk(plan.cloud);
      animal.jet(animal.wayOut(plan.from));
      animal.face = plan.from;
      animal.say(plan.words, plan.why);
    },
    update(animal) {
      const plan = animal.plan;
      animal.mode = 'swim';
      animal.face = plan.from;
      animal.focus.copy(plan.from);
      if (animal.jetting > 0) return false;
      animal.goal.copy(animal.position);
      animal.speed = CUTTLE_SPEED.drift;
      const threat = plan.threat;
      if (threat && animal.cast.members.includes(threat) && animal.gapTo(threat) < 3.5 && plan.jets < 3 && animal.stateClock > 0.9) {
        plan.jets++;
        plan.from = threat.position.clone();
        animal.jet(animal.wayOut(plan.from));
      }
      if (animal.stateClock < 2.6) return false;
      if (threat) animal.enter('hide', { threat, from: plan.from });
      else return true;
      return false;
    },
  },

  // Out of sight and still until the danger has gone.
  hide: {
    start(animal, plan) {
      const from = plan.from ?? animal.position;
      const away = animal.position.clone().add(new THREE.Vector3(animal.position.x - from.x, 0, animal.position.z - from.z).setLength(3));
      animal.goal.copy(animal.findSand(away, 4));
      animal.speed = CUTTLE_SPEED.cruise * 0.8;
      animal.skinName = 'hide';
      animal.pose = 'rest';
      plan.until = cuttleBetween(8, 15);
      if (plan.threat) animal.calm.set(plan.threat, animal.cast.clock + 12);
      animal.say('Slipping away to the bottom to hide', CUTTLE_WHY.hide);
    },
    update(animal) {
      const near = flatGap(animal.position, animal.goal) < 1.8;
      animal.ground = near || animal.stateClock > 6;
      if (animal.ground) animal.say(`Lying still: ${animal.skinWord}`, CUTTLE_WHY.hide);
      if (animal.stateClock > 4 && near && animal.things.daylight.part.id === 'day' && animal.order === 'roam') {
        animal.enter('bury');
        return false;
      }
      return animal.stateClock > animal.plan.until;
    },
  },

  // A male showing another male that he is there, short of a fight.
  posture: {
    start(animal, plan) {
      animal.speed = CUTTLE_SPEED.drift * 2;
      animal.goal.copy(animal.position);
      animal.goal.y = Math.max(animal.position.y, animal.world.surfaceHeight(animal.position.x, animal.position.z) + 1.2 * animal.size);
      animal.skinName = 'zebra';
      animal.pose = 'zebra';
      plan.side = Math.random() < 0.5 ? -1 : 1;
      animal.postures = (animal.postures ?? 0) + 1;
      animal.say(`Shows his zebra stripes to ${plan.other.name}`, CUTTLE_WHY.face);
    },
    update(animal) {
      const { other, side } = animal.plan;
      if (!animal.cast.members.includes(other)) return true;
      animal.face = other.position;
      animal.headingOffset = animal.stateClock > 2 ? side * Math.PI / 2 : 0;   // face on, then side on
      animal.focus.copy(other.position);
      return animal.stateClock > 6;
    },
  },

  fight: {
    start(animal) {
      animal.goal.copy(animal.position);
      animal.speed = 0;
      animal.reach = 0;
    },
  },
});

Object.assign(CuttlefishCreature.prototype, {
  // Room between this one and another, roughly skin to skin.
  gapTo(other) { return other.position.distanceTo(this.position) - other.radius * 0.8 - this.radius * 0.5; },

  // The animal it has most cause to mind, if any.
  sizeUp() {
    let worst = null;
    for (const sensed of this.cast.around(this, 16)) {
      const other = sensed.creature;
      if (sensed.kind === 'urchin') {               // keeps clear of the spines
        if (sensed.distance < this.radius + other.radius + 0.3 && this.isIdle()) {
          const away = new THREE.Vector3(this.position.x - other.position.x, 0.4, this.position.z - other.position.z).normalize();
          this.velocity.addScaledVector(away, 0.5);
          this.goal.addScaledVector(away, 0.8);
        }
        continue;
      }
      if (sensed.regard === 'prey' || sensed.regard !== 'threat' && sensed.regardsMe !== 'prey') continue;
      const gap = this.gapTo(other);
      const hunting = sensed.activity === 'hunting' || sensed.activity === 'stalking' || sensed.activity === 'fighting';
      if ((this.calm.get(other) ?? 0) > this.cast.clock && !(hunting && gap < 2)) continue;
      const toward = new THREE.Vector3().subVectors(this.position, other.position).normalize();
      const closing = other.velocity.dot(toward) > 0.3;
      const worry = gap - (hunting ? 3 : 0) - (closing ? 1.5 : 0);
      if (!worst || worry < worst.worry) worst = { other, gap, hunting, closing, worry };
    }
    return worst;
  },

  flee(threat, words = null) {
    const gap = this.gapTo(threat);
    this.enter('flee', {
      threat, from: threat.position.clone(), ink: true, cloud: gap < 1.5,
      words: words ?? `Jets away from ${threat.name} behind its ink`, why: gap < 1.5 ? CUTTLE_WHY.cloudInk : CUTTLE_WHY.flee,
    });
  },

  // Escalating with nearness: keep still, then the eye spots, then ink and jet.
  react(danger) {
    const { other, gap, hunting, closing } = danger;
    if (this.state === 'flee' || this.state === 'fight') return true;
    const shy = 1.35 - this.traits.boldness * 0.7;
    if (this.burial > 0.6) {                        // hidden: it stays put unless all but touched
      if (gap < 0.3 || hunting && gap < 1) { this.flee(other); return true; }
      if (gap < 5 * shy && this.lidWanted < 0.5) this.focus.copy(other.position);
      return gap < 6 * shy;
    }
    if (gap < 1.3 * shy || hunting && gap < 2.8 * shy) { this.flee(other); return true; }
    const show = gap < 3.4 * shy || closing && gap < 5 * shy;
    if (show && this.state !== 'display' && CUTTLE_SIGHT_HUNTERS.includes(other.kind) && this.cast.clock - (this.displayedAt ?? -100) > 9) {
      this.enter('display', { threat: other });
      return true;
    }
    if (this.state === 'display' || this.state === 'hide') return true;
    if (gap < 6.5 * shy) {
      if (this.state !== 'alarm' && !this.meal) this.enter('alarm', { threat: other });
      return true;
    }
    return false;
  },

  // Two males near one another square up.
  rivalry() {
    if (!this.male || !this.canFight() || !(this.isIdle() || this.state === 'posture')) return false;
    this.quarrels ??= new WeakMap();
    const rival = this.cast.ofKind('cuttlefish').find((other) => other !== this && other.male && other.position.distanceTo(this.position) < 9
      && regardOf(this, 'cuttlefish', other) === 'rival' && (this.quarrels.get(other) ?? 0) <= this.cast.clock);
    if (!rival) { this.rivalSince = null; return false; }
    this.rivalSince ??= this.cast.clock;
    const female = this.cast.ofKind('cuttlefish').some((other) => !other.male && other.position.distanceTo(this.position) < 10);
    const wait = (3 + (1 - this.traits.boldness) * 6) * (female ? 0.5 : 1);
    if (this.cast.clock - this.rivalSince < wait) {
      if (this.state !== 'posture') this.enter('posture', { other: rival });
      return true;
    }
    if (this.cast.startFight(this, rival, { display: 7, clash: 7 })) {
      this.rivalSince = null;
      return true;
    }
    return this.state === 'posture';
  },

  // Very hungry, it goes for an animal much smaller than itself.
  predate() {
    if (this.hunger < 0.8 || !this.canFight() || !this.isIdle() || this.strain > 0.5) return false;
    const small = this.cast.around(this, 7).find((sensed) => sensed.regard === 'prey' && (this.calm.get(sensed.creature) ?? 0) <= this.cast.clock);
    if (!small) return false;
    return !!this.cast.startFight(this, small.creature, { display: 1.2 });
  },

  lookAround() {
    if (this.state === 'flee') return;
    const danger = this.sizeUp();
    if (this.state === 'bury') {                   // only something on top of it breaks this off
      if (danger && danger.gap < 1.5) this.flee(danger.other);
      return;
    }
    if (danger && this.react(danger)) return;
    if (this.state === 'alarm' || this.state === 'display' || this.state === 'hide') return;
    if (this.rivalry()) return;
    if (this.predate()) return;
    if (['arrive', 'hover', 'cruise', 'rest', 'goto', 'inspect', 'greet', 'lamp', 'blend', 'buried'].includes(this.state) && this.seekPrey()) return;
    this.lookAbout();
  },

  // Where its eyes go when nothing presses.
  lookAbout() {
    if (!['arrive', 'hover', 'cruise', 'rest', 'buried', 'blend', 'settle', 'goto'].includes(this.state)) return;
    if (this.state === 'buried' && this.lidWanted > 0.5) return;
    if (this.pointerUntil > this.cast.clock) {
      this.focus.copy(this.pointerSpot);
      if (this.state === 'hover') this.face = this.pointerSpot;
      return;
    }
    if (this.state === 'hover') this.face = null;
    const food = this.things.food.find((item) => item.alive && !item.held && !item.boxed && item.position.distanceTo(this.position) < 11);
    const near = this.cast.around(this, 9)[0];
    if (food) this.focus.copy(food.position);
    else if (near) this.focus.copy(near.position);
    else if (this.position.z > TANK.depth / 5 && this.cast.viewer.distanceTo(this.position) < 30) this.focus.copy(this.cast.viewer);
    else this.focus.copy(this.toWorld(new THREE.Vector3(Math.sin(this.cast.clock * 0.6) * 3, 0.2, 6)));
  },

  // ---- fighting ----
  isDuel(other) { return other.kind === 'cuttlefish' && this.male && other.male && regardOf(this, other.kind, other) === 'rival'; },

  // Buried it cannot be found, so no fight starts with it.
  canFight() {
    return this.health > 0.3 && !this.meal && this.burial < 0.6 && this.state !== 'flee';
  },

  stillFighting() { return this.state === 'fight'; },

  fightStrength() { return this.radius * 0.5 * this.health * (this.male ? 1.08 : 0.92); },

  fightStart(other) {
    this.dropFood();
    this.enter('fight', { other });
  },

  fightApproach(other) {
    const reach = this.radius + other.radius + 1.3;
    this.face = other.position;
    this.focus.copy(other.position);
    this.goal.copy(other.position);
    this.goal.y = Math.max(other.position.y, this.world.surfaceHeight(other.position.x, other.position.z) + this.size);
    this.speed = CUTTLE_SPEED.cruise * 1.5;
    this.skinName = this.isDuel(other) ? 'zebra' : 'cloud';
    this.pose = this.isDuel(other) ? 'zebra' : 'gather';
    this.say(this.isDuel(other) ? `Comes up to ${other.name} in zebra stripes` : `Goes for ${other.name}`,
      this.isDuel(other) ? CUTTLE_WHY.face : CUTTLE_WHY.hunted);
    return this.position.distanceTo(other.position) <= reach;
  },

  fightDisplay(other, dt, clock) {
    this.face = other.position;
    this.focus.copy(other.position);
    this.goal.copy(this.position);
    this.goal.y = Math.max(this.position.y, this.world.surfaceHeight(this.position.x, this.position.z) + 1.1 * this.size);
    this.speed = CUTTLE_SPEED.drift;
    this.headingOffset = 0;
    if (this.isDuel(other)) {
      this.skinName = 'zebra';
      this.pose = 'zebra';
      if (clock > 2.5) this.headingOffset = (this.cast.members.indexOf(this) % 2 ? 1 : -1) * Math.PI / 2;
      this.say(clock > 2.5 ? `Side on to ${other.name}, the flat arm spread` : `Face on to ${other.name} in zebra stripes`, CUTTLE_WHY.zebra);
    } else if (regardOf(this, other.kind, other) === 'prey') {
      this.skinName = 'cloud';
      this.pose = 'gather';
    } else {
      this.skinName = 'eyespot';
      this.pose = 'eyespot';
      this.say(`Shows its eye spots to ${other.name}`, CUTTLE_WHY.eyespot);
    }
  },

  fightWilling(other) {
    if (regardOf(this, other.kind, other) === 'prey') return true;
    if (!this.isDuel(other)) return false;
    return this.fightStrength() > other.fightStrength() * (0.96 - this.traits.boldness * 0.1);
  },

  fightAttack(other, dt, clock) {
    const ratio = clamp(this.fightStrength() / Math.max(0.1, other.fightStrength()), 0.3, 2.5);
    this.face = other.position;
    this.focus.copy(other.position);
    this.headingOffset = 0;
    this.goal.copy(other.position);
    this.speed = CUTTLE_SPEED.cruise;
    const near = this.position.distanceTo(other.position) < this.radius + other.radius + 0.6;
    this.pose = near ? 'grab' : 'spread';
    if (this.isDuel(other)) {
      this.skinName = 'zebra';
      this.say(`Grapples with ${other.name}`, CUTTLE_WHY.grapple);
      if (clock > 3 && this.health < 0.9 && Math.random() < dt * 0.3) this.releaseInk(true);
      return dt * 0.03 * ratio;
    }
    if (regardOf(this, other.kind, other) === 'prey') {
      this.skinName = 'dark';
      this.say(`Seizes ${other.name} with its arms`, CUTTLE_WHY.hunted);
      return dt * 0.14 * ratio;
    }
    this.skinName = 'pale';                        // fighting it off
    this.say(`Struggles against ${other.name}`, CUTTLE_WHY.cloudInk);
    if (clock > 0.6 && !this.plan.inked) this.plan.inked = this.releaseInk(true);
    return dt * 0.02 * ratio;
  },

  hurt(harm) {
    this.health = Math.max(0, this.health - harm);
    if (harm > 0) this.hurtLeft = 0.4;
  },

  givesUp(other) { return this.health < (this.isDuel(other) ? 0.86 : 0.6); },

  // Awake it nearly always breaks away behind its ink; caught dozing, hurt or
  // ill, far less often.
  escapes(hunter, dt) { return Math.random() < dt * (this.lid > 0.6 ? 0.08 : 0.8) * this.health; },

  fightRetreat(other, dt, clock) {
    if (!this.plan.jetted) {
      this.plan.jetted = true;
      const threat = regardOf(this, other.kind, other) === 'threat';
      if (threat) this.releaseInk(true);
      this.jet(this.wayOut(other.position));
    }
    this.skinName = 'pale';
    this.pose = 'gather';
    this.mode = 'swim';
    this.face = other.position;
    this.headingOffset = 0;
    if (this.jetting <= 0) {
      this.goal.copy(this.position);
      this.speed = 0;
    }
    this.say(`Turns pale and jets away from ${other.name}`, CUTTLE_WHY.beaten);
    return clock > 2.5 || flatGap(this.position, other.position) > 10;
  },

  // It holds what it has caught under its arms while it eats.
  fightEat(other, dt, clock) {
    const held = this.position.clone();
    held.x += Math.sin(this.heading) * this.radius * 0.7;
    held.z += Math.cos(this.heading) * this.radius * 0.7;
    held.y -= 0.25 * this.size;
    other.position.copy(held);
    other.velocity?.set(0, 0, 0);
    other.goal?.copy?.(held);
    other.desire?.set?.(0, 0, 0);
    this.face = null;
    this.focus.copy(held);
    this.goal.copy(this.position);
    this.speed = 0;
    this.pose = 'wrap';
    this.skinName = 'eating';
    this.say(`Eating ${other.name}`, CUTTLE_WHY.hunted);
    return clock > 7;
  },

  fightOver(outcome, other, fight) {
    this.headingOffset = 0;
    this.calm.set(other, this.cast.clock + 60);
    this.quarrels ??= new WeakMap();
    this.quarrels.set(other, this.cast.clock + 120);
    this.duels = (this.duels ?? 0) + (other.male && this.male ? 1 : 0);
    const won = fight.winner === this;
    if (outcome === 'eaten') {
      if (!won) return;
      this.hunger = Math.max(0, this.hunger - 0.6);
      this.eaten = (this.eaten ?? 0) + 1;
      this.chooseNext();
      return;
    }
    const lost = fight.winner && !won;
    if (lost || !fight.winner && regardOf(this, other.kind, other) === 'threat') {
      this.enter('flee', { threat: other, from: other.position.clone(), ink: false, words: `Gives way to ${other.name} and jets off`, why: CUTTLE_WHY.beaten });
    } else if (other.male && this.male && other.kind === 'cuttlefish') {
      this.enter('posture', { other });
    } else this.chooseNext();
  },

  squareUp(other) {
    if (this.isIdle()) this.enter('display', { threat: other });
  },

  giveWay(other) {
    if (this.isIdle()) this.flee(other, `Makes way for ${other.name}`);
  },
});

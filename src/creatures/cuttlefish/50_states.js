// Its days: resting and burying by day, its two kinds of sleep, rising at dusk,
// cruising and hovering at night, and what it does when you act on the tank.
// Each state is { start(animal, plan), update(animal, dt) -> true when done, stop }.

const cuttleBetween = (low, high) => low + Math.random() * (high - low);

const CUTTLE_STATES = {
  arrive: {
    start(animal) {
      animal.goal.copy(animal.position);
      animal.goal.y = animal.world.surfaceHeight(animal.position.x, animal.position.z) + 2.2;
      animal.speed = CUTTLE_SPEED.cruise * 0.6;
      animal.say('Settling in', CUTTLE_WHY.arrive);
    },
    update: (animal) => animal.stateClock > 3,
  },

  hover: {
    start(animal) {
      animal.plan.until = cuttleBetween(10, 40) * (1.3 - animal.traits.activity * 0.6);
      animal.plan.drift = 0;
      animal.say(animal.order === 'hover' ? 'Hovering, as you asked' : 'Hovering', CUTTLE_WHY.hover);
      animal.speed = CUTTLE_SPEED.drift;
      animal.goal.copy(animal.position);
      animal.goal.y = clamp(animal.position.y, animal.world.surfaceHeight(animal.position.x, animal.position.z) + 1.2, TANK.height - 2.5);
      animal.gait = 'crawl';
    },
    update(animal, dt) {
      animal.mode = 'settle';
      animal.plan.drift -= dt;
      if (animal.plan.drift <= 0) {                 // small moves this way and that
        animal.plan.drift = cuttleBetween(2.5, 6);
        const spot = animal.position.clone();
        spot.x += cuttleBetween(-1.2, 1.2);
        spot.z += cuttleBetween(-1.2, 1.2);
        spot.y = clamp(spot.y + cuttleBetween(-0.5, 0.5), animal.world.surfaceHeight(spot.x, spot.z) + 1.1, TANK.height - 2.5);
        animal.world.keepIn(spot, 2 * animal.size);
        animal.goal.copy(spot);
      }
      if (animal.wantsToSettle()) return true;
      return animal.order === 'roam' && animal.stateClock > animal.plan.until;
    },
  },

  cruise: {
    start(animal) {
      animal.plan.until = cuttleBetween(20, 60);
      animal.goal.copy(animal.openWater());
      animal.speed = CUTTLE_SPEED.cruise * (0.6 + 0.6 * animal.traits.activity);
      animal.mode = 'crawl';
      animal.say(animal.order === 'swim' ? 'Swimming about, as you asked' : 'Cruising', CUTTLE_WHY.cruise);
    },
    update(animal) {
      animal.mode = 'crawl';
      if (flatGap(animal.position, animal.goal) < 1.8) {
        animal.goal.copy(animal.openWater());
        if (animal.order === 'roam' && animal.stateClock > 12 && Math.random() < 0.4) return true;
      }
      if (animal.wantsToSettle()) return true;
      return animal.order === 'roam' && animal.stateClock > animal.plan.until;
    },
  },

  // Lying on the bottom, eyes open.
  rest: {
    start(animal, plan) {
      // It likes to lie beside weed (V2_FACTS_NEW.md, 2), if there is room by some.
      const by = besideWeed(animal.position, 2.2 * animal.size);
      const beside = by && animal.sandAt(by.x, by.z) ? by : null;
      const spot = beside ?? (animal.sandAt(animal.position.x, animal.position.z) ? animal.position.clone() : animal.findSand());
      animal.goal.copy(spot);
      plan.until = cuttleBetween(15, 40);
      animal.speed = CUTTLE_SPEED.cruise * 0.6;
      animal.pose = 'rest';
      animal.skinName = 'hide';
      animal.say(plan.ill ? 'Lying on the bottom, unwell' : animal.order === 'rest' ? 'Resting, as you asked'
        : beside ? 'Resting by the weed' : 'Resting on the bottom', plan.ill ? CUTTLE_WHY.ill : CUTTLE_WHY.rest);
    },
    update(animal) {
      animal.ground = flatGap(animal.position, animal.goal) < 2.5 || animal.stateClock > 6;
      if (animal.plan.ill) return animal.strain < 0.4;
      return animal.order === 'roam' && (animal.stateClock > animal.plan.until || animal.things.daylight.part.id === 'day' && animal.cast.clock >= animal.settleAt);
    },
  },

  // Looking for open sand to dig into.
  settle: {
    start(animal) {
      animal.goal.copy(animal.findSand());
      animal.speed = CUTTLE_SPEED.cruise * 0.75;
      animal.mode = 'crawl';
      animal.say('Looking for open sand to lie in', CUTTLE_WHY.settle);
    },
    update(animal) {
      const near = flatGap(animal.position, animal.goal) < 1.4;
      animal.ground = near;
      if (near) animal.say('Settling on the sand', CUTTLE_WHY.settle);
      const down = animal.height < 0.6 * animal.size && animal.velocity.length() < 0.35;
      if (near && down) {
        if (animal.sandAt(animal.position.x, animal.position.z)) animal.enter('bury', animal.plan);
        else animal.goal.copy(animal.findSand());
      } else if (animal.stateClock > 30) animal.enter('rest', {});
    },
  },

  bury: {
    start(animal) {
      animal.goal.copy(animal.position);
      animal.ground = true;
      animal.plan.puff = 0;
      animal.skinName = 'hide';
      animal.say('Burying itself: blowing the sand up', CUTTLE_WHY.bury);
    },
    update(animal, dt) {
      const plan = animal.plan;
      animal.ground = true;
      animal.goal.copy(animal.position);
      const raking = animal.stateClock > CUTTLE_TIME.bury * 0.45;
      animal.pose = raking ? 'rake' : 'rest';
      animal.burialWanted = 1;
      animal.sandWanted = raking ? 1 : 0.45;
      animal.pushable = false;
      plan.puff -= dt;
      if (plan.puff <= 0) {
        plan.puff = raking ? 0.35 : 0.5;
        const side = Math.random() < 0.5 ? -1 : 1;
        const from = animal.toWorld(new THREE.Vector3(side * 0.6, -0.15, raking ? cuttleBetween(0.4, 1.6) : cuttleBetween(-0.3, 1)));
        from.y = Math.max(from.y, animal.world.floorHeight(from.x, from.z) + 0.1);
        const toward = new THREE.Vector3(side, 0.9, -0.3).applyQuaternion(animal.quaternion);
        animal.grit.throw(from, toward, raking ? 14 : 20, 1.2);
        if (!raking) animal.pulse = Math.max(animal.pulse, 0.5);
      }
      if (raking) animal.say('Raking sand over its back with its arms', CUTTLE_WHY.bury);
      if (animal.stateClock > CUTTLE_TIME.bury) animal.enter('buried', animal.plan);
    },
  },

  buried: {
    start(animal, plan) {
      animal.goal.copy(animal.position);
      animal.ground = true;
      animal.pushable = false;
      animal.burialWanted = 1;
      animal.sandWanted = 1;
      animal.pose = 'rest';
      animal.skinName = 'hide';
      plan.sleep = 'quiet';
      plan.clock = 0;
      plan.wake = cuttleBetween(1, 9);
      plan.lastSleep = 0;
    },
    update(animal, dt) {
      const plan = animal.plan;
      const part = animal.things.daylight.part.id;
      const sleeping = animal.order === 'sleep' || part === 'day' && animal.order !== 'bury' && animal.order !== 'rest';
      plan.clock += dt;
      if (animal.order === 'roam' && (part === 'dusk' || part === 'night') && animal.stateClock > plan.wake) {
        animal.enter('rise');
        return;
      }
      animal.ground = true;
      animal.pushable = false;
      animal.burialWanted = 1;
      animal.sandWanted = 1;
      animal.goal.copy(animal.position);
      if (!sleeping) {                               // awake under the sand, watching
        animal.lidWanted = 0;
        animal.pose = 'rest';
        animal.skinOverride = null;
        animal.say(animal.order === 'bury' ? 'Buried, watching, as you asked' : 'Buried, watching', CUTTLE_WHY.buried);
        return;
      }
      if (plan.sleep === 'quiet') {
        animal.lidWanted = 1;
        animal.pose = 'rest';
        animal.skinOverride = null;
        animal.say('Asleep in the sand: the quiet stage', `${CUTTLE_WHY.buried} ${CUTTLE_WHY.quiet}`);
        if (plan.clock > CUTTLE_TIME.sleepQuiet) {
          Object.assign(plan, { sleep: 'active', clock: 0, flash: 0 });
          animal.activeSleeps = (animal.activeSleeps ?? 0) + 1;
        }
      } else {
        animal.say('Asleep: the active stage', CUTTLE_WHY.active);
        plan.flash -= dt;
        if (plan.flash <= 0) {
          plan.flash = cuttleBetween(0.35, 0.9);
          const skins = ['zebra', 'dark', 'pale', 'cloud', 'disruptive', 'mottled'];
          animal.skinOverride = skins[Math.floor(Math.random() * skins.length)];
          animal.lidWanted = Math.random() < 0.4 ? 0.5 : 1;      // the eyes move
          animal.focus.copy(animal.toWorld(new THREE.Vector3(cuttleBetween(-4, 4), cuttleBetween(-1, 2), cuttleBetween(1, 4))));
          animal.pose = Math.random() < 0.5 ? 'gather' : 'rest';  // the arms twitch
        }
        if (plan.clock > CUTTLE_TIME.sleepActive) {
          Object.assign(plan, { sleep: 'quiet', clock: 0 });
          animal.skinOverride = null;
        }
      }
    },
  },

  rise: {
    start(animal) {
      animal.grit.throw(animal.toWorld(new THREE.Vector3(0, 0.35, -0.4)), new THREE.Vector3(0, 0.8, 0), 40, 2.4);
      animal.grit.throw(animal.toWorld(new THREE.Vector3(0, 0.3, 0.8)), new THREE.Vector3(0, 0.6, 0), 20, 2);
      animal.goal.copy(animal.position);
      animal.goal.y = animal.world.surfaceHeight(animal.position.x, animal.position.z) + 2.8;
      animal.speed = CUTTLE_SPEED.cruise * 0.8;
      animal.pose = 'swim';
      animal.say('Shaking off the sand and rising', CUTTLE_WHY.rise);
    },
    update: (animal) => animal.stateClock > 3.2,
  },

  blend: {
    start(animal) {
      const world = animal.world;
      const things = world.solids().filter((entry) => !entry.thing?.carried && !entry.thing?.adrift);
      let spot = null;
      if (things.length) {
        const entry = things.reduce((best, next) => (flatGap(next.center, animal.position) < flatGap(best.center, animal.position) ? next : best));
        const away = new THREE.Vector3(animal.position.x - entry.center.x, 0, animal.position.z - entry.center.z);
        if (away.lengthSq() < 0.1) away.set(0, 0, 1);
        away.setLength(Math.max(entry.radii.x, entry.radii.z) + 1.6 * animal.size);
        spot = new THREE.Vector3(entry.center.x + away.x, 0, entry.center.z + away.z);
        world.keepIn(spot, 2 * animal.size);
        spot.y = world.surfaceHeight(spot.x, spot.z);
        // It lies along the side of the thing, not nose into it.
        animal.plan.along = new THREE.Vector3(-away.z, 0, away.x).setLength(5);
      }
      animal.goal.copy(spot ?? animal.findSand());
      animal.speed = CUTTLE_SPEED.cruise * 0.7;
      animal.pose = 'rest';
      animal.skinName = 'hide';
    },
    update(animal) {
      animal.ground = flatGap(animal.position, animal.goal) < 2;
      if (animal.ground && animal.plan.along && animal.velocity.lengthSq() < 0.08) {
        animal.face = cuttleScratch.other.copy(animal.position).add(animal.plan.along).clone();
      }
      animal.say(animal.ground ? `Blending in: ${animal.skinWord}` : 'Going to blend in', CUTTLE_WHY.blend);
      return animal.order !== 'blend' && animal.stateClock > 14;
    },
  },

  // Called to a spot.
  goto: {
    start(animal, plan) {
      animal.goal.copy(plan.point);
      animal.speed = CUTTLE_SPEED.cruise * 1.3;
      animal.mode = 'crawl';
      animal.say('Swimming to where you pointed', CUTTLE_WHY.pointed);
    },
    update(animal) {
      if (animal.position.distanceTo(animal.goal) < 1.2) animal.speed = CUTTLE_SPEED.drift;
      return animal.stateClock > 14 || animal.position.distanceTo(animal.goal) < 1.2 && animal.stateClock > 3;
    },
  },

  inspect: {
    start(animal, plan) {
      const entry = plan.entry;
      const away = new THREE.Vector3(animal.position.x - entry.center.x, 0, animal.position.z - entry.center.z);
      if (away.lengthSq() < 0.1) away.set(0, 0, 1);
      away.setLength(Math.max(entry.radii.x, entry.radii.z) + 2.4 * animal.size);
      animal.speed = CUTTLE_SPEED.creep * 1.4;
      animal.pose = 'attend';
      plan.away = away;
      animal.say(`Looking over ${entry.name}`, CUTTLE_WHY.inspect);
    },
    update(animal) {
      const { entry, away } = animal.plan;
      if (!animal.world.solids().includes(entry)) return true;
      animal.goal.set(entry.center.x + away.x, 0, entry.center.z + away.z);
      animal.world.keepIn(animal.goal, 1.6 * animal.size);
      animal.goal.y = Math.max(animal.world.surfaceHeight(animal.goal.x, animal.goal.z) + 0.9, entry.center.y + 0.5);
      animal.face = entry.center;
      animal.focus.copy(entry.center);
      return animal.stateClock > 10;
    },
  },

  greet: {
    start(animal) {
      const halfWidth = TANK.width / 2 - 3 * animal.size;
      animal.goal.set(clamp(animal.viewer.x * 0.4, -halfWidth, halfWidth), clamp(animal.viewer.y * 0.4, 3, 6), TANK.depth / 2 - 2.6 * animal.size);
      animal.speed = CUTTLE_SPEED.cruise;
      animal.pose = 'attend';
      animal.say('Coming to look at you', CUTTLE_WHY.greet);
    },
    update(animal) {
      if (animal.position.distanceTo(animal.goal) < 1.5) animal.face = animal.viewer;
      animal.focus.copy(animal.viewer);
      return animal.stateClock > 12;
    },
  },

  // Waiting under the lamp it has learnt about.
  lamp: {
    start(animal) {
      const feeding = animal.things.feeding;
      animal.goal.copy(feeding.position);
      animal.goal.y += 2.4;
      animal.speed = CUTTLE_SPEED.hurry * 0.8;
      animal.pose = 'attend';
      animal.say('The lamp flashed: it goes to the feeding spot', CUTTLE_WHY.lamp);
    },
    update(animal) {
      const at = animal.things.feeding.lampAt;
      animal.focus.copy(at);
      if (flatGap(animal.position, animal.goal) < 2) {
        animal.face = at;
        animal.say('Waiting under the lamp', CUTTLE_WHY.lamp);
      }
      return animal.stateClock > 14;
    },
  },
};

Object.assign(CuttlefishCreature.prototype, {
  // By day, and as dawn comes, a roaming one goes to lie in the sand.
  wantsToSettle() {
    if (this.order !== 'roam') return false;
    const part = this.things.daylight.part.id;
    if (part === 'day') return this.cast.clock >= this.settleAt;
    return part === 'dawn' && this.stateClock > 8;
  },

  chooseNext() {
    if (this.meal) return this.enter('eat');
    if (this.strain > 0.5) return this.enter('rest', { ill: true });
    switch (this.order) {
      case 'hover': return this.enter('hover');
      case 'swim': return this.enter('cruise');
      case 'rest': return this.enter('rest', {});
      case 'blend': return this.enter('blend');
      case 'bury':
      case 'sleep': return this.enter('settle', {});
      default:
    }
    if (this.wantsToSettle()) return this.enter('settle', {});
    const restless = this.traits.activity;
    if (this.state === 'cruise') return this.enter('hover');
    if (this.state === 'hover' && Math.random() < 0.35 * (1 - restless)) return this.enter('rest', {});
    return this.enter(Math.random() < 0.25 + restless * 0.65 ? 'cruise' : 'hover');
  },

  command(order) {
    this.order = order;
    if (this.fighting) return;
    if (this.meal) return;                      // it finishes what it holds first
    if ((this.state === 'buried' || this.state === 'bury') && (order === 'bury' || order === 'sleep')) return;
    if (order === 'roam' && this.state === 'buried') return;
    this.settleAt = order === 'roam' ? this.cast.clock + 8 : this.settleAt;
    this.chooseNext();
  },

  // Is it doing nothing that should not be broken into?
  isIdle() {
    return !this.fighting && !this.meal && ['arrive', 'hover', 'cruise', 'rest', 'goto', 'inspect', 'greet', 'lamp', 'blend', 'rise'].includes(this.state);
  },

  noticeFood(food) {
    if (!food || this.state === 'buried' && this.lidWanted > 0.5) return;
    if (this.isIdle() && food.position.distanceTo(this.position) < 16) {
      this.focus.copy(food.position);
      this.senseClock = 0.6;                    // a moment to notice it
    }
  },

  noticeModel(entry) {
    if (!entry || !this.isIdle() || this.order !== 'roam' || this.traits.curiosity < 0.35) return;
    if (entry.center.distanceTo(this.position) > 14) return;
    this.enter('inspect', { entry });
  },

  callTo(point) {
    if (this.fighting || this.meal) return;
    const spot = point.clone();
    this.world.keepIn(spot, 2 * this.size);
    spot.y = clamp(point.y + 1.6, this.world.surfaceHeight(spot.x, spot.z) + 0.9, TANK.height - 2);
    this.enter('goto', { point: spot });
  },

  // A knock on the glass.
  tapped(spot) {
    if (this.fighting) return;
    const distance = spot.distanceTo(this.position);
    if (distance > 16) return;
    this.tapsFelt += 1;
    this.focus.copy(spot);
    if (this.meal) return;
    if (distance < 7 && this.tapsFelt <= 3 + this.traits.boldness * 2) {
      this.taps = (this.taps ?? 0) + 1;
      this.enter('flee', { from: spot.clone(), ink: distance < 2.5 && this.traits.boldness < 0.5, why: CUTTLE_WHY.tap, words: 'Startled by the knock: it jets away' });
    } else if (this.state === 'buried') this.lidWanted = 0;
    else {
      this.flickLeft = 0.5;
      this.say(this.tapsFelt > 3 ? 'Used to the knocking: only its colour flickers' : 'Its colour flickers at the knock', CUTTLE_WHY.tap);
    }
  },

  heardSignal() {
    this.signalAt = this.cast.clock;
    this.signalUsed = false;
    if (!this.isIdle() || this.strain > 0.5 || this.hunger < 0.15) return;
    this.focus.copy(this.things.feeding.lampAt);
    if (this.lampLearnt > 0.45) this.enter('lamp');
    else this.say('Sees the lamp flash: it does not mean much to it yet', CUTTLE_WHY.lamp);
  },

  scare(from, level = 1, what = 'something') {
    if (this.fighting || level < 0.3) return;
    if (from.distanceTo(this.position) > 6 + 6 * level) return;
    this.dropFood();
    this.enter('flee', { from: from.clone(), ink: level > 0.6, why: CUTTLE_WHY.cloudInk, words: `Startled by ${what}: it jets away` });
  },

  playNow() {
    if (this.fighting || this.meal || this.strain > 0.5) return;
    this.enter('greet');
  },

  holdsFood(food) { return this.meal?.food === food; },

  dropFood() {
    const meal = this.meal;
    if (!meal) return;
    this.meal = null;
    this.reach = 0;
    if (meal.food.present) {
      meal.food.group.scale.setScalar(1);
      this.things.letGo(meal.food);
    }
    if (this.state === 'eat' || this.state === 'hunt') this.chooseNext();
  },

  forget(entry) {
    if (this.plan.entry === entry) this.chooseNext();
  },

  watchesPointer() {
    return this.isIdle() && this.lid < 0.5 && this.traits.curiosity > 0.2 && (this.state === 'hover' || this.state === 'rest' || this.state === 'cruise');
  },

  watchPointer(spot) {
    this.pointerSpot.copy(spot);
    this.pointerUntil = this.cast.clock + 0.6;
  },

  // Shoots off on a jet from the funnel, the way `toward` points.
  jet(toward, strength = 1) {
    const way = toward.clone().normalize();
    this.velocity.copy(way).multiplyScalar(CUTTLE_SPEED.jet * strength * this.speedShare);
    this.jetting = 0.75;
    this.pulse = 1;
    this.jets = (this.jets ?? 0) + 1;
    this.ground = false;
    this.burialWanted = 0;
    this.sandWanted = 0;
    this.pushable = true;
    this.things.puffs.emit(this.toWorld(new THREE.Vector3(0, -0.17, 1.3)), way.negate(), 10);
  },

  // Which way to go to get clear of `from`, without running into the glass.
  wayOut(from) {
    let best = null;
    let bestScore = -Infinity;
    const limitX = TANK.width / 2 - 2.2 * this.size;
    const limitZ = TANK.depth / 2 - 2.2 * this.size;
    for (let step = 0; step < 16; step++) {
      const angle = step / 16 * TAU;
      const x = clamp(this.position.x + Math.sin(angle) * 8, -limitX, limitX);
      const z = clamp(this.position.z + Math.cos(angle) * 8, -limitZ, limitZ);
      const score = Math.hypot(x - from.x, z - from.z) + Math.hypot(x - this.position.x, z - this.position.z) * 0.5 + Math.random();
      if (score > bestScore) { bestScore = score; best = new THREE.Vector3(x, 0, z); }
    }
    best.y = Math.min(TANK.height - 2.5, this.world.surfaceHeight(best.x, best.z) + 2.5);
    return best.sub(this.position).normalize();
  },

  // Ink: a decoy blob where it was, a cloud to hide in, or both.
  releaseInk(cloud = false) {
    if (this.ink < 1) return false;
    this.ink -= 1;
    const forward = this.forward();
    this.inkStore.decoy(this.toWorld(new THREE.Vector3(0, 0.05, 0.1)), forward, this.size);
    if (cloud) this.inkStore.cloud(this.toWorld(new THREE.Vector3(0, -0.1, 0.9)), forward, this.size);
    if (typeof tankSound !== 'undefined') tankSound.play?.('ink');
    return true;
  },
});

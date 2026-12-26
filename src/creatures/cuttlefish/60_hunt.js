// Hunting and eating. It eats what moves: shrimp and small fish with a strike of
// its two tentacles, crabs with a pounce of its arms from behind and above. It
// does not eat clams, snails or starfish (V2_RESEARCH.md, section 6).

const CUTTLE_MOUTH = new THREE.Vector3(0, -0.06, CUTTLE_SHAPE.mouth);

CUTTLE_STATES.hunt = {
  start(animal, plan) {
    Object.assign(plan, { stage: 'notice', clock: 0, total: 0, misses: plan.misses ?? 0 });
    animal.settleAt = Math.max(animal.settleAt, animal.cast.clock + 4);
  },
  update: (animal, dt) => animal.huntStep(dt),
  stop(animal) { animal.reach = 0; },
};

CUTTLE_STATES.eat = {
  start(animal, plan) {
    const meal = animal.meal;
    if (!meal) return;
    plan.low = animal.height < 1.5 * animal.size;
    meal.stage = 'bite';
    meal.clock ??= 0;                          // interrupted, it goes on where it left off
    meal.total ??= CUTTLE_TIME.eat[meal.food.kind] ?? 10;
    meal.bit ??= 0;
    animal.goal.copy(animal.position);
    animal.goal.y = animal.world.surfaceHeight(animal.position.x, animal.position.z) + 0.95 * animal.size;
    animal.speed = CUTTLE_SPEED.drift;
    animal.pose = 'wrap';
    animal.skinName = 'eating';
    animal.say(`Has the ${meal.food.spec.name} in its arms`, meal.food.kind === 'crab' ? CUTTLE_WHY.eatCrab : CUTTLE_WHY.eatArms);
  },
  update: (animal, dt) => animal.eatStep(dt),
};

Object.assign(CuttlefishCreature.prototype, {
  eats(food) { return regardOf(this, food.kind) === 'prey'; },

  // Can it see this piece, and would it bother with it?
  inSight(food) {
    if (!this.eats(food)) return false;
    const distance = food.position.distanceTo(this.position);
    // Under the sand it waits for what comes close.
    if ((this.state === 'buried' || this.order === 'rest' || this.order === 'bury') && flatGap(food.position, this.position) > 5.5 * this.size) return false;
    if (food.alive) return distance < 13;
    return distance < 8 && (this.hunger > 0.5 || this.usedToDead);
  },

  // Looks for something to eat; true if it has started after it.
  seekPrey() {
    if (this.strain > 0.5 || this.meal || this.order === 'sleep') return false;
    if (this.state === 'buried' && this.lidWanted > 0.5 && this.hunger < 0.6) return false;
    const { things } = this;
    const favourite = this.traits.food;
    let food = things.tempting(this.position, (item) => this.inSight(item), this);
    const best = food && food.kind !== favourite ? things.tempting(this.position, (item) => item.kind === favourite && this.inSight(item), this) : null;
    if (best && best.position.distanceTo(this.position) < food.position.distanceTo(this.position) * 1.6 + 2) food = best;
    if (!food) {
      this.heldSince = null;
      const dead = things.food.find((item) => !item.alive && !item.held && !item.boxed && this.eats(item) && item.position.distanceTo(this.position) < 6);
      if (dead && this.hunger > 0.2 && this.isIdle() && this.state !== 'goto') {
        this.focus.copy(dead.position);
        this.say(`Looks at the dead ${dead.spec.name} and leaves it`, CUTTLE_WHY.dead);
      }
      // A snail or a starfish: one look, and it is left alone.
      this.passedOver ??= new WeakSet();
      const hard = !dead && this.isIdle() && this.state !== 'goto' && things.food.find((item) => (item.spec.family === 'snail' || item.kind === 'starfish')
        && !item.held && !item.boxed && !this.passedOver.has(item) && item.position.distanceTo(this.position) < 5);
      if (hard) {
        this.passedOver.add(hard);
        this.focus.copy(hard.position);
        this.say(`Looks the ${hard.spec.name} over and leaves it`, hard.spec.family === 'snail'
          ? 'Cuttlefish hunt shrimp, crabs and fish. A snail shut in its shell is not something they take.'
          : 'Cuttlefish hunt shrimp, crabs and fish. A starfish is tough and they do not eat it.');
      }
      return false;
    }
    // Very close live prey is taken even by a fairly full one.
    const close = food.alive && food.position.distanceTo(this.position) < 4 * this.size;
    if (this.hunger < (close ? 0.1 : 0.2)) return false;
    // Fed on its favourite lately, it holds out for more rather than take the other.
    if (food.kind !== favourite && this.hunger < 0.75 && this.cast.clock < (this.favouriteUntil ?? 0)) {
      this.heldSince ??= this.cast.clock;
      if (this.cast.clock - this.heldSince < this.traits.patience) {
        if (this.isIdle()) {
          this.focus.copy(food.position);
          this.say(`Leaves the ${food.spec.name}: it is waiting for ${FOOD_KINDS[favourite]?.name ?? favourite}`, CUTTLE_WHY.wait);
        }
        return false;
      }
    }
    this.heldSince = null;
    this.enter('hunt', { food });
    return true;
  },

  huntStep(dt) {
    const plan = this.plan;
    const food = plan.food;
    if (!food.present || food.boxed || food.dragged || food.held && food.holder !== this) return true;
    const size = this.size;
    const crab = food.kind === 'crab';
    const towardX = food.position.x - this.position.x;
    const towardZ = food.position.z - this.position.z;
    const flat = Math.hypot(towardX, towardZ) || 0.001;
    const error = Math.atan2(towardX, towardZ) - this.heading;
    const aim = Math.abs(Math.atan2(Math.sin(error), Math.cos(error)));
    const mouthAway = CUTTLE_SHAPE.mouth * size;
    plan.clock += dt;
    plan.total += dt;
    this.focus.copy(food.position);
    this.face = food.position;
    const step = (stage) => { plan.stage = stage; plan.clock = 0; };

    if (plan.total > 30 && (plan.stage === 'approach' || plan.stage === 'look')) {
      this.things.shun(food, this, CUTTLE_TIME.giveUp);
      this.say(`Cannot get near the ${food.spec.name}: it gives up`, CUTTLE_WHY.gaveUp);
      return true;
    }

    if (plan.stage === 'notice') {
      this.goal.copy(this.position);
      this.goal.y = Math.max(this.position.y, this.world.surfaceHeight(this.position.x, this.position.z) + 1.1 * size);
      this.speed = CUTTLE_SPEED.drift * 2;
      this.ground = false;
      this.burialWanted = 0;
      this.sandWanted = 0;
      this.pose = 'attend';
      this.skinName = 'attend';
      this.mode = 'settle';
      this.say(`Has seen a ${food.spec.name}: it turns its eyes and body to it`, CUTTLE_WHY.look);
      if (plan.clock > 0.7) step('approach');
    } else if (plan.stage === 'approach' || plan.stage === 'look') {
      // It strikes from about a mantle length off, well beyond its arms.
      const stand = crab ? 0.9 * size : mouthAway + 2.1 * size;
      let goalX;
      let goalZ;
      if (crab) {                                 // round behind it, out of reach of the claws
        const facing = food.group.rotation.y;
        goalX = food.position.x - Math.sin(facing) * (mouthAway + stand);
        goalZ = food.position.z - Math.cos(facing) * (mouthAway + stand);
      } else {
        goalX = food.position.x - towardX / flat * stand;
        goalZ = food.position.z - towardZ / flat * stand;
      }
      this.goal.set(goalX, 0, goalZ);
      this.world.keepIn(this.goal, 1.2 * size);
      const floor = this.world.surfaceHeight(this.goal.x, this.goal.z);
      this.goal.y = clamp(food.position.y + (crab ? 1.7 : 0.45) * size, floor + 0.6 * size, TANK.height - 2);
      const far = flat > 6.5 * size;
      this.gait = far ? 'crawl' : 'stalk';
      this.mode = 'crawl';
      this.ground = false;
      const inRange = crab ? flat < 3.6 * size && flat > 0.6 && aim < 0.4
        : flat > mouthAway + 1.5 * size && flat < mouthAway + 2.45 * size && aim < 0.3 && Math.abs(this.position.y - food.position.y) < 1.5 * size;
      if (plan.stage === 'approach') {
        this.speed = far ? CUTTLE_SPEED.cruise * 1.2 : CUTTLE_SPEED.creep * (food.fright > 0 ? 2.6 : 1);
        this.pose = far ? 'attend' : 'gather';
        this.skinName = far ? 'attend' : 'cloud';
        this.say(far ? `Swimming up on the ${food.spec.name}` : `Creeping up on the ${food.spec.name}`, far ? CUTTLE_WHY.look : CUTTLE_WHY.creep);
        if (inRange) {
          step('look');
          plan.wait = cuttleBetween(CUTTLE_TIME.lookLeast, CUTTLE_TIME.lookMost) * (food.alive && food.fright > 0 ? 0.25 : food.alive ? 1 : 0.4);
        }
      } else {
        this.speed = CUTTLE_SPEED.drift * 2;
        this.pose = 'gather';
        this.skinName = 'cloud';
        this.say(crab ? 'Hanging above and behind the crab' : `Lining up on the ${food.spec.name}`, crab ? CUTTLE_WHY.behind : CUTTLE_WHY.creep);
        const still = crab ? flat < 4.2 * size && aim < 0.6 : flat > mouthAway + 0.9 * size && flat < mouthAway + 2.6 * size && aim < 0.45;
        if (!still) step('approach');
        else if (plan.clock > plan.wait) step('flick');
      }
    } else if (plan.stage === 'flick') {
      this.speed = 0;
      this.flickLeft = Math.max(this.flickLeft, 0.2);
      this.say('Its colour flicks', CUTTLE_WHY.flick);
      if (plan.clock >= CUTTLE_TIME.flick) {
        if (crab) {
          step('pounce');
          this.pounces = (this.pounces ?? 0) + 1;
        } else {
          step('strike');
          this.strikes = (this.strikes ?? 0) + 1;
          this.reachAt.copy(food.position);
          const sure = clamp(0.86 * this.traits.hunting - (food.fright > 0 ? 0.14 : 0) - this.strain * 0.3, 0.2, 0.96);
          plan.hit = !food.alive || Math.random() < sure;
          if (!plan.hit) food.dodge(this.toWorld(CUTTLE_MOUTH));
        }
      }
    } else if (plan.stage === 'strike') {
      this.speed = 0;
      this.mode = 'strike';
      this.pose = 'spread';
      this.skinName = 'attend';
      this.say(`Strikes: its tentacles shoot out at the ${food.spec.name}`, CUTTLE_WHY.strike);
      if (plan.hit) this.reachAt.copy(food.position);
      this.reach = Math.min(1, this.reach + dt / CUTTLE_TIME.strikeOut);
      if (this.reach >= 1) {
        const mouth = this.toWorld(CUTTLE_MOUTH);
        const within = mouth.distanceTo(food.position) <= (CUTTLE_SHAPE.tentacleReach + 0.3) * size;
        if (plan.hit && within && this.things.claim(food, this)) {
          this.meal = { food, stage: 'pull' };
          food.struggle = food.alive ? 1 : 0;
          this.catches = (this.catches ?? 0) + 1;
          step('retract');
        } else {
          if (plan.hit && food.alive) food.dodge(mouth);
          this.missed(food);
        }
      }
    } else if (plan.stage === 'retract') {
      this.speed = 0;
      this.mode = 'settle';
      this.pose = 'grab';
      this.say(`Draws the ${food.spec.name} in to its arms`, CUTTLE_WHY.eatArms);
      this.reach = Math.max(0, this.reach - dt / CUTTLE_TIME.strikeBack);
      if (this.reach <= 0.02) this.enter('eat');
    } else if (plan.stage === 'pounce') {
      this.gait = 'crawl';
      this.mode = 'pounce';
      this.pose = 'spread';
      this.skinName = 'dark';
      this.say('Pounces on the crab, arms spread', CUTTLE_WHY.pounce);
      this.goal.set(food.position.x - towardX / flat * mouthAway * 0.8, food.position.y + 0.35 * size, food.position.z - towardZ / flat * mouthAway * 0.8);
      this.speed = CUTTLE_SPEED.pounce;
      const reached = this.toWorld(CUTTLE_MOUTH).distanceTo(food.position) < 0.95 * size;
      if (reached || plan.clock > 1.1) {
        const facing = food.group.rotation.y;
        // Behind or beside the crab its claws cannot reach up.
        const behind = (Math.sin(facing) * -towardX + Math.cos(facing) * -towardZ) / flat < 0.3;
        const sure = clamp(0.72 * this.traits.hunting + (behind ? 0.2 : -0.12), 0.15, 0.96);
        if (reached && (!food.alive || Math.random() < sure) && this.things.claim(food, this)) {
          this.meal = { food, stage: 'bite' };
          food.struggle = food.alive ? 1 : 0;
          this.catches = (this.catches ?? 0) + 1;
          this.enter('eat');
        } else {
          if (food.alive) food.dodge(this.position);
          this.missed(food);
        }
      }
    } else {                                      // recover after a miss
      this.speed = CUTTLE_SPEED.drift;
      this.goal.y = Math.max(this.goal.y, this.world.surfaceHeight(this.position.x, this.position.z) + 1.2 * size);
      this.mode = 'settle';
      this.pose = 'swim';
      this.skinName = 'attend';
      this.reach = Math.max(0, this.reach - dt / 0.3);
      if (plan.clock > 1.1) {
        if (plan.misses >= 3) {
          this.things.shun(food, this, CUTTLE_TIME.giveUp);
          this.say(`Missed three times: it leaves the ${food.spec.name} for now`, CUTTLE_WHY.gaveUp);
          return true;
        }
        step('approach');
      }
    }
    return false;
  },

  missed(food) {
    const plan = this.plan;
    plan.stage = 'recover';
    plan.clock = 0;
    plan.misses++;
    this.misses = (this.misses ?? 0) + 1;
    this.goal.copy(this.position);
    this.say(`Misses the ${food.spec.name}`, CUTTLE_WHY.missed);
  },

  eatStep(dt) {
    const meal = this.meal;
    if (!meal) return true;
    const food = meal.food;
    const crab = food.kind === 'crab';
    meal.clock += dt * (0.8 + 0.2 * this.traits.appetite);
    const done = meal.clock / meal.total;
    food.struggle = food.alive ? Math.max(0, 1 - done * 5) : 0;
    meal.stage = done < 0.18 ? 'bite' : crab && done < 0.7 ? 'legs' : 'eat';
    this.pose = done < 0.18 ? 'grab' : 'wrap';
    this.skinName = 'eating';
    this.mode = 'settle';
    const look = this.toWorld(new THREE.Vector3(0, 0.4, 5));
    this.focus.copy(look);
    food.group.scale.setScalar(1 - 0.72 * smooth(0.2, 1, done));
    // Bits of meat on their way to the beak.
    meal.bit -= dt;
    if (meal.bit <= 0 && done > 0.12) {
      meal.bit = 0.6;
      const from = food.position.clone().add(new THREE.Vector3(cuttleBetween(-0.2, 0.2), cuttleBetween(-0.1, 0.1), cuttleBetween(-0.2, 0.2)));
      this.things.morsels.add(from, (target) => this.toWorld(CUTTLE_MOUTH, target), crab ? '#f0d9c0' : '#f2b7a2', 0.05 * this.size, 0.5);
    }
    if (crab) {                                   // the legs and claws are dropped as it goes
      const parts = food.body.userData.parts ?? [];
      const dropped = Math.floor(clamp((done - 0.25) / 0.55, 0, 1) * parts.length);
      for (let index = 0; index < dropped; index++) {
        if (parts[index].userData.off) continue;
        this.things.addScrap(parts[index], { lift: 0.05, flip: index % 2 ? Math.PI : 0 });
      }
    }
    if (done >= 1) {
      this.finishMeal();
      return true;
    }
    return false;
  },

  finishMeal() {
    const meal = this.meal;
    const food = meal.food;
    this.meal = null;
    this.hunger = Math.max(0, this.hunger - (food.spec.meal ?? 0.25) * 1.2);
    this.eaten = (this.eaten ?? 0) + 1;
    if (!food.alive) this.usedToDead = true;
    if (food.kind === this.traits.food) this.favouriteUntil = this.cast.clock + 300;
    if (!this.signalUsed && this.cast.clock - this.signalAt < 90) {
      this.signalUsed = true;
      this.lampLearnt = Math.min(1, this.lampLearnt + this.traits.learning);
    }
    if (food.kind === 'crab') this.things.addScrap(food.body, { lift: 0.12, flip: Math.PI });
    if (food.kind === 'fish' && food.moving[0]) this.things.addScrap(food.moving[0].part, { lift: 0.05 });
    this.things.removeFood(food);
    this.settleAt = this.cast.clock + 12;
    this.say('Finished eating', CUTTLE_WHY.eatArms);
    this.keep();
  },
});

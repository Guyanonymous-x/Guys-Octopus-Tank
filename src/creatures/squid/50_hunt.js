// Hunting and eating. A reef squid turns arms first to its prey, closes in slowly
// from a little above, then shoots out its two tentacles (V2_RESEARCH.md,
// section 2). It takes mainly fish and shrimp, sometimes a crab; clams, snails
// and starfish are not eaten. The times are sped up like the octopus's meals.
const SQUID_EAT_SECONDS = { shrimp: 17, fish: 25, crab: 34 };
const SQUID_HUNGER_STARTS = { day: 0.5, dusk: 0.2, night: 0.28, dawn: 0.3 };  // most meals at dusk
const SQUID_HUNT_WHY = {
  notice: 'Its big eyes pick out prey; reef squid eat mainly fish and prawns.',
  turn: 'Before an attack a squid turns arms first toward its prey.',
  approach: 'It closes in slowly, a little above the prey, so as not to startle it (seen in related squid).',
  aim: 'Arms held together and skin banded, it lines up before it strikes.',
  strike: 'The two long tentacles shoot out in a fraction of a second; the eight arms do not reach that far.',
  missed: 'A quick shrimp or fish can flick out of the way, so the squid lines up again.',
  draw: 'The tentacles pull the catch back to the eight arms.',
  eat: 'The arms hold the food to the beak in their middle. A real meal takes a few minutes; here it is sped up.',
  leftovers: 'Squid often leave a head, a tail or bits of shell uneaten.',
};

function squidFishHead() {
  const group = new THREE.Group();
  const outline = makeOutlineMaterial('#2a150f', 0.03);
  foodPart(group, new THREE.SphereGeometry(0.19, 12, 9), makeFlatMaterial('#9fc3d6', { caustics: 0.25 }), outline, { size: [0.6, 0.9, 1] });
  for (const side of [-1, 1]) {
    foodPart(group, new THREE.SphereGeometry(0.055, 8, 6), makeFlatMaterial('#10171d', { caustics: 0 }), null, { at: [side * 0.11, 0.04, 0.08] });
  }
  return group;
}

Object.assign(SquidCreature.prototype, {
  wants(food) {
    if (regardOf(this, food.kind) !== 'prey') return false;
    if (food.kind === 'crab' && this.hunger < 0.65 && this.favourite !== 'crab') return false;
    const distance = food.position.distanceTo(this.position);
    if (distance > (this.things.daylight.part.id === 'night' ? 10 : 14)) return false;
    if (!food.alive) {
      // Still sinking, it moves like something alive. Still food has to be learnt.
      const sinking = food.position.y > this.world.surfaceHeight(food.position.x, food.position.z) + food.spec.rest + 0.7;
      const learnt = (this.memory.deadFood >= 0.5 && this.hunger > 0.5) || (this.hunger > 0.85 && this.memory.deadFood > 0.15);
      if (!sinking && !learnt) return false;
    }
    for (const mate of this.book?.all ?? []) {
      if (mate === this || mate.plan?.kind !== 'hunt' || mate.plan.food !== food) continue;
      if (mate.plan.stage === 'strike' || mate.position.distanceTo(food.position) < distance + 1) {
        return this.hunger > 0.85 && this.traits.boldness > 0.7;   // a bold, famished one competes
      }
    }
    return true;
  },

  // A snail or a starfish close by: one look, and it is left alone.
  passOver() {
    this.passedOver ??= new WeakSet();
    const hard = this.things.food.find((item) => (item.spec.family === 'snail' || item.kind === 'starfish') && !item.held && !item.boxed
      && !this.passedOver.has(item) && item.position.distanceTo(this.position) < 7);     // it swims well above the floor
    if (!hard) return;
    this.passedOver.add(hard);
    this.gazeAt.copy(hard.position);
    this.gazeFor = 2.5;
    this.note(`Looks down at the ${hard.spec.name} and leaves it`, hard.spec.family === 'snail'
      ? 'Reef squid take fish and prawns they can seize in open water, not snails in their shells.'
      : 'Reef squid take fish and prawns. A starfish is not food to them.', 4);
  },

  lookForFood() {
    if (this.ill || this.noHunt > 0 || this.meal || this.social?.role === 'court' || this.school?.wary > 0) return;
    this.passOver();
    const threshold = this.order === 'hunt' || this.keen > this.cast.clock ? 0.16 : SQUID_HUNGER_STARTS[this.things.daylight.part.id] ?? 0.35;
    if (this.hunger <= threshold) return;
    const others = this.things.favourite;       // the octopus leaves its own here
    this.things.favourite = this.favourite;
    const food = this.things.tempting(this.position, (piece) => this.wants(piece), this);
    this.things.favourite = others;
    if (!food) return;
    this.endSocial();
    this.plan = { kind: 'hunt', food, stage: 'turn', clock: 0, spent: 0, tries: 0 };
  },

  stopHunt(shunSeconds = 0) {
    const food = this.plan?.food;
    if (food && shunSeconds) this.things.shun(food, this, shunSeconds);
    this.plan = null;
    this.noHunt = 3;
  },

  huntStep(dt) {
    const plan = this.plan;
    const { food } = plan;
    if (!food.present || food.boxed || food.dragged || (food.held && food.holder !== this)) {
      if (food.held) this.note(`Another got the ${food.spec.name} first`, 'In a school the nearest and quickest gets the catch.', 3);
      this.plan = null;
      this.schoolStep(dt);
      return;
    }
    plan.clock += dt;
    plan.spent += dt;
    const long = this.length;
    const name = food.spec.name;
    const mouth = this.toWorld(0, -0.006, SQUID_SHAPE.armRoot);
    const fromMouth = food.position.distanceTo(mouth);
    const toFood = food.position.clone().sub(this.position);
    const wantYaw = squidYawTo(toFood);
    const wantPitch = clamp(squidPitchTo(toFood), -1, 1.05);
    const yawOff = Math.abs(squidTurn(this.yaw, wantYaw));
    const pitchOff = Math.abs(this.pitch - wantPitch);
    this.faceYaw = wantYaw;
    this.facePitch = wantPitch;
    this.turnRate = 3;
    this.gazeAt.copy(food.position);
    this.gazeFor = 0.3;
    this.gait = 'stalk';
    this.mode = 'crawl';
    // The spot to strike from: back along the line to the prey, and above it.
    const rise = food.position.y > 5 ? 0.15 : 0.5;
    const flat = Math.hypot(toFood.x, toFood.z) || 1;
    const stand = squidScratch.point.set(food.position.x - toFood.x / flat * Math.cos(rise) * 1.5 * long,
      food.position.y + Math.sin(rise) * 1.5 * long, food.position.z - toFood.z / flat * Math.cos(rise) * 1.5 * long);
    this.world.keepIn(stand, 0.8);
    const toStand = stand.clone().sub(this.position);

    if (plan.stage === 'turn') {
      this.desire.copy(this.school?.velocity ?? toStand).multiplyScalar(0.2);
      this.want.banded = 0.35;
      this.say(`Has seen the ${name}: turns to face it`, plan.clock < 1.2 ? SQUID_HUNT_WHY.notice : SQUID_HUNT_WHY.turn);
      if (yawOff < 0.45 || plan.clock > 2.5) Object.assign(plan, { stage: 'approach', clock: 0 });
    } else if (plan.stage === 'approach') {
      const far = fromMouth > 3 * long;
      this.desire.copy(toStand).multiplyScalar(1.4).clampLength(0, (far ? 2.1 : 0.95) * Math.min(1.3, this.pace));
      if (far) { this.gait = 'crawl'; this.mode = 'swim'; }
      this.want.banded = 0.55;
      this.say(`Creeps up on the ${name}`, SQUID_HUNT_WHY.approach);
      if (fromMouth <= 1.18 * long && yawOff < 0.3 && pitchOff < 0.4) {
        Object.assign(plan, { stage: 'aim', clock: 0, aimFor: (0.7 + Math.random() * 2.2) / this.traits.hunting });
      } else if (plan.spent > 24) {
        this.note(`Gives up on the ${name} for now`, 'It could not get close enough to strike.', 4);
        this.stopHunt(25);
      }
    } else if (plan.stage === 'aim') {
      this.desire.copy(toStand).multiplyScalar(0.7).clampLength(0, 0.5);
      Object.assign(this.want, { banded: 0.85, dark: 0.3, reach: 0.05, wiggle: 0.3 });
      this.strikeAt.copy(this.toLocal(food.position, squidScratch.other));
      this.say(`Lines up on the ${name}`, SQUID_HUNT_WHY.aim);
      if (fromMouth > 1.3 * long) Object.assign(plan, { stage: 'approach', clock: 0 });
      else if (plan.spent > 30) this.stopHunt(20);
      else if (plan.clock >= plan.aimFor && yawOff < 0.25 && pitchOff < 0.35) {
        // Where it will be in a moment; a lively one may jink as they come.
        const drift = food.position.clone().sub(food.lastPosition).multiplyScalar(0.1 / dt);
        const chance = food.alive && food.spec.flee > 0
          ? clamp(food.stamina * 0.6 - 0.08, 0.04, 0.55) * (food.spec.sideways ? 0.45 : 1) / this.traits.hunting : 0;
        Object.assign(plan, { stage: 'strike', clock: 0, aimAt: food.position.clone().add(drift.clampLength(0, 0.3)), dodged: Math.random() < chance });
        if (plan.dodged) food.dodge(this.position);
      }
    } else if (plan.stage === 'strike') {
      this.mode = 'strike';
      this.desire.set(0, 0, 0);
      if (!plan.dodged) plan.aimAt.copy(food.position);
      this.toLocal(plan.aimAt, this.strikeAt);
      this.strikeAt.z = Math.min(this.strikeAt.z, SQUID_SHAPE.armRoot + SQUID_SHAPE.reach);
      Object.assign(this.want, { reach: 1, spread: 0.3, dark: 0.55, banded: 0.5, wiggle: 0 });
      this.pose.reach = clamp(plan.clock / 0.14, 0, 1);
      this.say(`Shoots its tentacles at the ${name}`, SQUID_HUNT_WHY.strike);
      if (plan.clock < 0.16) return;
      const tip = this.toWorld(this.strikeAt.x, this.strikeAt.y, this.strikeAt.z);
      if (tip.distanceTo(food.position) < food.radius + 0.4 && this.things.claim(food, this)) {
        this.meal = { food, stage: 'draw', clock: 0, eaten: 0, from: food.position.clone(), crumbIn: 2, dropped: false };
        this.plan = null;
      } else {
        food.startle();
        Object.assign(plan, { stage: 'recover', clock: 0, tries: plan.tries + 1 });
      }
    } else {
      this.desire.set(0, 0, 0);
      this.say(`Misses the ${name} and draws its tentacles back`, SQUID_HUNT_WHY.missed);
      if (plan.clock < 0.9) return;
      if (plan.tries >= 3) {
        this.note(`Gives up after missing the ${name} three times`, SQUID_HUNT_WHY.missed, 4);
        this.stopHunt(30);
      } else Object.assign(plan, { stage: 'approach', clock: 0 });
    }
  },

  // ---- eating ----
  eatStep(dt) {
    const meal = this.meal;
    const { food } = meal;
    if (!food.present) { this.meal = null; return; }
    const name = food.spec.name;
    this.schoolStep(dt, { quiet: true });       // it goes on hovering with the others
    this.desire.multiplyScalar(0.6);
    this.pushable = false;
    meal.clock += dt;
    food.struggle = meal.stage === 'draw' ? 1 : food.alive ? Math.exp(-meal.eaten / 1.3) : 0;
    // Held by the head end: the arms wrap it, the rest sticks out ahead of them.
    this.holdAt.set(0, -0.012, 0.61 + food.radius * food.group.scale.x / this.length * 0.95);
    Object.assign(this.want, { hold: 1, banded: 0.35, wiggle: 0.4 });
    if (meal.stage === 'draw') {
      this.say(`Has the ${name}: pulls it in to its arms`, SQUID_HUNT_WHY.draw);
      if (meal.clock > 0.45) Object.assign(meal, { stage: 'bite', clock: 0 });
      return;
    }
    meal.eaten += dt;
    if (meal.stage === 'bite' && meal.eaten > 2.5) meal.stage = 'eat';
    const seconds = SQUID_EAT_SECONDS[food.kind] ?? food.spec.eatSeconds * 4;
    const done = meal.eaten / seconds;
    food.group.scale.setScalar(1 - 0.55 * smooth(0.1, 1, done));
    this.say(meal.stage === 'bite' ? `Grips the ${name} in its arms and bites` : `Eats the ${name}, hovering`, SQUID_HUNT_WHY.eat);
    // A school mate that comes too close to the meal gets a warning.
    if (!this.signalFor && Math.random() < dt * 0.7
      && this.book?.all.some((mate) => mate !== this && !mate.meal && mate.position.distanceTo(this.position) < 2)) this.signalFor = 1.5;
    meal.crumbIn -= dt;
    if (meal.crumbIn <= 0) {
      meal.crumbIn = 1.4 + Math.random() * 1.6;
      const bit = this.toWorld((Math.random() - 0.5) * 0.12, -0.1, 0.62);
      this.things.morsels.add(food.position, (into) => into.copy(bit).setY(bit.y - 0.7), '#e9d7c4', 0.045, 2.2);
    }
    if (done > 0.62 && !meal.dropped) { meal.dropped = true; this.dropLeftovers(food); }
    if (done >= 1) this.finishMeal();
  },

  // Moves what it holds with it.
  carryMeal() {
    const meal = this.meal;
    if (!meal?.food.present) return;
    const { food } = meal;
    const hold = this.toWorld(this.holdAt.x, this.holdAt.y, this.holdAt.z);
    if (meal.stage === 'draw') {
      food.position.lerpVectors(meal.from, hold, smooth(0, 0.45, meal.clock));
      this.toLocal(food.position, this.strikeAt);
      this.want.reach = 1 - smooth(0, 0.45, meal.clock);
    } else food.position.copy(hold);
    // Held head first toward the beak.
    food.group.quaternion.setFromEuler(squidScratch.euler.set(-this.pitch, this.yaw + Math.PI, 0, 'YXZ'));
  },

  dropLeftovers(food) {
    const push = () => new THREE.Vector3((Math.random() - 0.5) * 0.8, -0.2, (Math.random() - 0.5) * 0.8);
    if (food.kind === 'fish' && Math.random() < 0.65) {
      const tail = food.moving[0]?.part.userData.off ? null : food.moving[0]?.part;
      if (tail && Math.random() < 0.5) this.things.addScrap(tail, { push: push() });
      else {
        const head = squidFishHead();
        head.position.copy(food.position);
        head.rotation.y = this.yaw;
        this.scene.add(head);
        this.things.addScrap(head, { push: push() });
      }
      this.note(`Lets a bit of the ${food.spec.name} fall`, SQUID_HUNT_WHY.leftovers, 3);
    } else if (food.kind === 'crab') {
      const loose = (food.body.userData.parts ?? []).filter((part) => !part.userData.off).sort(() => Math.random() - 0.5).slice(0, 4);
      for (const part of [...loose, food.body.children[0]]) if (part && !part.userData.off) this.things.addScrap(part, { push: push() });
      this.note('Drops the crab\'s shell and legs', SQUID_HUNT_WHY.leftovers, 3);
    } else {
      const from = food.position.clone();
      for (let piece = 0; piece < 6; piece++) {
        const to = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, -1 - Math.random(), (Math.random() - 0.5) * 1.4));
        this.things.morsels.add(from, (into) => into.copy(to), '#e9b9a8', 0.05, 2.5 + Math.random());
      }
    }
  },

  finishMeal() {
    const { food } = this.meal;
    this.hunger = Math.max(0, this.hunger - food.spec.meal * 1.15);
    if (!food.alive) this.memory.deadFood = Math.min(1, this.memory.deadFood + 0.18);
    if (food.atSpot) this.memory.lamp = Math.min(1, this.memory.lamp + this.traits.learning * (1 - this.memory.lamp));
    this.note(`Has finished the ${food.spec.name}`, 'Reef squid eat several small meals, most of them at dusk (the timing is a guess).', 3);
    food.dispose();
    this.meal = null;
    this.noHunt = 5 + Math.random() * 7;
  },

  noticeFood(food) {
    if (this.fighting || this.alarmed || this.meal) return;
    if (this.hunger <= 0.16) {
      if (food) this.note(`Sees the ${food.spec.name}, but it is full`, 'A fed squid lets food swim by.', 4);
      return;
    }
    this.keen = this.cast.clock + 20;
    this.noHunt = 0;
    this.foodIn = Math.min(this.foodIn, 0.15 + Math.random() * 0.6);
  },

  holdsFood(food) { return this.meal?.food === food; },

  dropFood() {
    const food = this.meal?.food;
    this.meal = null;
    if (!food) return;
    if (food.present) {
      food.group.scale.setScalar(1);
      food.group.rotation.set(0, this.yaw, 0);
      this.things.letGo(food);
    }
    this.noHunt = 4;
  },
});

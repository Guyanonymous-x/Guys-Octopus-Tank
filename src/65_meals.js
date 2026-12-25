// Hunting and eating: how the octopus catches each kind of food and what it then
// does with it. These are added to Octopus (see 60_octopus.js).

// The stages of a meal, by food, and by whether it was alive when caught.
const MEALS = {
  clam: { live: ['gather', 'pull', 'gape', 'scoop', 'discard'], dead: ['gather', 'scoop', 'discard'] },
  crab: { live: ['gather', 'bite', 'legs', 'shell', 'discard'], dead: ['feel', 'legs', 'shell', 'discard'] },
  shrimp: { live: ['bite', 'pass', 'eat'], dead: ['feel', 'pass', 'eat'] },
  fish: { live: ['bite', 'pass', 'eat'], dead: ['feel', 'pass', 'eat'] },
};
// Seconds for each stage (`pass` and `eat` go by the arm and the food instead).
const STAGE_SECONDS = { gather: 1.6, pull: 7, drill: 9, gape: 2.4, scoop: 7, bite: 3, legs: 10, shell: 5, discard: 2, feel: 1.8 };
// How often pulling alone opens a clam. The app's own choice, not a measured figure.
const PULL_WINS = 0.35;
// A clam or a crab is worked on in front of the body, where you can see it.
const WORKED_IN_FRONT = new Set(['clam', 'crab']);
const BENCH_REACH = 3.6;
// Drilling is done with the mouth, under the middle of the arms. It raises its
// body this much higher so the clam can still be seen there.
const DRILL_RAISE = 1.15;

Object.assign(Octopus.prototype, {
  // ---- hunting ----

  // Jumps onto prey with arms and web spread over it.
  pounceAt(food) {
    this.prey = food;
    this.mode = 'pounce';
    this.gait = 'crawl';
    this.arrived = false;
    this.pounceClock = 0;
    this.goal.copy(food.position);
    this.armsDo('spread', { situation: 'strike', dive: true });
  },

  // Jets after something that is swimming away.
  chaseAfter(food) {
    this.prey = food;
    this.mode = 'chase';
    this.gait = 'crawl';
    this.arrived = false;
    this.jetClock = 0;
    for (const arm of this.arms) if (!arm.holding) arm.start('trail');
  },

  // A last lunge, arms and web first.
  strikeAt(food) {
    this.prey = food;
    this.mode = 'strike';
    this.strikeClock = 0;
    this.strikeAim.subVectors(food.position, this.position).normalize();
    this.armsDo('strike', { situation: 'strike' });
  },

  // The arms thrown over the prey come back to rest once the hunt is over.
  // Without this they stay spread, and the status line still says "striking".
  endStrike() {
    for (const arm of this.arms) if (arm.situation === 'strike' && !arm.holding) arm.start('rest');
  },

  preyVelocity(out) {
    return out.subVectors(this.prey.position, this.prey.lastPosition).multiplyScalar(60);
  },

  // Jet pulses aimed a little ahead of the prey. Returns how hard it is pulsing.
  moveChase(dt) {
    const motion = this.profile.motion;
    const velocity = this.velocity;
    if (!this.prey?.present) { this.parachute(); return 0; }
    const aim = this.preyVelocity(new THREE.Vector3()).multiplyScalar(0.45).add(this.prey.position).sub(this.position);
    aim.y += 0.4;
    aim.normalize();
    this.jetClock += dt;
    const phase = this.jetClock % (motion.jetPeriod * 0.55);
    const pulse = phase < 0.65 ? Math.sin(Math.PI * phase / 0.65) : 0;
    velocity.addScaledVector(aim, 15 * motion.jetStrength * pulse * dt);
    // It turns its funnel to steer, so drift away from the prey dies quickly.
    const drift = velocity.clone().addScaledVector(aim, -velocity.dot(aim));
    velocity.addScaledVector(drift, -ease(2.5, dt));
    velocity.multiplyScalar(Math.exp(-0.7 * dt));
    if (velocity.length() > 4.6) velocity.setLength(4.6);
    if (velocity.lengthSq() > 0.3) this.travel.copy(velocity).normalize();
    this.trail.copy(this.travel).negate();
    return pulse;
  },

  moveStrike(dt) {
    const velocity = this.velocity;
    if (!this.prey?.present) { this.parachute(); return 0; }
    this.strikeClock += dt;
    const over = this.preyVelocity(new THREE.Vector3()).multiplyScalar(0.25).add(this.prey.position).sub(this.position);
    this.strikeAim.lerp(over.clone().normalize(), ease(6, dt)).normalize();
    velocity.addScaledVector(over, 7 * dt);
    velocity.multiplyScalar(Math.exp(-2.4 * dt));
    if (velocity.length() > 5) velocity.setLength(5);
    return Math.max(0, Math.sin(Math.PI * this.strikeClock / 0.6));
  },

  // Is the prey within the body or an arm?
  hasReached(food) {
    if (food.position.distanceTo(this.position) < 2) return true;
    return this.arms.some((arm) => arm.nodes.some((node, joint) => joint > 7 && node.distanceTo(food.position) < food.radius + 0.3));
  },

  // ---- catching ----

  catchFood(food) {
    if (this.meal || !food.present) return false;
    const [arm] = this.nearestArms(food.position, 1);
    if (!arm) return false;
    let closest = arm.segments;
    for (let joint = 8; joint <= arm.segments; joint++) {
      if (arm.nodes[joint].distanceToSquared(food.position) < arm.nodes[closest].distanceToSquared(food.position)) closest = joint;
    }
    const along = clamp(closest / arm.segments, 0.3, 0.8);
    const stages = [...MEALS[food.kind][food.alive ? 'live' : 'dead']];
    food.held = true;
    if (food.atSpot) { // food that came after the lamp: it learns from it
      food.atSpot = false;
      this.memory.spot = Math.min(1, this.memory.spot + this.profile.learning.gain);
    }
    this.meal = {
      food, arm, along, start: along, stages, at: 0, stage: stages[0], clock: 0, done: 0, helpers: [],
      pullOpens: Math.random() < PULL_WINS,
    };
    this.prey = null;
    this.excitement = 0;
    if (['chase', 'strike', 'swim', 'hover'].includes(this.mode)) this.parachute(); // down to eat
    else if (this.mode === 'crawl' || this.mode === 'pounce') this.mode = 'settle';
    arm.start('hold', { situation: 'carry' });
    this.enterStage();
    return true;
  },

  takeHelpers(count, point) {
    for (const arm of this.nearestArms(point, count)) {
      arm.start('grip', { situation: 'carry' });
      this.meal.helpers.push(arm);
    }
  },

  releaseHelpers() {
    for (const arm of this.meal.helpers) if (arm.holding) arm.start('rest');
    this.meal.helpers = [];
  },

  enterStage() {
    const meal = this.meal;
    const { food, arm, stage } = meal;
    if (stage === 'pass') {
      this.releaseHelpers();
      arm.start('hold', { situation: 'toMouth' });
    } else if (WORKED_IN_FRONT.has(food.kind)) {
      if (arm.activity !== 'grip') arm.start('grip', { situation: 'carry' });
      if (!meal.helpers.length && stage !== 'discard') this.takeHelpers(1, this.benchSpot(new THREE.Vector3()));
    }
    if (stage === 'drill') {
      meal.drilled = true;
      const hole = food.body.userData.hole;
      hole.visible = true;
      hole.scale.setScalar(0.15);
    }
    if (stage === 'gape') food.alive = false;
    if (stage === 'discard') this.discardShell();
  },

  nextStage() {
    const meal = this.meal;
    meal.at++;
    meal.clock = 0;
    if (meal.at >= meal.stages.length) { this.finishMeal(); return; }
    meal.stage = meal.stages[meal.at];
    this.enterStage();
  },

  finishMeal() {
    const { food, arm } = this.meal;
    this.hunger = Math.max(0, this.hunger - food.spec.meal);
    this.lastMeal = food;
    this.releaseHelpers();
    arm.start('rest');
    this.meal = null;
    this.endStrike();
    food.dispose();
  },

  dropMeal() {
    if (!this.meal) return;
    // Once the empty shell is down there is nothing left to take away.
    if (this.meal.stage === 'discard') { this.finishMeal(); return; }
    this.meal.food.held = false;
    this.meal.food.struggle = 0;
    this.releaseHelpers();
    this.meal.arm.start('rest');
    this.meal = null;
    this.endStrike();
  },

  // ---- eating ----

  updateMeal(dt) {
    const meal = this.meal;
    if (!meal) return;
    if (!meal.food.present || !meal.arm.holding) { this.dropMeal(); return; }
    if (WORKED_IN_FRONT.has(meal.food.kind)) this.workInFront(dt);
    else this.handToMouth(dt);
  },

  // A shrimp or a fish goes along the suckers of one arm to the mouth.
  handToMouth(dt) {
    const meal = this.meal;
    const { food, arm, stage } = meal;
    meal.clock += dt;
    const mouth = this.mouth(new THREE.Vector3());
    arm.aim.copy(mouth).addScaledVector(this.radial(arm.angle, new THREE.Vector3()), 1.7);
    arm.aim.y -= 0.5;

    const biting = food.kind === 'shrimp' ? 1.2 : STAGE_SECONDS.bite;
    food.struggle = stage === 'bite' ? 1 - smooth(0, biting, meal.clock) : 0;
    if (stage === 'bite' && meal.clock > biting) { food.alive = false; this.nextStage(); return; }
    if (stage === 'feel' && meal.clock > STAGE_SECONDS.feel) { this.nextStage(); return; }
    if (stage === 'pass') {
      meal.along -= dt * this.speedFor('toMouth') * meal.start / 5;
      if (meal.along <= 0.04) { this.nextStage(); return; }
    }
    if (stage === 'eat') {
      meal.done = meal.clock / food.spec.eatSeconds;
      if (meal.done >= 1) { this.finishMeal(); return; }
    }

    // On the way in, it lifts itself and draws the front of the web back, so
    // the food can still be seen.
    meal.atMouth = meal.stage === 'pass' || meal.stage === 'eat';
    meal.offering = meal.stage !== 'eat';

    // Where the food sits: against the suckers, or at the mouth (a little
    // forward and low, or the head would hide it).
    const spot = new THREE.Vector3();
    if (meal.stage === 'eat') {
      spot.copy(mouth).addScaledVector(this.forward(new THREE.Vector3()), 0.45);
      spot.y -= 0.25;
    } else {
      const scaled = clamp(meal.along, 0, 1) * arm.segments;
      const joint = Math.min(arm.segments - 1, Math.floor(scaled));
      spot.lerpVectors(arm.nodes[joint], arm.nodes[joint + 1], scaled - joint)
        .addScaledVector(arm.orals[joint], arm.radiusAt(meal.along) + food.radius * 0.3);
      spot.lerp(mouth, smooth(0.22, 0.04, meal.along));
    }
    spot.y = Math.max(spot.y, this.world.floorHeight(spot.x, spot.z) + 0.12);
    food.position.lerp(spot, ease(9, dt));
    food.group.scale.setScalar(1 - 0.85 * smooth(0.1, 1, meal.done));
  },

  forward(out) {
    this.radial(0, out);
    out.y = 0;
    return out.normalize();
  },

  // Where a clam or crab is held: on open sand just in front, turning aside
  // if a rock is in the way. It keeps the same place for the whole meal.
  benchSpot(out) {
    const forward = this.forward(new THREE.Vector3());
    const place = (turn) => {
      out.copy(forward).applyAxisAngle(AXIS_UP, turn).multiplyScalar(BENCH_REACH).add(this.position);
      out.x = clamp(out.x, -TANK.width / 2 + 1, TANK.width / 2 - 1);
      out.z = clamp(out.z, -TANK.depth / 2 + 1, TANK.depth / 2 - 0.8);
      return this.world.surfaceHeight(out.x, out.z) - this.world.floorHeight(out.x, out.z);
    };
    const meal = this.meal;
    const turn = meal?.turn ?? [0, 0.6, -0.6, 1.2, -1.2].find((angle) => place(angle) < 0.3) ?? 0;
    if (meal && this.mode === 'settle') meal.turn = turn;
    place(turn);
    out.y = this.world.surfaceHeight(out.x, out.z) + 0.3;
    return out;
  },

  // Small pieces of meat travelling back to the mouth, one every so often.
  carryBits(dt, from, color, every) {
    const meal = this.meal;
    meal.nextBit = (meal.nextBit ?? 0) - dt;
    if (meal.nextBit > 0) return;
    meal.nextBit = every;
    this.things.morsels.add(from.clone().setY(from.y + 0.2), (out) => this.mouth(out), color, 0.1);
  },

  // A clam or a crab: two arms hold it and take it apart.
  workInFront(dt) {
    const meal = this.meal;
    const { food, arm, stage } = meal;
    if (this.mode === 'settle') meal.clock += dt; // it starts once it has landed
    const clock = meal.clock;
    const seconds = STAGE_SECONDS[stage];
    const part = clamp(clock / seconds, 0, 1);

    const spot = this.benchSpot(new THREE.Vector3());
    const forward = this.forward(new THREE.Vector3());
    const side = new THREE.Vector3(forward.z, 0, -forward.x);
    const place = spot.clone();
    const facing = Math.atan2(forward.x, forward.z);
    food.group.rotation.y += Math.atan2(Math.sin(facing - food.group.rotation.y), Math.cos(facing - food.group.rotation.y)) * ease(4, dt);

    // To drill, and to put its saliva in, the clam goes under the body against
    // the mouth, with the hole (in the top half) turned up toward it.
    meal.atMouth = stage === 'drill' || (stage === 'gape' && meal.drilled && clock < 1.3);
    if (meal.atMouth) {
      this.mouth(place);
      place.addScaledVector(forward, 0.2);
      place.y = Math.max(place.y - 0.3, this.world.floorHeight(place.x, place.z) + 0.3);
    }

    const holders = [arm, ...meal.helpers];
    const sideOf = (limb) => (Math.sin(limb.angle) >= 0 ? 1 : -1);
    const targets = holders.map((limb) => (meal.atMouth ? place : spot).clone().addScaledVector(side, sideOf(limb) * 0.8));
    if (meal.atMouth) for (const target of targets) target.y -= 0.2;

    if (stage === 'pull') {
      // Tug, strain, let off, tug again.
      const beat = (clock % 1.75) / 1.75;
      const tug = smooth(0.1, 0.45, beat) * (1 - smooth(0.6, 0.9, beat));
      const winning = meal.pullOpens && clock > seconds - 1.2;
      food.setGap(winning ? lerp(0.08, 0.6, smooth(seconds - 1.2, seconds, clock)) : 0.11 * tug);
      holders.forEach((limb, order) => { // one on the top half, the other under the bottom half
        targets[order].addScaledVector(side, sideOf(limb) * 0.35 * tug);
        targets[order].y += order === 0 ? 0.12 + 0.45 * tug : -0.15;
      });
      this.velocity.addScaledVector(forward, -1.5 * tug * dt); // its body braces
    } else if (stage === 'drill') {
      const hole = food.body.userData.hole;
      hole.scale.setScalar(0.15 + 0.85 * part);
      place.x += Math.sin(clock * 40) * 0.012;
      meal.dust = (meal.dust ?? 0) - dt;
      if (meal.dust <= 0 && part < 0.95) {
        meal.dust = 0.45;
        const from = hole.getWorldPosition(new THREE.Vector3());
        // Chips of shell fall away to the sides.
        const end = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, -0.45, (Math.random() - 0.5) * 2));
        this.things.morsels.add(from, (out) => out.copy(end), '#f1e6cc', 0.07, 0.9);
      }
    } else if (stage === 'gape') {
      food.setGap(lerp(0.1, 0.9, smooth(0.2, 1.6, clock)));
    } else if (stage === 'bite') {
      food.struggle = 1 - part;
      place.x += Math.sin(clock * 31) * 0.05 * food.struggle;
    } else if (stage === 'feel') {
      targets[0].set(spot.x + Math.sin(clock * 4) * 0.4, spot.y + 0.35, spot.z + Math.cos(clock * 4) * 0.4);
    } else if (stage === 'scoop') {
      // One arm tip dips in and out.
      targets[0].copy(spot).y += 0.1 + 0.55 * Math.abs(Math.sin(clock * 2.6));
      food.body.userData.meat.scale.set(1.3, 0.3, 1).multiplyScalar(1 - 0.92 * part);
      this.carryBits(dt, spot, '#e79a8e', 0.75);
    } else if (stage === 'legs') {
      this.pullLegs(dt, holders, targets, side, sideOf);
    } else if (stage === 'shell') {
      food.body.rotation.z += (Math.PI - food.body.rotation.z) * ease(4, dt); // turned over
      targets[0].copy(spot).y += 0.15 + 0.35 * Math.abs(Math.sin(clock * 2.2));
      this.carryBits(dt, spot, '#f3b184', 0.6);
    }

    holders.forEach((limb, order) => {
      // The end of the arm lies out to the side, so it does not cover the food.
      limb.tipAway.copy(side).multiplyScalar(sideOf(limb)).addScaledVector(forward, -0.15);
      limb.tipAway.y = -0.25;
      limb.tipAway.normalize();
      limb.aim.copy(targets[order]);
      limb.gripIndex = clamp(Math.round(limb.nodes[0].distanceTo(targets[order]) * 1.2 / limb.segment), 5, limb.segments - 7);
    });
    if (stage !== 'discard') food.position.lerp(place, ease(5, dt));

    if (stage === 'legs') {
      if (!meal.pulling && food.body.userData.parts.every((limb) => limb.userData.off)) this.nextStage();
    } else if (clock > seconds) {
      if (stage === 'pull' && !meal.pullOpens) meal.stages.splice(meal.at + 1, 0, 'drill');
      this.nextStage();
    }
  },

  // A crab's legs and claws come off one at a time, and the empty ones are dropped.
  pullLegs(dt, holders, targets, side, sideOf) {
    const meal = this.meal;
    const { food } = meal;
    const parts = food.body.userData.parts;
    meal.pulling ??= parts.find((limb) => !limb.userData.off) ?? null;
    if (!meal.pulling) return;
    meal.pullClock = (meal.pullClock ?? 0) + dt;
    food.group.updateMatrixWorld(true);
    const at = meal.pulling.getWorldPosition(new THREE.Vector3());
    const outward = Math.sign(at.clone().sub(food.position).dot(side)) || 1;
    const order = Math.max(0, holders.findIndex((limb) => sideOf(limb) === outward));
    const each = STAGE_SECONDS.legs / parts.length;
    targets[order].copy(at).addScaledVector(side, outward * 0.5 * smooth(0.4, 1, meal.pullClock / each));
    targets[order].y += 0.1;
    if (meal.pullClock < each) return;
    this.things.morsels.add(at, (out) => this.mouth(out), '#f3b184', 0.09, 0.7);
    const push = side.clone().multiplyScalar(outward * (1 + Math.random() * 1.4));
    push.y = 0.8;
    this.things.addScrap(meal.pulling, { lift: 0.12, push });
    meal.pulling = null;
    meal.pullClock = 0;
  },

  // What is left goes down on the sand.
  discardShell() {
    const { food } = this.meal;
    this.releaseHelpers();
    const forward = this.forward(new THREE.Vector3());
    const push = () => forward.clone().multiplyScalar(1.2)
      .add(new THREE.Vector3((Math.random() - 0.5) * 3, 1.2, (Math.random() - 0.5) * 3));
    food.group.updateMatrixWorld(true);
    if (food.kind === 'clam') {
      const { lid, lower, meat } = food.body.userData;
      meat.visible = false;
      this.things.addScrap(lower, { lift: 0.25, push: push() });
      this.things.addScrap(lid, { lift: 0.27, flip: Math.PI, push: push() });
    } else {
      this.things.addScrap(food.body, { lift: 0.22, flip: Math.PI, push: push() });
    }
  },

  // What the status panel says, and which note goes under it.
  mealWords() {
    const { food, stage, drilled } = this.meal;
    const name = food.label;
    const words = {
      gather: [`Gathering the ${name} in its arms`, 'gather'],
      pull: ['Pulling the two halves of the clam apart', 'pull'],
      drill: ['The shell holds, so it presses the clam to its mouth and drills a tiny hole', 'drill'],
      gape: drilled ? ['Its saliva weakens the clam and the shell opens', 'gape'] : ['The shell gives way to its pull', 'pull'],
      scoop: ['Cleaning the meat out of the shell', 'scoop'],
      bite: [`Biting the ${name}`, 'subdue'],
      legs: ['Taking the crab apart, a leg at a time', 'legs'],
      shell: ['Opening the body shell and eating the meat', 'shell'],
      discard: [food.kind === 'clam' ? 'Dropping the empty shells' : 'Dropping the empty crab shell', 'discard'],
      feel: [`Feeling the ${name} over`, 'feel'],
      pass: [`Passing the ${name} to its mouth`, 'pass'],
      eat: [`Eating the ${name}`, 'eat'],
    };
    return words[stage];
  },
});

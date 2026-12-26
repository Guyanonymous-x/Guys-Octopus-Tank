// More things it does, added to BEHAVIOURS (see 70_brain.js): handling things,
// and pulling floating things down. Arms take hold with Octopus.grasp, move the
// thing with holdAt and drop it with ungrasp; anything that interrupts calls the
// behaviour's `stop`, so nothing is ever left stuck in mid-water.
Object.assign(WHY, {
  newThing: 'Real octopuses first bring a new thing to the mouth, to see if it might be food.',
  taste: 'Real octopus suckers have chemical sensors, so it tastes what it touches.',
  through: 'In this app it reaches into hollow things and out the other side.',
  turn: 'In this app it turns a thing over to get its suckers on every side.',
  heavy: 'In this app anything wider than it can hold stays on the sand.',
  tug: 'Real two-spot octopuses, in a study, let a floating cap go and grabbed it again over and over, which was counted as play.',
});

const flatGap = (from, to) => Math.hypot(from.x - to.x, from.z - to.z);

// A spot on the sand beside a thing, on the side the octopus is on.
function standBeside(world, octopus, entry, extra) {
  const out = octopus.position.clone().sub(entry.center).setY(0);
  if (out.lengthSq() < 0.01) out.set(0, 0, 1);
  const spot = entry.center.clone().addScaledVector(out.normalize(), widthOf(entry) + extra);
  spot.x = clamp(spot.x, -TANK.width / 2 + 2.6, TANK.width / 2 - 2.6);
  spot.z = clamp(spot.z, -TANK.depth / 2 + 2.6, TANK.depth / 2 - 2.6);
  spot.y = world.floorHeight(spot.x, spot.z);
  return spot;
}

// Where it holds a thing out in front of itself, `height` above its own middle.
function inFront(octopus, entry, height, reach = 1.5) {
  const out = octopus.forward(new THREE.Vector3()).multiplyScalar(reach + widthOf(entry) * 0.6).add(octopus.position);
  out.y += height;
  return out;
}

// In front of it with clear water underneath, however tall the thing is.
function liftedSpot(world, octopus, entry) {
  const spot = inFront(octopus, entry, 0);
  spot.y = world.floorHeight(spot.x, spot.z) + tallOf(entry) + 1.3;
  return spot;
}

// Walks or jets toward a spot; keeps going if something stopped it on the way.
function goTo(brain, spot, gait = 'crawl') {
  const octopus = brain.octopus;
  if (octopus.mode === 'swim' || octopus.mode === 'land' || octopus.mode === 'pounce') return;
  if (flatGap(spot, octopus.position) > 13 && gait !== 'carry') octopus.swimTo(spot);
  else if (octopus.mode !== 'crawl') octopus.crawlTo(spot, gait);
}

// Is this something it can pick up and handle?
function canLift(entry, octopus) {
  const thing = entry.thing;
  return !!thing && !thing.dragged && !thing.falling && !(thing.box && !thing.box.open)
    && thing.size3 <= octopus.profile.carry.maxRadius;
}

Object.assign(BEHAVIOURS, {
  // Run its arms over a thing, take hold, lift it, turn it over and pull it
  // under its body; the whole time each step is named in the status line.
  handle: {
    start(brain, entry) {
      const octopus = brain.octopus;
      brain.plan = { entry, stage: 'go', clock: 0, next: 0 };
      brain.left = 60;
      entry.thing.handledAt = octopus.time;
      octopus.focus.copy(entry.center);
      goTo(brain, standBeside(brain.world, octopus, entry, 1.6));
      brain.say(`Going over to ${entry.name}`);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const entry = plan.entry;
      const thing = entry.thing;
      const name = entry.name;
      brain.left -= dt;
      if (brain.lost(entry)) return true;
      if (brain.left <= 0) return true;
      const step = (stage) => { plan.stage = stage; plan.clock = 0; };
      plan.clock += dt;
      const big = thing.size3 > octopus.profile.carry.maxRadius;

      if (plan.stage === 'go') {
        octopus.focus.copy(entry.center);
        if (flatGap(entry.center, octopus.position) < widthOf(entry) + 2.8 && octopus.mode !== 'land' && !thing.falling) {
          octopus.settle();
          step('sweep');
        } else if (!thing.falling) goTo(brain, standBeside(brain.world, octopus, entry, 1.6));
        return false;
      }

      // Free arms keep running over it (and through it, if it is hollow).
      plan.next -= dt;
      if (plan.next <= 0 && plan.stage !== 'down') {
        plan.next = 0.7;
        const hollow = !!thing.toy?.hollow;
        const busy = octopus.arms.filter((arm) => arm.activity === 'rub').length;
        const arm = octopus.nearestArms(entry.center, 6).find((limb) => limb.activity !== 'rub');
        if (arm && busy < (plan.stage === 'sweep' ? 4 : 2)) {
          arm.start('rub', { rock: entry, duration: 2.5 + Math.random() * 2, situation: 'playing' });
          if (hollow) arm.through = entry;
        }
      }

      if (plan.stage === 'sweep') {
        octopus.focus.copy(entry.center);
        brain.say(thing.toy?.hollow ? `Running its arms through ${name}` : `Running its arms all over ${name}`,
          thing.toy?.hollow ? WHY.through : thing.note || WHY.newThing);
        if (plan.clock > 4.5) {
          octopus.grasp(entry, 3);
          plan.home = entry.center.clone();
          step(big ? 'drag' : 'grip');
        }
        return false;
      }

      // From here on its arms have hold of it, and it faces you so you can see.
      octopus.focus.copy(brain.viewer);
      octopus.faceOn = true;
      if (!octopus.grasped) return true;
      if (plan.stage === 'drag') {
        const tug = Math.sin(plan.clock * 2.2);
        const out = plan.home.clone().addScaledVector(octopus.forward(new THREE.Vector3()), tug * 0.6);
        octopus.holdAt(out, dt, 2);
        brain.say(`Tugging at ${name}: it is too big to lift`, WHY.heavy);
        if (plan.clock > 4) return true;
      } else if (plan.stage === 'grip') {
        brain.say(`Gripping ${name} with its suckers`, WHY.taste);
        if (plan.clock > 1.8) step('lift');
      } else if (plan.stage === 'lift') {
        octopus.holdAt(liftedSpot(brain.world, octopus, entry), dt, 2.5);
        brain.say(`Lifting ${name} off the sand`);
        if (plan.clock > 2.4) step('turn');
      } else if (plan.stage === 'turn') {
        octopus.holdAt(liftedSpot(brain.world, octopus, entry), dt, 4);
        const forward = octopus.forward(new THREE.Vector3());
        thing.tumble.setFromAxisAngle(new THREE.Vector3(forward.z, 0, -forward.x), smooth(0, 3.4, plan.clock) * TAU);
        brain.say(`Turning ${name} over`, WHY.turn);
        if (plan.clock > 3.6) step('under');
      } else if (plan.stage === 'under') {
        // Under the middle of the arms, where the mouth is. It stands tall and
        // draws back the front of its web so you can still see the thing.
        octopus.openFront = 1;
        octopus.raise = clamp(tallOf(entry) * 2 - 0.2, 0.7, 2.3);
        const spot = octopus.mouth(new THREE.Vector3()).addScaledVector(octopus.forward(new THREE.Vector3()), 0.35);
        spot.y -= tallOf(entry);
        octopus.holdAt(spot, dt, 3);
        brain.say(`Pulling ${name} under its body to taste it`, plan.clock < 2.4 ? WHY.newThing : WHY.taste);
        if (plan.clock > 4.5) { octopus.raise = 0; octopus.openFront = 0; step('down'); }
      } else if (plan.stage === 'down') {
        const spot = inFront(octopus, entry, 0, 1.2);
        spot.y = brain.world.surfaceHeight(spot.x, spot.z) + tallOf(entry) * 0.92;
        octopus.holdAt(spot, dt, 3);
        brain.say(`Setting ${name} down again`);
        if (plan.clock > 1.8) {
          octopus.ungrasp();
          entry.novelty = Math.max(0, entry.novelty - 0.45);
          return true;
        }
      }
      return false;
    },
    stop(brain) { brain.octopus.ungrasp(); brain.octopus.stopRubbing(); },
  },

  // Up to a floating or hanging thing, pull it down, move it about, let go and
  // watch it pop up; then again.
  tug: {
    start(brain, entry) {
      const octopus = brain.octopus;
      brain.plan = { entry, stage: 'go', clock: 0, round: 0, wanted: 2 + Math.floor(Math.random() * 2), side: null };
      brain.left = 80;
      entry.thing.handledAt = octopus.time;
      brain.say(`Going up to ${entry.name}`, WHY.tug);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const entry = plan.entry;
      const thing = entry.thing;
      const name = entry.name;
      brain.left -= dt;
      plan.clock += dt;
      if (brain.lost(entry) || brain.left <= 0) return true;
      const step = (stage) => { plan.stage = stage; plan.clock = 0; };
      const sand = brain.world.surfaceHeight(octopus.position.x, octopus.position.z);
      octopus.focus.copy(entry.center);

      if (plan.stage === 'go') {
        plan.side ??= new THREE.Vector3(octopus.position.x - entry.center.x, 0, octopus.position.z - entry.center.z + 0.01).normalize();
        const spot = entry.center.clone().addScaledVector(plan.side, 1.6);
        spot.y = clamp(entry.center.y - 1.8, sand + 1.2, TANK.height - 2.3);
        octopus.hoverAt(spot);
        brain.say(`Going up to ${name}`, WHY.tug);
        if (octopus.position.distanceTo(entry.center) < 3.6 || (plan.clock > 9 && octopus.position.distanceTo(entry.center) < 6)) {
          octopus.grasp(entry, 3);
          step('grab');
        } else if (plan.clock > 14) return true;
        return false;
      }
      if (plan.stage !== 'watch' && !octopus.grasped) return true;

      if (plan.stage === 'grab') {
        brain.say(`Catching hold of ${name}`, WHY.taste);
        if (plan.clock > 1.4) {
          step('pull');
          // The arms not holding it spread out, or they bunch over its face.
          for (const arm of octopus.arms) if (!octopus.grasped.arms.includes(arm)) arm.start('spread', { situation: 'carry' });
        }
      } else if (plan.stage === 'pull') {
        const floor = brain.world.floorHeight(octopus.position.x, octopus.position.z);
        // Down gently with the thing held up and out, so its arms do not stream up over its face.
        plan.from ??= octopus.position.y;
        octopus.hoverAt(new THREE.Vector3(octopus.position.x, Math.max(floor + 1.3, plan.from - plan.clock * 1.1), octopus.position.z));
        const spot = inFront(octopus, entry, 1.4, 1.9);
        octopus.holdAt(spot, dt, 5);
        brain.say(`Pulling ${name} down`, WHY.tug);
        if ((octopus.position.y - sand < 2.2 && entry.center.y - sand < 4) || plan.clock > 9) {
          octopus.settle();
          for (const arm of octopus.arms) if (!octopus.grasped.arms.includes(arm)) arm.start('rest');
          step('drag');
          const turn = Math.random() * TAU;
          plan.to = new THREE.Vector3(clamp(octopus.position.x + Math.sin(turn) * 4, 6 - TANK.width / 2, TANK.width / 2 - 6), 0,
            clamp(octopus.position.z + Math.cos(turn) * 4, 5 - TANK.depth / 2, TANK.depth / 2 - 5));
          plan.to.y = brain.world.floorHeight(plan.to.x, plan.to.z);
        }
      } else if (plan.stage === 'drag') {
        octopus.focus.copy(brain.viewer);
        if (octopus.mode === 'settle' && flatGap(plan.to, octopus.position) > 1.4) octopus.crawlTo(plan.to, 'playing');
        const spot = inFront(octopus, entry, -0.1 + Math.sin(plan.clock * 2.6) * 0.5, 1);
        octopus.holdAt(spot, dt, 5);
        brain.say(`Moving ${name} about down on the sand`, thing.note || WHY.tug);
        if (plan.clock > 5) {
          octopus.settle();
          octopus.ungrasp();
          step('watch');
        }
      } else if (plan.stage === 'watch') {
        brain.say(`Letting ${name} go and watching it pop back up`, WHY.tug);
        if (plan.clock > 0.6 && plan.clock < 2 && Math.random() < dt * 1.5) octopus.reachFor(entry.center.clone(), 0.4, 'playing');
        if (entry.center.y >= thing.home.y - 0.9 || plan.clock > 8) {
          if (plan.clock < 2) return false; // a moment to see it arrive
          plan.round++;
          plan.from = undefined;
          if (plan.round >= plan.wanted) {
            entry.novelty = Math.max(0, entry.novelty - 0.3);
            return true;
          }
          plan.side = null;
          step('go');
        }
      }
      return false;
    },
    stop(brain) {
      brain.octopus.ungrasp();
      if (brain.octopus.mode === 'hover') brain.octopus.parachute();
    },
  },
});

Object.assign(Brain.prototype, {
  // The thing it was busy with has been taken out or picked up by you.
  lost(entry) {
    const gone = !this.world.rocks.includes(entry);
    const holder = entry.thing?.holder;
    const taken = !!holder && holder !== this.octopus;   // another octopus has it
    if (!gone && !entry.thing?.dragged && !taken) return false;
    this.say(gone ? `${entry.name[0].toUpperCase()}${entry.name.slice(1)} is gone`
      : taken ? `Another has ${entry.name}` : `You took ${entry.name} away from it`);
    return true;
  },

  // Is a thing worth picking up just now?
  wantsToHandle(entry) {
    return canLift(entry, this.octopus) && entry.novelty > 0.25 && !this.inWall(entry)
      && this.octopus.time - (entry.thing.handledAt ?? -99) > 25;
  },

  // Squirting or pulling down? Each floating thing gets pulled down the first
  // time, except the pill bottle, which is squirted first as in the real case.
  chooseTug(entry) {
    const thing = entry.thing;
    if (thing.size3 > this.octopus.profile.carry.maxRadius) return false;
    const first = thing.played === undefined;
    thing.played = (thing.played ?? 0) + 1;
    if (first) return thing.toy?.id !== 'pill';
    return thing.played === 2 || Math.random() < 0.5;
  },

  // The "Play with a toy" button: the newest floating thing, else the newest it can lift.
  playNow() {
    this.order = 'roam';
    this.noHunt = 20;
    if (this.octopus.meal) { this.note = 'It will play when it has finished eating.'; this.noteLeft = 5; return; }
    this.leave();
    this.current = null;
    this.octopus.armsDoIdle();
    const things = this.world.rocks.filter((entry) => entry.thing && !entry.thing.dragged && !(entry.thing.box && !entry.thing.box.open));
    const floating = things.filter((entry) => entry.thing.buoyancy !== 'sink');
    const loose = things.filter((entry) => entry.thing.buoyancy === 'sink' && canLift(entry, this.octopus));
    const list = floating.length ? floating : loose;
    if (!list.length) {
      this.begin('rest');
      this.say('Nothing to play with yet', 'Drop in a toy or add a model, then press this again.');
      return;
    }
    const entry = list.length > 1 && Math.random() < 0.35 ? pickFrom(list) : list[list.length - 1];
    this.begin(entry.thing.buoyancy === 'sink' ? 'handle' : 'play', entry);
  },
});

Object.assign(Octopus.prototype, {
  stopRubbing() {
    for (const arm of this.arms) if (arm.activity === 'rub') arm.start('rest');
  },
});

// ---- the mimic octopus's two poses (only a kind that lists 'mimic' uses them) ----
Object.assign(WHY, {
  flatfish: 'Real mimic octopuses have been seen copying flatfish, more often than anything else.',
  lionfish: 'Real mimic octopuses have been seen taking on the look of a lionfish. The pose here is Claude\'s drawing of it.',
});

Object.assign(BEHAVIOURS, {
  mimic: {
    situation: 'playing',
    start(brain) {
      const octopus = brain.octopus;
      const kind = Math.random() < 0.7 ? 'flatfish' : 'lionfish';
      // A flatfish sets off from where it is and glides; a lionfish hangs close by.
      let spot = octopus.position.clone();
      if (kind === 'lionfish') spot = randomSandSpot(brain.world, 3).lerp(octopus.position, 0.75);
      spot.y = brain.world.floorHeight(spot.x, spot.z) + (kind === 'flatfish' ? 0.8 : 3.2);
      brain.plan = { kind, spot, clock: 0, to: null, angle: 0 };
      if (kind === 'flatfish') {
        brain.plan.to = randomSandSpot(brain.world, 4);
        brain.plan.angle = Math.atan2(brain.plan.to.x - spot.x, brain.plan.to.z - spot.z);
      }
      octopus.hoverAt(spot);
      for (const arm of octopus.arms) if (!arm.holding) arm.start(kind === 'flatfish' ? 'trail' : 'spread', { situation: 'playing' });
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      plan.clock += dt;
      if (plan.kind === 'flatfish') {
        // The spot it follows slides over the sand, turning gently toward one far place, then another.
        if (Math.hypot(plan.to.x - plan.spot.x, plan.to.z - plan.spot.z) < 2) plan.to = randomSandSpot(brain.world, 4);
        const aim = Math.atan2(plan.to.x - plan.spot.x, plan.to.z - plan.spot.z);
        const off = Math.atan2(Math.sin(aim - plan.angle), Math.cos(aim - plan.angle));
        plan.angle += clamp(off, -1.2 * dt, 1.2 * dt);
        const way = new THREE.Vector3(Math.sin(plan.angle), 0, Math.cos(plan.angle));
        plan.spot.addScaledVector(way, 1.2 * dt);
        plan.spot.x = clamp(plan.spot.x, -TANK.width / 2 + 2.4, TANK.width / 2 - 2.4);
        plan.spot.z = clamp(plan.spot.z, -TANK.depth / 2 + 2.4, TANK.depth / 2 - 2.4);
        plan.spot.y = brain.world.surfaceHeight(plan.spot.x, plan.spot.z) + 0.8; // rises over rocks
        octopus.travel.copy(way);
        octopus.trail.copy(way).negate();
      }
      octopus.hoverAt(plan.spot);
      octopus.pose = plan.kind;
      octopus.focus.copy(plan.spot);
      if (plan.kind === 'flatfish') {
        octopus.crouch = 0.7;
        brain.say('Gliding flat over the sand with its arms trailing, like a flatfish', WHY.flatfish);
      } else brain.say('Hanging in the water with its arms spread wide, like a lionfish', WHY.lionfish);
      return plan.clock > 11;
    },
    stop(brain) {
      brain.octopus.pose = null;
      for (const arm of brain.octopus.arms) if (!arm.holding) arm.start('rest');
      if (brain.octopus.mode === 'hover') brain.octopus.parachute();
    },
  },
});

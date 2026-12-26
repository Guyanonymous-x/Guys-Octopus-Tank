// Jobs it does with things: carrying, building its den wall, opening puzzles and
// food boxes, and waiting at the feeding spot.
Object.assign(WHY, {
  carry: 'Real veined octopuses (another species) carry coconut shell halves under their bodies. In this app it carries small things about.',
  den: 'Real common octopuses use stones, shells and litter to build their dens.',
  inside: 'In this app it knows there is food in there and works to get it out.',
  jar: 'Real common octopuses learned to pull the plug from a glass jar to get the crab inside, and got quicker with practice (lab study, 1990).',
  practice: 'In this app it remembers what worked, so it is quicker each time.',
  light: 'In this app it learns that the lamp at the feeding spot means food there.',
  unlearnt: 'In this app a signal with no food makes it trust the signal less.',
});

const DEN_AT = { x: -7.4, z: -3.4 };          // in front of the two den rocks
// Where else an octopus makes its den when the first place is taken.
const DEN_PLACES = [DEN_AT, { x: 8, z: -0.8 }, { x: -7, z: 5 }, { x: 9.8, z: 5.2 }, { x: 1, z: -5.8 }, { x: -2.5, z: 6.5 }];
// Each octopus has its own place (`denAt`); a lone one has the first.
const denSpot = (world, octopus = null) => {
  const at = octopus?.denAt ?? DEN_AT;
  return new THREE.Vector3(at.x, world.floorHeight(at.x, at.z), at.z);
};

// Where the wall stones go: an arc round the den, on the side away from its rocks,
// or across the mouth of the hide it dens in (creatures/octopus/30_den.js).
function denSlots(world, den, at = DEN_AT) {
  const centre = at.door ?? at;
  const reach = at.reach ?? den.radius;
  const spread = at.spread ?? 1.75;
  return Array.from({ length: den.stones }, (unused, index) => {
    const angle = (at.face ?? Math.atan2(0.5, 1)) + lerp(-spread, spread, den.stones > 1 ? index / (den.stones - 1) : 0.5);
    const spot = new THREE.Vector3(centre.x + Math.sin(angle) * reach, 0, centre.z + Math.cos(angle) * reach);
    spot.y = world.floorHeight(spot.x, spot.z);
    return spot;
  });
}

// Where a thing is held while being carried: in front and a little under.
function carryPoint(world, octopus, entry, ahead) {
  const spot = octopus.forward(new THREE.Vector3()).multiplyScalar(ahead).add(octopus.position);
  spot.y = world.surfaceHeight(spot.x, spot.z) + tallOf(entry) + 0.3;
  return spot;
}

const aThing = (name) => name.replace(/^the /, '');

// Which way of opening, in words: [wrong tries], [what works].
const PUZZLE_WORDS = {
  unscrew: [['Pulling at the glass: no way in there', 'Tugging the lid straight up: it stays on'], 'Twisting the lid off'],
  latch: [['Pushing on the lid: the bar holds it', 'Pulling at a corner of the box'], 'Sliding the bar back, then lifting the lid'],
  cork: [['Reaching along the tube: no gap', 'Tugging at the closed end: nothing'], 'Working the cork out'],
  lift: [['Pushing down on it: nothing', 'Feeling round the edge'], 'Lifting one edge up'],
  tip: [['Pushing at its side', 'Feeling round the foot of it'], 'Tipping it over'],
  drag: [['Pulling at one end', 'Pushing at the middle'], 'Dragging it back and forth to shake it loose'],
  twist: [['Lifting it: it will not come apart', 'Pulling at one side'], 'Twisting it round and round'],
  pry: [['Pushing at it', 'Pulling at one part'], 'Prying at it with its suckers'],
};

Object.assign(BEHAVIOURS, {
  // Pick a loose thing up and take it somewhere else.
  carry: {
    situation: 'carry',
    start(brain, chosen) {
      const entry = chosen ?? brain.pickCarry();
      if (!entry) {
        brain.begin('rest');
        brain.tell('Nothing loose to carry: scatter some stones or drop in a toy.');
        return;
      }
      const octopus = brain.octopus;
      let spot = randomSandSpot(brain.world);
      for (let attempt = 0; attempt < 10 && spot.distanceTo(entry.center) < 7; attempt++) spot = randomSandSpot(brain.world);
      brain.plan = { entry, spot, stage: 'go', clock: 0 };
      brain.left = 45;
      entry.thing.handledAt = octopus.time;
      brain.say(`Going to fetch ${entry.name}`, WHY.carry);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const entry = plan.entry;
      brain.left -= dt;
      plan.clock += dt;
      if (brain.lost(entry) || brain.left <= 0) return true;
      const step = (stage) => { plan.stage = stage; plan.clock = 0; };
      if (plan.stage === 'go') {
        octopus.focus.copy(entry.center);
        if (flatGap(entry.center, octopus.position) < widthOf(entry) + 2.8 && octopus.mode !== 'land' && !entry.thing.falling) {
          octopus.settle();
          octopus.grasp(entry, 3);
          step('pick');
        } else if (!entry.thing.falling) goTo(brain, standBeside(brain.world, octopus, entry, 1.6));
        return false;
      }
      if (!octopus.grasped) return true;
      const under = () => {
        octopus.openFront = 0.8;
        octopus.raise = clamp(tallOf(entry) * 2 - 0.6, 0.3, 2.2);
        octopus.holdAt(carryPoint(brain.world, octopus, entry, 0.8), dt, 7);
      };
      if (plan.stage === 'pick') {
        under();
        brain.say(`Gathering ${entry.name} under its body`, WHY.taste);
        if (plan.clock > 1.4) step('walk');
      } else if (plan.stage === 'walk') {
        under();
        octopus.focus.copy(plan.spot);
        goTo(brain, plan.spot, 'carry');
        brain.say(`Carrying ${entry.name} under its body`, WHY.carry);
        if (flatGap(plan.spot, octopus.position) < 1.3 || plan.clock > 22) { octopus.settle(); step('set'); }
      } else {
        under();
        brain.say(`Setting ${entry.name} down in its new place`, WHY.carry);
        if (plan.clock > 1.2) {
          octopus.ungrasp();
          entry.novelty = Math.max(0, entry.novelty - 0.2);
          return true;
        }
      }
      return false;
    },
    stop(brain) { brain.octopus.ungrasp(); },
  },

  // Fetch loose stones one by one and set them in an arc round the den.
  den: {
    situation: 'carry',
    start(brain) {
      brain.plan = { stage: 'next', clock: 0, placed: 0, entry: null, slot: null, outcome: '' };
      brain.left = 150;
      brain.say('Looking for stones for its den', WHY.den);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      brain.left -= dt;
      plan.clock += dt;
      if (brain.left <= 0) return true;
      const step = (stage) => { plan.stage = stage; plan.clock = 0; };
      const den = denSpot(brain.world, brain.octopus);
      const entry = plan.entry;
      // Empty-armed, it stands as usual.
      if (['next', 'fetch', 'home'].includes(plan.stage)) Object.assign(octopus, { raise: 0, openFront: 0, faceOn: false });

      if (plan.stage === 'next') {
        const wall = brain.wall();
        const enough = brain.order !== 'den' && plan.placed >= 2;
        if (!wall.empty.length) plan.outcome = `The wall is finished: ${wall.total} stones round its den`;
        else if (!wall.loose.length) plan.outcome = 'No loose stones left: press Scatter stones for more';
        else if (enough) plan.outcome = `${wall.placed} of ${wall.total} stones in place: it will go on later`;
        else {
          plan.entry = wall.loose.sort((first, second) => flatGap(first.center, octopus.position) - flatGap(second.center, octopus.position))[0];
          plan.slot = wall.empty.sort((first, second) => flatGap(first, plan.entry.center) - flatGap(second, plan.entry.center))[0];
          step('fetch');
          return false;
        }
        step('home');
      } else if (plan.stage === 'fetch') {
        if (brain.lost(entry)) { step('next'); return false; }
        octopus.focus.copy(entry.center);
        brain.say('Going to fetch a stone for its den', WHY.den);
        if (flatGap(entry.center, octopus.position) < widthOf(entry) + 2.8 && octopus.mode !== 'land') {
          octopus.settle();
          octopus.grasp(entry, 3);
          step('pick');
        } else if (plan.clock > 25) {
          entry.thing.outOfReach = octopus.time;    // try another for a while
          step('next');
        } else goTo(brain, standBeside(brain.world, octopus, entry, 1.6));
      } else if (plan.stage === 'home') {
        octopus.focus.copy(brain.viewer);
        brain.say(plan.outcome, WHY.den);
        if (flatGap(den, octopus.position) > 1.3 && plan.clock < 18) goTo(brain, den);
        else {
          octopus.settle();
          if (plan.clock > 4) { brain.tell(plan.outcome); return true; }
        }
      } else {
        if (!octopus.grasped || brain.lost(entry)) { octopus.ungrasp(); step('next'); return false; }
        const slot = plan.slot;
        octopus.focus.copy(slot);
        octopus.faceOn = true;
        octopus.openFront = 0.6;
        octopus.raise = 0.4;
        if (plan.stage === 'pick') {
          octopus.holdAt(carryPoint(brain.world, octopus, entry, 1.6), dt, 4);
          brain.say('Taking hold of the stone', WHY.taste);
          if (plan.clock > 1.2) step('walk');
        } else if (plan.stage === 'walk') {
          // It stands on the den side of the gap and puts the stone in front of itself.
          const stand = slot.clone().lerp(den, 0.6);
          octopus.holdAt(carryPoint(brain.world, octopus, entry, 1.6), dt, 6);
          goTo(brain, stand, 'carry');
          brain.say('Carrying a stone back to its den', WHY.den);
          if (flatGap(stand, octopus.position) < 1.2 || plan.clock > 22) { octopus.settle(); step('place'); }
        } else if (plan.stage === 'place') {
          // On whatever is already there: a wall may be two stones high in places.
          octopus.holdAt(new THREE.Vector3(slot.x, brain.world.surfaceHeight(slot.x, slot.z, entry) + tallOf(entry) * 0.92, slot.z), dt, 4);
          brain.say('Setting the stone into the wall', WHY.den);
          if (plan.clock > 1.6) {
            octopus.ungrasp();
            entry.novelty = 0.25;                   // part of the wall now, not a new thing
            plan.placed++;
            step('next');
          }
        }
      }
      return false;
    },
    stop(brain) { brain.octopus.ungrasp(); },
  },

  // Feel it over, try the wrong things, then the way that works.
  puzzle: {
    situation: 'playing',
    start(brain, entry) {
      const box = entry?.thing?.box;
      if (!box || box.open) { brain.begin('rest'); return; }
      const solved = brain.octopus.memory.solved[box.how] ?? 0;
      brain.plan = { entry, box, stage: 'go', clock: 0, next: 0, solved, tries: Math.max(0, 2 - solved), tried: 0 };
      brain.left = 90;
      entry.thing.handledAt = brain.octopus.time;
      brain.say(`Going over to ${entry.name}`, WHY.inside);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const { entry, box } = plan;
      const thing = entry.thing;
      const name = entry.name;
      brain.left -= dt;
      plan.clock += dt;
      if (plan.stage !== 'out' && (brain.lost(entry) || brain.left <= 0 || thing.box !== box)) return true;
      const step = (stage) => { plan.stage = stage; plan.clock = 0; };
      const [wrong, right] = PUZZLE_WORDS[box.how] ?? PUZZLE_WORDS.pry;

      if (plan.stage === 'go') {
        octopus.focus.copy(entry.center);
        if (flatGap(entry.center, octopus.position) < widthOf(entry) + 2.8 && octopus.mode !== 'land' && !thing.falling) {
          octopus.settle();
          step('look');
        } else if (!thing.falling) goTo(brain, standBeside(brain.world, octopus, entry, 1.6));
        return false;
      }
      if (plan.stage === 'out') {
        brain.say(`It has got ${name} open`, plan.solved ? WHY.practice : WHY.jar);
        if (plan.clock < 1.6) return false;
        const got = plan.got;
        if (got?.isFood) {
          if (!got.present) return true;
          if (brain.wants && !brain.wants(got)) { got.ignoreFor = 30; brain.tell(`It does not eat the ${got.label}, so it leaves it.`); return true; }
          if (octopus.hunger <= 0.15) { got.ignoreFor = 30; brain.tell(`It is full, so it leaves the ${got.label}.`); return true; }
          brain.begin('hunt', got);
          octopus.catchFood(got);
          return false;
        }
        if (got?.entry && brain.world.rocks.includes(got.entry)) { brain.begin('tug', got.entry); return false; }
        return true;
      }

      octopus.focus.copy(entry.center);
      octopus.faceOn = true;
      plan.next -= dt;
      if (plan.next <= 0) {
        plan.next = 0.8;
        const arm = octopus.nearestArms(entry.center, 5).find((limb) => limb.activity !== 'rub');
        if (arm && octopus.arms.filter((limb) => limb.activity === 'rub').length < 3) {
          arm.start('rub', { rock: entry, duration: 2 + Math.random() * 2, situation: 'playing' });
        }
      }
      if (plan.stage === 'look') {
        brain.say(`Feeling all over ${name}`, plan.solved ? WHY.practice : WHY.inside);
        if (plan.clock > 3) step(plan.tries ? 'wrong' : 'work');
      } else if (plan.stage === 'wrong') {
        brain.say(wrong[plan.tried % wrong.length], WHY.inside);
        thing.tumble.setFromAxisAngle(AXIS_UP, Math.sin(plan.clock * 7) * 0.06);
        if (plan.clock > 3) {
          plan.tried++;
          step(plan.tried >= plan.tries ? 'work' : 'look');
        }
      } else if (plan.stage === 'work') {
        if (!octopus.grasped) {
          if (plan.gripped) return true;
          octopus.grasp(entry, 3);
          plan.gripped = true;
          plan.home = entry.center.clone();
          plan.turned = thing.twisted;
          plan.side = entry.center.clone().sub(octopus.position).setY(0).normalize();
        }
        const seconds = (thing.toy?.seconds ?? 8) * Math.max(0.35, 1 / (1 + 0.6 * plan.solved));
        box.progress = Math.min(1, box.progress + dt / seconds);
        const done = box.progress;
        const tilt = new THREE.Vector3(plan.side.z, 0, -plan.side.x);
        const spot = plan.home.clone();
        if (box.how === 'lift') { spot.y += done * 0.5; thing.tumble.setFromAxisAngle(tilt, done * 0.7); }
        else if (box.how === 'tip') { spot.y += Math.sin(done * Math.PI) * 0.6; thing.tumble.setFromAxisAngle(tilt, done * 1.5); }
        else if (box.how === 'drag') spot.addScaledVector(plan.side, -Math.abs(Math.sin(plan.clock * 2.4)) * 0.9);
        else if (box.how === 'twist') thing.twisted = plan.turned + done * TAU * 1.5;
        else if (box.how === 'pry') thing.tumble.setFromAxisAngle(tilt, Math.sin(plan.clock * 8) * 0.18);
        octopus.holdAt(spot, dt, 5);
        poseBox(thing, done);
        brain.say(right, plan.solved ? WHY.practice : box.how === 'unscrew' ? WHY.jar : WHY.inside);
        if (done >= 1) {
          octopus.ungrasp();
          octopus.stopRubbing();
          plan.got = brain.things.openBox(thing, octopus.position);
          if (plan.got?.isFood) plan.got.ignoreFor = 2.5; // a moment to see it is open
          octopus.memory.solved[box.how] = plan.solved + 1;
          entry.novelty = Math.max(0.3, entry.novelty - 0.3);
          step('out');
        }
      }
      return false;
    },
    stop(brain) {
      brain.octopus.ungrasp();
      brain.octopus.stopRubbing();
      // Left half done, it comes back to it later (a few times at most).
      const { entry, box } = brain.plan ?? {};
      if (box && !box.open && brain.world.rocks.includes(entry) && (box.returns ?? 0) < 3) {
        box.returns = (box.returns ?? 0) + 1;
        brain.lookAt = entry;
      }
    },
  },

  // Go to the feeding spot and wait there for food.
  await: {
    start(brain) {
      const feeding = brain.things.feeding;
      brain.plan = { stage: 'go', clock: 0, left: 45, heard: feeding.signals, signalled: false };
      brain.say('Going to the feeding spot', WHY.light);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const feeding = brain.things.feeding;
      plan.clock += dt;
      plan.left -= dt;
      if (feeding.signals !== plan.heard) { plan.heard = feeding.signals; plan.signalled = true; plan.clock = 0; plan.left = 45; }
      const out = octopus.position.clone().sub(feeding.position).setY(0).normalize();
      const stand = feeding.position.clone().addScaledVector(out, 1.7);
      stand.y = brain.world.floorHeight(stand.x, stand.z);
      octopus.focus.copy(feeding.lampAt);
      if (plan.stage === 'go') {
        brain.say(plan.signalled ? 'The lamp flashed: it hurries to the feeding spot' : 'Going to the feeding spot to see', WHY.light);
        if (flatGap(feeding.position, octopus.position) < 3.2 && octopus.mode !== 'land') { octopus.settle(); plan.stage = 'wait'; plan.clock = 0; }
        else goTo(brain, stand, 'eager');
        return plan.left <= 0;
      }
      if (flatGap(feeding.position, octopus.position) > 4) plan.stage = 'go'; // you moved the spot
      brain.say('Waiting at the feeding spot, watching for food', WHY.light);
      octopus.faceOn = true;
      if (Math.random() < dt * 0.6) octopus.reachFor(feeding.position.clone().setY(feeding.position.y + 0.4), 1, 'explore');
      if (plan.clock > (plan.signalled ? 14 : 10)) {
        if (plan.signalled && !brain.things.tempting(feeding.position)) {
          octopus.memory.spot = Math.max(0, octopus.memory.spot - octopus.profile.learning.forget);
          brain.tell('No food came after the lamp: it trusts the signal less now.');
        }
        return true;
      }
      return false;
    },
  },
});

Object.assign(Brain.prototype, {
  // A message that stays under the status line for a few seconds.
  tell(words) { this.note = words; this.noteLeft = 7; this.why = words; },

  // The den wall: stones in place, empty places, and loose stones it could fetch.
  wall() {
    const den = this.octopus.profile.den;
    const stones = this.world.rocks.filter((entry) => entry.thing?.toy?.stone);
    const taken = new Set();
    const empty = [];
    for (const slot of denSlots(this.world, den, this.octopus.denAt)) {
      const stone = stones.find((entry) => !taken.has(entry) && !entry.thing.carried && flatGap(entry.center, slot) < 0.95);
      if (stone) taken.add(stone);
      else empty.push(slot);
    }
    const loose = stones.filter((entry) => !taken.has(entry) && !entry.thing.carried && !entry.thing.falling
      && canLift(entry, this.octopus) && this.octopus.time - (entry.thing.outOfReach ?? -99) > 60);
    return { placed: taken.size, total: den.stones, empty, loose };
  },

  // A stone that is part of the den wall: it leaves those where they are.
  inWall(entry) {
    return !!entry.thing?.toy?.stone
      && denSlots(this.world, this.octopus.profile.den, this.octopus.denAt).some((slot) => flatGap(entry.center, slot) < 0.95);
  },

  // Something to carry: a loose thing on the sand, but not one already in the wall.
  pickCarry() {
    const list = this.world.rocks.filter((entry) => entry.thing?.buoyancy === 'sink' && !entry.thing.falling && !entry.thing.carried
      && canLift(entry, this.octopus) && !this.inWall(entry));
    if (!list.length) return null;
    return weightedPick(list, (entry) => 0.2 + entry.novelty);
  },

  // A puzzle or food box still shut.
  shutBox() {
    const list = this.world.rocks.filter((entry) => entry.thing?.box && !entry.thing.box.open && !entry.thing.dragged && !entry.thing.falling
      && this.octopus.time - (entry.thing.handledAt ?? -99) > 20);
    return list.length ? pickFrom(list) : null;
  },

  // The lamp at the feeding spot flashed. `withFood` is only what you chose.
  heardSignal() {
    const octopus = this.octopus;
    if (octopus.meal || this.current === 'hunt') { this.tell('It is busy eating and pays the lamp no attention.'); return; }
    if (this.current === 'freeze' || this.current === 'flee') return;
    const knows = octopus.memory.spot;
    if (knows >= 0.3 && octopus.hunger > 0.15) {
      this.order = 'roam';
      this.noHunt = 0;
      octopus.excitement = 1;
      if (this.current === 'await') return; // already there: it sees the new flash
      octopus.armsDoIdle();
      this.begin('await');
      this.plan.signalled = true;
      this.say('The lamp flashed: it hurries to the feeding spot', WHY.light);
    } else if (this.current !== 'sleep' && this.order === 'roam') {
      this.begin('watch');
      this.watching = { name: 'the lamp', point: this.things.feeding.lampAt };
      octopus.focus.copy(this.watching.point);
      this.say(octopus.hunger <= 0.15 ? 'Sees the lamp flash, but it is full' : 'Sees the lamp flash: it does not mean much to it yet', WHY.light);
    }
  },
});

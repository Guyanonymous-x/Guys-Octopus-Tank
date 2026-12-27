// Fright, ink, hiding, sleep and camouflage.
// Anything that should frighten it calls brain.startle(from, level, what): a
// level of 1 is a big fright. A tap on the glass, when added, can call the same.
Object.assign(WHY, {
  warning: 'Real common octopuses, when threatened, can turn pale with dark rings round the eyes and stretch the web out between their arms.',
  ink: 'Real octopuses can squirt a cloud of ink to get away from a predator.',
  noInk: 'In this app its ink runs out after three clouds and comes back slowly.',
  camo: 'Real octopuses use camouflage, changing the colour and texture of their skin.',
  quietSleep: 'Real case (Octopus insularis, 2021 study): in quiet sleep they stayed still and pale with their pupils closed.',
  busySleep: 'Real case (Octopus insularis, 2021 study): short busy bouts of sleep brought changing skin colours and twitching. In this app they come far more often.',
  twilight: 'Real common octopuses tagged off Galicia were most active around twilight.',
});

// Down into its den; false until it is there.
function reachDen(brain, gait = 'crawl') {
  const octopus = brain.octopus;
  const den = denSpot(brain.world, brain.octopus);
  const home = octopus.denAt?.door ? octopus.denAt : null;       // inside a hide
  if (flatGap(den, octopus.position) < (home ? 1.1 : 1.5) && (!home || inDen(home, octopus.position)) && octopus.mode !== 'land' && octopus.mode !== 'swim') {
    octopus.settle();
    return true;
  }
  goTo(brain, home ? denApproach(brain.world, home, octopus.position) : den, gait);
  return false;
}

// The next spot on the way into a hide: round to its mouth first, then in.
function denApproach(world, home, from) {
  const aside = Math.abs((from.x - home.door.x) * home.out.z - (from.z - home.door.z) * home.out.x);
  const ahead = (from.x - home.door.x) * home.out.x + (from.z - home.door.z) * home.out.z;
  const low = from.y < home.roof;       // not still up on its roof
  const lined = inDen(home, from) || (low && ((aside < 1.1 && ahead > 0) || flatGap(home.porch, from) < 1.1));
  const spot = lined ? { x: home.x - home.out.x * 0.7, z: home.z - home.out.z * 0.7 } : home.porch;
  return new THREE.Vector3(spot.x, world.floorHeight(spot.x, spot.z), spot.z);
}

// Lying in a hide it looks out of the door, with its body to the back. True when
// it is to go in (again): the hide has been moved from where it lay down in it
// (`plan.lay`), or it did not get in the first time.
function lieInHide(brain) {
  const { octopus, plan } = brain;
  const home = octopus.denAt?.door ? octopus.denAt : null;
  if (!home) return false;
  plan.lay ??= { x: home.x, z: home.z };
  if (flatGap(plan.lay, home) > 0.8) { plan.lay = null; return true; }
  if (octopus.within) {
    octopus.faceOn = true;
    octopus.focus.set(home.door.x + home.out.x * 9, octopus.position.y + 0.8, home.door.z + home.out.z * 9);
  } else if (plan.clock > 6 && (plan.tries ?? 0) < 3) {
    plan.tries = (plan.tries ?? 0) + 1;
    return true;
  }
  return false;
}

// Arms drawn in close. One that has finished a twitch is drawn in again.
function tuckArms(octopus, situation) {
  for (const arm of octopus.arms) if (!arm.holding && arm.activity === 'rest') arm.start('tuck', { situation });
}
function untuck(octopus) {
  for (const arm of octopus.arms) if (arm.activity === 'tuck' || arm.activity === 'spread') arm.start('rest');
}

Object.assign(BEHAVIOURS, {
  // Startled, but not badly: it stops and puts on a warning.
  freeze: {
    situation: 'startle',
    start(brain, fright) {
      const octopus = brain.octopus;
      brain.plan = { from: fright.from, what: fright.what, clock: 0 };
      octopus.settle();
      octopus.armsDo('spread', { situation: 'startle' });
      brain.mood = 'warning';
      brain.say(`Startled by ${fright.what}: freezes and spreads out`, WHY.warning);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      plan.clock += dt;
      octopus.focus.copy(plan.from);
      octopus.faceOn = true;
      brain.say(`Startled by ${plan.what}: freezes and spreads out`, WHY.warning);
      if (plan.clock < 4) return false;
      brain.tell('The danger has passed: it calms down.');
      return true;
    },
    stop(brain) { untuck(brain.octopus); },
  },

  // Badly frightened: ink, then a dash for the den.
  flee: {
    situation: 'escape',
    start(brain, fright) {
      const octopus = brain.octopus;
      const away = octopus.position.clone().sub(fright.from).setY(0);
      if (away.lengthSq() < 0.1) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      away.normalize();
      const inked = octopus.ink >= 1;
      if (inked) {
        octopus.ink -= 1;
        brain.things.ink.squirt(octopus.position, away.clone().negate()); // left behind, toward the danger
      }
      // To the den, unless the danger is there: then as far from it as it can.
      let spot = denSpot(brain.world, brain.octopus);
      if (flatGap(spot, fright.from) < 5) {
        for (let attempt = 0; attempt < 12 && flatGap(spot, fright.from) < 9; attempt++) spot = randomSandSpot(brain.world, 4);
      }
      brain.plan = { spot, clock: 0, inked, what: fright.what };
      brain.mood = 'frightened';
      octopus.velocity.addScaledVector(away, 3.5);
      octopus.velocity.y += 2;
      octopus.pulse = 1;
      octopus.swimTo(spot);
      brain.say(inked ? `Frightened by ${fright.what}: jets away behind a cloud of ink` : `Frightened by ${fright.what}: jets away (its ink has run out)`,
        inked ? WHY.ink : WHY.noInk);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      plan.clock += dt;
      octopus.focus.copy(plan.spot);
      brain.say(plan.inked ? `Frightened by ${plan.what}: jets away behind a cloud of ink` : `Frightened by ${plan.what}: jets away (its ink has run out)`,
        plan.inked ? WHY.ink : WHY.noInk);
      if ((plan.clock > 1.5 && octopus.mode === 'settle') || plan.clock > 9) brain.begin('hide', { scared: true });
      return false;
    },
  },

  // Into the den, pulled down low and coloured like what is round it.
  hide: {
    situation: 'rest',
    start(brain, detail) {
      brain.plan = { stage: 'go', clock: 0, scared: !!detail?.scared };
      if (brain.plan.scared) brain.mood = 'frightened';
      brain.say('Going into its den to hide', WHY.camo);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      plan.clock += dt;
      if (plan.stage === 'go') {
        brain.say('Going into its den to hide', WHY.camo);
        if (reachDen(brain, plan.scared ? 'escape' : 'crawl') || plan.clock > (octopus.denAt?.door ? 45 : 25)) { plan.stage = 'in'; plan.clock = 0; }
        return false;
      }
      octopus.settle();
      tuckArms(octopus, 'cautious');
      octopus.crouch = 1;
      octopus.faceOn = true;
      octopus.focus.copy(brain.viewer);
      if (lieInHide(brain)) { plan.stage = 'go'; plan.clock = 0; return false; }
      brain.mood = 'camouflage';
      const long = plan.scared ? 13 : 9;
      const peeking = brain.order !== 'hide' && plan.clock > long - 3;
      if (peeking) octopus.crouch = 0.4;
      brain.say(peeking ? 'Peeking out to see whether it is safe' : `Hiding, matching the colour of ${octopus.matching}`, WHY.camo);
      return brain.order !== 'hide' && plan.clock > long;
    },
    stop(brain) { untuck(brain.octopus); },
  },

  // Settle somewhere and become hard to see.
  blend: {
    situation: 'rest',
    start(brain) {
      const octopus = brain.octopus;
      const near = brain.world.rocks.filter((entry) => !entry.thing?.adrift && flatGap(entry.center, octopus.position) < 11);
      const entry = near.length && Math.random() < 0.7 ? pickFrom(near) : null;
      brain.plan = { entry, spot: entry ? standBeside(brain.world, octopus, entry, 0.7) : null, stage: entry ? 'go' : 'in', clock: 0 };
      if (entry) goTo(brain, brain.plan.spot);
      else octopus.settle();
      brain.say('Looking for something to blend in with', WHY.camo);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      plan.clock += dt;
      if (plan.stage === 'go') {
        octopus.focus.copy(plan.entry.center);
        if (flatGap(plan.spot, octopus.position) < 1.4 || plan.clock > 18) { octopus.settle(); plan.stage = 'in'; plan.clock = 0; }
        else goTo(brain, plan.spot);
        return false;
      }
      octopus.crouch = 0.6;
      octopus.focus.copy(brain.viewer);
      brain.mood = 'camouflage';
      brain.say(`Keeping still and matching the colour of ${octopus.matching}`, WHY.camo);
      return brain.order !== 'blend' && plan.clock > 12;
    },
  },

  // In its den, eyes shut: long pale quiet, broken by short colourful bouts.
  sleep: {
    situation: 'sleep',
    start(brain) {
      brain.plan = { stage: 'go', clock: 0, slept: 0, busy: false, twitch: 0 };
      brain.say('Going to its den to sleep');
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const times = octopus.profile.sleep;
      plan.clock += dt;
      if (plan.stage === 'go') {
        brain.say('Going to its den to sleep');
        if (reachDen(brain) || plan.clock > (octopus.denAt?.door ? 45 : 30)) { plan.stage = 'in'; plan.clock = 0; }
        return false;
      }
      plan.slept += dt;
      octopus.settle();
      tuckArms(octopus, 'sleep');
      octopus.crouch = 1;
      octopus.excitement = 0;
      if (lieInHide(brain)) { plan.stage = 'go'; plan.clock = 0; return false; }
      if (plan.clock > (plan.busy ? times.activeSeconds : times.quietSeconds)) { plan.busy = !plan.busy; plan.clock = 0; }
      if (plan.busy) {
        brain.mood = 'dreaming';
        octopus.shutting = 0.75 + 0.25 * Math.sin(plan.clock * 9); // its eyes flicker
        if (!octopus.within) octopus.focus.set(octopus.position.x + Math.sin(plan.clock * 7) * 8, 5 + Math.sin(plan.clock * 11) * 3, 20);
        plan.twitch -= dt;
        if (plan.twitch <= 0) {
          plan.twitch = 0.6 + Math.random() * 0.8;
          const arm = pickFrom(octopus.arms);
          if (!arm.holding) {
            const spot = arm.nodes[arm.segments].clone();
            spot.x += (Math.random() - 0.5) * 2;
            spot.y += Math.random() * 1.2;
            spot.z += (Math.random() - 0.5) * 2;
            arm.start('probe', { target: spot, duration: 0.5, situation: 'startle' });
          }
        }
        brain.say('Asleep but busy: colours changing, arms twitching', WHY.busySleep);
      } else {
        brain.mood = 'quiet';
        octopus.shutting = 1;
        brain.say('Asleep: still and pale, eyes closed', WHY.quietSleep);
      }
      if (brain.order !== 'sleep' && plan.slept > times.napSeconds) {
        brain.tell('It has woken up.');
        return true;
      }
      return false;
    },
    stop(brain) { untuck(brain.octopus); },
  },
});

Object.assign(Brain.prototype, {
  startle(from, level, what) {
    const octopus = this.octopus;
    if (this.calmFor > 0) return false;
    this.calmFor = 7;              // one fright at a time
    if (octopus.meal) {            // it does not drop its food
      octopus.flash = 1.8;
      this.tell(`Startled by ${what}, but it keeps hold of its meal.`);
      return true;
    }
    this.order = 'roam';
    this.noHunt = 9;
    octopus.excitement = 1;
    octopus.armsDoIdle();
    const badly = level > octopus.profile.temperament.boldness * 0.6 + 0.45;
    this.begin(badly ? 'flee' : 'freeze', { from: from.clone(), what });
    return true;
  },

  // A tap on the glass. One: it freezes and changes colour. Three quick ones:
  // off to its den. Gentle taps spaced out: it gets used to them, and in time
  // forgets again. These reactions are the app's own guess.
  tapped(spot) {
    tankSound.play('knock');
    const octopus = this.octopus;
    const now = octopus.time;
    const taps = this.taps ??= { times: [], used: 0, last: now };
    taps.used = Math.max(0, taps.used - (now - taps.last) / 90);
    taps.times = taps.times.filter((time) => now - time < 3);
    taps.times.push(now);
    taps.last = now;
    if (taps.times.length >= 3) {
      taps.used = 0;                  // a fright undoes getting used to it
      if (this.current === 'hide' || this.current === 'flee') return 'frightened';
      if (octopus.meal) {
        octopus.flash = 1.8;
        this.tell('Drumming on the glass: it flushes, but keeps hold of its meal.');
        return 'frightened';
      }
      this.order = 'roam';
      this.noHunt = 12;
      this.calmFor = 7;
      octopus.excitement = 1;
      octopus.armsDoIdle();
      this.begin('hide', { scared: true });
      this.tell('Drumming on the glass: it hurries off to its den.');
      return 'frightened';
    }
    if (taps.used >= 3) {
      // Used to it, a curious one with nothing better to do comes to see.
      if (!octopus.meal && octopus.profile.temperament.curiosity >= 0.6 && ['rest', 'watch', 'explore', 'swim'].includes(this.current)) {
        const x = clamp(spot.x, -TANK.width / 2 + 2, TANK.width / 2 - 2);
        const z = clamp(spot.z, -TANK.depth / 2 + 2, TANK.depth / 2 - 2);
        this.order = 'roam';
        this.noHunt = 8;
        octopus.armsDoIdle();
        this.begin('visit', { name: 'the tapping', point: new THREE.Vector3(x, this.world.floorHeight(x, z), z) });
        this.tell('Used to the tapping by now, it comes over to see what it is.');
        return 'investigates';
      }
      this.tell('Another gentle tap: it has got used to that and carries on.');
      return 'used to it';
    }
    taps.used += 1;
    this.calmFor = 0;
    this.startle(spot, 0.1, 'a tap on the glass');
    return 'startled';
  },

  // Anything big dropping on it, or dragged fast at it, frightens it.
  watchFright(dt) {
    this.calmFor = Math.max(0, this.calmFor - dt);
    this.lookClock += dt;
    if (this.lookClock < 0.2) return;
    const passed = this.lookClock;
    this.lookClock = 0;
    const octopus = this.octopus;
    for (const model of this.things.models) {
      const center = model.entry.center;
      const gap = center.distanceTo(octopus.position) - model.size3 - 1;
      const was = model.seenGap;
      model.seenGap = gap;
      if (was === undefined || model.carried || model.size3 < 0.85 || gap > 4.5 || !(model.dragged || model.falling)) continue;
      const speed = (was - gap) / passed;                 // how fast it is coming
      if (model.dragged) {
        if (speed < 4.5) continue;
      } else {
        const over = Math.hypot(center.x - octopus.position.x, center.z - octopus.position.z) < widthOf(model.entry) + 1.3;
        if (!over || center.y < octopus.position.y + 0.5 || speed < 1.2) continue;
      }
      const level = model.size3 * 0.35 + Math.min(speed, 8) / 12;
      const startled = this.startle(center, level,
        model.dragged ? `${model.name} coming fast` : model.toy?.stone ? 'a falling stone' : `${model.name} dropping on it`);
      // Once it has calmed down it comes to see what that new thing was.
      if (startled && !model.dragged && !model.toy?.stone) this.lookAt = model.entry;
    }
  },

  // Roaming freely, what it does next.
  next() {
    if (this.order === 'rest') { this.begin('rest'); return; }
    const entry = this.lookAt;
    this.lookAt = null;
    if (entry && this.world.rocks.includes(entry)) this.begin('visit', { name: entry.name, rock: entry, point: entry.center });
    else this.begin(this.choose());
  },

  // How restless the time of day makes it.
  activity() { return this.octopus.profile.daily[this.things.daylight.part.id] ?? 1; },

  // What its skin should show.
  moodNow() {
    const octopus = this.octopus;
    if (this.mood) return this.mood;
    if (octopus.meal) return 'hunting';
    if (this.current === 'hunt') return this.plan.stage === 'approach' && octopus.gait === 'stalk' ? 'stalking' : 'hunting';
    if (this.current === 'rest') return 'resting';
    if (['handle', 'puzzle', 'tug'].includes(this.current)) return 'curious';
    if (this.current === 'visit' && (this.plan.interest.rock?.novelty ?? 0) > 0.75) return 'curious';
    return 'calm';
  },
});

// Its home life: finding rock, digging, watching from the door, short trips and
// straight back, tidying rubble, ducking, plugging the door at night.

// How long until the next trip out: sooner when hungry, later for a stay-at-home.
const mantisTripWait = (mantis) => (mantis.hunger > 0.5 ? 7 + Math.random() * 9 : 20 + Math.random() * 24) / mantis.traits.roaming;

// A clear spot of sand some way from the door, for a trip or a pebble.
function mantisSpot(mantis, nearest, furthest, spread) {
  const { world, burrow } = mantis;
  const middle = burrow ? burrow.mouth : mantis.position;
  for (let attempt = 0; attempt < 14; attempt++) {
    const angle = (burrow ? burrow.yaw : mantis.yaw) + (Math.random() - 0.5) * (attempt < 9 ? spread : TAU);
    const reach = nearest + Math.random() * (furthest - nearest);
    const point = new THREE.Vector3(middle.x + Math.sin(angle) * reach, 0, middle.z + Math.cos(angle) * reach);
    if (Math.abs(point.x) > TANK.width / 2 - 1 || Math.abs(point.z) > TANK.depth / 2 - 1) continue;
    if (mantisCovered(world, point, mantis.radius * 0.6)) continue;
    point.y = world.floorHeight(point.x, point.z) + mantis.stand;
    return point;
  }
  return burrow ? burrow.porch(mantis.stand).clone() : mantis.position.clone();
}

Object.assign(MANTIS_STATES, {
  // Looking for somewhere to live.
  seek: {
    enter(mantis) {
      mantis.comeOut(3);
      mantis.plan.retry = 0;
    },
    step(mantis, dt) {
      const { plan, world } = mantis;
      plan.retry -= dt;
      if (plan.retry <= 0) {
        plan.retry = 1;
        const site = plan.site;
        const stale = !site || plan.clock > 30 || (site.thing ? !mantisTubeFree(mantis, hideWay(site.thing, site.index))
          : !mantisDoorFits(world, site.mouth, site.out, []) || (site.entry && (!world.solids().includes(site.entry) || !mantisSettled(site.entry)))
            || !!mantisTubeSite(mantis));
        if (stale) {
          plan.site = mantisTubeSite(mantis) ?? mantisFindSite(world, mantis.position, mantis.keepOff());
          plan.clock = 0;
        }
      }
      if (mantis.inside > 0) return;
      const site = plan.site;
      const porch = site.mouth.clone().addScaledVector(site.out, 0.9 * mantis.span);
      const far = flatGap(porch, mantis.position);
      mantis.walkTo(porch, far > 4 ? 'swim' : 'walk');
      mantis.swimAt = far > 4 ? 1.1 : 0;
      mantis.attendTo(site.mouth, 0.3);
      mantis.say(far > 4 ? 'Swimming off to find a home' : site.thing ? 'Trying a tube for size' : 'Looking for a place to dig',
        plan.why ?? (site.thing ? 'A mantis shrimp will take a tube for its home.' : site.entry ? MANTIS_WHY.seek : MANTIS_WHY.openSand));
      if (far < 0.35) mantis.begin('build', { site });
    },
  },

  // Digs head down, fetches rubble, carries it back, and turns round inside.
  build: {
    enter(mantis) {
      mantis.burrow = mantis.makeBurrow(mantis.plan.site, 0);
      mantis.plan.stage = 'go';
      mantis.plan.cycles = 0;
      mantis.plan.timer = 0;
      mantis.plan.puff = 0;
    },
    leave(mantis) {
      mantis.dropPebble();
      // Driven off a half-dug hole, it is left to fill in.
      if (mantis.burrow && mantis.burrow.built < 1) {
        mantis.ruins.push({ burrow: mantis.burrow, left: 8 });
        mantis.burrow = null;
      }
    },
    step(mantis, dt) {
      const { plan, burrow } = mantis;
      if (!burrow) { mantis.begin('seek'); return; }
      if (plan.clock > 90) burrow.setBuilt(1);    // hindered too long: what it has must do
      if (burrow.built >= 1 && plan.stage !== 'bring') {
        mantis.begin('enter', { after: 'home', first: true });
        return;
      }
      if (plan.stage === 'go') {
        const spot = burrow.spot(0, 0.62, mantis.stand);
        mantis.walkTo(spot, 'walk', 0.2);
        mantis.say('About to dig', MANTIS_WHY.dig);
        if (flatGap(spot, mantis.position) < 0.3) { plan.stage = 'dig'; plan.timer = 0; }
      } else if (plan.stage === 'dig') {
        mantis.lookToward(burrow.mouth);
        mantis.pitchWant = -0.5 + Math.sin(plan.timer * 7) * 0.12;
        mantis.chewWant = 1;
        mantis.cockWant = 0.35 + 0.35 * Math.sin(plan.timer * 9);
        mantis.spreadWant = 0.18;
        mantis.say('Digging its burrow', MANTIS_WHY.dig);
        burrow.setBuilt(burrow.built + dt * 0.036);
        plan.timer += dt;
        plan.puff -= dt;
        if (plan.puff <= 0) {                   // sand thrown out behind it
          plan.puff = 0.3 + Math.random() * 0.25;
          const thrown = burrow.spot((Math.random() - 0.5) * 1.1, 0.85 + Math.random() * 0.4, 0.05);
          mantisSand(thrown.x, thrown.z, 7, 0.9);
        }
        if (plan.timer > 6) {
          plan.cycles++;
          plan.stage = 'fetch';
          plan.spot = mantisSpot(mantis, 1.3 * mantis.span, 2.6 * mantis.span, 2.8);
          plan.timer = 0;
        }
      } else if (plan.stage === 'fetch') {
        plan.timer += dt;
        mantis.walkTo(plan.spot, 'walk');
        mantis.attendTo(plan.spot, 0.3);
        mantis.say('Fetching rubble', MANTIS_WHY.rubble);
        if (flatGap(plan.spot, mantis.position) < 0.3 || plan.timer > 6) {
          mantis.takePebble();
          plan.stage = 'bring';
          plan.timer = 0;
        }
      } else {
        plan.timer += dt;
        const spot = burrow.spot(0, 0.75, mantis.stand);
        mantis.walkTo(spot, 'walk');
        mantis.say('Carrying rubble to its burrow', MANTIS_WHY.rubble);
        if (flatGap(spot, mantis.position) < 0.3 || plan.timer > 6) {
          mantis.dropPebble();
          burrow.setBuilt(burrow.built + 0.1);
          plan.stage = 'dig';
          plan.timer = 0;
        }
      }
    },
  },

  // In head first, round inside, and back to the door.
  enter: {
    enter(mantis) { mantis.plan.stage = mantis.inside > 0.4 ? 'up' : 'porch'; },
    leave(mantis) { mantis.headIn = false; },
    step(mantis) {
      const { plan, burrow } = mantis;
      if (!burrow) { mantis.begin('seek'); return; }
      const fast = plan.flee;
      mantis.say(fast ? 'Dives into its burrow' : 'Goes in and turns round inside', fast ? MANTIS_WHY.tap : MANTIS_WHY.turn);
      if (plan.stage === 'porch') {
        const porch = burrow.porch(mantis.stand);
        if (mantis.inside === 0 && flatGap(porch, mantis.position) > 0.35) {
          mantis.walkTo(porch, fast ? 'dash' : 'walk');
          if (plan.clock > 12) mantis.swimAt = 2;
          return;
        }
        plan.stage = 'down';
        mantis.headIn = true;
        mantis.insideWant = 1;
        mantis.insideRate = fast ? 3.5 : 1.5;
        mantis.depthWant = 1;
        mantis.depthRate = fast ? 4 : 1.6;
      } else if (plan.stage === 'down') {
        if (mantis.inside >= 1 && !mantis.headIn) {
          if (fast) mantis.begin('hide', { seconds: plan.seconds ?? 4, what: plan.what });
          else plan.stage = 'up';
        }
      } else {
        mantis.depthWant = 0;
        mantis.depthRate = 1.2;
        if (mantis.depth < 0.05) mantis.begin(plan.after ?? 'home');
      }
    },
  },

  // Head out of the door, watching: the thing it does most.
  home: {
    enter(mantis) {
      const plan = mantis.plan;
      mantis.insideWant = 1;
      mantis.insideRate = 1.8;
      mantis.depthWant = 0;
      mantis.depthRate = 1.2;
      plan.trip = mantisTripWait(mantis);
      plan.tidy = 45 + Math.random() * 70;
      plan.peek = 4 + Math.random() * 8;
      plan.peekFor = 0;
      plan.look = 0.6;
    },
    leave(mantis) { mantis.peekWant = 0; },
    step(mantis, dt) {
      const { plan, burrow } = mantis;
      if (!burrow) { mantis.begin('seek'); return; }
      if (mantis.inside === 0 && flatGap(burrow.porch(mantis.stand), mantis.position) > 0.55) { mantis.begin('return'); return; }
      mantis.insideWant = 1;
      mantis.depthWant = 0;
      if (mantis.order === 'sleep') { mantis.begin('plug'); return; }
      if (mantis.order === 'hide') {
        mantis.depthWant = 0.8;
        mantis.say('Hiding in its burrow', MANTIS_WHY.hide);
        return;
      }
      if (mantis.strain > 0.5) {
        mantis.depthWant = 0.42;
        mantis.say('Keeps to its burrow, ill', MANTIS_WHY.ill);
        return;
      }
      const night = mantis.partOfDay === 'night';
      plan.look -= dt;
      if (plan.look <= 0) {
        plan.look = 0.35;
        const food = mantis.chooseFood(night ? 3.2 : 9);
        if (food && (!night || mantis.hunger > 0.6)) {
          const fromDoor = mantis.doorGap(food.position);
          if (fromDoor < 2.3 * mantis.span) { mantis.begin('hunt', { food, ambush: true }); return; }
          if (!night && mantis.hunger > 0.3 && mantis.order !== 'watch' && plan.clock > 2.5) { mantis.begin('hunt', { food }); return; }
        }
        if (night && plan.clock > 2 && !(food && mantis.hunger > 0.6)) { mantis.begin('plug'); return; }
      }
      // Now and then further out for a look round, or fanning its paddles.
      plan.peek -= dt;
      if (plan.peek <= 0) {
        plan.peek = 7 + Math.random() * 10;
        plan.peekFor = 1.5 + Math.random() * 3;
        plan.peekShare = 0.4 + Math.random() * 0.6;
      }
      plan.peekFor = Math.max(0, plan.peekFor - dt);
      mantis.peekWant = plan.peekFor > 0 ? plan.peekShare : 0;
      mantis.ventWant = noise1(mantis.cast.clock * 0.23 + mantis.size * 3) > 0.4 ? 1 : 0;

      if (mantis.restless && plan.clock > 5) { mantis.moveHouse(MANTIS_WHY.moved); return; }
      if (plan.newThing && plan.clock > 4) {
        const entry = plan.newThing;
        plan.newThing = null;
        if (mantis.world.solids().includes(entry)) { mantis.begin('inspect', { entry }); return; }
      }
      if (mantis.order !== 'watch' && !night) {
        const dim = mantis.partOfDay === 'dusk' || mantis.partOfDay === 'dawn';
        plan.trip -= dt * (dim ? 1.5 : 1);
        if (mantis.order === 'forage') plan.trip = Math.min(plan.trip, 3);
        if (plan.trip <= 0) { mantis.begin('forage'); return; }
        plan.tidy -= dt;
        if (plan.tidy <= 0) { mantis.begin('tidy'); return; }
      }
      if (mantis.cast.clock < mantis.attend.until) mantis.say('Watches from its door', MANTIS_WHY.watch);
      else mantis.say(mantis.pose.flick > 0 ? 'Flicks its feelers at its door' : 'Watches from its door', mantis.pose.flick > 0 ? MANTIS_WHY.smell : MANTIS_WHY.watch);
    },
  },

  // A short trip: walk, stop, look, walk on.
  forage: {
    enter(mantis) {
      mantis.comeOut(2);
      mantis.plan.stops = 1 + Math.floor(Math.random() * 3);
      mantis.plan.pause = 0;
      mantis.plan.look = 0.5;
    },
    step(mantis, dt) {
      const { plan, burrow } = mantis;
      if (!burrow) { mantis.begin('seek'); return; }
      if (mantis.inside > 0) { mantis.say('Comes out of its burrow', MANTIS_WHY.forage); return; }
      if (mantis.partOfDay === 'night' || mantis.strain > 0.5 || plan.clock > 45) { mantis.begin('return'); return; }
      plan.look -= dt;
      if (plan.look <= 0) {
        plan.look = 0.35;
        const food = mantis.chooseFood(8.5);
        if (food) { mantis.begin('hunt', { food }); return; }
      }
      if (mantis.restless) { mantis.moveHouse(MANTIS_WHY.moved); return; }
      if (plan.pause > 0) {
        plan.pause -= dt;
        mantis.pitchWant = 0.14;
        mantis.say('Stops and looks about', MANTIS_WHY.watch);
        if (plan.pause <= 0 && plan.stops <= 0 && mantis.order !== 'forage') mantis.begin('return');
        return;
      }
      if (!plan.to) {
        plan.to = mantisSpot(mantis, 2, 2.5 + 4.5 * mantis.traits.roaming, 3.6);
        plan.left = 9;
      }
      plan.left -= dt;
      mantis.walkTo(plan.to, 'walk');
      mantis.say('Out foraging', MANTIS_WHY.forage);
      if (flatGap(plan.to, mantis.position) < 0.3 || plan.left <= 0) {
        plan.to = null;
        plan.stops--;
        plan.pause = 0.8 + Math.random() * 2.2;
      }
      // Near the glass, once in a long while, it has a go at what it sees there.
      const nearGlass = Math.min(TANK.width / 2 - Math.abs(mantis.position.x), TANK.depth / 2 - Math.abs(mantis.position.z)) < 1.2;
      if (nearGlass && Math.random() < dt * 0.025 * mantis.traits.boldness) mantis.begin('rap', { spot: mantis.position.clone() });
    },
  },

  // Straight home.
  return: {
    enter(mantis) { mantis.comeOut(3); },
    step(mantis) {
      const { plan, burrow } = mantis;
      if (!burrow) { mantis.begin('seek'); return; }
      if (mantis.inside > 0.5) { mantis.begin(plan.after ?? 'home'); return; }
      const porch = burrow.porch(mantis.stand);
      const far = flatGap(porch, mantis.position);
      mantis.walkTo(porch, plan.flee ? 'dash' : far > 6 ? 'swim' : 'hurry');
      mantis.swimAt = far > 6 || (plan.flee && far > 2.5) ? 0.9 : 0;
      if (plan.clock > 18) mantis.swimAt = 2.4;
      mantis.say(plan.flee ? 'Dashes for its burrow' : 'Heads straight home', plan.flee ? MANTIS_WHY.tap : MANTIS_WHY.home);
      if (far < 0.3 || plan.clock > 40) {
        mantis.begin('enter', { after: plan.after, flee: plan.flee, seconds: plan.seconds, what: plan.what });
      }
    },
  },

  // Down out of sight, then a peep, then back to watching.
  hide: {
    enter(mantis) {
      mantis.insideWant = 1;
      mantis.insideRate = 4;
      mantis.depthWant = 1;
      mantis.depthRate = 6;
      mantis.headIn = false;
    },
    step(mantis) {
      const { plan, burrow } = mantis;
      if (!burrow) { mantis.begin('seek'); return; }
      if (mantis.inside === 0 && flatGap(burrow.porch(mantis.stand), mantis.position) > 0.55) { mantis.begin('return', { flee: true }); return; }
      if (plan.clock < plan.seconds) {
        mantis.depthWant = 1;
        mantis.say(`Ducks into its burrow from ${plan.what ?? 'a fright'}`, MANTIS_WHY.tap);
        return;
      }
      mantis.depthWant = 0.4;
      mantis.depthRate = 0.8;
      mantis.say('Peers out again', MANTIS_WHY.watch);
      if (plan.clock > plan.seconds + 2.5) mantis.begin('home');
    },
  },

  // Rubble over the door for the night, and off again in the morning.
  plug: {
    enter(mantis) { mantis.plan.stage = 'shut'; },
    leave(mantis) { mantis.burrow?.setPlug(0); },
    step(mantis, dt) {
      const { plan, burrow } = mantis;
      if (!burrow) { mantis.begin('seek'); return; }
      if (mantis.inside === 0) { mantis.begin('return', { after: 'plug' }); return; }
      mantis.insideWant = 1;
      mantis.headIn = false;
      const sleeping = mantis.order === 'sleep' || (mantis.partOfDay === 'night' && mantis.order !== 'forage');
      if (plan.stage === 'shut') {
        mantis.depthWant = 0.32;
        mantis.depthRate = 0.8;
        mantis.chewWant = 0.7;
        if (mantis.inside >= 1) burrow.setPlug(burrow.plug + dt / 3.5);
        mantis.say('Pulls rubble over its door', MANTIS_WHY.night);
        if (burrow.plug >= 1) plan.stage = 'asleep';
      } else if (plan.stage === 'asleep') {
        mantis.depthWant = 1;
        mantis.depthRate = 0.8;
        mantis.say('Asleep behind its plugged door', MANTIS_WHY.night);
        if (!sleeping) {
          plan.wake = (plan.wake ?? 1 + Math.random() * 7) - dt;
          if (plan.wake <= 0) plan.stage = 'open';
        } else if (mantis.order !== 'sleep' && mantis.hunger > 0.75 && mantis.chooseFood(3.2)) plan.stage = 'open';
      } else {
        mantis.depthWant = 0.3;
        burrow.setPlug(burrow.plug - dt / 2.5);
        mantis.say('Unplugs its door', MANTIS_WHY.wake);
        if (burrow.plug <= 0) mantis.begin('home');
      }
    },
  },

  // Rearranges the rubble round its door.
  tidy: {
    enter(mantis) {
      mantis.comeOut(1.6);
      mantis.plan.stage = 'fetch';
      mantis.plan.spot = mantisSpot(mantis, 1.2 * mantis.span, 2.4 * mantis.span, 3);
    },
    leave(mantis) { mantis.dropPebble(); },
    step(mantis) {
      const { plan, burrow } = mantis;
      if (!burrow) { mantis.begin('seek'); return; }
      if (mantis.inside > 0) return;
      mantis.say(plan.stage === 'fetch' ? 'Goes for a bit of rubble' : 'Carries rubble to its door', MANTIS_WHY.rubble);
      const spot = plan.stage === 'fetch' ? plan.spot : burrow.spot(0, 0.75, mantis.stand);
      mantis.walkTo(spot, 'walk');
      if (flatGap(spot, mantis.position) > 0.3 && plan.clock < 14) return;
      if (plan.stage === 'fetch') {
        mantis.takePebble();
        plan.stage = 'bring';
        plan.clock = 0;
      } else mantis.begin('return');
    },
  },

  // To the glass, and one blow on it.
  rap: {
    enter(mantis) {
      mantis.comeOut(3);
      const spot = mantis.plan.spot;
      const halfWidth = TANK.width / 2;
      const halfDepth = TANK.depth / 2;
      // The pane nearest the spot, and the place to stand before it.
      const panes = [[halfWidth - spot.x, halfWidth, null], [halfWidth + spot.x, -halfWidth, null],
        [halfDepth - spot.z, null, halfDepth], [halfDepth + spot.z, null, -halfDepth]];
      const [, x, z] = panes.sort((first, second) => first[0] - second[0])[0];
      const from = mantis.burrow ? mantis.burrow.mouth : mantis.position;
      const along = (mantis.position.x + from.x) / 2;
      const across = (mantis.position.z + from.z) / 2;
      mantis.plan.glass = new THREE.Vector3(x ?? clamp(along, -halfWidth + 1.5, halfWidth - 1.5), 0, z ?? clamp(across, -halfDepth + 1.5, halfDepth - 1.5));
      mantis.plan.glass.y = mantis.world.floorHeight(mantis.plan.glass.x, mantis.plan.glass.z) + mantis.stand;
    },
    step(mantis, dt) {
      const { plan } = mantis;
      if (mantis.inside > 0) return;
      const glass = plan.glass;
      const stand = glass.clone();
      const away = mantis.reach + 0.04;
      if (Math.abs(Math.abs(glass.x) - TANK.width / 2) < 0.01) stand.x -= Math.sign(glass.x) * away;
      else stand.z -= Math.sign(glass.z) * away;
      mantis.say('Goes up to the glass', MANTIS_WHY.rap);
      if (!plan.there) {
        mantis.walkTo(stand, 'hurry', 0.1);
        plan.there = flatGap(stand, mantis.position) < 0.25;
        if (plan.clock > 14) mantis.begin(mantis.burrow ? 'return' : 'seek');
        return;
      }
      mantis.lookToward(glass);
      plan.wait = (plan.wait ?? 0) + dt;
      if (!plan.done) {
        mantis.cockWant = 1;
        const aimed = Math.abs(mantisTurn(mantis.yaw, Math.atan2(glass.x - mantis.position.x, glass.z - mantis.position.z))) < 0.2;
        if (plan.wait > 0.6 && aimed) {
          mantis.blow(glass);
          plan.done = true;
          plan.wait = 0;
        } else if (plan.wait > 4) mantis.begin(mantis.burrow ? 'return' : 'seek');
      } else {
        mantis.say('Raps the glass with a sharp click', MANTIS_WHY.rap);
        if (plan.wait > 1.6) mantis.begin(mantis.burrow ? 'return' : 'seek');
      }
    },
  },

  // Waits by the feeding ring after the lamp has flashed.
  wait: {
    enter(mantis) { mantis.comeOut(2.5); },
    step(mantis, dt) {
      const { plan } = mantis;
      if (mantis.inside > 0) return;
      const ring = mantis.things.feeding.position;
      const spot = new THREE.Vector3().subVectors(mantis.position, ring).setY(0);
      if (spot.lengthSq() < 0.01) spot.set(0, 0, 1);
      spot.setLength(1.8).add(ring);
      if (!plan.there) {
        mantis.walkTo(spot, 'hurry', 0.3);
        plan.there = Math.abs(flatGap(ring, mantis.position) - 1.8) < 0.6;
      } else mantis.lookToward(ring);
      mantis.say('Waits by the feeding ring', MANTIS_WHY.lamp);
      plan.look = (plan.look ?? 0) - dt;
      if (plan.look <= 0) {
        plan.look = 0.35;
        const food = mantis.chooseFood(7);
        if (food) { mantis.begin('hunt', { food }); return; }
      }
      if (plan.clock > 18) {
        mantis.memory.spot = Math.max(0, mantis.memory.spot - 0.1);
        mantis.begin(mantis.burrow ? 'return' : 'seek');
      }
    },
  },

  // Goes to look at something, and tries it with a blow.
  inspect: {
    enter(mantis) { mantis.comeOut(1.8); },
    step(mantis, dt) {
      const { plan } = mantis;
      const home = () => mantis.begin(mantis.burrow ? 'return' : 'seek');
      if (plan.clock > 16) { home(); return; }
      if (mantis.inside > 0) return;
      const entry = plan.entry;
      if (entry && (!mantis.world.solids().includes(entry) || !mantisSettled(entry))) { home(); return; }
      const target = entry ? entry.center : plan.point;
      const stop = entry ? Math.max(entry.radii.x, entry.radii.z) + mantis.reach * 0.9 : 0.8;
      mantis.attendTo(target, 0.3);
      mantis.say(entry ? `Goes to look at ${entry.name}` : 'Comes to see', entry ? MANTIS_WHY.inspect : MANTIS_WHY.watch);
      if (flatGap(target, mantis.position) > stop + 0.15) { mantis.walkTo(target, 'walk', stop); return; }
      mantis.lookToward(target);
      plan.wait = (plan.wait ?? 0) + dt;
      if (entry && !plan.done) {
        mantis.cockWant = plan.wait > 0.5 ? 1 : 0;
        if (plan.wait > 0.9) {
          mantis.blow(target);
          // As hard as it knocks a thing off its door: a flat-lying toy grips.
          entry.thing?.nudge(new THREE.Vector3().subVectors(target, mantis.position).setY(0).normalize().multiplyScalar(3));
          plan.done = true;
          plan.wait = 0;
        }
      } else if (plan.wait > 1.5) home();
    },
  },

  // With no burrow to run to: stock still, clubs ready.
  freeze: {
    step(mantis) {
      const { plan } = mantis;
      mantis.spreadWant = 0.35;
      mantis.say(`Holds still, wary of ${plan.what ?? 'something'}`, 'It has nowhere to go to yet, so it keeps still with its clubs ready.');
      if (plan.clock > plan.seconds) mantis.begin(['seek', 'forage', 'return', 'inspect', 'wait'].includes(plan.then) && mantis.burrow ? 'return' : 'seek');
    },
  },

  // Stands up to another and shows its clubs.
  display: {
    step(mantis) {
      const { plan } = mantis;
      mantis.lookToward(plan.other.position);
      mantis.spreadWant = 1;
      mantis.pitchWant = 0.2;
      mantis.say(`Spreads its clubs at ${plan.other.name}`, MANTIS_WHY.defend);
      if (plan.clock > 3) mantis.begin(mantis.burrow ? 'return' : 'seek');
    },
  },
});

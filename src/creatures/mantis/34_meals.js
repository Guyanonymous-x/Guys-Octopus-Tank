// Hunting, killing with the club, carrying home, smashing shells and eating.

// Shells that have to be broken open with many blows.
const mantisHardShell = (food) => !!food.spec.hard || food.kind === 'snail' || food.spec.family === 'snail' || (food.kind === 'clam' && food.alive);

// Blows needed to open one. Snails: about 86 on average (9 to 460) in the study
// in V2_RESEARCH.md; no figure for clams, so the app takes fewer. A harder
// hitter needs fewer.
function mantisBlowsNeeded(food, force) {
  if (!mantisHardShell(food)) return 0;
  const usual = food.kind === 'clam' ? 46 : 70;
  const spread = Math.exp((Math.random() + Math.random() + Math.random() - 1.5) * 0.9);
  return Math.round(clamp(usual * spread * (900 / force), 9, 170));
}

const MANTIS_MEAT = { crab: '#f3b184', shrimp: '#f7c1b4', fish: '#cfdbe2', clam: '#e79a8e', snail: '#d9bf9c' };

Object.assign(MantisCreature.prototype, {
  wants(food) {
    if (this.strain > 0.5 || food.held || regardOf(this, food.kind) !== 'prey') return false;
    const high = this.floorUnder(food.position);
    // A live fish only when it comes low and near: otherwise it is no use trying.
    if (food.alive && food.spec.swims) return high < 2.4 && flatGap(food.position, this.position) < 6;
    return high < 1.7;                          // it does not climb
  },

  // The explosive last bit of an attack on something quick.
  lunge(target, stop, dt) {
    const awayX = target.x - this.position.x;
    const awayZ = target.z - this.position.z;
    this.yaw = Math.atan2(awayX, awayZ);
    const move = clamp(Math.hypot(awayX, awayZ) - stop, 0, 10 * dt);
    this.position.x += Math.sin(this.yaw) * move;
    this.position.z += Math.cos(this.yaw) * move;
    this.position.y += clamp(target.y - this.position.y, -9 * dt, 9 * dt);
    this.lift = Math.max(0, this.floorUnder(this.position) - this.stand);
    this.mode = 'pounce';
    this.pulse = 1;
  },

  chooseFood(range) {
    if (this.hunger < 0.15 || this.strain > 0.5) return null;
    const food = this.things.tempting(this.position, (piece) => this.wants(piece), this);
    return food && flatGap(food.position, this.position) <= range ? food : null;
  },

  giveUpOn(food, words, why) {
    this.things.shun(food, this, 30);
    this.dropPebble();
    this.say(words, why);
    this.begin(this.burrow ? 'return' : 'seek');
  },

  // Learns that the lamp means food at the ring.
  caught(food) {
    if (food.atSpot && this.cast.clock - this.signalAt < 30) {
      this.memory.spot = Math.min(1, this.memory.spot + 0.28);
      this.signalAt = -999;
    }
  },

  // One blow at prey that is free or held.
  hitFood(food) {
    const plan = this.plan;
    const held = this.meal?.food === food;
    const inReach = flatGap(food.position, this.position) <= this.reach + food.radius * 0.65 + 0.3
      && Math.abs(food.position.y - this.position.y) < 0.85;
    // A live fish is mostly missed; a shrimp often flicks away; a crab seldom.
    const chance = held || !food.alive || food.spec.walk === 0 ? 1 : food.spec.swims ? 0.36 : food.spec.darts ? 0.62 : 0.86;
    this.blow(food.position);
    if (!inReach || Math.random() > chance) {
      plan.misses++;
      if (food.alive && food.flees) food.dodge(this.position);
      else food.startle();
      return;
    }
    if (!held) {
      if (!this.things.claim(food, this)) return;
      this.meal = { food, place: 'front', stage: 'hold' };
      this.caught(food);
    }
    plan.blows++;
    food.struggle = 1;
    if (plan.blows >= (food.spec.swims || food.spec.darts ? 1 : 2)) {
      food.alive = false;
      food.struggle = 0;
      food.fright = 0;
      food.body.rotation.z = food.spec.swims ? Math.PI / 2 : food.spec.deadTurn ?? Math.PI;
      plan.killed = true;
    }
  },

  // A chip or flake of shell, knocked off or pushed out.
  chip(at, colour) {
    this.chipPaint ??= {};
    this.chipPaint[colour] ??= makeFlatMaterial(colour, { side: THREE.DoubleSide });
    const piece = new THREE.Mesh(new THREE.TetrahedronGeometry(0.05 + Math.random() * 0.05), this.chipPaint[colour]);
    piece.position.copy(at).y += 0.1;
    this.scene.add(piece);
    this.things.addScrap(piece, { lift: 0.03, push: this.outward(1.2 + Math.random() * 1.6) });
  },

  // A shove away from the door (or away from itself).
  outward(strength) {
    const way = this.burrow ? this.burrow.out.clone() : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    way.applyAxisAngle(AXIS_UP, (Math.random() - 0.5) * 2.2).multiplyScalar(strength);
    way.y = 0.7;
    return way;
  },

  // A crack on the shell, where it has been struck.
  crack(food) {
    const lid = food.body.userData.lid;
    this.crackPaint ??= new THREE.MeshBasicMaterial({ color: '#2b170f' });
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.16 + Math.random() * 0.14), this.crackPaint);
    const x = (Math.random() - 0.5) * 0.4;
    const z = (Math.random() - 0.5) * 0.3;
    const top = Math.sqrt(Math.max(0.1, 1 - (x / 0.5) ** 2 - (z / 0.4) ** 2));
    if (lid) line.position.set(x, 0.2 * top + 0.008, 0.4 + z);
    else line.position.set(x * food.radius, food.radius * 0.55 * top, z * food.radius);
    line.rotation.y = Math.random() * Math.PI;
    (lid ?? food.body).add(line);
  },

  // What is left over is pushed out of the door.
  clearMeal(food) {
    const { lid, lower, meat, parts } = food.body.userData;
    food.group.updateMatrixWorld(true);
    if (lid) {
      if (meat) meat.visible = false;
      this.things.addScrap(lower, { lift: 0.24, push: this.outward(2.6) });
      if (!lid.userData.off) this.things.addScrap(lid, { lift: 0.26, flip: Math.PI, push: this.outward(2.6) });
    } else if (parts) {
      for (const limb of parts.filter((part) => !part.userData.off).slice(0, 4)) this.things.addScrap(limb, { lift: 0.12, push: this.outward(2.4) });
      this.things.addScrap(food.body, { lift: 0.2, flip: Math.PI, push: this.outward(2.2) });
    } else if (mantisHardShell(food)) {
      this.things.addScrap(food.body, { lift: 0.2, flip: Math.PI, push: this.outward(2.4) });
    } else if (food.spec.swims && food.moving[0] && Math.random() < 0.5) {
      this.things.addScrap(food.moving[0].part, { lift: 0.1, push: this.outward(1.8) });
    }
    this.hunger = Math.max(0, this.hunger - food.spec.meal);
    this.meal = null;
    food.dispose();
  },
});

Object.assign(MANTIS_STATES, {
  // Notice, close in, cock the clubs, strike; again until it is still.
  hunt: {
    enter(mantis) {
      const plan = mantis.plan;
      Object.assign(plan, { stage: 'notice', time: 0, misses: 0, blows: 0, left: 30, killed: false });
      if (mantis.inside > 0) mantis.comeOut(plan.ambush ? 7 : 2.5);
    },
    step(mantis, dt) {
      const { plan } = mantis;
      const food = plan.food;
      const home = () => mantis.begin(mantis.burrow ? 'return' : 'seek');
      if (!food.present) { home(); return; }
      if (food.held && food.holder !== mantis) {
        mantis.say(`Another got the ${food.label} first`);
        home();
        return;
      }
      if (food.boxed || food.dragged) { mantis.say(`Waits for the ${food.label}`, MANTIS_WHY.watch); plan.left -= dt; if (plan.left < 25) home(); return; }
      const held = mantis.meal?.food === food;
      plan.left -= dt;
      plan.time += dt;
      mantis.attendTo(food.position, 0.3);
      const flat = flatGap(food.position, mantis.position);
      const high = mantis.floorUnder(food.position);
      const strikeAt = mantis.reach + food.radius * 0.9;
      const lively = food.alive && food.flees;
      const swimmer = lively && food.spec.swims;
      if (!held && (plan.left <= 0 || flat > 11 || mantis.strain > 0.5 || (!swimmer && high > 2))) {
        mantis.giveUpOn(food, `Gives up on the ${food.label} for now`, food.spec.swims ? MANTIS_WHY.miss : 'It could not get to it.');
        return;
      }
      const step = (stage) => { plan.stage = stage; plan.time = 0; };
      if (mantis.inside > 0.08) { mantis.say(`Comes out after the ${food.label}`, MANTIS_WHY.chase); return; }
      const aim = () => Math.abs(mantisTurn(mantis.yaw, Math.atan2(food.position.x - mantis.position.x, food.position.z - mantis.position.z)));
      const rise = !swimmer && high > 0.55 && flat < 3 ? clamp(food.position.y - mantis.world.floorHeight(food.position.x, food.position.z) - mantis.stand, 0, 2.4) : 0;

      if (plan.stage === 'notice') {
        mantis.lookToward(food.position);
        mantis.say(`Has seen the ${food.label}`, food.kind === 'crab' ? MANTIS_WHY.crab : MANTIS_WHY.watch);
        if (plan.time > (plan.ambush ? 0.05 : 0.6)) step('close');
      } else if (plan.stage === 'close' && swimmer) {
        // A fish: it creeps up underneath, waits for it to come low, and lunges.
        const dy = food.position.y - mantis.position.y;
        if (flat <= strikeAt + 1.45 && dy < 1.8) { step('lunge'); return; }
        if (flat > strikeAt + 1.2) mantis.walkTo(food.position, 'creep', strikeAt + 1);
        else mantis.lookToward(food.position);
        mantis.say(flat > strikeAt + 1.2 ? `Creeps up on the ${food.label}` : `Waits for the ${food.label} to come lower`, MANTIS_WHY.stalk);
      } else if (plan.stage === 'lunge') {
        mantis.cockWant = 1;
        mantis.lunge(food.position, strikeAt * 0.75, dt);
        mantis.say(`Lunges at the ${food.label}`, MANTIS_WHY.miss);
        if (plan.time > 0.2) step('hit');
      } else if (plan.stage === 'close') {
        // Walks up, creeps the last of the way, and rushes what can run.
        const pace = flat < 2.4 ? (lively ? 'dash' : 'walk') : flat < 3.8 && lively ? 'creep' : 'hurry';
        if (flat > strikeAt - 0.05) mantis.walkTo(food.position, pace, strikeAt - 0.12);
        else mantis.lookToward(food.position);
        mantis.swimAt = rise;
        mantis.say(pace === 'dash' ? `Rushes the ${food.label}` : pace === 'creep' ? `Creeps up on the ${food.label}` : `Goes after the ${food.label}`,
          pace === 'dash' ? MANTIS_WHY.chase : pace === 'creep' ? MANTIS_WHY.stalk : food.kind === 'crab' ? MANTIS_WHY.crab : MANTIS_WHY.watch);
        if (flat <= strikeAt && Math.abs(food.position.y - mantis.position.y) < 0.8 && aim() < 0.45) {
          // A shell, or what is already dead, is simply taken home.
          if (mantisHardShell(food) || !food.alive) {
            if (held || mantis.things.claim(food, mantis)) {
              mantis.meal ??= { food, place: 'front', stage: 'hold' };
              mantis.caught(food);
              mantis.begin('carry', { food });
            } else home();
          } else step('cock');
        }
      } else if (plan.stage === 'cock') {
        mantis.lookToward(food.position);
        mantis.cockWant = 1;
        mantis.swimAt = rise;
        if (flat > strikeAt - 0.1) mantis.walkTo(food.position, lively ? 'dash' : 'walk', strikeAt - 0.15);
        mantis.say(`Cocks its clubs at the ${food.label}`, MANTIS_WHY.strike);
        if (plan.time > 0.22) step('hit');
      } else if (plan.stage === 'hit') {
        mantis.swimAt = rise;
        if (swimmer) mantis.lunge(food.position, strikeAt * 0.75, dt);
        mantis.say(`Strikes the ${food.label}`, MANTIS_WHY.strike);
        mantis.hitFood(food);
        step('recover');
      } else {
        mantis.lookToward(food.position);
        mantis.swimAt = held ? 0 : rise;
        if (plan.time < 0.4) return;
        if (plan.killed) mantis.begin('carry', { food });
        else if (plan.misses >= (food.spec.swims ? 3 : food.spec.darts ? 4 : 6)) {
          mantis.giveUpOn(food, `The ${food.label} got away`, food.spec.swims ? MANTIS_WHY.miss : 'It could not land a blow.');
        } else step(held ? 'cock' : 'close');
      }
    },
  },

  // Home with it: a big one dragged backwards, a small one carried.
  carry: {
    enter(mantis) {
      mantis.plan.big = mantis.plan.food.radius >= 0.55 || mantisHardShell(mantis.plan.food);
    },
    step(mantis) {
      const { plan, burrow } = mantis;
      const food = plan.food;
      if (!mantis.meal || mantis.meal.food !== food || !food.present) { mantis.begin(burrow ? 'return' : 'seek'); return; }
      if (!burrow || burrow.built < 1) { mantis.begin('eat', { food }); return; }
      if (mantis.inside >= 1) { mantis.begin('eat', { food }); return; }
      if (mantis.inside > 0) return;
      const porch = burrow.porch(mantis.stand);
      const far = flatGap(porch, mantis.position);
      mantis.say(plan.big ? `Drags the ${food.label} home backwards` : `Carries the ${food.label} home`, MANTIS_WHY.drag);
      if (far > 0.35 && plan.clock < 30) {
        mantis.meal.place = plan.big ? 'drag' : 'front';
        mantis.walkTo(porch, plan.flee ? 'dash' : plan.big ? 'walk' : far > 6 ? 'swim' : 'hurry');
        mantis.backward = plan.big && far < 9;
        mantis.swimAt = !plan.big && far > 6 ? 0.9 : plan.clock > 16 ? 1.6 : 0;
        return;
      }
      // At the door it turns to face out, and backs in.
      mantis.lookToward(burrow.spot(0, 4, 0));
      if (Math.abs(mantisTurn(mantis.yaw, burrow.yaw)) > 0.35 && plan.clock < 34) return;
      mantis.meal.place = 'door';
      mantis.headIn = false;
      mantis.insideWant = 1;
      mantis.insideRate = 1.6;
      mantis.depthWant = 0;
    },
  },

  // Smashes what has a shell, eats, and pushes the rest out.
  eat: {
    enter(mantis) {
      const plan = mantis.plan;
      const food = plan.food;
      plan.need = mantisBlowsNeeded(food, mantis.traits.force);
      plan.stage = plan.need ? 'smash' : 'eat';
      Object.assign(plan, { blows: 0, regrips: 0, cracks: 0, bout: 3 + Math.floor(Math.random() * 5), wait: 0.8, time: 0, morsel: 0, legs: 0 });
      plan.seconds = food.spec.eatSeconds * 2.6;
    },
    leave(mantis) { mantis.peekWant = 0; },
    step(mantis, dt) {
      const { plan, burrow } = mantis;
      const food = plan.food;
      const done = () => mantis.begin(burrow ? 'home' : 'seek');
      if (!food.present || mantis.meal?.food !== food) { done(); return; }
      if (burrow && burrow.built >= 1) {
        if (mantis.inside === 0 && flatGap(burrow.porch(mantis.stand), mantis.position) > 0.6) { mantis.begin('carry', { food }); return; }
        mantis.insideWant = 1;
        mantis.depthWant = 0;
        mantis.peekWant = 0.75;
        mantis.meal.place = 'door';
        mantis.lookToward(food.position);
      } else mantis.lookToward(food.position);
      mantis.attendTo(food.position, 0.3);
      plan.time += dt;
      const meal = mantis.meal;

      if (plan.stage === 'smash') {
        meal.stage = 'hold';
        plan.wait -= dt;
        mantis.cockWant = plan.wait < 0.3 ? 1 : 0.15;
        if (plan.wait <= 0) {
          if (plan.bout > 0) {
            mantis.blow(food.position);
            plan.blows++;
            plan.bout--;
            plan.wait = 0.55 + Math.random() * 0.4;
            food.group.rotation.y += (Math.random() - 0.5) * 0.18;
            if (plan.blows % 8 === 3) mantis.chip(food.position, food.kind === 'clam' ? '#cdb89a' : '#8a6a45');
            if (plan.blows >= plan.need * (plan.cracks + 1) / 4 && plan.cracks < 3) {
              mantis.crack(food);
              plan.cracks++;
            }
          } else {                              // a pause, a new grip, another spot
            plan.wait = 1.1 + Math.random() * 1.6;
            plan.bout = 3 + Math.floor(Math.random() * 5);
            plan.regrips++;
            food.group.rotation.y += (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 1.4);
          }
        }
        const regrip = plan.bout <= 0 || plan.wait > 1.05;
        if (regrip) mantis.chewWant = 1;
        mantis.say(regrip ? `Turns the ${food.label} and takes a new grip` : `Smashes the ${food.label}: blow ${plan.blows}`,
          regrip ? MANTIS_WHY.regrip : MANTIS_WHY.shell);
        if (plan.blows >= plan.need) {
          food.setGap(0.3);
          food.alive = false;
          for (let piece = 0; piece < 3; piece++) mantis.chip(food.position, food.kind === 'clam' ? '#cdb89a' : '#8a6a45');
          plan.stage = 'eat';
          plan.time = 0;
        }
      } else if (plan.stage === 'eat') {
        // A clam's top half is shoved off to one side, out of the way of the meat.
        const { lid } = food.body.userData;
        if (lid && !lid.userData.off && plan.time > 0.25) {
          const way = Math.random() < 0.5 ? 1.9 : -1.9;
          const out = burrow ? burrow.out : new THREE.Vector3(0, 0, 1);
          food.group.updateMatrixWorld(true);
          mantis.things.addScrap(lid, { lift: 0.26, flip: Math.PI, push: new THREE.Vector3(out.z * way, 1.1, -out.x * way) });
        }
        meal.stage = plan.time % 2.4 < 1.2 ? 'bite' : 'eat';
        mantis.chewWant = 1;
        mantis.cockWant = 0.2;
        mantis.say(`Eating the ${food.label}`, MANTIS_WHY.eat);
        plan.morsel -= dt;
        if (plan.morsel <= 0) {
          plan.morsel = 0.35 + Math.random() * 0.3;
          mantis.things.morsels.add(food.position, (target) => mantis.ahead(0.42 * mantis.unit, target), MANTIS_MEAT[food.spec.family ?? food.kind] ?? '#e0b09a', 0.055, 0.5);
        }
        food.body.userData.meat?.scale.set(1.3, 0.3, 1).multiplyScalar(1 - 0.85 * clamp(plan.time / plan.seconds, 0, 1));
        // A crab comes apart leg by leg.
        const parts = food.body.userData.parts;
        if (parts && plan.time > plan.seconds * 0.25 + plan.legs * 0.9 && plan.legs < parts.length - 3) {
          const limb = parts.find((part) => !part.userData.off);
          if (limb) mantis.things.addScrap(limb, { lift: 0.12, push: mantis.outward(1.4 + Math.random() * 1.4) });
          plan.legs++;
        }
        if (plan.time >= plan.seconds) { plan.stage = 'clear'; plan.time = 0; }
      } else {
        meal.stage = 'discard';
        mantis.chewWant = 1;
        mantis.say(`Pushes the bits of the ${food.label} out of the door`, MANTIS_WHY.eat);
        if (plan.time > 0.8) {
          mantis.clearMeal(food);
          done();
        }
      }
    },
  },
});

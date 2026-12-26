// The mantis shrimp as one of the tank's animals: making it, moving it, what it
// senses, what you do to the tank, and what it shows in the panels. What it does
// from moment to moment is a set of states (32_habits.js for its home life,
// 34_meals.js for hunting and eating, 40_fights.js for fights).

// Tank units a second at 100% on the speed slider, for a 13 cm animal.
const MANTIS_PACE = { creep: 0.45, walk: 1.05, hurry: 1.7, swim: 3.1, dash: 4.4 };
const MANTIS_STATES = {};
// From half full to starving in about five minutes: meals are sped up.
const MANTIS_HUNGER_SECONDS = 540;

// Lines that start "Real" or "A related species" or "In relatives" rest on the
// sources in V2_RESEARCH.md; "In this app" says what the app chose.
const MANTIS_WHY = {
  seek: 'Real peacock mantis shrimps live in U-shaped burrows in sand and rubble near rock, so it looks for rock.',
  openSand: 'There is no rock to build by, so it digs in open sand.',
  dig: 'Real peacock mantis shrimps build U-shaped burrows. In this app the digging is much quicker than in life.',
  rubble: 'Real peacock mantis shrimps build with the rubble lying about.',
  turn: 'In this app it goes in head first and turns round, so that it can watch from the door.',
  watch: 'Real mantis shrimps move each eye on its own, and one eye alone can judge distance.',
  smell: 'It flicks its front feelers to sample the water.',
  forage: 'In this app it makes short trips out, stopping to look about.',
  home: 'A related species finds its way straight home after foraging.',
  stalk: 'It creeps up until the prey is within reach of its clubs.',
  chase: 'It rushes in with its paddle legs to get within reach.',
  strike: 'Its club springs out at about 23 metres a second, and the bubble it leaves collapses for a second blow.',
  miss: 'A live fish is quick: in this app it is hard to catch.',
  crab: 'Crabs are the favourite food of the peacock mantis shrimp.',
  drag: 'In this app it takes its catch home to eat it in safety.',
  shell: 'Real mantis shrimps crack shells with many blows: on snails about 86 on average.',
  regrip: 'Real ones turn a shell and switch to another spot when the first will not break.',
  eat: 'It picks the meat out with the small legs by its mouth and pushes the bits out of the door.',
  night: 'In this app it plugs its door with rubble for the night.',
  wake: 'In this app it opens its door again when the light comes back.',
  tap: 'A sudden knock or shape sends it into its burrow.',
  rap: 'Real mantis shrimps can crack aquarium glass. Here the glass holds: only a sharp click.',
  defend: 'Real peacock mantis shrimps live alone and drive others off their burrows.',
  ritual: 'In relatives, two take turns striking each other\'s curled tail; the one that lands more blows wins.',
  octopus: 'Real octopuses sometimes eat mantis shrimps, and are sometimes beaten off by them.',
  lost: 'In relatives, the loser coils up and leaves.',
  moved: 'Its rock was moved, so it digs by another: real ones make new burrows and leave old ones.',
  blocked: 'Something came down on its door, so it moves house.',
  shoved: 'In this app it knocks small things off its door.',
  ordered: 'Real peacock mantis shrimps make new burrows and leave old ones.',
  ill: 'The water is wrong for it: it needs a warm sea, 22 to 28 degrees.',
  lamp: 'Learning the lamp is the app\'s own idea: it has not been tested in mantis shrimps.',
  inspect: 'Play has not been seen in mantis shrimps; in this app it tries a new thing with its clubs.',
  hide: 'It keeps down in its burrow.',
};

const mantisTurn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const mantisStep = (value, target, step) => (value < target ? Math.min(target, value + step) : Math.max(target, value - step));

class MantisCreature extends Creature {
  constructor(cast, record, at) {
    super(cast, 'mantis', record);
    this.traits = record.traits;
    this.size = this.traits.size;              // length in tank units: 1 = 10 cm
    this.unit = this.size / MANTIS_LENGTH;     // design units to tank units
    this.span = this.size / 1.3;               // 1 = the textbook animal
    this.radius = 0.42 * this.size;
    this.stand = 0.225 * this.unit;            // its middle above what it stands on
    this.reach = 0.76 * this.unit;             // where a club lands, ahead of its middle

    this.rig = buildMantis(this.traits, record.seed ?? 0);
    this.rig.root.scale.setScalar(this.unit);
    this.scene.add(this.rig.root);
    this.fx = new MantisFx(this.scene);
    this.tints = [];
    for (const material of this.rig.materials) {
      for (const key of ['color', 'sideColor', 'edgeColor']) {
        const value = material.uniforms[key]?.value;
        if (value) this.tints.push([value, value.clone()]);
      }
    }
    this.paled = 0;

    this.position.copy(at);
    this.lastPosition.copy(at);
    this.yaw = Math.random() * TAU;
    this.pitch = 0;
    this.turned = new THREE.Quaternion();
    this.lastTurned = new THREE.Quaternion();
    this.euler = new THREE.Euler();
    this.goalPoint = new THREE.Vector3();
    this.facePoint = new THREE.Vector3();
    this.focus = new THREE.Vector3();
    this.lift = 0;                             // how far it swims above the floor
    this.hop = 0;                              // seconds left of swimming over something
    this.inside = 0;                           // 0 out on the sand, 1 in its burrow
    this.insideWant = 0;
    this.insideRate = 2;
    this.depth = 0;                            // 0 watching from the door, 1 right down
    this.depthWant = 0;
    this.depthRate = 1.5;
    this.peek = 0;
    this.peekWant = 0;
    this.headIn = false;
    this.side = Math.random() < 0.5 ? 1 : -1;  // which way it goes round things
    this.stuckFor = 0;
    this.still();

    this.pose = { walk: 0, moving: 0, swim: 0, strike: 0, cock: 0, spread: 0, curl: 0, chew: 0, vent: 0, flick: 0, flickSide: 1, hand: 1, blur: false };
    this.blurSteps = 0;
    this.strikeHold = 0;
    this.flickClock = Math.random();
    this.flickTime = 0;
    this.flinch = 0;
    this.pulse = 0;
    this.strikes = 0;                          // how many blows it has struck
    this.eyes = [-1, 1].map((side) => ({ side, yaw: side * 0.4, pitch: 0, roll: 0, yawWant: side * 0.4, pitchWant: 0, rollWant: 0, wait: Math.random(), follow: false }));
    this.attend = { point: new THREE.Vector3(), until: -1 };
    this.feet = this.rig.legs.map(() => new THREE.Vector3());

    this.burrow = null;
    this.ruins = [];
    this.meal = null;                          // { food, place, stage }
    this.pebble = null;
    this.restless = false;
    this.shoves = 0;
    this.houseClock = 0.5;
    this.senseClock = Math.random() * 0.3;
    this.met = new WeakMap();
    this.signalAt = -999;
    this.hunger = clamp(record.state?.hunger ?? 0.45, 0, 1);
    this.memory = { spot: clamp(record.state?.spot ?? 0, 0, 1) };

    this.state = '';
    this.plan = { clock: 0 };
    if (record.state?.burrow) this.restoreBurrow(record.state.burrow);
    this.begin(this.burrow ? 'home' : 'seek');
    this.animate(1 / 60);
    this.lastTurned.copy(this.turned);
  }

  // ---- its home, from before ----
  restoreBurrow(saved) {
    if (![saved.x, saved.z, saved.yaw].every(Number.isFinite)) return;
    const mouth = new THREE.Vector3(saved.x, this.world.floorHeight(saved.x, saved.z), saved.z);
    const out = new THREE.Vector3(Math.sin(saved.yaw), 0, Math.cos(saved.yaw));
    if (!mantisDoorFits(this.world, mouth, out, [])) return;
    const probe = mouth.clone().setY(mouth.y + 0.2);
    const entry = this.world.solids().filter((solid) => mantisSettled(solid) && mantisBigEnough(solid))
      .map((solid) => ({ solid, gap: this.world.gapTo(solid, probe) }))
      .filter((found) => found.gap < 1.6).sort((first, second) => first.gap - second.gap)[0]?.solid ?? null;
    this.burrow = this.makeBurrow({ mouth, out, entry }, 1, saved.seed);
    this.inside = 1;
    this.insideWant = 1;
    this.yaw = this.burrow.yaw;
    this.pitch = 0.55;
    this.position.copy(this.burrow.seat(0));
    this.lastPosition.copy(this.position);
  }

  makeBurrow(site, built, seed = 1 + Math.floor(Math.random() * 9999)) {
    const Home = site.thing ? MantisTube : MantisBurrow;
    return new Home(this.scene, this.world, site, { span: this.span, pieces: this.traits.rubble, built, seed });
  }

  // ---- states ----
  begin(name, data = {}) {
    MANTIS_STATES[this.state]?.leave?.(this);
    this.state = name;
    this.plan = { clock: 0, ...data };
    MANTIS_STATES[name].enter?.(this);
  }

  say(doing, why = '') {
    // Something just tried is told for a few seconds over whatever else it is at.
    if (this.remarkUntil > this.cast?.clock && !this.meal && !this.fighting) [doing, why] = this.remark;
    this.doing = doing;
    this.why = why;
  }

  // A starfish close by gets a tap of a feeler and no more.
  tapStarfish() {
    this.passedOver ??= new WeakSet();
    const star = !this.meal && !this.fighting && this.state !== 'hunt' && this.things.food.find((food) => food.kind === 'starfish'
      && !food.held && !food.boxed && !this.passedOver.has(food) && food.position.distanceTo(this.position) < 3);
    if (!star) return;
    this.passedOver.add(star);
    this.attendTo(star.position, 2.5);
    this.remark = ['Taps the starfish with its feelers and leaves it',
      'Mantis shrimps smash snails, crabs and clams for their meat. A starfish is not prey to them.'];
    this.remarkUntil = this.cast.clock + 4;
    this.say(...this.remark);
  }

  // What a state asks for lasts one step: it asks again each time.
  still() {
    this.goal = null;
    this.face = null;
    this.backward = false;
    this.pace = 'walk';
    this.arrive = 0.12;
    this.swimAt = 0;
    this.spreadWant = 0;
    this.cockWant = 0;
    this.curlWant = 0;
    this.pitchWant = 0;
    this.chewWant = 0;
    this.ventWant = 0;
    this.gait = 'crawl';
    this.mode = 'settle';
  }

  walkTo(point, pace = 'walk', arrive = 0.15) {
    this.goal = this.goalPoint.copy(point);
    this.pace = pace;
    this.arrive = arrive;
    this.mode = pace === 'swim' || pace === 'dash' ? 'swim' : 'crawl';
    if (pace === 'creep') this.gait = 'stalk';
  }

  lookToward(point) { this.face = this.facePoint.copy(point); }

  attendTo(point, seconds = 1) {
    this.attend.point.copy(point);
    this.attend.until = this.cast.clock + seconds;
  }

  comeOut(rate = 2.5) {
    this.insideWant = 0;
    this.insideRate = rate;
    this.headIn = false;
    this.peekWant = 0;
  }

  // ---- where it is ----
  get atHome() { return !!this.burrow && this.burrow.built >= 1 && this.inside > 0.5; }
  get shut() { return this.atHome && this.burrow.plug > 0.7; }
  get hidden() { return this.atHome && (this.depth > 0.75 || this.burrow.plug > 0.7); }
  doorGap(point) { return this.burrow ? flatGap(point, this.burrow.mouth) : Infinity; }
  floorUnder(point) { return point.y - this.world.floorHeight(point.x, point.z); }
  get partOfDay() { return this.things.daylight.part.id; }

  ahead(distance, target = new THREE.Vector3()) {
    const flat = Math.cos(this.pitch) * distance;
    return target.set(this.position.x + Math.sin(this.yaw) * flat, this.position.y + Math.sin(this.pitch) * distance,
      this.position.z + Math.cos(this.yaw) * flat);
  }

  // ---- every step ----
  remember() {
    super.remember();
    this.lastTurned.copy(this.turned);
  }

  think(dt) {
    this.hunger = Math.min(1, this.hunger + dt * this.traits.appetite / MANTIS_HUNGER_SECONDS);
    if (this.meal && !this.meal.food.present) this.meal = null;
    this.keepHouse(dt);
    const fight = this.fighting;
    if (fight) {                                // the fight moves it
      if (fight.phase === 'eat' && fight.loser === this) this.beingEaten(fight.winner, dt);
      return;
    }
    if (this.state === 'fight') this.begin(this.burrow ? 'return' : 'seek');
    this.still();
    if (this.strain > 0.5 && this.meal) this.dropFood();
    this.senseOthers(dt);
    if (this.fighting) return;
    this.plan.clock += dt;
    MANTIS_STATES[this.state].step(this, dt);
  }

  // Lost: it goes limp and is drawn in under whatever is eating it.
  beingEaten(hunter, dt) {
    this.still();
    this.inside = 0;
    this.insideWant = 0;
    this.curlWant = 0.9;
    this.position.lerp(hunter.position, ease(1.3, dt));
    this.lift = Math.max(0, this.floorUnder(this.position) - this.stand);
    this.swimAt = this.lift;
    this.say(`Caught by ${hunter.name}`, MANTIS_WHY.octopus);
  }

  // Looks after the burrow: things fall, tip over, get dragged and taken out.
  keepHouse(dt) {
    for (const ruin of this.ruins) {
      ruin.left -= dt;
      ruin.burrow.setBuilt(Math.min(ruin.burrow.built, ruin.left / 12));
      if (ruin.left <= 0) ruin.burrow.dispose();
    }
    this.ruins = this.ruins.filter((ruin) => ruin.left > 0);
    if (!this.burrow) return;
    this.houseClock -= dt;
    if (this.houseClock > 0) return;
    this.houseClock = 0.5;
    const found = this.burrow.check();
    if (found === 'ok' && !this.burrow.thing && this.state === 'home' && !this.meal && mantisTubeSite(this)) {
      this.moveHouse('It has found a tube: a snugger home than a hole in the sand.');
      return;
    }
    if (found === 'moved') this.restless = true;
    if (found !== 'blocked') { this.shoves = 0; return; }
    if (this.fighting) return;
    const thing = this.burrow.coveredBy?.thing;
    if (thing?.falling) return;                 // wait until it has landed
    if (thing?.toy && !thing.toy.heavy && thing.size3 < 0.9 && this.shoves < 3) {
      this.shoves++;
      thing.nudge(new THREE.Vector3().subVectors(thing.entry.center, this.burrow.mouth).setY(0).normalize()
        .add(this.burrow.out).normalize().multiplyScalar(3));
      this.blow(thing.entry.center);
      this.say(`Knocks ${thing.entry.name} off its door`, MANTIS_WHY.shoved);
      return;
    }
    this.moveHouse(MANTIS_WHY.blocked);
  }

  // Leaves this burrow (it slowly fills in) and goes to dig another.
  moveHouse(why) {
    const old = this.burrow;
    if (!old) return;
    const wasIn = this.inside > 0;
    this.ruins.push({ burrow: old, left: 14 });
    this.burrow = null;
    this.restless = false;
    this.shoves = 0;
    this.dropFood();
    this.dropPebble();
    if (wasIn) {
      // It comes out wherever there is room, digging up through the sand.
      this.inside = 0;
      this.insideWant = 0;
      this.depth = 0;
      this.headIn = false;
      this.position.copy(old.porch(this.stand));
      for (let round = 0; round < 6; round++) {
        const near = this.world.nearestSurface(this.position, { glass: false });
        if (!near.entry || near.gap >= this.radius * 0.6) break;
        this.position.addScaledVector(near.normal, this.radius * 0.6 - near.gap);
      }
      this.world.keepIn(this.position, this.radius * 0.6);
      mantisSand(this.position.x, this.position.z, 16, 1.4);
    }
    this.begin('seek', { why });
  }

  // Spots a new burrow should keep away from.
  keepOff() {
    const spots = this.ruins.map((ruin) => ({ point: ruin.burrow.mouth, keep: 2.5 })); // not where it has just left
    for (const other of this.cast.members) {
      if (other === this) continue;
      if (other.kind === 'mantis' && other.burrow) spots.push({ point: other.burrow.mouth, keep: 5 });
      if (other.kind === 'octopus' && other.body && typeof denSpot === 'function') spots.push({ point: denSpot(this.world, other.body), keep: 4.5 });
      spots.push({ point: other.position, keep: other.radius + 1 });
    }
    return spots;
  }

  // ---- the others, looked at four times a second ----
  senseOthers(dt) {
    this.senseClock -= dt;
    if (this.senseClock > 0) return;
    this.senseClock = 0.25;
    if (this.shut) return;
    this.tapStarfish();
    const now = this.cast.clock;
    let watched = false;
    for (const sensed of this.cast.around(this, 10)) {
      const other = sensed.creature;
      if (sensed.kind === 'urchin' || sensed.kind === 'starfish') continue;
      if (!watched && !this.meal && sensed.distance < 9) {
        watched = true;
        this.attendTo(other.position, 0.6);
      }
      if (other.fighting) continue;
      const since = now - (this.met.get(other) ?? -999);
      const home = this.burrow && this.burrow.built >= 0.5 ? this.burrow : null;
      const atDoor = home ? flatGap(other.position, home.mouth) - other.radius : Infinity;
      const near = flatGap(other.position, this.position) - other.radius - this.radius;
      if (sensed.kind === 'mantis') {
        // It lives alone: whoever's door it is goes for the other.
        const theirs = other.doorGap?.(this.position) ?? Infinity;
        const mine = home ? flatGap(other.position, home.mouth) : Infinity;
        if (since < 30 || !(atDoor < 1.7 * this.span || near < 0.9) || mine > theirs) continue;
        this.met.set(other, now);
        other.met?.set(this, now);
        if (this.cast.startFight(this, other, { clash: 15, display: 3.5, approach: 8 })) return;
        continue;
      }
      const threat = sensed.regard === 'threat' || sensed.kind === 'octopus';
      if (!threat) {
        // Anything else that comes right up to the door gets a blow.
        if (atDoor < 0.5 && this.atHome && since > 25 && this.intrude(other)) return;
        continue;
      }
      if (near < 3.5 && sensed.activity === 'hunting') this.attendTo(other.position, 1);
      if (!(near < 1 || atDoor < 1.1) || since < 18) continue;
      this.met.set(other, now);
      const bold = this.traits.boldness;
      const stands = this.atHome ? Math.random() < 0.25 + 0.75 * bold : near < 0.4 && Math.random() < bold;
      if (stands && this.cast.startFight(this, other)) return;
      this.startle(other.position, 0.6, other.name);
      return;
    }
  }

  intrude(other) {
    this.met.set(other, this.cast.clock);
    return !!this.cast.startFight(this, other, { display: 1.5, clash: 3 });
  }

  // ---- a blow of the club ----
  blow(target = null) {
    const pose = this.pose;
    pose.strike = 1;
    pose.hand = -pose.hand;
    this.blurSteps = 1;                         // too fast to be seen: gone for one frame
    this.strikeHold = 0.12;
    this.strikes++;
    this.mode = 'strike';
    const tip = this.ahead(this.reach);
    tip.y -= 0.06 * this.unit;
    if (target && target.distanceTo(tip) < 1.6) tip.lerp(target, 0.5);
    this.fx.burst(tip, this.span);
    mantisClick();
  }

  // ---- moving ----
  update(dt) {
    if (this.inside > 0 || this.insideWant > 0) this.dwell(dt);
    else this.travel(dt);
    this.pushable = this.inside === 0 && !this.meal;
    this.velocity.subVectors(this.position, this.lastPosition).divideScalar(dt);
    this.animate(dt);
    this.holdMeal(dt);
    this.holdPebble();
    this.fx.update(dt);
    this.pulse = Math.max(0, this.pulse - dt * 1.5);
  }

  // Going into, sitting in and coming out of the burrow.
  dwell(dt) {
    const burrow = this.burrow;
    if (!burrow) {
      this.inside = 0;
      this.insideWant = 0;
      return;
    }
    const porch = burrow.porch(this.stand);
    if (this.inside === 0 && flatGap(porch, this.position) > 0.55) {   // not at the door yet
      this.walkTo(porch, 'hurry');
      this.travel(dt);
      return;
    }
    this.inside = mantisStep(this.inside, this.insideWant, this.insideRate * dt);
    this.depth = mantisStep(this.depth, this.depthWant, this.depthRate * dt);
    this.peek += (this.peekWant - this.peek) * ease(3, dt);
    const share = smooth(0, 1, this.inside);
    const seat = burrow.seat(this.depth, this.peek);
    const x = lerp(porch.x, seat.x, share);
    const y = lerp(porch.y, seat.y, share);
    const z = lerp(porch.z, seat.z, share);
    // Carried there gently, so that nothing jumps when what it wants changes.
    this.position.x += (x - this.position.x) * ease(14, dt);
    this.position.y += (y - this.position.y) * ease(14, dt);
    this.position.z += (z - this.position.z) * ease(14, dt);

    let want = burrow.yaw + (this.headIn ? Math.PI : 0);
    if (!this.headIn) {
      const look = this.face ? clamp(mantisTurn(burrow.yaw, Math.atan2(this.face.x - this.position.x, this.face.z - this.position.z)), -1.1, 1.1)
        : noise1(this.cast.clock * 0.16 + this.size * 7) * 0.45 * (1 - this.depth) * (this.meal ? 0.2 : 1);
      want += look;
    }
    if (this.headIn && this.depth > 0.92) {     // turns round, out of sight
      this.headIn = false;
      this.yaw = burrow.yaw;
      want = burrow.yaw;
    }
    this.yaw += mantisTurn(this.yaw, want) * ease(7, dt);
    const tilt = burrow.level ? this.pitchWant * 0.4
      : this.headIn ? -0.55 : lerp(0.55, 0.18, this.depth) - (this.meal ? 0.25 : 0) + this.pitchWant * 0.4;
    this.pitch += (lerp(0, tilt, share) - this.pitch) * ease(9, dt);
    this.lift = 0;
  }

  // Which way to set off, so as not to walk into a solid thing.
  steer(yaw, distance, speed) {
    const blocked = (turn) => {
      const look = Math.min(distance, this.radius + 0.3);
      const x = this.position.x + Math.sin(yaw + turn) * look;
      const z = this.position.z + Math.cos(yaw + turn) * look;
      const y = this.world.floorHeight(x, z) + this.stand + this.lift + 0.12;
      return !!this.world.blockedBy(this.focus.set(x, y, z), this.radius * 0.42);
    };
    if (speed <= 0 || !blocked(0)) return yaw;
    for (const turn of [0.5, 1, 1.5, 2.1]) {
      for (const way of [this.side, -this.side]) {
        if (blocked(turn * way)) continue;
        this.side = way;
        return yaw + turn * way;
      }
    }
    this.hop = 1.2;                             // no way round: over the top
    return yaw;
  }

  travel(dt) {
    const position = this.position;
    const speed = MANTIS_PACE[this.pace] * this.speedShare * Math.sqrt(this.span);
    let left = 0;
    if (this.goal) {
      const flatX = this.goal.x - position.x;
      const flatZ = this.goal.z - position.z;
      left = Math.hypot(flatX, flatZ);
      if (left > this.arrive) {
        const way = this.steer(Math.atan2(flatX, flatZ), left, speed);
        const facing = way + (this.backward ? Math.PI : 0);
        const turn = mantisTurn(this.yaw, facing);
        const rate = (this.pace === 'dash' ? 11 : 4.5) * dt;
        this.yaw += clamp(turn, -rate, rate);
        const aligned = this.pace === 'dash' ? 1 : clamp(1.2 - Math.abs(mantisTurn(this.yaw, facing)), 0, 1);
        const move = Math.min(left, speed * dt * aligned);
        position.x += Math.sin(way) * move;
        position.z += Math.cos(way) * move;
      }
    } else if (this.face) {
      const turn = mantisTurn(this.yaw, Math.atan2(this.face.x - position.x, this.face.z - position.z));
      this.yaw += clamp(turn, -5 * dt, 5 * dt);
    }

    // Stuck against something for a while: up and over it.
    if (this.goal && left > this.arrive + 0.2) {
      this.stuckFor = Math.hypot(position.x - this.lastPosition.x, position.z - this.lastPosition.z) < speed * dt * 0.2 ? this.stuckFor + dt : 0;
      if (this.stuckFor > 1.6) { this.hop = 1.6; this.stuckFor = 0; }
    } else this.stuckFor = 0;
    this.hop = Math.max(0, this.hop - dt);
    const swim = this.hop > 0 ? Math.max(2.2, this.swimAt) : this.swimAt;
    this.lift += (swim - this.lift) * ease(3, dt);

    const floor = this.world.floorHeight(position.x, position.z);
    let height = floor + this.stand + this.lift;
    const under = this.world.surfaceHeight(position.x, position.z);
    if (under > floor + 0.02 && (under - floor < 0.55 || this.lift > 0.35)) height = Math.max(height, under + this.stand * 0.8);
    position.y += (height - position.y) * ease(this.pace === 'dash' || this.pace === 'swim' ? 6 : 9, dt);
    const near = this.world.nearestSurface(position, { glass: false });
    if (near.entry && near.gap < this.radius * 0.3) position.addScaledVector(near.normal, this.radius * 0.3 - near.gap);
    position.x = clamp(position.x, -TANK.width / 2 + this.radius, TANK.width / 2 - this.radius);
    position.z = clamp(position.z, -TANK.depth / 2 + this.radius, TANK.depth / 2 - this.radius);
    position.y = Math.min(position.y, TANK.height - this.radius);
    this.pitch += (this.pitchWant + clamp((height - position.y) * 0.5, -0.4, 0.4) - this.pitch) * ease(8, dt);
  }

  // ---- how it looks this step ----
  animate(dt) {
    const pose = this.pose;
    const flat = Math.hypot(this.velocity.x, this.velocity.z);
    pose.moving += ((this.inside > 0.3 ? 0 : clamp(flat / 0.3, 0, 1)) - pose.moving) * ease(10, dt);
    pose.walk += Math.min(flat, 2.2) * dt * 14 / this.span;
    pose.swim += ((this.inside === 0 && (this.lift > 0.3 || (this.pace === 'dash' && flat > 1.6)) ? 1 : 0) - pose.swim) * ease(8, dt);
    if (this.strikeHold > 0) this.strikeHold -= dt;
    else pose.strike = Math.max(0, pose.strike - dt * 3);
    pose.cock += (this.cockWant - pose.cock) * ease(14, dt);
    pose.spread += (this.spreadWant - pose.spread) * ease(9, dt);
    pose.curl += (this.curlWant - pose.curl) * ease(8, dt);
    pose.chew += (this.chewWant - pose.chew) * ease(8, dt);
    pose.vent += (this.ventWant - pose.vent) * ease(2, dt);
    pose.blur = this.blurSteps > 0;
    this.blurSteps = Math.max(0, this.blurSteps - 1);

    this.flickClock -= dt;
    if (this.flickClock <= 0 && !this.hidden) {
      this.flickClock = 0.4 + Math.random() * 1.6;
      this.flickTime = 0.18;
      pose.flickSide = Math.random() < 0.5 ? 1 : -1;
    }
    this.flickTime = Math.max(0, this.flickTime - dt);
    pose.flick = this.flickTime > 0 ? Math.sin(Math.PI * this.flickTime / 0.18) : 0;

    this.lookAbout(dt);
    poseMantis(this.rig, pose, this.eyes, this.cast.clock);
    this.flinch = Math.max(0, this.flinch - dt);
    const jerk = this.flinch > 0 ? Math.sin(this.flinch * 70) * this.flinch : 0;
    this.turned.setFromEuler(this.euler.set(-this.pitch - jerk, this.yaw + jerk, 0, 'YXZ'));

    const root = this.rig.root;
    root.position.copy(this.position);
    root.quaternion.copy(this.turned);
    root.updateMatrixWorld(true);
    if (this.inside === 0) this.rig.legs.forEach((leg, index) => leg.foot.getWorldPosition(this.feet[index]));

    // Ill in wrong water, its colours dull.
    if (Math.abs(this.strain - this.paled) > 0.02 || (this.strain === 0 && this.paled !== 0)) {
      this.paled = this.strain;
      const grey = new THREE.Color('#8d8f86');
      for (const [value, base] of this.tints) value.copy(base).lerp(grey, this.strain * 0.55);
    }
  }

  // The eyes dart about, each on its own, and fix on what interests it.
  lookAbout(dt) {
    const shut = this.shut;
    const interested = this.cast.clock < this.attend.until;
    let yawTo = 0;
    let pitchTo = 0;
    if (interested) {
      const head = this.ahead(0.58 * this.unit, this.focus);
      const awayX = this.attend.point.x - head.x;
      const awayZ = this.attend.point.z - head.z;
      yawTo = mantisTurn(this.yaw, Math.atan2(awayX, awayZ));
      pitchTo = Math.atan2(this.attend.point.y - head.y - 0.14 * this.unit, Math.hypot(awayX, awayZ)) - this.pitch;
    }
    for (const eye of this.eyes) {
      eye.wait -= dt;
      if (eye.wait <= 0 && !shut) {
        eye.wait = 0.45 + Math.random() * 1.5;
        eye.follow = Math.random() < 0.72;
        eye.yawWant = eye.side * (Math.random() * 1.5 - 0.35);
        eye.pitchWant = Math.random() * 0.9 - 0.3;
        eye.rollWant = (Math.random() - 0.5) * 1.8;
      }
      const fixed = eye.follow && interested;
      const yaw = fixed ? clamp(yawTo, eye.side > 0 ? -0.6 : -1.4, eye.side > 0 ? 1.4 : 0.6) : eye.yawWant;
      const pitch = fixed ? clamp(pitchTo, -0.7, 0.9) : eye.pitchWant;
      const quick = ease(20, dt);
      eye.yaw += (yaw - eye.yaw) * quick;
      eye.pitch += (pitch - eye.pitch) * quick;
      eye.roll += (eye.rollWant - eye.roll) * ease(9, dt);
    }
  }

  draw(amount) {
    this.rig.root.position.lerpVectors(this.lastPosition, this.position, amount);
    this.rig.root.quaternion.slerpQuaternions(this.lastTurned, this.turned, amount);
  }

  // ---- what it holds ----
  holdMeal(dt) {
    const meal = this.meal;
    if (!meal || !meal.food.present) return;
    const { food } = meal;
    const target = this.focus;
    // Held far enough out that a big shell or crab does not cover its own head.
    if (meal.place === 'door' && this.burrow) {
      this.burrow.spot(0, 0.62 + food.radius * 1.25 / this.burrow.span, food.spec.rest * 0.7 + 0.04, target);
    } else if (meal.place === 'drag') {
      this.ahead(this.reach * 0.8 + food.radius * 1.2, target);
      target.y = this.world.floorHeight(target.x, target.z) + food.spec.rest;
    } else {
      this.ahead(this.reach * 0.85 + food.radius * 0.5, target);
      target.y = Math.max(this.world.floorHeight(target.x, target.z) + food.spec.rest * 0.5, this.position.y - 0.04);
    }
    food.position.lerp(target, ease(14, dt));
  }

  holdPebble() {
    if (!this.pebble) return;
    this.ahead(this.reach * 0.62, this.pebble.position);
    this.pebble.position.y = this.position.y - 0.04 * this.span;
  }

  takePebble() {
    this.dropPebble();
    const geometry = new THREE.DodecahedronGeometry(0.1 * this.span, 0);
    geometry.scale(1.15, 0.75, 1);
    this.pebble = new THREE.Mesh(geometry, makeFlatMaterial(MANTIS_STONE_COLOURS[Math.floor(Math.random() * MANTIS_STONE_COLOURS.length)]));
    this.scene.add(this.pebble);
    this.holdPebble();
  }

  dropPebble() {
    if (!this.pebble) return;
    this.pebble.removeFromParent();
    this.pebble.geometry.dispose();
    this.pebble.material.dispose();
    this.pebble = null;
  }

  holdsFood(food) { return this.meal?.food === food; }

  dropFood() {
    if (!this.meal) return;
    this.things.letGo(this.meal.food);
    this.meal = null;
    if (!this.fighting && ['hunt', 'carry', 'eat'].includes(this.state)) this.begin(this.burrow ? 'return' : 'seek');
  }

  // ---- what you do to the tank ----
  noticeFood(food) {
    if (this.shut) return;
    this.attendTo(food.position, 4);
  }

  noticeModel(entry) {
    if (this.fighting || this.shut) return;
    this.attendTo(entry.center, 5);
    if (this.atHome && this.doorGap(entry.center) < 4.5) this.startle(entry.center, 0.3, entry.name);
    else if (this.state === 'home' && this.order === 'roam' && this.traits.boldness > 0.45) this.plan.newThing = entry;
  }

  callTo(point) {
    this.attendTo(point, 4);
    if (this.fighting || this.order !== 'roam' || this.partOfDay === 'night') return;
    if (['home', 'forage', 'return', 'wait'].includes(this.state) && this.traits.boldness > 0.3) this.begin('inspect', { point: point.clone() });
  }

  tapped(spot) {
    if (this.fighting || this.shut) return;
    const near = flatGap(spot, this.position);
    this.attendTo(spot, 3);
    if (near > 11) return;
    const free = ['home', 'forage', 'return', 'wait', 'inspect'].includes(this.state);
    if (free && near < 8 && this.traits.boldness > 0.62 && Math.random() < 0.55) this.begin('rap', { spot: spot.clone() });
    else if (near < 8) this.startle(spot, 0.35, 'a tap on the glass');
  }

  heardSignal() {
    if (this.fighting || this.shut) return;
    this.signalAt = this.cast.clock;
    this.attendTo(this.things.feeding.lampAt, 4);
    if (this.memory.spot > 0.45 && this.hunger > 0.25 && this.order === 'roam' && this.strain <= 0.5
      && ['home', 'forage', 'return'].includes(this.state) && this.partOfDay !== 'night') this.begin('wait');
  }

  startle(from, level, what) {
    if (this.fighting || this.shut || !this.state) return;
    this.attendTo(from, 3);
    if (level < 0.2 || this.state === 'plug') return;
    const seconds = 2 + level * 7 + Math.random() * 3 * (1.2 - this.traits.boldness);
    if (this.burrow && this.burrow.built >= 1) {
      if (this.atHome) {
        this.dropFoodAtDoor();
        this.begin('hide', { seconds, what });
      } else {
        this.pulse = 1;                         // a flick of the tail
        this.pose.curl = 0.7;
        if (this.state === 'carry') this.plan.flee = true;
        else this.begin('return', { flee: true, what, seconds });
      }
    } else if (this.state !== 'freeze') this.begin('freeze', { seconds: 1 + level * 2, what, then: this.state === 'build' ? 'seek' : this.state });
  }

  // A meal at the door is left lying while it ducks.
  dropFoodAtDoor() {
    if (!this.meal) return;
    this.things.letGo(this.meal.food);
    this.meal = null;
  }

  scare(from, level, what) { this.startle(from, level, what); }

  playNow() {
    if (this.fighting || this.shut || this.strain > 0.5) return;
    const toys = this.things.models.filter((model) => model.toy && !model.toy.heavy && mantisSettled(model.entry));
    toys.sort((first, second) => first.entry.center.distanceToSquared(this.position) - second.entry.center.distanceToSquared(this.position));
    if (toys.length) this.begin('inspect', { entry: toys[0].entry });
  }

  command(order) {
    this.order = order;
    if (this.fighting) return;
    if (order === 'dig') {
      this.order = 'roam';
      if (this.burrow) this.moveHouse(MANTIS_WHY.ordered);
      return;
    }
    if (!this.burrow || this.burrow.built < 1) return;       // it digs first
    if (this.state === 'plug') {
      if (order !== 'sleep') this.plan.stage = 'open';
      return;
    }
    if (order === 'sleep') this.begin(this.atHome ? 'plug' : 'return', this.atHome ? {} : { after: 'plug' });
    else if (order === 'forage') this.begin('forage');
    else if (order === 'watch' || order === 'hide') {
      this.dropFood();
      if (!this.atHome) this.begin('return');
      else this.begin('home');
    } else if (this.state === 'hide') this.begin('home');
  }

  watchesPointer() { return !this.fighting && !this.shut && ['home', 'wait', 'freeze', 'hide'].includes(this.state); }
  watchPointer(spot) { this.attendTo(spot, 0.5); }

  // ---- coming and going ----
  halt() {
    if (this.meal) this.things.letGo(this.meal.food);
    this.meal = null;
    this.dropPebble();
  }

  dispose() {
    this.dropPebble();
    this.rig.root.removeFromParent();
    this.rig.root.traverse((part) => part.geometry?.dispose());
    for (const material of [...this.rig.materials, ...this.rig.lines, ...Object.values(this.chipPaint ?? {})]) material.dispose();
    this.crackPaint?.dispose();
    this.fx.dispose();
    this.burrow?.dispose();
    for (const ruin of this.ruins) ruin.burrow.dispose();
    this.burrow = null;
    this.ruins = [];
  }

  // ---- what others can know of it ----
  activity() {
    if (this.fighting) return 'fighting';
    if (this.state === 'eat') return 'eating';
    if (this.state === 'hunt' || this.state === 'carry') return 'hunting';
    if (this.state === 'build') return 'digging';
    if (this.state === 'plug') return this.shut ? 'sleeping' : 'hiding';
    if (this.state === 'hide') return 'hiding';
    if (Math.hypot(this.velocity.x, this.velocity.z) > 0.2) return this.lift > 0.3 ? 'swimming' : 'crawling';
    return 'resting';
  }

  get focusPoint() {
    if (this.hidden) return this.focus.copy(this.burrow.mouth).setY(this.burrow.mouth.y + 0.2);
    return this.ahead(0.3 * this.unit, this.focus);
  }

  get bodySpheres() {
    if (this.burrow && this.inside > 0.6 && (this.depth > 0.6 || this.burrow.plug > 0.5)) {
      return [{ center: this.burrow.mouth.clone().setY(this.burrow.mouth.y + 0.12), radius: 0.4 * this.span }];
    }
    return [{ center: this.ahead(0.32 * this.unit), radius: 0.3 * this.unit }, { center: this.ahead(-0.4 * this.unit), radius: 0.26 * this.unit }];
  }

  shadowBlobs() {
    if (this.inside > 0.5) return [];
    return this.bodySpheres.map((sphere) => new THREE.Vector4(sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius * 0.85));
  }

  stirPoints() {
    if (this.inside > 0 || this.lift > 0.2 || Math.hypot(this.velocity.x, this.velocity.z) < 0.15) return [];
    const points = this.feet.map((foot) => ({ key: foot, point: foot, radius: 0.05 * this.span }));
    if (this.meal?.place === 'drag') points.push({ key: this.meal, point: this.meal.food.position, radius: 0.28 });
    return points;
  }

  nearness(spot) { return this.position.distanceTo(spot) - this.radius * 0.6; }

  // Waiting still in its door it is hardly noticed, so prey can wander up to it.
  menaceTo(foodKind) {
    if (regardOf(this, foodKind) !== 'prey') return null;
    return this.inside > 0.5 && (this.state === 'home' || this.state === 'plug' || this.state === 'hide') ? null : this;
  }

  // ---- the panels and saving ----
  status() {
    const moving = Math.hypot(this.velocity.x, this.velocity.z) > 0.2;
    const gait = this.shut ? 'behind its plug' : this.inside > 0.5 ? 'in its burrow' : moving ? (this.lift > 0.3 ? 'swimming with its paddle legs' : 'walking') : 'standing';
    return {
      doing: this.doing,
      why: this.strain > 0.5 ? MANTIS_WHY.ill : this.why,
      pace: `${gait} · it is ${hungerWord(this.hunger)} · ${this.things.daylight.part.name}`
        + (this.strain > 0.2 ? ' · ill' : this.health < 0.9 ? ' · hurt' : ''),
      learnt: `What it has learnt about the lamp: ${Math.round(this.memory.spot * 100)}%`,
    };
  }

  saveState() {
    // a tube is not saved: it takes it again when it finds it
    const home = this.burrow && this.burrow.built >= 1 && !this.burrow.thing
      ? { x: this.burrow.mouth.x, z: this.burrow.mouth.z, yaw: this.burrow.yaw, seed: this.burrow.seed } : null;
    return { hunger: this.hunger, spot: this.memory.spot, burrow: home };
  }
}

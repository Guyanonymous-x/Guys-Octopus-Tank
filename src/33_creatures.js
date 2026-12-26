// The animals: the kinds the app knows (each registers itself from its own
// folder in src/creatures), what every animal can be asked, and the cast of
// those in the tank now. Fights are in 34_fights.js. The contract for a new
// kind is in src/creatures/README.md.

const CREATURE_KINDS = new Map();
const hungerWord = (hunger) => (hunger <= 0.15 ? 'full' : hunger < 0.45 ? 'peckish' : hunger < 0.8 ? 'hungry' : 'very hungry');
const HEAL_SECONDS = 240;                  // from nothing back to unhurt
// Water outside what an animal can stand harms it: slowly at first. The app's
// own figures. After HARM_SECONDS in water one step wrong it is at its worst;
// each step is 5 degrees or 5 parts of salt.
const HARM_SECONDS = 480;
const RECOVER_SECONDS = 240;
const WATER_STEP = 5;

function registerCreature(kind) {
  for (const needed of ['kind', 'name', 'create']) {
    if (!kind[needed]) throw new Error(`registerCreature: "${needed}" is missing`);
  }
  const def = {
    plural: `${kind.name.toLowerCase()}s`, order: 10, orders: [], regards: {}, traits: [],
    group: 1, groupWord: 'group', water: null, ...kind,
  };
  if (!def.variants) def.variants = [{ id: def.kind, name: def.name, latin: '' }];
  const variants = def.variants;
  def.variantList = () => (typeof variants === 'function' ? variants() : variants);
  def.records ??= plainRecords(def);
  CREATURE_KINDS.set(def.kind, def);
  return def;
}

const creatureKinds = () => [...CREATURE_KINDS.values()].sort((first, second) => first.order - second.order);

// How one animal regards a kind of animal or of food: 'prey', 'threat',
// 'rival' or 'neutral'. A food file may name its eaters (`eaters: ['octopus']`);
// otherwise it is what the kind says about that food, or about all food.
function regardOf(creature, otherKind, other = null) {
  const def = creature.def;
  // What the kind says itself, else what the other kind says of it (`seenBy`).
  const own = def.regard?.(creature, otherKind, other) ?? def.regards[otherKind] ?? CREATURE_KINDS.get(otherKind)?.seenBy?.[def.kind];
  if (own) return own;
  const food = FOOD_KINDS[otherKind];
  if (!food) return 'neutral';
  if (food.eaters) return food.eaters.includes(def.kind) ? 'prey' : 'neutral';
  return def.regards.food ?? 'neutral';
}

// Saving for a kind that has nothing special to keep: a name, a variant, a seed,
// the traits its sliders set, and whatever saveState() hands back.
function plainRecords(def) {
  const traitsOf = (variant) => (typeof def.traits === 'function' ? def.traits(variant) : def.traits);
  const valuesFor = (variant, seed) => {
    const random = seededRandom(seed * 7919 + 17);
    return Object.fromEntries(traitsOf(variant).map((trait) => {
      if (seed === 0) return [trait.key, held(trait, trait.usual)];
      if (trait.choices) return [trait.key, trait.choices[Math.floor(random() * trait.choices.length)]];
      return [trait.key, held(trait, trait.usual + (random() + random() - 1) * (trait.spread ?? 0))];
    }));
  };
  return {
    format: 'tank-individual',
    variantOf: (record) => record.variant,
    traits: traitsOf,
    fresh(variant, seed = 0) {
      const chosen = variant ?? def.variantList()[0].id;
      return {
        format: 'tank-individual', version: 1, kind: def.kind, id: newId(),
        name: seed === 0 ? `Textbook ${def.name.toLowerCase()}` : NAMES[Math.floor(hashNumber(seed) * NAMES.length) % NAMES.length],
        variant: chosen, seed, traits: valuesFor(chosen, seed), state: null,
      };
    },
    clean(data) {
      if (!data || data.format !== 'tank-individual' || data.kind !== def.kind) throw new Error(`This is not a saved ${def.name.toLowerCase()}.`);
      const variant = def.variantList().some((entry) => entry.id === data.variant) ? data.variant : def.variantList()[0].id;
      return {
        format: 'tank-individual', version: 1, kind: def.kind,
        id: typeof data.id === 'string' && data.id ? data.id.slice(0, 40) : newId(),
        name: String(data.name ?? 'Unnamed').slice(0, 40),
        variant, seed: Number.isFinite(data.seed) ? Math.floor(data.seed) : 1,
        traits: Object.fromEntries(traitsOf(variant).map((trait) => [trait.key, held(trait, data.traits?.[trait.key])])),
        state: data.state && typeof data.state === 'object' ? copyOf(data.state) : null,
        ...(typeof data.group === 'string' ? { group: data.group.slice(0, 40) } : {}),
      };
    },
    capture: (creature) => ({ ...copyOf(creature.record), state: creature.saveState() }),
    describe(record) {
      const marks = [];
      for (const trait of traitsOf(record.variant)) {
        const value = record.traits[trait.key];
        if (trait.choices) {
          if (value !== trait.usual) marks.push([0.5, trait.words ? trait.words(value) : String(value)]);
        } else if (trait.low) {
          const share = Math.abs(value - trait.usual) / (trait.spread || 1);
          if (share > 0.45) marks.push([Math.min(share, 1.4), value < trait.usual ? trait.low : trait.high]);
        }
      }
      return marks.sort((first, second) => second[0] - first[0]).slice(0, 5).map((mark) => mark[1]);
    },
  };
}

// One animal. A kind extends this and overrides what it does differently.
class Creature {
  constructor(cast, kind, record) {
    this.cast = cast;
    this.scene = cast.scene;
    this.world = cast.world;
    this.things = cast.things;
    this.kind = kind;
    this.record = record;
    this.radius = 1;                       // for senses, clicks, shadows and not overlapping
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.lastPosition = new THREE.Vector3();
    this.mode = 'settle';                  // 'swim', 'pounce', 'chase' or 'strike' frightens food further off
    this.gait = 'crawl';                   // 'stalk' while creeping up on something
    this.order = 'roam';
    this.doing = '';
    this.why = '';
    this.pushable = true;
    this.speedShare = 1;                   // the arm speed slider, 1 = 100%
    this.health = 1;                       // 1 = unhurt; heals by itself
    this.fighting = null;                  // the Fight it is in
    this.strain = 0;                       // 0 to 1: how much the water has harmed it
  }

  get def() { return CREATURE_KINDS.get(this.kind); }
  get name() { return this.record?.name ?? this.def.name; }
  get focusPoint() { return this.position; }  // where "follow" looks

  // ---- every step, in this order: remember, think, (food moves), update ----
  remember() { this.lastPosition.copy(this.position); }
  think(dt) {}
  update(dt) {}

  // ---- every frame ----
  draw(amount) {}
  restore() {}
  see(viewer) {}                           // where the person watching is

  // ---- coming and going ----
  halt() {}                                // let go of anything it holds
  dispose() {}                             // take its meshes out of the scene

  // ---- what others can know of it ----
  activity() { return 'resting'; }
  get bodySpheres() { return [{ center: this.position, radius: this.radius }]; }
  shadowBlobs() {
    return this.bodySpheres.map((sphere) => new THREE.Vector4(sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius));
  }
  stirPoints() { return []; }              // [{ key, point, radius }] that stir the sand
  nearness(spot) { return this.position.distanceTo(spot) - this.radius; }
  menaceTo(foodKind) { return regardOf(this, foodKind) === 'prey' ? this : null; }
  shove(offset) { this.position.add(offset); }

  // ---- fighting (34_fights.js runs the order; these are the moves) ----
  canFight() { return this.health > 0.3; }           // free to start one
  stillFighting() { return true; }                   // false if something else took it off
  fightStrength() { return this.radius * 0.5 * this.health; }  // about 1 for a middling octopus
  fightStart(other, fight) {}
  fightApproach(other, dt) {                         // true once close enough
    const toward = new THREE.Vector3().subVectors(other.position, this.position);
    const gap = toward.length();
    if (gap <= this.radius + other.radius + 0.8) return true;
    this.position.addScaledVector(toward.divideScalar(gap), Math.min(gap, 2 * dt));
    return false;
  }
  fightDisplay(other, dt, clock) {}
  fightWilling(other) { return this.fightStrength() > other.fightStrength() * 0.6; }
  fightAttack(other, dt, clock) {                    // returns the harm done this step
    return dt * 0.08 * Math.min(3, this.fightStrength() / Math.max(0.1, other.fightStrength()));
  }
  hurt(harm, by) { this.health = Math.max(0, this.health - harm); }
  givesUp(other) { return this.health < 0.6; }
  fightRetreat(other, dt, clock) {                   // true once it is away
    const away = new THREE.Vector3().subVectors(this.position, other.position).setY(0);
    if (away.lengthSq() < 0.01) away.set(1, 0, 0);
    this.position.addScaledVector(away.normalize(), 2.5 * dt);
    this.world.keepIn(this.position, this.radius);
    return clock > 3;
  }
  canEat(other) { return regardOf(this, other.kind, other) === 'prey'; }
  escapes(hunter, dt) { return false; }              // as prey in its grip: true if it breaks away now
  squareUp(other) {}                                 // stand your ground before it
  giveWay(other) {}                                  // take yourself off
  fightEat(other, dt, clock) { return clock > 4; }   // true once it is eaten
  fightOver(outcome, other, fight) {}                // `fight.winner` says who came out on top

  // ---- the water ----
  // What it can stand: { temperature: [low, high], salinity: [low, high] }, or
  // null for any water.
  waterRange() {
    const { water } = this.def;
    return typeof water === 'function' ? water(this) : water;
  }

  // What is wrong with the water for it now: { steps, words }, or null.
  waterTrouble() {
    const range = this.waterRange();
    if (!range) return null;
    const water = this.world.water();
    const wrong = [];
    let steps = 0;
    const check = (value, limits, low, high, unit) => {
      if (!limits || (value >= limits[0] && value <= limits[1])) return;
      steps += (value < limits[0] ? limits[0] - value : value - limits[1]) / WATER_STEP;
      wrong.push(`${value < limits[0] ? low : high} (it needs ${limits[0]} to ${limits[1]} ${unit})`);
    };
    check(water.temperature, range.temperature, 'too cold', 'too warm', 'degrees C');
    check(water.salinity, range.salinity, 'not salty enough', 'too salty', 'parts salt per thousand');
    return wrong.length ? { steps: Math.min(3, steps), words: wrong.join(' and ') } : null;
  }

  feelWater(dt) {
    const trouble = this.waterTrouble();
    this.strain = trouble ? Math.min(1, this.strain + dt * trouble.steps / HARM_SECONDS)
      : Math.max(0, this.strain - dt / RECOVER_SECONDS);
    this.health = Math.min(this.health, 1 - 0.8 * this.strain);
  }

  // The plain words shown while the water is wrong for it, or ''.
  waterNotice() {
    const trouble = this.waterTrouble();
    if (!trouble) return '';
    const effect = this.strain > 0.5 ? 'It is ill and has stopped eating.' : 'It will harm it if it stays.';
    return `${this.name}: this water is ${trouble.words}. ${effect} Change the water.`;
  }

  // ---- what you do to the tank ----
  noticeFood(food) {}
  noticeModel(entry) {}
  callTo(point, rock) {}
  command(order) { this.order = order; }
  tapped(spot) {}
  heardSignal() {}
  scare(from, level, what) {}
  stoneDropped(model) { this.scare(model.entry.center, 1, 'a big stone'); }
  playNow() {}
  holdsFood(food) { return false; }
  dropFood() {}
  forget(entry) {}                         // stop working at this thing
  watchesPointer() { return false; }
  watchPointer(spot) {}
  setSpeed(share) { this.speedShare = share; }

  // ---- the panels and saving ----
  status() { return { doing: this.doing, why: this.why, pace: this.activity(), learnt: '' }; }
  saveState() { return null; }
  loadState(state) {}
  capture() { return this.def.records.capture(this); }
  // A saved one keeps what it learns without being asked.
  keep() {
    if (!this.record) return;
    const store = readStore();
    const entry = store.list.find((saved) => saved.id === this.record.id);
    if (!entry) return;
    entry.state = this.saveState();
    writeStore(store);
  }
}

// The animals in the tank.
class Cast {
  constructor(scene, world, things) {
    this.scene = scene;
    this.world = world;
    this.things = things;
    this.members = [];
    this.selected = null;
    this.clock = 4;                        // one clock for all; a first octopus spends 4 s settling
    this.speedShare = 1;
    this.viewer = new THREE.Vector3(0, 8, 30);
    this.listeners = [];
    this.fights = [];
  }

  onChange(listener) { this.listeners.push(listener); }
  changed() { for (const listener of this.listeners) listener(); }
  ofKind(kind) { return this.members.filter((member) => member.kind === kind); }

  select(creature) {
    if (!this.members.includes(creature) || this.selected === creature) return;
    this.selected = creature;
    this.changed();
  }

  // Somewhere on open sand, away from the others.
  freeSpot() {
    let best = null;
    let bestGap = -1;
    for (let attempt = 0; attempt < 12; attempt++) {
      const spot = randomSandSpot(this.world, 4);
      const gap = Math.min(30, ...this.members.map((member) => flatGap(member.position, spot)));
      if (gap > bestGap) { best = spot; bestGap = gap; }
    }
    best.y += 2;
    return best;
  }

  // Puts one in. `record` is a saved or fresh individual of that kind.
  add(kind, record = null, { variant, seed = 1 + Math.floor(Math.random() * 99999), at = null, place = null, quiet = false } = {}) {
    const def = CREATURE_KINDS.get(kind);
    if (!def) throw new Error(`This app has no animal called "${kind}".`);
    const own = record ?? def.records.fresh(variant, seed);
    if (this.members.some((member) => member.record?.id === own.id)) own.id = newId();
    const creature = def.create(this, own, at ?? this.freeSpot());
    creature.setSpeed(this.speedShare);
    this.members.splice(place ?? this.members.length, 0, creature);
    this.selected ??= creature;
    if (!quiet) this.changed();
    return creature;
  }

  // What one press of "Add" puts in: one animal, or `group` of them together
  // (a school of squid). Returns them, the first first.
  addGroup(kind, { variant, size, at = null } = {}) {
    const def = CREATURE_KINDS.get(kind);
    if (!def) throw new Error(`This app has no animal called "${kind}".`);
    const count = size ?? def.group;
    if (count <= 1) return [this.add(kind, null, { variant, at })];
    const together = newId();
    const middle = at ?? this.freeSpot();
    const spread = Math.sqrt(count) * 1.4;
    return Array.from({ length: count }, (unused, place) => {
      const record = def.records.fresh(variant, 1 + Math.floor(Math.random() * 99999));
      record.group = together;
      const spot = middle.clone();
      spot.x += (Math.random() - 0.5) * spread * 2;
      spot.y += (Math.random() - 0.5) * 2;
      spot.z += (Math.random() - 0.5) * spread * 2;
      this.world.keepIn(spot, 1);
      return this.add(kind, record, { at: spot, quiet: place < count - 1 });
    });
  }

  // The animal and those that came in with it.
  groupOf(creature) {
    const together = creature.record?.group;
    return together ? this.members.filter((member) => member.record?.group === together) : [creature];
  }

  // Takes out an animal and those that came in with it; never the whole tank.
  removeGroup(creature) {
    const leaving = this.groupOf(creature);
    if (leaving.length >= this.members.length) return false;
    const wasSelected = leaving.includes(this.selected);
    for (const member of leaving) this.takeOut(member);
    if (wasSelected) this.selected = this.members[0];
    this.changed();
    return true;
  }

  takeOut(creature, keep = true) {
    for (const fight of [...this.fights]) if (fight.sides.includes(creature)) fight.end('broken off');
    if (keep) creature.keep();             // what a saved one has learnt goes with it
    creature.halt();                       // put down anything it was holding
    creature.dispose();
    this.members = this.members.filter((member) => member !== creature);
    if (this.selected === creature) this.selected = null;
  }

  // Takes one out. The last one stays: the tank is never empty.
  remove(creature) {
    const place = this.members.indexOf(creature);
    if (place < 0 || this.members.length < 2) return false;
    const wasSelected = this.selected === creature;
    this.takeOut(creature);
    if (wasSelected) this.selected = this.members[Math.min(place, this.members.length - 1)];
    this.changed();
    return true;
  }

  // Another individual in the same place, doing as it was told.
  replace(old, kind, record, { keep = true } = {}) {
    const place = this.members.indexOf(old);
    const at = old.position.clone();
    const order = old.order;
    const same = old.kind === kind;
    const selected = this.selected;
    this.takeOut(old, keep);
    const creature = this.add(kind, record, { at, place, quiet: true });
    if (order !== 'roam' && same) creature.command(order);
    this.selected = selected === old ? creature : selected;
    this.changed();
    return creature;
  }

  // All out, to load a saved tank.
  clear() {
    for (const creature of [...this.members]) this.takeOut(creature, false);
  }

  // What `creature` can sense of the others within `range`, nearest first.
  around(creature, range = Infinity) {
    return this.members.filter((other) => other !== creature)
      .map((other) => ({
        creature: other, kind: other.kind, name: other.name, position: other.position, size: other.radius,
        activity: other.activity(), health: other.health, distance: other.position.distanceTo(creature.position),
        regard: regardOf(creature, other.kind, other), regardsMe: regardOf(other, creature.kind, creature),
      }))
      .filter((sensed) => sensed.distance <= range)
      .sort((first, second) => first.distance - second.distance);
  }

  // Two animals set on each other. Null if either is not free to.
  startFight(first, second, options) {
    if (first === second || !this.members.includes(first) || !this.members.includes(second)) return null;
    if (first.fighting || second.fighting || !first.canFight() || !second.canFight()) return null;
    const fight = new Fight(this, first, second, options);
    this.fights.push(fight);
    fight.begin();
    return fight;
  }

  // ---- the loop ----
  remember() { for (const member of this.members) member.remember(); }

  think(dt) {
    this.clock += dt;
    for (const fight of [...this.fights]) fight.update(dt);
    for (const member of this.members) {
      member.health = Math.min(1, member.health + dt / HEAL_SECONDS);
      member.feelWater(dt);
      member.think(dt);
    }
  }

  update(dt) {
    for (const member of this.members) member.update(dt);
    this.part(dt);
  }

  // Animals do not pass through one another.
  part(dt) {
    for (let one = 0; one < this.members.length; one++) {
      for (let two = one + 1; two < this.members.length; two++) {
        const first = this.members[one];
        const second = this.members[two];
        if (!first.pushable || !second.pushable) continue;
        const room = (first.radius + second.radius) * 0.85;
        const apart = new THREE.Vector3().subVectors(second.position, first.position);
        const gap = apart.length();
        if (gap >= room) continue;
        apart.setY(0);
        if (apart.lengthSq() < 1e-4) apart.set(1, 0, 0);
        apart.setLength((room - gap) * Math.min(1, dt * 3) * 0.5);
        second.shove(apart);
        first.shove(apart.negate());
      }
    }
  }

  draw(amount) { for (const member of this.members) member.draw(amount); }
  restore() { for (const member of this.members) member.restore(); }
  see(viewer) {
    this.viewer.copy(viewer);
    for (const member of this.members) member.see(viewer);
  }

  // The floor shadows are shared out evenly between the animals.
  writeShadows(slots) {
    const share = Math.max(2, Math.floor(slots.length / Math.max(1, this.members.length)));
    let slot = 0;
    for (const member of this.members) {
      const blobs = member.shadowBlobs();
      const count = Math.min(share, blobs.length);
      for (let index = 0; index < count && slot < slots.length; index++) {
        // The first two are the body; the rest are thinned evenly.
        const pick = blobs.length <= share || index < 2 ? index : 2 + Math.floor((index - 2) * (blobs.length - 2) / (count - 2));
        slots[slot++].copy(blobs[pick]);
      }
    }
    while (slot < slots.length) slots[slot++].set(0, -100, 0, 0);
  }

  // ---- what you do, told to whom it concerns ----
  noticeFood(food) { for (const member of this.members) member.noticeFood(food); }
  tapped(spot) { for (const member of this.members) member.tapped(spot); }
  heardSignal() { for (const member of this.members) member.heardSignal(); }
  takeFood(food) { for (const member of this.members) if (member.holdsFood(food)) member.dropFood(); }
  forget(entry) { for (const member of this.members) member.forget(entry); }
  setSpeed(share) {
    this.speedShare = share;
    for (const member of this.members) member.setSpeed(share);
  }
  keep() { for (const member of this.members) member.keep(); }
}

// Breeding (V2_SNAILS_BREEDING_ALGAE.md, decision 5; V2_FACTS_NEW.md, sections
// 1a to 1d and 4): each animal courts, lays or carries eggs, cares for them and
// has young as its real kind does, sped up, with the real times said in words.
// A male and a female are needed, except where the real animal needs none (the
// Malaysian trumpet snail; blackworms split, which their colony does itself).
// What it all looks like is in 89_breeding_looks.js.

const BREED_STORE = 'octopusBreeding';
const BREED = { on: true, mortal: false, pace: 1, clutches: [], clouds: [], broods: [], notes: [], log: [], pairIn: 0, slowIn: 0, size: '' };
try { BREED.on = localStorage.getItem(BREED_STORE) !== 'off'; } catch { /* not allowed: on */ }
// Octopus and cuttlefish die of breeding, so they mate only once their own box is ticked.
const BREED_MORTAL = ['octopus', 'cuttlefish'];
try { BREED.mortal = localStorage.getItem(`${BREED_STORE}Mortal`) === 'on'; } catch { /* not allowed: off */ }

const breedBetween = (low, high) => low + Math.random() * (high - low);
const breedCount = ([low, high]) => low + Math.floor(Math.random() * (high - low + 1));
const breedWord = (word) => word[0].toUpperCase() + word.slice(1);

// How many there may be of each creature born in the tank. Food animals have one
// number for all, under “Most in the tank at once” (things.limits.born).
const BREED_CAP = { cuttlefish: 4, squid: 10, crayfish: 4, freshfish: 14 };
const BREED_CLUTCH_MOST = 16;

function breedLog(kind, what) {
  BREED.log.push({ kind, what });
  if (BREED.log.length > 600) BREED.log.shift();
}

function breedNote(text, seconds = 30) {
  BREED.notes.push({ text, left: seconds });
  if (BREED.notes.length > 6) BREED.notes.shift();
}

function breedCloudAt(at, options) {
  if (BREED.clouds.length >= 10) BREED.clouds.shift().dispose();
  BREED.clouds.push(new BreedCloud(things.scene, at, options));
}

const BREED_EGG_CLOUD = { color: '#f4b69a', count: 70, size: 0.075, rise: 0.22, life: 16 };
const BREED_SPERM_CLOUD = { color: '#f4f4ee', count: 110, size: 0.04, rise: 0.3, spread: 0.5, life: 14 };
const BREED_LARVA_CLOUD = { color: '#efe8d4', count: 120, size: 0.05, rise: 0.35, spread: 0.7, life: 20 };

// ---------------------------------------------------------------- sexes
// A food animal that is eaten or cleared away takes its eggs with it.
{
  const dispose = Food.prototype.dispose;
  Food.prototype.dispose = function () {
    if (this.breed?.mesh) breedEggsOff(this);
    this.standIn?.removeFromParent();             // its shape is shared, not this one's to free
    dispose.call(this);
  };
}

const BREED_HERM = new Set(['peppermint_shrimp', 'skunk_cleaner_shrimp', 'ramshorn']); // each both (the ramshorn: a guess)
const BREED_SEXED = ['octopus', 'cuttlefish', 'squid', 'mantis', 'urchin', 'crayfish', 'freshfish'];
const breedSex = (creature) => creature.record?.traits?.sex ?? 'female';
const breedVariant = (creature) => creature.def.records.variantOf?.(creature.record) ?? creature.record.variant;

// Cuttlefish and squid have the slider already; the others get it here.
{
  const trait = {
    key: 'sex', group: 'Nature', label: 'Sex', choices: ['female', 'male'], usual: 'female',
    basis: 'source', from: 'breedingSex', words: (value) => value,
  };
  INDIVIDUAL_SOURCES.breedingSex = 'These animals are male or female, and breeding takes one of each: V2_FACTS_NEW.md, section 4, and the sources listed there.';
  TRAITS.push({ ...trait });
  for (const kind of ['mantis', 'urchin', 'crayfish', 'freshfish']) {
    const def = CREATURE_KINDS.get(kind);
    if (!def) continue;
    const own = def.traits;
    def.traits = typeof own === 'function' ? (variant) => [...own(variant), { ...trait }] : [...(own ?? []), { ...trait }];
    def.sources = { ...def.sources, breedingSex: INDIVIDUAL_SOURCES.breedingSex };
  }
}

// A second one of a kind comes in as the other sex, so that two make a pair.
{
  const add = Cast.prototype.add;
  Cast.prototype.add = function (kind, record = null, options = {}) {
    let own = record;
    const def = CREATURE_KINDS.get(kind);
    if (!own && def && BREED_SEXED.includes(kind)) {
      const seed = options.seed ?? 1 + Math.floor(Math.random() * 99999);
      own = def.records.fresh(options.variant, seed);
      const variant = def.records.variantOf?.(own) ?? own.variant;
      const same = this.members.filter((member) => member.kind === kind && breedVariant(member) === variant);
      const females = same.filter((member) => breedSex(member) === 'female').length;
      if (females > same.length - females) own.traits.sex = 'male';
      else if (females < same.length - females) own.traits.sex = 'female';
      options = { ...options, seed };
    }
    const creature = add.call(this, kind, own, options);
    if (BREED_SEXED.includes(kind)) breedState(creature);
    return creature;
  };
  // A school never comes in all of one sex.
  const addGroup = Cast.prototype.addGroup;
  Cast.prototype.addGroup = function (kind, options) {
    const group = addGroup.call(this, kind, options);
    if (group.length > 1 && BREED_SEXED.includes(kind) && group.every((one) => breedSex(one) === breedSex(group[0]))) {
      const last = group[group.length - 1];
      last.record.traits.sex = breedSex(last) === 'female' ? 'male' : 'female';
      last.readTraits?.();
    }
    return group;
  };
}

const breedFoods = () => [...things.food.filter((food) => food.present), ...tankLife.snails, ...tankLife.stars];

function breedSexOf(food) {
  if (food.sex) return food.sex;
  if (BREED_HERM.has(food.kind)) return (food.sex = 'both');
  if (food.kind === 'trumpet_snail') return (food.sex = 'female');
  if (!breedRuleFor(food.kind)) return (food.sex = 'none');
  const same = breedFoods().filter((one) => one !== food && one.kind === food.kind && one.sex);
  const females = same.filter((one) => one.sex === 'female').length;
  const males = same.length - females;
  food.sex = females < males ? 'female' : males < females ? 'male' : food.resident || Math.random() < 0.5 ? 'female' : 'male';
  return food.sex;
}

// ---------------------------------------------------------------- the food animals
// how: 'carry' (eggs on her body), 'lay' (on something), 'spawn' (fish, on weed),
// 'water' (let go into the water), 'cloud' (both cast eggs and sperm), 'live'
// (born alive, no male), 'none'. young: 'grow', 'drift' or 'never'.
const BREED_SHRIMP_UNDER = { at: [0, -0.085, -0.17], spread: [0.055, 0.05, 0.19], radius: 0.028 };
const BREED_FOOD = {
  shrimp: { how: 'carry', eggs: '#a9b46a', brood: 70, young: 'drift', under: BREED_SHRIMP_UNDER,
    real: 'She carries her eggs under her tail; the larvae drift off (a guess for this kind).' },
  crab: { how: 'carry', walk: true, eggs: '#e08a2c', brood: 80, young: 'drift', under: { at: [0, -0.08, -0.31], spread: [0.17, 0.09, 0.09], radius: 0.045 },
    real: 'She holds the egg mass under her folded tail for up to 4 months, walks to deeper water and lets the young go at night on a falling tide. They drift, and look like crabs after 4 to 6 weeks.' },
  peppermint_shrimp: { how: 'carry', eggs: '#7fae62', brood: 80, young: 'drift', under: BREED_SHRIMP_UNDER,
    real: 'Each is both male and female. The eggs ride under the tail and the larvae drift off (a guess).' },
  skunk_cleaner_shrimp: { how: 'carry', eggs: '#7fae62', brood: 80, young: 'drift', under: BREED_SHRIMP_UNDER,
    real: 'Each is both male and female. The eggs ride under the tail and the larvae drift off (a guess).' },
  pistol_shrimp: { how: 'carry', eggs: '#b5a55a', brood: 80, young: 'drift', under: BREED_SHRIMP_UNDER,
    real: 'The pair shares a burrow. The larvae drift off (a guess).' },
  spot_prawn: { how: 'carry', eggs: '#c98a3a', brood: 100, young: 'drift', under: BREED_SHRIMP_UNDER,
    real: 'Born male, female by about year 4. She carries the eggs from autumn and they hatch in March or April.' },
  fish: { how: 'spawn', eggs: 'stuck', brood: 80, young: 'grow', count: [3, 5],
    real: 'Each egg trails sticky threads that catch on weed; they hatch in 5 to 20 days, by the temperature.' },
  clam: { how: 'cloud', from: 0.3, real: 'Eggs and sperm go into the water from its tube; the larvae drift and hardly any come back (a guess).' },
  starfish: { how: 'cloud', from: 0.12, arms: true,
    real: 'Eggs and sperm stream from between the arms; the larvae drift and hardly any come back (a guess).' },
  snail: { how: 'water', real: 'A periwinkle lets go capsules of 2 or 3 eggs into the water on spring tides, February to June; the larvae drift.' },
  trochus: { how: 'cloud', from: 0.35, real: 'Casts eggs and sperm into the water; the larvae drift.' },
  turbo: { how: 'cloud', from: 0.4, real: 'Casts eggs and sperm into the water; the larvae drift (a guess).' },
  astraea: { how: 'cloud', from: 0.35, real: 'Casts eggs and sperm into the water; the larvae drift (a guess).' },
  cerith: { how: 'lay', eggs: 'thread', where: 'rock', brood: 90, young: 'drift', real: 'Jelly strings of eggs on rock or glass; the larvae drift off (a guess).' },
  nassarius: { how: 'lay', eggs: 'flat', where: 'glass', brood: 80, young: 'drift', real: 'Small flat capsules on the glass; the larvae drift off (a guess).' },
  tulip: { how: 'lay', eggs: 'vases', where: 'rock', brood: 110, young: 'grow', count: [2, 3],
    real: 'Clumps of white capsules on something hard; the young grow inside, then swim for up to 6 days before settling.' },
  assassin_snail: { how: 'lay', eggs: 'singles', where: 'rock', brood: 100, young: 'grow', count: [1, 3],
    real: 'One egg to a capsule. How long they take is not known; a hatchling is about 3 mm.' },
  ramshorn: { how: 'lay', eggs: 'jelly', where: 'glass', brood: 60, young: 'grow', count: [3, 5],
    real: 'A jelly disc of 5 to 20 young: 18 to 24 days at 20 to 22 degrees C, 10 to 12 days at 25 to 27.' },
  trumpet_snail: { how: 'live', count: [1, 3], real: 'Gives birth to live young, 1 to 2 mm, from a pouch; a female needs no male.' },
  mystery_snail: { how: 'lay', eggs: 'pink', where: 'above', brood: 90, young: 'grow', count: [3, 5],
    real: 'Climbs out and glues a pink clutch of about 200 eggs above the water line; they hatch in 2 to 4 weeks.' },
  nerite: { how: 'lay', eggs: 'sesame', where: 'rock', brood: 240, young: 'never',
    real: 'White capsules like sesame seeds on rock and wood. In fresh water they never hatch: the larvae need salty water.' },
};

// The fresh-water shrimp kinds are sorted by what their food file says of them.
function breedRuleFor(kind) {
  if (BREED_FOOD[kind] !== undefined) return BREED_FOOD[kind];
  const spec = FOOD_KINDS[kind];
  if (!spec?.fresh) return (BREED_FOOD[kind] = null);
  const carry = (eggs, young, real, count) => ({ how: 'carry', eggs, young, real, count, brood: 70, under: BREED_SHRIMP_UNDER });
  let rule;
  if (kind === 'amano_shrimp') {
    rule = carry('#8a7f4a', 'never', 'She carries the eggs, but the larvae die within hours in fresh water: they need salty water.');
  } else if (kind === 'ghost_shrimp') {
    rule = carry('#b9c07e', 'drift', 'Eggs under the tail; tiny larvae drift off (a guess).');
  } else if (kind === 'bamboo_shrimp' || kind === 'vampire_shrimp') {
    rule = { how: 'none', real: 'Its larvae need salty water, so it does not breed in this tank.' };
  } else if (spec.water.temperature[0] >= 27) {
    rule = carry('#d8c27a', 'grow', 'A slow breeder with rather large eggs under the tail; tiny adults hatch (a guess: no larvae).', [1, 2]);
  } else if (kind.includes('tiger') || kind.includes('babaulti') || spec.water.temperature[1] <= 24) {
    rule = carry('#b7a45a', 'grow', 'Eggs under the tail for about 4 weeks (a guess); tiny adults hatch.', [2, 4]);
  } else {
    rule = carry('#d3b93f', 'grow', 'She fans 20 to 60 eggs under her tail for 16 to 21 days; tiny adults appear, with no larvae, and hide in plants.', [3, 5]);
  }
  return (BREED_FOOD[kind] = rule);
}

// How big a young one is beside a grown one.
function breedSize(food, share) {
  const base = FOOD_KINDS[food.kind];
  food.spec = { ...base, rest: base.rest * share, radius: base.radius * share, meal: base.meal * share, scale: (base.scale ?? 1) * share };
  food.radius = food.spec.radius;
  food.body.scale.setScalar(food.spec.scale);
  if (food.crawler) food.crawler.lift = food.spec.rest;
  food.shownShare = share;
}

// A tiny one is drawn as one simple shape: its own model is dozens of parts, and
// a brood of those would cost more than a frame has to spare.
function breedThin(food, thin) {
  if (thin && !food.standIn) {
    const snail = food.spec.family === 'snail';
    const color = food.spec.fresh?.body ?? food.spec.snail?.look?.shell ?? '#b9b08f';
    const shape = breedYoungShape(snail ? 'snail' : food.spec.swims ? 'freshfish' : 'shrimp');
    food.standIn = new THREE.Mesh(shape, breedPaint(color, food.spec.fresh?.alpha ?? 1));
    food.group.add(food.standIn);
    food.body.visible = false;
  } else if (!thin && food.standIn) {
    food.standIn.removeFromParent();
    food.standIn = null;
    food.body.visible = true;
  }
  if (!food.standIn) return;
  if (food.spec.family === 'snail') {
    food.standIn.position.y = -food.spec.rest;
    food.standIn.scale.setScalar(food.radius);
  } else food.standIn.scale.setScalar(food.radius * (food.spec.swims ? 2.2 : 1.9));
}

function breedYoungFood(food, age, grow) {
  food.young = { age, grow };
  const share = 0.28 + 0.72 * clamp(age / grow, 0, 1);
  breedSize(food, share);
  breedThin(food, share < 0.7);
}

// How many more young the tank will take.
function breedRoom() {
  return things.limits.unlimited ? Infinity : Math.max(0, things.limits.born - breedFoods().length);
}

// Young born near `at`; says how many lived to be seen.
function breedBirths(kind, at, count) {
  const born = Math.min(count, breedRoom());
  things.birthing = true;                         // a birth never pushes another animal out
  for (let index = 0; index < born; index++) {
    const spot = at.clone();
    spot.x = clamp(spot.x + (Math.random() - 0.5) * 0.7, -TANK.width / 2 + 0.4, TANK.width / 2 - 0.4);
    spot.z = clamp(spot.z + (Math.random() - 0.5) * 0.7, -TANK.depth / 2 + 0.4, TANK.depth / 2 - 0.4);
    spot.y = Math.max(spot.y, world.floorHeight(spot.x, spot.z) + 0.1);
    const food = things.addFood(kind, true, spot);
    breedYoungFood(food, 0, 150);
  }
  things.birthing = false;
  return born;
}

function breedFoodState(food) {
  return (food.breed ??= { stage: 'idle', t: 0, cool: breedBetween(30, 75), mate: null });
}

function breedIdle(state, cool) {
  state.stage = 'idle';
  state.mate = null;
  state.cool = cool;
  state.t = 0;
  state.spot = null;
}

function breedEggsOn(food, rule) {
  const state = breedFoodState(food);
  breedEggsOff(food);
  const { at, spread, radius } = rule.under;
  state.mesh = breedBeads(rule.eggs, 30, spread, radius, 11 + food.body.id);
  state.mesh.position.set(...at);
  food.body.add(state.mesh);
}

function breedEggsOff(food) {
  const mesh = food.breed?.mesh;
  if (!mesh) return;
  breedFree(mesh);
  food.breed.mesh = null;
}

// Moves a food animal a little toward `target`, over whatever it walks on.
function breedSteer(food, target, speed, dt) {
  const way = target.clone().sub(food.position);
  const crawler = food.crawler;
  if (crawler) {
    if (crawler.on === 'water') return;
    crawler.position.copy(food.position);
    way.projectOnPlane(crawler.normal);
    if (way.lengthSq() < 1e-4) return;
    crawler.heading.copy(way.normalize());
    world.crawl(crawler, speed * dt, dt, { glass: !food.spec.snail?.noGlass });
    food.position.copy(crawler.position);
    return;
  }
  if (!food.spec.swims) way.y = 0;
  if (way.lengthSq() < 1e-4) return;
  way.normalize();
  food.position.addScaledVector(way, speed * dt);
  food.heading = Math.atan2(way.x, way.z);
  food.goal = null;
  world.keepIn(food.position, 0.3);
}

function breedHold(food, at) {
  food.position.copy(at);
  food.lastPosition.copy(at);
  food.crawler?.position.copy(at);
  food.speed = 0;
  food.goal = null;
}

const breedFreeFood = (food) => food.alive && !food.held && !food.boxed && !food.dragged;
const breedGrown = (food) => !food.young;

// Ready to start: grown, free, rested, not after food, and in water that suits it.
function breedFoodReady(food) {
  return breedFreeFood(food) && breedGrown(food) && breedFoodState(food).stage === 'idle' && food.breed.cool <= 0
    && !(food.fright > 0) && !food.seeking && world.suitsFood(food.kind);
}

// Where a female of this kind fixes her eggs.
function breedLayingSpot(food, rule) {
  const near = food.position;
  if (rule.where === 'above') {
    const glass = breedGlass(near);
    return { ...breedGlassSpot(glass, TANK.height - 0.13), glass: { ...glass, h: -0.13 } };
  }
  if (rule.how === 'spawn') return breedWeedSpot(world, near) ?? breedRockSpot(world, near, { height: 0.9, reach: 20 }) ?? breedSandSpot(world, near);
  if (rule.where === 'glass') {
    const glass = breedGlass(near);
    const h = breedBetween(0.9, 2.2);
    return { ...breedGlassSpot(glass, h), glass: { ...glass, h } };
  }
  return breedRockSpot(world, near, { height: 0.7, reach: 10 }) ?? breedSandSpot(world, near);
}

function breedPairFood(female, male, rule) {
  if (rule.how === 'cloud') {
    for (const [one, cloud] of [[female, BREED_EGG_CLOUD], [male, BREED_SPERM_CLOUD]]) {
      if (rule.arms) {
        for (let arm = 0; arm < 5; arm++) {
          const at = one.position.clone().add(new THREE.Vector3(Math.sin(arm / 5 * TAU) * one.radius * 0.6, rule.from, Math.cos(arm / 5 * TAU) * one.radius * 0.6));
          breedCloudAt(at, { ...cloud, count: 24 });
        }
      } else breedCloudAt(one.position.clone().setY(one.position.y + rule.from), cloud);
      breedIdle(breedFoodState(one), breedBetween(260, 420));
    }
    breedLog(female.kind, 'spawned');
    breedNote(`${breedWord(female.spec.name)}: eggs and sperm in the water. ${rule.real}`);
    return;
  }
  Object.assign(female.breed, { stage: 'courted', mate: male, t: 0 });
  Object.assign(male.breed, { stage: 'court', mate: female, t: 0 });
  breedLog(female.kind, 'courting');
}

function breedMatedFood(female, male, rule) {
  breedLog(female.kind, 'mated');
  breedIdle(male.breed, breedBetween(150, 260));
  const state = female.breed;
  state.mate = null;
  if (rule.how === 'carry') {
    state.stage = 'carry';
    state.t = rule.brood;
    state.walked = false;
    breedEggsOn(female, rule);
    breedLog(female.kind, 'eggs');
  } else if (rule.how === 'water') {
    breedCloudAt(female.position.clone().setY(female.position.y + 0.3), { color: '#eadfb8', count: 40, size: 0.085, rise: 0.12, spread: 0.6, life: 20 });
    breedIdle(state, breedBetween(240, 400));
    breedLog(female.kind, 'eggs');
    breedNote(`${breedWord(female.spec.name)}: egg capsules let go. ${rule.real}`);
  } else {
    state.stage = 'toLay';
    state.t = 75;
    state.spot = breedLayingSpot(female, rule);
  }
}

// The eggs a female carries are done with.
function breedRelease(food, rule) {
  breedEggsOff(food);
  const at = food.position.clone();
  if (rule.young === 'grow') {
    const born = breedBirths(food.kind, at, breedCount(rule.count));
    breedLog(food.kind, born ? 'young' : 'full');
    breedNote(born ? `${breedWord(food.spec.name)}: ${born} tiny young. Most of a real brood is eaten or dies.`
      : `${breedWord(food.spec.name)}: the young did not survive; the tank is full.`);
  } else {
    breedCloudAt(at.clone().setY(at.y + 0.25), BREED_LARVA_CLOUD);
    breedLog(food.kind, rule.young === 'never' ? 'died' : 'drifted');
    breedNote(`${breedWord(food.spec.name)}: ${rule.young === 'never' ? 'the larvae are let go and die. ' : 'the young drift off. '}${rule.real}`);
  }
  breedIdle(food.breed, breedBetween(240, 420));
}

// One step of one food animal.
function breedFoodStep(food, rule, dt) {
  const state = breedFoodState(food);
  const pace = dt * BREED.pace;
  if (state.stage === 'idle') {
    state.cool = Math.max(0, state.cool - pace);
    if (rule.how === 'live' && BREED.on && breedFoodReady(food)) {
      const born = breedBirths(food.kind, food.position.clone(), breedCount(rule.count));
      if (born) {
        breedLog(food.kind, 'young');
        breedNote(`${breedWord(food.spec.name)}: ${born} born alive. ${rule.real}`);
      }
      breedIdle(state, breedBetween(200, 320));
    }
    return;
  }
  if (!food.alive) {                              // dead: the eggs go with it
    breedEggsOff(food);
    breedIdle(state, 300);
    return;
  }
  const mate = state.mate;
  if (mate && (!mate.present || !breedFreeFood(mate) || mate.breed?.mate !== food || !breedFreeFood(food))) {
    if (mate.breed?.mate === food) breedIdle(mate.breed, 60);
    breedIdle(state, 60);
    return;
  }
  if (state.stage === 'court') {
    state.t += dt;
    const gap = food.position.distanceTo(mate.position) - food.radius - mate.radius;
    // Fish spawn alongside one another and never touch; both close in.
    const swims = !!food.spec.swims;
    if (gap > (swims ? 1.2 : 0.35)) {
      // A snail courts at its own quickest glide, not at a crab's walk.
      const walk = food.body?.userData?.state?.type?.pace?.hurry ?? (food.crawler ? 0.55 : swims ? 2.2 : 1);
      if (breedFreeFood(food) && !(food.fright > 0) && !food.seeking) breedSteer(food, mate.position, walk, dt);
      if (swims && !(mate.fright > 0)) breedSteer(mate, food.position, 1, dt);
      if (state.t > 120) { breedIdle(mate.breed, 60); breedIdle(state, 60); }
      return;
    }
    state.stage = 'mating';
    state.t = 8;
    mate.breed.hold = mate.position.clone();
    state.hold = food.kind === 'crab' ? mate.position.clone().add(new THREE.Vector3(0, mate.radius * 0.6, 0)) : food.position.clone();
    mate.breed.stage = 'held';
  } else if (state.stage === 'mating') {
    breedHold(food, state.hold);
    breedHold(mate, mate.breed.hold);
    state.t -= pace;
    if (state.t <= 0) breedMatedFood(mate, food, rule);
  } else if (state.stage === 'carry') {
    state.t -= pace;
    if (state.t > 0) return;
    if (rule.walk && !state.walked) {             // a crab takes them to deep water first
      state.walked = true;
      state.stage = 'walk';
      state.t = 30;
      state.spot = { p: new THREE.Vector3(food.position.x, food.position.y, -TANK.depth / 2 + 1.2) };
    } else breedRelease(food, rule);
  } else if (state.stage === 'walk') {
    state.t -= pace;
    if (breedFreeFood(food)) breedSteer(food, state.spot.p, 1, dt);
    if (state.t <= 0 || flatGap(food.position, state.spot.p) < 1) breedRelease(food, rule);
  } else if (state.stage === 'toLay') {
    state.t -= dt;
    if (!state.spot) state.spot = breedLayingSpot(food, rule);
    const near = food.position.distanceTo(state.spot.p) < food.radius + 0.6;
    if (!near && state.t > 0) {
      if (breedFreeFood(food)) breedSteer(food, state.spot.p, rule.where === 'above' ? 0.9 : food.spec.swims ? 1.2 : 0.6, dt);
      return;
    }
    breedClutch({
      type: rule.eggs, kind: food.kind, spots: [state.spot], glass: state.spot.glass ?? null,
      left: rule.brood, young: rule.young, count: rule.count ?? null,
    });
    breedLog(food.kind, 'eggs');
    breedNote(`${breedWord(food.spec.name)}: eggs laid. ${rule.real}`);
    breedIdle(state, breedBetween(260, 420));
  }
}

function breedFoodsStep(dt, pairing) {
  const byKind = new Map();
  for (const food of breedFoods()) {
    const rule = breedRuleFor(food.kind);
    if (!rule || rule.how === 'none') continue;
    breedSexOf(food);
    breedFoodStep(food, rule, dt);
    if (pairing && BREED.on && rule.how !== 'live' && breedFoodReady(food)) {
      if (!byKind.has(food.kind)) byKind.set(food.kind, []);
      byKind.get(food.kind).push(food);
    }
  }
  for (const [kind, ready] of byKind) {
    const rule = breedRuleFor(kind);
    // No use mating for young there is no room for.
    if (rule.young === 'grow' && !breedRoom()) continue;
    while (ready.length > 1) {
      const female = ready.find((food) => food.sex !== 'male');
      const male = female && ready.find((food) => food !== female && food.sex !== 'female');
      if (!male) break;
      ready.splice(ready.indexOf(female), 1);
      ready.splice(ready.indexOf(male), 1);
      breedPairFood(female, male, rule);
    }
  }
}

// ---------------------------------------------------------------- clutches
// { type, kind, spots, glass, share, left (seconds to hatching, or null), young,
//   count, owner (a creature's id), variant, water }
function breedClutch(data) {
  const mine = BREED.clutches.filter((clutch) => clutch.kind === data.kind);
  if (mine.length >= 4) breedDropClutch(mine[0]);
  if (BREED.clutches.length >= BREED_CLUTCH_MOST) breedDropClutch(BREED.clutches.find((clutch) => !clutch.owner) ?? BREED.clutches[0]);
  const water = world.water();
  const clutch = {
    share: 1, left: null, young: null, count: null, owner: null, variant: null, glass: null,
    seed: 1 + Math.floor(Math.random() * 99999), water: { temperature: water.temperature, salinity: water.salinity }, ...data,
  };
  clutch.spots = clutch.spots.map((spot) => ({ p: spot.p.clone(), n: spot.n.clone(), stem: spot.stem }));
  breedDrawClutch(clutch);
  BREED.clutches.push(clutch);
  return clutch;
}

function breedDrawClutch(clutch) {
  if (clutch.look) breedFree(clutch.look.group);
  clutch.look = breedClutchLook(clutch.type, clutch.spots, clutch.seed);
  clutch.look.show(clutch.share);
  things.scene.add(clutch.look.group);
  // Eggs on a rock or a toy go with it when it is moved.
  const surface = world.nearestSurface(clutch.spots[0].p, { glass: false });
  clutch.entry = surface.entry && surface.gap < 0.15 ? surface.entry : null;
  clutch.from = clutch.entry?.center.clone() ?? null;
}

function breedDropClutch(clutch) {
  if (!clutch) return;
  breedFree(clutch.look.group);
  BREED.clutches = BREED.clutches.filter((one) => one !== clutch);
}

const breedShow = (clutch, share) => {
  clutch.share = clamp(share, 0, 1);
  clutch.look.show(clutch.share);
};

function breedHatch(clutch) {
  const at = clutch.spots[0].p.clone().addScaledVector(clutch.spots[0].n, 0.2);
  at.y = Math.min(at.y, TANK.height - 0.5);
  const rule = breedRuleFor(clutch.kind);
  const name = FOOD_KINDS[clutch.kind]?.name ?? CREATURE_KINDS.get(clutch.kind)?.name ?? clutch.kind;
  if (clutch.young === 'grow' && BREED_YOUNG_LOOKS[clutch.kind]) {
    breedAddBrood(clutch.kind, clutch.variant, at, clutch.count ?? 8, clutch.group);
    breedNote(`${breedWord(name)}: the eggs have hatched. Tiny young.`);
    breedLog(clutch.kind, 'young');
  } else if (clutch.young === 'grow') {
    const born = breedBirths(clutch.kind, at, breedCount(clutch.count ?? [1, 2]));
    breedLog(clutch.kind, born ? 'young' : 'full');
    breedNote(born ? `${breedWord(name)}: ${born} hatched.` : `${breedWord(name)}: the young did not survive; the tank is full.`);
  } else if (clutch.young === 'drift') {
    breedCloudAt(at, BREED_LARVA_CLOUD);
    breedLog(clutch.kind, 'drifted');
    breedNote(`${breedWord(name)}: hatched, and the larvae drift off. ${rule?.real ?? ''}`);
  } else {
    breedLog(clutch.kind, 'died');
    breedNote(`${breedWord(name)}: the eggs never hatch. ${rule?.real ?? ''}`);
  }
  breedDropClutch(clutch);
}

function breedClutchesStep(dt) {
  for (const clutch of [...BREED.clutches]) {
    if (clutch.entry && clutch.from) {
      if (!world.rocks.includes(clutch.entry)) clutch.entry = null;
      else {
        const moved = clutch.entry.center.clone().sub(clutch.from);
        if (moved.lengthSq() > 1e-5) {
          for (const spot of clutch.spots) spot.p.add(moved);
          clutch.look.group.position.add(moved);
          clutch.from.copy(clutch.entry.center);
        }
      }
    }
    if (clutch.left === null) continue;
    clutch.left -= dt * BREED.pace;
    if (clutch.left <= 0) breedHatch(clutch);
  }
}

// Once a second: a changed tank or changed water.
function breedClutchesCare() {
  const size = `${TANK.width} ${TANK.depth} ${TANK.height}`;
  const resized = BREED.size && size !== BREED.size;
  BREED.size = size;
  const water = world.water();
  for (const clutch of [...BREED.clutches]) {
    if (clutch.owner && !cast.members.some((member) => member.record.id === clutch.owner)) {
      breedLog(clutch.kind, 'died');
      breedNote('Without their mother to clean and fan them, the octopus eggs have died.');
      breedDropClutch(clutch);
      continue;
    }
    // Stopped half way through laying: what was laid still hatches.
    if (clutch.left === null && !clutch.owner && !cast.members.some((member) => member.breed?.clutch === clutch)) clutch.left = 120;
    if (Math.abs(water.salinity - clutch.water.salinity) > 6 || Math.abs(water.temperature - clutch.water.temperature) > 9) {
      breedLog(clutch.kind, 'died');
      breedNote('The water changed, and some eggs have died.');
      breedDropClutch(clutch);
    } else if (resized && clutch.glass) {
      const h = clutch.glass.h < 0 ? TANK.height + clutch.glass.h : clutch.glass.h;
      clutch.spots = [breedGlassSpot(clutch.glass, h)];
      breedDrawClutch(clutch);
    }
  }
}

// ---------------------------------------------------------------- broods of creatures
function breedAddBrood(kind, variant, at, count, group = null, age = 0) {
  if (BREED.broods.length >= 6) BREED.broods.shift().dispose();
  const color = kind === 'crayfish' ? CRAY_YOUNG_COLOUR[variant] ?? null : null;
  const brood = new BreedBrood(things.scene, world, kind, at, clamp(Math.round(count), 1, 14), color);
  Object.assign(brood, { variant, group, age, grow: 140 });
  BREED.broods.push(brood);
  return brood;
}
const CRAY_YOUNG_COLOUR = { alleni: '#3b6db5', red_swamp: '#8c3a2c' };

// Grown, a few join the animals in the tank; the rest did not survive.
function breedGrownUp(brood) {
  const kind = brood.type;
  const room = Math.max(0, BREED_CAP[kind] - cast.ofKind(kind).length);
  const joining = Math.min(room, brood.young.length, kind === 'freshfish' || kind === 'squid' ? 4 : 2);
  const def = CREATURE_KINDS.get(kind);
  for (let index = 0; index < joining; index++) {
    const record = def.records.fresh(brood.variant, 1 + Math.floor(Math.random() * 99999));
    if (brood.group) record.group = brood.group;
    record.traits.sex = index % 2 ? 'male' : 'female';
    const spot = brood.young[index].at.clone();
    spot.y = Math.min(spot.y + 0.3, TANK.height - 1);
    const young = cast.add(kind, record, { at: spot });
    breedState(young).cool = breedBetween(200, 320);
  }
  breedLog(kind, joining ? 'grown' : 'full');
  breedNote(joining ? `${breedWord(def.name)}: ${joining} of the young have grown up. The rest did not survive, as most do not.`
    : `${breedWord(def.name)}: the young did not survive; there is no room for more.`);
}

function breedBroodsStep(dt) {
  for (const brood of [...BREED.broods]) {
    brood.age += dt * BREED.pace;
    brood.update(dt, brood.age / brood.grow);
    if (brood.age < brood.grow) continue;
    BREED.broods = BREED.broods.filter((one) => one !== brood);
    breedGrownUp(brood);
    brood.dispose();
  }
}

// ---------------------------------------------------------------- the creatures
function breedState(creature) {
  if (!creature.breed) {
    creature.breed = { stage: 'idle', t: 0, cool: breedBetween(20, 55), mate: null };
    breedWatch(creature);
  }
  return creature.breed;
}

// Takes over what an animal does from step to step, and gives it back. A fight
// still runs as it would.
function breedTake(creature, think) {
  const own = Object.getPrototypeOf(creature).think;
  creature.think = function (dt) {
    if (this.fighting) own.call(this, dt);
    else think.call(this, dt);
  };
}
function breedGive(creature) {
  delete creature.think;
  delete creature.draw;
}

const BREED_GUARDED = ['command', 'callTo', 'tapped', 'scare', 'noticeFood', 'noticeModel', 'playNow', 'heardSignal', 'stoneDropped'];
// A brooding or dead animal takes no notice of you.
function breedGuard(creature) {
  for (const name of BREED_GUARDED) creature[name] = () => {};
  if (creature.brain) {
    creature.brain.startle = () => false;
    creature.brain.wants = () => false;
    creature.brain.noHunt = 1e9;
    creature.brain.order = 'roam';
  }
}

const breedCalm = (creature) => !creature.fighting && creature.health > 0.5 && creature.strain <= 0.3
  && !['eating', 'hunting', 'fleeing', 'fighting'].includes(creature.activity());

const BREED_WHY = {
  courtOctopus: 'A male octopus passes his sperm to the female with one special arm.',
  brood: 'A real mother hangs strings of tiny eggs in her den, cleans and fans them for 1 to 3 months (a guess; longer in cold water), eats less and then nothing, and dies as they hatch.',
  fading: 'A male octopus fades and dies within months of mating, or the female kills and eats him.',
  cuttle: 'Real cuttlefish fix black eggs one by one to weed or a stem, over hours to days, and die after the season (a guess for when).',
  squid: 'Bigfin reef squid hang bunches of white, finger-shaped capsules, up to 13 eggs in each; the young hatch early in the morning after about 3 weeks (18 to 20 days at 28 degrees C).',
  mantis: 'A female peacock mantis shrimp holds a ball of eggs in her front limbs, stays in her burrow and cleans and fans it, 10 days to 2 months; she eats little (a guess).',
  cray: 'A crayfish "in berry" carries her eggs on the little legs under her tail, 3 weeks at 23 degrees C to 8 weeks. The young hang on to her through 2 or 3 moults.',
  fish: 'How these small fish breed was not looked up: what is shown is Claude\'s guess.',
  urchin: 'Urchins cast eggs and sperm into the water; the larvae drift and hardly any come back (a guess).',
};

// ---- octopus ----
Object.assign(BEHAVIOURS, {
  breedCourt: {
    situation: 'explore',
    start(brain, detail) {
      brain.plan = { mate: detail.mate, reach: 0 };
      brain.say('Goes to the female', BREED_WHY.courtOctopus);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const mating = brain.creature.breed?.mating;
      octopus.focus.copy(plan.mate.position);
      octopus.faceOn = true;
      if (!mating && flatGap(plan.mate.position, octopus.position) > 2.8) {
        goTo(brain, plan.mate.position.clone().setY(world.floorHeight(plan.mate.position.x, plan.mate.position.z)));
        brain.say('Goes to the female', BREED_WHY.courtOctopus);
        return false;
      }
      octopus.settle();
      plan.reach -= dt;
      if (mating && plan.reach <= 0) {
        plan.reach = 2;
        octopus.reachFor(plan.mate.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 1.9, 'reach');
      }
      brain.say(mating ? 'Mating: holds one special arm out to her' : 'Waits by the female', BREED_WHY.courtOctopus);
      return false;
    },
  },
  breedCourted: {
    situation: 'rest',
    start(brain, detail) {
      brain.plan = { mate: detail.mate };
      brain.octopus.settle();
      brain.say('Watches the male come closer', BREED_WHY.courtOctopus);
    },
    update(brain) {
      const { octopus, plan } = brain;
      octopus.settle();
      octopus.focus.copy(plan.mate.position);
      octopus.faceOn = true;
      brain.say(plan.mate.breed?.mating ? 'Mating' : 'Watches the male come closer', BREED_WHY.courtOctopus);
      return false;
    },
  },
  // In her den with her eggs, until they hatch.
  breedBrood: {
    situation: 'rest',
    start(brain) {
      brain.plan = { home: false, clock: 0, reach: 1 };
      brain.say('Going into her den to lay', BREED_WHY.brood);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const state = brain.creature.breed;
      plan.clock += dt;
      if (!plan.home) {
        brain.say('Going into her den to lay', BREED_WHY.brood);
        if (reachDen(brain) || plan.clock > 30) plan.home = true;
        return false;
      }
      octopus.settle();
      octopus.crouch = 0.55;
      octopus.faceOn = true;
      const eggs = state.clutch?.spots;
      const late = state.stage === 'brooding' && state.t < 50;
      plan.reach -= dt;
      if (eggs && plan.reach <= 0) {
        plan.reach = late ? 0.35 : state.stage === 'laying' ? 1.5 : 4 + Math.random() * 3;
        const spot = eggs[Math.floor(Math.random() * eggs.length)].p;
        octopus.focus.copy(spot);
        octopus.reachFor(spot.clone().add(new THREE.Vector3(0, -0.25, 0)), late ? 0.6 : 1.6, 'reach');
      }
      const words = state.stage === 'laying' ? 'Hanging strings of tiny eggs in her den'
        : late ? 'Grooming herself hard: her time is nearly over'
          : state.stage === 'dying' ? 'Her eggs have hatched. She is dying'
            : 'Guarding her eggs, cleaning and fanning them';
      brain.say(words, BREED_WHY.brood);
      return false;
    },
  },
  breedDead: {
    situation: 'sleep',
    start(brain) {
      brain.octopus.settle();
      brain.say('Has died', '');
    },
    update(brain) {
      const { octopus } = brain;
      octopus.settle();
      tuckArms(octopus, 'sleep');
      octopus.crouch = 1;
      octopus.shutting = 1;
      brain.mood = 'quiet';
      return false;
    },
  },
});

// Strings hang from the side of the rock by her den, or inside the hide.
function breedOctopusSpots(creature) {
  const body = creature.body;
  const den = denSpot(world, body);
  let base = null;
  let out = new THREE.Vector3(0, 0, 1);
  if (body.denHide) base = den.clone().setY(den.y + 1);
  else {
    const rock = breedRockSpot(world, den.clone(), { height: 1.7, reach: 5 });
    if (rock) {
      base = rock.p.clone().addScaledVector(rock.n, 0.12);
      out = rock.n;
    }
  }
  base ??= den.clone().add(new THREE.Vector3(0, 1, -0.8));
  const side = new THREE.Vector3(out.z, 0, -out.x);
  return Array.from({ length: 12 }, (unused, place) => {
    const p = base.clone().addScaledVector(side, (place - 5.5) * 0.09).addScaledVector(out, (place % 3) * 0.06);
    p.y = Math.max(p.y + (place % 2) * 0.09, world.floorHeight(p.x, p.z) + 0.8);
    return { p, n: out.clone() };
  });
}

function breedDie(creature) {
  const state = breedState(creature);
  Object.assign(state, { stage: 'dead', t: 0, mate: null });
  creature.canFight = () => false;
  creature.menaceTo = () => null;
  breedGuard(creature);
  if (creature.brain) {
    creature.dropFood();
    creature.brain.begin('breedDead');
  } else {
    creature.dropFood();
    creature.enter?.('hover');
    breedTake(creature, function (dt) {
      this.stateClock = (this.stateClock ?? 0) + dt;
      this.goal.set(this.position.x, world.surfaceHeight(this.position.x, this.position.z), this.position.z);
      this.ground = true;
      this.speed = 0.5;
      this.face = null;
      this.skinName = 'pale';
      this.pose = 'rest';
    });
  }
  breedLog(creature.kind, 'died');
  breedNote(`${creature.name} has died, as ${creature.def.name.toLowerCase()} parents do after breeding.`, 45);
}

// ---- cuttlefish ----
function breedCuttleThink(dt) {
  const state = this.breed;
  this.stateClock += dt;
  this.hunger = Math.min(1, this.hunger + dt / 700);
  if (this.state !== 'hover') this.enter('hover', {});
  const mate = state.mate;
  this.ground = false;
  this.pose = 'swim';
  this.skinName = 'own';
  this.face = null;
  if (mate) {
    this.face = mate.position;
    if (state.stage === 'court') {
      const ahead = mate.forward(new THREE.Vector3()).setY(0).normalize();
      this.goal.copy(mate.position).addScaledVector(ahead, 1.3 * (mate.size + this.size));
      this.goal.y = mate.position.y;
      this.speed = 1.4;
      this.skinName = state.mating ? 'own' : 'zebra';
      this.pose = state.mating ? 'attend' : 'swim';
      this.say(state.mating ? 'Mating head to head' : 'Courts her in zebra stripes', BREED_WHY.cuttle);
    } else {
      this.goal.copy(this.position);
      this.speed = 0.3;
      this.say(mate.breed?.mating ? 'Mating head to head' : 'Watches the striped male come', BREED_WHY.cuttle);
    }
    return;
  }
  const spot = state.spot;
  if (!spot) {
    this.goal.copy(this.position);
    this.speed = 0.3;
    this.say('Looking for weed to lay on', BREED_WHY.cuttle);
    return;
  }
  this.goal.copy(spot.p).addScaledVector(spot.n, 1.25 * this.size);
  this.goal.y = Math.max(spot.p.y + 0.25, world.surfaceHeight(this.goal.x, this.goal.z) + 0.6);
  this.face = spot.p;
  this.speed = 1.2;
  this.pose = 'attend';
  if (state.stage === 'dying') {
    this.skinName = 'pale';
    this.pose = 'rest';
    this.speed = 0.25;
    this.say('Has laid all her eggs. She is fading and will die', BREED_WHY.cuttle);
  } else this.say(state.stage === 'laying' ? 'Fixing black eggs to the weed one by one' : 'Making for a place to lay', BREED_WHY.cuttle);
}

// ---- mantis shrimp ----
function breedMantisDoor(dt) {
  const state = this.breed;
  this.hunger = Math.min(1, this.hunger + dt * this.traits.appetite / 1500);
  this.keepHouse(dt);
  if (!this.burrow) return;
  this.still();
  this.insideWant = 1;
  this.depthWant = state.stage === 'brood' ? 0.2 : 0;
  this.peekWant = state.stage === 'brood' ? 0.4 : 1;
  if (state.mate) this.lookToward(state.mate.position);
  this.say(state.stage === 'brood' ? 'Holds her ball of eggs in her front limbs, cleaning and fanning it'
    : state.mate?.breed?.mating ? 'Mating at her door' : 'Watches the male at her door', BREED_WHY.mantis);
}

function breedMantisVisit(dt) {
  const state = this.breed;
  this.hunger = Math.min(1, this.hunger + dt * this.traits.appetite / 700);
  this.keepHouse(dt);
  const her = state.mate;
  if (!her?.burrow) return;
  this.still();
  this.comeOut();
  const porch = her.burrow.porch(this.stand).clone();
  if (flatGap(porch, this.position) > 0.9) this.walkTo(porch, 'walk', 0.4);
  this.lookToward(her.position);
  this.say(state.mating ? 'Mating at her door' : 'Goes calling at a female\'s burrow', BREED_WHY.mantis);
}

function breedMantisEggs(creature, on) {
  if (creature.eggMesh) breedFree(creature.eggMesh);
  creature.eggMesh = null;
  if (!on) return;
  const long = creature.size / creature.unit;     // its length in the model's own units
  creature.eggMesh = breedBeads('#e58a6a', 60, [long * 0.11, long * 0.1, long * 0.11], long * 0.028, 5);
  creature.eggMesh.position.set(0, -long * 0.06, long * 0.36);
  creature.rig.root.add(creature.eggMesh);
}

// ---- crayfish ----
function breedCrayHer(dt) {
  const him = this.breed.mate;
  this.hunger = Math.min(1, this.hunger + dt / 700);
  this.pace = 0;
  if (him) this.turnTo(new THREE.Vector3().subVectors(him.position, this.position), dt);
  this.want.raise = 0.2;
  this.want.curl = him?.breed?.mating ? 0.8 : 0.1;
  this.say(him?.breed?.mating ? 'Mating: he holds her and turns her over' : 'Lets the male come to her', BREED_WHY.cray);
}

// While they mate she lies turned over, under him.
function breedCrayDraw(amount) {
  Object.getPrototypeOf(this).draw.call(this, amount);
  if (!this.breed.mate?.breed?.mating) return;
  this.rig.root.rotateZ(Math.PI * 0.9);
  this.rig.root.position.y += 0.2 * this.size;
}

function breedCrayHim(dt) {
  const state = this.breed;
  const her = state.mate;
  this.hunger = Math.min(1, this.hunger + dt / 700);
  this.want.raise = 0.5;
  this.want.open = 0.8;
  if (!her) return;
  if (!state.mating) this.walkTo(her.position, 0.9, dt);
  else {
    this.pace = 0;
    this.turnTo(new THREE.Vector3().subVectors(her.position, this.position), dt);
  }
  this.say(state.mating ? 'Mating: grips her and turns her over' : 'Goes to the female, claws open', BREED_WHY.cray);
}

function breedCrayEggs(creature, stage) {
  if (creature.eggMesh) breedFree(creature.eggMesh);
  creature.eggMesh = null;
  if (stage === 'carry') {
    creature.eggMesh = breedBeads('#3d2b33', 44, [0.07, 0.045, 0.22], 0.022, 9);
  } else if (stage === 'cling') {                 // tiny ones hanging on under her tail
    const items = [];
    const random = seededRandom(21);
    for (let index = 0; index < 12; index++) {
      items.push({
        p: new THREE.Vector3((random() - 0.5) * 0.17, (random() - 0.5) * 0.04 - 0.012, (random() - 0.5) * 0.4),
        s: [0.1, 0.1, 0.1], q: new THREE.Quaternion().setFromAxisAngle(breedUp, (random() - 0.5) * 2),
      });
    }
    const colour = CRAY_YOUNG_COLOUR[creature.variant] ?? BREED_YOUNG_LOOKS.crayfish.color;
    const mesh = new THREE.InstancedMesh(breedYoungShape('crayfish'), breedPaint(colour), items.length);
    const dummy = new THREE.Object3D();
    items.forEach((item, index) => {
      dummy.position.copy(item.p);
      dummy.quaternion.copy(item.q);
      dummy.scale.set(...item.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.frustumCulled = false;
    creature.eggMesh = mesh;
  } else return;
  creature.eggMesh.position.set(0, -0.095, -0.24);
  creature.rig.root.add(creature.eggMesh);
}

// ---- small fresh-water fish ----
function breedFishThink(dt) {
  const state = this.breed;
  this.hunger = Math.min(1, this.hunger + dt / 500);
  this.wait = 5;
  this.state = 'travel';
  const mate = state.mate;
  const loach = this.record.variant === 'kuhli';
  if (mate) {
    if (state.stage === 'court') {
      const ahead = new THREE.Vector3(Math.sin(mate.yaw), 0, Math.cos(mate.yaw));
      this.goal.copy(mate.position).addScaledVector(ahead, mate.look.length * (loach ? 0.1 : 0.4));
      if (loach) this.goal.add(new THREE.Vector3(ahead.z, 0, -ahead.x).multiplyScalar(0.18));
      if (state.mating && !loach && this.position.distanceTo(this.goal) < 0.3) this.yaw = mate.yaw + Math.PI / 2;
      this.doing = state.mating ? (loach ? 'Pairing: wriggling side by side with her' : 'Mating: lies across her nose, in a T') : 'Follows a female';
    } else {
      this.goal.copy(this.position);
      this.doing = mate.breed?.mating ? 'Mating' : 'Swims slowly, a male behind her';
    }
  } else if (state.spot) {
    this.goal.copy(state.spot.p).addScaledVector(state.spot.n, this.look.length * 0.5);
    this.doing = loach ? 'Scattering tiny green eggs in the weed' : 'Sticking eggs on one at a time';
  }
  this.goal.y = Math.max(this.goal.y, this.ground(this.goal.x, this.goal.z));
  this.world.keepIn(this.goal, 0.3);
}

// ---- courtship of the creatures ----
function breedEnd(creature, cool) {
  const state = creature.breed;
  Object.assign(state, { stage: 'idle', t: 0, mate: null, mating: false, cool });
  if (creature.brain) {
    creature.brain.noHunt = 0;
    if (['breedCourt', 'breedCourted'].includes(creature.brain.current)) creature.brain.begin('rest');
    return;
  }
  breedGive(creature);
  if (creature.kind === 'cuttlefish') creature.enter('hover', {});
  if (creature.kind === 'mantis') creature.begin(creature.burrow ? 'return' : 'seek');
  if (creature.kind === 'freshfish') creature.choose();
  if (creature.kind === 'crayfish') creature.begin('walk');
}

function breedStartCourt(female, male) {
  const kind = female.kind;
  female.dropFood?.();
  male.dropFood?.();
  Object.assign(female.breed, { stage: 'courted', mate: male, t: 0, mating: false });
  Object.assign(male.breed, { stage: 'court', mate: female, t: 0, mating: false });
  if (kind === 'octopus') {
    for (const one of [female, male]) {
      one.brain.order = 'roam';
      one.brain.noHunt = 200;
    }
    female.brain.begin('breedCourted', { mate: male });
    male.brain.begin('breedCourt', { mate: female });
  } else if (kind === 'cuttlefish') {
    for (const one of [female, male]) {
      one.enter('hover', {});
      breedTake(one, breedCuttleThink);
    }
  } else if (kind === 'mantis') {
    for (const one of [female, male]) one.halt?.();
    female.pebble = null;
    breedTake(female, breedMantisDoor);
    breedTake(male, breedMantisVisit);
  } else if (kind === 'crayfish') {
    breedTake(female, breedCrayHer);
    breedTake(male, breedCrayHim);
    female.draw = breedCrayDraw;
  } else if (kind === 'freshfish') {
    breedTake(female, breedFishThink);
    breedTake(male, breedFishThink);
  }
  breedLog(kind, 'courting');
}

// How close they must come to mate, and for how long they are at it.
function breedCloseEnough(female, male) {
  if (female.kind === 'octopus') return flatGap(female.position, male.position) < 3.4;
  if (female.kind === 'cuttlefish') return female.position.distanceTo(male.position) < 1.7 * (female.size + male.size) + 0.7;
  if (female.kind === 'mantis') return !!female.burrow && flatGap(male.position, female.burrow.porch(male.stand)) < 1.5;
  if (female.kind === 'crayfish') return flatGap(female.position, male.position) < (female.radius + male.radius) * 0.95 + 0.25;
  return female.position.distanceTo(male.position) < female.look.length * 1.1 + 0.2;
}
const BREED_MATING = { octopus: 22, cuttlefish: 12, mantis: 10, crayfish: 12, freshfish: 8 };

function breedCourtStep(female, male, dt) {
  const state = male.breed;
  state.t += dt;
  if (female.breed.mate !== male || female.fighting || male.fighting
    || (female.brain && (female.brain.current !== 'breedCourted' || male.brain.current !== 'breedCourt'))) {
    breedEnd(male, 60);
    if (female.breed.mate === male) breedEnd(female, 60);
    return;
  }
  if (!state.mating) {
    if (breedCloseEnough(female, male)) {
      state.mating = true;
      state.clock = 0;
    } else if (state.t > 110) {
      breedEnd(male, 90);
      breedEnd(female, 90);
    }
    return;
  }
  state.clock += dt * BREED.pace;
  if (state.clock >= BREED_MATING[female.kind]) breedMated(female, male);
}

function breedMated(female, male) {
  const kind = female.kind;
  breedLog(kind, 'mated');
  const hers = female.breed;
  Object.assign(hers, { mate: null, mating: false, t: 0 });
  if (kind === 'octopus') {
    hers.stage = 'toLay';
    breedEnd(male, 0);
    Object.assign(male.breed, { stage: 'fading', t: 230 });
    breedFade(male);
    breedGuard(female);
    female.brain.begin('breedBrood');
    breedNote(`${female.name} has mated with ${male.name}. Both will die: ${male.name} before long, ${female.name} as her eggs hatch.`, 45);
  } else if (kind === 'cuttlefish') {
    Object.assign(hers, { stage: 'toLay', t: 10, spot: null });
    breedEnd(male, 0);
    Object.assign(male.breed, { stage: 'fading', t: 260 });
    breedNote(`${female.name} has mated with ${male.name}. She will lay her eggs and then die; he dies later.`, 45);
  } else if (kind === 'mantis') {
    Object.assign(hers, { stage: 'brood', t: 140 });
    breedMantisEggs(female, true);
    breedEnd(male, breedBetween(280, 420));
    breedLog(kind, 'eggs');
  } else if (kind === 'crayfish') {
    breedEnd(female, 0);
    Object.assign(female.breed, { stage: 'carry', t: 100 });
    breedCrayEggs(female, 'carry');
    breedEnd(male, breedBetween(280, 420));
    breedLog(kind, 'eggs');
  } else {
    Object.assign(hers, { stage: 'laying', t: 0, spot: breedFishSpot(female), clutch: null });
    breedEnd(male, breedBetween(220, 340));
  }
}

function breedFishSpot(female) {
  const near = female.position;
  const weed = breedWeedSpot(world, near);
  if (weed) return weed;
  if (female.record.variant === 'kuhli') return breedSandSpot(world, near);
  const glass = breedGlass(near);
  const h = breedBetween(0.8, 2);
  return { ...breedGlassSpot(glass, h), glass: { ...glass, h } };
}

// A male octopus after mating: paler by degrees.
function breedFade(male) {
  if (male.fadeWatched) return;
  male.fadeWatched = true;
  const mood = male.brain.moodNow.bind(male.brain);
  male.brain.moodNow = () => (male.breed?.stage === 'fading' && male.breed.t < 150 ? 'quiet' : mood());
}

// What is left of an animal that has died is cleared away after a while.
function breedClearAway(creature) {
  if (cast.members.length < 2) return;
  if (creature.eggMesh) breedFree(creature.eggMesh);
  cast.remove(creature);
}

function breedCreatureStep(creature, dt) {
  const state = breedState(creature);
  const pace = dt * BREED.pace;
  const kind = creature.kind;
  if (state.stage === 'idle') {
    state.cool = Math.max(0, state.cool - pace);
    state.noteLeft = Math.max(0, (state.noteLeft ?? 0) - dt);
    return;
  }
  if (state.stage === 'courted') {
    if (!state.mate || !cast.members.includes(state.mate) || state.mate.breed?.mate !== creature) breedEnd(creature, 60);
    return;
  }
  if (state.stage === 'court') {
    if (!state.mate || !cast.members.includes(state.mate)) breedEnd(creature, 60);
    else breedCourtStep(state.mate, creature, dt);
    return;
  }
  if (state.stage === 'fading') {
    state.t -= pace;
    if (state.t <= 0) breedDie(creature);
    return;
  }
  if (state.stage === 'dead') {
    state.t += pace;
    if (state.t > 35) breedClearAway(creature);
    return;
  }
  if (kind === 'octopus') breedOctopusStep(creature, state, pace);
  else if (kind === 'cuttlefish') breedCuttleStep(creature, state, pace);
  else if (kind === 'squid') breedSquidStep(creature, state, pace);
  else if (kind === 'mantis') {
    state.t -= pace;
    if (state.t > 0) return;
    breedMantisEggs(creature, false);
    const door = creature.burrow ? creature.burrow.porch(creature.stand).clone() : creature.position.clone();
    door.y += 0.3;
    breedCloudAt(door, BREED_LARVA_CLOUD);
    breedLog(kind, 'drifted');
    breedNote(`${creature.name}'s eggs have hatched: the tiny young swim off into open water (a guess for this kind).`);
    breedEnd(creature, breedBetween(300, 460));
  } else if (kind === 'crayfish') breedCrayStep(creature, state, pace);
  else if (kind === 'freshfish') breedFishStep(creature, state, pace);
}

function breedOctopusStep(creature, state, pace) {
  if (creature.brain.current !== 'breedBrood') creature.brain.begin('breedBrood');
  if (state.stage === 'toLay') {
    state.t += pace;
    if (!creature.brain.plan.home && state.t < 40) return;
    state.clutch = breedClutch({ type: 'strings', kind: 'octopus', owner: creature.record.id, spots: breedOctopusSpots(creature), share: 0 });
    Object.assign(state, { stage: 'laying', t: 0 });
    breedLog('octopus', 'eggs');
    breedNote(`${creature.name} is laying strings of tiny eggs in her den.`);
  } else if (state.stage === 'laying') {
    state.t += pace;
    if (state.clutch) breedShow(state.clutch, state.t / 40);
    if (state.t >= 40) Object.assign(state, { stage: 'brooding', t: 200 });
  } else if (state.stage === 'brooding') {
    state.t -= pace;
    if (state.t > 0) return;
    const spots = state.clutch?.spots ?? [{ p: creature.position.clone().setY(creature.position.y + 0.5) }];
    for (const place of [1, 5, 9]) breedCloudAt(spots[place % spots.length].p, { ...BREED_LARVA_CLOUD, count: 90, rise: 0.5, life: 24 });
    breedDropClutch(state.clutch);
    Object.assign(state, { stage: 'dying', t: 14, clutch: null });
    breedLog('octopus', 'drifted');
    breedNote(`${creature.name}'s eggs have hatched. The young are tiny swimmers that drift away in open water; hardly any come back.`, 45);
  } else if (state.stage === 'dying') {
    state.t -= pace;
    if (state.t <= 0) breedDie(creature);
  }
}

function breedCuttleStep(creature, state, pace) {
  if (state.stage === 'toLay') {
    state.t -= pace;
    if (state.t > 0) return;
    state.spot ??= breedWeedSpot(world, creature.position, 40) ?? breedRockSpot(world, creature.position, { height: 1, reach: 30 })
      ?? breedSandSpot(world, creature.position);
    if (!state.clutch) {
      const second = { p: state.spot.p.clone().add(new THREE.Vector3(0.09, -0.12, 0.05)), n: state.spot.n };
      // (the first of the two carries the stem)
      state.clutch = breedClutch({
        type: 'grapes', kind: 'cuttlefish', spots: [state.spot, second], share: 0, young: 'grow', count: 9,
        variant: creature.record.variant,
      });
    }
    Object.assign(state, { stage: 'laying', t: 0, going: 0 });
  } else if (state.stage === 'laying') {
    state.going += pace;
    if (creature.position.distanceTo(state.spot.p) > 2.2 * creature.size + 0.6 && state.going < 45) return;
    state.t += pace;
    if (!state.clutch || !BREED.clutches.includes(state.clutch)) Object.assign(state, { stage: 'dying', t: 40, clutch: null });
    else {
      breedShow(state.clutch, state.t / 53);
      if (state.t < 53) return;
      state.clutch.left = 150;
      Object.assign(state, { stage: 'dying', t: 60, clutch: null });
      breedLog('cuttlefish', 'eggs');
      breedNote('Cuttlefish: the black eggs are all on the weed. They hatch in 1 to 3 months in life (a guess), into tiny cuttlefish.');
    }
  } else if (state.stage === 'dying') {
    state.t -= pace;
    if (state.t <= 0) breedDie(creature);
  }
}

function breedSquidStep(creature, state, pace) {
  if (state.stage === 'toLay') {
    state.t -= pace;
    if (state.t > 0) return;
    const spot = breedWeedSpot(world, creature.position, 40) ?? breedRockSpot(world, creature.position, { height: 1.2, reach: 30 })
      ?? breedSandSpot(world, creature.position);
    const spots = [0, 1, 2, 3, 4].map((place) => ({
      p: spot.p.clone().add(new THREE.Vector3((place - 2) * 0.13, (place % 2) * 0.1, (place % 3 - 1) * 0.1)), n: spot.n,
    }));
    if (spot.stem !== undefined) spots.unshift({ ...spot });
    Object.assign(state, {
      stage: 'laying', t: 0, going: 0, spot,
      clutch: breedClutch({
        type: 'fingers', kind: 'squid', spots, share: 0, young: 'grow', count: 9,
        variant: creature.record.variant, group: creature.record.group ?? null,
      }),
    });
  } else if (state.stage === 'laying') {
    state.going += pace;
    if (creature.position.distanceTo(state.spot.p) > creature.length + 0.9 && state.going < 45) return;
    state.t += pace;
    if (state.clutch && BREED.clutches.includes(state.clutch)) {
      breedShow(state.clutch, state.t / 18);
      if (state.t < 18) return;
      state.clutch.left = 130;
      breedLog('squid', 'eggs');
      breedNote('Bigfin reef squid: bunches of white egg capsules are hung up. ' + 'They hatch in about 3 weeks in life.');
    }
    breedEnd(creature, breedBetween(380, 520));
  }
}

// The squid court and mate in their own way (60_social.js); she lays afterwards.
function breedSquidWatch(squid) {
  const state = breedState(squid);
  if (!BREED.on) squid.courtIn = Math.max(squid.courtIn, 30);
  else if (state.stage === 'idle' && state.cool <= 0 && squid.social?.role === 'mating' && squid.social.female) {
    Object.assign(state, { stage: 'toLay', t: 22 });
    breedLog('squid', 'mated');
  }
}

// After its own thoughts, a squid that is laying makes for the place.
function breedSquidLeads(squid) {
  if (squid.breedPatched) return;
  squid.breedPatched = true;
  const think = squid.think;
  squid.think = function (dt) {
    think.call(this, dt);
    const state = this.breed;
    if (state?.stage !== 'laying' || this.fighting || this.alarmed) return;
    const goal = state.spot.p.clone().addScaledVector(state.spot.n, this.length * 0.7);
    goal.y = Math.max(goal.y + 0.3, world.surfaceHeight(goal.x, goal.z) + 0.8);
    const away = goal.sub(this.position);
    this.desire.copy(away).clampLength(0, 1.6);
    if (away.length() > 1) this.faceTravel(this.desire);
    this.say('Hanging up bunches of egg capsules', BREED_WHY.squid);
  };
}

function breedCrayStep(creature, state, pace) {
  if (creature.act !== 'hunt' && creature.act !== 'eat') {
    creature.act = 'hide';
    creature.actFor = 2;
  }
  state.t -= pace;
  if (state.t > 0) return;
  if (state.stage === 'carry') {
    Object.assign(state, { stage: 'cling', t: 55 });
    breedCrayEggs(creature, 'cling');
    breedLog('crayfish', 'hatched');
    breedNote(`${creature.name}'s eggs have hatched. The tiny young hang on to her.`);
  } else {
    breedCrayEggs(creature, null);
    breedAddBrood('crayfish', creature.record.variant, creature.position.clone(), 9);
    breedLog('crayfish', 'young');
    breedNote('Crayfish: the young have let go and walk about on their own.');
    breedIdle(state, breedBetween(380, 520));
  }
}

function breedFishStep(creature, state, pace) {
  if (!state.spot) state.spot = breedFishSpot(creature);
  if (!Object.hasOwn(creature, 'think')) breedTake(creature, breedFishThink);
  const near = creature.position.distanceTo(state.spot.p) < creature.look.length + 0.5;
  state.going = (state.going ?? 0) + pace;
  if (!near && state.going < 40) return;
  const loach = creature.record.variant === 'kuhli';
  if (!state.clutch) {
    state.clutch = breedClutch({
      type: loach ? 'green' : 'stuck', kind: 'freshfish', spots: [state.spot], glass: state.spot.glass ?? null, share: 0,
      young: 'grow', count: 8, variant: creature.record.variant, group: creature.record.group ?? null,
    });
  }
  state.t += pace;
  if (BREED.clutches.includes(state.clutch)) {
    breedShow(state.clutch, state.t / 26);
    if (state.t < 26) return;
    state.clutch.left = 70;
    breedLog('freshfish', 'eggs');
  }
  Object.assign(state, { clutch: null, going: 0 });
  breedEnd(creature, breedBetween(320, 460));
}

// Those not after one another in pairs: each casts into the water at once.
function breedUrchins(female, male) {
  for (const [one, cloud] of [[female, BREED_EGG_CLOUD], [male, BREED_SPERM_CLOUD]]) {
    breedCloudAt(one.position.clone().setY(one.position.y + one.size + 0.15), cloud);
    Object.assign(one.breed, { cool: breedBetween(280, 420), noteLeft: 25 });
  }
  breedLog('urchin', 'spawned');
  breedNote(`Sea urchins: eggs and sperm pour from their tops. ${BREED_WHY.urchin}`);
}

function breedCreatureReady(creature) {
  const state = breedState(creature);
  if (state.stage !== 'idle' || state.cool > 0 || !breedCalm(creature)) return false;
  if (creature.kind === 'crayfish') return !(creature.soft > 0) && !creature.visit;
  if (creature.kind === 'freshfish') {              // a kuhli loach lies hidden by day
    return creature.hunger < 0.9 && !(creature.record.variant === 'kuhli' && things.daylight.part.id === 'day');
  }
  return true;
}

function breedPairCreatures() {
  for (const kind of BREED_SEXED) {
    if (kind === 'squid' || (BREED_MORTAL.includes(kind) && !BREED.mortal)) continue;
    const members = cast.ofKind(kind);
    if (members.length < 2) continue;
    if (BREED_CAP[kind] && members.length >= BREED_CAP[kind]) continue;   // no room for young
    for (const female of members) {
      if (breedSex(female) !== 'female' || !breedCreatureReady(female)) continue;
      if (kind === 'mantis' && !(female.burrow?.built >= 1)) continue;
      const male = members.find((other) => breedSex(other) === 'male' && breedVariant(other) === breedVariant(female)
        && breedCreatureReady(other));
      if (!male) continue;
      if (kind === 'urchin') breedUrchins(female, male);
      else breedStartCourt(female, male);
    }
  }
}

// No fight breaks out between two that are courting, or with one that has died,
// or with an octopus on her eggs.
{
  const busy = (one) => ['court', 'courted', 'dead'].includes(one.breed?.stage)
    || (one.kind === 'octopus' && ['toLay', 'laying', 'brooding', 'dying'].includes(one.breed?.stage));
  const fight = Cast.prototype.startFight;
  Cast.prototype.startFight = function (first, second, options) {
    if (busy(first) || busy(second)) return null;
    return fight.call(this, first, second, options);
  };
}

// ---------------------------------------------------------------- words
// What the status line adds about sex and young.
function breedWords(creature) {
  const state = creature.breed;
  const sex = breedSex(creature);
  const male = sex === 'male';
  const kind = creature.kind;
  const partner = cast.members.some((other) => other !== creature && other.kind === kind
    && breedVariant(other) === breedVariant(creature) && breedSex(other) !== sex && other.breed?.stage !== 'dead');
  const stage = state?.stage ?? 'idle';
  let learnt = '';
  let doing = null;
  let why = null;
  if (stage === 'dead') {
    doing = 'Has died';
    why = kind === 'octopus' ? (male ? BREED_WHY.fading : BREED_WHY.brood) : BREED_WHY.cuttle;
    learnt = cast.members.length > 1 ? 'What is left will soon be cleared away.' : 'Add another animal, and what is left will be cleared away.';
  } else if (stage === 'fading') {
    learnt = kind === 'octopus' ? 'He has mated. Like every male octopus he is fading, and will die before long (months in life).'
      : 'He has mated. The season is ending for him: he will die before long (a guess for when).';
    why = kind === 'octopus' && state.t < 120 ? BREED_WHY.fading : null;
    if (state.t < 60) doing = 'Weak and pale: near the end of his life';
  } else if (kind === 'octopus' && ['toLay', 'laying', 'brooding', 'dying'].includes(stage)) {
    learnt = stage === 'dying' ? 'Her eggs have hatched and she is dying.'
      : `She eats less and then nothing now, and will die as her eggs hatch${stage === 'brooding' ? ` (in about ${Math.ceil(state.t / 30) / 2} minutes here)` : ''}.`;
  } else if (kind === 'cuttlefish' && ['toLay', 'laying', 'dying'].includes(stage)) {
    learnt = stage === 'dying' ? 'Her eggs are laid. She will die very soon.' : 'She has mated. She will lay her eggs, and then die.';
  } else if (kind === 'squid' && ['toLay', 'laying'].includes(stage)) learnt = 'She has mated and is about to hang up her eggs.';
  else if (kind === 'mantis' && stage === 'brood') learnt = 'She is brooding her eggs.';
  else if (kind === 'crayfish' && stage === 'carry') {
    learnt = 'In berry: she carries her eggs under her tail.';
    why = BREED_WHY.cray;
  } else if (kind === 'crayfish' && stage === 'cling') {
    learnt = 'Her tiny young are hanging on to her.';
    why = BREED_WHY.cray;
  } else if (kind === 'freshfish' && stage === 'laying') why = BREED_WHY.fish;
  else if (kind === 'urchin' && state?.noteLeft > 0) {
    doing = male ? 'Casting sperm into the water' : 'Casting eggs into the water';
    why = BREED_WHY.urchin;
  } else if (stage === 'courted' || stage === 'court') {
    if (kind === 'freshfish') why = BREED_WHY.fish;
    if (kind === 'octopus') learnt = male ? 'If they mate, he will fade and die.' : 'If they mate, she will die as her eggs hatch.';
    if (kind === 'cuttlefish') learnt = male ? 'If they mate, he dies before long.' : 'If they mate, she dies after laying her eggs.';
  } else if (partner && BREED.on && BREED_MORTAL.includes(kind) && !BREED.mortal) {
    learnt = male ? 'A female is here. They will not mate unless you tick "Octopus and cuttlefish" under Breeding. He dies afterwards.'
      : 'A male is here. They will not mate unless you tick "Octopus and cuttlefish" under Breeding. She dies afterwards.';
  } else if (partner && BREED.on) {
    if (kind === 'octopus') {
      learnt = male ? 'A female of his kind is here. If he mates, he fades and dies some months later (a few minutes here). Untick Breeding to stop it.'
        : 'A male of her kind is here. If they mate, she lays eggs, stops eating and dies as they hatch. Untick Breeding to stop it.';
    } else if (kind === 'cuttlefish') {
      learnt = male ? 'A female is here. After mating he dies before long. Untick Breeding to stop it.'
        : 'A male is here. After laying her eggs she dies. Untick Breeding to stop it.';
    }
  }
  return { sex: male ? 'male' : 'female', doing, why, learnt };
}

function breedWatch(creature) {
  if (creature.breedWatched) return;
  creature.breedWatched = true;
  const manners = creature.manners;
  // An octopus taken up with breeding does not square up to its neighbours.
  if (manners) creature.manners = function (dt) { if (this.breed.stage === 'idle') manners.call(this, dt); };
  const status = creature.status.bind(creature);
  creature.status = () => {
    const out = status();
    if (creature.kind === 'blackworms') return out;
    const words = breedWords(creature);
    return {
      doing: words.doing ?? out.doing,
      why: words.why ?? out.why,
      pace: `${words.sex} · ${out.pace}`,
      learnt: [words.learnt, out.learnt].filter(Boolean).join(' '),
    };
  };
}

// ---------------------------------------------------------------- the panel
const breedPanel = {};
{
  const head = make('h2', { textContent: 'Breeding' });
  const label = make('label', { title: 'Unticked, no animal mates any more. Eggs already laid or carried still hatch.' });
  breedPanel.box = make('input', { type: 'checkbox', id: 'breeding', checked: BREED.on });
  label.append(breedPanel.box, ' Breeding');
  const own = make('label', { title: 'Unticked, octopus and cuttlefish never mate. Those that have mated die; eggs already laid still hatch.' });
  breedPanel.mortal = make('input', { type: 'checkbox', id: 'breeding-mortal', checked: BREED.mortal });
  own.append(breedPanel.mortal, ' Octopus and cuttlefish (they die after)');
  breedPanel.list = make('div', { id: 'nursery' });
  breedPanel.list.style.cssText = 'font-size:12px;line-height:1.4;color:#a8c9cf;max-height:11em;overflow-y:auto;';
  const water = [...document.querySelectorAll('#controls h2')].find((one) => one.textContent === 'Water');
  water.before(head, label, own, breedPanel.list);
  breedPanel.box.addEventListener('change', () => setBreeding(breedPanel.box.checked));
  breedPanel.mortal.addEventListener('change', () => setMortal(breedPanel.mortal.checked));
}

function setBreeding(on) {
  BREED.on = on;
  breedPanel.box.checked = on;
  try { localStorage.setItem(BREED_STORE, on ? 'on' : 'off'); } catch { /* not allowed: not remembered */ }
  if (on) return;
  for (const creature of cast.members) if (['court', 'courted'].includes(creature.breed?.stage)) breedEnd(creature, 30);
  for (const food of breedFoods()) if (['court', 'courted', 'mating', 'held'].includes(food.breed?.stage)) breedIdle(food.breed, 30);
}

function setMortal(on) {
  BREED.mortal = on;
  breedPanel.mortal.checked = on;
  try { localStorage.setItem(`${BREED_STORE}Mortal`, on ? 'on' : 'off'); } catch { /* not allowed: not remembered */ }
  if (on) return;
  for (const creature of cast.members) if (BREED_MORTAL.includes(creature.kind) && ['court', 'courted'].includes(creature.breed?.stage)) breedEnd(creature, 30);
}

// Everything breeding in the tank now, a line each.
function breedLines() {
  const lines = [];
  const add = (line) => lines.push(line);
  for (const creature of cast.members) {
    const stage = creature.breed?.stage;
    if (!stage || stage === 'idle') continue;
    const words = {
      court: 'courting', courted: 'being courted', toLay: 'about to lay', laying: 'laying eggs', brooding: 'guarding her eggs',
      brood: 'holding her eggs', carry: 'carrying eggs', cling: 'young hanging on to her', fading: 'fading', dying: 'dying', dead: 'has died',
    }[stage];
    add(`${creature.name} (${creature.def.name.toLowerCase()}): ${words}`);
  }
  for (const food of breedFoods()) {
    const stage = food.breed?.stage;
    const rule = stage && stage !== 'idle' ? breedRuleFor(food.kind) : null;
    if (!rule) continue;
    if (stage === 'carry' || stage === 'walk') add(`${breedWord(food.spec.name)}: a female carries eggs. ${rule.real}`);
    else if (stage === 'toLay') add(`${breedWord(food.spec.name)}: looking for a place to lay`);
    else if (stage === 'mating') add(`${breedWord(food.spec.name)}: mating`);
    else if (stage === 'court') add(`${breedWord(food.spec.name)}: courting`);
  }
  for (const clutch of BREED.clutches) {
    const name = FOOD_KINDS[clutch.kind]?.name ?? CREATURE_KINDS.get(clutch.kind)?.name ?? clutch.kind;
    add(`${breedWord(name)}: eggs waiting to hatch`);
  }
  for (const brood of BREED.broods) add(`${breedWord(CREATURE_KINDS.get(brood.type).name)}: ${brood.young.length} tiny young growing`);
  const young = new Map();
  for (const food of breedFoods()) if (food.young) young.set(food.spec.name, (young.get(food.spec.name) ?? 0) + 1);
  for (const [name, count] of young) add(`${breedWord(name)}: ${count} young growing`);
  // Why some never have young.
  for (const [kind, rule] of Object.entries(BREED_FOOD)) {
    if (rule?.how === 'none' && breedFoods().filter((food) => food.kind === kind).length > 1) add(`${breedWord(FOOD_KINDS[kind].name)}: ${rule.real}`);
  }
  for (const note of BREED.notes) add(note.text);
  return [...new Set(lines)];
}

let breedShown = '';
function breedShowPanel() {
  const lines = breedLines();
  const text = lines.join('\n');
  if (text === breedShown) return;
  breedShown = text;
  breedPanel.list.replaceChildren(...lines.map((line) => make('div', { textContent: line })));
}

// ---------------------------------------------------------------- the step
function breedStep(dt) {
  BREED.pairIn -= dt;
  const pairing = BREED.pairIn <= 0;
  if (pairing) BREED.pairIn = 0.5;
  for (const creature of [...cast.members]) {
    if (!BREED_SEXED.includes(creature.kind) || !cast.members.includes(creature)) continue;
    breedState(creature);
    if (creature.kind === 'squid') {
      breedSquidLeads(creature);
      breedSquidWatch(creature);
    }
    breedCreatureStep(creature, dt);
  }
  if (pairing && BREED.on) breedPairCreatures();
  breedFoodsStep(dt, pairing);
  breedClutchesStep(dt);
  breedBroodsStep(dt);
  BREED.clouds = BREED.clouds.filter((cloud) => {
    if (cloud.update(dt)) return true;
    cloud.dispose();
    return false;
  });
  BREED.slowIn -= dt;
  if (BREED.slowIn > 0) return;
  BREED.slowIn = 1;
  for (const note of BREED.notes) note.left -= 1;
  BREED.notes = BREED.notes.filter((note) => note.left > 0);
  breedClutchesCare();
  for (const food of breedFoods()) {
    if (!food.young) continue;
    food.young.age += BREED.pace;
    const share = 0.28 + 0.72 * clamp(food.young.age / food.young.grow, 0, 1);
    if (food.young.age >= food.young.grow) {
      breedSize(food, 1);
      breedThin(food, false);
      food.young = null;
    } else if (share - food.shownShare > 0.04) breedYoungFood(food, food.young.age, food.young.grow);
  }
  breedShowPanel();
}

// The small life that is only in the sea and cannot be picked up: the feather
// duster worms cast eggs or sperm into the water, and one of the tiny shrimp at
// a time carries eggs under its body and then lets the young go. Both are
// guesses: the tank does not say which kinds they are.
let breedWormsIn = 140;
let breedPrawnIn = 90;
let breedPrawn = null;                           // { prawn, mesh, t }
function breedSmallLife(dt) {
  const pace = dt * BREED.pace;
  if (breedPrawn) {
    breedPrawn.t -= pace;
    if (breedPrawn.t <= 0 || !breedPrawn.prawn.group.visible) {
      if (breedPrawn.prawn.group.visible) {
        breedCloudAt(breedPrawn.prawn.group.position, { ...BREED_LARVA_CLOUD, count: 30, size: 0.045, rise: 0.05, life: 12 });
        breedLog('tiny shrimp', 'young');
      }
      breedFree(breedPrawn.mesh);
      breedPrawn = null;
    }
  }
  if (!BREED.on) return;
  breedPrawnIn -= pace;
  if (breedPrawnIn <= 0 && !breedPrawn) {
    breedPrawnIn = breedBetween(180, 300);
    const prawns = tankLife.shrimp.filter((one) => one.group.visible);
    const prawn = prawns[Math.floor(Math.random() * prawns.length)];
    if (prawn) {
      const mesh = breedBeads('#d8b45a', 14, [0.05, 0.04, 0.13], 0.026, 17);
      mesh.position.set(0, -0.085, -0.06);
      prawn.group.add(mesh);
      breedPrawn = { prawn, mesh, t: 70 };
      breedLog('tiny shrimp', 'eggs');
    }
  }
  breedWormsIn -= pace;
  if (breedWormsIn > 0) return;
  breedWormsIn = breedBetween(260, 420);
  const worms = tankLife.worms.filter((worm) => worm.group.visible);
  if (worms.length < 2) return;
  for (const worm of worms) breedCloudAt(worm.top, { ...BREED_EGG_CLOUD, count: 24, size: 0.05 });
  breedLog('feather worm', 'spawned');
  breedNote('Feather duster worms: eggs and sperm drift from their crowns (a guess).');
}

{
  const update = TankLife.prototype.update;
  TankLife.prototype.update = function (dt, movers) {
    update.call(this, dt, movers);
    breedStep(dt);
    breedSmallLife(dt);
  };
}

// ---------------------------------------------------------------- saving
function breedClear() {
  for (const clutch of [...BREED.clutches]) breedDropClutch(clutch);
  for (const brood of BREED.broods) brood.dispose();
  for (const cloud of BREED.clouds) cloud.dispose();
  BREED.broods = [];
  BREED.clouds = [];
  BREED.notes = [];
  if (breedPrawn) breedFree(breedPrawn.mesh);
  breedPrawn = null;
  for (const food of [...tankLife.snails, ...tankLife.stars]) {
    breedEggsOff(food);
    food.breed = null;
  }
}

const breedSavedFood = () => things.food.filter((food) => !food.boxed && !food.held);
const breedKept = ['carry', 'walk', 'toLay'];
const breedPlain = (spot) => (spot ? { p: spot.p.toArray(), n: spot.n?.toArray() ?? [0, 1, 0], glass: spot.glass ?? null, stem: spot.stem } : null);
const breedSpot = (saved) => (saved?.p?.every(Number.isFinite) && saved.n?.every(Number.isFinite)
  ? { p: new THREE.Vector3().fromArray(saved.p), n: new THREE.Vector3().fromArray(saved.n), glass: saved.glass ?? null,
    stem: Number.isFinite(saved.stem) ? saved.stem : undefined } : null);

function breedCapture() {
  const creatureStage = (state) => (['court', 'courted'].includes(state.stage) ? 'idle' : state.stage);
  const foodData = (food) => ({
    sex: food.sex ?? null,
    young: food.young ? { age: Math.round(food.young.age), grow: food.young.grow } : null,
    stage: food.breed && breedKept.includes(food.breed.stage) ? food.breed.stage : 'idle',
    t: Math.round(food.breed?.t ?? 0), cool: Math.round(food.breed?.cool ?? 60), walked: !!food.breed?.walked,
  });
  return {
    on: BREED.on,
    mortal: BREED.mortal,
    creatures: cast.members.filter((member) => member.breed).map((member) => {
      const state = member.breed;
      return {
        id: member.record.id, stage: creatureStage(state), t: Math.round(state.t * 10) / 10, cool: Math.round(state.cool ?? 0),
        spot: breedPlain(state.spot), going: Math.round(state.going ?? 0), clutch: BREED.clutches.indexOf(state.clutch),
      };
    }),
    food: breedSavedFood().map(foodData),
    residents: [...tankLife.snails, ...tankLife.stars].map((food, place) => ({ place, kind: food.kind, ...foodData(food) })),
    clutches: BREED.clutches.map((clutch) => ({
      type: clutch.type, kind: clutch.kind, seed: clutch.seed, share: clutch.share, left: clutch.left, young: clutch.young,
      count: clutch.count, owner: clutch.owner, variant: clutch.variant, group: clutch.group ?? null, glass: clutch.glass,
      water: clutch.water, spots: clutch.spots.map(breedPlain),
    })),
    broods: BREED.broods.map((brood) => ({
      kind: brood.type, variant: brood.variant, group: brood.group, home: brood.home.toArray(), count: brood.young.length, age: Math.round(brood.age),
    })),
  };
}

function breedLoadFood(food, saved) {
  if (!saved) return;
  if (['female', 'male', 'both', 'none'].includes(saved.sex)) food.sex = saved.sex;
  if (saved.young && Number.isFinite(saved.young.age) && saved.young.grow > 0) breedYoungFood(food, saved.young.age, saved.young.grow);
  const state = breedFoodState(food);
  if (Number.isFinite(saved.cool)) state.cool = saved.cool;
  const rule = breedRuleFor(food.kind);
  if (!rule || !breedKept.includes(saved.stage)) return;
  Object.assign(state, { stage: saved.stage, t: Number(saved.t) || 0, walked: saved.walked === true, spot: null });
  if (saved.stage === 'walk') state.spot = { p: new THREE.Vector3(food.position.x, food.position.y, -TANK.depth / 2 + 1.2) };
  if (rule.how === 'carry' && saved.stage !== 'toLay') breedEggsOn(food, rule);
}

function breedResume(creature, saved) {
  const state = breedState(creature);
  Object.assign(state, {
    stage: saved.stage, t: Number(saved.t) || 0, cool: Number(saved.cool) || 0, mate: null,
    spot: breedSpot(saved.spot), going: Number(saved.going) || 0, clutch: BREED.clutches[saved.clutch] ?? null,
  });
  const { stage } = state;
  const kind = creature.kind;
  if (stage === 'idle') return;
  if (stage === 'dead') {
    breedDie(creature);
    state.t = Number(saved.t) || 0;
  } else if (kind === 'octopus' && stage === 'fading') breedFade(creature);
  else if (kind === 'octopus') {
    breedGuard(creature);
    state.clutch = BREED.clutches.find((clutch) => clutch.owner === creature.record.id) ?? null;
    creature.brain.begin('breedBrood');
  } else if (kind === 'cuttlefish' && stage !== 'fading') {
    creature.enter('hover', {});
    breedTake(creature, breedCuttleThink);
  } else if (kind === 'mantis') {
    breedTake(creature, breedMantisDoor);
    breedMantisEggs(creature, stage === 'brood');
  } else if (kind === 'crayfish') breedCrayEggs(creature, stage);
  else if (kind === 'freshfish') breedTake(creature, breedFishThink);
  if (kind === 'squid' && stage === 'laying' && !state.spot) state.stage = 'idle';
}

function breedLoad(data) {
  if (!data) return;                             // an older save: everything starts afresh
  if (typeof data.on === 'boolean') setBreeding(data.on);
  if (typeof data.mortal === 'boolean') setMortal(data.mortal);
  for (const saved of data.clutches ?? []) {
    const spots = (saved.spots ?? []).map(breedSpot).filter(Boolean);
    if (!spots.length || typeof saved.type !== 'string') continue;
    breedClutch({
      type: saved.type, kind: String(saved.kind), seed: Number(saved.seed) || 1, share: Number(saved.share) || 0,
      left: Number.isFinite(saved.left) ? saved.left : null, young: saved.young ?? null, count: saved.count ?? null,
      owner: saved.owner ?? null, variant: saved.variant ?? null, group: saved.group ?? null, glass: saved.glass ?? null,
      water: saved.water ?? { temperature: world.water().temperature, salinity: world.water().salinity }, spots,
    });
  }
  const food = breedSavedFood();
  (data.food ?? []).forEach((saved, place) => { if (food[place]) breedLoadFood(food[place], saved); });
  const residents = [...tankLife.snails, ...tankLife.stars];
  for (const saved of data.residents ?? []) {
    const one = residents[saved.place];
    if (one?.kind === saved.kind) breedLoadFood(one, saved);
  }
  for (const saved of data.creatures ?? []) {
    const creature = cast.members.find((member) => member.record.id === saved.id);
    if (creature && typeof saved.stage === 'string') breedResume(creature, saved);
  }
  for (const saved of data.broods ?? []) {
    if (!BREED_YOUNG_LOOKS[saved.kind] || !saved.home?.every(Number.isFinite)) continue;
    breedAddBrood(saved.kind, saved.variant, new THREE.Vector3().fromArray(saved.home), saved.count, saved.group ?? null, Number(saved.age) || 0);
  }
}

{
  const capture = captureTank;
  captureTank = function () { return { ...capture(), breeding: breedCapture() }; };
  const restore = restoreTank;
  restoreTank = function (data) {
    if (!restore(data)) return false;
    breedClear();
    // The fresh tank's own life comes in with its water, before it is filled in.
    const fresh = world.water().salinity < 1;
    if (fresh !== (tankLife.freshNow ?? false)) tankLife.swapWater(fresh);
    breedLoad(data.breeding);
    return true;
  };
}

// For testing, and to hurry things along from the console.
window.breeding = {
  get on() { return BREED.on; },
  set on(value) { setBreeding(value); },
  get mortal() { return BREED.mortal; },
  set mortal(value) { setMortal(value); },
  get pace() { return BREED.pace; },
  set pace(value) { BREED.pace = value; },
  get log() { return BREED.log; },
  get clutches() { return BREED.clutches; },
  get broods() { return BREED.broods; },
  get clouds() { return BREED.clouds; },
  has: (kind, what) => BREED.log.some((entry) => entry.kind === kind && entry.what === what),
  rule: (kind) => breedRuleFor(kind),
  lines: () => breedLines(),
};

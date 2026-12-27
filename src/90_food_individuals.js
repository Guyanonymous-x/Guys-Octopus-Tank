// The live food animals (crabs, shrimp, small fish, clams, starfish, snails) as
// individuals, as the octopus and cuttlefish are: each has a name, a few traits
// of its own that really change it, and stats that come from what it does. They
// are in the list "Animals in the tank", folded up by kind.
//
// Every stat is either something the app already keeps (grown or young, sex, how
// full its belly is, its strength to flee) or a plain count of what happened to
// it. What the app does not have (health, old age) is not shown.
// Plant foods, flakes, kelp and the pinch of blackworms are not in here.

const FOOD_FORMAT = 'food-individual';
const FOOD_KEPT_STORE = 'octopusFoodIndividuals';     // where the browser keeps the ones you keep
const FOOD_LIFE_EVERY = 0.25;                         // seconds between counts, which saves the computer work
const FOOD_OWN_HUNGRY_IN = 600;                       // seconds from full to empty, for those with no hunger of their own
const FOOD_GONE_MOST = 8;                             // how many of the last to go are told of
const FOODLIFE = { known: new Set(), gone: [], clock: 0, owed: 0, births: 0, quiet: false, kept: new Set() };

const FOOD_NAMES = ('Nip Pinch Snip Scuttle Dash Zip Flick Dot Speck Button Bean Pip Crumb Biscotti Truffle Peanut Sesame Poppy Clover Maple '
  + 'Hazel Willow Bramble Moss Fern Ivy Sage Basil Thyme Nutmeg Ginger Pepper Paprika Chutney Mustard Radish Turnip Beetroot Parsnip Sprout '
  + 'Waffle Muffin Crumpet Scone Toffee Fudge Caramel Praline Nougat Bonbon Jelly Custard Trifle Cobbler Dumpling Gnocchi Ravioli Orzo Tapioca Couscous '
  + 'Comet Meteor Orbit Rocket Cosmo Luna Nova Astro Echo Pixel Widget Gadget Gizmo Bolt Rivet Cog Spanner Ratchet Bobbin Thimble '
  + 'Domino Checkers Bingo Jigsaw Marbles Yo-yo Skittle Pogo Bongo Banjo Fiddle Piccolo Kazoo Tuba Cymbal Tango Rumba Polka Waltz Jitterbug '
  + 'Drizzle Puddle Ripple Splash Bubbles Misty Breeze Gale Sleet Flurry Pearl Opal Topaz Garnet Jasper Onyx Amber Flint Slate Cobble '
  + 'Archie Bertie Clarence Dudley Edna Frida Gus Hattie Iggy Jojo Kiki Lottie Mabel Nellie Otis Percy Queenie Rufus Stella Tilly '
  + 'Ursula Vinnie Wally Xander Yolanda Zelda Alfie Bonnie Chester Dora').split(' ');

// What makes one unlike the next. The ranges are Claude's guess, kept small.
const FOOD_TRAITS = {
  size: { key: 'size', label: 'Size', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.12, low: 'small', high: 'big' },
  pace: { key: 'pace', label: 'Quickness', min: 0.8, max: 1.2, step: 0.01, usual: 1, spread: 0.15, low: 'slow', high: 'quick' },
  wary: { key: 'wary', label: 'Wariness', min: 0.75, max: 1.25, step: 0.01, usual: 1, spread: 0.2, low: 'bold', high: 'wary' },
  appetite: { key: 'appetite', label: 'Appetite', min: 0.7, max: 1.3, step: 0.01, usual: 1, spread: 0.22, low: 'a light eater', high: 'greedy' },
};

const isFoodAnimal = (kind) => {
  const spec = FOOD_KINDS[kind];
  return !!spec && !spec.dropIn && kind !== 'kelp' && kind !== 'blackworm';
};
const foodFlees = (kind) => FOOD_KINDS[kind].walk > 0 && FOOD_KINDS[kind].flee > 0;
const foodSnail = (kind) => FOOD_KINDS[kind].family === 'snail';

// How its hunger is kept: 'film' by the algae it grazes (88_grazers.js), 'hunt'
// and 'star' by how long it leaves its prey alone after a meal, 'own' by a plain
// count here, or null for a clam, which lives on what is in the water.
function foodHungerOf(kind) {
  const spec = FOOD_KINDS[kind];
  if (kind === 'clam') return null;
  if (kind === 'starfish') return 'star';
  if (spec.snail?.hunts) return 'hunt';
  if (spec.family === 'snail' ? SNAIL_GRAZERS[kind] : shrimpGrazer({ kind, spec })) return 'film';
  return 'own';
}

// The traits that do something in this kind.
function foodTraitsFor(kind) {
  const traits = [FOOD_TRAITS.size];
  if (kind !== 'clam') traits.push(FOOD_TRAITS.pace);
  if (foodFlees(kind)) traits.push(FOOD_TRAITS.wary);
  if (['film', 'own'].includes(foodHungerOf(kind))) traits.push(FOOD_TRAITS.appetite);
  return traits;
}

// ---------------------------------------------------------------- the record
const freshFoodLife = () => ({
  here: 0, moved: 0, frights: 0, dodged: 0, escaped: 0, freed: 0, clutches: 0, algae: 0, hunger: 0.2 + Math.random() * 0.35, eaten: {},
});

// A name nobody in the tank has. When all are taken: "Nip 2".
function newFoodName() {
  const taken = new Set([...cast.members.map((member) => member.name), ...[...FOODLIFE.known].map((food) => food.individual.name)]);
  const free = FOOD_NAMES.filter((name) => !taken.has(name));
  if (free.length) return free[Math.floor(Math.random() * free.length)];
  const name = FOOD_NAMES[Math.floor(Math.random() * FOOD_NAMES.length)];
  let number = 2;
  while (taken.has(`${name} ${number}`)) number++;
  return `${name} ${number}`;
}

function newFoodRecord(kind) {
  const traits = Object.fromEntries(foodTraitsFor(kind)
    .map((trait) => [trait.key, held(trait, trait.usual + (Math.random() + Math.random() - 1) * trait.spread)]));
  return { format: FOOD_FORMAT, version: 1, id: newId(), kind, name: newFoodName(), born: FOODLIFE.births > 0, traits, life: freshFoodLife() };
}

// A record from the browser or a file, made safe to use.
function cleanFoodRecord(data) {
  if (!data || data.format !== FOOD_FORMAT) throw new Error('This is not a saved small animal.');
  if (typeof data.kind !== 'string' || !Object.hasOwn(FOOD_KINDS, data.kind) || !isFoodAnimal(data.kind)) {
    throw new Error(`This app has no small animal called "${String(data.kind).slice(0, 40)}".`);
  }
  const life = freshFoodLife();
  for (const key of Object.keys(life)) if (key !== 'eaten' && Number.isFinite(data.life?.[key])) life[key] = Math.max(0, data.life[key]);
  life.hunger = Math.min(1, life.hunger);
  const eaten = data.life?.eaten && typeof data.life.eaten === 'object' ? Object.entries(data.life.eaten) : [];
  for (const [what, count] of eaten.slice(0, 40)) if (Number.isFinite(count) && count > 0) life.eaten[what.slice(0, 40)] = Math.floor(count);
  const young = data.young && Number.isFinite(data.young.age) && data.young.age >= 0 && data.young.grow > 0 ? { age: data.young.age, grow: data.young.grow } : null;
  return {
    format: FOOD_FORMAT, version: 1, kind: data.kind,
    id: typeof data.id === 'string' && data.id ? data.id.slice(0, 40) : newId(),
    name: String(data.name ?? 'Unnamed').slice(0, 40), born: data.born === true,
    sex: ['female', 'male', 'both', 'none'].includes(data.sex) ? data.sex : null,
    traits: Object.fromEntries(foodTraitsFor(data.kind).map((trait) => [trait.key, held(trait, data.traits?.[trait.key])])),
    young, life, ...(typeof data.fate === 'string' ? { fate: data.fate.slice(0, 120) } : {}),
  };
}

// Its record as it is now, ready to save.
function captureFood(food) {
  const record = copyOf(food.individual);
  const fed = foodFed(food);
  if (fed !== null) record.life.hunger = 1 - fed;
  record.sex = breedSexOf(food);
  record.young = food.young ? { age: Math.round(food.young.age), grow: food.young.grow } : null;
  for (const key of ['here', 'moved', 'algae', 'hunger']) record.life[key] = Number(record.life[key].toFixed(3));
  delete record.fate;
  return record;
}

// ---------------------------------------------------------------- its traits at work
// Sets its size, pace and wariness. `share` is how far grown a young one is.
function applyFoodTraits(food, share = food.young ? food.shownShare ?? 1 : 1) {
  const { traits } = food.individual;
  const base = FOOD_KINDS[food.kind];
  const whole = share * traits.size;
  const quick = traits.pace ?? 1;
  const scale = (base.scale ?? 1) * whole;
  food.spec = {
    ...base, scale, quick, radius: base.radius * whole, meal: base.meal * whole, walk: base.walk * quick, flee: base.flee * quick,
    // A snail's shell sits 0.12 up in its body, whatever its size (snail_kinds.js).
    rest: base.family === 'snail' && share === 1 ? base.rest + 0.22 * (base.scale ?? 1) * (traits.size - 1) : base.rest * whole,
  };
  food.radius = food.spec.radius;
  food.body.scale.setScalar(scale);
  if (food.crawler) food.crawler.lift = food.spec.rest;
  const state = foodSnail(food.kind) ? food.body.userData.state : null;
  if (state) {
    const type = base.snail;
    state.type = { ...type, pace: { ...type.pace, creep: type.pace.creep * quick, hurry: type.pace.hurry * quick } };
  }
}

// A young one keeps its own build as it grows (89_breeding.js).
const breedSizeBefore = breedSize;
breedSize = function (food, share) {
  breedSizeBefore(food, share);
  if (food.individual) applyFoodTraits(food, share);
};

const nearestThreatBefore = Food.prototype.nearestThreat;
Food.prototype.nearestThreat = function (threats) {
  const worst = nearestThreatBefore.call(this, threats);
  if (worst && this.individual?.traits.wary) worst.notices *= this.individual.traits.wary;
  return worst;
};

const dodgeBefore = Food.prototype.dodge;
Food.prototype.dodge = function (from) {
  if (this.individual) this.individual.life.dodged++;
  dodgeBefore.call(this, from);
};

// It has eaten something: `fill` is how much of its belly that fills.
Food.prototype.ate = function (what, fill) {
  if (!this.individual) return;
  const { life } = this.individual;
  life.eaten[what] = (life.eaten[what] ?? 0) + 1;
  life.hunger = Math.max(0, life.hunger - fill);
  if (Number.isFinite(this.film?.belly)) this.film.belly = Math.max(0, this.film.belly - fill);
};

// ---------------------------------------------------------------- coming and going
function makeFoodIndividual(food, record = null) {
  if (record) {
    food.individual = record;
    if (record.sex) food.sex = record.sex;
    food.pendingHunger = record.life.hunger;
    if (record.young && !food.young) food.young = { ...record.young };
    delete record.fate;
  } else food.individual ??= newFoodRecord(food.kind);
  if ([...FOODLIFE.known].some((other) => other !== food && other.present && other.individual.id === food.individual.id)) food.individual.id = newId();
  food.algaeSeen = food.film?.eaten ?? 0;
  FOODLIFE.known.add(food);
  if (food.young) breedYoungFood(food, food.young.age, food.young.grow);
  else applyFoodTraits(food, 1);
  return food;
}

{
  const addFood = Things.prototype.addFood;
  Things.prototype.addFood = function (kind, alive, at) {
    const food = addFood.call(this, kind, alive, at);
    if (food?.alive && isFoodAnimal(kind)) makeFoodIndividual(food);
    return food;
  };
  const births = breedBirths;
  breedBirths = function (...all) {
    FOODLIFE.births++;
    try { return births(...all); } finally { FOODLIFE.births--; }
  };
  // Why one goes, for the note of what became of it.
  const makeRoom = Things.prototype.makeRoom;
  Things.prototype.makeRoom = function (kind) {
    this.makingRoom = true;
    try { makeRoom.call(this, kind); } finally { this.makingRoom = false; }
  };
  const removeFood = Things.prototype.removeFood;
  Things.prototype.removeFood = function (food) {
    if (food.individual) food.leaving ??= this.makingRoom ? 'room' : food.boxed ? 'box' : null;
    removeFood.call(this, food);
  };
}

// Those in the tank now, the ones that live here too.
const foodIndividuals = () => breedFoods().filter((food) => food.alive && food.individual);

function foodHolderName(holder) {
  if (!holder) return '';
  const member = cast.members.find((one) => one === holder || one.body === holder);
  if (!member) return holder.name ?? 'an animal';
  const kind = member.def.name.toLowerCase();
  return member.name.toLowerCase() === kind ? `the ${kind}` : `${member.name} the ${kind}`;
}

function foodFate(food) {
  if (food.leaving === 'taken') return 'you took it out';
  const by = foodHolderName(food.holder ?? food.heldBy);
  if (by) return `eaten by ${by}`;
  if (food.leaving === 'room') return 'taken out to make room: the tank was full';
  if (food.leaving === 'box') return 'went with the thing it was shut in';
  const hunter = breedFoods().find((one) => one !== food && one.body.userData.state?.prey === food);
  if (hunter) return `eaten by ${hunter.individual?.name ?? 'another'} the ${hunter.spec.name}`;
  return food.present ? 'died' : 'gone';
}

function foodFarewell(food) {
  FOODLIFE.known.delete(food);
  if (watched === food) watchFood(null);
  if (FOODLIFE.quiet) return;
  const fate = foodFate(food);
  const { name, id } = food.individual;
  FOODLIFE.gone.unshift({ name, kind: food.spec.name, fate, here: food.individual.life.here });
  FOODLIFE.gone.length = Math.min(FOODLIFE.gone.length, FOOD_GONE_MOST);
  if (FOODLIFE.kept.has(id)) keepFood(food, fate);
}

// You take one out: off whoever has it, and off the list of those that live here.
function takeOutFood(food) {
  cast.takeFood(food);
  food.leaving = 'taken';
  tankLife.snails = tankLife.snails.filter((one) => one !== food);
  tankLife.stars = tankLife.stars.filter((one) => one !== food);
  things.removeFood(food);
}

// ---------------------------------------------------------------- what is counted
const foodAfraid = (food) => food.fright > 0 || food.body.userData.state?.fear > 0;

function foodCounts(food, dt) {
  const { life, traits } = food.individual;
  life.here += dt;
  // How far it has gone of its own accord.
  const own = !food.held && !food.boxed && !food.dragged && food.crawler?.on !== 'water';
  if (own && food.countedAt) {
    const step = food.countedAt.distanceTo(food.position);
    if (step > 0.004 && step < 3) life.moved += step;
  }
  if (own) food.countedAt = (food.countedAt ?? new THREE.Vector3()).copy(food.position);
  else food.countedAt = null;
  // One fright ends when it has been calm for a while.
  if (foodAfraid(food)) {
    if (!(food.calmIn > 0)) life.frights++;
    food.calmIn = 5;
  } else food.calmIn = Math.max(0, (food.calmIn ?? 0) - dt);
  // Eggs.
  const stage = food.breed?.stage ?? 'idle';
  if (food.countedStage && stage !== food.countedStage && (stage === 'carry' || (food.countedStage === 'toLay' && stage === 'idle'))) life.clutches++;
  food.countedStage = stage;
  // Hunger. A saved one comes back as hungry as it was.
  const { film } = food;
  if (film) {
    if (food.pendingHunger !== undefined) film.belly = food.pendingHunger;
    life.algae += Math.max(0, film.eaten - (food.algaeSeen ?? 0));
    food.algaeSeen = film.eaten;
    film.belly = clamp(film.belly + dt * ((traits.appetite ?? 1) - 1) / (food.crawler ? SNAIL_HUNGRY_IN : SHRIMP_HUNGRY_IN), 0, 1);
  } else if (food.pendingHunger !== undefined) {
    const state = food.body.userData.state;
    if (food.kind === 'starfish') state.fed = (1 - food.pendingHunger) * STAR_FED_FOR;
    else if (food.spec.snail?.hunts) state.hungryIn = (1 - food.pendingHunger) * food.spec.snail.hunts.again;
  }
  food.pendingHunger = undefined;
  if (foodHungerOf(food.kind) === 'own') life.hunger = Math.min(1, life.hunger + dt * traits.appetite / FOOD_OWN_HUNGRY_IN);
}
const STAR_FED_FOR = 500;                              // as in feedStars (31_life.js)

// How full it is, 0 to 1, or null for one whose hunger the app does not keep.
function foodFed(food) {
  if (food.pendingHunger !== undefined) return foodHungerOf(food.kind) ? 1 - food.pendingHunger : null;
  const state = food.body.userData.state;
  switch (foodHungerOf(food.kind)) {
    case 'film': return 1 - (food.film?.belly ?? food.individual.life.hunger);
    case 'star': return clamp((state.fed ?? 0) / STAR_FED_FOR, 0, 1);
    case 'hunt': return clamp((state.hungryIn ?? 0) / food.spec.snail.hunts.again, 0, 1);
    case 'own': return 1 - food.individual.life.hunger;
    default: return null;
  }
}

function foodLifeStep(dt) {
  FOODLIFE.clock += dt;
  for (const food of FOODLIFE.known) {
    if (!food.present || !food.alive) { foodFarewell(food); continue; }
    if (food.held) food.heldBy = food.holder ?? food.heldBy;
    else if (food.heldBy) {                            // out of the grip of something, and alive
      food.heldBy = null;
      if (food.dragged) food.individual.life.freed++; else food.individual.life.escaped++;
    }
  }
  FOODLIFE.owed += dt;
  if (FOODLIFE.owed < FOOD_LIFE_EVERY) return;
  for (const food of breedFoods()) {
    if (!food.alive || !isFoodAnimal(food.kind)) continue;
    if (!food.individual) makeFoodIndividual(food);    // one that lives here, or came in some other way
    foodCounts(food, FOODLIFE.owed);
  }
  FOODLIFE.owed = 0;
}

{
  const update = TankLife.prototype.update;
  TankLife.prototype.update = function (dt, movers) {
    update.call(this, dt, movers);
    foodLifeStep(dt);
  };
}
for (const food of breedFoods()) if (food.alive && isFoodAnimal(food.kind)) makeFoodIndividual(food);

// ---------------------------------------------------------------- in words
const foodTime = (seconds) => (seconds < 60 ? 'under a minute' : seconds < 5400 ? `${Math.round(seconds / 60)} min` : `${(seconds / 3600).toFixed(1)} hours`);
const foodShare = (share) => `${Math.round(share * 100)}%`;
const foodKindTitle = (kind) => breedWord(FOOD_KINDS[kind].name);

// How big a usual grown one is drawn, in cm (one unit is 10 cm), and what of it is measured.
const foodMeasures = new Map();
function foodMeasure(food) {
  if (foodMeasures.has(food.kind)) return foodMeasures.get(food.kind);
  const base = FOOD_KINDS[food.kind];
  const scale = base.scale ?? 1;
  let measure;
  if (food.kind === 'crab') measure = [9.5 * scale, 'across the shell'];
  else if (food.kind === 'clam') measure = [10 * scale, 'across the shell'];
  else if (food.kind === 'starfish') measure = [15 * scale, 'across'];
  else if (food.kind === 'fish') measure = [13 * scale, 'long'];
  else if (base.family === 'snail') {
    const shape = food.body.userData.state.shell.children[0].geometry;
    shape.computeBoundingBox();
    const size = shape.boundingBox.getSize(new THREE.Vector3());
    measure = [Math.max(size.x, size.y, size.z) * 10 * scale, 'shell'];
  } else measure = [8 * scale / 0.85, 'long'];          // the shrimps are all built on the grass shrimp
  foodMeasures.set(food.kind, measure);
  return measure;
}

const describeFood = (food) => foodTraitsFor(food.kind).map((trait) => {
  const off = food.individual.traits[trait.key] - trait.usual;
  return Math.abs(off) / trait.spread > 0.4 ? (off < 0 ? trait.low : trait.high) : '';
}).filter(Boolean);

const foodSexWord = (food) => {
  const sex = breedSexOf(food);
  return sex === 'both' ? 'male and female in one' : sex === 'none' ? '' : sex;
};

// The stats: [what, value] pairs, for the panel and the ID card.
function foodStats(food) {
  const { life } = food.individual;
  const stats = [];
  const add = (what, value) => stats.push([what, value]);
  const [usual, what] = foodMeasure(food);
  const cm = usual * food.spec.scale / (FOOD_KINDS[food.kind].scale ?? 1);
  const long = `about ${cm < 3 ? cm.toFixed(1) : Math.round(cm)} cm`;   // as drawn: the smallest kinds are drawn bigger than life
  add('Size', `${what === 'shell' ? `shell ${long}` : `${long} ${what}`}, as drawn`);
  if (food.young) add('Age', `young, ${foodShare(clamp(food.young.age / food.young.grow, 0, 1))} of the way to grown`);
  else add('Age', food.individual.born ? 'grown up, born in this tank' : 'grown');
  const sex = foodSexWord(food);
  if (sex) add('Sex', sex);
  const fed = foodFed(food);
  if (fed !== null) add('Fed', foodShare(fed));
  if (foodFlees(food.kind)) add('Strength to flee', foodShare(food.stamina));
  add('In the tank for', foodTime(life.here));
  if (food.kind !== 'clam') add('Has gone', life.moved < 10 ? `${Math.round(life.moved * 10)} cm` : `${(life.moved / 10).toFixed(1)} m`);
  if (life.algae > 0.02) add('Algae eaten', `about ${Math.max(1, Math.round(life.algae * 100))} square cm`);
  const eaten = Object.entries(life.eaten);
  if (eaten.length) add('Other food', eaten.map(([name, count]) => foodEatenWords(name, count)).join(', '));
  add('Frights', String(life.frights));
  const away = [life.dodged && `dodged ${life.dodged}`, life.escaped && `broke free ${life.escaped}`, life.freed && `freed by you ${life.freed}`].filter(Boolean);
  if (foodFlees(food.kind) || away.length) add('Attacks lived through', away.join(', ') || 'none');
  if (['carry', 'lay', 'spawn'].includes(breedRuleFor(food.kind)?.how) && sex !== 'male') add('Times with eggs', String(life.clutches));
  return stats;
}
// Prey is eaten whole; dropped food and dead meat by the bite.
const foodEatenWords = (name, count) => (Object.values(FOOD_KINDS).some((spec) => spec.name === name && !spec.dropIn)
  ? `${count} ${name}${count > 1 && !/fish$|shrimp$/.test(name) ? 's' : ''}` : `${count} ${count > 1 ? 'bites' : 'bite'} of ${name.replace(/ (slice|leaf)$|^pinch of /, '')}`);

// One short line of them, for the ID card and the status line.
function foodStatLine(food, wanted) {
  const said = { Size: '', Age: '', Sex: '' };
  return foodStats(food).filter(([what]) => wanted.includes(what))
    .map(([what, value]) => (what in said ? value : `${what.toLowerCase()} ${value}`)).join(' · ');
}
function foodStatus(food) {
  const traits = describeFood(food);
  return {
    name: `${food.individual.name} (${food.spec.name})`,
    doing: idFoodDoing(food),
    why: '',
    pace: [foodStatLine(food, ['Sex', 'Age', 'Fed', 'Strength to flee']), ...traits].filter(Boolean).join(' · '),
    learnt: '',
  };
}

// ---------------------------------------------------------------- keeping them in the browser
function readKept() {
  try {
    const store = JSON.parse(localStorage.getItem(FOOD_KEPT_STORE) ?? 'null');
    if (store && Array.isArray(store.list)) return store.list.filter((entry) => entry?.format === FOOD_FORMAT);
  } catch { /* not allowed, or spoilt */ }
  return [];
}
function writeKept(list) {
  FOODLIFE.kept = new Set(list.map((entry) => entry.id));
  try { localStorage.setItem(FOOD_KEPT_STORE, JSON.stringify({ version: 1, list })); return true; } catch { return false; }
}
FOODLIFE.kept = new Set(readKept().map((entry) => entry.id));

// Saves one, or brings the saved one up to date. False if the browser refuses.
function keepFood(food, fate = null) {
  const list = readKept();
  const record = { ...captureFood(food), ...(fate ? { fate } : {}) };
  const at = list.findIndex((entry) => entry.id === record.id);
  if (at < 0) list.push(record); else list[at] = record;
  return writeKept(list);
}

// Kept ones go on being kept up to date by themselves.
function keepKeptFoods() {
  if (!FOODLIFE.kept.size) return;
  const present = new Map([...FOODLIFE.known].filter((food) => food.present && food.alive).map((food) => [food.individual.id, food]));
  const list = readKept();
  if (!list.some((entry) => present.has(entry.id))) return;
  writeKept(list.map((entry) => (present.has(entry.id) ? captureFood(present.get(entry.id)) : entry)));
}

// Puts a kept one back in the tank, or finds it if it is there already.
function returnFood(entry) {
  let record;
  try { record = cleanFoodRecord(entry); } catch (error) { complain(error.message); return null; }
  const here = foodIndividuals().find((food) => food.individual.id === record.id);
  if (here) { watchFood(here); return here; }
  const food = things.addFood(record.kind, true);
  makeFoodIndividual(food, record);
  if (!world.suitsFood(record.kind)) complain(`${record.name} is in, but this water is wrong for a ${food.spec.name}.`);
  watchFood(food);
  return food;
}

// ---------------------------------------------------------------- saved tanks
{
  const capture = captureTank;
  captureTank = function () {
    const data = capture();
    const one = (food) => (food?.alive && food.individual ? captureFood(food) : null);
    data.foodIndividuals = {
      food: breedSavedFood().map(one),                 // in the order of data.food
      residents: [...tankLife.snails, ...tankLife.stars].map(one),
      boxes: things.models.filter((model) => model.toy && !model.toy.isLid).map((model) => one(model.box?.food)),   // as data.things
    };
    return data;
  };
  const restore = restoreTank;
  restoreTank = function (data) {
    FOODLIFE.quiet = true;                             // those leaving are not told of as lost
    try {
      if (!restore(data)) return false;
      for (const food of FOODLIFE.known) if (!food.present) foodFarewell(food);
    } finally { FOODLIFE.quiet = false; }
    FOODLIFE.gone = [];
    const saved = data.foodIndividuals;
    if (saved) {                                       // an older save: each has just been given a name
      const give = (foods, records) => (Array.isArray(records) ? records : []).forEach((record, place) => {
        const food = foods[place];
        if (!record || !food?.alive || food.kind !== record.kind) return;
        try { makeFoodIndividual(food, cleanFoodRecord(record)); } catch { /* spoilt: it keeps its new name */ }
      });
      // Which of these are young is in the breeding part of the save (89_breeding.js).
      give(breedSavedFood(), Array.isArray(saved.food) ? saved.food.map((record) => record && { ...record, young: null }) : null);
      give([...tankLife.snails, ...tankLife.stars], saved.residents);
      const boxes = things.models.filter((model) => model.toy && !model.toy.isLid);
      if (boxes.length === saved.boxes?.length) give(boxes.map((model) => model.box?.food), saved.boxes);
    }
    foodPanel.refresh();
    return true;
  };
}

// ---------------------------------------------------------------- the list
const foodPanel = { kinds: new Map(), refresh() {} };
{
  document.head.append(make('style', { textContent: `
    #foodAnimals details { margin: 3px 0; }
    #foodAnimals summary, #foodCard summary { cursor: pointer; padding: 3px 9px; border: 2px solid #2b6377; border-radius: 8px; font-weight: 600; }
    #foodAnimals summary:hover, #foodCard summary:hover { background: #12394c; }
    #foodAnimals .rows { max-height: 230px; overflow-y: auto; padding: 3px 0 3px 8px; }
    #foodAnimals .pick { min-width: 0; padding: 2px 8px; }
    #foodAnimals .pick.watch { border-color: #ffe0a0; background: #1b526a; }
    #foodAnimals .pick small { display: block; color: #9fc4cc; font-size: 11px; line-height: 1.25; }
    #foodAnimals .note { color: #9fc4cc; font-size: 12px; margin: 3px 0; }
    #foodAnimals .saved span { min-width: 0; overflow-wrap: anywhere; }
    #foodCard { margin: 6px 0; padding: 7px 8px; border: 2px solid #e9b44c; border-radius: 10px; }
    #foodCard input[type=text] { width: 100%; box-sizing: border-box; font: inherit; font-weight: 600; color: inherit; background: #12394c; border: 2px solid #3d7f94; border-radius: 8px; padding: 3px 8px; }
    #foodCard .doing { font-weight: 600; margin: 5px 0; }
    #foodCard table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 5px 0; }
    #foodCard td { padding: 1px 0; vertical-align: top; }
    #foodCard td:first-child { color: #9fc4cc; padding-right: 8px; width: 42%; }
    #foodCard summary { margin-top: 6px; font-weight: 400; }
    #foodCard .trait input { width: 100%; accent-color: #e9b44c; }` }));

  const button = (text, onclick, title = '') => make('button', { type: 'button', textContent: text, title, onclick });
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const box = make('div', { id: 'foodAnimals' });
  const kindsBox = make('div', {});
  const card = make('div', { id: 'foodCard', hidden: true });
  const fold = (title) => {
    const node = make('details', {});
    const head = make('summary', { textContent: title });
    const rows = make('div', { className: 'rows' });
    node.append(head, rows);
    return { node, head, rows };
  };
  const gone = fold('');
  const kept = fold('');
  box.append(card, kindsBox, gone.node, kept.node);
  animalList.after(box);

  // ---- the card of the one you watch ----
  const nameBox = make('input', { type: 'text', maxLength: 40, ariaLabel: 'Name of this animal' });
  const kindLine = make('div', { className: 'small' });
  const doing = make('div', { className: 'doing' });
  const table = make('table', {});
  const keepButton = button('Keep', () => {
    const food = watched;
    if (!food) return;
    if (!keepFood(food)) complain('This browser will not keep it. Use "Save to a file" instead.');
    foodPanel.refresh();
  });
  const editor = make('details', {});
  const sliders = make('div', {});
  const keptLine = make('div', { className: 'small' });
  editor.append(make('summary', { textContent: 'Change it' }), sliders);
  editor.addEventListener('toggle', () => { if (editor.open) buildSliders(); });
  {
    const buttons = make('div', { className: 'row' });
    buttons.append(
      button('Show it', () => chooseView('close'), 'The camera goes to it and follows it'),
      keepButton,
      button('Save to a file', () => {
        if (!watched) return;
        const record = captureFood(watched);
        const address = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }));
        handOver(address, `${watched.spec.name} ${record.name.replace(/[^\p{L}\p{N} _-]+/gu, '')}.json`);
        setTimeout(() => URL.revokeObjectURL(address), 5000);
      }),
      button('Take it out', () => { if (watched) takeOutFood(watched); }),
      button('Close', () => watchFood(null)));
    card.append(nameBox, kindLine, doing, table, buttons, keptLine, editor);
  }
  nameBox.addEventListener('change', () => {
    if (!watched) return;
    watched.individual.name = nameBox.value.trim().slice(0, 40) || 'Unnamed';
    if (FOODLIFE.kept.has(watched.individual.id)) keepFood(watched);
    foodPanel.refresh();
    sayFollow();
  });

  function buildSliders() {
    const food = watched;
    if (!food) return;
    const rows = foodTraitsFor(food.kind).map((trait) => {
      const shown = make('output', { textContent: foodShare(food.individual.traits[trait.key]) });
      const top = make('div', { className: 'top' });
      top.append(make('span', { textContent: trait.label }), shown);
      const field = make('input', { type: 'range', min: trait.min, max: trait.max, step: trait.step, value: food.individual.traits[trait.key], ariaLabel: trait.label });
      field.dataset.trait = trait.key;
      field.addEventListener('input', () => {
        food.individual.traits[trait.key] = held(trait, Number(field.value));
        shown.textContent = foodShare(food.individual.traits[trait.key]);
        if (food.young) breedYoungFood(food, food.young.age, food.young.grow); else applyFoodTraits(food, 1);
      });
      const row = make('div', { className: 'trait' });
      row.append(top, field);
      return row;
    });
    sliders.replaceChildren(...rows, make('div', { className: 'basis', textContent: 'Beside a usual one of its kind. The ranges are Claude\'s guess.' }));
  }

  function showWatched() {
    card.hidden = !watched;
    if (!watched) return;
    const { individual } = watched;
    if (document.activeElement !== nameBox && nameBox.value !== individual.name) nameBox.value = individual.name;
    const traits = describeFood(watched);
    setText(kindLine, `${foodKindTitle(watched.kind)}${traits.length ? `: ${traits.join(', ')}` : ''}${watched.resident ? '. It lives in this tank.' : ''}`);
    setText(doing, idFoodDoing(watched));
    const stats = foodStats(watched);
    while (table.rows.length > stats.length) table.deleteRow(-1);
    stats.forEach(([what, value], place) => {
      const row = table.rows[place] ?? table.insertRow();
      setText(row.cells[0] ?? row.insertCell(), what);
      setText(row.cells[1] ?? row.insertCell(), value);
    });
    const saved = FOODLIFE.kept.has(individual.id);
    setText(keepButton, saved ? 'Kept' : 'Keep');
    keepButton.disabled = saved;
    setText(keptLine, saved ? 'Kept: you can put it back in later, and what it does is saved by itself.' : 'Not kept. "Save tank" saves it with the tank.');
  }

  // ---- the folds, one for each kind ----
  const rowWords = (food) => [foodSexWord(food), food.young ? 'young' : '', ...(foodFed(food) === null ? [] : [`fed ${foodShare(foodFed(food))}`]),
    food.held ? 'caught!' : food.breed?.mesh ? 'carrying eggs' : ''].filter(Boolean).join(' · ');

  function makeRow(food) {
    const node = make('div', { className: 'animal' });
    const pick = button('', () => watchFood(watched === food ? null : food), 'Click for its stats');
    const name = make('span', {});
    const words = make('small', {});
    pick.className = 'pick';
    pick.append(name, words);
    const out = button('×', () => takeOutFood(food));
    out.className = 'gone';
    node.append(pick, out);
    return { node, pick, name, words, out };
  }

  function showKinds() {
    const byKind = new Map();
    for (const food of foodIndividuals()) {
      if (!byKind.has(food.kind)) byKind.set(food.kind, []);
      byKind.get(food.kind).push(food);
    }
    for (const [kind, entry] of foodPanel.kinds) if (!byKind.has(kind)) { entry.node.remove(); foodPanel.kinds.delete(kind); }
    const order = [...byKind.keys()].sort((first, second) => FOOD_KINDS[first].order - FOOD_KINDS[second].order);
    order.forEach((kind, place) => {
      let entry = foodPanel.kinds.get(kind);
      if (!entry) {
        entry = { ...fold(''), shown: new Map() };
        entry.node.dataset.kind = kind;
        entry.node.addEventListener('toggle', () => { if (entry.node.open) foodPanel.refresh(); });
        foodPanel.kinds.set(kind, entry);
      }
      if (kindsBox.children[place] !== entry.node) kindsBox.insertBefore(entry.node, kindsBox.children[place] ?? null);
      const foods = byKind.get(kind);
      const young = foods.filter((food) => food.young).length;
      setText(entry.head, `${foodKindTitle(kind)} (${foods.length}${young ? `, ${young} young` : ''})`);
      if (!entry.node.open) return;                    // shut: its rows wait until it is opened
      const wanted = new Set(foods);
      for (const [food, row] of entry.shown) if (!wanted.has(food)) { row.node.remove(); entry.shown.delete(food); }
      for (const food of foods) {
        let row = entry.shown.get(food);
        if (!row) {
          row = makeRow(food);
          entry.shown.set(food, row);
          entry.rows.append(row.node);
        }
        const { name } = food.individual;
        setText(row.name, name);
        setText(row.words, rowWords(food));
        row.pick.classList.toggle('watch', watched === food);
        if (row.out.title !== `Take ${name} out of the tank`) row.out.title = row.out.ariaLabel = `Take ${name} out of the tank`;
      }
    });
  }

  let goneShown = null;
  function showGone() {
    gone.node.hidden = !FOODLIFE.gone.length;
    const lines = FOODLIFE.gone.map((one) => `${one.name} the ${one.kind}: ${one.fate}, after ${foodTime(one.here)} here.`);
    const text = lines.join('\n');
    if (text === goneShown) return;
    goneShown = text;
    gone.head.textContent = `No longer here (the last ${lines.length})`;
    gone.rows.replaceChildren(...lines.map((line) => make('div', { className: 'note', textContent: line })));
  }

  const fileBox = make('input', { type: 'file', accept: '.json', multiple: true, hidden: true, id: 'foodFile' });
  fileBox.addEventListener('change', async () => {
    for (const file of [...fileBox.files]) {
      try {
        if (file.size > 100000) throw new Error('It is too big to be a saved animal.');
        returnFood(JSON.parse(await file.text()));
      } catch (error) { complain(`Could not open ${file.name}: ${error.message ?? error}`); }
    }
    fileBox.value = '';
  });
  let keptShown = null;
  function showKept() {
    const here = new Set(foodIndividuals().map((food) => food.individual.id));
    const list = FOODLIFE.kept.size ? readKept() : [];
    const text = JSON.stringify(list.map((entry) => [entry.id, entry.name, entry.fate, here.has(entry.id)]));
    if (text === keptShown) return;
    keptShown = text;
    kept.head.textContent = `Small animals you keep (${list.length})`;
    const rows = list.map((entry) => {
      const row = make('div', { className: 'saved' });
      const words = `${entry.name} (${FOOD_KINDS[entry.kind]?.name ?? 'unknown kind'})${here.has(entry.id) ? '' : entry.fate ? `: ${entry.fate}` : ''}`;
      row.append(make('span', { textContent: words }),
        button(here.has(entry.id) ? 'Find' : 'Put in', () => returnFood(entry)),
        button('Delete', () => {
          if (!window.confirm(`Delete the kept ${FOOD_KINDS[entry.kind]?.name ?? 'animal'} "${entry.name}"? This cannot be undone. (One in the tank stays there.)`)) return;
          writeKept(readKept().filter((other) => other.id !== entry.id));
          foodPanel.refresh();
        }));
      return row;
    });
    const open = make('div', { className: 'row' });
    open.append(button('Open a file…', () => fileBox.click()));
    kept.rows.replaceChildren(...(rows.length ? rows : [make('div', { className: 'note', textContent: 'None yet. Choose one above and press Keep.' })]), open, fileBox);
  }

  foodPanel.refresh = () => { showKinds(); showGone(); showKept(); showWatched(); };
  foodPanel.changed = () => { editor.open = false; };
  foodPanel.openKind = (kind) => { const entry = foodPanel.kinds.get(kind); if (entry) entry.node.open = true; };

  // Twice a second, and only while it can be seen.
  let ticks = 0;
  const controlsPanel = document.getElementById('controls');
  setInterval(() => {
    if (++ticks % 20 === 0) keepKeptFoods();
    if (document.hidden || controlsPanel.hidden || controlsPanel.classList.contains('min')) return;
    foodPanel.refresh();
  }, 500);
  window.addEventListener('pagehide', keepKeptFoods);
  foodPanel.refresh();
}

// The words of the "Follow" box: it follows whichever you watch.
function sayFollow() {
  const name = watched ? watched.individual.name : `the ${cast.selected.def.name.toLowerCase()}`;
  document.getElementById('followWords').textContent = `Follow ${name}`;
}
cast.onChange(() => { if (watched) sayFollow(); });

// Chooses the small animal to watch, or none.
function watchFood(food) {
  if (watched === food) return;
  watched = food;
  statusClock = 0;                                     // the line below the tank says so at once
  sayFollow();
  foodPanel.changed?.();
  foodPanel.refresh();
}

// W: the small animal under the pointer.
KEYS.w = () => {
  if (!pointerAt) return;
  aimRay(pointerAt);
  let best = null;
  let nearest = Infinity;
  const spot = new THREE.Vector3();
  for (const food of foodIndividuals()) {
    if (food.boxed || !ray.ray.intersectSphere(new THREE.Sphere(food.position, Math.max(food.radius, 0.6)), spot)) continue;
    const distance = spot.distanceTo(camera.position);
    if (distance < nearest) { nearest = distance; best = food; }
  }
  if (best) watchFood(best);
};

// For testing.
window.tank.foodLife = {
  all: foodIndividuals, stats: foodStats, status: foodStatus, fed: foodFed, traitsFor: foodTraitsFor, describe: describeFood,
  watch: watchFood, takeOut: takeOutFood, keep: keepFood, kept: readKept, putBack: returnFood, capture: captureFood,
  get watched() { return watched; }, get gone() { return FOODLIFE.gone; }, get known() { return FOODLIFE.known; },
  refresh: () => foodPanel.refresh(), step: foodLifeStep, isAnimal: isFoodAnimal, save: () => captureTank(), load: (data) => restoreTank(data),
};

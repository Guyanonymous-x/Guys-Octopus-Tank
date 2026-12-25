// Individual octopuses: what makes each one unlike the others, kept inside what
// its kind allows, and saved with what it has learnt. Everything here works on any
// Octopus, so a tank with several can use it too. The panel is in
// 85_individuals_panel.js.

const INDIVIDUAL_FORMAT = 'octopus-individual';
const INDIVIDUAL_STORE = 'octopusIndividuals'; // where the browser keeps your octopuses
const TIMES = ['dusk', 'day', 'night', 'dawn'];
const FOODS = ['any', 'crab', 'shrimp', 'fish', 'clam'];
const SIDES = ['either', 'left', 'right'];

// Where a range comes from. 'source': the range itself is published. 'seen':
// published work shows octopuses differ in this, but the numbers are Claude's
// guess. 'guess': both are Claude's guess.
const BASIS_WORDS = { source: 'from a source', seen: "real difference, numbers Claude's guess", guess: "Claude's guess" };

const INDIVIDUAL_SOURCES = {
  size: 'Adult common octopuses are about 13 to 25 cm in mantle (body sac) length: FAO species account; Wikipedia, "Common octopus".',
  solving: 'Common octopuses differed in how fast, and whether, they opened a puzzle box: study in the journal Biology, 2023.',
  temper: 'Common octopuses differ in exploring and boldness: studies in Biology, 2023, and Behaviour, 2024.',
  time: 'Common octopuses differed one from another in when they were active: Meisel and others, Journal of Comparative Psychology, 2006.',
  side: 'Each of 8 common octopuses favoured one eye, 5 the left and 3 the right: Byrne and others, Animal Behaviour, 2002.',
  arm: 'Half of the common octopuses caught in the Bay of Naples had damage to one or more arms (study, 2016). Arms grow back.',
};

// The editor's limits for the common octopus. `usual` is the textbook value and
// `spread` how far a random individual strays from it. Another kind gives its own
// in its profile as `ranges: { size: { min, max }, ... }`.
const TRAITS = [
  { key: 'size', group: 'Looks', label: 'Size', min: 0.55, max: 1.05, step: 0.01, usual: 1, spread: 0.16, basis: 'source', from: 'size', show: (value) => `mantle ${Math.round(value * 24.5)} cm`, low: 'small', high: 'large' },
  { key: 'armLength', group: 'Looks', label: 'Arm length', min: 0.9, max: 1.1, step: 0.01, usual: 1, spread: 0.07, basis: 'guess', low: 'short-armed', high: 'long-armed' },
  { key: 'armThick', group: 'Looks', label: 'Arm thickness', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.1, basis: 'guess', low: 'slender arms', high: 'thick arms' },
  { key: 'plump', group: 'Looks', label: 'Body sac width', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.1, basis: 'guess', low: 'narrow body', high: 'round body' },
  { key: 'eyes', group: 'Looks', label: 'Eye size', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.09, basis: 'guess', low: 'small eyes', high: 'big eyes' },
  { key: 'bumps', group: 'Looks', label: 'Skin bumps', min: 0.5, max: 1.6, step: 0.05, usual: 1, spread: 0.4, basis: 'guess', low: 'smooth-skinned', high: 'knobbly' },
  { key: 'horns', group: 'Looks', label: 'Points over the eyes', min: 0.5, max: 1.6, step: 0.05, usual: 1, spread: 0.4, basis: 'guess', low: 'flat brows', high: 'tall horns' },
  { key: 'shade', group: 'Looks', label: 'Colour: redder to yellower', min: -0.03, max: 0.03, step: 0.005, usual: 0, spread: 0.028, basis: 'guess', show: (value) => (value < -0.004 ? 'redder' : value > 0.004 ? 'yellower' : 'usual'), low: 'reddish', high: 'tawny' },
  { key: 'light', group: 'Looks', label: 'Colour: dark to light', min: -0.18, max: 0.18, step: 0.01, usual: 0, spread: 0.13, basis: 'guess', show: (value) => `${value > 0 ? '+' : ''}${Math.round(value * 100)}%`, low: 'dark-skinned', high: 'pale-skinned' },
  { key: 'pattern', group: 'Looks', label: 'Mottling strength', min: 0.4, max: 1, step: 0.01, usual: 0.85, spread: 0.2, basis: 'guess', low: 'plain', high: 'boldly mottled' },
  { key: 'spots', group: 'Looks', label: 'Mottling fineness', min: 1.4, max: 2.8, step: 0.05, usual: 2, spread: 0.5, basis: 'guess', show: (value) => value.toFixed(2), low: 'big blotches', high: 'fine speckles' },
  { key: 'lostArm', group: 'Looks', label: 'Arm still growing back', choices: [0, 1, 2, 3, 4, 5, 6, 7, 8], usual: 0, basis: 'source', from: 'arm', words: (value) => (value ? `arm ${value} (${value <= 4 ? 'left' : 'right'} side)` : 'none') },
  { key: 'regrown', group: 'Looks', label: 'How much has grown back', min: 0.45, max: 0.9, step: 0.01, usual: 0.7, spread: 0.2, basis: 'guess' },

  { key: 'curiosity', group: 'Nature', label: 'Curiosity', min: 0.05, max: 1, step: 0.01, usual: 0.8, spread: 0.35, basis: 'seen', from: 'temper', low: 'wary of new things', high: 'very curious' },
  { key: 'boldness', group: 'Nature', label: 'Boldness', min: 0.05, max: 1, step: 0.01, usual: 0.6, spread: 0.35, basis: 'seen', from: 'temper', low: 'shy', high: 'bold' },
  { key: 'activity', group: 'Nature', label: 'Restlessness', min: 0.05, max: 1, step: 0.01, usual: 0.6, spread: 0.3, basis: 'guess', low: 'calm', high: 'restless' },

  { key: 'likeExplore', group: 'Likes', label: 'Exploring and watching', min: 0.25, max: 2.5, step: 0.05, usual: 1, spread: 0.6, basis: 'guess', low: 'a stay-at-home', high: 'an explorer' },
  { key: 'likePlay', group: 'Likes', label: 'Play and puzzles', min: 0.25, max: 2.5, step: 0.05, usual: 1, spread: 0.7, basis: 'guess', low: 'not much of a player', high: 'playful' },
  { key: 'likeClimb', group: 'Likes', label: 'Climbing and squeezing through', min: 0.1, max: 3, step: 0.05, usual: 1, spread: 0.9, basis: 'guess', low: 'stays on the sand', high: 'a climber' },
  { key: 'likeBuild', group: 'Likes', label: 'Moving stones about', min: 0.1, max: 3, step: 0.05, usual: 1, spread: 0.9, basis: 'guess', low: 'untidy', high: 'a builder' },
  { key: 'likeRest', group: 'Likes', label: 'Resting and hiding', min: 0.3, max: 2.5, step: 0.05, usual: 1, spread: 0.55, basis: 'guess', low: 'rarely rests', high: 'loves its den' },
  { key: 'likeSwim', group: 'Likes', label: 'Jetting about', min: 0.2, max: 3, step: 0.05, usual: 1, spread: 0.7, basis: 'guess', low: 'walks everywhere', high: 'a swimmer' },

  { key: 'solving', group: 'Skills', label: 'Puzzle solving', min: 0.6, max: 1.6, step: 0.01, usual: 1, spread: 0.35, basis: 'seen', from: 'solving', low: 'slow at puzzles', high: 'clever at puzzles' },
  { key: 'learning', group: 'Skills', label: 'Learning the lamp', min: 0.18, max: 0.5, step: 0.01, usual: 0.34, spread: 0.13, basis: 'seen', from: 'solving', show: (value) => `${Math.round(value * 100)}% a meal`, low: 'slow to learn', high: 'quick to learn' },
  { key: 'memory', group: 'Skills', label: 'Holding on to what it learnt', min: 0.6, max: 1.7, step: 0.01, usual: 1, spread: 0.35, basis: 'guess', low: 'forgetful', high: 'long memory' },
  { key: 'hunting', group: 'Skills', label: 'Hunting aim', min: 0.7, max: 1.6, step: 0.01, usual: 1, spread: 0.3, basis: 'guess', low: 'clumsy hunter', high: 'sharp hunter' },
  { key: 'strength', group: 'Skills', label: 'Arm strength', min: 0.75, max: 1.25, step: 0.01, usual: 1, spread: 0.18, basis: 'guess', low: 'weak arms', high: 'strong arms' },
  { key: 'quickness', group: 'Skills', label: 'Quickness', min: 0.8, max: 1.25, step: 0.01, usual: 1, spread: 0.15, basis: 'guess', low: 'slow-moving', high: 'quick' },
  { key: 'jet', group: 'Skills', label: 'Jet power', min: 0.8, max: 1.25, step: 0.01, usual: 1, spread: 0.14, basis: 'guess', low: 'weak jet', high: 'strong jet' },
  { key: 'camouflage', group: 'Skills', label: 'Camouflage', min: 0.65, max: 1, step: 0.01, usual: 0.9, spread: 0.12, basis: 'guess', low: 'easy to spot', high: 'master of disguise' },
  { key: 'ink', group: 'Skills', label: 'Ink clouds before it runs out', min: 2, max: 5, step: 1, usual: 3, spread: 1, basis: 'guess', show: (value) => `${value}`, low: 'little ink', high: 'plenty of ink' },

  { key: 'busy', group: 'Habits', label: 'Busiest time', choices: TIMES, usual: 'dusk', basis: 'source', from: 'time', words: (value) => value },
  { key: 'side', group: 'Habits', label: 'Favourite eye and arms', choices: SIDES, usual: 'either', basis: 'source', from: 'side', words: (value) => value },
  { key: 'food', group: 'Habits', label: 'Favourite food', choices: FOODS, usual: 'any', basis: 'guess', words: (value) => (value === 'fish' ? 'small fish' : value) },
  { key: 'appetite', group: 'Habits', label: 'Appetite', min: 0.7, max: 1.45, step: 0.01, usual: 1, spread: 0.3, basis: 'guess', low: 'picky eater', high: 'greedy' },
];

const NAMES = ['Pebble', 'Inkwell', 'Mango', 'Pickle', 'Coral', 'Biscuit', 'Marble', 'Squid-not', 'Olive', 'Tansy', 'Rusty', 'Nimbus',
  'Clove', 'Pesto', 'Barnacle', 'Juniper', 'Fig', 'Saffron', 'Wobble', 'Kelp', 'Ziggy', 'Plum', 'Sorrel', 'Noodle', 'Ember',
  'Limpet', 'Cricket', 'Ochre', 'Sprocket', 'Dulse', 'Pumpkin', 'Quill'];

const copyOf = (value) => JSON.parse(JSON.stringify(value));
const newId = () => `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

// The traits as this kind of octopus allows them.
function traitsFor(species) {
  const own = OCTOPUS_PROFILES.get(species)?.ranges ?? {};
  return TRAITS.map((trait) => ({ ...trait, ...own[trait.key] }));
}

// One value made safe: a number inside the range, or one of the choices.
function held(trait, value) {
  if (trait.choices) return trait.choices.includes(value) ? value : trait.usual;
  if (typeof value !== 'number' || !Number.isFinite(value)) return trait.usual;
  const inside = clamp(value, trait.min, trait.max);
  return trait.step === 1 ? Math.round(inside) : Number(inside.toFixed(3));
}

const usualTraits = (species) => Object.fromEntries(traitsFor(species).map((trait) => [trait.key, held(trait, trait.usual)]));

function randomTraits(species, seed) {
  const random = seededRandom(seed * 7919 + 17);
  const oneOf = (list) => list[Math.floor(random() * list.length)];
  return Object.fromEntries(traitsFor(species).map((trait) => {
    let value;
    if (!trait.choices) value = held(trait, trait.usual + (random() + random() - 1) * trait.spread);
    else if (trait.key === 'lostArm') value = random() < 0.3 ? oneOf(trait.choices.slice(1)) : 0;
    else if (trait.key === 'side') value = random() < 0.625 ? 'left' : 'right'; // as in the 8 studied
    else if (trait.key === 'busy') value = random() < 0.4 ? trait.usual : oneOf(trait.choices);
    else value = oneOf(trait.choices);
    return [trait.key, value];
  }));
}

// Seed 0 is the textbook octopus; any other seed gives one all of its own.
function newIndividual(species, seed) {
  return {
    format: INDIVIDUAL_FORMAT, version: 1, id: newId(),
    name: seed === 0 ? 'Textbook' : NAMES[Math.floor(hashNumber(seed) * NAMES.length) % NAMES.length],
    species, seed,
    traits: seed === 0 ? usualTraits(species) : randomTraits(species, seed),
    state: null,
  };
}

// A record from the browser or a file, made safe to use.
function cleanIndividual(data) {
  if (!data || data.format !== INDIVIDUAL_FORMAT) throw new Error('This is not a saved octopus.');
  if (!OCTOPUS_PROFILES.has(data.species)) throw new Error(`This app does not have the kind of octopus called "${String(data.species).slice(0, 40)}".`);
  const traits = Object.fromEntries(traitsFor(data.species).map((trait) => [trait.key, held(trait, data.traits?.[trait.key])]));
  const state = data.state && typeof data.state === 'object' ? copyOf(data.state) : null;
  return {
    format: INDIVIDUAL_FORMAT, version: 1,
    id: typeof data.id === 'string' && data.id ? data.id.slice(0, 40) : newId(),
    name: String(data.name ?? 'Unnamed').slice(0, 40),
    species: data.species,
    seed: Number.isFinite(data.seed) ? Math.floor(data.seed) : 1,
    traits, state,
  };
}

// The full profile that the body, arms and brain are built from.
function individualProfile(record) {
  const { ranges, ...kind } = OCTOPUS_PROFILES.get(record.species);
  const profile = structuredClone(kind);
  const usual = OCTOPUS_PROFILES.get(record.species);
  const traits = Object.fromEntries(traitsFor(record.species).map((trait) => [trait.key, held(trait, record.traits?.[trait.key])]));
  const random = seededRandom(record.seed * 331 + 5);
  profile.seed = record.seed;

  const { body, arms, look, motion } = profile;
  body.scale *= traits.size;
  body.mantleWidth *= traits.plump;
  body.eyeRadius *= traits.eyes;
  body.papillae *= traits.bumps;
  body.horns *= traits.horns;
  arms.baseRadius *= traits.armThick;
  // No two arms are quite alike, and one may be growing back.
  arms.eachScale = Array.from({ length: arms.count }, (unused, index) => traits.armLength
    * (1 + (record.seed === 0 ? 0 : (random() * 2 - 1) * 0.04)) * (traits.lostArm === index + 1 ? traits.regrown : 1));
  for (const part of ['skin', 'dark', 'light', 'belly']) look[part] = shiftColour(look[part], traits.shade, traits.light);
  look.patternStrength = traits.pattern;
  look.patternScale = traits.spots;
  motion.pace *= traits.quickness;
  motion.jetStrength *= traits.jet;
  profile.temperament = { ...profile.temperament, curiosity: traits.curiosity, boldness: traits.boldness, activity: traits.activity };

  // How often it chooses each thing: its likes, bent by its nature. The textbook
  // values give the kind's own numbers exactly.
  const nature = (name) => (0.3 + traits[name]) / (0.3 + (usual.temperament[name] ?? 0.6));
  const often = {
    explore: traits.likeExplore * nature('curiosity'), watch: traits.likeExplore,
    play: traits.likePlay * nature('curiosity'), puzzle: traits.likePlay,
    swim: traits.likeSwim * nature('activity'),
    squeeze: traits.likeClimb * nature('boldness'), climb: traits.likeClimb * nature('boldness'),
    carry: traits.likeBuild, den: traits.likeBuild,
    rest: traits.likeRest / nature('activity'), sleep: traits.likeRest,
    hide: traits.likeRest / nature('boldness'), blend: traits.likeRest / nature('boldness'),
  };
  for (const name of Object.keys(profile.behaviours)) profile.behaviours[name] *= often[name] ?? 1;

  profile.carry.maxRadius *= traits.strength * Math.sqrt(traits.size);
  profile.learning.gain = traits.learning;
  profile.learning.forget = usual.learning.forget / traits.memory;
  profile.skin.camouflage = traits.camouflage;
  profile.ink.clouds = Math.round(traits.ink);
  // Its busiest time changes places with the kind's usual one.
  const peak = Object.keys(usual.daily).reduce((best, part) => (usual.daily[part] > usual.daily[best] ? part : best));
  [profile.daily[peak], profile.daily[traits.busy]] = [usual.daily[traits.busy], usual.daily[peak]];
  profile.own = {
    solving: traits.solving, hunting: traits.hunting, strength: traits.strength,
    appetite: traits.appetite, food: traits.food, side: traits.side,
  };
  return profile;
}

// The words that set it apart, strongest first.
function describeIndividual(record, most = 5) {
  const marks = [];
  for (const trait of traitsFor(record.species)) {
    const value = record.traits[trait.key];
    if (trait.key === 'lostArm') { if (value) marks.push([0.95, 'one arm growing back']); }
    else if (trait.key === 'side') { if (value !== 'either') marks.push([0.55, `${value}-eyed`]); }
    else if (trait.key === 'busy') { if (value !== trait.usual) marks.push([0.6, `busiest ${value === 'day' ? 'by day' : `at ${value}`}`]); }
    else if (trait.key === 'food') { if (value !== 'any') marks.push([0.5, `fond of ${trait.words(value)}`]); }
    else if (trait.low) {
      const off = value - trait.usual;
      const share = Math.abs(off) / trait.spread; // how far out for a random one
      if (share > 0.45) marks.push([Math.min(share, 1.4), off < 0 ? trait.low : trait.high]);
    }
  }
  return marks.sort((first, second) => second[0] - first[0]).slice(0, most).map((mark) => mark[1]);
}

// ---- its life so far ----

// What it has learnt and how it is now. The whole memory is kept, so anything
// learnt that is added later is saved too (keep it to plain data).
function lifeOf(octopus) {
  return { memory: copyOf(octopus.memory), hunger: octopus.hunger, ink: octopus.ink };
}

function wakeIndividual(octopus, record) {
  octopus.individual = record;
  const state = record.state;
  if (!state) return;
  const memory = copyOf(state.memory ?? {});
  memory.spot = clamp(Number(memory.spot) || 0, 0, 1);
  memory.solved = Object.fromEntries(Object.entries(memory.solved ?? {}).filter(([, times]) => Number.isFinite(times)));
  Object.assign(octopus.memory, memory);
  if (Number.isFinite(state.hunger)) octopus.hunger = clamp(state.hunger, 0, 1);
  if (Number.isFinite(state.ink)) octopus.ink = clamp(state.ink, 0, octopus.profile.ink.clouds);
}

// The record of a living octopus, ready to save (also for saving a whole tank).
function captureIndividual(octopus) {
  return { ...copyOf(octopus.individual), state: lifeOf(octopus) };
}

// ---- keeping them in the browser ----

function readStore() {
  try {
    const store = JSON.parse(localStorage.getItem(INDIVIDUAL_STORE) ?? 'null');
    if (store && Array.isArray(store.list)) return store;
  } catch { /* not allowed, or spoilt */ }
  return { version: 1, current: null, list: [] };
}

function writeStore(store) {
  try { localStorage.setItem(INDIVIDUAL_STORE, JSON.stringify(store)); return true; } catch { return false; }
}

// Saves name, traits and life; adds it if new. False if the browser refuses.
function saveIndividual(octopus) {
  const store = readStore();
  const record = captureIndividual(octopus);
  const at = store.list.findIndex((entry) => entry.id === record.id);
  if (at < 0) store.list.push(record); else store.list[at] = record;
  store.current = record.id;
  return writeStore(store);
}

// A saved octopus keeps what it learns without being asked. Changes to its
// traits wait for Save, so trying a slider never overwrites it.
function keepIndividual(octopus) {
  if (!octopus?.individual) return;
  const store = readStore();
  const entry = store.list.find((saved) => saved.id === octopus.individual.id);
  if (!entry) return;
  entry.state = lifeOf(octopus);
  writeStore(store);
}

// ---- making the traits tell ----
// Added around what other files do, so those stay as they are.

const sideOfArm = (arm, count) => (arm.index < count / 2 ? 'left' : 'right'); // arm 0 is front left

Object.assign(Octopus.prototype, {
  // It reaches with its favoured side when it can.
  reachFor(point, hold = 1.2, situation = null) {
    const near = this.nearestArms(point, 3);
    const side = this.profile.own?.side;
    const liked = near.filter((arm) => sideOfArm(arm, this.arms.length) === side);
    const pool = liked.length && Math.random() < 0.8 ? liked : near;
    const arm = pool[Math.floor(Math.random() * pool.length)];
    if (arm && arm.activity !== 'reach') arm.start('reach', { target: point, duration: hold, situation });
    return arm;
  },
});

{
  // Looking on idly, it turns its favoured eye to what it watches.
  const orient = Octopus.prototype.orient;
  Octopus.prototype.orient = function (dt) {
    const side = this.profile.own?.side;
    if (side === 'either' || !side || this.meal || this.faceOn || !['settle', 'hover'].includes(this.mode)) {
      orient.call(this, dt);
      return;
    }
    const real = this.focus;
    const turn = side === 'left' ? -1.6 : 1.6;
    this.focus = real.clone().sub(this.position).applyAxisAngle(AXIS_UP, turn).add(this.position);
    orient.call(this, dt);
    this.focus = real;
  };

  const update = Octopus.prototype.update;
  Octopus.prototype.update = function (dt) {
    update.call(this, dt);
    this.hunger = clamp(this.hunger + dt * ((this.profile.own?.appetite ?? 1) - 1) / 300, 0, 1);
  };

  // Strong arms pull more clams open without drilling.
  const catchFood = Octopus.prototype.catchFood;
  Octopus.prototype.catchFood = function (food) {
    const caught = catchFood.call(this, food);
    if (caught) this.meal.pullOpens = Math.random() < PULL_WINS * (this.profile.own?.strength ?? 1) ** 2;
    return caught;
  };

  // A favourite food is worth going further for.
  const tempting = Things.prototype.tempting;
  Things.prototype.tempting = function (from) {
    const nearest = tempting.call(this, from);
    if (!nearest || !this.favourite || this.favourite === 'any' || nearest.kind === this.favourite) return nearest;
    const all = this.food;
    this.food = all.filter((food) => food.kind === this.favourite);
    const liked = tempting.call(this, from);
    this.food = all;
    return liked && liked.position.distanceTo(from) < nearest.position.distanceTo(from) * 1.5 + 4 ? liked : nearest;
  };

  const decide = Brain.prototype.decide;
  Brain.prototype.decide = function (dt) {
    this.things.favourite = this.octopus.profile.own?.food;
    decide.call(this, dt);
  };

  // A sharp hunter's strike is dodged less often.
  const hunt = BEHAVIOURS.hunt.update;
  BEHAVIOURS.hunt.update = function (brain, dt) {
    const before = brain.plan?.stage;
    const done = hunt.call(this, brain, dt);
    if (before === 'chase' && brain.plan?.stage === 'strike') {
      const chance = (brain.plan.food.stamina * 0.95 - 0.1) / (brain.octopus.profile.own?.hunting ?? 1);
      brain.plan.slips = Math.random() < Math.min(0.95, chance); // even a clumsy one gets lucky
    }
    return done;
  };

  // A clever one wastes fewer tries and works the catch quicker.
  const { start: puzzleStart, update: puzzleUpdate } = BEHAVIOURS.puzzle;
  BEHAVIOURS.puzzle.start = function (brain, entry) {
    puzzleStart.call(this, brain, entry);
    if (brain.current !== 'puzzle' || !brain.plan?.box) return;
    const solving = brain.octopus.profile.own?.solving ?? 1;
    brain.plan.tries = Math.max(0, brain.plan.tries + (solving >= 1.25 ? -1 : solving <= 0.8 ? 1 : 0));
  };
  BEHAVIOURS.puzzle.update = function (brain, dt) {
    const working = brain.plan?.stage === 'work';
    return puzzleUpdate.call(this, brain, working ? dt * (brain.octopus.profile.own?.solving ?? 1) : dt);
  };
}

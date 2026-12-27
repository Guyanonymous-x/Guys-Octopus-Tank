// ID mode: point at anything in the tank and a small card says what it is, what
// it is doing and a few plain lines about it. The words are in 95_id_facts.js.
//
// Off, it does nothing at all. On, it looks at most about eight times a second
// while the pointer moves, and twice a second while a card is up (animals move
// under a still pointer): never once a frame. It changes no click and no drag,
// but for one thing: a tap on a touch screen only shows the card, as each tap
// would else knock on the glass and frighten what you want to look at.

const ID = { on: false, aim: null, touch: false, card: null, look: 0, timer: 0, shown: '', picks: 0 };
const ID_LOOK_MS = 120;               // least time between two looks
const ID_AGAIN_MS = 500;              // how often a card that is up is looked at again
const ID_REACH = 9;                   // how near the pointer must be to a tiny thing, in pixels
const ID_FILM = 0.2;                  // film thinner than this can hardly be seen
const idWord = (text) => (text ? text[0].toUpperCase() + text.slice(1) : '');
const idBare = (name) => name.replace(/^the /, '');
const idBreeding = () => typeof BREED !== 'undefined';

// ---------------------------------------------------------------- what a leg or a shell came from
// Each food's body remembers its kind, and a piece taken off it is noted down.
const idPieceOf = new WeakMap();
for (const [kind, spec] of Object.entries(FOOD_KINDS)) {
  const build = spec.build;
  if (!build) continue;
  spec.build = function (group, ...rest) {
    const moving = build.call(this, group, ...rest);
    group.userData.idKind = kind;
    return moving;
  };
}
for (const food of [...things.food, ...tankLife.snails, ...tankLife.stars]) food.body.userData.idKind = food.kind;
{
  const addScrap = things.addScrap;
  things.addScrap = function (part, ...rest) {
    for (let node = part; node; node = node.parent) {
      if (!node.userData.idKind) continue;
      idPieceOf.set(part, { kind: node.userData.idKind, whole: node === part });
      break;
    }
    return addScrap.call(this, part, ...rest);
  };
}

// ---------------------------------------------------------------- the words
// A card: { title, tag (living, dead, waste, ...), latin, now, lines }.
function idCreatureCard(creature) {
  const { def, record } = creature;
  const id = def.records?.variantOf?.(record) ?? record?.variant;
  const variant = def.variantList?.().find((entry) => entry.id === id);
  const facts = ID_ANIMALS[creature.kind] ?? ID_ANIMALS[id] ?? {};     // by kind first: two kinds have a variant called 'common'
  const dead = creature.breed?.stage === 'dead' || creature.health <= 0;
  const status = creature.status?.() ?? {};
  const hurt = !dead && creature.health < 0.6 && !creature.waterTrouble?.() ? 'It is hurt, and will heal by itself.' : '';
  const own = creature.name && creature.name !== def.name;
  const what = variant?.name ?? def.name;
  return {
    title: own ? creature.name : what,
    tag: `${dead ? 'Dead' : 'Living'} animal${own ? ` · ${what}` : ''}`,
    latin: facts.latin ?? variant?.latin,
    now: dead ? 'It has died.' : status.doing,
    lines: [dead ? '' : status.why, creature.waterNotice?.(), hurt, ...(facts.lines ?? [])],
  };
}

function idWormCard(creature, patch) {
  const card = idCreatureCard(creature);
  const count = Math.max(1, Math.round(patch.count));
  card.title = `Blackworms: a tuft of about ${count}`;
  card.tag = 'Living animals';
  card.now = patch.scared > 0 || patch.hide > 0.5 ? 'Pulled down into the sand: something came near' : 'Waving their tails in the water to breathe';
  card.lines = [...card.lines.slice(1)];
  return card;
}

// What a small animal is doing, from what its own file keeps about it.
function idFoodDoing(food) {
  const { userData } = food.body;
  const family = food.spec.family ?? (food.spec.snail ? 'snail' : food.kind);
  if (food.dragged) return 'You are holding it';
  if (food.boxed) return `Shut inside the ${food.boxed.name ?? 'thing round it'}`;
  if (food.held) return `Held by ${foodHolderName(food.holder) || 'an animal'}, to be eaten`;
  if (ID_FOODS[food.kind]?.plant || food.kind === 'kelp') return food.position.y - world.surfaceHeight(food.position.x, food.position.z) > 0.6 ? 'In the water, on its way down' : 'Lying on the bottom';
  if (!food.alive) return '';
  if (food.cleaning) return 'Cleaning a fish';
  if (food.cleanedBy) return 'Holding still to be cleaned';
  if (food.young) return 'Young, and still growing';
  if (family === 'snail') {
    const state = userData.state ?? {};
    if (state.broken) return 'Its shell is broken';
    if (state.under > 0.5) return 'Buried in the sand, with only its breathing tube up';
    if (state.fear > 0 || state.out < 0.3) return 'Shut inside its shell: something frightened it';
    if (state.stuckAt) return 'On its back, and it cannot turn over';
    if (Math.abs(state.roll ?? 0) > 0.3) return 'Tipped over, and righting itself';
    if (state.prey) return state.eating ? `Eating a ${state.prey.label}` : `Hunting a ${state.prey.label}`;
    if (state.gulping > 0) return 'Taking a breath of air';
    if (state.meal) return 'Going to a meal';
    if (state.flee > 0) return 'Getting away';
    if (food.film?.target) return 'On its way to thicker algae';
    if (ID_GRAZERS.has(food.kind) && algae.at(food.position) > 0.05) return 'Scraping algae off what it is on';
    return state.grazing > 0 ? 'Resting' : 'Creeping about';
  }
  if (food.kind === 'starfish') {
    const state = userData.state ?? {};
    if (state.flip > 0) return 'On its back, and turning itself over';
    if (state.feeding) return 'Eating a clam, with its stomach pushed in';
    if (state.clingFor > 0) return 'Clinging on tight';
    if (state.fear > 0) return 'Walking away from danger';
    if (state.prey) return 'Walking to a clam';
    return state.mode === 'rest' ? 'Resting' : 'Walking on its tube feet';
  }
  if (food.kind === 'clam') {
    const life = userData.life ?? {};
    if (life.dug > 0.95) return 'Buried, with its two tubes up';
    if (life.dug > 0) return 'Digging itself in';
    return life.out > 0.5 ? 'Open a crack, with its tubes out' : 'Shut tight';
  }
  if (food.fright > 0) return food.kind === 'crab' ? 'Claws up: something frightened it' : 'Fleeing';
  if (food.kind === 'crab' && userData.crab?.dug > 0.5) return 'Dug into the sand up to its eyes';
  if (food.film?.target) return 'On its way to thicker algae';
  if (food.speed > 0.08) return food.spec.swims ? 'Swimming about' : 'Moving about';
  return food.spec.swims ? 'Swimming slowly' : 'Resting, or picking at what is under it';
}
const ID_GRAZERS = new Set(['snail', 'trochus', 'turbo', 'astraea', 'cerith', 'ramshorn', 'trumpet_snail', 'mystery_snail', 'nerite']);

function idFoodCard(food) {
  const facts = ID_FOODS[food.kind] ?? {};
  // A shell its owner was eaten out of, still lying there.
  const empty = !food.alive && food.ignoreFor >= 1e6;
  if (empty) {
    return { title: `Empty shell of a ${food.label}`, tag: 'Remains', latin: facts.latin, now: 'Something ate the snail out of it',
      lines: ['The shell is hard and stays long after the soft body has gone.'] };
  }
  const sex = food.sex === 'both' ? ', male and female in one' : ['male', 'female'].includes(food.sex) ? `, ${food.sex}` : '';
  const alike = [...things.food, ...tankLife.snails, ...tankLife.stars].filter((one) => one.kind === food.kind && one.alive);
  const lines = [];
  const own = food.alive ? food.individual : null;     // its name and stats: 90_food_individuals.js
  if (own) {
    lines.push(`${breedWord(foodStatLine(food, ['Size', 'Age', 'Fed', 'Strength to flee', 'In the tank for']))}.`);
    const did = foodStatLine(food, ['Algae eaten', 'Other food', 'Attacks lived through', 'Times with eggs']);
    const traits = describeFood(food);
    lines.push([traits.length ? `${breedWord(traits.join(', '))}.` : '', did ? `${breedWord(did)}.` : ''].filter(Boolean).join(' '));
  }
  if (food.alive && !facts.plant && food.kind !== 'kelp') {
    lines.push(`${alike.length > 1 ? `One of ${alike.length} of its kind here` : 'The only one of its kind here'}${food.resident ? '; it lives in this tank' : ''}.`);
    if (world.suitsFood && !world.suitsFood(food.kind)) lines.push('This water is wrong for it.');
  }
  if (food.breed?.mesh) lines.push('It is carrying eggs.');
  lines.push(...(food.alive || facts.plant ? [] : [facts.dead ?? 'It is dead. Animals that eat dead meat may take it.']), ...(facts.lines ?? []));
  if (idBreeding() && food.alive && (food.breed?.mesh || food.young)) lines.push(breedRuleFor(food.kind)?.real);
  const plant = facts.plant || food.kind === 'kelp';
  return {
    title: own?.name ?? facts.title ?? idWord(food.label),
    tag: plant ? 'Food · from the kitchen or the sea' : `${food.alive ? 'Living' : 'Dead'} animal${own ? ` · ${facts.title ?? idWord(food.label)}` : ''}${food.alive ? sex : ''}`,
    latin: facts.latin,
    now: idFoodDoing(food),
    lines,
    most: own ? 7 : 5,                                 // its stats, and still what its kind is like
  };
}

function idScrapCard(scrap) {
  const from = idPieceOf.get(scrap.part);
  const name = from ? (ID_FOODS[from.kind]?.title ?? FOOD_KINDS[from.kind]?.name ?? from.kind).toLowerCase() : '';
  const title = !from ? 'Bits of broken shell'
    : from.kind === 'clam' ? 'Empty half of a clam shell'
      : from.kind === 'fish' ? 'Piece of a fish'
        : from.whole ? `Empty shell of a ${name}` : `Piece of a ${name}`;
  return { title, tag: 'Remains', now: 'Left over from a meal', lines: [
    'The soft parts were eaten; the hard parts stay.',
    'Octopuses push the shells from their meals out of the den, so a heap of them can give a den away (the last part is a guess).',
    'A right-click takes it out.'] };
}

function idThingCard(model) {
  const { toy } = model;
  const inside = [];
  if (model.box?.food) inside.push(`Shut inside: a ${model.box.food.label}.`);
  if (toy?.hide) return { title: idWord(toy.name), tag: 'Hide', now: 'Somewhere for an animal to hide', lines: [...inside, toy.note, 'Octopuses with nowhere to hide do badly: a bare tank is bad for them.'] };
  if (toy?.stone) return { title: 'Loose stone', tag: 'Stone', now: model.carried ? 'Being carried' : '', lines: [toy.note, 'Real octopuses are known for blocking the den door with stones and shells.'] };
  if (toy) {
    const lies = { float: 'It floats at the top', hang: 'It hangs in mid-water', sink: 'It lies on the bottom' }[model.buoyancy];
    const lid = model.lidOff ? 'its lid is off' : '';
    return { title: idWord(toy.name), tag: toy.puzzle ? 'Puzzle' : 'Toy', now: model.carried ? 'Being held' : [lies, lid].filter(Boolean).join('; '),
      lines: [...inside, toy.note, toy.puzzle ? 'Octopuses can work out how to open things to get at food.' : 'Things to do keep an octopus well: toys with moving parts were handled longest.'] };
  }
  return { title: idWord(idBare(model.name ?? 'Your model')), tag: model.lidOf ? 'Lid' : 'Your own 3D model', now: model.lidOf ? `The lid of the ${idBare(model.lidOf.name ?? 'thing')}` : '',
    lines: [...inside, model.lidOf ? '' : 'You put this in. Animals can climb on it, feel it over and hide behind it.'] };
}

function idRockCard(entry) {
  const gap = /gap/.test(entry.name);
  const den = /den/.test(entry.name);
  return { title: idWord(idBare(entry.name)), tag: 'Rock', lines: [
    gap ? 'Two stones with a narrow slit between them. An octopus has no bones: one got through a gap about 5 cm wide (a press report).' : '',
    den ? 'Octopuses make their dens among rocks. A real one may spend most of the day in its den.' : '',
    'Snails and shrimp graze the algae that grows on it, and animals hide against it.',
    'Drag it to move it.'] };
}

function idFilmCard(amount, on) {
  const thick = amount > 0.65 ? 'Thick' : amount > 0.35 ? 'Middling' : 'Thin';
  return { title: 'Algae film', tag: `Living · on ${on}`, now: `${thick} here`, lines: [
    'Tiny living things that grow wherever light falls. A new tank gets a brown film first, and green after that.',
    'Snails and sea urchins scrape it off and leave clean patches. Most small shrimp pick at it, and it slowly thins.',
    'In a real tank the glass needs a wipe every 1 to 2 weeks. Here it grows much faster.'] };
}

const idWaterFigures = () => {
  const water = world.water();
  return `${idWord(water.name)}: ${water.temperature} °C, ${water.salinity} parts of salt in 1,000`;
};
function idWaterCard() {
  const fresh = world.water().salinity < 1;
  return { title: 'Water', tag: 'Water', now: idWaterFigures(), lines: [
    'Every animal here needs water of the right warmth and salt. The wrong water harms it.',
    fresh ? 'Sea animals cannot live in fresh water.' : 'Fresh-water animals cannot live in this.',
    'The pale specks are tiny bits drifting about.'] };
}

const idGlassCard = () => ({ title: 'Glass', tag: 'Part of the tank', now: '', lines: [
  'It keeps the water in. Snails and starfish can walk straight up it.',
  'A knock on it startles animals. How a real octopus takes to tapping was not found, so what it does here is a guess.'] });

function idSandCard(point, side = false) {
  const lines = [
    'Cuttlefish, clams, crabs and some snails bury themselves in it. It is home, hiding place and larder.',
    world.water().salinity < 1 ? 'Droppings and leftovers sink into it, and blackworms live on them (a guess).' : 'Octopuses blow it about with their siphon when they clean out a den.',
  ];
  const track = !side && sandTrail?.marks.some((mark) => Math.hypot(mark.x - point.x, mark.z - point.z) < mark.size + 0.05);
  return { title: side ? 'Sand, seen from the side' : 'Sand', tag: 'The bottom of the tank', now: track ? 'Something dragged over it here and left this track' : '', lines };
}

function idPlantCard(plant) {
  const facts = ID_PLANTS[plant.kind.kind] ?? {};
  const water = plantSuits(plant.kind);
  const now = plant.loose ? 'Pulled up, and floating'
    : !water ? 'Browning: this water is wrong for it'
      : plant.health < 0.95 ? 'Getting its colour back'
        : plant.bitten > 0.05 ? 'Growing, and nibbled by something' : 'Growing';
  const coral = plant.kind.kind === 'coral tubes';
  return { title: idWord(plant.kind.kind), tag: coral ? 'Coral' : plant.kind.group === 'Fresh' ? 'Fresh-water plant' : 'Water plant or seaweed', latin: facts.latin, now: coral ? '' : now,
    lines: [...(facts.lines ?? []), coral ? '' : 'Small animals shelter in plants, and algae eaters clean the leaves.'] };
}

const ID_INK = {
  octopus: ['Octopus ink', 'Octopuses squirt ink when they flee, and hide behind the cloud. It takes time to make more.'],
  cuttlefish: ['Cuttlefish ink', 'Cuttlefish ink is brown. It comes as a cloud to hide in, or as a slimy blob that holds its shape: a decoy.'],
  squid: ['Squid ink', 'Bigfin reef squid ink is blue-black. In a test with a related squid, a shaped blob of ink held up the hunter\'s strike.'],
};
const idInkCard = (kind) => ({ title: ID_INK[kind][0], tag: 'Ink', now: 'Something gave it a fright', lines: [ID_INK[kind][1], 'It thins out and is gone in a few seconds here.'] });

// ---- eggs and young, when breeding is part of the app ----
const ID_EGGS = {
  strings: 'strings of tiny eggs', grapes: 'black eggs like a bunch of grapes', fingers: 'white finger-shaped egg cases',
  jelly: 'a disc of jelly with eggs in it', vases: 'a clump of white egg cases', singles: 'egg cases with one egg in each',
  flat: 'small flat egg cases', sesame: 'white egg cases like sesame seeds', thread: 'a jelly string of eggs', pink: 'a pink clutch of eggs',
  stuck: 'eggs stuck to something', sticky: 'eggs on sticky threads',
};
const ID_BROOD_WHY = { octopus: 'brood', cuttlefish: 'cuttle', squid: 'squid', mantis: 'mantis', crayfish: 'cray', freshfish: 'fish', urchin: 'urchin' };
const idKindName = (kind) => (FOOD_KINDS[kind]?.name ?? CREATURE_KINDS.get(kind)?.name ?? kind).toLowerCase();
const idBreedLine = (kind) => (FOOD_KINDS[kind] ? breedRuleFor(kind)?.real : BREED_WHY[ID_BROOD_WHY[kind]]);
function idClutchCard(clutch) {
  const owner = cast.members.find((member) => member.record.id === clutch.owner);
  return { title: `Eggs of a ${idKindName(clutch.kind)}`, tag: 'Living · eggs',
    now: [idWord(ID_EGGS[clutch.type] ?? ''), owner ? `${owner.name} looks after them` : clutch.left === null ? 'still being laid' : ''].filter(Boolean).join('; '),
    lines: [idBreedLine(clutch.kind), 'Breeding is sped up in this app; the times above are the real ones.'] };
}
const idBroodCard = (brood) => ({ title: `Young ${idKindName(brood.type)}`, tag: 'Living · just hatched', now: `One of ${brood.young.length}, and growing`,
  lines: [idBreedLine(brood.type), 'Most young do not live to grow up.'] });
const ID_CLOUDS = {
  f4b69a: ['A cloud of eggs', 'Some animals cast their eggs straight into the water, where they meet the sperm of others.'],
  f4f4ee: ['A cloud of sperm', 'Some males cast sperm straight into the water, where it meets the eggs of others.'],
  efe8d4: ['A cloud of larvae', 'Newly hatched young, too small to look like their parents yet. They drift with the water.'],
};
function idCloudCard(cloud) {
  const [title, line] = ID_CLOUDS[cloud.points.material.color.getHexString()] ?? ['A cloud of eggs or young', 'Eggs or young let go into the water.'];
  return { title, tag: 'Living', now: 'Drifting away', lines: [line, 'Hardly any come back as grown animals (a guess).'] };
}

// ---------------------------------------------------------------- finding what is there
const idRay = new THREE.Raycaster();
const idSpot = new THREE.Vector3();
const idBox = new THREE.Box3();
const idFlat = (ray, center) => idSpot.subVectors(center, ray.origin).dot(ray.direction);

// Sets the ray through a place on the page, `right` and `down` pixels off it.
function idAim(at, right = 0, down = 0) {
  const box = canvas.getBoundingClientRect();
  idRay.setFromCamera(new THREE.Vector2((at.clientX + right - box.left) / box.width * 2 - 1, -(at.clientY + down - box.top) / box.height * 2 + 1), camera);
  return { width: 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / camera.zoom) / 2) / box.height };  // one pixel, a unit away
}

// Where the ray goes into and out of the tank's water, and through which side.
function idWalls(ray) {
  const box = measureTank();
  let enter = { t: -Infinity, side: '' };
  let leave = { t: Infinity, side: '' };
  for (const [axis, low, high] of [['x', 'left pane', 'right pane'], ['y', 'bottom', 'top'], ['z', 'back', 'front']]) {
    const way = ray.direction[axis];
    if (Math.abs(way) < 1e-9) {
      if (ray.origin[axis] < box.min[axis] || ray.origin[axis] > box.max[axis]) return null;
      continue;
    }
    const first = { t: (box.min[axis] - ray.origin[axis]) / way, side: low };
    const second = { t: (box.max[axis] - ray.origin[axis]) / way, side: high };
    const [near, far] = way > 0 ? [first, second] : [second, first];
    if (near.t > enter.t) enter = near;
    if (far.t < leave.t) leave = far;
  }
  if (leave.t < Math.max(0, enter.t)) return null;
  for (const wall of [enter, leave]) wall.point = ray.at(Math.max(0, wall.t), new THREE.Vector3());
  return { enter, leave, within: enter.t <= 0 };
}

// The bars of the frame, as in buildGlass (30_tank.js).
function idFrameAt(ray) {
  const halfWidth = TANK.width / 2 + 0.25;
  const halfDepth = TANK.depth / 2 + 0.25;
  let nearest = Infinity;
  const bar = (sizeX, sizeY, sizeZ, x, y, z) => {
    idBox.min.set(x - sizeX / 2, y - sizeY / 2, z - sizeZ / 2);
    idBox.max.set(x + sizeX / 2, y + sizeY / 2, z + sizeZ / 2);
    const hit = ray.intersectBox(idBox, idSpot);
    if (hit) nearest = Math.min(nearest, hit.distanceTo(ray.origin));
  };
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) bar(0.35, TANK.height + SAND_DEPTH + 0.4, 0.35, sideX * halfWidth, (TANK.height - SAND_DEPTH - 0.4) / 2, sideZ * halfDepth);
  }
  for (const y of [-SAND_DEPTH - 0.2, TANK.height]) {
    for (const sideZ of [-1, 1]) bar(TANK.width + 0.8, 0.35, 0.35, 0, y, sideZ * halfDepth);
    for (const sideX of [-1, 1]) bar(0.35, 0.35, TANK.depth + 0.8, sideX * halfWidth, y, 0);
  }
  return nearest;
}

// The placed plant whose leaves are under the pointer. The leaves sway in the
// drawing only, so the ray is moved back by as much as they lean at that height.
function idPlantAt(at, limit) {
  let best = null;
  const time = SHARED.time.value;
  for (const plant of planted) {
    idAim(at);
    idBox.setFromObject(plant.group).expandByScalar(0.3);
    const lean = plant.group.children[0]?.material.uniforms.sway.value ?? 0;
    idBox.min.x -= lean; idBox.max.x += lean;
    if (!idRay.ray.intersectBox(idBox, idSpot)) continue;
    if (idSpot.distanceTo(idRay.ray.origin) > limit) continue;
    const { x, z } = plant.group.position;
    const middle = Math.max(0, Math.hypot(x - idRay.ray.origin.x, z - idRay.ray.origin.z) / Math.max(1e-6, Math.hypot(idRay.ray.direction.x, idRay.ray.direction.z)));
    const level = clamp(idRay.ray.origin.y + idRay.ray.direction.y * middle, 0, idBox.max.y);
    const shiftX = Math.sin(time * 1.1 + level * 0.55 + z) * lean * level * 0.16;
    const shiftZ = Math.cos(time * 0.8 + level * 0.4 + x) * lean * level * 0.09;
    if (plant.kind.on === 'float') {                   // small loose leaves: the whole patch counts
      const down = (idBox.max.y - 0.3 - idRay.ray.origin.y) / idRay.ray.direction.y;
      const across = idRay.ray.at(down, idSpot);
      if (down > 0 && down < (best?.depth ?? limit) && Math.hypot(across.x - x, across.z - z) < plant.entry.radius) best = { plant, depth: down };
      continue;
    }
    for (const [right, down] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) {
      idAim(at, right, down);
      idRay.ray.origin.x -= shiftX;
      idRay.ray.origin.z -= shiftZ;
      const [hit] = idRay.intersectObjects(plant.group.children, false);
      if (!hit || hit.distance > (best?.depth ?? limit)) continue;
      best = { plant, depth: hit.distance };
      break;
    }
  }
  idAim(at);
  return best;
}

// Looks along the pointer and returns the card for what is there, or null.
function idLook(at) {
  ID.picks++;
  const pixel = idAim(at).width;
  const { ray } = idRay;
  const walls = idWalls(ray);

  // ---- the solid thing it ends on ----
  const extras = scene.children.filter((mesh) => mesh.name === 'sand bank' || (mesh.isInstancedMesh && mesh.geometry.type === 'IcosahedronGeometry' && mesh.frustumCulled));
  const [hit] = idRay.intersectObjects([...world.pickables, ...extras], true);
  const solid = hit?.distance ?? Infinity;

  // ---- animals and small things: a direct hit first, then the nearest miss ----
  let direct = null;
  let close = null;
  const ball = (center, radius, card) => {
    const along = idFlat(ray, center);
    if (along <= 0 || along - radius > solid + 0.25) return;
    const away = ray.distanceToPoint(center);
    if (away <= radius) {
      const depth = along - Math.sqrt(radius * radius - away * away);
      if (!direct || depth < direct.depth) direct = { depth, card };
      return;
    }
    const miss = away - radius;
    const reach = along * pixel * ID_REACH;
    if (miss < reach && (!close || miss / reach < close.miss)) close = { miss: miss / reach, depth: along, card };
  };

  for (const creature of cast.members) {
    const card = () => idCreatureCard(creature);
    for (const sphere of creature.bodySpheres) ball(sphere.center, sphere.radius * 1.05, card);
    for (const arm of creature.body?.arms ?? []) {
      const last = arm.nodes.length - 1;
      arm.nodes.forEach((node, place) => ball(node, Math.max(lerp(arm.baseRadius, arm.tipRadius, place / last), arm.segment * 0.5), card));
    }
    for (const patch of creature.patches?.patches ?? []) {
      if (patch.count < 0.5) continue;
      const spread = 0.25 + 0.65 * Math.sqrt(clamp(patch.count / 60, 0, 1));
      ball(new THREE.Vector3(patch.x, world.floorHeight(patch.x, patch.z) + 0.15, patch.z), spread * 0.8, () => idWormCard(creature, patch));
    }
    if (creature.skin?.isObject3D) {
      ball(creature.skin.position, 0.3 * (creature.size ?? 1), () => ({ title: 'Shed crayfish shell', tag: 'Remains', now: `${creature.name} grew out of it`, lines: [
        'A crayfish cannot grow inside its hard shell, so it climbs out of it and grows a new one. This one is empty.',
        'It hides while the new shell is soft.'] }));
    }
    if (creature.pebble) ball(creature.pebble.getWorldPosition(new THREE.Vector3()), 0.14, () => ({ title: 'Pebble', tag: 'Stone', now: `${creature.name} is carrying it`, lines: ['A mantis shrimp builds up its burrow with stones and rubble.'] }));
    for (const blob of creature.inkStore?.blobs ?? []) ball(blob.position, blob.size, () => idInkCard('cuttlefish'));
    for (const bit of creature.grit?.bits ?? []) ball(bit.position, bit.size, () => ({ title: 'Thrown-up sand', tag: 'Sand', now: `${creature.name} is digging`, lines: ['Cuttlefish puff water from the funnel to throw sand up, then rake it over their backs.'] }));
    if (creature.blob?.alive && creature.blob.mesh?.visible) ball(creature.blob.mesh.position, 0.45 * creature.blob.size, () => idInkCard('squid'));
  }

  for (const food of [...things.food, ...tankLife.snails, ...tankLife.stars]) {
    if (!food.present || (food.boxed && !food.boxed.box?.open)) continue;          // shut inside: the card of the thing round it says so
    ball(food.position, food.radius * 0.8 * (food.young ? food.body.scale.x : 1), () => idFoodCard(food));
    if (food.burrow) {
      ball(food.burrow.at, 0.25, () => ({ title: 'Burrow of a pistol shrimp', tag: 'Hole in the sand', lines: ['The shrimp digs it and keeps it open. In the sea it often shares it with a goby fish.'] }));
    }
  }
  for (const worm of tankLife.worms) {
    const card = () => ({ title: 'Feather duster worm', tag: 'Living animal', now: worm.out < 0.4 ? 'Pulled into its tube: something came near' : 'Its feathers are spread', lines: [
      'A worm that lives in a tube. It is drawn as a general kind, not from one real one.', 'At any movement nearby it is gone in a blink. Nothing here eats it.'] });
    ball(worm.top, 0.4 * Math.max(0.3, worm.out), card);
    ball(idSpot.copy(worm.top).setY(worm.top.y - 0.4).clone(), 0.2, card);
  }
  for (const prawn of tankLife.shrimp) {
    ball(prawn.group.position, 0.22, () => ({ title: 'Tiny shrimp', tag: 'Living animal', now: prawn.speed > 1 ? 'Darting away' : 'Resting', lines: [
      'One of the small shrimp that live in this tank. It is drawn as a general kind, not from one real one.', 'It darts off when a big animal comes near. Nothing here can catch it.'] }));
  }
  for (const scrap of things.scraps) ball(scrap.position, 0.2, () => idScrapCard(scrap));
  for (const { mesh } of things.morsels.bits) ball(mesh.position, mesh.scale.x, () => ({ title: 'Crumb of food', tag: 'Food', now: 'A bite on its way to a mouth', lines: ['Most animals here take their food in small bites.'] }));
  for (const bit of things.puffs.bits) if (bit.life > 0) ball(bit.position, bit.size, () => ({ title: 'Squirt of water', tag: 'Water', now: 'Blown from an octopus\'s siphon', lines: ['Octopuses squirt water to swim, to clean the den and to push things away. A few squirt people they do not like (keepers\' stories).'] }));
  for (const blob of things.ink.blobs) ball(blob.position, blob.size * 0.8, () => idInkCard('octopus'));
  for (const colony of world.wormColonies ?? []) {
    for (const speck of colony.patches?.specks ?? []) {
      ball(new THREE.Vector3(speck.x, world.floorHeight(speck.x, speck.z) + 0.03, speck.z), 0.09, () => ({ title: 'Fish droppings and leftovers', tag: 'Waste', now: 'Slowly being eaten by the blackworms', lines: [
        'Fish poop and crumbs of food sink to the sand. Left alone, waste fouls the water.',
        'Blackworms live on it and leave tiny clean pellets on top (what they eat is a guess).'] }));
    }
  }
  const grounds = cast.urchinGrounds;
  for (const bit of grounds?.drift ?? []) {
    ball(bit.held ? bit.mesh.getWorldPosition(new THREE.Vector3()) : bit.position, 0.25 * bit.size, () => ({ title: 'Drifting scrap of kelp', tag: 'Food', now: bit.held ? 'Caught by a sea urchin' : bit.resting ? 'It has sunk' : 'Drifting by', lines: [
      'Bits torn off seaweed drift about in the sea. Sea urchins catch them with tube feet and spines.'] }));
  }
  for (const piece of grounds?.litter ?? []) ball(piece.mesh.position, 0.12, () => ({ title: 'Bit of shell or weed', tag: 'Remains', now: 'Let go by a sea urchin', lines: ['Some urchins hold bits of shell and weed on themselves. That purple urchins do it is a guess.'] }));

  if (idBreeding()) {
    for (const clutch of BREED.clutches) {
      for (const spot of clutch.spots) ball(idSpot.copy(spot.p).addScaledVector(spot.n, 0.08).clone(), 0.16, () => idClutchCard(clutch));
    }
    for (const brood of BREED.broods) for (const one of brood.young) ball(one.at, 0.12, () => idBroodCard(brood));
  }

  const found = direct ?? close;
  if (found && idFrameAt(ray) > found.depth) return found.card();

  // ---- a cloud, a plant, a burrow, the ring: things you can partly see through ----
  let place = null;
  const part = (depth, card) => { if (depth < solid + 0.25 && (!place || depth < place.depth)) place = { depth, card }; };
  if (idBreeding()) {
    for (const cloud of BREED.clouds) {
      const middle = new THREE.Vector3();
      for (let index = 0; index < cloud.places.length; index += 3) middle.x += cloud.places[index], middle.y += cloud.places[index + 1], middle.z += cloud.places[index + 2];
      middle.multiplyScalar(3 / cloud.places.length);
      let wide = 0;
      for (let index = 0; index < cloud.places.length; index += 3) wide += Math.hypot(cloud.places[index] - middle.x, cloud.places[index + 1] - middle.y, cloud.places[index + 2] - middle.z);
      if (ray.distanceToPoint(middle) < wide * 3 / cloud.places.length + 0.1) part(idFlat(ray, middle), () => idCloudCard(cloud));
    }
  }
  const leaves = idPlantAt(at, solid + 0.05);
  if (leaves) part(leaves.depth, () => idPlantCard(leaves.plant));
  for (const creature of cast.members) {
    if (creature.burrow && !creature.burrow.thing && ray.distanceToPoint(creature.burrow.mouth) < 0.6 * (creature.burrow.span ?? 1)) {
      part(idFlat(ray, creature.burrow.mouth) - 0.3, () => ({ title: 'Burrow of a mantis shrimp', tag: 'Hole in the sand', now: `The home of ${creature.name}`, lines: [
        'A U-shaped tunnel in sand and rubble, near rock. It shuts the door with its armoured tail or with rubble.'] }));
    }
    if (creature.pit?.visible && creature.home && ray.distanceToPoint(creature.homeSpot(idSpot).clone()) < 0.55) {
      part(idFlat(ray, creature.homeSpot(new THREE.Vector3())) - 0.3, () => ({ title: 'Hollow of a sea urchin', tag: 'Worn into the rock', now: `The home of ${creature.name}`, lines: [
        'Purple sea urchins scrape a hollow for themselves with their teeth and spines, and stay in it.', 'If another moves in, the owner pushes it out with its spines.'] }));
    }
  }
  const { feeding } = things;
  const feedCard = () => ({ title: 'Feeding spot', tag: 'Part of the tank', now: feeding.flash > 0 ? 'The lamp is flashing' : '', lines: [
    'When the lamp flashes, food drops at the ring. After a few times the animals learn to come.', 'The buttons for it are in the panel, under Feeding spot.'] });
  const lamp = feeding.lampAt;
  const foot = lamp.clone().setY(feeding.position.y);
  if (ray.distanceSqToSegment(foot, lamp, idSpot) < 0.08) part(idSpot.distanceTo(ray.origin), feedCard);
  const ringDown = (feeding.position.y + 0.16 - ray.origin.y) / ray.direction.y;       // where the ray crosses the ring's own height
  if (ringDown > 0 && Number.isFinite(ringDown)) {
    ray.at(ringDown, idSpot);
    if (Math.abs(Math.hypot(idSpot.x - feeding.position.x, idSpot.z - feeding.position.z) - 1.15) < 0.16) part(ringDown, feedCard);
  }
  const bubbleFoot = new THREE.Vector3(TANK.width / 2 - 2.4, 0, 3 - TANK.depth / 2);
  if (ray.distanceSqToSegment(bubbleFoot, bubbleFoot.clone().setY(TANK.height - 0.6), idSpot) < 0.16) {
    part(idSpot.distanceTo(ray.origin), () => ({ title: 'Air bubbles', tag: 'Air', now: 'Rising to the top', lines: ['Water animals breathe the oxygen that is mixed into the water. Bubbles stir the water, which helps air get into it.'] }));
  }

  const frame = idFrameAt(ray);
  if (frame < Math.min(place?.depth ?? Infinity, solid)) return { title: 'Frame of the tank', tag: 'Part of the tank', now: '', lines: [`It holds the glass. This tank is ${(TANK.width / 10).toFixed(1)} m long, ${(TANK.depth / 10).toFixed(1)} m deep and ${(TANK.height / 10).toFixed(1)} m high, at the app's own scale.`] };
  if (place) return place.card();

  // ---- rock, sand, things ----
  if (hit) {
    if (hit.object.name === 'sand bank') return idSandCard(hit.point, true);
    if (hit.object.isInstancedMesh && extras.includes(hit.object)) return { title: 'Pebble', tag: 'Stone', now: '', lines: ['A small stone lying on the sand.'] };
    let entry = null;
    for (let node = hit.object; node && !entry; node = node.parent) entry = world.rocks.find((rock) => rock.mesh === node) ?? null;
    const film = entry ? algae?.at(hit.point) ?? 0 : 0;
    const base = entry?.thing ? idThingCard(entry.thing) : entry ? idRockCard(entry) : idSandCard(hit.point);
    if (film < ID_FILM) return base;
    // Covered: the film is what is seen, and what it is on comes after.
    const card = idFilmCard(film, `the ${idBare(base.title).toLowerCase()}`);
    return { ...card, lines: [...card.lines, `Under it: ${base.title.toLowerCase()}. ${base.lines.find(Boolean) ?? ''}`] };
  }

  // ---- nothing in the way: glass, the top, or just water ----
  if (!walls) return null;
  const paneOf = (side) => (side === 'back' ? 'the back wall' : side === 'top' || side === 'bottom' ? '' : 'the glass');
  for (const wall of [walls.enter, walls.leave]) {
    if (wall === walls.enter && walls.within) continue;
    const pane = paneOf(wall.side);
    const film = pane ? algae?.at(wall.point) ?? 0 : 0;
    if (film >= ID_FILM) return idFilmCard(film, pane);
  }
  const top = (wall) => wall.side === 'top' || (wall.point.y > TANK.height - 0.55 && !walls.within);
  if (top(walls.leave) || (walls.enter.side !== 'top' && top(walls.enter))) {
    return { title: 'The top of the water', tag: 'Water', now: idWaterFigures(), lines: ['Air gets into the water here. Some snails come up to breathe, and floating things gather here.'] };
  }
  const rim = (wall) => ['left pane', 'right pane', 'front'].includes(wall.side)
    && (wall.side === 'front' ? TANK.width / 2 - Math.abs(wall.point.x) : TANK.depth / 2 - Math.abs(wall.point.z)) < 0.6;
  if (/pane|front/.test(walls.leave.side) || (!walls.within && rim(walls.enter))) return idGlassCard();
  return idWaterCard();
}

// ---------------------------------------------------------------- the card
const idCard = make('div', { id: 'idCard', className: 'panel', hidden: true });
const idTitle = make('div', { className: 'idTitle' });
const idTag = make('div', { className: 'idTag' });
const idNow = make('div', { className: 'idNow' });
const idLines = make('div', { className: 'idLines' });
idCard.append(idTitle, idTag, idNow, idLines);
idCard.setAttribute('role', 'status');
document.body.append(idCard);
document.head.append(make('style', { textContent: `
  #idCard { position: fixed; left: 0; top: 0; z-index: 4; width: 290px; max-width: calc(100vw - 24px); box-sizing: border-box; padding: 9px 12px; background: rgba(8, 27, 40, 0.94); pointer-events: none; user-select: none; }
  #idCard .idTitle { font-weight: 700; font-size: 15px; color: #ffe2a8; }
  #idCard .idTag { font-size: 12px; color: #8fc6d1; }
  #idCard .idNow { margin-top: 4px; font-weight: 600; }
  #idCard .idLines p { margin: 5px 0 0; font-size: 12.5px; line-height: 1.35; }
  body.idMode #view canvas { cursor: help; }` }));

function idShow(card) {
  const lines = [...new Set((card.lines ?? []).map((line) => (line ?? '').trim()).filter(Boolean))].slice(0, card.most ?? 5);
  const text = JSON.stringify([card.title, card.tag, card.latin, card.now, lines]);
  if (text !== ID.shown) {
    ID.shown = text;
    idTitle.textContent = card.title;
    idTag.replaceChildren(card.tag ?? '');
    if (card.latin) idTag.append(card.tag ? ' · ' : '', make('i', { textContent: card.latin }));
    idNow.textContent = card.now ?? '';
    idNow.hidden = !card.now;
    idLines.replaceChildren(...lines.map((line) => make('p', { textContent: line })));
  }
  ID.card = { ...card, lines };
  idCard.hidden = false;
}

function idPlace() {
  const { clientX, clientY } = ID.aim;
  const wide = idCard.offsetWidth;
  const high = idCard.offsetHeight;
  const gap = ID.touch ? 26 : 16;                      // clear of a finger
  let left = clientX + gap;
  if (left + wide > innerWidth - 8) left = clientX - gap - wide;
  let top = ID.touch ? clientY - gap - high : clientY + gap;
  if (top + high > innerHeight - 8) top = clientY - gap - high;
  idCard.style.left = `${clamp(left, 8, Math.max(8, innerWidth - wide - 8))}px`;
  idCard.style.top = `${clamp(top, 8, Math.max(8, innerHeight - high - 8))}px`;
}

function idHide() {
  ID.aim = null;
  ID.card = null;
  idCard.hidden = true;
  clearTimeout(ID.timer);
  ID.timer = 0;
}

// Looks now, and again in a while for as long as the card is up.
function idUpdate() {
  clearTimeout(ID.timer);
  ID.timer = 0;
  if (!ID.on || !ID.aim) return;
  if (!document.hidden) {
    ID.look = performance.now();
    const card = idLook(ID.aim);
    if (card) { idShow(card); idPlace(); } else { ID.card = null; idCard.hidden = true; }
  }
  ID.timer = setTimeout(idUpdate, ID_AGAIN_MS);
}

function idPointAt(at, touch = false) {
  ID.aim = { clientX: at.clientX, clientY: at.clientY };
  ID.touch = touch;
  const since = performance.now() - ID.look;
  if (since >= ID_LOOK_MS) { idUpdate(); return; }
  if (!idCard.hidden) idPlace();                       // it keeps up with the pointer meanwhile
  clearTimeout(ID.timer);
  ID.timer = setTimeout(idUpdate, ID_LOOK_MS - since);
}

// ---- the pointer: only watched, never stopped ----
let idTouchAt = null;
canvas.addEventListener('pointermove', (event) => {
  if (!ID.on || event.pointerType === 'touch') return;
  if (event.buttons) idHide(); else idPointAt(event);
});
canvas.addEventListener('pointerleave', (event) => { if (ID.on && event.pointerType !== 'touch') idHide(); });
canvas.addEventListener('wheel', () => { if (ID.on && !ID.touch && ID.aim) idPointAt(ID.aim); }, { passive: true });
holder.addEventListener('pointerdown', (event) => {
  if (!ID.on) return;
  const second = event.pointerType === 'touch' && !event.isPrimary;
  idTouchAt = event.pointerType === 'touch' && !second ? { clientX: event.clientX, clientY: event.clientY } : null;
  idHide();
}, { capture: true });
holder.addEventListener('pointerup', (event) => {
  if (!ID.on) return;
  const from = idTouchAt;
  idTouchAt = null;
  if (event.pointerType !== 'touch') { idPointAt(event); return; }
  if (!from || Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > 8) return;
  if (press && !tool) press.startX = -1e9;             // 80_app.js: read as a drag that moved nothing, so no knock on the glass
  idPointAt(event, true);
}, { capture: true });

// ---- the switch ----
const idSwitch = make('input', { type: 'checkbox', id: 'idMode' });
{
  const label = make('label', { title: 'Key: I' });
  label.append(idSwitch, ' ID mode: point at a thing to learn what it is');
  document.getElementById('pause').closest('label').after(label);
  const name = make('dt', { textContent: 'I' });
  const what = make('dd', { textContent: 'ID mode: point at anything (or tap it on a touch screen) and a card says what it is' });
  document.querySelector('#help dl').append(name, what);
}
function setIdMode(on) {
  ID.on = on;
  idSwitch.checked = on;
  document.body.classList.toggle('idMode', on);
  idHide();
  if (!on) return;
  // Until you point at something, the card says how it works.
  idShow({ title: 'ID mode is on', tag: '', lines: ['Point at anything in the tank to learn what it is. On a touch screen, tap it.', 'Press I, or use the switch in the panel, to turn it off.'] });
  idCard.style.left = `${Math.max(8, (innerWidth - idCard.offsetWidth) / 2)}px`;
  idCard.style.top = '12px';
}
idSwitch.addEventListener('change', () => setIdMode(idSwitch.checked));
KEYS.i = () => setIdMode(!ID.on);

// For testing.
window.tank.idMode = {
  get on() { return ID.on; },
  set on(value) { setIdMode(!!value); },
  get card() { return ID.card; },
  get picks() { return ID.picks; },
  look: (clientX, clientY) => idLook({ clientX, clientY }),
  facts: { animals: ID_ANIMALS, foods: ID_FOODS, plants: ID_PLANTS },
  foods: () => Object.keys(FOOD_KINDS),
  plants: () => PLANTS.map((plant) => plant.kind),
  variants: () => [...CREATURE_KINDS.values()].flatMap((def) => def.variantList().map((variant) => variant.id)),
  // Where a spot in the tank is on the page.
  pageOf(point) {
    const box = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    const flat = point.clone().project(camera);
    return { clientX: box.left + (flat.x + 1) / 2 * box.width, clientY: box.top + (1 - flat.y) / 2 * box.height };
  },
  planted: () => planted,
  addPlant,
};

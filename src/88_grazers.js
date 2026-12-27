// The small grazers: snails and shrimp eat the film on rock and glass
// (39a_algae.js) and on the leaves of plants, some pick over the sand, and some
// nibble the plants themselves (87_plants.js). The sea urchin does the same from
// its own folder. A snail leaves a clean track where it has been, a shrimp only
// thins the spot it stands and picks at.
//
// They graze most of the time they are about: a bout of some minutes, in which
// each goes from one good spot to the next, then a short pause or a wander.
// Fright, dropped food, air, cover and lying buried all come first.
//
// Which kind eats what, and where it keeps to, follows V2_FACTS_NEW.md (1a, 1b,
// 2, 5 and 5b). Track widths, speeds of eating, how long the bouts are and which
// plants the sea snails take are the app's guesses.

const GRAZE_BOUT = [120, 300];     // seconds it goes on grazing before a pause
const GRAZE_PAUSE = [12, 40];
const FILM_STARVED = 0.6;          // hungrier than this it does not pause
const SNAIL_HUNGRY_IN = 600;       // seconds from full to starved (the app's figures)
const SHRIMP_HUNGRY_IN = 400;
const SNAIL_FILL = 0.3;            // how much a square unit of thick film fills one
const SHRIMP_FILL = 0.4;
const POOR_FILL = 0.003;           // and a second of picking over sand or leaves
const GRAZE_EVERY = 0.2;           // seconds between bites, which saves the computer work
const FILM_LEFT = 0.25;            // a shrimp thins a spot to this and moves on
const LEAF_FILM_BACK = 600;        // seconds for the film on a plant's leaves to come back
const PLANT_REGROWS = 2400;        // seconds for a plant grazed right down to grow back
const PLANT_MOST_EATEN = 0.6;      // none is ever eaten away altogether
const SNAIL_CROPS = 0.001;         // how much of a plant a snail eats in a second

// `wide`: half the width of its track; `bite`: how much of a patch it takes in a
// second; `plants`: healthy ones it eats; `dying`: it eats fresh plants that are
// browning (healthy leaves it only cleans). The meat eaters (assassin, tulip,
// nassarius) are not here.
// Where it keeps to: `rock`, `glass`, `sand` and `leaf` (up a plant) are how often
// it picks each of them to graze, beside the others; one left out it keeps off.
// `night`: it is busier in the dark. (R) is reported, the rest guesses.
const SNAIL_GRAZERS = {
  snail: { rock: 0.55, glass: 0.25, leaf: 0.2, wide: 0.18, bite: 0.6, plants: ['sea lettuce', 'gut weed'] },
  trochus: { rock: 0.5, glass: 0.5, night: true, wide: 0.2, bite: 0.6 },             // rock and glass, at night (R)
  turbo: { rock: 1, wide: 0.3, bite: 0.8, plants: ['giant kelp', 'sea lettuce'], crops: 0.0016 },   // big eater, poor climber (R)
  astraea: { rock: 0.6, glass: 0.4, wide: 0.2, bite: 0.6 },
  cerith: { rock: 0.45, sand: 0.55, wide: 0.12, bite: 0.45 },            // sand and rock (R)
  ramshorn: { rock: 0.2, glass: 0.2, leaf: 0.6, wide: 0.13, bite: 0.4, dying: true },
  trumpet_snail: { rock: 0.15, sand: 0.85, wide: 0.1, bite: 0.35, dying: true },   // lives in the sand (R)
  mystery_snail: { rock: 0.3, glass: 0.35, leaf: 0.35, wide: 0.25, bite: 0.6, dying: true },
  nerite: { rock: 0.15, glass: 0.85, wide: 0.17, bite: 0.8, zigzag: 0.14 },         // keeps the panes clean (R)
};

// Shrimp that pick film off things: the grass shrimp and the fresh-water ones,
// bar those that catch their food from the water with fans. The fresh ones graze
// the leaves of plants as well (R); that the grass shrimp does is a guess.
function shrimpGrazer(one) {
  if (one.spec.fresh) return one.spec.fresh.fans ? null : { bite: one.kind === 'amano_shrimp' ? 0.12 : 0.07, glass: 0.4, leaf: 0.35 };
  return one.kind === 'shrimp' ? { bite: 0.07, glass: 0, leaf: 0.2 } : null;
}

const grazerScratch = { point: new THREE.Vector3(), way: new THREE.Vector3(), side: new THREE.Vector3() };

// ---- plants ----
// The nearest placed plant this eater would take, within `range` across the sand.
function plantToEat(from, how, range) {
  let best = null;
  let least = range;
  for (const entry of world.placedPlants ?? []) {
    const { plant } = entry;
    if (!plant || (plant.bitten ?? 0) >= PLANT_MOST_EATEN - 0.05) continue;
    const taken = how.plants?.includes(plant.kind.kind) || (how.dying && plant.kind.group === 'Fresh' && plant.health < 0.6);
    if (!taken || plant.kind.on === 'float' || plant.loose) continue;   // one pulled up is out of reach
    const gap = flatGap(from, entry.center);
    if (gap < least) { least = gap; best = entry; }
  }
  return best;
}

// Is an eater here close enough in among it to bite?
const atPlant = (position, entry, size = 0) => flatGap(position, entry.center) < entry.radius * 0.5 + size
  && position.y < entry.center.y + entry.height + 0.3;

function nibblePlant(entry, amount) {
  entry.plant.bitten = Math.min(PLANT_MOST_EATEN, (entry.plant.bitten ?? 0) + amount);
}

// A grazed plant stands shorter (it is drawn again within a third of a second).
const settleBeforeGrazing = settlePlant;
settlePlant = function (plant) {
  settleBeforeGrazing(plant);
  const left = 1 - 0.7 * (plant.bitten ?? 0);
  plant.group.scale.y *= left;
  plant.entry.height *= left;
};

const captureBeforeGrazing = captureTank;
captureTank = function () {
  const data = captureBeforeGrazing();
  data.plants?.forEach((saved, place) => {
    const bitten = world.placedPlants[place]?.plant.bitten ?? 0;
    if (bitten > 0.01) saved.bitten = Number(bitten.toFixed(3));
  });
  return data;
};
const restoreBeforeGrazing = restoreTank;
restoreTank = function (data) {
  if (!restoreBeforeGrazing(data)) return false;
  for (const saved of data.plants ?? []) {
    if (!(saved?.bitten > 0)) continue;
    const entry = world.placedPlants.find(({ plant }) => plant.kind.kind === saved.kind && plant.seed === saved.seed && !plant.bitten);
    if (!entry) continue;
    entry.plant.bitten = Math.min(PLANT_MOST_EATEN, saved.bitten);
    settlePlant(entry.plant);
  }
  return true;
};

// ---- grazing by bouts ----
const spanOf = ([low, high]) => low + Math.random() * (high - low);

// Which of the places its kind keeps to it grazes next.
function placeToGraze(how, leaving = null) {
  const places = ['rock', 'glass', 'sand', 'leaf'].filter((place) => how[place] > 0 && place !== leaving);
  let left = Math.random() * places.reduce((sum, place) => sum + how[place], 0);
  return places.find((place) => (left -= how[place]) <= 0) ?? 'rock';
}

// True while it is feeding; false in the pause between two bouts.
function inBout(mine, how, dt) {
  if (mine.pause > 0) {
    mine.pause = mine.belly > FILM_STARVED ? 0 : mine.pause - dt;
    if (mine.pause > 0) return false;
    // Often it goes on where it was, or else somewhere else that its kind likes.
    if (Math.random() < 0.5) mine.place = null;
  }
  mine.bout -= dt;
  if (mine.bout > 0) return true;
  mine.bout = spanOf(GRAZE_BOUT);
  // One that grazes by night sits about longer by day.
  mine.pause = spanOf(GRAZE_PAUSE) * (how.night && things.daylight.part.id === 'day' ? 3 : 1);
  mine.target = null;
  return false;
}

// Another grazer is there already, or on its way there.
function takenByAnother(one, point) {
  const theirs = (other) => other !== one && other.film && other.present
    && (other.position.distanceToSquared(point) < 0.3 || other.film.target?.patch?.distanceToSquared(point) < 0.5);
  return tankLife.snails.some(theirs) || things.food.some(theirs);
}

// Turns the straight way to something into the way to creep over this surface.
// What it wants is behind what it is on: up and over, as the urchin does. Out in
// front of a steep side: down that first.
function alongSurface(way, normal) {
  const into = way.normalize().dot(normal);
  way.projectOnPlane(normal);
  if (Math.abs(into) > 0.3) way.addScaledVector(grazerScratch.side.copy(AXIS_UP).projectOnPlane(normal), -into * 1.4);
  return way;
}

// Where a crawler gets onto the glass to reach this patch: the sand below it.
function footOfGlass(point, out) {
  out.set(clamp(point.x, 0.4 - TANK.width / 2, TANK.width / 2 - 0.4), 0, clamp(point.z, 0.4 - TANK.depth / 2, TANK.depth / 2 - 0.4));
  out.y = world.floorHeight(out.x, out.z) + 0.15;
  return out;
}

// ---- film ----
// Where a crawler or a walker could go to scrape: a lit place not inside some
// other solid, and not far up the glass. Going through all the film is the dear
// part, so only one animal does it in any step (undefined: ask again shortly).
let filmLookedAt = -1;
function filmToGoTo(one, { range = 18, rock = 1, glass = 1, height = 7, level = false }) {
  if (filmLookedAt === tankLife.clock) return undefined;
  filmLookedAt = tankLife.clock;
  return world.algae?.richest(one.position, {
    range,
    least: rock > 0 ? 0.12 : 0.04,          // glass alone: in a new tank there is only a haze on it
    near: 3,
    weigh: (on) => (on === 'glass' ? glass : rock),
    accept: (point, normal, on, entry) => {
      if (on === 'glass') {
        if (point.y - world.floorHeight(point.x, point.z) >= height) return false;
        if (world.blockedBy(footOfGlass(point, grazerScratch.side), 0.3)) return false;      // a rock stands against it there
      } else if (level) {
        // A walker stays on top of things: it does not hang from their sides.
        if (Math.abs(point.x) >= TANK.width / 2 - 2.1 || Math.abs(point.z) >= TANK.depth / 2 - 2.1
          || Math.abs(point.y - world.surfaceHeight(point.x, point.z)) >= 0.2 || point.y - world.floorHeight(point.x, point.z) >= 3) return false;
      } else if (world.blockedBy(grazerScratch.side.copy(point).addScaledVector(normal, 0.15), 0.05, entry)) return false;
      return !takenByAnother(one, point);
    },
  }) ?? null;
}

// ---- the leaves of plants ----
// Film grows on leaves too. It is not drawn, only counted: `leafFilm` is how much
// a plant has, 0 to 1. Cleaning its leaves does a plant no harm.
const leafFilm = (plant) => plant.leafFilm ?? 1;

// A leaf to climb to on a plant near by: { point (its foot), patch, face, plant }.
function leafToGoTo(one, range, highest = 2.6) {
  let entry = null;
  let least = range;
  for (const other of world.placedPlants ?? []) {
    const { plant } = other;
    if (!plant || plant.loose || ['float', 'ball'].includes(plant.kind.on) || plant.kind.kind === 'coral tubes' || leafFilm(plant) < 0.3) continue;
    const gap = flatGap(one.position, other.center) * (0.7 + Math.random() * 0.6);
    if (gap < least) { least = gap; entry = other; }
  }
  if (!entry) return null;
  const { group } = entry.plant;
  group.updateMatrixWorld(true);
  const patch = new THREE.Vector3();
  for (let attempt = 0; attempt < 16; attempt++) {
    const mesh = group.children[Math.floor(Math.random() * group.children.length)];
    const shape = mesh.geometry.attributes.position;
    patch.fromBufferAttribute(shape, Math.floor(Math.random() * shape.count)).applyMatrix4(mesh.matrixWorld);
    const ground = world.surfaceHeight(patch.x, patch.z);
    const high = patch.y - ground;
    if (high < Math.min(0.5, entry.height * 0.4) || high > highest || !world.inTank(patch, 0.4) || takenByAnother(one, patch)) continue;
    const face = new THREE.Vector3().subVectors(patch, entry.center).setY(0);
    if (face.lengthSq() < 0.01) face.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    return {
      point: new THREE.Vector3(patch.x, ground + one.spec.rest, patch.z), patch, face: face.normalize(), plant: entry,
      sway: mesh.material.uniforms.sway?.value ?? 0, best: Infinity, waited: 0,
    };
  }
  return null;
}

// Holding to a leaf, or to a pane where it does not crawl: `at` is where it is
// before the plant's swaying, `foot` where it went up and `patch` where it feeds.
function clingTo(one, target, stay) {
  const rest = one.spec.rest;
  one.film.cling = {
    face: target.face, plant: target.plant ?? null, sway: target.sway ?? 0, base: target.plant?.center.clone(),
    at: one.position.clone(), along: new THREE.Vector3(0, 1, 0), foot: one.position.clone(),
    patch: target.patch.clone().addScaledVector(target.face, rest), stage: 'up', left: stay,
  };
}

// Moves it up to the patch or down again, at this speed. False once it is down.
function climbHold(cling, speed, dt) {
  const way = grazerScratch.way.subVectors(cling.stage === 'down' ? cling.foot : cling.patch, cling.at);
  const gap = way.length();
  if (cling.stage === 'pick') {
    cling.left -= dt;
    cling.at.y = Math.min(TANK.height - 1, cling.at.y + 0.02 * dt);
    if (cling.left <= 0) cling.stage = 'down';
  } else if (gap < 0.05) {
    if (cling.stage === 'down') return false;
    cling.stage = 'pick';
  } else {
    cling.at.addScaledVector(way, Math.min(1, speed * dt / gap));
    cling.along.copy(way).projectOnPlane(cling.face);
    if (cling.along.lengthSq() < 1e-4) cling.along.set(0, 1, 0);
    cling.along.normalize();
  }
  return true;
}

// Is what it holds to still there? It goes with a plant that is moved.
function stillHolds(cling) {
  if (!cling.plant) return true;
  if (!world.placedPlants.includes(cling.plant) || cling.plant.plant.loose) return false;
  const moved = grazerScratch.way.subVectors(cling.plant.center, cling.base);
  if (moved.lengthSq() > 1e-6) {
    for (const point of [cling.at, cling.foot, cling.patch]) point.add(moved);
    cling.base.copy(cling.plant.center);
  }
  return true;
}

// Puts it where it holds, its feet to the face and its head the way it goes.
function placeOnHold(one) {
  const { at, face, along, sway } = one.film.cling;
  one.position.copy(at);
  if (sway) {                               // as the leaves are drawn swaying (20_materials.js)
    const time = SHARED.time.value;
    const height = Math.max(at.y, 0) * sway;
    one.position.x += Math.sin(time * 1.1 + at.y * 0.55 + at.z) * height * 0.16;
    one.position.z += Math.cos(time * 0.8 + at.y * 0.4 + at.x) * height * 0.09;
  }
  one.group.position.copy(one.position);    // (those that live here are already drawn for this step)
  const right = grazerScratch.side.crossVectors(face, along);
  one.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, face, along));
}

// Cleans the leaves it is on, or eats at them if it is a plant it eats.
function feedOnLeaves(one, how, dt) {
  const mine = one.film;
  const { plant } = mine.cling.plant;
  const eats = how.plants?.includes(plant.kind.kind) || (how.dying && plant.kind.group === 'Fresh' && plant.health < 0.6);
  if (eats) nibblePlant(mine.cling.plant, dt * (how.crops ?? SNAIL_CROPS));
  plant.leafFilm = Math.max(0, leafFilm(plant) - dt * (one.crawler ? 0.004 : 0.0015));
  if (plant.leafFilm < 0.1 && !eats) mine.cling.stage = 'down';
  mine.belly = Math.max(0, mine.belly - dt * POOR_FILL);
  mine.leafAt += dt;
}

// ---- snails ----
// The spot its mouth is over.
function snailMouth(one, how, out) {
  const { crawler } = one;
  const size = one.spec.scale ?? 1;
  out.copy(one.position).addScaledVector(crawler.normal, -one.spec.rest).addScaledVector(crawler.heading, 0.22 * size);
  // A nerite weaves from side to side as it goes.
  if (how.zigzag) out.addScaledVector(grazerScratch.side.crossVectors(crawler.normal, crawler.heading), Math.sin(one.film.clock * 0.9) * how.zigzag);
  return out;
}

// Follows the film it is on: feels a little way ahead and to the sides and curves
// toward where it is thickest. False when there is none left there.
function followFilm(one, how, state) {
  const { crawler } = one;
  const { place } = one.film;
  // (From the sand beside a stone its film can be felt but not followed: it climbs on first.)
  if (place === 'glass' ? crawler.on !== 'glass' : place !== 'rock' || !['rock', 'object'].includes(crawler.on)) return false;
  let best = place === 'glass' ? 0.04 : 0.12;
  let turn = null;
  for (const angle of [0, 0.7, -0.7, 1.5, -1.5]) {
    const ahead = grazerScratch.way.copy(crawler.heading).applyAxisAngle(crawler.normal, angle)
      .multiplyScalar(0.3 + how.wide).add(one.position).addScaledVector(crawler.normal, -one.spec.rest);
    const score = world.algae.at(ahead) * (1 - Math.abs(angle) * 0.15);
    if (score > best) { best = score; turn = angle; }
  }
  if (turn === null) return false;
  state.turn = turn * 0.8;
  state.creeping = Math.max(state.creeping, 1.5);
  if (Math.random() < 0.12) state.grazing = 2 + Math.random() * 3;      // now and then it stops and rasps
  return true;
}

// Somewhere on the open sand near by to pick over.
function sandToGoTo(one) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const angle = Math.random() * TAU;
    const reach = 0.8 + Math.random() * (2 + attempt * 0.4);     // from the top of a rock it is further
    const point = new THREE.Vector3(one.position.x + Math.sin(angle) * reach, 0, one.position.z + Math.cos(angle) * reach);
    if (!world.inTank(point, 0.8)) continue;
    point.y = world.floorHeight(point.x, point.z) + one.spec.rest;
    if (!world.blockedBy(point, 0.2)) return { point, sand: true, best: Infinity, waited: 0 };
  }
  return null;
}

// Where next: a plant it eats, or somewhere in the place it is grazing now.
function snailChoice(one, how, near) {
  const mine = one.film;
  const starved = mine.belly > 0.75;        // it makes for the nearest film
  const meal = near && { point: near.center, plant: near, best: Infinity, waited: 0 };
  if (meal && Math.random() < 0.35) return meal;
  let place = !starved ? mine.place : Math.random() < (how.leaf ?? 0) ? 'leaf' : null;
  if (place === 'leaf') {
    const leaf = leafToGoTo(one, 9);
    if (leaf) return leaf;
    if (!starved) mine.place = placeToGraze(how, 'leaf');    // no plants here
    place = starved ? null : mine.place;
  }
  if (place === 'sand') {
    const sand = sandToGoTo(one);
    if (sand) return sand;
  }
  // Starved, it makes do with either, though still rather where its kind likes to be.
  const most = Math.max(how.rock, how.glass ?? 0);
  const film = filmToGoTo(one, place === 'glass' ? { rock: 0 } : place === 'rock' ? { glass: 0 }
    : { rock: Math.max(0.3, how.rock / most), glass: how.glass ? Math.max(0.3, how.glass / most) : 0 });
  if (film === undefined) return undefined;
  if (film && starved) { mine.place = film.on === 'glass' ? 'glass' : 'rock'; mine.makeDo = true; }
  if (film) return { point: film.point.clone(), patch: film.point.clone(), glass: film.on === 'glass', best: Infinity, waited: 0 };
  if (meal) return meal;                    // no film to be had: its plant, then
  mine.place = placeToGraze(how, place);
  return how.sand ? sandToGoTo(one) : null;
}

// Up on a plant: it climbs a leaf, rasps there a while and comes down again.
function snailOnPlant(one, how, state, dt) {
  const { cling } = one.film;
  const courting = ['court', 'mating', 'held'].includes(one.breed?.stage);
  if (!stillHolds(cling) || courting) { leaveGlass(one); return; }
  if (cling.stage !== 'down') state.airIn = Math.max(state.airIn ?? 0, 3);   // it takes its next breath after this
  if (one.seeking || state.still || state.goal) cling.stage = 'down';   // food: it goes for that
  // Frightened, it shuts itself in and holds on.
  if (state.fear <= 0 && state.out > 0.8 && !climbHold(cling, state.type.pace.creep, dt)) { leaveGlass(one); return; }
  if (cling.stage === 'pick' && state.out > 0.8) feedOnLeaves(one, how, dt);
  placeOnHold(one);
  const { crawler } = one;
  Object.assign(crawler, { on: 'plant', entry: null });
  crawler.position.copy(one.position);
  crawler.normal.copy(cling.face);
  crawler.heading.copy(cling.along);
  state.grazing = 0.5;                      // (its own creeping does not run up here)
}

function snailGrazes(one, how, dt) {
  const mine = one.film;
  const state = one.body.userData.state;
  const { crawler } = one;
  if (mine.cling) { snailOnPlant(one, how, state, dt); return; }
  // Shut in, on its back, sinking, buried or running from something: not eating.
  if (state.fear > 0 || state.flee > 0 || state.out < 0.8 || Math.abs(state.roll) > 0.05 || crawler.on === 'water' || state.under > 0.3) {
    mine.target = null;
    return;
  }
  if (mine.owed >= GRAZE_EVERY) {
    const taken = world.algae.graze(snailMouth(one, how, grazerScratch.point), how.wide, how.bite * mine.owed, one.spec.rest + 0.25);
    mine.belly = Math.max(0, mine.belly - taken * SNAIL_FILL);
    mine.eaten += taken;
    mine.owed = 0;
  }
  // After something else (dropped food, meat, air): that comes first.
  if (one.seeking || state.still || state.goal) { mine.target = null; return; }

  // At a plant it eats: it stays for a meal, longer the hungrier it is.
  mine.meal -= dt;
  const near = how.plants || how.dying ? plantToEat(one.position, how, 8) : null;
  if (near && mine.belly > 0.05 && atPlant(one.position, near, 0.1)) {
    if (mine.meal < -60 || (mine.meal <= 0 && mine.belly > 0.3)) mine.meal = 20 + Math.random() * 20;
    if (mine.meal > 0) {
      nibblePlant(near, dt * (how.crops ?? SNAIL_CROPS));
      mine.belly = Math.max(0, mine.belly - dt * 0.004);
      mine.leafAt += dt;
      mine.target = null;
      state.grazing = Math.max(state.grazing, 0.5);
      return;
    }
  }
  // One that does not keep to the glass comes down off it.
  if (!how.glass && crawler.on === 'glass' && one.position.y - world.floorHeight(one.position.x, one.position.z) > 0.6) {
    crawler.heading.lerp(grazerScratch.way.set(0, -1, 0), ease(1.5, dt)).normalize();
  }
  if (!inBout(mine, how, dt)) return;
  // Picking over the sand, which it does as it goes as well.
  if (how.sand && crawler.on === 'sand' && (mine.target?.sand || mine.sandFor > 0)) {
    mine.sandFor -= dt;
    mine.belly = Math.max(0, mine.belly - dt * POOR_FILL);
    mine.sandAt += dt;
  }
  mine.look -= dt;
  if (!mine.target && mine.look <= 0 && state.grazing <= 0) {
    mine.look = 1;
    // Fed again after making do with the nearest film: back to where it likes to be.
    if (mine.makeDo && mine.belly < 0.5) { mine.makeDo = false; mine.place = null; }
    mine.place ??= placeToGraze(how);
    if (followFilm(one, how, state)) return;
    const choice = snailChoice(one, how, near);
    if (choice === undefined) mine.look = 0.1;
    else if (choice) mine.target = choice;
    else mine.look = 8 + Math.random() * 8;                  // nothing anywhere: it wanders on
  }
  const target = mine.target;
  if (!target) return;
  if (target.patch && target.plant) state.airIn = Math.max(state.airIn ?? 0, 3);
  const way = grazerScratch.way.subVectors(target.point, one.position);
  let gap = target.plant && !target.patch ? flatGap(target.point, one.position) : way.length();
  // To the glass it goes by the sand at its foot, then straight up.
  if (target.glass && crawler.on !== 'glass') {
    const foot = footOfGlass(target.point, grazerScratch.side);
    if (flatGap(foot, one.position) > 0.5) {
      way.subVectors(foot, one.position);
      gap = way.length() + target.point.y - foot.y;
    }
  }
  const beside = target.patch && !target.plant && crawler.on === 'sand';    // at its foot, not on it yet
  if (gap < (beside ? 0.12 : 0.35)) {
    mine.target = null;
    if (target.plant && target.patch) {
      clingTo(one, target, 40 + Math.random() * 60);
      mine.place = null;
      return;
    }
    state.grazing = 2 + Math.random() * 4;            // there: it stops and rasps
    if (target.sand) mine.sandFor = state.grazing;
    return;
  }
  // Getting no nearer (something in the way): it gives up and looks again later.
  if (gap < target.best - 0.1) { target.best = gap; target.waited = 0; } else if ((target.waited += dt) > 40) {
    mine.target = null;
    mine.look = 10;
    return;
  }
  // Down off the glass first, if what it is after is not on the glass.
  if (crawler.on === 'glass' && !target.glass && one.position.y - world.floorHeight(one.position.x, one.position.z) > 1) way.set(0, -1, 0);
  alongSurface(way, crawler.normal);
  if (way.lengthSq() > 1e-4) crawler.heading.lerp(way.normalize(), ease(2, dt)).normalize();
  state.grazing = 0;
  state.creeping = Math.max(state.creeping, 2);
  state.turn = 0;
}

// ---- shrimp ----
// Lets go of the pane or the plant.
function leaveGlass(one) {
  if (!one.film?.cling) return;
  one.film.cling = null;
  one.film.look = one.crawler ? 3 : 6 + Math.random() * 6;     // a shrimp walks about a little before it climbs again
  if (one.crawler) {                        // on whatever is under it, or else it sinks
    one.crawler.normal.set(0, 1, 0);
    one.crawler.heading.set(Math.sin(one.heading), 0, Math.cos(one.heading));
    one.body.userData.state.grazing = 0;
    return;
  }
  one.group.rotation.set(0, one.heading, 0);
}

// A shrimp up on the glass or on a plant: it goes up to the patch, picks its way
// along it and comes down again, head the way it goes and feet on what it is on.
function shrimpOnGlass(one, how, dt) {
  const mine = one.film;
  const cling = mine.cling;
  const { face } = cling;
  const rest = one.spec.rest;
  if (!stillHolds(cling)) { leaveGlass(one); return; }
  // It still watches for what eats it, and lets go (its own swimming does not run up here).
  const threat = one.nearestThreat(one.threats(cast.members));
  if (threat && threat.distance < threat.notices * 0.8) { one.startle(); leaveGlass(one); return; }
  if (!climbHold(cling, cling.stage === 'down' ? 0.8 : 0.45, dt)) { leaveGlass(one); return; }
  if (cling.stage === 'pick' && cling.plant) feedOnLeaves(one, how, dt);
  else if (cling.stage === 'pick' && mine.owed >= GRAZE_EVERY) {
    const mouth = grazerScratch.point.copy(cling.at).addScaledVector(face, -rest).addScaledVector(cling.along, 0.25);
    const taken = world.algae.graze(mouth, 0.1, how.bite * mine.owed, rest + 0.2);
    mine.belly = Math.max(0, mine.belly - taken * SHRIMP_FILL);
    mine.eaten += taken;
    mine.owed = 0;
    // That spot is thin now: it steps on to the next.
    if (world.algae.at(mouth) < FILM_LEFT) cling.at.addScaledVector(cling.along, 0.12);
    cling.at.y = clamp(cling.at.y, world.floorHeight(cling.at.x, cling.at.z) + rest, TANK.height - 1);
  }
  placeOnHold(one);
  Object.assign(one, { speed: 0, goal: null, pickFor: 2 });
}

// Where next: up a plant, up the glass or to the film on top of something.
function shrimpChoice(one, how) {
  const mine = one.film;
  const starved = mine.belly > 0.75;        // film first, and leaves if there is none
  if (!starved && Math.random() < how.leaf) {
    const leaf = leafToGoTo(one, 9, 1.8);
    if (leaf) return leaf;
  }
  const up = Math.random() < how.glass;
  const film = filmToGoTo(one, { rock: up && !starved ? 0 : 1, glass: up || (starved && how.glass) ? 1 : 0, height: 5, level: true });
  if (film === null && starved && how.leaf) return leafToGoTo(one, 9, 1.8);
  if (!film) return film;
  const point = film.point.clone();
  const glass = film.on === 'glass';
  if (glass) {
    // Not only the bottom of the pane: it often goes well up it.
    const higher = grazerScratch.point.copy(film.point);
    higher.y = Math.min(TANK.height - 1, higher.y + 0.5 + Math.random() * 2);
    if (world.algae.at(higher) > 0.25) film.point.copy(higher);
    // The foot of the pane, under the patch.
    point.x = clamp(point.x, -TANK.width / 2 + 0.6, TANK.width / 2 - 0.6);
    point.z = clamp(point.z, -TANK.depth / 2 + 0.6, TANK.depth / 2 - 0.6);
  }
  return { point, patch: film.point.clone(), face: glass ? film.normal.clone() : null, best: Infinity, waited: 0 };
}

function shrimpGrazes(one, how, dt) {
  const mine = one.film;
  const courting = ['court', 'mating', 'held'].includes(one.breed?.stage);
  if (one.fright > 0 || one.dodgeLeft > 0 || one.seeking || one.client || one.cleanedBy || courting) {
    leaveGlass(one);
    mine.target = null;
    return;
  }
  if (mine.cling) { shrimpOnGlass(one, how, dt); return; }
  const fresh = !!one.spec.fresh;
  const rest = one.spec.rest;
  const feeding = inBout(mine, how, dt);
  if (one.speed < 0.12 && mine.owed >= GRAZE_EVERY) {
    const under = grazerScratch.point.copy(one.position);
    under.y -= rest;
    const taken = world.algae.graze(under, 0.1, how.bite * mine.owed, 0.25);
    mine.belly = Math.max(0, mine.belly - taken * SHRIMP_FILL);
    mine.eaten += taken;
    mine.owed = 0;
    // While there is something to pick at, it stays put; then on to the next spot.
    if (taken > 0) {
      mine.picking = 0.4;
      if (feeding && world.algae.at(under) > FILM_LEFT) {
        if (fresh) Object.assign(one, { goal: null, pickFor: Math.max(one.pickFor ?? 0, 1) });
        else Object.assign(one, { idle: true, wanderFor: Math.max(one.wanderFor, 1) });
        mine.target = null;
        mine.look = Math.max(mine.look, 0.5);
      }
    }
  }
  mine.picking -= dt;
  // (The fresh-water ones move their legs hand to mouth of their own accord.)
  if (!fresh && mine.picking > 0) {
    const { legs } = one.body.userData.shrimp;
    for (let index = 0; index < 4; index++) legs[index].part.rotation.x = -0.25 + Math.sin(mine.clock * 9 + index * 1.7) * 0.4;
  }
  // Under cover or making for it (88_shelter.js): it picks where it is, and goes on no trips.
  if (one.cover) { mine.target = null; return; }
  if (!feeding) return;
  mine.look -= dt;
  if (!mine.target && mine.look <= 0) {
    const choice = shrimpChoice(one, how);
    if (choice === undefined) mine.look = 0.1;
    else {
      mine.look = 1.5 + Math.random() * (choice ? 2 : 5);
      mine.target = choice;
    }
  }
  const target = mine.target;
  if (!target) return;
  const gap = flatGap(target.point, one.position);
  if (gap < 0.25) {
    mine.target = null;
    if (target.face && one.position.y - world.surfaceHeight(one.position.x, one.position.z) - rest < 0.3) clingTo(one, target, 12 + Math.random() * 20);
    else if (fresh) Object.assign(one, { goal: null, pickFor: 2 });
    else Object.assign(one, { idle: true, wanderFor: 2 });
    return;
  }
  if (gap < target.best - 0.1) { target.best = gap; target.waited = 0; } else if ((target.waited += dt) > 15) {
    mine.target = null;
    mine.look = 10;
    return;
  }
  const heading = Math.atan2(target.point.x - one.position.x, target.point.z - one.position.z);
  if (fresh) Object.assign(one, { goal: target.point.clone(), goalFor: 2, pickFor: 2 });
  else Object.assign(one, { heading, idle: false, wanderFor: 0.5 });
}

// One snail or shrimp, once a step.
function grazeFilm(one, dt) {
  const how = one.spec.family === 'snail' ? SNAIL_GRAZERS[one.kind] : shrimpGrazer(one);
  if (!how || !world.algae) return;
  const mine = (one.film ??= {
    belly: 0.15 + Math.random() * 0.35, look: Math.random() * 3, owed: 0, clock: Math.random() * 10,
    target: null, cling: null, picking: 0, eaten: 0,
    bout: spanOf(GRAZE_BOUT) * Math.random(), pause: 0, place: null, meal: -Math.random() * 60, sandFor: 0,
    sandAt: 0, leafAt: 0,                          // seconds spent feeding on sand and on plants
  });
  if (!one.alive || one.held || one.boxed || one.dragged || !world.suitsFood(one.kind)) {
    leaveGlass(one);
    mine.target = null;
    return;
  }
  mine.clock += dt;
  mine.owed = Math.min(1, mine.owed + dt);
  mine.belly = Math.min(1, mine.belly + dt / (one.crawler ? SNAIL_HUNGRY_IN : SHRIMP_HUNGRY_IN));
  if (!one.crawler) shrimpGrazes(one, how, dt);
  else if (one.body.userData.state) snailGrazes(one, how, dt);
}

// After everything else the small life does in a step.
const updateBeforeGrazing = TankLife.prototype.update;
TankLife.prototype.update = function (dt, movers) {
  updateBeforeGrazing.call(this, dt, movers);
  for (const one of this.snails) grazeFilm(one, dt);
  for (const one of things.food) if (one.present) grazeFilm(one, dt);
  for (const { plant } of world.placedPlants ?? []) {
    if (plant?.leafFilm < 1) plant.leafFilm = Math.min(1, plant.leafFilm + dt / LEAF_FILM_BACK);
    if (plant?.bitten > 0 && plant.health > 0.5) plant.bitten = Math.max(0, plant.bitten - dt * PLANT_MOST_EATEN / PLANT_REGROWS);
  }
};

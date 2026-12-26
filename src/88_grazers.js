// The small grazers: snails and shrimp eat the film on rock and glass
// (39a_algae.js), and some nibble placed plants (87_plants.js). The sea urchin
// does the same from its own folder. A snail leaves a clean track where it has
// been, a shrimp only thins the spot it stands and picks at, and a hungry one
// goes looking for thicker film.
//
// Which kind eats what follows V2_FACTS_NEW.md (1a, 1b, 5 and 5b). Track widths,
// speeds of eating and which plants the sea snails take are the app's guesses.

const FILM_HUNGRY = 0.45;          // hungrier than this, it goes looking for thicker film
const SNAIL_HUNGRY_IN = 600;       // seconds from full to starved (the app's figures)
const SHRIMP_HUNGRY_IN = 400;
const SNAIL_FILL = 0.6;            // how much a square unit of thick film fills one
const SHRIMP_FILL = 1.5;
const GRAZE_EVERY = 0.2;           // seconds between bites, which saves the computer work
const PLANT_REGROWS = 2400;        // seconds for a plant grazed right down to grow back
const PLANT_MOST_EATEN = 0.6;      // none is ever eaten away altogether
const SNAIL_CROPS = 0.001;         // how much of a plant a snail eats in a second

// `wide`: half the width of its track; `bite`: how much of a patch it takes in a
// second; `plants`: healthy ones it eats; `dying`: it eats fresh plants that are
// browning (healthy leaves it only cleans). The meat eaters (assassin, tulip,
// nassarius) are not here.
const SNAIL_GRAZERS = {
  snail: { wide: 0.18, bite: 0.6, plants: ['sea lettuce', 'gut weed'] },
  trochus: { wide: 0.2, bite: 0.6 },
  turbo: { wide: 0.3, bite: 0.8, plants: ['giant kelp', 'sea lettuce'], crops: 0.0016 },   // the big eater
  astraea: { wide: 0.2, bite: 0.6 },
  cerith: { wide: 0.12, bite: 0.45 },
  ramshorn: { wide: 0.13, bite: 0.4, dying: true },
  trumpet_snail: { wide: 0.1, bite: 0.35, dying: true },
  mystery_snail: { wide: 0.25, bite: 0.6, dying: true },
  nerite: { wide: 0.17, bite: 0.8, zigzag: 0.14 },
};

// Shrimp that pick film off things: the grass shrimp and the fresh-water ones,
// bar those that catch their food from the water with fans.
function shrimpGrazer(one) {
  if (one.spec.fresh) return one.spec.fresh.fans ? null : { bite: one.kind === 'amano_shrimp' ? 0.12 : 0.07, glass: true };
  return one.kind === 'shrimp' ? { bite: 0.07, glass: false } : null;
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

// ---- film ----
// Where a crawler or a walker could go to scrape: a lit place not inside some
// other solid, and not far up the glass.
function filmToGoTo(one, { range, glass = true, height = 7, level = false }) {
  return world.algae?.richest(one.position, {
    range,
    least: 0.3,
    accept: (point, normal, on, entry) => {
      if (on === 'glass') return glass && point.y - world.floorHeight(point.x, point.z) < height;
      // A walker stays on top of things: it does not hang from their sides.
      if (level) {
        return Math.abs(point.x) < TANK.width / 2 - 2.1 && Math.abs(point.z) < TANK.depth / 2 - 2.1
          && Math.abs(point.y - world.surfaceHeight(point.x, point.z)) < 0.2 && point.y - world.floorHeight(point.x, point.z) < 3;
      }
      return !world.blockedBy(grazerScratch.side.copy(point).addScaledVector(normal, 0.15), 0.05, entry);
    },
  }) ?? null;
}

// The spot its mouth is over.
function snailMouth(one, how, out) {
  const { crawler } = one;
  const size = one.spec.scale ?? 1;
  out.copy(one.position).addScaledVector(crawler.normal, -one.spec.rest).addScaledVector(crawler.heading, 0.22 * size);
  // A nerite weaves from side to side as it goes.
  if (how.zigzag) out.addScaledVector(grazerScratch.side.crossVectors(crawler.normal, crawler.heading), Math.sin(one.film.clock * 0.9) * how.zigzag);
  return out;
}

function snailGrazes(one, how, dt) {
  const mine = one.film;
  const state = one.body.userData.state;
  const { crawler } = one;
  // Shut in, on its back, sinking, buried or running from something: not eating.
  if (state.fear > 0 || state.flee > 0 || state.out < 0.8 || Math.abs(state.roll) > 0.05 || crawler.on === 'water' || state.under > 0.3) {
    mine.target = null;
    return;
  }
  const mouth = snailMouth(one, how, grazerScratch.point);
  if (mine.owed >= GRAZE_EVERY) {
    const taken = world.algae.graze(mouth, how.wide, how.bite * mine.owed, one.spec.rest + 0.25);
    mine.belly = Math.max(0, mine.belly - taken * SNAIL_FILL);
    mine.eaten += taken;
    mine.owed = 0;
  }
  // After something else (dropped food, meat, air): that comes first.
  if (one.seeking || state.still || state.goal) { mine.target = null; return; }

  const near = (how.plants || how.dying) && mine.belly > 0.2 ? plantToEat(one.position, how, 5) : null;
  if (near && atPlant(one.position, near, 0.1)) {
    nibblePlant(near, dt * (how.crops ?? SNAIL_CROPS));
    mine.belly = Math.max(0, mine.belly - dt * 0.004);
    mine.target = null;
    state.grazing = Math.max(state.grazing, 0.5);
    return;
  }
  mine.look -= dt;
  if (!mine.target && mine.look <= 0 && mine.belly > FILM_HUNGRY) {
    mine.look = 3 + Math.random() * 3;
    if (world.algae.at(mouth) < 0.3) {
      const film = near && Math.random() < 0.5 ? null
        : filmToGoTo(one, { range: mine.belly > 0.75 ? 14 : 7, glass: !state.type.noGlass });
      if (film) mine.target = { point: film.point.clone(), glass: film.on === 'glass', plant: null, best: Infinity, waited: 0 };
      else if (near) mine.target = { point: near.center, glass: false, plant: near, best: Infinity, waited: 0 };
    }
  }
  const target = mine.target;
  if (!target) return;
  const way = grazerScratch.way.subVectors(target.point, one.position);
  const gap = target.plant ? flatGap(target.point, one.position) : way.length();
  if (gap < 0.35) {
    mine.target = null;
    state.grazing = 2 + Math.random() * 4;            // there: it stops and rasps
    return;
  }
  // Getting no nearer (something in the way): it gives up and looks again later.
  if (gap < target.best - 0.1) { target.best = gap; target.waited = 0; } else if ((target.waited += dt) > 40) {
    mine.target = null;
    mine.look = 20;
    return;
  }
  // Down off the glass first, if what it is after is not on the glass.
  if (crawler.on === 'glass' && !target.glass && one.position.y - world.floorHeight(one.position.x, one.position.z) > 1) way.set(0, -1, 0);
  way.projectOnPlane(crawler.normal);
  if (way.lengthSq() > 1e-4) crawler.heading.lerp(way.normalize(), ease(2, dt)).normalize();
  state.grazing = 0;
  state.creeping = Math.max(state.creeping, 2);
  state.turn = 0;
}

// Lets go of the pane.
function leaveGlass(one) {
  if (!one.film?.cling) return;
  one.film.cling = null;
  one.film.look = 6;
  one.group.rotation.set(0, one.heading, 0);
}

// A fresh-water shrimp up on the glass: it swims up to the patch, picks its way
// along it and comes down again, head the way it goes and feet on the pane.
function shrimpOnGlass(one, how, dt) {
  const mine = one.film;
  const cling = mine.cling;
  const { face } = cling;
  const rest = one.spec.rest;
  // It still watches for what eats it, and lets go (its own swimming does not run up here).
  const threat = one.nearestThreat(one.threats(cast.members));
  if (threat && threat.distance < threat.notices * 0.8) { one.startle(); leaveGlass(one); return; }
  let goal = cling.patch;
  if (cling.stage === 'down') goal = cling.foot;
  const way = grazerScratch.way.subVectors(goal, cling.at);
  const gap = way.length();
  if (cling.stage === 'pick') {
    cling.left -= dt;
    cling.at.y = Math.min(TANK.height - 1, cling.at.y + 0.02 * dt);
    if (cling.left <= 0 || mine.belly < 0.05) cling.stage = 'down';
  } else if (gap < 0.05) {
    if (cling.stage === 'down') { leaveGlass(one); return; }
    cling.stage = 'pick';
  } else {
    cling.at.addScaledVector(way, Math.min(1, (cling.stage === 'down' ? 0.8 : 0.45) * dt / gap));
    cling.along.copy(way).projectOnPlane(face);
    if (cling.along.lengthSq() < 1e-4) cling.along.set(0, 1, 0);
    cling.along.normalize();
  }
  if (cling.stage === 'pick' && mine.owed >= GRAZE_EVERY) {
    const mouth = grazerScratch.point.copy(cling.at).addScaledVector(face, -rest).addScaledVector(cling.along, 0.25);
    const taken = world.algae.graze(mouth, 0.1, how.bite * mine.owed, rest + 0.2);
    mine.belly = Math.max(0, mine.belly - taken * SHRIMP_FILL);
    mine.eaten += taken;
    mine.owed = 0;
    // That spot is bare: it steps on to the next.
    if (world.algae.at(mouth) < 0.1) cling.at.addScaledVector(cling.along, 0.12);
    cling.at.y = clamp(cling.at.y, world.floorHeight(cling.at.x, cling.at.z) + rest, TANK.height - 1);
  }
  one.position.copy(cling.at);
  one.group.position.copy(cling.at);       // (those that live here are already drawn for this step)
  const right = grazerScratch.side.crossVectors(face, cling.along);
  one.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, face, cling.along));
  Object.assign(one, { speed: 0, goal: null, pickFor: 2 });
}

function shrimpGrazes(one, how, dt) {
  const mine = one.film;
  if (one.fright > 0 || one.dodgeLeft > 0 || one.seeking || one.client || one.cleanedBy) {
    leaveGlass(one);
    mine.target = null;
    return;
  }
  if (mine.cling) { shrimpOnGlass(one, how, dt); return; }
  const fresh = !!one.spec.fresh;
  const rest = one.spec.rest;
  if (one.speed < 0.12 && mine.owed >= GRAZE_EVERY) {
    const under = grazerScratch.point.copy(one.position);
    under.y -= rest;
    const taken = world.algae.graze(under, 0.1, how.bite * mine.owed, 0.25);
    mine.belly = Math.max(0, mine.belly - taken * SHRIMP_FILL);
    mine.eaten += taken;
    mine.owed = 0;
    // While there is something to pick at and it wants it, it stays put.
    if (taken > 0 && mine.belly > 0.15) {
      if (fresh) Object.assign(one, { goal: null, pickFor: Math.max(one.pickFor ?? 0, 1) });
      else Object.assign(one, { idle: true, wanderFor: Math.max(one.wanderFor, 1) });
      mine.target = null;
      mine.picking = 0.4;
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
  mine.look -= dt;
  if (!mine.target && mine.look <= 0 && mine.belly > FILM_HUNGRY && mine.picking <= 0) {
    mine.look = 4 + Math.random() * 4;
    const range = mine.belly > 0.75 ? 14 : 7;
    const onGlass = how.glass && Math.random() < 0.4;
    const film = filmToGoTo(one, { range, glass: onGlass, height: 5, level: true });
    if (film) {
      const point = film.point.clone();
      const glass = film.on === 'glass';
      if (glass) {
        // Not only the bottom of the pane: it often goes well up it.
        const higher = grazerScratch.point.copy(film.point);
        higher.y = Math.min(TANK.height - 1, higher.y + 0.5 + Math.random() * 2);
        if (world.algae.at(higher) > 0.25) { film.point.copy(higher); point.copy(higher); }
        // The foot of the pane, under the patch.
        point.x = clamp(point.x, -TANK.width / 2 + 0.6, TANK.width / 2 - 0.6);
        point.z = clamp(point.z, -TANK.depth / 2 + 0.6, TANK.depth / 2 - 0.6);
      }
      mine.target = { point, patch: film.point.clone(), face: glass ? film.normal.clone() : null, best: Infinity, waited: 0 };
    }
  }
  const target = mine.target;
  if (!target) return;
  const gap = flatGap(target.point, one.position);
  if (gap < 0.25) {
    mine.target = null;
    if (target.face && one.position.y - world.surfaceHeight(one.position.x, one.position.z) - rest < 0.3) {
      const { face } = target;
      mine.cling = {
        face, at: one.position.clone(), along: new THREE.Vector3(0, 1, 0), foot: one.position.clone(),
        patch: target.patch.addScaledVector(face, rest), stage: 'up', left: 12 + Math.random() * 20,
      };
    } else if (fresh) Object.assign(one, { goal: null, pickFor: 2 });
    else Object.assign(one, { idle: true, wanderFor: 2 });
    return;
  }
  if (gap < target.best - 0.1) { target.best = gap; target.waited = 0; } else if ((target.waited += dt) > 15) {
    mine.target = null;
    mine.look = 15;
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
    if (plant?.bitten > 0 && plant.health > 0.5) plant.bitten = Math.max(0, plant.bitten - dt * PLANT_MOST_EATEN / PLANT_REGROWS);
  }
};

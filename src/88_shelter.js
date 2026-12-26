// Who shelters where: the ways into the hides, how an animal goes in and comes
// out, how the small animals get under cover each in its own way
// (V2_FACTS_NEW.md, section 2), and what hunters can still see of them there.
// Only functions and classes are named here: the animals' own files run first
// and call these once the tank is going.

// ---- the ways in ----
// A hide can be got into while it lies still.
function hideStill(thing) {
  return !!thing?.toy?.hide && things.models.includes(thing) && !thing.dragged && !thing.carried && !thing.falling && !thing.adrift;
}

// One way into a hide as it lies now, in the tank's measures: `at` the mouth,
// `deep` where an animal lies, `out` the level way out, `radius` of the mouth
// and `room` inside. Null if it is turned up or into the sand.
function hideWay(thing, index) {
  if (!hideStill(thing)) return null;
  const mouth = thing.toy.mouth?.[index];
  if (!mouth) return null;
  const at = toWorld(thing, mouth.at);
  const deep = toWorld(thing, mouth.deep);
  const out = at.clone().sub(deep);
  if (Math.abs(out.y) > 0.75 * out.length()) return null;
  out.setY(0).normalize();
  const scale = thing.size * thing.base;
  return { thing, index, at, deep, out, radius: mouth.radius * scale, room: (thing.toy.room ?? mouth.radius) * scale,
    entry: thing.entry, name: thing.entry.name };
}

// The ways in that an animal this far from middle to side gets through, the nearest first.
function hideWays(halfWidth, from = null) {
  const ways = things.models.filter(hideStill)
    .flatMap((thing) => thing.toy.mouth.map((unused, index) => hideWay(thing, index)))
    .filter((way) => way && way.radius >= halfWidth);
  if (from) ways.sort((first, second) => flatGap(first.at, from) - flatGap(second.at, from));
  return ways;
}

// The animal that has a hide to itself: a crayfish, an octopus or a mantis shrimp.
function hideHolder(thing, except = null) {
  return cast.members.find((one) => one !== except
    && (one.hide?.thing === thing || one.body?.denHide === thing || one.burrow?.thing === thing)) ?? null;
}

// Going in by a way, lying at the back, coming out again. `point` is moved from
// where it starts, to just outside the mouth, to the back.
class HideVisit {
  constructor(way, from, gap) {
    this.thing = way.thing;
    this.index = way.index;
    this.gap = gap;                       // how far outside the mouth it lines up
    this.from = from.clone();
    this.point = from.clone();
    this.along = 0;                       // how far of the way it has come
    this.share = 0;                       // 0 outside, 1 at the back
    this.leaving = false;
  }

  // Moves in (`want` 1) or out (0). False once the hide is gone or turned over.
  step(want, speed, dt, lift) {
    const way = hideWay(this.thing, this.index);
    if (!way) return false;
    const outside = way.at.clone().addScaledVector(way.out, this.gap);
    if (!want && !this.leaving) {         // going out, it ends outside the mouth
      this.along = Math.max(0, this.along - flatGap(this.from, outside));
      this.from.copy(outside);
    }
    this.leaving = !want;
    const first = Math.max(1e-3, flatGap(this.from, outside));
    const second = Math.max(1e-3, flatGap(outside, way.deep));
    this.along = clamp(this.along + (want ? 1 : -1) * speed * dt, 0, first + second);
    if (this.along <= first) this.point.lerpVectors(this.from, outside, this.along / first);
    else this.point.lerpVectors(outside, way.deep, (this.along - first) / second);
    this.share = this.along / (first + second);
    // the sand, or the hide's own floor, over its lip on the way through
    const past = this.point.clone().sub(way.at).setY(0).dot(way.out);
    let floor = world.floorHeight(this.point.x, this.point.z);
    if (past < -0.2) floor = Math.max(floor, way.deep.y - way.room);
    else if (past < 0.35) floor = Math.max(floor, way.at.y - way.radius);
    this.point.y = floor + lift;
    return true;
  }
}

// ---- the small animals that are not creatures of their own ----
// Fresh and sea shrimp live among moss and leaves; a shore crab gets under weed
// and into gaps; a small fish tucks into weed when startled. The pistol shrimp
// keeps to its own burrow.
const coverKind = (food) => (food.kind === 'crab' ? 'crab' : food.kind === 'fish' ? 'fish'
  : /shrimp|prawn/.test(food.kind) && food.kind !== 'pistol_shrimp' ? 'shrimp' : null);

// Calm ones go under cover now and then, and stay a while (guesses).
const COVER_HABITS = {
  shrimp: { share: 0.5, every: [6, 18], stay: [10, 30] },
  crab: { share: 0.45, every: [10, 30], stay: [15, 45] },
  fish: { share: 0, every: [10, 30], stay: [6, 14] },
};
const anyOf = ([low, high]) => low + Math.random() * (high - low);

// The spot prawn rests by day and is abroad from dusk (food/shrimp_sea.js): it
// goes under cover less then and is soon out, and by day lies there long (guesses).
const prawnHours = (food) => (food.kind !== 'spot_prawn' ? null
  : ['night', 'dusk'].includes(things.daylight.part.id) ? { goes: 0.2, leaves: 4 } : { goes: 1, leaves: 0.35 });

// Weed that is rooted or lying where it was put, which an animal can get in among.
const coverPlants = (floating = false) => world.plants().filter((entry) => {
  const plant = entry.plant;
  return plant && !plant.loose && plant.kind.kind !== 'coral tubes' && (floating || plant.kind.on !== 'float');
});

// The best cover within `reach`, or null. Frightened, it will not head past
// what frightened it.
function coverFor(food, kind, reach, threat) {
  const found = [];
  for (const entry of coverPlants(kind === 'fish')) {
    const around = Math.random() * TAU;
    const out = Math.random() * entry.radius * 0.35;
    const spot = new THREE.Vector3(entry.center.x + Math.sin(around) * out, entry.center.y, entry.center.z + Math.cos(around) * out);
    const leafy = !/kelp|Sargassum|bladderwrack/.test(entry.name);
    found.push({ kind: 'weed', spot, weight: kind === 'shrimp' && leafy ? 0.55 : 0.8, plant: entry.plant });
  }
  if (kind !== 'fish') {
    for (const way of hideWays(food.radius * 0.5, food.position)) {
      const holder = hideHolder(way.thing);
      if (!holder) found.push({ kind: 'hide', spot: way.deep, way, weight: 1 });
    }
    for (const place of world.shelters(food.radius, food.position)) {
      if (place.kind === 'plant' || place.entry?.thing?.toy?.hide) continue;
      found.push({ kind: 'gap', spot: place.point, weight: kind === 'crab' ? 0.8 : 1.3 });
    }
  }
  let best = null;
  let least = Infinity;
  for (const choice of found) {
    const gap = flatGap(choice.spot, food.position);
    if (gap > reach) continue;
    if (threat && gap > 1) {
      const toward = (choice.spot.x - food.position.x) * -threat.awayX + (choice.spot.z - food.position.z) * -threat.awayZ;
      if (toward > 0.5 * gap * threat.distance) continue;
    }
    const score = (gap + 1) * choice.weight + Math.random() * 1.5;
    if (score < least) { least = score; best = choice; }
  }
  if (!best) return null;
  const habits = COVER_HABITS[kind];
  // Long enough to get there at its own slow walk, round to the mouth and all.
  const limit = 8 + 1.6 * flatGap(best.spot, food.position) / (food.spec.walk * 0.6);
  return { ...best, left: anyOf(habits.stay), limit, clock: 0, arrived: false,
    visit: best.way ? new HideVisit(best.way, food.position, 0.4) : null };
}

function endCover(food) {
  food.cover = null;
  food.hidden = null;
}

// Runs after the animal's own step, and takes over where it goes while it is
// making for cover or lying in it.
function takeCover(food, dt, hunters) {
  const kind = coverKind(food);
  const habits = COVER_HABITS[kind];
  const alarmed = food.fright > 0;
  const hours = prawnHours(food);
  if (!food.cover) {
    if (food.film?.cling) return;       // up on the glass grazing (88_grazers.js): it comes down first
    food.coverWait = (food.coverWait ?? anyOf(habits.every)) - dt;
    if (!alarmed) food.coverTried = false;
    else if (!food.coverTried) {
      food.coverTried = true;
      food.cover = coverFor(food, kind, 6, food.nearestThreat(food.threats(hunters)));
    }
    if (!food.cover && food.coverWait <= 0) {
      food.coverWait = anyOf(habits.every);
      if (!alarmed && Math.random() < habits.share * (hours?.goes ?? 1)) food.cover = coverFor(food, kind, 8, null);
    }
    if (!food.cover) return;
  }
  const cover = food.cover;
  cover.clock += dt;
  const threat = food.nearestThreat(food.threats(hunters));
  // Dodging a strike, or found in open cover with something on top of it: it bolts.
  if (cover.kind !== 'hide' && (food.dodgeLeft > 0 || (alarmed && threat && threat.distance < 1.2))) { endCover(food); return; }
  if (cover.plant && (cover.plant.loose || !world.plants().some((entry) => entry.plant === cover.plant))) { endCover(food); return; }
  const spec = food.spec;
  const pace = alarmed ? Math.max(spec.flee * 0.8, spec.walk) : spec.walk * 0.6;
  if (cover.arrived && !alarmed) cover.left -= dt * (hours?.leaves ?? 1);
  const leaving = cover.left <= 0 || (!cover.arrived && cover.clock > cover.limit);
  const from = food.lastPosition;
  let going = 0;
  if (cover.visit) {
    if (leaving && cover.visit.share <= 0.01) { endCover(food); return; }
    const before = cover.visit.point.clone();
    if (!cover.visit.step(leaving ? 0 : 1, pace, dt, spec.rest)) { endCover(food); return; }
    food.position.copy(cover.visit.point);
    going = flatGap(before, food.position) / dt;
    if (going > 0.05) food.heading = Math.atan2(food.position.x - before.x, food.position.z - before.z);
    cover.arrived = cover.visit.share >= 0.97;
    const way = cover.arrived && !leaving ? hideWay(cover.visit.thing, cover.visit.index) : null;
    if (way) food.heading = Math.atan2(way.out.x, way.out.z);      // it faces out
  } else {
    if (leaving) { endCover(food); return; }
    const gap = flatGap(cover.spot, from);
    const step = Math.min(gap, pace * dt);
    food.position.x = from.x + (gap > 1e-3 ? (cover.spot.x - from.x) / gap * step : 0);
    food.position.z = from.z + (gap > 1e-3 ? (cover.spot.z - from.z) / gap * step : 0);
    cover.arrived = gap - step < 0.15;
    const floor = world.surfaceHeight(food.position.x, food.position.z) + spec.rest;
    const height = spec.swims ? floor + 0.45 : floor;
    food.position.y = from.y + (height - from.y) * ease(spec.swims ? 2.5 : 8, dt);
    if (!cover.arrived) {
      going = pace;
      food.heading = Math.atan2(cover.spot.x - from.x, cover.spot.z - from.z);
    }
  }
  food.speed = Math.min(going, pace);
  food.hidden = cover.arrived && cover.kind !== 'gap' ? cover.kind : null;
  const facing = food.heading + (spec.sideways ? Math.PI / 2 : 0);
  food.group.rotation.y += Math.atan2(Math.sin(facing - food.group.rotation.y), Math.cos(facing - food.group.rotation.y)) * ease(6, dt);
}

const updateBeforeCover = Food.prototype.update;
Food.prototype.update = function (dt, hunters) {
  updateBeforeCover.call(this, dt, hunters);
  if (!coverKind(this) || this.crawler) return;
  if (this.alive && this.present && !this.held && !this.boxed && !this.dragged) takeCover(this, dt, hunters);
  else if (this.cover) endCover(this);
};

// Under cover they are hard to find: in a hide only an octopus's arms get at
// them, and among weed they are seen only from close by.
function canSpot(food, from, asker) {
  if (!food.hidden || asker instanceof Octopus) return true;
  if (food.hidden === 'hide') return false;
  return from.distanceTo(food.position) < 4;
}
const temptingBeforeCover = things.tempting.bind(things);
things.tempting = (from, wants = null, asker = null) =>
  temptingBeforeCover(from, (food) => (!wants || wants(food)) && canSpot(food, from, asker), asker);

// A sandy spot beside a clump of weed, for one that rests by weed (a cuttlefish).
function besideWeed(from, clearance, reach = 10) {
  const clumps = coverPlants().filter((entry) => entry.height > 1 && flatGap(entry.center, from) < reach)
    .sort((first, second) => flatGap(first.center, from) - flatGap(second.center, from));
  for (const entry of clumps) {
    const away = new THREE.Vector3().subVectors(from, entry.center).setY(0);
    if (away.lengthSq() < 0.01) away.set(1, 0, 0);
    away.normalize();
    for (const turn of [0, 0.9, -0.9, 1.8, -1.8, Math.PI]) {
      const spot = entry.center.clone().addScaledVector(away.clone().applyAxisAngle(AXIS_UP, turn), entry.radius + clearance * 0.6);
      spot.y = world.floorHeight(spot.x, spot.z);
      if (Math.abs(spot.x) < TANK.width / 2 - clearance && Math.abs(spot.z) < TANK.depth / 2 - clearance
        && !world.blockedBy(spot.clone().setY(spot.y + 0.4), clearance * 0.6)) return spot;
    }
  }
  return null;
}

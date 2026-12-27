// Food you drop in that is not an animal: vegetable slices (blanched, so they
// sink), fruit (a treat, picked at slowly) and a pinch of flakes (floats,
// spreads, then sinks flake by flake). V2_FACTS_NEW.md, section 3.
//
// Only animals that would really eat a thing go to it. Creatures with a mind of
// their own (urchin, crayfish, the small fresh-water fish) take it through
// `eaters`; the small food animals (snails, shrimp, crabs, small sea fish) are
// led to it and nibble it here. Either way a slice shrinks, and the flakes go
// one by one (`picked`: nothing carries off the whole pinch). Octopus,
// cuttlefish, squid and mantis shrimp eat meat and ignore all of it.
//
// Vegetables and flakes go into any water. Fruit is a fresh-water keeper's
// treat for shrimp, snails and crayfish; no sea animal here would be given it,
// so its buttons show in fresh water only.

const ALL_VEG = ['zucchini', 'cucumber', 'carrot', 'spinach'];
const FRUIT = ['banana', 'strawberry'];         // no source for any of these animals: a guess, kept a treat
// Which dropped foods each small animal goes to, by what kind of animal it is.
// A food file of its own may say `diet` instead.
const DIETS = {
  freshShrimp: [...ALL_VEG, ...FRUIT, 'flakes'],
  freshSnail: ['zucchini', 'cucumber', 'spinach', ...FRUIT, 'flakes'],
  seaSnail: ['spinach'],                        // greens stand in for the algae it grazes
  flakes: ['flakes'],
  none: [],
  shrimp: [...ALL_VEG, ...FRUIT, 'flakes'],
  crab: [...ALL_VEG, 'flakes'],
  fish: ['flakes'],
};

function dietOf(one) {
  const spec = one.spec;
  if (spec.diet) return spec.diet;
  if (spec.fresh) return spec.fresh.fans ? DIETS.flakes : DIETS.freshShrimp;     // fan hands only catch bits
  if (spec.family === 'snail') {
    if (/^(assassin|tulip)/.test(spec.name)) return DIETS.none;                  // meat eaters
    if (/^nassarius/.test(spec.name)) return DIETS.flakes;                       // sunk crumbs
    if (!(spec.water?.salinity?.[0] < 1)) return DIETS.seaSnail;
    return /^mystery/.test(spec.name) ? [...DIETS.freshSnail, 'carrot'] : DIETS.freshSnail;
  }
  return DIETS[one.kind] ?? DIETS.none;
}

// ---- what they look like ----

// A round slice lying flat: its flesh, its skin round the edge.
function slice(group, paint, outline, radius, flesh, skin) {
  foodPart(group, new THREE.CylinderGeometry(radius, radius, 0.07, 28), paint(flesh), outline);
  foodPart(group, new THREE.TorusGeometry(radius * 0.98, 0.022, 6, 32), paint(skin), null, { turn: [Math.PI / 2, 0, 0] });
}

function pips(group, paint, color, count, ring, wide, start = 0) {
  const made = paint(color);
  for (let index = 0; index < count; index++) {
    const angle = start + index / count * TAU;
    foodPart(group, new THREE.SphereGeometry(wide, 7, 5), made, null,
      { at: [Math.sin(angle) * ring, 0.036, Math.cos(angle) * ring], size: [0.75, 0.3, 1.3], turn: [0, angle, 0] });
  }
}

// A flat shape cut from an outline of [across, along] points.
function flatShape(corners, thick) {
  const outline = new THREE.Shape();
  outline.moveTo(...corners[0]);
  outline.splineThru(corners.slice(1).concat([corners[0]]).map(([across, along]) => new THREE.Vector2(across, along)));
  const shape = new THREE.ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false, curveSegments: 6 });
  shape.rotateX(Math.PI / 2);
  shape.translate(0, thick / 2, 0);
  return shape;
}

// A flat shape's faces do not share edges, so its outline shell would break into
// teeth. The outline gets its own copy, pushed out from the middle.
function addFlat(group, shape, material, outline) {
  foodPart(group, shape, material, null);
  if (!outline) return;
  const shell = shape.clone();
  const spots = shell.attributes.position;
  const out = new THREE.Vector3();
  for (let index = 0; index < spots.count; index++) {
    out.set(spots.getX(index), 0, spots.getZ(index)).normalize().setY(Math.sign(spots.getY(index))).normalize();
    shell.attributes.normal.setXYZ(index, out.x, out.y, out.z);
  }
  foodPart(group, shell, outline, null);
}

const LOOKS = {
  zucchini(group, paint, outline) {
    slice(group, paint, outline, 0.3, '#dfe6ae', '#2f5d22');
    pips(group, paint, '#f6f1cd', 7, 0.13, 0.028);
  },
  cucumber(group, paint, outline) {
    slice(group, paint, outline, 0.27, '#c9e3a4', '#3d722b');
    foodPart(group, new THREE.CylinderGeometry(0.15, 0.15, 0.074, 3), paint('#e3f0c2'), null);
    for (let arm = 0; arm < 3; arm++) pips(group, paint, '#f7f5da', 3, 0.1, 0.022, arm * TAU / 3 - 0.35);
  },
  carrot(group, paint, outline) {
    slice(group, paint, outline, 0.2, '#e8781f', '#c25f10');
    foodPart(group, new THREE.CylinderGeometry(0.09, 0.09, 0.076, 9), paint('#f3a23c'), null);
  },
  spinach(group, paint, outline) {
    const leaf = paint('#2c6b28');
    leaf.side = THREE.DoubleSide;
    const corners = [[0, 0.36], [0.17, 0.22], [0.25, 0], [0.18, -0.2], [0, -0.28], [-0.18, -0.2], [-0.24, 0.02], [-0.16, 0.23]];
    addFlat(group, flatShape(corners, 0.022), leaf, outline);
    const vein = paint('#8dba63');
    foodPart(group, new THREE.CylinderGeometry(0.006, 0.014, 0.74, 5), vein, null, { at: [0, 0.018, -0.04], turn: [Math.PI / 2, 0, 0] });
    for (const [side, along] of [[1, 0.12], [-1, 0.04], [1, -0.08], [-1, -0.14]]) {
      foodPart(group, new THREE.CylinderGeometry(0.004, 0.007, 0.2, 4), vein, null,
        { at: [side * 0.08, 0.018, along + 0.06], turn: [Math.PI / 2, 0, -side * 0.85] });
    }
  },
  banana(group, paint, outline) {
    slice(group, paint, outline, 0.2, '#f2e3a2', '#d9c468');
    pips(group, paint, '#8a6a2c', 3, 0.05, 0.022);
  },
  strawberry(group, paint, outline) {
    const corners = [[0, 0.26], [0.19, 0.12], [0.22, -0.08], [0.11, -0.2], [0, -0.17], [-0.11, -0.2], [-0.22, -0.08], [-0.19, 0.12]];
    addFlat(group, flatShape(corners, 0.07), paint('#c9222c'), outline);
    foodPart(group, flatShape(corners.map(([across, along]) => [across * 0.52, along * 0.55]), 0.076), paint('#f4cbb6'), null);
    pips(group, paint, '#f1cf55', 9, 0.165, 0.012);
  },
};

// ---- flakes ----

const FLAKE_COUNT = 16;
const FLAKE_COLOURS = ['#c8452f', '#d98b2b', '#5f8f3a', '#c9a25a'];

function buildFlakes(group, paint) {
  const made = FLAKE_COLOURS.map((color) => paint(color));
  const flakes = [];
  for (let index = 0; index < FLAKE_COUNT; index++) {
    const angle = index * 2.4;
    const out = 0.05 + 0.2 * Math.sqrt(index / FLAKE_COUNT);
    const flake = foodPart(group, new THREE.CylinderGeometry(0.055, 0.055, 0.01, 5 + index % 3), made[index % made.length], null,
      { at: [Math.sin(angle) * out, 0, Math.cos(angle) * out], size: [1, 1, 0.55 + (index % 4) * 0.15], turn: [0, angle * 1.7, 0] });
    flakes.push(flake);
  }
  group.userData.flakes = { flakes, spots: null, center: new THREE.Vector3(), clock: 0 };
  return [];
}

const flakeFloor = (world, spot) => world.surfaceHeight(spot.x, spot.z) + 0.02;

function middle(spots, out) {
  out.set(0, 0, 0);
  for (const { at } of spots) out.add(at);
  return out.divideScalar(spots.length);
}

// Each flake has its own place in the tank; the pinch as a whole sits in the
// middle of them. Dropped from the top they float a while, spreading, and then
// flutter down one by one.
function driftFlakes(food, dt) {
  const data = food.body.userData.flakes;
  const surface = TANK.height - 0.25;
  if (!data.spots) {
    const fromTop = food.position.y > TANK.height - 4.5;
    if (fromTop) food.position.y = surface;
    data.spots = data.flakes.map((mesh) => {
      const at = food.position.clone().add(mesh.position);
      if (!fromTop) at.y = Math.max(at.y, flakeFloor(food.world, at));
      const angle = Math.atan2(mesh.position.x, mesh.position.z) + (Math.random() - 0.5);
      return {
        mesh, at, drift: new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(0.04 + Math.random() * 0.09),
        floatFor: fromTop ? 6 + Math.random() * 30 : 0, sink: 0.14 + Math.random() * 0.2, turn: Math.random() * TAU,
      };
    });
    data.center.copy(food.position);
  }
  // Carried or set down somewhere else: the flakes go with it.
  const moved = new THREE.Vector3().subVectors(food.position, data.center);
  if (moved.lengthSq() > 1e-4) for (const { at } of data.spots) at.add(moved);
  data.clock += dt;
  for (const spot of data.spots) {
    const { at } = spot;
    if (spot.floatFor > 0) {
      spot.floatFor -= dt;
      at.addScaledVector(spot.drift, dt);
      at.y = surface + Math.sin(data.clock * 1.6 + spot.turn) * 0.015;
    } else {
      const floor = flakeFloor(food.world, at);
      if (at.y > floor + 0.005) {
        at.y = Math.max(floor, at.y - spot.sink * dt);
        at.x += Math.sin(data.clock * 1.3 + spot.turn) * 0.16 * dt;
        at.z += Math.cos(data.clock * 1.1 + spot.turn) * 0.12 * dt;
        spot.mesh.rotation.x = Math.sin(data.clock * 2.2 + spot.turn) * 0.5;
      } else {
        at.y = floor;
        spot.mesh.rotation.x = 0;
      }
    }
    // Kept where the fish can follow them.
    at.x = clamp(at.x, -TANK.width / 2 + 2, TANK.width / 2 - 2);
    at.z = clamp(at.z, -TANK.depth / 2 + 2, TANK.depth / 2 - 2);
  }
  middle(data.spots, food.position);
  data.center.copy(food.position);
  for (const spot of data.spots) spot.mesh.position.subVectors(spot.at, food.position);
  // While most of it is still up in the water, those that walk leave it be.
  if (food.position.y - food.world.surfaceHeight(food.position.x, food.position.z) > 0.6) {
    food.ignoreFor = Math.max(food.ignoreFor, 0.2);
  }
}

// ---- the foods ----

// `bites`: how many mouthfuls of a small animal; `every`: seconds between them.
function registerDropIn(id, order, spec) {
  registerFood(spec.kind ?? id, {
    order, rest: 0.04, meal: 0.2, walk: 0, flee: 0, eatSeconds: 8, bites: 40, every: 3, dropIn: id,
    eaters: ['crayfish'], dead() {}, deadTurn: 0, ...spec,
  });
}
const vegetable = (id, order, spec) => registerDropIn(id, order, {
  kind: id, name: `${id} slice`, button: id[0].toUpperCase() + id.slice(1), radius: 0.3, build: LOOKS[id], ...spec,
});

vegetable('zucchini', 8.1);
vegetable('cucumber', 8.2, { radius: 0.27 });
vegetable('carrot', 8.3, { radius: 0.2, eaters: ['urchin', 'crayfish'], urchinGreens: true, bites: 50 });  // hard going
vegetable('spinach', 8.4, {
  name: 'spinach leaf', eaters: ['urchin', 'crayfish'], urchinGreens: true, bites: 30,
  // A leaf settles slowly, rocking.
  animate(food, dt) {
    const loose = !food.held && !food.boxed && !food.dragged;
    const up = food.position.y - food.world.surfaceHeight(food.position.x, food.position.z) > 0.65;
    if (loose && up) food.position.y += 1.3 * dt;
    food.body.rotation.z = loose && up ? Math.sin(food.clock * 1.9) * 0.35 : 0;
  },
});
const freshOnly = { salinity: [0, 5] };
vegetable('banana', 8.5, { radius: 0.2, meal: 0.1, bites: 24, every: 6, water: freshOnly });
vegetable('strawberry', 8.6, { radius: 0.22, meal: 0.1, bites: 24, every: 6, water: freshOnly });
registerDropIn('flakes', 8.7, {
  name: 'pinch of flakes', button: 'Flakes', radius: 0.3, meal: 0.1, bites: FLAKE_COUNT, every: 1.6, eatSeconds: 4,
  swims: true, walk: 0.001,           // so that it is left to move as below, and may float high up
  move: driftFlakes, build: buildFlakes,
  eaters: ['crayfish', 'freshfish'],
  picked: true,                       // taken a flake at a time, by the two below
  nearest: (food, from, reachable) => nearestFlake(food, from, reachable),
  take: (food, at, eater) => takeBite(eater, food, at),
});

// Plant food is not alive or dead: it looks the same whatever the box says.
const plainAddFood = Things.prototype.addFood;
Things.prototype.addFood = function (kind, alive, at) {
  return plainAddFood.call(this, kind, FOOD_KINDS[kind]?.dropIn ? true : alive, at);
};

// ---- the small animals go to it and eat ----

const SIGHT = { fish: 16, crab: 11, other: 9 };
const MOUTHFULS = 10;                 // then it has had enough for a while
const nibble = new THREE.Vector3();

const lies = (food) => food.present && !food.held && !food.boxed && !food.dragged;
const free = (one) => one.alive && lies(one);

// The nearest flake of a pinch that can be got at, as its own point, or null.
function nearestFlake(food, from, reachable) {
  let best = null;
  let least = Infinity;
  for (const { at } of food.body.userData.flakes?.spots ?? []) {
    const gap = at.distanceToSquared(from);
    if (gap < least && reachable(at)) { least = gap; best = at; }
  }
  return best;
}

// Where on the food this animal would take its next mouthful, or null if it
// cannot get at it (a walker cannot reach what is up in the water).
function mouthful(one, food, out) {
  const swims = one.spec.swims;
  const reachable = (at) => swims || at.y - food.world.surfaceHeight(at.x, at.z) < 0.5;
  if (!food.body.userData.flakes?.spots) return reachable(food.position) ? out.copy(food.position) : null;
  const flake = nearestFlake(food, one.position, reachable);
  return flake ? out.copy(flake) : null;
}

function takeBite(one, food, at) {
  const data = food.body.userData.flakes;
  let color = '#b9c98a';
  if (data?.spots) {
    let index = 0;
    data.spots.forEach((spot, place) => { if (spot.at.distanceToSquared(at) < data.spots[index].at.distanceToSquared(at)) index = place; });
    const [eaten] = data.spots.splice(index, 1);
    color = `#${eaten.mesh.material.uniforms.color.value.getHexString()}`;
    eaten.mesh.visible = false;
    if (data.spots.length) middle(data.spots, data.center);
    food.position.copy(data.center);
    food.left = data.spots.length;
  } else {
    food.left = (food.left ?? food.spec.bites) - 1;
    food.body.scale.setScalar(0.4 + 0.6 * food.left / food.spec.bites);
  }
  things.morsels.add(at, (target) => target.copy(one.position), color, 0.03, 0.6);
  if (food.left <= 0) things.removeFood(food);
}

// Sets it on its way to `at`, or holds it there, in its own manner of moving.
function lead(one, at, there, dt) {
  const wayX = at.x - one.position.x;
  const wayZ = at.z - one.position.z;
  if (one.crawler) {
    const state = one.body.userData.state;
    if (!state) return;
    state.creeping = Math.max(state.creeping, 2);
    state.turn = 0;
    state.grazing = there ? 1 : 0;
    const way = alongSurface(new THREE.Vector3().subVectors(at, one.position), one.crawler.normal);   // (88_grazers.js)
    if (!there && way.lengthSq() > 1e-4) one.crawler.heading.lerp(way.normalize(), ease(2.5, dt)).normalize();
    return;
  }
  if (one.spec.fresh) {                               // fresh shrimp walk to a goal of their own
    one.goal = there ? null : at.clone();
    one.goalFor = 2;
    one.pickFor = 2;
  } else {
    one.idle = there;
    one.wanderFor = 1;
  }
  if (Math.hypot(wayX, wayZ) > 0.08) one.heading = Math.atan2(wayX, wayZ);
  // A swimmer goes up or down to it. Its own swimming has just moved it, so this
  // starts again from where it was before the step.
  if (one.spec.swims) one.position.y = one.lastPosition.y + clamp(at.y + 0.12 - one.lastPosition.y, -2.2 * dt, 2.2 * dt);
}

// Picking at it: legs, claws.
function picking(one, clock) {
  const { shrimp, crab } = one.body.userData;
  if (shrimp) {
    for (let index = 0; index < 4; index++) shrimp.legs[index].part.rotation.x = -0.25 + Math.sin(clock * 9 + index * 1.7) * 0.4;
  }
  if (crab) {
    crab.still = 0;                                   // it does not dig in over its food
    for (const { claw, side } of crab.claws) if (!claw.userData.off) claw.rotation.x = -0.35 * Math.abs(Math.sin(clock * 4 + side));
  }
}

function graze(one, foods, dt) {
  const state = (one.grazer ??= { food: null, look: Math.random(), bite: 0, mouthfuls: 0, full: 0, clock: 0 });
  state.full -= dt;
  state.look -= dt;
  state.clock += dt;
  const snail = one.crawler ? one.body.userData.state : null;
  const calm = free(one) && one.fright <= 0 && one.dodgeLeft <= 0 && !(snail && (snail.fear > 0 || snail.flee > 0))
    && !one.cleanedBy && !one.client;                 // not at a cleaning station
  if (!calm || (state.food && (!lies(state.food) || state.food.left <= 0))) state.food = null;
  if (calm && !state.food && state.full <= 0 && state.look <= 0) {
    state.look = 0.8 + Math.random();
    const diet = dietOf(one);
    let best = SIGHT[one.kind] ?? SIGHT.other;
    for (const food of foods) {
      const gap = food.position.distanceTo(one.position);
      if (gap < best && diet.includes(food.spec.dropIn) && mouthful(one, food, nibble)) { best = gap; state.food = food; }
    }
    state.bite = state.food ? state.food.spec.every : 0;
  }
  const food = state.food;
  const at = food ? mouthful(one, food, nibble) : null;
  one.seeking = !!at;
  if (!at) { state.food = null; return; }
  const close = one.radius * 0.6 + (food.body.userData.flakes ? 0.1 : food.radius * food.body.scale.x * 0.8);
  const there = flatGap(at, one.position) < close && Math.abs(at.y - one.position.y) < (one.spec.swims ? 0.45 : 0.9);
  lead(one, at, there, dt);
  if (!there) return;
  picking(one, state.clock);
  state.bite -= dt;
  if (state.bite > 0) return;
  state.bite = food.spec.every;
  takeBite(one, food, at);
  one.ate?.(food.spec.name, 0.06);
  if (++state.mouthfuls >= MOUTHFULS) {
    Object.assign(state, { mouthfuls: 0, full: 45 + Math.random() * 60, food: null });
    one.seeking = false;
    one.idle = false;
    one.wanderFor = 0;
  }
}

const updateBeforeDropIns = TankLife.prototype.update;
TankLife.prototype.update = function (dt, movers) {
  updateBeforeDropIns.call(this, dt, movers);
  const foods = things.food.filter((food) => food.spec.dropIn && lies(food));
  for (const one of [...this.snails, ...things.food]) {
    if (one.spec.dropIn || !one.present) continue;
    if (!foods.length && !one.grazer?.food) continue;
    graze(one, foods, dt);
  }
};

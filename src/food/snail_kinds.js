// The other snails (V2_FACTS_NEW.md 1a and 1b, V2_RESEARCH.md section 8), built
// on snail.js. Sea: trochus, turbo, astraea, cerith, nassarius, banded tulip.
// Fresh: assassin, ramshorn, Malaysian trumpet, mystery, nerite.
//
// What each does besides creeping:
//   buries     lies under the sand with only its breathing tube out
//   scavenges  smells dead meat and comes to eat it
//   hunts      seizes other snails and leaves their empty shells
//   breathes   climbs the glass to take air at the top
//   stuck      knocked on its back, often cannot get up again
//   noGlass    a poor climber

const MOUTH = new THREE.Vector3(0, 0.19, 0.04);        // as in snail.js

// Sets the shell another way on the foot: where its apex and its opening face.
function turnShell(shell, look, apex, opening) {
  const apexWay = new THREE.Vector3(...apex).normalize();
  const mouthWay = new THREE.Vector3(...opening);
  mouthWay.addScaledVector(apexWay, -mouthWay.dot(apexWay)).normalize();
  const sideWay = new THREE.Vector3().crossVectors(apexWay, mouthWay);
  shell.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(sideWay, apexWay, mouthWay));
  shell.position.copy(MOUTH).addScaledVector(sideWay, -look.ring);
}

// The breathing tube: a short one on its head, and one that stands up out of
// the sand when the snail itself is under it.
function addSiphon(parts, colour) {
  const skin = parts.paint(colour);
  const short = new THREE.CylinderGeometry(0.014, 0.022, 0.2, 7);
  short.translate(0, 0.1, 0);
  parts.state.siphon = foodPart(parts.soft, short, skin, null, { at: [0, -0.06, 0.37], turn: [0.8, 0, 0] });
  const tall = new THREE.CylinderGeometry(0.016, 0.022, 0.34, 7);
  tall.translate(0, 0.17, 0);
  parts.state.snorkel = foodPart(parts.group, tall, skin, parts.outline, { at: [0, -0.24, 0.3] });
  parts.state.snorkel.visible = false;
}

function spikes(parts, size) {
  const horn = parts.paint(parts.look.fleck);
  for (const [first, step] of [[0.99, 0.045], [0.78, 0.055]]) {
    for (let index = 0; index < 5; index++) {
      const along = first - index * step;
      const base = parts.onCoil(along, 0.1, 1);
      const out = base.clone().setY(0).normalize();
      const spike = foodPart(parts.shell, new THREE.ConeGeometry(size * along * 0.45, size * along * 1.6, 5), horn, null);
      spike.position.copy(base).addScaledVector(out, size * along * 0.5);
      spike.quaternion.setFromUnitVectors(AXIS_UP, out);
    }
  }
}

// ---- what they do ----
const MEAT = new Set(['clam', 'crab', 'shrimp', 'fish', 'snail']);
const isMeat = (one) => MEAT.has(one.kind) || !!one.spec.fresh || one.spec.family === 'snail';
const emptyShells = [];
const MOST_SHELLS = 6;

const free = (one) => one.present && !one.held && !one.boxed && !one.dragged;

// Turns toward a place along whatever it is on, and glides there.
function glideTo(food, state, goal, speed, dt) {
  const crawler = food.crawler;
  const way = new THREE.Vector3().subVectors(goal, food.position).projectOnPlane(crawler.normal);
  if (way.lengthSq() > 0.01) crawler.heading.lerp(way.normalize(), ease(2.5, dt)).normalize();
  food.world.crawl(crawler, speed * dt, dt);
  food.position.copy(crawler.position);
  return speed;
}

// Its way of getting about: held still (feeding, buried, breathing), making for
// somewhere, or else wandering as any snail does.
function moveKind(food, state, dt, creep) {
  if (state.still) return 0;
  if (state.goal) return glideTo(food, state, state.goal, state.type.pace[state.eager ? 'hurry' : 'creep'], dt);
  const crawler = food.crawler;
  if (state.type.noGlass && crawler.on === 'glass' && food.position.y > food.world.floorHeight(food.position.x, food.position.z) + 1.4) {
    crawler.heading.lerp(new THREE.Vector3(0, -1, 0), ease(1.5, dt)).normalize();
  }
  return creep(food, state, dt);
}

// Knocked on its side it kicks and rocks, and often stays there until you move it.
function stayStuck(food, state, chance) {
  const moved = state.lastAt && state.lastAt.distanceTo(food.position) > 0.4;
  state.lastAt = (state.lastAt ?? new THREE.Vector3()).copy(food.position);
  if (moved) { state.roll = 0; state.stuckAt = undefined; return; }   // picked up and set down
  if (Math.abs(state.roll) < 0.1) { state.stuckAt = undefined; return; }
  state.stuckAt ??= Math.random() < chance ? state.roll : 0;
  if (!state.stuckAt) return;
  state.roll = state.stuckAt + (state.fear > 0 ? 0 : Math.sin(food.clock * 3) * 0.08);
  state.inner.rotation.z = state.roll;
}

// Dead meat it has smelt: it comes to it and eats at it, a little at a time.
function scavenge(food, state, dt, smell) {
  let target = state.meal;
  if (target && (!free(target) || target.alive)) target = state.meal = null;
  if (!target) {
    state.sniff = (state.sniff ?? 0) - dt;
    if (state.sniff > 0) return false;
    state.sniff = 1 + Math.random();
    let nearest = smell;
    for (const other of things.food) {
      if (other === food || other.alive || !free(other) || other.ignoreFor > 1e6 || !isMeat(other)) continue;
      const gap = other.position.distanceTo(food.position);
      if (gap < nearest) { nearest = gap; target = other; }
    }
    if (!target) return false;
    state.meal = target;
  }
  state.eager = true;
  if (target.position.distanceTo(food.position) > food.radius + target.radius * 0.5) { state.goal = target.position; return true; }
  state.still = true;
  target.nibbled = (target.nibbled ?? 0) + dt;
  state.chewed = (state.chewed ?? 0) + dt;
  if (state.chewed > 5) { state.chewed = 0; food.ate?.(`dead ${target.spec.name}`, 0.1); }
  target.body.scale.setScalar((target.spec.scale ?? 1) * Math.max(0.4, 1 - target.nibbled / 160));
  if (target.nibbled > 90) { things.removeFood(target); state.meal = null; }
  return true;
}

// The shell left behind: nothing wants it, and only a few are kept.
function leaveShell(prey) {
  prey.ignoreFor = 1e9;
  const life = tankLife;
  if (life.snails.includes(prey)) {                    // one of the tank's own
    life.snails = life.snails.filter((one) => one !== prey);
    prey.resident = false;
    things.makeRoom('food');
    things.food.push(prey);
  }
  emptyShells.push(prey);
  while (emptyShells.length > MOST_SHELLS) {
    const oldest = emptyShells.shift();
    if (oldest.present && !oldest.held) things.removeFood(oldest);
  }
}

// A snail that eats snails: waits until hungry, smells one out, clamps its foot
// over it and eats it out of its shell. { prey, smell, pin, eat, again }
function hunt(food, state, { all, dt }, like) {
  state.hungryIn ??= 15 + Math.random() * 45;
  state.hungryIn -= dt;
  let prey = state.prey;
  if (prey && (!free(prey) || (!prey.alive && !state.eating))) { prey = state.prey = null; state.eating = 0; }
  if (!prey) {
    if (state.hungryIn > 0) return false;
    let nearest = like.smell;
    for (const other of all) {
      if (other === food || !other.alive || !free(other) || !like.prey.includes(other.kind)) continue;
      if (all.some((rival) => rival !== food && rival.body.userData.state?.prey === other)) continue;
      const gap = other.position.distanceTo(food.position);
      if (gap < nearest) { nearest = gap; prey = other; }
    }
    if (!prey) { state.hungryIn = 4; return false; }
    state.prey = prey;
    state.eating = 0;
    state.chased = 0;
  }
  const theirs = prey.body.userData.state;
  const gap = prey.position.distanceTo(food.position);
  if (!state.eating) {
    state.chased += dt;
    if (state.chased > 90) { state.prey = null; state.hungryIn = 30; return false; }
    state.eager = gap < 2.5;
    state.goal = prey.position;
    // It smells the hunter close behind and makes off.
    if (theirs && prey.crawler && gap < 1.6 && theirs.flee <= 0 && Math.random() < dt * 0.25) {
      theirs.flee = 6;
      theirs.grazing = 0;
      const away = new THREE.Vector3().subVectors(prey.position, food.position).projectOnPlane(prey.crawler.normal);
      if (away.lengthSq() > 1e-4) prey.crawler.heading.copy(away.normalize());
    }
    if (gap > food.radius + prey.radius * 0.6) return true;
    state.eating = 0.001;
  }
  state.still = true;
  state.eating += dt;
  if (theirs) theirs.fear = Math.max(theirs.fear, 2);              // shut tight, to no avail
  if (state.eating > like.pin && prey.alive) prey.alive = false;
  if (!prey.alive) {
    const { meat } = prey.body.userData;
    if (meat) meat.scale.z = Math.max(0, 1 - (state.eating - like.pin) / like.eat);
  }
  if (state.eating > like.pin + like.eat) {
    food.ate?.(prey.spec.name, 1);
    leaveShell(prey);
    Object.assign(state, { prey: null, eating: 0, hungryIn: like.again });
  }
  return true;
}

// Lies under the sand with its tube out, when `wanted`.
function bury(food, state, dt, wanted) {
  const under = wanted && food.crawler.on === 'sand' && state.fear <= 0 && Math.abs(state.roll) < 0.05;
  state.under = (state.under ?? 0) + ((under ? 1 : 0) - (state.under ?? 0)) * ease(under ? 0.8 : 3, dt);
  if (under) state.still = true;
  state.inner.position.y -= state.under * state.type.depth;
  if (state.snorkel) {
    state.snorkel.visible = state.under > 0.5;
    state.snorkel.rotation.z = Math.sin(food.clock * 0.8) * 0.25;
    state.siphon.visible = !state.snorkel.visible;
  }
}

// Comes up the glass now and then for a mouthful of air.
function breathe(food, state, dt) {
  state.airIn ??= 30 + Math.random() * 60;
  state.airIn -= dt;
  const crawler = food.crawler;
  if (state.airIn > 0) {
    if (state.tube) state.tube.visible = false;
    // Having breathed, it makes its way down the glass again.
    if (!(state.downFor > 0) || crawler.on !== 'glass') return false;
    state.downFor -= dt;
    state.goal = new THREE.Vector3(food.position.x, 0, food.position.z);
    return true;
  }
  const top = TANK.height - 2.2;
  if (food.position.y > top) {
    state.gulping = (state.gulping ?? 0) + dt;
    state.still = true;
    if (state.tube) {
      state.tube.visible = true;
      state.tube.scale.y = clamp((TANK.height - food.position.y) / (food.spec.scale ?? 1), 0.3, 2.4);
    }
    if (state.gulping > 7) { state.gulping = 0; state.airIn = 90 + Math.random() * 90; state.downFor = 30 + Math.random() * 20; crawler.heading.set(0, -1, 0); }
    return true;
  }
  if (crawler.on === 'glass') state.goal = new THREE.Vector3(food.position.x, TANK.height, food.position.z);
  else {
    // To the nearest pane.
    const toSide = TANK.width / 2 - Math.abs(food.position.x);
    const toEnd = TANK.depth / 2 - Math.abs(food.position.z);
    state.goal = food.position.clone();
    if (toSide < toEnd) state.goal.x = Math.sign(food.position.x || 1) * TANK.width / 2;
    else state.goal.z = Math.sign(food.position.z || 1) * TANK.depth / 2;
  }
  state.eager = true;
  if (state.airIn < -240) state.airIn = 60;              // something is in the way: later
  return true;
}

function behaveKind(food, around) {
  const state = food.body.userData.state;
  const { type } = state;
  const { dt } = around;
  Object.assign(state, { still: false, goal: null, eager: false });
  if (!food.world.suitsFood(food.kind)) { state.fear = Math.max(state.fear, 1); return; }   // shut tight in the wrong water
  const busy = (type.hunts && hunt(food, state, around, type.hunts))
    || (type.scavenges && scavenge(food, state, dt, type.scavenges))
    || (type.breathes && breathe(food, state, dt));
  if (type.stuck) stayStuck(food, state, type.stuck);
  if (!type.buries) return;
  // It stays under unless after something; some also come out to graze.
  state.outFor = (state.outFor ?? 0) - dt;
  if (state.outFor < -type.buries.rest) state.outFor = type.buries.roam * (0.5 + Math.random());
  const dark = things.daylight.part.id !== 'day';
  bury(food, state, dt, !busy && state.outFor <= 0 && !(type.buries.nightOut && dark));
}

// ---- the kinds ----
const SEA = (temperature = [12, 30], salinity = [30, 38]) => ({ temperature, salinity });
const FRESH = (temperature, most = 5) => ({ temperature, salinity: [0, most] });
let nextOrder = 0;

function addSnail(kind, differences) {
  const { name, size, water, meal = 0.2, eaters = ['octopus', 'mantis'], ...rest } = differences;
  nextOrder += 1;
  FOOD_KINDS.snail.another(kind, {
    move: moveKind, behave: behaveKind, ...rest,
    // The middle of the model is 0.22 above its foot, and the body sits 0.12 up.
    spec: { name, order: 5 + nextOrder / 100, scale: size, radius: 0.34 * size, rest: 0.22 * size - 0.12, meal, eaters, water },
  });
}

addSnail('trochus', {
  name: 'trochus snail', size: 1.15, water: SEA([18, 30]), meal: 0.3,
  look: { turns: 5, growth: 1.55, ring: 0.16, tube: 0.135, high: 0.52, ridge: 0.035, shell: '#c4b49b', fleck: '#8c3f35', speckle: 9,
    bands: [[0.5, 0.012], [-0.3, 0.01]], band: '#7d4038', flesh: '#8f8a6a' },
  decorate: (parts) => turnShell(parts.shell, parts.look, [0.12, 0.85, -0.5], [0, -0.55, -0.83]),
});

addSnail('turbo', {
  name: 'turbo snail', size: 1.3, water: SEA([14, 28]), meal: 0.35, noGlass: true,
  look: { turns: 3.6, growth: 2.3, ring: 0.16, tube: 0.205, high: 0.34, ridge: 0.055, shell: '#56654a', fleck: '#c9c2a0', speckle: 11,
    bands: [[1.0, 0.012], [0.3, 0.012], [-0.4, 0.012]], band: '#34382a', lid: '#d8d2c0' },
  pace: { creep: 0.045, grazeChance: 0.8, graze: [4, 9] },
});

addSnail('astraea', {
  name: 'astraea snail', size: 1.05, water: SEA([18, 29]), meal: 0.25, stuck: 0.75,
  look: { turns: 4.5, growth: 1.65, ring: 0.165, tube: 0.13, high: 0.42, ridge: 0.04, shell: '#a9a07c', fleck: '#e3dcc0', speckle: 12,
    bands: [[0.4, 0.01]], band: '#6e6548' },
  decorate: (parts) => {
    turnShell(parts.shell, parts.look, [0.1, 0.9, -0.42], [0, -0.5, -0.86]);
    spikes(parts, 0.085);
  },
});

addSnail('cerith', {
  name: 'cerith snail', size: 0.85, water: SEA([18, 30]), meal: 0.14,
  look: { turns: 7, growth: 1.36, ring: 0.075, tube: 0.105, high: 0.68, ridge: 0.09, shell: '#7a6b5c', fleck: '#e9dfc9', speckle: 16,
    bands: [[0.3, 0.008]], band: '#3c3029' },
  decorate: (parts) => turnShell(parts.shell, parts.look, [0.15, 0.38, -0.92], [0, -0.92, -0.39]),
  pace: { creep: 0.065 },
});

addSnail('nassarius', {
  name: 'nassarius snail', size: 0.75, water: SEA([10, 30], [25, 38]), meal: 0.14,
  look: { turns: 4.5, growth: 1.6, ring: 0.095, tube: 0.135, high: 0.4, ridge: 0.06, shell: '#b8a888', fleck: '#5d4a38', speckle: 14,
    bands: [[0.6, 0.01], [-0.2, 0.01]], band: '#6a533c', flesh: '#c9c1ae' },
  decorate: (parts) => addSiphon(parts, '#c9c1ae'),
  pace: { hurry: 0.28, grazeChance: 0.2 },
  buries: { rest: 45, roam: 12 }, depth: 0.27, scavenges: 40,
});

addSnail('tulip', {
  name: 'tulip snail', size: 1.4, water: SEA([17, 30]), meal: 0.4, eaters: ['octopus'],
  look: { turns: 5.5, growth: 1.6, ring: 0.09, tube: 0.15, high: 0.58, ridge: 0.012, shell: '#c99a78', fleck: '#8b5a48', speckle: 8,
    bands: [[1.3, 0.006], [0.9, 0.006], [0.4, 0.006], [-0.1, 0.006], [-0.6, 0.006]], band: '#4a2a20', flesh: '#3f2c28', pale: '#6d5048' },
  decorate: (parts) => {
    turnShell(parts.shell, parts.look, [0.18, 0.45, -0.88], [0, -0.88, -0.47]);
    addSiphon(parts, '#6d5048');
  },
  pace: { creep: 0.075, hurry: 0.16, grazeChance: 0.3 },
  hunts: { prey: ['snail', 'trochus', 'turbo', 'astraea', 'cerith', 'nassarius'], smell: 14, pin: 20, eat: 40, again: 240 },
  scavenges: 8,
});

addSnail('assassin_snail', {
  name: 'assassin snail', size: 0.75, water: FRESH([20, 29], 10), meal: 0.14, eaters: ['crayfish'],
  look: { turns: 5, growth: 1.55, ring: 0.095, tube: 0.125, high: 0.45, ridge: 0.075, shell: '#dcae3d', fleck: '#f0d275', speckle: 6,
    bands: [[1.15, 0.045], [0.15, 0.05], [-0.75, 0.035]], band: '#3b2212', flesh: '#d6d0b8', pale: '#e8e3cd' },
  decorate: (parts) => {
    turnShell(parts.shell, parts.look, [0.2, 0.55, -0.81], [0, -0.82, -0.57]);
    addSiphon(parts, '#b9b298');
  },
  pace: { creep: 0.06, hurry: 0.14, grazeChance: 0.15 },
  buries: { rest: 50, roam: 14 }, depth: 0.3, scavenges: 12,
  hunts: { prey: ['ramshorn', 'trumpet_snail', 'nerite'], smell: 9, pin: 25, eat: 45, again: 200 },
});

addSnail('ramshorn', {
  name: 'ramshorn snail', size: 0.75, water: FRESH([10, 28]), meal: 0.14, eaters: ['crayfish'], breathes: true,
  look: { turns: 3.6, growth: 1.9, ring: 0.16, tube: 0.115, high: 0.02, ridge: 0.03, shell: '#74493a', fleck: '#b98a6c', speckle: 10,
    bands: [], flesh: '#8f3a33', pale: '#a9524a', inside: '#3d241d' },
  decorate: (parts) => {
    turnShell(parts.shell, parts.look, [-1, 0, 0], [0, -0.6, -0.8]);     // a disc, carried on edge
    for (const part of parts.state.operculum.children) part.visible = false;      // no lid
  },
});

addSnail('trumpet_snail', {
  name: 'trumpet snail', size: 0.85, water: FRESH([17, 32], 30), meal: 0.14, eaters: ['crayfish'],
  look: { turns: 8, growth: 1.3, ring: 0.052, tube: 0.092, high: 0.72, ridge: 0.05, shell: '#9b8560', fleck: '#6a2f20', speckle: 15,
    bands: [[0.2, 0.006]], band: '#5c3a26', flesh: '#8d8270' },
  decorate: (parts) => turnShell(parts.shell, parts.look, [0.1, 0.35, -0.93], [0, -0.93, -0.36]),
  buries: { rest: 40, roam: 15, nightOut: true }, depth: 0.34,
});

addSnail('mystery_snail', {
  name: 'mystery snail', size: 1.35, water: FRESH([17, 28]), meal: 0.35, eaters: ['crayfish'], breathes: true,
  look: { turns: 3.4, growth: 2.6, ring: 0.14, tube: 0.23, high: 0.22, ridge: 0.008, shell: '#d5a43a', fleck: '#eccb72', speckle: 5,
    bands: [[0.5, 0.008]], band: '#9c6f22', flesh: '#6f655a', pale: '#8b8072', lid: '#7a5a2e' },
  decorate: (parts) => {
    const tube = new THREE.CylinderGeometry(0.02, 0.03, 1, 7);
    tube.translate(0, 0.5, 0);
    parts.state.tube = foodPart(parts.soft, tube, parts.paint('#8b8072'), null, { at: [-0.07, -0.05, 0.3], turn: [1.45, 0, 0] });
    parts.state.tube.visible = false;
  },
  pace: { creep: 0.07, wander: 0.2 },
});

addSnail('nerite', {
  name: 'nerite snail', size: 0.75, water: FRESH([18, 29], 36), meal: 0.14, eaters: ['crayfish'], stuck: 0.3,
  look: { turns: 2.1, growth: 3.3, ring: 0.11, tube: 0.205, high: 0.09, ridge: 0.006, shell: '#c49c34', fleck: '#e5c460', speckle: 4,
    bands: [[1.55, 0.03], [1.05, 0.028], [0.55, 0.032], [0.05, 0.028], [-0.5, 0.025]], band: '#1c1610', flesh: '#5a524a', pale: '#8c8276' },
  pace: { creep: 0.045, grazeChance: 0.85, graze: [4, 9] },
});

// The periwinkle of snail.js keeps to the sea and the river mouth.
const plain = FOOD_KINDS.snail.snail;
const plainBehave = plain.behave;
plain.behave = (food, around) => {
  if (!food.world.suitsFood(food.kind)) food.body.userData.state.fear = Math.max(food.body.userData.state.fear, 1);
  plainBehave?.(food, around);
};

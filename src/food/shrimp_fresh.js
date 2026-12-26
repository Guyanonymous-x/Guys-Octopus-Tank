// Fresh-water shrimp (V2_FACTS_NEW.md, 1c). The same little animal as the grass
// shrimp (shrimp.js), in its own colours, with its own way of life: it grazes
// film off sand, rock and plants nearly all day, climbs about, gathers at dead
// things, and flicks away backwards only when something that eats it comes near.

// The colour forms and other species are the kinds seen at the shop page Guy
// named (V2_FACTS_NEW.md, 8); their colours and patterns are drawn from the
// shop names, and sizes and water from the facts there.
//
// body, fleck, legs, gut: colours; alpha below 1: it can be seen through.
// band: rings round the tail; everyRing: on every joint, and round the back;
// head: the colour of the front shell; nose: of the horn; mid: a clear middle
// (red rili); dots: a row of dots down each side; spots: blotches all over;
// stripe: a pale line down the back; fans: fan hands it catches bits with.
// busy: how much of the time it moves about.
const NEO = { temperature: [14, 30], salinity: [0, 5] };      // cherry and its colour forms
const BEE = { temperature: [17, 24], salinity: [0, 5] };
const SULAWESI = { temperature: [27, 30], salinity: [0, 5] };
const form = (name, body, fleck, legs, gut, extra = {}) => ({
  name, body, fleck, legs, gut, scale: 0.5, busy: 1, water: NEO, ...extra,
});
const bee = (name, body, fleck, legs, gut, extra = {}) => form(name, body, fleck, legs, gut, { scale: 0.46, busy: 0.9, water: BEE, ...extra });
const sulawesi = (name, body, fleck, legs, gut, extra = {}) => form(name, body, fleck, legs, gut, { scale: 0.3, busy: 0.7, water: SULAWESI, ...extra });
const FRESH_SHRIMP = {
  cherry_shrimp: form('cherry shrimp', '#c2352a', '#7c1d17', '#c9705c', '#5e1c14'),
  red_rili_shrimp: form('red rili shrimp', '#c2352a', '#7c1d17', '#d8c4bd', '#5e1c14', { mid: '#dfe4de' }),
  yellow_cherry_shrimp: form('yellow cherry shrimp', '#e8c92b', '#b8961c', '#ecd878', '#7a6014'),
  blue_velvet_shrimp: form('blue velvet shrimp', '#2449a8', '#12275e', '#5472b8', '#0e1a40'),
  green_emerald_shrimp: form('blue green emerald shrimp', '#1f8a7d', '#0f4f4a', '#5fa89c', '#0c3a36'),
  amano_shrimp: {
    name: 'Amano shrimp', body: '#b4c1ab', fleck: '#7b6750', legs: '#a9ad94', gut: '#54412c', dots: '#5a4332',
    alpha: 0.8, scale: 0.68, busy: 1.5, water: { temperature: [16, 27], salinity: [0, 5] },
  },
  ghost_shrimp: {
    name: 'ghost shrimp', body: '#dbe8e2', fleck: '#cfdcd6', legs: '#d5e2dc', gut: '#6f5338',
    alpha: 0.38, scale: 0.65, busy: 1, water: { temperature: [16, 29], salinity: [0, 8] },
  },
  crystal_red_shrimp: bee('crystal red shrimp', '#b5231e', '#7d1612', '#e6d9d1', '#5e1c14', { band: '#f2ede6', everyRing: true }),
  crystal_black_shrimp: bee('crystal black shrimp', '#1d1b1c', '#100f10', '#dedad2', '#3a3436', { band: '#f2ede6', everyRing: true }),
  blue_bolt_shrimp: bee('blue bolt shrimp', '#e9f0f3', '#c9dbe6', '#c7d9e4', '#5b7fa6', { head: '#4a86c4' }),
  super_tiger_shrimp: bee('super tiger shrimp', '#d7ddd2', '#b7c2b3', '#c5ccbc', '#4a4436', { band: '#24221f', everyRing: true, alpha: 0.8 }),
  black_galaxy_shrimp: bee('black galaxy pinto shrimp', '#201d22', '#100e12', '#3a3640', '#6b6470', { spots: '#f1eee8' }),
  tangerine_tiger_shrimp: form('tangerine tiger shrimp', '#e8792a', '#c25a17', '#eea462', '#7a3a10', { band: '#2b1b14', everyRing: true, water: { temperature: [20, 23], salinity: [0, 5] } }),
  green_babaulti_shrimp: form('green babaulti shrimp', '#3f8f3a', '#225c22', '#77ab6c', '#1f3d18', { water: BEE }),
  zebra_babaulti_shrimp: form('zebra babaulti shrimp', '#7d8a55', '#566134', '#a0a97e', '#3c3418', { band: '#dbe0b7', everyRing: true, water: BEE }),
  cardinal_shrimp: sulawesi('cardinal shrimp', '#8a1420', '#54080f', '#f3ece6', '#3b0308', { dots: '#f6f2ee', spots: '#f6f2ee' }),
  snow_zebra_shrimp: sulawesi('snow zebra shrimp', '#2a2730', '#17151b', '#e8e4de', '#4a4550', { band: '#f2efe9', everyRing: true }),
  yellow_nose_shrimp: sulawesi('yellow nose shrimp', '#3a2f3f', '#211a25', '#d9cfd4', '#5a4a5c', { nose: '#f0cc2f', dots: '#efe8ea' }),
  bamboo_shrimp: {
    name: 'bamboo shrimp', body: '#9a5b33', fleck: '#6c3a1c', legs: '#b7815a', gut: '#4a2712', stripe: '#e3c49c',
    fans: '#cfa47f', scale: 1.2, busy: 0.3, water: { temperature: [20, 25], salinity: [0, 5] },
  },
  vampire_shrimp: {
    name: 'vampire shrimp', body: '#5a6f8d', fleck: '#37465e', legs: '#71819a', gut: '#2b3142', stripe: '#8b9ab0',
    fans: '#8fa0bb', scale: 1.9, busy: 0.2, shy: true, eaters: [], water: { temperature: [23, 28], salinity: [0, 5] },
  },
};
const PLAIN = { body: '#c3d3c2', fleck: '#8f7757', legs: '#a9a78a', gut: '#6f5338' };

// Bits that change the colours of parts the grass shrimp is made of.
const carapaceOf = (group) => group.children.find((child) => child.geometry?.parameters?.radius === 0.135);
const hornOf = (group) => group.children.find((child) => child.geometry?.parameters?.radius === 0.035);

// A fan hand: thin bristles spreading from the tip of a front leg.
function fanHand(paint, color, side) {
  const hand = new THREE.Group();
  hand.position.set(side * 0.09, -0.03, 0.38);
  const bristle = paint(color);
  for (let index = 0; index < 7; index++) {
    const lean = (index - 3) * 0.24;
    foodPart(hand, new THREE.CylinderGeometry(0.011, 0.006, 0.2, 5), bristle, null,
      { at: [side * 0.03 + lean * 0.09, -0.03, 0.08], turn: [1.2, 0, -lean - side * 0.2] });
  }
  return hand;
}

function buildFreshShrimp(group, paint, outline, look) {
  const swap = Object.fromEntries(Object.entries(PLAIN).map(([part, color]) => [color, look[part]]));
  const painted = (color) => {
    const made = paint(swap[color] ?? color);
    if (look.alpha && (color === PLAIN.body || color === PLAIN.legs)) {
      made.uniforms.alpha.value = look.alpha;
      made.transparent = true;
      made.depthWrite = false;
    }
    return made;
  };
  const limbs = FOOD_KINDS.shrimp.build(group, painted, look.alpha || look.mid ? null : outline);
  const { joints } = group.userData.shrimp;
  const clear = (mesh, color, alpha) => {
    mesh.material = paint(color);
    mesh.material.uniforms.alpha.value = alpha;
    mesh.material.transparent = true;
    mesh.material.depthWrite = false;
  };
  if (look.mid) for (const joint of joints.slice(1, 4)) clear(joint.children[0], look.mid, 0.45);
  if (look.head) {
    const shell = carapaceOf(group);
    if (shell) shell.material = paint(look.head);
  }
  if (look.nose) {
    const horn = hornOf(group);
    if (horn) horn.material = paint(look.nose);
  }
  if (look.band) {
    const ring = paint(look.band);
    joints.forEach((joint, place) => {
      if (place % 2 && !look.everyRing) return;
      const thick = 0.115 - place * 0.012;          // the joint it goes round
      foodPart(joint, new THREE.TorusGeometry(look.everyRing ? thick * 0.95 : 0.098 - place * 0.011, look.everyRing ? 0.019 : 0.016, 6, 16),
        ring, null, { at: [0, 0, -0.05], size: [0.82, look.everyRing ? 1 : 0.98, 1] });
    });
    if (look.everyRing) {
      for (const [at, wide] of [[0.07, 0.123], [0.22, 0.131]]) foodPart(group, new THREE.TorusGeometry(wide, 0.019, 6, 18), ring, null, { at: [0, 0.02, at], size: [0.82, 0.96, 1] });
    }
  }
  if (look.dots) {
    const spot = paint(look.dots);
    for (const joint of joints) {
      for (const side of [-1, 1]) foodPart(joint, new THREE.SphereGeometry(0.014, 6, 5), spot, null, { at: [side * 0.082, 0, -0.05] });
    }
  }
  if (look.spots) {
    const spot = paint(look.spots);
    // Blotches sit on the sides of the front shell and the tail joints.
    for (const [side, up, along, wide] of [[1, 0.06, 0.1, 0.026], [-1, 0.03, 0.2, 0.022], [1, -0.01, 0.27, 0.018], [-1, 0.08, 0.09, 0.018]]) {
      foodPart(group, new THREE.SphereGeometry(wide, 6, 5), spot, null, { at: [side * 0.102, up, along] });
    }
    joints.forEach((joint, place) => {
      if (place % 2) return;
      foodPart(joint, new THREE.SphereGeometry(0.02 - place * 0.002, 6, 5), spot, null, { at: [(place % 4 ? 1 : -1) * 0.072, 0.03, -0.06] });
    });
  }
  if (look.stripe) {
    const line = paint(look.stripe);
    foodPart(group, new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), line, null, { at: [0, 0.146, 0.16], turn: [Math.PI / 2, 0, 0] });
    joints.forEach((joint, place) => {
      foodPart(joint, new THREE.CylinderGeometry(0.014, 0.014, 0.1, 5), line, null, { at: [0, 0.111 - place * 0.012, -0.05], turn: [Math.PI / 2, 0, 0] });
    });
  }
  if (look.fans) {
    const hands = [fanHand(paint, look.fans, -1), fanHand(paint, look.fans, 1)];
    for (const hand of hands) group.add(hand);
    group.userData.fans = hands;
  }
  return limbs;
}

// The nearest dead thing it could pick at, if any is close.
function deadNearby(food) {
  let best = null;
  for (const other of things.food) {
    if (other === food || other.alive || other.held || other.boxed || other.spec.family === 'snail') continue;
    const gap = flatGap(other.position, food.position);
    if (gap < 6 && (!best || gap < flatGap(best.position, food.position))) best = other;
  }
  return best;
}

function moveFreshShrimp(food, dt, threats, rest) {
  const look = food.spec.fresh;
  // A resident is told of no hunters, so it looks for itself.
  const hunters = food.resident ? food.threats(cast.members) : threats;
  const threat = food.nearestThreat(hunters);
  // A shy one keeps a wider berth.
  if (threat && threat.distance < threat.notices * (look.shy ? 1.2 : 0.8)) food.startle();
  if (food.fright > 0 || food.dodgeLeft > 0) {
    food.goal = null;
    food.move(dt, hunters, rest);                 // flicks off, as any shrimp does
    return;
  }
  food.pickFor = (food.pickFor ?? Math.random() * 4) - dt;
  if (food.pickFor <= 0 && !food.goal) {
    const dead = deadNearby(food);
    const goal = dead ? dead.position.clone() : food.position.clone();
    const spread = dead ? 0.7 : 5 * look.busy;
    goal.x = clamp(goal.x + (Math.random() - 0.5) * spread, -TANK.width / 2 + 0.6, TANK.width / 2 - 0.6);
    goal.z = clamp(goal.z + (Math.random() - 0.5) * spread, -TANK.depth / 2 + 0.6, TANK.depth / 2 - 0.6);
    food.goal = goal;
    food.goalFor = 8;
  }
  let speed = 0;
  if (food.goal) {
    food.goalFor -= dt;
    const wayX = food.goal.x - food.position.x;
    const wayZ = food.goal.z - food.position.z;
    if (Math.hypot(wayX, wayZ) < 0.2 || food.goalFor <= 0) {
      food.goal = null;
      food.pickFor = (1.5 + Math.random() * 5) / look.busy;
    } else {
      food.heading = Math.atan2(wayX, wayZ);
      speed = 0.3 * look.busy;
    }
  }
  // A fan shrimp stands still facing the flow (from the left of the tank).
  if (look.fans && !food.goal) food.heading = -Math.PI / 2;
  food.speed += (speed - food.speed) * ease(6, dt);
  food.position.x += Math.sin(food.heading) * food.speed * dt;
  food.position.z += Math.cos(food.heading) * food.speed * dt;
  food.position.y += (rest - food.position.y) * ease(8, dt);
  const turn = Math.atan2(Math.sin(food.heading - food.group.rotation.y), Math.cos(food.heading - food.group.rotation.y));
  food.group.rotation.y += turn * ease(5, dt);
}

function liveFreshShrimp(food, dt) {
  FOOD_KINDS.shrimp.animate(food, dt);
  // Standing, its front legs pick at whatever is under it, hand to mouth.
  if (!food.alive || food.held || food.boxed || food.dragged || food.fright > 0 || food.speed > 0.1) return;
  food.pickClock = (food.pickClock ?? 0) + dt;
  const { legs } = food.body.userData.shrimp;
  // Or holds its fans open and sweeps them to its mouth, one and then the other.
  const fans = food.body.userData.fans;
  if (fans) {
    fans.forEach((hand, place) => {
      const sweep = Math.max(0, Math.sin(food.pickClock * 2.4 + place * Math.PI));
      hand.rotation.x = -0.9 * sweep;
      hand.scale.setScalar(1 - 0.45 * sweep);
    });
    return;
  }
  for (let index = 0; index < 4; index++) {
    legs[index].part.rotation.x = -0.25 + Math.sin(food.pickClock * 9 + index * 1.7) * 0.4;
  }
}

Object.entries(FRESH_SHRIMP).forEach(([kind, look], place) => {
  registerFood(kind, {
    name: look.name, order: 2 + (place + 1) / 100, radius: 0.42 * look.scale / 0.85, rest: 0.2 * look.scale / 0.85,
    meal: 0.12, walk: 0.5, flee: 2.4, eatSeconds: 3, biteSeconds: 1, scale: look.scale, darts: true,
    water: look.water, eaters: look.eaters ?? ['crayfish'], fresh: look,
    dead: (food) => FOOD_KINDS.shrimp.dead(food),
    move: moveFreshShrimp,
    animate: liveFreshShrimp,
    build: (group, paint, outline) => buildFreshShrimp(group, paint, outline, look),
  });
});

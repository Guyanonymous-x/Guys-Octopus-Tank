// More sea shrimp (V2_FACTS_NEW.md, section 3). Each is the grass shrimp
// (shrimp.js) in its own colours and size, with what marks it out:
//   peppermint   see-through pink with red lines down its length; potters
//   skunk        amber with a red back and a white stripe, long white feelers;
//                small fish come to it and hold still while it picks them clean
//   pistol       one huge claw; digs a burrow in the sand, keeps by it, dives
//                in when something comes near and snaps its claw
//   spot prawn   big, red-brown with white bars and two white spots; lives in
//                cool water and picks over the bottom, mostly at night
// They have no goby to share a burrow with (none in the app yet), so the pistol
// shrimp keeps its burrow alone.
// What each will eat of the dropped-in foods is `diet` (drop_ins.js).

// Where a mark sits on the front shell or on tail joint `place`: `round` is the
// angle from the middle of the back down towards the flank.
const onCarapace = (round, along) => [Math.sin(round) * 0.108, 0.02 + Math.cos(round) * 0.128, along];
const onJoint = (round, place) => {
  const thick = 0.115 - place * 0.012;
  return [Math.sin(round) * thick * 0.78, Math.cos(round) * thick * 0.95, -0.05];
};

// A line down the whole length, on the front shell and every tail joint.
function shrimpLine(group, joints, paint, color, round, wide) {
  const made = paint(color);
  foodPart(group, new THREE.CylinderGeometry(wide, wide, 0.34, 6), made, null, { at: onCarapace(round, 0.17), turn: [Math.PI / 2, 0, 0] });
  joints.forEach((joint, place) => {
    const thin = wide * (1 - place * 0.08);
    foodPart(joint, new THREE.CylinderGeometry(thin, thin, 0.11, 5), made, null, { at: onJoint(round, place), turn: [Math.PI / 2, 0, 0] });
  });
}

// A round mark lying flat on a flank (the spot prawn's white spots).
function shrimpSpot(joint, paint, color, at, radius) {
  foodPart(joint, new THREE.SphereGeometry(radius, 10, 8), paint(color), null, { at, size: [0.55, 1, 1] });
}

// The pistol shrimp's big claw, held out in front on the right.
function bigClaw(group, paint, outline) {
  const claw = new THREE.Group();
  claw.position.set(0.07, -0.05, 0.3);
  const shell = paint('#b7884f');
  foodPart(claw, new THREE.CylinderGeometry(0.028, 0.038, 0.2, 8), shell, outline, { at: [0.045, -0.01, 0.07], turn: [1.3, 0, -0.45] });
  foodPart(claw, new THREE.SphereGeometry(0.085, 12, 10), shell, outline, { at: [0.1, -0.015, 0.23], size: [0.75, 0.85, 1.55] });
  foodPart(claw, new THREE.ConeGeometry(0.036, 0.16, 7), shell, outline, { at: [0.1, -0.055, 0.4], turn: [Math.PI / 2, 0, 0] });
  const finger = new THREE.Group();
  finger.position.set(0.1, 0.025, 0.31);
  foodPart(finger, new THREE.ConeGeometry(0.033, 0.14, 7), paint('#6a4326'), outline, { at: [0, 0.012, 0.075], turn: [Math.PI / 2, 0, 0] });
  claw.add(finger);
  group.add(claw);
  group.userData.pistol = { claw, finger };
}

const SEA_SHRIMP = {
  peppermint_shrimp: {
    name: 'peppermint shrimp', scale: 0.68, body: '#e7cdc0', fleck: '#cf6a58', legs: '#d9a99b', gut: '#8d3528', alpha: 0.72,
    temperature: [16, 30], diet: ['flakes', 'spinach', 'zucchini'], walk: 0.45,
    decorate({ group, joints, paint }) {
      shrimpLine(group, joints, paint, '#b4271f', 0, 0.013);
      for (const round of [-1.15, 1.15]) shrimpLine(group, joints, paint, '#c13a2c', round, 0.012);
    },
  },
  skunk_cleaner_shrimp: {
    name: 'skunk cleaner shrimp', scale: 0.72, body: '#dc9b3f', fleck: '#e2b35d', legs: '#e8d9b8', gut: '#7a4a1c',
    temperature: [17, 30], diet: ['flakes', 'spinach', 'zucchini'], walk: 0.3,
    decorate({ group, joints, paint }) {
      for (const round of [-0.55, 0.55]) shrimpLine(group, joints, paint, '#c2231b', round, 0.028);
      shrimpLine(group, joints, paint, '#fdfaf2', 0, 0.019);
      // Long white feelers, the sign it holds out to fish.
      group.userData.whips = [-1, 1].map((side) => {
        const whip = new THREE.Group();
        whip.position.set(side * 0.05, 0.07, 0.42);
        const way = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.14, 0.22, 0.24),
          new THREE.Vector3(side * 0.36, 0.3, 0.36), new THREE.Vector3(side * 0.62, 0.24, 0.3)];
        foodPart(whip, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(way), 24, 0.009, 4), paint('#ffffff'), null);
        group.add(whip);
        return { part: whip, side };
      });
    },
  },
  pistol_shrimp: {
    name: 'pistol shrimp', scale: 0.56, body: '#c99c62', fleck: '#7c5a35', legs: '#cfae7e', gut: '#4c3018',
    temperature: [16, 30], diet: ['flakes'], walk: 0.3,
    decorate({ group, paint, outline }) { bigClaw(group, paint, outline); },
  },
  spot_prawn: {
    name: 'spot prawn', scale: 2, body: '#b2533a', fleck: '#e2a183', legs: '#c87a5c', gut: '#5a1f14',
    temperature: [4, 19], diet: ['flakes'], walk: 0.55, meal: 0.45,
    decorate({ group, joints, paint }) {
      // White bars along the front shell, and a white spot near each end of the tail.
      for (const side of [-1, 1]) {
        for (const [round, long] of [[0.95, 0.26], [1.45, 0.2]]) {
          foodPart(group, new THREE.CylinderGeometry(0.009, 0.009, long, 5), paint('#f7efe6'), null,
            { at: onCarapace(side * round, 0.17), turn: [Math.PI / 2, 0, 0] });
        }
        shrimpSpot(joints[0], paint, '#fbf6ee', onJoint(side * 1.35, 0), 0.024);
        shrimpSpot(joints[4], paint, '#fbf6ee', onJoint(side * 1.35, 4), 0.019);
      }
    },
  },
};

const SEA_PLAIN = { body: '#c3d3c2', fleck: '#8f7757', legs: '#a9a78a', gut: '#6f5338' };

function buildSeaShrimp(group, paint, outline, look) {
  const swap = Object.fromEntries(Object.entries(SEA_PLAIN).map(([part, color]) => [color, look[part]]));
  const painted = (color) => {
    const made = paint(swap[color] ?? color);
    if (look.alpha && (color === SEA_PLAIN.body || color === SEA_PLAIN.legs)) {
      made.uniforms.alpha.value = look.alpha;
      made.transparent = true;
      made.depthWrite = false;
    }
    return made;
  };
  const limbs = FOOD_KINDS.shrimp.build(group, painted, look.alpha ? null : outline);
  const { joints } = group.userData.shrimp;
  look.decorate?.({ group, joints, paint, outline });
  return limbs;
}

// ---- the pistol shrimp's burrow ----
// A low ring of heaped sand with a dark way in, where the shrimp first settled.
function makeBurrow(food) {
  const at = food.position.clone();
  at.y = food.world.floorHeight(at.x, at.z);
  const burrow = new THREE.Group();
  const sand = makeFlatMaterial('#b39a6c', { speckle: 9, caustics: 0.4 });
  for (let index = 0; index < 9; index++) {
    const angle = index / 9 * TAU;
    const lump = foodPart(burrow, new THREE.SphereGeometry(0.11, 10, 8), sand, null,
      { at: [Math.sin(angle) * 0.25, 0.015, Math.cos(angle) * 0.25], size: [1.15, 0.55, 1.15] });
    lump.rotation.y = index * 1.7;
  }
  foodPart(burrow, new THREE.CircleGeometry(0.19, 18), makeFlatMaterial('#241a10'), null, { at: [0, 0.02, 0], turn: [-Math.PI / 2, 0, 0] });
  burrow.position.copy(at);
  food.group.parent?.add(burrow);
  food.burrow = { group: burrow, at, digIn: 4 + Math.random() * 8 };
}

function dropBurrow(food) {
  if (!food.burrow) return;
  food.burrow.group.removeFromParent();
  food.burrow.group.traverse((part) => part.geometry?.dispose());
  food.burrow = null;
}

const plainDispose = Food.prototype.dispose;
Food.prototype.dispose = function () {
  dropBurrow(this);
  plainDispose.call(this);
};

// Out of the burrow it potters and digs; danger sends it home, and there it sinks
// into the hole with only its claw and feelers showing, and snaps.
function movePistol(food, dt, threats, rest) {
  if (food.burrow && food.fright <= 0 && flatGap(food.burrow.at, food.position) > 8) dropBurrow(food);
  if (!food.burrow) {
    const { world, position } = food;
    if (world.surfaceHeight(position.x, position.z) - world.floorHeight(position.x, position.z) > 0.1) {
      food.move(dt, threats, rest);               // on a rock: walk on until there is sand
      return;
    }
    makeBurrow(food);
  }
  const home = food.burrow.at;
  const threat = food.nearestThreat(threats);
  if (threat && threat.distance < threat.notices) food.startle();
  const afraid = food.fright > 0;
  const gap = Math.hypot(home.x - food.position.x, home.z - food.position.z);
  food.digFor = (food.digFor ?? 0) - dt;
  food.burrow.digIn -= dt;
  if (food.burrow.digIn <= 0 && !afraid) {
    food.burrow.digIn = 9 + Math.random() * 14;
    food.digFor = 2.5;
  }
  let speed = 0;
  if (afraid && gap > 0.15) {
    food.heading = Math.atan2(home.x - food.position.x, home.z - food.position.z);
    speed = food.spec.flee * 0.6;
  } else if (!afraid && food.digFor <= 0 && !food.seeking) {
    // Never far from home, and back to it often.
    food.wanderFor -= dt;
    if (food.wanderFor <= 0) {
      food.wanderFor = 1 + Math.random() * 3;
      const away = gap > 2 || Math.random() < 0.45;
      food.heading = away ? Math.atan2(home.x - food.position.x, home.z - food.position.z) + (Math.random() - 0.5) * 0.7 : Math.random() * TAU;
      food.idle = Math.random() < 0.5;
    }
    speed = food.idle ? 0 : food.spec.walk * 0.6;
  } else if (food.seeking && !afraid) {
    speed = food.idle ? 0 : food.spec.walk * 0.6;
  }
  food.speed += (speed - food.speed) * ease(8, dt);
  food.position.x = clamp(food.position.x + Math.sin(food.heading) * food.speed * dt, -TANK.width / 2 + 1, TANK.width / 2 - 1);
  food.position.z = clamp(food.position.z + Math.cos(food.heading) * food.speed * dt, -TANK.depth / 2 + 1, TANK.depth / 2 - 1);
  // Home and frightened: down into the hole.
  const sunk = afraid && gap <= 0.3;
  food.position.y += (rest - (sunk ? 0.14 : 0) - food.position.y) * ease(6, dt);
  const face = sunk && threat ? Math.atan2(threat.awayX, threat.awayZ) : food.heading;
  food.group.rotation.y += Math.atan2(Math.sin(face - food.group.rotation.y), Math.cos(face - food.group.rotation.y)) * ease(8, dt);
  // A sharp snap of the big claw: a little burst of water and bubbles.
  food.snapIn = Math.max(0, (food.snapIn ?? 0) - dt);
  if (threat && threat.distance < threat.notices * 0.8 && food.snapIn <= 0) {
    food.snapIn = 2 + Math.random() * 3;
    food.snapping = 0.28;
    const toward = new THREE.Vector3(-threat.awayX, 0.1, -threat.awayZ).normalize();
    things.puffs.emit(food.position.clone().addScaledVector(toward, 0.35), toward, 5);
  }
  if (food.digFor > 0 && Math.random() < dt * 2.2) {
    const way = new THREE.Vector3(Math.sin(food.heading), 0.55, Math.cos(food.heading));
    things.puffs.emit(food.position.clone().add(new THREE.Vector3(0, -0.05, 0)), way, 3);
  }
}

// The spot prawn keeps near the bottom; by night it is busy, by day it mostly rests.
function movePrawn(food, dt, threats, rest) {
  const day = things.daylight.part.id;
  const busy = day === 'night' || day === 'dusk' ? 1 : 0.35;
  // Its own stops and turns, set just before the plain walking would choose.
  if (food.fright <= 0 && food.dodgeLeft <= 0 && !food.seeking && food.wanderFor <= dt) {
    food.wanderFor = 3 + Math.random() * 6;
    food.heading = Math.random() * TAU;
    food.idle = Math.random() > 0.6 * busy;
  }
  food.move(dt, threats, rest);
}

function liveSeaShrimp(food, dt) {
  FOOD_KINDS.shrimp.animate(food, dt);
  const { userData } = food.body;
  const clock = food.clock;
  const still = food.alive && !food.held && !food.boxed && !food.dragged && food.fright <= 0 && food.speed < 0.1;
  if (userData.whips) {
    // Waving, wider and quicker while a fish waits or it is cleaning.
    const sign = food.cleaning ? 2.2 : 1;
    for (const { part, side } of userData.whips) {
      part.rotation.set(Math.sin(clock * 2.6 * sign + side) * 0.22 * sign, side * Math.sin(clock * 1.9 * sign) * 0.18, 0);
    }
    if (still && food.cleaning) {
      const { legs } = userData.shrimp;
      for (let index = 0; index < 4; index++) legs[index].part.rotation.x = -0.6 + Math.sin(clock * 15 + index * 1.7) * 0.5;
    }
  }
  if (userData.pistol) {
    food.snapping = Math.max(0, (food.snapping ?? 0) - dt);
    userData.pistol.finger.rotation.x = food.alive ? (food.snapping > 0 ? 0 : -0.55) : -0.2;
    userData.pistol.claw.rotation.y = food.alive && still ? Math.sin(clock * 0.9) * 0.12 : 0;
  }
}

// ---- the cleaning station ----
// Now and then a small fish comes to a skunk cleaner and hangs still just above
// it while it picks over its skin; then it goes its way.
const CLEAN_SECONDS = 10;

function stopCleaning(shrimp, wait) {
  const fish = shrimp.client;
  if (fish) Object.assign(fish, { cleanedBy: null, idle: false, wanderFor: 0 });
  Object.assign(shrimp, { client: null, cleaning: false, cleanWait: wait, cleanFor: 0, waited: 0 });
}

function cleaningStations(all, dt) {
  const able = (one) => one.alive && one.present && !one.held && !one.boxed && !one.dragged && one.fright <= 0;
  for (const shrimp of all) {
    if (shrimp.kind !== 'skunk_cleaner_shrimp') continue;
    shrimp.cleanWait = (shrimp.cleanWait ?? 6 + Math.random() * 8) - dt;
    if (shrimp.client && !(able(shrimp) && able(shrimp.client))) stopCleaning(shrimp, 15);
    if (!shrimp.client) {
      if (shrimp.cleanWait > 0 || !able(shrimp)) continue;
      const fish = all.filter((one) => one.kind === 'fish' && able(one) && !one.cleanedBy && one.position.distanceTo(shrimp.position) < 10)
        .sort((first, second) => first.position.distanceTo(shrimp.position) - second.position.distanceTo(shrimp.position))[0];
      if (!fish) { shrimp.cleanWait = 5; continue; }
      Object.assign(shrimp, { client: fish, cleanFor: 0, waited: 0 });
      fish.cleanedBy = shrimp;
    }
    const fish = shrimp.client;
    const height = shrimp.position.y + 0.5;
    const gap = flatGap(shrimp.position, fish.position);
    fish.idle = gap < 0.3;
    fish.wanderFor = 1;
    if (gap > 0.1) fish.heading = Math.atan2(shrimp.position.x - fish.position.x, shrimp.position.z - fish.position.z);
    // Its own swimming has just moved it: go from where it was before the step.
    if (gap < 3) fish.position.y = fish.lastPosition.y + clamp(height - fish.lastPosition.y, -1.4 * dt, 1.4 * dt);
    shrimp.waited += dt;
    shrimp.cleaning = gap < 0.6 && Math.abs(fish.position.y - height) < 0.45;
    if (shrimp.cleaning) {
      shrimp.cleanFor += dt;
      Object.assign(shrimp, { idle: true, wanderFor: 1 });
    }
    if (shrimp.cleanFor > CLEAN_SECONDS || shrimp.waited > 45) stopCleaning(shrimp, 25 + Math.random() * 35);
  }
}

const updateBeforeCleaning = TankLife.prototype.update;
TankLife.prototype.update = function (dt, movers) {
  updateBeforeCleaning.call(this, dt, movers);
  cleaningStations(things.food, dt);
};

Object.entries(SEA_SHRIMP).forEach(([kind, look], place) => {
  registerFood(kind, {
    name: look.name, order: 2.5 + place / 10,
    radius: 0.42 * look.scale / 0.85, rest: 0.2 * look.scale / 0.85, scale: look.scale,
    meal: look.meal ?? 0.22, walk: look.walk, flee: kind === 'spot_prawn' ? 2.2 : 2.4, eatSeconds: 4, biteSeconds: 1.2,
    darts: true, diet: look.diet,
    // The hunters eat them as they do the grass shrimp; a big prawn is the octopus's alone.
    eaters: kind === 'spot_prawn' ? ['octopus'] : ['octopus', 'cuttlefish', 'squid', 'mantis'],
    water: { salinity: [28, 38], temperature: look.temperature },
    dead: (food) => FOOD_KINDS.shrimp.dead(food),
    move: kind === 'pistol_shrimp' ? movePistol : kind === 'spot_prawn' ? movePrawn : undefined,
    animate: liveSeaShrimp,
    build: (group, paint, outline) => buildSeaShrimp(group, paint, outline, look),
  });
});

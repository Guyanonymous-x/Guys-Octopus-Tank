// The snail: a coiled shell on a creeping foot (V2_RESEARCH.md, section 8).
// It glides over sand, up rocks and up the glass, stops to rasp at the algae,
// pulls into its shell and shuts its lid when something comes near, and rolls
// back onto its foot if it lands on its side. 31_life.js tells it what is near
// (userData.state.fear).
//
// More kinds of snail are added with registerSnail(kind, differences), at the
// foot of this file, or from a file of their own named snail_<something>.js with
// FOOD_KINDS.snail.another(kind, differences). `differences` names only what is
// not like the common snail:
//   spec      anything a food's file can say: name, meal, eaters, words, ...
//             (also scale, to make it bigger or smaller)
//   look      the shell's shape and colours, the body's colours (SNAIL_LOOK)
//   pace      how fast, how long between rests, how much it wanders (SNAIL_PACE)
//   decorate  (parts) => more on the finished snail: spines, a breathing tube
//   move      (food, state, dt, creep) => speed: its own way of getting about
//             while it is out on a surface; creep(food, state, dt) is the usual
//   behave    (food, { all, animals, dt }) => whatever else it does, every step:
//             31_life.js calls it for each live snail that nothing holds, with
//             all the food and animals in the tank
// Everything else in the tank knows a snail by spec.family === 'snail'.

const SNAIL_LOOK = {
  turns: 3.2,          // whorls
  growth: 2.1,         // how much wider each whorl is than the one before
  ring: 0.145,         // at the mouth: how far out the middle of the last whorl is
  tube: 0.17,          // and how thick it is
  high: 0.33,          // how far the apex stands above the last whorl
  ridge: 0.022,        // growth lines
  shell: '#8a6845', fleck: '#dcc08e', speckle: 13,
  bands: [[1.45, 0.011], [0.55, 0.007], [-0.15, 0.007]],     // [where round the whorl, how wide]
  band: '#4b2f1d', inside: '#4a3426', lid: '#6e4124',
  flesh: '#b7987c', pale: '#d8bf9f', eye: '#1a1210',
};

const SNAIL_PACE = {
  creep: 0.055,        // units a second (real snails creep 1 to 10 mm a second)
  hurry: 0.1,          // getting away from a starfish
  sink: 1.1,
  wander: 0.09,        // how sharply it curves as it goes (radians a second, at most half this either way)
  crawl: [8, 18],      // seconds on one line of travel: least, and how much more
  grazeChance: 0.6,
  graze: [2, 6],       // seconds stopped to rasp
};

const SNAIL_SPEC = {
  order: 5, radius: 0.34, rest: 0.1, meal: 0.22, walk: 0, flee: 0, eatSeconds: 8,
  crawls: true,
  eaters: ['octopus', 'mantis'],       // the others have neither the jaws nor the club
  meals: { live: ['gather', 'pull', 'gape', 'scoop', 'discard'], dead: ['gather', 'scoop', 'discard'] },
  workedInFront: true,
  discardWords: 'Dropping the empty snail shell',
  words: {
    gather: 'Gathering the snail in its arms',
    pull: 'Trying to pull the snail out by its foot',
    drill: 'The snail holds fast behind its lid, so it drills a tiny hole in the shell',
    gape: 'The snail lets go and comes out of its shell',
    scoop: 'Picking the snail out of its shell and eating it',
  },
  dead: (food) => food.open(),         // its body hangs out
  setGap(food, gap) {
    if (food.holder?.kind === 'mantis' && gap > 0) breakSnail(food);
    else food.body.userData.state.pulled = gap;
  },
};

// The coil at `along` (0 the apex, 1 the mouth): angle, how far out its middle
// is, how thick the whorl is, and how high it sits.
const snailCoil = (look, along) => {
  const size = look.growth ** ((along - 1) * look.turns);
  return { turn: (along - 1) * look.turns * TAU, ring: look.ring * size, tube: look.tube * size, high: look.high * (1 - size) };
};

const snailOnCoil = (look, along, angle, swell = 1) => {
  const { turn, ring, tube, high } = snailCoil(look, along);
  const out = ring + Math.cos(angle) * tube * swell;
  return new THREE.Vector3(Math.cos(turn) * out, high + Math.sin(angle) * tube * swell, Math.sin(turn) * out);
};

function snailShellShape(look) {
  const steps = Math.round(look.turns * 30);
  const spokes = 18;
  const positions = [];
  const normals = [];
  const indices = [];
  for (let step = 0; step <= steps; step++) {
    const along = step / steps;
    const { turn } = snailCoil(look, along);
    const ridge = 1 + look.ridge * Math.max(0, Math.sin(step * 1.9)) ** 3;
    for (let spoke = 0; spoke <= spokes; spoke++) {
      const angle = spoke / spokes * TAU;
      const point = snailOnCoil(look, along, angle, ridge);
      positions.push(point.x, point.y, point.z);
      normals.push(Math.cos(turn) * Math.cos(angle), Math.sin(angle), Math.sin(turn) * Math.cos(angle));
    }
  }
  for (let step = 0; step < steps; step++) {
    for (let spoke = 0; spoke < spokes; spoke++) {
      const here = step * (spokes + 1) + spoke;
      const next = here + spokes + 1;
      indices.push(here, here + 1, next, here + 1, next + 1, next);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  shape.setIndex(indices);
  return shape;
}

function buildSnail(group, paint, outline, type) {
  const look = type.look;
  group.position.y = 0.12;               // its own middle is that of the shell
  const inner = new THREE.Group();       // built from the ground up
  inner.position.y = -0.22;
  group.add(inner);
  const flesh = paint(look.flesh);
  const pale = paint(look.pale);
  const horn = paint(look.lid);
  const dark = paint(look.eye);
  const shellPaint = paint(look.shell);
  shellPaint.side = THREE.DoubleSide;
  shellPaint.uniforms.speckle.value = look.speckle;
  shellPaint.uniforms.accent.value.copy(paint(look.fleck).uniforms.color.value);
  const band = paint(look.band);
  const inside = paint(look.inside);

  // The soft body, drawn about the mouth of the shell so that it can pull in.
  const mouth = new THREE.Vector3(0, 0.19, 0.04);        // low: the shell sits down over the foot
  const soft = new THREE.Group();
  soft.position.copy(mouth);
  inner.add(soft);
  const at = (x, y, z) => [x, y - mouth.y, z - mouth.z];   // from ground co-ordinates
  const foot = foodPart(soft, new THREE.SphereGeometry(0.1, 16, 10), flesh, outline, { at: at(0, 0.042, 0.04), size: [1.3, 0.42, 3.2] });
  foodPart(soft, new THREE.SphereGeometry(0.095, 12, 10), flesh, null, { at: at(0, 0.11, 0.02), size: [1, 1.2, 1.15] });
  foodPart(soft, new THREE.SphereGeometry(0.072, 12, 10), pale, outline, { at: at(0, 0.085, 0.33), size: [1.1, 0.85, 1.1] });
  foodPart(soft, new THREE.CylinderGeometry(0.038, 0.03, 0.06, 8), pale, null, { at: at(0, 0.048, 0.39), turn: [0.9, 0, 0] });
  const feelerShape = new THREE.ConeGeometry(0.02, 0.2, 7);
  feelerShape.translate(0, 0.1, 0);
  const feelers = [-1, 1].map((side) => {
    const feeler = new THREE.Group();
    feeler.position.set(...at(side * 0.045, 0.11, 0.37));
    foodPart(feeler, feelerShape.clone(), flesh, null);
    soft.add(feeler);
    foodPart(soft, new THREE.SphereGeometry(0.018, 8, 6), dark, null, { at: at(side * 0.068, 0.115, 0.365) });
    return { part: feeler, side };
  });

  // The shell: apex up and back, the mouth facing down on to the foot.
  const shell = new THREE.Group();
  const apexWay = new THREE.Vector3(0.3, 0.6, -0.74).normalize();
  const mouthWay = new THREE.Vector3(0, -0.78, -0.62);
  mouthWay.addScaledVector(apexWay, -mouthWay.dot(apexWay)).normalize();
  const sideWay = new THREE.Vector3().crossVectors(apexWay, mouthWay);
  shell.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(sideWay, apexWay, mouthWay));
  shell.position.copy(mouth).addScaledVector(sideWay, -look.ring);
  inner.add(shell);
  foodPart(shell, snailShellShape(look), shellPaint, outline);
  for (const [angle, wide] of look.bands) {
    const points = [];
    for (let step = 8; step <= 80; step++) points.push(snailOnCoil(look, step / 80, angle, 1.03));
    foodPart(shell, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 120, wide, 5), band, null);
  }
  foodPart(shell, new THREE.CircleGeometry(look.tube * 0.96, 20), inside, null, { at: [look.ring, 0, -0.004] });
  foodPart(shell, new THREE.TorusGeometry(look.tube * 0.985, 0.014, 6, 24), pale, null, { at: [look.ring, 0, 0] });
  const tip = snailOnCoil(look, 0.04, 0);
  foodPart(shell, new THREE.SphereGeometry(0.02, 8, 6), band, null, { at: [tip.x, tip.y, tip.z] });
  const hole = foodPart(shell, new THREE.CircleGeometry(0.045, 12), dark, null,
    { at: snailOnCoil(look, 0.86, Math.PI / 2, 1.06).toArray(), turn: [-Math.PI / 2, 0, 0] });
  hole.visible = false;                  // until it is drilled

  // The operculum: a horny lid on the back of the foot, which shuts the mouth.
  const lidSpot = new THREE.Group();
  const operculum = foodPart(lidSpot, new THREE.CylinderGeometry(look.tube * 0.82, look.tube * 0.82, 0.022, 18), horn, outline);
  foodPart(operculum, new THREE.TorusGeometry(look.tube * 0.39, 0.008, 5, 16), band, null, { at: [0, 0.012, 0], turn: [Math.PI / 2, 0, 0] });
  inner.add(lidSpot);
  const shut = { at: mouth.clone().addScaledVector(mouthWay, 0.012), turn: new THREE.Quaternion().setFromUnitVectors(AXIS_UP, mouthWay) };
  const open = { at: new THREE.Vector3(0, 0.092, -0.17), turn: new THREE.Quaternion() };

  // Pieces of a smashed shell, shown only once a mantis shrimp has broken it.
  const shards = new THREE.Group();
  shards.position.copy(shell.position);
  inner.add(shards);
  const pieces = [0, 1, 2, 3, 4].map((index) => {
    const piece = new THREE.Group();
    piece.position.set(Math.cos(index * 2.4) * 0.13, Math.sin(index * 1.7) * 0.07 - 0.02, Math.sin(index * 2.4) * 0.13);
    piece.rotation.set(index * 1.3, index * 2.1, index * 0.7);
    foodPart(piece, new THREE.SphereGeometry(look.tube, 6, 4, 0, 1.7, 0.8, 1), shellPaint, null);
    piece.visible = false;
    shards.add(piece);
    return piece;
  });

  const meat = new THREE.Object3D();     // meals shrink it; what is left shows as the body
  inner.add(meat);
  const state = {
    type, inner, soft, foot, feelers, shell, operculum: lidSpot, shut, open, pieces, out: 0, pulled: 0, fear: 0, flee: 0,
    landed: false, roll: 0, grazing: 0, creeping: 0, turn: 0, broken: false,
  };
  Object.assign(group.userData, { meat, hole, state });
  // Its first look: out and about.
  state.out = 1;
  lidSpot.position.copy(open.at);
  lidSpot.quaternion.copy(open.turn);
  type.decorate?.({
    group, inner, soft, shell, paint, outline, look, state,
    onCoil: (along, angle, swell) => snailOnCoil(look, along, angle, swell),
  });
  return [];
}

// A mantis shrimp's blows break the shell to bits.
function breakSnail(food) {
  const state = food.body.userData.state;
  if (state.broken) return;
  state.broken = true;
  state.shell.visible = false;
  for (const piece of state.pieces) piece.visible = true;
  food.body.userData.parts = state.pieces;
}

// Turns it upright where it is, keeping the way it faces.
function levelOff(food, dt) {
  const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(food.group.quaternion);
  food.group.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(AXIS_UP, Math.atan2(facing.x, facing.z)), ease(5, dt));
}

// The usual way of getting about: a slow glide, curving a little, with stops.
function creepSnail(food, state, dt) {
  const { pace } = state.type;
  const crawler = food.crawler;
  state.grazing -= dt;
  state.creeping -= dt;
  if (state.creeping <= 0) {
    state.creeping = pace.crawl[0] + Math.random() * pace.crawl[1];
    state.grazing = Math.random() < pace.grazeChance ? pace.graze[0] + Math.random() * pace.graze[1] : 0;
    state.turn = (Math.random() - 0.5) * pace.wander;
  }
  const hurry = state.flee > 0;
  if (state.grazing > 0 && !hurry) return 0;
  crawler.heading.applyAxisAngle(crawler.normal, state.turn * dt);
  const speed = (hurry ? pace.hurry : pace.creep) * (0.8 + 0.2 * Math.sin(food.clock * 2.1));
  food.world.crawl(crawler, speed * dt, dt);
  food.position.copy(crawler.position);
  return speed;
}

function liveSnail(food, dt) {
  const state = food.body.userData.state;
  const { type } = state;
  const crawler = food.crawler;
  const caught = food.held || food.boxed || food.dragged;
  const left = clamp(food.body.userData.meat.scale.z, 0, 1);
  state.fear = Math.max(0, state.fear - dt);
  state.flee = Math.max(0, state.flee - dt);
  let want = 1;
  let speed = 0;

  if (!food.alive) {
    want = Math.max(0.5, state.pulled);        // the body hangs out, limp
    if (!caught && crawler.on === 'water') food.position.y -= type.pace.sink * dt;
  } else if (caught) {
    want = state.pulled;                       // it holds on inside, lid first
    state.landed = false;
    levelOff(food, dt);                        // taken off the glass, held level
  } else if (crawler.on === 'water') {
    want = 0;                                  // sinking, shut
    state.landed = false;
    food.position.y -= type.pace.sink * dt;    // a shell is heavy
    if (food.position.y > food.world.surfaceHeight(food.position.x, food.position.z) + 1.2) {
      state.dropped = true;
      state.roll += dt * 1.5 * Math.sin(food.clock * 2);
    }
  } else {
    if (!state.landed) {
      state.landed = true;
      // Dropped in, it may come down on its side.
      if (state.dropped) {
        state.roll = Math.random() < 0.6 ? (Math.random() < 0.5 ? -1.35 : 1.35) : 0;
        state.fear = Math.max(state.fear, 1.5 + Math.random() * 3);
      }
      state.dropped = false;                   // one fall, one tumble
    }
    if (state.fear > 0) want = 0;
    else if (Math.abs(state.roll) > 0.02) {
      // Out comes the foot, it finds the ground and hauls the shell upright.
      if (state.out > 0.8) state.roll -= Math.sign(state.roll) * Math.min(Math.abs(state.roll), dt * 0.32);
    } else {
      state.roll = 0;
      if (state.out > 0.85) speed = type.move ? type.move(food, state, dt, creepSnail) : creepSnail(food, state, dt);
    }
  }

  // In quickly, out slowly.
  if (state.broken) want = 1;                  // no shell left to pull into
  state.out += (want - state.out) * ease(want < state.out ? 9 : 0.8, dt);
  const out = state.out;
  const fill = Math.cbrt(left);
  state.soft.visible = out > 0.04 && left > 0.2;
  state.soft.scale.set((0.45 + 0.55 * out) * fill, (0.5 + 0.5 * out) * fill, (0.12 + 0.88 * out) * fill);
  const hanging = food.alive ? 0 : 1;
  state.soft.rotation.set(0.25 * hanging,
    speed || !food.alive || caught ? 0 : Math.sin(food.clock * 1.7) * 0.22 * out,     // the head sweeps as it rasps
    Math.abs(state.roll) > 0.02 ? -state.roll * 0.45 : 0);
  state.foot.scale.x = 1.3 * (1 + (speed ? 0.07 * Math.sin(food.clock * 7) : 0));
  for (const { part, side } of state.feelers) {
    const sway = food.alive && !caught ? Math.sin(food.clock * 2.3 + side * 2) * 0.22 : 0;
    part.rotation.set(1.15 + sway * 0.6 + hanging * 0.7, 0, -side * (0.5 + sway));
  }
  state.operculum.visible = left > 0.3 && !state.broken;
  state.operculum.position.lerpVectors(state.shut.at, state.open.at, out);
  state.operculum.quaternion.copy(state.shut.turn).slerp(state.open.turn, out);
  state.inner.rotation.z = state.roll;
  state.inner.position.y = -0.22 + Math.abs(Math.sin(state.roll)) * 0.09;
}

// Adds a kind of snail; see the head of this file for what `differences` holds.
function registerSnail(kind, differences = {}) {
  const type = {
    decorate: null, move: null, behave: null, ...differences,
    look: { ...SNAIL_LOOK, ...differences.look },
    pace: { ...SNAIL_PACE, ...differences.pace },
  };
  registerFood(kind, {
    ...SNAIL_SPEC,
    name: kind.replaceAll('_', ' '),
    ...differences.spec,
    family: 'snail',
    snail: type,
    animate: liveSnail,
    build: (group, paint, outline) => buildSnail(group, paint, outline, type),
  });
}

registerSnail('snail');
FOOD_KINDS.snail.another = registerSnail;

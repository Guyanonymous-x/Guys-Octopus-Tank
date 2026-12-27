// The common starfish (V2_RESEARCH.md, section 8). It walks on hundreds of tube
// feet with one arm leading, over sand, up rocks and straight up the glass, and
// changes the leading arm to turn without turning round. Disturbed, it first
// clings, then walks off. Landing on its back, it grips with one arm tip and
// somersaults over. It opens clams and eats them (31_life.js runs that part).

const STAR_SPEED = 0.04;          // units a second (real ones 5 to 50 cm a minute)
const STAR_HURRY = 0.075;
const STAR_LONG = 0.74;           // from the middle to an arm tip: about 15 cm across
const STAR_RINGS = 16;
const STAR_SPOKES = 12;
const STAR_FEET = 8;              // pairs under each arm
const STAR_RIGHT_SECONDS = 40;    // real ones take about 105 seconds
const starAngle = (arm) => arm * TAU / 5;
const starTurnGap = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const starScratch = {
  dummy: new THREE.Object3D(), along: new THREE.Vector3(), up: new THREE.Vector3(), side: new THREE.Vector3(),
  point: new THREE.Vector3(), before: new THREE.Vector3(), after: new THREE.Vector3(),
};

const starWide = (part) => 0.165 * (1 - 0.8 * part) + 0.012;
const starHigh = (part) => 0.1 * (1 - 0.72 * part) + 0.008;

// How high the shell it lies on stands, `away` from the shell's middle: domed
// on top, and then down to the sand. `dome` is { x, z: the shell's middle as the
// starfish sees it, low: the height of the rim, high: rim to top, radius }.
function starDome(dome, away) {
  if (away < dome.radius) return dome.low + dome.high * Math.sqrt(1 - (away / dome.radius) ** 2);
  return dome.low * (1 - smooth(dome.radius, dome.radius + 0.2, away));
}

// The middle of an arm at `part` (0 at the disc, 1 at the tip), as posed.
function starSpine(arm, pose, part, out) {
  const angle = starAngle(arm);
  const reach = 0.05 + part * STAR_LONG;
  const across = pose.bend * part * part * STAR_LONG;
  const x = Math.sin(angle) * reach + Math.cos(angle) * across;
  const z = Math.cos(angle) * reach - Math.sin(angle) * across;
  const high = starHigh(part) * 0.42 + 0.014 + pose.lift * part ** 3 + pose.arch * Math.sin(Math.PI * part)
    + pose.hump * (1 - part) * (1 - part)
    + (pose.drape > 0.001 ? pose.drape * starDome(pose.dome, Math.hypot(x - pose.dome.x, z - pose.dome.z)) : 0);
  return out.set(x, high, z);
}

// The frame across the arm there: which way is along it, up and to the side.
function starFrame(arm, pose, part) {
  const { along, up, side, before, after } = starScratch;
  starSpine(arm, pose, Math.max(0, part - 0.04), before);
  starSpine(arm, pose, Math.min(1, part + 0.04), after);
  along.subVectors(after, before).normalize();
  up.set(0, 1, 0).addScaledVector(along, -along.y).normalize();
  side.crossVectors(along, up);
}

function starArmShape() {
  const points = (STAR_RINGS + 2) * STAR_SPOKES;
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * 3), 3));
  shape.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(points * 3), 3));
  const top = [];
  const under = [];
  for (let ring = 0; ring <= STAR_RINGS; ring++) {
    for (let spoke = 0; spoke < STAR_SPOKES; spoke++) {
      const here = ring * STAR_SPOKES + spoke;
      const round = ring * STAR_SPOKES + (spoke + 1) % STAR_SPOKES;
      const list = spoke < STAR_SPOKES / 2 ? top : under;
      list.push(here, here + STAR_SPOKES, round, round, here + STAR_SPOKES, round + STAR_SPOKES);
    }
  }
  shape.setIndex([...top, ...under]);
  shape.addGroup(0, top.length, 0);
  shape.addGroup(top.length, under.length, 1);
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
  return shape;
}

function shapeStarArm(shape, arm, pose) {
  const { up, side, point } = starScratch;
  const positions = shape.attributes.position;
  const normals = shape.attributes.normal;
  for (let ring = 0; ring <= STAR_RINGS + 1; ring++) {
    const part = Math.min(1, ring / STAR_RINGS);
    starFrame(arm, pose, part);
    starSpine(arm, pose, part, point);
    if (ring > STAR_RINGS) point.addScaledVector(starScratch.along, 0.02);     // the blunt tip
    const wide = ring > STAR_RINGS ? 0 : starWide(part);
    const high = ring > STAR_RINGS ? 0 : starHigh(part);
    const knob = 1 + 0.07 * Math.sin(ring * 2.6);                             // a knobbly skin
    for (let spoke = 0; spoke < STAR_SPOKES; spoke++) {
      const angle = spoke / STAR_SPOKES * TAU;
      const across = Math.cos(angle) * wide * knob;
      const rise = Math.sin(angle) * high * (Math.sin(angle) < 0 ? 0.4 : knob);   // flat underneath
      const index = ring * STAR_SPOKES + spoke;
      positions.setXYZ(index, point.x + side.x * across + up.x * rise, point.y + up.y * rise, point.z + side.z * across + up.z * rise);
      const flat = Math.cos(angle) * 0.7;
      const tall = Math.sin(angle);
      const long = Math.hypot(flat, tall) || 1;
      normals.setXYZ(index, (side.x * flat + up.x * tall) / long, up.y * tall / long + side.y * flat / long, (side.z * flat + up.z * tall) / long);
    }
  }
  positions.needsUpdate = true;
  normals.needsUpdate = true;
}

// Puts the arms, their spines, feet and eye spots where the pose has them.
function shapeStar(state) {
  const { dummy, up, side, point } = starScratch;
  let spine = 0;
  let foot = 0;
  const place = (mesh, index) => {
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };
  state.arms.forEach((pose, arm) => {
    pose.dome = state.over;
    shapeStarArm(state.shapes[arm], arm, pose);
    for (let row = 0; row < 14; row++) {
      const part = 0.06 + Math.floor(row / 2) * 0.13;
      starFrame(arm, pose, part);
      starSpine(arm, pose, part, point);
      const off = (row % 2 ? 1 : -1) * starWide(part) * (row % 4 < 2 ? 0.38 : 0.12);
      dummy.position.copy(point).addScaledVector(side, off).addScaledVector(up, starHigh(part) * 0.94);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.15 - part * 0.6);
      place(state.spines, spine++);
    }
    for (let pair = 0; pair < STAR_FEET; pair++) {
      const part = 0.08 + pair * 0.11;
      starFrame(arm, pose, part);
      starSpine(arm, pose, part, point);
      for (const flank of [-1, 1]) {
        // Each foot swings, sticks and pulls in its own turn.
        const step = state.step * 5 + pair * 1.9 + arm * 2.3 + flank;
        dummy.position.copy(point).addScaledVector(side, flank * starWide(part) * 0.55).addScaledVector(up, -starHigh(part) * 0.34);
        dummy.rotation.set(Math.sin(step) * 0.55 * state.stepping, 0, flank * 0.35 + Math.cos(step * 0.8) * 0.2 * state.stepping);
        dummy.scale.setScalar(state.feetOut * (1 - part * 0.35) * (1 + 0.3 * Math.sin(step) * state.stepping));
        place(state.feet, foot++);
      }
    }
    starSpine(arm, pose, 0.99, point);
    state.eyes[arm].position.copy(point).y += starHigh(1) * 0.9;
  });
  state.spines.instanceMatrix.needsUpdate = true;
  state.feet.instanceMatrix.needsUpdate = true;
  const drape = state.arms.reduce((sum, pose) => sum + pose.drape, 0) / 5;
  const rise = state.arms.reduce((sum, pose) => sum + pose.hump, 0) / 5
    + (drape > 0.001 ? drape * starDome(state.over, Math.hypot(state.over.x, state.over.z)) : 0);
  for (const { part, base } of state.middle) part.position.y = base + rise;
  // Turned out into what it eats: down at the gape of the shell, showing round it.
  state.stomach.position.y = 0.02 + drape * (state.over?.low ?? 0);
}

function buildStar(group, paint, outline) {
  const inner = new THREE.Group();
  inner.position.y = -0.1;               // built from the ground up
  group.add(inner);
  const skin = paint('#c2602f');
  skin.uniforms.speckle.value = 17;
  skin.uniforms.accent.value.copy(paint('#de8a4c').uniforms.color.value);
  const under = paint('#efc79c');
  const knob = paint('#f2bd84');
  const sucker = paint('#f6e2bf');
  const eye = paint('#9c1d16');
  const shapes = [0, 1, 2, 3, 4].map((arm) => {
    const shape = starArmShape();
    foodPart(inner, shape, [skin, under], outline).frustumCulled = false;
    return shape;
  });
  // The disc: domed and orange above, flat and pale underneath round the mouth.
  const disc = foodPart(inner, new THREE.SphereGeometry(0.21, 18, 8, 0, TAU, 0, Math.PI / 2), skin, outline, { at: [0, 0.016, 0], size: [1, 0.68, 1] });
  const belly = foodPart(inner, new THREE.CircleGeometry(0.205, 24), under, null, { at: [0, 0.016, 0], turn: [Math.PI / 2, 0, 0] });
  const mouth = foodPart(inner, new THREE.CircleGeometry(0.04, 10), paint('#8a3a26'), null, { at: [0, 0.011, 0], turn: [Math.PI / 2, 0, 0] });
  // The sieve plate its water comes in by, off to one side on top.
  const sieve = foodPart(inner, new THREE.SphereGeometry(0.028, 8, 6), sucker, null, { at: [0.07, 0.152, 0.05], size: [1, 0.5, 1] });
  const spines = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 6, 5), knob, 70);
  const footShape = new THREE.CylinderGeometry(0.009, 0.018, 0.062, 6);
  footShape.translate(0, -0.03, 0);
  const feet = new THREE.InstancedMesh(footShape, sucker, STAR_FEET * 10);
  for (const mesh of [spines, feet]) { mesh.frustumCulled = false; inner.add(mesh); }
  const eyes = [0, 1, 2, 3, 4].map(() => foodPart(inner, new THREE.SphereGeometry(0.018, 6, 5), eye, null));
  // The stomach it turns out over its food.
  const gut = paint('#e9d8a6');
  gut.transparent = true;
  gut.depthWrite = false;
  gut.uniforms.alpha.value = 0.7;
  const stomach = foodPart(inner, new THREE.SphereGeometry(0.2, 14, 10), gut, null, { at: [0, 0.02, 0] });
  stomach.visible = false;

  const state = {
    inner, shapes, spines, feet, eyes, stomach,
    middle: [disc, belly, mouth, sieve].map((part) => ({ part, base: part.position.y })),     // rises when it humps
    arms: [0, 1, 2, 3, 4].map(() => ({ lift: 0.02, bend: 0, arch: 0, hump: 0, drape: 0, dome: null })),
    under: null, over: null,           // a clam it is on (31_life.js says), and that shell's shape
    lead: 0, turn: 0, mode: 'walk', modeLeft: 6, step: 0, stepping: 0, feetOut: 1, fear: 0, flee: 0, away: null,
    landed: false, flip: 0, flipArm: 0, clingFor: 0, prey: null, feeding: false, fed: 0, gut: 0,
    limp: [0, 1, 2, 3, 4].map(() => ({ lift: Math.random() * 0.03 - 0.01, bend: (Math.random() - 0.5) * 0.4 })),
  };
  group.userData.state = state;
  shapeStar(state);
  return [];
}

// Which way arm `arm` points now, along whatever it is on.
function starArmWay(food, arm, out) {
  const state = food.body.userData.state;
  return out.copy(food.crawler.heading).applyAxisAngle(food.crawler.normal, starAngle(arm) - starAngle(state.lead));
}

// Another arm takes the lead: it goes that way without turning round.
function leadStar(food, arm) {
  const state = food.body.userData.state;
  if (arm === state.lead) return;
  food.crawler.heading.applyAxisAngle(food.crawler.normal, starAngle(arm) - starAngle(state.lead));
  state.lead = arm;
}

// Sets off toward a direction, led by the arm that already points nearest to it.
function steerStar(food, way, dt) {
  const state = food.body.userData.state;
  const crawler = food.crawler;
  const wanted = starScratch.before.copy(way).projectOnPlane(crawler.normal);
  if (wanted.lengthSq() < 1e-4) return;
  wanted.normalize();
  const tried = new THREE.Vector3();
  let best = state.lead;
  let most = starArmWay(food, state.lead, tried).dot(wanted) + 0.25;
  for (let arm = 0; arm < 5; arm++) {
    const dot = starArmWay(food, arm, tried).dot(wanted);
    if (dot > most) { most = dot; best = arm; }
  }
  leadStar(food, best);
  crawler.heading.lerp(wanted, ease(0.5, dt)).normalize();
}

function liveStar(food, dt) {
  const state = food.body.userData.state;
  const crawler = food.crawler;
  const caught = food.held || food.boxed || food.dragged;
  const clock = food.clock;
  state.fear = Math.max(0, state.fear - dt);
  state.flee = Math.max(0, state.flee - dt);
  state.fed = Math.max(0, state.fed - dt);
  const want = state.arms.map(() => ({ lift: 0.02, bend: 0, arch: 0, hump: 0, drape: 0 }));
  let stepping = 0;
  let speed = 0;
  let rate = 2.5;

  if (!food.alive) {
    // Dead: limp and flat, the arms where they fell.
    state.limp.forEach((limp, arm) => Object.assign(want[arm], limp));
    state.feetOut = 0.35;
  } else if (caught) {
    state.landed = false;
    state.feetOut = 1;
    // Peeled off whatever it was on, it is held level.
    const facing = starScratch.before.set(0, 0, 1).applyQuaternion(food.group.quaternion);
    food.group.quaternion.slerp(starScratch.dummy.quaternion.setFromAxisAngle(AXIS_UP, Math.atan2(facing.x, facing.z)), ease(5, dt));
    stepping = 0.6 + food.struggle;
    want.forEach((pose, arm) => {
      pose.lift = -0.06 + 0.16 * Math.sin(clock * 2 + arm * 1.3) * (0.4 + food.struggle);
      pose.bend = 0.25 * Math.sin(clock * 1.4 + arm * 2.1);
    });
  } else if (crawler.on === 'water') {
    state.landed = false;
    if (food.position.y > food.world.surfaceHeight(food.position.x, food.position.z) + 1.2) state.dropped = true;
    food.position.y -= 0.6 * dt;
    want.forEach((pose, arm) => { pose.lift = 0.14 + 0.05 * Math.sin(clock * 2 + arm); });
  } else {
    state.feetOut = 1;
    if (!state.landed) {
      state.landed = true;
      if (state.dropped && Math.random() < 0.45) { state.flip = 1; state.flipArm = Math.floor(Math.random() * 5); }
      state.dropped = false;                   // one fall, one tumble
    }
    if (state.flip > 0) {
      // Upside down: one arm tip twists under and grips, then it rolls over it.
      state.flip = Math.max(0, state.flip - dt / STAR_RIGHT_SECONDS);
      stepping = 0.7;
      want.forEach((pose, arm) => {
        const gripping = arm === state.flipArm;
        pose.lift = gripping ? -0.2 * smooth(1, 0.8, state.flip) : -0.05 + 0.07 * Math.sin(clock * 0.9 + arm * 1.7) * state.flip;
        pose.bend = gripping ? 0 : 0.12 * Math.sin(clock * 0.5 + arm);
        pose.arch = gripping ? 0.03 : 0;
      });
    } else if (state.feeding) {
      // Humped over its food, the arms down round it and pulling.
      const pull = 0.5 + 0.5 * Math.sin(clock * 0.9);
      stepping = 0.25;
      want.forEach((pose, arm) => {
        pose.hump = 0.025 * pull;
        pose.arch = 0.02 * pull;
        pose.lift = -0.01;
        pose.bend = 0.05 * Math.sin(arm * 2.6);
      });
    } else if (state.clingFor > 0) {
      state.clingFor -= dt;                    // something is at it: it clings flat
      want.forEach((pose) => { pose.lift = -0.01; });
    } else {
      state.modeLeft -= dt;
      if (state.fear > 0 || state.prey) state.mode = 'walk';
      else if (state.modeLeft <= 0) {
        state.mode = state.mode === 'walk' && Math.random() < 0.6 ? 'rest' : 'walk';
        state.modeLeft = state.mode === 'rest' ? 5 + Math.random() * 14 : 12 + Math.random() * 30;
        if (state.mode === 'walk' && Math.random() < 0.55) leadStar(food, Math.floor(Math.random() * 5));
      }
      if (state.mode === 'walk') {
        if (state.away && state.fear > 0) steerStar(food, state.away, dt);
        else if (state.prey) steerStar(food, starScratch.after.subVectors(state.prey.position, food.position), dt);
        speed = (state.flee > 0 ? STAR_HURRY : STAR_SPEED) * (food.spec.quick ?? 1);   // (each its own pace: 90_food_individuals.js)
        stepping = 1;
      }
      want.forEach((pose, arm) => {
        const gap = starTurnGap(starAngle(state.lead), starAngle(arm));
        const leading = arm === state.lead;
        if (speed) {
          // The leading arm lifts its tip to feel ahead; the others trail back.
          pose.lift = leading ? 0.12 + 0.04 * Math.sin(clock * 2.4) : 0.015;
          pose.bend = leading ? 0.05 * Math.sin(clock * 0.7) : -Math.sin(gap) * 0.16 + 0.04 * Math.sin(clock * 1.1 + arm);
        } else {
          pose.lift = 0.02 + 0.09 * Math.max(0, Math.sin(clock * 0.35 + arm * 2.4)) ** 3;
          pose.bend = 0.08 * Math.sin(arm * 3.1 + state.lead);
        }
      });
    }
  }

  // Lying on a clam, feeding or only crossing it, each arm follows the shell.
  const shell = state.under?.present && !caught && crawler.on !== 'water' && state.flip <= 0 ? state.under : null;
  if (shell) {
    state.inner.updateWorldMatrix(true, false);
    const at = state.inner.worldToLocal(starScratch.after.copy(shell.position));
    const floor = food.position.y - food.spec.rest;
    state.over = { x: at.x, z: at.z, low: Math.max(0.03, shell.position.y - floor + shell.body.position.y), high: 0.23, radius: 0.47 };
    for (const pose of want) pose.drape = 1;
  }

  state.arms.forEach((pose, arm) => {
    for (const key of ['lift', 'bend', 'arch', 'hump', 'drape']) pose[key] += (want[arm][key] - pose[key]) * ease(rate, dt);
  });
  state.stepping += (stepping - state.stepping) * ease(3, dt);
  state.step += dt * state.stepping;
  if (speed) {
    food.world.crawl(crawler, speed * dt, dt);
    food.position.copy(crawler.position);
  }

  // The body keeps its own way round while the lead moves from arm to arm.
  state.turn += starTurnGap(state.turn, -starAngle(state.lead)) * ease(8, dt);
  const over = smooth(0, 0.65, state.flip) * Math.PI;
  const about = starAngle(state.flipArm) + state.turn;
  state.inner.quaternion.setFromAxisAngle(starScratch.side.set(Math.cos(about), 0, -Math.sin(about)), over)
    .multiply(starScratch.dummy.quaternion.setFromAxisAngle(AXIS_UP, state.turn));
  state.inner.position.y = -0.1 + (1 - Math.cos(over)) * 0.09 + Math.sin(over) * 0.32;
  state.inner.scale.y = state.clingFor > 0 || !food.alive ? 0.75 : 1;
  state.gut += ((state.feeding && food.alive && !caught ? 1 : 0) - state.gut) * ease(0.25, dt);
  state.stomach.visible = state.gut > 0.05;
  state.stomach.scale.set(2.4 * state.gut, 0.3 * state.gut, 2.1 * state.gut);
  shapeStar(state);
}

registerFood('starfish', {
  name: 'starfish', order: 6, radius: 0.55, rest: 0.1, meal: 0.28, walk: 0, flee: 0, eatSeconds: 14, biteSeconds: 4,
  crawls: true,
  // Nobody is listed: an octopus takes one only when very hungry, which
  // 31_life.js decides, so it is never anyone's favourite food.
  eaters: [],
  meals: { live: ['bite', 'pass', 'eat'], dead: ['feel', 'pass', 'eat'] },
  words: {
    bite: 'Pinning the starfish down and biting into it',
    eat: 'Eating the soft insides of the starfish',
  },
  dead: (food) => { food.body.userData.state.flip = Math.random() < 0.3 ? 0.62 : 0; },
  animate: liveStar,
  build: buildStar,
});

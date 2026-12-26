// The shrimp (a grass shrimp, V2_RESEARCH.md, section 8): nearly clear, with a
// dark gut showing through, a saw-edged horn and feelers as long as itself. It
// picks its way about on thin legs; in danger it snaps its tail under and shoots
// off backwards, and after several flicks its muscle turns cloudy.

// The bend at each joint of its tail at rest: level, humped at the third, down
// to a fan held clear of the sand.
const SHRIMP_BEND = [0.05, -0.04, -0.17, -0.13, -0.06, 0.03];

function buildShrimp(group, paint, outline) {
  const body = paint('#c3d3c2');
  body.uniforms.speckle.value = 17;
  body.uniforms.accent.value.copy(paint('#8f7757').uniforms.color.value);
  const thin = paint('#a9a78a');
  const gut = paint('#6f5338');
  const black = paint('#140d0a');

  foodPart(group, new THREE.SphereGeometry(0.135, 16, 12), body, outline, { at: [0, 0.02, 0.17], size: [0.8, 0.95, 1.75] });
  // The horn, with its saw teeth.
  foodPart(group, new THREE.ConeGeometry(0.035, 0.26, 7), body, outline, { at: [0, 0.105, 0.46], size: [0.4, 1, 1], turn: [1.42, 0, 0] });
  for (let index = 0; index < 4; index++) {
    foodPart(group, new THREE.ConeGeometry(0.012, 0.045, 4), body, null, { at: [0, 0.155 - index * 0.006, 0.36 + index * 0.055] });
  }
  foodPart(group, new THREE.CylinderGeometry(0.014, 0.014, 0.3, 5), gut, null, { at: [0, 0.135, 0.14], turn: [Math.PI / 2, 0, 0] });
  for (const side of [-1, 1]) {
    foodPart(group, new THREE.CylinderGeometry(0.018, 0.022, 0.07, 6), body, null, { at: [side * 0.085, 0.06, 0.35], turn: [0.5, 0, -side * 1.1] });
    foodPart(group, new THREE.SphereGeometry(0.038, 10, 8), black, null, { at: [side * 0.122, 0.078, 0.37] });
  }

  // The tail: joint after joint, each carrying the next, so it can curl under.
  const joints = [];
  let on = group;
  for (let place = 0; place < 6; place++) {
    const joint = new THREE.Group();
    joint.position.set(0, place ? 0 : 0.035, place ? -0.105 : -0.01);
    const thick = 0.115 - place * 0.012;
    foodPart(joint, new THREE.SphereGeometry(thick, 12, 9), body, outline, { at: [0, 0, -0.05], size: [0.78, 0.95, 1.25] });
    foodPart(joint, new THREE.CylinderGeometry(0.012, 0.012, 0.11, 5), gut, null, { at: [0, thick * 0.88, -0.05], turn: [Math.PI / 2, 0, 0] });
    on.add(joint);
    on = joint;
    joints.push(joint);
  }
  const flat = new THREE.ConeGeometry(0.055, 0.19, 8);
  for (const [across, spread] of [[0, 0], [-0.05, 0.45], [0.05, -0.45], [-0.09, 0.8], [0.09, -0.8]]) {
    foodPart(on, flat.clone(), body, across ? null : outline,
      { at: [across, 0, -0.17], size: [1, 1, 0.16], turn: [Math.PI / 2, 0, spread * -1] });
  }
  // Little paddles under the tail.
  const paddles = [];
  for (let place = 0; place < 4; place++) {
    for (const side of [-1, 1]) {
      const paddle = new THREE.Group();
      paddle.position.set(side * 0.045, -0.06, -0.05);
      foodPart(paddle, new THREE.CylinderGeometry(0.012, 0.006, 0.11, 4), thin, null, { at: [0, -0.05, 0] });
      joints[place].add(paddle);
      paddles.push({ part: paddle, phase: place * 1.1 });
    }
  }
  // Five pairs of thin legs; the first two end in little claws.
  const legs = [];
  for (let place = 0; place < 5; place++) {
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.05, -0.07, 0.3 - place * 0.07);
      const reach = place < 2 ? 0.55 - place * 0.1 : 0.1 - (place - 2) * 0.25;
      foodPart(leg, new THREE.CylinderGeometry(0.01, 0.007, 0.13, 4), thin, null, { at: [side * 0.035, -0.035, 0.02], turn: [-reach, 0, side * 0.8] });
      foodPart(leg, new THREE.CylinderGeometry(0.008, 0.005, 0.12, 4), thin, null, { at: [side * 0.085, -0.11, 0.035 + reach * 0.03], turn: [-reach, 0, side * 0.2] });
      if (place < 2) foodPart(leg, new THREE.SphereGeometry(0.018, 6, 5), gut, null, { at: [side * 0.097, -0.17, 0.05 + reach * 0.06], size: [0.7, 1.3, 1] });
      group.add(leg);
      legs.push({ part: leg, phase: place * 1.9 + side * 1.4 });
    }
  }
  // Two long feelers swept back, and two short ones feeling ahead.
  const feelers = [-1, 1].map((side) => {
    const feeler = new THREE.Group();
    feeler.position.set(side * 0.05, 0.05, 0.4);
    const way = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.1, 0.07, 0.16), new THREE.Vector3(side * 0.27, 0.1, 0.05),
      new THREE.Vector3(side * 0.36, 0.1, -0.3), new THREE.Vector3(side * 0.4, 0.06, -0.72)];
    foodPart(feeler, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(way), 30, 0.007, 4), thin, null);
    group.add(feeler);
    foodPart(group, new THREE.CylinderGeometry(0.004, 0.007, 0.28, 4), thin, null, { at: [side * 0.07, 0.07, 0.54], turn: [1.3, 0, -side * 0.35] });
    return { part: feeler, side };
  });

  group.userData.shrimp = { joints, paddles, legs, feelers, body, flick: 0, cloud: 0, turned: 0, clear: body.uniforms.color.value.clone() };
  return [];
}

const SHRIMP_CLOUDY = new THREE.Color('#f1ece2');

function liveShrimp(food, dt) {
  const shrimp = food.body.userData.shrimp;
  const clock = food.clock;
  const caught = food.held || food.boxed || food.dragged;
  const fleeing = food.alive && !caught && food.fright > 0;
  // A flick in the same beat as its spurts.
  const burst = fleeing && Math.sin(clock * 2.2) > -0.2;
  shrimp.flick += ((burst ? 1 : 0) - shrimp.flick) * ease(burst ? 22 : 7, dt);
  const snap = 0.55 + 0.45 * Math.sin(clock * 15);
  const writhe = caught && food.alive ? Math.sin(clock * 17) * 0.3 * food.struggle : 0;
  shrimp.joints.forEach((joint, place) => {
    joint.rotation.x = food.alive
      ? SHRIMP_BEND[place] - shrimp.flick * 0.34 * snap + writhe
      : -0.35;                                        // dead: curled up
  });
  // The snap of its tail throws it up off the bottom.
  food.body.position.y = shrimp.flick * 0.3;
  // It flicks off tail first, facing what it flees.
  const turn = fleeing ? Math.PI : 0;
  shrimp.turned += (turn - shrimp.turned) * ease(fleeing ? 12 : 4, dt);
  food.body.rotation.y = shrimp.turned;

  const walking = food.alive && !caught ? Math.min(1, food.speed * 2.5) : 0;
  for (const { part, phase } of shrimp.legs) {
    part.rotation.x = food.alive ? Math.sin(clock * 11 + phase) * (0.35 * walking + writhe) : -0.5;
  }
  for (const { part, phase } of shrimp.paddles) {
    part.rotation.x = food.alive && !fleeing ? Math.sin(food.clock * 8 + phase) * 0.55 : 0.6;
  }
  for (const { part, side } of shrimp.feelers) {
    const sway = food.alive ? Math.sin(clock * 2.1 + side * 1.7) : 0;
    part.rotation.set(food.alive ? sway * 0.09 : 0.35, side * sway * 0.14 + side * shrimp.flick * -0.25, 0);
  }
  if (food.alive) {
    // Hard work turns it milky; rest clears it again, slowly.
    shrimp.cloud = clamp(shrimp.cloud + (fleeing ? dt * 0.09 : -dt * 0.02), 0, 0.85);
    shrimp.body.uniforms.color.value.copy(shrimp.clear).lerp(SHRIMP_CLOUDY, shrimp.cloud);
  }
}

registerFood('shrimp', {
  name: 'shrimp', order: 2, radius: 0.42, rest: 0.2, meal: 0.25, walk: 0.5, flee: 2.6, eatSeconds: 4,
  scale: 0.85,                         // about 8 cm with its horn
  darts: true,
  biteSeconds: 1.2,                    // soon subdued
  // Dead, it goes opaque, turns pinkish and lies on its side.
  dead(food) {
    food.body.rotation.z = Math.PI / 2;
    food.body.userData.shrimp.body.uniforms.color.value.set('#ecd3ca');
  },
  animate: liveShrimp,
  build: buildShrimp,
});

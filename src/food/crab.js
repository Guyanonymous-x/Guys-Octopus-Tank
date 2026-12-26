// The crab (a green shore crab, V2_RESEARCH.md, section 8): how it looks, moves
// and is taken apart. It walks sideways, raises and spreads its claws when
// something comes at it, and left alone digs itself in until little but its eyes
// shows.

const CRAB_DIG_SECONDS = 9;

function buildCrab(group, paint, outline) {
  const shell = paint('#8d7b45');
  shell.uniforms.speckle.value = 11;
  shell.uniforms.accent.value.copy(paint('#4f4526').uniforms.color.value);
  const limb = paint('#a8874c');
  const tip = paint('#c9a96b');
  const under = paint('#d8c08c');
  const black = paint('#140d0a');

  // The carapace: wider than it is long. It must stay the first part.
  foodPart(group, new THREE.SphereGeometry(0.36, 20, 14), shell, outline, { size: [1.32, 0.5, 0.95] });
  foodPart(group, new THREE.SphereGeometry(0.34, 16, 10), under, null, { at: [0, -0.04, 0], size: [1.2, 0.4, 0.85] });
  // Five teeth down each side of its front, and three bumps between the eyes.
  const tooth = new THREE.ConeGeometry(0.038, 0.1, 6);
  for (const side of [-1, 1]) {
    for (let index = 0; index < 5; index++) {
      const angle = 0.42 + index * 0.27;
      foodPart(group, tooth.clone(), shell, null, {
        at: [side * Math.sin(angle) * 0.47, 0.015, Math.cos(angle) * 0.34],
        turn: [Math.PI / 2, 0, -side * (angle + 0.25)],
      });
    }
  }
  for (const across of [-0.055, 0, 0.055]) {
    foodPart(group, new THREE.SphereGeometry(0.028, 8, 6), shell, null, { at: [across, 0.05, 0.338] });
  }
  const eyes = [-1, 1].map((side) => {
    const stalk = new THREE.Group();
    stalk.position.set(side * 0.13, 0.1, 0.29);
    foodPart(stalk, new THREE.CylinderGeometry(0.024, 0.03, 0.09, 8), limb, null, { at: [0, 0.035, 0.01], turn: [0.25, 0, -side * 0.25] });
    foodPart(stalk, new THREE.SphereGeometry(0.043, 10, 8), black, null, { at: [side * 0.012, 0.085, 0.022] });
    group.add(stalk);
    return stalk;
  });
  const feelers = [-1, 1].map((side) => foodPart(group, new THREE.CylinderGeometry(0.006, 0.004, 0.16, 4), limb, null,
    { at: [side * 0.05, 0.08, 0.4], turn: [1.1, 0, -side * 0.5] }));

  const moving = [];
  const parts = [];                                  // what can be pulled off, legs first
  for (const side of [-1, 1]) {
    for (let place = 0; place < 4; place++) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.36, -0.02, 0.15 - place * 0.135);
      leg.rotation.y = side * (place - 1.3) * 0.44;  // fanned: the front ones forward, the last well back
      const long = place === 3 ? 0.86 : 1;
      // Out and up to the knee, out and down, then the pointed tip on the ground.
      foodPart(leg, new THREE.CylinderGeometry(0.029, 0.04, 0.3 * long, 7), limb, outline,
        { at: [side * 0.13 * long, 0.05, 0], turn: [0, 0, side * -1.12] });
      foodPart(leg, new THREE.CylinderGeometry(0.027, 0.023, 0.2 * long, 7), limb, outline,
        { at: [side * 0.338 * long, 0.052, 0], turn: [0, 0, side * 0.85] });
      foodPart(leg, new THREE.ConeGeometry(0.022, 0.22 * long, 6), tip, null,
        { at: [side * 0.442 * long, -0.114, 0], turn: [0, 0, side * (Math.PI + 0.27)] });
      group.add(leg);
      parts.push(leg);
      moving.push({ part: leg, axis: 'z', rest: 0, swing: 0.28, phase: place * 1.7 + side });
    }
  }
  const claws = [-1, 1].map((side) => {
    const claw = new THREE.Group();
    claw.position.set(side * 0.3, 0, 0.24);
    foodPart(claw, new THREE.CylinderGeometry(0.062, 0.052, 0.24, 8), limb, outline,
      { at: [side * 0.085, 0, 0.055], turn: [1.3, 0, side * -0.95] });
    foodPart(claw, new THREE.SphereGeometry(0.11, 12, 10), shell, outline,
      { at: [side * 0.12, 0.005, 0.19], size: [0.82, 0.68, 1.3], turn: [0, -side * 0.45, 0] });
    const fixed = new THREE.ConeGeometry(0.042, 0.16, 7);
    foodPart(claw, fixed, tip, outline, { at: [side * 0.07, -0.035, 0.36], turn: [Math.PI / 2, 0, side * 0.35] });
    const finger = new THREE.Group();                  // the finger that opens and shuts
    finger.position.set(side * 0.085, 0.015, 0.28);
    foodPart(finger, new THREE.ConeGeometry(0.036, 0.15, 7), tip, outline,
      { at: [-side * 0.02, 0.012, 0.07], turn: [Math.PI / 2, 0, side * 0.35] });
    claw.add(finger);
    group.add(claw);
    parts.push(claw);
    return { claw, finger, side };
  });
  group.userData.parts = parts;
  group.userData.crab = { eyes, feelers, claws, legs: moving, guard: 0, dug: 0, still: 0 };
  return moving;
}

function liveCrab(food, dt) {
  const crab = food.body.userData.crab;
  const clock = food.clock;
  const caught = food.held || food.boxed || food.dragged;
  const threatened = food.alive && !caught && food.fright > 0;
  crab.still = food.alive && !caught && !threatened && food.speed < 0.08 ? crab.still + dt : 0;
  const onSand = food.world.surfaceHeight(food.position.x, food.position.z) - food.world.floorHeight(food.position.x, food.position.z) < 0.1;
  if (crab.still > 2 && onSand) crab.dug = Math.min(1, crab.dug + dt / CRAB_DIG_SECONDS);
  else crab.dug = Math.max(0, crab.dug - dt * (caught ? 8 : 2.5));
  crab.guard += ((threatened ? 1 : 0) - crab.guard) * ease(8, dt);
  food.body.position.y = -0.17 * crab.dug;

  const walking = Math.min(1, food.speed);
  for (const { part, rest, phase } of crab.legs) {
    if (part.userData.off) continue;
    const side = Math.sign(part.position.x);
    if (!food.alive) part.rotation.z = -side * 0.34 + Math.sin(phase * 7) * 0.12;   // folded loosely
    else if (caught) part.rotation.z = rest + Math.sin(clock * 9 + phase) * (0.1 + food.struggle * 0.45);
    else part.rotation.z = rest + Math.sin(clock * 9 + phase) * 0.3 * walking - side * 0.25 * crab.dug;
  }
  for (const { claw, finger, side } of crab.claws) {
    if (claw.userData.off) continue;
    if (!food.alive) {
      claw.rotation.set(0.35, -side * 0.45, 0);
      finger.rotation.y = 0;
      continue;
    }
    const flail = caught ? food.struggle : 0;
    // Claws up, wide and open; now and then a snap.
    const snapping = (threatened && Math.sin(clock * 3.1 + side) > 0.88) || (flail > 0.3 && Math.sin(clock * 13 + side * 2) > 0.5);
    claw.rotation.set(-0.75 * crab.guard - flail * 0.5 * Math.abs(Math.sin(clock * 7 + side)), side * 0.55 * crab.guard + side * flail * 0.3, 0);
    finger.rotation.y = side * (snapping ? -0.05 : 0.55 * Math.max(crab.guard, flail));
  }
  for (const stalk of crab.eyes) stalk.scale.y = food.alive ? 1 + 0.5 * crab.dug : 0.7;
  crab.feelers.forEach((feeler, index) => {
    feeler.rotation.x = 1.1 + (food.alive ? Math.sin(clock * 6 + index * 2) * 0.25 : 0.5);
  });
}

registerFood('crab', {
  name: 'crab', order: 1, radius: 0.46, rest: 0.25, meal: 0.45, walk: 0.7, flee: 1.9, eatSeconds: 6,
  scale: 0.82,                         // a shell about 8 cm wide
  sideways: true,                      // crabs walk sideways
  meals: { live: ['gather', 'bite', 'legs', 'shell', 'discard'], dead: ['feel', 'legs', 'shell', 'discard'] },
  workedInFront: true,                 // held out in front and taken apart there
  animate: liveCrab,
  build: buildCrab,                    // built facing +Z; returns the parts that move
});

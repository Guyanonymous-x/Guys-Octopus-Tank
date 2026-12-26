// The hard clam: how it looks, lives and opens (V2_RESEARCH.md, section 8).
// Left alone it gapes a little, puts out its two siphons, and with its wedge of
// a foot works itself down into the sand. Anything near, and the siphons go in
// and the shell shuts.

const CLAM_DIG_SECONDS = 70;      // real ones take one to three minutes to go under
const CLAM_DEEPEST = 0.15;        // the shell's top still shows

// A spot on a plain dome moved to where the shell is: ridges ringed round the
// beak at the hinge, and the beak itself swelling up.
function clamShaped(point) {
  const fromBeak = Math.hypot(point.x, point.z + 0.4);
  const ridge = 1 + 0.01 * Math.max(0, Math.sin(fromBeak * 62)) * smooth(0.04, 0.2, point.y);    // slight: the lines do the rest
  const beak = 1 + 0.32 * Math.max(0, 1 - fromBeak / 0.42) ** 2 * smooth(0, 0.15, point.y);
  return point.set(point.x * ridge, point.y * ridge * beak, point.z * ridge);
}

// Half a shell.
function clamHalf() {
  const shape = new THREE.SphereGeometry(0.4, 44, 22, 0, TAU, 0, Math.PI / 2);
  const points = shape.attributes.position;
  const point = new THREE.Vector3();
  for (let index = 0; index < points.count; index++) {
    clamShaped(point.fromBufferAttribute(points, index));
    points.setXYZ(index, point.x, point.y, point.z);
  }
  shape.computeVertexNormals();
  return shape;
}

// A dark growth line: the shell's edge as it was when it was `age` of its size
// now, so every line starts and ends by the beak.
function clamLine(age) {
  const spots = [];
  for (let step = 0; step <= 64; step++) {
    const angle = step / 64 * TAU;
    const across = 0.4 * age * Math.sin(angle);
    const along = -0.4 + 0.4 * age * (1 - Math.cos(angle));
    const room = Math.max(0, 0.16 - across * across - along * along);
    spots.push(clamShaped(new THREE.Vector3(across, Math.sqrt(room), along)).multiplyScalar(1.014));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spots), 128, 0.007, 4);
}

function buildClam(group, paint, outline) {
  const shell = paint('#c3ae8b');
  shell.uniforms.speckle.value = 9;
  shell.uniforms.accent.value.copy(paint('#9d8564').uniforms.color.value);
  const pearl = paint('#eee6da');
  pearl.side = THREE.BackSide;
  const purple = paint('#6a4477');
  const beak = paint('#8c7659');
  const meat = paint('#e79a8e');
  const skin = paint('#d9b9a0');
  const dark = paint('#3a2418');

  const half = (into, size, turn) => {
    const shape = clamHalf();
    foodPart(into, shape, shell, outline, { at: [0, 0, 0.4], size, turn });
    foodPart(into, shape, pearl, null, { at: [0, 0, 0.4], size: size.map((side) => side * 0.94), turn });
    for (const age of [0.42, 0.6, 0.76, 0.89]) foodPart(into, clamLine(age), beak, null, { at: [0, 0, 0.4], size, turn });
    // The purple edge inside the lip, and the dark beak by the hinge.
    foodPart(into, new THREE.TorusGeometry(0.385, 0.017, 5, 40), purple, null,
      { at: [0, 0, 0.4], size: [size[0], size[2], 0.6], turn: [Math.PI / 2, 0, 0] });
    foodPart(into, new THREE.SphereGeometry(0.075, 10, 8), beak, null, { at: [0, turn ? -0.02 : 0.03, 0.04], size: [1.3, 0.7, 1] });
  };
  const lower = new THREE.Group();                   // both halves turn on the hinge at the back
  lower.position.set(0, 0, -0.4);
  half(lower, [1.25, 0.45, 1], [Math.PI, 0, 0]);
  group.add(lower);
  const flesh = foodPart(group, new THREE.SphereGeometry(0.22, 10, 8), meat, null, { size: [1.3, 0.3, 1] });
  const lid = new THREE.Group();
  lid.position.set(0, 0, -0.4);
  half(lid, [1.25, 0.5, 1]);
  const hole = foodPart(lid, new THREE.CircleGeometry(0.075, 14), paint('#2b170f'), null,
    { at: [0.04, 0.222, 0.46], turn: [-Math.PI / 2 + 0.1, 0, 0] });
  hole.visible = false;                              // until it is drilled
  group.add(lid);

  // Two siphons side by side, drawing water in and pushing it out.
  const siphons = new THREE.Group();
  siphons.position.set(0.2, -0.005, 0.34);
  siphons.rotation.y = 0.35;
  for (const [side, long, wide] of [[-1, 0.2, 0.04], [1, 0.16, 0.033]]) {
    const tube = new THREE.CylinderGeometry(wide * 0.85, wide, long, 10, 1, true);
    tube.translate(0, long / 2, 0);
    foodPart(siphons, tube, skin, null, { at: [side * 0.036, 0, 0], turn: [Math.PI / 2 - 0.35, 0, -side * 0.12] });
    const mouth = new THREE.Vector3(0, long, 0).applyEuler(new THREE.Euler(Math.PI / 2 - 0.35, 0, -side * 0.12));
    foodPart(siphons, new THREE.TorusGeometry(wide * 0.8, 0.01, 5, 12), dark, null,
      { at: [side * 0.036 + mouth.x, mouth.y, mouth.z], turn: [-0.35, 0, 0] });
  }
  group.add(siphons);
  // The foot: a pale wedge that pokes out, grips and drags the shell down.
  const foot = new THREE.Group();
  foot.position.set(-0.3, -0.02, 0.12);
  const wedge = new THREE.ConeGeometry(0.1, 0.34, 10);
  wedge.translate(0, 0.17, 0);
  foodPart(foot, wedge, skin, outline, { size: [1, 1, 0.45], turn: [0, 0, 2.1] });
  group.add(foot);
  siphons.scale.setScalar(0.01);
  foot.scale.setScalar(0.01);
  siphons.visible = foot.visible = false;

  Object.assign(group.userData, {
    lid, lower, meat: flesh, hole, siphons, foot, life: { calm: 0, dug: 0, out: 0 },
  });
  return [];
}

function liveClam(food, dt) {
  const { siphons, foot, life } = food.body.userData;
  const caught = food.held || food.boxed || food.dragged;
  const floor = food.world.surfaceHeight(food.position.x, food.position.z);
  const settled = food.position.y < floor + food.spec.rest + 0.1;
  const onSand = settled && floor - food.world.floorHeight(food.position.x, food.position.z) < 0.1;
  const calm = food.alive && !caught && settled && food.fright <= 0;
  life.calm = calm ? life.calm + dt : 0;
  life.out += ((calm && life.calm > 4 ? 1 : 0) - life.out) * ease(calm ? 0.8 : 14, dt);
  const digging = calm && onSand && life.calm > 12 && life.dug < 1;
  if (digging) life.dug = Math.min(1, life.dug + dt / CLAM_DIG_SECONDS);
  if (caught || !settled) life.dug = 0;
  // Down it goes in little jerks, one for each pull of the foot.
  const pull = digging ? Math.max(0, Math.sin(food.clock * 1.6)) : 0;
  food.body.position.y = -CLAM_DEEPEST * life.dug;
  food.body.rotation.z = food.alive ? pull * 0.09 * Math.sin(food.clock * 0.8) : food.body.rotation.z;
  siphons.scale.setScalar(Math.max(0.01, life.out));
  siphons.visible = life.out > 0.05;
  foot.scale.set(1, 1, 1).multiplyScalar(digging ? 0.35 + 0.65 * pull : 0.01);
  foot.visible = digging;
  if (food.alive && !caught) food.setGap(0.075 * life.out);
}

registerFood('clam', {
  name: 'clam', order: 4, radius: 0.45, rest: 0.18, meal: 0.35, walk: 0, flee: 0, eatSeconds: 6,
  scale: 1.05,                         // about 10 cm across, a large hard clam
  meals: { live: ['gather', 'pull', 'gape', 'scoop', 'discard'], dead: ['gather', 'scoop', 'discard'] },
  workedInFront: true,
  pounce: true,                        // trapped under the web, though it cannot run
  discardWords: 'Dropping the empty shells',
  dead: (food) => food.open(),         // a dead one gapes
  animate: liveClam,
  build: buildClam,
});

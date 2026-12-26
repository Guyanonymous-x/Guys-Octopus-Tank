// The small fish (a silverside, V2_RESEARCH.md, section 8): a dark back, a
// bright silver band down each side and a pale belly, a forked tail and two
// small fins on its back. It keeps with others of its kind, and startled it
// bends into a C and springs away. Dead, its eyes cloud and it lies on its side.

// The body, painted in bands from back to belly.
function fishBody(paints) {
  const shape = new THREE.SphereGeometry(0.3, 28, 22);
  const points = shape.attributes.position;
  for (let index = 0; index < points.count; index++) {
    const along = points.getZ(index) / 0.3;                 // 1 the nose, -1 the tail
    const slim = along < 0 ? 1 - 0.72 * along * along : 1 - 0.18 * along ** 4;
    points.setXY(index, points.getX(index) * slim, points.getY(index) * slim);
  }
  shape.computeVertexNormals();
  const wedges = [[], [], [], []];                          // back, flank, silver band, belly
  const faces = shape.index.array;
  for (let face = 0; face < faces.length; face += 3) {
    const corners = [faces[face], faces[face + 1], faces[face + 2]];
    const high = corners.reduce((sum, corner) => sum + points.getY(corner), 0) / 0.9;
    const which = high > 0.42 ? 0 : high > 0.1 ? 1 : high > -0.17 ? 2 : 3;
    wedges[which].push(...corners);
  }
  shape.setIndex(wedges.flat());
  let start = 0;
  wedges.forEach((wedge, which) => {
    shape.addGroup(start, wedge.length, which);
    start += wedge.length;
  });
  return { shape, paints };
}

// A thin flat fin from a few corners, given as [z, y] pairs.
function fishFin(corners) {
  const outline = new THREE.Shape(corners.map(([along, high]) => new THREE.Vector2(along, high)));
  const shape = new THREE.ShapeGeometry(outline);
  shape.rotateY(-Math.PI / 2);
  return shape;
}

function buildFish(group, paint, outline) {
  const back = paint('#46697c');
  const flank = paint('#93b6c2');
  const silver = paint('#f1f6f4');
  const belly = paint('#d3e3e2');
  const fin = paint('#a7b39a');
  const black = paint('#10171d');
  const white = paint('#dfe8e4');
  fin.side = THREE.DoubleSide;

  const bend = new THREE.Group();       // the whole fish, which bends at a start
  group.add(bend);
  const { shape, paints } = fishBody([back, flank, silver, belly]);
  foodPart(bend, shape, paints, outline, { size: [0.4, 0.57, 1.82] });             // slim
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.5);
  foodPart(tail, fishFin([[0, 0.028], [-0.26, 0.17], [-0.15, 0], [-0.26, -0.17], [0, -0.028]]), fin, null);
  bend.add(tail);
  foodPart(bend, fishFin([[0.1, 0.155], [0, 0.265], [-0.06, 0.145]]), fin, null);   // two back fins
  foodPart(bend, fishFin([[-0.17, 0.12], [-0.28, 0.195], [-0.3, 0.09]]), fin, null);
  foodPart(bend, fishFin([[-0.1, -0.145], [-0.26, -0.225], [-0.31, -0.085]]), fin, null);
  const sides = [];
  const eyes = [];
  for (const side of [-1, 1]) {
    foodPart(bend, new THREE.SphereGeometry(0.056, 12, 10), white, null, { at: [side * 0.08, 0.035, 0.37], size: [0.5, 1, 1] });
    eyes.push(foodPart(bend, new THREE.SphereGeometry(0.033, 10, 8), black, null, { at: [side * 0.103, 0.035, 0.377], size: [0.5, 1, 1] }));
    // The gill cover's edge.
    foodPart(bend, new THREE.TorusGeometry(0.085, 0.006, 4, 14, Math.PI * 0.9), back, null,
      { at: [side * 0.11, -0.008, 0.25], turn: [0, Math.PI / 2, -0.45 * Math.PI] });
    const pectoral = new THREE.Group();
    pectoral.position.set(side * 0.108, -0.035, 0.2);
    foodPart(pectoral, fishFin([[0, 0], [-0.17, 0.02], [-0.11, -0.08]]), fin, null);
    bend.add(pectoral);
    sides.push({ part: pectoral, side });
  }
  foodPart(bend, new THREE.CylinderGeometry(0.008, 0.008, 0.09, 5), black, null, { at: [0, -0.04, 0.515], turn: [0, 0, Math.PI / 2] });

  group.userData.fish = { bend, tail, sides, eyes, fright: 0, start: 0, kick: 1 };
  return [{ part: tail, axis: 'y', rest: 0, swing: 0.45, phase: 0 }];
}

function liveFish(food, dt) {
  const fish = food.body.userData.fish;
  const clock = food.clock;
  const caught = food.held || food.boxed || food.dragged;
  // A fresh fright: a C-shaped bend, then the spring straight.
  if (food.alive && !caught && food.fright > fish.fright + 0.5) {
    fish.start = 0.28;
    fish.kick = Math.random() < 0.5 ? -1 : 1;
  }
  fish.fright = food.fright;
  fish.start = Math.max(0, fish.start - dt);
  const curl = fish.start > 0 ? Math.sin(Math.PI * fish.start / 0.28) * fish.kick : 0;
  const busy = caught ? 0.3 + food.struggle * 1.5 : 0.3 + Math.min(1, food.speed);
  const beat = food.alive ? Math.sin(clock * 9) * 0.45 * busy : 0;
  if (!fish.tail.userData.off) fish.tail.rotation.y = beat + curl * 1.2;
  fish.bend.rotation.y = food.alive ? -beat * 0.09 - curl * 0.5 : 0;
  fish.bend.scale.z = 1 - Math.abs(curl) * 0.14;
  for (const { part, side } of fish.sides) {
    part.rotation.y = side * (food.alive ? 0.35 + 0.3 * Math.sin(clock * 7 + side) * (food.speed < 0.6 ? 1 : 0.2) : 0.1);
  }
}

registerFood('fish', {
  name: 'small fish', order: 3, radius: 0.55, rest: 0.18, meal: 0.3, walk: 0.9, flee: 2.4, eatSeconds: 5,
  swims: true,
  deadTurn: Math.PI / 2,               // a dead one lies on its side
  dead(food) {
    food.body.rotation.z = Math.PI / 2;
    for (const eye of food.body.userData.fish.eyes) eye.material = makeFlatMaterial('#8d9a9c', { caustics: 0.25 });
  },
  animate: liveFish,
  build: buildFish,
});

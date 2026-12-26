// Two small corydoras catfish and the kuhli loach (V2_FACTS_NEW.md sections 7
// and 7b), drawn at their real length: 1 unit is about 10 cm. The loach's body
// is drawn in 30_loach.js. `reach`: how high above the bottom it takes a flake.

const FISH_LOOKS = {
  panda: {
    name: 'Panda corydoras', latin: 'Corydoras panda', length: 0.48,
    water: { temperature: [20, 25], salinity: [0, 1] },
    body: '#ecd9c8', mark: '#1b1716', fin: '#d9c9bb', hover: 0, cruise: 0.55, reach: 1,
    // where it is black: a mask over the eyes, the back fin's foot, the tail's root
    marked: (along, high) => (along > 0.42 && along < 0.74 && high > -0.15)
      || (along > -0.2 && along < 0.25 && high > 0.62) || (along < -0.62 && along > -0.92),
  },
  pygmy: {
    name: 'Pygmy corydoras', latin: 'Corydoras pygmaeus', length: 0.3,
    water: { temperature: [22, 26], salinity: [0, 1] },
    body: '#c3cfc9', mark: '#2a2d2c', fin: '#cfd8d2', hover: 1.1, cruise: 0.5, reach: 3.5,
    // one dark line down each side and a darker back
    marked: (along, high) => Math.abs(high) < 0.17 || high > 0.78,
  },
  kuhli: {
    name: 'Kuhli loach', latin: 'Pangio kuhlii', length: 1,
    water: { temperature: [23, 30], salinity: [0, 1] },
    body: '#e3a06c', mark: '#35231a', fin: '#dcc0a4', hover: 0, cruise: 0.5, reach: 0.4,
  },
};

// The body: an arched back, a flat belly, narrowing to the tail; 1 unit long.
function coryBody(look) {
  const shape = new THREE.SphereGeometry(1, 30, 22);
  const points = shape.attributes.position;
  const places = [];
  for (let index = 0; index < points.count; index++) {
    const along = points.getZ(index);                   // 1 the nose, -1 the tail
    const high = points.getY(index);
    places.push([along, high]);
    const slim = along < 0 ? 1 - 0.74 * along * along : 1 - 0.2 * along ** 4;
    const arch = high > 0 ? 1.15 + 0.2 * Math.max(0, 1 - (along - 0.15) ** 2 * 2.5) : 0.72;
    points.setXYZ(index, points.getX(index) * slim * 0.13, high * slim * arch * 0.19, along * 0.4);
  }
  shape.computeVertexNormals();
  const wedges = [[], []];
  const faces = shape.index.array;
  for (let face = 0; face < faces.length; face += 3) {
    const corners = [faces[face], faces[face + 1], faces[face + 2]];
    const along = corners.reduce((sum, corner) => sum + places[corner][0], 0) / 3;
    const high = corners.reduce((sum, corner) => sum + places[corner][1], 0) / 3;
    wedges[look.marked(along, high) ? 1 : 0].push(...corners);
  }
  shape.setIndex(wedges.flat());
  shape.addGroup(0, wedges[0].length, 0);
  shape.addGroup(wedges[0].length, wedges[1].length, 1);
  return shape;
}

// A thin flat fin from corners given as [along, high] pairs.
function coryFin(corners) {
  const shape = new THREE.ShapeGeometry(new THREE.Shape(corners.map(([along, high]) => new THREE.Vector2(along, high))));
  shape.rotateY(-Math.PI / 2);
  return shape;
}

function buildCory(look) {
  const group = new THREE.Group();
  const body = makeFlatMaterial(look.body, { caustics: 0.3 });
  const mark = makeFlatMaterial(look.mark, { caustics: 0.2 });
  const fin = makeFlatMaterial(look.fin, { side: THREE.DoubleSide, caustics: 0.2, alpha: 0.8 });
  const black = makeFlatMaterial('#0d0b0b', { caustics: 0.1 });
  const outline = makeOutlineMaterial('#231c18', 0.012);
  foodPart(group, coryBody(look), [body, mark], outline);
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.38);
  foodPart(tail, coryFin([[0.02, 0.03], [-0.19, 0.14], [-0.1, 0], [-0.19, -0.12], [0.02, -0.03]]), fin, null);
  group.add(tail);
  foodPart(group, coryFin([[0.12, 0.2], [-0.02, 0.38], [-0.11, 0.18]]), look.length > 0.4 ? mark : fin, null);
  foodPart(group, coryFin([[-0.2, -0.08], [-0.3, -0.17], [-0.31, -0.06]]), fin, null);
  const sides = [];
  for (const side of [-1, 1]) {
    foodPart(group, new THREE.SphereGeometry(0.033, 10, 8), black, null, { at: [side * 0.092, 0.055, 0.24] });
    const pectoral = new THREE.Group();
    pectoral.position.set(side * 0.09, -0.08, 0.17);
    foodPart(pectoral, coryFin([[0, 0], [-0.17, -0.01], [-0.1, -0.07]]), fin, null);
    group.add(pectoral);
    sides.push({ part: pectoral, side });
    // barbels: the feelers it roots with
    for (const [spread, droop] of [[0.35, 2.0], [0.8, 2.35]]) {
      const feeler = new THREE.CylinderGeometry(0.006, 0.003, 0.11, 4);
      feeler.translate(0, 0.055, 0);
      foodPart(group, feeler, body, null, { at: [side * 0.035, -0.07, 0.34], turn: [droop, 0, -side * spread] });
    }
  }
  group.scale.setScalar(look.length);
  return { group, tail, sides, materials: [body, mark, fin, black, outline] };
}

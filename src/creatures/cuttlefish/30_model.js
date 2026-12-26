// Its shape: a broad flat mantle with a fin down each side, a head with big
// side-set eyes, eight short arms, two hidden tentacles with suckered clubs, skin
// bumps that rise and fall, and the sand it throws over its own back. All of it
// is built at textbook size and scaled as one; +z is the way the arms point.

// Share of the mantle from the tail: half width, then height.
const CUTTLE_WIDE = [[0, 0.03], [0.04, 0.25], [0.1, 0.5], [0.2, 0.74], [0.35, 0.93], [0.5, 1], [0.68, 0.98], [0.82, 0.9], [0.93, 0.84], [1, 0.79]];
const CUTTLE_TALL = [[0, 0.05], [0.05, 0.28], [0.15, 0.57], [0.3, 0.83], [0.5, 0.98], [0.66, 1], [0.82, 0.96], [0.93, 0.89], [1, 0.82]];
// Share of the head from the neck: half width, top, bottom.
const CUTTLE_HEAD = [[0, 0.42, 0.3, 0.19], [0.25, 0.45, 0.33, 0.21], [0.5, 0.43, 0.32, 0.21], [0.72, 0.35, 0.25, 0.18], [0.88, 0.27, 0.19, 0.15], [1, 0.2, 0.13, 0.12]];

const CUTTLE_ARM_RINGS = 11;
const CUTTLE_ARM_SIDES = 8;
const CUTTLE_CLUB_RINGS = 17;
const CUTTLE_FIN_STATIONS = 42;
// The four pairs of arms: how far round from the top of the mouth, in radians.
const CUTTLE_ARM_ANGLES = [0.42, 1.18, 1.92, 2.7];
const CUTTLE_ARMS = CUTTLE_ARM_ANGLES.flatMap((angle, pair) => [-1, 1].map((side) => ({
  pair, side,
  radial: new THREE.Vector3(side * Math.sin(angle), Math.cos(angle), 0),
  base: new THREE.Vector3(side * Math.sin(angle) * 0.14, Math.cos(angle) * 0.12 - 0.02, 1.4),
})));
const CUTTLE_OUTLINE = '#241710';

// A smooth curve through a table whose first column is where along it.
function cuttleCurve(table, at, column = 1) {
  let index = 0;
  while (index < table.length - 2 && at > table[index + 1][0]) index++;
  const from = table[index];
  const to = table[index + 1];
  const before = table[Math.max(0, index - 1)];
  const after = table[Math.min(table.length - 1, index + 2)];
  const span = to[0] - from[0];
  const part = clamp((at - from[0]) / span, 0, 1);
  const slopeFrom = (to[column] - before[column]) / Math.max(1e-6, to[0] - before[0]) * span;
  const slopeTo = (after[column] - from[column]) / Math.max(1e-6, after[0] - from[0]) * span;
  const squared = part * part;
  const cubed = squared * part;
  return (2 * cubed - 3 * squared + 1) * from[column] + (cubed - 2 * squared + part) * slopeFrom
    + (3 * squared - 2 * cubed) * to[column] + (cubed - squared) * slopeTo;
}

// A point on the mantle: `along` from tail (0) to collar (1), `angle` round it
// (0 the right side, a quarter turn the top).
function cuttleMantlePoint(along, angle, out) {
  const wide = cuttleCurve(CUTTLE_WIDE, along) * CUTTLE_SHAPE.halfWidth;
  const tall = cuttleCurve(CUTTLE_TALL, along);
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  out.x = wide * Math.sign(cosine) * Math.abs(cosine) ** 0.82;
  out.y = tall * (sine > 0 ? CUTTLE_SHAPE.top : CUTTLE_SHAPE.bottom) * Math.sign(sine) * Math.abs(sine) ** 0.9;
  // The collar juts forward in a point on the back, over the head.
  out.z = lerp(CUTTLE_SHAPE.rear, CUTTLE_SHAPE.front, along) + Math.max(0, sine) ** 6 * 0.17 * smooth(0.86, 1, along);
  return out;
}

function cuttleHeadPoint(along, angle, out) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  out.x = cuttleCurve(CUTTLE_HEAD, along, 1) * cosine;
  out.y = cuttleCurve(CUTTLE_HEAD, along, sine > 0 ? 2 : 3) * sine - 0.01;
  out.z = lerp(CUTTLE_SHAPE.headFrom, CUTTLE_SHAPE.headTo, along);
  return out;
}

// A closed skin over rings of points, with its pattern and belly marked.
function cuttleLoft(rings, around, pointAt) {
  const count = rings * around + 2;
  const positions = new Float32Array(count * 3);
  const oral = new Float32Array(count);
  const indices = [];
  const point = new THREE.Vector3();
  const middles = [new THREE.Vector3(), new THREE.Vector3()];
  for (let ring = 0; ring < rings; ring++) {
    for (let step = 0; step < around; step++) {
      const angle = step / around * TAU;
      const vertex = ring * around + step;
      pointAt(ring / (rings - 1), angle, point).toArray(positions, vertex * 3);
      oral[vertex] = smooth(0.05, 0.55, -Math.sin(angle));
      if (ring === 0) middles[0].addScaledVector(point, 1 / around);
      if (ring === rings - 1) middles[1].addScaledVector(point, 1 / around);
      if (ring === rings - 1) continue;
      const next = ring * around + (step + 1) % around;
      indices.push(vertex, next, vertex + around, next, next + around, vertex + around);
    }
  }
  for (let step = 0; step < around; step++) {
    const next = (step + 1) % around;
    indices.push(count - 2, next, step);
    indices.push(count - 1, (rings - 1) * around + step, (rings - 1) * around + next);
  }
  middles[0].toArray(positions, (count - 2) * 3);
  middles[1].toArray(positions, (count - 1) * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  cuttleSkinAttributes(geometry, { skin: (at) => [at.x, at.y, at.z] });
  geometry.setAttribute('oral', new THREE.BufferAttribute(oral, 1));
  return geometry;
}

// The pupil: a W in bright light, seen on the front of the eyeball.
function cuttlePupilW(radius) {
  const curve = new THREE.CatmullRomCurve3(
    [[-0.7, 0.3], [-0.38, -0.22], [0, 0.14], [0.38, -0.22], [0.7, 0.3]].map(([across, up]) => new THREE.Vector3(across, up, 0)),
    false, 'catmullrom', 0.22);
  const steps = 40;
  const positions = [];
  const indices = [];
  for (let step = 0; step <= steps; step++) {
    const share = step / steps;
    const point = curve.getPoint(share);
    const tangent = curve.getTangent(share);
    const wide = 0.07 + 0.045 * Math.sin(Math.PI * share);
    for (const side of [-1, 1]) {
      const across = point.x - tangent.y * wide * side;
      const up = point.y + tangent.x * wide * side;
      positions.push(Math.sin(across) * Math.cos(up) * radius, Math.sin(up) * radius, Math.cos(across) * Math.cos(up) * radius);
    }
    if (step < steps) {
      const vertex = step * 2;
      indices.push(vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

const cuttleScratch = {
  point: new THREE.Vector3(), other: new THREE.Vector3(), third: new THREE.Vector3(),
  tangent: new THREE.Vector3(), first: new THREE.Vector3(), second: new THREE.Vector3(),
  dummy: new THREE.Object3D(), matrix: new THREE.Matrix4(), turn: new THREE.Quaternion(),
};

// A tube along points, its ring normal turned away from the mouth.
function cuttleTube(array, normals, start, points, outward, radiusAt, flatten) {
  const { tangent, first, second } = cuttleScratch;
  const last = points.length - 1;
  for (let ring = 0; ring <= last; ring++) {
    tangent.subVectors(points[Math.min(last, ring + 1)], points[Math.max(0, ring - 1)]);
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 0, 1);
    tangent.normalize();
    first.copy(outward).addScaledVector(tangent, -outward.dot(tangent));
    if (first.lengthSq() < 1e-6) first.set(tangent.z, tangent.x, tangent.y).addScaledVector(tangent, -first.dot(tangent));
    first.normalize();
    second.crossVectors(tangent, first);
    const radius = radiusAt(ring / last);
    for (let side = 0; side < CUTTLE_ARM_SIDES; side++) {
      const angle = side / CUTTLE_ARM_SIDES * TAU;
      const across = Math.cos(angle) * radius;
      const along = Math.sin(angle) * radius * flatten;
      const vertex = (start + ring * CUTTLE_ARM_SIDES + side) * 3;
      array[vertex] = points[ring].x + first.x * across + second.x * along;
      array[vertex + 1] = points[ring].y + first.y * across + second.y * along;
      array[vertex + 2] = points[ring].z + first.z * across + second.z * along;
      const lean = Math.cos(angle) * flatten;
      const sway = Math.sin(angle);
      const length = Math.hypot(lean, sway) || 1;
      normals[vertex] = (first.x * lean + second.x * sway) / length;
      normals[vertex + 1] = (first.y * lean + second.y * sway) / length;
      normals[vertex + 2] = (first.z * lean + second.z * sway) / length;
    }
  }
  // The tip is closed to a point.
  const tip = (start + points.length * CUTTLE_ARM_SIDES) * 3;
  points[last].toArray(array, tip);
  tangent.subVectors(points[last], points[last - 1]).normalize().toArray(normals, tip);
}

// The indices and pattern attributes for `count` tubes of this many rings.
function cuttleTubeGeometry(count, rings, place) {
  const each = rings * CUTTLE_ARM_SIDES + 1;
  const total = count * each;
  const skin = new Float32Array(total * 3);
  const oral = new Float32Array(total);
  const tone = new Float32Array(total);
  const thick = new Float32Array(total);
  const indices = [];
  for (let tube = 0; tube < count; tube++) {
    const start = tube * each;
    for (let ring = 0; ring < rings; ring++) {
      const share = ring / (rings - 1);
      for (let side = 0; side < CUTTLE_ARM_SIDES; side++) {
        const angle = side / CUTTLE_ARM_SIDES * TAU;
        const vertex = start + ring * CUTTLE_ARM_SIDES + side;
        const about = place(tube, share);
        skin.set([Math.sin(angle) * 0.07 + about.across, 0, about.along], vertex * 3);
        oral[vertex] = Math.cos(angle) < -0.5 ? 0.86 : 0;
        tone[vertex] = about.tone;
        thick[vertex] = 1 - share * 0.7;
        const next = start + ring * CUTTLE_ARM_SIDES + (side + 1) % CUTTLE_ARM_SIDES;
        if (ring < rings - 1) {
          indices.push(vertex, next, vertex + CUTTLE_ARM_SIDES, next, next + CUTTLE_ARM_SIDES, vertex + CUTTLE_ARM_SIDES);
        } else indices.push(vertex, next, start + each - 1);
      }
    }
    const about = place(tube, 1);
    skin.set([about.across, 0, about.along], (start + each - 1) * 3);
    tone[start + each - 1] = about.tone;
    thick[start + each - 1] = 0.3;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('skin', new THREE.BufferAttribute(skin, 3));
  geometry.setAttribute('oral', new THREE.BufferAttribute(oral, 1));
  geometry.setAttribute('tone', new THREE.BufferAttribute(tone, 1));
  geometry.setAttribute('thick', new THREE.BufferAttribute(thick, 1));
  geometry.userData.each = each;
  return geometry;
}

const cuttleArmRadius = (share) => CUTTLE_SHAPE.armRadius * (1 - share) ** 0.85 + 0.012;
// A thin stalk that ends in a broad club.
const cuttleClubRadius = (share) => (share < 0.72 ? 0.04 : 0.04 + 0.065 * Math.sin(Math.PI * Math.min(1, (share - 0.72) / 0.3)) - 0.028 * smooth(0.9, 1, share));

class CuttleShape {
  constructor(scene, palette, traits, seed) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.uniforms = cuttleSkinUniforms(palette);
    this.skin = cuttleSkinMaterial(this.uniforms);
    this.sheet = cuttleSkinMaterial(this.uniforms, THREE.DoubleSide);
    this.outline = makeOutlineMaterial(CUTTLE_OUTLINE, 0.038);
    this.materials = [this.skin, this.sheet, this.outline];
    this.traits = traits;
    this.random = seededRandom(seed * 131 + 7);

    this.trunk = new THREE.Group();             // the mantle and what rides on it
    this.root.add(this.trunk);
    this.covered(cuttleLoft(40, 38, cuttleMantlePoint), this.trunk);
    this.covered(cuttleLoft(18, 26, cuttleHeadPoint), this.root);
    this.buildEyes();
    this.buildFunnel();
    this.buildFins();
    this.buildArms();
    this.buildPapillae();
    this.buildSand();
    this.papillae = -1;
    this.sand = -1;
    this.setPapillae(0.2);
    this.setSand(0);
  }

  // A skinned part with its dark outline.
  covered(geometry, parent, rim = true) {
    const mesh = new THREE.Mesh(geometry, this.skin);
    mesh.frustumCulled = false;
    if (rim) {
      const edge = new THREE.Mesh(geometry, this.outline);
      edge.frustumCulled = false;
      mesh.add(edge);
    }
    parent.add(mesh);
    return mesh;
  }

  // A part with one place on the pattern, as a lid or a ring round the eye.
  patch(geometry, at, parent, outline = false, shade = null) {
    cuttleSkinAttributes(geometry, { skin: (point) => [at.x + point.x * 0.4, at.y + point.y * 0.4, at.z + point.z * 0.4], thick: shade ?? 0.6 });
    return this.covered(geometry, parent, outline);
  }

  flat(colour, options = {}) {
    const material = makeFlatMaterial(colour, { caustics: 0.2, ...options });
    this.materials.push(material);
    return material;
  }

  plain(colour) {
    const material = new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide });
    this.materials.push(material);
    return material;
  }

  buildEyes() {
    const radius = CUTTLE_SHAPE.eye;
    const iris = this.flat('#d9d0a0', { accent: '#b7a15a', speckle: 14 });
    const black = this.plain('#100b08');
    const white = this.plain('#ffffff');
    const wShape = cuttlePupilW(radius * 1.014);
    this.eyes = [-1, 1].map((side) => {
      const at = new THREE.Vector3(side * 0.39, 0.12, 1.04);
      const socket = new THREE.Group();
      socket.position.copy(at);
      const out = new THREE.Vector3(side * 0.9, 0.24, 0.36).normalize();
      const level = new THREE.Vector3().crossVectors(AXIS_UP, out).normalize();
      socket.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(level, new THREE.Vector3().crossVectors(out, level), out));
      this.root.add(socket);

      const mound = this.patch(new THREE.SphereGeometry(radius * 1.24, 22, 16), at, socket, true, 0.9);
      mound.position.z = -radius * 0.5;

      const ball = new THREE.Group();
      socket.add(ball);
      ball.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 26, 18), iris));
      const slit = new THREE.Mesh(wShape, black);
      const round = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.012, 22, 8, 0, TAU, 0, 0.5), black);
      round.geometry.rotateX(Math.PI / 2);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.11, 8, 6), white);
      shine.position.set(-radius * 0.4, radius * 0.52, radius * 0.8);
      ball.add(slit, round, shine);
      round.visible = false;

      const lids = [0, 1].map((lower) => {
        const hinge = new THREE.Group();
        socket.add(hinge);
        this.patch(new THREE.SphereGeometry(radius * 1.07, 26, 10, 0, TAU, lower ? Math.PI / 2 : 0, Math.PI / 2), at, hinge, false);
        return hinge;
      });
      const crease = new THREE.TorusGeometry(radius * 1.085, radius * 0.045, 6, 24, 2.4);
      crease.rotateZ((Math.PI - 2.4) / 2);
      crease.rotateX(Math.PI / 2);
      const line = new THREE.Mesh(crease, black);
      line.rotation.x = 0.33;
      socket.add(line);
      return { side, at, socket, ball, slit, round, lids, line, look: new THREE.Vector3(0, 0, 1) };
    });
  }

  // `target` is in the body's own space; `lid` 0 open to 1 shut; `dim` 1 = dark.
  drawEyes(target, lid, dim, dt) {
    for (const eye of this.eyes) {
      const wanted = cuttleScratch.point.subVectors(target, eye.at)
        .applyQuaternion(cuttleScratch.turn.copy(eye.socket.quaternion).invert()).normalize();
      const away = Math.acos(clamp(wanted.z, -1, 1));
      // It turns far forward to look with both eyes, but not all the way back.
      if (away > 0.85) wanted.lerp(cuttleScratch.other.set(0, 0, 1), clamp(1 - 0.85 / away, 0, 1)).normalize();
      if (away > 2.4) wanted.set(0, 0, 1);
      eye.look.lerp(wanted, ease(10, dt)).normalize();
      // The W stays level with the body.
      const up = cuttleScratch.other.set(0, 1, 0).applyQuaternion(cuttleScratch.turn.copy(eye.socket.quaternion).invert());
      const right = cuttleScratch.third.crossVectors(up, eye.look).normalize();
      up.crossVectors(eye.look, right).normalize();
      eye.ball.quaternion.setFromRotationMatrix(cuttleScratch.matrix.makeBasis(right, up, eye.look));
      eye.round.visible = dim > 0.5;
      eye.slit.visible = dim <= 0.5;
      eye.ball.visible = lid < 0.97;
      eye.lids[0].rotation.x = -0.8 + 1.14 * lid;
      eye.lids[1].rotation.x = 0.95 - 0.62 * lid;
      eye.line.visible = lid > 0.85;
    }
  }

  // A short cone under the head, mostly tucked in.
  buildFunnel() {
    const outline = [[0.15, 0], [0.13, 0.1], [0.1, 0.21], [0.075, 0.29], [0.068, 0.32], [0.05, 0.325], [0.036, 0.29]];
    const geometry = new THREE.LatheGeometry(outline.map(([wide, along]) => new THREE.Vector2(wide, along)), 16);
    this.funnel = new THREE.Group();
    this.funnel.position.set(0, -0.15, 0.8);
    this.root.add(this.funnel);
    cuttleSkinAttributes(geometry, { skin: (point) => [point.x, -0.3, 0.9 + point.y], oral: () => 0.55, thick: 0.6 });
    this.covered(geometry, this.funnel);
    this.funnelAim = new THREE.Vector3(0, -0.25, 1).normalize();
  }

  aimFunnel(direction, dt) {
    this.funnelAim.lerp(direction, ease(8, dt)).normalize();
    this.funnel.quaternion.setFromUnitVectors(AXIS_UP, this.funnelAim);
  }

  buildFins() {
    const columns = 3;
    this.fins = [-1, 1].map((side) => {
      const total = CUTTLE_FIN_STATIONS * columns;
      const skin = new Float32Array(total * 3);
      const indices = [];
      const point = new THREE.Vector3();
      for (let station = 0; station < CUTTLE_FIN_STATIONS; station++) {
        cuttleMantlePoint(lerp(0.035, 0.97, station / (CUTTLE_FIN_STATIONS - 1)), side > 0 ? 0 : Math.PI, point);
        for (let column = 0; column < columns; column++) {
          const vertex = station * columns + column;
          skin.set([point.x + side * column * 0.08, column / (columns - 1), point.z], vertex * 3);
          if (station < CUTTLE_FIN_STATIONS - 1 && column < columns - 1) {
            indices.push(vertex, vertex + columns, vertex + 1, vertex + 1, vertex + columns, vertex + columns + 1);
          }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setIndex(indices);
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage));
      geometry.setAttribute('skin', new THREE.BufferAttribute(skin, 3));
      geometry.setAttribute('oral', new THREE.BufferAttribute(new Float32Array(total), 1));
      geometry.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(total).fill(3), 1));
      const mesh = new THREE.Mesh(geometry, this.sheet);
      mesh.frustumCulled = false;
      this.trunk.add(mesh);
      const edgeGeometry = new THREE.BufferGeometry();
      edgeGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CUTTLE_FIN_STATIONS * 3), 3).setUsage(THREE.DynamicDrawUsage));
      this.edgeMaterial ??= new THREE.LineBasicMaterial({ color: CUTTLE_OUTLINE });
      const edge = new THREE.Line(edgeGeometry, this.edgeMaterial);
      edge.frustumCulled = false;
      this.trunk.add(edge);
      return { side, geometry, edgeGeometry };
    });
    this.materials.push(this.edgeMaterial);
    this.drawFins([0, 0], 0.05, 0);
  }

  // `phases` one per side, `wave` how high the ripple is, `flare` how spread.
  drawFins(phases, wave, flare) {
    const width = CUTTLE_SHAPE.finWidth * this.traits.finWidth;
    const point = cuttleScratch.point;
    this.fins.forEach((fin, place) => {
      const array = fin.geometry.attributes.position.array;
      const edge = fin.edgeGeometry.attributes.position.array;
      for (let station = 0; station < CUTTLE_FIN_STATIONS; station++) {
        const share = station / (CUTTLE_FIN_STATIONS - 1);
        cuttleMantlePoint(lerp(0.035, 0.97, share), fin.side > 0 ? 0 : Math.PI, point);
        const ends = smooth(0, 0.1, share) * smooth(1, 0.93, share) * 0.75 + 0.25;
        const out = width * ends * (1 + 0.45 * flare);
        const ripple = Math.sin(phases[place] - station * 0.5) * wave * ends;
        const at = station * 9;
        array[at] = point.x * 0.93;
        array[at + 1] = 0.005;
        array[at + 2] = point.z;
        array[at + 3] = point.x + fin.side * out * 0.45;
        array[at + 4] = ripple * 0.42 - 0.005;
        array[at + 5] = point.z;
        array[at + 6] = point.x + fin.side * out * (1 - Math.abs(ripple) * 0.8);
        array[at + 7] = ripple - 0.025;
        array[at + 8] = point.z;
        edge.set([array[at + 6], array[at + 7], array[at + 8]], station * 3);
      }
      fin.geometry.attributes.position.needsUpdate = true;
      fin.edgeGeometry.attributes.position.needsUpdate = true;
      fin.geometry.computeVertexNormals();
    });
  }

  buildArms() {
    this.armGeometry = cuttleTubeGeometry(CUTTLE_ARMS.length, CUTTLE_ARM_RINGS, (tube, share) => ({
      across: CUTTLE_ARMS[tube].side * (0.1 + CUTTLE_ARMS[tube].pair * 0.13), along: 1.42 + share * 1.1, tone: CUTTLE_ARMS[tube].pair === 0 ? 1 : 2,
    }));
    this.covered(this.armGeometry, this.root);
    this.clubGeometry = cuttleTubeGeometry(2, CUTTLE_CLUB_RINGS, (tube, share) => ({ across: tube ? 0.1 : -0.1, along: 1.42 + share * 2, tone: 2 }));
    this.clubs = this.covered(this.clubGeometry, this.root);
    this.clubs.visible = false;
    const cup = new THREE.SphereGeometry(1, 8, 6);
    this.suckers = new THREE.InstancedMesh(cup, this.flat('#efe2cc'), CUTTLE_ARMS.length * 6 + 16);
    this.suckers.frustumCulled = false;
    this.root.add(this.suckers);
  }

  setSucker(index, point, outward, size) {
    const dummy = cuttleScratch.dummy;
    dummy.position.copy(point).addScaledVector(outward, -size * 1.9);
    dummy.quaternion.setFromUnitVectors(AXIS_UP, outward);
    dummy.scale.set(size, size * 0.55, size);
    dummy.updateMatrix();
    this.suckers.setMatrixAt(index, dummy.matrix);
  }

  // `arms`: for each, its points from the mouth out. `clubs`: the two tentacles'
  // points, or null while they are tucked away.
  drawArms(arms, clubs) {
    const position = this.armGeometry.attributes.position;
    const normal = this.armGeometry.attributes.normal;
    const each = this.armGeometry.userData.each;
    let sucker = 0;
    arms.forEach((points, index) => {
      const arm = CUTTLE_ARMS[index];
      const broad = arm.pair === 3 ? 1.35 : 1;   // the lowest pair is flattened, the "shovel"
      cuttleTube(position.array, normal.array, index * each, points, arm.radial, cuttleArmRadius, broad);
      for (let cupNumber = 0; cupNumber < 6; cupNumber++) {
        const ring = 2 + cupNumber + (cupNumber > 3 ? 1 : 0);
        this.setSucker(sucker++, points[Math.min(ring, points.length - 1)], arm.radial, cuttleArmRadius(ring / (CUTTLE_ARM_RINGS - 1)) * 0.52);
      }
    });
    position.needsUpdate = true;
    normal.needsUpdate = true;
    this.clubs.visible = !!clubs;
    if (clubs) {
      const clubPosition = this.clubGeometry.attributes.position;
      const clubNormal = this.clubGeometry.attributes.normal;
      clubs.forEach((points, index) => {
        const outward = cuttleScratch.third.set(index ? 0.6 : -0.6, 0.8, 0).normalize().clone();
        cuttleTube(clubPosition.array, clubNormal.array, index * this.clubGeometry.userData.each, points, outward, cuttleClubRadius, 1.5);
        for (let cupNumber = 0; cupNumber < 8; cupNumber++) {
          const ring = CUTTLE_CLUB_RINGS - 5 + Math.floor(cupNumber / 2);
          const spread = cuttleScratch.other.set(cupNumber % 2 ? 0.035 : -0.035, 0, 0).add(points[ring]);
          this.setSucker(sucker++, spread, outward, 0.022);
        }
      });
      clubPosition.needsUpdate = true;
      clubNormal.needsUpdate = true;
    }
    this.suckers.count = sucker;
    this.suckers.instanceMatrix.needsUpdate = true;
  }

  // Skin bumps (papillae): small cones that lie flat or stand up.
  buildPapillae() {
    const spots = [];
    const point = new THREE.Vector3();
    const addAt = (pointAt, along, angle, height, radius) => {
      const at = pointAt(along, angle, new THREE.Vector3());
      const forward = pointAt(Math.min(1, along + 0.015), angle, point).clone().sub(at);
      const round = pointAt(along, angle + 0.03, point).clone().sub(at);
      const normal = round.cross(forward).normalize();
      spots.push({ at, normal, height, radius });
    };
    for (let made = 0; made < 90; made++) {
      const along = 0.08 + this.random() * 0.84;
      const angle = 0.35 + this.random() * (Math.PI - 0.7);
      const big = made < 10;
      addAt(cuttleMantlePoint, along, angle, (big ? 0.15 : 0.05 + this.random() * 0.05), big ? 0.045 : 0.026);
    }
    for (let made = 0; made < 12; made++) {
      addAt(cuttleHeadPoint, 0.15 + this.random() * 0.7, 0.7 + this.random() * 1.75, made < 4 ? 0.13 : 0.06, 0.028);
    }
    this.bumps = spots;
    const each = 6;
    const total = spots.length * each;
    const skin = new Float32Array(total * 3);
    const indices = [];
    spots.forEach((spot, index) => {
      for (let vertex = 0; vertex < each; vertex++) {
        skin.set([spot.at.x + (vertex === 5 ? 0.04 : 0), spot.at.y, spot.at.z + (vertex === 5 ? 0.04 : 0)], (index * each + vertex) * 3);
      }
      for (let side = 0; side < 5; side++) indices.push(index * each + side, index * each + (side + 1) % 5, index * each + 5);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('skin', new THREE.BufferAttribute(skin, 3));
    geometry.setAttribute('oral', new THREE.BufferAttribute(new Float32Array(total), 1));
    geometry.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(total), 1));
    this.bumpGeometry = geometry;
    const mesh = new THREE.Mesh(geometry, this.sheet);
    mesh.frustumCulled = false;
    this.trunk.add(mesh);
  }

  setPapillae(amount) {
    if (Math.abs(amount - this.papillae) < 0.03) return;
    this.papillae = amount;
    const stand = clamp(amount * this.traits.bumps, 0, 1.6);
    const position = this.bumpGeometry.attributes.position;
    const array = position.array;
    const across = cuttleScratch.first;
    const up = cuttleScratch.second;
    this.bumps.forEach((spot, index) => {
      across.set(spot.normal.z, spot.normal.x, spot.normal.y).addScaledVector(spot.normal, -across.dot(spot.normal)).normalize();
      up.crossVectors(spot.normal, across);
      const radius = spot.radius * Math.min(1, stand * 2.5);
      for (let side = 0; side < 5; side++) {
        const angle = side / 5 * TAU;
        const vertex = (index * 6 + side) * 3;
        for (let axis = 0; axis < 3; axis++) {
          array[vertex + axis] = spot.at.getComponent(axis) - spot.normal.getComponent(axis) * 0.008
            + (across.getComponent(axis) * Math.cos(angle) + up.getComponent(axis) * Math.sin(angle)) * radius;
        }
      }
      const tip = (index * 6 + 5) * 3;
      for (let axis = 0; axis < 3; axis++) array[tip + axis] = spot.at.getComponent(axis) + spot.normal.getComponent(axis) * (spot.height * stand - 0.008);
    });
    position.needsUpdate = true;
    this.bumpGeometry.computeVertexNormals();
  }

  // A thin dusting of grains raked over its back and round its edges while it is
  // buried: patches of skin still show, and the eyes stay clear.
  buildSand() {
    const count = 330;
    this.grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), this.flat('#e6cf96', { accent: '#c2a86e', speckle: 14, caustics: 0.7 }), count);
    this.grains.frustumCulled = false;
    this.trunk.add(this.grains);
    const point = new THREE.Vector3();
    this.grainAt = Array.from({ length: count }, (unused, index) => {
      const part = index % 33;
      const angle = 0.3 + this.random() * (Math.PI - 0.6);
      if (part === 0) cuttleHeadPoint(this.random() * 0.25, 1.1 + this.random() * 0.9, point);
      else if (part < 9) {                        // drifted up against its sides, over the fins
        cuttleMantlePoint(0.05 + this.random() * 0.9, index % 2 ? 0 : Math.PI, point);
        point.x *= 1.04 + this.random() * 0.3;
        point.y = -0.02 + this.random() * 0.08;
      } else cuttleMantlePoint(0.05 + this.random() * 0.93, angle, point);
      return { at: point.clone(), size: 0.016 + this.random() ** 2 * 0.045, turn: this.random() * TAU, from: this.random() * 0.75 };
    });
  }

  setSand(cover) {
    if (Math.abs(cover - this.sand) < 0.01) return;
    this.sand = cover;
    const dummy = cuttleScratch.dummy;
    this.grainAt.forEach((grain, index) => {
      const size = grain.size * clamp((cover - grain.from) * 4, 0, 1);
      dummy.position.copy(grain.at);
      dummy.position.y += size * 0.1;
      dummy.rotation.set(0, grain.turn, 0);
      dummy.scale.set(size * 1.5, size * 0.3, size * 1.2);
      dummy.updateMatrix();
      this.grains.setMatrixAt(index, dummy.matrix);
    });
    this.grains.instanceMatrix.needsUpdate = true;
    this.grains.visible = cover > 0.01;
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((part) => part.geometry?.dispose());
    for (const material of this.materials) material.dispose();
  }
}

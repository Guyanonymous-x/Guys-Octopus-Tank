// How a purple sea urchin looks. Everything here is in "shell radii": the shell
// is 1 wide each way, and the whole group is scaled to the animal's size. So one
// set of shapes serves every urchin. Up (+Y) is the side away from the mouth.
const URCHIN_TOP = 0.62;               // the dome above the middle
const URCHIN_UNDER = 0.38;             // the flatter underside below it
const URCHIN_LIFT = 0.7;               // the middle stands this high over what it walks on
const SPINE_LONG = 0.75;               // shorter than half the shell's width, as the real one's are

// A point on the flattened shell: `lat` from the mouth (-90) to the top (90), `lon` round it.
function urchinShellPoint(lat, lon, target = new THREE.Vector3()) {
  const flat = Math.cos(lat);
  return target.set(flat * Math.sin(lon), Math.sin(lat) * (lat >= 0 ? URCHIN_TOP : URCHIN_UNDER), flat * Math.cos(lon));
}
const urchinShellNormal = (point, target = new THREE.Vector3()) => {
  const height = point.y >= 0 ? URCHIN_TOP : URCHIN_UNDER;
  return target.set(point.x, point.y / (height * height), point.z).normalize();
};

// Squashes a ball of radius 1 into the shell's shape, a little fatter by `grow`.
function urchinFlatten(geometry, grow = 1) {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const point = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index);
    point.y *= point.y >= 0 ? URCHIN_TOP : URCHIN_UNDER;
    urchinShellNormal(point, out);
    point.multiplyScalar(grow);
    position.setXYZ(index, point.x, point.y, point.z);
    normal.setXYZ(index, out.x, out.y, out.z);
  }
  return geometry;
}

// Several indexed shapes as one, so that they are drawn in one go.
function urchinMerge(list) {
  const positions = [];
  const normals = [];
  const indices = [];
  let offset = 0;
  for (const geometry of list) {
    positions.push(...geometry.attributes.position.array);
    normals.push(...geometry.attributes.normal.array);
    for (const index of geometry.index.array) indices.push(index + offset);
    offset += geometry.attributes.position.count;
    geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setIndex(indices);
  return merged;
}

let urchinShapes = null;               // made once, shared by all, kept
function urchinShapesOnce() {
  if (urchinShapes) return urchinShapes;
  const shell = urchinFlatten(new THREE.SphereGeometry(1, 30, 18));
  fillAttribute(shell, 'thick', 1, () => 1);
  // The five narrow strips the tube feet come out of, between the spiny bands.
  const stripes = urchinMerge([0, 1, 2, 3, 4].map((place) => urchinFlatten(
    new THREE.SphereGeometry(1, 4, 18, place / 5 * TAU + Math.PI / 2 - 0.16, 0.32), 1.012)));
  const mouth = new THREE.CircleGeometry(0.36, 20);
  mouth.rotateX(Math.PI / 2);
  mouth.translate(0, -URCHIN_UNDER - 0.006, 0);
  // Five white teeth: the tips of the jaw.
  const teeth = urchinMerge([0, 1, 2, 3, 4].map((place) => {
    const tooth = new THREE.ConeGeometry(0.05, 0.2, 5);
    tooth.rotateX(Math.PI);
    tooth.translate(0, -0.09, 0);
    const angle = place / 5 * TAU + TAU / 10;
    const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle)), 0.42);
    tooth.applyQuaternion(lean);
    tooth.translate(Math.sin(angle) * 0.1, -URCHIN_UNDER, Math.cos(angle) * 0.1);
    return tooth;
  }));
  // Each of these stands on its own foot at the middle and points up, 1 long, 1 thick.
  const upright = (geometry) => { geometry.translate(0, 0.5, 0); return geometry; };
  urchinShapes = {
    shell, stripes, mouth, teeth,
    spine: upright(new THREE.CylinderGeometry(0.2, 1, 1, 5, 2, true)),
    stem: upright(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true)),
    jaw: upright(new THREE.ConeGeometry(1, 1, 4)),
    sucker: new THREE.CylinderGeometry(1, 0.7, 0.7, 7),
  };
  return urchinShapes;
}

// Where the spines, feet and pincers sit. No two animals are quite alike.
function urchinLayout(seed) {
  const random = seededRandom(seed * 613 + 7);
  const spines = [];
  const small = [];
  const feet = [];
  const pincers = [];
  const degrees = Math.PI / 180;
  const stud = (list, lat, lon, length, thick) => {
    const base = urchinShellPoint(lat * degrees, lon);
    const dir = urchinShellNormal(base);
    dir.x += (random() - 0.5) * 0.3;
    dir.y += (random() - 0.5) * 0.3;
    dir.z += (random() - 0.5) * 0.3;
    dir.normalize();
    list.push({
      base: base.multiplyScalar(0.97), dir, length: length * (0.82 + random() * 0.33), thick, phase: random() * TAU,
      side: new THREE.Vector3().crossVectors(dir, AXIS_UP).lengthSq() > 0.01
        ? new THREE.Vector3().crossVectors(dir, AXIS_UP).normalize() : new THREE.Vector3(1, 0, 0),
    });
  };
  for (let band = 0; band < 5; band++) {
    const middle = band / 5 * TAU + TAU / 10;
    // Three rows of long spines and two of short ones make each broad band.
    [-52, -31, -11, 9, 29, 49, 68].forEach((lat, row) => {
      for (const column of [-1.5, -0.5, 0.5, 1.5]) {
        if (lat > 55 && Math.abs(column) > 1) continue;    // the rows close up toward the top
        const turn = (column * 10.5 + (row % 2 ? 2.6 : -2.6)) * degrees;
        stud(spines, lat + (Math.abs(column) < 1 ? 6 : 0), middle + turn, SPINE_LONG * (lat > 55 ? 0.82 : lat < -40 ? 0.75 : 1), 0.07);
      }
    });
    [-62, -42, -21, -1, 19, 39, 59, 78].forEach((lat, row) => {
      for (const column of [-1, 1]) stud(small, lat, middle + (column * 7.5 + (row % 2 ? 2 : -2)) * degrees, SPINE_LONG * 0.55, 0.048);
    });
    for (let extra = 0; extra < 4; extra++) stud(small, -30 + extra * 28, middle + (extra % 2 ? 22 : -22) * degrees, SPINE_LONG * 0.42, 0.04);
    // Two rows of tube feet down each narrow strip.
    for (const column of [-1, 1]) {
      [-64, -48, -32, -15, 3, 24, 46, 68].forEach((lat) => {
        const lon = band / 5 * TAU + column * 6 * degrees;
        const base = urchinShellPoint((lat + column * 3) * degrees, lon);
        const dir = urchinShellNormal(base);
        const flat = new THREE.Vector3(Math.sin(lon), 0, Math.cos(lon));
        feet.push({ base, dir, flat, phase: random() * TAU, rate: 0.35 + random() * 0.6 });
      });
    }
  }
  for (let count = 0; count < 34; count++) {
    const lat = (-20 + random() * 100) * degrees;
    const base = urchinShellPoint(lat, random() * TAU);
    pincers.push({ base, dir: urchinShellNormal(base), phase: random() * TAU });
  }
  return { spines, small, feet, pincers };
}

const urchinDraw = {
  matrix: new THREE.Matrix4(), turn: new THREE.Quaternion(), size: new THREE.Vector3(), dir: new THREE.Vector3(),
  from: new THREE.Vector3(), mid: new THREE.Vector3(), tip: new THREE.Vector3(), head: new THREE.Vector3(), side: new THREE.Vector3(),
};

// One length of stem (or a spine) from a point along a direction.
function urchinPlace(mesh, index, from, dir, length, thick) {
  const { matrix, turn, size } = urchinDraw;
  turn.setFromUnitVectors(AXIS_UP, dir);
  matrix.compose(from, turn, size.set(thick, length, thick));
  mesh.setMatrixAt(index, matrix);
}
function urchinJoin(mesh, index, from, to, thick) {
  const dir = urchinDraw.side.subVectors(to, from);
  const length = dir.length();
  if (length < 1e-4) { urchinPlace(mesh, index, from, AXIS_UP, 0, 0); return; }
  urchinPlace(mesh, index, from, dir.divideScalar(length), length, thick);
}

class UrchinLook {
  constructor(scene, traits, seed) {
    const shapes = urchinShapesOnce();
    this.layout = urchinLayout(seed);
    const colour = (hex) => shiftColour(hex, traits.shade, traits.light);
    const paint = (hex, options = {}) => makeFlatMaterial(colour(hex), { caustics: 0.3, ...options });
    this.paints = {
      shell: paint('#48215f'), stripes: paint('#80579f'),
      spine: paint('#7d3aa6', { speckle: 11, accent: colour('#a26cc6') }),
      small: paint('#9a62ba', { speckle: 11, accent: colour('#bd93d6') }),
      foot: makeFlatMaterial('#b596c6', { caustics: 0.15 }), sucker: makeFlatMaterial('#d8c2e2', { caustics: 0.15 }),
      mouth: makeFlatMaterial('#a9718f', { caustics: 0.1, side: THREE.DoubleSide }), teeth: makeFlatMaterial('#f6f1e2', { caustics: 0 }),
      stalk: makeFlatMaterial('#c6a6d0', { caustics: 0.15 }),
    };
    this.healthy = Object.fromEntries(Object.entries(this.paints).map(([key, material]) => [key, material.uniforms.color.value.clone()]));
    this.pale = 0;

    this.group = new THREE.Group();
    this.outline = makeOutlineMaterial('#1a0926', 0.06);
    this.group.add(new THREE.Mesh(shapes.shell, this.paints.shell), new THREE.Mesh(shapes.shell, this.outline),
      new THREE.Mesh(shapes.stripes, this.paints.stripes), new THREE.Mesh(shapes.mouth, this.paints.mouth));
    this.teeth = new THREE.Mesh(shapes.teeth, this.paints.teeth);
    this.group.add(this.teeth);
    const many = (geometry, material, count) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3.5);
      this.group.add(mesh);
      return mesh;
    };
    const { spines, small, feet, pincers } = this.layout;
    this.spines = many(shapes.spine, this.paints.spine, spines.length);
    this.small = many(shapes.spine, this.paints.small, small.length);
    this.stems = many(shapes.stem, this.paints.foot, feet.length * 2);
    this.suckers = many(shapes.sucker, this.paints.sucker, feet.length);
    this.stalks = many(shapes.stem, this.paints.stalk, pincers.length);
    this.jaws = many(shapes.jaw, this.paints.stalk, pincers.length * 3);
    scene.add(this.group);
  }

  // An ill one pales toward grey.
  tint(amount) {
    if (Math.abs(amount - this.pale) < 0.02) return;
    this.pale = amount;
    const grey = new THREE.Color('#8d8690');
    for (const [key, material] of Object.entries(this.paints)) material.uniforms.color.value.copy(this.healthy[key]).lerp(grey, amount * 0.65);
  }

  // `pose` says what it is doing, in its own frame: { time, lift, ground (the
  // way out of what it stands on, or null), stride (walking phase), walking,
  // heading, alarm, alarmAt, droop, stir (righting), chew, spineLength }.
  drawSpines(pose) {
    const { time, ground, lift, alarm, alarmAt, droop, heading, stride } = pose;
    const { dir, head } = urchinDraw;
    for (const [mesh, list] of [[this.spines, this.layout.spines], [this.small, this.layout.small]]) {
      for (let index = 0; index < list.length; index++) {
        const spine = list[index];
        // They shift slowly all the time, each in its own time.
        const sway = 0.09 + pose.stir * 0.3;
        const rate = 0.33 + pose.stir * 0.9;
        dir.copy(spine.dir).addScaledVector(spine.side, Math.sin(time * rate + spine.phase) * sway);
        dir.y += Math.sin(time * rate * 0.77 + spine.phase * 2.3) * sway;
        // Walking, the lower ones push like stilts, back and forth in turn.
        if (pose.walking > 0 && spine.dir.y < 0.12) {
          const step = stride + spine.phase;
          dir.addScaledVector(heading, Math.sin(step) * 0.34 * pose.walking);
          dir.y += Math.max(0, Math.cos(step)) * 0.12 * pose.walking;
        }
        // Toward a shadow or a touch: the ones nearest that side most.
        if (alarm > 0) {
          const near = spine.dir.dot(alarmAt) + 0.45;
          if (near > 0) dir.addScaledVector(alarmAt, alarm * near * 0.85);
        }
        if (droop > 0) dir.y -= droop * 0.9;
        dir.normalize();
        let length = spine.length * pose.spineLength;
        if (ground) {
          const toward = dir.dot(ground);
          if (toward < -0.02) length = Math.min(length, Math.max(0.04, (spine.base.dot(ground) + lift) / -toward));
        }
        head.copy(spine.base);
        urchinPlace(mesh, index, head, dir, length, spine.thick);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // `tips`: where each tube foot's sucker is, in its own frame.
  drawFeet(tips) {
    const { from, mid, tip, dir } = urchinDraw;
    const { feet } = this.layout;
    for (let index = 0; index < feet.length; index++) {
      const foot = feet[index];
      tip.copy(tips[index]);
      from.copy(foot.base);
      const length = from.distanceTo(tip);
      mid.addVectors(from, tip).multiplyScalar(0.5).addScaledVector(foot.dir, Math.min(0.3, length * 0.28));
      urchinJoin(this.stems, index * 2, from, mid, 0.025);
      urchinJoin(this.stems, index * 2 + 1, mid, tip, 0.019);
      dir.subVectors(tip, mid);
      if (length < 0.05 || dir.lengthSq() < 1e-6) dir.copy(foot.dir); else dir.normalize();
      urchinPlace(this.suckers, index, tip, dir, length < 0.05 ? 0.03 : 0.048, length < 0.05 ? 0.03 : 0.05);
    }
    this.stems.instanceMatrix.needsUpdate = true;
    this.suckers.instanceMatrix.needsUpdate = true;
  }

  drawPincers(pose) {
    const { time, alarm, alarmAt } = pose;
    const { dir, tip, head, side } = urchinDraw;
    const { pincers } = this.layout;
    for (let index = 0; index < pincers.length; index++) {
      const pincer = pincers[index];
      const near = alarm > 0 ? Math.max(0, pincer.dir.dot(alarmAt) + 0.2) * alarm : 0;
      dir.copy(pincer.dir);
      dir.x += Math.sin(time * 0.6 + pincer.phase) * 0.25;
      dir.z += Math.cos(time * 0.47 + pincer.phase * 1.7) * 0.25;
      if (near > 0) dir.addScaledVector(alarmAt, near);
      dir.normalize();
      const length = 0.34 + 0.3 * Math.min(1, near);
      urchinPlace(this.stalks, index, pincer.base, dir, length, 0.02);
      tip.copy(pincer.base).addScaledVector(dir, length);
      // Three little jaws, shut until something touches that side.
      const open = 0.16 + (near > 0 ? 0.75 * Math.min(1, near) * (0.75 + 0.25 * Math.sin(time * 9 + pincer.phase)) : 0);
      side.set(dir.y, dir.z, dir.x).cross(dir).normalize();
      for (let jaw = 0; jaw < 3; jaw++) {
        head.copy(side).applyAxisAngle(dir, jaw * TAU / 3).multiplyScalar(Math.sin(open)).addScaledVector(dir, Math.cos(open)).normalize();
        urchinPlace(this.jaws, index * 3 + jaw, tip, head, 0.13, 0.036);
      }
    }
    this.stalks.instanceMatrix.needsUpdate = true;
    this.jaws.instanceMatrix.needsUpdate = true;
  }

  // The jaws open and shut as it scrapes.
  drawTeeth(chew, time) {
    const shut = chew > 0 ? 1 - 0.5 * chew * (0.5 + 0.5 * Math.sin(time * 2.4)) : 1;
    this.teeth.scale.set(shut, 1, shut);
    this.teeth.position.y = 0;
  }

  dispose() {
    this.group.removeFromParent();
    for (const mesh of [this.spines, this.small, this.stems, this.suckers, this.stalks, this.jaws]) mesh.dispose();
    for (const material of Object.values(this.paints)) material.dispose();
    this.outline.dispose();
  }
}

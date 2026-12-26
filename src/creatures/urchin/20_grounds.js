// What a sea urchin lives on besides the film of algae on rock and glass
// (39a_algae.js) and the planted weeds: scraps of weed that drift past it on the
// current, and kelp you can drop in.

const DRIFT_AT_MOST = 3;
const DRIFT_LASTS = 420;
const URCHIN_CURRENT = new THREE.Vector3(0.075, -0.022, 0.018); // a slight set of the water, tank units a second

let weedShapes = null;
function weedShapesOnce() {
  if (weedShapes) return weedShapes;
  const leaf = new THREE.PlaneGeometry(0.42, 0.17, 7, 2);
  const position = leaf.attributes.position;
  for (let index = 0; index < position.count; index++) {
    const along = position.getX(index);
    const across = position.getY(index) * (1 - (along / 0.23) ** 2);
    position.setXYZ(index, along, Math.sin(along * 17) * 0.028 + Math.abs(across) * 0.3, across);
  }
  leaf.computeVertexNormals();
  const flake = new THREE.SphereGeometry(1, 9, 4, 0, TAU, 0, 1.15);
  flake.translate(0, -0.7, 0);
  weedShapes = { leaf, flake };
  return weedShapes;
}

// Kelp to drop in: the purple urchin's main food. No other animal here wants it.
if (!FOOD_KINDS.kelp) {
  registerFood('kelp', {
    name: 'kelp', order: 8, radius: 0.36, rest: 0.07, meal: 0.4, walk: 0, flee: 0, eatSeconds: 6,
    eaters: ['urchin'],
    build(group, paint, outline) {
      const blade = paint('#7c7a26');
      blade.side = THREE.DoubleSide;
      const stalk = paint('#5d5a1f');
      const leaves = [];
      for (let place = 0; place < 3; place++) {
        const leaf = new THREE.Mesh(weedShapesOnce().leaf.clone(), blade);
        leaf.position.set((place - 1) * 0.12, 0.02 + place * 0.012, (place - 1) * 0.1);
        leaf.rotation.y = place * 0.9 - 0.8;
        leaf.scale.set(1.35, 1.2, 1.2);
        group.add(leaf);
        leaves.push({ part: leaf, axis: 'x', rest: 0, swing: 0.18, phase: place * 2.1 });
      }
      foodPart(group, new THREE.CylinderGeometry(0.022, 0.032, 0.34, 6), stalk, outline, { at: [-0.22, 0.02, -0.04], turn: [0, 0, 1.45] });
      return leaves;
    },
    // A broad blade sinks slowly and slides on the current; lying, it barely stirs.
    animate(food, dt) {
      const lying = food.position.y <= food.world.surfaceHeight(food.position.x, food.position.z) + 0.75;
      const loose = !food.held && !food.boxed && !food.dragged;
      if (loose && !lying) {
        food.position.y += (food.alive ? 1.78 : 1.28) * dt;    // against the plain sinking of food
        food.position.x = clamp(food.position.x + URCHIN_CURRENT.x * dt * 2, -TANK.width / 2 + 0.8, TANK.width / 2 - 0.8);
      }
      for (const { part, phase, swing } of food.moving) part.rotation.x = Math.sin(food.clock * 1.3 + phase) * swing * (lying ? 0.25 : 1);
      food.clock += dt * (food.alive ? 0 : 1);
    },
    dead() {},
    deadTurn: 0,
  });
}

class UrchinGrounds {
  static of(cast) { return (cast.urchinGrounds ??= new UrchinGrounds(cast)); }

  constructor(cast) {
    this.cast = cast;
    this.scene = cast.scene;
    this.world = cast.world;
    this.drift = [];
    this.litter = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.weedPaints = [makeFlatMaterial('#7c7a26', { side: THREE.DoubleSide }), makeFlatMaterial('#96682a', { side: THREE.DoubleSide })];
    this.shellPaint = makeFlatMaterial('#c9b79c', { side: THREE.DoubleSide, accent: '#9c8670', speckle: 18 });
    this.ticked = -1;
    this.driftWait = 25;
  }

  show(flag) { this.group.visible = flag; }

  // ---- drifting weed and dropped bits ----
  addDrift(toward, seconds = 30) {
    const world = this.world;
    const mesh = new THREE.Mesh(weedShapesOnce().leaf, this.weedPaints[Math.floor(Math.random() * 2)]);
    const size = 0.6 + Math.random() * 0.35;
    mesh.scale.setScalar(size);
    mesh.position.copy(toward).addScaledVector(URCHIN_CURRENT, -seconds);
    mesh.position.x += (Math.random() - 0.5) * 0.25;
    mesh.position.z += (Math.random() - 0.5) * 0.25;
    world.keepIn(mesh.position, 0.3);
    mesh.rotation.set(Math.random(), Math.random() * TAU, Math.random());
    this.group.add(mesh);
    const bit = { mesh, size, position: mesh.position, held: null, resting: false, age: 0, phase: Math.random() * TAU };
    this.drift.push(bit);
    return bit;
  }

  removeDrift(bit) {
    bit.mesh.removeFromParent();
    this.drift = this.drift.filter((other) => other !== bit);
  }

  // A bit of shell or weed let go: it lies a while, then is washed away.
  drop(mesh) {
    this.group.attach(mesh);
    this.litter.push({ mesh, left: 90 });
  }

  // ---- once a step, whoever asks first ----
  tick(dt) {
    const clock = this.cast.clock;
    if (clock === this.ticked) return;
    this.ticked = clock;
    const floorUnder = (point) => this.world.surfaceHeight(point.x, point.z) + 0.04;
    for (const bit of [...this.drift]) {
      bit.age += dt;
      if (bit.held) continue;
      const { position, mesh } = bit;
      const ground = floorUnder(position);
      bit.resting = position.y <= ground + 0.01;
      if (bit.resting) {
        position.y = ground;
        mesh.rotation.x *= 1 - Math.min(1, dt);
        mesh.rotation.z *= 1 - Math.min(1, dt);
      } else {
        position.addScaledVector(URCHIN_CURRENT, dt);
        position.y += Math.sin(clock * 0.9 + bit.phase) * 0.012 * dt;
        position.y = Math.max(position.y, ground);
        mesh.rotation.x += Math.sin(clock * 0.7 + bit.phase) * 0.5 * dt;
        mesh.rotation.y += 0.22 * dt;
        mesh.rotation.z += Math.cos(clock * 0.5 + bit.phase) * 0.4 * dt;
      }
      const gone = bit.age > DRIFT_LASTS || Math.abs(position.x) > TANK.width / 2 - 0.2 || Math.abs(position.z) > TANK.depth / 2 - 0.2;
      if (gone) this.removeDrift(bit);
    }
    for (const piece of this.litter) {
      piece.left -= dt;
      const ground = floorUnder(piece.mesh.position);
      if (piece.mesh.position.y > ground) piece.mesh.position.y = Math.max(ground, piece.mesh.position.y - 0.5 * dt);
      if (piece.left <= 0) piece.mesh.removeFromParent();
    }
    this.litter = this.litter.filter((piece) => piece.left > 0);
    // Now and then a scrap torn from the weed comes by on the current: every few
    // minutes, somewhere near one of them, so that many miss.
    this.driftWait -= dt;
    if (this.driftWait > 0) return;
    this.driftWait = 150 + Math.random() * 300;
    const grazers = this.cast.ofKind('urchin');
    if (!grazers.length || this.drift.length >= DRIFT_AT_MOST) return;
    const one = grazers[Math.floor(Math.random() * grazers.length)];
    const toward = one.position.clone().setY(one.position.y + one.radius * 0.35);
    toward.x += (Math.random() - 0.5) * 1.6;
    toward.z += (Math.random() - 0.5) * 1.6;
    this.addDrift(toward, 25 + Math.random() * 10);
  }
}

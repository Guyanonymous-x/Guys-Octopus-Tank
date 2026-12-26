// Puffs of sand and drag marks, where arms, things and landings stir the floor.
const MOST_MARKS = 600;
const MOST_DUST = 160;
const MARK_SECONDS = 22;

// The parts of an octopus that drag over the sand.
function octopusStirPoints(octopus) {
  const points = [];
  for (const arm of octopus.arms) {
    for (const share of [0.55, 0.78, 0.96]) {
      const node = arm.nodes[Math.round(arm.segments * share)];
      points.push({ key: node, point: node, radius: arm.radiusAt(share) });
    }
  }
  return points;
}

class SandTrail {
  constructor(scene, world) {
    this.world = world;
    const flat = new THREE.CircleGeometry(1, 9);
    flat.rotateX(-Math.PI / 2);
    this.markMesh = new THREE.InstancedMesh(flat,
      new THREE.MeshBasicMaterial({ color: '#9c7c4e', transparent: true, opacity: 0.3, depthWrite: false }), MOST_MARKS);
    this.dustMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4),
      new THREE.MeshBasicMaterial({ color: '#e6cf98', transparent: true, opacity: 0.5, depthWrite: false }), MOST_DUST);
    // Plain materials take no light by themselves, so their own colours are kept
    // here and dimmed by the time of day in update().
    this.markColour = this.markMesh.material.color.clone();
    this.dustColour = this.dustMesh.material.color.clone();
    for (const mesh of [this.markMesh, this.dustMesh]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
    }
    this.marks = [];
    this.dust = [];
    this.last = new WeakMap(); // where each thing being watched was
    this.wasHigh = new WeakMap(); // which animals were up in the water
    this.clock = 0;
    this.dummy = new THREE.Object3D();
  }

  puff(x, z, count, spread) {
    const floor = this.world.floorHeight(x, z);
    for (let made = 0; made < count; made++) {
      const angle = Math.random() * TAU;
      const speed = spread * (0.4 + Math.random());
      this.dust.push({
        position: new THREE.Vector3(x + Math.cos(angle) * 0.2, floor + 0.08, z + Math.sin(angle) * 0.2),
        velocity: new THREE.Vector3(Math.cos(angle) * speed, 0.5 + Math.random() * 1.1, Math.sin(angle) * speed),
        age: 0, life: 0.9 + Math.random() * 0.9, size: 0.05 + Math.random() * 0.1,
      });
    }
    while (this.dust.length > MOST_DUST) this.dust.shift();
  }

  mark(x, z, size) {
    this.marks.push({ x, y: this.world.floorHeight(x, z) + 0.03, z, size, age: 0 });
    if (this.marks.length > MOST_MARKS) this.marks.shift();
  }

  // A spot on something that touches the floor and has moved since last looked at.
  touch(key, point, height, radius, seconds) {
    let seen = this.last.get(key);
    if (!seen) { this.last.set(key, seen = new THREE.Vector3().copy(point)); return; }
    const moved = Math.hypot(point.x - seen.x, point.z - seen.z);
    if (moved < 0.14) return;
    seen.copy(point);
    if (height > radius + 0.14 || moved > 3) return; // off the sand, or picked up and put elsewhere
    this.mark(point.x, point.z, radius * 0.9 + 0.05);
    if (moved / seconds > 2 && Math.random() < 0.12) this.puff(point.x, point.z, 3, 0.7);
  }

  // `movers`: the animals in the tank, or one of them.
  look(movers, things, seconds) {
    const floorUnder = (point) => point.y - this.world.floorHeight(point.x, point.z);
    for (const mover of [movers].flat()) {
      for (const { key, point, radius } of mover.stirPoints ? mover.stirPoints() : octopusStirPoints(mover)) {
        this.touch(key, point, floorUnder(point), radius, seconds);
      }
      // Coming down to the floor out of a swim or a drift.
      const above = floorUnder(mover.position);
      const was = this.wasHigh.get(mover) ?? false;
      if (above < 2 && was) this.puff(mover.position.x, mover.position.z, 26, 2.2);
      this.wasHigh.set(mover, above > 3 ? true : above < 2 ? false : was);
    }
    for (const model of things.models) {
      const center = model.entry.center;
      const height = floorUnder(center) - tallOf(model.entry);
      if (model.buoyancy !== 'sink') continue;
      if (model.wasFalling && !model.falling) this.puff(center.x, center.z, 14, 1.4);
      model.wasFalling = model.falling && height > 0.5 ? true : model.falling ? model.wasFalling : false;
      if (model.dragged || model.carried) this.touch(model, center, Math.max(0, height - 0.6), Math.min(0.5, widthOf(model.entry) * 0.4), seconds);
    }
  }

  update(dt, movers, things) {
    this.markMesh.material.color.copy(this.markColour).multiply(SHARED.ambient.value);
    this.dustMesh.material.color.copy(this.dustColour).multiply(SHARED.ambient.value);
    this.clock += dt;
    if (this.clock >= 0.1) {
      this.look(movers, things, this.clock);
      for (const mark of this.marks) mark.age += this.clock;
      while (this.marks.length && this.marks[0].age > MARK_SECONDS) this.marks.shift();
      this.marks.forEach((mark, place) => {
        this.dummy.position.set(mark.x, mark.y, mark.z);
        this.dummy.scale.setScalar(mark.size * (1 - smooth(0.6, 1, mark.age / MARK_SECONDS)));
        this.dummy.updateMatrix();
        this.markMesh.setMatrixAt(place, this.dummy.matrix);
      });
      this.markMesh.count = this.marks.length;
      this.markMesh.instanceMatrix.needsUpdate = true;
      this.clock = 0;
    }
    this.dust = this.dust.filter((grain) => (grain.age += dt) < grain.life);
    this.dust.forEach((grain, place) => {
      grain.velocity.multiplyScalar(1 - Math.min(1, dt * 2.4));
      grain.velocity.y -= dt * 0.7; // it settles slowly in water
      grain.position.addScaledVector(grain.velocity, dt);
      grain.position.y = Math.max(grain.position.y, this.world.floorHeight(grain.position.x, grain.position.z) + 0.03);
      this.dummy.position.copy(grain.position);
      this.dummy.scale.setScalar(grain.size * (1 - smooth(0.5, 1, grain.age / grain.life)));
      this.dummy.updateMatrix();
      this.dustMesh.setMatrixAt(place, this.dummy.matrix);
    });
    this.dustMesh.count = this.dust.length;
    this.dustMesh.instanceMatrix.needsUpdate = true;
  }
}

// Its brown ink and the sand it throws.

const cuttleParticle = new THREE.Object3D();

// Real cephalopods release ink two ways: a cloud to hide in, and a slimy blob
// that holds its shape as a decoy (V2_RESEARCH.md, M 33). Sepia ink is brown.
class CuttleInk {
  constructor(scene) {
    this.material = new THREE.MeshBasicMaterial({ color: '#4a2a14', transparent: true, opacity: 0.7, depthWrite: false });
    this.tint = this.material.color.clone();
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), this.material, 260);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.blobs = [];
    this.released = { cloud: 0, decoy: 0 };     // how often, for the tests
  }

  add(blob) {
    this.blobs.push({ age: 0, ...blob });
    while (this.blobs.length > 260) this.blobs.shift();
  }

  cloud(from, toward, size) {
    this.released.cloud++;
    for (let made = 0; made < 55; made++) {
      const velocity = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).multiplyScalar(2.8 * size)
        .addScaledVector(toward, 0.6 + Math.random() * 2);
      this.add({ position: from.clone(), velocity, drag: 1.5, life: 7 + Math.random() * 5, size: (0.16 + Math.random() * 0.34) * size, grow: 1.6 });
    }
  }

  // About the animal's own size and shape, hanging where it was.
  decoy(from, axis, size) {
    this.released.decoy++;
    const drift = new THREE.Vector3((Math.random() - 0.5) * 0.08, -0.03, (Math.random() - 0.5) * 0.08);
    for (let made = 0; made < 26; made++) {
      const along = made / 25 - 0.5;
      const thick = (0.2 + 0.18 * Math.cos(along * Math.PI)) * size;
      const position = from.clone().addScaledVector(axis, along * 2.1 * size);
      position.x += (Math.random() - 0.5) * 0.3 * size;
      position.y += (Math.random() - 0.5) * 0.25 * size;
      position.z += (Math.random() - 0.5) * 0.3 * size;
      this.add({ position, velocity: drift.clone(), drag: 0.05, life: 14 + Math.random() * 6, size: thick * (0.8 + Math.random() * 0.4), grow: 0.25 });
    }
  }

  update(dt) {
    for (const blob of this.blobs) {
      blob.age += dt;
      blob.velocity.multiplyScalar(Math.exp(-blob.drag * dt));
      blob.velocity.y -= 0.02 * dt;
      blob.position.addScaledVector(blob.velocity, dt);
    }
    if (this.blobs.length) this.blobs = this.blobs.filter((blob) => blob.age < blob.life);
  }

  draw() {
    this.material.color.copy(this.tint).multiply(SHARED.ambient.value);
    this.blobs.forEach((blob, index) => {
      const size = blob.size * (0.55 + 0.45 * smooth(0, 0.4, blob.age) + blob.grow * smooth(1, blob.life, blob.age))
        * (1 - smooth(blob.life * 0.65, blob.life, blob.age));
      cuttleParticle.position.copy(blob.position);
      cuttleParticle.rotation.set(0, 0, 0);
      cuttleParticle.scale.setScalar(Math.max(0.001, size));
      cuttleParticle.updateMatrix();
      this.mesh.setMatrixAt(index, cuttleParticle.matrix);
    });
    this.mesh.count = this.blobs.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

// Sand blown up by the funnel and flung by the arms; it settles again.
class CuttleGrit {
  constructor(scene, world) {
    this.world = world;
    this.material = new THREE.MeshBasicMaterial({ color: '#dcc48e' });
    this.tint = this.material.color.clone();
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), this.material, 150);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.bits = [];
    this.thrown = 0;
  }

  throw(from, toward, count = 20, spread = 1) {
    for (let made = 0; made < count; made++) {
      this.thrown++;
      const velocity = new THREE.Vector3((Math.random() - 0.5) * spread, Math.random() * 0.9, (Math.random() - 0.5) * spread)
        .addScaledVector(toward, 0.5 + Math.random() * 1.4);
      this.bits.push({ position: from.clone(), velocity, age: 0, life: 1.4 + Math.random() * 1.2, size: 0.025 + Math.random() * 0.055 });
    }
    while (this.bits.length > 150) this.bits.shift();
  }

  update(dt) {
    if (!this.bits.length) return;
    for (const bit of this.bits) {
      bit.age += dt;
      bit.velocity.multiplyScalar(Math.exp(-1.8 * dt));
      bit.velocity.y -= 2.2 * dt;               // it sinks slowly in water
      bit.position.addScaledVector(bit.velocity, dt);
      const floor = this.world.floorHeight(bit.position.x, bit.position.z) + 0.03;
      if (bit.position.y < floor) { bit.position.y = floor; bit.velocity.set(0, 0, 0); }
    }
    this.bits = this.bits.filter((bit) => bit.age < bit.life);
  }

  draw() {
    this.material.color.copy(this.tint).multiply(SHARED.ambient.value);
    this.bits.forEach((bit, index) => {
      cuttleParticle.position.copy(bit.position);
      cuttleParticle.rotation.set(index, index * 2.3, 0);
      cuttleParticle.scale.setScalar(Math.max(0.001, bit.size * (1 - smooth(bit.life * 0.7, bit.life, bit.age))));
      cuttleParticle.updateMatrix();
      this.mesh.setMatrixAt(index, cuttleParticle.matrix);
    });
    this.mesh.count = this.bits.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

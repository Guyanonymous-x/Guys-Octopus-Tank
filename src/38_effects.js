// Ink, the feeding spot it can learn, and day and night.

// A cloud of dark blobs that spreads, drifts and thins out.
const MOST_INK = 300;
class Ink {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#160c1a', transparent: true, opacity: 0.68, depthWrite: false }), MOST_INK);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.blobs = [];
    this.dummy = new THREE.Object3D();
  }

  squirt(from, toward) {
    for (let count = 0; count < 60; count++) {
      const velocity = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).multiplyScalar(3.4)
        .addScaledVector(toward, 1 + Math.random() * 2.6);
      this.blobs.push({
        position: from.clone(), velocity, age: 0, life: 6 + Math.random() * 5, size: 0.2 + Math.random() * 0.42,
      });
    }
    while (this.blobs.length > MOST_INK) this.blobs.shift();
  }

  update(dt) {
    for (const blob of this.blobs) {
      blob.age += dt;
      blob.velocity.multiplyScalar(Math.exp(-1.5 * dt));
      blob.velocity.y -= 0.05 * dt;
      blob.position.addScaledVector(blob.velocity, dt);
    }
    this.blobs = this.blobs.filter((blob) => blob.age < blob.life);
  }

  draw() {
    this.blobs.forEach((blob, index) => {
      const size = blob.size * (0.35 + smooth(0, 1.6, blob.age)) * (1 - smooth(blob.life * 0.55, blob.life, blob.age));
      this.dummy.position.copy(blob.position);
      this.dummy.scale.setScalar(Math.max(0.001, size));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(index, this.dummy.matrix);
    });
    this.mesh.count = this.blobs.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// A ring on the sand with a lamp beside it. Food can be made to arrive there
// after the lamp flashes, and the octopus learns what the flash means.
class FeedingSpot {
  constructor(scene, world) {
    this.world = world;
    this.position = new THREE.Vector3();
    this.group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 40),
      new THREE.MeshBasicMaterial({ color: '#d9b45a', transparent: true, opacity: 0.6, depthWrite: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.16;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.7, 8), makeFlatMaterial('#3a4650', { caustics: 0 }));
    post.position.set(1.15, 0.85, 0);
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), new THREE.MeshBasicMaterial({ color: '#6a5a2c' }));
    this.lamp.position.set(1.15, 1.85, 0);
    this.group.add(ring, post, this.lamp);
    scene.add(this.group);
    this.flash = 0;
    this.pending = null;
    this.signals = 0;                 // how many times the lamp has flashed
    this.moveTo(6.5, 3.8);
  }

  moveTo(x, z) {
    this.position.x = clamp(x, -TANK.width / 2 + 2.5, TANK.width / 2 - 2.5);
    this.position.z = clamp(z, -TANK.depth / 2 + 2.5, TANK.depth / 2 - 2.5);
    this.position.y = this.world.floorHeight(this.position.x, this.position.z);
    this.group.position.copy(this.position);
  }

  get lampAt() { return this.lamp.position.clone().add(this.position); }

  // Flash the lamp; if `kind` is given, that food drops here a moment later.
  signal(kind, alive) {
    this.flash = 4;
    this.signals++;
    if (kind) this.pending = { kind, alive, wait: 3.5 };
  }

  update(dt, things) {
    this.flash = Math.max(0, this.flash - dt);
    const lit = this.flash > 0 && Math.sin(this.flash * 14) > 0;
    this.lamp.material.color.set(lit ? '#fff3a0' : '#6a5a2c');
    this.lamp.scale.setScalar(lit ? 1.7 : 1);
    if (!this.pending) return;
    this.pending.wait -= dt;
    if (this.pending.wait > 0) return;
    const at = new THREE.Vector3(this.position.x + (Math.random() - 0.5) * 0.8, 6.8, this.position.z + (Math.random() - 0.5) * 0.8);
    things.addFood(this.pending.kind, this.pending.alive, at).atSpot = true;
    this.pending = null;
  }
}

// Day and night. `light` tints everything; the colours are the app's own choice.
const DAY_PARTS = [
  { id: 'day', name: 'daytime', seconds: 180, light: [1, 1, 1], ripple: 1, sky: 1 },
  { id: 'dusk', name: 'dusk', seconds: 90, light: [0.9, 0.58, 0.55], ripple: 0.6, sky: 0.7 },
  { id: 'night', name: 'night', seconds: 150, light: [0.3, 0.4, 0.66], ripple: 0.12, sky: 0.35 },
  { id: 'dawn', name: 'dawn', seconds: 60, light: [0.82, 0.72, 0.74], ripple: 0.65, sky: 0.75 },
];
const FADE_SECONDS = 12;

class Daylight {
  constructor(scene) {
    this.scene = scene;
    this.chosen = 'auto';
    this.index = 0;
    this.clock = 0;                   // seconds into this part of the day
    this.ripple = 1;
    this.sky = 1;
  }

  get part() { return DAY_PARTS[this.index]; }

  // 'auto', or one part of the day that stays until you change it.
  choose(id) {
    this.chosen = id;
    const index = DAY_PARTS.findIndex((part) => part.id === id);
    if (index >= 0) this.index = index;
    this.clock = 0;
  }

  update(dt) {
    let part = this.part;
    let next = part;
    let share = 0;
    if (this.chosen === 'auto') {
      this.clock += dt;
      if (this.clock >= part.seconds) {
        this.clock = 0;
        this.index = (this.index + 1) % DAY_PARTS.length;
        part = this.part;
      }
      next = DAY_PARTS[(this.index + 1) % DAY_PARTS.length];
      share = smooth(part.seconds - FADE_SECONDS, part.seconds, this.clock);
    }
    const wanted = [0, 1, 2].map((channel) => lerp(part.light[channel], next.light[channel], share));
    const light = SHARED.ambient.value;
    const amount = ease(1.2, dt);
    light.setRGB(lerp(light.r, wanted[0], amount), lerp(light.g, wanted[1], amount), lerp(light.b, wanted[2], amount));
    this.ripple = lerp(this.ripple, lerp(part.ripple, next.ripple, share), amount);
    this.sky = lerp(this.sky, lerp(part.sky, next.sky, share), amount);
    SHARED.ripple.value = this.ripple;
    this.scene.backgroundIntensity = this.sky;
  }
}

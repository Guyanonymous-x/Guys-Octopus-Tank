// One squid's meshes, and the ink blob it can leave behind.
let squidShared = null;
function squidGeometry() {
  if (squidShared) return squidShared;
  squidShared = { mantle: squidMantle(), fins: squidFins(), arms: squidArms(), blob: squidBlob(), heads: new Map() };
  // The card moves the points, so say how far they can get.
  squidShared.mantle.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.12), 0.65);
  squidShared.fins.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.15), 0.75);
  squidShared.arms.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 1), 1.3);
  return squidShared;
}

// Heads differ only in how big the eyes are; each size is made once.
function squidHeadFor(eyeSize) {
  const { heads } = squidGeometry();
  const key = eyeSize.toFixed(2);
  if (!heads.has(key)) heads.set(key, squidHead(Number(key)));
  return heads.get(key);
}

class SquidFigure {
  constructor(scene, traits, length, seed) {
    const shared = squidGeometry();
    const spot = new THREE.Color('#9b4334').lerp(new THREE.Color(traits.tint > 0 ? '#70386c' : '#a9662f'), Math.abs(traits.tint));
    this.uniforms = squidUniforms({ clear: '#bfd8e2', spot: `#${spot.getHexString()}`, dark: '#3c2238', spotted: traits.spots, shine: traits.shine },
      (seed % 997) * 0.137);
    const material = (vertexShader, fragmentShader, extra = {}) => new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms: this.uniforms, ...extra,
    });
    this.materials = {
      mantle: material(SQUID_MANTLE_VERTEX, SQUID_MANTLE_FRAGMENT, { transparent: true, depthWrite: false }),
      fins: material(SQUID_FIN_VERTEX, SQUID_FIN_FRAGMENT, { transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      arms: material(SQUID_ARM_VERTEX, SQUID_ARM_FRAGMENT),
      armLine: material(SQUID_ARM_LINE_VERTEX, SQUID_LINE_FRAGMENT, { side: THREE.BackSide }),
      head: material(SQUID_HEAD_VERTEX, SQUID_HEAD_FRAGMENT),
      headLine: makeOutlineMaterial('#1d2b39', 0.008),
    };
    this.uniforms.armScale.value = traits.armLength;
    this.group = new THREE.Group();
    this.group.scale.set(length * traits.girth, length * traits.girth, length);
    const head = squidHeadFor(traits.eyes);
    const mantle = new THREE.Mesh(shared.mantle, this.materials.mantle);
    const fins = new THREE.Mesh(shared.fins, this.materials.fins);
    fins.scale.x = traits.finWidth;
    const arms = new THREE.Mesh(shared.arms, this.materials.arms);
    arms.add(new THREE.Mesh(shared.arms, this.materials.armLine));
    const skull = new THREE.Mesh(head, this.materials.head);
    skull.add(new THREE.Mesh(head, this.materials.headLine));
    this.group.add(skull, arms, mantle, fins);
    this.scene = scene;
    scene.add(this.group);
  }

  dispose() {
    this.group.removeFromParent();
    for (const material of Object.values(this.materials)) material.dispose();
  }
}

// A blob of blue-black ink. It hangs where it was let go, stretches, thins and is gone.
// It is drawn twice, first only to mark how near its front is, so that the lumps
// it is made of do not show one through another.
const SQUID_INK_SECONDS = 11;
class SquidInkBlob {
  constructor(scene) {
    this.uniforms = { time: SHARED.time, lightDirection: SHARED.lightDirection, waterColor: SHARED.waterColor, waterHaze: SHARED.waterHaze, ambient: SHARED.ambient,
      opacity: { value: 0 }, age: { value: 0 } };
    const shape = { vertexShader: SQUID_INK_VERTEX, fragmentShader: SQUID_INK_FRAGMENT, uniforms: this.uniforms, transparent: true };
    this.front = new THREE.ShaderMaterial({ ...shape, colorWrite: false });
    this.material = new THREE.ShaderMaterial({ ...shape, depthWrite: false });
    const geometry = squidGeometry().blob;
    this.mesh = new THREE.Mesh(geometry, this.front);
    this.mesh.renderOrder = -2;
    const colour = new THREE.Mesh(geometry, this.material);
    colour.renderOrder = -1;
    this.mesh.add(colour);
    this.mesh.visible = false;
    this.drift = new THREE.Vector3();
    this.age = SQUID_INK_SECONDS;
    this.size = 1;
    scene.add(this.mesh);
  }

  get alive() { return this.age < SQUID_INK_SECONDS; }

  leave(at, yaw, pitch, size, drift) {
    this.age = 0;
    this.size = size;
    this.mesh.position.copy(at);
    this.mesh.rotation.set(pitch, yaw, 0, 'YXZ');
    this.drift.copy(drift);
    this.draw();
  }

  update(dt, world) {
    if (!this.alive) return;
    this.age += dt;
    this.drift.multiplyScalar(Math.exp(-1.1 * dt));
    this.drift.y -= 0.02 * dt;
    this.mesh.position.addScaledVector(this.drift, dt);
    world.keepIn(this.mesh.position, 0.5);
  }

  draw() {
    this.mesh.visible = this.alive;
    if (!this.alive) return;
    const grown = 0.35 + 0.65 * smooth(0, 0.5, this.age);
    const thin = smooth(SQUID_INK_SECONDS * 0.4, SQUID_INK_SECONDS, this.age);
    const spread = smooth(1, SQUID_INK_SECONDS, this.age);
    this.mesh.scale.set(1 + 0.8 * spread, 1 + 0.7 * spread, 1 + 0.35 * spread).multiplyScalar(this.size * grown);
    this.uniforms.opacity.value = 0.88 * (1 - thin);
    this.uniforms.age.value = thin;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.front.dispose();
    this.material.dispose();
  }
}

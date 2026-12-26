// How the worms look: thin reddish tubes standing out of the sand like blades
// of grass, with gaps between, waving; and the dark muck they clear. They are
// drawn a little thicker than life (really 1.5 mm) so that they can be seen.

const WORM_THICK = 0.019;

const WORM_VERTEX = `
  attribute float aPhase;
  attribute float aWave;
  uniform float time;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying float vHigh;
  void main() {
    vec4 local = instanceMatrix * vec4(position, 1.0);
    vec4 world = modelMatrix * local;
    float high = position.y;
    float tall = length(instanceMatrix[1].xyz);
    float bend = tall * aWave * high * (0.35 + 0.65 * high);
    world.x += sin(time * 2.1 + aPhase - high * 3.4) * bend;
    world.z += cos(time * 1.5 + aPhase * 1.7 - high * 2.7) * bend * 0.8;
    world.y -= bend * bend * 0.8;
    vNormalWorld = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * normal));
    vWorld = world.xyz;
    vHigh = high;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const WORM_FRAGMENT = `
  ${GLSL_COMMON}
  uniform vec3 rootColor;
  uniform vec3 tailColor;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying float vHigh;
  void main() {
    vec3 base = mix(rootColor, tailColor, smoothstep(0.02, 0.55, vHigh));
    // the blood vessels of the rear segments, which make live ones look striped
    base *= 1.0 - 0.16 * step(0.62, fract(vHigh * 12.0)) * step(0.3, vHigh);
    vec3 colour = base * (0.12 + toonBand(dot(normalize(vNormalWorld), lightDirection)));
    gl_FragColor = vec4(waterTint(colour, vWorld), 1.0);
  }
`;

function wormShape() {
  const shape = new THREE.CylinderGeometry(1, 1, 1, 5, 9, false);
  shape.translate(0, 0.5, 0);
  const points = shape.attributes.position;
  for (let index = 0; index < points.count; index++) {
    const slim = 1 - 0.45 * points.getY(index);      // thinner toward the tip of the tail
    points.setXYZ(index, points.getX(index) * slim, points.getY(index), points.getZ(index) * slim);
  }
  return shape;
}

class WormLook {
  constructor(scene) {
    const shape = wormShape();
    this.phase = new THREE.InstancedBufferAttribute(new Float32Array(WORM_TOTAL), 1);
    this.wave = new THREE.InstancedBufferAttribute(new Float32Array(WORM_TOTAL), 1);
    shape.setAttribute('aPhase', this.phase);
    shape.setAttribute('aWave', this.wave);
    this.worms = new THREE.InstancedMesh(shape, new THREE.ShaderMaterial({
      vertexShader: WORM_VERTEX,
      fragmentShader: WORM_FRAGMENT,
      uniforms: {
        time: SHARED.time, lightDirection: SHARED.lightDirection, waterColor: SHARED.waterColor, ambient: SHARED.ambient,
        rootColor: { value: new THREE.Color('#7a3a34') }, tailColor: { value: new THREE.Color('#e0626b') },
      },
    }), WORM_TOTAL);
    this.muck = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
      makeFlatMaterial('#4a3a26', { caustics: 0.3, accent: '#2f2618', speckle: 14 }), WASTE_MOST);
    for (const mesh of [this.worms, this.muck]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
    }
    this.dummy = new THREE.Object3D();
  }

  // One worm's place in its tuft: set out like seeds in a flower head, so that
  // there are gaps between them.
  worm(order, random) {
    const out = Math.sqrt((order + 0.5) / WORM_PATCH) + (random() - 0.5) * 0.06;
    const angle = order * 2.39996 + (random() - 0.5) * 0.5;
    return {
      x: Math.cos(angle) * out * 0.9, z: Math.sin(angle) * out * 0.9,
      tall: 0.2 + random() * 0.24, leanX: (random() - 0.5) * 0.5, leanZ: (random() - 0.5) * 0.5,
      phase: random() * TAU, grown: 0.2,
    };
  }

  draw(patches, random, stale) {
    let slot = 0;
    for (const patch of patches.patches) {
      const count = Math.min(WORM_PATCH, Math.round(patch.count));
      while (patch.worms.length < count) {
        const worm = this.worm(patch.worms.length, random);
        if (stale) worm.grown = 1;                       // a loaded colony is full grown
        patch.worms.push(worm);
      }
      patch.worms.length = count;
      for (const worm of patch.worms) {
        if (slot >= WORM_TOTAL) break;
        const x = patch.x + worm.x;
        const z = patch.z + worm.z;
        const out = worm.tall * worm.grown * Math.max(0.03, 1 - patch.hide);
        this.dummy.position.set(x, patches.floor(x, z) - 0.015, z);
        this.dummy.rotation.set(worm.leanX, worm.phase, worm.leanZ);
        this.dummy.scale.set(patch.covered ? 0 : WORM_THICK, out, patch.covered ? 0 : WORM_THICK);
        this.dummy.updateMatrix();
        this.worms.setMatrixAt(slot, this.dummy.matrix);
        this.phase.array[slot] = worm.phase;
        // they wave harder with much rot about them (less oxygen there)
        this.wave.array[slot] = 0.26 + (patch.fed > 0 ? 0.12 : 0) - patch.hide * 0.2;
        slot++;
      }
    }
    this.worms.count = slot;
    this.worms.instanceMatrix.needsUpdate = true;
    this.phase.needsUpdate = true;
    this.wave.needsUpdate = true;

    if (!patches.changed) return;
    patches.changed = false;
    patches.specks.forEach((speck, place) => {
      this.dummy.position.set(speck.x, patches.floor(speck.x, speck.z) + 0.018, speck.z);
      this.dummy.rotation.set(0, speck.turn, 0);
      const size = 0.04 + Math.sqrt(speck.amount) * 0.09;
      this.dummy.scale.set(size, 0.03, size * 0.7);
      this.dummy.updateMatrix();
      this.muck.setMatrixAt(place, this.dummy.matrix);
    });
    this.muck.count = patches.specks.length;
    this.muck.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const mesh of [this.worms, this.muck]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

// The tank: sand, rocks, weed, glass, and the solid shapes things bump into.
const TANK = { width: 32, depth: 22, height: 14 };

const ROCKS = [
  { name: 'the den rock', at: [-10.6, -5.6], radii: [2.6, 3.0, 2.5], color: '#5f6a7a' },
  { name: 'the den rock', at: [-5.6, -7.6], radii: [2.3, 2.1, 2.0], color: '#6b6078' },
  { name: 'the big rock', at: [8.6, -4.2], radii: [3.0, 2.2, 2.5], color: '#5a7268' },
  { name: 'the little rock', at: [12.4, 3.6], radii: [1.5, 1.25, 1.6], color: '#7a6a66' },
  { name: 'the flat rock', at: [-10.8, 5.2], radii: [2.6, 0.9, 2.0], color: '#66707e' },
  { name: 'the round stone', at: [3.4, 6.6], radii: [1.05, 0.85, 1.1], color: '#8a7a70' },
  { name: 'the back stones', at: [1.0, -8.6], radii: [2.2, 1.4, 1.6], color: '#566374' },
  { name: 'the narrow gap', at: [2.0, -2.6], radii: [0.6, 3.2, 0.75], color: '#6f7686', lump: 0.3 },
  { name: 'the narrow gap', at: [4.4, -2.6], radii: [0.6, 3.0, 0.75], color: '#77707e', lump: 0.3 },
];

// The slit between the two tall stones: its middle, half its width, and how far
// it runs each way. It is just narrower than the space between the eyes.
const GAP = { x: 3.2, z: -2.6, half: 0.6, deep: 1.1, top: 3.8, run: 2.9 };

class World {
  constructor(scene) {
    this.scene = scene;
    this.rocks = [];
    this.pickables = [];
    this.animated = [];
    this.buildSand();
    this.buildRocks();
    this.buildPlants();
    this.buildGlass();
    this.buildBubbles();
  }

  floorHeight(x, z) {
    return 0.20 * Math.sin(x * 0.33 + 1.3) * Math.cos(z * 0.29)
      + 0.09 * Math.sin(x * 0.81 + z * 0.62) + 0.05 * Math.sin(z * 1.4 - x * 0.35);
  }

  // Height of whatever you would be standing on at this spot.
  surfaceHeight(x, z, skip) {
    let height = this.floorHeight(x, z);
    for (const rock of this.rocks) {
      // Quick look first: most things are nowhere near (there may be hundreds).
      const awayX = x - rock.center.x;
      if (awayX >= rock.radii.x || awayX <= -rock.radii.x) continue;
      const awayZ = z - rock.center.z;
      if (awayZ >= rock.radii.z || awayZ <= -rock.radii.z) continue;
      if (rock === skip || rock.thing?.adrift || (rock.thing?.toy && rock.thing.small)) continue;
      const acrossX = awayX / rock.radii.x;
      const acrossZ = awayZ / rock.radii.z;
      const inside = 1 - acrossX * acrossX - acrossZ * acrossZ;
      if (inside > 0) height = Math.max(height, rock.center.y + rock.radii.y * Math.sqrt(inside));
    }
    return height;
  }

  // Pushes a ball of this radius out of sand, rocks and glass. True if it touched.
  // `contact`, if given, learns whether it met something hard enough to grip
  // (rock, model or glass, not sand), which way that surface faces and how deep.
  // `skip` is one thing to leave out: a hollow one an arm is reaching into.
  collide(point, radius, contact, skip) {
    let touched = false;
    const halfWidth = TANK.width / 2 - radius;
    const halfDepth = TANK.depth / 2 - radius;
    if (contact) { contact.hard = false; contact.solid = null; contact.depth = 0; }
    const glass = (faceX, faceZ) => {
      touched = true;
      if (contact) { contact.hard = true; contact.normal.set(faceX, 0, faceZ); }
    };
    if (point.x > halfWidth) { point.x = halfWidth; glass(-1, 0); }
    if (point.x < -halfWidth) { point.x = -halfWidth; glass(1, 0); }
    if (point.z > halfDepth) { point.z = halfDepth; glass(0, -1); }
    if (point.z < -halfDepth) { point.z = -halfDepth; glass(0, 1); }
    if (point.y > TANK.height - radius) { point.y = TANK.height - radius; touched = true; }

    for (const rock of this.rocks) {
      // Hollow things have their own walls (76_openables.js), so arms can get inside.
      if (rock.thing?.shell) { if (shellCollide(rock, point, radius, contact)) touched = true; continue; }
      const spanX = rock.radii.x + radius;
      const awayX = point.x - rock.center.x;
      if (awayX >= spanX || awayX <= -spanX) continue;
      const spanZ = rock.radii.z + radius;
      const awayZ = point.z - rock.center.z;
      if (awayZ >= spanZ || awayZ <= -spanZ) continue;
      const spanY = rock.radii.y + radius;
      const awayY = point.y - rock.center.y;
      if (awayY >= spanY || awayY <= -spanY || rock === skip) continue;
      const acrossX = awayX / spanX;
      const acrossY = awayY / spanY;
      const acrossZ = awayZ / spanZ;
      const lengthSquared = acrossX * acrossX + acrossY * acrossY + acrossZ * acrossZ;
      if (lengthSquared < 1 && lengthSquared > 1e-6) {
        const grow = 1 / Math.sqrt(lengthSquared);
        if (contact) {
          contact.hard = true;
          contact.solid = rock;
          contact.depth = (grow - 1) * Math.sqrt(lengthSquared) * Math.min(spanX, spanY, spanZ);
          contact.normal.set(acrossX / spanX, acrossY / spanY, acrossZ / spanZ).normalize();
        }
        point.set(rock.center.x + acrossX * grow * spanX,
                  rock.center.y + acrossY * grow * spanY,
                  rock.center.z + acrossZ * grow * spanZ);
        touched = true;
      }
    }

    const ground = this.floorHeight(point.x, point.z) + radius;
    if (point.y < ground) { point.y = ground; touched = true; }
    return touched;
  }

  // A spot on a rock that faces toward `from`.
  pointOnRock(rock, from, lift = 0.3, turn = 0) {
    const toward = new THREE.Vector3().subVectors(from, rock.center);
    toward.y = 0;
    toward.normalize().applyAxisAngle(AXIS_UP, turn);
    toward.y = lift;
    toward.normalize();
    return new THREE.Vector3(rock.center.x + toward.x * rock.radii.x,
                             rock.center.y + toward.y * rock.radii.y,
                             rock.center.z + toward.z * rock.radii.z);
  }

  // Places the octopus may want to look into.
  interests() {
    return this.rocks.map((rock) => ({ name: rock.name, rock, point: rock.center }));
  }

  buildSand() {
    const geometry = new THREE.PlaneGeometry(TANK.width, TANK.depth, 120, 84);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index++) {
      position.setY(index, this.floorHeight(position.getX(index), position.getZ(index)));
    }
    geometry.computeVertexNormals();
    const sand = new THREE.Mesh(geometry, makeFlatMaterial('#cbb07a', { accent: '#b79862', speckle: 4.2, caustics: 0.55 }));
    this.scene.add(sand);
    this.pickables.push(sand);

    const under = new THREE.Mesh(new THREE.BoxGeometry(TANK.width + 0.5, 1.2, TANK.depth + 0.5),
                                 makeFlatMaterial('#8d744d', { caustics: 0 }));
    under.position.y = -1.0;
    this.scene.add(under);

    const random = seededRandom(5);
    const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), makeFlatMaterial('#a89a86'), 260);
    const dummy = new THREE.Object3D();
    for (let index = 0; index < pebbles.count; index++) {
      const x = (random() - 0.5) * (TANK.width - 1);
      const z = (random() - 0.5) * (TANK.depth - 1);
      const size = 0.06 + random() * random() * 0.2;
      dummy.position.set(x, this.floorHeight(x, z) + size * 0.3, z);
      dummy.scale.set(size * 1.3, size * 0.7, size);
      dummy.rotation.set(random() * 3, random() * 3, random() * 3);
      dummy.updateMatrix();
      pebbles.setMatrixAt(index, dummy.matrix);
    }
    this.scene.add(pebbles);
  }

  buildRocks() {
    const outline = makeOutlineMaterial('#161b24', 0.07);
    ROCKS.forEach((spec, order) => {
      const center = new THREE.Vector3(spec.at[0], this.floorHeight(spec.at[0], spec.at[1]) + spec.radii[1] * 0.28, spec.at[1]);
      const radii = new THREE.Vector3(...spec.radii);
      const geometry = new THREE.IcosahedronGeometry(1, 3);
      const position = geometry.attributes.position;
      const point = new THREE.Vector3();
      for (let index = 0; index < position.count; index++) {
        point.fromBufferAttribute(position, index);
        const lump = 1 + (spec.lump ?? 1) * (0.07 * Math.sin(point.x * 5.1 + order) * Math.cos(point.y * 4.3 + order * 2)
          + 0.05 * Math.sin(point.z * 8.7 + point.x * 3.1 + order * 3));
        point.multiplyScalar(lump).multiply(radii);
        position.setXYZ(index, point.x, point.y, point.z);
      }
      geometry.computeVertexNormals(); // facets, for the carved cel look
      const mesh = new THREE.Mesh(geometry, makeFlatMaterial(spec.color, { accent: '#8c95a0', speckle: 2.6, caustics: 0.8 }));
      mesh.position.copy(center);
      this.scene.add(mesh);
      this.pickables.push(mesh);

      const rim = geometry.clone();
      const smoothNormals = rim.attributes.normal;
      for (let index = 0; index < smoothNormals.count; index++) {
        point.fromBufferAttribute(rim.attributes.position, index).divide(radii).normalize();
        smoothNormals.setXYZ(index, point.x, point.y, point.z);
      }
      fillAttribute(rim, 'thick', 1, () => 1);
      const rimMesh = new THREE.Mesh(rim, outline);
      rimMesh.position.copy(center);
      this.scene.add(rimMesh);

      this.rocks.push({ name: spec.name, center, radii, mesh, rim: rimMesh, novelty: 0.3 });
    });
  }

  // Puts a rock or model down at a new spot (you dragged it).
  moveRock(rock, x, z) {
    rock.center.x = clamp(x, -TANK.width / 2 + rock.radii.x * 0.6, TANK.width / 2 - rock.radii.x * 0.6);
    rock.center.z = clamp(z, -TANK.depth / 2 + rock.radii.z * 0.6, TANK.depth / 2 - rock.radii.z * 0.6);
    if (rock.thing) return;
    rock.center.y = this.floorHeight(rock.center.x, rock.center.z) + rock.radii.y * 0.28;
    rock.mesh.position.copy(rock.center);
    rock.rim.position.copy(rock.center);
  }

  removeRock(rock) {
    this.rocks = this.rocks.filter((entry) => entry !== rock);
    this.pickables = this.pickables.filter((mesh) => mesh !== rock.mesh);
    if (rock.thing) return;
    for (const mesh of [rock.mesh, rock.rim]) mesh.removeFromParent();
  }

  buildPlants() {
    const random = seededRandom(11);
    const colors = ['#3f9d5d', '#2f8a6a', '#6aa84a'];
    const materials = colors.map((color) => makeFlatMaterial(color, { side: THREE.DoubleSide, sway: 0.55, caustics: 0.6 }));
    const clumps = [[-14, -8], [-13, -9.4], [14, -8.6], [12.6, -9.2], [14.4, 7.8], [-2.4, -9.8], [-14.6, 2]];
    this.weeds = clumps;                        // it can colour itself like them
    for (const [clumpX, clumpZ] of clumps) {
      for (let blade = 0; blade < 9; blade++) {
        const height = 2.2 + random() * 4.8;
        const width = 0.18 + random() * 0.2;
        const geometry = new THREE.PlaneGeometry(width, height, 1, 14);
        const position = geometry.attributes.position;
        for (let index = 0; index < position.count; index++) {
          const up = position.getY(index) / height + 0.5;
          position.setX(index, position.getX(index) * (1.1 - up * up) + Math.sin(up * 5 + blade) * 0.12);
          position.setY(index, up * height);
        }
        geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(geometry, materials[Math.floor(random() * materials.length)]);
        const x = clumpX + (random() - 0.5) * 1.6;
        const z = clumpZ + (random() - 0.5) * 1.4;
        mesh.position.set(x, this.floorHeight(x, z) - 0.1, z);
        mesh.rotation.y = random() * Math.PI;
        this.scene.add(mesh);
      }
    }
    // Coral tubes.
    const coral = makeFlatMaterial('#d8707c', { accent: '#f2a3a0', speckle: 5 });
    for (let index = 0; index < 16; index++) {
      const x = 5.4 + random() * 2.4;
      const z = -8.8 + random() * 1.8;
      const height = 0.6 + random() * 1.6;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, height, 8, 1, true), coral);
      tube.material.side = THREE.DoubleSide;
      tube.position.set(x, this.floorHeight(x, z) + height / 2 - 0.05, z);
      tube.rotation.set((random() - 0.5) * 0.5, 0, (random() - 0.5) * 0.5);
      this.scene.add(tube);
    }
  }

  buildGlass() {
    const halfWidth = TANK.width / 2 + 0.25;
    const halfDepth = TANK.depth / 2 + 0.25;
    const frame = makeFlatMaterial('#1b2733', { caustics: 0 });
    const bar = (sizeX, sizeY, sizeZ, x, y, z) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX, sizeY, sizeZ), frame);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
    };
    for (const sideX of [-1, 1]) {
      for (const sideZ of [-1, 1]) bar(0.35, TANK.height + 1.6, 0.35, sideX * halfWidth, TANK.height / 2 - 0.8, sideZ * halfDepth);
    }
    for (const y of [-0.45, TANK.height]) {
      for (const sideZ of [-1, 1]) bar(TANK.width + 0.8, 0.35, 0.35, 0, y, sideZ * halfDepth);
      for (const sideX of [-1, 1]) bar(0.35, 0.35, TANK.depth + 0.8, sideX * halfWidth, y, 0);
    }

    // Painted back wall.
    const backing = new THREE.Mesh(new THREE.PlaneGeometry(TANK.width, TANK.height), new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float time; uniform vec3 ambient; uniform float ripple; varying vec2 vUv;
        void main() {
          vec3 low = vec3(0.055, 0.21, 0.30);
          vec3 high = vec3(0.16, 0.52, 0.62);
          vec3 colour = mix(low, high, smoothstep(0.0, 1.0, vUv.y));
          float ray = sin(vUv.x * 23.0 + vUv.y * 4.0 + time * 0.21) * sin(vUv.x * 11.0 - vUv.y * 2.0 - time * 0.15);
          colour += vec3(0.05, 0.09, 0.09) * smoothstep(0.35, 0.8, ray) * vUv.y * ripple;
          gl_FragColor = vec4(colour * ambient, 1.0);
        }`,
      uniforms: { time: SHARED.time, ambient: SHARED.ambient, ripple: SHARED.ripple },
    }));
    backing.position.set(0, TANK.height / 2 - 0.2, -halfDepth);
    this.scene.add(backing);

    // Water surface.
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(TANK.width, TANK.depth), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float time; uniform vec3 ambient; varying vec2 vUv;
        void main() {
          vec2 point = vUv * vec2(32.0, 22.0);
          float wave = sin(point.x * 1.1 + time * 1.2 + sin(point.y * 0.7 + time * 0.8))
                     + sin(point.y * 1.4 - time * 0.9 + sin(point.x * 0.5));
          float line = smoothstep(1.35, 1.6, wave);
          gl_FragColor = vec4(vec3(0.72, 0.93, 0.96) * ambient, 0.05 + line * 0.16);
        }`,
      uniforms: { time: SHARED.time, ambient: SHARED.ambient },
    }));
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = TANK.height - 0.25;
    this.scene.add(surface);

    // Glints on the front glass.
    const glint = new THREE.MeshBasicMaterial({ color: '#cdeeff', transparent: true, opacity: 0.07, depthWrite: false });
    for (const [x, width] of [[-12.4, 0.9], [-11, 0.25], [13.2, 0.5]]) {
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(width, TANK.height * 0.92), glint);
      streak.position.set(x, TANK.height * 0.5, halfDepth);
      streak.rotation.z = -0.16;
      this.scene.add(streak);
    }
  }

  buildBubbles() {
    const random = seededRandom(23);
    const count = 70;
    const bubbleGeometry = new THREE.SphereGeometry(1, 8, 6);
    const bubbles = new THREE.InstancedMesh(bubbleGeometry,
      new THREE.MeshBasicMaterial({ color: '#d6f3ff', transparent: true, opacity: 0.45, depthWrite: false }), count);
    bubbles.frustumCulled = false;
    const seeds = Array.from({ length: count }, () => ({ offset: random(), size: 0.04 + random() * 0.09, spin: random() * TAU }));
    const dummy = new THREE.Object3D();
    this.scene.add(bubbles);
    this.animated.push((time) => {
      seeds.forEach((bubble, index) => {
        const rise = (bubble.offset + time * (0.09 + bubble.size * 0.5)) % 1;
        dummy.position.set(13.6 + Math.sin(rise * 17 + bubble.spin) * 0.3, rise * (TANK.height - 0.6),
                           -8.0 + Math.cos(rise * 13 + bubble.spin) * 0.3);
        dummy.scale.setScalar(bubble.size * (0.7 + rise * 0.6));
        dummy.updateMatrix();
        bubbles.setMatrixAt(index, dummy.matrix);
      });
      bubbles.instanceMatrix.needsUpdate = true;
    });

    // Specks drifting in the water.
    const specks = new Float32Array(500 * 3);
    for (let index = 0; index < 500; index++) {
      specks.set([(random() - 0.5) * TANK.width, random() * TANK.height, (random() - 0.5) * TANK.depth], index * 3);
    }
    const speckGeometry = new THREE.BufferGeometry();
    speckGeometry.setAttribute('position', new THREE.BufferAttribute(specks, 3));
    const cloud = new THREE.Points(speckGeometry,
      new THREE.PointsMaterial({ color: '#cfeee8', size: 0.06, transparent: true, opacity: 0.45, depthWrite: false }));
    this.scene.add(cloud);
    this.animated.push((time) => { cloud.position.set(Math.sin(time * 0.11) * 0.4, Math.sin(time * 0.07) * 0.25, 0); });
  }

  update(time) {
    for (const animate of this.animated) animate(time);
  }
}

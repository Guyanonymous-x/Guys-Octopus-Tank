// What breeding looks like (89_breeding.js runs it): clutches of eggs, clouds of
// eggs, sperm or larvae, and broods of tiny young. All of it is cheap: one
// instanced mesh to a clutch or a brood, one set of points to a cloud.

const breedPaints = new Map();
function breedPaint(color, alpha = 1) {
  const key = `${color} ${alpha}`;
  if (!breedPaints.has(key)) breedPaints.set(key, makeFlatMaterial(color, { alpha, caustics: 0.2 }));
  return breedPaints.get(key);
}

const breedShapes = new Map();
function breedShape(name) {
  if (!breedShapes.has(name)) {
    const recipe = {
      bead: () => new THREE.SphereGeometry(1, 8, 6),
      finger: () => new THREE.CapsuleGeometry(0.5, 1, 3, 8),
      disc: () => new THREE.CylinderGeometry(1, 1, 1, 16),
      vase: () => new THREE.CylinderGeometry(0.5, 0.3, 1, 8),
      box: () => new THREE.BoxGeometry(1, 1, 1),
      thread: () => new THREE.CylinderGeometry(1, 1, 1, 4),
    }[name];
    breedShapes.set(name, recipe());
  }
  return breedShapes.get(name);
}

const breedUp = new THREE.Vector3(0, 1, 0);

// `items`: [{ p: Vector3, s: [x, y, z], q: Quaternion }]
function breedInstances(shape, material, items) {
  const mesh = new THREE.InstancedMesh(breedShape(shape), material, items.length);
  const dummy = new THREE.Object3D();
  items.forEach((item, index) => {
    dummy.position.copy(item.p);
    dummy.scale.set(...item.s);
    if (item.q) dummy.quaternion.copy(item.q); else dummy.quaternion.identity();
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}

function breedFree(object) {
  object.removeFromParent();
  object.traverse((part) => { if (part.isInstancedMesh) part.dispose(); });
}

// A heap of small beads about a point, for eggs carried on a body.
function breedBeads(color, count, spread, radius, seed = 7, alpha = 1) {
  const random = seededRandom(seed);
  const items = [];
  for (let index = 0; index < count; index++) {
    const way = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(2);
    way.clampLength(0, 1);
    items.push({ p: new THREE.Vector3(way.x * spread[0], way.y * spread[1], way.z * spread[2]), s: [radius, radius, radius] });
  }
  return breedInstances('bead', breedPaint(color, alpha), items);
}

// ---- clutches laid on something ----
// `spots`: [{ p: Vector3, n: Vector3 }] where the eggs are fixed. Gives back
// { group, show(share) }: eggs appear as they are laid.
function breedClutchLook(type, spots, seed) {
  const random = seededRandom(seed);
  const jitter = (much) => (random() - 0.5) * 2 * much;
  const group = new THREE.Group();
  const meshes = [];
  const add = (shape, color, items, alpha = 1) => {
    const mesh = breedInstances(shape, breedPaint(color, alpha), items);
    group.add(mesh);
    meshes.push([mesh, items.length]);
  };
  const frames = spots.map((spot) => {
    const normal = spot.n.clone().normalize();
    const across = new THREE.Vector3(1, 0, 0);
    if (Math.abs(normal.x) > 0.9) across.set(0, 0, 1);
    across.projectOnPlane(normal).normalize();
    const along = new THREE.Vector3().crossVectors(normal, across);
    return { p: spot.p, n: normal, across, along, turn: new THREE.Quaternion().setFromUnitVectors(breedUp, normal) };
  });
  const onFace = (frame, a, b, out) => frame.p.clone().addScaledVector(frame.across, a).addScaledVector(frame.along, b).addScaledVector(frame.n, out);
  const items = [];

  // Eggs hung up in weed are on a stem of it, from the sand to where they are.
  if (spots[0].stem) {
    const p = spots[0].p;
    const foot = spots[0].stem;
    const tall = Math.max(0.2, p.y - foot + 0.25);
    add('thread', '#3f7d46', [{ p: new THREE.Vector3(p.x, foot + tall / 2, p.z), s: [0.028, tall, 0.028] }]);
  }

  if (type === 'strings') {             // an octopus: strings of tiny eggs
    for (const frame of frames) {
      for (let egg = 0; egg < 14; egg++) {
        const p = frame.p.clone().add(new THREE.Vector3(jitter(0.018), -egg * 0.052, jitter(0.018)));
        items.push({ p, s: [0.026, 0.04, 0.026] });
      }
    }
    add('bead', '#f1e8cf', items);
  } else if (type === 'grapes') {       // a cuttlefish: black eggs fixed one by one
    for (let egg = 0; egg < 24; egg++) {
      const frame = frames[egg % frames.length];
      const angle = egg * 2.4;
      const out = 0.06 + jitter(0.02);
      const p = frame.p.clone().add(new THREE.Vector3(Math.cos(angle) * out, Math.floor(egg / frames.length) * 0.022 - 0.1, Math.sin(angle) * out));
      items.push({ p, s: [0.058, 0.078, 0.058] });
    }
    add('bead', '#171119', items);
  } else if (type === 'fingers') {      // a reef squid: bunches of white capsules
    for (const frame of frames) {
      for (let capsule = 0; capsule < 7; capsule++) {
        const way = new THREE.Vector3(jitter(0.7), -1, jitter(0.7)).normalize();
        items.push({ p: frame.p.clone().addScaledVector(way, 0.16), s: [0.06, 0.15, 0.06], q: new THREE.Quaternion().setFromUnitVectors(breedUp, way) });
      }
    }
    add('finger', '#f6f2ea', items, 0.88);
  } else if (type === 'jelly') {        // a ramshorn: a flat disc of jelly
    const frame = frames[0];
    add('disc', '#dccfa6', [{ p: onFace(frame, 0, 0, 0.025), s: [0.19, 0.04, 0.17], q: frame.turn }], 0.55);
    for (let dot = 0; dot < 13; dot++) {
      const angle = dot * 2.4;
      const out = 0.028 * Math.sqrt(dot);
      items.push({ p: onFace(frame, Math.cos(angle) * out * 1.5, Math.sin(angle) * out * 1.4, 0.05), s: [0.02, 0.014, 0.02], q: frame.turn });
    }
    add('bead', '#a5732f', items);
  } else if (type === 'vases') {        // a tulip snail: clumps of white capsules
    const frame = frames[0];
    for (let capsule = 0; capsule < 10; capsule++) {
      const way = frame.n.clone().addScaledVector(frame.across, jitter(0.4)).addScaledVector(frame.along, jitter(0.4)).normalize();
      items.push({ p: onFace(frame, jitter(0.1), jitter(0.1), 0.06), s: [0.075, 0.13, 0.075], q: new THREE.Quaternion().setFromUnitVectors(breedUp, way) });
    }
    add('vase', '#f4efe2', items);
  } else if (type === 'singles') {      // an assassin snail: one egg to a capsule
    const frame = frames[0];
    const eggs = [];
    for (let capsule = 0; capsule < 4; capsule++) {
      const a = (capsule % 2) * 0.22 - 0.11 + jitter(0.05);
      const b = Math.floor(capsule / 2) * 0.22 - 0.11 + jitter(0.05);
      items.push({ p: onFace(frame, a, b, 0.015), s: [0.085, 0.03, 0.085], q: frame.turn });
      eggs.push({ p: onFace(frame, a, b, 0.034), s: [0.018, 0.014, 0.018] });
    }
    add('box', '#ece4c6', items, 0.65);
    add('bead', '#d8a84a', eggs);
  } else if (type === 'flat') {         // a nassarius: small flat capsules
    const frame = frames[0];
    for (let capsule = 0; capsule < 7; capsule++) {
      items.push({ p: onFace(frame, capsule * 0.085 - 0.26, jitter(0.06), 0.008), s: [0.042, 0.012, 0.05], q: frame.turn });
    }
    add('disc', '#e8dfc4', items);
  } else if (type === 'sesame') {       // a nerite: white seeds stuck to rock
    const frame = frames[0];
    for (let capsule = 0; capsule < 18; capsule++) {
      items.push({ p: onFace(frame, jitter(0.22), jitter(0.22), 0.006), s: [0.022, 0.012, 0.034], q: frame.turn });
    }
    add('bead', '#fbf8ee', items);
  } else if (type === 'thread') {       // a cerith: a jelly string of eggs
    const frame = frames[0];
    for (let egg = 0; egg < 30; egg++) {
      items.push({ p: onFace(frame, egg * 0.028 - 0.42, Math.sin(egg * 0.55) * 0.07, 0.02), s: [0.022, 0.022, 0.022] });
    }
    add('bead', '#e9ddb8', items, 0.85);
  } else if (type === 'pink') {         // a mystery snail: a grape-like clutch
    const frame = frames[0];
    for (let egg = 0; egg < 55; egg++) {
      const a = jitter(1);
      const b = jitter(1);
      const out = Math.max(0.1, 1 - a * a - b * b);
      items.push({ p: onFace(frame, a * 0.13, b * 0.1, 0.02 + out * random() * 0.07), s: [0.034, 0.034, 0.034] });
    }
    add('bead', '#e98ca4', items);
  } else if (type === 'stuck' || type === 'green') { // fish eggs on weed, with threads
    const threads = [];
    for (let egg = 0; egg < 14; egg++) {
      const frame = frames[egg % frames.length];
      const p = frame.p.clone().add(new THREE.Vector3(jitter(0.16), jitter(0.18), jitter(0.16)));
      const size = type === 'green' ? 0.024 : 0.032;
      items.push({ p, s: [size, size, size] });
      const way = new THREE.Vector3(jitter(1), jitter(1), jitter(1)).normalize();
      threads.push({ p: p.clone().addScaledVector(way, 0.055), s: [0.004, 0.09, 0.004], q: new THREE.Quaternion().setFromUnitVectors(breedUp, way) });
    }
    add('bead', type === 'green' ? '#86b552' : '#ece5ae', items, type === 'green' ? 1 : 0.85);
    if (type === 'stuck') add('thread', '#d9d6c4', threads, 0.8);
  }
  const show = (share) => {
    for (const [mesh, total] of meshes) mesh.count = Math.ceil(total * clamp(share, 0, 1));
  };
  return { group, show };
}

// ---- clouds: eggs and sperm, or larvae drifting off ----
class BreedCloud {
  constructor(scene, origin, { color = '#f4ead8', count = 90, life = 16, rise = 0.25, spread = 0.35, size = 0.07 } = {}) {
    this.scene = scene;
    this.life = life;
    this.age = 0;
    this.rise = rise;
    this.places = new Float32Array(count * 3);
    this.drift = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) {
      for (let part = 0; part < 3; part++) {
        this.places[index * 3 + part] = origin.getComponent(part) + (Math.random() - 0.5) * 0.12;
        this.drift[index * 3 + part] = (Math.random() - 0.5) * spread;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.places, 3));
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.9, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  // True while there is something left to see.
  update(dt) {
    this.age += dt;
    const slow = Math.exp(-0.22 * this.age);
    const halfWidth = TANK.width / 2 - 0.1;
    const halfDepth = TANK.depth / 2 - 0.1;
    for (let index = 0; index < this.places.length; index += 3) {
      const swirl = Math.sin(this.age * 1.7 + index) * 0.08;
      this.places[index] = clamp(this.places[index] + (this.drift[index] * slow + swirl) * dt, -halfWidth, halfWidth);
      this.places[index + 1] = Math.min(TANK.height - 0.3, this.places[index + 1] + (this.rise + this.drift[index + 1] * slow) * dt);
      this.places[index + 2] = clamp(this.places[index + 2] + (this.drift[index + 2] * slow - swirl) * dt, -halfDepth, halfDepth);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.material.opacity = 0.9 * clamp((this.life - this.age) / (this.life * 0.5), 0, 1);
    return this.age < this.life;
  }

  dispose() {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

// ---- tiny young ----
function breedMerge(parts) {
  const places = [];
  const normals = [];
  for (const part of parts) {
    const flat = part.index ? part.toNonIndexed() : part;
    places.push(...flat.attributes.position.array);
    normals.push(...flat.attributes.normal.array);
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return merged;
}

const breedYoungShapes = new Map();
// About one unit long, head toward +Z.
function breedYoungShape(type) {
  if (breedYoungShapes.has(type)) return breedYoungShapes.get(type);
  const blob = (wide, tall, long, at = [0, 0, 0]) => new THREE.SphereGeometry(0.5, 9, 7).scale(wide, tall, long).translate(...at);
  const cone = (radius, length, turn, at) => new THREE.ConeGeometry(radius, length, 7).rotateX(turn).translate(...at);
  const eyes = (across, up, along, size) => [-1, 1].map((side) => blob(size, size, size, [side * across, up, along]));
  let parts;
  if (type === 'cuttlefish') {
    parts = [blob(0.62, 0.42, 0.86), cone(0.17, 0.34, Math.PI / 2, [0, -0.03, 0.55]), ...eyes(0.24, 0.08, 0.28, 0.22),
      new THREE.BoxGeometry(0.82, 0.02, 0.7).translate(0, -0.03, -0.05)];
  } else if (type === 'squid') {
    parts = [cone(0.19, 0.72, -Math.PI / 2, [0, 0, -0.18]), blob(0.3, 0.3, 0.3, [0, 0, 0.2]), cone(0.11, 0.36, Math.PI / 2, [0, 0, 0.48]),
      ...eyes(0.13, 0.02, 0.22, 0.17), new THREE.BoxGeometry(0.52, 0.015, 0.26).translate(0, 0, -0.38)];
  } else if (type === 'crayfish') {
    parts = [blob(0.3, 0.26, 0.56, [0, 0, 0.08]), new THREE.BoxGeometry(0.2, 0.09, 0.42).translate(0, -0.01, -0.36),
      new THREE.BoxGeometry(0.34, 0.03, 0.16).translate(0, -0.02, -0.62), ...eyes(0.1, 0.1, 0.38, 0.08)];
    for (const side of [-1, 1]) {
      parts.push(blob(0.13, 0.09, 0.3, [side * 0.22, 0, 0.5]), new THREE.BoxGeometry(0.2, 0.04, 0.05).translate(side * 0.14, -0.02, 0.32));
      for (let leg = 0; leg < 3; leg++) parts.push(new THREE.BoxGeometry(0.3, 0.03, 0.035).translate(side * 0.24, -0.09, 0.16 - leg * 0.13));
    }
  } else if (type === 'shrimp') {        // a tiny adult shrimp
    parts = [blob(0.26, 0.3, 0.42, [0, 0.03, 0.14]), blob(0.19, 0.21, 0.5, [0, 0.04, -0.2]),
      new THREE.BoxGeometry(0.26, 0.02, 0.14).translate(0, 0.02, -0.48), ...eyes(0.09, 0.11, 0.34, 0.07)];
    for (const side of [-1, 1]) {
      parts.push(new THREE.BoxGeometry(0.012, 0.012, 0.5).rotateY(side * 0.35).translate(side * 0.11, 0.07, 0.56));
      for (let leg = 0; leg < 3; leg++) parts.push(new THREE.BoxGeometry(0.022, 0.2, 0.022).translate(side * 0.1, -0.14, 0.18 - leg * 0.13));
    }
  } else if (type === 'snail') {         // one unit across, its foot on the floor at y 0
    parts = [blob(1.3, 1.1, 1.3, [0, 0.66, -0.15]), cone(0.32, 0.6, -Math.PI / 2, [0, 0.78, -0.9]),
      blob(0.8, 0.28, 1.9, [0, 0.14, 0.15]), ...eyes(0.28, 0.34, 1.05, 0.16)];
  } else {                               // a fish fry: all eyes and tail
    parts = [blob(0.24, 0.3, 0.8, [0, 0, 0.1]), cone(0.17, 0.3, Math.PI / 2, [0, 0, -0.44]).scale(0.2, 1, 1), ...eyes(0.1, 0.04, 0.33, 0.17)];
  }
  const shape = breedMerge(parts);
  breedYoungShapes.set(type, shape);
  return shape;
}

const BREED_YOUNG_LOOKS = {
  cuttlefish: { color: '#a98f6d', start: 0.14, grown: 0.55, floor: 0.5, roam: 2.2, pace: 0.45 },
  squid: { color: '#e4cdc4', start: 0.14, grown: 0.55, height: 5, roam: 2, pace: 0.6, alpha: 0.85 },
  crayfish: { color: '#7d5231', start: 0.1, grown: 0.4, floor: 0.08, roam: 2.5, pace: 0.3 },
  freshfish: { color: '#b9b08f', start: 0.09, grown: 0.3, height: 1, roam: 1.8, pace: 0.5 },
};

// A brood of young of a kind of creature, too small to be animals in their own
// right yet: they keep near `home` and grow.
class BreedBrood {
  constructor(scene, world, type, home, count, color = null) {
    this.scene = scene;
    this.world = world;
    this.type = type;
    this.look = BREED_YOUNG_LOOKS[type];
    this.home = home.clone();
    this.mesh = new THREE.InstancedMesh(breedYoungShape(type), breedPaint(color ?? this.look.color, this.look.alpha ?? 1), count);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.young = Array.from({ length: count }, () => {
      const at = this.spot();
      return { at, goal: this.spot(), yaw: Math.random() * TAU, wait: Math.random() * 3 };
    });
    this.dummy = new THREE.Object3D();
    this.dummy.rotation.order = 'YXZ';
  }

  spot() {
    const { roam, floor, height } = this.look;
    const x = clamp(this.home.x + (Math.random() - 0.5) * roam * 2, -TANK.width / 2 + 0.6, TANK.width / 2 - 0.6);
    const z = clamp(this.home.z + (Math.random() - 0.5) * roam * 2, -TANK.depth / 2 + 0.6, TANK.depth / 2 - 0.6);
    const ground = this.world.surfaceHeight(x, z);
    const y = floor !== undefined ? ground + floor : clamp(ground + 0.5 + Math.random() * height, 0.5, TANK.height - 1);
    return new THREE.Vector3(x, y, z);
  }

  // `grown`: 0 just born to 1 grown.
  update(dt, grown) {
    const size = lerp(this.look.start, this.look.grown, clamp(grown, 0, 1));
    this.young.forEach((one, place) => {
      one.wait -= dt;
      if (one.wait <= 0) {
        one.goal = this.spot();
        one.wait = 1.5 + Math.random() * 4;
      }
      const wayX = one.goal.x - one.at.x;
      const wayY = one.goal.y - one.at.y;
      const wayZ = one.goal.z - one.at.z;
      const gap = Math.hypot(wayX, wayY, wayZ);
      if (gap > 0.05) {
        const step = Math.min(gap, this.look.pace * dt) / gap;
        one.at.x += wayX * step;
        one.at.y += wayY * step;
        one.at.z += wayZ * step;
        const turn = Math.atan2(wayX, wayZ) - one.yaw;
        one.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease(4, dt);
      }
      this.dummy.position.copy(one.at);
      this.dummy.rotation.set(0, one.yaw, 0);
      this.dummy.scale.setScalar(size);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(place, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() { breedFree(this.mesh); }
}

// ---- places to lay ----
// The side of a rock or other hard thing by `near`, about `height` above the
// sand: { p, n }, or null if there is none within `reach`.
function breedRockSpot(world, near, { height = 0.8, reach = 8 } = {}) {
  const found = world.solids()
    .filter((entry) => !entry.thing?.adrift && !entry.thing?.carried && !entry.thing?.dragged && !entry.thing?.falling)
    .map((entry) => ({ entry, gap: flatGap(entry.center, near) - Math.max(entry.radii.x, entry.radii.z) }))
    .filter((one) => one.gap < reach)
    .sort((first, second) => first.gap - second.gap);
  for (const { entry } of found.slice(0, 4)) {
    const out = new THREE.Vector3(near.x - entry.center.x, 0, near.z - entry.center.z);
    if (out.lengthSq() < 0.01) out.set(0, 0, 1);
    out.normalize();
    const far = Math.max(entry.radii.x, entry.radii.y, entry.radii.z) + 0.6;
    for (const share of [1, 0.6, 0.3]) {
      const p = entry.center.clone().addScaledVector(out, far);
      p.y = world.floorHeight(p.x, p.z) + height * share;
      const aim = entry.center.clone().setY(clamp(p.y, entry.center.y - entry.radii.y * 0.7, entry.center.y + entry.radii.y * 0.7));
      const step = aim.sub(p);
      const steps = Math.ceil(step.length() / 0.05);
      step.divideScalar(steps);
      for (let count = 0; count < steps; count++) {
        if (world.gapTo(entry, p) <= 0.04) {
          if (Math.abs(p.x) > TANK.width / 2 - 0.3 || Math.abs(p.z) > TANK.depth / 2 - 0.3) break;
          return { p, n: out };
        }
        p.add(step);
      }
    }
  }
  return null;
}

// Up in a clump of weed or on a plant by `near`.
function breedWeedSpot(world, near, reach = 14) {
  const plant = world.plants().filter((one) => flatGap(one.center, near) < reach)
    .sort((first, second) => flatGap(first.center, near) - flatGap(second.center, near))[0];
  if (!plant) return null;
  const angle = Math.random() * TAU;
  const out = Math.min(plant.radius, 0.6) * 0.5;
  const p = new THREE.Vector3(plant.center.x + Math.cos(angle) * out, 0, plant.center.z + Math.sin(angle) * out);
  p.y = world.floorHeight(p.x, p.z) + clamp(plant.height * (0.35 + Math.random() * 0.3), 0.3, 1.8);
  return { p, n: new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), stem: world.floorHeight(p.x, p.z) };
}

// On the glass: the wall nearest `near`, at height `h`.
function breedGlass(near) {
  const walls = [['front', TANK.depth / 2 - near.z], ['back', near.z + TANK.depth / 2], ['left', near.x + TANK.width / 2], ['right', TANK.width / 2 - near.x]];
  const wall = walls.sort((first, second) => first[1] - second[1])[0][0];
  return { wall, u: wall === 'front' || wall === 'back' ? near.x : near.z };
}

function breedGlassSpot({ wall, u }, h) {
  const halfWidth = TANK.width / 2;
  const halfDepth = TANK.depth / 2;
  const along = wall === 'front' || wall === 'back' ? clamp(u, -halfWidth + 0.6, halfWidth - 0.6) : clamp(u, -halfDepth + 0.6, halfDepth - 0.6);
  if (wall === 'front') return { p: new THREE.Vector3(along, h, halfDepth - 0.03), n: new THREE.Vector3(0, 0, -1) };
  if (wall === 'back') return { p: new THREE.Vector3(along, h, -halfDepth + 0.03), n: new THREE.Vector3(0, 0, 1) };
  if (wall === 'left') return { p: new THREE.Vector3(-halfWidth + 0.03, h, along), n: new THREE.Vector3(1, 0, 0) };
  return { p: new THREE.Vector3(halfWidth - 0.03, h, along), n: new THREE.Vector3(-1, 0, 0) };
}

// Flat on the sand, for when there is nothing to fix eggs to.
function breedSandSpot(world, near) {
  return { p: new THREE.Vector3(near.x, world.floorHeight(near.x, near.z) + 0.04, near.z), n: new THREE.Vector3(0, 1, 0) };
}

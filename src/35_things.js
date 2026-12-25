// Food and the 3D models you put into the tank.
// Food can be alive (it wanders and tries to get away) or dead (it sinks and lies).
// `meal` is how much hunger it takes away; speeds are in tank units a second.
const FOOD_KINDS = {
  crab: { name: 'crab', radius: 0.55, rest: 0.3, meal: 0.45, walk: 0.7, flee: 1.9, eatSeconds: 6 },
  shrimp: { name: 'shrimp', radius: 0.45, rest: 0.2, meal: 0.25, walk: 0.5, flee: 2.6, eatSeconds: 4, darts: true },
  fish: { name: 'small fish', radius: 0.55, rest: 0.18, meal: 0.3, walk: 0.9, flee: 2.4, eatSeconds: 5, swims: true },
  clam: { name: 'clam', radius: 0.55, rest: 0.18, meal: 0.35, walk: 0, flee: 0, eatSeconds: 6 },
};

const MODEL_SIZE = 3.5;          // longest side of a model when it is first dropped in
const UNTURNED = new THREE.Quaternion();
// How many of each may be in the tank until you change it; there is no top.
const FIRST_LIMITS = { toys: 120, models: 120, food: 120 };

// A skin-less part with a dark outline, for the food animals.
function foodPart(group, geometry, material, outline, place = {}) {
  fillAttribute(geometry, 'thick', 1, () => 1);
  const mesh = new THREE.Mesh(geometry, material);
  if (outline) mesh.add(new THREE.Mesh(geometry, outline));
  if (place.at) mesh.position.set(...place.at);
  if (place.size) mesh.scale.set(...place.size);
  if (place.turn) mesh.rotation.set(...place.turn);
  group.add(mesh);
  return mesh;
}

// Builds one food animal, facing +Z. Returns the parts that move.
const FOOD_SHAPES = {
  crab(group, paint, outline) {
    const shell = paint('#d0663a');
    const limb = paint('#e58a4e');
    const black = paint('#140d0a');
    foodPart(group, new THREE.SphereGeometry(0.36, 14, 10), shell, outline, { size: [1.25, 0.55, 0.95] });
    const moving = [];
    const parts = [];                                  // what can be pulled off, legs first
    for (const side of [-1, 1]) {
      for (let place = 0; place < 4; place++) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.34, -0.02, 0.18 - place * 0.14);
        leg.rotation.y = side * (place - 1.2) * 0.28;
        foodPart(leg, new THREE.CylinderGeometry(0.045, 0.04, 0.32, 6), limb, outline,
          { at: [side * 0.14, 0.04, 0], turn: [0, 0, side * -1.15] });
        foodPart(leg, new THREE.CylinderGeometry(0.035, 0.012, 0.3, 6), limb, outline,
          { at: [side * 0.33, -0.05, 0], turn: [0, 0, side * 0.55] });
        group.add(leg);
        parts.push(leg);
        moving.push({ part: leg, axis: 'z', rest: 0, swing: 0.28, phase: place * 1.7 + side });
      }
      foodPart(group, new THREE.SphereGeometry(0.055, 8, 6), black, null, { at: [side * 0.11, 0.2, 0.3] });
    }
    for (const side of [-1, 1]) {
      const claw = new THREE.Group();
      claw.position.set(side * 0.28, 0.02, 0.3);
      foodPart(claw, new THREE.CylinderGeometry(0.06, 0.05, 0.3, 6), limb, outline,
        { at: [side * 0.02, 0, 0.06], turn: [1.2, 0, side * -0.6] });
      foodPart(claw, new THREE.SphereGeometry(0.14, 10, 8), shell, outline,
        { at: [side * 0.08, 0.01, 0.25], size: [0.8, 0.6, 1.25] });
      group.add(claw);
      parts.push(claw);
    }
    group.userData.parts = parts;
    return moving;
  },

  shrimp(group, paint, outline) {
    const body = paint('#f08f86');
    const pale = paint('#f7c1b4');
    const black = paint('#140d0a');
    for (let place = 0; place < 6; place++) {
      const bend = place / 5;
      foodPart(group, new THREE.SphereGeometry(0.17 - place * 0.017, 10, 8), place % 2 ? pale : body, outline,
        { at: [0, Math.sin(bend * 2.6) * 0.2 - 0.06, 0.28 - place * 0.13], size: [0.85, 1, 1.15] });
    }
    const tail = foodPart(group, new THREE.ConeGeometry(0.16, 0.24, 8), pale, outline,
      { at: [0, -0.04, -0.55], size: [1, 1, 0.3], turn: [1.5, 0, 0] });
    const moving = [{ part: tail, axis: 'x', rest: 1.5, swing: 0.35, phase: 0 }];
    for (const side of [-1, 1]) {
      foodPart(group, new THREE.SphereGeometry(0.05, 8, 6), black, null, { at: [side * 0.1, 0.02, 0.42] });
      const feeler = foodPart(group, new THREE.CylinderGeometry(0.012, 0.006, 0.6, 5), body, null,
        { at: [side * 0.16, 0.04, 0.66], turn: [1.35, 0, side * -0.45] });
      moving.push({ part: feeler, axis: 'x', rest: 1.35, swing: 0.14, phase: side });
    }
    return moving;
  },

  fish(group, paint, outline) {
    const body = paint('#9fc3d6');
    const fin = paint('#e8b552');
    const black = paint('#10171d');
    foodPart(group, new THREE.SphereGeometry(0.3, 16, 12), body, outline, { size: [0.55, 0.85, 1.7] });
    const tail = new THREE.Group();
    tail.position.set(0, 0, -0.45);
    foodPart(tail, new THREE.ConeGeometry(0.22, 0.32, 8), fin, outline,
      { at: [0, 0, -0.14], size: [0.2, 1, 1], turn: [1.57, 0, 0] });
    group.add(tail);
    foodPart(group, new THREE.ConeGeometry(0.14, 0.2, 8), fin, outline, { at: [0, 0.27, -0.02], size: [0.2, 1, 1] });
    for (const side of [-1, 1]) {
      foodPart(group, new THREE.SphereGeometry(0.055, 8, 6), black, null, { at: [side * 0.14, 0.06, 0.34] });
    }
    return [{ part: tail, axis: 'y', rest: 0, swing: 0.45, phase: 0 }];
  },

  clam(group, paint, outline) {
    const shell = paint('#cdb89a');
    const meat = paint('#e79a8e');
    const dome = () => new THREE.SphereGeometry(0.4, 18, 8, 0, TAU, 0, Math.PI / 2);
    shell.side = THREE.DoubleSide;
    const lower = new THREE.Group();                   // both halves turn on the hinge at the back
    lower.position.set(0, 0, -0.4);
    foodPart(lower, dome(), shell, outline, { at: [0, 0, 0.4], size: [1.25, 0.45, 1], turn: [Math.PI, 0, 0] });
    group.add(lower);
    const flesh = foodPart(group, new THREE.SphereGeometry(0.22, 10, 8), meat, null, { size: [1.3, 0.3, 1] });
    const lid = new THREE.Group();
    lid.position.set(0, 0, -0.4);
    foodPart(lid, dome(), shell, outline, { at: [0, 0, 0.4], size: [1.25, 0.5, 1] });
    const hole = foodPart(lid, new THREE.CircleGeometry(0.075, 14), paint('#2b170f'), null,
      { at: [0.04, 0.206, 0.46], turn: [-Math.PI / 2 + 0.1, 0, 0] });
    hole.visible = false;                              // until it is drilled
    group.add(lid);
    Object.assign(group.userData, { lid, lower, meat: flesh, hole });
    return [];
  },
};

class Food {
  constructor(scene, world, kind, alive, at) {
    this.isFood = true;
    this.world = world;
    this.kind = kind;
    this.spec = FOOD_KINDS[kind];
    this.radius = this.spec.radius;
    this.alive = alive;
    this.present = true;
    this.held = false;
    this.dragged = false;
    this.ignoreFor = 0;
    this.stamina = 1;
    this.fright = 0;
    this.clock = Math.random() * 10;
    this.wanderFor = 0;
    this.struggle = 0;              // 1 = thrashing in the octopus's grip
    this.dart = 0;                  // a swimmer's quick bursts
    this.dodgeLeft = 0;
    this.heading = Math.random() * TAU;
    this.speed = 0;
    this.position = at.clone();
    this.lastPosition = at.clone();

    this.group = new THREE.Group();
    const outline = makeOutlineMaterial('#2a150f', 0.035);
    const paint = (color) => {
      const shade = new THREE.Color(color);
      if (!alive) shade.lerp(new THREE.Color('#8c8a82'), 0.4);
      return makeFlatMaterial(`#${shade.getHexString()}`, { caustics: 0.25 });
    };
    this.body = new THREE.Group();
    this.moving = FOOD_SHAPES[kind](this.body, paint, outline);
    if (kind === 'clam') this.body.scale.setScalar(1.35); // big enough to see it being opened
    this.group.add(this.body);
    this.group.position.copy(at);
    if (!alive) {
      if (kind === 'clam') this.open();
      else this.body.rotation.z = kind === 'fish' ? Math.PI / 2 : Math.PI;
    }
    scene.add(this.group);
  }

  get label() { return this.spec.name; }

  get flees() { return this.alive && this.spec.flee > 0; }

  open() { this.setGap(0.9); }

  // How far a clam's two halves are apart, as a turn at the hinge.
  setGap(gap) {
    const { lid, lower } = this.body.userData;
    if (!lid) return;
    lid.rotation.x = -gap;
    lower.rotation.x = gap * 0.3;
  }

  // A sudden burst sideways, away from a strike.
  dodge(from) {
    const side = Math.random() < 0.5 ? 1 : -1;
    this.dodgeHeading = Math.atan2(this.position.x - from.x, this.position.z - from.z) + side * (0.7 + Math.random() * 0.7);
    this.dodgeLift = Math.random() * 2.5 - 0.8;
    this.dodgeLeft = 0.6;
    this.startle();
  }

  // Something frightened it.
  startle() { this.fright = 2.5; }

  update(dt, octopus) {
    this.lastPosition.copy(this.position);
    this.ignoreFor = Math.max(0, this.ignoreFor - dt);
    this.fright = Math.max(0, this.fright - dt);
    this.clock += dt * (this.alive ? 1 + this.speed + this.struggle * 1.6 : 0);
    for (const limb of this.moving) {
      if (limb.part.userData.off) continue;
      const busy = this.held ? 0.3 + this.struggle * 1.5 : 0.25 + Math.min(1, this.speed);
      const swing = this.alive ? limb.swing * busy : 0;
      limb.part.rotation[limb.axis] = limb.rest + Math.sin(this.clock * 9 + limb.phase) * swing;
    }
    if (this.spec.swims && this.alive) this.body.rotation.y = Math.sin(this.clock * 17) * 0.4 * this.struggle;
    if (this.boxed) { this.boxed.keepFood(this); this.speed = 0; return; } // shut inside a puzzle or model
    if (this.held || this.dragged) { this.speed = 0; return; }

    const floor = this.world.surfaceHeight(this.position.x, this.position.z);
    const rest = floor + this.spec.rest;
    const swimmer = this.alive && this.spec.swims;
    // Dropped food sinks until it reaches something.
    if (!swimmer && this.position.y > rest + 0.6) {
      this.position.y -= (this.alive ? 2 : 1.5) * dt;
      this.position.x += Math.sin(this.position.y * 1.7) * 0.25 * dt;
      return;
    }
    if (!this.alive || this.spec.walk === 0) {
      this.position.y += (rest - this.position.y) * ease(6, dt);
      this.speed = 0;
      return;
    }
    this.move(dt, octopus, rest);
  }

  move(dt, octopus, rest) {
    const spec = this.spec;
    const awayX = this.position.x - octopus.position.x;
    const awayZ = this.position.z - octopus.position.z;
    const distance = Math.hypot(awayX, awayZ) || 1;
    // A quick or big movement is noticed from further off than a slow creep.
    const fast = ['pounce', 'swim', 'chase', 'strike'].includes(octopus.mode) || octopus.velocity.length() > 1.1;
    const notices = octopus.gait === 'stalk' && octopus.mode === 'crawl' ? 2.4 : fast ? 4.8 : 3.4;
    if (distance < notices) this.fright = Math.max(this.fright, 0.8);

    let speed = 0;
    if (this.fright > 0) {
      let wantX = awayX / distance;
      let wantZ = awayZ / distance;
      // Slide along the glass instead of pushing into it.
      if (Math.abs(this.position.x) > TANK.width / 2 - 3.5 || Math.abs(this.position.z) > TANK.depth / 2 - 3.5) {
        const side = (wantX * -this.position.z + wantZ * this.position.x) >= 0 ? 1 : -1;
        const length = Math.hypot(this.position.x, this.position.z) || 1;
        wantX = wantX * 0.3 - side * this.position.z / length;
        wantZ = wantZ * 0.3 + side * this.position.x / length;
      }
      this.heading = Math.atan2(wantX, wantZ) + noise1(this.clock * 0.7) * 0.5;
      speed = spec.flee * (0.3 + 0.7 * this.stamina);
      if (spec.darts) speed *= Math.sin(this.clock * 2.2) > -0.2 ? 1.4 : 0.15;
      if (spec.swims) {                                 // short quick bursts while it still can
        this.dart -= dt;
        if (this.dart < -0.9 - Math.random()) this.dart = 0.35;
        if (this.dart > 0 && this.stamina > 0.25) speed *= 1.7;
      }
      this.stamina = Math.max(0, this.stamina - dt * (spec.swims ? 0.09 : 0.14)); // it tires
    } else {
      this.wanderFor -= dt;
      if (this.wanderFor <= 0) {
        this.wanderFor = 1.5 + Math.random() * 3.5;
        this.heading = Math.random() * TAU;
        this.idle = !spec.swims && Math.random() < 0.45;
      }
      speed = this.idle ? 0 : spec.walk * 0.6;
      this.stamina = Math.min(1, this.stamina + dt * 0.05);
    }
    if (this.dodgeLeft > 0) {
      this.dodgeLeft -= dt;
      this.heading = this.dodgeHeading;
      speed = Math.max(speed, spec.flee * 2.1 * (0.35 + 0.65 * this.stamina));
    }
    this.speed += (speed - this.speed) * ease(this.dodgeLeft > 0 ? 14 : 6, dt);

    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z += Math.cos(this.heading) * this.speed * dt;
    const limitX = TANK.width / 2 - 2;
    const limitZ = TANK.depth / 2 - 2;
    if (Math.abs(this.position.x) > limitX || Math.abs(this.position.z) > limitZ) this.wanderFor = 0;
    this.position.x = clamp(this.position.x, -limitX, limitX);
    this.position.z = clamp(this.position.z, -limitZ, limitZ);

    let height = rest;
    if (spec.swims) {
      // Calm it stays low; frightened it flees up, lower again as it tires.
      height = this.fright > 0
        ? rest + 1.4 + this.stamina * 3.4 + noise1(this.clock * 0.12) * 1.4 + (this.dodgeLeft > 0 ? this.dodgeLift : 0)
        : rest + 1.1 + noise1(this.clock * 0.18) * 0.6;
      height = clamp(height, rest + 0.3, TANK.height - 3.5);
    }
    this.position.y += (height - this.position.y) * ease(spec.swims ? (this.fright > 0 ? 2.2 : 1.6) : 8, dt);
    // Crabs walk sideways.
    const facing = this.heading + (this.kind === 'crab' ? Math.PI / 2 : 0);
    const turn = Math.atan2(Math.sin(facing - this.group.rotation.y), Math.cos(facing - this.group.rotation.y));
    this.group.rotation.y += turn * ease(8, dt);
  }

  draw(amount) { this.group.position.lerpVectors(this.lastPosition, this.position, amount); }

  dispose() {
    this.present = false;
    this.group.removeFromParent();
    this.group.traverse((thing) => thing.geometry?.dispose());
  }
}

// A 3D model you added. The octopus treats it like a new rock: something solid
// with a rounded shape fitted around it, which it can stand on and feel over.
class Model {
  constructor(scene, world, object, name, zUp, toy = null) {
    this.isModel = true;
    this.world = world;
    this.name = name;
    this.size = MODEL_SIZE;
    this.falling = true;
    this.dragged = false;
    this.toy = toy;                             // one of TOYS, or null for your own file
    this.buoyancy = toy?.float ?? 'sink';
    this.velocity = new THREE.Vector3();
    this.turnY = 0;
    this.spin = 0;
    this.clock = Math.random() * 10;
    this.carried = false;                       // an arm has it off the sand
    this.tumble = new THREE.Quaternion();       // how far it has been turned over
    this.twisted = 0;                           // turned round on the spot
    this.pop = 0;                               // seconds of bobbing back up after being let go
    this.box = null;                            // set when it has something shut inside
    this.object = object;
    this.parts = object.userData;               // lids and other parts that move

    const upright = new THREE.Group();
    upright.add(object);
    if (zUp) upright.rotation.x = -Math.PI / 2; // printing files point up along Z
    upright.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(upright);
    const extent = box.getSize(new THREE.Vector3());
    const longest = Math.max(extent.x, extent.y, extent.z);
    if (!(longest > 0) || !Number.isFinite(longest)) throw new Error('the file holds no shape');
    this.unit = extent.divideScalar(longest);
    const middle = box.getCenter(new THREE.Vector3());
    upright.position.sub(middle);
    this.fitted = new THREE.Group();
    this.fitted.add(upright);
    this.base = 1 / longest;
    if (!toy) this.dressUp(object);

    this.group = new THREE.Group();
    this.group.add(this.fitted);
    scene.add(this.group);

    const center = new THREE.Vector3((Math.random() - 0.5) * 10, TANK.height - 4, (Math.random() - 0.3) * 7);
    this.entry = { name, center, radii: new THREE.Vector3(), mesh: this.group, thing: this, novelty: 1 };
    this.resize(toy?.size ?? MODEL_SIZE);
    // Where the current brings a floating or hanging thing back to.
    this.home = center.clone();
    if (this.buoyancy === 'float') this.home.y = TANK.height - 0.4 - this.entry.radii.y * 0.4;
    else if (this.buoyancy === 'hang') this.home.y = 3.4 + Math.random() * 2.4;
    if (this.buoyancy !== 'sink') center.y = Math.min(this.home.y, 9);
    world.rocks.push(this.entry);
    this.draw();
  }

  // What the status line says about a ready-made toy.
  get note() { return this.toy?.note ?? ''; }

  // Not something to stand on: falling, being dragged or carried, or off the sand.
  get adrift() { return this.dragged || this.falling || this.carried || this.buoyancy !== 'sink'; }

  get small() { return this.size3 < 0.8; }

  // How far it reaches from its middle.
  get size3() { const radii = this.entry.radii; return Math.max(radii.x, radii.y, radii.z); }

  // The octopus lets go of it: it sinks again, or bobs back up.
  letGo() {
    this.carried = false;
    this.velocity.set(0, 0, 0);
    if (this.buoyancy === 'sink') this.falling = true;
    else { this.velocity.y = 2.5; this.pop = 4; }
  }

  // Where a shut-in creature sits.
  keepFood(food) {
    this.group.updateMatrixWorld(true);
    const inside = this.parts.inside;
    if (inside) this.object.localToWorld(food.position.set(...inside));
    else food.position.copy(this.entry.center);
    food.group.scale.setScalar(this.toy?.shrink ?? 1);
  }

  // A push from an arm, the body or a squirt of water. Only loose toys give way.
  nudge(push) {
    if (!this.toy || this.toy.heavy || this.dragged || this.carried) return;
    this.velocity.add(push);
    const speed = this.velocity.length();
    if (speed > 4.5) this.velocity.multiplyScalar(4.5 / speed);
    this.spin = clamp(this.spin + (Math.random() - 0.5) * push.length(), -2, 2);
  }

  // Set down somewhere by hand: that is its new home.
  putDown() {
    this.velocity.set(0, 0, 0);
    this.home.x = this.entry.center.x;
    this.home.z = this.entry.center.z;
    if (this.buoyancy === 'hang') this.home.y = this.entry.center.y;
    this.falling = true;
  }

  // Cel-shaded paint and dark edges, keeping the model's own colours where it has them.
  dressUp(object) {
    const meshes = [];
    object.traverse((part) => { if (part.isMesh) meshes.push(part); });
    for (const mesh of meshes) {
      if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
      const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const colour = new THREE.Color('#a9bccb');
      const painted = mesh.geometry.attributes.color;
      if (painted) {
        const sum = [0, 0, 0];
        for (let index = 0; index < painted.count; index++) {
          sum[0] += painted.getX(index); sum[1] += painted.getY(index); sum[2] += painted.getZ(index);
        }
        colour.setRGB(sum[0] / painted.count, sum[1] / painted.count, sum[2] / painted.count);
      } else if (source?.color && !(source.name === '' && source.color.getHex() === 0xffffff)) {
        colour.copy(source.color);
      }
      mesh.material = makeFlatMaterial(`#${colour.getHexString()}`, { side: THREE.DoubleSide, caustics: 0.7 });
      const triangles = (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
      if (triangles < 120000) {
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 38),
          new THREE.LineBasicMaterial({ color: '#17222c' })));
      }
    }
  }

  resize(size) {
    this.size = clamp(size, this.toy ? 0.4 : 0.9, 9);
    this.fitted.scale.setScalar(this.size * this.base);
    this.entry.radii.set(this.unit.x, this.unit.y, this.unit.z)
      .multiplyScalar(this.size * 0.55).max(new THREE.Vector3(0.3, 0.3, 0.3));
    this.falling = true;
  }

  update(dt, octopus) {
    if (this.dragged || this.carried) return;
    const center = this.entry.center;
    const radii = this.entry.radii;
    const velocity = this.velocity;
    this.clock += dt;
    this.tumble.slerp(UNTURNED, ease(2.2, dt)); // it settles the right way up

    // The body shoves it aside.
    if (this.toy && !this.toy.heavy && octopus) {
      const reach = Math.max(radii.x, radii.z) * 0.7;
      for (const sphere of octopus.bodySpheres) {
        const away = new THREE.Vector3().subVectors(center, sphere.center);
        const gap = away.length();
        const room = sphere.radius + reach;
        if (gap < room && gap > 1e-3) velocity.addScaledVector(away, (room - gap) / gap * 7 * dt);
      }
    }

    const beforeX = center.x;
    const beforeZ = center.z;
    center.x = clamp(center.x + velocity.x * dt, -TANK.width / 2 + radii.x, TANK.width / 2 - radii.x);
    center.z = clamp(center.z + velocity.z * dt, -TANK.depth / 2 + radii.z, TANK.depth / 2 - radii.z);
    this.turnY += this.spin * dt;
    this.spin *= Math.exp(-0.8 * dt);

    if (this.buoyancy === 'sink') {
      const rest = this.world.surfaceHeight(center.x, center.z, this.entry) + radii.y * 0.92;
      if (!this.falling && rest > center.y + 0.3) { // ran into something tall
        center.x = beforeX;
        center.z = beforeZ;
        velocity.set(0, 0, 0);
        return;
      }
      velocity.multiplyScalar(Math.exp(-3 * dt));
      velocity.y = 0;
      if (center.y > rest + 0.02) center.y = Math.max(rest, center.y - 2.6 * dt);
      else { center.y = rest; this.falling = false; }
      return;
    }

    // Floating and hanging things drift back to where they were.
    const height = this.home.y + Math.sin(this.clock * 1.1) * 0.12;
    velocity.x += (this.home.x - center.x) * 0.3 * dt;
    velocity.z += (this.home.z - center.z) * 0.3 * dt;
    velocity.y += clamp(height - center.y, -1.6, 1.6) * 1.8 * dt;
    velocity.x *= Math.exp(-0.7 * dt);
    velocity.z *= Math.exp(-0.7 * dt);
    velocity.y *= Math.exp(-1.6 * dt);
    if (this.pop > 0) {                                  // let go: it shoots back up
      this.pop -= dt;
      velocity.y += 7 * dt;
      if (center.y >= this.home.y - 0.6) { this.pop = 0; this.surfaced = true; }
    }
    center.y = clamp(center.y + velocity.y * dt, this.world.floorHeight(center.x, center.z) + radii.y, TANK.height - 0.3);
    this.falling = false;
  }

  draw() {
    this.group.position.copy(this.entry.center);
    let turn = this.twisted;
    let lean = 0;
    if (this.toy) {
      // Round things turn; long ones only rock, so they keep the shape you touch.
      const round = Math.abs(this.unit.x - this.unit.z) < 0.25;
      turn += round ? this.turnY : Math.sin(this.turnY) * 0.2;
      if (this.buoyancy !== 'sink') lean = clamp(-this.velocity.x * 0.18, -0.5, 0.5) + Math.sin(this.clock * 0.8) * 0.07;
    }
    this.group.rotation.set(0, turn, lean);
    this.group.quaternion.premultiply(this.tumble);
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((part) => part.geometry?.dispose());
  }
}

// An empty shell, or a leg: it drops to the sand and stays there.
const MOST_SCRAPS = 40;
class Scrap {
  constructor(scene, world, part, { lift = 0.08, flip = 0, push = null } = {}) {
    this.world = world;
    this.part = part;
    this.lift = lift;
    part.userData.off = true;
    scene.attach(part);             // keeps its place in the tank
    const turn = new THREE.Euler().setFromQuaternion(part.quaternion, 'YXZ');
    this.flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(flip, turn.y + (Math.random() - 0.5) * 1.5, 0, 'YXZ'));
    this.velocity = push ? push.clone() : new THREE.Vector3((Math.random() - 0.5) * 2, 0.6, (Math.random() - 0.5) * 2);
    this.resting = false;
  }

  get position() { return this.part.position; }

  update(dt) {
    if (this.resting) return;
    const position = this.position;
    this.velocity.y -= 3 * dt;                          // it sinks
    this.velocity.multiplyScalar(Math.exp(-1.4 * dt));
    position.addScaledVector(this.velocity, dt);
    position.x = clamp(position.x, -TANK.width / 2 + 0.8, TANK.width / 2 - 0.8);
    position.z = clamp(position.z, -TANK.depth / 2 + 0.8, TANK.depth / 2 - 0.8);
    this.part.quaternion.slerp(this.flat, ease(3, dt));
    const ground = this.world.surfaceHeight(position.x, position.z) + this.lift;
    if (position.y <= ground) {
      position.y = ground;
      this.velocity.multiplyScalar(Math.exp(-8 * dt));
      this.velocity.y = 0;
      if (this.velocity.lengthSq() < 0.01) { this.resting = true; this.part.quaternion.copy(this.flat); }
    }
  }

  dispose() {
    this.part.removeFromParent();
    this.part.traverse((thing) => thing.geometry?.dispose());
  }
}

// Small bits: meat carried to the mouth, shell dust from drilling.
class Morsels {
  constructor(scene) {
    this.scene = scene;
    this.bits = [];
    this.geometry = new THREE.SphereGeometry(1, 8, 6);
    this.materials = {};
  }

  // `to` is a function, so the bit can follow a moving mouth.
  add(from, to, color, size = 0.09, seconds = 0.8) {
    this.materials[color] ??= new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(this.geometry, this.materials[color]);
    mesh.scale.setScalar(size);
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.bits.push({ mesh, from: from.clone(), to, clock: 0, seconds });
  }

  update(dt) {
    // These take no light by themselves, so they are dimmed by the time of day here.
    for (const [color, material] of Object.entries(this.materials)) {
      material.color.set(color).multiply(SHARED.ambient.value);
    }
    const target = new THREE.Vector3();
    for (const bit of this.bits) {
      bit.clock += dt;
      const part = clamp(bit.clock / bit.seconds, 0, 1);
      bit.mesh.position.lerpVectors(bit.from, bit.to(target), smooth(0, 1, part));
      bit.mesh.position.y += Math.sin(Math.PI * part) * 0.3;
      if (part >= 1) bit.mesh.removeFromParent();
    }
    this.bits = this.bits.filter((bit) => bit.clock < bit.seconds);
  }
}

// Everything you have put in.
class Things {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.food = [];
    this.models = [];
    this.scraps = [];
    this.morsels = new Morsels(scene);
    this.puffs = new Puffs(scene);
    this.limits = { ...FIRST_LIMITS };
    this.ink = new Ink(scene);
    this.feeding = new FeedingSpot(scene, world);
    this.daylight = new Daylight(scene);
  }

  // Makes room for one more: the oldest of that kind goes when the tank is full.
  // Stones and puzzles count as toys.
  makeRoom(kind) {
    const limit = Math.max(1, this.limits[kind]);
    if (kind === 'food') {
      while (this.food.length >= limit) this.removeFood(this.food.find((food) => !food.held && !food.boxed) ?? this.food[0]);
      return;
    }
    const same = () => this.models.filter((model) => (kind === 'toys' ? model.toy : !model.toy));
    for (let list = same(); list.length >= limit; list = same()) this.removeSolid(list[0].entry);
  }

  // Puts in something built from a toy description.
  place(toy, name) {
    this.makeRoom('toys');
    const model = new Model(this.scene, this.world, buildToy(toy), name, false, toy);
    this.models.push(model);
    this.world.pickables.push(model.group);
    return model;
  }

  addScrap(part, options) {
    if (this.scraps.length >= MOST_SCRAPS) this.removeScrap(this.scraps[0]);
    this.scraps.push(new Scrap(this.scene, this.world, part, options));
  }

  removeScrap(scrap) {
    scrap.dispose();
    this.scraps = this.scraps.filter((entry) => entry !== scrap);
  }

  // Drops in one of the ready-made toys.
  addToy(id) {
    const toy = TOYS.find((entry) => entry.id === id);
    if (!toy) return null;
    return this.place(toy, `the ${toy.name}`);
  }

  // The octopus squirts a toy away with water from its siphon.
  squirt(octopus, model) {
    const toward = new THREE.Vector3().subVectors(model.entry.center, octopus.position).normalize();
    const from = octopus.position.clone().addScaledVector(toward, 0.9);
    this.puffs.emit(from, toward);
    model.nudge(toward.clone().multiplyScalar(4));
    octopus.velocity.addScaledVector(toward, -1.6);
    octopus.pulse = 1;
  }

  addFood(kind, alive, at) {
    this.makeRoom('food');
    const spot = at ?? new THREE.Vector3((Math.random() - 0.5) * 18, TANK.height - 3, (Math.random() - 0.3) * 11);
    const food = new Food(this.scene, this.world, kind, alive, spot);
    this.food.push(food);
    return food;
  }

  addModel(object, name, zUp) {
    this.makeRoom('models');
    const model = new Model(this.scene, this.world, object, name, zUp);
    this.models.push(model);
    this.world.pickables.push(model.group);
    return model;
  }

  removeFood(food) {
    if (food.boxed?.box?.food === food) food.boxed.box.food = null; // it was shut in something
    food.dispose();
    this.food = this.food.filter((entry) => entry !== food);
  }

  // Takes out a rock or a model.
  removeSolid(entry) {
    this.world.removeRock(entry);
    if (entry.thing) {
      if (entry.thing.box?.food) this.removeFood(entry.thing.box.food);
      entry.thing.dispose();
      this.models = this.models.filter((model) => model !== entry.thing);
    }
  }

  // The nearest piece of food worth going after.
  tempting(from) {
    let best = null;
    let bestDistance = Infinity;
    for (const food of this.food) {
      if (food.held || food.boxed || food.dragged || food.ignoreFor > 0) continue;
      if (food.position.y > 7 && !(food.alive && food.spec.swims)) continue; // still sinking
      const distance = food.position.distanceTo(from);
      if (distance < bestDistance) { best = food; bestDistance = distance; }
    }
    return best;
  }

  update(dt, octopus) {
    this.food = this.food.filter((food) => food.present); // eaten food drops off the list
    for (const food of this.food) food.update(dt, octopus);
    for (const model of this.models) {
      model.update(dt, octopus);
      if (model.surfaced) { model.surfaced = false; this.puffs.emit(model.entry.center, new THREE.Vector3(0, -0.4, 0), 12); }
    }
    for (const scrap of this.scraps) scrap.update(dt);
    this.morsels.update(dt);
    this.puffs.update(dt);
    this.ink.update(dt);
    this.feeding.update(dt, this);
    this.daylight.update(dt);
  }

  draw(amount) {
    for (const food of this.food) food.draw(amount);
    for (const model of this.models) model.draw();
    this.puffs.draw();
    this.ink.draw();
  }
}

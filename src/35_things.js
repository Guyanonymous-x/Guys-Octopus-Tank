// Food and the 3D models you put into the tank.
// Food can be alive (it wanders and tries to get away) or dead (it sinks and lies).
// Each kind of food is a file in src/food that calls registerFood(); what a
// food's file can say is set out in src/creatures/README.md.
// `meal` is how much hunger it takes away; speeds are in tank units a second.
const FOOD_KINDS = {};
// How an octopus eats one that says nothing else: along an arm to the mouth.
const PLAIN_MEALS = { live: ['bite', 'pass', 'eat'], dead: ['feel', 'pass', 'eat'] };
function registerFood(kind, spec) {
  if (!spec?.build) throw new Error(`registerFood("${kind}"): "build" is missing`);
  const name = spec.name ?? kind;
  FOOD_KINDS[kind] = {
    name, button: name[0].toUpperCase() + name.slice(1), order: 10, radius: 0.5, rest: 0.2, meal: 0.25,
    walk: 0.5, flee: 2, eatSeconds: 5, meals: PLAIN_MEALS, ...spec,
  };
}
const foodKinds = () => Object.keys(FOOD_KINDS).sort((first, second) => FOOD_KINDS[first].order - FOOD_KINDS[second].order);

const MODEL_SIZE = 3.5;          // longest side of a model when it is first dropped in
const UNTURNED = new THREE.Quaternion();
// How many of each may be in the tank until you change it; there is no top.
// `food` is for food creatures dropped in; `born` is where births stop, counting
// every food creature in the tank. `unlimited` is the "powerful computer" tick
// box: no limit on toys, stones, plants (87_plants.js counts those) or births.
const FIRST_LIMITS = { toys: 100, stones: 200, plants: 100, models: 120, food: 120, born: 100, unlimited: false };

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
    this.holder = null;             // the animal that has it, while `held`
    this.shunnedBy = new Map();     // animal -> seconds it leaves this one alone
    this.body = new THREE.Group();
    this.moving = this.spec.build(this.body, paint, outline) ?? [];
    if (this.spec.scale) this.body.scale.setScalar(this.spec.scale);
    this.group.add(this.body);
    this.group.position.copy(at);
    if (!alive) {
      if (this.spec.dead) this.spec.dead(this);
      else this.body.rotation.z = this.spec.deadTurn ?? Math.PI;
    }
    // A crawler (spec.crawls) goes over sand, rocks, things and the glass.
    this.crawler = this.spec.crawls ? world.newCrawler(at, { lift: this.spec.rest }) : null;
    scene.add(this.group);
  }

  get label() { return this.spec.name; }

  get flees() { return this.alive && this.spec.flee > 0; }

  open() { this.setGap(0.9); }

  // How far a clam's two halves are apart, as a turn at the hinge.
  setGap(gap) {
    if (this.spec.setGap) { this.spec.setGap(this, gap); return; }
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

  // Who it has to watch out for: of the animals in the tank, those that eat
  // its kind. (A lone animal may be handed over as it is.)
  threats(hunters) {
    return [hunters].flat().map((hunter) => (hunter?.menaceTo ? hunter.menaceTo(this.kind) : hunter)).filter(Boolean);
  }

  // The one most alarming now: where away from it lies, how far, and from how
  // far off it is noticed.
  nearestThreat(threats) {
    let worst = null;
    for (const hunter of threats) {
      const awayX = this.position.x - hunter.position.x;
      const awayZ = this.position.z - hunter.position.z;
      const distance = Math.hypot(awayX, awayZ) || 1;
      // A quick or big movement is noticed from further off than a slow creep.
      const fast = ['pounce', 'swim', 'chase', 'strike'].includes(hunter.mode) || hunter.velocity.length() > 1.1;
      const notices = hunter.gait === 'stalk' && hunter.mode === 'crawl' ? 2.4 : fast ? 4.8 : 3.4;
      if (!worst || distance - notices < worst.distance - worst.notices) worst = { hunter, awayX, awayZ, distance, notices };
    }
    return worst;
  }

  update(dt, hunters) {
    this.lastPosition.copy(this.position);
    this.ignoreFor = Math.max(0, this.ignoreFor - dt);
    for (const [who, left] of this.shunnedBy) {
      if (left <= dt) this.shunnedBy.delete(who);
      else this.shunnedBy.set(who, left - dt);
    }
    this.fright = Math.max(0, this.fright - dt);
    this.clock += dt * (this.alive ? 1 + this.speed + this.struggle * 1.6 : 0);
    if (this.spec.animate) this.spec.animate(this, dt);
    else {
      for (const limb of this.moving) {
        if (limb.part.userData.off) continue;
        const busy = this.held ? 0.3 + this.struggle * 1.5 : 0.25 + Math.min(1, this.speed);
        const swing = this.alive ? limb.swing * busy : 0;
        limb.part.rotation[limb.axis] = limb.rest + Math.sin(this.clock * 9 + limb.phase) * swing;
      }
    }
    if (this.spec.swims && this.alive) this.body.rotation.y = Math.sin(this.clock * 17) * 0.4 * this.struggle;
    if (this.boxed || this.held || this.dragged) {
      if (this.crawler) Object.assign(this.crawler, { entry: null, on: 'water' });
      if (this.boxed) this.boxed.keepFood(this);        // shut inside a puzzle or model
      this.speed = 0;
      return;
    }
    if (this.crawler) { this.crawlAbout(dt, this.threats(hunters)); return; }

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
    if (this.spec.move) this.spec.move(this, dt, this.threats(hunters), rest);
    else this.move(dt, this.threats(hunters), rest);
  }

  // A crawling one (a snail, a starfish): over sand, rocks, things and glass.
  crawlAbout(dt, threats) {
    const crawler = this.crawler;
    const spec = this.spec;
    crawler.position.copy(this.position);
    let speed = 0;
    if (this.alive && spec.walk > 0) {
      const threat = this.nearestThreat(threats);
      if (threat && threat.distance < threat.notices) this.fright = Math.max(this.fright, 0.8);
      if (this.fright > 0 && spec.flee > 0 && threat) {
        const away = new THREE.Vector3(threat.awayX, 0.2, threat.awayZ).projectOnPlane(crawler.normal);
        if (away.lengthSq() > 1e-4) crawler.heading.lerp(away.normalize(), ease(3, dt)).normalize();
        speed = spec.flee * (0.3 + 0.7 * this.stamina);
        this.stamina = Math.max(0, this.stamina - dt * 0.14);
      } else {
        this.wanderFor -= dt;
        if (this.wanderFor <= 0) {
          this.wanderFor = 3 + Math.random() * 6;
          crawler.heading.applyAxisAngle(crawler.normal, (Math.random() - 0.5) * 2.4);
          this.idle = Math.random() < 0.35;
        }
        speed = this.idle ? 0 : spec.walk * 0.6;
        this.stamina = Math.min(1, this.stamina + dt * 0.05);
      }
    }
    this.speed += (speed - this.speed) * ease(6, dt);
    this.world.crawl(crawler, this.speed * dt, dt);
    this.position.copy(crawler.position);
    // Its feet to whatever it is on, its front the way it goes.
    const right = new THREE.Vector3().crossVectors(crawler.normal, crawler.heading);
    const wanted = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, crawler.normal, crawler.heading));
    this.group.quaternion.slerp(wanted, ease(8, dt));
  }

  move(dt, threats, rest) {
    const spec = this.spec;
    const threat = this.nearestThreat(threats);
    if (threat && threat.distance < threat.notices) this.fright = Math.max(this.fright, 0.8);

    let speed = 0;
    if (this.fright > 0) {
      let wantX = threat ? threat.awayX / threat.distance : Math.sin(this.heading);
      let wantZ = threat ? threat.awayZ / threat.distance : Math.cos(this.heading);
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
    const facing = this.heading + (this.spec.sideways ? Math.PI / 2 : 0);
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

const MOST_HIDE = 14;                 // the longest side of a hide: a den for the biggest octopus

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
    this.lie = new THREE.Quaternion();          // how it lies: the physics turns it
    this.yawValue = 0;
    this.spin = 0;
    this.clock = Math.random() * 10;
    this.carried = false;                       // an arm has it off the sand
    this.tumble = new THREE.Quaternion();       // how far it has been turned over in the arms
    this.twisted = 0;                           // turned round on the spot
    this.flood = 0;                             // how far an open float has filled with water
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

    // A toy made of jointed pieces (a chain, a rope) bends; each piece is one of these.
    const pieces = object.children.filter((child) => child.userData.link);
    this.soft = pieces.length ? pieces : null;

    const center = new THREE.Vector3((Math.random() - 0.5) * 10, TANK.height - 4, (Math.random() - 0.3) * 7);
    this.entry = { name, center, radii: new THREE.Vector3(), turn: this.group.quaternion, mesh: this.group, thing: this, novelty: 1 };
    this.resize(toy?.size ?? MODEL_SIZE);
    // Where the current brings a floating or hanging thing back to.
    this.home = center.clone();
    if (this.buoyancy === 'float') this.home.y = TANK.height - 0.4 - this.entry.radii.y * 0.4;
    else if (this.buoyancy === 'hang') this.home.y = 3.4 + Math.random() * 2.4;
    if (this.buoyancy !== 'sink') center.y = Math.min(this.home.y, 9);
    world.rocks.push(this.entry);
    this.orient();
    world.physics.addModel(this);
    this.draw();
  }

  // What the status line says about a ready-made toy.
  get note() { return this.toy?.note ?? ''; }

  // Which way round it was set down.
  get turnY() { return this.yawValue; }

  set turnY(value) {
    this.yawValue = value;
    this.lie.setFromAxisAngle(AXIS_UP, value);
  }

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
    this.size = clamp(size, this.toy ? 0.4 : 0.9, this.toy?.hide ? MOST_HIDE : 9);
    this.fitted.scale.setScalar(this.size * this.base);
    this.entry.radii.set(this.unit.x, this.unit.y, this.unit.z)
      .multiplyScalar(this.size * 0.55).max(new THREE.Vector3(0.3, 0.3, 0.3));
    refreshSpan(this.entry);
    this.falling = true;
  }

  // Falling, sinking, stacking and floating are the physics' work (28_physics.js).
  // Here: the animals' bodies brushing it aside, and water getting in.
  update(dt, octopus) {
    // Water gets in whether or not anything has hold of it.
    if (this.toy?.lid && this.lidOpen && this.flood < 1 && this.toy.float !== 'sink') this.takeWater(dt);
    if (this.dragged || this.carried) return;
    const center = this.entry.center;
    this.clock += dt;
    this.tumble.slerp(UNTURNED, ease(2.2, dt)); // the turn the arms gave it wears off

    // The animals' bodies shove it aside.
    if (this.toy && !this.toy.heavy) {
      const reach = widthOf(this.entry) * 0.7;
      for (const mover of [octopus].flat()) {
        if (mover?.velocity && mover.velocity.lengthSq() < 0.16) continue; // lying still, it shoves nothing
        for (const sphere of mover?.bodySpheres ?? []) {
          const away = new THREE.Vector3().subVectors(center, sphere.center);
          const gap = away.length();
          const room = sphere.radius + reach;
          if (gap < room && gap > 1e-3) this.velocity.addScaledVector(away, (room - gap) / gap * 7 * dt);
        }
      }
    }
  }

  // A float or a hanging bottle with its lid off fills with water and goes down.
  // It stays full, so putting the lid back does not bring it up again.
  takeWater(dt) {
    const before = this.flood;
    this.flood = Math.min(1, this.flood + dt * 0.35);
    if (Math.floor(before * 5) !== Math.floor(this.flood * 5)) this.surfaced = true; // air bubbling out
    if (this.flood >= 0.6 && this.buoyancy !== 'sink') {
      this.buoyancy = 'sink';
      this.pop = 0;
      this.falling = true;
    }
  }

  // The turn in the arms (`tumble`) that would leave it facing `way`.
  turnFor(way) {
    return this.lie.clone().multiply(new THREE.Quaternion().setFromAxisAngle(AXIS_UP, this.twisted)).invert().premultiply(way);
  }

  // The way it is drawn: how it lies, any twist about its own upright, and any turn in the arms.
  orient() {
    if (this.soft) this.group.quaternion.identity();
    else this.group.quaternion.setFromAxisAngle(AXIS_UP, this.twisted).premultiply(this.lie).premultiply(this.tumble);
    refreshSpan(this.entry);
  }

  draw() {
    this.group.position.copy(this.entry.center);
    // What floats or hangs in the water is never quite still in it.
    if (this.buoyancy !== 'sink' && !this.soft && !this.dragged && !this.carried) this.group.position.y += Math.sin(this.clock * 1.1) * 0.05;
    this.orient();
    if (this.marker) { // the gold ring stays over it, however it lies
      this.marker.quaternion.copy(this.group.quaternion).invert();
      this.marker.position.set(0, tallOf(this.entry) + 0.45, 0).applyQuaternion(this.marker.quaternion);
    }
    if (!this.soft || !this.entry.links) return;
    const scale = this.size * this.base;
    // What hangs in the water stirs in the current the filter makes: a slow wave
    // runs down it. (Drawn only, so that it costs the physics nothing.)
    const sway = this.buoyancy === 'hang' && !this.dragged && !this.carried;
    this.entry.links.forEach((link, index) => {
      link.group.position.copy(link.center).sub(this.entry.center).divideScalar(scale).add(this.middle);
      link.group.quaternion.copy(link.turn);
      if (!sway) return;
      const phase = this.clock * 1.7 - index * 0.6;
      link.group.position.z += Math.sin(phase) * 0.2 / scale;
      link.group.position.y += Math.sin(phase * 0.6) * 0.06 / scale;
    });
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

  // Makes room for one more model or food creature: the oldest of that kind goes
  // when the tank is full. (Toys, stones and plants are never taken out: see roomFor.)
  makeRoom(kind) {
    const limit = Math.max(1, this.limits[kind]);
    if (kind === 'food') {
      if (this.birthing) return;
      // Births have their own number and may have taken the tank past this one:
      // then one still goes for one coming in, but those born here are not all swept out.
      const over = this.food.length - limit + 1;
      const bornHere = this.food.filter((food) => food.individual?.born).length;
      const free = (food) => !food.held && !food.boxed;
      for (let left = Math.max(Math.min(over, 1), over - bornHere); left > 0; left--) {
        // More than one to go means the number was lowered: then those dropped in go first.
        const next = (over > 1 && this.food.find((food) => free(food) && !food.individual?.born)) || this.food.find(free) || this.food[0];
        this.removeFood(next);
      }
      return;
    }
    const same = () => this.models.filter((model) => !model.toy);
    for (let list = same(); list.length >= limit; list = same()) this.removeSolid(list[0].entry);
  }

  // How many 'toys' (puzzles too) or loose 'stones' are in the tank. A lid taken
  // off is part of its jar or pot, so it is not counted.
  countOf(kind) {
    return this.models.filter((model) => model.toy && !model.toy.isLid && !!model.toy.stone === (kind === 'stones')).length;
  }

  // True when one more toy, stone or plant may go in; says why when it may not.
  roomFor(kind) {
    if (this.limits.unlimited || this.countOf(kind) < Math.max(1, this.limits[kind])) return true;
    this.onFull?.(kind);
    return false;
  }

  // Puts in something built from a toy description, or nothing when the tank is
  // full of its kind. `kept` is for what was in the tank already (the ball let out
  // of a jar, everything in a saved tank): the limit never stops that, or a lid.
  place(toy, name, kept = false) {
    if (!kept && !toy.isLid && !this.roomFor(toy.stone ? 'stones' : 'toys')) return null;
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
  addToy(id, kept = false) {
    const toy = TOYS.find((entry) => entry.id === id);
    if (!toy) return null;
    return this.place(toy, `the ${toy.name}`, kept);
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
    const spot = at ?? new THREE.Vector3((Math.random() - 0.5) * TANK.width * 0.5625, TANK.height - 3,
      (Math.random() - 0.3) * TANK.depth * 0.5);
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

  // The nearest piece of food worth going after. `wants(food)` says which this
  // animal eats or can reach; `asker` is the animal, so that what it has left to
  // another is passed over.
  tempting(from, wants = null, asker = null) {
    let best = null;
    let bestDistance = Infinity;
    for (const food of this.food) {
      if (food.held || food.boxed || food.dragged || food.ignoreFor > 0) continue;
      if ((asker && food.shunnedBy.has(asker)) || (wants && !wants(food))) continue;
      // Still sinking. (The octopus will climb for what holds on to rock or glass.)
      const holding = asker instanceof Octopus && food.crawler && food.crawler.on !== 'water';
      if (food.position.y > 7 && !holding && !(food.alive && food.spec.swims)) continue;
      const distance = food.position.distanceTo(from);
      if (distance < bestDistance) { best = food; bestDistance = distance; }
    }
    return best;
  }

  // ---- animals and their food ----
  // Takes hold of a piece: false if another has it, or it is shut away or gone.
  // Whoever holds it then moves its `position` each step.
  claim(food, animal) {
    if (!food.present || food.held || food.boxed) return false;
    food.held = true;
    food.holder = animal;
    return true;
  }

  letGo(food) {
    food.held = false;
    food.holder = null;
    food.struggle = 0;
  }

  // Leaves a piece to others for a while.
  shun(food, animal, seconds) { food.shunnedBy.set(animal, seconds); }

  // `movers`: the animals (or one of them), which food flees and toys give way to.
  update(dt, movers) {
    this.food = this.food.filter((food) => food.present); // eaten food drops off the list
    for (const food of this.food) food.update(dt, movers);
    for (const model of this.models) {
      model.update(dt, movers);
      if (model.surfaced) { model.surfaced = false; this.puffs.emit(model.entry.center, new THREE.Vector3(0, -0.4, 0), 12); }
    }
    this.world.physics.step(dt);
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

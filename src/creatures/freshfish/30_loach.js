// The kuhli loach (V2_FACTS_NEW.md sections 7 and 7b): thin and eel-like,
// banded, with barbels round its mouth, at home in fresh water of 23 to 30 C.
// By day it lies hidden, half buried in the sand beside a rock or among plants,
// several piled together; from dusk it comes out and wriggles over and through
// the sand after food. Food dropped close by brings it out in the day. (Some say
// kuhlis eat snails and some that they do not, so these leave snails be.)

const LOACH_RINGS = 44;
const LOACH_SIDES = 12;
const LOACH_GIRTH = 0.052;      // half its height at the thickest: 1 unit long, about 10 cm

// How thick it is `along` it (0 the nose, 1 the tail).
const loachRadius = (along) => LOACH_GIRTH * Math.min(1, Math.sqrt((along + 0.02) / 0.14))
  * (along > 0.66 ? 1 - 0.55 * (along - 0.66) / 0.34 : 1);

// Dark saddles over the back, pale below; a dark bar through the eye.
const loachDark = (along, angle) => {
  if (Math.sin(angle) < -0.45) return false;
  if (along < 0.13) return along > 0.045 && along < 0.095;
  return ((along - 0.13) * 10.5) % 1 < 0.6;
};

// How far to one side the backbone is `along` it: a wave that runs to the tail,
// growing as it goes, and a bend into a C when it lies curled.
const loachSpine = (along, beat, sway, curl) => sway * (0.2 + 0.8 * along) * Math.sin(beat - along * 8)
  + curl * 0.75 * ((along - 0.42) ** 2 - 0.1);

function buildLoach(look) {
  const group = new THREE.Group();
  const body = makeFlatMaterial(look.body, { caustics: 0.3 });
  const mark = makeFlatMaterial(look.mark, { caustics: 0.2 });
  const fin = makeFlatMaterial(look.fin, { side: THREE.DoubleSide, caustics: 0.2, alpha: 0.8 });
  const black = makeFlatMaterial('#0d0b0b', { caustics: 0.1 });
  const outline = makeOutlineMaterial('#231c18', 0.006);

  // One skin, ring after ring from the nose to the tail, so that it can bend.
  const spots = [];
  const alongs = [];
  for (let ring = 0; ring < LOACH_RINGS; ring++) {
    const along = ring / (LOACH_RINGS - 1);
    for (let side = 0; side < LOACH_SIDES; side++) {
      const angle = side / LOACH_SIDES * TAU;
      spots.push(Math.cos(angle) * loachRadius(along) * 0.8, Math.sin(angle) * loachRadius(along), 0.5 - along);
      alongs.push(along);
    }
  }
  const nose = alongs.length;
  spots.push(0, 0, 0.512);
  alongs.push(0);
  const end = alongs.length;
  spots.push(0, 0, -0.506);
  alongs.push(1);
  const faces = [[], []];
  for (let ring = 0; ring < LOACH_RINGS - 1; ring++) {
    for (let side = 0; side < LOACH_SIDES; side++) {
      const here = ring * LOACH_SIDES + side;
      const over = ring * LOACH_SIDES + (side + 1) % LOACH_SIDES;
      const dark = loachDark((ring + 0.5) / (LOACH_RINGS - 1), (side + 0.5) / LOACH_SIDES * TAU) ? 1 : 0;
      faces[dark].push(here, here + LOACH_SIDES, over, here + LOACH_SIDES, over + LOACH_SIDES, over);
    }
  }
  const last = (LOACH_RINGS - 1) * LOACH_SIDES;
  for (let side = 0; side < LOACH_SIDES; side++) {
    const next = (side + 1) % LOACH_SIDES;
    faces[0].push(nose, side, next, end, last + next, last + side);
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  skin.setIndex([...faces[0], ...faces[1]]);
  skin.addGroup(0, faces[0].length, 0);
  skin.addGroup(faces[0].length, faces[1].length, 1);
  skin.computeVertexNormals();
  const mesh = foodPart(group, skin, [body, mark], outline);
  for (const part of [mesh, ...mesh.children]) part.frustumCulled = false;   // it changes shape

  // Eyes, barbels and small fins, each riding on its place along the body.
  const riders = [];
  const ride = (part, along) => { riders.push({ part, along, across: part.position.x }); return part; };
  for (const side of [-1, 1]) {
    ride(foodPart(group, new THREE.SphereGeometry(0.011, 8, 6), black, null,
      { at: [side * loachRadius(0.07) * 0.7, loachRadius(0.07) * 0.45, 0.43] }), 0.07);
    for (const [out, down, along] of [[0.35, 0.2, 0.01], [0.75, 0.45, 0.025], [0.55, 0.9, 0.04]]) {
      const barbel = new THREE.CylinderGeometry(0.0035, 0.0015, 0.05, 4);
      barbel.translate(0, 0.025, 0);
      ride(foodPart(group, barbel, body, null,
        { at: [side * 0.012, -0.018, 0.5 - along], turn: [Math.PI / 2 + down, 0, -side * out] }), along);
    }
    ride(foodPart(group, coryFin([[0, 0], [-0.055, -0.004], [-0.028, -0.026]]), fin, null,
      { at: [side * loachRadius(0.14) * 0.75, -0.02, 0.36] }), 0.14);
  }
  ride(foodPart(group, coryFin([[0.035, 0], [-0.02, 0.05], [-0.055, 0.003]]), fin, null, { at: [0, loachRadius(0.66) * 0.9, -0.16] }), 0.66);
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.5);
  foodPart(tail, coryFin([[0.01, 0.02], [-0.06, 0.042], [-0.09, 0], [-0.06, -0.038], [0.01, -0.02]]), fin, null);
  group.add(tail);
  ride(tail, 1);

  const rest = Float32Array.from(spots);
  const live = skin.attributes.position;
  const bend = (beat, sway, curl) => {
    for (let index = 0; index < alongs.length; index++) live.setX(index, rest[index * 3] + loachSpine(alongs[index], beat, sway, curl));
    live.needsUpdate = true;
    skin.computeVertexNormals();
    for (const { part, along, across } of riders) part.position.x = across + loachSpine(along, beat, sway, curl);
    tail.rotation.y = -Math.atan((loachSpine(1, beat, sway, curl) - loachSpine(0.96, beat, sway, curl)) / 0.04);
  };
  group.scale.setScalar(look.length);
  return { group, bend, materials: [body, mark, fin, black, outline] };
}

// Why it does what it does, found by how its words begin.
const LOACH_WHY = [
  ['Wriggling off', 'By day a kuhli loach hides, in the sand or in a nook. It comes out at dusk.'],
  ['Lying by', 'By day a kuhli loach hides, half buried or in a nook. It comes out at dusk.'],
  ['Piled up', 'Kuhli loaches like company: several often squeeze into one hiding place.'],
  ['Dived', 'Startled, it darts off and works itself into the sand.'],
  ['Darting', 'A small fish bolts from anything sudden or big.'],
  ['Wriggling through', 'It roots through the sand with the barbels round its mouth, mostly in the dark.'],
  ['Nosing', 'It feels and tastes for food with its barbels. Blackworms are good food to it.'],
  ['Tugging', 'A worm holds on in its burrow, so the fish has to pull.'],
  ['Going after a flake', 'Dropped flakes that reach the bottom are food too.'],
  ['Taking a flake', 'It takes one flake at a time, as much as its small mouth holds.'],
];

class LoachFish extends CoryFish {
  constructor(cast, record, at) {
    super(cast, record, at);
    this.radius = 0.3;                        // thin: it slips in among things
    this.sunk = 0;                            // how far into the sand it has worked itself
    this.curl = 0;
    this.sway = 0.05;
    this.hide = null;                         // where the school lies up
    this.hideCheck = 0;
    this.diving = 0;                          // seconds it stays down after a fright
    this.restYaw = this.random() * TAU;
    this.restBend = (this.random() < 0.5 ? -1 : 1) * (0.55 + this.random() * 0.45);
  }

  build() { return buildLoach(this.look); }

  // It lies and moves right on the sand, or a little way into it.
  ground(x, z) { return this.world.surfaceHeight(x, z) + 0.06 - (this.sunk ?? 0); }

  // The school's hiding place: beside a rock, among plants, or else under the
  // sand. The first of them looks after it and the others join it there.
  hidingPlace(dt) {
    const first = this.cast.groupOf(this).find((one) => one instanceof LoachFish) ?? this;
    if (first !== this && first.hide) return first.hide;
    this.hideCheck -= dt;
    if (this.hide && this.hideCheck > 0) return this.hide;
    this.hideCheck = 5;
    const shelter = this.world.shelters(0.25, this.hide?.point ?? this.position)[0];
    const still = this.hide?.solid && shelter && flatGap(shelter.point, this.hide.point) < 1;
    if (still) return this.hide;
    if (shelter) this.hide = { point: shelter.point.clone(), name: shelter.name, solid: true };
    else if (!this.hide || this.hide.solid) this.hide = { point: randomSandSpot(this.world, 3), name: 'the sand', solid: false };
    return this.hide;
  }

  // Its own place in the pile: close by the hiding place, and down on the same
  // level, not up on top of the rock.
  pilePlace(hide, order) {
    const level = this.world.surfaceHeight(hide.x, hide.z) + 0.2;
    const far = 0.08 + order * 0.04;
    for (let turn = 0; turn < 6; turn++) {
      const angle = order * 2.4 + turn * TAU / 6;
      const spot = new THREE.Vector3(hide.x + Math.cos(angle) * far, 0, hide.z + Math.sin(angle) * far);
      this.world.keepIn(spot, 0.6);
      if (this.world.surfaceHeight(spot.x, spot.z) < level) return spot;
    }
    return hide.clone();
  }

  // Tucked in with the others, one against another.
  lieUp(dt) {
    const hide = this.hidingPlace(dt);
    const friends = this.cast.groupOf(this);
    const order = Math.max(0, friends.indexOf(this));
    const spot = this.pilePlace(hide.point, order);
    spot.y = this.ground(spot.x, spot.z) + (order % 3) * 0.035;
    this.goal.copy(spot);
    if (flatGap(spot, this.position) > 0.3) {
      this.state = 'travel';
      this.doing = `Wriggling off to hide by ${hide.name}`;
    } else {
      this.state = 'lie';
      this.doing = friends.length > 1 ? `Piled up with the others by ${hide.name}` : `Lying by ${hide.name}, half buried`;
    }
  }

  // Hungry, with something it eats dropped close by.
  smellsFood() {
    return this.hunger > 0.35 && this.things.food.some((food) => !food.held && !food.boxed
      && regardOf(this, food.kind) === 'prey' && flatGap(food.position, this.position) < 7);
  }

  // Out after food: where the worms are if it is hungry, or anywhere on the bottom.
  choose() {
    const worms = this.hunger > 0.2 && this.strain <= 0.5 ? this.world.worms?.nearest(this.position) : null;
    const spot = worms ?? randomSandSpot(this.world, 3);
    spot.x += (this.random() - 0.5) * 1.2;
    spot.z += (this.random() - 0.5) * 1.2;
    this.world.keepIn(spot, 0.6);
    spot.y = this.ground(spot.x, spot.z);
    this.go('travel', 16, spot);
    this.doing = 'Wriggling through the sand after food';
  }

  think(dt) {
    this.hunger = Math.min(1, this.hunger + dt / 220);
    this.full = this.full.map((left) => left - dt);
    while (this.full.length && this.full[0] <= 0) {
      this.full.shift();
      this.world.worms?.waste(this.position, 0.35);
    }
    this.pushable = this.state !== 'lie';
    if (this.fighting) return;
    if (this.strain > 0.5) {
      this.state = 'lie';
      this.goal.copy(this.position).y = this.ground(this.position.x, this.position.z);
      this.doing = 'Lying still, ill in this water';
      return;
    }
    for (const other of this.cast.members) {
      if (other === this || other.radius < TIMID_OF || other.kind === 'blackworms') continue;
      if (other.position.distanceTo(this.position) < other.radius + 1.6) { this.scare(other.position, 1); break; }
    }
    this.wait -= dt;
    this.chewing -= dt;
    if (this.state === 'flee') {
      if (this.wait <= 0) { this.diving = 5 + this.random() * 6; this.state = 'lie'; }
      return;
    }
    if (this.diving > 0) {
      this.diving -= dt;
      this.state = 'lie';
      this.goal.copy(this.position).y = this.ground(this.position.x, this.position.z);
      this.doing = 'Dived into the sand';
      return;
    }
    if (this.meal) return;
    const day = this.things.daylight.part.id === 'day';
    if (this.order === 'rest' || (day && !this.smellsFood())) { this.lieUp(dt); return; }
    if (this.hunger > 0.15 && this.chewing <= 0 && this.seekFood()) return;
    if (this.state === 'travel') {
      this.doing = 'Wriggling through the sand after food';
      if (this.position.distanceTo(this.goal) < 0.25 || this.wait <= 0) {
        this.go('sift', 3 + this.random() * 6, this.position.clone().setY(this.ground(this.position.x, this.position.z)));
      }
      return;
    }
    if (this.state === 'sift') {
      const nose = this.nose();
      const worms = this.world.worms?.count(nose, 0.4) ?? 0;
      this.doing = worms && this.hunger > 0.2 ? 'Nosing after worms in the sand' : 'Wriggling through the sand after food';
      this.goal.x += Math.sin(this.yaw) * 0.18 * dt;
      this.goal.z += Math.cos(this.yaw) * 0.18 * dt;
      this.world.keepIn(this.goal, 0.5);
      this.goal.y = this.ground(this.goal.x, this.goal.z);
      if (this.random() < dt * 0.7) window.tank?.sand?.puff(nose.x, nose.z, 3, 0.2);
      if (worms && this.hunger > 0.2 && this.random() < dt * 0.45 && this.world.worms.eat(nose, 0.4, 1)) {
        this.hunger = Math.max(0, this.hunger - 0.14);
        this.tug = 0.9;
        this.full.push(40 + this.random() * 50);
      }
      if (this.tug > 0) this.doing = 'Tugging a worm out of the sand';
      if (this.wait <= 0) this.choose();
      return;
    }
    if (this.wait <= 0 || this.state === 'lie' || this.state === 'chase') this.choose();
  }

  update(dt) {
    if (this.fighting) return;
    const toward = new THREE.Vector3().subVectors(this.goal, this.position);
    const gap = toward.length();
    const quick = { flee: 5, chase: 2, travel: 1, sift: 0.4, lie: 0.3, gulp: 0 }[this.state] ?? 1;
    const want = gap > 0.02 ? toward.multiplyScalar(Math.min(this.speed * quick, gap * 2.5) / gap) : toward.set(0, 0, 0);
    this.velocity.lerp(want, ease(this.state === 'flee' ? 9 : 3, dt));
    this.position.addScaledVector(this.velocity, dt);
    // Into the sand only where there is sand, never into a rock.
    const sand = this.world.surfaceHeight(this.position.x, this.position.z) - this.world.floorHeight(this.position.x, this.position.z) < 0.02;
    const under = !sand ? 0 : this.state === 'lie' ? 0.05 : this.state === 'sift' ? 0.025 : 0;
    this.sunk += (under - this.sunk) * ease(1.5, dt);
    this.position.x = clamp(this.position.x, -TANK.width / 2 + 0.6, TANK.width / 2 - 0.6);
    this.position.z = clamp(this.position.z, -TANK.depth / 2 + 0.6, TANK.depth / 2 - 0.6);
    this.position.y = clamp(this.position.y, this.ground(this.position.x, this.position.z), TANK.height - 0.2);

    const flat = Math.hypot(this.velocity.x, this.velocity.z);
    const lying = this.state === 'lie';
    if (lying || (flat > 0.04 && this.state !== 'gulp')) {
      const heading = lying ? this.restYaw : Math.atan2(this.velocity.x, this.velocity.z);
      this.yaw += Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw)) * ease(lying ? 1.5 : 6, dt);
    }
    const climb = flat + Math.abs(this.velocity.y) > 0.1 ? clamp(-Math.atan2(this.velocity.y, flat + 0.05), -0.6, 0.6) : 0;
    this.pitch += (climb - this.pitch) * ease(5, dt);
    this.curl += ((lying ? this.restBend : 0) - this.curl) * ease(2, dt);
    this.sway += ((lying ? 0 : 0.075) - this.sway) * ease(3, dt);
    this.tug = Math.max(0, this.tug - dt);
    this.beat += dt * (lying ? 0.5 : 3 + this.velocity.length() * 16 + (this.tug > 0 ? 8 : 0));
    this.mode = this.state === 'flee' ? 'swim' : 'settle';
    this.swallow();
  }

  draw(amount) {
    const { group, bend } = this.model;
    group.position.lerpVectors(this.lastPosition, this.position, amount);
    group.rotation.set(this.pitch, this.yaw, 0);
    bend(this.beat, this.sway, this.curl);
  }

  // A thin shadow that bends as the body does.
  shadowBlobs() {
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const across = new THREE.Vector3(forward.z, 0, -forward.x);
    return [0.1, 0.26, 0.42, 0.58, 0.74, 0.9].map((along) => {
      const at = this.position.clone()
        .addScaledVector(forward, (0.5 - along) * this.look.length)
        .addScaledVector(across, loachSpine(along, this.beat, this.sway, this.curl) * this.look.length);
      return new THREE.Vector4(at.x, at.y, at.z, 0.065);
    });
  }

  scare(from, level = 1) {
    if (!from || level < 0.3) return;
    this.diving = 0;
    super.scare(from, level);
  }

  activity() {
    if (this.meal || this.tug > 0) return 'eating';
    if (this.state === 'chase') return 'hunting';
    return this.state === 'lie' ? 'resting' : 'swimming';
  }

  status() {
    const why = LOACH_WHY.find(([start]) => this.doing.startsWith(start))?.[1]
      ?? 'A kuhli loach feels for food on the bottom with the barbels round its mouth.';
    return { doing: this.doing, why, pace: hungerWord(this.hunger), learnt: '' };
  }
}

// How the corydoras behave: a loose school on the bottom (the pygmy ones often
// hang in mid water), noses down, rooting in the sand, tugging out worms, puffing
// sand out through the gills, and now and then a dash to the surface for a gulp
// of air. They take dropped flakes one at a time once they have sunk within
// reach, and leave droppings, which the worms clear. The kuhli loach is in
// 30_loach.js.

const TIMID_OF = 0.9;            // anything this big close by sends them off

class CoryFish extends Creature {
  constructor(cast, record, at) {
    super(cast, 'freshfish', record);
    this.look = FISH_LOOKS[record.variant] ?? FISH_LOOKS.panda;
    this.random = seededRandom((record.seed || 1) * 13 + 5);
    this.radius = this.look.length * 0.55;
    this.position.copy(at);
    this.lastPosition.copy(at);
    this.hunger = record.state?.hunger ?? 0.55;
    this.model = this.build();
    this.model.group.rotation.order = 'YXZ';
    this.model.group.position.copy(at);
    this.scene.add(this.model.group);
    this.goal = at.clone();
    this.state = 'travel';
    this.wait = 0;                       // seconds left in this state
    this.yaw = this.random() * TAU;
    this.pitch = 0;
    this.beat = this.random() * TAU;
    this.air = 30 + this.random() * 80;  // until the next gulp
    this.full = [];                      // seconds until each dropping
    this.meal = null;
    this.tug = 0;
    this.chewing = 0;                    // seconds before it looks for more food
  }

  build() { return buildCory(this.look); }

  get speed() { return this.look.cruise * this.speedShare * (this.strain > 0.5 ? 0.3 : 1); }

  nose(into = new THREE.Vector3()) {
    const reach = this.look.length * 0.42;
    return into.set(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch))
      .multiplyScalar(reach).add(this.position);
  }

  ground(x, z) { return this.world.surfaceHeight(x, z) + this.look.length * 0.17; }

  go(state, seconds, goal = null) {
    this.state = state;
    this.wait = seconds;
    if (goal) this.goal.copy(goal);
  }

  // Where to next: after worms if hungry, else somewhere near the others.
  choose() {
    const friends = this.cast.groupOf(this);
    const middle = friends.reduce((sum, one) => sum.add(one.position), new THREE.Vector3()).divideScalar(friends.length);
    const worms = this.hunger > 0.2 && this.strain <= 0.5 ? this.world.worms?.nearest(this.position) : null;
    let spot;
    if (worms) spot = worms.add(new THREE.Vector3((this.random() - 0.5) * 1.4, 0, (this.random() - 0.5) * 1.4));
    else {
      spot = this.random() < 0.3 ? randomSandSpot(this.world, 3) : middle.clone();
      spot.x += (this.random() - 0.5) * 3;
      spot.z += (this.random() - 0.5) * 3;
    }
    this.world.keepIn(spot, 0.6);
    spot.y = this.ground(spot.x, spot.z);
    if (this.look.hover && this.random() < 0.45) {
      spot.y += this.look.hover * (0.6 + this.random());
      this.go('travel', 12, spot);
      this.after = 'hang';
    } else {
      this.go('travel', 14, spot);
      this.after = 'sift';
    }
  }

  think(dt) {
    this.hunger = Math.min(1, this.hunger + dt / 220);
    this.full = this.full.map((left) => left - dt);
    while (this.full.length && this.full[0] <= 0) {
      this.full.shift();
      this.world.worms?.waste(this.position, 0.35);
    }
    if (this.fighting) return;
    if (this.strain > 0.5) { this.doing = 'Lying still, ill in this water'; this.state = 'rest'; this.wait = 1; return; }
    for (const other of this.cast.members) {
      if (other === this || other.radius < TIMID_OF || other.kind === 'blackworms') continue;
      if (other.position.distanceTo(this.position) < other.radius + 1.6) { this.scare(other.position, 1); break; }
    }
    this.wait -= dt;
    this.air -= dt;
    if (this.state === 'flee') { if (this.wait <= 0) this.choose(); return; }
    if (this.order === 'rest') {
      if (this.state !== 'rest') this.go('rest', 1, this.position.clone().setY(this.ground(this.position.x, this.position.z)));
      this.doing = 'Resting on the sand';
      return;
    }
    if (this.air <= 0 && !this.meal && this.state !== 'air') {
      this.go('air', 8, this.position.clone().setY(TANK.height - 0.25));
      this.doing = 'Dashing up for a gulp of air';
    }
    if (this.state === 'air') {
      if (this.position.y > TANK.height - 0.6 || this.wait <= 0) {
        this.air = 50 + this.random() * 90;
        this.go('dive', 8, this.position.clone().setY(this.ground(this.position.x, this.position.z)));
        this.doing = 'Darting back down';
      }
      return;
    }
    if (this.state === 'dive') {
      if (this.position.y - this.ground(this.position.x, this.position.z) < 0.5 || this.wait <= 0) this.choose();
      return;
    }
    if (this.meal) return;
    this.chewing -= dt;
    if (this.hunger > 0.15 && this.chewing <= 0) {
      if (this.seekFood()) return;
      if (this.state === 'chase') this.choose();
    }
    if (this.state === 'travel') {
      this.doing = this.after === 'sift' && this.hunger > 0.2 && this.world.worms ? 'Off to where the worms are' : 'Swimming with the others';
      if (this.position.distanceTo(this.goal) < 0.25 || this.wait <= 0) {
        if (this.after === 'hang') this.go('hang', 2 + this.random() * 5, this.position);
        else if (this.position.y - this.ground(this.position.x, this.position.z) > 0.4) this.wait = 4;   // not down yet
        else this.go('sift', 3 + this.random() * 5, this.position.clone().setY(this.ground(this.position.x, this.position.z)));
      }
      return;
    }
    if (this.state === 'sift') {
      const nose = this.nose();
      const worms = this.world.worms?.count(nose, 0.4) ?? 0;
      this.doing = worms && this.hunger > 0.2 ? 'Nosing in among the worms' : 'Rooting in the sand with its feelers';
      // a little creep forward as it works
      this.goal.x += Math.sin(this.yaw) * 0.1 * dt;
      this.goal.z += Math.cos(this.yaw) * 0.1 * dt;
      this.world.keepIn(this.goal, 0.5);
      this.goal.y = this.ground(this.goal.x, this.goal.z);
      if (this.random() < dt * 0.7) window.tank?.sand?.puff(nose.x, nose.z, 3, 0.25);
      if (worms && this.hunger > 0.2 && this.random() < dt * 0.45 && this.world.worms.eat(nose, 0.4, 1)) {
        this.hunger = Math.max(0, this.hunger - 0.14);
        this.tug = 0.9;
        this.full.push(40 + this.random() * 50);
      }
      if (this.tug > 0) this.doing = 'Tugging a worm out of the sand';
      if (this.wait <= 0) this.choose();
      return;
    }
    if (this.state === 'hang') this.doing = 'Hanging still in mid water';
    if (this.wait <= 0) this.choose();
  }

  // The nearest flake it can get at, and the pinch it is from, or null.
  flake() {
    const low = (at) => at.y - this.world.surfaceHeight(at.x, at.z) < this.look.reach;
    let found = null;
    for (const food of this.things.food) {
      if (!food.spec.picked || food.held || food.boxed || food.dragged || regardOf(this, food.kind) !== 'prey') continue;
      const at = food.spec.nearest(food, this.position, low);
      if (at && (!found || at.distanceToSquared(this.position) < found.at.distanceToSquared(this.position))) found = { food, at };
    }
    return found;
  }

  // Goes for food, a whole piece or one flake: true while it is about it.
  seekFood() {
    const wants = (piece) => !piece.spec.picked && regardOf(this, piece.kind) === 'prey';
    const food = this.things.tempting(this.position, wants, this);
    if (food) {
      this.doing = `Going after the ${food.spec.name}`;
      this.go('chase', 1, food.position);
      if (this.nose().distanceTo(food.position) < 0.3 && this.things.claim(food, this)) {
        this.meal = food;
        this.go('gulp', 2.2);
      }
      return true;
    }
    const flake = this.flake();
    if (!flake) return false;
    this.doing = 'Going after a flake';
    this.go('chase', 1, flake.at);
    const there = flatGap(this.position, flake.at) < this.look.length * 0.45 + 0.05 && Math.abs(this.position.y - flake.at.y) < 0.4;
    if (there) {
      flake.food.spec.take(flake.food, flake.at, this);
      this.hunger = Math.max(0, this.hunger - 0.05);
      this.chewing = 1.2;
      this.full.push(40 + this.random() * 50);
      this.go('gulp', 0.6);
      this.doing = 'Taking a flake';
    }
    return true;
  }

  // The piece in its mouth goes down.
  swallow() {
    if (!this.meal) return;
    if (!this.meal.present) { this.meal = null; return; }
    this.nose(this.meal.position);
    this.meal.group.scale.setScalar(clamp(this.wait / 2.2, 0.15, 1));
    if (this.wait > 0) return;
    this.hunger = Math.max(0, this.hunger - this.meal.spec.meal);
    this.meal.dispose();
    this.meal = null;
    this.full.push(40 + this.random() * 50);
    this.choose();
  }

  update(dt) {
    if (this.fighting) return;
    const toward = new THREE.Vector3().subVectors(this.goal, this.position);
    const gap = toward.length();
    const quick = { flee: 4.5, air: 6, dive: 5, chase: 2.4, travel: 1, sift: 0.35, hang: 0.15, rest: 0.4, gulp: 0 }[this.state] ?? 1;
    const top = this.speed * quick;
    const want = gap > 0.02 ? toward.multiplyScalar(Math.min(top, gap * 2.5) / gap) : toward.set(0, 0, 0);
    this.velocity.lerp(want, ease(this.state === 'flee' || this.state === 'air' ? 9 : 3, dt));
    this.position.addScaledVector(this.velocity, dt);
    this.position.x = clamp(this.position.x, -TANK.width / 2 + 0.4, TANK.width / 2 - 0.4);
    this.position.z = clamp(this.position.z, -TANK.depth / 2 + 0.4, TANK.depth / 2 - 0.4);
    this.position.y = clamp(this.position.y, this.ground(this.position.x, this.position.z), TANK.height - 0.2);

    const flat = Math.hypot(this.velocity.x, this.velocity.z);
    if (flat > 0.04 && this.state !== 'gulp') {
      const heading = Math.atan2(this.velocity.x, this.velocity.z);
      this.yaw += Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw)) * ease(6, dt);
    }
    const nosing = this.state === 'sift' ? 0.55 : this.state === 'gulp' ? 0.25 : 0;
    const climb = flat + Math.abs(this.velocity.y) > 0.1 ? clamp(-Math.atan2(this.velocity.y, flat + 0.05), -1.1, 1.1) : 0;
    this.pitch += ((nosing || climb) - this.pitch) * ease(5, dt);
    this.tug = Math.max(0, this.tug - dt);
    this.beat += dt * (5 + this.velocity.length() * 9 + (this.tug > 0 ? 14 : 0));
    this.mode = this.state === 'flee' || this.state === 'air' ? 'swim' : 'settle';
    this.swallow();
  }

  // a shadow the size of the fish, not of the room it keeps round itself
  shadowBlobs() { return [new THREE.Vector4(this.position.x, this.position.y, this.position.z, this.look.length * 0.24)]; }

  draw(amount) {
    const { group, tail, sides } = this.model;
    group.position.lerpVectors(this.lastPosition, this.position, amount);
    group.rotation.set(this.pitch, this.yaw, this.tug > 0 ? Math.sin(this.beat) * 0.35 : 0);
    tail.rotation.y = Math.sin(this.beat) * (0.2 + Math.min(0.35, this.velocity.length() * 0.3));
    for (const { part, side } of sides) part.rotation.y = side * (0.25 + 0.25 * Math.sin(this.beat * 0.7 + side));
  }

  scare(from, level = 1) {
    if (!from || level < 0.3) return;
    const away = new THREE.Vector3().subVectors(this.position, from).setY(0);
    if (away.lengthSq() < 0.01) away.set(1, 0, 0);
    const spot = this.position.clone().addScaledVector(away.normalize(), 3.5);
    spot.x += (this.random() - 0.5) * 1.5;
    this.world.keepIn(spot, 0.6);
    spot.y = this.ground(spot.x, spot.z) + 0.1;
    this.dropFood();
    this.go('flee', 1.4, spot);
    this.doing = 'Darting away';
  }

  tapped(spot) { if (this.position.distanceTo(spot) < 9) this.scare(spot, 1); }
  callTo() {}

  holdsFood(food) { return this.meal === food; }
  dropFood() {
    if (!this.meal) return;
    if (this.meal.present) {
      this.meal.group.scale.setScalar(1);
      this.things.letGo(this.meal);
    }
    this.meal = null;
  }
  halt() { this.dropFood(); }

  dispose() {
    this.model.group.removeFromParent();
    this.model.group.traverse((part) => part.geometry?.dispose());
    for (const material of this.model.materials) material.dispose();
  }

  activity() {
    if (this.meal || this.tug > 0) return 'eating';
    if (this.state === 'chase') return 'hunting';
    return this.state === 'rest' || this.state === 'hang' ? 'resting' : 'swimming';
  }

  status() {
    const why = {
      'Dashing up for a gulp of air': 'Corydoras can swallow air at the surface and take oxygen from it in the gut.',
      'Darting back down': 'It does not stay at the top, where a small fish is easily seen.',
      'Nosing in among the worms': 'It feels and tastes for food with the barbels round its mouth. Blackworms are a favourite.',
      'Tugging a worm out of the sand': 'A worm holds on in its burrow, so the fish has to pull.',
      'Rooting in the sand with its feelers': 'It takes mouthfuls of sand, keeps the food and puffs the sand out through its gills.',
      'Darting away': 'A small fish bolts from anything sudden or big.',
      'Going after a flake': 'Small fish soon learn that dropped flakes are food, and find the sunk ones by touch and taste.',
      'Taking a flake': 'It takes one flake at a time, as much as its small mouth holds.',
    }[this.doing] ?? 'Corydoras are shy alone and stay in a group.';
    return { doing: this.doing, why, pace: hungerWord(this.hunger), learnt: '' };
  }

  saveState() { return { hunger: Math.round(this.hunger * 100) / 100 }; }
}

// Does the water in the tank suit this kind of fish?
function suitsFish(look) {
  const water = WATERS[TANK.water] ?? WATERS.mild;
  const { temperature, salinity } = look.water;
  return water.temperature >= temperature[0] && water.temperature <= temperature[1]
    && water.salinity >= salinity[0] && water.salinity <= salinity[1];
}

registerCreature({
  kind: 'freshfish',
  name: 'Small fresh-water fish',
  plural: 'small fresh-water fish',
  order: 61,
  group: 6,
  groupWord: 'school',
  // Those the water suits come first, so "Add" puts in one of them.
  variants: () => Object.entries(FISH_LOOKS)
    .sort(([, first], [, second]) => suitsFish(second) - suitsFish(first))
    .map(([id, look]) => ({ id, name: look.name, latin: look.latin })),
  // "Add" with one of these chosen gives the same kind, if the water still suits it.
  variantToAdd: (wanted) => (FISH_LOOKS[wanted] && suitsFish(FISH_LOOKS[wanted]) ? wanted : undefined),
  create: (cast, record, at) => new (record.variant === 'kuhli' ? LoachFish : CoryFish)(cast, record, at),
  orders: [{ id: 'roam', label: 'Roam freely' }, { id: 'rest', label: 'Rest' }],
  water: (creature) => (FISH_LOOKS[creature.record.variant] ?? FISH_LOOKS.panda).water,
});

// They are only offered in water that suits one of them: fresh, and warm enough.
function offerFish() {
  const list = document.getElementById('addKind');
  const option = [...(list?.options ?? [])].find((one) => one.value === 'freshfish');
  if (!option) return;
  option.disabled = !Object.values(FISH_LOOKS).some(suitsFish);
  option.title = option.disabled ? 'Needs fresh water of 20 °C or warmer' : '';
  if (option.disabled && list.value === 'freshfish') list.selectedIndex = [...list.options].findIndex((one) => !one.disabled);
}
for (const [id, events] of [['addKind', ['pointerdown', 'focus']], ['water', ['change', 'pointerup']]]) {
  for (const name of events) document.getElementById(id)?.addEventListener(name, () => setTimeout(offerFish, 0));
}
setTimeout(offerFish, 0);
window.offerFish = offerFish;          // for the test

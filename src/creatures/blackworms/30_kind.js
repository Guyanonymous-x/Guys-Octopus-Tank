// The colony as the tank sees it: an "animal" that stays put, so that it can be
// added, taken out, saved and loaded like any other.

const ROT_WAIT = 120;            // dead food lies this long among them before it starts to go
const ROT_TAKES = 90;            // and this long to be gone

class WormColony extends Creature {
  constructor(cast, record, at) {
    super(cast, 'blackworms', record);
    this.radius = 0.6;
    this.pushable = false;
    this.random = seededRandom((record.seed || 1) * 31 + 7);
    this.patches = new WormPatches(this.world, (record.seed || 1) * 17 + 3);
    const state = record.state;
    if (state?.patches) this.patches.load(state);
    else this.patches.begin(at.x, at.z);
    this.look = new WormLook(this.scene);
    this.stale = !!state?.patches;
    this.senseClock = 0;
    this.rotting = new Map();          // dead food -> seconds it has lain among them
    this.startled = 0;
    this.settlePosition(at);
    joinWorms(this.world, this);
    this.look.draw(this.patches, this.random, true);
  }

  // "Follow" looks at the biggest tuft.
  settlePosition(at = null) {
    let biggest = null;
    for (const patch of this.patches.patches) if (!biggest || patch.count > biggest.count) biggest = patch;
    const x = biggest?.x ?? at?.x ?? this.position.x;
    const z = biggest?.z ?? at?.z ?? this.position.z;
    this.position.set(x, this.world.floorHeight(x, z) + 0.2, z);
    this.lastPosition.copy(this.position);
  }

  remember() {}

  think(dt) {
    this.senseClock -= dt;
    if (this.senseClock <= 0) {
      this.senseClock = 0.1;
      this.sense();
    }
    this.patches.lifeClock += dt;
    if (this.patches.lifeClock >= 1) {
      const passed = this.patches.lifeClock;
      this.patches.lifeClock = 0;
      this.patches.live(passed, this.strain);
      this.rot(passed);
      this.settlePosition();
    }
    this.startled = Math.max(0, this.startled - dt);
    for (const patch of this.patches.patches) {
      patch.scared = Math.max(0, patch.scared - dt);
      const want = patch.scared > 0 ? 0.92 : 0;
      patch.hide += (want - patch.hide) * ease(want > patch.hide ? 16 : 0.9, dt);   // down fast, out slowly
      for (const worm of patch.worms) if (worm.grown < 1) worm.grown = Math.min(1, worm.grown + dt / 30);
    }
  }

  // Shadows and movements over them: an animal passing, or something dropping.
  sense() {
    for (const other of this.cast.members) {
      if (other === this || other.kind === this.kind) continue;
      // a small fish creeping about does not send them down; a quick one does
      const moving = other.velocity.lengthSq() > (other.radius < 0.4 ? 0.3 : 0.05);
      for (const sphere of other.bodySpheres) {
        const high = sphere.center.y - this.world.floorHeight(sphere.center.x, sphere.center.z);
        const big = sphere.radius > 0.7;
        if (high < sphere.radius + 0.7 && moving) this.startle(sphere.center, sphere.radius + 0.1);
        else if (big && moving && high < 8) this.startle(sphere.center, sphere.radius * 0.8);
      }
    }
    for (const food of this.things.food) {
      if (food.position.y - food.lastPosition.y < -0.002 && food.position.y < 3) this.startle(food.position, food.radius);
    }
    for (const model of this.things.models) {
      if (model.falling || model.dragged) this.startle(model.entry.center, model.size3 + 0.3);
    }
  }

  startle(spot, radius) { this.patches.startle(spot, radius); }

  // Food that died and lies among them rots away into muck they can eat.
  rot(seconds) {
    for (const food of this.things.food) {
      if (food.alive || food.held || food.boxed || food.dragged) continue;
      if (food.position.y > this.world.surfaceHeight(food.position.x, food.position.z) + food.spec.rest + 0.3) continue;
      if (this.patches.count(food.position, 0.8) < 8) continue;
      const lain = (this.rotting.get(food) ?? 0) + seconds;
      this.rotting.set(food, lain);
      if (lain < ROT_WAIT) continue;
      food.group.scale.setScalar(Math.max(0.15, 1 - (lain - ROT_WAIT) / ROT_TAKES));
      if (Math.floor(lain / 12) !== Math.floor((lain - seconds) / 12)) this.patches.waste(food.position, 0.8);
      if (lain >= ROT_WAIT + ROT_TAKES) {
        this.rotting.delete(food);
        this.things.removeFood(food);
        break;
      }
    }
    for (const food of this.rotting.keys()) if (!food.present) this.rotting.delete(food);
  }

  draw() {
    this.look.draw(this.patches, this.random, this.stale);
    this.stale = false;
  }

  dispose() {
    leaveWorms(this.world, this);
    this.look.dispose();
  }

  // ---- it is not a body: nothing bumps it, flees it or fights it ----
  get bodySpheres() { return []; }
  shadowBlobs() { return []; }
  nearness() { return Infinity; }
  menaceTo() { return null; }
  shove() {}
  canFight() { return false; }

  tapped(spot) {
    for (const patch of this.patches.patches) {
      if (Math.hypot(patch.x - spot.x, patch.z - spot.z) < 6) patch.scared = Math.max(patch.scared, 2);
    }
  }
  scare() { for (const patch of this.patches.patches) patch.scared = Math.max(patch.scared, 3); }

  command(order) {
    this.order = 'roam';
    if (order !== 'feed') return;
    for (const patch of this.patches.patches) {
      this.patches.waste({ x: patch.x + (this.random() - 0.5) * 2, z: patch.z + (this.random() - 0.5) * 2 }, 1.2);
    }
  }

  activity() {
    if (this.patches.patches.some((patch) => patch.scared > 0)) return 'hiding';
    return this.patches.eating > 0 ? 'feeding' : 'resting';
  }

  status() {
    const worms = Math.round(this.patches.total());
    const muck = this.patches.specks.length;
    let doing = 'Heads down in the sand, waving their tails to breathe';
    let why = 'A blackworm breathes through the skin of its tail, so the tail stands up in the open water.';
    if (!worms) {
      doing = 'All the worms are gone';
      why = 'Drop in more blackworms to start the colony again.';
    } else if (this.strain > 0.2) {
      doing = 'Dying off in this water';
      why = 'Blackworms live only in fresh water.';
    } else if (this.patches.patches.some((patch) => patch.scared > 0)) {
      doing = 'Some have snapped down into the sand';
      why = 'Light cells on the tail feel a shadow or a movement, and the tail is pulled in at once.';
    } else if (this.patches.eating > 0) {
      doing = 'Clearing the muck out of the sand, and breeding on it';
      why = 'They eat rotting scraps and droppings. A fed worm breaks into pieces and each grows into a whole worm: weeks in real life.';
    }
    return { doing, why, pace: `${worms} worms`, learnt: muck ? `${muck} bits of muck on the sand` : 'The sand is clean' };
  }

  saveState() { return this.patches.save(); }
}

registerCreature({
  kind: 'blackworms',
  name: 'Blackworms',
  plural: 'blackworms',
  order: 60,
  create: (cast, record, at) => new WormColony(cast, record, at),
  orders: [{ id: 'roam', label: 'Leave them be' }, { id: 'feed', label: 'Feed them' }],
  water: { temperature: [10, 26], salinity: [0, 1] },
});

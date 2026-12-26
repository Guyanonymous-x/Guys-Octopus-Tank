// Blackworms (Lumbriculus variegatus, V2_FACTS_NEW.md sections 6 and 6b): they
// live head down in the sand with their tails up, waving to breathe, snap down
// at a shadow or a movement, eat the rot in the sand and breed by breaking into
// pieces that each grow whole again. Here: the colony's numbers. Sped up so it
// can be seen (really a fed colony takes weeks to grow).
//
// What others can use, when there are worms in the tank (world.worms):
//   count(spot, radius)        worms there
//   eat(spot, radius, number)  takes them; gives back how many it got
//   waste(spot, amount)        leaves droppings or leftovers on the sand
//   wasteAt(spot, radius)      how much lies there
//   nearest(spot)              the nearest tuft of worms: a point, or null
//   add(spot, number)          puts worms in

const WORM_TOTAL = 600;          // the most in one colony
const WORM_PATCH = 60;           // and in one tuft
const WORM_REACH = 1.3;          // how far from a tuft they find food
const WASTE_MOST = 360;

const wormRadiusFor = (count) => 0.25 + 0.65 * Math.sqrt(clamp(count / WORM_PATCH, 0, 1));
const flatTo = (patch, spot) => Math.hypot(patch.x - spot.x, patch.z - spot.z);

class WormPatches {
  constructor(world, seed) {
    this.world = world;
    this.random = seededRandom(seed);
    this.patches = [];
    this.specks = [];
    this.changed = true;         // the sand's rubbish needs drawing again
    this.lifeClock = 0;
    this.spreadClock = 8;
    this.settleClock = 12;
    this.eating = 0;             // seconds since the last bite of rot, the other way round
  }

  inside(x, z) {
    return [clamp(x, -TANK.width / 2 + 1, TANK.width / 2 - 1), clamp(z, -TANK.depth / 2 + 1, TANK.depth / 2 - 1)];
  }

  floor(x, z) { return this.world.floorHeight(x, z); }

  covered(x, z) {
    return !!this.world.blockedBy(new THREE.Vector3(x, this.floor(x, z) + 0.15, z), 0.05);
  }

  total() { return this.patches.reduce((sum, patch) => sum + patch.count, 0); }

  // Worms put in at a spot: they join a tuft close by or start one. Returns how many fitted.
  add(x, z, number) {
    let left = Math.min(number, WORM_TOTAL - this.total());
    const got = Math.max(0, left);
    [x, z] = this.inside(x, z);
    for (let attempt = 0; left > 0.01 && attempt < 30; attempt++) {
      let patch = this.patches.find((other) => other.count < WORM_PATCH - 0.5 && flatTo(other, { x, z }) < 1.1);
      if (!patch) {
        let [px, pz] = this.inside(x + (this.random() - 0.5) * attempt * 0.9, z + (this.random() - 0.5) * attempt * 0.9);
        if (this.covered(px, pz)) continue;
        patch = { x: px, z: pz, count: 0, hide: 0, scared: 0, covered: false, fed: 0, worms: [] };
        this.patches.push(patch);
      }
      const takes = Math.min(left, WORM_PATCH - patch.count);
      patch.count += takes;
      left -= takes;
    }
    return got - Math.max(0, left);
  }

  count(spot, radius = 1.5) {
    let sum = 0;
    for (const patch of this.patches) {
      if (flatTo(patch, spot) < radius + wormRadiusFor(patch.count) * 0.5) sum += patch.count;
    }
    return Math.floor(sum);
  }

  eat(spot, radius, number = 1) {
    let got = 0;
    const near = this.patches.filter((patch) => patch.count >= 1 && flatTo(patch, spot) < radius + wormRadiusFor(patch.count))
      .sort((first, second) => flatTo(first, spot) - flatTo(second, spot));
    for (const patch of near) {
      const takes = Math.min(Math.floor(patch.count), number - got);
      patch.count -= takes;
      patch.scared = Math.max(patch.scared, 1.5);
      got += takes;
      if (got >= number) break;
    }
    return got;
  }

  waste(spot, amount = 1) {
    if (!(amount > 0)) return;
    const [x, z] = this.inside(spot.x, spot.z);
    let left = amount;
    while (left > 0.02) {
      const size = Math.min(1, left);
      left -= size;
      this.specks.push({
        x: x + (this.random() - 0.5) * 0.5, z: z + (this.random() - 0.5) * 0.5,
        amount: size, turn: this.random() * TAU,
      });
    }
    while (this.specks.length > WASTE_MOST) this.specks.shift();
    this.changed = true;
  }

  wasteAt(spot, radius = 1.5) {
    return this.specks.reduce((sum, speck) => (flatTo(speck, spot) < radius ? sum + speck.amount : sum), 0);
  }

  nearest(spot) {
    let best = null;
    for (const patch of this.patches) {
      if (patch.count >= 1 && !patch.covered && (!best || flatTo(patch, spot) < flatTo(best, spot))) best = patch;
    }
    return best ? new THREE.Vector3(best.x, this.floor(best.x, best.z), best.z) : null;
  }

  // A shadow or a movement over a spot: tails snap down.
  startle(spot, radius, seconds = 1.6) {
    for (const patch of this.patches) {
      if (flatTo(patch, spot) < radius + wormRadiusFor(patch.count)) patch.scared = Math.max(patch.scared, seconds);
    }
  }

  // Once a second: eating, breeding, spreading, dying. `harm` is 0 (good water)
  // to 1; `dead` is told of every dead piece of food lying among them.
  live(seconds, harm) {
    this.eating = Math.max(0, this.eating - seconds);
    for (const patch of this.patches) {
      [patch.x, patch.z] = this.inside(patch.x, patch.z);
      patch.covered = this.covered(patch.x, patch.z);
      patch.fed = Math.max(0, patch.fed - seconds);
      if (harm > 0.2) { patch.count -= patch.count * harm * 0.02 * seconds; continue; }
      const reach = Math.max(WORM_REACH, wormRadiusFor(patch.count) + 0.4);
      let appetite = patch.count / WORM_PATCH * 0.09 * seconds;
      let eaten = 0;
      for (const speck of this.specks) {
        if (appetite <= 0) break;
        if (speck.amount <= 0 || flatTo(speck, patch) > reach) continue;
        const bite = Math.min(appetite, speck.amount);
        speck.amount -= bite;
        appetite -= bite;
        eaten += bite;
      }
      if (eaten > 0) {
        this.changed = true;
        this.eating = 4;
        patch.fed = 25;
        const born = eaten * 5;                    // pieces that grow into worms
        const room = Math.min(born, WORM_PATCH - patch.count);
        patch.count += room;
        if (born - room > 0.2) this.add(patch.x + (this.random() - 0.5) * 2.4, patch.z + (this.random() - 0.5) * 2.4, born - room);
      } else if (patch.fed <= 0) {
        patch.count -= patch.count * 0.0007 * seconds;   // hungry: it thins slowly
      }
    }
    const before = this.specks.length;
    this.specks = this.specks.filter((speck) => speck.amount > 0.03);
    if (before !== this.specks.length) this.changed = true;
    this.patches = this.patches.filter((patch) => patch.count >= 0.8);
    this.spread(seconds, harm);
    this.settle(seconds);
  }

  // A few worms burrow off toward rot that no tuft can reach.
  spread(seconds, harm) {
    this.spreadClock -= seconds;
    if (this.spreadClock > 0 || harm > 0.2) return;
    this.spreadClock = 14 + this.random() * 10;
    const far = this.specks.filter((speck) => this.patches.every((patch) => flatTo(speck, patch) > WORM_REACH));
    if (!far.length) return;
    let pick = null;
    for (const speck of far) {
      for (const patch of this.patches) {
        if (patch.count < 16) continue;
        const gap = flatTo(speck, patch);
        if (!pick || gap < pick.gap) pick = { speck, patch, gap };
      }
    }
    if (!pick) return;
    const step = Math.min(1.8, pick.gap) / pick.gap;
    const moving = Math.min(10, pick.patch.count / 3);
    const x = lerp(pick.patch.x, pick.speck.x, step);
    const z = lerp(pick.patch.z, pick.speck.z, step);
    if (this.covered(x, z)) return;
    pick.patch.count -= this.add(x, z, moving);
  }

  // What settles of its own accord in a lived-in tank: a little near the worms.
  settle(seconds) {
    this.settleClock -= seconds;
    if (this.settleClock > 0 || !this.patches.length || this.specks.length > 90) return;
    this.settleClock = 16 + this.random() * 16;
    const patch = this.patches[Math.floor(this.random() * this.patches.length)];
    this.waste({ x: patch.x + (this.random() - 0.5) * 4, z: patch.z + (this.random() - 0.5) * 4 }, 0.4 + this.random() * 0.5);
  }

  // A new colony: a few tufts about a spot, and muck for them to clear.
  begin(x, z) {
    for (let place = 0; place < 5; place++) {
      const angle = place * 2.4 + this.random();
      const out = place ? 1.6 + this.random() * 1.4 : 0;
      this.add(x + Math.cos(angle) * out, z + Math.sin(angle) * out, 24 + this.random() * 20);
    }
    for (let made = 0; made < 40; made++) {
      this.waste({ x: x + (this.random() - 0.5) * 9, z: z + (this.random() - 0.5) * 7 }, 0.3 + this.random() * 0.7);
    }
  }

  save() {
    const round = (value) => Math.round(value * 100) / 100;
    return {
      patches: this.patches.map((patch) => [round(patch.x), round(patch.z), round(patch.count)]),
      specks: this.specks.map((speck) => [round(speck.x), round(speck.z), round(speck.amount)]),
    };
  }

  load(state) {
    const good = (row) => Array.isArray(row) && row.length >= 3 && row.every(Number.isFinite);
    this.patches = (state.patches ?? []).filter(good).slice(0, 60).map(([x, z, count]) => ({
      x, z, count: clamp(count, 0, WORM_PATCH), hide: 0, scared: 0, covered: false, fed: 0, worms: [],
    }));
    this.specks = (state.specks ?? []).filter(good).slice(0, WASTE_MOST).map(([x, z, amount]) => ({
      x, z, amount: clamp(amount, 0, 1), turn: this.random() * TAU,
    }));
    this.changed = true;
  }
}

// ---- what others see: one `world.worms` for all the colonies in the tank ----
function joinWorms(world, colony) {
  if (!world.wormColonies) world.wormColonies = new Set();
  world.wormColonies.add(colony);
  const all = () => [...world.wormColonies].map((one) => one.patches);
  const closest = (spot) => all().sort((first, second) => {
    const gap = (patches) => Math.min(Infinity, ...patches.patches.map((patch) => flatTo(patch, spot)));
    return gap(first) - gap(second);
  })[0];
  world.worms ??= {
    count: (spot, radius) => all().reduce((sum, patches) => sum + patches.count(spot, radius), 0),
    eat: (spot, radius, number = 1) => all().reduce((got, patches) => got + (got < number ? patches.eat(spot, radius, number - got) : 0), 0),
    waste: (spot, amount) => closest(spot)?.waste(spot, amount),
    wasteAt: (spot, radius) => all().reduce((sum, patches) => sum + patches.wasteAt(spot, radius), 0),
    nearest: (spot) => all().map((patches) => patches.nearest(spot)).filter(Boolean)
      .sort((first, second) => first.distanceTo(spot) - second.distanceTo(spot))[0] ?? null,
    add: (spot, number) => closest(spot)?.add(spot.x, spot.z, number) ?? 0,
  };
}

function leaveWorms(world, colony) {
  world.wormColonies?.delete(colony);
  if (!world.wormColonies?.size) delete world.worms;
}

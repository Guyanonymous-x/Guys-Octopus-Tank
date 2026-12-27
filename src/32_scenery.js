// What is solid, what gives shelter, what can be walked on, and what the water
// is: the one place creature, food and interaction code asks. Every answer is
// worked out from how the tank is at that moment (it can be resized; rocks and
// things dropped in fall, tip over, stack and are taken out), so ask again the
// next step and keep nothing.

// The waters to choose from (V2_RESEARCH.md, section 0). Temperature in degrees C,
// salt in parts per thousand. The figures for each preset are the app's choices.
const WATERS = {
  cold: { id: 'cold', name: 'cold sea', temperature: 11, salinity: 34 },
  mild: { id: 'mild', name: 'mild sea', temperature: 18, salinity: 36 },
  warm: { id: 'warm', name: 'warm sea', temperature: 25, salinity: 35 },
  river: { id: 'river', name: 'brackish river mouth', temperature: 18, salinity: 25 },
};

const sceneryScratch = {
  local: new THREE.Vector3(), turned: new THREE.Quaternion(), normal: new THREE.Vector3(), turn: new THREE.Quaternion(),
};
const WEED_REACH = 1.1;             // half the width of a clump of weed
const WEED_HEIGHT = 5;

Object.assign(World.prototype, {
  // ---- the water and the glass ----
  water() { return WATERS[TANK.water] ?? WATERS.mild; },
  setWater(id) { if (WATERS[id]) TANK.water = id; return this.water(); },
  bounds() { return { halfWidth: TANK.width / 2, halfDepth: TANK.depth / 2, height: TANK.height }; },

  // Is there room for a ball of this radius here, between the panes?
  inTank(point, radius = 0) {
    return Math.abs(point.x) <= TANK.width / 2 - radius && Math.abs(point.z) <= TANK.depth / 2 - radius
      && point.y <= TANK.height - radius;
  },

  // Moves a point into the water, `margin` from the glass, the top and the sand.
  keepIn(point, margin = 0.5) {
    point.x = clamp(point.x, -TANK.width / 2 + margin, TANK.width / 2 - margin);
    point.z = clamp(point.z, -TANK.depth / 2 + margin, TANK.depth / 2 - margin);
    point.y = clamp(point.y, this.floorHeight(point.x, point.z) + margin, TANK.height - margin);
    return point;
  },

  // ---- solid things ----
  // Every solid thing in the water now: rocks, and the things dropped in. Each
  // entry's `center` and `radii` are the live ones.
  solids() { return this.rocks; },
  solidKind(entry) { return entry.thing ? 'object' : 'rock'; },

  // How far `point` is outside one solid (less than 0 inside it), and in
  // `normal` the way out. This is the only place that knows the shape of a
  // thing: give a thing another shape, or `entry.turn` (a quaternion) when it
  // lies tipped over, and everything that asks follows.
  gapTo(entry, point, normal = null) {
    if (entry.links) { // a chain or a rope: the nearest of its pieces
      let gap = Infinity;
      for (const link of entry.links) {
        const apart = point.distanceTo(link.center);
        if (apart - link.radius >= gap) continue;
        gap = apart - link.radius;
        if (apart > 1e-6) normal?.subVectors(point, link.center).divideScalar(apart);
        else normal?.set(0, 1, 0);
      }
      return gap;
    }
    const local = sceneryScratch.local.subVectors(point, entry.center);
    if (entry.turn) local.applyQuaternion(sceneryScratch.turned.copy(entry.turn).invert());
    const radii = entry.radii;
    const acrossX = local.x / radii.x;
    const acrossY = local.y / radii.y;
    const acrossZ = local.z / radii.z;
    const near = Math.hypot(acrossX, acrossY, acrossZ);
    const slope = Math.hypot(acrossX / radii.x, acrossY / radii.y, acrossZ / radii.z);
    if (slope < 1e-6) {
      normal?.set(0, 1, 0);
      return -Math.min(radii.x, radii.y, radii.z);
    }
    if (normal) {
      normal.set(acrossX / radii.x, acrossY / radii.y, acrossZ / radii.z).normalize();
      if (entry.turn) normal.applyQuaternion(entry.turn);
    }
    return near * (near - 1) / slope;
  },

  // The solid a ball of this radius here would be inside, or null.
  blockedBy(point, radius = 0, skip = null) {
    for (const entry of this.rocks) {
      if (entry === skip || entry.thing?.carried || entry.thing?.dragged) continue;
      const reach = Math.max(entry.radii.x, entry.radii.y, entry.radii.z) + radius;
      if (Math.abs(point.x - entry.center.x) > reach || Math.abs(point.z - entry.center.z) > reach) continue;
      if (this.gapTo(entry, point) < radius) return entry;
    }
    return null;
  },

  // The nearest surface to a point in the water: { gap, normal, on, entry }.
  // `on` is 'sand', 'glass', 'rock' or 'object'; `normal` points out of it.
  nearestSurface(point, { skip = null, glass = true, solids = true } = {}) {
    const found = { gap: point.y - this.floorHeight(point.x, point.z), normal: new THREE.Vector3(0, 1, 0), on: 'sand', entry: null };
    if (glass) {
      const walls = [[TANK.width / 2 - point.x, -1, 0], [TANK.width / 2 + point.x, 1, 0],
        [TANK.depth / 2 - point.z, 0, -1], [TANK.depth / 2 + point.z, 0, 1]];
      for (const [gap, faceX, faceZ] of walls) {
        if (gap < found.gap) { found.gap = gap; found.normal.set(faceX, 0, faceZ); found.on = 'glass'; }
      }
    }
    if (!solids) return found;
    for (const entry of this.rocks) {
      if (entry === skip || entry.thing?.carried || entry.thing?.dragged) continue;
      const reach = Math.max(entry.radii.x, entry.radii.y, entry.radii.z) + Math.max(found.gap, 0);
      if (Math.abs(point.x - entry.center.x) > reach || Math.abs(point.z - entry.center.z) > reach) continue;
      const gap = this.gapTo(entry, point, sceneryScratch.normal);
      if (gap < found.gap) {
        found.gap = gap;
        found.normal.copy(sceneryScratch.normal);
        found.on = this.solidKind(entry);
        found.entry = entry;
      }
    }
    return found;
  },

  // ---- small crawlers: on the sand, up rocks, over things and on the glass ----
  // A crawler is plain data: where it is, which way is out of what it stands
  // on, and which way it faces along that surface.
  newCrawler(at, { lift = 0.1, heading = null } = {}) {
    const angle = Math.random() * TAU;
    return {
      position: at.clone(), normal: new THREE.Vector3(0, 1, 0),
      heading: heading ? heading.clone().normalize() : new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)),
      lift, on: 'water', entry: null, entryAt: new THREE.Vector3(), entryTurn: new THREE.Quaternion(),
    };
  },

  // Moves it `distance` along whatever it is on, up walls and over edges, its
  // middle `lift` out from the surface. With nothing to hold it sinks ('water').
  // Call it every step, with distance 0 to stay put. Returns what it is on.
  crawl(crawler, distance, dt = 1 / 60, { glass = true, sink = 1.2 } = {}) {
    const { position, heading, normal, lift } = crawler;
    // Carried along when the thing under it moves, rolls or tips over.
    const under = crawler.entry;
    if (under && this.rocks.includes(under)) {
      if (under.turn && crawler.entryTurn && Math.abs(under.turn.dot(crawler.entryTurn)) < 0.9999999) {
        const change = sceneryScratch.turned.copy(crawler.entryTurn).conjugate().premultiply(under.turn);
        position.sub(crawler.entryAt).applyQuaternion(change).add(under.center);
        heading.applyQuaternion(change);
        normal.applyQuaternion(change);
      } else position.add(under.center).sub(crawler.entryAt);
    }
    crawler.entry = null;
    if (crawler.on !== 'water') position.addScaledVector(heading, distance);

    let surface = this.nearestSurface(position, { glass });
    // Staying put at the foot of a stone or a pane, as near to it as to the sand it
    // has just come down onto: still on the sand (or it would never get off).
    if (distance === 0 && crawler.on === 'sand' && surface.on !== 'sand') {
      const gap = position.y - this.floorHeight(position.x, position.z);
      if (gap - surface.gap < 0.01) surface = { gap, normal: new THREE.Vector3(0, 1, 0), on: 'sand', entry: null };
    }
    if (surface.gap < lift + 0.45) {
      // What it walks into (or over the edge of) turns it that way.
      sceneryScratch.turn.setFromUnitVectors(normal, surface.normal);
      heading.applyQuaternion(sceneryScratch.turn);
      normal.copy(surface.normal);
      crawler.on = surface.on;
      crawler.entry = surface.entry;
      position.addScaledVector(surface.normal, lift - surface.gap);
      for (let round = 0; round < 3; round++) { // from here on only pushed out of what it is in
        const other = this.nearestSurface(position, { glass });
        if (other.gap >= lift - 0.002) break;
        position.addScaledVector(other.normal, lift - other.gap);
      }
    } else {
      crawler.on = 'water';
      position.y -= sink * dt;
      sceneryScratch.turn.setFromUnitVectors(normal, sceneryScratch.normal.set(0, 1, 0));
      heading.applyQuaternion(sceneryScratch.turn);
      normal.set(0, 1, 0);
    }

    // Never out of the water.
    position.x = clamp(position.x, -TANK.width / 2 + lift, TANK.width / 2 - lift);
    position.z = clamp(position.z, -TANK.depth / 2 + lift, TANK.depth / 2 - lift);
    position.y = Math.max(position.y, this.floorHeight(position.x, position.z) + lift);
    if (position.y > TANK.height - 0.4) {
      position.y = TANK.height - 0.4;
      heading.y = -Math.abs(heading.y);
    }
    heading.addScaledVector(normal, -heading.dot(normal));
    if (heading.lengthSq() < 1e-6) heading.set(normal.z, normal.x, normal.y).addScaledVector(normal, -normal.dot(heading));
    heading.normalize();
    if (crawler.entry) {
      crawler.entryAt.copy(crawler.entry.center);
      if (crawler.entry.turn) (crawler.entryTurn ??= new THREE.Quaternion()).copy(crawler.entry.turn);
    }
    return crawler.on;
  },

  // ---- plants and shelter ----
  // Clumps of weed, and any plant placed since (push those to world.placedPlants
  // as { name, center, radius, height }).
  plants() {
    const clumps = (this.weeds ?? []).map(([x, z]) => ({
      name: 'the weed', center: new THREE.Vector3(x, this.floorHeight(x, z), z), radius: WEED_REACH, height: WEED_HEIGHT,
    }));
    return clumps.concat(this.placedPlants ?? []);
  },

  // Places a creature of this radius can tuck itself into: beside a rock or a
  // thing, or in among plants. Each is { point, normal, name, kind, entry };
  // `normal` points away from what shelters it. Nearest first when `from` is given.
  shelters(size = 1, from = null) {
    const found = [];
    for (const entry of this.rocks) {
      const thing = entry.thing;
      if (thing?.dragged || thing?.carried || thing?.falling || thing?.adrift) continue;
      if (entry.links || tallOf(entry) * 2 < size) continue;  // too low to hide anything
      const span = entry.span ?? entry.radii;
      for (let side = 0; side < 8; side++) {
        const angle = side / 8 * TAU;
        const normal = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
        const point = new THREE.Vector3(entry.center.x + normal.x * (span.x + size * 0.8), 0,
          entry.center.z + normal.z * (span.z + size * 0.8));
        point.y = this.floorHeight(point.x, point.z) + size;
        if (!this.inTank(point, size) || this.blockedBy(point, size * 0.6, entry)) continue;
        found.push({ point, normal, name: entry.name, kind: this.solidKind(entry), entry });
      }
    }
    for (const plant of this.plants()) {
      if (plant.radius < size * 0.5) continue;
      const point = plant.center.clone();
      point.y = this.floorHeight(point.x, point.z) + size;
      if (!this.inTank(point, size * 0.5)) this.keepIn(point, size);
      found.push({ point, normal: new THREE.Vector3(0, 1, 0), name: plant.name, kind: 'plant', entry: plant.entry ?? null });
    }
    if (from) found.sort((first, second) => first.point.distanceToSquared(from) - second.point.distanceToSquared(from));
    return found;
  },
});

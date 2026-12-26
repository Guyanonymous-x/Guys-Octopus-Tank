// The school. Bigfin reef squid live in schools of one size, all facing the same
// way; some lead at the front and others follow, a turn passing back through
// them (V2_RESEARCH.md, section 2: R 35, M 38; the distances are a guess, G).
// All squid told the same thing make one school. It is worked out once a step.
const SQUID_APART = { side: 1.7, along: 2.5, up: 0.95 };  // tank units (1 = 10 cm)
const squidSchoolBook = new WeakMap();                    // cast -> what is known this step

const squidTurn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const squidLeadScore = (squid) => squid.traits.leader + squid.traits.boldness * 0.25 + squid.traits.size * 0.15;

// Places beside and behind the front one, the nearest first.
function squidPlaces(count) {
  const places = [];
  for (let row = 0; row <= 7; row++) {
    for (let column = -4; column <= 4; column++) {
      for (const level of [0, 1, -1]) {
        if (!row && !column && !level) continue;
        const across = column + (row % 2 ? 0.45 : 0) + level * 0.2;
        places.push({
          x: across * SQUID_APART.side,
          y: level * SQUID_APART.up + (Math.abs(column) % 2 ? 0.3 : 0),
          z: -row * SQUID_APART.along - (level ? 0.7 : 0),
          row, across,
          cost: across * across + (row * 1.15) ** 2 + (level * 1.5) ** 2,
        });
      }
    }
  }
  return places.sort((first, second) => first.cost - second.cost || first.across - second.across).slice(0, count);
}

class SquidSchool {
  constructor(cast, order, first) {
    this.cast = cast;
    this.order = order;
    this.members = [];
    this.places = new Map();
    this.leader = null;
    this.anchor = first.position.clone();
    this.goal = first.position.clone();
    this.velocity = new THREE.Vector3();
    this.yaw = first.yaw;
    this.shape = first.yaw;              // which way the places are laid out
    this.history = [first.yaw];
    this.historyClock = 0;
    this.goalIn = 4 + Math.random() * 6;
    this.turnIn = 8 + Math.random() * 14;
    this.moving = false;
    this.called = null;                  // { point, seconds } where you clicked
  }

  get tightness() { return this.order === 'bunch' ? 0.66 : this.wary > 0 ? 0.72 : 1; }

  // How far the school reaches from its front one.
  get extent() { return 1.2 + Math.sqrt(this.members.length) * 1.15 * this.tightness; }

  join(members) {
    const same = members.length === this.members.length && members.every((member, place) => member === this.members[place]);
    this.members = members;
    const calm = members.filter((member) => member.free);
    const best = calm.reduce((found, member) => (!found || squidLeadScore(member) > squidLeadScore(found) ? member : found), null);
    const keeps = this.leader && calm.includes(this.leader) && (!best || squidLeadScore(best) <= squidLeadScore(this.leader) + 0.1);
    const leader = keeps ? this.leader : best ?? (members.includes(this.leader) ? this.leader : members[0]);
    if (same && leader === this.leader) return;
    this.leader = leader;
    const followers = members.filter((member) => member !== leader)
      .sort((first, second) => squidLeadScore(second) - squidLeadScore(first) || (first.record.id < second.record.id ? -1 : 1));
    const places = squidPlaces(followers.length);
    this.places = new Map([[leader, { x: 0, y: 0, z: 0, row: 0, across: 0 }]]);
    followers.forEach((member, rank) => this.places.set(member, places[rank] ?? places[places.length - 1]));
  }

  // Where this one's place is now.
  spotFor(squid, into) {
    const place = this.places.get(squid) ?? { x: 0, y: 0, z: 0 };
    const tight = this.tightness;
    const sine = Math.sin(this.shape);
    const cosine = Math.cos(this.shape);
    // The school is centred on the anchor, not strung out behind it.
    const back = Math.sqrt(this.members.length) * 0.55 * SQUID_APART.along;
    const along = (place.z + back) * tight;
    const across = place.x * tight;
    into.set(this.anchor.x + across * cosine + along * sine, this.anchor.y + place.y * tight, this.anchor.z - across * sine + along * cosine);
    const world = this.cast.world;
    world.keepIn(into, 1.1);
    into.y = clamp(Math.max(into.y, world.surfaceHeight(into.x, into.z) + 0.9), 0.7, TANK.height - 1);
    return into;
  }

  // The way this one faces: the front one's, a moment later the further back it is.
  yawFor(squid) {
    const place = this.places.get(squid);
    if (!place || squid === this.leader) return this.yaw;
    const steps = Math.round(1 + place.row * 2.2 + Math.abs(place.across) * 1.2);
    return this.history[Math.min(steps, this.history.length - 1)];
  }

  dayPart() { return this.cast.things.daylight.part.id; }

  heightWanted(x, z) {
    const floor = this.cast.world.floorHeight(x, z);
    if (this.order === 'surface') return TANK.height - 2.1;
    if (this.order === 'low') return floor + 2.1;
    if (this.order === 'hunt') return floor + 3.6;
    const shares = { day: 0.62, dusk: 0.42, night: 0.4, dawn: 0.5 };
    return Math.max(floor + 2.4, TANK.height * (shares[this.dayPart()] ?? 0.55));
  }

  newGoal() {
    const world = this.cast.world;
    const marginX = Math.min(TANK.width / 2 - 1.5, 2.5 + this.extent * 0.7);
    const marginZ = Math.min(TANK.depth / 2 - 1.5, 2.5 + this.extent * 0.5);
    const goal = this.goal;
    // Left to itself by day, or told to hover, it likes to hang near weed
    // (V2_FACTS_NEW.md, 2). Other orders say where to be themselves.
    const still = this.order === 'hover' || (this.order === 'roam' && this.dayPart() === 'day');
    const weeds = still && Math.random() < 0.7 ? world.plants().filter((entry) => entry.plant && !entry.plant.loose && entry.height > 1) : [];
    for (let attempt = 0; attempt < 8; attempt++) {
      const weed = attempt < 5 ? weeds[Math.floor(Math.random() * weeds.length)] : null;
      goal.x = weed ? clamp(weed.center.x + (Math.random() - 0.5) * 3, marginX - TANK.width / 2, TANK.width / 2 - marginX)
        : (Math.random() - 0.5) * 2 * (TANK.width / 2 - marginX);
      goal.z = weed ? clamp(weed.center.z + (Math.random() - 0.5) * 3, marginZ - TANK.depth / 2, TANK.depth / 2 - marginZ)
        : (Math.random() - 0.5) * 2 * (TANK.depth / 2 - marginZ);
      goal.y = this.heightWanted(goal.x, goal.z) + (Math.random() - 0.5) * 2;
      goal.y = clamp(Math.max(goal.y, world.surfaceHeight(goal.x, goal.z) + 1.6), 1.2, TANK.height - 1.8);
      if (!world.blockedBy(goal, 1.4) && goal.distanceTo(this.anchor) > (weed ? 1 : 5)) break;
    }
    return goal;
  }

  update(dt) {
    const part = this.dayPart();
    this.wary = Math.max(0, (this.wary ?? 0) - dt);
    const restless = this.order === 'cruise' ? 1 : this.order === 'hunt' ? 0.9 : this.order === 'bunch' ? 0.2 : this.order === 'hover' || this.order === 'display' ? 0
      : part === 'dusk' ? 0.85 : part === 'night' ? 0.65 : part === 'dawn' ? 0.45 : 0.15;
    this.goalIn -= dt;
    if (this.called) {
      this.called.seconds -= dt;
      this.goal.copy(this.called.point);
      if (this.called.seconds <= 0) this.called = null;
    } else if (this.order !== 'hover' && this.goalIn <= 0) {
      // By day it hangs in one place for long spells; toward dusk it is on the move.
      this.goalIn = lerp(45, 9, restless) * (0.6 + Math.random() * 0.8);
      this.newGoal();
    }
    if (this.order === 'surface' || this.order === 'low') this.goal.y = this.heightWanted(this.goal.x, this.goal.z);
    const toward = this.goal.clone().sub(this.anchor);
    const distance = toward.length();
    // A call gets it swimming properly (about a body length a second), however idle the hour.
    const fastest = Math.max(this.order === 'cruise' ? 1.35 : lerp(0.35, 1.25, restless), this.called ? 1.6 : 0) * this.pace;
    const speed = Math.min(fastest, distance * 0.45);
    if (distance > 1e-3) this.velocity.lerp(toward.multiplyScalar(speed / distance), ease(0.9, dt));
    this.anchor.addScaledVector(this.velocity, dt);
    this.cast.world.keepIn(this.anchor, 1.2);
    this.anchor.y = Math.max(this.anchor.y, this.cast.world.surfaceHeight(this.anchor.x, this.anchor.z) + 1.5);
    if (this.order === 'cruise' && distance < 2) this.goalIn = 0;

    this.moving = distance > 2.5;
    this.turnIn -= dt;
    if (this.moving) {
      // Arms first or tail first, whichever needs the smaller turn.
      const travel = Math.atan2(this.goal.x - this.anchor.x, this.goal.z - this.anchor.z);
      const ahead = Math.abs(squidTurn(this.yaw, travel)) < 1.85;
      this.yaw += squidTurn(this.yaw, ahead ? travel : travel + Math.PI) * ease(1.3, dt);
      this.backward = !ahead;
    } else {
      this.backward = false;
      if (this.turnIn <= 0) {
        this.turnIn = 12 + Math.random() * 26;
        this.wantYaw = (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2 + (Math.random() - 0.5) * 1.3;
      }
      if (this.wantYaw !== undefined) this.yaw += clamp(squidTurn(this.yaw, this.wantYaw), -0.9 * dt, 0.9 * dt);
    }
    if (this.moving) this.wantYaw = undefined;
    // The places turn slowly, and do not flip over when the squid face about.
    let shapeTurn = squidTurn(this.shape, this.yaw);
    if (Math.abs(shapeTurn) > Math.PI / 2) shapeTurn = squidTurn(this.shape, this.yaw + Math.PI);
    this.shape += clamp(shapeTurn, -0.45 * dt, 0.45 * dt);
    this.historyClock += dt;
    if (this.historyClock >= 0.1) {
      this.historyClock -= 0.1;
      this.history.unshift(this.yaw);
      if (this.history.length > 22) this.history.pop();
    }
  }

  // The speed slider.
  get pace() { return clamp(this.leader?.speedShare ?? 1, 0.25, 2.5); }
}

// What is known of the schools and the tank this step.
function squidSchools(cast, dt) {
  let book = squidSchoolBook.get(cast);
  if (!book) squidSchoolBook.set(cast, book = { stamp: -1, schools: new Map(), plants: [], all: [] });
  if (book.stamp === cast.clock) return book;
  book.stamp = cast.clock;
  book.all = cast.ofKind('squid');
  book.plants = cast.world.plants();
  const byOrder = new Map();
  for (const squid of book.all) {
    if (!byOrder.has(squid.order)) byOrder.set(squid.order, []);
    byOrder.get(squid.order).push(squid);
  }
  for (const order of [...book.schools.keys()]) if (!byOrder.has(order)) book.schools.delete(order);
  for (const [order, members] of byOrder) {
    let school = book.schools.get(order);
    if (!school) {
      // A new school starts where its squid are.
      book.schools.set(order, school = new SquidSchool(cast, order, members[0]));
      school.anchor.set(0, 0, 0);
      for (const member of members) school.anchor.addScaledVector(member.position, 1 / members.length);
      school.goal.copy(school.anchor);
      school.goalIn = 1;
    }
    school.join(members);
    school.update(dt);
  }
  return book;
}

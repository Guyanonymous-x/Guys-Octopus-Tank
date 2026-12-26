// How a crayfish lives (V2_FACTS_NEW.md, 1d and 2): it takes one hide and keeps it
// (a cave or tube of its own if there is one, backing in with its claws at the
// door), fights another for it, walks out to feed on snails, shrimp and dead
// things, digs, pulls up plants, raises its claws at anything that crowds it,
// flicks backwards with its tail to get away, and now and then climbs out of its
// old shell.

const CRAY_FLICK = 0.45;      // seconds one flick of the tail lasts

// Takes a model out of the tank and frees what it was made of.
function clearCrayfish(root) {
  root.removeFromParent();
  root.traverse((part) => { part.geometry?.dispose(); part.material?.dispose?.(); });
}

class CrayfishCreature extends Creature {
  constructor(cast, record, at) {
    super(cast, 'crayfish', record);
    this.variant = record.variant;
    this.traits = record.traits;
    this.size = this.traits.size;              // length in tank units: 1 = 10 cm
    this.radius = 0.42 * this.size;
    this.position.copy(at);
    this.lastPosition.copy(at);
    this.crawler = this.world.newCrawler(at, { lift: CRAY_FEET * this.size });
    this.hunger = record.state?.hunger ?? 0.45;
    this.act = 'walk';
    this.actFor = 0;
    this.goal = at.clone();
    this.hide = null;
    this.hideCheck = 0;
    this.visit = null;                         // on its way in or out of a placed hide
    this.stayIn = false;
    this.contestWait = 4 + Math.random() * 8;  // before it may try for another's hide
    this.claws = this.traits.claws ?? 1;       // how long they are, for its size
    this.tugged = null;                        // the plant it is pulling at
    this.meal = null;
    this.quarry = null;
    this.sniff = 0;
    this.missed = 0;
    this.shy = 0;
    this.rowWait = 10;
    this.probe = 0;
    this.upset = 0;
    this.flick = 0;
    this.pace = 0;
    this.soft = 0;                             // seconds it stays soft after shedding
    this.moulting = 0;
    this.shedIn = 240 + Math.random() * 480;   // far sooner than in life
    this.skin = null;
    this.gaitClock = 0;
    this.pose = { raise: 0, open: 0, feed: 0, curl: 0.1, stride: 0 };
    this.want = { ...this.pose };
    this.digSpot = new THREE.Vector3();
    this.rig = buildCrayfish(this.variant, (color) => makeFlatMaterial(color, { caustics: 0.25 }), makeOutlineMaterial('#1a0c06', 0.008));
    this.rig.root.scale.setScalar(this.size);
    for (const { hand } of this.rig.claws) hand.scale.z = this.claws;
    this.facing = new THREE.Quaternion();
    this.orient(1);
    this.rig.root.position.copy(at);
    this.rig.root.quaternion.copy(this.facing);
    this.scene.add(this.rig.root);
  }

  say(doing, why = '') {
    this.doing = doing;
    this.why = why;
  }

  // A point this far (in body lengths) in front of its middle; less than 0 is behind.
  ahead(reach) { return this.position.clone().addScaledVector(this.crawler.heading, reach * this.size); }

  orient(amount) {
    const up = this.crawler.normal;
    const forward = this.crawler.heading.clone().projectOnPlane(up);
    if (forward.lengthSq() < 1e-6) return;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(up, forward);
    this.facing.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, forward)), amount);
  }

  // Turns toward a direction over whatever it is on; returns the angle still to go.
  turnTo(way, dt) {
    const { heading, normal } = this.crawler;
    const flat = way.clone().projectOnPlane(normal);
    if (flat.lengthSq() < 1e-4) return 0;
    flat.normalize();
    const turn = Math.atan2(new THREE.Vector3().crossVectors(heading, flat).dot(normal), heading.dot(flat));
    heading.applyAxisAngle(normal, clamp(turn, -3.2 * dt, 3.2 * dt));
    return Math.abs(turn);
  }

  // Heads for a spot at this speed; returns how far it still is over the ground.
  walkTo(spot, speed, dt) {
    const way = new THREE.Vector3().subVectors(spot, this.position);
    // On the steep side of a rock with what it wants out in front of the face:
    // it cannot step off, and would only turn circles there, so it climbs down.
    const { normal } = this.crawler;
    if (normal.y < 0.5 && way.dot(normal) > 0.6 * way.length()) way.set(0, -1, 0);
    const off = this.turnTo(way, dt);
    this.pace = off < 1 ? speed : speed * 0.2;
    return flatGap(spot, this.position);
  }

  // ---- hides ----
  get halfWidth() { return 0.17 * this.size; }

  // A way into a placed hide, as the place it keeps.
  hidePlace(way) {
    return { thing: way.thing, index: way.index, entry: way.entry, name: way.name, normal: way.out.clone(),
      point: way.at.clone().addScaledVector(way.out, this.radius * 0.8) };
  }

  // The nearest placed hide it gets into that no other animal holds.
  freeWay() {
    return hideWays(this.halfWidth, this.position).find((way) => !hideHolder(way.thing, this)) ?? null;
  }

  // A cave or tube of its own first; else beside a rock or an object that no
  // other crayfish holds, the nearest first.
  findHide() {
    const way = this.freeWay();
    if (way) return this.hidePlace(way);
    const taken = this.cast.ofKind('crayfish').filter((other) => other !== this && other.hide);
    return this.world.shelters(this.radius, this.position).find((place) => place.kind !== 'plant' && !place.entry?.thing?.toy?.hide
      && taken.every((other) => flatGap(other.hide.point, place.point) > this.radius + other.radius + 1)) ?? null;
  }

  // Nothing to hide by: it digs itself a place in the sand.
  newBurrow() {
    return { point: randomSandSpot(this.world, 3), normal: new THREE.Vector3(0, 0, 1), name: 'the sand', entry: null };
  }

  myHide() {
    this.hide ??= this.findHide() ?? this.newBurrow();
    return this.hide;
  }

  // Rocks and objects move: find the same one again, or give the hide up. Out of
  // a makeshift place it moves into a real one that is free.
  keepHide() {
    if (!this.hide) return;
    if (this.hide.thing) {
      const way = hideWay(this.hide.thing, this.hide.index);
      this.hide = way && way.radius >= this.halfWidth ? this.hidePlace(way) : null;
      return;
    }
    const real = ['walk', 'hide'].includes(this.act) ? this.freeWay() : null;
    if (real) { this.hide = this.hidePlace(real); return; }
    if (!this.hide.entry) {                      // a dug one: move house if a rock turns up
      const better = this.act === 'walk' ? this.findHide() : null;
      if (better) this.hide = better;
      return;
    }
    const same = this.world.shelters(this.radius, this.hide.point).find((place) => place.entry === this.hide.entry);
    this.hide = same ?? null;
  }

  // With no cave or tube free, it goes for one another holds, if it is a match
  // for the holder: over one shelter the bigger wins, and at equal size the one
  // with the longer claws (V2_FACTS_NEW.md, 2).
  contest() {
    if (this.hide?.thing || this.contestWait > 0 || !this.canFight() || this.freeWay()) return false;
    const holder = this.cast.ofKind('crayfish').find((other) => other !== this && other.hide?.thing && !other.fighting && other.canFight()
      && other.position.distanceTo(this.position) < 9 && this.radius >= other.radius * 0.95
      && (hideWay(other.hide.thing, other.hide.index)?.radius ?? 0) >= this.halfWidth);
    if (!holder) return false;
    const prize = holder.hide;
    const fight = this.cast.startFight(this, holder);
    if (!fight) return false;
    fight.prize = prize;
    this.contestWait = 90;
    return true;
  }

  // Walks to its placed hide and backs in; true once it is inside.
  goIn(dt, hide) {
    if (this.visit && this.visit.thing !== hide.thing) return false;       // out of the old one first
    this.stayIn = true;
    if (!this.visit) {
      const way = flatGap(hide.point, this.position) < this.radius + 0.6 ? hideWay(hide.thing, hide.index) : null;
      if (!way) { this.walkTo(hide.point, 0.85, dt); return false; }
      this.visit = new HideVisit(way, this.position, this.radius * 0.8);
    }
    return this.visit.share >= 0.98;
  }

  get indoors() { return !!this.visit && this.visit.share > 0.6; }

  // ---- deciding ----
  remember() {
    super.remember();
    this.pace = 0;
    Object.assign(this.want, { raise: 0, open: 0, feed: 0, curl: 0.1, stride: 0 });
    this.mode = 'settle';
    this.gait = 'crawl';
    this.digging = false;
    this.stayIn = false;
  }

  think(dt) {
    this.hunger = Math.min(1, this.hunger + dt * this.traits.appetite / 260);
    this.soft = Math.max(0, this.soft - dt);
    this.shy = Math.max(0, this.shy - dt);
    this.flick = Math.max(0, this.flick - dt);
    this.missed = Math.max(0, this.missed - dt);
    this.upset = Math.max(0, this.upset - dt);
    this.rowWait = Math.max(0, this.rowWait - dt);
    this.contestWait = Math.max(0, this.contestWait - dt);
    this.hideCheck -= dt;
    if (this.hideCheck <= 0) { this.hideCheck = 2; this.keepHide(); }
    if (this.skin && (this.skinFor -= dt) <= 0) this.removeSkin();
    if (this.fighting) return;
    if (this.flick > 0) return;
    if (this.upset > 0) {
      this.stayIn = !!this.visit;
      this.want.raise = 1;
      this.want.open = 1;
      this.say('Raising its claws at the tapping', 'A crayfish that is disturbed holds its claws up and open.');
      return;
    }
    if (this.watchOut(dt)) return;
    if (this.meal) {                             // eating goes on in update
      this.stayIn = !!this.visit;
      return;
    }
    if (this.contest()) return;
    if (this.shed(dt)) return;
    if (this.seekFood(dt)) return;
    this.wander(dt);
  }

  // Hunters and other crayfish close by.
  watchOut(dt) {
    const near = this.cast.around(this, 4.5);
    const hunter = near.find((other) => other.regardsMe === 'prey');
    const home = this.indoors;                     // in its hide it stays and faces them
    if (hunter) {
      if (home) {
        this.stayIn = true;
        this.want.raise = 1;
        this.want.open = 1;
        this.say(`Holding its claws up at its door to ${hunter.name}`, 'In its hide only the claws can be got at, so it stays.');
        return true;
      }
      if (hunter.distance < this.radius + 2.2 && this.shy <= 0) {
        this.flickAway(hunter.position);
        this.shy = 5;
        this.say(`Flicking away from ${hunter.name}`, 'A flick of the tail shoots it backwards, out of reach.');
        return true;
      }
      this.turnTo(new THREE.Vector3().subVectors(hunter.position, this.position), dt);
      this.want.raise = 1;
      this.want.open = 1;
      this.say(`Holding its claws up at ${hunter.name}`, 'It faces danger claws first.');
      return true;
    }
    const rival = near.find((other) => other.kind === 'crayfish' && other.distance < this.radius * 3.4);
    if (!rival || this.soft > 0) return false;
    this.stayIn = home;
    this.turnTo(new THREE.Vector3().subVectors(rival.position, this.position), dt);
    this.want.raise = 0.85;
    this.want.open = 0.8;
    this.say(`Warning ${rival.name} off with its claws`, 'Crayfish will not share: each wants a hide and room to itself.');
    if (this.rowWait <= 0 && !home && rival.distance < this.radius + rival.creature.radius + 0.7 && Math.random() < dt * 0.3) {
      this.rowWait = 40;
      this.cast.startFight(this, rival.creature);
    }
    // the smaller one, or the one away from its own hide, edges off
    if (rival.creature.radius >= this.radius) this.pace = -0.35;
    return this.rowWait <= 0 || rival.distance < this.radius * 2.4;
  }

  flickAway(from) {
    const toward = new THREE.Vector3().subVectors(from, this.position).projectOnPlane(this.crawler.normal);
    if (toward.lengthSq() > 1e-4) this.crawler.heading.copy(toward.normalize());   // it shoots backwards
    this.flick = CRAY_FLICK;
  }

  // Low enough to get at.
  within(at) { return at.y - this.world.surfaceHeight(at.x, at.z) < 0.9 + this.radius; }

  // Food low enough to get at, of a kind it eats. A pinch of flakes is judged
  // flake by flake.
  canReach(piece) {
    if (regardOf(this, piece.kind) !== 'prey') return false;
    return piece.spec.picked ? !!piece.spec.nearest(piece, this.position, (at) => this.within(at)) : this.within(piece.position);
  }

  // Flakes it picks up one at a time where they lie.
  pickFlakes(food, dt) {
    const at = food.spec.nearest(food, this.position, (spot) => this.within(spot));
    const why = 'It picks up each flake with its small front claws and passes it to its mouth.';
    this.pick = Math.max(0, (this.pick ?? 0) - dt);
    if (flatGap(at, this.position) > 0.45 * this.size + 0.1) {
      this.walkTo(at, 0.9, dt);
      this.say('Walking to the flakes', why);
      return true;
    }
    this.want.raise = 0.2;
    this.want.open = 0.6;
    if (this.turnTo(new THREE.Vector3().subVectors(at, this.position), dt) > 0.6) return true;
    this.want.feed = 1;
    this.say('Picking up flakes', why);
    if (this.pick > 0) return true;
    this.pick = 1.6;
    food.spec.take(food, at, this);
    this.hunger = Math.max(0, this.hunger - 0.04);
    if (!food.present) this.quarry = null;
    return true;
  }

  seekFood(dt) {
    if (this.soft > 0 || this.strain > 0.5 || this.order === 'hide' || this.hunger < 0.25) {
      this.quarry = null;
      return false;
    }
    let food = this.quarry;
    if (food && (!food.present || food.held || food.boxed || !this.canReach(food))) food = null;
    this.sniff -= dt;
    if (this.sniff <= 0) {
      this.sniff = 0.8;
      food = this.things.tempting(this.position, (piece) => this.canReach(piece), this);
      if (food && flatGap(food.position, this.position) > 14) food = null;
    }
    this.quarry = food;
    if (!food) return false;
    this.act = 'hunt';
    this.actFor = 0;
    if (food.spec.picked) return this.pickFlakes(food, dt);
    const why = 'It takes snails, shrimp, plants and anything dead it comes across.';
    const near = flatGap(food.position, this.position) < 0.45 * this.size + food.radius;
    if (!near) {
      const creeping = food.alive && food.spec.flee > 0;
      const gap = this.walkTo(food.position, creeping ? 0.5 : 0.9, dt);
      if (creeping) { this.gait = 'stalk'; this.mode = 'crawl'; }
      if (gap < 2.2) { this.want.raise = 0.4; this.want.open = 0.8; }
      this.say(`${creeping ? 'Creeping up on' : 'Walking to'} the ${food.spec.name}`, why);
      return true;
    }
    this.want.raise = 0.35;
    this.want.open = 1;
    if (this.turnTo(new THREE.Vector3().subVectors(food.position, this.position), dt) > 0.6 || this.missed > 0) return true;
    if (food.alive && food.spec.flee > 0.8 && Math.random() < 0.55) {
      food.dodge(this.position);
      this.missed = 1.5;
      this.quarry = null;
      this.say(`The ${food.spec.name} flicked out of its claws`, why);
      return true;
    }
    if (this.things.claim(food, this)) {
      this.meal = food;
      this.quarry = null;
      this.chewed = 0;
      this.act = 'eat';
    }
    return true;
  }

  // Holds what it caught to its mouth and takes it apart.
  chew(dt) {
    const food = this.meal;
    if (!food.present) { this.meal = null; return; }
    food.position.copy(this.ahead(0.42)).addScaledVector(this.crawler.normal, -0.04 * this.size);
    food.struggle = food.alive ? Math.max(0, 1 - this.chewed / 1.5) : 0;
    this.chewed += dt;
    this.want.feed = 1;
    this.want.raise = 0.1;
    const snail = food.spec.family === 'snail';
    this.say(snail ? `Breaking open the ${food.spec.name}` : `Eating the ${food.spec.name}`,
      'The big claws hold and crush; the small mouth parts pick it to bits.');
    const bits = snail ? '#cdbb9b' : food.spec.dropIn ? '#b9c98a' : '#d99a86';
    if (Math.random() < dt * 3) this.things.morsels.add(food.position, (out) => out.copy(this.ahead(0.3)), bits, 0.045, 0.6);
    if (this.chewed < Math.max(5, (food.spec.eatSeconds ?? 4) * (snail ? 1.6 : 1.4))) return;
    if (snail) this.crumbs(food.position);
    this.hunger = Math.max(0, this.hunger - (food.spec.meal ?? 0.2) * 1.5);
    food.dispose();
    this.meal = null;
    this.act = 'walk';
    this.actFor = 0;
  }

  // Bits of broken shell left on the sand.
  crumbs(at) {
    for (let index = 0; index < 4; index++) {
      const bit = new THREE.Mesh(new THREE.TetrahedronGeometry(0.045 * this.size), makeFlatMaterial('#bfa983', { caustics: 0.2 }));
      fillAttribute(bit.geometry, 'thick', 1, () => 1);
      bit.position.copy(at);
      this.scene.add(bit);
      this.things.addScrap(bit, { lift: 0.03, push: new THREE.Vector3(Math.random() - 0.5, 0.5, Math.random() - 0.5) });
    }
  }

  // ---- shedding ----
  shed(dt) {
    this.shedIn -= dt;
    if (this.shedIn > 0) return false;
    const hide = this.myHide();
    const why = 'To grow it has to climb out of its old shell, safest in a cave or tube. Here it happens far sooner than in life.';
    const there = hide.thing ? this.goIn(dt, hide) : flatGap(hide.point, this.position) <= this.radius + 0.4;
    if (!there && this.moulting === 0 && this.shedIn > -40) {
      if (!hide.thing) this.walkTo(hide.point, 0.8, dt);
      this.say('Looking for somewhere safe to shed', why);
      return true;
    }
    this.moulting += dt;
    this.want.curl = 1;
    this.want.stride = 0.5 * Math.max(0, Math.sin(this.cast.clock * 3));
    this.say('Climbing out of its old shell', why);
    if (this.moulting < 9) return true;
    this.leaveSkin();
    this.moulting = 0;
    this.shedIn = 420 + Math.random() * 420;
    this.soft = 60;
    this.begin('hide');
    return true;
  }

  leaveSkin() {
    this.removeSkin();
    const pale = () => makeFlatMaterial('#e6d8bc', { alpha: 0.38, caustics: 0.2 });
    const { root } = buildCrayfish(this.variant, pale, null);
    root.scale.setScalar(this.size);
    root.quaternion.copy(this.facing);
    root.position.copy(this.ahead(0.55));
    root.position.y = this.visit ? this.position.y - 0.04 * this.size      // inside its hide, on the same floor
      : this.world.surfaceHeight(root.position.x, root.position.z) + 0.1 * this.size;
    this.scene.add(root);
    this.skin = root;
    this.skinFor = 90;
  }

  removeSkin() {
    if (this.skin) clearCrayfish(this.skin);
    this.skin = null;
  }

  // ---- with nothing pressing ----
  begin(act) {
    this.act = act;
    const bold = this.traits.boldness;
    const lasts = { hide: 18 + Math.random() * 40 * (1.3 - bold), walk: 18 + Math.random() * 30, dig: 6 + Math.random() * 7, tug: 4 + Math.random() * 4 };
    this.actFor = lasts[act];
    if (act === 'walk') this.goal = randomSandSpot(this.world, 2);
    if (act === 'hide' || act === 'dig') this.myHide();
  }

  choose() {
    if (this.act === 'hide') this.begin(Math.random() < 0.35 * this.traits.digging ? 'dig' : 'walk');
    else if (this.act === 'walk') this.begin(Math.random() < 0.9 - this.traits.boldness * 0.5 ? 'hide' : 'walk');
    else this.begin(this.act === 'dig' ? 'hide' : 'walk');
  }

  wander(dt) {
    this.actFor -= dt;
    const told = this.soft > 0 || this.order === 'hide' ? 'hide' : this.order === 'dig' ? 'dig' : this.order === 'forage' ? 'walk' : null;
    if (told) {
      if (this.act !== told) this.begin(told);
    } else if (this.actFor <= 0 || !['hide', 'walk', 'dig', 'tug'].includes(this.act)) this.choose();

    if (this.act === 'walk') this.stroll(dt);
    else if (this.act === 'tug') this.tug(dt);
    else this.atHide(dt);
  }

  stroll(dt) {
    const why = 'It walks about tasting the bottom with its feelers and feet.';
    if (this.probe > 0) {
      this.probe -= dt;
      this.want.feed = 0.55;
      this.say('Picking over the sand', why);
      return;
    }
    if (this.walkTo(this.goal, 0.65, dt) < 0.8) {
      this.probe = 2 + Math.random() * 3;
      this.goal = randomSandSpot(this.world, 2);
    }
    this.say('Walking about', why);
    if (Math.random() < dt * 0.25 * this.traits.digging) {
      const found = this.world.plants().find((one) => one.plant && canUproot(one.plant) && flatGap(one.center, this.position) < one.radius + 2);
      if (found) { this.tugged = found.plant; this.begin('tug'); }
    }
  }

  // Pulls at a plant until it comes up; a big one takes several goes.
  tug(dt) {
    const plant = this.tugged;
    if (!plant || !canUproot(plant) || !this.world.plants().includes(plant.entry)) {
      this.tugged = null;
      this.actFor = 0;
      return;
    }
    const { entry } = plant;
    this.say(`Tugging at ${entry.name}`, 'Crayfish tear at plants and pull them up.');
    if (flatGap(entry.center, this.position) > entry.radius * 0.6 + this.radius) {
      this.walkTo(entry.center, 0.6, dt);
      return;
    }
    this.turnTo(new THREE.Vector3().subVectors(entry.center, this.position), dt);
    this.want.raise = 0.35;
    this.want.open = 0.5 + 0.5 * Math.sin(this.cast.clock * 4);
    this.want.feed = 0.8;
    this.pace = Math.sin(this.cast.clock * 3) * 0.25;
    // The blue Everglades kind is the worst for it.
    const strength = this.traits.digging * this.size * (this.variant === 'alleni' ? 1.5 : 1);
    if (!pullPlant(plant, strength * dt)) return;
    this.say(`Pulls up ${entry.name}: it floats loose`, 'Drag it back down to plant it again.');
    this.tugged = null;
    this.actFor = 1;
  }

  atHide(dt) {
    const hide = this.myHide();
    if (hide.thing) {
      if (!this.goIn(dt, hide)) {
        this.say(this.visit ? `Backing into ${hide.name}` : `Making for its hide, ${hide.name}`, 'It has one hide and goes back to it.');
        return;
      }
    } else {
      if (flatGap(hide.point, this.position) > this.radius * 0.8 + 0.15) {
        this.walkTo(hide.point, 0.85, dt);
        this.say(`Making for its hide by ${hide.name}`, 'It has one hide and goes back to it.');
        return;
      }
      if (this.turnTo(hide.normal, dt) > 0.3) return;
    }
    if (this.act === 'dig') {
      this.digging = true;
      this.want.feed = 1;
      this.want.stride = 0.9;
      this.want.curl = 0.3;
      this.say('Digging out its hide', 'It rakes sand away with its claws and legs.');
      return;
    }
    this.want.curl = 0.45;
    this.want.raise = 0.15;
    this.want.open = 0.3;
    this.say(`Sitting in ${hide.thing ? hide.name : `its hide by ${hide.name}`}`, this.soft > 0
      ? 'It is soft after shedding, so it stays out of sight until the new shell hardens.'
      : 'Its tail is tucked in and its claws face out.');
  }

  // ---- moving ----
  // In or out of a placed hide: it backs in, so its claws face out.
  moveInHide(dt) {
    const way = hideWay(this.visit.thing, this.visit.index);
    const want = this.stayIn && !this.fighting ? 1 : 0;
    const speed = (this.fighting ? 1.6 : 0.9) * this.speedShare;
    this.pushable = true;
    if (!way || !this.visit.step(want, speed, dt, CRAY_FEET * this.size)) { this.visit = null; return 0; }
    const moved = flatGap(this.position, this.visit.point) / dt;
    this.position.copy(this.visit.point);
    const { crawler } = this;
    crawler.position.copy(this.position);
    crawler.normal.set(0, 1, 0);
    Object.assign(crawler, { entry: null, on: 'sand' });
    this.turnTo(way.out, dt);
    if (!want && this.visit.share <= 0.01) this.visit = null;
    else this.pushable = false;
    return want && moved > 0.05 ? -moved : moved;
  }

  walkOn(dt) {
    const { crawler } = this;
    crawler.position.copy(this.position);          // it may have been pushed
    let speed = this.pace * this.speedShare * (1 - 0.6 * this.strain);
    if (this.flick > 0) {
      speed = -7 * (this.flick / CRAY_FLICK);
      this.mode = 'swim';
    }
    this.world.crawl(crawler, speed * dt, dt, { glass: false });
    this.position.copy(crawler.position);
    // inside the glass by its own width (crawl already sets its height)
    this.position.x = clamp(this.position.x, -TANK.width / 2 + this.radius, TANK.width / 2 - this.radius);
    this.position.z = clamp(this.position.z, -TANK.depth / 2 + this.radius, TANK.depth / 2 - this.radius);
    return speed;
  }

  update(dt) {
    const speed = this.visit ? this.moveInHide(dt) : this.walkOn(dt);
    this.velocity.subVectors(this.position, this.lastPosition).divideScalar(dt);
    if (this.meal && !this.fighting) this.chew(dt);
    this.orient(ease(10, dt));

    this.gaitClock += speed * dt / (0.085 * this.size);
    this.want.stride = Math.max(this.want.stride, Math.min(1, Math.abs(speed) * 2.5));
    if (this.digging) this.gaitClock += dt * 7;
    for (const part of Object.keys(this.pose)) this.pose[part] = lerp(this.pose[part], this.want[part], ease(8, dt));
    const tail = this.flick > 0 ? Math.sin(Math.PI * this.flick / CRAY_FLICK) * 1.3 : this.pose.curl;
    poseCrayfish(this.rig, { ...this.pose, curl: tail, walk: this.gaitClock, time: this.cast.clock });
  }

  draw(amount) {
    this.rig.root.position.lerpVectors(this.lastPosition, this.position, amount);
    this.rig.root.quaternion.copy(this.facing);
  }

  get bodySpheres() {
    return [
      { center: this.ahead(0.15), radius: 0.2 * this.size },
      { center: this.ahead(-0.25), radius: 0.16 * this.size },
    ];
  }

  stirPoints() {
    if (!this.digging) return [];
    const across = new THREE.Vector3().crossVectors(this.crawler.normal, this.crawler.heading);
    this.digSpot.copy(this.ahead(0.45)).addScaledVector(across, Math.sin(this.cast.clock * 8) * 0.2 * this.size)
      .addScaledVector(this.crawler.normal, -0.1 * this.size);
    return [{ key: this.digSpot, point: this.digSpot, radius: 0.22 * this.size }];
  }

  // ---- coming and going ----
  halt() {
    this.dropFood();
    this.removeSkin();
  }

  dispose() {
    this.removeSkin();
    clearCrayfish(this.rig.root);
  }

  holdsFood(food) { return this.meal === food; }

  dropFood() {
    if (this.meal) this.things.letGo(this.meal);
    this.meal = null;
  }

  forget(entry) {
    if (this.hide?.entry === entry) this.hide = null;
  }

  // ---- what happens to it ----
  command(order) {
    this.order = order;
    this.actFor = 0;
    this.act = 'walk';
  }

  scare(from, level, what) {
    if (level <= 0.5 || this.shy > 0 || this.fighting || this.indoors) return;
    this.flickAway(from);
    this.shy = 4;
    this.say(`Flicking away from ${what}`, 'A flick of the tail shoots it backwards, out of reach.');
  }

  tapped(spot) {
    if (this.position.distanceTo(spot) < 7) this.upset = 2.5;
  }

  activity() {
    if (this.fighting) return 'fighting';
    if (this.meal) return 'eating';
    if (this.act === 'hunt') return 'hunting';
    return this.act === 'hide' && this.velocity.lengthSq() < 0.01 ? 'resting' : 'walking';
  }

  // ---- fighting ----
  canFight() { return this.health > 0.35 && this.soft <= 0; }
  fightStrength() { return this.radius * 1.2 * this.health * (1 + 0.5 * (this.claws - 1)); }
  fightStart() {
    this.dropFood();
    this.quarry = null;
    this.moulting = 0;
  }

  fightApproach(other, dt) {
    this.walkTo(other.position, 1.1, dt);
    this.want.raise = 0.7;
    this.say(`Going for ${other.name}`);
    return this.position.distanceTo(other.position) <= this.radius + other.radius + 0.5;
  }

  fightDisplay(other, dt) {
    this.turnTo(new THREE.Vector3().subVectors(other.position, this.position), dt ?? 1 / 60);
    this.want.raise = 1;
    this.want.open = 1;
    this.say(`Raising its claws at ${other.name}`, 'Wide open claws make it look as big as it can.');
  }

  fightWilling(other) { return this.soft <= 0 && this.fightStrength() > other.fightStrength() * 0.7; }

  fightAttack(other, dt, clock) {
    this.walkTo(other.position, 0.35, dt);
    this.want.raise = 0.6;
    this.want.open = 0.5 + 0.5 * Math.sin(clock * 7);
    this.pace = Math.sin(clock * 5) * 0.5;
    this.say(`Wrestling ${other.name} claw to claw`, 'They grip and push until one gives way.');
    return dt * 0.035 * Math.min(2.5, this.fightStrength() / Math.max(0.1, other.fightStrength()));
  }

  givesUp() { return this.health < 0.75; }

  fightRetreat(other, dt, clock) {
    if (this.flick <= 0) this.flickAway(other.position);
    this.say(`Flicking away from ${other.name}`, 'A flick of the tail shoots it backwards, out of reach.');
    return clock > 0.9;
  }

  escapes(hunter, dt) { return Math.random() < dt * 0.2; }
  squareUp() { this.want.raise = 1; this.want.open = 1; }
  giveWay(other) {
    if (this.flick <= 0 && this.shy <= 0) { this.flickAway(other.position); this.shy = 4; }
  }

  fightOver(outcome, other, fight) {
    this.act = 'walk';
    this.actFor = 0;
    this.rowWait = 40;
    // the loser gives up its hide, and the winner of a fight over one takes it
    if (fight?.winner && fight.winner !== this) {
      this.hide = null;
      this.goal = randomSandSpot(this.world, 2);
      this.contestWait = 60;
    } else if (fight?.winner === this && fight.prize) {
      const held = this.hide?.thing === fight.prize.thing;
      this.hide = { ...fight.prize };
      this.begin('hide');
      this.say(`${held ? 'Keeps' : 'Takes'} ${this.hide.name}`, 'The bigger crayfish wins a hide; at equal size, the one with the longer claws.');
    }
  }

  status() {
    const soft = this.soft > 0 ? ', and still soft' : '';
    return { doing: this.doing, why: this.why, pace: `it is ${hungerWord(this.hunger)}${soft}`, learnt: '' };
  }

  saveState() { return { hunger: this.hunger }; }
}

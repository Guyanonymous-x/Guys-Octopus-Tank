// The purple sea urchin: what it does and how it moves. Real speeds: it walks
// about 8 cm a minute and 15 when a hunter is near (figures for a close
// relative; V2_RESEARCH.md section 3), so nothing here is hurried up. "why"
// lines marked as a guess are the app's own.
const URCHIN_SHELL = 0.27;             // shell radius of a textbook one (5.4 cm across)
const URCHIN_WALK = 0.8 / 60;          // tank units a second
const URCHIN_FLEE = 1.5 / 60;
const URCHIN_HUNGRY_IN = 1800;         // seconds from full to starved (the app's figure)
const URCHIN_FILM_WORTH = 1.2;         // how much a square unit of thick film fills it
const URCHIN_STARVED = 0.8;            // above this it feeds although a hunter is near
const URCHIN_PECKISH = 0.2;            // less hungry than this it sits by day, and by night walks about more than it grazes
const URCHIN_UNTURNED = new THREE.Quaternion();
const DEAD_EATEN = ['crab', 'shrimp', 'fish', 'clam'];
// The planted weeds it eats as they stand (V2_RESEARCH.md 9, V2_FACTS_NEW.md 2).
const URCHIN_EATS = { plants: ['giant kelp', 'sea lettuce', 'Gracilaria (red weed)', 'gut weed'] };

const URCHIN_WHY = {
  sit: 'Purple urchins stay put much of the time, above all by day; the tube feet keep feeling the water.',
  hollow: 'Purple urchins wear a hollow in rock and stay in it.',
  home: 'By day it goes back to its hollow; it is more active at night.',
  shade: 'Its tube feet sense light, and it moves toward the dark.',
  roam: 'It walks on its tube feet and spines, about 8 cm a minute.',
  night: 'Urchins are mostly more active at night.',
  climb: 'Tube feet with suckers hold it on rock and glass.',
  graze: 'Five teeth underneath scrape the algae off and leave a bare patch.',
  weed: 'Urchins eat standing weed too, above all kelp, and crop it short.',
  meal: 'It eats dead animal matter when it finds it, and wears it down very slowly.',
  kelp: 'Algae, above all kelp, is its main food.',
  pin: 'It catches drifting weed with tube feet and spines and pins it down.',
  pass: 'The tube feet hand the piece down to the mouth underneath.',
  flee: 'It smells a hunter. A fed urchin stops eating and walks away.',
  starved: 'A starved urchin takes no notice of a hunter nearby.',
  touch: 'Spines swing toward a touch, the pincers on that side open and the tube feet pull in.',
  shadow: 'Its spines lean toward a sudden shadow and the tube feet pull in.',
  right: 'Turned over, it reaches down with the tube feet of one side, grips and rolls itself back.',
  fall: 'It cannot swim: it sinks until it lands on something.',
  shove: 'The owner of a hollow pushes an intruder out with its spines only; neither is hurt.',
  yield: 'The intruder usually backs off within a few minutes.',
  cover: 'A guess for this kind: other urchins hold bits of shell and weed on themselves, more in bright light.',
  ill: 'It needs cool water of full sea strength.',
  pricked: 'The spines are its only defence.',
};

const flatTo = (vector, normal) => vector.addScaledVector(normal, -vector.dot(normal));
const urchinTurnOf = (entry) => entry.turn ?? URCHIN_UNTURNED;
// crawl() (32_scenery.js) carries what stands on a thing along when that thing
// has moved or turned. Where the urchin has seen to that itself, or has only now
// taken hold, tell it how the thing lies, so that it is not carried twice.
function urchinHolds(crawler) {
  const entry = crawler.entry;
  if (!entry) return;
  crawler.entryAt.copy(entry.center);
  crawler.entryTurn.copy(urchinTurnOf(entry));
}
const urchinScratch = {
  one: new THREE.Vector3(), two: new THREE.Vector3(), three: new THREE.Vector3(), four: new THREE.Vector3(),
  turn: new THREE.Quaternion(), back: new THREE.Quaternion(), normal: new THREE.Vector3(),
};

// Is a spot out of the light? 1 under something solid, less among the weed.
function urchinShade(world, point) {
  const probe = urchinScratch.four;
  for (const step of [0.35, 0.8, 1.4, 2.2, 3.2]) {
    probe.copy(point).addScaledVector(SHARED.lightDirection.value, step);
    if (world.blockedBy(probe, 0.05)) return 1;
  }
  for (const plant of world.plants()) {
    if (flatGap(point, plant.center) < plant.radius && point.y < plant.center.y + plant.height) return 0.7;
  }
  return 0;
}

class UrchinCreature extends Creature {
  constructor(cast, record, at) {
    super(cast, 'urchin', record);
    const traits = record.traits;
    this.traits = traits;
    this.random = seededRandom((record.seed ?? 1) * 977 + 31 + Math.floor(Math.random() * 1000));
    this.size = URCHIN_SHELL * traits.size;          // shell radius in tank units
    this.lift = URCHIN_LIFT * this.size;
    this.radius = 1.7 * this.size;
    this.hunger = clamp(record.state?.hunger ?? 0.35, 0, 1);

    this.crawler = this.world.newCrawler(at, { lift: this.lift });
    this.frame = new THREE.Quaternion();             // which way up it is, and turned
    this.lastFrame = new THREE.Quaternion();
    this.lag = new THREE.Quaternion();               // smooths a sudden change of footing, for the eye only
    this.state = 'sit';
    this.purpose = '';
    this.goal = new THREE.Vector3();
    this.sitUntil = cast.clock + 3;
    this.walkUntil = 0;
    this.decideClock = 0;
    this.senseClock = this.random() * 0.25;
    this.coverClock = 8 + this.random() * 20;
    this.stepCount = Math.floor(this.random() * 4);
    this.stride = 0;
    this.walking = 0;                                // 0 to 1, eased, for the look
    this.alarm = null;
    this.alarmAt = new THREE.Vector3();
    this.touched = false;
    this.shadowed = false;
    this.hunter = null;
    this.meal = null;
    this.blob = null;
    this.bits = [];                                  // what it holds on top of itself
    this.rode = null;
    this.fallSpeed = new THREE.Vector3();
    this.tumbleAxis = new THREE.Vector3(1, 0, 0);
    this.righting = null;
    this.shovedAt = new WeakMap();
    this.shoved = 0;
    this.triedAt = -Infinity;
    this.note = null;

    this.look = new UrchinLook(this.scene, traits, record.seed ?? 0);
    this.feet = this.look.layout.feet.map((foot) => ({
      mode: 'wave', anchor: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(),
      clock: 0, span: 3 + this.random() * 12,
    }));
    this.tips = this.look.layout.feet.map(() => new THREE.Vector3());

    this.place(at);
    this.grounds = UrchinGrounds.of(cast);
    this.grounds.show(true);
    this.scraped = 0;                                // film it has eaten, square units
    this.leftAlone = [];                             // food it could not get to: { point, until }
    this.home = null;
    this.pit = null;
    this.loadHome(record.state?.home);
    this.settleFeet();
    this.draw(1);
  }

  // Set down gently, the right way up, on whatever is there.
  place(at) {
    const world = this.world;
    const spot = at.clone();
    world.keepIn(spot, this.lift);
    let surface = world.nearestSurface(spot);
    if (surface.gap > this.lift + 0.5) {
      spot.y = world.surfaceHeight(spot.x, spot.z) + this.lift;
      surface = world.nearestSurface(spot);
    }
    spot.addScaledVector(surface.normal, this.lift - surface.gap);
    const crawler = this.crawler;
    this.state = 'sit';
    this.purpose = '';
    this.righting = null;
    crawler.lift = this.lift;
    crawler.position.copy(spot);
    crawler.normal.copy(surface.normal);
    crawler.on = surface.on;
    crawler.entry = surface.entry;
    urchinHolds(crawler);
    flatTo(crawler.heading, crawler.normal).normalize();
    this.frame.setFromUnitVectors(AXIS_UP, surface.normal)
      .multiply(urchinScratch.turn.setFromAxisAngle(AXIS_UP, this.random() * TAU));
    this.lastFrame.copy(this.frame);
    this.position.copy(spot);
    this.lastPosition.copy(spot);
    this.noteRide();
  }

  get up() { return urchinScratch.one.set(0, 1, 0).applyQuaternion(this.frame); }
  get part() { return this.things.daylight.part.id; }
  get ill() { return this.strain > 0.5; }

  // ---------------------------------------------------------------- deciding
  think(dt) {
    this.hunger = Math.min(1, this.hunger + dt * this.traits.appetite / URCHIN_HUNGRY_IN);
    this.senseClock -= dt;
    if (this.senseClock <= 0) {
      this.senseClock += 0.25;
      this.sense();
    }
    if (this.fighting) return;                       // the fight moves it
    if (this.state === 'fall' || this.state === 'right') return;
    this.decideClock -= dt;
    if (this.decideClock > 0) return;
    this.decideClock = 0.5;
    this.decide();
  }

  say(doing, why) {
    // Something just felt is told for a few seconds over whatever else it is at.
    if (this.remarkUntil > this.cast?.clock && !this.fighting && !this.ill) [doing, why] = this.remark;
    this.doing = doing;
    this.why = why;
  }

  // A snail or a starfish against its spines: felt, and left alone.
  feelOther(food) {
    this.passedOver ??= new WeakSet();
    if (this.passedOver.has(food) || food.position.distanceTo(this.position) > food.radius + this.radius) return;
    this.passedOver.add(food);
    this.remark = [`Feels the ${food.spec.name} with its spines and tube feet and leaves it`,
      food.spec.family === 'snail' ? 'Urchins graze weed and algae and eat what lies dead; they do not hunt snails.'
        : 'Urchins graze weed and algae. A live starfish is nothing they eat, and some starfish eat urchins.'];
    this.remarkUntil = this.cast.clock + 4;
    this.say(...this.remark);
  }

  decide() {
    const clock = this.cast.clock;
    if (this.ill) {
      this.dropMeal();
      this.state = 'sit';
      this.say('Ill: its spines droop and it has stopped feeding', URCHIN_WHY.ill);
      return;
    }
    const hunter = this.hunter;
    if (hunter && this.hunger < URCHIN_STARVED) {
      if (this.state !== 'flee') this.fleeFrom(hunter);
      else if (this.position.distanceTo(this.goal) < 0.5) this.fleeFrom(hunter);
      this.say(`Walks away from ${hunter.name}`, URCHIN_WHY.flee);
      return;
    }
    if (this.state === 'flee') this.rest(20);
    if (this.state === 'feed') { this.mealWords(); return; }
    if (this.checkIntruder()) return;
    const order = this.order;
    if (order === 'rest') {
      this.state = 'sit';
      this.say('Sitting still', URCHIN_WHY.sit);
    } else if (order === 'home') this.goHome(true);
    else if (order === 'walk') this.wander(true);
    else if (order === 'climb') this.climbGlass();
    else if (order === 'graze') this.graze() || this.wander(false, 'Looking for algae', URCHIN_WHY.graze);
    else if (order === 'cover') {
      this.state = 'sit';
      this.say(this.bits.length ? 'Holding bits of shell and weed on itself' : 'Gathering bits to hold on itself', URCHIN_WHY.cover);
    } else this.roam();
    if (hunter) this.say(`Keeps feeding although ${hunter.name} is near`, URCHIN_WHY.starved);
  }

  rest(seconds) {
    this.state = 'sit';
    this.purpose = '';
    this.sitUntil = this.cast.clock + seconds * (1.5 - this.traits.activity);
  }

  // Left to itself: by night it grazes and wanders; by day it grazes when it wants
  // food, and otherwise sits in its hollow.
  roam() {
    const clock = this.cast.clock;
    const part = this.part;
    if (this.hunger > 0.35 && this.purpose !== 'food') {
      const meal = this.findMeal(4.5);               // it smells food only fairly close
      if (meal) { this.goToMeal(meal); return; }
    }
    if (this.state === 'walk' && clock < this.walkUntil) { this.walkWords(); return; }
    if (this.state === 'graze') {
      if (this.stillThere(this.blob)) return;
      this.blob = null;
      // On to the next patch, with a rest now and then; a fed one in the dark walks on.
      const fed = this.hunger < URCHIN_PECKISH;
      if ((part !== 'day' || this.hunger > 0.05) && this.random() < (fed && part !== 'day' ? 0.3 : 0.85) && this.graze(2.5)) return;
      if (fed && part === 'night') { this.wander(false, 'Out wandering in the dark', URCHIN_WHY.night); return; }
      this.rest(part === 'day' ? 60 : 20);
    }
    const hungry = this.hunger > 0.45;
    if (this.state === 'sit' && clock < this.sitUntil && !(hungry && clock > this.sitUntil - 60)) { this.sitWords(); return; }
    if ((this.hunger > URCHIN_PECKISH ? part === 'day' || hungry || this.random() < 0.75 : part !== 'day' && this.random() < 0.25) && this.graze(hungry ? 12 : 6)) return;
    const roll = this.random();
    const lazy = this.purpose === '';                // it has just been sitting: more likely to move
    if (part === 'day') {
      if (this.random() < 0.3 + this.traits.homing * 0.7 && this.goHome(false)) return;
      if (urchinShade(this.world, this.position) < 0.5 && roll < 0.6 && this.toShade()) return;
      if (lazy && roll < this.traits.activity * 0.3) this.wander(false);
      else this.rest(90 + this.random() * 150);
    } else if (part === 'night') {
      if (lazy && roll < 0.5 + this.traits.activity * 0.5) this.wander(false, 'Out wandering in the dark', URCHIN_WHY.night);
      else this.rest(10 + this.random() * 40);
    } else if (part === 'dawn' && roll < this.traits.homing && this.goHome(false)) {
      // on its way
    } else if (lazy && roll < 0.3 + this.traits.activity * 0.4) this.wander(false);
    else this.rest(30 + this.random() * 70);
    if (this.state === 'sit') this.sitWords();
  }

  sitWords() {
    const atHome = this.home && this.position.distanceTo(this.homeSpot(urchinScratch.two)) < 0.3;
    if (atHome) this.say('Sitting in its hollow', URCHIN_WHY.hollow);
    else if (this.part === 'day' && urchinShade(this.world, this.position) > 0.5) this.say('Resting in the shade', URCHIN_WHY.shade);
    else this.say('Sitting, its tube feet testing the water', URCHIN_WHY.sit);
  }

  walkWords() {
    if (this.purpose === 'graze' && this.blob?.weed) { this.say(`Making for ${this.blob.weed.name}`, URCHIN_WHY.weed); return; }
    const on = this.crawler.on === 'glass' ? 'the glass' : this.crawler.on === 'sand' ? 'the sand' : this.crawler.entry?.name ?? 'the rock';
    const words = {
      home: ['Making its way back to its hollow', URCHIN_WHY.home],
      shade: ['Creeping into the shade', URCHIN_WHY.shade],
      food: [`Creeping toward ${this.mealName(this.wanted)}`, this.wanted?.type === 'food' && this.wanted.item.kind !== 'kelp' && !this.wanted.item.spec.urchinGreens ? URCHIN_WHY.meal : URCHIN_WHY.kelp],
      graze: ['Making for a film of algae', URCHIN_WHY.graze],
      glass: ['Climbing the glass', URCHIN_WHY.climb],
    }[this.purpose] ?? [`Walking over ${on}`, this.part === 'night' ? URCHIN_WHY.night : URCHIN_WHY.roam];
    this.say(words[0], words[1]);
  }

  // Off to a spot, at its own speed. It is given the time it needs and no more.
  setWalk(goal, purpose) {
    this.state = 'walk';
    this.purpose = purpose;
    this.goal.copy(goal);
    this.walkUntil = this.cast.clock + this.position.distanceTo(goal) / URCHIN_WALK * 1.6 + 60;
    this.best = Infinity;
    this.stuck = 0;
    (this.progressAt ??= new THREE.Vector3()).copy(this.position);   // where it last got nearer
  }

  // Straight away from the nearest stone, to get out of the corner it is wedged in.
  backAway() {
    let nearest = null;
    let gap = Infinity;
    for (const rock of this.world.rocks) {
      const far = flatGap(this.position, rock.center) - Math.max(rock.radii.x, rock.radii.z);
      if (far < gap) { gap = far; nearest = rock; }
    }
    if (!nearest) { this.rest(20); return; }
    const away = urchinScratch.three.subVectors(this.position, nearest.center).setY(0);
    if (away.lengthSq() < 1e-4) away.set(0, 0, 1);
    away.setLength(2.5).add(this.position);
    this.blob = null;
    this.setWalk(this.onSurface(away.x, away.z), '');
    this.walkWords();
  }

  onSurface(x, z) {
    const spot = new THREE.Vector3(x, 0, z);
    this.world.keepIn(spot, this.radius);
    spot.y = this.world.surfaceHeight(spot.x, spot.z) + this.lift;
    return spot;
  }

  wander(always, words = null, why = null) {
    if (this.state === 'walk' && this.cast.clock < this.walkUntil) { this.walkWords(); return true; }
    if (this.state === 'sit' && !always && this.cast.clock < this.sitUntil) { this.sitWords(); return true; }
    const byDay = this.part === 'day';
    if (!always && this.random() < 0.12) { this.climbGlass(); return true; }
    let best = null;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < (byDay ? 5 : 1); attempt++) {
      const angle = this.random() * TAU;
      const reach = 0.8 + this.random() * 2.2;
      const spot = this.onSurface(this.position.x + Math.sin(angle) * reach, this.position.z + Math.cos(angle) * reach);
      const score = (byDay ? urchinShade(this.world, spot) * 2 : 0) + this.random();
      if (score > bestScore) { best = spot; bestScore = score; }
    }
    this.setWalk(best, '');
    if (words) this.say(words, why);
    else this.walkWords();
    return true;
  }

  climbGlass() {
    if (this.state === 'walk' && this.purpose === 'glass' && this.cast.clock < this.walkUntil) { this.walkWords(); return; }
    const onGlass = this.crawler.on === 'glass';
    if (onGlass && this.order === 'climb' && this.state === 'sit' && this.cast.clock < this.sitUntil) {
      this.say('Holding to the glass', URCHIN_WHY.climb);
      return;
    }
    if (onGlass && this.position.y > 2) {
      if (this.order !== 'climb') { this.wander(true); return; }
      this.rest(60);
    }
    const halfWidth = TANK.width / 2 - this.lift;
    const halfDepth = TANK.depth / 2 - this.lift;
    const { x, z } = this.position;
    const walls = [[halfWidth - x, halfWidth, z], [halfWidth + x, -halfWidth, z], [halfDepth - z, x, halfDepth], [halfDepth + z, x, -halfDepth]];
    const nearest = walls.reduce((best, wall) => (wall[0] < best[0] ? wall : best));
    const along = (this.random() - 0.5) * 1.5;
    const goal = new THREE.Vector3(nearest[1], 2 + this.random() * 3, nearest[2]);
    if (Math.abs(goal.x) < halfWidth - 0.01) goal.x = clamp(goal.x + along, -halfWidth + 0.5, halfWidth - 0.5);
    else goal.z = clamp(goal.z + along, -halfDepth + 0.5, halfDepth - 0.5);
    this.setWalk(goal, 'glass');
    this.walkWords();
  }

  toShade() {
    for (let attempt = 0; attempt < 14; attempt++) {
      const angle = this.random() * TAU;
      const reach = 0.5 + this.random() * 3;
      const spot = this.onSurface(this.position.x + Math.sin(angle) * reach, this.position.z + Math.cos(angle) * reach);
      if (urchinShade(this.world, spot) > 0.5) { this.setWalk(spot, 'shade'); this.walkWords(); return true; }
    }
    return false;
  }

  // ---- the algae film (39a_algae.js) and the weeds it eats as they stand ----
  graze(range = 9) {
    if (this.state === 'graze' && this.stillThere(this.blob)) return true;
    if (this.state === 'walk' && this.purpose === 'graze' && this.cast.clock < this.walkUntil) { this.walkWords(); return true; }
    const found = this.findGreens(range);
    if (!found) return false;
    this.blob = found;
    this.setWalk(this.grazeSpot(found), 'graze');
    this.walkWords();
    return true;
  }

  // Something to scrape: a weed it eats near by, or else the thickest film.
  findGreens(range) {
    this.leftAlone = this.leftAlone.filter((spot) => spot.until > this.cast.clock);
    const given = (point) => this.leftAlone.some((spot) => spot.point.distanceTo(point) < this.lift + this.size * 1.6);
    const near = plantToEat(this.position, URCHIN_EATS, range * 0.6);
    const weed = near && !given(near.center) ? near : null;
    if (weed && (this.random() < 0.6 || flatGap(this.position, weed.center) < 1.5)) return { weed, point: weed.center };
    const accept = (point, normal, on, entry) => (on !== 'glass' || point.y < 6) && !given(point)
      && !this.world.blockedBy(urchinScratch.three.copy(point).addScaledVector(normal, this.lift), this.lift * 0.5, entry);
    // What is close by comes first: it is a very slow walker.
    const look = (reach) => this.world.algae?.richest(this.position, { range: reach, least: 0.25, accept });
    const film = look(Math.min(2.5, range)) ?? look(range);
    if (film) return { point: film.point.clone(), normal: film.normal.clone() };
    return weed ? { weed, point: weed.center } : null;
  }

  // Where it stands to get at it.
  grazeSpot(found) {
    return found.weed ? this.onSurface(found.point.x, found.point.z)
      : found.point.clone().addScaledVector(found.normal, this.lift);
  }

  // Is there still something where it was after?
  stillThere(found) {
    if (!found) return false;
    if (found.weed) return this.world.plants().includes(found.weed) && !found.weed.plant.loose
      && (found.weed.plant.bitten ?? 0) < PLANT_MOST_EATEN - 0.05;
    return (this.world.algae?.at(found.point) ?? 0) > 0.12;
  }

  grazing(dt) {
    const found = this.blob;
    if (!this.stillThere(found)) return;
    if (found.weed) {
      if (!atPlant(this.position, found.weed, this.size)) { this.setWalk(this.grazeSpot(found), 'graze'); return; }
      nibblePlant(found.weed, dt * 0.0025);
      this.hunger = Math.max(0, this.hunger - dt * 0.004);
      return;
    }
    if (found.point.distanceTo(this.position) > this.lift + this.size * 1.6) { this.setWalk(this.grazeSpot(found), 'graze'); return; }
    // Slowly, a patch about as wide as itself.
    const taken = this.world.algae.graze(found.point, this.size * 1.2, dt / 90, 0.3);
    this.scraped += taken;
    this.hunger = Math.max(0, this.hunger - taken * URCHIN_FILM_WORTH);
  }

  // ---- food that can be picked up: dead animals, kelp, leftovers, drifting weed ----
  edible(food) { return food.kind === 'kelp' || !!food.spec.urchinGreens || (!food.alive && DEAD_EATEN.includes(food.kind)); }

  findMeal(range) {
    let best = null;
    let bestDistance = range;
    const offer = (type, item, position) => {
      const distance = position.distanceTo(this.position);
      if (distance < bestDistance) { best = { type, item }; bestDistance = distance; }
    };
    const food = this.things.tempting(this.position, (piece) => this.edible(piece), this);
    if (food) offer('food', food, food.position);
    for (const scrap of this.things.scraps) if (scrap.resting && !(scrap.urchinBy && scrap.urchinBy !== this)) offer('scrap', scrap, scrap.position);
    for (const bit of this.grounds.drift) if (bit.resting && !bit.held) offer('drift', bit, bit.position);
    return best;
  }

  mealThere(meal) {
    if (!meal) return false;
    if (meal.type === 'food') return meal.item.present && !meal.item.boxed && !meal.item.dragged && this.edible(meal.item)
      && (!meal.item.held || meal.item.holder === this);
    if (meal.type === 'scrap') return this.things.scraps.includes(meal.item);
    return this.grounds.drift.includes(meal.item) && (!meal.item.held || meal.item.held === this);
  }

  mealName(meal) {
    if (!meal) return 'something to eat';
    if (meal.type === 'drift') return 'a scrap of weed';
    if (meal.type === 'scrap') return 'some leftovers';
    if (meal.item.spec.urchinGreens) return `the ${meal.item.spec.name}`;
    return meal.item.kind === 'kelp' ? 'the kelp' : `the dead ${meal.item.spec.name}`;
  }

  goToMeal(meal) {
    this.wanted = meal;
    const at = meal.item.position;
    this.setWalk(this.onSurface(at.x, at.z), 'food');
    this.walkWords();
  }

  // Takes hold. `stage`: 'pin' for a drifting piece, 'eat' for one lying there.
  beginMeal(meal, stage) {
    if (meal.type === 'food' && !this.things.claim(meal.item, this)) return false;
    if (meal.type === 'drift') meal.item.held = this;
    if (meal.type === 'scrap') { meal.item.urchinBy = this; meal.item.resting = true; }
    const item = meal.item;
    const local = item.position.clone().sub(this.position).applyQuaternion(this.frame.clone().invert()).normalize();
    this.meal = {
      ...meal, stage, clock: 0, spot: item.position.clone(), local, drifted: stage === 'pin',
      group: meal.type === 'food' ? item.group : meal.type === 'scrap' ? item.part : item.mesh,
    };
    this.meal.whole = (item.urchinWhole ??= this.meal.group.scale.clone());
    item.urchinWorn ??= 0;
    this.state = 'feed';
    this.purpose = '';
    this.wanted = null;
    this.mealWords();
    return true;
  }

  mealWords() {
    const meal = this.meal;
    if (!meal) return;
    const name = this.mealName(meal);
    if (meal.stage === 'pin') this.say(`Pinning ${name} as it drifts past`, URCHIN_WHY.pin);
    else if (meal.stage === 'pass') this.say(`Passing ${name} down to its mouth`, URCHIN_WHY.pass);
    else {
      const green = meal.type === 'drift' || (meal.type === 'food' && (meal.item.kind === 'kelp' || meal.item.spec.urchinGreens));
      this.say(green ? `Eating ${name}` : `Wearing down ${name}`, green ? URCHIN_WHY.kelp : URCHIN_WHY.meal);
    }
  }

  dropMeal() {
    const meal = this.meal;
    this.meal = null;
    if (this.state === 'feed') this.rest(5);
    if (!meal) return;
    if (meal.type === 'food' && meal.item.present) this.things.letGo(meal.item);
    if (meal.type === 'drift') meal.item.held = null;
    if (meal.type === 'scrap') { meal.item.urchinBy = null; meal.item.resting = false; }
  }

  // A drifting piece within reach of the upper tube feet is caught.
  catchDrift() {
    if (this.meal || this.ill || this.hunger < 0.25 || this.fighting || this.state === 'fall' || this.state === 'right') return;
    if (['walk', 'climb', 'home'].includes(this.order) || this.state === 'flee') return; // sent somewhere else
    const reach = this.size * 2.1;
    for (const bit of this.grounds.drift) {
      if (bit.held || bit.resting || bit.position.distanceTo(this.position) > reach) continue;
      this.beginMeal({ type: 'drift', item: bit }, 'pin');
      return;
    }
    for (const food of this.things.food) {
      if (food.held || food.boxed || food.dragged || !this.edible(food) || food.position.distanceTo(this.position) > reach) continue;
      if (food.position.y < this.world.surfaceHeight(food.position.x, food.position.z) + 0.6) continue; // lying, not drifting
      this.beginMeal({ type: 'food', item: food }, 'pin');
      return;
    }
  }

  feedStep(dt) {
    const meal = this.meal;
    if (!meal) return;
    if (!this.mealThere(meal) || (meal.type === 'food' && !meal.item.held)) { this.meal = null; this.rest(5); return; }
    const item = meal.item;
    meal.clock += dt;
    const local = urchinScratch.two;
    const worldAt = (vector, radius) => vector.multiplyScalar(radius * this.size).applyQuaternion(this.frame).add(this.position);
    if (meal.stage === 'pin') {
      item.position.copy(worldAt(local.copy(meal.local), 1.35));
      if (meal.clock > 75) { meal.stage = 'pass'; meal.clock = 0; this.mealWords(); }
    } else if (meal.stage === 'pass') {
      // Down the side and under, handed from foot to foot.
      const share = smooth(0, 60, meal.clock);
      const under = urchinScratch.three.set(meal.local.x * 0.35, -0.9, meal.local.z * 0.35).normalize();
      local.copy(meal.local).lerp(under, share).normalize();
      item.position.copy(worldAt(local, lerp(1.35, 0.68, share)));
      if (meal.clock > 60) { meal.stage = 'eat'; meal.clock = 0; this.mealWords(); }
    } else {
      if (meal.drifted) item.position.copy(worldAt(local.set(meal.local.x * 0.25, -0.62, meal.local.z * 0.25), 1));
      else item.position.copy(meal.spot);
      const food = meal.type === 'food';
      const seconds = food ? 150 + item.spec.meal * 500 : meal.type === 'drift' ? 160 : 180;
      const worth = food ? item.spec.meal : meal.type === 'drift' ? 0.16 : 0.08;
      item.urchinWorn = Math.min(1, item.urchinWorn + dt / seconds);
      this.hunger = Math.max(0, this.hunger - worth * dt / seconds);
      meal.group.scale.copy(meal.whole).multiplyScalar(1 - 0.75 * item.urchinWorn);
      if (item.urchinWorn >= 1) {
        this.meal = null;
        if (food) item.dispose();
        else if (meal.type === 'scrap') this.things.removeScrap(item);
        else this.grounds.removeDrift(item);
        this.rest(40);
      }
    }
  }

  // ---- a hunter near ----
  fleeFrom(hunter) {
    this.dropMeal();
    const away = new THREE.Vector3().subVectors(this.position, hunter.position).setY(0);
    if (away.lengthSq() < 0.01) away.set(1, 0, 0);
    away.normalize();
    let spot = this.onSurface(this.position.x + away.x * 3, this.position.z + away.z * 3);
    // Cornered against the glass, it goes along it.
    if (spot.distanceTo(this.position) < 1.2) {
      const side = new THREE.Vector3(-away.z, 0, away.x);
      if (side.dot(this.position) > 0) side.negate();
      spot = this.onSurface(this.position.x + side.x * 3, this.position.z + side.z * 3);
    }
    this.setWalk(spot, 'away');
    this.state = 'flee';
  }

  // ---- its hollow ----
  homeSpot(target = new THREE.Vector3()) {
    const home = this.home;
    target.copy(home.local);
    const normal = urchinScratch.normal.copy(home.normal);
    if (home.entry) {
      if (home.entry.turn) { target.applyQuaternion(home.entry.turn); normal.applyQuaternion(home.entry.turn); }
      target.add(home.entry.center);
    }
    return target.addScaledVector(normal, this.lift);
  }

  makeHome(entry, point, normal, wear = 0) {
    const local = point.clone();
    const facing = normal.clone();
    if (entry) {
      local.sub(entry.center);
      if (entry.turn) {
        const inverse = entry.turn.clone().invert();
        local.applyQuaternion(inverse);
        facing.applyQuaternion(inverse);
      }
    }
    this.home = { entry, local, normal: facing, wear };
  }

  // The shaded foot of a rock nearby, not already another's.
  chooseHome() {
    const world = this.world;
    const taken = this.cast.ofKind('urchin').filter((other) => other !== this && other.home).map((other) => other.homeSpot(new THREE.Vector3()));
    const light = SHARED.lightDirection.value;
    const away = Math.atan2(-light.x, -light.z);
    let best = null;
    let bestScore = -Infinity;
    const normal = new THREE.Vector3();
    for (const entry of world.solids()) {
      if (entry.thing || entry.center.distanceTo(this.position) > 9) continue;
      for (let attempt = 0; attempt < 7; attempt++) {
        const angle = away + (this.random() - 0.5) * 3.4;
        const toward = new THREE.Vector3(Math.sin(angle), -0.1 + this.random() * 0.4, Math.cos(angle)).normalize().multiply(entry.radii);
        const point = entry.center.clone().add(toward);
        for (let round = 0; round < 4; round++) point.addScaledVector(normal, -world.gapTo(entry, point, normal));
        point.y = Math.max(point.y, world.floorHeight(point.x, point.z) + 0.06);
        const spot = point.clone().addScaledVector(normal, this.lift);
        if (!world.inTank(spot, this.radius) || world.blockedBy(spot, this.lift * 0.5, entry) || normal.y < -0.2) continue;
        let score = urchinShade(world, spot) * 2 - spot.distanceTo(this.position) * 0.4 + this.random() * 0.5;
        if (taken.some((other) => other.distanceTo(spot) < 1.6)) score -= 6;
        if (score > bestScore) { best = { entry, point, normal: normal.clone() }; bestScore = score; }
      }
    }
    if (best) this.makeHome(best.entry, best.point, best.normal);
    else {
      const surface = world.nearestSurface(this.position, { glass: false });
      this.makeHome(surface.entry, this.position.clone().addScaledVector(surface.normal, -surface.gap), surface.normal);
    }
  }

  loadHome(saved) {
    if (!saved || !Array.isArray(saved.at) || !saved.at.every(Number.isFinite)) return;
    const spot = new THREE.Vector3().fromArray(saved.at);
    this.world.keepIn(spot, 0.05);
    const surface = this.world.nearestSurface(spot, { glass: false });
    this.makeHome(surface.entry, spot.addScaledVector(surface.normal, -surface.gap), surface.normal, clamp(saved.wear ?? 0, 0, 1));
  }

  goHome(ordered) {
    if (this.home?.entry && !this.world.rocks.includes(this.home.entry)) this.home = null; // the rock was taken out
    if (!this.home) this.chooseHome();
    const spot = this.homeSpot(new THREE.Vector3());
    if (this.position.distanceTo(spot) < 0.22) {
      if (ordered) { this.state = 'sit'; this.say('Sitting in its hollow', URCHIN_WHY.hollow); return true; }
      return false;
    }
    if (this.state === 'walk' && this.purpose === 'home' && this.cast.clock < this.walkUntil) { this.goal.copy(spot); this.walkWords(); return true; }
    this.setWalk(spot, 'home');
    this.walkWords();
    return true;
  }

  // The owner of a hollow goes out against an urchin that comes into it.
  checkIntruder() {
    if (!this.home || (this.order !== 'roam' && this.order !== 'home')) return false;
    const spot = this.homeSpot(urchinScratch.three);
    if (this.position.distanceTo(spot) > 1.3) return false;
    const clock = this.cast.clock;
    const intruder = this.cast.ofKind('urchin').find((other) => other !== this && !other.fighting && other.state !== 'fall'
      && other.state !== 'right' && other.position.distanceTo(spot) < 0.95 && other.position.distanceTo(this.position) < 1.9
      && clock - (this.shovedAt.get(other) ?? -Infinity) > 240);
    if (!intruder) return false;
    return !!this.cast.startFight(this, intruder, { approach: 200, display: 1, clash: 240, part: 150 });
  }

  // ---------------------------------------------------------------- senses
  startle(toward, kind, strength) {
    const clock = this.cast.clock;
    if (!this.alarm || clock > this.alarm.until - 2) this.alarm = { start: clock, strength: 0 };
    this.alarmAt.copy(toward).normalize();
    this.alarm.kind = kind;
    this.alarm.strength = Math.max(strength, this.alarm.strength);
    this.alarm.until = clock + 5 + 9 * (1 - this.traits.boldness);
  }

  alarmNow() {
    const alarm = this.alarm;
    if (!alarm) return 0;
    const clock = this.cast.clock;
    if (clock >= alarm.until) { this.alarm = null; return 0; }
    return alarm.strength * smooth(alarm.start, alarm.start + 0.8, clock) * (1 - smooth(alarm.until - 2, alarm.until, clock));
  }

  sense() {
    const light = SHARED.lightDirection.value;
    const night = this.part === 'night';
    let touch = null;
    let shadow = false;
    this.hunter = null;
    let hunterDistance = 7;
    const offset = urchinScratch.two;
    const feel = (center, radius) => {
      offset.subVectors(center, this.position);
      const distance = offset.length();
      if (distance < radius + this.radius * 0.8 && !touch) touch = offset.clone();
      const along = offset.dot(light);
      if (!night && along > this.size && offset.addScaledVector(light, -along).length() < radius * 0.8 + this.size) shadow = true;
    };
    for (const other of this.cast.members) {
      if (other === this) continue;
      const distance = other.position.distanceTo(this.position);
      if (distance < 9) for (const sphere of other.bodySpheres) feel(sphere.center, sphere.radius);
      if (distance < hunterDistance && regardOf(this, other.kind, other) === 'threat') {
        this.hunter = other;
        hunterDistance = distance;
      }
      // Now and then a hungry octopus tries one, and gets pricked.
      if (other.kind === 'octopus' && distance < 2.6 && !this.fighting && !other.fighting && this.state !== 'fall'
        && this.cast.clock - this.triedAt > 900 && (other.body?.hunger ?? 0) > 0.75 && Math.random() < 0.25 / 600) {
        if (this.cast.startFight(other, this, { approach: 10, display: 1.5, clash: 3, part: 3 })) this.triedAt = this.cast.clock;
      }
    }
    for (const model of this.things.models) {
      const thing = model.entry;
      const moving = model.falling || model.dragged || model.carried || model.velocity.lengthSq() > 0.09;
      if (!moving || thing === this.crawler.entry) continue;
      const radius = Math.max(thing.radii.x, thing.radii.z);
      if (thing.center.distanceTo(this.position) > 9 + radius) continue;
      feel(thing.center, radius);
      // A heavy thing coming down on it knocks it over.
      if (model.falling && model.buoyancy === 'sink' && this.state !== 'fall' && radius > this.size * 1.5
        && flatGap(thing.center, this.position) < radius * 0.9 && Math.abs(thing.center.y - this.position.y) < thing.radii.y + this.radius) {
        this.knockOver(thing.center, radius);
      }
    }
    for (const food of this.things.food) {
      if (food.alive && !food.held && food.position.distanceTo(this.position) < food.radius + this.radius * 0.7) feel(food.position, food.radius);
      if ((food.spec.family === 'snail' || food.kind === 'starfish') && !food.held && !food.boxed) this.feelOther(food);
    }
    if (touch && !this.touched) this.startle(touch, 'touch', 1);
    else if (shadow && !this.shadowed && !touch) this.startle(light, 'shadow', 0.75);
    this.touched = !!touch;
    this.shadowed = shadow;
  }

  knockOver(from, radius) {
    const out = new THREE.Vector3().subVectors(this.position, from).setY(0);
    if (out.lengthSq() < 0.01) out.set(1, 0, 0);
    out.normalize();
    this.position.addScaledVector(out, radius + this.radius - flatGap(from, this.position) * 0.9);
    this.world.keepIn(this.position, this.lift);
    this.crawler.position.copy(this.position);
    const axis = new THREE.Vector3().crossVectors(AXIS_UP, out).normalize();
    this.frame.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, 2.2 + this.random()));
    this.startFall(out.multiplyScalar(0.6), 0);
    this.startle(new THREE.Vector3().subVectors(from, this.position), 'touch', 1);
  }

  // ---------------------------------------------------------------- moving
  noteRide() {
    const entry = this.crawler.entry;
    if (!entry) { this.rode = null; return; }
    this.rode ??= { entry: null, center: new THREE.Vector3(), turn: new THREE.Quaternion() };
    this.rode.entry = entry;
    this.rode.center.copy(entry.center);
    this.rode.turn.copy(urchinTurnOf(entry));
  }

  // Whatever it holds on to may have moved, turned or tipped: it goes with it.
  // Returns true while it can only cling (the thing is being carried or dragged).
  ride(dt) {
    const entry = this.crawler.entry;
    if (!entry) return false;
    if (!this.world.rocks.includes(entry)) { this.crawler.entry = null; this.rode = null; return false; }
    if (this.rode?.entry !== entry) { this.noteRide(); return false; }
    const turn = urchinScratch.turn.copy(urchinTurnOf(entry)).multiply(urchinScratch.back.copy(this.rode.turn).invert());
    const carry = (point) => point.sub(this.rode.center).applyQuaternion(turn).add(entry.center);
    const moved = carry(urchinScratch.two.copy(this.crawler.position));
    const jump = moved.distanceTo(this.crawler.position);
    if (jump / dt > 2.5) {                           // wrenched too fast to hold on
      const push = moved.sub(this.crawler.position).multiplyScalar(0.2 / dt).clampLength(0, 1.5);
      this.startFall(push.clone(), 1.5);
      return false;
    }
    if (jump > 1e-7 || Math.abs(turn.w) < 0.9999999) {
      this.crawler.position.copy(moved);
      this.crawler.normal.applyQuaternion(turn);
      this.crawler.heading.applyQuaternion(turn);
      this.frame.premultiply(turn);
      for (const foot of this.feet) { carry(foot.anchor); carry(foot.from); carry(foot.to); }
      if (this.meal && !this.meal.drifted) carry(this.meal.spot);
      if (this.righting) { this.righting.start.premultiply(turn); this.righting.axis.applyQuaternion(turn); }
    }
    urchinHolds(this.crawler);                       // so that crawl() does not carry it twice
    this.noteRide();
    return !!(entry.thing?.carried || entry.thing?.dragged);
  }

  startFall(push, tumble) {
    this.dropMeal();
    this.state = 'fall';
    this.purpose = '';
    this.righting = null;
    this.crawler.lift = this.lift;
    this.crawler.entry = null;
    this.crawler.on = 'water';
    this.rode = null;
    this.blob = null;
    this.leftAlone = [];                             // from somewhere new it may get there
    this.fallSpeed.copy(push);
    this.fallFrom = this.position.y;
    this.tumble = tumble;
    this.tumbleAxis.set(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).normalize();
    this.say('Sinking', URCHIN_WHY.fall);
  }

  fallStep(dt) {
    const speed = this.fallSpeed;
    speed.y = Math.max(-1.3, speed.y - 4 * dt);
    speed.x *= Math.exp(-1.5 * dt);
    speed.z *= Math.exp(-1.5 * dt);
    const position = this.crawler.position;
    position.addScaledVector(speed, dt);
    this.world.keepIn(position, this.lift * 0.6);
    this.frame.premultiply(urchinScratch.turn.setFromAxisAngle(this.tumbleAxis, this.tumble * dt));
    const surface = this.world.nearestSurface(position, { glass: false });
    if (surface.gap > this.lift || speed.y > 0) return;
    position.addScaledVector(surface.normal, this.lift - surface.gap);
    const crawler = this.crawler;
    crawler.on = surface.on;
    crawler.entry = surface.entry;
    crawler.normal.copy(surface.normal);
    urchinHolds(crawler);
    flatTo(crawler.heading, crawler.normal);
    if (crawler.heading.lengthSq() < 1e-4) flatTo(crawler.heading.set(1, 0, 0), crawler.normal);
    crawler.heading.normalize();
    // A long fall may land it any way up.
    if (this.fallFrom - position.y > 1.2 && this.random() < 0.5) {
      const up = this.up;
      const flip = new THREE.Vector3().copy(surface.normal).negate();
      this.frame.premultiply(urchinScratch.turn.setFromUnitVectors(up, flip));
    }
    this.state = 'sit';
    this.sitUntil = this.cast.clock + 8;
    this.decideClock = 0;
    this.settleFeet();
  }

  startRight() {
    this.dropMeal();
    this.dropBits();
    const up = this.up.clone();
    const normal = this.crawler.normal;
    const angle = this.random() * TAU;
    const side = flatTo(new THREE.Vector3(Math.sin(angle), 0.01, Math.cos(angle)), normal).normalize();
    let axis = new THREE.Vector3().crossVectors(up, normal);
    if (axis.lengthSq() < 0.05) axis = new THREE.Vector3().crossVectors(up, side);
    axis.normalize();
    // Roll toward the side whose feet grip.
    side.crossVectors(axis, up);
    flatTo(side, normal).normalize();
    this.state = 'right';
    this.righting = {
      clock: 0, time: (140 + this.random() * 180) / this.traits.righting, side, axis,
      angle: up.angleTo(normal), start: this.frame.clone(), rolled: 0,
    };
    this.crawler.lift = this.size * 0.82;            // on its back it rests on the top spines
    this.crawler.heading.copy(side);
    this.say('Turned over: reaching down with its tube feet', URCHIN_WHY.right);
  }

  rightStep(dt) {
    const right = this.righting;
    right.clock += dt;
    const share = right.clock / right.time;
    const roll = smooth(0.4, 1, share);
    this.frame.copy(urchinScratch.turn.setFromAxisAngle(right.axis, right.angle * roll)).multiply(right.start);
    this.crawler.lift = lerp(this.size * 0.82, this.lift, roll) + Math.sin(Math.PI * roll) * this.size * 0.55;
    this.crawler.heading.copy(right.side);
    const before = urchinScratch.four.copy(this.crawler.normal);
    this.world.crawl(this.crawler, (roll - right.rolled) * this.size * 1.8, dt);
    right.rolled = roll;
    // It can roll onto a sharp change of ground (the foot of a stone). It goes with the ground,
    // as when walking: left behind, it took itself for still turned over and began again.
    if (before.distanceToSquared(this.crawler.normal) > 1e-10) {
      const turn = urchinScratch.turn.setFromUnitVectors(before, this.crawler.normal);
      this.frame.premultiply(turn);
      right.start.premultiply(turn);
      right.axis.applyQuaternion(turn);
      right.side.applyQuaternion(turn);
      if (before.dot(this.crawler.normal) < 0.96) this.lag.multiply(turn.invert()); // shown swinging round, not snapping
    }
    if (share > 0.4) this.say('Rolling itself back the right way up', URCHIN_WHY.right);
    if (share < 1) return;
    this.righting = null;
    this.crawler.lift = this.lift;
    this.rest(30);
    this.decideClock = 0;
  }

  // Something lying there: it creeps right over it, to bring its mouth down on it,
  // and stands a little higher while the thing is still big.
  overMeal(dt) {
    const meal = this.state === 'feed' && this.meal && this.meal.stage === 'eat' && !this.meal.drifted ? this.meal : null;
    let lift = this.lift;
    let creeping = false;
    if (meal) {
      this.goal.copy(meal.spot).addScaledVector(this.crawler.normal, this.lift);
      const away = flatTo(urchinScratch.two.subVectors(meal.spot, this.position), this.crawler.normal).length();
      creeping = away > this.size * 0.4;
      const bulk = meal.type === 'food' ? meal.item.radius : 0.14;
      lift += Math.min(this.size * 0.55, bulk * 0.6) * (1 - 0.7 * (meal.item.urchinWorn ?? 0)) * clamp(1.8 - away / this.size, 0, 1);
    }
    if (this.state !== 'right') this.crawler.lift += (lift - this.crawler.lift) * ease(1.2, dt);
    return creeping;
  }

  walkStep(dt) {
    const crawler = this.crawler;
    const fighting = !!this.fighting;
    const creeping = this.overMeal(dt);
    const moving = creeping || this.state === 'walk' || this.state === 'flee' || this.state === 'shove' || this.state === 'retreat';
    let speed = 0;
    if (moving) {
      speed = (this.state === 'flee' ? URCHIN_FLEE : URCHIN_WALK) * this.traits.pace * this.speedShare;
      if (this.ill) speed *= 0.3;
      // It stops short for a moment when something touches it.
      if (this.alarm && !fighting && !creeping && this.state !== 'flee' && this.cast.clock - this.alarm.start < 4) speed = 0;
      if (this.state === 'shove' && this.position.distanceTo(this.goal) < this.radius + 0.42) speed = 0;
      const toward = urchinScratch.two.subVectors(this.goal, this.position);
      const distance = toward.length();
      if (distance < 0.08) speed = 0;
      else {
        toward.divideScalar(distance);
        const into = toward.dot(crawler.normal);
        flatTo(toward, crawler.normal);
        // Something in the way: up and over it.
        if (into < -0.3) toward.addScaledVector(flatTo(urchinScratch.three.copy(AXIS_UP), crawler.normal), -into * 1.4);
        if (toward.lengthSq() > 1e-4) crawler.heading.lerp(toward.normalize(), ease(0.8, dt)).normalize();
      }
      speed = Math.min(speed, distance / dt);
    }
    const before = urchinScratch.four.copy(crawler.normal);
    const on = this.world.crawl(crawler, speed * dt, dt);
    if (on === 'water') { this.startFall(urchinScratch.two.set(0, -0.2, 0), 0.8); return 0; }
    // As the ground turns under it, so does it: feet hold it flat to what it is on.
    if (before.distanceToSquared(crawler.normal) > 1e-10) {
      const turn = urchinScratch.turn.setFromUnitVectors(before, crawler.normal);
      this.frame.premultiply(turn);
      if (before.dot(crawler.normal) < 0.96) this.lag.multiply(turn.invert()); // a corner: shown swinging round, not snapping
    }
    this.stride += speed * dt / (this.size * 0.3) * Math.PI;
    if (moving && !fighting && !creeping) this.arrive(dt);
    return speed;
  }

  arrive(dt) {
    const distance = this.position.distanceTo(this.goal);
    if (distance < this.best - 0.05) { this.best = distance; this.stuck = 0; this.progressAt?.copy(this.position); } else this.stuck += dt;
    if (this.state === 'flee') return;
    const purpose = this.purpose;
    if (purpose === 'food') {
      const meal = this.wanted;
      if (!this.mealThere(meal)) { this.wanted = null; this.rest(3); return; }
      const at = meal.item.position;
      const reach = this.size * 0.9 + (meal.type === 'food' ? meal.item.radius * 0.3 : 0.05);
      if (at.distanceTo(this.position) < reach + this.lift && this.beginMeal(meal, 'eat')) return;
      this.goal.copy(this.onSurface(at.x, at.z));
    }
    if (purpose === 'graze') {
      const found = this.blob;
      if (!this.stillThere(found)) { this.rest(3); return; }
      if (distance < this.size * 0.9 + 0.05 || (this.stuck > 25 && distance < this.lift + this.size * 1.6)) {
        this.state = 'graze';
        this.purpose = '';
        if (found.weed) this.say(`Eating ${found.weed.name}`, URCHIN_WHY.weed);
        else this.say('Grazing: scraping a bare patch', URCHIN_WHY.graze);
        return;
      }
    }
    if (distance < 0.14 || this.stuck > 150 || this.cast.clock > this.walkUntil) {
      // Food it could not get to is left for a quarter of an hour, or it would
      // set out for the same patch again and again and starve beside it.
      if (purpose === 'graze' && distance >= 0.14 && this.blob) {
        this.leftAlone.push({ point: this.blob.point.clone(), until: this.cast.clock + 900 });
        // Hardly moved while it got nowhere: it is wedged at the foot of a stone.
        if (this.stuck > 60 && this.progressAt && this.position.distanceTo(this.progressAt) < 0.6) { this.backAway(); return; }
      }
      this.rest(purpose === 'glass' || purpose === 'home' ? 90 : 20 + this.random() * 40);
    }
  }

  // ---------------------------------------------------------------- the tube feet
  settleFeet() {
    this.feetStep(100, true);
  }

  // Which feet stand, which are on their way to a new hold, which wave. A
  // standing foot stays put while the body creeps over it, then steps on.
  feetStep(dt, snap = false) {
    const { feet } = this.look.layout;
    const normal = this.crawler.normal;
    const lift = this.crawler.lift;
    const size = this.size;
    const falling = this.state === 'fall';
    const heading = this.crawler.heading;
    const walking = this.walking;
    const right = this.righting;
    const alarm = this.alarmNow();
    const base = urchinScratch.one;
    const dir = urchinScratch.two;
    const ideal = urchinScratch.three;
    for (let index = 0; index < feet.length; index++) {
      const foot = feet[index];
      const state = this.feet[index];
      base.copy(foot.base).multiplyScalar(size).applyQuaternion(this.frame).add(this.position);
      dir.copy(foot.dir).applyQuaternion(this.frame);
      const height = ideal.subVectors(base, this.position).dot(normal) + lift;
      let lean = dir.dot(normal);
      let canStand = !falling && height < size * 1.05 && lean < 0.42;
      let reach = size * 0.55;
      // Righting: the feet of one side stretch far down and out and take hold.
      if (right && right.clock > 8) {
        const onSide = urchinScratch.four.copy(foot.flat).applyQuaternion(this.frame).dot(right.side) > 0.45;
        if (onSide && right.clock > 8 + (foot.phase % 1) * right.time * 0.25) { canStand = true; reach = size * 1.15; lean = 0; }
      }
      if (alarm > 0.5 && !right && lean > -0.2 && foot.dir.dot(urchinScratch.four.copy(this.alarmAt).applyQuaternion(urchinScratch.back.copy(this.frame).invert())) > 0.1) canStand = false;
      if (!canStand) { state.mode = 'wave'; continue; }
      flatTo(dir, normal);
      if (dir.lengthSq() > 1e-4) dir.normalize();
      ideal.copy(base).addScaledVector(normal, -height).addScaledVector(dir, reach);
      const leading = walking > 0 && dir.dot(heading) > 0.2;
      if (walking > 0) ideal.addScaledVector(heading, size * 0.35 * walking);
      if (snap) {
        state.mode = 'grip';
        this.ontoRock(state.anchor.copy(ideal));
        state.clock = this.random() * state.span;
        continue;
      }
      state.clock += dt;
      if (state.mode === 'grip') {
        const lag = state.anchor.distanceTo(ideal);
        if (lag > size * 2.2) state.anchor.copy(ideal);
        else if (lag > size * (leading ? 0.45 : 0.7) || state.clock > state.span) this.stepFoot(state, state.anchor, ideal, 1.4 + this.random() * 1.8);
      } else if (state.mode === 'swing') {
        if (state.clock >= state.span) {
          state.mode = 'grip';
          state.anchor.copy(state.to);
          state.clock = 0;
          state.span = leading ? 4 + this.random() * 6 : 6 + this.random() * 16;
        }
      } else this.stepFoot(state, this.tips[index].clone().multiplyScalar(size).applyQuaternion(this.frame).add(this.position), ideal, 2.5);
    }
  }

  // A rock curves away: a new hold is taken on the rock itself.
  ontoRock(point) {
    const entry = this.crawler.entry;
    if (!entry) return;
    const out = urchinScratch.normal;
    const gap = this.world.gapTo(entry, point, out);
    if (Math.abs(gap) < this.size) point.addScaledVector(out, -gap);
  }

  stepFoot(state, from, to, seconds) {
    state.mode = 'swing';
    state.from.copy(from);
    // A little to one side each time, as it feels about.
    state.to.copy(to);
    state.to.x += (this.random() - 0.5) * this.size * 0.4;
    state.to.z += (this.random() - 0.5) * this.size * 0.4;
    this.ontoRock(state.to);
    state.clock = 0;
    state.span = seconds;
  }

  // Where every sucker is now, in the urchin's own frame.
  footTips(time, position, frame, alarm) {
    const { feet } = this.look.layout;
    const inverse = urchinScratch.back.copy(frame).invert();
    const alarmLocal = urchinScratch.four.copy(this.alarmAt).applyQuaternion(inverse);
    const normal = this.crawler.normal;
    const weak = this.ill ? 0.35 : 1;
    const point = urchinScratch.one;
    for (let index = 0; index < feet.length; index++) {
      const foot = feet[index];
      const state = this.feet[index];
      const tip = this.tips[index];
      if (state.mode === 'grip' || state.mode === 'swing') {
        if (state.mode === 'grip') point.copy(state.anchor);
        else {
          const share = smooth(0, state.span, state.clock);
          point.copy(state.from).lerp(state.to, share).addScaledVector(normal, Math.sin(Math.PI * share) * this.size * 0.4);
        }
        tip.copy(point).sub(position).applyQuaternion(inverse).divideScalar(this.size);
        const stretch = point.copy(tip).sub(foot.base).length();
        if (stretch > 2) tip.sub(foot.base).multiplyScalar(2 / stretch).add(foot.base);
      } else {
        // Feeling about in the water, out past the spine tips and back.
        const beat = 0.5 + 0.5 * Math.sin(time * foot.rate + foot.phase);
        let long = (0.1 + 0.92 * beat * beat) * weak * (this.state === 'fall' ? 0.3 : 1);
        if (alarm > 0) long *= 1 - alarm * clamp(foot.dir.dot(alarmLocal) + 0.75, 0, 1) * 0.92;
        tip.copy(foot.base).addScaledVector(foot.dir, long);
        tip.x += Math.sin(time * 0.7 + foot.phase * 3) * 0.2 * long;
        tip.y += Math.sin(time * 0.53 + foot.phase * 5) * 0.16 * long;
        tip.z += Math.cos(time * 0.61 + foot.phase * 2) * 0.2 * long;
      }
    }
    // The nearest feet hold what it carries.
    const held = this.meal && this.meal.stage !== 'eat' ? [this.meal.item.position] : [];
    const holding = [...held.map((at) => at.clone().sub(position).applyQuaternion(inverse).divideScalar(this.size)),
      ...this.bits.map((bit) => bit.mesh.position)];
    for (const spot of holding) {
      for (let index = 0; index < feet.length; index++) {
        if (this.feet[index].mode === 'wave' && feet[index].base.distanceTo(spot) < 1.05) this.tips[index].copy(spot);
      }
    }
  }

  // ---------------------------------------------------------------- covering (a guess)
  addBit() {
    const shapes = weedShapesOnce();
    const shell = this.random() < 0.6;
    const mesh = new THREE.Mesh(shell ? shapes.flake : shapes.leaf, shell ? this.grounds.shellPaint : this.grounds.weedPaints[Math.floor(this.random() * 2)]);
    const size = shell ? 0.22 + this.random() * 0.13 : 1.2 + this.random() * 0.8;
    mesh.scale.setScalar(size);
    const lon = this.random() * TAU;
    const lat = 0.75 + this.random() * 0.75;
    const spot = urchinShellPoint(lat, lon).multiplyScalar(1.6);
    const from = new THREE.Vector3(Math.sin(lon) * 1.7, -URCHIN_LIFT, Math.cos(lon) * 1.7);
    mesh.position.copy(from);
    mesh.rotation.set(this.random() - 0.5, this.random() * TAU, this.random() - 0.5);
    this.look.group.add(mesh);
    this.bits.push({ mesh, from, spot, share: 0 });
  }

  dropBit() {
    const bit = this.bits.pop();
    if (!bit) return;
    this.look.group.updateMatrixWorld(true);
    this.grounds.drop(bit.mesh);
  }

  dropBits() { while (this.bits.length) this.dropBit(); }

  coverStep(dt) {
    this.coverClock -= dt;
    if (this.coverClock <= 0) {
      this.coverClock = 18 + this.random() * 30;
      const ordered = this.order === 'cover';
      const lit = this.part !== 'night';
      const wanted = ordered ? 5 : Math.round(this.traits.covering * 3.4);
      const busy = this.fighting || this.ill || this.state === 'fall' || this.state === 'right';
      if (!busy && (lit || ordered) && this.bits.length < wanted && (ordered || this.random() < this.traits.covering * 0.5)) this.addBit();
      else if ((!lit && !ordered && this.random() < 0.3) || this.bits.length > wanted) this.dropBit();
    }
    for (const bit of this.bits) {
      if (bit.share >= 1) continue;
      bit.share = Math.min(1, bit.share + dt / 25);
      // Up over the side, clear of the shell.
      bit.mesh.position.lerpVectors(bit.from, bit.spot, smooth(0, 1, bit.share));
      const out = 1 + Math.sin(Math.PI * bit.share) * 0.35;
      bit.mesh.position.x *= out;
      bit.mesh.position.z *= out;
    }
  }

  // ---------------------------------------------------------------- each step
  update(dt) {
    this.lastFrame.copy(this.frame);
    this.crawler.position.copy(this.position);       // it may have been pushed
    const clinging = this.ride(dt);
    let speed = 0;
    if (this.state === 'fall') this.fallStep(dt);
    else if (!clinging) {
      if (this.state === 'right') this.rightStep(dt);
      else {
        speed = this.walkStep(dt);
        if (this.state !== 'fall') {
          const up = this.up;
          const lean = up.dot(this.crawler.normal);
          if (lean < 0.3) this.startRight();
          else if (lean < 0.9995) {
            this.frame.premultiply(urchinScratch.turn.setFromUnitVectors(up, this.crawler.normal)
              .slerp(URCHIN_UNTURNED, 1 - ease(1.5, dt)));
          }
        }
      }
    }
    this.frame.normalize();
    this.lag.slerp(URCHIN_UNTURNED, ease(2.5, dt)).normalize();
    this.position.copy(this.crawler.position);
    if (this.state !== 'fall') this.noteRide();
    this.makeRoomAmongUrchins(dt);
    this.walking += ((speed > 0 ? 1 : 0) - this.walking) * ease(1.5, dt);
    this.velocity.subVectors(this.position, this.lastPosition).divideScalar(dt);
    this.mode = speed > 0 ? 'crawl' : 'settle';

    if (this.state === 'graze') this.grazing(dt);
    if (this.state === 'feed') this.feedStep(dt);
    this.coverStep(dt);
    if (this.home && this.state === 'sit' && this.position.distanceTo(this.homeSpot(urchinScratch.two)) < 0.3) {
      this.home.wear = Math.min(1, this.home.wear + dt / 600);
    }
    this.stepCount = (this.stepCount + 1) % 4;
    if (this.stepCount === 0) {
      this.catchDrift();
      this.feetStep(dt * 4);
    }
    this.grounds.tick(dt);
    // Pushed aside only while something else is right up against it (or it is loose).
    this.pushable = this.state === 'fall' || this.cast.members.some((other) => other !== this && other.kind !== 'urchin'
      && other.position.distanceTo(this.position) < this.radius + 0.9);
  }

  // Its suckers hold: the soft animal that runs into the spines is the one that moves.
  shove(offset) {
    if (this.state === 'fall') this.position.add(offset);
  }

  makeRoomAmongUrchins(dt) {
    if (this.fighting) return;
    for (const other of this.cast.members) {
      if (other === this || other.kind !== 'urchin') continue;
      const apart = urchinScratch.two.subVectors(this.position, other.position);
      const gap = apart.length();
      const room = (this.radius + other.radius) * 0.8;
      if (gap >= room) continue;
      flatTo(apart, this.crawler.normal);
      if (apart.lengthSq() < 1e-6) apart.set(1, 0, 0);
      this.position.addScaledVector(apart.normalize(), Math.min(room - gap, 0.04 * dt));
      this.crawler.position.copy(this.position);
    }
  }

  // ---------------------------------------------------------------- fights: a shove with the spines
  canFight() {
    return this.health > 0.3 && !this.ill && this.state !== 'fall' && this.state !== 'right';
  }
  stillFighting() { return this.state !== 'fall' && this.state !== 'right'; }
  fightStrength() { return this.radius * 0.5 * this.health * (0.6 + this.traits.pushiness); }
  fightStart(other, fight) {
    this.foe = other;
    this.shoved = 0;
    this.fightClock = 0;
    this.owner = other.kind === 'urchin' && fight.sides[0] === this;
    this.patience = 0.3 + this.random() * 0.8 * (0.5 + this.traits.pushiness);
    this.dropMeal();
    this.state = 'sit';
    this.purpose = '';
    this.goal.copy(this.position);
    if (other.kind !== 'urchin') this.startle(urchinScratch.two.subVectors(other.position, this.position), 'touch', 1);
  }
  fightApproach(other, dt) {
    if (this.position.distanceTo(other.position) <= (this.radius + other.radius) * 1.15) return true;
    this.state = 'shove';
    this.goal.copy(other.position);
    this.say(`Moves out of its hollow toward ${other.name}`, URCHIN_WHY.shove);
    return false;
  }
  fightDisplay(other) {
    // Urchins make no display; the spines only swing toward what is coming.
    if (this.position.distanceTo(other.position) < 2) this.startle(urchinScratch.two.subVectors(other.position, this.position), 'touch', 0.7);
  }
  fightWilling() { return true; }
  fightAttack(other, dt) {
    this.fightClock += dt;
    this.startle(urchinScratch.two.subVectors(other.position, this.position), 'touch', 0.8);
    if (other.kind !== 'urchin') {
      this.say(`Turns its spines on ${other.name}`, URCHIN_WHY.pricked);
      return dt * 0.025;                             // a few pricks
    }
    if (!this.owner) return 0;
    this.state = 'shove';
    this.goal.copy(other.position);
    this.say(`Shoves ${other.name} out of its hollow`, URCHIN_WHY.shove);
    if (this.position.distanceTo(other.position) < (this.radius + other.radius) * 1.3) {
      other.takeShove(urchinScratch.two.subVectors(other.position, this.position), dt * 0.006 * (0.6 + this.traits.pushiness));
    }
    return 0;                                        // nothing is hurt
  }
  takeShove(toward, amount) {
    flatTo(toward, this.crawler.normal);
    if (toward.lengthSq() < 1e-8) return;
    this.position.addScaledVector(toward.normalize(), amount);
    this.shoved += amount;
    this.say(`Being pushed out of ${this.foe?.name ?? 'another'}’s hollow`, URCHIN_WHY.shove);
  }
  hurt(harm, by) {
    if (by?.kind !== 'urchin') this.health = Math.max(0, this.health - harm * 0.15);
  }
  givesUp(other) {
    if (other.kind !== 'urchin') return false;
    // The owner nearly always stays; a much pushier intruder can put it out.
    if (this.owner) return other.traits.pushiness > this.traits.pushiness + 0.45 && this.fightClock > 90;
    return this.shoved > this.patience || this.fightClock > 130;
  }
  fightRetreat(other, dt, clock) {
    if (this.state !== 'retreat') {
      const away = new THREE.Vector3().subVectors(this.position, other.position).setY(0);
      if (away.lengthSq() < 0.01) away.set(1, 0, 0);
      away.normalize();
      this.setWalk(this.onSurface(this.position.x + away.x * 3, this.position.z + away.z * 3), 'away');
      this.state = 'retreat';
    }
    this.say(`Backs off from ${other.name}`, URCHIN_WHY.yield);
    return this.position.distanceTo(other.position) > 1.7;
  }
  fightOver(outcome, other) {
    this.shovedAt.set(other, this.cast.clock);
    this.foe = null;
    if (this.state === 'fall' || this.state === 'right') return;
    this.rest(8);
    this.decideClock = 0;
    if (other.kind !== 'urchin') return;
    if (this.owner && this.home) this.setWalk(this.homeSpot(new THREE.Vector3()), 'home');
    this.owner = false;
  }

  // ---------------------------------------------------------------- what you do
  command(order) {
    this.order = order;
    this.wanted = null;
    this.blob = null;
    if (this.fighting || this.state === 'fall' || this.state === 'right') return;
    if (this.state !== 'feed' || order === 'rest' || order === 'walk' || order === 'climb') {
      this.dropMeal();
      this.state = 'sit';
      this.purpose = '';
      this.sitUntil = 0;
    }
    this.decideClock = 0;
    this.decide();
  }
  noticeFood(food) {
    // It goes by smell: a dead or green piece close by.
    if (!food || this.order !== 'roam' || this.meal || this.fighting || this.ill || this.hunger < 0.15) return;
    if (this.state === 'fall' || this.state === 'right' || !this.edible(food) || food.position.distanceTo(this.position) > 6) return;
    this.sitUntil = 0;
    this.purpose = '';
  }
  callTo() { this.note = { words: 'Takes no notice of your click', why: 'It has no eyes to see you point: it goes by smell, touch, light and shadow.', until: this.cast.clock + 6 }; }
  playNow() { this.note = { words: 'It does not play', why: 'No play is known in sea urchins.', until: this.cast.clock + 6 }; }
  tapped(spot) {
    const offset = new THREE.Vector3().subVectors(spot, this.position);
    const distance = offset.length();
    if (distance < 9) this.startle(offset, 'touch', clamp(1.2 - distance / 9, 0.3, 1));
  }
  scare(from, level) {
    this.startle(new THREE.Vector3().subVectors(from, this.position), 'shadow', clamp(level, 0.3, 1));
  }
  stoneDropped(model) { this.scare(model.entry.center, 1); }
  holdsFood(food) { return this.meal?.item === food; }
  dropFood() { this.dropMeal(); }
  halt() {
    this.dropMeal();
    for (const bit of this.bits) bit.mesh.removeFromParent();
    this.bits = [];
  }

  // ---------------------------------------------------------------- what can be seen of it
  activity() {
    if (this.fighting) return 'fighting';
    if (this.state === 'feed' || this.state === 'graze') return 'eating';
    return this.mode === 'crawl' || this.state === 'right' ? 'crawling' : 'resting';
  }
  menaceTo() { return null; }                        // live food has nothing to fear from it
  nearness(spot) { return this.position.distanceTo(spot) - this.radius + 1.3; }
  shadowBlobs() {
    const low = urchinScratch.one.copy(this.position).addScaledVector(this.crawler.normal, -this.crawler.lift);
    return [new THREE.Vector4(low.x, low.y + 0.03, low.z, this.size * 1.35)];
  }
  stirPoints() {                                     // a faint track on the sand
    const points = [];
    for (let index = 3; index < this.feet.length && points.length < 4; index += 19) {
      if (this.feet[index].mode === 'grip') points.push({ key: this.feet[index], point: this.feet[index].anchor, radius: 0.05 });
    }
    return points;
  }

  draw(amount) {
    const group = this.look.group;
    group.position.lerpVectors(this.lastPosition, this.position, amount);
    group.quaternion.slerpQuaternions(this.lastFrame, this.frame, amount).premultiply(this.lag);
    group.scale.setScalar(this.size);
    const time = this.cast.clock;
    const alarm = this.alarmNow();
    const inverse = urchinScratch.back.copy(group.quaternion).invert();
    const pose = {
      time, alarm,
      alarmAt: new THREE.Vector3().copy(this.alarmAt).applyQuaternion(inverse),
      lift: this.crawler.lift / this.size,
      ground: this.state === 'fall' ? null : new THREE.Vector3().copy(this.crawler.normal).applyQuaternion(inverse),
      heading: new THREE.Vector3().copy(this.crawler.heading).applyQuaternion(inverse),
      walking: this.walking, stride: this.stride,
      droop: this.strain > 0.3 ? clamp((this.strain - 0.3) * 1.7, 0, 1) : 0,
      stir: this.state === 'right' || this.state === 'fall' ? 1 : 0,
      spineLength: this.traits.spines,
    };
    this.footTips(time, group.position, group.quaternion, alarm);
    this.look.drawSpines(pose);
    this.look.drawFeet(this.tips);
    this.look.drawPincers(pose);
    this.look.drawTeeth(this.state === 'graze' || (this.state === 'feed' && this.meal?.stage === 'eat') ? 1 : 0, time);
    this.look.tint(clamp((this.strain - 0.35) * 2, 0, 1));
    this.drawPit();
  }

  // The hollow it wears into the rock or sand: a dark, shallow-looking patch
  // that hugs the surface and grows as it goes on living there.
  drawPit() {
    const home = this.home;
    if (!home || home.wear < 0.03 || (home.entry && !this.world.rocks.includes(home.entry))) {
      if (this.pit) this.pit.visible = false;
      return;
    }
    if (!this.pit) {
      const sheet = (colour, alpha) => {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), makeFlatMaterial(colour, { side: THREE.DoubleSide, caustics: 0.35, alpha }));
        mesh.frustumCulled = false;
        return mesh;
      };
      this.pit = new THREE.Group();
      // The pale one peeps out below the dark ones, like the lit side of a dent.
      this.pit.add(sheet('#e4dbe6', 0.34), sheet('#2c2433', 0.34), sheet('#1c1524', 0.45));
      this.pit.children.forEach((mesh, layer) => { mesh.renderOrder = layer + 1; });
      this.scene.add(this.pit);
    }
    const grown = Math.round(Math.sqrt(home.wear) * 8) / 8;
    if (this.pitFor !== home || this.pitGrown !== grown) this.shapePit(home, Math.max(0.15, grown));
    this.pit.visible = true;
    if (home.entry) {
      this.pit.position.copy(home.entry.center);
      this.pit.quaternion.copy(urchinTurnOf(home.entry));
    } else {
      this.pit.position.set(0, 0, 0);
      this.pit.quaternion.identity();
    }
  }

  // Lays the patch on the surface, point by point, in the rock's own frame.
  shapePit(home, grown) {
    this.pitFor = home;
    this.pitGrown = Math.round(Math.sqrt(home.wear) * 8) / 8;
    const world = this.world;
    const entry = home.entry;
    const turn = entry ? urchinTurnOf(entry).clone() : URCHIN_UNTURNED;
    const back = turn.clone().invert();
    const normal = home.normal.clone().applyQuaternion(turn);
    const middle = home.local.clone().applyQuaternion(turn);
    if (entry) middle.add(entry.center);
    const tangent = new THREE.Vector3(0, 0, 1).cross(normal);
    if (tangent.lengthSq() < 0.05) tangent.set(1, 0, 0).cross(normal);
    tangent.normalize();
    const other = new THREE.Vector3().crossVectors(normal, tangent);
    const out = new THREE.Vector3();
    const rings = 4;
    const around = 18;
    this.pit.children.forEach((mesh, layer) => {
      const radius = this.size * [1.34, 1.34, 0.92][layer] * grown;
      // Down the face of the rock (on level ground, toward the far side).
      const low = new THREE.Vector3(0, -1, 0).addScaledVector(normal, normal.y);
      if (low.lengthSq() < 0.05) low.set(0, 0, -1).addScaledVector(normal, normal.z);
      const centre = middle.clone().addScaledVector(low.normalize(), layer ? 0 : radius * 0.16);
      const points = [];
      const indices = [];
      for (let ring = 0; ring <= rings; ring++) {
        for (let step = 0; step < around; step++) {
          const angle = step / around * TAU;
          const reach = radius * ring / rings * (0.92 + 0.16 * hashNumber(step + (layer === 2 ? 31 : 5)));
          const point = centre.clone().addScaledVector(tangent, Math.cos(angle) * reach).addScaledVector(other, Math.sin(angle) * reach);
          out.copy(normal);
          if (entry) {
            for (let round = 0; round < 4; round++) point.addScaledVector(out, -world.gapTo(entry, point, out));
          } else point.y = world.floorHeight(point.x, point.z);
          point.addScaledVector(out, 0.01 + layer * 0.004);
          if (entry) point.sub(entry.center).applyQuaternion(back);
          points.push(point.x, point.y, point.z);
          if (ring === rings) continue;
          const here = ring * around + step;
          const next = ring * around + (step + 1) % around;
          indices.push(here, here + around, next, next, here + around, next + around);
        }
      }
      mesh.geometry.dispose();
      mesh.geometry = new THREE.BufferGeometry();
      mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      mesh.geometry.setIndex(indices);
      mesh.geometry.computeVertexNormals();
    });
  }

  dispose() {
    this.look.dispose();
    if (this.pit) {
      this.pit.removeFromParent();
      this.pit.traverse((part) => { part.geometry?.dispose(); part.material?.dispose(); });
    }
    if (!this.cast.members.some((other) => other !== this && other.kind === 'urchin')) this.grounds.show(false);
  }

  // ---------------------------------------------------------------- panel and saving
  status() {
    const note = this.note && this.cast.clock < this.note.until ? this.note : null;
    let { doing, why } = this;
    const alarm = this.alarmNow();
    if (alarm > 0.3 && !this.fighting && this.state !== 'flee' && this.state !== 'right' && this.state !== 'fall') {
      doing = this.alarm.kind === 'shadow' ? 'Swings its spines toward a shadow' : 'Swings its spines toward a touch';
      why = this.alarm.kind === 'shadow' ? URCHIN_WHY.shadow : URCHIN_WHY.touch;
    }
    const centimetres = this.velocity.length() * 600;  // a unit is 10 cm
    const moving = this.state === 'fall' ? 'sinking' : centimetres > 2 ? `walking about ${Math.round(centimetres)} cm a minute` : 'holding where it is';
    return {
      doing: note ? note.words : doing || 'Sitting, its tube feet testing the water',
      why: note ? note.why : why || URCHIN_WHY.sit,
      pace: `${moving} · it is ${hungerWord(this.hunger)} · ${this.things.daylight.part.name}`
        + (this.bits.length ? ' · wearing bits of shell and weed' : '') + (this.strain > 0.2 ? ' · ill' : this.health < 0.9 ? ' · hurt' : ''),
      learnt: `${this.home ? `Its hollow is ${this.home.entry ? `on ${this.home.entry.name}` : 'in the sand'}` : 'It has no hollow yet'}`
        + ` · film it has scraped off: about ${Math.round(this.scraped * 100)} square cm`,
    };
  }

  saveState() {
    return {
      hunger: Number(this.hunger.toFixed(3)),
      home: this.home ? { at: this.homeSpot(new THREE.Vector3()).toArray().map((value) => Number(value.toFixed(3))), wear: Number(this.home.wear.toFixed(3)) } : null,
    };
  }
}

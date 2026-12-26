// The octopus as one of the tank's animals: a body (60_octopus.js) and a brain
// (70_brain.js) behind the things every animal can be asked (33_creatures.js).

const WATCHES_POINTER = new Set(['rest', 'watch', 'hide', 'blend']); // when it minds your pointer
const SITUATION_WORDS = {
  rest: 'resting', explore: 'exploring', crawl: 'crawling', reach: 'reaching', swim: 'swimming',
  eager: 'curious', stalk: 'stalking', strike: 'striking', toMouth: 'feeding', startle: 'startled',
  carry: 'holding on', cautious: 'careful', playing: 'playing', sleep: 'asleep', escape: 'escaping',
};

// What each kind can stand: degrees C and parts of salt per thousand. Giant
// Pacific temperature: V2_RESEARCH.md (M 95). The salt floor for the common
// octopus rests on the lab study there (M 97). The rest are the app's choices.
const OCTOPUS_WATER = {
  common: { temperature: [10, 26], salinity: [32, 39] },
  mimic: { temperature: [22, 29], salinity: [30, 38] },
  giantpacific: { temperature: [5, 14], salinity: [30, 36] },
};

class OctopusCreature extends Creature {
  constructor(cast, record, at) {
    super(cast, 'octopus', record);
    const alone = !cast.ofKind('octopus').length;
    this.body = new Octopus(cast.scene, cast.world, individualProfile(record), at);
    wakeIndividual(this.body, record);
    const taken = cast.ofKind('octopus').map((other) => other.body.denAt);
    this.body.denAt = DEN_PLACES.find((place) => !taken.includes(place)) ?? DEN_PLACES[0];
    this.brain = new Brain(this.body, cast.world, cast.things, { fresh: alone });
    this.brain.creature = this;
    this.brain.wants = (food) => this.strain <= 0.5 && regardOf(this, food.kind) === 'prey'; // ill, it will not eat
    this.position = this.body.position;       // the very same, not a copy
    this.velocity = this.body.velocity;
    this.radius = this.body.body.mantleLength * 0.8;
    this.met = new WeakMap();                 // animal -> when it last did something about it
    this.mannersClock = 0;
    this.blobs = Array.from({ length: 48 }, () => new THREE.Vector4());
  }

  // Its record is the individual its body carries (75_individuals.js).
  get record() { return this.body ? this.body.individual : this.ownRecord; }
  set record(value) {
    this.ownRecord = value;
    if (this.body) this.body.individual = value;
  }

  get order() { return this.brain?.order ?? 'roam'; }
  set order(value) { if (this.brain) this.brain.order = value; }

  get focusPoint() { return this.body.body.crown.position; }
  get bodySpheres() { return this.body.bodySpheres; }
  shadowBlobs() {
    this.body.writeShadows(this.blobs);
    return this.blobs.filter((blob) => blob.y > -99);
  }
  stirPoints() { return octopusStirPoints(this.body); }
  nearness(spot) {                            // body or an arm tip
    let best = this.body.position.distanceTo(spot) - 1.2;
    for (const arm of this.body.arms) best = Math.min(best, arm.nodes[arm.segments].distanceTo(spot));
    return best;
  }
  menaceTo(foodKind) { return regardOf(this, foodKind) === 'prey' ? this.body : null; }

  remember() {
    super.remember();
    this.body.remember();
  }

  think(dt) {
    this.body.time = this.cast.clock - dt;    // one clock for the whole tank
    this.pushable = !['squeeze', 'climb', 'pounce', 'strike'].includes(this.body.mode);
    this.manners(dt);
    this.homeInHide(dt);
    this.brain.update(dt);
    if (this.strain > 0.5 && !this.body.meal && !this.fighting) this.body.mood = 'quiet'; // pale: the water is wrong
  }

  update(dt) { this.body.update(dt); }
  draw(amount) { this.body.draw(amount); }
  restore() { this.body.restore(); }
  see(viewer) { this.brain.viewer.copy(viewer); }

  halt() { this.brain.halt(); }
  dispose() { this.body.dispose(); }

  activity() {
    if (this.fighting) return 'fighting';
    if (this.body.meal) return 'eating';
    const doing = this.brain.current;
    if (doing === 'hunt') return 'hunting';
    if (doing === 'sleep') return 'sleeping';
    if (doing === 'hide') return 'hiding';
    if (this.body.mode === 'swim' || this.body.mode === 'chase') return 'swimming';
    return this.body.mode === 'crawl' ? 'crawling' : 'resting';
  }

  // ---- what you do to the tank ----
  noticeFood() { if (!this.fighting) this.brain.noticeFood(); }
  noticeModel(entry) { this.brain.noticeModel(entry); }
  callTo(point, rock) { this.brain.callTo(point, rock); }
  command(order) { this.brain.command(order); }
  tapped(spot) { this.brain.tapped(spot); }
  heardSignal() { this.brain.heardSignal(); }
  scare(from, level, what) { this.brain.startle(from, level, what); }
  stoneDropped() {}                           // its brain watches what falls on it
  playNow() { this.brain.playNow(); }
  holdsFood(food) { return this.body.meal?.food === food; }
  dropFood() { this.body.dropMeal(); }
  forget(entry) { if (this.brain.plan?.entry === entry) this.brain.command('roam'); }
  watchesPointer() { return !this.body.meal && WATCHES_POINTER.has(this.brain.current); }
  watchPointer(spot) { this.body.focus.copy(spot); }
  setSpeed(share) {
    this.speedShare = share;
    this.body.normalSpeed = share;
  }

  // ---- the panels and saving ----
  lookingAt() {
    if (pointerFresh() && this.watchesPointer()) return 'your pointer';
    const focus = this.body.focus;
    if (focus.distanceTo(this.cast.viewer) < 2) return 'you';
    const other = this.cast.members.find((member) => member !== this && member.position.distanceTo(focus) < 1.5);
    if (other) return other.name;
    const food = this.things.food.find((piece) => !piece.boxed && piece.position.distanceTo(focus) < 1.5);
    if (food) return `the ${food.spec.name}`;
    const rock = this.world.rocks.find((entry) => entry.center.distanceTo(focus) < widthOf(entry) + 0.4);
    return rock ? rock.name : null;
  }

  status() {
    const body = this.body;
    const situation = body.mainSituation();
    const share = Math.round((body.profile.tempo[situation] ?? 1) * 100);
    const looking = this.lookingAt();
    return {
      doing: this.brain.doing,
      why: this.brain.why,
      pace: `${SITUATION_WORDS[situation] ?? situation}: arms at ${share}% of your normal speed · it is ${hungerWord(body.hunger)}`
        + ` · ${this.things.daylight.part.name} · skin: ${body.skinWord}`
        + (looking ? ` · looking at ${looking}` : '') + (this.strain > 0.2 ? ' · ill' : this.health < 0.9 ? ' · hurt' : ''),
      learnt: `What it has learnt about the lamp: ${Math.round(body.memory.spot * 100)}%`,
    };
  }

  saveState() { return lifeOf(this.body); }
  keep() { keepIndividual(this.body); }
}

registerCreature({
  kind: 'octopus',
  name: 'Octopus',
  plural: 'octopuses',
  order: 1,
  variants: () => [...OCTOPUS_PROFILES.values()].map((profile) => ({ id: profile.id, name: profile.name, latin: profile.latin })),
  create: (cast, record, at) => new OctopusCreature(cast, record, at),
  orders: [
    { id: 'roam', label: 'Roam freely' },
    { id: 'rest', label: 'Rest' },
    { id: 'crawl', label: 'Crawl' },
    { id: 'swim', label: 'Swim' },
    { id: 'reach', label: 'Reach' },
    { id: 'squeeze', label: 'Squeeze through', title: 'Through the slit between the two tall stones' },
    { id: 'climb', label: 'Climb the glass', title: 'Up the front glass, holding with its suckers' },
    { id: 'carry', label: 'Carry something', title: 'It picks up a loose stone, toy or model and takes it somewhere else' },
    { id: 'den', label: 'Build its den', title: 'It builds a wall of loose stones round its den. Scatter some stones first.' },
    { id: 'blend', label: 'Blend in', title: 'It keeps still and takes the colour and texture of what is beside it' },
    { id: 'hide', label: 'Hide', title: 'It goes into its den and hides' },
    { id: 'sleep', label: 'Sleep', title: 'It goes to its den and sleeps. Food still wakes it.' },
  ],
  regards: { food: 'prey', octopus: 'rival' },
  water: (creature) => OCTOPUS_WATER[creature.record?.species] ?? OCTOPUS_WATER.common,
  records: {
    format: INDIVIDUAL_FORMAT,
    variantOf: (record) => record.species,
    traits: (variant) => traitsFor(variant),
    fresh: (variant, seed) => newIndividual(variant ?? 'common', seed),
    clean: cleanIndividual,
    capture: (creature) => captureIndividual(creature.body),
    describe: describeIndividual,
    // After a slider is moved. True: the body has to be built anew (its looks).
    change(creature, trait) {
      if (trait.group === 'Looks') return true;
      const profile = individualProfile(creature.record);
      for (const part of ['temperament', 'behaviours', 'motion', 'carry', 'learning', 'skin', 'ink', 'daily', 'own']) creature.body.profile[part] = profile[part];
      creature.body.ink = Math.min(creature.body.ink, profile.ink.clouds);
      return false;
    },
    // The line of what it has learnt, in the panel.
    learnt(creature) {
      const { memory } = creature.body;
      const opened = Object.entries(memory.solved).map(([how, times]) => `${how} ${times}×`).join(', ');
      return `Learnt so far: the lamp ${Math.round(memory.spot * 100)}%${opened ? ` · opened: ${opened}` : ' · no puzzles opened yet'}`;
    },
  },
});

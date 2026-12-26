// What the octopus decides to do. Each behaviour is an entry in BEHAVIOURS;
// a profile's `behaviours` says how often its kind picks each one. A new kind of
// octopus can bring new habits by adding entries here.
const pickFrom = (list) => list[Math.floor(Math.random() * list.length)];

// Why it is doing something. Lines that start "Real octopuses" were checked
// against published sources; "In this app" lines say what the app simplifies.
const WHY = {
  spot: 'It is hungry and has noticed something to eat.',
  stalk: 'It creeps low and slowly so the prey does not bolt.',
  approach: 'Dead food cannot get away, so there is no need to creep.',
  pounce: 'Real octopuses can spread their arms and web over a spot to trap what is under it (a "web-over").',
  subdue: 'Real octopuses have saliva that paralyses crabs and other prey.',
  chase: 'Real octopuses can lunge with a burst of jet propulsion. The long chase is this app\'s.',
  strike: 'In this app it throws its arms and web round the fish like a net.',
  missed: 'In this app the fish tires as it flees, so it gets easier to catch.',
  gather: 'In this app it holds its meal out in front, where you can see it.',
  pull: 'Real octopuses pry shellfish open with their arms and suckers.',
  drill: 'Real octopuses drill shells with tiny teeth at the tip of the salivary papilla, inside the mouth, not with the beak. In this app it stands taller so you can see.',
  gape: 'In this app its saliva goes in through the hole and the muscle lets go.',
  scoop: 'In this app it picks the shell clean with an arm tip.',
  legs: 'In this app it takes the crab apart and drops each empty leg.',
  shell: 'Real octopus saliva helps to loosen the muscle from where it is attached.',
  discard: 'Real octopuses leave heaps of empty shells, often near their dens.',
  feel: 'In this app it feels food that does not move before eating it.',
  pass: 'Real octopuses bend an arm into elbow-like joints to bring food to the mouth.',
  eat: 'The mouth, with a beak, is underneath in the middle of the arms. In this app meals are sped up.',
  full: 'It has eaten enough for now, so food does not tempt it.',
  curious: 'Something new: in this app it starts carefully and grows bolder.',
  bored: 'In this app a thing loses its interest the longer it has been explored. Moving it helps.',
  squeeze: 'Real octopuses thread one or two arms through a narrow hole, then more, then pull head and body after (lab study, 2026). The space between their eyes limits them more than the beak does.',
  climb: 'In this app its suckers hold glass and rock but not sand, and let go one at a time.',
  climbAfter: 'Its suckers hold bare glass, so it can follow a snail or a starfish straight up the side of the tank.',
};

function weightedPick(list, weightOf) {
  let roll = Math.random() * list.reduce((sum, entry) => sum + weightOf(entry), 0);
  for (const entry of list) {
    roll -= weightOf(entry);
    if (roll <= 0) return entry;
  }
  return list[list.length - 1];
}

// How it touches something, going by how new it is.
function touchStyle(interest) {
  if (!interest.rock?.thing) return null;
  if (interest.rock.novelty > 0.75) return 'cautious';
  return interest.rock.novelty > 0.35 ? 'playing' : null;
}

function randomSandSpot(world, margin = 4) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const x = (Math.random() - 0.5) * (TANK.width - margin * 2);
    const z = (Math.random() - 0.5) * (TANK.depth - margin * 2);
    if (world.surfaceHeight(x, z) - world.floorHeight(x, z) < 0.2) return new THREE.Vector3(x, world.floorHeight(x, z), z);
  }
  return new THREE.Vector3(0, 0, 0);
}

// Somewhere to stand next to a thing, and the spot on it to touch.
function visitSpot(world, interest, octopus) {
  if (interest.rock) {
    const touch = world.pointOnRock(interest.rock, octopus.position, 0.45, (Math.random() - 0.5) * 1.6);
    const out = touch.clone().sub(interest.rock.center).setY(0).normalize();
    const stand = touch.clone().addScaledVector(out, 2.1);
    stand.y = world.surfaceHeight(stand.x, stand.z);
    return { stand, touch };
  }
  const touch = interest.point.clone();
  const out = octopus.position.clone().sub(touch).setY(0).normalize();
  const stand = touch.clone().addScaledVector(out, 1.8);
  stand.y = world.surfaceHeight(stand.x, stand.z);
  return { stand, touch };
}

// The pane a piece of food is holding on to, if it is too high to reach from the sand.
// `on` is the pane the octopus is climbing: it stays with that one, round a corner.
function paneHolding(food, world, on = null) {
  const at = food.position;
  if (!food.crawler || food.crawler.on === 'water' || at.y - world.floorHeight(at.x, at.z) < (on ? 2.2 : 3)) return null;
  let best = null;
  let least = 1.6;
  for (const wall of Object.values(GLASS_WALLS)) {
    const gap = wallHalf(wall.axis) - wall.sign * at[wall.axis] - (wall.side === on ? 0.6 : 0);
    if (gap < least) { least = gap; best = wall.side; }
  }
  return best;
}

const BEHAVIOURS = {
  rest: {
    start(brain) {
      brain.left = (5 + Math.random() * 7) / brain.activity(); // longer by day, shorter at dusk
      brain.say('Resting', brain.things.daylight.part.id === 'dusk' ? WHY.twilight : '');
      brain.octopus.settle();
    },
    update(brain, dt) {
      if (Math.random() < dt * 0.55 * brain.activity() * brain.octopus.profile.temperament.activity) brain.octopus.fidget();
      return (brain.left -= dt) <= 0;
    },
  },

  watch: {
    start(brain) {
      brain.left = 3 + Math.random() * 4;
      const things = brain.world.interests();
      const interest = !things.length || Math.random() < 0.45 ? { name: 'you', point: brain.viewer } : pickFrom(things);
      brain.say(`Watching ${interest.name}`);
      brain.octopus.settle();
      brain.octopus.focus.copy(interest.point);
      brain.watching = interest;
    },
    update(brain, dt) {
      brain.octopus.focus.copy(brain.watching.point);
      if (Math.random() < dt * 0.3) brain.octopus.fidget();
      return (brain.left -= dt) <= 0;
    },
  },

  explore: {
    start(brain) {
      const octopus = brain.octopus;
      const things = brain.world.interests();
      const sand = !things.length || Math.random() < 0.25;
      const interest = sand ? { name: 'a patch of sand', point: randomSandSpot(brain.world) }
        : weightedPick(things, (entry) => 0.05 + (entry.rock.novelty ?? 0.3) + (entry.rock.thing?.box?.open === false ? 2 : 0));
      brain.begin('visit', interest);
    },
    update() { return true; },
  },

  // Go to a thing, then feel it over.
  visit: {
    start(brain, interest) {
      const octopus = brain.octopus;
      const thing = interest.rock?.thing;
      if (thing?.box && !thing.box.open) { brain.begin('puzzle', interest.rock); return; } // something is shut in it
      if (thing && thing.buoyancy !== 'sink') { brain.begin('play', interest); return; } // it is up in the water
      const { stand, touch } = visitSpot(brain.world, interest, octopus);
      brain.plan = { interest, stand, touch, stage: 'go', was: interest.rock?.center.clone() };
      brain.left = 30;
      octopus.focus.copy(touch);
      const far = Math.hypot(stand.x - octopus.position.x, stand.z - octopus.position.z) > 13;
      if (far) octopus.swimTo(stand);
      else octopus.crawlTo(stand);
      brain.say(`${far ? 'Jetting' : 'Crawling'} over to ${interest.name}`, touchStyle(interest) === 'cautious' ? WHY.curious : '');
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      brain.left -= dt;
      const rock = plan.interest.rock;
      if (rock) {
        if (!brain.world.rocks.includes(rock)) return true;                        // you took it out
        // It moved. A toy it is pushing about has to get further before it starts over.
        if (rock.center.distanceTo(plan.was) > (rock.thing?.toy ? 4 : 1.8)) { brain.begin('visit', plan.interest); return false; }
        if (rock.thing?.toy && plan.stage === 'feel' && Math.random() < dt * 2) {
          plan.touch.copy(brain.world.pointOnRock(rock, octopus.position, 0.45));
        }
      }
      octopus.focus.copy(plan.touch);
      if (plan.stage === 'go') {
        const close = Math.hypot(plan.touch.x - octopus.position.x, plan.touch.z - octopus.position.z) < 3.2;
        if (octopus.mode === 'crawl' && !close && Math.random() < dt * 0.5) octopus.feel(plan.touch, 1);
        if (octopus.mode === 'settle' && !close && brain.left > 8) octopus.crawlTo(plan.stand); // finish the trip on foot
        if ((octopus.arrived && octopus.mode === 'settle') || (close && octopus.mode === 'crawl')) {
          octopus.settle();
          plan.stage = 'feel';
          brain.left = (rock?.thing ? 12 : 6) + Math.random() * 6 * octopus.profile.temperament.curiosity;
          brain.say(`Feeling ${plan.interest.name} with its arms`);
          octopus.reachFor(plan.touch, 1.5, touchStyle(plan.interest));
        }
        return brain.left <= 0;
      }
      const style = touchStyle(plan.interest);
      if (rock?.thing) {
        // After a first feel it takes a new thing right into its arms.
        plan.felt = (plan.felt ?? 0) + dt;
        if (plan.felt > 2.5 && brain.wantsToHandle(rock)) {
          brain.begin(rock.thing.buoyancy === 'sink' ? 'handle' : 'tug', rock);
          return false;
        }
        rock.novelty = Math.max(0, rock.novelty - dt * 0.035);
        const name = plan.interest.name;
        const note = rock.thing.note;
        if (style === 'cautious') brain.say(`Touching ${name} very carefully`, note || WHY.curious);
        else if (style === 'playing') brain.say(`Playing with ${name}`, note || 'It has found it is harmless.');
        else brain.say(`Losing interest in ${name}`, WHY.bored);
        if (rock.novelty < 0.12) return true;
      }
      if (rock && Math.random() < dt * 0.45) octopus.wrapAround(rock);
      // It pushes a toy away and pulls it back.
      if (rock?.thing?.toy && Math.random() < dt * 0.35) {
        const push = new THREE.Vector3().subVectors(octopus.position, rock.center).setY(0).normalize();
        rock.thing.nudge(push.multiplyScalar(Math.random() < 0.5 ? 1.1 : -1.1));
        octopus.reachFor(rock.center.clone(), 0.5, 'playing');
      }
      if (Math.random() < dt * 1.5) octopus.feel(plan.touch, 3, style);
      if (Math.random() < dt * 0.28) octopus.reachFor(plan.touch, 0.8 + Math.random(), style);
      return brain.left <= 0;
    },
  },

  // Go after a piece of food: notice, creep up, pounce or chase, then eat it.
  hunt: {
    start(brain, food) {
      const octopus = brain.octopus;
      brain.plan = { food, stage: 'notice', clock: 0, misses: 0, left: 60 * tankScale(), repath: 0 };
      octopus.excitement = 1;
      octopus.settle();
      brain.say(`Has spotted the ${food.label}`, WHY.spot);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      const food = plan.food;
      if (octopus.meal) {
        const [words, note] = octopus.mealWords();
        octopus.focus.copy(brain.viewer);
        brain.say(words, WHY[note]);
        plan.food = octopus.meal.food;
        return false;
      }
      if (!food.present) {
        if (octopus.lastMeal === food) brain.say(`Finished the ${food.label}`, WHY.discard);
        return true;
      }
      if (food.held && food.holder !== octopus) {       // another animal has it
        if (['chase', 'strike', 'hover'].includes(octopus.mode)) octopus.parachute();
        octopus.endStrike();
        brain.say(`Another got the ${food.label} first`);
        return true;
      }
      plan.left -= dt;
      plan.clock += dt;
      const fleeing = food.alive && food.spec.swims; // something it has to chase
      const giveUp = (why) => {
        food.ignoreFor = 25;
        if (['chase', 'strike', 'hover', 'climb'].includes(octopus.mode)) octopus.parachute();
        brain.say(`Gives up on the ${food.label} for now`, why);
        return true;
      };
      if (plan.left <= 0) return giveUp('It could not get to it.');
      if (food.dragged) return false;
      octopus.focus.copy(food.position);
      const flat = Math.hypot(food.position.x - octopus.position.x, food.position.z - octopus.position.z);
      const step = (stage) => { plan.stage = stage; plan.clock = 0; };
      const wary = food.flees;
      const chase = () => {
        octopus.chaseAfter(food);
        step('chase');
        brain.say(`Chasing the ${food.label}`, WHY.chase);
      };

      if (plan.stage === 'notice') {
        if (plan.clock > 0.9) step('approach');
      } else if (plan.stage === 'approach') {
        if (octopus.mode === 'swim' || octopus.mode === 'land' || octopus.mode === 'pounce') return false;
        if (fleeing) {
          // Creep up while the fish is calm, then jet after it.
          if (food.fright > 0 || flat < 5.5) chase();
          else {
            plan.repath -= dt;
            if (plan.repath <= 0 || octopus.mode !== 'crawl') {
              plan.repath = 0.5;
              octopus.crawlTo(food.position.clone(), 'stalk');
            }
            brain.say(`Stalking the ${food.label}`, WHY.stalk);
          }
          return false;
        }
        const side = paneHolding(food, brain.world);
        if (side) { // up the glass: to the foot of that pane, then up after it
          const wall = GLASS_WALLS[side];
          const room = wallHalf(wall.other) - 2.4;
          const foot = new THREE.Vector3();
          foot[wall.axis] = wall.sign * (wallHalf(wall.axis) - 2.4);
          foot[wall.other] = clamp(food.position[wall.other], -room, room);
          foot.y = brain.world.floorHeight(foot.x, foot.z);
          const off = Math.hypot(foot.x - octopus.position.x, foot.z - octopus.position.z);
          if (off < 1.6) {
            octopus.startClimb(side, food);
            step('climb');
          } else if (off > 14) {
            octopus.swimTo(foot);
            brain.say(`Jetting toward the ${food.label}`, 'It is far away.');
          } else {
            plan.repath -= dt;
            if (plan.repath <= 0 || octopus.mode !== 'crawl') { plan.repath = 0.5; octopus.crawlTo(foot); }
            brain.say(`Crawling to the glass under the ${food.label}`, WHY.approach);
          }
          return false;
        }
        if (flat > 14) { octopus.swimTo(food.position.clone()); brain.say(`Jetting toward the ${food.label}`, 'It is far away.'); return false; }
        const nearly = wary ? 4.4 : 3.4;
        const rise = food.position.y - octopus.position.y;
        const holds = !!food.crawler && food.crawler.on !== 'water'; // (what is only sinking it waits for)
        if (flat < nearly && rise >= 3.5 && holds && brain.world.surfaceHeight(food.position.x, food.position.z) < food.position.y - 3) {
          // Nothing to climb under it: up through the water to it.
          octopus.hoverAt(food.position.clone().setY(food.position.y - 1.4));
          step('grab');
          plan.arm = octopus.reachFor(food.position.clone(), 2, 'reach');
          brain.say(`Rising to the ${food.label}`, WHY.approach);
        } else if (flat < nearly && rise < 3.5) {
          if (wary || food.spec.pounce) {
            octopus.pounceAt(food);
            step('pounce');
            brain.say(`Pouncing on the ${food.label}`, WHY.pounce);
          } else {
            octopus.settle();
            step('grab');
            plan.arm = octopus.reachFor(food.position.clone(), 2, 'reach');
            brain.say(`Reaching for the ${food.label}`, WHY.approach);
          }
        } else {
          plan.repath -= dt;
          const creep = wary && flat < 8.5;
          if (plan.repath <= 0 || octopus.mode !== 'crawl') {
            plan.repath = 0.5;
            octopus.crawlTo(food.position.clone(), creep ? 'stalk' : 'crawl');
          }
          brain.say(creep ? `Stalking the ${food.label}` : `Crawling to the ${food.label}`, creep ? WHY.stalk : food.alive ? '' : WHY.approach);
        }
      } else if (plan.stage === 'chase') {
        if (!fleeing) step('approach');
        else if (octopus.mode !== 'chase') chase();
        else if (plan.clock > 1.6 && food.position.distanceTo(octopus.position) < 3.8) {
          octopus.strikeAt(food);
          step('strike');
          plan.slips = Math.random() < food.stamina * 0.95 - 0.1; // a fresh fish jinks clear
          plan.dodged = false;
          brain.say(`Striking at the ${food.label}`, WHY.strike);
        }
      } else if (plan.stage === 'strike') {
        if (plan.slips && !plan.dodged && plan.clock > 0.1) { food.dodge(octopus.position); plan.dodged = true; }
        if (!plan.slips && plan.clock > 0.35 && octopus.hasReached(food) && octopus.catchFood(food)) return false;
        if (plan.clock > 1.2 || octopus.mode !== 'strike') {
          plan.misses++;
          if (plan.misses >= 6) return giveUp('It got away too many times.');
          food.startle();
          octopus.hoverAt(octopus.position.clone());
          step('recover');
          brain.say(`Missed: the ${food.label} darts away`, WHY.missed);
        }
      } else if (plan.stage === 'recover') {
        food.startle();
        if (plan.clock > 0.9) chase();
      } else if (plan.stage === 'pounce') {
        if (octopus.mode === 'pounce') return false;
        const reach = Math.hypot(food.position.x - octopus.position.x, food.position.z - octopus.position.z);
        if (reach < 2.8 && food.position.y - octopus.position.y < 2.2 && octopus.catchFood(food)) return false;
        food.startle();
        octopus.endStrike();
        plan.misses++;
        if (plan.misses >= 4) return giveUp('It got away too many times.');
        step('approach');
        brain.say(`The ${food.label} got away`, 'It will try again.');
      } else if (plan.stage === 'climb') {
        const on = octopus.mode === 'climb' ? octopus.climbing.wall.side : null;
        if (!on || paneHolding(food, brain.world, on) !== on) { // it moved off
          if (octopus.mode === 'climb') octopus.parachute();
          step('approach');
          return false;
        }
        brain.say(`Climbing the glass after the ${food.label}`, WHY.climbAfter);
        if (plan.clock > 45) return giveUp('It could not get to it.');
        const away = food.position.distanceTo(octopus.position);
        if (away < 4.5) {
          if (plan.arm?.activity !== 'reach') plan.arm = octopus.reachFor(food.position.clone(), 2, 'reach');
          else plan.arm.target.copy(food.position);
          const touching = plan.arm?.nodes.some((node, joint) => joint > 8 && node.distanceTo(food.position) < food.radius + 0.55);
          if ((touching || away < 2.2) && octopus.catchFood(food)) return false;
        }
      } else if (plan.stage === 'grab') {
        const arm = plan.arm;
        if (octopus.mode === 'hover') octopus.hoverAt(food.position.clone().setY(food.position.y - 1.4));
        if (arm?.activity === 'reach') {
          arm.target.copy(food.position);
          const near = arm.nodes.some((node, joint) => joint > 8 && node.distanceTo(food.position) < food.radius + 0.55);
          if (near && octopus.catchFood(food)) return false;
        }
        if (plan.clock > 5) {
          if (flat < 4 && food.position.y - octopus.position.y < 3.5 && octopus.catchFood(food)) return false;
          step('approach');
        } else if (!arm || arm.activity !== 'reach') {
          plan.arm = octopus.reachFor(food.position.clone(), 2, 'reach');
        }
      }
      return false;
    },
  },

  // Up to something floating: squirt it away, wait for it to drift back, again.
  play: {
    start(brain, interest) {
      const floating = brain.world.rocks.filter((rock) => rock.thing?.toy && rock.thing.buoyancy !== 'sink');
      const rock = interest?.rock ?? (floating.length ? weightedPick(floating, (entry) => 0.1 + entry.novelty) : null);
      if (rock && brain.chooseTug(rock)) { brain.begin('tug', rock); return; } // pull it down instead
      brain.plan = rock ? { rock, stage: 'go', puffs: 0, wanted: 3 + Math.floor(Math.random() * 3), wait: 0, side: null } : null;
      brain.left = 60;
      if (rock) brain.say(`Going up to ${rock.name}`, rock.thing.note);
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      if (!plan || !brain.world.rocks.includes(plan.rock)) {
        if (octopus.mode === 'hover') octopus.parachute();
        return true;
      }
      const rock = plan.rock;
      const toy = rock.thing;
      brain.left -= dt;
      plan.wait -= dt;
      octopus.focus.copy(rock.center);
      // It holds a spot beside and below where the toy likes to be.
      if (!plan.side) {
        plan.side = new THREE.Vector3(octopus.position.x - toy.home.x, 0, octopus.position.z - toy.home.z);
        if (plan.side.lengthSq() < 0.1) plan.side.set(0, 0, 1);
        plan.side.normalize();
      }
      const spot = toy.home.clone().addScaledVector(plan.side, 2.8);
      spot.x = clamp(spot.x, -TANK.width / 2 + 3, TANK.width / 2 - 3);
      spot.z = clamp(spot.z, -TANK.depth / 2 + 3, TANK.depth / 2 - 3);
      spot.y = clamp(toy.home.y - 1.8, brain.world.surfaceHeight(spot.x, spot.z) + 1.4, TANK.height - 2.5);
      octopus.hoverAt(spot);
      const near = octopus.position.distanceTo(spot) < 1.6;
      const back = Math.hypot(rock.center.x - toy.home.x, rock.center.z - toy.home.z) < 1.4;
      if (plan.stage === 'go' && near) plan.stage = 'ready';
      if (plan.stage === 'ready' && near && back && plan.wait <= 0 && !toy.dragged) {
        brain.things.squirt(octopus, toy);
        plan.puffs++;
        plan.wait = 2.5;
        plan.stage = 'watch';
        brain.say(`Squirting ${rock.name} away`, toy.note);
      } else if (plan.stage === 'watch') {
        if (Math.random() < dt * 0.8) octopus.reachFor(rock.center.clone(), 0.6, 'playing');
        if (plan.wait <= 0) { plan.stage = 'ready'; brain.say(`Waiting for ${rock.name} to drift back`, toy.note); }
      }
      if ((plan.puffs >= plan.wanted && plan.stage === 'ready') || brain.left <= 0) {
        rock.novelty = Math.max(0, rock.novelty - 0.3);
        octopus.parachute();
        return true;
      }
      return false;
    },
  },

  // Through the slit between the two tall stones.
  squeeze: {
    start(brain) {
      const octopus = brain.octopus;
      const direction = octopus.position.z > GAP.z ? -1 : 1;
      const entry = new THREE.Vector3(GAP.x, 0, GAP.z - direction * GAP.run);
      entry.y = brain.world.floorHeight(entry.x, entry.z);
      brain.plan = { stage: 'go', direction, entry };
      brain.left = 45;
      octopus.focus.set(GAP.x, 1, GAP.z + direction * 3);
      octopus.crawlTo(entry);
      brain.say('Going to the narrow gap');
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      brain.left -= dt;
      if (plan.stage === 'go') {
        octopus.focus.set(GAP.x, 1, GAP.z + plan.direction * 3);
        const off = Math.hypot(octopus.position.x - plan.entry.x, octopus.position.z - plan.entry.z);
        if (off < 1.1 && octopus.mode !== 'land') { octopus.startSqueeze(plan.direction); plan.stage = 'through'; }
        else if (octopus.mode === 'settle') octopus.crawlTo(plan.entry);
        return brain.left <= 0;
      }
      if (octopus.mode !== 'squeeze') return true;
      brain.say(octopus.passage.clock < 3.6 ? 'Reaching through the gap first' : 'Squeezing through', WHY.squeeze);
      return false;
    },
  },

  // Up the front glass, then lets go.
  climb: {
    start(brain) {
      const octopus = brain.octopus;
      const spot = new THREE.Vector3(clamp(octopus.position.x, 8 - TANK.width / 2, TANK.width / 2 - 8), 0, TANK.depth / 2 - 2.4);
      spot.y = brain.world.floorHeight(spot.x, spot.z);
      brain.plan = { stage: 'go', spot };
      brain.left = 70;
      octopus.focus.copy(brain.viewer);
      octopus.crawlTo(spot);
      brain.say('Going to the front glass');
    },
    update(brain, dt) {
      const { octopus, plan } = brain;
      brain.left -= dt;
      octopus.focus.copy(brain.viewer);
      if (plan.stage === 'go') {
        const off = Math.hypot(octopus.position.x - plan.spot.x, octopus.position.z - plan.spot.z);
        if (off < 1.2 && octopus.mode !== 'land') { octopus.startClimb(); plan.stage = 'up'; }
        else if (octopus.mode === 'settle') octopus.crawlTo(plan.spot);
        return brain.left <= 0;
      }
      if (octopus.mode === 'climb') { brain.say('Climbing the glass with its suckers', WHY.climb); return false; }
      brain.say('Letting go and drifting down');
      return octopus.mode !== 'land' || brain.left <= 0;
    },
  },

  swim: {
    start(brain) {
      const octopus = brain.octopus;
      let spot = randomSandSpot(brain.world, 5);
      for (let attempt = 0; attempt < 8 && spot.distanceTo(octopus.position) < 11; attempt++) spot = randomSandSpot(brain.world, 5);
      brain.left = 25;
      brain.say('Jetting across the tank');
      octopus.focus.copy(spot);
      octopus.swimTo(spot);
    },
    update(brain, dt) {
      brain.left -= dt;
      if (brain.octopus.mode === 'land') brain.say('Drifting down with its web spread');
      return (brain.octopus.mode === 'settle') || brain.left <= 0;
    },
  },
};

class Brain {
  // `fresh` is false when other octopuses are already at work in the tank, so
  // that what they remember of the things in it is left alone.
  constructor(octopus, world, things, { fresh = true } = {}) {
    this.octopus = octopus;
    this.world = world;
    this.things = things;
    octopus.things = things;
    this.noHunt = 0;           // seconds it leaves food alone, to do what you asked
    this.note = '';
    this.noteLeft = 0;
    this.viewer = new THREE.Vector3(0, 8, 30);
    this.order = 'roam';       // 'roam', 'rest', 'crawl', 'swim' or 'reach'
    this.doing = '';
    this.left = 0;
    this.current = null;
    this.mood = null;          // a skin mood set by what it is doing
    this.calmFor = 0;          // seconds until it can be startled again
    this.lookClock = 0;
    this.lookAt = null;        // something it means to go and see when it is free
    this.wants = null;         // which food it will go for (null: any)
    for (const { thing } of fresh ? world.rocks : []) { // a new one has handled nothing yet
      if (thing) Object.assign(thing, { handledAt: undefined, outOfReach: undefined, played: undefined });
    }
    this.begin('watch');
  }

  say(text, why = '') { this.doing = text; this.why = this.noteLeft > 0 ? this.note : why; }

  // Something you have just put in the tank.
  noticeModel(entry) {
    if (this.current === 'hunt' || this.octopus.meal) return;
    this.order = 'roam';
    this.octopus.excitement = 1;
    this.begin('visit', { name: entry.name, rock: entry, point: entry.center });
  }

  // You dropped food in. If it is hungry it goes after it whatever you last asked.
  noticeFood() {
    this.noHunt = 0;
    if (this.octopus.hunger <= 0.15) this.say('Noticed the food, but it is full', WHY.full);
  }

  begin(name, detail) {
    this.leave();
    this.current = name;
    this.octopus.situationNow = BEHAVIOURS[name].situation ?? null;
    BEHAVIOURS[name].start(this, detail);
  }

  // Tidies up after whatever it was doing: lets go of things, stands up again.
  leave() {
    BEHAVIOURS[this.current]?.stop?.(this);
    this.mood = null;
    Object.assign(this.octopus, { raise: 0, openFront: 0, crouch: 0, faceOn: false, shutting: 0, situationNow: null });
  }

  // Used before it is replaced by another individual.
  halt() {
    this.leave();
    this.current = null;
  }

  choose() {
    const octopus = this.octopus;
    const activity = this.activity();
    const can = {
      play: () => this.world.rocks.some((rock) => rock.thing?.toy && rock.thing.buoyancy !== 'sink'),
      carry: () => !!this.pickCarry(),
      den: () => { const wall = this.wall(); return wall.empty.length > 0 && wall.loose.length > 0; },
      puzzle: () => !!this.shutBox(),
      await: () => octopus.memory.spot >= 0.6 && octopus.hunger > 0.45,
      sleep: () => octopus.hunger < 0.8,
    };
    // Restless times of day favour doing things; quiet ones favour rest and sleep.
    const weighted = Object.entries(octopus.profile.behaviours)
      .filter(([name]) => name !== this.current && BEHAVIOURS[name] && (!can[name] || can[name]()))
      .map(([name, weight]) => ({
        name,
        weight: name === 'rest' || name === 'sleep' ? weight / activity
          : name === 'puzzle' && octopus.hunger > 0.45 ? weight * 2 : name === 'watch' ? weight : weight * activity,
      }));
    return weighted.length ? weightedPick(weighted, (habit) => habit.weight).name : 'rest';
  }

  command(order) {
    this.order = order;
    this.lookAt = null;
    // Hunger wins over resting; anything you ask it to go and do comes first for a while.
    this.noHunt = order === 'roam' ? 0 : order === 'rest' || order === 'sleep' ? 4 : 20;
    if (this.octopus.meal) {
      this.note = 'It will do that when it has finished eating.';
      this.noteLeft = 6;
      return;
    }
    this.octopus.armsDoIdle();
    this.octopus.gait = 'crawl';
    if (order === 'roam') this.begin('explore');
    else if (order === 'rest') this.begin('rest');
    else if (order === 'swim') this.begin('swim');
    else if (['squeeze', 'climb', 'den', 'carry', 'sleep', 'hide', 'blend'].includes(order)) this.begin(order);
    else if (order === 'crawl') this.crawlSomewhere();
    else if (order === 'reach') { this.begin('rest'); this.say('Reaching out'); this.reachClock = 0; }
  }

  crawlSomewhere() {
    const octopus = this.octopus;
    let spot = randomSandSpot(this.world);
    for (let attempt = 0; attempt < 8 && spot.distanceTo(octopus.position) < 7; attempt++) spot = randomSandSpot(this.world);
    octopus.focus.copy(spot);
    this.leave();
    octopus.crawlTo(spot);
    this.current = 'crawl';
    this.say('Crawling');
  }

  // You clicked somewhere: it is curious and comes to see.
  callTo(point, rock) {
    if (this.octopus.meal) {
      this.note = 'It is busy eating.';
      this.noteLeft = 3;
      return;
    }
    this.noHunt = 8;
    this.order = 'roam';
    this.octopus.armsDoIdle();
    this.octopus.excitement = 1;
    this.begin('visit', rock ? { name: rock.name, rock, point: rock.center } : { name: 'where you pointed', point: point.clone() });
  }

  // What it goes back to after a hunt.
  resume() {
    this.noHunt = Math.max(this.noHunt, 4); // a moment to digest
    if (['swim', 'den', 'carry', 'sleep', 'hide', 'blend'].includes(this.order)) this.begin(this.order);
    else if (this.order === 'crawl') this.crawlSomewhere();
    else {
      this.begin('rest');
      if (this.order === 'reach') this.reachClock = 0;
    }
  }

  update(dt) {
    this.watchFright(dt);
    const octopus = this.octopus;
    octopus.ink = Math.min(octopus.profile.ink.clouds, octopus.ink + dt / octopus.profile.ink.refillSeconds);
    this.decide(dt);
    octopus.mood = this.moodNow();
  }

  decide(dt) {
    const octopus = this.octopus;
    this.noHunt = Math.max(0, this.noHunt - dt);
    this.noteLeft = Math.max(0, this.noteLeft - dt);
    const occupied = octopus.mode === 'squeeze' || octopus.mode === 'climb'; // finishes that first
    const errand = this.order === 'squeeze' || this.order === 'climb';
    if (this.current !== 'hunt' && !octopus.meal && !occupied && !errand && this.noHunt <= 0 && octopus.hunger > 0.15) {
      const food = this.things.tempting(octopus.position, this.wants, octopus);
      if (food) this.begin('hunt', food);
    }
    if (this.current === 'hunt') {
      if (BEHAVIOURS.hunt.update(this, dt)) this.resume();
      return;
    }
    if (this.order === 'reach') {
      octopus.focus.copy(this.viewer);
      this.reachClock -= dt;
      if (this.reachClock <= 0) {
        this.reachClock = (3 + Math.random() * 1.5) / octopus.speedFor('reach') * 1.3;
        const arm = pickFrom(octopus.arms);
        const radial = octopus.radial(arm.angle, new THREE.Vector3());
        const spot = octopus.position.clone().addScaledVector(radial, arm.length * 0.85);
        spot.y += Math.random() * 3.5 - 0.3;
        this.world.collide(spot, 0.3);
        arm.start('reach', { target: spot, duration: 0.9 });
      }
    } else if (this.order === 'crawl') {
      if (octopus.mode !== 'crawl') this.crawlSomewhere();
    } else if (this.order === 'swim') {
      if (BEHAVIOURS.swim.update(this, dt)) this.begin('swim');
    } else if (['squeeze', 'climb', 'den', 'carry'].includes(this.order)) {
      // One job, then back to roaming. (A puzzle or toy may have caught its eye.)
      if (BEHAVIOURS[this.current]?.update(this, dt)) { this.order = 'roam'; this.begin('rest'); }
    } else if (BEHAVIOURS[this.current]?.update(this, dt)) {
      this.next();
    }
  }
}

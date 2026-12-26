# Adding an animal (and a food)

A new kind of animal lives entirely in `src\creatures\<kind>\`. A new food is one file in
`src\food\`. `node build.js` picks both up by itself. No shared file needs an edit.

The whole contract is below. A working example that the tests build is
`tests\fixtures\creatures\blob\10_kind.js`; read it beside this.

## 1. Files and names

- Every `.js` file in `src\creatures\<kind>\` is joined in name order and wrapped in one
  `{ }` block: names inside one folder cannot clash with another's. Number them
  (`10_kind.js`, `20_look.js`). No `import`, no `export`.
- The whole app is one module. You can use `THREE`, `TANK`, `TAU`, `clamp`, `lerp`, `ease`,
  `smooth`, `noise1`, `seededRandom`, `AXIS_UP`, `makeFlatMaterial`, `makeOutlineMaterial`,
  `fillAttribute`, `shiftColour`, `foodPart`, `randomSandSpot(world, margin)`,
  `flatGap(a, b)`, `hungerWord(hunger)`, `regardOf`, `Creature`, `registerCreature`.
- Do not rely on another animal's folder: it may be left out of a build.

## 2. registerCreature({...})

| Field | Meaning |
|---|---|
| `kind` (needed) | short id, the folder's name: `'squid'` |
| `name` (needed) | shown to the user: `'Bigfin reef squid'` |
| `create` (needed) | `(cast, record, at) => new SquidCreature(cast, record, at)` |
| `plural` | default `name + 's'` |
| `order` | place in the lists (octopus is 1); default 10 |
| `group`, `groupWord` | one press of "Add" puts in this many together (`group: 6, groupWord: 'school'`); default 1. They show as one line, are removed together, and take the same orders |
| `variants` | species within the kind: `[{ id, name, latin }]` or a function returning it; default one |
| `orders` | the order buttons: `[{ id, label, title? }]`; `id: 'roam'` first |
| `regards` | what it thinks of others: `{ octopus: 'threat', squid: 'neutral', food: 'prey', snail: 'neutral' }`; values `'prey'`, `'threat'`, `'rival'`, `'neutral'`. `food` covers every food not named |
| `seenBy` | what others think of it, when they do not say: `{ octopus: 'prey' }` |
| `regard(creature, otherKind, other)` | optional function for rules that depend on size or hunger; return a value or `undefined` |
| `water` | what it can stand: `{ temperature: [low, high], salinity: [low, high] }` in degrees C and parts per thousand, or `(creature) => ...`; leave out for any water |
| `traits` | the sliders: see section 8; `(variant) => [...]` allowed |
| `sources` | `{ key: 'where a range comes from' }`, shown under the sliders |
| `records` | only if saving needs more than section 8 gives |

## 3. The class: `extends Creature`

`constructor(cast, record, at) { super(cast, 'squid', record); ... }` then set:
`this.radius`, `this.position` (copy `at`), `this.lastPosition` (copy `at`), and add your
meshes to `this.scene`. `this.record` is the individual; keep your own state on `this`.

Already there: `cast`, `scene`, `world`, `things`, `kind`, `def`, `name`, `position`,
`velocity`, `lastPosition`, `radius`, `mode`, `gait`, `order`, `doing`, `why`, `pushable`,
`speedShare`, `health` (1 = unhurt, heals by itself), `strain` (0 to 1, harm done by wrong
water), `fighting`.

Set `mode` to `'swim'`, `'chase'`, `'pounce'` or `'strike'` when moving fast (prey notices
from further off), `gait = 'stalk'` while creeping. Keep `velocity` true. Set
`pushable = false` while it is holding on to something.

Every step (1/60 s), in this order, for all animals: `remember()`, then fights, health,
water, `think(dt)`; then food and toys move; then `update(dt)`; then animals are pushed
apart with `shove(offset)`. Time is `this.cast.clock`.

| Method | Override to |
|---|---|
| `think(dt)` | decide |
| `update(dt)` | move; carry held food |
| `draw(amount)` | place meshes: `this.mesh.position.lerpVectors(this.lastPosition, this.position, amount)` (0 to 1 between the last two steps) |
| `restore()` | undo anything `draw` changed that the next step needs |
| `see(viewer)` | where the person watching is (every frame) |
| `halt()` | let go of everything it holds (it is leaving) |
| `dispose()` | take its meshes out of the scene and free geometry |
| `activity()` | one word others can see: `'resting'`, `'hunting'`, `'eating'`, ... |
| `get focusPoint` | where "Follow" looks |
| `get bodySpheres` | `[{ center, radius }]` for clicks, pushing food and toys |
| `shadowBlobs()` | `THREE.Vector4(x, y, z, radius)` list; default from bodySpheres |
| `stirPoints()` | `[{ key, point, radius }]` points that stir the sand; `point` is a Vector3, `key` an object that stays the same from step to step (the vector itself will do) |
| `nearness(spot)` | distance from its nearest part (small tank life reacts) |
| `status()` | `{ doing, why, pace, learnt }`, the words in the status panel; `why` is the real-life reason, plain words |
| `saveState()` | plain data to keep (hunger, memory). Read it back in the constructor from `record.state` |
| `command(order)` | one of your `orders`; set `this.order` |

What you do to the tank (all optional): `noticeFood(food)`, `noticeModel(entry)` (a toy,
puzzle or model just dropped in or filled), `callTo(point, rock)` (clicked), `tapped(spot)`
(on the glass), `heardSignal()` (feeding lamp), `scare(from, level, what)` (level 1 is a big
fright), `playNow()`, `holdsFood(food)` and `dropFood()` (the user drags or removes the
food you hold), `forget(entry)` (a thing you work on is being changed), `watchesPointer()`
and `watchPointer(spot)`, `setSpeed(share)`.

Show what it is doing in the body itself; `status()` words come second.

### The smallest kind that works

`src\creatures\dab\10_kind.js`. It wanders; add eating, fleeing and fighting as the example
in `tests\fixtures` does.

```js
class DabCreature extends Creature {
  constructor(cast, record, at) {
    super(cast, 'dab', record);
    this.radius = 0.6;
    this.position.copy(at);
    this.lastPosition.copy(at);
    this.goal = at.clone();
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(this.radius, 12, 8), makeFlatMaterial('#c9a25e', { caustics: 0.25 }));
    this.mesh.position.copy(at);
    this.scene.add(this.mesh);
  }

  think(dt) {
    if (this.fighting) return;                      // the fight moves it
    if (this.doing && this.position.distanceTo(this.goal) > 1) return;
    this.goal.copy(randomSandSpot(this.world, 3)).y += 1;
    this.doing = 'Wandering';
  }

  update(dt) {
    if (this.fighting) return;
    const step = new THREE.Vector3().subVectors(this.goal, this.position).clampLength(0, this.speedShare * dt);
    this.position.add(step);
    this.velocity.copy(step).divideScalar(dt);
    this.world.keepIn(this.position, this.radius);
  }

  draw(amount) { this.mesh.position.lerpVectors(this.lastPosition, this.position, amount); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}

registerCreature({
  kind: 'dab',
  name: 'Dab',
  order: 80,
  create: (cast, record, at) => new DabCreature(cast, record, at),
  orders: [{ id: 'roam', label: 'Roam freely' }],
  water: { temperature: [5, 20], salinity: [20, 38] },
});
```

## 4. Sensing others

`this.cast.around(this, range)` returns, nearest first:
`{ creature, kind, name, position, size, activity, health, distance, regard, regardsMe }`.
`this.cast.ofKind('squid')`, `this.cast.groupOf(this)` (the school), `this.cast.members`.

## 5. Food

- Choose: `this.things.tempting(this.position, (food) => regardOf(this, food.kind) === 'prey', this)`
  gives the nearest free piece it eats, or null. Stop wanting food when `strain > 0.5` (ill).
  Ask again each step; `this.things.food` is every piece.
- Take: `this.things.claim(food, this)` is false if another has it. While you hold it you set
  `food.position` each step (it does not move by itself). `food.struggle` (0 to 1) makes a
  live one thrash. `this.things.letGo(food)` drops it.
- Strike that misses: `food.dodge(this.position)`, `food.startle()`.
- Eaten: `food.dispose()` and take `food.spec.meal` off your hunger. Leftovers:
  `this.things.addScrap(part, { lift, push })`.
- Leave it to another for a while: `this.things.shun(food, this, seconds)`.
- `food.alive`, `food.present`, `food.spec`, `food.flees`. A live one may move, crawl or swim
  while you hunt it: never aim at where it was.
- `tempting()` passes over food higher than 7 units unless it is a live swimmer or, when the
  asker is the octopus, something holding on to rock or glass: it climbs for that, however
  high. The other animals leave what has climbed that high.

## 6. Rocks, objects, plants, glass, water

Ask through `this.world` (file `32_scenery.js`) **every time**. Objects fall, tip over, lie on
their sides, stack, float, sink, lose lids and are taken out; the tank can be resized.
**Never keep an object's place, never assume it is upright or still, never write a tank size
as a number** (use `TANK.width`, `TANK.depth`, `TANK.height` or `world.bounds()`).

| Call | Gives |
|---|---|
| `solids()` | every solid thing now: `{ name, center, radii, thing?, turn? }` |
| `solidKind(entry)` | `'rock'` or `'object'` |
| `gapTo(entry, point, normal?)` | how far outside it (negative inside); honours `entry.turn` |
| `blockedBy(point, radius, skip?)` | the solid a ball there would be inside, or null |
| `nearestSurface(point, { skip, glass, solids })` | `{ gap, normal, on: 'sand'\|'glass'\|'rock'\|'object', entry }` |
| `floorHeight(x, z)`, `surfaceHeight(x, z)` | the sand; whatever you would stand on |
| `shelters(size, from)` | places to tuck in: `[{ point, normal, name, kind, entry }]` |
| `plants()` | `[{ name, center, radius, height }]` (placed plants go in `world.placedPlants`) |
| `inTank(point, radius)`, `keepIn(point, margin)` | stay in the water |
| `newCrawler(at, { lift, heading })`, `crawl(crawler, distance, dt, { glass, sink })` | walk on sand, up rocks and objects and on the glass |
| `water()` | `{ id, name, temperature, salinity }` |

A crawler is plain data `{ position, normal, heading, lift, on, entry }`. Call `crawl` every
step (distance 0 to stay put), turn it by rotating `heading` about `normal`, then copy
`position` to yours and point your model's up to `normal`. It returns `on`.

Water presets: `cold` 11 C salt 34, `mild` 18 C salt 36 (default), `warm` 25 C salt 35,
`river` 18 C salt 25. Outside your `water` range the shared code harms the animal slowly
(`strain` rises, `health` falls), and shows the plain notice by itself; it recovers in
good water. You only need to stop it eating and make it look ill past `strain > 0.5`.

## 7. Fights

The shared code runs the order (`34_fights.js`); each kind supplies its own moves. Start one
with `this.cast.startFight(this, other, times?)` (null if either is not free). Both get
`fighting` set; `think` and `update` still run, so do nothing else while `this.fighting`.

Phases: approach (10 s at most), display (3 s), clash (8 s), then part or eat.

| Method | Does |
|---|---|
| `canFight()`, `stillFighting()` | free to start; false ends it |
| `fightStart(other, fight)` | drop what it was doing |
| `fightApproach(other, dt)` | come closer; true when close enough |
| `fightDisplay(other, dt, clock)` | threat display |
| `fightWilling(other)` | false = backs down (prey cannot) |
| `fightStrength()` | about 1 for a middling octopus |
| `fightAttack(other, dt, clock)` | strike or grapple; return the harm done this step |
| `hurt(harm, by)` | take it (show the injury) |
| `givesUp(other)` | true = retreats |
| `escapes(hunter, dt)` | as prey: true if it breaks away now |
| `fightRetreat(other, dt, clock)` | get away (ink, jet); true when away |
| `fightEat(other, dt, clock)` | eat it; true when done. It is then removed |
| `fightOver(outcome, other, fight)` | `'avoided'`, `'backed down'`, `'retreated'`, `'eaten'`, `'drawn'`, `'broken off'`; `fight.winner` |
| `squareUp(other)`, `giveWay(other)` | a rival warns, or keeps out of the way, without a fight |

Who is big enough to take whom goes by weight: `weightOf(creature)` and
`muchSmaller(one, other)` (under half the weight) in `34_fights.js`. A kind that eats other
animals should say `'prey'` only then, and may set `this.eatSeconds` for a long meal.

An animal is only eaten when the other regards it as `'prey'`. The octopus's own manners
(`creatures\octopus\20_manners.js`) act on what it regards as `threat`, `rival` or `prey`,
so a new kind gets them by declaring `seenBy: { octopus: ... }`.

## 8. Traits, saving and the "Your ..." panel

A trait: `{ key, group, label, min, max, step, usual, spread, basis, from?, low, high, show? }`
or with `choices` and `words(value)`. `basis` is `'source'`, `'seen'` or `'guess'`: say
honestly which. Seed 0 is the textbook animal. Values arrive in `record.traits`.

Saving, loading, files, names and the sliders then work by themselves. Moving a slider
rebuilds the animal (your constructor again). A kind may give its own
`records: { format, variantOf, traits, fresh, clean, capture, describe, change?, learnt? }`
(see `creatures\octopus\10_kind.js`); `change(creature, trait)` returning false means it was
applied without rebuilding, `learnt(creature)` is a line for the panel.

## 9. A new food

`src\food\<name>.js`, joined in a `{ }` block of its own:

```js
registerFood('snail', {
  name: 'snail', order: 5, radius: 0.4, rest: 0.15, meal: 0.25,
  walk: 0.1, flee: 0, eatSeconds: 8,            // speeds in tank units a second
  crawls: true,                                 // over sand, rocks, things and glass
  eaters: ['octopus', 'mantis'],                // only these want it
  build(group, paint, outline) {                // meshes into `group`; paint(colour) greys a dead one
    foodPart(group, new THREE.SphereGeometry(0.3, 12, 8), paint('#8a6a45'), outline);
    return [];                                  // limbs to swing: [{ part, axis, rest, swing, phase }]
  },
});
```

Also: `button` (label), `scale`, `dead(food)` or `deadTurn`, `animate(food, dt)` (replaces
the limb swinging; use it for body motion and behaviour of the look), `move(food, dt,
threats, rest)` (replaces the walking or swimming), `setGap(food, gap)` (how a shell opens),
`swims`, `darts`, `sideways`. For the octopus: `meals: { live: [stages], dead: [stages] }`
from `65_meals.js`, `workedInFront`, `pounce`, `biteSeconds`, `discardWords`, `words`.
Without `eaters`, whoever has `regards.food: 'prey'` eats it. A live food flees only the
animals that eat it.

## 10. Building and testing

- `node build.js` writes the app. While working, build and test a copy of your own:
  `OCTO_OUT=<scratch>\app.html node build.js`, then set `OCTO_APP=<scratch>\app.html`.
  `OCTO_SKIP=squid,snail` leaves folders or food files out; `OCTO_EXTRA=tests\fixtures`
  builds in the example animal.
- One browser test at a time on this computer:
  `python -I tests\run_locked.py tests\<test>.py [names]`, with `OCTO_SCRATCH` set to your
  own scratch folder.
- In the browser console: `tank.addGroup('squid')`, `tank.selected`, `tank.cast`,
  `tank.world.setWater('river')`, `tank.advance(10)`.

// Larger tanks: a choice of sizes in the menu. Most of the app reads TANK when it
// needs it and follows by itself; what was put in place once, when the tank was
// built, is moved or made again here. One unit is about 10 cm.

const TANK_SIZES = {
  standard: { name: 'Standard: 3.2 m long', width: 32, depth: 22, height: 14 },
  large: { name: 'Large: 4.4 m long', width: 44, depth: 30, height: 16 },
  huge: { name: 'Huge: 6 m long', width: 60, depth: 40, height: 18 },
};
const SIZE_STORE = 'octopusTankSize';
// Which of them this is. An older saved tank says nothing: it is the standard one.
const sizeId = (size) => Object.keys(TANK_SIZES)
  .find((id) => ['width', 'depth', 'height'].every((side) => TANK_SIZES[id][side] === size?.[side])) ?? 'standard';

// Rocks and weed for the ground a larger tank has beyond the standard one, which
// stays laid out as it always was (the den, the narrow gap and the rest).
const SIZE_ROCKS = {
  large: [
    { name: 'the far rock', at: [-18.4, -9.6], radii: [2.4, 2.6, 2.2], color: '#5f6a7a' },
    { name: 'the side stones', at: [18.8, -4.5], radii: [2.0, 1.4, 1.8], color: '#566374' },
    { name: 'the long rock', at: [18.6, 7.4], radii: [1.8, 1.1, 2.8], color: '#66707e' },
    { name: 'the corner rock', at: [-17.8, 10.8], radii: [2.2, 1.6, 1.9], color: '#6b6078' },
  ],
  huge: [
    { name: 'the far rock', at: [-24, -13], radii: [3.0, 3.4, 2.8], color: '#5f6a7a' },
    { name: 'the side stones', at: [23.5, -7], radii: [2.6, 1.8, 2.4], color: '#566374' },
    { name: 'the long rock', at: [24, 10.5], radii: [2.2, 1.2, 3.2], color: '#66707e' },
    { name: 'the corner rock', at: [-22.5, 12], radii: [2.8, 2.0, 2.4], color: '#6b6078' },
    { name: 'the back wall rocks', at: [-6, -15.5], radii: [3.2, 2.4, 2.2], color: '#5a7268' },
    { name: 'the low stone', at: [14, 14], radii: [1.6, 1.2, 1.5], color: '#8a7a70' },
    { name: 'the lone stone', at: [-22, 0], radii: [1.4, 1.0, 1.6], color: '#7a6a66' },
    { name: 'the middle stones', at: [13, -14], radii: [2.0, 1.6, 1.7], color: '#66707e' },
  ],
};
const SIZE_WEED = {
  large: [[-20, -12.8], [-19.4, -12], [20, -13], [20.4, 11.6], [-3, -13.4], [-20.4, 4]],
  huge: [[-28, -17.8], [-26.6, -18.4], [28, -17.6], [26.8, -18.4], [27.8, 3], [-27.6, 6], [-28, -4],
    [6, -18], [7.4, -18.4], [-14, -18], [19, -17.8], [-13, 16.4]],
};
const SIZE_SEED = 9100;   // seeds from here up mark the weed that came with a size

// The camera views: of the standard tank, and pulled back for a bigger one.
const SIZE_VIEWS = {
  front: { from: [0, 12.4, 27.6], to: [0, 1.9, 0] },   // a little low, to show the sand bed
  side: { from: [31, 11.4, 2], to: [0, 1.9, 0] },
  otherSide: { from: [-31, 11.4, 2], to: [0, 1.9, 0] },
  top: { from: [0, 38, 4], to: [0, 0, 0] },
};
function fitViews() {
  const scale = tankScale();
  for (const [name, view] of Object.entries(SIZE_VIEWS)) VIEWS[name] = { from: view.from.map((value) => value * scale), to: view.to };
  controls.maxDistance = 75 * scale;
}

function fitRocks(id) {
  for (const rock of [...world.rocks]) {
    if (!rock.sizeExtra) continue;
    world.removeRock(rock);
    rock.mesh.geometry.dispose();
    rock.rim.geometry.dispose();
    rock.mesh.material.dispose();
  }
  const made = (SIZE_ROCKS[id] ?? []).map((spec, place) => Object.assign(world.makeRock(spec, ROCKS.length + place), { sizeExtra: true }));
  algae.lookRound();
  for (const rock of made) algae.rocks.get(rock)?.seed(algae.random, 0.8); // they have been there a while too
}

// The worms and the tiny shrimp live along the walls: they go out with them.
function fitLife() {
  const moved = (base) => {
    const x = base.x * TANK.width / 32;
    const z = base.z * TANK.depth / 22;
    return new THREE.Vector3(x, base.y + world.floorHeight(x, z) - world.floorHeight(base.x, base.z), z);
  };
  for (const worm of tankLife.worms ?? []) {
    worm.group.userData.home ??= { base: worm.group.position.clone(), tall: worm.top.y - worm.group.position.y };
    const { base, tall } = worm.group.userData.home;
    worm.group.position.copy(moved(base));
    worm.top.copy(worm.group.position).y += tall;
  }
  for (const prawn of tankLife.shrimp ?? []) {
    if (!prawn.home) continue;
    prawn.group.userData.base ??= prawn.home.clone();
    prawn.home.copy(moved(prawn.group.userData.base));
    prawn.group.position.copy(prawn.home);
    prawn.goal?.copy(prawn.home);
  }
}

// The extra weed of the old size goes (unless you have moved it, or a crayfish
// has pulled it up); the new size's comes.
function fitWeed(was, now) {
  for (const plant of [...planted]) {
    const spot = SIZE_WEED[was]?.[plant.seed - SIZE_SEED];
    if (spot && !plant.loose && plant.kind.kind === 'weed clump' && Math.hypot(plant.x - spot[0], plant.z - spot[1]) < 1.5) removePlant(plant);
  }
  (SIZE_WEED[now] ?? []).forEach(([x, z], place) => addPlant('weed clump', { x, z, seed: SIZE_SEED + place }, true));
}

// Brings a spot of the old tank into the new one. What was up by the surface stays
// there; what clings to the glass goes with the glass.
function refitPoint(point, old, { margin = 0.5, clings = false } = {}) {
  const high = point.y > world.floorHeight(point.x, point.z) + 1.2;
  for (const [axis, was, now] of [['x', old.width / 2, TANK.width / 2], ['z', old.depth / 2, TANK.depth / 2]]) {
    const off = was - Math.abs(point[axis]);
    if (clings && off < 1.2) point[axis] = Math.sign(point[axis]) * (now - Math.max(0.1, off));
    else if (Math.abs(point[axis]) > now - margin) point[axis] = Math.sign(point[axis]) * (now - margin);
  }
  if (high && point.y > old.height - 3) point.y += TANK.height - old.height;
  point.y = Math.min(point.y, TANK.height - 0.4);
  return point;
}

function refitContents(old) {
  // (The snails and the starfish that live here are not in things.food.)
  for (const food of [...things.food, ...tankLife.snails, ...tankLife.stars]) {
    // The cover or film it was making for was in the old tank: it looks for others,
    // and a shrimp grazing on a pane lets go and goes with the glass.
    const clings = food.crawler?.on === 'glass' || !!food.film?.cling;
    if (food.cover) endCover(food);
    leaveGlass(food);
    if (food.film) food.film.target = null;
    if (food.held || food.boxed) continue;
    refitPoint(food.position, old, { clings });
    food.crawler?.position.copy(food.position);   // or it would go back where it was
  }
  for (const member of cast.members) {
    const at = member.position;
    const clings = at.y > world.floorHeight(at.x, at.z) + 1.2 && (old.width / 2 - Math.abs(at.x) < 1.2 || old.depth / 2 - Math.abs(at.z) < 1.2);
    const shift = refitPoint(at.clone(), old, { margin: 1.5, clings }).sub(at);
    at.add(shift);
    if (member.crawler && member.crawler.position !== at) member.crawler.position.add(shift);
    member.visit?.from.add(shift);   // on its way into a hide: from where it is now
    // A spot it had made its own may now be outside: it finds another.
    if (member.hide?.point && !world.inTank(member.hide.point, 0.5)) member.hide = null;
    if (member.home && member.homeSpot && !world.inTank(member.homeSpot(new THREE.Vector3()), 0.5)) member.home = null;
  }
  for (const model of things.models) {
    const center = model.entry.center;
    const before = center.clone();
    refitPoint(center, old, { margin: 0.8 });
    if (model.home) model.home.add(center.clone().sub(before));
  }
  for (const rock of world.rocks) { // your own moving of the tank's rocks is kept where it can be
    if (rock.thing || rock.sizeExtra) continue;
    if (Math.abs(rock.center.x) > TANK.width / 2 - rock.radii.x * 0.6 || Math.abs(rock.center.z) > TANK.depth / 2 - rock.radii.z * 0.6) {
      world.physics.fixRock(rock);
      world.moveRock(rock, rock.center.x, rock.center.z);
    }
  }
}

// Changes the size of the tank, keeping what is in it.
function chooseTankSize(id) {
  const size = TANK_SIZES[id];
  const was = sizeId(TANK);
  if (!size || was === id) return false;
  const old = { width: TANK.width, depth: TANK.depth, height: TANK.height };
  Object.assign(TANK, { width: size.width, depth: size.depth, height: size.height });
  SHARED.waterHaze.value = tankScale() - 1;
  world.physics.fit();
  world.buildFittings();
  addLightShafts(scene);
  refitContents(old);
  fitRocks(id);
  fitLife();
  fitWeed(was, id);
  for (const plant of planted) settlePlant(plant);
  fitViews();
  sandTrail.marks.length = 0;
  sandTrail.dust.length = 0;
  things.feeding.moveTo(things.feeding.position.x, things.feeding.position.z);
  sizeList.value = id;
  return true;
}

// ---- saved tanks keep their size ----
const captureBeforeSizes = captureTank;
captureTank = function () {
  return { ...captureBeforeSizes(), tank: { width: TANK.width, depth: TANK.depth, height: TANK.height } };
};
const restoreBeforeSizes = restoreTank;
restoreTank = function (data) {
  // The tank first, so that everything saved in it has its room.
  if (data?.app === 'octopus-tank' && (data.record || data.creatures) && Array.isArray(data.things)
    && chooseTankSize(sizeId(data.tank))) chooseView('front');
  return restoreBeforeSizes(data);
};

// ---- the menu ----
const sizeList = make('select', { id: 'tankSize' });
{
  sizeList.setAttribute('aria-label', 'Tank size');
  sizeList.title = 'A bigger tank keeps everything that is in it and gives it more room.';
  sizeList.append(...Object.entries(TANK_SIZES).map(([id, size]) => make('option', { value: id, textContent: size.name })));
  document.getElementById('waterFigures').after(make('h2', { textContent: 'Tank size' }), sizeList);
  sizeList.addEventListener('change', () => {
    if (!chooseTankSize(sizeList.value)) return;
    chooseView('front');
    try { localStorage.setItem(SIZE_STORE, sizeList.value); } catch { /* not allowed: not remembered */ }
  });
}

// The size you chose last time.
{
  let remembered = null;
  try { remembered = localStorage.getItem(SIZE_STORE); } catch { /* not allowed */ }
  fitViews();
  chooseTankSize(remembered);
  camera.position.fromArray(VIEWS.front.from);
  controls.target.fromArray(VIEWS.front.to);
}

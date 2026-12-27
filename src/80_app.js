// Screen, camera, controls and the main loop.
const holder = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
holder.appendChild(renderer.domElement);

const scene = new THREE.Scene();
{
  const paint = document.createElement('canvas');
  paint.width = 4;
  paint.height = 256;
  const brush = paint.getContext('2d');
  const blend = brush.createLinearGradient(0, 0, 0, 256);
  blend.addColorStop(0, '#0f3347');
  blend.addColorStop(1, '#071520');
  brush.fillStyle = blend;
  brush.fillRect(0, 0, 4, 256);
  scene.background = new THREE.CanvasTexture(paint);
}

const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 250);
camera.position.set(0, 12, 26);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2.4, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.09;
controls.minDistance = 7;
controls.maxDistance = 75;
controls.maxPolarAngle = Math.PI * 0.49;

function resize() {
  const width = holder.clientWidth || window.innerWidth;
  const height = holder.clientHeight || window.innerHeight;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  // Keep the whole tank in view on narrow windows.
  camera.fov = camera.aspect < 1.6 ? clamp(42 * 1.6 / camera.aspect, 42, 75) : 42;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// The arm speed slider is remembered between visits where the browser allows it.
const speedSlider = document.getElementById('speed');
const speedShown = document.getElementById('speedShown');
try { speedSlider.value = localStorage.getItem('octopusArmSpeed') ?? speedSlider.value; } catch { /* not allowed: keep 100% */ }

const world = new World(scene);
const things = new Things(scene, world);
const sandTrail = new SandTrail(scene, world);
const tankLife = new TankLife(scene, world);
const algae = new Algae(scene, world, things); // the film on rock and glass
addLightShafts(scene);
const cast = new Cast(scene, world, things); // the animals in the tank

// The octopus that the octopus-only controls act on: the chosen one if it is an
// octopus, else the first. Kept up to date by syncOctopus().
let speciesId = 'common';
let individual = 0;
let octopus = null;
let brain = null;
function syncOctopus() {
  const shown = cast.selected?.kind === 'octopus' ? cast.selected : cast.ofKind('octopus')[0];
  octopus = shown?.body ?? null;
  brain = shown?.brain ?? null;
  speciesId = shown?.record?.species ?? speciesId;
  individual = shown?.record?.seed ?? individual;
}

// A new octopus in place of the chosen (or first) one, or the first one of all.
function spawn(species, seed, record = newIndividual(species, seed)) {
  const old = cast.selected?.kind === 'octopus' ? cast.selected : cast.ofKind('octopus')[0];
  if (old) cast.replace(old, 'octopus', record);
  else cast.add('octopus', record, { at: cast.members.length ? null : new THREE.Vector3(0, 2, 2) });
}

// ---- which animals are in the tank, and the chosen one's controls ----
const make = (tag, props) => Object.assign(document.createElement(tag), props);
const speciesList = document.getElementById('species');
const animalList = document.getElementById('animals');
const kindList = document.getElementById('addKind');
const orderBox = document.getElementById('orders');

// The kinds (species) of the chosen animal.
function fillSpecies() {
  const def = cast.selected.def;
  speciesList.replaceChildren(...def.variantList().map((variant) => make('option',
    { value: variant.id, textContent: variant.latin ? `${variant.name} (${variant.latin})` : variant.name })));
  speciesList.value = def.records.variantOf(cast.selected.record);
  speciesList.ariaLabel = `Kind of ${def.name.toLowerCase()}`;
}

// The animals that can be added.
function fillKinds() {
  kindList.replaceChildren(...creatureKinds().map((def) => make('option', { value: def.kind, textContent: def.name })));
}

// One line for each animal, or for each group that came in together.
function fillAnimals() {
  const listed = new Set();
  const rows = [];
  for (const member of cast.members) {
    if (listed.has(member)) continue;
    const together = cast.groupOf(member);
    for (const one of together) listed.add(one);
    const name = together.length > 1 ? `${member.def.groupWord} of ${together.length} · ${member.def.plural}` : `${member.name} · ${member.def.name}`;
    const out = together.length > 1 ? `Take the ${member.def.groupWord} out of the tank` : `Take ${member.name} out of the tank`;
    const row = make('div', { className: 'animal' });
    row.append(
      make('button', {
        type: 'button', className: together.includes(cast.selected) ? 'pick on' : 'pick', textContent: name,
        title: 'Your orders and the panels are for the one chosen', onclick: () => { watchFood(null); cast.select(member); },
      }),
      make('button', {
        type: 'button', className: 'gone', textContent: '×', disabled: together.length >= cast.members.length,
        title: out, ariaLabel: out, onclick: () => cast.removeGroup(member),
      }));
    rows.push(row);
  }
  animalList.replaceChildren(...rows);
}

// What you tell the chosen one, those that came with it do too.
const chosenOnes = () => cast.groupOf(cast.selected);

// The order buttons come from what the chosen animal's kind registers.
let orderKind = null;
// A small food animal chosen to be watched (90_food_individuals.js), or null. Your
// orders still go to the chosen creature.
let watched = null;
function fillOrders() {
  const def = cast.selected.def;
  if (orderKind === def.kind) return;
  orderKind = def.kind;
  orderBox.replaceChildren(...def.orders.map((order) => {
    const button = make('button', { type: 'button', textContent: order.label, title: order.title ?? '' });
    button.dataset.order = order.id;
    button.addEventListener('click', () => { for (const one of chosenOnes()) one.command(order.id); showOrder(); });
    return button;
  }));
}
function showOrder() {
  for (const button of orderBox.children) button.classList.toggle('on', button.dataset.order === cast.selected.order);
}

function showCast() {
  syncOctopus();
  if (!cast.selected) return;
  const name = cast.selected.def.name;
  document.getElementById('kindTitle').textContent = name;
  document.getElementById('followWords').textContent = `Follow the ${name.toLowerCase()}`;
  fillSpecies();
  fillOrders();
  fillAnimals();
  showOrder();
}
cast.onChange(showCast);

cast.speedShare = speedSlider.value / 100;
spawn(speciesId, individual);
fillKinds();

function setSpeed() {
  speedShown.textContent = `${speedSlider.value}%`;
  cast.setSpeed(speedSlider.value / 100);
  try { localStorage.setItem('octopusArmSpeed', speedSlider.value); } catch { /* not allowed */ }
}
speedSlider.addEventListener('input', setSpeed);
setSpeed();

// ---- controls ----
// Another of the chosen animal (or group) in its place.
function swapChosen(variant, seed) {
  const chosen = cast.selected;
  if (chosen.kind === 'octopus') { spawn(variant ?? speciesId, seed ?? individual); return; }
  const together = chosenOnes();
  for (const one of together) {
    const fresh = one.def.records.fresh(variant ?? one.def.records.variantOf(one.record),
      together.length > 1 ? 1 + Math.floor(Math.random() * 99999) : seed ?? one.record.seed);
    if (one.record.group) fresh.group = one.record.group;
    cast.replace(one, one.kind, fresh);
  }
}
speciesList.addEventListener('change', () => swapChosen(speciesList.value));
document.getElementById('another').addEventListener('click', () => swapChosen(undefined, 1 + Math.floor(Math.random() * 9999)));
document.getElementById('addCreature').addEventListener('click', () => {
  const chosen = cast.selected;
  let variant = chosen.kind === kindList.value ? chosen.def.records.variantOf(chosen.record) : undefined;
  // A kind may pass over one the water does not suit, and give another.
  const { variantToAdd } = CREATURE_KINDS.get(kindList.value);
  if (variantToAdd) variant = variantToAdd(variant);
  watchFood(null);
  cast.select(cast.addGroup(kindList.value, { variant })[0]);
});

// ---- the water ----
const waterList = document.getElementById('water');
waterList.replaceChildren(...Object.values(WATERS).map((water) => make('option',
  { value: water.id, textContent: `${water.name[0].toUpperCase()}${water.name.slice(1)}` })));
// The figures for the water in the tank, under the list.
function showWater() {
  const water = world.water();
  if (waterList.value !== water.id) waterList.value = water.id;
  document.getElementById('waterFigures').textContent = `${water.temperature} °C · salt ${water.salinity} parts per thousand`;
}
showWater();
waterList.addEventListener('change', () => { world.setWater(waterList.value); showWater(); });
// Plain words for every animal the water is wrong for.
function waterNotices() {
  const words = cast.members.map((member) => member.waterNotice()).filter(Boolean);
  return words.length > 3 ? `${words.slice(0, 3).join(' ')} (and ${words.length - 3} more)` : words.join(' ');
}

const followBox = document.getElementById('follow');
const slowBox = document.getElementById('slow');
const pauseBox = document.getElementById('pause');

// ---- food, models, and moving things with the mouse ----
const aliveBox = document.getElementById('alive');
// The food buttons and lists come from the kinds of food there are (src/food).
function fillFoodControls() {
  const spot = document.getElementById('spotFood');
  const hidden = document.getElementById('boxFood');
  const chosen = [spot.value || 'shrimp', hidden.value];
  document.getElementById('foodButtons').replaceChildren(...foodKinds().map((kind) => {
    const button = make('button', { type: 'button', textContent: FOOD_KINDS[kind].button });
    button.dataset.food = kind;
    button.addEventListener('click', () => {
      cast.noticeFood(things.addFood(kind, aliveBox.checked));
      showOrder();
    });
    return button;
  }));
  spot.replaceChildren(...foodKinds().map((kind) => make('option', { value: kind, textContent: `${FOOD_KINDS[kind].button} there` })));
  hidden.replaceChildren(...foodKinds().map((kind) => make('option', { value: kind, textContent: `Hide a ${FOOD_KINDS[kind].name}` })));
  if (FOOD_KINDS[chosen[0]]) spot.value = chosen[0];
  if (FOOD_KINDS[chosen[1]]) hidden.value = chosen[1];
}
fillFoodControls();

const toyList = document.getElementById('toy');
toyList.replaceChildren(...TOY_GROUPS.map(([float, label]) => {
  const group = document.createElement('optgroup');
  group.label = label;
  group.append(...TOYS.filter((toy) => toy.float === float).map((toy) => {
    const option = document.createElement('option');
    option.value = toy.id;
    option.textContent = toy.name[0].toUpperCase() + toy.name.slice(1);
    return option;
  }));
  return group;
}));
let lifting = 0; // seconds left of raising the view
function dropToy(id) {
  const model = things.addToy(id);
  if (!model) return null;
  // Floating things are at the surface, above the usual view.
  if (model.buoyancy === 'float') lifting = 1.6;
  cast.selected.noticeModel(model.entry);
  showOrder();
  return model;
}
function liftView(elapsed) {
  if (lifting <= 0) return;
  lifting -= elapsed;
  const amount = ease(2.5, elapsed);
  const offset = camera.position.clone().sub(controls.target);
  const length = offset.length();
  controls.target.y += (Math.max(controls.target.y, 5) - controls.target.y) * amount;
  camera.position.copy(controls.target).add(offset.setLength(length + (Math.max(length, 33 * tankScale()) - length) * amount));
}
document.getElementById('dropToy').addEventListener('click', () => dropToy(toyList.value));
document.getElementById('playToy').addEventListener('click', () => { cast.selected.playNow(); showOrder(); });

// ---- click tools: take out, hide food, move the feeding ring (one at a time) ----
const TOOL_BUTTONS = { remove: 'remove', hide: 'hideFood', move: 'moveSpot' };
let tool = null;
function useTool(name) {
  tool = tool === name ? null : name;
  for (const [key, id] of Object.entries(TOOL_BUTTONS)) document.getElementById(id).classList.toggle('on', tool === key);
}
for (const [name, id] of Object.entries(TOOL_BUTTONS)) document.getElementById(id).addEventListener('click', () => useTool(name));

// ---- stones, fright, puzzles ----
function scatterStones(count = 6) {
  const dens = cast.ofKind('octopus').map((member) => denSpot(world, member.body));
  if (!dens.length) dens.push(denSpot(world));
  for (let made = 0; made < count; made++) {
    let spot = randomSandSpot(world, 3);
    for (let attempt = 0; attempt < 10 && dens.some((den) => flatGap(spot, den) < 5); attempt++) spot = randomSandSpot(world, 3);
    if (!things.addStone(spot.x, spot.z)) break; // full: things.onFull has said so
  }
}
document.getElementById('stones').addEventListener('click', () => scatterStones());

// A big stone over the chosen one's head.
function scare() {
  const target = cast.selected;
  const model = things.addStone(target.position.x, target.position.z, 4.2);
  if (!model) return null;
  model.entry.center.y = clamp(target.position.y + 7, 6, TANK.height - 1.5);
  model.draw();
  target.stoneDropped(model);
  return model;
}
document.getElementById('scare').addEventListener('click', () => scare());

const puzzleList = document.getElementById('puzzle');
puzzleList.replaceChildren(...PUZZLES.map((puzzle) => {
  const option = document.createElement('option');
  option.value = puzzle.id;
  option.textContent = puzzle.name[0].toUpperCase() + puzzle.name.slice(1);
  return option;
}));
const boxFood = document.getElementById('boxFood');
function dropPuzzle(id, kind) {
  const model = things.addPuzzle(id, aliveBox.checked);
  if (!model) return null;
  if (kind && model.box.food) things.shutIn(model, kind, aliveBox.checked);
  // A puzzle lands beside the animal, not on it: that would only frighten it.
  const center = model.entry.center;
  const near = cast.selected.position;
  if (flatGap(center, near) < 5) {
    center.x = clamp(near.x + (near.x > 0 ? -6 : 6), -TANK.width / 2 + 3, TANK.width / 2 - 3);
    model.home.copy(center);
    model.draw();
  }
  cast.selected.noticeModel(model.entry);
  showOrder();
  return model;
}
document.getElementById('dropPuzzle').addEventListener('click', () => dropPuzzle(puzzleList.value));

// Shuts food into a toy, puzzle or your own model.
function hideFoodIn(model, kind = boxFood.value) {
  if (model.buoyancy !== 'sink') { complain('Food can only be hidden in a thing that sits on the sand.'); return false; }
  if (model.toy?.stone) { complain('A stone is solid: choose a toy, a puzzle or one of your own models.'); return false; }
  cast.forget(model.entry);
  things.shutIn(model, kind, aliveBox.checked);
  model.entry.novelty = 1;
  cast.selected.noticeModel(model.entry);
  showOrder();
  return true;
}

// ---- the feeding spot ----
const spotFood = document.getElementById('spotFood');
function signal(withFood) {
  things.feeding.signal(withFood ? spotFood.value : null, aliveBox.checked);
  cast.heardSignal();
  showOrder();
}
document.getElementById('signalFeed').addEventListener('click', () => signal(true));
document.getElementById('signalOnly').addEventListener('click', () => signal(false));

// ---- day and night ----
const daylightList = document.getElementById('daylight');
daylightList.addEventListener('change', () => things.daylight.choose(daylightList.value));

// ---- how many of each may be in the tank (remembered) ----
const LIMIT_BOXES = { toys: 'limitToys', stones: 'limitStones', plants: 'limitPlants', models: 'limitModels', food: 'limitFood', born: 'limitBorn' };
try {
  const remembered = JSON.parse(localStorage.getItem('octopusLimits') ?? '{}');
  // With no number for stones, its number for toys was for toys, stones and puzzles together.
  if (!('stones' in remembered)) delete remembered.toys;
  Object.assign(things.limits, remembered);
} catch { /* not allowed: keep the first ones */ }
const keepLimits = () => {
  try { localStorage.setItem('octopusLimits', JSON.stringify(things.limits)); } catch { /* not allowed */ }
};
for (const [kind, id] of Object.entries(LIMIT_BOXES)) {
  const box = document.getElementById(id);
  box.value = things.limits[kind];
  box.addEventListener('change', () => {
    const wanted = Math.floor(Number(box.value));
    if (!(wanted >= 1)) { box.value = things.limits[kind]; return; }
    things.limits[kind] = wanted;
    keepLimits();
  });
}
const noLimitBox = document.getElementById('noLimit');
noLimitBox.checked = things.limits.unlimited === true;
noLimitBox.addEventListener('change', () => { things.limits.unlimited = noLimitBox.checked; keepLimits(); });
things.onFull = (kind) => complain(`The tank has ${things.countOf(kind)} ${kind === 'toys' ? 'toys and puzzles' : kind}, its limit, so no more go in (too many can slow it down). To add more, tick “Powerful computer: no toy, stone, plant or birth limit” or raise the number under “Most in the tank at once”.`);

const parseGltf = async (file) => {
  const data = await file.arrayBuffer();
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(data, '', resolve, reject));
  gltf.scene.traverse((part) => {
    for (const material of [part.material].flat()) material?.color?.convertLinearToSRGB();
  });
  return { object: gltf.scene, zUp: false };
};
const MODEL_READERS = {
  stl: async (file) => ({
    object: new THREE.Mesh(new STLLoader().parse(await file.arrayBuffer()), new THREE.MeshBasicMaterial({ color: '#a9bccb' })),
    zUp: true,
  }),
  obj: async (file) => ({ object: new OBJLoader().parse(await file.text()), zUp: false }),
  '3mf': async (file) => ({ object: new ThreeMFLoader().parse(await file.arrayBuffer()), zUp: true }),
  glb: parseGltf,
  gltf: parseGltf,
};

function complain(text) {
  const box = document.getElementById('problem');
  box.textContent = text;
  box.style.display = 'block';
  setTimeout(() => { box.style.display = 'none'; }, 8000);
}

async function addModels(files) {
  for (const file of files) {
    const parts = file.name.split('.');
    const reader = MODEL_READERS[parts.pop().toLowerCase()];
    if (!reader) { complain(`${file.name}: use an STL, 3MF, OBJ or GLB file.`); continue; }
    try {
      const { object, zUp } = await reader(file);
      const model = things.addModel(object, `the ${parts.join('.')}`, zUp);
      cast.selected.noticeModel(model.entry);
      showOrder();
    } catch (error) {
      complain(`Could not open ${file.name}: ${error.message ?? error}`);
    }
  }
}

const modelFile = document.getElementById('modelFile');
document.getElementById('addModel').addEventListener('click', () => modelFile.click());
modelFile.addEventListener('change', async () => { await addModels([...modelFile.files]); modelFile.value = ''; });
window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => { event.preventDefault(); addModels([...event.dataTransfer.files]); });

const ray = new THREE.Raycaster();
ray.params.Line.threshold = 0.02;
const canvas = renderer.domElement;
const marker = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 8, 32),
  new THREE.MeshBasicMaterial({ color: '#ffe9a3', transparent: true, depthWrite: false }));
marker.rotation.x = Math.PI / 2;
marker.visible = false;
scene.add(marker);
let markerAge = 9;
let press = null;

// The mark a tap leaves on the glass.
const ripple = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 40),
  new THREE.MeshBasicMaterial({ color: '#e4f8ff', transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
ripple.visible = false;
scene.add(ripple);
let rippleAge = 9;
const tankBox = new THREE.Box3();
// The water as a box, at the size the tank is now.
function measureTank() {
  tankBox.min.set(-TANK.width / 2, 0, -TANK.depth / 2);
  tankBox.max.set(TANK.width / 2, TANK.height, TANK.depth / 2);
  return tankBox;
}

// A click that lands on nothing in the tank is a tap on the pane in front of it.
function tapGlass(event) {
  aimRay(event);
  const spot = ray.ray.intersectBox(measureTank(), new THREE.Vector3());
  if (!spot) return;
  ripple.position.copy(spot);
  ripple.quaternion.copy(camera.quaternion);
  rippleAge = 0;
  cast.tapped(spot);
}

function aimRay(event) {
  const box = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((event.clientX - box.left) / box.width * 2 - 1,
    -(event.clientY - box.top) / box.height * 2 + 1), camera);
}

// The animal the mouse is over, if one is nearer than `limit`.
function animalUnder(event, limit) {
  aimRay(event);
  const hit = new THREE.Vector3();
  let found = null;
  let nearest = limit;
  for (const member of cast.members) {
    for (const sphere of member.bodySpheres) {
      if (!ray.ray.intersectSphere(new THREE.Sphere(sphere.center, sphere.radius * 1.2), hit)) continue;
      const distance = hit.distanceTo(camera.position);
      if (distance < nearest) { nearest = distance; found = member; }
    }
  }
  return found;
}

// What the mouse is over: a piece of food, a rock or model, or the sand.
function under(event) {
  aimRay(event);
  const [hit] = ray.intersectObjects(world.pickables, true);
  let rock = null;
  for (let part = hit?.object; part && !rock; part = part.parent) rock = world.rocks.find((entry) => entry.mesh === part) ?? null;
  let food = null;
  let nearest = hit?.distance ?? Infinity;
  let point = hit?.point ?? null;
  const spot = new THREE.Vector3();
  for (const piece of things.food) {
    if (piece.boxed) continue; // shut inside: clicks go to the thing round it
    if (!ray.ray.intersectSphere(new THREE.Sphere(piece.position, Math.max(piece.radius, 0.8)), spot)) continue;
    const distance = spot.distanceTo(camera.position);
    if (distance < nearest + 0.8) { food = piece; nearest = distance; point = spot.clone(); }
  }
  // An empty shell or a leg lying there: only the remove tool cares about these.
  const scrap = food ? null : things.scraps.find((piece) => ray.ray.distanceToPoint(piece.position) < 0.45) ?? null;
  return { food, rock: food ? null : rock, point, scrap };
}

// Listens first, so that grabbing a thing does not also turn the tank.
canvas.addEventListener('pointerdown', (event) => {
  lifting = 0; // your own view wins
  const found = under(event);
  press = { startX: event.clientX, startY: event.clientY, found, dragging: false };
  const held = found.food ?? found.rock;
  if (event.button !== 0 || tool || !held) return;
  controls.enabled = false;
  canvas.setPointerCapture(event.pointerId);
  press.plane = new THREE.Plane(AXIS_UP, -found.point.y);
  press.offset = (found.food ? found.food.position : found.rock.center).clone().sub(found.point);
}, { capture: true });

canvas.addEventListener('pointermove', (event) => {
  if (!press?.plane) return;
  if (!press.dragging && Math.hypot(event.clientX - press.startX, event.clientY - press.startY) <= 5) return;
  press.dragging = true;
  aimRay(event);
  const spot = ray.ray.intersectPlane(press.plane, new THREE.Vector3());
  if (!spot) return;
  spot.add(press.offset);
  const { food, rock } = press.found;
  if (food) {
    if (!food.present) return;
    cast.takeFood(food); // you took it off whoever had it
    food.dragged = true;
    food.position.x = clamp(spot.x, -TANK.width / 2 + 1, TANK.width / 2 - 1);
    food.position.z = clamp(spot.z, -TANK.depth / 2 + 1, TANK.depth / 2 - 1);
    food.position.y = world.surfaceHeight(food.position.x, food.position.z) + 1.2;
  } else {
    if (!rock.thing) rock.dragged = true;   // one of the tank's own rocks, taken up
    world.moveRock(rock, spot.x, spot.z);
    if (rock.thing) {
      rock.thing.dragged = true;
      // Floating and hanging things keep their height while you move them. Things
      // that sink ride over whatever they pass, so you can set one on another.
      if (rock.thing.buoyancy === 'sink') rock.center.y = world.surfaceHeight(rock.center.x, rock.center.z, rock) + tallOf(rock) + 0.5;
    }
  }
});

canvas.addEventListener('wheel', (event) => {
  const rock = press?.plane && press.found.rock;
  if (!rock) return;
  const turned = event.deltaY || event.deltaX; // (Shift makes a wheel scroll sideways)
  if (event.shiftKey || event.altKey) {
    event.preventDefault();
    turnSolid(rock, event.shiftKey ? 'turn' : 'tip', turned < 0 ? 1 : -1);
    return;
  }
  if (!rock.thing) return;
  event.preventDefault();
  press.dragging = true;
  rock.thing.resize(rock.thing.size * (turned < 0 ? 1.08 : 0.93));
}, { passive: false });

// Turns, tips or rolls a rock or thing by hand, as you see it, one notch.
function turnSolid(entry, way, sign) {
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
  const axis = way === 'turn' ? AXIS_UP : way === 'tip' ? right : new THREE.Vector3(right.z, 0, -right.x);
  if (!world.physics.rotate(entry, new THREE.Quaternion().setFromAxisAngle(axis, sign * TAU / 24))) return false;
  entry.novelty = Math.min(1, entry.novelty + 0.1);
  return true;
}

// What the keys act on: what you have hold of, or else what the pointer is over.
let pointerAt = null;
canvas.addEventListener('pointermove', (event) => { pointerAt = { clientX: event.clientX, clientY: event.clientY }; });
const aimedSolid = () => press?.found.rock ?? (pointerAt ? under(pointerAt).rock : null);
function turnAimed(way, sign) {
  const entry = aimedSolid();
  if (entry) turnSolid(entry, way, sign);
}
function lidAimed() {
  const thing = aimedSolid()?.thing;
  if (thing && !things.toggleLid(thing.lidOf && thing.lidOf.lidOff === thing ? thing.lidOf : thing)) {
    complain('Only a jar, pot or bottle with a lid of its own comes apart this way.');
  }
}

function release(event) {
  if (!press) return;
  const { found, dragging, startX, startY } = press;
  const { food, rock, point, scrap } = found;
  press = null;
  controls.enabled = true;
  if (dragging) {
    if (food) { food.dragged = false; food.ignoreFor = 0; food.stamina = 1; }
    if (rock?.thing) { rock.thing.dragged = false; if (!things.seatIfOver(rock.thing)) rock.thing.putDown(); }
    else if (rock) rock.dragged = false;    // let go: it falls and settles where it is
    if (rock) rock.novelty = Math.min(1, rock.novelty + 0.35); // moved, so worth another look
    return;
  }
  if (event.type === 'pointercancel' || Math.hypot(event.clientX - startX, event.clientY - startY) > 5) return;
  // With several animals, a click on another one chooses it.
  if (event.button === 0 && !tool && !food && (cast.members.length > 1 || watched)) {
    const animal = animalUnder(event, point ? point.distanceTo(camera.position) + 1 : Infinity);
    if (animal && (animal !== cast.selected || watched)) { watchFood(null); cast.select(animal); return; }
  }
  if (event.button === 2 || (tool === 'remove' && event.button === 0)) {
    if (food) takeOutFood(food);
    else if (scrap) things.removeScrap(scrap);
    else if (rock) things.removeSolid(rock);
    return;
  }
  if (event.button !== 0) return;
  if (!point) { if (!tool) tapGlass(event); return; }
  if (tool === 'move') {
    things.feeding.moveTo(point.x, point.z);
    useTool('move');
    return;
  }
  if (tool === 'hide') {
    if (rock?.thing) { if (hideFoodIn(rock.thing)) useTool('hide'); }
    else complain('Click a toy, a puzzle or one of your own models.');
    return;
  }
  if (food) { food.ignoreFor = 0; food.shunnedBy.clear(); cast.noticeFood(food); return; }
  for (const one of chosenOnes()) one.callTo(point, rock);
  marker.position.copy(point).y += 0.15;
  markerAge = 0;
  showOrder();
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

// ---- the loop ----
const STEP = 1 / 60;
let last = performance.now();
let owed = 0;
let statusClock = 0;
let oddFrame = false;
const followPoint = new THREE.Vector3();

// One step of the whole tank.
function tick() {
  cast.remember();
  cast.think(STEP);
  gaze(); // your pointer on the glass
  things.update(STEP, cast.members);
  cast.update(STEP);
  sandTrail.update(STEP, cast.members, things);
  tankLife.update(STEP, cast.members);
  algae.update(STEP);
}

function simulate(seconds) {
  owed += seconds;
  let steps = 0;
  while (owed >= STEP && steps++ < 5) {
    tick();
    owed -= STEP;
  }
  if (steps >= 5) owed = 0;
}

// The animals move in steps of 1/60 s. A screen may draw more often than that, or
// slow motion may space the steps out, so each frame is drawn part way between
// the last two steps.
function present(elapsed, amount) {
  const time = cast.clock - STEP * (1 - amount);
  SHARED.time.value = time;
  world.update(time);
  cast.draw(amount);
  things.draw(amount);
  cast.writeShadows(SHARED.shadows.value);

  if (followBox.checked) {
    followPoint.copy(watched?.position ?? cast.selected.focusPoint);
    const move = followPoint.sub(controls.target).multiplyScalar(ease(2, elapsed));
    controls.target.add(move);
    camera.position.add(move);
    const distance = camera.position.distanceTo(controls.target);
    camera.position.lerp(controls.target, clamp((distance - (watched ? 8 : 17)) / distance, -0.2, 1) * ease(1.2, elapsed));
  }
  liftView(elapsed);
  glide(elapsed);
  controls.update();
  cast.see(camera.position);

  markerAge += elapsed;
  marker.visible = markerAge < 1.6;
  marker.scale.setScalar(1 + markerAge * 1.2);
  marker.material.opacity = clamp(1 - markerAge / 1.6, 0, 1);
  rippleAge += elapsed;
  ripple.visible = rippleAge < 0.7;
  ripple.scale.setScalar(1 + rippleAge * 4);
  ripple.material.opacity = clamp(1 - rippleAge / 0.7, 0, 1);

  tankSound.listen(cast.members.map((member) => member.body ?? member), things);
  renderer.render(scene, camera);
  cast.restore();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (halfRate && (oddFrame = !oddFrame)) return;
  const elapsed = clamp((now - last) / 1000, 0, 0.1);
  last = now;
  if (!pauseBox.checked) simulate(elapsed * (slowBox.checked ? 0.3 : 1));
  present(elapsed, clamp(owed / STEP, 0, 1));
  statusClock -= elapsed;
  if (statusClock < 0) {
    statusClock = 0.25;
    showOrder(); // some orders end by themselves
    const chosen = cast.selected;
    const status = watched ? foodStatus(watched) : chosen.status();
    document.getElementById('doing').textContent = watched || cast.members.length > 1 ? `${status.name ?? chosen.name}: ${status.doing}` : status.doing;
    document.getElementById('why').textContent = status.why;
    document.getElementById('pace').textContent = status.pace;
    document.getElementById('learnt').textContent = status.learnt;
    document.getElementById('waterNote').textContent = waterNotices();
    showWater();                                    // a loaded tank may have changed it
  }
}
requestAnimationFrame(frame);

// For testing and for adding new kinds while the app is open.
window.tank = {
  get sound() { return tankSound; }, get life() { return tankLife; }, get algae() { return algae; }, get sand() { return sandTrail; },
  get octopus() { return octopus; },
  get brain() { return brain; },
  cast, get creatures() { return cast.members; }, get selected() { return cast.selected; },
  add: (kind, record, options) => cast.add(kind, record, options),
  addGroup: (kind, options) => cast.addGroup(kind, options),
  remove: (creature) => cast.remove(creature),
  select: (creature) => cast.select(creature),
  registerCreature(kind) { const def = registerCreature(kind); fillKinds(); return def; },
  registerFood(kind, spec) { registerFood(kind, spec); fillFoodControls(); },
  world, things, camera, controls, spawn, registerProfile, fillSpecies, addModels, dropToy, toys: TOYS,
  renderer, scatterStones, scare, dropPuzzle, hideFoodIn, signal,
  advance(seconds) {
    for (let done = 0; done < seconds; done += STEP) tick();
    present(STEP, 1);
  },
};

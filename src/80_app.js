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
const SITUATION_WORDS = {
  rest: 'resting', explore: 'exploring', crawl: 'crawling', reach: 'reaching', swim: 'swimming',
  eager: 'curious', stalk: 'stalking', strike: 'striking', toMouth: 'feeding', startle: 'startled',
  carry: 'holding on', cautious: 'careful', playing: 'playing', sleep: 'asleep', escape: 'escaping',
};
const hungerWord = (hunger) => (hunger <= 0.15 ? 'full' : hunger < 0.45 ? 'peckish' : hunger < 0.8 ? 'hungry' : 'very hungry');

const world = new World(scene);
const things = new Things(scene, world);
const sandTrail = new SandTrail(scene, world);
const tankLife = new TankLife(scene, world);
addLightShafts(scene);
let speciesId = 'common';
let individual = 0;
let octopus = null;
let brain = null;

function spawn(species, seed, record = newIndividual(species, seed)) {
  const start = octopus ? octopus.position.clone() : new THREE.Vector3(0, 2, 2);
  const order = brain?.order ?? 'roam';
  keepIndividual(octopus); // what a saved one has learnt goes with it
  brain?.halt();           // put down anything it was holding
  octopus?.dispose();
  speciesId = species;
  individual = seed;
  octopus = new Octopus(scene, world, individualProfile(record), start);
  wakeIndividual(octopus, record);
  octopus.normalSpeed = speedSlider.value / 100;
  brain = new Brain(octopus, world, things);
  if (order !== 'roam') brain.command(order);
}
spawn(speciesId, individual);

function setSpeed() {
  speedShown.textContent = `${speedSlider.value}%`;
  octopus.normalSpeed = speedSlider.value / 100;
  try { localStorage.setItem('octopusArmSpeed', speedSlider.value); } catch { /* not allowed */ }
}
speedSlider.addEventListener('input', setSpeed);
setSpeed();

// ---- controls ----
const speciesList = document.getElementById('species');
function fillSpecies() {
  speciesList.replaceChildren(...[...OCTOPUS_PROFILES.values()].map((profile) => {
    const option = document.createElement('option');
    option.value = profile.id;
    option.textContent = `${profile.name} (${profile.latin})`;
    return option;
  }));
  speciesList.value = speciesId;
}
fillSpecies();
speciesList.addEventListener('change', () => spawn(speciesList.value, individual));

document.getElementById('another').addEventListener('click', () => spawn(speciesId, 1 + Math.floor(Math.random() * 9999)));

const orderButtons = [...document.querySelectorAll('[data-order]')];
function showOrder() {
  for (const button of orderButtons) button.classList.toggle('on', button.dataset.order === brain.order);
}
for (const button of orderButtons) {
  button.addEventListener('click', () => { brain.command(button.dataset.order); showOrder(); });
}
showOrder();

const followBox = document.getElementById('follow');
const slowBox = document.getElementById('slow');
const pauseBox = document.getElementById('pause');

// ---- food, models, and moving things with the mouse ----
const aliveBox = document.getElementById('alive');
for (const button of document.querySelectorAll('[data-food]')) {
  button.addEventListener('click', () => {
    things.addFood(button.dataset.food, aliveBox.checked);
    brain.noticeFood();
    showOrder();
  });
}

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
  brain.noticeModel(model.entry);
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
  camera.position.copy(controls.target).add(offset.setLength(length + (Math.max(length, 33) - length) * amount));
}
document.getElementById('dropToy').addEventListener('click', () => dropToy(toyList.value));
document.getElementById('playToy').addEventListener('click', () => { brain.playNow(); showOrder(); });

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
  for (let made = 0; made < count; made++) {
    let spot = randomSandSpot(world, 3);
    for (let attempt = 0; attempt < 10 && flatGap(spot, denSpot(world)) < 5; attempt++) spot = randomSandSpot(world, 3);
    things.addStone(spot.x, spot.z);
  }
}
document.getElementById('stones').addEventListener('click', () => scatterStones());

// A big stone over its head.
function scare() {
  const model = things.addStone(octopus.position.x, octopus.position.z, 4.2);
  model.entry.center.y = clamp(octopus.position.y + 7, 6, TANK.height - 1.5);
  model.draw();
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
  // A puzzle lands beside it, not on it: that would only frighten it.
  const center = model.entry.center;
  if (flatGap(center, octopus.position) < 5) {
    center.x = clamp(octopus.position.x + (octopus.position.x > 0 ? -6 : 6), -TANK.width / 2 + 3, TANK.width / 2 - 3);
    model.home.copy(center);
    model.draw();
  }
  brain.noticeModel(model.entry);
  showOrder();
  return model;
}
document.getElementById('dropPuzzle').addEventListener('click', () => dropPuzzle(puzzleList.value));

// Shuts food into a toy, puzzle or your own model.
function hideFoodIn(model, kind = boxFood.value) {
  if (model.buoyancy !== 'sink') { complain('Food can only be hidden in a thing that sits on the sand.'); return false; }
  if (model.toy?.stone) { complain('A stone is solid: choose a toy, a puzzle or one of your own models.'); return false; }
  if (brain.plan?.entry === model.entry) brain.command('roam');
  things.shutIn(model, kind, aliveBox.checked);
  model.entry.novelty = 1;
  brain.noticeModel(model.entry);
  showOrder();
  return true;
}

// ---- the feeding spot ----
const spotFood = document.getElementById('spotFood');
function signal(withFood) {
  things.feeding.signal(withFood ? spotFood.value : null, aliveBox.checked);
  brain.heardSignal();
  showOrder();
}
document.getElementById('signalFeed').addEventListener('click', () => signal(true));
document.getElementById('signalOnly').addEventListener('click', () => signal(false));

// ---- day and night ----
const daylightList = document.getElementById('daylight');
daylightList.addEventListener('change', () => things.daylight.choose(daylightList.value));

// ---- how many of each may be in the tank (remembered) ----
const LIMIT_BOXES = { toys: 'limitToys', models: 'limitModels', food: 'limitFood' };
try { Object.assign(things.limits, JSON.parse(localStorage.getItem('octopusLimits') ?? '{}')); } catch { /* not allowed: keep the first ones */ }
for (const [kind, id] of Object.entries(LIMIT_BOXES)) {
  const box = document.getElementById(id);
  box.value = things.limits[kind];
  box.addEventListener('change', () => {
    const wanted = Math.floor(Number(box.value));
    if (!(wanted >= 1)) { box.value = things.limits[kind]; return; }
    things.limits[kind] = wanted;
    try { localStorage.setItem('octopusLimits', JSON.stringify(things.limits)); } catch { /* not allowed */ }
  });
}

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
      brain.noticeModel(model.entry);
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
const tankBox = new THREE.Box3(new THREE.Vector3(-TANK.width / 2, 0, -TANK.depth / 2),
  new THREE.Vector3(TANK.width / 2, TANK.height, TANK.depth / 2));

// A click that lands on nothing in the tank is a tap on the pane in front of it.
function tapGlass(event) {
  aimRay(event);
  const spot = ray.ray.intersectBox(tankBox, new THREE.Vector3());
  if (!spot) return;
  ripple.position.copy(spot);
  ripple.quaternion.copy(camera.quaternion);
  rippleAge = 0;
  brain.tapped(spot);
}

function aimRay(event) {
  const box = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((event.clientX - box.left) / box.width * 2 - 1,
    -(event.clientY - box.top) / box.height * 2 + 1), camera);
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
    if (octopus.meal?.food === food) octopus.dropMeal(); // you took it off the octopus
    food.dragged = true;
    food.position.x = clamp(spot.x, -TANK.width / 2 + 1, TANK.width / 2 - 1);
    food.position.z = clamp(spot.z, -TANK.depth / 2 + 1, TANK.depth / 2 - 1);
    food.position.y = world.surfaceHeight(food.position.x, food.position.z) + 1.2;
  } else {
    world.moveRock(rock, spot.x, spot.z);
    if (rock.thing) {
      rock.thing.dragged = true;
      // Floating and hanging things keep their height while you move them.
      if (rock.thing.buoyancy === 'sink') rock.center.y = world.surfaceHeight(rock.center.x, rock.center.z, rock) + rock.radii.y + 0.5;
    }
  }
});

canvas.addEventListener('wheel', (event) => {
  const model = press?.plane && press.found.rock?.thing;
  if (!model) return;
  event.preventDefault();
  press.dragging = true;
  model.resize(model.size * (event.deltaY < 0 ? 1.08 : 0.93));
}, { passive: false });

function release(event) {
  if (!press) return;
  const { found, dragging, startX, startY } = press;
  const { food, rock, point, scrap } = found;
  press = null;
  controls.enabled = true;
  if (dragging) {
    if (food) { food.dragged = false; food.ignoreFor = 0; food.stamina = 1; }
    if (rock?.thing) { rock.thing.dragged = false; rock.thing.putDown(); }
    if (rock) rock.novelty = Math.min(1, rock.novelty + 0.35); // moved, so worth another look
    return;
  }
  if (event.type === 'pointercancel' || Math.hypot(event.clientX - startX, event.clientY - startY) > 5) return;
  if (event.button === 2 || (tool === 'remove' && event.button === 0)) {
    if (food) { if (octopus.meal?.food === food) octopus.dropMeal(); things.removeFood(food); }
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
  if (food) { food.ignoreFor = 0; brain.noticeFood(); return; }
  brain.callTo(point, rock);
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
  octopus.remember();
  brain.update(STEP);
  gaze(); // your pointer on the glass
  things.update(STEP, octopus);
  octopus.update(STEP);
  sandTrail.update(STEP, octopus, things);
  tankLife.update(STEP, octopus);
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

// The animal moves in steps of 1/60 s. A screen may draw more often than that, or
// slow motion may space the steps out, so each frame is drawn part way between
// the last two steps.
function present(elapsed, amount) {
  const time = octopus.time - STEP * (1 - amount);
  SHARED.time.value = time;
  world.update(time);
  octopus.draw(amount);
  things.draw(amount);
  octopus.writeShadows(SHARED.shadows.value);

  if (followBox.checked) {
    followPoint.copy(octopus.body.crown.position);
    const move = followPoint.sub(controls.target).multiplyScalar(ease(2, elapsed));
    controls.target.add(move);
    camera.position.add(move);
    const distance = camera.position.distanceTo(controls.target);
    camera.position.lerp(controls.target, clamp((distance - 17) / distance, -0.2, 1) * ease(1.2, elapsed));
  }
  liftView(elapsed);
  glide(elapsed);
  controls.update();
  brain.viewer.copy(camera.position);

  markerAge += elapsed;
  marker.visible = markerAge < 1.6;
  marker.scale.setScalar(1 + markerAge * 1.2);
  marker.material.opacity = clamp(1 - markerAge / 1.6, 0, 1);
  rippleAge += elapsed;
  ripple.visible = rippleAge < 0.7;
  ripple.scale.setScalar(1 + rippleAge * 4);
  ripple.material.opacity = clamp(1 - rippleAge / 0.7, 0, 1);

  tankSound.listen(octopus, things);
  renderer.render(scene, camera);
  octopus.restore();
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
    document.getElementById('doing').textContent = brain.doing;
    document.getElementById('why').textContent = brain.why;
    const situation = octopus.mainSituation();
    const share = Math.round((octopus.profile.tempo[situation] ?? 1) * 100);
    document.getElementById('pace').textContent =
      `${SITUATION_WORDS[situation] ?? situation}: arms at ${share}% of your normal speed · it is ${hungerWord(octopus.hunger)}`
      + ` · ${things.daylight.part.name} · skin: ${octopus.skinWord}`
      + (lookingAt() ? ` · looking at ${lookingAt()}` : '');
    document.getElementById('learnt').textContent = `What it has learnt about the lamp: ${Math.round(octopus.memory.spot * 100)}%`;
  }
}
requestAnimationFrame(frame);

// For testing and for adding new kinds while the app is open.
window.tank = {
  get sound() { return tankSound; }, get life() { return tankLife; }, get sand() { return sandTrail; },
  get octopus() { return octopus; },
  get brain() { return brain; },
  world, things, camera, controls, spawn, registerProfile, fillSpecies, addModels, dropToy, toys: TOYS,
  renderer, scatterStones, scare, dropPuzzle, hideFoodIn, signal,
  advance(seconds) {
    for (let done = 0; done < seconds; done += STEP) tick();
    present(STEP, 1);
  },
};

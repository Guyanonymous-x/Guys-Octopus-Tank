// You and the tank: your pointer, what it is looking at, camera views, the help
// card and keys, photo and video, saving the tank, and lighter drawing.

// ---- it watches your pointer ----
const pointer = { spot: new THREE.Vector3(), at: -1e9 };
const WATCHES_POINTER = new Set(['rest', 'watch', 'hide', 'blend']);
canvas.addEventListener('pointermove', (event) => {
  if (event.buttons) return;
  aimRay(event);
  if (ray.ray.intersectBox(tankBox, pointer.spot)) pointer.at = performance.now();
});
canvas.addEventListener('pointerleave', () => { pointer.at = -1e9; });
const gazing = () => performance.now() - pointer.at < 2500 && !octopus.meal && WATCHES_POINTER.has(brain.current);
function gaze() { if (gazing()) octopus.focus.copy(pointer.spot); }

function lookingAt() {
  if (gazing()) return 'your pointer';
  const focus = octopus.focus;
  if (focus.distanceTo(camera.position) < 2) return 'you';
  const food = things.food.find((piece) => !piece.boxed && piece.position.distanceTo(focus) < 1.5);
  if (food) return `the ${food.spec.name}`;
  const rock = world.rocks.find((entry) => entry.center.distanceTo(focus) < Math.max(entry.radii.x, entry.radii.z) + 0.4);
  return rock ? rock.name : null;
}

// ---- camera views ----
const VIEWS = {
  front: { from: [0, 12, 26], to: [0, 2.4, 0] },
  side: { from: [30, 11, 2], to: [0, 2.4, 0] },
  otherSide: { from: [-30, 11, 2], to: [0, 2.4, 0] },
  top: { from: [0, 38, 4], to: [0, 0, 0] },
};
let glideTo = null;
function chooseView(name) {
  followBox.checked = name === 'close';
  if (name === 'close') {
    const spot = octopus.position;
    glideTo = { from: new THREE.Vector3(spot.x, spot.y + 5, spot.z + 12), to: spot.clone() };
  } else {
    const view = VIEWS[name];
    glideTo = { from: new THREE.Vector3(...view.from), to: new THREE.Vector3(...view.to) };
  }
  glideTo.left = 1.4;
  lifting = 0;
}
function glide(elapsed) {
  if (!glideTo) return;
  const amount = ease(5, elapsed);
  camera.position.lerp(glideTo.from, amount);
  controls.target.lerp(glideTo.to, amount);
  glideTo.left -= elapsed;
  if (glideTo.left <= 0) glideTo = null;
}
canvas.addEventListener('pointerdown', () => { glideTo = null; }, { capture: true });
canvas.addEventListener('wheel', () => { glideTo = null; });
for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => chooseView(button.dataset.view));
const VIEW_ORDER = ['front', 'side', 'top', 'otherSide', 'close'];
let viewAt = 0;
function nextView() { viewAt = (viewAt + 1) % VIEW_ORDER.length; chooseView(VIEW_ORDER[viewAt]); }

// ---- the panels, full screen, the help card ----
const helpCard = document.getElementById('help');
const showPanel = document.getElementById('showPanel');

// Each panel can be shrunk to its title, and it stays that way next time.
const PANEL_STORE = 'octopusPanels';
const shrunk = (() => {
  try { return JSON.parse(localStorage.getItem(PANEL_STORE)) ?? {}; } catch { return {}; }
})();
function makeMinimizable(panel, name, title) {
  const mini = document.createElement('button');
  mini.type = 'button';
  mini.className = 'mini keep';
  title.classList.add('keep');
  const set = (small) => {
    panel.classList.toggle('min', small);
    mini.textContent = small ? '+' : '–';
    mini.title = small ? `Show ${name}` : `Minimize ${name}`;
    mini.ariaLabel = mini.title;
  };
  mini.addEventListener('click', () => {
    shrunk[name] = !panel.classList.contains('min');
    set(shrunk[name]);
    try { localStorage.setItem(PANEL_STORE, JSON.stringify(shrunk)); } catch { /* not allowed */ }
  });
  panel.prepend(mini);
  set(!!shrunk[name]);
  return set;
}
makeMinimizable(document.getElementById('controls'), 'the controls', document.querySelector('#controls h1'));
makeMinimizable(document.getElementById('status'), 'what it is doing', document.getElementById('doing'));

// All of them put away at once, for an unhindered view.
function togglePanel() {
  const hidden = !document.getElementById('controls').hidden;
  document.getElementById('controls').hidden = hidden;
  document.getElementById('status').hidden = hidden;
  document.body.classList.toggle('bare', hidden);
  showPanel.hidden = !hidden;
}
function toggleFullScreen() {
  const asked = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
  asked?.catch(() => complain('This browser would not change to full screen.'));
}
const toggleHelp = () => { helpCard.hidden = !helpCard.hidden; };
document.getElementById('hidePanel').addEventListener('click', togglePanel);
showPanel.addEventListener('click', togglePanel);
document.getElementById('fullScreen').addEventListener('click', toggleFullScreen);
document.getElementById('helpButton').addEventListener('click', toggleHelp);
document.getElementById('helpClose').addEventListener('click', toggleHelp);

// ---- photo and video ----
const stamp = () => new Date().toISOString().slice(0, 19).replaceAll(':', '-').replace('T', ' ');
function handOver(address, name) {
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
}
function takePhoto() {
  present(0, 1); // drawn and read in the same breath, so the picture is there to copy
  handOver(renderer.domElement.toDataURL('image/png'), `Guy's Octopus Tank ${stamp()}.png`);
}
const recordButton = document.getElementById('record');
let recorder = null;
function toggleRecording() {
  if (recorder) { recorder.stop(); return; }
  try {
    const pieces = [];
    recorder = new MediaRecorder(renderer.domElement.captureStream(30), { mimeType: 'video/webm' });
    recorder.ondataavailable = (event) => pieces.push(event.data);
    recorder.onstop = () => {
      const address = URL.createObjectURL(new Blob(pieces, { type: 'video/webm' }));
      handOver(address, `Guy's Octopus Tank ${stamp()}.webm`);
      setTimeout(() => URL.revokeObjectURL(address), 60000);
      recorder = null;
      recordButton.textContent = 'Record video';
      recordButton.classList.remove('on');
    };
    recorder.start();
    recordButton.textContent = 'Stop and save video';
    recordButton.classList.add('on');
  } catch (error) {
    recorder = null;
    complain(`This browser cannot record video: ${error.message ?? error}`);
  }
}
document.getElementById('photo').addEventListener('click', takePhoto);
recordButton.addEventListener('click', toggleRecording);

// ---- saving and reloading the tank and its octopus ----
const TANK_STORE = 'octopusTankSaved';
const fixedRocks = () => world.rocks.filter((entry) => !entry.thing);

function captureTank() {
  return {
    app: 'octopus-tank', version: 1,
    species: speciesId, seed: individual, record: captureIndividual(octopus),
    rocks: fixedRocks().map((rock) => [rock.center.x, rock.center.z]),
    things: things.models.filter((model) => model.toy && !model.toy.isLid).map((model) => ({
      id: model.toy.id, stone: !!model.toy.stone, puzzle: !!model.toy.puzzle, color: model.toy.color ?? null,
      size: model.size, turnY: model.turnY, at: model.entry.center.toArray(),
      box: model.box ? { kind: model.box.food?.kind ?? null, open: !!model.box.open } : null,
    })),
    food: things.food.filter((food) => !food.boxed && !food.held).map((food) => ({ kind: food.kind, alive: food.alive, at: food.position.toArray() })),
    spot: [things.feeding.position.x, things.feeding.position.z],
    daylight: daylightList.value,
  };
}

// Your own 3D models are not saved: the ones in the tank stay where they are.
function restoreTank(data) {
  if (data?.app !== 'octopus-tank' || !data.record || !Array.isArray(data.things)) {
    complain("That is not a saved Guy's Octopus Tank.");
    return false;
  }
  brain.halt();
  for (const food of [...things.food]) things.removeFood(food);
  for (const model of [...things.models]) if (model.toy) things.removeSolid(model.entry);
  for (const scrap of [...things.scraps]) things.removeScrap(scrap);
  const rocks = fixedRocks();
  (data.rocks ?? []).forEach(([x, z], place) => { if (rocks[place]) world.moveRock(rocks[place], x, z); });
  octopus.individual = null; // so the one leaving cannot be written over the one coming
  spawn(data.species, data.seed, data.record);
  speciesList.value = data.species;
  for (const saved of data.things) {
    let model = null;
    if (saved.stone) model = things.place({ ...STONE, size: saved.size, color: saved.color }, 'a stone');
    else if (saved.puzzle) model = things.addPuzzle(saved.id, true);
    else model = things.addToy(saved.id);
    if (!model) continue;
    model.resize(saved.size);
    model.entry.center.fromArray(saved.at);
    model.home.copy(model.entry.center);
    model.turnY = saved.turnY;
    if (saved.box?.open && model.box) {
      if (model.box.food) things.removeFood(model.box.food);
      model.box.open = true;
      poseBox(model, 1);
    } else if (saved.box?.kind && model.box?.food?.kind !== saved.box.kind) things.shutIn(model, saved.box.kind, true);
    model.draw();
  }
  for (const saved of data.food ?? []) things.addFood(saved.kind, saved.alive, new THREE.Vector3().fromArray(saved.at));
  if (data.spot) things.feeding.moveTo(...data.spot);
  daylightList.value = data.daylight ?? 'auto';
  things.daylight.choose(daylightList.value);
  showOrder();
  return true;
}

const saveNote = document.getElementById('saveNote');
document.getElementById('saveTank').addEventListener('click', () => {
  try {
    localStorage.setItem(TANK_STORE, JSON.stringify(captureTank()));
    saveNote.textContent = 'Tank saved in this browser. Your own 3D models are not saved with it.';
  } catch { saveNote.textContent = 'This browser would not keep it: use “Save to a file”.'; }
});
document.getElementById('loadTank').addEventListener('click', () => {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(TANK_STORE) ?? 'null'); } catch { /* not allowed, or spoilt */ }
  if (!data) { saveNote.textContent = 'No tank has been saved in this browser yet.'; return; }
  if (restoreTank(data)) saveNote.textContent = 'Saved tank loaded.';
});
document.getElementById('saveFile').addEventListener('click', () => {
  const address = URL.createObjectURL(new Blob([JSON.stringify(captureTank(), null, 1)], { type: 'application/json' }));
  handOver(address, `Guy's Octopus Tank ${stamp()}.json`);
  setTimeout(() => URL.revokeObjectURL(address), 60000);
});
const tankFile = document.getElementById('tankFile');
document.getElementById('openFile').addEventListener('click', () => tankFile.click());
tankFile.addEventListener('change', async () => {
  const [file] = tankFile.files;
  tankFile.value = '';
  if (!file) return;
  try {
    if (restoreTank(JSON.parse(await file.text()))) saveNote.textContent = `Loaded ${file.name}.`;
  } catch (error) { complain(`Could not open ${file.name}: ${error.message ?? error}`); }
});

// ---- lighter drawing for slower computers ----
const DETAILS = { full: { ratio: 1.5, half: false }, lighter: { ratio: 1, half: false }, lightest: { ratio: 0.7, half: true } };
const detailList = document.getElementById('detail');
let halfRate = false;
function setDetail(name) {
  const detail = DETAILS[name] ?? DETAILS.full;
  halfRate = detail.half;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, detail.ratio));
  resize();
}
try { detailList.value = localStorage.getItem('octopusDetail') ?? 'full'; } catch { /* not allowed: keep full */ }
if (!DETAILS[detailList.value]) detailList.value = 'full';
setDetail(detailList.value);
detailList.addEventListener('change', () => {
  setDetail(detailList.value);
  try { localStorage.setItem('octopusDetail', detailList.value); } catch { /* not allowed */ }
});

// ---- keyboard keys ----
const pushButton = (selector) => document.querySelector(selector).click();
const flip = (box) => { box.checked = !box.checked; };
const KEYS = {
  h: toggleHelp, '?': toggleHelp, escape: () => { helpCard.hidden = true; },
  ' ': () => flip(pauseBox), s: () => flip(slowBox), f: () => flip(followBox),
  1: () => pushButton('[data-food="crab"]'), 2: () => pushButton('[data-food="shrimp"]'),
  3: () => pushButton('[data-food="fish"]'), 4: () => pushButton('[data-food="clam"]'),
  r: () => pushButton('[data-order="roam"]'), z: () => pushButton('[data-order="sleep"]'), d: () => pushButton('[data-order="hide"]'),
  t: () => brain.tapped(new THREE.Vector3(0, 5, TANK.depth / 2)),
  m: () => pushButton('#mute'), c: nextView, p: togglePanel, l: toggleFullScreen, k: takePhoto, v: toggleRecording,
};
window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName) && event.target.type !== 'checkbox') return;
  const act = KEYS[event.key.toLowerCase()];
  if (!act) return;
  event.preventDefault();
  event.target.blur?.(); // or the key would press the button last clicked as well
  act();
});

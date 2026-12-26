// Plants and seaweeds you can put in, drag, turn, resize and take out; the weed
// and coral already there are planted the same way. One unit is about 10 cm.
// In water a kind cannot live in it browns and shrinks, and comes back when the
// water suits it again. Temperature and salt ranges are from V2_FACTS_NEW.md
// section 2 and V2_RESEARCH.md section 9 where they give them; the rest are a
// builder's guesses.

const BROWNED = new THREE.Color('#7a5a32');
const SEA = [25, 40];
// Most fresh plants stand 15 to 30 C; fern, Anubias and sword do best at 25 to 27.
// The hardy ones given their own `temp` below also live in the cool fresh water
// (guesses, from their being grown in unheated tanks and ponds).
const FRESH = { salt: [0, 3], temp: [15, 30], group: 'Fresh' };

// ---- shape makers: each adds pieces of one colour ----
const spin = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
function piece(kit, color, geometry, at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1]) {
  geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), spin(...turn), new THREE.Vector3(...scale)));
  if (!kit.has(color)) kit.set(color, []);
  kit.get(color).push(geometry.index ? geometry.toNonIndexed() : geometry);
}
const between = (random, [low, high]) => low + random() * (high - low);
const pick = (random, list) => list[Math.floor(random() * list.length)];
const scatter = (random, spread) => [(random() - 0.5) * 2 * spread, 0, (random() - 0.5) * 2 * spread];
const disc = (radius) => new THREE.CircleGeometry(radius, 9);

// A flat leaf that starts at its stalk and stands along y.
function blade(height, width, phase, taper = 1.1, wave = 0.12) {
  const geometry = new THREE.PlaneGeometry(width, height, 1, 14);
  const position = geometry.attributes.position;
  for (let index = 0; index < position.count; index++) {
    const up = position.getY(index) / height + 0.5;
    position.setX(index, position.getX(index) * (taper - up * up) + Math.sin(up * 5 + phase) * wave);
    position.setY(index, up * height);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Ribbons rising from the bottom: grasses.
const grass = ({ count, height, width, spread, colors, taper }) => (kit, random) => {
  for (let index = 0; index < count; index++) {
    piece(kit, pick(random, colors), blade(between(random, height), between(random, width), index, taper),
      scatter(random, spread), [0, random() * TAU, 0]);
  }
};

// Leaves from one spot, each on a stalk and leaning out.
const rosette = ({ count, stalk, long, wide, lean, color }) => (kit, random) => {
  for (let index = 0; index < count; index++) {
    const around = index * 2.4 + random() * 0.5;
    const tilt = between(random, lean);
    const reach = between(random, stalk);
    const out = new THREE.Vector3(Math.sin(around) * Math.sin(tilt), Math.cos(tilt), Math.cos(around) * Math.sin(tilt));
    const tip = out.clone().multiplyScalar(reach);
    piece(kit, color, new THREE.CylinderGeometry(0.035, 0.05, reach, 5), tip.clone().multiplyScalar(0.5).toArray(), [tilt, around, 0]);
    const length = between(random, long);
    piece(kit, color, disc(length / 2), tip.addScaledVector(out, length * 0.45).toArray(), [tilt, around, 0], [wide, 1, 1]);
  }
};

// Stems with something growing at each joint. `joint` adds it.
const stems = ({ count, height, spread, thick, color, lean, joints, joint }) => (kit, random) => {
  for (let stem = 0; stem < count; stem++) {
    const base = new THREE.Vector3(...scatter(random, spread));
    const tall = between(random, height);
    const around = random() * TAU;
    const tilt = between(random, lean);
    const along = new THREE.Vector3(Math.sin(around) * Math.sin(tilt), Math.cos(tilt), Math.cos(around) * Math.sin(tilt));
    piece(kit, color, new THREE.CylinderGeometry(thick * 0.6, thick, tall, 5),
      base.clone().addScaledVector(along, tall / 2).toArray(), [tilt, around, 0]);
    for (let step = 1; step <= joints; step++) {
      joint(kit, random, base.clone().addScaledVector(along, tall * step / joints), step, tilt, around);
    }
  }
};

// Rings of needles or small leaves round a stem: hornwort, waterweed.
const whorl = (color, many, long, wide) => (kit, random, at) => {
  for (let index = 0; index < many; index++) {
    const around = index / many * TAU + random();
    piece(kit, color, blade(long, wide, index, 1.1, 0.02), at.toArray(), [1.15, around, 0]);
  }
};

const fork = (color, long, thick) => (kit, random, at) => {
  for (const side of [-1, 1]) {
    piece(kit, color, new THREE.CylinderGeometry(thick * 0.6, thick, long, 5),
      [at.x + side * long * 0.3, at.y + long * 0.3, at.z + (random() - 0.5) * long * 0.6], [0, 0, -side * 0.8]);
  }
};

// Curled threads heaped together: wire weed, moss, gut weed.
const tangle = ({ count, curl, thick, spread, flat, colors, arc = 4.5 }) => (kit, random) => {
  for (let index = 0; index < count; index++) {
    const [x, , z] = scatter(random, spread);
    const radius = between(random, curl);
    piece(kit, pick(random, colors), new THREE.TorusGeometry(radius, thick, 3, 12, arc),
      [x, radius * 0.3 + random() * spread * flat, z], [random() * Math.PI, random() * TAU, random() * Math.PI]);
  }
};

const PLANTS = [
  // sea
  { kind: 'eelgrass', salt: [10, 37], radius: 1.2, height: 4.5, make: grass({ count: 24, height: [2, 4.5], width: [0.08, 0.13], spread: 1, colors: ['#4f8f4a', '#5d9c4f'], taper: 1.05 }) },
  { kind: 'turtle grass', temp: [20, 32], radius: 1.3, height: 2.6, make: grass({ count: 26, height: [1.2, 2.6], width: [0.14, 0.2], spread: 1.1, colors: ['#4a8b3f', '#6b9a45'], taper: 1.05 }) },
  { kind: 'Posidonia (Neptune grass)', temp: [11, 28], salt: [33, 39], radius: 1.2, height: 7, make: grass({ count: 30, height: [3.5, 7], width: [0.12, 0.17], spread: 0.9, colors: ['#2f7a48', '#3b8a4c', '#8a8a45'], taper: 1.05 }) },
  { kind: 'widgeon grass', salt: [5, 30], radius: 1, height: 2.8, make: grass({ count: 40, height: [1, 2.8], width: [0.04, 0.06], spread: 0.9, colors: ['#73a84c', '#5f9844'] }) },
  { kind: 'giant kelp', temp: [5, 19], radius: 1.2, height: 11, make: stems({ count: 3, height: [8.5, 11], spread: 0.5, thick: 0.09, color: '#7d6a2c', lean: [0, 0.14], joints: 12,
    joint: (kit, random, at, step) => {
      const around = step * 2.3 + random();
      piece(kit, '#9a8434', new THREE.SphereGeometry(0.13, 7, 5), at.toArray(), [0, 0, 0], [1, 1.5, 1]);
      piece(kit, '#8f7a2a', blade(1.6 + random(), 0.42, step), at.toArray(), [1.25, around, 0]);
    } }) },
  { kind: 'sea lettuce', temp: [5, 28], salt: [10, 37], on: 'rock', radius: 0.9, height: 1.8, make: (kit, random) => {
    for (let sheet = 0; sheet < 9; sheet++) {
      const geometry = new THREE.PlaneGeometry(1 + random() * 0.6, 1.2 + random() * 0.8, 8, 8);
      const position = geometry.attributes.position;
      for (let index = 0; index < position.count; index++) {
        const x = position.getX(index);
        const y = position.getY(index);
        const up = y / 2 + 0.5;
        position.setXYZ(index, x * (0.35 + up * 0.65), y + 0.7, Math.sin(x * 7 + sheet) * 0.14 * up + Math.sin(y * 5) * 0.1);
      }
      geometry.computeVertexNormals();
      piece(kit, pick(random, ['#63b845', '#7cc94f']), geometry, scatter(random, 0.3), [(random() - 0.3) * 0.7, random() * TAU, 0]);
    }
  } },
  { kind: 'Caulerpa', temp: [14, 30], radius: 1.4, height: 1.5, make: (kit, random) => {
    for (let runner = 0; runner < 3; runner++) {
      const around = runner * 2.1 + random();
      piece(kit, '#3c8f3f', new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), [0, 0.06, 0], [Math.PI / 2, around, 0]);
      for (let step = -5; step <= 5; step++) {
        piece(kit, '#48a447', blade(0.5 + random(), 0.24, step, 1.25, 0.05),
          [Math.sin(around) * step * 0.24, 0.05, Math.cos(around) * step * 0.24], [0, random() * TAU, 0]);
      }
    }
  } },
  { kind: 'Halimeda (coin weed)', temp: [20, 30], radius: 0.8, height: 1.3, make: stems({ count: 14, height: [0.6, 1.2], spread: 0.4, thick: 0.03, color: '#6f9a4e', lean: [0.1, 0.8], joints: 6,
    joint: (kit, random, at, step, tilt, around) => piece(kit, pick(random, ['#86b35a', '#a5c477']), disc(0.11), at.toArray(), [tilt, around + random(), 0]) }) },
  { kind: 'Chaetomorpha (wire weed)', temp: [10, 30], on: 'ball', radius: 1, height: 1.5, make: tangle({ count: 90, curl: [0.2, 0.55], thick: 0.014, spread: 0.6, flat: 1.6, colors: ['#6fa83c', '#86bb45'] }) },
  { kind: 'Codium (dead man\'s fingers)', temp: [8, 25], on: 'rock', radius: 0.9, height: 2.2, make: stems({ count: 6, height: [0.9, 2], spread: 0.25, thick: 0.13, color: '#2f6b3c', lean: [0.1, 0.6], joints: 2,
    joint: fork('#376f40', 0.6, 0.1) }) },
  { kind: 'Gracilaria (red weed)', temp: [12, 30], on: 'rock', radius: 0.8, height: 1.7, make: stems({ count: 16, height: [0.7, 1.6], spread: 0.3, thick: 0.035, color: '#a63d4a', lean: [0.1, 0.9], joints: 4,
    joint: fork('#bb4a55', 0.35, 0.025) }) },
  { kind: 'Irish moss', temp: [4, 20], on: 'rock', radius: 0.7, height: 1, make: stems({ count: 20, height: [0.4, 0.8], spread: 0.35, thick: 0.06, color: '#7c3352', lean: [0.1, 0.9], joints: 2,
    joint: fork('#93406a', 0.28, 0.05) }) },
  { kind: 'Padina (peacock\'s tail)', temp: [18, 30], on: 'rock', radius: 0.8, height: 0.9, make: (kit, random) => {
    for (let fan = 0; fan < 11; fan++) {
      const size = 0.4 + random() * 0.35;
      const turn = [(random() - 0.5) * 0.8, random() * TAU, 0];
      const at = scatter(random, 0.4);
      piece(kit, '#d8cfae', new THREE.RingGeometry(0.05, size, 14, 1, 0.3, Math.PI - 0.6), at, turn);
      piece(kit, '#a99568', new THREE.TorusGeometry(size * 0.72, 0.022, 3, 16, Math.PI - 0.6).rotateZ(0.3), at, turn);
    }
  } },
  { kind: 'Sargassum', temp: [16, 30], on: 'rock', radius: 1.1, height: 6, make: stems({ count: 6, height: [3, 6], spread: 0.35, thick: 0.05, color: '#86692a', lean: [0.05, 0.35], joints: 11,
    joint: (kit, random, at) => {
      piece(kit, '#a5822f', blade(0.55, 0.17, at.y, 1.2, 0.03), at.toArray(), [1, random() * TAU, 0]);
      if (random() < 0.6) piece(kit, '#c2a04a', new THREE.SphereGeometry(0.08, 6, 4), [at.x + (random() - 0.5) * 0.25, at.y, at.z + (random() - 0.5) * 0.25]);
    } }) },
  { kind: 'bladderwrack', salt: [18, 37], on: 'rock', radius: 1, height: 3.4, make: stems({ count: 7, height: [1.8, 3.2], spread: 0.3, thick: 0.07, color: '#6e6a2a', lean: [0.1, 0.55], joints: 5,
    joint: (kit, random, at) => {
      piece(kit, '#777230', blade(0.8, 0.22, at.y, 1.15, 0.03), at.toArray(), [0.6, random() * TAU, 0]);
      for (const side of [-0.1, 0.1]) piece(kit, '#9a9140', new THREE.SphereGeometry(0.09, 7, 5), [at.x + side, at.y, at.z], [0, 0, 0], [1, 1.4, 0.8]);
    } }) },
  { kind: 'gut weed', salt: [3, 37], on: 'rock', radius: 0.8, height: 1.9, make: grass({ count: 34, height: [0.7, 1.9], width: [0.07, 0.1], spread: 0.5, colors: ['#8fc43f', '#a2d04c'], taper: 1.2 }) },
  // fresh
  { ...FRESH, kind: 'Vallisneria (tape grass)', temp: [10, 30], radius: 1.1, height: 6, sway: 0.75, make: grass({ count: 22, height: [2, 6], width: [0.1, 0.16], spread: 0.8, colors: ['#66b04c', '#7fc257'], taper: 1.05 }) },
  { ...FRESH, kind: 'Java fern', on: 'rock', radius: 0.9, height: 2.6, make: rosette({ count: 12, stalk: [0.2, 0.7], long: [1, 1.9], wide: 0.24, lean: [0.2, 0.9], color: '#3f7d34' }) },
  { ...FRESH, kind: 'Anubias', on: 'rock', radius: 0.9, height: 1.6, sway: 0.08, make: rosette({ count: 10, stalk: [0.35, 0.9], long: [0.6, 0.9], wide: 0.65, lean: [0.3, 1.1], color: '#2f6e33' }) },
  { ...FRESH, kind: 'Java moss', temp: [14, 30], on: 'rock', radius: 0.8, height: 0.5, sway: 0.08, make: tangle({ count: 160, curl: [0.07, 0.15], thick: 0.022, spread: 0.6, flat: 0.45, colors: ['#4c8a2e', '#639f38'], arc: 3.5 }) },
  { ...FRESH, kind: 'Cryptocoryne', radius: 0.8, height: 1.3, make: rosette({ count: 14, stalk: [0.2, 0.7], long: [0.5, 0.9], wide: 0.4, lean: [0.2, 1.1], color: '#6d7a36' }) },
  { ...FRESH, kind: 'Amazon sword', radius: 1.3, height: 4, make: rosette({ count: 16, stalk: [0.6, 2.2], long: [1.2, 2], wide: 0.34, lean: [0.1, 0.8], color: '#4f9a3c' }) },
  { ...FRESH, kind: 'hornwort', temp: [8, 30], radius: 0.9, height: 5, make: stems({ count: 7, height: [2.5, 5], spread: 0.4, thick: 0.03, color: '#3f7a3a', lean: [0.05, 0.4], joints: 16, joint: whorl('#4c8f42', 7, 0.34, 0.035) }) },
  { ...FRESH, kind: 'Egeria (waterweed)', temp: [10, 28], radius: 0.9, height: 4.5, make: stems({ count: 7, height: [2.2, 4.5], spread: 0.4, thick: 0.04, color: '#5a9a3f', lean: [0.05, 0.4], joints: 15, joint: whorl('#72b648', 4, 0.3, 0.09) }) },
  { ...FRESH, kind: 'marimo (moss ball)', temp: [5, 28], on: 'ball', radius: 0.45, height: 0.8, sway: 0, make: (kit) => {
    piece(kit, '#3d7a30', new THREE.IcosahedronGeometry(0.42, 3));
  } },
  { ...FRESH, kind: 'duckweed', temp: [5, 32], on: 'float', radius: 1.6, height: 0.2, sway: 0, make: (kit, random) => {
    for (let leaf = 0; leaf < 70; leaf++) {
      const around = random() * TAU;
      const out = Math.sqrt(random()) * 1.5;
      piece(kit, pick(random, ['#8ccc45', '#a4da55']), disc(0.09), [Math.sin(around) * out, random() * 0.02, Math.cos(around) * out], [-Math.PI / 2, 0, 0]);
      if (leaf % 3 === 0) piece(kit, '#dfe8c0', new THREE.CylinderGeometry(0.006, 0.006, 0.3, 3), [Math.sin(around) * out, -0.15, Math.cos(around) * out]);
    }
  } },
  // anywhere
  { kind: 'weed clump', salt: [0, 99], temp: [-9, 99], group: 'Any water', radius: 1.1, height: 7, make: grass({ count: 9, height: [2.2, 7], width: [0.18, 0.38], spread: 0.8, colors: ['#3f9d5d', '#2f8a6a', '#6aa84a'] }) },
  { kind: 'coral tubes', salt: [25, 45], temp: [-9, 99], group: 'Any water', radius: 1.4, height: 2.2, sway: 0, make: (kit, random) => {
    for (let tube = 0; tube < 16; tube++) {
      const tall = 0.6 + random() * 1.6;
      piece(kit, '#d8707c', new THREE.CylinderGeometry(0.2, 0.14, tall, 8, 1, true), [(random() - 0.5) * 2.4, tall / 2, (random() - 0.5) * 1.8]);
    }
  } },
];
const plantKind = (name) => PLANTS.find((entry) => entry.kind === name);

// ---- planted things ----
let planted = [];
world.placedPlants = [];
World.prototype.plants = function () { return this.placedPlants ?? []; };
const plantSuits = (kind, water = world.water()) => {
  const temp = kind.temp ?? [-9, 99];
  const salt = kind.salt ?? SEA;
  return water.temperature >= temp[0] && water.temperature <= temp[1] && water.salinity >= salt[0] && water.salinity <= salt[1];
};

function refreshPlants() {
  world.placedPlants = planted.map((plant) => plant.entry);
  world.weeds.length = 0;             // the skin colours itself like what grows here
  world.weeds.push(...planted.filter((plant) => plant.kind.on !== 'float' && !plant.loose).map((plant) => [plant.x, plant.z]));
}

// Puts it where it stands, at its size, in its colour.
function settlePlant(plant) {
  const { kind, group, size, health } = plant;
  const margin = Math.min(kind.radius * size * 0.7, 2);
  plant.x = clamp(plant.x, -TANK.width / 2 + margin, TANK.width / 2 - margin);
  plant.z = clamp(plant.z, -TANK.depth / 2 + margin, TANK.depth / 2 - margin);
  const tall = 1 - 0.45 * (1 - health);
  let y;
  if (plant.loose) y = plant.lift;       // pulled up: on its side, rising (below)
  else if (kind.on === 'float') y = TANK.height - 0.15;
  else if (kind.on === 'rock') y = world.surfaceHeight(plant.x, plant.z) - 0.04;
  else if (kind.on === 'ball') y = world.surfaceHeight(plant.x, plant.z) + (kind.radius < 0.5 ? 0.38 * size : 0);
  else y = world.floorHeight(plant.x, plant.z) - 0.05;
  group.position.set(plant.x, y, plant.z);
  group.rotation.set(0, plant.turn, plant.loose ? 1.3 : 0);
  group.scale.set(size, size * tall, size);
  plant.entry.radius = kind.radius * size;
  plant.entry.height = (plant.loose ? kind.radius : kind.height * tall) * size;
  for (const mesh of group.children) mesh.material.uniforms.color.value.set(mesh.userData.color).lerp(BROWNED, 1 - health);
  for (const mesh of group.children) mesh.material.uniforms.accent.value.copy(mesh.material.uniforms.color.value);
}

// Plants have their own limit, kept the same way as the one for toys and stones.
const countOfBeforePlants = things.countOf.bind(things);
things.countOf = (kind) => (kind === 'plants' ? planted.length : countOfBeforePlants(kind));

// Nothing when the tank is full of plants: none is ever taken out to make room.
// `kept` is for what was in the tank already (the weed it came with, everything
// in a saved tank): the limit never stops that.
function addPlant(name, { x, z, turn = 0, size = 1, health = 1, seed = Math.floor(Math.random() * 1e6) }, kept = false) {
  const kind = plantKind(name);
  if (!kind || (!kept && !things.roomFor('plants'))) return null;
  const kit = new Map();
  kind.make(kit, seededRandom(seed));
  const group = new THREE.Group();
  for (const [color, parts] of kit) {
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) {
      const values = new Float32Array(parts.reduce((total, part) => total + part.attributes[name].array.length, 0));
      let at = 0;
      for (const part of parts) { values.set(part.attributes[name].array, at); at += part.attributes[name].array.length; }
      geometry.setAttribute(name, new THREE.BufferAttribute(values, 3));
    }
    for (const part of parts) part.dispose();
    const material = makeFlatMaterial(color, { side: THREE.DoubleSide, sway: kind.sway ?? (kind.on === 'rock' ? 0.2 : 0.55), caustics: 0.6 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.color = color;
    group.add(mesh);
  }
  const plant = { kind, x, z, turn, size: clamp(size, 0.5, 1.8), health: clamp(health, 0, 1), seed, group };
  plant.entry = { name: `the ${kind.kind}`, center: group.position, radius: 1, height: 1, plant };
  scene.add(group);
  planted.push(plant);
  settlePlant(plant);
  refreshPlants();
  return plant;
}

function removePlant(plant) {
  plant.group.removeFromParent();
  for (const mesh of plant.group.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
  planted = planted.filter((other) => other !== plant);
  refreshPlants();
}

// The weed and coral that came with the tank are swapped for ones you can move.
for (const mesh of [...scene.children]) {
  const shape = mesh.geometry?.parameters;
  const isWeed = mesh.material?.uniforms?.sway?.value === 0.55;
  if (isWeed || (shape?.radiusTop === 0.2 && shape?.radiusBottom === 0.14)) mesh.removeFromParent();
}
[...world.weeds].forEach(([x, z], place) => addPlant('weed clump', { x, z, seed: 11 + place }, true));
addPlant('coral tubes', { x: 6.6, z: -7.9, seed: 5 }, true);

// ---- pulled up ----
// Crayfish tear plants up (V2_FACTS_NEW.md, 1d). One that is up floats to the
// top and drifts there until it is dragged down and planted again. Balls and
// floating leaves only get pushed about; coral and kelp hold fast (a guess).
function canUproot(plant) {
  return !plant.loose && !['float', 'ball'].includes(plant.kind.on) && !['coral tubes', 'giant kelp'].includes(plant.kind.kind);
}

// One pulling at it: true when it comes up.
function pullPlant(plant, amount) {
  if (!canUproot(plant)) return false;
  plant.pulled = (plant.pulled ?? 0) + amount;
  if (plant.pulled < 16 * plant.size) return false;
  setLoose(plant, plant.group.position.y);
  return true;
}

function setLoose(plant, from) {
  Object.assign(plant, { loose: true, pulled: 0, lift: from });
  settlePlant(plant);
  refreshPlants();
}

// ---- water ----
let plantClock = 0;
const tickBeforePlants = tick;
tick = function () {
  tickBeforePlants();
  for (const plant of planted) {
    if (!plant.loose) continue;
    const top = TANK.height - 0.3 - Math.min(0.8, plant.kind.radius * plant.size * 0.5);
    plant.lift = Math.min(top, plant.lift + 0.8 * STEP);
    plant.group.position.y = plant.lift;
  }
  plantClock += 1;
  if (plantClock % 20) return;
  const water = world.water();
  for (const plant of planted) {
    const wanted = plantSuits(plant.kind, water) ? 1 : 0;
    const step = 20 * STEP / (wanted ? 180 : 90);
    if (plant.health !== wanted) plant.health = clamp(plant.health + (wanted ? step : -step), 0, 1);
    settlePlant(plant);                // rocks under it may have moved
  }
};
const noticesBeforePlants = waterNotices;
waterNotices = function () {
  const names = [...new Set(planted.filter((plant) => !plantSuits(plant.kind)).map((plant) => plant.kind.kind))];
  const line = names.length ? `Browning in this water: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ' and more' : ''}.` : '';
  return [noticesBeforePlants(), line].filter(Boolean).join(' ');
};

// ---- the mouse ----
let heldPlant = null;                 // being pressed on
let lastPlant = null;                 // the one the "Turn it" button turns
const plantSpot = new THREE.Vector3();

// The plant under the mouse, if nothing solid and no animal is in front of it.
function plantUnder(event) {
  const solid = under(event);
  let limit = solid.point ? solid.point.distanceTo(camera.position) : Infinity;
  let found = null;
  for (const plant of planted) {
    const { center, radius, height } = plant.entry;
    const reach = radius * 0.6;
    const box = new THREE.Box3(new THREE.Vector3(center.x - reach, center.y - 0.2, center.z - reach),
      new THREE.Vector3(center.x + reach, center.y + Math.max(height, 0.4), center.z + reach));
    if (!ray.ray.intersectBox(box, plantSpot)) continue;
    const distance = plantSpot.distanceTo(camera.position);
    if (distance < limit) { limit = distance; found = { plant, point: plantSpot.clone() }; }
  }
  return found && !animalUnder(event, limit) ? found : null;
}

holder.addEventListener('pointerdown', (event) => {
  heldPlant = null;
  if (event.target !== canvas) return;
  const found = plantUnder(event);
  if (!found) return;
  lastPlant = found.plant;
  heldPlant = { ...found, startX: event.clientX, startY: event.clientY, dragging: false, drags: event.button === 0 && !tool };
  if (!heldPlant.drags) return;       // the right button and the tools act on letting go
  lifting = 0;
  event.stopPropagation();
  canvas.setPointerCapture(event.pointerId);
  heldPlant.plane = new THREE.Plane(AXIS_UP, -found.point.y);
  heldPlant.offset = found.plant.group.position.clone().sub(found.point);
}, { capture: true });

holder.addEventListener('pointermove', (event) => {
  if (!heldPlant?.drags) return;
  if (!heldPlant.dragging && Math.hypot(event.clientX - heldPlant.startX, event.clientY - heldPlant.startY) <= 5) return;
  heldPlant.dragging = true;
  Object.assign(heldPlant.plant, { loose: false, pulled: 0 });     // dragged: planted again
  aimRay(event);
  if (!ray.ray.intersectPlane(heldPlant.plane, plantSpot)) return;
  plantSpot.add(heldPlant.offset);
  Object.assign(heldPlant.plant, { x: plantSpot.x, z: plantSpot.z });
  settlePlant(heldPlant.plant);
  refreshPlants();
}, { capture: true });

holder.addEventListener('pointerup', (event) => {
  const held = heldPlant;
  heldPlant = null;
  if (!held || held.dragging || Math.hypot(event.clientX - held.startX, event.clientY - held.startY) > 5) return;
  press = null;                       // the click was for the plant
  if (event.button === 2 || (tool === 'remove' && event.button === 0)) { removePlant(held.plant); return; }
  if (event.button !== 0) return;
  if (tool === 'move') { things.feeding.moveTo(held.point.x, held.point.z); useTool('move'); return; }
  if (tool === 'hide') { complain('Click a toy, a puzzle or one of your own models.'); return; }
  for (const one of chosenOnes()) one.callTo(held.point, null);
  marker.position.copy(held.point).y += 0.15;
  markerAge = 0;
  showOrder();
}, { capture: true });
holder.addEventListener('pointercancel', () => { heldPlant = null; }, { capture: true });

holder.addEventListener('wheel', (event) => {
  if (!heldPlant?.drags) return;
  event.preventDefault();
  event.stopPropagation();
  heldPlant.dragging = true;
  const { plant } = heldPlant;
  if (event.shiftKey) plant.turn = (plant.turn + Math.sign(event.deltaY || event.deltaX) * Math.PI / 24) % TAU;
  else plant.size = clamp(plant.size * (event.deltaY < 0 ? 1.08 : 0.93), 0.5, 1.8);
  settlePlant(plant);
}, { capture: true, passive: false });

// ---- saving ----
const captureBeforePlants = captureTank;
captureTank = function () {
  return { ...captureBeforePlants(),
    plants: planted.map(({ kind, x, z, turn, size, health, seed, loose }) => ({ kind: kind.kind, x, z, turn, size, health, seed, ...(loose ? { loose } : {}) })) };
};
const restoreBeforePlants = restoreTank;
restoreTank = function (data) {
  if (!restoreBeforePlants(data)) return false;
  if (!Array.isArray(data.plants)) return true;
  for (const plant of [...planted]) removePlant(plant);
  for (const saved of data.plants) {
    const numbers = [saved?.x, saved?.z, saved?.turn, saved?.size, saved?.health, saved?.seed];
    const plant = numbers.every(Number.isFinite) ? addPlant(saved.kind, saved, true) : null;
    if (plant && saved.loose === true) setLoose(plant, plant.group.position.y);
  }
  return true;
};

// ---- the panel ----
{
  const list = make('select', { id: 'plantKind' });
  list.setAttribute('aria-label', 'Plant');
  for (const group of ['Sea', 'Fresh', 'Any water']) {
    const box = make('optgroup', { label: group });
    box.append(...PLANTS.filter((kind) => (kind.group ?? 'Sea') === group)
      .map((kind) => make('option', { value: kind.kind, textContent: kind.kind[0].toUpperCase() + kind.kind.slice(1) })));
    list.append(box);
  }
  const add = make('button', { type: 'button', id: 'addPlant', textContent: 'Plant it' });
  add.addEventListener('click', () => {
    const spot = randomSandSpot(world, 3);
    const added = addPlant(list.value, { x: spot.x, z: spot.z });
    if (!added) return;                                 // full: things.onFull has said so
    lastPlant = added;
    if (added.kind.on === 'float') lifting = 1.6;       // look up at the surface
  });
  const turn = make('button', { type: 'button', id: 'turnPlant', textContent: 'Turn it' });
  turn.title = 'Turns the plant you last put in or touched';
  turn.addEventListener('click', () => {
    if (!planted.includes(lastPlant)) return;
    lastPlant.turn = (lastPlant.turn + Math.PI / 8) % TAU;
    settlePlant(lastPlant);
  });
  const row = make('div', { className: 'row' });
  row.style.marginTop = '6px';
  row.append(add, turn);
  document.getElementById('dropHide').closest('.row').nextElementSibling.after(make('h2', { textContent: 'Plants' }), list, row,
    make('div', { className: 'small', textContent: 'Drag to move; right-click takes one out. While holding one, the wheel sizes it and Shift and the wheel turns it.' }));
}

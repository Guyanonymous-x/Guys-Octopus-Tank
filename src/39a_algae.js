// Algae: a film that grows on rock, dropped stones and the four glass walls
// where there is light, thickens when nothing grazes it, and is scraped into
// clean tracks by whatever does.
//
// For grazers (world.algae):
//   at(point)                      how much film is under this spot, 0 to 1
//   graze(point, radius, bite, reach)
//                                  scrapes it away round the spot; returns how
//                                  much was taken, in square units of thick film.
//                                  Film further off than `reach` is left alone.
//   richest(from, { range, least, accept, near, weigh })
//                                  where the most film is near by, or null:
//                                  { point, normal, amount, on, entry }.
//                                  accept(point, normal, on, entry) can turn a
//                                  place down (one the animal cannot get to).
//                                  `near`: how far off film counts half as much
//                                  (a slow animal wants a small figure);
//                                  weigh(on) is how well the animal likes the
//                                  'rock', 'object' or 'glass', 0 for not at all.
// Who grazes it, and how, is in 88_grazers.js (the urchin in its own folder).

const ALGAE_GROW = 0.01;           // a lit clean patch shows film in about 2 minutes, thick in about 8 (weeks in life)
const ALGAE_TICK = 0.5;            // seconds of the tank's time between growth steps
const ALGAE_CELL = 0.3;            // the size of one patch of film, in tank units
const ALGAE_START_SEED = 77;
const ALGAE_REACH = 1.0;           // how far off a surface a spot may be and still count

// Uneven patches: algae never grows like paint.
const algaePatch = (x, y, z) => clamp(1 + 0.55 * Math.sin(x * 1.7 + z * 2.3 + y * 0.4) * Math.cos(y * 2.9 + x * 0.8)
  + 0.3 * Math.sin(z * 3.1 - y * 1.3 + x * 2.2) + 0.2 * Math.sin((x + y + z) * 5.3), 0.2, 2);

const ALGAE_TONES = { thin: new THREE.Color('#b59d55'), mid: new THREE.Color('#79a843'), deep: new THREE.Color('#47832f') };

const ALGAE_VERTEX = `
  varying vec3 vLocal;
  varying vec3 vWorld;
  varying vec3 vNormalWorld;
  varying vec2 vUv;
  void main() {
    vLocal = position;
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const ALGAE_SHADE = `
  ${GLSL_COMMON}
  uniform sampler2D film;
  uniform vec3 thinTone;
  uniform vec3 midTone;
  uniform vec3 deepTone;
  uniform float ripple;
  varying vec3 vLocal;
  varying vec3 vWorld;
  varying vec3 vNormalWorld;
  varying vec2 vUv;
  vec3 algaeTone(float thick) {
    vec3 tone = mix(thinTone, midTone, smoothstep(0.22, 0.5, thick));
    return mix(tone, deepTone, smoothstep(0.6, 0.95, thick));
  }
  float algaeCaustic(vec2 point) {
    vec2 warp = point * 0.75;
    float total = 0.0;
    for (int octave = 0; octave < 3; octave++) {
      float phase = time * (0.32 + 0.11 * float(octave));
      warp += vec2(sin(warp.y * 1.23 + phase), cos(warp.x * 1.07 - phase));
      total += abs(sin(warp.x * 0.93) * cos(warp.y * 0.87));
    }
    return pow(clamp(1.0 - total / 2.2, 0.0, 1.0), 3.0);
  }
`;

// On rock and stone: the film is laid round the shape by the way each point lies
// from its middle.
const ALGAE_ROCK_FRAGMENT = `
  ${ALGAE_SHADE}
  uniform vec3 shape;
  void main() {
    vec3 way = normalize(vLocal / shape);
    vec2 place = vec2(atan(way.z, way.x) / 6.2831853 + 0.5, asin(clamp(way.y, -1.0, 1.0)) / 3.14159265 + 0.5);
    float thick = texture2D(film, place).r;
    float ragged = valueNoise(vWorld * 5.5) - 0.5;
    float cover = smoothstep(0.1, 0.34, thick + ragged * 0.22 * step(0.02, thick));
    if (cover <= 0.01) discard;
    vec3 facing = normalize(vNormalWorld);
    vec3 base = algaeTone(thick);
    base = mix(base, deepTone * 0.72, smoothstep(0.58, 0.66, valueNoise(vWorld * 9.0)) * smoothstep(0.45, 0.85, thick));
    vec3 colour = base * toonBand(dot(facing, lightDirection));
    float glint = smoothstep(0.20, 0.34, algaeCaustic(vWorld.xz + vWorld.y * 0.35));
    colour += vec3(0.10, 0.15, 0.12) * glint * ripple * max(facing.y, 0.0);
    gl_FragColor = vec4(waterTint(colour, vWorld), cover * (0.55 + 0.4 * smoothstep(0.2, 0.7, thick)));
  }
`;

// On glass: a faint haze and small green spots that crowd together as it thickens.
const ALGAE_GLASS_FRAGMENT = `
  ${ALGAE_SHADE}
  uniform float strength;
  void main() {
    float thick = texture2D(film, vUv).r;
    if (thick <= 0.02) discard;
    float grain = valueNoise(vWorld * 4.2);
    float spots = smoothstep(0.78 - thick * 0.5, 0.86 - thick * 0.5, grain) * smoothstep(0.06, 0.3, thick);
    float haze = smoothstep(0.08, 0.9, thick) * 0.2;
    vec3 colour = algaeTone(thick) * 0.95;
    gl_FragColor = vec4(waterTint(colour, vWorld), clamp(haze + spots * 0.6, 0.0, 0.75) * strength);
  }
`;

function makeAlgaeMaterial(fragment, texture, extra, side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({
    vertexShader: ALGAE_VERTEX,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    side,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      time: SHARED.time, lightDirection: SHARED.lightDirection, waterColor: SHARED.waterColor, waterHaze: SHARED.waterHaze, ambient: SHARED.ambient,
      ripple: SHARED.ripple, film: { value: texture },
      thinTone: { value: ALGAE_TONES.thin }, midTone: { value: ALGAE_TONES.mid }, deepTone: { value: ALGAE_TONES.deep },
      ...extra,
    },
  });
}

// One surface with film on it: a grid of patches, `columns` by `rows`.
class AlgaeFilm {
  constructor(columns, rows) {
    this.columns = columns;
    this.rows = rows;
    const count = columns * rows;
    this.amount = new Float32Array(count);
    this.light = new Float32Array(count);      // how well lit each patch is, 0 to 1
    this.quick = new Float32Array(count);      // how readily it grows there
    this.place = new Float32Array(count * 3);  // the middle of each patch, in the tank
    this.pixels = new Uint8Array(count);
    this.texture = new THREE.DataTexture(this.pixels, columns, rows, THREE.RedFormat, THREE.UnsignedByteType);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.tufts = null;
  }

  set(index, value) {
    this.amount[index] = value;
    const byte = Math.round(value * 255);
    if (this.pixels[index] === byte) return;
    this.pixels[index] = byte;
    this.texture.needsUpdate = true;
    this.tufts?.touch(index);
  }

  grow(dt, daylight, warmth) {
    for (let index = 0; index < this.amount.length; index++) {
      const light = this.light[index];
      if (light <= 0) continue;
      const now = this.amount[index];
      const cap = 0.3 + 0.7 * light;            // dim sides stay thin
      if (now >= cap || daylight <= 0) continue;
      this.set(index, Math.min(cap, now + ALGAE_GROW * warmth * daylight * light * this.quick[index] * (0.07 + now) * (1 - now) * dt));
    }
  }

  // The film there is at the start: patches where the light is good.
  seed(random, share) {
    for (let index = 0; index < this.amount.length; index++) {
      const patch = this.quick[index];
      const thick = this.light[index] <= 0 ? 0 : smooth(0.75, 1.6, patch) * this.light[index] * share * (0.75 + random() * 0.5);
      this.set(index, clamp(thick, 0, 1));
    }
  }

  capture() {
    let text = '';
    for (let start = 0; start < this.pixels.length; start += 4096) text += String.fromCharCode(...this.pixels.subarray(start, start + 4096));
    return { columns: this.columns, rows: this.rows, data: btoa(text) };
  }

  // Lays a saved film back, stretched to this surface if the tank has changed size.
  restore(saved) {
    const columns = saved?.columns;
    const rows = saved?.rows;
    if (!(columns > 0 && rows > 0) || typeof saved.data !== 'string') return false;
    let bytes;
    try { bytes = atob(saved.data); } catch { return false; }
    if (bytes.length !== columns * rows) return false;
    for (let row = 0; row < this.rows; row++) {
      const fromRow = Math.min(rows - 1, Math.floor((row + 0.5) / this.rows * rows));
      for (let column = 0; column < this.columns; column++) {
        const fromColumn = Math.min(columns - 1, Math.floor((column + 0.5) / this.columns * columns));
        this.set(row * this.columns + column, bytes.charCodeAt(fromRow * columns + fromColumn) / 255);
      }
    }
    return true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
    this.texture.dispose();
    this.tufts?.dispose();
  }
}

// Short threads of hair algae standing up where the film has grown thick.
class AlgaeTufts {
  constructor(film, parent, spots) {
    this.film = film;
    this.spots = spots; // [{ index, position, normal, length }] in the parent's own space
    this.byIndex = new Map(spots.map((spot, place) => [spot.index, place]));
    const blade = new THREE.ConeGeometry(0.035, 0.34, 4, 1);
    blade.translate(0, 0.16, 0);
    this.mesh = new THREE.InstancedMesh(blade, makeFlatMaterial('#5c9438', { caustics: 0.5 }), spots.length);
    this.mesh.raycast = () => {};   // clicks go to the rock under them
    this.dummy = new THREE.Object3D();
    this.dirty = new Set(spots.map((spot) => spot.index));
    this.flush();
    parent.add(this.mesh);
  }

  touch(index) { if (this.byIndex.has(index)) this.dirty.add(index); }

  flush() {
    if (!this.dirty.size) return;
    for (const index of this.dirty) {
      const place = this.byIndex.get(index);
      const spot = this.spots[place];
      const grown = smooth(0.62, 0.95, this.film.amount[index]);
      this.dummy.position.copy(spot.position);
      this.dummy.quaternion.setFromUnitVectors(AXIS_UP, spot.normal);
      this.dummy.scale.set(spot.size.x * (grown ? 1 : 0), spot.size.y * grown * spot.length, spot.size.z * (grown ? 1 : 0));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(place, this.dummy.matrix);
    }
    this.dirty.clear();
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

// The film round one rock or stone. `mesh` is the solid the film lies on, and
// `shape` its half widths in that mesh's own space.
class RockFilm extends AlgaeFilm {
  constructor(entry, mesh, shape, size) {
    const columns = Math.round(clamp(TAU * size / ALGAE_CELL, 16, 96));
    const rows = Math.round(clamp(Math.PI * size / ALGAE_CELL, 8, 48));
    super(columns, rows);
    this.entry = entry;
    this.base = mesh;
    this.shape = shape.clone();
    this.kind = entry.thing ? 'object' : 'rock';
    this.stamp = '';
    this.mesh = new THREE.Mesh(mesh.geometry, makeAlgaeMaterial(ALGAE_ROCK_FRAGMENT, this.texture, { shape: { value: this.shape } }));
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = 1;
    mesh.add(this.mesh);
    this.cellArea = 4 * Math.PI * size * size / (columns * rows);
  }

  wayOf(column, row, out) {
    const lon = ((column + 0.5) / this.columns - 0.5) * TAU;
    const lat = ((row + 0.5) / this.rows - 0.5) * Math.PI;
    return out.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
  }

  // Where the patches are and how the light falls on them; only when it has moved.
  survey(world) {
    this.base.updateWorldMatrix(true, false);
    const elements = this.base.matrixWorld.elements;
    const stamp = [0, 1, 4, 5, 10, 12, 13, 14].map((at) => Math.round(elements[at] * 20)).join();
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.inverse = (this.inverse ?? new THREE.Matrix4()).copy(this.base.matrixWorld).invert();
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(this.base.matrixWorld);
    const point = new THREE.Vector3();
    const normal = new THREE.Vector3();
    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++) {
        const index = row * this.columns + column;
        this.wayOf(column, row, point);
        normal.copy(point).divide(this.shape).applyMatrix3(normalMatrix).normalize();
        point.multiply(this.shape).applyMatrix4(this.base.matrixWorld);
        this.place.set([point.x, point.y, point.z], index * 3);
        const buried = point.y < world.floorHeight(point.x, point.z) + 0.02;
        // Tops get the light, sides less, undersides almost none.
        this.light[index] = buried ? 0 : clamp(0.42 + 0.58 * normal.y, 0.06, 1);
        this.quick[index] = algaePatch(point.x, point.y, point.z);
      }
    }
    if (!this.tufts) this.plantTufts();
  }

  plantTufts() {
    const random = seededRandom(ALGAE_START_SEED + this.columns);
    const spots = [];
    const scale = new THREE.Vector3();
    this.base.getWorldScale(scale);
    for (let row = 1; row < this.rows - 1; row++) {
      const lat = ((row + 0.5) / this.rows - 0.5) * Math.PI;
      for (let column = row % 3; column < this.columns; column += 3) {
        if (random() > Math.cos(lat) * 0.9) continue;
        const index = row * this.columns + column;
        if (this.light[index] < 0.35) continue;
        const way = this.wayOf(column, row, new THREE.Vector3());
        const normal = way.clone().divide(this.shape).normalize();
        spots.push({
          index, position: way.multiply(this.shape), normal, length: 0.5 + random(),
          size: new THREE.Vector3(1 / scale.x, 1 / scale.y, 1 / scale.z),
        });
      }
    }
    if (spots.length) this.tufts = new AlgaeTufts(this, this.mesh, spots);
  }

  // The patch under a spot and how far off the surface the spot is.
  find(point) {
    const local = point.clone().applyMatrix4(this.inverse).divide(this.shape);
    const length = local.length();
    if (length < 1e-6) return null;
    local.divideScalar(length);
    const surface = local.clone().multiply(this.shape).applyMatrix4(this.base.matrixWorld);
    const row = Math.min(this.rows - 1, Math.floor((Math.asin(clamp(local.y, -1, 1)) / Math.PI + 0.5) * this.rows));
    const column = Math.floor((Math.atan2(local.z, local.x) / TAU + 0.5) * this.columns) % this.columns;
    return { index: row * this.columns + column, row, column, surface, away: surface.distanceTo(point) };
  }

  near(found, radius, each) {
    const acrossRow = this.cellSpan ?? (this.cellSpan = Math.sqrt(this.cellArea));
    const reach = Math.ceil(radius / acrossRow) + 1;
    for (let row = Math.max(0, found.row - reach * 2); row <= Math.min(this.rows - 1, found.row + reach * 2); row++) {
      const round = Math.max(0.05, Math.cos(((row + 0.5) / this.rows - 0.5) * Math.PI));
      const wide = Math.min(Math.floor(this.columns / 2), Math.ceil(reach * 2 / round));
      for (let step = -wide; step <= wide; step++) {
        if (step + wide >= this.columns) break;
        const index = row * this.columns + ((found.column + step) % this.columns + this.columns) % this.columns;
        each(index);
      }
    }
  }

  normalAt(index, out) {
    return out.set(this.place[index * 3] - this.base.matrixWorld.elements[12], this.place[index * 3 + 1] - this.base.matrixWorld.elements[13],
      this.place[index * 3 + 2] - this.base.matrixWorld.elements[14]).normalize();
  }
}

// The film on one glass wall. `facing` points into the tank; `along` runs across it.
class GlassFilm extends AlgaeFilm {
  constructor(scene, name, facing, along, width, depth, strength) {
    const columns = Math.max(8, Math.round(width / ALGAE_CELL));
    const rows = Math.max(8, Math.round(TANK.height / ALGAE_CELL));
    super(columns, rows);
    this.name = name;
    this.kind = 'glass';
    this.entry = null;
    this.facing = facing;
    this.along = along;
    this.width = width;
    this.height = TANK.height;
    this.middle = facing.clone().multiplyScalar(-depth / 2).setY(TANK.height / 2);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, TANK.height),
      makeAlgaeMaterial(ALGAE_GLASS_FRAGMENT, this.texture, { strength: { value: strength } }, THREE.DoubleSide));
    this.mesh.position.copy(this.middle).addScaledVector(facing, 0.005);
    this.mesh.rotation.y = Math.atan2(facing.x, facing.z);
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.cellArea = width * TANK.height / (columns * rows);
  }

  survey(world) {
    for (let row = 0; row < this.rows; row++) {
      const height = (row + 0.5) / this.rows * this.height;
      for (let column = 0; column < this.columns; column++) {
        const index = row * this.columns + column;
        const across = ((column + 0.5) / this.columns - 0.5) * this.width;
        const x = this.middle.x + this.along.x * across;
        const z = this.middle.z + this.along.z * across;
        this.place.set([x, height, z], index * 3);
        const buried = height < world.floorHeight(x, z) + 0.05 || height > TANK.height - 0.3;
        // Glass gets less than a rock top; more of it near the lamp.
        this.light[index] = buried ? 0 : 0.2 + 0.3 * (height / TANK.height);
        this.quick[index] = algaePatch(x, height, z);
      }
    }
  }

  find(point) {
    const off = (point.x - this.middle.x) * this.facing.x + (point.z - this.middle.z) * this.facing.z;
    const across = (point.x - this.middle.x) * this.along.x + (point.z - this.middle.z) * this.along.z;
    if (Math.abs(across) > this.width / 2 + 0.2 || point.y < -0.5 || point.y > this.height) return null;
    const column = Math.floor(clamp(across / this.width + 0.5, 0, 0.9999) * this.columns);
    const row = Math.floor(clamp(point.y / this.height, 0, 0.9999) * this.rows);
    const surface = point.clone().addScaledVector(this.facing, -off);
    return { index: row * this.columns + column, row, column, surface, away: Math.abs(off) };
  }

  near(found, radius, each) {
    const reachColumn = Math.ceil(radius / (this.width / this.columns)) + 1;
    const reachRow = Math.ceil(radius / (this.height / this.rows)) + 1;
    for (let row = Math.max(0, found.row - reachRow); row <= Math.min(this.rows - 1, found.row + reachRow); row++) {
      for (let column = Math.max(0, found.column - reachColumn); column <= Math.min(this.columns - 1, found.column + reachColumn); column++) {
        each(row * this.columns + column);
      }
    }
  }

  normalAt(index, out) { return out.copy(this.facing); }

  dispose() {
    this.mesh.geometry.dispose();
    super.dispose();
  }
}

class Algae {
  constructor(scene, world, things) {
    this.scene = scene;
    this.world = world;
    this.things = things;
    this.rocks = new Map();   // world.rocks entry -> RockFilm
    this.panes = [];
    this.size = '';
    this.owed = 0;
    this.random = seededRandom(ALGAE_START_SEED);
    world.algae = this;
    this.lookRound(true);
  }

  // The four walls, and every rock and loose stone there is now.
  lookRound(first = false) {
    const size = `${TANK.width}x${TANK.depth}x${TANK.height}`;
    if (size !== this.size) {
      const old = new Map(this.panes.map((pane) => [pane.name, pane.capture()]));
      for (const pane of this.panes) pane.dispose();
      const vec = (x, z) => new THREE.Vector3(x, 0, z);
      this.panes = [
        new GlassFilm(this.scene, 'back', vec(0, 1), vec(1, 0), TANK.width, TANK.depth, 1),
        new GlassFilm(this.scene, 'front', vec(0, -1), vec(-1, 0), TANK.width, TANK.depth, 0.35),
        new GlassFilm(this.scene, 'left', vec(1, 0), vec(0, -1), TANK.depth, TANK.width, 0.85),
        new GlassFilm(this.scene, 'right', vec(-1, 0), vec(0, 1), TANK.depth, TANK.width, 0.85),
      ];
      this.size = size;
      for (const pane of this.panes) {
        pane.survey(this.world);
        if (!pane.restore(old.get(pane.name))) pane.seed(this.random, 0.55);
      }
    }
    const present = new Set(this.world.rocks);
    for (const [entry, film] of this.rocks) {
      if (present.has(entry)) continue;
      film.dispose();
      this.rocks.delete(entry);
    }
    for (const entry of this.world.rocks) {
      if (this.rocks.has(entry)) continue;
      const film = this.cover(entry);
      if (!film) continue;
      this.rocks.set(entry, film);
      film.survey(this.world);
      if (first) film.seed(this.random, 0.8); // a tank that has been running a while
    }
  }

  cover(entry) {
    if (!entry.thing) return new RockFilm(entry, entry.mesh, entry.radii, Math.cbrt(entry.radii.x * entry.radii.y * entry.radii.z));
    if (!entry.thing.toy?.stone) return null;
    let solid = null;
    entry.mesh.traverse((part) => { if (!solid && part.isMesh && part.geometry.type === 'DodecahedronGeometry') solid = part; });
    if (!solid) return null;
    return new RockFilm(entry, solid, new THREE.Vector3(0.6, 0.6, 0.6), Math.max(entry.radii.x, entry.radii.z) * 0.8);
  }

  films() { return [...this.rocks.values(), ...this.panes]; }

  update(dt) {
    this.owed += dt;
    if (this.owed >= ALGAE_TICK) {
      this.lookRound();
      const daylight = clamp(((this.things.daylight?.sky ?? 1) - 0.35) / 0.65, 0, 1);
      const warmth = clamp(0.55 + (this.world.water().temperature - 11) / 30, 0.5, 1.1);
      for (const film of this.rocks.values()) film.survey(this.world);
      for (const film of this.films()) film.grow(this.owed, daylight, warmth);
      this.owed = 0;
    }
    for (const film of this.rocks.values()) film.tufts?.flush();
  }

  // The surface nearest a spot, within `reach`: { film, found }.
  surfaceAt(point, reach = ALGAE_REACH) {
    let best = null;
    for (const film of this.films()) {
      if (film.entry) {
        const { center, radii } = film.entry;
        const far = Math.max(radii.x, radii.y, radii.z) + reach + 0.5;
        if (point.distanceToSquared(center) > far * far) continue;
      }
      const found = film.find(point);
      if (!found || found.away > reach || film.light[found.index] <= 0) continue;
      if (!best || found.away < best.found.away) best = { film, found };
    }
    return best;
  }

  at(point) {
    const spot = this.surfaceAt(point);
    return spot ? spot.film.amount[spot.found.index] : 0;
  }

  graze(point, radius = 0.35, bite = 1, reach = ALGAE_REACH + radius) {
    const spot = this.surfaceAt(point, reach);
    if (!spot) return 0;
    const { film, found } = spot;
    const { surface } = found;
    let taken = 0;
    film.near(found, radius, (index) => {
      const now = film.amount[index];
      if (now <= 0) return;
      const away = Math.hypot(film.place[index * 3] - surface.x, film.place[index * 3 + 1] - surface.y, film.place[index * 3 + 2] - surface.z);
      if (away > radius && index !== found.index) return;
      const gone = Math.min(now, bite);
      film.set(index, now - gone);
      taken += gone * film.cellArea;
    });
    return taken;
  }

  richest(from, { range = 8, least = 0.2, accept = null, near = 0, weigh = null } = {}) {
    let best = null;
    let bestScore = 0;
    const point = new THREE.Vector3();
    const normal = new THREE.Vector3();
    for (const film of this.films()) {
      const liked = weigh ? weigh(film.kind) : 1;
      if (liked <= 0) continue;
      // Nothing on it can be near enough: it is not gone through.
      const { entry } = film;
      if (entry ? from.distanceTo(entry.center) > range + Math.max(entry.radii.x, entry.radii.y, entry.radii.z)
        : (from.x - film.middle.x) * film.facing.x + (from.z - film.middle.z) * film.facing.z > range) continue;
      for (let index = 0; index < film.amount.length; index += 2) {
        const amount = film.amount[index];
        if (amount < least || film.light[index] <= 0) continue;
        const away = Math.hypot(film.place[index * 3] - from.x, film.place[index * 3 + 1] - from.y, film.place[index * 3 + 2] - from.z);
        if (away > range) continue;
        const score = liked * amount * (near ? 1 / (1 + away / near) : 1 - away / (range * 1.25));
        if (score <= bestScore) continue;
        if (accept && !accept(point.fromArray(film.place, index * 3), film.normalAt(index, normal), film.kind, film.entry)) continue;
        bestScore = score;
        best = { film, index, amount };
      }
    }
    if (!best) return null;
    point.fromArray(best.film.place, best.index * 3);
    return { point, normal: best.film.normalAt(best.index, normal), amount: best.amount, on: best.film.kind, entry: best.film.entry };
  }

  // Fixed rocks in their order, loose stones in theirs, and the walls by name.
  kept() {
    const entries = this.world.rocks.filter((entry) => this.rocks.has(entry));
    return { rocks: entries.filter((entry) => !entry.thing), stones: entries.filter((entry) => entry.thing) };
  }

  capture() {
    this.lookRound();
    const { rocks, stones } = this.kept();
    return {
      rocks: rocks.map((entry) => this.rocks.get(entry).capture()),
      stones: stones.map((entry) => this.rocks.get(entry).capture()),
      panes: Object.fromEntries(this.panes.map((pane) => [pane.name, pane.capture()])),
    };
  }

  // A save from before there was algae leaves what is growing as it is.
  restore(data) {
    this.lookRound();
    if (!data) return;
    const { rocks, stones } = this.kept();
    rocks.forEach((entry, place) => this.rocks.get(entry).restore(data.rocks?.[place]));
    stones.forEach((entry, place) => this.rocks.get(entry).restore(data.stones?.[place]));
    for (const pane of this.panes) pane.restore(data.panes?.[pane.name]);
    for (const film of this.rocks.values()) film.tufts?.flush();
  }
}

// The burrow: a U-shaped tube in sand and rubble near rock (V2_RESEARCH.md
// section 4). The sand floor cannot be dug into, so it is shown as a dark mouth
// in a low collar of sand and rubble, a second small opening behind, and a plug
// of pebbles at night; what is below the sand is hidden by the sand itself.
//
// Rocks and things can be moved, tipped, stacked or taken out at any time, so
// the burrow only remembers where its door is, and asks the world about the rest.

const MANTIS_STONE_COLOURS = ['#8f8677', '#a79c86', '#716c69', '#b39d74', '#857a80', '#c3b59a'];

// A solid that is lying still and is big enough to build beside.
const mantisSettled = (entry) => !(entry.thing?.falling || entry.thing?.adrift || entry.thing?.dragged || entry.thing?.carried);
const mantisBigEnough = (entry) => Math.max(entry.radii.x, entry.radii.y, entry.radii.z) >= 0.8;

// What stands on a spot of floor, if anything does.
const mantisCovered = (world, point, radius, skip = null) => world.blockedBy(
  new THREE.Vector3(point.x, world.floorHeight(point.x, point.z) + 0.25, point.z), radius, skip);

// Is this a place for a door? `others` are spots to keep well away from.
function mantisDoorFits(world, mouth, out, others) {
  const room = (point, margin) => Math.abs(point.x) <= TANK.width / 2 - margin && Math.abs(point.z) <= TANK.depth / 2 - margin;
  const porch = mouth.clone().addScaledVector(out, 1.1);
  const ahead = mouth.clone().addScaledVector(out, 2);
  if (!room(mouth, 1.2) || !room(porch, 0.8) || !room(ahead, 0.5)) return false;
  if (mantisCovered(world, mouth, 0.3) || mantisCovered(world, porch, 0.4) || mantisCovered(world, ahead, 0.4)) return false;
  return others.every((other) => flatGap(other.point, mouth) >= other.keep);
}

// Where to build: just outside a rock or a settled thing, facing away from it;
// with no rock in the tank, on open sand.
function mantisFindSite(world, from, others) {
  let best = null;
  const probe = new THREE.Vector3();
  for (const entry of world.solids()) {
    if (!mantisSettled(entry) || !mantisBigEnough(entry)) continue;
    const span = Math.max(entry.radii.x, entry.radii.y, entry.radii.z);
    for (let turn = 0; turn < 20; turn++) {
      const angle = turn / 20 * TAU;
      const out = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      let mouth = null;
      for (let reach = 0.2; reach < span + 2; reach += 0.1) {
        probe.copy(entry.center).addScaledVector(out, reach);
        probe.y = world.floorHeight(probe.x, probe.z) + 0.2;
        if (world.gapTo(entry, probe) > 0.45) { mouth = probe.clone(); break; }
      }
      if (!mouth) continue;
      mouth.y = world.floorHeight(mouth.x, mouth.z);
      if (!mantisDoorFits(world, mouth, out, others)) continue;
      const score = flatGap(from, mouth) * 0.2 + (1 - out.z) * 2.5 + Math.random() * 3 + (entry.thing ? 1.5 : 0);
      if (!best || score < best.score) best = { score, mouth, out, entry };
    }
  }
  if (best) return best;
  for (let attempt = 0; attempt < 60; attempt++) {
    const mouth = randomSandSpot(world, 3);
    const angle = attempt < 30 ? (Math.random() - 0.5) * 1.6 : Math.random() * TAU;
    const out = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    if (mantisDoorFits(world, mouth, out, attempt < 45 ? others : [])) return { mouth, out, entry: null };
  }
  const mouth = randomSandSpot(world, 3);
  return { mouth, out: new THREE.Vector3(0, 0, 1), entry: null };
}

class MantisBurrow {
  constructor(scene, world, site, { span = 1, pieces = 10, built = 0, seed = 1 } = {}) {
    this.world = world;
    this.mouth = site.mouth.clone();
    this.out = site.out.clone().setY(0).normalize();
    this.yaw = Math.atan2(this.out.x, this.out.z);
    this.span = span;
    this.seed = seed;
    this.built = 0;
    this.plug = 0;
    this.entry = null;
    this.rockAt = new THREE.Vector3();
    if (site.entry) this.anchor(site.entry);

    const random = seededRandom(seed * 131 + 7);
    this.group = new THREE.Group();
    scene.add(this.group);
    const line = makeOutlineMaterial('#2a1d10', 0.014);
    this.line = line;
    this.materials = [line];
    const paint = (color, caustics = 0.5) => {
      const material = makeFlatMaterial(color, { caustics });
      this.materials.push(material);
      return material;
    };
    const stones = MANTIS_STONE_COLOURS.map((color) => paint(color));
    const sand = paint('#c0a26a', 0.55);

    this.hole = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), paint('#24170d', 0));
    this.hole.geometry.rotateX(-Math.PI / 2);
    const collar = new THREE.TorusGeometry(0.43, 0.1, 8, 28);
    collar.rotateX(Math.PI / 2);
    collar.scale(1, 0.55, 1);
    this.collar = foodPart(this.group, collar, sand, line);
    this.back = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), this.hole.material);
    this.back.geometry.rotateX(-Math.PI / 2);
    this.group.add(this.hole, this.back);

    const stone = (size) => {
      const geometry = new THREE.DodecahedronGeometry(size, 0);
      geometry.scale(1.15, 0.7, 0.95);
      geometry.computeVertexNormals();
      const mesh = foodPart(this.group, geometry, stones[Math.floor(random() * stones.length)], line);
      mesh.rotation.set(random() * 0.6 - 0.3, random() * TAU, random() * 0.6 - 0.3);
      return mesh;
    };
    // The rubble of the collar, in the order it is carried in. The front is left low.
    this.rubble = Array.from({ length: pieces }, (unused, index) => {
      const share = ((index * 0.618 + random() * 0.08) % 1);
      const angle = 0.75 + share * (TAU - 1.5);
      return { mesh: stone(0.075 + random() * 0.085), angle, away: 0.46 + random() * 0.14, high: random() * 0.035 };
    });
    this.backStones = Array.from({ length: 4 }, (unused, index) => ({ mesh: stone(0.06 + random() * 0.05), angle: index * 1.6 + random(), away: 0.22 }));
    // Four that shut the door at night.
    this.plugStones = [[0.02, 0.0, 0.2], [-0.19, 0.08, 0.16], [0.17, 0.1, 0.16], [0.01, -0.18, 0.17]]
      .map(([x, z, size], index) => ({ mesh: stone(size), x, z, asideX: (index % 2 ? 1 : -1) * (0.62 + index * 0.05), asideZ: -0.15 + index * 0.09, size }));

    this.porchAt = new THREE.Vector3();
    this.seatAt = new THREE.Vector3();
    this.place();
    this.setBuilt(built);
    this.setPlug(0);
  }

  anchor(entry) {
    this.entry = entry;
    this.rockAt.copy(entry.center);
  }

  // A point given as sideways and forward of the door, on the sand.
  spot(side, ahead, lift, target = new THREE.Vector3()) {
    target.set(this.mouth.x + (this.out.z * side + this.out.x * ahead) * this.span, 0,
      this.mouth.z + (-this.out.x * side + this.out.z * ahead) * this.span);
    target.y = this.world.floorHeight(target.x, target.z) + lift;
    return target;
  }

  place() {
    this.mouth.y = this.world.floorHeight(this.mouth.x, this.mouth.z);
    this.hole.position.copy(this.mouth).y += 0.035;
    this.collar.position.copy(this.mouth).y += 0.012;
    this.spot(0, -1.05, 0.03, this.back.position);
    const behindBlocked = !!mantisCovered(this.world, this.back.position, 0.1);
    this.back.visible = !behindBlocked;
    for (const piece of this.backStones) {
      this.spot(Math.sin(piece.angle) * piece.away, -1.05 + Math.cos(piece.angle) * piece.away, 0.05, piece.mesh.position);
      piece.hidden = behindBlocked;
    }
    for (const piece of this.rubble) this.spot(Math.sin(piece.angle) * piece.away, Math.cos(piece.angle) * piece.away, 0.045 + piece.high, piece.mesh.position);
  }

  // Where it stands just outside, and where it sits inside: `depth` 0 at the door
  // looking out, 1 right down out of sight; `peek` brings it further out.
  porch(stand) { return this.spot(0, 0.95, stand, this.porchAt); }
  seat(depth, peek = 0) {
    this.spot(0, -0.1 - 0.5 * depth + 0.26 * peek * (1 - depth), 0, this.seatAt);
    // Right down, it is well into the sand bed: a real burrow runs 10 to 20 cm deep.
    this.seatAt.y -= Math.min((0.01 + 1.14 * depth - 0.07 * peek * (1 - depth)) * this.span, SAND_DEPTH - 0.45);
    return this.seatAt;
  }

  setBuilt(share) {
    this.built = clamp(share, 0, 1);
    const open = smooth(0, 0.75, this.built);
    this.hole.visible = this.built > 0.04;
    this.hole.scale.set(open * this.span, 1, open * this.span);
    this.collar.visible = this.built > 0.15;
    this.collar.scale.set(this.span * (0.6 + 0.4 * open), this.span * smooth(0.1, 1, this.built), this.span * (0.6 + 0.4 * open));
    const count = Math.round(this.rubble.length * this.built);
    this.rubble.forEach((piece, index) => {
      piece.mesh.visible = index < count;
      piece.mesh.scale.setScalar(this.span);
    });
    this.back.scale.setScalar(this.span * smooth(0.5, 1, this.built));
    for (const piece of this.backStones) {
      piece.mesh.visible = this.built > 0.8 && !piece.hidden;
      piece.mesh.scale.setScalar(this.span);
    }
  }

  setPlug(amount) {
    this.plug = clamp(amount, 0, 1);
    for (const [index, piece] of this.plugStones.entries()) {
      const share = smooth(index * 0.18, index * 0.18 + 0.46, this.plug);
      const side = lerp(piece.asideX, piece.x, share);
      const ahead = lerp(piece.asideZ, piece.z, share);
      this.spot(side, ahead, lerp(0.05, 0.12, share) * this.span, piece.mesh.position);
      piece.mesh.position.y += Math.sin(Math.PI * share) * 0.18 * this.span;
      piece.mesh.scale.setScalar(this.span * (0.55 + 0.45 * share));
      piece.mesh.visible = this.built >= 0.99;
    }
  }

  // Looks at how things stand now. 'blocked': something is on the door, or the
  // door is no longer inside the tank. 'moved': the rock it was built by has
  // gone or shifted far. Otherwise 'ok'.
  check() {
    const world = this.world;
    this.place();
    this.setPlug(this.plug);
    this.setBuilt(this.built);
    if (Math.abs(this.mouth.x) > TANK.width / 2 - 0.9 || Math.abs(this.mouth.z) > TANK.depth / 2 - 0.9) return 'blocked';
    const covering = mantisCovered(world, this.mouth, 0.18) ?? mantisCovered(world, this.spot(0, 0.6, 0), 0.15);
    if (covering) { this.coveredBy = covering; return 'blocked'; }
    this.coveredBy = null;
    if (!this.entry) return 'ok';
    if (!world.solids().includes(this.entry)) return 'moved';
    return this.entry.center.distanceTo(this.rockAt) > 1.3 ? 'moved' : 'ok';
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((part) => part.geometry?.dispose());
    for (const material of this.materials) material.dispose();
  }
}

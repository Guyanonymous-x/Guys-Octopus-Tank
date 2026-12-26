// Twenty ready-made play things, built from simple shapes, and the bubbles of a squirt.
// `float` says where each one settles: 'float' at the top, 'hang' in mid-water,
// 'sink' on the sand. Lines that start "Real" were checked against published
// reports; lines that start "Claude's guess" were not.
const GUESS = 'Claude\'s guess that it would like this: ';

// Paints one part. `paint` makes a flat colour, `outline` the dark edge.
function toyPart(kit, geometry, color, place = {}, edged = true, side) {
  const material = kit.paint(color);
  if (side) material.side = side;
  return foodPart(kit.group, geometry, material, edged ? kit.outline : null, place);
}

const tube = (points, radius) => new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))), 48, radius, 8);

// One jointed piece of a chain, a rope or a ribbon: its parts are built about its
// own middle, `link.x` along the toy. The physics joins each piece to the next.
function linkPart(kit, link, build) {
  const group = new THREE.Group();
  group.position.x = link.x;
  group.userData.link = link;
  build({ group, paint: kit.paint, outline: kit.outline });
  kit.group.add(group);
}

const TOYS = [
  // ---- they float ----
  { id: 'pill', name: 'pill bottle', float: 'float', size: 1.1,
    note: 'Real case: in an aquarium test an octopus kept squirting a floating pill bottle away as it drifted back (species not confirmed).',
    build(kit) {
      toyPart(kit, new THREE.CylinderGeometry(0.22, 0.22, 0.8, 16), '#d9822b');
      toyPart(kit, new THREE.CylinderGeometry(0.228, 0.228, 0.36, 16), '#f4efe2', {}, false);
      toyPart(kit, new THREE.CylinderGeometry(0.25, 0.25, 0.18, 16), '#f8f8f4', { at: [0, 0.48, 0] });
    } },
  { id: 'pingpong', name: 'ping-pong ball', float: 'float', size: 0.6,
    note: `${GUESS}it is light and darts away at a touch.`,
    build(kit) { toyPart(kit, new THREE.SphereGeometry(0.3, 20, 14), '#f6f3ea'); } },
  { id: 'cork', name: 'cork', float: 'float', size: 0.65,
    note: `${GUESS}it bobs and is easy to grip.`,
    build(kit) {
      toyPart(kit, new THREE.CylinderGeometry(0.21, 0.25, 0.6, 14), '#c79b62', { turn: [0, 0, 1.2] });
    } },
  { id: 'ring', name: 'floating ring', float: 'float', size: 1.3, hollow: 'up',
    note: `${GUESS}an arm can go through it.`,
    build(kit) { toyPart(kit, new THREE.TorusGeometry(0.55, 0.14, 12, 32), '#e4533f', { turn: [Math.PI / 2, 0, 0] }); } },
  { id: 'duck', name: 'rubber duck', float: 'float', size: 1.3,
    note: `${GUESS}a bumpy shape to feel over.`,
    build(kit) {
      toyPart(kit, new THREE.SphereGeometry(0.42, 18, 14), '#f7d23a', { size: [1, 0.72, 1.25] });
      toyPart(kit, new THREE.SphereGeometry(0.25, 16, 12), '#f7d23a', { at: [0, 0.38, 0.3] });
      toyPart(kit, new THREE.ConeGeometry(0.11, 0.2, 10), '#e8802a', { at: [0, 0.34, 0.6], turn: [1.57, 0, 0], size: [1.3, 1, 0.6] });
      toyPart(kit, new THREE.ConeGeometry(0.16, 0.3, 10), '#f7d23a', { at: [0, 0.14, -0.55], turn: [-1.1, 0, 0] });
      for (const side of [-1, 1]) toyPart(kit, new THREE.SphereGeometry(0.04, 8, 6), '#15100c', { at: [side * 0.13, 0.45, 0.5] }, false);
    } },
  { id: 'stick', name: 'stick', float: 'float', size: 2.6,
    note: `${GUESS}something long to pull about.`,
    build(kit) {
      toyPart(kit, tube([[-1.3, 0, 0], [-0.4, 0.06, 0.08], [0.5, -0.04, -0.03], [1.3, 0.05, 0.05]], 0.1), '#7a5a3a');
      toyPart(kit, new THREE.CylinderGeometry(0.045, 0.07, 0.6, 8), '#7a5a3a', { at: [0.25, 0.04, 0.24], turn: [1.05, 0, -0.5] });
    } },

  // ---- they hang in mid-water ----
  { id: 'halfbottle', name: 'half-filled bottle', float: 'hang', size: 2.0,
    note: `${GUESS}it hangs, tips and rolls when pushed.`,
    build(kit) {
      toyPart(kit, new THREE.CylinderGeometry(0.36, 0.36, 1.2, 18), '#a9ded6');
      toyPart(kit, new THREE.CylinderGeometry(0.366, 0.366, 0.55, 18), '#3f8fb0', { at: [0, -0.3, 0] }, false);
      toyPart(kit, new THREE.CylinderGeometry(0.14, 0.34, 0.34, 16), '#a9ded6', { at: [0, 0.76, 0] });
      toyPart(kit, new THREE.CylinderGeometry(0.16, 0.16, 0.16, 14), '#2e6fb5', { at: [0, 1.0, 0] });
    } },
  { id: 'softball', name: 'soft ball', float: 'hang', size: 1.2,
    note: `${GUESS}soft and round, to pass from arm to arm.`,
    build(kit) {
      toyPart(kit, new THREE.SphereGeometry(0.55, 20, 16), '#d9527a');
      for (const turn of [[0, 0, 0], [0, 0, 1.57]]) {
        toyPart(kit, new THREE.TorusGeometry(0.552, 0.04, 8, 36), '#f4e0a0', { turn }, false);
      }
    } },
  { id: 'rope', name: 'knotted rope', float: 'sink', size: 2.6,
    note: `${GUESS}knots give the suckers something to work at. It sinks and drapes over what it lands on.`,
    build(kit) {
      const long = 2.6 / 9;
      for (let place = 0; place < 9; place++) {
        const knot = place === 0 || place === 4 || place === 8;
        const radius = knot ? 0.16 : 0.1;
        linkPart(kit, { x: -1.3 + long * (place + 0.5), radius, half: Math.max(0.02, long / 2 - radius / 2), joint: long / 2 }, (piece) => {
          toyPart(piece, new THREE.CylinderGeometry(0.09, 0.09, long + 0.02, 8), '#cbb98e', { turn: [0, 0, Math.PI / 2] }, false);
          if (place < 8) toyPart(piece, new THREE.SphereGeometry(0.09, 8, 6), '#cbb98e', { at: [long / 2, 0, 0] }, false);
          if (knot) toyPart(piece, new THREE.DodecahedronGeometry(0.19, 0), '#b5a074', { at: [(place - 4) / 4 * long / 2, 0, 0] });
        });
      }
    } },
  { id: 'chain', name: 'chain of rings', float: 'sink', size: 2.4,
    note: `${GUESS}links that move and clink apart from each other. It sinks in a heap.`,
    build(kit) {
      const colours = ['#e4533f', '#f2b63d', '#5bb75b', '#3b7bd4', '#9b59b6'];
      colours.forEach((color, place) => {
        linkPart(kit, { x: (place - 2) * 0.44, radius: 0.22, half: 0.1, joint: 0.22 }, (piece) => {
          toyPart(piece, new THREE.TorusGeometry(0.28, 0.07, 10, 22), color, { turn: [place % 2 ? Math.PI / 2 : 0, 0, 0] });
        });
      });
    } },
  { id: 'ribbon', name: 'ribbon', float: 'hang', size: 2.5,
    note: `${GUESS}it waves in the water.`,
    build(kit) {
      for (let place = 0; place < 10; place++) {
        linkPart(kit, { x: -1.25 + 0.25 * (place + 0.5), radius: 0.03, half: 0.11, joint: 0.125, flat: 0.16 }, (piece) => {
          toyPart(piece, new THREE.PlaneGeometry(0.27, 0.32), '#5bc0be', { turn: [-Math.PI / 2, 0, 0] }, false, THREE.DoubleSide);
          if (place === 0) toyPart(piece, new THREE.SphereGeometry(0.14, 12, 10), '#e9b44c', { at: [-0.12, 0, 0] });
        });
      }
    } },
  { id: 'star', name: 'soft star', float: 'hang', size: 1.5,
    note: `${GUESS}points to hold it by.`,
    build(kit) {
      const shape = new THREE.Shape();
      for (let point = 0; point < 10; point++) {
        const angle = point / 10 * TAU + Math.PI / 2;
        const radius = point % 2 ? 0.3 : 0.68;
        shape[point ? 'lineTo' : 'moveTo'](Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      const star = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2 });
      star.translate(0, 0, -0.09);
      toyPart(kit, star, '#f2a541');
    } },

  // ---- they sink ----
  { id: 'bricks', name: 'toy bricks', float: 'sink', size: 1.4,
    note: 'Real study: common octopuses played with toy bricks, pushing and pulling them (Kuba and others, 2006).',
    build(kit) {
      const stack = [['#d63a2f', 0, 0, 0], ['#2f6fd6', 0.18, 0.34, 0.04], ['#f2c12e', -0.1, 0.68, -0.03]];
      for (const [color, x, y, z] of stack) {
        toyPart(kit, new THREE.BoxGeometry(0.9, 0.32, 0.5), color, { at: [x, y, z] });
        for (const across of [-0.24, 0.24]) {
          toyPart(kit, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12), color, { at: [x + across, y + 0.2, z] });
        }
      }
    } },
  { id: 'jar', name: 'screw-lid jar', float: 'sink', size: 1.6,
    note: `${GUESS}a lid to grip and turn.`,
    build(kit) {
      toyPart(kit, new THREE.CylinderGeometry(0.45, 0.45, 0.9, 20), '#bfe3e0');
      toyPart(kit, new THREE.CylinderGeometry(0.36, 0.45, 0.12, 20), '#bfe3e0', { at: [0, 0.5, 0] });
      toyPart(kit, new THREE.CylinderGeometry(0.4, 0.4, 0.2, 20), '#c0392b', { at: [0, 0.64, 0] });
    } },
  { id: 'coconut', name: 'coconut shell half', float: 'sink', size: 1.7, hollow: 'up',
    note: 'Real octopuses: veined octopuses (another species) carry coconut shell halves to shelter in.',
    build(kit) {
      const bowl = (radius) => new THREE.SphereGeometry(radius, 22, 12, 0, TAU, Math.PI / 2, Math.PI / 2);
      toyPart(kit, bowl(0.75), '#6b4a2e', {}, false, THREE.DoubleSide);
      toyPart(kit, bowl(0.68), '#e8dcc4', {}, false, THREE.DoubleSide);
      toyPart(kit, new THREE.TorusGeometry(0.715, 0.045, 8, 32), '#4a3220', { turn: [Math.PI / 2, 0, 0] });
    } },
  { id: 'snail', name: 'snail shell', float: 'sink', size: 1.2,
    note: `${GUESS}a hollow spiral to probe with an arm tip.`,
    build(kit) {
      for (let place = 0; place < 14; place++) {
        const angle = place * 0.62;
        const size = 0.07 + place * 0.026;
        const out = 0.05 + place * 0.027;
        toyPart(kit, new THREE.SphereGeometry(size, 14, 10), place % 2 ? '#c9a77c' : '#b08a62',
          { at: [Math.cos(angle) * out, Math.sin(angle) * out, place * 0.012] });
      }
    } },
  { id: 'pot', name: 'clay pot', float: 'sink', size: 2.2, hollow: 'up',
    note: `${GUESS}somewhere to push its arms into.`,
    build(kit) {
      const line = [[0.01, -0.7], [0.45, -0.68], [0.72, -0.3], [0.74, 0.15], [0.52, 0.52], [0.4, 0.62], [0.5, 0.74]]
        .map(([x, y]) => new THREE.Vector2(x, y));
      toyPart(kit, new THREE.LatheGeometry(line, 24), '#b5653f', {}, false, THREE.DoubleSide);
      toyPart(kit, new THREE.TorusGeometry(0.5, 0.06, 8, 28), '#8f4a2c', { at: [0, 0.74, 0], turn: [Math.PI / 2, 0, 0] });
    } },
  { id: 'pipe', name: 'short pipe', float: 'sink', size: 2.6, hollow: 'side',
    note: `${GUESS}a tunnel to reach through.`,
    build(kit) {
      toyPart(kit, new THREE.CylinderGeometry(0.55, 0.55, 2.4, 22, 1, true), '#8d99a6', { turn: [0, 0, Math.PI / 2] }, false, THREE.DoubleSide);
      for (const end of [-1.2, 1.2]) {
        toyPart(kit, new THREE.TorusGeometry(0.55, 0.07, 8, 28), '#6c7783', { at: [end, 0, 0], turn: [0, Math.PI / 2, 0] });
      }
    } },
  { id: 'stone', name: 'flat stone', float: 'sink', size: 1.9,
    note: `${GUESS}something to lift and drag over things.`,
    build(kit) { toyPart(kit, slabGeometry(0.7), '#7d8590', { size: [1.2, 0.3, 0.9] }); } },
  { id: 'marble', name: 'glass marble', float: 'sink', size: 0.5,
    note: `${GUESS}small and smooth, and it rolls.`,
    build(kit) {
      toyPart(kit, new THREE.SphereGeometry(0.25, 18, 14), '#3b7bd4');
      toyPart(kit, new THREE.TorusGeometry(0.252, 0.03, 8, 30), '#eef7ff', { turn: [0.9, 0.5, 0] }, false);
    } },
];

// A stone with a face flat on top and another underneath (a dodecahedron turned
// a little), so that squashed flat it can be laid on another like a real slab.
function slabGeometry(radius) {
  return new THREE.DodecahedronGeometry(radius, 0).rotateX(-Math.atan(2 / (1 + Math.sqrt(5))));
}

const TOY_GROUPS = [['float', 'They float'], ['hang', 'They hang in mid-water'], ['sink', 'They sink']];

function buildToy(toy) {
  const kit = {
    group: new THREE.Group(),
    paint: (color) => makeFlatMaterial(color, { caustics: 0.45 }),
    outline: makeOutlineMaterial('#17222c', 0.035),
  };
  toy.build(kit);
  return kit.group;
}

// The bubbles that show a squirt of water from the siphon.
class Puffs {
  constructor(scene) {
    this.bits = Array.from({ length: 48 }, () => ({ position: new THREE.Vector3(), velocity: new THREE.Vector3(), life: 0, size: 0 }));
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#d6f3ff', transparent: true, opacity: 0.55, depthWrite: false }), this.bits.length);
    this.mesh.frustumCulled = false;
    this.next = 0;
    this.dummy = new THREE.Object3D();
    scene.add(this.mesh);
    this.draw();
  }

  emit(from, direction, count = 18) {
    for (let index = 0; index < count; index++) {
      const bit = this.bits[this.next];
      this.next = (this.next + 1) % this.bits.length;
      bit.position.copy(from);
      bit.velocity.copy(direction).multiplyScalar(3 + Math.random() * 4);
      bit.velocity.x += (Math.random() - 0.5) * 1.6;
      bit.velocity.y += (Math.random() - 0.3) * 1.6;
      bit.velocity.z += (Math.random() - 0.5) * 1.6;
      bit.life = 0.7 + Math.random() * 0.7;
      bit.size = 0.04 + Math.random() * 0.09;
    }
  }

  update(dt) {
    for (const bit of this.bits) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      bit.velocity.multiplyScalar(Math.exp(-2.6 * dt));
      bit.velocity.y += 1.6 * dt;
      bit.position.addScaledVector(bit.velocity, dt);
    }
  }

  draw() {
    this.bits.forEach((bit, index) => {
      this.dummy.position.copy(bit.position);
      this.dummy.scale.setScalar(bit.life > 0 ? bit.size * Math.min(1, bit.life * 2) : 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(index, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// The peacock mantis shrimp to look at (Odontodactylus scyllarus): its parts, how
// they are posed, and the flash and bubbles of its strike. What it has follows
// V2_RESEARCH.md section 4: a short shield over the front third, a segmented body,
// stalked eyes each split by a middle band, antenna paddles, a pair of folded
// clubs, three pairs of walking legs, five pairs of paddle legs and a tail fan.
// Green body, orange-red legs, leopard spots on the shield, a bluish head.
//
// Built in design units: about 1.5 from the antennae roots to the tail end,
// facing +Z, its feet at y = -0.2.

const MANTIS_LENGTH = 1.5;

// The colour forms are the app's own guesses around the textbook one.
const MANTIS_COLOURS = {
  green: { shell: '#3f9c56', side: '#2d8383', rear: '#d8552c', head: '#2f8cae', leg: '#e4572b', paddle: '#5ec064', rim: '#ea6c36', tail: '#2b84bc', tailEdge: '#d9432e' },
  olive: { shell: '#76884a', side: '#5d6f4c', rear: '#b9603a', head: '#5b8577', leg: '#c9643a', paddle: '#8da45a', rim: '#c9703f', tail: '#4b7f8a', tailEdge: '#b84f36' },
  teal: { shell: '#24917f', side: '#22708f', rear: '#e2602f', head: '#3a7ec2', leg: '#ee4f2e', paddle: '#3fbd8c', rim: '#f0792f', tail: '#2f6fc4', tailEdge: '#e23a35' },
};

// A shell with its own markings, fixed to the part (they move with it).
const MANTIS_SHELL_VERTEX = `
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const MANTIS_SHELL_FRAGMENT = `
  ${GLSL_COMMON}
  uniform vec3 color;
  uniform vec3 sideColor;
  uniform vec3 edgeColor;
  uniform vec3 spotColor;
  uniform vec3 ringColor;
  uniform float sideFrom;
  uniform float edgeFrom;
  uniform float spots;
  uniform float seed;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vLocal;
  void main() {
    vec3 facing = normalize(vNormalWorld);
    vec3 base = color;
    base = mix(sideColor, base, smoothstep(sideFrom - 0.006, sideFrom + 0.006, vLocal.y));
    if (spots > 0.0 && abs(vLocal.x) > 0.05 && vLocal.z > -0.13) {
      vec3 point = vLocal * 21.0 + seed;
      vec3 cell = floor(point);
      vec3 middle = cell + 0.32 + 0.36 * vec3(hash3(cell + 1.7), hash3(cell + 5.3), hash3(cell + 9.1));
      float away = length(point - middle);
      float size = (0.2 + 0.2 * hash3(cell + 3.9)) * spots;
      if (away < size) base = spotColor;
      else if (away < size * 1.6) base = ringColor;
    }
    base = mix(edgeColor, base, smoothstep(edgeFrom - 0.004, edgeFrom + 0.004, vLocal.z));
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 colour = base * toonBand(dot(facing, lightDirection));
    float rim = 1.0 - max(dot(facing, view), 0.0);
    colour += vec3(0.07, 0.13, 0.16) * smoothstep(0.68, 0.73, rim);
    colour += vec3(0.16) * step(0.975, dot(reflect(-lightDirection, facing), view));
    gl_FragColor = vec4(waterTint(colour, vWorld), 1.0);
  }
`;

function mantisShell(colours, options = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: MANTIS_SHELL_VERTEX,
    fragmentShader: MANTIS_SHELL_FRAGMENT,
    uniforms: {
      time: SHARED.time, lightDirection: SHARED.lightDirection, waterColor: SHARED.waterColor, waterHaze: SHARED.waterHaze, ambient: SHARED.ambient,
      color: { value: new THREE.Color(colours.color) },
      sideColor: { value: new THREE.Color(options.side ?? colours.color) },
      edgeColor: { value: new THREE.Color(options.edge ?? colours.color) },
      spotColor: { value: new THREE.Color('#4a1d1c') },
      ringColor: { value: new THREE.Color('#f3e6bf') },
      sideFrom: { value: options.sideFrom ?? -9 },
      edgeFrom: { value: options.edgeFrom ?? -9 },
      spots: { value: options.spots ?? 0 },
      seed: { value: options.seed ?? 0 },
    },
  });
}

// Flat paint that does not take the floor shadows: its own shadow would darken it.
const MANTIS_NO_SHADOWS = Array.from({ length: 48 }, () => new THREE.Vector4(0, -100, 0, 0));
function mantisPaint(color) {
  const material = makeFlatMaterial(color, { caustics: 0.45 });
  material.uniforms.shadows = { value: MANTIS_NO_SHADOWS };
  return material;
}

function mantisOval(radiusX, radiusY, radiusZ, around = 16, down = 12) {
  const geometry = new THREE.SphereGeometry(1, around, down);
  geometry.scale(radiusX, radiusY, radiusZ);
  return geometry;
}

// A body plate: an oval squared off front and back, so the segments overlap as
// plates and do not look like a string of beads.
function mantisPlate(radiusX, radiusY, radiusZ) {
  const geometry = new THREE.SphereGeometry(1, 18, 14);
  geometry.rotateX(Math.PI / 2);                // poles fore and aft
  const position = geometry.attributes.position;
  for (let index = 0; index < position.count; index++) {
    const along = position.getZ(index);
    position.setZ(index, Math.sign(along) * Math.abs(along) ** 0.55);
  }
  geometry.scale(radiusX, radiusY, radiusZ);
  geometry.computeVertexNormals();
  return geometry;
}

// A tapering rod from one point to another.
function mantisRod(from, to, thick, thin = thick, sides = 7) {
  const start = new THREE.Vector3(...from);
  const along = new THREE.Vector3(...to).sub(start);
  const geometry = new THREE.CylinderGeometry(thin, thick, along.length(), sides, 1, false);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(AXIS_UP, along.clone().normalize()));
  geometry.translate(...start.addScaledVector(along, 0.5).toArray());
  return geometry;
}

function mantisJoint(parent, at, order = 'XYZ') {
  const group = new THREE.Group();
  group.position.set(...at);
  group.rotation.order = order;
  parent.add(group);
  return group;
}

// The whole animal. Returns its moving parts.
function buildMantis(traits, seed = 0) {
  const tones = MANTIS_COLOURS[traits.colour] ?? MANTIS_COLOURS.green;
  const root = new THREE.Group();
  const outline = makeOutlineMaterial('#14100e', 0.011);
  const fine = makeOutlineMaterial('#14100e', 0.006);
  const materials = [];
  const keep = (material) => { materials.push(material); return material; };
  const paint = (color) => keep(mantisPaint(color));
  const add = (parent, geometry, material, line = outline, at = null) => {
    const mesh = foodPart(parent, geometry, material, line);
    if (at) mesh.position.set(...at);
    return mesh;
  };

  const green = paint(tones.shell);
  const blue = paint(tones.head);
  const orange = paint(tones.leg);
  const red = paint('#c93a30');
  const dark = paint('#7d2723');
  const paddle = paint(tones.paddle);
  const rim = paint(tones.rim);
  const tail = paint(tones.tail);
  const tailEdge = paint(tones.tailEdge);
  const heel = paint('#f4ddd0');
  const meral = paint('#d9c8ff');
  const eyeSkin = paint('#7d68c9');
  const band = paint('#2a2158');
  const pupil = paint('#0d0a16');

  // ---- head ----
  add(root, mantisOval(0.115, 0.085, 0.108), blue, outline, [0, 0.042, 0.53]);
  const beak = new THREE.ConeGeometry(0.04, 0.1, 3);
  beak.rotateX(Math.PI / 2);
  beak.scale(1, 0.35, 1);
  add(root, beak, green, fine, [0, 0.105, 0.58]);

  // ---- the shield behind the head, with leopard spots ----
  const carapace = keep(mantisShell({ color: tones.shell }, {
    spots: traits.spots ?? 1, seed: (seed % 97) * 0.37, side: tones.side, sideFrom: -0.035, edge: tones.rear, edgeFrom: -0.205,
  }));
  add(root, mantisOval(0.185, 0.132, 0.245, 24, 18), carapace, outline, [0, 0.052, 0.32]);

  // ---- three free chest segments, with the walking legs under them ----
  const chest = keep(mantisShell({ color: tones.shell }, { side: tones.side, sideFrom: -0.02, edge: tones.rear, edgeFrom: -0.03 }));
  const places = [0.075, -0.015, -0.105];
  for (const [index, place] of places.entries()) add(root, mantisPlate(0.168 - index * 0.003, 0.11, 0.056), chest, outline, [0, 0.027, place]);

  const legs = [];
  for (const side of [-1, 1]) {
    places.forEach((place, index) => {
      const hip = mantisJoint(root, [side * 0.11, -0.04, place], 'YZX');
      add(hip, mantisRod([0, 0, 0], [side * 0.125, -0.045, 0.008], 0.026, 0.021), orange, fine);
      add(hip, mantisOval(0.023, 0.023, 0.023, 8, 6), red, fine, [side * 0.125, -0.045, 0.008]);
      add(hip, mantisRod([side * 0.125, -0.045, 0.008], [side * 0.162, -0.19, 0.022], 0.02, 0.007), orange, fine);
      const foot = new THREE.Object3D();
      foot.position.set(side * 0.162, -0.192, 0.022);
      hip.add(foot);
      legs.push({ hip, foot, side, place: index });
    });
  }

  // ---- the abdomen: six segments in a chain, so it can curl ----
  const widths = [0.17, 0.182, 0.19, 0.19, 0.182, 0.156];
  const heights = [0.112, 0.114, 0.11, 0.104, 0.094, 0.078];
  const segments = [];
  const pleopods = [];
  let parent = root;
  for (let index = 0; index < 6; index++) {
    const segment = mantisJoint(parent, index === 0 ? [0, 0.027, -0.145] : [0, -0.003, -0.1]);
    // The plate is centred 0.05 behind its joint; its rear edge is in the rim colour.
    const skin = keep(mantisShell({ color: tones.shell }, { side: tones.side, sideFrom: -0.03, edge: tones.rear, edgeFrom: -0.033 }));
    add(segment, mantisPlate(widths[index], heights[index], 0.064), skin, outline, [0, 0, -0.05]);
    // A small spine at the back corner of each side.
    for (const side of [-1, 1]) {
      add(segment, mantisRod([side * widths[index] * 0.86, -0.015, -0.065], [side * widths[index] * 1.08, -0.035, -0.115], 0.013, 0.001, 5), rim, null);
      if (index >= 5) continue;
      // A paddle leg with its gills, beating under the segment.
      const root2 = mantisJoint(segment, [side * 0.08, -0.072, -0.045]);
      add(root2, mantisRod([0, 0, 0], [side * 0.018, -0.048, -0.012], 0.014, 0.011, 6), orange, null);
      add(root2, mantisOval(0.046, 0.011, 0.036, 10, 8), rim, fine, [side * 0.035, -0.066, -0.028]);
      pleopods.push({ joint: root2, side, place: index });
    }
    segments.push(segment);
    parent = segment;
  }

  // ---- the tail fan: the telson and two side blades each side ----
  const telson = mantisJoint(parent, [0, 0, -0.1]);
  telson.scale.set(1.35, 1.25, 1.2);            // the broad tail fan
  segments.push(telson);
  add(telson, mantisOval(0.098, 0.036, 0.108), green, outline, [0, 0.004, -0.07]);
  add(telson, mantisOval(0.022, 0.022, 0.092, 10, 8), tail, fine, [0, 0.03, -0.075]);
  for (const side of [-1, 1]) {
    add(telson, mantisOval(0.014, 0.014, 0.062, 8, 6), tail, null, [side * 0.045, 0.028, -0.08]);
    for (const [x, z, long] of [[0.03, -0.165, 0.055], [0.075, -0.135, 0.05]]) {
      add(telson, mantisRod([side * x, 0.004, z], [side * x * 1.25, 0.002, z - long], 0.016, 0.001, 5), tailEdge, fine);
    }
    const outer = mantisJoint(telson, [side * 0.075, -0.012, -0.015]);
    outer.rotation.y = -side * 0.5;
    add(outer, mantisOval(0.055, 0.012, 0.112, 14, 8), tail, fine, [side * 0.012, 0, -0.095]);
    add(outer, mantisOval(0.064, 0.007, 0.124, 14, 8), tailEdge, fine, [side * 0.012, -0.007, -0.1]);
    const inner = mantisJoint(telson, [side * 0.055, -0.03, -0.02]);
    inner.rotation.y = -side * 0.16;
    add(inner, mantisOval(0.034, 0.009, 0.092, 12, 8), tail, fine, [0, 0, -0.08]);
  }

  // ---- stalked eyes, each split by a middle band ----
  const eyes = [];
  for (const side of [-1, 1]) {
    const stalk = mantisJoint(root, [side * 0.048, 0.085, 0.555], 'YXZ');
    add(stalk, mantisRod([0, 0, 0], [side * 0.026, 0.068, 0.026], 0.022, 0.02), blue, fine);
    const eye = mantisJoint(stalk, [side * 0.036, 0.098, 0.036], 'YXZ');
    add(eye, mantisOval(0.048, 0.06, 0.048, 18, 14), eyeSkin, outline);
    const ring = new THREE.TorusGeometry(0.047, 0.0085, 6, 24);
    ring.rotateX(Math.PI / 2);
    add(eye, ring, band, null);
    for (const up of [-1, 1]) add(eye, mantisOval(0.011, 0.013, 0.008, 8, 6), pupil, null, [0, up * 0.027, 0.041]);
    eyes.push({ stalk, eye, side });
  }

  // ---- the two pairs of antennae: three-branched feelers and the paddles ----
  const antennules = [];
  const paddles = [];
  for (const side of [-1, 1]) {
    const feeler = mantisJoint(root, [side * 0.028, 0.07, 0.62]);
    const end = [side * 0.045, 0.045, 0.11];
    add(feeler, mantisRod([0, 0, 0], end, 0.016, 0.012), blue, fine);
    for (const tip of [[0.09, 0.1, 0.37], [0.17, 0.035, 0.35], [0.045, 0.17, 0.3]]) {
      add(feeler, mantisRod(end, [side * tip[0], tip[1], tip[2]], 0.0065, 0.0022, 5), orange, null);
    }
    antennules.push({ joint: feeler, side });

    const scale = mantisJoint(root, [side * 0.075, 0.015, 0.56], 'YXZ');
    add(scale, mantisRod([0, 0, 0], [side * 0.075, 0, 0.055], 0.018, 0.012), blue, fine);
    const blade = mantisJoint(scale, [side * 0.075, 0, 0.055]);
    blade.rotation.y = side * 0.62;
    add(blade, mantisOval(0.042, 0.012, 0.105, 14, 8), paddle, fine, [0, 0.002, 0.09]);
    add(blade, mantisOval(0.052, 0.007, 0.118, 14, 8), rim, fine, [0, -0.004, 0.092]);
    add(scale, mantisRod([side * 0.03, 0.005, 0.04], [side * 0.23, 0.1, 0.34], 0.0065, 0.0016, 5), dark, null);
    paddles.push({ joint: scale, side });
  }

  // ---- small mouth legs, which hold and pick at food ----
  const pickers = [];
  for (const side of [-1, 1]) {
    for (let index = 0; index < 2; index++) {
      const joint = mantisJoint(root, [side * (0.028 + index * 0.02), -0.035, 0.47 - index * 0.055]);
      add(joint, mantisRod([0, 0, 0], [side * 0.012, -0.072, 0.052], 0.012, 0.007, 6), orange, null);
      add(joint, mantisOval(0.012, 0.012, 0.016, 8, 6), dark, null, [side * 0.012, -0.072, 0.052]);
      pickers.push({ joint, side, place: index });
    }
  }

  // ---- the clubs: folded under the head until they strike ----
  const clubs = [];
  for (const side of [-1, 1]) {
    const hinge = mantisJoint(root, [side * 0.105, -0.052, 0.37], 'YXZ');
    add(hinge, mantisRod([0, 0, 0], [0, 0, 0.23], 0.045, 0.062), orange);
    add(hinge, mantisOval(0.052, 0.052, 0.052, 12, 10), rim, outline, [0, 0, 0.23]);
    add(hinge, mantisOval(0.014, 0.038, 0.062, 10, 8), meral, fine, [-side * 0.052, 0.004, 0.13]);
    const elbow = mantisJoint(hinge, [side * 0.014, -0.014, 0.23]);
    add(elbow, mantisRod([0, 0, 0], [0, 0, 0.15], 0.042, 0.06), red);
    const knob = add(elbow, mantisOval(0.072, 0.074, 0.078, 14, 10), heel, outline, [0, 0, 0.17]);
    add(elbow, mantisOval(0.04, 0.024, 0.036, 10, 8), rim, null, [0, 0.062, 0.162]);
    add(elbow, mantisRod([0, -0.052, 0.182], [0, -0.072, 0.055], 0.024, 0.003, 6), dark, fine);
    clubs.push({ hinge, elbow, knob, side });
  }

  return { root, eyes, legs, segments, pleopods, antennules, paddles, pickers, clubs, materials, lines: [outline, fine] };
}

// Puts every part where the pose says. `pose` holds amounts from 0 to 1 and
// running phases; `eyes` the two eyes' angles.
function poseMantis(rig, pose, eyes, clock) {
  const fold = (from, to, amount) => from + (to - from) * clamp(amount, 0, 1);
  for (const club of rig.clubs) {
    const { side } = club;
    let lift = 0.3;
    let out = side * 0.1;
    let bend = 2.7;
    lift = fold(lift, -0.12, pose.spread);
    out = fold(out, side * 1.05, pose.spread);
    bend = fold(bend, 1.45, pose.spread);
    lift = fold(lift, 0.16, pose.cock);
    bend = fold(bend, 3.02, pose.cock);
    const strike = side === pose.hand ? pose.strike : pose.strike * 0.72;
    lift = fold(lift, 0.04, strike);
    out = fold(out, -side * 0.07, strike);
    bend = fold(bend, 0.08, strike);
    lift += pose.chew * 0.12 * Math.sin(clock * 9 + side);
    club.hinge.rotation.set(lift, out, 0);
    club.elbow.rotation.x = bend;
    club.hinge.visible = !pose.blur;
  }

  for (const leg of rig.legs) {
    const phase = pose.walk + leg.place * 2.1 + (leg.side > 0 ? Math.PI : 0);
    const swing = Math.sin(phase) * 0.42 * pose.moving * (1 - pose.swim);
    const raise = Math.max(0, Math.cos(phase)) * 0.34 * pose.moving * (1 - pose.swim);
    const rest = (leg.place - 1) * 0.2;
    leg.hip.rotation.set(0, leg.side * (rest - swing) + leg.side * 0.95 * pose.swim, leg.side * (raise + 0.25 * pose.swim));
  }

  const beating = Math.max(pose.swim, pose.vent * 0.5);
  for (const paddle of rig.pleopods) {
    const phase = clock * (6 + 10 * pose.swim) + paddle.place * 0.95;
    paddle.joint.rotation.x = 0.12 + Math.sin(phase) * (0.06 + 0.65 * beating);
  }

  rig.segments.forEach((segment, index) => {
    segment.rotation.x = -pose.curl * 0.44 + Math.sin(pose.walk * 0.5 + index * 0.7) * 0.025 * pose.moving
      + Math.sin(clock * 1.3 + index * 0.8) * 0.006;
  });

  rig.eyes.forEach((part, index) => {
    const look = eyes[index];
    part.stalk.rotation.set(-look.pitch * 0.22, look.yaw * 0.3, 0);
    part.eye.rotation.set(-look.pitch * 0.8, look.yaw * 0.75, look.roll);
  });

  for (const feeler of rig.antennules) {
    const flick = feeler.side === pose.flickSide ? pose.flick : pose.flick * 0.2;
    feeler.joint.rotation.set(flick * 0.55 + Math.sin(clock * 1.7 + feeler.side) * 0.08,
      Math.sin(clock * 1.1 + feeler.side * 2) * 0.12, 0);
  }
  for (const paddle of rig.paddles) {
    paddle.joint.rotation.set(Math.sin(clock * 0.9 + paddle.side) * 0.1 - 0.25 * pose.spread,
      paddle.side * (Math.sin(clock * 1.4) * 0.12 + 0.3 * pose.spread - 0.35 * pose.swim), 0);
  }
  for (const picker of rig.pickers) {
    picker.joint.rotation.x = Math.sin(clock * 11 + picker.place * 2 + picker.side) * 0.45 * pose.chew;
  }
}

// The show of a strike: one quick flash, a small burst of bubbles (the real club
// leaves a bubble that collapses and hits a second time) and a puff of chips.
const MANTIS_BUBBLES = 18;
class MantisFx {
  constructor(scene) {
    this.flash = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({
      color: '#fff6c8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.flash.visible = false;
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5),
      new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.7, depthWrite: false }), MANTIS_BUBBLES);
    this.mesh.frustumCulled = false;
    this.bits = Array.from({ length: MANTIS_BUBBLES }, () => ({ position: new THREE.Vector3(), velocity: new THREE.Vector3(), life: 0, size: 0 }));
    this.dummy = new THREE.Object3D();
    this.left = 0;
    this.big = 0.3;
    this.mesh.count = 0;
    scene.add(this.flash, this.mesh);
  }

  burst(at, size = 1) {
    this.flash.position.copy(at);
    this.flash.visible = true;
    this.left = 0.11;
    this.big = 0.3 * size;
    for (const bit of this.bits) {
      bit.position.copy(at);
      bit.velocity.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize()
        .multiplyScalar((0.5 + Math.random() * 1.5) * size);
      bit.life = 0.22 + Math.random() * 0.45;
      bit.size = (0.018 + Math.random() * 0.042) * size;
    }
  }

  update(dt) {
    if (this.flash.visible) {
      this.left -= dt;
      this.flash.material.opacity = clamp(this.left / 0.11, 0, 1);
      this.flash.scale.setScalar(this.big * (1.3 - this.left * 4));
      this.flash.rotation.x += dt * 30;
      this.flash.rotation.y += dt * 23;
      if (this.left <= 0) this.flash.visible = false;
    }
    let shown = 0;
    for (const bit of this.bits) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      bit.velocity.multiplyScalar(Math.exp(-6 * dt));
      bit.velocity.y += 1.7 * dt;
      bit.position.addScaledVector(bit.velocity, dt);
      this.dummy.position.copy(bit.position);
      this.dummy.scale.setScalar(Math.max(0.001, bit.size * Math.min(1, bit.life * 5)));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(shown++, this.dummy.matrix);
    }
    this.mesh.count = shown;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.material.color.set('#dff6ff').multiply(SHARED.ambient.value);
  }

  dispose() {
    for (const part of [this.flash, this.mesh]) {
      part.removeFromParent();
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}

// The sharp click of the club. Sound only starts after your first click or key.
function mantisClick(loud = 1) {
  try {
    if (!tankSound.context || tankSound.muted) return;
    tankSound.note(3400, 800, 0.03, 0.34 * loud);
    tankSound.hiss('highpass', 6500, 3200, 0.045, 0.5 * loud);
    tankSound.played.click = (tankSound.played.click ?? 0) + 1;
  } catch { /* the sound part is not there yet */ }
}

// Sand thrown up by digging or a landing.
function mantisSand(x, z, count, spread = 1.1) {
  try { sandTrail.puff(x, z, count, spread); } catch { /* no sand marks yet */ }
}

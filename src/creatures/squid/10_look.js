// The bigfin reef squid's shape and skin (V2_RESEARCH.md, section 2). One set of
// geometry serves every squid; each has materials of its own, so it can show its
// own colours. All the bending (fins, arms, tentacles, breathing) is done by the
// graphics card from a few numbers, so a school costs little to draw.
//
// Model space: +z is toward the arm tips, +y is its back, 1 = the mantle's length.
const SQUID_SHAPE = {
  tail: -0.62,            // the blunt point of the mantle
  front: 0.38,            // the open edge of the mantle, behind the head
  girth: 0.14,            // the mantle's widest half width
  fin: 0.165,             // each oval fin at its widest
  armRoot: 0.555,         // where the arms start
  mouth: 0.6,             // where food is held
  reach: 1.3,             // how far a tentacle shoots past the arm roots
};
const SQUID_PARTS = { skin: 0, iris: 1, pupil: 2, funnel: 3, inside: 4, glint: 5 };

function squidGirth(along) {
  const share = clamp((along - SQUID_SHAPE.tail) / (SQUID_SHAPE.front - SQUID_SHAPE.tail), 0, 1);
  if (share < 0.55) return SQUID_SHAPE.girth * Math.sin(share / 0.55 * Math.PI / 2) ** 0.72;
  return SQUID_SHAPE.girth * (1 - 0.16 * (share - 0.55) / 0.45);
}

// ---- geometry ----
function squidMantle() {
  const around = 22;
  const rows = [];
  for (let row = 1; row <= 28; row++) {
    const along = lerp(SQUID_SHAPE.tail, SQUID_SHAPE.front, (row / 28) ** 1.12);
    rows.push([along, squidGirth(along)]);
  }
  rows.push([SQUID_SHAPE.front - 0.004, squidGirth(SQUID_SHAPE.front) * 0.8], [SQUID_SHAPE.front - 0.03, 0.05]);
  const points = [0, 0, SQUID_SHAPE.tail];
  for (const [along, girth] of rows) {
    for (let step = 0; step < around; step++) {
      const angle = step / around * TAU;
      points.push(Math.sin(angle) * girth, Math.cos(angle) * girth * 0.92, along);
    }
  }
  const index = [];
  const at = (row, step) => 1 + row * around + (step % around);
  for (let step = 0; step < around; step++) index.push(0, at(0, step), at(0, step + 1));
  for (let row = 0; row < rows.length - 1; row++) {
    for (let step = 0; step < around; step++) {
      index.push(at(row, step), at(row + 1, step), at(row, step + 1), at(row, step + 1), at(row + 1, step), at(row + 1, step + 1));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Two oval fins down nearly the whole mantle (83 to 97% of its length).
function squidFins() {
  const rows = 36;
  const columns = 6;
  const points = [];
  const fin = [];
  const index = [];
  const from = SQUID_SHAPE.tail + 0.012;
  const to = SQUID_SHAPE.front - 0.075;
  for (const side of [-1, 1]) {
    const first = points.length / 3;
    for (let row = 0; row <= rows; row++) {
      const share = row / rows;
      const along = lerp(from, to, share);
      const wide = SQUID_SHAPE.fin * Math.max(0, Math.sin(Math.PI * clamp(share * 0.96 + 0.02, 0, 1))) ** 0.62;
      const root = squidGirth(along) * 0.9;
      for (let column = 0; column <= columns; column++) {
        const across = column / columns;
        points.push(side * (root + across * wide), 0.012, along);
        fin.push(across, share, side);
      }
    }
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const here = first + row * (columns + 1) + column;
        const next = here + columns + 1;
        index.push(here, next, here + 1, here + 1, next, next + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('fin', new THREE.Float32BufferAttribute(fin, 3));
  return geometry;
}

// Eight arms and two tentacles as tubes: a vertex says how far along (x), how far
// round (y) and which one (z: 8 and 9 are the tentacles). The card shapes them.
function squidArms() {
  const along = 18;
  const around = 7;
  const points = [];
  const index = [];
  for (let arm = 0; arm < 10; arm++) {
    const first = points.length / 3;
    for (let row = 0; row <= along; row++) {
      for (let step = 0; step <= around; step++) points.push(row / along, step / around * TAU, arm);
    }
    for (let row = 0; row < along; row++) {
      for (let step = 0; step < around; step++) {
        const here = first + row * (around + 1) + step;
        const next = here + around + 1;
        index.push(here, here + 1, next, here + 1, next + 1, next);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return geometry;
}

// The head, the two big eyes, the funnel and what shows through the clear mantle,
// all one piece with a colour and a kind of part at each point.
function squidHead(eyeSize) {
  const points = [];
  const normals = [];
  const tones = [];
  const parts = [];
  const sides = [];
  const thick = [];
  const index = [];
  const add = (geometry, part, tone, { at = [0, 0, 0], size = [1, 1, 1], turn = null, side = 0, line = 0 } = {}) => {
    const piece = geometry.clone();
    piece.scale(...size);
    if (turn) { piece.rotateX(turn[0]); piece.rotateY(turn[1]); piece.rotateZ(turn[2]); }
    piece.translate(...at);
    piece.computeVertexNormals();
    const first = points.length / 3;
    const position = piece.attributes.position;
    const normal = piece.attributes.normal;
    const colour = new THREE.Color(tone);
    for (let vertex = 0; vertex < position.count; vertex++) {
      points.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex));
      normals.push(normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex));
      tones.push(colour.r, colour.g, colour.b);
      parts.push(part);
      sides.push(side);
      thick.push(line);
    }
    for (let corner = 0; corner < piece.index.count; corner++) index.push(first + piece.index.getX(corner));
    geometry.dispose();
    piece.dispose();
  };
  add(new THREE.SphereGeometry(1, 20, 14), SQUID_PARTS.skin, '#ffffff', { at: [0, -0.002, 0.455], size: [0.107, 0.094, 0.135], line: 1 });
  const eye = 0.074 * eyeSize;
  for (const side of [-1, 1]) {
    const out = 0.076 + eye * 0.19;
    add(new THREE.SphereGeometry(eye, 18, 14), SQUID_PARTS.iris, '#79c9a4', { at: [side * out, 0.014, 0.462], size: [0.78, 1, 1], side, line: 0.8 });
    add(new THREE.TorusGeometry(eye * 0.6, eye * 0.11, 8, 22), SQUID_PARTS.iris, '#c6f0d8',
      { at: [side * (out + eye * 0.66), 0.014, 0.466], turn: [0, Math.PI / 2, 0], side });
    add(new THREE.SphereGeometry(eye * 0.53, 14, 12), SQUID_PARTS.pupil, '#0a0d14', { at: [side * (out + eye * 0.56), 0.012, 0.466], size: [0.5, 0.95, 1.12], side });
    add(new THREE.SphereGeometry(eye * 0.13, 8, 6), SQUID_PARTS.glint, '#f4fffb', { at: [side * (out + eye * 0.85), 0.012 + eye * 0.24, 0.466 + eye * 0.2], side });
  }
  add(new THREE.CylinderGeometry(0.017, 0.034, 0.1, 10, 1, false), SQUID_PARTS.funnel, '#c9d8dc', { at: [0, -0.082, 0.43], turn: [Math.PI / 2, 0, 0], line: 0.6 });
  // Inside: the gut and ink sac, seen through the mantle.
  add(new THREE.SphereGeometry(1, 14, 10), SQUID_PARTS.inside, '#7c4a5e', { at: [0, -0.012, -0.1], size: [0.038, 0.034, 0.23] });
  add(new THREE.SphereGeometry(1, 10, 8), SQUID_PARTS.inside, '#2a2350', { at: [0, -0.036, 0.1], size: [0.026, 0.024, 0.065] });
  add(new THREE.SphereGeometry(1, 10, 8), SQUID_PARTS.inside, '#c98a6a', { at: [0, -0.004, 0.19], size: [0.045, 0.04, 0.085] });
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tones, 3));
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(parts, 1));
  geometry.setAttribute('eyeSide', new THREE.Float32BufferAttribute(sides, 1));
  geometry.setAttribute('thick', new THREE.Float32BufferAttribute(thick, 1));
  return geometry;
}

// An ink blob that holds together, about the size and shape of the squid itself:
// a decoy (cephalopods make such blobs as well as clouds).
function squidBlob() {
  const random = seededRandom(97);
  const points = [];
  const normals = [];
  const index = [];
  for (let lump = 0; lump < 11; lump++) {
    const share = lump / 10;
    const ball = new THREE.IcosahedronGeometry(0.075 + 0.085 * Math.sin(Math.PI * (share * 0.8 + 0.1)) * (0.7 + random() * 0.6), 2);
    ball.translate((random() - 0.5) * 0.12, (random() - 0.5) * 0.1, lerp(-0.5, 0.5, share));
    const first = points.length / 3;
    const position = ball.attributes.position;
    const normal = ball.attributes.normal;
    for (let vertex = 0; vertex < position.count; vertex++) {
      points.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex));
      normals.push(normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex));
      index.push(first + vertex);
    }
    ball.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

// ---- skin ----
// Colour-cell dots that grow and shrink (chromatophores), glinting green and red
// flecks, and the patterns it signals with. `at` is a spot on the body itself, so
// the marks stay where they are as it moves.
const SQUID_SKIN = `
  uniform float pale;
  uniform float dark;
  uniform float banded;
  uniform float refusal;
  uniform float courting;
  uniform float spotted;
  uniform float shine;
  uniform float seed;
  uniform vec3 clearColor;
  uniform vec3 spotColor;
  uniform vec3 darkColor;

  float squidDots(vec3 point, float size) {
    vec3 cell = floor(point);
    vec3 middle = 0.28 + 0.44 * vec3(hash3(cell), hash3(cell + 17.1), hash3(cell + 31.7));
    return 1.0 - smoothstep(size - 0.07, size + 0.02, length(point - cell - middle));
  }

  vec4 squidSkin(vec3 at, vec3 facing, vec3 world, float alpha) {
    vec3 view = normalize(cameraPosition - world);
    float top = smoothstep(-0.05, 0.07, at.y);
    float shown = 1.0 - pale * 0.88;
    vec3 base = mix(vec3(0.90, 0.94, 0.95), clearColor, top);
    base = mix(base, vec3(0.97, 0.98, 0.99), pale * 0.75);
    float open = clamp(0.17 + dark * 0.12 + banded * 0.05 - pale * 0.14, 0.02, 0.3);
    float chroma = squidDots(at * 27.0 + seed, open * (0.62 + 0.38 * top)) * spotted * shown;
    float small = squidDots(at * 49.0 + seed * 3.0, open * 0.8) * spotted * shown * top;
    base = mix(base, spotColor, clamp(chroma * 0.9 + small * 0.6, 0.0, 1.0));
    float shade = dark * (0.45 + 0.4 * top);
    base = mix(base, darkColor, shade);
    float bands = smoothstep(0.25, 0.6, sin(at.z * 27.0 + 1.0)) * (0.35 + 0.65 * top) * banded;
    base = mix(base, darkColor, bands * 0.85);
    // A female's "no": a dark stripe down the back and dark blotches.
    float stripe = (1.0 - smoothstep(0.018, 0.038, abs(at.x))) * top;
    float blotch = squidDots(at * 7.0 + 4.0, 0.3) * top;
    base = mix(base, darkColor * 0.6, refusal * max(stripe, blotch));
    // A courting male: dark lines along the roots of the fins, white flecks.
    float line = (1.0 - smoothstep(0.012, 0.03, abs(abs(at.x) - 0.11))) * step(at.z, 0.34);
    base = mix(base, darkColor * 0.55, courting * line);
    base = mix(base, vec3(1.0), courting * squidDots(at * 17.0 + 9.0, 0.2) * top * 0.85);
    // Glinting green and red flecks, which wink as it or you move.
    vec3 fleck = at * 34.0 + seed * 7.0 + 11.3;
    float roll = hash3(floor(fleck) + 5.5);
    float wink = smoothstep(0.15, 0.95, sin(time * 1.4 + roll * 40.0 + dot(view, vec3(9.0, 5.0, 7.0))));
    float glint = squidDots(fleck, 0.24) * step(0.55, roll) * wink * shine * (0.3 + 0.7 * top);
    vec3 gleam = fract(roll * 13.0) > 0.45 ? vec3(0.30, 1.0, 0.62) : vec3(1.0, 0.42, 0.40);
    base = mix(base, gleam, clamp(glint, 0.0, 1.0));

    vec3 colour = base * toonBand(dot(facing, lightDirection));
    float edge = 1.0 - abs(dot(facing, view));
    float rim = smoothstep(0.66, 0.80, edge);
    colour = mix(colour, vec3(0.10, 0.16, 0.22), rim * 0.72);
    colour += vec3(0.18) * step(0.972, dot(reflect(-lightDirection, facing), view));
    colour = mix(colour, gleam, glint * 0.5);
    float solid = max(max(rim, clamp(chroma + glint + small * 0.5, 0.0, 1.0) * 0.85), max(shade, bands * 0.8));
    return vec4(waterTint(colour, world), mix(alpha - pale * 0.08, 0.94, clamp(solid, 0.0, 1.0)));
  }
`;

const SQUID_VARYINGS = `
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vAt;
`;

const SQUID_PLACE = `
    vec4 world = modelMatrix * vec4(local, 1.0);
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * facing);
    gl_Position = projectionMatrix * viewMatrix * world;
`;

const SQUID_MANTLE_VERTEX = `
  uniform float breath;
  ${SQUID_VARYINGS}
  void main() {
    vAt = position;
    float middle = smoothstep(-0.6, -0.2, position.z);
    vec3 local = vec3(position.xy * (1.0 - breath * middle), position.z);
    vec3 facing = normal;
    ${SQUID_PLACE}
  }
`;

const SQUID_MANTLE_FRAGMENT = `
  ${GLSL_COMMON}
  ${SQUID_SKIN}
  ${SQUID_VARYINGS}
  void main() {
    gl_FragColor = squidSkin(vAt, normalize(vNormalWorld), vWorld, 0.56);
  }
`;

// A wave runs along each fin: backward to go arms first, forward to go tail first.
const SQUID_FIN_VERTEX = `
  attribute vec3 fin;
  uniform float wave;
  uniform float flap;
  uniform float fold;
  uniform float steer;
  ${SQUID_VARYINGS}
  varying float vAcross;
  void main() {
    vAt = position;
    vAcross = fin.x;
    float turn = fin.y * 11.0 - wave + fin.z * steer;
    float reach = pow(fin.x, 1.25);
    float body = 0.35 + 0.65 * sin(3.14159 * fin.y);
    vec3 local = position;
    float root = abs(position.x) - fin.x * 0.165;
    local.x = mix(local.x, fin.z * max(root, 0.02), fold * fin.x * 0.75);
    local.y += flap * reach * body * sin(turn) - fold * fin.x * 0.035 - fin.x * fin.x * 0.034 * body * (1.0 - fold);
    float slopeAlong = flap * reach * body * cos(turn) * 11.0;
    float slopeAcross = flap * sin(turn) * 6.0 * fin.z;
    vec3 facing = normalize(vec3(-slopeAcross * 0.35, 1.0, -slopeAlong * 0.35));
    ${SQUID_PLACE}
  }
`;

const SQUID_FIN_FRAGMENT = `
  ${GLSL_COMMON}
  ${SQUID_SKIN}
  ${SQUID_VARYINGS}
  varying float vAcross;
  void main() {
    vec3 facing = normalize(vNormalWorld);
    if (!gl_FrontFacing) facing = -facing;
    vec4 colour = squidSkin(vec3(vAt.x, 0.06, vAt.z), facing, vWorld, 0.42);
    float edge = smoothstep(0.86, 0.93, vAcross);
    colour.rgb = mix(colour.rgb, waterTint(vec3(0.80, 0.93, 0.96), vWorld), edge * 0.7);
    colour.a = max(colour.a, edge * 0.85);
    gl_FragColor = colour;
  }
`;

// Where each arm and tentacle lies, from a few numbers.
const SQUID_ARM_SHAPE = `
  uniform float time;
  uniform float spread;
  uniform float raise;
  uniform float wiggle;
  uniform float hold;
  uniform float reach;
  uniform float seed;
  uniform float armScale;
  uniform vec3 holdAt;
  uniform vec3 strikeAt;

  float armAngle(float arm) {
    if (arm > 8.5) return -2.45;
    if (arm > 7.5) return 2.45;
    return (arm + 0.5) * 0.785398;
  }

  vec3 armPoint(float along, float arm) {
    float angle = armAngle(arm);
    vec3 radial = vec3(sin(angle), cos(angle), 0.0);
    vec3 side = vec3(cos(angle), -sin(angle), 0.0);
    bool tentacle = arm > 7.5;
    float ring = tentacle ? 0.028 : 0.056;
    vec3 root = vec3(0.0, -0.006, 0.555) + radial * ring;
    vec3 point;
    if (tentacle) {
      vec3 rest = root + vec3(0.0, 0.0, 0.43 * armScale * along) + radial * (spread * 0.16 * along * along - ring * 0.6 * along);
      float left = 1.0 - along;
      vec3 shot = root * left * left + (root + vec3(0.0, 0.0, 0.5)) * 2.0 * left * along + strikeAt * along * along;
      point = mix(rest, shot, reach);
      point = mix(point, holdAt + radial * 0.03, hold * smoothstep(0.3, 1.0, along));
    } else {
      float pair = min(arm, 7.0 - arm);
      float span = armScale * (pair < 0.5 ? 0.36 : pair < 1.5 ? 0.43 : pair < 2.5 ? 0.5 : 0.47);
      float lifted = pair < 0.5 ? 1.0 : pair < 1.5 ? 0.5 : 0.0;
      point = root + vec3(0.0, 0.0, span * along * (1.0 - 0.28 * min(1.0, spread) - 0.3 * raise * lifted));
      point += radial * (spread * span * pow(along, 1.25) - ring * 0.82 * along * (1.0 - min(1.0, spread * 2.0)));
      point.y += raise * span * 1.15 * pow(along, 1.5) * lifted;
      vec3 held = holdAt + radial * (0.085 - 0.045 * along);
      point = mix(point, held, hold * smoothstep(0.05, 1.0, along));
    }
    float loose = wiggle * along * (1.0 - hold) * (1.0 - reach);
    point += side * sin(time * 2.1 + along * 5.0 + arm * 1.7 + seed) * 0.016 * loose;
    point += radial * sin(time * 1.6 + along * 4.0 + arm * 2.9 + seed) * 0.012 * loose;
    return point;
  }

  float armWidth(float along, float arm) {
    if (arm > 7.5) {
      float club = smoothstep(0.66, 0.8, along) * (1.0 - smoothstep(0.86, 1.0, along));
      return 0.0125 - 0.006 * smoothstep(0.9, 1.0, along) + 0.019 * club;
    }
    return mix(0.027, 0.0035, pow(along, 0.85));
  }

  void armSurface(out vec3 local, out vec3 facing) {
    float along = position.x;
    float spin = position.y;
    float arm = position.z;
    float angle = armAngle(arm);
    vec3 side = vec3(cos(angle), -sin(angle), 0.0);
    vec3 point = armPoint(along, arm);
    vec3 ahead = armPoint(min(along + 0.03, 1.0), arm) - armPoint(max(along - 0.03, 0.0), arm);
    vec3 forward = normalize(ahead + vec3(0.0, 0.0, 0.00001));
    vec3 first = normalize(cross(forward, side) + vec3(0.00001, 0.00001, 0.0));
    vec3 second = cross(forward, first);
    facing = first * cos(spin) + second * sin(spin);
    local = point + facing * armWidth(along, arm);
  }
`;

const SQUID_ARM_VERTEX = `
  ${SQUID_ARM_SHAPE}
  ${SQUID_VARYINGS}
  varying float vInner;
  varying float vAlong;
  varying float vRound;
  void main() {
    vec3 local;
    vec3 facing;
    armSurface(local, facing);
    vAlong = position.x;
    vRound = position.y;
    vInner = -cos(position.y);
    vAt = vec3(local.x, local.y + 0.02, local.z);
    ${SQUID_PLACE}
  }
`;

const SQUID_ARM_FRAGMENT = `
  ${GLSL_COMMON}
  ${SQUID_SKIN}
  ${SQUID_VARYINGS}
  varying float vInner;
  varying float vAlong;
  varying float vRound;
  void main() {
    vec4 colour = squidSkin(vAt, normalize(vNormalWorld), vWorld, 1.0);
    // Two rows of suckers on the inner side.
    float sucker = step(0.55, vInner) * step(0.55, sin(vAlong * 74.0)) * step(0.15, abs(sin(vRound)));
    colour.rgb = mix(colour.rgb, waterTint(vec3(0.97, 0.94, 0.90), vWorld), sucker * 0.8);
    gl_FragColor = vec4(colour.rgb, 1.0);
  }
`;

const SQUID_ARM_LINE_VERTEX = `
  ${SQUID_ARM_SHAPE}
  varying vec3 vWorld;
  void main() {
    vec3 local;
    vec3 facing;
    armSurface(local, facing);
    vec4 world = modelMatrix * vec4(local + facing * 0.0075, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const SQUID_LINE_FRAGMENT = `
  uniform vec3 waterColor;
  uniform vec3 ambient;
  varying vec3 vWorld;
  void main() {
    float distant = smoothstep(24.0, 75.0, length(vWorld - cameraPosition));
    gl_FragColor = vec4(mix(vec3(0.11, 0.17, 0.23), waterColor, distant * 0.6) * ambient, 1.0);
  }
`;

const SQUID_HEAD_VERTEX = `
  attribute vec3 tone;
  attribute float part;
  attribute float eyeSide;
  uniform vec3 gaze;
  uniform float funnel;
  ${SQUID_VARYINGS}
  varying vec3 vTone;
  varying float vPart;
  void main() {
    vTone = tone;
    vPart = part;
    vec3 local = position;
    vec3 facing = normal;
    if (part > 1.5 && part < 2.5 || part > 4.5) {
      local.y += gaze.y * 0.019;
      local.z += gaze.z * 0.022;
    }
    if (part > 2.5 && part < 3.5) {
      // The funnel points where the water goes: forward to back off, back to go ahead.
      vec3 pivot = vec3(0.0, -0.078, 0.39);
      float turn = funnel * 2.75;
      mat3 swing = mat3(1.0, 0.0, 0.0, 0.0, cos(turn), sin(turn), 0.0, -sin(turn), cos(turn));
      local = pivot + swing * (local - pivot);
      facing = swing * facing;
    }
    vAt = local;
    ${SQUID_PLACE}
  }
`;

const SQUID_HEAD_FRAGMENT = `
  ${GLSL_COMMON}
  ${SQUID_SKIN}
  ${SQUID_VARYINGS}
  varying vec3 vTone;
  varying float vPart;
  void main() {
    vec3 facing = normalize(vNormalWorld);
    if (vPart < 0.5) { gl_FragColor = vec4(squidSkin(vAt, facing, vWorld, 1.0).rgb, 1.0); return; }
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 base = vTone;
    if (vPart < 1.5) base = mix(base, vec3(0.62, 1.0, 0.84), smoothstep(0.35, 0.75, 1.0 - abs(dot(facing, view))));
    if (vPart > 2.5 && vPart < 3.5) base = mix(base, darkColor, dark * 0.6);
    vec3 colour = base * (vPart > 4.5 ? 1.0 : toonBand(dot(facing, lightDirection)));
    colour += vec3(0.12) * step(0.975, dot(reflect(-lightDirection, facing), view));
    gl_FragColor = vec4(waterTint(colour, vWorld), 1.0);
  }
`;

// The ink blob: blue-black, soft at its edges, going to wisps as it ages.
const SQUID_INK_VERTEX = `
  uniform float time;
  uniform float age;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vAt;
  void main() {
    vAt = position;
    float swirl = sin(time * 1.7 + position.z * 19.0 + position.x * 23.0) * sin(time * 1.3 + position.y * 29.0);
    vec3 local = position + normal * swirl * (0.012 + 0.05 * age);
    vec4 world = modelMatrix * vec4(local, 1.0);
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const SQUID_INK_FRAGMENT = `
  ${GLSL_COMMON}
  uniform float opacity;
  uniform float age;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vAt;
  void main() {
    vec3 facing = normalize(vNormalWorld);
    float edge = abs(dot(facing, normalize(cameraPosition - vWorld)));
    float cloud = valueNoise(vAt * 16.0 + time * 0.25);
    if (cloud < age * 0.62) discard;
    vec3 colour = vec3(0.055, 0.065, 0.195) * toonBand(dot(facing, lightDirection)) * (0.8 + 0.45 * cloud);
    colour = mix(vec3(0.13, 0.17, 0.36), colour, smoothstep(0.18, 0.42, edge));
    gl_FragColor = vec4(waterTint(colour, vWorld), opacity * (0.5 + 0.5 * smoothstep(0.05, 0.6, edge)));
  }
`;

// The numbers one squid's skin and limbs are drawn from.
function squidUniforms(colours, seed) {
  return {
    time: SHARED.time, lightDirection: SHARED.lightDirection, waterColor: SHARED.waterColor, waterHaze: SHARED.waterHaze, ambient: SHARED.ambient,
    seed: { value: seed },
    pale: { value: 0 }, dark: { value: 0 }, banded: { value: 0 }, refusal: { value: 0 }, courting: { value: 0 },
    spotted: { value: colours.spotted }, shine: { value: colours.shine },
    clearColor: { value: new THREE.Color(colours.clear) },
    spotColor: { value: new THREE.Color(colours.spot) },
    darkColor: { value: new THREE.Color(colours.dark) },
    breath: { value: 0 }, wave: { value: 0 }, flap: { value: 0.03 }, fold: { value: 0 }, steer: { value: 0 },
    spread: { value: 0 }, raise: { value: 0 }, wiggle: { value: 1 }, hold: { value: 0 }, reach: { value: 0 }, armScale: { value: 1 },
    holdAt: { value: new THREE.Vector3(0, 0, SQUID_SHAPE.mouth) }, strikeAt: { value: new THREE.Vector3(0, 0, 1.4) },
    gaze: { value: new THREE.Vector3(0, 0, 1) }, funnel: { value: 0 },
  };
}

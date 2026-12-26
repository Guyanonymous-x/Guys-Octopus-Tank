// What a crayfish looks like (V2_FACTS_NEW.md, 1d): a hard shield with a pointed
// nose, a tail of plates ending in a fan, two big claws, four pairs of walking
// legs, eyes on stalks and long feelers. Design units: about 1 from nose to tail,
// facing +Z, its feet at y = -0.14.

const CRAY_FEET = 0.14;

// Signal: red under the claws and a pale patch at the claw joint. Red swamp: dark
// red, bumpy claws. Everglades: blue.
const CRAY_COLOURS = {
  signal: { shell: '#7a5b34', back: '#54402a', leg: '#8a6a40', claw: '#6d4c2c', under: '#b8342a', tip: '#c65a3c', joint: '#cfe4da' },
  red_swamp: { shell: '#8c2218', back: '#2e1410', leg: '#a53a27', claw: '#962317', under: '#b8382a', tip: '#e06a40', bump: '#f0583c' },
  alleni: { shell: '#2b60c0', back: '#22468a', leg: '#3f7cd2', claw: '#2e6ccc', under: '#5a96e4', tip: '#a8d0f4', joint: '#c2e0fa' },
};

const crayBlob = (wide, tall, long) => new THREE.SphereGeometry(1, 14, 10).scale(wide, tall, long);

// A tapered rod from the part's own origin to `to`.
function crayRod(parent, to, thick, thin, paint, outline) {
  const end = new THREE.Vector3(...to);
  const long = end.length();
  const geometry = new THREE.CylinderGeometry(thin, thick, long, 6).translate(0, long / 2, 0);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(AXIS_UP, end.clone().normalize()));
  return foodPart(parent, geometry, paint, outline);
}

function crayJoint(parent, x, y, z) {
  const joint = new THREE.Group();
  joint.position.set(x, y, z);
  parent.add(joint);
  return joint;
}

function crayClaw(root, side, paints, colours, outline) {
  const shoulder = crayJoint(root, side * 0.085, -0.035, 0.22);
  crayRod(shoulder, [side * 0.07, 0, 0.09], 0.025, 0.022, paints.leg, outline);
  const elbow = crayJoint(shoulder, side * 0.07, 0, 0.09);
  crayRod(elbow, [side * 0.005, 0.005, 0.11], 0.024, 0.032, paints.claw, outline);
  const hand = crayJoint(elbow, side * 0.005, 0.005, 0.11);
  foodPart(hand, crayBlob(0.062, 0.04, 0.1), paints.claw, outline, { at: [0, 0, 0.075] });
  foodPart(hand, crayBlob(0.05, 0.022, 0.085), paints.under, null, { at: [0, -0.024, 0.075] });
  if (colours.joint) foodPart(hand, crayBlob(0.024, 0.016, 0.024), paints.joint, null, { at: [side * 0.01, 0.033, 0.15] });
  if (colours.bump) {
    for (let index = 0; index < 9; index++) {
      const across = (index % 3 - 1) * 0.03;
      const along = 0.04 + Math.floor(index / 3) * 0.038;
      foodPart(hand, crayBlob(0.008, 0.008, 0.008), paints.bump, null, { at: [across, 0.04 - Math.abs(across) * 0.3, along] });
    }
  }
  const tine = (length) => new THREE.ConeGeometry(0.022, length, 6).translate(0, length / 2, 0).rotateX(Math.PI / 2);
  foodPart(hand, tine(0.11), paints.tip, outline, { at: [-side * 0.028, 0, 0.155] });
  const finger = crayJoint(hand, side * 0.028, 0, 0.155);
  foodPart(finger, tine(0.11), paints.tip, outline);
  return { side, shoulder, elbow, hand, finger };
}

function crayLeg(root, side, pair, paints, outline) {
  const along = 0.15 - pair * 0.078;
  const reach = 0.05 - pair * 0.045;
  const hip = crayJoint(root, side * 0.085, -0.05, along);
  crayRod(hip, [side * 0.11, 0.045, reach], 0.016, 0.013, paints.leg, outline);
  const knee = crayJoint(hip, side * 0.11, 0.045, reach);
  crayRod(knee, [side * 0.04, -0.135, reach * 0.6], 0.013, 0.006, paints.leg, outline);
  return { side, pair, hip, knee };
}

// Builds one; `outline` may be null (a shed skin has none).
function buildCrayfish(variant, paint, outline) {
  const colours = CRAY_COLOURS[variant] ?? CRAY_COLOURS.signal;
  const paints = Object.fromEntries(Object.entries(colours).map(([part, color]) => [part, paint(color)]));
  const eye = paint('#111111');
  const root = new THREE.Group();

  // the shield, its ridge and the nose
  foodPart(root, crayBlob(0.115, 0.098, 0.235), paints.shell, outline, { at: [0, 0, 0.07] });
  foodPart(root, crayBlob(0.028, 0.018, 0.2), paints.back, null, { at: [0, 0.088, 0.06] });
  foodPart(root, new THREE.ConeGeometry(0.042, 0.12, 6).rotateX(Math.PI / 2).scale(1, 0.55, 1), paints.shell, outline, { at: [0, 0.035, 0.34] });
  foodPart(root, crayBlob(0.06, 0.035, 0.05), paints.back, outline, { at: [0, -0.04, 0.285] });   // mouth parts

  const feelers = [];
  for (const side of [-1, 1]) {
    crayRod(crayJoint(root, side * 0.045, 0.035, 0.29), [side * 0.032, 0.028, 0.035], 0.012, 0.012, paints.leg, outline);
    foodPart(root, crayBlob(0.022, 0.022, 0.022), eye, outline, { at: [side * 0.08, 0.066, 0.328] });
    const feeler = crayJoint(root, side * 0.035, 0.005, 0.33);
    const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.09, 0.06, 0.15], [0.22, 0.07, 0.25], [0.36, 0.02, 0.24]]
      .map(([x, y, z]) => new THREE.Vector3(side * x, y, z)));
    foodPart(feeler, new THREE.TubeGeometry(curve, 14, 0.0055, 5), paints.leg, null);
    crayRod(feeler, [side * 0.03, 0.075, 0.13], 0.005, 0.003, paints.leg, null);   // the short feeler
    feelers.push({ side, part: feeler });
  }

  const claws = [-1, 1].map((side) => crayClaw(root, side, paints, colours, outline));
  const legs = [];
  for (const side of [-1, 1]) for (let pair = 0; pair < 4; pair++) legs.push(crayLeg(root, side, pair, paints, outline));

  // the tail: five plates on hinges, then the fan
  const plates = [];
  let parent = root;
  for (let index = 0; index < 5; index++) {
    const plate = crayJoint(parent, 0, 0, index === 0 ? -0.13 : -0.062);
    foodPart(plate, crayBlob(0.098 - index * 0.011, 0.068 - index * 0.008, 0.048), paints.shell, outline, { at: [0, 0, -0.03] });
    foodPart(plate, crayBlob(0.022, 0.012, 0.042), paints.back, null, { at: [0, 0.062 - index * 0.008, -0.03] });
    plates.push(plate);
    parent = plate;
  }
  const fan = crayJoint(parent, 0, -0.005, -0.065);
  for (let index = -2; index <= 2; index++) {
    const leaf = crayBlob(0.028, 0.009, 0.062).translate(0, 0, -0.055).rotateY(index * 0.42);
    foodPart(fan, leaf, index === 0 ? paints.shell : paints.claw, outline);
  }

  return { root, claws, legs, plates, feelers };
}

// walk: how far the leg cycle has run; stride: 0 still, 1 walking; raise: claws
// lifted; open: claws agape; feed: claws working at the mouth; curl: tail under.
function poseCrayfish(rig, { walk = 0, stride = 0, raise = 0, open = 0, feed = 0, curl = 0, time = 0 }) {
  for (const { side, pair, hip, knee } of rig.legs) {
    const phase = walk + ((pair + (side > 0 ? 1 : 0)) % 2) * Math.PI + pair * 0.5;
    hip.rotation.y = side * Math.sin(phase) * 0.32 * stride;
    hip.rotation.z = side * Math.max(0, Math.cos(phase)) * 0.28 * stride;
    knee.rotation.z = 0;
  }
  for (const { side, shoulder, elbow, hand, finger } of rig.claws) {
    const bite = feed * Math.max(0, Math.sin(time * 5 + side * 1.6));
    shoulder.rotation.x = -raise * 0.75 + 0.06 - bite * 0.05;
    shoulder.rotation.y = side * (raise * 0.3 - feed * 0.28);
    elbow.rotation.y = -side * (bite * 0.75 + feed * 0.3);
    elbow.rotation.x = -raise * 0.2;
    hand.rotation.x = -raise * 0.3 + Math.sin(time * 1.3 + side) * 0.03;
    hand.rotation.y = -side * bite * 0.45;
    finger.rotation.y = side * (0.08 + open * 0.6 + bite * 0.25);
  }
  rig.plates.forEach((plate, index) => { plate.rotation.x = -curl * 0.5 * (index ? 1 : 0.5); });
  for (const { side, part } of rig.feelers) {
    part.rotation.y = side * Math.sin(time * 1.9 + side * 2) * 0.18;
    part.rotation.x = Math.sin(time * 2.6 + side) * 0.12;
  }
}

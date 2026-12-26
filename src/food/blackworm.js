// A pinch of live blackworms, dropped in like any food: a tangled ball that
// sinks, falls apart on the sand, and each worm burrows in head first to join
// the colony (V2_FACTS_NEW.md sections 6 and 6b).

const CLUMP_WORMS = 40;          // worms in one pinch
const CLUMP_SETTLE = 2.5;        // seconds on the sand before they are all in

function buildClump(group, paint) {
  const red = paint('#c8535c');
  const dark = paint('#8a3b39');
  const random = seededRandom(97);
  const strands = [];
  const ball = () => new THREE.Vector3(random() - 0.5, (random() - 0.5) * 0.7, random() - 0.5).multiplyScalar(0.5);
  for (let made = 0; made < 16; made++) {
    const curve = new THREE.CatmullRomCurve3([ball(), ball(), ball(), ball()]);
    const strand = new THREE.Group();
    foodPart(strand, new THREE.TubeGeometry(curve, 22, 0.017, 4), made % 4 ? red : dark, null);
    group.add(strand);
    strands.push(strand);
  }
  group.userData.strands = strands;
  return [];
}

// They join the colony under them, or start one.
function settleClump(food) {
  const spot = food.position.clone();
  let added = food.world.worms?.add(spot, CLUMP_WORMS) ?? 0;
  if (!added && !food.world.worms) {
    const def = CREATURE_KINDS.get('blackworms');
    if (!def || !window.tank) return false;      // no colony in this build: they stay as they are
    const record = def.records.fresh();
    record.state = { patches: [[spot.x, spot.z, CLUMP_WORMS]], specks: [] };
    window.tank.add('blackworms', record, { at: spot });
  }
  food.dispose();
  return true;
}

function liveClump(food, dt) {
  const strands = food.body.userData.strands;
  const floor = food.world.surfaceHeight(food.position.x, food.position.z);
  const down = food.position.y < floor + food.spec.rest + 0.15;
  food.settled = food.alive && down && !food.held && !food.boxed && !food.dragged ? (food.settled ?? 0) + dt : 0;
  if (food.alive) {
    const melt = clamp(food.settled / CLUMP_SETTLE, 0, 1);
    food.body.scale.set(1 + melt * 0.9, 1 - melt * 0.6, 1 + melt * 0.9);    // the ball falls apart
    strands.forEach((strand, place) => {
      strand.rotation.set(Math.sin(food.clock * 1.9 + place) * 0.25, Math.sin(food.clock * 0.8 + place * 2) * 0.3,
        Math.cos(food.clock * 1.4 + place * 3) * 0.25);
    });
  }
  if (food.settled >= CLUMP_SETTLE) settleClump(food);
}

registerFood('blackworm', {
  name: 'pinch of blackworms', button: 'Blackworms', order: 9, radius: 0.35, rest: 0.14, meal: 0.3,
  walk: 0, flee: 0, eatSeconds: 4, deadTurn: 0,
  eaters: ['freshfish'],
  water: { temperature: [10, 26], salinity: [0, 1] },
  animate: liveClump,
  build: buildClump,
});

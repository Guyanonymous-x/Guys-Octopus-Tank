// Shafts of light, and the small tank life: snails, a starfish, feather duster
// worms and tiny shrimp. The worms and shrimp notice the octopus coming and
// cannot be eaten. The snails and the starfish are the same animals as the ones
// you can drop in (src/food): they creep over sand, rocks and glass, and an
// animal left starving with nothing else will eat them. The rules between them
// and the rest of the tank are here too.

const STARFISH_WHEN = 0.85;    // how hungry an octopus must be to take a starfish
const STARVING = 0.98;         // and how hungry before it goes for the tank's own
const STAR_WHY = {
  leave: 'Octopuses seldom eat starfish: tough skin and little meat. A very hungry one with nothing else might.',
};
// The snails that live here: which kind (src/food/snail.js) and where it starts.
const RESIDENT_SNAILS = [['snail', -6, 6.5], ['snail', 11, 7], ['snail', -13, -1], ['snail', 7.5, 2.5]];

let lightShafts = [];
function addLightShafts(scene) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv; varying vec3 vFacing; varying vec3 vTowards;
      void main() {
        vUv = uv;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vFacing = normalize(normalMatrix * normal);
        vTowards = -view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float time; uniform float ripple; uniform vec3 ambient;
      varying vec2 vUv; varying vec3 vFacing; varying vec3 vTowards;
      void main() {
        float soft = pow(abs(dot(normalize(vFacing), normalize(vTowards))), 2.0);
        float streak = 0.7 + 0.3 * sin(vUv.x * 31.0 + time * 0.6) * sin(vUv.x * 13.0 - time * 0.35);
        float glow = 0.085 * soft * streak * pow(vUv.y, 1.3) * ripple;
        gl_FragColor = vec4(vec3(0.62, 0.9, 0.93) * ambient, glow);
      }`,
    uniforms: { time: SHARED.time, ripple: SHARED.ripple, ambient: SHARED.ambient },
  });
  const spots = [[-9.5, -4, 1.9], [-3.5, 1.5, 1.3], [1.5, -6, 2.2], [6.5, 0, 1.5], [11, -3, 1.7]];
  // Called again after a change of size: the lamps spread with the tank.
  for (const shaft of lightShafts) { shaft.removeFromParent(); shaft.geometry.dispose(); shaft.material.dispose(); }
  lightShafts = spots.map(([x, z, width]) => {
    const wide = width * Math.sqrt(tankScale());
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(wide * 0.35, wide, TANK.height - 0.4, 24, 1, true), material);
    shaft.position.set(x * TANK.width / 32, (TANK.height - 0.4) / 2, z * TANK.depth / 22);
    shaft.rotation.z = -0.17;
    shaft.renderOrder = 2;
    scene.add(shaft);
    return shaft;
  });
}

class TankLife {
  constructor(scene, world) {
    this.world = world;
    this.random = seededRandom(41);
    this.clock = 0;
    this.snails = RESIDENT_SNAILS.map(([kind, x, z]) => this.resident(scene, kind, x, z));
    this.stars = [this.resident(scene, 'starfish', -3.5, 8.2)];
    this.starving = new Map();   // animal -> seconds it has had nothing
    this.worms = [[-8.6, -8.8], [-7.6, -9.2], [10.8, -8.4], [11.7, -7.9], [-14, 7.6]].map(([x, z]) => this.makeWorm(scene, x, z));
    this.shrimp = [];
    const shell = makeFlatMaterial('#e7b7a6', { accent: '#fff0e6', speckle: 7, caustics: 0.5 });
    const body = new THREE.CapsuleGeometry(0.07, 0.34, 3, 8);
    body.rotateX(Math.PI / 2);
    const fan = new THREE.ConeGeometry(0.09, 0.16, 6);
    fan.rotateX(Math.PI / 2);
    const feeler = new THREE.CylinderGeometry(0.008, 0.008, 0.42, 4);
    feeler.rotateX(Math.PI / 2);
    for (const [x, z] of [[-13, -7.5], [-12.2, -8.6], [13, -7.8], [13.6, 6.8], [-13.6, 2.8], [-1.6, -8.8], [-3, -9]]) {
      const group = new THREE.Group();
      const back = new THREE.Mesh(body, shell);
      const tail = new THREE.Mesh(fan, shell);
      tail.position.z = -0.3;
      group.add(back, tail);
      for (const side of [-1, 1]) {
        const hair = new THREE.Mesh(feeler, shell);
        hair.position.set(side * 0.08, 0.04, 0.42);
        hair.rotation.y = side * 0.35;
        group.add(hair);
      }
      group.position.set(x, this.world.floorHeight(x, z) + 0.5, z);
      scene.add(group);
      this.shrimp.push({ group, home: group.position.clone(), goal: group.position.clone(), wait: this.random() * 3, speed: 0.6 });
    }
  }

  // One that lives in the tank: a piece of food like any other, only nobody
  // counts it as a meal until they are starving.
  resident(scene, kind, x, z) {
    const at = new THREE.Vector3(x, this.world.floorHeight(x, z) + FOOD_KINDS[kind].rest, z);
    const one = new Food(scene, this.world, kind, true, at);
    one.resident = true;
    return one;
  }

  makeWorm(scene, x, z) {
    const group = new THREE.Group();
    const floor = this.world.floorHeight(x, z);
    const height = 0.8 + this.random() * 0.7;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, height, 8), makeFlatMaterial('#a89a86', { speckle: 8 }));
    tube.position.y = height / 2 - 0.05;
    const colors = ['#e8743b', '#c6468f', '#8f6fd8'];
    const plume = makeFlatMaterial(colors[Math.floor(this.random() * colors.length)], { accent: '#fff3e0', speckle: 12, caustics: 0.4 });
    const feather = new THREE.ConeGeometry(0.035, 0.62, 5);
    feather.translate(0, 0.31, 0);
    const crown = new THREE.Group();
    for (let index = 0; index < 18; index++) {
      const blade = new THREE.Mesh(feather, plume);
      blade.rotation.order = 'YXZ';
      blade.rotation.set(0.75 + (index % 2) * 0.22, (index / 18) * TAU, 0);
      crown.add(blade);
    }
    crown.position.y = height - 0.08;
    group.add(tube, crown);
    group.position.set(x, floor, z);
    scene.add(group);
    return { group, crown, out: 1, scared: 0, top: new THREE.Vector3(x, floor + height, z) };
  }

  // How near an animal (for an octopus: body or an arm tip) is to a spot.
  nearness(octopus, spot) {
    if (octopus.nearness) return octopus.nearness(spot);
    let best = octopus.position.distanceTo(spot) - 1.2;
    for (const arm of octopus.arms) best = Math.min(best, arm.nodes[arm.segments].distanceTo(spot));
    return best;
  }

  // What comes near a snail, a starfish or a clam: they cannot run, so they shut,
  // cling or slip away. `all` is every one of them in the tank.
  disturb(all, animals) {
    const stars = all.filter((one) => one.kind === 'starfish' && one.alive && !one.held);
    for (const one of all) {
      if (!one.alive || one.held || one.boxed || one.dragged) continue;
      const near = animals.find((animal) => this.nearness(animal, one.position) < 0.7);
      const star = one.kind === 'starfish' ? null
        : stars.find((other) => other.position.distanceTo(one.position) < other.radius + one.radius + 0.15);
      const state = one.body.userData.state;
      if (one.kind === 'clam') {
        if (near || star) one.fright = 3;
      } else if (one.spec.family === 'snail' && state && one.crawler) {
        if (near) state.fear = Math.max(state.fear, 3 + this.random() * 4);
        else if (star && state.flee <= 0) {
          // A starfish's touch: in for a moment, then away as fast as it can.
          Object.assign(state, { fear: 1, flee: 20, grazing: 0 });
          const away = new THREE.Vector3().subVectors(one.position, star.position).projectOnPlane(one.crawler.normal);
          if (away.lengthSq() > 1e-4) one.crawler.heading.copy(away.normalize());
        }
      } else if (one.kind === 'starfish' && state && near && state.fear <= 0) {
        Object.assign(state, { fear: 16, clingFor: 2.5, feeding: false, prey: null, away: new THREE.Vector3().subVectors(one.position, near.position) });
      }
    }
  }

  // A starfish opens a clam by pulling until it gives, then turns its stomach
  // into it. Real ones take hours; here under two minutes.
  feedStars(all, dt) {
    const wanted = new Set();
    // One you have just put in gets to a clam before the tank's own.
    for (const star of [...all].sort((first, second) => !!first.resident - !!second.resident)) {
      const state = star.kind === 'starfish' ? star.body.userData.state : null;
      if (!state) continue;
      // The clam it is lying on, feeding or only walking over (starfish.js drapes it).
      state.under = things.food.find((clam) => clam.kind === 'clam' && !clam.held && !clam.boxed && !clam.dragged
        && flatGap(clam.position, star.position) < 1.2
        && Math.abs(clam.position.y - clam.spec.rest - (star.position.y - star.spec.rest)) < 0.25) ?? null;
      if (!star.alive || star.held || star.boxed || star.dragged || state.clingFor > 0) { state.feeding = false; continue; }
      if (!state.prey && state.fed <= 0 && state.fear <= 0 && state.flip <= 0) {
        const reach = star.resident ? 6 : 14;
        const taken = (clam) => all.some((other) => other !== star && other.body.userData.state?.prey === clam);
        state.prey = things.food.find((clam) => clam.kind === 'clam' && !clam.held && !clam.boxed && !clam.dragged
          && !taken(clam) && clam.position.distanceTo(star.position) < reach) ?? null;
        state.pulledFor = 0;
      }
      const clam = state.prey;
      if (!clam) { state.feeding = false; continue; }
      if (!clam.present || clam.held || clam.boxed || clam.dragged) { Object.assign(state, { prey: null, feeding: false }); continue; }
      wanted.add(clam);
      state.feeding = flatGap(clam.position, star.position) < 0.4;
      if (!state.feeding) continue;
      state.mode = 'rest';
      star.position.x += (clam.position.x - star.position.x) * ease(0.7, dt);
      star.position.z += (clam.position.z - star.position.z) * ease(0.7, dt);
      state.pulledFor += dt;
      // A crack is all a starfish needs: its stomach goes in through it.
      if (clam.alive && state.pulledFor > 45) { clam.alive = false; clam.setGap(0.14); }
      if (state.pulledFor < 100) continue;
      const { lid, lower, meat } = clam.body.userData;
      if (lid && lower) {                               // the empty shells are left
        if (meat) meat.visible = false;
        clam.group.updateMatrixWorld(true);
        things.addScrap(lower, { lift: 0.2 });
        things.addScrap(lid, { lift: 0.22, flip: Math.PI });
      }
      things.removeFood(clam);
      star.ate?.('clam', 1);
      Object.assign(state, { prey: null, feeding: false, fed: 500, pulledFor: 0, mode: 'rest', modeLeft: 20 });
    }
    return wanted;
  }

  // Live small fish keep together and head the same way (silversides school).
  school(dt) {
    const fish = things.food.filter((one) => one.kind === 'fish' && one.alive && !one.held && !one.boxed);
    if (fish.length < 2) return;
    for (const one of fish) {
      if (one.fright > 0) continue;
      let wayX = 0;
      let wayZ = 0;
      let nearest = null;
      let least = Infinity;
      for (const other of fish) {
        const gap = other === one ? Infinity : one.position.distanceTo(other.position);
        if (gap < least) { least = gap; nearest = other; }
        if (gap > 8) continue;
        wayX += Math.sin(other.heading);
        wayZ += Math.cos(other.heading);
        const pull = gap > 2.2 ? 0.3 : gap < 1.1 ? -0.8 : 0;     // close up, but not too close
        wayX += (other.position.x - one.position.x) / gap * pull;
        wayZ += (other.position.z - one.position.z) / gap * pull;
      }
      // One that has strayed makes for the nearest of the others.
      if (least > 8 && nearest) {
        wayX = (nearest.position.x - one.position.x) / least;
        wayZ = (nearest.position.z - one.position.z) / least;
      }
      if (!wayX && !wayZ) continue;
      one.heading += Math.atan2(Math.sin(Math.atan2(wayX, wayZ) - one.heading), Math.cos(Math.atan2(wayX, wayZ) - one.heading)) * ease(0.9, dt);
    }
  }

  // Octopuses seldom eat starfish, and cannot yet hunt what has climbed high.
  octopusChoices(all, animals) {
    const star = FOOD_KINDS.starfish;
    if (star?.eaters && !star.eaters.includes('octopus')) star.eaters.push('octopus');
    for (const animal of animals) {
      const { brain, body } = animal;
      if (animal.kind !== 'octopus' || !brain || !body) continue;
      const otherMeal = things.food.some((food) => !food.held && !food.boxed && food.kind !== 'starfish' && regardOf(animal, food.kind) === 'prey');
      for (const one of all) {
        if (one.kind !== 'starfish' && one.spec.family !== 'snail') continue;
        // (How high it has got makes no difference: an octopus climbs after it.)
        const leave = one.kind === 'starfish' && (body.hunger < STARFISH_WHEN || otherMeal);
        if (!leave) continue;
        one.shunnedBy.set(body, 1);
        const why = STAR_WHY.leave;
        const hunting = brain.current === 'hunt' && brain.plan?.food === one && !body.meal;
        if (hunting) brain.resume();
        // Dropped in close by, it gets one feel with an arm tip.
        const poke = !one.resident && !one.poked && !body.meal && one.position.distanceTo(body.position) < 6;
        if (poke) {
          one.poked = true;
          body.reachFor(one.position.clone(), 1.4, 'reach');
        }
        if (hunting || poke) {
          Object.assign(brain, { note: why, noteLeft: 6 });
          brain.say('Feels the starfish over and leaves it', why);
        }
      }
    }
  }

  // An animal that has had nothing for a while goes for what lives in the tank.
  starve(animals, dt) {
    for (const animal of animals) {
      const hunger = animal.body?.hunger ?? animal.hunger;
      if (!(hunger >= STARVING)) { this.starving.delete(animal); continue; }
      const waited = (this.starving.get(animal) ?? 0) + dt;
      this.starving.set(animal, waited);
      if (waited < 25) continue;
      if (things.food.some((food) => !food.held && !food.boxed && regardOf(animal, food.kind) === 'prey')) continue;
      this.starving.set(animal, 0);
      let best = null;
      for (const one of [...this.snails, ...this.stars]) {
        const eats = regardOf(animal, one.kind) === 'prey' || (one.kind === 'starfish' && animal.kind === 'octopus');
        const height = one.position.y - this.world.floorHeight(one.position.x, one.position.z);
        if (!eats || (animal.kind !== 'octopus' && height > 1.5)) continue; // an octopus climbs for it
        if (!best || one.position.distanceTo(animal.position) < best.position.distanceTo(animal.position)) best = one;
      }
      if (!best) continue;
      this.snails = this.snails.filter((one) => one !== best);
      this.stars = this.stars.filter((one) => one !== best);
      best.resident = false;
      things.makeRoom('food');
      things.food.push(best);
    }
  }

  // `movers`: the animals in the tank, or one of them.
  update(dt, movers) {
    const animals = [movers].flat().filter(Boolean);
    this.clock += dt;
    const own = [...this.snails, ...this.stars];
    for (const one of own) {
      one.update(dt, []);
      one.draw(1);
    }
    // (One just eaten stays on the food list until the next step: leave it out.)
    const all = [...own, ...things.food.filter((one) => one.present)];
    this.disturb(all, animals);
    // What a kind of snail does besides creeping (spec.snail.behave).
    for (const one of all) {
      if (one.alive && !one.held && !one.boxed && !one.dragged) one.spec.snail?.behave?.(one, { all, animals, dt });
    }
    this.feedStars(all, dt);
    this.school(dt);
    this.octopusChoices(all, animals);
    this.starve(animals, dt);

    // A worm whips its feathers in at anything near, and comes out again slowly.
    for (const worm of this.worms) {
      worm.scared -= dt;
      if (animals.some((animal) => this.nearness(animal, worm.top) < 1.8)) worm.scared = 5 + this.random() * 4;
      worm.out += ((worm.scared > 0 ? 0.04 : 1) - worm.out) * ease(worm.scared > 0 ? 14 : 0.9, dt);
      worm.crown.scale.set(worm.out, 0.25 + 0.75 * worm.out, worm.out);
      worm.crown.rotation.y = Math.sin(this.clock * 0.5 + worm.top.x) * 0.25;
    }

    for (const prawn of this.shrimp) {
      const place = prawn.group.position;
      prawn.wait -= dt;
      let near = Infinity;
      let closest = null;
      for (const animal of animals) {
        const gap = this.nearness(animal, place);
        if (gap < near) { near = gap; closest = animal; }
      }
      if (near < 2.2 && prawn.speed < 3) {
        // Flicks away, backwards and fast.
        const away = place.clone().sub(closest.position).setY(0.4).normalize();
        prawn.goal.copy(place).addScaledVector(away, 3.5);
        prawn.speed = 6;
        prawn.wait = 3;
      } else if (prawn.wait <= 0) {
        prawn.goal.set(prawn.home.x + (this.random() - 0.5) * 2.6, prawn.home.y + this.random() * 1.4, prawn.home.z + (this.random() - 0.5) * 2.2);
        prawn.speed = 0.6;
        prawn.wait = 1.5 + this.random() * 3.5;
      }
      prawn.goal.x = clamp(prawn.goal.x, -TANK.width / 2 + 0.6, TANK.width / 2 - 0.6);
      prawn.goal.z = clamp(prawn.goal.z, -TANK.depth / 2 + 0.6, TANK.depth / 2 - 0.6);
      prawn.goal.y = clamp(prawn.goal.y, this.world.surfaceHeight(prawn.goal.x, prawn.goal.z) + 0.25, TANK.height - 1.5);
      const toward = prawn.goal.clone().sub(place);
      const distance = toward.length();
      if (distance > 0.05) {
        place.addScaledVector(toward, Math.min(1, (prawn.speed * dt) / distance));
        // It faces where it swims, except when flicking away tail first.
        const facing = Math.atan2(toward.x, toward.z) + (prawn.speed > 1 ? Math.PI : 0);
        prawn.group.rotation.y += Math.atan2(Math.sin(facing - prawn.group.rotation.y), Math.cos(facing - prawn.group.rotation.y)) * ease(6, dt);
      }
      prawn.speed += (0.6 - prawn.speed) * ease(1.5, dt);
    }
  }
}

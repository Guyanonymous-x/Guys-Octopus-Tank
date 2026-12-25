// Shafts of light, and the small tank life: snails, a starfish, feather duster
// worms and tiny shrimp. None of them can be bumped into or eaten; the worms and
// shrimp notice the octopus coming.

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
  for (const [x, z, width] of spots) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.35, width, TANK.height - 0.4, 24, 1, true), material);
    shaft.position.set(x, (TANK.height - 0.4) / 2, z);
    shaft.rotation.z = -0.17;
    shaft.renderOrder = 2;
    scene.add(shaft);
  }
}

class TankLife {
  constructor(scene, world) {
    this.world = world;
    this.random = seededRandom(41);
    this.clock = 0;
    this.snails = [[-6, 6.5], [11, 7], [-13, -1], [7.5, 2.5]].map(([x, z]) => this.makeSnail(scene, x, z));
    this.stars = [this.makeStar(scene, -3.5, 8.2)];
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

  // Something on the sand that wanders very slowly.
  creeper(scene, group, x, z, speed) {
    group.position.set(x, this.world.floorHeight(x, z), z);
    scene.add(group);
    return { group, speed, heading: this.random() * TAU, wait: 0 };
  }

  makeSnail(scene, x, z) {
    const group = new THREE.Group();
    const skin = makeFlatMaterial('#c9a98a', { caustics: 0.6 });
    const shell = makeFlatMaterial('#8a5a3c', { accent: '#d6a777', speckle: 6, caustics: 0.7 });
    const line = makeFlatMaterial('#4a2c1c', { caustics: 0.3 });
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), skin);
    foot.scale.set(0.75, 0.4, 2.4);
    foot.position.set(0, 0.07, 0.08);
    group.add(foot);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), skin);
    head.position.set(0, 0.15, 0.44);
    group.add(head);
    // A shell standing on edge, its coil drawn on both sides.
    const whorl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), shell);
    whorl.scale.set(0.62, 1, 1.05);
    whorl.position.set(0, 0.43, -0.12);
    group.add(whorl);
    for (const side of [-1, 1]) {
      const points = [];
      for (let step = 0; step <= 48; step++) {
        const turn = (step / 48) * 2.3 * TAU;
        const out = 0.27 * (1 - step / 52);
        const across = 0.62 * Math.sqrt(0.32 * 0.32 - out * out) + 0.006;
        points.push(new THREE.Vector3(side * across, 0.43 + out * Math.cos(turn), -0.12 + out * Math.sin(turn) * 1.05));
      }
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 72, 0.017, 5), line));
      // Two eye stalks, spread so both show, each with a dark tip.
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.34, 6), skin);
      stalk.position.set(side * 0.13, 0.36, 0.5);
      stalk.rotation.set(0.3, 0, -side * 0.45);
      group.add(stalk);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), line);
      tip.position.set(0, 0.17, 0);
      stalk.add(tip);
    }
    return this.creeper(scene, group, x, z, 0.07);
  }

  makeStar(scene, x, z) {
    const group = new THREE.Group();
    const skin = makeFlatMaterial('#d9603b', { accent: '#f4a06c', speckle: 9, caustics: 0.7 });
    const middle = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), skin);
    middle.scale.y = 0.45;
    middle.position.y = 0.09;
    group.add(middle);
    const ray = new THREE.ConeGeometry(0.19, 0.85, 8);
    ray.rotateX(Math.PI / 2);
    ray.translate(0, 0, 0.45);
    for (let arm = 0; arm < 5; arm++) {
      const limb = new THREE.Mesh(ray, skin);
      limb.rotation.y = (arm / 5) * TAU;
      limb.scale.y = 0.5;
      limb.position.y = 0.08;
      group.add(limb);
    }
    return this.creeper(scene, group, x, z, 0.02);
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

  // How near the octopus (body or an arm tip) is to a spot.
  nearness(octopus, spot) {
    let best = octopus.position.distanceTo(spot) - 1.2;
    for (const arm of octopus.arms) best = Math.min(best, arm.nodes[arm.segments].distanceTo(spot));
    return best;
  }

  creep(crawler, dt) {
    const group = crawler.group;
    crawler.wait -= dt;
    if (crawler.wait < -14) { crawler.wait = 3 + this.random() * 9; crawler.heading += (this.random() - 0.5) * 2.4; }
    if (crawler.wait > 0) return; // stopping to graze
    const x = group.position.x + Math.sin(crawler.heading) * crawler.speed * dt;
    const z = group.position.z + Math.cos(crawler.heading) * crawler.speed * dt;
    const blocked = Math.abs(x) > TANK.width / 2 - 1 || Math.abs(z) > TANK.depth / 2 - 1
      || this.world.surfaceHeight(x, z) > this.world.floorHeight(x, z) + 0.25;
    if (blocked) { crawler.heading += 1.3 + this.random(); return; }
    group.position.set(x, this.world.floorHeight(x, z), z);
    group.rotation.y += Math.atan2(Math.sin(crawler.heading - group.rotation.y), Math.cos(crawler.heading - group.rotation.y)) * ease(0.8, dt);
  }

  update(dt, octopus) {
    this.clock += dt;
    for (const snail of this.snails) this.creep(snail, dt);
    for (const star of this.stars) this.creep(star, dt);

    // A worm whips its feathers in at anything near, and comes out again slowly.
    for (const worm of this.worms) {
      worm.scared -= dt;
      if (this.nearness(octopus, worm.top) < 1.8) worm.scared = 5 + this.random() * 4;
      worm.out += ((worm.scared > 0 ? 0.04 : 1) - worm.out) * ease(worm.scared > 0 ? 14 : 0.9, dt);
      worm.crown.scale.set(worm.out, 0.25 + 0.75 * worm.out, worm.out);
      worm.crown.rotation.y = Math.sin(this.clock * 0.5 + worm.top.x) * 0.25;
    }

    for (const prawn of this.shrimp) {
      const place = prawn.group.position;
      prawn.wait -= dt;
      const near = this.nearness(octopus, place);
      if (near < 2.2 && prawn.speed < 3) {
        // Flicks away, backwards and fast.
        const away = place.clone().sub(octopus.position).setY(0.4).normalize();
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

// Head, mantle, eyes, siphon and the web between the arms.
const WEB_COLUMNS = 7;
const WEB_ROWS = 8;
const COLLAR_COLUMNS = 8;   // round each arm
const COLLAR_ROWS = 5;      // from the head down to the arm tops

class OctopusBody {
  constructor(profile, group, materials) {
    const body = profile.body;
    const scale = body.scale;
    this.headRadius = body.headRadius * scale;
    this.mantleLength = body.mantleLength * scale;
    this.mantleWidth = body.mantleWidth * scale;
    this.eyeRadius = body.eyeRadius * scale;
    this.profile = profile;

    this.crown = new THREE.Group(); // everything that turns with the head
    group.add(this.crown);

    this.head = this.shape(new THREE.SphereGeometry(this.headRadius, 28, 20), materials, 1, 21);
    this.head.position.set(0, this.headRadius * 0.38, 0);
    this.head.scale.set(1.02, 0.82, 1.02);

    this.buildMantle(materials, body);
    this.buildEyes(materials, body);
    this.buildSiphon(materials);
    this.buildWeb(group, profile, materials);
    this.buildCollar(group, profile, materials);
  }

  // A skirt of skin from the head's lower edge to the arm tops, so there is no join to see.
  buildCollar(group, profile, materials) {
    const around = profile.arms.count * COLLAR_COLUMNS;
    const total = around * COLLAR_ROWS;
    const skin = new Float32Array(total * 3);
    const indices = [];
    for (let row = 0; row < COLLAR_ROWS; row++) {
      const down = row / (COLLAR_ROWS - 1);
      for (let column = 0; column < around; column++) {
        const vertex = row * around + column;
        const angle = column / around * TAU;
        const out = this.headRadius * (1 + 0.55 * down);
        skin.set([Math.sin(angle) * out + 21, -this.headRadius * 0.55 * down, Math.cos(angle) * out], vertex * 3);
        if (row < COLLAR_ROWS - 1) {
          const right = row * around + (column + 1) % around;
          indices.push(vertex, vertex + around, right, right, vertex + around, right + around);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('skin', new THREE.BufferAttribute(skin, 3));
    geometry.setAttribute('oral', new THREE.BufferAttribute(new Float32Array(total), 1));
    this.collarGeometry = geometry;
    this.armTops = Array.from({ length: profile.arms.count }, () => new THREE.Vector3());
    const collar = new THREE.Mesh(geometry, materials.collar);
    collar.frustumCulled = false;
    group.add(collar);
  }

  drawCollar(octopus) {
    const arms = octopus.arms;
    const radius = this.headRadius;
    const shape = this.crown.scale;
    const turn = this.crown.quaternion;
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(turn);
    // The upper side of each arm, a little way out from the body.
    arms.forEach((arm, index) => {
      const top = this.armTops[index];
      arm.sample(0.13, top, scratch.tangent, scratch.frame);
      top.addScaledVector(scratch.frame, -arm.radiusAt(0.13) * 0.92);
    });
    const around = arms.length * COLLAR_COLUMNS;
    const position = this.collarGeometry.attributes.position;
    const array = position.array;
    const inner = scratch.point;
    const bend = scratch.want;
    const outer = scratch.toward;
    for (let column = 0; column < around; column++) {
      const angle = column / around * TAU;
      const place = column / COLLAR_COLUMNS - 0.5;
      const before = (Math.floor(place) + arms.length) % arms.length;
      const share = place - Math.floor(place);
      inner.set(Math.sin(angle) * radius * 1.025, radius * 0.45, Math.cos(angle) * radius * 1.025)
        .multiply(shape).applyQuaternion(turn).add(this.crown.position);
      outer.lerpVectors(this.armTops[before], this.armTops[(before + 1) % arms.length], share)
        .addScaledVector(down, Math.sin(Math.PI * share) * 0.16);
      bend.set(Math.sin(angle) * radius * 1.3, radius * 0.1, Math.cos(angle) * radius * 1.3)
        .multiply(shape).applyQuaternion(turn).add(this.crown.position);
      // Like the web, the front of it draws up when there is something to see.
      const drawn = Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / 1.3) * octopus.opened;
      if (drawn > 0) {
        bend.lerp(inner, drawn * 0.6).addScaledVector(down, -radius * 0.25 * drawn);
        outer.lerp(bend, Math.min(1, drawn * 1.4));
      }
      for (let row = 0; row < COLLAR_ROWS; row++) {
        const amount = row / (COLLAR_ROWS - 1);
        const left = 1 - amount;
        const vertex = (row * around + column) * 3;
        array[vertex] = left * left * inner.x + 2 * left * amount * bend.x + amount * amount * outer.x;
        array[vertex + 1] = left * left * inner.y + 2 * left * amount * bend.y + amount * amount * outer.y;
        array[vertex + 2] = left * left * inner.z + 2 * left * amount * bend.z + amount * amount * outer.z;
      }
    }
    position.needsUpdate = true;
    this.collarGeometry.computeVertexNormals();
  }

  // A skin-covered part with its outline.
  shape(geometry, materials, outlineAmount, offset, parent = this.crown, material = materials.skin) {
    fillAttribute(geometry, 'skin', 3, (point) => [point.x + offset, point.y, point.z]);
    fillAttribute(geometry, 'oral', 1, () => 0);
    fillAttribute(geometry, 'thick', 1, () => outlineAmount);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const rim = new THREE.Mesh(geometry, materials.outline);
    rim.frustumCulled = false;
    mesh.add(rim);
    parent.add(mesh);
    return mesh;
  }

  buildMantle(materials, body) {
    const profileLine = [[0.5, -0.05], [0.66, 0.12], [0.86, 0.34], [1.0, 0.58], [0.94, 0.78], [0.68, 0.93], [0.32, 0.99], [0.001, 1.01]]
      .map(([width, up]) => new THREE.Vector2(width * this.mantleWidth, up * this.mantleLength));
    const points = new THREE.SplineCurve(profileLine).getPoints(34);
    points[points.length - 1].x = 0.001;
    const geometry = new THREE.LatheGeometry(points, 34);
    geometry.computeVertexNormals();

    // Remember which vertices are skin bumps, so they can be raised and lowered.
    const position = geometry.attributes.position;
    const random = seededRandom(41 + this.profile.seed);
    this.restShape = position.array.slice();
    this.restNormal = geometry.attributes.normal.array.slice();
    this.bumps = new Float32Array(position.count);
    // The lathe repeats its first column of vertices at the end; both copies must match.
    this.seam = points.length * 34;
    for (let index = 0; index < this.seam; index++) {
      if (random() < 0.07) this.bumps[index] = (0.4 + random() * 0.6) * body.papillae * body.scale;
    }
    this.bumps.copyWithin(this.seam, 0, points.length);
    this.mantleGeometry = geometry;
    this.setPapillae(0.7);
    this.mantle = this.shape(geometry, materials, 1, 33);
    this.mantle.position.set(0, this.headRadius * 0.35, -this.headRadius * 0.35);
  }

  setPapillae(amount) {
    const position = this.mantleGeometry.attributes.position;
    for (let index = 0; index < position.count; index++) {
      const lift = this.bumps[index] * amount;
      for (let axis = 0; axis < 3; axis++) {
        position.array[index * 3 + axis] = this.restShape[index * 3 + axis] + this.restNormal[index * 3 + axis] * lift;
      }
    }
    position.needsUpdate = true;
    this.mantleGeometry.computeVertexNormals();
    const normal = this.mantleGeometry.attributes.normal.array;
    for (let index = 0; index < (position.count - this.seam) * 3; index++) {
      const middle = (normal[index] + normal[this.seam * 3 + index]) / 2;
      normal[index] = middle;
      normal[this.seam * 3 + index] = middle;
    }
    this.papillae = amount;
  }

  buildEyes(materials, body) {
    const radius = this.eyeRadius;
    const head = this.headRadius;
    const irisMaterial = makeFlatMaterial(this.profile.look.iris, { caustics: 0.15 });
    const pupilMaterial = new THREE.MeshBasicMaterial({ color: this.profile.look.pupil });
    const shineMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.eyes = [-1, 1].map((side) => {
      const bump = this.shape(new THREE.SphereGeometry(radius * 1.55, 20, 14), materials, 0.9, 40 + side);
      bump.position.set(side * head * 0.66, head * 0.86, head * 0.3);

      const socket = new THREE.Group();
      socket.position.set(side * head * 0.66 + side * radius * 0.72, head * 0.9, head * 0.3 + radius * 0.62);
      this.crown.add(socket);

      const ball = new THREE.Group();
      socket.add(ball);
      ball.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), irisMaterial));
      const pupil = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.17, radius * 0.95, 4, 10), pupilMaterial);
      pupil.rotation.z = Math.PI / 2; // a level bar, as octopus pupils are
      pupil.position.z = radius * 0.95;
      pupil.scale.z = 0.6;
      ball.add(pupil);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.13, 8, 6), shineMaterial);
      shine.position.set(-radius * 0.3, radius * 0.4, radius * 0.94);
      ball.add(shine);

      // Lids ringing the eye.
      const lidGeometry = new THREE.TorusGeometry(radius * 0.98, radius * 0.27, 10, 24);
      const lid = this.shape(lidGeometry, materials, 0.55, 50 + side, socket, materials.lid);

      // The small point above each eye.
      const horn = this.shape(new THREE.ConeGeometry(radius * 0.34, body.horns * body.scale, 7), materials, 0.6, 60 + side);
      horn.position.set(side * head * 0.74, head * 0.86 + radius * 1.6, head * 0.24);
      horn.rotation.z = -side * 0.35;

      const rest = new THREE.Vector3(side * 0.82, 0.18, 0.55).normalize();
      lid.position.copy(rest).multiplyScalar(radius * 0.3);
      lid.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), rest);

      // Asleep, the ball is hidden and a skin-covered dome with a level dark
      // crease is shown, so that no sliver of the eye is left showing.
      const cover = new THREE.Group();
      const level = new THREE.Vector3().crossVectors(AXIS_UP, rest).normalize();
      const upward = new THREE.Vector3().crossVectors(rest, level);
      cover.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(level, upward, rest));
      this.shape(new THREE.SphereGeometry(radius * 1.03, 20, 14), materials, 0.3, 80 + side, cover, materials.lid);
      const sweep = 1.7; // how far round the front the crease runs, in radians
      const creaseGeometry = new THREE.TorusGeometry(radius * 1.05, radius * 0.07, 6, 24, sweep);
      creaseGeometry.rotateZ((Math.PI - sweep) / 2);
      creaseGeometry.rotateX(Math.PI / 2);
      cover.add(new THREE.Mesh(creaseGeometry, pupilMaterial));
      cover.visible = false;
      socket.add(cover);
      return { socket, ball, cover, rest, side, look: rest.clone() };
    });
    this.blink = 0;
  }

  buildSiphon(materials) {
    const length = this.mantleWidth * 1.05;
    // A tapering funnel whose lip rolls over and turns in, so no end looks sawn off.
    // Each pair is how wide (share of the mantle) and how far along (share of length).
    const outline = [[0.28, 0], [0.22, 0.28], [0.165, 0.6], [0.13, 0.84], [0.128, 0.94], [0.115, 0.99],
      [0.09, 1.005], [0.065, 0.98], [0.055, 0.9]];
    const geometry = new THREE.LatheGeometry(
      outline.map(([wide, along]) => new THREE.Vector2(this.mantleWidth * wide, length * along)), 16);
    this.siphonPivot = new THREE.Group();
    this.siphonPivot.position.set(this.headRadius * 0.62, this.headRadius * 0.12, -this.headRadius * 0.25);
    this.crown.add(this.siphonPivot);
    this.siphon = this.shape(geometry, materials, 0.7, 70, this.siphonPivot);
    this.siphonDirection = new THREE.Vector3(0.7, -0.1, 0.5).normalize();
  }

  buildWeb(group, profile, materials) {
    const arms = profile.arms.count;
    const perGap = (WEB_COLUMNS + 1) * (WEB_ROWS + 1);
    const total = perGap * arms + 1;
    const skin = new Float32Array(total * 3);
    const indices = [];
    for (let gap = 0; gap < arms; gap++) {
      for (let row = 0; row <= WEB_ROWS; row++) {
        for (let column = 0; column <= WEB_COLUMNS; column++) {
          const vertex = gap * perGap + row * (WEB_COLUMNS + 1) + column;
          const angle = (gap + 0.5 + column / WEB_COLUMNS) * TAU / arms;
          const out = 0.6 + row / WEB_ROWS * 1.9;
          skin.set([Math.cos(angle) * out + 80, row * 0.12, Math.sin(angle) * out], vertex * 3);
          if (row < WEB_ROWS && column < WEB_COLUMNS) {
            const next = vertex + WEB_COLUMNS + 1;
            indices.push(vertex, next, vertex + 1, vertex + 1, next, next + 1);
          }
        }
      }
      for (let column = 0; column < WEB_COLUMNS; column++) {
        const vertex = gap * perGap + column;
        indices.push(total - 1, vertex, vertex + 1); // closes the underside at the mouth
      }
    }
    skin.set([80, 0, 0], (total - 1) * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('skin', new THREE.BufferAttribute(skin, 3));
    geometry.setAttribute('oral', new THREE.BufferAttribute(new Float32Array(total), 1));
    this.webGeometry = geometry;
    this.web = new THREE.Mesh(geometry, materials.web);
    this.web.frustumCulled = false;
    group.add(this.web);
  }

  // The web hangs between neighbouring arms and billows when spread.
  drawWeb(octopus, world) {
    const arms = octopus.arms;
    const depth = octopus.profile.arms.webDepth * (1 + octopus.webBoost); // opened wide to trap prey
    const position = this.webGeometry.attributes.position;
    const array = position.array;
    const perGap = (WEB_COLUMNS + 1) * (WEB_ROWS + 1);
    const pointA = scratch.point;
    const pointB = scratch.want;
    for (let gap = 0; gap < arms.length; gap++) {
      const armA = arms[gap];
      const armB = arms[(gap + 1) % arms.length];
      // The front of the web draws back when there is something under the mouth to see.
      const front = gap === arms.length - 1 ? 0.95 : gap === 0 || gap === arms.length - 2 ? 0.65 : 0;
      for (let column = 0; column <= WEB_COLUMNS; column++) {
        const share = column / WEB_COLUMNS;
        const belly = Math.sin(Math.PI * share);
        const reach = depth * (1 - 0.34 * belly) * (1 - front * octopus.opened);
        for (let row = 0; row <= WEB_ROWS; row++) {
          const down = row / WEB_ROWS;
          armA.sample(reach * down, pointA);
          armB.sample(reach * down, pointB);
          pointA.lerp(pointB, share);
          pointA.y -= belly * down * 0.22 * octopus.weight;
          pointA.y += belly * down * octopus.pulse * 0.25;
          octopus.pushOutOfBody(pointA, 0.05);
          const ground = world.surfaceHeight(pointA.x, pointA.z, octopus.underRoof) + 0.05;
          if (pointA.y < ground && ground - pointA.y < 1.2) pointA.y = ground;
          const vertex = gap * perGap + row * (WEB_COLUMNS + 1) + column;
          pointA.toArray(array, vertex * 3);
        }
      }
    }
    scratch.point.set(0, -this.headRadius * 0.25, 0).applyQuaternion(this.crown.quaternion).add(this.crown.position);
    scratch.point.toArray(array, array.length - 3);
    position.needsUpdate = true;
    this.webGeometry.computeVertexNormals();
  }

  // Breathing, jetting, looking, blinking.
  animate(octopus, dt) {
    const time = octopus.time;
    this.breath = (this.breath ?? 0) + dt * octopus.profile.motion.breathsPerSecond * TAU * (1 + octopus.excitement) * (1 - 0.55 * octopus.shut);
    const breathe = Math.sin(this.breath) * 0.055;
    const squeeze = octopus.pulse;
    this.mantle.scale.set(1 + breathe - 0.24 * squeeze, 1 - breathe * 0.4 + 0.1 * squeeze, 0.93 * (1 + breathe - 0.24 * squeeze));

    // Sits up and droops back at rest; points the way when jetting.
    const axis = scratch.toward.set(0, lerp(0.62, 0.2, octopus.denned), -0.78).lerp(scratch.want.set(0, 1, -0.05), octopus.swimBlend).normalize();
    axis.x += Math.sin(time * 0.5) * 0.05 * (1 - octopus.swimBlend);
    this.mantle.quaternion.setFromUnitVectors(AXIS_UP, axis.normalize());

    scratch.want.set(0.75, -0.05, 0.55).lerp(scratch.toward.set(0.15, -1, 0.3), octopus.swimBlend).normalize();
    this.siphonDirection.lerp(scratch.want, ease(4, dt)).normalize();
    this.siphonPivot.quaternion.setFromUnitVectors(AXIS_UP, this.siphonDirection);
    this.siphonPivot.scale.setScalar(1 + breathe * 1.6 + squeeze * 0.2);

    this.blinkTimer = (this.blinkTimer ?? 3) - dt;
    if (this.blinkTimer < 0) { this.blink = 0.22; this.blinkTimer = 3 + Math.random() * 7; }
    this.blink = Math.max(0, this.blink - dt);
    const open = (this.blink > 0 ? Math.max(0.08, Math.abs(this.blink - 0.11) / 0.11) : 1) * (1 - 0.92 * octopus.shut);

    this.crown.updateMatrixWorld();
    for (const eye of this.eyes) {
      // Wanted gaze, in head space, kept within how far the eye can turn.
      eye.socket.getWorldPosition(scratch.point);
      const wanted = scratch.toward.subVectors(octopus.focus, scratch.point).normalize()
        .applyQuaternion(scratch.turn.copy(this.crown.quaternion).invert());
      const away = wanted.angleTo(eye.rest);
      if (away > 0.75) wanted.lerp(eye.rest, clamp(1 - 0.75 / away, 0, 1)).normalize();
      if (away > 2.2) wanted.copy(eye.rest);
      eye.look.lerp(wanted, ease(9, dt)).normalize();

      // Turn the eyeball toward it while keeping the pupil bar level with the world.
      const forward = scratch.tangent.copy(eye.look).applyQuaternion(this.crown.quaternion);
      const right = scratch.side.crossVectors(AXIS_UP, forward).normalize();
      if (right.lengthSq() < 0.5) right.set(1, 0, 0);
      const up = scratch.normal.crossVectors(forward, right).normalize();
      scratch.dummy.matrix.makeBasis(right, up, forward);
      eye.ball.quaternion.setFromRotationMatrix(scratch.dummy.matrix)
        .premultiply(scratch.turn.copy(this.crown.quaternion).invert());
      eye.ball.scale.y = open;
      const closed = octopus.shut > 0.6;
      eye.ball.visible = !closed;
      eye.cover.visible = closed;
    }
  }
}

// A little cup, lying on the XZ plane and opening upward.
function makeSuckerGeometry(look) {
  const line = [[0.001, 0.12], [0.4, 0.14], [0.58, 0.34], [0.82, 0.42], [1.0, 0.24], [0.92, -0.1]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const geometry = new THREE.LatheGeometry(line.reverse(), 10);
  geometry.computeVertexNormals();
  fillAttribute(geometry, 'skin', 3, (point) => [point.x, point.y, point.z]);
  // The centre of each cup is the darker rim colour, the lip is pale.
  fillAttribute(geometry, 'oral', 1, (point) => (Math.hypot(point.x, point.z) > 0.6 ? 1 : 0));
  return geometry;
}

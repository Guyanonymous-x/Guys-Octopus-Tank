// One arm. It is a chain of joints in water. A small "arm brain" says what shape
// the muscles should make; water drag, weight and contact decide what happens.
// Real arms do much of their own control, so each one here runs on its own.
const RING_COUNT = 48;   // cross-sections along the drawn arm
const RING_SIDES = 10;   // corners around each cross-section

const scratch = {
  base: new THREE.Vector3(), direction: new THREE.Vector3(), oral: new THREE.Vector3(),
  previous: new THREE.Vector3(), frame: new THREE.Vector3(), side: new THREE.Vector3(),
  want: new THREE.Vector3(), toward: new THREE.Vector3(), velocity: new THREE.Vector3(),
  along: new THREE.Vector3(), goal: new THREE.Vector3(), turn: new THREE.Quaternion(),
  carry: new THREE.Vector3(), held: new THREE.Vector3(), hug: new THREE.Vector3(), push: new THREE.Vector3(),
  point: new THREE.Vector3(), tangent: new THREE.Vector3(), normal: new THREE.Vector3(),
  dummy: new THREE.Object3D(),
};

// Doing these, its suckers take hold of rock, models and glass.
const GRIPPING = new Set(['rest', 'probe', 'wrap', 'climb', 'push', 'haul', 'rub', 'tuck']);

class OctopusArm {
  constructor(index, octopus) {
    const spec = octopus.profile.arms;
    const scale = octopus.profile.body.scale;
    this.index = index;
    this.angle = (index + 0.5) * TAU / spec.count; // 0 points forward
    const pair = Math.min(index, spec.count - 1 - index);
    this.curlSide = index < spec.count / 2 ? 1 : -1;
    this.seed = index * 17.31 + octopus.profile.seed * 0.73;
    this.segments = spec.segments;
    this.length = spec.length * scale * spec.pairScale[pair % spec.pairScale.length] * (spec.eachScale?.[index] ?? 1);
    this.segment = this.length / this.segments;
    this.baseRadius = spec.baseRadius * scale;
    this.tipRadius = spec.tipRadius * scale;

    const count = this.segments + 1;
    this.nodes = Array.from({ length: count }, () => new THREE.Vector3());
    this.before = Array.from({ length: count }, () => new THREE.Vector3());
    this.orals = Array.from({ length: count }, () => new THREE.Vector3(0, -1, 0));
    this.lastNodes = Array.from({ length: count }, () => new THREE.Vector3());
    this.lastOrals = Array.from({ length: count }, () => new THREE.Vector3(0, -1, 0));
    this.shown = Array.from({ length: count }, () => new THREE.Vector3());
    this.shownOrals = Array.from({ length: count }, () => new THREE.Vector3(0, -1, 0));
    this.pitch = new Float32Array(count);
    this.yaw = new Float32Array(count);
    this.stretch = new Float32Array(count).fill(1);
    this.pull = new Float32Array(count);       // how strongly each joint heads for `aim`
    this.stiffness = new Float32Array(count).fill(0.2);

    this.activity = 'rest';
    this.situation = null;     // set by an order such as 'stalk' or 'strike'
    this.tempo = 1;            // how fast this arm is living right now
    this.time = this.seed;     // its own clock, so it can run faster or slower
    this.clock = 0;
    this.duration = 0;
    this.target = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.heading = new THREE.Vector3(0, 0, 1); // used when trailing or spread
    this.headingPull = 0;
    this.anchor = new THREE.Vector3();
    this.anchorIndex = Math.round(this.segments * 0.42);
    this.anchorHold = 0;
    this.phase = 'none';

    // Where each joint's suckers are holding on.
    this.gripped = new Uint8Array(count);
    this.gripAt = Array.from({ length: count }, () => new THREE.Vector3());
    this.gripNormal = Array.from({ length: count }, () => new THREE.Vector3(0, 1, 0));
    this.gripSolid = new Array(count).fill(null);
    this.gripWait = new Float32Array(count);
    this.flat = new Float32Array(count);       // how squashed the sucker is drawn
    this.bulge = new Float32Array(count);      // the little pop as it lets go
    this.peelClock = 0;
    this.contact = { hard: false, solid: null, depth: 0, normal: new THREE.Vector3() };
    this.radii = new Float32Array(count);
    this.wrapRock = null;
    this.wrapFront = 0;
    this.gripIndex = this.anchorIndex;   // the joint pressed to food it is working on
    this.tipAway = new THREE.Vector3(1, 0, 0); // where the rest of that arm lies, clear of the food
  }

  // Busy with food or with something it has picked up, so nothing else may take it.
  get holding() { return this.activity === 'hold' || this.activity === 'grip' || this.activity === 'haul'; }

  radiusAt(along) {
    const spec = this.spec;
    return this.tipRadius + (this.baseRadius - this.tipRadius) * Math.pow(Math.max(0, 1 - along), spec.taper)
      * (1 + 0.1 * smooth(0.2, 0, along));
  }

  layOut(octopus, world) {
    this.spec = octopus.profile.arms;
    octopus.armBase(this, scratch.base, scratch.direction, scratch.oral);
    for (let index = 0; index <= this.segments; index++) {
      const point = this.nodes[index];
      point.copy(scratch.base).addScaledVector(scratch.direction, index * this.segment * 0.85);
      world.collide(point, this.radiusAt(index / this.segments));
      this.before[index].copy(point);
      this.orals[index].copy(scratch.oral);
      this.radii[index] = this.radiusAt(index / this.segments);
    }
    this.aim.copy(this.nodes[this.segments]);
  }

  start(activity, options = {}) {
    this.activity = activity;
    this.clock = 0;
    this.duration = options.duration ?? 3;
    this.situation = options.situation ?? null;
    this.dive = options.dive ?? false; // spread downward, over something
    this.through = null;               // a hollow thing this arm may reach into
    if (options.target) this.target.copy(options.target);
    if (activity === 'wrap' || activity === 'haul' || activity === 'rub') { this.wrapRock = options.rock; this.wrapFront = 0.2; }
    if (activity === 'push') { this.phase = 'gather'; this.anchorPlaced = false; }
    else this.anchorHold = 0;
  }

  get busy() { return this.activity !== 'rest' && this.activity !== 'trail' && this.activity !== 'spread'; }

  letGo(index) {
    if (!this.gripped[index]) return;
    this.gripped[index] = 0;
    this.gripWait[index] = 0.6;
    this.bulge[index] = 1;
  }

  // Turns a joint's wanted direction so the arm follows the surface it is wrapping.
  hug(want, parent, radius) {
    const rock = this.wrapRock;
    const spanX = rock.radii.x + radius;
    const spanY = rock.radii.y + radius;
    const spanZ = rock.radii.z + radius;
    // In the solid's own frame: it may be lying on its side.
    const local = intoSolid(rock, scratch.hug.subVectors(parent, rock.center));
    const acrossX = local.x / spanX;
    const acrossY = local.y / spanY;
    const acrossZ = local.z / spanZ;
    const level = Math.sqrt(acrossX * acrossX + acrossY * acrossY + acrossZ * acrossZ);
    const away = (level - 1) * Math.min(spanX, spanY, spanZ);
    if (away > 0.8 || level < 1e-3) { // not there yet: head for it
      want.lerp(scratch.toward.subVectors(this.aim, parent).normalize(), 0.45).normalize();
      return false;
    }
    const normal = outOfSolid(rock, scratch.hug.set(acrossX / spanX, acrossY / spanY, acrossZ / spanZ)).normalize();
    want.addScaledVector(normal, -want.dot(normal));
    if (want.lengthSq() < 0.01) want.crossVectors(normal, AXIS_UP);
    want.normalize().applyAxisAngle(normal, this.curlSide * 0.11);
    want.addScaledVector(normal, -clamp(away * 1.3 + 0.12, -0.3, 0.8)).normalize();
    return true;
  }

  // Decide the shape the muscles want right now.
  think(octopus, world, dt) {
    this.clock += dt;
    this.time += dt;
    const motion = octopus.profile.motion;
    const time = this.time;
    const seed = this.seed;
    const waveTime = time * motion.waveSpeed;
    let aimWeight = 0;
    let headingWeight = 0;
    let bendAt = -1;
    let rate = 2.6; // how quickly the muscles change from one shape to the next

    if (this.activity === 'probe') {
      if (this.clock > this.duration) this.start('rest');
      scratch.toward.copy(this.target);
      scratch.toward.x += Math.sin(time * 0.9 + seed) * 0.3;
      scratch.toward.z += Math.cos(time * 0.7 + seed) * 0.3;
      this.aim.lerp(scratch.toward, ease(3, dt));
      aimWeight = smooth(0, 1.4, this.clock);
    } else if (this.activity === 'reach') {
      const out = motion.reachSeconds;
      this.aim.lerp(this.target, ease(4, dt));
      if (this.clock < 0.6 + out) {
        bendAt = lerp(0.1, 1.04, minJerk((this.clock - 0.6) / out));
      } else if (this.clock > 0.6 + out + this.duration) {
        this.start('rest');
      }
      rate = 7;
    } else if (this.activity === 'push') {
      this.thinkPush(octopus, world);
    } else if (this.activity === 'trail') {
      scratch.toward.copy(octopus.radial(this.angle, scratch.side));
      let fan = 0.12 + 0.55 * (1 - octopus.pulse);
      if (octopus.pose === 'flatfish') { scratch.toward.y *= 0.15; fan = 0.34; } // a level, steady fan
      this.heading.copy(octopus.trail).addScaledVector(scratch.toward, fan).normalize();
      headingWeight = 1;
    } else if (this.activity === 'hold' || this.activity === 'grip') {
      aimWeight = smooth(0, 1.2, this.clock); // the octopus sets `aim`
    } else if (this.activity === 'strike') {  // fanned out ahead like a net, then closing
      const open = lerp(1.2, 0.15, smooth(0.2, 1, this.clock));
      this.heading.copy(octopus.strikeAim).addScaledVector(octopus.radial(this.angle, scratch.side), open).normalize();
      headingWeight = 1;
      rate = 8;
    } else if (this.activity === 'thread' || this.activity === 'climb') {
      this.aim.lerp(this.target, ease(this.activity === 'thread' ? 3 : 2.5, dt));
      aimWeight = smooth(0, 0.8, this.clock);
    } else if (this.activity === 'wrap' || this.activity === 'haul') {
      const rock = this.wrapRock;
      const over = this.activity === 'wrap' && (this.clock > this.duration || rock.center.distanceTo(this.nodes[0]) > this.length);
      if (over || !world.rocks.includes(rock)) {
        this.start('rest');
      } else {
        // Carrying, it reaches further round and under the thing than when it only feels it.
        const carrying = this.activity === 'haul';
        this.aim.lerp(world.pointOnRock(rock, this.nodes[0], carrying ? -0.25 : 0.3, this.curlSide * (carrying ? 0.9 : 0.45)), ease(4, dt));
        this.wrapFront = 0.2 + 0.95 * minJerk(this.clock / (carrying ? 1.1 : 2.2)); // the hold rolls outward
      }
    } else if (this.activity === 'rub') {
      const rock = this.wrapRock;
      if (this.clock > this.duration || !world.rocks.includes(rock)) {
        this.start('rest');
      } else {
        this.aim.lerp(this.rubSpot(rock, time, scratch.toward), ease(4, dt));
        aimWeight = smooth(0, 0.7, this.clock);
      }
    } else if (this.activity === 'spread') {
      this.heading.copy(octopus.radial(this.angle, scratch.side));
      this.heading.y -= this.dive ? 1.1 : 0.25;
      // Like the spines of a lionfish: every other arm up, the rest out and down.
      if (octopus.pose === 'lionfish') this.heading.y = this.index % 2 ? -0.2 : 0.55;
      this.heading.normalize();
      headingWeight = 1;
    }

    const blend = ease(rate, dt);
    for (let index = 1; index <= this.segments; index++) {
      const along = index / this.segments;
      const curl = this.curlSide * motion.curl * smooth(0.6, 1, along);
      let pitch = 0;
      let yaw = 0;
      let stretch = 1;
      let pull = 0;
      let stiffness = lerp(0.36, 0.09, along);
      const ripple = noise1(along * 2.6 - waveTime * 0.3 + seed) * motion.wave;

      switch (this.activity) {
        case 'probe':
          pitch = along < 0.4 ? -0.025 : 0.025;
          yaw = ripple * 0.09 + Math.sin(time * 1.3 + along * 8 + seed) * 0.08 * smooth(0.68, 1, along);
          pull = aimWeight * (0.02 + 0.2 * along * along);
          stretch = 1.06;
          stiffness = lerp(0.4, 0.15, along);
          break;
        case 'reach':
          if (bendAt >= 0) {
            if (along < bendAt - 0.07) { // behind the bend: straight and lengthening
              pull = 0.62;
              stretch = 1.24;
              stiffness = 0.55;
            } else if (along < bendAt + 0.07) { // the bend that rolls outward
              pitch = -0.6;
              pull = 0.08;
              stiffness = 0.62;
            } else {
              stiffness = 0.42;
              yaw = curl * 0.1;
            }
          } else { // arrived: feel around the thing
            pull = 0.3;
            stretch = 1.08;
            yaw = curl * 0.22 + Math.sin(time * 1.5 + along * 8) * 0.06 * smooth(0.7, 1, along);
            pitch = 0.16 * smooth(0.75, 1, along);
          }
          break;
        case 'push':
          if (index <= this.anchorIndex) {
            pull = this.phase === 'gather' ? 0.24 : this.phase === 'shove' ? 0.14 : 0.02;
            stretch = this.pushStretch;
            stiffness = 0.42;
            pitch = this.phase === 'gather' ? -0.045 : 0;
          } else {
            yaw = curl * 0.3 + ripple * 0.12;
            stretch = 0.92;
          }
          break;
        case 'hold': // bent in under the head, handing food to the mouth
          pitch = along < 0.45 ? -0.025 : 0.05;
          yaw = curl * 0.16 * along + ripple * 0.04;
          pull = aimWeight * (0.04 + 0.16 * (1 - along));
          stretch = 0.95;
          stiffness = lerp(0.42, 0.2, along);
          break;
        case 'grip': // out to the food, the rest curled away
          pitch = 0.012;
          yaw = index <= this.gripIndex ? ripple * 0.03 : curl * 0.12 + ripple * 0.05;
          pull = index <= this.gripIndex ? aimWeight * 0.32 : 0;
          stretch = index <= this.gripIndex ? 1.04 : 0.94;
          stiffness = lerp(0.46, 0.22, along);
          break;
        case 'strike': // shot out straight
          yaw = curl * 0.06;
          pitch = ripple * 0.02;
          stretch = 1.22;
          stiffness = lerp(0.52, 0.24, along);
          break;
        case 'thread': // reaching through the narrow gap
          yaw = ripple * 0.04;
          pull = aimWeight * (0.2 + 0.45 * along);
          stretch = 1.14;
          stiffness = lerp(0.5, 0.25, along);
          break;
        case 'climb': // reaching up the glass for a new hold
          yaw = curl * 0.14 + ripple * 0.05;
          pull = aimWeight * (0.06 + 0.3 * along);
          stretch = 1.07;
          stiffness = lerp(0.45, 0.2, along);
          break;
        case 'haul':
        case 'wrap':
          if (along < this.wrapFront) {
            stretch = 1.08;
            stiffness = 0.42;
          } else {
            yaw = curl * 0.3;
            pull = 0.3;
            stiffness = 0.3;
          }
          break;
        case 'rub': // the arm runs over, round or through a thing
          yaw = ripple * 0.07 + curl * 0.06;
          pull = aimWeight * (0.1 + 0.42 * along);
          stretch = 1.12;
          stiffness = lerp(0.46, 0.22, along);
          break;
        case 'tuck': // drawn in close and coiled, to hide or sleep
          pitch = along < 0.3 ? 0.05 : -0.004;
          yaw = this.curlSide * (0.1 + 0.46 * along) + ripple * 0.03;
          stretch = 0.8;
          stiffness = lerp(0.46, 0.24, along);
          break;
        case 'trail':
          pitch =Math.sin(along * 6 - time * 2.6 + seed * 0.2) * 0.045 * along;
          yaw = ripple * 0.09 + curl * 0.08;
          stretch = 1.08;
          stiffness = lerp(0.42, 0.13, along);
          break;
        case 'spread':
          pitch = 0.012 + ripple * 0.04;
          yaw = curl * 0.12 + ripple * 0.06;
          stretch = 1.1;
          stiffness = lerp(0.3, 0.12, along);
          if (octopus.pose === 'lionfish') { pitch = 0; yaw = ripple * 0.04; stiffness = lerp(0.5, 0.28, along); }
          break;
        default: // rest: draped, slowly shifting, tips coiled
          pitch = (along < 0.2 ? 0.045 : 0.004) + noise1(along * 2.2 - waveTime * 0.19 + seed + 40) * 0.05 * motion.wave
            - 0.05 * smooth(0.78, 1, along) * Math.max(0, noise1(waveTime * 0.13 + seed * 2));
          yaw = curl * (0.24 + 0.13 * noise1(waveTime * 0.21 + seed + 9)) + ripple * 0.13;
          stretch = 1;
      }

      this.pitch[index] += (pitch - this.pitch[index]) * blend;
      this.yaw[index] += (yaw - this.yaw[index]) * blend;
      this.stretch[index] += (stretch - this.stretch[index]) * blend;
      this.pull[index] += (pull - this.pull[index]) * blend;
      this.stiffness[index] += (stiffness * motion.stiffness - this.stiffness[index]) * blend;
    }
    this.headingPull += (headingWeight - this.headingPull) * ease(this.activity === 'strike' ? 9 : 2.5, dt);
  }

  // Where an arm running over a thing is heading just now. A hollow thing gets
  // the arm in one side and out of the other.
  rubSpot(rock, time, out) {
    const phase = time * 1.5 + this.index * 1.7;
    const radii = rock.radii;
    const hollow = rock.thing?.toy?.hollow;
    if (hollow && this.through === rock) {
      const run = Math.sin(phase * 0.9) * 1.7;
      if (hollow === 'side') out.set(run * radii.x, 0, 0);
      else out.set(0, Math.abs(run) * (radii.y + 0.4) - radii.y * 0.3, 0);
      return outOfSolid(rock, out).add(rock.center);
    }
    const around = phase * 0.8;
    out.set(Math.cos(around) * (radii.x + 0.05), (0.25 + 0.85 * Math.sin(phase * 1.3)) * radii.y, Math.sin(around) * (radii.z + 0.05));
    return outOfSolid(rock, out).add(rock.center);
  }

  // Crawling: plant part of the arm near the body, then lengthen it to shove off.
  thinkPush(octopus, world) {
    if (this.phase === 'gather') {
      if (!this.anchorPlaced) {
        this.anchorPlaced = true;
        octopus.radial(this.angle, scratch.toward);
        const reach = this.length * (0.19 + 0.07 * hashNumber(this.seed + octopus.time));
        this.anchor.copy(octopus.position).addScaledVector(scratch.toward, reach);
        this.anchor.y = world.surfaceHeight(this.anchor.x, this.anchor.z, octopus.underRoof) + 0.1;
        world.collide(this.anchor, 0.12);
      }
      this.pushStretch = 0.66;
      this.anchorHold = smooth(0.3, 0.85, this.clock);
      this.aim.copy(this.anchor);
      if (this.clock > 0.85) { this.phase = 'shove'; this.clock = 0; }
    } else if (this.phase === 'shove') {
      this.anchorHold = 1;
      this.pushStretch = lerp(0.68, 1.3, smooth(0, 1.5, this.clock));
      this.aim.copy(this.anchor);
      const tooFar = this.nodes[0].distanceTo(this.anchor) > this.anchorIndex * this.segment * 1.45;
      if (this.clock > 1.6 || tooFar) { this.phase = 'release'; this.clock = 0; }
    } else {
      this.anchorHold = 1 - smooth(0, 0.5, this.clock);
      this.pushStretch = 1;
      if (this.clock > 0.6) { this.phase = 'none'; this.start('rest'); }
    }
  }

  // Move every joint one small step. Water is thick, so a joint eases toward
  // where the muscles want it, keeps no swing of its own, and has a top speed.
  step(octopus, world, dt) {
    const motion = octopus.profile.motion;
    octopus.armBase(this, scratch.base, scratch.direction, scratch.oral);
    scratch.carry.subVectors(scratch.base, this.nodes[0]); // how far the body carried the arm
    this.nodes[0].copy(scratch.base);
    const limit = motion.armSpeed * (this.activity === 'reach' ? 1.6 : this.activity === 'strike' ? 2.2 : 1) * dt;

    const previous = scratch.previous.copy(scratch.direction);
    const frame = scratch.frame.copy(scratch.oral);
    this.orals[0].copy(frame);
    const flat = octopus.weight;

    // Suckers hold on while the arm is busy with what is under it, and peel
    // off one at a time, the most strained first.
    const holding = octopus.mode !== 'swim' && octopus.mode !== 'pounce' && GRIPPING.has(this.activity);
    const contact = this.contact;
    let worst = -1;
    let worstStrain = holding ? this.segment * 0.2 : -1;
    this.peelClock -= dt;

    for (let index = 1; index <= this.segments; index++) {
      const along = index / this.segments;
      const radius = this.radii[index];
      this.gripWait[index] = Math.max(0, this.gripWait[index] - dt);
      this.bulge[index] = Math.max(0, this.bulge[index] - dt * 4);
      this.flat[index] += ((this.gripped[index] ? 1 : 0) - this.flat[index]) * ease(14, dt);
      const length = this.segment * this.stretch[index];
      const node = this.nodes[index];
      const parent = this.nodes[index - 1];

      scratch.side.crossVectors(previous, frame).normalize();
      const want = scratch.want.copy(previous)
        .applyAxisAngle(scratch.side, this.pitch[index])
        .applyAxisAngle(frame, this.yaw[index]);
      if (this.pull[index] > 0.001) {
        scratch.toward.subVectors(this.aim, parent);
        if (scratch.toward.lengthSq() > 0.04) want.lerp(scratch.toward.normalize(), this.pull[index]).normalize();
      }
      if (this.headingPull > 0.01) {
        const eager = this.activity === 'strike' ? 2.4 : 1;
        want.lerp(this.heading, this.headingPull * (0.07 + 0.1 * along) * eager).normalize();
      }
      if (this.activity === 'grip' && index > this.gripIndex) want.lerp(this.tipAway, 0.3).normalize();
      // A relaxed arm drapes down onto whatever is below it.
      if (this.activity === 'rest' || this.activity === 'push' || this.activity === 'probe') {
        const above = parent.y - world.surfaceHeight(parent.x, parent.z, octopus.underRoof) - radius;
        if (above > 0.02) {
          want.y -= Math.min(above, 1.2) * 0.16 * flat;
          want.normalize();
        }
      }

      const hugging = (this.activity === 'wrap' || this.activity === 'haul') && along < this.wrapFront && this.hug(want, parent, radius);

      this.before[index].copy(node);
      scratch.goal.copy(parent).addScaledVector(want, length);
      node.lerp(scratch.goal, ease(this.stiffness[index] * 28, dt));
      node.y -= motion.sink * flat * along * dt;
      if (this.anchorHold > 0 && index === this.anchorIndex) node.lerp(this.anchor, ease(7, dt) * this.anchorHold);
      if (this.activity === 'grip' && index === this.gripIndex) node.lerp(this.aim, ease(10, dt) * smooth(0, 0.6, this.clock));

      if (this.gripped[index]) {
        const solid = this.gripSolid[index];
        if (solid?.thing && !world.rocks.includes(solid)) this.letGo(index);
        else {
          scratch.held.copy(this.gripAt[index]); // on a solid it goes where the solid goes, and turns with it
          if (solid) outOfSolid(solid, scratch.held).add(solid.center);
          const strain = scratch.held.distanceTo(scratch.goal);
          if (strain > worstStrain) { worst = index; worstStrain = strain; }
          node.lerp(scratch.held, ease(16, dt));
          // Holding a toy, the arm tugs it along.
          if (solid?.thing?.toy) solid.thing.nudge(scratch.push.subVectors(scratch.goal, scratch.held).multiplyScalar(0.012));
        }
      }
      // Through the slit between the tall stones.
      if (octopus.mode === 'squeeze' && node.y < GAP.top && Math.abs(node.z - GAP.z) < GAP.deep) {
        const across = node.x - GAP.x;
        const room = Math.max(0.05, GAP.half - radius * 0.7);
        if (Math.abs(across) > room) node.x -= (across - Math.sign(across) * room) * ease(12, dt);
      }
      // On the glass the arms lie flat against it.
      if (octopus.mode === 'climb') {
        const { axis, sign } = octopus.climbing.wall;
        node[axis] += (sign * (wallHalf(axis) - radius) - node[axis]) * ease(2.5, dt) * smooth(0.04, 0.3, along);
      }

      // Keep the arm's length, then hold the joint to its top speed.
      scratch.along.subVectors(node, parent);
      if (scratch.along.lengthSq() < 1e-8) scratch.along.copy(want);
      node.copy(parent).addScaledVector(scratch.along.normalize(), length);
      scratch.velocity.subVectors(node, this.before[index]).sub(scratch.carry);
      const moved = scratch.velocity.length();
      if (moved > limit) node.addScaledVector(scratch.velocity, limit / moved - 1);
      scratch.along.subVectors(node, parent);
      const stretched = scratch.along.length();
      if (stretched > length * 1.25 || stretched < length * 0.8) {
        node.copy(parent).addScaledVector(scratch.along, clamp(stretched, length * 0.8, length * 1.25) / stretched);
      }

      world.collide(node, radius, contact, this.through);
      if (contact.solid?.thing?.toy && contact.depth > 0.012) {
        const weight = contact.solid.thing.buoyancy === 'sink' ? 1 : 3.5;
        contact.solid.thing.nudge(scratch.push.copy(contact.normal).multiplyScalar(-contact.depth * weight));
      }
      if (this.gripped[index]) {
        scratch.held.copy(this.gripAt[index]);
        if (this.gripSolid[index]) outOfSolid(this.gripSolid[index], scratch.held).add(this.gripSolid[index].center);
        if (node.distanceTo(scratch.held) > this.segment * 0.9) this.letGo(index);
        else if (contact.hard) this.gripNormal[index].copy(contact.normal);
      } else if (holding && contact.hard && index > 3 && this.gripWait[index] <= 0
        // Only the arms that are carrying a thing stick to it while it is off the sand.
        && (!contact.solid?.thing?.carried || this.activity === 'haul')) {
        this.gripped[index] = 1;
        this.gripSolid[index] = contact.solid;
        this.gripAt[index].copy(node);
        if (contact.solid) intoSolid(contact.solid, this.gripAt[index].sub(contact.solid.center));
        this.gripNormal[index].copy(contact.normal);
      }
      if (along > 0.16) octopus.pushOutOfBody(node, radius);
      scratch.along.subVectors(node, parent);
      if (scratch.along.lengthSq() < 1e-8) scratch.along.copy(previous);
      scratch.along.normalize();

      // Carry the "which side are the suckers on" direction along the arm,
      // blended with the last step so it can never flip over in one frame.
      if (previous.dot(scratch.along) > -0.9) {
        scratch.turn.setFromUnitVectors(previous, scratch.along);
        frame.applyQuaternion(scratch.turn);
      }
      octopus.suckerSide(this, scratch.toward);
      let turning = 0.07;
      // Suckers turn to face what they hold or wrap.
      if (this.gripped[index]) { scratch.toward.copy(this.gripNormal[index]).negate(); turning = 0.4; }
      else if (hugging) { scratch.toward.copy(scratch.hug).negate(); turning = 0.4; }
      // The arm passing food along turns its suckers up, so the food rides on top where it can be seen.
      else if (octopus.meal?.offering && octopus.meal.arm === this) { scratch.toward.set(0, 1, 0); turning = 0.4; }
      frame.addScaledVector(scratch.toward, turning).normalize().lerp(this.orals[index], 1 - ease(14, dt));
      frame.addScaledVector(scratch.along, -frame.dot(scratch.along));
      if (frame.lengthSq() < 0.02) frame.set(scratch.along.z, scratch.along.x, scratch.along.y)
        .addScaledVector(scratch.along, -frame.dot(scratch.along));
      frame.normalize();
      this.orals[index].copy(frame);
      previous.copy(scratch.along);
    }

    if (worst >= 0 && this.peelClock <= 0) {
      this.letGo(worst);
      this.peelClock = octopus.mode === 'swim' ? 0.025 : 0.07;
    }
  }

  // Keep the pose before a step, so frames drawn between steps can be in between.
  remember() {
    for (let index = 0; index <= this.segments; index++) {
      this.lastNodes[index].copy(this.nodes[index]);
      this.lastOrals[index].copy(this.orals[index]);
    }
  }

  blend(amount) {
    for (let index = 0; index <= this.segments; index++) {
      this.shown[index].lerpVectors(this.lastNodes[index], this.nodes[index], amount);
      this.shownOrals[index].lerpVectors(this.lastOrals[index], this.orals[index], amount).normalize();
    }
  }

  // Point, direction and sucker side anywhere along the drawn arm (0 = base, 1 = tip).
  sample(along, point, tangent, oral) {
    const scaled = clamp(along, 0, 1) * this.segments;
    const index = Math.min(this.segments - 1, Math.floor(scaled));
    const part = scaled - index;
    const nodes = this.shown;
    const p0 = nodes[Math.max(0, index - 1)];
    const p1 = nodes[index];
    const p2 = nodes[index + 1];
    const p3 = nodes[Math.min(this.segments, index + 2)];
    const squared = part * part;
    const cubed = squared * part;
    for (const axis of ['x', 'y', 'z']) {
      point[axis] = 0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * part
        + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * squared
        + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * cubed);
      if (tangent) {
        tangent[axis] = 0.5 * ((p2[axis] - p0[axis])
          + 2 * (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * part
          + 3 * (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * squared);
      }
    }
    if (tangent) tangent.normalize();
    if (oral) {
      oral.copy(this.shownOrals[index]).lerp(this.shownOrals[index + 1], part);
      if (tangent) oral.addScaledVector(tangent, -oral.dot(tangent));
      oral.normalize();
    }
  }

  buildMeshes(group, skinMaterial, outlineMaterial, suckerMaterial, suckerGeometry) {
    const count = RING_COUNT * RING_SIDES;
    const geometry = new THREE.BufferGeometry();
    const skin = new Float32Array(count * 3);
    const oral = new Float32Array(count);
    const thick = new Float32Array(count);
    const indices = [];
    for (let ring = 0; ring < RING_COUNT; ring++) {
      const along = ring / (RING_COUNT - 1);
      for (let corner = 0; corner < RING_SIDES; corner++) {
        const vertex = ring * RING_SIDES + corner;
        const around = corner / RING_SIDES * TAU;
        const radius = this.radiusAt(along);
        skin.set([along * this.length + this.index * 11.3, Math.cos(around) * (0.25 + radius), Math.sin(around) * (0.25 + radius)], vertex * 3);
        oral[vertex] = (Math.cos(around) + 1) / 2;
        // No dark outline where the arm joins the body.
        thick[vertex] = clamp(radius / this.baseRadius, 0.22, 1) * smooth(0, 0.15, along);
        if (ring < RING_COUNT - 1) {
          const right = ring * RING_SIDES + (corner + 1) % RING_SIDES;
          const up = vertex + RING_SIDES;
          indices.push(vertex, right, up, right, right + RING_SIDES, up);
        }
      }
    }
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('skin', new THREE.BufferAttribute(skin, 3));
    geometry.setAttribute('oral', new THREE.BufferAttribute(oral, 1));
    geometry.setAttribute('thick', new THREE.BufferAttribute(thick, 1));
    this.geometry = geometry;
    for (const material of [skinMaterial, outlineMaterial]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    this.suckers = new THREE.InstancedMesh(suckerGeometry, suckerMaterial, this.spec.suckersPerRow * 2);
    this.suckers.frustumCulled = false;
    this.suckers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(this.suckers);
  }

  draw() {
    const position = this.geometry.attributes.position.array;
    const normal = this.geometry.attributes.normal.array;
    for (let ring = 0; ring < RING_COUNT; ring++) {
      const along = ring / (RING_COUNT - 1);
      this.sample(along, scratch.point, scratch.tangent, scratch.frame);
      scratch.side.crossVectors(scratch.tangent, scratch.frame);
      const radius = this.radiusAt(along);
      for (let corner = 0; corner < RING_SIDES; corner++) {
        const around = corner / RING_SIDES * TAU;
        const cosine = Math.cos(around);
        const sine = Math.sin(around);
        scratch.normal.copy(scratch.frame).multiplyScalar(cosine).addScaledVector(scratch.side, sine);
        const squash = cosine > 0 ? 0.84 : 1; // flatter on the sucker side
        const offset = (ring * RING_SIDES + corner) * 3;
        position[offset] = scratch.point.x + (scratch.frame.x * cosine * squash + scratch.side.x * sine) * radius;
        position[offset + 1] = scratch.point.y + (scratch.frame.y * cosine * squash + scratch.side.y * sine) * radius;
        position[offset + 2] = scratch.point.z + (scratch.frame.z * cosine * squash + scratch.side.z * sine) * radius;
        normal[offset] = scratch.normal.x;
        normal[offset + 1] = scratch.normal.y;
        normal[offset + 2] = scratch.normal.z;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
    this.drawSuckers();
  }

  drawSuckers() {
    const perRow = this.spec.suckersPerRow;
    const dummy = scratch.dummy;
    let slot = 0;
    for (let row = 0; row < 2; row++) {
      const turn = row === 0 ? -0.46 : 0.46;
      for (let place = 0; place < perRow; place++) {
        const along = 0.035 + 0.945 * Math.pow((place + row * 0.5) / perRow, 0.94);
        this.sample(along, scratch.point, scratch.tangent, scratch.frame);
        scratch.side.crossVectors(scratch.tangent, scratch.frame);
        const radius = this.radiusAt(along);
        scratch.normal.copy(scratch.frame).multiplyScalar(Math.cos(turn)).addScaledVector(scratch.side, Math.sin(turn));
        dummy.position.copy(scratch.point).addScaledVector(scratch.normal, radius * 0.84);
        dummy.quaternion.setFromUnitVectors(AXIS_UP, scratch.normal);
        const size = Math.max(0.02, radius * this.spec.suckerSize);
        const joint = Math.round(along * this.segments);
        const spread = size * (1 + 0.3 * this.flat[joint]);
        dummy.scale.set(spread, size * (1 - 0.45 * this.flat[joint] + 0.6 * this.bulge[joint]), spread);
        dummy.updateMatrix();
        this.suckers.setMatrixAt(slot++, dummy.matrix);
      }
    }
    this.suckers.instanceMatrix.needsUpdate = true;
  }
}

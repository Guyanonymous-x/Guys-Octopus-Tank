// A tube for a home: if a hiding tube is in the tank and no other animal has it,
// it takes that instead of a burrow in the sand (V2_FACTS_NEW.md, 2: one burrow
// or tube). Nothing is dug; the rubble it pulls over the near end at night is its
// door.

class MantisTube extends MantisBurrow {
  constructor(scene, world, site, options) {
    super(scene, world, site, { ...options, built: 1 });
    this.thing = site.thing;
    this.index = site.index;
    this.level = true;                           // it lies level in it, not nose up
    this.homeAt = site.mouth.clone().setY(0);
    this.homeOut = this.out.clone();
    this.place();
    this.setPlug(0);
  }

  way() { return this.thing ? hideWay(this.thing, this.index) : null; }

  // The door is the end of the tube, wherever the tube lies now.
  place() {
    const way = this.way();
    if (way) {
      this.mouth.copy(way.at);
      this.out.copy(way.out);
      this.yaw = Math.atan2(way.out.x, way.out.z);
    }
    super.place();
    this.back.visible = false;
  }

  // There is nothing of a hole to show.
  setBuilt() {
    super.setBuilt(1);
    for (const mesh of [this.hole, this.collar, this.back]) mesh.visible = false;
    for (const piece of [...this.rubble, ...this.backStones]) piece.mesh.visible = false;
  }

  seat(depth, peek = 0) {
    this.spot(0, -0.25 - 0.55 * depth + 0.3 * peek * (1 - depth), 0, this.seatAt);
    this.seatAt.y = this.world.floorHeight(this.seatAt.x, this.seatAt.z) + 0.1 + 0.23 * this.span;
    return this.seatAt;
  }

  check() {
    const way = this.way();
    if (!way || flatGap(way.at, this.homeAt) > 1.3 || way.out.dot(this.homeOut) < 0.6) return 'moved';
    this.place();
    this.setPlug(this.plug);
    this.setBuilt();
    this.coveredBy = mantisCovered(this.world, this.spot(0, 0.2, 0), 0.15, this.thing.entry)
      ?? mantisCovered(this.world, this.spot(0, 0.6, 0), 0.15, this.thing.entry);
    return this.coveredBy ? 'blocked' : 'ok';
  }
}

// Can it have this tube?
const mantisTubeFree = (mantis, way) => !!way && !hideHolder(way.thing, mantis)
  && Math.abs(way.at.x + way.out.x) <= TANK.width / 2 - 0.8 && Math.abs(way.at.z + way.out.z) <= TANK.depth / 2 - 0.8;

// The nearest free tube it gets into, as a place to live; null if there is none.
function mantisTubeSite(mantis) {
  const way = hideWays(0.25 * mantis.span, mantis.position)
    .find((one) => one.thing.toy.id === 'hide-tube' && mantisTubeFree(mantis, one));
  if (!way) return null;
  const mouth = way.at.clone();
  mouth.y = mantis.world.floorHeight(mouth.x, mouth.z);
  return { mouth, out: way.out.clone(), entry: way.thing.entry, thing: way.thing, index: way.index };
}

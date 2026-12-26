// Its den in a placed hide (V2_FACTS_NEW.md, 2: an octopus dens in rock, a pot
// or a shell, and pulls stones across the mouth). If a hide put in the tank has
// room for it, it takes that for its den, and keeps it until the hide is taken
// out or moved; the stones then go across its mouth (denSlots, 73_errands.js).

const DEN_LIKED = ['hide-pot', 'hide-cave', 'hide-shell', 'hide-coconut', 'hide-arch'];

// Where it lies, where the way in is, and where the stones go.
function denFromWay(way) {
  return {
    x: way.deep.x, z: way.deep.z, door: { x: way.at.x, z: way.at.z }, out: { x: way.out.x, z: way.out.z },
    porch: { x: way.at.x + way.out.x * 1.3, z: way.at.z + way.out.z * 1.3 },
    face: Math.atan2(way.out.x, way.out.z), reach: 1.5, spread: 1.15,
  };
}

Object.assign(OctopusCreature.prototype, {
  // Looks now and then for a hide to live in, and keeps up with the one it has.
  homeInHide(dt) {
    this.denClock = (this.denClock ?? 1) - dt;
    if (this.movingIn > 0) {                      // off to look over its new home
      this.movingIn -= dt;
      if (this.movingIn <= 0 && this.body.denHide && this.brain.order === 'roam' && !this.body.meal && !this.fighting
        && AT_EASE.has(this.brain.current)) this.brain.begin('hide');
    }
    if (this.denClock > 0) return;
    this.denClock = 1;
    const body = this.body;
    // While its hide is being dragged or is dropping back, it waits to see where it lands.
    if (body.denHide && things.models.includes(body.denHide) && !hideStill(body.denHide)) return;
    const need = body.profile.body.headRadius * body.profile.body.scale * 0.9;
    const fits = (way) => !!way && way.room >= need && Math.abs(way.deep.x) <= TANK.width / 2 - 2.1
      && Math.abs(way.deep.z) <= TANK.depth / 2 - 2.1 && !hideHolder(way.thing, this);
    const kept = body.denHide ? hideWay(body.denHide, body.denWay) : null;
    let way = fits(kept) ? kept : null;
    way ??= hideWays(0, body.position).filter((one) => DEN_LIKED.includes(one.thing.toy.id) && fits(one))
      .sort((first, second) => DEN_LIKED.indexOf(first.thing.toy.id) - DEN_LIKED.indexOf(second.thing.toy.id))[0] ?? null;
    if (!way) {
      if (!body.denHide) return;
      body.denHide = null;
      const taken = this.cast.ofKind('octopus').map((other) => other.body.denAt);
      body.denAt = DEN_PLACES.find((place) => !taken.includes(place)) ?? DEN_PLACES[0];
      this.brain.tell('Its den has gone: it goes back to its old place.');
      return;
    }
    if (body.denHide !== way.thing) {
      this.movingIn = 8 + Math.random() * 15;
      this.brain.tell(`Finds ${way.name} and takes it for its den.`);
    }
    body.denHide = way.thing;
    body.denWay = way.index;
    body.denAt = denFromWay(way);
  },
});

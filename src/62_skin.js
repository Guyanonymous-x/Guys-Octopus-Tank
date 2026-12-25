// Colour and skin texture by mood, and matching what is around it.
// `mood` is set by the brain; the colours it turns are in the profile (`skin`).
const SKIN_WORDS = {
  calm: 'its own colours', resting: 'partly matching', curious: 'flushed', hunting: 'darkened',
  stalking: 'dark waves', warning: 'pale, dark eye rings', frightened: 'dark', quiet: 'pale', dreaming: 'changing',
};
const SAND_COLOUR = '#cbb07a';
const WEED_COLOUR = '#4a8f52';

// The colour of a rock, toy or model, taken from its first painted part.
function colourOf(entry) {
  if (entry.tone) return entry.tone;
  let found = null;
  entry.mesh.traverse((part) => {
    if (found || !part.isMesh) return;
    found = part.material.uniforms?.color?.value ?? part.material.color ?? null;
  });
  entry.tone = found ? found.clone() : new THREE.Color(SAND_COLOUR);
  return entry.tone;
}

Object.assign(Octopus.prototype, {
  // What it is nearest to, for matching.
  surroundings() {
    let best = null;
    let nearest = 1.6;
    for (const entry of this.world.rocks) {
      if (entry.thing?.carried || entry.thing?.adrift) continue;
      const gap = Math.hypot(entry.center.x - this.position.x, entry.center.z - this.position.z) - Math.max(entry.radii.x, entry.radii.z);
      if (gap < nearest) { best = entry; nearest = gap; }
    }
    if (best) return { name: best.name, colour: colourOf(best) };
    this.plainColours ??= { sand: new THREE.Color(SAND_COLOUR), weed: new THREE.Color(WEED_COLOUR) };
    const weedy = this.world.weeds?.some(([x, z]) => Math.hypot(x - this.position.x, z - this.position.z) < 2.6);
    return weedy ? { name: 'the weed', colour: this.plainColours.weed } : { name: 'the sand', colour: this.plainColours.sand };
  },

  // The four skin colours and textures wanted for this mood.
  skinTargets(mood) {
    const look = this.profile.look;
    const tones = this.profile.skin;
    const colour = (hex) => new THREE.Color(hex);
    const own = { skin: colour(look.skin), dark: colour(look.dark), light: colour(look.light), belly: colour(look.belly) };
    const wanted = { ...own, pattern: look.patternStrength, cloud: 0, papillae: 0.7, rings: false };
    const toward = (hex, amount, names = ['skin', 'dark', 'light']) => {
      for (const name of names) wanted[name].lerp(colour(hex), amount);
    };
    const match = (amount) => {
      const around = this.surroundings();
      this.matching = around.name;
      wanted.skin.lerp(around.colour, amount);
      wanted.dark.lerp(around.colour.clone().multiplyScalar(0.55), amount);
      wanted.light.lerp(around.colour.clone().lerp(colour('#ffffff'), 0.22), amount);
      wanted.belly.lerp(around.colour.clone().lerp(colour(look.belly), 0.35), amount);
    };
    if (mood === 'curious') { toward(tones.flush, 0.45); wanted.papillae = 1; }
    else if (mood === 'hunting') { wanted.skin.lerp(own.dark, 0.4); wanted.papillae = 0.9; }
    else if (mood === 'stalking') { wanted.cloud = tones.cloud; wanted.papillae = 1; }
    else if (mood === 'resting') { match(0.4); wanted.papillae = 0.6; }
    else if (mood === 'warning') {
      toward(tones.pale, 0.9, ['skin', 'dark', 'light', 'belly']);
      wanted.pattern = 0.25; wanted.papillae = 0.4; wanted.rings = true;
    } else if (mood === 'frightened') { toward(tones.fright, 0.8); wanted.papillae = 1.35; }
    else if (mood === 'quiet') {
      toward(tones.pale, 0.72, ['skin', 'dark', 'light', 'belly']);
      wanted.pattern = 0.3; wanted.papillae = 0.2;
    } else if (mood === 'dreaming') {
      const turn = Math.floor(this.time / 1.4) % 4;
      if (turn === 0) toward(tones.flush, 0.8);
      else if (turn === 1) match(0.9);
      else if (turn === 2) toward(tones.fright, 0.75);
      else toward(tones.pale, 0.7);
      wanted.cloud = turn === 2 ? 0.7 : 0.25;
      wanted.papillae = turn % 2 ? 1.4 : 0.3;
    } else if (mood === 'camouflage') { match(tones.camouflage); wanted.pattern = 1; wanted.papillae = 1.5; }
    return wanted;
  },

  updateSkin(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.shut += (this.shutting - this.shut) * ease(2, dt);
    const mood = this.flash > 0 ? 'frightened' : this.mood;
    this.skinClock -= dt;
    if (this.skinClock <= 0 || mood !== this.skinMood) { // no need to work the colours out every step
      this.skinClock = 0.2;
      this.skinMood = mood;
      this.skinWanted = this.skinTargets(mood);
      this.skinWord = mood === 'camouflage' ? `matching ${this.matching}` : SKIN_WORDS[mood] ?? mood;
    }
    const wanted = this.skinWanted;
    const quick = mood === 'warning' || mood === 'frightened' ? 9 : mood === 'dreaming' ? 3.5 : 1.8;
    const amount = ease(quick, dt);
    const { skin, web, collar, lid } = this.materials;
    for (const material of [skin, web, collar, lid]) {
      const uniforms = material.uniforms;
      const ringed = material === lid && wanted.rings;
      uniforms.skinColor.value.lerp(ringed ? this.ringColour : wanted.skin, amount);
      uniforms.darkColor.value.lerp(ringed ? this.ringColour : wanted.dark, amount);
      uniforms.lightColor.value.lerp(ringed ? this.ringColour : wanted.light, amount);
      uniforms.bellyColor.value.lerp(ringed ? this.ringColour : wanted.belly, amount);
      uniforms.patternStrength.value += (wanted.pattern - uniforms.patternStrength.value) * amount;
      uniforms.cloud.value += (wanted.cloud - uniforms.cloud.value) * amount;
    }
    this.bumpiness += (wanted.papillae - this.bumpiness) * amount;
    if (Math.abs(this.bumpiness - this.body.papillae) > 0.08) this.body.setPapillae(this.bumpiness);
  },
});

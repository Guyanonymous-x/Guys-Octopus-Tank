// Octopus profiles. A profile is plain data that says what one kind of octopus
// looks like and how it behaves. Every part of the octopus is built from it.
//
// To add a new kind: put a file in src/profiles/ that calls registerProfile().
// Give it `extends: 'common'` and list only what differs.
const OCTOPUS_PROFILES = new Map();

function mergeProfile(base, changes) {
  if (Array.isArray(changes) || typeof changes !== 'object' || changes === null) return changes;
  const result = { ...(base || {}) };
  for (const key of Object.keys(changes)) result[key] = mergeProfile(result[key], changes[key]);
  return result;
}

function registerProfile(profile) {
  const base = profile.extends ? OCTOPUS_PROFILES.get(profile.extends) : null;
  if (profile.extends && !base) throw new Error(`Profile ${profile.id} extends unknown profile ${profile.extends}`);
  OCTOPUS_PROFILES.set(profile.id, mergeProfile(base, profile));
}

function shiftColour(hex, hueShift, lightShift) {
  const colour = new THREE.Color(hex);
  const parts = { h: 0, s: 0, l: 0 };
  colour.getHSL(parts);
  colour.setHSL((parts.h + hueShift + 1) % 1, parts.s, clamp(parts.l * (1 + lightShift), 0, 1));
  return `#${colour.getHexString()}`;
}

// One particular animal of a kind. Seed 0 is the textbook example; any other
// seed gives an individual with its own size, shade and temperament.
function makeIndividual(speciesId, seed) {
  const { ranges, ...kind } = OCTOPUS_PROFILES.get(speciesId);
  const profile = structuredClone(kind);
  profile.seed = seed;
  const random = seededRandom(seed * 7919 + 17);
  const amount = seed === 0 ? 0 : 1;
  const spread = (width) => (random() * 2 - 1) * width * amount;
  const vary = profile.variation;

  const size = 1 + spread(vary.size);
  profile.body.scale *= size;
  profile.arms.eachScale = Array.from({ length: profile.arms.count }, () => 1 + spread(vary.armLength));

  const hueShift = spread(vary.hue);
  const lightShift = spread(vary.lightness);
  for (const part of ['skin', 'dark', 'light', 'belly']) {
    profile.look[part] = shiftColour(profile.look[part], hueShift, lightShift);
  }
  for (const trait of Object.keys(profile.temperament)) {
    profile.temperament[trait] = clamp(profile.temperament[trait] + spread(vary.temperament), 0.05, 1);
  }
  return profile;
}

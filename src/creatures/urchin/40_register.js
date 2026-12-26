// Registers the purple sea urchin with the tank: its sliders, its orders, the
// water it can stand and what it makes of others.
const urchinTrait = (key, group, label, min, max, usual, spread, basis, low, high, extra = {}) => ({
  key, group, label, min, max, step: 0.01, usual, spread, basis, low, high, ...extra,
});

registerCreature({
  kind: 'urchin',
  name: 'Sea urchin',
  plural: 'sea urchins',
  order: 5,
  variants: [{ id: 'purple', name: 'Purple sea urchin', latin: 'Strongylocentrotus purpuratus' }],
  create: (cast, record, at) => new UrchinCreature(cast, record, at),
  orders: [
    { id: 'roam', label: 'Roam freely' },
    { id: 'walk', label: 'Walk about', title: 'It keeps walking, at its own very slow speed' },
    { id: 'graze', label: 'Graze', title: 'It scrapes the algae film off rock or glass, or crops a weed it eats' },
    { id: 'home', label: 'Go to its hollow' },
    { id: 'climb', label: 'Climb the glass', title: 'Holding with the suckers of its tube feet' },
    { id: 'cover', label: 'Cover itself', title: 'It holds bits of shell and weed on top (a guess for this kind)' },
    { id: 'rest', label: 'Sit still' },
  ],
  // An octopus is a hunter it walks away from; the octopus itself ignores it,
  // except that a hungry one rarely tries it (30_urchin.js).
  regards: { octopus: 'threat' },
  regard(creature, otherKind, other) {
    if (otherKind === 'urchin') return 'rival';
    if (FOOD_KINDS[otherKind]) return other && creature.edible(other) ? 'prey' : 'neutral';
    return undefined;
  },
  // Cool water of full sea strength (care guides give 10 to 22 C, the wild 10 to 15).
  water: { temperature: [7, 20], salinity: [31, 37] },
  traits: [
    urchinTrait('size', 'Looks', 'Size', 0.75, 1.85, 1, 0.22, 'source', 'small', 'large',
      { from: 'size', show: (value) => `shell ${(value * 5.4).toFixed(1)} cm` }),
    urchinTrait('spines', 'Looks', 'Spine length', 0.7, 1.15, 1, 0.14, 'seen', 'short-spined', 'long-spined', { from: 'size' }),
    urchinTrait('shade', 'Looks', 'Colour: bluer to redder', -0.05, 0.06, 0, 0.045, 'guess', 'blue-violet', 'reddish',
      { step: 0.005, show: (value) => (value < -0.008 ? 'bluer' : value > 0.008 ? 'redder' : 'usual') }),
    urchinTrait('light', 'Looks', 'Colour: dark to pale', -0.2, 0.35, 0, 0.18, 'seen', 'dark purple', 'pale',
      { from: 'colour', show: (value) => `${value > 0 ? '+' : ''}${Math.round(value * 100)}%` }),
    urchinTrait('activity', 'Nature', 'Restlessness', 0.2, 1, 0.55, 0.28, 'guess', 'hardly moves', 'restless'),
    urchinTrait('boldness', 'Nature', 'Boldness', 0.05, 1, 0.55, 0.35, 'guess', 'slow to relax', 'soon at ease'),
    urchinTrait('homing', 'Nature', 'Holding to its hollow', 0.05, 1, 0.65, 0.3, 'guess', 'a wanderer', 'a stay-at-home'),
    urchinTrait('pushiness', 'Nature', 'Pushiness', 0.1, 1, 0.5, 0.3, 'guess', 'gives way', 'pushy'),
    urchinTrait('covering', 'Habits', 'Covering itself', 0, 1, 0.3, 0.45, 'guess', 'rarely covers itself', 'fond of covering itself'),
    urchinTrait('appetite', 'Habits', 'Appetite', 0.7, 1.45, 1, 0.3, 'guess', 'eats little', 'hungry'),
    urchinTrait('pace', 'Habits', 'Walking speed', 0.75, 1.25, 1, 0.18, 'guess', 'slow even for an urchin', 'brisk for an urchin'),
    urchinTrait('righting', 'Habits', 'Righting itself', 0.7, 1.45, 1, 0.3, 'guess', 'slow to turn over', 'quick to turn over'),
  ],
  sources: {
    size: 'Shell usually about 5 cm across, up to 10 cm; spines usually shorter than half the shell width: marine.ucsc.edu and animaldiversity.org, Strongylocentrotus purpuratus (read as search summaries).',
    colour: 'Young purple urchins are paler than grown ones: marine.ucsc.edu. How far grown ones differ is Claude’s guess.',
  },
});

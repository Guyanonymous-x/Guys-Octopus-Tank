// The bigfin reef squid as one of the tank's animals: its sliders, where their
// ranges come from, and how the app is to treat it (src\creatures\README.md).
const SQUID_SOURCES = {
  size: 'Grown bigfin reef squid mostly have a mantle of 8 to 20 cm, the largest about 33 to 40 cm: Wikipedia, "Bigfin reef squid"; Australian Museum; FAO species guide.',
  lead: 'In a school of this squid some lead at the front and others follow: Keio University study of schooling in the oval squid.',
  learn: 'Larger bigfin reef squid can learn to take dead food: culture handbook (Springer).',
  sex: 'Males and females behave differently: males guard and contest, a female shows a dark pattern for "no" (Frontiers in Ecology and Evolution, 2017).',
};

const SQUID_FOODS = ['any', 'fish', 'shrimp', 'crab'];
const squidPercentWords = (usual, low, high) => (value) => (value < usual - 0.001 ? low : value > usual + 0.001 ? high : 'usual');

const SQUID_TRAITS = [
  { key: 'size', group: 'Looks', label: 'Size', min: 0.65, max: 1.35, step: 0.01, usual: 1, spread: 0.14, basis: 'source', from: 'size', show: (value) => `mantle ${Math.round(value * SQUID_MANTLE * 10)} cm`, low: 'small', high: 'large' },
  { key: 'sex', group: 'Looks', label: 'Sex', choices: ['female', 'male'], usual: 'female', basis: 'source', from: 'sex', words: (value) => value },
  { key: 'girth', group: 'Looks', label: 'Body width', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.08, basis: 'guess', low: 'slim', high: 'stout' },
  { key: 'finWidth', group: 'Looks', label: 'Fin width', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.09, basis: 'guess', low: 'narrow-finned', high: 'broad-finned' },
  { key: 'armLength', group: 'Looks', label: 'Arm length', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.08, basis: 'guess', low: 'short-armed', high: 'long-armed' },
  { key: 'eyes', group: 'Looks', label: 'Eye size', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.07, basis: 'guess', low: 'small eyes', high: 'big eyes' },
  { key: 'spots', group: 'Looks', label: 'Colour spots', min: 0.4, max: 1.5, step: 0.05, usual: 1, spread: 0.35, basis: 'guess', low: 'clear-skinned', high: 'speckled' },
  { key: 'shine', group: 'Looks', label: 'Glinting flecks', min: 0.3, max: 1.6, step: 0.05, usual: 1, spread: 0.4, basis: 'guess', low: 'dull', high: 'glittering' },
  { key: 'tint', group: 'Looks', label: 'Spot colour: browner to purpler', min: -1, max: 1, step: 0.05, usual: 0, spread: 0.6, basis: 'guess', show: squidPercentWords(0, 'browner', 'purpler'), low: 'brown-spotted', high: 'purple-spotted' },

  { key: 'boldness', group: 'Nature', label: 'Boldness', min: 0.05, max: 1, step: 0.01, usual: 0.5, spread: 0.35, basis: 'guess', low: 'jumpy', high: 'bold' },
  { key: 'leader', group: 'Nature', label: 'Follows or leads', min: 0.05, max: 1, step: 0.01, usual: 0.5, spread: 0.4, basis: 'seen', from: 'lead', low: 'a follower', high: 'a leader' },
  { key: 'curiosity', group: 'Nature', label: 'Curiosity', min: 0.05, max: 1, step: 0.01, usual: 0.5, spread: 0.35, basis: 'guess', low: 'takes no notice', high: 'curious' },

  { key: 'hunting', group: 'Skills', label: 'Hunting aim', min: 0.7, max: 1.6, step: 0.01, usual: 1, spread: 0.25, basis: 'guess', low: 'clumsy hunter', high: 'sharp hunter' },
  { key: 'jet', group: 'Skills', label: 'Jet power', min: 0.8, max: 1.25, step: 0.01, usual: 1, spread: 0.14, basis: 'guess', low: 'weak jet', high: 'strong jet' },
  { key: 'ink', group: 'Skills', label: 'Ink blobs before it runs out', min: 1, max: 4, step: 1, usual: 3, spread: 1, basis: 'guess', show: (value) => `${value}`, low: 'little ink', high: 'plenty of ink' },
  { key: 'learning', group: 'Skills', label: 'Learning the lamp', min: 0.15, max: 0.5, step: 0.01, usual: 0.3, spread: 0.12, basis: 'seen', from: 'learn', show: (value) => `${Math.round(value * 100)}% a meal`, low: 'slow to learn', high: 'quick to learn' },

  { key: 'appetite', group: 'Habits', label: 'Appetite', min: 0.7, max: 1.45, step: 0.01, usual: 1, spread: 0.3, basis: 'guess', low: 'picky eater', high: 'greedy' },
  { key: 'food', group: 'Habits', label: 'Favourite food', choices: SQUID_FOODS, usual: 'any', basis: 'guess', words: (value) => (value === 'any' ? 'no favourite' : `fond of ${value}`) },
];

const squidKind = registerCreature({
  kind: 'squid',
  name: 'Bigfin reef squid',
  plural: 'bigfin reef squid',
  order: 20,
  group: 6,
  groupWord: 'school',
  variants: [{ id: 'squid', name: 'Bigfin reef squid', latin: 'Sepioteuthis lessoniana' }],
  create: (cast, record, at) => new SquidCreature(cast, record, at),
  orders: [
    { id: 'roam', label: 'School freely', title: 'By day the school hangs and hovers; toward dusk it moves about and hunts' },
    { id: 'hover', label: 'Hover', title: 'The school hangs in one place, all facing one way' },
    { id: 'cruise', label: 'Cruise', title: 'The school swims about the tank together' },
    { id: 'surface', label: 'Go up high', title: 'Reef squid are often seen just under the surface' },
    { id: 'low', label: 'Come down low' },
    { id: 'hunt', label: 'Hunt', title: 'Go after any fish or shrimp in the tank' },
    { id: 'bunch', label: 'Close up', title: 'The school swims close together' },
    { id: 'display', label: 'Show off', title: 'The males signal to the females: needs one of each' },
  ],
  regards: { fish: 'prey', shrimp: 'prey', crab: 'prey', food: 'neutral', octopus: 'threat', cuttlefish: 'neutral', mantis: 'neutral', urchin: 'neutral' },
  // A cuttlefish heavy enough to take it is one to keep clear of. Starving, it
  // takes a squid or a mantis shrimp under half its own weight (34_fights.js).
  regard: (creature, otherKind, other) => {
    if (!other) return undefined;
    if (otherKind === 'cuttlefish') return muchSmaller(creature, other) ? 'threat' : 'neutral';
    if ((otherKind === 'squid' || otherKind === 'mantis') && creature.hunger > SQUID_STARVED && muchSmaller(other, creature)) return 'prey';
    return undefined;
  },
  seenBy: { octopus: 'prey', mantis: 'threat' },
  water: { temperature: [22, 29], salinity: [30, 37] },
  traits: SQUID_TRAITS,
  sources: SQUID_SOURCES,
});

// A change of looks needs a new squid drawn; the rest changes under its skin.
squidKind.records.change = (creature, trait) => {
  if (trait.group === 'Looks') return true;
  creature.readTraits();
  creature.ink = Math.min(creature.ink, creature.traits.ink);
  return false;
};
squidKind.records.learnt = (creature) => `Learnt so far: the lamp ${Math.round(creature.memory.lamp * 100)}%`
  + ` · that still food is food ${Math.round(creature.memory.deadFood * 100)}%`;

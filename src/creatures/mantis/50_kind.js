// What the app is told about the mantis shrimp: its sliders, orders, who is prey
// and who is not, and the water it can live in.

const MANTIS_COLOUR_WORDS = { green: 'bright green', olive: 'olive brown', teal: 'deep teal' };

const MANTIS_TRAITS = [
  { key: 'size', group: 'Looks', label: 'Body length', min: 0.8, max: 1.8, step: 0.05, usual: 1.3, spread: 0.22, basis: 'source', from: 'adw',
    low: 'small', high: 'large', show: (value) => `${Math.round(value * 10)} cm` },
  { key: 'colour', group: 'Looks', label: 'Colour', choices: ['green', 'olive', 'teal'], usual: 'green', basis: 'guess',
    words: (value) => MANTIS_COLOUR_WORDS[value] ?? value },
  { key: 'spots', group: 'Looks', label: 'Spots on its shield', min: 0.5, max: 1.4, step: 0.05, usual: 1, spread: 0.25, basis: 'guess',
    low: 'few spots', high: 'thickly spotted' },
  { key: 'force', group: 'Strike', label: 'Force of a blow', min: 400, max: 1500, step: 10, usual: 900, spread: 240, basis: 'source', from: 'patek',
    low: 'a light hitter', high: 'a hard hitter', show: (value) => `${value} N` },
  { key: 'boldness', group: 'Temperament', label: 'Boldness', min: 0.1, max: 1, step: 0.01, usual: 0.6, spread: 0.26, basis: 'guess', low: 'shy', high: 'bold' },
  { key: 'roaming', group: 'Temperament', label: 'How often it goes out', min: 0.5, max: 1.8, step: 0.05, usual: 1, spread: 0.35, basis: 'guess',
    low: 'a stay-at-home', high: 'a wanderer' },
  { key: 'appetite', group: 'Temperament', label: 'Appetite', min: 0.5, max: 1.6, step: 0.05, usual: 1, spread: 0.25, basis: 'guess',
    low: 'a light eater', high: 'greedy' },
  { key: 'rubble', group: 'Burrow', label: 'Rubble round its door', min: 5, max: 18, step: 1, usual: 11, spread: 4, basis: 'guess',
    low: 'a bare doorway', high: 'a heap of rubble', show: (value) => `${value} stones` },
];

registerCreature({
  kind: 'mantis',
  name: 'Mantis shrimp',
  plural: 'mantis shrimps',
  order: 4,
  variants: [{ id: 'peacock', name: 'Peacock mantis shrimp', latin: 'Odontodactylus scyllarus' }],
  create: (cast, record, at) => new MantisCreature(cast, record, at),
  orders: [
    { id: 'roam', label: 'Roam freely' },
    { id: 'watch', label: 'Watch from the door', title: 'It stays in its burrow and only takes what comes near' },
    { id: 'forage', label: 'Go foraging', title: 'Out on trips, one after another' },
    { id: 'dig', label: 'Dig a new burrow', title: 'It leaves this one and builds by a rock again' },
    { id: 'hide', label: 'Hide', title: 'Down in its burrow' },
    { id: 'sleep', label: 'Plug the door', title: 'As at night: rubble over the door' },
  ],
  // Crab first (its favourite), shrimp, fish, clam, and snails when there are any.
  // Urchins and starfish it leaves alone.
  regards: {
    crab: 'prey', shrimp: 'prey', fish: 'prey', clam: 'prey', snail: 'prey', starfish: 'neutral', urchin: 'neutral',
    octopus: 'threat', cuttlefish: 'threat', squid: 'neutral', mantis: 'rival',
  },
  // Octopuses take mantis shrimps at times; cuttlefish are listed as their hunters.
  seenBy: { octopus: 'prey', cuttlefish: 'prey' },
  // A warm sea only (22 to 28 degrees; brackish water is taken to be no good).
  water: { temperature: [22, 28], salinity: [32, 37] },
  traits: MANTIS_TRAITS,
  sources: {
    adw: 'Body 3 to 18 cm: Animal Diversity Web and Wikipedia, Odontodactylus scyllarus (read as search summaries only). The range here is of adults.',
    patek: 'The club itself strikes with 400 to 1,500 newtons: Patek and Caldwell, 2005 (read as search summaries only).',
  },
});

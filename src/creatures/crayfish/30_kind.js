// What the app is told about crayfish: three kinds, their sliders and orders, what
// they eat and fear, and the fresh water each can live in (V2_FACTS_NEW.md, 1d).

const CRAY_KINDS = {
  signal: { name: 'Signal crayfish', latin: 'Pacifastacus leniusculus', length: [1.1, 1.6, 1.3], basis: 'guess', water: [8, 20] },
  red_swamp: { name: 'Red swamp crayfish', latin: 'Procambarus clarkii', length: [0.8, 1.2, 1], basis: 'guess', water: [18, 28] },
  alleni: { name: 'Blue Everglades crayfish', latin: 'Procambarus alleni', length: [0.8, 1.8, 1.2], basis: 'source', water: [18, 24] },
};

const crayTraits = (variant) => {
  const { length: [min, max, usual], basis } = CRAY_KINDS[variant] ?? CRAY_KINDS.signal;
  return [
    { key: 'size', group: 'Looks', label: 'Body length', min, max, step: 0.05, usual, spread: 0.15, basis,
      ...(basis === 'source' ? { from: 'alleni' } : {}), low: 'small', high: 'large', show: (value) => `${Math.round(value * 10)} cm` },
    { key: 'boldness', group: 'Temperament', label: 'Boldness', min: 0.1, max: 1, step: 0.01, usual: 0.55, spread: 0.3, basis: 'guess', low: 'shy', high: 'bold' },
    { key: 'appetite', group: 'Temperament', label: 'Appetite', min: 0.5, max: 1.6, step: 0.05, usual: 1, spread: 0.25, basis: 'guess',
      low: 'a light eater', high: 'greedy' },
    { key: 'digging', group: 'Temperament', label: 'Digging and tugging', min: 0.2, max: 2, step: 0.05, usual: 1, spread: 0.4, basis: 'guess',
      low: 'leaves things alone', high: 'forever digging' },
    { key: 'claws', group: 'Looks', label: 'Claw length', min: 0.85, max: 1.15, step: 0.01, usual: 1, spread: 0.08, basis: 'guess',
      low: 'short', high: 'long' },
  ];
};

registerCreature({
  kind: 'crayfish',
  name: 'Crayfish',
  plural: 'crayfish',
  order: 7,
  variants: Object.entries(CRAY_KINDS).map(([id, { name, latin }]) => ({ id, name, latin })),
  create: (cast, record, at) => new CrayfishCreature(cast, record, at),
  orders: [
    { id: 'roam', label: 'Roam freely' },
    { id: 'forage', label: 'Go looking for food', title: 'Out and about instead of sitting in its hide' },
    { id: 'hide', label: 'Hide', title: 'Back to its hide, and stay there' },
    { id: 'dig', label: 'Dig', title: 'Rake out the sand at its hide' },
  ],
  // Anything it can catch or find dead; the sea animals it would never meet.
  regards: {
    food: 'prey', starfish: 'neutral', urchin: 'neutral',
    octopus: 'threat', cuttlefish: 'threat', squid: 'neutral', mantis: 'rival', crayfish: 'rival',
  },
  seenBy: { octopus: 'prey' },
  water: (creature) => ({ temperature: CRAY_KINDS[creature.record.variant]?.water ?? [8, 24], salinity: [0, 5] }),
  traits: crayTraits,
  sources: {
    alleni: 'Body 8 to 18 cm: aquariadise.com, blue crayfish (read as search summaries only).',
  },
});

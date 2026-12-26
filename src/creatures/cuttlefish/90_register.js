// What the app is told about the common cuttlefish.

registerCreature({
  kind: 'cuttlefish',
  name: 'Common cuttlefish',
  plural: 'cuttlefish',
  order: 2,
  variants: [{ id: 'common', name: 'Common cuttlefish', latin: 'Sepia officinalis' }],
  create: (cast, record, at) => new CuttlefishCreature(cast, record, at),
  orders: [
    { id: 'roam', label: 'Roam freely', title: 'By day it rests in the sand; at dusk it rises and hunts' },
    { id: 'hover', label: 'Hover', title: 'It hangs in the water on its rippling fins' },
    { id: 'swim', label: 'Swim about' },
    { id: 'rest', label: 'Rest on the sand' },
    { id: 'blend', label: 'Blend in', title: 'It settles by the nearest thing and takes on its look' },
    { id: 'bury', label: 'Bury itself', title: 'It buries in open sand and watches from there' },
    { id: 'sleep', label: 'Sleep', title: 'It buries, shuts its eyes and sleeps, with quiet and active stages' },
  ],
  regards: { crab: 'prey', shrimp: 'prey', fish: 'prey', food: 'neutral', urchin: 'neutral' },
  seenBy: { octopus: 'prey' },
  regard: cuttleRegard,
  water: CUTTLE_HEAT,
  traits: CUTTLE_TRAITS,
  sources: CUTTLE_SOURCES,
});

// The common cuttlefish, Sepia officinalis: its sizes, its speeds, the sliders
// of an individual and the words that say why it does things. Figures come from
// V2_RESEARCH.md (section 1 and the fights); what that file marks as a guess, or
// does not give, is this app's own choice and says "In this app".
// Lengths are in tank units (1 unit is about 10 cm) for a textbook one, size 1.

// Mantle 24 cm, about twice as long as wide, flattened; head a little narrower.
const CUTTLE_SHAPE = {
  rear: -1.5, front: 0.9,          // the mantle runs along z from its tip to its collar
  halfWidth: 0.6, top: 0.44, bottom: 0.25,
  finWidth: 0.22,
  headFrom: 0.62, headTo: 1.46,
  eye: 0.2,
  mouth: 1.44,
  arms: [0.82, 0.9, 0.95, 1.14],   // the four pairs, back to belly: a third to half of the mantle
  armRadius: 0.11,
  tentacleReach: 2.6,              // beyond the pockets: about one mantle length
};

// Speeds in tank units a second at 100% on the speed slider.
const CUTTLE_SPEED = { drift: 0.18, cruise: 0.9, creep: 0.5, hurry: 1.8, pounce: 4.2, jet: 6.5 };

// Seconds. Meals and sleep are sped up: real ones take minutes and half hours.
const CUTTLE_TIME = {
  lookLeast: 2.5, lookMost: 9,     // real looking and lining up: a few seconds to about 32
  flick: 0.12, strikeOut: 0.1, strikeBack: 0.45,
  eat: { shrimp: 10, fish: 11, crab: 20 },
  bury: 8,                         // real: 5 to 10
  sleepQuiet: 28, sleepActive: 5,  // real: about 34 minutes quiet, 2.4 minutes active
  giveUp: 30,
};

const CUTTLE_HUNGER_SECONDS = 420; // from full to very hungry
const CUTTLE_HEAT = { temperature: [14, 26], salinity: [28, 39] }; // brackish and cold harm it

const CUTTLE_TRAITS = [
  { key: 'size', group: 'Looks', label: 'Size', min: 0.75, max: 1.6, step: 0.01, usual: 1, spread: 0.22, basis: 'source', from: 'size', show: (value) => `mantle ${Math.round(value * 24)} cm`, low: 'small', high: 'large' },
  { key: 'sex', group: 'Looks', label: 'Sex', choices: ['female', 'male'], usual: 'female', basis: 'source', from: 'sex', words: (value) => value },
  { key: 'finWidth', group: 'Looks', label: 'Fin width', min: 0.8, max: 1.25, step: 0.01, usual: 1, spread: 0.15, basis: 'guess', low: 'narrow-finned', high: 'broad-finned' },
  { key: 'armLength', group: 'Looks', label: 'Arm length', min: 0.82, max: 1.2, step: 0.01, usual: 1, spread: 0.12, basis: 'guess', low: 'short-armed', high: 'long-armed' },
  { key: 'bumps', group: 'Looks', label: 'Skin bumps', min: 0.5, max: 1.6, step: 0.05, usual: 1, spread: 0.4, basis: 'guess', low: 'smooth-skinned', high: 'knobbly' },
  { key: 'shade', group: 'Looks', label: 'Colour: greyer to browner', min: -0.12, max: 0.12, step: 0.01, usual: 0, spread: 0.09, basis: 'guess', show: (value) => (value < -0.02 ? 'greyer' : value > 0.02 ? 'browner' : 'usual'), low: 'greyish', high: 'brownish' },

  { key: 'boldness', group: 'Nature', label: 'Boldness', min: 0.05, max: 1, step: 0.01, usual: 0.5, spread: 0.35, basis: 'guess', low: 'shy', high: 'bold' },
  { key: 'activity', group: 'Nature', label: 'Restlessness', min: 0.05, max: 1, step: 0.01, usual: 0.5, spread: 0.3, basis: 'guess', low: 'calm', high: 'restless' },
  { key: 'curiosity', group: 'Nature', label: 'Curiosity', min: 0.05, max: 1, step: 0.01, usual: 0.6, spread: 0.3, basis: 'guess', low: 'wary of new things', high: 'curious' },
  { key: 'patience', group: 'Nature', label: 'Waiting for a better meal', min: 50, max: 130, step: 1, usual: 90, spread: 30, basis: 'source', from: 'wait', show: (value) => `${value} seconds`, low: 'impatient', high: 'patient' },

  { key: 'hunting', group: 'Skills', label: 'Strike aim', min: 0.75, max: 1.25, step: 0.01, usual: 1, spread: 0.18, basis: 'guess', low: 'clumsy hunter', high: 'sharp hunter' },
  { key: 'camouflage', group: 'Skills', label: 'Camouflage', min: 0.6, max: 1, step: 0.01, usual: 0.9, spread: 0.12, basis: 'guess', low: 'easy to spot', high: 'master of disguise' },
  { key: 'learning', group: 'Skills', label: 'Learning the lamp', min: 0.18, max: 0.5, step: 0.01, usual: 0.34, spread: 0.13, basis: 'guess', show: (value) => `${Math.round(value * 100)}% a meal`, low: 'slow to learn', high: 'quick to learn' },
  { key: 'ink', group: 'Skills', label: 'Ink releases before it runs out', min: 2, max: 5, step: 1, usual: 3, spread: 1, basis: 'guess', show: (value) => `${value}`, low: 'little ink', high: 'plenty of ink' },

  { key: 'food', group: 'Habits', label: 'Favourite food', choices: ['shrimp', 'crab', 'fish'], usual: 'shrimp', basis: 'source', from: 'wait', words: (value) => FOOD_KINDS[value]?.name ?? value },
  { key: 'appetite', group: 'Habits', label: 'Appetite', min: 0.7, max: 1.45, step: 0.01, usual: 1, spread: 0.3, basis: 'guess', low: 'picky eater', high: 'greedy' },
];

const CUTTLE_SOURCES = {
  size: 'Common cuttlefish reach a mantle (body) of about 45 to 49 cm: Wikipedia, "Common cuttlefish"; Animal Diversity Web. This app shows 18 to 38 cm.',
  sex: 'The bold zebra stripes are shown mostly by mature males facing a rival: study in the journal Behaviour, 2004.',
  wait: 'Cuttlefish waited 50 to 130 seconds for a preferred live shrimp instead of taking a poorer snack: study, 2021.',
};

// Lines that start "Real cuttlefish" come from published work (V2_RESEARCH.md).
const CUTTLE_WHY = {
  arrive: 'In this app a new one looks about before it settles.',
  hover: 'Real cuttlefish ripple the fin along each side to hang still and steer; the two sides can run opposite ways.',
  cruise: 'Real cuttlefish use their fins more than squid do, and save the funnel jet for bursts.',
  dayRest: 'Real cuttlefish lie still on the bottom or partly buried by day, and come up at night.',
  settle: 'It looks for open sand: it cannot dig into rock.',
  bury: 'Real cuttlefish puff water from the funnel to throw sand up, then rake it over their backs with their arms.',
  buried: 'Buried, only the eyes and part of the back show, so hunters pass it by.',
  quiet: 'Real cuttlefish sleep: a quiet stage of about half an hour (sped up here).',
  active: 'Real cuttlefish have an active sleep stage of about 2 minutes: colours flash, the skin changes, eyes move and arms twitch.',
  rise: 'Real cuttlefish rise at dusk; it shakes the sand off.',
  rest: 'In this app it rests on the bottom with its eyes open.',
  blend: 'Real cuttlefish take an even, mottled or bold-block "disruptive" pattern to suit what they are over, and raise skin bumps.',
  look: 'Real cuttlefish look and line up for a few seconds to half a minute before they strike.',
  creep: 'Real cuttlefish send dark bands rolling over the body while hunting (the "passing cloud").',
  flick: 'A real cuttlefish flicks its colour about a tenth of a second before it strikes.',
  strike: 'Real cuttlefish shoot two hidden tentacles at shrimp and fish; the suckered clubs seize the prey.',
  missed: 'The prey dodged. In this app it tries up to three times.',
  gaveUp: 'In this app it leaves a piece alone for a while after three misses.',
  behind: 'Real cuttlefish take crabs with their arms, often from behind, out of reach of the claws.',
  pounce: 'Real cuttlefish jump on a crab with their arms spread.',
  eatArms: 'Real cuttlefish pass the catch to their 8 arms; the beak in the middle of them bites it. In this app meals are sped up.',
  eatCrab: 'Real cuttlefish bite through a crab\'s shell with their beak; empty legs and shell are left.',
  dead: 'Real cuttlefish want moving prey; they take thawed shrimp once used to it.',
  wait: 'Real cuttlefish will wait for a preferred live shrimp rather than take a poorer snack now.',
  alarm: 'It freezes and takes on the look of the bottom: not being seen is the first defence.',
  eyespot: 'Real cuttlefish flatten, go pale and show two dark eye spots to hunters that hunt by sight.',
  flee: 'Real cuttlefish leave a slimy blob of brown ink that holds its shape as a decoy, turn pale and jet away.',
  cloudInk: 'Real cuttlefish pour out a cloud of brown ink to hide in.',
  hide: 'In this app it buries and keeps still until the danger has gone.',
  face: 'Real male cuttlefish show themselves face on first, then side on with zebra stripes and a flattened "shovel" arm.',
  zebra: 'Real male cuttlefish usually settle it with stripes alone; they grapple only if evenly matched.',
  grapple: 'Real males push, grapple and at worst bite and ink.',
  beaten: 'The loser goes pale and jets away.',
  hunted: 'Real cuttlefish take smaller animals with their arms; big ones eat small cuttlefish when food is short.',
  tap: 'A knock on the glass startles it. In this app it grows used to it.',
  lamp: 'In this app it has learnt that food follows the lamp.',
  pointed: 'In this app it goes where you point.',
  greet: 'No play is known in cuttlefish; it comes to look at you instead.',
  inspect: 'Real young cuttlefish reared with things around them learnt sooner; in this app it looks a new thing over.',
  ill: 'Real cuttlefish need cool to mild sea water near full salt; in the wrong water they sicken and stop eating.',
  watch: 'Its eyes, with W-shaped pupils in bright light and round ones in the dark, follow what moves.',
};

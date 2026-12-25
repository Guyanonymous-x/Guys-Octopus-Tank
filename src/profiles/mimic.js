// Mimic octopus, Thaumoctopus mimicus. From published accounts: about 60 cm long,
// pale brown, able to go boldly brown-and-white striped, out on open sand by day,
// and seen copying flatfish most often, also lionfish and sea snakes.
// How it moves and what it likes otherwise are Claude's guess.
registerProfile({
  extends: 'common',
  id: 'mimic',
  name: 'Mimic octopus',
  latin: 'Thaumoctopus mimicus',

  body: {
    scale: 0.72,
    mantleLength: 2.1,
    mantleWidth: 0.7,
    headRadius: 0.62,
    eyeRadius: 0.22,
    papillae: 0.05,
    horns: 0.55,
  },

  arms: { length: 9.4, baseRadius: 0.3, taper: 1, webDepth: 0.17, suckerSize: 0.45 },

  look: {
    pattern: 'striped',
    patternScale: 1.5,
    patternStrength: 0.95,
    skin: '#c9a47e',
    dark: '#4a2c1e',
    light: '#f3e6d2',
    belly: '#f6ecdd',
    iris: '#d9c27a',
    outline: '#2a1a10',
  },

  motion: { pace: 1.65, stiffness: 0.9, rideHeight: 1 },

  temperament: { boldness: 0.75, activity: 0.75 },
  daily: { day: 1.7, dusk: 1, night: 0.25, dawn: 1.2 },
  skin: { camouflage: 0.8 },

  behaviours: { mimic: 3, explore: 4.5, squeeze: 0.2, climb: 0.15, puzzle: 1 },

  ranges: {
    size: { basis: 'guess', from: null, show: (value) => `about ${Math.round(value * 60)} cm long` },
    lostArm: { basis: 'guess', from: null },
    curiosity: { basis: 'guess', from: null },
    boldness: { basis: 'guess', from: null, usual: 0.75 },
    activity: { usual: 0.75 },
    solving: { basis: 'guess', from: null },
    learning: { basis: 'guess', from: null },
    busy: { basis: 'source', from: null, usual: 'day' },
    side: { basis: 'guess', from: null },
    pattern: { usual: 0.95 },
    spots: { usual: 1.5 },
  },
});

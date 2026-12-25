// Giant Pacific octopus, Enteroctopus dofleini. From published accounts: reddish
// brown, up to about 280 suckers an arm, adults usually up to about 4.3 m across
// the arms. An adult would not fit this tank, so it is shown much smaller.
// How it moves and what it likes are Claude's guess.
registerProfile({
  extends: 'common',
  id: 'giantpacific',
  name: 'Giant Pacific octopus',
  latin: 'Enteroctopus dofleini',

  body: {
    scale: 1.32,
    mantleLength: 2.6,
    mantleWidth: 1.14,
    headRadius: 0.92,
    papillae: 0.13,
    horns: 0.2,
  },

  arms: { baseRadius: 0.5, suckersPerRow: 40, suckerSize: 0.55, webDepth: 0.3 },

  look: {
    patternScale: 2.5,
    patternStrength: 0.6,
    skin: '#b4452e',
    dark: '#6f2318',
    light: '#e59a78',
    belly: '#efc3ae',
    iris: '#d8a93e',
  },

  motion: { pace: 1.2, crawlSpeed: 0.9, breathsPerSecond: 0.35, jetPeriod: 2.6 },

  behaviours: { rest: 2.4, puzzle: 2, climb: 0.5, squeeze: 0.2 },

  // The editor's ranges. Only the common octopus has published ones here.
  ranges: {
    size: { basis: 'guess', from: null, show: (value) => `${Math.round(value * 3.4)} m across the arms, shown far smaller` },
    lostArm: { basis: 'guess', from: null },
    curiosity: { basis: 'guess', from: null },
    boldness: { basis: 'guess', from: null },
    solving: { basis: 'guess', from: null },
    learning: { basis: 'guess', from: null },
    busy: { basis: 'guess', from: null },
    side: { basis: 'guess', from: null },
    pattern: { usual: 0.6 },
    spots: { usual: 2.5 },
  },
});

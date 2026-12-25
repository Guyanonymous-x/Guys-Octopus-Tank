// Common octopus, Octopus vulgaris. Lengths are in tank units (1 unit is about 10 cm).
registerProfile({
  id: 'common',
  name: 'Common octopus',
  latin: 'Octopus vulgaris',

  body: {
    scale: 1,
    mantleLength: 2.45,
    mantleWidth: 0.98,
    headRadius: 0.82,
    eyeRadius: 0.25,
    papillae: 0.09,          // how far the skin bumps stand up
    horns: 0.3,              // the small points above the eyes
  },

  arms: {
    count: 8,
    length: 8.4,
    pairScale: [0.95, 1.06, 1.04, 0.96], // front pair to back pair
    baseRadius: 0.42,
    tipRadius: 0.028,
    taper: 1.05,
    segments: 30,
    webDepth: 0.25,          // how far down the arms the web reaches
    suckersPerRow: 30,
    suckerSize: 0.52,
  },

  look: {
    pattern: 'mottled',      // 'mottled', 'striped' or 'plain'
    patternScale: 2.0,
    patternStrength: 0.85,
    skin: '#b9583c',
    dark: '#74302a',
    light: '#e8ad84',
    belly: '#f1cdb6',
    sucker: '#fbe6d6',
    suckerRim: '#c9877a',
    iris: '#e9c24c',
    pupil: '#140e0b',
    outline: '#2c100d',
  },

  // Arm speed in each situation, as a share of the normal speed set by the slider.
  // Another kind of octopus lists only the ones where it differs.
  tempo: {
    rest: 0.65,
    explore: 0.8,
    crawl: 1,
    reach: 1,
    swim: 1.15,
    eager: 1.25,             // curious about something you pointed out
    // For food and fright, once they are in the tank:
    stalk: 0.4,              // creeping up on prey without scaring it
    strike: 2.4,             // grabbing live food
    toMouth: 0.7,            // handing food along the suckers
    startle: 2.2,
    carry: 0.7,
    cautious: 0.5,          // first touch of something new
    playing: 0.9,
    sleep: 0.2,             // small twitches
    escape: 2.6,
  },

  motion: {
    pace: 1.5,               // how quick this kind is when doing things normally
    stiffness: 1,            // how firmly the muscles hold a shape
    curl: 1,                 // how much the arm tips curl
    wave: 1,                 // how much the arms ripple
    waveSpeed: 0.7,
    armSpeed: 3.5,           // fastest a joint moves on its own, units per second
    sink: 0.6,               // how fast a relaxed arm settles
    rideHeight: 1.2,         // body height above the ground
    crawlSpeed: 1,
    jetStrength: 1,
    jetPeriod: 2.1,          // seconds between jet pulses
    reachSeconds: 2.2,
    turnRate: 0.9,
    breathsPerSecond: 0.45,
  },

  temperament: { curiosity: 0.8, boldness: 0.6, activity: 0.6 },

  // The widest thing (from its middle) it can lift off the sand and handle.
  carry: { maxRadius: 2.1 },

  // The den it walls with stones: how many stones, and how far round.
  den: { stones: 7, radius: 2.7 },
  // Ink: clouds it can squirt before it runs out, and seconds to make one more.
  ink: { clouds: 3, refillSeconds: 45 },
  // The feeding spot: what one meal there teaches it, what a false signal undoes (0 to 1).
  learning: { gain: 0.34, forget: 0.25 },
  // Asleep, it is still for this long between short busy bouts (sped up here).
  sleep: { quietSeconds: 30, activeSeconds: 9, napSeconds: 75 },
  // Colours it turns by mood, and how completely it can match its surroundings (0 to 1).
  skin: { flush: '#d9502a', pale: '#eaddd2', fright: '#5e1a12', ring: '#1c0d0a', cloud: 0.8, camouflage: 0.9 },

  // How much busier it is by time of day (1 = usual).
  daily: { day: 0.6, dusk: 1.7, night: 1.1, dawn: 1.2 },

  // How often it chooses each thing to do (see src/70_brain.js).
  behaviours: {
    rest: 2, watch: 1.2, explore: 4, swim: 1, play: 1.5, squeeze: 0.35, climb: 0.35,
    carry: 0.6, den: 0.7, puzzle: 1.6, await: 2, sleep: 0.35, hide: 0.25, blend: 0.45,
  },

  // How much one individual can differ from another.
  variation: { size: 0.12, armLength: 0.06, hue: 0.025, lightness: 0.08, temperament: 0.25 },
});

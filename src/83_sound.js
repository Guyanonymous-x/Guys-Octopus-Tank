// Water sounds, all made here by the browser (nothing is downloaded). It watches
// what happens in the tank and plays along. Browsers only allow sound after your
// first click or key press.
class TankSound {
  constructor() {
    this.context = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('octopusSound') === 'off'; } catch { /* no storage: sound starts on */ }
    this.seen = null;
    this.nextBubble = 0;
    this.played = {};        // how often each sound has played, for the tests
  }

  start() {
    if (this.context) { if (this.context.state === 'suspended' && !document.hidden) this.context.resume(); return; }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    this.context = new Context();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(this.context.destination);

    // Three seconds of hiss, used for the water and for every splash and scrape.
    const length = this.context.sampleRate * 3;
    this.noise = this.context.createBuffer(1, length, this.context.sampleRate);
    const samples = this.noise.getChannelData(0);
    let held = 0;
    for (let index = 0; index < length; index++) {
      held = held * 0.6 + (Math.random() * 2 - 1) * 0.4;
      samples[index] = held;
    }

    // The steady murmur of the water, swelling slowly.
    const water = this.context.createBufferSource();
    water.buffer = this.noise;
    water.loop = true;
    const low = this.context.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 340;
    const volume = this.context.createGain();
    volume.gain.value = 0.09;
    const swell = this.context.createOscillator();
    swell.frequency.value = 0.13;
    const depth = this.context.createGain();
    depth.gain.value = 130;
    swell.connect(depth).connect(low.frequency);
    water.connect(low).connect(volume).connect(this.master);
    water.start();
    swell.start();
  }

  mute(muted) {
    this.muted = muted;
    try { localStorage.setItem('octopusSound', muted ? 'off' : 'on'); } catch { /* not kept */ }
    if (this.context) this.master.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.05);
  }

  // A short sliding note.
  note(from, to, seconds, loud, delay = 0) {
    const at = this.context.currentTime + delay;
    const tone = this.context.createOscillator();
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.exponentialRampToValueAtTime(to, at + seconds);
    const volume = this.context.createGain();
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(loud, at + 0.008);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    tone.connect(volume).connect(this.master);
    tone.start(at);
    tone.stop(at + seconds + 0.02);
  }

  // A short burst of hiss through a filter: splashes, scrapes, cracks.
  hiss(type, from, to, seconds, loud, delay = 0) {
    const at = this.context.currentTime + delay;
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
    const volume = this.context.createGain();
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(loud, at + Math.min(0.03, seconds / 4));
    volume.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    source.connect(filter).connect(volume).connect(this.master);
    source.start(at, Math.random() * 2);
    source.stop(at + seconds + 0.02);
  }

  play(name) {
    if (!this.context || this.muted) return;
    if (name === 'knock') {                    // several animals hear the same tap
      if (this.context.currentTime - (this.knockedAt ?? -1) < 0.05) return;
      this.knockedAt = this.context.currentTime;
    }
    this.played[name] = (this.played[name] ?? 0) + 1;
    if (name === 'bubble') { const pitch = 380 + Math.random() * 500; this.note(pitch, pitch * 2.2, 0.06, 0.025); }
    else if (name === 'plop') { this.hiss('bandpass', 1400, 400, 0.22, 0.5); this.note(260, 620, 0.12, 0.12, 0.05); }
    else if (name === 'knock') { this.note(190, 90, 0.16, 0.45); this.hiss('lowpass', 900, 300, 0.07, 0.5); }
    else if (name === 'jet') this.hiss('bandpass', 500, 180, 0.45, 0.22);
    else if (name === 'ink') { this.hiss('lowpass', 1200, 150, 0.8, 0.6); this.note(150, 60, 0.3, 0.1); }
    else if (name === 'crunch') for (let bit = 0; bit < 4; bit++) this.hiss('highpass', 2400, 1200, 0.05, 0.28, bit * 0.11 + Math.random() * 0.04);
    else if (name === 'scrape') for (let bit = 0; bit < 3; bit++) this.hiss('bandpass', 1900, 2600, 0.18, 0.16, bit * 0.3);
    else if (name === 'chime') { this.note(880, 870, 0.5, 0.09); this.note(1320, 1310, 0.4, 0.05, 0.08); }
  }

  // Called each frame: compares the tank with how it was, and plays what changed.
  // `movers`: the animals' bodies (or one of them).
  listen(movers, things) {
    const animals = [movers].flat();
    const now = {
      food: things.food.length,
      stages: animals.map((animal) => animal.meal?.stage ?? ''),
      ink: things.ink.blobs.length,
      pulses: animals.map((animal) => animal.pulse ?? 0),
      lamp: things.feeding.signals,
      animals,
    };
    const was = this.seen;
    this.seen = now;
    if (!this.context || !was || was.animals.length !== animals.length || was.animals.some((animal, place) => animal !== animals[place])) return;
    if (now.food > was.food) this.play('plop');
    if (now.ink > was.ink) this.play('ink');
    if (now.pulses.some((pulse, place) => pulse > 0.6 && was.pulses[place] <= 0.6)) this.play('jet');
    if (now.lamp > was.lamp) this.play('chime');
    now.stages.forEach((stage, place) => {
      if (stage === was.stages[place]) return;
      if (stage === 'drill') this.play('scrape');
      else if (['bite', 'gape', 'eat', 'legs', 'discard'].includes(stage)) this.play('crunch');
    });
    if (this.context.currentTime >= this.nextBubble) {
      this.nextBubble = this.context.currentTime + 0.08 + Math.random() * 0.5;
      this.play('bubble');
    }
  }
}

const tankSound = new TankSound();
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => tankSound.start(), { capture: true });
document.addEventListener('visibilitychange', () => {
  if (!tankSound.context) return;
  if (document.hidden) tankSound.context.suspend();
  else tankSound.context.resume();
});

const muteButton = document.getElementById('mute');
const showMute = () => { muteButton.textContent = `Sound: ${tankSound.muted ? 'off' : 'on'}`; };
muteButton.addEventListener('click', () => { tankSound.mute(!tankSound.muted); showMute(); });
showMute();

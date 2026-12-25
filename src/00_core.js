// Small maths helpers shared by everything.
THREE.ColorManagement.enabled = false;

const TAU = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const lerp = (from, to, amount) => from + (to - from) * amount;
const smooth = (edge0, edge1, value) => {
  const amount = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return amount * amount * (3 - 2 * amount);
};
// Bell-shaped speed from 0 to 1, the way an octopus reach speeds up and slows down.
const minJerk = (amount) => {
  const part = clamp(amount, 0, 1);
  return part * part * part * (10 - 15 * part + 6 * part * part);
};
// How far to move toward a target this step, the same at any frame rate.
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function hashNumber(whole) {
  const raw = Math.sin(whole * 127.1 + 311.7) * 43758.5453;
  return raw - Math.floor(raw);
}

// Smooth wandering value between -1 and 1.
function noise1(position) {
  const cell = Math.floor(position);
  const part = position - cell;
  return lerp(hashNumber(cell), hashNumber(cell + 1), part * part * (3 - 2 * part)) * 2 - 1;
}

const AXIS_UP = new THREE.Vector3(0, 1, 0);

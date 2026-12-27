// Fresh water (V2_SNAILS_BREEDING_ALGAE.md, decisions 1 to 3): three more waters,
// which foods belong in which water, and the small tank life that lives in a
// fresh tank in place of the sea's. Loaded before the other foods (its name).

WATERS.fresh = { id: 'fresh', name: 'fresh water', temperature: 22, salinity: 0 };
WATERS.stream = { id: 'stream', name: 'cool fresh water', temperature: 14, salinity: 0 };
// The hot-spring lake shrimp from Sulawesi want 27 to 30 C.
WATERS.warm_fresh = { id: 'warm_fresh', name: 'warm fresh water', temperature: 28, salinity: 0 };

// Salt (parts per thousand) for foods whose own file says nothing about water.
const SALT_OF = { clam: [18, 38], crab: [6, 40], starfish: [8, 37], fish: [18, 38], snail: [18, 38], shrimp: [0, 40] };

// What this food's animal can stand, or null for any water.
World.prototype.foodRange = function (kind) {
  return FOOD_KINDS[kind]?.water ?? (SALT_OF[kind] ? { salinity: SALT_OF[kind] } : null);
};

// Can this food's animal live in the water now? Foods that are not animals can.
World.prototype.suitsFood = function (kind) {
  const water = this.water();
  const range = this.foodRange(kind);
  if (!range) return true;
  const within = (value, limits) => !limits || (value >= limits[0] && value <= limits[1]);
  return within(water.salinity, range.salinity) && within(water.temperature, range.temperature);
};

// Only the food buttons that suit the water are shown.
let shownFor = '';
function refreshFoodButtons(world) {
  const buttons = document.querySelectorAll('[data-food]');
  const key = `${world.water().id} ${buttons.length}`;
  if (key === shownFor) return;
  shownFor = key;
  for (const button of buttons) button.style.display = world.suitsFood(button.dataset.food) ? '' : 'none';
  for (const id of ['spotFood', 'boxFood']) {
    for (const option of document.getElementById(id)?.options ?? []) {
      option.hidden = option.disabled = !world.suitsFood(option.value);
    }
  }
}

// Who lives in a fresh tank: which kind and where it starts.
const FRESH_RESIDENTS = [
  ['ramshorn', -6, 6.5], ['ramshorn', 11, 7], ['nerite', -13, -1], ['trumpet_snail', 7.5, 2.5], ['mystery_snail', -2, 5],
  ['cherry_shrimp', -9, 3], ['cherry_shrimp', -8, 4.5], ['cherry_shrimp', 5, 6], ['cherry_shrimp', 9, -3], ['amano_shrimp', 2, -5],
];
const LIFE_LISTS = ['snails', 'stars', 'worms', 'shrimp'];
const shownThing = (one) => one.group;

// Swaps the sea's residents for the fresh tank's and back; each set waits, unseen.
TankLife.prototype.swapWater = function (fresh) {
  this.kept ??= {};
  const leaving = fresh ? 'sea' : 'fresh';
  const coming = fresh ? 'fresh' : 'sea';
  this.kept[leaving] = Object.fromEntries(LIFE_LISTS.map((list) => [list, this[list]]));
  for (const list of LIFE_LISTS) for (const one of this[list]) shownThing(one).visible = false;
  this.kept[coming] ??= {
    snails: FRESH_RESIDENTS.map(([kind, x, z]) => this.resident(things.scene, kind, x, z)), stars: [], worms: [], shrimp: [],
  };
  for (const list of LIFE_LISTS) {
    this[list] = this.kept[coming][list];
    for (const one of this[list]) shownThing(one).visible = true;
  }
  this.freshNow = fresh;
};

const seaUpdate = TankLife.prototype.update;
TankLife.prototype.update = function (dt, movers) {
  const fresh = this.world.water().salinity < 1;
  if (fresh !== (this.freshNow ?? false)) this.swapWater(fresh);
  refreshFoodButtons(this.world);
  seaUpdate.call(this, dt, movers);
};

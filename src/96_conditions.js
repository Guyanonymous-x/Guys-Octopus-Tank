// Tank conditions: an always-there line with the water's warmth and salt, and a
// card that says what every animal and plant needs and whether this water suits
// it. The app has no chemical levels (ammonia, nitrite, nitrate) yet.

document.head.append(make('style', { textContent: `
  #conditions { margin-top: 5px; font-size: 12.5px; font-weight: 600; }
  #conditions.wrong { border-color: #ff9f8a; color: #ffc4b6; }
  #conditionsCard { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(560px, 92vw); max-height: 82vh; overflow-y: auto; z-index: 5; }
  #conditionsCard h3 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #8fc6d1; margin: 12px 0 4px; }
  #conditionsCard .need { display: grid; grid-template-columns: 1fr 1.3fr; gap: 0 10px; padding: 3px 0; border-top: 1px solid #1f4a5c; font-size: 12.5px; }
  #conditionsCard .need b { font-weight: 600; }
  #conditionsCard .verdict { grid-column: 1 / -1; color: #9fe0a8; }
  #conditionsCard .need.wrong .verdict { color: #ff9f8a; }
  #addNeeds { color: #9fc4cc; font-size: 12px; margin-top: 4px; }
` }));

const conditionsLine = make('button', { id: 'conditions', type: 'button', title: 'See what each animal and plant needs' });
document.getElementById('waterNote').after(conditionsLine);
const conditionsCard = make('div', { id: 'conditionsCard', className: 'panel', hidden: true });
document.body.append(conditionsCard);
const addNeeds = make('div', { id: 'addNeeds' });
document.getElementById('addKind').closest('.addRow').after(addNeeds);

const conditionsName = (water) => `${water.name[0].toUpperCase()}${water.name.slice(1)}`;
const conditionsFigures = (water) => `${water.temperature} °C · salt ${water.salinity}`;

// What is wrong with `water` for a range, in words; '' when it suits.
function conditionsWrong(range, water) {
  const words = [];
  const [low, high] = range?.temperature ?? [-Infinity, Infinity];
  if (water.temperature < low) words.push('too cold');
  if (water.temperature > high) words.push('too warm');
  const [fresh, salty] = range?.salinity ?? [-Infinity, Infinity];
  if (water.salinity < fresh) words.push('not salty enough');
  if (water.salinity > salty) words.push('too salty');
  return words.join(', ');
}

// "10 to 26 °C · salt 32 to 39"; a side with no real limit is left as "any".
function conditionsNeeds(range) {
  const temperature = range?.temperature;
  const salt = range?.salinity;
  const warmth = temperature && !(temperature[0] < 0 && temperature[1] > 60) ? `${temperature[0]} to ${temperature[1]} °C` : 'any warmth';
  const saltiness = salt && !(salt[0] <= 0 && salt[1] > 60) ? `salt ${salt[0]} to ${salt[1]}` : 'any salt';
  return `${warmth} · ${saltiness}`;
}

// The kinds of one sort of creature, each with what it needs.
function conditionsKinds(def) {
  return def.variantList().map((variant) => ({
    name: def.variantList().length > 1 ? variant.name : def.name,
    range: typeof def.water === 'function' ? def.water({ record: { variant: variant.id, species: variant.id } }) : def.water,
  }));
}

// Everything that can live in the tank: three lists of { name, range }.
function conditionsAll() {
  const foods = foodKinds().filter((kind) => isFoodAnimal(kind) || kind === 'blackworm')
    .map((kind) => ({ name: FOOD_KINDS[kind].name, range: world.foodRange(kind) }));
  const plants = PLANTS.map((plant) => ({ name: plant.kind, range: { temperature: plant.temp ?? [-9, 99], salinity: plant.salt ?? SEA } }));
  return [['Animals', creatureKinds().flatMap(conditionsKinds)], ['Food animals', foods], ['Plants', plants]];
}

const conditionsMisfits = () => cast.members.filter((member) => member.waterTrouble()).length
  + things.food.filter((food) => food.alive && food.present && !world.suitsFood(food.kind)).length;

function fillConditionsCard() {
  const water = world.water();
  const rows = [
    make('button', { type: 'button', className: 'mini', textContent: '×', title: 'Close', ariaLabel: 'Close', onclick: () => { conditionsCard.hidden = true; } }),
    make('h1', { textContent: 'Tank conditions' }),
    make('div', { textContent: `Now: ${water.name}, ${water.temperature} °C, ${water.salinity} parts of salt in 1,000. Change it under Water.` }),
    make('div', { className: 'small', textContent: 'Chemical levels (ammonia, nitrite, nitrate) are not part of the tank yet.' }),
  ];
  for (const [heading, entries] of conditionsAll()) {
    rows.push(make('h3', { textContent: heading }));
    const sorted = entries.map((entry) => ({ ...entry, wrong: conditionsWrong(entry.range, water) }))
      .sort((first, second) => !!first.wrong - !!second.wrong || first.name.localeCompare(second.name));
    for (const entry of sorted) {
      const homes = Object.values(WATERS).filter((other) => !conditionsWrong(entry.range, other)).map((other) => other.name);
      const row = make('div', { className: entry.wrong ? 'need wrong' : 'need' });
      row.append(make('b', { textContent: `${entry.name[0].toUpperCase()}${entry.name.slice(1)}` }),
        make('span', { textContent: conditionsNeeds(entry.range) }),
        make('span', { className: 'verdict', textContent: entry.wrong
          ? `✗ ${entry.wrong}. Lives in: ${homes.join(', ') || 'none of these waters'}.` : '✓ suits this water' }));
      rows.push(row);
    }
  }
  conditionsCard.replaceChildren(...rows);
}

// The line under the add list: what the chosen kind needs.
function fillAddNeeds() {
  const water = world.water();
  const list = document.getElementById('addKind');
  for (const option of list.options) {
    const def = CREATURE_KINDS.get(option.value);
    if (!def) continue;
    const suits = conditionsKinds(def).some((kind) => !conditionsWrong(kind.range, water));
    const label = suits ? def.name : `✗ ${def.name}`;
    if (option.textContent !== label) option.textContent = label;
  }
  const def = CREATURE_KINDS.get(list.value);
  if (!def) { addNeeds.textContent = ''; return; }
  const kinds = conditionsKinds(def);
  const fit = kinds.filter((kind) => !conditionsWrong(kind.range, water));
  const same = kinds.every((kind) => conditionsNeeds(kind.range) === conditionsNeeds(kinds[0].range));
  let words;
  if (same) words = `Needs ${conditionsNeeds(kinds[0].range)}: ${fit.length ? '✓ suits this water' : `✗ ${conditionsWrong(kinds[0].range, water)}`}.`;
  else if (fit.length) words = `✓ This water suits: ${fit.map((kind) => kind.name).join(', ')}.`;
  else words = '✗ This water suits none of these. Tap the water line at the bottom to see what they need.';
  if (addNeeds.textContent !== words) addNeeds.textContent = words;
}

let conditionsShown = '';
function refreshConditions() {
  const water = world.water();
  const misfits = conditionsMisfits();
  const words = `${conditionsName(water)} · ${conditionsFigures(water)}${misfits ? ` · ${misfits} in the wrong water` : ''}`;
  if (conditionsLine.textContent !== words) conditionsLine.textContent = words;
  conditionsLine.classList.toggle('wrong', misfits > 0);
  if (!conditionsCard.hidden && conditionsShown !== water.id) fillConditionsCard();
  conditionsShown = water.id;
  fillAddNeeds();
}

conditionsLine.addEventListener('click', () => {
  conditionsCard.hidden = !conditionsCard.hidden;
  if (!conditionsCard.hidden) fillConditionsCard();
});
document.getElementById('addKind').addEventListener('change', fillAddNeeds);
document.getElementById('water').addEventListener('change', () => setTimeout(refreshConditions, 0));
window.addEventListener('keydown', (event) => { if (event.key === 'Escape') conditionsCard.hidden = true; });
setInterval(refreshConditions, 500);
refreshConditions();
window.refreshConditions = refreshConditions;    // for the test

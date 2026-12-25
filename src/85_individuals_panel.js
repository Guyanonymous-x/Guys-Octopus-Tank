// The "Your octopus" panel: save and open individuals, and make your own.
// The traits and their limits are in 75_individuals.js.
{
  const style = document.createElement('style');
  style.textContent = `
    #selfPanel { right: 12px; top: 12px; width: 300px; max-height: calc(100% - 48px); overflow-y: auto; z-index: 2; }
    #selfName { width: 100%; box-sizing: border-box; font: inherit; color: inherit; background: #12394c; border: 2px solid #3d7f94; border-radius: 8px; padding: 4px 8px; }
    #selfPanel summary { cursor: pointer; margin: 8px 0 4px; font-weight: 600; }
    .trait { margin: 8px 0; }
    .trait .top { display: flex; justify-content: space-between; gap: 6px; }
    .trait input[type=range] { width: 100%; accent-color: #e9b44c; cursor: pointer; }
    .basis { color: #86aeb8; font-size: 11px; }
    .saved { display: flex; gap: 5px; align-items: center; margin: 4px 0; }
    .saved span { flex: 1; }
    .saved.now span { color: #ffe2a8; font-weight: 600; }`;
  document.head.append(style);

  const make = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const button = (text, run, title = '') => make('button', { type: 'button', textContent: text, title, onclick: run });
  const row = (...children) => make('div', { className: 'row', style: 'margin-top:6px' }, ...children);

  // ---- in the left panel ----
  const another = document.getElementById('another');
  const line = make('div', { id: 'selfLine', className: 'small' });
  another.parentElement.append(button('Your octopuses…', () => {
    const away = panel.hidden || panel.classList.contains('min');
    panel.hidden = !away;
    if (away) setSmall(false); // asked for, so it opens in full
    show();
  }, 'Save this one, open a saved one, or make your own'));
  another.parentElement.after(line);

  // ---- the panel ----
  const nameBox = make('input', { id: 'selfName', maxLength: 40, ariaLabel: 'Name' });
  const marks = make('div', { className: 'small', id: 'selfMarks' });
  const learnt = make('div', { className: 'small', id: 'selfLearnt' });
  const unsaved = make('div', { className: 'small', id: 'selfState' });
  const message = make('div', { className: 'small', id: 'selfMessage', style: 'color:#ffe2a8' });
  const list = make('div', { id: 'selfList' });
  const editor = make('div', { id: 'selfTraits' });
  const fileBox = make('input', { type: 'file', accept: '.json', multiple: true, hidden: true, id: 'selfFile' });
  const undo = button('Undo changes', () => open(saved()), 'Back to the saved one');

  const panel = make('div', { id: 'selfPanel', className: 'panel', hidden: true },
    make('h1', {}, 'Your octopus'),
    nameBox, marks, learnt, unsaved,
    row(button('Save', () => save()), button('Save a copy', () => saveCopy(), 'Keeps the saved one and saves this as another'), undo),
    message,
    make('h2', {}, 'Saved'),
    list,
    row(button('Save to a file', () => exportOne()), button('Open a file…', () => fileBox.click()), fileBox),
    make('h2', {}, 'Make your own'),
    make('div', { className: 'small' }, 'Every value stays inside what its kind allows. "Claude\'s guess" marks ranges with no published source.'),
    row(button('New random one', () => spawn(speciesId, 1 + Math.floor(Math.random() * 99999))), button('Start from the textbook one', () => spawn(speciesId, 0)),
      button('Close', () => { panel.hidden = true; })),
    editor,
    make('details', {}, make('summary', {}, 'Where the ranges come from'),
      ...Object.values(INDIVIDUAL_SOURCES).map((text) => make('div', { className: 'basis', style: 'margin:4px 0' }, text))));
  document.body.append(panel);
  const setSmall = makeMinimizable(panel, 'your octopus', panel.querySelector('h1'));

  const saved = () => readStore().list.find((entry) => entry.id === octopus.individual.id);
  const tell = (words) => { message.textContent = words; };
  const changed = () => {
    const entry = saved();
    const record = octopus.individual;
    return entry && JSON.stringify([entry.name, entry.traits]) !== JSON.stringify([record.name, record.traits]);
  };

  // ---- saving and opening ----
  function save() {
    if (saveIndividual(octopus)) tell(`Saved ${octopus.individual.name}. What it learns is now kept by itself.`);
    else tell('This browser will not keep it. Use "Save to a file" instead.');
    show();
  }

  function saveCopy() {
    const record = octopus.individual;
    octopus.individual = { ...copyOf(record), id: newId(), name: `${record.name} copy`.slice(0, 40) };
    save();
  }

  function open(entry) {
    let record;
    try { record = cleanIndividual(entry); } catch (error) { tell(error.message); return; }
    keepIndividual(octopus);
    octopus.individual = null; // so the one leaving cannot be written over the one coming
    spawn(record.species, record.seed, record);
    speciesList.value = record.species;
    const store = readStore();
    store.current = record.id;
    writeStore(store);
    tell('');
    show();
  }

  function remove(entry) {
    if (!window.confirm(`Delete the saved octopus "${entry.name}"? This cannot be undone.`)) return;
    const store = readStore();
    store.list = store.list.filter((other) => other.id !== entry.id);
    if (store.current === entry.id) store.current = null;
    writeStore(store);
    tell(`Deleted ${entry.name}.`);
    show();
  }

  function exportOne() {
    const record = captureIndividual(octopus);
    const link = make('a', {
      href: URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' })),
      download: `octopus ${record.name.replace(/[^\p{L}\p{N} _-]+/gu, '')}.json`,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }

  async function importFiles(files) {
    for (const file of files) {
      try {
        if (file.size > 100000) throw new Error('It is too big to be a saved octopus.');
        const record = cleanIndividual(JSON.parse(await file.text()));
        const store = readStore();
        if (store.list.some((entry) => entry.id === record.id)) record.id = newId(); // never writes over one you have
        store.list.push(record);
        writeStore(store);
        open(record);
      } catch (error) {
        tell(`Could not open ${file.name}: ${error.message ?? error}`);
      }
    }
  }
  fileBox.addEventListener('change', async () => { await importFiles([...fileBox.files]); fileBox.value = ''; });

  nameBox.addEventListener('change', () => {
    octopus.individual.name = nameBox.value.trim() || 'Unnamed';
    show();
  });

  // ---- the editor ----
  // A new body for a change of looks; the rest changes under its skin.
  function change(key, value) {
    const record = octopus.individual;
    const trait = traitsFor(record.species).find((entry) => entry.key === key);
    record.traits[key] = held(trait, value);
    if (trait.group === 'Looks') {
      record.state = lifeOf(octopus);
      spawn(record.species, record.seed, record);
    } else {
      const profile = individualProfile(record);
      for (const part of ['temperament', 'behaviours', 'motion', 'carry', 'learning', 'skin', 'ink', 'daily', 'own']) octopus.profile[part] = profile[part];
      octopus.ink = Math.min(octopus.ink, profile.ink.clouds);
    }
    show();
  }

  const fields = new Map();
  let built = null; // the kind the sliders were made for
  const words = (trait, value) => (trait.show ? trait.show(value) : `${Math.round(value * 100)}%`);

  function build(species) {
    built = species;
    fields.clear();
    const groups = new Map();
    for (const trait of traitsFor(species)) {
      if (!groups.has(trait.group)) groups.set(trait.group, make('details', {}, make('summary', {}, trait.group)));
      const shown = make('output', {});
      let field;
      if (trait.choices) {
        field = make('select', { ariaLabel: trait.label }, ...trait.choices.map((choice) => make('option', { value: String(choice) }, trait.words(choice))));
        field.addEventListener('change', () => change(trait.key, typeof trait.usual === 'number' ? Number(field.value) : field.value));
      } else {
        field = make('input', { type: 'range', min: trait.min, max: trait.max, step: trait.step, ariaLabel: trait.label });
        field.addEventListener('input', () => { shown.textContent = words(trait, Number(field.value)); });
        field.addEventListener('change', () => change(trait.key, Number(field.value)));
      }
      field.dataset.trait = trait.key;
      fields.set(trait.key, { trait, field, shown });
      groups.get(trait.group).append(make('div', { className: 'trait' },
        make('div', { className: 'top' }, make('span', {}, trait.label), shown), field,
        make('div', { className: 'basis', title: INDIVIDUAL_SOURCES[trait.from] ?? '' }, BASIS_WORDS[trait.basis])));
    }
    editor.replaceChildren(...groups.values());
  }

  let shownRecord = null;
  function show() {
    const record = octopus.individual;
    shownRecord = record;
    const set = describeIndividual(record);
    line.textContent = `${record.name}: ${set.length ? set.join(', ') : 'as the textbook has it'}`;
    if (panel.hidden) return;
    if (built !== record.species) build(record.species);
    if (document.activeElement !== nameBox) nameBox.value = record.name;
    marks.textContent = line.textContent;
    showLife();
    for (const { trait, field, shown } of fields.values()) {
      const value = record.traits[trait.key];
      if (field !== document.activeElement || trait.choices) field.value = String(value);
      shown.textContent = trait.choices ? '' : words(trait, value);
    }
    fields.get('regrown').field.disabled = !record.traits.lostArm;
    const store = readStore();
    list.replaceChildren(...(store.list.length ? store.list.map((entry) => make('div',
      { className: entry.id === record.id ? 'saved now' : 'saved' },
      make('span', {}, String(entry.name)), button('Open', () => open(entry)), button('Delete', () => remove(entry))))
      : [make('div', { className: 'small' }, 'None yet. Press Save to keep this one.')]));
  }

  // The parts that change as it lives.
  function showLife() {
    const { memory } = octopus;
    const opened = Object.entries(memory.solved).map(([how, times]) => `${how} ${times}×`).join(', ');
    learnt.textContent = `Learnt so far: the lamp ${Math.round(memory.spot * 100)}%${opened ? ` · opened: ${opened}` : ' · no puzzles opened yet'}`;
    const entry = saved();
    unsaved.textContent = !entry ? 'Not saved.' : changed() ? 'Changed since you saved it: press Save to keep the changes.' : 'Saved.';
    undo.hidden = !changed();
  }

  // Comes back to the octopus you last saved or opened.
  const store = readStore();
  const last = store.list.find((entry) => entry.id === store.current);
  if (last) open(last); else show();

  let ticks = 0;
  setInterval(() => {
    if (octopus.individual !== shownRecord) show();
    else if (!panel.hidden) showLife();
    if (++ticks % 10 === 0) keepIndividual(octopus);
  }, 500);
  window.addEventListener('pagehide', () => keepIndividual(octopus));
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepIndividual(octopus); });

  window.tank.individuals = {
    save, saveCopy, open, change, importFiles, remove,
    store: readStore, capture: () => captureIndividual(octopus),
    keep: () => keepIndividual(octopus), describe: () => describeIndividual(octopus.individual),
  };
}

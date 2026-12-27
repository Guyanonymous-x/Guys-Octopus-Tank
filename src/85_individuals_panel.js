// The "Your octopus" panel: save and open individuals, and make your own. It
// works on the chosen animal, whatever its kind, through what the kind registers
// (`records`). The octopus's traits and their limits are in 75_individuals.js.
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

  // The animal the panel is about, and the words for its kind.
  const current = () => cast.selected;
  const kindName = (def = current().def) => def.name.toLowerCase();
  const variantOf = (creature = current()) => creature.def.records.variantOf(creature.record);
  const traitsOf = (creature = current()) => {
    const { traits } = creature.def.records;
    return (typeof traits === 'function' ? traits(variantOf(creature)) : traits) ?? [];
  };
  const kindOfEntry = (entry) => (entry?.format === INDIVIDUAL_FORMAT ? 'octopus' : entry?.kind);

  // ---- in the left panel ----
  const another = document.getElementById('another');
  const line = make('div', { id: 'selfLine', className: 'small' });
  const opener = button('Your octopuses…', () => {
    const away = panel.hidden || panel.classList.contains('min');
    panel.hidden = !away;
    if (away) setSmall(false); // asked for, so it opens in full
    show();
  }, 'Save this one, open a saved one, or make your own');
  another.parentElement.append(opener);
  another.parentElement.after(line);

  // ---- the panel ----
  const nameBox = make('input', { id: 'selfName', maxLength: 40, ariaLabel: 'Name' });
  const marks = make('div', { className: 'small', id: 'selfMarks' });
  const learnt = make('div', { className: 'small', id: 'selfLearnt' });
  const unsaved = make('div', { className: 'small', id: 'selfState' });
  const message = make('div', { className: 'small', id: 'selfMessage', style: 'color:#ffe2a8' });
  const list = make('div', { id: 'selfList' });
  const editor = make('div', { id: 'selfTraits' });
  const sources = make('details', {});
  const title = make('h1', {}, 'Your octopus');
  const fileBox = make('input', { type: 'file', accept: '.json', multiple: true, hidden: true, id: 'selfFile' });
  const undo = button('Undo changes', () => open(saved()), 'Back to the saved one');

  const panel = make('div', { id: 'selfPanel', className: 'panel', hidden: true },
    title,
    nameBox, marks, learnt, unsaved,
    row(button('Save', () => save()), button('Save a copy', () => saveCopy(), 'Keeps the saved one and saves this as another'), undo),
    message,
    make('h2', {}, 'Saved'),
    list,
    row(button('Save to a file', () => exportOne()), button('Open a file…', () => fileBox.click()), fileBox),
    make('h2', {}, 'Make your own'),
    make('div', { className: 'small' }, 'Every value stays inside what its kind allows. "Claude\'s guess" marks ranges with no published source.'),
    row(button('New random one', () => swapChosen(undefined, 1 + Math.floor(Math.random() * 99999))),
      button('Start from the textbook one', () => swapChosen(undefined, 0)),
      button('Close', () => { panel.hidden = true; })),
    editor,
    sources);
  document.body.append(panel);
  const setSmall = makeMinimizable(panel, 'your animal', title);

  const saved = () => readStore().list.find((entry) => entry.id === current().record.id);
  const tell = (words) => { message.textContent = words; };
  const changed = () => {
    const entry = saved();
    const { def, record } = current();
    // Both made safe first: one saved before a trait was added is not a changed one.
    const plain = (one) => JSON.stringify([one.name, def.records.clean(one).traits]);
    return entry && plain(entry) !== plain(record);
  };

  // ---- saving and opening ----
  // Saves name, traits and life; adds it if new. False if the browser refuses.
  function keepRecord(creature) {
    const store = readStore();
    const record = creature.capture();
    delete record.group; // saved as an animal of its own, not as one of a school
    const at = store.list.findIndex((entry) => entry.id === record.id);
    if (at < 0) store.list.push(record); else store.list[at] = record;
    store.current = record.id;
    return writeStore(store);
  }

  function save() {
    if (keepRecord(current())) tell(`Saved ${current().record.name}. What it learns is now kept by itself.`);
    else tell('This browser will not keep it. Use "Save to a file" instead.');
    show();
  }

  function saveCopy() {
    const creature = current();
    const { record } = creature;
    creature.record = { ...copyOf(record), id: newId(), name: `${record.name} copy`.slice(0, 40) };
    cast.changed();
    save();
  }

  // Into the tank: in place of the same one, else of the chosen or first one of
  // its kind, else beside the others.
  function open(entry) {
    const def = CREATURE_KINDS.get(kindOfEntry(entry));
    if (!def) { tell('This app does not have that kind of animal.'); return; }
    let record;
    try { record = def.records.clean(entry); } catch (error) { tell(error.message); return; }
    const old = cast.members.find((member) => member.record?.id === record.id)
      ?? (cast.selected.kind === def.kind ? cast.selected : cast.ofKind(def.kind)[0]);
    let creature;
    if (old) {
      old.keep();                 // what it has learnt is put away first
      if (old.record.group) record.group = old.record.group;
      creature = cast.replace(old, def.kind, record, { keep: false }); // so the one leaving cannot be written over the one coming
    } else creature = cast.add(def.kind, record);
    cast.select(creature);
    const store = readStore();
    store.current = record.id;
    writeStore(store);
    tell('');
    show();
  }

  function remove(entry) {
    const def = CREATURE_KINDS.get(kindOfEntry(entry));
    if (!window.confirm(`Delete the saved ${def ? kindName(def) : 'animal'} "${entry.name}"? This cannot be undone.`)) return;
    const store = readStore();
    store.list = store.list.filter((other) => other.id !== entry.id);
    if (store.current === entry.id) store.current = null;
    writeStore(store);
    tell(`Deleted ${entry.name}.`);
    show();
  }

  function exportOne() {
    const record = current().capture();
    delete record.group;
    const link = make('a', {
      href: URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' })),
      download: `${kindName()} ${record.name.replace(/[^\p{L}\p{N} _-]+/gu, '')}.json`,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }

  async function importFiles(files) {
    for (const file of files) {
      try {
        if (file.size > 100000) throw new Error('It is too big to be a saved animal.');
        const data = JSON.parse(await file.text());
        const def = CREATURE_KINDS.get(kindOfEntry(data));
        if (!def) throw new Error('This is not a saved animal that this app has.');
        const record = def.records.clean(data);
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
    current().record.name = nameBox.value.trim() || 'Unnamed';
    cast.changed(); // the list of animals shows names
    show();
  });

  // ---- the editor ----
  // A new body for a change of looks; the rest may change under its skin.
  function change(key, value) {
    const creature = current();
    const { record } = creature;
    const trait = traitsOf(creature).find((entry) => entry.key === key);
    record.traits[key] = held(trait, value);
    if (creature.def.records.change?.(creature, trait) ?? true) {
      record.state = creature.saveState();
      cast.replace(creature, creature.kind, record);
    }
    show();
  }

  const fields = new Map();
  let built = null; // the kind and variant the sliders were made for
  const words = (trait, value) => (trait.show ? trait.show(value) : `${Math.round(value * 100)}%`);

  function build() {
    const creature = current();
    const { def } = creature;
    const own = { ...def.sources };
    fields.clear();
    const groups = new Map();
    for (const trait of traitsOf(creature)) {
      const heading = trait.group ?? 'Traits';
      if (!groups.has(heading)) groups.set(heading, make('details', {}, make('summary', {}, heading)));
      const shown = make('output', {});
      let field;
      if (trait.choices) {
        field = make('select', { ariaLabel: trait.label },
          ...trait.choices.map((choice) => make('option', { value: String(choice) }, trait.words ? trait.words(choice) : String(choice))));
        field.addEventListener('change', () => change(trait.key, typeof trait.usual === 'number' ? Number(field.value) : field.value));
      } else {
        field = make('input', { type: 'range', min: trait.min, max: trait.max, step: trait.step, ariaLabel: trait.label });
        field.addEventListener('input', () => { shown.textContent = words(trait, Number(field.value)); });
        field.addEventListener('change', () => change(trait.key, Number(field.value)));
      }
      field.dataset.trait = trait.key;
      fields.set(trait.key, { trait, field, shown });
      groups.get(heading).append(make('div', { className: 'trait' },
        make('div', { className: 'top' }, make('span', {}, trait.label), shown), field,
        make('div', { className: 'basis', title: own[trait.from] ?? INDIVIDUAL_SOURCES[trait.from] ?? '' }, BASIS_WORDS[trait.basis] ?? BASIS_WORDS.guess)));
    }
    editor.replaceChildren(...groups.values());
    const texts = def.kind === 'octopus' ? Object.values(INDIVIDUAL_SOURCES) : Object.values(own);
    sources.replaceChildren(make('summary', {}, 'Where the ranges come from'),
      ...texts.map((text) => make('div', { className: 'basis', style: 'margin:4px 0' }, text)));
    sources.hidden = !texts.length;
  }

  let shownRecord = null;
  function show() {
    const creature = current();
    if (!creature) return;
    const { def, record } = creature;
    shownRecord = record;
    opener.textContent = `Your ${def.plural}…`;
    title.textContent = `Your ${kindName(def)}`;
    const set = def.records.describe?.(record) ?? [];
    line.textContent = `${record.name}: ${set.length ? set.join(', ') : 'as the textbook has it'}`;
    if (panel.hidden) return;
    const wanted = `${def.kind} ${variantOf(creature)}`;
    if (built !== wanted) { build(); built = wanted; }
    if (document.activeElement !== nameBox) nameBox.value = record.name;
    marks.textContent = line.textContent;
    showLife();
    for (const { trait, field, shown } of fields.values()) {
      const value = record.traits[trait.key];
      if (field !== document.activeElement || trait.choices) field.value = String(value);
      shown.textContent = trait.choices ? '' : words(trait, value);
    }
    const regrown = fields.get('regrown');
    if (regrown) regrown.field.disabled = !record.traits.lostArm;
    const store = readStore();
    list.replaceChildren(...(store.list.length ? store.list.map((entry) => {
      const kind = kindOfEntry(entry);
      const other = kind === def.kind ? '' : ` (${CREATURE_KINDS.get(kind)?.name.toLowerCase() ?? 'unknown kind'})`;
      return make('div', { className: entry.id === record.id ? 'saved now' : 'saved' },
        make('span', {}, `${entry.name}${other}`), button('Open', () => open(entry)), button('Delete', () => remove(entry)));
    }) : [make('div', { className: 'small' }, 'None yet. Press Save to keep this one.')]));
  }

  // The parts that change as it lives.
  function showLife() {
    const creature = current();
    learnt.textContent = creature.def.records.learnt?.(creature) ?? '';
    const entry = saved();
    unsaved.textContent = !entry ? 'Not saved.' : changed() ? 'Changed since you saved it: press Save to keep the changes.' : 'Saved.';
    undo.hidden = !changed();
  }

  // Comes back to the one you last saved or opened.
  const store = readStore();
  const last = store.list.find((entry) => entry.id === store.current);
  if (last) open(last); else show();
  cast.onChange(() => show());

  let ticks = 0;
  setInterval(() => {
    if (current().record !== shownRecord) show();
    else if (!panel.hidden) showLife();
    if (++ticks % 10 === 0) cast.keep();
  }, 500);
  window.addEventListener('pagehide', () => cast.keep());
  document.addEventListener('visibilitychange', () => { if (document.hidden) cast.keep(); });

  window.tank.individuals = {
    save, saveCopy, open, change, importFiles, remove,
    store: readStore, capture: () => current().capture(),
    keep: () => cast.keep(), describe: () => current().def.records.describe?.(current().record) ?? [],
  };
}

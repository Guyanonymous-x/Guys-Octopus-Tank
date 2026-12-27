// What ID mode (95_id_mode.js) says about each kind of thing. Only words: change
// or add a line here and the card shows it.
//
// Every line comes from V2_FACTS_NEW.md, V2_RESEARCH.md, OCTOPUS_BEHAVIOUR_RESEARCH.md
// or a kind's own file. What those mark as a guess says "a guess" here too, and
// what is only so in this app says "In this app". `latin` is left out where the
// research names no species.

// The bigger animals, by variant (a kind's own name where it has one variant).
const ID_ANIMALS = {
  common: { latin: 'Octopus vulgaris', lines: [
    'Eight arms lined with suckers, which feel, grip and hand food along to the beak.',
    'Common octopuses may spend up to 88% of the daylight in a den. Crabs are a main food.',
  ] },
  mimic: { latin: 'Thaumoctopus mimicus', lines: [
    'About 60 cm long. It lives alone on silty sand, often near river mouths, and hunts by day.',
    'It can turn boldly striped, and has been seen copying flatfish, lionfish and sea snakes.',
  ] },
  giantpacific: { latin: 'Enteroctopus dofleini', lines: [
    'Grows to about 4.3 m across the arms, with up to about 280 suckers on each. It is shown much smaller here.',
    'It lives in cold water. In aquariums they tell their keepers apart, even in the same uniform.',
  ] },
  cuttlefish: { latin: 'Sepia officinalis', lines: [
    'Eight arms and two hidden tentacles that shoot out at shrimp and fish. A shell inside the body helps it float or sink.',
    'It changes colour, pattern and bumps to match what is under it, though it is probably colour blind.',
  ] },
  squid: { latin: 'Sepioteuthis lessoniana', lines: [
    'Lives in schools of squid of about its own size, and eats mainly prawns and fish.',
    'Its fins run nearly the whole length of the body. It can swim arms first or tail first.',
  ] },
  urchin: { latin: 'Strongylocentrotus purpuratus', lines: [
    'It walks on hundreds of thin tube feet with suckers, and on its spines. The mouth is underneath.',
    'It eats mainly algae, above all kelp, and lives in cool water.',
  ] },
  mantis: { latin: 'Odontodactylus scyllarus', lines: [
    'Its club strikes at about 23 m a second, hard enough to break crabs, snails and clams.',
    'Each eye moves by itself and can judge distance alone. It lives in a burrow, and is kept alone.',
  ] },
  signal: { latin: 'Pacifastacus leniusculus', lines: [
    'Red under the claws, with a pale patch at the claw joint. It eats both plants and animals.',
    'It lives in cool fresh water and digs burrows into banks.',
  ] },
  red_swamp: { latin: 'Procambarus clarkii', lines: [
    'It eats both plants and animals, and has rough, bumpy claws.',
    'It lives in warm fresh water and digs hard, above all when its pool dries up.',
  ] },
  alleni: { latin: 'Procambarus alleni', lines: [
    '8 to 18 cm long. It eats plants and animals within reach, and tears plants up.',
    'It needs a cave or tube to shed its shell in, and is best kept one to a tank.',
  ] },
  panda: { latin: 'Corydoras panda', lines: [
    'A small catfish of about 4 to 5 cm. It takes mouthfuls of sand, keeps the food and puffs the sand out of its gills.',
    'It lives in small groups, and blackworms are a favourite food.',
  ] },
  pygmy: { latin: 'Corydoras pygmaeus', lines: [
    'One of the smallest catfish, 2.5 to 3 cm. It hovers in mid-water and dips down to the sand.',
    'It is shy alone, so keep six or more. It leaves snails and grown shrimp alone.',
  ] },
  kuhli: { latin: 'Pangio kuhlii', lines: [
    'A thin, eel-like fish of 8 to 12 cm.',
    'It hides buried in the sand by day and roots for food at night. It eats blackworms.',
  ] },
  blackworms: { latin: 'Lumbriculus variegatus', lines: [
    'They sit head down in the sand (a guess) and wave their tails in the water to breathe. A shadow makes them snap down.',
    'They eat rotting bits and droppings (a guess). They breed by breaking in pieces: each piece grows a new head or tail.',
  ] },
};

// The small animals and foods. `lines` for a living one, `dead` for what a dead
// one looks like where the research says more than the common line.
const ID_CHERRY = 'A colour form of the cherry shrimp. It picks at algae film all day.';
const ID_BEE = 'A bee shrimp, 2.5 to 3 cm long, from soft, cool water. It eats algae film and scraps.';
const ID_LAKE = 'A tiny shrimp, 1.5 to 2 cm, that needs hot, hard fresh water. It picks film off rocks (a guess).';
const ID_FOODS = {
  crab: { title: 'Shore crab', lines: [
    'Green or reddish, up to 8 cm wide, with five teeth on each side of the shell front.',
    'When rushed it raises its claws and can snap in under a tenth of a second. It can drop a trapped leg on purpose.',
  ] },
  shrimp: { title: 'Grass shrimp', lines: [
    'Alive, it is nearly see-through. Pink is the colour of a cooked one.',
    'In danger the tail snaps under and it shoots off backwards.',
  ], dead: 'A dead one turns cloudy white, then pinkish (a guess).' },
  fish: { title: 'Small fish (silverside kind)', lines: [
    'A silver band runs along each side. They live in schools, often at river mouths.',
    'To escape, it bends into a C and then darts off.',
  ], dead: 'A dead fish sinks first, and may float up days later as gas builds inside.' },
  clam: { title: 'Clam', lines: [
    'It lives buried in the sand, with two short tubes reaching up. Disturbed, it pulls them in and shuts.',
    'Octopuses pull it open or drill it; a mantis shrimp smashes it; a starfish pulls the halves a little apart.',
  ], dead: 'A dead clam gapes: the muscles let go and the hinge springs open.' },
  starfish: { title: 'Starfish', lines: [
    'It walks on hundreds of tube feet, on rock and straight up glass. One arm leads the way.',
    'It pulls a clam a little open, pushes its stomach in through the gap and digests it there.',
  ], dead: 'A dead starfish goes limp and pale (a guess).' },
  blackworm: { title: 'Pinch of blackworms', latin: 'Lumbriculus variegatus', lines: [
    'Worms of 4 to 9 cm, a common live food for fish. They tangle in a ball, and burst apart in an instant when in danger.',
    'Those that reach the sand settle in it.',
  ] },
  kelp: { title: 'Piece of kelp', lines: ['A big seaweed. It is the main food of purple sea urchins, who catch pieces drifting by.'] },

  snail: { title: 'Periwinkle', latin: 'Littorina littorea', lines: [
    'A shore snail that stands a wide range of salt. It scrapes algae film off rock and glass.',
    'It leaves a winding path of tiny striped scrape marks.',
  ] },
  trochus: { title: 'Trochus snail', lines: ['A cone-shaped reef snail. It grazes algae off rock and glass at night.', 'Turned over, it can right itself.'] },
  turbo: { title: 'Turbo snail', lines: ['A strong algae eater, and a poor climber.'] },
  astraea: { title: 'Astraea snail', lines: ['It grazes algae off rock and glass.', 'On its back it often cannot right itself, and can die there.'] },
  cerith: { title: 'Cerith snail', lines: ['A narrow, tall shell. It grazes on sand and rock, and can right itself.'] },
  nassarius: { title: 'Nassarius snail', lines: ['It lies buried with its breathing tube up, and pops out when meat drops. It eats meat scraps, not algae.'] },
  tulip: { title: 'Tulip snail', latin: 'Fasciolaria', lines: ['A hunter: it eats other snails and clams, and its own kind too.', 'It lives on sand, mud and seagrass in warm sea water.'] },
  assassin_snail: { title: 'Assassin snail', latin: 'Anentome helena', lines: ['A hunter of other snails, 2 to 2.5 cm long. It lies buried and waits for prey, or sniffs its way to it.', 'It also eats worms and dead fish.'] },
  ramshorn: { title: 'Ramshorn snail', lines: ['A flat coiled shell. It breathes air at the surface, and its blood is red.', 'It eats algae film and rotting plants (a guess).'] },
  trumpet_snail: { title: 'Malaysian trumpet snail', latin: 'Melanoides tuberculata', lines: ['It burrows in the sand by day and comes out mostly at night.', 'It gives birth to live young, and a female needs no male.'] },
  mystery_snail: { title: 'Mystery snail', latin: 'Pomacea', lines: ['It has a gill, and also a breathing tube it stretches up to the air. A lid shuts the shell.', 'It eats rotting leaves and soft vegetables, and grows to 4 to 6 cm.'] },
  nerite: { title: 'Nerite snail', lines: ['A very good algae eater: it can keep a clean pane clean.', 'Its eggs never hatch in fresh water; the young need salty water.'] },

  cherry_shrimp: { latin: 'Neocaridina davidi', lines: ['It picks at algae film and plant leaves all day, and eats its own shed shell.', 'It hides while it is soft after shedding (a guess).'] },
  red_rili_shrimp: { latin: 'Neocaridina davidi', lines: [ID_CHERRY] },
  yellow_cherry_shrimp: { latin: 'Neocaridina davidi', lines: [ID_CHERRY] },
  blue_velvet_shrimp: { latin: 'Neocaridina davidi', lines: [ID_CHERRY] },
  green_emerald_shrimp: { latin: 'Neocaridina davidi', lines: [ID_CHERRY] },
  amano_shrimp: { latin: 'Caridina multidentata', lines: ['The strongest algae eater of the small fresh-water shrimp.', 'Its young need sea or river-mouth water, so none grow up in a fresh tank.'] },
  ghost_shrimp: { latin: 'Palaemon paludosus', lines: ['See-through, 4 to 5 cm long. You can see what it has eaten.', 'It eats algae and small water insects.'] },
  crystal_red_shrimp: { latin: 'Caridina cantonensis', lines: [ID_BEE] },
  crystal_black_shrimp: { latin: 'Caridina cantonensis', lines: [ID_BEE] },
  blue_bolt_shrimp: { latin: 'Caridina cantonensis', lines: [ID_BEE] },
  super_tiger_shrimp: { latin: 'Caridina cantonensis', lines: [ID_BEE] },
  black_galaxy_shrimp: { latin: 'Caridina cantonensis', lines: [ID_BEE] },
  tangerine_tiger_shrimp: { latin: 'Caridina serrata', lines: ['About 3 cm long, from soft fresh water of 20 to 23 °C. It eats algae film and scraps (a guess).'] },
  green_babaulti_shrimp: { latin: 'Caridina cf. babaulti', lines: ['A small fresh-water shrimp. How to care for it was not found; it is treated like a bee shrimp here (a guess).'] },
  zebra_babaulti_shrimp: { latin: 'Caridina cf. babaulti', lines: ['A small fresh-water shrimp. How to care for it was not found; it is treated like a bee shrimp here (a guess).'] },
  cardinal_shrimp: { latin: 'Caridina dennerli', lines: [ID_LAKE] },
  snow_zebra_shrimp: { lines: [ID_LAKE] },
  yellow_nose_shrimp: { lines: [ID_LAKE] },
  bamboo_shrimp: { latin: 'Atyopsis', lines: ['It sits facing the current with its fan hands open, catches tiny bits and sweeps them to its mouth.', 'It grows to 8 cm. Its young need river-mouth water.'] },
  vampire_shrimp: { latin: 'Atya gabonensis', lines: ['A big, shy, peaceful shrimp of 12 to 15 cm, in spite of its name.', 'It catches tiny bits from the current with fan hands, and forages too.'] },
  peppermint_shrimp: { latin: 'Lysmata wurdemanni group', lines: ['It eats meaty scraps, and some eat pest anemones.', 'Each one is both male and female.'] },
  skunk_cleaner_shrimp: { latin: 'Lysmata amboinensis', lines: ['It runs a cleaning station: fish hold still while it picks off parasites and dead skin.', 'Each one is both male and female.'] },
  pistol_shrimp: { latin: 'Alpheus', lines: ['It digs and keeps a burrow, which it may share with a goby fish that keeps watch.', 'Its big claw snaps with a loud crack (a guess here: not checked).'] },
  spot_prawn: { latin: 'Pandalus platyceros', lines: ['A big cold-water prawn of 25 to 30 cm that feeds mostly at night.', 'It is born male and becomes female by about its fourth year.'] },

  zucchini: { plant: true, lines: ['Soft-boiled, it is good for shrimp, crayfish and algae-eating snails. Left too long it rots and clouds the water.'] },
  cucumber: { plant: true, lines: ['Fresh-water shrimp and snails eat it. Raw slices can float for hours; boiled ones sink.'] },
  carrot: { plant: true, lines: ['Hard going when raw. Crayfish eat it, and it can stand in for kelp for a sea urchin.'] },
  spinach: { plant: true, lines: ['Shrimp, snails, crayfish and sea urchins eat it.'] },
  banana: { plant: true, lines: ['A treat, picked at slowly. No source was found for any of these animals eating fruit, so this is a guess.'] },
  strawberry: { plant: true, lines: ['A treat, picked at slowly. No source was found for any of these animals eating fruit, so this is a guess.'] },
  flakes: { plant: true, title: 'Fish flakes', lines: ['They float, then sink. Fresh-water shrimp and cleaner shrimp eat them, and small fish do too (a guess).'] },
};

// Plants and what grows, by the name in 87_plants.js.
const ID_PLANTS = {
  eelgrass: { latin: 'Zostera marina', lines: ['A real grass that lives in the sea. Its ribbons lean and swing with each swell.', 'Young cuttlefish like sand and seagrass.'] },
  'turtle grass': { lines: ['A sea grass with broad ribbons, for warm water (a guess).'] },
  'Posidonia (Neptune grass)': { lines: ['A sea grass with long, broad ribbons (a guess).'] },
  'widgeon grass': { latin: 'Ruppia', lines: ['Fine threads that grow in water between fresh and salty, as at a river mouth.'] },
  'giant kelp': { lines: ['A huge seaweed, for cool water only: heat harms its young stages.', 'Sea urchins can strip it bare.'] },
  'sea lettuce': { latin: 'Ulva', lines: ['Thin ruffled green sheets, about 20 cm long. Urchins and snails eat it (a guess).'] },
  Caulerpa: { latin: 'Caulerpa prolifera', lines: ['Bright green blades on a creeping runner, up to 15 cm.'] },
  'Halimeda (coin weed)': { lines: ['Chains of hard green discs, up to 25 cm.'] },
  'Chaetomorpha (wire weed)': { lines: ['A tangle like green fishing line.'] },
  "Codium (dead man's fingers)": { lines: ['Green forked fingers (a guess: not looked up).'] },
  'Gracilaria (red weed)': { lines: ['Red branching tufts, about 25 cm. Urchins eat it (a guess).'] },
  'Irish moss': { lines: ['Flat red fans (a guess: not looked up).'] },
  "Padina (peacock's tail)": { lines: ['Pale, fan-shaped scrolls, about 15 cm.'] },
  Sargassum: { lines: ['Brown leafy stems. Small gas bubbles hold it up; it can reach 2 m.'] },
  bladderwrack: { latin: 'Fucus', lines: ['Olive forked straps with air bubbles in them. Shore crabs hide under brown weed like this.'] },
  'gut weed': { latin: 'Ulva intestinalis', lines: ['Green tubes. It grows in anything from river-mouth to sea water.'] },
  'Vallisneria (tape grass)': { lines: ['Long ribbons that root in the sand.'] },
  'Java fern': { lines: ['It grows on rock or wood. Never bury it in the sand.'] },
  Anubias: { lines: ['Broad, stiff, dark leaves. It grows on rock or wood. Never bury it.'] },
  'Java moss': { lines: ['A fine green mat. Shrimp hide, clean themselves and feed in it.'] },
  Cryptocoryne: { lines: ['A low plant with wavy leaves that roots in the sand.'] },
  'Amazon sword': { lines: ['A big plant that roots in the sand. It likes 25 to 27 °C.'] },
  hornwort: { lines: ['Feathery stems in a loose bunch. It may float, and gives good cover.'] },
  'Egeria (waterweed)': { lines: ['Leafy stems that grow rooted or floating.'] },
  'marimo (moss ball)': { lines: ['A green ball that rolls when pushed (a guess: not looked up).'] },
  duckweed: { lines: ['Tiny leaves that float at the top (a guess: not looked up).'] },
  'weed clump': { lines: ['The water weed this tank came with. It is not drawn from one real kind, so it lives in any water here.'] },
  'coral tubes': { lines: ['Pink tubes this tank came with. They are not drawn from one real kind.'] },
};

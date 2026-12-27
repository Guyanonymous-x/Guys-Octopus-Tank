// Packs the 3D library and the app into one file that opens with a double-click.
// Run with: node build.js
const fs = require('fs');
const path = require('path');

const read = (...parts) => fs.readFileSync(path.join(__dirname, ...parts), 'utf8');
const library = (file) => read('node_modules', 'three', ...file.split('/'));
const asModule = (code) => `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;

const imports = {
  'three-core': asModule(library('build/three.core.js')),
  three: asModule(library('build/three.module.js').replaceAll("'./three.core.js'", "'three-core'")),
  orbit: asModule(library('examples/jsm/controls/OrbitControls.js')),
};
// Loaders for the 3D models you drop in. Their links to each other are renamed so
// they still find each other inside one file.
const relink = (code) => code
  .replaceAll("'../utils/BufferGeometryUtils.js'", "'buffer-utils'")
  .replaceAll("'../utils/SkeletonUtils.js'", "'skeleton-utils'")
  .replaceAll("'../libs/fflate.module.js'", "'fflate'");
imports['buffer-utils'] = asModule(library('examples/jsm/utils/BufferGeometryUtils.js'));
imports['skeleton-utils'] = asModule(library('examples/jsm/utils/SkeletonUtils.js'));
imports.fflate = asModule(library('examples/jsm/libs/fflate.module.js'));
imports.stl = asModule(relink(library('examples/jsm/loaders/STLLoader.js')));
imports.obj = asModule(relink(library('examples/jsm/loaders/OBJLoader.js')));
imports.gltf = asModule(relink(library('examples/jsm/loaders/GLTFLoader.js')));
imports['three-mf'] = asModule(relink(library('examples/jsm/loaders/3MFLoader.js')));

// Real-world physics: Rapier (Apache 2.0), with its WebAssembly inside it. Its
// own start is asynchronous, but the app (and what is tested against it) needs
// the tank ready the moment the script runs, so the copy that goes into the page
// is given a start that does not wait. Chrome and Edge allow that on the page
// for a module of this size (under 8 MB).
const physicsLibrary = () => {
  const code = read('node_modules', '@dimforge', 'rapier3d-compat', 'dist', 'rapier.mjs');
  const from = code.indexOf('async function EI(A)');
  const to = code.indexOf('}const iI=', from) + 1;
  const loader = code.slice(from, to);
  const builderAt = loader.indexOf('const I=function(){');
  const builderEnd = loader.indexOf('}();("string"==typeof A');
  const finish = loader.match(/return (QI=A\.exports,(?:[A-Za-z]{2}=null,)+QI)\}\(g\)\}$/);
  const wasm = code.match(/oC\.toByteArray\("([A-Za-z0-9+/=]+)"\)/);
  if (from < 0 || builderAt < 0 || builderEnd < 0 || !finish || !wasm) {
    throw new Error('The physics library in node_modules is not the version build.js knows (0.21.0).');
  }
  return `${code.replace(wasm[0], () => 'physicsBytes()')}
function physicsBytes(){return oC.toByteArray("${wasm[1]}")}
function startPhysicsNow(){if(void 0!==QI)return;${loader.slice(builderAt, builderEnd)}}();const made=new WebAssembly.Instance(new WebAssembly.Module(physicsBytes()),I);(function(A){${finish[1]}})(made)}
export{startPhysicsNow};
`;
};
imports.rapier = asModule(physicsLibrary());

const profiles = fs.readdirSync(path.join(__dirname, 'src', 'profiles')).filter((name) => name.endsWith('.js')).sort();
// common.js first: other kinds build on it.
profiles.sort((first, second) => (second === 'common.js') - (first === 'common.js'));

// Kinds of food (src/food/*.js) and kinds of animal (src/creatures/<kind>/*.js)
// are picked up by themselves: a new one needs no change here. Each food file,
// and each animal's folder, is put in a block of its own, so names inside one
// cannot clash with another's. See src/creatures/README.md.
//   OCTO_SKIP   names to leave out (creature folders or food files), by commas
//   OCTO_EXTRA  another folder holding creatures/ and food/ to build in as well
//   OCTO_OUT    where to write the app instead of the app's own folder
const skipped = new Set((process.env.OCTO_SKIP ?? '').split(',').map((name) => name.trim()).filter(Boolean));
const roots = [path.join(__dirname, 'src'), ...(process.env.OCTO_EXTRA ? [path.resolve(process.env.OCTO_EXTRA)] : [])];
const list = (folder) => (fs.existsSync(folder) ? fs.readdirSync(folder, { withFileTypes: true }) : [])
  .sort((first, second) => (first.name < second.name ? -1 : 1));
const file = (full) => `// ===== ${path.relative(__dirname, full).replaceAll('\\', '/')} =====\n${fs.readFileSync(full, 'utf8')}`;
const block = (files) => `{\n${files.map(file).join('\n')}\n}`;

const foods = roots.flatMap((root) => list(path.join(root, 'food'))
  .filter((entry) => entry.isFile() && entry.name.endsWith('.js') && !skipped.has(entry.name.slice(0, -3)))
  .map((entry) => block([path.join(root, 'food', entry.name)])));
const creatures = roots.flatMap((root) => list(path.join(root, 'creatures'))
  .filter((entry) => entry.isDirectory() && !skipped.has(entry.name))
  .map((entry) => {
    const folder = path.join(root, 'creatures', entry.name);
    return block(list(folder).filter((inner) => inner.isFile() && inner.name.endsWith('.js')).map((inner) => path.join(folder, inner.name)));
  }));

const shared = (...names) => names.map((name) => `// ===== ${name} =====\n${read('src', name)}`);
const app = [
  "import * as THREE from 'three';",
  "import { OrbitControls } from 'orbit';",
  "import { STLLoader } from 'stl';",
  "import { OBJLoader } from 'obj';",
  "import { GLTFLoader } from 'gltf';",
  "import { ThreeMFLoader } from 'three-mf';",
  "import RAPIER, { startPhysicsNow } from 'rapier';",
  ...shared('00_core.js', '10_profiles.js', ...profiles.map((name) => `profiles/${name}`),
    '20_materials.js', '28_physics.js', '30_tank.js','31_life.js', '32_scenery.js', '33_creatures.js', '34_fights.js', '35_things.js'),
  ...foods,
  ...shared('36_toys.js', '37_puzzles.js', '38_effects.js', '39_sand.js', '39a_algae.js', '40_arm.js', '50_body.js',
    '60_octopus.js', '62_skin.js', '65_meals.js', '70_brain.js', '72_habits.js', '73_errands.js', '74_moods.js', '75_individuals.js', '76_openables.js'),
  ...creatures,
  ...shared('80_app.js', '82_viewer.js', '83_sound.js', '85_individuals_panel.js', '86_hides.js', '87_plants.js', '88_shelter.js', '88_grazers.js', '88_tank_size.js', '89_breeding_looks.js', '89_breeding.js', '90_food_individuals.js'),
  ...shared('95_id_facts.js', '95_id_mode.js'),   // last: it names what all the others put in
  ...shared('96_conditions.js'),                  // the water line and its card
].join('\n');

const scripts = `<script type="importmap">${JSON.stringify({ imports })}</script>\n<script type="module">\n${app}\n</script>`;
const page = read('src', 'page.html').replace('<!--SCRIPTS-->', () => scripts);
const target = process.env.OCTO_OUT ? path.resolve(process.env.OCTO_OUT) : path.join(__dirname, "Guy's Octopus Tank.html");
fs.writeFileSync(target, page);
console.log(`Built ${target} (${Math.round(page.length / 1024)} KB)`);

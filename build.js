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

const profiles = fs.readdirSync(path.join(__dirname, 'src', 'profiles')).filter((name) => name.endsWith('.js')).sort();
// common.js first: other kinds build on it.
profiles.sort((first, second) => (second === 'common.js') - (first === 'common.js'));

const sources = [
  '00_core.js', '10_profiles.js', ...profiles.map((name) => `profiles/${name}`),
  '20_materials.js', '30_tank.js', '31_life.js', '35_things.js', '36_toys.js', '37_puzzles.js', '38_effects.js', '39_sand.js', '40_arm.js', '50_body.js',
  '60_octopus.js', '62_skin.js', '65_meals.js', '70_brain.js', '72_habits.js', '73_errands.js', '74_moods.js', '75_individuals.js', '76_openables.js', '80_app.js', '82_viewer.js', '83_sound.js', '85_individuals_panel.js',
];

const app = [
  "import * as THREE from 'three';",
  "import { OrbitControls } from 'orbit';",
  "import { STLLoader } from 'stl';",
  "import { OBJLoader } from 'obj';",
  "import { GLTFLoader } from 'gltf';",
  "import { ThreeMFLoader } from 'three-mf';",
  ...sources.map((name) => `// ===== ${name} =====\n${read('src', name)}`),
].join('\n');

const scripts = `<script type="importmap">${JSON.stringify({ imports })}</script>\n<script type="module">\n${app}\n</script>`;
const page = read('src', 'page.html').replace('<!--SCRIPTS-->', () => scripts);
const target = path.join(__dirname, "Guy's Octopus Tank.html");
fs.writeFileSync(target, page);
console.log(`Built ${target} (${Math.round(page.length / 1024)} KB)`);

// PROTOTYPE, throwaway. Question: is Snake more fun in 3D on a phone, and from which camera?
// Two cameras on the real engine, with the night of rules.js. Never talks to the leaderboard.
//
//   node prototypes/three-d/build.mjs <three package folder> <output folder>
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { prepareSounds } from './sounds.mjs';

const here = import.meta.dirname;
const site = path.join(here, '../../public');
const assets = path.join(here, '../../snake-game-assets');
const [three, out] = process.argv.slice(2);
const text = (...file) => readFileSync(path.join(...file), 'utf8');
const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;

mkdirSync(out, { recursive: true });
for (const file of ['build/three.module.min.js', 'build/three.core.min.js',
  'examples/jsm/geometries/RoundedBoxGeometry.js', 'examples/jsm/environments/RoomEnvironment.js']) {
  copyFileSync(path.join(three, file), path.join(out, path.basename(file)));
}
for (const file of ['js/audio.js', 'js/game.js']) copyFileSync(path.join(site, file), path.join(out, path.basename(file)));
for (const file of ['scene.js', 'rules.js', 'sound.js']) copyFileSync(path.join(here, file), path.join(out, file));
for (const name of ['milk-chocolate', 'milk-crunch', 'peanut-butter', 'cookies-creme', 'decoy']) {
  copyFileSync(path.join(assets, `wrappers/wrapper-${name}.webp`), path.join(out, `wrapper-${name}.webp`));
}
const sounds = prepareSounds(path.join(assets, 'sounds'), out);

for (const file of ['logos/feastables-georgia.webp', 'logos/qimera.webp']) {
  copyFileSync(path.join(assets, file), path.join(out, path.basename(file)));
}

writeFileSync(path.join(out, 'index.html'), text(here, 'page.html')
  .replace('{FONT}', () => data(path.join(site, 'assets/fonts/SS-GEO-HAKUNA-Regular.otf'), 'font/otf'))
  .replace('{RAYS}', () => data(path.join(assets, 'background/rays.svg'), 'image/svg+xml'))
  .replace('{JOKES}', () => text(assets, 'text/jokes.json').trim())
  .replace('{SOUNDS}', () => JSON.stringify(sounds)));

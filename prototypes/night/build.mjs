// PROTOTYPE, throwaway. Question: does night feel fun and fair on a phone?
// Three kinds of light (A, B, C) on the real engine and art. Never talks to the leaderboard.
//
//   node prototypes/night/build.mjs <output.html>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const site = path.join(here, '../../public');
const text = (...file) => readFileSync(path.join(...file), 'utf8');
const data = (file, type) => `data:${type};base64,${readFileSync(path.join(site, file)).toString('base64')}`;

const sprites = Object.fromEntries(['milk', 'peanut', 'white', 'crunch']
  .map((id) => [id, data(`assets/sprites/${id}.png`, 'image/png')]));
const parts = {
  FONT: data('assets/fonts/SS-GEO-HAKUNA-Regular.otf', 'font/otf'),
  MILK: sprites.milk,
  SPRITES: JSON.stringify(sprites),
  AUDIO: text(site, 'js/audio.js'),
  ENGINE: text(site, 'js/game.js'),
  NIGHT: text(here, 'night.js'),
};
writeFileSync(process.argv[2], text(here, 'page.html').replace(/\/\*\{(\w+)\}\*\//g, (_, name) => parts[name]));

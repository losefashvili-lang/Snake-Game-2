// PROTOTYPE. Makes the sounds of snake-game-assets ready for the game, with ffmpeg:
// silence off, one loudness, and music that loops without a gap.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const RATE = 44100;
const PAD = 0.25; // of the loop's other end, on both ends of the file: see below
const EFFECTS = {
  bite: { to: 0.75 }, // the file has a second bite after a long gap
  'bite-2': {}, break: {}, burp: {}, yuck: {}, owl: {},
};
const LOUD = 0.2; // of the loudest fifth of a second, for every sound and for the music

function ffmpeg(args, input) {
  const { status, stdout, stderr } = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 2 ** 30 });
  if (status !== 0) throw new Error(String(stderr));
  return stdout;
}
function read(file, channels) {
  const raw = ffmpeg(['-i', file, '-ac', String(channels), '-ar', String(RATE), '-f', 'f32le', '-']);
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
}
const write = (file, samples, channels, kbps) => ffmpeg(['-f', 'f32le', '-ac', String(channels), '-ar', String(RATE), '-i', '-',
  '-b:a', `${kbps}k`, file], Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength));

function trim(samples, channels) {
  let from = 0;
  let to = samples.length - 1;
  while (from < to && Math.abs(samples[from]) < 0.004) from++;
  while (to > from && Math.abs(samples[to]) < 0.004) to--;
  return samples.slice(Math.floor(from / channels) * channels, Math.ceil((to + 1) / channels) * channels);
}
function level(samples, channels, parts) { // of the loudest part, or of the typical one
  const size = Math.floor(RATE * 0.2) * channels;
  const levels = [];
  for (let at = 0; at < samples.length; at += size / 2) {
    let sum = 0;
    for (let i = at; i < Math.min(at + size, samples.length); i++) sum += samples[i] ** 2;
    levels.push(Math.sqrt(sum / size));
  }
  levels.sort((a, b) => a - b);
  return levels[Math.floor((levels.length - 1) * parts)];
}
const louder = (samples, by) => samples.map((s) => Math.tanh(s * by)); // rounds off a peak that is too high

// Where the end of the music can go on into its start: the beats must agree.
function findLoop(samples) {
  const hop = 441; // 10 ms
  const energy = [];
  for (let at = 0; at + hop * 2 < samples.length; at += hop * 2) {
    let sum = 0;
    for (let i = at + 2; i < at + hop * 2; i++) sum += (samples[i] - samples[i - 2]) ** 2;
    energy.push(Math.log(1e-6 + sum));
  }
  const onset = energy.map((e, i) => Math.max(0, e - (energy[i - 1] ?? e)));
  const span = 400; // compares 4 seconds
  const norm = (at) => Math.hypot(...onset.slice(at, at + span)) || 1;
  const start = norm(0);
  let best = { match: -1 };
  for (let end = Math.floor(onset.length * 0.75); end < onset.length - span; end++) {
    let sum = 0;
    for (let i = 0; i < span; i++) sum += onset[i] * onset[end + i];
    const match = sum / start / norm(end);
    if (match > best.match) best = { match, end };
  }
  return { frames: best.end * hop, match: best.match };
}
function loop(samples) {
  const { frames, match } = findLoop(samples);
  const fade = Math.floor(RATE * 0.4);
  const out = samples.slice(0, frames * 2);
  // The start fades in over what came after the end.
  for (let i = 0; i < fade; i++) {
    const turn = (i / fade) * Math.PI / 2;
    for (const side of [0, 1]) {
      out[i * 2 + side] = samples[i * 2 + side] * Math.sin(turn) + samples[(frames + i) * 2 + side] * Math.cos(turn);
    }
  }
  return { out, match, length: frames / RATE };
}

export function prepareSounds(from, to) {
  const names = [];
  const loops = {};
  for (const [name, { to: end }] of Object.entries(EFFECTS)) {
    const file = path.join(from, `${name}.mp3`);
    if (!existsSync(file)) continue;
    const samples = trim(read(file, 1).slice(0, end && Math.floor(end * RATE)), 1);
    const out = louder(samples, LOUD / level(samples, 1, 1));
    const tail = Math.min(out.length, RATE * 0.03);
    for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
    write(path.join(to, `${name}.mp3`), out, 1, 96);
    names.push(name);
    console.log(name, `${(out.length / RATE).toFixed(2)} s`);
  }
  for (const name of ['day', 'night']) {
    const file = path.join(from, `${name}.mp3`);
    if (!existsSync(file)) continue;
    const samples = trim(read(file, 2), 2);
    const { out, match, length } = loop(louder(samples, LOUD / level(samples, 2, 0.8)));
    // MP3 adds silence at the ends of a file. So the file goes on past both ends of the
    // loop, and the loop is right wherever in it the browser starts.
    const pad = Math.floor(RATE * PAD) * 2;
    const file2 = new Float32Array(out.length + pad * 2);
    file2.set(out.slice(-pad));
    file2.set(out, pad);
    file2.set(out.slice(0, pad), pad + out.length);
    write(path.join(to, `${name}.mp3`), file2, 2, 112);
    loops[name] = { start: PAD / 2, length };
    console.log(name, `loops every ${length.toFixed(2)} s, beats agree ${match.toFixed(2)}`);
  }
  return { names, loops };
}

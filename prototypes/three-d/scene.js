// PROTOTYPE, throwaway: the board, the snake and the night in 3D. How it plays is in rules.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { NightGame, LIGHT } from './rules.js';
import { FileAudio } from './sound.js';

const $ = (id) => document.getElementById(id);
const WRAPPERS = { milk: 'wrapper-milk-chocolate', peanut: 'wrapper-peanut-butter', white: 'wrapper-cookies-creme', crunch: 'wrapper-milk-crunch' };
FLAVORS.forEach((flavor) => { flavor.spritePath = `${WRAPPERS[flavor.id]}.webp`; });
const GRID = 18;
const MID = GRID / 2;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = THREE.MathUtils.lerp;
const color = (hex) => new THREE.Color(hex);

// ---------- the world ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('canvas'), alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

const hemi = new THREE.HemisphereLight('#ffffff', '#ffd9c0', 1);
const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
sun.position.set(-9, 20, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 45 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
const pool = new THREE.SpotLight('#ffe9b0', 0, 0, Math.atan((LIGHT.circle + 0.9) / 9), 0.35, 0);
const beam = new THREE.SpotLight('#ffdf8a', 0, 12, LIGHT.spread, 0.45, 0);
scene.add(hemi, sun, sun.target, pool, pool.target, beam, beam.target);

const canvasTexture = (width, height, draw) => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'), canvas);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};
const matte = (hex, more) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, ...more });
const glossy = (hex, more) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.28, metalness: 0.05, ...more });
const add = (geometry, material, x, y, z, parent = scene) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};

// The board, on a slab of chocolate that throws a shadow on the page behind it
const shadow = add(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#00324f' }), 0, -1.13, 0);
shadow.castShadow = false;
const tiles = canvasTexture(1152, 1152, (ctx) => {
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const [top, face] = (x + y) % 2 ? ['#f3d6a4', '#ecc78d'] : ['#fff6e3', '#fdebc9'];
      ctx.fillStyle = top;
      ctx.fillRect(x * 64, y * 64, 64, 64);
      ctx.fillStyle = face;
      ctx.fillRect(x * 64 + 3, y * 64 + 3, 61, 61);
    }
  }
});
const floor = add(new THREE.PlaneGeometry(GRID, GRID).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.55 }), 0, 0, 0);
floor.castShadow = false;
add(new RoundedBoxGeometry(20.6, 1.1, 20.6, 3, 0.35), glossy('#4a2210'), 0, -0.57, 0);

const at = new THREE.Object3D();
function put(mesh, i, x, y, z, turn = 0, sx = 1, sy = sx, sz = sx) {
  at.position.set(x, y, z);
  at.rotation.set(0, turn, 0);
  at.scale.set(sx, sy, sz);
  at.updateMatrix();
  mesh.setMatrixAt(i, at.matrix);
}
const many = (geometry, material, count) => {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
};
const wallMaterial = glossy('#ffffff', { emissive: '#26337a', emissiveIntensity: 0 });
const walls = many(new RoundedBoxGeometry(0.94, 0.8, 0.94, 2, 0.14), wallMaterial, 76);
const knobs = many(new RoundedBoxGeometry(0.52, 0.12, 0.52, 2, 0.05), wallMaterial, 76);
let brick = 0;
for (let i = 0; i < 19; i++) {
  for (const [x, z] of [[i - 9.5, -9.5], [9.5, i - 9.5], [9.5 - i, 9.5], [-9.5, 9.5 - i]]) {
    put(walls, brick, x, 0.3, z);
    put(knobs, brick, x, 0.73, z);
    walls.setColorAt(brick, color(brick % 8 < 4 ? '#6b3417' : '#7d4120'));
    knobs.setColorAt(brick, color('#94552d'));
    brick++;
  }
}

// ---------- the snake ----------
const LONGEST = GRID * GRID;
const chocolate = glossy('#ffffff', { emissive: '#2c3c96', emissiveIntensity: 0 });
const pieces = many(new RoundedBoxGeometry(0.88, 0.62, 0.86, 3, 0.17), chocolate, LONGEST);
const plates = many(new RoundedBoxGeometry(0.52, 0.12, 0.5, 2, 0.05), chocolate, LONGEST);
const joints = many(new RoundedBoxGeometry(0.62, 0.44, 0.62, 2, 0.18), chocolate, LONGEST);
const BROWN = [color('#6b3216'), color('#5a2810')];
const PLATE = color('#93552c');
const JOINT = color('#3a1707');
const GREEN = color('#63c41c');
const headMaterial = glossy('#6b3216', { emissive: '#2c3c96', emissiveIntensity: 0 });
const headGroup = new THREE.Group();
scene.add(headGroup);
add(new RoundedBoxGeometry(1.1, 0.8, 1.06, 4, 0.3), headMaterial, 0.05, 0, 0, headGroup);
add(new RoundedBoxGeometry(0.5, 0.42, 0.8, 3, 0.18), headMaterial, 0.45, -0.12, 0, headGroup);
for (const side of [-1, 1]) add(new THREE.SphereGeometry(0.045, 8, 8), matte('#260d03'), 0.69, 0, side * 0.14, headGroup);
const tongue = add(new RoundedBoxGeometry(0.6, 0.05, 0.16, 2, 0.02), matte('#ff3b6b'), 0.85, -0.18, 0, headGroup);
const eyeMaterial = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.2, emissive: '#ffd65a', emissiveIntensity: 0 });
const eyes = [-1, 1].map((side) => {
  const eye = new THREE.Group();
  eye.position.set(0.2, 0.4, side * 0.29);
  headGroup.add(eye);
  add(new THREE.SphereGeometry(0.27, 20, 16), eyeMaterial, 0, 0, 0, eye);
  eye.pupil = add(new THREE.SphereGeometry(0.15, 14, 12), glossy('#1b0b04', { roughness: 0.1 }), 0.14, 0.1, 0, eye);
  return eye;
});
const glow = canvasTexture(8, 128, (ctx) => {
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 128);
});
const rayMaterial = new THREE.MeshBasicMaterial({ color: '#ffdf8a', alphaMap: glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const rays = eyes.map((eye) => { // from the tip along +x
  const ray = new THREE.Mesh(new THREE.ConeGeometry(1.5, 7, 24, 1, true).translate(0, -3.5, 0).rotateZ(Math.PI / 2 - 0.05), rayMaterial);
  ray.position.copy(eye.position);
  headGroup.add(ray);
  return ray;
});

// ---------- bars, decoys, twinkles ----------
// A flow-pack from the flat artwork: a pillow between two flat ends, with the artwork on both
// sides. Its zigzag edge is the picture's own. The words read from left to right.
const LONG = 2.05;
const WIDE = LONG * 1024 / 2602;
function pack() {
  const front = new THREE.PlaneGeometry(WIDE, LONG, 16, 48);
  const { position } = front.attributes;
  const rise = (from, to, x) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return Math.sqrt(t * (2 - t)); };
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(position.getX(i)) / (WIDE / 2);
    const y = Math.abs(position.getY(i)) / (LONG / 2);
    position.setZ(i, 0.012 + 0.125 * rise(0.05, 0.4, 1 - x) * rise(0.13, 0.24, 1 - y));
  }
  front.computeVertexNormals();
  front.rotateZ(-Math.PI / 2);
  return front;
}
const packFront = pack();
const packBack = packFront.clone().rotateY(Math.PI); // turned, and never mirrored
const PAPER = new THREE.Color(1.03, 1.08, 1.27);
const pictures = new THREE.TextureLoader();
function wrapper(name) {
  const map = pictures.load(`${name}.webp`, (texture) => renderer.initTexture(texture)); // now, and not in the middle of a game
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // PAPER makes up for the colour of the daylight, so that the artwork keeps its own colours.
  return new THREE.MeshLambertMaterial({ color: PAPER, map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0, alphaTest: 0.5, alphaToCoverage: true, toneMapped: false }); // a shine would whiten it
}
function addPack(material, parent) {
  return [packFront, packBack].map((side) => add(side, material, 0, 0, 0, parent));
}
const barMaterials = FLAVORS.map(({ id }) => wrapper(WRAPPERS[id]));
const packs = (count, material) => Array.from({ length: count }, () => {
  const group = new THREE.Group();
  group.sides = addPack(material, group);
  scene.add(group);
  return group;
});
const barPacks = packs(3, barMaterials[0]);
const halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.74, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
scene.add(halo);
const decoyMaterial = wrapper('wrapper-decoy');
const fakes = packs(8, decoyMaterial);
const starTexture = canvasTexture(64, 64, (ctx) => {
  ctx.fillStyle = '#ffe9a3';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const r = i % 2 ? 7 : 31; ctx.lineTo(32 + Math.sin(i * Math.PI / 4) * r, 32 - Math.cos(i * Math.PI / 4) * r); }
  ctx.fill();
});
const twinkles = Array.from({ length: barPacks.length + fakes.length }, () => {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture, transparent: true, depthWrite: false }));
  scene.add(sprite);
  return sprite;
});

// ---------- crumbs ----------
const crumbs = [];
const crumbMesh = many(new RoundedBoxGeometry(1, 1, 1, 1, 0.2), glossy('#ffffff'), 160);
function burst(x, z, colours, count, force) {
  for (let i = 0; i < count && crumbs.length < 160; i++) {
    const way = Math.random() * Math.PI * 2;
    const speed = force * (0.4 + Math.random());
    crumbs.push({ x, y: 0.6, z, vx: Math.cos(way) * speed, vy: 3 + Math.random() * force, vz: Math.sin(way) * speed, size: 0.1 + Math.random() * 0.17, life: 0.7 + Math.random() * 0.6, colour: color(colours[i % colours.length]) });
  }
}

// ---------- the game ----------
const said = {}; // the last line of each kind, which must not come twice in a row
class Game3D extends NightGame {
  resize() {}
  say(kind) {
    const key = `feastables_snake_said_${kind}`;
    try { said[kind] ??= localStorage.getItem(key); } catch { /* it is not kept */ }
    const lines = JOKES[kind].filter((line) => line !== said[kind]);
    said[kind] = lines[Math.floor(Math.random() * lines.length)];
    try { localStorage.setItem(key, said[kind]); } catch { /* it is not kept */ }
    return said[kind];
  }
  _step() {
    const { nights } = this;
    super._step();
    // The owl calls at nightfall, and in about every other night once more.
    if (this.nights > nights) this.hoot = this.ticks + (Math.random() < 0.5 ? (6000 + Math.random() * 5000) / this.getStepMs() : Infinity);
    if (this.night && this.state === 'running' && this.ticks >= this.hoot) { this.hoot = Infinity; this.audio.owl(0.45); }
  }
  _spawnEatEffects(x, y, flavor, points) {
    burst(x - MID + 0.5, y - MID + 0.5, flavor.crumbs, 18, 4.5);
    this.popups.push({ at: new THREE.Vector3(x - MID + 0.5, 1, y - MID + 0.5), y: 0, text: `+${points}`, color: '#fff8e7', life: 0.9, maxLife: 0.9 });
  }
  _triggerGameOver(cleared) {
    this.fall = null;
    super._triggerGameOver(cleared);
    this.particles = [];
  }
  _render() { draw(this); }
}

const view = { place: new THREE.Vector3(0, 20, 20), look: new THREE.Vector3(), x: 0, y: 0, slow: 0, last: performance.now() };
const scales = new WeakMap(); // how much of a bar or decoy shows, for a soft pop
const labels = new Map();
const spot = new THREE.Vector3();
const want = { place: new THREE.Vector3(), look: new THREE.Vector3() };

const HUD = 90; // how high the score and the time bar are
const LOGOS = 2.45; // how wide both logos are together, for their height
const TILT = 0.98;
const isWide = () => innerWidth >= 900 && innerWidth > innerHeight;
let fitted = 40;
let boardTop = 0;

// How far a camera of this tilt must be for the board to fit under the score and the logos.
function fit() {
  const { innerWidth: width, innerHeight: height } = window;
  renderer.setPixelRatio(Math.min(devicePixelRatio, view.low ? 1.25 : 2));
  renderer.setSize(width, height, false);
  camera.clearViewOffset();
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const top = 1 - 2 * (isWide() ? 118 : HUD + 66) / height;
  for (fitted = 18; fitted < 90; fitted += 0.5) {
    camera.position.set(0, Math.sin(TILT) * fitted, Math.cos(TILT) * fitted);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    if ([[-10, -10], [10, -10], [-10, 10], [10, 10]].every(([x, z]) => {
      spot.set(x, 0.5, z).project(camera);
      return Math.abs(spot.x) < 0.985 && spot.y < top && spot.y > -0.94;
    })) break;
  }
  boardTop = (1 - spot.set(-10, 0.8, -10).project(camera).y) / 2 * height;
  arrange();
}
addEventListener('resize', fit);

// Where the logos are, and what is left for the game: `zone`.
const zone = { top: 0, bottom: 0, right: 0 };
function arrange() {
  const menu = $('menu').hidden ? 0 : $('menu').offsetHeight;
  const wide = isWide();
  const close = chosen.camera === 'B';
  Object.assign(zone, { top: 0, bottom: innerHeight, right: innerWidth });
  let [top, high] = [14, 96];
  if (wide) {
    if (menu) zone.right = $('menu').offsetLeft;
    if (close && game.state !== 'idle') zone.top = 118;
  } else {
    const room = menu ? [8, innerHeight - menu] : [HUD, close ? HUD + 88 : boardTop];
    high = Math.max(40, Math.min(110, room[1] - room[0] - 16, (innerWidth - 24) / LOGOS));
    top = menu ? 14 : (room[0] + room[1] - high) / 2;
    zone.top = top + high + 8;
    if (menu) zone.bottom = innerHeight - menu;
  }
  $('logos').style.cssText = `top: ${top}px; height: ${high}px`;
  $('logos').classList.toggle('wide', wide);
  document.body.classList.toggle('menu', Boolean(menu));
  // Close by, the board is larger than the screen, and must not go behind the score and the logos.
  const mask = close && game.state !== 'idle' ? `linear-gradient(transparent ${zone.top - 4}px, #000 ${zone.top + 14}px)` : '';
  $('canvas').style.maskImage = $('canvas').style.webkitMaskImage = mask;
}

function aim(game, head, dt) {
  const playing = game.state !== 'idle';
  let [x, y] = [0, 0]; // how far the middle of the picture moves
  if (!playing) {
    const turn = game.elapsedTime * (still ? 0 : 0.14);
    const far = fitted * 0.92 / Math.min(1, isWide() ? zone.right / innerHeight / 1.4 : (zone.bottom - zone.top) / innerWidth / 0.66);
    want.place.set(Math.sin(turn) * far * 0.75, far * 0.62, Math.cos(turn) * far * 0.75);
    want.look.set(0, 0, 0);
    [x, y] = [(zone.right - innerWidth) / 2, (zone.top + zone.bottom - innerHeight) / 2];
  } else if (chosen.camera === 'A') {
    want.place.set(0, Math.sin(TILT) * fitted, Math.cos(TILT) * fitted);
    want.look.set(0, 0, 0);
  } else {
    const far = Math.min(fitted * 0.62, 30);
    const [side, deep] = [head.x * 0.85, head.z * 0.85];
    want.place.set(side, Math.sin(0.95) * far, deep + Math.cos(0.95) * far);
    want.look.set(side, 0, deep);
    y = zone.top / 2;
  }
  const ease = view.jump ? 1 : Math.min(1, dt * 4.5);
  view.jump = false;
  view.place.lerp(want.place, ease);
  view.look.lerp(want.look, ease);
  view.x = mix(view.x, x, ease);
  view.y = mix(view.y, y, ease);
  camera.setViewOffset(innerWidth, innerHeight, -view.x, -view.y, innerWidth, innerHeight);
  camera.position.copy(view.place);
  if (game.shakeTime > 0 && !still) {
    const by = game.shakeIntensity * game.shakeTime * 0.12;
    camera.position.x += (Math.random() - 0.5) * by;
    camera.position.y += (Math.random() - 0.5) * by;
  }
  camera.lookAt(view.look);
}

function draw(game) {
  const now = performance.now();
  const real = (now - view.last) / 1000;
  const dt = Math.min(0.1, real);
  view.last = now;
  measure(game, real);

  const dark = game.shown;
  const alpha = ['running', 'paused'].includes(game.state) ? Math.min(1, game.accumulator / game.getStepMs()) : 1;
  const points = game._getInterpolatedPoints(1, alpha).map(({ x, y }) => ({ x: x - MID, z: y - MID }));
  const step = DIR_VECTORS[game.direction];
  const facing = Math.atan2(step.y, step.x);
  const head = { ...points[0], angle: facing };
  aim(game, head, dt);
  drawSky(dark);
  drawSnake(game, points, head, dark, dt);
  drawBars(game, head, dark, dt);
  drawCrumbs(dt);
  drawLabels(game);
  drawArrows(game);

  pool.position.set(head.x, 9, head.z);
  pool.target.position.set(head.x, 0, head.z);
  pool.intensity = dark * 2.6;
  const [x, z] = [Math.cos(game.beamAngle), Math.sin(game.beamAngle)];
  beam.position.set(head.x - x * 0.6, 2.4, head.z - z * 0.6);
  beam.target.position.set(head.x + x * 6, 0, head.z + z * 6);
  beam.intensity = dark * 4;
  renderer.render(scene, camera);
}

function drawSky(dark) {
  $('dark').style.opacity = dark * 0.86;
  shadow.material.opacity = 0.3 * (1 - dark);
  hemi.intensity = mix(1.1, 0.02, dark);
  sun.intensity = mix(2.3, 0, dark);
  scene.environmentIntensity = mix(0.55, 0.012, dark);
  chocolate.emissiveIntensity = headMaterial.emissiveIntensity = dark * 0.09;
  wallMaterial.emissiveIntensity = dark * 0.2;
  eyeMaterial.emissiveIntensity = dark * 2.2;
  for (const pack of [...barMaterials, decoyMaterial]) pack.emissiveIntensity = dark * 0.3; // the headlights are weaker than the sun, above all at their edge
  rayMaterial.opacity = dark * 0.3;
  rays.forEach((ray) => { ray.visible = dark > 0; });
}

const tint = new THREE.Color();
function drawSnake(game, points, head, dark, dt) {
  const time = game.elapsedTime;
  const sick = Math.min(0.75, game.sick);
  if (game.state === 'gameover' && !still) return shatter(game, points, head, dt);
  const paint = (mesh, i, base) => mesh.setColorAt(i, tint.copy(base).lerp(GREEN, sick));
  const count = points.length;
  let joint = 0;
  for (let i = 1; i < count; i++) {
    const [p, next] = [points[i], points[i - 1]];
    const turn = -Math.atan2(next.z - p.z, next.x - p.x);
    const fat = Math.max(0, ...game.bulges.map((b) => 1 - Math.abs(b - i) / 1.4));
    const size = (i === count - 1 ? 0.68 : 1 - i / count * 0.12) * (1 + fat * 0.42);
    const y = 0.33 * size + (still ? 0 : Math.abs(Math.sin(i * 0.7 - time * 7)) * 0.07);
    put(pieces, i - 1, p.x, y, p.z, turn, Math.min(size, 1.1), size, size);
    put(plates, i - 1, p.x, y + 0.33 * size, p.z, turn, size);
    paint(pieces, i - 1, BROWN[i % 2]);
    paint(plates, i - 1, PLATE);
    put(joints, joint, (p.x + next.x) / 2, 0.28, (p.z + next.z) / 2, turn, 0.95);
    paint(joints, joint++, JOINT);
  }
  for (const [mesh, n] of [[pieces, count - 1], [plates, count - 1], [joints, joint]]) finish(mesh, n);

  const squash = 1 + game.eatPulse * 0.22;
  headGroup.position.set(head.x, 0.48 + (still ? 0 : Math.sin(time * 7) * 0.03), head.z);
  headGroup.rotation.set(0, -game.beamAngle, 0);
  headGroup.scale.set(squash, 2 - squash, squash);
  headMaterial.color.copy(BROWN[0]).lerp(GREEN, sick);
  const panic = game.state === 'running' && game._danger();
  const blink = time % 4.2 > 4.08 && !panic && dark < 0.5;
  // By day the eyes follow the bar. At night that would give it away.
  let look = 0;
  if (dark < 0.5 && game.food) look = Math.atan2(game.food.y - MID + 0.5 - head.z, game.food.x - MID + 0.5 - head.x) - game.beamAngle;
  eyes.forEach((eye) => {
    eye.scale.set(panic ? 1.35 : 1, blink ? 0.12 : panic ? 1.35 : 1, panic ? 1.35 : 1);
    eye.pupil.position.set(Math.cos(look) * 0.13, 0.13, Math.sin(look) * 0.13);
    eye.pupil.scale.setScalar(panic ? 0.55 : 1);
    eye.pupil.visible = dark < 0.6;
  });
  const near = game.food && dark < 0.5 && Math.hypot(game.food.x - MID + 0.5 - head.x, game.food.y - MID + 0.5 - head.z) < 3.8;
  tongue.visible = near && game.state === 'running' && Math.sin(time * 18) > -0.2;
}
function finish(mesh, count) {
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

// The snake is a chocolate bar, so it breaks like one.
function shatter(game, points, head, dt) {
  game.fall ??= points.map((p, i) => ({
    x: p.x, y: 0.4, z: p.z, turn: 0, size: 1,
    vx: (Math.random() - 0.5) * 6 - Math.cos(head.angle) * 2, vy: 4 + Math.random() * 5 + (i ? 0 : 3), vz: (Math.random() - 0.5) * 6 - Math.sin(head.angle) * 2, spin: (Math.random() - 0.5) * 14,
  }));
  game.fall.forEach((p, i) => {
    p.vy -= 20 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.turn += p.spin * dt;
    if (p.y < 0.33) { p.y = 0.33; p.vy *= -0.42; p.vx *= 0.7; p.vz *= 0.7; p.spin *= 0.6; }
    if (i) {
      put(pieces, i - 1, p.x, p.y, p.z, p.turn);
      put(plates, i - 1, p.x, p.y + 0.33, p.z, p.turn);
    } else {
      headGroup.position.set(p.x, p.y + 0.12, p.z);
      headGroup.rotation.set(0, p.turn - game.beamAngle, 0);
      headGroup.scale.setScalar(1);
    }
  });
  eyes.forEach((eye, i) => { // dizzy
    eye.pupil.visible = true;
    eye.pupil.position.set(Math.cos(game.elapsedTime * 9 + i) * 0.13, 0.13, Math.sin(game.elapsedTime * 9 + i) * 0.13);
  });
  tongue.visible = true;
  finish(pieces, points.length - 1);
  finish(plates, points.length - 1);
  finish(joints, 0);
}

function drawBars(game, head, dark, dt) {
  const time = game.elapsedTime;
  const lit = (x, z) => {
    const [dx, dz] = [x - head.x, z - head.z];
    const far = Math.hypot(dx, dz);
    const off = Math.atan2(dz, dx) - game.beamAngle;
    return far <= LIGHT.circle + 0.3 || (far <= LIGHT.beam && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < LIGHT.spread);
  };
  // In the dark neither a bar nor a decoy is drawn at all: only the same twinkle.
  const show = (thing, group, i) => {
    const [x, z] = [thing.x - MID + 0.5, thing.y - MID + 0.5];
    const seen = dark < 0.85 || lit(x, z);
    const size = mix(scales.get(thing) ?? 0, seen ? 1 : 0, Math.min(1, dt * 16));
    scales.set(thing, size);
    group.visible = size > 0.03;
    group.position.set(x, 0.82 + Math.sin(time * 4 + i) * 0.1, z);
    group.rotation.set(-0.8, Math.atan2(camera.position.x - view.look.x, camera.position.z - view.look.z), 0.42 + Math.sin(time * 2.4 + i) * 0.12, 'YXZ');
    group.scale.setScalar(size);
    const star = twinkles[i];
    star.visible = !seen;
    star.position.set(x, 0.6, z);
    star.scale.setScalar(0.85 + 0.35 * Math.sin(time * 4 + thing.x * 7 + thing.y * 3));
  };
  [...barPacks, ...fakes].forEach((group) => { group.visible = false; });
  twinkles.forEach((star) => { star.visible = false; });
  game.bars.forEach((bar, i) => {
    show(bar, barPacks[i], i);
    barPacks[i].sides.forEach((side) => { side.material = barMaterials[bar.flavorIndex]; });
  });
  const [bar] = game.bars; // by day the only one
  halo.visible = dark < 0.5;
  halo.position.set(bar.x - MID + 0.5, 0.03, bar.y - MID + 0.5);
  halo.scale.setScalar(1 + Math.sin(time * 6) * 0.12);
  halo.material.color.set(FLAVORS[bar.flavorIndex].accent);
  halo.material.opacity = 0.55 * Math.max(0, 1 - dark * 2);
  game.decoys.forEach((decoy, i) => {
    show(decoy, fakes[i], barPacks.length + i);
    fakes[i].rotation.z += Math.sin(time * 15 + i) * 0.08;
  });
}

function drawCrumbs(dt) {
  for (let i = crumbs.length - 1; i >= 0; i--) {
    const c = crumbs[i];
    c.life -= dt;
    if (c.life <= 0) { crumbs.splice(i, 1); continue; }
    c.vy -= 18 * dt;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    if (c.y < c.size / 2) { c.y = c.size / 2; c.vy *= -0.4; c.vx *= 0.6; c.vz *= 0.6; }
  }
  crumbs.forEach((c, i) => {
    put(crumbMesh, i, c.x, c.y, c.z, c.life * 9, c.size * Math.min(1, c.life * 4));
    crumbMesh.setColorAt(i, c.colour);
  });
  finish(crumbMesh, crumbs.length);
}

function drawLabels(game) {
  for (const [pop, label] of labels) if (!game.popups.includes(pop)) { label.remove(); labels.delete(pop); }
  for (const pop of game.popups) {
    if (!labels.has(pop)) {
      const label = Object.assign(document.createElement('div'), { className: 'pop', textContent: pop.text });
      label.style.color = pop.color;
      $('pops').append(label);
      labels.set(pop, label);
    }
    const age = 1 - pop.life / pop.maxLife;
    spot.copy(pop.at).project(camera);
    const x = Math.min(innerWidth - 40, Math.max(40, (spot.x + 1) / 2 * innerWidth));
    const label = labels.get(pop);
    label.style.transform = `translate(${x}px, ${(1 - spot.y) / 2 * innerHeight - 20 - age * 50}px) translate(-50%, -50%) scale(${Math.min(1.15, 0.5 + age * 5)})`;
    label.style.opacity = Math.min(1, (1 - age) * 2.5);
  }
}

// To the nearest things that the camera does not show. At night a decoy has the same arrow as a bar.
const arrows = Array.from({ length: 4 }, () => {
  const arrow = Object.assign(document.createElement('div'), { className: 'arrow' });
  $('pops').append(arrow);
  return arrow;
});
function drawArrows(game) {
  const [head] = game.snake;
  const far = (thing) => Math.hypot(thing.x - head.x, thing.y - head.y);
  const [middle, halfWide, halfHigh] = [(zone.top + innerHeight) / 2, innerWidth / 2 - 30, (innerHeight - zone.top) / 2 - 36];
  const hidden = (game.state === 'running' ? [...game.bars, ...game.decoys] : []).map((thing) => {
    spot.set(thing.x - MID + 0.5, 0.6, thing.y - MID + 0.5).project(camera);
    return { x: spot.x * innerWidth / 2, y: (1 - spot.y) / 2 * innerHeight - middle, far: far(thing) };
  }).filter(({ x, y }) => Math.abs(x) > innerWidth / 2 - 4 || Math.abs(y) > halfHigh + 32).sort((a, b) => a.far - b.far);
  arrows.forEach((arrow, i) => {
    arrow.hidden = !hidden[i];
    if (!hidden[i]) return;
    const { x, y } = hidden[i];
    const by = Math.min(1, halfWide / Math.abs(x || 1), halfHigh / Math.abs(y || 1));
    arrow.style.transform = `translate(${innerWidth / 2 + x * by}px, ${middle + y * by}px) translate(-50%, -50%) rotate(${Math.atan2(y, x)}rad)`;
  });
}

// A lighter picture on a phone that cannot keep up.
function measure(game, real) {
  if (game.state !== 'running' || real > 0.5) return;
  view.slow = real > 0.024 ? view.slow + 1 : Math.max(0, view.slow - 1);
  if (view.slow > 45 && !view.low) {
    view.low = true;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    renderer.setSize(innerWidth, innerHeight, false);
  }
}

// ---------- the page ----------
let quiet;
globalThis.shout = (text) => {
  $('pad').textContent = text;
  clearTimeout(quiet);
  quiet = setTimeout(() => { $('pad').textContent = ''; }, 2000);
};
globalThis.showClock = ({ night, left, of }, dark, state) => {
  $('clock').className = night ? 'night' : '';
  $('fill').style.transform = `scaleX(${Math.min(1, left / of)})`;
  $('when').textContent = Math.ceil(Math.min(left, of) / 1000);
  $('double').hidden = !night || state === 'gameover';
};

const chosen = { difficulty: 'medium', camera: 'A' };
const audio = new FileAudio(SOUNDS);
audio.nightfall = () => audio.owl();
const game = new Game3D({ getContext: () => null }, audio, {
  onScoreChange(score) { $('score').textContent = score; },
  onStateChange(state) { $('pause').disabled = state !== 'running'; },
  onGameOver({ score, barsEaten }) {
    audio.stopMusic();
    setTimeout(() => openMenu('წაგება', game.joke, [['ქულა', score], ['ფილა', barsEaten], ['ღამე', game.nights]]), 1500);
  },
});
window.nightGame = game;
window.stage = { scene, camera, renderer, barPacks, barMaterials, fakes, decoyMaterial, twinkles, zone }; // for the tests
fit();
view.jump = true;

function openMenu(title, joke, stats) {
  $('title').textContent = title;
  $('joke').textContent = joke ?? '';
  $('joke').hidden = !joke;
  $('stats').hidden = !stats;
  $('stats').innerHTML = (stats ?? []).map(([name, value]) => `<span><b>${value}</b>${name}</span>`).join('');
  $('resume').hidden = game.state !== 'paused';
  $('start').textContent = game.state === 'idle' ? 'თამაშის დაწყება' : 'თავიდან თამაში';
  $('menu').hidden = false;
  arrange();
}
for (const group of Object.keys(chosen)) {
  const choose = (value) => {
    chosen[group] = value;
    for (const button of $(group).children) button.setAttribute('aria-pressed', button.dataset.v === value);
  };
  $(group).addEventListener('click', ({ target }) => { if (target.dataset.v) choose(target.dataset.v); });
  choose(chosen[group]);
}

// The game stands still until the last word is over.
let counting;
function countdown(then) {
  $('menu').hidden = true;
  $('hud').hidden = false;
  arrange();
  const words = ['ერთი', 'ორი', 'წავიდა!'];
  const next = () => {
    const word = words.shift();
    $('count').hidden = !word;
    if (!word) { clearInterval(counting); then?.(); game.togglePause(); return; }
    $('count').replaceChildren(Object.assign(document.createElement('span'), { textContent: word }));
    audio.playTone(words.length ? 440 : 880, words.length ? 0.12 : 0.35, 'square', 0.07);
  };
  clearInterval(counting);
  counting = setInterval(next, 1000);
  next();
}
$('start').addEventListener('click', () => {
  audio.startMusic({ fresh: true });
  game.setDifficulty(chosen.difficulty);
  view.slow = 0;
  game.start({ random: Math.random, step() {}, finish() {} }); // no leaderboard
  game.state = 'paused';
  countdown(() => shout(matchMedia('(pointer: coarse)').matches ? 'გაუსვი თითი სადაც გინდა' : 'მართე ისრებით'));
});
function pause() {
  clearInterval(counting);
  $('count').hidden = true;
  if (game.state === 'running') game.togglePause();
  if (game.state !== 'paused') return;
  audio.stopMusic();
  openMenu('პაუზა');
}
$('pause').addEventListener('click', pause);
$('resume').addEventListener('click', () => countdown(() => audio.startMusic()));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('music').addEventListener('click', () => {
  audio.setMusic(!audio.musicEnabled);
  showSound();
});
$('sound').addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  showSound();
});
function showSound() {
  $('music').setAttribute('aria-pressed', audio.musicEnabled);
  $('sound').setAttribute('aria-pressed', !audio.muted);
  $('waves').style.display = audio.muted ? 'none' : '';
  $('cross').style.display = audio.muted ? '' : 'none';
}
showSound();
// Phones allow sound from the first touch on.
const FIRST = ['touchend', 'click', 'keydown'];
function firstTouch() {
  FIRST.forEach((type) => document.removeEventListener(type, firstTouch, true));
  audio.startMusic();
}
FIRST.forEach((type) => document.addEventListener(type, firstTouch, true));

let begun;
document.addEventListener('touchstart', ({ touches: [t] }) => { begun = t; }, { passive: true });
document.addEventListener('touchmove', (event) => {
  if (game.state !== 'running') return;
  event.preventDefault();
  const [t] = event.touches;
  const [x, y] = [t.clientX - begun.clientX, t.clientY - begun.clientY];
  if (Math.max(Math.abs(x), Math.abs(y)) < 20) return;
  game.queueDirection(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'RIGHT' : 'LEFT') : (y > 0 ? 'DOWN' : 'UP'));
  begun = t;
}, { passive: false });
const KEYS = { ArrowUp: 'UP', KeyW: 'UP', ArrowDown: 'DOWN', KeyS: 'DOWN', ArrowLeft: 'LEFT', KeyA: 'LEFT', ArrowRight: 'RIGHT', KeyD: 'RIGHT' };
addEventListener('keydown', (event) => {
  if (game.state !== 'running') return;
  if (KEYS[event.code]) { event.preventDefault(); if (!event.repeat) game.queueDirection(KEYS[event.code]); }
  if (event.code === 'KeyP' || event.code === 'Escape') pause();
});

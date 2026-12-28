// The board, the snake and the night in 3D. It draws what the engine in game.js
// has, and what happens there comes in through the functions at the end.
import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const { FLAVORS, DIR_VECTORS } = window;
const $ = (id) => document.getElementById(id);
const LIGHT = { circle: 4, beam: 8, spread: 0.42 }; // the headlights, in squares
const DUSK = 2500;
const DAWN = 900;
const GRID = 18;
const MID = GRID / 2;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = THREE.MathUtils.lerp;
const color = (hex) => new THREE.Color(hex);

// ---------- the world ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('game-canvas'), alpha: true, antialias: true, powerPreference: 'high-performance' });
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
  const map = pictures.load(`assets/bars/${name}.webp`, (texture) => renderer.initTexture(texture)); // now, and not in the middle of a game
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // PAPER makes up for the colour of the daylight, so that the artwork keeps its own colours.
  return new THREE.MeshLambertMaterial({ color: PAPER, map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0, alphaTest: 0.5, alphaToCoverage: true, toneMapped: false }); // a shine would whiten it
}
function addPack(material, parent) {
  return [packFront, packBack].map((side) => add(side, material, 0, 0, 0, parent));
}
const barMaterials = FLAVORS.map(({ id }) => wrapper(id));
const packs = (count, material) => Array.from({ length: count }, () => {
  const group = new THREE.Group();
  group.sides = addPack(material, group);
  scene.add(group);
  return group;
});
const barPacks = packs(3, barMaterials[0]);
const halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.74, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
scene.add(halo);
const decoyMaterial = wrapper('decoy');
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

// ---------- the picture ----------
let game; // the engine
let onFrame;
let closeUp = false; // the camera
// What only the picture knows about the run.
const fx = { time: 0, dark: 0, sick: 0, pulse: 0, shake: 0, shakeBy: 0, beam: 0, bulges: [], pops: [], fall: null };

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

// Where the logos are, and what is left for the game: `zone`.
const zone = { top: 0, bottom: 0, right: 0 };
export function arrange() {
  const menu = $('menu').hidden ? 0 : $('menu').offsetHeight;
  const wide = isWide();
  const close = closeUp;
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
  Object.assign($('logos').style, { top: `${top}px`, height: `${high}px` });
  $('logos').classList.toggle('wide', wide);
  document.body.classList.toggle('menu', Boolean(menu));
  // Close by, the board is larger than the screen, and must not go behind the score and the logos.
  const mask = close && game.state !== 'idle' ? `linear-gradient(transparent ${zone.top - 4}px, #000 ${zone.top + 14}px)` : '';
  $('game-canvas').style.maskImage = $('game-canvas').style.webkitMaskImage = mask;
}

function aim(head, dt) {
  const playing = game.state !== 'idle';
  let [x, y] = [0, 0]; // how far the middle of the picture moves
  if (!playing) {
    const turn = fx.time * (still ? 0 : 0.14);
    // Small enough for what the menu leaves free, but not lost in the distance behind a tall one.
    const room = isWide() ? zone.right / innerHeight / 1.4 : (zone.bottom - zone.top) / innerWidth / 0.66;
    const far = fitted * 0.92 / Math.min(1, Math.max(0.6, room));
    want.place.set(Math.sin(turn) * far * 0.75, far * 0.62, Math.cos(turn) * far * 0.75);
    want.look.set(0, 0, 0);
    [x, y] = [(zone.right - innerWidth) / 2, (zone.top + zone.bottom - innerHeight) / 2];
  } else if (!closeUp) {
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
  if (fx.shake > 0 && !still) {
    const by = fx.shakeBy * fx.shake * 0.12;
    camera.position.x += (Math.random() - 0.5) * by;
    camera.position.y += (Math.random() - 0.5) * by;
  }
  camera.lookAt(view.look);
}

// How dark it is: slowly at dusk, and at once in the morning.
function darkness() {
  if (game.state === 'idle') return 0;
  const { night, left, of } = game.clock(game.ticks + game.accumulator / game.getStepMs());
  if (night) return 1;
  if (left < DUSK) return (1 - left / DUSK) ** 1.6;
  return game.nights > 0 && of - left < DAWN ? 1 - (of - left) / DAWN : 0;
}

function passTime(dt) {
  fx.time += dt;
  fx.sick = Math.max(0, fx.sick - dt);
  fx.pulse = Math.max(0, fx.pulse - dt * 4.5);
  fx.shake = Math.max(0, fx.shake - dt);
  fx.bulges = fx.bulges.map((at) => at + dt * 13).filter((at) => at < game.snake.length + 2);
  for (const pop of fx.pops) pop.life -= dt;
  fx.pops = fx.pops.filter((pop) => pop.life > 0);
  // After the end it gets light, and shows what everything was.
  fx.dark = game.state === 'gameover' ? Math.max(0, fx.dark - dt * 2.5) : darkness();
  const { x, y } = DIR_VECTORS[game.direction];
  const turn = Math.atan2(y, x) - fx.beam;
  fx.beam += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 16);
}

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const real = (now - view.last) / 1000;
  const dt = Math.min(0.1, real);
  view.last = now;
  game.update(dt);
  passTime(dt);
  measure(real);
  onFrame();

  const { dark } = fx;
  const alpha = ['running', 'paused'].includes(game.state) ? Math.min(1, game.accumulator / game.getStepMs()) : 1;
  const points = game.snake.map((part, i) => {
    const before = game.prevSnake[i] ?? part;
    return { x: mix(before.x, part.x, alpha) + 0.5 - MID, z: mix(before.y, part.y, alpha) + 0.5 - MID };
  });
  const [head] = points;
  aim(head, dt);
  drawSky(dark);
  drawSnake(points, head, dark, dt);
  drawBars(head, dark, dt);
  drawCrumbs(dt);
  drawLabels();
  drawArrows();

  pool.position.set(head.x, 9, head.z);
  pool.target.position.set(head.x, 0, head.z);
  pool.intensity = dark * 2.6;
  const [x, z] = [Math.cos(fx.beam), Math.sin(fx.beam)];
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
function drawSnake(points, head, dark, dt) {
  const time = fx.time;
  const sick = Math.min(0.75, fx.sick);
  if (game.state === 'gameover' && !still) return shatter(points, dt);
  const paint = (mesh, i, base) => mesh.setColorAt(i, tint.copy(base).lerp(GREEN, sick));
  const count = points.length;
  let joint = 0;
  for (let i = 1; i < count; i++) {
    const [p, next] = [points[i], points[i - 1]];
    const turn = -Math.atan2(next.z - p.z, next.x - p.x);
    const fat = Math.max(0, ...fx.bulges.map((b) => 1 - Math.abs(b - i) / 1.4));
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

  const squash = 1 + fx.pulse * 0.22;
  headGroup.position.set(head.x, 0.48 + (still ? 0 : Math.sin(time * 7) * 0.03), head.z);
  headGroup.rotation.set(0, -fx.beam, 0);
  headGroup.scale.set(squash, 2 - squash, squash);
  headMaterial.color.copy(BROWN[0]).lerp(GREEN, sick);
  const panic = game.state === 'running' && inDanger();
  const blink = time % 4.2 > 4.08 && !panic && dark < 0.5;
  // By day the eyes follow the bar. At night that would give it away.
  const [bar] = dark < 0.5 ? game.bars : [];
  const toBar = bar && { x: bar.x - MID + 0.5 - head.x, z: bar.y - MID + 0.5 - head.z };
  const look = bar ? Math.atan2(toBar.z, toBar.x) - fx.beam : 0;
  eyes.forEach((eye) => {
    eye.scale.set(panic ? 1.35 : 1, blink ? 0.12 : panic ? 1.35 : 1, panic ? 1.35 : 1);
    eye.pupil.position.set(Math.cos(look) * 0.13, 0.13, Math.sin(look) * 0.13);
    eye.pupil.scale.setScalar(panic ? 0.55 : 1);
    eye.pupil.visible = dark < 0.6;
  });
  tongue.visible = Boolean(bar) && Math.hypot(toBar.x, toBar.z) < 3.8 && game.state === 'running' && Math.sin(time * 18) > -0.2;
}
function finish(mesh, count) {
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

// A wall or the snake itself is one or two squares ahead.
function inDanger() {
  const [head] = game.snake;
  const { x, y } = DIR_VECTORS[game.direction];
  return [1, 2].some((far) => {
    const at = { x: head.x + x * far, y: head.y + y * far };
    return Math.min(at.x, at.y) < 0 || Math.max(at.x, at.y) >= GRID
      || game.snake.slice(0, -far).some((part) => part.x === at.x && part.y === at.y);
  });
}

// The snake is a chocolate bar, so it breaks like one.
function shatter(points, dt) {
  const { x, y } = DIR_VECTORS[game.direction];
  fx.fall ??= points.map((p, i) => ({
    x: p.x, y: 0.4, z: p.z, turn: 0, size: 1,
    vx: (Math.random() - 0.5) * 6 - x * 2, vy: 4 + Math.random() * 5 + (i ? 0 : 3), vz: (Math.random() - 0.5) * 6 - y * 2, spin: (Math.random() - 0.5) * 14,
  }));
  fx.fall.forEach((p, i) => {
    p.vy -= 20 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.turn += p.spin * dt;
    if (p.y < 0.33) { p.y = 0.33; p.vy *= -0.42; p.vx *= 0.7; p.vz *= 0.7; p.spin *= 0.6; }
    if (i) {
      put(pieces, i - 1, p.x, p.y, p.z, p.turn);
      put(plates, i - 1, p.x, p.y + 0.33, p.z, p.turn);
    } else {
      headGroup.position.set(p.x, p.y + 0.12, p.z);
      headGroup.rotation.set(0, p.turn - fx.beam, 0);
      headGroup.scale.setScalar(1);
    }
  });
  eyes.forEach((eye, i) => { // dizzy
    eye.pupil.visible = true;
    eye.pupil.position.set(Math.cos(fx.time * 9 + i) * 0.13, 0.13, Math.sin(fx.time * 9 + i) * 0.13);
  });
  tongue.visible = true;
  finish(pieces, points.length - 1);
  finish(plates, points.length - 1);
  finish(joints, 0);
}

function drawBars(head, dark, dt) {
  const time = fx.time;
  const lit = (x, z) => {
    const [dx, dz] = [x - head.x, z - head.z];
    const far = Math.hypot(dx, dz);
    const off = Math.atan2(dz, dx) - fx.beam;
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
  halo.visible = Boolean(bar) && dark < 0.5;
  if (halo.visible) {
    halo.position.set(bar.x - MID + 0.5, 0.03, bar.y - MID + 0.5);
    halo.scale.setScalar(1 + Math.sin(time * 6) * 0.12);
    halo.material.color.set(FLAVORS[bar.flavorIndex].accent);
    halo.material.opacity = 0.55 * (1 - dark * 2);
  }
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

const POP = 0.9; // seconds
function drawLabels() {
  for (const [pop, label] of labels) if (!fx.pops.includes(pop)) { label.remove(); labels.delete(pop); }
  for (const pop of fx.pops) {
    if (!labels.has(pop)) {
      const label = Object.assign(document.createElement('div'), { className: 'pop', textContent: pop.text });
      label.style.color = pop.color;
      $('pops').append(label);
      labels.set(pop, label);
    }
    const age = 1 - pop.life / POP;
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
function drawArrows() {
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
function measure(real) {
  if (game.state !== 'running' || real > 0.5) return;
  view.slow = real > 0.024 ? view.slow + 1 : Math.max(0, view.slow - 1);
  if (view.slow > 45 && !view.low) {
    view.low = true;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    renderer.setSize(innerWidth, innerHeight, false);
  }
}

// ---------- for the page ----------
// Starts to draw the game, and calls `each` for every picture.
export function show(engine, each) {
  [game, onFrame] = [engine, each];
  fit();
  view.jump = true;
  addEventListener('resize', fit);
  new ResizeObserver(arrange).observe($('menu'));
  requestAnimationFrame(frame);
}
export function setCamera(close) {
  closeUp = close;
  if (game) arrange();
}
export function startRun() {
  Object.assign(fx, { dark: 0, sick: 0, pulse: 0, shake: 0, bulges: [], pops: [], fall: null });
  view.slow = 0;
  view.jump = true; // the board is there from the first word of the countdown
}
function pop({ x, y }, text, colour, crumbColours) {
  const at = new THREE.Vector3(x - MID + 0.5, 1, y - MID + 0.5);
  burst(at.x, at.z, crumbColours, 18, 4.5);
  fx.pops.push({ at, text, color: colour, life: POP });
}
function shake(seconds, by) { Object.assign(fx, { shake: seconds, shakeBy: by }); }
export function eat(bar, points) {
  fx.pulse = 1;
  fx.bulges.push(0);
  pop(bar, `+${points}`, '#fff8e7', FLAVORS[bar.flavorIndex].crumbs);
  shake(0.11, 3.2);
}
export function touchDecoy(decoy, lost) {
  fx.sick = 2;
  pop(decoy, `−${lost}`, '#b8ff7a', ['#7ac943', '#3f7d1a', '#b06ad4']);
  shake(0.3, 8);
}
export function crash() { shake(0.32, 9.5); }

import { mine } from './mine.js';
import * as THREE from '../node_modules/three/build/three.module.js';
import { addLights, createCharacter } from './characters.js';
import { PRESETS } from './presets.js';
import { ACCEPT, MAX_PIXELS, cartoonFace, checkFile, fitWithin, sampleColors } from './photo.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const still = matchMedia('(prefers-reduced-motion: reduce)');

const SPECIES = { person: 'Hero', hero: 'Toy hero', cat: 'Cat', dog: 'Dog', bunny: 'Bunny', panda: 'Panda', fox: 'Fox', dragon: 'Dragon', ghost: 'Ghost', robot: 'Robot', human: 'Human' };
const HAIR = { short: 'Short', long: 'Long', curly: 'Curly', bun: 'Bun', bald: 'Bald', cap: 'Cap' };
const PEOPLE = { bijli: 'Lightning heroine', samay: 'Time guardian', 'byte-ronin': 'Neon samurai', orbit: 'Space explorer', toofan: 'Storm knight', chhaya: 'Shadow ninja', angaar: 'Fire giant', dev: 'Coder', zoya: 'Organiser', raag: 'Rockstar', ...(mine && { me: mine.LABEL }) };
const PERSON_COLORS = { body: 'Outfit', accent: 'Second', eyes: 'Power' };
const KITS = { storm: 'Storm guardian', magma: 'Lava titan', shadow: 'Kite ninja', astro: 'Space explorer', ronin: 'Cyber samurai', star: 'Star queen' };
const HERO_COLORS = { body: 'Suit', accent: 'Second', belly: 'Metal', eyes: 'Power', skin: 'Skin', hair: 'Hair' };
const ANIMAL_COLORS = { body: 'Body', accent: 'Accent', belly: 'Tummy', eyes: 'Eyes' };
const HUMAN_COLORS = { skin: 'Skin', hair: 'Hair', shirt: 'Top', pants: 'Trousers', eyes: 'Eyes' };
const HUMAN = { skin: '#c68a5e', hair: '#2b1d18', shirt: '#4f86c6', pants: '#39435a', hairStyle: 'short', glasses: false, beard: false };

// Opened in a normal browser there is no preload, so keep everything in memory.
const memory = { character: PRESETS[0], characters: [...PRESETS], settings: {} };
const api = window.deskling ?? {
  getConfig: async () => memory,
  saveCharacter: async (c) => { memory.characters = [...memory.characters.filter((x) => x.id !== c.id), c]; return c; },
  selectCharacter: async (id) => (memory.character = memory.characters.find((c) => c.id === id)),
  deleteCharacter: async (id) => { memory.characters = memory.characters.filter((c) => c.id !== id); },
  onCharacter() {}, closeStudio: () => window.close(),
};

// ---------- State ----------
let saved = [], currentId = PRESETS[0].id;
let draft, loaded; // the character being edited, and its JSON when it was loaded
const isPreset = (id) => PRESETS.some((p) => p.id === id);
const newId = () => `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The draft as a CharacterConfig. Human options are kept on the draft while trying other species, but not saved. */
function result() {
  const { id, name, species, colors, human, hero, person, face, personality } = draft, own = face && draft.useFace ? { face } : {};
  const base = { id, name: name.trim() || SPECIES[species], species, colors: { ...colors }, personality: personality.trim() };
  if (species === 'person') return { ...base, person: { ...person }, ...own };
  if (species === 'hero') return { ...base, hero: { ...hero }, human: { ...human }, ...own };
  if (species !== 'human') return base;
  return { ...base, colors: { ...colors, body: human.skin, accent: human.shirt }, human: { ...human }, ...own };
}
const changed = () => JSON.stringify(result()) !== loaded;

function load(config, message) {
  const previous = draft && changed() ? draft : null;
  draft = structuredClone(config);
  draft.human = { ...HUMAN, ...draft.human };
  draft.person = { kit: 'byte-ronin', ...draft.person };
  draft.hero = { kit: 'storm', helmet: true, ...draft.hero };
  draft.useFace = config.useFace ?? !!draft.face;
  // Freshly made characters (surprise, photo) are not stored anywhere yet, so they count as changed.
  loaded = [...PRESETS, ...saved].some((c) => c.id === draft.id) ? JSON.stringify(result()) : '';
  fillForm();
  refresh();
  if (previous) toast(message ?? `${previous.name.trim() || 'That one'} was not saved.`, 'Bring it back', () => { load(previous); loaded = ''; });
  else if (message) toast(message);
}

function refresh() {
  $('stage-name').textContent = draft.name.trim() || SPECIES[draft.species];
  $('stage-line').textContent = draft.personality;
  document.documentElement.style.setProperty('--tint', draft.species === 'human' ? draft.human.shirt : draft.colors.accent);
  $('delete').hidden = !saved.some((c) => c.id === draft.id);
  for (const b of document.querySelectorAll('.shelf button')) b.setAttribute('aria-pressed', b.dataset.id === draft.id);
  const look = JSON.stringify([draft.species, draft.colors, draft.human, draft.hero, draft.person, draft.useFace && draft.face]);
  if (look !== shown) { shown = look; rebuild = true; }
}

async function sync() {
  const config = await api.getConfig();
  saved = config.characters.filter((c) => !isPreset(c.id));
  currentId = (config.character?.id ?? config.character) || currentId;
  drawShelves();
  return config;
}

// ---------- 3D: one renderer draws the preview and every thumbnail ----------
let renderer, character, rebuild = false, shown, trick; // trick: an action to play once the model is ready
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
const view = $('view');
try {
  renderer = new THREE.WebGLRenderer({ canvas: view, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
} catch {
  $('no-3d').hidden = false;
}
addLights(scene);
const rim = new THREE.DirectionalLight('#cfe0ff', 1.4);
rim.position.set(-3, 3, -4);
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ color: '#1a1020', transparent: true, opacity: 0.22, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2;
shadow.scale.y = 0.6;
scene.add(rim, shadow);

/** Fit a box of the given size, with the feet `foot` units above the bottom edge. */
function frame(width, height, foot, aspect) {
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const tall = Math.max(height, width / aspect);
  camera.aspect = aspect;
  camera.position.set(0, tall / 2 - foot + 0.25, tall / 2 / tan);
  camera.lookAt(0, tall / 2 - foot, 0);
  camera.updateProjectionMatrix();
}

const thumbQueue = [];
let drawing = false; // detailed models load in the background, one at a time
async function drawThumb({ canvas, config }) {
  drawing = true;
  const size = canvas.width, unit = size / renderer.getPixelRatio();
  if (renderer.domElement.width < size || renderer.domElement.height < size) { thumbQueue.push({ canvas, config }); drawing = false; return; } // the preview has no size yet
  const model = createCharacter(config);
  try { await model.ready; } catch (e) { console.error(e); }
  model.update(0.03, 0.6);
  if (character) character.group.visible = false;
  scene.add(model.group);
  frame(2.35, 2.35, 0.12, 1);
  renderer.setViewport(0, 0, unit, unit);
  renderer.setScissor(0, 0, unit, unit);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, size, size);
  c.drawImage(renderer.domElement, 0, renderer.domElement.height - size, size, size, 0, 0, size, size);
  renderer.setScissorTest(false);
  scene.remove(model.group);
  model.dispose();
  if (character) { character.group.visible = true; draw(); }
  drawing = false;
}

function resize() {
  if (!renderer) return;
  const { clientWidth: w, clientHeight: h } = view;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  if (character) draw(); // resizing clears the canvas, so redraw now to avoid a blink
}
new ResizeObserver(resize).observe(view);

let spin = 0, awakeUntil = 0, last = 0, clock = 0, builtAt = 0, loop = 'idle';
const wake = (seconds = 0.2) => { awakeUntil = Math.max(awakeUntil, performance.now() + seconds * 1000); };

function tick(now) {
  requestAnimationFrame(tick);
  if (now - last < 30) return; // about 30 frames a second is plenty for a preview
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (rebuild && now - builtAt > 90) {
    rebuild = false; builtAt = now;
    if (character) { scene.remove(character.group); character.dispose(); }
    character = createCharacter(result());
    character.play(loop);
    character.ready?.then(() => wake(1), (e) => { console.error(e); toast('That character could not be loaded.'); });
    scene.add(character.group);
    wake(0.6);
  }
  if (!character) return;
  if (trick && !rebuild) { character.play(trick); trick = null; wake(3); }
  // With reduced motion the character holds still, except while showing an action the person asked for.
  if (still.matches && now > awakeUntil && !thumbQueue.length) return;
  clock += dt;
  if (loop === 'sing') character.setMouth(0.5 + 0.5 * Math.sin(clock * 9) * Math.sin(clock * 2.3));
  character.update(dt, clock);
  if (thumbQueue.length && !drawing) drawThumb(thumbQueue.shift());
  draw();
}
function draw() {
  const { width, height } = renderer.domElement;
  character.group.rotation.y = spin;
  renderer.setViewport(0, 0, view.clientWidth, view.clientHeight);
  frame(2.7, 3.5, 0.13, width / height);
  renderer.render(scene, camera);
}

function turn(radians) {
  spin = Math.atan2(Math.sin(radians), Math.cos(radians));
  view.setAttribute('aria-valuenow', Math.round(THREE.MathUtils.radToDeg(spin)));
  wake();
}
view.addEventListener('pointerdown', (e) => view.setPointerCapture(e.pointerId));
view.addEventListener('pointermove', (e) => {
  if (e.buttons & 1) return turn(spin + e.movementX * 0.012);
  if (still.matches || !character) return;
  const box = view.getBoundingClientRect();
  character.lookAt(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
});
view.addEventListener('pointerleave', () => character?.lookAt(0, 0));
view.addEventListener('dblclick', () => turn(0));
view.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key];
  if (step) turn(spin + step); else if (e.key === 'Home') turn(0); else return;
  e.preventDefault();
});

$('taskbar').addEventListener('click', ({ target }) => {
  const { action } = target.dataset;
  if (!action || !character) return;
  const loops = target.hasAttribute('aria-pressed');
  if (loops) {
    loop = loop === action ? 'idle' : action;
    for (const b of $('taskbar').querySelectorAll('[aria-pressed]')) b.setAttribute('aria-pressed', b.dataset.action === loop);
    character.setMouth(0);
  }
  character.play(loops ? loop : action);
  wake(loops && loop !== 'idle' ? 6 : 3);
});

// ---------- Gallery ----------
const cards = new Map(); // id -> { json, card }, so unchanged thumbnails are not drawn again
function cardFor(config) {
  const json = JSON.stringify(config);
  const known = cards.get(config.id);
  if (known?.json === json) return known.card;
  const canvas = el('canvas', { width: 216, height: 216, ariaHidden: 'true' });
  const button = el('button', { type: 'button' }, canvas, el('span', { className: 'board', textContent: config.name }), el('small'));
  button.dataset.id = config.id;
  button.addEventListener('click', () => load(config));
  button.addEventListener('dblclick', () => showTab('edit'));
  if (renderer) thumbQueue.push({ canvas, config });
  const card = el('li', {}, button);
  cards.set(config.id, { json, card });
  return card;
}
function drawShelves() {
  $('mine').hidden = !saved.length;
  $('saved').replaceChildren(...saved.map(cardFor));
  $('presets').replaceChildren(...PRESETS.map(cardFor));
  for (const b of document.querySelectorAll('.shelf button')) {
    b.lastChild.textContent = b.dataset.id === currentId ? 'On your desk' : '';
    b.setAttribute('aria-pressed', b.dataset.id === draft?.id);
  }
}

// ---------- Editor ----------
const chips = (name, options) => Object.entries(options).map(([value, label]) =>
  el('label', {}, el('input', { type: 'radio', name, value }), el('span', { textContent: label })));
$('species').append(...chips('species', SPECIES));
$('people').append(...chips('person', PEOPLE));
$('kit').append(...chips('kit', KITS));
$('become').append(...chips('become', { ...PEOPLE, human: 'Tiny cartoon' }));
$('become').querySelector('input').checked = true;
$('hair').append(...chips('hairStyle', HAIR));
const form = $('edit');

// Skin, hair and clothes live under human; everything else under colors.
const bag = (part) => ((draft.species === 'human' && part !== 'eyes') || part === 'skin' || part === 'hair' ? draft.human : draft.colors);
function fillForm() {
  const human = draft.species === 'human', hero = draft.species === 'hero', person = draft.species === 'person';
  $('name').value = draft.name;
  $('personality').value = draft.personality;
  form.elements.species.value = draft.species;
  form.elements.hairStyle.value = draft.human.hairStyle;
  $('glasses').checked = draft.human.glasses;
  $('beard').checked = draft.human.beard;
  $('human').hidden = !human && !hero;
  $('hero').hidden = !hero;
  $('person').hidden = !person;
  form.elements.person.value = draft.person.kit;
  form.elements.kit.value = draft.hero.kit;
  $('helmet').checked = draft.hero.helmet && !(draft.face && draft.useFace);
  $('own-face').hidden = !draft.face || !(human || hero || person);
  $('face').checked = draft.useFace;
  $('colors').replaceChildren(...Object.entries(human ? HUMAN_COLORS : hero ? HERO_COLORS : person ? PERSON_COLORS : ANIMAL_COLORS).map(([part, label]) => {
    const input = el('input', { type: 'color', value: bag(part)[part] });
    input.dataset.part = part;
    return el('label', {}, input, label);
  }));
}
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', ({ target }) => {
  const { part } = target.dataset;
  if (part) bag(part)[part] = target.value;
  else if (target.id === 'name' || target.id === 'personality') draft[target.id] = target.value;
  else if (target.name === 'species') { draft.species = target.value; fillForm(); }
  else if (target.name === 'hairStyle') draft.human.hairStyle = target.value;
  else if (target.name === 'person') {
    const next = PRESETS.find((p) => p.person?.kit === target.value), unnamed = PRESETS.some((p) => p.name === draft.name);
    draft.person.kit = target.value; draft.colors = { ...next.colors }; if (unnamed) Object.assign(draft, { name: next.name, personality: next.personality });
    fillForm();
  }
  else if (target.name === 'kit') draft.hero.kit = target.value;
  // A mask and your own face cannot both show, so turning one on turns the other off.
  else if (target.id === 'helmet') { draft.hero.helmet = target.checked; if (target.checked) draft.useFace = $('face').checked = false; }
  else if (target.id === 'face') { draft.useFace = target.checked; $('helmet').checked = draft.hero.helmet && !target.checked; }
  else draft.human[target.id] = target.checked;
  refresh();
});

// ---------- Surprise ----------
function hsl(h, s, l) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const NAMES = ['Noodle', 'Pistachio', 'Button', 'Pudding', 'Thimble', 'Tofu', 'Wobble', 'Pepper', 'Mango', 'Fidget', 'Domino', 'Clover', 'Crumpet', 'Teacup', 'Kiwi', 'Puddle', 'Nugget', 'Rumpus'];
const PERSONALITIES = [
  'Narrates everything like a nature documentary.',
  'Terribly brave, except around vacuum cleaners.',
  'Collects interesting pebbles and will tell you about each one.',
  'Speaks in weather forecasts and is usually partly cheerful.',
  'Certain that naps are a sport, and training for the finals.',
  'Laughs at every joke a little before it ends.',
  'Gives everyone a secret nickname, then announces it.',
  'Writes very short poems about very large sandwiches.',
];
const SKINS = ['#fbe3d6', '#f1cdb0', '#dcaa80', '#c68a5e', '#a4693f', '#7d4d2f', '#573523', '#3b261c'];
$('surprise').addEventListener('click', () => {
  const h = Math.random() * 360, species = pick(Object.keys(SPECIES)), pale = species === 'ghost' || species === 'panda';
  const other = (h + pick([35, 150, 180, 210])) % 360;
  load({
    id: newId(), name: pick(NAMES), species, person: { kit: pick(Object.keys(PEOPLE)) }, hero: { kit: pick(Object.keys(KITS)), helmet: Math.random() < 0.6 }, personality: pick(PERSONALITIES),
    colors: { body: hsl(h, 0.6, pale ? 0.93 : 0.64), accent: hsl(other, 0.6, species === 'panda' ? 0.25 : 0.5), belly: hsl(h, 0.7, 0.94), eyes: hsl(other, 0.5, 0.18) },
    human: {
      skin: pick(SKINS), hair: pick(['#17110f', '#3a241a', '#6b4226', '#b5522a', '#dcbc7c', '#b9b7b4', hsl(h, 0.6, 0.55)]),
      shirt: hsl(other, 0.6, 0.52), pants: hsl(h, 0.3, 0.32), hairStyle: pick(Object.keys(HAIR)), glasses: Math.random() < 0.35, beard: Math.random() < 0.25,
    },
  });
  trick = 'jump';
});

// ---------- Use, save, delete ----------
const guard = (button, fn) => $(button).addEventListener('click', async () => {
  $(button).disabled = true;
  try { await fn(); } catch (e) { console.error(e); toast('That did not work. Your character is still here, so please try again.'); }
  $(button).disabled = false;
});

async function store(config) {
  const stored = (await api.saveCharacter(config)) ?? config;
  await sync();
  loaded = JSON.stringify(result()); // the draft is safe now, so load() has nothing to set aside
  load(saved.find((c) => c.id === stored.id) ?? stored);
}
guard('use', async () => {
  if (changed()) await store({ ...result(), id: isPreset(draft.id) ? newId() : draft.id });
  const { id, name } = result();
  await api.selectCharacter(id);
  await sync();
  trick = 'wave';
  toast(`${name} is on your desk now.`, 'Close studio', () => api.closeStudio());
});
guard('save', async () => {
  const config = result(), names = new Set([...PRESETS, ...saved].map((c) => c.name));
  let name = config.name;
  for (let n = 2; names.has(name); n++) name = `${config.name.slice(0, 20).trimEnd()} ${n}`;
  await store({ ...config, id: newId(), name });
  toast(`${name} is saved under "Made by you".`);
});
$('delete').addEventListener('click', () => {
  $('confirm-title').textContent = `Delete ${draft.name}?`;
  $('confirm').returnValue = '';
  $('confirm').showModal();
});
$('confirm').addEventListener('close', async () => {
  if ($('confirm').returnValue !== 'delete') return;
  const { id, name } = draft;
  try {
    await api.deleteCharacter(id);
    cards.delete(id);
    const { character: now } = await sync();
    loaded = JSON.stringify(result());
    load([...PRESETS, ...saved].find((c) => c.id === currentId) ?? now ?? PRESETS[0]);
    $('tab-pick').focus();
    showTab('pick');
    toast(`${name} was deleted.`);
  } catch (e) { console.error(e); toast(`${name} could not be deleted. Please try again.`); }
});

let toastTimer;
function toast(text, label, onClick) {
  const [span, button] = $('toast').children;
  span.textContent = text;
  button.hidden = !label;
  button.textContent = label ?? '';
  button.onclick = () => { $('toast').classList.remove('on'); onClick(); };
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), label ? 9000 : 5000);
}

// ---------- Tabs ----------
const tabs = [...document.querySelectorAll('[role=tab]')];
function showTab(id) {
  for (const tab of tabs) {
    const on = tab.getAttribute('aria-controls') === id;
    tab.setAttribute('aria-selected', on);
    tab.tabIndex = on ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !on;
  }
}
for (const [i, tab] of tabs.entries()) {
  tab.addEventListener('click', () => showTab(tab.getAttribute('aria-controls')));
  tab.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    next.focus(); next.click();
  });
}

// ---------- Photo ----------
const crop = $('crop'), ink = crop.getContext('2d', { willReadFrequently: true });
const OVAL = { cx: 240, cy: 246, rx: 120, ry: 156 }; // in crop pixels, matches #guide in studio.css
const place = { x: 0, y: 0, zoom: 1 }; // photo centre relative to the oval centre, and zoom where 1 fills the frame
let photo, sampleTimer;
$('file').accept = ACCEPT;

async function openPhoto(file) {
  if (!file) return;
  showTab('photo');
  const problem = checkFile(file);
  if (problem) return toast(problem);
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; });
    // Sizes are known before the pixels are unpacked, so a huge picture is refused before it can fill the memory.
    if (img.naturalWidth * img.naturalHeight > MAX_PIXELS) return toast('That picture is too large to open here. Please pick a smaller one.');
    const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, 1600);
    photo = el('canvas', { width, height });
    photo.getContext('2d').drawImage(img, 0, 0, width, height); // the browser applies EXIF orientation here
  } catch {
    return toast('That picture could not be opened. It may be damaged, so please try another one.');
  } finally {
    URL.revokeObjectURL(url);
    $('file').value = '';
  }
  $('drop').hidden = true;
  $('fit').hidden = false;
  Object.assign(place, { x: 0, y: crop.height / 2 - OVAL.cy, zoom: 1 });
  drawPhoto();
  crop.focus({ focusVisible: false });
}

const zoomToSlider = (z) => (100 * Math.log(z / 0.4)) / Math.log(15);
function drawPhoto() {
  const k = place.zoom * Math.max(crop.width / photo.width, crop.height / photo.height);
  const w = photo.width * k, h = photo.height * k;
  place.x = Math.max(-w / 2, Math.min(w / 2, place.x)); // the oval always stays on the photo
  place.y = Math.max(-h / 2, Math.min(h / 2, place.y));
  ink.clearRect(0, 0, crop.width, crop.height);
  ink.drawImage(photo, OVAL.cx + place.x - w / 2, OVAL.cy + place.y - h / 2, w, h);
  $('zoom').value = zoomToSlider(place.zoom);
  clearTimeout(sampleTimer);
  sampleTimer = setTimeout(() => {
    const found = photo && readPhoto();
    for (const part of ['skin', 'hair', 'shirt']) {
      const dd = $(`found-${part}`), hex = found?.[part];
      dd.style.background = hex ?? '';
      dd.classList.toggle('none', !hex);
      dd.textContent = '';
      dd.title = hex ?? 'Not in view';
    }
  }, 120);
}
const readPhoto = () => sampleColors(ink.getImageData(0, 0, crop.width, crop.height), OVAL);
function zoomBy(factor) {
  const next = Math.max(0.4, Math.min(6, place.zoom * factor)), real = next / place.zoom;
  place.x *= real; place.y *= real; place.zoom = next; // zoom around the oval
  drawPhoto();
}
crop.addEventListener('pointerdown', (e) => crop.setPointerCapture(e.pointerId));
crop.addEventListener('pointermove', (e) => {
  if (!(e.buttons & 1)) return;
  const k = crop.width / crop.clientWidth;
  place.x += e.movementX * k; place.y += e.movementY * k;
  drawPhoto();
});
crop.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
crop.addEventListener('keydown', (e) => {
  const move = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
  if (move) { place.x += move[0]; place.y += move[1]; drawPhoto(); }
  else if (e.key === '+' || e.key === '=') zoomBy(1.08);
  else if (e.key === '-') zoomBy(1 / 1.08);
  else return;
  e.preventDefault();
});
$('zoom').addEventListener('input', (e) => zoomBy((0.4 * 15 ** (e.target.value / 100)) / place.zoom));
$('file').addEventListener('change', (e) => openPhoto(e.target.files[0]));

function forgetPhoto() {
  photo = null;
  ink.clearRect(0, 0, crop.width, crop.height);
  $('fit').hidden = true;
  $('drop').hidden = false;
}
$('forget').addEventListener('click', () => { forgetPhoto(); $('file').focus(); });
$('make').addEventListener('click', () => {
  const found = readPhoto(), become = document.querySelector('[name=become]:checked').value, hero = become !== 'human';
  if (!found) return toast('There is no picture inside the oval yet. Drag the photo so the face fills it.');
  const human = { ...HUMAN, skin: found.skin, hair: found.hair, shirt: found.shirt ?? HUMAN.shirt, hairStyle: found.hairStyle };
  load({
    id: newId(), name: hero ? 'Super me' : 'Mini me', species: hero ? 'person' : 'human', human, person: { kit: hero ? become : 'dev' },
    personality: hero ? 'A brave hero who takes tiny problems very seriously.' : 'Cheerful, curious and a little silly.',
    face: cartoonFace(ink.getImageData(0, 0, crop.width, crop.height), OVAL), useFace: $('use-face').checked,
    colors: hero ? { ...PRESETS.find((p) => p.person?.kit === become).colors } : { body: human.skin, accent: human.shirt, belly: '#ffffff', eyes: '#3a2a26' },
  }, 'Here you are! The character and colours are yours to change.');
  showTab('edit');
  $('tab-edit').focus();
  trick = 'wave';
});

// A picture dropped anywhere opens the photo tab, and never navigates the window.
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dragging'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  openPhoto(e.dataTransfer.files[0]);
});

// ---------- Start ----------
api.onCharacter((c) => { currentId = c?.id ?? currentId; drawShelves(); });
const { character: first } = await sync();
load([...PRESETS, ...saved].find((c) => c.id === currentId) ?? first ?? PRESETS[0]);
if (renderer) requestAnimationFrame(tick);

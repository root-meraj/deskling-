// Development page: every preset side by side. window.shot(options) draws one exact moment, for screenshots and checks.
import * as THREE from '../node_modules/three/build/three.module.js';
import { ACTIONS, SPECIES, addLights, createCharacter } from './characters.js';
import { PRESETS } from './presets.js';

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
const camera = new THREE.PerspectiveCamera(20, 1, 1, 40);
function draw(cells, cols, size, bg = 0xcfd8e6) {
  const rows = Math.ceil(cells.length / cols); renderer.setPixelRatio(1); renderer.setSize(cols * size, rows * size); renderer.setScissorTest(true); renderer.setClearColor(bg);
  camera.aspect = 1; camera.position.set(0, 1.04, 1.24 / Math.tan(Math.PI / 18)); camera.updateProjectionMatrix();
  cells.forEach(({ scene }, i) => { const x = (i % cols) * size, y = (rows - 1 - Math.floor(i / cols)) * size; renderer.setViewport(x, y, size, size); renderer.setScissor(x, y, size, size); renderer.render(scene, camera); });
}
function cell(config, { action = 'idle', at = 1, turn = 0, facing = 0, mood = 'happy' } = {}) {
  const scene = new THREE.Scene(), hero = createCharacter(config); addLights(scene); scene.add(hero.group); hero.group.rotation.y = turn; hero.setFacing(facing); hero.setMood(mood); hero.play(action);
  for (let t = 0; t < at; t += 1 / 30) hero.update(1 / 30, t);
  return { scene, hero };
}
// list: [{ config or species, action, at, turn }]
window.shot = (list, { cols = 5, size = 250, bg } = {}) => {
  const cells = list.map((o) => cell(o.config ?? PRESETS.find((p) => p.species === o.species) ?? { species: o.species }, o)); draw(cells, cols, size, bg);
  const triangles = cells.map((c) => { let n = 0, calls = 0; c.scene.traverse((m) => { if (m.isMesh) { n += (m.geometry.index ?? m.geometry.attributes.position).count / 3; calls++; } }); return [Math.round(n), calls]; });
  cells.forEach((c) => c.hero.dispose()); return { width: renderer.domElement.width, height: renderer.domElement.height, triangles };
};
// Runs everything once and reports broken numbers or parts far outside the allowed space.
window.check = () => {
  const bad = [], box = new THREE.Box3();
  for (const species of SPECIES) for (const action of ACTIONS) {
    const { scene, hero } = cell({ species }, { action, at: 0 }); let lowest = 9;
    for (let i = 0; i < 90; i++) { hero.update(1 / 30, i / 30); if (i % 6 === 0) { hero.group.updateMatrixWorld(true); box.setFromObject(hero.group); lowest = Math.min(lowest, box.min.y); if (![box.min.x, box.max.y, box.min.z].every(Number.isFinite)) { bad.push(`${species} ${action} NaN`); break; } if (box.max.x > 1.44 || box.min.x < -1.44 || box.max.y > 2.75) { bad.push(`${species} ${action} size x ${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)} top ${box.max.y.toFixed(2)}`); break; } } }
    if (lowest < -0.2) bad.push(`${species} ${action} sinks to ${lowest.toFixed(2)}`);
    hero.dispose(); scene.clear();
  }
  return { bad, memory: { ...renderer.info.memory } };
};
window.presets = PRESETS; window.ACTIONS = ACTIONS;

let live = PRESETS.map((p) => cell(p, { at: 0 })), last = 0;
for (const a of ACTIONS) { const b = document.createElement('button'); b.textContent = a; b.onclick = () => live.forEach((c) => c.hero.play(a)); document.getElementById('bar').append(b); }
window.stop = () => { live.forEach((c) => c.hero.dispose()); live = null; };
requestAnimationFrame(function frame(ms) { if (!live) return; requestAnimationFrame(frame); if (ms - last < 30) return; const dt = Math.min((ms - last) / 1000, 0.1); last = ms; live.forEach((c) => c.hero.update(dt, ms / 1000)); draw(live, 6, 250); });

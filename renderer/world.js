// A document as a small universe: the message is the sun, each idea a planet, each fact a moon. Tables grow towers on their planet.
import * as THREE from 'three';

const api = window.deskling, $ = (id) => document.getElementById(id), { sin, cos, PI, min, max, sqrt } = Math;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['#5ab0ff', '#ff8a5c', '#5fd6a0', '#c792ff', '#ffd05a', '#ff7aa8', '#4fd8e0', '#a8d65a', '#ff9f9f', '#9fb0ff', '#e0b088'];
const el = (tag, text = '', cls = '') => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; return n; };

const renderer = new THREE.WebGLRenderer({ canvas: $('stage'), antialias: true });
renderer.setPixelRatio(min(devicePixelRatio, 1.5));
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400), lamp = new THREE.PointLight('#fff2dd', 520, 0, 1.7);
scene.add(lamp, new THREE.AmbientLight('#8fa0ff', 0.55));
const size = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', size); size();

// Soft round light, used for stars, dust and glow.
const glow = (() => { const c = new OffscreenCanvas(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.25, '#fff9'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function cloud(n, place, dot, opacity) {
  const p = new Float32Array(n * 3), c = new Float32Array(n * 3), tint = new THREE.Color();
  for (let i = 0; i < n; i++) { p.set(place(i), i * 3); tint.set(COLORS[i % COLORS.length]).lerp(new THREE.Color('#fff'), Math.random() * 0.7).toArray(c, i * 3); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ map: glow, size: dot, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); m.frustumCulled = false; scene.add(m); return m;
}
const wide = () => ((5.2 + planets.length * 0.55) * 2.5 + 4) * max(1, 1.62 / camera.aspect); // far enough to see every planet
const ball = (r) => { const a = Math.random() * PI * 2, u = Math.random() * 2 - 1, s = sqrt(1 - u * u); return [r * s * cos(a), r * u, r * s * sin(a)]; };
cloud(1600, () => ball(120 + Math.random() * 60), 1.1, 0.9);
const dust = cloud(2600, () => ball(3 + Math.random() * 9), 0.16, 0.85), from = dust.geometry.attributes.position.array.slice(), goal = new Float32Array(from.length);

const skin = (color, seed) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, emissive: color, emissiveIntensity: 0.13, onBeforeCompile(s) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = normalize(position);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 at;
float rnd(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float soft(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rnd(i), rnd(i + vec3(1,0,0)), f.x), mix(rnd(i + vec3(0,1,0)), rnd(i + vec3(1,1,0)), f.x), f.y), mix(mix(rnd(i + vec3(0,0,1)), rnd(i + vec3(1,0,1)), f.x), mix(rnd(i + vec3(0,1,1)), rnd(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
vec3 q = at * vec3(2.2, 4.6, 2.2) + ${seed.toFixed(2)}; float land = soft(q + 1.6 * soft(q * 1.7)) * 0.65 + soft(q * 4.0) * 0.35; diffuseColor.rgb *= 0.45 + 1.05 * smoothstep(0.25, 0.8, land);`); } });
const picture = (icon) => { const c = new OffscreenCanvas(128, 128), g = c.getContext('2d'); g.font = '92px "Segoe UI Emoji"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(icon, 64, 72); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true })); };
const halo = (color, s, opacity) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(s); return h; };

const planets = []; let sun = null, plan = null, born = 0, now = 0, chosen = null, touring = 0;
const yaw = { v: 0.6, to: 0.6 }, tilt = { v: 0.42, to: 0.42 }, far = { v: 26, to: 26 }, target = new THREE.Vector3(), spot = new THREE.Vector3(), tmp = new THREE.Vector3();

function build(data) {
  plan = data; born = now;
  const all = data.parts.map((p) => ({ ...p }));
  if (data.facts.length) all.push({ name: 'Numbers', icon: '🔢', line: '', facts: data.facts, points: data.facts.map((f) => ({ text: f.value })) });
  if (data.steps.length) all.push({ name: 'Timeline', icon: '⏳', line: '', steps: data.steps, points: data.steps.map((d) => ({ text: d.when })) });
  sun = new THREE.Group(); sun.add(new THREE.Mesh(new THREE.SphereGeometry(1.5, 48, 32), new THREE.MeshBasicMaterial({ color: '#ffe6a8' })), halo('#ffb84d', 9, 0.8)); scene.add(sun);
  const middle = 5.2 + all.length * 0.55;
  all.forEach((part, i) => {
    const color = COLORS[i % COLORS.length], r = 0.72 + 0.1 * min(6, part.points.length), dist = middle + (i % 2 ? 1.9 : -1), group = new THREE.Group(), body = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), skin(color, i * 7.3)), icon = picture(part.icon);
    icon.scale.setScalar(1.15); icon.position.y = r + 0.75; group.add(body, icon, halo(color, r * 4.2, 0.32)); scene.add(group);
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, k) => new THREE.Vector3(cos(k / 64 * PI) * dist, 0, sin(k / 64 * PI) * dist))), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22 })); scene.add(ring);
    const moons = part.bars ? [] : part.points.map((p, k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), skin(color, k + i)), tag = el('span', p.text); tag.hidden = true; $('labels').append(tag); group.add(m); return { m, tag, a: k / part.points.length * PI * 2 }; });
    if (part.bars) { const top = max(...part.bars.map((b) => Math.abs(b.n))) || 1; part.bars.forEach((b, k) => { const high = 0.04 + 1.5 * Math.abs(b.n) / top, t = new THREE.Mesh(new THREE.BoxGeometry(0.16, high, 0.16), new THREE.MeshStandardMaterial({ color: '#fff', emissive: color, emissiveIntensity: 0.55 })), a = k / part.bars.length * PI * 2; tmp.set(cos(a) * 0.86, 0.5, sin(a) * 0.86).normalize(); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmp); t.position.copy(tmp).multiplyScalar(r + high / 2 - 0.02); body.add(t); }); icon.position.y += 0.9; }
    const label = el('button', part.name); label.style.setProperty('--c', color); label.onclick = () => { touring = 0; pick(p); }; $('labels').append(label);
    const p = { part, color, r, dist, group, body, ring, moons, label, a: i / all.length * PI * 2 }; p.icon = icon; planets.push(p);
  });
  for (let i = 0; i < goal.length; i += 3) { const p = planets[i / 3 % planets.length], a = Math.random() * PI * 2, d = p.dist + (Math.random() - 0.5) * 0.5; goal.set([cos(a) * d, (Math.random() - 0.5) * 0.25, sin(a) * d], i); }
  $('title').textContent = data.title; $('gist').textContent = data.gist; document.title = data.title;
  $('note').textContent = data.whole ? '' : 'This document is long, so the picture shows samples from its beginning to its end.';
  $('wait').textContent = ''; for (const n of [document.querySelector('header'), $('tools')]) n.hidden = false;
  far.to = wide(); setTimeout(() => api.worldSay(data.gist || data.title), 1500);
}

function pick(p) {
  chosen = p; for (const q of planets) { q.label.classList.toggle('on', q === p); q.moons.forEach((m) => { m.tag.hidden = q !== p; }); }
  $('out').hidden = !p; $('card').hidden = !p;
  for (const id of ['gist', 'note']) $(id).hidden = !!p;
  if (!p) { far.to = wide(); return; }
  far.to = p.r * 3.4 + 5.2; tilt.to = 0.3;
  const { part } = p, card = $('card'), list = el('ul'); card.style.setProperty('--c', p.color); card.replaceChildren(el('h2', `${part.icon} ${part.name}`)); card.scrollTop = 0;
  if (part.line) card.append(el('p', part.line));
  if (part.facts) for (const f of part.facts) { const li = el('li', '', 'plain big'); li.append(el('span', f.label), el('b', f.value)); list.append(li); }
  else if (part.steps) for (const s of part.steps) { const li = el('li', '', 'plain'); li.append(el('b', s.when), el('div', s.what)); list.append(li); }
  else {
    if (part.bars) { const top = max(...part.bars.map((b) => Math.abs(b.n))) || 1; for (const b of part.bars) { const li = el('li', '', 'bar'), i = el('i'); i.style.width = `${max(0.5, Math.abs(b.n) / top * 100)}%`; li.append(el('span', b.label), el('span', b.value), i); list.append(li); } }
    for (const t of part.points) { const li = el('li'); if (t.source) { const d = el('details'), q = el('blockquote'); q.append(el('b', 'From the document'), t.source); d.append(el('summary', t.text), q); li.append(d); } else { li.className = 'plain'; li.textContent = t.text; } list.append(li); }
  }
  card.append(list);
  const line = part.line || (part.facts ? part.facts.slice(0, 3).map((f) => `${f.label}: ${f.value}`) : part.steps.slice(0, 3).map((s) => `${s.when}: ${s.what}`)).join('. ');
  api.worldSay(line); return line;
}
// The hero explains one planet after the other. The voice does not report back, so the time comes from the length of the line.
async function tour() {
  const mine = touring = now + 1; $('tour').textContent = 'Stop';
  for (const p of planets) { const line = pick(p); await new Promise((r) => setTimeout(r, 2600 + line.length * 85)); if (touring !== mine) break; }
  if (touring === mine) { touring = 0; pick(null); }
  if (!touring) $('tour').textContent = 'Explain it to me';
}
$('tour').onclick = () => { if (touring) { touring = 0; $('tour').textContent = 'Explain it to me'; } else tour(); };
$('out').onclick = () => { touring = 0; pick(null); };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (chosen) $('out').click(); else close(); }
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step && planets.length) { touring = 0; pick(planets[(planets.indexOf(chosen) + step + planets.length + (chosen || step > 0 ? 0 : 1)) % planets.length]); }
});
let hold = null;
const stage = $('stage'), ray = new THREE.Raycaster();
stage.addEventListener('pointerdown', (e) => { hold = { x: e.clientX, y: e.clientY, far: 0 }; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => { if (!hold) return; const dx = e.clientX - hold.x, dy = e.clientY - hold.y; hold.far += Math.abs(dx) + Math.abs(dy); hold.x = e.clientX; hold.y = e.clientY; yaw.to -= dx * 0.006; tilt.to = min(1.35, max(-0.2, tilt.to + dy * 0.005)); });
stage.addEventListener('pointerup', (e) => { const click = hold?.far < 6; hold = null; if (!click) return; ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); const hit = ray.intersectObjects(planets.map((p) => p.body), false)[0]; if (hit) { touring = 0; pick(planets.find((p) => p.body === hit.object)); } });
stage.addEventListener('wheel', (e) => { far.to = min(60, max(3.5, far.to * (1 + e.deltaY * 0.001))); }, { passive: true });

const put = (node, at, dy = 0) => { tmp.copy(at).project(camera); const seen = tmp.z < 1; node.style.visibility = seen ? 'visible' : 'hidden'; if (seen) node.style.transform = `translate(${((tmp.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - tmp.y) / 2 * innerHeight + dy).toFixed(1)}px) translate(-50%, 0)`; };
const where = new THREE.Vector3(), ease = (x) => 1 - (1 - min(1, max(0, x))) ** 3;
let last = performance.now();
function frame(ms) {
  const dt = min(0.05, (ms - last) / 1000); last = ms; now += dt;
  const speed = calm ? 0 : chosen ? 0.12 : 1, k = min(1, dt * 3.2);
  if (!hold && !calm) yaw.to += dt * (plan ? 0.03 : 0.25) * speed;
  for (const x of [yaw, tilt, far]) x.v += (x.to - x.v) * k;
  const made = plan ? ease((now - born) / 2.6) : 0, d = dust.geometry.attributes.position;
  if (made < 1 || !plan) { for (let i = 0; i < goal.length; i += 3) { const a = now * (0.25 + (i % 7) * 0.05), c = cos(a), s = sin(a), x = from[i] * c - from[i + 2] * s, z = from[i] * s + from[i + 2] * c; d.array[i] = x + (goal[i] - x) * made; d.array[i + 1] = from[i + 1] + (goal[i + 1] - from[i + 1]) * made; d.array[i + 2] = z + (goal[i + 2] - z) * made; } d.needsUpdate = true; }
  else dust.rotation.y -= dt * 0.03 * speed;
  if (plan) dust.material.opacity = 0.85 - 0.4 * made;
  sun?.scale.setScalar(max(0.001, made * (1 + 0.02 * sin(now * 2))));
  planets.forEach((p, i) => {
    const grow = ease((now - born - 0.9 - i * 0.16) / 1.1); p.a += dt * 0.05 * speed; p.group.position.set(cos(p.a) * p.dist, sin(p.a * 2 + i) * 0.35, sin(p.a) * p.dist); p.group.scale.setScalar(max(0.001, grow)); p.body.rotation.y += dt * 0.22 * (calm ? 0 : 1);
    const near = p === chosen; p.near = (p.near ?? 0) + ((near ? 1 : 0) - (p.near ?? 0)) * k;
    p.icon.scale.setScalar(1.15 - 0.45 * p.near);
    p.moons.forEach((m, n) => { m.a += dt * (near ? 0.1 : 0.5) * (calm ? 0 : 1); const o = p.r + 0.5 + p.near * 0.75; m.m.position.set(cos(m.a) * o, sin(m.a + n) * (0.2 + p.near * 0.55), sin(m.a) * o); if (near) put(m.tag, m.m.getWorldPosition(where), 0.24 * innerHeight / far.v); });
  });
  spot.set(0, 0, 0); if (chosen) spot.copy(chosen.group.position);
  target.lerp(spot, min(1, dt * 3));
  camera.position.set(sin(yaw.v) * cos(tilt.v), sin(tilt.v), cos(yaw.v) * cos(tilt.v)).multiplyScalar(far.v).add(target); camera.lookAt(target);
  camera.setViewOffset(innerWidth, innerHeight, (chosen ? 0.13 : 0) * innerWidth, 0, innerWidth, innerHeight); // the chosen planet stands left of its card
  camera.updateMatrixWorld();
  for (const p of planets) { where.copy(p.group.position); where.y -= p.r + 0.25; put(p.label, where, 4); if (chosen && p !== chosen) p.label.style.visibility = 'hidden'; }
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function news(m) {
  if (m.accent) document.documentElement.style.setProperty('--accent', m.accent);
  if (m.plan) { if (!plan) build(m.plan); } else $('wait').textContent = m.text ?? '';
}
api.onWorld(news); news(await api.worldInfo());

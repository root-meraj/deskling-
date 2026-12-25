// Original action heroes: a jointed action-figure body plus six kits of armour, cloth and powers.
// characters.js passes in its sculpting tools, so both files share one style.
import * as THREE from '../node_modules/three/build/three.module.js';

export const KITS = ['storm', 'magma', 'shadow', 'astro', 'ronin', 'star'];
const CLOSED = ['magma', 'shadow', 'astro', 'ronin']; // kits whose helmet hides the face
export const isMasked = (hero) => CLOSED.includes(hero.kit) && hero.helmet;
const { sin, cos, abs, max, min, PI, exp, atan2 } = Math;

let dot; // one soft round spot, shared by every glow for the life of the page
function softDot() {
  if (dot) return dot;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#ffffffff'); r.addColorStop(0.25, '#ffffffaa'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (dot = new THREE.CanvasTexture(c));
}
// Cracks between random cells, for cooled lava.
const CELLS = Array.from({ length: 34 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 34, a = i * 2.399 + 0.9 * sin(i * 7.3), r = Math.sqrt(1 - y * y); return new THREE.Vector3(r * cos(a), y + 0.09 * sin(i * 5.1), r * sin(a)); });
function crack(n) { let a = 9, b = 9; for (const c of CELLS) { const d = c.distanceToSquared(n); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(b) - Math.sqrt(a); }

export { crack };

export function buildHero(k) {
  const { rig, body, skull, f, c, hero, add, pivot, own, sculpt, shell, ball, tint, blend, smooth, vinyl, solid, INK, WHITE } = k, kit = hero.kit, masked = isMasked(hero);
  const suit = c.body, second = c.accent, trim = c.belly, power = c.eyes, shade = blend(suit, INK, 0.45);
  const cloth = own(vinyl({ roughness: 0.75 }, 0.25)), metal = own(vinyl({ roughness: 0.28 }, 0.25, 0.85)), glass = own(vinyl({ roughness: 0.08 }, 0.35, 0.6));
  const light = own(new THREE.MeshBasicMaterial({ color: blend(power, WHITE, 0.25) }));
  const big = kit === 'magma' ? 1.22 : kit === 'shadow' || kit === 'star' ? 0.90 : 1;
  const rock = kit === 'magma', rockPaint = (n) => blend(suit, INK, 0.35 * smooth(0.25, 0, crack(n)));
  const lava = (n) => { const d = crack(n); return blend(new THREE.Color(0), blend(power, WHITE, 0.35 * smooth(0.03, 0, d)), smooth(0.085, 0.02, d)); };
  const part = (parent, shape, w, h, col, material = cloth, at) => (rock ? add(parent, sculpt(shape, { w, h, paint: rockPaint, glow: lava, texture: 64 }), cloth, at) : add(parent, sculpt(shape, { w, h, paint: typeof col === 'function' ? col : solid(col) }), material, at));
  const halo = (parent, size, at, col = power, alpha = 0.75) => { const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: softDot(), color: col, transparent: true, opacity: alpha, depthWrite: false }))); s.scale.setScalar(size); s.position.set(...at); s.userData.size = size; s.renderOrder = 3; parent.add(s); rig.halos.push(s); return s; };
  const gem = (parent, r, at) => { add(parent, sculpt(ball(r, r * 1.15, r * 0.6), { w: 14, h: 10, paint: solid(WHITE) }), light, at); halo(parent, r * 6, [at[0], at[1], at[2] + r * 0.5], power, 0.6); };
  Object.assign(rig, { hero: kit, halos: [], cloths: [], flames: [], legLength: 0.74 });

  // Torso: wide chest, narrow waist, painted panels and an emblem.
  const width = (y) => (0.205 + 0.165 * smooth(-0.55, 0.45, y) - 0.10 * smooth(0.55, 1, y)) * big, torso = (n, o) => { const q = (abs(n.x) ** 2.6 + abs(n.z) ** 2.6 + 1e-6) ** (-1 / 2.6) * Math.sqrt(max(0, 1 - n.y * n.y)) ** 0.62, w = width(n.y); return o.set(n.x * q * w, n.y * 0.365 + 1.05, n.z * q * w * 0.66 + (n.z > 0 ? 0.035 * exp(-((n.y - 0.35) ** 2) * 9) : 0)); };
  torso.mid = 1.05;
  const line = (d, w = 0.018) => 1 - smooth(w * 0.6, w * 1.4, abs(d)), front = (n) => (n.z > 0 ? 1 : 0);
  const emblem = {
    storm: (x, y) => { const r = Math.hypot(x, y), a = atan2(y, x); return (1 - smooth(0.17, 0.19, r)) * smooth(-0.1, 0.25, cos(a - r * 26)); },
    star: (x, y) => { const r = Math.hypot(x, y), a = atan2(x, y); return 1 - smooth(0, 0.02, r - 0.085 - 0.12 * abs(cos(a * 2)) ** 7); },
    shadow: (x, y) => (1 - smooth(0.17, 0.19, abs(x) * 1.5 + abs(y))) * smooth(0.012, 0.022, min(abs(x), abs(y))),
    ronin: (x, y) => { const r = Math.hypot(x, y); return max(line(r - 0.15, 0.022), 1 - smooth(0.06, 0.075, max(abs(x), abs(y)))); },
    astro: (x, y) => { const r = Math.hypot(x, y); return max(1 - smooth(0.08, 0.095, r), line(Math.hypot(x * 0.62, (y - x * 0.35) * 2.1) - 0.13, 0.026)); },
  }[kit];
  const torsoPaint = (n) => {
    let col = suit; const x = n.x, y = n.y - 0.33;
    if (kit === 'storm') col = blend(blend(suit, second, front(n) * smooth(0.02, 0.05, 0.33 - abs(x) - 0.28 * n.y)), trim, line(abs(x) + 0.28 * n.y - 0.32));
    if (kit === 'shadow') col = blend(blend(suit, second, smooth(0.02, 0.05, sin((n.y + abs(x) * 0.8) * 13) - 0.72)), trim, 0.6 * line(x, 0.012) * front(n));
    if (kit === 'astro') col = blend(blend(suit, second, max(smooth(0.60, 0.63, abs(x)), 1 - smooth(-0.47, -0.44, n.y))), INK, 0.35 * line(n.y + 0.05, 0.012));
    if (kit === 'ronin') col = blend(blend(suit, second, smooth(0.3, 0.5, sin(n.y * 21))), INK, 0.4 * line(sin(n.y * 10.5), 0.1));
    if (kit === 'star') col = blend(blend(suit, second, smooth(0.02, 0.05, abs(x) - 0.36 + 0.3 * n.y)), trim, line(abs(x) - 0.36 + 0.3 * n.y));
    return blend(col, INK, 0.28 * smooth(0.72, 1, n.y));
  };
  if (rock) part(body, torso, 44, 30, suit);
  else {
    add(body, sculpt(torso, { w: 40, h: 28, paint: torsoPaint, texture: 128 }), cloth);
    // Chest plate over the torso, with the glowing emblem.
    const edge = { storm: 0.05, star: 0.12, shadow: 0.18, ronin: -0.05, astro: 0.0 }[kit], cover = (n) => smooth(edge - 0.14, edge + 0.12, n.y - 0.32 * abs(n.x)) * (1 - 0.5 * smooth(0.86, 1, n.y));
    const mark = (n) => (n.z > 0 ? emblem(n.x, n.y - 0.42) : 0), plate = kit === 'astro' ? suit : kit === 'shadow' ? second : kit === 'ronin' ? second : trim;
    add(body, sculpt(shell(torso, cover, 0.085), { w: 48, h: 36, texture: 192, paint: (n) => blend(blend(plate, INK, 0.3 * line(n.x, 0.012) * (n.y < 0.2 ? 1 : 0)), power, mark(n)), glow: (n) => blend(new THREE.Color(0), power, mark(n) * 0.9) }), metal);
    halo(body, 0.42, [0, 1.20, 0.29 * big], power, 0.42);
  }
  // Belt, neck and hips.
  const belt = add(body, tint(new THREE.TorusGeometry(0.212 * big, 0.036, 10, 36), rock ? shade : kit === 'astro' ? second : trim), metal, [0, 0.80, 0]); belt.rotation.x = PI / 2; belt.scale.set(1, 0.74, 1);
  if (!rock) gem(body, 0.045, [0, 0.80, 0.175 * big]);
  part(body, (n, o) => o.set(n.x * 0.205 * big, n.y * 0.13 + 0.74, n.z * 0.155 * big), 24, 14, kit === 'astro' ? suit : shade);
  part(body, ball(0.095 * big, 0.12, 0.09 * big, 0, 1.38, 0), 16, 10, masked ? shade : c.skin);

  // Limbs with elbows and knees. Big gloves and boots keep the poses readable at small size.
  for (const [side, x] of [['L', -1], ['R', 1]]) {
    const arm = pivot(body, x * 0.345 * big, 1.27, 0), fore = pivot(arm, 0, -0.27, 0), r = 0.085 * (rock ? 1.45 : kit === 'shadow' || kit === 'star' ? 0.88 : 1);
    part(arm, ball(r, 0.175, r, 0, -0.12, 0), 18, 12, kit === 'star' ? c.skin : suit);
    part(fore, (n, o) => { const t = (1 - n.y) / 2, w = r * (0.82 + 0.42 * smooth(0.25, 0.7, t) - 0.2 * smooth(0.8, 1, t)); return o.set(n.x * w, -0.25 * t + 0.03, n.z * w); }, 20, 14, (n) => (n.y > 0.72 ? trim : n.y < -0.72 ? trim : kit === 'astro' ? suit : second), metal);
    part(fore, (n, o) => o.set(n.x * r * 1.05, n.y * r * 1.05 - 0.265, n.z * r * 1.18), 18, 12, kit === 'astro' ? second : shade);
    part(fore, (n, o) => o.set(n.x * r * 0.42 - x * r * 0.72, n.y * r * 0.62 - 0.245, n.z * r * 0.45 + r * 0.72), 12, 8, kit === 'astro' ? second : shade);
    if (!rock) for (let i = 0; i < 3; i++) add(fore, sculpt((n, o) => o.set(n.x * r * 0.34 + (i - 1) * r * 0.62, n.y * r * 0.42 - 0.315, n.z * r * 0.55 + r * 0.72), { w: 10, h: 8, paint: solid(blend(kit === 'astro' ? second : shade, WHITE, 0.10)) }), cloth);
    rig[`arm${side}`] = arm; rig[`elbow${side}`] = fore;
    // Shoulders are the loudest part of each silhouette.
    if (kit === 'ronin') for (let i = 0; i < 3; i++) add(arm, sculpt((n, o) => { const q = (abs(n.x) ** 4 + abs(n.y) ** 4 + abs(n.z) ** 4) ** -0.25; return o.set(n.x * q * 0.045 + x * (0.075 + 0.028 * i), n.y * q * 0.052 + 0.07 - i * 0.085, n.z * q * (0.155 - 0.012 * i)); }, { w: 20, h: 12, paint: (n) => (n.y < -0.5 ? trim : i % 2 ? suit : second) }), metal);
    else if (rock) for (const [px, py, pz, s] of [[0.03, 0.09, 0, 0.17], [0.13, 0.17, 0.02, 0.10], [0.02, 0.21, -0.06, 0.085], [0.16, 0.05, -0.05, 0.09]]) add(arm, own(tint(new THREE.IcosahedronGeometry(s, 0), blend(suit, INK, 0.25))), cloth, [x * px, py, pz]);
    else add(arm, sculpt((n, o) => { const s = kit === 'star' ? 1 + 0.75 * max(0, n.x * x) ** 6 : kit === 'storm' ? 1 + 0.10 * sin(atan2(n.z, n.x) * 3 + n.y * 6) : 1; return o.set(n.x * 0.135 * s + x * 0.02, max(n.y, -0.35) * 0.125 + 0.045 + (kit === 'star' ? 0.08 * max(0, n.x * x) ** 4 : 0), n.z * 0.135); }, { w: 28, h: 16, paint: (n) => (n.y < -0.1 && n.y > -0.36 ? (kit === 'astro' ? second : kit === 'shadow' ? trim : second) : kit === 'shadow' ? second : kit === 'astro' ? suit : trim) }), metal);

    const leg = pivot(body, x * 0.118 * big, 0.74, 0), shin = pivot(leg, 0, -0.35, 0), w = 0.105 * (rock ? 1.3 : kit === 'shadow' || kit === 'star' ? 0.92 : 1);
    part(leg, (n, o) => o.set(n.x * w * (1 + 0.12 * n.y), n.y * 0.215 - 0.16, n.z * w * (1 + 0.12 * n.y)), 18, 12, kit === 'astro' || kit === 'storm' ? suit : shade);
    part(shin, (n, o) => { const t = (1 - n.y) / 2, q = w * (0.95 + 0.25 * smooth(0.1, 0, t) + 0.10 * sin(t * PI)); return o.set(n.x * q, -0.33 * t + 0.045, n.z * q); }, 20, 14, (n) => (n.y > 0.55 ? trim : kit === 'astro' ? suit : second), metal);
    part(shin, (n, o) => o.set(n.x * w * 1.12, max(n.y, -0.55) * 0.105 - 0.332, n.z * 0.17 + 0.045), 20, 12, kit === 'astro' ? second : shade);
    rig[`leg${side}`] = leg; rig[`knee${side}`] = shin;
  }

  // Cloth: a small grid that ripples and trails behind movement.
  const cape = ({ top, bottom, length, y, z, x = 0, back = 0.30, paint, parent = body, ripple = 1 }) => {
    const cols = 10, rows = 14, g = own(new THREE.PlaneGeometry(1, 1, cols, rows)), col = new Float32Array((cols + 1) * (rows + 1) * 3);
    for (let j = 0, i = 0; j <= rows; j++) for (let q = 0; q <= cols; q++, i++) paint(q / cols - 0.5, j / rows).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, own(vinyl({ roughness: 0.8, side: THREE.DoubleSide }, 0.2))); m.position.set(x, y, z); m.frustumCulled = false; parent.add(m);
    rig.cloths.push((t, sway, lift, floor) => {
      const p = g.attributes.position, low = floor + 0.02 - y; // cloth folds back along the floor instead of going through it
      for (let j = 0, i = 0; j <= rows; j++) { const v = j / rows, w = top + (bottom - top) * v ** 0.8; for (let q = 0; q <= cols; q++, i++) { const u = q / cols - 0.5, r = sin(t * 2.6 - v * 5 + u * 5) * 0.035 * v * ripple; const h = -length * v * (1 - 0.22 * abs(lift)) + lift * 0.2 * v * v, under = max(0, low - h); p.setXYZ(i, u * w + sway * v * v * 0.45, max(h, low + 0.004 * v), -under * 0.8 - back * v ** 1.3 + 0.10 * cos(u * PI * 2) * 0.5 * (1 - v) - 0.05 * cos(u * 14) * v + r - abs(lift) * 0.25 * v); } }
      p.needsUpdate = true; g.computeVertexNormals();
    });
  };
  if (kit === 'storm') cape({ top: 0.60, bottom: 0.98, length: 1.16, y: 1.36, z: -0.17, paint: (u, v) => blend(blend(second, suit, smooth(0.45, 1, v)), trim, smooth(0.93, 0.96, v)) });
  if (kit === 'star') cape({ top: 0.54, bottom: 1.05, length: 1.18, y: 1.36, z: -0.15, paint: (u, v) => blend(blend(blend(second, INK, 0.45), suit, smooth(0.35, 1, v)), blend(power, trim, 0.5), max(smooth(0.90, 0.95, v), 0.55 * smooth(0.44, 0.49, abs(u)))) });
  if (kit === 'shadow') { const ring = add(body, tint(new THREE.TorusGeometry(0.17, 0.060, 10, 32), blend(power, second, 0.35)), cloth, [0, 1.40, 0]); ring.rotation.x = PI / 2 - 0.12; }
  if (kit === 'shadow') for (const x of [-1, 1]) cape({ top: 0.11, bottom: 0.16, length: 0.98, y: 1.40, z: -0.12, x: x * 0.16, back: 0.42 + x * 0.06, ripple: 2.6, paint: (u, v) => blend(power, second, smooth(1, 0.3, v)) });

  // Back gear.
  if (kit === 'shadow') { // a folded paper-kite glider
    const kite = pivot(body, 0, 1.12, -0.24);
    for (const x of [-1, 1]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.42, 0, x * 0.60, 0.16, -0.10, 0, -0.10, 0.02, 0, -0.10, 0.02, x * 0.60, 0.16, -0.10, x * 0.12, -0.52, -0.05], 3)); g.setIndex(x > 0 ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5]); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); const col = new Float32Array(18); for (let i = 0; i < 6; i++) blend(i < 3 ? second : suit, power, i === 1 || i === 4 ? 0.55 : i === 5 ? 0.4 : 0.05).toArray(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const wing = pivot(kite, 0, 0, 0); add(wing, g, own(vinyl({ side: THREE.DoubleSide, roughness: 0.6 }, 0.3))); (rig.wings ??= []).push(Object.assign(wing, { userData: { side: x } })); }
  }
  if (kit === 'astro') {
    add(body, sculpt((n, o) => { const q = (abs(n.x) ** 4 + abs(n.y) ** 4 + abs(n.z) ** 4) ** -0.25; return o.set(n.x * q * 0.23, n.y * q * 0.25 + 1.12, n.z * q * 0.10 - 0.28); }, { w: 24, h: 18, paint: (n) => (abs(n.y) < 0.12 ? second : blend(suit, INK, 0.08)) }), metal);
    for (const x of [-1, 1]) {
      add(body, sculpt((n, o) => o.set(n.x * 0.082 * (1 - 0.25 * n.y) + x * 0.25, n.y * 0.24 + 1.06, n.z * 0.082 * (1 - 0.25 * n.y) - 0.30), { w: 18, h: 14, paint: (n) => (n.y > 0.5 ? second : n.y < -0.6 ? INK : trim) }), metal);
      const fire = pivot(body, x * 0.25, 0.83, -0.30); add(fire, sculpt((n, o) => o.set(n.x * 0.055 * (1 + 0.6 * n.y), n.y * 0.13 - 0.10, n.z * 0.055 * (1 + 0.6 * n.y)), { w: 12, h: 10, paint: solid(WHITE) }), light); rig.flames.push(fire); halo(fire, 0.34, [0, -0.10, 0], power, 0.7);
    }
  }
  if (kit === 'ronin') {
    const blade = pivot(body, 0.05, 1.18, -0.25); blade.rotation.z = 0.72;
    add(blade, sculpt((n, o) => o.set(n.x * 0.032, n.y * 0.50 - 0.18, n.z * 0.022), { w: 12, h: 18, paint: (n) => (abs(sin(n.y * 9)) < 0.15 ? trim : INK) }), metal);
    add(blade, sculpt(ball(0.085, 0.016, 0.06, 0, 0.35, 0), { w: 18, h: 8, paint: solid(trim) }), metal); add(blade, sculpt((n, o) => o.set(n.x * 0.027, n.y * 0.14 + 0.48, n.z * 0.027), { w: 12, h: 12, paint: (n) => (sin(n.y * 16) * cos(atan2(n.x, n.z) * 2) > 0 ? second : INK) }), cloth); add(blade, sculpt(ball(0.034, 0.03, 0.034, 0, 0.63, 0), { w: 12, h: 8, paint: solid(WHITE) }), light);
  }
  if (kit === 'ronin' || kit === 'star') for (let i = 0; i < 6; i++) { // armoured skirt
    const a = (i + 0.5) * PI / 3, flap = pivot(body, sin(a) * 0.19 * big, 0.79, cos(a) * 0.145 * big); flap.rotation.set(0, a, 0); const inner = pivot(flap, 0, 0, 0); inner.rotation.x = -0.24; (rig.flaps ??= []).push(inner);
    add(inner, sculpt((n, o) => { const q = (abs(n.x) ** 3 + abs(n.y) ** 3 + abs(n.z) ** 3) ** (-1 / 3); return o.set(n.x * q * 0.098 * (kit === 'star' ? 0.72 - 0.28 * n.y * -1 : 1.05 - 0.1 * n.y), n.y * q * 0.145 - 0.13, n.z * q * 0.02); }, { w: 18, h: 14, paint: (n) => (n.y < -0.62 ? trim : kit === 'star' ? suit : abs(sin(n.y * 7)) < 0.25 ? INK : second) }), metal);
  }

  // Headgear, in the head's own scale (centre 0.45 up, about half a unit in radius).
  const V = new THREE.Vector3(), at = (yaw, pitch, lift = 0) => { V.set(cos(pitch) * sin(yaw), sin(pitch), cos(pitch) * cos(yaw)); const p = f(V, new THREE.Vector3()); p.y -= 0.45; p.multiplyScalar(1 + lift); return [p.x, p.y + 0.45, p.z]; };
  const spring = (px, py, pz, side, tilt) => { const e = pivot(skull, px, py, pz); e.userData = { side, tilt }; e.rotation.z = tilt; rig.ears.push(e); return e; };
  const blade = (h, w, bend, d = 0.03) => (n, o) => { const t = (n.y + 1) / 2; return o.set(n.x * w * (1 - t) ** 0.7 + bend * t * t, t * h, n.z * d * (1 - 0.7 * t) - 0.20 * h * t * t); };
  if (kit === 'storm' || kit === 'star') {
    const band = add(skull, sculpt(shell(f, (n) => smooth(0.33, 0.45, n.y - 0.10 * abs(n.x) + (n.z > 0 ? 0.10 * exp(-n.x * n.x * 30) : 0)) * (1 - smooth(0.56, 0.68, n.y)), kit === 'storm' ? 0.155 : 0.15), { w: 60, h: 48, paint: solid(trim) }), metal); band.renderOrder = 1;
    gem(skull, 0.055, at(0, 0.42, 0.20));
  }
  if (kit === 'storm') for (const x of [-1, 1]) for (let i = 0; i < 3; i++) add(spring(x * (0.44 - i * 0.03), 0.62 + i * 0.12, 0.05 - i * 0.12, x, x * -(0.95 - i * 0.22)), sculpt(blade(0.44 - i * 0.07, 0.085, 0, 0.035), { w: 14, h: 12, paint: (n) => blend(trim, power, smooth(-0.2, 1, n.y)) }), metal);
  if (kit === 'star') { // a sun disc behind the head
    const disc = pivot(skull, 0, 0.62, -0.36); rig.disc = disc;
    add(disc, tint(new THREE.TorusGeometry(0.66, 0.030, 10, 56), trim), metal); add(disc, tint(new THREE.TorusGeometry(0.57, 0.012, 8, 56), WHITE), light); halo(skull, 2.1, [0, 0.62, -0.42], power, 0.32);
    for (let i = 0; i < 12; i++) { const ray = pivot(disc, 0, 0, 0); ray.rotation.z = i * PI / 6; add(ray, sculpt((n, o) => o.set(n.x * 0.045 * (1 - n.y) * 0.7, n.y * (i % 2 ? 0.075 : 0.13) + (i % 2 ? 0.76 : 0.81), n.z * 0.018), { w: 10, h: 8, paint: solid(trim) }), metal); }
  }
  if (kit === 'shadow') {
    add(skull, sculpt(shell(f, (n) => { const a = abs(atan2(n.x, n.z)); return max(smooth(0.80, 1.12, a + 0.55 * max(0, n.y)), smooth(0.42, 0.68, n.y)); }, 0.20), { w: 60, h: 44, paint: (n) => blend(suit, INK, 0.25 * smooth(0.2, -1, n.y)), texture: 64 }), cloth);
    add(spring(0, 0.93, -0.14, 0, 0), sculpt((n, o) => { const t = (n.y + 1) / 2; return o.set(n.x * 0.26 * (1 - t) ** 0.8, t * 0.27 - 0.03, n.z * 0.30 * (1 - t) ** 0.8 - 0.30 * t * t); }, { w: 20, h: 14, paint: solid(suit) }), cloth);
    gem(skull, 0.045, at(0, 0.60, 0.22));
  }
  if (kit === 'magma') { [[0, 0.96, 0.38, 0.20], [-0.19, 0.91, 0.33, 0.17], [0.19, 0.91, 0.33, 0.17], [-0.35, 0.78, 0.27, 0.13], [0.35, 0.78, 0.27, 0.13]].forEach(([x, y, h, w]) => { const e = spring(x, y - 0.08, -0.05, Math.sign(x), -x * 1.5); add(e, sculpt(blade(h, w, x * 0.2, w * 0.8), { w: 14, h: 14, paint: (n) => blend(blend(new THREE.Color('#ffd23f'), power, smooth(-0.9, -0.1, n.y)), new THREE.Color('#e5321b'), smooth(-0.1, 1, n.y)) }), own(new THREE.MeshBasicMaterial({ vertexColors: true }))); rig.flames.push(e); }); halo(skull, 1.35, [0, 1.0, -0.1], power, 0.5); for (const x of [-1, 1]) add(skull, sculpt((n, o) => { const p = at(x * 0.40 + n.x * 0.34, 0.24 + n.y * 0.075 + x * n.x * 0.11, 0.05 + 0.05 * n.z); return o.set(...p); }, { w: 18, h: 10, paint: solid(blend(suit, INK, 0.35)) }), cloth); }
  if (kit === 'astro') {
    if (masked) add(skull, sculpt((n, o) => o.set(n.x * 0.61, n.y * 0.58 + 0.47, n.z * 0.60), { w: 48, h: 34, texture: 192, paint: (n) => { const d = (n.x / 0.80) ** 2 + ((n.y - 0.0) / 0.62) ** 2; return n.z > 0 && d < 1.25 ? blend(blend(blend(c.screen, second, 0.12), second, smooth(0.95, 1.0, d)), suit, smooth(1.17, 1.23, d)) : abs(n.x) < 0.10 ? second : suit; } }), glass);
    else { const dome = add(skull, sculpt(ball(0.70, 0.67, 0.68, 0, 0.48, 0), { w: 40, h: 28, paint: solid(WHITE) }), own(new THREE.MeshPhysicalMaterial({ color: '#dff0ff', transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false }))); dome.renderOrder = 4; }
    add(skull, tint(new THREE.TorusGeometry(0.42, 0.075, 10, 40), second), metal, [0, -0.03, 0]).rotation.x = PI / 2;
    for (const x of [-1, 1]) add(skull, sculpt(ball(0.07, 0.17, 0.17, x * (masked ? 0.60 : 0.69), 0.45, 0), { w: 18, h: 14, paint: (n) => (n.y * n.y + n.z * n.z < 0.3 ? trim : second) }), metal);
    const mast = spring(masked ? 0.60 : 0.69, 0.58, 0, 1, -0.12); add(mast, sculpt((n, o) => o.set(n.x * 0.014, (n.y + 1) * 0.17, n.z * 0.014), { w: 8, h: 8, paint: solid(trim) }), metal); add(mast, sculpt(ball(0.045, 0.045, 0.045, 0, 0.37, 0), { w: 12, h: 8, paint: solid(WHITE) }), light);
  }
  if (kit === 'ronin') {
    add(skull, sculpt(shell(f, (n) => smooth(0.12, 0.40, n.y + (n.z < 0 ? 0.35 : 0.0) - 0.05 * abs(n.x)), 0.20), { w: 52, h: 40, texture: 128, paint: (n) => blend(blend(suit, INK, 0.45 * line(sin(atan2(n.x, n.z) * 6), 0.10)), trim, line(n.y - 0.36, 0.05) * front(n)) }), metal);
    for (let i = 0; i < 3; i++) add(skull, sculpt((n, o) => { const a = atan2(n.x, -n.z) * 0.62, r = 0.62 + i * 0.075 + 0.02 * n.z; return o.set(sin(a) * r * Math.sqrt(max(0.0001, 1 - 0.0 * n.y)), n.y * 0.075 + 0.30 - i * 0.115, -cos(a) * r * 0.92 + 0.012 * n.z); }, { w: 36, h: 10, paint: (n) => (n.y < -0.45 ? trim : i % 2 ? suit : second) }), own(vinyl({ roughness: 0.3, side: THREE.DoubleSide }, 0.25, 0.8)));
    for (const x of [-1, 1]) add(skull, sculpt((n, o) => { const t = (n.y + 1) / 2, w = 0.075 * (1 - t) ** 0.6; return o.set(n.x * w + x * (0.07 + 0.50 * sin(t * 1.5)), 0.74 + 0.62 * t ** 1.4, n.z * w * 0.5 + 0.50 - 0.18 * t); }, { w: 14, h: 20, paint: solid(trim) }), metal);
    gem(skull, 0.07, [0, 0.78, 0.55]);
  }

  // Drifting sparks around the hero.
  const count = 12, spots = new THREE.BufferGeometry(); own(spots); spots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const points = new THREE.Points(spots, own(new THREE.PointsMaterial({ map: softDot(), color: blend(power, WHITE, 0.2), size: 0.085, transparent: true, depthWrite: false }))); points.frustumCulled = false; points.renderOrder = 3; body.add(points);
  rig.motes = (t, energy) => { const p = spots.attributes.position, rise = rock || kit === 'storm' ? 1 : 0.35; for (let i = 0; i < count; i++) { const s = i * 1.7, v = (t * (0.16 + 0.05 * (i % 3)) * rise * (1 + energy) + i / count) % 1, a = s * 2.4 + t * (kit === 'storm' ? 1.6 : 0.5), r = 0.50 + 0.16 * sin(s * 3 + t) + 0.12 * energy; p.setXYZ(i, cos(a) * r, 0.15 + (kit === 'storm' ? 1 - v : v) * 1.75, sin(a) * r * 0.8); } p.needsUpdate = true; };
}

// Everything on a hero that moves by itself. Called once a frame.
export function animateHero(rig, t, { sway, lift, energy, floor, alx, arx, llx, lrx, raise }) {
  for (const c of rig.cloths) c(t, sway, lift, floor);
  for (const h of rig.halos) h.scale.setScalar(h.userData.size * (1 + 0.10 * sin(t * 3.1 + h.position.x * 9) + 0.35 * energy));
  for (let i = 0; i < rig.flames.length; i++) rig.flames[i].scale.set(1 + 0.05 * sin(t * 17 + i * 2), 1 + 0.12 * sin(t * 13 + i * 1.7) + 0.35 * energy, 1);
  if (rig.disc) rig.disc.rotation.z = t * 0.25;
  if (rig.flaps) for (let i = 0; i < rig.flaps.length; i++) rig.flaps[i].rotation.x = -0.24 - max(0, -(i < 1 || i > 4 ? (i ? llx : lrx) : 0)) * 0.6 - abs(lift) * 0.25 + 0.03 * sin(t * 2 + i);
  rig.elbowL.rotation.x = -(0.30 + 0.75 * max(0, min(1.6, -alx)) + raise * 0.25); rig.elbowR.rotation.x = -(0.30 + 0.75 * max(0, min(1.6, -arx)) + raise * 0.25);
  rig.kneeL.rotation.x = 0.10 + 0.85 * max(0, llx) + 0.62 * max(0, min(-llx - 0.35, 1.9 + 1.6 * llx)); rig.kneeR.rotation.x = 0.10 + 0.85 * max(0, lrx) + 0.62 * max(0, min(-lrx - 0.35, 1.9 + 1.6 * lrx));
  rig.motes(t, energy);
}

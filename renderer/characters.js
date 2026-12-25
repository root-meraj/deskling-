// Original characters, sculpted in code: one rig, nine species and a set of heroes (heroes.js), no model files.
// Every surface is a function from a direction to a point, so shapes, normals, painted textures and face decals always agree.
import * as THREE from '../node_modules/three/build/three.module.js';
import { createPerson } from './people.js';
import { KITS, animateHero, buildHero, crack, isMasked } from './heroes.js';

export const SPECIES = ['cat', 'dog', 'bunny', 'panda', 'fox', 'dragon', 'ghost', 'robot', 'human', 'hero', 'person'];
export { KITS };
export const ACTIONS = ['idle', 'walk', 'sit', 'sleep', 'dance', 'sing', 'wave', 'jump', 'spin', 'laugh', 'sad', 'think', 'eat', 'dizzy', 'held',
  'boop', 'tickle', 'catch', 'peek', 'yawn', 'stretch', 'love', 'angry'];
const ONCE = { wave: 2, jump: 1.05, spin: 1.3, laugh: 2.2, eat: 2.6, dizzy: 2.8, boop: 1.5, tickle: 2.2, catch: 0.8, yawn: 2.6, stretch: 2.6, love: 2.6, angry: 2.2 };

const { sin, cos, abs, max, min, PI, exp } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const color = (hex, fallback) => new THREE.Color(/^#[0-9a-f]{6}$/i.test(hex) ? hex : fallback);
const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const blend = (a, b, t) => a.clone().lerp(b, t);
const WHITE = new THREE.Color('#ffffff'), INK = new THREE.Color('#2a1a22'), PINK = new THREE.Color('#ff7f93');
const DEFAULTS = {
  cat: ['#f6b26b', '#d9823b', '#fff3e0', '#3f8f5b'], dog: ['#d9a066', '#8a5a34', '#fff1dc', '#5a3825'], bunny: ['#f3e6ee', '#f2a7bd', '#ffffff', '#a0496b'],
  panda: ['#fbf7f2', '#2f2a33', '#ffffff', '#4a3a35'], fox: ['#ee7b35', '#4a2a24', '#fff4e6', '#a65a1c'], dragon: ['#6cc5a1', '#f2a65a', '#fdeec0', '#d1495b'],
  ghost: ['#eef1ff', '#b9b8f2', '#ffffff', '#5a55b8'], robot: ['#9fc4d8', '#ff9d4d', '#e8f3f8', '#6ff2e0'], human: ['#4f86c6', '#39435a', '#ffffff', '#5a3825'], hero: ['#1d4e6b', '#e8892b', '#f0c65a', '#58e6ff'],
};

// ---- Surfaces -------------------------------------------------------------------------------------------------------
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
const EPS = 0.012;
const direction = (yaw, pitch, out) => out.set(cos(pitch) * sin(yaw), sin(pitch), cos(pitch) * cos(yaw));
function normalAt(f, n, out) {
  const flat = abs(n.y) > 0.98;
  B.set(flat ? 1 : 0, flat ? 0 : 1, 0).cross(n).normalize(); C.copy(n).cross(B);
  const p = f(n, new THREE.Vector3()), q = f(A.copy(n).addScaledVector(B, EPS).normalize(), new THREE.Vector3()).sub(p), r = f(A.copy(n).addScaledVector(C, EPS).normalize(), new THREE.Vector3()).sub(p);
  return out.copy(q.cross(r)).normalize();
}
// f(n, out) places a point; paint(n, p) gives its colour; shade(n, p) is a soft baked shadow from 0 to 1.
function sculpt(f, { w = 24, h = 16, paint, shade, glow, texture = 0 } = {}) {
  const pos = [], nor = [], uv = [], col = [], idx = [], n = new THREE.Vector3(), p = new THREE.Vector3();
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
    direction(-PI + (i / w) * 2 * PI, PI / 2 - (j / h) * PI, n);
    f(n, p); normalAt(f, n, N);
    pos.push(p.x, p.y, p.z); nor.push(N.x, N.y, N.z); uv.push(i / w, 1 - j / h);
    const s = shade ? shade(n, p) : 1, c = texture ? WHITE : paint(n, p);
    col.push(c.r * s, c.g * s, c.b * s);
    if (i < w && j < h) { const a = j * (w + 1) + i, b = a + w + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  if (texture) g.userData.map = paintTexture(f, paint, texture);
  if (texture && glow) g.userData.glow = paintTexture(f, glow, texture);
  return g;
}
function paintTexture(f, paint, size) {
  const W = size * 2, data = new Uint8Array(W * size * 4), n = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  for (let j = 0; j < size; j++) for (let i = 0; i < W; i++) {
    direction(-PI + ((i + 0.5) / W) * 2 * PI, -PI / 2 + ((j + 0.5) / size) * PI, n);
    c.copy(paint(n, f(n, p))).convertLinearToSRGB(); data.set([c.r * 255, c.g * 255, c.b * 255, 255], (j * W + i) * 4);
  }
  const t = new THREE.DataTexture(data, W, size);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); return g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
const ball = (x, y, z, cx = 0, cy = 0, cz = 0) => (n, o) => o.set(n.x * x + cx, n.y * y + cy, n.z * z + cz);
// Soft vinyl: standard material plus a gentle light along the edges, which also lifts it off a dark wallpaper.
// shine > 0 adds a painted studio reflection, which reads as metal without needing an environment map.
function vinyl(options = {}, rim = 0.32, shine = 0) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0, ...options });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
      `float edge = 1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);\noutgoingLight += (diffuseColor.rgb * 0.6 + 0.4) * pow(edge, 3.0) * ${rim.toFixed(2)};\n${shine ? `vec3 mirror = reflect(-normalize(vViewPosition), normalize(normal));\noutgoingLight = mix(outgoingLight, outgoingLight * (0.55 + 0.75 * smoothstep(-0.7, 0.8, mirror.y)), ${shine.toFixed(2)}) + (diffuseColor.rgb * 0.7 + 0.3) * (smoothstep(0.42, 0.62, mirror.y) * (1.0 - smoothstep(0.74, 0.92, mirror.y)) * 0.34 + smoothstep(0.55, 0.85, -mirror.x) * 0.16) * ${shine.toFixed(2)};\n` : ''}#include <opaque_fragment>`);
  };
  m.userData.look = [rim, shine];
  m.customProgramCacheKey = () => `vinyl${rim}/${shine}`;
  return m;
}

// ---- Face decals: one small drawing sheet, 4 x 4 tiles ----------------------------------------------------------------
const TILE = { open: 0, happy: 1, closed: 2, heart: 3, dizzy: 4, spark: 5, tight: 6, soft: 7, smile: 8, cat: 9, talk: 10, frown: 11, wavy: 12, o: 13, laugh: 14, puff: 15 };
function drawFace({ eyes, line, mouthLine, white, glow }) {
  const S = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = S * 4;
  const g = canvas.getContext('2d'), css = (c) => `#${c.getHexString()}`;
  const tile = (i, draw) => { g.save(); g.beginPath(); g.rect((i % 4) * S, (i >> 2) * S, S, S); g.clip(); g.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); g.lineCap = g.lineJoin = 'round'; draw(); g.restore(); };
  const oval = (x, y, rx, ry, fill) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 2 * PI); g.fillStyle = fill; g.fill(); };
  const stroke = (c, w, path) => { g.strokeStyle = css(c); g.lineWidth = w; g.beginPath(); path(); g.stroke(); };
  const eye = (sparkle) => {
    if (glow === 'slit') { g.shadowColor = css(eyes); g.shadowBlur = 24; g.beginPath(); g.moveTo(-92, -46); g.quadraticCurveTo(-10, -14, 84, 22); g.quadraticCurveTo(52, 62, -14, 52); g.quadraticCurveTo(-78, 36, -92, -46); g.closePath(); for (let i = 0; i < 2; i++) { g.fillStyle = css(blend(eyes, WHITE, i ? 0.32 : 0)); g.fill(); g.shadowBlur = 8; g.scale(0.82, 0.74); } return; }
    if (glow) { g.shadowColor = css(eyes); g.shadowBlur = 26; g.beginPath(); g.roundRect(-52, -78, 104, 156, 50); g.fillStyle = css(eyes); g.fill(); g.shadowBlur = 0; oval(-16, -38, 17, 24, '#ffffffcc'); return; }
    let rx = 84, ry = 108;
    if (white) { oval(0, 0, 92, 112, css(line)); oval(0, 5, 86, 104, '#fffdfb'); rx = 64; ry = 86; }
    else oval(0, 0, 91, 115, '#ffffff66');
    const y = white ? 8 : 0, iris = g.createLinearGradient(0, y - ry, 0, y + ry), dark = blend(eyes, INK, 0.86);
    iris.addColorStop(0, css(dark)); iris.addColorStop(0.45, css(blend(eyes, INK, 0.62))); iris.addColorStop(1, css(blend(eyes, WHITE, 0.12)));
    oval(0, y, rx, ry, iris); oval(0, y - ry * 0.06, rx * 0.56, ry * 0.58, css(dark));
    const low = g.createRadialGradient(0, y + ry * 0.62, 2, 0, y + ry * 0.62, rx * 0.72); low.addColorStop(0, `${css(blend(eyes, WHITE, 0.55))}dd`); low.addColorStop(1, `${css(eyes)}00`);
    g.save(); g.beginPath(); g.ellipse(0, y, rx, ry, 0, 0, 2 * PI); g.clip(); g.fillStyle = low; g.fillRect(-rx, y, rx * 2, ry); g.restore();
    oval(-rx * 0.32, y - ry * 0.42, rx * 0.36, ry * 0.29, '#ffffff'); oval(rx * 0.36, y + ry * 0.32, rx * 0.17, ry * 0.14, '#ffffffee');
    if (sparkle) for (const [x, yy, r] of [[30, -40, 26], [-34, 40, 18]]) { g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * PI / 4, q = k % 2 ? r * 0.3 : r; g.lineTo(x + cos(a) * q, yy + sin(a) * q); } g.fillStyle = '#fff'; g.fill(); }
  };
  tile(TILE.open, () => eye(false)); tile(TILE.spark, () => eye(true));
  tile(TILE.happy, () => stroke(line, 26, () => { g.moveTo(-76, 34); g.quadraticCurveTo(0, -78, 76, 34); }));
  tile(TILE.closed, () => stroke(line, 24, () => { g.moveTo(-76, -6); g.quadraticCurveTo(0, 62, 76, -6); }));
  tile(TILE.soft, () => stroke(line, 24, () => { g.moveTo(-72, 10); g.quadraticCurveTo(0, 34, 72, 10); }));
  tile(TILE.tight, () => stroke(line, 26, () => { g.moveTo(-58, -56); g.lineTo(50, 0); g.lineTo(-58, 56); }));
  tile(TILE.heart, () => { const h = (s, c) => { g.beginPath(); g.moveTo(0, 92 * s); g.bezierCurveTo(-150 * s, -10 * s, -84 * s, -122 * s, 0, -46 * s); g.bezierCurveTo(84 * s, -122 * s, 150 * s, -10 * s, 0, 92 * s); g.fillStyle = c; g.fill(); }; h(1.08, '#ffffff'); h(0.94, '#f0325c'); oval(-36, -36, 15, 20, '#ffffffcc'); });
  tile(TILE.dizzy, () => { if (luma(line) > 0.3) oval(0, 0, 96, 96, '#00000033'); stroke(line, 17, () => { for (let a = 0; a < 5.2 * PI; a += 0.2) g.lineTo(cos(a) * a * 5.2, sin(a) * a * 5.2); }); });
  const inside = (path) => { g.beginPath(); path(); g.closePath(); g.fillStyle = '#6b1c2e'; g.fill(); g.save(); g.clip(); oval(0, 72, 58, 46, '#ff7d8f'); g.restore(); g.strokeStyle = css(mouthLine); g.lineWidth = 11; g.stroke(); };
  tile(TILE.smile, () => stroke(mouthLine, 19, () => { g.moveTo(-54, -14); g.quadraticCurveTo(0, 48, 54, -14); }));
  tile(TILE.cat, () => stroke(mouthLine, 18, () => { g.moveTo(-68, -8); g.quadraticCurveTo(-36, 46, 0, -4); g.quadraticCurveTo(36, 46, 68, -8); g.moveTo(0, -4); g.lineTo(0, -40); }));
  tile(TILE.talk, () => inside(() => { g.moveTo(-60, -42); g.quadraticCurveTo(0, -58, 60, -42); g.quadraticCurveTo(56, 78, 0, 80); g.quadraticCurveTo(-56, 78, -60, -42); }));
  tile(TILE.laugh, () => inside(() => { g.moveTo(-96, -48); g.quadraticCurveTo(0, -28, 96, -48); g.quadraticCurveTo(84, 92, 0, 94); g.quadraticCurveTo(-84, 92, -96, -48); }));
  tile(TILE.o, () => inside(() => g.ellipse(0, 10, 44, 58, 0, 0, 2 * PI)));
  tile(TILE.frown, () => stroke(mouthLine, 19, () => { g.moveTo(-50, 26); g.quadraticCurveTo(0, -36, 50, 26); }));
  tile(TILE.wavy, () => stroke(mouthLine, 18, () => { g.moveTo(-72, 4); for (let x = -72; x <= 72; x += 6) g.lineTo(x, sin(x / 11.5) * 15); }));
  tile(TILE.puff, () => stroke(mouthLine, 19, () => { g.moveTo(-28, 8); g.quadraticCurveTo(0, -14, 28, 8); }));
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// A patch that hugs the head around its own centre, so it can be moved and squashed for looking and blinking.
function decal(f, yaw, pitch, w, h, material, lift = 0.012) {
  const k = 10, pos = [], idx = [], n = new THREE.Vector3(), p = new THREE.Vector3(), c = f(direction(yaw, pitch, n), new THREE.Vector3()), r = c.length();
  for (let j = 0; j <= k; j++) for (let i = 0; i <= k; i++) {
    const u = i / k - 0.5, v = 0.5 - j / k; direction(yaw + (u * w) / r / cos(pitch), pitch + (v * h) / r, n); f(n, p); normalAt(f, n, N);
    p.addScaledVector(N, lift + 0.02 * max(0, 1 - 4 * (u * u + v * v))).sub(c); pos.push(p.x, p.y, p.z);
    if (i < k && j < k) { const a = j * (k + 1) + i, b = a + k + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((k + 1) ** 2 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.position.copy(c); m.userData = { home: c.clone(), tile: -1 }; m.renderOrder = 2;
  return m;
}
function setTile(mesh, index, flip = false) {
  const key = index * 2 + (flip ? 1 : 0); if (mesh.userData.tile === key) return; mesh.userData.tile = key;
  const uv = mesh.geometry.attributes.uv, k = 10, pad = 0.004;
  for (let j = 0; j <= k; j++) for (let i = 0; i <= k; i++) {
    const u = flip ? 1 - i / k : i / k; uv.setXY(j * (k + 1) + i, mix((index % 4) / 4 + pad, (index % 4 + 1) / 4 - pad, u), 1 - mix((index >> 2) / 4 + pad, ((index >> 2) + 1) / 4 - pad, j / k));
  }
  uv.needsUpdate = true;
}

// An own-face picture is raw RGB pixels in base64: fixed size, so it is easy to check and needs no image decoder.
export const FACE = { w: 128, h: 160 };
export function decodeFace(text) {
  if (typeof text !== 'string' || text.length !== FACE.w * FACE.h * 4) return null;
  try { return Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0)); } catch { return null; }
}

// ---- Species ----------------------------------------------------------------------------------------------------------
const HEAD_Y = 0.755; // neck height; the head shape is centred 0.45 above it
function headShape(species) {
  const [x, y, z, box] = { cat: [0.60, 0.49, 0.50, 2.25], dog: [0.55, 0.51, 0.50, 2.2], bunny: [0.53, 0.49, 0.48, 2.1], panda: [0.62, 0.52, 0.51, 2.15], fox: [0.60, 0.47, 0.49, 2.1],
    dragon: [0.56, 0.50, 0.50, 2.2], ghost: [0.56, 0.53, 0.50, 2.05], hero: [0.47, 0.53, 0.49, 2.35], robot: [0.60, 0.45, 0.46, 5], human: [0.52, 0.52, 0.50, 2.2] }[species];
  const cheek = { cat: 0.10, dog: 0.06, bunny: 0.12, panda: 0.12, fox: 0.10, dragon: 0.07, ghost: 0, robot: 0, human: 0.05, hero: 0.02 }[species];
  const snout = { cat: 0.035, dog: 0.10, bunny: 0.04, panda: 0.06, fox: 0.13, dragon: 0.12, ghost: 0, robot: 0, human: 0, hero: 0 }[species];
  const wide = species === 'dragon' ? 5 : species === 'dog' ? 9 : 12;
  return (n, o) => {
    const k = (abs(n.x) ** box + abs(n.y) ** box + abs(n.z) ** box) ** (-1 / box), low = exp(-((n.y + 0.32) ** 2) * 7);
    const s = snout * exp(-(n.x * n.x * wide + (n.y + 0.26) ** 2 * 16)) * (n.z > 0 ? 1 : 0);
    return o.set(n.x * k * x * (1 + cheek * low), n.y * k * y + 0.45, n.z * k * z + s);
  };
}
function headPaint(species, c) {
  // The person's own cartoon face, wrapped around the front of the head and faded into the skin colour.
  const spot = new THREE.Color(), ownFace = (n, base) => {
    if (!c.face || n.z <= 0) return base;
    const u = Math.atan2(n.x, n.z) / 0.98, v = (Math.asin(clamp(n.y, -1, 1)) + 0.10) / 0.92, d = u * u + v * v;
    if (d >= 1) return base;
    const x = clamp((u + 1) / 2 * (FACE.w - 1), 0, FACE.w - 1.001), y = clamp((1 - v) / 2 * (FACE.h - 1), 0, FACE.h - 1.001), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (q, p, k) => c.face[((j + p) * FACE.w + i + q) * 3 + k];
    const ch = (k) => mix(mix(at(0, 0, k), at(1, 0, k), a), mix(at(0, 1, k), at(1, 1, k), a), b) / 255;
    return blend(base, spot.setRGB(ch(0), ch(1), ch(2), THREE.SRGBColorSpace), 1 - smooth(0.62, 0.98, d));
  };
  const blush = (n, base, y = -0.27, a = 0.5) => { const d = min((n.x - 0.62) ** 2, (n.x + 0.62) ** 2) * 1.2 + (n.y - y) ** 2 * 2.6; return n.z > 0 ? blend(base, PINK, a * (1 - smooth(0.005, 0.035, d))) : base; };
  const muzzle = (n, w = 1, y = -0.33) => (n.z > 0 ? 1 - smooth(0.085, 0.10, (n.x / w) ** 2 + ((n.y - y) * 1.35) ** 2) : 0);
  return {
    cat: (n) => {
      const band = abs(n.x) < 0.34 && n.y > 0.5 && n.z > -0.3 ? smooth(0.55, 0.75, cos(n.x * 21)) * smooth(0.5, 0.62, n.y - abs(n.x) * 0.3) : 0;
      const side = abs(n.x) > 0.8 ? smooth(0.5, 0.8, sin(n.y * 17 + 1.2)) * smooth(0.8, 0.88, abs(n.x)) * (1 - smooth(0.2, 0.3, abs(n.y + 0.1))) : 0;
      return blush(n, blend(blend(c.body, c.accent, max(band, side)), c.belly, muzzle(n, 1.15)));
    },
    dog: (n) => blush(n, blend(blend(c.body, c.accent, n.z > 0 ? 1 - smooth(0.075, 0.09, (n.x - 0.42) ** 2 + (n.y - 0.12) ** 2 * 0.75) : 0), c.belly, max(muzzle(n, 1.1), (1 - smooth(0.07, 0.1, abs(n.x) + max(0, 0.1 - n.y) * 0.2)) * smooth(-0.3, 0, n.y) * (n.z > 0 ? 1 : 0)))),
    bunny: (n) => blush(n, blend(c.body, c.belly, muzzle(n, 1)), -0.26, 0.6),
    panda: (n) => { const x = abs(n.x) - 0.43, y = n.y + 0.03; return blush(n, blend(c.body, c.accent, n.z > 0 ? 1 - smooth(0.066, 0.076, (x * 0.88 + y * 0.45) ** 2 * 1.25 + (y * 0.88 - x * 0.45) ** 2 * 0.72) : 0), -0.4, 0.45); },
    fox: (n) => blush(n, blend(c.body, c.belly, smooth(-0.015, 0.015, -n.y - 0.13 + abs(n.x) * 0.42 - (n.z < 0 ? 0.5 : 0) - smooth(0.25, 0, abs(n.x)) * 0.12)), -0.3, 0.4),
    dragon: (n) => { const spot = n.y > 0.3 && n.z > -0.4 ? 1 - smooth(0.006, 0.009, min((n.x - 0.42) ** 2 + (n.y - 0.72) ** 2, (n.x - 0.56) ** 2 + (n.y - 0.56) ** 2, (n.x + 0.48) ** 2 + (n.y - 0.66) ** 2)) : 0; return blush(n, blend(blend(c.body, INK, spot * 0.18), c.belly, muzzle(n, 1.35, -0.42))); },
    ghost: (n) => blush(n, blend(c.body, c.accent, smooth(-0.2, -1, n.y) * 0.35), -0.24, 0.55),
    robot: (n) => { const k = (abs(n.x) ** 5 + abs(n.y) ** 5 + abs(n.z) ** 5) ** -0.2, x = abs(n.x * k), y = abs(n.y * k), d = (x / 0.80) ** 6 + (y / 0.74) ** 6; const front = n.z > 0 ? smooth(0.70, 0.78, n.z * k) : 0; return blend(c.body, blend(blend(c.body, c.belly, 1 - smooth(1.45, 1.75, d)), c.screen, 1 - smooth(0.92, 1.08, d)), front); },
    human: (n) => ownFace(n, blush(n, c.skin, -0.28, luma(c.skin) < 0.12 ? 0.2 : 0.3)),
    hero: (n) => {
      if (isMasked(c.hero)) {
        if (c.hero.kit === 'magma') return blend(blend(c.body, INK, 0.3), c.eyes, (1 - smooth(0.02, 0.055, crack(n))) * (n.z > 0 ? 0.85 * smooth(0.30, 0.55, Math.hypot(n.x, n.y + 0.12)) : 0.85));
        if (c.hero.kit === 'ronin') { const jaw = -0.20 - 0.35 * abs(n.x), low = smooth(0.02, -0.02, n.y - jaw); return blend(blend(INK, c.accent, low), c.belly, 1 - smooth(0.018, 0.04, abs(n.y - jaw))); }
        return blend(INK, c.body, 0.12);
      }
      if (c.face) return ownFace(n, c.skin);
      const mask = c.hero.kit === 'storm' && n.z > 0 ? smooth(0.23, 0.20, abs(n.y - 0.02 - 0.18 * n.x * n.x) + 0.10 * exp(-n.x * n.x * 60)) : 0;
      return blend(c.skin, blend(c.body, INK, 0.35), mask);
    },
  }[species];
}

function build(species, c, human, own) {
  const rig = {}, root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  const skin = own(vinyl(species === 'robot' ? { roughness: 0.32, metalness: 0.15 } : {})), gloss = own(vinyl({ roughness: 0.18 }, 0.2));
  const add = (parent, geometry, material = skin, at) => {
    own(geometry); const { map, glow } = geometry.userData;
    if (map) material = own(vinyl({ map: own(map), roughness: material.roughness, metalness: material.metalness, side: material.side, ...(glow && { emissive: 0xffffff, emissiveMap: own(glow) }) }, ...(material.userData.look ?? [])));
    const m = new THREE.Mesh(geometry, material); if (at) m.position.set(...at); parent.add(m); return m;
  };
  const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const solid = (col) => () => col;
  const isGhost = species === 'ghost', isHuman = species === 'human', isRobot = species === 'robot';

  const isHero = species === 'hero', masked = isHero && isMasked(c.hero), skull = isHero ? pivot(head, 0, 0, 0) : head;
  if (!isHero) {
  // Body. Darker towards the neck and the ground: a cheap stand-in for soft shadows.
  const bodyShape = isGhost
    ? (n, o) => { const a = Math.atan2(n.x, n.z), low = smooth(0.1, -0.9, n.y), r = 0.45 + 0.05 * low; return o.set(n.x * r * (1 + 0.05 * low * cos(a * 6)), n.y * (n.y > 0 ? 0.42 : 0.52 + 0.055 * low * cos(a * 6) - 0.25 * smooth(-0.80, -1, n.y)) + 0.62, n.z * r * 0.92 * (1 + 0.05 * low * cos(a * 6))); }
    : isRobot ? (n, o) => { const k = (abs(n.x) ** 4 + abs(n.y) ** 4 + abs(n.z) ** 4) ** -0.25; return o.set(n.x * k * 0.31, n.y * k * 0.32 + 0.5, n.z * k * 0.26); }
      : (n, o) => { const fat = species === 'panda' ? 1.14 : isHuman ? 0.94 : 1, r = (0.345 + 0.05 * smooth(0.5, -0.5, n.y)) * fat; return o.set(n.x * r, n.y * 0.40 + 0.51, n.z * r * 0.9 + 0.02 * smooth(0.6, -0.4, n.y) * (n.z > 0 ? 1 : 0)); };
  const patch = (n) => (n.z > 0 ? 1 - smooth(0.36, 0.40, n.x * n.x * 1.7 + (n.y + 0.12) ** 2) : 0);
  const bodyPaint = {
    human: (n) => blend(blend(c.shirt, blend(c.pants, INK, 0.35), 1 - smooth(-0.37, -0.35, n.y)), c.pants, 1 - smooth(-0.43, -0.41, n.y)),
    ghost: (n) => blend(c.body, c.accent, smooth(0.0, -0.95, n.y) * 0.6),
    robot: (n) => { const k = (abs(n.x) ** 4 + abs(n.y) ** 4 + abs(n.z) ** 4) ** -0.25, x = n.x * k, y = n.y * k; if (n.z * k < 0.7) return c.body; const q = Math.hypot(x, y - 0.12); return blend(blend(blend(c.body, c.belly, (1 - smooth(0.46, 0.50, abs(x))) * (1 - smooth(0.035, 0.065, abs(y + 0.48)))), c.belly, 1 - smooth(0.26, 0.30, q)), c.accent, 1 - smooth(0.19, 0.23, q)); },
    dragon: (n) => { const p = patch(n); return blend(c.body, blend(c.belly, c.accent, smooth(0.8, 0.95, sin(n.y * 19)) * 0.35), p); },
    panda: (n) => blend(c.body, c.accent, smooth(0.42, 0.46, n.y)),
  }[species] ?? ((n) => blend(c.body, c.belly, patch(n)));
  add(body, sculpt(bodyShape, { w: 40, h: 26, paint: bodyPaint, texture: 128, shade: (n) => 1 - (isGhost ? 0 : 0.34) * smooth(0.5, 1, n.y) - (isGhost ? 0 : 0.18 * smooth(-0.55, -1, n.y)) }));

  // Limbs. Hands and feet have their own colour and a slight mitten shape.
  const sleeve = isHuman ? c.shirt : ['panda', 'fox'].includes(species) ? c.accent : species === 'ghost' ? c.body : c.body, hand = isHuman ? c.skin : ['cat', 'dog', 'bunny'].includes(species) ? c.belly : isRobot ? c.accent : species === 'dragon' ? c.body : sleeve;
  const leg = isHuman ? c.pants : ['panda', 'fox'].includes(species) ? c.accent : c.body, foot = isHuman ? blend(c.shirt, INK, 0.45) : ['cat', 'dog', 'bunny'].includes(species) ? c.belly : isRobot ? c.accent : leg;
  for (const [side, x] of [['L', -1], ['R', 1]]) {
    const arm = pivot(body, x * (isGhost ? 0.43 : 0.285), isGhost ? 0.62 : 0.69, isGhost ? 0.08 : 0.02);
    add(arm, sculpt((n, o) => { const t = (1 - n.y) / 2, r = 0.083 + 0.035 * smooth(0.45, 0.9, t); return o.set(n.x * r, -0.31 * t + 0.06, n.z * r * 1.05); }, { w: 18, h: 14, paint: (n) => (n.y < -0.28 ? hand : sleeve), shade: (n) => 1 - 0.2 * smooth(0.3, 1, n.y) }));
    rig[`arm${side}`] = arm;
    if (isGhost) continue;
    const l = pivot(body, x * 0.165, 0.24, 0);
    const big = species === 'bunny' ? 1.25 : 1;
    const sole = (n, o) => { const f = smooth(0.1, -0.7, n.y); return o.set(n.x * (0.118 + 0.012 * f), n.y * 0.135 - 0.105, n.z * (0.115 + 0.05 * f) * (n.z > 0 ? big : 1) + 0.035 * f * big); };
    add(l, sculpt(sole, { w: 20, h: 14, paint: (n) => (n.y < -0.05 ? foot : leg), shade: (n) => 1 - 0.28 * smooth(-0.4, -1, n.y) }));
    if (!isHuman && !isRobot && species !== 'dragon') for (const [px, pz, r] of [[0, -0.10, 0.042], [-0.40, 0.34, 0.021], [0, 0.46, 0.021], [0.40, 0.34, 0.021]]) { const q = sole(new THREE.Vector3(px, -1, pz).normalize(), new THREE.Vector3()), pad = add(l, sculpt(ball(r, 0.007, r * 0.9), { w: 10, h: 6, paint: solid(PINK) }), skin, [q.x, q.y, q.z]); pad.rotation.set(-pz * 0.75, 0, px * 0.8); }
    rig[`leg${side}`] = l;
  }

  }

  // Head and face.
  const f = headShape(species);
  if (isHero) skull.scale.setScalar(0.60);
  add(skull, sculpt(f, { w: 56, h: 38, paint: headPaint(species, c), texture: 256, shade: (n) => 1 - (isGhost ? 0 : 0.15) * smooth(-0.6, -1, n.y) }));
  const dark = isRobot || species === 'panda' || ((isHuman || isHero) && luma(c.skin) < 0.10), skinDark = (isHuman || (isHero && !masked)) && luma(c.skin) < 0.10;
  const face = own(new THREE.MeshBasicMaterial({ map: own(drawFace({ eyes: isHero && !masked ? new THREE.Color('#4a2f22') : c.eyes, line: isRobot || masked ? c.eyes : dark ? blend(isHuman || isHero ? c.skin : c.accent, WHITE, 0.82) : c.hero?.kit === 'storm' ? WHITE : INK, mouthLine: masked && c.hero.kit === 'ronin' ? INK : isRobot || masked ? c.eyes : skinDark ? blend(c.skin, WHITE, 0.55) : INK, white: isHuman || isHero, glow: isRobot ? 'box' : masked ? 'slit' : '' })), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  // An astronaut's face shows on the visor, so its decals sit on the visor's surface.
  const faceF = masked && c.hero.kit === 'astro' ? (n, o) => o.set(n.x * 0.615, n.y * 0.585 + 0.47, n.z * 0.605) : f;
  const eyeY = { fox: 0.03, dragon: 0.1, ghost: 0.02, robot: 0.06, human: -0.06, hero: -0.02 }[species] ?? 0, eyeX = { fox: 0.47, dragon: 0.46, robot: 0.40, human: 0.38, hero: 0.40, panda: 0.44, cat: 0.47 }[species] ?? 0.43, size = { panda: 0.33, human: 0.345, robot: 0.40, fox: 0.36, hero: masked ? 0.40 : 0.30 }[species] ?? 0.385;
  rig.eyes = [-1, 1].map((x) => { const e = decal(faceF, x * eyeX, eyeY, size, size, face); own(e.geometry); skull.add(e); setTile(e, TILE.open); return e; });
  const mouthY = { cat: -0.43, dog: -0.45, bunny: -0.42, panda: -0.44, fox: -0.45, dragon: -0.42, robot: -0.36, human: -0.45 }[species] ?? -0.34;
  rig.mouth = decal(faceF, 0, mouthY, 0.25, 0.25, face, 0.014); own(rig.mouth.geometry); skull.add(rig.mouth);
  rig.rest = ['cat', 'bunny', 'fox'].includes(species) ? TILE.cat : TILE.smile;
  setTile(rig.mouth, rig.rest);
  const browColor = isRobot ? c.eyes : isHuman || isHero ? (human.hairStyle === 'bald' && !human.beard ? blend(c.skin, INK, 0.6) : c.hair) : species === 'panda' ? c.accent : blend(c.body, INK, 0.62);
  if (c.face) for (const m of [...rig.eyes, rig.mouth]) m.userData.own = true;
  rig.brows = isGhost || masked || c.face ? [] : [-1, 1].map((x) => { const n = direction(x * eyeX, eyeY + (isHero ? 0.33 : isHuman ? 0.42 : 0.47), new THREE.Vector3()), p = f(n, new THREE.Vector3()), b = pivot(skull, p.x, p.y, p.z + 0.006); b.userData.y = p.y; add(b, sculpt((q, o) => o.set(q.x * 0.062, q.y * 0.014 + 0.012 * (1 - q.x * q.x), q.z * 0.014 - q.x * q.x * 0.008), { w: 12, h: 6, paint: solid(browColor) })); return b; });
  if (!isGhost && !isRobot && !masked && !c.face) {
    const p = f(direction(0, isHuman || isHero ? -0.23 : -0.21, new THREE.Vector3()), new THREE.Vector3()), s = { dog: 1.35, bunny: 0.8, human: 0.72, dragon: 0.01, panda: 1.15 }[species] ?? 0.95;
    rig.nose = add(skull, sculpt((n, o) => o.set(n.x * 0.052 * s * (isHuman || isHero ? 0.8 : 1 + 0.25 * n.y), n.y * 0.036 * s, n.z * 0.034 * s), { w: 16, h: 10, paint: solid(isHuman || isHero ? blend(c.skin, PINK, 0.18) : species === 'bunny' || species === 'cat' ? PINK : INK) }), isHuman || isHero ? skin : gloss, [p.x, p.y, p.z + 0.006]);
    if (species === 'dragon') for (const x of [-1, 1]) { const q = f(direction(x * 0.13, -0.15, new THREE.Vector3()), new THREE.Vector3()); add(skull, sculpt(ball(0.016, 0.022, 0.01), { w: 10, h: 6, paint: solid(blend(c.body, INK, 0.7)) }), skin, [q.x, q.y, q.z]); }
  }
  if (species === 'cat') for (const x of [-1, 1]) for (const k of [-1, 1]) { const q = f(direction(x * 0.72, -0.3 + k * 0.06, new THREE.Vector3()), new THREE.Vector3()), m = add(skull, sculpt(ball(0.13, 0.0055, 0.0055, x * 0.12), { w: 8, h: 6, paint: solid(blend(c.belly, INK, 0.25)) }), skin, [q.x, q.y, q.z]); m.rotation.set(0, x * -0.25, x * k * 0.13); }

  // Ears, horns, antennae and hair. rig.ears swing with a spring.
  rig.ears = [];
  const ear = (x, y, z, tilt, shape, paint, w = 20, h = 16) => { const e = pivot(skull, x, y, z); e.userData = { side: Math.sign(x), tilt, lean: e.rotation.x }; e.rotation.z = tilt; add(e, sculpt(shape, { w, h, paint, texture: 64 })); rig.ears.push(e); return e; };
  // Rounded triangle: wide at the base, soft at the tip, hollowed at the front.
  const pointed = (w, h, d) => (n, o) => { const t = clamp((n.y + 1) / 2), r = 1 - 0.72 * t ** 1.5; return o.set(n.x * w * r * 1.15, (n.y + 0.55) * h, n.z * d * r - (n.z > 0 ? 0.045 * (1 - n.x * n.x) * (1 - t * 0.6) : 0)); };
  const inner = (outer, col, tip) => (n) => (n.z > 0.2 && abs(n.x) < 0.62 && n.y < 0.72 ? col : tip && n.y > 0.15 ? tip : outer);
  for (const x of [-1, 1]) {
    if (species === 'cat') ear(x * 0.36, 0.80, 0, x * -0.42, pointed(0.17, 0.17, 0.075), inner(c.body, blend(PINK, c.belly, 0.35)));
    if (species === 'fox') ear(x * 0.36, 0.77, 0, x * -0.34, pointed(0.185, 0.22, 0.08), inner(c.body, c.belly, c.accent));
    if (species === 'panda') ear(x * 0.44, 0.83, 0, x * -0.6, (n, o) => o.set(n.x * 0.155, n.y * 0.15 + 0.05, n.z * 0.085 - (n.z > 0 ? 0.03 * (1 - n.x * n.x) : 0)), solid(c.accent));
    if (species === 'bunny') ear(x * 0.20, 0.86, -0.02, x * -0.2, (n, o) => { const t = (n.y + 1) / 2; return o.set(n.x * (0.085 + 0.035 * sin(t * PI)), t * 0.37 - 0.05, n.z * 0.055 - (n.z > 0 ? 0.03 * (1 - n.x * n.x) : 0) - 0.05 * t * t); }, inner(c.body, blend(c.accent, c.belly, 0.25)));
    if (species === 'dog') ear(x * 0.42, 0.78, 0.02, x * 0.30, (n, o) => { const t = (1 - n.y) / 2; return o.set(n.x * (0.075 + 0.05 * t) + x * 0.09 * sin(t * PI * 0.8), -0.50 * t + 0.07, n.z * (0.10 + 0.05 * t)); }, solid(c.accent));
    if (species === 'dragon') {
      ear(x * 0.25, 0.86, -0.05, x * -0.32, (n, o) => { const t = (n.y + 1) / 2; return o.set(n.x * 0.075 * (1 - 0.7 * t), t * 0.24 - 0.03, n.z * 0.075 * (1 - 0.7 * t) - 0.07 * t * t); }, (n) => (sin(n.y * 9) > 0.75 ? blend(c.accent, INK, 0.18) : c.accent));
      ear(x * 0.54, 0.56, -0.05, x * -1.15, (n, o) => { const t = (n.y + 1) / 2; return o.set(n.x * 0.10 * sin(PI * (0.25 + 0.7 * t)), t * 0.26 - 0.02, n.z * 0.035); }, (n) => (abs(n.x) < 0.55 ? c.accent : c.body));
      const wing = pivot(body, x * 0.2, 0.70, -0.27); add(wing, sculpt((n, o) => { const t = (n.x * x + 1) / 2; return o.set(x * t * 0.44, n.y * 0.22 * sin(PI * (0.12 + 0.8 * t)) * (1 + 0.12 * cos(t * 16) * (n.y < 0 ? 1 : 0)) + 0.16 * t, n.z * 0.03); }, { w: 28, h: 14, paint: (n) => (n.y > 0.45 ? c.body : c.accent) })); (rig.wings ??= []).push(wing);
    }
    if (isRobot) { add(skull, sculpt((n, o) => o.set(n.x * 0.06 + x * 0.61, n.y * 0.13 + 0.45, n.z * 0.13), { w: 16, h: 12, paint: solid(c.accent) })); }
    if (isHuman || (isHero && !masked)) add(skull, sculpt(ball(0.06, 0.09, 0.05, x * (isHero ? 0.475 : 0.525), 0.38, -0.01), { w: 14, h: 10, paint: solid(blend(c.skin, PINK, 0.1)) }));
  }
  if (isRobot) {
    const e = ear(0.001, 0.88, 0, 0, (n, o) => o.set(n.x * 0.016, (n.y + 1) * 0.095, n.z * 0.016), solid(c.belly), 10, 8);
    rig.lamp = own(new THREE.MeshBasicMaterial({ color: c.accent })); add(e, sculpt(ball(0.062, 0.062, 0.062), { paint: solid(WHITE) }), rig.lamp, [0, 0.21, 0]);
  }
  if (isGhost) ear(0.001, 0.93, 0, -0.1, (n, o) => { const t = (n.y + 1) / 2; return o.set(n.x * 0.11 * (1 - 0.85 * t) + 0.10 * t * t, t * 0.20 - 0.05, n.z * 0.11 * (1 - 0.85 * t)); }, solid(c.body));
  if (species === 'dragon') for (let i = 0; i < 4; i++) add(i < 2 ? skull : body, sculpt((n, o) => { const t = (n.y + 1) / 2; return o.set(n.x * 0.03, t * 0.13, n.z * 0.075 * (1 - 0.8 * t) - 0.03 * t); }, { w: 12, h: 8, paint: solid(c.accent) }), skin, [[0, 0.92, -0.08], [0, 0.80, -0.36], [0, 0.72, -0.27], [0, 0.52, -0.34]][i]);
  if (isHuman || (isHero && !masked && c.hero.kit !== 'magma' && c.hero.kit !== 'ronin')) hair(skull, f, c, c.hero?.kit === 'shadow' && !['bald', 'short'].includes(human.hairStyle) ? { ...human, hairStyle: 'short' } : human, add, pivot, rig);
  if (isHero) buildHero({ rig, body, skull, f, c, hero: c.hero, add, pivot, own, sculpt, shell, ball, tint, blend, smooth, vinyl, solid, INK, WHITE });

  // Tail: a chain of joints, each lagging a little behind the one before.
  rig.tail = [];
  const T = { cat: [6, 0.105, 0.062, 0.055, 0.42], fox: [5, 0.13, 0.10, 0.17, 0.30], dog: [3, 0.10, 0.075, 0.06, 0.55], dragon: [6, 0.105, 0.115, 0.03, 0.12] }[species];
  if (T) {
    const [count, step, r0, r1, curl] = T; let parent = pivot(body, 0, species === 'dog' ? 0.38 : 0.30, -0.28);
    parent.rotation.x = { cat: -1.45, fox: -1.35, dog: -0.9, dragon: -1.75 }[species];
    for (let i = 0; i < count; i++) {
      const j = pivot(parent, 0, i ? step : 0, 0), t = i / (count - 1), r = species === 'fox' ? 0.07 + 0.125 * sin(PI * (0.12 + 0.72 * t)) : mix(r0, r1, t);
      j.userData.curl = curl * (species === 'fox' ? 1 - t * 0.6 : 1); rig.tail.push(j);
      add(j, sculpt(ball(r, step * 0.62 + r * 0.55, r, 0, step / 2), { w: 16, h: 12, paint: solid(species === 'fox' && i >= count - 2 ? c.belly : species === 'cat' && i % 2 ? c.accent : c.body) }));
      parent = j;
    }
    if (species === 'dragon') add(parent, sculpt((n, o) => o.set(n.x * 0.11 * (1 - 0.5 * n.y), n.y * 0.09 + 0.15, n.z * 0.035), { w: 14, h: 10, paint: solid(c.accent) }));
  } else if (species === 'bunny' || species === 'panda') add(body, sculpt((n, o) => { const b = 1 + 0.05 * sin(n.x * 14) * sin(n.y * 14) * sin(n.z * 14); return o.set(n.x * 0.125 * b, n.y * 0.125 * b, n.z * 0.12 * b); }, { w: 22, h: 16, paint: solid(species === 'panda' ? c.body : c.belly) }), skin, [0, 0.33, -0.38]);

  // Snack for eating, and a smoke puff for sneezes.
  rig.snack = add(rig.armR, sculpt((n, o) => o.set(n.x * 0.105, n.y * 0.105, n.z * 0.035), { w: 18, h: 12, paint: (n) => (sin(n.x * 11 + 1) * sin(n.y * 12) > 0.45 ? INK : new THREE.Color('#d99a55')) }), skin, isHero ? [0, -0.52, 0.16] : [0, -0.30, 0.10]); rig.snack.visible = false;
  rig.puff = add(head, sculpt(ball(0.09, 0.08, 0.08), { w: 14, h: 10, paint: solid(species === 'dragon' ? new THREE.Color('#d8d4de') : WHITE) }), own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))); rig.puff.visible = false;

  head.position.y = isHero ? 1.43 : HEAD_Y; if (isGhost) head.position.y = 0.66; body.add(head); root.add(body);
  return Object.assign(rig, { root, body, head });
}

// A second skin over a shape: raised where cover(n) is 1, hidden below the surface where it is 0.
const shell = (f, cover, thick, bumps = 0) => (n, o) => { const k = cover(n), y = f.mid ?? 0.45, bump = bumps ? bumps * (sin(n.x * 11) * sin(n.y * 11 + 1) + cos(n.z * 11) * 0.5) : 0; f(n, o); o.y -= y; o.multiplyScalar(mix(0.93, 1 + thick + bump, k)); o.y += y; return o; };
// Hair is a shell around the head that dives under the skin at the hairline, so there is never a gap.
function hair(head, f, c, human, add, pivot, rig) {
  const style = human.hairStyle, paint = (n) => blend(blend(c.hair, WHITE, 0.13 * exp(-((n.y - 0.66 + 0.05 * sin(Math.atan2(n.x, n.z) * 9)) ** 2) * 90)), INK, 0.10 * smooth(0.6, 1, sin(Math.atan2(n.x, n.z) * 16)) * smooth(0.95, 0.6, n.y));
  const line = (fringe, back) => (n) => { const yaw = abs(Math.atan2(n.x, n.z)), y = yaw < 1.15 ? fringe(n.x, yaw) : mix(-0.12, back, smooth(1.35, 1.9, yaw)); return smooth(y - 0.15, y + 0.17, n.y); };
  if (style !== 'bald') {
    const fringe = { long: (x) => 0.36 + 0.34 * exp(-((x - 0.06) ** 2) * 16), bun: (x, a) => 0.60 - 0.22 * a, curly: (x) => 0.44, cap: () => 0.34 }[style] ?? ((x) => 0.36 + 0.13 * abs(sin((x + 0.16) * 5.2)));
    add(head, sculpt(shell(f, line(fringe, style === 'long' ? -0.75 : -0.5), { curly: 0.17, long: 0.11, cap: 0.05 }[style] ?? 0.10, style === 'curly' ? 0.06 : 0), { w: 64, h: 44, paint, texture: 128 }));
    if (style === 'short') { const tuft = pivot(head, 0.03, 0.98, 0.04); tuft.userData = { side: 1, tilt: -0.3 }; add(tuft, sculpt((n, o) => { const t = (n.y + 1) / 2; return o.set(n.x * 0.07 * (1 - 0.8 * t) + 0.09 * t * t, t * 0.17 - 0.04, n.z * 0.06 * (1 - 0.8 * t)); }, { w: 14, h: 10, paint })); rig.ears.push(tuft); }
    if (style === 'long') for (const x of [-1, 1]) { const lock = pivot(head, x * 0.44, 0.42, -0.04); lock.userData = { side: x, tilt: x * 0.06 }; add(lock, sculpt((n, o) => { const t = (1 - n.y) / 2; return o.set(n.x * (0.13 - 0.05 * t), -0.62 * t + 0.14, n.z * (0.20 - 0.09 * t)); }, { w: 18, h: 16, paint })); rig.ears.push(lock); }
    if (style === 'long') add(head, sculpt((n, o) => o.set(n.x * 0.44, n.y * 0.42 + 0.18, n.z * 0.15 - 0.36), { w: 24, h: 16, paint }));
    if (style === 'bun') { const b = pivot(head, 0, 0.98, -0.06); b.userData = { side: 0, tilt: 0 }; add(b, sculpt((n, o) => o.set(n.x * 0.17, n.y * 0.15 + 0.08, n.z * 0.17), { w: 22, h: 16, paint: (n) => blend(paint(n), INK, 0.2 * smooth(0.6, 0.95, sin(Math.atan2(n.x, n.z) * 5 + n.y * 5))) })); rig.ears.push(b); }
  }
  if (style === 'cap') {
    add(head, sculpt(shell(f, (n) => smooth(0.18, 0.46, n.y + 0.10 * n.z), 0.15), { w: 48, h: 34, texture: 128, paint: (n) => (n.y > 0.985 ? blend(c.shirt, INK, 0.3) : abs(sin(Math.atan2(n.x, n.z) * 3)) < 0.05 ? blend(c.shirt, INK, 0.2) : c.shirt) }));
    add(head, sculpt((n, o) => o.set(n.x * 0.40, n.y * 0.028 + 0.665 - 0.10 * n.x * n.x - 0.05 * max(0, n.z), n.z * 0.27 + 0.44), { w: 30, h: 10, paint: () => blend(c.shirt, INK, 0.22) }));
  }
  if (human.beard) add(head, sculpt(shell(f, (n) => { const a = abs(Math.atan2(n.x, n.z)), top = a < 0.42 ? -0.30 + 0.05 * cos(a * 8) : -0.30 + 0.32 * smooth(0.55, 1.25, a), lips = exp(-(n.x * n.x * 16 + (n.y + 0.45) ** 2 * 45)); return smooth(top + 0.13, top - 0.12, n.y) * (1 - smooth(1.4, 1.8, a)) * (1 - 0.9 * smooth(0.25, 0.8, lips)); }, 0.06), { w: 64, h: 44, paint: (n) => blend(c.hair, INK, 0.12 * smooth(0.5, 1, sin(Math.atan2(n.x, n.z) * 22))), texture: 128 }));
  if (human.glasses) {
    const g = pivot(head, 0, 0, 0), frame = () => blend(INK, c.shirt, 0.18);
    for (const x of [-1, 1]) {
      const p = f(direction(x * 0.38, -0.05, new THREE.Vector3()), new THREE.Vector3());
      const ring = add(g, tint(new THREE.TorusGeometry(0.155, 0.015, 10, 40), frame()), undefined, [p.x * 1.05, p.y, p.z + 0.05]); ring.rotation.y = x * 0.22;
      add(g, sculpt(ball(0.011, 0.012, 0.15), { w: 8, h: 6, paint: frame }), undefined, [x * 0.435, p.y + 0.02, 0.36]).rotation.y = x * -0.55;
    }
    add(g, sculpt((n, o) => o.set(n.x * 0.045, n.y * 0.011 + 0.44, n.z * 0.011 + 0.55), { w: 10, h: 6, paint: frame }));
  }
}

// ---- Animation ----------------------------------------------------------------------------------------------------------
// A pose is a short list of numbers, so blending two actions is one loop and allocates nothing.
const P = Object.fromEntries(['y', 'rx', 'ry', 'rz', 'squash', 'hx', 'hy', 'hz', 'alx', 'alz', 'arx', 'arz', 'llx', 'lrx', 'llz', 'lrz', 'tail', 'wag', 'ear', 'x'].map((k, i) => [k, i]));
const SIZE_P = Object.keys(P).length;
const REST = new Float32Array(SIZE_P); REST[P.alz] = 0.50; REST[P.arz] = 0.50;
const wave = (t, hz, phase = 0) => sin(t * hz * 2 * PI + phase);
// Each action writes the pose p at time t (seconds since it began) and names its face: eyes, mouth, brow (-1 sad .. 1 angry), how open the mouth is.
const MOVES = {
  idle(p, t, f, fid, rig) { p[P.hz] = 0.035 * wave(t, 0.17); p[P.rz] = 0.018 * wave(t, 0.13, 1); p[P.wag] = 0.25 * wave(t, 0.5); p[P.alx] = p[P.arx] = 0.05 * wave(t, 0.25); if (fid === 1) { p[P.hz] = 0.22; p[P.ear] = 0.25; } if (fid === 2) p[P.hy] = 0.4 * wave(t, 0.4); if (fid === 3) { p[P.alz] = p[P.arz] = 0.8; p[P.y] = 0.02 * abs(wave(t, 1.5)); }
    if (rig.hero) { p[P.rz] *= 0.5; p[P.llz] = -0.13; p[P.lrz] = 0.13; p[P.rx] = -0.03; if (fid === 3) { p[P.alz] = p[P.arz] = 1.55; p[P.alx] = p[P.arx] = -0.25; f.brow = 0.8; } } },
  walk(p, t) { const s = wave(t, 1.7), c = abs(wave(t, 1.7, PI / 2)); p[P.llx] = s * 0.75; p[P.lrx] = -s * 0.75; p[P.alx] = -s * 0.65; p[P.arx] = s * 0.65; p[P.y] = c * 0.055; p[P.rz] = s * 0.075; p[P.hz] = -s * 0.06; p[P.squash] = 0.04 * (c - 0.5); p[P.wag] = 0.5 * s; },
  sit(p, t) { p[P.y] = -0.135; p[P.llx] = p[P.lrx] = -1.42; p[P.llz] = -0.28; p[P.lrz] = 0.28; p[P.alx] = p[P.arx] = -0.42; p[P.alz] = p[P.arz] = 0.12; p[P.hz] = 0.07 * wave(t, 0.16); p[P.wag] = 0.5 * wave(t, 0.6); p[P.llx] += 0.12 * max(0, wave(t, 0.8)); p[P.lrx] += 0.12 * max(0, -wave(t, 0.8)); },
  sleep(p, t, f) { MOVES.sit(p, 0, f); const b = wave(t, 0.22); p[P.hx] = 0.34 + 0.035 * b; p[P.hz] = 0.24; p[P.rx] = 0.10; p[P.squash] = 0.035 * b - 0.03; p[P.wag] = 0; p[P.ear] = 0.3; f.eyes = TILE.closed; f.mouth = TILE.o; f.open = 0.42 + 0.16 * b; f.brow = -0.2; },
  dance(p, t, f) { const b = 2.1, s = wave(t, b / 2), h = abs(wave(t, b / 2)), part = Math.floor(t / 3.8) % 3; p[P.y] = h * 0.10; p[P.squash] = 0.10 * (h - 0.5); p[P.rz] = s * 0.13; p[P.hz] = -s * 0.2; p[P.wag] = s; p[P.x] = s * 0.07;
    if (part === 0) { p[P.alz] = 1.5 + s; p[P.arz] = 1.5 - s; } else if (part === 1) { p[P.alx] = p[P.arx] = -1.5; p[P.alz] = 0.3 + 0.5 * s; p[P.arz] = 0.3 - 0.5 * s; p[P.ry] = s * 0.45; } else { p[P.alz] = p[P.arz] = 2.5 + 0.3 * s; p[P.llx] = max(0, s) * -0.9; p[P.lrx] = max(0, -s) * -0.9; }
    f.eyes = TILE.happy; f.mouth = TILE.laugh; f.open = 0.75; },
  sing(p, t, f) { const s = wave(t, 0.55); p[P.rz] = s * 0.07; p[P.hz] = s * 0.13; p[P.hx] = -0.13; p[P.arx] = -1.75; p[P.arz] = -0.35; p[P.alz] = 1.0 + 0.4 * s; p[P.alx] = -0.4; p[P.y] = 0.025 * abs(wave(t, 1.1)); p[P.wag] = s; f.eyes = Math.floor(t / 2.6) % 2 ? TILE.happy : TILE.open; f.mouth = TILE.talk; f.open = 0.35; f.sing = true; },
  wave(p, t, f) { const k = smooth(0, 0.25, t); p[P.arz] = mix(0.32, 2.55 + 0.4 * wave(t, 2.6), k); p[P.hz] = -0.14 * k; p[P.rz] = -0.05 * k; p[P.y] = 0.03 * abs(wave(t, 1.3)); p[P.wag] = wave(t, 2); f.eyes = t > 0.5 && t < 1.5 ? TILE.happy : TILE.open; f.mouth = TILE.laugh; f.open = 0.65; },
  jump(p, t, f) { const crouch = smooth(0, 0.16, t) * (1 - smooth(0.18, 0.26, t)), air = clamp((t - 0.22) / 0.5), up = 4 * air * (1 - air), land = smooth(0.70, 0.76, t) * (1 - smooth(0.78, 1, t)); p[P.y] = up * 0.30 - 0.05 * crouch; p[P.squash] = -0.20 * crouch + 0.13 * up - 0.18 * land; p[P.alz] = p[P.arz] = 0.35 + 2.1 * up; p[P.llx] = -0.5 * up; p[P.lrx] = 0.35 * up; f.eyes = up > 0.2 ? TILE.happy : TILE.open; f.mouth = TILE.laugh; f.open = 0.35 + 0.5 * up; },
  spin(p, t, f) { const k = smooth(0, 1.05, t); p[P.ry] = k * 4 * PI; p[P.y] = 0.10 * sin(k * PI); p[P.alz] = p[P.arz] = 0.35 + 1.3 * sin(k * PI); p[P.squash] = 0.07 * sin(k * PI) - 0.08 * smooth(1.0, 1.1, t) * (1 - smooth(1.12, 1.3, t)); f.eyes = TILE.happy; f.mouth = TILE.laugh; f.open = 0.7; },
  laugh(p, t, f) { const s = wave(t, 4.2); p[P.y] = 0.022 * abs(s); p[P.squash] = 0.035 * s; p[P.hx] = -0.20 + 0.05 * s; p[P.rx] = -0.06; p[P.alx] = p[P.arx] = -0.75; p[P.alz] = p[P.arz] = -0.15; p[P.ear] = 0.1 * s; f.eyes = TILE.happy; f.mouth = TILE.laugh; f.open = 0.85 + 0.15 * s; },
  sad(p, t, f) { p[P.hx] = 0.26 + 0.02 * wave(t, 0.3); p[P.hz] = 0.08; p[P.squash] = -0.045; p[P.alz] = p[P.arz] = 0.06; p[P.ear] = 0.7; p[P.tail] = -0.5; f.mouth = TILE.frown; f.brow = -1; f.look = -0.5; },
  think(p, t, f) { p[P.arx] = -2.05; p[P.arz] = -0.42; p[P.alx] = -0.85; p[P.alz] = -0.3; p[P.hz] = 0.17 + 0.03 * wave(t, 0.4); p[P.hx] = -0.08; p[P.rz] = 0.03; p[P.ear] = 0.12 * wave(t, 0.8); f.mouth = TILE.puff; f.look = 0.9; f.lookX = 0.6 * Math.sign(wave(t, 0.22)); f.brow = -0.35; },
  eat(p, t, f, _fid, rig) { const k = smooth(0, 0.3, t) * (1 - smooth(2.2, 2.5, t)), chew = wave(t, 2.8); p[P.arx] = mix(0, -2.0 + 0.12 * chew, k); p[P.arz] = mix(0.32, -0.42, k); p[P.alx] = -0.5 * k; p[P.hx] = 0.05 * chew * k; p[P.squash] = 0.02 * chew * k; p[P.wag] = wave(t, 2.4); f.eyes = t > 0.8 ? TILE.happy : TILE.spark; f.mouth = TILE.talk; f.open = 0.35 + 0.4 * abs(chew); rig.snack.visible = t < 2.15; rig.snack.scale.setScalar(t < 0.9 ? 1 : t < 1.5 ? 0.75 : 0.48); },
  dizzy(p, t, f) { const k = 1 - smooth(2, 2.8, t); p[P.rz] = 0.17 * wave(t, 0.8) * k; p[P.rx] = 0.10 * wave(t, 0.8, 1.6) * k; p[P.hz] = 0.26 * wave(t, 0.8, 0.8) * k; p[P.hx] = 0.2 * wave(t, 0.8, 2.4) * k; p[P.alz] = p[P.arz] = 0.95; f.eyes = TILE.dizzy; f.mouth = TILE.wavy; f.spin = t * 5; f.brow = -0.5; },
  held(p, t, f) { const s = wave(t, 1.1); p[P.alz] = p[P.arz] = 2.55 + 0.12 * s; p[P.llx] = 0.5 * s; p[P.lrx] = -0.5 * s; p[P.squash] = 0.08; p[P.rz] = 0.05 * wave(t, 0.7); p[P.hx] = -0.05; p[P.wag] = wave(t, 1.5); f.mouth = TILE.o; f.open = 0.85; f.brow = -0.6; f.eyes = TILE.open; },
  boop(p, t, f, _fid, rig) { const hit = smooth(0, 0.08, t) * (1 - smooth(0.25, 0.5, t)), wind = smooth(0.45, 0.75, t) * (1 - smooth(0.80, 0.86, t)), snz = smooth(0.80, 0.86, t) * (1 - smooth(0.95, 1.35, t)); p[P.hx] = -0.16 * hit - 0.32 * wind + 0.42 * snz; p[P.squash] = -0.05 * hit + 0.05 * wind - 0.12 * snz; p[P.alz] = p[P.arz] = 0.32 + 0.6 * snz; p[P.ear] = -0.4 * snz; f.cross = t < 0.75 ? 1 : 0; f.eyes = t < 0.55 ? TILE.open : TILE.tight; f.mouth = wind > 0.3 ? TILE.o : snz > 0.1 ? TILE.wavy : TILE.puff; f.open = 0.5 + 0.5 * wind; f.brow = -0.4;
    const q = clamp((t - 0.84) / 0.6); rig.puff.visible = q > 0 && q < 1; rig.puff.scale.setScalar(0.4 + q * 1.7); rig.puff.position.set(0.10 * q, 0.30 + 0.12 * q, 0.62 + 0.28 * q); rig.puff.material.opacity = 0.85 * (1 - q); },
  tickle(p, t, f) { const s = wave(t, 5), w = wave(t, 1.6); p[P.rz] = 0.13 * w; p[P.squash] = 0.05 * s; p[P.y] = 0.03 * abs(s); p[P.alx] = p[P.arx] = -0.95 + 0.2 * s; p[P.alz] = p[P.arz] = -0.12; p[P.llx] = 0.6 * max(0, s) * -1; p[P.lrx] = 0.6 * max(0, -s) * -1; p[P.hz] = -0.2 * w; p[P.hx] = -0.12; f.eyes = TILE.tight; f.mouth = TILE.laugh; f.open = 0.9; },
  catch(p, t, f) { const up = smooth(0, 0.12, t) * (1 - smooth(0.2, 0.5, t)); p[P.y] = 0.14 * up; p[P.squash] = 0.12 * up - 0.10 * smooth(0.45, 0.55, t) * (1 - smooth(0.58, 0.8, t)); p[P.hx] = -0.3 * up; p[P.alz] = p[P.arz] = 0.35 + 1.7 * up; f.eyes = up > 0.3 ? TILE.tight : TILE.spark; f.mouth = TILE.laugh; f.open = 0.7; },
  peek(p, t, f) { p[P.alx] = p[P.arx] = -2.75; p[P.alz] = p[P.arz] = 0.38; p[P.y] = 0.03 * max(0, wave(t, 0.35)); f.lookX = Math.sign(wave(t, 0.45)); f.eyes = TILE.open; f.mouth = TILE.puff; p[P.hz] = 0.05 * wave(t, 0.45); },
  yawn(p, t, f) { const k = smooth(0.2, 0.9, t) * (1 - smooth(1.8, 2.4, t)); p[P.hx] = -0.32 * k; p[P.squash] = 0.07 * k; p[P.arx] = -1.9 * k; p[P.arz] = mix(0.32, -0.25, k); p[P.alz] = 0.32 + 1.5 * k; p[P.ear] = 0.35 * k; f.eyes = k > 0.25 ? TILE.closed : TILE.open; f.lid = 0.6; f.mouth = TILE.o; f.open = 0.25 + 1.15 * k; f.brow = -0.5; },
  stretch(p, t, f) { const k = smooth(0.1, 0.8, t) * (1 - smooth(1.9, 2.4, t)), s = wave(t, 7) * 0.015 * k; p[P.squash] = 0.17 * k + s; p[P.alz] = p[P.arz] = 0.32 + 2.55 * k; p[P.hx] = -0.22 * k; p[P.rz] = 0.13 * k * wave(t, 0.35); p[P.tail] = 0.6 * k; p[P.ear] = -0.2 * k; f.eyes = k > 0.2 ? TILE.tight : TILE.open; f.mouth = TILE.puff; },
  love(p, t, f) { const s = wave(t, 1.9); p[P.rz] = 0.10 * s; p[P.hz] = -0.16 * s; p[P.y] = 0.04 * abs(s); p[P.alx] = p[P.arx] = -1.35; p[P.alz] = p[P.arz] = -0.5; p[P.wag] = 1.3 * wave(t, 2.4); f.eyes = TILE.heart; f.pulse = 1 + 0.10 * wave(t, 1.9); f.mouth = TILE.laugh; f.open = 0.55; },
  angry(p, t, f) { const st = wave(t, 1.6), up = max(0, st); p[P.lrx] = -0.55 * up; p[P.y] = 0.02 * up; p[P.squash] = -0.05 * smooth(-0.2, -0.6, st); p[P.alz] = p[P.arz] = 0.85; p[P.alx] = p[P.arx] = 0.35; p[P.hx] = 0.12; p[P.rz] = 0.015 * wave(t, 9); p[P.ear] = 0.4; f.brow = 1; f.mouth = TILE.puff; f.eyes = TILE.open; f.lid = 0.8; f.cheeks = 1 + 0.03 * abs(wave(t, 1.6)); },
};

// The same soft daylight everywhere a character is shown.
export function addLights(scene) {
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.1); sun.position.set(2, 4, 5);
  const fill = new THREE.DirectionalLight(0xdfe6ff, 0.7); fill.position.set(-3, 1, 4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe3cfd6, 2.0), sun, fill);
}

const OVER_FACE = new Set([TILE.heart, TILE.dizzy]); // the only drawn eyes shown on top of a real face
const HYPE = new Set(['jump', 'dance', 'spin', 'angry', 'catch']); // actions that make a hero's powers flare

export function createCharacter(config = {}) {
  if (config.species === 'person') return createPerson(config);
  const species = SPECIES.includes(config.species) ? config.species : 'cat', d = DEFAULTS[species], k = config.colors ?? {}, h = config.human ?? {};
  const c = { body: color(k.body, d[0]), accent: color(k.accent, d[1]), belly: color(k.belly, d[2]), eyes: color(k.eyes, d[3]), screen: new THREE.Color('#1c2333'),
    skin: color(h.skin, '#c98f65'), hair: color(h.hair, '#2b1d18'), shirt: color(h.shirt, '#4f86c6'), pants: color(h.pants, '#39435a'),
    hero: species === 'hero' ? { kit: KITS.includes(config.hero?.kit) ? config.hero.kit : KITS[0], helmet: config.hero?.helmet !== false } : null, face: ['hero', 'human'].includes(species) ? decodeFace(config.face) : null };
  if (c.hero && c.face) c.hero.helmet = false; // a face of your own is there to be seen
  const owned = new Set(), own = (x) => { owned.add(x); return x; };
  const rig = build(species, c, { hairStyle: h.hairStyle ?? 'short', glasses: h.glasses === true, beard: h.beard === true }, own);
  if (rig.hero) rig.root.scale.setScalar(0.90);
  const group = new THREE.Group(), masked = !!c.hero && isMasked(c.hero); group.add(rig.root);

  const pose = new Float32Array(REST), from = new Float32Array(REST), goal = new Float32Array(REST);
  const face = {}, look = { x: 0, y: 0, tx: 0, ty: 0 }, ear = { a: 0, v: 0 }, tail = { a: 0, v: 0 };
  const motion = { sway: 0, lift: 0, energy: 0, alx: 0, arx: 0, llx: 0, lrx: 0, raise: 0, floor: 0 };
  let action = 'idle', loop = 'idle', since = 0, mood = 'happy', talking = false, mouth = 0, open = 0, facing = 0, turn = 0, blink = 2, lastY = 0, lastTurn = 0, fidget = 0, nextFidget = 4, brow = 0;

  function play(next) {
    if (!MOVES[next]) return;
    if (next === action && !ONCE[next]) return;
    from.set(pose); from[P.ry] %= 2 * PI; action = next; since = 0; if (!ONCE[next]) loop = next;
    rig.snack.visible = rig.puff.visible = false;
  }
  function update(dt, t) {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1); since += dt;
    if (ONCE[action] && since > ONCE[action]) play(loop);
    if (action === 'idle' && since > nextFidget) { fidget = fidget ? 0 : 1 + Math.floor(Math.random() * 3); nextFidget = since + (fidget ? 1.6 : 3 + Math.random() * 5); } else if (action !== 'idle') { fidget = 0; nextFidget = 3; }

    goal.set(REST);
    face.eyes = mood === 'excited' ? TILE.spark : TILE.open; face.mouth = mood === 'sad' ? TILE.frown : mood === 'excited' ? TILE.laugh : rig.rest; face.open = 0.5; face.brow = mood === 'sad' ? -0.8 : 0;
    face.lid = mood === 'sleepy' ? 0.5 : 1; face.look = 0; face.lookX = 0; face.cross = 0; face.spin = 0; face.pulse = 1; face.cheeks = 1; face.sing = false;
    MOVES[action](goal, since, face, fidget, rig);
    const w = smooth(0, 0.28, since), soft = 1 - exp(-dt * 14);
    for (let i = 0; i < SIZE_P; i++) pose[i] = mix(from[i], goal[i], w) * 1;
    // Fidgets switch suddenly, so follow them softly.
    if (action === 'idle') for (let i = 0; i < SIZE_P; i++) { from[i] += (goal[i] - from[i]) * soft * 0.5; pose[i] = from[i]; }

    const breath = 0.012 * sin(t * (action === 'sleep' ? 1.4 : 2.3)), sq = pose[P.squash] + breath, floaty = species === 'ghost' ? 0.10 + 0.04 * sin(t * 1.9) : 0;
    turn += (facing * 0.95 - turn) * (1 - exp(-dt * 9));
    rig.root.position.set(pose[P.x], pose[P.y] + floaty, 0); rig.root.rotation.set(pose[P.rx], pose[P.ry] + turn, pose[P.rz]);
    rig.body.scale.set(1 - sq * 0.55, 1 + sq, 1 - sq * 0.55);
    look.x += (look.tx - look.x) * (1 - exp(-dt * 8)); look.y += (look.ty - look.y) * (1 - exp(-dt * 8));
    const busy = action === 'sleep' ? 0 : action === 'idle' || action === 'sit' ? 1 : 0.35, straight = 1 - min(1, abs(turn));
    rig.head.rotation.set(pose[P.hx] - look.y * 0.24 * busy, pose[P.hy] + look.x * 0.42 * busy * straight - turn * 0.25, pose[P.hz], 'YXZ');
    rig.head.scale.set(face.cheeks * (1 + sq * 0.35), 1 - sq * 0.35, 1 + sq * 0.35);
    const hug = rig.hero ? 0.24 : 0;
    rig.armL.rotation.set(pose[P.alx], 0, -(pose[P.alz] - hug * smooth(1.4, 0.5, abs(pose[P.alz])))); rig.armR.rotation.set(pose[P.arx], 0, pose[P.arz] - hug * smooth(1.4, 0.5, abs(pose[P.arz])));
    if (rig.legL) { rig.legL.rotation.set(pose[P.llx], 0, pose[P.llz]); rig.legR.rotation.set(pose[P.lrx], 0, pose[P.lrz]); }

    // Legs swung forward to sit bring a long-legged hero down to the floor.
    if (rig.hero) rig.root.position.y -= smooth(0.7, 1.4, min(-pose[P.llx], -pose[P.lrx])) * (rig.legLength - 0.29);
    // Ears and tail are springs pushed by how the body moves, so they arrive late and overshoot.
    const vy = dt ? (pose[P.y] - lastY) / dt : 0, vt = dt ? (turn + pose[P.hz] + pose[P.rz] - lastTurn) / dt : 0; lastY = pose[P.y]; lastTurn = turn + pose[P.hz] + pose[P.rz];
    const steps = 2, sdt = dt / steps;
    for (let i = 0; i < steps; i++) { ear.v += (-150 * ear.a - 11 * ear.v + clamp(vy, -3, 3) * 38) * sdt; ear.a = clamp(ear.a + ear.v * sdt, -0.7, 0.7); tail.v += (-90 * tail.a - 8 * tail.v - clamp(vt, -4, 4) * 16) * sdt; tail.a = clamp(tail.a + tail.v * sdt, -0.8, 0.8); }
    for (const e of rig.ears) { const u = e.userData; e.rotation.z = u.tilt - u.side * (pose[P.ear] * 0.7 + ear.a * 0.55) + tail.a * 0.12 * (u.side ? 1 : 2); e.rotation.x = -ear.a * 0.35; }
    if (rig.wings) for (const g of rig.wings) g.rotation.y = -Math.sign(g.position.x || g.userData.side) * (-0.25 + 0.3 * sin(t * (abs(vy) > 0.3 ? 22 : 3)));
    for (let i = 0; i < rig.tail.length; i++) { const j = rig.tail[i]; j.rotation.set(j.userData.curl + pose[P.tail] * 0.12 + ear.a * 0.08, 0, (pose[P.wag] * 0.75 * sin(PI / 2 - i * 0.35) + tail.a * 0.5 + 0.10 * sin(t * 1.7 - i * 0.7)) * 0.42); }
    if (rig.nose && species === 'bunny') rig.nose.scale.setScalar(1 + 0.10 * max(0, sin(t * 9)) * (sin(t * 0.8) > 0.2 ? 1 : 0));
    if (rig.lamp) rig.lamp.color.copy(c.accent).lerp(WHITE, 0.5 + 0.5 * sin(t * (action === 'think' ? 14 : 2.2)));

    if (rig.hero) { motion.sway = clamp(-tail.a * 1.2 - turn * 0.25, -0.8, 0.8); motion.lift = clamp(ear.a * 1.3, -0.9, 0.9); motion.energy += (HYPE.has(action) * 1 - motion.energy) * (1 - exp(-dt * 5)); motion.alx = pose[P.alx]; motion.arx = pose[P.arx]; motion.llx = pose[P.llx]; motion.lrx = pose[P.lrx]; motion.floor = -rig.root.position.y / rig.root.scale.y; motion.raise = max(pose[P.alz], pose[P.arz]) > 1.2 ? 1 : 0; animateHero(rig, t, motion); }

    // Face.
    blink -= dt; if (blink < -0.13) blink = Math.random() < 0.2 ? 0.14 : 1.8 + Math.random() * 3.6;
    const canBlink = face.eyes === TILE.open || face.eyes === TILE.spark, lid = canBlink ? face.lid * (blink < 0 ? 0.08 + 0.92 * abs(1 + blink / 0.065) : 1) : 1;
    const ex = clamp(look.x * busy + face.lookX, -1, 1) * 0.026, ey = clamp(look.y * busy + face.look, -1, 1) * 0.020;
    for (let i = 0; i < 2; i++) { const e = rig.eyes[i], home = e.userData.home, side = i ? 1 : -1; setTile(e, face.eyes, i === 1 && (face.eyes === TILE.tight || masked)); if (e.userData.own) e.visible = OVER_FACE.has(face.eyes); e.position.set(home.x + ex - side * face.cross * 0.035, home.y + ey - face.cross * 0.02 - (1 - face.lid) * 0.01, home.z + 0.004); e.scale.set(face.pulse, max(0.06, lid) * face.pulse, 1); e.rotation.z = face.eyes === TILE.dizzy ? face.spin * side : 0; }
    brow += (face.brow - brow) * (1 - exp(-dt * 12));
    for (let i = 0; i < rig.brows.length; i++) { const b = rig.brows[i], side = i ? 1 : -1; b.position.y = b.userData.y - 0.035 * max(0, brow) + 0.012 * max(0, -brow) + ey * 0.5; b.rotation.z = side * brow * 0.42; b.visible = face.eyes !== TILE.dizzy; }
    const speaking = talking && !ONCE[action], want = mouth > 0.02 ? mouth : speaking ? 0.25 + 0.75 * abs(sin(t * 11) * sin(t * 4.3 + 1)) : face.sing ? 0.2 : face.open;
    open += (want - open) * (1 - exp(-dt * 24));
    const opened = speaking || mouth > 0.02 ? TILE.talk : face.mouth, stretchy = opened === TILE.talk || opened === TILE.laugh || opened === TILE.o;
    if (rig.mouth.userData.own) { rig.mouth.visible = false; if (speaking || mouth > 0.02) rig.head.scale.y *= 1 + 0.05 * open; }
    setTile(rig.mouth, opened); rig.mouth.scale.set(opened === TILE.o ? 0.6 + 0.4 * open : 1, stretchy ? 0.22 + 0.78 * open : 1, 1);
  }
  update(0, 0);

  return {
    group, play, update, get action() { return action; },
    lookAt(x, y) { look.tx = clamp(Number(x) || 0, -1, 1); look.ty = clamp(Number(y) || 0, -1, 1); },
    setTalking(on) { talking = !!on; }, setMouth(v) { mouth = clamp(Number(v) || 0); }, setMood(m) { mood = m; }, setFacing(v) { facing = Math.sign(v) || 0; },
    dispose() { for (const x of owned) x.dispose(); owned.clear(); group.removeFromParent(); },
  };
}

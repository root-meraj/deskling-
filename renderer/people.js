// Detailed 3D people and heroes: a skinned model from assets/people, moved by the shared clips in assets/motions.bin.
// Same interface as createCharacter in characters.js, plus `ready`, because the model loads in the background.
import * as THREE from '../node_modules/three/build/three.module.js';
import { GLTFLoader } from '../node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { FACE, decodeFace } from './characters.js';
import { mine } from './mine.js';

// Face positions are in the model's rest pose, scaled so that every character is 2 units tall. eye: [half distance, height, half width, half height].
// swap: colours in the model's painting that follow the character's own colours. glow: that colour also shines.
// The optional 4th value of a swap says how strict the colour match is. hat: colours may change above the neck too, but never on the face.
// glasses: everything further forward than this belongs to the glasses, and does not blink. smile: how much the closed lips curve.
export const PEOPLE = {
  ...(mine && { me: mine.KIT }),
  bijli: { x: 0, eye: [0.0367, 1.8574, 0.0141, 0.0088], mouth: [1.7813, 0.0268], smile: 5.3485, face: [1.838, 0.2, 0.243], skin: '#ad744e', hat: true, swap: [['#2a2f7a', 'body', false, 0.42], ['#5fd4ff', 'accent', true, 0.8]], power: 'storm' },
  samay: { x: 0, eye: [0.0378, 1.8399, 0.015, 0.0062], mouth: [1.7584, 0.0297], smile: 3.944, face: [1.788, 0.16, 0.21], skin: '#c08a68', swap: [['#17484f', 'body', false, 1.6], ['#6648f0', 'accent', true, 0.3]], power: 'stars' },
  dev: { x: -0.002, eye: [0.0335, 1.848, 0.017, 0.009], mouth: [1.773, 0.03], face: [1.800, 0.17, 0.22], skin: '#e2ab8f', swap: [['#5b5b31', 'body'], ['#22304a', 'accent']] },
  zoya: { x: 0.002, eye: [0.045, 1.828, 0.024, 0.0165], mouth: [1.7455, 0.033], face: [1.785, 0.19, 0.215], skin: '#f0bfa6', swap: [['#d9582b', 'body'], ['#141a48', 'accent']] },
  raag: { x: -0.003, eye: [0.0325, 1.854, 0.016, 0.008], mouth: [1.779, 0.031], face: [1.815, 0.155, 0.22], skin: '#d9a88c', swap: [['#3a332c', 'body'], ['#b01320', 'accent']], power: 'notes' },
  'byte-ronin': { x: 0.001, eye: [0.0325, 1.748, 0.016, 0.008], mouth: [1.668, 0.028], face: [1.692, 0.15, 0.19], skin: '#cf9d7c', hat: true, swap: [['#8d1420', 'body', false, 0.8], ['#d9a441', 'accent', true]], power: 'pixels' },
  orbit: { x: 0, face: [1.815, 0.17, 0.19], hat: true, helmet: true, swap: [['#e0ddd6', 'body'], ['#f08a24', 'accent', true]], power: 'stars' },
  chhaya: { x: 0, eye: [0.0355, 1.7316, 0.016, 0.008], mouth: [1.654, 0.022], face: [1.700, 0.15, 0.18], skin: '#ecc4b4', hat: true, swap: [['#35355f', 'body'], ['#a02a3c', 'accent', true]], power: 'smoke' },
  toofan: { x: 0, eye: [0.030, 1.681, 0.015, 0.0075], mouth: [1.622, 0.027], face: [1.646, 0.14, 0.17], skin: '#e0ab90', hat: true, swap: [['#1a2f9c', 'body'], ['#b8893c', 'accent', true, 1.9]], power: 'storm' },
  angaar: { x: 0, eye: [0.040, 1.848, 0.017, 0.008], mouth: [1.768, 0.033], face: [1.825, 0.18, 0.20], skin: '#c98a66', swap: [['#3f2d22', 'body', false, 2], ['#8f7a5e', 'accent', true, 3.2]], power: 'embers' },
};

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const { clamp, smoothstep, lerp } = THREE.MathUtils, sin = Math.sin, cos = Math.cos, TAU = Math.PI * 2;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

const BONES = { Hips: 'pelvis', Spine02: 'spine_01', Spine01: 'spine_02', Spine: 'spine_03', neck: 'neck_01', Head: 'Head' };
for (const [side, s] of [['Left', 'l'], ['Right', 'r']]) {
  Object.assign(BONES, { [`${side}Shoulder`]: `clavicle_${s}`, [`${side}Arm`]: `upperarm_${s}`, [`${side}ForeArm`]: `lowerarm_${s}`, [`${side}Hand`]: `hand_${s}`, [`${side}UpLeg`]: `thigh_${s}`, [`${side}Leg`]: `calf_${s}`, [`${side}Foot`]: `foot_${s}`, [`${side}ToeBase`]: `ball_${s}` });
  for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (const n of [1, 2, 3]) BONES[`${side}Hand${f}${n}`] = `${f.toLowerCase()}_0${n}_${s}`;
}
// The rest poses differ (arms down here, arms out there), so each limb bone is first lined up with the one it copies.
const NEXT = { Shoulder: 'Arm', Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' };

let motions;
const loadMotions = () => (motions ??= fetch(new URL('../assets/motions.bin', import.meta.url)).then((r) => r.arrayBuffer()).then((buf) => {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const drop = new Float32Array(buf, 4 + n, h.frames * 3), turn = new Int16Array(buf, 4 + n + h.frames * 12);
  return { ...h, drop, turn, index: Object.fromEntries(h.bones.map((b, i) => [b, i])), clip: Object.fromEntries(h.clips.map((c) => [c.name, c])) };
}));

// Every action is a list of clips (the last one loops, unless once is set) plus an optional layer of hand-made movement on top.
const ease = (a, b, t) => (a < b ? smoothstep(t, a, b) : 1 - smoothstep(t, b, a)), beat = (t, s) => Math.abs(sin(t * s));
const ACTIONS = {
  idle: { clips: ['Idle_Loop'], pick: ['Idle_Loop', 'Idle_Loop', 'Idle_FoldArms_Loop', 'Idle_Talking_Loop'], layer: (p, t) => { if (p.fidget === 1) p.lean(0, 0, 0.05 * sin(t)); } },
  walk: { clips: ['Walk_Loop'] },
  sit: { clips: ['Sitting_Enter', 'Sitting_Idle_Loop'], stool: true },
  sleep: { clips: ['LayToIdle'], hold: 0, side: true, eyes: 0, layer: (p, t) => { p.lean(-0.02 - 0.02 * sin(t * 1.5), 0, 0); p.up(0.13); } },
  dance: { clips: ['Dance_Loop'], layer: (p, t) => { const part = Math.floor(t / 4) % 3; if (part === 1) p.arms(V(0.6, 0.75 + 0.2 * sin(t * TAU * 2), 0.2), V(0.1 + 0.3 * sin(t * TAU), 1, 0.1)); if (part === 2) p.turn(ease(0.2, 1.4, t % 4) * TAU); p.nod(0.12 * sin(t * TAU * 2), 0, 0.1 * sin(t * TAU)); } }, // two beats a second: jam.js stretches this to the music
  sing: { clips: ['Idle_Talking_Loop'], mic: true, layer: (p, t) => { p.arm('r', V(-0.35, -0.75, 0.55), V(0.55, 0.75, 0.55)); p.lean(0, 0.12 * sin(t * 2.2), 0.05 * sin(t * 4.4)); p.nod(-0.1 + 0.08 * sin(t * 4.4), 0, 0.08 * sin(t * 2.2)); } },
  wave: { clips: ['Idle_Loop'], once: 2, layer: (p, t) => { const w = ease(0, 0.3, t) * ease(2, 1.7, t); p.arm('r', V(-0.85, 0.25, 0.3), V(-0.25 + 0.55 * sin(t * 11), 1, 0.25), w); p.nod(0, 0, 0.12 * w); } },
  jump: { clips: ['NinjaJump_Start', 'NinjaJump_Land'], once: 1.5, speed: 1.6, layer: (p, t) => p.up(0.38 * Math.max(0, sin((t - 0.45) / 0.55 * Math.PI)) * (t > 0.45 && t < 1)) },
  spin: { clips: ['Spell_Simple_Idle_Loop'], once: 1.3, layer: (p, t) => { p.turn(ease(0, 1.2, t) * TAU); p.arms(V(0.95, 0.1, 0), V(1, 0.15, 0)); } },
  laugh: { clips: ['Idle_Loop'], once: 2.2, layer: (p, t) => { p.arms(V(0.35, -0.85, 0.35), V(-0.75, -0.05, 0.6)); p.lean(0.12 + 0.05 * sin(t * 26), 0, 0); p.nod(-0.35, 0, 0.05 * sin(t * 13)); p.open(beat(t, 13)); } },
  sad: { clips: ['Idle_Loop'], speed: 0.6, eyes: 0.6, layer: (p) => { p.lean(0.2, 0, 0); p.nod(0.45, 0, 0.1); } },
  think: { clips: ['Idle_FoldArms_Loop'], layer: (p, t) => { p.arm('r', V(-0.2, -0.75, 0.6), V(0.38, 0.95, 0.25)); p.nod(-0.08, 0.2 * sin(t * 0.9), 0.16); } },
  eat: { clips: ['Consume'], once: 2.6, speed: 0.6, layer: (p, t) => { if (t > 1.2) p.open(beat(t, 9) * 0.6); } },
  dizzy: { clips: ['Zombie_Idle_Loop'], once: 2.8, eyes: 0.5, layer: (p, t) => { p.lean(0.12 * sin(t * 5), 0, 0.16 * cos(t * 5)); p.nod(0.2 * cos(t * 5), 0, 0.3 * sin(t * 5)); } },
  held: { clips: ['Swim_Idle_Loop'], speed: 1.6, float: true, layer: (p, t) => { p.arms(V(0.7, 0.6 + 0.2 * sin(t * 9), 0.2), V(0.4, 0.9, 0.2 + 0.4 * sin(t * 9))); p.open(0.5); } },
  boop: { clips: ['Hit_Head', 'Idle_Loop'], once: 1.5, layer: (p, t) => p.arm('r', V(-0.3, -0.5, 0.8), V(0.45, 0.85, 0.3), ease(0.3, 0.6, t) * ease(1.5, 1.2, t)) },
  tickle: { clips: ['Hit_Chest', 'Idle_Loop'], once: 2.2, layer: (p, t) => { p.arms(V(0.3, -0.85, 0.45), V(-0.8, 0.1, 0.55)); p.lean(0.22, 0.12 * sin(t * 19), 0.12 * sin(t * 14)); p.nod(-0.3, 0, 0.12 * sin(t * 17)); p.open(beat(t, 15)); } },
  catch: { clips: ['Idle_Loop'], once: 0.8, layer: (p, t) => { const w = ease(0, 0.12, t) * ease(0.8, 0.5, t); p.arms(V(0.3, 1, 0.25), V(0.05, 1, 0.2), w); p.up(0.14 * w); p.nod(-0.4 * w, 0, 0); } },
  peek: { clips: ['Crouch_Idle_Loop'] },
  yawn: { clips: ['Idle_Loop'], once: 2.6, eyes: 0.15, layer: (p, t) => { const w = ease(0, 0.7, t) * ease(2.6, 2, t); p.arm('r', V(-0.45, -0.35, 0.8), V(0.55, 0.75, 0.35), w); p.nod(-0.35 * w, 0, 0); p.open(w); } },
  stretch: { clips: ['Idle_Loop'], once: 2.6, eyes: 0.2, layer: (p, t) => { const w = ease(0, 0.8, t) * ease(2.6, 2, t); p.arms(V(0.35, 1, -0.1), V(-0.25, 1, 0), w); p.lean(-0.16 * w, 0, 0.1 * w * sin(t * 3)); p.nod(-0.25 * w, 0, 0); } },
  love: { clips: ['Idle_Loop'], once: 2.6, eyes: 0.35, layer: (p, t) => { p.arms(V(0.25, -0.75, 0.55), V(-0.85, 0.5, 0.35)); p.lean(0, 0, 0.09 * sin(t * 4)); p.nod(0, 0, 0.18 * sin(t * 4)); } },
  angry: { clips: ['Punch_Jab', 'Punch_Cross'], once: 2, layer: (p) => p.nod(0.12, 0, 0) },
};
const HYPE = new Set(['jump', 'dance', 'spin', 'angry', 'catch']);

const FACE_VERTEX = `
  vec3 r = (uRest * vec4(transformed, 1.0)).xyz; vRest = r;
  if (r.z > uFront) {
    if (uEye.w > 0.0 && r.z < uGlass) { float side = sign(r.x - uMid), u = abs(abs(r.x - uMid) - uEye.x) / uEye.z, w = smoothstep(1.7, 0.9, u) * uLid, lo = uEye.y - uEye.w, up = uEye.y + uEye.w, top = up + uEye.w * 2.6;
      if (r.y > lo && r.y < top) { float shut = r.y < up ? lo + (r.y - lo) * 0.12 : mix(lo + (up - lo) * 0.12, top, (r.y - up) / (top - up)); r.y = mix(r.y, shut, w); } }
    if (uMouth.y > 0.0) { float m = smoothstep(uMouth.y * 2.4, uMouth.y * 0.4, abs(r.x - uMid)); if (r.y < uMouth.x + uSmile * (r.x - uMid) * (r.x - uMid)) r.y -= uJaw * 0.017 * m * smoothstep(uMouth.x - 0.16, uMouth.x - 0.05, r.y); }
  }
  transformed = (uRestInverse * vec4(r, 1.0)).xyz;`;
const FACE_FRAGMENT = `
  vec3 plain = diffuseColor.rgb; float shine = 0.0;
  for (int i = 0; i < 3; i++) if (uFrom[i].r >= 0.0) { vec3 key = uFrom[i]; float a = dot(plain, LUMA), b = dot(key, LUMA);
    float far = distance(plain / (a + 0.03), key / (b + 0.03)) * uTight[i] + abs(sqrt(a) - sqrt(b)) * 0.7, w = smoothstep(1.0, 0.5, far);
    if (i < 2 && uSkin.r >= 0.0) w *= smoothstep(0.12, 0.3, distance(plain / (a + 0.03), uSkin / (dot(uSkin, LUMA) + 0.03)));
    if (i == 2) w *= (1.0 - smoothstep(uFace.x + uFace.z * 0.45, uFace.x + uFace.z * 0.6, vRest.y)) * smoothstep(uNeck - 0.02, uNeck + 0.02, vRest.y) + step(0.62, abs(vRest.x)); else { float up = smoothstep(uNeck, uNeck + 0.02, vRest.y), near = 1.0 - smoothstep(0.42, 0.55, length(vec2((vRest.x - uMid) / uFace.y, (vRest.y - uFace.x) / uFace.z))); w *= 1.0 - up * (uHat > 0.5 ? near * step(uFront, vRest.z) : 1.0 - step(0.2, abs(vRest.x))); }
    diffuseColor.rgb = mix(diffuseColor.rgb, uTo[i] * clamp(a / b, 0.0, 3.0), w); shine += w * uShine[i]; }
  if (uHasFace > 0.5 && vRest.z > uFront) { vec2 f = vec2((vRest.x - uMid) / uFace.y, (vRest.y - uFace.x) / uFace.z); float edge = 1.0 - smoothstep(0.30, 0.48, length(f * vec2(1.0, 0.94))); if (edge > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uPhoto, f + 0.5).rgb, edge); }
  if (uMouth.y > 0.0 && vRest.z > uFront) { float m = length(vec2((vRest.x - uMid) / (uMouth.y * 0.72), (vRest.y - uMouth.x) / 0.007)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.02, 0.02), smoothstep(1.0, 0.55, m) * smoothstep(0.08, 0.35, uJaw)); }`;

const dot = () => { const c = document.createElement('canvas'); c.width = c.height = 64; return [c, c.getContext('2d')]; };
function sprite(kind) {
  const [c, x] = dot(); x.fillStyle = '#fff'; x.translate(32, 32);
  if (kind === 'notes') { x.font = 'bold 54px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♪', 0, 2); }
  else if (kind === 'pixels') x.fillRect(-16, -16, 32, 32);
  else if (kind === 'stars') { x.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 8 : 30; x.lineTo(sin(i * Math.PI / 4) * r, cos(i * Math.PI / 4) * r); } x.fill(); }
  else { const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, '#fff'); g.addColorStop(kind === 'smoke' ? 0.1 : 0.45, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); }
  return new THREE.CanvasTexture(c);
}
const POWER = { embers: [34, 0.10, 0.55], storm: [22, 0.09, 0.9], smoke: [22, 0.30, 0.25], pixels: [26, 0.07, 0.35], stars: [20, 0.13, 0.14], notes: [8, 0.22, 0.35] }; // count, size, rising speed

// Someone's own face: a texture (stored bottom row first, as WebGL wants) and the average colour of the cheeks.
function readPhoto(text) {
  const rgb = decodeFace(text); if (!rgb) return null;
  const { w, h } = FACE, data = new Uint8Array(w * h * 4), sum = [0, 0, 0]; let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3, o = ((h - 1 - y) * w + x) * 4; for (let c = 0; c < 3; c++) data[o + c] = rgb[i + c]; data[o + 3] = 255; if (y > h * 0.5 && y < h * 0.65 && Math.abs(Math.abs(x / w - 0.5) - 0.2) < 0.06) { n++; for (let c = 0; c < 3; c++) sum[c] += rgb[i + c]; } }
  const texture = new THREE.DataTexture(data, w, h); texture.colorSpace = THREE.SRGBColorSpace; texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
  return { texture, skin: new THREE.Color().setRGB(...sum.map((v) => v / n / 255), THREE.SRGBColorSpace) };
}

export function createPerson(config = {}) {
  const kit = PEOPLE[config.person?.kit] ? config.person.kit : 'dev', info = PEOPLE[kit], k = config.colors ?? {}, photo = readPhoto(config.face);
  const paint = (v, d) => new THREE.Color(/^#[0-9a-f]{6}$/i.test(v) ? v : d), glow = paint(k.eyes, '#5fe9ff');
  const owned = new Set(), own = (x) => { owned.add(x); return x; };
  const group = new THREE.Group(), root = new THREE.Group(), holder = new THREE.Group(); group.add(root); root.add(holder);
  const off = new THREE.Color(-1, 0, 0), uni = {
    uRest: { value: new THREE.Matrix4() }, uRestInverse: { value: new THREE.Matrix4() }, uMid: { value: info.x }, uFront: { value: 0 }, uNeck: { value: info.face[0] - info.face[2] * 0.62 }, uHat: { value: info.hat ? 1 : 0 },
    uEye: { value: new THREE.Vector4(...(info.eye && !photo ? info.eye : [0, 0, 1, 0])) }, uMouth: { value: new THREE.Vector2(...(info.mouth ?? [0, 0])) }, uGlass: { value: info.glasses ?? 9 }, uSmile: { value: info.smile ?? 0 }, uLid: { value: 0 }, uJaw: { value: 0 },
    uFrom: { value: [off, off, off] }, uTo: { value: [off, off, off] }, uShine: { value: [0, 0, 0] }, uTight: { value: [1, 1, 1] },
    uGlow: { value: glow }, uSkin: { value: info.skin ? paint(info.skin) : off }, uPower: { value: 0 }, uHasFace: { value: photo ? 1 : 0 }, uFace: { value: V(...info.face) }, uPhoto: { value: null },
  };
  info.swap.forEach(([from, slot, shines, strict = 1], i) => { if (!k[slot]) return; uni.uTight.value[i] = strict; uni.uFrom.value[i] = paint(from); uni.uTo.value[i] = paint(k[slot]); uni.uShine.value[i] = shines ? 1 : 0; });
  if (photo) {
    uni.uPhoto.value = own(photo.texture);
    if (info.skin) { uni.uTight.value[2] = 1.6; uni.uFrom.value[2] = paint(info.skin); uni.uTo.value[2] = photo.skin; }
  }

  // Shadow, stool, microphone and power sparks.
  const [sc, sx] = dot(), sg = sx.createRadialGradient(32, 32, 2, 32, 32, 31); sg.addColorStop(0, 'rgba(10,12,24,.42)'); sg.addColorStop(1, 'rgba(10,12,24,0)'); sx.fillStyle = sg; sx.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(own(new THREE.PlaneGeometry(1.15, 0.17)), own(new THREE.MeshBasicMaterial({ map: own(new THREE.CanvasTexture(sc)), transparent: true, depthWrite: false }))); shadow.position.set(0, 0.012, -0.35); group.add(shadow);
  const stool = new THREE.Group(), seat = own(new THREE.MeshStandardMaterial({ color: glow.clone().lerp(new THREE.Color('#39415c'), 0.75), roughness: 0.7 })); stool.visible = false; root.add(stool);
  const cushion = new THREE.Mesh(own(new THREE.CylinderGeometry(0.27, 0.25, 0.12, 28)), seat), base = new THREE.Mesh(own(new THREE.CylinderGeometry(0.19, 0.23, 1, 28)), own(new THREE.MeshStandardMaterial({ color: '#2a2f42', roughness: 0.6 }))); stool.add(cushion, base);
  const mic = new THREE.Group(), grip = new THREE.Mesh(own(new THREE.CylinderGeometry(0.018, 0.013, 0.17, 12)), own(new THREE.MeshStandardMaterial({ color: '#1d2130', roughness: 0.5 }))), ball = new THREE.Mesh(own(new THREE.SphereGeometry(0.034, 16, 12)), own(new THREE.MeshStandardMaterial({ color: '#c9d2e4', roughness: 0.35 }))); ball.position.y = 0.1; mic.add(grip, ball); mic.visible = false; root.add(mic);
  let sparks; const power = POWER[info.power];
  if (power) {
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(power[0] * 3), 3));
    sparks = new THREE.Points(g, own(new THREE.PointsMaterial({ map: own(sprite(info.power)), color: glow, size: power[1], transparent: true, depthWrite: false, opacity: 0.6 }))); sparks.frustumCulled = false; root.add(sparks);
    sparks.userData.seeds = Array.from({ length: power[0] }, (_, i) => [i * 2.399, 0.34 + 0.3 * ((i * 0.618) % 1), (i * 0.381) % 1, 0.7 + 0.6 * ((i * 0.77) % 1)]);
  }
  const bolt = info.power === 'storm' ? new THREE.LineSegments(own(new THREE.BufferGeometry()), own(new THREE.LineBasicMaterial({ color: glow.clone().lerp(new THREE.Color('#fff'), 0.4) }))) : null;
  if (bolt) { bolt.frustumCulled = false; bolt.visible = false; root.add(bolt); }

  let model = null, gone = false, action = 'idle', loop = 'idle', since = 0, mood = 'happy', talking = false, mouth = 0, facing = 0, turn = 0, blink = 2, jaw = 0, lid = 0, hype = 0, fade = 1, float = 0, flash = 0;
  const look = { x: 0, y: 0, tx: 0, ty: 0 };

  function bind(gltf, m) {
    const scene = gltf.scene; let skin; scene.traverse((o) => { if (o.isSkinnedMesh) skin = o; });
    skin.frustumCulled = false; own(skin.geometry); own(skin.skeleton);
    holder.add(scene); holder.position.set(0, 0, 0); holder.scale.setScalar(1); scene.updateMatrixWorld(true);
    const inHolder = new THREE.Matrix4().copy(holder.matrixWorld).invert(), rest = new THREE.Matrix4().multiplyMatrices(inHolder, skin.skeleton.bones[0].matrixWorld).multiply(skin.skeleton.boneInverses[0]).multiply(skin.bindMatrix);
    skin.geometry.computeBoundingBox(); const box = skin.geometry.boundingBox.clone().applyMatrix4(rest), size = 2 / (box.max.y - box.min.y);
    holder.scale.setScalar(size); holder.position.y = -box.min.y * size;
    uni.uRest.value.makeScale(size, size, size).setPosition(0, -box.min.y * size, 0).multiply(rest); uni.uRestInverse.value.copy(uni.uRest.value).invert();
    const bones = Object.fromEntries(skin.skeleton.bones.map((b) => [b.name, b])), home = {}, tmp = V(0, 0, 0), q = Q();
    for (const b of skin.skeleton.bones) { const p = V(0, 0, 0), w = Q(); new THREE.Matrix4().multiplyMatrices(inHolder, b.matrixWorld).decompose(p, w, tmp); home[b.name] = { p, q: w }; }
    const headHome = home.Head.p; uni.uFront.value = headHome.z * size + 0.02;
    const parent = bones.Hips.parent, pq = Q(), ps = V(1, 1, 1); new THREE.Matrix4().multiplyMatrices(inHolder, parent.matrixWorld).decompose(tmp, pq, ps);
    const list = []; const visit = (b, up) => { let at = up; if (b.isBone) {
      const src = BONES[b.name], join = Q(), end = NEXT[b.name.replace(/^(Left|Right)/, '')], side = b.name.match(/^(Left|Right)/)?.[0];
      const aim = (from, to) => join.setFromUnitVectors(V(0, 0, 0).subVectors(home[to].p, home[from].p).normalize(), V(...m.rest[BONES[to]]).sub(V(...m.rest[BONES[from]])).normalize());
      if (end) aim(b.name, side + end); else if (/Hand/.test(b.name)) aim(`${side}ForeArm`, `${side}Hand`);
      at = list.length; list.push({ bone: b, up, src: src ? m.index[src] : -1, set: join.multiply(home[b.name].q), rest: home[b.name].q, world: Q() });
    } for (const c of b.children) if (c.isBone) visit(c, at); }; visit(bones.Hips, -1);
    const mat = skin.material; own(mat); for (const t of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (mat[t]) { mat[t].anisotropy = 4; own(mat[t]); }
    mat.metalness = Math.min(mat.metalness, 0.55); mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uni); const shared = 'uniform float uMid, uGlass, uSmile, uFront, uLid, uJaw, uNeck, uHat; uniform vec4 uEye; uniform vec2 uMouth; varying vec3 vRest;\n';
      s.vertexShader = `${shared}uniform mat4 uRest, uRestInverse;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${FACE_VERTEX}`);
      s.fragmentShader = `${shared}const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722); uniform vec3 uFrom[3], uTo[3], uGlow, uFace, uSkin; uniform float uShine[3], uTight[3], uPower, uHasFace; uniform sampler2D uPhoto;\n${s.fragmentShader}`
        .replace('#include <map_fragment>', `#include <map_fragment>\n${FACE_FRAGMENT}`)
        .replace('#include <opaque_fragment>', `float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6); outgoingLight += diffuseColor.rgb * shine * (0.14 + uPower * 0.8) + uGlow * rim * uPower * 0.6;\n#include <opaque_fragment>`);
    };
    const count = m.bones.length, sit = m.clip.Sitting_Idle_Loop.start * 3;
    return { m, list, hips: bones.Hips, hipHome: bones.Hips.position.clone(), hipHeight: home.Hips.p.y - box.min.y, pq: pq.clone(), pqi: pq.clone().invert(), ps, size, hand: bones.RightHand, seat: [1 + m.drop[sit + 1], m.drop[sit + 2]], now: new Float32Array(count * 4).map((_, i) => (i % 4 === 3 ? 1 : 0)), old: new Float32Array(count * 4), drop: V(0, 0, 0), oldDrop: V(0, 0, 0), count };
  }

  // Reads a clip at a moment, between two stored frames.
  function read(out, drop, clip, at) {
    const { m, count } = model, f = clamp(at / clip.seconds, 0, 1) * (clip.frames - 1), a = Math.floor(f), b = Math.min(a + 1, clip.frames - 1), w = f - a, ia = (clip.start + a) * count * 4, ib = (clip.start + b) * count * 4;
    for (let i = 0; i < count * 4; i += 4) {
      const T = m.turn, flip = T[ia + i] * T[ib + i] + T[ia + i + 1] * T[ib + i + 1] + T[ia + i + 2] * T[ib + i + 2] + T[ia + i + 3] * T[ib + i + 3] < 0 ? -w : w;
      for (let j = 0; j < 4; j++) out[i + j] = T[ia + i + j] * (1 - w) + T[ib + i + j] * flip;
      const l = Math.hypot(out[i], out[i + 1], out[i + 2], out[i + 3]) || 1; for (let j = 0; j < 4; j++) out[i + j] /= l;
    }
    const da = (clip.start + a) * 3, db = (clip.start + b) * 3; drop.set(lerp(m.drop[da], m.drop[db], w), lerp(m.drop[da + 1], m.drop[db + 1], w), lerp(m.drop[da + 2], m.drop[db + 2], w));
  }

  // The tools an action's layer can use. All directions are seen from the character: +x is its left, +z is forward.
  const qa = Q(), qb = Q(), qc = Q(), va = V(0, 0, 0), extra = { turn: 0, up: 0, open: 0 };
  const get = (n, q) => q.fromArray(model.now, model.m.index[n] * 4), put = (n, q) => q.toArray(model.now, model.m.index[n] * 4);
  const spinAll = (names, q) => { for (const n of names) put(n, get(n, qb).premultiply(q)); };
  const UPPER = ['spine_03', 'neck_01', 'Head', ...['l', 'r'].flatMap((s) => ['clavicle', 'upperarm', 'lowerarm', 'hand', ...['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [`${f}_01`, `${f}_02`, `${f}_03`])].map((n) => `${n}_${s}`))];
  const layer = {
    fidget: 0,
    turn: (a) => { extra.turn = a; }, up: (v) => { extra.up = v; }, open: (v) => { extra.open = Math.max(extra.open, v); },
    lean: (x, y, z) => { qa.setFromEuler(new THREE.Euler(x, y, z)); spinAll(['spine_02', ...UPPER], qa); },
    nod: (x, y, z) => { qa.setFromEuler(new THREE.Euler(x * 0.4, y * 0.4, z * 0.4)); spinAll(['neck_01'], qa); qa.setFromEuler(new THREE.Euler(x, y, z)); spinAll(['Head'], qa); },
    arm: (s, upper, fore, w = 1) => {
      const chest = get('spine_03', qc).clone(), out = V(s === 'l' ? 1 : -1, 0, 0);
      const set = (n, dir) => { va.copy(dir).normalize(); qa.setFromUnitVectors(out, va).premultiply(chest); put(n, get(n, qb).slerp(qa, w)); };
      set(`upperarm_${s}`, upper); set(`lowerarm_${s}`, fore); const hand = qa.clone(), before = get(`lowerarm_${s}`, Q()); put(`hand_${s}`, get(`hand_${s}`, qb).slerp(before, w));
      for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const n of [1, 2, 3]) { const id = `${f}_0${n}_${s}`; put(id, get(id, qb).slerp(hand, w * 0.85)); }
    },
    arms: (upper, fore, w = 1) => { layer.arm('l', upper, fore, w); layer.arm('r', V(-upper.x, upper.y, upper.z), V(-fore.x, fore.y, fore.z), w); },
  };

  function play(next) {
    const a = ACTIONS[next]; if (!a || (next === action && !a.once)) return;
    if (model) { model.old.set(model.now); model.oldDrop.copy(model.drop); fade = 0; }
    action = next; since = 0; if (!a.once) loop = next; if (a.pick) a.clips = [a.pick[Math.floor(Math.random() * a.pick.length)]];
  }

  function update(dt, t) {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1); since += dt;
    if (ACTIONS[action].once && since > ACTIONS[action].once) play(loop);
    const a = ACTIONS[action], soft = (s) => 1 - Math.exp(-dt * s);
    turn += (facing * 1.15 - turn) * soft(8); look.x += (look.tx - look.x) * soft(7); look.y += (look.ty - look.y) * soft(7); hype += ((HYPE.has(action) ? 1 : 0) - hype) * soft(4);
    extra.turn = extra.up = extra.open = 0;
    if (!model) return;

    const names = a.clips; let left = since * (a.speed ?? 1), i = 0;
    while (i < names.length - 1 && left > model.m.clip[names[i]].seconds) left -= model.m.clip[names[i++]].seconds;
    const clip = model.m.clip[names[i]]; if (a.hold !== undefined) left = a.hold; else if (/_Loop$/.test(clip.name)) left %= clip.seconds; else if (names.length === 1 && !a.once) left %= clip.seconds;
    read(model.now, model.drop, clip, left);
    if (!a.once && names.length === 1 && a.hold === undefined) model.drop.x = model.drop.z = 0;
    layer.fidget = Math.floor(t / 7) % 3; a.layer?.(layer, since);
    if (a.float) model.drop.set(0, 0, 0);
    if (talking && ['idle', 'sit'].includes(action)) layer.nod(0.06 * sin(t * 6.1), 0.08 * sin(t * 2.3), 0.05 * sin(t * 3.7));
    if (!a.side) layer.nod(-look.y * 0.35, look.x * 0.6 * (1 - Math.min(1, Math.abs(turn))), 0);
    if (mood === 'sleepy' && action === 'idle') layer.nod(0.18, 0, 0.08);
    fade = Math.min(1, fade + dt / 0.32); if (fade < 1) { const w = smoothstep(fade, 0, 1), N = model.now, O = model.old; for (let n = 0; n < N.length; n += 4) { qa.fromArray(O, n).slerp(qb.fromArray(N, n), w).toArray(N, n); } model.drop.lerpVectors(model.oldDrop, model.drop, w); }

    for (const b of model.list) { const from = b.up < 0 ? null : model.list[b.up]; if (b.src < 0) b.world.copy(from.world).multiply(qa.copy(from.rest).invert()).multiply(b.rest); else b.world.fromArray(model.now, b.src * 4).multiply(b.set); b.bone.quaternion.copy(from ? qa.copy(from.world).invert() : model.pqi).multiply(b.world); }
    va.copy(model.drop).multiplyScalar(model.hipHeight).applyQuaternion(model.pqi).divide(model.ps); model.hips.position.copy(model.hipHome).add(va);
    float += ((a.side ? Math.PI / 2 : 0) - float) * soft(9);
    root.rotation.y = turn + extra.turn + float; root.position.y = extra.up; shadow.scale.setScalar(1 - Math.min(0.5, extra.up)); shadow.visible = action !== 'held';

    // Face.
    blink -= dt; if (blink < -0.14) blink = Math.random() < 0.18 ? 0.12 : 2 + Math.random() * 3.5;
    const calm = mood === 'sleepy' ? 0.55 : a.eyes ?? 1, shut = blink < 0 ? 1 - Math.abs(1 + blink / 0.07) : 0; lid += (Math.max(1 - calm, shut) - lid) * soft(shut ? 60 : 14); uni.uLid.value = lid;
    const speak = mouth > 0.02 ? mouth : talking ? 0.2 + 0.8 * Math.abs(sin(t * 11) * sin(t * 4.3 + 1)) : extra.open; jaw += (speak - jaw) * soft(22); uni.uJaw.value = jaw;
    uni.uPower.value = hype * 0.75 + 0.05 * (1 + sin(t * 2)) + (talking ? 0.15 * jaw : 0);

    stool.visible = !!a.stool && fade > 0.4; if (stool.visible) { const tall = model.hipHeight * model.size, y = model.seat[0] * tall - 0.2; cushion.position.set(0, y - 0.06, model.seat[1] * tall - 0.02); base.scale.y = Math.max(0.05, y - 0.12); base.position.set(0, base.scale.y / 2, cushion.position.z); }
    mic.visible = !!a.mic; if (mic.visible) { root.updateMatrixWorld(true); model.hand.getWorldPosition(mic.position); root.worldToLocal(mic.position); mic.position.add(va.set(0.03, 0.10, 0.05)); mic.rotation.set(0.25, 0, -0.35); }
    if (sparks) {
      const p = sparks.geometry.attributes.position, [, , speed] = power; sparks.material.opacity = 0.35 + 0.6 * hype;
      sparks.userData.seeds.forEach(([angle, far, start, pace], n) => { const h = (start + t * speed * pace * (0.35 + hype)) % 1, w = angle + t * (0.3 + hype) * pace; p.setXYZ(n, cos(w) * far * (1 + hype * 0.25), 0.1 + h * 1.95, sin(w) * far * 0.7); }); p.needsUpdate = true;
    }
    if (bolt) {
      flash -= dt; bolt.visible = flash > 0; if (flash < -(hype > 0.4 ? 0.12 : 4.5) * (0.6 + Math.random())) {
        flash = 0.09; const pts = [], w = Math.random() * TAU; let p = V(cos(w) * 0.45, 0.5 + Math.random(), 0.25); for (let n = 0; n < 7; n++) { const q = p.clone().add(V((Math.random() - 0.5) * 0.24, 0.13 * (Math.random() < 0.8 ? 1 : -1), (Math.random() - 0.5) * 0.1)); pts.push(p, q); p = q; } bolt.geometry.setFromPoints(pts);
      }
    }
  }

  const ready = Promise.all([new GLTFLoader().loadAsync(new URL(`../assets/people/${kit}.glb`, import.meta.url).href), loadMotions()]).then(([gltf, m]) => { if (gone) { gltf.scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); return; } model = bind(gltf, m); fade = 1; update(0, 0); });
  return {
    group, play, update, ready, get action() { return action; },
    lookAt(x, y) { look.tx = clamp(Number(x) || 0, -1, 1); look.ty = clamp(Number(y) || 0, -1, 1); },
    setTalking(on) { talking = !!on; }, setMouth(v) { mouth = clamp(Number(v) || 0, 0, 1); }, setMood(v) { mood = v; }, setFacing(v) { facing = Math.sign(v) || 0; },
    dispose() { gone = true; for (const x of owned) x.dispose?.(); owned.clear(); group.removeFromParent(); },
  };
}

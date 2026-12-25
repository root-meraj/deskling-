// A superpower: a window over the whole screen that shows a live picture of the screen itself, and lets the hero play with it.
// The picture goes from Windows to the graphics card. It is never stored or sent, and the real desktop underneath is not touched.
import * as THREE from '../node_modules/three/build/three.module.js';
import { POWERS } from './powers.js';
import { centre, cut, grid, inside, touches } from './pieces.js';

const api = window.deskling, $ = (id) => document.getElementById(id), { kit, accent, still, loud } = await api.powerInfo();
const { sin, cos, min, max, abs, PI, hypot, random } = Math, A = innerWidth / innerHeight, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pick = (a, b) => a + random() * (b - a), smooth = (x) => { const t = min(1, max(0, x)); return t * t * (3 - 2 * t); };
const glow = new THREE.Color(accent), wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- The live picture ----------
const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: kit === 'raag' });
const video = document.createElement('video'); video.muted = true; video.srcObject = new MediaStream(stream.getVideoTracks()); await video.play();
const copy = (w) => { const c = new OffscreenCanvas(w, Math.round(w / A)); c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); return c; };
const raw = (t) => { t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; }; // no colour maths, so the picture is exact
const past = []; // Samay remembers the last seconds, small, and only while the power runs
if (kit === 'samay') for (let i = 0; i < 48; i++) { past.push(copy(960)); await wait(100); }
let map;
if (still) { map = raw(new THREE.CanvasTexture(copy(video.videoWidth))); stream.getVideoTracks().forEach((t) => t.stop()); } else map = raw(new THREE.VideoTexture(video));
const canvas = kit === 'zoya' ? new OffscreenCanvas(256, Math.round(256 / A)).getContext('2d') : null; // where Zoya has painted already
if (canvas) { canvas.fillStyle = '#000'; canvas.fillRect(0, 0, 999, 999); }
const pastMap = canvas ? raw(new THREE.CanvasTexture(canvas.canvas)) : past.length ? raw(new THREE.CanvasTexture(past.at(-1))) : map;
function dab(x, y, size) { const h = canvas.canvas.height, g = canvas.createRadialGradient(x * 256, (1 - y) * h, 0, x * 256, (1 - y) * h, size * h); g.addColorStop(0, '#ffff'); g.addColorStop(0.55, '#fffa'); g.addColorStop(1, '#fff0'); canvas.fillStyle = g; canvas.fillRect(0, 0, 256, h); pastMap.needsUpdate = true; }

// ---------- Stage: at z = 0 the picture covers the screen exactly ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('stage'), antialias: true, alpha: true, powerPreference: 'high-performance' });
let sharp = min(devicePixelRatio, 1.5), slow = 0; renderer.setPixelRatio(sharp); renderer.setSize(innerWidth, innerHeight, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene(), DISTANCE = 1 / Math.tan(PI / 9), camera = new THREE.PerspectiveCamera(40, A, 0.05, 40); camera.position.z = DISTANCE;
const HEAD = `precision highp float; varying vec2 vUv; uniform sampler2D map, past, glyphs; uniform float t, amt, A; uniform vec2 mouse; uniform vec3 glow, hits[10]; uniform float held;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float cloud(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
  vec3 screen(vec2 p) { return textureLod(map, clamp(p, 0.001, 0.999), 0.0).rgb; }
  float grey(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
`;
const hits = Array.from({ length: 10 }, () => new THREE.Vector3(0, 0, -99)); let hitAt = 0;
const u = { map: { value: map }, past: { value: pastMap }, glyphs: { value: null }, t: { value: 0 }, amt: { value: 0 }, A: { value: A }, mouse: { value: new THREE.Vector2(0.5, 0.5) }, glow: { value: glow }, hits: { value: hits }, held: { value: 0 } };
const shade = (body, extra) => new THREE.ShaderMaterial({ uniforms: u, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `${HEAD} void main() { vec2 p = vUv; vec3 c; ${body} gl_FragColor = vec4(c, 1.0); }`, ...extra });
const hit = (x, y) => { hits[hitAt++ % 10].set(x, y, now); };

// ---------- Powers that repaint the whole picture ----------
const PAINT = {
  chhaya: `vec2 d = (p - mouse) * vec2(A, 1.0); float smoke = cloud(p * 5.0 + vec2(t * 0.12, -t * 0.2)); float light = 1.0 - smoothstep(0.12, 0.42, length(d) + (smoke - 0.5) * 0.28);
    vec3 dark = vec3(0.012, 0.006, 0.03) + glow * 0.1 * smoke * smoke; c = mix(dark, screen(p + (smoke - 0.5) * 0.012 * (1.0 - light)) * vec3(1.05, 0.95, 1.12), light);
    vec2 cell = vec2(9.0 * A, 9.0), g = floor(p * cell), q = fract(p * cell) - 0.5; float h = hash(g), awake = step(0.86, h) * smoothstep(0.0, 0.08, sin(t * (0.5 + h) + h * 40.0)) * step(0.06, fract(t * 0.23 + h * 7.0));
    vec2 look = normalize(d - (vec2(0.0001))) * -0.03; float lids = 0.0; for (float s = -1.0; s < 2.0; s += 2.0) { vec2 e = (q - vec2(s * 0.17, 0.0)) * vec2(1.0, 2.1); lids += smoothstep(0.13, 0.1, length(e)) * smoothstep(0.03, 0.05, length(e - look * vec2(1.0, 2.0))); }
    c += glow * 1.3 * lids * awake * (1.0 - smoothstep(0.0, 0.25, light)); c = mix(screen(p), c, smoothstep(0.0, 1.0, amt * 1.8 - length(p - 0.5) * 0.8));`,
  angaar: `float burnt = 0.0, edge = 0.0; for (int i = 0; i < 10; i++) { float age = t - hits[i].z; if (age < 0.0 || age > 9.0) continue; float grown = age < 5.0 ? age * 0.13 : max(0.0, 0.65 - (age - 5.0) * 0.18);
      float d = length((p - hits[i].xy) * vec2(A, 1.0)) + (cloud(p * 9.0 + float(i) * 3.0) - 0.5) * 0.24; float in1 = smoothstep(grown, grown - 0.015, d); burnt = max(burnt, in1); edge = max(edge, smoothstep(0.07, 0.0, abs(d - grown)) * step(0.02, grown)); }
    burnt *= amt; edge *= amt; float fire = cloud(vec2(p.x * 9.0 * A, p.y * 5.0 - t * 2.2)); vec3 under = vec3(0.05, 0.02, 0.015) + vec3(1.0, 0.28, 0.04) * pow(max(0.0, cloud(p * 14.0 - vec2(0.0, t * 0.15)) - 0.42), 2.0) * 9.0;
    vec3 s = screen(p + vec2(fire - 0.5, 0.0) * edge * 0.03); c = mix(s * (1.0 - edge * 0.75), under, burnt); c += mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.85, 0.35), fire) * edge * (0.7 + fire);
    float flame = 0.0; for (int i = 0; i < 10; i++) { float age = t - hits[i].z; if (age < 0.0 || age > 5.0) continue; vec2 d = (p - hits[i].xy) * vec2(A, 1.0); float grown = age * 0.13; flame = max(flame, smoothstep(grown + 0.22, grown, length(d * vec2(1.0, d.y > 0.0 ? 0.62 : 1.5))) * smoothstep(0.35, 0.75, fire + 0.12)); }
    c += vec3(1.0, 0.42, 0.08) * flame * amt * (1.0 - burnt * 0.4);`,
  dev: `vec2 cell = vec2(120.0 * A, 60.0), g = floor(p * cell), q = fract(p * cell); vec3 s = screen((g + 0.5) / cell); float b = grey(s), rain = fract(hash(vec2(g.x, 3.0)) + t * (0.12 + 0.2 * hash(vec2(g.x, 9.0))) + p.y); rain = pow(rain, 7.0);
    float busy = abs(b - grey(screen((g + vec2(1.5, 0.5)) / cell))) + abs(b - grey(screen((g + vec2(0.5, 1.5)) / cell))); float n = floor(hash(g + floor(t * (1.0 + 6.0 * rain) + hash(g) * 9.0)) * 64.0);
    float ink = texture2D(glyphs, (vec2(mod(n, 8.0), floor(n / 8.0)) + q) / 8.0).r; vec3 tone = mix(glow, s, 0.55) * (0.35 + 1.1 * b + 1.3 * busy); c = vec3(0.01, 0.02, 0.03) + ink * (tone + glow * rain * 1.4 + vec3(0.7) * smoothstep(0.93, 1.0, rain)) ;
    vec2 d = (p - mouse) * vec2(A, 1.0); float lens = smoothstep(0.17, 0.165, length(d)) * held; c = mix(c, screen(p), lens); c += glow * smoothstep(0.006, 0.0, abs(length(d) - 0.17)) * held;
    float sweep = 1.0 - amt * 1.15 + 0.05; c = p.y > sweep ? c : screen(p); c += glow * smoothstep(0.02, 0.0, abs(p.y - sweep)) * step(0.001, amt) * step(amt, 0.999);`,
  zoya: `float wet = smoothstep(0.3, 0.55, texture2D(past, p).r + (cloud(p * vec2(9.0 * A, 9.0)) - 0.5) * 0.45) * amt;
    vec2 px = vec2(1.0 / A, 1.0) / 720.0 * 1.7, wob = (vec2(cloud(p * 4.0 + t * 0.03), cloud(p * 4.0 + 9.0 - t * 0.03)) - 0.5) * 0.008 * wet; vec3 best = screen(p); float low = 9.0;
    float grain = cloud(p * 6.0) * 2.0; if (wet > 0.01) for (int k = 0; k < 6; k++) { float a = float(k) * 1.0472 + grain; vec2 dir = vec2(cos(a), sin(a)), side = vec2(-dir.y, dir.x); vec3 m = vec3(0.0), v = vec3(0.0); for (int i = 0; i < 3; i++) for (int j = 0; j < 2; j++) { vec3 s = screen(p + wob + (dir * (float(i) * 1.4 + 0.5) + side * (float(j) - 0.5) * (0.8 + float(i) * 0.8)) * px * 1.9); m += s; v += s * s; } m /= 6.0; v = abs(v / 6.0 - m * m); float e = v.r + v.g + v.b; if (e < low) { low = e; best = m; } }
    float g = grey(best); vec3 rich = mix(vec3(g), best, 1.45); rich = floor(rich * 14.0 + 0.5) / 14.0 * 0.5 + rich * 0.5; float bristle = cloud(vec2(p.x * 160.0 * A, p.y * 60.0) + best.rg * 30.0), weave = 0.5 + 0.5 * sin(p.x * 900.0 * A) * sin(p.y * 900.0);
    c = mix(screen(p), rich * (0.88 + 0.24 * bristle) + vec3(0.02, 0.012, 0.0) * weave, wet); c += glow * 0.35 * wet * (1.0 - wet) * 4.0 * 0.4;`,
  water: `vec2 slope = vec2(0.0); for (int i = 0; i < 10; i++) { float age = t - hits[i].z; if (age < 0.0 || age > 5.0) continue; vec2 d = (p - hits[i].xy) * vec2(A, 1.0); float r = length(d) + 0.0001, w = r - age * 0.36; slope += d / r * cos(w * 58.0) * exp(-w * w * 90.0) * exp(-age * 0.85); }
    slope += (vec2(cloud(p * 5.0 + t * 0.25), cloud(p * 5.0 + 31.0 - t * 0.22)) - 0.47) * 0.75; slope *= amt; vec2 q = p - slope * 0.022; c = vec3(screen(q - slope * 0.002).r, screen(q).g, screen(q + slope * 0.002).b);
    float caustic = pow(1.0 - abs(noise(p * 13.0 + slope * 3.0 + t * 0.5) - noise(p * 13.0 + 7.0 - t * 0.4)), 9.0); c = mix(c, c * vec3(0.72, 0.95, 1.06), amt * 0.6) + (vec3(0.6, 0.9, 1.0) * caustic * 0.13 + pow(max(0.0, dot(slope, vec2(0.5, 0.8))), 3.0) * 0.5) * amt;`,
  samay: `float back = held; vec2 d = (p - 0.5) * vec2(A, 1.0); float r = length(d), a = atan(d.x, d.y); vec2 q = p + normalize(d + 0.0001) * sin(r * 40.0 - t * 5.0) * 0.0025 * back * amt; vec3 old = texture2D(past, q).rgb, now1 = screen(p); float g = grey(old);
    vec3 sepia = mix(old, vec3(g * 1.12 + 0.03, g * 0.9 + 0.015, g * 0.6), 0.25 + 0.45 * back) * (1.0 - 0.45 * r * r); float turn = -t * 1.2 * (0.3 + back) - back * 18.0, ring = 0.0, big = 0.34;
    ring += smoothstep(0.0035, 0.001, abs(r - big)) + smoothstep(0.002, 0.0005, abs(r - big * 1.07)); float tick = abs(fract(a / 6.28318 * 60.0) - 0.5), hour = abs(fract(a / 6.28318 * 12.0 + 0.5) - 0.5); ring += step(0.46, tick) * step(big * 0.94, r) * step(r, big) * 0.7 + step(0.47, 0.5 - hour * 0.12) * step(hour, 0.02) * step(big * 0.86, r) * step(r, big);
    for (float k = 0.0; k < 2.0; k += 1.0) { float an = turn * (k < 0.5 ? 1.0 : 0.083); vec2 h = vec2(sin(an), cos(an)); float along = dot(d, h), off = abs(d.x * h.y - d.y * h.x); ring += step(-0.02, along) * step(along, k < 0.5 ? big * 0.86 : big * 0.55) * smoothstep(k < 0.5 ? 0.0035 : 0.006, 0.001, off); }
    c = mix(now1, sepia + glow * ring * (0.35 + 0.5 * back), amt);`,
};

// ---------- Powers that break the picture into pieces ----------
const pieces = [], SHARDS = { 'byte-ronin': [1, 1], bijli: [1, 1], orbit: [7, 4], toofan: [16, 9], raag: [26, 14] };
const pieceMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...u }, vertexShader: 'varying vec2 vUv; varying vec3 vN; void main() { vUv = uv; vN = normalize(normalMatrix * vec3(0.0, 0.0, 1.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'precision highp float; varying vec2 vUv; varying vec3 vN; uniform sampler2D map; uniform vec3 glow; void main() { vec3 c = texture2D(map, vUv).rgb; float f = abs(vN.z); if (!gl_FrontFacing) c = mix(vec3(0.05, 0.06, 0.1), glow, 0.12) + c * 0.12; gl_FragColor = vec4(c * mix(0.45, 1.0, f) + glow * pow(1.0 - f, 3.0) * 0.5, 1.0); }' });
const sky = new THREE.Mesh(new THREE.PlaneGeometry(2 * A * 5, 10), shade(`vec2 q = (p - 0.5) * vec2(A, 1.0) * 6.0; float fog = cloud(q * 0.9 + vec2(t * 0.05, 0.0)); c = vec3(0.012, 0.016, 0.035) + glow * 0.3 * fog * fog * fog * 2.0; vec2 g = floor(q * 26.0), f = fract(q * 26.0) - 0.5; float h = hash(g); c += vec3(0.8, 0.9, 1.0) * step(0.93, h) * smoothstep(0.13, 0.0, length(f)) * (0.55 + 0.45 * sin(t * 2.0 + h * 90.0));`));
sky.position.z = -6;
function addPiece(poly, from, turn) {
  const [cx, cy] = centre(poly), g = new THREE.BufferGeometry(), at = poly.flatMap(([x, y]) => [x - cx, y - cy, 0]), uv = poly.flatMap(([x, y]) => [(x / A + 1) / 2, (y + 1) / 2]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(poly.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
  const outline = new THREE.BufferGeometry().setAttribute('position', g.getAttribute('position')), mesh = new THREE.Mesh(g, pieceMaterial), rim = new THREE.LineLoop(outline, new THREE.LineBasicMaterial({ color: glow, transparent: true, opacity: 0 })); mesh.add(rim); mesh.position.set(from?.x ?? cx, from?.y ?? cy, from?.z ?? 0); if (turn) mesh.quaternion.copy(turn);
  const piece = { poly, mesh, rim, home: new THREE.Vector3(cx, cy, 0), v: new THREE.Vector3(), w: new THREE.Vector3(), seed: random() }; scene.add(mesh); pieces.push(piece); return piece;
}
function dropPiece(p) { scene.remove(p.mesh); p.mesh.geometry.dispose(); p.rim.geometry.dispose(); p.rim.material.dispose(); pieces.splice(pieces.indexOf(p), 1); }
/** Cuts one piece along a line given where the person sees it, even when the piece has already moved. */
function split(p, x, y, dx, dy) {
  const shift = [p.mesh.position.x - p.home.x, p.mesh.position.y - p.home.y], parts = pieces.length < 300 ? cut(p.poly, x - shift[0], y - shift[1], dx, dy) : [p.poly]; if (parts.length < 2) return [p];
  const made = parts.map((poly) => { const [cx, cy] = centre(poly), from = new THREE.Vector3(cx - p.home.x, cy - p.home.y, 0).applyQuaternion(p.mesh.quaternion).add(p.mesh.position), n = addPiece(poly, from, p.mesh.quaternion); n.v.copy(p.v); n.w.copy(p.w); return n; });
  dropPiece(p); return made;
}
const seen = (p, [x, y]) => [x - p.mesh.position.x + p.home.x, y - p.mesh.position.y + p.home.y];
const flashes = []; // glowing strokes: the blade and the lightning
function stroke(points, width, color, life) {
  const at = [], index = []; points.forEach(([x, y], i) => { const [a, b] = [points[max(0, i - 1)], points[min(points.length - 1, i + 1)]], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, w = width * (0.25 + sin(PI * (i + 0.5) / points.length)), nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w; at.push(x + nx, y + ny, 0.02, x - nx, y - ny, 0.02); if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, side: THREE.DoubleSide })); m.renderOrder = 5; scene.add(m); flashes.push({ m, life, left: life });
}
function slash(a, b) {
  const l = hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.12) return; const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const line = Array.from({ length: 12 }, (_, i) => [a[0] + (b[0] - a[0]) * i / 11, a[1] + (b[1] - a[1]) * i / 11]); stroke(line, 0.012, 0xffffff, 0.45); stroke(line, 0.04, glow, 0.6); sound('blade');
  for (const p of [...pieces]) { if (!touches(p.poly, seen(p, a), seen(p, b))) continue; const parts = split(p, a[0], a[1], dx, dy); if (parts.length > 1) parts.forEach((n, i) => { const k = i ? -1 : 1; n.v.add(new THREE.Vector3(-dy * k * 0.16, dx * k * 0.16, pick(-0.05, 0.1))); n.w.add(new THREE.Vector3(pick(-0.2, 0.2), pick(-0.2, 0.2), k * 0.05)); }); }
}
function strike(x, y) {
  const bolt = (sx, sy, ex, ey, n, wild) => { const l = [[sx, sy]]; for (let i = 1; i < n; i++) l.push([sx + (ex - sx) * i / n + pick(-wild, wild), sy + (ey - sy) * i / n + pick(-wild, wild) * 0.4]); l.push([ex, ey]); return l; };
  const main = bolt(x + pick(-0.4, 0.4), 1.1, x, y, 14, 0.07); stroke(main, 0.009, 0xffffff, 0.5); stroke(main, 0.034, glow, 0.7); for (let i = 0; i < 3; i++) { const from = main[3 + i * 3]; stroke(bolt(...from, from[0] + pick(-0.5, 0.5), from[1] - pick(0.2, 0.5), 7, 0.05), 0.006, glow, 0.4); } sound('thunder');
  for (let i = 0; i < 6; i++) { const a = i * PI / 6 + pick(-0.2, 0.2), reach = 0.75 - i * 0.05; for (const p of [...pieces]) if (hypot(p.mesh.position.x - x, p.mesh.position.y - y) < reach || inside(p.poly, ...seen(p, [x, y]))) split(p, x + pick(-0.03, 0.03), y + pick(-0.03, 0.03), cos(a), sin(a)); }
  for (const p of [...pieces]) { const d = hypot(p.mesh.position.x - x, p.mesh.position.y - y); if (d < 0.6 && random() < 0.75) split(p, p.mesh.position.x, p.mesh.position.y, y - p.mesh.position.y + pick(-0.15, 0.15), p.mesh.position.x - x + pick(-0.15, 0.15)); }
  for (const p of pieces) { const ox = p.mesh.position.x - x, oy = p.mesh.position.y - y, d = hypot(ox, oy) + 0.05, push = 0.32 * Math.exp(-d * 1.7) / d; p.v.add(new THREE.Vector3(ox * push, oy * push, pick(-0.2, 0.9) * Math.exp(-d * 2))); p.w.add(new THREE.Vector3(pick(-2, 2), pick(-2, 2), pick(-1, 1)).multiplyScalar(Math.exp(-d * 2))); }
}
const bands = new Float32Array(26); let meter = null, bytes, drums = []; const eye = { x: 0, y: 0 };
const MOVE = { // what each piece does every moment. m is the mouse, e grows from 0 to 1 at the start
  'byte-ronin': (p, dt) => { p.v.multiplyScalar(Math.exp(-dt * 1.6)); p.w.multiplyScalar(Math.exp(-dt * 1.1)); },
  bijli: (p, dt, m, e) => { p.v.multiplyScalar(Math.exp(-dt * 1.3)); p.w.multiplyScalar(Math.exp(-dt * 0.7)); if (pieces.length > 1) p.v.y += sin(now * 0.9 + p.seed * 9) * 0.02 * dt * e; },
  orbit: (p, dt, m, e) => {
    const q = p.mesh.position; if (!p.free) { p.free = true; p.v.set(pick(-0.06, 0.06), pick(-0.03, 0.09), pick(-0.12, 0.12)); p.w.set(pick(-0.35, 0.35), pick(-0.35, 0.35), pick(-0.15, 0.15)); }
    const dx = q.x - m.x, dy = q.y - m.y, d = hypot(dx, dy) + 0.05; if (d < 0.6) { const f = (0.6 - d) * 2.4 * dt * e; p.v.x += dx / d * f; p.v.y += dy / d * f; p.v.z -= f * 0.5; p.w.x -= dy * f * 4; p.w.y += dx * f * 4; }
    for (const [k, edge] of [['x', A * 0.95], ['y', 0.9]]) if (abs(q[k]) > edge) p.v[k] -= Math.sign(q[k]) * 0.4 * dt; p.v.z -= (q.z + 0.35) * 0.12 * dt; p.v.multiplyScalar(Math.exp(-dt * 0.12));
  },
  toofan: (p, dt, m, e) => {
    const h = (p.seed * 2 - 1) * 1.02, wide = 0.1 + (h + 1.02) * 0.4 + 0.1 * sin(p.seed * 50); p.angle = (p.angle ?? p.seed * 40) + dt * e * 2.2 / (0.3 + wide); eye.x += (m.x - eye.x) * dt * 0.02; eye.y += (m.y - eye.y) * dt * 0.02; // the storm follows the hand, heavily
    const lean = (h + 1) * 0.5, to = new THREE.Vector3(eye.x + 0.1 * sin(now * 1.7 + h * 2) * lean + cos(p.angle) * wide, h + 0.06 * sin(now * 2 + p.seed * 30), -0.55 + sin(p.angle) * wide * 0.8);
    p.mesh.position.lerp(to, min(1, dt * 3.2 * e * smooth(now * 0.45 - p.seed * 0.7))); p.w.lerp(new THREE.Vector3(3 * p.seed, 4 * (1 - p.seed), 2 * p.seed - 1), min(1, dt * e));
  },
  raag: (p, dt, m, e) => {
    const col = min(25, Math.floor((p.home.x / A + 1) * 13)), high = (p.home.y + 1) / 2; let push = max(0, bands[col] * 1.25 - high * 0.9) * 0.9; for (const [x, y, at] of drums) { const d = hypot(p.home.x - x, p.home.y - y), age = now - at; push += 0.5 * Math.exp(-((d - age * 1.5) ** 2) * 40) * Math.exp(-age * 1.6); }
    p.level = (p.level ?? 0) + (push - (p.level ?? 0)) * min(1, dt * (push > (p.level ?? 0) ? 28 : 9)); p.mesh.position.z = p.level * e; p.mesh.rotation.x = -p.level * 0.9 * e; p.rim.material.opacity = min(1, p.level * 3) * e;
  },
};

// ---------- Sound, made here ----------
let ctx; const audio = () => (ctx ??= new AudioContext());
function sound(kind) {
  if (!loud) return; const c = audio(), n = { blade: 0.5, thunder: 2.2, start: 1.1, drum: 0.35 }[kind], buffer = c.createBuffer(1, Math.round(c.sampleRate * n), c.sampleRate), d = buffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime, [a, b, q, v] = { blade: [900, 7500, 4, 0.35], thunder: [1400, 60, 0.6, 0.55], start: [120, 1600, 2, 0.25], drum: [240, 60, 1, 0.5] }[kind];
  s.buffer = buffer; f.type = kind === 'thunder' || kind === 'drum' ? 'lowpass' : 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + n * 0.7); g.gain.value = v; s.connect(f).connect(g).connect(c.destination); s.start();
}
if (kit === 'raag' && stream.getAudioTracks().length) { const c = audio(); meter = c.createAnalyser(); meter.fftSize = 1024; meter.smoothingTimeConstant = 0.55; bytes = new Uint8Array(512); c.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(meter); }

// ---------- The person's hand ----------
let now = 0, until = 13, closing = 0, down = null, lastHit = [9, 9], first = false; const m = { x: 0, y: 0 }, world = (e) => [(e.clientX / innerWidth * 2 - 1) * A, 1 - e.clientY / innerHeight * 2], uv = (e) => [e.clientX / innerWidth, 1 - e.clientY / innerHeight];
const more = () => { until = min(40, max(until, now + 8)); };
addEventListener('pointermove', (e) => {
  [m.x, m.y] = world(e); u.mouse.value.set(...uv(e)); if (closing) return; more();
  if (down && kit === 'byte-ronin' && hypot(m.x - down[0], m.y - down[1]) > 0.7) { slash(down, [m.x, m.y]); down = [m.x, m.y]; }
  if (canvas && !closing) dab(...uv(e), 0.24);
  if (kit === 'water' && hypot(m.x - lastHit[0], m.y - lastHit[1]) > 0.13) { lastHit = [m.x, m.y]; hit(...uv(e)); }
});
addEventListener('pointerdown', (e) => {
  if (e.button) return finish(); if (closing) return; more(); down = world(e); if (kit === 'dev') u.held.value = 1;
  if (kit === 'bijli') strike(...down); if (kit === 'angaar') { hit(...uv(e)); sound('start'); } if (kit === 'water') hit(...uv(e)); if (kit === 'raag') { drums = [...drums.slice(-7), [...down, now]]; sound('drum'); }
});
addEventListener('pointerup', (e) => { if (down && kit === 'byte-ronin') slash(down, world(e)); down = null; if (kit === 'dev') u.held.value = 0; });
addEventListener('contextmenu', (e) => e.preventDefault());
function finish() { if (closing) return; closing = now; $('hint').style.opacity = 0; for (const p of pieces) { p.from = p.mesh.position.clone(); p.fromTurn = p.mesh.quaternion.clone(); p.fromRim = p.rim.material.opacity; } }
api.onPowerStop(finish);

// ---------- Go ----------
if (PAINT[kit]) {
  if (kit === 'dev') { const c = new OffscreenCanvas(256, 512), g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '700 44px Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; [...'01{}[]()<>;=+*/&|!?#$%@abcdefxyz_"ifforletvarअआइकखगचतनमరకతమసλπΣ∞≠→'].slice(0, 64).forEach((s, i) => g.fillText(s, (i % 8) * 32 + 16, Math.floor(i / 8) * 64 + 34)); u.glyphs.value = raw(new THREE.CanvasTexture(c)); }
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2), shade(PAINT[kit])));
} else { scene.add(sky); for (const p of grid(...SHARDS[kit], A)) addPiece(p); }
const HOME = 1.2, still0 = new THREE.Quaternion(); let last = performance.now(), shown = -1;
function begin() { // the hero makes the first move
  first = true; sound('start');
  if (kit === 'byte-ronin') { setTimeout(() => !closing && slash([-A * 0.95, -0.55], [A * 0.95, 0.5]), 700); setTimeout(() => !closing && slash([-A * 0.35, 0.98], [A * 0.3, -0.98]), 1500); }
  if (kit === 'bijli') setTimeout(() => !closing && strike(pick(-0.3, 0.3), pick(-0.1, 0.2)), 700);
  if (kit === 'angaar') { hit(0.3, 0.4); setTimeout(() => !closing && hit(0.72, 0.62), 900); } if (kit === 'water') { hit(0.5, 0.5); setTimeout(() => !closing && hit(0.3, 0.65), 700); }
}
function frame(ms) {
  const took = ms - last, dt = min(0.05, took / 1000); last = ms;
  slow = took > 28 ? slow + 1 : max(0, slow - 0.5); if (slow > 12 && sharp > 0.45) { slow = 0; sharp *= 0.75; renderer.setPixelRatio(sharp); } // a weak graphics card gets a softer picture instead of a jerky one
  now += dt; u.t.value = now; if (!first) begin(); if (!closing && now > until) finish();
  const e = smooth(now / (calm ? 2.5 : 1.2)), k = closing ? smooth((now - closing) / HOME) : 0; u.amt.value = e * (1 - k);
  if (canvas && now < 2.5) dab(0.5 + 0.17 * sin(now * 4), 0.5 + 0.12 * cos(now * 5), 0.1 + now * 0.1);
  if (meter) { meter.getByteFrequencyData(bytes); let any = 0; for (let i = 0; i < 26; i++) { const at = Math.floor(1.5 * 1.19 ** i), to = max(at + 1, Math.floor(1.5 * 1.19 ** (i + 1))); let s = 0; for (let j = at; j < to; j++) s += bytes[min(511, j)]; bands[i] = (s / (to - at) / 255) ** 1.6; any += bands[i]; } if (any < 0.3) bands.forEach((_, i) => { bands[i] = 0.25 + 0.22 * sin(now * 3 + i * 0.5); }); }
  if (kit === 'samay' && past.length) { // first it rewinds by itself, then the mouse holds the time
    const lead = 1 - smooth((now - 0.6) / 4), hand = (m.x / A + 1) / 2, where = now < 5 ? lead : u.held.go = (u.held.go ?? 0) + (hand - (u.held.go ?? 0)) * min(1, dt * 6); u.held.value = 1 - where; const i = Math.round(where * (past.length - 1)); if (i !== shown) { shown = i; pastMap.image = past[i]; pastMap.needsUpdate = true; }
  }
  for (const p of pieces) {
    if (closing) { p.mesh.position.lerpVectors(p.from, p.home, k); p.mesh.quaternion.slerpQuaternions(p.fromTurn, still0, k); p.rim.material.opacity = p.fromRim * (1 - k); continue; }
    MOVE[kit](p, dt, m, e); if (kit === 'raag') continue;
    p.mesh.position.addScaledVector(p.v, dt); p.mesh.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.w.x * dt, p.w.y * dt, p.w.z * dt))); p.rim.material.opacity = min(0.9, p.mesh.position.distanceTo(p.home) * 6);
  }
  for (const f of [...flashes]) { f.left -= dt; f.m.material.opacity = max(0, f.left / f.life) * (calm ? 0.5 : 1); if (f.left <= 0) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); flashes.splice(flashes.indexOf(f), 1); } }
  renderer.render(scene, camera);
  if (closing && now - closing > HOME + 0.1) { stream.getTracks().forEach((t) => t.stop()); past.length = 0; ctx?.close(); api.powerEnd(); return; }
  requestAnimationFrame(frame);
}
$('hint').textContent = `${POWERS[kit].hint}  ·  Esc to stop`; setTimeout(() => { $('hint').style.opacity = 0; }, 7000);
renderer.render(scene, camera); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
await api.powerReady(); last = performance.now(); requestAnimationFrame(frame);

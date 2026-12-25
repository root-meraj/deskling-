import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleColors, checkFile, fitWithin } from '../renderer/photo.js';

const W = 240, H = 292, oval = { cx: 120, cy: 123, rx: 60, ry: 78 };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const near = (got, want, tolerance = 14) => {
  const worst = Math.max(...rgb(got).map((c, i) => Math.abs(c - rgb(want)[i])));
  assert.ok(worst <= tolerance, `${got} should be close to ${want}`);
};

/** A flat drawing of a head with grain, a glare spot, a shaded edge, eyes and brows. */
function face({ skin, hair, shirt = '#3a7bd5', wall = '#b9c4c9', brow = hair, long = false, beard = null, glasses = false }) {
  const data = new Uint8ClampedArray(W * H * 4);
  let seed = 7;
  const grain = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 10;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x - oval.cx) / oval.rx, v = (y - oval.cy) / oval.ry, au = Math.abs(u);
    let c = wall, k = 1;
    if (hair && Math.hypot(u / 1.3, (v + 0.15) / 1.25) < 1 && v < 0.1) c = hair;
    if (long && au > 0.9 && au < 1.5 && v > -0.2 && v < 1.6) c = hair;
    if (au < 0.45 && v > 0.8) c = skin;
    if (v > 1.45 && au < 1.8 && !(au < 0.3 && v < 1.75)) c = shirt;
    if (Math.hypot(u, v) < 1 || (!hair && Math.hypot(u, v / 1.38) < 1 && v < 0)) {
      c = skin;
      if (u > 0.55) k = 0.6;
      if (Math.hypot(u + 0.35, v - 0.15) < 0.12) { c = '#ffffff'; }
      if (beard && v > 0.45) c = beard;
      if (au > 0.2 && au < 0.6 && v > -0.35 && v < -0.25) c = brow;
      if (Math.hypot(au - 0.4, v + 0.08) < 0.1) c = '#201a18';
      if (glasses && Math.abs(Math.hypot(au - 0.4, v + 0.08) - 0.2) < 0.04) c = '#101010';
    }
    data.set([...rgb(c).map((n) => n * k + grain()), 255], (y * W + x) * 4);
  }
  return { data, width: W, height: H };
}

const TONES = { veryLight: '#fbe3d6', light: '#efc6a8', medium: '#c98f63', tan: '#a86f45', dark: '#6b4128', veryDark: '#38231a' };

for (const [name, skin] of Object.entries(TONES)) {
  test(`reads ${name} skin as it is, with black hair`, () => {
    const got = sampleColors(face({ skin, hair: '#14100f' }), oval);
    near(got.skin, skin); near(got.hair, '#14100f'); near(got.shirt, '#3a7bd5');
    assert.equal(got.hairStyle, 'short');
  });
  test(`${name} skin on a bald head gives the bald style and eyebrow colour`, () => {
    const got = sampleColors(face({ skin, hair: null, brow: '#17110f' }), oval);
    near(got.skin, skin); near(got.hair, '#17110f');
    assert.equal(got.hairStyle, 'bald');
  });
}

test('tells light hair from light skin', () => {
  const got = sampleColors(face({ skin: '#f6d7c3', hair: '#dcbc7c' }), oval);
  near(got.skin, '#f6d7c3'); near(got.hair, '#dcbc7c'); assert.equal(got.hairStyle, 'short');
});

test('grey, dyed and covered hair keep their own colour', () => {
  for (const hair of ['#b9b7b4', '#f2f0ec', '#d63a8f', '#1f8a70'])
    for (const skin of [TONES.light, TONES.dark]) near(sampleColors(face({ skin, hair, wall: '#4d5a66' }), oval).hair, hair);
});

test('long hair beside the face is a guess, and does not become the shirt', () => {
  const got = sampleColors(face({ skin: TONES.tan, hair: '#2a1a14', long: true, shirt: '#e8c547' }), oval);
  assert.equal(got.hairStyle, 'long'); near(got.shirt, '#e8c547');
});

test('beard and glasses do not shift skin colour', () => {
  for (const skin of [TONES.veryLight, TONES.veryDark])
    near(sampleColors(face({ skin, hair: '#14100f', beard: '#14100f', glasses: true }), oval).skin, skin);
});

test('awkward walls: black hair on black, white shirt on white, bald on white', () => {
  const dark = sampleColors(face({ skin: TONES.dark, hair: '#121010', wall: '#0e0e10' }), oval);
  near(dark.hair, '#121010'); assert.equal(dark.hairStyle, 'short');
  const white = sampleColors(face({ skin: TONES.light, hair: '#5a3825', wall: '#ffffff', shirt: '#ffffff' }), oval);
  near(white.shirt, '#ffffff'); near(white.hair, '#5a3825');
  assert.equal(sampleColors(face({ skin: TONES.medium, hair: null, brow: '#2a1a14', wall: '#ffffff' }), oval).hairStyle, 'bald');
});

test('brown hair on deep skin is not mistaken for a bald head, in even, warm or dim light', () => {
  for (const light of [[1, 1, 1], [1.08, 0.96, 0.78], [0.5, 0.5, 0.5]]) {
    const image = face({ skin: TONES.veryDark, hair: '#4a2d1e' });
    image.data.forEach((c, i) => { if (i % 4 < 3) image.data[i] = c * light[i % 4]; });
    assert.equal(sampleColors(image, oval).hairStyle, 'short');
  }
});

test('grey hair in front of a grey wall stays grey on every skin tone', () => {
  for (const skin of Object.values(TONES)) near(sampleColors(face({ skin, hair: '#b9b7b4', wall: '#b9c4c9' }), oval).hair, '#b9b7b4', 20);
});

test('missing picture areas are reported, not invented', () => {
  const blank = { data: new Uint8ClampedArray(W * H * 4), width: W, height: H };
  assert.equal(sampleColors(blank, oval), null);
  const cropped = face({ skin: TONES.tan, hair: '#14100f' });
  cropped.data.fill(0, Math.round(oval.cy + 1.4 * oval.ry) * W * 4);
  assert.equal(sampleColors(cropped, oval).shirt, null);
});

test('file checks and downscaling', () => {
  assert.equal(checkFile({ type: 'image/jpeg', size: 1000 }), '');
  for (const bad of [{ type: 'image/svg+xml', size: 9 }, { type: '', size: 9 }, { type: 'image/png', size: 0 }, { type: 'image/png', size: 1e9 }])
    assert.match(checkFile(bad), /Please/);
  assert.deepEqual(fitWithin(6000, 3000, 1500), { width: 1500, height: 750 });
  assert.deepEqual(fitWithin(300, 200, 1500), { width: 300, height: 200 });
});

test('the cartoon face has a fixed size, keeps the skin tone and accepts an oval partly outside the photo', async () => {
  const { cartoonFace, FACE } = await import('../renderer/photo.js');
  for (const skin of [[245, 208, 184], [150, 98, 62], [62, 38, 28]]) {
    const width = 60, height = 80, data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) data.set([...skin, 255], i * 4);
    const text = cartoonFace({ data, width, height }, { cx: 10, cy: 40, rx: 30, ry: 40 });
    assert.equal(text.length, FACE.w * FACE.h * 4);
    const px = Buffer.from(text, 'base64'), mid = (80 * FACE.w + 64) * 3;
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(px[mid + k] - skin[k]) < 16, `${skin} became ${[...px.subarray(mid, mid + 3)]}`);
  }
});

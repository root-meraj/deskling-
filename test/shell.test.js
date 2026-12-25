import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createBody } from '../src/body.js';
import { cleanCharacter, cleanSettings, loadConfig, saveConfig } from '../src/config.js';
import { PRESETS } from '../renderer/presets.js';

const area = { x: 0, y: 0, width: 1000, height: 800 }, size = { width: 300, height: 400 };
const run = (b, n, cursor, grip) => { const out = []; for (let i = 0; i < n; i++) out.push(...b.step(0.016, area, i * 16, cursor, grip)); return out; };

test('falls to the floor and lands once', () => {
  const b = createBody({ ...size, x: 100, y: 0 }); b.drop();
  assert.deepEqual(run(b, 200), ['landed']); assert.equal(b.y, 400); assert.equal(b.moving, false);
});
test('walking stops at the screen edge', () => {
  const b = createBody({ ...size, x: 650, y: 400 }); b.walk(1);
  assert.deepEqual(run(b, 200), ['edge']); assert.equal(b.x, 700); assert.equal(b.moving, false);
});
test('shaking is noticed, a plain drag is not', () => {
  const b = createBody({ ...size, x: 100, y: 100 }), grip = { x: 0, y: 0 }; b.grab();
  const shake = []; for (let i = 0; i < 20; i++) shake.push(...b.step(0.016, area, i * 60, { x: i % 2 ? 300 : 100, y: 100 }, grip));
  assert.ok(shake.includes('shaken'));
  const c = createBody({ ...size, x: 100, y: 100 }); c.grab();
  const plain = []; for (let i = 0; i < 20; i++) plain.push(...c.step(0.016, area, i * 60, { x: 100 + i * 20, y: 100 }, grip));
  assert.deepEqual(plain, []);
});
test('a character released exactly on the floor settles', () => {
  const b = createBody({ ...size, x: 100, y: 400 }); b.grab(); b.step(0.016, area, 0, { x: 100, y: 400 }, { x: 0, y: 0 }); b.release();
  run(b, 100); assert.equal(b.moving, false);
});
test('bad characters are rejected or repaired', () => {
  assert.equal(cleanCharacter({ species: 'virus' }), null); assert.equal(cleanCharacter(null), null);
  const c = cleanCharacter({ species: 'human', name: 'x'.repeat(99), colors: { body: 'url(evil)' }, human: { hairStyle: '../..', beard: 'yes' } });
  assert.equal(c.name.length, 24); assert.match(c.colors.body, /^#[0-9a-f]{6}$/); assert.equal(c.human.hairStyle, 'short'); assert.equal(c.human.beard, false);
});
test('people, their faces and the size setting are checked', () => {
  const face = 'A'.repeat(81920), c = cleanCharacter({ species: 'person', person: { kit: '../../secret' }, face });
  assert.deepEqual(c.person, { kit: 'dev' }); assert.equal(c.face, face);
  for (const p of PRESETS.filter((x) => x.species === 'person')) { assert.equal(cleanCharacter(p).person.kit, p.person.kit); assert.ok(fs.existsSync(new URL(`../assets/people/${p.person.kit}.glb`, import.meta.url))); }
  assert.deepEqual([9, -1, 'x', 1.3].map((size) => cleanSettings({ size }).size), [1.8, 0.6, 1, 1.3]);
});

test('resizing keeps the feet in place', () => {
  const b = createBody({ width: 360, height: 480, x: 100, y: 320 }); b.resize(540, 720, area);
  assert.deepEqual([b.x + 270, b.y + 720], [100 + 180, 320 + 480]);
  b.resize(900, 720, area); assert.equal(b.x, 0); // and never leaves the screen
});

test('the inline import map matches the hash each page allows', () => {
  for (const page of ['pet', 'studio', 'power']) {
    const html = fs.readFileSync(new URL(`../renderer/${page}.html`, import.meta.url), 'utf8'), map = html.match(/<script type="importmap">(.*?)<\/script>/s)[1];
    assert.ok(html.includes(`'sha256-${createHash('sha256').update(map).digest('base64')}'`), page);
  }
});

test('heroes and own faces are checked', () => {
  const face = 'A'.repeat(81920), hero = cleanCharacter({ species: 'hero', hero: { kit: 'nope' }, face });
  assert.deepEqual(hero.hero, { kit: 'storm', helmet: true }); assert.equal(hero.face, face);
  for (const bad of ['A'.repeat(10), 'A'.repeat(81919) + '<', 5]) assert.equal(cleanCharacter({ species: 'hero', face: bad }).face, undefined);
  assert.equal(cleanCharacter({ species: 'cat', face }).face, undefined);
});
test('a damaged config is backed up and does not stop the app', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskling-')), file = path.join(dir, 'config.json'), presets = [{ id: 'a' }];
  try {
    fs.writeFileSync(file, '{broken'); assert.equal(loadConfig(file, presets).current, 'a'); assert.ok(fs.existsSync(`${file}.broken`));
    saveConfig(file, { saved: [{ id: 'b', species: 'cat' }], current: 'b', settings: { voice: false } });
    const c = loadConfig(file, presets); assert.equal(c.current, 'b'); assert.equal(c.settings.voice, false);
    fs.writeFileSync(file, 'null'); assert.equal(loadConfig(file, presets).current, 'a');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.equal(cleanSettings(null).voice, true);
});

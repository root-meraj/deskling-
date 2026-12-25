import test from 'node:test';
import assert from 'node:assert/strict';
import { area, cut, grid, inside, touches } from '../renderer/pieces.js';
import { createBeat, danceRate, STEP } from '../renderer/beat.js';
import { POWERS, powerOf, VOICES, voiceOf } from '../renderer/powers.js';
import { PRESETS } from '../renderer/presets.js';

test('cutting the screen loses nothing', () => {
  let pieces = grid(3, 2, 1.6); const whole = pieces.reduce((n, p) => n + area(p), 0); assert.ok(Math.abs(whole - 6.4) < 1e-9);
  for (let i = 0; i < 12; i++) pieces = pieces.flatMap((p) => cut(p, Math.sin(i * 7) * 1.5, Math.cos(i * 5), Math.sin(i), Math.cos(i)));
  assert.ok(pieces.length > 40); assert.ok(Math.abs(pieces.reduce((n, p) => n + area(p), 0) - 6.4) < 1e-9);
  const [square] = grid(1, 1, 1); assert.equal(cut(square, 5, 5, 1, 0).length, 1); assert.equal(cut(square, 0, 0, 1, 0.3).length, 2);
  assert.ok(inside(square, 0.9, -0.9)); assert.ok(!inside(square, 1.1, 0)); assert.ok(touches(square, [-3, 0], [3, 0.1])); assert.ok(!touches(square, [-3, 2], [3, 2]));
});

test('the beat of music is found, and the dance lands on it', () => {
  for (const bpm of [84, 100, 120, 128, 150]) {
    const beat = createBeat(), period = 60 / bpm; let found, danced = 0, off = [];
    for (let i = 0; i < 900; i++) {
      const t = i * STEP, since = t % period, half = (t + period / 2) % period;
      found = beat.push(0.2 + 0.6 * Math.exp(-since * 14) + 0.2 * Math.exp(-half * 30) + 0.05 * Math.sin(i * 12.9898) ** 2);
      danced += STEP * (found ? danceRate(found, danced) : 1);
      if (i > 600) { const late = danced / 0.5 - t / period; off.push(Math.abs(late - Math.round(late))); }
    }
    assert.ok(Math.abs(found.period - period) < 0.012, `${bpm}: ${found.period}`);
    const late = off.sort((a, b) => a - b)[Math.floor(off.length * 0.9)]; assert.ok(late < 0.16, `${bpm}: the dance is ${late} beats off`);
  }
  const silence = createBeat(); let none; for (let i = 0; i < 400; i++) none = silence.push(0); assert.equal(none, null);
});

test('every hero has its own voice and its own power', () => {
  const people = PRESETS.filter((c) => c.species === 'person'), sound = (v) => JSON.stringify([v.speaker, v.tune, v.tempo, v.room]);
  assert.equal(new Set(people.map((c) => sound(voiceOf(c)))).size, people.length);
  const open = people.filter((c) => c.person.kit !== 'me'); assert.equal(new Set(open.map((c) => powerOf(c))).size, open.length);
  for (const c of open) { assert.ok(VOICES[c.person.kit], c.id); assert.ok(POWERS[c.person.kit].line, c.id); }
  assert.deepEqual(voiceOf({ id: 'c-1', species: 'cat' }), voiceOf({ id: 'c-1', species: 'cat' })); assert.equal(powerOf({ species: 'cat' }), 'water'); assert.equal(powerOf(null), 'water');
  assert.ok(POWERS[powerOf({ species: 'person', person: { kit: 'me' } }, () => 0.999)]);
});

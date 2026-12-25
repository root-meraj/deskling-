import test from 'node:test';
import assert from 'node:assert/strict';
import { createWatcher, difference, isHeart, pace, readFace, readHand, swings } from '../renderer/camera.js';
import { asksToBeSeen, cameraLine, CAMERA_LINES } from '../renderer/camera-lines.js';

// Made-up MediaPipe results. x, y: eye position in the picture (0..1). h: forehead to chin.
function face({ x = 0.5, y = 0.4, h = 0.3, cm = 60, yaw = 0, smile = 0, blink = 0, jaw = 0 } = {}) {
  const points = Array.from({ length: 478 }, () => ({ x, y })), a = yaw * Math.PI / 180;
  points[33] = { x: x - 0.05, y }; points[263] = { x: x + 0.05, y }; points[10] = { x, y: y - h * 0.4 }; points[152] = { x, y: y + h * 0.6 };
  const z = cm * Math.tan(22.5 * Math.PI / 180) / Math.tan(31.5 * Math.PI / 180), matrix = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, -z, 1];
  const shapes = Object.entries({ mouthSmileLeft: smile, mouthSmileRight: smile, eyeBlinkLeft: blink, eyeBlinkRight: blink, jawOpen: jaw }).map(([categoryName, score]) => ({ categoryName, score }));
  return readFace(points, shapes, matrix);
}
function hand(sign = 'None', { x = 0.3, y = 0.5, size = 0.2, thumb, index } = {}) {
  const points = Array.from({ length: 21 }, () => ({ x, y })); points[0] = { x, y: y + size }; points[12] = { x, y: y - size };
  if (thumb) points[4] = thumb; if (index) points[8] = index;
  return readHand(points, { categoryName: sign, score: 0.9 }, 1);
}
function run(limits) {
  const events = [], states = [], w = createWatcher({ limits, onEvent: (e) => events.push(e), onState: (s) => states.push(s) }); let now = 0;
  return {
    events, states, types: () => events.map((e) => e.type),
    go(ms, seen, step = 200) { for (const end = now + ms; now < end; now += step) w.push(typeof seen === 'function' ? seen(now) : seen, now); return this; },
  };
}
const me = { faces: [face()] }, nobody = {};

test('reads place, distance and turn from landmarks', () => {
  const f = face({ x: 0.25, y: 0.25, cm: 70, yaw: 40 });
  assert.ok(Math.abs(f.x - 0.5) < 1e-9 && Math.abs(f.y - 0.5) < 1e-9); // left in the picture is right on the screen
  assert.ok(Math.abs(f.distance - 70) < 0.01 && Math.abs(f.yaw - 40) < 0.01 && Math.abs(f.pitch) < 0.01);
  assert.equal(readHand(Array(21).fill({ x: 0, y: 0 }), { categoryName: 'Victory', score: 0.3 }).sign, 'None');
});

test('arrives once, leaves, returns, and forgives a lost second', () => {
  const r = run().go(3000, me).go(2000, nobody).go(3000, me); assert.deepEqual(r.types(), ['arrived']);
  r.go(11000, nobody).go(3000, me); assert.deepEqual(r.types(), ['arrived', 'left', 'returned']);
  assert.ok(r.events[2].away >= 11000); assert.equal(r.states.find((s) => s.people === 0).distance, null);
  assert.deepEqual(run().go(300, me).go(5000, nobody).types(), []); // a flicker is not a person
});

test('smile and yawn need time, and do not repeat', () => {
  const smiling = { faces: [face({ smile: 0.8 })] }, open = { faces: [face({ jaw: 0.8 })] };
  assert.deepEqual(run().go(1000, me).go(400, smiling).go(1000, me).types(), ['arrived']);
  assert.deepEqual(run().go(1000, me).go(3000, smiling).go(1000, me).go(3000, smiling).types(), ['arrived', 'smile']);
  assert.deepEqual(run().go(1000, me).go(2000, open).types(), ['arrived', 'yawn']);
  const chat = run().go(8000, (t) => ({ faces: [face({ jaw: t % 400 ? 0.7 : 0.05 })] })); assert.deepEqual(chat.types(), ['arrived']); assert.equal(chat.states.at(-1).talking, true);
});

test('state: a blink is not sleep, turning away takes a second', () => {
  const r = run().go(1000, me).go(200, { faces: [face({ blink: 0.9 })] }); assert.equal(r.states.at(-1).eyesClosed, false);
  r.go(800, { faces: [face({ blink: 0.9, yaw: 50 })] }); assert.equal(r.states.at(-1).eyesClosed, true); assert.equal(r.states.at(-1).lookingAway, false);
  r.go(600, { faces: [face({ yaw: 50 })] }); assert.equal(r.states.at(-1).lookingAway, true); assert.equal(r.states.at(-1).talking, false);
});

test('wave, palm, thumbs up and peace are told apart', () => {
  const wave = (t) => ({ ...me, hands: [hand('Open_Palm', { x: 0.3 + 0.1 * Math.sin(t / 130) })] }), hold = (s) => ({ ...me, hands: [hand(s)] });
  assert.deepEqual(run().go(1000, me).go(2500, wave, 100).types(), ['arrived', 'wave']);
  assert.deepEqual(run().go(1000, me).go(2500, hold('Open_Palm'), 100).types(), ['arrived', 'open_palm']);
  assert.deepEqual(run().go(1000, me).go(2500, hold('Thumb_Up'), 100).types(), ['arrived', 'thumbs_up']);
  assert.deepEqual(run().go(1000, me).go(2500, hold('Victory'), 100).types(), ['arrived', 'peace']);
  assert.deepEqual(run().go(1000, me).go(300, hold('Victory'), 100).go(2000, hold('None'), 100).types(), ['arrived']);
  assert.deepEqual(run().go(1000, me).go(2500, (t) => ({ ...me, hands: [hand('None', { x: t / 5000 })] }), 100).types(), ['arrived']); // reaching for a cup
  assert.equal(swings([0, 1, 0, 1], 0.5), 3); assert.equal(swings([0, 0.1, 0, 0.1], 0.5), 0); assert.equal(swings([], 1), 0);
});

test('two hands make a heart, prayer hands do not', () => {
  const pair = (gap) => [0.48, 0.52].map((x) => hand('None', { x, thumb: { x, y: 0.6 }, index: { x, y: 0.6 - gap } }));
  assert.equal(isHeart(pair(0.15)), true); assert.equal(isHeart(pair(0)), false); assert.equal(isHeart(pair(-0.15)), false); assert.equal(isHeart([hand()]), false); assert.equal(isHeart(), false);
  assert.deepEqual(run().go(1000, me).go(1000, { ...me, hands: pair(0.15) }, 100).types(), ['arrived', 'heart']);
});

test('too close, slouching and company', () => {
  assert.deepEqual(run().go(9000, { faces: [face({ cm: 30 })] }).types(), ['arrived', 'too_close']);
  const low = { faces: [face({ y: 0.6 })] }, r = run().go(22000, me).go(30000, low); assert.deepEqual(r.types(), ['arrived', 'slouch']);
  r.go(20 * 60e3, low, 1000); assert.equal(r.types().filter((t) => t === 'slouch').length, 1); // no nagging
  assert.deepEqual(run().go(60000, low).types(), ['arrived']); // sitting low from the start is simply how they sit
  assert.deepEqual(run().go(60000, { faces: [face({ yaw: 60 })] }).types(), ['arrived']);
  const two = run().go(1000, me).go(3000, { faces: [face(), face({ x: 0.8, h: 0.2 })] }); assert.deepEqual(two.types(), ['arrived', 'company']); assert.equal(two.states.at(-1).people, 2);
});

test('asks for a break after sitting long, and a real rest resets it', () => {
  const r = run().go(51 * 60e3, me, 1000); assert.deepEqual(r.types(), ['arrived', 'break']); assert.equal(r.events[1].minutes, 50);
  const rested = run().go(40 * 60e3, me, 1000).go(6 * 60e3, nobody, 1000).go(40 * 60e3, me, 1000); assert.ok(!rested.types().includes('break'));
  const short = run().go(40 * 60e3, me, 1000).go(60e3, nobody, 1000).go(12 * 60e3, me, 1000); assert.ok(short.types().includes('break'));
});

test('works less when nothing happens', () => {
  assert.ok(pace({ people: 1, hands: 1, still: 0 }) < pace({ people: 1, hands: 0, still: 0 }));
  assert.ok(pace({ people: 1, hands: 0, still: 9e3 }) < pace({ people: 0, hands: 0, still: 9e3 }));
  const grey = new Uint8ClampedArray(400).fill(100), noisy = grey.map((v, i) => v + i % 9), other = grey.map((v, i) => (i < 40 ? 200 : v));
  assert.equal(difference(grey, noisy), 0); assert.equal(difference(grey, other), 0.1);
});

test('lines: 15 different ones per event and language, one for each event', () => {
  const known = ['arrived', 'returned', 'left', 'smile', 'yawn', 'wave', 'thumbs_up', 'open_palm', 'peace', 'heart', 'too_close', 'slouch', 'break', 'company'];
  assert.deepEqual(Object.keys(CAMERA_LINES).sort(), known.sort());
  for (const [type, langs] of Object.entries(CAMERA_LINES)) for (const lang of ['en', 'hi']) { assert.equal(new Set(langs[lang]).size, 15, `${type} ${lang}`); for (const l of langs[lang]) assert.ok(l.length <= 80, l); }
  assert.notEqual(cameraLine('wave', false, () => 0), cameraLine('wave', false, () => 0)); assert.equal(cameraLine('toString'), '');
});

test('a camera picture is only for someone who asks to be seen', () => {
  for (const t of ['How do I look?', 'what am I holding?', 'look at my shirt', 'can you see me', 'main kaisa lag raha hoon', 'mere haath mein kya hai?', 'मैं कैसी लग रही हूँ']) assert.ok(asksToBeSeen(t), t);
  for (const t of ['what is on my screen?', 'open camera', 'look at this file', 'how to look good', 'don\'t look at me', 'see you later', 'mujhe dekho mat', '', undefined]) assert.ok(!asksToBeSeen(t), String(t));
});

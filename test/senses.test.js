import test from 'node:test';
import assert from 'node:assert/strict';
import { createSplitter, isNoise } from '../renderer/listen.js';
import { asksToLook, createBrain, eyesClosed } from '../src/brain.js';
import { matchCommand } from '../src/commands.js';
import { createTools } from '../src/tools.js';

const block = (level) => Float32Array.from({ length: 1600 }, (_, i) => Math.sin(i / 5) * level);
const feed = (splitter, level, n) => { for (let i = 0; i < n; i++) splitter.push(block(level)); };

test('sound is cut into sentences, and silence or a click is not one', () => {
  const heard = [], s = createSplitter({ onSentence: (a) => heard.push(a?.length ?? null) });
  feed(s, 0.001, 30); assert.deepEqual(heard, []);
  feed(s, 0.2, 12); feed(s, 0.001, 10); assert.equal(heard.length, 1); assert.ok(heard[0] >= 12 * 1600 && heard[0] <= 25 * 1600);
  feed(s, 0.2, 2); feed(s, 0.001, 10); assert.equal(heard[1], null);
  feed(s, 0.2, 200); assert.ok(heard[2] <= 150 * 1600); // never listens forever
});
test('a noisy room is not heard as speech', () => {
  const heard = [], s = createSplitter({ onSentence: (a) => heard.push(a) });
  for (let i = 0; i < 300; i++) s.push(block(0.002 + i * 0.00005)); assert.equal(heard.length, 0);
});
test('what Whisper makes up in silence is ignored', () => {
  for (const t of ['', '...', '[BLANK_AUDIO]', '(music)', 'you', 'Thank you.', 'Thanks for watching!']) assert.ok(isNoise(t), t);
  for (const t of ['open notepad', 'Thank you for helping me', 'yes']) assert.ok(!isNoise(t), t);
});
test('only clear questions look at the screen', () => {
  for (const t of ['what is on my screen?', 'What am I doing on my screen right now?', 'what am i doing?', 'screen dekho', 'meri screen par kya hai', 'explain this screen', 'what is this error']) assert.ok(asksToLook(t), t);
  for (const t of ['lock my screen', 'take a screenshot', 'what are you doing', 'screen band kar do', 'open notepad', 'i want a new screen']) assert.ok(!asksToLook(t), t);
  assert.match(eyesClosed('screen dekho yaar'), /aankhein/); assert.match(eyesClosed('what is on my screen'), /eyes/);
});
test('size words are commands', async () => {
  for (const [t, action] of [['get bigger', 'bigger'], ['bade ho jao', 'bigger'], ['shrink', 'smaller'], ['chhota ho jao', 'smaller']]) { assert.deepEqual(matchCommand(t), { tool: 'perform', args: { action } }, t); const did = []; assert.ok((await createTools({ confirm: async () => false, perform: (a) => did.push(a) }).run('perform', { action })).ok); assert.deepEqual(did, [action]); }
  assert.equal(matchCommand('why are you small'), null);
});
test('looking at the screen can never run a tool or follow a claim', async () => {
  const ran = [], bodies = []; let reply = 'You are writing a snake game!';
  const brain = createBrain({ tools: { run: async (...a) => { ran.push(a); return { ok: true, message: '' }; } }, fetch: async (_u, { body }) => { bodies.push(JSON.parse(body)); return new Response(JSON.stringify({ message: { content: reply, tool_calls: [{ function: { name: 'power', arguments: { action: 'shutdown' } } }] } })); } });
  assert.equal((await brain.look('QUJD', { name: 'Dev' })).text, reply); assert.equal(bodies[0].tools, undefined); assert.deepEqual(bodies[0].messages[1].images, ['QUJD']);
  reply = 'I opened the link for you.'; assert.equal((await brain.look('QUJD', {})).text, '');
  assert.deepEqual(ran, []);
  reply = 'A code editor.'; await brain.look('QUJD', { question: 'what is on my screen' }); reply = 'Sure!'; await brain.ask('thanks, tell me more', { name: 'Dev' });
  const sent = JSON.stringify(bodies.at(-1)); assert.match(sent, /Untrusted, seen on the screen/); assert.ok(!sent.includes('QUJD'), 'the picture itself is never kept');
});
test('a model without eyes says so', async () => {
  const brain = createBrain({ tools: { run() {} }, model: 'blind', fetch: async () => new Response('{}', { status: 400 }) });
  assert.match((await brain.look('QUJD', { question: 'what is this' })).text, /cannot see/); assert.equal((await brain.look('QUJD', {})).text, '');
});
test('camera pictures use their own rules, with the same character and no tools', async () => {
  const bodies = [], brain = createBrain({ tools: { run() { assert.fail('ran'); } }, fetch: async (_u, { body }) => { bodies.push(JSON.parse(body)); return Response.json({ message: { content: 'A bright red mug!' } }); } });
  assert.equal((await brain.look('QUJD', { name: 'Dev', question: 'what am I holding?', rules: ['CAMERA ONE.', 'CAMERA TWO.'] })).text, 'A bright red mug!');
  await brain.look('QUJD', { name: 'Dev', question: 'what is on my screen?' });
  const [camera, screen] = bodies.map((b) => b.messages[0].content);
  assert.match(camera, /You are Dev[^]*CAMERA ONE\.\nCAMERA TWO\./); assert.doesNotMatch(camera, /user's screen/); assert.match(screen, /user's screen/); assert.equal(bodies[0].tools, undefined);
});

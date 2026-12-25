import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { matchCommand } from '../src/commands.js';
import { textOf } from '../src/hands.js';
import { fromTable, pieces, readCsv, understand } from '../src/visual.js';

const DOC = 'The club began in 2019 with 40 members. A year later it had 95 members.\n\nMembers pay 12 dollars. The money buys paint and brushes for the children.';
const plan = (more) => JSON.stringify({ title: 'Art club', gist: 'A club that grew.', parts: [{ name: 'Growth', icon: '🌱 grow', line: 'It grew to 95 members.', points: ['It began with 40 members', 'It had 900 members'] }], numbers: [{ label: 'Fee', value: '12 dollars' }, { label: 'Fee', value: '77 dollars' }], dates: [{ when: '2020', what: 'More people' }, { when: '2019', what: 'The club began' }], ...more });

test('numbers that are not in the document never reach the picture, and quotes come from it', async () => {
  const v = await understand(DOC, { complete: async () => plan() });
  assert.deepEqual(v.parts, [{ name: 'Growth', icon: '🌱', line: 'It grew to 95 members.', points: [{ text: 'It began with 40 members', source: 'The club began in 2019 with 40 members.' }] }]);
  assert.deepEqual(v.facts, [{ label: 'Fee', value: '12 dollars' }]);
  assert.deepEqual(v.steps, [{ when: '2019', what: 'The club began' }]);
});

test('a cut-off answer is asked for again, no answer gives no picture, and a failing model is reported', async () => {
  let n = 0;
  assert.equal((await understand(DOC, { complete: async () => (n++ ? plan() : '{"title": "Ar') })).title, 'Art club');
  assert.equal(await understand(DOC, { complete: async () => 'no' }), null);
  assert.equal(await understand('', { complete: async () => plan() }), null);
  await assert.rejects(understand(DOC, { complete: async () => { throw new TypeError('fetch failed'); } }), /fetch failed/);
});

test('long texts are cut into a few pieces from beginning to end', () => {
  const text = Array.from({ length: 900 }, (_, i) => `Sentence number ${i} is here.`).join(' '), { list, whole } = pieces(text, 1000, 6);
  assert.equal(list.length, 6); assert.equal(whole, false);
  assert.match(list[0], /^Sentence number 0 /); assert.match(list[5], /number 899 is here\.$/);
  assert.deepEqual(pieces('short', 1000), { list: ['short'], whole: true });
  assert.ok(pieces('x'.repeat(5000), 1000).list.every((p) => p.length === 1000));
});

test('tables are counted exactly without the model', async () => {
  assert.deepEqual(readCsv('a,b\n"x, ""y""",2\r\n'), [['a', 'b'], ['x, "y"', '2']]);
  const v = await understand('Roll no,City,Sales\n1,Pune,"1,200"\n2,Delhi,800\n3,Goa,-50', { name: 'sales.csv', complete: () => assert.fail('no model needed') });
  assert.deepEqual(v.parts.map((p) => [p.name, p.line, p.points[0].text]), [['Sales', 'The highest is Pune with 1,200, and the lowest is Goa with -50.', 'Total: 1,950']]);
  assert.deepEqual(v.parts[0].bars.map((b) => b.n), [1200, 800, -50]);
  assert.equal(fromTable('a,b\nx,y\nz,w', 't.csv'), null);
});

test('slides of a presentation are read in order', (t) => {
  const file = path.join(os.tmpdir(), `deskling-${process.pid}.pptx`); t.after(() => fs.rmSync(file, { force: true }));
  const entry = (n, xml) => ({ name: `ppt/slides/slide${n}.xml`, data: Buffer.from(xml) }), files = [entry(1, '<a:p><a:r><a:t>First</a:t></a:r></a:p><a:p><a:r><a:t>line two</a:t></a:r></a:p>'), entry(2, '<a:p><a:r><a:t>Second</a:t></a:r></a:p>')], out = [], index = []; let at = 0;
  for (const { name, data } of files) { const h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(name.length, 26); c.writeUInt32LE(0x02014b50); c.writeUInt32LE(data.length, 20); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(at, 42); out.push(h, Buffer.from(name), data); index.push(c, Buffer.from(name)); at += 30 + name.length + data.length; }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(at, 16); fs.writeFileSync(file, Buffer.concat([...out, ...index, end]));
  assert.equal(textOf(file, (x) => x), 'First\n\nline two\n\nSecond');
});

test('ways to ask for it', () => {
  const file = (s) => { const m = matchCommand(s); return m?.tool === 'visualize' ? m.args.file ?? 'THIS' : null; };
  for (const s of ['visualize this document', 'visualise it', 'visualize this document for me', 'is document ko visualize karo', 'visualize my document', 'make a mind map of this document', 'show me a picture of this pdf']) assert.equal(file(s), 'THIS', s);
  assert.equal(file('visualize my resume'), 'resume'); assert.equal(file('visualize report.pdf'), 'report.pdf'); assert.equal(file('notes.docx ko visualize karo'), 'notes.docx');
  for (const s of ['make a picture of a cat', "don't visualize this", 'show me a picture of you']) assert.equal(file(s), null, s);
});

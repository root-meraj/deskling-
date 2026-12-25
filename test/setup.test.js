import test from 'node:test';
import assert from 'node:assert/strict';
import { pull } from '../src/setup.js';

// Answers like Ollama, but cut into pieces of 7 bytes, so lines arrive broken.
const ollama = (...lines) => async () => new Response(new ReadableStream({ start(c) {
  const bytes = new TextEncoder().encode(lines.map((l) => JSON.stringify(l)).join('\n'));
  for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7));
  c.close();
} }));
const part = (digest, completed, total) => ({ status: 'pulling', digest, completed, total });

test('brain download reports rising progress and ends well', async () => {
  const seen = [];
  await pull('m', (p) => seen.push(p), { fetch: ollama({ status: 'pulling manifest' }, part('tiny', 10, 10), part('big', 0, 1e8), part('big', 5e7, 1e8), part('second', 0, 1e8), part('big', 1e8, 1e8), part('second', 1e8, 1e8), { status: 'success' }) });
  assert.deepEqual(seen, [0, 50, 100]);
});
test('brain download never claims success after an error or a cut', async () => {
  await assert.rejects(pull('m', undefined, { fetch: ollama({ error: 'no space left on device' }) }), /no space/);
  await assert.rejects(pull('m', undefined, { fetch: ollama(part('big', 1, 1e8)) }), /cut off/);
  await assert.rejects(pull('m', undefined, { fetch: async () => new Response('', { status: 500 }) }), /500/);
});

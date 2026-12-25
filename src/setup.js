// Downloads a brain through Ollama, for people who never used a terminal. onProgress gets 0 to 100, and never goes back.
export const BRAINS = [['gemma4:e2b-it-qat', 'Smart (4.3 GB, better at languages)'], ['qwen3.5:2b', 'Light (2.7 GB)']];

export async function pull(model, onProgress = () => {}, { host = 'http://127.0.0.1:11434', fetch: request = globalThis.fetch } = {}) {
  const res = await request(`${host}/api/pull`, { method: 'POST', body: JSON.stringify({ model }) });
  if (!res.ok) throw new Error(`Ollama answered ${res.status}`);
  const parts = new Map(), decoder = new TextDecoder();
  let rest = '', shown = -1, done = false;
  const read = (line) => {
    if (!line.trim()) return;
    const { error, status, digest, total, completed = 0 } = JSON.parse(line);
    if (error) throw new Error(error);
    if (status === 'success') done = true;
    if (!digest || !total) return;
    parts.set(digest, [completed, total]);
    let have = 0, all = 0; for (const [c, t] of parts.values()) { have += c; all += t; }
    const now = Math.floor((have / all) * 100);
    if (all > 5e7 && now > shown) onProgress(shown = now); // the first parts are tiny and would show 100% at once
  };
  for await (const chunk of res.body) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
    rest = lines.pop(); lines.forEach(read);
  }
  read(rest);
  if (!done) throw new Error('the download was cut off');
}

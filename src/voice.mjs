// Text to speech on this computer, in its own process, so its memory is freed when nobody is talking.
// Two kinds of voice: "tiny" (Indic Tiny TTS, CC-BY-4.0, one small model per Indian language and Indian English)
// and "super" (Supertonic 3, OpenRAIL-M, one model for the other languages). Which language uses which is in speech.js.
// Every file is downloaded once from a fixed address and used only if its SHA-256 is right. After that no internet is used.
import ort from 'onnxruntime-node'; // must load before sherpa: both bring an onnxruntime.dll, and only this order works
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { LANGUAGES, plan } from './speech.js';

const THREADS = 4, IDLE = 120_000, KEEP = 2, STALL = 30_000;
const TINY = { // language: [name, revision, sha256 of config.json, text_encoder.onnx, flow_decoder.onnx]
  en: ['english', 'c2b1dd7607a2198483a7373a4d861e6663cc1c7c', '73cfcb310c4074b35a8315050d366fbc169ecefb85be3bcfae9901b09298e1f9', 'e2e6f4cac08a0b4f8a39e4306df42066930b90fbce27a70453aaa68f91c74873', '5b6a911751f8dfd8e01feb05ae281c4bfde7cb6df2e90ae7870b3685dc582d05'],
  hi: ['hindi', '0ec944736087f6815201c3efc6403e58b24ae091', '7c0710fd9fa97e61c89459616dc3d7168fc051e3ba766497b201ac1a109e077f', '38df505ea822800d91a13bdc4a670f81ee964e9e0fe24a705590859fe7cfd08f', '923a0472ec4d4c05c43bfc8ea512f8f762cf447b9f6ce1f01043144e1f6d1252'],
  te: ['telugu', '135ea08dcf0ecae4c6df164598e9cc1d3091fbc4', 'ef321553a2be00d932d2741ed03c83d7fd01901aebe00b4fe6e43bafdaab67e0', '728d9c2529e00d30de480c598369fad24919f83cd0ac44994a64724bbd3e3839', 'a523c39fe6b5df3a8cc76953fce9572ea6b7d3b8677d9232a4d5968fec75c40d'],
  ta: ['tamil', '17681b67fe591d4594a9d2da2efe116ce49575fd', 'd113ecb455b9936654f48e73553a267048944f9999437316322c834a87be14c8', '913df02b6f584c6725ee74c955d7c55544ae5aab62bf66e3f8eb422612f41b67', '0cd773b1069dae3a79b9925026a9529a2bb2c4277f219ff76d469a7fcab1eabe'],
  kn: ['kannada', '94eeabb26d06168ea4c9a0e5fe0b0cefa7a65bfa', '5176a5db4b2151441b5fbae047245917929f770618d47a8cf0316c10f3a32627', 'e730135421376088175852c081a6288ee70520fa7a162917cca7a5cd5573c668', '0d9d29de65f443c07e3f415537651145ed827c440a81bed8ce6c207570fb522c'],
  ml: ['malayalam', '4a95a196354826c52729065d46da2fa3d4d1dd31', 'ed92c6bab592ca156d18914bc1610aceee42c17eae4a0feb9a3d1cc4aeacc91a', '0effe5e255503c531b4fdc53d7f77ce1e8d03055f5d99e1b8db9d98a335b2c75', 'b8bed09b9c34d9dc8495e05a3b85ca1f8ad1fa0c8828cd8d6c0269a4d4b86ae8'],
  bn: ['bengali', '7e1ca2947179f676e964de3dc9ff484c6948f71a', 'd1fb3a15c2a5d6c10de5111934bfada8c2c3cba18ca64bae7e07d18b200e4ee9', 'd045dfbf357db187f92cb8c231610f0d5e04134f3a5202dfc540e093405f20f6', '1e29b324d5ee35945b22932184f8e44ab4de8bd656e2528749602ac071e505cf'],
  mr: ['marathi', '350f922dbd6b0b6d4f54cbc26e804ce7f24bca6d', '3e1bc9c93e394a35e7277905b5992bfe435700f2895c4fa769a8ca83fd8aa73e', '32d26cf216f744cb23e8899d1aae9250a54fbff6e5a6e1a7a2cac0e6b5cfd8e3', 'a3c746cb8560955d478bef28b059ec25f719cffc72bc6eea014c2f42a356c806'],
  gu: ['gujarati', '95992eb98bdf0c1c173752f26783410747a9e724', '5458b348635d4788db3cd17f18c717dbadba45e7598e27ebd6e150f1dc8276d7', '275820514eace183d8028a8a726cd69c8c3fe2eeec9ba8bbc71cc03162b5bc63', '4bd15fafdc493974198a6cfa9e9797da3b6c7b00ff12536ae8a1283e2aa58f19'],
  pa: ['punjabi', '0a5769ef4ff9ec823cd64ba6b216bd6c8f3c4ca3', '60e8debacfc7cdd7e3f3005a27e189d4e52ab4757700b007cb7d80c8aa33a55a', 'b4ba056dc085d64d159edffcf4c48638786f78d5724e26bccdfe03f5c0504abc', '3138e1ccd3d88dedcfee07633e574261c2735408eff23b7fac5e5c16e055af6a'],
  as: ['assamese', '4cdae62e0adf90d01f64751dd5cb98265613ac94', '18c4e955b679f5d0714e624d6b4b8214ea6e679a2a7704f1dabd5e6c586cc67b', 'b8d19c5176fbb6ddde28914c5c3fafaeef5a390b30677bd779a966a72d8f668d', 'fbf92804c9bd55ce282c2bef6da79a8ba0818e8902d7ad32cad6bf79078a3802'],
  or: ['odia', 'e1791a9da17c5f9c53128823b1b3d2b4046525bf', 'e6f51bf979577f86d374b9e3f21598d2945629773262730d84eb2ade53e6d868', '11d811b56c5f7a086d46a7b25c97249f2bc9e7275a43a6c8ecf3edd61908fc80', 'dca3028f30a6f017d175577661fc69b8368fc70f17d46b1e91b277c81473c126'],
};
const VOCODER = '44d36238a761750447038895ab194e2378f6f4ba2c2d089a4766fa52810ef353'; // the same file for all of TINY
const SUPER = 'https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/';
const SUPER_FILES = [ // name, bytes, sha256
  ['duration_predictor.int8.onnx', 3700147, 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db'],
  ['text_encoder.int8.onnx', 36416150, 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff'],
  ['vector_estimator.int8.onnx', 78400833, '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd'],
  ['vocoder.int8.onnx', 25991073, 'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152'],
  ['tts.json', 8253, '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09'],
  ['unicode_indexer.bin', 262144, '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30'],
  ['voice.bin', 517168, '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8'],
];
const tinyFiles = (lang) => {
  const [name, rev, config, text, flow] = TINY[lang], from = `https://huggingface.co/sulabhkatiyar/indic-tiny-tts-${name}/resolve/${rev}/`;
  return [[from + 'config.json', lang + '/config.json', 11e3, config], [from + 'onnx/text_encoder.onnx', lang + '/text_encoder.onnx', 17.7e6, text],
    [from + 'onnx/flow_decoder.onnx', lang + '/flow_decoder.onnx', 19.2e6, flow], [from + 'onnx/vocoder.onnx', 'vocoder.onnx', 54.2e6, VOCODER]];
};
const filesOf = (key) => key === 'super' ? SUPER_FILES.map(([f, size, sha]) => [SUPER + f, 'super/' + f, size, sha]) : tinyFiles(key);

const root = path.resolve(process.argv[2]), at = (file) => path.join(root, file);
const send = (m) => process.parentPort.postMessage(m);

async function sha256(file) { const h = createHash('sha256'); await pipeline(createReadStream(file), h); return h.digest('hex'); }
async function download(url, file, size, sha, onBytes) {
  const part = file + '.part', hash = createHash('sha256'), stop = new AbortController(); let got = 0, timer;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error('the download stopped')), STALL); };
  await mkdir(path.dirname(file), { recursive: true });
  try {
    alive();
    const res = await fetch(url, { signal: stop.signal });
    if (!res.ok || !res.url.startsWith('https://')) throw new Error('download failed: ' + res.status);
    await pipeline(Readable.fromWeb(res.body), new Transform({ transform(chunk, _, next) {
      alive(); got += chunk.length; hash.update(chunk); onBytes(chunk.length); next(got > size * 1.2 + 1e4 ? new Error('file too large') : null, chunk);
    } }), createWriteStream(part), { signal: stop.signal });
    if (hash.digest('hex') !== sha) throw new Error('the voice file is damaged');
    await rename(part, file);
  } finally { clearTimeout(timer); await rm(part, { force: true }); }
}
async function fetchFiles(key, language) {
  const need = [];
  for (const f of filesOf(key)) if (await sha256(at(f[1])).catch(() => '') !== f[3]) need.push(f);
  if (!need.length) return;
  const total = need.reduce((a, f) => a + f[2], 0); let done = 0, told = -1;
  const count = (n) => { done += n; const p = Math.min(99, Math.floor(done / total * 20) * 5); if (p !== told) send({ progress: told = p, language }); };
  for (const [url, file, size, sha] of need) await download(url, at(file), size, sha, count);
  send({ progress: 100, language });
}

// Radix-2 FFT in place. n is a power of two.
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) for (let k = 0; k < len / 2; k++) {
    const c = Math.cos(2 * Math.PI * k / len), s = Math.sin(2 * Math.PI * k / len);
    for (let i = k; i < n; i += len) { const j = i + len / 2, r = re[j] * c - im[j] * s, m = re[j] * s + im[j] * c; re[j] = re[i] - r; im[j] = im[i] - m; re[i] += r; im[i] += m; }
  }
}
/** Spectrum [bins x frames] to sound: inverse FFT, Hann window, overlap-add, centre padding. */
function istft(real, imag, frames, n, hop) {
  const out = new Float32Array(n + hop * (frames - 1)), norm = new Float32Array(out.length), win = Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let t = 0; t < frames; t++) {
    for (let k = 0; k <= n / 2; k++) { const r = real[k * frames + t], m = k % (n / 2) ? imag[k * frames + t] : 0; re[k] = r; im[k] = m; if (k % (n / 2)) { re[n - k] = r; im[n - k] = -m; } }
    fft(re, im);
    for (let i = 0; i < n; i++) { out[t * hop + i] += re[i] / n * win[i]; norm[t * hop + i] += win[i] * win[i]; }
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm[i] || 1;
  return out.subarray(n / 2, out.length - n / 2);
}
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const options = { intraOpNumThreads: THREADS, interOpNumThreads: 1, enableCpuMemArena: false, enableMemPattern: false };
let vocoder;

async function loadTiny(lang) {
  const c = JSON.parse(await readFile(at(lang + '/config.json'), 'utf8')), ids = new Map(c.vocab.symbols.map((s, i) => [s, i]));
  const [text, flow] = await Promise.all(['text_encoder', 'flow_decoder'].map((f) => ort.InferenceSession.create(at(`${lang}/${f}.onnx`), options)));
  vocoder ??= await ort.InferenceSession.create(at('vocoder.onnx'), options);
  const { n_fft, hop_length } = c.vocoder.head, bins = c.model_cfg.n_feats, [mean, std] = c.mel_stats, big = (a) => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), a.length > 1 ? [1, a.length] : [1]);
  return {
    async say(words, voice, speed) {
      const letters = [...words.normalize('NFC')].map((ch) => ids.get('c:' + ch)).filter((i) => i > 1); // a sign the voice does not know is left out
      if (!letters.length) return null;
      const tokens = [0, ...letters.flatMap((i) => [i, 0])], who = c.voices[voice] ?? c.voices.female;
      const { mu_x, logw, cond } = await text.run({ tokens: big(tokens), token_lengths: big([tokens.length]), language: big([c.ids.language]), speaker: big([c.ids.speakers[who]]), style: big([c.ids.styles.read]) });
      // Stretch each letter to the number of frames it lasts.
      const slow = (c.synthesis.length_scale?.[who] ?? 1) / speed, ends = []; let sum = 0;
      for (const w of logw.data) ends.push(sum += Math.ceil(Math.exp(w)) * slow);
      const len = Math.max(2, Math.floor(sum)), T = len + len % 2, dims = [1, bins, T], mu = new Float32Array(bins * T), mask = new Float32Array(T).fill(1, 0, len);
      for (let j = 0, i = 0; j < len; j++) { while (i < tokens.length - 1 && ends[i] <= j) i++; for (let b = 0; b < bins; b++) mu[b * T + j] = mu_x.data[b * tokens.length + i]; }
      const x = Float32Array.from(mu, () => gauss() * c.synthesis.temperature), steps = c.synthesis.n_timesteps;
      for (let s = 0; s < steps; s++) {
        const out = await flow.run({ x: new ort.Tensor('float32', x.slice(), dims), mask: new ort.Tensor('float32', mask, [1, 1, T]), mu: new ort.Tensor('float32', mu, dims), t: new ort.Tensor('float32', [s / steps], [1]), cond });
        const v = out[flow.outputNames[0]].data; for (let i = 0; i < x.length; i++) x[i] += v[i] / steps;
      }
      const mel = new Float32Array(bins * len); for (let b = 0; b < bins; b++) for (let j = 0; j < len; j++) mel[b * len + j] = x[b * T + j] * std + mean;
      const spec = await vocoder.run({ mel: new ort.Tensor('float32', mel, [1, bins, len]) }), [re, im] = vocoder.outputNames.map((n) => spec[n]);
      return { audio: istft(re.data, im.data, re.dims[2], n_fft, hop_length), rate: c.sample_rate };
    },
    free() { text.release(); flow.release(); },
  };
}
async function loadSuper() {
  const { OfflineTts } = (await import('sherpa-onnx-node')).default, f = (name) => at('super/' + name);
  let tts = await OfflineTts.createAsync({ model: { numThreads: THREADS, supertonic: { durationPredictor: f('duration_predictor.int8.onnx'), textEncoder: f('text_encoder.int8.onnx'), vectorEstimator: f('vector_estimator.int8.onnx'), vocoder: f('vocoder.int8.onnx'), ttsJson: f('tts.json'), unicodeIndexer: f('unicode_indexer.bin'), voiceStyle: f('voice.bin') } } });
  return {
    own: true, // has ten people, so each hero can have its own
    async say(text, sid, speed, lang) {
      const { samples, sampleRate } = await tts.generateAsync({ text, sid, speed, enableExternalBuffer: false, generationConfig: { sid, speed, numSteps: 5, silenceScale: 0.2, extra: { lang } } }); // Electron forbids outside buffers
      return { audio: samples, rate: sampleRate };
    },
    free() { tts = null; },
  };
}

const loaded = new Map(); // in order of last use
async function engine(lang, light) { // the big model speaks English and Hindi too, unless the light voices were chosen
  const key = LANGUAGES[lang].engine === 'super' || (!light && (lang === 'en' || lang === 'hi')) ? 'super' : lang; let e = loaded.get(key);
  if (!e) { await fetchFiles(key, lang); e = await (key === 'super' ? loadSuper() : loadTiny(key)); }
  loaded.delete(key); loaded.set(key, e);
  for (const [k, old] of loaded) if (loaded.size > KEEP) { old.free(); loaded.delete(k); }
  return e;
}
function freeAll() { for (const e of loaded.values()) e.free(); loaded.clear(); vocoder?.release(); vocoder = undefined; setTimeout(() => globalThis.gc?.(), 100); }

/** Cuts silence at both ends, makes every voice equally loud, and adds the pause that belongs after it. */
function finish({ audio, rate }, pause) {
  let peak = 0; for (const x of audio) peak = Math.max(peak, Math.abs(x));
  if (peak < 1e-3) return new Float32Array(Math.round(pause * rate));
  const quiet = peak * 0.02, edge = Math.round(rate * 0.03); let a = 0, b = audio.length;
  while (Math.abs(audio[a]) < quiet) a++; while (Math.abs(audio[b - 1]) < quiet) b--;
  a = Math.max(0, a - edge); b = Math.min(audio.length, b + 2 * edge);
  let sum = 0, n = 0; for (let i = a; i < b; i++) if (Math.abs(audio[i]) > peak * 0.05) { sum += audio[i] ** 2; n++; }
  const gain = 0.14 / Math.sqrt(sum / n), out = new Float32Array(b - a + Math.round(pause * rate));
  for (let i = a; i < b; i++) { const v = audio[i] * gain, m = Math.abs(v), fade = Math.min(1, (i - a) / edge, (b - i) / edge); out[i - a] = fade * (m < 0.7 ? v : Math.sign(v) * (0.7 + 0.25 * Math.tanh((m - 0.7) / 0.25))); } // rare peaks are rounded, never cut
  return out;
}

/* Messages in: { id, text, voice (see renderer/powers.js), language: 'en'|'hi'... (settles a tie), light } or { stop: true }. A new text replaces the one being spoken.
   Messages out: { id, part, audio: Float32Array, rate, last }, { progress, language }, { id, error, language? }. */
const within = (v, low, high) => Math.min(high, Math.max(low, Number(v) || 1));
let turn = 0, queue = Promise.resolve(), idle;
async function speak({ id, text, voice = {}, language, light }, mine) {
  const parts = plan(String(text ?? '').slice(0, 4000), language);
  for (const [part, p] of parts.entries()) {
    if (mine !== turn) return;
    if (!LANGUAGES[p.lang]?.engine) { send({ id, error: 'no voice', language: p.lang }); return; }
    const e = await engine(p.lang, light === true), pitch = within(e.own ? voice.tune : voice.pitch, 0.8, 1.35), speed = within(e.own ? voice.tempo : voice.speed, 0.6, 1.6);
    const who = e.own ? Math.min(9, Math.max(0, Math.trunc(voice.speaker) || 0)) : voice.sex === 'male' ? 'male' : 'female';
    const sound = await e.say(p.text, who, speed * p.speed / pitch, p.lang);
    if (mine !== turn) return;
    // Playing at another rate moves the pitch; the speed above is corrected for it.
    const audio = sound ? finish(sound, p.pause) : new Float32Array(1), rate = Math.round((sound?.rate ?? 24000) * pitch);
    send({ id, part, audio, rate, last: part === parts.length - 1 });
  }
  if (!parts.length) send({ id, part: 0, audio: new Float32Array(1), rate: 24000, last: true });
}
process.parentPort.on('message', ({ data }) => {
  clearTimeout(idle); turn++;
  if (data.stop) { idle = setTimeout(freeAll, IDLE); return; }
  const mine = turn;
  queue = queue.then(() => speak(data, mine)).catch((e) => send({ id: data.id, error: String(e.message ?? e) })).finally(() => { if (mine === turn) idle = setTimeout(freeAll, IDLE); });
});

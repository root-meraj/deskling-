// Speech to text on this computer: Whisper in its own process, so its memory is freed the moment the microphone is muted.
// The model (about 250 MB) is downloaded once from Hugging Face. After that no internet is used, and sound is never saved.
import { env, pipeline, Tensor } from '@huggingface/transformers';

env.cacheDir = process.argv[2];
let ear, told = -1;
const send = (m) => process.parentPort.postMessage(m);
const open = (extra) => pipeline('automatic-speech-recognition', 'Xenova/whisper-small', {
  dtype: 'q8', device: 'cpu', session_options: { enableCpuMemArena: false, enableMemPattern: false, intraOpNumThreads: 4 }, ...extra, // the arena would keep over 3 GB
});
// Uses the saved copy without touching the internet, and downloads only when there is none.
const load = () => (ear ??= open({ local_files_only: true }).catch(() => open({
  progress_callback: (p) => { if (p.status !== 'progress_total') return; const at = Math.floor(p.progress / 10) * 10; if (at !== told) { told = at; send({ progress: at }); } },
})));

// Which of these languages is being spoken? Whisper's first word after "start" is the language.
async function hearLanguage({ model, processor }, audio, languages) {
  const { input_features } = await processor(audio), ids = model.generation_config.lang_to_id;
  const { logits } = await model({ input_features, decoder_input_ids: new Tensor('int64', [BigInt(model.generation_config.decoder_start_token_id)], [1, 1]) });
  return languages.filter((l) => ids[`<|${l}|>`] !== undefined).sort((a, b) => logits.data[ids[`<|${b}|>`]] - logits.data[ids[`<|${a}|>`]])[0];
}

// languages: the ones that may be spoken. Everything is turned into English words, which the commands understand, unless exact is true (interpreter).
process.parentPort.on('message', async ({ data: { id, audio, languages = ['en'], exact } }) => {
  try {
    const run = await load();
    if (!audio) return send({ id, text: '' });
    const lang = languages.length > 1 ? await hearLanguage(run, audio, languages) : languages[0];
    const { text } = await run(audio, { language: lang, task: exact || lang === 'en' ? 'transcribe' : 'translate' });
    send({ id, text: text.trim(), lang });
  } catch (e) { ear = undefined; send({ id, error: String(e.message ?? e) }); }
  setTimeout(() => globalThis.gc?.(), 300); // the leftovers of one sentence are over a gigabyte
});

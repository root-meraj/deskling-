// Microphone: finds the moments when someone speaks and hands over each sentence. Nothing is recorded to disk.
const RATE = 16000, BLOCK = 1600; // blocks of a tenth of a second

/** Cuts a stream of sound blocks into sentences. Pure, so it can be tested without a microphone. */
export function createSplitter({ onStart = () => {}, onSentence }) {
  let floor = 0.004, loud = 0, quiet = 0, taken = [], before = [], speaking = false;
  const reset = () => { loud = quiet = 0; taken = []; before = []; speaking = false; };
  return {
    reset,
    push(block) {
      let sum = 0; for (const v of block) sum += v * v; const level = Math.sqrt(sum / block.length), voice = level > Math.max(0.01, floor * 3);
      if (!speaking) {
        floor += (level - floor) * (level < floor ? 0.3 : 0.02); // follows the room's own noise, slowly upwards
        before = [...before, block].slice(-4); loud = voice ? loud + 1 : 0;
        if (loud >= 2) { speaking = true; quiet = 0; taken = before; before = []; onStart(); }
        return;
      }
      taken.push(block); quiet = voice ? 0 : quiet + 1;
      if (quiet < 8 && taken.length < 150) return;
      const long = taken.length - quiet >= 5, all = new Float32Array(taken.length * block.length); taken.forEach((b, i) => all.set(b, i * block.length)); reset();
      if (long) onSentence(all); else onSentence(null); // a cough or a click
    },
  };
}

/** Whisper writes these when it hears only noise. */
export const isNoise = (text) => !/[a-z0-9\u0900-\u097f]/i.test(text) || /^\W*(\[.*\]|\(.*\)|you|thank you|thanks for watching|bye|subtitles? by.*|please subscribe.*)\W*$/i.test(text);

export async function openMicrophone({ onStart, onSentence, isBusy }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  const context = new AudioContext({ sampleRate: RATE });
  try { await context.audioWorklet.addModule('listen-worklet.js'); } catch (e) { stream.getTracks().forEach((t) => t.stop()); context.close(); throw e; }
  const splitter = createSplitter({ onStart, onSentence }), node = new AudioWorkletNode(context, 'blocks', { processorOptions: { size: BLOCK }, numberOfOutputs: 0 });
  node.port.onmessage = ({ data }) => (isBusy() ? splitter.reset() : splitter.push(data)); // it must not listen to its own voice
  context.createMediaStreamSource(stream).connect(node);
  return { close() { stream.getTracks().forEach((t) => t.stop()); node.port.onmessage = null; context.close(); } };
}

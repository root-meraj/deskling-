// Hears the music this computer plays (any app, any song) and finds its beat. The sound is measured and forgotten.
import { createBeat, STEP } from './beat.js';

export async function openMusic() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); stream.getVideoTracks().forEach((t) => t.stop()); // Windows gives sound only together with a picture, which is dropped at once
  if (!stream.getAudioTracks().length) throw new Error('no sound from this computer');
  const ctx = new AudioContext(), meter = ctx.createAnalyser(), beat = createBeat(); meter.fftSize = 1024; meter.smoothingTimeConstant = 0.2;
  ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(meter);
  const bytes = new Uint8Array(512), mean = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += bytes[i]; return s / (b - a) / 255; };
  const state = { found: null, loud: 0, voice: 0 }; let usual = 0;
  const timer = setInterval(() => {
    meter.getByteFrequencyData(bytes); const bass = mean(1, 5), middle = mean(7, 64);
    state.found = beat.push(bass * 0.7 + mean(1, 200) * 0.5); state.loud += ((mean(1, 200) > 0.04 ? 1 : 0) - state.loud) * 0.03;
    usual += (middle - usual) * 0.02; state.voice = Math.min(1, Math.max(0, (middle - usual * 0.86) * 6)); // the mouth follows what stands out in the range of voices
  }, STEP * 1000);
  return { state, close() { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); ctx.close(); } };
}

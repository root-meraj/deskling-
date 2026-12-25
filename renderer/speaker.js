// Plays the parts that src/voice.mjs makes, one after another without gaps, and moves the mouth with the sound.
/**
 * const speaker = createSpeaker({ onMouth, onStart, onEnd, volume });
 * speaker.push(message)  a message from the voice process: { id, part, audio, rate, last } or { id, error }. A newer id replaces what is playing, an older or stopped id is ignored.
 * speaker.stop()         silence now. Also send { stop: true } to the voice process.
 * onMouth(0..1) about 60 times a second while speaking, onStart(id), onEnd(id, finished) once per reply. finished is false after stop(), a newer reply or an error.
 */
export function createSpeaker({ onMouth = () => {}, onStart = () => {}, onEnd = () => {}, volume = 1, context = () => new AudioContext(), frame = (f) => requestAnimationFrame(f) } = {}) {
  let ctx, meter, gain, wave, id = -1, closed = true, playing = new Set(), next = 0, complete = false, mouth = 0;
  const open = () => {
    if (ctx) return;
    ctx = context(); meter = ctx.createAnalyser(); meter.fftSize = 1024; wave = new Float32Array(meter.fftSize); gain = ctx.createGain(); gain.gain.value = volume;
    meter.connect(gain).connect(ctx.destination); // measured before the volume, so a quiet voice still moves its lips
  };
  const end = (finished) => { if (closed) return; closed = true; for (const s of playing) { s.onended = null; try { s.stop(); } catch { /* never started */ } s.disconnect(); } playing.clear(); mouth = 0; onMouth(0); onEnd(id, finished); };
  const tick = () => {
    if (closed) return;
    meter.getFloatTimeDomainData(wave); let sum = 0; for (const x of wave) sum += x * x;
    const want = Math.min(1, Math.max(0, Math.sqrt(sum / wave.length) - 0.012) * 5); // speech is near 0.14 loud
    mouth += (want - mouth) * (want > mouth ? 0.6 : 0.35); onMouth(mouth < 0.02 ? 0 : mouth); frame(tick); // opens fast, closes softly
  };
  return {
    push(m) {
      if (!Number.isInteger(m?.id) || m.id < id || (m.id === id && closed)) return;
      if (m.id > id) { end(false); id = m.id; closed = false; complete = false; next = 0; open(); ctx.resume?.(); onStart(id); frame(tick); }
      if (m.error) return end(false);
      if (!(m.audio instanceof Float32Array) || !(m.rate >= 8000 && m.rate <= 96000)) return end(false);
      complete = !!m.last;
      const sound = ctx.createBuffer(1, Math.max(1, m.audio.length), m.rate), s = ctx.createBufferSource(); sound.copyToChannel(m.audio, 0);
      s.buffer = sound; s.connect(meter); next = Math.max(next, ctx.currentTime + 0.03); s.start(next); next += sound.duration;
      playing.add(s); s.onended = () => { playing.delete(s); s.disconnect(); if (complete && !playing.size) end(true); };
    },
    stop() { end(false); },
    get speaking() { return !closed; },
    get volume() { return volume; },
    set volume(v) { volume = Math.min(1, Math.max(0, Number(v) || 0)); if (ctx) gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.02); },
    close() { end(false); ctx?.close(); ctx = undefined; },
  };
}

// Plays the parts that src/voice.mjs makes, one after another without gaps, and moves the mouth with the sound.
/**
 * const speaker = createSpeaker({ onMouth, onStart, onEnd, volume });
 * speaker.push(message)  a message from the voice process: { id, part, audio, rate, last } or { id, error }. A newer id replaces what is playing, an older or stopped id is ignored.
 * speaker.room = {...}   how the voice sounds from the next reply on: low and high (dB), hall, echo, metal and radio (0 to 1). See powers.js.
 * speaker.stop()         silence now. Also send { stop: true } to the voice process.
 * onMouth(0..1) about 60 times a second while speaking, onStart(id), onEnd(id, finished) once per reply. finished is false after stop(), a newer reply or an error.
 */
export function createSpeaker({ onMouth = () => {}, onStart = () => {}, onEnd = () => {}, volume = 1, context = () => new AudioContext(), frame = (f) => requestAnimationFrame(f) } = {}) {
  let ctx, meter, gain, wave, id = -1, closed = true, playing = new Set(), next = 0, complete = false, mouth = 0, room = {}, wired = '';
  const open = () => {
    if (ctx) return;
    ctx = context(); meter = ctx.createAnalyser(); meter.fftSize = 1024; wave = new Float32Array(meter.fftSize); gain = ctx.createGain(); gain.gain.value = volume;
    meter.connect(gain).connect(ctx.destination); // measured before the volume, so a quiet voice still moves its lips
  };
  // The room: a plain voice goes straight out, others pass through a few filters.
  const enter = () => {
    const key = JSON.stringify(room ?? {}); if (key === wired || (key === '{}' && !wired)) return;
    wired = key; meter.disconnect();
    const { low = 0, high = 0, hall = 0, echo = 0, metal = 0, radio = 0 } = room, now = ctx.createGain(); let at = meter;
    const filter = (type, frequency, db, Q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.gain.value = db; f.Q.value = Q; return f; };
    const send = (node, level) => { const g = ctx.createGain(); g.gain.value = level; at.connect(node); node.connect(g).connect(gain); return node; };
    if (low) at = at.connect(filter('lowshelf', 260, low)); if (high) at = at.connect(filter('highshelf', 3200, high));
    now.gain.value = (1 - radio) * (low > 3 ? 0.8 : 1); at.connect(now).connect(gain);
    if (radio) { const band = filter('bandpass', 1700, 0, 0.9), dirt = ctx.createWaveShaper(); dirt.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 5) * 0.5); at.connect(band); at = band; send(dirt, radio * 1.5); }
    for (const [level, time, back] of [[metal, 0.011, 0.55], [echo, 0.27, 0.32]]) if (level) { const d = ctx.createDelay(1), b = ctx.createGain(); d.delayTime.value = time; b.gain.value = back; send(d, level); d.connect(b).connect(d); }
    if (hall) { const c = ctx.createConvolver(), n = Math.round(ctx.sampleRate * 1.3), ir = ctx.createBuffer(2, n, ctx.sampleRate); for (const ch of [0, 1]) { const x = ir.getChannelData(ch); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.5; } c.buffer = ir; send(c, hall); }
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
      if (m.id > id) { end(false); id = m.id; closed = false; complete = false; next = 0; open(); enter(); ctx.resume?.(); onStart(id); frame(tick); }
      if (m.error) return end(false);
      if (!(m.audio instanceof Float32Array) || !(m.rate >= 8000 && m.rate <= 96000)) return end(false);
      complete = !!m.last;
      const sound = ctx.createBuffer(1, Math.max(1, m.audio.length), m.rate), s = ctx.createBufferSource(); sound.copyToChannel(m.audio, 0);
      s.buffer = sound; s.connect(meter); next = Math.max(next, ctx.currentTime + 0.03); s.start(next); next += sound.duration;
      playing.add(s); s.onended = () => { playing.delete(s); s.disconnect(); if (complete && !playing.size) end(true); };
    },
    stop() { end(false); },
    set room(r) { room = r; },
    get speaking() { return !closed; },
    get volume() { return volume; },
    set volume(v) { volume = Math.min(1, Math.max(0, Number(v) || 0)); if (ctx) gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.02); },
    close() { end(false); ctx?.close(); ctx = undefined; wired = ''; },
  };
}

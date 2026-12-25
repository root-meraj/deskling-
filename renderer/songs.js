// Tiny WebAudio "la la" singer with accompaniment. Tunes are original or public domain.
// Melody: "note[:beats]" (default 1 beat, "-" is a rest). Chords: one per bar.
const TUNES = [
  {
    id: 'twinkle', title: 'Twinkle Twinkle Little Star', bpm: 112, bar: 4, // traditional, 18th century
    chords: 'C F C C F C G C C F C G C F C G C F C C F C G C',
    chordBeats: 2,
    melody: `C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2
             G5 G5 F5 F5 E5 E5 D5:2 G5 G5 F5 F5 E5 E5 D5:2
             C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2`,
  },
  {
    id: 'ode', title: 'Ode to Joy (La La Version)', bpm: 138, bar: 4, // Beethoven, 1824
    chords: 'C G C G C G C C',
    chordBeats: 4,
    melody: `E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 E5:1.5 D5:.5 D5:2
             E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 D5:1.5 C5:.5 C5:2`,
  },
  {
    id: 'boop', title: 'Boop Boop Boogie', bpm: 132, bar: 4, swing: true, // original
    chords: 'C Am F G C Am F G F C F G C Am G C',
    chordBeats: 4,
    melody: `E5:.5 G5:.5 A5 G5 -     E5:.5 G5:.5 A5 C6 -    A5:.5 G5:.5 F5 A5 -     G5:.5 F5:.5 D5 G5 -
             E5:.5 G5:.5 A5 G5 -     E5:.5 G5:.5 A5 C6 -    C6:.5 A5:.5 F5 A5:.5 C6:.5 -  B5 A5 G5:2
             A5:1.5 F5:.5 C6 A5      G5:1.5 E5:.5 C5:2      A5:.5 A5:.5 F5:.5 A5:.5 C6:2  B5 G5 D5:2
             E5:.5 G5:.5 A5 G5 -     C6:.5 A5:.5 E5 A5 -    G5:.5 A5:.5 B5:.5 D6:.5 B5 G5  C6:3 -`,
  },
  {
    id: 'nap', title: 'Taskbar Lullaby', bpm: 92, bar: 3, // original
    chords: 'C Am F G C Em F G F Em Dm G C F G C',
    chordBeats: 3,
    melody: `G5:2 E5 A5:2 E5 F5 A5 G5 D5:3 E5:2 G5 B5:2 G5 A5 G5 F5 G5:3
             A5:2 C6 B5:2 G5 F5 A5 F5 D5:2 F5 E5:2 G5 A5 F5 C5 D5 E5 B4 C5:3`,
  },
  {
    id: 'chai', title: 'Chai Break Bhangra', bpm: 144, bar: 4, drum: true, // original
    chords: 'Dm Dm C C Dm Dm C Dm F C Dm Dm F C Am Dm',
    chordBeats: 4,
    melody: `D5:.5 F5:.5 G5 A5 A5    A5:.5 G5:.5 F5:.5 G5:.5 A5:2   G5:.5 G5:.5 E5 C5 E5   G5:.5 F5:.5 E5:.5 D5:.5 E5:2
             D5:.5 F5:.5 G5 A5 A5    C6:.5 A5:.5 G5:.5 A5:.5 F5:2   G5 E5 C5:.5 D5:.5 E5   D5:3 -
             A5 A5:.5 C6:.5 A5 F5    G5 G5:.5 A5:.5 G5 E5           F5:.5 G5:.5 A5 G5:.5 F5:.5 E5  D5:.5 E5:.5 F5 D5:2
             A5 A5:.5 C6:.5 A5 F5    G5 C6:.5 A5:.5 G5 E5           A5:.5 G5:.5 E5 G5:.5 E5:.5 C5  D5:3 -`,
  },
];

export const SONGS = TUNES.map(({ id, title }) => ({ id, title }));

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);
const midi = (name) => SEMI[name[0]] + 12 * (Number(name[1]) + 1);
// Formants of a small, bright voice, and how open the mouth is for each vowel.
const VOWELS = [
  { f: [980, 1550, 3300], open: 1 },    // la
  { f: [620, 1150, 3100], open: 0.65 }, // lo
  { f: [980, 1550, 3300], open: 0.9 },  // la
  { f: [430, 2500, 3500], open: 0.4 },  // li
];

function parse(tune) {
  let beat = 0;
  const notes = [];
  for (const token of tune.melody.trim().split(/\s+/)) {
    const [name, len] = token.split(':');
    const beats = Number(len ?? 1);
    if (name !== '-') notes.push({ beat, beats, freq: freq(midi(name)) });
    beat += beats;
  }
  return { notes, beats: beat };
}

export function playSong(id, { onNote, onEnd, volume = 0.5 } = {}) {
  const tune = TUNES.find((s) => s.id === id) ?? TUNES[0];
  const { notes, beats } = parse(tune);
  const spb = 60 / tune.bpm;
  const ctx = new AudioContext();
  const start = ctx.currentTime + 0.12;
  // Swing pushes off-beat eighths later.
  const at = (beat) => start + (beat + (tune.swing && beat % 1 === 0.5 ? 0.12 : 0)) * spb;

  const master = ctx.createGain();
  master.gain.value = Math.min(1, Math.max(0, Number(volume) || 0));
  const limiter = ctx.createDynamicsCompressor();
  master.connect(limiter).connect(ctx.destination);

  // --- voice: one oscillator pair through three moving formant filters
  const voice = ctx.createGain();
  voice.gain.value = 0;
  voice.connect(master);
  const formants = [1, 0.55, 0.22].map((level, i) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = [5, 8, 9][i];
    const gain = ctx.createGain();
    gain.gain.value = level * 1.6;
    filter.connect(gain).connect(voice);
    return filter;
  });
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const body = ctx.createOscillator(); // a plain tone under the formants keeps the pitch clear
  body.type = 'triangle';
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 0.28;
  body.connect(bodyGain).connect(voice);
  formants.forEach((f) => osc.connect(f));
  const vibrato = ctx.createOscillator();
  vibrato.frequency.value = 5.6;
  const vibratoDepth = ctx.createGain();
  vibratoDepth.gain.value = 14; // cents
  vibrato.connect(vibratoDepth);
  vibratoDepth.connect(osc.detune);
  vibratoDepth.connect(body.detune);

  const cues = []; // mouth events, in time order
  notes.forEach((n, i) => {
    const t0 = at(n.beat);
    const t1 = at(n.beat + n.beats) - 0.03;
    const vowel = VOWELS[i % VOWELS.length];
    for (const o of [osc, body]) {
      o.frequency.setValueAtTime(n.freq * 0.94, t0);
      o.frequency.exponentialRampToValueAtTime(n.freq, t0 + 0.05); // small scoop up into the note
    }
    formants.forEach((f, k) => { // the "l": tongue up, then open into the vowel
      f.frequency.setValueAtTime([360, 1300, 2900][k], t0);
      f.frequency.exponentialRampToValueAtTime(vowel.f[k], t0 + 0.08);
    });
    voice.gain.setValueAtTime(0.0001, t0);
    voice.gain.linearRampToValueAtTime(0.3, t0 + 0.02);
    voice.gain.linearRampToValueAtTime(0.75, t0 + 0.08);
    voice.gain.setValueAtTime(0.7, Math.max(t0 + 0.09, t1 - 0.06));
    voice.gain.linearRampToValueAtTime(0.0001, Math.max(t0 + 0.12, t1));
    cues.push([t0, vowel.open], [t1, 0]);
  });
  const end = at(beats) + 0.4;
  for (const o of [osc, body, vibrato]) { o.start(start); o.stop(end); }

  // --- accompaniment
  const pluck = (f, t, len, level, type) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + len);
    return o;
  };
  const drum = (t, from, to, level) =>
    pluck(from, t, 0.16, level, 'sine').frequency.exponentialRampToValueAtTime(to, t + 0.1);
  const chords = tune.chords.split(' ');
  for (let beat = 0; beat < beats; beat++) {
    const chord = chords[Math.floor(beat / tune.chordBeats) % chords.length];
    const root = 48 + SEMI[chord[0]];
    const third = chord[1] === 'm' ? 3 : 4;
    const t = at(beat);
    if (beat % tune.chordBeats === 0) pluck(freq(root - 12), t, spb * 1.6, 0.26, 'triangle');
    else for (const n of [0, third, 7]) pluck(freq(root + 12 + n), t, spb * 0.8, 0.055, 'triangle');
    pluck(freq(root + 24 + [0, 7, third, 7][beat % 4]), at(beat + 0.5), spb * 0.5, 0.04, 'sine');
    if (tune.drum) {
      drum(t, 150, 60, 0.3);
      drum(at(beat + 0.5), 330, 220, 0.09);
      drum(at(beat + 0.75), 330, 220, 0.12);
    }
  }

  // Closing the context silences everything at once and releases every node.
  let cue = 0;
  const finish = () => {
    clearInterval(timer);
    if (ctx.state !== 'closed') ctx.close();
  };
  const timer = setInterval(() => {
    const now = ctx.currentTime;
    let open = null;
    while (cue < cues.length && cues[cue][0] <= now) open = cues[cue++][1];
    if (open !== null) onNote?.(open);
    if (now >= end) { finish(); onEnd?.(); }
  }, 25);
  ctx.resume();

  return { stop: finish }; // onEnd fires only when the song finishes by itself
}

// Finds the beat of any music. Pure, so it can be tested without sound. Feed it the loudness 40 times a second.
export const STEP = 0.025; // seconds
const KEEP = 260, LOW = 13, HIGH = 34; // 6.5 seconds of music; beats of 0.33 to 0.85 seconds (185 to 70 a minute)

export function createBeat() {
  let before = 0, onsets = [], n = 0, found = null;
  return {
    /** Returns { period, last, sure } or null. last: how many seconds ago the newest beat was. sure: above 1 is a clear beat. */
    push(level) {
      onsets.push(Math.max(0, level - before)); before = level; if (onsets.length > KEEP) onsets.shift();
      if (found) found = { ...found, last: (found.last + STEP) % found.period };
      if (++n % 20 || onsets.length < KEEP / 2) return found;
      const mean = onsets.reduce((a, b) => a + b, 0) / onsets.length, end = onsets.length - 1;
      const x = onsets.map((v, i) => (onsets[i - 1] ?? 0) * 0.6 + v + (onsets[i + 1] ?? 0) * 0.6 - mean * 2.2); // softened, because beats fall between the steps
      const match = (lag) => { let sum = 0; for (let i = lag; i <= end; i++) sum += x[i] * x[i - lag]; return sum / (end - lag + 1); };
      const power = match(0); if (power < 1e-9) return (found = null);
      const score = []; for (let lag = LOW - 1; lag <= HIGH + 1; lag++) score[lag] = (match(lag) + 0.6 * match(lag * 2)) * Math.exp(-0.7 * Math.log2(lag * STEP / 0.5) ** 2);
      let best = LOW; for (let lag = LOW; lag <= HIGH; lag++) if (score[lag] > score[best]) best = lag;
      const [a, b, c] = [score[best - 1], score[best], score[best + 1]], bend = a - 2 * b + c, exact = best + (bend < 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * bend))) : 0);
      let top = -Infinity, back = 0; // the shift at which the most beats fall on an onset
      for (let shift = 0; shift < exact; shift += 0.5) { let sum = 0; for (let i = end - shift; i > 1; i -= exact) { const k = Math.round(i); sum += x[k] + 0.5 * (x[k - 1] + (x[k + 1] ?? 0)); } if (sum > top) { top = sum; back = shift; } }
      return (found = { period: exact * STEP, last: back * STEP, sure: (b / power) * 4 });
    },
    reset() { before = n = 0; onsets = []; found = null; },
  };
}

/** How fast the dance should run so that its own beat (every `own` seconds) lands on the music's. danced: seconds of dance shown so far. */
export function danceRate({ period, last }, danced, own = 0.5) {
  const off = last / period - danced / own; // in beats
  return (own / period) * (1 + 0.5 * (off - Math.round(off)));
}

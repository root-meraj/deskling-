// What makes each hero one of a kind: its voice and its superpower. Plain data: the main process loads this file too.

// speaker: one of the ten people in the big voice pack. tune and tempo shape that person. room: what the voice sounds like (see speaker.js).
// sex, speed and pitch are for the light voices, which know only one woman and one man per language.
const V = (speaker, tempo, tune, room, sex, speed, pitch) => ({ speaker, tempo, tune, room, sex, speed, pitch });
export const VOICES = {
  zoya: V(3, 1.06, 1.06, { high: 2 }, 'female', 1.03, 1.06),
  bijli: V(2, 1.14, 1.05, { high: 4, metal: 0.12 }, 'female', 1.12, 1.12),
  chhaya: V(1, 0.88, 0.9, { high: 5, hall: 0.25 }, 'female', 0.9, 0.9),
  orbit: V(4, 1.02, 1, { radio: 0.7 }, 'female', 1, 1),
  'byte-ronin': V(7, 0.96, 1, { metal: 0.3 }, 'male', 0.97, 1),
  toofan: V(9, 0.98, 1, { low: 4, hall: 0.4 }, 'male', 0.98, 0.92),
  angaar: V(6, 0.86, 0.88, { low: 6 }, 'male', 0.88, 0.82),
  samay: V(6, 0.86, 1.14, { echo: 0.3, hall: 0.15 }, 'male', 0.86, 0.96),
  raag: V(8, 1.08, 1.06, { low: 2, hall: 0.14 }, 'male', 1.06, 1.08),
  dev: V(5, 1.1, 1.08, {}, 'male', 1.1, 1.14),
  me: V(7, 1.08, 1.12, { low: 2 }, 'male', 1.05, 1.03),
};
/** Cartoon friends and characters people make get a small voice of their own too, always the same one for the same character. */
export function voiceOf(c) {
  const known = VOICES[c?.species === 'person' ? c.person?.kit : ''];
  if (known) return known;
  let n = 7; for (const ch of String(c?.id ?? '')) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return V(n % 10, 1.05, 1.18 + (n % 5) * 0.035, {}, n % 10 < 5 ? 'female' : 'male', 1.05, 1.15 + (n % 5) * 0.045);
}

// Every power plays with a live picture of the real screen. Nothing on the computer is touched.
export const POWERS = {
  'byte-ronin': { name: 'Cut the screen', hint: 'Drag the mouse to slice your screen', line: 'One screen. One breath. One cut. Now draw your own.' },
  orbit: { name: 'Switch off gravity', hint: 'Push the pieces with the mouse', line: 'Mission control, I am switching off gravity. Hold on to your windows!' },
  bijli: { name: 'Shatter it with lightning', hint: 'Click anywhere to call down lightning', line: 'You point, I strike. Ready?' },
  toofan: { name: 'Call a tornado', hint: 'Move the mouse to steer the storm', line: 'The storm answers to your hand now. Steer it well!' },
  samay: { name: 'Turn back time', hint: 'Move the mouse left for the past, right for now', line: 'You just lived these seconds. Now hold them in your hand.' },
  chhaya: { name: 'Swallow the light', hint: 'Your mouse is the only light. Something is watching', line: 'Shh. Stay near the light. They do not like being seen.' },
  angaar: { name: 'Burn it all', hint: 'Click to start a fire. It grows back', line: 'Do not worry, my fire always gives back what it takes.' },
  dev: { name: 'See the code behind it', hint: 'Hold the mouse button to see the real world', line: 'You see a desktop. I see this.' },
  zoya: { name: 'Turn it into a painting', hint: 'Paint with the mouse', line: 'Everything is a painting, if you look long enough. Here, take the brush.' },
  raag: { name: 'Play the screen like a drum', hint: 'Play any song on this PC, or click to drum', line: 'Play me any song, and your screen will dance to it.' },
  water: { name: 'Turn it into water', hint: 'Touch the water', line: 'Go on, put your hand in!' },
};
const kitOf = (c) => (c?.species === 'person' ? c.person?.kit : '');
/** The private hero can borrow anybody's power. Characters without one make water. */
export function powerOf(c, random = Math.random) {
  if (kitOf(c) === 'me') { const all = Object.keys(POWERS); return all[Math.floor(random() * all.length)]; }
  return Object.hasOwn(POWERS, kitOf(c)) ? kitOf(c) : 'water';
}
export const powerName = (c) => (kitOf(c) === 'me' ? 'Borrow a hero\'s power' : POWERS[powerOf(c)].name);

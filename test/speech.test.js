import assert from 'node:assert/strict';
import test from 'node:test';
import { LANGUAGES, clean, count, detect, hinglish, numbers, plan, sentences, toScript } from '../src/speech.js';

const say = (text, hint) => plan(text, hint).map((p) => p.text).join(' '), langs = (text, hint) => plan(text, hint).map((p) => p.lang).join(' ');

test('finds the language', () => {
  for (const [text, want] of Object.entries({
    'What do you want to play?': 'en', 'Main menu is open.': 'en', 'ok done': 'en', "I can't do that, sorry.": 'en', 'Nice one!': 'en', 'Are you there?': 'en', 'Do it to me': 'en',
    'main badhiya hoon yaar': 'hi', 'kya chal raha hai': 'hi', 'chalo ball khelte hain': 'hi', 'Arre yaar!': 'hi', 'main bore ho gaya tha': 'hi', 'तुम कैसे हो?': 'hi', 'मेरा laptop battery charger': 'hi',
    'मी ठीक आहे': 'mr', 'మీరు ఎలా ఉన్నారు?': 'te', 'வணக்கம்': 'ta', 'ನಮಸ್ಕಾರ': 'kn', 'നമസ്കാരം': 'ml', 'আমি ভালো আছি': 'bn', 'મજામાં છું': 'gu', 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ': 'pa',
    'Hola, ¿cómo estás hoy?': 'es', 'Je suis très content pour vous': 'fr', 'Wie geht es dir heute?': 'de', '你好吗': 'zh', 'こんにちは、元気？': 'ja', 'مرحبا كيف حالك': 'ar', 'آپ کیسے ہیں': 'ur', 'Привет': 'ru',
  })) assert.equal(detect(text), want, text);
  assert.equal(detect('Game', 'hi'), 'hi');
  assert.equal(detect('What is the time?', 'hi'), 'en');
});

test('Hindi in English letters becomes Hindi writing', () => {
  for (const [text, want] of Object.entries({
    'main badhiya hoon yaar': 'मैं बढ़िया हूँ यार', 'mujhe samajh nahi aaya': 'मुझे समझ नहीं आया', 'tumhare computer ki battery': 'तुम्हारे कंप्यूटर की बैटरी', 'Hi yaar': 'हाय यार', 'tum the best ho': 'तुम द बेस्ट हो', 'wo ghar pe the': 'वो घर पे थे',
    'muskuraiye': 'मुस्कुराइए', 'bulaya': 'बुलाया', 'pakka': 'पक्का', 'haha': 'हा हा', 'yaaaar': 'यार', 'PC': 'पी सी',
  })) assert.equal(hinglish(text).normalize('NFC'), want.normalize('NFC').replace('घर पे', 'घर पर'), text);
});

test('English words are written in the other Indian scripts', () => {
  assert.equal(toScript(hinglish('time mobile laptop'), 'te'), 'టైమ్ మోబైల్ ల్యాప్టాప్');
  assert.match(say('మీ battery 25% ఉంది'), /బ్యాట్రీ ఇరవై ఐదు శాతం/);
});

test('reads numbers', () => {
  assert.equal(count(1234567, 'en'), 'one million two hundred and thirty four thousand five hundred and sixty seven');
  assert.equal(count(250000, 'hi'), 'दो लाख पचास हज़ार');
  assert.equal(count(2026, 'te'), 'రెండు వేల ఇరవై ఆరు');
  for (const [lang, text, want] of [
    ['en', 'in 2026', 'in twenty twenty six'], ['en', 'in 1905', 'in nineteen oh five'], ['en', '10:05 PM', 'ten oh five P M'], ['en', '$5.50', 'five point five dollars'], ['en', '₹1,50,000', 'one lakh fifty thousand rupees'], ['en', '3rd and 21st', 'third and twenty first'],
    ['en', '-5°C', 'minus five degrees celsius'], ['en', '5-10 min', 'five to ten minutes'], ['en', '8 GB, 90%', 'eight gigabytes, ninety percent'], ['en', '007', 'zero zero seven'], ['en', '9876543210', 'nine eight seven six five four three two one zero'],
    ['hi', '10:30 AM', 'सुबह साढ़े दस बजे'], ['hi', '8 pm', 'रात आठ बजे'], ['hi', '1:30', 'डेढ़ बजे'], ['hi', 'Rs 500', 'पाँच सौ रुपये'], ['hi', '१२३', 'एक सौ तेईस'], ['hi', '10:30 baje', 'साढ़े दस बजे'],
    ['ta', '42', 'நான்கு இரண்டு'], ['es', '', ''],
  ]) assert.equal(numbers(text, lang), want, text);
  for (let n = 0; n < 3e6; n += 9973) for (const l of ['en', 'hi', 'te']) assert.ok(!/undefined|\d|  /.test(count(n, l)), l + n);
});

test('leaves out what is not for ears', () => {
  assert.equal(clean('**Hi!** 😄👍🏽 see [the page](https://a.example/x?y=1) `now`').replace(/\s+/g, ' '), 'Hi! see the page now');
  assert.equal(say('Here:\n```js\nlet a = 1;\n```\nDone 🎉'), 'Here. Done.');
  assert.equal(say('Go to https://www.youtube.com/watch?v=abc now'), 'Go to youtube dot com now.');
  assert.equal(say('Saved notes.txt'), 'Saved notes dot text.');
  assert.deepEqual(plan('😄 ... !!'), []);
  assert.deepEqual(plan(''), []);
});

test('cuts text into sentences', () => {
  assert.deepEqual(sentences('Dr. Rao has 3.5 GB. Really? Yes!'), ['Dr. Rao has 3.5 GB.', 'Really?', 'Yes!']);
  const long = plan('I looked at everything on the list, and I found out that the first one is quite nice, but the second one is a lot better, so I would take that one if I were you, honestly.');
  assert.ok(long.length > 1 && long[0].text.length <= 110 && long.every((p) => p.text.length <= 200));
  assert.ok(plan('a'.repeat(3000)).every((p) => p.text.length <= 200));
});

test('one reply keeps one voice, and long quotes get their own', () => {
  assert.equal(langs('Haha! Nice one yaar. Kal milte hain.'), 'hi hi hi');
  assert.equal(langs('Hey! I am great. What about you?'), 'en en en');
  assert.equal(langs('उसने कहा "please come home early today okay" और चला गया।'), 'hi en hi');
  assert.equal(langs('The word नमस्ते means hello to you.'), 'en hi en');
});

test('voices get only letters, and every language is known', () => {
  for (const text of ['Kal 10:30 baje Rs 500 @ 5% & 8GB', 'It is 5 < 6 = true, 100% #1', 'মোট 42 files']) for (const p of plan(text)) { assert.ok(!/[\d%&@=<#]/.test(p.text), p.text); if (p.lang !== 'en') assert.ok(!/[A-Za-z]/.test(p.text), p.text); }
  for (const l of ['en', 'hi', 'te']) assert.equal(LANGUAGES[l].engine, 'tiny');
});

test('the speaker plays parts back to back, ends once, and ignores old replies', async () => {
  const { createSpeaker } = await import('../renderer/speaker.js'), starts = [], sources = [], log = [], node = { connect: (n) => n, disconnect() {}, gain: { setTargetAtTime() {} }, getFloatTimeDomainData: (a) => a.fill(0.2) };
  const ctx = { currentTime: 0, destination: node, createAnalyser: () => ({ ...node }), createGain: () => ({ ...node }), createBuffer: (_, n, rate) => ({ duration: n / rate, copyToChannel() {} }), createBufferSource: () => { const s = { ...node, start: (t) => starts.push(t), stop() {} }; sources.push(s); return s; } };
  let mouth = 0; const frames = [], s = createSpeaker({ context: () => ctx, frame: (f) => frames.push(f), onMouth: (v) => { mouth = v; }, onStart: (i) => log.push('start' + i), onEnd: (i, ok) => log.push(`end${i}${ok}`) }), second = new Float32Array(24000);
  s.push({ id: 1, part: 0, audio: second, rate: 24000 }); s.push({ id: 1, part: 1, audio: second, rate: 24000, last: true });
  assert.deepEqual(starts, [0.03, 1.03]); frames.shift()(); assert.ok(mouth > 0.3);
  sources[0].onended(); assert.equal(s.speaking, true); sources[1].onended(); assert.equal(mouth, 0);
  s.push({ id: 1, audio: second, rate: 24000 }); assert.equal(s.speaking, false);
  s.push({ id: 2, audio: second, rate: 24000 }); s.push({ id: 3, audio: second, rate: 24000 }); s.push({ id: 3, error: 'x' }); s.push({ id: 4, audio: 'bad', rate: 1 });
  assert.deepEqual(log, ['start1', 'end1true', 'start2', 'end2false', 'start3', 'end3false', 'start4', 'end4false']);
});

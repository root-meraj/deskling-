import * as THREE from '../node_modules/three/build/three.module.js';
import { createCharacter, addLights, ACTIONS } from './characters.js';
import { SONGS, playSong } from './songs.js';
import { isNoise, openMicrophone } from './listen.js';
import { createSpeaker } from './speaker.js';
import { POWERS, voiceOf } from './powers.js';
import { openCamera } from './camera.js';
import { openMusic } from './jam.js';
import { danceRate } from './beat.js';
import { asksToBeSeen, cameraLine } from './camera-lines.js';

const api = window.deskling, $ = (id) => document.getElementById(id);
const W = 360, H = 480, UNITS = 3.84; // the window shows 3.84 units of height, so a 2-unit character is about 250 px tall
let S = innerWidth / W; // how much bigger or smaller than normal the window is
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const renderer = new THREE.WebGLRenderer({ canvas: $('stage'), alpha: true, antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight, false);
addEventListener('resize', () => { S = innerWidth / W; renderer.setSize(innerWidth, innerHeight, false); renderer.render(scene, camera); });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(20, W / H, 1, 30);
camera.position.set(0, UNITS / 2 - 0.1, UNITS / 2 / Math.tan(THREE.MathUtils.degToRad(10)));
addLights(scene);

let hero, settings = { voice: true, roam: true }, song = null, busyUntil = 0, lastTouch = Date.now(), held = false, energy = 1;
const person = () => hero.config.species === 'person', headY = () => (person() ? 246 : 300); // where the face is
const after = (s) => { busyUntil = Math.max(busyUntil, performance.now() + s * 1000); };
const wake = () => { lastTouch = Date.now(); };

function setCharacter(config) {
  sendHome(); if (game) endGame();
  if (hero) { scene.remove(hero.group); hero.dispose(); }
  hero = createCharacter(config); hero.config = config;
  scene.add(hero.group);
  act('wave', 2);
}
function act(action, seconds = 4) {
  if (!ACTIONS.includes(action)) return;
  if (action !== 'walk') { api.walk(0); hero.setFacing(0); }
  if (action !== 'sing') stopSong();
  hero.play(action); busyUntil = 0; after(seconds); // a new action replaces the old one's time
}

// Games: ball (keep it up together), follow (chases the cursor), peekaboo (hides behind the taskbar).
const BALL = 0.24, ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL, 24, 16), new THREE.MeshStandardMaterial({ color: 0xff5d73, roughness: 0.35 }));
const stripe = new THREE.Mesh(new THREE.TorusGeometry(BALL * 0.99, 0.035, 8, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
ballMesh.add(stripe); ballMesh.visible = false; scene.add(ballMesh);
let game = null, lower = 0;
const friend = { get points() { return Number(localStorage.friend) || 0; }, add(n) {
  const level = () => Math.floor(Math.sqrt(this.points / 10)), before = level();
  localStorage.friend = this.points + n;
  if (level() > before) { act('love', 3); say(`Friendship level ${level()}! You're my favourite human.`); }
} };
function endGame() { game = null; ballMesh.visible = false; busyUntil = 0; api.walk(0); hero.setFacing(0); }
function startGame(name) {
  endGame(); stopSong(); openChat(false); wake(); after(120); energy = Math.max(0, energy - 0.05);
  if (name === 'ball') { game = { name, x: 0, y: 3, vx: 0.35, vy: 1, score: 0 }; ballMesh.visible = true; hero.play('idle'); say('Click the ball! Don\'t let it touch the floor!', { silent: true }); }
  if (name === 'follow') { game = { name, until: Date.now() + 30000 }; say('Wherever you go, I go!', { silent: true }); }
  if (name === 'peekaboo') { game = { name, until: Date.now() + 9000 }; hero.play('peek'); say('You can\'t see me...', { silent: true }); }
}
function found() { endGame(); act('laugh', 2.5); say('Peekaboo! You found me!'); friend.add(2); }
function kickBall(byUser) { game.vy = 3.4; game.vx = byUser ? -game.x * 0.7 + (Math.random() - 0.5) * 0.5 : (Math.random() - 0.5) * 2.4; game.score++; if (!byUser) { hero.play('catch'); after(120); } }
function updateGame(dt) {
  const hide = game?.name === 'peekaboo' ? (person() ? 0.95 : 1.22) : 0;
  lower += (hide - lower) * Math.min(1, dt * 7); hero.group.position.y = -lower;
  if (game?.name !== 'ball') return;
  game.vy -= 4.6 * dt; game.x += game.vx * dt; game.y += game.vy * dt;
  if (Math.abs(game.x) > 1.15) { game.x = Math.sign(game.x) * 1.15; game.vx *= -0.8; }
  if (game.vy < 0 && game.y < 2 + BALL && game.y > 1.6 && Math.abs(game.x) < 0.5) kickBall(false);
  ballMesh.position.set(game.x, game.y, 0.5); ballMesh.rotation.z -= game.vx * dt * 3; ballMesh.rotation.x += dt * 2;
  if (game.y < BALL) {
    const { score } = game, best = Number(localStorage.best) || 0;
    endGame(); friend.add(Math.min(5, score));
    if (score > best) { localStorage.best = score; act('dance', 4); say(`${score} touches! New record!`); } else { act('sad', 2); say(`Aww! ${score} touches. Our best is ${best}. Again?`); }
  }
}
function followCursor() {
  if (Date.now() > game.until) { endGame(); act('love', 2.5); say('That was fun! My tiny legs need a break.'); return; }
  const d = mouse.x - W / 2, dir = Math.abs(d) < 110 ? 0 : Math.sign(d);
  if (dir === game.dir) return;
  game.dir = dir; hero.play(dir ? 'walk' : 'love'); hero.setFacing(dir); api.walk(dir);
}

function stopSong() { const s = song; song = null; s?.stop(); hero?.setMouth(0); }
function perform(action) {
  wake();
  if (action === 'power') return api.power();
  if (action === 'jam') return api.music(true);
  if (action === 'idle' && senses.music) api.music(false);
  if (action === 'sing' && music?.state.loud > 0.5) { singNext = true; return startJam(); }
  if (action === 'bigger' || action === 'smaller') return api.resize(action === 'bigger' ? 1 : -1);
  if (['ball', 'follow', 'peekaboo'].includes(action)) return startGame(action);
  if (game) endGame();
  if (action === 'sing') {
    act('sing', 60); stopSong(); hero.play('sing'); hush();
    const pick = SONGS[Math.floor(Math.random() * SONGS.length)];
    say(`♪ ${pick.title} ♪\nWant a real song? Say "dance to my music" and play anything.`, { silent: true });
    const mine = playSong(pick.id, { volume: 0.35, onNote: (o) => { hero.setMouth(o); if (Math.random() < 0.25) pop('♪'); }, onEnd: () => { if (song === mine) { song = null; busyUntil = 0; hero.setMouth(0); hero.play('idle'); } } });
    song = mine;
  } else {
    if (action === 'eat') { energy = Math.min(1, energy + 0.4); friend.add(1); pop('🍪'); hero.setMood('happy'); }
    act(action, { sleep: 60, dance: 10, sit: 12 }[action] ?? 4);
  }
}
function pop(symbol) {
  const s = document.createElement('span');
  s.textContent = symbol; s.style.left = `${(120 + Math.random() * 110) * S}px`; s.style.top = `${(230 + Math.random() * 40) * S}px`;
  s.addEventListener('animationend', () => s.remove()); $('fx').append(s);
}

// Dancing and singing along to whatever this PC plays. The dance runs faster or slower so that its steps land on the beat.
let music = null, jamming = false, singNext = false, danced = 0, turnAt = 0, calmSince = 0;
function startJam() { jamming = true; turnAt = 0; busyUntil = 0; api.walk(0); hero.setFacing(0); stopSong(); }
function endJam() { if (!jamming) return; jamming = false; hero.setMouth(0); if (['dance', 'sing'].includes(hero.action)) hero.play('idle'); }
async function setMusic(on) {
  if (!on) { endJam(); music?.close(); music = null; return say('I stopped listening to the music.', { silent: true }); }
  try { const opened = await openMusic(); if (senses.music) { music = opened; say('Play any song on this PC: YouTube, Spotify, anything. I will dance and sing along!', { silent: true }); } else opened.close(); }
  catch (e) { console.error(e); api.music(false); say('I cannot hear the sound of this PC.', { silent: true }); }
}
/** Seconds of movement to show for dt seconds of time. */
function jam(dt) {
  if (!music) return dt;
  const { found, loud, voice } = music.state, clear = found?.sure > 0.5, free = !game && !held && !song && !guest && !speaking() && $('chat').hidden && !['think', 'sleep', 'held'].includes(hero.action);
  if (!jamming) { calmSince = loud > 0.8 && clear && free && performance.now() > busyUntil - 3000 ? calmSince + dt : 0; if (calmSince > 1) startJam(); return dt; }
  if (loud < 0.25 || !free || (turnAt && !['dance', 'sing'].includes(hero.action))) { endJam(); calmSince = 0; return dt; }
  wake(); after(1); turnAt -= dt;
  if (turnAt <= 0) { const next = singNext || hero.action === 'dance' ? 'sing' : 'dance'; singNext = false; hero.play(next); danced = 0; turnAt = next === 'dance' ? 20 : 12; pop('♪'); }
  if (hero.action === 'sing') hero.setMouth(voice);
  const step = dt * (found ? Math.min(1.8, Math.max(0.5, danceRate(found, danced))) : 1); danced += step; if (Math.random() < dt * 0.7) pop('♪');
  return step;
}
// The superpower runs in its own window over the whole screen; the hero stands in front of it.
api.onPower((kit) => { wake(); if (!kit) { act('love', 2.6); return; } if (game) endGame(); act('angry', 2); after(4); say(POWERS[kit].line); });

// Speech: a bubble, plus a natural voice made on this computer (src/voice.mjs). Languages without one use the Windows voice.
let hideTimer, spoken = Date.now(), lastText = ''; // ids keep rising, also after a reload
const speaker = createSpeaker({ onMouth: (o) => (speaker.who ?? hero)?.setMouth(o), onEnd: () => hero?.setTalking(false) });
const speaking = () => speaker.speaking || speechSynthesis.speaking;
const hush = () => { api.speak({ stop: true }); speaker.stop(); speechSynthesis.cancel(); hero?.setTalking(false); };
function say(text, { silent = false, lang, who = hero } = {}) {
  if (!text) return;
  $('bubble').textContent = text; $('bubble').hidden = false; $('bubble').scrollTop = 0;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { $('bubble').hidden = true; }, Math.min(4000 + text.length * 70, 25000));
  if (silent) return;
  if (!settings.voice) { hero.setTalking(true); setTimeout(() => hero.setTalking(false), Math.min(text.length * 45, 5000)); return; }
  hush();
  const voice = voiceOf(who.config); speaker.who = who; speaker.room = voice.room;
  lastText = text; api.speak({ id: ++spoken, text, voice, lang });
}
function oldVoice(text) { // the voice that comes with Windows
  const u = new SpeechSynthesisUtterance(text.replace(/[`*_#]|\p{Extended_Pictographic}/gu, '').slice(0, 400));
  const voices = speechSynthesis.getVoices().filter((v) => v.localService);
  u.voice = voices.find((v) => v.lang === 'en-IN') ?? voices.find((v) => v.lang.startsWith('en')) ?? null;
  u.pitch = person() ? 1.05 : 1.6; u.rate = 1.08;
  u.onstart = () => hero.setTalking(true); u.onend = u.onerror = () => hero.setTalking(false);
  speechSynthesis.speak(u);
}
api.onVoice((m) => {
  if (m.error) { const now = speaker.speaking; if (m.error === 'stopped') { if (now) speaker.stop(); return; } console.error(m.error); speaker.stop(); if (m.id === spoken && !now) oldVoice(lastText); return; }
  if (m.id === spoken) speaker.push(m);
});
api.onNotice((text) => say(text, { silent: true })); api.onQuick((text) => ask(text));

// A friend visits: two heroes side by side, taking turns.
let guest = null, visit = 0;
function sendHome() { visit++; if (!guest) return; scene.remove(guest.group); guest.dispose(); guest = null; hero.group.position.x = 0; busyUntil = 0; }
api.onDuo(async ({ friend: config, lines }) => {
  sendHome(); if (game) endGame(); stopSong(); openChat(false);
  const mine = visit, pause = (ms) => new Promise((r) => setTimeout(r, ms));
  guest = createCharacter(config); guest.config = config; await guest.ready; if (mine !== visit) return;
  scene.add(guest.group); act('wave', 200); guest.play('wave'); hero.group.position.x = -0.68; guest.group.position.x = 0.68; hero.lookAt(0.8, 0); guest.lookAt(-0.8, 0);
  await pause(1500);
  for (const { who, name, text, action } of lines) {
    if (mine !== visit || !guest) return;
    const talker = who === 'a' ? hero : guest, other = who === 'a' ? guest : hero;
    wake(); after(60); talker.play(['ball', 'follow', 'peekaboo', 'walk', 'sing'].includes(action) || !ACTIONS.includes(action) ? 'idle' : action); other.play('idle');
    say(`${name}: ${text}`, { silent: true }); if (settings.voice) { say(text, { who: talker }); $('bubble').textContent = `${name}: ${text}`; }
    await pause(1200); const until = Date.now() + 20000; while (speaking() && Date.now() < until) await pause(150);
    await pause(settings.voice ? 500 : 1500 + text.length * 45);
  }
  if (mine === visit) { guest?.play('wave'); await pause(1800); if (mine === visit) sendHome(); }
});

// Chat
function openChat(on = true) { $('chat').hidden = !on; wake(); if (on) { api.focus(); $('text').focus(); } else checkMouse(); }
let streamed = '';
$('chat').addEventListener('submit', (e) => { e.preventDefault(); const text = $('text').value.trim(); $('text').value = ''; if (text) ask(text); });
async function ask(text, spoken = false) { // spoken: the language that was heard
  sendHome();
  streamed = ''; wake(); act('think', 60);
  say(spoken ? `You said: "${text}"` : 'Hmm...', { silent: true });
  let r; try { r = asksToBeSeen(text) ? await showMe(text, spoken) : await api.ask(text, spoken); } catch { r = { text: 'Something went wrong. Try again?', action: 'sad' }; }
  wake();
  if (!song && hero.action === 'think') act('idle', 1); // anything else is an action that was just asked for
  if (r.action && !(r.action === 'sing' && song)) perform(r.action);
  if (r.text) say(r.text, { silent: !!song, lang: r.lang });
}

// Camera. The hero looks back at the person and reacts to a few signs. A sign never approves anything.
let eyes = null, cursorAt = 0;
const REACT = { arrived: 'wave', returned: 'wave', left: 'idle', smile: 'love', yawn: 'yawn', wave: 'wave', thumbs_up: 'jump', peace: 'laugh', heart: 'love', too_close: 'think', slouch: 'stretch', break: 'stretch', company: 'wave' };
function onEvent({ type }) {
  wake();
  if (type === 'open_palm') { stopSong(); hush(); return act('idle', 3); } // a raised palm means "stop talking"
  if (game || held || song || hero.action === 'think' || !$('chat').hidden || speaking()) return;
  act(REACT[type] ?? 'idle', 2.5); if (type === 'heart') pop('❤');
  say(cameraLine(type, settings.speech === 'hi'));
}
const onState = ({ people, x, y }) => { if (people && !game && performance.now() - cursorAt > 1500) hero.lookAt(x, y); };
async function setCamera(on) {
  if (!on) { eyes?.close(); eyes = null; return say('Camera closed. I can\'t see you now.', { silent: true }); }
  try {
    const opened = await openCamera({ onState, onEvent, onEnd: (why) => { console.error(why); eyes = null; api.cam(false); } });
    if (senses.cam) { eyes = opened; say('I can see you! Only on this computer, and I keep no pictures.', { silent: true }); } else opened.close();
  } catch (e) { console.error(e); api.cam(false); say('I could not open the camera. Is one connected, free, and allowed in Windows settings?', { silent: true }); }
}
async function showMe(text, spoken) {
  if (!eyes) return { text: 'My camera is closed, so I can\'t see you. Click the camera button first, then ask me again.' };
  return api.see(text, await eyes.snapshot(), spoken);
}

// Microphone, camera and screen watching. The buttons glow red while on, and all are off at every start.
let microphone = null, senses = { mic: false, watch: false, cam: false, music: false }, heardAt = 0;
const buttons = { mic: ['mic', 'I am listening. Click to mute.', 'Microphone is off. Click to talk.'], eye: ['watch', 'I can see your screen. Click to stop.', 'Screen watching is off.'], cam: ['cam', 'I can see you. Click to close the camera.', 'Camera is off. Click to let me see you.'] };
async function setSenses(next) {
  const { mic, watch, cam } = senses, danceNow = senses.music; senses = next;
  for (const [id, [key, on, off]] of Object.entries(buttons)) { $(id).setAttribute('aria-pressed', !!next[key]); $(id).title = next[key] ? on : off; }
  if (next.watch !== watch) say(next.watch ? 'My eyes are open! I look at your screen now and then, only on this computer.' : 'Eyes closed. I can\'t see your screen now.', { silent: true });
  if (next.cam !== cam) setCamera(next.cam);
  if (next.music !== danceNow) setMusic(next.music);
  if (next.mic === mic) return;
  if (!next.mic) { microphone?.close(); microphone = null; $('mic').classList.remove('hearing'); say('Muted. I can\'t hear you now.', { silent: true }); return; }
  try {
    const opened = await openMicrophone({
      isBusy: () => { if (speaking() || song || jamming) heardAt = performance.now(); return performance.now() - heardAt < 400; },
      onStart: () => { $('mic').classList.add('hearing'); wake(); },
      onSentence: async (audio) => {
        $('mic').classList.remove('hearing'); if (!audio) return;
        const { text = '', lang, error } = await api.hear(audio);
        if (!senses.mic) return;
        if (error) return say('My ears are not working. If this is the first time, check the internet and try again.', { silent: true });
        if (!isNoise(text)) await ask(text, lang ?? 'en');
      },
    });
    if (senses.mic) { microphone = opened; say('I\'m listening! Just talk to me.', { silent: true }); } else opened.close();
  } catch (e) { console.error(e); api.mic(false); say('I could not open the microphone. Is one connected, and allowed in Windows settings?', { silent: true }); }
}
api.onSenses(setSenses);
$('mic').addEventListener('click', () => api.mic(!senses.mic)); $('eye').addEventListener('click', () => api.watch(!senses.watch)); $('cam').addEventListener('click', () => api.cam(!senses.cam));
$('bolt').addEventListener('click', () => api.power()); $('bigger').addEventListener('click', () => api.resize(1)); $('smaller').addEventListener('click', () => api.resize(-1)); $('more').addEventListener('click', () => api.menu());
addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); api.resize(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { openChat(false); stopSong(); hush(); } });

// Mouse. The window ignores the mouse except over the character, bubble and chat box, so the desktop stays usable.
// ponytail: an ellipse stands in for the exact outline; raycast if clicks near ears or tail feel off.
let over = false, mouse = { x: -1, y: -1 }, down = null, strokes = 0, lastX = 0;
const onHero = (x, y) => ((x - W / 2) / (person() ? 66 : 88)) ** 2 + ((y - 342) / 132) ** 2 < 1;
const onBall = (x, y) => game?.name === 'ball' && Math.hypot(x - (W / 2 + game.x * H / UNITS), y - (H - (game.y + 0.1) * H / UNITS)) < 44;
const onNose = (x, y) => Math.abs(x - W / 2) < 22 && Math.abs(y - headY()) < 18;
const onUi = (x, y) => ['chat', 'bubble', 'tools'].some((id) => { const b = $(id); if (b.hidden || (id === 'tools' && !toolsOn && !senses.mic && !senses.watch && !senses.cam)) return false; const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
let toolsOn = false, toolsTimer;
function checkMouse() {
  const x = mouse.x / S, y = mouse.y / S, near = onHero(x, y), now = held || !!down || near || onBall(x, y) || onUi(mouse.x, mouse.y);
  if (near || (now && toolsOn)) { toolsOn = true; $('tools').classList.add('on'); clearTimeout(toolsTimer); toolsTimer = setTimeout(() => { toolsOn = false; $('tools').classList.remove('on'); }, 2500); }
  if (now !== over) { over = now; api.setMouse(now); } }
api.onCursor((p) => { if (!hero) return; mouse = p; cursorAt = performance.now(); checkMouse(); hero.lookAt(THREE.MathUtils.clamp((p.x / S - W / 2) / 500, -1, 1), THREE.MathUtils.clamp((headY() - p.y / S) / 400, -1, 1)); });

const stage = $('stage');
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const x = e.clientX / S, y = e.clientY / S;
  if (onBall(x, y)) { kickBall(true); pop('✨'); return; }
  if (!onHero(x, y)) return;
  if (game?.name === 'peekaboo') return found();
  stage.setPointerCapture(e.pointerId); down = { x: e.screenX, y: e.screenY, nose: onNose(x, y) }; wake();
});
stage.addEventListener('pointermove', (e) => {
  if (down && !held && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 6) { held = true; endGame(); stopSong(); hero.setFacing(0); hero.play('held'); api.drag(true); }
  if (!down && !game && onHero(e.clientX / S, e.clientY / S)) {
    strokes += Math.abs(e.clientX - lastX);
    if (strokes > 420) { // stroke the head for love, the belly for tickles
      const belly = e.clientY / S > headY() + 45; strokes = 0; wake(); friend.add(1); hero.setMood('excited');
      if (!song) act(belly ? 'tickle' : 'love', 2.5);
      for (let i = 0; i < 4; i++) setTimeout(pop, i * 120, belly ? '😆' : '❤');
    }
  }
  lastX = e.clientX;
});
const drop = () => { if (!down) return; const wasHeld = held, { nose } = down; down = null; held = false; if (wasHeld) api.drag(false); else if (nose) { act('boop', 1.8); pop('💫'); friend.add(1); } else openChat($('chat').hidden); checkMouse(); };
stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop); stage.addEventListener('lostpointercapture', drop);
stage.addEventListener('contextmenu', (e) => { e.preventDefault(); wake(); api.menu(); });
setInterval(() => { strokes *= 0.5; }, 1000);

api.onPhysics((ev) => {
  if (ev === 'shaken') { act('dizzy', 3); say('Whoaaa, the world is spinning!', { silent: true }); }
  if (ev === 'landed') act('jump', 1.2);
  if (ev === 'edge') { act('idle', 1); }
});

// What it does when nobody is asking for anything.
function live() {
  if (game?.name === 'follow') return followCursor();
  if (game?.name === 'peekaboo' && Date.now() > game.until) { endGame(); act('jump', 2); say('Peekaboo! I was right here!'); return; }
  if (game || held || song || jamming || performance.now() < busyUntil || !$('chat').hidden) return;
  if (hero.action === 'walk') act('idle', 1);
  energy = Math.max(0, energy - 0.004);
  const idleMin = (Date.now() - lastTouch) / 60000;
  if (idleMin > 10 || energy < 0.1) { if (hero.action !== 'sleep') { hero.setMood('sleepy'); act('sleep', 60); } energy = Math.min(1, energy + 0.05); return; }
  hero.setMood(energy > 0.4 ? 'happy' : 'sleepy');
  const roll = Math.random();
  if (settings.roam && !calm.matches && roll < 0.4) { const dir = Math.random() < 0.5 ? -1 : 1; act('walk', 2 + Math.random() * 4); hero.setFacing(dir); api.walk(dir); }
  else if (roll < 0.6) act('sit', 8 + Math.random() * 8);
  else if (roll < 0.66 && !calm.matches) act('dance', 5);
  else if (roll < 0.72) act('spin', 2);
  else if (roll < 0.78) act('wave', 2);
  else if (roll < 0.82) act('stretch', 3);
  else if (roll < 0.86 || (roll < 0.95 && new Date().getHours() < 5)) act('yawn', 2.5);
  else act('idle', 5 + Math.random() * 8);
}
setInterval(live, 1000);

// 30 frames a second is plenty, and 10 while asleep: this is most of the battery saving.
let last = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const gap = hero.action === 'sleep' ? 100 : 33;
  if (ms - last < gap - 4) return;
  const dt = Math.min((ms - last) / 1000, 0.12); last = ms;
  updateGame(dt); hero.update(jam(dt), ms / 1000); guest?.update(dt, ms / 1000);
  renderer.render(scene, camera);
}

const boot = await api.getConfig();
settings = boot.settings; setCharacter(boot.character);
api.onCharacter(setCharacter); api.onSettings((s) => { settings = s; if (!s.voice) hush(); });
// A document dropped on the hero becomes a universe.
addEventListener('dragover', (e) => { e.preventDefault(); });
addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { act('catch', 1.5); say(`Yum, ${f.name}! Let me read it.`); api.dropFile(f); } });
api.onNarrate((text) => { wake(); say(text); });
api.onNotify((text) => { wake(); if (!song) act('jump', 2); say(text); }); api.onPerform(perform); api.onChat(() => openChat(true));
api.onToken((t) => { streamed += t; say(streamed, { silent: true }); });
requestAnimationFrame(frame);
navigator.getBattery?.().then((b) => {
  const check = () => { if (!b.charging && b.level <= 0.2) { act('sad', 3); say(`Battery is at ${Math.round(b.level * 100)}%. Feed the laptop, please!`); } };
  b.addEventListener('chargingchange', () => { if (b.charging) { act('love', 2.5); say('Yum, electricity!', { silent: true }); } });
  let warned = false; b.addEventListener('levelchange', () => { if (b.level > 0.25) warned = false; else if (!warned && b.level <= 0.2) { warned = true; check(); } }); check();
});
setTimeout(() => say(`Hi, I'm ${hero.config.name}! Click me to chat.`), 900);

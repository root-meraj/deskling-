import { app, BrowserWindow, Menu, Tray, ipcMain, clipboard, dialog, nativeImage, screen, globalShortcut, session, desktopCapturer, powerMonitor, shell, utilityProcess } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createBody } from './body.js';
import { asksToLook, createBrain, eyesClosed } from './brain.js';
import { createTools } from './tools.js';
import { BRAINS, pull } from './setup.js';
import { understand } from './visual.js';
import { createMind, langName, languageOf } from './mind.js';
import { cleanCharacter, cleanSettings, loadConfig, saveConfig, SPOKEN } from './config.js';
import { PRESETS } from '../renderer/presets.js';
import { powerName, powerOf } from '../renderer/powers.js';
import { CAMERA_RULES } from '../renderer/camera-lines.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = (name) => path.join(root, 'renderer', name);
const SIZE = { width: 360, height: 480 };
const SHORTCUT = 'Control+Shift+Space';

if (process.env.DESKLING_DATA) app.setPath('userData', process.env.DESKLING_DATA); // used by tests
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start);

let pet, studio, tray, cfg, brain, mind, tools, body, quitting = false, busy = false;
const senses = { mic: false, watch: false, cam: false, music: false }; // all start switched off every time, and are never saved
const scaled = () => { const s = cfg.settings.size; return { width: Math.round(SIZE.width * s), height: Math.round(SIZE.height * s) }; };
const file = () => path.join(app.getPath('userData'), 'config.json');
// Downloaded ears and voices. They live with the settings, so updates keep them; a source folder that already has them keeps using its own.
const models = () => path.join(['Xenova', 'voices'].some((d) => fs.existsSync(path.join(root, 'models', d))) ? root : app.getPath('userData'), 'models');
const presets = PRESETS.map(cleanCharacter).filter(Boolean);
const all = () => [...presets, ...cfg.saved];
const current = () => all().find((c) => c.id === cfg.current) ?? presets[0];
const toPet = (channel, data) => { if (pet && !pet.isDestroyed()) pet.webContents.send(channel, data); };

function secureWindow(opts, name) {
  const win = new BrowserWindow({
    show: false, autoHideMenuBar: true, ...opts,
    webPreferences: { preload: path.join(root, 'src', 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const url = pathToFileURL(page(name)).href;
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, to) => { if (to !== url) e.preventDefault(); });
  win.loadFile(page(name));
  return win;
}

// Only the named windows may use a channel, so the studio can never answer an approval.
function handle(channel, windows, fn) {
  ipcMain.handle(channel, (e, ...args) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win || e.senderFrame !== e.sender.mainFrame || !windows().includes(win)) throw new Error('Not allowed');
    return fn(...args);
  });
}

function start() {
  // The only permissions ever given: microphone and camera, for the character's window, each while its own button is on.
  const sharing = (wc) => (!!power && wc === power.webContents) || (!!pet && wc === pet.webContents && senses.music); // a power sees the screen, dancing hears the PC
  const allowed = (wc, permission, types) => (permission === 'display-capture' && sharing(wc)) || (!!pet && wc === pet.webContents && permission === 'media' && types?.length > 0 && types.every((t) => (t === 'audio' && senses.mic) || (t === 'video' && senses.cam)));
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => cb(allowed(wc, permission, details.mediaTypes)));
  session.defaultSession.setPermissionCheckHandler((wc, permission, _origin, details) => allowed(wc, permission, [details.mediaType]));
  session.defaultSession.setDisplayMediaRequestHandler(async (request, give) => {
    const wc = [power, pet].find((w) => w && !w.isDestroyed() && w.webContents.mainFrame === request.frame)?.webContents;
    if (!wc || !sharing(wc)) return give(null);
    const { id } = screen.getDisplayNearestPoint({ x: body.x, y: body.y }), sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
    give({ video: sources.find((s) => s.display_id === String(id)) ?? sources[0], ...(request.audioRequested && { audio: 'loopback' }) });
  });
  // The windows never need the internet, so they cannot reach it, whatever a library inside them tries.
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|blob|data|devtools):/.test(d.url) }));
  const first = !fs.existsSync(file());
  cfg = loadConfig(file(), presets);
  if (first) saveConfig(file(), cfg);
  createPet();
  tools = createTools({ confirm, notify: (text) => toPet('notify', String(text)), perform: (action) => toPet('perform', String(action)), visualize: (doc, said) => { visualize(doc, said).catch(console.error); },
    clipboard, mail: () => cfg.settings.mail, country: () => cfg.settings.country });
  mind = createMind({ file: path.join(app.getPath('userData'), 'mind.json'), readClipboard: () => clipboard.readText(), writeClipboard: (text) => clipboard.writeText(text),
    notify: (text, { action } = {}) => { toPet('notify', text); if (action) toPet('perform', action); } });
  brain = createBrain({ tools, mind, model: cfg.settings.model });
  wire();
  makeTray();
  setInterval(glance, 20000);
  if (first) setTimeout(() => setUpBrain(false), 5000); // asked once; later it is in the Brain menu
  for (const e of ['lock-screen', 'suspend']) powerMonitor.on(e, () => { setMic(false); setWatch(false); setCam(false); setMusic(false); power?.destroy(); });
  globalShortcut.register(SHORTCUT, openChat);
  app.on('second-instance', openChat);
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => { quitting = true; setMic(false); mouth?.kill(); mind.stop(); brain.unload?.()?.catch?.(() => {}); });
}

function createPet() {
  const area = screen.getPrimaryDisplay().workArea;
  cfg.settings.size = Math.min(cfg.settings.size, area.height / SIZE.height);
  const size = scaled();
  body = createBody({ ...size, x: area.x + area.width - size.width - 60, y: area.y + area.height - size.height });
  pet = secureWindow({
    ...size, x: body.x, y: body.y, transparent: true, frame: false, resizable: false, maximizable: false, minimizable: false,
    fullscreenable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, title: 'Deskling',
  }, 'pet.html');
  pet.setAlwaysOnTop(true, 'floating');
  pet.setIgnoreMouseEvents(true, { forward: true });
  pet.once('ready-to-show', () => pet.showInactive());
  pet.on('close', (e) => { if (!quitting) { e.preventDefault(); pet.hide(); } });
  pet.webContents.on('render-process-gone', () => { if (!quitting) pet.reload(); });

  let last = Date.now(), seen = '', grip = { x: 0, y: 0 };
  const tick = () => {
    if (quitting || pet.isDestroyed()) return;
    const now = Date.now(), dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (pet.isVisible()) {
      const cursor = screen.getCursorScreenPoint();
      const where = `${cursor.x},${cursor.y},${body.x},${body.y}`;
      if (where !== seen) { seen = where; toPet('cursor', { x: cursor.x - body.x, y: cursor.y - body.y }); }
      if (body.moving) {
        const at = body.held ? cursor : { x: body.x + scaled().width / 2, y: body.y + scaled().height / 2 };
        for (const ev of body.step(dt, screen.getDisplayNearestPoint(at).workArea, now, cursor, grip)) toPet('physics', ev);
        place(); // setBounds, not setPosition: keeps the size right on scaled displays
      }
    }
    setTimeout(tick, body.moving ? 16 : 100);
  };
  tick();
  pet.grab = () => { const c = screen.getCursorScreenPoint(); grip = { x: c.x - body.x, y: c.y - body.y }; body.grab(); };
  screen.on('display-metrics-changed', () => body.drop());
  screen.on('display-removed', () => body.drop());
}

const place = () => pet.setBounds({ x: body.x, y: body.y, ...scaled() });
function setSize(size) {
  const area = screen.getDisplayNearestPoint({ x: body.x, y: body.y }).workArea;
  setSettings({ size: Math.min(size, area.height / SIZE.height) });
  const { width, height } = scaled(); body.resize(width, height, area); place();
}

// Listening. The speech model lives in its own process, which ends when the microphone is muted.
let ears, waiting = new Map(), nextId = 1;
const tellSenses = () => toPet('senses', senses);
function setMic(on) {
  if (on === senses.mic) return senses;
  senses.mic = on;
  if (on) {
    const child = ears = utilityProcess.fork(path.join(root, 'src', 'ears.mjs'), [models()], { serviceName: 'Deskling ears', execArgv: ['--expose-gc'] });
    child.on('message', ({ id, text, lang, error, progress }) => {
      if (progress !== undefined) { if (progress < 100) toPet('notify', `Getting my ears ready (only once): ${progress}%`); return; }
      waiting.get(id)?.(error ? { error } : { text, lang }); waiting.delete(id);
    });
    child.on('exit', () => { if (ears === child) { ears = null; for (const done of waiting.values()) done({ error: 'stopped' }); waiting.clear(); if (senses.mic) { senses.mic = false; tellSenses(); } } });
    child.postMessage({ id: 0 }); // load now, so the first sentence is quick
  } else { ears?.kill(); }
  tellSenses();
  return senses;
}
function hear(audio) {
  if (!senses.mic || !ears || !(audio instanceof Float32Array) || audio.length > 16000 * 20 || waiting.size > 2) return { text: '' };
  const id = nextId++;
  return new Promise((done) => { waiting.set(id, done); ears.postMessage({ id, audio, languages: mind.languages ?? (cfg.settings.speech === 'auto' ? SPOKEN : [cfg.settings.speech]), exact: !!mind.languages }); });
}

// Speaking. The voices live in their own process too, started by the first sentence. It drops unused voices by itself.
let mouth;
function speak(job) {
  if (!job || job.stop) { mouth?.postMessage({ stop: true }); return; }
  const { id, text, voice, lang } = job, num = (k) => Number(voice?.[k]) || 1;
  if (!cfg.settings.voice || !Number.isInteger(id) || typeof text !== 'string' || !text.trim()) return;
  if (!mouth) {
    const child = mouth = utilityProcess.fork(path.join(root, 'src', 'voice.mjs'), [path.join(models(), 'voices')], { serviceName: 'Deskling voice', execArgv: ['--expose-gc'] });
    child.on('message', (m) => { if (m.progress !== undefined) { if (m.progress < 100) toPet('notice', `Learning to speak ${SPOKEN.includes(m.language) ? langName(m.language) : "a new language"} (only once): ${Math.round(m.progress)}%`); } else toPet('voice', m); });
    child.on('exit', () => { if (mouth === child) { mouth = null; toPet('voice', { id: Number.MAX_SAFE_INTEGER, error: 'stopped' }); } });
  }
  mouth.postMessage({ id, text: text.slice(0, 1200), voice: { speaker: Number(voice?.speaker) || 0, sex: voice?.sex === 'male' ? 'male' : 'female', tempo: num('tempo'), tune: num('tune'), speed: num('speed'), pitch: num('pitch') }, language: SPOKEN.includes(String(lang).slice(0, 2)) ? String(lang).slice(0, 2) : 'en', light: cfg.settings.light });
}

// Watching. One small picture is taken, shown to the local model and forgotten. Nothing is written to disk or sent away.
let glanceAt = 0;
function setWatch(on) {
  if (on === senses.watch) return senses;
  senses.watch = on; glanceAt = Date.now() + 8000; tellSenses();
  return senses;
}

// Seeing the person. The pet window reads the camera itself; a picture comes here only when the person asks to be looked at.
function setCam(on) {
  if (on !== senses.cam) { senses.cam = on; tellSenses(); }
  return senses;
}
// Hearing the music this PC plays, to dance to it.
function setMusic(on) {
  if (on !== senses.music) { senses.music = on; tellSenses(); }
  return senses;
}

// A superpower: a window over the whole screen with a live picture of the screen, which ends by itself. See renderer/power.js.
let power = null, powerKit = '';
function usePower() {
  if (power) return power.webContents.send('power-stop');
  powerKit = powerOf(current());
  const { bounds } = screen.getDisplayNearestPoint({ x: body.x, y: body.y });
  const win = power = secureWindow({ ...bounds, transparent: true, frame: false, resizable: false, movable: false, minimizable: false, skipTaskbar: true, hasShadow: false, focusable: false, alwaysOnTop: true, title: 'Deskling power' }, 'power.html');
  win.setAlwaysOnTop(true, 'floating'); win.setOpacity(0); win.setIgnoreMouseEvents(true); // invisible until the picture is there
  for (const w of [win, pet]) w.setContentProtection(true); // the hero and its power are left out of the picture they play with
  win.showInactive(); pet.moveTop();
  const stop = () => { if (!win.isDestroyed()) win.webContents.send('power-stop'); }, late = setTimeout(() => win.destroy(), 60000); // never longer than a minute
  globalShortcut.register('Escape', stop);
  win.webContents.on('render-process-gone', () => win.destroy());
  win.on('closed', () => { clearTimeout(late); globalShortcut.unregister('Escape'); power = null; if (!pet.isDestroyed()) { pet.setContentProtection(false); toPet('power', null); } });
}
function powerReady() {
  if (cfg.settings.film) for (const w of [power, pet]) w.setContentProtection(false); // screen recorders can film it; the picture stands still then
  power.setIgnoreMouseEvents(false); power.setOpacity(1); pet.moveTop(); toPet('power', powerKit);
}

// A document as a universe. See src/visual.js for the understanding and renderer/world.js for the picture. Nothing of it is kept.
let world = null, news = {};
const DOCS = ['pdf', 'docx', 'pptx', 'txt', 'md', 'csv', 'json', 'log', 'png', 'jpg', 'jpeg', 'bmp', 'webp'];
async function visualize(doc, said = '') {
  if (world) return world.focus();
  if (!doc) { [doc] = (await dialog.showOpenDialog({ title: 'Which document shall I turn into a universe?', properties: ['openFile'], filters: [{ name: 'Documents', extensions: DOCS }] })).filePaths; if (!doc || world) return; }
  if (!DOCS.includes(path.extname(doc).slice(1).toLowerCase())) return toPet('notify', 'I can visualize PDF, Word, PowerPoint, CSV, text and picture files. That one is something else.');
  const { workArea: a } = screen.getDisplayNearestPoint({ x: body.x, y: body.y }), { width } = scaled(), right = body.x + width / 2 > a.x + a.width / 2; // the hero stands beside it
  const w = Math.max(Math.round(a.width * 0.6), Math.min(a.width, right ? body.x - a.x : a.x + a.width - body.x - width));
  const win = world = secureWindow({ x: right ? a.x : a.x + a.width - w, y: a.y, width: w, height: a.height, minWidth: 760, minHeight: 520, title: 'Document universe', backgroundColor: '#05060d' }, 'world.html');
  const tell = (m) => { news = { accent: current().colors.accent, ...m }; if (!win.isDestroyed()) win.webContents.send('world', news); };
  tell({ text: `Reading ${path.basename(doc)}...` });
  win.once('ready-to-show', () => win.show()); win.on('closed', () => { world = null; news = {}; });
  try {
    const text = await tools.read(doc);
    if (win.isDestroyed()) return;
    const plan = await understand(text, { name: path.basename(doc), lang: languageOf(said, { language: mind.language }), onStep: (i, n) => tell({ text: n > 1 ? `Understanding part ${i + 1} of ${n}...` : 'Understanding it...' }),
      complete: (...x) => { if (win.isDestroyed()) throw new Error('closed'); return brain.complete(...x); } });
    tell(plan ? { plan } : { text: 'I found no readable text in this document.' });
  } catch (e) {
    if (win.isDestroyed()) return;
    console.error(e);
    tell({ text: e.name === 'Reject' || /^(?:I can read|Windows could not)/.test(e.message) ? e.message : e.name === 'TimeoutError' ? 'My brain needed too long for this one. Try a shorter document.' : 'My brain is asleep. Start Ollama, or right-click me: Brain, Set up my brain. Tables (csv) work without it.' });
  }
}

async function see(text, image, spoken) {
  if (!senses.cam || typeof text !== 'string' || typeof image !== 'string' || image.length > 2e6 || !/^[A-Za-z0-9+/]+=*$/.test(image)) return { text: '' };
  if (busy) return { text: 'One thing at a time, I only have two hands!' };
  busy = true;
  try {
    const { name, personality } = current();
    return await brain.look(image, { name, personality, question: text.slice(0, 500), rules: CAMERA_RULES, ...heardIn(spoken) });
  } catch (e) { console.error(e); return { text: 'I blinked and missed it. Ask me again?' }; } finally { busy = false; }
}
async function capture() {
  if (process.env.DESKLING_SCREEN) return nativeImage.createFromPath(process.env.DESKLING_SCREEN).toJPEG(80).toString('base64'); // used by tests
  const { id } = screen.getDisplayNearestPoint({ x: body.x, y: body.y });
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1280, height: 800 } });
  const { thumbnail } = sources.find((s) => s.display_id === String(id)) ?? sources[0];
  return thumbnail.toJPEG(80).toString('base64');
}
async function look(question, heard) {
  const image = await capture(); if (!senses.watch) return { text: '' }; // switched off meanwhile
  const { name, personality } = current();
  return brain.look(image, { name, personality, question, ...heard });
}
// The language that was heard. Hindi is answered in Hinglish, which reads easily in the bubble; other languages in their own script.
const heardIn = (lang) => (lang === 'hi' ? { hinglish: true } : lang !== 'en' && SPOKEN.includes(lang) ? { language: lang } : {});
async function glance() { // every few minutes, only while the person is there and nothing else is going on
  if (!senses.watch || busy || Date.now() < glanceAt || !pet.isVisible() || powerMonitor.getSystemIdleTime() > 90) return;
  busy = true; glanceAt = Date.now() + (mind.focus ? 2 : 4 + Math.random() * 3) * 60000;
  try {
    const nag = mind.wantsNote ? mind.saw(await brain.note(await capture())) : null; // diary and focus guard: only fixed words are kept
    if (mind.focus) { if (nag && senses.watch) toPet('notify', nag); return; }
    const { text } = await look(); if (text && senses.watch) toPet('notify', text);
  } catch (e) { console.error(e); } finally { busy = false; }
}

function wire() {
  const petOnly = () => [pet], ui = () => [pet, studio];
  const publicConfig = () => ({ character: current(), characters: all(), presetIds: presets.map((c) => c.id), settings: cfg.settings });
  const changed = () => { saveConfig(file(), cfg); brain.reset?.(); for (const w of [pet, studio]) if (w && !w.isDestroyed()) w.webContents.send('character', current()); };

  handle('config', ui, publicConfig);
  handle('save', ui, (raw) => {
    const c = cleanCharacter(raw);
    if (!c) throw new Error('That character is not valid');
    if (presets.some((p) => p.id === c.id)) c.id = `c-${Date.now()}`;
    const i = cfg.saved.findIndex((s) => s.id === c.id);
    if (i >= 0) cfg.saved[i] = c; else cfg.saved.push(c);
    if (cfg.current === c.id) changed(); else saveConfig(file(), cfg);
    return c;
  });
  handle('select', ui, (id) => { if (all().some((c) => c.id === id)) { cfg.current = id; changed(); } return current(); });
  handle('delete', ui, (id) => {
    cfg.saved = cfg.saved.filter((c) => c.id !== id);
    if (cfg.current === id) cfg.current = presets[0].id;
    changed();
  });
  handle('close-studio', () => [studio], () => studio.close());

  handle('ask', petOnly, async (text, spoken) => {
    if (typeof text !== 'string' || !text.trim()) return { text: '' };
    if (busy) return { text: 'One thing at a time, I only have two hands!' };
    busy = true;
    try {
      const { name, personality } = current(), heard = heardIn(spoken);
      if (!mind.mode && asksToLook(text)) return senses.watch ? await look(text.slice(0, 500), heard) : { text: eyesClosed(text) };
      return await brain.ask(text.slice(0, 2000), { name, personality, ...heard, mood: mind.mood, onToken: (t) => toPet('token', t) });
    } catch (e) {
      console.error(e);
      return { text: 'Oops, my brain tripped over a cable. Try again?', action: 'dizzy' };
    } finally { busy = false; }
  });
  handle('mouse', petOnly, (over) => pet.setIgnoreMouseEvents(!over, { forward: true }));
  handle('walk', petOnly, (dir) => body.walk(dir));
  handle('drag', petOnly, (on) => (on ? pet.grab() : body.release()));
  handle('focus', petOnly, () => pet.focus());
  handle('mic', petOnly, (on) => setMic(on === true));
  handle('watch', petOnly, (on) => setWatch(on === true));
  handle('cam', petOnly, (on) => setCam(on === true));
  handle('music', petOnly, (on) => setMusic(on === true));
  handle('power', petOnly, usePower);
  handle('power-info', () => [power], () => ({ kit: powerKit, accent: current().colors.accent, still: cfg.settings.film, loud: cfg.settings.voice }));
  handle('power-ready', () => [power], powerReady);
  handle('power-end', () => [power], () => { const w = power; setImmediate(() => w.destroy()); });
  handle('visualize', petOnly, (doc) => { if (typeof doc === 'string' && path.isAbsolute(doc)) visualize(doc).catch(console.error); });
  handle('world-info', () => [world], () => news);
  handle('world-say', () => [world], (text) => { if (typeof text === 'string') toPet('narrate', text.slice(0, 400)); });
  handle('see', petOnly, see);
  handle('hear', petOnly, hear);
  handle('speak', petOnly, speak);
  handle('resize', petOnly, (step) => setSize(cfg.settings.size + (step > 0 ? 0.15 : -0.15)));
  handle('menu', petOnly, () => { menu().popup({ window: pet }); });
}

// The approval window. Only a person can press Allow: the model has no path to it.
let queue = Promise.resolve();
function confirm(request) {
  const next = queue.then(() => new Promise((resolve) => {
    let answer = false;
    const win = secureWindow({ width: 520, height: 420, minWidth: 420, minHeight: 320, alwaysOnTop: true, title: 'Deskling needs your OK', minimizable: false, maximizable: false }, 'confirm.html');
    win.setAlwaysOnTop(true, 'pop-up-menu');
    ipcMain.removeHandler('confirm-get'); ipcMain.removeHandler('confirm-answer');
    handle('confirm-get', () => [win], () => ({ title: String(request.title), detail: String(request.detail) }));
    handle('confirm-answer', () => [win], (yes) => { answer = yes === true; win.close(); });
    win.once('ready-to-show', () => { win.show(); win.focus(); });
    win.webContents.on('render-process-gone', () => win.destroy());
    win.on('closed', () => resolve(answer));
  }));
  queue = next.catch(() => {});
  return next;
}

function openChat() { pet.show(); pet.focus(); toPet('chat', true); }
const grow = (label, size) => ({ label, type: 'radio', checked: Math.abs(cfg.settings.size - size) < 0.075, click: () => setSize(size) });

const quick = (label, text) => ({ label, click: () => toPet('quick', text) });
async function eraseMemory() {
  const { response } = await dialog.showMessageBox({ type: 'warning', message: 'Erase everything I remember about you?', detail: 'This removes your facts, routines, reminders and diary. It cannot be undone.', buttons: ['Keep', 'Erase'], defaultId: 0, cancelId: 0 });
  if (response === 1) { mind.erase('all'); toPet('notice', 'All forgotten. Nice to meet you!'); }
}
// Another character visits, and the two of them talk.
async function duo() {
  if (busy) return;
  busy = true;
  try {
    const me = current(), others = all().filter((c) => c.id !== me.id && c.species === 'person'), friend = others[Math.floor(Math.random() * others.length)];
    toPet('notice', `${friend.name} is on the way...`);
    toPet('duo', { friend, lines: await mind.talk(me, friend, 'life on this desktop', { lang: mind.language ?? 'en' }) });
  } catch (e) { console.error(e); } finally { busy = false; }
}

// Helps a new person get the brain: Ollama first, then a model. Nothing is downloaded without a click.
let settingUp = false;
async function setUpBrain(clicked) {
  if (settingUp) return;
  settingUp = true;
  const ask = async (message, detail, ...buttons) => (await dialog.showMessageBox({ type: 'info', title: 'Deskling', message, detail, buttons, defaultId: 0, cancelId: buttons.length - 1, noLink: true })).response;
  try {
    let state = await brain.status();
    if (!state.awake) {
      const ollama = path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Ollama', 'ollama app.exe');
      if (fs.existsSync(ollama)) { toPet('notice', 'Waking up my brain...'); await shell.openPath(ollama); }
      else {
        if (await ask('I need a brain to chat with you', 'It is a free app called Ollama. It runs only on this computer, so what you say to me stays here.\n\nInstall it, and I will notice and carry on. Without it I still do simple things, like "open notepad".', 'Get Ollama', 'Not now') !== 0) return;
        await shell.openExternal('https://ollama.com/download/windows');
      }
      for (const end = Date.now() + 30 * 60000; !state.awake && Date.now() < end;) { await new Promise((r) => setTimeout(r, 3000)); state = await brain.status(); }
      if (!state.awake) return;
    }
    if (!state.ok) {
      let model = BRAINS.map(([m]) => m).find((m) => state.models.includes(m));
      if (!model) {
        const choice = await ask('Which brain shall I download?', 'It is free and downloads only once. Take Light if your PC has 8 GB of memory or less. You can change it later in the Brain menu.', ...BRAINS.map(([, label]) => label), 'Not now');
        if (!BRAINS[choice]) return;
        [model] = BRAINS[choice];
        await pull(model, (p) => { if (p % 5 === 0) toPet('notice', `Downloading my brain: ${p}%`); });
      }
      setSettings({ model });
    } else if (!clicked) return;
    toPet('notice', 'My brain is ready. Talk to me!');
  } catch (e) { console.error(e); toPet('notice', `My brain did not arrive: ${String(e.message ?? e).slice(0, 120)}. Try again: right-click me, Brain, Set up my brain.`); } finally { settingUp = false; }
}

function openStudio() {
  if (studio && !studio.isDestroyed()) return studio.focus();
  studio = secureWindow({ width: 980, height: 680, minWidth: 720, minHeight: 560, title: 'Deskling studio' }, 'studio.html');
  studio.once('ready-to-show', () => studio.show());
  studio.on('closed', () => { studio = null; });
}

function setSettings(patch) {
  cfg.settings = cleanSettings({ ...cfg.settings, ...patch });
  saveConfig(file(), cfg);
  if (patch.model) brain.setModel(cfg.settings.model);
  if (!cfg.settings.voice) { mouth?.kill(); mouth = null; }
  toPet('settings', cfg.settings);
}

function menu() {
  const act = (label, action) => ({ label, click: () => toPet('perform', action) });
  const login = app.getLoginItemSettings().openAtLogin;
  return Menu.buildFromTemplate([
    { label: 'Chat', accelerator: SHORTCUT, click: openChat },
    { label: `Superpower: ${powerName(current())}`, click: usePower },
    { label: 'Visualize a document...', click: () => visualize().catch(console.error) },
    { label: 'Dance to the music on my PC', type: 'checkbox', checked: senses.music, click: (i) => setMusic(i.checked) },
    { type: 'separator' },
    act('Feed a snack', 'eat'), act('Sing', 'sing'), act('Dance', 'dance'), act('Nap', 'sleep'),
    { label: 'Play', submenu: [act('Keep the ball up', 'ball'), act('Follow my cursor', 'follow'), act('Peekaboo', 'peekaboo')] },
    { label: 'Try this', submenu: [quick('My daily briefing', 'daily briefing'), quick('Quiz me', 'quiz me'), quick('Tell me a story', 'tell me a story'), quick('Practise a job interview', 'mock interview'), quick('Focus for 25 minutes', 'start a focus session for 25 minutes'), { label: 'Invite a friend to chat', click: duo }] },
    { label: 'Memory', submenu: [quick('What do you know about me?', 'what do you know about me'), { label: 'Diary of my day (needs screen watching)', type: 'checkbox', checked: mind.diary, click: (i) => toPet('notice', mind.setDiary(i.checked)) }, { label: 'Erase everything...', click: eraseMemory }] },
    { type: 'separator' },
    { label: 'Microphone (talk to me)', type: 'checkbox', checked: senses.mic, click: (i) => setMic(i.checked) },
    { label: 'I will speak', submenu: ['auto', ...SPOKEN].map((speech) => [speech, speech === 'auto' ? 'Any language (automatic)' : speech === 'hi' ? 'Hindi or Hinglish' : langName(speech)]).map(([speech, label]) => ({ label, type: 'radio', checked: cfg.settings.speech === speech, click: () => setSettings({ speech }) })) },
    { label: 'Write email in', submenu: [['gmail', 'Gmail in the browser'], ['mailto', 'My email app']].map(([mail, label]) => ({ label, type: 'radio', checked: cfg.settings.mail === mail, click: () => setSettings({ mail }) })) },
    { label: 'Answer in', submenu: [null, ...SPOKEN].map((l) => ({ label: l ? langName(l) : 'The language I use', type: 'radio', checked: (mind.language ?? null) === l, click: () => mind.setLanguage(l) })) },
    { label: 'Watch my screen', type: 'checkbox', checked: senses.watch, click: (i) => setWatch(i.checked) },
    { label: 'See me (camera)', type: 'checkbox', checked: senses.cam, click: (i) => setCam(i.checked) },
    { label: 'Size', submenu: [grow('Tiny', 0.6), grow('Small', 0.8), grow('Normal', 1), grow('Big', 1.3), grow('Giant', 1.7)] },
    { type: 'separator' },
    { label: 'Characters and photo maker', click: openStudio },
    { label: 'Speak out loud', type: 'checkbox', checked: cfg.settings.voice, click: (i) => setSettings({ voice: i.checked }) },
    { label: 'Voice', submenu: [[false, 'Every hero has its own voice'], [true, 'Light voices (less memory, Indian accent)']].map(([light, label]) => ({ label, type: 'radio', checked: cfg.settings.light === light, click: () => setSettings({ light }) })) },
    { label: 'Brain', submenu: [...BRAINS.map(([model, label]) => ({ label, type: 'radio', checked: cfg.settings.model === model, click: () => setSettings({ model }) })), { type: 'separator' }, { label: 'Set up my brain...', click: () => setUpBrain(true) }] },
    { label: 'Let screen recorders film the powers', type: 'checkbox', checked: cfg.settings.film, click: (i) => setSettings({ film: i.checked }) },
    { label: 'Walk around', type: 'checkbox', checked: cfg.settings.roam, click: (i) => setSettings({ roam: i.checked }) },
    { label: 'Start with Windows', type: 'checkbox', checked: login, enabled: app.isPackaged, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { type: 'separator' },
    { label: pet.isVisible() ? 'Hide' : 'Show', click: () => (pet.isVisible() ? pet.hide() : pet.showInactive()) },
    { label: 'Quit', click: () => app.quit() },
  ]);
}

function makeTray() {
  // A small round face, drawn here so the project needs no image files.
  const n = 32, px = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - 15.5, y - 15.5), eye = Math.min(Math.hypot(x - 10, y - 14), Math.hypot(x - 21, y - 14)) < 2.6;
    const smile = Math.abs(Math.hypot(x - 15.5, y - 16) - 6.5) < 1 && y > 18;
    px.set(d > 15 ? [0, 0, 0, 0] : eye || smile ? [38, 42, 58, 255] : [122, 178, 255, 255], (y * n + x) * 4); // BGRA
  }
  tray = new Tray(nativeImage.createFromBitmap(px, { width: n, height: n }));
  tray.setToolTip('Deskling');
  tray.on('click', openChat);
  tray.on('right-click', () => tray.popUpContextMenu(menu()));
}

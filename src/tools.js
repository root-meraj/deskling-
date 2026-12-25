// PC control. The model only proposes: run() validates, asks the user for anything risky, then acts.
import { spawn as nodeSpawn, spawnSync } from 'node:child_process';
import dns from 'node:dns';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { handTools } from './hands.js';
import { mindTools } from './mind.js';

const win = path.win32;
const SYS32 = win.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
// Full paths, so a planted exe in the working folder can never run instead.
const EXE = {
  explorer: win.join(SYS32, '..', 'explorer.exe'),
  powershell: win.join(SYS32, 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
  rundll32: win.join(SYS32, 'rundll32.exe'),
  shutdown: win.join(SYS32, 'shutdown.exe'),
  taskkill: win.join(SYS32, 'taskkill.exe'),
  reg: win.join(SYS32, 'reg.exe'),
};

// Spoken name -> Start menu name. These open without asking.
export const APPS = {
  notepad: 'Notepad', calculator: 'Calculator', calc: 'Calculator', paint: 'Paint', 'ms paint': 'Paint',
  chrome: 'Google Chrome', 'google chrome': 'Google Chrome', edge: 'Microsoft Edge', 'microsoft edge': 'Microsoft Edge',
  firefox: 'Firefox', brave: 'Brave', 'vs code': 'Visual Studio Code', vscode: 'Visual Studio Code',
  'visual studio code': 'Visual Studio Code', word: 'Word', 'ms word': 'Word', excel: 'Excel', 'ms excel': 'Excel',
  powerpoint: 'PowerPoint', outlook: 'Outlook', spotify: 'Spotify', whatsapp: 'WhatsApp', telegram: 'Telegram',
  discord: 'Discord', vlc: 'VLC media player', camera: 'Camera', photos: 'Photos', settings: 'Settings',
  'file explorer': 'File Explorer', 'task manager': 'Task Manager', 'snipping tool': 'Snipping Tool', clock: 'Clock',
};

export const SITES = {
  youtube: 'https://www.youtube.com/', google: 'https://www.google.com/', browser: 'https://www.google.com/',
  gmail: 'https://mail.google.com/', 'google maps': 'https://maps.google.com/', facebook: 'https://www.facebook.com/',
  instagram: 'https://www.instagram.com/', twitter: 'https://x.com/', github: 'https://github.com/',
  reddit: 'https://www.reddit.com/', netflix: 'https://www.netflix.com/', amazon: 'https://www.amazon.in/',
  flipkart: 'https://www.flipkart.com/', wikipedia: 'https://www.wikipedia.org/', chatgpt: 'https://chatgpt.com/',
  linkedin: 'https://www.linkedin.com/', 'whatsapp web': 'https://web.whatsapp.com/',
};

export const FOLDERS = ['desktop', 'documents', 'downloads', 'pictures', 'music', 'videos', 'deskling', 'home'];
const PERFORM = ['dance', 'sing', 'wave', 'jump', 'spin', 'laugh', 'sad', 'think', 'eat', 'dizzy', 'sit', 'walk', 'sleep', 'idle',
  'boop', 'tickle', 'catch', 'yawn', 'stretch', 'love', 'angry', 'ball', 'follow', 'peekaboo', 'bigger', 'smaller', 'power', 'jam']; // the last ones are run by the window

// Files that open in a viewer. Everything else (exe, bat, js, lnk, html, no extension...) needs a click.
const DOC_EXT = new Set(('.txt .md .log .csv .json .pdf .rtf .docx .xlsx .pptx .odt .png .jpg .jpeg .gif .webp .bmp .heic ' +
  '.mp3 .wav .flac .m4a .ogg .mp4 .mkv .mov .avi .webm').split(' '));

// Everything invisible or text-reordering, except newline, tab and plain space, and the joiners that Indian scripts and emoji need.
const HIDDEN = /(?![\n\t])(?!(?<=[\u0900-\u0DFF])[\u200C\u200D])(?!(?<=\p{Extended_Pictographic})\uFE0F)(?!(?<=[\p{Extended_Pictographic}\uFE0F\u{1F3FB}-\u{1F3FF}])\u200D(?=\p{Extended_Pictographic}))[\p{C}\p{Zl}\p{Zp}\u034F\u115F\u1160\u3164\uFFA0\uFE00-\uFE0F\u{E0100}-\u{E01EF}]|(?! )\p{Zs}/gu;
export const visible = (s) => String(s).replace(/\r\n/g, '\n')
  .replace(HIDDEN, (c) => `\u27E6U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}\u27E7`);
// For text that comes from pages and files: invisible characters can hide orders to the model, so they are dropped.
export const plain = (s) => String(s).replace(/\r\n?/g, '\n').replace(HIDDEN, (c) => (/\p{Zs}/u.test(c) ? ' ' : ''));
const hasHidden = (s) => s.search(HIDDEN) >= 0;

class Reject extends Error {}
const reject = (message) => { throw new Reject(message); };

function safeUrl(raw) {
  let text = raw.trim();
  if (/[\s\\]/.test(text) || hasHidden(text)) reject('That web address has characters that are not allowed.');
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
    if (!/^[^/@:]+\.[^/@:]+/.test(text)) reject('That does not look like a web address.');
    text = 'https://' + text;
  }
  if (!/^https?:\/\/[^/]/i.test(text)) reject('I can only open http and https addresses.');
  let url;
  try { url = new URL(text); } catch { reject('That does not look like a web address.'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') reject('I can only open http and https addresses.');
  if (url.username || url.password || /^https?:\/\/[^/?#]*@/i.test(text)) reject('I do not open addresses that contain a login.');
  return url.href;
}

// Full path on a local drive. Checked before touching the disk: just looking at a UNC path can leak a Windows login.
function localPath(raw, base) {
  const full = win.resolve(base, raw.trim());
  if (/^[\\/]{2}/.test(raw.trim()) || !/^[a-z]:\\/i.test(full)) reject('I only open things on this computer, not network paths.');
  if (/[:"<>|?*]/.test(full.slice(2))) reject('That path has characters that are not allowed.');
  let real;
  try { real = fs.realpathSync.native(full); } catch { reject(`I could not find ${visible(full)}`); }
  if (!/^[a-z]:\\/i.test(real)) reject('I only open things on this computer, not network paths.');
  return real;
}

function safeFileName(name) {
  if (/[<>:"/\\|?*]/.test(name) || /[\n\t]/.test(name) || hasHidden(name)) reject('Use a plain file name like hello.py, without folders or special characters.');
  if (/^[\s.]|[\s.]$/.test(name)) reject('A file name cannot start or end with a dot or a space.');
  if (/^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[0-9\u00B9\u00B2\u00B3])\s*(\.|$)/i.test(name)) reject('Windows reserves that file name.');
  return name;
}

function freePath(dir, name) {
  const { name: stem, ext } = win.parse(name);
  for (let i = 1; i < 1000; i++) {
    const file = win.join(dir, i === 1 ? name : `${stem} (${i})${ext}`);
    if (!fs.existsSync(file)) return file;
  }
  return reject('There are too many files with that name.');
}

const str = (description, maxLength, extra) => ({ type: 'string', description, maxLength, ...extra });
const VOLUME_KEY = { up: 175, down: 174, mute: 173 };
const MEDIA_KEY = { play_pause: 179, next: 176, previous: 177 };
const pressKey = (code, times = 1) =>
  `$s = New-Object -ComObject WScript.Shell; 1..${times} | ForEach-Object { $s.SendKeys([char]${code}) }`;
const POWER = {
  lock: { title: 'Lock the computer', exe: EXE.rundll32, args: ['user32.dll,LockWorkStation'], done: 'Locking the computer.' },
  sleep: { title: 'Put the computer to sleep?', exe: EXE.powershell, done: 'Good night, computer.',
    args: ['-NoProfile', '-NonInteractive', '-Command', "Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"] },
  restart: { title: 'Restart the computer?', exe: EXE.shutdown, args: ['/r', '/t', '30'],
    done: 'Restarting in 30 seconds. Say "cancel restart" to stop it.' },
  shutdown: { title: 'Shut down the computer?', exe: EXE.shutdown, args: ['/s', '/t', '30'],
    done: 'Shutting down in 30 seconds. Say "cancel shutdown" to stop it.' },
  cancel: { title: 'Cancel shutdown or restart', exe: EXE.shutdown, args: ['/a'], done: 'Cancelled. The computer stays on.' },
};
const SIGNS = {
  dance: 'Watch my moves!', sing: 'La la la!', wave: 'Hiii!', jump: 'Boing!', spin: 'Wheee!', laugh: 'Hehehe!', sad: 'Sniff...',
  think: 'Hmm...', eat: 'Nom nom nom!', dizzy: 'Whoa, everything is spinning...', sit: 'Sitting like a good Deskling.',
  walk: 'Off for a little walk!', sleep: 'Zzz...', idle: 'Okay, standing still.',
  boop: 'Boop!', tickle: 'Hehe, stop, that tickles!', catch: 'Got it!', yawn: 'Yaaawn...', stretch: 'Streeetch!', love: 'Big hug!',
  angry: 'Grrr! (I am still cute.)', ball: 'Ball time! Throw it!', follow: 'Right behind you!', peekaboo: 'Peekaboo!', bigger: 'I am growing!', smaller: 'Tiny mode!', power: 'Watch this!', jam: 'Play any song on this PC. I am listening for the beat!',
};

// Did the user's own words name this address? Unknown words (undefined) count as no.
export function named(href, said) {
  if (typeof said !== 'string') return false;
  const url = new URL(href), text = said.toLowerCase();
  if (text.includes(url.href.toLowerCase().replace(/^https?:\/\/(www\.)?|\/$/g, ''))) return true;
  // Without the full address in the user's words, a query string could carry private text to a stranger.
  return !url.search && url.hostname.split(/[.-]/).some((part) => part.length > 2 && !/^(www|com|org|net|gov|edu)$/.test(part) && text.includes(part));
}

// Each plan() checks its arguments and returns { risk, title, detail, go }. It must not change anything itself.
// prepare(), if there is one, may look things up first (it changes nothing either); plan() gets its answer as the third argument,
// or undefined when only describe() asks.
const TOOLS = {
  open_app: {
    description: 'Open an installed Windows program, only when the user asks to open one.',
    props: { name: str('Program name, e.g. notepad, chrome, calculator', 80) },
    prepare: (_args, ctx) => ctx.loadApps(),
    plan({ name }, ctx) {
      const key = name.trim().toLowerCase();
      if (Object.hasOwn(SITES, key)) return TOOLS.open_website.plan({ url: SITES[key] }, ctx);
      const known = Object.hasOwn(APPS, key) ? APPS[key] : null;
      const want = (known || key).toLowerCase();
      const title = `Open ${known || name.trim()}`;
      const risk = known ? 'safe' : 'confirm';
      if (!ctx.apps) return { risk, title, detail: `App: ${known || name.trim()}` }; // describe() cannot look up the Start menu
      let hits = ctx.apps.filter((a) => a.name.toLowerCase() === want);
      if (!hits.length && !known) hits = ctx.apps.filter((a) => a.name.toLowerCase().includes(want));
      if (!hits.length) reject(`I could not find an app called "${visible(name.trim())}" on this computer.`);
      const app = hits.sort((a, b) => a.name.length - b.name.length)[0];
      return { risk, title: `Open ${app.name}`, detail: `App: ${app.name}\nTarget: ${app.id}`,
        go: () => ctx.explorer(`shell:AppsFolder\\${app.id}`, `Opening ${app.name}.`) };
    },
  },
  open_website: {
    description: 'Open one website in the browser, only when the user asks to open a site.',
    props: { url: str('Web address, e.g. https://www.youtube.com', 2000) },
    plan({ url }, ctx) {
      const href = safeUrl(url);
      return { risk: ctx.said === undefined || Object.values(SITES).includes(href) || named(href, ctx.said) ? 'safe' : 'confirm', title: 'Open website', detail: href, go: () => ctx.openUrl(href, `Opening ${new URL(href).hostname}.`) };
    },
  },
  web_search: {
    description: 'Search Google in the browser, only when the user explicitly asks to search or google something. Never for jokes, chat or questions you can answer.',
    props: { query: str('What to search for', 300) },
    plan({ query }, ctx) {
      const href = 'https://www.google.com/search?' + new URLSearchParams({ q: query.trim() });
      return { risk: 'safe', title: 'Search the web', detail: query, go: () => ctx.openUrl(href, `Searching for "${query.trim()}".`) };
    },
  },
  open_folder: {
    description: 'Show a folder in File Explorer.',
    props: { folder: str(`One of ${FOLDERS.join(', ')}, or a full folder path`, 250) },
    plan({ folder }, ctx) {
      const key = folder.trim().toLowerCase();
      const dirs = ctx.dirs();
      const own = key === 'deskling';
      const dir = own ? dirs.deskling : Object.hasOwn(dirs, key) ? dirs[key] : localPath(folder, dirs.home);
      if (!own && !fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) reject('That is not a folder.');
      return { risk: 'safe', title: 'Open folder', detail: dir, go: () => {
        if (own) fs.mkdirSync(dir, { recursive: true });
        return ctx.explorer(dir, `Opening the ${win.basename(dir)} folder.`);
      } };
    },
  },
  open_file: {
    description: 'Open one existing file. Use find_files first if you do not know its path.',
    props: { path: str('Full path, or a file name in the Deskling folder', 250) },
    plan({ path: file }, ctx) {
      const full = localPath(file, ctx.dirs().deskling);
      if (!fs.statSync(full).isFile()) reject('That is not a file.');
      const doc = DOC_EXT.has(win.extname(full).toLowerCase());
      return { risk: doc ? 'safe' : 'confirm', title: doc ? 'Open file' : 'Open this file? It may run a program.', detail: full,
        go: () => ctx.explorer(full, `Opening ${win.basename(full)}.`) };
    },
  },
  find_files: {
    description: 'Find files on this computer by part of their name.',
    props: { name: str('Part of the file name, e.g. resume', 100) },
    plan({ name }, ctx) {
      return { risk: 'safe', title: 'Find files', detail: name, go: async () => {
        const found = await findFiles(name.trim().toLowerCase(), ctx.dirs());
        return { ok: true, message: found.length ? `I found:\n${found.join('\n')}` : `I found no files named "${name.trim()}".` };
      } };
    },
  },
  set_volume: {
    description: 'Change the computer volume.',
    props: { change: str('up, down, or mute (mute also unmutes)', 10, { enum: ['up', 'down', 'mute'] }) },
    plan: ({ change }, ctx) => ({ risk: 'safe', title: 'Change volume', detail: change,
      go: () => ctx.script(pressKey(VOLUME_KEY[change], change === 'mute' ? 1 : 5),
        { up: 'Volume up!', down: 'Volume down.', mute: 'Mute switched.' }[change]) }),
  },
  media: {
    description: 'Control music or video that is already playing.',
    props: { action: str('play_pause, next or previous', 12, { enum: Object.keys(MEDIA_KEY) }) },
    plan: ({ action }, ctx) => ({ risk: 'safe', title: 'Media key', detail: action,
      go: () => ctx.script(pressKey(MEDIA_KEY[action]), { play_pause: 'Play/pause pressed.', next: 'Next one!', previous: 'Going back one.' }[action]) }),
  },
  set_timer: {
    description: 'Set a timer or reminder.',
    props: { minutes: { type: 'number', description: 'Minutes from now', minimum: 0.05, maximum: 1440 },
      message: str('What to remind the user about', 200, { optional: true }) },
    plan({ minutes, message }, ctx) {
      const text = message?.trim() || "Time's up!";
      const when = minutes < 1 ? `${Math.round(minutes * 60)} seconds` : `${+minutes.toFixed(2)} minute${minutes === 1 ? '' : 's'}`;
      return { risk: 'safe', title: 'Set a timer', detail: `${when}: ${text}`, go: () => {
        if (ctx.timers.size >= 50) reject('I already have 50 timers running.');
        const timer = setTimeout(() => { ctx.timers.delete(timer); ctx.notify(text); }, minutes * 60000);
        timer.unref?.();
        ctx.timers.add(timer);
        return { ok: true, message: `Timer set for ${when}: ${text}` };
      } };
    },
  },
  system_status: {
    description: 'Get battery, memory, disk space and uptime of this computer.',
    props: {},
    plan: (_args, ctx) => ({ risk: 'safe', title: 'Check the computer', detail: 'Battery, memory, disk and uptime', go: () => systemStatus(ctx) }),
  },
  take_note: {
    description: "Add a line to the user's notes file.",
    props: { text: str('The note', 2000) },
    plan({ text }, ctx) {
      const file = win.join(ctx.dirs().deskling, 'notes.txt');
      return { risk: 'safe', title: 'Save a note', detail: `${file}\n\n${text}`, go: () => {
        fs.mkdirSync(win.dirname(file), { recursive: true });
        fs.appendFileSync(file, `[${new Date().toLocaleString()}] ${text.trim().replace(/\s+/g, ' ')}\n`);
        return { ok: true, message: `Noted: ${text.trim()}` };
      } };
    },
  },
  write_file: {
    description: 'Create a new file, such as code, in the Deskling folder. Put the complete file text in content.',
    props: { name: str('Plain file name with extension, e.g. hello.py', 100), content: str('The complete file content', 50000, { empty: true }) },
    plan({ name, content }, ctx) {
      const file = freePath(ctx.dirs().deskling, safeFileName(name));
      return { risk: 'confirm', title: 'Create this file?',
        detail: `File: ${file}\nSize: ${content.length} characters, ${content.split('\n').length} lines\n\n${content}`, go: () => {
          const dir = win.dirname(file);
          fs.mkdirSync(dir, { recursive: true });
          if (fs.lstatSync(dir).isSymbolicLink()) reject('The Deskling folder is a link to somewhere else, so I will not write there.');
          fs.writeFileSync(file, content, { flag: 'wx' }); // wx: never overwrite, even if the file appeared meanwhile
          return { ok: true, message: `Saved ${win.basename(file)} in your Deskling folder.` };
        } };
    },
  },
  run_command: {
    description: 'Run one PowerShell command, only when the user asks to run a command.',
    props: { command: str('The exact PowerShell command', 4000) },
    plan({ command }, ctx) {
      if (/\brunas\b|\bg?sudo\b/i.test(command)) reject('I never run commands as administrator.');
      const cwd = ctx.dirs().deskling;
      return { risk: 'confirm', title: 'Run this command?',
        detail: `PowerShell, in ${cwd}, stops after 60 seconds.\nSize: ${command.length} characters, ${command.split('\n').length} lines\n\n${command}`, go: async () => {
          fs.mkdirSync(cwd, { recursive: true });
          const r = await ctx.exec(EXE.powershell, ['-NoProfile', '-NonInteractive', '-Command',
            `[Console]::OutputEncoding = [Text.Encoding]::UTF8; $ProgressPreference = 'SilentlyContinue'\n${command}`],
          { cwd, timeout: 60000, env: { ...process.env, __COMPAT_LAYER: 'RunAsInvoker' } }); // RunAsInvoker: no elevation prompts
          const out = r.out.trim() || '(no output)';
          if (r.timedOut) return { ok: false, message: `I stopped the command after 60 seconds.\n${out}` };
          return { ok: r.code === 0, message: r.code === 0 ? `The command finished:\n${out}` : `The command failed (code ${r.code}):\n${out}` };
        } };
    },
  },
  power: {
    description: 'Lock, sleep, restart or shut down the computer, or cancel a pending shutdown. Turning off, or "band karna" in Hinglish, is shutdown, not lock. Only when the user clearly asks for it.',
    props: { action: str('lock, sleep, restart, shutdown, or cancel', 10, { enum: Object.keys(POWER) }) },
    plan({ action }, ctx) {
      const p = POWER[action];
      const slow = action === 'restart' || action === 'shutdown';
      return { risk: slow || action === 'sleep' ? 'confirm' : 'safe', title: p.title,
        detail: `${p.exe} ${p.args.join(' ')}${slow ? '\n\nStarts in 30 seconds and closes every app. Save your work first: unsaved work is lost.' : ''}`,
        go: async () => {
          const r = await ctx.exec(p.exe, p.args, { timeout: 20000 });
          if (r.code === 0) return { ok: true, message: p.done };
          return { ok: false, message: action === 'cancel' ? 'There was no shutdown to cancel.' : `Windows did not accept that (code ${r.code}).` };
        } };
    },
  },
  perform: {
    description: 'Make your own character body do an animation or start a game (ball, follow the cursor, peekaboo), use your superpower (power) or dance to the music on this PC (jam), only when the user asks you to.',
    props: { action: str('The animation or game', 10, { enum: PERFORM }) },
    plan: ({ action }, ctx) => ({ risk: 'safe', title: 'Perform', detail: action, go: () => { ctx.perform(action); return { ok: true, message: SIGNS[action] }; } }),
  },
};

const KIT = { str, reject, Reject, safeUrl, localPath, safeFileName, freePath, findFiles, walk, named, visible, plain, hasHidden, APPS, SITES, DOC_EXT, EXE, TOOLS };
Object.assign(TOOLS, handTools(KIT), mindTools(KIT));
export const toolSchemas = Object.entries(TOOLS).map(([name, { description, props }]) => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object',
    properties: Object.fromEntries(Object.entries(props).map(([k, { type, description: d, enum: e }]) => [k, { type, description: d, ...(e && { enum: e }) }])),
    required: Object.keys(props).filter((k) => !props[k].optional) } },
}));

function validate(name, args) {
  if (typeof name !== 'string' || !Object.hasOwn(TOOLS, name)) reject('I do not have a tool with that name.');
  if (args === undefined || args === null) args = {};
  if (typeof args !== 'object' || Array.isArray(args)) reject('The tool arguments must be an object.');
  const { props } = TOOLS[name];
  const clean = {}; // a copy, so nothing can change between the confirmation and the action
  for (const key of Object.keys(args)) if (!Object.hasOwn(props, key)) reject(`${name} has no argument called "${visible(key).slice(0, 40)}".`);
  for (const [key, rule] of Object.entries(props)) {
    let value = Object.hasOwn(args, key) ? args[key] : undefined;
    if (value === undefined || value === null) { if (rule.optional) continue; reject(`${name} needs "${key}".`); }
    if (rule.type === 'number') {
      if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value)) value = Number(value); // small models quote numbers
      if (typeof value !== 'number' || !(value >= rule.minimum && value <= rule.maximum)) reject(`"${key}" must be a number from ${rule.minimum} to ${rule.maximum}.`);
    } else {
      if (typeof value !== 'string') reject(`"${key}" must be text.`);
      if (!rule.empty && !value.trim()) reject(`"${key}" is empty.`);
      if (value.length > rule.maxLength) reject(`"${key}" is too long (maximum ${rule.maxLength} characters).`);
      if (rule.enum && !rule.enum.includes(value)) reject(`"${key}" must be one of: ${rule.enum.join(', ')}.`);
    }
    clean[key] = value;
  }
  return clean;
}

function makePlan(name, args, ctx, found) {
  const plan = TOOLS[name].plan(validate(name, args), ctx, found);
  return { ...plan, title: visible(plan.title), detail: visible(plan.detail) };
}

let windowsDirs;
function userDirs(home) {
  const base = home || os.homedir();
  const dirs = { home: base };
  for (const f of ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos']) dirs[f.toLowerCase()] = win.join(base, f);
  if (!home) Object.assign(dirs, windowsDirs ??= readShellFolders());
  dirs.deskling = win.join(dirs.documents, 'Deskling');
  return dirs;
}

// OneDrive often moves Documents, Desktop and Pictures, so ask Windows where they are.
function readShellFolders() {
  const names = { Desktop: 'desktop', Personal: 'documents', '{374DE290-123F-4565-9164-39C4925E467B}': 'downloads',
    'My Pictures': 'pictures', 'My Music': 'music', 'My Video': 'videos' };
  const out = spawnSync(EXE.reg, ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Shell Folders'],
    { encoding: 'utf8', windowsHide: true, timeout: 5000 }).stdout || '';
  const found = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^\s+(.+?)\s+REG_SZ\s+([A-Za-z]:\\.+)$/);
    if (m && Object.hasOwn(names, m[1]) && fs.existsSync(m[2])) found[names[m[1]]] = m[2];
  }
  return found;
}

const normalFolders = (dirs) => [dirs.desktop, dirs.documents, dirs.downloads, dirs.pictures, dirs.music, dirs.videos];
// Every file in the given folders, nearest first, up to 6 levels deep, until the time is over.
async function* walk(folders, stop) {
  let level = folders;
  for (let depth = 0; depth < 6 && level.length; depth++) {
    const next = [];
    for (const dir of level) {
      if (Date.now() > stop) return;
      const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        if (e.isDirectory()) { if (!/^(\.|node_modules$)/.test(e.name)) next.push(win.join(dir, e.name)); }
        else yield { name: e.name, file: win.join(dir, e.name), link: !e.isFile() };
      }
    }
    level = next;
  }
}

// ponytail: walks the folders each time, limited to 20 hits, 6 levels and 4 seconds; use the Windows Search index if that is too slow
async function findFiles(needle, dirs) {
  const found = [];
  for await (const { name, file } of walk(normalFolders(dirs), Date.now() + 4000)) {
    if (name.toLowerCase().includes(needle) && found.push(file) >= 20) break;
  }
  return found;
}

async function systemStatus(ctx) {
  const gb = (n) => (n / 2 ** 30).toFixed(1);
  const parts = [`Memory: ${gb(os.totalmem() - os.freemem())} of ${gb(os.totalmem())} GB used`];
  const disk = await fs.promises.statfs(win.parse(SYS32).root).catch(() => null);
  if (disk) parts.push(`Disk: ${gb(disk.bavail * disk.bsize)} GB free`);
  parts.push(`On for ${Math.floor(os.uptime() / 3600)} h ${Math.floor((os.uptime() % 3600) / 60)} min`);
  const r = await ctx.exec(EXE.powershell, ['-NoProfile', '-NonInteractive', '-Command',
    'Get-CimInstance Win32_Battery | Select-Object -First 1 EstimatedChargeRemaining, BatteryStatus | ConvertTo-Json -Compress'], { timeout: 10000 });
  try {
    const b = JSON.parse(r.out);
    parts.unshift(`Battery: ${Number(b.EstimatedChargeRemaining)}%${b.BatteryStatus === 1 ? '' : ' (plugged in)'}`);
  } catch { /* desktop PC without a battery */ }
  return { ok: true, message: parts.join('\n') };
}

export function describe(name, args) {
  try {
    const { risk, title, detail } = makePlan(name, args, { dirs: () => userDirs() });
    return { risk, title, detail };
  } catch (e) {
    return { risk: 'confirm', title: 'Not allowed', detail: visible(e instanceof Reject ? e.message : 'That request is not valid.') };
  }
}

// clipboard is Electron's. mail() is 'gmail' or 'mailto'. country() is the code put before a 10-digit phone number.
// spawn, home, request and lookup exist for the tests.
export function createTools({ confirm, notify = () => {}, perform = () => {}, visualize = () => {}, clipboard, mail = () => 'gmail', country = () => '91',
  spawn = nodeSpawn, home, request = https.request, lookup = dns.lookup }) {
  // Runs a program and collects its output (up to limit characters). input is handed over as data, on its standard input.
  const exec = (file, args, { timeout, limit = 4000, input, ...options }) => new Promise((resolve) => {
    let out = '';
    let timedOut = false;
    let timer;
    const done = (code) => { clearTimeout(timer); resolve({ code, out, timedOut }); };
    let child;
    try {
      child = spawn(file, args, { shell: false, windowsHide: true, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], ...options });
    } catch { return done(-1); }
    if (input !== undefined) { child.stdin?.on('error', () => {}); child.stdin?.end(input); }
    const add = (chunk) => {
      if (out.length > limit) return;
      out += chunk;
      if (out.length > limit) out = out.slice(0, limit) + '\n(output cut here)';
    };
    for (const stream of [child.stdout, child.stderr]) { stream?.setEncoding?.('utf8'); stream?.on('data', add); }
    child.on('error', () => done(-1));
    child.on('close', done);
    timer = setTimeout(() => {
      timedOut = true;
      spawn(EXE.taskkill, ['/T', '/F', '/PID', String(child.pid)], { shell: false, windowsHide: true, stdio: 'ignore' }).on('error', () => {}); // the whole process tree
      setTimeout(() => done(-1), 2000).unref();
    }, timeout);
  });

  // Starts a program and leaves it running.
  const launch = (file, args, message, options) => new Promise((resolve) => {
    const fail = () => resolve({ ok: false, message: 'Windows could not open that.' });
    try {
      const child = spawn(file, args, { shell: false, detached: true, stdio: 'ignore', ...options });
      child.on('error', fail);
      child.on('spawn', () => { child.unref(); resolve({ ok: true, message }); });
    } catch { fail(); }
  });

  const ctx = {
    exec, notify, perform, visualize, clipboard, mail, country, request, lookup, timers: new Set(), apps: null,
    loadApps: async () => { if (!ctx.apps?.length) ctx.apps = await loadApps(); },
    dirs: () => userDirs(home),
    openUrl: (href, message) => launch(EXE.rundll32, ['url.dll,FileProtocolHandler', href], message),
    // Explorer splits on commas unless the target is quoted, and Node only quotes spaces. The target never contains a quote.
    explorer: (target, message) => target.includes('"') ? reject('That name is not allowed.')
      : launch(EXE.explorer, [`"${target}"`], message, { windowsVerbatimArguments: true }),
    script: async (code, message) => {
      const r = await exec(EXE.powershell, ['-NoProfile', '-NonInteractive', '-Command', code], { timeout: 15000 });
      return r.code === 0 ? { ok: true, message } : { ok: false, message: 'Windows did not accept that.' };
    },
  };

  async function loadApps() {
    const r = await exec(EXE.powershell, ['-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-StartApps | ForEach-Object { $_.Name + "`t" + $_.AppID }'], { timeout: 20000, limit: 200000 });
    return r.out.split(/\r?\n/).map((l) => l.split('\t')).filter((p) => p.length === 2 && p[0] && p[1]).map(([name, id]) => ({ name, id }));
  }

  return {
    read: (file) => KIT.readText(file, ctx),
    // said: the user's own words, when a model chose the arguments. Addresses that are not in them are asked about first.
    async run(name, args, said) {
      try {
        const clean = validate(name, args);
        const found = await TOOLS[name].prepare?.(clean, Object.assign(Object.create(ctx), { said }));
        const plan = makePlan(name, clean, Object.assign(Object.create(ctx), { said }), found);
        if (plan.risk !== 'safe') {
          const yes = await Promise.resolve(confirm({ title: plan.title, detail: plan.detail })).catch(() => false);
          if (yes !== true) return { ok: false, refused: true, message: "Okay, I won't do it." };
        }
        const result = await plan.go();
        return { ...result, message: visible(result.message) };
      } catch (e) {
        return { ok: false, message: e instanceof Reject ? e.message : 'Something went wrong, so I did not finish that.' };
      }
    },
  };
}

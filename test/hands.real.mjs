// Types into a small window that this file starts itself. It takes the focus for some seconds, so it is not part of `node --test`.
// Run by hand: node test/hands.real.mjs now
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createTools } from '../src/tools.js';

if (process.argv[2] !== 'now') process.exit(0); // node --test opens every file in this folder

const TITLE = `Deskling typing test ${process.pid}`;
const FORM = String.raw`
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = $env:BOX_TITLE; $f.Width = 460; $f.Height = 280
$b = New-Object Windows.Forms.TextBox; $b.Multiline = $env:BOX_KIND -ne 'secret'; $b.UseSystemPasswordChar = $env:BOX_KIND -eq 'secret'; $b.Dock = 'Fill'; $f.Controls.Add($b)
$t = New-Object Windows.Forms.Timer; $t.Interval = 150; $end = (Get-Date).AddSeconds(90)
$t.add_Tick({ [IO.File]::WriteAllText($env:BOX_OUT, $b.Text); if ((Get-Date) -gt $end) { $f.Close() } }); $t.Start()
$f.add_Shown({ $f.WindowState = 'Minimized'; $f.WindowState = 'Normal' }) # the first show is swallowed by windowsHide
[void]$f.ShowDialog()`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskling-real-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function box(kind) {
  const out = path.join(dir, `${kind}.txt`);
  const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-Command', FORM], { windowsHide: true, stdio: 'ignore', env: { ...process.env, BOX_TITLE: TITLE, BOX_KIND: kind, BOX_OUT: out } });
  return { child, read: () => fs.readFileSync(out, 'utf8').replace(/\r\n/g, '\n'), ready: async () => { for (let i = 0; i < 60 && !fs.existsSync(out); i++) await wait(200); } };
}
// Links are not opened, and the check before sending is pointed at the window above instead of WhatsApp or Gmail.
const safeSpawn = (file, args, options) => {
  if (/rundll32/i.test(file)) { const c = Object.assign(new EventEmitter(), { unref() {} }); setImmediate(() => c.emit('spawn')); return c; }
  const child = spawn(file, args, options), end = child.stdin?.end.bind(child.stdin);
  if (end) child.stdin.end = (input) => { const job = JSON.parse(input); return end(JSON.stringify(job.op === 'send' ? { ...job, app: '^nothing$', browser: '^powershell$', title: `^${TITLE}$` } : job)); };
  return child;
};
// Says yes only for the window above, so nothing else can ever be typed into.
const tools = createTools({ home: dir, spawn: safeSpawn, confirm: async ({ title, detail }) => title.startsWith('Really SEND') || detail.includes(`"${TITLE}"`) && detail.split('Window:').length === 2 || detail.startsWith(`"${TITLE}"`) });
const run = async (name, args) => { const t = Date.now(), r = await tools.run(name, { app: TITLE, ...args }); console.log(name, `${Date.now() - t} ms`, JSON.stringify(r)); return r; };

const text = 'Hello "world" $(calc) `x` %PATH%; नमस्ते दोस्त, నమస్కారం, 你好 😀👨‍👩‍👧\nline two\tend';
const a = box('plain'); await a.ready();
try {
  assert.equal((await run('type_text', { text })).ok, true);
  await wait(400); assert.equal(a.read(), text);
  assert.equal((await run('press_keys', { keys: 'undo' })).ok, true);
  await wait(400); assert.notEqual(a.read(), text);
  await run('press_keys', { keys: 'select_all' });
  await run('type_text', { text: 'a@b.com lunch at one' });
  const send = async (name, args) => { const t = Date.now(), r = await tools.run(name, args); console.log(name, `${Date.now() - t} ms`, JSON.stringify(r)); await wait(400); return r; };
  assert.match((await send('send_message', { app: 'whatsapp', to: '9876543210', text: 'lunch at' })).message, /did not send/); // not exactly the approved text
  assert.equal(a.read(), 'a@b.com lunch at one');
  assert.equal((await send('send_message', { app: 'whatsapp', to: '9876543210', text: 'a@b.com lunch at one' })).ok, true);
  assert.equal(a.read(), 'a@b.com lunch at one\n'); // Enter arrived
  assert.equal((await send('send_email', { to: 'a@b.com', subject: 'lunch', body: 'at one' })).ok, true);
  assert.equal((await run('close_app', {})).ok, true);
} finally { a.child.kill(); }
const b = box('secret'); await b.ready();
try {
  assert.match((await run('type_text', { text: 'hunter2' })).message, /password/);
  await wait(400); assert.equal(b.read(), '');
} finally { b.child.kill(); }
fs.rmSync(dir, { recursive: true, force: true });
console.log('all good');

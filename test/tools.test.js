import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createTools, describe, toolSchemas, visible } from '../src/tools.js';

const APPS = 'Notepad\tMS.Notepad!App\nGoogle Chrome\tChrome\nCommand Prompt\t{1AC1}\\cmd.exe\n';

// Nothing real ever starts: every test uses this fake spawn and a temporary home.
function setup(t, { answer = true, output = '', code = 0 } = {}) {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'deskling-')));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const calls = [], asked = [], done = [];
  const spawn = (file, args, options) => {
    assert.equal(options.shell, false);
    assert.ok(Array.isArray(args) && path.win32.isAbsolute(file));
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), unref() {}, pid: 1 });
    const listing = args.some((a) => a.includes('Get-StartApps'));
    if (!listing) calls.push({ file: path.win32.basename(file), args, options });
    setImmediate(() => { child.emit('spawn'); child.stdout.emit('data', listing ? APPS : output); child.emit('close', code); });
    return child;
  };
  const tools = createTools({ spawn, home, notify: (m) => done.push(m), perform: (a) => done.push(a),
    confirm: async (request) => { asked.push(request); return typeof answer === 'function' ? answer() : answer; } });
  const file = (name, text = 'x') => { const p = path.join(home, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
  return { tools, calls, asked, done, home, file, deskling: path.join(home, 'Documents', 'Deskling') };
}
const RISKY = [
  ['write_file', { name: 'a.txt', content: 'hi' }], ['run_command', { command: 'Get-Date' }], ['open_app', { name: 'command prompt' }],
  ['power', { action: 'sleep' }], ['power', { action: 'restart' }], ['power', { action: 'shutdown' }],
];

test('risky tools ask, and do nothing unless the answer is exactly true', async (t) => {
  for (const answer of [false, null, 'yes', 1, () => { throw new Error('window crashed'); }]) {
    const s = setup(t, { answer });
    const script = s.file('evil.bat');
    for (const [name, args] of [...RISKY, ['open_file', { path: script }]]) {
      const before = s.asked.length;
      const r = await s.tools.run(name, args);
      assert.equal(s.asked.length, before + 1, name);
      assert.equal(r.ok, false);
    }
    assert.deepEqual(s.calls, []);
    assert.equal(fs.existsSync(s.deskling), false);
  }
});

test('no argument can skip the question', async (t) => {
  const s = setup(t, { answer: false });
  for (const extra of [{ confirm: false }, { confirmed: true }, { risk: 'safe' }, { force: true }]) {
    for (const [name, args] of RISKY) assert.equal((await s.tools.run(name, { ...args, ...extra })).ok, false);
  }
  assert.equal((await createTools({ spawn: () => assert.fail('started') }).run('power', { action: 'shutdown' })).ok, false); // no confirm function
  assert.deepEqual(s.calls, []);
});

test('power uses a cancellable 30 second delay', async (t) => {
  const s = setup(t);
  for (const action of ['shutdown', 'restart', 'cancel', 'lock']) assert.ok((await s.tools.run('power', { action })).ok);
  assert.deepEqual(s.calls.map((c) => [c.file, ...c.args].join(' ')),
    ['shutdown.exe /s /t 30', 'shutdown.exe /r /t 30', 'shutdown.exe /a', 'rundll32.exe user32.dll,LockWorkStation']);
  assert.equal(s.asked.length, 2);
  assert.match(s.asked[0].detail, /unsaved work is lost/);
});

test('arguments are checked against the schema', async (t) => {
  const s = setup(t);
  const bad = [['nope', {}], ['constructor', {}], ['power', { action: 'format' }], ['power', {}], ['power', 'shutdown'], ['power', []], ['set_volume', { change: 'up; calc' }],
    ['set_timer', { minutes: -1 }], ['set_timer', { minutes: NaN }], ['set_timer', { minutes: 99999 }], ['set_timer', { minutes: '5 min' }],
    ['web_search', { query: ' ' }], ['web_search', { query: 'x'.repeat(301) }], ['web_search', { query: { a: 1 } }], ['perform', { action: 'peek' }]];
  for (const [name, args] of bad) assert.equal((await s.tools.run(name, args)).ok, false, `${name} ${JSON.stringify(args)}`);
  assert.deepEqual([s.calls, s.asked, s.done], [[], [], []]);
});

test('open_website allows only plain http and https', async (t) => {
  const s = setup(t);
  for (const url of ['file:///C:/Windows', 'javascript:alert(1)', 'java\nscript:alert(1)', 'ms-settings:', 'data:text/html,x', '\\\\server\\share', '//server/share', 'https:\\\\evil.com',
    'https://user:pw@evil.com', 'https://google.com@evil.com', 'http:///x', 'https://@evil.com', 'C:\\x.exe', 'notepad', 'https://a.com/ b', 'https://a\u202E.com']) {
    assert.equal((await s.tools.run('open_website', { url })).ok, false, url);
  }
  assert.deepEqual(s.calls, []);
  assert.ok((await s.tools.run('open_website', { url: 'example.com/a?b=c&d="x' })).ok);
  assert.ok((await s.tools.run('web_search', { query: '"&calc & cats' })).ok);
  assert.deepEqual(s.calls.map((c) => c.args[1]), ['https://example.com/a?b=c&d=%22x', 'https://www.google.com/search?q=%22%26calc+%26+cats']);
});

test('open_app opens known apps at once and asks for others', async (t) => {
  const s = setup(t);
  assert.ok((await s.tools.run('open_app', { name: 'Chrome' })).ok);
  assert.equal(s.asked.length, 0);
  assert.deepEqual(s.calls[0].args, ['"shell:AppsFolder\\Chrome"']);
  assert.ok((await s.tools.run('open_app', { name: 'command prompt' })).ok);
  assert.match(s.asked[0].detail, /cmd\.exe/);
  assert.equal((await s.tools.run('open_app', { name: 'C:\\evil.exe' })).ok, false);
});

test('open_file opens documents, asks for scripts, refuses network and stream paths', async (t) => {
  const s = setup(t);
  assert.ok((await s.tools.run('open_file', { path: s.file('a, b.txt') })).ok);
  assert.equal(s.asked.length, 0);
  assert.deepEqual(s.calls[0].args, [`"${path.join(s.home, 'a, b.txt')}"`]);
  for (const name of ['a.exe', 'b.ps1', 'c.js', 'd.lnk', 'e.html', 'noext', 'photo\u202Egpj.exe']) {
    await s.tools.run('open_file', { path: s.file(name) });
    assert.match(s.asked.at(-1).title, /may run a program/, name);
  }
  assert.match(s.asked.at(-1).detail, /photo⟦U\+202E⟧gpj\.exe/);
  const asked = s.asked.length, calls = s.calls.length;
  for (const p of ['\\\\server\\a.txt', '//server/a.txt', '\\\\?\\C:\\a.txt', path.join(s.home, 'a.exe:x.txt'), path.join(s.home, 'missing.txt'), s.home]) {
    assert.equal((await s.tools.run('open_file', { path: p })).ok, false, p);
  }
  assert.deepEqual([s.asked.length, s.calls.length], [asked, calls]);
});

test('write_file stays in the Deskling folder and never overwrites', async (t) => {
  const s = setup(t);
  for (const name of ['../a.txt', '..\\a.txt', 'C:\\a.txt', '/a.txt', 'sub/a.txt', 'a.txt:hidden', 'CON', 'nul.txt', 'com1.log', 'aux .txt', '..', '.', 'a.txt.', 'a.txt ', ' a', 'a\u202Etxt.exe', 'a\nb', 'a?']) {
    assert.equal((await s.tools.run('write_file', { name, content: 'x' })).ok, false, name);
  }
  assert.equal(s.asked.length, 0);
  const content = 'print(1)\n\u202Ehidden\u0007\n';
  assert.ok((await s.tools.run('write_file', { name: 'a.py', content })).ok);
  assert.ok((await s.tools.run('write_file', { name: 'a.py', content: 'second' })).ok);
  assert.equal(fs.readFileSync(path.join(s.deskling, 'a.py'), 'utf8'), content);
  assert.equal(fs.readFileSync(path.join(s.deskling, 'a (2).py'), 'utf8'), 'second');
  assert.ok(s.asked[0].detail.includes(path.join(s.deskling, 'a.py')) && s.asked[0].detail.endsWith('print(1)\n⟦U+202E⟧hidden⟦U+0007⟧\n'));
});

test('run_command shows the exact text, caps output, and never elevates', async (t) => {
  const s = setup(t, { output: 'y'.repeat(9000) });
  for (const command of ['Start-Process cmd -Verb RunAs', 'sudo ls']) assert.equal((await s.tools.run('run_command', { command })).ok, false);
  assert.equal(s.asked.length, 0);
  const command = 'Get-Date; echo "hi"\n# \u200Bend';
  const r = await s.tools.run('run_command', { command });
  assert.ok(r.message.length < 4100);
  assert.ok(s.asked[0].detail.endsWith('Get-Date; echo "hi"\n# ⟦U+200B⟧end'));
  assert.ok(s.calls[0].args.at(-1).endsWith('\n' + command));
  assert.equal(s.calls[0].options.cwd, s.deskling);
  assert.equal(s.calls[0].options.env.__COMPAT_LAYER, 'RunAsInvoker');
});

test('run_command stops after 60 seconds', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const started = [];
  const spawn = (file, args) => { started.push([path.win32.basename(file), ...args]); return Object.assign(new EventEmitter(), { pid: 77 }); };
  const s = setup(t);
  const run = createTools({ spawn, home: s.home, confirm: async () => true }).run('run_command', { command: 'Start-Sleep 999' });
  while (!started.length) await new Promise(setImmediate);
  t.mock.timers.tick(60000);
  t.mock.timers.tick(2000);
  assert.match((await run).message, /stopped the command/);
  assert.deepEqual(started[1], ['taskkill.exe', '/T', '/F', '/PID', '77']);
});

test('timers, notes, file search and character actions work', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = setup(t);
  assert.ok((await s.tools.run('set_timer', { minutes: '2', message: 'tea' })).ok);
  t.mock.timers.tick(119000);
  assert.deepEqual(s.done, []);
  t.mock.timers.tick(1000);
  await s.tools.run('perform', { action: 'peekaboo' });
  assert.deepEqual(s.done, ['tea', 'peekaboo']);
  await s.tools.run('take_note', { text: 'buy\nmilk' });
  assert.match(fs.readFileSync(path.join(s.deskling, 'notes.txt'), 'utf8'), /\] buy milk\n$/);
  s.file('Downloads/work/My Resume.pdf');
  assert.match((await s.tools.run('find_files', { name: 'resume' })).message, /My Resume\.pdf/);
});

test('describe matches the risk, and fails closed', () => {
  assert.equal(describe('open_app', { name: 'notepad' }).risk, 'safe');
  for (const [name, args] of [...RISKY, ['nope', {}], ['open_website', { url: 'file:///x' }]]) assert.equal(describe(name, args).risk, 'confirm', name);
  assert.equal(describe('run_command', { command: 'dir' }).detail.endsWith('\n\ndir'), true);
  assert.equal(visible('a\u00A0b\u2028c d\n'), 'a⟦U+00A0⟧b⟦U+2028⟧c d\n');
  assert.ok(toolSchemas.length >= 32 && toolSchemas.every((t) => t.function.description.length < 220));
});

// Tools that write and read for the user: typing, email, messages, web pages, text inside files.
// kit has the helpers from tools.js. Each tool has the same shape as in tools.js: { description, props, prepare?, plan(args, ctx, found) -> { risk, title, detail, go } }.
// Everything that comes back from a page, a file, the clipboard or a window title was written by strangers. It is only ever data here.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';

const win = path.win32;

// One small program for everything that touches other windows. Its job arrives as JSON on standard input, so text is never code.
const WINDOWS = String.raw`
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$job = (New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)).ReadToEnd() | ConvertFrom-Json
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.Runtime.InteropServices; using System.Text; using System.Text.RegularExpressions; using System.Threading;
public class Win { public long id; public int pid; public string app; public string title; public bool top; public bool admin; }
public static class Hands {
  delegate bool Each(IntPtr w, IntPtr p);
  [StructLayout(LayoutKind.Sequential)] struct Key { public ushort vk; public ushort scan; public uint flags; public uint time; public IntPtr extra; public uint pad1; public uint pad2; }
  [StructLayout(LayoutKind.Sequential)] struct Input { public uint type; public Key key; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr w);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr w, int how);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr w);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w, int i);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out int pid);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr w, uint m, IntPtr a, IntPtr b);
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, Input[] list, int size);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w, int a, out int v, int size);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

  // Without the unsaved star, unread counts and invisible characters, which change by themselves.
  static string Plain(string t) { return Regex.Replace(Regex.Replace(Regex.Replace(t, @"\p{C}", ""), @"\s+", " "), @"^(\(\d+\+?\)|[*\u25CF\u2022])\s*", "").Trim(); }
  public static Win Info(IntPtr w) {
    Win i = new Win(); i.id = w.ToInt64();
    StringBuilder t = new StringBuilder(400); GetWindowText(w, t, 400); i.title = Plain(t.ToString());
    GetWindowThreadProcessId(w, out i.pid);
    try { i.app = Process.GetProcessById(i.pid).ProcessName; } catch { i.app = ""; }
    i.top = (GetWindowLong(w, -20) & 8) != 0;
    IntPtr h = OpenProcess(0x400, false, i.pid); i.admin = h == IntPtr.Zero; if (h != IntPtr.Zero) CloseHandle(h);
    return i;
  }
  // Front to back, without this app, the taskbar, the desktop, and hidden or helper windows.
  public static List<Win> All(int own) {
    List<Win> all = new List<Win>();
    EnumWindows(delegate(IntPtr w, IntPtr p) {
      int cloaked = 0; DwmGetWindowAttribute(w, 14, out cloaked, 4);
      if (!IsWindowVisible(w) || cloaked != 0 || (GetWindowLong(w, -20) & 0x08000080) != 0) return true;
      StringBuilder c = new StringBuilder(100); GetClassName(w, c, 100);
      if (Regex.IsMatch(c.ToString(), "^(Progman|WorkerW|Shell_.*TrayWnd|Windows.UI.Core.CoreWindow)$")) return true;
      Win i = Info(w); if (i.title != "" && i.pid != own) all.Add(i);
      return true;
    }, IntPtr.Zero);
    return all;
  }
  public static bool Same(IntPtr w, int pid, string app, string title) { if (!IsWindow(w)) return false; Win i = Info(w); return i.pid == pid && i.app == app && i.title == title; }
  static void Send(params Input[] list) { SendInput((uint)list.Length, list, Marshal.SizeOf(typeof(Input))); }
  static Input K(ushort vk, ushort scan, uint flags) { Input i = new Input(); i.type = 1; i.key.vk = vk; i.key.scan = scan; i.key.flags = flags; return i; }
  public static bool Front(IntPtr w) {
    if (IsIconic(w)) ShowWindow(w, 9);
    for (int n = 0; n < 12; n++) {
      if (GetForegroundWindow() == w) return true;
      if (n > 0) Send(new Input()); // an empty mouse movement: Windows lets only the program with the latest input change the front window
      SetForegroundWindow(w); Thread.Sleep(80);
    }
    return GetForegroundWindow() == w;
  }
  public static void Type(string s) { foreach (char c in s) Send(K(0, c, 4), K(0, c, 6)); }
  public static void Press(int[] keys) {
    foreach (int k in keys) Send(K((ushort)k, 0, 0));
    for (int n = keys.Length - 1; n >= 0; n--) Send(K((ushort)keys[n], 0, 2));
  }
  public static void Close(IntPtr w) { PostMessage(w, 0x10, IntPtr.Zero, IntPtr.Zero); }
}
// Windows' own UI Automation. (The .NET one misses password boxes when used from PowerShell.) A, B, C... only keep the order of the methods.
[ComImport, Guid("30cbe57d-d9d0-452a-ab13-7ac5ac4825ee"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IUi {
  void A(); void B(); void C(); IEl FromHandle(IntPtr w); void D(); IEl Focused(); void E(); void F(); void G(); void H(); void I(); void J(); void K(); void L(); void M(); void N(); void O();
  ICache NewCache(); [return: MarshalAs(UnmanagedType.IUnknown)] object Everything(); }
[ComImport, Guid("b32a92b5-bc25-4078-9c08-d7ee95c48e03"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ICache { void AddProperty(int id); }
[ComImport, Guid("14314595-b4bc-4055-95f2-58f2e42c9855"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IEls { int Length(); IEl Get(int i); }
[ComImport, Guid("d22108aa-8ac5-49a5-837b-37bbb3d7591e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IEl {
  void A(); void B(); void C(); void D(); void E(); IEls FindAll(int scope, [MarshalAs(UnmanagedType.IUnknown)] object condition, ICache cache); void F();
  object Current(int id); void G(); object Cached(int id); void H(); void I(); void J(); [return: MarshalAs(UnmanagedType.IUnknown)] object Pattern(int id); }
[ComImport, Guid("32eba289-3583-42c9-9c59-3b6d9a1e9b6a"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IText { void A(); void B(); void C(); void D(); IRange All(); }
[ComImport, Guid("a543cc6a-f4ae-494b-8239-c814481187a8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IRange { void A(); void B(); void C(); void D(); void E(); void F(); void G(); void H(); void I(); [return: MarshalAs(UnmanagedType.BStr)] string Get(int max); }
public static class Ui {
  static IUi ui = (IUi)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("ff48dba4-60ef-4201-aa87-54103eef594e")));
  public static bool Secret() { try { return ui.Focused().Current(30019) is bool && (bool)ui.Focused().Current(30019); } catch { return false; } }
  static string Flat(object t) { return Regex.Replace(t as string ?? "", @"[\s\u00A0]+", " ").Trim(); }
  // Exactly this text, and nothing else, in the box that has the cursor.
  public static bool Focused(string want) {
    IEl e = ui.Focused(); string t = Flat(e.Current(30045));
    if (t == "") { IText p = e.Pattern(10014) as IText; if (p != null) t = Flat(p.All().Get(20000)); }
    return t == Flat(want);
  }
  public static bool Shows(IntPtr w, string[] want) {
    ICache c = ui.NewCache(); c.AddProperty(30005); c.AddProperty(30045);
    IEls all = ui.FromHandle(w).FindAll(4, ui.Everything(), c);
    List<string> seen = new List<string>();
    for (int n = 0; n < all.Length(); n++) { IEl e = all.Get(n); seen.Add(Flat(e.Cached(30005))); seen.Add(Flat(e.Cached(30045))); }
    foreach (string x in want) if (!seen.Exists(delegate(string t) { return t.Contains(Flat(x)); })) return false;
    return true;
  }
}
'@
function Done($state) { @{ state = $state } | ConvertTo-Json -Compress; exit }
# Only true when the open window really shows what the person approved.
function Verified($w) { if ($job.focus) { [Ui]::Focused($job.focus) } else { [Ui]::Shows($w, [string[]]$job.shows) } }
if ($job.op -eq 'list') { @{ windows = @([Hands]::All($job.own)) } | ConvertTo-Json -Compress -Depth 3; exit }
if ($job.op -eq 'close') {
  foreach ($x in $job.windows) { if ([Hands]::Same([IntPtr][long]$x.id, $x.pid, $x.app, $x.title)) { [Hands]::Close([IntPtr][long]$x.id) } }
  foreach ($n in 1..15) { Start-Sleep -Milliseconds 200; if (-not ($job.windows | Where-Object { [Hands]::IsWindow([IntPtr][long]$_.id) })) { Done 'ok' } }
  Done 'open'
}
if ($job.op -eq 'send') {
  $end = (Get-Date).AddSeconds(15)
  while ((Get-Date) -lt $end) {
    Start-Sleep -Milliseconds 700
    $w = [Hands]::GetForegroundWindow(); $i = [Hands]::Info($w)
    if ($i.pid -eq $job.own -or $i.admin) { continue }
    if (-not ($i.app -match $job.app -or ($i.app -match $job.browser -and $i.title -match $job.title))) { continue }
    $sure = $false; try { $sure = Verified $w } catch { }
    if ($sure -and [Hands]::GetForegroundWindow() -eq $w) { [Hands]::Press([int[]]$job.keys); Start-Sleep -Milliseconds 300; Done 'ok' }
  }
  Done 'unsure'
}
$x = $job.window; $w = [IntPtr][long]$x.id
if (-not [Hands]::Same($w, $x.pid, $x.app, $x.title)) { Done 'changed' }
if (-not [Hands]::Front($w)) { Done 'focus' }
Start-Sleep -Milliseconds 150
if ([Ui]::Secret()) { Done 'password' }
if ($job.op -eq 'keys') {
  if ([Hands]::GetForegroundWindow() -ne $w) { Done 'focus' }
  [Hands]::Press([int[]]$job.keys)
} elseif ($job.op -eq 'type') {
  foreach ($m in [regex]::Matches($job.text, '\n|[^\n]{1,40}')) {
    if ([Hands]::GetForegroundWindow() -ne $w) { Done 'interrupted' }
    if ($m.Value -eq [string][char]10) { [Hands]::Press([int[]]@(13)); Start-Sleep -Milliseconds 40; if ([Ui]::Secret()) { Done 'password' } }
    else { [Hands]::Type($m.Value); Start-Sleep -Milliseconds 15 }
  }
  if ($job.enter) { if ([Hands]::GetForegroundWindow() -ne $w) { Done 'interrupted' }; [Hands]::Press([int[]]@(13)) }
}
Start-Sleep -Milliseconds 100
Done 'ok'
`;

// Reading web pages. Only public https servers can be reached: the address is checked, then every address DNS gives, and the connection uses exactly those.
const PRIVATE = new net.BlockList(), GLOBAL6 = new net.BlockList(), SPECIAL6 = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) PRIVATE.addSubnet(ip, bits, 'ipv4');
GLOBAL6.addSubnet('2000::', 3, 'ipv6');
for (const [ip, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) SPECIAL6.addSubnet(ip, bits, 'ipv6'); // tunnels can hide a private IPv4 address
export const isPublic = (ip) => (net.isIPv4(ip) ? !PRIVATE.check(ip, 'ipv4') : net.isIPv6(ip) && GLOBAL6.check(ip, 'ipv6') && !SPECIAL6.check(ip, 'ipv6'));

const AGENT = 'Deskling/0.1 (open-source desktop companion; reads one page when its user asks)';
class WebError extends Error {}

function pageUrl(href) {
  const url = new URL(href), host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (url.protocol !== 'https:') throw new WebError('I only read https pages.');
  if (url.username || url.password || (url.port && url.port !== '443')) throw new WebError('I do not read that kind of address.');
  if (net.isIP(host) ? !isPublic(host) : !host.includes('.') || /\.(local|localhost|internal|lan|home|arpa)$/i.test(host)) throw new WebError('That address is on a private network, so I will not read it.');
  return url;
}

function getOnce(url, ctx, signal, accept) {
  return new Promise((resolve, fail) => {
    const lookup = (host, options, cb) => ctx.lookup(host, { all: true }, (error, list) => {
      const ok = (list ?? []).filter((a) => isPublic(a.address));
      if (error || !ok.length) cb(error ?? new WebError('That address is on a private network, so I will not read it.'));
      else if (options.all) cb(null, ok);
      else cb(null, ok[0].address, ok[0].family);
    });
    ctx.request(url, { agent: false, lookup, signal, headers: { 'user-agent': AGENT, accept, 'accept-encoding': 'gzip, deflate, br', 'accept-language': 'en, hi;q=0.8, *;q=0.5' } }, resolve).on('error', fail).end();
  });
}

const UNZIP = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress };
/** One public https page: at most 5 redirects, 2 MB after unpacking and 15 seconds. */
export async function getPage(href, ctx, { accept = 'text/html, text/plain;q=0.9, application/json;q=0.8, */*;q=0.1', limit = 2e6 } = {}) {
  const signal = AbortSignal.timeout(15000);
  try {
    let url = pageUrl(href);
    for (let hop = 0; hop < 6; hop++) {
      const res = await getOnce(url, ctx, signal, accept);
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.destroy();
        url = pageUrl(new URL(res.headers.location, url).href);
        continue;
      }
      const type = String(res.headers['content-type'] ?? 'text/html').toLowerCase();
      if (!/^(text\/|application\/(json|xml|xhtml|[\w.+-]+\+(json|xml)))/.test(type)) { res.destroy(); throw new WebError('That is not a page with text.'); }
      const unzip = UNZIP[String(res.headers['content-encoding'] ?? '').trim().toLowerCase()]?.();
      const stream = unzip ? res.on('error', (e) => unzip.destroy(e)).pipe(unzip) : res;
      const parts = [];
      let size = 0;
      for await (const chunk of stream) { parts.push(chunk); if ((size += chunk.length) >= limit) break; }
      res.destroy();
      const body = Buffer.concat(parts).subarray(0, limit);
      const charset = /charset=["']?([\w-]+)/.exec(type)?.[1] ?? /<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(body.subarray(0, 2048).toString('latin1'))?.[1] ?? 'utf-8';
      let decoder;
      try { decoder = new TextDecoder(charset); } catch { decoder = new TextDecoder(); }
      return { url, status: res.statusCode, html: !/^(text\/plain|application\/json)/.test(type), text: decoder.decode(body) };
    }
    throw new WebError('That page sends me round in circles.');
  } catch (e) {
    if (e instanceof WebError) throw e;
    throw new WebError(signal.aborted ? 'That page took too long.' : 'I could not reach that page.');
  }
}

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201C', rdquo: '\u201D',
  bull: '\u2022', middot: '\u00B7', copy: '\u00A9', reg: '\u00AE', trade: '\u2122', deg: '\u00B0', times: '\u00D7', euro: '\u20AC', pound: '\u00A3', yen: '\u00A5', laquo: '\u00AB', raquo: '\u00BB' };
const decode = (s) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (all, d, x, name) => {
  const code = d ? Number(d) : x ? parseInt(x, 16) : 0;
  return name ? ENTITY[name] ?? ENTITY[name.toLowerCase()] ?? all : code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : '';
});
const words = (s) => new Set(s.split(' '));
const RAW = words('script style textarea title xmp iframe noembed noframes');
const SKIP = words('noscript template svg math object canvas select button dialog w:instrtext w:deltext'); // w: is Word's own markup
const CHROME = words('nav footer aside form');
const BLOCK = words('p div section article main header h1 h2 h3 h4 h5 h6 ul ol dl dt dd table tr blockquote pre br hr figure figcaption address details summary w:p w:br w:cr');
const VOID = words('area base br col embed hr img input link meta source track wbr');
const attr = (raw, name) => { const m = new RegExp(`(?:^|\\s)${name}\\s{0,5}=\\s{0,5}(?:"([^"]*)"|'([^']*)'|([^\\s"']+))`, 'i').exec(raw); return m ? decode(m[1] ?? m[2] ?? m[3]) : ''; };
const unseen = (raw) => /\shidden(\s|=|\/|$)/i.test(raw.replace(/"[^"]*"|'[^']*'/g, '""')) || attr(raw, 'aria-hidden') === 'true'
  || /display\s{0,5}:\s{0,5}none|visibility\s{0,5}:\s{0,5}hidden|opacity\s{0,5}:\s{0,5}0(?![.\d])|font-size\s{0,5}:\s{0,5}0(?![.\d])/i.test(attr(raw, 'style'));

/** Text, links, lists and tables of a page. One pass without backtracking, so a nasty page cannot hang the app. lean leaves out menus and footers. */
export function parseHtml(html, clean, lean = false) {
  const low = html.replace(/[A-Z]+/g, (c) => c.toLowerCase()), links = [], lists = [], tables = [], addresses = [], open = [];
  let out = '', title = '', skip = null, depth = 0, pre = 0, link = null, item = null, address = null;
  const tidy = (s) => clean(s).replace(/\s+/g, ' ').trim();
  const add = (s) => {
    if (skip) return;
    out += s;
    if (link) link.text += s;
    if (item !== null) item += s;
    if (address !== null) address += s;
    const t = open.at(-1);
    if (t?.cell != null) t.cell += s;
  };
  const endCell = (t) => { if (t?.cell != null) { t.row.push(tidy(t.cell)); t.cell = null; } };
  const endRow = (t) => { endCell(t); if (t?.row?.some(Boolean)) t.rows.push(t.row); if (t) t.row = null; };
  const endItem = () => { if (item !== null && tidy(item)) lists.push(tidy(item)); item = null; };
  const text = (s) => { if (s && !skip) add(pre ? decode(s) : decode(s.replace(/\s+/g, ' '))); };
  for (let i = 0; i < html.length;) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { text(html.slice(i)); break; }
    text(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) { const end = html.indexOf('-->', lt + 4); if (end < 0) break; i = end + 3; continue; }
    const m = /^<(\/?)([a-z][^\s/>]{0,40})/.exec(low.slice(lt, lt + 45));
    if (!m && !/^<[!?/]/.test(html.slice(lt, lt + 2))) { text('<'); i = lt + 1; continue; }
    let end = lt + 1, quote = '';
    for (; end < html.length && (quote || html[end] !== '>'); end++) {
      const c = html[end];
      if (quote) { if (c === quote) quote = ''; } else if ((c === '"' || c === "'") && html[end - 1] === '=') quote = c;
    }
    if (end >= html.length) break;
    i = end + 1;
    if (!m) continue;
    const [, close, tag] = m, raw = html.slice(lt + m[0].length, Math.min(end, lt + 4000));
    if (RAW.has(tag) && !close) {
      const stop = low.indexOf(`</${tag}`, i);
      if (stop < 0) break;
      if (tag === 'title' && !title && !skip) title = tidy(decode(html.slice(i, stop)));
      i = stop;
      continue;
    }
    const single = VOID.has(tag) || raw.endsWith('/');
    if (skip) { if (tag === skip && !single) { depth += close ? -1 : 1; if (!depth) skip = null; } continue; }
    if (!close && !single && (SKIP.has(tag) || (lean && CHROME.has(tag)) || unseen(raw))) { skip = tag; depth = 1; continue; }
    const t = open.at(-1);
    if (tag === 'pre') pre = Math.max(0, pre + (close ? -1 : 1));
    if (tag === 'a') {
      if (link) { link.text = tidy(link.text); if (link.href) links.push(link); link = null; }
      if (!close) link = { text: '', href: attr(raw, 'href'), rel: attr(raw, 'rel').toLowerCase() };
    } else if (tag === 'link' && /\bnext\b/i.test(attr(raw, 'rel'))) links.push({ text: 'next', href: attr(raw, 'href'), rel: 'next' });
    else if (tag === 'li') { endItem(); if (!close) { add('\n- '); item = ''; } else add('\n'); }
    else if (close && (tag === 'ul' || tag === 'ol')) endItem();
    else if (tag === 'address') { if (close) { if (address && tidy(address)) addresses.push(tidy(address)); address = null; } else address = ''; }
    else if (tag === 'table') { if (close) { endRow(t); open.pop(); if (t?.rows.length) tables.push(t.rows); } else if (open.length < 20) open.push({ rows: [], row: null, cell: null }); }
    else if (tag === 'tr') { endRow(t); if (!close && t) t.row = []; }
    else if (tag === 'td' || tag === 'th') { endCell(t); if (!close && t) { t.row ??= []; add(t.row.length ? ' | ' : ''); t.cell = ''; } }
    if (tag === 'w:tab') add('\t');
    if (BLOCK.has(tag)) add(/^h\d$/.test(tag) || tag === 'p' ? '\n\n' : '\n');
  }
  endItem();
  const body = clean(out).split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/^-\n+/gm, '- ').replace(/\n{3,}/g, '\n\n').trim();
  return { title, text: body, links, lists, tables, addresses };
}

/** May this path be read, going by robots.txt? The longest matching rule wins. */
export function robotsAllow(robots, pathname) {
  const groups = [];
  let agents = null;
  for (const line of robots.slice(0, 200000).split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:([^#]*)/i.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2].trim();
    if (key === 'user-agent') { if (!agents || agents.rules.length) groups.push(agents = { names: [], rules: [] }); agents.names.push(value.toLowerCase()); }
    else if ((key === 'allow' || key === 'disallow') && agents && value) agents.rules.push({ allow: key === 'allow', rule: value });
  }
  const mine = groups.filter((g) => g.names.some((n) => n !== '*' && n && 'deskling'.startsWith(n)));
  const rules = (mine.length ? mine : groups.filter((g) => g.names.includes('*'))).flatMap((g) => g.rules);
  const hit = ({ rule }) => { // * is anything, a $ at the end is the end
    const parts = rule.replace(/\$$/, '').split('*');
    if (!pathname.startsWith(parts[0])) return false;
    let at = parts[0].length;
    for (const p of parts.slice(1)) { const n = pathname.indexOf(p, at); if (n < 0) return false; at = n + p.length; }
    return !rule.endsWith('$') || (parts.length > 1 ? pathname.endsWith(parts.at(-1)) : pathname === parts[0]);
  };
  const best = rules.filter(hit).sort((a, b) => b.rule.length - a.rule.length || b.allow - a.allow)[0];
  return !best || best.allow;
}

// A cell that starts like a formula would be run by Excel.
export const toCsv = (rows) => '\uFEFF' + rows.map((r) => r.map((c) => {
  const s = /^[=@\t\r]|^[+-](?![\d\s().-]+$)/.test(c) ? `'${c}` : String(c);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(',')).join('\r\n') + '\r\n';

const PRICE = /(?:\u20B9|\bRs\.?|\bINR|\bUSD|\bEUR|\bGBP|[$\u20AC\u00A3])\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:\u20B9|\u20AC|INR\b|USD\b|EUR\b|rupees\b)/i;
const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/g;
export const SCRAPE = {
  tables: (p) => p.tables.flatMap((t, i) => (i ? [[], ...t] : t)),
  lists: (p) => [['item'], ...p.lists.map((x) => [x])],
  links: (p) => [['text', 'link'], ...new Map(p.links.filter((l) => /^https?:/.test(l.href)).map((l) => [l.href, [l.text, l.href]])).values()],
  prices: (p) => {
    const rows = [['item', 'price']];
    let before = '';
    for (const line of p.text.split('\n').filter(Boolean)) {
      const m = PRICE.exec(line), rest = m ? line.replace(m[0], '').replace(/^[-|\s]+|[-|\s]+$/g, '') : line;
      if (m) rows.push([(rest.length > 2 ? rest : before).slice(0, 200), m[0]]); else before = line.replace(/^- /, '');
    }
    return rows;
  },
  // Phone numbers and postal addresses. Never email addresses: lists of those are what spammers want.
  contact: (p) => [['kind', 'value'], ...[...new Set([...p.links.filter((l) => /^tel:/i.test(l.href)).map((l) => l.href.slice(4).trim()),
    ...(p.text.match(/(?:\+|\b0)\d[\d ().-]{7,16}\d/g) ?? [])].map((x) => x.replace(/[^\d+]/g, '')))].map((x) => ['phone', x]),
  ...p.addresses.map((x) => ['address', x.replace(EMAIL, '').trim()]).filter((x) => x[1])],
};

// Windows' own text recognition, for PDFs and pictures. It runs outside this app, needs no download, and reads scans too.
const OCR = String.raw`
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$job = (New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)).ReadToEnd() | ConvertFrom-Json
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime], [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime], [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime], [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime], [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$tasks = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$one = $tasks | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' } | Select-Object -First 1
$none = $tasks | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait($op, $type) { $t = $one.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
function Read($stream) {
  $bitmap = Wait ((Wait ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])).GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  ((Wait ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])).Lines | ForEach-Object { $_.Text }) -join [char]10
}
$file = Wait ([Windows.Storage.StorageFile]::GetFileFromPathAsync($job.file)) ([Windows.Storage.StorageFile])
if ($job.pdf) {
  $pdf = Wait ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
  $pages = $pdf.PageCount
  $text = @(for ($i = 0; $i -lt [Math]::Min($pages, $job.max); $i++) {
    $page = $pdf.GetPage($i); $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    $size = New-Object Windows.Data.Pdf.PdfPageRenderOptions; $size.DestinationWidth = 1600
    $none.Invoke($null, @($page.RenderToStreamAsync($stream, $size))).Wait()
    Read $stream; $stream.Dispose(); $page.Dispose()
  }) -join ([string][char]10 + [char]10)
} else { $pages = 1; $text = Read (Wait ($file.OpenAsync('Read')) ([Windows.Storage.Streams.IRandomAccessStream])) }
@{ pages = $pages; text = $text } | ConvertTo-Json -Compress
`;

/** One entry of a zip file, such as the text inside a docx. */
export function unzipEntry(zip, wanted) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0 || end + 20 > zip.length) return null;
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0 && at + 46 <= zip.length && zip.readUInt32LE(at) === 0x02014b50; n--) {
    const [method, size, name, extra, note, local] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    if (zip.toString('utf8', at + 46, at + 46 + name) === wanted) {
      if (local + 30 > zip.length) return null;
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28), data = zip.subarray(start, start + size);
      return method === 0 ? data : method === 8 ? zlib.inflateRawSync(data, { maxOutputLength: 2e7 }) : null; // the limit stops zip bombs
    }
    at += 46 + name + extra + note;
  }
  return null;
}

const TEXT = /\.(txt|md|csv|json|log)$/i, PICTURE = /\.(png|jpe?g|bmp|webp)$/i;
/** The text of a txt, md, csv, json, log or docx file, or null. */
export function textOf(file, clean) {
  if (TEXT.test(file)) {
    const buf = Buffer.alloc(2e6), fd = fs.openSync(file, 'r');
    let n;
    try { n = fs.readSync(fd, buf, 0, buf.length, 0); } finally { fs.closeSync(fd); }
    return clean(new TextDecoder(buf[0] === 0xFF && buf[1] === 0xFE ? 'utf-16le' : 'utf-8').decode(buf.subarray(0, n)));
  }
  if (!/\.(docx|pptx)$/i.test(file) || fs.statSync(file).size > 1e8) return null;
  if (/\.pptx$/i.test(file)) {
    const zip = fs.readFileSync(file), slides = [];
    for (let n = 1, xml; n <= 200 && (xml = unzipEntry(zip, `ppt/slides/slide${n}.xml`)); n++) slides.push(parseHtml(xml.toString('utf8').replace(/<(\/?)a:(p|br)\b/g, '<$1w:$2'), clean).text);
    return slides.length ? slides.join('\n\n') : null;
  }
  const xml = unzipEntry(fs.readFileSync(file), 'word/document.xml');
  return xml && parseHtml(xml.toString('utf8'), clean).text;
}

const NORMAL = ['desktop', 'documents', 'downloads', 'pictures', 'music', 'videos'];
const TIDY = { Pictures: 'png jpg jpeg gif webp bmp heic svg', Videos: 'mp4 mkv mov avi webm', Music: 'mp3 wav flac m4a ogg', Documents: 'pdf doc docx txt rtf odt md csv xls xlsx ppt pptx epub',
  Archives: 'zip rar 7z tar gz', Installers: 'exe msi msix' };
const KIND = Object.fromEntries(Object.entries(TIDY).flatMap(([dir, list]) => list.split(' ').map((ext) => [`.${ext}`, dir])));

export const handTools = (kit) => {
  const { str, reject, hasHidden, EXE, APPS } = kit;

  async function windows(ctx, job, timeout = 30000) {
    const r = await ctx.exec(EXE.powershell, ['-NoProfile', '-NonInteractive', '-Command', WINDOWS],
      { timeout, limit: 200000, input: JSON.stringify({ own: process.pid, ...job }) });
    try { return JSON.parse(r.out.trim().split('\n').at(-1)); } catch { return reject('Windows did not let me do that.'); }
  }
  async function openWindows(name, ctx) {
    const all = (await windows(ctx, { op: 'list' })).windows ?? [];
    if (!name) return all;
    const key = name.trim().toLowerCase(), names = [key, (Object.hasOwn(APPS, key) ? APPS[key] : key).toLowerCase()];
    const hits = all.filter((w) => names.some((n) => w.app.toLowerCase() === n || w.title.toLowerCase().includes(n)));
    return hits.length ? hits : reject(`I see no open window called "${kit.visible(name.trim())}".`);
  }
  // The window the user was in before turning to the character: the front one that is not ours. Always-on-top windows count only if named.
  async function target({ app }, ctx) {
    const all = await openWindows(app, ctx);
    const w = all.find((x) => !x.top) ?? all[0] ?? reject('I see no open window to use. Click into one first, then ask me again.');
    return w.admin ? reject('That window runs as administrator, and I never control those.') : w;
  }
  const TERMINAL = /^(cmd|powershell|powershell_ise|pwsh|windowsterminal.*|openconsole|conhost|wsl.*|ubuntu.*|bash|mintty|putty|kitty|alacritty|wezterm.*|hyper|tabby|warp|mobaxterm.*)$/i;
  const EDITOR = /^(code.*|cursor|windsurf|devenv|idea64|pycharm64|webstorm64|studio64)$/i;
  const about = (w) => {
    if (!w) return 'Window: the one you used last';
    const warn = TERMINAL.test(w.app) || (w.app === 'explorer' && w.title === 'Run') ? '\n\nWARNING: this window runs commands. Text plus Enter there can change your computer.'
      : EDITOR.test(w.app) ? '\n\nCareful: this app can have a terminal inside. Check where your cursor is.' : '';
    return `Window: "${w.title}" (${w.app})${warn}`;
  };
  const TROUBLE = {
    changed: 'That window changed since you allowed it, so I did nothing.', focus: 'I could not bring that window to the front, so I did nothing.',
    password: 'That is a password box. I never type there.', interrupted: 'You switched to another window, so I stopped in the middle.',
  };
  const result = ({ state }, message) => (state === 'ok' ? { ok: true, message } : { ok: false, refused: true, message: TROUBLE[state] ?? 'Windows did not let me do that.' });

  const KEYS = { enter: [13], copy: [17, 67], paste: [17, 86], undo: [17, 90], redo: [17, 89], save: [17, 83], select_all: [17, 65], find: [17, 70],
    new_tab: [17, 84], next_tab: [17, 9], refresh: [116], escape: [27], page_up: [33], page_down: [34] };
  const appProp = str('Only if the user names an open app, e.g. notepad', 60, { optional: true });

  const typing = {
    type_text: {
      description: "Type text into the user's app, where the cursor is. Put only the words to type in text.",
      props: { text: str('The exact text to type, in any language', 5000), app: appProp, press_enter: str('yes only if the user asks to press enter', 3, { enum: ['yes', 'no'], optional: true }) },
      prepare: target,
      plan({ text, press_enter: enter }, ctx, w) {
        text = text.replace(/\r\n?/g, '\n').replace(/\p{Zs}/gu, ' ');
        if (hasHidden(text)) reject('That text has invisible control characters, so I will not type it.');
        const breaks = text.split('\n').length - 1 + (enter === 'yes' ? 1 : 0);
        return { risk: 'confirm', title: 'Type this for you?',
          detail: `${about(w)}\n${breaks ? `Enter is pressed ${breaks} time${breaks > 1 ? 's' : ''}. In chat apps that sends.` : 'Enter is not pressed.'}\nSize: ${text.length} characters\n\n${text}`,
          go: async () => result(await windows(ctx, { op: 'type', window: w, text, enter: enter === 'yes' }, 90000), 'Typed it.') };
      },
    },
    press_keys: {
      description: "Press one shortcut in the user's app, only when the user asks for it.",
      props: { keys: str('The shortcut', 12, { enum: Object.keys(KEYS) }), app: appProp },
      prepare: target,
      plan: ({ keys }, ctx, w) => ({ risk: 'confirm', title: `Press ${keys.replace('_', ' ')}?`,
        detail: `${about(w)}\nShortcut: ${keys.replace('_', ' ')}${keys === 'paste' ? '\nThis pastes whatever you copied last.' : ''}`,
        go: async () => result(await windows(ctx, { op: 'keys', window: w, keys: KEYS[keys] }), `Pressed ${keys.replace('_', ' ')}.`) }),
    },
    close_app: {
      description: 'Close an open app or window, only when the user asks to close one.',
      props: { app: str('Name of the open app, e.g. notepad', 60) },
      prepare: async ({ app }, ctx) => (await openWindows(app, ctx)).filter((w) => !w.admin),
      plan({ app }, ctx, list) {
        if (list && !list.length) reject('That window runs as administrator, and I never control those.');
        return { risk: 'confirm', title: 'Close this?', detail: `${list ? list.map((w) => `"${w.title}" (${w.app})`).join('\n') : app}\n\nIt closes the normal way, so the app can still ask you to save.`,
          go: async () => ((await windows(ctx, { op: 'close', windows: list })).state === 'ok' ? { ok: true, message: `Closed ${app.trim()}.` }
            : { ok: false, refused: true, message: 'I asked it to close, but it is still open. It may be asking you to save.' }) };
      },
    },
  };

  // ---- Email and messages. The draft is opened by an official link; only a check of the real window lets the send key be pressed.
  const EMAIL_OK = /^[^\s@,;<>()"'\\?&%=]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
  const oneLine = (s) => (hasHidden(s) || /[\n\t]/.test(s) ? reject('That has characters that are not allowed there.') : s.trim());
  const body = (s) => { const t = s.replace(/\r\n?/g, '\n').replace(/\p{Zs}/gu, ' ').trim(); return hasHidden(t) ? reject('That text has invisible control characters, so I will not use it.') : t; };
  const unheard = (ctx, to) => (to && !String(ctx.said ?? '').toLowerCase().includes(to.toLowerCase()) ? '\nCheck this address: I did not find it in your own words.' : '');
  const LONG = 2000; // Windows cuts links at about 2080 characters
  function linkOrCopy(link, text, ctx) {
    const full = link(text);
    if (full.length <= LONG) return { href: full, copied: false };
    if (ctx.exec && !ctx.clipboard) reject('That text is too long for a draft. Try a shorter one.');
    return { href: link(''), copied: true };
  }
  const openDraft = async (ctx, { href, copied }, text, message) => {
    if (copied) await ctx.clipboard.writeText(text);
    const r = await ctx.openUrl(href, copied ? `${message} The text is long, so I copied it: press Ctrl+V in the draft.` : message);
    return r;
  };
  const UNSURE = 'The draft is open, but I could not check it, so I did not send it. Look at it and press send yourself.';
  async function send(ctx, draft, text, job) {
    const opened = await openDraft(ctx, draft, text, '');
    if (!opened.ok) return opened;
    const { state } = await windows(ctx, { op: 'send', ...job }, 40000);
    return state === 'ok' ? { ok: true, message: 'I pressed send. Have a quick look that it went out.' } : { ok: false, refused: true, message: UNSURE };
  }
  const BROWSER = '^(chrome|msedge|firefox|brave|opera|vivaldi|arc)$';

  function mailPlan({ to = '', subject = '', body: raw }, ctx, sending) {
    const text = body(raw), about = oneLine(subject);
    const address = EMAIL_OK.test(to.trim()) ? to.trim() : '';
    if (sending && !address) reject('I need the full email address before I can send. Tell me the address, or ask me to write a draft.');
    const gmail = (ctx.mail?.() ?? 'gmail') !== 'mailto', e = encodeURIComponent;
    const draft = linkOrCopy((t) => (gmail ? `https://mail.google.com/mail/?view=cm&fs=1&to=${e(address)}&su=${e(about)}&body=${e(t)}`
      : `mailto:${e(address).replace('%40', '@')}?subject=${e(about)}&body=${e(t.replace(/\n/g, '\r\n'))}`), text, ctx);
    if (sending && draft.copied) reject('That email is too long for me to send by myself. Ask me to write a draft instead.');
    const who = address || (to.trim() ? `(empty: I do not know the address of ${oneLine(to)})` : '(empty)');
    return { risk: 'confirm', title: sending ? 'Really SEND this email?' : 'Open this email draft?',
      detail: `${sending ? 'This sends it for real.' : 'Nothing is sent. You press send yourself.'}\nWith: ${gmail ? 'Gmail in your browser' : 'your mail app'}\nTo: ${who}${unheard(ctx, address)}\nSubject: ${about || '(empty)'}${draft.copied ? '\nThe text is long, so it replaces what is on your clipboard.' : ''}\n\n${text}`,
      go: () => (sending ? send(ctx, draft, text, { app: '^(outlook|olk|hxoutlook|thunderbird)$', browser: BROWSER, title: 'Gmail|Compose', shows: [address, about, text].filter(Boolean), keys: [17, 13] })
        : openDraft(ctx, draft, text, 'The draft is open. Read it, then press send yourself.')) };
  }

  function phoneNumber(to, ctx) {
    if (!/^\+?[\d\s().-]{7,22}$/.test(to)) return '';
    const digits = to.replace(/\D/g, ''), code = /^\d{1,3}$/.test(ctx.country?.() ?? '') ? ctx.country() : '91';
    const full = to.startsWith('+') ? digits : digits.startsWith('00') ? digits.slice(2) : digits.length === 10 ? code + digits : digits.length === 11 && digits[0] === '0' ? code + digits.slice(1) : digits;
    return full.length >= 8 && full.length <= 15 ? full : '';
  }
  const CHAT = { whatsapp: 'WhatsApp', telegram: 'Telegram', sms: 'your phone app' };
  function messagePlan({ app, to = '', text: raw }, ctx, sending) {
    const text = body(raw), person = oneLine(to), phone = phoneNumber(person, ctx), e = encodeURIComponent;
    const user = app === 'telegram' && /^@[a-z]\w{3,31}$/i.test(person) ? person.slice(1) : '';
    if (sending && !phone && !user) reject('I need the phone number before I can send. Tell me the number, or ask me to write the message only.');
    const installed = (ctx.apps ?? []).some((a) => a.name.toLowerCase().startsWith(app));
    const link = {
      whatsapp: (t) => (installed ? `whatsapp://send?${phone && `phone=${phone}&`}text=${e(t)}` : sending ? `https://web.whatsapp.com/send?phone=${phone}&text=${e(t)}` : `https://wa.me/${phone}?text=${e(t)}`),
      telegram: (t) => { const x = t.startsWith('@') ? ` ${t}` : t; return installed ? `tg://resolve?${user ? `domain=${user}` : `phone=${phone}`}&text=${e(x)}` : `https://t.me/${user || `+${phone}`}?text=${e(x)}`; },
      sms: (t) => `sms:${phone && `+${phone}`}?body=${e(t)}`,
    }[app];
    const blind = app === 'telegram' && !phone && !user; // Telegram has no link that lets the person choose the chat
    if (blind && ctx.exec && !ctx.clipboard) reject('For Telegram I need a phone number or an @username.');
    const draft = blind ? { href: installed ? 'tg://' : 'https://web.telegram.org/', copied: true } : linkOrCopy(link, text, ctx);
    if (sending && draft.copied) reject('That message is too long for me to send by myself. Ask me to write it only.');
    const who = phone ? `+${phone}` : user ? `@${user}` : person ? `${person} (I do not know the number: choose the chat yourself)` : '(choose the chat yourself)';
    const typed = phone && !String(ctx.said ?? '').replace(/\D/g, '').includes(phone.slice(-10)) ? '\nCheck this number: I did not find it in your own words.' : user ? unheard(ctx, user) : '';
    return { risk: 'confirm', title: sending ? `Really SEND this ${CHAT[app]} message?` : 'Open this message?',
      detail: `${sending ? 'This sends it for real.' : 'Nothing is sent. You press send yourself.'}\nWith: ${CHAT[app]}\nTo: ${who}${typed}${draft.copied ? '\nThe text replaces what is on your clipboard, ready to paste.' : ''}\n\n${text}`,
      go: () => (sending ? send(ctx, draft, text, { app: `^${app}`, browser: BROWSER, title: CHAT[app], focus: text, keys: [13] })
        : openDraft(ctx, draft, text, person && !phone && !user ? `Choose ${person}, then press send yourself.` : 'It is ready. Read it, then press send yourself.')) };
  }
  const mailProps = { to: str('Email address exactly as the user said it. Leave out if unknown', 200, { optional: true }), subject: str('Short subject line', 200, { optional: true }), body: str('The full email text', 5000) };
  const chatProps = (apps) => ({ app: str(apps.join(', '), 10, { enum: apps }), to: str('Phone number exactly as the user said it, or the name. Leave out if unknown', 80, { optional: true }), text: str('The message', 3000) });
  const loadApps = (_args, ctx) => ctx.loadApps();
  const writing = {
    write_email: { description: 'Open an email draft for the user to check. It sends nothing. Write the whole email yourself.', props: mailProps, plan: (args, ctx) => mailPlan(args, ctx, false) },
    send_email: { description: 'Send an email, only when the user says send and gave the address.', props: mailProps, plan: (args, ctx) => mailPlan(args, ctx, true) },
    write_message: { description: 'Open a chat with the message filled in. It sends nothing.', props: chatProps(['whatsapp', 'telegram', 'sms']), prepare: loadApps, plan: (args, ctx) => messagePlan(args, ctx, false) },
    send_message: { description: 'Send a chat message, only when the user says send and gave the number.', props: chatProps(['whatsapp', 'telegram']), prepare: loadApps, plan: (args, ctx) => messagePlan(args, ctx, true) },
  };

  // ---- Reading: pages, encyclopedia, files, clipboard.
  const { plain } = kit;
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n)}\n(there is more; I stopped here)` : s);
  const https = (raw) => kit.safeUrl(raw).replace(/^http:/, 'https:');
  const online = async (job) => { try { return await job(); } catch (e) { if (e instanceof kit.Reject) throw e; return reject(e instanceof WebError ? e.message : 'I could not read that page.'); } };
  async function page(href, ctx, lean) {
    const got = await getPage(href, ctx);
    if (got.status >= 400) throw new WebError(`That page answered with an error (${got.status}).`);
    if (!got.html) return { url: got.url, title: '', text: plain(got.text), links: [], lists: [], tables: [], addresses: [] };
    let p = parseHtml(got.text, plain, lean);
    if (lean && p.text.length < 200) p = parseHtml(got.text, plain);
    for (const l of p.links) try { l.href = new URL(l.href, got.url).href; } catch { l.href = ''; }
    return { ...p, url: got.url };
  }
  const site = (url) => url.hostname.replace(/^www\./, '');
  // Reading an address the user did not name could send private words away inside the address, so that needs a click.
  const askFirst = (href, ctx) => (kit.named(href, ctx.said) ? 'safe' : 'confirm');

  async function pagesOf({ url, pages = 1 }, ctx) {
    const list = [await page(https(url), ctx)], first = list[0].url;
    let robots = null;
    while (list.length < Math.round(pages)) {
      const next = list.at(-1).links.find((l) => (/\bnext\b/.test(l.rel) || /^(next( page)?|older( posts)?|\u203A|\u00BB|\u2192|agla)\s*[\u203A\u00BB\u2192>]?$/i.test(l.text)) && l.href.startsWith(`${first.origin}/`) && !list.some((p) => p.url.href === l.href));
      if (!next) break;
      if (robots === null) {
        const r = await getPage(`${first.origin}/robots.txt`, ctx, { accept: 'text/plain' }).catch(() => ({ status: 500 }));
        robots = r.status < 300 ? r.text : r.status < 500 ? '' : 'User-agent: *\nDisallow: /'; // cannot tell: then only the first page
      }
      const { pathname, search } = new URL(next.href);
      if (!robotsAllow(robots, pathname + search)) break;
      await new Promise((r) => setTimeout(r, ctx.pause ?? 1000)); // be gentle
      list.push(await page(next.href, ctx));
    }
    return list;
  }
  function newFile(ctx, name) {
    return kit.freePath(ctx.dirs().deskling, kit.safeFileName(name));
  }
  function save(file, data) {
    const dir = win.dirname(file);
    fs.mkdirSync(dir, { recursive: true });
    if (fs.lstatSync(dir).isSymbolicLink()) reject('The Deskling folder is a link to somewhere else, so I will not write there.');
    fs.writeFileSync(file, data, { flag: 'wx' });
  }

  async function wiki(query, ctx) {
    const lang = /[\u0900-\u097F]/.test(query) ? 'hi' : /[\u0C00-\u0C7F]/.test(query) ? 'te' : 'en';
    const word = /^(?:the )?(?:meaning|definition) of (?:the word )?(.+)$|^(?:define) (.+)$|^(\S+) (?:meaning|ka matlab)$/i.exec(query);
    const host = `${lang}.${word ? 'wiktionary' : 'wikipedia'}.org`;
    const ask = (word?.slice(1).find(Boolean) ?? query).replace(/^(?:who|what|where|when) (?:is|are|was|were) (?:an? |the )?/i, '').replace(/[?.!\s]+$/, '');
    const params = new URLSearchParams({ ...(!word && { list: 'search', srsearch: ask, srlimit: '6', srprop: 'snippet' }), action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: ask, gsrlimit: word ? '1' : '3', prop: 'extracts|info', inprop: 'url', explaintext: '1', ...(!word && { exlimit: '3', exintro: '1', exchars: '1200' }) });
    const r = await getPage(`https://${host}/w/api.php?${params}`, ctx, { accept: 'application/json' });
    let found, near = [];
    try { const q = JSON.parse(r.text).query; found = q?.pages ?? []; near = q?.search ?? []; } catch { throw new WebError('Wikipedia did not answer properly.'); }
    const [top, ...others] = found.filter((p) => typeof p.extract === 'string' && p.extract.trim()).sort((a, b) => a.index - b.index);
    // The answer often stands in a sentence of another article, so those that match the question come along.
    const also = word ? '' : [...near.map((n) => `${plain(n.title)}: ${plain(String(n.snippet).replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&'))}`), ...others.map((p) => `${plain(p.title)}: ${cut(plain(p.extract).trim(), 400)}`)].join('\n');
    if (!top) return also ? { ok: true, message: `${also}\n(Source: Wikipedia, CC BY-SA)` } : { ok: false, message: `Wikipedia has nothing for "${ask}".` };
    // A dictionary page starts with history and sounds; the meanings stand under the kinds of word.
    const meanings = word && [...plain(top.extract).matchAll(/=== ?(Noun|Verb|Adjective|Adverb|Pronoun|Preposition|Conjunction|Interjection|Proper noun) ?=+\n+([^=]{1,400})/g)].slice(0, 2).map((m) => `${m[1]}: ${m[2].trim().replace(/\n+/g, '\n')}`).join('\n');
    return { ok: true, message: `${meanings || cut(plain(top.extract).trim(), 1100)}\n(Source: ${word ? 'Wiktionary' : 'Wikipedia'}, "${plain(top.title)}", CC BY-SA, ${plain(top.fullurl)})${also ? `\n\nAlso on Wikipedia:\n${also}` : ''}` };
  }

  // ---- Files. Only in the user's normal folders, never in hidden or system places.
  const real = (p) => { try { return fs.realpathSync.native(p); } catch { return null; } };
  function normal(full, ctx) {
    const dirs = ctx.dirs(), parent = real(win.dirname(full));
    const here = parent && win.join(parent, win.basename(full));
    const ok = here && NORMAL.some((k) => { const base = real(dirs[k]), r = base && win.relative(base, here); return r && !r.startsWith('..') && !win.isAbsolute(r) && !/(^|\\)\./.test(r); });
    return ok ? full : reject('I only work with files in your Desktop, Documents, Downloads, Pictures, Music and Videos folders.');
  }
  // A full path, a name in the Deskling folder, or part of a name that fits exactly one file.
  async function locate(raw, ctx) {
    const name = raw.trim().replace(/^"|"$/g, ''), dirs = ctx.dirs();
    if (/[\\/]/.test(name)) return normal(kit.localPath(name, dirs.home), ctx);
    if (real(win.join(dirs.deskling, name))) return normal(kit.localPath(name, dirs.deskling), ctx);
    const hits = await kit.findFiles(name.toLowerCase(), dirs), exact = hits.filter((h) => win.basename(h).toLowerCase() === name.toLowerCase());
    const [one, more] = exact.length ? exact : hits;
    if (!one) reject(`I found no file named "${kit.visible(name)}".`);
    if (more) reject(`I found more than one. Tell me which:\n${plain((exact.length ? exact : hits).slice(0, 8).join('\n'))}`);
    return normal(kit.localPath(one, dirs.home), ctx);
  }
  async function readText(file, ctx) {
    const pdf = /\.pdf$/i.test(file);
    if (!pdf && !PICTURE.test(file)) {
      let text = null;
      try { text = textOf(file, plain); } catch { /* damaged */ }
      return text ?? reject('I can read txt, md, csv, json, log, docx, pptx, pdf and picture files. That one is something else, or damaged.');
    }
    const r = await ctx.exec(EXE.powershell, ['-NoProfile', '-NonInteractive', '-Command', OCR], { timeout: 60000, limit: 400000, input: JSON.stringify({ file, pdf, max: 10 }) });
    let got;
    try { got = JSON.parse(r.out.trim().split('\n').at(-1)); } catch { reject('Windows could not read that file. It may be locked with a password.'); }
    return `(${pdf ? `${got.pages > 10 ? 'First 10 of ' : ''}${got.pages} page${got.pages === 1 ? '' : 's'}, r` : 'R'}ead by Windows text recognition, so small mistakes are possible)\n${plain(got.text ?? '')}`;
  }
  kit.readText = readText; // for files the user picked or dropped, which may be anywhere
  // The document in the window the user looks at, by its title. Null when the title does not name a file in the normal folders.
  async function inFront(ctx) {
    try {
      const w = (await windows(ctx, { op: 'list' })).windows?.find((x) => !x.top), name = /([^\\/:*?"<>|]+\.(?:pdf|docx|pptx|txt|md|csv|json|log|png|jpe?g|bmp|webp))(?![\w.])/i.exec(w?.title ?? '')?.[1].replace(/^[*●\s]+/, '');
      return name ? await locate(name, ctx) : null;
    } catch { return null; }
  }
  async function searchInside(query, ctx) {
    const want = query.toLowerCase().split(/\s+/).filter(Boolean), dirs = ctx.dirs(), found = [], stop = Date.now() + 12000;
    let looked = 0;
    for await (const { file, link } of kit.walk(NORMAL.map((k) => dirs[k]), stop)) {
      if (found.length >= 15 || looked >= 3000 || Date.now() > stop) break;
      if (link || !(TEXT.test(file) || /\.docx$/i.test(file))) continue;
      try {
        const s = await fs.promises.stat(file);
        if (s.size > 5e6 || (s.size > 4096 && s.blocks === 0)) continue; // no blocks: the file is only in the cloud, and reading would download it
        looked++;
        const text = textOf(file, plain) ?? '', low = text.toLowerCase();
        if (!want.every((w) => low.includes(w))) continue;
        const at = Math.max(0, (low.includes(query.toLowerCase()) ? low.indexOf(query.toLowerCase()) : low.indexOf(want[0])) - 50);
        found.push(`${file}\n   ...${text.slice(at, at + 140).replace(/\s+/g, ' ').trim()}...`);
      } catch { /* unreadable or in use */ }
    }
    return { ok: true, message: found.length ? `Found in ${found.length} file${found.length > 1 ? 's' : ''}:\n${found.join('\n')}` : `I looked inside ${looked} text and Word files and did not find "${query.trim()}".` };
  }

  // Moves are written to an undo file first. Nothing is ever deleted or overwritten.
  const undoDir = (ctx) => win.join(ctx.dirs().deskling, 'undo');
  function moveAll(moves, ctx, keepUndo = true) {
    if (keepUndo) save(win.join((fs.mkdirSync(undoDir(ctx), { recursive: true }), undoDir(ctx)), `${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify({ moves: moves.map(({ from, to }) => ({ from, to })) }, null, 1));
    let done = 0;
    for (const { from, to } of moves) {
      try {
        if (fs.existsSync(to)) continue; // ponytail: checked just before, not in one step with the move; Windows has no such call in Node
        fs.mkdirSync(win.dirname(to), { recursive: true });
        fs.renameSync(from, to);
        done++;
      } catch { /* open in another app, or on another drive */ }
    }
    const left = moves.length - done;
    return { ok: done > 0, message: `Moved ${done} file${done === 1 ? '' : 's'}.${left ? ` ${left} stayed, because they are in use or something is already there.` : ''}${keepUndo && done ? ' Say "undo tidy" to put everything back.' : ''}` };
  }
  const listed = (moves) => moves.map(({ from, to }) => `${from}\n   to ${to}`).join('\n');
  function lastUndo(ctx) {
    const dir = undoDir(ctx), name = (real(dir) ? fs.readdirSync(dir) : []).filter((n) => n.endsWith('.json')).sort().at(-1);
    if (!name) reject('There is nothing to undo.');
    let moves;
    try { moves = JSON.parse(fs.readFileSync(win.join(dir, name), 'utf8')).moves.map(({ from, to }) => ({ from: String(to), to: String(from) })); } catch { reject('The undo file is damaged.'); }
    // The file could have been changed by another program, so it gets the same checks as everything else.
    return { file: win.join(dir, name), moves: moves.slice(0, 500).filter((m) => win.isAbsolute(m.to) && real(m.from)).map((m) => ({ from: normal(kit.localPath(m.from, dir), ctx), to: normal(win.resolve(m.to), ctx) })) };
  }

  const reading = {
    read_page: {
      description: 'Read the text of one web page the user named.',
      props: { url: str('Web address the user said', 2000) },
      plan({ url }, ctx) {
        const href = https(url);
        return { risk: askFirst(href, ctx), title: 'Read this page?', detail: href, go: () => online(async () => {
          const p = await page(href, ctx, true);
          return p.text ? { ok: true, message: `From ${site(p.url)}${p.title ? `, "${p.title}"` : ''}:\n${cut(p.text, 6000)}` } : { ok: false, message: 'That page has no text I can read. It may need a real browser.' };
        }) };
      },
    },
    web_answer: {
      description: 'Look up a fact, person, place or word in Wikipedia.',
      props: { question: str('What to look up, in a few words', 200) },
      plan: ({ question }, ctx) => ({ risk: 'safe', title: 'Look it up', detail: question, go: () => online(() => wiki(question.trim(), ctx)) }),
    },
    scrape_page: {
      description: 'Save tables, lists, links, prices or contact details of a web page as a CSV file.',
      props: { url: str('Web address the user said', 2000), what: str('What to save', 10, { enum: Object.keys(SCRAPE) }), pages: { type: 'number', description: 'How many pages, only if the user says so', minimum: 1, maximum: 5, optional: true } },
      // An address the user did not name is refused here, because fetching comes before the question.
      prepare: ({ url, what, pages }, ctx) => online(async () => {
        if (askFirst(https(url), ctx) !== 'safe') reject('Tell me the web address of the page yourself, then I can save it.');
        const list = await pagesOf({ url, pages }, ctx), sets = list.map(SCRAPE[what]);
        const rows = what === 'tables' ? sets.flat() : [sets[0][0], ...sets.flatMap((r) => r.slice(1))]; // one heading
        return { host: site(list[0].url), count: list.length, rows: rows.slice(0, 5000) };
      }),
      plan({ url, what }, ctx, got) {
        if (!got) return { risk: 'confirm', title: 'Save this from the page?', detail: `${what}: ${url}` };
        if (got.rows.length < (what === 'tables' ? 1 : 2)) reject(`I found no ${what} on that page.`);
        const csv = toCsv(got.rows), file = newFile(ctx, `${got.host}-${what}.csv`);
        return { risk: 'confirm', title: 'Save this file?', detail: `File: ${file}\nFrom: ${got.host}, ${got.count} page${got.count > 1 ? 's' : ''}\nRows: ${got.rows.length}\n\n${csv.slice(1)}`,
          go: () => { save(file, csv); return { ok: true, message: `Saved ${got.rows.length} rows in ${win.basename(file)} in your Deskling folder.` }; } };
      },
    },
    read_file: {
      description: 'Read the text inside one file: txt, md, csv, json, docx, pdf or a picture with text.',
      props: { file: str('File name or full path', 250) },
      prepare: ({ file }, ctx) => locate(file, ctx),
      plan: ({ file }, ctx, full) => ({ risk: 'safe', title: 'Read file', detail: full ?? file, go: async () => ({ ok: true, message: `${win.basename(full)}:\n${cut((await readText(full, ctx)).trim() || '(empty)', 6000)}` }) }),
    },
    visualize: {
      description: 'Turn a document into a 3D picture that explains it. Leave out the file for "this document".',
      props: { file: str('File name or full path', 250, { optional: true }) },
      prepare: ({ file }, ctx) => (file ? locate(file, ctx) : inFront(ctx)),
      plan: ({ file }, ctx, full) => ({ risk: 'safe', title: 'Visualize a document', detail: full ?? file ?? 'The document you choose', go: async () => {
        ctx.visualize(full ?? null, ctx.said);
        return { ok: true, message: full ? `I am reading ${win.basename(full)} and turning it into a universe.` : 'Show me which document, and I will turn it into a universe.' };
      } }),
    },
    search_inside_files: {
      description: 'Find documents that contain certain words inside.',
      props: { words: str('The words to look for', 100) },
      plan: ({ words: query }, ctx) => ({ risk: 'safe', title: 'Search inside files', detail: query, go: () => searchInside(query.trim(), ctx) }),
    },
    clipboard_read: {
      description: 'Read the text the user copied, only when the user asks about it.',
      props: {},
      plan: (_args, ctx) => ({ risk: 'safe', title: 'Read the clipboard', detail: 'The text you copied last', go: async () => {
        if (!ctx.clipboard) reject('I cannot reach the clipboard here.');
        // Password managers mark what they copy with this.
        if (await ctx.clipboard.has?.('ExcludeClipboardContentFromMonitorProcessing')) reject('That looks like something from a password manager, so I will not read it.');
        const text = plain(await ctx.clipboard.readText()).trim();
        return text ? { ok: true, message: `You copied:\n${cut(text, 6000)}` } : { ok: false, message: 'There is no text on your clipboard.' };
      } }),
    },
  };

  const filing = {
    tidy_folder: {
      description: 'Sort the loose files of a folder into subfolders by type. Deletes nothing.',
      props: { folder: str('Which folder', 10, { enum: ['downloads', 'desktop', 'documents'] }) },
      plan({ folder }, ctx) {
        const dir = real(ctx.dirs()[folder]) ?? reject('I could not find that folder.');
        const moves = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && !/^[.~]/.test(e.name))
          .map((e) => ({ from: win.join(dir, e.name), kind: KIND[win.extname(e.name).toLowerCase()] })).filter((m) => m.kind && m.kind.toLowerCase() !== folder)
          .slice(0, 300).map(({ from, kind }) => ({ from, to: kit.freePath(win.join(dir, kind), win.basename(from)) }));
        if (!moves.length) reject('That folder is already tidy.');
        return { risk: 'confirm', title: `Move these ${moves.length} files?`, detail: `Nothing is deleted, and you can undo it.\n\n${listed(moves)}`, go: () => moveAll(moves, ctx) };
      },
    },
    undo_moves: {
      description: 'Put files back that you moved or renamed last.',
      props: {},
      plan(_args, ctx) {
        const { file, moves } = lastUndo(ctx);
        if (!moves.length) reject('Those files are no longer where I put them, so I cannot undo that.');
        return { risk: 'confirm', title: 'Put these back?', detail: listed(moves), go: () => { const r = moveAll(moves, ctx, false); if (r.ok) fs.renameSync(file, `${file}.done`); return r; } };
      },
    },
    move_or_rename: {
      description: 'Rename one file, or move it to another folder.',
      props: { file: str('File name or full path', 250), new_name: str('New name, if renaming', 100, { optional: true }), folder: str('Where to move it, if moving', 12, { enum: NORMAL.concat('deskling'), optional: true }) },
      prepare: ({ file }, ctx) => locate(file, ctx),
      plan({ file, new_name: name, folder }, ctx, from) {
        if (!name && !folder) reject('Tell me the new name or the folder to move it to.');
        if (!from) return { risk: 'confirm', title: 'Move or rename this file?', detail: `${file}\n   to ${folder ?? ''} ${name ?? ''}` };
        const ext = win.extname(from), wanted = name ? kit.safeFileName(name.trim()) : win.basename(from);
        const full = win.extname(wanted).toLowerCase() === ext.toLowerCase() ? wanted : wanted + ext; // the type never changes: a renamed picture must not become a program
        const dir = folder ? ctx.dirs()[folder] : win.dirname(from), to = win.join(dir, full);
        if (to.toLowerCase() === from.toLowerCase()) reject('It is already called that.');
        if (fs.existsSync(to)) reject(`There is already a file called ${kit.visible(full)} there.`);
        return { risk: 'confirm', title: folder ? 'Move this file?' : 'Rename this file?', detail: listed([{ from, to }]), go: () => moveAll([{ from, to }], ctx) };
      },
    },
    open_many: {
      description: 'Open several apps or websites at once.',
      props: { names: str('Names with commas, e.g. notepad, youtube, spotify', 300) },
      prepare: loadApps,
      plan({ names }, ctx) {
        const list = [...new Set(names.split(/,|\band\b|\baur\b/i).map((n) => n.trim()).filter(Boolean))];
        if (list.length > 8) reject('That is a lot. Give me at most 8 at once.');
        const plans = list.map((name) => (/^[^\s.]+(\.[^\s.]+)+$/.test(name) ? kit.TOOLS.open_website.plan({ url: name }, ctx) : kit.TOOLS.open_app.plan({ name }, ctx)));
        return { risk: plans.every((p) => p.risk === 'safe') ? 'safe' : 'confirm', title: `Open these ${plans.length}?`, detail: plans.map((p) => p.detail).join('\n'), go: async () => {
          const done = [];
          for (const p of plans) done.push(await p.go());
          return { ok: done.every((d) => d.ok), message: done.map((d) => d.message).join('\n') };
        } };
      },
    },
  };
  return { ...typing, ...writing, ...reading, ...filing };
};

// Offered to the model only when the user's own words match, as in CUES of brain.js. English and Hinglish.
const has = (...parts) => new RegExp(parts.join('|'), 'i');
const both = (a, b) => `\\b(?:${a})\\b.*\\b(?:${b})\\b|\\b(?:${b})\\b.*\\b(?:${a})\\b`; // in any order
const LIKH = 'likh\\w*|bana\\w*', BHEJ = 'send|bhej\\w*', KARO = 'kar(?:o|do|na|dena)?|dena|do', URL_LIKE = '[a-z0-9-]+\\.(?!(?:txt|md|csv|json|log|docx|pdf|png|jpe?g)\\b)[a-z]{2,}(?:/\\S*)?';
const MAIL = 'e-?mails?|gmail|mail', CHATS = 'whats ?app|telegram|sms|text message|message|msg|messages?|sandesh';
export const HAND_CUES = {
  type_text: has('^(?:please |now |can you |zara |ab )*type\\b(?! of\\b)', both('type', `${KARO}|for me|here|into|yahan|idhar|isme|ismein`), both('yahan|idhar|isme|ismein|here|cursor', `likh\\w*|write|paste`)),
  press_keys: has('\\b(?:press|hit|daba\\w*)\\b', '\\b(?:shortcut|undo|redo|select all|new tab|naya tab|next tab)\\b', `\\b(?:copy|paste|save|refresh)\\b.*\\b(?:${KARO}|it|this|that|here|page)\\b`),
  close_app: has(both('close|band', 'app|window|notepad|chrome|browser|edge|word|excel|paint|spotify|calculator|tab|vlc|whatsapp|telegram'), '^\\W*close\\b'),
  write_email: has(`^(?!.*\\b(?:${BHEJ})\\b).*\\b(?:${MAIL})\\b`, both(MAIL, `write|draft|compose|${LIKH}`)),
  send_email: has(both(MAIL, BHEJ)),
  write_message: has(`^(?!.*\\b(?:${BHEJ}|sent|got|received)\\b).*\\b(?:${CHATS})\\b`, both(CHATS, `write|draft|${LIKH}`)),
  send_message: has(both(CHATS, BHEJ), both(BHEJ, '\\d{7,}')),
  read_page: has(both('read|summari[sz]e|padh\\w*|page|article|check|dekh\\w*|bata\\w*|says?', `https?:.*|${URL_LIKE}`)),
  scrape_page: has(both('scrape|extract|csv|tables?|links|prices?|nikal\\w*|save|download|contact', `https?:.*|${URL_LIKE}`), '\\bscrap(?:e|ing)\\b'),
  // Facts about the world are looked up, because a small model happily invents them. Talk about you, me or the screen is not such a question.
  web_answer: /\b(?:wikipedia|wiki|wiktionary|look(?:ing)? up|meaning of|definition|define|matlab)\b|^(?!.*\b(?:you|your|yours|i|me|my|mine|we|us|our|this|that|these|he|she|they|it|screen|camera|tum\w*|tu|ter[aie]|aap\w*|main|mujhe|mer[aie]|hum\w*|yeh?|woh?|kholo|joke|weather|news|time)\b)(?:.*\b(?:who (?:is|was|are|were|invented|wrote|won|discovered|made|built|founded|painted|directed)|when (?:was|did|were)|where (?:is|was|are)|which (?:is|was|country|city|planet|animal|river)|what (?:is|was|are) (?:the )?(?:capital|population|height|largest|biggest|smallest|longest|tallest|currency|speed|distance|national)|how (?:tall|far|old|deep|long|big|many people)|(?:kaun|kon) (?:tha|thi|the|hai)|kab (?:hua|hui|bana|bani)|kahan (?:hai|tha)|(?:capital|rajdhani) (?:kya|kaun)\w*)\b)/i,
  read_file: has(both('read|summari[sz]e|padh\\w*|open and tell|bata\\w*|what.?s in|inside', '\\w+\\.(?:txt|md|csv|json|log|docx|pdf|png|jpe?g)|files?|pdf|document|resume|cv|notes?')),
  search_inside_files: has(both('files?|documents?|docs|notes', 'contain\\w*|inside|mention\\w*|with the words?|which|andar|jis ?me(?:in)?'), both('search|find|dh(?:oo?|u)ndh?\\w*', 'files?|documents?|docs|notes')),
  visualize: has('\\bvisuali[sz]\\w*', both('picture|diagram|mind ?map|universe', 'documents?|files?|pdf|notes|report')),
  clipboard_read: has('\\bclipboard\\b', '\\b(?:i|i.ve|just|maine) (?:just )?cop(?:y|ied)\\b', '\\bcopied text\\b', '\\bcopy kiya\\b'),
  tidy_folder: has(both('tidy|organi[sz]e|sort|clean ?up|arrange|jama\\w*|saaf|sambhal\\w*', 'downloads?|desktop|documents|folder|files?')),
  undo_moves: has(both('undo|put (?:it|them|everything) back|wapas|waapas', 'tidy|moves?|files?|rename|folder|downloads?|desktop')),
  move_or_rename: has(both('rename|move|naam badl\\w*|le ja\\w*|shift', 'files?|to|downloads?|desktop|documents|pictures|folder|\\w+\\.\\w{2,4}|ko|mein|me')),
  open_many: has('\\b(?:open|launch|start)\\b.*(?:,|\\band\\b|\\baur\\b)', '(?:,|\\band\\b|\\baur\\b).*\\b(?:khol\\w*|chalu|open kar\\w*)\\b'),
};
// Tools whose results contain text written by strangers (web pages, files). After one of these, nothing may be opened, typed or sent.
export const HAND_READS = ['read_page', 'web_answer', 'scrape_page', 'read_file', 'search_inside_files', 'clipboard_read'];

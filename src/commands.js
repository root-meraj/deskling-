// Instant commands without AI, in English and Hinglish. A wrong match is worse than no match:
// every pattern must cover the whole sentence, and anything unclear returns null so the model handles it.
import { APPS, SITES } from './tools.js';

export const NEGATION = /\b(don'?t|do not|never|not|no|without|mat|nahi|nahin|nhi|won'?t|can'?t)\b/i;
const QUESTION = /\?|\b(how|what|why|when|where|who|which|kya|kaise|kese|kyu|kyun|kyon|kab|kahan|kaha|kaun|kitna|kitni|kitne)\b|^(is|are|was|do (?!(sec|min|hour|ghant))|does|did|can|could|will|would|should)\b/i;
export const MULTI = /[,;&\n]|\.\s|\b(and|then|aur|phir|fir|after that|uske baad)\b/i;

const KAR = '(?:kar ?(?:o|do|de|dena|dijiye)?|karna|kijiye)';
const GIVE = '(?:do|de|dena|dijiye)';
const OPEN = `(?:khol(?:o|na)?|khol ?${GIVE}|open ${KAR}|(?:start|chalu|shuru) ${KAR}|chalao|chala ${GIVE})`;
const PC = '(?:(?:my|the|this|mera|apna) )?(?:computer|pc|laptop|system)';
const OFF = '(?:shut ?down|switch off|turn off|off|band)';
const SOUND = '(?:the )?(?:volume|sound|awaa?z|aawaa?z)';
const SONG = '(?:the |this )?(?:music|song|track|gaana|gana|video)';
const N = '(\\d+(?:\\.\\d+)?|an?|half an|one|two|five|ten|ek|do|teen|paanch|panch|das|pandrah|bees|tees|aadha|aadhe)';
const UNIT = '(sec(?:ond)?s?|min(?:ute)?s?|minat|hours?|hrs?|ghant[ae]y?)';
const REMIND = `yaad (?:dila(?:na|o)?|dila ${GIVE}|kara(?:na)?|karwana|kara ${GIVE})`;
const NUMBERS = { a: 1, an: 1, one: 1, two: 2, five: 5, ten: 10, 'half an': 0.5, ek: 1, do: 2, teen: 3, paanch: 5, panch: 5,
  das: 10, pandrah: 15, bees: 20, tees: 30, aadha: 0.5, aadhe: 0.5 };

const call = (tool, args = {}) => () => ({ tool, args });
const press = (keys) => ({ tool: 'press_keys', args: { keys: keys.toLowerCase().replace(' ', '_') } });
const power = (action) => call('power', { action });
const volume = (change) => call('set_volume', { change });
const media = (action) => call('media', { action });
const perform = (action) => call('perform', { action });
const youtube = (q) => /^(it|this|that|isko|ise|yeh?|woh?)$/i.test(q) ? null
  : { tool: 'open_website', args: { url: 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: q }) } };
const search = (query) => /^(it|this|that|isko|ise|yeh?|woh?)$/i.test(query) || /\b(files?|folders?|documents?|computer|pc|laptop)\b/i.test(query) ? null
  : { tool: 'web_search', args: { query } };
const toMinutes = (n, unit) => (NUMBERS[n.toLowerCase()] ?? Number(n)) * (/^s/i.test(unit) ? 1 / 60 : /^m/i.test(unit) ? 1 : 60);
// The one duration in a sentence, or null when there is none or more than one.
export const minutesIn = (text) => {
  const all = [...text.matchAll(new RegExp(`\\b${N}[ -]?${UNIT}\\b`, 'gi'))];
  return all.length === 1 ? toMinutes(all[0][1], all[0][2]) : null;
};
const timer = (n, unit, message) => {
  const minutes = toMinutes(n, unit);
  if (!(minutes >= 0.05 && minutes <= 1440)) return null;
  return { tool: 'set_timer', args: { minutes, ...(message && { message }) } };
};
const open = (name, folder) => {
  const key = name.toLowerCase();
  if (folder || /^(downloads|documents|desktop)$/.test(key)) {
    return /^(desktop|documents|downloads|pictures|music|videos|deskling)$/.test(key) ? { tool: 'open_folder', args: { folder: key } } : null;
  }
  if (Object.hasOwn(APPS, key)) return { tool: 'open_app', args: { name: key } };
  return Object.hasOwn(SITES, key) ? { tool: 'open_website', args: { url: SITES[key] } } : null;
};

// First match wins. Rules marked true may contain question words in their free text ("search for how to tie a tie").
const RULES = [
  [`press (?:the )?(enter|escape)(?: key| button)?|(enter|escape) (?:dabao|daba ${GIVE}|press ${KAR})`, (a, b) => press(a ?? b)],
  [`press (undo|redo|copy|paste|save|select all)|(undo|redo|copy|paste|save|select all) ${KAR}`, (a, b) => press(a ?? b)],
  ['open (?:a )?new tab|(?:new|naya) tab kholo?', () => press('new_tab')],
  [`(?:tidy|clean|organi[sz]e|sort)(?: up)? (?:the |my )?(downloads|desktop|documents)(?: folder)?|(?:tidy|organi[sz]e|sort) up (?:the |my )?(downloads|desktop|documents)(?: folder)?|(downloads|desktop|documents)(?: folder)? (?:ko )?(?:tidy|organi[sz]e|arrange|sort) ${KAR}`,
    (a, b, c) => ({ tool: 'tidy_folder', args: { folder: (a ?? b ?? c).toLowerCase() } })],
  [`undo (?:the )?(?:tidy|tidying|moves?|rename)|put (?:my |the )?files back|(?:files|tidy) wapas ${KAR}`, call('undo_moves')],
  [`read (?:the |my )?clipboard|read what i (?:just )?copied|clipboard padho|(?:maine )?jo copy kiya(?: hai)?(?: wo(?:h)?)? padho`, call('clipboard_read')],
  [`visuali[sz]e (.+)|(.+?) (?:ko )?visuali[sz]e ${KAR}|(?:draw|make|create|show(?: me)?)(?: me)? (?:a |the )?(?:3d )?(?:picture|visuali[sz]ation|visual|mind ?map|diagram|universe) (?:of|for|from) ((?:this|my|the) (?:document|file|pdf|notes?|report)|.+\\.\\w{2,4})`, (a, b, c) => {
    const name = (a ?? b ?? c).replace(/^(?:the|my|mer[aie]) /i, '').replace(/ (?:document|file)$/i, '');
    return { tool: 'visualize', args: /^(?:it|(?:this|that|is|iss|us|ye|yeh|a|an|current|open)\b.*|document|file|pdf|report|doc)$/i.test(name) && !/\.\w{2,4}$/.test(name) ? {} : { file: name.replace(/^(?:this|that|is|iss) /i, '') } };
  }],
  [`search (?:for )?(.+) on youtube|play (.+) on youtube|youtube (?:pe|par|pr) (.+?) (?:search ${KAR}|chalao|chala ${GIVE}|lagao|laga ${GIVE}|bajao|dikhao)`,
    (a, b, c) => youtube(a ?? b ?? c)],
  [`(?:search|google) (?:(?:google|the web|the internet|online) )?for (.+)|search (.+) on google|google (?:pe|par|pr) (.+?) search ${KAR}|(.+?) (?:google|search) ${KAR}`,
    (a, b, c, d) => search(a ?? b ?? c ?? d), true],

  [`shut ?down(?: ${PC})?|(?:turn|switch|power) off ${PC}|(?:turn|switch|shut) ${PC} (?:off|down)|${PC} (?:ko )?${OFF} ${KAR}|shut ?down ${KAR}`, power('shutdown')],
  [`(?:restart|reboot)(?: ${PC})?|(?:${PC} (?:ko )?)?(?:restart|reboot) ${KAR}`, power('restart')],
  [`(?:put )?${PC} (?:to|ko) sleep(?: ${KAR})?|sleep ${PC}|${PC} (?:ko )?(?:sleep ${KAR}|sula ${GIVE})`, power('sleep')],
  [`lock(?: (?:${PC}|(?:the |my )?screen))?|(?:${PC}|screen) (?:ko )?lock ${KAR}`, power('lock')],
  [`(?:cancel|abort|stop) (?:the )?(?:shut ?down|restart|reboot)|(?:shut ?down|restart|reboot) (?:cancel ${KAR}|roko|rok ${GIVE})`, power('cancel')],

  [`${SOUND} up|(?:increase|raise|turn up) ${SOUND}|turn ${SOUND} up|${SOUND} (?:badha(?:o|na)?|badha ${GIVE}|(?:up|tez|zyada) ${KAR})|(?:make it )?louder`, volume('up')],
  [`${SOUND} down|(?:decrease|lower|reduce|turn down) ${SOUND}|turn ${SOUND} down|${SOUND} (?:ghata(?:o|na)?|ghata ${GIVE}|(?:down|kam|dheer[ei]|dheema) ${KAR})|(?:make it )?quieter`, volume('down')],
  [`(?:un)?mute(?: (?:${SOUND}|${PC}))?|(?:${SOUND} (?:ko )?)?(?:un)?mute ${KAR}|${SOUND} band ${KAR}`, volume('mute')],
  [`(?:play|pause|resume) ${SONG}|pause|(?:music|song|video) (?:play|pause|stop|band) ${KAR}|(?:music|song|video) (?:chalao|chala ${GIVE}|roko|rok ${GIVE})`, media('play_pause')],
  [`(?:next|skip) ${SONG}|(?:agla|next) ${SONG} (?:chalao|chala ${GIVE}|lagao|laga ${GIVE}|bajao)`, media('next')],
  [`(?:previous|last) ${SONG}|play (?:the )?previous ${SONG}|(?:pichla|previous) ${SONG} (?:chalao|chala ${GIVE}|lagao|laga ${GIVE}|bajao)`, media('previous')],

  [`(?:set |start )?(?:a |an )?(?:timer|alarm) (?:for |of )?${N} ${UNIT}|(?:set |start )?(?:a )?${N} ${UNIT} timer|${N} ${UNIT} ka (?:timer|alarm)(?: (?:lagao|laga ${GIVE}|(?:set|start|shuru) ${KAR}))?`,
    (a, b, c, d, e, f) => timer(a ?? c ?? e, b ?? d ?? f)],
  [`remind me (?:in|after) ${N} ${UNIT} (?:to|about|that) (.+)`, timer],
  [`remind me (?:to|about|that) (.+) (?:in|after) ${N} ${UNIT}`, (text, n, unit) => timer(n, unit, text)],
  [`(?:mujhe )?${N} ${UNIT} (?:baad|bad|mein|me|main)(?: mujhe)?(?: (.+?))??(?: k[iae](?: liye)?)? ${REMIND}`, timer],
  [`(?:mujhe )?(.+?)(?: k[iae](?: liye)?)? ${REMIND} ${N} ${UNIT} (?:baad|bad|mein|me|main)`, (text, n, unit) => timer(n, unit, text)],

  [`(?:take a note|make a note|note down|note)(?: that|:) (.+)|note down (.+)|note (?:${KAR}|likho|likh lo|kar lo):?(?: ki)? (.+)`,
    (a, b, c) => ({ tool: 'take_note', args: { text: a ?? b ?? c } })],
  [`(?:check |show )?(?:${PC}|battery|ram|memory|disk|storage)(?: ka)? (?:status|health)(?: (?:batao|dikhao|check ${KAR}))?|check (?:the |my )?(?:battery|ram|memory|disk|storage)|(?:battery|ram|memory|disk|storage) (?:batao|dikhao|check ${KAR})`,
    call('system_status')],

  [`(?:use|show(?: me)?|unleash|activate|do) (?:your |the )?(?:super ?)?powers?(?: again)?|super ?powers?|(?:apni |apna |tumhari )?(?:super ?)?(?:power|shakti) (?:dikhao|dikha ${GIVE}|use ${KAR}|chalao)`, perform('power')],
  [`(?:dance|sing|jam|groove)(?: along)? (?:to|with) (?:the |my |this )?(?:music|song|beat)|(?:sing|dance|jam) along|let'?s jam|(?:is |iss )?(?:music|gaa?ne|song) (?:pe|par|pr|ke saath) (?:naa?cho|dance ${KAR}|gao)`, perform('jam')],
  ['sing(?: me)?(?: (?:a|your) song)?(?: for me)?|(?:ek |koi )?(?:gaana|gana|song) (?:gao|gaao|ga do|gaa do|suna do|sunao)', perform('sing')],
  [`(?:do a )?dance(?: for me| with me)?|na{1,2}cho|na{1,2}ch(?: ke)? dikhao|(?:ek )?dance (?:${KAR}|dikhao)|thumka lagao`, perform('dance')],
  [`jump|ku?o?odo|jump ${KAR}`, perform('jump')],
  [`spin(?: around)?|ghumo|ghoom jao|spin ${KAR}`, perform('spin')],
  [`wave(?: at me| to me)?|wave ${KAR}|tata karo`, perform('wave')],
  ['laugh|ha[ns]?so|hans ke dikhao', perform('laugh')],
  ['sit(?: down)?|baith jao|baitho', perform('sit')],
  ['go to sleep|take a nap|so ja(?:o)?', perform('sleep')],
  ["(?:let'?s )?play (?:with (?:a |the )?)?(?:ball|catch)|(?:chalo )?ball (?:khelo|khelte hain|khelein)", perform('ball')],
  ['follow me|follow (?:my |the )?(?:cursor|mouse)|(?:mere|cursor ke|mouse ke) (?:peeche|piche) (?:aao|aa jao|chalo)', perform('follow')],
  ["(?:let'?s )?(?:play )?(?:peek ?a ?boo|hide and seek)|chh?up+an chh?up+ai(?: (?:khelo|khelte hain))?", perform('peekaboo')],
  ['boop(?: your nose)?', perform('boop')],
  ['tickle(?: tickle)*|gudgudi', perform('tickle')],
  [`(?:get |be |grow |become |make yourself )?(?:bigger|larger|big)|grow(?: up)?|bad[ae] (?:${KAR}|ho ja(?:o)?)`, perform('bigger')],
  [`(?:get |be |become |make yourself )?(?:smaller|small|tiny)|shrink|chh?ot[ae] (?:${KAR}|ho ja(?:o)?)`, perform('smaller')],
  ['catch(?: it| this| the ball)?|ball pakdo', perform('catch')],
  ['yawn|jamhai lo', perform('yawn')],
  ['stretch|angdai lo', perform('stretch')],
  ['(?:give me|gimme) a hug|hug me|gale lago', perform('love')],
  ['(?:get|be) angry|gussa (?:karo|ho jao)', perform('angry')],
  ['(?:stop|quit) (?:dancing|singing)|naachna band karo|gaana gana band karo', perform('idle')],

  [`(?:close|quit|exit) (?:the |my )?(.+?)(?: app| window)?|(.+?)(?: app| window)? (?:ko )?(?:band|close) ${KAR}`,
    (a, b) => (Object.hasOwn(APPS, (a ?? b).toLowerCase()) ? { tool: 'close_app', args: { app: (a ?? b).toLowerCase() } } : null)],
  [`(?:open|launch|start)(?: up)?(?: the| my)? (.+?)( folder)?(?: app| website| site)?|(.+?)( folder)?(?: app| website| site)?(?: ko)? ${OPEN}`,
    (a, af, b, bf) => open(a ?? b, af ?? bf)],
].map(([pattern, build, freeText]) => [new RegExp(`^(?:${pattern})$`, 'i'), build, freeText]);

// Here the person dictates words for a page or another human. Those may contain "not", "and" or questions, so these are tried on the raw text, before the checks.
const NUMBER = '(\\+?\\d[\\d ()-]{7,18}\\d)', MAIL_TO = '([^\\s@,;:]+@[^\\s@,;:]+\\.[a-z]{2,})', PAGE = '((?:https?://)?(?:[a-z0-9-]+\\.)+(?!(?:txt|md|csv|json|log|docx|pdf|png|jpe?g|exe|py|js)\\b)[a-z]{2,}(?:/\\S*)?)';
const message = (app, to, text) => ({ tool: 'write_message', args: { app: app.toLowerCase(), to: to.trim(), text } });
const DICTATED = [
  ['type(?: this)?:\\s*([^]+)|(?:yeh? |ye )?type (?:karo|kar do):\\s*([^]+)|type "([^"]+)"|"([^"]+)" type (?:karo|kar do)', (a, b, c, d) => ({ tool: 'type_text', args: { text: a ?? b ?? c ?? d } })],
  [`(?:write (?:a )?)?(whatsapp|telegram|sms)(?: message)?(?: to)? ${NUMBER}\\s*(?::|,? saying)\\s*([^]+)`, message],
  [`message ${NUMBER} on (whatsapp|telegram)\\s*(?::|,? saying)\\s*([^]+)`, (to, app, text) => message(app, to, text)],
  [`${NUMBER} ko (whatsapp|telegram|sms)(?: message)? (?:likho|likh do):\\s*([^]+)`, (to, app, text) => message(app, to, text)],
  [`(?:write (?:an )?)?e?-?mail(?: to)? ${MAIL_TO}\\s*:\\s*([^]+)|${MAIL_TO} ko e?-?mail (?:likho|likh do):\\s*([^]+)`, (a, b, c, d) => ({ tool: 'write_email', args: { to: a ?? c, body: b ?? d } })],
  [`read (?:the (?:page|site|website) )?${PAGE}|${PAGE} (?:ko )?(?:padho|padh do)`, (a, b) => ({ tool: 'read_page', args: { url: a ?? b } })],
  ['look up (.{2,150}?)(?: (?:on|in) wikipedia)?|search wikipedia for (.{2,150})|wikipedia (?:pe|par|pr|mein|me) (.{2,150}?) (?:dekho|dhoo?ndho|search karo|search kar do)', (a, b, c) => ({ tool: 'web_answer', args: { question: (a ?? b ?? c).trim() } })],
  ['(?:search|look|find) inside (?:all )?(?:my |the )?(?:files|documents|docs|notes) for (.{2,100})|find (?:files|documents) (?:containing|with the words?) (.{2,100})', (a, b) => ({ tool: 'search_inside_files', args: { words: (a ?? b).replace(/^"|"$/g, '') } })],
].map(([pattern, build]) => [new RegExp(`^(?:(?:please|hey|ok|zara) )?(?:${pattern})$`, 'i'), build]);

/** The user's own request without the words they dictate: 'email bob that I can not come' is not a "do not". */
export const ownWords = (text) => (/\b(type|e-?mail|mail|message|msg|whatsapp|telegram|sms|write|likh\w*|bhej\w*)\b/i.test(text)
  ? text.replace(/"[^"]*"|\u201C[^\u201D]*\u201D/g, '""').replace(/(:\s|\b(saying|says|that|telling|ki|bolo)\b)[^]*$/i, '$1') : text);

const LEAD = /^(?:hey|hi|ok|okay|please|pls|plz|zara|jara|bhai|yaar|arre|ab|abhi)\s+/i;
const TAIL = /\s+(?:please|pls|plz|na|yaar|bhai|now|right now|abhi|zara|jara|for me)$/i;

export function matchCommand(text) {
  if (typeof text !== 'string' || text.length > 2000) return null;
  for (const [regex, build] of DICTATED) {
    const m = regex.exec(text.trim());
    if (m) return build(...m.slice(1));
  }
  if (text.length > 300) return null;
  let s = text.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!\s]+$/, '');
  while (LEAD.test(s)) s = s.replace(LEAD, '');
  while (TAIL.test(s)) s = s.replace(TAIL, '');
  if (!s || NEGATION.test(s) || MULTI.test(s.replace(/hide and seek/i, '')) || s.includes('?')) return null;
  const question = QUESTION.test(s) && !/^iss? .+ (?:ko|pe|par|pr|ke saath) .+/i.test(s); // "is document ko..." is Hindi for this
  for (const [regex, build, freeText] of RULES) {
    if (question && !(freeText && /^(search|google) .*?\bfor\b/i.test(s))) continue;
    const m = regex.exec(s);
    if (m) return build(...m.slice(1));
  }
  return null;
}

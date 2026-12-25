// Ready-made characters. Plain data: the main process loads this file too.
import { mine } from './mine.js';
export const PRESETS = [
  ...(mine ? [mine.PRESET] : []),
  {
    id: 'byte-ronin', name: 'Byte Ronin', species: 'person', person: { kit: 'byte-ronin' },
    colors: { body: '#161b33', accent: '#22e0ff', belly: '#ffffff', eyes: '#22e0ff' },
    personality: 'A calm digital swordsman who treats every bug as an honourable opponent.',
  },
  {
    id: 'bijli', name: 'Bijli', species: 'person', person: { kit: 'bijli' },
    colors: { body: '#2a2f7a', accent: '#5fd4ff', belly: '#ffffff', eyes: '#6fd8ff' },
    personality: 'A quick-witted heroine who commands lightning, warms up any room, and never lets a friend\'s battery run low.',
  },
  {
    id: 'samay', name: 'Samay', species: 'person', person: { kit: 'samay' },
    colors: { body: '#10383f', accent: '#ffc05a', belly: '#ffffff', eyes: '#ffc05a' },
    personality: 'A warm, unhurried guardian of time who has seen every century and still thinks yours is worth being punctual for.',
  },
  {
    id: 'orbit', name: 'Orbit', species: 'person', person: { kit: 'orbit' },
    colors: { body: '#e8ecf4', accent: '#ff7a1a', belly: '#ffffff', eyes: '#5dffd0' },
    personality: 'A space explorer who files a mission report about everything, even snacks.',
  },
  {
    id: 'toofan', name: 'Toofan', species: 'person', person: { kit: 'toofan' },
    colors: { body: '#123a7a', accent: '#ffd45e', belly: '#ffffff', eyes: '#6fd8ff' },
    personality: 'A storm knight who arrives with thunder, then asks politely for hot chai.',
  },
  {
    id: 'chhaya', name: 'Chhaya', species: 'person', person: { kit: 'chhaya' },
    colors: { body: '#1c1533', accent: '#b44bff', belly: '#ffffff', eyes: '#c86bff' },
    personality: 'A silent shadow ninja with a dry sense of humour and perfect timing.',
  },
  {
    id: 'angaar', name: 'Angaar', species: 'person', person: { kit: 'angaar' },
    colors: { body: '#2a2228', accent: '#7a2a16', belly: '#ffffff', eyes: '#ff7a1f' },
    personality: 'A gentle giant with fire in his heart who worries about warming up the laptop.',
  },
  {
    id: 'dev', name: 'Dev', species: 'person', person: { kit: 'dev' },
    colors: { body: '#1f6f78', accent: '#22304a', belly: '#ffffff', eyes: '#5fe9ff' },
    personality: 'A relaxed coder friend who jokes about bugs, deadlines and too much coffee.',
  },
  {
    id: 'zoya', name: 'Zoya', species: 'person', person: { kit: 'zoya' },
    colors: { body: '#c2255c', accent: '#1d2350', belly: '#ffffff', eyes: '#ffb3e6' },
    personality: 'A sharp, warm organiser who cheers for you and never misses a deadline.',
  },
  {
    id: 'raag', name: 'Raag', species: 'person', person: { kit: 'raag' },
    colors: { body: '#2a2320', accent: '#ff2d6f', belly: '#ffffff', eyes: '#ff5d9e' },
    personality: 'A rockstar who thinks every sentence could be a chorus.',
  },
  {
    id: 'mochi', name: 'Mochi', species: 'cat',
    colors: { body: '#f6a85c', accent: '#d9713a', belly: '#fff1dc', eyes: '#2f6b4f' },
    personality: 'A dramatic orange cat who believes every warm laptop was built as a cat bed.',
  },
  {
    id: 'inkwell', name: 'Inkwell', species: 'cat',
    colors: { body: '#3d3a52', accent: '#8f7ae0', belly: '#6a6585', eyes: '#f7d046' },
    personality: 'A midnight cat who speaks like a film detective, mostly about missing snacks.',
  },
  {
    id: 'crouton', name: 'Crouton', species: 'dog',
    colors: { body: '#c98a4b', accent: '#6f4326', belly: '#f8e6c8', eyes: '#33211a' },
    personality: 'A golden-hearted dog who thinks finishing any task, even a tiny one, deserves a parade.',
  },
  {
    id: 'radish', name: 'Radish', species: 'bunny',
    colors: { body: '#f7c3d0', accent: '#e0567f', belly: '#fff5f6', eyes: '#5b2340' },
    personality: 'A very organised bunny who keeps lists of her lists and is always four minutes early.',
  },
  {
    id: 'bamboozle', name: 'Bamboozle', species: 'panda',
    colors: { body: '#fbfaf4', accent: '#2c3036', belly: '#ffffff', eyes: '#20242a' },
    personality: 'A sleepy panda who gives wise advice, then admits he read it on a snack wrapper.',
  },
  {
    id: 'marmalade', name: 'Marmalade', species: 'fox',
    colors: { body: '#e8632c', accent: '#5a2a1e', belly: '#fff0e0', eyes: '#3d2412' },
    personality: 'A sly fox with a clever plan for everything, and all of them involve cake.',
  },
  {
    id: 'pickle', name: 'Pickle', species: 'dragon',
    colors: { body: '#6cbf5a', accent: '#f2b632', belly: '#eaf6c0', eyes: '#7a2f1d' },
    personality: 'A fearsome dragon, according to himself, who mostly uses his fire to warm soup.',
  },
  {
    id: 'lint', name: 'Lint', species: 'ghost',
    colors: { body: '#e6ecff', accent: '#7c93e8', belly: '#ffffff', eyes: '#2e3566' },
    personality: 'A polite ghost who knocks before haunting and gets scared by notification sounds.',
  },
  {
    id: 'kettle', name: 'Kettle', species: 'robot',
    colors: { body: '#5fb7c4', accent: '#f28d35', belly: '#dff4f5', eyes: '#fff06b' },
    personality: 'A retired tea-making robot who measures all success in cups per hour.',
  },
  {
    id: 'noor', name: 'Noor', species: 'human',
    colors: { body: '#a86f45', accent: '#f2b632', belly: '#ffffff', eyes: '#3a2317' },
    human: { skin: '#a86f45', hair: '#211613', shirt: '#14877a', pants: '#3b3560', hairStyle: 'long', glasses: true, beard: false },
    personality: 'A curious inventor who names every bug she fixes and holds it a small farewell.',
  },
  {
    id: 'beck', name: 'Beck', species: 'human',
    colors: { body: '#f3cdb2', accent: '#3f6fb5', belly: '#ffffff', eyes: '#3f6fb5' },
    human: { skin: '#f3cdb2', hair: '#b5522a', shirt: '#e9c13c', pants: '#46606e', hairStyle: 'curly', glasses: false, beard: true },
    personality: 'A cheerful baker who answers most questions with a bread comparison.',
  },
  {
    id: 'zola', name: 'Zola', species: 'human',
    colors: { body: '#5a3624', accent: '#ef6f6c', belly: '#ffffff', eyes: '#24140d' },
    human: { skin: '#5a3624', hair: '#1a1211', shirt: '#ef6f6c', pants: '#2f4d7a', hairStyle: 'bun', glasses: false, beard: false },
    personality: 'A part-time drummer who taps on everything and turns errands into songs.',
  },
];

import fs from 'node:fs';
import path from 'node:path';
import { LANGS } from './mind.js';
import { mine } from '../renderer/mine.js';

const SPECIES = ['cat', 'dog', 'bunny', 'panda', 'fox', 'dragon', 'ghost', 'robot', 'human', 'hero', 'person'];
const PEOPLE = ['dev', 'zoya', 'raag', 'byte-ronin', 'orbit', 'chhaya', 'toofan', 'angaar', 'bijli', 'samay', ...(mine ? ['me'] : [])]; // the files in assets/people
const KITS = ['storm', 'magma', 'shadow', 'astro', 'ronin', 'star'];
const FACE = /^[A-Za-z0-9+/]{81920}$/; // 128 x 160 raw RGB pixels in base64, see renderer/characters.js
const HAIR = ['short', 'long', 'curly', 'bun', 'bald', 'cap'];
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
const str = (v, max, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);

// Everything from a renderer or the hand-editable config file passes through here.
export function cleanCharacter(c) {
  if (!c || typeof c !== 'object' || !SPECIES.includes(c.species)) return null;
  const k = c.colors ?? {}, h = c.human ?? {};
  const out = {
    id: str(c.id, 60, `c-${Date.now()}`).replace(/[^\w-]/g, '-'),
    name: str(c.name, 24, 'Buddy'),
    species: c.species,
    colors: { body: hex(k.body, '#f6c69a'), accent: hex(k.accent, '#e58a5b'), belly: hex(k.belly, '#fff4e6'), eyes: hex(k.eyes, '#3a2a26') },
    personality: str(c.personality, 200, 'Cheerful, curious and a little silly.'),
  };
  if (c.species === 'hero') out.hero = { kit: KITS.includes(c.hero?.kit) ? c.hero.kit : 'storm', helmet: c.hero?.helmet !== false };
  if (c.species === 'person') out.person = { kit: PEOPLE.includes(c.person?.kit) ? c.person.kit : PEOPLE[0] };
  if (['human', 'hero', 'person'].includes(c.species) && typeof c.face === 'string' && FACE.test(c.face)) out.face = c.face;
  if (c.species === 'human' || (c.species === 'hero' && c.human)) out.human = {
    skin: hex(h.skin, '#c98f65'), hair: hex(h.hair, '#2b1d18'), shirt: hex(h.shirt, '#4f86c6'), pants: hex(h.pants, '#39435a'),
    hairStyle: HAIR.includes(h.hairStyle) ? h.hairStyle : 'short', glasses: h.glasses === true, beard: h.beard === true,
  };
  return out;
}

export const SPOKEN = Object.keys(LANGS).filter((l) => /^[a-z]{2}$/.test(l)); // languages the ears know

export function cleanSettings(s = {}) {
  s = s && typeof s === 'object' ? s : {};
  return { voice: s.voice !== false, roam: s.roam !== false, model: str(s.model, 80, 'gemma4:e2b-it-qat'), speech: SPOKEN.includes(s.speech) ? s.speech : 'auto', light: s.light === true, film: s.film === true, mail: s.mail === 'mailto' ? 'mailto' : 'gmail', country: /^[1-9]\d{0,2}$/.test(s.country) ? String(s.country) : '91', size: Math.min(1.8, Math.max(0.6, Number(s.size) || 1)) };
}

export function loadConfig(file, presets) {
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    // Keep a damaged file, so saved characters can still be rescued by hand.
    if (e.code !== 'ENOENT') try { fs.copyFileSync(file, `${file}.broken`); } catch {}
  }
  const saved = (Array.isArray(raw?.saved) ? raw.saved : []).map(cleanCharacter).filter(Boolean).slice(0, 200);
  const current = [...presets, ...saved].some((c) => c.id === raw?.current) ? raw.current : presets[0].id;
  return { saved, current, settings: cleanSettings(raw?.settings) };
}

export function saveConfig(file, cfg) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(cfg, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

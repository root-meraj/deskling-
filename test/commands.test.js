import test from 'node:test';
import assert from 'node:assert/strict';
import { matchCommand } from '../src/commands.js';

const short = (text) => { const m = matchCommand(text); return m && [m.tool, ...Object.values(m.args)].join(' '); };

const YES = {
  'open notepad': 'open_app notepad', 'Please open the calculator!': 'open_app calculator', 'notepad kholo': 'open_app notepad',
  'chrome khol do': 'open_app chrome', 'bhai spotify chalao': 'open_app spotify', 'vs code open karo': 'open_app vs code',
  'youtube kholo': 'open_website https://www.youtube.com/', 'open downloads': 'open_folder downloads', 'music folder kholo': 'open_folder music',
  'computer band kar do': 'power shutdown', 'shut down my computer': 'power shutdown', 'laptop ko band karo': 'power shutdown', 'turn off the pc': 'power shutdown',
  'restart kar do': 'power restart', 'reboot': 'power restart', 'computer ko sula do': 'power sleep', 'put my laptop to sleep': 'power sleep',
  'lock my screen': 'power lock', 'pc lock kar do': 'power lock', 'cancel shutdown': 'power cancel', 'shutdown cancel karo': 'power cancel',
  'volume badhao': 'set_volume up', 'turn down the volume': 'set_volume down', 'awaaz kam karo': 'set_volume down', 'mute': 'set_volume mute',
  'pause the music': 'media play_pause', 'next song': 'media next', 'pichla gaana bajao': 'media previous',
  'gaana gao': 'perform sing', 'sing me a song': 'perform sing', 'naacho': 'perform dance', 'dance karo': 'perform dance', 'so jao': 'perform sleep',
  "let's play ball": 'perform ball', 'ball khelo': 'perform ball', 'follow me': 'perform follow', 'follow my cursor': 'perform follow',
  'mere peeche aao': 'perform follow', 'use your power': 'perform power', 'superpower dikhao': 'perform power', 'dance to my music': 'perform jam', 'sing along': 'perform jam', 'gaane pe nacho': 'perform jam', 'peekaboo': 'perform peekaboo', 'hide and seek': 'perform peekaboo', 'chhupan chhupai': 'perform peekaboo',
  'boop': 'perform boop', 'give me a hug': 'perform love', 'gussa karo': 'perform angry',
  '20 minute baad paani yaad dilana': 'set_timer 20 paani', '20 minute baad paani pine ki yaad dilana': 'set_timer 20 paani pine',
  'ek ghante baad yaad dilana': 'set_timer 60', 'do minute ka timer lagao': 'set_timer 2', 'set a timer for 5 minutes': 'set_timer 5',
  'set a timer for half an hour': 'set_timer 30', 'remind me in 10 minutes to call mom': 'set_timer 10 call mom', 'remind me to stretch in 1 hour': 'set_timer 60 stretch',
  'search for how to tie a tie': 'web_search how to tie a tie', 'biryani recipe google karo': 'web_search biryani recipe',
  'youtube pe lofi chalao': 'open_website https://www.youtube.com/results?search_query=lofi',
  'take a note: buy milk': 'take_note buy milk', 'battery check karo': 'system_status',
};
test('common commands match exactly', () => { for (const [text, want] of Object.entries(YES)) assert.equal(short(text), want, text); });

const NO = [
  // questions
  'how do I shut down a computer?', 'how do I shut down a computer', 'computer kaise band karu', 'can you restart', 'youtube kya hai', 'shutdown?', 'google kya hai',
  'should I restart my pc', 'why restart', 'what is peekaboo', 'search for cats?',
  // negations
  "don't restart", 'don\u2019t restart', 'computer band mat karna', 'do not shut down', 'restart mat karo', 'never open notepad', 'shutdown nahi karna', "don't follow me",
  // several steps
  'open notepad and youtube', 'notepad kholo aur gaana gao', 'open chrome, then dance', 'open notepad. restart',
  // only looks like a command
  'follow me on Instagram', 'I love to dance', 'my computer shut down yesterday', 'open the door', 'open my heart', 'computer band hai', 'turn off the lights', 'restart the server',
  'google is great', 'search my files for resume', 'play', 'peekaboo is my favourite game', 'cancel', 'google it', 'isko search karo', 'open evil.exe', 'notepad',
  'remind me in 1 hour 30 minutes to eat', 'set a timer for 900 hours', 'he told me to restart the computer', 'tell me a joke', 'sing karna band', 'ball', '', null,
];
test('questions, negations, multi-step and lookalikes do not match', () => { for (const text of NO) assert.equal(matchCommand(text), null, String(text)); });

# Deskling plan

A cute 3D character that lives on the desktop, entertains, and controls the PC on command. Everything runs locally.

## Principles
- Light: small transparent window (not a full-screen overlay), capped frame rate, model unloaded when idle.
- Safe: the model only *proposes* actions. Main-process code decides, and risky actions need a human click.
- Works without AI: animation, songs, timers and common commands work with Ollama off.
- No bundler, no framework. Plain ES modules, Electron, three.js.

## Version 1
- Characters: cat, dog, bunny, panda, fox, dragon, ghost, robot, chibi human. Recolour and rename.
- Photo character: the user lines up a face photo; colours are sampled on-device to make a cartoon chibi. The photo is never saved or uploaded.
- Life: walks along the taskbar, sits, naps, dances, sings, gets dizzy when shaken, can be dragged, petted and fed. Eyes follow the cursor. Mood and energy.
- Brain: Ollama chat with tools, English and Hinglish.
- PC: apps, websites, search, folders, volume, timers, system status, write code files, run commands, lock/sleep/restart/shutdown.
- Voice output using installed Windows voices.

- Play: boop the nose, tickle, keep a ball in the air together, peekaboo behind the taskbar, follow the cursor.
- Feelings: friendship that grows with care (never punishes), late-night yawns, low-battery worry.

## Later
- Voice input (Whisper), VRM import, sitting on other windows, plugins, installer, macOS/Linux.
- A program cannot start a PC that is fully off. Options: BIOS wake timer or Wake-on-LAN from a phone.

## File ownership (one writer per file)
| Files | Owner |
|---|---|
| package.json, src/main.js, src/preload.cjs, renderer/pet.* | shell |
| renderer/characters.js, renderer/songs.js, renderer/gallery.html | characters |
| src/brain.js, src/tools.js, src/commands.js, test/brain.test.js, test/tools.test.js, test/commands.test.js | brain |
| renderer/studio.html, renderer/studio.js, renderer/studio.css, renderer/photo.js, renderer/presets.js, test/photo.test.js | studio |

Renderer code imports three as `../node_modules/three/build/three.module.js`. No inline scripts (CSP is `script-src 'self'`), no network access, no eval, no innerHTML with dynamic text.

## Contracts

### CharacterConfig (plain JSON)
```js
{
  id: 'mochi', name: 'Mochi',
  species: 'cat'|'dog'|'bunny'|'panda'|'fox'|'dragon'|'ghost'|'robot'|'human',
  colors: { body: '#rrggbb', accent: '#rrggbb', belly: '#rrggbb', eyes: '#rrggbb' },
  human: { skin, hair, shirt, pants: '#rrggbb', hairStyle: 'short'|'long'|'curly'|'bun'|'bald'|'cap', glasses: bool, beard: bool }, // human only
  personality: 'one short sentence for the brain'
}
```

### renderer/characters.js
```js
export const SPECIES, ACTIONS;
// ACTIONS: idle walk sit sleep dance sing wave jump spin laugh sad think eat dizzy held
//          boop tickle catch peek yawn stretch love angry   (added: all one-shots except peek, which loops)
export function createCharacter(config) // => {
//   group,                 THREE.Group, feet at y=0, faces +Z, total height about 2 units, within x -1.1..1.1
//   play(action),          smooth blend; one-shots (wave jump spin laugh eat dizzy) return to the previous loop
//   get action(),
//   update(dt, t),         advance animation, blink, breathing (dt, t in seconds)
//   lookAt(x, y),          -1..1 each; eyes and head follow
//   setTalking(bool), setMouth(0..1), setMood('happy'|'neutral'|'sad'|'excited'|'sleepy'),
//   setFacing(-1|0|1),     turn left / front / right when walking
//   dispose() }
```

### renderer/songs.js
```js
export const SONGS; // [{ id, title }], original or public-domain tunes only
export function playSong(id, { onNote, onEnd, volume }) // => { stop() }; WebAudio synth, onNote(openness 0..1)
```

### src/commands.js
```js
export function matchCommand(text) // => { tool, args } | null. Precise, no AI. English + Hinglish. Questions never match.
```

### src/tools.js
```js
export const toolSchemas;  // Ollama tool definitions
export function describe(name, args) // => { risk: 'safe'|'confirm', title, detail } detail shows the EXACT command, path or content
export function createTools({ confirm, notify, perform }) // => { run(name, args) => Promise<{ ok, message }> }
// confirm({title, detail}) => Promise<boolean>. run() validates args, and calls confirm for every 'confirm' risk. No bypass flag.
```

### src/brain.js
```js
export function createBrain({ tools, model, host, fetch }) // => {
//   ask(text, { name, personality, mood, onToken }) => Promise<{ text, action? }>  action is one of ACTIONS
//   status() => Promise<{ ok, model, models, reason? }>, setModel(name), reset(), unload() }
```

### window.deskling (preload)
```js
getConfig() => { character, characters, settings }
saveCharacter(config), selectCharacter(id), deleteCharacter(id)
onCharacter(cb)            // current character changed
ask(text) => { text, action }
onNotify(cb), onPerform(cb), onToken(cb)
closeStudio()
```

## Update: people, size, listening, watching

- **People** (`renderer/people.js`): skinned models with the same interface as `createCharacter`, plus `ready`. `assets/motions.bin` stores how far each bone turns from rest in world space, so one file moves any skeleton with these bone names. Gestures such as waving are layered on top in code. A shader adds blinking, the talking mouth, colours, glow and your own face, so no face bones are needed.
- **Size**: `settings.size` scales the window from the feet. Page code works in 360 x 480 units and divides mouse positions by `S`.
- **Listening**: `renderer/listen.js` cuts sound into sentences, `src/ears.mjs` (its own process, ended on mute) turns them into text, which then goes through the same `ask` path as typing. The microphone permission is granted only to the pet window, only for sound, only while the button is on.
- **Watching**: `capture()` in `src/main.js` takes one small picture, `brain.look()` describes it with no tools offered. Neither switch is ever saved.
- **Test hooks**: `DESKLING_DATA` (settings folder) and `DESKLING_SCREEN` (a picture used in place of the screen).

## Update: hands, mind, voice, camera

- **Hands** (`src/hands.js`): typing, email, messages, pages, files. Everything that touches another window goes through one small Windows program that gets its job as data. The window is checked again after the click on Allow. `HAND_READS` lists tools that bring in strangers' text; after one of them the model gets no acting tools.
- **Mind** (`src/mind.js`): languages, memory, routines, reminders, focus, briefing, interpreter, diary, quizzes, stories. Plain code understands the request first; the model only writes text. `main.js` sends every message through `brain.ask`, which asks the mind first.
- **Voice** (`src/voice.mjs`, `src/speech.js`, `renderer/speaker.js`): its own process, sentence by sentence, with the mouth following the sound. `speech.js` decides language, numbers and Roman Hindi. onnxruntime-node must load before sherpa.
- **Camera** (`renderer/camera.js`): MediaPipe in a worker that can fetch only local files, since the library tries to report usage. `main.js` also cancels every web request from the windows.
- **Ears**: Whisper names the language first (`hearLanguage`), then turns the sentence into English for the commands. The interpreter keeps the original language.
- **Two heroes**: `mind.talk()` writes the lines, `onDuo` in `pet.js` puts a guest beside the hero.
- **A private hero**: `renderer/mine.js` loads `assets/people/me.js` if it is there.

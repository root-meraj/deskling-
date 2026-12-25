# Deskling

A 3D hero who lives on your Windows desktop. It walks, dances, sings, plays, talks in a human-like voice, listens in many languages, sees you and your screen when you let it, remembers what you ask it to, and does things on your PC. The AI runs on your own computer, and everything is free.

![The heroes](docs/heroes.png)

## Start

**[Full step-by-step install guide](INSTALL.md)**, with every command, and the best brain for a low-end PC.

In short, pick one way. Windows 10 or 11, 64-bit.

| Way | Do this |
| --- | --- |
| Installer | [Download Deskling-Setup-0.1.0.exe](https://github.com/root-meraj/deskling-/releases/download/v0.1.0/Deskling-Setup-0.1.0.exe) and double-click it. It needs no administrator rights. |
| Terminal | With [Node.js](https://nodejs.org) 22.12 or newer: `npx https://github.com/root-meraj/deskling-/releases/download/v0.1.0/deskling-0.1.0.tgz` |
| Source code | With Node.js: download this project and double-click **Start Deskling.cmd** |

On the first start the hero offers to set up its brain: the free app [Ollama](https://ollama.com), and then a model (4.3 GB, or 2.7 GB for a weak PC). You can do it later under *Brain, Set up my brain* in the menu. The ears (250 MB) and voices (about 90 MB for English, 37 MB for each further Indian language) download when first used.

The installer is not signed, so Windows may show "Windows protected your PC". Click *More info*, then *Run anyway*, if you got the file from this project.

Uninstall it like any other app. Your settings, memory, ears and voices stay in `%APPDATA%\deskling`: delete that folder too if you want everything gone. The brain belongs to Ollama and is removed there.

## Buttons

Point at the hero to see them. The first three are off at every start, and red while on.

| Button | What it does |
| --- | --- |
| Microphone | Listens until you mute it. It recognises the language you speak. |
| Eye | Looks at your screen every few minutes, and when you ask "what is on my screen?" |
| Camera | Looks back at you, reacts to smiles, waves and hand signs, and answers "how do I look?" |
| + and − | Size. Ctrl + scroll works too. |
| ··· | Menu: characters, voice, languages, memory, games |

Click the hero or press Ctrl+Shift+Space to chat. Hold up an open palm to make it stop talking.

## Things to say

| For | Try |
| --- | --- |
| Your PC | "open notepad", "youtube kholo", "volume up", "close chrome", "find my resume" |
| Writing | "type good morning everyone", "write an email to rahul@example.com saying I will be late", "send a WhatsApp message..." |
| Reading | "read https://example.com", "save the table from this page", "search inside my documents for invoice" |
| Files | "tidy my downloads folder", "rename...", "undo tidy" |
| Memory | "remember that my exam is on Monday", "what do you know about me?", "forget everything" |
| Routines | "when I say good morning, open spotify and tell me the news" |
| Time | "remind me every day at 8 pm to walk", "start a focus session for 25 minutes", "daily briefing" |
| Languages | "translate good night to Telugu", "interpret between Hindi and English" |
| Fun | "quiz me", "tell me a story", "mock interview", "dance", or *Try this, Invite a friend to chat* in the menu |

**Your own face:** right-click, *Characters and photo maker*, *From a photo*. The photo never leaves your computer.

## Safety

- Typing, sending, saving, moving, closing, running commands and shutting down always open a window that shows exactly what will happen. Only your click can allow it. A hand sign or a voice cannot.
- Nothing is ever deleted: there is no tool for it.
- Text from web pages, files, the screen and the clipboard can give the hero no orders. After reading a page, it cannot send, type or open anything in the same turn.
- Sound, screen pictures and camera pictures are never saved or sent anywhere. All three switch off when Windows locks or sleeps. The hero never tries to work out who somebody is.
- The windows themselves are cut off from the internet. The internet is used only for what you ask (a page, weather, news, quiz questions, and facts, which it looks up on Wikipedia instead of guessing) and for first downloads.
- It remembers only what you ask it to, in `mind.json` in its settings folder. That file is not encrypted: do not tell it passwords.

## Limits

- Windows only. It cannot turn on a computer that is fully off.
- A small AI makes mistakes. Check what it writes before you allow it.
- Sending in WhatsApp, Telegram and email apps works only if the hero can verify the window. Otherwise the draft stays open for you.
- Spoken words are turned into English first, so details can get lost in other languages.
- No good free voice was found for Chinese, Urdu, Persian, Thai and Hebrew: these use a Windows voice if there is one.
- Memory: about 0.5 GB for the app, about 4 GB for the smart brain while it is thinking (shared between graphics card and RAM), 0.7 to 2 GB while the microphone is on, about 0.25 GB each for the voice and the camera.

## Develop

`npm test` runs the tests, `npm run installer` builds the installer into `dist`, `npm pack` shows what the npm package contains, [PLAN.md](PLAN.md) explains how it is built. Add a hero: run `tools/prepare-model.py` on a rigged model with the same bone names, or build one with `tools/blender/person.py`, put it in `assets/people`, and add a line to `PEOPLE` in `renderer/people.js`, `src/config.js` and `renderer/studio.js`, a voice in `VOICES` in `renderer/pet.js`, and the hero in `renderer/presets.js`. A private hero of your own goes in `assets/people/me.glb` and `me.js` (see `renderer/mine.js`), which Git ignores.

MIT licence. Models, voices and services have their own: see [CREDITS.md](CREDITS.md).

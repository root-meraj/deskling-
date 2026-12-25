# How to install Deskling

Everything is free. You need **Windows 10 or 11, 64-bit**, and internet for the first setup.

- [Step 1: Install Deskling](#step-1-install-deskling)
- [Step 2: Give it a brain](#step-2-give-it-a-brain)
- [Step 3: First start](#step-3-first-start)
- [Slow or old computer](#slow-or-old-computer)
- [Problems and fixes](#problems-and-fixes)
- [Update and uninstall](#update-and-uninstall)

For the commands below, press the **Windows key**, type `cmd`, and open **Command Prompt**. Paste one line at a time and press **Enter**.

## Step 1: Install Deskling

Pick **one** way. A is the easiest.

### A. Installer (for everyone)

1. Download [Deskling-Setup-0.1.0.exe](https://github.com/root-meraj/deskling-/releases/download/v0.1.0/Deskling-Setup-0.1.0.exe) (193 MB).
2. Double-click it.
3. If Windows shows "Windows protected your PC", click **More info**, then **Run anyway**. It appears because the installer has no paid signature.

Deskling installs, starts by itself, and gets a shortcut in the Start menu.

### B. One command (needs Node.js)

1. Install Node.js 22.12 or newer. Skip this if `node -v` already shows it.

   ```bat
   winget install -e --id OpenJS.NodeJS.LTS
   ```

2. Close Command Prompt and open it again. Then run:

   ```bat
   npx https://github.com/root-meraj/deskling-/releases/download/v0.1.0/deskling-0.1.0.tgz
   ```

3. If it asks "Ok to proceed?", type `y` and press **Enter**. The first start takes a minute or more. Run the same command whenever you want to start Deskling.

### C. Source code (to change it yourself)

```bat
winget install -e --id OpenJS.NodeJS.LTS
winget install -e --id Git.Git
```

Close Command Prompt, open it again, then:

```bat
git clone https://github.com/root-meraj/deskling-.git deskling
cd deskling
npm install
npx install-electron
npm start
```

Later, double-click **Start Deskling.cmd** in that folder.

## Step 2: Give it a brain

The brain is an AI model that runs on your own computer, inside a free app called [Ollama](https://ollama.com). What you say to it stays on your PC.

### Which one should I take?

| Your PC's memory (RAM) | Brain | Download | Memory it needs |
| --- | --- | --- | --- |
| 12 GB or more | **Smart**: Gemma 4 E2B | 4.3 GB | about 4 GB |
| 8 GB | **Light**: Qwen3.5 2B | 2.7 GB | about 3 GB |
| Less than 8 GB | None. Simple commands still work, like "open notepad" and "volume up" | 0 | 0 |

To see your memory: press **Ctrl + Shift + Esc**, then open **Performance**, **Memory**.

**How smart is Light?** In a small test with 14 requests, almost all in English, both brains gave the right result equally often. Smart was better at Telugu. Both can make mistakes, so check what they write. A graphics card makes both faster, but is not required.

### The easy way

Start Deskling. On the first start it offers to get Ollama, and then asks which brain you want. Just click. To do it later, right-click the hero and choose **Brain**, **Set up my brain**.

### The command way

1. Install Ollama:

   ```bat
   winget install -e --id Ollama.Ollama
   ```

2. Close Command Prompt and open it again. Download **one** brain.

   Smart:

   ```bat
   ollama pull gemma4:e2b-it-qat
   ```

   Light, for a low-end PC:

   ```bat
   ollama pull qwen3.5:2b
   ```

3. Check that it is there:

   ```bat
   ollama list
   ```

4. Right-click the hero, choose **Brain**, and pick **Smart** or **Light**, the same one you downloaded.

## Step 3: First start

The hero stands at the bottom right of your screen.

| To do this | Do that |
| --- | --- |
| Type to it | Press **Ctrl + Shift + Space** |
| Talk to it | Point at the hero and click the **microphone** |
| Open the menu | **Right-click** the hero |
| Change the character, or make one from your photo | Right-click, **Characters and photo maker** |
| Make it bigger or smaller | **Ctrl + scroll** on the hero |
| Close it | Right-click, **Quit** |

These download by themselves, once, when first used:

| What | Size |
| --- | --- |
| Ears (when you first use the microphone) | 250 MB |
| Voices for English, Hindi and 29 more languages | 145 MB |
| Telugu, Tamil and each other Indian language | 54 MB once, then 37 MB each |

After you first turn on the microphone, wait about half a minute before you speak.

## Slow or old computer

1. Use the **Light** brain, and free the space of the Smart one:

   ```bat
   ollama rm gemma4:e2b-it-qat
   ```

2. Right-click the hero, **Voice**, and choose **Light voices**. They need less memory.
3. Turn on the microphone, the camera and screen watching only when you need them. Each uses extra memory.
4. Right-click, **Size**, **Small**, and switch off **Walk around**.
5. Close heavy programs, such as games and browsers with many tabs.

The first answer after a break is always slower, because the brain has to load.

## Problems and fixes

| Problem | Fix |
| --- | --- |
| "My thinking brain is asleep" | Open the **Ollama** app from the Start menu, then ask again |
| "My brain model is not installed" | Right-click the hero, **Brain**, **Set up my brain** |
| `ollama`, `node` or `npm` "is not recognized" | Close Command Prompt and open it again. If it still fails, restart the PC |
| "Running scripts is disabled on this system" | You are in PowerShell. Use **Command Prompt** (`cmd`) |
| `winget` "is not recognized" | Install [Node.js](https://nodejs.org) or [Ollama](https://ollama.com/download/windows) from its website |
| The brain download stopped | Run the same `ollama pull` command again. It continues where it stopped |
| It does not hear you | Windows **Settings**, **Privacy & security**, **Microphone**: allow desktop apps |
| It does not see you | Windows **Settings**, **Privacy & security**, **Camera**: allow desktop apps |
| The hero is gone | Click its round face near the clock at the bottom right (maybe behind the small arrow) |

Still stuck? [Open an issue](https://github.com/root-meraj/deskling-/issues) and write what you did and what you saw.

## Update and uninstall

**Update:** download the newest installer and double-click it. Your settings and memory stay.

**Uninstall:** Windows **Settings**, **Apps**, **Installed apps**, **Deskling**, **Uninstall**.

Your settings, memory, voices and ears stay on the PC. This deletes them for good, and cannot be undone:

```bat
rmdir /s "%APPDATA%\deskling"
```

Remove a brain, using the name that `ollama list` shows:

```bat
ollama rm qwen3.5:2b
```

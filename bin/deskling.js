#!/usr/bin/env node
// The npx command: starts the app in its own process, so the terminal can be closed. The first start downloads Electron (about 110 MB).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { default: electron } = await import('electron');
const { ELECTRON_RUN_AS_NODE, ...env } = process.env; // set in terminals of some editors, and would start Electron without windows
spawn(electron, [fileURLToPath(new URL('..', import.meta.url))], { detached: true, stdio: 'ignore', env }).unref();
console.log('Deskling is on your desktop, at the bottom right. Right-click it for the menu, and choose Quit there to close it.');

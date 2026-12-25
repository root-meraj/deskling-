const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
const on = (channel) => (cb) => { ipcRenderer.on(channel, (_e, data) => cb(data)); };

contextBridge.exposeInMainWorld('deskling', {
  getConfig: call('config'), saveCharacter: call('save'), selectCharacter: call('select'), deleteCharacter: call('delete'), closeStudio: call('close-studio'),
  ask: call('ask'), setMouse: call('mouse'), walk: call('walk'), drag: call('drag'), focus: call('focus'), menu: call('menu'), mic: call('mic'), watch: call('watch'), cam: call('cam'), music: call('music'), power: call('power'), powerInfo: call('power-info'), powerReady: call('power-ready'), powerEnd: call('power-end'), see: call('see'), hear: call('hear'), speak: call('speak'), resize: call('resize'),
  confirmGet: call('confirm-get'), confirmAnswer: call('confirm-answer'),
  dropFile: (f) => ipcRenderer.invoke('visualize', webUtils.getPathForFile(f)), worldInfo: call('world-info'), worldSay: call('world-say'), onWorld: on('world'), onNarrate: on('narrate'),
  onCharacter: on('character'), onSettings: on('settings'), onNotify: on('notify'), onPerform: on('perform'), onToken: on('token'),
  onPhysics: on('physics'), onCursor: on('cursor'), onChat: on('chat'), onSenses: on('senses'), onVoice: on('voice'), onNotice: on('notice'), onQuick: on('quick'), onDuo: on('duo'), onPower: on('power'), onPowerStop: on('power-stop'),
});

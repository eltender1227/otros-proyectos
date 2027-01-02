const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sonara', {
  scan: () => ipcRenderer.invoke('scan'),
  read: (url, from, count) => ipcRenderer.invoke('read', url, from, count),
  extract: song => ipcRenderer.invoke('extract', song),
  openExtracted: () => ipcRenderer.invoke('openExtracted'),
  folders: () => ipcRenderer.invoke('folders'),
  add: () => ipcRenderer.invoke('add'),
  remove: dir => ipcRenderer.invoke('remove', dir),
  window: what => ipcRenderer.invoke('window', what),
  onFull: fn => ipcRenderer.on('full', (e, yes) => fn(yes))
});

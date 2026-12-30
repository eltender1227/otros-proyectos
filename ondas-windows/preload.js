const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sonara', {
  scan: () => ipcRenderer.invoke('scan'),
  read: (url, from, count) => ipcRenderer.invoke('read', url, from, count),
  folders: () => ipcRenderer.invoke('folders'),
  add: () => ipcRenderer.invoke('add'),
  remove: dir => ipcRenderer.invoke('remove', dir)
});

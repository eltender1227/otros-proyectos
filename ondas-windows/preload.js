const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sonara', {
  scan: () => ipcRenderer.invoke('scan'),
  folders: () => ipcRenderer.invoke('folders'),
  add: () => ipcRenderer.invoke('add'),
  remove: dir => ipcRenderer.invoke('remove', dir)
});

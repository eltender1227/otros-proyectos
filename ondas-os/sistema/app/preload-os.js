contextBridge.exposeInMainWorld('sonaraOS', {
  first: () => ipcRenderer.invoke('os-first'),
  done: () => ipcRenderer.invoke('os-done'),
  net: () => ipcRenderer.invoke('os-net'),
  wifi: again => ipcRenderer.invoke('os-wifi', again),
  connect: (name, key) => ipcRenderer.invoke('os-connect', name, key),
  power: what => ipcRenderer.invoke('os-power', what),
  onUsb: fn => ipcRenderer.on('os-usb', () => fn())
});

contextBridge.exposeInMainWorld('sonaraOS', {
  first: () => ipcRenderer.invoke('os-first'),
  done: () => ipcRenderer.invoke('os-done'),
  net: () => ipcRenderer.invoke('os-net'),
  wifi: again => ipcRenderer.invoke('os-wifi', again),
  connect: (name, key) => ipcRenderer.invoke('os-connect', name, key),
  power: what => ipcRenderer.invoke('os-power', what),
  crash: () => ipcRenderer.invoke('os-crash'),
  info: () => ipcRenderer.invoke('os-info'),
  live: () => ipcRenderer.invoke('os-live'),
  disks: () => ipcRenderer.invoke('os-disks'),
  install: id => ipcRenderer.invoke('os-install', id),
  installing: () => ipcRenderer.invoke('os-installing'),
  ytl: () => ipcRenderer.invoke('os-ytl'),
  camrec: url => ipcRenderer.invoke('os-camrec', url),
  onCamrec: fn => ipcRenderer.on('os-camrec', (e, n) => fn(n)),
  onUsb: fn => ipcRenderer.on('os-usb', () => fn()),
  onHeat: fn => ipcRenderer.on('os-heat', (e, left, degrees, again) => fn(left, degrees, again))
});

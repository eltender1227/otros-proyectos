// Pide los videos en H.264, que es lo más liviano de decodificar: sin tarjeta gráfica, VP9 y AV1 se traban.
const { webFrame, ipcRenderer } = require('electron');
webFrame.executeJavaScript(`(() => {
  const heavy = type => /vp0?9|av01|av1/i.test(String(type));
  if (window.MediaSource) { const ask = MediaSource.isTypeSupported.bind(MediaSource); MediaSource.isTypeSupported = type => !heavy(type) && ask(type); }
  const can = HTMLMediaElement.prototype.canPlayType;
  HTMLMediaElement.prototype.canPlayType = function (type) { return heavy(type) ? '' : can.call(this, type); };
})()`);

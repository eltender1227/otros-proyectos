// Controles de juego: sus botones se vuelven teclas. armar.js lo añade a la ventana de Sonara y a la de YouTube.
(() => {
  // disposición estándar: 0 A/✕, 1 B/○, 4-5 gatillos de arriba, 9 Start, 12-15 cruceta
  const KEYS = { 0: 'Enter', 1: 'Escape', 4: 'MediaPreviousTrack', 5: 'MediaNextTrack', 9: 'MediaPlayPause', 12: 'Up', 13: 'Down', 14: 'Left', 15: 'Right' };
  const down = {}, REPEATS = { Up: 1, Down: 1, Left: 1, Right: 1, Escape: 1 };
  let timer = 0;
  function send(k, type, again) {
    // canción anterior, siguiente y pausa: os.js las atiende con este aviso
    if (/^Media/.test(k) && location.protocol === 'file:') { if (type === 'keyDown') window.dispatchEvent(new Event('mando-' + k)); }
    else ipcRenderer.send('os-pad', k, type, again);
  }
  function look() {
    const pads = [...navigator.getGamepads()].filter(Boolean), on = {};
    if (!pads.length) { clearInterval(timer); timer = 0; }
    if (document.hasFocus()) for (const p of pads) {
      for (const i in KEYS) if (p.buttons[i] && p.buttons[i].pressed) on[KEYS[i]] = 1;
      const x = p.axes[0] || 0, y = p.axes[1] || 0;
      if (Math.max(Math.abs(x), Math.abs(y)) > 0.6) on[Math.abs(x) > Math.abs(y) ? (x < 0 ? 'Left' : 'Right') : (y < 0 ? 'Up' : 'Down')] = 1;
    }
    const now = Date.now();
    for (const k in on) {
      if (!down[k]) { down[k] = now + 450; send(k, 'keyDown', false); }
      else if (REPEATS[k] && now > down[k]) { down[k] = now + 120; send(k, 'keyDown', true); }
    }
    for (const k in down) if (!on[k]) { delete down[k]; send(k, 'keyUp', false); }
  }
  // se pregunta cada segundo: con la ventana aún oculta, el aviso «gamepadconnected» nunca llega
  setInterval(() => { if (!timer && [...navigator.getGamepads()].some(Boolean)) timer = setInterval(look, 40); }, 1000);
})();

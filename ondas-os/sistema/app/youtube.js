// YouTube en su versión para teles, que se maneja con flechas y OK. Se abre en su propia ventana, encima de Sonara.
const { BrowserWindow, session } = require('electron');
const path = require('path');

// YouTube solo muestra esa versión si el navegador se presenta como una tele
const AGENT = 'Mozilla/5.0 (Linux; Tizen 6.0; SMART-TV) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36';
const HOLD = 1000;
const HINT = `(() => { const d = document.createElement('div'); d.id = 'sonara-aviso'; d.textContent = 'Mantén presionada Esc para volver a Sonara';
  d.style.cssText = 'position:fixed;z-index:2147483647;left:50%;bottom:4%;transform:translateX(-50%);padding:.8em 1.4em;border-radius:2em;background:#0d0f14;color:#ffb547;font:2.4vh sans-serif;pointer-events:none';
  document.documentElement.appendChild(d); setTimeout(() => d.remove(), 7000); })()`;
const own = url => { try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)(youtube|google)\.com$/.test(u.hostname); } catch (e) { return false; } };
let win = null;

// over(problema) se llama al cerrar; problema queda vacío si todo fue bien
function open(over) {
  if (win) { win.focus(); return; }
  let problem = '', since = 0;
  const store = session.fromPartition('persist:youtube'); // aparte de Sonara; aquí queda la cuenta
  store.setUserAgent(AGENT, 'es-419,es');
  store.setPermissionRequestHandler((wc, what, answer) => answer(false));
  const w = win = new BrowserWindow({
    frame: false, show: false, backgroundColor: '#0d0f14', title: 'Sonara YouTube',
    webPreferences: { session: store, preload: path.join(__dirname, 'preload-youtube.js'), sandbox: true, autoplayPolicy: 'no-user-gesture-required', spellcheck: false }
  });
  const page = w.webContents;
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
  page.on('will-navigate', e => { if (!own(e.url)) e.preventDefault(); });
  // Esc corto es «atrás» en YouTube; sostenido, o la tecla Inicio, vuelve a Sonara
  page.on('before-input-event', (e, key) => {
    if (key.type === 'keyDown' && key.key === 'Home') { e.preventDefault(); w.close(); return; }
    if (key.key !== 'Escape') return;
    if (key.type === 'keyUp') { since = 0; return; }
    if (!key.isAutoRepeat || !since) { since = Date.now(); return; }
    e.preventDefault();
    if (Date.now() - since >= HOLD) w.close();
  });
  page.on('did-fail-load', (e, code, text, url, main) => {
    if (!main || code === -3) return; // -3: la página misma cambió de dirección
    problem = 'No se pudo abrir YouTube. Revisa la conexión a internet.';
    w.close();
  });
  page.on('render-process-gone', () => { problem = 'YouTube se cerró solo. Ábrelo otra vez.'; if (!w.isDestroyed()) w.close(); });
  page.once('did-finish-load', () => page.executeJavaScript(HINT).catch(() => {}));
  w.once('ready-to-show', () => { w.show(); w.setFullScreen(true); });
  w.on('closed', () => { win = null; over(problem); });
  w.loadURL('https://www.youtube.com/tv').catch(() => {}); // el fallo ya lo atiende did-fail-load
}
module.exports = { open, close() { if (win) win.destroy(); } };

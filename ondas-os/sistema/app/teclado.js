// Idioma del teclado con setxkbmap. Al encender ya viene el latinoamericano (10-sonara.conf); aquí se cambia y se recuerda.
const { app } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs'), path = require('path');
const LAYOUTS = [['latam', 'Español (Latinoamérica)'], ['es', 'Español (España)'], ['us', 'Inglés (Estados Unidos)']];
const file = () => path.join(app.getPath('userData'), 'teclado');

function now() {
  let id = '';
  try { id = fs.readFileSync(file(), 'utf8').trim(); } catch (e) { /* nunca se cambió */ }
  return LAYOUTS.some(l => l[0] === id) ? id : LAYOUTS[0][0];
}
// «srvrkeys:none» deja libre Ctrl+Alt+F2, que abre la terminal
const put = id => new Promise(ok => execFile('setxkbmap', ['-layout', id, '-option', '', '-option', 'srvrkeys:none'], { timeout: 8000 }, e => ok(!e)));

const state = () => ({ now: now(), all: LAYOUTS.map(([id, name]) => ({ id, name })) });
async function set(id) {
  if (!LAYOUTS.some(l => l[0] === id) || !await put(id)) return false;
  fs.writeFileSync(file(), id);
  return true;
}
// un teclado recién conectado llega con el de fábrica, así que se pone otra vez
function restore() {
  const again = () => { if (now() !== LAYOUTS[0][0]) put(now()); };
  again();
  let wait;
  try { fs.watch('/dev/input', () => { clearTimeout(wait); wait = setTimeout(again, 1500); }); } catch (e) { /* queda el de fábrica */ }
}
module.exports = { state, set, restore };

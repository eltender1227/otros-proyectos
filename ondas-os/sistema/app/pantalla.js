// Resolución de la pantalla con xrandr. Un cambio se deshace solo si nadie lo confirma: la tele podría quedar en negro.
const { app } = require('electron');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const WAIT = 15;
const file = () => path.join(app.getPath('userData'), 'pantalla.json');
const saved = () => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) { return {}; } };
const xrandr = args => execFileSync('xrandr', args, { timeout: 8000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function read() {
  const found = { output: '', now: '', best: '', modes: [] };
  let mine = false;
  for (const line of xrandr(['--query']).split('\n')) {
    const head = line.match(/^(\S+) (connected|disconnected)/);
    if (head) { mine = !found.output && head[2] === 'connected'; if (mine) found.output = head[1]; continue; }
    const m = mine && line.match(/^\s+(\d+)x(\d+)\s+(.*)$/); // «1280x720i» es entrelazado y no entra
    if (!m) continue;
    const size = m[1] + 'x' + m[2];
    if (m[3].includes('*')) found.now = size;
    if (m[3].includes('+') && !found.best) found.best = size;
    if (m[1] >= 800 && m[2] >= 600 && !found.modes.includes(size)) found.modes.push(size);
  }
  const area = s => s.split('x').reduce((a, b) => a * b);
  found.modes.sort((a, b) => area(b) - area(a));
  return found;
}
function put(output, size) { xrandr(['--output', output, ...(size ? ['--mode', size] : ['--auto'])]); }

let undo = null;
function set(size) { // '' es automática
  const s = read();
  if (!s.output || (size && !s.modes.includes(size))) return 0;
  if (undo) revert();
  put(s.output, size);
  undo = { output: s.output, before: s.now, size, timer: setTimeout(revert, WAIT * 1000) };
  return WAIT;
}
function revert() {
  if (!undo) return;
  const u = undo;
  undo = null;
  clearTimeout(u.timer);
  try { put(u.output, u.before); } catch (e) { try { put(u.output, ''); } catch (err) { /* nada más que hacer */ } }
}
function keep() {
  if (!undo) return false; // tarde: ya se deshizo
  clearTimeout(undo.timer);
  const all = saved();
  if (undo.size) all[undo.output] = undo.size; else delete all[undo.output];
  undo = null;
  fs.writeFileSync(file(), JSON.stringify(all));
  return true;
}
// al encender, solo si esa pantalla todavía la admite
function restore() {
  try {
    const s = read(), size = saved()[s.output];
    if (size && size !== s.now && s.modes.includes(size)) put(s.output, size);
  } catch (e) { /* queda la automática */ }
}
function state() { try { const s = read(); return { ...s, chosen: saved()[s.output] || '' }; } catch (e) { return { output: '', now: '', best: '', modes: [], chosen: '' }; } }
module.exports = { state, set, revert, keep, restore };

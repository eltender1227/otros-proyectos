// Dice qué le falta al equipo para usar un programa de ventanas: mouse, teclado o los dos.
const fs = require('fs');
const LIST = process.env.SONARA_INPUT || '/proc/bus/input/devices';
const LETTERS = 'QWERTYUIOP'.split('').map((c, i) => 16 + i).concat([30, 31, 32, 33, 34, 35, 36, 37, 38], [44, 45, 46, 47, 48, 49, 50]); // códigos de Linux
// «B: KEY=» son números de 64 bits en hexadecimal, el más alto primero
function keys(line) { return line.split(' ').reduce((all, part) => (all << 64n) | BigInt('0x' + part), 0n); }

function missing() {
  let text;
  try { text = fs.readFileSync(LIST, 'utf8'); } catch (e) { return ''; } // no se pudo saber: no se bloquea
  let mouse = false, keyboard = false;
  for (const one of text.split('\n\n')) {
    const get = re => (one.match(re) || ['', ''])[1].trim();
    const name = get(/^N: Name="(.*)"/m), uses = get(/^H: Handlers=(.*)/m), bits = get(/^B: KEY=(.*)/m);
    if (!bits || /\bjs\d/.test(uses) || /controller|gamepad|joystick/i.test(name)) continue; // el panel táctil de un mando se anuncia como mouse
    const has = keys(bits);
    if (/\bmouse\d/.test(uses) && has >> 0x110n & 1n) mouse = true; // botón izquierdo
    // un control remoto también dice «kbd», pero no tiene todas las letras
    if (/\bkbd\b/.test(uses) && LETTERS.every(k => has >> BigInt(k) & 1n)) keyboard = true;
  }
  return mouse && keyboard ? '' : mouse ? 'un teclado' : keyboard ? 'un mouse' : 'un mouse y un teclado';
}
module.exports = { missing };

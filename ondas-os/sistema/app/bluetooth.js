// Bluetooth con bluetoothctl (BlueZ): buscar, emparejar, conectar y olvidar. Solo busca mientras su pantalla está abierta.
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const ADDRESS = /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/;
const clean = s => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]|[\x01\x02\r]/g, '');
const ask = (...args) => new Promise(ok => execFile('bluetoothctl', args, { timeout: 5000, env: { ...process.env, LC_ALL: 'C.UTF-8' } }, (e, out) => ok(clean(out))));
const present = () => { try { return fs.readdirSync(process.env.SONARA_BT || '/sys/class/bluetooth').some(n => /^hci/.test(n)); } catch (e) { return false; } };
const KINDS = [[/^input-gaming/, 'Control'], [/^input-keyboard/, 'Teclado'], [/^input-(mouse|tablet)/, 'Mouse'], [/^audio-/, 'Audífonos o parlante'], [/^phone/, 'Celular'], [/^computer/, 'Computadora']];

let ctl = null, heard = '', busy = false, last = 0, watch, tell = () => {};
const order = line => { if (ctl) ctl.stdin.write(line + '\n'); };
function listen(text) {
  heard = (heard + clean(text)).slice(-4000);
  if (!busy) return; // nadie pidió emparejar desde aquí: no se acepta nada
  let m;
  if (/\(yes\/no\):\s*$/.test(heard)) { heard = ''; order('yes'); }
  else if (/Enter PIN code:\s*$/.test(heard)) { heard = ''; order('0000'); }
  else if ((m = heard.match(/\[agent\] (?:Passkey|PIN code): (\d{4,16})/))) { heard = heard.replace(m[0], ''); tell(m[1]); }
}
function start() {
  last = Date.now();
  if (ctl) return;
  // stdbuf: sin él la respuesta llega a trozos grandes y tarde
  const mine = ctl = spawn('stdbuf', ['-o0', 'bluetoothctl', '--agent', 'KeyboardDisplay'], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  mine.stdout.on('data', listen);
  mine.stdin.on('error', () => {});
  const over = () => { if (ctl === mine) { ctl = null; clearInterval(watch); } };
  mine.on('error', over);
  mine.on('exit', over);
  setTimeout(() => { if (ctl === mine) { order('power on'); order('scan on'); } }, 700);
  watch = setInterval(() => { if (!busy && Date.now() - last > 9000) stop(); }, 2000); // la pantalla se cerró
}
function stop() {
  clearInterval(watch);
  if (!ctl) return;
  const mine = ctl;
  order('scan off');
  order('quit');
  ctl = null;
  setTimeout(() => mine.kill(), 1500);
}
// espera una de las dos respuestas; '' si salió bien
function wait(good, bad, ms) {
  return new Promise(ok => {
    const end = Date.now() + ms, t = setInterval(() => {
      const m = heard.match(bad), done = good.test(heard);
      if (!m && !done && Date.now() < end && ctl) return;
      clearInterval(t);
      ok(done ? '' : m ? m[1] : 'tiempo');
    }, 150);
  });
}
async function list() {
  if (!present()) { if (!busy) stop(); return { ready: false, devices: [] }; } // si la antena vuelve, se empieza de nuevo
  start();
  const devices = [];
  for (const line of (await ask('devices')).split('\n')) {
    const m = line.match(/^Device ([0-9A-F:]{17}) (.*)$/);
    if (!m || devices.length >= 30) continue;
    const info = await ask('info', m[1]), has = k => new RegExp('^\\s*' + k + ': yes', 'm').test(info), of = k => (info.match(new RegExp('^\\s*' + k + ': (.*)$', 'm')) || ['', ''])[1];
    const name = of('Alias') || m[2], paired = has('Paired');
    if (!paired && /^([0-9A-F]{2}-){5}[0-9A-F]{2}$/.test(name)) continue; // sin nombre no se sabe qué es
    const kind = KINDS.find(k => k[0].test(of('Icon')));
    devices.push({ id: m[1], name, kind: kind ? kind[1] : 'Dispositivo', paired, on: has('Connected'), near: Number((of('RSSI').match(/-\d+/) || [-999])[0]) });
  }
  devices.sort((a, b) => b.on - a.on || b.paired - a.paired || (a.kind === 'Dispositivo') - (b.kind === 'Dispositivo') || b.near - a.near);
  return { ready: true, devices };
}
// onCode(número): hay que escribirlo en el teclado que se está emparejando
async function connect(id, onCode) {
  if (!ADDRESS.test(id) || busy) return 'ocupado';
  start();
  busy = true;
  tell = onCode;
  try {
    await new Promise(ok => setTimeout(ok, 900));
    order('scan off'); // buscar a la vez estorba
    if (!/^\s*Paired: yes/m.test(await ask('info', id))) {
      heard = '';
      order('pair ' + id);
      const r = await wait(/Pairing successful/, /Failed to pair: (\S+)/, 45000);
      if (r && !/AlreadyExists/.test(r)) { order('cancel-pairing ' + id); return 'emparejar'; }
    }
    order('trust ' + id); // así se vuelve a conectar solo
    heard = '';
    order('connect ' + id);
    if (!await wait(/Connection successful/, /Failed to connect: (\S+)/, 12000)) return '';
    // algunos tardan en contestar, o ya se habían conectado ellos: manda el estado real
    return /^\s*Connected: yes/m.test(await ask('info', id)) ? '' : 'conectar';
  } finally { busy = false; last = Date.now(); order('scan on'); }
}
const disconnect = id => ADDRESS.test(id) ? ask('disconnect', id) : '';
const forget = id => ADDRESS.test(id) ? ask('remove', id) : '';
module.exports = { list, connect, disconnect, forget, stop };

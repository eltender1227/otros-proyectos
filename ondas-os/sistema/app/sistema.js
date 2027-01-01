// Lo que Sonara OS le pide a Linux: Wi-Fi (NetworkManager), memorias USB, instalar, YTLoader, .camrec y apagar.
const { app, ipcMain } = require('electron');
const { execFile, spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { fileURLToPath, pathToFileURL } = require('url');
const { prepare } = require('./camrec.js');
const youtube = require('./youtube.js');
const { missing } = require('./mandos.js');
const bluetooth = require('./bluetooth.js'), screen = require('./pantalla.js'), keyboard = require('./teclado.js');

const LIVE = '/run/sonara-iso'; // existe si se arrancó desde el ISO, sin instalar
const live = fs.existsSync(LIVE + '/base');

const done = () => path.join(app.getPath('userData'), 'bienvenida-lista');
function nmcli(args, ms) {
  return new Promise(ok => execFile('nmcli', args, { timeout: ms || 15000, env: { ...process.env, LC_ALL: 'C.UTF-8' } },
    (e, out, err) => ok({ ok: !e, out: String(out), err: String(err) })));
}
// nmcli separa con «:» y escribe «\:» cuando el nombre lo lleva
const fields = row => row.match(/(?:\\.|[^:\\])*(?::|$)/g).map(f => f.replace(/:$/, '').replace(/\\(.)/g, '$1'));

ipcMain.handle('os-first', () => !fs.existsSync(done()));
ipcMain.handle('os-done', () => fs.writeFileSync(done(), ''));
ipcMain.handle('os-net', async () => {
  const rows = (await nmcli(['-t', '-f', 'TYPE,STATE', 'dev'])).out.split('\n').map(fields);
  const on = type => rows.some(r => r[0] === type && r[1] === 'connected');
  return { wifi: rows.some(r => r[0] === 'wifi' && r[1] !== 'unmanaged'), wifiOn: on('wifi'), cable: on('ethernet') };
});
ipcMain.handle('os-wifi', async (e, again) => {
  const found = new Map();
  const { out } = await nmcli(['-t', '-f', 'IN-USE,SIGNAL,SECURITY,SSID', 'dev', 'wifi', 'list', '--rescan', again ? 'yes' : 'auto'], 25000);
  for (const row of out.split('\n')) {
    const [used, signal, security, name] = fields(row);
    if (!name) continue;
    const net = { name, signal: Number(signal), locked: !!security && security !== '--', work: /802\.1X/.test(security), on: used === '*' };
    const old = found.get(name);
    if (!old || net.on || (!old.on && net.signal > old.signal)) found.set(name, net);
  }
  return [...found.values()].sort((a, b) => b.on - a.on || b.signal - a.signal);
});
ipcMain.handle('os-connect', async (e, name, key) => {
  if (typeof name !== 'string' || !name || Buffer.byteLength(name) > 32 || typeof key !== 'string' || key.length > 63) return 'error';
  await nmcli(['con', 'delete', 'id', name]); // una clave vieja no debe estorbar
  const r = await nmcli(['-w', '40', 'dev', 'wifi', 'connect', name, ...(key ? ['password', key] : [])], 45000);
  if (r.ok) return 'bien';
  await nmcli(['con', 'delete', 'id', name]);
  return /secrets|password|psk|802-11-wireless-security/i.test(r.err + r.out) ? 'clave' : 'error';
});
// servicios de root esperan estos archivos: la app no tiene permisos de administrador
ipcMain.handle('os-power', (e, what) => {
  if (['apagar', 'reiniciar', 'terminal', 'panico'].includes(what)) fs.writeFileSync('/run/sonara/' + what, '');
});

// lo que falló la última vez; se muestra una sola vez por encendido
let told = false;
ipcMain.handle('os-crash', () => {
  if (told) return '';
  told = true;
  try { return fs.readFileSync('/run/sonara-fallo', 'utf8'); } catch (e) { return ''; }
});

ipcMain.handle('os-info', async () => {
  const disk = await fs.promises.statfs(app.getPath('music'));
  const ip = Object.entries(os.networkInterfaces()).filter(([n]) => n !== 'lo').flatMap(([, a]) => a).find(a => a.family === 'IPv4');
  let usb = [];
  try { usb = fs.readdirSync('/media'); } catch (e) { /* ninguna */ }
  return { version: require('./package.json').version, live, free: disk.bavail * disk.bsize, total: disk.blocks * disk.bsize, ip: ip ? ip.address : '',
    usb: usb.length, memory: os.totalmem(), kernel: os.release() };
});

// ---------- instalar en el disco (solo desde el ISO) ----------
const disks = () => new Promise(ok => execFile('lsblk', ['-Jbo', 'NAME,TYPE,SIZE,RO,MODEL,LABEL,FSTYPE'], (e, out) => {
  let list = [];
  try { list = JSON.parse(out).blockdevices; } catch (e2) { /* sin discos */ }
  const parts = d => [d, ...(d.children || []).flatMap(parts)];
  ok(list.filter(d => d.type === 'disk' && !d.ro && d.size >= 4e9 && !parts(d).some(p => p.label === 'SONARA_ISO')).map(d => ({
    id: d.name, name: (d.model || 'Disco').trim(), size: d.size, used: parts(d).some(p => p.fstype) || !!d.children, windows: parts(d).some(p => p.fstype === 'ntfs' || p.fstype === 'BitLocker') })));
}));
ipcMain.handle('os-live', () => live);
ipcMain.handle('os-disks', () => live ? disks() : []);
let before = 0; // al reintentar, el resultado de la vez anterior sigue escrito hasta que el instalador empieza
const when = () => { try { return fs.statSync(LIVE + '/estado').mtimeMs; } catch (e) { return 0; } };
ipcMain.handle('os-install', async (e, id) => {
  if (!live || !(await disks()).some(d => d.id === id)) return false;
  before = when();
  fs.writeFileSync('/run/sonara/instalar', id);
  return true;
});
// ---------- drivers: los busca sonara-drivers, como root ----------
const DRIVERS = '/usr/share/sonara/drivers.json.xz'; // la Raspberry no trae lista: su imagen ya lleva todo
ipcMain.handle('os-drivers', () => { if (!fs.existsSync(DRIVERS)) return 'completo'; try { return fs.readFileSync('/run/sonara-drivers/estado', 'utf8').trim(); } catch (e) { return ''; } });
ipcMain.handle('os-drivers-do', (e, what) => {
  if (['drivers', 'drivers-saltar'].includes(what) && fs.existsSync(DRIVERS)) fs.writeFileSync('/run/sonara/' + what, '');
});
ipcMain.handle('os-installing', () => { try { return when() === before ? 'va 0' : fs.readFileSync(LIVE + '/estado', 'utf8').trim(); } catch (e) { return 'va 0'; } });

// ---------- YTLoader ----------
let ytl = null;
ipcMain.handle('os-ytl', e => {
  if (ytl) { spawn('/usr/local/bin/sonara-adelante', { stdio: 'ignore' }).on('error', () => {}); return ''; } // ya abierto: al frente
  const lack = missing(); // con solo el control no se podría usar ni cerrar
  if (lack) return lack;
  ytl = spawn('/usr/local/bin/sonara-ytloader', { stdio: 'ignore' });
  const over = () => { if (!ytl) return; ytl = null; if (!e.sender.isDestroyed()) e.sender.send('os-usb'); }; // lo nuevo aparece en Sonara
  ytl.on('error', over);
  ytl.on('exit', over);
  return '';
});

// ---------- Bluetooth, pantalla y controles de juego ----------
ipcMain.handle('os-bt', () => bluetooth.list());
ipcMain.handle('os-bt-connect', (e, id) => bluetooth.connect(String(id), code => { if (!e.sender.isDestroyed()) e.sender.send('os-bt-code', code); }));
ipcMain.handle('os-bt-disconnect', (e, id) => bluetooth.disconnect(String(id)));
ipcMain.handle('os-bt-forget', (e, id) => bluetooth.forget(String(id)));
ipcMain.handle('os-screen', () => screen.state());
ipcMain.handle('os-screen-set', (e, size) => { try { return screen.set(String(size)); } catch (err) { screen.revert(); return 0; } });
ipcMain.handle('os-screen-keep', (e, yes) => yes ? screen.keep() : screen.revert());
ipcMain.handle('os-keyboard', () => keyboard.state());
ipcMain.handle('os-keyboard-set', (e, id) => keyboard.set(String(id)));
const PAD = ['Enter', 'Escape', 'Up', 'Down', 'Left', 'Right', 'MediaPreviousTrack', 'MediaNextTrack', 'MediaPlayPause'];
ipcMain.on('os-pad', (e, key, type, again) => {
  if (!PAD.includes(key) || (type !== 'keyDown' && type !== 'keyUp')) return;
  e.sender.sendInputEvent({ type, keyCode: key, modifiers: again ? ['isAutoRepeat'] : [] });
  if (key === 'Enter' && type === 'keyDown') e.sender.sendInputEvent({ type: 'char', keyCode: key }); // es lo que aprieta el botón
});

// ---------- YouTube ----------
ipcMain.handle('os-youtube', e => youtube.open(problem => { if (!e.sender.isDestroyed()) { e.sender.focus(); e.sender.send('os-youtube', problem); } }));

// ---------- grabaciones .camrec ----------
let job = null;
ipcMain.handle('os-camrec', async (e, url) => {
  if (job) job.abort();
  const mine = job = new AbortController();
  try {
    if (!url || !module.exports.allowed(url)) return { error: '' };
    const made = await prepare(fileURLToPath(url), path.join(os.homedir(), '.cache', 'sonara-camrec'), mine.signal,
      n => { if (job === mine) e.sender.send('os-camrec', n); });
    return { url: pathToFileURL(made).href };
  } catch (err) { return { error: mine.signal.aborted ? '' : err.message }; }
});

// ---------- sobrecalentamiento ----------
// Solo mira el sensor de la Raspberry (cpu-thermal): en una PC, pasar de 80 grados trabajando es normal.
// La cuenta la lleva este proceso, así se apaga aunque la pantalla se haya trabado.
const HOT = 80, DANGER = 90, WAIT = 60, THERMAL = process.env.SONARA_THERMAL || '/sys/class/thermal';
function sensor() {
  try {
    for (const z of fs.readdirSync(THERMAL)) {
      const type = path.join(THERMAL, z, 'type');
      if (/^thermal_zone/.test(z) && fs.readFileSync(type, 'utf8').trim() === 'cpu-thermal') return path.join(THERMAL, z, 'temp');
    }
  } catch (e) { /* equipo sin sensor */ }
  return '';
}
// Tras un apagado por calor queda una marca con los intentos de encender; al enfriarse queda vacía.
const COOL = 40, BOOT = process.env.SONARA_BOOT || '/run/sonara-temperatura';
const mark = () => path.join(app.getPath('userData'), 'calor');
function setMark(tries) {
  try {
    const f = fs.openSync(mark(), 'w');
    fs.writeSync(f, String(tries));
    fs.fsyncSync(f); // tiene que quedar en la memoria aunque se corte la corriente
    fs.closeSync(f);
  } catch (e) { /* sin espacio: se apaga igual */ }
}
// Se usa la temperatura tomada al empezar a encender: arrancar ya calienta el procesador varios grados.
function stillHot(file) {
  let tries = '', now = 0;
  try { tries = fs.readFileSync(mark(), 'utf8'); } catch (e) { /* nunca se apagó por calor */ }
  if (!tries) return 0;
  for (const f of [BOOT, file]) if (!now) try { now = Number(fs.readFileSync(f, 'utf8')) / 1000; } catch (e) { /* no se tomó */ }
  // al tercer intento basta con menos de 60: donde hace calor quizá nunca baje de 40 y no se podría volver a usar
  if (now < COOL || (Number(tries) >= 2 && now < 60)) { setMark(''); return 0; }
  setMark(Number(tries) + 1);
  return now;
}
function refuse(win, now) {
  win.webContents.once('did-finish-load', () => {
    let left = 5;
    const tell = () => {
      if (!win.isDestroyed()) win.webContents.send('os-heat', left, Math.round(now), true);
      if (left-- <= 0) { clearInterval(timer); fs.writeFileSync('/run/sonara/apagar', ''); }
    };
    const timer = setInterval(tell, 1000);
    tell();
  });
}
// La orden «sonara-calor 82» de la terminal pone aquí una temperatura de mentira, para probar el aviso en una PC
const FAKE = process.env.SONARA_FAKE || '/run/sonara-calor';
function watchHeat(win) {
  const file = sensor();
  const before = stillHot(file);
  if (before) { refuse(win, before); return; }
  let hot = 0, danger = 0, end = 0, off = false;
  const degrees = () => {
    for (const f of [FAKE, file]) try { return Number(fs.readFileSync(f, 'utf8')) / 1000; } catch (e) { /* no está */ }
    return 0;
  };
  setInterval(() => {
    const now = degrees();
    // a 90 no se espera ni se guarda nada: corte inmediato (dos lecturas, por si el sensor falla una vez)
    danger = now >= DANGER ? danger + 1 : 0;
    if (danger >= 2) { if (!end) setMark(0); fs.writeFileSync('/run/sonara/corte', ''); return; }
    if (!end) {
      hot = now >= HOT ? hot + 1 : 0;
      if (hot < 5) return; // cinco segundos seguidos: un pico suelto no cuenta
      end = Date.now() + WAIT * 1000;
      setMark(0);
      youtube.close();
      if (!win.isDestroyed()) { win.show(); win.moveTop(); win.focus(); } // por si YTLoader está delante
    }
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    if (!win.isDestroyed()) win.webContents.send('os-heat', left, Math.round(now));
    if (!left && !off) { off = true; fs.writeFileSync('/run/sonara/apagar', ''); }
  }, 1000);
}

module.exports = {
  fixed: true, // siempre a pantalla completa
  window: { frame: false, show: false },
  folders: ['/media'],
  allowed: () => false, // main.js pone aquí qué archivos están en la lista
  start(win) {
    screen.restore();
    keyboard.restore();
    watchHeat(win);
    // se muestra ya dibujada: pedir pantalla completa antes la enseña en blanco
    win.once('ready-to-show', () => { win.show(); win.setFullScreen(true); });
    // al poner o quitar una memoria se busca de nuevo
    let wait;
    try {
      fs.watch('/media', () => { clearTimeout(wait); wait = setTimeout(() => win.webContents.send('os-usb'), 1500); });
    } catch (e) { /* sin esa carpeta: queda el botón Actualizar */ }
  }
};

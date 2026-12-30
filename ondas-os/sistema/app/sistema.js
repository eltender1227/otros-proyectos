// Lo que Sonara OS le pide a Linux: Wi-Fi (NetworkManager), memorias USB y apagar.
const { app, ipcMain } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs'), path = require('path');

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
// un servicio de root espera estos archivos: la app no tiene permisos de administrador
ipcMain.handle('os-power', (e, what) => {
  if (what === 'apagar' || what === 'reiniciar') fs.writeFileSync('/run/sonara/' + what, '');
});

module.exports = {
  fixed: true, // siempre a pantalla completa
  window: { frame: false, show: false },
  folders: ['/media'],
  start(win) {
    // se muestra ya dibujada: pedir pantalla completa antes la enseña en blanco
    win.once('ready-to-show', () => { win.show(); win.setFullScreen(true); });
    // al poner o quitar una memoria se busca de nuevo
    let wait;
    try {
      fs.watch('/media', () => { clearTimeout(wait); wait = setTimeout(() => win.webContents.send('os-usb'), 1500); });
    } catch (e) { /* sin esa carpeta: queda el botón Actualizar */ }
  }
};

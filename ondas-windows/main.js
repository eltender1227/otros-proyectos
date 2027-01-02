const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('fs');
const { extract } = require('./extract.js');
const path = require('path');
const { pathToFileURL, fileURLToPath } = require('url');

// Sonara OS añade aquí lo suyo (Wi-Fi, apagar, memorias USB); en Windows no existe
const system = fs.existsSync(path.join(__dirname, 'sistema.js')) ? require('./sistema.js') : { window: {}, folders: [], start() {} };

const MEDIA = /\.(mp3|m4a|aac|flac|ogg|wav|mp4|mkv|webm|mov|avi|lrc)$/i;
let win;

// ---------- carpetas: Música y Videos de Windows, más las que elija la persona ----------
const saved = () => path.join(app.getPath('userData'), 'carpetas.json');
function chosen() {
  try { return JSON.parse(fs.readFileSync(saved(), 'utf8')); } catch (e) { return []; }
}
function keep(list) { fs.writeFileSync(saved(), JSON.stringify(list)); }

async function walk(dir, depth, found) {
  let entries;
  try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
  const files = entries.filter(e => e.isFile() && MEDIA.test(e.name) && e.name[0] !== '.');
  if (files.length) found.set(dir, files.map(f => ({ name: f.name, url: pathToFileURL(path.join(dir, f.name)).href })));
  if (depth < 6) for (const e of entries) if (e.isDirectory() && e.name[0] !== '.') await walk(path.join(dir, e.name), depth + 1, found);
}

// La ventana no puede pedir una ruta cualquiera: solo estas acciones
ipcMain.handle('scan', async () => {
  const found = new Map(); // por carpeta, para no repetir si una está dentro de otra
  for (const dir of [app.getPath('music'), app.getPath('videos'), ...system.folders, ...chosen()]) await walk(dir, 0, found);
  const folders = [...found.values()];
  listed = new Set(folders.flat().map(f => f.url));
  return folders;
});
// trozo de un archivo de la lista, para leer su carátula
let listed = new Set();
ipcMain.handle('read', async (e, url, from, count) => {
  if (!listed.has(url) || !(from >= 0) || !(count > 0) || count > 8 * 1024 * 1024) return null;
  const file = await fs.promises.open(fileURLToPath(url));
  try {
    const { buffer, bytesRead } = await file.read(new Uint8Array(count), 0, count, from);
    return buffer.subarray(0, bytesRead);
  } finally { await file.close(); }
});
// copiar canciones del celular a Música\Sonara
const extracted = () => path.join(app.getPath('music'), 'Sonara');
ipcMain.handle('extract', (e, song) => extract(song, extracted()).catch(() => 'error'));
ipcMain.handle('openExtracted', () => { fs.mkdirSync(extracted(), { recursive: true }); return shell.openPath(extracted()); });
ipcMain.handle('folders', () => chosen());
ipcMain.handle('add', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Elige una carpeta con música o videos', properties: ['openDirectory'] });
  if (r.canceled) return false;
  keep([...new Set([...chosen(), ...r.filePaths])]);
  return true;
});
// solo la saca de la lista: no toca los archivos
ipcMain.handle('remove', (e, dir) => keep(chosen().filter(d => d !== dir)));

// botones de arriba: la pantalla completa no muestra los de Windows
ipcMain.handle('window', (e, what) => {
  if (what === 'close') win.close();
  else if (what === 'minimize') win.minimize();
  else if (!system.fixed) win.setFullScreen(!win.isFullScreen());
});

function open() {
  win = new BrowserWindow({
    width: 1280, height: 760, minWidth: 720, minHeight: 440, backgroundColor: '#0d0f14', title: 'Sonara', fullscreen: true,
    icon: path.join(__dirname, 'ui', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false, spellcheck: false },
    ...system.window
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // solo puede volver a abrirse a sí misma (lo usa el ecualizador)
  win.webContents.on('will-navigate', e => { if (e.url !== win.webContents.getURL()) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, key) => {
    if (key.type === 'keyDown' && key.key === 'F11' && !system.fixed) win.setFullScreen(!win.isFullScreen());
  });
  for (const n of ['enter-full-screen', 'leave-full-screen']) win.on(n, () => win.webContents.send('full', win.isFullScreen()));
  system.start(win);
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win.isMinimized()) win.restore(); win.focus(); });
  app.whenReady().then(open);
  app.on('window-all-closed', () => app.quit());
}

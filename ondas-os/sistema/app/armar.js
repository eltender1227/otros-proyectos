// Arma la app de Sonara OS en la carpeta indicada: la de Windows (../../../ondas-windows) más lo propio del sistema.
const fs = require('fs'), path = require('path');
const pc = path.join(__dirname, '..', '..', '..', 'ondas-windows'), out = process.argv[2];
if (!out) { console.error('Uso: node armar.js CARPETA'); process.exit(1); }
require(path.join(pc, 'build.js'));

function change(file, pairs) {
  let text = fs.readFileSync(file, 'utf8');
  for (const [a, b] of pairs) {
    if (text.split(a).length !== 2) throw new Error('No encuentro una sola vez en ' + file + ': ' + a);
    text = text.replace(a, () => b);
  }
  fs.writeFileSync(file, text);
}
fs.mkdirSync(out, { recursive: true });
for (const f of ['main.js', 'extract.js', 'package.json']) fs.copyFileSync(path.join(pc, f), path.join(out, f));
fs.cpSync(path.join(pc, 'ui'), path.join(out, 'ui'), { recursive: true });
for (const f of ['sistema.js', 'camrec.js', 'youtube.js', 'mandos.js', 'bluetooth.js', 'pantalla.js', 'teclado.js']) fs.copyFileSync(path.join(__dirname, f), path.join(out, f));
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(out, 'package.json'), 'utf8')), version: '0.7.0' }, null, 2));
const pad = fs.readFileSync(path.join(__dirname, 'mando.js'), 'utf8');
fs.writeFileSync(path.join(out, 'preload.js'), fs.readFileSync(path.join(pc, 'preload.js'), 'utf8') + fs.readFileSync(path.join(__dirname, 'preload-os.js'), 'utf8') + pad);
fs.writeFileSync(path.join(out, 'preload-youtube.js'), fs.readFileSync(path.join(__dirname, 'preload-youtube.js'), 'utf8') + pad);
for (const f of ['os.js', 'os.css']) fs.copyFileSync(path.join(__dirname, f), path.join(out, 'ui', f));

change(path.join(out, 'ui', 'index.html'), [
  ['href="pc.css">', 'href="pc.css">\n<link rel="stylesheet" href="os.css">'],
  // la configuración es un panel propio (os.js), así que aquí no van las carpetas
  ['<h2>Carpetas</h2>\n  <p>Siempre se buscan canciones y videos en tus carpetas Música y Videos. Aquí puedes añadir otras.</p>', ''],
  ['<button data-do="settings">', '<button data-tab="a"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg> Apps</button><button data-do="settings">'],
  ['<script src="app.js"></script>', '<div id="aviso"></div>\n<div id="volumen"></div>\n<div id="panel" hidden><div id="sombra"></div><aside></aside></div>\n<section id="setup"></section>\n'
    + '<script src="app.js"></script>\n<script src="os.js"></script>']
]);
change(path.join(out, 'ui', 'app.js'), [
  ['Ponlos en tus carpetas Música o Videos, o toca «Elegir carpeta».', 'Conecta una memoria USB, tráelos con «Del celular» o bájalos con YTLoader.'],
  ['VIDEO = /\\.(mp4|', 'VIDEO = /\\.(camrec|mp4|'],
  ["(t.kind === 'v' ? 'Video' : 'Música')", "(/\\.camrec$/i.test(t.uri) ? 'Grabación de Camtasia' : t.kind === 'v' ? 'Video' : 'Música')"],
  ['  player.src = t.uri;\n  start();', '  if (!playCamrec(t)) { player.src = t.uri; start(); }']
]);
// zona segura: margen alrededor para teles que recortan los bordes
change(path.join(out, 'ui', 'pc.js'), [
  ['Math.min(innerWidth / 1920, innerHeight / 1080)', 'Math.min(innerWidth / 1920, innerHeight / 1080) * (1 - (Number(localStorage.margen) || 0) / 50)']
]);
change(path.join(out, 'main.js'), [
  ['mov|avi|lrc)', 'mov|avi|camrec|lrc)'],
  ['let listed = new Set();', 'let listed = new Set();\nsystem.allowed = url => listed.has(url);']
]);
console.log('App lista en ' + out);

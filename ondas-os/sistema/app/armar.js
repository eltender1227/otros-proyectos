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
fs.copyFileSync(path.join(__dirname, 'sistema.js'), path.join(out, 'sistema.js'));
fs.writeFileSync(path.join(out, 'preload.js'), fs.readFileSync(path.join(pc, 'preload.js'), 'utf8') + fs.readFileSync(path.join(__dirname, 'preload-os.js'), 'utf8'));
for (const f of ['os.js', 'os.css']) fs.copyFileSync(path.join(__dirname, f), path.join(out, 'ui', f));

change(path.join(out, 'ui', 'index.html'), [
  ['href="pc.css">', 'href="pc.css">\n<link rel="stylesheet" href="os.css">'],
  ['<h2>Carpetas</h2>\n  <p>Siempre se buscan canciones y videos en tus carpetas Música y Videos. Aquí puedes añadir otras.</p>',
    '<h2>Sonara OS</h2>\n  <div id="sistema"><button id="red">Wi-Fi</button><button id="menos">Bajar volumen</button><button id="mas">Subir volumen</button>'
    + '<button id="reiniciar">Reiniciar</button><button id="apagar">Apagar</button></div>'],
  ['<script src="app.js"></script>', '<div id="volumen"></div>\n<section id="setup"></section>\n'
    + '<button id="etiqueta"><b>A ELTENDER1227 PRODUCT</b><small>Si quitas esta etiqueta, el producto explotará mágicamente.</small></button>\n'
    + '<div id="dice"></div>\n<canvas id="magia"></canvas>\n<script src="app.js"></script>\n<script src="os.js"></script>']
]);
change(path.join(out, 'ui', 'app.js'), [
  ['Ponlos en tus carpetas Música o Videos, o toca «Elegir carpeta».', 'Conecta una memoria USB o tráelos con «Del celular».']
]);
console.log('App lista en ' + out);

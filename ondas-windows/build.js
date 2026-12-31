// Arma la interfaz a partir de la de la tele (../ondas-tizen). Con --win, además crea la app para Windows.
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '..', 'ondas-tizen'), ui = path.join(__dirname, 'ui');

function swap(text, pairs) {
  for (const [a, b] of pairs) {
    if (text.split(a).length !== 2) throw new Error('La interfaz de la tele cambió; no encuentro una sola vez: ' + a);
    text = text.replace(a, () => b);
  }
  return text;
}
fs.rmSync(ui, { recursive: true, force: true });
fs.mkdirSync(ui);
for (const f of ['lyrics.js', 'equalizer.js', 'covers.js', 'artists.js', 'style.css', 'icon.png']) fs.copyFileSync(path.join(from, f), path.join(ui, f));
for (const f of ['pc.js', 'pc.css']) fs.copyFileSync(path.join(__dirname, f), path.join(ui, f));

const folder = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h6l2 2h10v12H3z"/></svg>';
fs.writeFileSync(path.join(ui, 'index.html'), swap(fs.readFileSync(path.join(from, 'index.html'), 'utf8'), [
  ['content="width=1920"', 'content="width=device-width"'],
  ['<title>Sonara TV', '<title>Sonara'],
  ['</svg> Sonara TV</span>', '</svg> Sonara</span>'],
  ['href="style.css">', 'href="style.css">\n<link rel="stylesheet" href="pc.css">'],
  [' Actualizar</button>', ' Actualizar</button><button data-pc="add">' + folder + ' Elegir carpeta</button>'],
  ['<p id="syncline"></p>', '<p id="syncline"></p>\n  <h2>Carpetas</h2>\n  <p>Siempre se buscan canciones y videos en tus carpetas Música y Videos. Aquí puedes añadir otras.</p>\n'
    + '  <div id="folders"></div>\n  <button data-pc="add">Elegir carpeta</button>'],
  ['<script src="app.js">', '<script src="pc.js"></script>\n<script src="app.js">']
]));
fs.writeFileSync(path.join(ui, 'app.js'), swap(fs.readFileSync(path.join(from, 'app.js'), 'utf8'), [
  ['Conecta una memoria USB y elige «Actualizar».', 'Ponlos en tus carpetas Música o Videos, o toca «Elegir carpeta».']
]));

if (process.argv.includes('--win')) import('@electron/packager').then(({ packager }) => packager({
  dir: __dirname, name: 'Sonara', platform: 'win32', arch: 'x64', out: path.join(__dirname, 'dist'), overwrite: true,
  icon: path.join(__dirname, 'icon.ico'), asar: true, prune: true, electronZipDir: process.env.ELECTRON_ZIPS,
  ignore: [/^\/(dist|pruebas|build\.js|README\.md|pc\.(js|css)|icon\.ico|node_modules|\.gitignore|package-lock\.json)/],
  win32metadata: { CompanyName: 'ELTENDER1227', FileDescription: 'Sonara', ProductName: 'Sonara' }
})).then(dirs => {
  // idiomas de Chromium que no se usan
  const locales = path.join(dirs[0], 'locales');
  for (const f of fs.readdirSync(locales)) if (!/^(es|es-419|en-US)\.pak$/.test(f)) fs.rmSync(path.join(locales, f));
  console.log('Listo: ' + dirs[0]);
}).catch(e => { console.error(e); process.exit(1); });

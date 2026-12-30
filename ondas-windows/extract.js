// Copia una canción del celular, con su letra, sin reemplazar nunca un archivo que ya exista.
const fs = require('fs'), http = require('http'), path = require('path');
const { pipeline } = require('stream/promises');

const AUDIO = /\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i;

function request(url) {
  return new Promise((ok, fail) => {
    const q = http.get(url, ok);
    q.on('error', fail);
    q.setTimeout(15000, () => q.destroy(new Error('sin respuesta')));
  });
}
// El nombre viene del celular: solo se usa como nombre, nunca como ruta
function clean(name) {
  const n = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120).replace(/^[. ]+|[. ]+$/g, '');
  return !n || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n) ? '_' + n : n;
}
function kind(file) { // lo que es de verdad, según sus primeros bytes
  const h = Buffer.alloc(12), f = fs.openSync(file);
  try { fs.readSync(f, h, 0, 12, 0); } finally { fs.closeSync(f); }
  if (h.toString('latin1', 4, 8) === 'ftyp') return '.m4a';
  if (h.toString('latin1', 0, 4) === 'fLaC') return '.flac';
  if (h.toString('latin1', 0, 4) === 'OggS') return '.ogg';
  if (h.toString('latin1', 0, 4) === 'RIFF') return '.wav';
  if (h.toString('latin1', 0, 3) === 'ID3') return '.mp3';
  if (h[0] === 0xff && (h[1] & 0xe0) === 0xe0) return (h[1] & 6) === 0 ? '.aac' : '.mp3';
  return null;
}
const size = file => { try { return fs.statSync(file).size; } catch (e) { return -1; } };

/** Devuelve 'nueva', 'ya' (ya estaba) o lanza un error. */
async function extract(song, dir) {
  const m = /^(http:\/\/\d{1,3}(?:\.\d{1,3}){3}:8765\/\d{6}\/)audio\/(\d{1,6})$/.exec(song.uri);
  if (!m) throw new Error('dirección no válida');
  const given = AUDIO.exec(song.name || '');
  const base = clean(given ? song.name.slice(0, given.index) : song.title);
  fs.mkdirSync(dir, { recursive: true });
  const r = await request(m[0]);
  const total = Number(r.headers['content-length']);
  if (r.statusCode !== 200 || !(total > 0)) { r.destroy(); throw new Error('el celular no la entregó'); }
  if (given && size(path.join(dir, base + given[0].toLowerCase())) === total) { r.destroy(); return 'ya'; }
  const part = path.join(dir, '.' + process.pid + '-' + Date.now() + '.part');
  try {
    await pipeline(r, fs.createWriteStream(part, { flags: 'wx' }));
    if (size(part) !== total) throw new Error('llegó incompleta');
    const ext = kind(part);
    if (!ext) throw new Error('no es una canción');
    let name = base;
    for (let n = 2; size(path.join(dir, name + ext)) >= 0; n++) {
      if (size(path.join(dir, name + ext)) === total) return 'ya';
      name = base + ' (' + n + ')';
    }
    fs.renameSync(part, path.join(dir, name + ext));
    await lyrics(m[1] + 'lrc/' + m[2], path.join(dir, name + '.lrc')).catch(() => {}); // sin letra no pasa nada
    return 'nueva';
  } finally { fs.rmSync(part, { force: true }); }
}
async function lyrics(url, file) {
  const r = await request(url);
  if (r.statusCode !== 200) return r.destroy();
  const parts = [];
  let n = 0;
  for await (const p of r) { n += p.length; if (n > 1e6) return; parts.push(p); }
  if (n) fs.writeFileSync(file, Buffer.concat(parts), { flag: 'wx' });
}
module.exports = { extract, clean };

// node pruebas/covers.test.js imagen.jpg canciones... : cada canción debe traer esa misma imagen
const assert = require('assert'), fs = require('fs'), C = require('../covers.js');
const [picture, ...songs] = process.argv.slice(2);
for (const f of songs) {
  const b = fs.readFileSync(f);
  let total = 0, got;
  C.find((from, n, ok) => { const p = new Uint8Array(b.subarray(from, from + n)); total += p.length; ok(p); }, r => { got = r; });
  if (/sin/.test(f)) assert(got === null, f);
  else assert(got && Buffer.from(got).equals(fs.readFileSync(picture)), f);
  console.log('ok ', f.split('/').pop(), 'leyó', total, 'de', b.length);
}

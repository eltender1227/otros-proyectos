// node pruebas/artists.test.js "Artista" canciones... : cada una debe traer ese artista; las que dicen «sin», ninguno
const assert = require('assert'), fs = require('fs'), A = require('../artists.js');
const [artist, ...songs] = process.argv.slice(2);
for (const f of songs) {
  const b = fs.readFileSync(f);
  let total = 0, got;
  A.find((from, n, ok) => { const p = new Uint8Array(b.subarray(from, from + n)); total += p.length; ok(p); }, r => { got = A.clean(r); });
  assert.strictEqual(got, /sin/.test(f) ? '' : artist, f);
  console.log('ok ', f.split('/').pop(), 'leyó', total, 'de', b.length);
}
assert.strictEqual(A.clean('Shakira - Topic'), 'Shakira');
assert.strictEqual(A.clean('<unknown>'), '');
assert.strictEqual(A.clean('A\0B'), 'A, B');

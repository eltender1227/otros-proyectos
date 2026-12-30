const assert = require('assert'), fs = require('fs'), L = require('../lyrics.js');
const p = L.parse('[ar:X]\n[00:10.50]dos\n[00:01]uno');
assert(p.synced && p.lines[0].text === 'uno' && p.lines[1].ms === 10500);
assert(L.indexAt(p, 0) === -1 && L.indexAt(p, 10500) === 1);
assert(!L.parse('hola').synced);
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f), r = L.parse(L.fromAudio(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
  assert(r.synced && r.lines[1].text === 'Adiós', f);
  console.log('ok ', f);
}
console.log('ok  formato LRC');

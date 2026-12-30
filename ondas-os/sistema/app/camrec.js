// Grabaciones .camrec de Camtasia, como hace REDcania: por dentro son un ZIP o un contenedor de Microsoft (OLE)
// con el video de la pantalla y, a veces, el sonido aparte. Chromium no entiende ese video, así que se
// prepara una copia MP4 la primera vez y se guarda para las siguientes.
const { spawn } = require('child_process');
const crypto = require('crypto'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { pipeline } = require('stream/promises');

const VIDEO = /\.(avi|mp4|m4v|mov|wmv|asf|mkv|webm|flv|mpg|mpeg)$/i, AUDIO = /\.(wav|mp3|wma|m4a|aac|ogg|flac)$/i;
const KEEP = 5; // copias que se guardan

async function at(file, from, count) {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(count), 0, count, from);
  return buffer.subarray(0, bytesRead);
}

// ---------- ZIP ----------
async function zip(file, size) {
  const tail = await at(file, Math.max(0, size - 66000), Math.min(size, 66000));
  const end = tail.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end < 0) throw new Error('ZIP incompleto');
  let count = tail.readUInt16LE(end + 10), length = tail.readUInt32LE(end + 12), start = tail.readUInt32LE(end + 16);
  const far = tail.lastIndexOf(Buffer.from('PK\x06\x07', 'latin1'));
  if (far >= 0 && (start === 0xffffffff || count === 0xffff || length === 0xffffffff)) { // más de 4 GB
    const big = await at(file, Number(tail.readBigUInt64LE(far + 8)), 56);
    count = Number(big.readBigUInt64LE(32)); length = Number(big.readBigUInt64LE(40)); start = Number(big.readBigUInt64LE(48));
  }
  if (length > 64 << 20) throw new Error('ZIP dañado');
  const table = await at(file, start, length), found = [];
  for (let i = 0, p = 0; i < count && p + 46 <= table.length; i++) {
    if (table.readUInt32LE(p) !== 0x02014b50) break;
    const method = table.readUInt16LE(p + 10), names = table.readUInt16LE(p + 28), extra = table.readUInt16LE(p + 30);
    let packed = table.readUInt32LE(p + 20), real = table.readUInt32LE(p + 24), offset = table.readUInt32LE(p + 42);
    const name = table.toString('utf8', p + 46, p + 46 + names);
    for (let x = p + 46 + names, stop = x + extra; x + 4 <= stop;) {
      const id = table.readUInt16LE(x), long = table.readUInt16LE(x + 2);
      if (id === 1) {
        let y = x + 4;
        const next = () => { const v = Number(table.readBigUInt64LE(y)); y += 8; return v; };
        if (real === 0xffffffff) real = next();
        if (packed === 0xffffffff) packed = next();
        if (offset === 0xffffffff) offset = next();
      }
      x += 4 + long;
    }
    found.push({ name, size: real, copy: async (to, signal) => {
      const head = await at(file, offset, 30), from = offset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
      if (method !== 0 && method !== 8) throw new Error('compresión desconocida');
      const read = fs.createReadStream('', { fd: file, autoClose: false, start: from, end: from + packed - 1 });
      await pipeline([read, ...(method === 8 ? [zlib.createInflateRaw()] : []), fs.createWriteStream(to)], { signal });
    } });
    p += 46 + names + extra + table.readUInt16LE(p + 32);
  }
  return found;
}

// ---------- contenedor de Microsoft ----------
async function ole(file, size) {
  const head = await at(file, 0, 512), sector = 1 << head.readUInt16LE(30), cutoff = head.readUInt32LE(56), LAST = 0xfffffffa;
  if (sector !== 512 && sector !== 4096) throw new Error('contenedor dañado');
  const where = n => (n + 1) * sector, limit = Math.ceil(size / sector) + 1;
  const tables = [];
  for (let i = 0; i < 109; i++) { const s = head.readUInt32LE(76 + i * 4); if (s < LAST) tables.push(s); }
  for (let s = head.readUInt32LE(68), n = 0; s < LAST && n < limit; n++) {
    const b = await at(file, where(s), sector);
    for (let i = 0; i < sector / 4 - 1; i++) { const t = b.readUInt32LE(i * 4); if (t < LAST) tables.push(t); }
    s = b.readUInt32LE(sector - 4);
  }
  if (tables.length > limit) throw new Error('contenedor dañado');
  const fat = Buffer.alloc(tables.length * sector, 255);
  for (let i = 0; i < tables.length; i++) (await at(file, where(tables[i]), sector)).copy(fat, i * sector);
  const next = s => s * 4 + 4 <= fat.length ? fat.readUInt32LE(s * 4) : 0xfffffffe;
  // tramos seguidos de un flujo: [posición en el archivo, largo]
  function runs(s, length) {
    const list = [];
    for (let left = length, n = 0; left > 0 && s < LAST && n < limit; n++, s = next(s)) {
      const take = Math.min(sector, left), last = list[list.length - 1];
      if (last && last[0] + last[1] === where(s)) last[1] += take; else list.push([where(s), take]);
      left -= take;
    }
    return list;
  }
  async function all(s, length) {
    const parts = [];
    for (const [from, count] of runs(s, length)) parts.push(await at(file, from, count));
    return Buffer.concat(parts);
  }
  const directory = await all(head.readUInt32LE(48), 16 << 20), items = [];
  for (let p = 0; p + 128 <= directory.length; p += 128) {
    const chars = directory.readUInt16LE(p + 64), type = directory[p + 66];
    if (type !== 2 && type !== 5 || chars < 2 || chars > 64) continue;
    items.push({ type, name: directory.toString('utf16le', p, p + chars - 2), first: directory.readUInt32LE(p + 116),
      size: sector === 512 ? directory.readUInt32LE(p + 120) : Number(directory.readBigUInt64LE(p + 120)) });
  }
  const root = items.find(i => i.type === 5);
  return items.filter(i => i.type === 2).map(i => ({ name: i.name, size: i.size, copy: async (to, signal) => {
    if (i.size < cutoff) { // los muy pequeños van juntos en otro flujo, de 64 en 64 bytes
      const box = await all(root.first, root.size), mini = await all(head.readUInt32LE(60), head.readUInt32LE(64) * sector), parts = [];
      for (let s = i.first, left = i.size, n = 0; left > 0 && s * 4 + 4 <= mini.length && n < 65536; n++, s = mini.readUInt32LE(s * 4), left -= 64)
        parts.push(box.subarray(s * 64, s * 64 + Math.min(64, left)));
      return fs.promises.writeFile(to, Buffer.concat(parts));
    }
    await pipeline(async function* () {
      let sent = 0;
      for (const [from, count] of runs(i.first, i.size)) for (let done = 0; done < count;) {
        const want = Math.min(1 << 20, count - done);
        let part = Buffer.alloc(0);
        try { part = await at(file, from + done, want); } catch (e) { /* sector dañado: negro o silencio, y sigue */ }
        yield part.length < want ? Buffer.concat([part, Buffer.alloc(want - part.length)]) : part;
        done += want;
        sent += want;
      }
      for (; sent < i.size; sent += 1 << 20) yield Buffer.alloc(Math.min(1 << 20, i.size - sent));
    }, fs.createWriteStream(to), { signal });
  } }));
}

// ---------- preparar ----------
function run(cmd, args, signal, onOut) {
  return new Promise((ok, fail) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], signal });
    let out = '', err = '';
    child.stdout.on('data', d => { out = (out + d).slice(-100000); if (onOut) onOut(String(d)); });
    child.stderr.on('data', d => { err = (err + d).slice(-2000); });
    child.on('error', fail);
    child.on('close', code => code ? fail(new Error(err.trim().split('\n').pop() || cmd + ' falló')) : ok(out));
  });
}
const has = async (file, kind, signal) => !!(await run('ffprobe', ['-v', 'error', '-select_streams', kind, '-show_entries', 'stream=index', '-of', 'csv=p=0', file], signal)).trim();

async function prepare(source, cache, signal, progress) {
  const stat = await fs.promises.stat(source);
  const id = crypto.createHash('sha1').update([source, stat.size, stat.mtimeMs].join('|')).digest('hex');
  const ready = path.join(cache, id + '.mp4');
  await fs.promises.mkdir(cache, { recursive: true });
  if (fs.existsSync(ready)) { const now = new Date(); await fs.promises.utimes(ready, now, now); return ready; }

  const work = await fs.promises.mkdtemp(path.join(cache, 'trabajo-'));
  const file = await fs.promises.open(source);
  try {
    const mark = await at(file, 0, 8);
    let video = source, audio = null;
    const parts = mark.toString('latin1', 0, 4) === 'PK\x03\x04' ? await zip(file, stat.size)
      : mark.equals(Buffer.from('d0cf11e0a1b11ae1', 'hex')) ? await ole(file, stat.size) : null;
    if (parts) {
      const first = parts.filter(p => VIDEO.test(p.name)).sort((a, b) => b.size - a.size)[0];
      const sys = p => /^sys/i.test(path.basename(p.name)) ? 0 : 1; // primero el sonido del sistema, como REDcania
      const sound = parts.filter(p => AUDIO.test(p.name)).sort((a, b) => sys(a) - sys(b) || b.size - a.size)[0];
      if (!first) throw new Error('no tiene video dentro');
      const { bavail, bsize } = await fs.promises.statfs(cache);
      if (bavail * bsize < (first.size + (sound ? sound.size : 0)) * 2 + (128 << 20)) throw new Error('no hay espacio en el disco');
      video = path.join(work, 'pantalla' + path.extname(first.name));
      await first.copy(video, signal);
      if (sound) { audio = path.join(work, 'sonido' + path.extname(sound.name)); await sound.copy(audio, signal); }
    }
    if (audio && await has(video, 'a', signal)) audio = null; // el video ya trae la voz
    const length = parseFloat(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], signal)) || 0;
    const made = path.join(work, 'lista.mp4');
    await run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', video, ...(audio ? ['-i', audio] : []), '-map', '0:v:0', '-map', audio ? '1:a:0' : '0:a:0?',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-movflags', '+faststart', '-progress', 'pipe:1', made], signal, text => {
      const t = /out_time_us=(\d+)/.exec(text);
      if (t && length) progress(Math.min(99, Math.floor(t[1] / 1e4 / length)));
    });
    await fs.promises.rename(made, ready);
    const old = (await fs.promises.readdir(cache)).filter(f => /^[0-9a-f]{40}\.mp4$/.test(f))
      .map(f => ({ f: path.join(cache, f), t: fs.statSync(path.join(cache, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const { f } of old.slice(KEEP)) await fs.promises.rm(f, { force: true });
    return ready;
  } finally {
    await file.close();
    await fs.promises.rm(work, { recursive: true, force: true });
  }
}
module.exports = { prepare };

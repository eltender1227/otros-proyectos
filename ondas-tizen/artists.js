// Artista de cada canción (MP3, M4A, FLAC, OGG y Opus). Lee solo los trozos del archivo donde está escrito, de uno en uno.
var Artists = (function () {
  var WINDOW = 8192, known = {}, jobs = [], busy = false;

  function ascii(b, at, n) { return String.fromCharCode.apply(null, b.subarray(at, at + n)); }
  function int32(b, o) { return b[o] * 16777216 + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3]; }
  function little(b, o) { return b[o + 3] * 16777216 + (b[o + 2] << 16) + (b[o + 1] << 8) + b[o]; }
  function syncsafe(b, o) { return (b[o] & 127) * 2097152 + (b[o + 1] & 127) * 16384 + (b[o + 2] & 127) * 128 + (b[o + 3] & 127); }
  function utf8(b) { return new TextDecoder('utf-8').decode(b); }

  // YouTube Music pone «Shakira - Topic»; Android, «<unknown>» cuando no sabe
  function clean(s) {
    s = String(s || '').split('\0').map(function (p) { return p.trim(); }).filter(Boolean).join(', ').replace(/\s+-\s+Topic$/i, '').trim();
    return /^<unknown>$/i.test(s) ? '' : s.slice(0, 200);
  }

  // Lee de a 8 KB y reutiliza el trozo mientras alcance: en una memoria USB, muchos pedidos pequeños son lentos
  function windowed(read) {
    var at = -1, had = null;
    return function (from, count, ok) {
      if (had && from >= at && from + count <= at + had.length) return ok(had.subarray(from - at, from - at + count));
      read(from, Math.max(count, WINDOW), function (b) { at = from; had = b; ok(b && b.subarray(0, count)); });
    };
  }

  function find(source, done) {
    var read = windowed(source);
    read(0, 16, function (b) {
      if (!b || b.length < 16) return done('');
      if (ascii(b, 0, 3) === 'ID3') return id3(read, b, done);
      if (ascii(b, 4, 4) === 'ftyp') return mp4(read, 0, Infinity, 0, done);
      if (ascii(b, 0, 4) === 'fLaC') return flac(read, 4, 0, done);
      if (ascii(b, 0, 4) === 'OggS') return source(0, 65536, function (p) { done(p ? ogg(p) : ''); });
      done('');
    });
  }

  function id3(read, h, done) {
    var version = h[3], flags = h[5], end = 10 + syncsafe(h, 6), old = version === 2, head = old ? 6 : 10, count = 0;
    if (version < 2 || version > 4) return done('');
    function walk(pos) {
      if (pos + head > end || ++count > 200) return done('');
      read(pos, head, function (b) {
        if (!b || b.length < head || !b[0]) return done('');
        var name = ascii(b, 0, old ? 3 : 4);
        var len = old ? (b[3] << 16) + (b[4] << 8) + b[5] : version === 4 ? syncsafe(b, 4) : int32(b, 4), bits = b[9];
        if (len <= 0 || pos + head + len > end) return done('');
        if (name !== 'TPE1' && name !== 'TP1') return walk(pos + head + len);
        if (len > 4000) return done('');
        read(pos + head, len, function (f) {
          if (!f) return done('');
          if (version === 4 && bits & 1) f = f.subarray(4);
          if (version === 4 ? bits & 2 : flags & 0x80) f = unsync(f);
          done(text(f));
        });
      });
    }
    if (!(flags & 0x40) || old) return walk(10);
    read(10, 4, function (b) { if (b) walk(10 + (version === 4 ? syncsafe(b, 0) : int32(b, 0) + 4)); else done(''); });
  }
  function unsync(b) {
    var out = new Uint8Array(b.length), n = 0;
    for (var i = 0; i < b.length; i++) { out[n++] = b[i]; if (b[i] === 255 && b[i + 1] === 0) i++; }
    return out.subarray(0, n);
  }
  function text(f) {
    var kind = ['windows-1252', 'utf-16le', 'utf-16be', 'utf-8'][f[0]], from = 1;
    if (!kind) return '';
    if (f[0] === 1 && f[1] === 254 && f[2] === 255) kind = 'utf-16be';
    return new TextDecoder(kind).decode(f.subarray(from)).replace(/\uFEFF/g, '');
  }

  var PATH = ['moov', 'udta', 'meta', 'ilst', '\xa9ART', 'data'];
  function mp4(read, pos, end, depth, done) {
    if (pos + 8 > end) return done('');
    read(pos, 16, function (b) {
      if (!b || b.length < 8) return done('');
      var size = int32(b, 0), head = 8;
      if (size === 1 && b.length === 16) { size = int32(b, 8) * 4294967296 + int32(b, 12); head = 16; }
      if (size < head || pos + size > end) return done('');
      if (ascii(b, 4, 4) !== PATH[depth]) return mp4(read, pos + size, end, depth, done);
      if (depth < PATH.length - 1) return mp4(read, pos + head + (depth === 2 ? 4 : 0), pos + size, depth + 1, done);
      if (size > 4000) return done('');
      read(pos + head + 8, size - head - 8, function (v) { done(v ? utf8(v) : ''); });
    });
  }

  function flac(read, pos, count, done) {
    read(pos, 4, function (b) {
      if (!b || b.length < 4 || count > 60) return done('');
      var len = (b[1] << 16) + (b[2] << 8) + b[3];
      if ((b[0] & 127) !== 4) return b[0] & 128 ? done('') : flac(read, pos + 4 + len, count + 1, done);
      // la letra puede venir en el mismo bloque: con el principio basta casi siempre
      read(pos + 4, Math.min(len, 262144), function (p) { done(p ? comments(p, 0) : ''); });
    });
  }
  function ogg(b) { // junta las páginas y busca el bloque de comentarios
    var parts = [], total = 0, pos = 0;
    while (pos + 27 <= b.length && ascii(b, pos, 4) === 'OggS') {
      var n = b[pos + 26], size = 0, from = pos + 27 + n;
      for (var i = 0; i < n; i++) size += b[pos + 27 + i];
      parts.push(b.subarray(from, from + size));
      total += parts[parts.length - 1].length;
      pos = from + size;
    }
    var all = new Uint8Array(total), at = 0;
    parts.forEach(function (p) { all.set(p, at); at += p.length; });
    for (var k = 0; k + 8 < total && k < 4096; k++) {
      if (all[k] === 3 && ascii(all, k + 1, 6) === 'vorbis') return comments(all, k + 7);
      if (all[k] === 79 && ascii(all, k, 8) === 'OpusTags') return comments(all, k + 8);
    }
    return '';
  }
  function comments(b, pos) {
    if (pos + 8 > b.length) return '';
    pos += 4 + little(b, pos);
    if (pos + 4 > b.length) return '';
    var n = little(b, pos), found = [];
    pos += 4;
    while (n-- > 0 && pos + 4 <= b.length) {
      var len = little(b, pos);
      pos += 4;
      if (pos + len > b.length) break;
      if (len > 7 && len < 4000 && ascii(b, pos, 7).toUpperCase() === 'ARTIST=') found.push(utf8(b.subarray(pos + 7, pos + len)));
      pos += len;
    }
    return found.join('\0');
  }

  // ---------- pedidos ----------
  // done recibe el artista, o '' si la canción no lo trae
  function get(t, done, urgent) {
    if (t.uri in known) return done(known[t.uri]);
    var read = t.kind === 'm' && !t.remote && Covers.reader(t);
    if (!read) return;
    jobs[urgent ? 'unshift' : 'push']({ uri: t.uri, read: read, done: done });
    next();
  }
  function next() {
    if (busy) return;
    var j = jobs.shift();
    if (!j) return;
    if (j.uri in known) { j.done(known[j.uri]); return setTimeout(next); }
    busy = true;
    function finish(name) {
      if (!busy) return;
      busy = false;
      j.done(known[j.uri] = clean(name));
      setTimeout(next, 15); // deja respirar a la interfaz
    }
    try { find(j.read, finish); } catch (e) { finish(''); }
  }
  function forget() { jobs = []; } // al volver a buscar archivos

  return { get: get, find: find, clean: clean, forget: forget };
})();
if (typeof module !== 'undefined') module.exports = Artists;

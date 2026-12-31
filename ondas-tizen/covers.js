// Carátulas incrustadas (MP3, M4A y FLAC). Lee solo el trozo del archivo que hace falta, de una en una.
var Covers = (function () {
  var MAX = 8 * 1024 * 1024, KEEP = 300, SIDE = 440;
  var known = {}, order = [], jobs = [], busy = false;

  function ascii(b, at, n) { return String.fromCharCode.apply(null, b.subarray(at, at + n)); }
  function int32(b, o) { return b[o] * 16777216 + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3]; }
  function int24(b, o) { return (b[o] << 16) + (b[o + 1] << 8) + b[o + 2]; }
  function syncsafe(b, o) { return (b[o] & 127) * 2097152 + (b[o + 1] & 127) * 16384 + (b[o + 2] & 127) * 128 + (b[o + 3] & 127); }
  function unsync(b) { // quita el 0 que algunos programas meten después de cada 255
    var out = new Uint8Array(b.length), n = 0;
    for (var i = 0; i < b.length; i++) { out[n++] = b[i]; if (b[i] === 255 && b[i + 1] === 0) i++; }
    return out.subarray(0, n);
  }

  // ---------- dónde está la imagen: read(desde, cuántos, listo) entrega bytes o null; done recibe la imagen o null ----------
  function find(read, done) {
    read(0, 16, function (b) {
      if (!b || b.length < 16) return done(null);
      if (ascii(b, 0, 3) === 'ID3') {
        var size = syncsafe(b, 6);
        if (size > MAX) return done(null);
        return read(10, size, function (tag) { done(tag && id3(tag, b[3], b[5])); });
      }
      if (ascii(b, 4, 4) === 'ftyp') return mp4(read, 0, Infinity, 0, done);
      if (ascii(b, 0, 4) === 'fLaC') return flac(read, 4, 0, done);
      done(null);
    });
  }

  function id3(b, version, flags) {
    var old = version === 2, head = old ? 6 : 10, pos = 0;
    if (version < 2 || version > 4) return null;
    if (flags & 0x80 && version < 4) b = unsync(b);
    if (flags & 0x40 && !old) pos = version === 4 ? syncsafe(b, 0) : int32(b, 0) + 4;
    while (pos + head <= b.length && b[pos]) {
      var name = ascii(b, pos, old ? 3 : 4);
      var len = old ? int24(b, pos + 3) : version === 4 ? syncsafe(b, pos + 4) : int32(b, pos + 4);
      if (len <= 0 || pos + head + len > b.length) return null;
      if (name === 'APIC' || name === 'PIC') {
        var f = b.subarray(pos + head, pos + head + len);
        if (version === 4) {
          if (b[pos + 9] & 1) f = f.subarray(4);
          if (b[pos + 9] & 2) f = unsync(f);
        }
        var wide = f[0] === 1 || f[0] === 2, i = 1;
        if (old) i += 3; else { while (i < f.length && f[i]) i++; i++; }
        i++; // tipo de imagen
        while (i < f.length && !(f[i] === 0 && (!wide || f[i + 1] === 0))) i += wide ? 2 : 1;
        i += wide ? 2 : 1;
        return i < f.length ? f.subarray(i) : null;
      }
      pos += head + len;
    }
    return null;
  }

  var PATH = ['moov', 'udta', 'meta', 'ilst', 'covr', 'data'];
  function mp4(read, pos, end, depth, done) {
    if (pos + 8 > end) return done(null);
    read(pos, 16, function (b) {
      if (!b || b.length < 8) return done(null);
      var size = int32(b, 0), head = 8;
      if (size === 1 && b.length === 16) { size = int32(b, 8) * 4294967296 + int32(b, 12); head = 16; }
      if (size < head || pos + size > end) return done(null);
      if (ascii(b, 4, 4) !== PATH[depth]) return mp4(read, pos + size, end, depth, done);
      if (depth < PATH.length - 1) return mp4(read, pos + head + (depth === 2 ? 4 : 0), pos + size, depth + 1, done);
      if (size > MAX) return done(null);
      read(pos + head + 8, size - head - 8, done);
    });
  }

  function flac(read, pos, count, done) {
    read(pos, 4, function (b) {
      if (!b || b.length < 4 || count > 60) return done(null);
      var len = int24(b, 1);
      if ((b[0] & 127) !== 6) return b[0] & 128 ? done(null) : flac(read, pos + 4 + len, count + 1, done);
      if (len > MAX) return done(null);
      read(pos + 4, len, function (p) {
        if (!p || p.length < 32) return done(null);
        var i = 8 + int32(p, 4);
        i += 4 + int32(p, i) + 16;
        done(p.subarray(i + 4, i + 4 + int32(p, i)));
      });
    });
  }

  // ---------- de dónde salen los bytes ----------
  function reader(t) {
    if (t.file && t.file.part) return t.file.part; // computadora
    var fs = window.tizen && tizen.filesystem;
    if (t.file && fs && fs.openFile) return function (from, count, ok) { // Tizen 5 o posterior
      var h = null, bytes = null;
      try {
        h = fs.openFile(t.file.fullPath, 'r');
        h.seek(from, 'BEGIN');
        bytes = h.readData(count);
      } catch (e) { bytes = null; }
      try { if (h) h.close(); } catch (e) { /* ya cerrado */ }
      ok(bytes);
    };
    if (t.file && t.file.openStream) return function (from, count, ok) {
      t.file.openStream('r', function (s) {
        var bytes = null;
        try { s.position = from; bytes = new Uint8Array(s.readBytes(count)); } catch (e) { bytes = null; }
        s.close();
        ok(bytes);
      }, function () { ok(null); }, 'ISO-8859-1');
    };
    return null;
  }
  function pieces(uri) { // trozos de una canción que está en el celular
    return function (from, count, ok) {
      var x = new XMLHttpRequest();
      x.open('GET', uri);
      x.setRequestHeader('Range', 'bytes=' + from + '-' + (from + count - 1));
      x.responseType = 'arraybuffer';
      x.timeout = 8000;
      x.onload = function () { ok(x.status === 206 ? new Uint8Array(x.response) : null); };
      x.onerror = x.ontimeout = function () { ok(null); };
      x.send();
    };
  }
  function picture(t, done) {
    if (t.remote) { // el celular la entrega ya separada
      var x = new XMLHttpRequest();
      x.open('GET', t.uri.replace('/audio/', '/cover/'));
      x.responseType = 'arraybuffer';
      x.timeout = 8000;
      x.onload = function () { if (x.status === 200) done(new Uint8Array(x.response)); else find(pieces(t.uri), done); };
      x.onerror = x.ontimeout = function () { done(null); };
      return x.send();
    }
    var read = reader(t);
    if (read) find(read, done); else done(null);
  }

  // Imagen pequeña y su color promedio, para no llenar la memoria de la tele
  function shrink(bytes, done) {
    if (!bytes || !bytes.length) return done(null);
    var url = URL.createObjectURL(new Blob([bytes])), img = new Image();
    img.onerror = function () { URL.revokeObjectURL(url); done(null); };
    img.onload = function () {
      var c = document.createElement('canvas'), g = c.getContext('2d');
      var cut = Math.min(img.width, img.height), x = (img.width - cut) / 2, y = (img.height - cut) / 2;
      c.width = c.height = 1;
      g.drawImage(img, x, y, cut, cut, 0, 0, 1, 1);
      var p = g.getImageData(0, 0, 1, 1).data;
      c.width = c.height = Math.min(SIDE, cut);
      g.drawImage(img, x, y, cut, cut, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(function (small) { done(small && { url: URL.createObjectURL(small), color: vivid(p[0], p[1], p[2]) }); }, 'image/jpeg', 0.85);
    };
    img.src = url;
  }
  function vivid(r, g, b) { // el mismo tono, con luz suficiente para verse sobre el fondo oscuro
    var k = 215 / Math.max(r, g, b, 1);
    return 'rgb(' + [r, g, b].map(function (v) { return Math.round(v * k); }).join(',') + ')';
  }

  // ---------- pedidos ----------
  function get(t, wanted, done, urgent) {
    if (t.kind !== 'm') return;
    if (t.uri in known) return done(known[t.uri]);
    jobs[urgent ? 'unshift' : 'push']({ t: t, wanted: wanted, done: done });
    next();
  }
  function next() {
    if (busy) return;
    var j = jobs.shift();
    if (!j) return;
    if (!j.wanted()) return next();
    if (j.t.uri in known) { j.done(known[j.t.uri]); return next(); }
    busy = true;
    function finish(cover) {
      if (!busy) return;
      known[j.t.uri] = cover;
      order.push(j.t.uri);
      if (order.length > KEEP) {
        var old = order.shift();
        if (known[old]) URL.revokeObjectURL(known[old].url);
        delete known[old];
      }
      busy = false;
      if (j.wanted()) j.done(cover);
      setTimeout(next); // deja respirar a la interfaz entre una y otra
    }
    try { picture(j.t, function (bytes) { shrink(bytes, finish); }); } catch (e) { finish(null); }
  }

  return { get: get, find: find, reader: reader };
})();
if (typeof module !== 'undefined') module.exports = Covers;

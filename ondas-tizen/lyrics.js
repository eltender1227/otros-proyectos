// Letra de una canción: LRC o texto, desde un .lrc o incrustada en MP3 (USLT, SYLT, TXXX), M4A (©lyr) o FLAC (LYRICS).
// Sin APIs de Tizen, para poder probarlo con Node. Escrito para el navegador de teles antiguas.
var Lyrics = (function () {
  function parse(raw) {
    var timed = [], plain = [];
    raw.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).forEach(function (row) {
      var times = [], m;
      while ((m = /^\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/.exec(row))) {
        var frac = m[3] || '0';
        times.push(m[1] * 60000 + m[2] * 1000 + frac * (frac.length === 1 ? 100 : frac.length === 2 ? 10 : 1));
        row = row.slice(m[0].length);
      }
      var text = row.trim();
      times.forEach(function (t) { timed.push({ ms: t, text: text }); });
      if (!times.length && !/^\[[a-zA-Z]+:.*\]$/.test(text)) plain.push({ ms: 0, text: text });
    });
    timed.sort(function (a, b) { return a.ms - b.ms; });
    return { synced: timed.length > 0, lines: timed.length ? timed : plain };
  }

  function indexAt(lyrics, ms) {
    var found = -1;
    if (lyrics.synced) for (var i = 0; i < lyrics.lines.length && lyrics.lines[i].ms <= ms; i++) found = i;
    return found;
  }

  function ascii(b, at, n) { return String.fromCharCode.apply(null, b.subarray(at, at + n)); }
  function int32(b, o) { return ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3]; }
  function syncsafe(b, o) { return (b[o] & 127) * 2097152 + (b[o + 1] & 127) * 16384 + (b[o + 2] & 127) * 128 + (b[o + 3] & 127); }
  function decode(bytes, name) { return new TextDecoder(name).decode(bytes).replace(/\0/g, ''); }

  var NAMES = ['windows-1252', 'utf-16', 'utf-16be', 'utf-8'];
  // con varias letras, la primera con tiempos; si no hay, la primera
  function best(found) {
    for (var i = 0; i < found.length; i++) if (parse(found[i]).synced) return found[i];
    return found[0] || null;
  }
  function stamp(ms) {
    var s = Math.floor(ms / 1000);
    return '[' + ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + s % 60).slice(-2) + '.' + ('00' + ms % 1000).slice(-3) + ']';
  }
  // fin de un texto terminado en cero, y dónde empieza lo siguiente
  function until(f, i, step) {
    var from = i;
    while (i + step <= f.length && !(f[i] === 0 && (step === 1 || f[i + 1] === 0))) i += step;
    return { text: f.subarray(from, i), next: i + step };
  }
  function fromFrame(name, f) {
    var enc = NAMES[f[0]], step = f[0] === 1 || f[0] === 2 ? 2 : 1, part;
    if (!enc) return null;
    if (name === 'USLT') {
      part = until(f, 4, step);
      return part.next < f.length ? decode(f.subarray(part.next), enc) : null;
    }
    if (name === 'TXXX') { // así la deja ffmpeg
      part = until(f, 1, step);
      return /lyrics|^uslt$/i.test(decode(part.text, enc)) && part.next < f.length ? decode(f.subarray(part.next), enc) : null;
    }
    if (f[4] !== 2) return null; // SYLT: solo si los tiempos están en milisegundos
    var rows = '', big = false, at = until(f, 6, step).next;
    while (at + step < f.length) {
      part = until(f, at, step);
      if (part.next + 4 > f.length) break;
      if (f[0] === 1 && part.text[0] === 254) big = true;
      var text = decode(part.text, big ? 'utf-16be' : enc).replace('\uFEFF', '').replace(/\r/g, ''), time = stamp(int32(f, part.next));
      // unas veces cada trozo es una línea; otras, una palabra, y la línea nueva empieza con un salto
      rows += '\u0001' + time + text;
      at = part.next + 4;
    }
    var items = rows.split('\u0001').slice(1);
    if (!items.some(function (r) { return r.indexOf('\n') >= 0; })) return items.join('\n');
    return items.map(function (r, n) {
      var cut = r.indexOf(']') + 1, words = r.slice(cut);
      return n === 0 || words.charAt(0) === '\n' || /\n$/.test(items[n - 1]) ? '\n' + r.slice(0, cut) + words.replace(/\n/g, '') : words.replace(/\n/g, '');
    }).join('');
  }
  function fromId3(b) {
    var version = b[3], found = [];
    if (version < 3 || version > 4) return null;
    var size = Math.min(10 + syncsafe(b, 6), b.length), pos = 10;
    if (b[5] & 0x40) pos += version === 4 ? syncsafe(b, 10) : int32(b, 10) + 4;
    while (pos + 10 <= size && b[pos]) {
      var name = ascii(b, pos, 4), len = version === 4 ? syncsafe(b, pos + 4) : int32(b, pos + 4);
      if (len <= 0 || len > size - pos - 10) break;
      if (len > 6 && (name === 'USLT' || name === 'SYLT' || name === 'TXXX')) {
        var text = fromFrame(name, b.subarray(pos + 10, pos + 10 + len));
        if (text) found.push(text);
      }
      pos += 10 + len;
    }
    return best(found);
  }
  function fromFlac(b) { // comentarios LYRICS=... o SYNCEDLYRICS=...
    var pos = 4, found = [];
    function little(o) { return b[o] + (b[o + 1] << 8) + (b[o + 2] << 16) + b[o + 3] * 16777216; }
    while (pos + 4 <= b.length) {
      var type = b[pos] & 127, last = b[pos] & 128, len = (b[pos + 1] << 16) + (b[pos + 2] << 8) + b[pos + 3];
      pos += 4;
      if (type === 4) {
        var at = pos + 4 + little(pos), count = little(at);
        at += 4;
        while (count-- > 0 && at + 4 <= pos + len) {
          var size = little(at), text = decode(b.subarray(at + 4, at + 4 + size), 'utf-8'), eq = text.indexOf('=');
          if (/lyrics/i.test(text.slice(0, eq))) found.push(text.slice(eq + 1));
          at += 4 + size;
        }
        return best(found);
      }
      if (last) break;
      pos += len;
    }
    return null;
  }

  var PATH = ['moov', 'udta', 'meta', 'ilst', '\u00a9lyr', 'data'];
  function fromMp4(b, pos, end, depth) {
    while (pos + 8 <= end) {
      var size = int32(b, pos), header = 8;
      if (size === 1) { size = int32(b, pos + 8) * 4294967296 + int32(b, pos + 12); header = 16; }
      if (size === 0) size = end - pos;
      if (size < header || pos + size > end) return null;
      if (ascii(b, pos + 4, 4) === PATH[depth]) {
        if (depth === PATH.length - 1) return decode(b.subarray(pos + header + 8, pos + size), 'utf-8');
        return fromMp4(b, pos + header + (depth === 2 ? 4 : 0), pos + size, depth + 1);
      }
      pos += size;
    }
    return null;
  }

  function fromAudio(buffer) {
    var b = new Uint8Array(buffer);
    if (b.length < 10) return null;
    if (ascii(b, 0, 3) === 'ID3') return fromId3(b);
    if (ascii(b, 0, 4) === 'fLaC') return fromFlac(b);
    if (ascii(b, 4, 4) === 'ftyp') return fromMp4(b, 0, b.length, 0);
    return null;
  }

  return { parse: parse, indexAt: indexAt, fromAudio: fromAudio };
})();
if (typeof module !== 'undefined') module.exports = Lyrics;

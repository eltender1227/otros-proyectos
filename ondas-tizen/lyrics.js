// Letra de una canción: LRC o texto, desde un .lrc o incrustada en MP3 (USLT) o M4A (©lyr).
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

  function fromId3(b) {
    var version = b[3];
    if (version < 3 || version > 4) return null;
    var size = Math.min(10 + syncsafe(b, 6), b.length), pos = 10;
    if (b[5] & 0x40) pos += version === 4 ? syncsafe(b, 10) : int32(b, 10) + 4;
    while (pos + 10 <= size && b[pos]) {
      var len = version === 4 ? syncsafe(b, pos + 4) : int32(b, pos + 4);
      if (len <= 0 || len > size - pos - 10) return null;
      if (ascii(b, pos, 4) === 'USLT' && len > 4) {
        var start = pos + 10, end = start + len, enc = b[start];
        var name = ['windows-1252', 'utf-16', 'utf-16be', 'utf-8'][enc];
        if (!name) return null;
        var step = enc === 1 || enc === 2 ? 2 : 1, i = start + 4;
        while (i + step <= end && !(b[i] === 0 && (step === 1 || b[i + 1] === 0))) i += step;
        i += step;
        return i < end ? decode(b.subarray(i, end), name) : null;
      }
      pos += 10 + len;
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
    if (ascii(b, 4, 4) === 'ftyp') return fromMp4(b, 0, b.length, 0);
    return null;
  }

  return { parse: parse, indexAt: indexAt, fromAudio: fromAudio };
})();
if (typeof module !== 'undefined') module.exports = Lyrics;

var AUDIO = /\.(mp3|m4a|aac|flac|ogg|wav)$/i, VIDEO = /\.(mp4|mkv|webm|mov|avi)$/i;
var remote = [], remoteList = '', field = 'ip', typed = { ip: '', code: '' };
var all = [], list = [], queue = [], index = -1, tab = 'm', lyrics = null, line = -2, repeat = false;
var $ = function (s) { return document.querySelector(s); };
var player = $('#player');

// ---------- archivos (memoria USB y carpetas de la tele) ----------
function scan() {
  all = [];
  Artists.forget();
  if (tab !== 'c') show('Buscando…');
  if (!window.tizen) return show('Abre esta app en una tele Samsung.');
  tizen.filesystem.listStorages(function (storages) {
    var roots = storages.filter(function (s) { return s.type === 'EXTERNAL' && s.state === 'MOUNTED'; })
      .map(function (s) { return s.label; }).concat(['music', 'videos']);
    var pending = 0;
    function done() { if (--pending === 0) finish(); }
    function walk(dir, depth) {
      pending++;
      dir.listFiles(function (files) {
        var lrc = {};
        files.forEach(function (f) { if (/\.lrc$/i.test(f.name)) lrc[f.name.slice(0, -4).toLowerCase()] = f.toURI(); });
        files.forEach(function (f) {
          if (f.name.charAt(0) === '.') return;
          if (f.isDirectory) { if (depth < 6) walk(f, depth + 1); return; }
          var kind = AUDIO.test(f.name) ? 'm' : VIDEO.test(f.name) ? 'v' : '';
          var title = f.name.replace(/\.[^.]+$/, '');
          if (kind) all.push({ kind: kind, title: title, uri: f.toURI(), lrc: lrc[title.toLowerCase()], file: f });
        });
        done();
      }, done);
    }
    pending++;
    roots.forEach(function (root) {
      pending++;
      tizen.filesystem.resolve(root, function (dir) { walk(dir, 0); done(); }, done, 'r');
    });
    done();
  }, function (e) { show('No pude leer el almacenamiento: ' + e.message); });
}
function finish() {
  all.sort(byLetter);
  if (tab !== 'c') show(); // lo del celular no cambia
  // los demás se leen de fondo, para que el buscador también encuentre por artista
  all.forEach(function (t) { sign(t); });
}
// ---------- artista ----------
function under(t) { return t.artist || (t.artist === '' && t.kind === 'm' ? 'Artista desconocido' : (t.kind === 'v' ? 'Video' : 'Música')); }
// Lo escribe donde se vea la canción en cuanto se termina de leer
function sign(t, urgent) {
  if (t.artist !== undefined || t.kind !== 'm') return;
  Artists.get(t, function (name) {
    t.artist = name;
    if (t.label) t.label.textContent = under(t);
    if (!name) return;
    if (queue[index] && queue[index].uri === t.uri) { queue[index].artist = name; showArtist(); }
  }, urgent);
}
function showArtist() {
  var t = queue[index];
  $('#artist').textContent = $('#by').textContent = t && t.artist || '';
  slideNow();
}

// ---------- nombres largos: se deslizan para poder leerlos enteros ----------
// En la lista, solo el de la canción elegida o la que tiene el mouse encima
function slide(el) {
  if (!el || !el.animate || el.firstElementChild || !el.clientWidth || el.scrollWidth <= el.clientWidth + 1) return;
  var text = el.textContent, box = document.createElement('span'), twin = document.createElement('span');
  box.className = 'slide';
  box.textContent = text;
  twin.textContent = text;
  twin.setAttribute('aria-hidden', 'true');
  box.appendChild(twin);
  el.textContent = '';
  el.appendChild(box);
  // da la vuelta completa y vuelve a empezar sin salto; por pasos, para no cargar a los equipos sin tarjeta gráfica
  var far = twin.offsetLeft - box.offsetLeft, still = 1600, time = far * 14 + still;
  box.animate([
    { transform: 'translateX(0)', offset: 0 },
    { transform: 'translateX(0)', offset: still / time, easing: 'steps(' + Math.round(far / 2) + ')' },
    { transform: 'translateX(' + -far + 'px)', offset: 1 }
  ], { duration: time, iterations: Infinity });
}
function still(el) { if (el && el.firstElementChild) el.textContent = el.firstElementChild.firstChild.data; }
function slideNow() { ['#title', '#artist', '#name', '#by'].forEach(function (s) { still($(s)); slide($(s)); }); }
var sliding = null;
function slideCard(card) {
  if (sliding === card) return;
  if (sliding) [].forEach.call(sliding.querySelectorAll('b, small'), still);
  sliding = card;
  if (card) [].forEach.call(card.querySelectorAll('b, small'), slide);
}
function cardOf(el) {
  while (el && el !== document && el.className !== 'card') el = el.parentNode;
  return el && el !== document ? el : null;
}
document.addEventListener('focusin', function (e) { slideCard(cardOf(e.target)); });
document.addEventListener('mouseover', function (e) { var c = cardOf(e.target); if (c) slideCard(c); });

// ---------- biblioteca ----------
var ABC = '#ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
// La letra bajo la que va un título: «¿Quién?» va en la Q, «Él» en la E y lo que no empieza por letra en #
function letter(title) {
  var s = title.replace(/^[\s¿¡"'«“‘(\[.\-_]+/, '');
  if (s.normalize) s = s.normalize('NFC');
  var c = s.charAt(0).toUpperCase();
  if (c !== 'Ñ') c = plain(c).charAt(0).toUpperCase();
  return c && ABC.indexOf(c) >= 0 ? c : '#';
}
function byLetter(a, b) {
  [a, b].forEach(function (t) { if (!t.letter) t.letter = letter(t.title); });
  return ABC.indexOf(a.letter) - ABC.indexOf(b.letter) || a.title.localeCompare(b.title, 'es', { numeric: true });
}
// Barra de la derecha: solo se pueden elegir las letras que tienen algo
function letterBar(found) {
  var bar = $('#letters');
  bar.textContent = '';
  if (found) ABC.split('').forEach(function (c) {
    var has = found.indexOf(c) >= 0, b = document.createElement(has ? 'button' : 'span');
    b.textContent = c;
    if (has) b.setAttribute('data-letter', c);
    bar.appendChild(b);
  });
}
function jump(c) {
  var h = $('[data-group="' + c + '"]');
  $('#library').scrollTop = h.offsetTop - $('#library').offsetTop;
  h.nextElementSibling.focus({ preventScroll: true });
}
var ICONS = { play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z', note: 'M12 3v10.6a4 4 0 1 0 2 3.4V7h4V3z' };
function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>'; }
// Pone la carátula cuando se termina de leer; mientras, o si no trae, queda el color
function dress(el, t, urgent, then) {
  Covers.get(t, function () { return el.getAttribute('data-uri') === t.uri && document.body.contains(el); }, function (c) {
    if (!c) return;
    el.style.background = 'url("' + c.url + '") center / cover';
    el.textContent = '';
    if (then) then(c);
  }, urgent);
}
// en la lista solo se leen las que están a la vista
var seen = window.IntersectionObserver && new IntersectionObserver(function (entries) {
  entries.forEach(function (e) {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    dress(e.target, e.target.track);
    sign(e.target.track, true);
  });
});
function paint(el, t) {
  el.setAttribute('data-uri', t.uri);
  var hue = 0;
  for (var i = 0; i < t.title.length; i++) hue = (hue * 31 + t.title.charCodeAt(i)) % 360;
  el.style.background = 'linear-gradient(140deg,hsl(' + hue + ',65%,52%),hsl(' + (hue + 60) % 360 + ',55%,24%))';
  el.innerHTML = icon(t.kind === 'v' ? 'play' : 'note');
  return hue;
}
function show(message) {
  var box = $('#library');
  box.textContent = '';
  if (seen) seen.disconnect();
  box.className = tab === 's' ? 'searching' : ''; // el CSS muestra el cuadro de búsqueda
  if (tab === 'c') connected(box);
  list = tab === 's' ? find($('#query').value) : tab === 'c' ? remote : tab !== 'p' ? all.filter(function (t) { return t.kind === tab; })
    : saved().map(function (uri) { return all.filter(function (t) { return t.uri === uri; })[0]; }).filter(Boolean);
  var groups = [], grouped = tab === 'm' || tab === 'v' || tab === 'c';
  if (message || !list.length) {
    var p = document.createElement('p');
    p.textContent = message || (tab === 's' ? ($('#query').value.trim() ? 'No encontré «' + $('#query').value.trim() + '».' : 'Escribe para buscar en tu música y tus videos.') : tab === 'c' ? 'No hay canciones. En el celular, deja de compartir, marca las carpetas y comparte otra vez.' : tab === 'p' ? 'Tu playlist está vacía. Pon una canción y toca el botón de añadir.' : 'No hay ' + (tab === 'm' ? 'música' : 'videos') + '. Conecta una memoria USB y elige «Actualizar».');
    box.appendChild(p);
  } else list.forEach(function (t, i) {
    var c = grouped && (t.letter || letter(t.title));
    if (c && groups.indexOf(c) < 0) {
      groups.push(c);
      var h = document.createElement('h2');
      h.setAttribute('data-group', c);
      h.textContent = c;
      box.appendChild(h);
    }
    var b = document.createElement('button');
    b.className = 'card';
    b.setAttribute('data-play', i);
    b.innerHTML = '<div class="art"></div><b></b><small></small>';
    paint(b.children[0], t);
    b.children[0].track = t;
    b.children[1].textContent = t.title;
    b.children[2].textContent = under(t);
    t.label = b.children[2];
    box.appendChild(b);
    if (t.remote && window.extractButton) extractButton(b, t);
    if (seen) seen.observe(b.children[0]); else dress(b.children[0], t);
  });
  letterBar(groups.length ? groups : null);
  [].forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
    b.className = b.getAttribute('data-tab') === tab ? 'on' : '';
  });
  $('[data-do="phone"]').className = tab === 'c' ? 'on' : '';
}
// ---------- buscador ----------
// Sin mayúsculas ni acentos: «cancion» encuentra «Canción»
function plain(s) {
  s = String(s || '').toLowerCase();
  return s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s;
}
// Busca en lo de aquí y en lo del celular; tienen que estar todas las palabras
function find(text) {
  var words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  var first = [], rest = [];
  all.concat(remote).forEach(function (t) {
    var title = plain(t.title), where = title + ' ' + plain(t.artist);
    if (!words.every(function (w) { return where.indexOf(w) >= 0; })) return;
    (title.indexOf(words[0]) === 0 ? first : rest).push(t);
  });
  return first.concat(rest).slice(0, 100); // más no caben en pantalla y harían lenta la tele
}
function firstResult() {
  var card = $('#library .card');
  if (card) card.focus();
}
$('#query').addEventListener('input', function () { $('#library').scrollTop = 0; show(); });
$('#query').addEventListener('keydown', function (e) {
  var k = e.keyCode;
  if (k === 13 || k === 65376) { e.preventDefault(); this.blur(); firstResult(); } // OK o «Listo» del teclado de la tele
  else if (k === 65385) this.blur();
  else if (k === 27 || k === 10009) $('[data-tab="s"]').focus();
  else if (k === 38 || k === 40) return; // arriba y abajo salen del cuadro
  e.stopPropagation(); // lo demás es texto, no órdenes para el reproductor
});
function focusTab() {
  if (document.activeElement === $('#query')) return; // no quitarle el teclado a quien escribe
  // al volver de un resultado, sigue en ese resultado
  var at = tab === 's' ? list.indexOf(queue[index]) : -1;
  if (at >= 0) return $('[data-play="' + at + '"]').focus();
  $(tab === 'c' ? '[data-do="phone"]' : '[data-tab="' + tab + '"]').focus();
}

// ---------- música del celular ----------
// Tiene su propia lista (tab 'c'): no se mezcla con la música de aquí
function connected(box) {
  var row = document.createElement('div'), text = document.createElement('span'), bye = document.createElement('button');
  row.className = 'cel';
  text.textContent = 'Conectado a ' + typed.ip + ' · ' + remote.length + (remote.length === 1 ? ' canción' : ' canciones');
  bye.textContent = 'Desconectar';
  bye.setAttribute('data-do', 'bye');
  row.appendChild(text);
  if (window.extractAll) extractAll(row);
  row.appendChild(bye);
  box.appendChild(row);
}
function phone(yes) {
  $('#phone').hidden = !yes;
  $('#settings').hidden = true;
  $('#library').hidden = yes;
  $('#status').textContent = '';
  if (yes) { pick('ip'); $('[data-key="1"]').focus(); }
  else focusTab();
}
function pick(name) {
  field = name;
  ['ip', 'code'].forEach(function (n) {
    $('#' + n).textContent = typed[n];
    $('[data-field="' + n + '"]').className = n === field ? 'on' : '';
  });
}
function type(key) {
  if (key === 'Borrar') typed[field] = typed[field].slice(0, -1);
  else if (typed[field].length < (field === 'ip' ? 15 : 6)) typed[field] += key;
  pick(field);
}
function connect() {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(typed.ip) || !/^\d{6}$/.test(typed.code)) {
    $('#status').textContent = 'Revisa la dirección y el código de 6 números.';
    return;
  }
  var base = 'http://' + typed.ip + ':8765/' + typed.code + '/';
  $('#status').textContent = 'Conectando…';
  get(base + 'list.json', 'text', function (body) {
    remoteList = base + 'list.json';
    remote = JSON.parse(body).map(function (s, i) {
      return { kind: 'm', remote: true, title: s.title, artist: Artists.clean(s.artist), name: s.file, uri: base + 'audio/' + i, lrc: base + 'lrc/' + i };
    }).sort(byLetter);
    try { localStorage.ip = typed.ip; } catch (e) { /* sin almacenamiento: se escribe otra vez */ }
    misses = 0;
    tab = 'c';
    show();
    phone(false);
  }, function () { $('#status').textContent = 'No pude conectar. ¿Mismo Wi-Fi y código correcto?'; });
}
function forget(why) {
  var here = tab === 'c' && $('#now').hidden && !$('#library').hidden;
  if (index >= 0 && queue[index].remote) {
    player.pause();
    player.removeAttribute('src');
    player.load();
    open(false);
    $('#bar').hidden = true;
    index = -1;
    queue = [];
    lyrics = null;
    $('#words').textContent = $('#title').textContent = $('#name').textContent = $('#artist').textContent = $('#by').textContent = '';
    showWords();
  }
  // que ninguna canción del celular quede en la cola
  var current = queue[index];
  queue = queue.filter(function (t) { return !t.remote; });
  index = queue.indexOf(current);
  remote = [];
  remoteList = '';
  if (tab === 'c') tab = 'm';
  show();
  if (!$('#now').hidden) return; // sigue sonando algo de aquí
  if (here) phone(true); else if (!$('#library').hidden) focusTab();
  $('#status').textContent = why || '';
}
var misses = 0;
setInterval(function () {
  if (!remoteList) return;
  var x = new XMLHttpRequest();
  x.open('GET', remoteList);
  x.timeout = 4000;
  var asked = remoteList, lost = 'Se cortó la conexión con el celular.';
  x.onload = function () { misses = 0; if (x.status !== 200 && remoteList === asked) forget(lost); };
  // un tropiezo del Wi-Fi no borra la lista: hacen falta tres seguidos
  x.onerror = x.ontimeout = function () { if (remoteList === asked && ++misses >= 3) forget(lost); };
  x.send();
}, 5000);
['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'Borrar', 'Conectar'].forEach(function (k) {
  var b = document.createElement('button');
  b.textContent = k;
  b.setAttribute('data-key', k);
  $('#keys').appendChild(b);
});
try { typed.ip = localStorage.ip || ''; } catch (e) { /* igual */ }

// ---------- letra: ver u ocultar ----------
function wantsWords() { return localStorage.words !== 'no'; }
// El botón solo sale si la canción tiene letra; la elección se recuerda.
function showWords() {
  var has = $('#words').children.length > 0, on = wantsWords();
  $('#showwords').hidden = !has;
  $('#showwords').className = on ? 'on' : '';
  $('#words').className = has && on ? '' : 'off'; // el CSS desliza la carátula y desvanece la letra
  line = -2;
}

// ---------- configuración: sincronizar la letra ----------
// En milisegundos; positivo = la letra sale antes.
var offset = 0;
try { offset = parseInt(localStorage.offset, 10) || 0; } catch (e) { /* sin almacenamiento */ }
function setOffset(ms) {
  offset = Math.max(-30000, Math.min(30000, ms));
  try { localStorage.offset = offset; } catch (e) { /* sin espacio */ }
  showOffset();
  if (lyrics) draw(Lyrics.indexAt(lyrics, player.currentTime * 1000 + offset));
}
function showOffset() {
  $('#offset').textContent = offset ? (offset > 0 ? 'Adelantada ' : 'Atrasada ')
    + String(Math.abs(offset) / 1000).replace('.', ',') + ' s' : 'Sin ajuste';
}
// la línea que va sonando, para ajustar de oído
function showLine() {
  var on = $('#words .on');
  $('#syncline').textContent = lyrics && lyrics.synced ? (on ? on.textContent : '')
    : lyrics ? 'La letra de esta canción no trae los tiempos, así que no puede seguir la música.'
    : 'Pon una canción con letra y vuelve aquí: verás la línea que va sonando.';
}
function settings(yes) {
  if (yes) phone(false);
  $('#settings').hidden = !yes;
  $('#library').hidden = yes;
  showOffset();
  showLine();
  $(yes ? '[data-do="sooner"]' : '[data-do="settings"]').focus();
}

// ---------- ecualizador ----------
var eqFrom;
function equalizer(yes) {
  if (yes) eqFrom = document.activeElement;
  $('#equalizer').hidden = !yes;
  wake();
  if (!yes) { if (eqFrom && document.body.contains(eqFrom)) eqFrom.focus(); return; }
  showEq();
  $('#eqpower').focus();
}
function showEq() {
  var on = Eq.on(), gains = Eq.gains();
  [].forEach.call(document.querySelectorAll('[data-preset]'), function (b, i) {
    b.className = on && Eq.PRESETS[i][1].join() === gains.join() ? 'on' : '';
  });
  [].forEach.call(document.querySelectorAll('.band'), function (b, i) {
    var g = gains[i], bar = b.querySelector('i');
    bar.style.height = Math.abs(g) / 12 * 50 + '%';
    bar.style.bottom = g < 0 ? 50 + g / 12 * 50 + '%' : '50%';
    b.querySelector('b').textContent = (g > 0 ? '+' : '') + g + ' dB';
  });
  $('#bands').className = on ? '' : 'dim';
  $('#eqpower').textContent = on ? 'Apagar' : 'Encender';
  $('#eqpower').className = on ? 'on' : '';
  $('#eqwide').textContent = 'Sonido 3D: ' + (Eq.wide() ? 'sí' : 'no');
  $('#eqwide').className = Eq.wide() ? 'on' : '';
  $('#eqbutton').className = on || Eq.wide() ? 'on' : '';
  $('#eqnote').textContent = localStorage.eqFailed ? 'Este equipo se quedó sin sonido al usarlo, así que se apagó.' : 'Vale para toda la música y los videos.';
}
function changeEq(on, gains) {
  try { localStorage.removeItem('eqFailed'); } catch (e) { /* igual */ }
  Eq.set(player, on, gains);
  showEq();
}
Eq.PRESETS.forEach(function (p, i) {
  var b = document.createElement('button');
  b.textContent = p[0];
  b.setAttribute('data-preset', i);
  $('#presets').appendChild(b);
});
Eq.BANDS.forEach(function (band, i) {
  var d = document.createElement('div');
  d.className = 'band';
  d.innerHTML = '<button data-band="' + i + '" data-step="2" aria-label="Subir ' + band[0] + '">+</button><div class="level"><i></i></div>'
    + '<button data-band="' + i + '" data-step="-2" aria-label="Bajar ' + band[0] + '">−</button><b></b><small>' + band[0] + '</small>';
  $('#bands').appendChild(d);
});
$('#equalizer').addEventListener('click', function (e) { if (e.target === this) equalizer(false); });
setInterval(function () { Eq.watch(player); }, 1000);
showEq();

// ---------- playlist ----------
var LIST_ADD = 'M3 6h12v2H3zM3 11h12v2H3zM3 16h8v2H3zM17 13h2v3h3v2h-3v3h-2v-3h-3v-2h3z', LIST_DONE = 'M3 6h12v2H3zM3 11h12v2H3zM3 16h8v2H3zM13 17l2-2 2 2 4-4 2 2-6 6z';
function saved() {
  try { return JSON.parse(localStorage.playlist || '[]'); } catch (e) { return []; }
}
function markFav() {
  var t = queue[index];
  $('#fav').hidden = !t || t.kind !== 'm' || !!t.remote;
  var inside = !!t && saved().indexOf(t.uri) >= 0;
  $('#fav').className = inside ? 'on' : '';
  $('#fav').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (inside ? LIST_DONE : LIST_ADD) + '"/></svg>';
}
function toggleFav() {
  var t = queue[index], songs = saved();
  if (!t) return;
  var at = songs.indexOf(t.uri);
  if (at < 0) songs.push(t.uri); else songs.splice(at, 1);
  try { localStorage.playlist = JSON.stringify(songs); } catch (e) { /* sin espacio */ }
  markFav();
  if (tab === 'p') show();
}

// ---------- reproducción ----------
function play(i) {
  index = (i + queue.length) % queue.length;
  var t = queue[index];
  player.src = t.uri;
  start();
  $('#bar').hidden = false;
  $('#name').textContent = $('#title').textContent = t.title;
  $('#artist').textContent = $('#by').textContent = t.artist || '';
  sign(t, true);
  $('#waves').style.color = 'hsl(' + paint($('#art'), t) + ',65%,55%)';
  markFav();
  $('#backdrop').style.background = $('#art').style.background;
  dress($('#art'), t, true, function (c) {
    $('#backdrop').style.background = $('#art').style.background;
    $('#waves').style.color = c.color;
  });
  document.body.className = t.kind === 'v' ? 'video' : '';
  var song = $('.song');
  song.className = 'song';
  song.offsetWidth; // obliga a empezar la animación de nuevo
  song.className = 'song enter';
  if (t.kind === 'm') loadLyrics(t);
  open(true);
}
function open(yes) {
  $('#now').hidden = !yes;
  $('#library').hidden = yes;
  $('header').hidden = yes;
  $('#phone').hidden = true;
  $('#settings').hidden = true;
  if (!yes && queue[index].kind === 'v') { player.pause(); document.body.className = ''; }
  if (yes && queue[index].kind === 'v') document.body.className = 'video';
  wake();
  if (yes) $('#toggle').focus(); else focusTab();
  if (yes) draw(line);
  slideNow(); // ya se ve: se puede medir
}
function start() {
  Eq.apply(player);
  var p = player.play();
  if (p) p.catch(function () { /* el fallo se muestra en player.onerror */ });
}
function toggle() { if (player.paused) start(); else player.pause(); }
function seek(s) { player.currentTime = Math.max(0, player.currentTime + s); }

// ---------- letra ----------
function get(uri, type, ok, fail) {
  var x = new XMLHttpRequest();
  x.open('GET', uri);
  x.responseType = type;
  x.onload = function () { if (x.status >= 400) fail(); else ok(x.response); };
  x.onerror = fail;
  x.send();
}
function loadLyrics(t) {
  lyrics = null;
  line = -2;
  $('#words').textContent = '';
  function use(raw) {
    if (queue[index] !== t) return;
    if (!raw || !raw.trim()) { showWords(); return showLine(); }
    lyrics = Lyrics.parse(raw);
    $('#words').textContent = '';
    lyrics.lines.forEach(function (l) {
      var d = document.createElement('div');
      d.textContent = l.text || ' ';
      $('#words').appendChild(d);
    });
    showWords();
    draw(Lyrics.indexAt(lyrics, player.currentTime * 1000 + offset));
  }
  function embedded() { get(t.uri, 'arraybuffer', function (b) { use(b && Lyrics.fromAudio(b)); }, function () { use(null); }); }
  if (t.lrc) get(t.lrc, 'text', function (raw) { if (raw) use(raw); else embedded(); }, embedded);
  else embedded();
}
function draw(i) {
  line = i;
  if (!lyrics) return showLine();
  var rows = $('#words').children;
  for (var n = 0; n < rows.length; n++) rows[n].className = n === i ? 'on' : '';
  showLine();
  if (rows[i]) $('#words').scrollTop = rows[i].offsetTop - $('#words').clientHeight / 3;
}

function clock(s) { s = Math.floor(s || 0); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
player.ontimeupdate = function () {
  $('#time').textContent = clock(player.currentTime) + ' / ' + clock(player.duration);
  $('#progress').style.width = (player.duration ? player.currentTime / player.duration * 100 : 0) + '%';
  if (lyrics) { var i = Lyrics.indexAt(lyrics, player.currentTime * 1000 + offset); if (i !== line) draw(i); }
};
player.onplay = player.onpause = function () { waves(!player.paused); $('#toggle').innerHTML = icon(player.paused ? 'play' : 'pause'); };
player.onended = function () { if (repeat) { player.currentTime = 0; start(); } else play(index + 1); };
player.onerror = function () { if (queue[index]) $('#name').textContent = 'No se pudo reproducir: ' + queue[index].title; };

// ---------- ondas: barras que se mueven mientras suena ----------
// Al pausar siguen moviéndose mientras bajan; ya abajo, se detienen.
// Se dibujan en pequeño y pocas veces por segundo: en equipos sin tarjeta gráfica, animarlas por completo trababa la música.
var settle, moving, moment = 0, wave = document.createElement('canvas');
wave.width = 480;
wave.height = 125;
$('#waves').appendChild(wave);
function drawWaves() {
  if ($('#now').hidden) return;
  var c = wave.getContext('2d');
  moment += 1 / 15;
  c.clearRect(0, 0, 480, 125);
  c.fillStyle = getComputedStyle(wave).color;
  for (var i = 0; i < 64; i++) {
    var speed = Math.PI / (0.35 + (i * 7 % 11) / 20), h = 10 + 115 * (0.5 - 0.5 * Math.cos(moment * speed + i * 5 % 13));
    c.fillRect(i * 7.5 + 2, (125 - h) / 2, 3.5, h);
  }
}
function waves(on) {
  clearTimeout(settle);
  $('#waves').className = on ? 'on' : '';
  if (on && !moving) moving = setInterval(drawWaves, 1000 / 15);
  if (!on) settle = setTimeout(function () { clearInterval(moving); moving = 0; }, 1000);
}
drawWaves();

// ---------- la barra se esconde sola ----------
// Tras 5 segundos sin tocar nada baja y solo queda a la vista el progreso.
var idle;
function wake() {
  document.documentElement.className = '';
  clearTimeout(idle);
  idle = setTimeout(function () { if (!$('#now').hidden && $('#equalizer').hidden) document.documentElement.className = 'quiet'; }, 5000);
}
// escondida, la primera flecha u OK solo la trae de vuelta
document.addEventListener('keydown', function (e) {
  var hidden = document.documentElement.className === 'quiet';
  wake();
  if (hidden && (e.keyCode === 13 || e.keyCode >= 37 && e.keyCode <= 40)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
['mousemove', 'mousedown', 'touchstart'].forEach(function (n) { document.addEventListener(n, wake, true); });

// ---------- control remoto ----------
document.addEventListener('click', function (e) {
  var b = e.target;
  while (b && b.tagName !== 'BUTTON') b = b.parentNode;
  if (!b) return;
  var d = b.getAttribute('data-do'), t = b.getAttribute('data-tab'), p = b.getAttribute('data-play');
  var f = b.getAttribute('data-field'), k = b.getAttribute('data-key');
  if (d === 'eq') equalizer(true);
  else if (b.hasAttribute('data-preset')) changeEq(true, Eq.PRESETS[b.getAttribute('data-preset')][1].slice());
  else if (b.hasAttribute('data-band')) {
    var g = Eq.gains().slice();
    g[b.getAttribute('data-band')] += +b.getAttribute('data-step');
    changeEq(true, g);
  }
  else if (b.getAttribute('data-eq') === 'power') changeEq(!Eq.on(), Eq.gains());
  else if (b.getAttribute('data-eq') === 'wide') {
    try { localStorage.removeItem('eqFailed'); } catch (err) { /* igual */ }
    Eq.setWide(player, !Eq.wide());
    showEq();
  }
  else if (b.getAttribute('data-eq') === 'close') equalizer(false);
  else if (t) {
    tab = t;
    phone(false);
    show();
    if (t === 's') { $('#query').focus(); $('#query').select(); }
  }
  else if (b.hasAttribute('data-letter')) jump(b.getAttribute('data-letter'));
  else if (d === 'clear') { $('#query').value = ''; show(); $('#query').focus(); }
  else if (d === 'phone') {
    if (remoteList) { tab = 'c'; phone(false); show(); } else phone(true);
  }
  else if (d === 'bye') forget('Desconectado.');
  else if (d === 'settings') settings(true);
  else if (d === 'sooner') setOffset(offset + 250);
  else if (d === 'later') setOffset(offset - 250);
  else if (d === 'zero') setOffset(0);
  else if (f) pick(f);
  else if (k === 'Conectar') connect();
  else if (k) type(k);
  else if (p !== null) { queue = list.slice(); play(+p); }
  else if (d === 'scan') scan();
  else if (d === 'toggle') toggle();
  else if (d === 'prev') play(index - 1);
  else if (d === 'next') play(index + 1);
  else if (d === 'open') open(true);
  else if (d === 'random') { // cualquier otra canción de la lista que suena
    if (queue.length > 1) play(index + 1 + Math.floor(Math.random() * (queue.length - 1)));
  }
  else if (d === 'fav') toggleFav();
  else if (d === 'words') {
    try { localStorage.words = wantsWords() ? 'no' : 'si'; } catch (e) { /* sin espacio */ }
    showWords();
  }
  else if (d === 'back') seek(-15);
  else if (d === 'forward') seek(15);
  else if (d === 'repeat') { repeat = !repeat; b.className = repeat ? 'on' : ''; }
  else if (d === 'bar' && e.detail && player.duration) { // clic con el puntero
    var r = b.getBoundingClientRect();
    player.currentTime = (e.clientX - r.left) / r.width * player.duration;
  }
});
function visible() {
  // con el ecualizador abierto, las flechas no salen de él
  return [].filter.call(document.querySelectorAll($('#equalizer').hidden ? 'button, #query' : '#equalizer button'), function (b) { return b.getClientRects().length; });
}
function below(b) { return $('#bar').contains(b); }
function move(dx, dy) {
  var from = document.activeElement, buttons = visible(), best = null, score = Infinity;
  if (buttons.indexOf(from) < 0) { if (buttons[0]) buttons[0].focus(); return; }
  var a = from.getBoundingClientRect();
  buttons.forEach(function (b) {
    if (b === from) return;
    var r = b.getBoundingClientRect();
    var x = r.left + r.width / 2 - a.left - a.width / 2, y = r.top + r.height / 2 - a.top - a.height / 2;
    var ahead = x * dx + y * dy, side = Math.abs(x * dy) + Math.abs(y * dx);
    if (b.id === 'query' && dy) side = 0; // es ancho: se llega desde cualquier columna
    var points = ahead + side * 3;
    // entre el menú y la barra se pasa primero por las canciones, aunque queden a un lado
    if (dy > 0 && from.className !== 'card' && !below(from) && below(b)) points += 9999;
    if (dy < 0 && below(from) && !below(b) && b.className !== 'card') points += 9999;
    if (ahead > 1 && points < score) { score = points; best = b; }
  });
  if (best) { best.focus(); if (best.className === 'card') best.scrollIntoView(false); }
}
var KEYS = { 37: [-1, 0], 38: [0, -1], 39: [1, 0], 40: [0, 1] };
document.addEventListener('keydown', function (e) {
  var k = e.keyCode, playing = index >= 0;
  if (!$('#phone').hidden && k >= 48 && k <= 57) type(String(k - 48));
  else if ((k === 37 || k === 39) && document.activeElement.getAttribute('data-do') === 'bar') { e.preventDefault(); seek(k === 37 ? -15 : 15); }
  else if (KEYS[k]) { e.preventDefault(); move(KEYS[k][0], KEYS[k][1]); }
  else if (k === 10009 || k === 27) { // Atrás
    if (!$('#equalizer').hidden) equalizer(false);
    else if (!$('#now').hidden) open(false);
    else if (!$('#phone').hidden) phone(false);
    else if (!$('#settings').hidden) settings(false);
    else if (window.tizen) tizen.application.getCurrentApplication().exit();
  }
  else if (playing && (k === 10252 || k === 415 && player.paused || k === 19 && !player.paused)) toggle();
  else if (playing && k === 413) { player.pause(); player.currentTime = 0; }
  else if (playing && k === 10233) play(index + 1);
  else if (playing && k === 10232) play(index - 1);
  else if (playing && k === 417) seek(15);
  else if (playing && k === 412) seek(-15);
});
if (window.tizen) ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind',
  'MediaTrackNext', 'MediaTrackPrevious'].forEach(function (name) {
    try { tizen.tvinputdevice.registerKey(name); } catch (e) { /* ese control no tiene la tecla */ }
  });
show();
scan();
$('[data-tab="m"]').focus();

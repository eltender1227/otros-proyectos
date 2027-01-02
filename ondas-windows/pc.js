// Adapta la interfaz de Sonara TV a la computadora. Se carga antes de app.js.

// La interfaz mide 1920x1080 y se ajusta a la ventana
function fit() {
  var k = Math.min(innerWidth / 1920, innerHeight / 1080);
  document.body.style.transform = 'translate(' + (innerWidth - 1920 * k) / 2 + 'px,' + (innerHeight - 1080 * k) / 2 + 'px) scale(' + k + ')';
}
fit();
addEventListener('resize', fit);

// app.js lee los archivos como en la tele; aquí los entrega la computadora
window.tizen = {
  filesystem: {
    listStorages: function (ok) { ok([]); },
    resolve: function (root, ok, fail) {
      if (root !== 'music') return setTimeout(fail); // las carpetas llegan todas juntas
      sonara.scan().then(function (folders) {
        ok({ listFiles: function (done) {
          done(folders.map(function (files) {
            return { name: 'carpeta', isDirectory: true, listFiles: function (list) {
              list(files.map(function (f) { return { name: f.name, toURI: function () { return f.url; }, part: function (from, count, ok) {
                sonara.read(f.url, from, count).then(ok, function () { ok(null); });
              } }; }));
            } };
          }));
        } });
      }, fail);
    }
  },
  tvinputdevice: { registerKey: function () {} },
  application: { getCurrentApplication: function () { return { exit: function () {} }; } }
};

// ---------- ventana: minimizar, salir de pantalla completa y cerrar (Sonara OS no los usa) ----------
if (!window.sonaraOS) {
  var full = true;
  var drawWindow = function () {
    [['minimize', 'Minimizar', 'M5 11h14v2H5z'],
      full ? ['full', 'Ver en ventana (F11)', 'M4 8h4V4h2v6H4zM14 4h2v4h4v2h-6zM4 14h6v6H8v-4H4zM14 14h6v2h-4v4h-2z']
        : ['full', 'Pantalla completa (F11)', 'M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z'],
      ['close', 'Cerrar Sonara', 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z']
    ].forEach(function (x) {
      var b = document.querySelector('[data-window="' + x[0] + '"]');
      if (!b) {
        b = document.createElement('button');
        b.setAttribute('data-window', x[0]);
        b.onclick = function () { sonara.window(x[0]); };
        document.querySelector('header').appendChild(b);
      }
      b.title = x[1];
      b.setAttribute('aria-label', x[1]);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + x[2] + '"/></svg>';
    });
  };
  document.querySelector('header').className = 'pc';
  drawWindow();
  sonara.onFull(function (yes) { full = yes; drawWindow(); });
}

// ---------- carpetas ----------
function listFolders() {
  sonara.folders().then(function (dirs) {
    var box = document.querySelector('#folders');
    box.textContent = '';
    dirs.forEach(function (dir) {
      var row = document.createElement('div'), name = document.createElement('span'), out = document.createElement('button');
      name.textContent = dir;
      out.textContent = 'Quitar de la lista';
      out.onclick = function () { sonara.remove(dir).then(function () { listFolders(); scan(); settings(true); }); };
      row.appendChild(name);
      row.appendChild(out);
      box.appendChild(row);
    });
  });
}
[].forEach.call(document.querySelectorAll('[data-pc="add"]'), function (b) {
  b.addEventListener('click', function () {
    sonara.add().then(function (yes) { if (yes) { listFolders(); scan(); } });
  });
});
listFolders();

// ---------- extraer: copiar canciones del celular a la computadora ----------
var pending = [], working = false, count = null, note = '';
function say(text) {
  note = text;
  var el = document.querySelector('#extracted');
  if (el) el.textContent = text;
  var all = document.querySelector('[data-pc="all"]');
  if (all) all.textContent = working ? 'Detener' : 'Extraer todas';
}
function mark(t) {
  if (!t.button) return;
  t.button.textContent = t.state === 'bien' ? 'Ya en la compu' : t.state === 'mal' ? 'Reintentar' : t.state ? 'Extrayendo…' : 'Extraer';
  t.button.disabled = t.state === 'bien';
}
function extractSongs(songs) {
  songs.forEach(function (t) {
    if (t.state === 'bien' || t.state === 'espera') return;
    t.state = 'espera';
    mark(t);
    pending.push(t);
  });
  if (!working && pending.length) { working = true; count = { nueva: 0, ya: 0, error: 0 }; step(); }
}
function step() {
  // al desconectarse, lo que falta ya no se puede traer
  if (!remoteList) pending = [];
  var t = pending.shift();
  if (!t) {
    working = false;
    say(count.nueva + (count.nueva === 1 ? ' extraída' : ' extraídas') + ' en Música › Sonara'
      + (count.ya ? ' · ' + count.ya + ' ya estaban' : '') + (count.error ? ' · ' + count.error + ' fallaron' : ''));
    if (count.nueva) scan();
    return;
  }
  say('Extrayendo «' + t.title + '»' + (pending.length ? ' · faltan ' + pending.length : ''));
  sonara.extract({ uri: t.uri, name: t.name, title: t.title }).then(function (result) {
    count[result]++;
    t.state = result === 'error' ? 'mal' : 'bien';
    mark(t);
    step();
  });
}
function extractButton(card, t) { // lo llama app.js por cada canción del celular
  var slot = document.createElement('div'), b = document.createElement('button');
  slot.className = 'slot';
  card.parentNode.replaceChild(slot, card);
  slot.appendChild(card);
  slot.appendChild(b);
  b.className = 'get';
  b.onclick = function () { extractSongs([t]); };
  t.button = b;
  mark(t);
}
function extractAll(row) {
  var all = document.createElement('button'), folder = document.createElement('button'), text = document.createElement('span');
  all.setAttribute('data-pc', 'all');
  all.onclick = function () {
    if (!working) return extractSongs(remote);
    pending.forEach(function (t) { t.state = ''; mark(t); });
    pending = [];
  };
  folder.setAttribute('data-pc', 'open');
  folder.textContent = 'Abrir carpeta';
  folder.onclick = function () { sonara.openExtracted(); };
  text.id = 'extracted';
  row.appendChild(all);
  row.appendChild(folder);
  setTimeout(function () { row.appendChild(text); say(note); });
}

// ---------- teclado y teclas multimedia ----------
document.addEventListener('keydown', function (e) {
  if (e.ctrlKey && e.keyCode === 70 && document.querySelector('#now').hidden) { // Ctrl+F: buscar
    e.preventDefault();
    return document.querySelector('[data-tab="s"]').click();
  }
  if (e.keyCode !== 32 || index < 0 || e.target.id === 'query') return;
  e.preventDefault(); // espacio: pausa, sin pulsar el botón enfocado
  if (!e.repeat) toggle();
}, true);
document.addEventListener('keyup', function (e) { if (e.keyCode === 32 && e.target.id !== 'query') e.preventDefault(); }, true);
if (navigator.mediaSession) {
  navigator.mediaSession.setActionHandler('nexttrack', function () { if (index >= 0) play(index + 1); });
  navigator.mediaSession.setActionHandler('previoustrack', function () { if (index >= 0) play(index - 1); });
  document.querySelector('#player').addEventListener('playing', function () {
    navigator.mediaSession.metadata = new MediaMetadata({ title: queue[index].title, artist: queue[index].artist || 'Sonara' });
  });
}

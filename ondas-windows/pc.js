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

// ---------- teclado y teclas multimedia ----------
document.addEventListener('keydown', function (e) {
  if (e.keyCode !== 32 || index < 0) return;
  e.preventDefault(); // espacio: pausa, sin pulsar el botón enfocado
  if (!e.repeat) toggle();
}, true);
document.addEventListener('keyup', function (e) { if (e.keyCode === 32) e.preventDefault(); }, true);
if (navigator.mediaSession) {
  navigator.mediaSession.setActionHandler('nexttrack', function () { if (index >= 0) play(index + 1); });
  navigator.mediaSession.setActionHandler('previoustrack', function () { if (index >= 0) play(index - 1); });
  document.querySelector('#player').addEventListener('playing', function () {
    navigator.mediaSession.metadata = new MediaMetadata({ title: queue[index].title, artist: queue[index].artist || 'Sonara' });
  });
}

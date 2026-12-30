// Bienvenida, Wi-Fi, apagado, volumen y la etiqueta. Se carga después de app.js.
(function () {
  var LOGO = document.querySelector('.logo svg').outerHTML;
  var setup = document.querySelector('#setup'), body = document.body;
  var PRACTICE = 'Sonara de práctica';
  var step = '', chosen = null, key = '', shown = false, upper = false, symbols = false, busy = false, first = false, timer;

  function el(tag, text, cls) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function button(text, act, cls) { var b = el('button', text, cls); b.onclick = act; return b; }
  function page(name, title, about) {
    clearTimeout(timer);
    step = name;
    setup.textContent = '';
    setup.className = name;
    body.setAttribute('data-setup', name);
    if (title) setup.appendChild(el('h1', title));
    if (about) setup.appendChild(el('p', about));
  }
  function close() {
    clearTimeout(timer);
    step = '';
    body.removeAttribute('data-setup');
    if (first) { first = false; sonaraOS.done(); }
    document.querySelector('[data-tab="m"]').click();
    document.querySelector('[data-tab="m"]').focus();
  }

  // ---------- 1. hola ----------
  function hello() {
    page('hola');
    var mark = el('div', '', 'marca');
    mark.innerHTML = LOGO;
    setup.appendChild(mark);
    setup.appendChild(el('h1', 'Sonara'));
    setup.appendChild(el('p', first ? 'Hola. Vamos a dejar todo listo.' : ''));
    timer = setTimeout(first ? wifi : close, first ? 4200 : 2200);
  }

  // ---------- 2. elegir el Wi-Fi ----------
  function wifi() {
    page('wifi', 'Conéctate a internet', 'Elige tu Wi-Fi.');
    var list = el('div', 'Buscando redes…', 'redes'), state = el('p', '', 'estado');
    setup.appendChild(list);
    setup.appendChild(state);
    var again = button('Buscar otra vez', function () { look(true); });
    var skip = button(first ? 'Seguir sin Wi-Fi' : 'Volver', first ? ready : close);
    setup.appendChild(again);
    setup.appendChild(skip);
    skip.focus();
    var tries = 0;
    function look(force) {
      clearTimeout(timer);
      if (force) list.textContent = 'Buscando redes…';
      Promise.all([sonaraOS.wifi(force), sonaraOS.net()]).then(function (r) {
        if (step !== 'wifi' || !list.isConnected) return;
        var nets = r[0], net = r[1];
        state.textContent = net.cable ? 'Ya tienes internet por cable. El Wi-Fi es opcional.' : '';
        if (!nets.length) {
          // recién encendida, la antena tarda unos segundos
          if (++tries < 8) { timer = setTimeout(look, 2000); return; }
          list.textContent = net.wifi ? 'No encontré redes cerca.' : 'Este equipo no tiene Wi-Fi, o Sonara todavía no lo reconoce.';
          return;
        }
        list.textContent = '';
        nets.slice(0, 12).forEach(function (n) {
          var b = button('', function () { pick(n); }, 'red');
          b.appendChild(el('b', n.name));
          b.appendChild(el('small', n.on ? 'Conectado' : n.work ? 'De empresa: no compatible' : (n.locked ? 'Con clave' : 'Abierta')
            + (n.signal > 65 ? ' · señal buena' : n.signal > 35 ? ' · señal regular' : ' · señal débil')));
          b.disabled = n.work;
          list.appendChild(b);
        });
        if (document.activeElement === skip || document.activeElement === body) (list.querySelector('.red:enabled') || skip).focus();
      });
    }
    look(false);
  }
  function pick(n) {
    chosen = n;
    key = '';
    shown = upper = symbols = false;
    if (n.on) return ready();
    if (n.locked) ask(); else connect();
  }

  // ---------- 3. la clave ----------
  function ask(message) {
    page('clave', 'Clave de «' + chosen.name + '»', chosen.name === PRACTICE
      ? 'Es una red de mentira para probar. Su clave es: sonara123' : 'Escríbela con el teclado o con las flechas y OK.');
    var row = el('div', '', 'campo'), field = el('b'), eye = button('', function () { shown = !shown; paintKey(); });
    field.id = 'clave';
    eye.id = 'ojo';
    row.appendChild(field);
    row.appendChild(eye);
    setup.appendChild(row);
    var keys = el('div');
    keys.id = 'teclas';
    setup.appendChild(keys);
    setup.appendChild(button('Volver', wifi));
    var go = button('Conectar', connect, 'ir');
    setup.appendChild(go);
    setup.appendChild(el('p', message, 'estado'));
    drawKeys();
    paintKey();
    keys.querySelector('button').focus();
  }
  function paintKey() {
    var field = document.querySelector('#clave');
    if (!field) return;
    field.textContent = shown ? key : key.replace(/./g, '•');
    document.querySelector('#ojo').textContent = shown ? 'Ocultar' : 'Ver';
    document.querySelector('.ir').disabled = key.length < 8;
  }
  function put(c) { if (key.length < 63) key += c; paintKey(); }
  function drawKeys(focus) {
    var box = document.querySelector('#teclas');
    box.textContent = '';
    (symbols ? ['1234567890', '!"#$%&/()=', '?*+-_.,:;@', "'<>[]{}\\|^~`"] : ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm']).forEach(function (letters) {
      var row = el('div');
      letters.split('').forEach(function (c) {
        if (upper && !symbols) c = c.toUpperCase();
        row.appendChild(button(c, function () { put(c); }));
      });
      box.appendChild(row);
    });
    var last = el('div');
    var caps = button('Mayúsculas', function () { upper = !upper; drawKeys('caps'); }, upper ? 'on' : '');
    var signs = button(symbols ? 'Letras' : 'Símbolos', function () { symbols = !symbols; drawKeys('signs'); });
    [caps, signs, button('Espacio', function () { put(' '); }), button('Borrar', function () { key = key.slice(0, -1); paintKey(); })]
      .forEach(function (b) { last.appendChild(b); });
    box.appendChild(last);
    if (focus) (focus === 'caps' ? caps : signs).focus();
  }
  function connect() {
    if (busy) return;
    busy = true;
    page('conectando', 'Conectando a «' + chosen.name + '»…', 'Puede tardar unos segundos.');
    setup.appendChild(el('div', '', 'gira'));
    sonaraOS.connect(chosen.name, key).then(function (r) {
      busy = false;
      if (r === 'bien') return ready(true);
      if (chosen.locked) ask(r === 'clave' ? 'Esa clave no funcionó. Revísala: cuentan las mayúsculas.' : 'No pude conectar. Acércate al router e inténtalo otra vez.');
      else wifi();
    });
  }

  // ---------- 4. listo ----------
  function ready(connected) {
    key = '';
    page('listo', connected === true ? '¡Conectado!' : '¡Listo!', 'Conecta una memoria USB, o trae tu música con «Del celular».');
    var b = button('Empezar', close, 'ir');
    setup.appendChild(b);
    b.focus();
  }

  // teclado de verdad: va antes que los atajos del reproductor
  window.addEventListener('keydown', function (e) {
    if (document.documentElement.hasAttribute('data-boom')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!step) return;
    if (step === 'clave' && !e.ctrlKey && !e.altKey && (e.key.length === 1 && e.key >= ' ' && e.key <= '~' || e.key === 'Backspace')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Backspace') { key = key.slice(0, -1); paintKey(); } else put(e.key);
      var go = document.querySelector('.ir');
      if (!go.disabled) go.focus(); // así Enter conecta
    } else if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      if (step === 'clave') wifi(); else if (step === 'wifi' && !first) close();
    } else if (e.key === ' ') e.stopImmediatePropagation();
  }, true);

  // ---------- configuración ----------
  function twice(id, what, question) { // apagar por error molesta: se pide tocar dos veces
    var b = document.querySelector(id), text = b.textContent, back;
    b.addEventListener('click', function () {
      if (b.textContent === question) return sonaraOS.power(what);
      b.textContent = question;
      clearTimeout(back);
      back = setTimeout(function () { b.textContent = text; }, 4000);
    });
  }
  twice('#apagar', 'apagar', '¿Apagar? Toca otra vez');
  twice('#reiniciar', 'reiniciar', '¿Reiniciar? Toca otra vez');
  document.querySelector('#red').onclick = function () { wifi(); };

  // ---------- volumen ----------
  var player = document.querySelector('#player'), bubble = document.querySelector('#volumen'), hide;
  function volume(by) {
    var v = Math.max(0, Math.min(10, Math.round(player.volume * 10) + by));
    player.volume = v / 10;
    try { localStorage.volume = v; } catch (e) { /* sin espacio */ }
    bubble.textContent = 'Volumen ' + v;
    bubble.className = 'on';
    clearTimeout(hide);
    hide = setTimeout(function () { bubble.className = ''; }, 1500);
  }
  if (localStorage.volume) player.volume = localStorage.volume / 10;
  document.addEventListener('keydown', function (e) {
    if (step) return;
    if (e.key === 'AudioVolumeUp' || e.key === '+') volume(1);
    if (e.key === 'AudioVolumeDown' || e.key === '-') volume(-1);
  });
  document.querySelector('#menos').onclick = function () { volume(-1); };
  document.querySelector('#mas').onclick = function () { volume(1); };

  // ---------- la etiqueta ----------
  // Avisa que el producto explota mágicamente si la quitas. Cumple: una explosión de dibujo, y todo vuelve a su lugar.
  var label = document.querySelector('#etiqueta'), sky = document.querySelector('#magia'), says = document.querySelector('#dice');
  var COLORS = ['#ff7a0a', '#ffb547', '#f2f1ec', '#7ad7ff', '#d68bff', '#8dffb0'];
  function star(g, x, y, r, turn) {
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = turn + i * Math.PI / 5, d = i % 2 ? r * .45 : r;
      g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.fill();
  }
  function poof() { // un «puf» suave
    try {
      var c = new AudioContext(), n = c.sampleRate, buffer = c.createBuffer(1, n, n), d = buffer.getChannelData(0);
      for (var i = 0, low = 0; i < n; i++) { low += (Math.random() * 2 - 1 - low) * .08; d[i] = low * Math.exp(-5 * i / n) * 1.5; }
      var s = c.createBufferSource();
      s.buffer = buffer;
      s.connect(c.destination);
      s.start();
      s.onended = function () { c.close(); };
    } catch (e) { /* sin sonido también vale */ }
  }
  function boom() {
    var root = document.documentElement;
    if (root.hasAttribute('data-boom')) return;
    root.setAttribute('data-boom', 'quitada');
    var focused = document.activeElement;
    says.textContent = 'Te lo advertimos…';
    var count = 3, tick = setInterval(function () {
      if (count) { says.textContent = count--; return; }
      clearInterval(tick);
      says.textContent = '';
      root.setAttribute('data-boom', 'puf');
      poof();
      var g = sky.getContext('2d'), bits = [], began = performance.now();
      sky.width = 1920;
      sky.height = 1080;
      for (var i = 0; i < 220; i++) {
        var a = Math.random() * Math.PI * 2, v = 200 + Math.random() * 1100;
        bits.push({ x: Math.cos(a) * v, y: Math.sin(a) * v, r: 8 + Math.random() * 26, spin: Math.random() * 8 - 4, c: COLORS[i % COLORS.length] });
      }
      (function frame() {
        var t = (performance.now() - began) / 1000, out = 1 - Math.exp(-2.2 * t);
        g.clearRect(0, 0, 1920, 1080);
        g.globalAlpha = Math.max(0, 1 - t / 3);
        bits.forEach(function (b) { g.fillStyle = b.c; star(g, 960 + b.x * out, 540 + b.y * out + 160 * t * t, b.r, b.spin * t); });
        if (t < 3) requestAnimationFrame(frame); else g.clearRect(0, 0, 1920, 1080);
      })();
      setTimeout(function () { says.textContent = 'Sonara explotó mágicamente.'; }, 900);
      setTimeout(function () { says.textContent = 'Pegando todo con magia…'; }, 3600);
      setTimeout(function () {
        says.textContent = '';
        label.querySelector('small').textContent = 'Pegada otra vez con cinta. Ya sabes lo que pasa si la quitas.';
        root.removeAttribute('data-boom');
        if (focused && focused.isConnected) focused.focus();
      }, 6200);
    }, 800);
  }
  label.onclick = boom;

  sonaraOS.onUsb(function () { scan(); });
  sonaraOS.first().then(function (yes) { first = yes; hello(); });
})();

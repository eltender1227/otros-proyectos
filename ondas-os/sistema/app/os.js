// Bienvenida, instalador, Wi-Fi, panel de configuración, volumen y grabaciones. Se carga después de app.js.
var playCamrec; // la llama app.js al poner un video
(function () {
  var LOGO = document.querySelector('.logo svg').outerHTML;
  var setup = document.querySelector('#setup'), body = document.body;
  var PRACTICE = 'Sonara de práctica';
  var step = '', chosen = null, key = '', shown = false, upper = false, symbols = false, busy = false, first = false, live = false, timer;

  // ---------- sobrecalentamiento: tapa todo hasta que se apaga ----------
  var heat = null, sound, beep;
  // Pitido de 1 bit: una onda triangular de 432 Hz de la que solo queda si va arriba o abajo. Al 40 %, en los dos canales.
  function alarm() {
    if (!sound) {
      sound = new AudioContext();
      beep = sound.createBuffer(1, sound.sampleRate / 2, sound.sampleRate);
      var out = beep.getChannelData(0);
      for (var i = 0; i < out.length; i++) {
        var t = i * 432 / sound.sampleRate % 1, triangle = t < 0.5 ? 1 - 4 * Math.abs(t - 0.25) : 4 * Math.abs(t - 0.75) - 1;
        out[i] = triangle >= 0 ? 0.4 : -0.4;
      }
    }
    var s = sound.createBufferSource();
    s.buffer = beep;
    s.connect(sound.destination);
    s.start();
  }
  window.addEventListener('keydown', function (e) { if (heat) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  sonaraOS.onHeat(function (left, degrees, again) {
    if (!heat) {
      heat = el('div');
      heat.id = 'calor';
      heat.innerHTML = '<div class="arriba">Sonara Box</div><h1>SOBRECALENTAMIENTO</h1>'
        + (again ? '<p>Su dispositivo no se ha enfriado correctamente.</p><p>Se apagará en <b></b>.</p>'
          : '<p>Sonara Box ha detectado 80 grados Celsius o más.</p><p>El dispositivo se apagará en <b></b> para protegerse.</p>')
        + '<p>Revise que el dispositivo no esté en un lugar caliente: atrás del televisor, con almohadas, etc.</p>'
        + '<p><b>IMPORTANTE:</b> No intente poner el dispositivo en la refri, ya que se puede estropear por el cambio brusco de temperatura.</p>'
        + '<p><b>LO CORRECTO:</b> Dejar el dispositivo en un lugar fresco, con aire, por media hora.</p><div class="abajo"></div>';
      body.appendChild(heat);
      if (document.activeElement) document.activeElement.blur();
    }
    player.pause(); // reproducir calienta más
    if (left) alarm(); // medio segundo de cada segundo
    heat.querySelector('b').textContent = left + (left === 1 ? ' segundo' : ' segundos');
    heat.querySelector('.abajo').textContent = left ? (again ? 'Temperatura al encender: ' : 'Temperatura del procesador: ') + degrees + ' °C' : 'Apagando…';
  });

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
    timer = setTimeout(live ? welcome : first ? wifi : close, first ? 4200 : 2200);
  }

  // ---------- instalar (solo al arrancar desde el ISO) ----------
  function size(n) { return (n >= 1e12 ? (n / 1e12).toFixed(1) + ' TB' : Math.round(n / 1e9) + ' GB').replace('.', ','); }
  function welcome() {
    page('instalar', 'Sonara OS', '¿Lo instalas en este equipo o solo lo pruebas?');
    var go = button('Instalar en el disco', chooseDisk, 'ir');
    setup.appendChild(go);
    setup.appendChild(button('Probar sin instalar', wifi));
    setup.appendChild(el('p', 'Al probar sin instalar, lo que guardes se pierde al apagar.', 'estado'));
    go.focus();
  }
  function chooseDisk() {
    page('discos', '¿En qué disco?', 'El disco que elijas se borra entero.');
    var list = el('div', 'Buscando discos…', 'redes'), back = button('Volver', welcome);
    setup.appendChild(list);
    setup.appendChild(button('Buscar otra vez', chooseDisk));
    setup.appendChild(back);
    back.focus();
    sonaraOS.disks().then(function (disks) {
      if (!list.isConnected) return;
      list.textContent = disks.length ? '' : 'No encontré ningún disco de 4 GB o más.';
      disks.forEach(function (d) {
        var b = button('', function () { sure(d); }, 'red');
        b.appendChild(el('b', d.name + ' · ' + size(d.size)));
        b.appendChild(el('small', d.windows ? 'Parece que tiene Windows' : d.used ? 'Tiene datos' : 'Vacío'));
        list.appendChild(b);
      });
      if (disks.length) list.querySelector('.red').focus();
    });
  }
  function sure(d) {
    page('seguro', 'Se borrará todo lo que hay en este disco', d.name + ' · ' + size(d.size)
      + (d.windows ? '. Parece que ahí está Windows: se perdería, junto con tus archivos.' : d.used ? '. Tiene datos y no se podrán recuperar.' : '. Está vacío.'));
    var no = button('No, volver', chooseDisk);
    setup.appendChild(no);
    setup.appendChild(button('Sí, borrar e instalar', function () {
      sonaraOS.install(d.id).then(function (ok) { if (ok) installing(); else chooseDisk(); });
    }, 'peligro'));
    no.focus();
  }
  function installing() {
    page('instalando', 'Instalando Sonara OS…', 'No apagues el equipo.');
    var bar = el('div', '', 'avance'), fill = el('i'), text = el('p', '0 %', 'estado');
    bar.appendChild(fill);
    setup.appendChild(bar);
    setup.appendChild(text);
    (function look() {
      sonaraOS.installing().then(function (s) {
        if (step !== 'instalando') return;
        var n = /^va (\d+)/.exec(s);
        if (n) { fill.style.width = n[1] + '%'; text.textContent = n[1] + ' %'; }
        if (s === 'drivers') return seekDrivers();
        if (s === 'listo') return installed();
        if (/^error/.test(s)) return failed(s.slice(6));
        timer = setTimeout(look, 700);
      });
    })();
  }
  // ---------- drivers ----------
  function driversText(s) {
    var n = /^bajando (\d+) (\d+) (\d+)/.exec(s);
    return n ? 'Bajando ' + n[2] + ' de ' + n[3] + ' MB' : /^poniendo/.test(s) ? 'Instalando lo que bajó…' : {
      buscando: 'Revisando este equipo…', completo: 'Este equipo tiene todos sus drivers', puestos: 'Hay drivers nuevos: reinicia para usarlos',
      'sin-internet': 'Faltan drivers. Se bajan solos cuando haya internet', saltado: 'Faltan drivers. Se bajan al volver a encender',
      lleno: 'Faltan drivers y no hay espacio en el disco', error: 'No se pudieron revisar' }[s] || 'Sin revisar todavía';
  }
  var drivers = '';
  function seekDrivers() {
    page('drivers', 'Buscando drivers…', 'Sonara ya está copiado. Ahora reviso qué necesita este equipo.');
    var bar = el('div', '', 'avance'), fill = el('i'), text = el('p', '', 'estado'), later = button('Dejarlo para después', function () {
      later.disabled = true; later.textContent = 'Terminando…';
      sonaraOS.driversDo('drivers-saltar');
    });
    bar.appendChild(fill);
    setup.appendChild(bar);
    setup.appendChild(text);
    setup.appendChild(later);
    later.hidden = true;
    (function look() {
      Promise.all([sonaraOS.installing(), sonaraOS.drivers()]).then(function (r) {
        if (step !== 'drivers') return;
        drivers = r[1];
        if (r[0] === 'listo') return installed();
        if (/^error/.test(r[0])) return failed(r[0].slice(6));
        var n = /^(bajando|poniendo) (\d+)/.exec(drivers);
        fill.style.width = (n ? n[2] : 0) + '%';
        text.textContent = driversText(drivers || 'buscando');
        if (n && n[1] === 'bajando' && later.hidden) { later.hidden = false; later.focus(); }
        timer = setTimeout(look, 700);
      });
    })();
  }
  function driversPage() {
    var state = row('Estado', '…'), look = row('Buscar ahora', 'Revisa el equipo y baja lo que falte', function () { sonaraOS.driversDo('drivers'); }), again = null;
    if (live) { state.say('Se buscan al instalar Sonara en el disco'); look.remove(); return; }
    (function show() {
      sonaraOS.drivers().then(function (s) {
        if (!still(state)) return;
        state.say(driversText(s));
        if (s === 'puestos' && !again) again = row('Reiniciar ahora', '', function () { sonaraOS.power('reiniciar'); });
        setTimeout(show, 1000);
      });
    })();
  }
  function installed() {
    page('instalado', '¡Sonara OS está instalado!', 'Reinicia. Entra solo al sistema instalado; después ya puedes sacar el ISO o la memoria USB.');
    if (drivers) setup.appendChild(el('p', drivers === 'puestos' ? 'También quedaron puestos los drivers de este equipo.' : driversText(drivers) + '.', 'estado'));
    var b = button('Reiniciar', function () { b.disabled = true; b.textContent = 'Reiniciando…'; sonaraOS.power('reiniciar'); }, 'ir');
    setup.appendChild(b);
    b.focus();
  }
  function failed(where) {
    page('fallo', 'No se pudo instalar', 'Falló en el paso «' + (where || 'disco') + '». Puede que el disco esté dañado o sea muy pequeño.');
    var b = button('Volver', welcome);
    setup.appendChild(b);
    b.focus();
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
    var lay = button('Teclado', function () { // el de la clave también cambia según el idioma
      sonaraOS.keyboard().then(function (k) {
        var at = k.all.map(function (l) { return l.id; }).indexOf(k.now), next = k.all[(at + 1) % k.all.length];
        sonaraOS.keyboardSet(next.id).then(function (ok) { if (ok) lay.textContent = 'Teclado: ' + next.name; });
      });
    });
    sonaraOS.keyboard().then(function (k) { lay.textContent = 'Teclado: ' + layoutName(k); });
    setup.appendChild(lay);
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
    var b = button(first ? 'Empezar' : 'Volver a Sonara', close, 'ir');
    setup.appendChild(b);
    b.focus();
  }

  // teclado de verdad: va antes que los atajos del reproductor
  window.addEventListener('keydown', function (e) {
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

  // ---------- configuración: panel a la derecha, como en Android TV ----------
  var panel = document.querySelector('#panel'), side = panel.querySelector('aside'), line = document.querySelector('#syncline');
  var trail = [], before = null;
  var P = {
    red: 'M12 18.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM1.5 9.3l1.8 2a13 13 0 0 1 17.4 0l1.8-2a15.7 15.7 0 0 0-21 0zM6 14.200l1.8 2a6.3 6.3 0 0 1 8.4 0l1.8-2a9 9 0 0 0-12 0z',
    pieza: 'M9 2h2v3h2V2h2v3h2a2 2 0 0 1 2 2v2h3v2h-3v2h3v2h-3v2a2 2 0 0 1-2 2h-2v3h-2v-3h-2v3H9v-3H7a2 2 0 0 1-2-2v-2H2v-2h3v-2H2V9h3V7a2 2 0 0 1 2-2h2zM8 8v8h8V8z',
    bt: 'M11 2l6.500 5.500L13.300 12l4.200 4.500L11 22v-7.200l-3.900 3.300-1.400-1.500L10.700 12 5.700 7.400l1.400-1.500L11 9.200zM13 6.300v3.200l1.800-1.800zM13 14.500v3.200l1.800-1.500z',
    pantalla: 'M2 4h20v13H2zM4 6v9h16V6zM7 19h10v2H7z',
    teclado: 'M2 5h20v14H2zM4 7v10h16V7zM6 9h2v2H6zM10 9h2v2h-2zM14 9h2v2h-2zM17 9h1.500v5H17zM6 12h2v2H6zM10 12h2v2h-2zM14 12h2v2h-2zM8 15h8v1.300H8z',
    sonido: 'M3 9v6h4l5 5V4L7 9zM15 8v8a4.5 4.5 0 0 0 0-8zM15 3.500v2.100a7 7 0 0 1 0 12.800v2.100a9 9 0 0 0 0-17z',
    letra: 'M4 5h16v2.500H4zM4 10.700h10v2.500H4zM4 16.500h13V19H4z',
    disco: 'M4 4h16v7H4zM4 13h16v7H4zM7 6.500v2h2v-2zM7 15.500v2h2v-2z',
    info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM11 7h2v2h-2zM11 11h2v6h-2z',
    apagar: 'M11 3h2v9h-2zM17.7 5.800l-1.5 1.500a6.5 6.5 0 1 1-8.4 0L6.3 5.800a8.5 8.5 0 1 0 11.4 0z'
  };
  // fila del panel: [icono], título, detalle y lo que hace; turn(±1) la vuelve un control de ← →
  function row(title, about, act, icon, turn) {
    var b = button('', act || function () {}, 'fila');
    if (icon) { var i = el('i'); i.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + P[icon] + '"/></svg>'; b.appendChild(i); }
    var text = el('span');
    text.appendChild(el('b', title));
    var small = el('small', about);
    text.appendChild(small);
    b.appendChild(text);
    b.say = function (s) { small.textContent = s; };
    if (turn) {
      b.turn = turn;
      [['−', -1], ['+', 1]].forEach(function (s) { // con el ratón
        var k = el('em', s[0]);
        k.onclick = function (e) { e.stopPropagation(); b.focus(); turn(s[1]); };
        b.appendChild(k);
      });
    }
    side.lastChild.appendChild(b);
    return b;
  }
  function park() { document.querySelector('#settings').appendChild(line); } // app.js siempre necesita esta línea
  function draw(focus) {
    park();
    var here = trail[trail.length - 1];
    side.textContent = '';
    side.appendChild(el('small', trail.length > 1 ? trail[trail.length - 2].title : 'Sonara OS', 'ruta'));
    side.appendChild(el('h2', here.title));
    side.appendChild(el('div', '', 'filas'));
    here.fill();
    var rows = side.querySelectorAll('.fila');
    if (rows.length) (rows[focus || 0] || rows[0]).focus(); else document.activeElement.blur();
  }
  function enter(title, fill) {
    var rows = [].slice.call(side.querySelectorAll('.fila'));
    if (trail.length) trail[trail.length - 1].at = Math.max(0, rows.indexOf(document.activeElement));
    trail.push({ title: title, fill: fill });
    draw();
  }
  function back() {
    trail.pop();
    if (trail.length) draw(trail[trail.length - 1].at); else shut();
  }
  function shut() {
    park();
    trail = [];
    panel.hidden = true;
    if (before && before.isConnected) before.focus();
  }
  function still(b) { return b.isConnected && !panel.hidden; }
  function menu() {
    before = document.activeElement;
    panel.hidden = false;
    trail = [];
    enter('Configuración', function () {
      var net = row('Red e Internet', 'Buscando…', function () { enter('Red e Internet', netPage); }, 'red');
      row('Bluetooth', 'Controles, audífonos, teclados', function () { enter('Bluetooth', btPage); }, 'bt');
      var keys = row('Teclado', '', function () { enter('Teclado', keyboardPage); }, 'teclado');
      var size = row('Pantalla', '', function () { enter('Pantalla', screenPage); }, 'pantalla');
      row('Sonido', 'Volumen ' + level(), function () { enter('Sonido', soundPage); }, 'sonido');
      row('Letra', offsetText(), function () { enter('Letra', wordsPage); }, 'letra');
      var disk = row('Almacenamiento', '', function () { enter('Almacenamiento', diskPage); }, 'disco');
      var info = row('Información', '', function () { enter('Información', infoPage); }, 'info');
      var parts = row('Drivers', '', function () { enter('Drivers', driversPage); }, 'pieza');
      row('Apagar y reiniciar', '', function () { enter('Apagar y reiniciar', powerPage); }, 'apagar');
      netText().then(function (s) { net.say(s); });
      if (live) parts.say('Se buscan al instalar'); else sonaraOS.drivers().then(function (s) { parts.say(driversText(s)); });
      sonaraOS.screen().then(function (s) { size.say(s.now ? s.now.replace('x', ' × ') : ''); });
      sonaraOS.keyboard().then(function (k) { keys.say(layoutName(k)); });
      sonaraOS.info().then(function (i) { disk.say(gb(i.free) + ' libres'); info.say('Versión ' + i.version); });
    });
  }
  function gb(n) { return (n / 1e9).toFixed(1).replace('.', ',') + ' GB'; }
  function level() { return Math.round(player.volume * 10); }
  function offsetText() { showOffset(); return document.querySelector('#offset').textContent; }
  function netText() {
    return sonaraOS.net().then(function (n) { return n.wifiOn ? 'Conectado por Wi-Fi' : n.cable ? 'Conectado por cable' : 'Sin conexión'; });
  }
  function netPage() {
    var state = row('Estado', '…'), look = row('Elegir Wi-Fi', 'Ver las redes cercanas', function () { shut(); wifi(); });
    Promise.all([netText(), sonaraOS.info(), sonaraOS.wifi(false)]).then(function (r) {
      if (!still(state)) return;
      var on = r[2].filter(function (n) { return n.on; })[0];
      state.say(r[0] + (on ? ' · ' + on.name : '') + (r[1].ip ? ' · ' + r[1].ip : ''));
      if (on) look.say('Ahora: ' + on.name);
    });
  }
  // ---------- Bluetooth ----------
  function btPage() {
    var state = row('Buscando…', 'Pon el aparato en modo emparejar'), box = side.lastChild, drawn = '';
    function look() {
      if (!still(state)) return;
      sonaraOS.bt().then(function (r) {
        if (!still(state)) return;
        state.querySelector('b').textContent = r.ready ? 'Buscando…' : 'Sin Bluetooth';
        state.say(r.ready ? 'Pon el aparato en modo emparejar' : 'Este equipo no tiene, o Sonara no lo reconoce');
        var text = JSON.stringify(r.devices.map(function (d) { return [d.id, d.name, d.paired, d.on]; }));
        if (text !== drawn) paint(r.devices);
        drawn = text;
        setTimeout(look, 3000);
      });
    }
    function paint(devices) {
      var at = document.activeElement.device; // que no se mueva la selección mientras aparecen más
      [].slice.call(box.querySelectorAll('.fila')).slice(1).forEach(function (b) { b.remove(); });
      devices.forEach(function (d) {
        var b = row(d.name, d.kind + (d.on ? ' · conectado' : d.paired ? ' · emparejado' : ''), function () {
          if (d.paired) enter(d.name, function () { btDevice(d); }); else btConnect(d);
        });
        b.device = d.id;
        if (at === d.id) b.focus();
      });
      if (at && !document.activeElement.device) state.focus();
    }
    look();
  }
  function btDevice(d) {
    if (d.on) row('Desconectar', '', function () { sonaraOS.btDisconnect(d.id).then(back); });
    else row('Conectar', '', function () { back(); btConnect(d); });
    row('Olvidar', 'Habrá que emparejarlo otra vez', function () { sonaraOS.btForget(d.id).then(back); });
  }
  var pairing = null;
  function btConnect(d) {
    if (pairing) return;
    pairing = d;
    enter('Conectando…', function () {
      var b = row(d.name, 'Espera un momento');
      if (!d.waiting) {
        d.waiting = true;
        sonaraOS.btConnect(d.id).then(function (r) {
          pairing = null;
          d.waiting = false;
          notice(!r ? d.name + ' conectado.' : r === 'emparejar' ? 'No se pudo emparejar. Ponlo en modo emparejar y acércalo.' : 'No se pudo conectar. Enciéndelo e inténtalo otra vez.');
          if (still(b)) back();
        });
      }
    });
  }
  sonaraOS.onBtCode(function (code) { notice('Escribe ' + code + ' en el teclado y presiona Enter.', 30000); });

  // ---------- idioma del teclado ----------
  function layoutName(k) { return k.all.filter(function (l) { return l.id === k.now; })[0].name; }
  function keyboardPage() {
    var box = side.lastChild, rows = [];
    sonaraOS.keyboard().then(function (k) {
      if (!box.isConnected) return;
      rows = k.all.map(function (l) {
        var b = row(l.name, l.id === k.now ? 'En uso' : '', function () {
          sonaraOS.keyboardSet(l.id).then(function (ok) {
            if (ok) rows.forEach(function (r) { r.say(r === b ? 'En uso' : ''); }); else notice('No se pudo cambiar el teclado.');
          });
        });
        if (l.id === k.now) b.focus();
        return b;
      });
      side.appendChild(el('p', 'Elige el que dice tu teclado. Si tiene la tecla Ñ, es español: el de Latinoamérica lleva la @ en la Q y el de España, en el 2.', 'nota'));
    });
  }

  // ---------- pantalla ----------
  function screenPage() {
    var size = row('Resolución', '…', function () { enter('Resolución', sizePage); });
    sonaraOS.screen().then(function (s) { size.say(s.now ? s.now.replace('x', ' × ') + (s.chosen ? '' : ' · automática') : 'No se puede cambiar aquí'); });
    row('Zona segura', margin() ? 'Margen de ' + margin() + ' %' : 'Sin margen', function () { enter('Zona segura', safePage); });
  }
  function sizePage() {
    var auto = row('Automática', '…', function () { change(''); });
    sonaraOS.screen().then(function (s) {
      if (!still(auto)) return;
      auto.say((s.best ? 'Recomendada: ' + s.best.replace('x', ' × ') : 'La que pida la pantalla') + (s.chosen ? '' : ' · en uso'));
      s.modes.forEach(function (m) { row(m.replace('x', ' × '), s.chosen === m ? 'En uso' : '', function () { change(m); }); });
    });
    function change(m) {
      sonaraOS.screenSet(m).then(function (left) {
        if (!left) { notice('No se pudo cambiar la resolución.'); return; }
        enter('¿Se ve bien?', function () {
          function no() { clearInterval(count); sonaraOS.screenKeep(false); back(); }
          var undo = row('Volver a la anterior', 'Sola en ' + left + ' segundos', no);
          row('Conservar', '', function () {
            clearInterval(count);
            sonaraOS.screenKeep(true).then(function (ok) { if (!ok) notice('Se acabó el tiempo y volvió la anterior.'); back(); });
          });
          var count = setInterval(function () {
            left--;
            if (!still(undo)) { clearInterval(count); sonaraOS.screenKeep(false); return; } // salió con Atrás
            if (left <= 0) { no(); return; }
            undo.say('Sola en ' + left + (left === 1 ? ' segundo' : ' segundos'));
          }, 1000);
        });
      });
    }
  }
  function margin() { return Number(localStorage.margen) || 0; }
  function safePage() {
    var marks = document.querySelector('#esquinas') || body.appendChild(el('div'));
    marks.id = 'esquinas';
    marks.innerHTML = '<i></i><i></i><i></i><i></i>';
    function say() { b.say((margin() ? margin() + ' %' : 'Sin margen') + ' · cambia con ← →'); }
    var b = row('Margen', '', null, '', function (by) {
      try { localStorage.margen = Math.max(0, Math.min(10, margin() + by)); } catch (e) { /* sin espacio */ }
      dispatchEvent(new Event('resize'));
      say();
    });
    row('Listo', '', back);
    say();
    side.appendChild(el('p', 'Si tu tele corta los bordes, sube el margen con → hasta ver completas las cuatro esquinas amarillas. En YouTube no cambia.', 'nota'));
    var gone = setInterval(function () { if (!still(b)) { clearInterval(gone); marks.remove(); } }, 100);
  }
  function soundPage() {
    row('Ecualizador', Eq.on() ? 'Encendido' : 'Apagado', function () { shut(); equalizer(true); });
    var b = row('Volumen', level() + ' de 10 · cambia con ← →', null, '', function (by) { volume(by); b.say(level() + ' de 10 · cambia con ← →'); });
  }
  function wordsPage() {
    function say() { b.say(offsetText() + ' · cambia con ← →'); }
    var b = row('Sincronizar', '', null, '', function (by) { setOffset(offset + by * 250); say(); });
    row('Poner en cero', 'Vuelve a como viene la letra', function () { setOffset(0); say(); });
    say();
    side.appendChild(el('p', 'Si la letra sale tarde, adelántala con →. Si sale antes de que la canten, atrásala con ←.', 'nota'));
    side.appendChild(line);
    showLine();
  }
  function diskPage() {
    var space = row(live ? 'Memoria' : 'Disco', '…'), usb = row('Memorias USB', '…');
    row('Buscar música otra vez', '', function () { scan(); shut(); });
    sonaraOS.info().then(function (i) {
      space.say(gb(i.free) + ' libres de ' + gb(i.total));
      usb.say(i.usb ? i.usb + (i.usb === 1 ? ' conectada' : ' conectadas') : 'Ninguna conectada');
    });
  }
  function infoPage() {
    var v = row('Versión', '…'), ip = row('Dirección IP', '…'), mem = row('Memoria', '…'), kernel = row('Kernel Linux', '…');
    if (live) row('Instalar Sonara OS', 'Ahora corre desde el ISO', function () { shut(); welcome(); });
    sonaraOS.info().then(function (i) { v.say('Sonara OS ' + i.version); ip.say(i.ip || 'Sin conexión'); mem.say(gb(i.memory)); kernel.say(i.kernel); });
  }
  function powerPage() {
    [['Apagar', 'apagar'], ['Reiniciar', 'reiniciar']].forEach(function (p) {
      row(p[0], '', function () { enter('¿' + p[0] + '?', function () {
        row('Cancelar', '', back);
        row('Sí, ' + p[0].toLowerCase(), '', function () { sonaraOS.power(p[1]); });
      }); });
    });
  }
  panel.querySelector('#sombra').onclick = shut;
  // antes que app.js: su pantalla de configuración aquí no se usa
  window.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-do="settings"]')) return;
    e.stopImmediatePropagation();
    menu();
  }, true);
  window.addEventListener('keydown', function (e) {
    if (panel.hidden || step) return;
    var by = { ArrowUp: -1, ArrowDown: 1 }[e.key], turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key], now = document.activeElement;
    if (by) {
      var rows = [].slice.call(side.querySelectorAll('.fila')), to = rows[rows.indexOf(now) + by];
      if (to) { to.focus(); to.scrollIntoView({ block: 'nearest' }); }
    } else if (turn && now.turn) now.turn(turn);
    else if (turn === 1) now.click();
    else if (turn || e.key === 'Escape' || e.key === 'Backspace' || e.key === 'BrowserBack') back();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // ---------- kernel panic: mantener R cuatro segundos ----------
  var held = 0, counting, warn = document.querySelector('#aviso');
  function release() { held = 0; clearInterval(counting); warn.className = ''; }
  window.addEventListener('keydown', function (e) {
    if ((e.key !== 'r' && e.key !== 'R') || e.ctrlKey || e.altKey || held || e.target.id === 'query' || step === 'clave' || step === 'instalando' || step === 'drivers' || step === 'panico') return;
    held = Date.now();
    counting = setInterval(function () {
      var left = 4 - (Date.now() - held) / 1000;
      if (left > 3.4) return; // un toque corto no molesta
      warn.className = 'on';
      warn.textContent = left > 0 ? 'Kernel panic en ' + Math.ceil(left) + '… suelta la R para cancelar' : 'Adiós.';
      if (left <= 0) { clearInterval(counting); sonaraOS.power('panico'); }
    }, 100);
  }, true);
  window.addEventListener('keyup', function (e) { if (e.key === 'r' || e.key === 'R') release(); }, true);
  window.addEventListener('blur', release);
  // al volver a encender: pasan rápido los últimos mensajes y queda lo que falló
  function crashed(lines) {
    page('panico');
    var log = el('pre'), rest = lines.slice(3).filter(Boolean), n = 0;
    setup.appendChild(log);
    (function more() {
      if (step !== 'panico' || !log.isConnected) return;
      n += 3;
      log.textContent = rest.slice(Math.max(0, n - 40), n).join('\n');
      if (n < rest.length) { timer = setTimeout(more, 35); return; }
      timer = setTimeout(function () {
        setup.textContent = '';
        setup.appendChild(el('h1', 'KERNEL PANIC'));
        [['Lo que falló', lines[0]], ['Por qué', lines[2]], ['Cuándo', lines[1]]].forEach(function (r) {
          var p = el('p');
          p.appendChild(el('b', r[0] + ': '));
          p.appendChild(document.createTextNode(r[1] || 'no quedó registrado'));
          setup.appendChild(p);
        });
        var b = button('Continuar', hello, 'ir');
        setup.appendChild(b);
        b.focus();
      }, 500);
    })();
  }

  // ---------- YTLoader ----------
  function ytl() {
    sonaraOS.ytl().then(function (lack) {
      if (lack) notice('YTLoader se usa con mouse y teclado. Conecta ' + lack + ' y vuelve a abrirlo.');
    });
  }

  // ---------- YouTube ----------
  function youtube() { player.pause(); sonaraOS.youtube(); }
  sonaraOS.onYoutube(function (problem) { if (problem) notice(problem); });
  function notice(text, ms) {
    var box = document.querySelector('#aviso');
    box.textContent = text;
    box.className = 'on';
    setTimeout(function () { if (box.textContent === text) box.className = ''; }, ms || 6000);
  }

  // ---------- apartado Apps ----------
  var APPS = [
    ['YouTube', 'Ver videos', '#d92d20', 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM10 8.5v7l6-3.500z', youtube],
    ['YTLoader', 'Descargar', '#c2620a', 'M11 3h2v9l3.500-3.500 1.400 1.400L12 15.800 6.100 9.900l1.400-1.400L11 12zM4 18h16v3H4z', ytl],
    ['Terminal', 'Ctrl + Alt + F2', '#3a4152', 'M4.500 5.500L11 12l-6.500 6.500-1.700-1.700L7.600 12 2.800 7.200zM12 16.500h9V19h-9z', function () { sonaraOS.power('terminal'); }]
  ];
  var songs = show;
  show = function (message) {
    var box = document.querySelector('#library'), at = tab === 'a' ? [].indexOf.call(box.children, document.activeElement) : -1;
    songs(message);
    if (tab !== 'a') return;
    box.textContent = '';
    APPS.forEach(function (a) {
      var b = button('', a[4], 'card'), art = el('div', '', 'art');
      art.style.background = a[2];
      art.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="' + a[3] + '"/></svg>';
      b.appendChild(art);
      b.appendChild(el('b', a[0]));
      b.appendChild(el('small', a[1]));
      box.appendChild(b);
    });
    if (at >= 0) box.children[at].focus(); // conectar una memoria vuelve a dibujar la lista
  };

  // ---------- grabaciones de Camtasia ----------
  var making = null;
  sonaraOS.onCamrec(function (n) { if (making && queue[index] === making) document.querySelector('#title').textContent = 'Preparando la grabación… ' + n + ' %'; });
  playCamrec = function (t) {
    if (making) { making = null; if (!/\.camrec$/i.test(t.uri)) sonaraOS.camrec(''); } // la anterior ya no hace falta
    if (!/\.camrec$/i.test(t.uri)) return false;
    making = t;
    player.pause();
    player.removeAttribute('src');
    player.load();
    setTimeout(function () { // después de que app.js termine de cambiar de video
      if (making !== t) return;
      body.className = '';
      document.querySelector('#title').textContent = 'Preparando la grabación…';
    });
    sonaraOS.camrec(t.uri).then(function (r) {
      if (making !== t || queue[index] !== t) return;
      making = null;
      document.querySelector('#title').textContent = r.url ? t.title : 'No se pudo abrir: ' + r.error;
      if (!r.url) return;
      player.src = r.url;
      if (document.querySelector('#now').hidden) return; // ya salió: queda lista para la próxima
      body.className = 'video';
      start();
    });
    return true;
  };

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
    if (step || e.target.id === 'query') return;
    if (e.key === 'AudioVolumeUp' || e.key === '+') volume(1);
    if (e.key === 'AudioVolumeDown' || e.key === '-') volume(-1);
  });

  // botones del control de juego (mando.js)
  [['PreviousTrack', function () { play(index - 1); }], ['NextTrack', function () { play(index + 1); }], ['PlayPause', toggle]].forEach(function (k) {
    window.addEventListener('mando-Media' + k[0], function () { if (index >= 0 && !step && !heat) k[1](); });
  });

  sonaraOS.onUsb(function () { scan(); });
  Promise.all([sonaraOS.first(), sonaraOS.live(), sonaraOS.crash()]).then(function (r) {
    first = r[0];
    live = r[1];
    if (r[2]) crashed(r[2].split('\n')); else hello();
  });
})();

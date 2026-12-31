// Ecualizador de cinco bandas y sonido envolvente. El sonido solo pasa por aquí si se enciende; apagado, todo suena como siempre.
var Eq = (function () {
  var BANDS = [['60 Hz', 'lowshelf', 120], ['230 Hz', 'peaking', 230], ['910 Hz', 'peaking', 910], ['3,6 kHz', 'peaking', 3600], ['14 kHz', 'highshelf', 9000]];
  var PRESETS = [['Plano', [0, 0, 0, 0, 0]], ['Graves', [8, 4, 0, 0, 0]], ['Agudos', [0, 0, 0, 4, 8]], ['Voz', [-4, 0, 4, 4, 0]],
    ['Rock', [6, 2, -2, 4, 6]], ['Pop', [-2, 2, 4, 2, -2]], ['Reguetón', [8, 4, -2, 2, 4]]];
  var MAX = 12, on = false, wide = false, gains = [0, 0, 0, 0, 0], ctx, pre, filters, meter, cross, quiet = 0, heard = false;
  try {
    var old = JSON.parse(localStorage.eq);
    if (old.gains.length === 5 && old.gains.every(function (g) { return Math.abs(g) <= MAX; })) { on = !!old.on; wide = !!old.wide; gains = old.gains; }
  } catch (e) { /* nunca se ha usado */ }

  function build(player) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }) /* más colchón, para que no se corte */;
    pre = ctx.createGain();
    meter = ctx.createAnalyser();
    filters = BANDS.map(function (b) {
      var f = ctx.createBiquadFilter();
      f.type = b[1];
      f.frequency.value = b[2];
      f.Q.value = 0.9;
      return f;
    });
    var last = ctx.createMediaElementSource(player);
    [pre].concat(filters, meter).forEach(function (n) { last.connect(n); last = n; });
    // Envolvente: a cada lado se le resta un poco del otro. Lo del centro (la voz) queda igual y los lados se abren.
    // Con canciones en mono no hay lados que abrir.
    var split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(2);
    last.channelCount = 2;
    last.channelCountMode = 'explicit';
    last.connect(split);
    cross = [];
    [[0, 0], [1, 1], [1, 0], [0, 1]].forEach(function (way) {
      var g = ctx.createGain();
      g.gain.value = way[0] === way[1] ? 1 : 0;
      split.connect(g, way[0]);
      g.connect(merge, 0, way[1]);
      cross.push(g);
    });
    merge.connect(ctx.destination);
  }
  function apply(player) {
    if ((on || wide) && !ctx) try { build(player); } catch (e) { return fail(); }
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    // baja el conjunto lo que suba la banda más alta, para que no se distorsione
    var top = on ? Math.max.apply(null, [0].concat(gains)) : 0;
    pre.gain.setTargetAtTime(Math.pow(10, -top / 20) * (wide ? 0.8 : 1), ctx.currentTime, 0.03);
    filters.forEach(function (f, i) { f.gain.setTargetAtTime(on ? gains[i] : 0, ctx.currentTime, 0.03); });
    cross.forEach(function (g, i) { g.gain.setTargetAtTime(wide ? (i < 2 ? 1.45 : -0.45) : i < 2 ? 1 : 0, ctx.currentTime, 0.03); });
  }
  function save() { try { localStorage.eq = JSON.stringify({ on: on, wide: wide, gains: gains }); } catch (e) { /* sin espacio */ } }
  // Hay teles que dejan mudo lo que se ecualiza. Una vez conectado no se puede soltar: se apaga y se abre la app de nuevo.
  function fail() {
    on = wide = false;
    save();
    try { localStorage.eqFailed = 'si'; } catch (e) { /* igual */ }
    location.reload();
  }
  return {
    BANDS: BANDS, PRESETS: PRESETS, apply: apply,
    on: function () { return on; },
    wide: function () { return wide; },
    setWide: function (player, yes) { wide = yes; save(); apply(player); },
    gains: function () { return gains; },
    // se llama cada segundo: seis seguidos de silencio absoluto con la canción andando es que no se puede
    watch: function (player) {
      if (heard || !ctx || !on && !wide || player.paused || player.muted || !player.volume || player.readyState < 3) { quiet = 0; return; }
      var d = new Uint8Array(meter.fftSize);
      meter.getByteTimeDomainData(d);
      for (var i = 0; i < d.length; i++) if (d[i] !== 128) { heard = true; return; } // ya se oyó: funciona
      if (++quiet > 6) fail();
    },
    set: function (player, yes, values) {
      on = yes;
      gains = values.map(function (g) { return Math.max(-MAX, Math.min(MAX, g)); });
      save();
      apply(player);
    }
  };
})();

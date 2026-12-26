/*
 * Lima: Aurora is always heard (ToroHuar, 2026-12-26). Before she speaks, the TV's volume is read: muted, at 0 or under
 * the minimum, it goes up to the minimum; louder is left alone. When she ends it goes back to what it was, unless someone
 * moved it meanwhile. The numbers come with the Razer's feed (`volumen`), so they change without a new app, and are kept
 * on the TV for when the feed is not there yet.
 *
 *   Volumen.antes(fn)     fn once she can be heard, or after TOPE_MS: a TV that doesn't answer never leaves her silent
 *   Volumen.despues()     she ended
 *   Volumen.suelta()      she ended and something else takes the volume now (the alarm)
 *   Volumen.mas/menos(fn) «habla más fuerte», «habla más bajo»: it stays there, and never under the minimum
 */
(function () {
  'use strict';
  var GUARDADO = 'aurora.volumen', REGISTRO = 'aurora.volumenlog', TOPE_MS = 700, GRACIA_MS = 1500;
  // Provisional until each TV is calibrated with him.
  var aj = {minimo_dia: 20, minimo_noche: 20, noche_desde: '00:00', noche_hasta: '07:00', paso: 10, devolver: true};
  var subido = null;      // {de, mudo, a}: what it was before she raised it, and where she left it
  var espera = 0, hablando = 0;
  var cola = [], ocupada = false;

  function poner(n) {
    var k, ok = {};
    if (!n || typeof n !== 'object') return;
    for (k in aj) if (aj.hasOwnProperty(k)) ok[k] = aj[k];
    for (k in {minimo_dia: 1, minimo_noche: 1, paso: 1}) if (typeof n[k] === 'number' && n[k] >= 1 && n[k] <= 100) ok[k] = n[k];
    for (k in {noche_desde: 1, noche_hasta: 1}) if (/^([01]\d|2[0-3]):[0-5]\d$/.test(n[k])) ok[k] = n[k];
    if (typeof n.devolver === 'boolean') ok.devolver = n.devolver;
    aj = ok;
    try { localStorage.setItem(GUARDADO, JSON.stringify(aj)); } catch (e) {}
  }
  try { poner(JSON.parse(localStorage.getItem(GUARDADO) || 'null')); } catch (e) {}

  function minimo() {
    var d = new Date(), h = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    var a = aj.noche_desde, b = aj.noche_hasta, noche = a <= b ? h >= a && h < b : h >= a || h < b;
    return noche ? aj.minimo_noche : aj.minimo_dia;
  }
  /** What happened, the last 30, to see on the TV. */
  function anota(que, v) {
    try {
      var l = JSON.parse(localStorage.getItem(REGISTRO) || '[]');
      l.push({t: Date.now(), que: que, vol: v ? v.vol : null, mudo: v ? v.mudo : null});
      localStorage.setItem(REGISTRO, JSON.stringify(l.slice(-30)));
    } catch (e) {}
  }

  // MARK: - Each TV's way: leer(fn({vol, mudo} or null)), a(vol, fn), mudo(on, fn)

  function android() {
    var A = window.FmtvAndroid;
    return {
      leer: function (fn) {
        var v = null;
        try { v = {vol: A.volumen(), mudo: !!A.silencio()}; } catch (e) {}
        fn(v && v.vol >= 0 ? v : null);
      },
      a: function (vol, fn, sube) { try { if (sube) A.volumenMinimo(vol); else A.volumenA(vol); } catch (e) {} fn(); },
      mudo: function (on, fn) { try { A.silencioA(on); } catch (e) {} fn(); }
    };
  }
  // LG documents setMuted, volumeUp and volumeDown for apps. getVolume answers but is not documented, and setVolume may
  // not be there: after it the volume is read again, and what is missing goes one step at a time.
  function lg() {
    function pide(metodo, p, fn) {
      var b = new window.PalmServiceBridge(), hecho = false, t = setTimeout(function () { fin(null); }, 1500);
      function fin(j) { if (hecho) return; hecho = true; clearTimeout(t); fn(j && j.returnValue !== false ? j : null); }
      b.onservicecallback = function (s) { var j = null; try { j = JSON.parse(s); } catch (e) {} fin(j); };
      try { b.call('luna://com.webos.audio/' + metodo, JSON.stringify(p)); } catch (e) { fin(null); }
    }
    function leer(fn) {
      pide('getVolume', {}, function (j) {
        var s = (j && j.volumeStatus) || j || {}, m = s.muteStatus !== undefined ? s.muteStatus : s.muted !== undefined ? s.muted : s.mute;
        fn(typeof s.volume === 'number' && s.volume >= 0 ? {vol: s.volume, mudo: m === true} : null);
      });
    }
    function a(vol, fn) {
      var antes = -1, quieto = 0;
      function paso() {
        leer(function (v) {
          if (!v || v.vol === vol) { fn(); return; }
          if (v.vol === antes && ++quieto >= 3) { fn(); return; }   // it doesn't move any more
          if (v.vol !== antes) quieto = 0;
          antes = v.vol;
          pide(v.vol < vol ? 'volumeUp' : 'volumeDown', {}, paso);
        });
      }
      pide('setVolume', {volume: vol}, paso);
    }
    return {leer: leer, a: a, mudo: function (on, fn) { pide('setMuted', {muted: on}, function () { fn(); }); }};
  }
  var tele = window.FmtvAndroid && typeof window.FmtvAndroid.volumenMinimo === 'function' ? android() : window.PalmServiceBridge ? lg() : null;

  // MARK: - One thing at a time

  function sigue() {
    if (ocupada || !cola.length) return;
    ocupada = true;
    cola.shift()(function () { ocupada = false; sigue(); });
  }
  function luego(f) { if (tele) { cola.push(f); sigue(); } }

  function asegura(fin) {
    tele.leer(function (v) {
      var min = minimo();
      if (!v) {   // the TV doesn't say: only the silence can go without guessing
        tele.mudo(false, function () { anota('sin lectura', null); fin(); });
        return;
      }
      if (!v.mudo && v.vol >= min) { fin(); return; }
      var era = {de: v.vol, mudo: v.mudo, a: v.vol};
      function mira() {
        tele.leer(function (w) {
          if (w) era.a = w.vol;
          if (!subido) subido = era; else subido.a = era.a;
          anota(w && !w.mudo && w.vol >= min ? 'al mínimo' : 'no subió', w);
          fin();
        });
      }
      function sube(vol) { if (vol < min) tele.a(min, mira, true); else mira(); }
      if (!v.mudo) { sube(v.vol); return; }
      // Muted, some TVs say 0: the real number shows once the silence is off.
      tele.mudo(false, function () {
        tele.leer(function (w) { if (w) era.de = w.vol; sube(era.de); });
      });
    });
  }
  function devuelve(fin) {
    var s = subido;
    subido = null;
    if (!s || !aj.devolver) { fin(); return; }
    tele.leer(function (v) {
      if (!v || v.mudo || v.vol !== s.a) { fin(); return; }   // someone moved it: theirs
      function calla() { if (s.mudo) tele.mudo(true, listo); else listo(); }
      function listo() { anota('devuelto', {vol: s.de, mudo: s.mudo}); fin(); }
      if (s.de !== s.a) tele.a(s.de, calla); else calla();
    });
  }

  function antes(fn) {
    var hecho = false, t = 0;
    function ya() { if (hecho) return; hecho = true; clearTimeout(t); fn(); }
    clearTimeout(espera);
    hablando++;
    if (!tele) { ya(); return; }
    t = setTimeout(ya, TOPE_MS);
    luego(function (fin) { asegura(function () { fin(); ya(); }); });
  }
  function despues() {
    var n = hablando;
    clearTimeout(espera);
    espera = setTimeout(function () { luego(function (fin) { if (n === hablando) devuelve(fin); else fin(); }); }, GRACIA_MS);
  }
  function suelta() {
    clearTimeout(espera);
    luego(devuelve);
  }
  function mueve(signo, fn) {
    luego(function (fin) {
      function listo() { fin(); if (fn) fn(); }
      tele.leer(function (v) {
        if (!v) { listo(); return; }
        var min = minimo(), va = signo > 0 ? Math.min(100, Math.max(v.vol, min) + aj.paso) : v.vol <= min ? v.vol : Math.max(min, v.vol - aj.paso);
        function pon() { anota(signo > 0 ? 'más fuerte' : 'más bajo', {vol: va, mudo: false}); if (va === v.vol) listo(); else tele.a(va, listo, va === min); }
        subido = null;   // he chose it: it stays
        if (v.mudo && signo > 0) tele.mudo(false, pon); else pon();
      });
    });
  }

  window.Volumen = {poner: poner, minimo: minimo, antes: antes, despues: despues, suelta: suelta,
    mas: function (fn) { mueve(1, fn); }, menos: function (fn) { mueve(-1, fn); }};
})();

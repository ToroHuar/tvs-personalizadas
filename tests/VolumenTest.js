/*
 * Aurora is always heard (web/volumen.js), on a pretend LG and a pretend Google TV: at 0, muted, low, loud, and when the
 * TV doesn't answer. Run by tools/test-web.sh.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
var CODE = fs.readFileSync(path.join(__dirname, '..', 'web', 'volumen.js'), 'utf8');
var AJ = {minimo_dia: 30, minimo_noche: 15, noche_desde: '00:00', noche_hasta: '07:00', paso: 10, devolver: true};

/** Time by hand: pasa(ms) runs what falls due. */
function reloj() {
  var t = 0, n = 0, q = [];
  return {
    set: function (f, ms) { q.push({id: ++n, at: t + (ms || 0), f: f}); return n; },
    clear: function (id) { q = q.filter(function (x) { return x.id !== id; }); },
    pasa: function (ms) {
      var fin = t + ms;
      for (;;) {
        var x = q.filter(function (y) { return y.at <= fin; }).sort(function (a, b) { return a.at - b.at || a.id - b.id; })[0];
        if (!x) break;
        q.splice(q.indexOf(x), 1);
        t = x.at;
        x.f();
      }
      t = fin;
    }
  };
}
function pagina(ventana, hora, guardado) {
  var r = reloj(), store = guardado || {};
  function Fecha() { this.getHours = function () { return hora === undefined ? 12 : hora; }; this.getMinutes = function () { return 0; }; }
  Fecha.now = function () { return 0; };
  var box = {window: ventana, Date: Fecha, setTimeout: r.set, clearTimeout: r.clear, localStorage: {
    getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = v; }}};
  ventana.PalmServiceBridge && (ventana.PalmServiceBridge.reloj = r);
  vm.runInNewContext(CODE, box, {filename: 'web/volumen.js'});
  return {V: ventana.Volumen, pasa: r.pasa, store: store};
}
/** An LG: tv.vol, tv.mudo; what it knows how to do and how it answers are options. */
function lg(tv) {
  tv.llamadas = [];
  function Bridge() {}
  Bridge.prototype.call = function (uri, p) {
    var me = this, m = uri.replace('luna://com.webos.audio/', ''), out = {returnValue: true};
    p = JSON.parse(p);
    tv.llamadas.push(m);
    if (tv.calla) return;   // never answers
    Bridge.reloj.set(function () {
      if (m === 'getVolume') {
        if (tv.sinLeer) out = {returnValue: false};
        else if (tv.nuevo) out.volumeStatus = {volume: tv.vol, muteStatus: tv.mudo};
        else { out.volume = tv.vol; out.muted = tv.mudo; }
      } else if (m === 'setMuted') tv.mudo = p.muted;
      else if (m === 'setVolume') { if (tv.sinPoner) out = {returnValue: false}; else tv.vol = p.volume; }
      else if (tv.fijo) out = {returnValue: true};
      else if (m === 'volumeUp') tv.vol++;
      else if (m === 'volumeDown') tv.vol--;
      me.onservicecallback(JSON.stringify(out));
    }, 5);
  };
  return {PalmServiceBridge: Bridge};
}
/** A Google TV with 15 steps, which says 0 while muted. */
function android(tv) {
  tv.max = 15;
  return {FmtvAndroid: {
    volumen: function () { return tv.mudo ? 0 : Math.round(tv.paso * 100 / tv.max); },
    volumenA: function (p) { tv.paso = Math.round(p * tv.max / 100); },
    volumenMinimo: function (p) { tv.paso = Math.max(tv.paso, Math.ceil(p * tv.max / 100)); },
    silencio: function () { return tv.mudo; },
    silencioA: function (on) { tv.mudo = on; }
  }};
}
/** She speaks for a second: what the TV was at when she started, and at the end. */
function habla(p, tv, campo) {
  var al = null;
  p.V.antes(function () { al = {v: tv[campo], mudo: tv.mudo}; });
  p.pasa(1000);
  assert(al, 'she never spoke');
  p.V.despues();
  p.pasa(5000);
  return al;
}
var n = 0;
function caso(nombre, f) { try { f(); n++; } catch (e) { console.error('FAIL ' + nombre); throw e; } }

[{}, {nuevo: true}, {sinPoner: true}].forEach(function (forma) {
  function tv(vol, mudo) { var t = {vol: vol, mudo: mudo}; for (var k in forma) t[k] = forma[k]; return t; }
  var como = 'LG ' + JSON.stringify(forma) + ': ';
  [[0, false], [0, true], [12, true], [12, false], [60, true]].forEach(function (c) {
    caso(como + c, function () {
      var t = tv(c[0], c[1]), p = pagina(lg(t));
      p.V.poner(AJ);
      assert.deepStrictEqual(habla(p, t, 'vol'), {v: Math.max(30, c[0]), mudo: false});
      assert.deepStrictEqual([t.vol, t.mudo], c, 'back to what it was');
    });
  });
  caso(como + 'loud is left alone', function () {
    var t = tv(45, false), p = pagina(lg(t));
    p.V.poner(AJ);
    assert.strictEqual(habla(p, t, 'vol').v, 45);
    assert(t.llamadas.every(function (m) { return m === 'getVolume'; }));
  });
});
[[0, false], [2, false], [2, true], [10, true], [0, true]].forEach(function (c) {
  caso('Google TV ' + c, function () {
    var t = {paso: c[0], mudo: c[1]}, p = pagina(android(t));
    p.V.poner(AJ);
    assert.deepStrictEqual(habla(p, t, 'paso'), {v: Math.max(5, c[0]), mudo: false});
    assert.deepStrictEqual([t.paso, t.mudo], c);
  });
});
caso('at night, the night minimum', function () {
  var t = {vol: 0, mudo: false}, p = pagina(lg(t), 3);
  p.V.poner(AJ);
  assert.strictEqual(habla(p, t, 'vol').v, 15);
});
caso('someone moves it while she speaks: theirs', function () {
  var t = {vol: 0, mudo: false}, p = pagina(lg(t));
  p.V.poner(AJ);
  p.V.antes(function () {}); p.pasa(500);
  t.vol = 50;
  p.V.despues(); p.pasa(5000);
  assert.strictEqual(t.vol, 50);
});
caso('two sentences in a row: not down between them, and back at the end', function () {
  var t = {vol: 3, mudo: true}, p = pagina(lg(t));
  p.V.poner(AJ);
  p.V.antes(function () {}); p.pasa(500); p.V.despues(); p.pasa(500);
  p.V.antes(function () {}); p.pasa(4000);
  assert.deepStrictEqual([t.vol, t.mudo], [30, false]);
  p.V.despues(); p.pasa(5000);
  assert.deepStrictEqual([t.vol, t.mudo], [3, true]);
});
caso('devolver off: it stays at the minimum', function () {
  var t = {vol: 0, mudo: false}, p = pagina(lg(t));
  p.V.poner({minimo_dia: 30, devolver: false});
  habla(p, t, 'vol');
  assert.strictEqual(t.vol, 30);
});
caso('a TV that never answers: she speaks anyway, soon', function () {
  var t = {vol: 0, mudo: true, calla: true}, p = pagina(lg(t)), dijo = 0;
  p.V.antes(function () { dijo++; });
  p.pasa(700);
  assert.strictEqual(dijo, 1);
  p.pasa(20000);
  assert.strictEqual(dijo, 1);
});
caso('a TV that won\'t say its volume: the silence goes, nothing is guessed', function () {
  var t = {vol: 4, mudo: true, sinLeer: true}, p = pagina(lg(t));
  habla(p, t, 'vol');
  assert.deepStrictEqual([t.vol, t.mudo], [4, false]);
  assert(/sin lectura/.test(p.store['aurora.volumenlog']));
});
caso('a volume that doesn\'t move (a sound bar): it ends, and it is written down', function () {
  var t = {vol: 0, mudo: false, sinPoner: true, fijo: true}, p = pagina(lg(t));
  habla(p, t, 'vol');
  assert(t.llamadas.length < 20);
  assert(/no subió/.test(p.store['aurora.volumenlog']));
});
caso('no TV (a browser): she speaks at once', function () {
  var p = pagina({}), dijo = 0;
  p.V.antes(function () { dijo++; });
  assert.strictEqual(dijo, 1);
  p.V.despues(); p.V.suelta(); p.V.mas(); p.pasa(5000);
});
caso('the alarm takes the volume from a greeting: the real one is back at once', function () {
  var t = {paso: 1, mudo: false}, p = pagina(android(t));
  p.V.poner(AJ);
  p.V.antes(function () {});
  assert.strictEqual(t.paso, 5);
  p.V.suelta();
  assert.strictEqual(t.paso, 1);
  t.paso = 9; p.pasa(5000);
  assert.strictEqual(t.paso, 9);
});
caso('louder and softer: they stay, and never under the minimum', function () {
  var t = {vol: 0, mudo: true}, p = pagina(lg(t)), avisos = 0;
  p.V.poner(AJ);
  p.V.antes(function () {}); p.pasa(500);
  p.V.mas(function () { avisos++; }); p.pasa(1000);
  p.V.despues(); p.pasa(5000);
  assert.deepStrictEqual([t.vol, t.mudo, avisos], [40, false, 1]);
  p.V.menos(); p.pasa(1000); assert.strictEqual(t.vol, 30);
  p.V.menos(); p.pasa(1000); assert.strictEqual(t.vol, 30);
  t.vol = 95; p.V.mas(); p.pasa(1000); assert.strictEqual(t.vol, 100);
});
caso('settings: kept for the next start, wrong ones ignored', function () {
  var t = {vol: 0, mudo: false}, p = pagina(lg(t));
  p.V.poner(AJ);
  p.V.poner({minimo_dia: 0, minimo_noche: '50', noche_desde: '25:00', paso: 900, devolver: 'no'});
  p.V.poner(null);
  assert.strictEqual(pagina(lg(t), 12, p.store).V.minimo(), 30);
  assert.strictEqual(pagina(lg(t)).V.minimo(), 20);   // never told: the provisional one
});
console.log('Volumen: ' + n + ' ok');

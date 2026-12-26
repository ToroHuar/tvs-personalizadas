/* Aurora: Despensa y Recetas en las dos teles (Tony, 2026-12-26). Lo abre aurora.js desde su botón de la fila.
 *
 * AuroraCocina.crear({sala, api, sonido, puede}) da {abrir, cerrar, abierta, tecla}. Todo se maneja con las flechas, OK y
 * Atrás, y con el puntero del Magic Remote. Los datos son de Aurora y pasan por la Razer (`api`): la despensa, la receta
 * que se cocina, los timers, lo que falta comer hoy y la música son los mismos en el celular y en las dos teles.
 * Solo ES5, como el resto de web/. */
(function () {
  'use strict';

  function crear(op) {
    var SALA = op.sala, raiz = document.createElement('div');
    raiz.id = 'cocina';
    document.body.appendChild(raiz);

    var COSAS = [], RECETAS = [], COSA = {}, D = null, M = null, est = {}, cant = {}, corrido = 0;
    var NOMBRE = {hay: 'Hay', poco: 'Queda poco', falta: 'Falta'};
    var CUANDO = {primera: 'Primera comida', almuerzo: 'Almuerzo', cena: 'Cena', todo: 'Todo el día'};
    var ALEXA = {'alexa-sala': 'Alexa de la sala', 'alexa-cuarto': 'Alexa del cuarto'};

    // MARK: - Ayudas

    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function el(cls, dentro, html, tag) { var e = document.createElement(tag || 'div'); e.className = cls; if (html) e.innerHTML = html; if (dentro) dentro.appendChild(e); return e; }
    function caja(e, x, y, w, h) { e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; if (h) e.style.height = h + 'px'; return e; }
    function cada(lista, f) { for (var i = 0; i < lista.length; i++) f(lista[i], i); }
    function lista(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]; }
    function baja(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
    function mil(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/, ' '); }
    function media(n) { return n % 1 ? (n > 1 ? Math.floor(n) : '') + '½' : String(n); }
    function reloj2(s) {
      function dos(n) { return ('0' + n).slice(-2); }
      return s >= 3600 ? Math.floor(s / 3600) + ':' + dos(Math.floor(s / 60) % 60) + ':' + dos(s % 60) : Math.floor(s / 60) + ':' + dos(s % 60);
    }
    function borde(e, w, h) {
      e.insertAdjacentHTML('beforeend', '<svg class="borde"><path d="M20 .5H' + (w - 0.5) + 'V' + (h - 20) + 'L' + (w - 20) + ' ' + (h - 0.5) + 'H.5V20Z" fill="none" stroke="rgba(79,216,255,.42)"/><path d="M' + (w - 18) + ' 0H' + w + 'V18M0 ' + (h - 18) + 'V' + h + 'H18" fill="none" stroke="#bfefff" stroke-width="3"/></svg>');
    }
    /** Con el puntero: pasar por encima lo enfoca (`fija`) y un clic es OK. */
    var teclaOk = 0, clic = 0;
    /** Una pantalla que ya se va no recibe el puntero. (Con pointer-events habría que recalcular todo lo de adentro.) */
    function deAhora(e) { return !pend && vista && !vista.yendo && vista.contains(e); }
    function toca(e, fija) {
      e.className += ' toca';
      e.onmouseover = function () { if (deAhora(e) && fija() !== false) foco(); };
      e.onclick = function () { if (!deAhora(e) || Date.now() - teclaOk < 400) return; clic = Date.now(); fija(true); hace('ok'); };
    }

    // MARK: - Lo que se sabe

    /** Qué tiene de una receta. Lo que nunca se marcó no cuenta como que hay: se dice que falta revisarlo. */
    function tiene(r) {
      var o = {falta: [], poco: [], sin: [], total: 0}, papas = D && D.despensa.modo === 'papas';
      cada(r.ingredientes, function (i) {
        if (i.opcional || (papas && COSA[i.cosa].deLaCasa)) return;
        o.total++;
        var e = est[i.cosa];
        if (e !== 'hay') o[e || 'sin'].push(baja(COSA[i.cosa].corto));
      });
      o.listo = o.total - o.falta.length - o.sin.length;
      o.sale = !o.falta.length && !o.sin.length;
      return o;
    }
    function dicho(t) {
      if (t.falta.length) return ['falta', t.falta.length < 3 ? 'Te falta ' + lista(t.falta) : 'Te faltan ' + t.falta.length + ' cosas'];
      if (t.sin.length) return ['sin', 'Falta revisar ' + (t.sin.length < 3 ? lista(t.sin) : t.sin.length + ' cosas')];
      return t.poco.length ? ['poco', t.poco.length > 1 ? 'Te alcanza; queda poco de ' + t.poco.length + ' cosas' : 'Te alcanza; queda poco: ' + t.poco[0]] : ['hay', 'Tienes todo'];
    }
    function marcadas() { var n = 0; cada(COSAS, function (c) { if (est[c.id]) n++; }); return n; }
    function sinRevisar() { return COSAS.filter(function (x) { return !est[x.id]; }); }
    function recetaDe(id) { return RECETAS.filter(function (r) { return r.id === id; })[0]; }
    function corta(r) { return r.nombre.replace(/ con bistec| en crema de rocoto/, ''); }

    // los timers
    function ahora() { return Date.now() + corrido; }
    function quedan(t) { return t.fin ? Math.max(0, Math.ceil((Date.parse(t.fin) - ahora()) / 1000)) : t.quedan || 0; }
    function timerDe(id, cual) { return ((D && D.timers) || []).filter(function (t) { return t.receta === id && t.cual === cual; })[0]; }
    function delPaso(r, n) { var o = []; cada(r.timers || [], function (d, i) { if (d.paso === n) o.push({def: d, cual: i}); }); return o; }

    // lo que falta comer
    /** «faltan 105 g», «12 g de más», «listo». */
    function leFalta(meta, va, unidad) { var f = Math.round(meta - va); return f > 0 ? (f === 1 ? 'falta ' : 'faltan ') + mil(f) + unidad : f < 0 ? mil(-f) + unidad + ' de más' : 'listo'; }
    /** Las kcal que quedan, contra el rango de su meta. */
    function kcalQuedan(p, extra) {
      var a = p.meta.kcal[0] - p.comido.kcal - (extra || 0), b = p.meta.kcal[1] - p.comido.kcal - (extra || 0);
      return b < 0 ? mil(-b) + ' kcal de más' : a <= 0 ? 'meta cumplida' : 'quedan ' + mil(a) + ' a ' + mil(b);
    }

    // MARK: - El marco que no se mueve

    var luz = el('ab luz', raiz), arriba = el('ab', raiz), hora = el('ab hora', raiz), corren = el('ab corren', raiz), vista = null;
    var sono = el('ab sono', raiz), aviso = el('ab aviso corte', raiz), avisoT = 0;
    var abierta = false, sonando = null;
    function pintaHora() { var d = new Date(); hora.textContent = op.hora || d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
    function di(t) { aviso.textContent = t; aviso.className = 'ab aviso corte on'; clearTimeout(avisoT); avisoT = setTimeout(function () { aviso.className = 'ab aviso corte'; }, 4200); }

    var S = {en: 'despensa', tab: 0, arriba: false, col: 0, i: 0, op: 0, re: 0, receta: null, n: 0, id: '', num: null, cola: null, chip: 0, cual: 0, musica: '', comio: [0, 0, 0], deReceta: false};
    var TABS = ['Despensa', 'Qué cocino', 'Recetas', 'Hoy', 'Música'], VISTA = ['despensa', 'cocino', 'recetas', 'hoy', 'musica'];
    var tabs = el('ab tabs', arriba), sobre = el('sobre', tabs), raya = el('raya', tabs), titulo = el('ab titulo', arriba), fichas = [], anchos = null;
    cada(TABS, function (t, i) {
      var e = el('tab toca', tabs, t); fichas.push(e);
      e.onclick = function () { clic = Date.now(); if (i !== S.tab) { S.arriba = true; tab(i - S.tab); } };
    });
    function pon(e, cls) { if (e.className !== cls) e.className = cls; }
    /** Las tres partes, o el título de una pantalla de adentro. La raya y la luz de la pestaña se deslizan. */
    function cabeza(texto) {
      if (ensayo) { vista.titulo = texto; return; }
      if (texto) titulo.textContent = texto;
      pon(titulo, 'ab titulo' + (texto ? ' ve' : '')); pon(tabs, 'ab tabs' + (texto ? '' : ' ve'));
      if (texto) return;
      if (!anchos) anchos = fichas.map(function (e) { return [e.offsetLeft, e.offsetWidth]; });
      var a = anchos[S.tab];
      cada(fichas, function (e, i) { pon(e, 'tab toca' + (i === S.tab ? ' es' : '')); });
      raya.style.transform = 'translateX(' + (a[0] + 24) + 'px) scaleX(' + (a[1] - 48) / 100 + ')';
      sobre.style.transform = 'translateX(' + a[0] + 'px) scaleX(' + a[1] / 100 + ')'; sobre.style.opacity = S.arriba ? 1 : 0;
    }
    var pieE = el('ab pie', raiz), pieH = '';
    function pie(que, teclas) {
      if (ensayo) return;
      var h = '<div class="que">' + que + '</div><div class="teclas">' + teclas.map(function (t) { return '<kbd>' + t[0] + '</kbd>' + t[1]; }).join('') + '</div>';
      if (h !== pieH) pieE.innerHTML = pieH = h;
    }
    var ARRIBA = [['◀ ▶', 'cambiar'], ['▼', 'entrar'], ['Atrás', 'salir']];

    // MARK: - De una pantalla a otra
    //
    // Medido en la LG (2026-12-26): el tirón no era la animación, era el trabajo que caía encima de ella. Cada cambio armaba
    // la pantalla de cero (~100 ms) y volvía a abrir las fotos (hasta 118 ms, y otros tantos para subirlas): el primer cuadro
    // nuevo podía tardar 378 ms. Por eso ahora: 1) lo que puede venir después (las partes vecinas, la receta en foco, el
    // paso siguiente) se arma antes, con la tele quieta, y espera fuera de la vista; 2) lo que no se puede tener listo se
    // arma cuando la pantalla vieja ya empezó a irse; 3) al cambiar solo se mueven capas ya dibujadas (transform y
    // opacity); 4) los anillos giran recién cuando todo se asentó.
    // Una tecla nueva cambia el destino de lo que se está moviendo: nada se pone en cola.
    var ensayo = false, listas = [], pend = null, lugar = null, asienta = 0, SE_VA = 480;
    /** Dónde queda una pantalla: qué tan adentro, y cuál es entre sus vecinas. */
    function donde() {
      var t = VISTA.indexOf(S.en === 'vacia' ? 'despensa' : S.en);
      if (S.en === 'cocinar') return [1, S.n];
      if (S.en === 'marcar') return [1, S.cola ? -S.cola.length : 0];
      if (S.en === 'timer' || (S.en === 'musica' && S.deReceta)) return [2, 0];
      return S.en === 'sabe' ? [1, 0] : [0, t];
    }
    /** Por dónde entra la nueva y por dónde se va la vieja. */
    function rumbo(a, b) {
      if (!a || (a[0] === b[0] && a[1] === b[1])) return ['igual', 'igual'];
      if (a[0] !== b[0]) return b[0] > a[0] ? ['hondo', 'cerca'] : ['cerca', 'hondo'];
      return b[1] > a[1] ? ['der', 'izq'] : ['izq', 'der'];
    }
    /** El siguiente cuadro; con la app tapada no hay cuadros, y sigue igual. */
    function cuadro(f) { var ya = false; function v() { if (!ya) { ya = true; f(); } } requestAnimationFrame(v); setTimeout(v, 120); }
    function quita(v) { if (v.parentNode) v.parentNode.removeChild(v); }
    function guardada(v) { for (var i = 0; i < listas.length; i++) if (listas[i] && listas[i].v === v) return true; return false; }
    function seVa(v, cls) {
      if (!v) return;
      v.yendo = true; pon(v, 'ab vista sale ' + cls + (/ viva/.test(v.className) ? ' viva' : ''));
      clearTimeout(v.t);
      v.t = setTimeout(function () { if (!v.yendo) return; if (guardada(v)) { v.yendo = false; pon(v, 'ab vista lejos'); } else quita(v); }, SE_VA);
    }
    function llegaYa(v) { v.yendo = false; clearTimeout(v.t); pon(v, 'ab vista aqui'); quieta(); }
    /** Todo lo que puede esperar a que nada se mueva: que giren los anillos y armar lo que puede venir. */
    function quieta() {
      clearTimeout(asienta);
      asienta = setTimeout(function sigue() {
        if (!abierta || pend || !vista) return;
        if (!/ viva/.test(vista.className)) { pon(vista, 'ab vista aqui viva'); asienta = setTimeout(sigue, 120); return; }
        if (document.hidden) return;
        var quiero = vecinas(), t, d, k;
        for (k in previas) if (!quiero.some(function (q) { return clave(q) === k; })) { quita(previas[k]); delete previas[k]; }
        for (k = 0; k < quiero.length; k++) if (!previas[clave(quiero[k])]) { preve(quiero[k]); asienta = setTimeout(sigue, 120); return; }
        if (S.en === 'cocinar') { cada(listas, function (c) { if (c) quita(c.v); }); listas = []; return; }   // cocinando no hacen falta
        if (S.deReceta || VISTA.indexOf(S.en) < 0 && S.en !== 'vacia') return;
        for (d = 1; d < TABS.length; d++) for (k = -1; k < 2; k += 2) {
          t = S.tab + d * k;
          if (t >= 0 && t < TABS.length && !vale(t)) { prepara(t); asienta = setTimeout(sigue, 160); return; }
        }
      }, vista && / viva/.test(vista.className) ? 380 : 600);
    }
    var previas = {};
    function clave(q) { return q.en + '|' + (q.en === 'cocinar' ? q.receta.id + '|' + q.n : q.id); }
    /** Lo que abre un OK desde aquí, y en la cocina también el paso anterior. */
    function vecinas() {
      if (S.arriba) return [];
      if (S.en === 'recetas') return [{en: 'cocinar', receta: RECETAS[S.re], n: 0}];
      if (S.en === 'cocino') return [{en: 'cocinar', receta: orden[S.op].r, n: 0}];
      if (S.en === 'despensa' && S.col < 3) return [{en: 'marcar', id: porCol[S.col][S.i].id}];
      if (S.en !== 'cocinar') return [];
      var o = []; if (S.n <= S.receta.pasos.length) o.push({en: 'cocinar', receta: S.receta, n: S.n + 1}); if (S.n) o.push({en: 'cocinar', receta: S.receta, n: S.n - 1}); return o;
    }
    function preve(q) { ensaya(function () { S.en = q.en; if (q.receta) { S.receta = q.receta; S.n = q.n; } else { S.id = q.id; S.cola = null; } }, q.en, function () { previas[clave(q)] = vista; vista.s = {chip: S.chip, num: S.num, op: S.op, comio: S.comio}; }); }
    /** La lista de recetas recuerda en cuál se quedó: si cambió, la que estaba armada no sirve. */
    function vale(t) { var c = listas[t]; return c && (t !== 2 || c.re === S.re) ? c : null; }
    var COPIA = ['en', 'tab', 'arriba', 'col', 'i', 'op', 'deReceta'], TODO = COPIA.concat(['receta', 'n', 'id', 'cola', 'chip', 'num', 'comio']);
    function anota(t) { if (listas[t] && listas[t].v !== vista) quita(listas[t].v); var c = listas[t] = {v: vista, re: S.re, s: {}}; cada(COPIA, function (k) { c.s[k] = S[k]; }); }
    /** Arma una pantalla sin mostrarla: `antes` pone el estado con el que se llega a ella, `luego` la guarda. */
    function ensaya(antes, en, luego) {
      var v0 = vista, s0 = {};
      cada(TODO, function (k) { s0[k] = S[k]; });
      ensayo = true;
      try { antes(); DIBUJA[en](); luego(); }
      finally { ensayo = false; vista = v0; cada(TODO, function (k) { S[k] = s0[k]; }); }
    }
    function prepara(t) { ensaya(function () { S.tab = t; S.i = S.op = S.col = 0; S.deReceta = false; S.arriba = true; S.en = VISTA[t]; }, VISTA[t], function () { anota(t); }); }
    /** Cambió un dato: lo que estaba armado ya no vale. */
    function suelta() { cada(listas, function (c) { if (c && c.v !== vista && !c.v.yendo) quita(c.v); }); listas = []; for (var k in previas) quita(previas[k]); previas = {}; if (abierta) quieta(); }
    function ponLuz(l) { luz.style.transform = 'translate(' + (l[0] - 750) + 'px,' + (l[1] - 750) + 'px)'; }

    /** El plato que manda en la pantalla: viaja de una a otra en vez de borrarse. */
    function principal() { return !vista || S.arriba ? null : S.en === 'cocinar' ? vista.querySelector('.nucleo') : S.en === 'recetas' ? vista.querySelector('.ficha .nucleo') : S.en === 'cocino' ? vista.querySelector('.opcion.on .nucleo') : null; }
    function sitio(e) { var r = raiz.getBoundingClientRect(), a = e.getBoundingClientRect(), z = r.width / 1920 || 1; return [(a.left - r.left) / z, (a.top - r.top) / z, a.width / z]; }
    function hasta(a, b) { return 'translate(' + (a[0] - b[0]).toFixed(1) + 'px,' + (a[1] - b[1]).toFixed(1) + 'px) scale(' + (a[2] / b[2]).toFixed(4) + ')'; }

    /** ¿Sigue siendo la pantalla a la que se va? Con teclas seguidas pudo empezar a irse antes de llegar. */
    function sigue(v) { return vista === v && !v.yendo; }
    /** Una pantalla nueva, vacía. La vieja se va hacia un lado o hacia el fondo; la nueva entra cuando ya está dibujada. */
    function nueva(lx, ly) {
      var va = el('ab vista lejos');
      raiz.insertBefore(va, sono); va.luz = [lx, ly];
      if (ensayo) { vista = va; return; }
      var aqui = donde(), r = pend ? pend.r : rumbo(lugar, aqui), de = pend && pend.plato, vieja = vista;
      if (!pend) seVa(vieja, r[1]);
      lugar = aqui; vista = va; ponLuz(va.luz); pon(va, 'ab vista ya ' + (de ? 'igual' : r[0]));
      cuadro(function () {
        if (!sigue(va)) return;
        if (de) vuela(de, va, r); else cuadro(function () { if (sigue(va)) llegaYa(va); });
      });
    }
    /** El plato viaja: el de la pantalla nueva sale del sitio del viejo, o el viejo va al sitio que tendrá. */
    function vuela(de, va, r) {
      var n = principal(), lista = va.querySelector('.cuerpo');
      if (!n) return llegaYa(va);
      var b = sitio(n), a = de.sitio;
      if (lista) {   // hacia adentro, o entre pasos: el plato queda en su propia capa y lo demás entra solo
        pon(lista, 'cuerpo ya ' + r[0]); n.style.transition = 'none'; n.style.transform = hasta(a, b); n.style.transformOrigin = '0 0';
        if (!de.igual) n.style.opacity = 0;
        if (de.e) de.e.style.opacity = de.igual ? 0 : '';
        pon(va, 'ab vista ya aqui');
      } else {   // hacia afuera: el que se va es el que viaja
        if (de.e) { de.e.style.transformOrigin = '0 0'; de.e.style.transform = hasta(b, a); }
        return llegaYa(va);
      }
      window.getComputedStyle(n).opacity; window.getComputedStyle(lista).opacity;   // que conste de dónde salen, o cambiarían de golpe
      pon(lista, 'cuerpo'); n.style.transition = ''; n.style.transform = ''; n.style.opacity = '';
      llegaYa(va);
    }
    /** Separa el plato de lo demás, para que cada uno sea una sola capa. */
    function aparta() { var c = el('cuerpo'), n = vista.querySelector('.nucleo'), e; while ((e = vista.firstChild)) { if (e === n) vista.removeChild(n); else c.appendChild(e); } vista.appendChild(c); if (n) { n.className += ' vuela'; vista.appendChild(n); } }
    function mueveFoco(x, y, w, h, si) { var f = vista.querySelector('.foco-caja'); f.style.width = w + 'px'; f.style.height = h + 'px'; f.style.transform = 'translate(' + x + 'px,' + y + 'px)'; f.style.opacity = si === false ? 0 : 1; }

    // Cada foto se abre una sola vez y queda ya recortada: abrirla de nuevo en cada pantalla costaba hasta 118 ms en la LG.
    var FOTO = {}, LADO = 464;
    function lienzo() { var c = document.createElement('canvas'); c.width = c.height = LADO; return c; }
    function abreFoto(im, url, tam, pos) {
      try {
        var c = lienzo(), x = c.getContext('2d', {willReadFrequently: true}), w = LADO * parseFloat(tam) / 100, h = w * im.naturalHeight / im.naturalWidth, q = pos.split(' ');
        x.beginPath(); x.arc(LADO / 2, LADO / 2, LADO / 2, 0, 7); x.clip();
        x.drawImage(im, (LADO - w) * parseFloat(q[0]) / 100, (LADO - h) * parseFloat(q[1]) / 100, w, h);
        FOTO[url] = c;
      } catch (e) {}
    }
    function copiaFoto(f, dentro) { var c = lienzo(); c.getContext('2d', {willReadFrequently: true}).drawImage(f, 0, 0); c.style.width = c.style.height = '100%'; c.style.display = 'block'; dentro.appendChild(c); }

    function encuadre(r) { return r.id === 'revuelto-toro' ? ['102%', '50% 45%'] : ['106%', '50% 53%']; }

    /** El núcleo: el plato (o la brasa de Aurora) y un anillo de `de` tramos con `van` encendidos; con `aro`, uno solo que se llena. */
    function nucleo(dentro, d, r, de, van, color, texto, aro) {
      var n = el('nucleo', dentro), s = '', i, R = 47, hueco = de > 1 ? Math.min(5, 60 / de) : 0, paso = 360 / de, rayas = '';
      n.style.width = n.style.height = d + 'px';
      function p(a, q) { a = (a - 90) * Math.PI / 180; return (50 + q * Math.cos(a)).toFixed(2) + ' ' + (50 + q * Math.sin(a)).toFixed(2); }
      if (aro) {
        s = '<circle cx="50" cy="50" r="47" fill="none" stroke="rgba(79,216,255,.2)" stroke-width="1.1"/><circle class="aro" cx="50" cy="50" r="47" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="295.3" stroke-dashoffset="' + 295.3 * (1 - van) + '" transform="rotate(-90 50 50)"/>';
      } else for (i = 0; i < de; i++) {
        var a = i * paso + hueco / 2, b = de === 1 ? 359.9 : (i + 1) * paso - hueco / 2;
        s += '<path d="M' + p(a, R) + 'A' + R + ' ' + R + ' 0 ' + (b - a > 180 ? 1 : 0) + ' 1 ' + p(b, R) + '" fill="none" stroke="' + (i < van ? color : 'rgba(79,216,255,.2)') + '" stroke-width="' + (i < van ? 1.9 : 1.1) + '"/>';
      }
      for (i = 0; i < 72; i++) rayas += 'M' + p(i * 5, 42.6) + 'L' + p(i * 5, i % 6 ? 43.6 : 44.6);
      if (r && r.plato) {
        var pl = el('plato', n), z = encuadre(r);
        caja(pl, d * 0.1, d * 0.1, d * 0.8, d * 0.8);
        if (FOTO[r.plato]) copiaFoto(FOTO[r.plato], pl); else { pl.style.backgroundImage = 'url(' + r.plato + ')'; pl.style.backgroundSize = z[0] + ' auto'; pl.style.backgroundPosition = z[1]; }
      } else caja(el('brasa', n), d * 0.14, d * 0.14, d * 0.72, d * 0.72);
      n.insertAdjacentHTML('beforeend', '<svg class="gira" viewBox="0 0 100 100"><path d="' + rayas + '" stroke="rgba(143,220,255,.5)" stroke-width=".3"/></svg><svg class="gira r" viewBox="0 0 100 100"><path d="M' + p(20, 49.6) + 'A49.6 49.6 0 0 1 ' + p(70, 49.6) + 'M' + p(200, 49.6) + 'A49.6 49.6 0 0 1 ' + p(232, 49.6) + '" fill="none" stroke="rgba(143,220,255,.6)" stroke-width=".4"/></svg><svg viewBox="0 0 100 100">' + s + '</svg>');
      if (texto) el('dentro', n, texto);
      return n;
    }

    // MARK: - Despensa

    var COLS = [['hay', 84, 860, 720, 2], ['poco', 970, 420, 560, 1], ['falta', 1416, 420, 720, 1]], A = 74, porCol = [[], [], []];
    function despensa() {
      porCol = COLS.map(function (c) { return COSAS.filter(function (x) { return est[x.id] === c[0]; }); });
      var n = sinRevisar().length;
      if (n === COSAS.length) return vacia();
      S.en = 'despensa';
      nueva(500, 560); cabeza();
      cada(COLS, function (c, k) {
        var p = caja(el('ab col' + k, vista), c[1], 190, c[2], c[3]);
        caja(el('ab panel corte', p), 0, 0, c[2], c[3]); borde(p, c[2], c[3]);
        el('col-tit ' + c[0], p, '<b>' + porCol[k].length + '</b>' + NOMBRE[c[0]]).style.position = 'relative';
        var r = el('rollo', el('ventana', p)), w = (c[2] - 24) / c[4];
        caja(el('ab foco-caja', r), 0, 0).style.opacity = 0;
        cada(porCol[k], function (x, i) {
          var e = el('cosa', r, esc(x.corto) + (cant[x.id] ? '<em>' + cant[x.id] + '</em>' : ''));
          e.setAttribute('data-i', i);
          caja(e, 12 + (i % c[4]) * w, Math.floor(i / c[4]) * A, w);
          toca(e, function () { S.arriba = false; S.col = k; S.i = i; });
        });
        el('ab mas', p);
        if (!porCol[k].length) el('nada', p, c[0] === 'falta' ? (n ? 'Nada marcado como falta.' : 'Nada. Estás completo.') : 'Nada por ahora.');
      });
      if (n) {
        var s = caja(el('ab colsin', vista), 970, 776, 420, 134);
        caja(el('ab panel corte', s), 0, 0, 420, 134); borde(s, 420, 134);
        el('col-tit sin', s, '<b>' + n + '</b>Sin revisar').style.position = 'relative';
        toca(s, function () { S.arriba = false; S.col = 3; });
      }
      focoDespensa();
    }
    function focoDespensa() {
      if (S.col === 3 && !sinRevisar().length) S.col = 0;
      if (S.col < 3 && !porCol[S.col].length) S.col = [0, 1, 2].filter(function (k) { return porCol[k].length; })[0];
      cada(COLS, function (c, k) {
        var p = vista.querySelector('.col' + k), r = p.querySelector('.rollo'), f = p.querySelector('.foco-caja'), on = !S.arriba && S.col === k, w = (c[2] - 24) / c[4];
        var caben = Math.floor((c[3] - 138) / A), filas = Math.ceil(porCol[k].length / c[4]);
        if (on) S.i = Math.min(S.i, porCol[k].length - 1);
        var fila = on ? Math.floor(S.i / c[4]) : 0, y0 = Math.max(0, Math.min(filas - caben, fila - caben + 2));
        r.style.transform = 'translateY(' + -y0 * A + 'px)';
        f.style.opacity = on ? 1 : 0;
        if (on) { f.style.width = w - 10 + 'px'; f.style.height = A + 'px'; f.style.transform = 'translate(' + (12 + (S.i % c[4]) * w) + 'px,' + fila * A + 'px)'; }
        cada(p.querySelectorAll('.cosa'), function (e, i) { var q = Math.floor(i / c[4]); var ve = q < y0 - 1 || q > y0 + caben ? 'hidden' : ''; pon(e, 'cosa toca' + (on && i === S.i ? ' on' : '')); if (e.style.visibility !== ve) e.style.visibility = ve; });
        var mas = porCol[k].length - (y0 + caben) * c[4];
        p.querySelector('.mas').textContent = mas > 0 ? '▼ ' + mas + ' más' : y0 ? '▲ arriba' : '';
      });
      var s = vista.querySelector('.colsin'), ens = S.col === 3 && !S.arriba;
      if (s) { s.style.transition = 'transform 260ms'; s.style.transform = ens ? 'scale(1.05)' : ''; s.querySelector('.panel').style.background = ens ? 'linear-gradient(160deg, rgba(79,216,255,.40), rgba(12,60,94,.9))' : ''; }
      if (S.arriba) return pie('Elige una parte', ARRIBA);
      if (S.col === 3) return pie('Lo que todavía no marcaste', [['OK', 'revisar'], ['Atrás', 'arriba']]);
      var x = porCol[S.col][S.i], en = RECETAS.filter(function (r) { return r.ingredientes.some(function (g) { return g.cosa === x.id; }); });
      pie('<b>' + esc(x.corto) + '</b> · ' + (en.length > 1 ? 'va en ' + en.length + ' recetas' : en.length ? 'va en ' + esc(en[0].nombre.split(' ').slice(0, 2).join(' ')) : 'por semana: ' + esc(x.porSemana.split(/[(,]/)[0].trim())), [['◀ ▶ ▲ ▼', 'moverte'], ['OK', 'cambiar'], ['Atrás', 'arriba']]);
    }
    function vacia() {
      S.en = 'vacia'; nueva(400, 540); cabeza();
      caja(nucleo(vista, 560, null, COSAS.length, 0, '#4fd8ff', '<div class="num" style="font-size:180px">0</div><div class="de">de ' + COSAS.length + '</div>'), 120, 240);
      var c = el('ab centro', vista, '<h1>Todavía no sé qué hay en casa</h1><p>Te pregunto cosa por cosa: hay, queda poco o falta. Puedes parar cuando quieras y seguir después.</p>');
      toca(el('boton corte', c, 'Empezar a revisar'), function () { S.arriba = false; });
      focoVacia();
    }
    function focoVacia() { pie(S.arriba ? 'Elige una parte' : 'Las recetas ya se pueden ver', S.arriba ? ARRIBA : [['OK', 'empezar'], ['▲', 'arriba']]); }
    function revisa() { S.cola = sinRevisar(); S.id = S.cola[0].id; S.arriba = false; ir('marcar'); }

    /** Una cosa: hay, queda poco o falta, y cuántas si se cuentan. Con cola (sin revisar) pasa sola a la siguiente. */
    function marcar() {
      var x = COSA[S.id]; nueva(960, 420); cabeza(S.cola ? 'Revisando la despensa' : 'Despensa');
      S.op = Math.max(0, ['hay', 'poco', 'falta'].indexOf(est[S.id]));
      S.num = cant[x.id] === undefined ? null : cant[x.id];
      el('ab grande', vista, '<h1>' + esc(x.corto) + '</h1><p></p>');
      var o = el('ab opciones', vista);
      cada(['hay', 'poco', 'falta'], function (k, i) { var e = el('marca corte ' + k, o, NOMBRE[k]); e.style.left = i * 593 + 'px'; toca(e, function () { S.op = i; }); });
      focoMarcar();
    }
    function enciende(sel) { cada(vista.querySelectorAll(sel), function (e, i) { e.className = e.className.replace(' on', '') + (i === S.op ? ' on' : ''); }); }
    function focoMarcar() {
      var x = COSA[S.id];
      enciende('.marca');
      vista.querySelector('.grande p').innerHTML = (x.cantidad ? '<b style="color:#fff;font-weight:500">▲ ' + (S.num === null ? '¿cuántos?' : S.num + ' ' + esc(x.cantidad.unidad)) + ' ▼</b> · ' : '') + 'Por semana: ' + esc(x.porSemana);
      pie(S.cola ? 'Quedan <b>' + S.cola.length + '</b> por revisar' : 'Se ve igual en tu celular', (x.cantidad ? [['▲ ▼', 'cuántos']] : []).concat([['◀ ▶', 'elegir'], ['OK', 'guardar'], ['Atrás', S.cola ? 'parar' : 'volver']]));
    }
    function guarda() {
      var id = S.id, x = COSA[id], e = ['hay', 'poco', 'falta'][S.op], b = {id: id, estado: e};
      if (x.cantidad && e === 'falta') S.num = S.num === null ? null : 0;
      if (x.cantidad && S.num !== null) { b.cantidad = S.num; cant[id] = S.num; }
      est[id] = e;
      manda('despensa', b, function (r) { if (!r) { di('No lo pude guardar. Prueba de nuevo.'); refresca(); } });
      if (S.cola && S.cola.length > 1) { S.cola.shift(); S.id = S.cola[0].id; suelta(); return ir('marcar'); }
      S.cola = null; suelta(); ir('despensa');
    }

    // MARK: - Qué cocino

    var orden = [];
    function cocino() {
      orden = RECETAS.map(function (r) { return {r: r, t: tiene(r)}; }).sort(function (a, b) { return a.t.falta.length - b.t.falta.length || a.t.sin.length - b.t.sin.length || a.t.poco.length - b.t.poco.length; });
      var salen = orden.filter(function (o) { return o.t.sale; }).length;
      nueva(960, 520); cabeza();
      el('ab frase', vista, !marcadas() ? 'Marca tu despensa y te digo qué te sale' : salen ? 'Con lo que tienes te ' + (salen > 1 ? 'salen' : 'sale') + ' <b>' + salen + (salen > 1 ? ' recetas' : ' receta') + '</b>' : 'Ninguna está completa todavía');
      el('ab quedan', vista); var c = el('ab carril', vista);
      cada(orden, function (o, i) {
        var d = dicho(o.t), e = el('opcion', c); e.style.left = i * 440 + 'px';
        nucleo(e, 400, o.r, o.t.total, o.t.listo, {hay: '#5cf2c2', poco: '#5cf2c2', falta: '#ffb341', sin: '#8fdcff'}[d[0]], o.r.plato ? '' : '<div class="num" style="font-size:110px">' + o.r.minutos + '</div><div class="de">min</div>');
        el('', e, esc(corta(o.r)), 'h2'); el(d[0], e, esc(d[1]), 'p');
        toca(e, function () { S.arriba = false; S.op = i; });
      });
      focoCocino();
    }
    function focoCocino() {
      // Caben cuatro enteras; las que no caben se apagan en vez de quedar cortadas.
      var c = vista.querySelector('.carril'), y0 = Math.max(0, Math.min(orden.length - 4, S.op - 2)), der = orden.length - y0 - 4, r = orden[S.op].r;
      c.style.transform = 'translateX(' + (80 - y0 * 440) + 'px)';
      vista.querySelector('.quedan').textContent = (y0 ? '◀ ' + y0 + ' más' : '') + (y0 && der > 0 ? '   ' : '') + (der > 0 ? der + ' más ▶' : '');
      cada(c.children, function (e, i) { pon(e, 'opcion toca' + (i === S.op && !S.arriba ? ' on' : i < y0 || i > y0 + 3 ? ' lejos' : '')); });
      pie(S.arriba ? 'Elige una parte' : '<b>' + r.minutos + ' min</b> · ~' + r.kcal + ' kcal' + (r.proteina ? ' · ' + r.proteina + ' g de proteína' : ''), S.arriba ? ARRIBA : [['◀ ▶', 'elegir'], ['OK', 'cocinar'], ['Atrás', 'arriba']]);
    }

    // MARK: - Recetas, con su nutrición por porción

    function recetas() {
      nueva(1390, 480); cabeza(); el('ab foco-caja', vista);
      cada(RECETAS, function (r, i) {
        var f = el('fila', vista, '<h2>' + esc(r.nombre.replace(' en crema de rocoto', '')) + '</h2><p>' + CUANDO[r.cuando[0]] + ' · ' + r.minutos + ' min · ' + (r.porciones > 1 ? r.porciones + ' porciones' : '1 porción') + '</p>');
        f.style.top = 186 + i * 124 + 'px';
        toca(f, function () { if (!S.arriba && S.re === i) return false; S.arriba = false; S.re = i; });
      });
      focoRecetas();
    }
    function cifras(r) {
      return '<div><b>~' + r.kcal + '</b>kcal</div><div><b>' + (r.proteina || 0) + '</b>g proteína</div><div><b>' + r.carbos + '</b>g carbos</div><div><b>' + r.grasa + '</b>g grasa</div>';
    }
    function focoRecetas() {
      cada(vista.querySelectorAll('.fila'), function (e, i) { pon(e, 'fila toca' + (i === S.re && !S.arriba ? ' on' : '')); });
      mueveFoco(84, 186 + S.re * 124, 850, 116, !S.arriba);
      pie(S.arriba ? 'Elige una parte' : '<b>' + RECETAS.length + '</b> recetas · Volumen 1, El inicio', S.arriba ? ARRIBA : [['▲ ▼', 'elegir'], ['OK', 'cocinar'], ['Atrás', 'arriba']]);
      if (vista.ficha === S.re) return;
      var v = vista, primera = v.ficha === undefined; v.ficha = S.re; clearTimeout(v.espera);
      if (primera) ficha(v); else v.espera = setTimeout(function () { if (vista === v && S.en === 'recetas') ficha(v); }, 110);
    }
    function ficha(donde) {
      var vieja = donde.querySelector('.ficha:not(.fuera)'), r = RECETAS[S.re], v, d = dicho(tiene(r)), t = D && D.hoy[0];
      if (vieja) { vieja.className += ' fuera'; setTimeout(function () { quita(vieja); }, 260); }
      v = caja(el('ab ficha' + (vieja ? ' nueva' : ''), donde), 1010, 180, 826, 760);
      caja(nucleo(v, 430, r, r.pasos.length, r.pasos.length, '#4fd8ff', r.plato ? '' : '<div class="num" style="font-size:140px">' + r.minutos + '</div><div class="de">min</div>'), 198, 0);
      var c = caja(el('ab', v), 0, 450, 826, 310);
      el('cifras', c, cifras(r));
      el('estado', c, 'Por porción' + (t && t.meta && r.kcal > 50 ? ' · el ' + Math.round(100 * r.kcal / t.meta.kcal[1]) + ' % del día de Tony' : '')).style.cssText = 'margin-top:16px;font-size:36px;font-weight:300;color:#c6dcea';
      el('estado ' + d[0], c, esc(d[1])).style.marginTop = '12px';
      if (t && t.meta) el('estado', c, 'Hoy, si la come: ' + kcalQuedan(t, r.kcal)).style.cssText = 'margin-top:12px;font-size:36px;font-weight:300;color:#c6dcea';
    }

    // MARK: - Hoy: la meta de comida de cada quien (en la sala, solo comida: nada de salud)

    function macro(e, y, nombre, meta, va, color) {
      var m = el('ab macro', e), f = va === null ? 0 : Math.min(1, va / meta); m.style.top = y + 'px';
      m.innerHTML = nombre + '<i>' + (va === null ? 'sin dato' : leFalta(meta, va, ' g')) + '</i><div class="via"><u style="background:' + color + ';transform:scaleX(' + f.toFixed(3) + ')"></u></div>';
    }
    function hoy() {
      nueva(960, 420); cabeza();
      cada(D.hoy, function (p, i) {
        var q = caja(el('ab quien', vista), 84 + i * 596, 190), m = p.meta, c = p.comido;
        caja(el('ab panel corte', q), 0, 0, 560, 740); borde(q, 560, 740); el('', q, esc(p.nombre), 'h2');
        caja(nucleo(q, 300, null, 1, m ? Math.min(1, c.kcal / m.kcal[1]) : 0, '#5cf2c2', '<b>' + (m || c.kcal ? mil(c.kcal) : '?') + '</b><span>' + (m || c.kcal ? 'kcal comidas' : 'kcal') + '</span>', true), 130, 78);
        if (!m) { el('ab vacio', q, '<b>Por llenar</b>Cuando estén sus números, aquí sale cuánto le falta.'); return; }
        el('ab falta-poco', q, kcalQuedan(p) + (/quedan/.test(kcalQuedan(p)) ? ' kcal' : ''));
        el('ab', q, 'de ' + mil(m.kcal[0]) + ' a ' + mil(m.kcal[1]) + ' kcal al día').style.cssText = 'left:0;right:0;top:446px;text-align:center;font-size:32px;line-height:40px;color:#a3c3d8';
        macro(q, 510, 'Proteína', m.proteina, c.proteina, '#5cf2c2');
        macro(q, 584, 'Carbohidratos', m.carbos[1], c.carbos, '#4fd8ff');
        macro(q, 658, 'Grasa', m.grasa, c.grasa, '#ffb341');
      });
      focoHoy();
    }
    function focoHoy() {
      var t = D.hoy[0];
      pie(S.arriba ? 'Elige una parte' : t.comido.carbos === null ? 'Lo anotado en el celular no trae carbohidratos ni grasa' : 'Suma lo que marcan al terminar de cocinar', S.arriba ? ARRIBA : [['OK', 'qué es cada cosa'], ['Atrás', 'arriba']]);
    }
    function sabe() {
      nueva(700, 500); cabeza('Qué es cada cosa');
      el('ab sabe', vista, [['Kilocalorías', 'La energía de la comida. La meta del día es cuánta comer en total.'],
        ['Proteína', 'Arma y repara el músculo. Pollo, pescado, carne, huevo, atún, yogur. 4 kcal por gramo.'],
        ['Carbohidratos', 'La energía rápida. Arroz, papa, camote, fideo, pan, fruta. 4 kcal por gramo.'],
        ['Grasa', 'También hace falta, pero suma el doble: 9 kcal por gramo. Aceite, palta, queso, yema.']].map(function (x) { return '<div><h2>' + x[0] + '</h2><p>' + x[1] + '</p></div>'; }).join(''));
      pie('Los gramos de las recetas son aproximados', [['Atrás', 'volver']]);
    }

    // MARK: - Música: Spotify en las Alexa, para no tapar la receta

    var POR_QUE = {'sin-aparato': 'Spotify no ve esa Alexa. Pídele una canción de Spotify y prueba de nuevo.', 'spotify-caido': 'Spotify no contesta. La receta sigue igual; prueba en un rato.', 'sin-lista': 'Falta elegir la lista de cocinar, en el celular: Aparatos, Spotify.'};
    function opcionesMusica() {
      if (!M || !M.conectada) return [];
      var o = M.suena ? [[M.suena.sonando ? 'Pausar' : 'Seguir', {accion: M.suena.sonando ? 'pausar' : 'seguir'}], ['Otra canción', {accion: 'siguiente'}]] : [];
      return M.conLista ? o.concat(['alexa-sala', 'alexa-cuarto'].map(function (a) { return ['Mi lista en la ' + ALEXA[a], {accion: 'poner', destino: a}]; })) : o;
    }
    function musica() {
      nueva(960, 420); cabeza(S.deReceta ? 'Música para cocinar' : '');
      var s = M && M.suena, o = opcionesMusica(), t, p, ojo = M && M.conectada && POR_QUE[M.motivo || (M.conLista ? '' : 'sin-lista')];
      if (!M) { t = 'Un momento'; p = 'Le pregunto a Spotify.'; }
      else if (!M.conectada) { t = 'Spotify sin conectar'; p = 'Tony lo conecta una sola vez, en el celular: Aparatos, Spotify.'; }
      else if (s) { t = s.cancion; p = s.artista + ' · Spotify' + (s.aparato ? ' en ' + s.aparato : ''); }
      else { t = 'Nada sonando'; p = M.conLista ? 'Elige dónde poner la lista de cocinar.' : 'Conectado. Falta la lista.'; }
      el('ab suena', vista, '<h1>' + esc(t) + '</h1><p>' + esc(p) + '</p>' + (ojo ? '<p class="ojo">' + ojo + '</p>' : ''));
      var c = el('ab opciones', vista), ancho = o.length * 444 - 24;
      cada(o, function (x, i) { var e = el('marca chica corte', c, x[0]); e.style.left = (1752 - ancho) / 2 + i * 444 + 'px'; toca(e, function () { S.arriba = false; S.op = i; }); });
      S.op = Math.min(S.op, Math.max(0, o.length - 1));
      focoMusica();
    }
    function focoMusica() {
      if (S.arriba) cada(vista.querySelectorAll('.marca'), function (e) { e.className = e.className.replace(' on', ''); }); else enciende('.marca');
      var o = opcionesMusica();
      pie(S.arriba ? 'Elige una parte' : M && M.conectada ? 'La música suena en la Alexa y la receta sigue en la tele' : 'Las recetas funcionan igual sin música', S.arriba ? ARRIBA : (o.length ? [['◀ ▶', 'elegir'], ['OK', 'poner']] : []).concat([['Atrás', S.deReceta ? 'a la receta' : 'arriba']]));
    }
    function leeMusica() {
      op.api.get('musica', function (j) {
        if (!j) return;
        var antes = JSON.stringify(M); M = j;
        if (JSON.stringify(j) === antes || !abierta) return;
        arma(); suelta();
        if (S.en === 'musica') musica(); else if (S.en === 'cocinar') pintaNota();
      });
    }

    // MARK: - Cocinar: sacar las cosas, los pasos con sus timers y quién comió

    function cocinar() {
      var r = S.receta, N = r.pasos.length, n = S.n;
      nueva(400, 520); cabeza(r.nombre);
      if (n === 0) return saca(r, N);
      if (n > N) return final(r);
      var suyos = delPaso(r, n), t = r.pasos[n - 1], z = t.length > 190 ? 50 : t.length > 120 ? 58 : 70;
      caja(nucleo(vista, 580, null, N, n, '#4fd8ff', ' ', suyos.length > 0), 110, 215);
      el('ab paso', vista, '<p style="font-size:' + z + 'px">' + esc(t) + '</p>');
      var c = el('ab chips', vista);
      cada(suyos, function (x, i) { toca(el('chip corte', c), function () { S.chip = i; }); });
      toca(el('chip corte', c, n < N ? 'Siguiente' : 'Terminé'), function () { S.chip = suyos.length; });
      toca(el('chip corte nota', c), function () { S.chip = suyos.length + 1; });
      var des = n < N ? (r.pasos[n].match(/^.*?[.:](?=\s|$)/) || [r.pasos[n]])[0] : '';
      el('ab despues', vista, n < N ? '<b>Después:</b> ' + esc(des) : '<b>Es el último paso.</b>');
      S.chip = suyos.length;
      for (var k = suyos.length - 1; k >= 0; k--) if (!timerDe(r.id, suyos[k].cual)) S.chip = k;
      aparta(); pintaNota(); focoCocinar();
    }
    function pintaNota() { var e = vista.querySelector('.nota'); if (e) e.textContent = M && M.suena && M.suena.sonando ? '♪ Suena' : '♪'; }
    function focoCocinar() {
      if (S.n === 0) return focoSaca();
      if (S.n > S.receta.pasos.length) return focoFinal();
      pintaPaso();
      var suyos = delPaso(S.receta, S.n), x = suyos[S.chip], t = x && timerDe(S.receta.id, x.cual), n = suyos.length;
      var ok = x ? (t ? 'pausar o ajustar' : x.def.ajustar ? 'poner los minutos' : 'empezar el timer') : S.chip === n ? (S.n < S.receta.pasos.length ? 'siguiente paso' : 'terminar') : 'música';
      pie('', [['OK', ok], S.chip ? ['◀ ▶', 'moverte'] : ['◀', S.n > 1 ? 'paso anterior' : 'ingredientes'], ['Atrás', 'salir']]);
    }
    /** Lo que cambia cada segundo en un paso: el núcleo y las fichas de sus timers. */
    function pintaPaso() {
      var r = S.receta, suyos = delPaso(r, S.n), dentro = vista.querySelector('.dentro'), aro = vista.querySelector('.aro');
      cada(vista.querySelectorAll('.chips .chip'), function (e, i) {
        var x = suyos[i], t = x && timerDe(r.id, x.cual), cls = 'chip corte toca' + (i === S.chip ? ' on' : '') + (i === suyos.length + 1 ? ' nota' : '');
        if (x) {
          var q = t ? quedan(t) : x.def.segundos, h = '<b>' + reloj2(q) + '</b>' + esc(x.def.nombre) + (t && !t.fin ? ' · pausa' : '');
          if (t && t.fin) cls += q ? ' corre' : ' listo';
          if (e.innerHTML !== h) e.innerHTML = h;
        }
        if (e.className !== cls) e.className = cls;
      });
      if (!suyos.length) { dentro.innerHTML = '<div class="num">' + S.n + '</div><div class="de">de ' + r.pasos.length + '</div>'; return; }
      // en el núcleo, el que está en foco; si no, el que corre y acaba antes; si no, el primero
      var m = suyos[S.chip];
      if (!m) cada(suyos, function (x) { var t = timerDe(r.id, x.cual), a = m && timerDe(r.id, m.cual); if (t && t.fin && (!a || quedan(t) < quedan(a))) m = x; });
      m = m || suyos[0];
      var t2 = timerDe(r.id, m.cual), s = t2 ? quedan(t2) : m.def.segundos, txt = reloj2(s);
      dentro.innerHTML = '<div class="tiempo' + (txt.length > 5 ? ' largo' : '') + '">' + txt + '</div><div class="de">paso ' + S.n + ' de ' + r.pasos.length + '</div>';
      aro.setAttribute('stroke-dashoffset', 295.3 * (1 - (t2 ? s / Math.max(1, t2.total) : 1)));
      aro.setAttribute('stroke', t2 && t2.fin ? '#5cf2c2' : t2 ? '#ffb341' : '#4fd8ff');
    }

    function saca(r, N) {
      caja(nucleo(vista, 580, r, N, 0, '#4fd8ff', ''), 110, 215);
      el('ab saca', vista, '<h1>Saca esto</h1><ul>' + r.ingredientes.map(function (i) { return '<li><i class="' + (est[i.cosa] || 'sin') + '"></i>' + esc(COSA[i.cosa].corto) + '<em>' + esc(i.cuanto.replace('cucharadas', 'cdas')) + '</em></li>'; }).join('') + '</ul>');
      if (r.ingredientes.length > 12) cada(vista.querySelectorAll('.saca li'), function (e) { e.style.height = '84px'; });
      var con = M && M.conectada && M.conLista;
      if (S.musica && !con) S.musica = '';
      if (con) toca(el('ab musica corte', vista), function (deClic) { if (deClic) hace('abajo'); return false; });
      aparta(); focoSaca();
    }
    function focoSaca() {
      var e = vista.querySelector('.musica');
      if (e) e.textContent = S.musica ? '♪ ' + ALEXA[S.musica] : '♪ Sin música';
      pie(esc(dicho(tiene(S.receta))[1]), [['OK', 'empezar']].concat(e ? [['▲ ▼', 'música']] : [], [['Atrás', 'salir']]));
    }

    function final(r) {
      S.op = 0; S.comio = [0, 0, 0];
      caja(nucleo(vista, 580, r, 1, 1, '#5cf2c2', ''), 110, 215);
      el('ab final', vista, '<h1>Listo. Buen provecho.</h1><p>' + esc(r.truco || '') + '</p><p>Cada porción: ~' + r.kcal + ' kcal · ' + (r.proteina || 0) + ' g proteína · ' + r.carbos + ' g carbos · ' + r.grasa + ' g grasa</p>');
      cada(D.hoy, function (p, i) { var e = el('ab comio corte', vista); e.style.left = 760 + i * 364 + 'px'; toca(e, function (deClic) { S.op = i; if (deClic) { S.comio[i] = (S.comio[i] + 0.5) % 4.5; foco(); return false; } }); });
      aparta(); focoFinal();
    }
    function focoFinal() {
      var r = S.receta;
      cada(vista.querySelectorAll('.comio'), function (e, i) {
        var p = D.hoy[i], n = S.comio[i];
        e.className = 'ab comio corte toca' + (i === S.op ? ' on' : '');
        e.innerHTML = '<h2>' + esc(p.nombre) + '</h2><b>' + (n ? media(n) : '0') + '</b><span>' + (n > 1 || !n ? 'porciones' : 'porción') + '</span><span>' + (n ? '+' + mil(r.kcal * n) + ' kcal' : 'no comió') + '</span><span>' + (p.meta ? kcalQuedan(p, r.kcal * n).replace(' a ', '–') : 'meta por llenar') + '</span>';
      });
      pie('¿Quién comió, y cuánto?', [['◀ ▶', 'quién'], ['▲ ▼', 'porciones'], ['OK', 'guardar y terminar']]);
    }
    function termina() {
      var r = S.receta;
      cada(D.hoy, function (p, i) { if (S.comio[i]) manda('comi', {persona: p.id, receta: r.id, porciones: S.comio[i]}, function (j) { if (j) D.hoy = j.hoy; else di('No pude guardar lo que comió ' + p.nombre + '.'); if (S.en === 'hoy') hoy(); }); });
      manda('fin', {}); D.cocina = null;
      S.tab = S.comio.some(Boolean) ? 3 : S.tab; ir(VISTA[S.tab]);
    }

    // MARK: - Ajustar un timer

    function opcionesTimer() {
      var t = timerDe(S.receta.id, S.cual), mas = [['+1 minuto', 'mas'], ['−1 minuto', 'menos']];
      return [t ? (t.fin ? ['Pausar', 'pausar'] : ['Seguir', 'seguir']) : ['Empezar', 'empezar']].concat(mas, t ? [['Quitar', 'quitar']] : []);
    }
    function timer() {
      nueva(960, 380); cabeza(S.receta.nombre);
      var o = opcionesTimer(), c = el('ab opciones', vista), ancho = o.length * 444 - 24;
      el('ab grande', vista, '<h1></h1><p>' + esc(S.receta.timers[S.cual].nombre) + (S.receta.timers[S.cual].ajustar ? ' · pon lo que diga el paquete' : '') + '</p>');
      cada(o, function (x, i) { var e = el('marca chica corte', c, x[0]); e.style.left = (1752 - ancho) / 2 + i * 444 + 'px'; toca(e, function () { S.op = i; }); });
      S.op = Math.min(S.op, o.length - 1);
      focoTimer();
    }
    function focoTimer() { enciende('.marca'); pintaTimer(); pie('Sigue corriendo aunque cambies de paso', [['◀ ▶', 'elegir'], ['OK', 'hacerlo'], ['Atrás', 'a la receta']]); }
    function pintaTimer() { var t = timerDe(S.receta.id, S.cual); vista.querySelector('.grande h1').textContent = reloj2(t ? quedan(t) : S.receta.timers[S.cual].segundos); }
    function mueveTimer(receta, cual, accion, luego) {
      puestos[receta + cual] = true;
      manda('timer', {receta: receta, cual: cual, accion: accion}, function (j) {
        if (j) { corrido = Date.parse(j.ahora) - Date.now(); D.timers = j.timers; suelta(); } else di('No pude mover el timer. Prueba de nuevo.');
        pulso(); if (luego) luego(!!j);
      });
    }

    // MARK: - Un timer que suena, en cualquier pantalla de Aurora

    var sonT = 0, sonVeces = 0, puestos = {};
    function suena(t) {
      var r = recetaDe(t.receta), d = r.timers[t.cual];
      sonando = t; sonVeces = 0;
      sono.innerHTML = '<div class="ab ola"></div><div class="ab ola dos"></div><h1 class="ab">¡Listo! ' + esc(d.nombre) + '</h1><p class="ab">' + (d.hasta ? 'Mira cómo va: puede necesitar hasta ' + reloj2(d.hasta) + '. · ' : '') + esc(r.nombre) + '</p>';
      var c = el('ab chips', sono), a = el('chip corte on toca', c, 'OK · Apagar'), b = el('chip corte toca', c, '▶ · Un minuto más');
      a.onclick = function () { apaga('quitar'); }; b.onclick = function () { apaga('mas'); };
      sono.className = 'ab sono on'; raiz.className = 've';
      clearInterval(sonT);
      // suena donde se cocina o donde se puso; en la otra tele solo se ve (puede haber alguien durmiendo)
      var conSonido = abierta || puestos[t.receta + t.cual];
      function toque() { if (conSonido && sonVeces++ < 24) op.sonido('timer'); }
      toque(); sonT = setInterval(toque, 2500);
    }
    function calla() { sonando = null; clearInterval(sonT); sono.className = 'ab sono'; if (!abierta) raiz.className = ''; }
    function apaga(accion) { var t = sonando; if (!t) return; calla(); D.timers = D.timers.filter(function (x) { return x !== t; }); mueveTimer(t.receta, t.cual, accion); }

    /** Cada segundo, solo si algo corre o la pantalla está abierta. */
    function pulso() {
      if (op.fuera && op.fuera()) { if (sonando) calla(); if (abierta) cerrar(); return; }   // la alarma de la mañana, o la tele que se apaga
      if (!D) return;
      var otros = [], listo = null, actual = abierta && S.en === 'cocinar' && S.receta;
      cada(D.timers, function (t) {
        var r = recetaDe(t.receta); if (!r || !r.timers[t.cual]) return;
        if (t.fin && !quedan(t)) { listo = listo || t; return; }
        if (!(actual && actual.id === t.receta && r.timers[t.cual].paso === S.n)) otros.push('<span>' + esc(r.timers[t.cual].nombre) + '<b>' + reloj2(quedan(t)) + '</b></span>');
      });
      if (sonando && !D.timers.some(function (t) { return t.receta === sonando.receta && t.cual === sonando.cual && t.fin && !quedan(t); })) calla();   // lo apagaron en otra pantalla
      if (listo && !sonando && op.puede()) suena(listo);
      if (!abierta || pend) return;
      var h = otros.slice(0, 3).join(''); if (corren.innerHTML !== h) corren.innerHTML = h;
      if (actual && S.n > 0 && S.n <= actual.pasos.length) pintaPaso();
      if (S.en === 'timer') pintaTimer();
    }
    setInterval(function () { pintaHora(); if (abierta || (D && D.timers.length)) pulso(); }, 1000);

    // MARK: - Leer y mandar

    var cambios = 0, enCamino = 0, sondeo = 0, musicaEn = 0;
    function manda(ruta, cuerpo, luego) {
      var yo = ++cambios; enCamino++;
      op.api.post(ruta, cuerpo, function (j) { arma(); enCamino--; if (luego && (ruta !== 'timer' || !j || yo === cambios || !enCamino)) luego(j); });
    }
    function refresca(luego) {
      var desde = cambios;
      op.api.get('tele', function (j) {
        // lo que salió antes de un cambio hecho aquí llega viejo
        if (j && desde === cambios && !enCamino) llega(j);
        if (luego) luego(!!j);
      });
    }
    function llega(j) {
      arma();
      var antes = D, d = j.despensa;
      D = j; corrido = Date.parse(j.ahora) - Date.now();
      est = {}; cant = {};
      cada(COSAS, function (x) { var e = d.estados[x.id]; if (e && e.estado) est[x.id] = e.estado; if (e && e.cantidad !== null) cant[x.id] = e.cantidad; });
      if (abierta && antes) {
        var otra = JSON.stringify([antes.despensa.estados, antes.despensa.modo]) !== JSON.stringify([d.estados, d.modo]), come = JSON.stringify(antes.hoy) !== JSON.stringify(j.hoy);
        if (otra || come) suelta();
        if (/^(despensa|vacia|cocino|recetas)$/.test(S.en) && (otra || (come && S.en === 'recetas'))) DIBUJA[S.en]();
        else if (S.en === 'hoy' && come) hoy();
        // el paso lo movió el celular, la otra tele o Alexa
        else if (S.en === 'cocinar' && S.n && j.cocina && j.cocina.receta === S.receta.id && S.n <= S.receta.pasos.length && antes.cocina && antes.cocina.paso !== j.cocina.paso && j.cocina.paso !== S.n) { S.n = j.cocina.paso; ir('cocinar'); }
      }
      pulso();
    }
    function catalogo(luego) {
      if (COSAS.length) return luego(true);
      op.api.get('catalogo', function (j) {
        if (!j) return luego(false);
        COSAS = j.cosas; RECETAS = j.recetas;
        cada(COSAS, function (c) { COSA[c.id] = c; c.corto = c.nombre.replace(/ \(.*| para el ceviche| en bolsitas| en agua| natural| entero| magro| descremada o light| light$/g, ''); });
        // la foto viaja con la app; una receta nueva sale con sus minutos hasta la próxima instalación
        cada(RECETAS, function (r) { if (!r.foto) return; var im = new Image(); r.plato = 'recetas/' + r.foto.split('/').pop(); im.onload = function () { var z = encuadre(r); abreFoto(im, r.plato, z[0], z[1]); }; im.onerror = function () { r.plato = null; arma(); suelta(); if (abierta && /^(cocino|recetas)$/.test(S.en)) DIBUJA[S.en](); }; im.src = r.plato; });
        luego(true);
      });
    }
    /** Abierta, cada 4 s; cerrada, cada minuto, por si alguien puso un timer desde el celular. Con la app tapada, nada. */
    function sondea() {
      clearTimeout(sondeo);
      sondeo = setTimeout(sondea, abierta ? 4000 : 60000);
      if (document.hidden) return;
      catalogo(function (ok) { if (ok) refresca(function (bien) { if (!bien && abierta && !D) sinRed(); }); else if (abierta) sinRed(); });
      if (abierta && Date.now() > musicaEn) { musicaEn = Date.now() + (M && M.conectada ? 9000 : 60000); leeMusica(); }
    }
    function sinRed() {
      if (S.en === 'sinred') return;
      S.en = 'sinred'; nueva(960, 420); cabeza('Despensa y recetas');
      el('ab suena', vista, '<h1>No llego a la Razer</h1><p>Lo intento de nuevo solo, cada pocos segundos.</p>'); pie('', [['Atrás', 'salir']]);
      var espera = setInterval(function () { if (S.en !== 'sinred' || !abierta) clearInterval(espera); else if (D) { clearInterval(espera); entra({}); } }, 500);
    }

    // MARK: - El control

    var DIBUJA = {despensa: despensa, vacia: despensa, cocino: cocino, recetas: recetas, hoy: hoy, sabe: sabe, musica: musica, marcar: marcar, cocinar: cocinar, timer: timer};
    var FOCO = {despensa: focoDespensa, vacia: focoVacia, cocino: focoCocino, recetas: focoRecetas, hoy: focoHoy, musica: focoMusica, marcar: focoMarcar, cocinar: focoCocinar, timer: focoTimer};
    /** A otra pantalla: la de ahora empieza a irse en este cuadro. Si la nueva no estaba lista, se arma en el siguiente. */
    function ir(en) {
      var n = principal(), plato = n && {e: n, sitio: sitio(n), en: S.en, foto: !!n.querySelector('.plato')}, t = VISTA.indexOf(en), c, r;
      S.en = en;
      var aqui = donde();
      c = t >= 0 && S.arriba && !S.deReceta && vale(t);
      if (c) {
        if (pend) { r = pend.r; pend = null; } else { r = rumbo(lugar, aqui); if (vista !== c.v) seVa(vista, r[1]); }
        cada(COPIA, function (k) { S[k] = c.s[k]; });
        lugar = aqui; vista = c.v; ponLuz(vista.luz); cabeza(); pie('Elige una parte', ARRIBA);
        if (vista.yendo) llegaYa(vista);   // todavía se estaba yendo: da la vuelta desde donde está
        else { pon(vista, 'ab vista ya ' + r[0]); window.getComputedStyle(vista).opacity; llegaYa(vista); }
        return pulso();
      }
      if ((en === 'cocinar' || en === 'marcar' && !S.cola) && !pend && (c = previas[r = clave({en: en, receta: S.receta, n: S.n, id: S.id})])) {
        delete previas[r];
        cada(['chip', 'num', 'op', 'comio'], function (k) { S[k] = c.s[k]; });
        r = rumbo(lugar, aqui); if (plato) plato.igual = plato.foto && en === 'cocinar' && !S.n;
        seVa(vista, plato ? 'igual' : r[1]);
        lugar = aqui; vista = c; ponLuz(c.luz); cabeza(c.titulo);
        FOCO[en]();
        pon(c, 'ab vista ya ' + (plato ? 'igual' : r[0]));
        if (plato) vuela(plato, c, r); else { window.getComputedStyle(c).opacity; llegaYa(c); }
        return pulso();
      }
      if (pend) { pend.en = en; return; }   // otra tecla antes de armarla: se arma solo la última
      r = rumbo(lugar, aqui);
      if (plato && en !== 'cocinar' && en !== 'recetas') plato = null;
      if (plato) plato.igual = plato.foto && en === 'cocinar' && !S.n;
      pend = {en: en, r: r, plato: plato};
      if (t >= 0 && !S.deReceta) cabeza();
      seVa(vista, plato ? 'igual' : r[1]);
      var p = pend; cuadro(function () { setTimeout(function () { if (pend === p) arma(); }, 0); });
    }
    /** Arma la que quedó pendiente. Todo lo que lea la pantalla (una tecla, un dato que llega) pasa antes por aquí. */
    function arma() {
      if (!pend) return;
      var en = pend.en, t = VISTA.indexOf(en);
      try { DIBUJA[en](); } finally { pend = null; }
      if (t >= 0 && S.arriba && !S.deReceta) anota(t);
      pulso();
    }
    function foco() { cada(listas, function (c, i) { if (c && c.v === vista && !S.arriba) listas[i] = null; }); if (VISTA.indexOf(S.en) >= 0 || S.en === 'vacia') cabeza(S.en === 'musica' && S.deReceta ? 'Música para cocinar' : ''); if (FOCO[S.en]) FOCO[S.en](); }
    function tab(d) { var t = S.tab + d; if (t < 0 || t >= TABS.length) return; S.tab = t; S.i = S.op = S.col = 0; S.deReceta = false; ir(VISTA[t]); }
    function empieza(r) { S.receta = r; S.n = 0; if (!S.musica && M && ALEXA[M.ultimo]) S.musica = M.ultimo; ir('cocinar'); }
    function aPaso(n) {
      var r = S.receta;
      if (S.n === 0 && n === 1) {
        manda('empezar', {receta: r.id, musica: S.musica || null}, function (j) { if (!j) return di('Sin conexión: los pasos siguen aquí, pero no en el celular.'); D.cocina = j.cocina; if (j.musica && !j.musica.ok) di(POR_QUE[j.musica.motivo] || 'La receta sigue sin música.'); musicaEn = 0; });
      } else if (n >= 1 && n <= r.pasos.length) manda('paso', {como: {paso: n}});
      S.n = n; ir('cocinar');
    }

    function hace(k) {
      // una pestaña tras otra no espera a armar la de en medio
      if (pend && !(S.arriba && VISTA.indexOf(S.en) >= 0 && (k === 'izq' || k === 'der'))) arma();
      var iz = k === 'izq', de = k === 'der', ar = k === 'arr', ab = k === 'abajo', ok = k === 'ok', at = k === 'atras', o;
      if (S.en === 'sinred') { if (at) cerrar(); return; }
      if (S.en === 'sabe') { if (at || ok) ir('hoy'); return; }
      if (S.en === 'cocinar') {
        var r = S.receta, N = r.pasos.length;
        if (at) return ir(VISTA[S.tab]);
        if (S.n === 0) {
          if (ok || de) return aPaso(1);
          if ((ar || ab) && vista.querySelector('.musica')) { o = ['', 'alexa-sala', 'alexa-cuarto']; S.musica = o[(o.indexOf(S.musica) + (ab ? 1 : 2)) % 3]; focoSaca(); }
          return;
        }
        if (S.n > N) {
          if (iz) { if (S.op) S.op--; else return aPaso(N); }
          if (de && S.op < 2) S.op++;
          if (ar) S.comio[S.op] = Math.min(4, S.comio[S.op] + 0.5);
          if (ab) S.comio[S.op] = Math.max(0, S.comio[S.op] - 0.5);
          return ok ? termina() : focoFinal();
        }
        var suyos = delPaso(r, S.n), x = suyos[S.chip];
        if (iz) { if (S.chip) S.chip--; else return aPaso(S.n - 1); }
        if (de && S.chip < suyos.length + 1) S.chip++;
        if (ok && x) {
          if (x.def.ajustar && !timerDe(r.id, x.cual) || timerDe(r.id, x.cual)) { S.cual = x.cual; S.op = 0; return ir('timer'); }
          var paso = S.n;
          return mueveTimer(r.id, x.cual, 'empezar', function (bien) {
            if (!bien || S.en !== 'cocinar' || S.n !== paso) return;
            S.chip = suyos.length; for (var q = suyos.length - 1; q >= 0; q--) if (!timerDe(r.id, suyos[q].cual)) S.chip = q;
            focoCocinar();
          });
        }
        if (ok && S.chip === suyos.length) return aPaso(S.n + 1);
        if (ok) { S.deReceta = true; S.arriba = false; S.op = 0; return ir('musica'); }
        return focoCocinar();
      }
      if (S.en === 'timer') {
        o = opcionesTimer();
        if (at) return ir('cocinar');
        if (iz && S.op) S.op--; if (de && S.op < o.length - 1) S.op++;
        if (!ok) return focoTimer();
        var que = o[S.op][1];
        return mueveTimer(S.receta.id, S.cual, que, function () { if (S.en !== 'timer') return; if (que === 'mas' || que === 'menos') { var i = S.op; if (opcionesTimer().length !== o.length) timer(); S.op = i; focoTimer(); } else ir('cocinar'); });
      }
      if (S.en === 'marcar') {
        if (at) { S.cola = null; return ir('despensa'); }
        if (iz && S.op) S.op--; if (de && S.op < 2) S.op++;
        if ((ar || ab) && COSA[S.id].cantidad) S.num = Math.max(0, Math.min(99, (S.num || 0) + (ar ? 1 : -1)));
        return ok ? guarda() : focoMarcar();
      }
      if (S.en === 'musica' && S.deReceta && at) { S.deReceta = false; return ir('cocinar'); }
      if (S.arriba) {
        if (iz) return tab(-1); if (de) return tab(1);
        if (at) return cerrar();
        if (ab || ok) { S.arriba = false; foco(); }
        return;
      }
      if (at) { S.arriba = true; return foco(); }
      if (S.en === 'vacia') { if (ok) return revisa(); if (ar) { S.arriba = true; foco(); } return; }
      if (S.en === 'hoy') { if (ok) return ir('sabe'); if (ar) { S.arriba = true; foco(); } return; }
      if (S.en === 'musica') {
        o = opcionesMusica();
        if (iz && S.op) S.op--; if (de && S.op < o.length - 1) S.op++; if (ar && !S.deReceta) S.arriba = true;
        if (ok && o[S.op]) { di('Un momento'); return manda('musica', o[S.op][1], function (j) { if (!j) return di('No contesta. Prueba de nuevo.'); M = j; aviso.className = 'ab aviso corte'; if (S.en === 'musica') musica(); }); }
        return foco();
      }
      if (S.en === 'cocino') { if (iz && S.op) S.op--; if (de && S.op < orden.length - 1) S.op++; if (ar) S.arriba = true; return ok ? empieza(orden[S.op].r) : foco(); }
      if (S.en === 'recetas') { if (ar) { if (S.re) S.re--; else S.arriba = true; } if (ab && S.re < RECETAS.length - 1) S.re++; return ok ? empieza(RECETAS[S.re]) : foco(); }
      // despensa
      var n = S.col < 3 ? porCol[S.col].length : 0;
      if (ok) { if (S.col === 3) return revisa(); S.id = porCol[S.col][S.i].id; S.cola = null; return ir('marcar'); }
      if (S.col === 3) {
        if (ar) { if (porCol[1].length) { S.col = 1; S.i = porCol[1].length - 1; } else S.arriba = true; }
        if (iz && porCol[0].length) { S.col = 0; S.i = porCol[0].length - 1; }
        if (de && porCol[2].length) { S.col = 2; S.i = Math.min(6, porCol[2].length - 1); }
      } else if (S.col === 0) {
        if (iz && S.i % 2) S.i--;
        else if (de && S.i % 2 === 0 && S.i + 1 < n) S.i++;
        else if (de) { o = [1, 2].filter(function (c) { return porCol[c].length; })[0]; if (o) { S.col = o; S.i = 0; } else if (sinRevisar().length) S.col = 3; }
        if (ar) { if (S.i > 1) S.i -= 2; else S.arriba = true; }
        if (ab && S.i + 2 < n) S.i += 2; else if (ab && S.i % 2 && Math.floor(S.i / 2) < Math.floor((n - 1) / 2)) S.i = n - 1;
      } else {
        if (iz) { if (S.col === 2 && porCol[1].length) { S.col = 1; S.i = 0; } else if (porCol[0].length) { S.col = 0; S.i = Math.min(1, porCol[0].length - 1); } else if (S.col === 2 && sinRevisar().length) S.col = 3; }
        else if (de && S.col === 1 && porCol[2].length) { S.col = 2; S.i = 0; }
        if (ar) { if (S.i) S.i--; else S.arriba = true; }
        if (ab) { if (S.i < n - 1) S.i++; else if (sinRevisar().length) S.col = 3; }
      }
      foco();
    }

    var CODIGO = {37: 'izq', 38: 'arr', 39: 'der', 40: 'abajo', 13: 'ok', 461: 'atras', 10009: 'atras', 27: 'atras', 8: 'atras'};
    /** Una tecla del control. true: era para aquí. */
    function tecla(k) {
      var que = CODIGO[k];
      if (!abierta && !sonando) return false;
      if (!que) return abierta;
      if (que === 'ok') { if (Date.now() - clic < 400) return true; teclaOk = Date.now(); }
      if (sonando) { if (que === 'ok' || que === 'atras') apaga('quitar'); else if (que === 'der') apaga('mas'); return true; }
      op.sonido(que === 'ok' ? 'abrir' : que === 'atras' ? 'cerrar' : que === 'izq' || que === 'arr' ? 'antes' : 'despues');
      hace(que); if (abierta && !(vista && vista.yendo) && / viva/.test(vista.className)) quieta();
      return true;
    }
    raiz.addEventListener('wheel', function (e) { e.preventDefault(); if (e.deltaY && !sonando && /^(despensa|recetas)$/.test(S.en)) hace(e.deltaY > 0 ? 'abajo' : 'arr'); });

    /** `p`: {parte: 'despensa'|'cocino'|'recetas'|'hoy'|'musica', receta: id}. Sin nada, sigue la receta que se está cocinando. */
    function entra(p) {
      var r = p.receta && recetaDe(p.receta), c = D.cocina, t = VISTA.indexOf(p.parte);
      S.arriba = false; S.deReceta = false; S.cola = null; S.i = S.op = S.col = 0;
      if (r) { S.tab = 2; S.re = RECETAS.indexOf(r); return empieza(r); }
      if (t < 0 && c && recetaDe(c.receta)) { S.tab = 2; S.receta = recetaDe(c.receta); S.re = RECETAS.indexOf(S.receta); S.n = c.paso; return ir('cocinar'); }
      S.tab = Math.max(0, t); ir(VISTA[S.tab]);
    }
    function abrir(p) {
      p = p || {};
      abierta = true; pend = null; lugar = null; raiz.className = 've'; pintaHora(); musicaEn = 0;
      if (op.tapa) op.tapa(true);
      S.en = ''; nueva(960, 420); cabeza('Despensa y recetas'); pie('', []); lugar = [-1, 0]; anchos = null;
      // entra con lo de ahora (el celular o Alexa pudieron mover la receta); si la red tarda, con lo último que se supo
      var ya = false;
      function pasa(bien) { if (ya || !abierta) return; if (!D) { if (!bien) sinRed(); return; } ya = true; entra(p); }
      if (D) setTimeout(function () { pasa(true); }, 900);
      catalogo(function (ok) { if (!ok) return pasa(false); refresca(pasa); });
      clearTimeout(sondeo); sondeo = setTimeout(sondea, 4000);
      leeMusica(); musicaEn = Date.now() + 9000;
    }
    function cerrar() {
      abierta = false; pend = null; clearTimeout(asienta); corren.innerHTML = '';
      if (op.tapa) op.tapa(false);
      setTimeout(function () { if (!abierta) cada(raiz.querySelectorAll('.vista'), function (v) { quita(v); }), vista = null, listas = [], previas = {}; }, 420);
      if (!sonando) raiz.className = ''; if (op.alCerrar) op.alCerrar();
    }

    sondeo = setTimeout(sondea, op.espera || 8000);
    return {abrir: abrir, cerrar: cerrar, abierta: function () { return abierta; }, tecla: tecla, S: S};
  }

  window.AuroraCocina = {crear: crear};
})();

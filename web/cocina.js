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

    var COSAS = [], RECETAS = [], PLATOS = {}, AVISOS = {}, COSA = {}, D = null, M = null, est = {}, cant = {}, corrido = 0;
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

    // los timers
    function ahora() { return Date.now() + corrido; }
    function quedan(t) { return t.fin ? Math.max(0, Math.ceil((Date.parse(t.fin) - ahora()) / 1000)) : t.quedan || 0; }
    function timerDe(id, cual) { return ((D && D.timers) || []).filter(function (t) { return t.receta === id && t.cual === cual; })[0]; }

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
    function queHora() { var d = new Date(); return op.hora || d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
    function pintaHora() { hora.textContent = queHora(); }
    function di(t) { aviso.textContent = t; aviso.className = 'ab aviso corte on'; clearTimeout(avisoT); avisoT = setTimeout(function () { aviso.className = 'ab aviso corte'; }, 4200); }

    var S = {en: 'despensa', tab: 0, arriba: false, col: 0, i: 0, op: 0, re: 0, id: '', num: null, cola: null, deReceta: false};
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
    // nuevo podía tardar 378 ms. Por eso ahora: 1) lo que puede venir después (las partes vecinas, la cosa en foco; en
    // acocinar.js, el paso siguiente) se arma antes, con la tele quieta, y espera fuera de la vista; 2) lo que no se puede tener listo se
    // arma cuando la pantalla vieja ya empezó a irse; 3) al cambiar solo se mueven capas ya dibujadas (transform y
    // opacity); 4) los anillos giran recién cuando todo se asentó.
    // Una tecla nueva cambia el destino de lo que se está moviendo: nada se pone en cola.
    var ensayo = false, listas = [], pend = null, lugar = null, asienta = 0, SE_VA = 480;
    /** Dónde queda una pantalla: qué tan adentro, y cuál es entre sus vecinas. */
    function donde() {
      var t = VISTA.indexOf(S.en === 'vacia' ? 'despensa' : S.en);
      if (S.en === 'guia') return [1, 0];
      if (S.en === 'marcar') return [1, S.cola ? -S.cola.length : 0];
      if (S.en === 'musica' && S.deReceta) return [2, 0];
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
        if (!abierta || pend || !vista || S.en === 'guia') return;
        if (!/ viva/.test(vista.className)) { pon(vista, 'ab vista aqui viva'); asienta = setTimeout(sigue, 120); return; }
        if (document.hidden) return;
        var quiero = !S.arriba && S.en === 'despensa' && S.col < 3 ? porCol[S.col][S.i].id : '', t, d, k;
        for (k in previas) if (k !== quiero) { quita(previas[k]); delete previas[k]; }
        if (quiero && !previas[quiero]) { preve(quiero); asienta = setTimeout(sigue, 120); return; }
        if (S.deReceta || VISTA.indexOf(S.en) < 0 && S.en !== 'vacia') return;
        for (d = 1; d < TABS.length; d++) for (k = -1; k < 2; k += 2) {
          t = S.tab + d * k;
          if (t >= 0 && t < TABS.length && !vale(t)) { prepara(t); asienta = setTimeout(sigue, 160); return; }
        }
      }, vista && / viva/.test(vista.className) ? 380 : 600);
    }
    /** La cosa en foco de la despensa, ya abierta: es lo que hace un OK. (Las de «A cocinar» las arma acocinar.js.) */
    var previas = {};
    function preve(id) { ensaya(function () { S.en = 'marcar'; S.id = id; S.cola = null; }, 'marcar', function () { previas[id] = vista; vista.s = {num: S.num, op: S.op}; }); }
    /** La lista de recetas recuerda en cuál se quedó: si cambió, la que estaba armada no sirve. */
    function vale(t) { var c = listas[t]; return c && (t !== 2 || c.re === S.re) ? c : null; }
    var COPIA = ['en', 'tab', 'arriba', 'col', 'i', 'op', 'deReceta'], TODO = COPIA.concat(['id', 'cola', 'num']);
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

    /** ¿Sigue siendo la pantalla a la que se va? Con teclas seguidas pudo empezar a irse antes de llegar. */
    function sigue(v) { return vista === v && !v.yendo; }
    /** Una pantalla nueva, vacía. La vieja se va hacia un lado o hacia el fondo; la nueva entra cuando ya está dibujada. */
    function nueva(lx, ly) {
      var va = el('ab vista lejos');
      raiz.insertBefore(va, sono); va.luz = [lx, ly];
      if (ensayo) { vista = va; return; }
      var aqui = donde(), r = pend ? pend.r : rumbo(lugar, aqui), vieja = vista;
      if (!pend) seVa(vieja, r[1]);
      lugar = aqui; vista = va; ponLuz(va.luz); pon(va, 'ab vista ya ' + r[0]);
      cuadro(function () {
        if (sigue(va)) cuadro(function () { if (sigue(va)) llegaYa(va); });
      });
    }
    function mueveFoco(x, y, w, h, si) { var f = vista.querySelector('.foco-caja'); f.style.width = w + 'px'; f.style.height = h + 'px'; f.style.transform = 'translate(' + x + 'px,' + y + 'px)'; f.style.opacity = si === false ? 0 : 1; }

    // Cada foto se abre una sola vez y queda ya recortada: abrirla de nuevo en cada pantalla costaba hasta 118 ms en la LG.
    var FOTO = {}, LADO = 464;
    function lienzo(l) { var c = document.createElement('canvas'); c.width = c.height = l; return c; }
    /** `z`: lo que da imagen(). Una foto queda recortada en su círculo; un dibujo, entero. */
    function abreFoto(im, z) {
      try {
        var c = lienzo(LADO), x = c.getContext('2d', {willReadFrequently: true}), w = LADO * parseFloat(z.tam || '100') / 100, h = w * im.naturalHeight / im.naturalWidth, q = (z.pos || '50% 50%').split(' ');
        if (z.tam) { x.beginPath(); x.arc(LADO / 2, LADO / 2, LADO / 2, 0, 7); x.clip(); }
        x.drawImage(im, (LADO - w) * parseFloat(q[0]) / 100, (LADO - h) * parseFloat(q[1]) / 100, w, h);
        FOTO[z.url] = c;
      } catch (e) {}
    }
    /** La pone ya abierta, de `d` px de lado; false: todavía no carga. */
    function copiaFoto(url, dentro, d) {
      if (!FOTO[url]) return false;
      var l = Math.min(LADO, Math.ceil(d)), c = lienzo(l);
      c.getContext('2d', {willReadFrequently: true}).drawImage(FOTO[url], 0, 0, l, l); c.style.width = c.style.height = '100%'; c.style.display = 'block'; dentro.appendChild(c);
      return true;
    }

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
      var z = r && imagen(r);
      if (z && z.tam) {
        var pl = el('plato', n);
        caja(pl, d * 0.1, d * 0.1, d * 0.8, d * 0.8);
        if (!copiaFoto(z.url, pl, d * 0.8)) { pl.style.backgroundImage = 'url(' + z.url + ')'; pl.style.backgroundSize = z.tam + ' auto'; pl.style.backgroundPosition = z.pos; }
      } else if (z) { pl = el('tres', n); if (!copiaFoto(z.url, pl, d * 0.82)) pl.style.backgroundImage = 'url(' + z.url + ')'; }
      else caja(el('brasa', n), d * 0.14, d * 0.14, d * 0.72, d * 0.72);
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
        nucleo(e, 400, o.r, o.t.total, o.t.listo, {hay: '#5cf2c2', poco: '#5cf2c2', falta: '#ffb341', sin: '#8fdcff'}[d[0]], imagen(o.r) ? '' : '<div class="num" style="font-size:110px">' + o.r.minutos + '</div><div class="de">min</div>');
        el('', e, esc(PLATOS[o.r.id][0].corto), 'h2'); el(d[0], e, esc(d[1]), 'p');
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
      nueva(1390, 480); cabeza(); el('ab cuantas', vista);
      var rollo = el('rollo', el('ab lista', vista)); el('ab foco-caja', rollo);
      cada(RECETAS, function (r, i) {
        var f = el('fila', rollo, '<h2>' + esc(r.nombre.replace(' en crema de rocoto', '')) + '</h2><p>' + CUANDO[r.cuando[0]] + ' · ' + r.minutos + ' min · ' + (r.porciones > 1 ? r.porciones + ' porciones' : '1 porción') + '</p>');
        f.style.top = i * 124 + 'px';
        // un nombre largo baja de letra hasta 32 px; si ni así entra, va el corto
        var h = f.querySelector('h2'), z = 42;
        while (h.scrollWidth > h.clientWidth && z > 32) h.style.fontSize = (z -= 2) + 'px';
        if (h.scrollWidth > h.clientWidth) h.innerHTML = esc(PLATOS[r.id][0].corto);
        toca(f, function () { if (!S.arriba && S.re === i) return false; S.arriba = false; S.re = i; });
      });
      focoRecetas();
    }
    function cifras(r) {
      return '<div><b>~' + r.kcal + '</b>kcal</div><div><b>' + (r.proteina || 0) + '</b>g proteína</div><div><b>' + r.carbos + '</b>g carbos</div><div><b>' + r.grasa + '</b>g grasa</div>';
    }
    function focoRecetas() {
      var y0 = Math.max(0, Math.min(RECETAS.length - 6, S.re - 3)), aba = RECETAS.length - y0 - 6;
      vista.querySelector('.rollo').style.transform = 'translateY(' + -y0 * 124 + 'px)';
      cada(vista.querySelectorAll('.fila'), function (e, i) { pon(e, 'fila toca' + (i === S.re && !S.arriba ? ' on' : i < y0 || i > y0 + 5 ? ' lejos' : '')); });
      mueveFoco(0, S.re * 124, 850, 116, !S.arriba);
      vista.querySelector('.cuantas').textContent = (y0 ? '▲ ' + y0 + ' más' : '') + (y0 && aba > 0 ? '   ' : '') + (aba > 0 ? '▼ ' + aba + ' más' : '');
      pie(S.arriba ? 'Elige una parte' : '<b>' + RECETAS.length + '</b> recetas · Volumen 1, El inicio', S.arriba ? ARRIBA : [['▲ ▼', 'elegir'], ['OK', 'cocinar'], ['Atrás', 'arriba']]);
      if (vista.ficha === S.re) return;
      var v = vista, primera = v.ficha === undefined; v.ficha = S.re; clearTimeout(v.espera);
      if (primera) ficha(v); else v.espera = setTimeout(function () { if (vista === v && S.en === 'recetas') ficha(v); }, 110);
    }
    function ficha(donde) {
      var vieja = donde.querySelector('.ficha:not(.fuera)'), r = RECETAS[S.re], v, d = dicho(tiene(r)), t = D && D.hoy[0];
      if (vieja) { vieja.className += ' fuera'; setTimeout(function () { quita(vieja); }, 260); }
      v = caja(el('ab ficha' + (vieja ? ' nueva' : ''), donde), 1010, 180, 826, 760);
      caja(nucleo(v, 430, r, r.pasos.length, r.pasos.length, '#4fd8ff', imagen(r) ? '' : '<div class="num" style="font-size:140px">' + r.minutos + '</div><div class="de">min</div>'), 198, 0);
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
      var dice = el('ab suena', vista, '<h1>' + esc(t) + '</h1><p>' + esc(p) + '</p>' + (ojo ? '<p class="ojo">' + ojo + '</p>' : ''));
      var c = el('ab opciones', vista), ancho = o.length * 444 - 24;
      window.Texto.cabe(dice, {alto: c.offsetTop - dice.offsetTop - 30, piso: 32});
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
        if (S.en === 'musica') musica(); else if (S.en === 'guia') ac.pinta(false);
      });
    }

    // MARK: - A cocinar: la receta entera, de elegirla a servirla, la pinta acocinar.js

    /** La foto o el dibujo de una receta; null: sus minutos. */
    function imagen(r) { return r.plato ? {url: r.plato, tam: r.id === 'revuelto-toro' ? '102%' : '106%', pos: r.id === 'revuelto-toro' ? '50% 45%' : '50% 53%'} : r.tres ? {url: r.tres} : null; }
    var ac = window.AuroraACocinar.crear({
      datos: function () { return D; }, musica: function () { return M; },
      receta: recetaDe, cosa: function (id) { return COSA[id].corto; }, plato: function (id, n) { return PLATOS[id][n - 1]; }, platos: function (id) { return PLATOS[id]; }, corto: function (id) { return PLATOS[id][0].corto; }, imagen: imagen, foto: copiaFoto,
      hora: queHora, reloj: reloj2, timer: timerDe, quedan: quedan,
      /** Los que corren en otro paso (o en otra receta): [nombre, segundos]. */
      corren: function (aqui) {
        var o = [], g = D.guia;
        cada(D.timers, function (t) { var r = recetaDe(t.receta); if (r && r.timers[t.cual] && !(g && g.receta === t.receta && aqui.indexOf(t.cual) >= 0)) o.push([r.timers[t.cual].nombre, quedan(t)]); });
        return o;
      },
      /** Lo que le queda del día, en renglones. */
      queda: function (p) {
        var k = kcalQuedan(p), f = Math.round(p.meta.proteina - p.comido.proteina);
        return ['<b class="q">' + (/quedan/.test(k) ? 'Te ' + k + ' kcal' : k.charAt(0).toUpperCase() + k.slice(1)) + '</b>'].concat(f > 0 ? ['y ' + (f > 1 ? 'faltan ' : 'falta ') + f + '\u00a0g de proteína.'] : ['y ya tienes tu proteína.']);
      },
      mueve: function (b, luego) { manda('guia', b, function (j) { if (j) llega(j); luego(j); }); },
      mueveTimer: mueveTimer,
      empezo: ponMusica,
      habla: function (t, fin) { op.habla(t, fin); },
      clic: function () { if (Date.now() - teclaOk < 400) return false; clic = Date.now(); op.sonido('abrir'); return true; },
      abre: function (parte, deReceta) { ac.cerrar(); raiz.className = 've'; S.tab = VISTA.indexOf(parte); S.arriba = false; S.deReceta = !!deReceta; S.i = S.op = S.col = 0; ir(parte); },
      sale: cerrar,
      /** Terminó: se pausa la música y Aurora vuelve a su inicio. */
      fin: function () { manda('fin', {}); D.guia = D.cocina = null; cerrar(); },
      deja: function () { manda('fin', {}); D.guia = D.cocina = null; cerrar(); }
    });
    function guia(b) {
      arma(); clearTimeout(asienta); setTimeout(function () { if (S.en === 'guia') { if (vista) pon(vista, 'ab vista aqui'); suelta(); } }, 700);   // debajo nada gira ni ocupa memoria
      raiz.className = 've guia'; S.en = 'guia'; corren.innerHTML = ''; ac.abrir(b); clearTimeout(sondeo); sondeo = setTimeout(sondea, 2500);
    }
    /** Al empezar con el control, la lista de cocinar entra en la Alexa de este cuarto. Con la voz la pone la Alexa. */
    function ponMusica() {
      if (!M || !M.conectada || !M.conLista || M.suena && M.suena.sonando) return;
      manda('musica', {accion: 'poner', destino: SALA ? 'alexa-sala' : 'alexa-cuarto'}, function (j) {
        if (j) M = j;
        if (!j || j.motivo) di('Spotify no contesta en la Alexa. Seguimos con la receta.');
        ac.pinta(false);
      });
    }
    function mueveTimer(receta, cual, accion, luego) {
      puestos[receta + cual] = true;
      manda('timer', {receta: receta, cual: cual, accion: accion}, function (j) {
        if (j) { corrido = Date.parse(j.ahora) - Date.now(); D.timers = j.timers; } else di('No pude mover el reloj. Prueba de nuevo.');
        pulso(); if (luego) luego(!!j);
      });
    }

    // MARK: - Un timer que suena, en cualquier pantalla de Aurora

    var sonT = 0, sonVeces = 0, puestos = {};
    function suena(t) {
      var r = recetaDe(t.receta), d = r.timers[t.cual];
      sonando = t; sonVeces = 0;
      var dilo = AVISOS[t.receta][t.cual];
      sono.innerHTML = '<div class="ab ola"></div><div class="ab ola dos"></div><h1 class="ab">¡Listo! ' + esc(d.nombre) + '</h1><p class="ab">' + (d.hasta ? 'Mira cómo va: puede necesitar hasta ' + reloj2(d.hasta) + '. · ' : '') + esc(r.nombre) + '</p>';
      var c = el('ab chips', sono), a = el('chip corte on toca', c, 'OK · Apagar'), b = el('chip corte toca', c, '▶ · Un minuto más');
      a.onclick = function () { apaga('quitar'); }; b.onclick = function () { apaga('mas'); };
      sono.className = 'ab sono on'; raiz.className = S.en === 'guia' && abierta ? 've guia' : 've';
      clearInterval(sonT);
      // suena donde se cocina o donde se puso; en la otra tele solo se ve (puede haber alguien durmiendo)
      var conSonido = abierta || puestos[t.receta + t.cual];
      function toque() { if (conSonido && sonVeces++ < 24) op.sonido('timer'); }
      toque();
      // lo dice la tele si se cocina con su control; si se le habla a la Alexa, solo suena
      if (conSonido && !(D.guia && D.guia.canal === 'voz')) setTimeout(function () { if (sonando === t) op.habla(dilo, function () {}); }, 1100);
      sonT = setInterval(toque, 2500);
    }
    function calla() { sonando = null; clearInterval(sonT); sono.className = 'ab sono'; if (!abierta) raiz.className = ''; }
    function apaga(accion) { var t = sonando; if (!t) return; calla(); if (accion === 'quitar') ac.hecho(t); D.timers = D.timers.filter(function (x) { return x !== t; }); mueveTimer(t.receta, t.cual, accion); }

    /** Cada segundo, solo si algo corre o la pantalla está abierta. */
    function pulso() {
      if (op.fuera && op.fuera()) { if (sonando) calla(); if (abierta) cerrar(); return; }   // la alarma de la mañana, o la tele que se apaga
      if (!D) return;
      var otros = [], listo = null;
      cada(D.timers, function (t) {
        var r = recetaDe(t.receta); if (!r || !r.timers[t.cual]) return;
        if (t.fin && !quedan(t)) { listo = listo || t; return; }
        otros.push('<span>' + esc(r.timers[t.cual].nombre) + '<b>' + reloj2(quedan(t)) + '</b></span>');
      });
      if (sonando && !D.timers.some(function (t) { return t.receta === sonando.receta && t.cual === sonando.cual && t.fin && !quedan(t); })) calla();   // lo apagaron en otra pantalla
      if (listo && !sonando && op.puede()) suena(listo);
      if (!abierta || pend) return;
      if (S.en === 'guia') return ac.tic();
      var h = otros.slice(0, 3).join(''); if (corren.innerHTML !== h) corren.innerHTML = h;
    }
    setInterval(function () { pintaHora(); if (abierta || (D && D.timers.length)) pulso(); }, 1000);

    // MARK: - Leer y mandar

    var cerrada = '', cambios = 0, enCamino = 0, sondeo = 0, musicaEn = 0;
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
        // la receta la movió la Alexa, el celular o la otra tele: esta la sigue; si la dejaron, se cierra
        else if (S.en === 'guia') { if (antes.guia && !j.guia) return cerrar(); ac.pinta(false); }
        else if (deVoz(j.guia, j.ahora) && !(antes.guia && antes.guia.actualizado === j.guia.actualizado)) guia();
      }
      pulso();
    }
    function catalogo(luego) {
      if (COSAS.length) return luego(true);
      op.api.get('catalogo', function (j) {
        if (!j) return luego(false);
        COSAS = j.cosas; RECETAS = j.recetas; PLATOS = j.platos; AVISOS = j.avisos;
        cada(COSAS, function (c) { COSA[c.id] = c; c.corto = c.nombre.replace(/ \(.*| para el ceviche| en bolsitas| en agua| natural| entero| magro| descremada o light| light$/g, ''); });
        // la foto viaja con la app; una receta nueva sale con sus minutos hasta la próxima instalación
        cada(RECETAS, function (r) {
          var im = new Image(), k = r.foto ? 'plato' : 'tres';
          r[k] = 'recetas/' + (r.foto ? r.foto.split('/').pop() : r.id + '.webp');
          im.onload = function () { abreFoto(im, imagen(r)); };
          im.onerror = function () { r[k] = null; arma(); suelta(); if (!abierta) return; if (/^(cocino|recetas)$/.test(S.en)) DIBUJA[S.en](); else if (S.en === 'guia') ac.repinta(); };
          im.src = r[k];
        });
        luego(true);
      });
    }
    /** Abierta, cada 4 s; cerrada, cada minuto, por si alguien puso un timer desde el celular. Con la app tapada, nada. */
    function sondea() {
      clearTimeout(sondeo);
      sondeo = setTimeout(sondea, abierta ? (S.en === 'guia' ? 2500 : 4000) : 60000);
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

    var DIBUJA = {despensa: despensa, vacia: despensa, cocino: cocino, recetas: recetas, hoy: hoy, sabe: sabe, musica: musica, marcar: marcar};
    var FOCO = {despensa: focoDespensa, vacia: focoVacia, cocino: focoCocino, recetas: focoRecetas, hoy: focoHoy, musica: focoMusica, marcar: focoMarcar};
    /** A otra pantalla: la de ahora empieza a irse en este cuadro. Si la nueva no estaba lista, se arma en el siguiente. */
    function ir(en) {
      var t = VISTA.indexOf(en), c, r;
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
      if (en === 'marcar' && !S.cola && !pend && (c = previas[S.id])) {
        delete previas[S.id];
        S.num = c.s.num; S.op = c.s.op;
        r = rumbo(lugar, aqui); seVa(vista, r[1]);
        lugar = aqui; vista = c; ponLuz(c.luz); cabeza(c.titulo);
        focoMarcar();
        pon(c, 'ab vista ya ' + r[0]); window.getComputedStyle(c).opacity; llegaYa(c);
        return pulso();
      }
      if (pend) { pend.en = en; return; }   // otra tecla antes de armarla: se arma solo la última
      r = rumbo(lugar, aqui);
      pend = {en: en, r: r};
      if (t >= 0 && !S.deReceta) cabeza();
      seVa(vista, r[1]);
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

    function hace(k) {
      // una pestaña tras otra no espera a armar la de en medio
      if (pend && !(S.arriba && VISTA.indexOf(S.en) >= 0 && (k === 'izq' || k === 'der'))) arma();
      var iz = k === 'izq', de = k === 'der', ar = k === 'arr', ab = k === 'abajo', ok = k === 'ok', at = k === 'atras', o;
      if (S.en === 'sinred') { if (at) cerrar(); return; }
      if (S.en === 'sabe') { if (at || ok) ir('hoy'); return; }
      if (S.en === 'marcar') {
        if (at) { S.cola = null; return ir('despensa'); }
        if (iz && S.op) S.op--; if (de && S.op < 2) S.op++;
        if ((ar || ab) && COSA[S.id].cantidad) S.num = Math.max(0, Math.min(99, (S.num || 0) + (ar ? 1 : -1)));
        return ok ? guarda() : focoMarcar();
      }
      if (S.en === 'musica' && S.deReceta && at) { S.deReceta = false; return guia(); }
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
      if (S.en === 'cocino') { if (iz && S.op) S.op--; if (de && S.op < orden.length - 1) S.op++; if (ar) S.arriba = true; return ok ? guia({haz: 'plato', receta: orden[S.op].r.id}) : foco(); }
      if (S.en === 'recetas') { if (ar) { if (S.re) S.re--; else S.arriba = true; } if (ab && S.re < RECETAS.length - 1) S.re++; return ok ? guia({haz: 'plato', receta: RECETAS[S.re].id}) : foco(); }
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
      if (S.en === 'guia') return ac.hace(que), true;
      hace(que); if (abierta && !(vista && vista.yendo) && / viva/.test(vista.className)) quieta();
      return true;
    }
    raiz.addEventListener('wheel', function (e) { e.preventDefault(); if (e.deltaY && !sonando && /^(despensa|recetas)$/.test(S.en)) hace(e.deltaY > 0 ? 'abajo' : 'arr'); });

    /** `p`: {parte: 'despensa'|'cocino'|'recetas'|'hoy'|'musica', receta: id}, o {voz: true} si la abre la Alexa. Sin nada, «A cocinar» (o la receta que ya está en el fuego). */
    function entra(p) {
      var r = p.receta && recetaDe(p.receta), t = VISTA.indexOf(p.parte);
      S.arriba = false; S.deReceta = false; S.cola = null; S.i = S.op = S.col = 0;
      if (r) return guia({haz: 'plato', receta: r.id});
      if (t < 0) return guia(p.voz ? null : {haz: 'abre'});
      S.tab = t; ir(VISTA[t]);
    }
    function abrir(p) {
      p = p || {};
      abierta = true; pend = null; lugar = null; raiz.className = 've'; pintaHora(); musicaEn = 0;
      if (op.tapa) op.tapa(true);
      S.en = ''; nueva(960, 420); cabeza('Un momento'); pie('', []); lugar = [-1, 0]; anchos = null;
      // entra con lo de ahora (el celular o Alexa pudieron mover la receta); si la red tarda, con lo último que se supo
      var ya = false;
      function pasa(bien) { if (ya || !abierta) return; if (!D) { if (!bien) sinRed(); return; } ya = true; entra(p); }
      if (D) setTimeout(function () { pasa(true); }, 900);
      catalogo(function (ok) { if (!ok) return pasa(false); refresca(pasa); });
      clearTimeout(sondeo); sondeo = setTimeout(sondea, 4000);
      leeMusica(); musicaEn = Date.now() + 9000;
    }
    /** Lo último lo movió la voz, hace menos de tres minutos, y no se cerró aquí después: la tele que esté a la vista se abre. */
    function deVoz(g, ahora) { return g && g.fase && g.canal === 'voz' && g.actualizado > cerrada && Date.parse(ahora) - Date.parse(g.actualizado) < 180000; }
    function mira() {
      if (abierta || document.hidden || !op.puede()) return;
      op.api.get('guia', function (g) { if (g && deVoz(g, g.ahora) && !abierta && op.puede()) op.pide({voz: true}); });
    }
    setInterval(mira, 8000);
    document.addEventListener('visibilitychange', mira);
    function cerrar() {
      if (D && D.guia) cerrada = D.guia.actualizado;
      ac.cerrar(); S.en = ''; abierta = false; pend = null; clearTimeout(asienta); corren.innerHTML = '';
      if (op.tapa) op.tapa(false);
      setTimeout(function () { if (!abierta) cada(raiz.querySelectorAll('.vista'), function (v) { quita(v); }), vista = null, listas = [], previas = {}; }, 420);
      if (!sonando) raiz.className = ''; if (op.alCerrar) op.alCerrar();
    }

    sondeo = setTimeout(sondea, op.espera || 8000);
    return {abrir: abrir, cerrar: cerrar, abierta: function () { return abierta; }, tecla: tecla, S: S};
  }

  window.AuroraCocina = {crear: crear};
})();

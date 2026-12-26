/* «A cocinar» en las dos teles: de «vamos a cocinar» hasta servir, con el control o hablándole a la Alexa (Tony, 2026-12-26).
 *
 * AuroraACocinar.crear(op) da {pinta, abrir, cerrar, abierta, hace, tic}. Lo usa cocina.js, que lee y manda los datos: en qué
 * pantalla va, para cuántos, cada paso y lo que Aurora dice los decide Aurora (la misma guía para las teles y la Alexa), y
 * aquí solo se pintan. Una receta nueva sale sola: su foto es recetas/<id>.webp y sin foto se ven sus minutos. Solo ES5. */
(function () {
  'use strict';

  // las cosas que tienen dibujo propio (cosas/<id>.webp); la mesa los usa si los tienen todas
  var DIBUJO = {'huevos': 1, 'atun': 1, 'tomate': 1, 'palta': 1, 'pimiento': 1, 'aceite-oliva': 1, 'sal': 1, 'pimienta': 1};
  var KC = '#e9b294', PR = '#5cf2c2', CA = '#4fd8ff', GR = '#ffb341', GRIS = '#8fdcff';
  var CUANDO = {primera: 'primera comida', almuerzo: 'almuerzo', cena: 'cena', todo: 'todo el día'};
  var N = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'];

  function crear(op) {
    var raiz = document.createElement('div'); raiz.id = 'ac'; document.body.appendChild(raiz);
    var S = {en: '', b: 0, re: '', q: 0, n: 1, comen: [0, 0, 0, 0], sub: '', cual: 0, pide: '', mira: '', hoja: -1};
    var abierta = false, vista = null, botones = [], clave = '', dicho = '', calla = 0, ocupado = 0, hechos = {}, ensayo = null, previas = {}, asienta = 0, callado = false;

    // MARK: - Ayudas

    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function el(cls, dentro, html, tag) { var e = document.createElement(tag || 'div'); e.className = cls; if (html) e.innerHTML = html; if (dentro) dentro.appendChild(e); return e; }
    function caja(e, x, y, w, h) { e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; if (h) e.style.height = h + 'px'; return e; }
    function cada(l, f) { for (var i = 0; i < l.length; i++) f(l[i], i); }
    function baja(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
    function mil(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/, ' '); }
    function media(n) { return n % 1 ? (n > 1 ? Math.floor(n) : '') + '½' : String(n); }
    function gente(n) { return N[n] + (n > 1 ? ' personas' : ' persona'); }
    var reloj = op.reloj;
    function borde(e, w, h) { e.insertAdjacentHTML('beforeend', '<svg class="borde"><path d="M20 .5H' + (w - 0.5) + 'V' + (h - 20) + 'L' + (w - 20) + ' ' + (h - 0.5) + 'H.5V20Z" fill="none" stroke="rgba(79,216,255,.42)"/><path d="M' + (w - 18) + ' 0H' + w + 'V18M0 ' + (h - 18) + 'V' + h + 'H18" fill="none" stroke="#bfefff" stroke-width="3"/></svg>'); }
    function panel(cls, x, y, w, h) { var e = caja(el('ab ' + cls, vista), x, y, w, h); caja(el('ab panel corte', e), 0, 0, w, h); borde(e, w, h); return e; }

    /** Un texto que siempre cabe en `w`×`h` (texto.js, la regla de todas las pantallas). */
    function aj(t, w, h, entero) { return '<s class="aj' + (entero ? ' entero' : '') + '" data-w="' + w + '" data-h="' + h + '">' + t + '</s>'; }
    function ajusta(dentro) {
      window.Texto.ajusta(dentro);
      // un nombre de dos líneas en un cuadro chico: la cantidad baja de letra
      cada(dentro.querySelectorAll('.ing.chica'), function (e) { if (e.querySelector('h3').offsetHeight > 50) e.className += ' dos'; });
    }

    /** El núcleo: el plato (o la brasa de Aurora) y su anillo, de `de` tramos con `van` encendidos; con `aro`, uno que se vacía. */
    function nucleo(dentro, d, r, de, van, color, texto, aro) {
      var n = el('nucleo', dentro), s = '', i, paso = 360 / de, hueco = de > 1 ? Math.min(4, 60 / de) : 0, im = r && op.imagen(r), ray = '';
      n.style.width = n.style.height = d + 'px';
      function q(a, k) { a = (a - 90) * Math.PI / 180; return (50 + k * Math.cos(a)).toFixed(2) + ' ' + (50 + k * Math.sin(a)).toFixed(2); }
      if (aro) s = '<circle cx="50" cy="50" r="47" fill="none" stroke="rgba(79,216,255,.22)" stroke-width="1.2"/><circle class="aro" cx="50" cy="50" r="47" fill="none" stroke="' + color + '" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="295.3" stroke-dashoffset="0" transform="rotate(-90 50 50)"/>';
      else for (i = 0; i < de; i++) { var a = i * paso + hueco / 2, b = de === 1 ? 359.9 : (i + 1) * paso - hueco / 2; s += '<path d="M' + q(a, 47) + 'A47 47 0 ' + (b - a > 180 ? 1 : 0) + ' 1 ' + q(b, 47) + '" fill="none" stroke="' + (i < van ? color : 'rgba(79,216,255,.24)') + '" stroke-width="' + (i < van ? 2.1 : 1.2) + '"/>'; }
      for (i = 0; i < 72; i++) ray += 'M' + q(i * 5, 42.6) + 'L' + q(i * 5, i % 6 ? 43.6 : 44.6);
      el('brasa' + (im ? ' suave' : ''), n);
      if (im) {   // la foto ya está abierta en cocina.js: volver a abrirla en cada pantalla se nota en la LG
        var f = el(im.tam ? 'foto' : 'tres', n);
        if (!op.foto(im.url, f, d * 0.82)) { f.style.backgroundImage = 'url(' + im.url + ')'; if (im.tam) { f.style.backgroundSize = im.tam + ' auto'; f.style.backgroundPosition = im.pos; } }
      }
      else if (r && !texto) texto = '<b style="font-size:' + Math.round(d * 0.3) + 'px">' + r.minutos + '</b><span>min</span>';
      n.insertAdjacentHTML('beforeend', '<svg class="gira" viewBox="0 0 100 100"><path d="' + ray + '" stroke="rgba(143,220,255,.55)" stroke-width=".3"/></svg><svg class="gira r" viewBox="0 0 100 100"><path d="M' + q(20, 49.6) + 'A49.6 49.6 0 0 1 ' + q(70, 49.6) + 'M' + q(200, 49.6) + 'A49.6 49.6 0 0 1 ' + q(250, 49.6) + '" fill="none" stroke="rgba(143,220,255,.6)" stroke-width=".4"/></svg><svg viewBox="0 0 100 100">' + s + '</svg>');
      if (texto) el('dentro', n, texto);
      return n;
    }

    // MARK: - El marco que no se mueve

    var luz = el('ab luz', raiz); el('ab marca', raiz, 'A cocinar');
    var suena = el('ab suena', raiz), hora = el('ab hora', raiz), corren = el('ab corren', raiz);
    var orbe = el('ab orbe', raiz, '<i></i><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="none" stroke="rgba(143,220,255,.55)" stroke-width="1"/><circle cx="50" cy="50" r="40" fill="none" stroke="rgba(143,220,255,.4)" stroke-width=".8" stroke-dasharray="2 5"/></svg>'), frase = el('ab frase', raiz);

    function guia() { var d = op.datos(); return ensayo || d && d.guia; }
    function plato() { var g = guia(); return g && g.receta ? op.plato(g.receta, g.personas) : null; }

    /** Lo que Aurora dice queda escrito y el núcleo palpita mientras dura. `voz`: además lo dice la tele. */
    function di(t, voz) {
      if (t === dicho) return;   // la misma frase en el paso siguiente no se repite
      dicho = t;
      frase.innerHTML = aj(esc(t).replace('Tony! ', 'Tony!<br>'), S.en === 'saludo' ? 1700 : 1760, S.en === 'saludo' ? 134 : 102, true); ajusta(frase);
      var animo = /^(saludo|servir|cierre)$/.test(S.en) ? 'feliz' : S.en === 'prepara' && /falta|Falta/.test(t) ? 'ojo' : '';
      orbe.className = 'ab orbe habla ' + animo;
      function fin() { orbe.className = 'ab orbe ' + animo; }
      clearTimeout(calla);
      if (voz) op.habla(t, function () { if (dicho === t) fin(); }); else calla = setTimeout(fin, 900 + t.length * 62);
    }
    function pie(oye, teclas) {
      var e = vista.querySelector('.pie') || el('ab pie', vista);
      e.innerHTML = '<div class="di">' + (oye && oye.length < 44 ? 'Dilo: <b>«' + esc(oye) + '»</b>' : '') + '</div><div>' + teclas.map(function (t) { return '<kbd>' + t[0] + '</kbd>' + t[1]; }).join('') + '</div>';
    }
    /** Lo que se le puede decir ahora: con la Alexa escuchando, la frase sola; en un paso, la rutina entera. */
    function dilo(t, rutina) { var g = guia(); return g && g.canal === 'voz' && !rutina ? t : rutina ? 'Alexa, ' + rutina : ''; }
    /** Botones centrados: [texto, qué hace, clase]. */
    function fila(y, l, cls) {
      var f = el('ab botones', vista.querySelector('.cuerpo') || vista); f.style.top = y + 'px';
      cada(l, function (x, i) { var e = el((cls || 'bot') + ' corte', f, x[0]); e.onclick = function () { S.b = i; foco(); toque('ok'); }; e.onmouseover = function () { if (S.b !== i) { S.b = i; foco(); if (S.en === 'plato') pintaPlato(); } }; botones.push([e, x[1]]); });
      S.b = Math.max(0, Math.min(S.b, l.length - 1)); foco();
    }
    function foco() { cada(botones, function (x, i) { var c = x[0].className.replace(' on', '') + (i === S.b ? ' on' : ''); if (x[0].className !== c) x[0].className = c; }); }
    // una pantalla que ya se va, o que espera armada, no recibe el puntero
    cada(['click', 'mouseover'], function (q) { raiz.addEventListener(q, function (e) { if (!vista || !vista.contains(e.target)) e.stopPropagation(); }, true); });
    function toque(t) { if (op.clic()) hace(t); }

    // MARK: - De una pantalla a otra (el mismo movimiento que cocina.js)

    var FASES = ['saludo', 'elige', 'plato', 'prepara', 'paso', 'servir', 'comieron', 'cierre'];
    function clase(v, c) { if (v.className !== c) v.className = c; }
    function quita(v) { if (v && v.parentNode) v.parentNode.removeChild(v); }
    /** El siguiente cuadro; con la app tapada no hay cuadros, y sigue igual. */
    function cuadro(f) { var ya = false; function v() { if (!ya) { ya = true; f(); } } requestAnimationFrame(v); setTimeout(v, 120); }
    /** Por dónde entra la nueva y por dónde se va la vieja: la receta avanza hacia un lado; notas, relojes y cantidades están adentro. */
    function rumbo(a, b) {
      if (!a) return ['hondo', 'cerca'];
      if (a.hondo !== b.hondo) return b.hondo ? ['hondo', 'cerca'] : ['cerca', 'hondo'];
      var d = FASES.indexOf(b.en) - FASES.indexOf(a.en) || b.paso - a.paso;
      return a.hondo || !d ? ['igual', 'igual'] : d > 0 ? ['der', 'izq'] : ['izq', 'der'];
    }
    function vacia(en, sub, paso) { var v = el('ab vista lejos', raiz); v.donde = {en: en, hondo: !!sub, paso: paso || 0}; return v; }
    /** Cambia a `v`, ya dibujada. La vieja empieza a irse; entre pasos el núcleo se queda en su sitio y se mueve lo demás. */
    function entra(v, vieja) {
      var r = rumbo(vieja && vieja.donde, v.donde), q = vieja && vieja.donde.en === 'paso' && v.donde.en === 'paso' && !v.donde.hondo && !vieja.donde.hondo ? ' queda' : '';
      if (vieja) { clase(vieja, 'ab vista sale ' + r[1] + q + (/ viva/.test(vieja.className) ? ' viva' : '')); setTimeout(function () { quita(vieja); }, 480); }
      clase(luz, 'ab luz quieta');
      clase(v, 'ab vista ya ' + r[0] + q);
      cuadro(function () { cuadro(function () { if (vista === v) { clase(v, 'ab vista aqui' + q); quieta(); } }); });
    }
    /** Lo que espera a que nada se mueva: que todo gire y armar el paso siguiente y el anterior. */
    function quieta() {
      clearTimeout(asienta);
      asienta = setTimeout(function sigue() {
        if (!abierta || !vista || document.hidden) return;
        if (!/ viva/.test(vista.className)) { clase(vista, 'ab vista aqui viva'); clase(luz, 'ab luz'); asienta = setTimeout(sigue, 120); return; }
        var l = vecinas(), k, i;
        for (k in previas) if (!l.some(function (g) { return claveDe('paso', g) === k; })) { quita(previas[k].v); delete previas[k]; }
        for (i = 0; i < l.length; i++) if (!previas[claveDe('paso', l[i])]) { prepara(l[i]); asienta = setTimeout(sigue, 120); return; }
      }, 600);
    }
    /** Los pasos a los que se puede ir desde aquí: la guía, como quedaría. */
    function vecinas() {
      var g = guia(), o = [], n = g && g.receta && plato().pasos.length;
      function con(p) { var c = {}; for (var k in g) c[k] = g[k]; c.fase = 'paso'; c.paso = p; c.empezada = true; o.push(c); }
      if (S.en === 'paso') { if (g.paso < n) con(g.paso + 1); if (g.paso > 1) con(g.paso - 1); }
      else if (g && (S.en === 'prepara' || g.fase === 'paso')) con(g.empezada ? g.paso : 1);
      return o;
    }
    /** Arma un paso sin mostrarlo, y deja todo como estaba. */
    function prepara(g) {
      var v0 = vista, b0 = botones, s0 = {b: S.b, firma: S.firma, en: S.en};
      ensayo = g; vista = vacia('paso', '', g.paso); botones = []; S.en = 'paso';
      try { V.paso(); ajusta(vista); previas[claveDe('paso', g)] = {v: vista, botones: botones, b: S.b, firma: S.firma}; }
      finally { ensayo = null; vista = v0; botones = b0; S.b = s0.b; S.firma = s0.firma; S.en = s0.en; }
    }
    function olvida() { for (var k in previas) quita(previas[k].v); previas = {}; }

    // MARK: - Pedir a Aurora

    /** Mueve la guía y pinta lo que contesta. Mientras contesta no se manda otra cosa (dos OK seguidos no saltan dos pasos). */
    function mueve(b) {
      if (Date.now() - ocupado < 12000) return;
      ocupado = Date.now();       // de un paso a otro no se espera a la red: la pantalla ya está armada y lo que Aurora dice llega enseguida
      var antes = guia(); if (antes && antes.fase === 'paso' && b.haz === 'paso') { antes.paso = b.n; S.sub = ''; callado = true; pinta(true); callado = false; }
      raiz.className += ' espera';
      op.mueve(b, function (j) {
        ocupado = 0; raiz.className = raiz.className.replace(/ espera/g, '');
        if (!abierta) return;
        var g = guia();
        if (j) { S.sub = ''; pinta(true, j.habla); if (b.haz === 'empieza' && !(g && g.empezada)) op.empezo(); return; }
        // sin red la receta no se frena: los pasos ya están aquí
        if (g && g.fase === 'paso' && b.haz === 'paso') { g.dice = {es: 'No llego a Aurora: los pasos siguen aquí, pero no en la Alexa ni en el celular.'}; pinta(true); }
        else di('No llego a Aurora. Prueba de nuevo.');
      });
    }

    // MARK: - Las pantallas

    var V = {
      saludo: function () {
        var d = op.datos(), m = op.musica(), o = d.orden, salen = o.filter(function (x) { return x.sale; }).length;
        caja(nucleo(vista, 500, null, 6, 6, CA), 710, 262).className += ' centro';
        cada(o.slice(0, 6), function (x, i) { var k = i >> 1, lado = i % 2 ? 1 : -1, t = [230, 180, 140][k], cx = 960 + lado * [397, 624, 806][k]; caja(nucleo(vista, t, op.receta(x.receta), 1, 1, tono(x)), cx - t / 2, 512 - t / 2); });
        var s = m && m.suena && m.suena.sonando ? m.suena : null, c = [
          ['Recetas y tu día', o.length + ' recetas', '', function () { op.abre('recetas'); }],
          [s ? s.cancion : m && m.conectada ? 'Lista de cocinar' : 'Música', s ? 'suena en ' + (s.aparato || 'Spotify') : !m ? 'un momento' : !m.conectada ? 'Spotify sin conectar' : m.conLista ? 'entra al empezar' : 'falta elegir la lista', s || m && m.conLista ? '' : 'ojo', function () { op.abre('musica'); }],
          ['Despensa', d.despensaEsta === 'sin' ? 'sin revisar' : d.despensaEsta === 'vacia' ? 'vacía' : salen > 1 ? 'te salen ' + salen + ' platos' : salen ? 'te sale 1 plato' : 'ningún plato completo', salen && d.despensaEsta === 'normal' ? '' : 'ojo', function () { op.abre('despensa'); }]];
        cada(c, function (x, i) {
          var e = panel('aviso', 84 + i * 592, 792, 568, 146);
          el('', e, '<b>' + aj(esc(x[0]), 500, 54) + '</b><span class="' + x[2] + '">' + aj(esc(x[1]), 500, 44) + '</span>').style.position = 'relative';
          e.onclick = function () { S.b = i + 1; pintaSaludo(); toque('ok'); }; e.onmouseover = function () { S.b = i + 1; pintaSaludo(); };
          botones.push([e, x[3]]);
        });
        S.b = 0; pintaSaludo();
      },
      elige: function () {
        var o = op.datos().orden;
        if (!o.some(function (x) { return x.receta === S.re; })) S.re = o[0].receta;
        cada(o, function (x) { var e = el('ab item', vista); caja(nucleo(e, 500, op.receta(x.receta), x.total, x.total - x.falta, tono(x)), 0, 0); e.onclick = function () { if (S.re === x.receta) return toque('ok'); S.re = x.receta; pintaElige(); }; });
        el('ab lado l', vista); el('ab lado r', vista); el('ab elegido', vista); pintaElige();
      },
      plato: function () {
        var p = plato(), r = op.receta(p.receta);
        caja(nucleo(vista, 450, r, 1, 1, CA), 735, 250); el('ab tiempos', vista);
        cada([['Kilocalorías', 'kcal', KC, 84, 250, ''], ['Proteína', 'proteina', PR, 1246, 250, 'g'], ['Carbohidratos', 'carbos', CA, 84, 494, 'g'], ['Grasa', 'grasa', GR, 1246, 494, 'g']], function (x) {
          var e = panel('cifra', x[3], x[4], 590, 226);
          e.querySelector('.panel').style.background = 'linear-gradient(160deg, ' + rgba(x[2], 0.28) + ', ' + rgba(x[2], 0.08) + ' 45%, rgba(2,7,12,.94))';
          el('barra', e).style.background = x[2];
          e.insertAdjacentHTML('beforeend', '<h3 style="color:' + x[2] + '">' + x[0] + '</h3><b>' + (r[x[1]] || 0) + (x[5] ? '<em>' + x[5] + '</em>' : '') + '</b><p data-c="' + x[1] + '"></p>');
        });
        var l = []; for (var n = 1; n <= op.platos(p.receta).length; n++) l.push([n, elegir(n)]);
        S.b = p.personas - 1; fila(796, l, 'num'); pintaPlato();
      },
      prepara: function () {
        var g = guia(), p = plato(), c = p.ingredientes.length, cols = c > 15 ? 6 : c > 12 ? 5 : c > 10 || c <= 8 && c % 4 === 0 ? 4 : c > 8 ? 5 : 3, filas = Math.ceil(c / cols), w = Math.floor(1776 / cols) - 24, h = filas > 3 ? 136 : filas === 3 ? 186 : 286;
        var fotos = h > 200 && p.ingredientes.every(function (x) { return DIBUJO[x.cosa]; }), m = el('ab mesa', vista), falta = g.cruces.some(function (q) { return q.e === 'falta'; });
        cada(p.ingredientes, function (x, i) {
          var q = g.cruces[i], e = el('ing ' + q.e + (fotos ? ' foto' : h < 200 ? ' chica' : ' alta'), m), a = fotos ? w - 200 : w - (cols > 5 ? 12 : 32);
          e.style.width = w + 'px'; e.style.height = h + 'px'; caja(el('ab panel corte', e), 0, 0, w, h); el('tapa', e);
          if (fotos) e.insertAdjacentHTML('beforeend', '<img alt="" src="cosas/' + x.cosa + '.webp">');
          el('tx', e, '<h3>' + aj(esc(cols > 5 ? op.cosa(x.cosa) : x.nombre), a, 50) + '</h3><b>' + aj(x.total, a, 92) + '</b>' + (h < 200 ? '<p' + (q.e === 'hay' ? '>' + aj(x.cada, a, 40) : ' class="e">' + aj(cols > 5 ? q.t.replace(/^tienes.*, /, '') : q.t, a, 40)) + '</p>' : '<p>' + aj(x.cada, a, 44) + '</p><p class="e">' + aj(q.t, a, fotos ? 74 : 44) + '</p>'));
        });
        var b = [[g.empezada ? 'Seguir en el paso ' + g.paso : falta ? 'Seguir igual' : 'Empezar', function () { if (g.fase === 'paso') { S.sub = ''; pinta(true); } else mueve({haz: 'empieza'}); }]];
        if (g.empezada) b.push(['Dejar la receta', function () { op.deja(); }]);
        else if (g.alcanza) b.push(['Para ' + g.alcanza, function () { mueve({haz: 'personas', n: g.alcanza}); }]);
        b.push(g.empezada || !falta ? ['Cambiar cuántos', function () { mueve({haz: 'cuantos'}); }] : ['Otro plato', function () { mueve({haz: 'que'}); }]);
        S.b = 0; fila(862, b);
        pie(dilo('empezamos'), conNotas([['◀ ▶', 'elegir'], ['OK', 'aceptar'], ['Atrás', g.empezada ? 'salir; la receta sigue' : 'cuántos']]));
      },
      paso: function () {
        var g = guia(), p = plato(), x = p.pasos[g.paso - 1], a = panel('hoja', 84, 244, 600, 570), u = panel('hoja', 1236, 244, 600, 570), nom = {};
        var l = notas(x.base), ult = l[l.length - 1], lleno = ult && x.texto.length > 160;   // un paso muy largo deja solo el aviso
        a.insertAdjacentHTML('beforeend', '<h3>Ahora</h3><div class="txt ahora' + (lleno ? ' lleno' : ult ? ' con' : '') + '">' + aj(esc(x.texto), 520, lleno ? 380 : ult ? 232 : 450, true) + '</div>' + (ult ? '<div class="nota' + (lleno ? ' solo' : '') + '"><h4>' + (l.length > 1 ? 'Tus notas · ' + l.length : 'Tu nota') + (lleno ? ': ▲ para verlas' : '') + '</h4>' + (lleno ? '' : '<div>' + aj(esc(ult.texto), 510, 172, true) + '</div>') + '</div>' : ''));
        if (ult) a.querySelector('.nota').onclick = verNotas;
        cada(p.ingredientes, function (y) { nom[y.cosa] = y.nombre; });
        u.insertAdjacentHTML('beforeend', '<h3>Usas</h3><div class="txt"><div class="usa">' + (x.usa.length ? x.usa.slice(0, 3).map(function (y) { return '<div><b>' + aj(esc(y.cuanto), 520, 62) + '</b><span>' + aj(esc(nom[y.cosa]), 520, 44) + '</span></div>'; }).join('') : '<div class="nada"><b>Nada nuevo</b><span>Sigue con lo que ya tienes</span></div>') + '</div></div>');
        // el núcleo aparte de lo demás: cada uno es una sola capa
        var c = el('cuerpo'), e; while ((e = vista.firstChild)) c.appendChild(e); vista.appendChild(c);
        vista.appendChild(nucleo(null, 480, null, p.pasos.length, g.paso, CA, ' ', x.timers.length > 0)); caja(vista.lastChild, 720, 286);
        botonesPaso(true); pintaReloj();
      },
      servir: function () {
        var p = plato(), r = op.receta(p.receta), n = p.personas, d = Math.min(360, Math.floor((1752 - (n - 1) * 20) / n)), x0 = 960 - (n * d + (n - 1) * 20) / 2, i;
        for (i = 0; i < n; i++) { caja(nucleo(vista, d, r, 1, 1, CA), x0 + i * (d + 20), 444 - d / 2); caja(el('ab kc', vista, r.kcal + ' kcal'), x0 + i * (d + 20), 454 + d / 2, d); }
        var f = el('ab botones', vista); f.style.top = '700px';
        cada(p.reparte, function (y) { borde(el('parte panel corte', f, aj(esc(y.texto), 440, 104, true)), 480, 124); });
        S.b = 0; fila(850, [['Ya está servido', function () { mueve({haz: 'siguiente'}); }]]);
        pie(dilo('ya serví', 'siguiente paso'), [['OK', 'quiénes comieron'], ['Atrás', 'último paso']]);
      },
      comieron: function () {
        var c = guia().comieron, ids = quienes();
        S.comen = ids.map(function (x) { return c[x.id]; }); S.q = 0;
        cada(ids, function (x, i) {
          var e = panel('quien', 84 + i * 444, 246, 420, 500);
          e.insertAdjacentHTML('beforeend', '<h2>' + aj(esc(x.nombre), 370, 68) + '</h2><b></b><p></p>');
          e.onclick = function () { S.q = i; toque('ok'); }; e.onmouseover = function () { if (S.q !== i) { S.q = i; pintaQuien(); } };
        });
        var f = el('ab botones', vista); f.style.top = '800px'; el('bot corte listo', f).onclick = function () { S.q = 4; toque('ok'); };
        pintaQuien();
      },
      cierre: function () {
        var g = guia(), r = op.receta(g.receta), t = op.datos().hoy[0], c = g.comieron, a = panel('fin', 84, 270, 560, 560), b = panel('fin', 1276, 270, 560, 560), otros = [], q;
        caja(nucleo(vista, 560, r, 1, 1, PR), 680, 270);
        cada(quienes(), function (x, i) { var v = c[x.id]; if (i && v) otros.push(i === 3 ? (v > 1 ? v + ' visitas' : 'una visita') : esc(x.nombre)); });
        q = c.tony ? [macros(r, c.tony)] : ['A Tony no le sumo nada.'];
        if (t.meta) q = q.concat(op.queda(t));
        if (otros.length) q.push('También ' + (otros.length > 1 || c.visitas > 1 ? 'comieron ' : 'comió ') + (otros.length > 1 ? otros.slice(0, -1).join(', ') + ' y ' : '') + otros[otros.length - 1] + '.');
        a.insertAdjacentHTML('beforeend', '<h3>Hoy</h3><b>' + aj(c.tony ? '+' + mil(r.kcal * c.tony) + '<em>kcal</em>' : 'Listo', 480, 150) + '</b><p>' + aj(q.join('<br>'), 490, 250, true) + '</p>');
        b.insertAdjacentHTML('beforeend', '<h3>Despensa</h3>' + (g.gasto.length ? '<div class="gastos' + (g.gasto.length > 2 ? ' varios' : '') + '">' + g.gasto.slice(0, 4).map(function (x) { return '<div><b>−' + x.usados + '</b>' + aj(esc(x.nombre) + ': ' + (x.quedan === null ? 'no llevo la cuenta' : x.quedan ? (x.quedan > 1 ? 'quedan ' : 'queda ') + x.quedan : 'se acabó'), 480, 50) + '</div>'; }).join('') + '</div>' : '<b>' + aj('Igual', 480, 150) + '</b><p>' + aj('Nada de esto se cuenta. Si algo se acabó, márcalo en la Despensa.', 480, 230, true) + '</p>'));
        S.b = 0; fila(858, [['Terminar', function () { op.fin(); }]]);
        pie('', [['OK', 'terminar'], ['Atrás', 'corregir quiénes']]);
      },
      // ajustar un reloj del paso: pausa, un minuto más o menos, quitarlo
      reloj: function () {
        var g = guia(), r = op.receta(g.receta), d = r.timers[S.cual], t = op.timer(g.receta, S.cual);
        caja(nucleo(vista, 480, null, 1, 1, CA, ' ', true), 720, 314);
        vista.insertAdjacentHTML('beforeend', '<div class="ab nombre">' + aj(esc(d.nombre) + (d.ajustar ? ' · lo que diga el paquete' : ''), 1500, 60) + '</div>');
        var l = [t ? (t.fin ? ['Pausar', 'pausar'] : ['Seguir', 'seguir']) : ['Empezar', 'empezar'], ['+1 minuto', 'mas'], ['−1 minuto', 'menos']]; if (t) l.push(['Quitar', 'quitar']);
        fila(862, l.map(function (x) { return [x[0], function () { op.mueveTimer(g.receta, S.cual, x[1], function () { if (S.en !== 'reloj') return; if (x[1] === 'mas' || x[1] === 'menos') { tic(); return; } S.sub = ''; pinta(true); }); }]; }));
        pie('', [['◀ ▶', 'elegir'], ['OK', 'hacerlo'], ['Atrás', 'al paso']]); tic();
      },
      // lo que se apuntó otras veces, por paso; se escribe con la voz de Tony o desde su celular
      notas: function () {
        var l = notas(), g = guia(), n = Math.ceil(l.length / 4), b = [], i;
        if (S.hoja < 0) { S.hoja = 0; if (g.fase === 'paso') for (i = l.length - 1; i >= 0; i--) if (l[i].paso === plato().pasos[g.paso - 1].base) S.hoja = i >> 2; }
        S.hoja = Math.min(S.hoja, n - 1);
        vista.insertAdjacentHTML('beforeend', '<div class="ab nombre">' + aj('Notas de ' + esc(baja(op.corto(g.receta))) + (n > 1 ? ' · ' + (S.hoja + 1) + ' de ' + n : ''), 1500, 60) + '</div>');
        l = l.slice(S.hoja * 4, S.hoja * 4 + 4);
        cada(l, function (x, k) { var e = panel('apunte', 84, 578 - l.length * 68 + k * 136, 1752, 124); e.insertAdjacentHTML('beforeend', '<b>' + (x.paso ? 'Paso ' + x.paso : 'Receta') + '</b><div>' + aj(esc(x.texto), 1410, 112, true) + '</div>'); });
        function pasa(d) { return function () { S.hoja += d; pinta(true); }; }
        if (S.hoja > 0) b.push(['Anteriores', pasa(-1)]);
        b.push([g.fase === 'paso' && !S.mira ? 'Volver al paso' : 'Volver', vuelve]);
        if (S.hoja < n - 1) b.push(['Más notas', pasa(1)]);
        S.b = S.hoja > 0 ? 1 : 0; fila(862, b);
        di('Esto es lo que apuntaste las otras veces.');
        pie(dilo('', 'dile a Aurora Cocina que apunte…'), [['◀ ▶', 'elegir'], ['OK', 'aceptar'], ['Atrás', 'volver']]);
      },
      // hay otra receta en el fuego: se pregunta antes de dejarla
      cambio: function () {
        var g = guia(), a = op.receta(g.receta), b = op.receta(S.pide);
        caja(nucleo(vista, 450, a, 1, 1, CA), 435, 270); caja(nucleo(vista, 450, b, 1, 1, GRIS), 1035, 270);
        cada([[a, 435], [b, 1035]], function (x) { vista.insertAdjacentHTML('beforeend', '<div class="ab nombre" style="left:' + (x[1] - 60) + 'px;width:570px;top:736px">' + aj(esc(op.corto(x[0].id)), 560, 60) + '</div>'); });
        S.b = 0; fila(862, [['Seguir en el paso ' + g.paso, function () { S.sub = ''; pinta(true); }], ['Dejarla y cambiar', function () { mueve({haz: 'plato', receta: S.pide}); }]]);
        di('Estás con ' + baja(op.corto(a.id)) + ', en el paso ' + g.paso + '. ¿La dejo y pasamos a ' + baja(op.corto(b.id)) + '?');
        pie('', [['◀ ▶', 'elegir'], ['OK', 'aceptar'], ['Atrás', 'seguir con la de ahora']]);
      }
    };

    function rgba(c, a) { return 'rgba(' + parseInt(c.slice(1, 3), 16) + ',' + parseInt(c.slice(3, 5), 16) + ',' + parseInt(c.slice(5, 7), 16) + ',' + a + ')'; }
    function tono(o) { return o.sale ? PR : o.falta ? GR : GRIS; }
    function elegir(n) { return function () { mueve({haz: 'personas', n: n}); }; }
    function macros(r, n) { return Math.round((r.proteina || 0) * n) + '\u00a0g de proteína, ' + Math.round(r.carbos * n) + '\u00a0g de carbohidratos y ' + Math.round(r.grasa * n) + '\u00a0g de grasa.'; }
    function quienes() { return op.datos().hoy.concat([{id: 'visitas', nombre: 'Visitas'}]); }

    function pintaSaludo() {
      cada(botones, function (x, i) { x[0].className = 'ab aviso' + (S.b === i + 1 ? ' on' : ''); });
      pie(dilo('qué puedo hacer', op.datos().guia ? '' : 'vamos a cocinar'), [['OK', S.b ? 'abrir' : 'ver qué cocinar'], S.b ? ['◀ ▶ ▲', 'moverte'] : ['▼', 'recetas, música y despensa'], ['Atrás', 'salir']]);
    }
    function pintaElige() {
      var o = op.datos().orden, n = o.length, its = vista.querySelectorAll('.item'), k = 0, l = vista.querySelector('.lado.l'), q = vista.querySelector('.lado.r');
      cada(o, function (x, i) { if (x.receta === S.re) k = i; });
      cada(o, function (x, i) {
        var d = (i - k + n) % n; if (d > n / 2) d -= n;
        var a = Math.abs(d);
        its[i].style.transform = 'translateX(' + (d === 0 ? 0 : (d < 0 ? -1 : 1) * (a === 1 ? 470 : a === 2 ? 760 : 900)) + 'px) scale(' + (a === 0 ? 1 : a === 1 ? 0.7 : a === 2 ? 0.4 : 0.2) + ')';
        its[i].style.opacity = a > 2 ? 0 : a === 2 ? 0.55 : 1; its[i].style.zIndex = Math.max(0, 5 - a); its[i].className = 'ab item' + (a > 1 ? ' chico' : '');
      });
      l.innerHTML = aj(esc(op.corto(o[(k + n - 1) % n].receta)), 400, 86, true); q.innerHTML = aj(esc(op.corto(o[(k + 1) % n].receta)), 400, 86, true);
      var x = o[k], r = op.receta(x.receta);
      vista.querySelector('.elegido').innerHTML = '<h1>' + aj(esc(op.corto(r.id)), 1100, 80) + '</h1><p class="c">' + r.kcal + ' kcal · ' + r.minutos + ' min · ' + r.cuando.map(function (c) { return CUANDO[c]; }).join(' o ') + '</p><p class="' + (x.sale ? 'hay' : x.falta ? 'falta' : 'sin') + '">' + (x.sale ? 'Te sale con lo que hay' : x.falta ? (x.falta > 1 ? 'Faltan ' + x.falta + ' cosas' : 'Falta ' + esc(x.primera)) : 'Falta revisar la despensa') + '</p>';
      ajusta(vista);
      pie(dilo(baja(op.corto(r.id))), [['◀ ▶', 'otro plato'], ['OK', 'este'], ['Atrás', 'inicio']]);
    }
    function pintaPlato() {
      var p = op.plato(guia().receta, S.b + 1), r = op.receta(p.receta), n = p.personas, s = p.sobra;
      cada(vista.querySelectorAll('.cifra p'), function (e) { var c = e.getAttribute('data-c'); e.innerHTML = 'para ' + n + '<u>' + mil((r[c] || 0) * n) + (c === 'kcal' ? '' : ' g') + '</u>'; });
      vista.querySelector('.tiempos').innerHTML = 'unos ' + p.minutos + ' min' + (s ? ' · sobra' + (s > 1 ? 'n ' : ' ') + s : p.tandas > 1 ? ' · en ' + p.tandas + ' tandas' : '');
      foco(); pie(dilo('para ' + gente(n)), [['◀ ▶', 'cuántos'], ['OK', 'aceptar'], ['Atrás', 'otro plato']]);
    }
    function pintaQuien() {
      var p = plato(), r = op.receta(p.receta), s = suma(), f = p.personas - s, l = vista.querySelector('.listo'), ids = quienes();
      cada(vista.querySelectorAll('.quien'), function (e, i) {
        var v = S.comen[i];
        e.className = 'ab quien' + (v ? ' va' : '') + (S.q === i ? ' on' : ''); e.querySelector('b').textContent = i === 3 ? v : v ? media(v) : '–';
        e.querySelector('p').innerHTML = i === 3 ? 'Comen, pero no suman a la meta de nadie' : !ids[i].meta ? 'Se anota;<br>su meta está por llenar' : v ? 'Suma ' + mil(r.kcal * v) + ' kcal<br>a tu día' : 'Se suma a tu meta<br>si comiste';
      });
      l.innerHTML = f > 0 ? (f > 1 ? 'Faltan ' : 'Falta ') + media(f) + ' por decir' : 'Listo · ' + p.personas + ' de ' + p.personas; l.className = 'bot corte listo' + (S.q === 4 ? ' on' : '');
      pie(dilo(p.personas > 2 ? 'yo y ' + N[p.personas - 1] + ' visitas' : p.personas > 1 ? 'yo y una visita' : 'yo'), [['◀ ▶', 'elegir'], ['OK', S.q === 4 ? 'anotar' : 'marcar']].concat(S.q < 4 ? [['▲ ▼', S.q === 3 ? 'cuántas' : 'media más o menos']] : [], [['Atrás', 'volver']]));
    }
    function suma() { return S.comen[0] + S.comen[1] + S.comen[2] + S.comen[3]; }
    function pon(v) { var o = suma() - S.comen[S.q], tope = plato().personas; S.comen[S.q] = Math.max(0, Math.min(S.q === 3 ? Math.floor(tope - o) : tope - o, v)); if (suma() === tope && v) S.q = S.salta ? 4 : S.q; pintaQuien(); }

    // MARK: - Los relojes de un paso

    function deEstePaso() { var g = guia(); return plato().pasos[g.paso - 1].timers.map(function (k) { return {cual: k, def: op.receta(g.receta).timers[k], t: op.timer(g.receta, k)}; }); }
    /** Lo de Aurora; con los relojes del paso ya terminados no vuelve a pedir que los empiecen. */
    function loQueDice(g) {
      var l = g.fase === 'paso' ? deEstePaso() : [];
      if (!l.length || l.some(function (x) { return x.t || !hechos[g.receta + x.cual]; })) return g.dice.es;
      return g.paso === plato().pasos.length ? 'Último paso. Ya casi comemos.' : 'Sin apuro. Cuando termines, ' + (g.canal === 'voz' ? 'dime «siguiente».' : 'dale OK.');
    }
    /** Los botones cambian cuando un reloj empieza, se pausa o termina (también si lo movió la Alexa o el celular). */
    function botonesPaso(primera) {
      var g = guia(), p = plato(), l = deEstePaso(), b = [], sin = l.filter(function (x) { return !x.t && !hechos[g.receta + x.cual]; }), foc, firma = l.map(function (x) { return x.t ? (x.t.fin ? 'c' : 'p') : hechos[g.receta + x.cual] ? 'h' : '-'; }).join('') + !!op.musica() + (guia().canal === 'voz');
      if (!primera && firma === S.firma) return;
      S.firma = firma;
      if (!primera && firma.indexOf('h') === 0) di(loQueDice(g));
      b.push(g.paso > 1 ? ['Anterior', function () { mueve({haz: 'paso', n: g.paso - 1}); }] : ['Cantidades', cantidades]);
      cada(l, function (x) {
        if (x.t) b.push(['<i class="r" data-cual="' + x.cual + '"></i>', function () { ajustar(x.cual); }]);
        else if (x.def.ajustar && sin.length) b.push(['Poner los minutos', function () { ajustar(x.cual); }]);
      });
      var quietos = l.filter(function (x) { return !x.t && !x.def.ajustar; });
      if (quietos.length) b.push([(sin.length ? 'Empezar ' : 'Otra vez ') + (quietos.length > 1 ? 'los relojes' : reloj(quietos[0].def.segundos)), function () { quietos.forEach(function (x) { delete hechos[g.receta + x.cual]; }); mueve({haz: 'reloj'}); }]);
      foc = sin.length ? b.length - 1 : b.length;
      b.push([g.paso < p.pasos.length ? 'Siguiente' : 'A servir', function () { mueve(g.paso < p.pasos.length ? {haz: 'paso', n: g.paso + 1} : {haz: 'siguiente'}); }]);
      if (op.musica() && op.musica().conectada) b.push(['♪', function () { op.abre('musica', true); }]);
      var v = vista.querySelector('.botones'); quita(v);
      botones = []; S.b = foc; fila(850, b);
      pie(sin.length ? dilo('empieza', 'empieza el reloj de la receta') : dilo('', 'siguiente paso'), conNotas([['◀ ▶', 'elegir'], ['OK', 'aceptar'], ['Atrás', 'cantidades']]));
    }
    /** Las notas de la receta: las de un paso, o todas. */
    function notas(paso) { return (op.datos().notas || []).filter(function (x) { return paso === undefined || x.paso === paso; }); }
    function verNotas() { if (!notas().length) return; S.mira = S.sub; S.sub = 'notas'; S.hoja = -1; pinta(true); }
    function vuelve() { S.sub = S.mira; pinta(true); }
    /** ▲ lleva a las notas, si la receta tiene. */
    function conNotas(l) { var n = notas().length; return n ? [['▲', n > 1 ? n + ' notas' : '1 nota']].concat(l) : l; }
    /** Mirar las cantidades sin perder el paso. */
    function cantidades() { S.sub = 'cantidades'; pinta(true); }
    function ajustar(cual) { S.sub = 'reloj'; S.cual = cual; S.b = 0; pinta(true); }

    /** Cada segundo: el núcleo, los botones de los relojes y, arriba, los que corren en otro paso. */
    function tic() {
      if (!abierta) return;
      hora.textContent = op.hora();
      var g = guia(), l = op.corren(g && g.fase === 'paso' && /^(paso|reloj)$/.test(S.en) ? deEstePaso().map(function (x) { return x.cual; }) : []).slice(0, 2).map(function (x) { return '<span>' + esc(x[0].split(/[ ,(]/)[0]) + '<b>' + reloj(x[1]) + '</b></span>'; }).join('');
      if (corren.innerHTML !== l) corren.innerHTML = l;
      if (g && /^(paso|reloj)$/.test(S.en)) pintaReloj();
    }
    /** El núcleo de un paso (o del reloj que se ajusta) y los botones de sus relojes. */
    function pintaReloj() {
      var g = guia(), d = vista.querySelector('.dentro'), aro = vista.querySelector('.aro'), p = plato(), x, h, t;
      if (S.en === 'paso') {
        botonesPaso(false);
        cada(vista.querySelectorAll('.bot .r'), function (e) { var c = +e.getAttribute('data-cual'), t = op.timer(g.receta, c), s = esc(op.receta(g.receta).timers[c].nombre.split(/[ ,(]/)[0]) + ' ' + reloj(op.quedan(t)); if (t && e.innerHTML !== s) e.innerHTML = s; });
        // manda el que corre y acaba antes; si ninguno corre, el más largo
        cada(deEstePaso(), function (y) { if (!x || y.t && y.t.fin && (!x.t || !x.t.fin || op.quedan(y.t) < op.quedan(x.t))) x = y; });
        if (!x) { h = '<b>' + g.paso + '</b><span>de ' + p.pasos.length + '</span>'; if (d.innerHTML !== h) { d.className = 'dentro'; d.innerHTML = h; } return; }
      } else x = {def: op.receta(g.receta).timers[S.cual], t: op.timer(g.receta, S.cual), cual: S.cual};
      var s = x.t ? op.quedan(x.t) : x.def.segundos, ya = !x.t && hechos[g.receta + x.cual];
      clase(d, 'dentro t' + (s >= 3600 ? ' l' : ''));
      t = '<span>Paso ' + g.paso + ' de ' + p.pasos.length + '</span><b>' + reloj(ya ? 0 : s) + '</b><span>' + (x.t ? (x.t.fin ? 'corriendo' : 'en pausa') : ya ? 'listo' : 'sin empezar') + '</span>'; if (d.innerHTML !== t) d.innerHTML = t;
      aro.style.strokeDashoffset = 295.3 * (1 - (x.t ? s / Math.max(1, x.t.total) : ya ? 0 : 1));
      aro.setAttribute('stroke', x.t && !x.t.fin ? GR : x.t ? PR : CA);
    }

    // MARK: - Pintar lo que Aurora dice que va

    /** Todo lo que cambia lo que se ve en una pantalla: con la misma clave no se vuelve a dibujar. */
    function claveDe(en, g) {
      var d = op.datos(), k = [en, g && g.receta, g && g.personas, g && g.paso, g && g.empezada, en === 'reloj' ? S.cual : en === 'notas' ? S.hoja : ''].join('|');
      if (en === 'prepara' || en === 'cantidades') k += JSON.stringify(g.cruces); else if (en === 'elige' || en === 'saludo') k += JSON.stringify(d.orden) + d.despensaEsta; else if (en === 'cierre') k += JSON.stringify([d.hoy[0], g.gasto, g.comieron]);
      if (en === 'saludo') k += JSON.stringify(op.musica());
      if (/^(prepara|cantidades|paso|notas)$/.test(en)) k += JSON.stringify(notas());
      return k;
    }
    /** Con lo último que llegó. `ya`: aunque sea la misma pantalla; `voz`: contesta la tele. */
    function pinta(ya, voz) {
      if (!abierta || !ya && ocupado) return;   // con algo en camino, se pinta cuando contesta
      var d = op.datos(), g = guia(), en = g ? g.fase : 'saludo';
      if (S.sub === 'notas' && (!notas().length || !g || !/^(prepara|paso)$/.test(en) || en === 'paso' && S.paso !== g.paso)) S.sub = '';
      if (S.sub === 'cambio' && !(g && g.empezada && g.receta !== S.pide)) S.sub = '';
      // la receta siguió (la Alexa, la otra tele): lo que se estaba mirando se cierra
      if (/^(reloj|cantidades)$/.test(S.sub) && (en !== 'paso' || S.paso !== g.paso)) S.sub = '';
      if (g) S.paso = g.paso;
      if (S.sub) en = S.sub;
      musica();
      var k = claveDe(en, g), v = vista, q = previas[k];
      if (k !== clave) {
        clave = k; if (g && g.fase === 'plato') hechos = {};
        S.en = en === 'cantidades' ? 'prepara' : en; raiz.className = 've ' + S.en;
        if (q) { delete previas[k]; vista = q.v; botones = q.botones; S.b = q.b; S.firma = q.firma; foco(); }
        else { botones = []; vista = vacia(S.en, S.sub, g && g.paso); V[S.en](); ajusta(vista); }
        S.en = en; entra(vista, v);
      }
      if (callado) return tic();
      if (S.sub === 'cambio' || S.sub === 'notas') return;
      if (en === 'cantidades') di('Aquí están las cantidades otra vez. Vas en el paso ' + g.paso + '. ¿Seguimos?');
      else if (g) di(loQueDice(g), voz && ya); else di('¡A cocinar, Tony! ¿Qué empezamos? ¿Qué tienes ganas de cocinar?');
      tic();
    }
    function musica() { var m = op.musica(), s = m && m.suena && m.suena.sonando ? m.suena : null, h = s ? '<b>♪</b>' + aj(esc(s.cancion) + (s.aparato ? ' · ' + esc(s.aparato) : ''), 640, 44) : ''; if (suena.getAttribute('data-h') !== h) { suena.setAttribute('data-h', h); suena.innerHTML = h; ajusta(suena); } }

    // MARK: - El control

    function hace(t) {
      var e = S.en, d = t === 'izq' ? -1 : t === 'der' ? 1 : 0, g = guia(), o, k = 0;
      if (Date.now() - ocupado < 12000 && (t === 'ok' || t === 'atras')) return;
      if (e === 'saludo') {
        if (t === 'atras') op.sale();
        else if (t === 'ok') { if (S.b) botones[S.b - 1][1](); else mueve({haz: 'que'}); }
        else { S.b = t === 'arr' ? 0 : t === 'abajo' ? S.b || 2 : Math.max(1, Math.min(3, (S.b || 2) + d)); pintaSaludo(); }
      } else if (e === 'elige') {
        o = op.datos().orden; cada(o, function (x, i) { if (x.receta === S.re) k = i; });
        if (d) { S.re = o[(k + d + o.length) % o.length].receta; pintaElige(); } else if (t === 'ok') mueve({haz: 'plato', receta: S.re}); else if (t === 'atras') mueve({haz: 'anterior'});
      } else if (e === 'comieron') {
        if (t === 'atras') return mueve({haz: 'anterior'});
        if (d) { S.q = Math.max(0, Math.min(4, S.q + d)); return pintaQuien(); }
        S.salta = t === 'ok';
        if (S.q === 4) { if (t === 'arr') { S.q = 0; pintaQuien(); } else if (t === 'ok' && suma() === plato().personas) mueve({haz: 'comieron', quienes: {tony: S.comen[0], victor: S.comen[1], nena: S.comen[2], visitas: S.comen[3]}}); return; }
        if (t === 'ok') return pon(S.q === 3 ? S.comen[3] + 1 : S.comen[S.q] ? 0 : 1);
        if (t === 'arr') return pon(S.comen[S.q] + (S.q === 3 ? 1 : 0.5));
        if (t === 'abajo') { if (S.comen[S.q]) pon(S.comen[S.q] - (S.q === 3 ? 1 : 0.5)); else { S.q = 4; pintaQuien(); } }
      } else if (d) { S.b = Math.max(0, Math.min(botones.length - 1, S.b + d)); if (e === 'plato') pintaPlato(); else foco(); }
      else if (t === 'ok') botones[S.b][1]();
      else if (t === 'arr') { if (/^(prepara|cantidades|paso)$/.test(e)) verNotas(); }
      else if (t === 'atras') {
        if (e === 'notas') return vuelve();
        if (e === 'reloj' || e === 'cambio') { S.sub = ''; pinta(true); }
        else if (e === 'prepara' && g.empezada) op.sale();
        else if (e === 'cantidades') op.sale();
        else if (e === 'paso') cantidades();
        else mueve({haz: 'anterior'});
      }
    }

    return {
      hace: hace, pinta: pinta, tic: tic, S: S,
      /** Una imagen no cargó: la misma pantalla, con los minutos en su lugar. */
      repinta: function () { clave = ''; olvida(); pinta(true); },
      abierta: function () { return abierta; },
      /** Se ve con lo que haya; `b` es lo que se le pide a Aurora al entrar (nada, si la abrió la voz). */
      abrir: function (b) {
        abierta = true; clave = dicho = ''; S.sub = ''; raiz.className = 've';
        var g = guia();
        if (b && b.haz === 'plato' && g && g.empezada && g.fase !== 'cierre') { if (g.receta === b.receta) b = {haz: 'abre'}; else { S.sub = 'cambio'; S.pide = b.receta; return pinta(true); } }
        if (b) mueve(b); else pinta(true);
      },
      cerrar: function () { abierta = false; ocupado = 0; clearTimeout(calla); clearTimeout(asienta); raiz.className = ''; olvida(); var v = vista; vista = null; setTimeout(function () { quita(v); if (!abierta) frase.innerHTML = corren.innerHTML = ''; }, 420); },
      /** Un reloj llegó a cero y lo apagaron. */
      hecho: function (t) { hechos[t.receta + t.cual] = true; }
    };
  }
  window.AuroraACocinar = {crear: crear};
})();

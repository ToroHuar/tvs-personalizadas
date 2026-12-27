/* Aurora: ToroHuar's own home screen for the LG in the living room (and later the TV in his room).
 *
 * Taken over from Free My TV's home when config.properties says home_style=aurora (index.html loads this instead of
 * home.js). Approved design: maquetas-lima/v2/aurora-lg.png (sala) and aurora-tv.png (cuarto), in the tasks repo.
 * What it shows comes from a JSON the Razer serves on the home network (aurora_feed=http://...): his numbers, his
 * pending tasks, his videos and the news, already without any money amounts. Without it, sample data, said on screen.
 * ES5 only, like the rest of web/. Everything that moves moves with transform or opacity, on its own layer. */
(function () {
  'use strict';

  var C = window.CONFIG || {};
  var SALA = (C.auroraVariant || 'sala') !== 'cuarto';
  var FEED_KEY = 'aurora.feed';
  var EVERY = 120000;   // the Razer refreshes every 2 minutes

  // The curves of the parents' TV (estilo-papas-lima.md, 4.1).
  var WELCOME_MS = 4200;

  // Until the Razer's feed answers: the sample built in from aurora.local/ejemplo.json (kept out of git: it is
  // personal), or this neutral one.
  var EJEMPLO = C.auroraSample || {
    dice: 'Aquí va **lo que te toca hoy**.',
    redes: [
      {red: 'YouTube', v: 0, em: 'suscriptores', d: 'sin datos'},
      {red: 'YouTube · 7 días', v: 0, em: 'vistas', d: 'sin datos'},
      {red: 'Instagram', v: 0, em: 'seguidores', d: 'sin datos'},
      {red: 'itch.io', v: 0, em: 'visitas', d: 'sin datos', oro: true},
      {red: 'Tu juego', v: 0, em: 'partidas', d: 'sin datos'},
      {red: 'TikTok · 7 días', v: 0, em: 'vistas', d: 'sin datos', q: true}
    ],
    pendientes: {meta: 'Baton', items: [{ti: 'Sin pendientes todavía', su: 'llegan de la Razer', tipo: 'toca'}]},
    videos: {meta: 'YouTube', items: []},
    noticias: {meta: 'Radar · Mundo y Perú', items: []}
  };
  EJEMPLO.ejemplo = true;

  // Calm layouts, to choose from (2026-12-11): ?v=a|b|c in the browser, aurora_layout on the TV. ?alerta=0 shows the
  // sample with nothing urgent or striking, so the quiet state can be seen too.
  var Q = {};
  location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (m, k, v) { Q[k] = decodeURIComponent(v); });
  // The living room: the calm layout chosen on 2026-12-11 (B: the core alone in the middle). aurora_layout=clasico, or
  // ?v=clasico in the browser, brings back the first one, which the room TV still uses.
  var CALMA = (Q.v || C.auroraLayout || '') !== 'clasico';
  if (Q.alerta === '0') {
    EJEMPLO = JSON.parse(JSON.stringify(EJEMPLO));
    var pi = (EJEMPLO.pendientes && EJEMPLO.pendientes.items) || [];
    for (var pj = 0; pj < pi.length; pj++) if (pi[pj].tipo === 'hoy') pi[pj].tipo = 'toca';
    var vi = (EJEMPLO.videos && EJEMPLO.videos.items) || [];
    for (var vj = 0; vj < vi.length; vj++) delete vi[vj].notorio;
  }

  // What earns a place on a calm screen: the pending task that is for today, the video that is taking off (the Razer
  // marks it with `notorio`, the reason in words) and the headlines marked `top` (the first one when none is).
  function urgentes(d) {
    var out = [], it = (d.pendientes && d.pendientes.items) || [];
    for (var i = 0; i < it.length; i++) if (it[i].tipo === 'hoy' || it[i].urgente) out.push(it[i]);
    return out;
  }
  function notorios(d) {
    var out = [], it = (d.videos && d.videos.items) || [];
    for (var i = 0; i < it.length; i++) if (it[i].notorio) out.push(it[i]);
    return out;
  }
  function titulares(d) {
    var out = [], it = (d.noticias && d.noticias.items) || [];
    for (var i = 0; i < it.length && out.length < 3; i++) if (it[i].top) out.push(it[i]);
    if (!out.length && it.length) out.push(it[0]);
    return out;
  }

  // MARK: - Small helpers

  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function at(e, x, y) { e.style.left = x + 'px'; e.style.top = y + 'px'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  /** "a **b** c" → escaped, with <b> for the starred parts. */
  function marked(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); }
  function thousands(n) {
    if (typeof n !== 'number') return esc(n);
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function move(e, x, y, s) {
    var t = 'translate(' + (x || 0) + 'px,' + (y || 0) + 'px)' + (s && s !== 1 ? ' scale(' + s + ')' : '');
    e.style.webkitTransform = e.style.transform = t;
  }
  function rgba(hex, a) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return 'rgba(79,216,255,' + a + ')';
    return 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + a + ')';
  }

  // MARK: - The stage

  // The usual home's stylesheet would reach into ours (.panel, .app, body colors): off while Aurora is the home.
  var links = document.getElementsByTagName('link');
  for (var li = 0; li < links.length; li++) if (/home\.css$/.test(links[li].getAttribute('href') || '')) links[li].disabled = true;
  document.documentElement.className += ' aurora' + (CALMA ? ' calma' : '');
  var root = el('div', '', document.body);
  root.id = 'aurora';

  function fit() {
    var s = TV.name !== 'browser' ? window.innerWidth / 1920 : Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    root.style.webkitTransform = root.style.transform = s === 1 ? '' : 'scale(' + s + ')';
  }
  fit();
  window.addEventListener('resize', fit);

  // Where the core sits: right in the living room (the panels on the left), left in his room.
  // Calm: in the middle, alone.
  var N = CALMA ? {x: 960, y: 440, d: 600} : SALA ? {x: 1262, y: 548, d: 640} : {x: 646, y: 548, d: 640};

  var luz = el('div', 'ab luz entra', root);
  at(luz, N.x - 750, N.y - 750);
  var rej = null, hor = null;
  if (!CALMA) {
    rej = el('div', 'ab rejilla entra', root);
    var mask = 'radial-gradient(520px 420px at ' + N.x + 'px ' + N.y + 'px,#000 0%,rgba(0,0,0,.35) 55%,transparent 100%)';
    rej.style.webkitMaskImage = mask;
    rej.style.maskImage = mask;
    hor = el('div', 'ab horizonte entra', root);
    hor.style.top = N.y + 'px';
    hor.style.left = (SALA ? 660 : 0) + 'px';
    hor.style.right = (SALA ? 0 : 660) + 'px';
  }

  // MARK: - Aurora's core, in layers
  //
  // Aurora's own drawing (src/app/presencia/presencia.ts of Dashboard ToroHuar: colors, radii, rings, ticks, sweep,
  // core and particles with seed 11), split so each ring is a fixed picture that only turns: no canvas is redrawn
  // while it moves. Rings that turn together share one layer. Drawn at the screen's own pixel density: at dpr 1 a
  // double-size canvas is scaled down on every frame, and that alone kept the LG under 60 fps (measured 2026-12-10).

  var nuc = el('div', 'ab nucleo', root);
  at(nuc, N.x - N.d / 2, N.y - N.d / 2);
  nuc.style.width = nuc.style.height = N.d + 'px';

  var TAU = Math.PI * 2;
  var HOLO = [79, 216, 255], HIELO = [191, 239, 255], LINEA = [18, 80, 122];
  var S = (window.devicePixelRatio || 1) >= 1.5 ? 2 : 1;   // canvas pixels per CSS pixel
  var PX = N.d * S;                       // canvas pixels for the whole core
  var R = PX * 0.48, U = Math.max(0.75, PX / 420), L = 1.08;

  function col(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }

  var layers = {};
  /** A layer of the core: a canvas just big enough for radius r (canvas pixels), centered on the core. Layers with
   *  the same motion (cls) are one canvas: the first call sizes it, so the widest ring goes first. */
  function layer(r, cls) {
    if (cls && layers[cls]) return layers[cls];
    var size = Math.ceil(r * 2 + 24 * U);
    var c = el('canvas', cls || '', nuc);
    c.width = c.height = size;
    var css = size / S;
    c.style.width = c.style.height = css + 'px';
    at(c, N.d / 2 - css / 2, N.d / 2 - css / 2);
    var ctx = c.getContext('2d');
    ctx.globalCompositeOperation = 'lighter';
    var g = {ctx: ctx, cx: size / 2, cy: size / 2};
    if (cls) layers[cls] = g;
    return g;
  }
  function arc(g, r, a0, a1, c, al, w, glow) {
    var ctx = g.ctx;
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, r, a0, a1);
    if (glow !== false) { ctx.strokeStyle = col(c, al * 0.14); ctx.lineWidth = w * 5; ctx.stroke(); }
    ctx.strokeStyle = col(c, al);
    ctx.lineWidth = w;
    ctx.stroke();
  }
  function ticks(g, r1, r2, n, turn, c, al, w, every, rLong) {
    var ctx = g.ctx;
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var a = turn + i * TAU / n, ra = every && i % every === 0 ? rLong : r2;
      ctx.moveTo(g.cx + Math.cos(a) * r1, g.cy + Math.sin(a) * r1);
      ctx.lineTo(g.cx + Math.cos(a) * ra, g.cy + Math.sin(a) * ra);
    }
    ctx.strokeStyle = col(c, al);
    ctx.lineWidth = w;
    ctx.stroke();
  }

  function drawCore() {
    var f = SALA || CALMA ? {a: 2.1, b: 0.3, c: 3.4, d: 0.4, e: 0.9, sweep: 2.2} : {a: 0.62, b: 0.3, c: 1.05, d: 0.4, e: 0.18, sweep: -1.05};
    var g, i;

    // Still: the halo and the inner hairlines.
    g = layer(R);
    var halo = g.ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, R);
    halo.addColorStop(0, col(HOLO, 0.2 * L)); halo.addColorStop(0.32, col(HOLO, 0.06 * L)); halo.addColorStop(1, col(HOLO, 0));
    g.ctx.fillStyle = halo;
    g.ctx.fillRect(0, 0, g.cx * 2, g.cy * 2);
    arc(g, R * 0.72, 0, TAU, LINEA, (CALMA ? 0.55 : 0.9) * L, U * 0.8, false);
    arc(g, R * 0.33, 0, TAU, HIELO, 0.42 * L, U, false);
    if (!CALMA) arc(g, R * 0.225, 0, TAU, HIELO, 0.3 * L, U * 0.8, false);

    // Outer ring with its ticks and four bright marks (calm: fainter ticks).
    g = layer(R, 'gira-d');
    arc(g, R * 0.985, 0, TAU, HOLO, 0.16 * L, U * 0.8, false);
    ticks(g, R * 0.985, R * 0.955, 90, f.e, HOLO, (CALMA ? 0.18 : 0.32) * L, U * 0.8, 15, R * 0.925);
    for (i = 0; i < 4; i++) arc(g, R * 0.985, f.e + i * TAU / 4 - 0.05, f.e + i * TAU / 4 + 0.05, HIELO, 0.75 * L, U * 2);
    if (CALMA) { drawHeart(f); return; }

    // The particles turn very slowly, with the outer ring.
    var gp = layer(R * 0.98, 'gira-d');
    var seed = 11;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (i = 0; i < 90; i++) {
      var pr = 0.26 + rnd() * 0.7, pa = rnd() * TAU, pv = (rnd() - 0.5) * 0.14, pt = 0.5 + rnd() * 1.1, pf = rnd() * TAU, prf = 0.5 + rnd() * 1.6;
      var a = pa + 2.1 * pv, x = gp.cx + Math.cos(a) * pr * R, y = gp.cy + Math.sin(a) * pr * R;
      var shine = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(2.1 * prf + pf));
      gp.ctx.fillStyle = col(pr > 0.7 ? HOLO : HIELO, 0.55 * shine * L);
      gp.ctx.beginPath(); gp.ctx.arc(x, y, pt * U, 0, TAU); gp.ctx.fill();
    }

    // The sweep: a soft wedge of light going round.
    if (g.ctx.createConicGradient) {
      var gs = layer(R * 0.9, 'barrido');
      var cone = gs.ctx.createConicGradient(f.sweep, gs.cx, gs.cy);
      cone.addColorStop(0, col(HOLO, 0)); cone.addColorStop(0.86, col(HOLO, 0));
      cone.addColorStop(0.995, col(HOLO, 0.09 * L)); cone.addColorStop(1, col(HOLO, 0));
      gs.ctx.fillStyle = cone;
      gs.ctx.beginPath(); gs.ctx.arc(gs.cx, gs.cy, R * 0.9, 0, TAU); gs.ctx.fill();
    }

    // Dotted ring, the other way.
    g = layer(R * 0.86, 'gira-b');
    g.ctx.setLineDash([2 * U, 5 * U]);
    arc(g, R * 0.86, -f.d, -f.d + TAU, HOLO, 0.34 * L, U, false);
    g.ctx.setLineDash([]);

    // The middle ring's two arcs; the fine ticks inside it turn with the dotted ring.
    g = layer(R * 0.72, 'gira-a');
    arc(g, R * 0.72, f.c, f.c + 1.15, HOLO, 0.9 * L, U * 1.6);
    arc(g, R * 0.72, f.c + Math.PI, f.c + Math.PI + 0.5, HIELO, 0.75 * L, U * 1.6);
    g = layer(R * 0.6, 'gira-b');
    ticks(g, R * 0.6, R * 0.575, 120, -f.b, HOLO, 0.4 * L, U * 0.7, 10, R * 0.55);

    // The three bright arcs closest to the core.
    drawHeart(f);
  }

  /** The middle arcs, the three bright arcs and the breathing core: what every layout keeps. */
  function drawHeart(f) {
    var g, i;
    if (CALMA) {
      g = layer(R * 0.72, 'gira-a');
      arc(g, R * 0.72, f.c, f.c + 1.15, HOLO, 0.9 * L, U * 1.6);
      arc(g, R * 0.72, f.c + Math.PI, f.c + Math.PI + 0.5, HIELO, 0.75 * L, U * 1.6);
    }
    g = layer(R * 0.46, 'gira-c');
    for (i = 0; i < 3; i++) {
      var a0 = f.a + i * TAU / 3;
      arc(g, R * 0.46, a0, a0 + TAU / 3 - 0.42, HOLO, 0.8 * L, U * 2.6);
      arc(g, R * 0.46, a0 + TAU / 3 - 0.3, a0 + TAU / 3 - 0.24, HIELO, 0.8 * L, U * 2.6, false);
    }

    // The core itself, breathing.
    var rc = R * 0.165;
    g = layer(rc * 2.6, 'latido');
    var shine2 = g.ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, rc * 2.6);
    shine2.addColorStop(0, col(HOLO, 0.55 * L)); shine2.addColorStop(0.38, col(HOLO, 0.16 * L)); shine2.addColorStop(1, col(HOLO, 0));
    g.ctx.fillStyle = shine2;
    g.ctx.beginPath(); g.ctx.arc(g.cx, g.cy, rc * 2.6, 0, TAU); g.ctx.fill();
    var core = g.ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, rc);
    core.addColorStop(0, col([235, 250, 255], 0.95 * L)); core.addColorStop(0.42, col(HIELO, 0.7 * L));
    core.addColorStop(0.78, col(HOLO, 0.32 * L)); core.addColorStop(1, col(HOLO, 0));
    g.ctx.fillStyle = core;
    g.ctx.beginPath(); g.ctx.arc(g.cx, g.cy, rc, 0, TAU); g.ctx.fill();
  }
  drawCore();

  // MARK: - Header and clock

  var cab = el('header', 'ab cab sube', root);
  var estado = el('div', 'estado etq', cab);
  var saludo = el('h1', 'saludo', cab);
  var dice = el('p', 'dice', cab);
  var reloj = el('div', 'ab reloj sube', root);
  var hora = el('div', 'hora', reloj);
  var fecha = el('div', 'fecha', reloj);
  // Calm: no status line; only a quiet word under the date while the data is a sample or old.
  var marca = CALMA ? el('div', 'marca', reloj) : null;

  var DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var weather = null;   // {t, words}
  var feed = null, feedAt = 0, feedFailed = false, feedShown = '';

  function two(n) { return n < 10 ? '0' + n : '' + n; }
  function greeting(h) { return h >= 5 && h < 12 ? 'Buenos días' : h >= 12 && h < 19 ? 'Buenas tardes' : 'Buenas noches'; }

  // The greeting changes each time the TV is turned on: mostly the hour's, now and then a welcome, and the name he goes
  // by (Toro, Tony, ToroHuar), never the same twice in a row. In the room, always the hour's (Tony, 2026-12-22).
  var NOMBRES = ['Toro', 'Tony', 'ToroHuar'];
  var forma = CALMA ? pickGreeting() : {hora: true, n: 'ToroHuar'};
  function pickGreeting() {
    var last = '', f, tries = 0;
    try { last = localStorage.getItem('aurora.saludo') || ''; } catch (e) {}
    do {
      f = {hora: !SALA || Math.random() < 0.7, n: NOMBRES[Math.floor(Math.random() * NOMBRES.length)]};
    } while (f.hora + f.n === last && ++tries < 8);
    try { localStorage.setItem('aurora.saludo', f.hora + f.n); } catch (e) {}
    return f;
  }
  function greetingHTML(h) { return (forma.hora ? greeting(h) : 'Bienvenido') + ', <b>' + forma.n + '</b>'; }

  // Turning the TV on, the greeting is the first thing said: big under the core as it is born, each letter coming out
  // of the light from the middle outwards. Then it is drawn into a point of light at its own centre and is born again,
  // small, in its corner. Nothing slides across the screen.
  var grande = null, grandeAt = CALMA ? root.appendChild(document.createComment('saludo')) : null;
  /** The big greeting's stage, made again for every welcome (the last one took it away), in the same place. */
  function makeGrande() {
    if (!CALMA || grande) return;
    grande = el('div', 'ab bienvenida');
    grande.innerHTML = '<div class="raya"></div><div class="ab chispa"></div><div class="vx"><h1 class="saludo"></h1></div>';
    root.insertBefore(grande, grandeAt);
  }
  makeGrande();
  /** The greeting in letters that are born from the middle outwards, starting at `from` ms, `step` ms apart. */
  function letters(from, step) {
    var lead = (forma.hora ? greeting(new Date().getHours()) : 'Bienvenido') + ', ', text = lead + forma.n;
    var h = '', mid = (text.length - 1) / 2;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (i === lead.length) h += '<b>';
      if (c === ' ') { h += ' '; continue; }
      var d = Math.round(from + Math.abs(i - mid) * step);
      h += '<span class="l" style="-webkit-animation-delay:' + d + 'ms;animation-delay:' + d + 'ms">' + esc(c) + '</span>';
    }
    return h + '</b>';
  }

  var lastMinute = -1;
  function tick() {
    var d = new Date();
    var m = d.getHours() * 60 + d.getMinutes();
    if (!CALMA) hora.innerHTML = two(d.getHours()) + ':' + two(d.getMinutes()) + '<small>:' + two(d.getSeconds()) + '</small>';
    if (m === lastMinute) return;
    lastMinute = m;
    if (CALMA) hora.innerHTML = two(d.getHours()) + ':' + two(d.getMinutes());
    var sh = greetingHTML(d.getHours());
    if (saludo.innerHTML !== sh) saludo.innerHTML = sh;
    var city = C.city || '';
    if (CALMA) {
      // Date, then the temperature, bright: always on screen.
      var h = esc(DIAS[d.getDay()] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()]);
      if (weather) h += '<span class="s">·</span><b class="t">' + Math.round(weather.t) + ' °C</b>' + (weather.words ? ' ' + esc(weather.words) : '');
      if (city) h += '<span class="s">·</span>' + esc(city);
      fecha.innerHTML = h;
    } else {
      var parts = [DIAS[d.getDay()] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()]];
      if (city || weather) parts.push((city + (weather ? ' ' + Math.round(weather.t) + ' °C' : '')).replace(/^ /, ''));
      if (weather && weather.words) parts.push(weather.words);
      fecha.innerHTML = parts.map(esc).join('<span class="s">·</span>');
    }
    renderEstado();
  }

  function renderEstado() {
    if (CALMA) {
      var t0 = new Date(feedAt);
      marca.innerHTML = !feed || feed.ejemplo ? 'datos de ejemplo' : feedFailed && feedAt ? 'datos de las ' + two(t0.getHours()) + ':' + two(t0.getMinutes()) : '';
      return;
    }
    var h = '<i></i>Aurora · en calma<span class="donde">&nbsp;· ' + (SALA ? 'LG de la sala' : 'TV del cuarto') + '</span>';
    if (!feed || feed.ejemplo) h += '<span class="ej">· datos de ejemplo</span>';
    else if (feedFailed && feedAt) { var t = new Date(feedAt); h += '<span class="ej">· datos de las ' + two(t.getHours()) + ':' + two(t.getMinutes()) + '</span>'; }
    estado.innerHTML = h;
  }

  // Open-Meteo's WMO codes, in words.
  function sky(code, day) {
    if (code === 0) return day ? 'despejado' : 'noche clara';
    if (code <= 2) return 'parcialmente nublado';
    if (code === 3) return 'nublado';
    if (code === 45 || code === 48) return 'neblina';
    if (code >= 51 && code <= 57) return 'garúa';
    if (code >= 61 && code <= 67) return 'lluvia';
    if (code >= 71 && code <= 77) return 'nieve';
    if (code >= 80 && code <= 82) return 'chubascos';
    if (code >= 95) return 'tormenta';
    return '';
  }
  function get(url, done, key) {
    var x = new XMLHttpRequest();
    x.open('GET', url, true);
    if (key) x.setRequestHeader('Authorization', 'Bearer ' + key);
    x.timeout = 15000;
    x.onload = function () {
      var j = null;
      if (x.status >= 200 && x.status < 300) { try { j = JSON.parse(x.responseText); } catch (e) {} }
      done(j);
    };
    x.onerror = x.ontimeout = function () { done(null); };
    x.send();
  }
  function loadWeather() {
    var lat = C.latitude || '-12.0464', lon = C.longitude || '-77.0428';
    get('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
        '&current=temperature_2m,weather_code,is_day&timezone=auto', function (j) {
      if (!j || !j.current) return;
      weather = {t: j.current.temperature_2m, words: sky(j.current.weather_code, j.current.is_day)};
      lastMinute = -1;
      tick();
    });
  }

  // MARK: - His numbers around the core

  var sats = el('div', '', root);
  var guias = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  guias.setAttribute('class', 'ab guias');
  guias.setAttribute('width', '1920');
  guias.setAttribute('height', '1080');
  root.appendChild(guias);

  // Angles from the mockup: three on each side, the dotted ring under each point.
  var ANG = [202, 180, 158, -22, 0, 22];
  function renderSats(list) {
    sats.innerHTML = '';
    if (CALMA) return;   // calm: his numbers wait in Tu día
    var lines = '';
    var RS = 264, RL = 342;
    var zone = SALA ? [678, 1840] : [80, 1234];   // labels never reach the panels' column
    var side = SALA ? -1 : 1;
    for (var i = 0; i < list.length && i < ANG.length; i++) {
      var s = list[i];
      var a = (side === 1 ? ANG[i] : 180 - ANG[i]) * Math.PI / 180;
      var px = N.x + Math.cos(a) * RS, py = N.y + Math.sin(a) * RS;
      var left = Math.cos(a) < 0;
      var e = el('div', 'ab sat sube' + (left ? ' izq' : '') + (s.oro ? ' oro' : ''), sats);
      e.innerHTML = '<span class="pt"></span><span class="t"><span class="red">' + esc(s.red) + '</span><span class="v">' +
          thousands(s.v) + '<em>' + esc(s.em) + '</em></span><span class="d' + (s.q ? ' q' : '') + '">' + esc(s.d) + '</span></span>';
      var w = e.offsetWidth, h = e.offsetHeight;
      var lx = N.x + Math.cos(a) * RL;
      var ly = N.y + Math.sin(a) * (RL - 40);
      var x0 = left ? lx - w + 9 : lx - 9;
      x0 = Math.max(zone[0], Math.min(zone[1] - w, x0));
      lx = left ? x0 + w - 9 : x0 + 9;
      at(e, x0, ly - h / 2);
      lines += '<path d="M' + px.toFixed(1) + ' ' + py.toFixed(1) + ' L' + lx.toFixed(1) + ' ' + ly.toFixed(1) +
          '" stroke="rgba(79,216,255,.45)" stroke-width="1" fill="none"/>' +
          '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="4" fill="#bfefff"/>' +
          '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="10" fill="none" stroke="rgba(79,216,255,.5)"/>';
    }
    guias.innerHTML = lines;
  }

  // MARK: - Calm: what matters now
  //
  // The headline of the moment (only those marked important; when there are several they take turns, crossfading),
  // and a card either side of the core that takes turns by itself (2026-12-12): every few seconds one of them is drawn
  // into the core (it shrinks towards it and goes out) and another grows a little higher or lower on that side. Never
  // a slide. They go through what is for today, his videos with their views, his itch games, the channel and any other
  // network the Razer brings (`redes`: TikTok comes in there the day it has numbers).

  var ahora = null, ladoI = null, ladoD = null, dia = null;
  var tk = {list: [], i: 0, lines: [], on: 0, timer: 0};
  var TURN = 14000;

  function noticiaHTML(n) {
    return '<div class="k' + (n.mp ? ' mp' : '') + '">' + esc(n.k) + '</div><div class="ti">' + esc(n.ti) + '</div>';
  }

  /** A figure and what it counts, together: both go down a line at once. */
  function par(v, que) { return '<i class="junta"><b>' + v + '</b><span>' + que + '</span></i>'; }

  var miniaturas = {};

  /** What the cards go through, the kinds taking turns so two alike rarely meet: [{key, cls, html}]. */
  function tarjetas(d) {
    var grupos = [[], [], [], []], i, it;
    it = (d.pendientes && d.pendientes.items) || [];
    for (i = 0; i < it.length && grupos[0].length < 4; i++) {
      var hoy = it[i].tipo === 'hoy' || it[i].urgente;
      grupos[0].push({key: 'p' + it[i].ti, cls: hoy ? 't-hoy' : 't-toca',
        html: '<div class="k">' + (hoy ? 'Para hoy' : 'Te toca') + '</div><div class="ti">' + esc(it[i].ti) + '</div>' +
            (it[i].su ? '<div class="su">' + esc(it[i].su) + '</div>' : '')});
    }
    it = (d.videos && d.videos.items) || [];
    for (i = 0; i < it.length && i < 5; i++) {
      var v = it[i], corto = /#shorts/i.test(v.ti || '');
      if (v.img && !miniaturas[v.img]) { miniaturas[v.img] = new Image(); miniaturas[v.img].src = v.img; }   // ready before it grows
      grupos[1].push({key: 'v' + v.ti, cls: 't-vid',
        html: (v.img ? '<div class="mini" style="background-image:url(\'' + esc(v.img) + '\')"><b>' + esc(v.dur || '') + '</b></div>' : '') +
            '<div class="x"><div class="k">YouTube · ' + (corto ? 'Short' : 'Video') + '</div><div class="ti">' + esc((v.ti || '').replace(/\s*#shorts\b/i, '')) + '</div>' +
            '<div class="su"><span class="num">' + thousands(v.vistas) + '</span> vistas' + (v.hoy ? ' <span class="up">▲ ' + thousands(v.hoy) + ' hoy</span>' : '') +
            (v.notorio ? ' · ' + esc(v.notorio) : '') + '</div></div>'});
    }
    it = (d.itch && d.itch.items) || [];
    for (i = 0; i < it.length && i < 4; i++) {
      grupos[2].push({key: 'i' + it[i].ti, cls: 't-itch',
        html: '<div class="k">itch.io</div><div class="ti">' + esc(it[i].ti) + '</div><div class="cifra">' + par(thousands(it[i].vistas), 'visitas') + (it[i].descargas ? par(thousands(it[i].descargas), 'descargas') : '') +
            '</div>' + (it[i].hoy ? '<div class="su"><span class="up">▲ ' + thousands(it[i].hoy) + ' hoy</span></div>' : '')});
    }
    // The channel and the other networks: one card per network, its main number big and the rest beside it.
    it = d.redes || [];
    var porRed = {}, orden = [];
    for (i = 0; i < it.length; i++) {
      var r = it[i];
      if (r.red === 'itch.io' && grupos[2].length) continue;   // its games already say it
      if (!porRed[r.red]) { porRed[r.red] = []; orden.push(r.red); }
      porRed[r.red].push(r);
    }
    for (i = 0; i < orden.length; i++) {
      var rs = porRed[orden[i]], h = '<div class="k">' + esc(orden[i]) + '</div><div class="cifra grande">';
      for (var j = 0; j < rs.length && j < 2; j++) h += par(thousands(rs[j].v), esc(rs[j].em));
      h += '</div>' + (rs[0].d ? '<div class="su">' + esc(rs[0].d) + '</div>' : '');
      grupos[3].push({key: 'r' + orden[i], cls: 't-red', html: h});
    }
    if (!SALA) grupos = grupos.concat(tarjetasCuarto(d));
    var out = [], largo = 0, g;
    for (g = 0; g < grupos.length; g++) largo = Math.max(largo, grupos[g].length);
    for (var k = 0; k < largo; k++) for (g = 0; g < grupos.length; g++) if (k < grupos[g].length) out.push(grupos[g][k]);
    // a payment that is late or days away comes first, so it's the first thing he sees
    var primero = [], resto = [];
    for (k = 0; k < out.length; k++) (/ t-urge/.test(out[k].cls) ? primero : resto).push(out[k]);
    return primero.concat(resto);
  }

  // MARK: - His room: body, money and growth (2026-12-17)
  //
  // The room TV is his alone, so it shows more than the living room: his body (weight towards the goal, what the plan
  // says now, his streaks, his sleep), his money only as percentages and bars (never an amount, on no TV), and how his
  // work grows (the way to YouTube's partner programme, the game portals, his website). The Razer sends them in
  // cuarto.json (`salud`, `dinero`, `crecer`); the living room's feed has none of them, so it never draws them.

  function pct(v, de) { return de > 0 ? Math.max(0, Math.min(100, Math.round(v / de * 100))) : 0; }
  function kg(v) { return (Math.round(v * 10) / 10).toFixed(1).replace('.', ','); }
  /** A thin bar that fills to `p` %; `marca` (optional) is a tick where the month or the plan should be. */
  function barra(p, cls, marca) {
    return '<div class="barra ' + (cls || '') + '"><i style="width:' + Math.max(p, 1.2) + '%"></i>' +
        (marca != null ? '<u style="left:' + marca + '%"></u>' : '') + '</div>';
  }
  function horas(desde, hasta) {
    var a = /^(\d+):(\d+)$/.exec(desde || ''), b = /^(\d+):(\d+)$/.exec(hasta || '');
    if (!a || !b) return '';
    var m = (b[1] * 60 + +b[2]) - (a[1] * 60 + +a[2]);
    if (m < 0) m += 1440;
    return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + two(m % 60) : '');
  }
  function avancePeso(p) { return pct(p.inicio - p.actual, p.inicio - p.meta); }

  /** The cards his room adds to the turns: [[body], [money], [growth]]. */
  function tarjetasCuarto(d) {
    var s = d.salud, m = d.dinero, c = d.crecer, cuerpo = [], plata = [], crece = [], i;
    if (s && s.peso && s.peso.actual) {
      var p = s.peso, baja = p.inicio - p.actual;
      cuerpo.push({key: 'sp', cls: 't-salud', html: '<div class="k">Cuerpo · ' + esc(s.dia || '') + '</div><div class="cifra grande">' + par(kg(p.actual), 'kg') +
          (baja > 0 ? '<span class="up">▼ ' + kg(baja) + ' kg</span>' : '') + '</div>' +
          barra(avancePeso(p), 'b-salud') + '<div class="su">' + avancePeso(p) + ' % del camino a ' + kg(p.meta) + ' kg · ' + esc(p.metaFecha || '') + '</div>'});
    }
    var ln = (s && s.linea) || [];
    for (i = 0; i < ln.length; i++) {
      if (ln[i].clave !== s.ahora) continue;
      var pr = s.proteina;
      cuerpo.push({key: 'sa' + ln[i].clave, cls: 't-salud', html: '<div class="k">Toca ahora · ' + esc(ln[i].hora || '') + '</div><div class="ti">' +
          esc(ln[i].ti) + '</div><div class="su">' + esc(ln[i].de || '') + '</div>' +
          (pr ? barra(pct(pr.llevas, pr.meta), 'b-salud') + '<div class="su mono">' + pr.llevas + ' de ' + pr.meta + ' g de proteína</div>' : '')});
    }
    var ra = (s && s.rachas) || [];
    if (ra.length) {
      var otras = [];
      for (i = 1; i < ra.length && i < 3; i++) otras.push(esc(ra[i].ti) + ' <span class="num">' + ra[i].dias + '</span>');
      cuerpo.push({key: 'sr', cls: 't-salud', html: '<div class="k">Rachas</div><div class="cifra grande">' + par(ra[0].dias, (ra[0].dias === 1 ? 'día ' : 'días ') + esc(ra[0].ti)) + '</div><div class="su">' + otras.join(' · ') + '</div>'});
    }
    if (s && (s.sueno || s.pasos)) {
      var dur = s.sueno ? horas(s.sueno.dormir, s.sueno.levantar) : '';
      cuerpo.push({key: 'ss', cls: 't-salud', html: '<div class="k">Anoche</div><div class="cifra grande">' + par(esc(dur || '—'), 'de sueño') + '</div>' +
          '<div class="su mono">' + (s.sueno ? esc(s.sueno.dormir) + ' → ' + esc(s.sueno.levantar) : '') +
          (s.pasos ? ' · ' + thousands(s.pasos.ayer) + ' pasos ayer' : '') + '</div>'});
    }
    if (m && m.anillo) {
      // Either how much of what came in has gone (mesVa: it races the month, so a tick shows where the month is) or,
      // when the month's income isn't believable yet, how many of its payments are done.
      var an = m.anillo, tiempo = pct(m.diaDelMes, m.diasMes);
      plata.push({key: 'dm', cls: 't-dinero', html: '<div class="k">Dinero · ' + esc(m.mes || '') + '</div><div class="cifra grande">' + par(an.pct + '<i class="pc">%</i>', esc(an.de)) + '</div>' + barra(an.pct, an.mesVa && an.pct > tiempo + 10 ? 'b-alto' : 'b-dinero', an.mesVa ? tiempo : null) +
          '<div class="su">' + (an.mesVa ? 'el mes va en el ' + tiempo + ' %' : 'día ' + m.diaDelMes + ' de ' + m.diasMes) +
          (m.casaPct != null ? ' · casa ' + m.casaPct + ' %' : '') + '</div>'});
    }
    var pg = (m && m.pagos) || [];
    for (i = 0; i < pg.length && plata.length < 3; i++) {
      if (pg[i].estado === 'pagado') continue;
      var urge = pg[i].estado === 'atrasado' || pg[i].estado === 'urgente';
      plata.push({key: 'dp' + pg[i].ti, cls: 't-dinero' + (urge ? ' t-hoy t-urge' : ''), html: '<div class="k">' +
          (pg[i].estado === 'atrasado' ? 'Pago atrasado · págalo hoy' : urge ? 'No te olvides · ' + faltan(pg[i].dias).toLowerCase() : pg[i].estado === 'pronto' ? 'Pago pronto' : 'Próximo pago') + '</div><div class="ti">' +
          esc(pg[i].ti) + '</div><div class="su">vence ' + esc(pg[i].cuando) + '</div>'});
    }
    if (c && c.ypp) {
      var y = c.ypp;
      crece.push({key: 'cy', cls: 't-crece', html: '<div class="k">Camino al YPP</div><div class="ypp">' +
          '<div><span>' + thousands(y.subs) + '<em>/' + thousands(y.subsMeta) + ' subs</em></span>' + barra(pct(y.subs, y.subsMeta), 'b-crece') + '</div>' +
          '<div><span>' + thousands(y.horas) + '<em>/' + thousands(y.horasMeta) + ' h</em></span>' + barra(pct(y.horas, y.horasMeta), 'b-crece') + '</div>' +
          '<div><span>' + thousands(y.subidas) + '<em>/' + y.subidasMeta + ' subidas</em></span>' + barra(pct(y.subidas, y.subidasMeta), 'b-crece') + '</div></div>'});
    }
    var po = (c && c.portales) || [];
    for (i = 0; i < po.length && i < 3; i++) {
      crece.push({key: 'cp' + po[i].red, cls: 't-crece', html: '<div class="k">' + esc(po[i].red) + '</div><div class="cifra grande">' + par(thousands(po[i].v), esc(po[i].em)) + '</div>' + (po[i].d ? '<div class="su">' + esc(po[i].d) + '</div>' : '')});
    }
    if (c && c.web) {
      var o = c.web.origen || [], od = [];
      for (i = 0; i < o.length && i < 3; i++) od.push(esc(o[i].de) + ' ' + o[i].pct + ' %');
      crece.push({key: 'cw', cls: 't-crece', html: '<div class="k">torohuar.dev · ' + esc(c.web.d || '') + '</div><div class="cifra grande">' +
          par(thousands(c.web.visitas), 'visitas') + '</div><div class="su">' + od.join(' · ') + '</div>'});
    }
    return [cuerpo, plata, crece];
  }

  // Each side: two cards that take turns (one going into the core while the other grows), at heights that change.
  var ROT = {list: [], i: 0, lados: [], turno: 0, on: false};
  var ROT_CADA = 6500;                    // one side changes every 6.5 s, the sides by turns: each card stays 13 s
  var ALTOS = [-104, -36, 36, 112];       // where a card can grow, from the middle of its side (px)

  function lado(e, izq) {
    var L = {izq: izq, altos: ALTOS, cards: [], on: 0, alto: izq ? 0 : 3, y: 0, key: '', cls: '', ocupado: false};
    for (var i = 0; i < 2; i++) {
      var c = el('div', 'tarjeta', e);
      el('div', 'fondo', c);
      outline(svgIn(c, 'borde'), 520, 200, 18, false);
      el('div', 'c', c);
      L.cards.push(c);
    }
    return L;
  }
  // Whatever a panel says stays inside its frame (texto.js): the card grows with its words, up to ALTO_MAX, always between
  // the clock and the headline.
  var ALTO = 200, ALTO_MAX = 320, ARRIBA = 252, ABAJO = 726, CENTRO = 446;
  function encaja(L, c) {
    var d = c.lastChild, h;
    Texto.cabe(d, {alto: ALTO_MAX});
    h = Math.max(ALTO, d.offsetHeight);
    if (c.alto !== h) {
      c.alto = h;
      c.style.height = h + 'px';
      c.style.top = (ALTO - h) / 2 + 'px';
      outline(c.childNodes[1], 520, h, 18, false);
    }
    return Math.round(Math.max(ARRIBA + h / 2 - CENTRO, Math.min(L.altos[L.alto], ABAJO - h / 2 - CENTRO)));
  }
  /** Tu día: each column down to the foot of the screen; what doesn't fit whole waits for its turn on the home. */
  var DEJA = [['.noti', 1], ['.pend', 1], ['.vid', 1], ['.paso:not(.actual) .su', 0], ['.subs', 0], ['.semanas', 0], ['.pago', 1], ['.portal', 1], ['.n', 1]];
  function encajaDia(hoja) {
    var l = hoja.querySelectorAll('.col'), i, m, lejos = !SALA || hoja !== dia;   // read from the bed: nothing under 32 px
    function arriba(e) { for (var y = 0; e && e !== root; e = e.offsetParent) y += e.offsetTop; return y; }
    for (i = 0; i < l.length; i++) {
      if (!l[i].offsetHeight) continue;
      m = l[i].parentNode.querySelector('.medico');   // or down to what his doctor should see, at the foot
      Texto.cabe(l[i], {alto: (m ? arriba(m) - 12 : 1050) - arriba(l[i]), piso: lejos ? 32 : 18, ancha: lejos ? 25 : 16, quita: DEJA});
    }
  }
  function xf(e, x, y, s, o) {
    e.style.webkitTransform = e.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
    e.style.opacity = o;
  }
  /** Drawn into the core: it shrinks towards the core's side and its height, faster as it goes, and goes out. */
  function absorber(L) {
    var c = L.cards[L.on];
    c.className = 'tarjeta va ' + L.cls;   // it keeps its colours while it goes
    xf(c, L.izq ? 70 : -70, Math.round(L.y * 0.35), 0.12, 0);
  }
  /** Born where it goes: small, from a point near the core's side, growing with a last, soft overshoot. */
  function crecer(L, t) {
    var c = L.cards[L.on], prev = L.alto, a;
    // somewhere clearly else on its side, so the one coming and the one going hardly cross
    do { a = Math.floor(Math.random() * L.altos.length); } while (Math.abs(a - prev) < 2);
    L.alto = a;
    L.key = t.key;
    L.cls = t.cls;
    L.ocupado = false;
    c.className = 'tarjeta ' + t.cls;   // no transition while it is set small, out of sight; measured as what it is
    c.lastChild.innerHTML = t.html;
    var y = L.y = encaja(L, c);
    xf(c, L.izq ? 36 : -36, y, 0.5, 0);
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      c.className = 'tarjeta ve ' + t.cls;
      xf(c, 0, y, 1, 1);
    }); });
  }
  function siguiente(otra) {
    var l = ROT.list;
    for (var n = 0; n < l.length; n++) {
      var t = l[ROT.i % l.length];
      ROT.i = (ROT.i + 1) % l.length;
      if (t.key !== otra || l.length < 2) return t;
    }
    return null;
  }
  function turnar(L) {
    if (L.ocupado) return;   // still changing: one change at a time per side
    var t = siguiente(ROT.lados[L.izq ? 1 : 0].key);
    if (t) cambiar(L, t);
  }
  function cambiar(L, t) {
    L.ocupado = true;
    if (L.key) absorber(L);
    L.on = 1 - L.on;
    // the new one is born as the old one is nearly gone
    setTimeout(function () { crecer(L, t); }, L.key ? 650 : 0);
  }
  function rotaOk() {
    return / ?listo/.test(root.className) && !/quieto|dormido/.test(root.className) && !diaOpen && !document.hidden &&
        !reposo.on && !sheetOpen && !/ responde\b/.test(nuc.className);
  }
  function rotar() {
    if (!rotaOk() || ROT.list.length < 2) return;
    turnar(ROT.lados[ROT.turno]);
    ROT.turno = 1 - ROT.turno;
  }

  function buildCalm() {
    ahora = el('div', 'ab ahora sube', root);
    var box = el('div', 'tk', ahora);
    tk.lines = [el('div', 'lin', box), el('div', 'lin', box)];
    ladoI = el('div', 'ab lado lado-i', root);
    ladoD = el('div', 'ab lado lado-d', root);
    ROT.lados = [lado(ladoI, true), lado(ladoD, false)];
    if (REPOSO_MS || SOLO_REPOSO) { reposo.caja = el('div', 'ab gran', root); reposo.L = lado(reposo.caja, false); reposo.L.altos = [-9, -3, 3, 9]; }
    buildDia();
  }

  function turnHeadline() {
    if (!tk.list.length) return;
    tk.i = (tk.i + 1) % tk.list.length;
    var next = tk.lines[1 - tk.on];
    next.innerHTML = '<div>' + noticiaHTML(tk.list[tk.i]) + '</div>';
    Texto.cabe(next.firstChild, {alto: 109});   // the whole headline: a long one takes a second line, and starts higher
    next.style.top = Math.min(0, 74 - next.offsetHeight) + 'px';
    tk.lines[tk.on].className = 'lin';
    next.className = 'lin ve';
    tk.on = 1 - tk.on;
  }

  function renderCalm(d) {
    var t = titulares(d), key = '';
    for (var i = 0; i < t.length; i++) key += t[i].ti + '|';
    if (key !== tk.key) {
      tk.key = key;
      tk.list = t;
      tk.i = -1;
      turnHeadline();
      clearInterval(tk.timer);
      if (t.length > 1) tk.timer = setInterval(function () { if (!document.hidden) turnHeadline(); }, TURN);
    }
    var u = urgentes(d), n = notorios(d), antes = ROT.list.length;
    ROT.list = tarjetas(d);
    // What is for today goes first on the left, as soon as it arrives.
    var nueva = !!u.length && u[0].ti !== ROT.prevU;
    ROT.prevU = u.length ? u[0].ti : '';
    if (!antes && ROT.list.length) {
      // The first two at once, under the welcome's fade (the side layers fade in with it).
      turnar(ROT.lados[0]);
      turnar(ROT.lados[1]);
    } else if (nueva && welcomed && ROT.lados[0].key !== ROT.list[0].key) {   // (already there: leave it)
      ROT.i = 0;
      turnar(ROT.lados[0]);
      ROT.turno = 1;
    }
    if (!ROT.on) { ROT.on = true; setInterval(rotar, ROT_CADA); }
    setMood(u.length ? 'hoy' : n.length ? 'record' : '');
    // Something new while he is looking: a wave of its colour leaves the core towards it.
    if (welcomed && nueva) onda(AMBAR);
    else if (welcomed && n.length && n[0].ti !== ROT.prevN) onda(VERDE);
    ROT.prevN = n.length ? n[0].ti : '';
    renderDia(d);
    if (reposo.on && !reposo.L.key) grande1();   // it was waiting for the numbers
  }

  // MARK: - Standing still: the same panels, big
  //
  // Nobody has touched the remote for a while (aurora_reposo, minutes; Tony, 2026-12-22: «que las redes salgan más
  // grandes, todos los paneles»): the row, the headline and the small cards step back, the core is born again at the
  // left, small, and the panels come out of it one at a time, 2.7 times bigger, his networks first. Any key brings the
  // home back. The TV's own screensaver (AuroraDream.java) opens the page straight here, with ?reposo=ya.

  var SOLO_REPOSO = Q.reposo === 'ya';
  var REPOSO_MS = (+Q.reposo || (+C.auroraReposo || 0) * 60) * 1000;   // 0: never; ?reposo=<seconds> in a browser
  var REPOSO_CADA = 11000;
  var reposo = {on: false, caja: null, L: null, i: 0, timer: 0, paso: 0, tocado: Date.now()};

  /** The panels in the order they come out: networks, their growth, itch, videos; then the rest as in the turns. */
  function panelesGrandes() {
    var orden = [/^r/, /^c/, /^i/, /^v/], porTipo = [[], [], [], [], []], t = titulares(feed || {}), i, g;
    for (i = 0; i < ROT.list.length; i++) {
      for (g = 0; g < orden.length && !orden[g].test(ROT.list[i].key); g++) {}
      porTipo[g].push(ROT.list[i]);
    }
    for (i = 0; i < t.length; i++) porTipo[4].push({key: 'n' + t[i].ti, cls: 't-noti', html: noticiaHTML(t[i])});
    return [].concat.apply([], porTipo);
  }
  function grande1() {
    var l = panelesGrandes();
    if (!l.length || reposo.L.ocupado) return;
    reposo.i = reposo.i % l.length;
    cambiar(reposo.L, l[reposo.i++]);
  }
  /** The core folds where it is and is born again in its other place: it never slides. */
  function nucleoReposa(on) {
    clearTimeout(reposo.paso);
    nucClass('plegado', true);
    reposo.paso = setTimeout(function () {
      nucClass('salta', true);
      nucClass('reposa', on);
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        nucClass('salta', false);
        nucClass('plegado', sheetOpen);
      }); });
    }, 400);
  }
  function reposar(on) {
    if (reposo.on === on) return;
    reposo.on = on;
    reposo.tocado = Date.now();
    clearInterval(reposo.timer);
    var aparte = [luz, cab, ahora, ladoI, ladoD, fila, cap];
    for (var i = 0; i < aparte.length; i++) toggleClass(aparte[i], 'aparte', on);
    nucleoReposa(on);
    toggleClass(reposo.caja, 've', on);
    if (!on) {
      // Emptied once it has faded, so the next time starts by its first panel.
      setTimeout(function () { if (!reposo.on) { reposo.L.cards[reposo.L.on].className = 'tarjeta'; reposo.L.cards[reposo.L.on].style.opacity = 0; reposo.L.key = ''; } }, 700);
      return;
    }
    if (sheetOpen) closeSheet();
    if (entradasOpen) closeEntradas();
    if (diaOpen) openDia(false);
    reposo.i = 0;
    reposo.L.key = '';
    setTimeout(function () { if (reposo.on && !reposo.L.key) grande1(); }, 900);   // out of the core, once it is there
    reposo.timer = setInterval(function () { if (!document.hidden) grande1(); }, REPOSO_CADA);
  }
  /** Someone is there. True when it was standing still: that key only brings the home back. */
  function despierto() {
    reposo.tocado = Date.now();
    if (!reposo.on || SOLO_REPOSO) return false;
    reposar(false);
    return true;
  }
  function mirarReposo() {
    if (salud.caja) { reposo.tocado = Date.now(); return; }   // he is showing his health: it stays
    if (!REPOSO_MS || reposo.on || !welcomed || armed || blurred || manana.on || document.hidden) return;
    if (Date.now() - reposo.tocado >= REPOSO_MS) reposar(true);
  }

  // MARK: - Aurora alive
  //
  // The core says how the day is going: cyan when all is calm, amber while something is for today, green when a video
  // is breaking a record (amber wins). Its tint is one more fixed layer that fades in and beats faster. Waves leave it
  // when it wakes up, when something arrives and when it is spoken to; it answers every key of the remote with a small
  // flash. All of it is transform and opacity on layers drawn once.

  var AMBAR = [255, 179, 65], VERDE = [92, 242, 194], VOZ = [235, 250, 255];
  var moods = {}, mood = '';

  /** A tint over the heart of the core: its glow and two rings in this colour. */
  function tint(name, c) {
    var w = el('div', 'tinte', nuc);
    w.style.width = w.style.height = N.d + 'px';
    var size = Math.ceil(R * 2 + 24 * U);
    var cv = el('canvas', 'late-' + name, w);
    cv.width = cv.height = size;
    cv.style.width = cv.style.height = size / S + 'px';
    at(cv, N.d / 2 - size / S / 2, N.d / 2 - size / S / 2);
    var g = {ctx: cv.getContext('2d'), cx: size / 2, cy: size / 2};
    g.ctx.globalCompositeOperation = 'lighter';
    var rc = R * 0.165;
    var glow = g.ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, rc * 3.2);
    glow.addColorStop(0, col(c, 0.85)); glow.addColorStop(0.3, col(c, 0.32)); glow.addColorStop(1, col(c, 0));
    g.ctx.fillStyle = glow;
    g.ctx.beginPath(); g.ctx.arc(g.cx, g.cy, rc * 3.2, 0, TAU); g.ctx.fill();
    arc(g, R * 0.33, 0, TAU, c, 0.7, U * 1.4);
    arc(g, R * 0.72, 0, TAU, c, 0.32, U);
    arc(g, R * 0.985, 0, TAU, c, 0.22, U);
    moods[name] = w;
  }
  if (CALMA) {
    tint('hoy', AMBAR);
    tint('record', VERDE);
    tint('voz', VOZ);
  }

  function setMood(m) {
    if (m === mood) return;
    if (mood) moods[mood].className = 'tinte';
    mood = m;
    if (m) moods[m].className = 'tinte ve';
  }

  // A one-shot animation (class `on`) that drops its class when it ends, so starting it again is only adding the class
  // back. Restarting it by reading offsetWidth forced the whole page's style and layout in the middle of a key press:
  // 20 ms on the LG after a minute standing still.
  function oneShot(e, base) {
    function done() { e.className = base; }
    e.addEventListener('animationend', done);
    e.addEventListener('webkitAnimationEnd', done);
  }
  function play(e, base, on) {
    if (e.className !== on) { e.className = on; return; }
    e.className = base;   // still going: let it start small in the next frames
    requestAnimationFrame(function () { requestAnimationFrame(function () { e.className = on; }); });
  }

  // Waves: three rings that take turns, so one can leave while another is still going.
  var ondas = [], ondaI = 0;
  for (var oi = 0; CALMA && oi < 3; oi++) {
    var o = el('div', 'ab onda', root);
    at(o, N.x - N.d / 2, N.y - N.d / 2);
    o.style.width = o.style.height = N.d + 'px';
    oneShot(o, 'ab onda');
    ondas.push(o);
  }
  function onda(c, delay) {
    if (reposo.on) return;   // the core isn't where they come from
    var o = ondas[ondaI];
    ondaI = (ondaI + 1) % ondas.length;
    setTimeout(function () {
      o.style.borderColor = col(c, 0.9);
      o.style.webkitBoxShadow = o.style.boxShadow = '0 0 24px ' + col(c, 0.45) + ', inset 0 0 24px ' + col(c, 0.3);
      play(o, 'ab onda', 'ab onda va');
    }, delay || 0);
  }

  // A flash in the heart, for every key.
  var toque = CALMA ? el('div', 'ab toque', root) : null;
  if (toque) { at(toque, N.x - 160, N.y - 160); oneShot(toque, 'ab toque'); }
  function flashCore() {
    if (toque) play(toque, 'ab toque', 'ab toque va');
  }

  // MARK: - Tu día: Aurora's answer
  //
  // Everything she knows, in four columns; what was asked for is lit, the rest waits dimmed. ↓ on the remote opens it
  // whole; a voice question opens it on its subject. ↑ or Back closes it, and it closes on its own after a while.

  var diaOpen = false, diaTimer = 0, diaData = null;
  var TEMA = {noticias: 'Noticias', numeros: 'Tus números', pendientes: 'Pendientes', videos: 'Tus videos', todo: 'Tu día'};

  function buildDia() {
    dia = el('div', 'ab dia', root);
    if (SALA) dia.innerHTML = '<div class="tira"><span class="etq">Aurora · ' + TEMA.todo + '</span><span class="meta">▲ para volver</span></div><div class="cols"></div>';
    else dia.innerHTML = '<div class="tira"><span class="etq">Aurora · ' + TEMA.todo + '</span><span class="pgs"><span class="pg on">Tú</span><span class="pg pg-reloj">Tu salud</span><span class="pg">Tu día</span><span class="pg">Lo tuyo</span></span>' +
        '<span class="meta">◀ ▶ cambiar · ▲ volver</span></div><div class="paginas en-0 sin-reloj"><div class="pagina p-tu cols"></div><div class="pagina p-reloj cols"></div><div class="pagina p-dia cols"></div><div class="pagina p-tuyo cols"></div></div>';
  }
  function renderDia(d) {
    diaData = d;
    if (!SALA) {
      var ps = dia.lastChild.childNodes;
      ps[0].innerHTML = paginaTu(d);
      ps[1].innerHTML = d.reloj ? paginaReloj(d.reloj) : '';
      ps[2].innerHTML = paginaDia(d);
      ps[3].innerHTML = paginaTuyo(d);
      irPagina(pagina === 1 && !d.reloj ? 0 : pagina);
      encajaDia(dia);
      return;
    }
    var h = '<div class="col c-noticias"><div class="etq">Noticias</div>', i;
    var nn = (d.noticias && d.noticias.items) || [];
    for (i = 0; i < nn.length && i < 5; i++) h += '<div class="noti">' + noticiaHTML(nn[i]) + '</div>';
    h += '</div><div class="col c-numeros"><div class="etq">Tus números</div><div class="nums">';
    var r = d.redes || [];
    for (i = 0; i < r.length && i < 6; i++) {
      h += '<div class="n' + (r[i].oro ? ' oro' : '') + '"><div class="red">' + esc(r[i].red) + '</div><div class="v">' + thousands(r[i].v) +
          '<em>' + esc(r[i].em) + '</em></div><div class="d' + (r[i].q ? ' q' : '') + '">' + esc(r[i].d) + '</div></div>';
    }
    h += '</div></div><div class="col c-pendientes"><div class="etq">Pendientes</div>';
    var p = (d.pendientes && d.pendientes.items) || [];
    for (i = 0; i < p.length && i < 4; i++) {
      h += '<div class="pend"><span class="m' + (p[i].tipo === 'hoy' ? ' r' : p[i].tipo === 'afuera' ? ' a' : '') + '"></span><div class="x"><div class="ti">' +
          esc(p[i].ti) + '</div><div class="su">' + esc(p[i].su) + '</div></div></div>';
    }
    h += '</div><div class="col c-videos"><div class="etq">Tus videos</div>';
    var v = (d.videos && d.videos.items) || [];
    for (i = 0; i < v.length && i < 3; i++) {
      h += '<div class="vid"><div class="mini"' + (v[i].img ? ' style="background-image:url(\'' + esc(v[i].img) + '\')"' : '') +
          '><b>' + esc(v[i].dur || '') + '</b></div><div class="x"><div class="ti">' + esc((v[i].ti || '').replace(/\s*#shorts\b/i, '')) + '</div><div class="su">' +
          thousands(v[i].vistas) + ' vistas' + (v[i].hoy ? '<span class="up">▲ ' + thousands(v[i].hoy) + ' hoy</span>' : '') + '</div></div></div>';
    }
    dia.lastChild.innerHTML = h + '</div>';
    encajaDia(dia);
  }
  // Tu día in his room: four pages, ◀ ▶ between them. «Tú» (his body, today's plan, his money) opens first; «Tu salud»
  // (what his watch, his doctor and the clinic gave) is there only when the feed brings it; «Tu día» is the news, what
  // waits for him and his videos; «Lo tuyo», his numbers, the way to the YPP and the portals. All of it is read from the
  // bed, so the living room's four columns take two pages here.
  var pagina = 0;

  /** The weight since the start, against the goal: a line drawn once as SVG (no canvas to redraw). */
  function curvaPeso(p) {
    var W = 524, H = 176, se = p.serie || [], lo = Math.min(p.meta, p.actual) - 0.5, hi = p.inicio + 0.5, i, pts = [];
    var yv = function (v) { return Math.round(8 + (hi - v) / (hi - lo) * (H - 60) + 30); };
    // x is the day of the plan (`n`, and `dias` still to go after the last weighing): the way left shows, and the dashed
    // line is the steady way to the goal.
    var todo = (se.length ? se[se.length - 1].n : 0) + (p.dias || 0);
    var xd = function (n) { return Math.round(8 + Math.min(1, n / Math.max(1, todo)) * (W - 16)); };
    for (i = 0; i < se.length; i++) pts.push(xd(se[i].n) + ',' + yv(se[i].v));
    var last = pts.length ? pts[pts.length - 1].split(',') : [8, yv(p.actual)];
    var h = '<svg class="curva" width="' + W + '" height="' + H + '">' +
        '<line x1="' + xd(0) + '" y1="' + yv(p.inicio) + '" x2="' + xd(todo) + '" y2="' + yv(p.meta) + '" class="ruta"/>' +
        '<line x1="0" x2="' + W + '" y1="' + yv(p.meta) + '" y2="' + yv(p.meta) + '" class="meta"/>' +
        '<text x="0" y="' + (yv(p.meta) - 10) + '">meta ' + kg(p.meta) + '</text>' +
        '<line x1="0" x2="' + W + '" y1="' + yv(p.inicio) + '" y2="' + yv(p.inicio) + '" class="ini"/>' +
        '<text x="' + W + '" y="' + (yv(p.inicio) - 10) + '" text-anchor="end">inicio ' + kg(p.inicio) + '</text>' +
        '<polyline points="' + pts.join(' ') + '" class="glow"/><polyline points="' + pts.join(' ') + '"/>' +
        '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="7"/></svg>';
    return h;
  }
  /** The month's money as a ring; `tiempo` (or null) puts a tick where the month is. */
  function anillo(p, tiempo) {
    var R = 74, L = 2 * Math.PI * R, a = (tiempo || 0) / 100 * 2 * Math.PI - Math.PI / 2;
    return '<svg class="anillo" width="190" height="190" viewBox="-95 -95 190 190"><circle r="' + R + '" class="pista"/>' +
        '<circle r="' + R + '" class="lleno' + (tiempo != null && p > tiempo + 10 ? ' alto' : '') + '" stroke-dasharray="' + (L * p / 100).toFixed(1) + ' ' + L.toFixed(1) + '" transform="rotate(-90)"/>' +
        (tiempo != null ? '<line x1="' + (Math.cos(a) * (R - 14)).toFixed(1) + '" y1="' + (Math.sin(a) * (R - 14)).toFixed(1) + '" x2="' + (Math.cos(a) * (R + 14)).toFixed(1) +
        '" y2="' + (Math.sin(a) * (R + 14)).toFixed(1) + '" class="hoy"/>' : '') + '<text y="12" text-anchor="middle">' + p + '<tspan class="pc">%</tspan></text></svg>';
  }

  function paginaTu(d) {
    var s = d.salud || {}, m = d.dinero, i, h = '<div class="col c-cuerpo"><div class="etq">Cuerpo</div>' + (s.dia ? '<div class="su">' + esc(s.dia) + '</div>' : '');
    if (s.peso && s.peso.actual) {
      var p = s.peso;
      h += '<div class="peso"><b>' + kg(p.actual) + '</b><em>kg</em>' + (p.inicio > p.actual ? '<span class="up">▼ ' + kg(p.inicio - p.actual) + ' kg</span>' : '') +
          '<span class="de">' + avancePeso(p) + ' % del camino · ' + esc(p.metaFecha || '') + '</span></div>' + curvaPeso(p);
    } else h += '<div class="nada">Peso · sin dato</div>';
    var ra = s.rachas || [];
    if (ra.length) {
      h += '<div class="rachas">';
      for (i = 0; i < ra.length && i < 3; i++) h += '<div><b>' + ra[i].dias + '</b><span>' + esc(ra[i].ti) + '</span></div>';
      h += '</div>';
    }
    if (s.sueno || s.pasos) {
      h += '<div class="anoche">';
      if (s.sueno) h += '<div><span class="k2">Sueño</span><b>' + esc(horas(s.sueno.dormir, s.sueno.levantar)) + '</b><span class="mono">' + esc(s.sueno.dormir) + ' → ' + esc(s.sueno.levantar) + '</span></div>';
      if (s.pasos) h += '<div><span class="k2">Pasos ayer</span><b>' + thousands(s.pasos.ayer) + '</b>' + barra(pct(s.pasos.ayer, s.pasos.meta), 'b-salud') + '</div>';
      h += '</div>';
    }
    var ln = s.linea || [];
    h += '</div><div class="col c-plan"><div class="etq">Plan de hoy</div>';
    for (i = 0; i < ln.length; i++) {
      var est = ln[i].hecho ? 'hecho' : ln[i].clave === s.ahora ? 'actual' : '';
      h += '<div class="paso ' + est + '"><span class="hora">' + esc(ln[i].hora || '') + '</span><span class="m"></span><div class="x"><div class="ti">' + esc(ln[i].ti) + '</div><div class="su">' +
          (est === 'actual' ? '<span class="chip">ahora · </span>' : '') + esc(ln[i].de || '').replace(/ · ([^·]{1,16})$/, ' · <span class="junto">$1</span>') + '</div></div></div>';
    }
    if (!ln.length) h += '<div class="nada">sin dato</div>';
    if (s.proteina) {
      h += '<div class="prot"><span class="k2">Proteína</span><b>' + s.proteina.llevas + '</b><em>/ ' + s.proteina.meta + ' g</em>' +
          barra(pct(s.proteina.llevas, s.proteina.meta), 'b-salud') + '</div>';
    }
    h += '</div><div class="col c-dinero"><div class="etq">Dinero' + (m ? ' · ' + esc(m.mes || '') : '') + '</div>';
    if (m && m.anillo) {
      var an = m.anillo, tiempo = pct(m.diaDelMes, m.diasMes);
      h += '<div class="mes">' + anillo(an.pct, an.mesVa ? tiempo : null) + '<div class="x"><div class="ti">' + esc(an.de) + '</div><div class="su">' +
          (an.mesVa ? 'el mes va en el ' + tiempo + ' %' : 'día ' + m.diaDelMes + ' de ' + m.diasMes) + '</div></div></div>';
      if (m.casaPct != null) {
        h += '<div class="reparto"><div class="barra doble"><i style="width:' + m.casaPct + '%"></i></div><div class="leyenda"><span>casa ' + m.casaPct +
            ' %</span><span>tú ' + (100 - m.casaPct) + ' %</span></div></div>';
      }
      var se = m.semanas || [];
      if (se.length) {
        h += '<div class="semanas">';
        for (i = 0; i < se.length; i++) h += '<div><i style="height:' + Math.max(4, se[i]) + '%"></i><span>sem ' + (i + 1) + '</span></div>';
        h += '</div>';
      }
    }
    var pg = (m && m.pagos) || [];
    if (!m) h += '<div class="nada">sin dato</div>';
    for (i = 0; i < pg.length && i < 3; i++) {
      h += '<div class="pago ' + esc(pg[i].estado) + '"><span class="m"></span><span class="ti">' + esc(pg[i].ti) + '</span><span class="cuando">' +
          (pg[i].estado === 'urgente' ? faltan(pg[i].dias).toLowerCase() + ' · ' : pg[i].estado === 'atrasado' ? 'atrasado · ' : '') + esc(pg[i].cuando) + '</span></div>';
    }
    if (m && m.suscripciones) h += '<div class="su subs">' + m.suscripciones + ' suscripciones activas</div>';
    return h + '</div>';
  }
  // «Tu salud» (his room only; the Razer sends it only to this TV's key): the day as a ring of 24 hours — the night by
  // phases, the pulse hour by hour, the core beating at his resting pulse —, his sleep and his heart. The words come
  // made from the Razer (tv_datos.py, armar_reloj). What didn't arrive says «sin dato», never a zero; nothing here
  // diagnoses: `medico` is what a device, the paper or the published reference already marked.
  var FASE = {profundo: '#4d63e0', rem: '#93abff', ligero: '#3f8fb8', dormido: '#3f8fb8', despierto: '#dbe9f5'};

  function polar(r, min) {
    var a = min / 1440 * 2 * Math.PI - Math.PI / 2;
    return [Math.round(r * Math.cos(a) * 100) / 100, Math.round(r * Math.sin(a) * 100) / 100];
  }
  function arco24(r, de, a) { return 'M' + polar(r, de) + 'A' + r + ' ' + r + ' 0 ' + (a - de > 720 ? 1 : 0) + ' 1 ' + polar(r, a); }

  function anillo24(r) {
    var h, p, i, s = '<svg class="dia24" width="560" height="560" viewBox="-190 -190 380 380">' +
        '<defs><radialGradient id="r-nuc"><stop offset="0" stop-color="#7b3f62"/><stop offset=".62" stop-color="#3a2242"/>' +
        '<stop offset="1" stop-color="#0b1b2d" stop-opacity=".2"/></radialGradient></defs>';
    for (h = 0; h < 24; h++) s += '<path d="M' + polar(h % 6 ? 153 : 150, h * 60) + 'L' + polar(157, h * 60) + '" class="marca' + (h % 6 ? '' : ' g') + '"/>';
    for (h = 0; h < 24; h += 6) { p = polar(174, h * 60); s += '<text x="' + p[0] + '" y="' + (p[1] + 8) + '" class="h">' + h + '</text>'; }
    s += '<circle r="132" class="pista"/><circle r="84" class="guia"/><g class="orbita"><path d="' + arco24(70, 60, 520) + '"/><path d="' +
        arco24(70, 780, 1240) + '"/></g>';
    var f = (r.noche && r.noche.fases) || [];
    for (i = 0; i < f.length; i++) {
      s += '<path d="' + arco24(132, f[i][1], f[i][1] + f[i][2]) + '" fill="none" stroke="' + (FASE[f[i][0]] || FASE.dormido) + '" stroke-width="' +
          (f[i][0] === 'profundo' ? 26 : f[i][0] === 'despierto' ? 8 : 18) + '"/>';
    }
    // One curve for each run of hours: an hour the watch didn't give cuts it.
    var horas24 = (r.pulso && r.pulso.horas) || [], tramos = [], ultimo = null, j, t, d;
    for (i = 0; i < horas24.length; i++) {
      if (!i || horas24[i][0] !== horas24[i - 1][0] + 1) tramos.push([]);
      ultimo = polar(Math.min(118, Math.max(76, 84 + (horas24[i][1] - 50) * .42)), horas24[i][0] * 60 + 30);
      tramos[tramos.length - 1].push(ultimo);
    }
    for (j = 0; j < tramos.length; j++) {
      t = tramos[j];
      d = 'M' + t[0] + (t.length === 1 ? 'l.01 0' : '');
      for (i = 0; i < t.length - 1; i++) {
        var b = t[i], e = t[i + 1], a = t[i - 1] || b, g = t[i + 2] || e;
        d += 'C' + [b[0] + (e[0] - a[0]) / 6, b[1] + (e[1] - a[1]) / 6, e[0] - (g[0] - b[0]) / 6, e[1] - (g[1] - b[1]) / 6, e[0], e[1]]
            .map(function (n) { return n.toFixed(1); }).join(' ');
      }
      s += '<path d="' + d + '" class="pulso halo"/><path d="' + d + '" class="pulso"/>';
    }
    if (ultimo) s += '<circle cx="' + ultimo[0] + '" cy="' + ultimo[1] + '" r="4" class="ultimo"/>';
    var lat = r.reposo ? ' style="-webkit-animation-duration:' + (60 / r.reposo.v).toFixed(2) + 's;animation-duration:' + (60 / r.reposo.v).toFixed(2) + 's"' : '';
    s += '<g class="' + (r.reposo ? 'late' : '') + '"' + lat + '><circle r="60" fill="url(#r-nuc)"/></g>';
    return s + (r.reposo ? '<text y="3" class="lpm">' + esc(r.reposo.v) + '</text><text y="25" class="lpm-su">lpm</text><text y="46" class="lpm-su">en reposo</text>' :
        '<text y="-14" class="lpm-su">Pulso</text><text y="9" class="lpm-su">en reposo</text><text y="36" class="lpm-su">sin dato</text>') + '</svg>';
  }
  /** One figure: its name, the figure (or «sin dato»), and when and where it is from (or why it's missing). */
  function dato(k, x, em, falta, cls) {
    return '<div class="dato ' + (cls || '') + '"><span class="k3">' + k + '</span>' + (x ? '<b>' + thousands(x.v) + (em ? '<em>' + em + '</em>' : '') + '</b>' : '<b class="falta">sin dato</b>') +
        '<span class="orig">' + esc(x ? x.su : falta) + '</span></div>';
  }
  function paginaReloj(r) {
    var i, n = r.noche, h = '<div class="col c-24"><div class="etq">Tu día en 24 horas</div>' + anillo24(r) + '</div>' +
        '<div class="col c-sueno"><div class="etq">Sueño' + (n ? ' · ' + esc(n.cuando) : '') + '</div>' + dato('Dormiste', n, '', 'no llegó nada del reloj', 'mayor');
    var pa = (n && n.partes) || [], no = r.noches || [];
    for (i = 0; i < pa.length; i++) {
      h += '<div class="fase"><span>' + esc(pa[i].ti) + '</span><div class="barra"><i style="width:' + Math.max(pa[i].p, 1.2) + '%;background:' +
          (FASE[pa[i].f] || FASE.dormido) + '"></i></div><u>' + esc(pa[i].v) + '</u></div>';
    }
    if (no.length) {
      h += '<div class="noches' + (pa.length ? '' : ' solas') + '">';
      for (i = 0; i < no.length; i++) {
        h += '<div class="' + (no[i].m ? '' : 'no') + (i === no.length - 1 ? ' hoy' : '') + '"><div class="x"><i style="height:' + (no[i].m ? Math.min(100, Math.round(no[i].m / 6)) : 80) +
            '%"></i></div><span>' + esc(no[i].d) + '</span></div>';
      }
      h += '</div>';
    }
    var cl = r.clinica && {v: r.clinica.ti + (r.clinica.v ? ' · ' + r.clinica.v : ''), su: r.clinica.su + (r.clinica.cuantos > 1 ? ' · ' + r.clinica.cuantos + ' resultados' : '')};
    h += '</div><div class="col c-corazon' + (cl && cl.v.length > 26 ? ' llena' : '') + '"><div class="etq">Corazón</div>' + dato('Presión', r.presion, 'mmHg', 'se anota desde el celular', 'mayor') +
        '<div class="par">' + dato('Pulso de hoy', r.pulso, '', 'no llegó hoy') + dato('Oxígeno', r.oxigeno, '%', 'no llegó del reloj') + '</div>' +
        dato('ECG', r.ecg, '', 'se guarda desde el celular', 'fila') + dato('Pasos', r.pasos, '', 'no llegaron', 'fila pasos') +
        dato('Clínica', cl, '', 'todavía no hay resultados', 'fila') + '</div>';
    if (r.medico && r.medico.length) h += '<div class="medico"><b>Que lo vea tu médico</b><span>' + esc(r.medico.join(' · ')) + '</span></div>';
    return h;
  }

  function paginaDia(d) {
    var i, h = '<div class="col c-noticias"><div class="etq">Noticias</div>', nn = (d.noticias && d.noticias.items) || [],
        p = (d.pendientes && d.pendientes.items) || [], v = (d.videos && d.videos.items) || [];
    for (i = 0; i < nn.length && i < 4; i++) h += '<div class="noti">' + noticiaHTML(nn[i]) + '</div>';
    if (!nn.length) h += '<div class="nada">Todavía no llegan</div>';
    h += '</div><div class="col c-pendientes"><div class="etq">Pendientes</div>';
    for (i = 0; i < p.length && i < 4; i++) {
      h += '<div class="pend"><span class="m' + (p[i].tipo === 'hoy' ? ' r' : p[i].tipo === 'afuera' ? ' a' : '') + '"></span><div class="x"><div class="ti">' +
          esc(p[i].ti) + '</div><div class="su">' + esc(p[i].su) + '</div></div></div>';
    }
    if (!p.length) h += '<div class="nada">Nada pendiente</div>';
    h += '</div><div class="col c-videos"><div class="etq">Tus videos</div>';
    for (i = 0; i < v.length && i < 3; i++) {
      h += '<div class="vid"><div class="ti">' + esc(v[i].ti) + '</div><div class="pie"><div class="mini"' + (v[i].img ? ' style="background-image:url(\'' + esc(v[i].img) + '\')"' : '') +
          '></div><div class="su">' + thousands(v[i].vistas) + ' vistas' + (v[i].dur ? ' · ' + esc(v[i].dur) : '') +
          (v[i].hoy ? '<span class="up">▲ ' + thousands(v[i].hoy) + ' hoy</span>' : '') + '</div></div></div>';
    }
    if (!v.length) h += '<div class="nada">Todavía no llegan</div>';
    return h + '</div>';
  }
  /** One figure of his: where, how much of what, and the line under it. */
  function cifra(red, v, em, su, cls) {
    return '<div class="n ' + (cls || '') + (thousands(v).length + em.length > 24 ? ' larga' : '') + '"><div class="red">' + esc(red) + '</div><div class="v">' + thousands(v) + '<em>' + esc(em) + '</em></div><div class="d' +
        (/\bq\b/.test(cls || '') ? ' q' : '') + '">' + esc(su || '') + '</div></div>';
  }
  function paginaTuyo(d) {
    var i, r = d.redes || [], c = d.crecer || {}, y = c.ypp, po = c.portales || [], h = '<div class="col c-numeros"><div class="etq">Tus números</div><div class="nums">';
    for (i = 0; i < r.length && i < 6; i++) h += cifra(r[i].red, r[i].v, r[i].em, r[i].d, (r[i].oro ? 'oro ' : '') + (r[i].q ? 'q' : ''));
    h += '</div>' + (r.length ? '' : '<div class="nada">Todavía no llegan</div>') + '</div><div class="col c-crece">';
    if (y) {
      var pasos = [[y.subs, y.subsMeta, 'subs'], [y.horas, y.horasMeta, 'h de vista'], [y.shorts, y.shortsMeta, 'vistas de Shorts']];
      h += '<div class="etq">Camino al YPP</div><div class="ypp">';
      for (i = 0; i < 3; i++) {
        h += '<div><span>' + thousands(pasos[i][0]) + '<em>de ' + thousands(pasos[i][1]) + ' ' + pasos[i][2] + '</em></span>' + barra(pct(pasos[i][0], pasos[i][1]), 'b-crece') + '</div>';
      }
      h += '</div>';
    }
    if (po.length || c.web) h += '<div class="etq">Portales y web</div>';
    for (i = 0; i < po.length && i < 3; i++) h += portal(po[i].red, po[i].v, po[i].em + (po[i].d ? ' · ' + po[i].d : ''));
    if (c.web) h += portal('torohuar.dev', c.web.visitas, 'visitas' + (c.web.d ? ' · ' + c.web.d : ''));
    return h + '</div>';
  }
  function portal(red, v, em) {
    return '<div class="portal"><b>' + thousands(v) + '</b><div class="x"><div class="ti">' + esc(red) + '</div><div class="su">' + esc(em) + '</div></div></div>';
  }
  function irPagina(n) {
    pagina = n;
    var sin = diaData && diaData.reloj ? '' : ' sin-reloj';
    dia.lastChild.className = 'paginas en-' + n + sin;
    dia.firstChild.querySelector('.pgs').className = 'pgs' + sin;
    var ps = dia.firstChild.querySelectorAll('.pg');
    for (var i = 0; i < ps.length; i++) ps[i].className = 'pg' + (i === n ? ' on' : '');
  }

  /** ◀ ▶: the next page that way, over «Tu salud» when there is nothing of it. */
  function pasaPagina(d) {
    var n = pagina + d;
    if (n === 1 && !(diaData && diaData.reloj)) n += d;
    if (n >= 0 && n <= 3) irPagina(n);
  }

  /** Draws Tu día once, unseen, so its first opening doesn't stall: after the welcome and on coming back. */
  function prepaint() {
    if (!dia || diaOpen) return;
    dia.className = 'ab dia prepinta';
    setTimeout(function () { if (!diaOpen) dia.className = 'ab dia'; }, 2000);
  }
  /** Opens Tu día on a subject (todo: everything lit), or closes it (false). */
  function openDia(tema) {
    if (salud.caja) { cierraSalud(!tema); if (!tema) return; }
    clearTimeout(diaTimer);
    diaOpen = !!tema;
    if (tema && sheetOpen) closeSheet();
    if (tema && entradasOpen) closeEntradas();
    if (tema) {
      // Only what changes: rewriting the same title laid the whole sheet out again as it opened.
      var t = dia.firstChild.firstChild, title = 'Aurora · ' + TEMA[tema], cols = 'cols' + (tema === 'todo' ? '' : ' foco-' + tema);
      var cuerpo = SALA ? dia.lastChild : dia.lastChild.childNodes[2];
      if (!SALA) { cols = 'pagina p-dia ' + (tema === 'numeros' ? 'cols' : cols); irPagina(tema === 'todo' ? 0 : tema === 'numeros' ? 3 : 2); }
      if (t.textContent !== title) t.textContent = title;
      if (cuerpo.className !== cols) cuerpo.className = cols;
      diaTimer = setTimeout(function () { openDia(false); }, 40000);
    }
    dia.className = 'ab dia' + (tema ? ' abierta' : '');
    // The core flies to the corner and speaks from there, above the answer.
    var was = / responde\b/.test(nuc.className);
    nucClass('regresa', !tema && was);
    nucClass('responde', !!tema);
  }

  // MARK: - «Tu salud» in the living room, only while he asks for it (2026-12-26)
  //
  // The living room's feed never carries his health. When he taps the button on his phone or says it, the Razer's
  // watcher sends {aurora: 'salud', pase: ...}: a pass good only while it is shown, with which the page asks for it. The
  // sheet is the room's «Tu salud», built then and taken out of the page when it hides ({aurora: 'salud-no'}, ▲, Back, a
  // click, another app on top or SALUD_MAX); nothing of it is kept on the TV.
  var SALUD_MAX = 30 * 60000;
  var salud = {caja: null, pase: '', timer: 0, n: 0};

  function pideSalud(pase, resto, desde) {
    var my = ++salud.n;
    if (!SALA || !pase || !C.auroraFeed) return;
    // Over a film the page is still hidden for a moment after asking to come to the front. Reading it only once in sight
    // is also what tells the Razer it is really on screen (it takes the pass back at 18 s).
    if (document.hidden) {
      desde = desde || Date.now();
      if (Date.now() - desde < 18000) setTimeout(function () { if (my === salud.n) pideSalud(pase, resto, desde); }, 150);
      return;
    }
    get(C.auroraFeed.replace('sala.json', 'sala-salud.json') + '?t=' + Date.now(), function (j) {
      if (my !== salud.n) return;
      if (document.hidden) { if (j) sueltaPase(pase); return; }   // something else came on top meanwhile
      if (j && j.reloj) abreSalud(j.reloj, pase);
      else if (resto) setTimeout(function () { if (my === salud.n) pideSalud(pase, resto - 1); }, 1500);
    }, pase);
  }
  /** The Razer drops the pass, and the button on his phone says «Mostrar» again. */
  function sueltaPase(pase) {
    get(C.auroraFeed.replace('sala.json', 'sala-salud.json') + '?oculta=1', function () {}, pase);
  }
  function abreSalud(r, pase) {
    if (cocina && cocina.abierta()) cocina.cerrar();   // it would open behind it
    if (sheetOpen) closeSheet();
    if (entradasOpen) closeEntradas();
    if (reposo.on) reposar(false);
    if (diaOpen) openDia(false);
    salud.pase = pase;
    var caja = salud.caja = el('div', 'ab dia salud', root);
    caja.innerHTML = '<div class="tira"><span class="etq">Aurora · Tu salud</span><span class="meta">▲ ocultar</span></div>' +
        '<div class="paginas en-1"><div class="pagina p-reloj cols">' + paginaReloj(r) + '</div></div>';
    encajaDia(caja);
    diaOpen = true;
    salud.timer = setTimeout(function () { openDia(false); }, SALUD_MAX);
    caja.offsetWidth;   // its starting place, before it rises
    caja.className = 'ab dia salud abierta';
    nucClass('regresa', false);
    nucClass('responde', true);
  }
  /** Hides it and takes it out of the page; `vuelve`: the core goes back to the middle (Tu día isn't opening instead). */
  function cierraSalud(vuelve) {
    var caja = salud.caja;
    clearTimeout(salud.timer);
    sueltaPase(salud.pase);
    salud.caja = null;
    salud.pase = '';
    salud.n++;
    diaOpen = false;
    caja.className = 'ab dia salud';
    setTimeout(function () { if (caja.parentNode) caja.parentNode.removeChild(caja); }, 400);
    if (vuelve) { nucClass('regresa', true); nucClass('responde', false); }
  }

  // MARK: - Aurora wakes him up (room only, 2026-12-17)
  //
  // At the alarm the Razer turns the TV on and opens Aurora with `despertar`. First she calls him: the hour big, the
  // core breathing faster over a dawn, «¿Ya despertaste?» and the voice getting louder. A key of the remote is his
  // «yes»: then she tells him the day — the weather, what happened overnight, the news — each sentence written on the
  // screen as she says it, with a card of what it is about. Here only the drawing; ?despertar=1|2 shows it in a browser.

  var dz = null;
  function buildDespertar() {
    dz = el('div', 'ab despierta', root);
    dz.innerHTML = '<div class="alba"></div><div class="dz-llama"><div class="dz-hora"></div><div class="dz-saludo"></div>' +
        '<div class="dz-pide">¿Ya despertaste? &nbsp;Aprieta <b>OK</b></div></div>' +
        '<div class="dz-habla"><div class="dz-tema"></div><div class="dz-frase"></div><div class="dz-ficha"></div></div><div class="dz-temas"></div>';
  }
  /** fase 1: calling him; fase 2: telling him the day, on sentence `n` of `dice` (with its subject and card). */
  function despertar(fase, plan, n) {
    if (!dz) buildDespertar();
    var h = new Date();
    dz.querySelector('.dz-hora').textContent = plan.hora || (two(h.getHours()) + ':' + two(h.getMinutes()));
    dz.querySelector('.dz-saludo').innerHTML = 'Buenos días, <b>' + esc(forma.n) + '</b>';
    var t = plan.temas[n] || plan.temas[0], dots = '';
    for (var i = 0; i < plan.temas.length; i++) dots += '<i class="' + (i < n ? 'ya' : i === n ? 'on' : '') + '"></i>';
    dz.querySelector('.dz-tema').textContent = t.tema;
    dz.querySelector('.dz-tema').className = 'dz-tema' + (t.urge ? ' urge' : '');
    dz.querySelector('.dz-frase').className = 'dz-frase' + (t.partes && t.partes.join(' ').length > 200 ? ' larga' : '');
    dz.querySelector('.dz-frase').innerHTML = t.frase;
    dz.querySelector('.dz-ficha').innerHTML = t.ficha || '';
    dz.querySelector('.dz-temas').innerHTML = dots;
    if (fase === 2) Texto.cabe(dz.querySelector('.dz-habla'), {alto: 800, piso: 32, ancha: 25});
    dz.className = 'ab despierta ve f' + fase;
    var html = document.documentElement;
    html.className = html.className.replace(/ despertando/g, '') + ' despertando';
    nucClass('responde', fase === 2);
  }

  // The Razer writes the whole morning (servidor/tv-datos/manana_tv.py in ToroHuar's Aurora): subjects, sentences and
  // cards. Here they are only drawn and said, so new words need no new app. Without it, mananaDe tells the day.
  var FASE_COL = {profundo: '#4d63e0', rem: '#93abff', ligero: '#3f8fb8', dormido: '#3f8fb8', despierto: '#ffd88f'},
      FASE_ALTO = {profundo: 92, rem: 64, ligero: 44, dormido: 44, despierto: 20};
  function anilloSueno(a) {
    function punto(v) { var w = v / 100 * 2 * Math.PI - Math.PI / 2; return (84 * Math.cos(w)).toFixed(1) + ' ' + (84 * Math.sin(w)).toFixed(1); }
    function arco(de, a, col) {
      a = Math.min(a, de + 99.9);
      return a - de < .5 ? '' : '<path d="M' + punto(de) + ' A84 84 0 ' + (a - de > 50 ? 1 : 0) + ' 1 ' + punto(a) + '" stroke="' + col + '" stroke-width="13" fill="none"/>';
    }
    var p = a.partes, arcos = p ? arco(0, p[0], '#93abff') + arco(50.8, 50 + p[1] - .8, '#4fd8ff') + arco(80.8, 80 + p[2] - .8, '#ffd88f') : arco(0, a.v, '#93abff');
    return '<svg class="an" viewBox="-100 -100 200 200"><circle r="84" fill="none" stroke="rgba(79,216,255,.13)" stroke-width="13"/>' + arcos +
        '<text y="17" text-anchor="middle" font-family="Michroma" font-size="46" fill="#f6fcff">' + (+a.v) + '</text></svg>';
  }
  function nocheDibujo(n) {
    var x = 0, sv = '', fas = '', i, f;
    for (i = 0; i < n.fases.length; i++) {
      f = n.fases[i];
      sv += '<rect x="' + x + '" y="' + (96 - FASE_ALTO[f[0]]) + '" width="' + Math.max(1, f[1] - .8) + '" height="' + FASE_ALTO[f[0]] + '" fill="' + FASE_COL[f[0]] + '"/>';
      x += f[1];
    }
    for (i = 0; i < n.partes.length; i++) fas += '<span><i style="background:' + FASE_COL[n.partes[i].f] + '"></i>' + esc(n.partes[i].ti + ' ' + n.partes[i].v) + '</span>';
    return '<div class="nch"><svg viewBox="0 0 ' + Math.max(1, x) + ' 98" preserveAspectRatio="none">' + sv + '</svg><div class="ley"><span>' + esc(n.de) + '</span><span>' +
        esc(n.a) + '</span></div><div class="fas">' + fas + '</div></div>';
  }
  function fichaRazer(t) {
    var h = '', i, f = t.fichas || [];
    if (t.anillo || t.noche) h = '<div class="clima">' + (t.anillo ? anilloSueno(t.anillo) : '') + (t.noche ? nocheDibujo(t.noche) : '') + '</div>';
    if (f.length) {
      h += '<div class="clima' + (f.length > 3 ? ' g4' : '') + (t.clave === 'pagos' ? ' pagos' : '') + '">';
      for (i = 0; i < f.length; i++) h += '<div class="t ' + esc(f[i].c || '') + '">' + esc(f[i].v).replace('°', '<span class="gr">°</span>').replace('%', '<span class="pc">%</span>') + '<em>' + esc(f[i].em) + '</em></div>';
      h += '</div>';
    }
    return h + (t.nota ? '<div class="nota">' + esc(t.nota) + '</div>' : '');
  }
  function temaRazer(t) {
    return {clave: t.clave, falta: !!t.falta, tema: t.tema, urge: !!t.urge, partes: t.partes.slice(), intro: t.intro, noti: t.noti, ficha: fichaRazer(t)};
  }
  var HORAS = ['las doce', 'la una', 'las dos', 'las tres', 'las cuatro', 'las cinco', 'las seis', 'las siete', 'las ocho', 'las nueve', 'las diez', 'las once'];
  function sonLas() {
    var h = new Date(), m = h.getMinutes(), n = HORAS[h.getHours() % 12];
    return (n === 'la una' ? 'Es ' : 'Son ') + n + (m === 0 ? '' : m === 15 ? ' y cuarto' : m === 30 ? ' y media' : ' y ' + m) + '.';
  }
  /** The Razer's morning if it is today's, else null. */
  function mananaRazer(d) {
    var m = d && d.manana, h = new Date(), temas = [], i;
    if (!m || m.dia !== h.getFullYear() + '-' + two(h.getMonth() + 1) + '-' + two(h.getDate()) || !m.temas.length) return null;
    for (i = 0; i < m.temas.length; i++) temas.push(temaRazer(m.temas[i]));
    temas[0].partes.unshift(sonLas());
    return {temas: temas, nunca: temaRazer(m.nunca)};
  }
  /**
   * The night arrived while she was already talking (his iPhone sends it once unlocked): she tells it next. Before the
   * last subject, if it still hasn't come, she says so once and invents nothing.
   */
  function mananaLlega(alFinal) {
    var p = manana.plan, nueva, i, sueno = null, cuerpo = null, hay = -1;
    if (!p || !p.nunca || p.sueno) return;
    for (i = 0; i <= manana.n && i < p.temas.length; i++) if (p.temas[i].clave === 'sueno') { if (!p.temas[i].falta) return; hay = i; }
    if (hay < 0) return;   // not told yet: mananaSigue takes the newest when its turn comes
    nueva = mananaRazer(feed);
    for (i = 0; nueva && i < nueva.temas.length; i++) {
      if (nueva.temas[i].clave === 'sueno' && !nueva.temas[i].falta) sueno = nueva.temas[i];
      if (nueva.temas[i].clave === 'cuerpo') cuerpo = nueva.temas[i];
    }
    if (sueno) {
      sueno.partes.unshift('Ya me llegó tu noche.');
      p.temas.splice(manana.n + 1, 0, sueno);
      for (i = manana.n + 2; i < p.temas.length; i++) if (p.temas[i].clave === 'cuerpo') p.temas.splice(i--, 1);
      if (cuerpo) p.temas.splice(manana.n + 2, 0, cuerpo);
      p.sueno = true;
    } else if (alFinal) {
      p.temas.splice(manana.n + 1, 0, p.nunca);
      p.sueno = true;
    }
  }
  /** On to the next subject; the night and his body, with the newest there is at that moment. */
  function mananaPasa() {
    var p = manana.plan, i, nueva;
    mananaLlega(manana.n === p.temas.length - 2);
    manana.n++; manana.parte = 0;
    var t = p.temas[manana.n];
    if (!t) return false;
    if (p.nunca && !p.sueno && (t.clave === 'sueno' || t.clave === 'cuerpo')) {
      nueva = mananaRazer(feed);
      for (i = 0; nueva && i < nueva.temas.length; i++) if (nueva.temas[i].clave === t.clave) p.temas[manana.n] = nueva.temas[i];
    }
    return true;
  }

  /** A sample morning for the browser (?despertar=1|2&n=0..4). */
  function mananaMuestra() {
    return {hora: '08:30', temas: [
      {tema: 'Buenos días', frase: '<span class="dicho">Buenos días, ToroHuar.</span> Son las ocho y media.'},
      {tema: 'Clima · Lima', frase: '<span class="dicho">En Lima hay 19 grados</span> y llega a 25 en la tarde, con sol después del mediodía.',
        ficha: '<div class="clima"><div class="t">19<i class="gr">°</i><em>ahora</em></div><div class="curso"><div class="barra b-sol"><i style="width:100%"></i><u style="left:8%"></u></div>' +
          '<div class="leyenda"><span>8 a. m. · 19°</span><span>3 p. m. · 25°</span><span>10 p. m. · 20°</span></div></div><div class="t">25<i class="gr">°</i><em>máxima</em></div></div>'},
      {tema: 'Mientras dormías', frase: '<span class="dicho">Tu juego sumó 26 visitas en itch</span> durante la noche.',
        ficha: '<div class="clima"><div class="t oro">+26<em>visitas en itch</em></div><div class="t">4,992<em>en total</em></div><div class="t">316<em>descargas</em></div></div>'},
      {tema: 'Radar · Juegos', frase: '<span class="dicho">Un estudio de Arequipa</span> abre su demo en Steam.'},
      {tema: 'Para hoy', frase: '<span class="dicho">Te toca subir la versión 8.08 a Playgama.</span> ¿Empezamos?'}]};
  }

  // MARK: - The real morning: the alarm (Despertar.java) opened Aurora
  //
  // She calls him with her own recorded voice (sonido/voz, Tony 2026-12-17: mixed for now), starting at a medium
  // volume and asking again every minute a bit louder, for 10 minutes; then she gives the volume back and leaves the
  // screen. Any key is his «yes»: she tells him the day in the TV's own voice (what changes every day), each sentence
  // lit on the screen as it is said, and gives the volume back at the end. Right/OK skips a subject, Back ends it.

  var manana = {on: false, fase: 0, plan: null, wx: null, wxT: 0, feedT: 0, n: 0, parte: 0, vol0: -1, vol: 0, intento: 0, timer: 0, audio: null, gen: 0};
  var VOL_INICIO = 35, VOL_PASO = 6, VOL_TOPE = 90, INTENTOS = 10;

  function andro(m) { var A = window.FmtvAndroid; return A && typeof A[m] === 'function' ? A : null; }
  function volumenA(p) { var A = andro('volumenA'); if (A) try { A.volumenA(Math.round(p)); } catch (e) {} }
  /** The hour the alarm has today ('HH:mm'), '' if none: he changes it with a sentence (AlarmaRazer in the app). */
  function alarmaHoy() { var A = andro('alarmaHoy'); try { return A ? String(A.alarmaHoy()) : ''; } catch (e) { return ''; } }
  /**
   * What she will say, made ahead by the TV's voice while she calls him: after «ahora te leo» she went silent for 10 to
   * 15 s (2026-12-27), the time that voice took to start. Again each time something new comes.
   */
  function mananaPrepara() {
    var A = andro('prepara'), planes = [manana.plan, mananaRazer(feed)], todo = [], i, j, k, t, s;
    if (!A || !manana.on) return;
    for (i = 0; i < 2; i++) for (j = 0; planes[i] && j < planes[i].temas.length; j++) {
      if (i === 0 && j < manana.n) continue;
      t = planes[i].temas[j].partes;
      for (k = 0; k < t.length; k++) if (todo.indexOf(t[k]) < 0) todo.push(t[k]);
    }
    s = JSON.stringify(todo);
    if (s === manana.listas) return;
    manana.listas = s;
    try { A.prepara(s); } catch (e) {}
  }
  /** One of her recorded sentences (sonido/voz/<id>.wav), then fn. */
  function vozGrabada(id, fn) {
    var g = manana.gen, a = new Audio('sonido/voz/' + id + '.wav'), done = false;
    function fin() { if (done) return; done = true; if (fn && g === manana.gen) fn(); }
    a.onended = a.onerror = fin;
    manana.audio = a;
    try { var p = a.play(); if (p && p.catch) p.catch(fin); } catch (e) { fin(); }
  }
  // The TV's voice: FmtvAndroid.habla(text, id) answers through AuroraVoz.listo(id, ok). In a browser, a pause as long
  // as the sentence would take.
  var vozTV = {n: 0, cb: {}};
  window.AuroraVoz = {listo: function (id, ok) { var f = vozTV.cb[id]; delete vozTV.cb[id]; if (f) f(ok); }};
  function hablaTV(texto, fn) {
    var g = manana.gen, A = andro('habla'), leer = 1200 + texto.length * 62, veces = 0;
    function fin() { if (g === manana.gen) fn(); }
    if (!A) { manana.timer = setTimeout(fin, leer); return; }
    // A sentence the voice could not say is tried twice more; if it still can't, it stays on screen long enough to read.
    // The clock is for an engine that never answers.
    (function di() {
      var id = ++vozTV.n, hecho = false;
      function listo(ok) {
        if (hecho || g !== manana.gen) return;
        hecho = true;
        delete vozTV.cb[id];
        clearTimeout(manana.timer);
        if (ok !== false) fin();
        else if (++veces < 3) manana.timer = setTimeout(di, 700);
        else manana.timer = setTimeout(fin, leer);
      }
      vozTV.cb[id] = listo;
      manana.timer = setTimeout(function () { var B = andro('calla'); if (B) try { B.calla(); } catch (e) {} listo(false); }, 7000 + leer * 1.6);
      try { A.habla(texto, id); } catch (e) { listo(false); }
    })();
  }
  /** While cooking: the TV's minimum volume first, and what it was afterwards (volumen.js, on lima/aurora-volumen; without it, straight on). */
  var suena = false;
  function seOye(fn) { suena = true; if (window.Volumen) window.Volumen.antes(fn); else fn(); }
  function yaSono() { if (suena && window.Volumen) window.Volumen.despues(); suena = false; }
  function callar() {
    manana.gen++;
    yaSono();
    clearTimeout(manana.timer);
    if (manana.audio) { try { manana.audio.pause(); } catch (e) {} manana.audio = null; }
    var A = andro('calla');
    if (A) try { A.calla(); } catch (e) {}
    vozTV.cb = {};
  }

  var DIA_LARGO = {lun: 'lunes', mar: 'martes', 'mié': 'miércoles', jue: 'jueves', vie: 'viernes', 'sáb': 'sábado', dom: 'domingo'};
  /** «dom 20» → «domingo 20», as it is said. */
  function faltan(n) { return n <= 0 ? 'Es hoy' : n === 1 ? 'Es mañana' : 'Faltan ' + n + ' días'; }
  function diaEntero(t) { var w = String(t || '').split(' '); if (DIA_LARGO[w[0]]) w[0] = DIA_LARGO[w[0]]; return w.join(' '); }
  /** What she tells him, from the feed and the day's forecast: [{tema, partes: [sentence], ficha}]. */
  function mananaDe(d, wx) {
    var temas = [], i, s;
    function limpio(t) {   // as it is said: no marks, no units in letters
      return String(t || '').replace(/\*\*/g, '').replace(/~/g, '').replace(/ · /g, ', ').replace(/…$/, '')
          .replace(/(\d) ?kcal/g, '$1 calorías').replace(/(\d) ?g de /g, '$1 gramos de ').trim();
    }
    if (wx && wx.daily && wx.current) {
      var ahora = Math.round(wx.current.temperature_2m), max = Math.round(wx.daily.temperature_2m_max[0]),
          lluvia = (wx.daily.precipitation_probability_max || [])[0], cielo = sky(wx.daily.weather_code[0], true);
      var partes = ['En ' + (C.city || 'Lima') + ' hay ' + ahora + ' grados.', 'Hoy llega a ' + max + ' grados' + (cielo ? ', con ' + cielo : '') + '.'];
      if (lluvia >= 40) partes.push('Hay ' + lluvia + ' por ciento de probabilidad de lluvia.');
      var hs = (wx.hourly && wx.hourly.temperature_2m) || [], ley = '';
      for (i = 9; i <= 21; i += 6) if (hs[i] != null) ley += '<span>' + (i > 12 ? i - 12 + ' p. m.' : i + ' a. m.') + ' · ' + Math.round(hs[i]) + '°</span>';
      temas.push({tema: 'Clima · ' + (C.city || 'Lima'), partes: partes,
        ficha: '<div class="clima"><div class="t">' + ahora + '<i class="gr">°</i><em>ahora</em></div><div class="curso"><div class="barra b-sol"><i style="width:100%"></i></div>' +
          '<div class="leyenda">' + ley + '</div></div><div class="t">' + max + '<i class="gr">°</i><em>máxima</em></div></div>'});
    }
    // Overnight: what moved since midnight in his networks and games.
    var rs = d.redes || [], movio = [], fichas = '';
    for (i = 0; i < rs.length; i++) {
      var m = /^\+(\d+) hoy/.exec(rs[i].d || '');
      if (m && +m[1] > 0) { movio.push(m[1] + ' ' + rs[i].em + ' en ' + rs[i].red); fichas += '<div class="t oro">+' + m[1] + '<em>' + esc(rs[i].em) + ' · ' + esc(rs[i].red) + '</em></div>'; }
    }
    var it = (d.itch && d.itch.items) || [], mejor = null;
    for (i = 0; i < it.length; i++) if (it[i].hoy > 0 && (!mejor || it[i].hoy > mejor.hoy)) mejor = it[i];
    s = movio.length ? ['Mientras dormías sumaste ' + movio.slice(0, 2).join(' y ') + '.'] : ['Anoche todo estuvo tranquilo en tus redes.'];
    if (mejor) s.push(mejor.ti.replace(/ — .*/, '') + ' fue el que más se movió.');
    temas.push({tema: 'Mientras dormías', partes: s, ficha: fichas ? '<div class="clima">' + fichas + '</div>' : ''});
    // The news: the first two.
    var nn = (d.noticias && d.noticias.items) || [];
    if (nn.length) {
      s = ['En las noticias: ' + limpio(nn[0].ti) + '.'];
      if (nn[1]) s.push('Y también: ' + limpio(nn[1].ti) + '.');
      temas.push({tema: (nn[0].k || 'Noticias').split(' · ')[0], partes: s});
    }
    // His body: the day of the plan, the way to the goal, what comes first.
    var sa = d.salud;
    if (sa && sa.peso && sa.peso.actual) {
      var falta = sa.peso.actual - sa.peso.meta;
      s = [(sa.dia ? sa.dia.split(' · ')[0].replace('Día', 'Hoy es el día') + ' de tu plan.' : '') +
           (falta > 0 ? ' Te faltan ' + kg(falta) + ' kilos para la meta.' : ' Ya estás en tu meta.')];
      var ln = sa.linea || [];
      for (i = 0; i < ln.length; i++) if (!ln[i].hecho) { s.push('Lo primero: ' + limpio(ln[i].ti) + (ln[i].de ? ', ' + limpio(ln[i].de) : '') + '.'); break; }
      temas.push({tema: 'Tu cuerpo', partes: s, ficha: '<div class="clima"><div class="t">' + kg(sa.peso.actual) + '<em>kg hoy</em></div>' +
        '<div class="curso">' + barra(avancePeso(sa.peso), 'b-salud') + '<div class="leyenda"><span>' + avancePeso(sa.peso) + ' % del camino</span><span>' +
        esc(sa.peso.metaFecha || '') + '</span></div></div><div class="t">' + kg(sa.peso.meta) + '<em>meta</em></div></div>'});
    }
    // Payments that are late or 3 days away get their own subject, right after the weather, and Aurora insists
    // (he asked for it «more aggressively», 17-12). Never an amount.
    var pg = (d.dinero && d.dinero.pagos) || [], ojo = [], fichaPago = '';
    for (i = 0; i < pg.length; i++) {
      if (pg[i].estado !== 'atrasado' && pg[i].estado !== 'urgente') continue;
      var cual = pg[i].ti.toLowerCase();
      ojo.push(pg[i].estado === 'atrasado' ? 'Ojo: ' + cual + ' ya está atrasado. Págalo hoy, no lo dejes más.' :
          'El ' + diaEntero(pg[i].cuando) + ' vence ' + cual + '. ' + faltan(pg[i].dias) + ', no te olvides de pagarlo.');
      fichaPago += '<div class="t">' + (pg[i].estado === 'atrasado' ? '!' : pg[i].dias) + '<em>' + esc(pg[i].estado === 'atrasado' ? 'atrasado' : pg[i].dias === 1 ? 'día' : 'días') + ' · ' + esc(pg[i].ti) + '</em></div>';
    }
    if (ojo.length) {
      ojo.unshift('Oye, ToroHuar, esto es importante.');
      temas.splice(wx && wx.daily && wx.current ? 1 : 0, 0, {tema: 'No te olvides', urge: true, partes: ojo, ficha: '<div class="clima pagos">' + fichaPago + '</div>'});
    }
    // For today: what Baton says is his, and a payment within the week (never an amount).
    s = [];
    if (d.dice) s.push(limpio(d.dice));
    for (i = 0; i < pg.length; i++) if (pg[i].estado === 'pronto') { s.push('Y recuerda: ' + pg[i].ti.toLowerCase() + ' vence el ' + diaEntero(pg[i].cuando) + '.'); break; }
    if (s.length) temas.push({tema: 'Para hoy', partes: s});
    return {temas: temas};
  }
  /** A subject's words with its sentences lit up to `hasta`: in a paragraph, or one under the other with where each is from. */
  function fraseDe(t, hasta) {
    var h = '', i, de = t.partes.length - (t.noti || []).length;
    if (t.noti && de >= 0 && (t.clave.indexOf('noticias') === 0 || t.intro)) {
      if (t.intro) h = '<span class="dicho">' + esc(t.intro) + '</span>';
      for (i = 0; i < t.noti.length; i++) h += '<div class="nt' + (i + de <= hasta ? ' ya' : '') + '"><u>' + esc(t.noti[i][0]) + '</u>' +
          '<span class="' + (i + de <= hasta ? 'dicho' : '') + '">' + esc(t.noti[i][1]) + '</span></div>';
      return h;
    }
    for (i = 0; i < t.partes.length; i++) h += (i ? ' ' : '') + '<span class="' + (i <= hasta ? 'dicho' : '') + '">' + esc(t.partes[i]) + '</span>';
    return h;
  }
  /** The screen for subject n with its first sentences lit. */
  function mananaPinta(cambia) {
    var p = manana.plan, t = p.temas[manana.n];
    if (!t) return;
    t.frase = fraseDe(t, manana.parte);
    if (!cambia) { despertar(2, p, manana.n); return; }
    var hb = dz.querySelector('.dz-habla');
    toggleClass(hb, 'cambia', true);   // out, new words, back in: never a cut
    manana.timer = setTimeout(function () { despertar(2, p, manana.n); toggleClass(hb, 'cambia', false); }, 380);
  }
  function mananaSigue() {
    var p = manana.plan, t = p.temas[manana.n], g = manana.gen;
    if (!t) { mananaCierra(); return; }
    hablaTV(t.partes[manana.parte], function () {
      if (g !== manana.gen) return;
      if (++manana.parte < t.partes.length) { mananaPinta(false); mananaSigue(); return; }
      if (!mananaPasa()) { mananaCierra(); return; }
      mananaPinta(true);
      manana.timer = setTimeout(mananaSigue, 450);
    });
  }
  function mananaCierra() {
    vozGrabada('cierra', function () { manana.timer = setTimeout(mananaFin, 1600); });
  }
  /** Over: the volume as it was, her screen fades away and the home stays. */
  function mananaFin() {
    callar();
    if (manana.vol0 >= 0) volumenA(manana.vol0);
    clearInterval(manana.feedT);
    manana.on = false; manana.fase = 0;
    if (dz) dz.className = 'ab despierta';
    var html = document.documentElement;
    html.className = html.className.replace(/ despertando/g, '');
    nucClass('responde', false);
  }
  /** Calling: every minute «¿Ya despertaste?», louder; after INTENTOS the volume goes back and the screen stays. */
  function mananaLlama() {
    if (manana.fase !== 1) return;
    if (manana.intento >= INTENTOS) { if (manana.vol0 >= 0) volumenA(manana.vol0); return; }
    despertar(1, {temas: [{tema: '', frase: ''}]}, 0);   // the hour on screen keeps up
    manana.vol = Math.min(VOL_TOPE, VOL_INICIO + manana.intento * VOL_PASO);
    volumenA(Math.max(manana.vol, manana.vol0, Volumen.minimo()));
    vozGrabada(manana.intento ? 'pide-' + ((manana.intento - 1) % 4 + 1) : (alarmaHoy() === '10:00' && new Date().getHours() === 10 ? 'llama-diez' : 'llama'));
    manana.intento++;
    manana.timer = setTimeout(mananaLlama, 60000);
  }
  /** What is newest now: he may have taken minutes to answer. */
  function mananaPlan() {
    manana.plan = mananaRazer(feed) || mananaDe(feed || {}, manana.wx);
    mananaPrepara();
    return manana.plan.temas.length > 0;
  }
  /** After «ahora te leo»: with what came since the alarm rang; if he answered so soon that it hasn't, up to 3 s more for it. */
  function mananaEmpieza(ms) {
    if (feedAt < manana.desde && ms < 3000) {
      if (!ms) loadFeed();
      manana.timer = setTimeout(function () { mananaEmpieza(ms + 250); }, 250);
      return;
    }
    if (mananaPlan()) mananaPinta(false);
    mananaSigue();
  }
  /** A key while she is there. */
  function mananaTecla(k) {
    var K = TV.keys;
    if (manana.fase === 1) {   // his «yes»
      callar();
      manana.fase = 2; manana.n = 0; manana.parte = 0;
      volumenA(Math.max(manana.vol0, Math.min(manana.vol || VOL_INICIO, 60), Volumen.minimo()));
      clearTimeout(manana.wxT);
      if (!mananaPlan()) { mananaFin(); return; }
      mananaPinta(false);
      vozGrabada('entra', function () { manana.timer = setTimeout(function () { mananaEmpieza(0); }, 150); });
    } else if (k === K.back || k === 27 || k === 8) {
      mananaFin();
    } else if (k === K.right || k === K.ok) {   // the next subject
      callar();
      if (!mananaPasa()) { mananaCierra(); return; }
      mananaPinta(true);
      manana.timer = setTimeout(mananaSigue, 700);
    }
  }
  /** The alarm: the finished home under her, then she calls. */
  function despiertaReal() {
    if (SALA) return;
    if (manana.on) mananaFin();   // one left open (the TV went off, or lost power, while she talked) never blocks the next
    despierto();
    callar();
    Volumen.suelta();   // a greeting may still hold it: the alarm keeps, and gives back, the real one
    var A = andro('volumen');
    manana.on = true; manana.fase = 1; manana.intento = 0; manana.n = 0; manana.parte = 0; manana.wx = null;
    manana.vol0 = A ? A.volumen() : -1;
    appear();
    mananaLlama();
    // While she calls, the day's forecast and the latest feed. The TV just woke and its Wi-Fi takes a few seconds:
    // the forecast is asked again every 20 s until it comes (on 2026-12-17 the first ask found no network).
    var lat = C.latitude || '-12.0464', lon = C.longitude || '-77.0428', intentos = 0;
    (function pronostico() {
      get('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,weather_code' +
          '&daily=temperature_2m_max,precipitation_probability_max,weather_code&hourly=temperature_2m&forecast_days=1&timezone=auto',
          function (wx) {
            if (wx && wx.daily) manana.wx = wx;
            else if (manana.fase === 1 && ++intentos < 15) manana.wxT = setTimeout(pronostico, 20000);
          });
    })();
    // The feed too, every 4 s until one made after the alarm comes; then every 30 s: his night comes when he unlocks his iPhone.
    manana.desde = Date.now(); manana.plan = null; manana.listas = '';
    mananaPrepara();
    loadFeed();
    clearInterval(manana.feedT);
    var vez = 0;
    manana.feedT = setInterval(function () { if (feedAt < manana.desde || ++vez % 7 === 0) loadFeed(); }, 4000);
  }
  window.AuroraDespierta = function () { var A = andro('despertar'); if (A && A.despertar()) despiertaReal(); };

  // MARK: - Voice: the mic button of the Magic Remote
  //
  // LG's voice framework hands what is said to the app in front when the app registers as its foreground interactor
  // (luna voiceconductor, tried on this LG 2026-12-11: the web page itself gets no microphone, getUserMedia finds none).
  // When the mic is pressed LG asks for our context: we offer the subjects Aurora can answer and the row's apps, and
  // the core starts listening. If LG matches one, Aurora answers. Every event is kept in localStorage (aurora.voz) to
  // see on the TV what LG really sends.

  var VC = 'luna://com.webos.service.voiceconductor/interactor/';
  var FRASES = [
    ['fuerte', ['habla más fuerte', 'más fuerte', 'speak louder', 'louder']],
    ['bajo', ['habla más bajo', 'más bajo', 'speak softer', 'speak lower', 'quieter']],
    ['noticias', ['más noticias', 'noticias', 'dame más noticias', 'qué pasa en el mundo', 'qué hay de nuevo']],
    ['pendientes', ['pendientes', 'mis pendientes', 'qué me toca', 'qué tengo que hacer']],
    ['videos', ['mis videos', 'videos', 'cómo van mis videos']],
    ['numeros', ['mis números', 'cómo van las redes', 'redes', 'números']],
    ['todo', ['mi día', 'tu día', 'resumen', 'aurora', 'cómo va todo']]
  ];
  var vozBridge = null, vozTimer = 0, vozLog = [];

  function luna(method, params, cb) {
    if (!window.PalmServiceBridge) return null;
    var b = new PalmServiceBridge();
    b.onservicecallback = function (s) { var j = {}; try { j = JSON.parse(s); } catch (e) {} if (cb) cb(j); };
    b.call(VC + method, JSON.stringify(params));
    return b;
  }
  function keepVoz(j) {
    vozLog.push({t: Date.now(), j: j});
    if (vozLog.length > 20) vozLog.shift();
    try { localStorage.setItem('aurora.voz', JSON.stringify(vozLog)); } catch (e) {}
  }
  function startVoice() {
    vozBridge = luna('register', {type: 'foreground', subscribe: true}, function (j) {
      keepVoz(j);
      if (j.command === 'setContext') {
        listening(true);
        var items = [], i, k;
        for (i = 0; i < FRASES.length; i++) for (k = 0; k < FRASES[i][1].length; k++) items.push({itemId: FRASES[i][0] + '|' + k, title: FRASES[i][1][k]});
        for (i = 0; i < row.length; i++) items.push({itemId: 'app|' + i, title: row[i].a.kind === 'todas' ? 'todas las apps' : capText(row[i].a).toLowerCase()});
        luna('setContext', {voiceTicket: j.voiceTicket, inAppIntents: [{intent: 'Select', items: items}]}, keepVoz);
      } else if (j.command === 'performAction') {
        var a = j.action || {}, id = String(a.itemId || ''), ok = true;
        if (/^app\|/.test(id) && row[+id.slice(4)]) open(row[+id.slice(4)].a);
        else if (id) answer(id.split('|')[0]);
        else ok = heard(String(a.value || a.text || j.text || ''));
        luna('reportActionResult', {voiceTicket: j.voiceTicket, result: ok}, keepVoz);
        listening(false);
      }
    });
  }
  /** Free words, if LG ever sends them: the subject whose phrases they contain. */
  function heard(text) {
    text = text.toLowerCase();
    for (var i = 0; i < FRASES.length; i++) for (var k = 0; k < FRASES[i][1].length; k++) {
      if (text && text.indexOf(FRASES[i][1][k]) >= 0) { answer(FRASES[i][0]); return true; }
    }
    return false;
  }
  /** Listening: the core lights white and beats fast until LG has heard (or gives up). */
  function listening(on) {
    clearTimeout(vozTimer);
    moods.voz.className = 'tinte' + (on ? ' ve escucha' : '');
    if (on) { onda(VOZ); vozTimer = setTimeout(function () { listening(false); }, 9000); }
  }
  function answer(tema) {
    if (tema === 'fuerte' || tema === 'bajo') {   // the sound at the new volume is the answer
      onda(VOZ);
      Volumen[tema === 'fuerte' ? 'mas' : 'menos'](function () { panelSound(tono.abrir); });
      return;
    }
    if (!TEMA[tema]) return;
    onda(VOZ); onda(HOLO, 260);
    setTimeout(function () { openDia(tema); panelSound(tono.abrir); }, 420);
  }

  // MARK: - Panels

  var paneles = el('div', '', root);
  var COLX = SALA ? 84 : 1262;

  /** The chamfered outline (k: the chamfer) and its corner marks; `bright` for the focused tile. */
  function outline(svg, W, H, k, bright) {
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    var c = bright ? 'rgba(79,216,255,.95)' : 'rgba(79,216,255,.42)';
    var x = '<path d="M' + k + ' .5 H' + (W - 0.5) + ' V' + (H - k) + ' L' + (W - k) + ' ' + (H - 0.5) + ' H.5 V' + k +
        ' Z" fill="none" stroke="' + c + '" stroke-width="' + (bright ? 2 : 1) + '"/>';
    var m = bright ? 26 : 16, o = bright ? 9 : 0;
    x += '<path d="M' + (W - m) + ' ' + (-o) + ' H' + (W + o) + ' V' + (m - o) + '" fill="none" stroke="#bfefff" stroke-width="2"/>';
    x += '<path d="M' + (-o) + ' ' + (H - m + o) + ' V' + (H + o) + ' H' + (m - o) + '" fill="none" stroke="#bfefff" stroke-width="2"/>';
    if (bright) {
      x += '<path d="M' + (k + 6) + ' ' + (-o) + ' L' + (-o) + ' ' + (k + 6) + '" stroke="#bfefff" stroke-width="2"/>' +
          '<path d="M' + (W + o) + ' ' + (H - k - 6) + ' L' + (W - k - 6) + ' ' + (H + o) + '" stroke="#bfefff" stroke-width="2"/>';
    }
    svg.innerHTML = x;
  }
  function svgIn(parent, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', cls);
    parent.appendChild(s);
    return s;
  }

  function panel(top, cls, title, meta, html) {
    var p = el('section', 'ab panel sube ' + cls, paneles);
    at(p, COLX, top);
    el('div', 'fondo', p);
    var s = svgIn(p, 'borde');
    var c = el('div', 'c', p);
    c.innerHTML = '<div class="cab-p"><span class="etq">' + esc(title) + '</span><span class="meta">' + esc(meta || '') + '</span></div>' + html;
    outline(s, p.offsetWidth, p.offsetHeight, 22, false);
    return top + p.offsetHeight + 14;
  }

  var CHIP = {hoy: ['r', 'r', 'PARA HOY'], toca: ['', 'h', 'TE TOCA'], afuera: ['a', 'a', 'ESPERA AFUERA']};

  function renderPanels(d) {
    paneles.innerHTML = '';
    var y = 226, i, h;
    if (d.pendientes && d.pendientes.items && d.pendientes.items.length) {
      h = '';
      for (i = 0; i < d.pendientes.items.length && i < 3; i++) {
        var p = d.pendientes.items[i], k = CHIP[p.tipo] || CHIP.toca;
        h += '<div class="pend"><span class="m ' + k[0] + '"></span><div class="x"><div class="ti">' + esc(p.ti) +
            '</div><div class="su"><span>' + esc(p.su) + '</span><span class="chip ' + k[1] + '">' + k[2] + '</span></div></div></div>';
      }
      y = panel(y, 'p-pend', 'Pendientes', d.pendientes.meta, h);
    }
    if (d.videos && d.videos.items && d.videos.items.length) {
      h = '';
      for (i = 0; i < d.videos.items.length && i < 2; i++) {
        var v = d.videos.items[i];
        h += '<div class="vid"><div class="mini"' + (v.img ? ' style="background-image:url(\'' + esc(v.img) + '\')"' : '') +
            '><b>' + esc(v.dur || '') + '</b></div><div class="x"><div class="ti">' + esc(v.ti) + '</div><div class="su">' +
            thousands(v.vistas) + ' vistas' + (v.hoy ? '<span class="up">▲ ' + thousands(v.hoy) + ' hoy</span>' : '') + '</div></div></div>';
      }
      y = panel(y, 'p-redes', 'Tus videos', d.videos.meta, h);
    }
    if (d.noticias && d.noticias.items && d.noticias.items.length) {
      h = '';
      for (i = 0; i < d.noticias.items.length && i < 2; i++) {
        var n = d.noticias.items[i];
        h += '<div class="noti"><div class="k' + (n.mp ? ' mp' : '') + '">' + esc(n.k) + '</div><div class="ti">' + esc(n.ti) + '</div></div>';
      }
      panel(y, 'p-radar', 'Noticias', d.noticias.meta, h);
    }
  }

  function render(d) {
    dice.innerHTML = marked(d.dice || '');
    renderSats(d.redes || []);
    if (CALMA) renderCalm(d); else renderPanels(d);
    renderEstado();
    if (welcomed) settle();
  }

  // MARK: - Data from the Razer

  /** His room's key for the feed: tools/send_key.py puts it in the app's private files, never in the APK or the page. */
  function llaveFeed() {
    if (SALA) return '';
    var A = andro('llaveAurora');
    try { return A ? A.llaveAurora() : ''; } catch (e) { return ''; }
  }
  function loadFeed() {
    if (!C.auroraFeed) {
      if (!feed) { feed = EJEMPLO; render(feed); }
      return;
    }
    get(C.auroraFeed + (C.auroraFeed.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), function (j) {
      if (j && j.redes) {
        feed = j;
        Volumen.poner(j.volumen);
        feedAt = Date.now();
        feedFailed = false;
        var text = JSON.stringify(j);
        // «Tu salud» and the morning stay in memory only: what is kept on the TV for when the Razer is off goes without them.
        var salud = j.reloj, amanece = j.manana;
        delete j.reloj;
        delete j.manana;
        try { localStorage.setItem(FEED_KEY, JSON.stringify({at: feedAt, feed: j})); } catch (e) {}
        if (salud && !SALA) j.reloj = salud;
        if (amanece && !SALA) j.manana = amanece;
        // The same news redrawn costs ~250 ms of layout and paint on the TV (2026-12-12): only what changed is drawn.
        if (text !== feedShown) { feedShown = text; render(feed); } else renderEstado();
        mananaPrepara();
      } else {
        feedFailed = true;
        if (!feed) {
          try {
            var kept = JSON.parse(localStorage.getItem(FEED_KEY) || 'null');
            if (kept && kept.feed) { feed = kept.feed; feedAt = kept.at; }
          } catch (e) {}
          if (!feed) feed = EJEMPLO;
          render(feed);
        } else renderEstado();
      }
    }, llaveFeed());
  }

  // MARK: - The row of apps and inputs

  var fila = el('div', 'ab apps sube', root);
  var FILA_W = 1138;
  var FILA_X = CALMA ? 391 : SALA ? 698 : 84;
  at(fila, FILA_X, 884);
  fila.style.width = FILA_W + 'px';
  var cap = el('div', 'ab foco-cap sube', root);
  cap.style.left = '0px';
  // Calm layouts drop the key hints: the remote needs no instructions.
  var pie = null;
  if (!CALMA) {
    pie = el('div', 'ab pie sube', root);
    pie.innerHTML = '<kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd><span>MOVERSE</span><span class="sep"></span><kbd>OK</kbd><span>ABRIR</span>';
  }
  if (CALMA) buildCalm();

  // YouTube without ads: youtube-webos installed under its own id (io.torohuar.youtube), since on webOS 25 LG's native
  // YouTube wins over a developer app with the same id. Where it is installed, LG's YouTube leaves the row.
  // On Android TV (the room's JVC) the same apps by their packages: SmartTube is the YouTube without ads there.
  var ANDROID = TV.name === 'android';
  var YT_LIBRE = ANDROID ? 'org.smarttube.stable' : 'io.torohuar.youtube';
  var YT_LG = ANDROID ? 'com.google.android.youtube.tv' : 'youtube.leanback.v4';
  var FAVS = ANDROID
    ? [YT_LIBRE, YT_LG, 'com.netflix.ninja', 'com.disney.disneyplus', 'com.amazon.amazonvideo.livingroom', 'com.spotify.tv.android']
    : [YT_LIBRE, YT_LG, 'netflix', 'com.disney.disneyplus-prod', 'amazon', 'spotify-beehive'];
  var YOUTUBE = {b: '#ff0033', img: 'icons/youtube.png', h: 34}, NETFLIX = {b: '#e50914', img: 'icons/netflix.svg', h: 56};
  var PRIME = {b: '#00a8e1', img: 'icons/prime.png', h: 46}, DISNEY = {b: '#1a3cff', w2: 'Disney+'};
  var SPOTIFY = {b: '#1ed760', glifo: 'icons/spotify.svg', g: '#1ed760', w: 50, h: 50};
  var LOGO = {
    'io.torohuar.youtube': YOUTUBE, 'youtube.leanback.v4': YOUTUBE, 'netflix': NETFLIX, 'amazon': PRIME,
    'spotify-beehive': SPOTIFY, 'com.disney.disneyplus-prod': DISNEY,
    'org.smarttube.stable': YOUTUBE, 'com.google.android.youtube.tv': YOUTUBE, 'com.netflix.ninja': NETFLIX,
    'com.amazon.amazonvideo.livingroom': PRIME, 'com.spotify.tv.android': SPOTIFY, 'com.disney.disneyplus': DISNEY
  };

  // The small tiles at the end of the row: a symbol, their name in the caption.
  var GLIFO = {
    acocinar: {img: 'acocinar', w: 42, h: 37},
    cocina: {img: 'cocina', w: 42, h: 37},
    entradas: {img: 'input', w: 40, h: 32},
    tienda: {img: 'store', w: 30, h: 37},
    todas: {img: 'apps', w: 34, h: 34}
  };
  var TIENDA = ANDROID ? 'com.android.vending' : 'com.webos.app.discovery';   // Google Play / LG Content Store

  var row = [], focus = 0, sheetOpen = false, lastInputs = [];
  var cocina = null;

  /** An app's or an input's name inside its tile. */
  function nombre(lg, t, cls) {
    var w = el('span', cls, lg);
    w.textContent = t;
    Texto.cabe(w, {alto: 104, piso: 16});   // the caption says it again
  }
  function tileFor(a, parent, width) {
    var t = el('div', 'app', parent);
    t.style.width = width + 'px';
    el('div', 'f', t);
    var b = el('div', 'b', t);
    b.style.background = 'radial-gradient(90% 80% at 50% 120%,' + rgba(a.color || '#4fd8ff', 0.9) + ',' + rgba(a.color || '#4fd8ff', 0) + ' 70%)';
    var line = svgIn(t, 'borde');
    var on = el('div', 'on', t);
    el('div', 'glow', on);
    el('div', 'piso', on);   // the light it casts under itself
    el('div', 'f2', on);
    var bright = svgIn(on, 'borde');
    var lg = el('div', 'lg', t);
    var L2 = LOGO[a.id];
    if (GLIFO[a.kind]) {
      var gl = el('span', 'glifo', lg), G = GLIFO[a.kind];
      gl.style.width = G.w + 'px'; gl.style.height = G.h + 'px';
      gl.style.background = '#bfefff';
      gl.style.webkitMaskImage = gl.style.maskImage = 'url(symbols/' + G.img + '.png)';
    } else if (a.kind === 'input') {
      var gi = el('span', 'glifo', lg);
      gi.style.width = '22px'; gi.style.height = '31px';
      gi.style.webkitMaskImage = gi.style.maskImage = 'url(symbols/' + (a.symbol || 'hdmi') + '.png)';
      nombre(lg, a.title, 'w entrada');
    } else if (L2 && L2.img) {
      var im = el('img', '', lg);
      im.src = L2.img;
      im.style.height = L2.h + 'px';
      im.style.maxWidth = width - 18 + 'px'; im.style.objectFit = 'contain';   // a wide logo never leaves its tile
    } else if (L2 && L2.glifo) {
      var gg = el('span', 'glifo', lg);
      gg.style.width = L2.w + 'px'; gg.style.height = L2.h + 'px'; gg.style.background = L2.g;
      gg.style.webkitMaskImage = gg.style.maskImage = 'url(' + L2.glifo + ')';
    } else if (a.icon && !L2) {
      var ic = el('img', '', lg);
      ic.src = a.icon;
      ic.style.height = '64px';
      ic.onerror = function () { lg.innerHTML = ''; nombre(lg, a.title, 'w'); };
    } else {
      nombre(lg, (L2 && L2.w2) || a.title, 'w');
    }
    outline(line, width, 112, 14, false);
    outline(bright, width, 112, 14, true);
    return t;
  }

  /** The TV's long names for what is plugged in ("PS4 Consola de videojuegos") cut to what fits a tile ("PS4"). */
  function shortInput(label) {
    var t = String(label).replace(/\s+(consola( de videojuegos)?|videojuegos|game console|console|reproductor\b.*|player)$/i, '');
    return t.length > 12 ? t.split(' ')[0] : t;
  }

  /** An input as a tile: its name ("PS4"), its port ("HDMI 1") and a gamepad for a console. */
  function inputTile(x) {
    var port = /^hdmi\d$/.test(x.key) ? 'HDMI ' + x.key.slice(4) : '';
    return {id: x.id, title: shortInput(x.label || port || x.key), port: port, color: '#4fd8ff', kind: 'input',
      symbol: x.symbol === 'hdmi' && /switch|ps\d|xbox|play|consola|console/i.test(x.label || '') ? 'gamepad' : x.symbol};
  }

  function buildRow(apps, inputs) {
    var byId = {}, i, list = [];
    for (i = 0; i < apps.length; i++) byId[apps[i].id] = apps[i];
    if (byId[YT_LIBRE]) byId[YT_LG] = null;
    var favs = C.shelfApps && C.shelfApps.length ? C.shelfApps : FAVS;
    for (i = 0; i < favs.length && list.length < 5; i++) {
      var a = byId[favs[i]];
      if (a) { list.push({id: a.id, title: a.title, icon: a.icon, color: (LOGO[a.id] && LOGO[a.id].b) || a.color, kind: 'app'}); byId[a.id] = null; }
    }
    for (i = 0; i < apps.length && list.length < 5; i++) {
      if (byId[apps[i].id]) list.push({id: apps[i].id, title: apps[i].title, icon: apps[i].icon, color: apps[i].color, kind: 'app'});
    }
    if (cocina) list.push({id: 'acocinar', title: 'A cocinar', kind: 'acocinar', color: '#4fd8ff'}, {id: 'cocina', title: 'Despensa y recetas', kind: 'cocina', color: '#4fd8ff'});
    // The inputs live in Source (Tony, 2026-12-12: fewer buttons, easier for his parents too).
    list.push({id: 'entradas', title: 'Entradas', kind: 'entradas', color: '#4fd8ff'});
    list.push({id: TIENDA, title: 'Tienda de apps', kind: 'tienda', color: '#4fd8ff'});
    list.push({id: 'todas', title: 'Todas las apps', kind: 'todas', color: '#4fd8ff'});

    fila.innerHTML = '';
    row = [];
    var gap = 16, small = 84, nSmall = 0;
    for (i = 0; i < list.length; i++) if (GLIFO[list[i].kind]) nSmall++;
    var n = list.length - nSmall;
    var w = Math.floor((FILA_W - small * nSmall - gap * (list.length - 1)) / n);
    var x0 = 0;
    for (i = 0; i < list.length; i++) {
      var width = GLIFO[list[i].kind] ? small : w;
      var t = tileFor(list[i], fila, width);
      t.style.left = x0 + 'px';
      row.push({a: list[i], el: t, x: x0, w: width});
      x0 += width + gap;
    }
    allApps = apps;
    lastInputs = inputs;
    setTimeout(buildGrid, 1500);   // ready before anyone opens All the apps, out of the way of the welcome
    if (focus >= row.length) focus = 0;
    showFocus();
  }

  function capText(a) {
    if (a.kind === 'todas') return 'TODAS LAS APPS';
    if (a.kind === 'input') return (a.title + (a.port && a.port !== a.title ? ' · ' + a.port : '')).toUpperCase();
    return ((LOGO[a.id] && LOGO[a.id].w2) || a.title || '').toUpperCase();
  }

  function showFocus() {
    for (var i = 0; i < row.length; i++) {
      var r = row[i], on = i === focus;
      r.el.className = 'app' + (on ? ' foco' : '');
      // The focused tile grows and rises, clearly, so anyone sees where they are; its neighbours step aside for it.
      move(r.el, on ? 0 : i < focus ? -22 : 22, on ? -14 : 0, on ? 1.15 : 1);
    }
    if (entradasOpen) { showInFocus(); return; }   // the caption speaks for Source's panel while it is open
    if (row[focus] && row[focus].a.kind === 'todas') prepaintSheet();
    var f = row[focus];
    if (!f) return;
    cap.innerHTML = '<i></i>' + esc(capText(f.a)) + '<span class="s">· OK PARA ABRIR</span>';
    placeCap(FILA_X + f.x);
  }
  /** The caption under the row, from x and kept inside it. */
  function placeCap(x0) {
    var right = CALMA ? FILA_X + FILA_W : SALA ? 1836 : 1222;
    var x = Math.min(x0, right - cap.offsetWidth);
    move(cap, x, 0);
    if (!pie) return;
    // In the living room the keys sit at the left under the row; the caption takes their place when it reaches them.
    pie.style.left = (SALA || CALMA ? FILA_X : 1222 - pie.offsetWidth) + 'px';
    pie.style.opacity = (x < FILA_X + pie.offsetWidth + 40 && (SALA || CALMA)) || (!SALA && !CALMA && x + cap.offsetWidth > 1222 - pie.offsetWidth - 40) ? '0' : '1';
  }

  function open(a) {
    if (a.kind === 'todas') { openSheet(); return; }
    if (a.kind === 'entradas') { openEntradas(); return; }
    if (a.kind === 'acocinar') { abreCocina({}); return; }
    if (a.kind === 'cocina') { abreCocina({parte: 'despensa'}); return; }
    TV.launch(a.id, null, function (ok) { if (!ok) flash(a); });
  }
  function flash(a) {
    if (CALMA) marca.textContent = 'no se pudo abrir ' + a.title;
    else estado.querySelector('.donde').textContent = ' · no se pudo abrir ' + a.title;
  }

  // MARK: - All the apps

  var allApps = [];
  var sheet = el('div', 'ab todas', root);
  sheet.innerHTML = '<h2>Todas las apps</h2>';
  var sheetBox = el('div', 'rejilla-apps', sheet);
  var mover = el('div', 'mover', sheetBox);
  var grid = [], gfocus = 0, COLS = 5;

  // The tiles are built once, ahead, and again only when the TV's apps change: building its 28 tiles as it opened cost a
  // 113-225 ms stall on every opening (measured on the LG, 2026-12-17).
  var gridFor = null;
  function buildGrid() {
    if (gridFor === allApps || sheetOpen) return;   // never rebuilt under someone choosing
    gridFor = allApps;
    mover.innerHTML = '';
    grid = [];
    for (var i = 0; i < allApps.length; i++) {
      var a = {id: allApps[i].id, title: allApps[i].title, icon: allApps[i].icon, color: (LOGO[allApps[i].id] && LOGO[allApps[i].id].b) || allApps[i].color, kind: 'app'};
      var t = tileFor(a, mover, 300);
      var x = (i % COLS) * 345, y = Math.floor(i / COLS) * 148 + 12;
      t.style.left = x + 'px';
      t.style.top = y + 'px';
      grid.push({a: a, el: t, y: y});
    }
  }
  // Drawn ahead, unseen, as the focus reaches its tile: showing 28 tiles the TV had never drawn at 4K stalled the
  // opening ~90 ms waiting for them to be painted (trace on the LG, 2026-12-17). Same trick as Tu día's prepaint.
  var sheetPaint = 0;
  function prepaintSheet() {
    if (sheetOpen) return;
    buildGrid();
    clearTimeout(sheetPaint);
    sheet.className = 'ab todas prepinta';
    sheetPaint = setTimeout(function () { if (!sheetOpen) sheet.className = 'ab todas'; }, 2500);
  }
  function openSheet() {
    if (diaOpen) openDia(false);
    if (entradasOpen) closeEntradas();
    buildGrid();
    gfocus = 0;
    clearTimeout(sheetPaint);
    sheetOpen = true;
    sheet.className = 'ab todas abierta';
    hoja(true);
    showGridFocus();
  }
  function closeSheet() {
    sheetOpen = false;
    sheet.className = 'ab todas';
    hoja(false);
  }
  /** The core folds away under the sheet and grows back after it. */
  function hoja(on) { nucClass('plegado', on); }
  // On the element itself, never on <html>: a class there restyled all ~950 nodes as a panel opened (45 ms, trace on
  // the LG 2026-12-17).
  function nucClass(name, on) { toggleClass(nuc, name, on); }
  function toggleClass(node, name, on) {
    node.className = node.className.replace(new RegExp(' ' + name + '\\b', 'g'), '') + (on ? ' ' + name : '');
  }
  /** stay: the pointer moved the focus; the sheet keeps still under it (scrolling would slide another tile under it). */
  function showGridFocus(stay) {
    for (var i = 0; i < grid.length; i++) {
      var on = i === gfocus;
      grid[i].el.className = 'app' + (on ? ' foco' : '');
      move(grid[i].el, 0, on ? -6 : 0, on ? 1.04 : 1);
    }
    var g = grid[gfocus];
    if (!g || stay) return;
    var shift = Math.max(0, g.y - 148 * 3);
    move(mover, 0, -shift);
  }

  // MARK: - Source: every input the TV has

  // It rises from Source over the row: the inputs as the TV lists them right now (com.webos.service.eim), with the
  // name it gives each, its port and whether a cable is in. ← → choose, OK switches to it, Back or ↑ closes.
  var entradas = el('div', 'ab entradas', root);
  el('div', 'fondo', entradas);
  var entradasLine = svgIn(entradas, 'borde');
  el('div', 'etq', entradas).textContent = 'Entradas';
  var entradasBox = el('div', 'fila-entradas', entradas);
  var ins = [], infocus = 0, entradasOpen = false, inShown = '';
  var IN_W = 232, IN_GAP = 18, IN_PAD = 34, IN_H = 278;

  function drawEntradas(inputs) {
    var list = [], i;
    for (i = 0; i < inputs.length; i++) if (inputs[i].key !== 'live') list.push(inputs[i]);
    var now = JSON.stringify(list);
    if (now === inShown) return;
    inShown = now;
    var was = ins[infocus] && ins[infocus].a.id;
    entradasBox.innerHTML = '';
    ins = [];
    // as wide as the row at most: with many inputs their tiles get narrower
    var w = Math.min(IN_W, Math.floor((FILA_W - IN_PAD * 2 + IN_GAP) / Math.max(list.length, 1)) - IN_GAP);
    for (i = 0; i < list.length; i++) {
      var a = inputTile(list[i]), libre = list[i].plugged === false;
      if (libre) a.color = '#2b4a5e';
      var t = tileFor(a, entradasBox, w);
      t.style.left = i * (w + IN_GAP) + 'px';
      var sub = el('div', 'sub' + (libre ? ' libre' : ''), t);
      sub.innerHTML = '<i></i>' + esc((libre ? 'libre' : 'conectado')) + (a.port && a.port !== a.title ? '<br>' + a.port : '');
      ins.push({a: a, el: t, libre: libre});
      if (a.id === was) infocus = i;
    }
    if (infocus >= ins.length) infocus = 0;
    var W = Math.max(ins.length, 1) * (w + IN_GAP) - IN_GAP + IN_PAD * 2;
    entradas.style.width = W + 'px';
    entradas.style.height = IN_H + 'px';
    outline(entradasLine, W, IN_H, 22, false);
    placeEntradas();
    showInFocus();
  }
  /** Over Source, kept inside the row's span; it grows out of the tile. */
  function placeEntradas() {
    var W = entradas.offsetWidth, src = null;
    for (var i = 0; i < row.length; i++) if (row[i].a.kind === 'entradas') src = row[i];
    var cx = src ? FILA_X + src.x + src.w / 2 : 960;
    var x = Math.round(Math.max(FILA_X, Math.min(cx - W / 2, FILA_X + FILA_W - W)));
    at(entradas, x, 884 - 34 - IN_H);
    entradas.style.webkitTransformOrigin = entradas.style.transformOrigin = Math.round(cx - x) + 'px 100%';
  }
  function showInFocus() {
    for (var i = 0; i < ins.length; i++) {
      var on = i === infocus;
      ins[i].el.className = 'app' + (on ? ' foco' : '') + (ins[i].libre ? ' libre' : '');
      move(ins[i].el, 0, on ? -6 : 0, on ? 1.04 : 1);
    }
    var f = ins[infocus];
    if (!f) return;
    cap.innerHTML = '<i></i>' + esc(capText(f.a)) + '<span class="s">· OK PARA CAMBIAR</span>';
    placeCap(entradas.offsetLeft + IN_PAD + f.el.offsetLeft);
  }
  function openEntradas() {
    if (diaOpen) openDia(false);
    // Built again only when the TV's list changed; the row may have moved under it.
    drawEntradas(lastInputs);
    placeEntradas();
    // The first one with a cable in.
    for (infocus = 0; infocus < ins.length - 1 && ins[infocus].libre; infocus++) {}
    showInFocus();
    entradasOpen = true;
    entradas.className = 'ab entradas abierta';
    toggleClass(ahora, 'fuera', true);   // the headline steps back under the panel
    TV.inputs(function (list) { if (entradasOpen && list) drawEntradas(list); });
  }
  function closeEntradas() {
    entradasOpen = false;
    entradas.className = 'ab entradas';
    toggleClass(ahora, 'fuera', false);
    showFocus();
  }

  // MARK: - The sound of the focus
  //
  // A fingertip on a glass (recipe aurora_foco_cristal of generador-sonido, Aurora's own glass in A major; Tony chose it
  // 2026-12-17): four takes that take turns, so two steps in a row never sound the same; a step left or up a semitone
  // lower. WebAudio with the takes decoded at start, so it sounds with the key, mixed with the greeting's voice (its
  // own <audio>) without stopping it, ~8 dB under it. Never with the screen off or in the black.
  // Awake only while someone is at the remote: a running context, even silent, took the LG from 0.5 % to 5 % late
  // frames standing still (2026-12-17, same build with and without it). It sleeps 10 s after the last key and as soon
  // as Aurora is covered: waking costs the LG 40-90 ms, and with 3 s most first steps came late (Tony, 2026-12-17).
  // Opening and closing are Aurora's own glass of the dashboard (aurora_abrir / aurora_cerrar, seed 3), 4 dB over the
  // step: a panel opening or OK on an app sounds «abrir», a panel closed by hand «cerrar» (Tony, 2026-12-17). Only
  // what someone does: panels also close on their own (40 s, the TV going off), and those stay silent.
  var tono = {ctx: null, foco: [], abrir: null, cerrar: null, ult: -1, at: 0, mudo: false, sueno: 0, despierta: 0, hasta: 0};
  (function () {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // The default buffer. The LG's is 43 ms and only 'balanced' is smaller (10 ms), but waking 100 times a second
    // took it to 10-16 % late frames moving; on the JVC 'playback' made it miss frames (1.4 % against 0).
    try { tono.ctx = new AC(); } catch (e) { return; }
    try { tono.ctx.suspend(); } catch (e) {}   // decoding needs no running context
    function load(name, keep) {
      var x = new XMLHttpRequest();
      x.open('GET', 'sonido/' + name + '.wav');
      x.responseType = 'arraybuffer';
      x.onload = function () {   // a local file answers with status 0
        if (!x.response || !x.response.byteLength) return;
        try { tono.ctx.decodeAudioData(x.response, keep, function () {}); } catch (e) {}
      };
      x.send();
    }
    [0, 1, 2, 3].forEach(function (i) { load('foco_' + (i + 1), function (b) { tono.foco[i] = b; }); });
    load('abrir', function (b) { tono.abrir = b; });
    load('cerrar', function (b) { tono.cerrar = b; });
    load('aviso', function (b) { tono.aviso = b; });   // a kitchen timer (aurora_aviso, the dashboard's own)
  })();
  function nap() {
    var c = tono.ctx;
    clearTimeout(tono.sueno);
    if (!c || c.state !== 'running') return;
    // Never halfway through a sound (OK on an app covers Aurora at once): the rest would come out when it wakes.
    var left = tono.hasta - c.currentTime;
    if (left > 0) { tono.sueno = setTimeout(nap, left * 1000 + 50); return; }
    try { c.suspend(); } catch (e) {}
  }
  /** Silent with the TV off; again as the TV comes on or a key arrives. */
  function sound(on) {
    tono.mudo = !on;
    if (!on) nap();
  }
  /** A key arrived, or the screen is about to be used (the welcome, back from an app, the pointer moving): awake
   *  now, so the step that comes already finds it running; for ms (10 s if not said) after the last call. */
  function wake(ms) {
    var c = tono.ctx, now = Date.now();
    if (!c || tono.mudo || armed || document.hidden) return;
    if (c.state === 'suspended') try { c.resume(); } catch (e) {}
    if (now - tono.despierta < 250) return;   // the pointer moves many times a second
    tono.despierta = now;
    clearTimeout(tono.sueno);
    tono.sueno = setTimeout(nap, typeof ms === 'number' ? ms : 10000);
  }
  /** dir: -1 left or up, 1 right or down. */
  function stepSound(dir) {
    var c = tono.ctx, now = Date.now();
    if (!c || tono.mudo || armed || document.hidden || now - tono.at < 35) return;   // a burst stays a burst, not a pile
    wake();
    var n = 0, i, b;
    do { i = Math.floor(Math.random() * 4); } while ((i === tono.ult || !tono.foco[i]) && ++n < 12);
    b = tono.foco[i];
    if (!b) return;
    tono.ult = i;
    tono.at = now;
    play(b, (dir < 0 ? 0.944 : 1) * (0.995 + Math.random() * 0.01));
  }
  function play(b, rate) {
    var c = tono.ctx;
    try {
      var s = c.createBufferSource();
      s.buffer = b;
      s.playbackRate.value = rate;
      s.connect(c.destination);
      s.start(0);
      tono.hasta = Math.max(tono.hasta, c.currentTime + b.duration / rate + 0.1);
    } catch (e) {}
  }
  /** «abrir» or «cerrar», for what someone just did. */
  function panelSound(b) {
    if (!b || !tono.ctx || tono.mudo || armed || document.hidden) return;
    wake();
    play(b, 1);
  }

  // MARK: - Keys

  var clicked = 0, okKey = 0;   // a click and an OK both open: whichever comes second within 400 ms is the same press
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode, K = TV.keys;
    if (manana.on) { mananaTecla(k); e.preventDefault(); return; }   // the alarm: any key is his «yes»
    if (k === K.ok) { if (Date.now() - clicked < 400) { e.preventDefault(); return; } okKey = Date.now(); }
    if (blurred) { blurred = false; if (welcomed) settle(); }   // a key reaches it: it has the focus again
    if (tono.mudo) sound(true);   // someone is at the remote
    wake();
    if (cocina && cocina.tecla(k)) { e.preventDefault(); return; }   // the pantry and recipes, or their timer ringing
    if (despierto()) { e.preventDefault(); return; }
    if (armed && !wanted) { wanted = true; cue(); }   // waiting in the black and someone is at the remote: it's on
    if (sheetOpen) {
      var was = gfocus;
      if (k === K.back || k === 27 || k === 8) { closeSheet(); panelSound(tono.cerrar); }
      else if (k === K.left && gfocus % COLS > 0) gfocus--;
      else if (k === K.right && gfocus % COLS < COLS - 1 && gfocus < grid.length - 1) gfocus++;
      else if (k === K.up && gfocus >= COLS) gfocus -= COLS;
      else if (k === K.down && gfocus + COLS < grid.length) gfocus += COLS;
      else if (k === K.ok && grid[gfocus]) { panelSound(tono.abrir); open(grid[gfocus].a); }
      else return;
      if (sheetOpen && gfocus !== was) stepSound(gfocus < was ? -1 : 1);
      if (sheetOpen) showGridFocus();
      e.preventDefault();
      return;
    }
    if (entradasOpen) {
      if (k === K.back || k === K.up || k === 27 || k === 8) { closeEntradas(); panelSound(tono.cerrar); }
      else if (k === K.left && infocus > 0) { infocus--; showInFocus(); stepSound(-1); }
      else if (k === K.right && infocus < ins.length - 1) { infocus++; showInFocus(); stepSound(1); }
      else if (k === K.ok && ins[infocus]) { var pick = ins[infocus].a; closeEntradas(); panelSound(tono.abrir); open(pick); }
      else if (k !== K.down) return;
      e.preventDefault();
      return;
    }
    if (dia && diaOpen) {
      if (k === K.up || k === K.back || k === 27 || k === 8) { openDia(false); panelSound(tono.cerrar); }
      else if (!SALA && (k === K.left || k === K.right)) { pasaPagina(k === K.right ? 1 : -1); clearTimeout(diaTimer); diaTimer = setTimeout(function () { openDia(false); }, 40000); }
      else if (k !== K.down) return;
      e.preventDefault();
      return;
    }
    if (dia && k === K.down) { onda(HOLO); openDia('todo'); panelSound(tono.abrir); e.preventDefault(); return; }
    if (k === K.left && focus > 0) { focus--; showFocus(); flashCore(); stepSound(-1); }
    else if (k === K.right && focus < row.length - 1) { focus++; showFocus(); flashCore(); stepSound(1); }
    else if (k === K.ok && row[focus]) { panelSound(tono.abrir); open(row[focus].a); }
    else if (k === K.back) TV.back();
    else return;
    e.preventDefault();
  });

  // MARK: - Cooking, pantry and recipes (cocina.js and acocinar.js, 2026-12-26)
  //
  // Its own screen over the home, on both TVs. Everything goes through the Razer (/tv/cocina/…), which holds the key.
  // The alarm and the TV going off always win: it closes by itself within a second.
  function creaCocina() {
    var base = (C.auroraFeed || '').replace(/\/tv\/[^\/]*$/, '/tv/cocina/');
    if (!window.AuroraCocina || !C.auroraFeed || SOLO_REPOSO) return null;
    var c = window.AuroraCocina.crear({
      sala: SALA,
      api: {
        get: function (que, fn) { get(base + que + '?t=' + Date.now(), fn); },
        post: function (que, cuerpo, fn) {
          var x = new XMLHttpRequest();
          x.open('POST', base + que, true);
          x.setRequestHeader('Content-Type', 'application/json');
          x.timeout = 15000;
          x.onload = function () { var j = null; if (x.status >= 200 && x.status < 300) { try { j = JSON.parse(x.responseText); } catch (e) {} } fn(j); };
          x.onerror = x.ontimeout = function () { fn(null); };
          x.send(JSON.stringify(cuerpo));
        }
      },
      sonido: function (que) { if (que === 'timer') { seOye(function () { panelSound(tono.aviso); }); setTimeout(yaSono, 1000); return; } if (que === 'antes' || que === 'despues') stepSound(que === 'antes' ? -1 : 1); else panelSound(tono[que]); },
      puede: function () { return !manana.on && !armed && !document.hidden; },
      pide: abreCocina,   // «Alexa, vamos a cocinar» with this TV's home in sight
      habla: diceCocina,
      fuera: function () { return manana.on || armed; },
      tapa: function (si) { clearTimeout(tapaT); tapaT = setTimeout(function () { tapada = si; if (welcomed) settle(); }, si ? 400 : 0); }   // covered: her rings and panels wait
    });
    setInterval(function () { if (c.abierta()) reposo.tocado = Date.now(); }, 5000);   // a recipe stays on screen
    return c;
  }
  /** What Aurora answers when cooking with this TV's remote: the TV's own voice (JVC), or the browser's where there is
      one (LG has none on most models: then the core beats for as long as the sentence takes to read, and it stays written). */
  function diceCocina(texto, fn) {
    if (manana.on || armed) return;
    callar();
    var V = window.speechSynthesis, voz = null, i, vs = [], g = manana.gen;
    function fin() { if (g === manana.gen) yaSono(); fn(); }
    if (andro('habla')) { seOye(function () { if (g === manana.gen) hablaTV(texto, fin); }); return; }
    try { vs = V.getVoices(); } catch (e) {}
    for (i = 0; i < vs.length; i++) if (/^es/i.test(vs[i].lang) && (!voz || /^es.(US|MX|419|PE)/i.test(vs[i].lang))) voz = vs[i];
    if (voz) {
      seOye(function () {
        if (g !== manana.gen) return;
        try { var u = new window.SpeechSynthesisUtterance(texto); u.voice = voz; u.lang = voz.lang; V.cancel(); V.speak(u); } catch (e) {}
      });
    }
    setTimeout(fin, 1200 + texto.length * 62);
  }
  function abreCocina(p) {
    if (!cocina || manana.on) return;
    if (sheetOpen) closeSheet();
    if (entradasOpen) closeEntradas();
    if (diaOpen) openDia(false);
    if (reposo.on) reposar(false);
    cocina.abrir(p);
  }

  // MARK: - The pointer of the Magic Remote
  //
  // Moving the remote brings up webOS's cursor, and while it shows, OK is a click and no key reaches the page: with
  // only the keys above, nothing could be chosen (Tony, 2026-12-17). What the cursor is over takes the focus, as the
  // arrows would, and a click opens it; a click outside an open panel closes it. The wheel scrolls All the apps.
  function tileAt(node) {
    for (; node && node !== root; node = node.parentNode) {
      if (typeof node.className === 'string' && /(^| )app( |$)/.test(node.className)) return node;
    }
    return null;
  }
  function indexIn(list, t) {
    for (var i = 0; t && i < list.length; i++) if (list[i].el === t) return i;
    return -1;
  }
  root.addEventListener('mousemove', function () { wake(); despierto(); });
  root.addEventListener('mouseover', function (e) {
    var t = tileAt(e.target), i;
    if (!t) return;
    if (sheetOpen) { i = indexIn(grid, t); if (i >= 0 && i !== gfocus) { stepSound(i < gfocus ? -1 : 1); gfocus = i; showGridFocus(true); } }
    else if (entradasOpen) { i = indexIn(ins, t); if (i >= 0 && i !== infocus) { stepSound(i < infocus ? -1 : 1); infocus = i; showInFocus(); } }
    else if (!diaOpen) { i = indexIn(row, t); if (i >= 0 && i !== focus) { stepSound(i < focus ? -1 : 1); focus = i; showFocus(); flashCore(); } }
  });
  root.addEventListener('click', function (e) {
    if (Date.now() - okKey < 400) return;
    clicked = Date.now();
    if (despierto()) return;
    if (blurred) { blurred = false; if (welcomed) settle(); }
    if (armed && !wanted) { wanted = true; cue(); return; }   // waiting in the black: the first click only wakes it
    var t = tileAt(e.target), i;
    if (sheetOpen) {
      i = indexIn(grid, t);
      if (i >= 0) { panelSound(tono.abrir); open(grid[i].a); }
      else if (!sheet.contains(e.target)) { closeSheet(); panelSound(tono.cerrar); }
    } else if (entradasOpen) {
      i = indexIn(ins, t);
      if (i >= 0) { var pick = ins[i].a; closeEntradas(); panelSound(tono.abrir); open(pick); }
      else if (!entradas.contains(e.target)) { closeEntradas(); panelSound(tono.cerrar); }
    } else if (dia && diaOpen) {
      openDia(false);
      panelSound(tono.cerrar);
    } else {
      i = indexIn(row, t);
      if (i >= 0) { if (i !== focus) { focus = i; showFocus(); } panelSound(tono.abrir); open(row[i].a); }   // the cursor already focused it
    }
  });
  root.addEventListener('wheel', function (e) {
    if (!sheetOpen || !e.deltaY) return;
    var to = gfocus + (e.deltaY > 0 ? COLS : -COLS);
    if (to >= 0 && to < grid.length) { stepSound(to < gfocus ? -1 : 1); gfocus = to; showGridFocus(); }
    e.preventDefault();
  });

  // MARK: - Welcome, and coming back

  var welcomed = false;
  var staged = [];   // what the welcome is bringing out, each with its own delay
  function unstage() {
    for (var j = 0; j < staged.length; j++) staged[j][0].style.webkitTransitionDelay = staged[j][0].style.transitionDelay = '';
    staged = [];
  }
  // The welcome's own timers, so a new one (the TV turned off and on again) can stop the old one where it is. Each
  // welcome has its number (gen): going back to the black changes it, and whatever the old one still had waiting (its
  // timers, the two frames before it starts, which come at 1–2 a second behind another app) finds it is no longer its
  // turn and does nothing. Without it, covered as it began, the old one drew the screen in the black and spoke, and the
  // new one wrote the big greeting over it (2026-12-11, 16:28).
  var timers = [], gen = 0;
  function later(fn, ms) {
    var g = gen;
    timers.push(setTimeout(function () { if (g === gen) fn(); }, ms));
  }

  /** Staggers what comes out of the black: the light first, then the core, the words, the numbers and the row. */
  function welcome() {
    vlog('welcome');
    var g = ++gen;
    // Calm: the greeting speaks first and the rest comes out as it rises to its corner.
    var after = grande ? GREETED_MS - 1400 : 0;
    var order = [[luz, 0], [nuc, 200], [reloj, 650 + after]];
    if (!grande) order.push([cab, 500]);
    if (rej) order.push([rej, 100], [hor, 200]);
    var s = sats.children, p = paneles.children, i;
    for (i = 0; i < s.length; i++) order.push([s[i], 1000 + i * 90]);
    for (i = 0; i < p.length; i++) order.push([p[i], 1100 + i * 160]);
    if (CALMA) order.push([ahora, 1000 + after], [ladoI, 1300 + after], [ladoD, 1450 + after]);
    order.push([fila, 1500 + after], [cap, 1700 + after]);
    if (pie) order.push([pie, 1700]);
    for (i = 0; i < order.length; i++) order[i][0].style.webkitTransitionDelay = order[i][0].style.transitionDelay = order[i][1] + 'ms';
    staged = order;
    if (grande) greet();
    // Two frames so the starting look is drawn before the change.
    requestAnimationFrame(function () {
      if (g !== gen) return;
      requestAnimationFrame(function () {
        if (g !== gen) return;
        root.className = 'listo';
        if (grande) { later(settleGreeting, RISE_AT); later(say, SAY_AT); }
        later(function () {
          welcomed = true;
          // Awake: three waves leave the core.
          if (CALMA) { onda(HOLO); onda(HOLO, 420); onda(VOZ, 840); prepaint(); }
          unstage();
          settle();
        }, WELCOME_MS + after);
      });
    });
  }
  // The big greeting: born with the core (from 0.9 s), said as its letters come out, read for a moment, drawn in at
  // RISE_AT, born in the corner REBORN_MS later; the rest of the screen comes out around GREETED_MS.
  var GREET_TOP = 792, SAY_AT = 950, RISE_AT = 3500, REBORN_MS = 620, GREETED_MS = RISE_AT + 1500;
  /** Writes the big greeting, centred under the core; the small one waits hidden in the corner. */
  function greet() {
    var vx = grande.childNodes[2], h1 = vx.firstChild;
    h1.innerHTML = letters(900, 42);
    at(vx, Math.round(960 - vx.offsetWidth / 2), GREET_TOP);
    at(grande.childNodes[1], 960 - 130, GREET_TOP + Math.round(h1.offsetHeight / 2) - 130);
    cab.style.visibility = 'hidden';
  }
  var brota = null;
  /** Each letter falls into the middle of the line (the far ones first) where a spark swallows them; then the small
   *  greeting is born in the corner, from its own spark, letter by letter from its centre. */
  function settleGreeting() {
    var h1 = grande.childNodes[2].firstChild, ls = h1.getElementsByTagName('span'), mid = h1.offsetWidth / 2, i;
    for (i = 0; i < ls.length; i++) {
      var c = ls[i], dx = mid - (c.offsetLeft + c.offsetWidth / 2), d = Math.round((1 - Math.abs(dx) / mid) * 240) + 'ms';
      c.style.webkitTransition = '-webkit-transform 560ms cubic-bezier(.55,0,1,.45) ' + d + ', opacity 460ms cubic-bezier(.55,0,1,.45) ' + d;
      c.style.transition = 'transform 560ms cubic-bezier(.55,0,1,.45) ' + d + ', opacity 460ms cubic-bezier(.55,0,1,.45) ' + d;
      c.style.opacity = '0';
      move(c, Math.round(dx), 0, 0.15);
    }
    grande.className = 'ab bienvenida absorbe';
    later(function () {
      // Small, in its place: the same words, born from a spark at their centre.
      var hh = new Date().getHours();
      saludo.innerHTML = letters(120, 26);
      brota = el('div', 'ab chispa brota', root);
      at(brota, cab.offsetLeft + saludo.offsetLeft + Math.round(saludo.offsetWidth / 2) - 130,
         cab.offsetTop + saludo.offsetTop + Math.round(saludo.offsetHeight / 2) - 130);
      cab.style.visibility = '';
      later(function () {
        // Plain text again (kerning is off, so nothing moves) and nothing of the welcome left on its own layers.
        saludo.innerHTML = greetingHTML(hh);
        clearWelcome();
      }, 2400);
    }, REBORN_MS);
  }
  function clearWelcome() {
    if (brota) { root.removeChild(brota); brota = null; }
    if (grande) { root.removeChild(grande); grande = null; }
  }

  // Aurora says the greeting in her own voice: the approved one (CosyVoice 3, voice es19), each phrase recorded once
  // and mastered on the G14 (aurora.local/voz/, out of git, listed by the build in CONFIG.auroraVoz). Loaded with the
  // greeting it goes with, so it starts on time.
  var voz = null;
  // Diagnosis (2026-12-12: «Bienvenido, Tony» stopped at «To-» right after turning the TV on): every voice event and
  // whoever silenced it, last 80, in localStorage 'aurora.vozlog'. Remove once the cause is known.
  function vlog(m) {
    try {
      var l = JSON.parse(localStorage.getItem('aurora.vozlog') || '[]'), d = new Date();
      l.push(d.toTimeString().slice(0, 8) + '.' + ('00' + d.getMilliseconds()).slice(-3) + ' ' + m +
             (voz ? ' t=' + voz.currentTime.toFixed(2) : '') + ' vis=' + document.visibilityState);
      localStorage.setItem('aurora.vozlog', JSON.stringify(l.slice(-80)));
    } catch (e) {}
  }
  function voiceFor() {
    var h = new Date().getHours();
    var k = (forma.hora ? (h >= 5 && h < 12 ? 'dias' : h >= 12 && h < 19 ? 'tardes' : 'noches') : 'bienvenido') + '-' + forma.n.toLowerCase();
    var list = C.auroraVoz || [];
    for (var i = 0; i < list.length; i++) if (list[i] === k + '.mp3') return 'aurora/voz/' + list[i];
    return null;
  }
  var dicho = 0, diciendo = false;   // which greeting, and whether it is being said or waiting for the volume
  function loadVoice() {
    var src = CALMA ? voiceFor() : null;
    if (voz && voz.getAttribute('src') === src) return;
    voz = null;
    if (!src) return;
    try { voz = new Audio(); voz.preload = 'auto'; voz.src = src; voz.load(); } catch (e) { voz = null; }
    if (voz) ['play', 'playing', 'pause', 'ended', 'waiting', 'stalled', 'suspend', 'error', 'abort', 'emptied']
      .forEach(function (ev) { voz.addEventListener(ev, function () { vlog(ev + (ev === 'error' && voz.error ? ' ' + voz.error.code : '')); }); });
    if (voz) voz.addEventListener('ended', Volumen.despues);
    vlog('carga ' + src);
  }
  /** Only with the big greeting on screen and its letters coming out: never in the black, never behind. */
  function say() {
    vlog('say ' + (voz ? 'rs=' + voz.readyState : 'sin voz') + ' grande=' + !!grande + ' cls=' + root.className);
    if (!cabe()) return;
    var n = ++dicho;
    diciendo = true;
    Volumen.antes(function () {
      if (n !== dicho || !cabe()) return;   // silenced while the volume was read
      try {
        voz.currentTime = 0;
        var p = voz.play();
        if (p && p.then) p.then(null, function () {});
      } catch (e) {}
    });
  }
  function cabe() { return voz && !document.hidden && grande && root.className === 'listo'; }
  /** Silent and back at the start, so it never goes on from halfway. */
  function hush(por) {
    dicho++;
    if (diciendo) { diciendo = false; Volumen.despues(); }
    if (!voz) return;
    if (!voz.paused) vlog('hush ' + por);
    try { voz.pause(); voz.currentTime = 0; } catch (e) {}
  }

  /** After the welcome, whatever is drawn again shows at once. */
  // LG's settings open over Aurora without hiding it (2026-12-11: it kept turning at 35–50 a second behind them and the
  // menu crawled). It loses the focus, though: until it comes back, nothing turns.
  var blurred = false, tapada = false, tapaT = 0;
  function settle() {
    var cls = 'listo hecho' + (document.hidden || blurred || tapada || entrando ? ' quieto' : '');
    if (root.className !== cls) root.className = cls;
  }
  window.addEventListener('blur', function () { blurred = true; if (welcomed) settle(); });
  window.addEventListener('focus', function () { blurred = false; if (welcomed) settle(); });

  // MARK: - Only when it is seen
  //
  // The welcome is for someone to see. webOS can keep the page alive with the screen off (Quick Start+), and there the
  // page still says it is visible. The Razer's watcher (aurora-vigia) opens it as the TV goes off with {aurora: 'espera'}:
  // back to black and silent, alive, so turning the TV on doesn't start it from nothing (~8 s). There it waits to be
  // asked: kept alive through standby (supportQuickStart), the page gets frames at full pace with the screen off, so
  // they no longer tell (2026-12-11: it welcomed in the dark and came on already done). The watcher sees the TV come on
  // and opens it with {aurora: 'saludo'}; a key on the remote or opening it by hand also asks. Until it is seen: black.
  var armed = true, wanted = true, ready = false, esperaAt = 0;
  function launchParams(e) {
    var p = e && e.detail;
    if (!p || typeof p !== 'object') {
      try { p = JSON.parse((window.webOSSystem || window.PalmSystem || {}).launchParams || '{}'); } catch (x) { p = {}; }
    }
    return p && typeof p === 'object' ? p : {};
  }
  // And "visible" is not seen: webOS says it as soon as it starts the app, seconds before it shows it (measured on the
  // LG, 2026-12-11: visible at 1.1 s, frames at one a second until 8.3 s, when its window came up), and with the screen
  // off. What doesn't lie is the pace of the frames: the welcome waits for a few in a row at 60 a second.
  var seen = false, watching = false;
  function watchFrames() {
    if (watching) return;
    watching = true;
    var last = 0, good = 0;
    requestAnimationFrame(function frame(ts) {
      good = last && ts - last < 40 ? good + 1 : 0;
      last = ts;
      if (good >= 8) { watching = false; seen = true; cue(); seen = false; return; }   // seen now, not later
      if (document.hidden) { watching = false; return; }   // coming back on screen watches again
      requestAnimationFrame(frame);
    });
  }
  function cue() {
    if (!ready || !armed || !wanted || document.hidden || manana.on) return;   // the alarm has its own voice
    var falta = alarmaLlega();
    if (falta) { setTimeout(cue, falta); return; }
    if (!seen) { watchFrames(); return; }
    armed = wanted = false;
    loadVoice();
    welcome();
    wake(20000);   // the welcome itself takes seconds before anyone moves
  }
  /** The room's alarm lights the screen up to 10 s before it opens Aurora calling (Despertar.fire): in its first half
   *  minute the welcome waits, so she doesn't greet over it. The ms left, 0 the rest of the day. */
  function alarmaLlega() {
    var d = new Date(), m = /^(\d\d):(\d\d)$/.exec(alarmaHoy());
    var va = m && !SALA ? d.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate(), +m[1], +m[2]).getTime() : -1;
    return va >= 0 && va < 30000 ? 30000 - va : 0;
  }
  /** Back to black, as before the first welcome, and ready for the next one: nothing moves, nothing sounds. */
  function arm() {
    gen++;
    entrando = false; entradaN++;
    for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers = [];
    hush('arm');
    if (sheetOpen) closeSheet();
    if (entradasOpen) closeEntradas();
    if (diaOpen) openDia(false);
    if (CALMA) listening(false);
    clearWelcome();
    welcomed = false;
    armed = true;
    unstage();
    root.style.webkitTransition = root.style.transition = root.style.opacity = '';
    root.className = 'quieto dormido';
    // Resolved now, in the black: otherwise the next welcome's delays would apply to this change too, and what was on
    // screen would stay there until its turn to come out (a transition of no length still waits its delay).
    window.getComputedStyle(nuc).opacity;
    cab.style.visibility = '';
    // A new greeting for the next time the TV comes on, and its voice ready.
    if (CALMA) forma = pickGreeting();
    makeGrande();
    lastMinute = -1;
    tick();
    loadVoice();
  }
  /** The TV went off: quiet and silent, nothing open, waiting for 'saludo'. Asleep before any welcome it stays so. */
  function dormir() {
    wanted = false;
    sound(false);
    esperaAt = Date.now();
    if (armed) return;
    if (sheetOpen) closeSheet();
    if (entradasOpen) closeEntradas();
    if (diaOpen) openDia(false);
    if (CALMA) listening(false);
    hush('espera');
  }
  /** On screen with something else showing: it fades out first, so the welcome comes out of the black again. */
  function rewelcome() {
    wanted = true;
    sound(true);
    entrando = false; entradaN++;   // a coming-back entrance still waiting would put the home back over the black
    if (armed) { cue(); return; }
    // From here it is on its way to the black: another greeting meanwhile changes nothing, and covered now it goes
    // straight to the black (the fade's own step is then forgotten).
    welcomed = false;
    root.style.webkitTransition = 'opacity 450ms cubic-bezier(.55,0,1,.45)';
    root.style.transition = 'opacity 450ms cubic-bezier(.55,0,1,.45)';
    root.style.opacity = '0';
    later(function () { arm(); wanted = true; cue(); }, 470);
  }
  /** Back from another app (the watcher opens it with {aurora: 'vuelve'}): the welcome is for turning the TV on, so
   *  the finished screen just fades in, even when webOS closed Aurora behind a heavy app and it starts again. */
  function appear() {
    gen++;
    for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers = [];
    hush('appear');
    sound(true);
    armed = wanted = false;
    wake();
    unstage();
    clearWelcome();
    cab.style.visibility = '';
    welcomed = true;
    root.style.webkitTransition = root.style.transition = '';
    root.style.opacity = '0';
    settle();
    window.getComputedStyle(root).opacity;
    root.style.webkitTransition = 'opacity 700ms cubic-bezier(.45,.05,.25,1)';
    root.style.transition = 'opacity 700ms cubic-bezier(.45,.05,.25,1)';
    root.style.opacity = '1';
    later(function () { root.style.webkitTransition = root.style.transition = root.style.opacity = ''; }, 760);
    if (CALMA) { onda(HOLO, 300); onda(HOLO, 720); onda(VOZ, 1140); later(prepaint, 1300); }
  }
  function opened(p) {
    // The TV is off: nothing greets until it comes on, but the screen stays as it is. The black drawn now never reaches
    // the panel (frames aren't shown with it off), so on coming on the TV showed the last one it did show, the home,
    // then cut to black for the welcome (Tony, 2026-12-13 14:46). Kept as it is, 'saludo' fades it out instead.
    if (p.aurora === 'espera') { dormir(); return true; }
    if (p.aurora === 'vuelve') { if (armed) appear(); return false; }
    if (p.aurora === 'salud') { if (armed) appear(); pideSalud(p.pase, 2); return true; }
    if (p.aurora === 'salud-no') { salud.n++; if (salud.caja) openDia(false); return true; }
    // Once per time the TV comes on; one that arrives while the welcome is still playing changes nothing.
    if (p.aurora === 'saludo') { if (armed || welcomed) rewelcome(); return true; }
    if (p.aurora === 'cocina') { if (manana.on) return true; if (armed) appear(); abreCocina(p); return true; }   // {parte, receta}
    return false;
  }

  // The room's TV sees its own screen go off and on (AuroraActivity), so it needs no watcher. Off: the black, ready for
  // the next welcome. On: she greets. Off while the alarm calls or talks: that alarm is over.
  window.AuroraApaga = function () {
    if (manana.on) mananaFin();   // turned off while she called or talked: that alarm is over
    if (!armed) arm();
    wanted = false;
    sound(false);
  };
  window.AuroraSaluda = function () { if (!manana.on) opened({aurora: 'saludo'}); };

  function refresh() {
    clearTimeout(refreshT);
    loadFeed();
    loadWeather();
    apps();
  }
  /** Coming back she shows what she had and rises; the news is fetched once she is up. Redrawing it as she came in
   *  stalled the screen twice (+100..+275 ms, +530..+750 ms) right as the TV switched to her: the hang Tony saw. */
  var refreshT = 0;
  function refreshSoon() {
    clearTimeout(refreshT);
    refreshT = setTimeout(function () { if (!document.hidden) { refresh(); prepaint(); } }, 1300);
  }
  /** fn once the TV gives frames at an even pace again: after switching apps it stalls 120-250 ms a couple of times
   *  in the first ~0.5 s (repainting a page it had set aside, measured 2026-12-12). Anything moving then looks hung;
   *  a still screen doesn't. */
  var entrando = false, entradaN = 0;
  function fluido(fn) {
    var n = 0, last = 0, t0 = Date.now(), my = ++entradaN;
    var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame;
    (function f() {
      if (my !== entradaN || document.hidden) return;
      var now = Date.now();
      n = last && now - last < 26 ? n + 1 : 0;
      last = now;
      if (n >= 5 || now - t0 > 900) fn(); else raf(f);
    })();
  }
  // The row comes from the last list the TV gave, at once; the TV's answer (which can take a while just after it
  // turns on) only redraws it when something changed.
  var APPS_KEY = 'aurora.apps', shown = '';
  function apps(cached) {
    if (SOLO_REPOSO) return;   // the screensaver shows no row, and has no list of its own to keep
    if (cached) {
      try {
        var c = JSON.parse(localStorage.getItem(APPS_KEY) || 'null');
        if (c && c.apps) { shown = JSON.stringify(c); buildRow(c.apps, c.inputs || []); }
      } catch (e) {}
    }
    TV.apps(function (list) {
      TV.inputs(function (inputs) {
        var now = JSON.stringify({apps: list || [], inputs: inputs || []});
        if (now === shown) return;
        shown = now;
        buildRow(list || [], inputs || []);
        if (list && list.length) try { localStorage.setItem(APPS_KEY, now); } catch (e) {}
      });
    });
  }

  // Behind another app (or with the TV off), the answer and the listening end: coming back is the calm home again,
  // and the core says hello with its waves.
  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    vlog('visibilidad');
    despierto();   // covered or back: the home, as he left it
    if (welcomed) settle();
    if (document.hidden) {
      hiddenAt = Date.now();
      // Covered halfway through the welcome (the TV puts its last input on top as it comes on): it comes again from
      // the black when Aurora is back, instead of showing up finished.
      if (!armed && !welcomed) { arm(); wanted = true; return; }
      if (diaOpen) openDia(false);
      if (CALMA) listening(false);
      hush('oculta');
      nap();
      entrando = false; entradaN++;
      return;
    }
    lastMinute = -1; tick();
    wake();
    if (armed) { refresh(); cue(); return; }
    refreshSoon();
    if (!welcomed) return;
    // Whole and still (rings paused) while the TV settles its two repaints; then she comes alive.
    entrando = true;
    settle();
    fluido(function () {
      entrando = false;
      settle();
      if (CALMA) { onda(HOLO, 120); onda(HOLO, 540); onda(VOZ, 960); }
    });
  });
  document.addEventListener('webOSRelaunch', function (e) {
    vlog('relaunch ' + (launchParams(e).aurora || ''));
    // With handlesRelaunch the app comes to the front itself: without this, opening it again while it runs behind
    // LG's menu (Home, or the Razer's watcher) answers yes and shows nothing (as home.js does).
    var p = launchParams(e);
    // The watcher asks for the black when nothing shows for a while, but LG's settings can look the same to it
    // (2026-12-11, 17:23). The screen going off hides Aurora first (seen 17:31 and 17:45), and in standby it is
    // "visible" again a moment later: only never hidden lately means it is still in sight and the TV is on.
    if (p.aurora === 'espera' && !document.hidden && !armed && Date.now() - hiddenAt > 20000) return;
    var sys = window.webOSSystem || window.PalmSystem;
    if (sys && sys.activate) try { sys.activate(); } catch (x) {}
    if (opened(p)) return;
    if (sheetOpen) closeSheet();
    if (entradasOpen) closeEntradas();
    if (diaOpen) openDia(false);
    if (armed) refresh(); else refreshSoon();
    // Asleep and opened by hand (from LG's apps, or Home): it greets. Not a bare relaunch right after the black: webOS
    // sends one as the TV goes to standby, and she greeted aloud while it went off (2026-12-12, 20:36:39).
    if (armed && Date.now() - esperaAt > 3000) { wanted = true; cue(); }
  });

  // Fonts first: the satellites are placed by their measured width.
  function start() {
    vlog('inicio ' + (launchParams().aurora || ''));
    tick();
    loadFeed();
    cocina = creaCocina();   // before the row, which has its button
    apps(true);
    loadWeather();
    if (CALMA) startVoice();
    setInterval(function () { if (!document.hidden) { tick(); mirarReposo(); } }, 1000);
    setInterval(function () { if (!document.hidden) loadFeed(); }, EVERY);
    setInterval(function () { if (!document.hidden) loadWeather(); }, 15 * 60000);
    root.className = 'quieto dormido';
    loadVoice();
    if (launchParams().aurora === 'espera') wanted = false;   // started from nothing as the TV went off
    ready = true;
    if (SOLO_REPOSO) { appear(); reposar(true); return; }   // the TV's screensaver
    var pide = launchParams();
    if (Q.vuelve || pide.aurora === 'vuelve' || pide.aurora === 'salud') {   // started again on coming back from an app
      appear();
      window.AuroraDespierta();
      if (pide.aurora === 'salud') opened(pide);
      return;
    }
    if (pide.aurora === 'cocina') { appear(); window.AuroraDespierta(); opened(pide); return; }   // asked for by voice or from his phone
    cue();
    if (Q.despertar === 'real') despiertaReal(); else window.AuroraDespierta();   // opened by the room's alarm
    if (Q.despertar && Q.despertar !== 'real' && !SALA) setTimeout(function () { despertar(+Q.despertar, mananaMuestra(), +(Q.n || 0)); }, +(Q.tras || 5200));
  }
  var started = false;
  function go() { if (!started) { started = true; start(); } }
  try {
    var FACES = ['14px Michroma', '300 38px PlexMono', '400 18px PlexMono', '300 22px Saira', '200 82px Saira', '400 26px Saira'];
    var left = FACES.length;
    for (var f = 0; f < FACES.length; f++) {
      document.fonts.load(FACES[f]).then(function () { if (--left === 0) go(); }, function () { if (--left === 0) go(); });
    }
  } catch (e) {}
  setTimeout(go, 1500);   // old TVs without document.fonts, or fonts that never answer

  // For the browser preview.
  window.Aurora = {render: render, refresh: refresh, row: function () { return row; }, answer: answer, listening: listening};
})();

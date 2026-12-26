/* Runs inside the page: every text in sight must be whole, inside its frame and on the screen, big enough to read from
 * afar, on top of nothing else, and with no short word split in two. Returns what is wrong, in words. */
window.mideTextos = function (alcance, cuarto) {
  var mal = {}, lineas = [], vistos = new Map(), n = 0;
  var MARCOS = '.tarjeta, .app, .entradas, .medico, .panel, .apunte, .nota, .ing, .cifra.panel, .aviso, .quien, .fin, .parte, .bot, .cosa, .chip';
  function di(que, t) { mal[que + ': «' + t.replace(/\s+/g, ' ').trim().slice(0, 60) + '»'] = 1; }
  function seVe(e) {
    if (vistos.has(e)) return vistos.get(e);
    var s = getComputedStyle(e), v = s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > .05 && !/(^| )(lejos|sale|prepinta)( |$)/.test(e.getAttribute('class') || '');
    if (v && e.parentElement) {   // hidden above hides it here too; `visibility` is inherited, so only opacity and display count above
      var p = e.parentElement; v = !p || seVe(p) || (getComputedStyle(p).visibility === 'hidden' && s.visibility === 'visible');
    }
    vistos.set(e, v); return v;
  }
  function escala(e) {
    if (e.ownerSVGElement) { var m = e.getScreenCTM(); return Math.hypot(m.a, m.b); }
    return e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1;
  }
  document.querySelectorAll(alcance).forEach(function (raiz) {
    var w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), nodo;
    while ((nodo = w.nextNode())) {
      var e = nodo.parentElement, texto = nodo.data;
      if (!texto.trim() || /^(STYLE|SCRIPT)$/i.test(e.tagName) || !seVe(e)) continue;
      var r = document.createRange(); r.selectNodeContents(nodo);
      var rs = [].filter.call(r.getClientRects(), function (q) { return q.width > .5; });
      if (!rs.length) continue;
      var s = getComputedStyle(e), px = parseFloat(s.fontSize) * escala(e), ancha = /^"?Michroma/.test(s.fontFamily), a, c, k, q;
      var rueda = e.closest('.ventana, .rejilla-apps'), rr = rueda && rueda.getBoundingClientRect();
      if (rr && (rs[0].bottom < rr.top + 2 || rs[0].top > rr.bottom - 2)) continue;   // further down the list
      if (e.closest('.carril')) continue;                                              // the row that slides under the chosen one
      n++;
      // 1. readable from afar. A «%» or a «°» beside its figure is part of the figure.
      var piso = e.closest('#cocina, #ac, .despierta, .salud') || (cuarto && e.closest('.dia')) ? (ancha ? 25 : 32) : ancha || e.closest('.app .w') ? 16 : 18;   // a tile's name is said again in the caption
      if (px < piso - .3 && !e.closest('.pc, .gr')) di('letra de ' + Math.round(px) + ' px (mínimo ' + piso + ')', texto);
      var x0 = Math.min.apply(0, rs.map(function (q) { return q.left; })), x1 = Math.max.apply(0, rs.map(function (q) { return q.right; }));
      var y0 = Math.min.apply(0, rs.map(function (q) { return (q.top + q.bottom) / 2; })) - px * .4, y1 = Math.max.apply(0, rs.map(function (q) { return (q.top + q.bottom) / 2; })) + px * .4;
      // 2. on the screen
      if (x0 < 20 || x1 > 1900 || y0 < 8 || y1 > 1072) di('fuera de la pantalla', texto);
      // 3. inside its frame, with some air; and inside its column
      if ((c = e.closest(MARCOS))) { k = c.getBoundingClientRect(); a = c.matches('.tarjeta') ? 14 * escala(c) : 0; q = e.closest('.sub') && e.closest('.entradas') ? e.closest('.entradas').getBoundingClientRect() : k;   // what an input is goes under its tile
        if (x0 < k.left + a - 1 || x1 > k.right - a + 1 || y0 < q.top + a - 1 || y1 > q.bottom - a + 1) di('se sale de su recuadro', texto); }
      if ((c = e.closest('.col'))) { k = c.getBoundingClientRect(); if (x0 < k.left - 2 || x1 > k.right + 2) di('se sale de su columna', texto); }
      // 4. nothing cuts it: hidden overflow, an ellipsis or a clamp
      for (a = e; a && a !== raiz.parentElement && !a.ownerSVGElement; a = a.parentElement) {
        var z = getComputedStyle(a); if (z.overflowX === 'visible' && z.overflowY === 'visible') continue;
        k = a.getBoundingClientRect();
        if (x0 < k.left - 2 || x1 > k.right + 2 || y0 < k.top - 2 || y1 > k.bottom + 2) di(rueda === a ? 'media fila' : 'cortado', texto);
        if ((z.textOverflow === 'ellipsis' && a.scrollWidth > a.clientWidth + 1) || (z.webkitLineClamp !== 'none' && a.scrollHeight > a.clientHeight + 3)) di('cortado con …', texto);
      }
      // 5. a word that isn't endless stays in one piece
      if (rs.length > 1) for (var re = /[^\s\/·—–-]{3,16}(?=[\s\/·—–-]|$)/g, w1; (w1 = re.exec(texto));) {
        if (w1.index && !/[\s\/·—–-]/.test(texto[w1.index - 1])) continue;
        r.setStart(nodo, w1.index); r.setEnd(nodo, w1.index + w1[0].length); var ts = [].filter.call(r.getClientRects(), function (q) { return q.width > .5; });
        if (ts.length > 1 && Math.abs(ts[0].top - ts[ts.length - 1].top) > px * .5) di('palabra partida', w1[0]);
      }
      // and never over the frame at the foot of «Tu salud»
      if ((c = e.closest('.pagina')) && !e.closest('.medico') && (c = c.querySelector('.medico'))) { k = c.getBoundingClientRect(); if (y1 > k.top - 4) di('pisa el recuadro de abajo', texto); }
      // 6. a list ends above the keys at the foot
      if ((c = e.closest('.lista')) && (a = document.querySelector('.vista:not(.sale) .pie')) && y1 > a.getBoundingClientRect().top) di('pisa el pie', texto);
      rs.forEach(function (q) { var y = (q.top + q.bottom) / 2; lineas.push([q.left, q.right, y - px * .36, y + px * .36, texto, e]); });
    }
  });
  // 7. no text on top of another
  for (var i = 0; i < lineas.length; i++) for (var j = i + 1; j < lineas.length; j++) {
    var p = lineas[i], q = lineas[j]; if (p[5] === q[5]) continue;
    if (Math.min(p[1], q[1]) - Math.max(p[0], q[0]) > 3 && Math.min(p[3], q[3]) - Math.max(p[2], q[2]) > 4) di('se pisan', p[4].slice(0, 26) + ' / ' + q[4].slice(0, 26));
  }
  return {n: n, mal: Object.keys(mal)};
};

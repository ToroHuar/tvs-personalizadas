/* The one rule for every text of Aurora on both TVs (Tony, 2026-12-26: «que ningún texto salga de ningún recuadro»).
 *
 * A text goes down a line, its frame grows, and only then its letters get smaller, never under what is read from afar. A
 * list that still doesn't fit leaves out its last things, whole. Nothing is ever cut halfway: no `nowrap`, `ellipsis` or
 * `line-clamp` in the styles; whoever draws a panel calls Texto.cabe on it. tests/textos checks it before any package.
 *
 * It measures only what was just written, before it is in sight, and what fits (nearly always) costs one layout. ES5 only. */
(function () {
  'use strict';

  function lista(q) { return Array.prototype.slice.call(q); }
  /** The elements with words of their own. */
  function conTexto(caja) {
    return lista(caja.querySelectorAll('*')).concat(caja).filter(function (e) {
      if (e.ownerSVGElement || !e.style) return false;
      for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.data)) return true;
      return false;
    });
  }
  /** Something in it is wider than its place (a word that can't go down a line). */
  function ancho(caja) {
    var l = lista(caja.querySelectorAll('*')).concat(caja), i;
    for (i = 0; i < l.length; i++) if (l[i].clientWidth && l[i].scrollWidth > l[i].clientWidth + 1) return true;
    return false;
  }

  /**
   * Makes everything in `caja` fit, and returns whether it did.
   * op.alto: the most it may measure (its own offsetHeight, or `mide()`); op.piso and op.ancha: the smallest letter, for the
   * text and for the wide Michroma titles; op.quita: [[what goes, from the last one, how many stay], …] when not even that
   * is enough.
   */
  function cabe(caja, op) {
    var piso = op.piso || 18, ancha = op.ancha || 16, letras = null, z, q, l, i;
    function bien() { return (op.mide ? op.mide() : caja.offsetHeight) <= op.alto + 1 && !ancho(caja); }
    /** Every letter at `k` of its size; false when none can go lower. */
    function letra(k) {
      var x, baja = false;
      if (!letras) letras = conTexto(caja).map(function (e) {
        var s = window.getComputedStyle(e), px = parseFloat(s.fontSize);
        return {e: e, px: px, min: Math.min(px, /^["']?Michroma/.test(s.fontFamily) ? ancha : piso)};
      });
      for (i = 0; i < letras.length; i++) {
        x = Math.max(letras[i].min, Math.round(letras[i].px * k * 2) / 2);
        if (x > letras[i].min) baja = true;
        letras[i].e.style.fontSize = x + 'px';
      }
      caja.letras = letras;
      caja.rotas = caja.rotas || [];
      return baja;
    }
    if (caja.letras) {   // it already had other words
      for (i = 0; i < caja.letras.length; i++) caja.letras[i].e.style.fontSize = '';
      caja.letras = null;
      for (i = 0; i < caja.rotas.length; i++) caja.rotas[i].className = caja.rotas[i].className.replace(' quiebra', '');
    }
    if (bien()) return true;
    for (z = .94; z > .3; z -= .06) { q = letra(z); if (bien()) return true; if (!q) break; }
    if (ancho(caja)) {   // an endless word (an address, a file's name): it is the only thing that may split
      caja.rotas = letras.map(function (x) { return x.e; }).filter(function (e) {
        return e.clientWidth ? e.scrollWidth > e.clientWidth + 1 : e.offsetWidth > e.parentNode.clientWidth + 1;
      });
      for (i = 0; i < caja.rotas.length; i++) caja.rotas[i].className += ' quiebra';
      for (z = 1; z > .3; z -= .06) { q = letra(z); if (bien()) return true; if (!q) break; }
    }
    for (q = 0; op.quita && q < op.quita.length; q++) {
      l = lista(caja.querySelectorAll(op.quita[q][0]));
      while (l.length > op.quita[q][1]) { z = l.pop(); z.parentNode.removeChild(z); if (bien()) return true; }
    }
    return bien();
  }

  /** The kitchen's places of a fixed size: each .aj fits its data-w × data-h, down to 32 px, and then takes another line. */
  function ajusta(dentro) {
    lista(dentro.querySelectorAll('.aj')).forEach(function (e) {
      var w = +e.getAttribute('data-w'), h = +e.getAttribute('data-h'), z = parseFloat(window.getComputedStyle(e).fontSize);
      if (e.className.indexOf('entero') > 0) e.style.maxWidth = w + 'px';
      while (z > 32 && (e.offsetWidth > w || e.offsetHeight > h)) { z = Math.max(32, z - 2); e.style.fontSize = z + 'px'; }
      if (e.offsetHeight > h && e.className.indexOf('entero') > 0) e.style.lineHeight = '1.06';
      if (e.offsetWidth > w) { e.style.maxWidth = w + 'px'; e.style.whiteSpace = 'normal'; }
    });
  }

  window.Texto = {cabe: cabe, ajusta: ajusta};
})();

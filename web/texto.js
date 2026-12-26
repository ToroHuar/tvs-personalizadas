/* The one rule for every text of Aurora on both TVs (Tony, 2026-12-26: «que ningún texto salga de ningún recuadro»).
 *
 * A text goes down a line, its frame grows, and only then its letters get smaller, never under what is read from afar:
 * what is too wide, by itself; all of them, only when the whole is too tall. A list that still doesn't fit leaves out its
 * last things, whole. Nothing is ever cut halfway: no `nowrap`, `ellipsis` or `line-clamp` in the styles; whoever draws a panel calls Texto.cabe on it. tests/textos checks it before any package.
 *
 * It measures only what was just written, before it is in sight, and what fits (nearly always) costs one layout. ES5 only. */
(function () {
  'use strict';

  function lista(q) { return Array.prototype.slice.call(q); }
  /** Everything in it that holds words, itself included: what is around them too, or the lines would stay as far apart. */
  function conTexto(caja) {
    return lista(caja.querySelectorAll('*')).concat(caja).filter(function (e) { return !('ownerSVGElement' in e) && /\S/.test(e.textContent); });
  }
  /** What is wider than its place (a word that can't go down a line): the innermost ones. A drawing isn't a text. */
  function anchas(caja) {
    var l = lista(caja.querySelectorAll('*')).concat(caja).filter(function (e) { return !('ownerSVGElement' in e) && e.clientWidth && e.scrollWidth > e.clientWidth + 1; });
    return l.filter(function (e) { return !l.some(function (o) { return o !== e && e.contains(o); }); });
  }

  /**
   * Makes everything in `caja` fit, and returns whether it did.
   * op.alto: the most it may measure (its own offsetHeight, or `mide()`); op.piso and op.ancha: the smallest letter, for the
   * text and for the wide Michroma titles; op.quita: [[what goes, from the last one, how many stay], …] when not even that
   * is enough.
   */
  function cabe(caja, op) {
    var piso = op.piso || 18, ancha = op.ancha || 16, toque = {letras: [], rotas: []}, z, q, l, n;
    function alto() { return (op.mide ? op.mide() : caja.offsetHeight) <= op.alto + 1; }
    /** The letters of `e`, with their size now. */
    function letras(e) {
      return conTexto(e).map(function (x) {
        var s = window.getComputedStyle(x), px = parseFloat(s.fontSize);
        toque.letras.push(x);
        return {e: x, px: px, min: Math.min(px, /^["']?Michroma/.test(s.fontFamily) ? ancha : piso)};
      });
    }
    /** Smaller and smaller, down to the floor, until `bien`. */
    function baja(t, bien) {
      for (var k = .94, x, sigue = true; sigue; k -= .06) {
        sigue = false;
        t.forEach(function (o) { x = Math.max(o.min, Math.round(o.px * k * 2) / 2); if (x > o.min) sigue = true; o.e.style.fontSize = x + 'px'; });
        if (bien()) return true;
      }
      return false;
    }
    /** Only what is too wide gets smaller; an endless word (an address, a file's name) is the only thing that may split. */
    function estrecha(e) {
      function cabeYa() { return e.scrollWidth <= e.clientWidth + 1; }
      var t = letras(e);
      if (baja(t, cabeYa)) return;
      t.forEach(function (o) { o.e.style.fontSize = o.px + 'px'; });
      e.className += ' quiebra'; toque.rotas.push(e);
      if (!cabeYa()) baja(t, cabeYa);
    }
    if (caja.toque) {   // it already had other words
      caja.toque.letras.forEach(function (e) { e.style.fontSize = ''; });
      caja.toque.rotas.forEach(function (e) { e.className = e.className.replace(' quiebra', ''); });
    }
    caja.toque = toque;
    for (n = 0; n < 4 && (l = anchas(caja)).length; n++) {
      l = l.filter(function (e) { return toque.rotas.indexOf(e) < 0; });
      if (!l.length) break;
      l.forEach(estrecha);
    }
    if (alto() || baja(letras(caja), alto)) return !anchas(caja).length;
    for (q = 0; op.quita && q < op.quita.length; q++) {
      l = lista(caja.querySelectorAll(op.quita[q][0]));
      while (l.length > op.quita[q][1]) { z = l.pop(); z.parentNode.removeChild(z); if (alto()) return !anchas(caja).length; }
    }
    return false;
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

#!/usr/bin/env python3
"""No package of Aurora leaves here with a text out of its frame, on either TV (Tony, 2026-12-26).

    python3 tools/textos.py            # tests every screen, unless these same files already passed
    python3 tools/textos.py --siempre  # tests them again

build.sh and webos/build.py call it for home_style=aurora only (the generic builds need neither Node nor Playwright), and
webos/install.py asks `sellado` whether the package it is about to send came out of a build that passed. First the test
itself is tested: with a card that can't break its lines, it has to fail. What passed is kept in aurora.local/textos/.
"""
import hashlib
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GUARDA = os.path.join(ROOT, 'aurora.local', 'textos')
PASO, PAQUETE = os.path.join(GUARDA, 'paso.txt'), os.path.join(GUARDA, 'paquete.txt')


def huella():
    """The fingerprint of everything that decides how a text looks: the page, its fonts and names, and the test."""
    h = hashlib.sha256()
    for carpeta in ('web', 'app/assets', 'tests/textos', 'tools/webapp.py', 'tools/textos.py'):
        base = os.path.join(ROOT, carpeta)
        rutas = [base] if os.path.isfile(base) else sorted(os.path.join(d, f) for d, _, fs in os.walk(base) for f in fs)
        for ruta in rutas:
            with open(ruta, 'rb') as f:
                h.update(os.path.relpath(ruta, ROOT).replace(os.sep, '/').encode() + b'\0' + f.read().replace(b'\r\n', b'\n') + b'\0')
    return h.hexdigest()


def _lee(ruta):
    try:
        with open(ruta, encoding='ascii') as f:
            return f.read().strip()
    except OSError:
        return ''


def _guarda(ruta, texto):
    os.makedirs(GUARDA, exist_ok=True)
    with open(ruta, 'w', encoding='ascii') as f:
        f.write(texto + '\n')


def exige(siempre=False):
    """Leaves with an error unless every text of both TVs is inside its frame."""
    esta = huella()
    if not siempre and _lee(PASO) == esta:
        print('Texts: these same files already passed.')
        return
    prueba = ['node', os.path.join(ROOT, 'tests', 'textos', 'textos.mjs')]
    rota = subprocess.run(prueba + ['--rompe', '--solo', 'largo tarjeta', '--a-la-vez', '1'], capture_output=True, text=True, encoding='utf-8')
    if rota.returncode != 1 or 'se sale de su recuadro' not in rota.stdout:
        sys.exit('The test of the texts no longer notices a text out of its frame:\n' + rota.stdout[-800:] + rota.stderr[-800:])
    if subprocess.run(prueba).returncode:
        sys.exit('A text is out of its frame (above): no package until it passes.')
    if huella() != esta:
        sys.exit('The files changed while they were being tested: run it again.')
    _guarda(PASO, esta)


def _de(ruta):
    with open(ruta, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def sella(paquete):
    """Notes down that this package came out of files that passed."""
    _guarda(PAQUETE, _de(paquete))


def sellado(paquete):
    return _lee(PAQUETE) == _de(paquete)


if __name__ == '__main__':
    exige('--siempre' in sys.argv)

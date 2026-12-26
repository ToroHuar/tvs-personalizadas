"""What the LG (webos/build.py) and Samsung (tizen/build.py) packages share: the settings and the web app's files.

The settings come from config.properties, the same file as the Android build. --generic leaves it out (the GitHub
release is built that way): no TMDB key, and the TV's time zone picks the city, the currency and the region.
"""
import io
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import translate  # noqa: E402  (the catalogues and the keys the web app uses)

GENERIC = {'tmdbKey': '', 'tmdbRegion': '', 'latitude': '', 'longitude': '', 'city': '', 'language': 'auto',
           'currency': '', 'temperature': 'auto', 'theme': 'auto', 'showCrypto': True, 'hideAnimation': False, 'hideApps': [],
           'shelfApps': [], 'drawerFirst': False, 'openPicksIn': 'apps', 'clockFormat': 'auto',
           'homeStyle': 'freemytv', 'auroraVariant': 'sala', 'auroraFeed': '', 'auroraAlarm': '', 'auroraAlarmaUna': '', 'auroraReposo': ''}


def config_from_args(args):
    """The settings for these command-line arguments (--generic, --config PATH or config.properties)."""
    if '--generic' in args:
        return dict(GENERIC)
    path = os.path.join(ROOT, 'config.properties')
    if '--config' in args:
        path = os.path.abspath(args[args.index('--config') + 1])
    return read_config(path)


def read_config(path):
    if not os.path.exists(path):
        shutil.copy(os.path.join(ROOT, 'config.example.properties'), path)
        print('Created config.properties: add your TMDB key and your city there (optional), then build again.')
    values = {}
    try:
        with open(path, encoding='utf-8-sig') as f:
            lines = f.readlines()
    except UnicodeDecodeError:   # Notepad's "Unicode" is UTF-16
        sys.exit('config.properties is saved as UTF-16 (Notepad\'s "Unicode"). Save it as UTF-8 and build again.')
    for line in lines:
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        values[key.strip()] = value.strip().strip('"')

    def number(key, default):
        v = values.get(key, '') or default
        if not re.match(r'^-?\d+(\.\d+)?$', v):
            sys.exit('config.properties: %s must be a number (got "%s")' % (key, v))
        return v

    return {
        'tmdbKey': values.get('tmdb_key', ''),
        'tmdbRegion': values.get('tmdb_region', 'US') or 'US',
        'latitude': number('latitude', '40.7128'),
        'longitude': number('longitude', '-74.0060'),
        'city': values.get('city', ''),
        'language': values.get('language', 'auto') or 'auto',
        'currency': values.get('currency', 'USD') or 'USD',
        'temperature': values.get('temperature', 'auto') or 'auto',
        'theme': values.get('theme', 'auto') or 'auto',
        'showCrypto': values.get('show_crypto', 'true').lower() != 'false',
        'hideAnimation': values.get('hide_animation', 'false').lower() == 'true',
        'hideApps': [s.strip() for s in values.get('hide_apps', '').split(',') if s.strip()],
        # Where Home Settings' Picks from switches start, as on Android (Prefs.offServices): netflix, prime, disney...
        'hideServices': [s.strip().lower() for s in values.get('hide_services', '').split(',') if s.strip()],
        # Samsung: a pick opens its title's page in its app (Watchmode's free plan: 2,500 requests a month).
        'watchmodeKey': values.get('watchmode_key', '').strip(),
        'shelfApps': [s.strip() for s in values.get('shelf_apps', '').split(',') if s.strip()],
        'drawerFirst': values.get('drawer_first', 'false').lower() == 'true',
        # Samsung: Home pressed in an app opened from here brings Free My TV back. It changes the package's manifest
        # (tizen/build.py), so only a build that asks for it carries it; the release doesn't.
        'homeButton': values.get('samsung_home_button', 'false').lower() == 'true',
        'openPicksIn': 'nuvio' if values.get('open_picks_in', '').strip().lower() == 'nuvio' else 'apps',
        # 24 or 12 forces the clock; auto follows the language's catalogue.
        'clockFormat': values.get('clock_format', '').strip() if values.get('clock_format', '').strip() in ('24', '12') else 'auto',
        # Lima: ToroHuar's Aurora home (web/aurora.js) in place of the usual one, its layout, and where its data comes from.
        'homeStyle': 'aurora' if values.get('home_style', '').strip().lower() == 'aurora' else 'freemytv',
        'auroraVariant': 'cuarto' if values.get('aurora_variant', '').strip().lower() == 'cuarto' else 'sala',
        'auroraFeed': values.get('aurora_feed', '').strip(),
        'auroraAlarm': values.get('aurora_alarm', '').strip(),   # HH:mm: Aurora wakes him (room only)
        'auroraAlarmaUna': values.get('aurora_alarm_una', '').strip(),   # yyyy-MM-dd HH:mm: another hour, that date only
        'auroraReposo': values.get('aurora_reposo', '').strip(),   # minutes without a key until the panels come out big
    }


def coins():
    """The coins' logos from the Android app's vector drawables, as SVG paths (BTC, ETH, SOL, USDT)."""
    out = []
    for name in ('btc', 'eth', 'sol', 'usdt'):
        with open(os.path.join(ROOT, 'app', 'res', 'drawable', 'coin_%s.xml' % name), encoding='utf-8') as f:
            out.append(re.findall(r'android:pathData="([^"]+)"', f.read()))
    return out


def catalogues():
    """Each language's catalogue (app/assets/i18n), with only the keys the web app uses: {lang: {key: text}}."""
    keys = translate.web_keys()
    return {lang: {k: v for k, v in sorted(translate.load(lang).items()) if k in keys} for lang in translate.languages()}


# Aurora's pictures are thumbnails, 128 x 72 at most on screen: twice that keeps them sharp at the LG's 4K.
THUMB = (256, 144)
PICTURES = ('.jpg', '.jpeg', '.png', '.webp')


def thumbnail(name, data):
    """A picture cut to THUMB (cover, centred), so the TV decodes a few kilobytes, not a whole poster.

    Measured on the LG (2026-12-11): after a minute standing still the TV drops decoded pictures, and opening Tu día
    waited 87 ms to decode a 1600 x 623 JPEG again for a 128 x 72 box. Needs Pillow; without it the picture goes as is."""
    try:
        from PIL import Image
    except ImportError:
        print('Pillow is missing: aurora/%s goes at full size (slower on the TV).' % name)
        return data
    im = Image.open(io.BytesIO(data))
    if im.size[0] <= THUMB[0] and im.size[1] <= THUMB[1]:
        return data
    w, h = THUMB
    scale = max(float(w) / im.size[0], float(h) / im.size[1])
    im = im.convert('RGB').resize((int(round(im.size[0] * scale)), int(round(im.size[1] * scale))), Image.LANCZOS)
    left, top = (im.size[0] - w) // 2, (im.size[1] - h) // 2
    buf = io.BytesIO()
    fmt = 'JPEG' if name.lower().endswith(('.jpg', '.jpeg')) else 'WEBP'
    im.crop((left, top, left + w, top + h)).save(buf, fmt, quality=86)
    return buf.getvalue()


def files(config, made_by):
    """The web app's files, {path inside the app: bytes}: web/, the settings, the catalogues, the app's symbols and font."""
    out = {}
    web = os.path.join(ROOT, 'web')
    for name in sorted(os.listdir(web)):
        if os.path.isdir(os.path.join(web, name)):
            continue
        with open(os.path.join(web, name), 'rb') as f:
            out[name] = f.read()
    # Aurora's sample data and its pictures are personal: they live in aurora.local/, out of git, and only a local
    # build carries them (aurora/ in the app, the data in CONFIG.auroraSample).
    local = os.path.join(ROOT, 'aurora.local')
    if config.get('homeStyle') == 'aurora' and not os.path.isdir(os.path.join(local, 'voz')):
        # A new worktree doesn't have it: installing that build would silently take the spoken greeting off the TV.
        print('WARNING: no aurora.local/voz here: this build has no spoken greeting. Copy aurora.local/ from another worktree.',
              file=sys.stderr)
    if config.get('homeStyle') == 'aurora' and os.path.isdir(local):
        config = dict(config)
        for name in sorted(os.listdir(local)):
            path = os.path.join(local, name)
            if os.path.isdir(path):
                continue
            with open(path, 'rb') as f:
                if name == 'ejemplo.json':
                    config['auroraSample'] = json.loads(f.read().decode('utf-8'))
                elif name.lower().endswith(PICTURES):
                    out['aurora/' + name] = thumbnail(name, f.read())
        # Aurora's voice saying the greeting (aurora.local/voz/<greeting>-<name>.mp3), listed so the page knows them.
        voices = os.path.join(local, 'voz')
        if os.path.isdir(voices):
            config['auroraVoz'] = sorted(n for n in os.listdir(voices) if n.endswith('.mp3'))
            for name in config['auroraVoz']:
                with open(os.path.join(voices, name), 'rb') as f:
                    out['aurora/voz/' + name] = f.read()
    # Aurora's interface sounds (web/sonido/, made with generador-sonido) and her recorded alarm sentences
    # (web/sonido/voz/): not personal, so they live in git.
    sounds = os.path.join(web, 'sonido')
    if config.get('homeStyle') == 'aurora' and os.path.isdir(sounds):
        for folder, _, names in sorted(os.walk(sounds)):
            for name in sorted(names):
                rel = os.path.relpath(os.path.join(folder, name), sounds).replace(os.sep, '/')
                with open(os.path.join(folder, name), 'rb') as f:
                    out['sonido/' + rel] = f.read()
    # The dishes and the ingredients of Aurora's recipes (web/recetas/, web/cosas/), for cocina.js and acocinar.js.
    for folder in ('recetas', 'cosas'):
        pictures = os.path.join(web, folder)
        if config.get('homeStyle') == 'aurora' and os.path.isdir(pictures):
            for name in sorted(os.listdir(pictures)):
                with open(os.path.join(pictures, name), 'rb') as f:
                    out[folder + '/' + name] = f.read()
    icons = os.path.join(web, 'icons')
    for name in sorted(os.listdir(icons)):
        with open(os.path.join(icons, name), 'rb') as f:
            out['icons/' + name] = f.read()
    out['config.js'] = ('/* Generated by %s. */\nwindow.CONFIG = %s;\n'
                        % (made_by, json.dumps(config, ensure_ascii=False))).encode('utf-8')
    out['coins.js'] = ('window.COINS = %s;\n' % json.dumps(coins())).encode('utf-8')
    out['i18n.js'] = ('/* Generated by %s from app/assets/i18n. */\nwindow.I18N_CATALOGUES = %s;\n'
                      % (made_by, json.dumps(catalogues(), ensure_ascii=False, separators=(',', ':')))).encode('utf-8')
    symbols = os.path.join(ROOT, 'app', 'assets', 'symbols')
    for name in sorted(os.listdir(symbols)):
        if name.endswith('.png') or name.startswith('LICENSE'):
            with open(os.path.join(symbols, name), 'rb') as f:
                out['symbols/' + name] = f.read()
    for name in ('InterVariable.ttf', 'OFL.txt'):
        with open(os.path.join(ROOT, 'app', 'assets', 'fonts', name), 'rb') as f:
            out['fonts/' + name] = f.read()
    # Inter in fixed weights for Chromium before 62 (home.css's @font-face); the variable font above stays for WOFF2-less
    # Tizen 2.4. Same family, same OFL licence.
    fonts = os.path.join(web, 'fonts')
    for name in sorted(os.listdir(fonts)):
        if name.endswith('.woff2'):
            with open(os.path.join(fonts, name), 'rb') as f:
                out['fonts/' + name] = f.read()
    return out


def preview(app, out_dir):
    """Leaves the app's files in out_dir, to open index.html in a browser."""
    if os.path.isdir(out_dir):
        shutil.rmtree(out_dir)
    for path, content in app.items():
        target = os.path.join(out_dir, path)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, 'wb') as f:
            f.write(content)

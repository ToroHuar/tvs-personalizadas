#!/usr/bin/env python3
"""Installs YouTube without ads (youtube-webos) on an LG TV in Developer Mode, under an id of its own.

    python3 webos/youtube_adfree.py 192.168.100.10 youtube.leanback.v4_0.5.3_all.ipk

The .ipk is youtube-webos' release (github.com/webosbrew/youtube-webos/releases, MIT; 0.5.3 is 479722 bytes, SHA-256
9c4f1dd0b04fd712adb6a9a1c5838da49b1003cd96de8354c10467b52d73259d). Download it yourself: this script fetches nothing.

Why an id of its own: youtube-webos ships as youtube.leanback.v4, the id of LG's own YouTube, so that it takes its place.
On webOS 25 (LG 55QNED73A, 2026) it doesn't: LG's native YouTube (cobalt, in /media/cryptofs/apps) wins, and anything
that launches youtube.leanback.v4 opens LG's app, with ads. So the package is rewritten as io.torohuar.youtube, titled
"YouTube sin anuncios", without dialAppName (casting from a phone stays with LG's app). Its code never names its own id.
Aurora's row (web/aurora.js, YT_LIBRE) opens this id and drops LG's YouTube from the row where it is installed.

Notes:
- Developer Mode apps go away when Developer Mode lapses; renew it (webos/renew.py) and run this again if it did.
- Don't remove a leftover youtube-webos installed as youtube.leanback.v4: dev/remove with LG's own id could touch LG's app.
- The installer streams its replies; the .ipk is removed from the TV only after they end (removed earlier, the install
  fails at "ipk parsing").
- Known upstream issue (#508, December 2026): on some TVs 0.5.3 stops playing after a minute. Not seen on the sala's LG.
"""
import io
import json
import os
import sys
import tarfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402
import install  # noqa: E402

OLD = 'youtube.leanback.v4'
NEW = 'io.torohuar.youtube'
TITLE = 'YouTube sin anuncios'
TEMP = '/media/developer/temp/youtube-adfree.ipk'


def repack(data):
    """youtube-webos' .ipk, as io.torohuar.youtube."""
    members = []
    for name, body in build.ar_members(data):
        if name.endswith('.tar.gz'):
            entries = []
            with tarfile.open(fileobj=io.BytesIO(body), mode='r:gz') as tar:
                for member in tar.getmembers():
                    content = tar.extractfile(member).read() if member.isfile() else None
                    path = member.name.replace(OLD, NEW)
                    if path.endswith('appinfo.json'):
                        info = json.loads(content.decode('utf-8'))
                        info['id'], info['title'] = NEW, TITLE
                        info.pop('dialAppName', None)
                        content = json.dumps(info, indent=2).encode('utf-8')
                    elif content is not None and (path.endswith('packageinfo.json') or path == 'control'):
                        content = content.replace(OLD.encode(), NEW.encode())
                    entries.append((path, content))
            body = build.tar_gz(entries)
        members.append((name, body))
    return build.ar(members)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    ip, source = sys.argv[1], sys.argv[2]
    with open(source, 'rb') as f:
        ipk = repack(f.read())
    key = install.saved_key(ip)
    print('Copying YouTube sin anuncios to the TV ...')
    install.ssh(ip, key, 'mkdir -p /media/developer/temp; cat > ' + TEMP, data=ipk)
    print('Installing ...')
    out = install.luna(ip, key, 'luna://com.webos.appInstallService/dev/install',
                       {'id': NEW, 'ipkUrl': TEMP, 'subscribe': True}, replies=20, wait=90)
    time.sleep(5)
    check = install.ssh(ip, key, 'rm -f %s; cat /media/developer/apps/usr/palm/applications/%s/appinfo.json' % (TEMP, NEW))
    if NEW not in (check.stdout or ''):
        sys.exit('Not installed. The installer said:\n' + out[-800:])
    print('Installed: "%s" (%s). Aurora\'s YouTube button opens it.' % (TITLE, NEW))


if __name__ == '__main__':
    main()

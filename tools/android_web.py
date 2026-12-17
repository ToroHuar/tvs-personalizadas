"""Aurora for the Android app: the same web app the LG gets (tools/webapp.py), written where build.sh packs it.

  python tools/android_web.py <out dir> [--config PATH]

build.sh runs it only with home_style=aurora: the page lands in <out dir>/aurora/ and AuroraActivity opens it.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import webapp  # noqa: E402


def main(args):
    if not args:
        sys.exit(__doc__)
    config = webapp.config_from_args(args[1:])
    if config.get('homeStyle') != 'aurora':
        sys.exit('android_web.py: config.properties has no home_style=aurora')
    webapp.preview(webapp.files(config, 'tools/android_web.py'), os.path.join(os.path.abspath(args[0]), 'aurora'))


if __name__ == '__main__':
    main(sys.argv[1:])

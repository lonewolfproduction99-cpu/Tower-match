"""Downloads the Sketchfab models listed in art/models.json into art/third_party/sketchfab/<key>/.

The glTF files are large and stay out of git (only each model's license.txt is committed).
Sketchfab's download API needs an account token: set SKETCHFAB_TOKEN, or run where a proxy
adds the Authorization header for api.sketchfab.com.

    SKETCHFAB_TOKEN=... python3 tools/art/fetch_models.py [key ...]
"""
import io
import json
import os
import sys
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEST = os.path.join(ROOT, 'art', 'third_party', 'sketchfab')


def get(url, auth=True):
    req = urllib.request.Request(url)
    token = os.environ.get('SKETCHFAB_TOKEN')
    if auth and token:
        req.add_header('Authorization', f'Token {token}')
    with urllib.request.urlopen(req, timeout=600) as r:
        return r.read()


def main():
    cfg = json.load(open(os.path.join(ROOT, 'art', 'models.json')))
    want = sys.argv[1:]
    for key, src in cfg['sources'].items():
        if want and key not in want:
            continue
        out = os.path.join(DEST, key)
        if os.path.exists(os.path.join(out, 'scene.gltf')):
            print('have', key)
            continue
        info = json.loads(get(f"https://api.sketchfab.com/v3/models/{src['uid']}/download"))
        data = get(info['gltf']['url'], auth=False)  # a signed storage URL
        zipfile.ZipFile(io.BytesIO(data)).extractall(out)
        print('fetched', key, len(data) // 1024, 'KB')


if __name__ == '__main__':
    main()

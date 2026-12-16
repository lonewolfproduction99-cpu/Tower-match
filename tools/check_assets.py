"""Checks that every shipped asset has a recorded human-made source, and writes CREDITS.md.

    python3 tools/check_assets.py            # report
    python3 tools/check_assets.py --release  # fail if anything is unrecorded or a placeholder
"""
import fnmatch
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(ROOT, 'art', 'asset_sources.json')))
files = sorted(glob.glob(os.path.join(ROOT, 'public', 'assets', '**', '*.*'), recursive=True))
files += sorted(glob.glob(os.path.join(ROOT, 'node_modules', '@fontsource', 'lilita-one', 'files', 'lilita-one-latin-400-normal.woff*')))
bad, used = [], {}
for f in files:
    rel = os.path.relpath(f, ROOT)
    e = next((e for e in cfg['entries'] if fnmatch.fnmatch(rel, e['pattern'])), None)
    if not e or e['source'] not in ('owner', 'third-party'):
        bad.append((rel, e['source'] if e else 'unrecorded'))
        continue
    used.setdefault(e.get('pack', e['source']), 0)
    used[e.get('pack', e['source'])] += 1
for pack in used:
    if pack in cfg['packs'] and pack != 'lilita_one':
        if not os.path.exists(os.path.join(ROOT, 'art', 'third_party', pack, 'License.txt')):
            bad.append((pack, 'licence file missing'))

lines = ['# Credits', '', 'Tower Match uses no generative AI in anything players see or hear.', '']
for pack, n in used.items():
    p = cfg['packs'].get(pack, {})
    lines.append(f"- **{pack}**: {p.get('author', pack)}, {p.get('licence', '')}, {p.get('url', '')} ({n} files)")
open(os.path.join(ROOT, 'CREDITS.md'), 'w').write('\n'.join(lines) + '\n')

print(f'{len(files) - len(bad)} of {len(files)} files are recorded as human-made')
for rel, why in bad:
    print(f'  {why}: {rel}')
if '--release' in sys.argv and bad:
    sys.exit(1)

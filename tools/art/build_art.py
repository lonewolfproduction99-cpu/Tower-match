"""Builds the game's sprites in public/assets/ from the third-party sources in art/third_party/.

Every source here is human-made: Kenney (CC0), game-icons.net (CC-BY 3.0) and the
Sketchfab models (CC-BY 4.0) that tools/art/render_3d.py renders into art/renders/.
This script only crops, resizes, tints and layers them. Nothing is generated.

    python3 tools/art/build_art.py

Needs Pillow, numpy, scipy, and node with Playwright (for SVG rendering). It also writes
src/asset_manifest.json, which the Preload scene reads.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TP = os.path.join(ROOT, 'art', 'third_party')
OUT = os.path.join(ROOT, 'public', 'assets')
OUTLINE = (53, 53, 65, 255)  # the New Platformer Pack's outline colour

PZ = 'kenney_puzzle_pack_2'
UFO = 'kenney_alien_ufo_pack'
UI = 'kenney_ui_pack'
GI = 'game_icons'
REN = os.path.join(ROOT, 'art', 'renders')  # Blender renders of the Sketchfab models (render_3d.py)

# Board gems: a dark Kenney tile, tinted, with a glowing game-icons.net glyph.
GEMS = {
    'red': ('lorc/auto-repair.svg', '#ef4444'),
    'blue': ('lorc/energy-shield.svg', '#38bdf8'),
    'yellow': ('lorc/laser-blast.svg', '#facc15'),
    'green': ('delapouite/heavy-bullets.svg', '#84cc16'),
    'orange': ('delapouite/flamethrower.svg', '#f97316'),
    'pink': ('lorc/radar-sweep.svg', '#e879f9'),
    'junk': ('delapouite/cargo-crate.svg', '#78716c'),
}

# key: (pack, source path, options). Options:
#   size: longest side in px  | height: height in px | outline: px of dark outline
#   flip: mirror horizontally | vector: render this SVG
#   render: a PNG from art/renders | group: frames that share one crop box
SPRITES = {
    # Particles and special-gem marks.
    **{f'fx_white_{i}': (PZ, f'PNG/Particles white/particleWhite_{i}.png', {}) for i in range(1, 8)},
    **{f'fx_yellow_{i}': (PZ, f'PNG/Particles yellow/particleYellow_{i}.png', {}) for i in range(1, 8)},
    # Shots and hits.
    'shield_dome': (UFO, 'PNG/dome.png', {'height': 520}),
    'beam_yellow': (UFO, 'PNG/laserYellow1.png', {}),
    'burst_yellow': (UFO, 'PNG/laserYellow_burst.png', {}),
    'burst_pink': (UFO, 'PNG/laserPink_burst.png', {}),
    'burst_blue': (UFO, 'PNG/laserBlue_burst.png', {}),
    'burst_green': (UFO, 'PNG/laserGreen_burst.png', {}),
    'ring_pink': (UFO, 'PNG/laserPink3.png', {}),
    'icon_check': (UI, 'PNG/Green/Double/icon_checkmark.png', {}),
}
# Kaiju (facing left), weapons (facing right), the tower: 1.5x their size on screen.
for key, n, h in (('k_grimhound', 8, 300), ('k_insectoid', 8, 330), ('k_scourger', 8, 480)):
    for i in range(n):
        SPRITES[f'{key}_{i}'] = ('sketchfab', f'{key}_{i}.png', {'render': 1, 'height': h, 'group': key})
for key, h in (('k_turtle', 380), ('k_wrecker', 330), ('w_autocannon', 150), ('w_emitter', 150), ('w_flamer', 170),
               ('w_dish', 210), ('w_shieldgen', 170), ('w_drone', 120), ('t_tower', 640)):
    SPRITES[key] = ('sketchfab', f'{key}.png', {'render': 1, 'height': h, 'gain': 1.4 if key.startswith('w_') else 1})

# City layers per stage theme: (far skyline multiply, far haze colour, haze amount, near multiply).
THEMES = {
    'ember': ((1.0, 0.55, 0.4), (70, 28, 22), 0.55, (0.8, 0.45, 0.35)),
    'toxic': ((0.55, 0.85, 0.5), (24, 46, 30), 0.55, (0.45, 0.6, 0.4)),
    'storm': ((0.5, 0.6, 1.0), (26, 30, 58), 0.55, (0.45, 0.5, 0.75)),
}


def render_svgs(jobs, scale_for):
    """Renders SVGs with Chromium. jobs: list of (svg_path, out_png, scale)."""
    by_scale = {}
    for svg, out, scale in jobs:
        by_scale.setdefault(scale, []).extend([svg, out])
    for scale, args in by_scale.items():
        subprocess.run(['node', os.path.join(ROOT, 'tools', 'art', 'render_svg.mjs'), str(scale), *args], check=True)


def outline(im, px):
    a = np.asarray(im)[:, :, 3] > 40
    pad = px + 2
    a = np.pad(a, pad)
    y, x = np.ogrid[-px:px + 1, -px:px + 1]
    disk = x * x + y * y <= px * px
    grown = ndimage.binary_dilation(a, structure=disk)
    ring = Image.fromarray((grown * 255).astype(np.uint8), 'L')
    base = Image.new('RGBA', ring.size, OUTLINE[:3] + (0,))
    base.putalpha(ring)
    canvas = Image.new('RGBA', ring.size, (0, 0, 0, 0))
    canvas.alpha_composite(base)
    canvas.alpha_composite(im, (pad, pad))
    return canvas


def fit(im, opt):
    if 'height' in opt:
        h = opt['height']
        w = round(im.width * h / im.height)
    elif 'size' in opt:
        k = opt['size'] / max(im.size)
        w, h = round(im.width * k), round(im.height * k)
    else:
        return im
    return im.resize((w, h), Image.LANCZOS)


def gem(color, icon_png):
    icon_path, c = GEMS[color]
    rgb = tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
    plate = Image.open(os.path.join(TP, PZ, 'PNG/Tiles black/tileBlack_25.png')).convert('RGBA').resize((150, 150), Image.LANCZOS)
    a = np.asarray(plate).astype(float)
    a[:, :, :3] = a[:, :, :3] * (0.45 + 0.8 * np.array(rgb) / 255)
    base = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    ic = Image.open(icon_png).convert('RGBA')
    ic.thumbnail((104, 104), Image.LANCZOS)
    m = ic.split()[3]
    off = ((150 - ic.width) // 2, (150 - ic.height) // 2)
    glyph = Image.new('RGBA', ic.size, rgb + (0,))
    glyph.putalpha(m)
    glow = Image.new('RGBA', (150, 150), (0, 0, 0, 0))
    glow.paste(glyph, off, glyph)
    glow = glow.filter(ImageFilter.GaussianBlur(7))
    g = np.asarray(glow).copy()
    g[:, :, 3] = np.clip(g[:, :, 3] * 2.2, 0, 255)
    base.alpha_composite(Image.fromarray(g))
    core = Image.new('RGBA', ic.size, tuple(min(255, v // 2 + 128) for v in rgb) + (0,))
    core.putalpha(m)
    base.alpha_composite(core, off)
    return base


def city(src, mul, haze_col, haze, width):
    im = Image.open(src).convert('RGBA')
    im = im.crop(im.getbbox())
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    a = np.asarray(im).astype(float)
    a[:, :, :3] = a[:, :, :3] * np.array(mul)
    if haze:
        a[:, :, :3] = a[:, :, :3] * (1 - haze) + np.array(haze_col) * haze
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


def main():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    tmp = tempfile.mkdtemp(prefix='towermatch_art_')
    manifest = {}

    def save(key, im):
        im.save(os.path.join(OUT, key + '.png'), optimize=True)
        manifest[key] = f'assets/{key}.png'

    # 1. Vector renders (icons for the gems).
    jobs = [(os.path.join(TP, GI, icon), os.path.join(tmp, f'icon_{c}.png'), 0.3) for c, (icon, _) in GEMS.items()]
    render_svgs(jobs, None)
    for c in GEMS:
        save(f'gem_{c}', gem(c, os.path.join(tmp, f'icon_{c}.png')))

    # 2. Shared crop boxes for animation frames, so they do not jitter.
    boxes = {}
    for key, (pack, rel, opt) in SPRITES.items():
        if opt.get('group'):
            bb = Image.open(os.path.join(REN, rel)).getbbox()
            g = boxes.get(opt['group'])
            boxes[opt['group']] = bb if not g else (min(g[0], bb[0]), min(g[1], bb[1]), max(g[2], bb[2]), max(g[3], bb[3]))

    # 3. Process and write.
    for key, (pack, rel, opt) in SPRITES.items():
        src = os.path.join(REN, rel) if opt.get('render') else os.path.join(TP, pack, rel)
        im = Image.open(src).convert('RGBA')
        box = boxes.get(opt.get('group')) or im.getbbox()
        if box:
            im = im.crop(box)
        im = fit(im, opt)
        if opt.get('gain', 1) != 1:
            a = np.asarray(im).astype(float)
            a[:, :, :3] = np.clip(a[:, :, :3] * opt['gain'], 0, 255)
            im = Image.fromarray(a.astype(np.uint8), 'RGBA')
        if opt.get('outline'):
            im = outline(im, opt['outline'])
        if opt.get('flip'):
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        save(key, im)

    # 4. City layers per theme.
    for name, (mul, haze_col, haze, near_mul) in THEMES.items():
        save(f'bgfar_{name}', city(os.path.join(REN, 'c_skyline.png'), mul, haze_col, haze, 1080))
        save(f'bgnear_{name}', city(os.path.join(REN, 'c_ruins.png'), [m * 1.6 for m in near_mul], haze_col, 0.1, 1080))

    with open(os.path.join(ROOT, 'src', 'asset_manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=1)
        f.write('\n')
    shutil.rmtree(tmp)
    print(f'{len(manifest)} sprites -> public/assets')


if __name__ == '__main__':
    main()

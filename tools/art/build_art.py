"""Builds the game's sprites in public/assets/ from the third-party sources in art/third_party/.

Every source here is human-made (Kenney, CC0). This script only crops, resizes, flips
and adds the shared dark outline, so that the flat packs match the outlined ones.
Nothing is generated.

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
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TP = os.path.join(ROOT, 'art', 'third_party')
OUT = os.path.join(ROOT, 'public', 'assets')
OUTLINE = (53, 53, 65, 255)  # the New Platformer Pack's outline colour

NP = 'kenney_new_platformer_pack'
PZ = 'kenney_puzzle_pack_2'
RB = 'kenney_robot_pack'
UFO = 'kenney_alien_ufo_pack'
IND = 'kenney_industrial_pack'
UI = 'kenney_ui_pack'

# key: (pack, source path, options). Options:
#   size: longest side in px  | height: height in px | outline: px of dark outline
#   flip: mirror horizontally | vector: render this SVG (or 'robots'/'ufos' sheet crop)
SPRITES = {
    # Board gems (Puzzle Pack II, outlined tiles).
    'gem_red': (PZ, 'PNG/Tiles red/tileRed_36.png', {'size': 150}),
    'gem_blue': (PZ, 'PNG/Tiles blue/tileBlue_29.png', {'size': 150}),
    'gem_yellow': (PZ, 'PNG/Tiles yellow/tileYellow_32.png', {'size': 150}),
    'gem_green': (PZ, 'PNG/Tiles green/tileGreen_27.png', {'size': 150}),
    'gem_orange': (PZ, 'PNG/Tiles orange/tileOrange_31.png', {'size': 150}),
    'gem_pink': (PZ, 'PNG/Tiles pink/tilePink_35.png', {'size': 150}),
    'gem_junk': (IND, 'PNG/Retina/platformIndustrial_057.png', {'size': 150, 'outline': 5}),
    # Particles and special-gem marks.
    **{f'fx_white_{i}': (PZ, f'PNG/Particles white/particleWhite_{i}.png', {}) for i in range(1, 8)},
    **{f'fx_yellow_{i}': (PZ, f'PNG/Particles yellow/particleYellow_{i}.png', {}) for i in range(1, 8)},
    # Enemies. Facing left (toward the tower).
    'swarmling_rest': (NP, 'Vector/Enemies/slime_spike_rest.svg', {'vector': 1, 'height': 230}),
    'swarmling_walk_a': (NP, 'Vector/Enemies/slime_spike_walk_a.svg', {'vector': 1, 'height': 230}),
    'swarmling_walk_b': (NP, 'Vector/Enemies/slime_spike_walk_b.svg', {'vector': 1, 'height': 230}),
    'brute_rest': (NP, 'Vector/Enemies/slime_block_rest.svg', {'vector': 1, 'height': 330}),
    'brute_walk_a': (NP, 'Vector/Enemies/slime_block_walk_a.svg', {'vector': 1, 'height': 330}),
    'brute_walk_b': (NP, 'Vector/Enemies/slime_block_walk_b.svg', {'vector': 1, 'height': 330}),
    'brute_jump': (NP, 'Vector/Enemies/slime_block_jump.svg', {'vector': 1, 'height': 330}),
    'walker_a': (RB, 'PNG/Side view/robot_blueDrive1.png', {'vector': 'robots', 'height': 300, 'outline': 8, 'flip': 1}),
    'walker_b': (RB, 'PNG/Side view/robot_blueDrive2.png', {'vector': 'robots', 'height': 300, 'outline': 8, 'flip': 1}),
    'colossus_a': (RB, 'PNG/Side view/robot_redDrive1.png', {'vector': 'robots', 'height': 420, 'outline': 10, 'flip': 1}),
    'colossus_b': (RB, 'PNG/Side view/robot_redDrive2.png', {'vector': 'robots', 'height': 420, 'outline': 10, 'flip': 1}),
    'drone': (UFO, 'PNG/shipBlue_manned.png', {'height': 250, 'outline': 6}),
    'colossus_pilot': (UFO, 'PNG/shipPink_manned.png', {'height': 320, 'outline': 7}),
    'shield_dome': (UFO, 'PNG/dome.png', {'vector': 'ufos', 'height': 520}),
    # Shots and hits.
    'beam_yellow': (UFO, 'PNG/laserYellow1.png', {}),
    'burst_yellow': (UFO, 'PNG/laserYellow_burst.png', {}),
    'burst_pink': (UFO, 'PNG/laserPink_burst.png', {}),
    'burst_blue': (UFO, 'PNG/laserBlue_burst.png', {}),
    'burst_green': (UFO, 'PNG/laserGreen_burst.png', {}),
    'ring_pink': (UFO, 'PNG/laserPink3.png', {}),
    # The tower is assembled from industrial parts in the Battle scene.
    'tw_block': (IND, 'PNG/Retina/platformIndustrial_029.png', {'outline': 4}),
    'tw_block2': (IND, 'PNG/Retina/platformIndustrial_030.png', {'outline': 4}),
    'tw_bay': (IND, 'PNG/Retina/platformIndustrial_031.png', {'outline': 4}),
    'tw_frame_l': (IND, 'PNG/Retina/platformIndustrial_033.png', {'outline': 4}),
    'tw_frame_r': (IND, 'PNG/Retina/platformIndustrial_034.png', {'outline': 4}),
    'tw_stripe': (IND, 'PNG/Retina/platformIndustrial_064.png', {'outline': 4}),
    'tw_pillar': (IND, 'PNG/Retina/platformIndustrial_085.png', {'outline': 4}),
    'tw_deck': (IND, 'PNG/Retina/platformIndustrial_088.png', {'outline': 4}),
    'tw_beacon': (IND, 'PNG/Retina/platformIndustrial_040.png', {'outline': 4}),
    'tw_beacon_blue': (IND, 'PNG/Retina/platformIndustrial_039.png', {'outline': 4}),
    'tw_beacon_green': (IND, 'PNG/Retina/platformIndustrial_053.png', {'outline': 4}),
    # The commander on the tower.
    'cmd_idle': (NP, 'Vector/Characters/character_green_idle.svg', {'vector': 1, 'height': 150}),
    'cmd_front': (NP, 'Vector/Characters/character_green_front.svg', {'vector': 1, 'height': 150}),
    'cmd_hit': (NP, 'Vector/Characters/character_green_hit.svg', {'vector': 1, 'height': 150}),
    'cmd_jump': (NP, 'Vector/Characters/character_green_jump.svg', {'vector': 1, 'height': 150}),
    'cmd_duck': (NP, 'Vector/Characters/character_green_duck.svg', {'vector': 1, 'height': 150}),
    # Backgrounds (one per stage) and clouds.
    **{f'bg_{n}': (NP, f'Vector/Backgrounds/background_color_{n}.svg', {'vector': 1, 'size': 900, 'bg': 1}) for n in ('hills', 'desert', 'mushrooms')},
    **{f'bgfar_{n}': (NP, f'Vector/Backgrounds/background_fade_{n}.svg', {'vector': 1, 'size': 900, 'bg': 1}) for n in ('hills', 'desert', 'mushrooms')},
    'bg_clouds': (NP, 'Vector/Backgrounds/background_clouds.svg', {'vector': 1, 'size': 900, 'bg': 1}),
    # UI.
    **{f'btn_{c.lower()}': (UI, f'PNG/{c}/Double/button_rectangle_depth_gradient.png', {}) for c in ('Blue', 'Green', 'Red', 'Yellow', 'Grey')},
    'panel': (UI, 'PNG/Grey/Double/button_square_flat.png', {}),
    'panel_depth': (UI, 'PNG/Grey/Double/button_square_depth_flat.png', {}),
    'panel_blue': (UI, 'PNG/Blue/Double/button_square_depth_flat.png', {}),
    'icon_play': (UI, 'PNG/Extra/Double/icon_play_light.png', {}),
    'icon_repeat': (UI, 'PNG/Extra/Double/icon_repeat_light.png', {}),
    'icon_check': (UI, 'PNG/Green/Double/icon_checkmark.png', {}),
}


def render_svgs(jobs, scale_for):
    """Renders SVGs with Chromium. jobs: list of (svg_path, out_png, scale)."""
    by_scale = {}
    for svg, out, scale in jobs:
        by_scale.setdefault(scale, []).extend([svg, out])
    for scale, args in by_scale.items():
        subprocess.run(['node', os.path.join(ROOT, 'tools', 'art', 'render_svg.mjs'), str(scale), *args], check=True)


def svg_size(path):
    import re
    s = open(path, encoding='utf8').read(4000)
    m = re.search(r'viewBox="[\d.\s-]*?\s([\d.]+)\s+([\d.]+)"', s)
    if m:
        return float(m.group(1)), float(m.group(2))
    return float(re.search(r'width="([\d.]+)', s).group(1)), float(re.search(r'height="([\d.]+)', s).group(1))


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


def main():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    tmp = tempfile.mkdtemp(prefix='towermatch_art_')

    # 1. Vector renders.
    jobs, rendered = [], {}
    for key, (pack, rel, opt) in SPRITES.items():
        if opt.get('vector') == 1:
            src = os.path.join(TP, pack, rel)
            w, h = svg_size(src)
            target = opt.get('height', opt.get('size'))
            scale = round((target / (h if 'height' in opt else max(w, h))) * 1.25, 2)
            out = os.path.join(tmp, key + '.png')
            jobs.append((src, out, scale))
            rendered[key] = out
    sheets = {'robots': (RB, 'Vector/vector_robotsSide.svg'), 'ufos': (UFO, 'Vector/vector_spaceships.svg')}
    for name, (pack, rel) in sheets.items():
        jobs.append((os.path.join(TP, pack, rel), os.path.join(tmp, f'sheet_{name}.png'), 4))
    render_svgs(jobs, None)

    # 2. Crops from the combined vector sheets, matched against the named PNGs.
    for name in sheets:
        refs = [(k, os.path.join(TP, p, r)) for k, (p, r, o) in SPRITES.items() if o.get('vector') == name]
        if not refs:
            continue
        crop_dir = os.path.join(tmp, f'crops_{name}')
        subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'art', 'extract_vector.py'),
                        os.path.join(tmp, f'sheet_{name}.png'), crop_dir, *[r for _, r in refs]], check=True)
        for k, r in refs:
            p = os.path.join(crop_dir, os.path.basename(r))
            rendered[k] = p if os.path.exists(p) else r  # fall back to the PNG

    # 3. Process and write.
    manifest = {}
    for key, (pack, rel, opt) in SPRITES.items():
        src = rendered.get(key, os.path.join(TP, pack, rel))
        im = Image.open(src).convert('RGBA')
        if not opt.get('bg'):
            box = im.getbbox()
            if box:
                im = im.crop(box)
        im = fit(im, opt)
        if opt.get('bg') and key != 'bg_clouds':
            # The landscape SVGs carry a plain white sky; the game draws its own sky.
            a = np.asarray(im).copy()
            white = (a[:, :, 0] > 250) & (a[:, :, 1] > 250) & (a[:, :, 2] > 250)
            a[white, 3] = 0
            im = Image.fromarray(a, 'RGBA')
        if opt.get('outline'):
            im = outline(im, opt['outline'])
        if opt.get('flip'):
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        path = os.path.join(OUT, key + '.png')
        im.save(path, optimize=True)
        manifest[key] = f'assets/{key}.png'
    with open(os.path.join(ROOT, 'src', 'asset_manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=1)
        f.write('\n')
    shutil.rmtree(tmp)
    print(f'{len(manifest)} sprites -> public/assets')


if __name__ == '__main__':
    main()

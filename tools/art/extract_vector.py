"""Cuts single sprites out of a Kenney vector sheet rendered at high scale.

Kenney's Robot and Alien UFO packs ship one combined SVG per pack and separate small
PNGs. This finds the high-res copy of each PNG: it splits the big render into blobs and
picks the blob that looks most like the PNG.

Usage: python3 tools/art/extract_vector.py <big_render.png> <out_dir> <png> [<png> ...]
Writes <out_dir>/<png name>.png at the render's resolution.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage


def blobs(big, gap):
    alpha = np.array(big)[:, :, 3] > 8
    merged = ndimage.binary_dilation(alpha, iterations=gap)
    labels, n = ndimage.label(merged)
    out = []
    for sl in ndimage.find_objects(labels):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if h > 20 and w > 20:
            out.append((sl[1].start, sl[0].start, sl[1].stop, sl[0].stop))
    return out


def trim(im):
    box = im.getbbox()
    return im.crop(box) if box else im


def score(crop, ref):
    a = np.asarray(crop.resize(ref.size, Image.LANCZOS).convert('RGBA'), dtype=np.float32)
    b = np.asarray(ref, dtype=np.float32)
    # Compare colour where either is opaque, plus the alpha shape itself.
    w = np.maximum(a[:, :, 3], b[:, :, 3])[..., None] / 255.0
    return float((np.abs(a[:, :, :3] - b[:, :, :3]) * w).mean() + np.abs(a[:, :, 3] - b[:, :, 3]).mean())


def main():
    big_path, out_dir, *pngs = sys.argv[1:]
    big = Image.open(big_path).convert('RGBA')
    os.makedirs(out_dir, exist_ok=True)
    cands = [big.crop(b) for b in blobs(big, gap=10)]
    cands = [trim(c) for c in cands]
    for p in pngs:
        ref = trim(Image.open(p).convert('RGBA'))
        ra = ref.size[0] / ref.size[1]
        best = None
        for c in cands:
            if abs(c.size[0] / c.size[1] - ra) > 0.12:
                continue
            s = score(c, ref)
            if best is None or s < best[0]:
                best = (s, c)
        name = os.path.basename(p)
        if not best:
            print(f'{name}: no match')
            continue
        best[1].save(os.path.join(out_dir, name))
        print(f'{name}: score {best[0]:.1f} size {best[1].size}')


if __name__ == '__main__':
    main()

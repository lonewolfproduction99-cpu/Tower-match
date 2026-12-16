"""Renders the third-party 3D models (art/models.json) into sprites in art/renders/.

The models are human-made (Sketchfab, CC-BY / CC0; see art/models.json for each author).
This script only poses, lights and renders them: dark, smoky, rim-lit, with a
transparent background. Nothing is generated.

    python3 tools/art/fetch_models.py          # downloads the glTF sources (needs a Sketchfab token)
    python3 tools/art/render_3d.py [job ...]   # renders every job, or only the named ones

Needs `pip install bpy` (Blender as a Python module). Cycles renders on the CPU.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'art', 'third_party', 'sketchfab')
OUT = os.path.join(ROOT, 'art', 'renders')

# Light rigs. Colours are linear RGB; energies are for sun lights (W/m2).
RIGS = {
    # Kaiju: cold moonlight from the front, a hot fire rim from behind, a faint red under-glow.
    'kaiju': [
        ('key', (0.55, 0.65, 0.9), 2.2, (-35, 0, -140)),
        ('rim', (1.0, 0.45, 0.15), 7.0, (20, 0, 60)),
        ('rim2', (1.0, 0.3, 0.1), 3.5, (10, 0, 150)),
        ('under', (0.6, 0.12, 0.05), 0.8, (160, 0, -100)),
    ],
    # Machines: a neutral key so the paint still reads, plus the same fire rim.
    'machine': [
        ('key', (0.85, 0.88, 1.0), 3.2, (-40, 0, -130)),
        ('fill', (0.4, 0.5, 0.8), 0.9, (-10, 0, -40)),
        ('rim', (1.0, 0.5, 0.2), 5.0, (25, 0, 70)),
    ],
    # City silhouettes: almost black buildings with a fire glow from below and behind.
    'city': [
        ('key', (0.25, 0.3, 0.45), 0.6, (-30, 0, -150)),
        ('rim', (1.0, 0.4, 0.12), 4.0, (8, 0, 20)),
    ],
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 40
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    s.render.film_transparent = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Punchy'
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.02, 0.025, 0.04, 1)
    bg.inputs[1].default_value = 1.0
    s.world = w
    return s


def load(name):
    path = os.path.join(SRC, name, 'scene.gltf')
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.context.scene.objects]


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.hide_render]


def world_bounds(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    lo = Vector((1e18,) * 3)
    hi = Vector((-1e18,) * 3)
    for o in objs:
        ev = o.evaluated_get(dg)
        m = ev.to_mesh()
        mw = ev.matrix_world
        for v in m.vertices:
            w = mw @ v.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
        ev.to_mesh_clear()
    return lo, hi


def set_action(name):
    """Points every animated object at the named action (by suffix match)."""
    if not name:
        return None
    act = next((a for a in bpy.data.actions if a.name == name or a.name.endswith(name)), None)
    if not act:
        raise SystemExit(f'no action {name}: {[a.name for a in bpy.data.actions]}')
    for o in bpy.context.scene.objects:
        if o.animation_data:
            o.animation_data.action = act
    return act


def root_empty():
    """Parents every top-level object to one empty so the model can be moved as one."""
    root = bpy.data.objects.new('ROOT', None)
    bpy.context.scene.collection.objects.link(root)
    for o in list(bpy.context.scene.objects):
        if o is not root and o.parent is None:
            o.parent = root
    return root


def lights(rig, scale):
    for i, (name, col, energy, rot) in enumerate(RIGS[rig]):
        ld = bpy.data.lights.new(name, 'SUN')
        ld.color = col
        ld.energy = energy
        ld.angle = math.radians(8)
        ob = bpy.data.objects.new(name, ld)
        ob.rotation_euler = tuple(math.radians(a) for a in rot)
        bpy.context.scene.collection.objects.link(ob)


def camera(lo, hi, job):
    """Orthographic side camera framing [lo, hi]; looks along +Y (model faces -X = screen left)."""
    s = bpy.context.scene
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cam = bpy.data.objects.new('cam', cd)
    s.collection.objects.link(cam)
    s.camera = cam
    tilt = math.radians(job.get('tilt', 4))  # small upward look keeps giants heavy
    cx, cz = (lo.x + hi.x) / 2, (lo.z + hi.z) / 2
    w, h = hi.x - lo.x, hi.z - lo.z
    pad = job.get('pad', 1.06)
    dist = (hi - lo).length * 3 + 10
    cam.location = (cx, lo.y - dist * math.cos(tilt), cz - dist * math.sin(tilt))
    cam.rotation_euler = (math.pi / 2 + tilt, 0, 0)
    cd.clip_end = dist * 4
    hpx = job.get('px', 512)
    aspect = w / max(h, 1e-6)
    if aspect >= 1:
        s.render.resolution_x, s.render.resolution_y = hpx, max(8, round(hpx / aspect))
        cd.ortho_scale = w * pad
    else:
        s.render.resolution_x, s.render.resolution_y = max(8, round(hpx * aspect)), hpx
        cd.ortho_scale = h * pad
    s.render.resolution_percentage = 100


def render_job(key, job):
    s = reset()
    load(job['model'])
    for n in job.get('hide', []):
        for o in bpy.context.scene.objects:
            if n.lower() in o.name.lower():
                o.hide_render = True
    root = root_empty()
    # Turn the model so that its front faces screen-left (-X), and scale it to 10 units tall.
    root.rotation_euler = tuple(math.radians(a) for a in job.get('rot', (0, 0, 0)))
    bpy.context.view_layer.update()
    act = set_action(job.get('action'))
    frames = job.get('frames') or [1]
    if act and isinstance(frames, int):
        a, b = act.frame_range
        n = frames
        frames = [round(a + (b - a) * i / n) for i in range(n)]
    los, his = [], []
    for f in frames:
        s.frame_set(int(f))
        lo, hi = world_bounds(meshes())
        los.append(lo)
        his.append(hi)
    lo = Vector(map(min, *los)) if len(los) > 1 else los[0]
    hi = Vector(map(max, *his)) if len(his) > 1 else his[0]
    k = 10 / max(hi.z - lo.z, 1e-6)
    root.scale = (k, k, k)
    root.location = (-(lo.x + hi.x) / 2 * k, -(lo.y + hi.y) / 2 * k, -lo.z * k)
    bpy.context.view_layer.update()
    lo = Vector(((lo.x - (lo.x + hi.x) / 2) * k, (lo.y - (lo.y + hi.y) / 2) * k, 0))
    hi = -Vector((lo.x, lo.y, 0)) + Vector((0, 0, 10))
    lights(job.get('rig', 'kaiju'), 10)
    camera(lo, hi, job)
    if job.get('samples'):
        s.cycles.samples = job['samples']
    os.makedirs(OUT, exist_ok=True)
    names = job.get('names') or ([key] if len(frames) == 1 else [f'{key}_{i}' for i in range(len(frames))])
    for f, name in zip(frames, names):
        s.frame_set(int(f))
        s.render.filepath = os.path.join(OUT, name + '.png')
        bpy.ops.render.render(write_still=True)
        print('rendered', name, flush=True)


def main():
    cfg = json.load(open(os.path.join(ROOT, 'art', 'models.json')))
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    for key, job in cfg['renders'].items():
        if want and key not in want:
            continue
        render_job(key, job)


if __name__ == '__main__':
    main()

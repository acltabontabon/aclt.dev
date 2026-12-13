# Renders a scanned bowl of ramen (a glTF/GLB photogrammetry model) for
# /noodles: the same warm, low light and black surroundings as ramen.py, from
# a ring of angles so the bowl can be turned by hand on the page. Run with
# Blender, not Python:
#
#   blender -b --factory-startup --python scripts/ramen/scan.py -- \
#       --model ~/Downloads/ramen.glb --out /tmp/ramen-spin --frames 36
#
# Writes <out>/000.png … as transparent PNGs; scripts/ramen/render.sh turns
# them into WebP. The model's licence and credit go in public/images/noodles/CREDITS.

import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def arg(name, default):
    flag = f"--{name}"
    return argv[argv.index(flag) + 1] if flag in argv else default


MODEL = os.path.expanduser(arg("model", ""))
OUT = os.path.expanduser(arg("out", "/tmp/ramen-spin"))
FRAMES = int(arg("frames", "36"))
WIDTH = int(arg("width", "1280"))
HEIGHT = int(arg("height", "960"))
SAMPLES = int(arg("samples", "192"))
ELEVATION = math.radians(float(arg("elevation", "34")))

if not MODEL or not os.path.exists(MODEL):
    sys.exit(f"no model at {MODEL!r}: pass --model path/to/ramen.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "GPU"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.render.resolution_x = WIDTH
scene.render.resolution_y = HEIGHT
scene.render.film_transparent = True
scene.view_settings.view_transform = "AgX"
try:
    scene.view_settings.look = "AgX - Punchy"
except TypeError:
    pass

# a dim warm room to be reflected; the camera sees through it to the page
world = bpy.data.worlds.new("night")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (1.0, 0.8, 0.58, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.12
scene.world = world

bpy.ops.import_scene.gltf(filepath=MODEL)
parts = [o for o in scene.objects if o.type == "MESH"]
if not parts:
    sys.exit("the model has no meshes")

# one pivot for the whole bowl, centred at its base, about 22 cm across
lo = Vector((math.inf,) * 3)
hi = Vector((-math.inf,) * 3)
for obj in parts:
    for corner in obj.bound_box:
        world_corner = obj.matrix_world @ Vector(corner)
        lo = Vector(map(min, lo, world_corner))
        hi = Vector(map(max, hi, world_corner))
size = max(hi.x - lo.x, hi.y - lo.y)
pivot = bpy.data.objects.new("bowl", None)
scene.collection.objects.link(pivot)
for obj in [o for o in scene.objects if o.parent is None and o is not pivot]:
    obj.parent = pivot
pivot.location = (-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)
turntable = bpy.data.objects.new("turntable", None)
scene.collection.objects.link(turntable)
pivot.parent = turntable
turntable.scale = (0.22 / size,) * 3
height = (hi.z - lo.z) * 0.22 / size


def area(name, loc, target, size, power, color):
    data = bpy.data.lights.new(name, "AREA")
    data.size = size
    data.energy = power
    data.color = color
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


area("key", (-0.28, 0.22, 0.42), (0, 0, height * 0.6), 0.22, 7, (1.0, 0.78, 0.55))
area("rim", (0.18, 0.5, 0.22), (0, 0, height * 0.7), 0.3, 9, (1.0, 0.86, 0.7))
area("fill", (0.1, -0.6, 0.25), (0, 0, height * 0.5), 0.6, 0.6, (0.85, 0.88, 1.0))

cam_data = bpy.data.cameras.new("camera")
cam_data.lens = 58
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 5.6
camera = bpy.data.objects.new("camera", cam_data)
scene.collection.objects.link(camera)
distance = 0.72
camera.location = (0, -distance * math.cos(ELEVATION), distance * math.sin(ELEVATION) + height * 0.5)
target = Vector((0, 0, height * 0.75))
camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
cam_data.dof.focus_distance = (target - camera.location).length
scene.camera = camera

os.makedirs(OUT, exist_ok=True)
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
for i in range(FRAMES):
    turntable.rotation_euler = (0, 0, math.tau * i / FRAMES)
    scene.render.filepath = os.path.join(OUT, f"{i:03d}.png")
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {i + 1}/{FRAMES}")

# A bowl of ramen, built from nothing in Blender and rendered with Cycles:
# the artwork behind /noodles. Run it with Blender, not Python:
#
#   blender -b --factory-startup --python scripts/ramen/ramen.py -- \
#       --state full --broth tonkotsu --out /tmp/ramen-full.png
#
# scripts/ramen/render.sh renders every state the page uses and converts
# them to WebP under public/noodles/. The output is committed; this script
# is here so the bowl can be re-cooked, not to run at build time.
#
# States: full, half, low (noodles going, toppings going), lifted (a
# mouthful up on the chopsticks). Broths: tonkotsu, spicy, forbidden.
# Everything is deterministic: the same arguments draw the same bowl.

import math
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def arg(name, default):
    flag = f"--{name}"
    return argv[argv.index(flag) + 1] if flag in argv else default


STATE = arg("state", "full")
BROTH = arg("broth", "tonkotsu")
OUT = arg("out", "/tmp/ramen.png")
WIDTH = int(arg("width", "1600"))
HEIGHT = int(arg("height", "1200"))
SAMPLES = int(arg("samples", "256"))

LEVEL = {"full": 1.0, "lifted": 0.92, "half": 0.55, "low": 0.2}[STATE]
BROTH_Z = 0.074

# ───────── scene ─────────

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.scale_length = 1.0
scene.render.engine = "CYCLES"
scene.cycles.device = "GPU"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for device in prefs.devices:
    # the GPU only: mixing in the CPU slows Metal down
    device.use = device.type == "METAL"
print("DEVICES", [(d.name, d.type, d.use) for d in prefs.devices])
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 10
scene.cycles.transmission_bounces = 8
scene.render.resolution_x = WIDTH
scene.render.resolution_y = HEIGHT
scene.render.resolution_percentage = 100
# transparent: the page's own darkness is the background, so the bowl sits in it seamlessly
scene.render.film_transparent = True
scene.view_settings.view_transform = "AgX"
try:
    scene.view_settings.look = "AgX - Punchy"
except TypeError:
    pass
scene.view_settings.exposure = -0.1

# a dim warm room for the glaze and the broth to reflect; the camera never sees it (film is transparent)
world = bpy.data.worlds.new("night")
world.use_nodes = True
wn = world.node_tree.nodes
wl = world.node_tree.links
wcoord = wn.new("ShaderNodeTexCoord")
wsep = wn.new("ShaderNodeSeparateXYZ")
wramp = wn.new("ShaderNodeValToRGB")
wramp.color_ramp.elements[0].position = 0.0
wramp.color_ramp.elements[0].color = (0, 0, 0, 1)
wramp.color_ramp.elements[1].position = 0.7
wramp.color_ramp.elements[1].color = (1.0, 0.78, 0.52, 1)
wl.new(wcoord.outputs["Generated"], wsep.inputs["Vector"])
wl.new(wsep.outputs["Z"], wramp.inputs["Fac"])
wl.new(wramp.outputs["Color"], wn["Background"].inputs["Color"])
wn["Background"].inputs["Strength"].default_value = 0.35
scene.world = world

rng = random.Random(f"{STATE}-{BROTH}-ramen")
# geometry that doesn't depend on the state uses its own generator, so the
# bowl looks the same from one state to the next and only the food changes
fixed = random.Random("ramen")


# ───────── materials ─────────


def material(name, color, rough=0.4, **extra):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    for key, value in extra.items():
        bsdf.inputs[key].default_value = value
    return mat, bsdf, mat.node_tree


def hexc(h):
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def bump(tree, bsdf, scale, strength, kind="ShaderNodeTexNoise", detail=6.0):
    tex = tree.nodes.new(kind)
    if kind == "ShaderNodeTexNoise":
        tex.inputs["Scale"].default_value = scale
        tex.inputs["Detail"].default_value = detail
    else:
        tex.inputs["Scale"].default_value = scale
    b = tree.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = 0.0005
    tree.links.new(tex.outputs[0] if kind != "ShaderNodeTexNoise" else tex.outputs["Fac"], b.inputs["Height"])
    tree.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])
    return tex


# glazed ceramic, almost black, with a deep clear glaze
ceramic, b, t = material("ceramic", hexc("#2a1d16"), 0.3, **{"Coat Weight": 1.0, "Coat Roughness": 0.04})
bump(t, b, 900, 0.03)
gold, _, _ = material("gold", hexc("#c9a35c"), 0.25, Metallic=1.0)

BROTHS = {
    "tonkotsu": ("#d9a65e", "#f0cf92", 0.55),
    "spicy": ("#b33a16", "#e0622a", 0.35),
    "forbidden": ("#3c2aa8", "#8f7dff", 0.4),
}
broth_color, oil_color, sss = BROTHS[BROTH]
broth_mat, bb, bt = material(
    "broth",
    hexc(broth_color),
    0.04,
    **{"Subsurface Weight": sss, "Subsurface Scale": 0.004, "Coat Weight": 1.0, "Coat Roughness": 0.02},
)
bb.inputs["Subsurface Radius"].default_value = (1.0, 0.55, 0.25)
# fat and oil floating on top: rounder, brighter, glossier spots
vor = bt.nodes.new("ShaderNodeTexVoronoi")
vor.inputs["Scale"].default_value = 95
ramp = bt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.12
ramp.color_ramp.elements[1].position = 0.2
mix = bt.nodes.new("ShaderNodeMix")
mix.data_type = "RGBA"
mix.inputs["A"].default_value = (*hexc(oil_color), 1)
mix.inputs["B"].default_value = (*hexc(broth_color), 1)
bt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
bt.links.new(ramp.outputs["Color"], mix.inputs["Factor"])
bt.links.new(mix.outputs["Result"], bb.inputs["Base Color"])
bump(bt, bb, 40, 0.06)
if BROTH == "forbidden":
    bb.inputs["Emission Color"].default_value = (*hexc("#7a5cff"), 1)
    bb.inputs["Emission Strength"].default_value = 0.6

noodle_mat, nb, nt = material(
    "noodles",
    hexc("#eec46a"),
    0.32,
    **{"Subsurface Weight": 0.55, "Subsurface Scale": 0.0015, "Coat Weight": 0.35, "Coat Roughness": 0.15},
)
nb.inputs["Subsurface Radius"].default_value = (1.0, 0.75, 0.35)
if BROTH == "forbidden":
    nb.inputs["Emission Color"].default_value = (*hexc("#a8f6ff"), 1)
    nb.inputs["Emission Strength"].default_value = 0.35

# chashu: pink in the middle, seared at the edge, ribbons of fat
pork, pb, pt = material("chashu", hexc("#d99a80"), 0.38, **{"Subsurface Weight": 0.35, "Subsurface Scale": 0.003, "Coat Weight": 0.5, "Coat Roughness": 0.12})
coord = pt.nodes.new("ShaderNodeTexCoord")
grad = pt.nodes.new("ShaderNodeTexGradient")
grad.gradient_type = "SPHERICAL"
pramp = pt.nodes.new("ShaderNodeValToRGB")
pramp.color_ramp.elements[0].position = 0.0
pramp.color_ramp.elements[0].color = (*hexc("#3a160a"), 1)
pramp.color_ramp.elements[1].position = 0.6
pramp.color_ramp.elements[1].color = (*hexc("#cf9068"), 1)
mid = pramp.color_ramp.elements.new(0.22)
mid.color = (*hexc("#8a4524"), 1)
wave = pt.nodes.new("ShaderNodeTexWave")
wave.wave_type = "RINGS"
# around the slice's own axis: the spiral of a rolled belly, not stripes
wave.rings_direction = "Z"
wave.inputs["Scale"].default_value = 38
wave.inputs["Distortion"].default_value = 7
wave.inputs["Detail"].default_value = 2
wave.inputs["Detail Scale"].default_value = 2
fat = pt.nodes.new("ShaderNodeValToRGB")
fat.color_ramp.elements[0].position = 0.86
fat.color_ramp.elements[1].position = 0.97
fat.color_ramp.elements[1].color = (0.45, 0.45, 0.45, 1)
pmix = pt.nodes.new("ShaderNodeMix")
pmix.data_type = "RGBA"
pmix.inputs["B"].default_value = (*hexc("#ecd3b6"), 1)
mapn = pt.nodes.new("ShaderNodeMapping")
mapn.inputs["Scale"].default_value = (34, 34, 34)
pt.links.new(coord.outputs["Object"], mapn.inputs["Vector"])
pt.links.new(mapn.outputs["Vector"], grad.inputs["Vector"])
pt.links.new(grad.outputs["Fac"], pramp.inputs["Fac"])
pt.links.new(coord.outputs["Object"], wave.inputs["Vector"])
pt.links.new(wave.outputs["Fac"], fat.inputs["Fac"])
pt.links.new(pramp.outputs["Color"], pmix.inputs["A"])
pt.links.new(fat.outputs["Color"], pmix.inputs["Factor"])
pt.links.new(pmix.outputs["Result"], pb.inputs["Base Color"])
bump(pt, pb, 700, 0.35)

def radial(tree, bsdf, stops, scale=1.0, flat=False):
    """Colour by distance from the object's centre, in its own (unscaled) coordinates.
    flat: measure across the object only, ignoring height (for a domed surface seen from above)."""
    coord = tree.nodes.new("ShaderNodeTexCoord")
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (scale, scale, 0.0 if flat else scale)
    grad = tree.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "SPHERICAL"
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = stops[0][0], (*hexc(stops[0][1]), 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = stops[-1][0], (*hexc(stops[-1][1]), 1)
    for pos, col in stops[1:-1]:
        ramp.color_ramp.elements.new(pos).color = (*hexc(col), 1)
    tree.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
    tree.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
    tree.links.new(grad.outputs["Fac"], ramp.inputs["Fac"])
    tree.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    return ramp


# Ajitama: the white is soft and translucent, not glossy, and stained by the
# soy marinade at its edge; the yolk is jammy, deepest orange at its heart.
egg_white, ewb, ewt = material(
    "egg white", hexc("#efe6d6"), 0.38, **{"Subsurface Weight": 0.6, "Subsurface Scale": 0.0018, "Specular IOR Level": 0.4}
)
ewb.inputs["Subsurface Radius"].default_value = (1.0, 0.95, 0.85)
radial(ewt, ewb, [(0.0, "#9c6a36"), (0.05, "#c9a171"), (0.13, "#eadfcb"), (1.0, "#f4eee2")])
bump(ewt, ewb, 180, 0.08)
egg_shell, esb, est = material("egg outside", hexc("#b98650"), 0.4, **{"Subsurface Weight": 0.8, "Subsurface Scale": 0.004, "Specular IOR Level": 0.4})
bump(est, esb, 120, 0.1)
yolk, yb, yt = material(
    "yolk", hexc("#f08a14"), 0.28, **{"Subsurface Weight": 0.3, "Subsurface Scale": 0.0012, "Coat Weight": 0.2, "Coat Roughness": 0.25}
)
yb.inputs["Subsurface Radius"].default_value = (1.0, 0.5, 0.2)
if BROTH == "forbidden":
    radial(yt, yb, [(0.0, "#bdfdf5"), (0.4, "#5fe0d2"), (1.0, "#0e8f93")], flat=True)
    yb.inputs["Emission Color"].default_value = (*hexc("#7ffcf0"), 1)
    yb.inputs["Emission Strength"].default_value = 1.2
else:
    # pale where it meets the white, jammy and dark orange at the heart
    radial(yt, yb, [(0.0, "#f4ad3c"), (0.12, "#f08a1a"), (0.45, "#e2600e"), (1.0, "#c63c06")], flat=True)
bump(yt, yb, 90, 0.12)

nori, nob, ntree = material("nori", hexc("#060a07"), 0.32, **{"Coat Weight": 0.3, "Coat Roughness": 0.3})
bump(ntree, nob, 260, 0.4)
scallion, sb, st = material("scallion", hexc("#79c043"), 0.3, **{"Subsurface Weight": 0.5, "Subsurface Scale": 0.002, "Coat Weight": 0.3})
scoord = st.nodes.new("ShaderNodeTexCoord")
smap = st.nodes.new("ShaderNodeMapping")
smap.inputs["Scale"].default_value = (330, 330, 330)
sgrad = st.nodes.new("ShaderNodeTexGradient")
sgrad.gradient_type = "SPHERICAL"
sramp = st.nodes.new("ShaderNodeValToRGB")
sramp.color_ramp.elements[0].position = 0.0
sramp.color_ramp.elements[0].color = (*hexc("#3f7d1c"), 1)
sramp.color_ramp.elements[1].position = 0.5
sramp.color_ramp.elements[1].color = (*hexc("#d8eaa6"), 1)
st.links.new(scoord.outputs["Object"], smap.inputs["Vector"])
st.links.new(smap.outputs["Vector"], sgrad.inputs["Vector"])
st.links.new(sgrad.outputs["Fac"], sramp.inputs["Fac"])
st.links.new(sramp.outputs["Color"], sb.inputs["Base Color"])
sesame, _, _ = material("sesame", hexc("#efe0c0"), 0.4)
chili, _, _ = material("chili", hexc("#c81a0a"), 0.3, **{"Coat Weight": 0.6})
menma, _, _ = material("menma", hexc("#c99a55"), 0.4, **{"Subsurface Weight": 0.3, "Subsurface Scale": 0.002})
wood, wb, wt = material("chopsticks", hexc("#9a6a3c"), 0.35, **{"Coat Weight": 0.4, "Coat Roughness": 0.2})
wwave = wt.nodes.new("ShaderNodeTexWave")
wwave.inputs["Scale"].default_value = 60
wwave.inputs["Distortion"].default_value = 3
wramp = wt.nodes.new("ShaderNodeValToRGB")
wramp.color_ramp.elements[0].color = (*hexc("#6b4422"), 1)
wramp.color_ramp.elements[1].color = (*hexc("#b88452"), 1)
wt.links.new(wwave.outputs["Fac"], wramp.inputs["Fac"])
wt.links.new(wramp.outputs["Color"], wb.inputs["Base Color"])

def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_object(name, bm, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for poly in me.polygons:
            poly.use_smooth = True
    obj = link(bpy.data.objects.new(name, me))
    obj.data.materials.append(mat)
    return obj


# ───────── the bowl ─────────

PROFILE = [
    (0.040, 0.000), (0.046, 0.000), (0.048, 0.006), (0.050, 0.011), (0.062, 0.018),
    (0.078, 0.030), (0.093, 0.046), (0.104, 0.064), (0.111, 0.080), (0.1135, 0.088),
    (0.1125, 0.0905), (0.1095, 0.0895), (0.106, 0.084), (0.100, 0.070), (0.090, 0.055),
    (0.074, 0.040), (0.054, 0.029), (0.030, 0.023), (0.000, 0.021),
]
bm = bmesh.new()
verts = [bm.verts.new((r, 0, z)) for r, z in PROFILE]
edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=160, use_merge=True)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bowl = mesh_object("bowl", bm, ceramic)
sub = bowl.modifiers.new("smooth", "SUBSURF")
sub.levels = sub.render_levels = 2

# a thin gold line around the outside, under the rim
bpy.ops.mesh.primitive_torus_add(major_radius=0.1085, minor_radius=0.0006, major_segments=180, minor_segments=8, location=(0, 0, 0.074))
band = bpy.context.active_object
band.data.materials.append(gold)
bpy.ops.object.shade_smooth()

# ───────── broth ─────────

bpy.ops.mesh.primitive_circle_add(vertices=160, radius=0.1015, fill_type="NGON", location=(0, 0, BROTH_Z))
broth = bpy.context.active_object
broth.data.materials.append(broth_mat)

# ───────── noodles ─────────

PILE = Vector((-0.02, 0.018))


def surface(x, y):
    """Where the top of the noodle pile is at a point: a soft mound off-centre."""
    d = (Vector((x, y)) - PILE).length
    return BROTH_Z + 0.0008 + 0.013 * math.exp(-((d / 0.052) ** 2)) * (0.45 + 0.55 * LEVEL)


def strand(points, radius=0.0016):
    curve = bpy.data.curves.new("noodle", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    curve.use_fill_caps = True
    spline = curve.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for p, co in zip(spline.points, points):
        p.co = (*co, 1)
    spline.order_u = 4
    spline.use_endpoint_u = True
    obj = link(bpy.data.objects.new("noodle", curve))
    obj.data.materials.append(noodle_mat)
    return obj


def wander(seed_rng, steps):
    # mostly in a pile left of centre, leaving broth showing around it
    x, y = PILE.x + seed_rng.gauss(0, 0.03), PILE.y + seed_rng.gauss(0, 0.026)
    heading = seed_rng.uniform(0, math.tau)
    phase = seed_rng.uniform(0, math.tau)
    pts = []
    for i in range(steps):
        heading += seed_rng.gauss(0, 0.32)
        step = 0.0032
        # ramen is wavy: a small sideways wiggle on top of the wander
        wiggle = 0.0016 * math.sin(i * 0.9 + phase)
        x += math.cos(heading) * step - math.sin(heading) * wiggle * 0.4
        y += math.sin(heading) * step + math.cos(heading) * wiggle * 0.4
        if math.hypot(x, y) > 0.09 or (Vector((x, y)) - PILE).length > 0.07:
            heading += math.pi * 0.8
            x, y = x * 0.97, y * 0.97
        # dip under the surface now and then, the way noodles do
        dip = 0.0035 if math.sin(i * 0.23 + phase) < -0.75 else 0.0
        pts.append((x, y, surface(x, y) - dip + seed_rng.uniform(-0.0012, 0.0012)))
    return pts


noodle_rng = random.Random("noodles")
all_strands = [wander(noodle_rng, noodle_rng.randint(34, 64)) for _ in range(64)]
for pts in all_strands[: int(len(all_strands) * LEVEL)]:
    strand(pts)

# ───────── toppings ─────────


def place(obj, loc, rot=(0, 0, 0)):
    obj.location = loc
    obj.rotation_euler = Euler(rot)
    return obj


def chashu(loc, rot, radius):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=0.0065)
    obj = bpy.context.active_object
    # not quite round, a little curled
    obj.scale = (1.0, 0.86, 1.0)
    bend = obj.modifiers.new("curl", "SIMPLE_DEFORM")
    bend.deform_method = "BEND"
    bend.angle = math.radians(14)
    bend.deform_axis = "X"
    bev = obj.modifiers.new("soft", "BEVEL")
    bev.width = 0.0015
    bev.segments = 3
    obj.data.materials.append(pork)
    bpy.ops.object.shade_smooth()
    return place(obj, loc, rot)


def egg_half(loc, rot):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0)
    cut = [v for v in bm.verts if v.co.z > 0.0001]
    bmesh.ops.delete(bm, geom=cut, context="VERTS")
    open_edges = [e for e in bm.edges if e.is_boundary]
    cap = bmesh.ops.edgeloop_fill(bm, edges=open_edges)["faces"]
    for f in bm.faces:
        f.material_index = 1 if f in cap else 0
    obj = mesh_object("egg", bm, egg_shell)
    obj.data.materials.append(egg_white)
    obj.scale = (0.0215, 0.0158, 0.0158)

    # the yolk: jammy, a little proud of the cut
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1.0)
    y = bpy.context.active_object
    y.data.materials.append(yolk)
    bpy.ops.object.shade_smooth()
    y.parent = obj
    y.location = (0.04, 0.0, 0.006)
    y.scale = (0.6, 0.66, 0.14)
    place(obj, loc, rot)
    return obj


def ring(loc, size):
    """A slice of spring onion: a thin disc, dark green at the edge, pale and glassy inside."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=size, depth=0.0011)
    obj = bpy.context.active_object
    bev = obj.modifiers.new("soft", "BEVEL")
    bev.width = 0.0003
    bev.segments = 2
    obj.data.materials.append(scallion)
    bpy.ops.object.shade_smooth()
    obj.scale = (1.0, fixed.uniform(0.75, 1.0), 1.0)
    return place(obj, loc, (fixed.uniform(-0.35, 0.35), fixed.uniform(-0.35, 0.35), fixed.uniform(0, 3)))


if LEVEL >= 0.5:
    chashu((0.047, 0.018, BROTH_Z + 0.009), (math.radians(14), math.radians(-8), 0.4), 0.033)
if LEVEL >= 0.9:
    chashu((0.034, -0.022, BROTH_Z + 0.013), (math.radians(20), math.radians(-12), 0.9), 0.029)

if LEVEL >= 0.5:
    egg_half((-0.048, -0.028, BROTH_Z + 0.006), (math.radians(34), math.radians(-6), math.radians(-25)))
if LEVEL >= 0.2:
    egg_half((-0.014, -0.05, BROTH_Z + 0.005), (math.radians(40), math.radians(8), math.radians(12)))

if LEVEL >= 0.5:
    for i in range(3):
        bpy.ops.mesh.primitive_cube_add(size=1)
        m = bpy.context.active_object
        m.scale = (0.022, 0.0042, 0.0022)
        bev = m.modifiers.new("soft", "BEVEL")
        bev.width = 0.0012
        bev.segments = 2
        m.data.materials.append(menma)
        place(m, (0.004 + i * 0.006, 0.058 - i * 0.004, surface(0.006, 0.055) + 0.002), (0.1, 0.15, 0.4 + i * 0.25))

for _ in range(int(80 * max(LEVEL, 0.35))):
    a = fixed.uniform(0, math.tau)
    r = 0.095 * math.sqrt(fixed.random())
    x, y = math.cos(a) * r, math.sin(a) * r
    ring((x, y, surface(x, y) + 0.0012), fixed.uniform(0.0024, 0.0042))

for _ in range(40):
    a = fixed.uniform(0, math.tau)
    r = 0.09 * math.sqrt(fixed.random())
    x, y = math.cos(a) * r, math.sin(a) * r
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1)
    s = bpy.context.active_object
    s.scale = (0.0013, 0.0008, 0.0005)
    s.data.materials.append(sesame)
    place(s, (x, y, max(BROTH_Z + 0.0004, surface(x, y) - 0.0015)), (0, 0, fixed.uniform(0, 3)))

if BROTH == "spicy":
    chili_rng = random.Random("chili")
    for _ in range(26):
        x, y = chili_rng.uniform(-0.06, 0.06), chili_rng.uniform(-0.05, 0.06)
        pts = [(x + i * 0.003, y + 0.001 * math.sin(i), surface(x, y) + 0.001) for i in range(5)]
        strand(pts, 0.00035).data.materials[0] = chili

# ───────── chopsticks ─────────


def stick(start, end, thick):
    direction = Vector(end) - Vector(start)
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=thick, radius2=thick * 0.5, depth=direction.length)
    obj = bpy.context.active_object
    obj.data.materials.append(wood)
    bpy.ops.object.shade_smooth()
    obj.location = (Vector(start) + Vector(end)) / 2
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    return obj


if STATE == "lifted":
    tip = Vector((0.004, -0.004, 0.165))
    stick((0.2, 0.09, 0.215), tuple(tip), 0.0036)
    stick((0.205, 0.075, 0.205), tuple(tip + Vector((0.004, -0.006, -0.004))), 0.0034)
    # a mouthful, hanging from the tips back down into the bowl
    lift_rng = random.Random("lift")
    for i in range(9):
        pts = []
        sway = lift_rng.uniform(-0.006, 0.006)
        for k in range(14):
            t = k / 13
            z = tip.z - 0.004 - t * (tip.z - BROTH_Z - 0.012)
            pts.append((tip.x + sway * math.sin(t * 3 + i) + lift_rng.uniform(-0.0015, 0.0015), tip.y + 0.003 * math.sin(t * 5 + i), z))
        strand(pts)
else:
    stick((0.205, -0.02, 0.098), (-0.01, 0.045, 0.082), 0.0036)
    stick((0.2, -0.034, 0.097), (-0.008, 0.03, 0.081), 0.0034)

# ───────── light ─────────


def area(name, loc, target, size, power, color):
    data = bpy.data.lights.new(name, "AREA")
    data.size = size
    data.energy = power
    data.color = color
    obj = link(bpy.data.objects.new(name, data))
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return obj


# warm, low and from behind: the broth glows, the steam (drawn in the browser) has something to catch
area("key", (-0.28, 0.22, 0.42), (0, 0, 0.07), 0.22, 7, (1.0, 0.78, 0.55))
area("rim", (0.18, 0.5, 0.22), (0, 0, 0.08), 0.3, 9, (1.0, 0.86, 0.7))
area("fill", (0.1, -0.6, 0.25), (0, 0, 0.06), 0.6, 0.5, (0.85, 0.88, 1.0))
# a tall soft strip to the left: one long highlight down the side of the bowl
strip = area("strip", (-0.42, -0.2, 0.06), (0, 0, 0.05), 0.1, 10, (1.0, 0.85, 0.68))
strip.data.shape = "RECTANGLE"
strip.data.size = 0.04
strip.data.size_y = 0.4
spot_data = bpy.data.lights.new("pool", "SPOT")
spot_data.energy = 1.4
spot_data.spot_size = math.radians(34)
spot_data.spot_blend = 0.9
spot_data.color = (1.0, 0.8, 0.6)
spot = link(bpy.data.objects.new("pool", spot_data))
spot.location = (0, -0.05, 0.6)
spot.rotation_euler = (math.radians(4), 0, 0)

# ───────── camera ─────────

cam_data = bpy.data.cameras.new("camera")
cam_data.lens = 58
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 4.5
camera = link(bpy.data.objects.new("camera", cam_data))
camera.location = (0.0, -0.6, 0.4)
target = Vector((0.0, 0.0, 0.088))
camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
cam_data.dof.focus_distance = (Vector((-0.03, -0.035, 0.085)) - camera.location).length
scene.camera = camera
if arg("closeup", "") == "eggs":
    camera.location = (-0.06, -0.2, 0.2)
    aim = Vector((-0.03, -0.04, BROTH_Z + 0.006))
    camera.rotation_euler = (aim - camera.location).to_track_quat("-Z", "Y").to_euler()
    cam_data.lens = 85
    cam_data.dof.focus_distance = (aim - camera.location).length

scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_depth = "16"
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print("RENDERED", OUT)

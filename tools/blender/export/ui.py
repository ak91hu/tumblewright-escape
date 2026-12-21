"""Renders the small pictures of the interface with Cycles: one still life for each clue card.

Run: python export/ui.py -- out=<folder> spp=192
"""
import math, os, random, sys
import bpy
from mathutils import Euler, Vector

args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:])
OUT, SPP = os.path.abspath(args["out"]), int(args.get("spp", 192))
os.makedirs(OUT, exist_ok=True)
rad, mats = math.radians, {}
BRASS, INK, BONE, SIGNAL, RED = (0.72, 0.43, 0.1), (0.012, 0.014, 0.018), (0.83, 0.79, 0.69), (0.03, 0.42, 0.5), (0.6, 0.07, 0.035)


def start(middle=0.42, lens=54):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats.clear()
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device, s.cycles.seed, s.cycles.samples, s.cycles.use_denoising = "CPU", 3, SPP, True
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 720, 400, 100
    s.render.image_settings.file_format, s.render.image_settings.color_mode = "PNG", "RGBA"
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.world = bpy.data.worlds.new("w"); s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.9, 0.92, 1, 1)
    s.world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
    for at, size, power, colour in (((-2.6, -2.2, 4), 2.2, 260, (1, 0.9, 0.76)), ((3.4, -1, 2.4), 3, 70, (0.75, 0.87, 1)), ((0.5, 3.4, 2.6), 1.6, 120, (1, 1, 1))):
        l = bpy.data.lights.new("l", "AREA"); l.size, l.energy, l.color = size, power, colour
        o = bpy.data.objects.new("l", l); o.location = at; o.rotation_euler = (Vector((0, 0, 0.3)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        s.collection.objects.link(o)
    c = bpy.data.cameras.new("c"); c.lens = lens
    cam = bpy.data.objects.new("c", c); cam.location = (0.5, -4.6, 2.35); cam.rotation_euler = (Vector((0, 0, middle)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    s.collection.objects.link(cam); s.camera = cam
    bpy.ops.mesh.primitive_plane_add(size=14)
    bpy.context.object.is_shadow_catcher = True


def mat(name, colour, rough=0.45, metal=0.0, glow=0.0, alpha=1.0):
    if name not in mats:
        m = mats[name] = bpy.data.materials.new(name); m.use_nodes = True
        p = m.node_tree.nodes["Principled BSDF"]
        p.inputs["Base Color"].default_value = (*colour, 1)
        p.inputs["Roughness"].default_value, p.inputs["Metallic"].default_value = rough, metal
        if glow: p.inputs["Emission Color"].default_value = (*colour, 1); p.inputs["Emission Strength"].default_value = glow
        if alpha < 1: p.inputs["Transmission Weight"].default_value = 1 - alpha
    return mats[name]


def done(o, m, bevel=0.0, smooth=True):
    o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width, b.segments, b.limit_method = bevel, 4, "ANGLE"
    if smooth: bpy.ops.object.shade_auto_smooth(angle=rad(40))
    return o


def box(at, size, m, rot=(0, 0, 0), bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=[rad(a) for a in rot])
    o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False)
    return done(o, m, min(bevel, min(size) * 0.45))


def tube(at, r, h, m, rot=(0, 0, 0), bevel=0.01, r2=None, segments=64):
    bpy.ops.mesh.primitive_cone_add(vertices=segments, radius1=r, radius2=r if r2 is None else r2, depth=h, location=at, rotation=[rad(a) for a in rot])
    return done(bpy.context.object, m, bevel)


def ring(at, r, thick, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, location=at, rotation=[rad(a) for a in rot], major_segments=96, minor_segments=20)
    return done(bpy.context.object, m)


def ball(at, r, m, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=at, segments=64, ring_count=32)
    bpy.context.object.scale = scale
    return done(bpy.context.object, m)


def lines(at, width, count, m, rot=(0, 0, 0), gap=0.1, seed=1):
    """Rows of text as thin bars on a sheet; the sheet turns around its own centre."""
    r, e = random.Random(seed), Euler([rad(a) for a in rot])
    for i in range(count):
        w = width * r.uniform(0.55, 1)
        p = Vector(((w - width) / 2, (count / 2 - i) * gap, 0.012)); p.rotate(e)
        box(Vector(at) + p, (w, gap * 0.36, 0.006), m, rot, 0.002)


def shoot(name):
    s = bpy.context.scene; s.render.filepath = os.path.join(OUT, f"clue.{name}.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", name, flush=True)


paper, ink, brass = lambda: mat("paper", BONE, 0.75), lambda: mat("ink", INK, 0.5), lambda: mat("brass", BRASS, 0.28, 1)

# One endless sheet.
start(0.2, 54)
box((0, 0, 0.1), (2.5, 1.25, 0.16), mat("wood", (0.16, 0.08, 0.035), 0.5), (0, 0, -8), 0.05)
box((-0.1, 0.02, 0.2), (2.15, 0.95, 0.02), paper(), (0, 0, -8), 0.006)
lines((-0.62, 0.1, 0.2), 0.9, 7, ink(), (0, 0, -8), 0.11, 2)
lines((0.45, -0.05, 0.2), 0.9, 7, mat("signal", SIGNAL, 0.4), (0, 0, -8), 0.11, 5)
for x, m in ((-1.2, brass()), (1.02, brass())):
    tube((x, 0.16 if x < 0 else -0.15, 0.32), 0.15, 1.15, paper(), (90, 0, -8)); tube((x, 0.16 if x < 0 else -0.15, 0.32), 0.05, 1.4, m, (90, 0, -8))
shoot("rules")

# A smooth mask on a stand, and a hat.
start(0.92, 41)
tube((0, 0, 0.05), 0.5, 0.1, ink(), bevel=0.03); tube((0, 0.08, 0.5), 0.035, 0.9, brass())
ball((0, 0, 0.95), 0.5, paper(), (0.82, 0.5, 1.05))
for s in (-1, 1): ball((s * 0.17, -0.2, 1.02), 0.1, ink(), (1, 0.6, 0.62))
box((0, -0.235, 0.72), (0.26, 0.05, 0.035), ink(), (14, 0, 0), 0.015)
tube((0, 0.02, 1.43), 0.62, 0.05, ink(), (-9, 4, 0), 0.02); tube((0.01, 0.06, 1.66), 0.4, 0.46, ink(), (-9, 4, 0), 0.05, 0.43); tube((0, 0.03, 1.5), 0.415, 0.09, brass(), (-9, 4, 0), 0.01)
box((1.15, -0.1, 0.3), (0.5, 0.06, 0.62), mat("signal", SIGNAL, 0.35), (-14, 0, -16), 0.03); box((-1.15, 0.1, 0.3), (0.5, 0.06, 0.62), mat("red", RED, 0.4), (-14, 0, 18), 0.03)
shoot("role")

# A gate and two shapes.
start(0.58, 46)
for x in (-0.72, 0.72): box((x, 0, 0.6), (0.14, 0.3, 1.2), ink(), bevel=0.03)
box((0, 0, 1.22), (1.7, 0.34, 0.16), ink(), bevel=0.03)
for i in range(7): tube((-0.54 + i * 0.18, 0, 0.6), 0.028, 1.15, brass())
for i in range(6): box((-0.5 + (i % 3) * 0.34, -0.75 - (i // 3) * 0.34, 0.14), (0.27, 0.27, 0.27), mat("red", RED, 0.38), (0, 0, 5 - i * 4), 0.04)
for i in range(3): ball((1.2 + i * 0.16, -0.55 + i * 0.55, 0.15), 0.15, mat("signal", SIGNAL, 0.3))
shoot("filter")

# A desk calendar.
start(0.7, 47)
box((0, 0, 0.06), (1.7, 1.0, 0.12), mat("wood", (0.16, 0.08, 0.035), 0.5), bevel=0.04)
box((0, 0.05, 0.72), (1.45, 0.07, 1.15), paper(), (-14, 0, 0), 0.02); box((0, 0.145, 1.24), (1.47, 0.09, 0.2), mat("red", RED, 0.4), (-14, 0, 0), 0.02)
for i in range(6): ring((-0.55 + i * 0.22, 0.2, 1.36), 0.07, 0.014, brass(), (0, 90, 0))
for j in range(4):
    for i in range(7):
        p = Vector((-0.57 + i * 0.19, -0.042, 0.28 - j * 0.2)); p.rotate(Euler((rad(-14), 0, 0))); hot = (i, j) == (4, 1)
        box(p + Vector((0, 0.05, 0.72)), (0.13, 0.016, 0.12) if not hot else (0.17, 0.05, 0.16), mat("brass", BRASS, 0.28, 1) if hot else mat("day", (0.5, 0.47, 0.4), 0.8), (-14, 0, 0), 0.01)
shoot("secret")

# A letter with a seal.
start(0.42, 54)
box((0, 0, 0.5), (1.75, 0.045, 1.08), paper(), (-58, 0, -9), 0.012)
e = Euler((rad(-58), 0, rad(-9)))
def on(x, z, out=0.03):
    p = Vector((x, -out, z)); p.rotate(e); return p + Vector((0, 0, 0.5))
for s in (-1, 1): box(on(s * 0.43, 0.2), (1.0, 0.012, 0.022), mat("fold", (0.45, 0.41, 0.33), 0.8), (-58, s * 32, -9), 0.004)
seal = tube(on(0, -0.06, 0.05), 0.2, 0.06, mat("red", RED, 0.25), (32, 0, -9), 0.025, 0.18); ring(on(0, -0.06, 0.085), 0.125, 0.014, mat("red", RED, 0.25), (32, 0, -9))
box((0.95, -0.75, 0.05), (0.62, 0.42, 0.018), paper(), (0, 0, 24), 0.004); lines((0.95, -0.75, 0.052), 0.45, 3, ink(), (0, 0, 24), 0.1, 4)
shoot("voice")

# A card comes out of a machine.
start(0.46, 54)
box((0, 0.35, 0.45), (1.6, 0.9, 0.9), ink(), bevel=0.07); box((0, -0.11, 0.5), (1.05, 0.04, 0.07), mat("slot", (0.002, 0.002, 0.002), 0.9), bevel=0.005)
box((0.52, -0.105, 0.74), (0.12, 0.02, 0.12), mat("lamp", SIGNAL, 0.3, 0, 6), bevel=0.01)
box((0, -0.5, 0.42), (0.92, 0.95, 0.022), paper(), (12, 0, 0), 0.008); box((0, -0.77, 0.376), (0.92, 0.2, 0.024), brass(), (12, 0, 0), 0.006)
lines((0.13, -0.42, 0.445), 0.42, 3, ink(), (12, 0, 0), 0.12, 6); box((-0.28, -0.42, 0.452), (0.24, 0.3, 0.012), mat("signal", SIGNAL, 0.4), (12, 0, 0), 0.01)
shoot("tool")

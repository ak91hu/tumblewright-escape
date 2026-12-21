"""Renders the small pictures of the game with Cycles on transparent film.

Run: python export/pictures.py -- out=<folder> key=<folder written by bake-input.mjs key> spp=128
  leaves.leafcolor.png   four sprays of twigs with real, curled leaves, seen from above; grey, the game tints them per plant
  leaves.leafnormal.png  the surface of the same leaves, so that a flat card catches the light like a twig
  key.png                the building key for the case file
"""
import json, math, os, random, sys
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:])
OUT, SPP, SIZE = os.path.abspath(args["out"]), int(args.get("spp", 128)), 1024
os.makedirs(OUT, exist_ok=True)


def start(w, h, transform):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device, s.cycles.seed, s.cycles.samples = "CPU", 3, SPP
    s.cycles.use_denoising = True
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.render.image_settings.file_format, s.render.image_settings.color_mode = "PNG", "RGBA"
    s.view_settings.view_transform = transform
    s.world = bpy.data.worlds.new("w"); s.world.use_nodes = True
    return s


def mesh(name, co, faces, m, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(co, [], faces)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def shoot(s, name):
    s.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("rendered", name, flush=True)


# ------------------------------------------------------------------ twigs
s = start(SIZE, SIZE, "Standard")
leaf, bark = bpy.data.materials.new("leaf"), bpy.data.materials.new("bark")
leaf.use_nodes = bark.use_nodes = True
p = leaf.node_tree.nodes["Principled BSDF"]
p.inputs["Roughness"].default_value = 0.55
a = leaf.node_tree.nodes.new("ShaderNodeAttribute"); a.attribute_name = "tone"
leaf.node_tree.links.new(a.outputs["Color"], p.inputs["Base Color"])
bark.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.16, 0.13, 0.1, 1)

r = random.Random(5)
co, faces, tone = [], [], []
ALONG, ACROSS = 9, 7


def add_leaf(at, heading, length, lift, roll):
    """A pointed oval, folded along the midrib, bent down at the tip, with a lighter midrib and side veins."""
    base, half = len(co), length * 0.36
    turn = Matrix.Translation(at) @ Euler((0, 0, heading)).to_matrix().to_4x4() @ Euler((lift, roll, 0)).to_matrix().to_4x4()
    g, bend, wave = 0.55 + 0.35 * r.random(), 0.25 + 0.5 * r.random(), r.random() * 6
    for i in range(ALONG):
        t = i / (ALONG - 1)
        w = half * math.sin(math.pi * t ** 0.8) ** 0.8 * (1 - 0.25 * t) + 1e-4
        for j in range(ACROSS):
            u = j / (ACROSS - 1) * 2 - 1
            z = abs(u) * w * 0.45 - bend * length * t * t * 0.5 + 0.05 * length * math.sin(t * 9 + wave) * abs(u)
            co.append(turn @ Vector((u * w, t * length, z)))
            vein = 0.22 * math.exp(-(u / 0.09) ** 2) + 0.07 * max(0, math.cos((t * 7 - abs(u) * 1.1) * 2 * math.pi)) ** 6
            v = g * (0.9 + 0.1 * (1 - abs(u))) + vein
            tone.append((v, v, v, 1))
    for i in range(ALONG - 1):
        for j in range(ACROSS - 1):
            k = base + i * ACROSS + j
            faces.append((k, k + 1, k + ACROSS + 1, k + ACROSS))


def branch(a, b, thick):
    """Thin, slightly tapered stick between two points."""
    d = b - a
    if d.length < 1e-4:
        return
    q, ring = d.to_track_quat("Z", "Y"), 6
    c = [a + q @ Vector((math.cos(k / ring * math.tau) * thick, math.sin(k / ring * math.tau) * thick, 0)) for k in range(ring)]
    c += [b + q @ Vector((math.cos(k / ring * math.tau) * thick * 0.6, math.sin(k / ring * math.tau) * thick * 0.6, 0)) for k in range(ring)]
    mesh("stick", c, [(k, (k + 1) % ring, ring + (k + 1) % ring, ring + k) for k in range(ring)], bark)


# One unit is a quarter of the picture. Nothing may cross its edge: the neighbour is another card.
EDGE = 0.4


def twig(middle, at, heading, length, thick, z):
    """A stick that bends a little, with a leaf on either side of every joint and one at its tip. Returns its joints."""
    turn, joints, step = r.uniform(-0.12, 0.12), [], 0.036
    for k in range(max(2, round(length / step))):
        heading += turn + r.uniform(-0.12, 0.12)
        to = at + Vector((-math.sin(heading) * step, math.cos(heading) * step, r.uniform(-0.008, 0.012) + z))
        if max(abs(to.x - middle.x), abs(to.y - middle.y)) > EDGE:
            break
        branch(at, to, thick * (1 - 0.6 * k * step / length))
        at = to
        joints.append((at.copy(), heading))
        for side in (-1, 1):
            if k and r.random() < 0.86:
                add_leaf(at, heading + side * r.uniform(0.6, 1.2), r.uniform(0.05, 0.085), r.uniform(-0.15, 0.55), r.uniform(-0.6, 0.6))
    add_leaf(at, heading, r.uniform(0.06, 0.085), r.uniform(0, 0.4), r.uniform(-0.4, 0.4))
    return joints


# A spray of a real tree: a stem from the edge to the tip, with side twigs that get shorter. The gaps between them
# matter as much as the leaves, or a card looks like one huge leaf from afar.
for quarter in range(4):
    middle = Vector((quarter % 2 - 0.5, quarter // 2 - 0.5, 0))
    for lean, depth, share in ((r.uniform(-0.15, 0.15), 0, 1), (r.choice((-1, 1)) * r.uniform(0.45, 0.6), -0.12, 0.8)):
        stem = twig(middle, middle + Vector((-0.36 * math.sin(-lean), -EDGE + 0.01, depth)), lean, 0.78 * share, 0.0065, 0)
        for k, (at, heading) in enumerate(stem[2:], 2):
            if k % 2 == 0:
                side = 1 if k % 4 else -1
                twig(middle, at, heading + side * r.uniform(0.65, 1), (0.36 - 0.28 * k / len(stem)) * r.uniform(0.75, 1.1) * share, 0.0036, 0)
leaves = mesh("leaves", co, faces, leaf)
leaves.data.attributes.new("tone", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.array(tone, np.float32).ravel())
cam = bpy.data.cameras.new("top"); cam.type, cam.ortho_scale = "ORTHO", 2
eye = bpy.data.objects.new("top", cam); eye.location = (0, 0, 5); s.collection.objects.link(eye); s.camera = eye
# An even sky: the picture holds the colour and the shade that the leaves cast on each other, but no direction of light.
background = s.world.node_tree.nodes.get("Background") or s.world.node_tree.nodes.new("ShaderNodeBackground")
background.inputs["Color"].default_value = (1, 1, 1, 1)
shoot(s, "leaves.leafcolor")
for m in (leaf, bark):
    t = m.node_tree; t.nodes.clear()
    g, k, e, o = t.nodes.new("ShaderNodeNewGeometry"), t.nodes.new("ShaderNodeVectorMath"), t.nodes.new("ShaderNodeEmission"), t.nodes.new("ShaderNodeOutputMaterial")
    k.operation = "MULTIPLY_ADD"; k.inputs[1].default_value = k.inputs[2].default_value = (0.5, 0.5, 0.5)
    t.links.new(g.outputs["Normal"], k.inputs[0]); t.links.new(k.outputs[0], e.inputs["Color"]); t.links.new(e.outputs[0], o.inputs["Surface"])
s.view_settings.view_transform = "Raw"
s.cycles.use_denoising = False
shoot(s, "leaves.leafnormal")

# Pixels without a leaf get the mean of the leaves, or the small versions of the picture would have dark rims.
for name, empty in (("leaves.leafcolor", None), ("leaves.leafnormal", (0.5, 0.5, 1))):
    img = bpy.data.images.load(os.path.join(OUT, name + ".png")); img.alpha_mode = "STRAIGHT"
    px = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
    solid = px[:, 3] > 0.5
    print(name, "covered", round(float(solid.mean()), 3), "mean", px[solid, :3].mean(0), flush=True)
    px[~solid, :3] = px[solid, :3].mean(0) if empty is None else empty
    if empty is not None:
        px[:, 3] = 1
    img.pixels.foreach_set(px.ravel()); img.save()

# ------------------------------------------------------------------ the key
s = start(512, 328, "AgX")
src = os.path.abspath(args["key"])
for d in json.load(open(os.path.join(src, "scene.json")))["meshes"]:
    m = bpy.data.materials.new(d["name"]); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*d["color"], 1)
    p.inputs["Roughness"].default_value, p.inputs["Metallic"].default_value = d["rough"], d["metal"]
    co = np.fromfile(os.path.join(src, d["name"] + ".position"), np.float32).reshape(-1, 3)
    ix = np.fromfile(os.path.join(src, d["name"] + ".index"), np.uint32).reshape(-1, 3)
    ob = mesh(d["name"], co.tolist(), ix.tolist(), m, smooth=False)
    ob.rotation_euler = (math.radians(90), math.radians(58), math.radians(22))
cam = bpy.data.cameras.new("eye"); cam.lens, cam.clip_start = 85, 0.01
eye = bpy.data.objects.new("eye", cam); eye.location, eye.rotation_euler = (0, -0.42, 0), (math.pi / 2, 0, 0)
s.collection.objects.link(eye); s.camera = eye
for at, size, power, color in (((0.3, -0.35, 0.4), 0.25, 3.2, (1, 0.93, 0.82)), ((-0.4, -0.2, 0.1), 0.3, 1.1, (0.7, 0.82, 1)), ((0, 0.3, 0.3), 0.2, 2, (1, 1, 1))):
    light = bpy.data.lights.new("area", "AREA"); light.size, light.energy, light.color = size, power, color
    ob = bpy.data.objects.new("area", light); ob.location = at
    ob.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler(); s.collection.objects.link(ob)
background = s.world.node_tree.nodes.get("Background") or s.world.node_tree.nodes.new("ShaderNodeBackground")
background.inputs["Color"].default_value = (0.5, 0.52, 0.56, 1)
shoot(s, "key")

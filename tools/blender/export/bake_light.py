"""Bakes the indirect light of a game stage with Cycles and renders the panorama for its reflections.

Input:  node tools/assets/bake-input.mjs <stage> <folder>
Run:    python export/bake_light.py -- in=<folder> out=<folder> what=light|pano spp=256
Output: <stage>.light.exr (irradiance; row 0 of the texture is v = 0) and <stage>.pano.exr (radiance)

The light of the sky and of the lamps is baked in full, the light of the sun without its first hit: the game adds that
one in real time, with sharp shadows.
"""
import json, math, os, sys, time
import bpy
import numpy as np
from mathutils import Vector

args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:])
SRC, OUT = os.path.abspath(args["in"]), os.path.abspath(args["out"])
SPP, WHAT = int(args.get("spp", 256)), args["what"]
S = json.load(open(os.path.join(SRC, "scene.json")))
W, H = S["size"]
os.makedirs(OUT, exist_ok=True)
read = lambda name, kind, t=np.float32: np.fromfile(os.path.join(SRC, f"{name}.{kind}"), t)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
cy = scene.cycles
cy.device, cy.seed = "CPU", 7
cy.use_adaptive_sampling = False
cy.max_bounces, cy.diffuse_bounces, cy.transparent_max_bounces = 10, 8, 24
cy.sample_clamp_indirect = 20
cy.caustics_reflective = cy.caustics_refractive = False
scene.render.threads_mode = "AUTO"


def picture(name, w, h):
    """A picture of light. Declared as data, or it would be read and saved like a colour, with the sRGB curve applied."""
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    return img


def nodes(m):
    m.use_nodes = True
    m.node_tree.nodes.clear()
    return m.node_tree, m.node_tree.nodes.new("ShaderNodeOutputMaterial")


def material(d, bake, image=None):
    """`bake`: plain diffuse with the strength of the bake lamps. Otherwise the look that a reflection shows."""
    m = bpy.data.materials.new(d["name"])
    nt, out = nodes(m)
    mean = [min(0.85, (a + b) / 2) for a, b in zip(d["color"], d["color2"])]
    if d["metal"] > 0.8 and bake:
        mean = [0.6 * v for v in mean]
    if bake:
        s = nt.nodes.new("ShaderNodeBsdfDiffuse")
        s.inputs["Color"].default_value = (0.16, 0.21, 0.06, 1) if d["vertexColor"] else (*mean, 1)
    else:
        s = nt.nodes.new("ShaderNodeBsdfPrincipled")
        s.inputs["Base Color"].default_value = (*mean, 1)
        s.inputs["Roughness"].default_value = d["rough"]
        s.inputs["Metallic"].default_value = d["metal"]
        s.inputs["Coat Weight"].default_value = d["coat"]
        if d["vertexColor"]:
            a = nt.nodes.new("ShaderNodeAttribute"); a.attribute_name = "tint"
            nt.links.new(a.outputs["Color"], s.inputs["Base Color"])
    shader = s.outputs[0]
    if max(*d["bakeEmit"], *d["emit"]) > 0:
        # Lamps shine on their front only. In the panorama the eye sees their glow, the room gets the light of the bake.
        e, g, k = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeNewGeometry"), nt.nodes.new("ShaderNodeMath")
        k.operation = "SUBTRACT"; k.inputs[0].default_value = 1
        e.inputs["Color"].default_value = (*d["bakeEmit"], 1)
        nt.links.new(g.outputs["Backfacing"], k.inputs[1]); nt.links.new(k.outputs[0], e.inputs["Strength"])
        if not bake:
            mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
            mix.inputs["A"].default_value, mix.inputs["B"].default_value = (*d["bakeEmit"], 1), (*d["emit"], 1)
            nt.links.new(nt.nodes.new("ShaderNodeLightPath").outputs["Is Camera Ray"], mix.inputs["Factor"])
            nt.links.new(mix.outputs["Result"], e.inputs["Color"])
        add = nt.nodes.new("ShaderNodeAddShader")
        nt.links.new(shader, add.inputs[0]); nt.links.new(e.outputs[0], add.inputs[1])
        shader = add.outputs[0]
    lamp = d["name"].startswith("bake")
    if d["leaf"] or (lamp and not bake):
        t, mix = nt.nodes.new("ShaderNodeBsdfTransparent"), nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(shader, mix.inputs[1]); nt.links.new(t.outputs[0], mix.inputs[2])
        if lamp:
            # Helpers of the bake are invisible.
            nt.links.new(nt.nodes.new("ShaderNodeLightPath").outputs["Is Camera Ray"], mix.inputs["Factor"])
        elif not bake:
            # Leaf-sized cut-outs instead of whole cards.
            v, c = nt.nodes.new("ShaderNodeTexVoronoi"), nt.nodes.new("ShaderNodeMath")
            v.inputs["Scale"].default_value = 11; c.operation = "GREATER_THAN"; c.inputs[1].default_value = 0.42
            nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Object"], v.inputs["Vector"])
            nt.links.new(v.outputs["Distance"], c.inputs[0]); nt.links.new(c.outputs[0], mix.inputs["Factor"])
        shader = mix.outputs[0]
    nt.links.new(shader, out.inputs["Surface"])
    if image:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = image
        nt.nodes.active = t
    return m


def build(name, parts):
    """One object from several materials."""
    co, no, ix, mi, uv, tint, base = [], [], [], [], [], [], 0
    for k, d in enumerate(parts):
        n = d["vertices"]
        co.append(read(d["name"], "position")); no.append(read(d["name"], "normal"))
        ix.append(read(d["name"], "index", np.uint32).astype(np.int32) + base)
        mi.append(np.full(d["triangles"], k, np.int32))
        uv.append(read(d["name"], "uv").reshape(-1, 2) if d["lightmap"] else np.zeros((n, 2), np.float32))
        c = np.ones((n, 4), np.float32)
        if d["vertexColor"]:
            c[:, :3] = read(d["name"], "color").reshape(-1, 3)
        tint.append(c)
        base += n
    co, no, ix, mi, uv, tint = (np.concatenate(v) for v in (co, no, ix, mi, uv, tint))
    me = bpy.data.meshes.new(name)
    me.vertices.add(base); me.vertices.foreach_set("co", co)
    me.loops.add(len(ix)); me.loops.foreach_set("vertex_index", ix)
    me.polygons.add(len(ix) // 3); me.polygons.foreach_set("loop_start", np.arange(0, len(ix), 3, dtype=np.int32))
    me.polygons.foreach_set("material_index", mi)
    me.uv_layers.new(name="light").data.foreach_set("uv", uv[ix].ravel())
    me.attributes.new("tint", "FLOAT_COLOR", "POINT").data.foreach_set("color", tint.ravel())
    me.update(calc_edges=True)
    me.polygons.foreach_set("use_smooth", np.ones(len(ix) // 3, bool))
    me.normals_split_custom_set_from_vertices(no.reshape(-1, 3))
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def dress(ob, parts, bake, image=None):
    # Slots are replaced one by one: clearing them would also reset the material index of every triangle.
    for i, d in enumerate(parts):
        m = material(d, bake, image)
        if i < len(ob.data.materials):
            ob.data.materials[i] = m
        else:
            ob.data.materials.append(m)


solid = [d for d in S["meshes"] if not d["glass"]]
mapped, rest = [d for d in solid if d["lightmap"]], [d for d in solid if not d["lightmap"]]
lit, other = build("lit", mapped), build("rest", rest)
image = picture("light", W, H)

world = bpy.data.worlds.new("sky"); scene.world = world
world.use_nodes = True
nt = world.node_tree
background = nt.nodes.get("Background") or nt.nodes.new("ShaderNodeBackground")


def sky(scale, limit):
    w, h = S["sky"]
    data = np.fromfile(os.path.join(SRC, "sky"), np.float32).reshape(-1, 4)
    data = np.minimum(data, limit) * scale
    data[:, 3] = 1
    img = picture("sky", w, h)
    img.pixels.foreach_set(data.ravel()); img.pack()
    t = nt.nodes.new("ShaderNodeTexEnvironment"); t.image = img
    nt.links.new(t.outputs["Color"], background.inputs["Color"])


sun = None
if S["sun"]:
    light = bpy.data.lights.new("sun", "SUN")
    light.color, light.angle = S["sun"]["color"], math.radians(0.6)
    sun = bpy.data.objects.new("sun", light); scene.collection.objects.link(sun)
    sun.rotation_euler = Vector(S["sun"]["dir"]).to_track_quat("-Z", "Y").to_euler()
    # The window panes are left out of the bake; they swallow this share of the light.
    light.energy = S["sun"]["energy"] * (1 if S["sun"].get("storm") else 0.85)


def save(pixels, w, h, name):
    img = picture(name, w, h)
    img.pixels.foreach_set(pixels.astype(np.float32).ravel())
    img.filepath_raw, img.file_format = os.path.join(OUT, name + ".exr"), "OPEN_EXR"
    img.save()
    print(f"{name}: mean {pixels[:, :3].mean():.4f}, max {pixels[:, :3].max():.2f}, not finite {int((~np.isfinite(pixels)).sum())}", flush=True)
    # Read the file back: what the encoder gets has to be what was computed.
    back, check = bpy.data.images.load(img.filepath_raw, check_existing=False), np.empty(w * h * 4, np.float32)
    back.pixels.foreach_get(check); bpy.data.images.remove(back)
    if abs(check.reshape(-1, 4)[:, :3].max() / max(pixels[:, :3].max(), 1e-6) - 1) > 0.02:
        raise SystemExit(f"{name} changed while it was saved: max {check.reshape(-1, 4)[:, :3].max()}")
    if not 1e-3 < pixels[:, :3].mean() < 100:
        raise SystemExit(f"{name} is empty or far too bright")
    return img


def bake(passes, samples):
    t = time.time()
    cy.samples = samples
    image.pixels.foreach_set(np.zeros(W * H * 4, np.float32))
    for o in scene.objects:
        o.select_set(o is lit)
    bpy.context.view_layer.objects.active = lit
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=3 * S["fine"], margin_type="EXTEND", use_clear=True)
    out = np.empty(W * H * 4, np.float32)
    image.pixels.foreach_get(out)
    print(f"bake {sorted(passes)} {samples} spp: {time.time() - t:.0f} s", flush=True)
    return out.reshape(-1, 4)


def denoised(img, w, h):
    """Open Image Denoise through the compositor, in a scene of its own."""
    s = bpy.data.scenes.new("denoise")
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.camera = bpy.data.objects.new("eye", bpy.data.cameras.new("eye")); s.collection.objects.link(s.camera)
    tree = bpy.data.node_groups.new("denoise", "CompositorNodeTree")
    s.compositing_node_group = tree
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    a, d, o = tree.nodes.new("CompositorNodeImage"), tree.nodes.new("CompositorNodeDenoise"), tree.nodes.new("NodeGroupOutput")
    a.image = img
    tree.links.new(a.outputs["Image"], d.inputs["Image"]); tree.links.new(d.outputs["Image"], o.inputs[0])
    s.render.engine = "CYCLES"; s.cycles.samples = 1
    s.render.use_compositing = True
    return render(s, w, h)


def render(s, w, h):
    f = s.render.image_settings
    f.file_format, f.color_mode, f.color_depth = "OPEN_EXR", "RGB", "32"
    s.render.filepath = os.path.join(OUT, "tmp.exr")
    bpy.ops.render.render(write_still=True, scene=s.name)
    img = bpy.data.images.load(s.render.filepath, check_existing=False)
    px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px)
    bpy.data.images.remove(img); os.remove(s.render.filepath)
    return px.reshape(-1, 4)


# ------------------------------------------------------------------ irradiance
def light():
    dress(lit, mapped, True, image); dress(other, rest, True)
    if S["sun"]:
        sky(0.9, 5.0)
    else:
        background.inputs["Color"].default_value = (0, 0, 0, 1)
    if sun:
        sun.hide_render = True
    E = bake({"DIRECT", "INDIRECT"}, SPP)
    if sun:
        sun.hide_render = False
        background.inputs["Strength"].default_value = 0
        lamps = [(m, n, n.inputs["Color"].default_value[:]) for m in bpy.data.materials for n in m.node_tree.nodes if n.type == "EMISSION"]
        for _, n, _c in lamps:
            n.inputs["Color"].default_value = (0, 0, 0, 1)
        E = E + bake({"INDIRECT"}, SPP)
        for _, n, c in lamps:
            n.inputs["Color"].default_value = c
        background.inputs["Strength"].default_value = 1
    E = np.nan_to_num(E * math.pi, nan=0, posinf=0, neginf=0)
    E[:, 3] = 1
    raw = save(E, W, H, f"{S['stage']}.raw")
    smooth = denoised(raw, W, H)
    smooth[:, 3] = 1
    save(np.maximum(smooth, 0), W, H, f"{S['stage']}.light")


# ------------------------------------------------------------------ reflections
def pano():
    t = time.time()
    dress(lit, mapped, False); dress(other, rest, False)
    for sign in json.load(open(os.path.join(SRC, "signs.json"))):
        at, u, v, out = (Vector(sign[k]) for k in ("at", "u", "v", "normal"))
        me = bpy.data.meshes.new("sign")
        me.from_pydata([at - u - v + out * 0.002, at + u - v + out * 0.002, at + u + v + out * 0.002, at - u + v + out * 0.002], [], [(0, 1, 2, 3)])
        m = bpy.data.materials.new("sign"); tree, end = nodes(m)
        e = tree.nodes.new("ShaderNodeEmission"); e.inputs["Color"].default_value = (*sign["glow"], 1)
        tree.links.new(e.outputs[0], end.inputs["Surface"]); me.materials.append(m)
        scene.collection.objects.link(bpy.data.objects.new("sign", me))
    if S["sun"]:
        sky(1.0, 60.0)
    cam = bpy.data.cameras.new("pano"); eye = bpy.data.objects.new("pano", cam); scene.collection.objects.link(eye)
    cam.type = "PANO"
    (cam if hasattr(cam, "panorama_type") else cam.cycles).panorama_type = "EQUIRECTANGULAR"
    # The middle of the picture looks along +x, as the game expects.
    eye.location, eye.rotation_euler = S["probe"]["at"], (math.pi / 2, 0, -math.pi / 2)
    scene.camera = eye
    cy.samples, cy.use_denoising = SPP, True
    w, h = 2048, 1024
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = w, h, 100
    P = render(scene, w, h); P[:, 3] = 1
    save(np.clip(P, 0, 400), w, h, f"{S['stage']}.pano")
    print(f"panorama {SPP} spp: {time.time() - t:.0f} s", flush=True)


{"light": light, "pano": pano}[WHAT]()

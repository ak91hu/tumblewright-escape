"""Shared helpers for the escape-room reference renders (Blender 5.0 `bpy` module, Cycles CPU).

Install:  uv venv -p 3.11 bvenv && uv pip install -p bvenv/bin/python bpy
Run:      bvenv/bin/python scenes/scene_office.py -- cam=A w=1920 h=1080 spp=96
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.environ.get("ESCAPE_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
UI = os.path.join(ROOT, "ui")
FONTS = os.path.join(ROOT, "fonts")
RENDERS = os.path.join(ROOT, "renders")
os.makedirs(RENDERS, exist_ok=True)

def cli_args():
    """Parse `-- key=value ...` arguments."""
    if "--" not in sys.argv:
        return {}
    return dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:])

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()

# ---------------------------------------------------------------- materials
_mats = {}

def _principled(m):
    return m.node_tree.nodes["Principled BSDF"], m.node_tree

def mat(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, spec=0.5, emit=None, emit_str=0.0,
        trans=0.0, coat=0.0, sheen=0.0, ior=1.45):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p, nt = _principled(m)
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Specular IOR Level"].default_value = spec
    p.inputs["IOR"].default_value = ior
    p.inputs["Transmission Weight"].default_value = trans
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Sheen Weight"].default_value = sheen
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = emit_str
    _mats[name] = m
    return m

def noisy(name, c1, c2, rough=0.6, scale=40.0, bump=0.15, detail=8.0, rough2=None, metal=0.0, coords="Object"):
    """Two-colour noise variation + bump: fabric, carpet, plaster, stone, plastic."""
    if name in _mats:
        return _mats[name]
    m = mat(name, c1, rough, metal)
    p, nt = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale
    nz.inputs["Detail"].default_value = detail
    nt.links.new(tc.outputs[coords], nz.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*c1, 1)
    ramp.color_ramp.elements[1].color = (*c2, 1)
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], p.inputs["Base Color"])
    if rough2 is not None:
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["To Min"].default_value = rough
        mr.inputs["To Max"].default_value = rough2
        nt.links.new(nz.outputs["Fac"], mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], p.inputs["Roughness"])
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = bump
    b.inputs["Distance"].default_value = 0.02
    nt.links.new(nz.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    return m

def tiles(name, c1, c2, seam, size=0.5, rough=0.85, scale_noise=180.0, bump=0.25, mortar=0.004, coords="Object"):
    """Carpet tiles, paving, ceiling grid, keyboard keys: brick texture + fine noise."""
    if name in _mats:
        return _mats[name]
    m = mat(name, c1, rough)
    p, nt = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    br = nt.nodes.new("ShaderNodeTexBrick")
    br.offset = 0.0
    br.inputs["Scale"].default_value = 1.0 / size
    br.inputs["Mortar Size"].default_value = mortar
    br.inputs["Brick Width"].default_value = 1.0
    br.inputs["Row Height"].default_value = 1.0
    br.inputs["Color1"].default_value = (*c1, 1)
    br.inputs["Color2"].default_value = (*c2, 1)
    br.inputs["Mortar"].default_value = (*seam, 1)
    nt.links.new(tc.outputs[coords], br.inputs["Vector"])
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale_noise
    nz.inputs["Detail"].default_value = 10
    nt.links.new(tc.outputs[coords], nz.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs["Factor"].default_value = 0.35
    nt.links.new(br.outputs["Color"], mix.inputs["A"])
    nt.links.new(nz.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
    add = nt.nodes.new("ShaderNodeMath"); add.operation = 'ADD'
    nt.links.new(br.outputs["Fac"], add.inputs[0])
    nt.links.new(nz.outputs["Fac"], add.inputs[1])
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = bump
    b.inputs["Distance"].default_value = 0.01
    nt.links.new(add.outputs["Value"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    return m

def wood(name, c1=(0.45, 0.28, 0.15), c2=(0.30, 0.17, 0.08), rough=0.45, scale=6.0):
    if name in _mats:
        return _mats[name]
    m = mat(name, c1, rough, coat=0.2)
    p, nt = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 12, 1)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    wv = nt.nodes.new("ShaderNodeTexWave")
    wv.inputs["Scale"].default_value = scale
    wv.inputs["Distortion"].default_value = 6
    wv.inputs["Detail"].default_value = 4
    nt.links.new(mp.outputs["Vector"], wv.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*c1, 1)
    ramp.color_ramp.elements[1].color = (*c2, 1)
    nt.links.new(wv.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], p.inputs["Base Color"])
    return m

def image_emit(name, path, strength=1.0, gloss=0.08):
    """A monitor/TV: emissive image under a glossy coat, so the glass still reflects the room."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    p, nt = _principled(m)
    tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = bpy.data.images.load(path)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["UV"], tx.inputs["Vector"])
    p.inputs["Base Color"].default_value = (0, 0, 0, 1)
    nt.links.new(tx.outputs["Color"], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = strength
    p.inputs["Roughness"].default_value = gloss
    p.inputs["Specular IOR Level"].default_value = 0.35
    return m

def thin_glass(name, tint=(0.92, 0.96, 0.95), blend=None):
    """Window glass that lets sunlight through without caustics: transparent + fresnel gloss."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.remove(nt.nodes["Principled BSDF"])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent"); tr.inputs["Color"].default_value = (*tint, 1)
    gl = nt.nodes.new("ShaderNodeBsdfGlossy"); gl.inputs["Roughness"].default_value = 0.02
    mx = nt.nodes.new("ShaderNodeMixShader")
    if blend is None:
        fr = nt.nodes.new("ShaderNodeFresnel"); fr.inputs["IOR"].default_value = 1.5
        nt.links.new(fr.outputs["Fac"], mx.inputs["Fac"])
    else:
        fr = nt.nodes.new("ShaderNodeLayerWeight"); fr.inputs["Blend"].default_value = blend
        nt.links.new(fr.outputs["Fresnel"], mx.inputs["Fac"])
    nt.links.new(tr.outputs["BSDF"], mx.inputs[1])
    nt.links.new(gl.outputs["BSDF"], mx.inputs[2])
    nt.links.new(mx.outputs["Shader"], nt.nodes["Material Output"].inputs["Surface"])
    _mats[name] = m
    return m

def leaf_mat(name, c1, c2, translucency=0.3):
    """Foliage: per-instance colour variation + translucency for backlit leaves."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = 0.5
    info = nt.nodes.new("ShaderNodeObjectInfo")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*c1, 1)
    ramp.color_ramp.elements[1].color = (*c2, 1)
    nt.links.new(info.outputs["Random"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], p.inputs["Base Color"])
    tr = nt.nodes.new("ShaderNodeBsdfTranslucent")
    nt.links.new(ramp.outputs["Color"], tr.inputs["Color"])
    mix = nt.nodes.new("ShaderNodeMixShader"); mix.inputs["Fac"].default_value = translucency
    nt.links.new(p.outputs["BSDF"], mix.inputs[1])
    nt.links.new(tr.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], nt.nodes["Material Output"].inputs["Surface"])
    _mats[name] = m
    return m

def snake_leaf_mat(name="snake_leaf"):
    """Sansevieria leaf: dark/light green cross bands along the blade, yellow margin by UV."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = 0.38
    p.inputs["Coat Weight"].default_value = 0.15
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave"); wave.wave_type = 'BANDS'; wave.bands_direction = 'Y'
    wave.inputs["Scale"].default_value = 9.0; wave.inputs["Distortion"].default_value = 9.0
    wave.inputs["Detail"].default_value = 3.0
    nt.links.new(tc.outputs["UV"], wave.inputs["Vector"])
    band = nt.nodes.new("ShaderNodeValToRGB")
    band.color_ramp.elements[0].color = (0.035, 0.075, 0.03, 1)
    band.color_ramp.elements[1].color = (0.11, 0.19, 0.07, 1)
    nt.links.new(wave.outputs["Fac"], band.inputs["Fac"])
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])
    edge = nt.nodes.new("ShaderNodeMath"); edge.operation = 'PINGPONG'; edge.inputs[1].default_value = 0.5
    nt.links.new(sep.outputs["X"], edge.inputs[0])
    margin = nt.nodes.new("ShaderNodeMapRange")
    margin.inputs["From Min"].default_value = 0.0; margin.inputs["From Max"].default_value = 0.06
    margin.inputs["To Min"].default_value = 1.0; margin.inputs["To Max"].default_value = 0.0
    nt.links.new(edge.outputs["Value"], margin.inputs["Value"])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'
    mix.inputs["B"].default_value = (0.55, 0.5, 0.12, 1)
    nt.links.new(margin.outputs["Result"], mix.inputs["Factor"])
    nt.links.new(band.outputs["Color"], mix.inputs["A"])
    nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
    _mats[name] = m
    return m

# ---------------------------------------------------------------- geometry

def _obj(name, me, m=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot
    if m is not None:
        o.data.materials.append(m)
    return o

def box(name, center, size, m=None, bevel=0.004, rot=(0, 0, 0), segs=2):
    """Axis box with a small bevel: bevelled edges catch highlights, which sells realism."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    bm.to_mesh(me); bm.free()
    o = _obj(name, me, m, center, rot)
    if bevel > 0 and min(size) > bevel * 2.5:
        bv = o.modifiers.new("bevel", 'BEVEL'); bv.width = bevel; bv.segments = segs
        bv.limit_method = 'ANGLE'
    return o

def plane(name, center, size, m=None, rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    sx, sy = size[0] / 2, size[1] / 2
    me.from_pydata([(-sx, -sy, 0), (sx, -sy, 0), (sx, sy, 0), (-sx, sy, 0)], [], [(0, 1, 2, 3)])
    me.uv_layers.new(name="UVMap")
    for i, uv in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
        me.uv_layers[0].data[i].uv = uv
    return _obj(name, me, m, center, rot)

def cyl(name, center, r, depth, m=None, segs=32, r2=None, rot=(0, 0, 0), smooth=True, bevel=0.0):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                          radius1=r, radius2=(r if r2 is None else r2), depth=depth)
    bm.to_mesh(me); bm.free()
    o = _obj(name, me, m, center, rot)
    if smooth:
        for f in o.data.polygons:
            f.use_smooth = True
    if bevel:
        bv = o.modifiers.new("bevel", 'BEVEL'); bv.width = bevel; bv.segments = 2; bv.limit_method = 'ANGLE'
    return o

def sphere(name, center, r, m=None, scale=(1, 1, 1), subdiv=3):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    bm.to_mesh(me); bm.free()
    o = _obj(name, me, m, center)
    o.scale = scale
    for f in o.data.polygons:
        f.use_smooth = True
    return o

def mug(name, x, y, z0, m, liquid=None, r=0.042, h=0.095, yaw=0.0):
    """Hollow ceramic mug standing on z0: slightly tapered body, 4 mm wall, rounded rim, optional coffee,
    D-shaped handle whose ends sit inside the wall. Returns its parts."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=48, radius1=r * 0.94, radius2=r, depth=h)
    top = max(bm.faces, key=lambda f: f.calc_center_median().z)
    bmesh.ops.inset_region(bm, faces=[top], thickness=0.004, depth=0)
    bmesh.ops.translate(bm, verts=top.verts, vec=(0, 0, -(h - 0.009)))
    bm.to_mesh(me); bm.free()
    body = _obj(name, me, m, (x, y, z0 + h / 2))
    for f in body.data.polygons:
        f.use_smooth = True
    bv = body.modifiers.new("bevel", 'BEVEL'); bv.width = 0.0012; bv.segments = 3; bv.limit_method = 'ANGLE'
    parts = [body]
    if liquid is not None:
        parts.append(cyl(name + "_coffee", (x, y, z0 + h - 0.02), r * 0.985 - 0.0045, 0.001, liquid, segs=48))
    R, rr, nu, nv = 0.021, 0.0052, 24, 12          # half torus in the xz plane, ends at x = 0
    verts, faces = [], []
    for i in range(nu + 1):
        u = -math.pi / 2 + math.pi * i / nu
        for j in range(nv):
            v = 2 * math.pi * j / nv
            verts.append(((R + rr * math.cos(v)) * math.cos(u), rr * math.sin(v), 1.15 * (R + rr * math.cos(v)) * math.sin(u)))
    for i in range(nu):
        for j in range(nv):
            a, b = i * nv + j, (i + 1) * nv + j
            faces.append((a, b, (i + 1) * nv + (j + 1) % nv, i * nv + (j + 1) % nv))
    hm = bpy.data.meshes.new(name + "_handle"); hm.from_pydata(verts, [], faces)
    off = r * 0.97 - 0.0015                      # handle ends buried in the wall, never poking into the cup
    handle = _obj(name + "_handle", hm, m, (x + off * math.cos(yaw), y + off * math.sin(yaw), z0 + h * 0.52), (0, 0, yaw))
    for f in handle.data.polygons:
        f.use_smooth = True
    parts.append(handle)
    return parts

def text(name, body, center, size, m, font=None, rot=(0, 0, 0), align='CENTER'):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body; cu.size = size; cu.align_x = align; cu.align_y = 'CENTER'
    if font:
        cu.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    o.location = center; o.rotation_euler = rot
    o.data.materials.append(m)
    return o

def blade(name, base, height, width, lean, yaw, m, segs=10, thickness=0.003):
    """One curved, tapered leaf blade (snake plant): a strip mesh bent along its length."""
    verts, faces, uvs = [], [], []
    for i in range(segs + 1):
        t = i / segs
        w = width * (1.0 - 0.85 * t ** 1.6) * (0.75 + 0.25 * math.sin(math.pi * min(1, t * 1.4)))
        z = height * t
        off = lean * height * t * t          # forward bend grows towards the tip
        verts += [(-w / 2, off, z), (w / 2, off, z)]
        uvs += [(0, t), (1, t)]
    for i in range(segs):
        a = 2 * i
        faces.append((a, a + 1, a + 3, a + 2))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            uv.data[li].uv = uvs[me.loops[li].vertex_index]
    for f in me.polygons:
        f.use_smooth = True
    o = _obj(name, me, m, base, (0, 0, yaw))
    so = o.modifiers.new("thickness", 'SOLIDIFY'); so.thickness = thickness; so.offset = 0
    tw = o.modifiers.new("twist", 'SIMPLE_DEFORM'); tw.deform_method = 'TWIST'; tw.deform_axis = 'Z'
    tw.angle = random.uniform(-0.5, 0.5)
    return o

def snake_plant(name, x, y, z0=0.0, h=0.9, s=1.0, pot_m=None, soil_m=None, n=13):
    leaf = snake_leaf_mat()
    cyl(name + "_pot", (x, y, z0 + 0.22 * s), 0.17 * s, 0.44 * s, pot_m, segs=48, r2=0.15 * s, bevel=0.004)
    cyl(name + "_soil", (x, y, z0 + 0.43 * s), 0.16 * s, 0.01, soil_m, segs=32)
    for k in range(n):
        a = random.uniform(0, 2 * math.pi); r = random.uniform(0.0, 0.09) * s
        blade(name + f"_lf{k}", (x + r * math.cos(a), y + r * math.sin(a), z0 + 0.42 * s),
              random.uniform(0.55, 1.0) * h, random.uniform(0.065, 0.095) * s, random.uniform(-0.25, 0.25),
              random.uniform(0, math.pi), leaf)

def leaf_obj(name, m, size=0.1):
    """Leaf instance used by particle foliage."""
    me = bpy.data.meshes.new(name)
    L, W = size, size * 0.55
    me.from_pydata([(0, 0, 0), (W * 0.5, L * 0.3, 0), (W * 0.45, L * 0.7, 0), (0, L, 0), (-W * 0.45, L * 0.7, 0),
                    (-W * 0.5, L * 0.3, 0)], [], [(0, 1, 2, 3, 4, 5)])
    return _obj(name, me, m, (0, 0, -100))

def foliage(obj, leaf, count, seed, size_random=0.6):
    """Scatter leaf instances inside `obj` (hair particles, object instancing); hide the emitter."""
    ps = obj.modifiers.new("leaves", 'PARTICLE_SYSTEM').particle_system
    st = ps.settings
    st.type = 'HAIR'; st.use_advanced_hair = True; st.hair_length = 1.0
    st.count = count; st.emit_from = 'VOLUME'; st.distribution = 'RAND'
    st.render_type = 'OBJECT'; st.instance_object = leaf
    st.particle_size = 1.0; st.size_random = size_random
    st.use_rotations = True; st.rotation_mode = 'NOR'
    st.rotation_factor_random = 1.0; st.phase_factor_random = 2.0
    ps.seed = seed
    obj.show_instancer_for_render = False
    obj.show_instancer_for_viewport = False

def tree(name, x, y, h, crown_r, leaf_m, bark_m, n_leaves=1800, seed=1, leaf_size=0.12, crowns=8, z=0.0):
    """Deciduous street/park tree: tapered trunk, branches, clustered ellipsoid crowns of leaf instances."""
    rnd = random.Random(seed)
    th = h * rnd.uniform(0.45, 0.55)
    lean = (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05))
    cyl(name + "_trunk", (x, y, z + th / 2), 0.13 * h / 10 + 0.08, th, bark_m, segs=16,
        r2=0.07 * h / 10 + 0.05, rot=(lean[0], lean[1], 0))
    lf = leaf_obj(name + "_leafsrc", leaf_m, leaf_size)
    for k in range(crowns):
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(0.1, 0.65) * crown_r
        cz = z + th + crown_r * rnd.uniform(0.2, 1.05)
        r = crown_r * rnd.uniform(0.35, 0.6)
        bx, by = x + math.cos(a) * d * 0.6, y + math.sin(a) * d * 0.6
        cyl(name + f"_br{k}", ((x + bx) / 2, (y + by) / 2, (z + th * 0.85 + cz) / 2), 0.04, (cz - z - th * 0.85) * 1.1,
            bark_m, segs=8, r2=0.015, rot=(-math.sin(a) * 0.4, math.cos(a) * 0.4, 0))
        cr = sphere(name + f"_crown{k}", (x + math.cos(a) * d, y + math.sin(a) * d, cz), r, None,
                    scale=(rnd.uniform(0.9, 1.2), rnd.uniform(0.9, 1.2), rnd.uniform(0.55, 0.8)), subdiv=2)
        foliage(cr, lf, int(n_leaves / crowns), seed * 10 + k)

# ---------------------------------------------------------------- collision checks (no object may cut into another)

def _world_tree(o, dg):
    eo = o.evaluated_get(dg)
    me = eo.to_mesh()
    mw = eo.matrix_world
    tree = BVHTree.FromPolygons([mw @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    eo.to_mesh_clear()
    return tree

def _bbox(o):
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return (Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
            Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))

def _bbox_hit(a, b, pad=0.01):
    (a0, a1), (b0, b1) = a, b
    return all(a0[i] - pad <= b1[i] and b0[i] - pad <= a1[i] for i in range(3))

def overlaps(group, others):
    """True if any mesh of `group` intersects any mesh of `others` (surface-level BVH test)."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    gboxes = [(o, _bbox(o)) for o in group if o.type == 'MESH']
    cands = [o for o in others if o.type == 'MESH' and o not in group
             and any(_bbox_hit(gb, _bbox(o)) for _, gb in gboxes)]
    if not cands:
        return False
    gtrees = [_world_tree(o, dg) for o, _ in gboxes]
    for o in cands:
        ot = _world_tree(o, dg)
        if any(t.overlap(ot) for t in gtrees):
            return True
    return False

def move_group(group, delta):
    for o in group:
        o.location += Vector(delta)

def rotate_group(group, center, angle):
    rot = Matrix.Rotation(angle, 4, 'Z')
    c = Vector(center)
    for o in group:
        o.location = c + (rot @ (o.location - c))
        o.rotation_euler.z += angle

def push_free(group, others, direction, step=0.03, max_iter=25):
    """Slide `group` along `direction` until it no longer intersects `others`."""
    d = Vector(direction).normalized() * step
    for i in range(max_iter):
        if not overlaps(group, others):
            return i
        move_group(group, d)
    raise RuntimeError(f"could not free {group[0].name}")

# ---------------------------------------------------------------- lights, camera, render

def area_light(name, loc, size, energy, color=(1, 1, 1), rot=(0, 0, 0), portal=False):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.shape = 'RECTANGLE'; ld.size = size[0]; ld.size_y = size[1]
    ld.energy = energy; ld.color = color
    if portal:
        ld.cycles.is_portal = True
    o = bpy.data.objects.new(name, ld); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot
    return o

def sun(name, direction, energy=4.0, angle=0.6, color=(1.0, 0.86, 0.68)):
    """`direction` = where the light travels (towards the ground)."""
    ld = bpy.data.lights.new(name, 'SUN'); ld.energy = energy; ld.angle = math.radians(angle); ld.color = color
    o = bpy.data.objects.new(name, ld); bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = Vector(direction).normalized().to_track_quat('-Z', 'Y').to_euler()
    return o

def point(name, loc, energy, color=(1, 1, 1), radius=0.02):
    ld = bpy.data.lights.new(name, 'POINT'); ld.energy = energy; ld.color = color; ld.shadow_soft_size = radius
    o = bpy.data.objects.new(name, ld); bpy.context.scene.collection.objects.link(o)
    o.location = loc
    return o

def sky_for_sun(direction, strength=1.0):
    """Physical sky whose glow matches the sun lamp. Sky azimuth: 0 deg = +Y, 90 deg = +X."""
    d = -Vector(direction).normalized()          # vector towards the sun
    elev = math.degrees(math.asin(max(0.01, d.z)))
    rot = math.degrees(math.atan2(d.x, d.y))
    w = bpy.data.worlds.new("World"); w.use_nodes = True
    bpy.context.scene.world = w
    nt = w.node_tree
    sk = nt.nodes.new("ShaderNodeTexSky"); sk.sky_type = 'MULTIPLE_SCATTERING'
    sk.sun_elevation = math.radians(elev); sk.sun_rotation = math.radians(rot); sk.sun_disc = False
    nt.links.new(sk.outputs["Color"], nt.nodes["Background"].inputs["Color"])
    nt.nodes["Background"].inputs["Strength"].default_value = strength
    return w

def camera(name, loc, look_at, lens=24):
    """Pinhole camera, no depth of field: every object in the reference images stays sharp."""
    cd = bpy.data.cameras.new(name); cd.lens = lens; cd.sensor_width = 36
    cd.dof.use_dof = False
    o = bpy.data.objects.new(name, cd); bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(look_at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

def render_setup(w, h, samples, exposure=0.0, look='AgX - Medium High Contrast', clamp=8.0):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    c = s.cycles
    c.device = 'CPU'; c.samples = samples
    c.use_adaptive_sampling = True; c.adaptive_threshold = 0.01
    c.filter_width = 1.2              # slightly crisper pixel filter than the 1.5 default
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = 8; c.diffuse_bounces = 4; c.glossy_bounces = 4
    c.transmission_bounces = 8; c.transparent_max_bounces = 12
    c.sample_clamp_indirect = clamp; c.blur_glossy = 1.0
    c.caustics_reflective = False; c.caustics_refractive = False
    s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = look
    s.view_settings.exposure = exposure
    bpy.context.view_layer.update()

def render(path, cam):
    s = bpy.context.scene
    s.camera = cam
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("DONE", path)

def project(cam, pts):
    """World points -> normalized image coordinates (x right, y down); used to place HTML overlays."""
    from bpy_extras.object_utils import world_to_camera_view
    out = []
    for p in pts:
        c = world_to_camera_view(bpy.context.scene, cam, Vector(p))
        out.append((round(c.x, 4), round(1 - c.y, 4)))
    return out

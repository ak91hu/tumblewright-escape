"""Exit scene – the world outside. Months after the collapse a thunderstorm rolls over the drowned city at dusk:
the glass headquarters stands gutted, a tram sits derailed in the flooded tram bed, a car still burns beside an
abandoned military checkpoint, weeds split the plaza, fires glow on the skyline and lightning forks behind the park.
The robot steps out first.
    bvenv/bin/python scenes/scene_street.py -- w=1920 h=1080 spp=96
"""
import math, os, random, sys
import bpy, bmesh
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _obj
import flood

args = cli_args()
W = int(args.get("w", 640)); H = int(args.get("h", 360)); SPP = int(args.get("spp", 16))
OUT = args.get("out", os.path.join(RENDERS, "street.png"))
random.seed(5)
rnd = random.Random(11)
reset()
CAM_LOC, CAM_AIM = Vector((9.4, -25.5, 1.6)), Vector((8.0, 15.0, 6.5))


# ---------------------------------------------------------------- shader helpers: rain-soaked surfaces, grime, soot
def _value(nt, v):
    n = nt.nodes.new("ShaderNodeValue"); n.outputs[0].default_value = v
    return n.outputs[0]

def rain_rings(nt, pos, scale=7.0, strength=0.35):
    """Rain hitting standing water: expanding rings, one per Voronoi cell, each at its own radius (bump normal)."""
    vor = nt.nodes.new("ShaderNodeTexVoronoi"); vor.feature = 'F1'
    vor.inputs["Scale"].default_value = scale; vor.inputs["Randomness"].default_value = 1.0
    nt.links.new(pos, vor.inputs["Vector"])
    ph = nt.nodes.new("ShaderNodeRGBToBW"); nt.links.new(vor.outputs["Color"], ph.inputs["Color"])
    d = vor.outputs["Distance"]
    r = flood._math(nt, 'MULTIPLY', ph.outputs["Val"], 0.45)                 # ring radius per drop
    x = flood._math(nt, 'SUBTRACT', d, r)
    wave = flood._math(nt, 'SINE', flood._math(nt, 'MULTIPLY', x, 60.0))
    env = flood._maprange(nt, flood._math(nt, 'ABSOLUTE', x), 0.08, 0.0)      # only a thin band around the radius
    fade = flood._maprange(nt, r, 0.45, 0.0)                                   # older (wider) rings are weaker
    hgt = flood._math(nt, 'MULTIPLY', flood._math(nt, 'MULTIPLY', wave, env), fade)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength; bump.inputs["Distance"].default_value = 0.002
    nt.links.new(hgt, bump.inputs["Height"])
    return bump.outputs["Normal"]

def rain_wet(m, cover=0.4, seed=0.0, darken=0.55, scale=0.22):
    """Rain-soaked ground: darker and glossier everywhere; puddles (mirror-flat clear coat with rain rings) where a
    large-scale noise rises above the threshold that `cover` sets."""
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    pos = nt.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    big = flood._noise(nt, pos, scale, 3.0, 0.55, (seed, seed * 0.37, 0))
    t = 0.62 - 0.26 * cover
    pud = flood._maprange(nt, big, t, t + 0.025)
    flood._darken_base(m, _value(nt, 1.0), darken)                          # soaked
    flood._darken_base(m, pud, 0.7)                                         # puddle beds are darker still
    nt.links.new(flood._math(nt, 'SUBTRACT', 0.42, flood._math(nt, 'MULTIPLY', pud, 0.3)), p.inputs["Roughness"])
    nt.links.new(flood._math(nt, 'ADD', 0.35, flood._math(nt, 'MULTIPLY', pud, 0.65)), p.inputs["Coat Weight"])
    nt.links.new(flood._math(nt, 'SUBTRACT', 0.09, flood._math(nt, 'MULTIPLY', pud, 0.085)), p.inputs["Coat Roughness"])
    p.inputs["Coat IOR"].default_value = 1.33
    nt.links.new(rain_rings(nt, pos), p.inputs["Coat Normal"])
    return m

def grime(m, z0, z1, darken=0.45, line=None):
    """Dirt and silt darkening below z1 (world height), strongest at z0; optional flood tide line at `line`."""
    nt = m.node_tree
    pos = nt.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(pos, sep.inputs[0])
    z = flood._math(nt, 'ADD', sep.outputs["Z"], flood._math(nt, 'MULTIPLY', flood._noise(nt, pos, 3.0, 4.0), 0.25))
    flood._darken_base(m, flood._maprange(nt, z, z1, z0), darken)
    if line is not None:
        band = flood._maprange(nt, flood._math(nt, 'ABSOLUTE', flood._math(nt, 'SUBTRACT', z, line)), 0.05, 0.0)
        flood._darken_base(m, band, 0.55)
    return m

def soot_mat(name):
    """Smoke-blackened facade above a burnt-out window: black that fades upwards and sideways (plane UVs)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (0.012, 0.011, 0.01, 1); p.inputs["Roughness"].default_value = 0.9
    uv = nt.nodes.new("ShaderNodeTexCoord").outputs["UV"]
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(uv, sep.inputs[0])
    across = flood._math(nt, 'ABSOLUTE', flood._math(nt, 'SUBTRACT', sep.outputs["X"], 0.5))
    a = flood._math(nt, 'MULTIPLY', flood._maprange(nt, sep.outputs["Y"], 1.0, 0.0), flood._maprange(nt, across, 0.5, 0.1))
    a = flood._math(nt, 'MULTIPLY', a, flood._maprange(nt, flood._noise(nt, uv, 6.0, 6.0, 0.6), 0.3, 0.6, 0.35, 1.0))
    tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(a, mx.inputs["Fac"]); nt.links.new(tr.outputs["BSDF"], mx.inputs[1]); nt.links.new(p.outputs["BSDF"], mx.inputs[2])
    nt.links.new(mx.outputs["Shader"], nt.nodes["Material Output"].inputs["Surface"])
    return m

def cracked_glass(name, centre_uv=(0.62, 0.4)):
    """Dark glass with a spider-web fracture: radial and ring cracks catch light as thin pale lines."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (0.02, 0.025, 0.028, 1); p.inputs["Roughness"].default_value = 0.03
    p.inputs["Specular IOR Level"].default_value = 0.8
    uv = nt.nodes.new("ShaderNodeTexCoord").outputs["UV"]
    sub = nt.nodes.new("ShaderNodeVectorMath"); sub.operation = 'SUBTRACT'
    nt.links.new(uv, sub.inputs[0]); sub.inputs[1].default_value = (*centre_uv, 0)
    ln = nt.nodes.new("ShaderNodeVectorMath"); ln.operation = 'LENGTH'; nt.links.new(sub.outputs[0], ln.inputs[0])
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(sub.outputs[0], sep.inputs[0])
    ang = flood._math(nt, 'ARCTAN2', sep.outputs["Y"], sep.outputs["X"])
    radial = flood._maprange(nt, flood._math(nt, 'ABSOLUTE', flood._math(nt, 'SINE', flood._math(nt, 'ADD',
             flood._math(nt, 'MULTIPLY', ang, 7.0), flood._math(nt, 'MULTIPLY', flood._noise(nt, uv, 4.0, 3.0), 3.0)))), 0.04, 0.0)
    ring = flood._maprange(nt, flood._math(nt, 'ABSOLUTE', flood._math(nt, 'SINE', flood._math(nt, 'MULTIPLY',
           flood._math(nt, 'ADD', ln.outputs["Value"], flood._math(nt, 'MULTIPLY', flood._noise(nt, uv, 9.0, 3.0), 0.04)), 38.0))), 0.05, 0.0)
    ring = flood._math(nt, 'MULTIPLY', ring, flood._maprange(nt, ln.outputs["Value"], 0.35, 0.05))
    crack = flood._math(nt, 'MAXIMUM', flood._math(nt, 'MULTIPLY', radial, flood._maprange(nt, ln.outputs["Value"], 0.7, 0.1)), ring)
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'
    mix.inputs["A"].default_value = (0.02, 0.025, 0.028, 1); mix.inputs["B"].default_value = (0.55, 0.57, 0.58, 1)
    nt.links.new(crack, mix.inputs["Factor"]); nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
    nt.links.new(flood._math(nt, 'ADD', 0.03, flood._math(nt, 'MULTIPLY', crack, 0.5)), p.inputs["Roughness"])
    return m

def volume_mat(name, kind, centre, height, radius, lean=(0.0, 0.0), density=1.0, seed=0.0):
    """Procedural fire or smoke inside a box domain (world coordinates).
    kind 'fire': blackbody flames thinning upwards; kind 'smoke': a plume whose axis drifts downwind (lean per metre^2)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.remove(nt.nodes["Principled BSDF"])
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    pos = nt.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(pos, sep.inputs[0])
    h = flood._math(nt, 'DIVIDE', flood._math(nt, 'SUBTRACT', sep.outputs["Z"], centre[2]), height)       # 0..1 up the domain
    hh = flood._math(nt, 'MULTIPLY', h, h)
    ax = flood._math(nt, 'ADD', centre[0], flood._math(nt, 'MULTIPLY', hh, lean[0] * height * height))
    ay = flood._math(nt, 'ADD', centre[1], flood._math(nt, 'MULTIPLY', hh, lean[1] * height * height))
    dx = flood._math(nt, 'SUBTRACT', sep.outputs["X"], ax); dy = flood._math(nt, 'SUBTRACT', sep.outputs["Y"], ay)
    r = flood._math(nt, 'SQRT', flood._math(nt, 'ADD', flood._math(nt, 'MULTIPLY', dx, dx), flood._math(nt, 'MULTIPLY', dy, dy)))
    if kind == "fire":
        rad = flood._math(nt, 'MULTIPLY', radius, flood._math(nt, 'SUBTRACT', 1.0, flood._math(nt, 'MULTIPLY', h, 0.75)))
        core = flood._math(nt, 'MULTIPLY', flood._maprange(nt, flood._math(nt, 'DIVIDE', r, rad), 1.0, 0.2),
                           flood._maprange(nt, h, 1.0, 0.0))
        turb = flood._noise(nt, pos, 2.2, 6.0, 0.62, (seed, seed, -seed))
        flame = flood._maprange(nt, flood._math(nt, 'MULTIPLY', core, flood._math(nt, 'ADD', 0.35, turb)), 0.3, 0.8)   # noise only inside the flame
        vol.inputs["Color"].default_value = (0.02, 0.02, 0.02, 1)
        nt.links.new(flood._math(nt, 'MULTIPLY', flame, 1.6 * density), vol.inputs["Density"])
        bb = nt.nodes.new("ShaderNodeBlackbody")                          # hotter (yellower) in the core
        nt.links.new(flood._maprange(nt, flame, 0.0, 1.0, 1250.0, 1900.0), bb.inputs["Temperature"])
        nt.links.new(bb.outputs["Color"], vol.inputs["Emission Color"])
        nt.links.new(flood._math(nt, 'MULTIPLY', flood._math(nt, 'MULTIPLY', flame, flame), 45.0), vol.inputs["Emission Strength"])
    else:
        rad = flood._math(nt, 'MULTIPLY', radius, flood._math(nt, 'ADD', 0.6, flood._math(nt, 'MULTIPLY', h, 2.0)))
        body = flood._maprange(nt, flood._math(nt, 'DIVIDE', r, rad), 1.0, 0.15)
        body = flood._math(nt, 'MULTIPLY', body, flood._maprange(nt, h, 0.95, 0.2))   # thins out well below the domain top
        body = flood._math(nt, 'MULTIPLY', body, flood._maprange(nt, h, 0.0, 0.06))
        turb = flood._noise(nt, pos, 0.55 / radius, 9.0, 0.68, (seed, -seed, seed))
        dens = flood._maprange(nt, flood._math(nt, 'MULTIPLY', body, flood._math(nt, 'ADD', 0.2, flood._math(nt, 'MULTIPLY', turb, 1.6))),
                               0.12, 0.8)                                          # billows break up the plume, never leave it
        vol.inputs["Color"].default_value = (0.09, 0.085, 0.08, 1)
        vol.inputs["Anisotropy"].default_value = 0.25
        nt.links.new(flood._math(nt, 'MULTIPLY', dens, density), vol.inputs["Density"])
    nt.links.new(vol.outputs["Volume"], nt.nodes["Material Output"].inputs["Volume"])
    return m


# ---------------------------------------------------------------- geometry helpers
def group(name, loc, rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e)
    e.location = loc; e.rotation_euler = rot
    return e

def child(o, parent):
    o.parent = parent
    return o

def extrude_profile(name, prof, width, m, bevel=0.04):
    """Side profile [(y, z), ...] extruded across x (vehicle bodies, barriers). Caps are ear-clipped, so concave
    profiles such as wheel arches stay clean; the bevel only rounds the silhouette edges."""
    n = len(prof); hw = width / 2
    bm = bmesh.new()
    a = [bm.verts.new((-hw, y, z)) for y, z in prof]
    b = [bm.verts.new((hw, y, z)) for y, z in prof]
    caps = [bm.faces.new(a[::-1]), bm.faces.new(b)]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.triangulate(bm, faces=caps, quad_method='BEAUTY', ngon_method='EAR_CLIP')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = _obj(name, me, m)
    if bevel:
        bv = o.modifiers.new("bevel", 'BEVEL'); bv.width = bevel; bv.segments = 3
        bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(35)
    return o

def strut(name, p0, p1, size, m):
    """Box beam between two points (pillars, pantograph arms)."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    o = box(name, tuple((p0 + p1) / 2), (size[0], size[1], d.length), m, bevel=0.003)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o

def wire(name, pts, r, m):
    """Polyline cable with round section (catenary, concertina wire, lightning)."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    cu.bevel_depth = r; cu.bevel_resolution = 2; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (*q, 1.0)
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(m)
    return o

def sag(p0, p1, depth, n=16):
    return [tuple(Vector(p0).lerp(Vector(p1), t) - Vector((0, 0, depth * 4 * t * (1 - t)))) for t in [i / n for i in range(n + 1)]]

def grass(name, sample, n, hmin, hmax, m, seed, width=0.012):
    """Wild grass and weeds as one mesh: n curved, tapered blades; sample(r) gives a root point or None."""
    r = random.Random(seed); verts, faces = [], []
    for _ in range(n):
        root = sample(r)
        if root is None:
            continue
        x0, y0, z0 = root
        h = r.uniform(hmin, hmax); yaw = r.uniform(0, 2 * math.pi); lean = r.uniform(0.15, 0.7)
        w = width * r.uniform(0.7, 1.4)
        dx, dy = math.cos(yaw), math.sin(yaw); px, py = -dy, dx
        b0 = len(verts)
        for k in range(4):
            t = k / 3; off = lean * h * t * t * 0.55
            cx, cy, cz = x0 + dx * off, y0 + dy * off, z0 + h * t * (1 - 0.18 * lean * t)
            ww = w * (1 - 0.85 * t) / 2
            verts += [(cx - px * ww, cy - py * ww, cz), (cx + px * ww, cy + py * ww, cz)]
        for k in range(3):
            a = b0 + 2 * k; faces.append((a, a + 1, a + 3, a + 2))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return _obj(name, me, m)

def rocks(name, pts, m, seed):
    """Broken concrete: jittered icospheres, flattened and resting on the ground. pts: (x, y, size)."""
    r = random.Random(seed); bm = bmesh.new()
    for x, y, s in pts:
        geo = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=s)
        sq = r.uniform(0.45, 0.8)
        for v in geo["verts"]:
            v.co.x *= r.uniform(0.75, 1.25); v.co.y *= r.uniform(0.75, 1.25); v.co.z *= sq * r.uniform(0.8, 1.2)
            v.co += Vector((x, y, s * sq * 0.82))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return _obj(name, me, m)

def shards(name, region, n, m, seed, size=(0.02, 0.09)):
    """Broken glass lying on the ground: thin random triangles, slightly tilted on each other."""
    r = random.Random(seed); verts, faces = [], []
    (x0, x1), (y0, y1) = region
    for _ in range(n):
        cx = x0 + (x1 - x0) * r.random() ** 1.6; cy = r.uniform(y0, y1); s = r.uniform(*size)
        a0 = r.uniform(0, 2 * math.pi); b = len(verts)
        for k in range(3):
            a = a0 + k * 2.1 + r.uniform(-0.4, 0.4); rr = s * r.uniform(0.5, 1.0)
            verts.append((cx + rr * math.cos(a), cy + rr * math.sin(a), 0.004 + r.uniform(0, 0.012)))
        faces.append((b, b + 1, b + 2))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    return _obj(name, me, m)


# ---------------------------------------------------------------- materials
paving = rain_wet(tiles("paving", (0.30, 0.29, 0.27), (0.25, 0.245, 0.23), (0.07, 0.08, 0.05), size=0.8, rough=0.75,
                        scale_noise=90, bump=0.3, mortar=0.008), cover=0.5, seed=1.0)
sidewalk_m = rain_wet(tiles("sidewalk", (0.36, 0.35, 0.34), (0.31, 0.30, 0.29), (0.07, 0.08, 0.05), size=0.3, rough=0.85,
                            scale_noise=120, bump=0.35, mortar=0.02), cover=0.45, seed=2.0)
asphalt = rain_wet(noisy("asphalt", (0.075, 0.075, 0.08), (0.12, 0.115, 0.11), rough=0.8, scale=60, bump=0.4, rough2=0.95),
                   cover=0.55, seed=3.0)
concrete = noisy("concrete", (0.46, 0.45, 0.43), (0.33, 0.32, 0.30), rough=0.85, scale=15, bump=0.15)
gutted = noisy("gutted", (0.05, 0.05, 0.048), (0.10, 0.095, 0.09), rough=0.9, scale=3, bump=0.3)
curb_m = rain_wet(noisy("curb", (0.55, 0.54, 0.52), (0.42, 0.41, 0.39), rough=0.7, scale=40, bump=0.2), cover=0.2, seed=4.0)
grass_m = noisy("grass", (0.07, 0.10, 0.04), (0.13, 0.15, 0.06), rough=1.0, scale=25, bump=0.6)
mud = rain_wet(noisy("mud", (0.07, 0.06, 0.045), (0.11, 0.095, 0.07), rough=0.9, scale=12, bump=0.5), cover=0.7, seed=5.0)
steel = mat("rail_steel", (0.5, 0.5, 0.51), 0.3, 1.0)
rust = noisy("rail_rust", (0.25, 0.13, 0.07), (0.13, 0.08, 0.05), rough=0.9, scale=40, bump=0.3)
anth = mat("anthracite", (0.045, 0.047, 0.05), 0.45, 0.6)
paint = mat("lane_paint", (0.55, 0.55, 0.52), 0.7)
bench_wood = wood("bench_wood", (0.30, 0.20, 0.12), (0.20, 0.13, 0.08))
bark = noisy("bark", (0.08, 0.07, 0.06), (0.04, 0.037, 0.033), rough=0.95, scale=30, bump=0.8)
leaf_green = leaf_mat("leaf", (0.07, 0.12, 0.03), (0.22, 0.24, 0.06))
leaf_autumn = leaf_mat("leaf_autumn", (0.30, 0.22, 0.05), (0.42, 0.24, 0.06))
leaf_shrub = leaf_mat("shrub", (0.05, 0.09, 0.03), (0.11, 0.15, 0.05))
ivy_m = leaf_mat("ivy", (0.03, 0.06, 0.02), (0.08, 0.12, 0.035), translucency=0.15)
weed_m = leaf_mat("weed", (0.10, 0.13, 0.04), (0.24, 0.24, 0.09), translucency=0.25)
soil = noisy("soil", (0.04, 0.032, 0.025), (0.02, 0.018, 0.015), rough=1.0, scale=80, bump=0.6)
robot_shell = noisy("robot_shell", (0.80, 0.81, 0.82), (0.66, 0.66, 0.65), rough=0.3, scale=60, bump=0.02, rough2=0.5)
robot_dark = mat("robot_dark", (0.03, 0.03, 0.035), 0.35)
robot_face = mat("robot_face", (0.005, 0.005, 0.008), 0.05, spec=0.7)
led = mat("robot_led", (0, 0, 0), 0.4, emit=(0.2, 0.55, 1.0), emit_str=14)
rubber = noisy("rubber", (0.02, 0.02, 0.02), (0.035, 0.035, 0.035), rough=0.85, scale=200, bump=0.1)
lobby_wall = noisy("lobby_wall", (0.30, 0.27, 0.23), (0.18, 0.16, 0.14), rough=0.7, scale=4)
facade_glass = mat("facade_glass", (0.03, 0.04, 0.045), 0.03, spec=1.0)
spandrel = grime(noisy("spandrel", (0.11, 0.115, 0.12), (0.07, 0.072, 0.075), rough=0.45, scale=8, bump=0.03, metal=0.7), 0.0, 9.0, 0.6)
plywood = wood("plywood", (0.22, 0.17, 0.11), (0.15, 0.11, 0.07), rough=0.7, scale=3.0)     # rain-soaked
spray_red = mat("spray_red", (0.42, 0.03, 0.02), 0.7)
spray_white = mat("spray_white", (0.62, 0.62, 0.6), 0.75)
glass_shard = mat("glass_shard", (0.6, 0.65, 0.65), 0.02, trans=0.6)
exit_green = mat("exit_green", (0.0, 0.3, 0.1), 0.3, emit=(0.05, 1.0, 0.35), emit_str=5.0)
tram_paint = grime(noisy("tram_paint", (0.55, 0.42, 0.07), (0.40, 0.31, 0.07), rough=0.5, scale=2.5, bump=0.04, rough2=0.75),
                   0.1, 1.3, 0.35, line=0.95)
tram_grey = grime(noisy("tram_grey", (0.16, 0.165, 0.17), (0.10, 0.10, 0.105), rough=0.55, scale=6, bump=0.03), 0.1, 1.2, 0.5)
tram_glass = mat("tram_glass", (0.015, 0.018, 0.02), 0.04, spec=0.7)
hole = mat("hole", (0.004, 0.004, 0.004), 1.0, spec=0.0)
screen_glass = cracked_glass("tram_windscreen")
car_glass = mat("car_glass", (0.012, 0.014, 0.016), 0.06, spec=0.6)
car_blue = grime(noisy("car_blue", (0.08, 0.12, 0.16), (0.12, 0.14, 0.15), rough=0.35, scale=4, bump=0.03, rough2=0.7), 0.1, 0.8, 0.5)
car_white = grime(noisy("car_white", (0.52, 0.52, 0.5), (0.38, 0.37, 0.34), rough=0.4, scale=4, bump=0.03, rough2=0.75), 0.1, 0.9, 0.5)
burnt = noisy("burnt", (0.025, 0.023, 0.021), (0.17, 0.08, 0.035), rough=0.9, scale=5, bump=0.35)
chrome = mat("rim", (0.45, 0.45, 0.46), 0.3, 1.0)
lens_clear = mat("lens_clear", (0.5, 0.52, 0.52), 0.08, trans=0.5)
lens_red = mat("lens_red", (0.35, 0.02, 0.02), 0.1)
jersey_m = grime(noisy("jersey", (0.50, 0.49, 0.46), (0.36, 0.35, 0.33), rough=0.85, scale=10, bump=0.25), 0.0, 0.5, 0.55)
stripe_red = mat("stripe_red", (0.40, 0.03, 0.02), 0.6)
sandbag_m = noisy("sandbag", (0.28, 0.25, 0.18), (0.20, 0.18, 0.13), rough=0.95, scale=30, bump=0.45)
razor = mat("razor_wire", (0.42, 0.42, 0.43), 0.35, 1.0)
sign_white = mat("sign_white", (0.72, 0.72, 0.7), 0.45)
beacon = mat("beacon", (0.3, 0.12, 0.0), 0.2, emit=(1.0, 0.45, 0.05), emit_str=40)
olive = noisy("olive", (0.11, 0.12, 0.07), (0.08, 0.085, 0.05), rough=0.7, scale=6, bump=0.05)
fire_window = mat("fire_window", (0, 0, 0), 1.0, emit=(1.0, 0.42, 0.10), emit_str=7.0)
bolt_m = mat("lightning", (0, 0, 0), 1.0, emit=(0.80, 0.84, 1.0), emit_str=260.0)
water_street = flood.water_mat("street_water", body=(0.04, 0.045, 0.035), foam_gain=0.0)


# ---------------------------------------------------------------- the headquarters (x < 0): gutted curtain wall
Y0, Y1 = -90.0, 25.0
FLOOR, FLOORS, GROUND = 4.0, 9, 6.0
BH = GROUND + (FLOORS - 1) * FLOOR
for f in range(FLOORS):
    box(f"spandrel_{f}", (-0.15, (Y0 + Y1) / 2, GROUND + f * FLOOR), (0.35, Y1 - Y0, 0.55), spandrel, bevel=0.01)
    box(f"slab_{f}", (-7.3, (Y0 + Y1) / 2, GROUND + f * FLOOR), (14.0, Y1 - Y0, 0.3), gutted, bevel=0)
box("roof_edge", (-0.15, (Y0 + Y1) / 2, BH + 0.3), (0.4, Y1 - Y0, 0.6), spandrel, bevel=0.01)
box("core_wall", (-14.5, (Y0 + Y1) / 2, (GROUND + BH) / 2), (0.4, Y1 - Y0, BH - GROUND), gutted, bevel=0)
box("mass_back", (-24.6, (Y0 + Y1) / 2, BH / 2), (19.8, Y1 - Y0, BH), concrete, bevel=0)
for k in range(int((Y1 - Y0) / 7.5)):
    for x in (-4.0, -10.5):
        cyl(f"column_{k}_{x}", (x, Y0 + 3.75 + k * 7.5, (GROUND + BH) / 2), 0.32, BH - GROUND, gutted, segs=16)
for i in range(int((Y1 - Y0) / 1.5) + 1):
    box(f"facade_fin_{i}", (-0.12, Y0 + i * 1.5, GROUND + (BH - GROUND) / 2), (0.24, 0.07, BH - GROUND), spandrel, bevel=0.005)
# panes: most intact, a share blown out (dark, gutted floors behind), some cracked; two floors burnt out
glass_v, glass_f, crack_v, crack_f = [], [], [], []
fire_floors = {1: (3.0, 13.5), 4: (12.0, 22.5)}
soot = soot_mat("soot")
for f in range(FLOORS - 1):
    z0, z1 = GROUND + f * FLOOR + 0.28, GROUND + (f + 1) * FLOOR - 0.28
    for i in range(int((Y1 - Y0) / 1.5)):
        y0, y1 = Y0 + i * 1.5 + 0.035, Y0 + (i + 1) * 1.5 - 0.035
        burnt_bay = f in fire_floors and fire_floors[f][0] <= y0 <= fire_floors[f][1]
        u = rnd.random()
        if burnt_bay or u < 0.17:
            continue                                                    # blown out
        tgt_v, tgt_f = (crack_v, crack_f) if u < 0.26 else (glass_v, glass_f)
        b = len(tgt_v)
        tgt_v += [(-0.3, y0, z0), (-0.3, y1, z0), (-0.3, y1, z1), (-0.3, y0, z1)]
        tgt_f.append((b, b + 1, b + 2, b + 3))
for nm, v, fc, m in (("facade_glass", glass_v, glass_f, facade_glass), ("facade_cracked", crack_v, crack_f, cracked_glass("facade_crack", (0.4, 0.7)))):
    me = bpy.data.meshes.new(nm); me.from_pydata(v, [], fc)
    me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li, uv in zip(poly.loop_indices, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            me.uv_layers[0].data[li].uv = uv
    _obj(nm, me, m)
for f, (ya, yb) in fire_floors.items():
    zf = GROUND + f * FLOOR
    plane(f"soot_{f}", (0.02, (ya + yb) / 2 + 0.75, zf + FLOOR + 1.8), ((yb - ya) + 3.0, 4.6), soot, rot=(math.pi / 2, 0, math.pi / 2))
    for k in range(3):
        y = ya + (k + 0.5) * (yb - ya) / 3
        point(f"floor_fire_{f}_{k}", (-6.5, y, zf + 0.9), 900, (1.0, 0.42, 0.12), radius=1.2)
        rocks(f"floor_debris_{f}_{k}", [(-3.0 + rnd.uniform(-2, 2), y + rnd.uniform(-2, 2), rnd.uniform(0.2, 0.45)) for _ in range(6)],
              gutted, 40 + k).location.z = zf + 0.15
# ground floor: shattered lobby glazing, plywood boards with spray paint, dead lobby behind
box("lobby_back", (-6.0, (Y0 + Y1) / 2, GROUND / 2), (0.3, Y1 - Y0, GROUND), lobby_wall, bevel=0)
lobby_floor = rain_wet(mat("lobby_floor", (0.38, 0.36, 0.33), 0.2), cover=0.8, seed=8.0)
plane("lobby_floor", (-3.0, (Y0 + Y1) / 2, 0.01), (6.0, Y1 - Y0), lobby_floor)
plane("lobby_ceiling", (-3.0, (Y0 + Y1) / 2, GROUND - 0.3), (6.0, Y1 - Y0), mat("lobby_ceiling", (0.32, 0.3, 0.27), 0.7), rot=(math.pi, 0, 0))
box("reception_desk", (-3.8, -8.0, 0.55), (1.0, 5.0, 1.1), bench_wood, bevel=0.03)
box("lobby_exit_sign", (-5.82, -4.0, 2.7), (0.06, 0.36, 0.16), exit_green, bevel=0.004)
point("lobby_exit_glow", (-5.6, -4.0, 2.7), 6, (0.2, 1.0, 0.4), radius=0.1)
lobby_glass = thin_glass("lobby_glass", tint=(0.8, 0.84, 0.84), blend=0.3)
lobby_crack = cracked_glass("lobby_crack", (0.3, 0.55))
for i in range(int((Y1 - Y0) / 2.5)):
    yc = Y0 + (i + 0.5) * 2.5; u = rnd.random()
    if -6.6 < yc < -1.4:
        continue                                                       # entrance doors, rebuilt below
    if u < 0.32 or i in (30, 40, 41):
        box(f"lobby_board_{i}", (-1.05, yc, 1.25), (0.02, 2.36, 2.44), plywood, bevel=0.002, rot=(0, 0, rnd.uniform(-0.01, 0.01)))
    elif u < 0.62:
        plane(f"lobby_pane_{i}", (-1.2, yc, GROUND / 2), (2.42, GROUND), lobby_crack, rot=(math.pi / 2, 0, math.pi / 2))
    elif u < 0.82:
        plane(f"lobby_pane_{i}", (-1.2, yc, GROUND / 2), (2.42, GROUND), lobby_glass, rot=(math.pi / 2, 0, math.pi / 2))
for i in range(int((Y1 - Y0) / 2.5) + 1):
    box(f"lobby_mullion_{i}", (-1.2, Y0 + i * 2.5, GROUND / 2), (0.12, 0.08, GROUND), anth, bevel=0.003)
text("graffiti_1", "NO POWER\nNO WATER", (-1.03, -13.75, 1.55), 0.34, spray_red, rot=(math.pi / 2, 0, math.pi / 2))
text("graffiti_2", "3RD FLOOR\nSEALED", (-1.03, 11.25, 1.45), 0.3, spray_white, rot=(math.pi / 2, 0, math.pi / 2))
for k, y in enumerate([-6.0, -4.0, -2.0]):
    box(f"entrance_door_frame_{k}", (-1.2, y, 1.25), (0.1, 1.9, 2.5), anth, bevel=0.003)
    if k != 1:
        plane(f"entrance_door_glass_{k}", (-1.2, y, 1.25), (1.7, 2.3), lobby_crack, rot=(math.pi / 2, 0, math.pi / 2))
# entrance canopy: soffit panels torn off, one lying on the plaza, creepers hanging from the edge
box("canopy", (2.0, -4.0, GROUND - 0.2), (6.6, 16.0, 0.35), spandrel, bevel=0.02)
for y in (-11.5, 3.5):
    cyl(f"canopy_column_{y}", (4.9, y, GROUND / 2 - 0.2), 0.15, GROUND - 0.4, anth, segs=24)
for k, (y, ang) in enumerate([(-7.5, 0.7), (-1.0, 0.45)]):
    box(f"soffit_hanging_{k}", (3.6, y + 0.55 * math.sin(ang), GROUND - 0.38 - 0.55 * math.cos(ang)), (1.2, 0.02, 1.1),
        spandrel, bevel=0.003, rot=(ang, 0, 0))
box("soffit_fallen", (6.4, 1.2, 0.03), (1.2, 2.2, 0.03), spandrel, bevel=0.003, rot=(0.02, -0.04, 0.3))
for k in range(5):
    y = -11 + k * 3.6 + rnd.uniform(-0.5, 0.5); L = rnd.uniform(0.8, 2.2)
    foliage(box(f"creeper_{k}", (5.3, y, GROUND - 0.37 - L / 2), (0.12, 0.5, L), None, bevel=0),
            leaf_obj(f"creeper_leaf_{k}", ivy_m, 0.09), int(900 * L), 500 + k, 0.45)
# ivy climbing the facade
for k, (ya, yb, top) in enumerate([(-15.0, -9.0, 12.0), (6.5, 14.5, 17.0), (18.5, 24.5, 9.0)]):
    for s in range(6):
        y = ya + (yb - ya) * (s + 0.5) / 6; h = top * rnd.uniform(0.45, 1.0)
        foliage(box(f"ivy_{k}_{s}", (0.1, y, h / 2), (0.22, (yb - ya) / 6 * 1.15, h), None, bevel=0),
                leaf_obj(f"ivy_leaf_{k}_{s}", ivy_m, 0.11), int(820 * h * (yb - ya) / 6), 600 + 10 * k + s, 0.45)


# ---------------------------------------------------------------- plaza, flooded boulevard, tram bed, park
plane("plaza", (7.0, -30, 0), (14.0, 120), paving)
box("curb_1", (14.05, -30, 0.06), (0.25, 120, 0.15), curb_m, bevel=0.01)
plane("sidewalk", (15.6, -30, 0.12), (3.0, 120), sidewalk_m)
box("curb_2", (17.15, -30, 0.06), (0.25, 120, 0.15), curb_m, bevel=0.01)
plane("road_a", (20.6, -30, 0.0), (7.0, 140), asphalt)
plane("tram_bed", (27.0, -30, 0.0), (6.0, 140), mud)
plane("road_b", (33.4, -30, 0.0), (7.0, 140), asphalt)
box("curb_3", (37.05, -30, 0.06), (0.25, 140, 0.15), curb_m, bevel=0.01)
plane("sidewalk_b", (38.6, -30, 0.12), (3.0, 140), sidewalk_m)
plane("park", (90, -30, 0.05), (100, 300), grass_m)
plane("far_ground", (0, 0, -0.02), (3000, 3000), grass_m)
for y in range(-95, 30, 6):
    box(f"lane_mark_a_{y}", (20.6, y, 0.004), (0.12, 3.0, 0.006), paint, bevel=0)
    box(f"lane_mark_b_{y}", (33.4, y, 0.004), (0.12, 3.0, 0.006), paint, bevel=0)
for k, xc in enumerate((25.6, 28.4)):
    for d in (-0.7175, 0.7175):
        box(f"rail_{k}_{d}", (xc + d, -30, 0.08), (0.07, 140, 0.12), rust, bevel=0.005)
        box(f"rail_top_{k}_{d}", (xc + d, -30, 0.142), (0.065, 140, 0.006), rust, bevel=0)
# flood water: fills the sunken tram bed and spreads over both carriageways in sheets, rails just breaking the surface
wn = water_street.node_tree; wp = wn.nodes["Principled BSDF"]
wpos = wn.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
wsep = wn.nodes.new("ShaderNodeSeparateXYZ"); wn.links.new(wpos, wsep.inputs[0])
dist = flood._math(wn, 'ABSOLUTE', flood._math(wn, 'SUBTRACT', wsep.outputs["X"], 27.0))
reach = flood._math(wn, 'ADD', flood._maprange(wn, dist, 3.0, 9.0, 1.0, 0.0),
                    flood._math(wn, 'MULTIPLY', flood._math(wn, 'SUBTRACT', flood._noise(wn, wpos, 0.12, 3.0, 0.5, (4, 1, 0)), 0.5), 1.6))
wmask = flood._maprange(wn, reach, 0.45, 0.48)
wn.links.new(rain_rings(wn, wpos, 6.0, 0.5), wp.inputs["Normal"])
wtr = wn.nodes.new("ShaderNodeBsdfTransparent"); wmx = wn.nodes.new("ShaderNodeMixShader")
wout = wn.nodes["Material Output"]; wsrc = wout.inputs["Surface"].links[0].from_socket
wn.links.new(wmask, wmx.inputs["Fac"]); wn.links.new(wtr.outputs["BSDF"], wmx.inputs[1]); wn.links.new(wsrc, wmx.inputs[2])
wn.links.new(wmx.outputs["Shader"], wout.inputs["Surface"])
plane("flood_water", (27.0, -25.0, 0.075), (22.0, 150.0), water_street)
# catenary on side poles; one pole knocked over by the tram, its contact wire snapped and trailing in the water
wire_m = mat("catenary_wire", (0.18, 0.13, 0.09), 0.45, 0.9)
poles = list(range(-80, 30, 25))
for y in poles:
    lean = (0, math.radians(11), 0) if y == -5 else (0, 0, 0)
    pole = cyl(f"catenary_pole_{y}", (24.1, y, 3.8), 0.12, 7.6, anth, segs=16, rot=lean)
    arm = box(f"catenary_arm_{y}", (26.2, y, 6.9), (4.4, 0.08, 0.08), anth, rot=lean)
    if y == -5:
        pole.location = (24.1 + 3.8 * math.sin(lean[1]), y, 3.8 * math.cos(lean[1]))
        arm.location = (24.1 + 6.9 * math.sin(lean[1]) + 2.1 * math.cos(lean[1]), y, 6.9 * math.cos(lean[1]) - 2.1 * math.sin(lean[1]))
for xc in (25.6, 28.4):
    for a, b in zip(poles, poles[1:]):
        if xc == 25.6 and a == -30:
            wire(f"contact_{xc}_{a}", sag((xc, a, 6.4), (xc + 0.3, -9.0, 2.0), 0.6) + [(xc + 0.6, -7.5, 0.08), (xc + 0.9, -4.0, 0.08)], 0.008, wire_m)
            continue
        wire(f"contact_{xc}_{a}", sag((xc, a, 6.4), (xc, b, 6.4), 0.18 if a != -5 else 0.9), 0.008, wire_m)
# tram stop: roof caved in, glass gone (crumbs on the ground)
box("shelter_roof", (27.0, 34.0, 2.45), (1.6, 6.0, 0.1), anth, bevel=0.01, rot=(0.09, 0.06, 0))
for y in (31.1, 36.9):
    box(f"shelter_post_{y}", (27.75, y, 1.25), (0.08, 0.08, 2.5), anth)
box("shelter_bench", (27.45, 34.0, 0.45), (0.4, 2.4, 0.06), bench_wood, bevel=0.01)
shards("shelter_crumbs", ((27.2, 28.6), (31.0, 37.0)), 600, glass_shard, 7, size=(0.008, 0.02))
# street lamps dark; one snapped and lying across the sidewalk
for y in range(-75, 30, 18):
    if y == -3:
        th = math.pi + 0.25; p0 = Vector((16.05, y - 0.03, 0.66)); p1 = p0 + Vector((math.cos(th) * 8.78, math.sin(th) * 8.78, -0.58))
        flood.rod("lamp_pole_fallen", tuple(p0), tuple(p1), 0.075, anth)
        box("lamp_head_fallen", tuple(p1 + Vector((-0.2, -0.3, 0.0))), (0.7, 0.28, 0.1), anth, bevel=0.02, rot=(0.0, -0.1, th))
        cyl("lamp_stump", (16.2, y, 0.42), 0.085, 0.6, anth, segs=16)
        continue
    cyl(f"lamp_pole_{y}", (16.2, y, 4.5), 0.08, 9.0, anth, segs=16, r2=0.06)
    box(f"lamp_arm_{y}", (16.9, y, 8.95), (1.6, 0.12, 0.1), anth, bevel=0.01)
    box(f"lamp_head_{y}", (17.6, y, 8.88), (0.7, 0.28, 0.1), anth, bevel=0.02)
for y in range(-40, 20, 3):
    if rnd.random() < 0.2:
        cyl(f"bollard_down_{y}", (13.4 + 0.42, y, 0.09), 0.09, 0.9, anth, segs=20, rot=(0, math.pi / 2, rnd.uniform(-0.4, 0.4)))
        continue
    cyl(f"bollard_{y}", (13.4, y, 0.45), 0.09, 0.9, anth, segs=20, bevel=0.01)
# benches: one upright, one tipped onto its back
box("bench_base_0", (10.5, -24.0, 0.22), (0.6, 2.4, 0.44), concrete, bevel=0.02)
for s in range(5):
    box(f"bench_slat_0_{s}", (10.26 + s * 0.12, -24.0, 0.465), (0.09, 2.4, 0.04), bench_wood, bevel=0.005)
tipped = group("bench_tipped", (10.5, 9.0, 0.3), (0, math.radians(90), 0.15))
child(box("bench_base_1", (0, 0, 0), (0.6, 2.4, 0.44), concrete, bevel=0.02), tipped)
for s in range(5):
    child(box(f"bench_slat_1_{s}", (-0.24 + s * 0.12, 0, 0.245), (0.09, 2.4, 0.04), bench_wood, bevel=0.005), tipped)
# overgrown planters
for k, (x, y) in enumerate([(9.5, -16.0), (9.5, 2.5), (6.0, 14.0)]):
    box(f"planter_{k}", (x, y, 0.3), (2.0, 4.0, 0.6), grime(noisy(f"planter_c_{k}", (0.42, 0.41, 0.39), (0.30, 0.29, 0.27),
        rough=0.85, scale=15, bump=0.15), 0.0, 0.6, 0.5), bevel=0.02)
    box(f"planter_soil_{k}", (x, y, 0.58), (1.9, 3.9, 0.04), soil, bevel=0)
    foliage(sphere(f"planter_shrub_{k}", (x, y, 0.75), 1.1, None, scale=(1.05, 2.1, 0.6), subdiv=3),
            leaf_obj(f"shrub_leaf_{k}", leaf_shrub, 0.09), 7000, 70 + k, 0.5)
    grass(f"planter_weeds_{k}", lambda r, x=x, y=y: (x + r.uniform(-0.9, 0.9), y + r.uniform(-1.9, 1.9), 0.6)
          if r.random() < 0.6 else None, 900, 0.15, 0.6, weed_m, 80 + k)
# weeds in the paving joints and along curbs and the facade foot
def joint(r):
    if r.random() < 0.55:                                   # along the 0.8 m paving grid
        if r.random() < 0.5:
            return (round(r.uniform(0.5, 13.5) / 0.8) * 0.8 + r.uniform(-0.01, 0.01), r.uniform(-75, 40), 0.0)
        return (r.uniform(0.5, 13.5), round(r.uniform(-75, 40) / 0.8) * 0.8 + r.uniform(-0.01, 0.01), 0.0)
    if r.random() < 0.5:
        return (r.uniform(0.0, 0.5), r.uniform(-80, 25), 0.0)        # facade foot
    xc, zc = r.choice(((13.88, 0.0), (14.22, 0.12), (17.0, 0.12), (17.32, 0.0)))
    return (xc + r.uniform(-0.03, 0.03), r.uniform(-80, 40), zc)
grass("plaza_weeds", joint, 26000, 0.06, 0.32, weed_m, 9, width=0.009)
def tram_bed_grass(r):
    x, y = r.uniform(24.2, 29.8), r.uniform(-90, 60)
    if 24.4 < x < 27.7 and 0.5 < y < 31.5 or 25.9 < x < 28.1 and 30.8 < y < 37.2:
        return None                                         # under the stranded tram
    if any(abs(x - (xc + d)) < 0.06 for xc in (25.6, 28.4) for d in (-0.7175, 0.7175)):
        return None
    return (x, y, 0.0)
grass("tram_bed_grass", tram_bed_grass, 60000, 0.25, 0.85, weed_m, 10, width=0.011)
# debris: broken concrete, glass under the blown-out lobby panes, paper, a soffit panel
def clear(x, y, s):
    keep = [(20.4, -7.0, 2.8), (21.2, 5.0, 2.8), (11.2, -19.6, 0.6), (18.4, 12.0, 1.4), (20.6, 12.0, 1.4), (4.9, -11.5, 0.5),
            (4.9, 3.5, 0.5), (6.4, 1.2, 1.4), (10.5, 9.0, 1.6)]
    return all(math.hypot(x - a, y - b) > c + s for a, b, c in keep) and not (9.5 - 1.3 < x < 9.5 + 1.3 and -18.5 < y < 5)
rubble = [(rnd.uniform(0.3, 3.5), rnd.uniform(-18, 22), rnd.uniform(0.05, 0.28)) for _ in range(90)]
rocks("rubble_facade", [p for p in rubble if clear(*p)], concrete, 3)
rubble = [(rnd.uniform(17.8, 23.6), rnd.uniform(-25, 10), rnd.uniform(0.04, 0.16)) for _ in range(40)]
rocks("rubble_road", [p for p in rubble if clear(*p)], concrete, 4)
shards("facade_glass_shards", ((0.0, 5.0), (-18.0, 22.0)), 2600, glass_shard, 5)
paper = mat("wet_paper", (0.32, 0.32, 0.30), 0.35, coat=0.6)
for k in range(24):
    px, py = rnd.uniform(1, 13), rnd.uniform(-22, 30)
    if not clear(px, py, 0.3):
        continue
    box(f"paper_{k}", (px, py, 0.003), (0.21, 0.297, 0.001), paper, bevel=0,
        rot=(rnd.uniform(-0.03, 0.03), rnd.uniform(-0.03, 0.03), rnd.uniform(0, 3.14)))
# trees: plaza row, boulevard row, park, distant tree line (unpruned, storm-torn)
for k, y in enumerate([-46.0, -8.0, 6.0, 20.0]):
    tree(f"plaza_tree_{k}", 12.2, y, 11, 4.0, leaf_green if k % 2 else leaf_autumn, bark, n_leaves=26000, seed=40 + k,
         leaf_size=0.2, crowns=11)
for k, y in enumerate(range(-90, 30, 9)):
    tree(f"boulevard_tree_{k}", 39.5 + random.uniform(-0.3, 0.3), y, random.uniform(13, 17), 5.5,
         leaf_green if k % 3 else leaf_autumn, bark, n_leaves=16000, seed=60 + k, leaf_size=0.3, crowns=10)
for k in range(50):
    tree(f"park_tree_{k}", random.uniform(43, 92), random.uniform(-30, 75), random.uniform(14, 20), random.uniform(4.5, 6.5),
         leaf_green if random.random() < 0.65 else leaf_autumn, bark, n_leaves=5500, seed=100 + k, leaf_size=0.52, crowns=8)
for k in range(28):
    tree(f"treeline_{k}", random.uniform(100, 150), random.uniform(-20, 140), random.uniform(18, 24), random.uniform(6, 8),
         leaf_green if random.random() < 0.6 else leaf_autumn, bark, n_leaves=3500, seed=200 + k, leaf_size=0.7, crowns=6)
# skyline at the end of the plaza: broken rooflines, floors burning
far_facade = noisy("far_facade", (0.20, 0.21, 0.22), (0.13, 0.135, 0.14), rough=0.6, scale=2, bump=0.05)
for k in range(10):
    tree(f"vista_tree_{k}", random.uniform(-10, 60), random.uniform(70, 95), random.uniform(14, 19), random.uniform(5, 7),
         leaf_green if random.random() < 0.7 else leaf_autumn, bark, n_leaves=2500, seed=300 + k, leaf_size=0.7, crowns=6)
for k, (x, w, h) in enumerate([(-30, 40, 22), (18, 26, 15), (52, 34, 19)]):
    yb = 135 + 6 * k
    box(f"far_building_{k}", (x, yb, h / 2), (w, 18, h), far_facade, bevel=0)
    for c in range(4):                                     # stepped, broken roofline
        cw = w / 4; ch = rnd.uniform(0.5, 4.0) * (c % 2)
        if ch:
            box(f"far_roof_{k}_{c}", (x - w / 2 + (c + 0.5) * cw, yb, h + ch / 2), (cw * rnd.uniform(0.5, 0.9), 18, ch), far_facade, bevel=0)
    for f in range(1, int(h / 3.5)):
        box(f"far_band_{k}_{f}", (x, yb - 9.02, f * 3.5), (w, 0.05, 1.3), facade_glass, bevel=0)
        for s in range(int(w / 3)):
            if rnd.random() < (0.12 if f > 1 else 0.05):
                box(f"far_fire_{k}_{f}_{s}", (x - w / 2 + (s + 0.5) * 3, yb - 9.04, f * 3.5), (2.6, 0.04, 1.2), fire_window, bevel=0)


# ---------------------------------------------------------------- the stranded tram (derailed, windows smashed)
def tram(x, y0, y1, yaw, roll):
    L = y1 - y0
    g = group("tram", (x, (y0 + y1) / 2, 0.03), (0, roll, yaw))
    n, gap = 3, 0.5
    Ls = (L - (n - 1) * gap) / n
    for s in range(n):
        yc = -L / 2 + Ls / 2 + s * (Ls + gap)
        child(box(f"tram_body_{s}", (0, yc, 1.86), (2.36, Ls, 2.92), tram_paint, bevel=0.14, segs=4), g)
        child(box(f"tram_skirt_{s}", (0, yc, 0.36), (2.28, Ls - 0.4, 0.32), tram_grey, bevel=0.03), g)
        child(box(f"tram_roof_unit_{s}", (0, yc, 3.48), (1.5, min(3.2, Ls * 0.4), 0.34), tram_grey, bevel=0.05), g)
        nw = int(Ls / 1.85)
        for side in (-1, 1):
            for w in range(nw):
                wy = yc - Ls / 2 + (w + 0.5) * Ls / nw
                if s == 1 and w == 1 or s == 2 and w == 2:
                    door = child(box(f"tram_door_{s}_{side}_{w}", (side * 1.186, wy, 1.42), (0.02, 1.3, 2.1), tram_glass, bevel=0.004), g)
                    if side < 0 and s == 1:
                        door.material_slots[0].material = hole     # door forced open
                    continue
                m = hole if rnd.random() < 0.3 else tram_glass
                child(box(f"tram_window_{s}_{side}_{w}", (side * 1.186, wy, 2.05), (0.02, Ls / nw - 0.26, 1.15), m, bevel=0.004), g)
        if s < n - 1:
            child(box(f"tram_bellows_{s}", (0, yc + Ls / 2 + gap / 2, 1.85), (2.2, gap + 0.1, 2.7), rubber, bevel=0.02), g)
    # cab: rounded nose, raked windscreen with an impact crater, dead headlights and destination display
    yn = -L / 2
    child(box("tram_nose", (0, yn - 0.35, 1.78), (2.3, 0.9, 2.76), tram_paint, bevel=0.4, segs=6), g)
    child(box("tram_windscreen", (0, yn - 0.815, 2.1), (1.45, 0.03, 1.1), screen_glass, bevel=0.005, rot=(math.radians(-10), 0, 0)), g)
    child(box("tram_display", (0, yn - 0.8, 2.75), (1.2, 0.03, 0.18), hole, bevel=0.004), g)
    for sx in (-0.55, 0.55):
        child(box(f"tram_headlight_{sx}", (sx, yn - 0.8, 0.98), (0.26, 0.03, 0.11), lens_clear, bevel=0.01), g)
    # pantograph, folded down
    pc = Vector((0, -L / 2 + Ls * 1.5 + gap, 3.69))
    child(box("panto_base", tuple(pc), (1.0, 1.2, 0.08), tram_grey, bevel=0.01), g)
    for sx in (-0.35, 0.35):
        child(strut(f"panto_lower_{sx}", pc + Vector((sx, -0.5, 0.04)), pc + Vector((sx * 0.4, 0.55, 0.32)), (0.04, 0.04), steel), g)
        child(strut(f"panto_upper_{sx}", pc + Vector((sx * 0.4, 0.55, 0.32)), pc + Vector((sx, -0.2, 0.52)), (0.03, 0.03), steel), g)
    child(box("panto_head", tuple(pc + Vector((0, -0.2, 0.54))), (1.6, 0.06, 0.04), steel, bevel=0.005), g)
    return g
tram(26.0, 2.0, 30.0, math.radians(1.4), math.radians(1.5))


# ---------------------------------------------------------------- abandoned cars; one still burning
BODY = [(-2.2, 0.3), (-2.27, 0.6), (-2.18, 0.92), (-1.12, 0.97), (1.12, 0.92), (2.12, 0.8), (2.26, 0.56), (2.2, 0.3)]
def arch(cy, r=0.39, cz=0.3, n=9):
    return [(cy + r * math.cos(math.pi * i / n), cz + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
BODY += arch(1.36) + arch(-1.36)
GLASS = [(-1.12, 0.95), (1.12, 0.9), (0.47, 1.4), (-0.62, 1.42)]
def car(name, x, y, yaw, paint_m, burning=False, tilt=(0.0, 0.0), broken=0.0):
    drop = -0.13 if burning else 0.0
    g = group(name, (x, y, drop), (tilt[0], tilt[1], yaw))
    child(extrude_profile(name + "_body", BODY, 1.8, burnt if burning else paint_m, 0.05), g)
    gl = burnt if burning else (hole if rnd.random() < broken else car_glass)
    if not burning:
        child(extrude_profile(name + "_glass", GLASS, 1.54, gl, 0.03), g)
    pm = burnt if burning else paint_m
    child(box(name + "_roof", (0, -0.08, 1.425), (1.52, 1.12, 0.05), pm, bevel=0.02), g)
    for sx in (-0.775, 0.775):
        child(strut(name + f"_a_{sx}", (sx, 1.12, 0.91), (sx, 0.47, 1.41), (0.04, 0.07), pm), g)
        child(strut(name + f"_c_{sx}", (sx, -1.12, 0.96), (sx, -0.62, 1.43), (0.04, 0.12), pm), g)
        child(box(name + f"_b_{sx}", (sx, -0.08, 1.18), (0.04, 0.09, 0.48), pm, bevel=0.005), g)
        child(box(name + f"_mirror_{sx}", (sx * 1.2, 0.95, 1.0), (0.18, 0.08, 0.1), pm, bevel=0.015), g)
    for wy in (-1.36, 1.36):
        for sx in (-0.8, 0.8):
            if not burning:
                child(cyl(name + f"_tyre_{wy}_{sx}", (sx, wy, 0.3), 0.3, 0.2, rubber, segs=32, rot=(0, math.pi / 2, 0)), g)
            child(cyl(name + f"_rim_{wy}_{sx}", (sx * 1.006, wy, 0.3 if not burning else 0.32), 0.19, 0.2, burnt if burning else chrome,
                      segs=24, rot=(0, math.pi / 2, 0)), g)
    for sx in (-0.62, 0.62):
        child(box(name + f"_head_{sx}", (sx, 2.2, 0.68), (0.34, 0.06, 0.12), burnt if burning else lens_clear, bevel=0.01), g)
        child(box(name + f"_tail_{sx}", (sx * 1.05, -2.24, 0.8), (0.3, 0.05, 0.12), burnt if burning else lens_red, bevel=0.01), g)
    return g
car("car_burning", 20.4, -7.0, math.radians(8), car_blue, burning=True)
car("car_blue", 21.2, 5.0, math.radians(-14), car_blue, tilt=(0.0, math.radians(-2.5)), broken=1.0)
car("car_white", 11.0, 29.0, math.radians(38), car_white, tilt=(math.radians(-2), 0.0), broken=0.0)
# fire in the cabin, smoke leaning downwind towards the park, firelight
fire_c = (20.4, -7.0, 0.55)
box("fire_domain", (fire_c[0], fire_c[1], fire_c[2] + 1.4), (2.6, 4.6, 2.8),
    volume_mat("fire", "fire", fire_c, 2.8, 1.05, density=1.0, seed=2.0), bevel=0)
box("smoke_domain", (fire_c[0] + 11.0, fire_c[1] + 4.0, 9.0), (30.0, 26.0, 15.0),
    volume_mat("smoke", "smoke", (fire_c[0], fire_c[1], 1.6), 14.0, 1.4, lean=(0.075, 0.025), density=0.9, seed=5.0), bevel=0)
for k, (dx, dy, dz) in enumerate([(0, -0.6, 1.2), (0.2, 0.7, 1.4), (-0.2, 0.0, 2.2)]):
    point(f"fire_light_{k}", (fire_c[0] + dx, fire_c[1] + dy, dz), 1400, (1.0, 0.43, 0.12), radius=0.45)
box("far_smoke_domain", (110.0, 250.0, 55.0), (170.0, 130.0, 110.0),
    volume_mat("far_smoke", "smoke", (50.0, 215.0, 0.0), 110.0, 12.0, lean=(0.009, 0.0035), density=0.16, seed=9.0), bevel=0)


# ---------------------------------------------------------------- abandoned checkpoint across the near carriageway
JERSEY = [(-0.3, 0.0), (0.3, 0.0), (0.3, 0.08), (0.2, 0.25), (0.08, 0.81), (-0.08, 0.81), (-0.2, 0.25), (-0.3, 0.08)]
for k, (x, rot, shift, z) in enumerate([(15.4, 0.0, 0.0, 0.12), (18.4, 0.03, 0.0, 0.0), (20.6, -0.02, 0.08, 0.0), (23.0, 0.5, 1.0, 0.0)]):
    j = extrude_profile(f"jersey_{k}", JERSEY, 2.0, jersey_m, 0.02)
    j.location = (x, 12.0 + shift, z); j.rotation_euler = (0, 0, rot)
    for b in (-0.6, 0.6):
        box(f"jersey_stripe_{k}_{b}", (x + b * math.cos(rot) + 0.147 * math.sin(rot), 12.0 + shift + b * math.sin(rot) - 0.147 * math.cos(rot),
            0.55 + z), (0.32, 0.008, 0.12), stripe_red, bevel=0, rot=(math.radians(-12), 0, rot))
for row in range(3):                                       # sandbag wall on the sidewalk
    for k in range(4 - row):
        box(f"sandbag_{row}_{k}", (14.6 + (k + row * 0.5) * 0.58, 13.4, 0.12 + 0.11 + row * 0.2), (0.55, 0.34, 0.2), sandbag_m,
            bevel=0.07, segs=4, rot=(0, rnd.uniform(-0.05, 0.05), rnd.uniform(-0.08, 0.08)))
coil = []                                                  # concertina wire in front of the barriers
for i in range(900):
    t = i / 900; a = t * 2 * math.pi * 55
    cx = 14.8 + t * 7.0; zb = 0.12 if 14.2 < cx < 17.0 else 0.0
    coil.append((cx, 10.6 + 0.42 * math.cos(a) + 0.05 * math.sin(t * 40), zb + 0.44 + 0.42 * math.sin(a)))
wire("concertina", coil, 0.004, razor)
box("sign_post_l", (15.4, 11.35, 1.06), (0.05, 0.05, 1.88), anth, bevel=0.003)
box("sign_post_r", (16.6, 11.35, 1.06), (0.05, 0.05, 1.88), anth, bevel=0.003)
box("sign_panel", (16.0, 11.31, 1.6), (1.3, 0.02, 0.8), sign_white, bevel=0.004)
box("sign_band", (16.0, 11.297, 1.89), (1.3, 0.006, 0.17), stripe_red, bevel=0)
text("sign_text_1", "EVACUATION ZONE", (16.0, 11.293, 1.62), 0.1, anth, rot=(math.pi / 2, 0, 0))
text("sign_text_2", "NO ENTRY BEYOND THIS POINT", (16.0, 11.293, 1.45), 0.062, anth, rot=(math.pi / 2, 0, 0))
cyl("beacon", (18.4, 12.0, 0.87), 0.07, 0.12, beacon, segs=24)
point("beacon_light", (18.4, 11.75, 0.95), 25, (1.0, 0.5, 0.08), radius=0.06)
truck = group("army_truck", (20.2, 25.0, 0.0), (0, 0, math.radians(172)))    # left behind beyond the barriers
child(box("truck_chassis", (0, 0.1, 0.85), (0.9, 7.8, 0.25), anth, bevel=0.01), truck)
child(box("truck_cab", (0, 3.0, 2.15), (2.45, 1.9, 2.0), olive, bevel=0.06), truck)
child(box("truck_screen", (0, 3.96, 2.65), (2.1, 0.03, 0.8), car_glass, bevel=0.004), truck)
child(box("truck_bumper", (0, 4.05, 1.05), (2.4, 0.2, 0.3), anth, bevel=0.02), truck)
child(box("truck_bed", (0, -1.4, 1.35), (2.5, 6.6, 0.3), olive, bevel=0.03), truck)
child(box("truck_tarp", (0, -1.4, 2.6), (2.5, 6.6, 2.2), noisy("tarp", (0.14, 0.15, 0.09), (0.09, 0.095, 0.06), rough=0.95,
      scale=8, bump=0.3), bevel=0.15, segs=4), truck)
for wy in (3.0, -0.6, -2.4):
    for sx in (-1.05, 1.05):
        child(cyl(f"truck_tyre_{wy}_{sx}", (sx, wy, 0.55), 0.55, 0.42, rubber, segs=32, rot=(0, math.pi / 2, 0)), truck)


# ---------------------------------------------------------------- the robot steps out first
def robot(x, y, yaw):
    cyl("robot_base", (x, y, 0.1), 0.19, 0.16, robot_shell, segs=48, bevel=0.02)
    cyl("robot_bumper", (x, y, 0.05), 0.195, 0.06, rubber, segs=48)
    cyl("robot_led_ring", (x, y, 0.185), 0.192, 0.012, led, segs=48)
    cyl("robot_body", (x, y, 0.36), 0.15, 0.34, robot_shell, segs=48, r2=0.12, bevel=0.01)
    cyl("robot_neck", (x, y, 0.56), 0.04, 0.08, robot_dark, segs=24)
    box("robot_head", (x, y, 0.66), (0.27, 0.2, 0.17), robot_shell, bevel=0.05, segs=5, rot=(0, 0, yaw))
    box("robot_face", (x - 0.095 * math.sin(yaw), y + 0.095 * math.cos(yaw), 0.66), (0.2, 0.02, 0.11), robot_face,
        bevel=0.012, segs=3, rot=(0, 0, yaw))
    box("robot_tray", (x, y, 0.48), (0.2, 0.16, 0.012), robot_dark, bevel=0.004, rot=(0, 0, yaw))
robot(11.2, -19.6, math.radians(-62))


# ---------------------------------------------------------------- the storm: sky, lightning, rain, haze
BOLT_BASE = Vector((240.0, 470.0, 0.0))
def storm_sky():
    w = bpy.data.worlds.new("World"); w.use_nodes = True; bpy.context.scene.world = w
    nt = w.node_tree; bg = nt.nodes["Background"]
    d = nt.nodes.new("ShaderNodeTexCoord").outputs["Generated"]
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(d, sep.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB"); cr = ramp.color_ramp
    cr.elements[0].position = 0.0; cr.elements[0].color = (0.05, 0.048, 0.044, 1)
    cr.elements[1].position = 0.6; cr.elements[1].color = (0.010, 0.011, 0.013, 1)
    e = cr.elements.new(0.08); e.color = (0.032, 0.033, 0.034, 1)
    nt.links.new(flood._maprange(nt, sep.outputs["Z"], -0.05, 1.0), ramp.inputs["Fac"])
    clouds = flood._noise(nt, d, 2.6, 10.0, 0.62)
    cl = flood._maprange(nt, clouds, 0.3, 0.75, 0.45, 1.6)
    col = nt.nodes.new("ShaderNodeMix"); col.data_type = 'RGBA'; col.blend_type = 'MULTIPLY'
    col.inputs["Factor"].default_value = 1.0
    nt.links.new(ramp.outputs["Color"], col.inputs["A"])
    gray = nt.nodes.new("ShaderNodeCombineXYZ")
    for k in ("X", "Y", "Z"):
        nt.links.new(cl, gray.inputs[k])
    nt.links.new(gray.outputs[0], col.inputs["B"])
    def lobe(direction, lo, hi, colour, gain, horizon=False):
        dot = nt.nodes.new("ShaderNodeVectorMath"); dot.operation = 'DOT_PRODUCT'
        nt.links.new(d, dot.inputs[0]); dot.inputs[1].default_value = tuple(Vector(direction).normalized())
        a = flood._maprange(nt, dot.outputs["Value"], lo, hi)
        a = flood._math(nt, 'MULTIPLY', flood._math(nt, 'MULTIPLY', a, a), cl)
        if horizon:
            a = flood._math(nt, 'MULTIPLY', a, flood._maprange(nt, sep.outputs["Z"], 0.25, 0.0))
        add = nt.nodes.new("ShaderNodeMix"); add.data_type = 'RGBA'; add.blend_type = 'ADD'
        nt.links.new(flood._math(nt, 'MULTIPLY', a, gain), add.inputs["Factor"])
        add.inputs["B"].default_value = (*colour, 1)
        return add
    glow = lobe((BOLT_BASE - CAM_LOC) + Vector((0, 0, 260)), 0.82, 1.0, (0.52, 0.56, 0.8), 0.55)
    fire = lobe(Vector((-25.0, 140.0, 6.0)), 0.75, 1.0, (0.85, 0.32, 0.07), 0.22, horizon=True)
    nt.links.new(col.outputs["Result"], glow.inputs["A"])
    nt.links.new(glow.outputs["Result"], fire.inputs["A"])
    nt.links.new(fire.outputs["Result"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.4
storm_sky()
# lightning: a branched channel from the cloud base down behind the park
r = random.Random(23)
def channel(p, steps, radius, depth=0, drift=0.0):
    """Tortuous leader: short jagged steps with a slow drift, thinner side branches that die out."""
    pts = [tuple(p)]
    for _ in range(steps):
        p = p + Vector((drift + r.gauss(0, 3.2), r.gauss(0, 2.0), -r.uniform(3.0, 7.5)))
        pts.append(tuple(p))
        if depth < 2 and r.random() < 0.07:
            channel(p.copy(), r.randint(8, 22), radius * 0.45, depth + 1, r.choice((-2.2, 2.2)))
        if p.z < 0:
            break
    wire(f"lightning_{len(bpy.data.objects)}", pts, radius, bolt_m)
channel(BOLT_BASE + Vector((0, 0, 330.0)), 120, 0.45)
bolt_dir = (CAM_LOC - (BOLT_BASE + Vector((0, 0, 120))))
sun("lightning_flash", tuple(bolt_dir), energy=0.5, angle=4.0, color=(0.78, 0.83, 1.0))
sun("sky_fill", (0.2, -0.3, -1.0), energy=0.06, angle=60.0, color=(0.7, 0.75, 0.85))
# rain: short streaks frozen by a fast shutter, dense near the lens
drops = []
fwd = (CAM_AIM - CAM_LOC).normalized(); right = fwd.cross(Vector((0, 0, 1))).normalized(); up = right.cross(fwd)
for _ in range(7000):
    dd = 2.2 + 28.0 * r.random() ** 1.5
    p = CAM_LOC + fwd * dd + right * dd * r.uniform(-0.95, 0.95) + up * dd * r.uniform(-0.6, 0.6)
    if p.z < 0.05:
        continue
    drops.append((p, r.uniform(0.04, 0.07), r.uniform(0.0007, 0.0011)))
bm = bmesh.new()
tilt = Vector((0.08, 0.05, 1.0)).normalized()
for p, ln, rad in drops:
    ax = Vector((tilt.z, 0, -tilt.x)).normalized(); ay = tilt.cross(ax)
    ring = [bm.verts.new(p + (ax * math.cos(a) + ay * math.sin(a)) * rad) for a in (0, 2.1, 4.2)]
    top = bm.verts.new(p + tilt * ln / 2); bot = bm.verts.new(p - tilt * ln / 2)
    for i in range(3):
        bm.faces.new((ring[i], ring[(i + 1) % 3], top)); bm.faces.new((ring[(i + 1) % 3], ring[i], bot))
me = bpy.data.meshes.new("rain"); bm.to_mesh(me); bm.free()
_obj("rain", me, flood.droplet_mat())
# haze: thin homogeneous fog that turns fire and lightning into shafts and swallows the far skyline
haze = bpy.data.materials.new("haze"); haze.use_nodes = True
hn = haze.node_tree; hn.nodes.remove(hn.nodes["Principled BSDF"])
hv = hn.nodes.new("ShaderNodeVolumePrincipled")
hv.inputs["Density"].default_value = 0.0024; hv.inputs["Color"].default_value = (0.62, 0.64, 0.66, 1)
hv.inputs["Anisotropy"].default_value = 0.2
hn.links.new(hv.outputs["Volume"], hn.nodes["Material Output"].inputs["Volume"])
box("haze_domain", (50.0, 90.0, 17.0), (320.0, 360.0, 36.0), haze, bevel=0)      # low-lying: the sky above stays dark

s = bpy.context.scene
for k, v in (("volume_step_rate", 2.0), ("volume_max_steps", 256), ("volume_bounces", 0)):
    if hasattr(s.cycles, k):
        setattr(s.cycles, k, v)
cam = camera("camD", tuple(CAM_LOC), tuple(CAM_AIM), lens=20)
render_setup(W, H, SPP, exposure=0.7, look='AgX - Medium High Contrast', clamp=10.0)
render(OUT, cam)

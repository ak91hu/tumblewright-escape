"""Prologue + flood: the flooded stairwell behind the office's entrance door, water, foam, spray and wet floors.
Imported by scene_office.py; nothing here renders on its own.
States: "float" (P1, door shut, player treading water), "door" (P2, at the push bar), "burst" (P3, door forced open,
the stairwell pours into the office), "after" (game view A: door open, stairwell drained, wet patches in the office).
"""
import math, random
import bpy
from mathutils import Vector
from common import *
from common import _obj

WATER_Z = 0.9          # stairwell water level above the office floor before the door opens


# ---------------------------------------------------------------- shader helpers
def _node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n

def _math(nt, op, a=None, b=None, clamp=False):
    n = nt.nodes.new("ShaderNodeMath"); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]

def _maprange(nt, value, f0, f1, t0=0.0, t1=1.0):
    n = nt.nodes.new("ShaderNodeMapRange"); n.clamp = True
    n.inputs["From Min"].default_value = f0; n.inputs["From Max"].default_value = f1
    n.inputs["To Min"].default_value = t0; n.inputs["To Max"].default_value = t1
    nt.links.new(value, n.inputs["Value"])
    return n.outputs["Result"]

def _noise(nt, vec, scale, detail=4.0, rough=0.55, offset=(0, 0, 0)):
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Location"].default_value = offset
    nt.links.new(vec, mp.inputs["Vector"])
    nz = _node(nt, "ShaderNodeTexNoise", Scale=scale, Detail=detail, Roughness=rough)
    nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    return nz.outputs["Fac"]

def _darken_base(m, mask, darken):
    """Multiply whatever drives Base Color by `darken` where mask = 1."""
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    links = [l for l in nt.links if l.to_socket == p.inputs["Base Color"]]
    src = links[0].from_socket if links else None
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    if src is not None:
        nt.links.new(src, mix.inputs["A"])
    else:
        mix.inputs["A"].default_value = p.inputs["Base Color"].default_value[:]
    mix.inputs["B"].default_value = (darken, darken, darken, 1)
    nt.links.new(mask, mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])

def wet_floor(m, center, radii, seed=0.0, darken=0.45):
    """Patches of soaked carpet with standing water films (clear coat) that thin out away from `center`.
    The coat keeps its own flat normal, so the films mirror the room while the fibres below stay matte."""
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    pos = nt.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    sub = nt.nodes.new("ShaderNodeVectorMath"); sub.operation = 'SUBTRACT'
    nt.links.new(pos, sub.inputs[0]); sub.inputs[1].default_value = (center[0], center[1], 0)
    sc = nt.nodes.new("ShaderNodeVectorMath"); sc.operation = 'MULTIPLY'
    nt.links.new(sub.outputs[0], sc.inputs[0]); sc.inputs[1].default_value = (1 / radii[0], 1 / radii[1], 0)
    ln = nt.nodes.new("ShaderNodeVectorMath"); ln.operation = 'LENGTH'
    nt.links.new(sc.outputs[0], ln.inputs[0])
    fall = _maprange(nt, ln.outputs["Value"], 0.0, 1.0, 1.0, 0.0)
    big = _noise(nt, pos, 0.45, 3.0, 0.5, (seed, seed * 0.7, 0))
    fine = _noise(nt, pos, 3.0, 2.0, 0.5, (seed * 1.3, 2.0, 0))
    v = _math(nt, 'ADD', _math(nt, 'MULTIPLY', big, 0.85), _math(nt, 'MULTIPLY', fall, 0.62))
    v = _math(nt, 'ADD', v, _math(nt, 'MULTIPLY', fine, 0.06))
    soaked = _maprange(nt, v, 0.60, 0.64)         # dark, wet fibres
    ponding = _maprange(nt, v, 0.69, 0.72)        # standing water on top
    _darken_base(m, soaked, darken)
    nt.links.new(ponding, p.inputs["Coat Weight"])
    p.inputs["Coat Roughness"].default_value = 0.02
    p.inputs["Coat IOR"].default_value = 1.33
    r = _math(nt, 'SUBTRACT', p.inputs["Roughness"].default_value, _math(nt, 'MULTIPLY', soaked, 0.22))
    nt.links.new(r, p.inputs["Roughness"])

def wet_band(m, z_top, height=0.14, darken=0.55, ripple=0.05):
    """Soaked surfaces below z_top with an irregular tide mark: walls, door, signs."""
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    pos = nt.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(pos, sep.inputs[0])
    edge = _math(nt, 'ADD', z_top, _math(nt, 'MULTIPLY', _noise(nt, pos, 2.5, 3.0), ripple * 2))
    d = _math(nt, 'SUBTRACT', edge, sep.outputs["Z"])           # > 0 below the tide mark
    wet = _maprange(nt, d, -0.01, height)
    _darken_base(m, wet, darken)
    p.inputs["Coat Roughness"].default_value = 0.08
    nt.links.new(_math(nt, 'MULTIPLY', wet, 0.6), p.inputs["Coat Weight"])

def water_mat(name, body=(0.05, 0.055, 0.04), foam_gain=1.0, foam_col=(0.8, 0.83, 0.8)):
    """Murky floodwater: silt makes it opaque within a hand's depth, so it is shaded as a dark olive dielectric
    (mirror-like reflections on top, body colour below) instead of clear glass; vertex attribute 'foam' adds whitewater."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]; out = nt.nodes["Material Output"]
    p.inputs["Base Color"].default_value = (*body, 1)
    p.inputs["Roughness"].default_value = 0.015
    p.inputs["IOR"].default_value = 1.333
    p.inputs["Specular IOR Level"].default_value = 0.5
    foam = nt.nodes.new("ShaderNodeBsdfPrincipled")
    foam.inputs["Base Color"].default_value = (*foam_col, 1)
    foam.inputs["Roughness"].default_value = 0.4
    foam.inputs["Transmission Weight"].default_value = 0.3
    foam.inputs["Subsurface Weight"].default_value = 0.4
    foam.inputs["Subsurface Radius"].default_value = (0.02, 0.02, 0.02)
    attr = nt.nodes.new("ShaderNodeAttribute"); attr.attribute_name = "foam"
    pos = nt.nodes.new("ShaderNodeNewGeometry").outputs["Position"]
    cells = _noise(nt, pos, 46.0, 8.0, 0.75)                 # lacy, bubbly breakup of the foam patches
    f = _math(nt, 'MULTIPLY', attr.outputs["Fac"], foam_gain)
    f = _math(nt, 'SUBTRACT', _math(nt, 'MULTIPLY', f, 1.6), _math(nt, 'MULTIPLY', cells, 1.25))
    f = _maprange(nt, f, 0.02, 0.3)
    mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(f, mx.inputs["Fac"])
    nt.links.new(p.outputs["BSDF"], mx.inputs[1]); nt.links.new(foam.outputs["BSDF"], mx.inputs[2])
    nt.links.new(mx.outputs["Shader"], out.inputs["Surface"])
    return m

def droplet_mat():
    m = mat("droplet", (1, 1, 1), 0.01, trans=1.0, ior=1.333)
    return m


# ---------------------------------------------------------------- geometry helpers
def heightfield(name, x0, x1, y0, y1, step, hfun, foamfun, m, depth=3.0):
    """Water body: displaced top surface (vertex attribute 'foam'), solidified downwards into a closed volume."""
    nx = int(round((x1 - x0) / step)) + 1; ny = int(round((y1 - y0) / step)) + 1
    verts, foam = [], []
    for j in range(ny):
        y = y0 + (y1 - y0) * j / (ny - 1)
        for i in range(nx):
            x = x0 + (x1 - x0) * i / (nx - 1)
            verts.append((x, y, hfun(x, y))); foam.append(foamfun(x, y))
    faces = []
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = j * nx + i
            faces.append((a, a + 1, a + 1 + nx, a + nx))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    at = me.attributes.new("foam", 'FLOAT', 'POINT')
    at.data.foreach_set("value", foam)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = _obj(name, me, m)
    so = o.modifiers.new("volume", 'SOLIDIFY'); so.thickness = depth; so.offset = -1.0; so.use_even_offset = False
    return o

def rod(name, p0, p1, r, m, segs=16):
    """Cylinder between two points (rails, balusters, pipes)."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    o = cyl(name, tuple((p0 + p1) / 2), r, d.length, m, segs=segs)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o

class Waves:
    """Sum of directional sines + decaying ring ripples around the swimmer's arms."""
    def __init__(self, seed, amp=1.0, rings=()):
        rnd = random.Random(seed)
        self.w = []
        for _ in range(9):
            a = rnd.uniform(0, 2 * math.pi); L = rnd.uniform(0.18, 1.6)
            self.w.append((math.cos(a) * 2 * math.pi / L, math.sin(a) * 2 * math.pi / L,
                           amp * rnd.uniform(0.002, 0.008) * (L / 0.6) ** 0.5, rnd.uniform(0, 6.28)))
        self.rings = rings          # (cx, cy, amplitude, wavelength, decay)

    def __call__(self, x, y):
        z = sum(a * math.sin(kx * x + ky * y + ph) for kx, ky, a, ph in self.w)
        for cx, cy, A, L, dec in self.rings:
            r = math.hypot(x - cx, y - cy)
            z += A * math.exp(-r / dec) * math.cos(2 * math.pi * r / L)
        return z


# ---------------------------------------------------------------- the stairwell
def build(state, DX, YW, wallm_office):
    """Stairwell behind the office's near wall (office side of the wall at y = YW, wall 0.2 m thick).
    DX = door centre (x). Returns a dict of useful coordinates."""
    rnd = random.Random(31)
    T = 0.2
    SX0, SX1, SY0, SY1 = DX - 2.2, DX + 2.2, YW - T - 6.2, YW - T          # interior
    ZB, ZT = -6.0, 6.6
    wet_z = WATER_Z + 0.06
    concrete = noisy("sw_paint", (0.50, 0.52, 0.49), (0.40, 0.42, 0.39), rough=0.8, scale=3, bump=0.05, rough2=0.92, detail=10)
    if state in ("float", "door", "burst"):
        wet_band(concrete, wet_z, 0.26, darken=0.45)
    stairs_m = noisy("sw_concrete", (0.42, 0.42, 0.41), (0.34, 0.34, 0.33), rough=0.85, scale=9, bump=0.12)
    nosing = mat("sw_nosing", (0.75, 0.55, 0.12), 0.6)
    steel = mat("sw_steel", (0.08, 0.085, 0.09), 0.45, 0.7)
    door_paint = noisy("sw_door", (0.11, 0.15, 0.17), (0.14, 0.18, 0.20), rough=0.42, scale=14, bump=0.03, rough2=0.6, metal=0.3)
    if state in ("float", "door", "burst"):
        wet_band(door_paint, wet_z, 0.12, darken=0.7)
    stripe = mat("sw_stripe", (0.78, 0.55, 0.14), 0.55)
    red_pipe = mat("sw_pipe_red", (0.45, 0.03, 0.02), 0.4, 0.2)
    white = mat("sw_white", (0.85, 0.85, 0.83), 0.5)
    plate = mat("sw_sign_plate", (0.05, 0.055, 0.06), 0.4)
    sign_white = mat("sw_sign_white", (0.9, 0.9, 0.88), 0.4, emit=(1, 1, 1), emit_str=0.0)
    exit_green = mat("sw_exit_green", (0.0, 0.3, 0.1), 0.3, emit=(0.05, 1.0, 0.35), emit_str=6.0)
    exit_white = mat("sw_exit_white", (1, 1, 1), 0.3, emit=(0.9, 1.0, 0.95), emit_str=7.0)
    lamp = mat("sw_lamp", (1, 1, 1), 0.4, emit=(1.0, 0.86, 0.66), emit_str=14.0)
    lamp_off = mat("sw_lamp_off", (0.75, 0.75, 0.72), 0.3, trans=0.3)
    glass = thin_glass("sw_glass", tint=(0.86, 0.9, 0.88))

    # shell: side walls, far wall, the office wall continued below and above the office storey
    box("sw_wall_far", ((SX0 + SX1) / 2, SY0 - T / 2, (ZB + ZT) / 2), (SX1 - SX0 + 2 * T, T, ZT - ZB), concrete, bevel=0)
    box("sw_wall_right", (SX1 + T / 2, (SY0 + SY1) / 2, (ZB + ZT) / 2), (T, SY1 - SY0, ZT - ZB), concrete, bevel=0)
    # left wall with a tall narrow window
    WY0, WY1, WZ0, WZ1 = SY1 - 3.7, SY1 - 2.4, 1.3, 3.1
    for nm, y0, y1, z0, z1 in (("a", SY0, WY0, ZB, ZT), ("b", WY1, SY1, ZB, ZT), ("c", WY0, WY1, ZB, WZ0), ("d", WY0, WY1, WZ1, ZT)):
        box(f"sw_wall_left_{nm}", (SX0 - T / 2, (y0 + y1) / 2, (z0 + z1) / 2), (T, y1 - y0, z1 - z0), concrete, bevel=0)
    plane("sw_window_glass", (SX0 - T / 2, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2), (WY1 - WY0, WZ1 - WZ0), glass,
          rot=(math.pi / 2, 0, math.pi / 2))
    for k, (y, z, sy, sz) in enumerate([((WY0 + WY1) / 2, WZ0, WY1 - WY0, 0.06), ((WY0 + WY1) / 2, WZ1, WY1 - WY0, 0.06),
                                        (WY0, (WZ0 + WZ1) / 2, 0.06, WZ1 - WZ0), (WY1, (WZ0 + WZ1) / 2, 0.06, WZ1 - WZ0),
                                        ((WY0 + WY1) / 2, (WZ0 + WZ1) / 2, 0.035, WZ1 - WZ0)]):
        box(f"sw_window_frame_{k}", (SX0 - T / 2, y, z), (T + 0.02, sy, sz), steel, bevel=0.003)
    area_light("sw_window_light", (SX0 + 0.05, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2), (WY1 - WY0, WZ1 - WZ0), 9,
               (0.62, 0.74, 1.0), rot=(0, math.radians(-90), 0))   # cool dusk light through the window
    box("sw_wall_near_lo", ((SX0 + SX1) / 2, YW - T / 2, (ZB + 0) / 2), (SX1 - SX0, T, 0 - ZB), concrete, bevel=0)
    box("sw_wall_near_hi", ((SX0 + SX1) / 2, YW - T / 2, (3.0 + ZT) / 2), (SX1 - SX0, T, ZT - 3.0), concrete, bevel=0)
    box("sw_roof", ((SX0 + SX1) / 2, (SY0 + SY1) / 2, ZT + 0.1), (SX1 - SX0 + 0.4, SY1 - SY0 + 0.4, 0.2), concrete, bevel=0)
    # painted stair-core face of the office wall around the door: the office wall itself is split in scene_office.py
    box("sw_stripe_far", ((SX0 + SX1) / 2, SY0 + 0.003, 1.22), (SX1 - SX0, 0.006, 0.1), stripe, bevel=0)
    box("sw_stripe_right", (SX1 - 0.003, (SY0 + SY1) / 2, 1.22), (0.006, SY1 - SY0, 0.1), stripe, bevel=0)

    # landings and switchback flights (10 risers of 165 mm, 260 mm treads)
    LY = SY1 - 1.8
    box("sw_landing", ((SX0 + SX1) / 2, (LY + SY1) / 2, -0.125), (SX1 - SX0, SY1 - LY, 0.25), stairs_m, bevel=0.004)
    box("sw_landing_nosing", ((SX0 + SX1) / 2, LY + 0.025, -0.002), (SX1 - SX0, 0.05, 0.006), nosing, bevel=0)
    box("sw_landing_up", ((SX0 + SX1) / 2, (LY + SY1) / 2, 3.175), (SX1 - SX0, SY1 - LY, 0.25), stairs_m, bevel=0.004)
    MY = SY0 + 1.8
    box("sw_mid_up", ((SX0 + SX1) / 2, (SY0 + MY) / 2, 1.525), (SX1 - SX0, MY - SY0, 0.25), stairs_m, bevel=0.004)
    box("sw_mid_down", ((SX0 + SX1) / 2, (SY0 + MY) / 2, -1.775), (SX1 - SX0, MY - SY0, 0.25), stairs_m, bevel=0.004)
    R, Tr = 0.165, (LY - MY) / 10
    ang = math.atan2(10 * R, LY - MY)
    for side, (fx0, fx1), sgn in (("up", (DX + 0.05, SX1), 1), ("dn", (SX0, DX - 0.05), -1)):
        xm, w = (fx0 + fx1) / 2, fx1 - fx0
        L = math.hypot(LY - MY, 10 * R)
        zc = 5 * R if sgn > 0 else -6 * R          # inner-corner line of the flight at mid-length
        box(f"sw_soffit_{side}", (xm, (LY + MY) / 2, zc - 0.16 / math.cos(ang)), (w, L, 0.18), stairs_m, bevel=0,
            rot=(-sgn * ang, 0, 0))
        for k in range(1, 11):
            ztop = sgn * R * k
            zbot = ztop - R - 0.12
            yy = LY - Tr * (k - 0.5)
            box(f"sw_step_{side}_{k}", (xm, yy, (ztop + zbot) / 2), (w, Tr + 0.02, ztop - zbot), stairs_m, bevel=0.004)
            box(f"sw_nosing_{side}_{k}", (xm, yy + Tr / 2 - 0.02, ztop + 0.002), (w, 0.04, 0.005), nosing, bevel=0)
    # rails: steel tube on the inner edge of each flight with flat balusters, wall rail on the right
    for side, xr, sgn in (("up", DX + 0.1, 1), ("dn", DX - 0.1, -1)):
        rod(f"sw_rail_{side}", (xr, LY, 0.9), (xr, MY, 0.9 + sgn * 10 * R), 0.022, steel)
        for k in range(1, 11):
            ztop = sgn * R * k
            yy = LY - Tr * (k - 0.5)
            zr = 0.9 + sgn * R * 10 * (LY - yy) / (LY - MY)
            box(f"sw_baluster_{side}_{k}", (xr, yy, (ztop + zr) / 2), (0.012, 0.03, zr - ztop), steel, bevel=0.002)
    rod("sw_rail_newel", (DX, LY + 0.05, 0.0), (DX, LY + 0.05, 0.95), 0.03, steel)
    rod("sw_wallrail", (SX1 - 0.07, LY, 0.9), (SX1 - 0.07, MY, 0.9 + 10 * R), 0.02, steel)
    # services: sprinkler main + riser, conduit
    rod("sw_sprinkler_main", (SX0, YW - T - 0.12, 2.82), (SX1, YW - T - 0.12, 2.82), 0.045, red_pipe)
    rod("sw_riser", (SX1 - 0.16, SY0 + 0.16, ZB), (SX1 - 0.16, SY0 + 0.16, ZT), 0.07, red_pipe)
    for z in (-1.0, 1.0, 2.2):
        cyl(f"sw_riser_clamp_{z}", (SX1 - 0.16, SY0 + 0.16, z), 0.08, 0.05, steel, segs=24)
    rod("sw_conduit", (SX0 + 0.05, YW - T - 0.03, 2.6), (SX0 + 0.05, SY0 + 0.05, 2.6), 0.012, white)

    # door frame and the fire door (opens into the office), push bar on the stairwell side
    DW, DH = 1.0, 2.1
    for k, (x, z, sx, sz) in enumerate([(DX - DW / 2 - 0.03, DH / 2, 0.06, DH + 0.06), (DX + DW / 2 + 0.03, DH / 2, 0.06, DH + 0.06),
                                        (DX, DH + 0.03, DW + 0.12, 0.06)]):
        box(f"sw_door_frame_{k}", (x, YW - T / 2, z), (sx, T + 0.04, sz), door_paint, bevel=0.004)
    angle = {"float": 0.0, "door": 0.0, "burst": 62.0, "after": 96.0}[state]
    hinge = Vector((DX - DW / 2 + 0.01, YW - 0.04, 0))   # leaf sits near the office face and swings into the office
    a = math.radians(angle)
    parts = []
    def leaf_box(nm, lx, lz, sx, sz, m, ly=0.0, sy=0.05):
        c = hinge + Vector((lx * math.cos(a) - ly * math.sin(a), lx * math.sin(a) + ly * math.cos(a), lz))
        parts.append(box(nm, tuple(c), (sx, sy, sz), m, bevel=0.003, rot=(0, 0, a)))
    W = DW - 0.02
    vx0, vx1, vz0, vz1 = W / 2 + 0.12, W / 2 + 0.30, 1.2, 1.85          # vision panel on the latch side
    leaf_box("sw_door_low", W / 2, (0.01 + vz0) / 2, W, vz0 - 0.01, door_paint)
    leaf_box("sw_door_top", W / 2, (vz1 + DH - 0.01) / 2, W, DH - 0.01 - vz1, door_paint)
    leaf_box("sw_door_hinge_side", vx0 / 2, (vz0 + vz1) / 2, vx0, vz1 - vz0, door_paint)
    leaf_box("sw_door_latch_side", (vx1 + W) / 2, (vz0 + vz1) / 2, W - vx1, vz1 - vz0, door_paint)
    leaf_box("sw_door_glass", (vx0 + vx1) / 2, (vz0 + vz1) / 2, vx1 - vx0, vz1 - vz0, glass, sy=0.006)
    for k in range(7):
        leaf_box(f"sw_door_wire_h{k}", (vx0 + vx1) / 2, vz0 + (k + 0.5) * (vz1 - vz0) / 7, vx1 - vx0, 0.0012, steel, ly=-0.004, sy=0.0012)
    for k in range(3):
        leaf_box(f"sw_door_wire_v{k}", vx0 + (k + 0.5) * (vx1 - vx0) / 3, (vz0 + vz1) / 2, 0.0012, vz1 - vz0, steel, ly=-0.004, sy=0.0012)
    # push bar 1.0 m up: just clear of the water
    leaf_box("sw_pushbar", W / 2 + 0.02, 1.0, W - 0.24, 0.034, mat("sw_bar", (0.7, 0.71, 0.72), 0.25, 1.0), ly=-0.075, sy=0.03)
    for k, lx in enumerate((0.1, W - 0.06)):
        leaf_box(f"sw_pushbar_end_{k}", lx, 1.0, 0.07, 0.09, steel, ly=-0.05, sy=0.07)
    leaf_box("sw_kickplate", W / 2, 0.16, W - 0.06, 0.28, mat("sw_kick", (0.6, 0.61, 0.62), 0.35, 1.0), ly=-0.027, sy=0.003)

    box("sw_threshold", (DX, YW - T / 2, -0.125), (DW, T, 0.25), stairs_m, bevel=0.003)

    # signs: green exit sign over the door, floor sign beside it
    box("sw_exit_box", (DX, YW - T - 0.04, DH + 0.3), (0.38, 0.07, 0.17), white, bevel=0.006)
    plane("sw_exit_face", (DX, YW - T - 0.076, DH + 0.3), (0.34, 0.13), exit_green, rot=(math.pi / 2, 0, 0))
    text("sw_exit_text", "EXIT", (DX + 0.05, YW - T - 0.078, DH + 0.3), 0.085, exit_white, rot=(math.pi / 2, 0, 0))
    area_light("sw_exit_glow", (DX, YW - T - 0.12, DH + 0.3), (0.3, 0.1), 1.5, (0.2, 1.0, 0.45), rot=(math.radians(-90), 0, 0))
    sx = DX + DW / 2 + 0.55
    box("sw_floor_sign", (sx, YW - T - 0.008, 1.62), (0.34, 0.016, 0.46), plate, bevel=0.004)
    text("sw_floor_num", "3", (sx, YW - T - 0.0175, 1.70), 0.22, sign_white, rot=(math.pi / 2, 0, 0))
    text("sw_floor_l1", "TUMBLEWRIGHT", (sx, YW - T - 0.0175, 1.515), 0.034, sign_white, rot=(math.pi / 2, 0, 0))
    text("sw_floor_l2", "Offices  ·  Meeting 1-3", (sx, YW - T - 0.0175, 1.47), 0.022, sign_white, rot=(math.pi / 2, 0, 0))

    # emergency bulkheads: one lit over the door, one dead on the left wall
    box("sw_bulkhead_a", (DX - 1.05, YW - T - 0.045, 2.45), (0.32, 0.09, 0.12), white, bevel=0.01)
    plane("sw_bulkhead_a_lens", (DX - 1.05, YW - T - 0.091, 2.45), (0.27, 0.08), lamp, rot=(math.pi / 2, 0, 0))
    area_light("sw_bulkhead_a_light", (DX - 1.05, YW - T - 0.12, 2.43), (0.27, 0.08), 26, (1.0, 0.82, 0.62), rot=(math.radians(-60), 0, 0))
    box("sw_bulkhead_b", (SX0 + 0.045, SY1 - 5.1, 2.35), (0.09, 0.32, 0.12), white, bevel=0.01)
    plane("sw_bulkhead_b_lens", (SX0 + 0.091, SY1 - 5.1, 2.35), (0.27, 0.08), lamp_off, rot=(math.pi / 2, 0, math.pi / 2))
    area_light("sw_fill", ((SX0 + SX1) / 2, SY0 + 1.0, 4.8), (2.0, 2.0), 2, (0.75, 0.85, 1.0))

    info = dict(SX0=SX0, SX1=SX1, SY0=SY0, SY1=SY1, LY=LY, MY=MY, DW=DW, door_parts=parts)
    if state == "after":
        return info

    # ---------------------------------------------------------------- water, debris, spray
    silt = (0.62, 0.6, 0.53)                    # once the door bursts the churned water carries silt: beige, not white, foam
    water = water_mat("stairwell_water", foam_col=silt if state == "burst" else (0.8, 0.83, 0.8))
    drop = droplet_mat()
    pad = 0.04
    if state == "float":
        cx, cy = DX - 0.95, SY1 - 3.75            # swimmer (eye at ~1.0 m): arms thrash just ahead of the camera
        rings = ((cx + 0.2, cy + 0.55, 0.011, 0.3, 0.5), (cx - 0.3, cy + 0.45, 0.008, 0.24, 0.4), (cx + 0.55, cy + 0.35, 0.007, 0.28, 0.45))
        waves = Waves(4, 1.0, rings)
        def foam(x, y):
            r = min(math.hypot(x - rx, y - ry) for rx, ry, *_ in rings)
            return 0.55 * max(0.0, 1.0 - r / 0.22)
        heightfield("stairwell_water", SX0 - pad, SX1 + pad, SY0 - pad, SY1 + pad, 0.02, lambda x, y: WATER_Z + waves(x, y), foam, water, depth=7.0)
        # spray thrown up by flailing arms: frozen by a fast shutter, nothing smeared
        for k in range(60):
            rx, ry, *_ = rings[k % 3]
            ang2 = rnd.uniform(0, 2 * math.pi); rr = rnd.uniform(0.02, 0.2)
            h = rnd.uniform(0.005, 0.11) * (1 - rr / 0.25)
            s = rnd.uniform(0.0015, 0.005)
            sphere(f"spray_{k}", (rx + rr * math.cos(ang2), ry + rr * math.sin(ang2), WATER_Z + 0.02 + h), s, drop,
                   scale=(1, 1, rnd.uniform(1.0, 2.2)), subdiv=2)
    elif state == "door":
        cx, cy = DX - 0.25, YW - T - 0.85
        waves = Waves(9, 0.8, ((cx, cy, 0.012, 0.3, 0.6), (DX + 0.3, YW - T - 0.05, 0.008, 0.22, 0.3)))
        def foam(x, y):
            return 0.5 * max(0.0, 1.0 - math.hypot(x - cx, y - cy) / 0.3)
        heightfield("stairwell_water", SX0 - pad, SX1 + pad, SY0 - pad, SY1 + pad, 0.02, lambda x, y: WATER_Z + waves(x, y), foam, water, depth=7.0)
    else:  # burst: the stairwell drains through the doorway, a tongue of white water spreads over the office floor
        level = WATER_Z - 0.08
        waves = Waves(13, 0.6)
        def flow_angle(x, y):
            return math.atan2(x - DX, (YW - T) - y + 0.4)        # direction towards the doorway
        def h_stair(x, y):
            dx = (x - DX) / 1.6; d = max(0.0, (YW - T) - y)
            pull = math.exp(-dx * dx) * math.exp(-d / 0.9)      # drawdown, steepest at the door line
            a = flow_angle(x, y)
            lines = (0.0016 * math.sin(55 * a + 2.0 * math.sin(7 * y)) + 0.0008 * math.sin(140 * a + 5 * y)) * pull
            return level - 0.40 * pull + lines + waves(x, y) * (1 - pull)
        def f_stair(x, y):
            dx = (x - DX) / 0.8; d = max(0.0, (YW - T) - y)
            pull = math.exp(-dx * dx) * math.exp(-d / 0.6)
            lines = max(0.0, math.sin(23 * flow_angle(x, y) + 3 * math.sin(5 * y))) ** 3
            jamb = max(0.0, 1 - abs(abs(x - DX) - 0.48) / 0.07) * max(0.0, 1 - d / 0.35)
            return 0.32 * pull * lines + 0.38 * jamb
        heightfield("stairwell_water", SX0 - pad, SX1 + pad, SY0 - pad, SY1 + 0.0, 0.02, h_stair, f_stair, water, depth=7.0)
        turb = Waves(21, 1.5)
        flood_m = water_mat("flood_water", body=(0.075, 0.07, 0.05), foam_gain=1.2, foam_col=silt)
        def smooth(v):
            v = min(1.0, max(0.0, v)); return v * v * (3 - 2 * v)
        def front_of(x):
            return 2.2 + 0.3 * math.sin(2.3 * x + 1.0) + 0.15 * math.sin(5.1 * x)
        def h_office(x, y):
            t = y - (YW - T)
            half = min(DW / 2 - 0.005, 0.5 + 0.85 * t) if t < T else 0.5 + 0.85 * t
            u = abs(x - DX) / half
            d = front_of(x) - t
            core = 0.012 + 0.405 * math.exp(-t / 0.42)             # meets the stairwell drawdown (0.42 m) at the door line
            k = 2 + 14 * math.exp(-t / 0.35)                       # flat across the doorway, rounded once it spreads
            prof = max(0.0, 1 - min(u, 1.0) ** k) ** 0.6
            chop = turb(x, y) * (0.4 + 1.4 * math.exp(-t / 0.9)) * min(1.0, t / 0.25)
            rim = 0.018 * math.exp(-((d - 0.09) / 0.08) ** 2) * prof   # bubbly rim just behind the leading edge
            e = smooth(d / 0.05) * smooth((1 - u) / 0.06)          # rounded edges, no stair-stepped cliff on the grid
            return (core * prof + chop + rim + 0.004) * e - 0.02 * (1 - e)
        def f_office(x, y):
            t = y - (YW - T)
            a = math.atan2(x - DX, t + 0.35)
            streak = max(0.0, 0.6 * math.sin(34 * a + 4 * math.sin(3 * t)) + 0.4 * math.sin(57 * a - 2 * t + 1.3)) ** 2
            streak *= 0.55 + 0.45 * math.sin(9 * t + 13 * a)               # whitewater torn into uneven radial streaks
            impact = math.exp(-((t - 0.5) / 0.5) ** 2)
            edge = math.exp(-((front_of(x) - 0.06 - t) / 0.12) ** 2)
            half = 0.5 + 0.85 * max(t, 0)
            side = math.exp(-((half - abs(x - DX)) / 0.12) ** 2)
            return min(1.0, impact * (0.25 + 0.5 * streak) + 0.7 * edge + 0.4 * side)
        heightfield("flood_sheet", DX - 3.4, DX + 3.4, YW - T, YW + 3.0, 0.016, h_office, f_office, flood_m, depth=0.4)
        # spray and blobs over the impact zone, a fan off the door edge
        for k in range(300):
            t = rnd.uniform(0.05, 1.6); xo = rnd.gauss(0, 0.25 + 0.3 * t)
            z = rnd.uniform(0.02, 0.45) * math.exp(-t / 1.2)
            s = rnd.uniform(0.0012, 0.0045)                        # 2-9 mm drops
            sphere(f"spray_{k}", (DX + xo, YW - T + t, z + 0.02), s, drop, scale=(1, rnd.uniform(1, 2.2), 1), subdiv=2)
    # floating debris, each settled on the local wave height
    tile_m = tiles("sw_ceiling_tile", (0.84, 0.84, 0.82), (0.8, 0.8, 0.78), (0.5, 0.5, 0.5), size=0.6, rough=0.9, scale_noise=300, bump=0.05)
    paper_m = mat("sw_wet_paper", (0.36, 0.36, 0.33), 0.35, trans=0.35)   # soaked paper: dark, glossy, see-through
    card = noisy("sw_wet_card", (0.36, 0.24, 0.13), (0.30, 0.20, 0.10), rough=0.8, scale=120, bump=0.12)
    bottle_m = mat("sw_bottle", (0.75, 0.85, 0.9), 0.08, trans=0.9)
    cap_m = mat("sw_cap", (0.05, 0.25, 0.65), 0.4)
    def surf(x, y):
        return (WATER_Z if state != "burst" else WATER_Z - 0.08) + waves(x, y)
    items = [("tile", SX0 + 0.8, SY1 - 2.0, 0.6), ("tile", DX + 1.4, SY1 - 1.2, 1.9), ("tile", SX0 + 1.9, SY0 + 1.6, 0.3),
             ("paper", DX - 0.5, SY1 - 1.5, 0.4), ("paper", DX + 0.9, SY1 - 2.6, 2.2), ("paper", SX0 + 0.4, SY1 - 3.0, 1.1),
             ("box", SX1 - 0.7, SY0 + 2.3, 0.5), ("bottle", DX - 1.3, SY1 - 2.4, 0.9),
             ("bottle", DX + 1.1, SY1 - 3.3, 2.4)]
    if state == "burst":
        items = [it for it in items if it[2] < SY1 - 1.3]
    for k, (kind, x, y, yaw) in enumerate(items):
        z = surf(x, y); tilt = (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), yaw)
        if kind == "tile":
            box(f"debris_tile_{k}", (x, y, z + 0.003), (0.6, 0.6, 0.016), tile_m, bevel=0.002, rot=tilt)
        elif kind == "paper":
            box(f"debris_paper_{k}", (x, y, z + 0.001), (0.21, 0.297, 0.001), paper_m, bevel=0, rot=tilt)
        elif kind == "box":
            box(f"debris_box_{k}", (x, y, z + 0.06), (0.42, 0.32, 0.3), card, bevel=0.012, rot=(0.25, 0.12, yaw))
        else:
            cyl(f"debris_bottle_{k}", (x, y, z + 0.012), 0.033, 0.22, bottle_m, rot=(math.pi / 2, 0, yaw), segs=24)
            cyl(f"debris_bottle_cap_{k}", (x + 0.12 * math.sin(-yaw), y + 0.12 * math.cos(yaw), z + 0.012), 0.015, 0.02, cap_m,
                rot=(math.pi / 2, 0, yaw), segs=16)
    return info

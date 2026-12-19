"""Room 1 – open office and, behind its entrance door, the flooded stairwell of the prologue.
Cameras: A = first-person game view (after the flood), B = seated at the target desk, E = close-up of the sticky
note (Q zoom), P1 = treading water in the stairwell, P2 = at the door's push bar, P3 = the door bursts open. Example:
    bvenv/bin/python scenes/scene_office.py -- cam=B w=1920 h=1080 spp=96
"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import flood
from mathutils import Quaternion

args = cli_args()
CAM = args.get("cam", "A"); W = int(args.get("w", 640)); H = int(args.get("h", 360)); SPP = int(args.get("spp", 16))
OUT = args.get("out", os.path.join(RENDERS, f"office{CAM}.png"))
random.seed(7)
reset()

# ---------------------------------------------------------------- materials
carpet = tiles("carpet", (0.155, 0.165, 0.18), (0.13, 0.14, 0.155), (0.09, 0.095, 0.105), size=0.5, rough=0.95,
               scale_noise=260, bump=0.35, mortar=0.002)
wallm = noisy("wall", (0.82, 0.81, 0.78), (0.78, 0.77, 0.74), rough=0.85, scale=6, bump=0.02)
ceil = tiles("ceiling", (0.86, 0.86, 0.85), (0.84, 0.84, 0.83), (0.5, 0.5, 0.5), size=0.6, rough=0.9,
             scale_noise=300, bump=0.05, mortar=0.006)
lam = noisy("laminate", (0.86, 0.85, 0.82), (0.83, 0.82, 0.79), rough=0.32, scale=30, bump=0.01, rough2=0.42)
oak = wood("oak", (0.55, 0.38, 0.22), (0.40, 0.25, 0.13))
alu = mat("alu", (0.62, 0.63, 0.65), 0.35, 1.0)
anth = mat("anthracite", (0.045, 0.047, 0.05), 0.45, 0.6)
chrome = mat("chrome", (0.9, 0.9, 0.9), 0.12, 1.0)
plastic_blk = noisy("plastic_black", (0.018, 0.018, 0.02), (0.025, 0.025, 0.027), rough=0.42, scale=400, bump=0.02)
fabric = noisy("fabric", (0.035, 0.037, 0.042), (0.06, 0.062, 0.068), rough=0.95, scale=900, bump=0.3, detail=4)
felt = noisy("felt", (0.20, 0.25, 0.23), (0.17, 0.21, 0.19), rough=1.0, scale=500, bump=0.25)
felt2 = noisy("felt2", (0.30, 0.31, 0.33), (0.26, 0.27, 0.29), rough=1.0, scale=500, bump=0.25)
screen_off = mat("screen_off", (0.004, 0.004, 0.005), 0.06, spec=0.6)
ceramic = mat("ceramic", (0.88, 0.88, 0.86), 0.08, coat=0.5)
ceramic2 = mat("ceramic2", (0.12, 0.25, 0.42), 0.12, coat=0.5)
coffee = mat("coffee", (0.035, 0.016, 0.007), 0.08, coat=0.3)
bottle = mat("bottle", (0.55, 0.6, 0.62), 0.2, 0.9)
paper = noisy("paper", (0.9, 0.9, 0.88), (0.86, 0.86, 0.84), rough=0.8, scale=200, bump=0.05)
postit = noisy("postit", (0.95, 0.82, 0.22), (0.90, 0.76, 0.18), rough=0.75, scale=300, bump=0.08)
postit_pink = mat("postit_pink", (0.97, 0.6, 0.66), 0.8)
ink = mat("ink", (0.03, 0.05, 0.18), 0.4)
soil = noisy("soil", (0.06, 0.045, 0.035), (0.03, 0.025, 0.02), rough=1.0, scale=80, bump=0.6)
potm = noisy("pot", (0.80, 0.79, 0.76), (0.76, 0.75, 0.72), rough=0.5, scale=60, bump=0.03)
keys = tiles("keys", (0.05, 0.05, 0.055), (0.06, 0.06, 0.065), (0.01, 0.01, 0.01), size=0.019, rough=0.5,
             scale_noise=500, bump=0.6, mortar=0.12)
cork = noisy("cork", (0.55, 0.40, 0.25), (0.42, 0.29, 0.17), rough=0.95, scale=300, bump=0.4)
board = mat("whiteboard", (0.9, 0.9, 0.9), 0.08, coat=0.6)
marker = mat("marker_blue", (0.05, 0.12, 0.45), 0.5)
frost = mat("frost", (0.92, 0.93, 0.94), 0.35, trans=1.0)
grass = noisy("grass_out", (0.12, 0.17, 0.07), (0.20, 0.22, 0.10), rough=1.0, scale=3)
far_build = noisy("far_build", (0.55, 0.52, 0.48), (0.45, 0.43, 0.40), rough=0.7, scale=2)
bark = noisy("bark", (0.10, 0.085, 0.07), (0.05, 0.045, 0.04), rough=0.95, scale=30, bump=0.8)
leaves = leaf_mat("leaf_out", (0.10, 0.17, 0.04), (0.30, 0.32, 0.08))
glass = thin_glass("glass")
sign_ink = mat("sign_ink", (0.05, 0.05, 0.06), 0.4)
HAND = os.path.join(FONTS, "Caveat.ttf")

# ---------------------------------------------------------------- room shell (x: across, window at +x)
X0, X1, Y0, Y1, Z1 = -8.2, 7.2, -12.0, 9.0, 3.0
plane("floor", ((X0 + X1) / 2, (Y0 + Y1) / 2, 0), (X1 - X0, Y1 - Y0), carpet)
plane("ceiling", ((X0 + X1) / 2, (Y0 + Y1) / 2, Z1), (X1 - X0, Y1 - Y0), ceil, rot=(math.pi, 0, 0))
box("wall_left", (X0 - 0.1, (Y0 + Y1) / 2, Z1 / 2), (0.2, Y1 - Y0, Z1), wallm, bevel=0)
# near wall with the stairwell door (opening 1.0 x 2.1 m)
DX, DW, DH = 0.3, 1.0, 2.1
box("wall_near_l", ((X0 + DX - DW / 2) / 2, Y0 - 0.1, Z1 / 2), (DX - DW / 2 - X0, 0.2, Z1), wallm, bevel=0)
box("wall_near_r", ((DX + DW / 2 + X1) / 2, Y0 - 0.1, Z1 / 2), (X1 - DX - DW / 2, 0.2, Z1), wallm, bevel=0)
box("wall_near_top", (DX, Y0 - 0.1, (DH + Z1) / 2), (DW, 0.2, Z1 - DH), wallm, bevel=0)
STATE = {"P1": "float", "P2": "door", "P3": "burst"}.get(CAM, "after")
if STATE == "after":
    flood.wet_floor(carpet, (DX, Y0 + 0.3), (9.0, 16.0), seed=3.0)   # the flood left soaked patches and films of water
box("skirting", (X0 + 0.005, (Y0 + Y1) / 2, 0.04), (0.01, Y1 - Y0, 0.08), anth, bevel=0)

# floor-to-ceiling glazing with mullions
for i in range(int((Y1 - Y0) / 1.5) + 1):
    box(f"mullion_{i}", (X1, Y0 + i * 1.5, Z1 / 2), (0.14, 0.06, Z1), anth, bevel=0.003)
box("transom_lo", (X1, (Y0 + Y1) / 2, 0.05), (0.16, Y1 - Y0, 0.1), anth, bevel=0.003)
box("transom_hi", (X1, (Y0 + Y1) / 2, Z1 - 0.05), (0.16, Y1 - Y0, 0.1), anth, bevel=0.003)
plane("window_glass", (X1, (Y0 + Y1) / 2, Z1 / 2), (Y1 - Y0, Z1), glass, rot=(math.pi / 2, 0, math.pi / 2))
box("heater", (X1 - 0.25, (Y0 + Y1) / 2, 0.06), (0.3, Y1 - Y0, 0.12), anth, bevel=0.01)

# back wall: glass meeting-room partition with a frosted band
YB = Y1
for i in range(11):
    box(f"partition_mullion_{i}", (X0 + i * (X1 - X0) / 10, YB, Z1 / 2), (0.05, 0.08, Z1), alu, bevel=0.003)
plane("partition_glass", ((X0 + X1) / 2, YB, Z1 / 2), (X1 - X0, Z1), glass, rot=(math.pi / 2, 0, 0))
box("frost_band", ((X0 + X1) / 2, YB - 0.005, 1.35), (X1 - X0, 0.004, 0.32), frost, bevel=0)
box("partition_head", ((X0 + X1) / 2, YB, Z1 - 0.06), (X1 - X0, 0.1, 0.12), alu, bevel=0.003)
plane("mr_floor", ((X0 + X1) / 2, YB + 3, 0.001), (X1 - X0, 6), carpet)
box("mr_back", ((X0 + X1) / 2, YB + 6.1, Z1 / 2), (X1 - X0, 0.2, Z1), wallm, bevel=0)
for k, x in enumerate([-5.5, -1.0, 3.6]):
    box(f"mr_table_{k}", (x, YB + 3, 0.73), (2.4, 1.1, 0.04), oak, bevel=0.008)
    box(f"mr_table_leg_{k}", (x, YB + 3, 0.36), (0.12, 0.6, 0.72), anth)
    box(f"mr_wall_{k}", (x + 2.2, YB + 3, Z1 / 2), (0.12, 6, Z1), wallm, bevel=0)
    area_light(f"mr_light_{k}", (x, YB + 3, Z1 - 0.02), (1.2, 0.6), 80, (1, 0.94, 0.86))
box("door_meeting2", (-1.0, YB - 0.02, 1.05), (0.95, 0.03, 2.1), frost, bevel=0.003)
box("door_handle", (-0.6, YB - 0.06, 1.05), (0.02, 0.04, 0.35), alu, bevel=0.002)
text("door_sign", "Meeting 2", (-1.0, YB - 0.05, 2.2), 0.09, sign_ink, rot=(math.pi / 2, 0, 0))

for k, (x, y) in enumerate([(-1.9, -3.75), (-1.9, 5.25)]):
    box(f"column_{k}", (x, y, Z1 / 2), (0.55, 0.55, Z1), wallm, bevel=0.01)

# left wall: whiteboard, kanban board, lockers
box("whiteboard", (X0 + 0.02, -6.0, 1.45), (0.02, 2.4, 1.2), board, bevel=0.004)
box("whiteboard_frame", (X0 + 0.012, -6.0, 1.45), (0.02, 2.44, 1.24), alu, bevel=0.003)
for j in range(7):
    box(f"wb_stroke_{j}", (X0 + 0.033, -6.8 + j * 0.22, 1.55 + 0.1 * math.sin(j)), (0.002, 0.16, 0.012), marker, bevel=0)
box("kanban", (X0 + 0.02, -1.8, 1.45), (0.025, 2.2, 1.1), cork, bevel=0.005)
note_cols = [(0.95, 0.82, 0.22), (0.98, 0.55, 0.62), (0.45, 0.8, 0.95), (0.6, 0.9, 0.45)]
for j in range(26):
    col = j % 4
    box(f"kanban_note_{j}", (X0 + 0.036, -2.7 + col * 0.55 + random.uniform(-0.12, 0.12),
                             1.85 - (j // 4) * 0.15 + random.uniform(-0.02, 0.02)),
        (0.002, 0.076, 0.076), mat(f"note_col_{col}", note_cols[(j * 7) % 4], 0.8), bevel=0,
        rot=(random.uniform(-0.06, 0.06), 0, 0))
for j in range(10):
    box(f"locker_{j}", (X0 + 0.25, 1.2 + j * 0.5, 0.95), (0.48, 0.48, 1.9), lam, bevel=0.004)
    box(f"locker_handle_{j}", (X0 + 0.5, 1.2 + j * 0.5 + 0.18, 1.0), (0.02, 0.015, 0.12), anth, bevel=0.002)

# exterior: we are on an upper floor, street level is 12 m below
plane("ground_out", (0, 0, -12.0), (3000, 3000), grass)
for k in range(14):
    hh = random.uniform(13, 17)
    tree(f"tree_{k}", random.uniform(11, 32), random.uniform(-24, 26), hh, hh * 0.38, leaves, bark,
         n_leaves=6000, seed=k + 3, leaf_size=0.2, z=-12.0)
for k in range(6):
    hb = 30 + random.uniform(-8, 14)
    box(f"far_building_{k}", (random.uniform(90, 140), -60 + k * 24, -12 + hb / 2), (18, 16, hb), far_build, bevel=0)

# ceiling lights (after hours: dimmed) – visible emissive panels + area lights doing the lighting
panel_m = mat("panel", (1, 1, 1), 0.5, emit=(1.0, 0.95, 0.88), emit_str=1.4)
for ix, x in enumerate([-6.4, -4.0, -1.6, 0.8, 3.2, 5.6]):
    for iy, y in enumerate(range(-11, 9, 3)):
        p = plane(f"light_panel_{ix}_{iy}", (x, y + 0.5, Z1 - 0.004), (0.6, 1.2), panel_m, rot=(math.pi, 0, 0))
        p.visible_diffuse = False; p.visible_shadow = False
        area_light(f"light_{ix}_{iy}", (x, y + 0.5, Z1 - 0.02), (0.6, 1.2), 12, (1.0, 0.93, 0.84))

# ---------------------------------------------------------------- furniture
def chair(name, x, y, face_deg):
    """Office chair; returns its parts so it can be collision-checked and moved as one."""
    before = set(bpy.data.objects)
    a = math.radians(face_deg)
    def rp(dx, dy):
        return (x + dx * math.cos(a) - dy * math.sin(a), y + dx * math.sin(a) + dy * math.cos(a))
    box(name + "_seat", (*rp(0, 0), 0.48), (0.48, 0.46, 0.07), fabric, bevel=0.025, rot=(0, 0, a), segs=3)
    bx, by = rp(0, -0.25)
    box(name + "_back", (bx, by, 0.86), (0.46, 0.05, 0.56), fabric, bevel=0.022, rot=(math.radians(-8), 0, a), segs=3)
    sx, sy = rp(0, -0.22)
    box(name + "_spine", (sx, sy, 0.6), (0.05, 0.03, 0.3), anth, rot=(math.radians(-8), 0, a))
    for side in (-1, 1):
        ax, ay = rp(side * 0.26, -0.02)
        box(name + f"_arm{side}", (ax, ay, 0.6), (0.03, 0.04, 0.2), anth, rot=(0, 0, a))
        px, py = rp(side * 0.26, 0.02)
        box(name + f"_pad{side}", (px, py, 0.7), (0.06, 0.24, 0.025), plastic_blk, bevel=0.008, rot=(0, 0, a))
    cyl(name + "_gas", (x, y, 0.28), 0.024, 0.32, chrome, segs=20)
    for k in range(5):
        b = a + k * 2 * math.pi / 5 + 0.3
        box(name + f"_leg{k}", (x + 0.15 * math.cos(b), y + 0.15 * math.sin(b), 0.08), (0.3, 0.04, 0.03), anth, rot=(0, 0, b))
        sphere(name + f"_caster{k}", (x + 0.3 * math.cos(b), y + 0.3 * math.sin(b), 0.03), 0.026, plastic_blk, subdiv=2)
    return [o for o in bpy.data.objects if o not in before]

def monitor(name, x, y, facing, scr_mat=None):
    """27-inch monitor. facing -1: screen faces -y, +1: faces +y."""
    rz = 0 if facing < 0 else math.pi
    box(name + "_panel", (x, y, 1.06), (0.62, 0.028, 0.37), plastic_blk, bevel=0.004)
    box(name + "_neck", (x, y - facing * 0.045, 0.88), (0.06, 0.03, 0.28), alu, bevel=0.004, rot=(math.radians(6) * facing, 0, 0))
    box(name + "_base", (x, y - facing * 0.06, 0.754), (0.24, 0.19, 0.012), alu, bevel=0.004)
    return plane(name + "_screen", (x, y + facing * 0.0145, 1.063), (0.598, 0.337), scr_mat or screen_off,
                 rot=(math.pi / 2, 0, rz))

def desk(name, x, y, facing):
    box(name + "_top", (x, y, 0.735), (1.6, 0.8, 0.026), lam, bevel=0.003)
    box(name + "_edge", (x, y - facing * 0.399, 0.735), (1.6, 0.004, 0.026), oak, bevel=0)
    for sx in (-0.74, 0.74):
        box(name + f"_leg{sx}", (x + sx, y, 0.36), (0.06, 0.06, 0.72), anth, bevel=0.004)
        box(name + f"_foot{sx}", (x + sx, y, 0.015), (0.07, 0.72, 0.03), anth, bevel=0.004)
    box(name + "_beam", (x, y + facing * 0.3, 0.68), (1.42, 0.05, 0.04), anth)

def drop(objs):
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)

def place_prop(make, keep_clear, tries=12):
    """Create a desk prop at random spots until it touches no other prop; skip it if none fits."""
    for _ in range(tries):
        objs = make()
        if not overlaps(objs, keep_clear):
            keep_clear += objs
            return objs
        drop(objs)
    return []

def dress_desk(nm, x, yc, facing):
    """Keyboard, laptop, mug, bottle, paper on one desk, none of them cutting into each other or the monitor."""
    clear = [o for o in bpy.data.objects if o.name.startswith(nm + "_mon")]
    r = random.random()
    if r < 0.55:
        place_prop(lambda: [box(nm + "_keyboard", (x + random.uniform(-0.05, 0.05), yc + facing * 0.12, 0.7565), (0.44, 0.13, 0.016),
                                keys, bevel=0.003, rot=(0, 0, random.uniform(-0.05, 0.05)))], clear)
    if r > 0.35:
        place_prop(lambda: [box(nm + "_laptop", (x + random.choice([-0.48, 0.48]), yc + facing * random.uniform(0.0, 0.15), 0.756),
                                (0.32, 0.22, 0.016), alu, bevel=0.004, rot=(0, 0, random.uniform(-0.3, 0.3)))], clear)
    if random.random() < 0.45:
        place_prop(lambda: mug(nm + "_mug", x + random.uniform(-0.7, 0.7), yc + random.uniform(-0.25, 0.25), 0.7485,
                               random.choice([ceramic, ceramic2]), coffee if random.random() < 0.5 else None,
                               yaw=random.uniform(0, 2 * math.pi)), clear)
    if random.random() < 0.25:
        place_prop(lambda: [cyl(nm + "_bottle", (x + random.uniform(-0.7, 0.7), yc + random.uniform(-0.25, 0.25), 0.868), 0.035, 0.24,
                                bottle, segs=32, bevel=0.01)], clear)
    if random.random() < 0.35:
        place_prop(lambda: [box(nm + "_paper", (x + random.uniform(-0.6, 0.6), yc + facing * random.uniform(0.0, 0.18), 0.7495),
                                (0.21, 0.297, 0.003), paper, bevel=0, rot=(0, 0, random.uniform(-0.4, 0.4)))], clear)

# bench islands perpendicular to the window; target = island 1, right side, window desk, south row
islands_y = [-6.0, -1.5, 3.0]
xs_right = [1.8, 3.4, 5.0]
xs_left = [-6.6, -5.0, -3.4]
chair_specs = []
lock_mat = image_emit("lockscreen", os.path.join(UI, "lockscreen.png"), strength=16.0 if CAM == "A" else 1.6)
for iy, cy in enumerate(islands_y):
    for side, xs in (("R", xs_right), ("L", xs_left)):
        box(f"divider_{side}{iy}", ((xs[0] + xs[-1]) / 2, cy, 0.928), (4.8, 0.03, 0.36), felt, bevel=0.01)
        for ix, x in enumerate(xs):
            for facing, dy in ((-1, -0.4), (1, 0.4)):
                nm = f"desk_{side}{iy}{ix}{'S' if facing < 0 else 'N'}"
                target = side == "R" and iy == 1 and ix == 2 and facing < 0
                desk(nm, x, cy + dy, facing)
                monitor(nm + "_mon", x, cy + facing * 0.17, facing, lock_mat if target else None)
                if target:
                    continue
                chair_specs.append((nm + "_chair", x + random.uniform(-0.25, 0.25), cy + dy + facing * random.uniform(0.62, 0.95),
                                    (0 if facing < 0 else 180) + random.uniform(-30, 30), facing))
                dress_desk(nm, x, cy + dy, facing)

# window-side plants and a lounge sofa
for k, y in enumerate([-9.5, -4.0, 0.6, 5.2, 7.6]):
    snake_plant(f"plant_{k}", 6.6, y, h=random.uniform(0.75, 1.0), s=random.uniform(0.95, 1.15), pot_m=potm, soil_m=soil)
box("sofa_seat", (6.4, -8.0, 0.25), (0.9, 2.0, 0.42), felt2, bevel=0.04, segs=4)
box("sofa_back", (6.85, -8.0, 0.55), (0.25, 2.0, 0.6), felt2, bevel=0.05, segs=4)
for k in (-1, 1):
    box(f"sofa_arm{k}", (6.4, -8.0 + k * 0.95, 0.4), (0.9, 0.14, 0.45), felt2, bevel=0.04, segs=4)

# ---------------------------------------------------------------- target desk details
TX, TY = 5.0, -1.9          # desk centre
MON_Y = -1.67               # monitor panel centre (screen front at MON_Y - 0.0145)
box("t_keyboard", (TX - 0.02, TY - 0.17, 0.7565), (0.44, 0.13, 0.016), keys, bevel=0.003, rot=(0, 0, 0.02))
sphere("t_mouse", (TX + 0.33, TY - 0.2, 0.7695), 0.03, plastic_blk, scale=(1.0, 1.7, 0.6))
box("t_mousepad", (TX + 0.33, TY - 0.19, 0.7495), (0.24, 0.2, 0.003), felt2, bevel=0)
mug("t_mug", TX + 0.43, TY + 0.02, 0.7485, ceramic, coffee, r=0.043, yaw=math.radians(20))
cyl("t_coffee", (TX + 0.43, TY + 0.02, 0.84), 0.038, 0.002, mat("coffee", (0.05, 0.025, 0.012), 0.05), segs=32)
box("t_notebook", (TX - 0.5, TY + 0.1, 0.754), (0.15, 0.21, 0.012), mat("notebook", (0.08, 0.1, 0.14), 0.6), bevel=0.002, rot=(0, 0, 0.25))
cyl("t_pen", (TX - 0.461, TY + 0.11, 0.7646), 0.0045, 0.14, mat("pen", (0.6, 0.62, 0.65), 0.25, 1.0), rot=(math.pi / 2, 0, 0.25), segs=12)  # lies on the notebook
snake_plant("t_plant", TX + 0.75, TY + 0.3, z0=0.748, h=0.32, s=0.42, pot_m=potm, soil_m=soil, n=9)
# the sticky note with the password, half on the bezel, half over the screen edge
pz, px = 1.13, TX + 0.28
box("t_note", (px, MON_Y - 0.0152, pz), (0.076, 0.0008, 0.076), postit, bevel=0, rot=(0, math.radians(-4), 0))
text("t_note_l1", "password:", (px - 0.004, MON_Y - 0.0158, pz + 0.018), 0.0125, ink, font=HAND,
     rot=(math.pi / 2, math.radians(-4), 0))
text("t_note_l2", "Maple2026!", (px - 0.002, MON_Y - 0.0158, pz - 0.008), 0.0145, ink, font=HAND,
     rot=(math.pi / 2, math.radians(-4), 0))
box("t_note2", (TX - 0.27, MON_Y - 0.0152, 0.905), (0.076, 0.0008, 0.06), postit_pink, bevel=0, rot=(0, math.radians(3), 0))
text("t_note2_l1", "standup 9:30", (TX - 0.27, MON_Y - 0.0158, 0.905), 0.011, ink, font=HAND, rot=(math.pi / 2, math.radians(3), 0))
if CAM == "A":
    chair_specs.append(("t_chair", TX - 0.15, TY - 0.85, 15, -1))

# chairs go in last: each one slides back from its desk until it touches nothing
SKIP = ("floor", "ceiling", "ground_out", "tree_", "far_building", "window_glass", "partition_glass", "mr_", "light_panel")
statics = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith(SKIP)]
for nm, x, y, yaw, facing in chair_specs:
    parts = chair(nm, x, y, yaw)
    push_free(parts, statics, (0, facing, 0))
    statics += parts

# ---------------------------------------------------------------- the stairwell behind the door (built after the chairs: nothing there to collide with)
SW = flood.build(STATE, DX, Y0, wallm)

# ---------------------------------------------------------------- light: late afternoon sun through the glazing
SUN_DIR = (-0.72, -0.5, -0.27)
sky_for_sun(SUN_DIR, strength=1.0)
sun("sun", SUN_DIR, energy=6.5, angle=0.6)
area_light("window_portal", (X1 - 0.05, (Y0 + Y1) / 2, Z1 / 2), (Y1 - Y0, Z1), 0, rot=(0, math.radians(-90), 0), portal=True)

# ---------------------------------------------------------------- cameras
if CAM == "A":
    cam = camera("camA", (0.25, -7.6, 1.68), (3.9, -1.0, 1.0), lens=27); exposure = 0.25
elif CAM == "E":
    cam = camera("camE", (TX + 0.235, MON_Y - 0.205, 1.165), (TX + 0.27, MON_Y - 0.015, 1.13), lens=50); exposure = 0.35
elif CAM == "P1":     # treading water, eye a hand's width above the surface, head tilted
    cam = camera("camP1", (DX - 0.95, SW["SY1"] - 3.9, flood.WATER_Z + 0.15), (DX + 0.05, Y0 - 0.2, 0.95), lens=22); exposure = -0.5
    q = cam.rotation_euler.to_quaternion() @ Quaternion((0, 0, 1), math.radians(-5))
    cam.rotation_euler = q.to_euler()
elif CAM == "P2":     # standing chest-deep on the landing, looking at the push bar and the vision panel
    cam = camera("camP2", (DX - 0.3, Y0 - 0.2 - 1.35, 1.6), (DX + 0.05, Y0 - 0.2, 1.05), lens=24); exposure = 0.3
elif CAM == "P3":     # the door gives way: the stairwell empties into the office
    cam = camera("camP3", (DX - 0.3, Y0 - 0.2 - 1.6, 1.55), (DX + 0.1, Y0 + 0.9, 0.5), lens=24); exposure = 0.2
else:
    cam = camera("camB", (TX + 0.07, TY - 0.98, 1.17), (TX + 0.07, MON_Y, 0.99), lens=30); exposure = 0.35
render_setup(W, H, SPP, exposure=exposure)
if "border" in args:          # re-render one region only: border=x0,y0,x1,y1 in image coordinates (0..1, top left origin)
    bx0, by0, bx1, by1 = map(float, args["border"].split(","))
    rs = bpy.context.scene.render
    rs.use_border = True; rs.use_crop_to_border = False
    rs.border_min_x, rs.border_max_x, rs.border_min_y, rs.border_max_y = bx0, bx1, 1 - by1, 1 - by0

# screen corners in image space, for aligning the HTML screen UI (CSS matrix3d / drei Html)
sx, sz, ys = 0.299, 0.1685, MON_Y - 0.0146
corners = [(TX - sx, ys, 1.063 + sz), (TX + sx, ys, 1.063 + sz), (TX + sx, ys, 1.063 - sz), (TX - sx, ys, 1.063 - sz)]
json.dump(project(cam, corners), open(os.path.join(RENDERS, f"office{CAM}_screen.json"), "w"))
if CAM.startswith("P"):    # anchor points for the HUD overlays (door, push bar, signs) in normalized image space
    pts = {"door_center": (DX, Y0 - 0.2, 1.05), "door_top": (DX, Y0 - 0.2, DH), "pushbar_l": (DX - 0.37, Y0 - 0.32, 1.0),
           "pushbar_r": (DX + 0.43, Y0 - 0.32, 1.0), "vision_panel": (DX + 0.22, Y0 - 0.2, 1.52), "exit_sign": (DX, Y0 - 0.28, DH + 0.3),
           "floor_sign": (DX + DW / 2 + 0.55, Y0 - 0.22, 1.62), "threshold": (DX, Y0 - 0.1, 0.3)}
    json.dump(dict(zip(pts, project(cam, list(pts.values())))), open(os.path.join(RENDERS, f"office{CAM}_points.json"), "w"))
render(OUT, cam)

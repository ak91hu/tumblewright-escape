"""Room 2 – meeting room with the 10 x 7 robot obstacle course (overview camera used by /robot/).
    bvenv/bin/python scenes/scene_meeting.py -- w=1920 h=1080 spp=96
"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

args = cli_args()
W = int(args.get("w", 640)); H = int(args.get("h", 360)); SPP = int(args.get("spp", 16))
OUT = args.get("out", os.path.join(RENDERS, "meeting.png"))
random.seed(11)
reset()

carpet = tiles("carpet", (0.16, 0.165, 0.175), (0.135, 0.14, 0.15), (0.09, 0.095, 0.1), size=0.5, rough=0.95,
               scale_noise=260, bump=0.35, mortar=0.002)
wallm = noisy("wall", (0.80, 0.79, 0.76), (0.76, 0.75, 0.72), rough=0.85, scale=6, bump=0.02)
accent_wall = noisy("wall_accent", (0.17, 0.24, 0.23), (0.15, 0.21, 0.20), rough=0.9, scale=8, bump=0.03)
ceil = tiles("ceiling", (0.86, 0.86, 0.85), (0.84, 0.84, 0.83), (0.5, 0.5, 0.5), size=0.6, rough=0.9,
             scale_noise=300, bump=0.05, mortar=0.006)
oak = wood("oak", (0.55, 0.38, 0.22), (0.40, 0.25, 0.13))
anth = mat("anthracite", (0.045, 0.047, 0.05), 0.45, 0.6)
alu = mat("alu", (0.62, 0.63, 0.65), 0.35, 1.0)
chrome = mat("chrome", (0.9, 0.9, 0.9), 0.12, 1.0)
plastic_blk = noisy("plastic_black", (0.018, 0.018, 0.02), (0.025, 0.025, 0.027), rough=0.42, scale=400, bump=0.02)
fabric = noisy("fabric_blue", (0.05, 0.06, 0.075), (0.08, 0.09, 0.11), rough=0.95, scale=900, bump=0.3, detail=4)
tape = noisy("masking_tape", (0.86, 0.86, 0.82), (0.78, 0.78, 0.74), rough=0.6, scale=600, bump=0.05)
tape_goal = mat("tape_goal", (0.85, 0.55, 0.08), 0.6)
cardboard = noisy("cardboard", (0.48, 0.33, 0.19), (0.40, 0.27, 0.15), rough=0.9, scale=120, bump=0.12)
box_tape = mat("box_tape", (0.55, 0.42, 0.25), 0.3)
robot_shell = noisy("robot_shell", (0.86, 0.87, 0.88), (0.82, 0.83, 0.84), rough=0.28, scale=300, bump=0.01, rough2=0.4)
robot_dark = mat("robot_dark", (0.03, 0.03, 0.035), 0.35)
robot_face = mat("robot_face", (0.005, 0.005, 0.008), 0.05, spec=0.7)
eye = mat("robot_eye", (0, 0, 0), 0.4, emit=(0.35, 0.8, 1.0), emit_str=9)
led = mat("robot_led", (0, 0, 0), 0.4, emit=(0.2, 0.55, 1.0), emit_str=12)
rubber = noisy("rubber", (0.02, 0.02, 0.02), (0.035, 0.035, 0.035), rough=0.85, scale=200, bump=0.1)
potm = noisy("pot", (0.80, 0.79, 0.76), (0.76, 0.75, 0.72), rough=0.5, scale=60, bump=0.03)
soil = noisy("soil", (0.06, 0.045, 0.035), (0.03, 0.025, 0.02), rough=1.0, scale=80, bump=0.6)
board = mat("whiteboard", (0.9, 0.9, 0.9), 0.08, coat=0.6)
paper = noisy("paper", (0.9, 0.9, 0.88), (0.86, 0.86, 0.84), rough=0.8, scale=200, bump=0.05)
bark = noisy("bark", (0.10, 0.085, 0.07), (0.05, 0.045, 0.04), rough=0.95, scale=30, bump=0.8)
leaves = leaf_mat("leaf_out", (0.10, 0.17, 0.04), (0.30, 0.32, 0.08))
grass = noisy("grass_out", (0.12, 0.17, 0.07), (0.20, 0.22, 0.10), rough=1.0, scale=3)
glass = thin_glass("glass", tint=(0.93, 0.97, 0.96))
ink = mat("marker_ink", (0.04, 0.1, 0.4), 0.5)
HAND = os.path.join(FONTS, "Caveat.ttf")

# ---------------------------------------------------------------- room 8 x 6 x 2.8 m
RX, RY, RZ = 8.0, 6.0, 2.8
plane("floor", (RX / 2, RY / 2, 0), (RX, RY), carpet)
plane("ceiling", (RX / 2, RY / 2, RZ), (RX, RY), ceil, rot=(math.pi, 0, 0))
box("wall_back", (RX / 2, RY + 0.1, RZ / 2), (RX, 0.2, RZ), accent_wall, bevel=0)
box("wall_left", (-0.1, RY / 2, RZ / 2), (0.2, RY, RZ), wallm, bevel=0)
plane("front_glass", (RX / 2, 0, RZ / 2), (RX, RZ), glass, rot=(math.pi / 2, 0, 0))
for i in range(7):
    box(f"window_mullion_{i}", (RX, i * 1.0, RZ / 2), (0.12, 0.06, RZ), anth, bevel=0.003)
box("window_transom", (RX, RY / 2, 0.05), (0.14, RY, 0.1), anth)
plane("window_glass", (RX, RY / 2, RZ / 2), (RY, RZ), glass, rot=(math.pi / 2, 0, math.pi / 2))
box("skirting_back", (RX / 2, RY - 0.005, 0.04), (RX, 0.01, 0.08), anth, bevel=0)

plane("ground_out", (0, 0, -12.0), (3000, 3000), grass)
for k in range(10):
    hh = random.uniform(13, 17)
    tree(f"tree_{k}", random.uniform(14, 30), random.uniform(-20, 26), hh, hh * 0.38, leaves, bark,
         n_leaves=6000, seed=k + 21, leaf_size=0.2, z=-12.0)

# ---------------------------------------------------------------- course: 10 x 7 cells of 0.5 m, start (0,0), goal (9,6)
CX0, CY0, CS = 1.5, 1.25, 0.5
def cell(i, j):
    return (CX0 + CS * (i + 0.5), CY0 + CS * (j + 0.5))
for i in range(11):
    box(f"tape_x_{i}", (CX0 + i * CS, CY0 + 1.75, 0.0006), (0.025, 3.5, 0.0012), tape, bevel=0)
for j in range(8):
    box(f"tape_y_{j}", (CX0 + 2.5, CY0 + j * CS, 0.0007), (5.0, 0.025, 0.0012), tape, bevel=0)
gx, gy = cell(9, 6)
for k, (dx, dy, sx, sy) in enumerate([(0, -0.23, 0.46, 0.02), (0, 0.23, 0.46, 0.02), (-0.23, 0, 0.02, 0.46), (0.23, 0, 0.02, 0.46)]):
    box(f"goal_tape_{k}", (gx + dx, gy + dy, 0.0009), (sx, sy, 0.0014), tape_goal, bevel=0)
sx0, sy0 = cell(0, 0)
text("start_label", "START", (sx0, CY0 - 0.1, 0.0012), 0.07, tape)

def carton(name, i, j):
    """A carton that stays inside its 0.5 m cell (max footprint 0.47 m incl. rotation)."""
    x, y = cell(i, j)
    h = random.uniform(0.32, 0.48); s = random.uniform(0.36, 0.42)
    b = box(name, (x + random.uniform(-0.015, 0.015), y + random.uniform(-0.015, 0.015), h / 2), (s, s * random.uniform(0.88, 1.0), h),
            cardboard, bevel=0.006, rot=(0, 0, random.uniform(-0.05, 0.05)))
    box(name + "_tape", (b.location.x, b.location.y, h + 0.0008), (0.05, s * 0.98, 0.0016), box_tape, bevel=0, rot=b.rotation_euler)
    return h

def chair(name, x, y, face_deg):
    """Office chair; returns its parts so it can be collision-checked and moved as one."""
    before = set(bpy.data.objects)
    a = math.radians(face_deg)
    def rp(dx, dy):
        return (x + dx * math.cos(a) - dy * math.sin(a), y + dx * math.sin(a) + dy * math.cos(a))
    box(name + "_seat", (*rp(0, 0), 0.47), (0.46, 0.44, 0.07), fabric, bevel=0.025, rot=(0, 0, a), segs=3)
    bx, by = rp(0, -0.24)
    box(name + "_back", (bx, by, 0.82), (0.44, 0.05, 0.5), fabric, bevel=0.022, rot=(math.radians(-8), 0, a), segs=3)
    cyl(name + "_gas", (x, y, 0.27), 0.024, 0.32, chrome, segs=20)
    for k in range(5):
        b = a + k * 2 * math.pi / 5 + 0.3
        box(name + f"_leg{k}", (x + 0.15 * math.cos(b), y + 0.15 * math.sin(b), 0.08), (0.3, 0.04, 0.03), anth, rot=(0, 0, b))
        sphere(name + f"_caster{k}", (x + 0.3 * math.cos(b), y + 0.3 * math.sin(b), 0.03), 0.026, plastic_blk, subdiv=2)
    return [o for o in bpy.data.objects if o not in before]

blocked = []
heights = {}
for (i, j) in [(2, 0), (2, 1), (2, 2), (4, 4), (4, 5), (4, 6), (6, 1), (6, 2), (6, 3), (8, 4), (8, 5), (0, 3)]:
    heights[(i, j)] = carton(f"carton_{i}_{j}", i, j); blocked.append((i, j))
x, y = cell(6, 2)
box("carton_stacked", (x, y, heights[(6, 2)] + 0.13 + 0.0016), (0.3, 0.28, 0.26), cardboard, bevel=0.006, rot=(0, 0, 0.3))
x, y = cell(3, 5); snake_plant("obstacle_plant", x, y, h=0.95, s=1.0, pot_m=potm, soil_m=soil); blocked.append((3, 5))
fx, fy = cell(7, 0)
box("flipchart_board", (fx, fy + 0.05, 1.15), (0.68, 0.025, 0.95), board, bevel=0.005, rot=(math.radians(-12), 0, 0))
box("flipchart_paper", (fx, fy + 0.033, 1.15), (0.62, 0.004, 0.85), paper, bevel=0, rot=(math.radians(-12), 0, 0))
for k, dx in enumerate((-0.28, 0.28)):
    box(f"flipchart_leg{k}", (fx + dx, fy + 0.1, 0.75), (0.025, 0.025, 1.5), alu, rot=(math.radians(-12), 0, 0))
box("flipchart_leg_back", (fx, fy - 0.15, 0.7), (0.025, 0.025, 1.45), alu, rot=(math.radians(18), 0, 0))
blocked.append((7, 0))
x, y = cell(5, 6); cyl("paper_bin", (x, y, 0.17), 0.14, 0.34, mat("bin_metal", (0.25, 0.27, 0.3), 0.5, 0.8), segs=40, r2=0.12); blocked.append((5, 6))
x, y = cell(7, 5)
drum_red = mat("drum_red", (0.55, 0.06, 0.04), 0.5)
cyl("cable_drum_a", (x - 0.1, y, 0.17), 0.17, 0.02, drum_red, rot=(0, math.pi / 2, 0), segs=40)
cyl("cable_drum_b", (x + 0.1, y, 0.17), 0.17, 0.02, drum_red, rot=(0, math.pi / 2, 0), segs=40)
cyl("cable_drum_core", (x, y, 0.17), 0.11, 0.2, mat("cable", (0.08, 0.08, 0.09), 0.6), rot=(0, math.pi / 2, 0), segs=40)
blocked.append((7, 5))

def obstacle_chair(name, i, j, yaw):
    """A chair standing on cell (i, j); turned in 15 degree steps until it cuts into nothing around it."""
    x, y = cell(i, j)
    others = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith(("floor", "tape", "goal_tape", "ground_out", "tree_"))]
    parts = chair(name, x, y, yaw)
    for _ in range(24):
        if not overlaps(parts, others):
            return parts
        rotate_group(parts, (x, y, 0), math.radians(15))
    raise RuntimeError(name + " does not fit its cell")
obstacle_chair("obstacle_chair_1", 5, 2, 140); blocked.append((5, 2))
obstacle_chair("obstacle_chair_2", 1, 5, -60); blocked.append((1, 5))

# key cabinet on the goal cell
box("key_cabinet", (gx, gy + 0.05, 0.22), (0.34, 0.24, 0.44), anth, bevel=0.01)
box("key_keypad", (gx + 0.08, gy - 0.072, 0.3), (0.08, 0.004, 0.1), plastic_blk, bevel=0.002)
sphere("key_led", (gx + 0.08, gy - 0.075, 0.37), 0.008, mat("led_red", (0, 0, 0), 0.4, emit=(1, 0.1, 0.05), emit_str=20), subdiv=2)

# the robot on the start cell, facing north (+y)
rx, ry = cell(0, 0)
cyl("robot_base", (rx, ry, 0.1), 0.19, 0.16, robot_shell, segs=48, bevel=0.02)
cyl("robot_bumper", (rx, ry, 0.05), 0.195, 0.06, rubber, segs=48)
cyl("robot_led_ring", (rx, ry, 0.185), 0.192, 0.012, led, segs=48)
cyl("robot_body", (rx, ry, 0.36), 0.15, 0.34, robot_shell, segs=48, r2=0.12, bevel=0.01)
cyl("robot_neck", (rx, ry, 0.56), 0.04, 0.08, robot_dark, segs=24)
box("robot_head", (rx, ry, 0.66), (0.27, 0.2, 0.17), robot_shell, bevel=0.05, segs=5)
box("robot_face", (rx, ry + 0.095, 0.66), (0.2, 0.02, 0.11), robot_face, bevel=0.012, segs=3)
for s in (-1, 1):
    box(f"robot_eye{s}", (rx + s * 0.045, ry + 0.106, 0.67), (0.035, 0.002, 0.03), eye, bevel=0.006, segs=3)
box("robot_tray", (rx, ry + 0.02, 0.48), (0.2, 0.16, 0.012), robot_dark, bevel=0.004)

# meeting table pushed to the back wall
box("table_top", (4.0, 5.35, 0.73), (3.0, 1.0, 0.04), oak, bevel=0.008)
for dx in (-1.2, 1.2):
    box(f"table_leg{dx}", (4.0 + dx, 5.35, 0.36), (0.08, 0.8, 0.72), anth)
table_parts = [o for o in bpy.data.objects if o.name.startswith("table_")]
for k, x in enumerate([2.9, 3.6, 4.4, 5.1]):
    parts = chair(f"table_chair_{k}", x, 4.6, random.uniform(-10, 10))
    push_free(parts, table_parts, (0, -1, 0))
    table_parts += parts
# wall TV showing the embedded /robot/ panel
box("tv_frame", (4.0, RY - 0.03, 1.62), (1.46, 0.04, 0.84), plastic_blk, bevel=0.004)
plane("tv_screen", (4.0, RY - 0.052, 1.62), (1.43, 0.805), image_emit("tv_panel", os.path.join(UI, "tvpanel.png"), 1.8),
      rot=(math.pi / 2, 0, math.pi))
box("video_bar", (4.0, RY - 0.06, 1.12), (0.6, 0.08, 0.06), plastic_blk, bevel=0.01)
# whiteboard with the robot API cheat sheet
box("whiteboard", (0.02, 3.2, 1.45), (0.02, 2.0, 1.1), board, bevel=0.004)
for k, line in enumerate(["robot API", "forward()", "turnLeft() / turnRight()", "sense() -> front / left / right", "atGoal()"]):
    text(f"whiteboard_line_{k}", line, (0.033, 2.4, 1.85 - k * 0.17), 0.11 if k == 0 else 0.085, ink, font=HAND,
         rot=(math.pi / 2, 0, -math.pi / 2), align='LEFT')

# downlights + late afternoon sun through the window
dl_m = mat("downlight", (1, 1, 1), 0.5, emit=(1, 0.95, 0.88), emit_str=6)
for k, (x, y) in enumerate([(2, 2), (4, 2), (6, 2), (2, 4), (4, 4), (6, 4)]):
    d = cyl(f"downlight_{k}", (x, y, RZ - 0.002), 0.08, 0.004, dl_m, segs=32)
    d.visible_diffuse = False; d.visible_shadow = False
    point(f"downlight_lamp_{k}", (x, y, RZ - 0.05), 45, (1.0, 0.93, 0.84), radius=0.06)
SUN_DIR = (-0.8, -0.35, -0.24)
sky_for_sun(SUN_DIR, strength=1.0)
sun("sun", SUN_DIR, energy=6.5, angle=0.6)
area_light("window_portal", (RX - 0.05, RY / 2, RZ / 2), (RY, RZ), 0, rot=(0, math.radians(-90), 0), portal=True)

cam = camera("camC", (0.4, 0.15, 2.6), (3.9, 2.9, 0.0), lens=18)
render_setup(W, H, SPP, exposure=0.35)
json.dump({"blocked": blocked, "start": [0, 0], "goal": [9, 6]}, open(os.path.join(RENDERS, "meeting_layout.json"), "w"))
render(OUT, cam)

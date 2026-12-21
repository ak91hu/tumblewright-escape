"""Photographic finish for the renders (OpenCV, uint8): faint highlight glow, slight warmth, light vignette and a
mild unsharp mask. No grain, no blur: every object must stay crisp.
Writes canvas-ready JPGs to assets/.  Usage: python3 post.py A B C D E P
"""
import os, sys
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.abspath(__file__))
R, O = os.path.join(ROOT, "renders"), os.path.join(ROOT, "assets")
os.makedirs(O, exist_ok=True)

def vignette(w, h, strength):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2) / 1.414
    m = 1.0 - strength * np.clip(d, 0, 1) ** 2.2
    return cv2.merge([m, m, m])

def finish(img, bloom=0.1, thr=245, vig=0.12, warm=0, sharpen=0.35):
    h, w = img.shape[:2]
    small = cv2.resize(img, (w // 4, h // 4), interpolation=cv2.INTER_AREA)       # glow only on light sources
    mask = cv2.threshold(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), thr, 255, cv2.THRESH_BINARY)[1]
    glow = cv2.GaussianBlur(cv2.bitwise_and(small, small, mask=mask), (0, 0), 6)
    img = cv2.addWeighted(img, 1.0, cv2.resize(glow, (w, h), interpolation=cv2.INTER_LINEAR), bloom, 0)
    if warm:
        b, g, r = cv2.split(img)
        img = cv2.merge([cv2.subtract(b, warm // 2), g, cv2.add(r, warm)])
    img = (img.astype(np.float32) * vignette(w, h, vig)).clip(0, 255).astype(np.uint8)
    soft = cv2.GaussianBlur(img, (0, 0), 1.0)                                        # unsharp mask
    return cv2.addWeighted(img, 1.0 + sharpen, soft, -sharpen, 0)

def storm_grade(img):
    """Exit scene: desaturated charcoal-green grade with deep blacks; the bright end (fire, lightning, beacon) keeps its colour."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    lum = gray.astype(np.float32)[..., None] / 255.0
    w = 0.7 + 0.3 * np.clip((lum - 0.4) / 0.35, 0, 1)                         # saturation kept
    out = img.astype(np.float32) * w + cv2.merge([gray, gray, gray]).astype(np.float32) * (1 - w)
    shade = (1.0 - lum) ** 2
    out += shade * np.array([1.5, 5.0, -2.0], np.float32)                       # B, G, R: charcoal-green shadows
    out = (out - 5.0) * 1.035                                                   # deeper blacks
    return out.clip(0, 255).astype(np.uint8)

def save(img, name, q=95):
    cv2.imwrite(os.path.join(O, name + ".jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, q])
    print("saved", name, img.shape)

which = sys.argv[1:] or ["A", "B", "C", "D", "E", "P"]
if "A" in which:
    a = finish(cv2.imread(os.path.join(R, "officeA.png")), bloom=0.2, thr=240, warm=3)
    save(a, "officeA")
    save(cv2.convertScaleAbs(a, alpha=0.45), "officeA_journal", 88)   # dimmed but sharp backdrop behind the journal
if "B" in which:
    b = finish(cv2.imread(os.path.join(R, "officeB.png")), warm=2)                  # rendered at 2400x1350
    save(cv2.resize(b, (1920, 1080), interpolation=cv2.INTER_AREA), "officeB")
    X0, Y0, CW, CH = 331, 130, 1500, 844              # same region as before, downscaled (never upscaled) to 1440x810
    save(cv2.resize(b[Y0:Y0 + CH, X0:X0 + CW], (1440, 810), interpolation=cv2.INTER_AREA), "officeB_crop")
if "C" in which:
    save(finish(cv2.imread(os.path.join(R, "meeting.png")), warm=2), "meeting")
if "D" in which:
    save(storm_grade(finish(cv2.imread(os.path.join(R, "street.png")), bloom=0.24, thr=228, vig=0.22)), "street")
for cam, name in (("P1", "prologue_float"), ("P2", "prologue_door"), ("P3", "prologue_burst")):
    if cam in which or "P" in which:
        save(finish(cv2.imread(os.path.join(R, f"office{cam}.png")), bloom=0.16, thr=238, vig=0.2), name)
if "E" in which:
    save(finish(cv2.imread(os.path.join(R, "officeE.png")), warm=2), "officeE")

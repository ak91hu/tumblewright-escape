"""Render the HTML screen textures to PNG (needs: pip install playwright qrcode && playwright install chromium)."""
import io, os, re, qrcode, qrcode.image.svg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
UI = os.path.join(ROOT, "ui")

def qr_svg(url):
    img = qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage, box_size=10, border=0)
    buf = io.BytesIO(); img.save(buf)
    svg = buf.getvalue().decode()
    svg = svg[svg.index("<svg"):]
    return re.sub(r'width="[^"]*" height="[^"]*"', 'width="100%" height="100%"', svg, count=1)

tv = open(os.path.join(UI, "tvpanel.html"), encoding="utf-8").read()
open(os.path.join(UI, "tvpanel_filled.html"), "w", encoding="utf-8").write(
    tv.replace("{QR}", qr_svg("https://escape.example.hu/robot/?pair=K7F2QM")))

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1920, "height": 1080})
    for name, out in (("lockscreen.html", "lockscreen.png"), ("tvpanel_filled.html", "tvpanel.png")):
        page.goto("file://" + os.path.join(UI, name))
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(UI, out))
    browser.close()
print("UI textures written to", UI)

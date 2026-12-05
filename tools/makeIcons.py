"""
Render the Tug & Spool app icon from store/icon/icon.html into every size the stores need.

    python tools/makeIcons.py

Needs Microsoft Edge (headless, ships with Windows) and Pillow. Writes:
  android/app/src/main/res/mipmap-*/ic_launcher_foreground.png   adaptive icon art (108dp, transparent)
  android/app/src/main/res/mipmap-*/ic_launcher_background.png   adaptive icon background (108dp)
  android/app/src/main/res/mipmap-*/ic_launcher.png              legacy square icon (48dp, rounded)
  android/app/src/main/res/mipmap-*/ic_launcher_round.png        legacy round icon (48dp)
  store/icon/play-store-512.png                                  Google Play listing icon (512, square)
  store/icon/app-store-1024.png                                  App Store icon (1024, square, no alpha)
The adaptive XML (mipmap-anydpi-v26) must point its background at @mipmap/ic_launcher_background.
"""
import os
import shutil
import subprocess
import time
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

LANCZOS = getattr(Image, "Resampling", Image).LANCZOS

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "store" / "icon" / "icon.html"
RES = ROOT / "android" / "app" / "src" / "main" / "res"
STORE = ROOT / "store" / "icon"

# art scale per use: 0.62 keeps the adaptive foreground inside the 66dp safe circle;
# square/round icons have no launcher mask cutting into them, so the art can be bigger
SCALE_ADAPTIVE = 0.62
SCALE_SQUARE = 0.86
SCALE_ROUND = 0.8

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

EDGE_PATHS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


def edge():
    for p in EDGE_PATHS:
        if os.path.exists(p):
            return p
    sys.exit("makeIcons: Microsoft Edge not found")


def render(layer, scale, out_dir):
    """Render one 1024x1024 master PNG with Edge headless."""
    out = Path(out_dir) / ("%s_%s.png" % (layer, scale))
    url = SRC.as_uri() + "?layer=%s&scale=%s" % (layer, scale)
    profile = Path(out_dir) / "edge-profile"
    cmd = [
        edge(), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
        "--force-device-scale-factor=1", "--default-background-color=00000000",
        "--window-size=1024,1024", "--user-data-dir=%s" % profile,
        "--virtual-time-budget=2000", "--screenshot=%s" % out, url,
    ]
    # Edge's temp files go next to the output (the system drive may be nearly full), and the
    # one-shot screenshot now and then writes nothing: try again
    env = dict(os.environ, TEMP=str(out_dir), TMP=str(out_dir))
    for attempt in range(4):
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120, env=env)
        if out.exists():
            break
        time.sleep(2)
    else:
        sys.exit("makeIcons: Edge wrote no screenshot for " + url)
    img = Image.open(out).convert("RGBA")
    if img.size != (1024, 1024):
        img = img.crop((0, 0, 1024, 1024))
    return img


def mask(img, kind):
    """Cut a rounded-square or circle out of a square image (supersampled edge)."""
    n = img.size[0]
    big = n * 4
    m = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(m)
    if kind == "circle":
        d.ellipse((0, 0, big - 1, big - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, big - 1, big - 1), radius=int(big * 0.18), fill=255)
    m = m.resize((n, n), LANCZOS)
    out = img.copy()
    out.putalpha(Image.composite(img.getchannel("A"), Image.new("L", (n, n), 0), m))
    return out


def save(img, path, size):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.resize((size, size), LANCZOS).save(path, optimize=True)
    print("  %-70s %dx%d" % (path.relative_to(ROOT), size, size))


def main():
    tmp = tempfile.mkdtemp(dir=str(ROOT / "store" / "icon"))
    try:
        print("rendering masters with Edge...")
        fg = render("fg", SCALE_ADAPTIVE, tmp)
        bg = render("bg", 1, tmp)
        square = render("full", SCALE_SQUARE, tmp)
        roundsrc = render("full", SCALE_ROUND, tmp)
    finally:
        time.sleep(2)  # Edge may still be closing its profile
        shutil.rmtree(tmp, ignore_errors=True)

    if fg.getchannel("A").getextrema()[1] == 0:
        sys.exit("makeIcons: foreground render is empty (did the page load?)")

    print("android:")
    for name, k in DENSITIES.items():
        d = RES / ("mipmap-" + name)
        save(fg, d / "ic_launcher_foreground.png", round(108 * k))
        save(bg, d / "ic_launcher_background.png", round(108 * k))
        save(mask(square, "rounded"), d / "ic_launcher.png", round(48 * k))
        save(mask(roundsrc, "circle"), d / "ic_launcher_round.png", round(48 * k))

    print("store:")
    save(square, STORE / "play-store-512.png", 512)  # full square: Play applies its own mask
    flat = Image.new("RGB", square.size, (29, 76, 158))
    flat.paste(square, mask=square.getchannel("A"))
    STORE.mkdir(parents=True, exist_ok=True)
    flat.save(STORE / "app-store-1024.png", optimize=True)
    print("  %-70s 1024x1024" % (STORE / "app-store-1024.png").relative_to(ROOT))


if __name__ == "__main__":
    main()

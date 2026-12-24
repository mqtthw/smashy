"""Renders the store pictures from raw/ screenshots through frame.html with headless Chrome.

Works on Windows and the Mac (round 642; the menu-skin set and the Arcade-first order are the 2026-12 refresh).
Usage: python assets/store/source/render.py   (writes the finished PNGs into assets/store/)
Needs Chrome and Pillow (pip install pillow).
"""
import os
import platform
import subprocess
import tempfile
import urllib.parse
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
RAW = OUT / "raw"
CHROME = (
    "C:/Program Files/Google/Chrome/Application/chrome.exe"
    if platform.system() == "Windows"
    else "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
)


def render(name: str, w: int, h: int, shot: str, t1: str, t2: str, sub: str, top: str = "", tag: str = "", crop: int = 0,
           zoom: tuple = (), zoomtop: int = 1500, moment: str = "") -> None:
    # moment: a picture in raw/ shown as the close-up instead (the game's play screen, which fills the phone since round 1625).
    # zoom: (x, y, width, height) in screen points of the raw screenshot, shown enlarged over it.
    zsrc = ""
    if zoom:
        im = Image.open(RAW / shot)
        scale = 3 if im.width < 1500 else 2
        x, y, zw, zh = (v * scale for v in zoom)
        zsrc = f"_zoom-{shot}"
        im.crop((x, y, x + zw, y + zh)).save(RAW / zsrc)
    if moment:
        zsrc = f"_zoom-{shot}"
        Image.open(RAW / moment).convert("RGB").save(RAW / zsrc)
    # crop: screen points cut off the top of the screenshot, so a game low on the page stays in the picture
    # (the picture runs off the bottom edge). The raw shots are 3x (phone) or 2x (iPad).
    src = shot
    if crop:
        im = Image.open(RAW / shot)
        scale = 3 if im.width < 1500 else 2
        src = f"_crop-{shot}"
        im.crop((0, crop * scale, im.width, im.height)).save(RAW / src)
    qs = urllib.parse.urlencode({"w": w, "h": h, "shot": src, "t1": t1, "t2": t2, "sub": sub, "top": top, "tag": tag, "zoom": zsrc, "zoomtop": zoomtop})
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, "frame.png")
        subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
             "--allow-file-access-from-files", "--virtual-time-budget=8000", f"--window-size={w},{h}",
             f"--screenshot={png}", f"{(HERE / 'frame.html').as_uri()}?{qs}"],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        # Both stores refuse transparency: save without an alpha channel.
        Image.open(png).convert("RGB").save(OUT / f"{name}.png")
    if crop:
        os.remove(RAW / src)
    if zsrc:
        os.remove(RAW / zsrc)
    print(name)


# key, line 1, line 2 (gold), the line under it, the red tag by the logo, points cut off the top, close-up (x, y, w, h)
PHONE = [
    ("1-di", "Survive the", "kill move.", "DI survival: hold the right way and live, in Melee and Ultimate.", "Arcade", 60, "moment-1-di.png"),
    ("2-parry", "Parry on", "your phone.", "Let go of shield just before the hit, with Ultimate's real parry window.", "Arcade", 60, "moment-2-parry.png"),
    ("3-arcade", "Practice", "on the go.", "Trainers, frame data quizzes and daily puzzles. Free, no sign-in.", "Arcade", 0),
    ("4-kill", "Does it", "kill?", "A move, a percent, a stage. Plus which is faster and which is safer on shield.", "Arcade", 60, (6, 166, 428, 304)),
    ("5-new", "New to smash?", "Start here.", "Pick a character, find a local, watch the big moments.", "", 0),
    ("6-events", "Find your", "local.", "Weeklies near you, majors worldwide, brackets live.", "", 134),
    ("7-history", "500+ majors,", "since 2003.", "Winners, top 8s and all\u2011time records for every game.", "", 0),
    # A Melee combo drawn from its replay, so no streamer's camera is in the picture.
    ("8-reels", "Smash clips,", "all day.", "New combos and tournament clips every day. Just swipe.", "Reels", 172),
]
PICK = os.environ.get("PICK")  # one picture only, e.g. PICK=8-reels
for key, t1, t2, sub, tag, crop, *zoom in PHONE if os.environ.get("ONLY") not in ("tablet", "feature") else []:
    if PICK and key != PICK:
        continue
    z = zoom[0] if zoom else ()
    m = z if isinstance(z, str) else ""
    z = () if m else z
    render(f"iphone-{key}", 1320, 2868, f"iphone-{key}.png", t1, t2, sub, tag=tag, crop=crop, zoom=z, zoomtop=1720, moment=m)
    render(f"google-phone-{key}", 1320, 2640, f"iphone-{key}.png", t1, t2, sub, "960", tag=tag, crop=crop, zoom=z, zoomtop=1560, moment=m)

TABLET = [
    ("1-di", "Survive the", "kill move.", "DI survival: hold the right way and live, in Melee and Ultimate.", "Arcade", 0, (310, 925, 636, 450)),
    ("2-parry", "Parry,", "anywhere.", "Let go of shield just before the hit, with Ultimate's real parry window.", "Arcade", 0, (310, 270, 636, 390)),
    ("3-arcade", "Practice", "on the go.", "Trainers, frame data quizzes and daily puzzles. Free, no sign-in.", "Arcade", 0),
    ("4-kill", "Does it", "kill?", "A move, a percent, a stage. Plus which is faster and which is safer on shield.", "Arcade", 0, (310, 130, 636, 390)),
    ("5-new", "New to smash?", "Start here.", "Pick a character, find a local, watch the big moments.", "", 0),
    ("6-events", "Find your", "local.", "Weeklies near you, majors worldwide, brackets live.", "", 0),
    ("7-history", "500+ majors,", "since 2003.", "Winners, top 8s and all\u2011time records for every game.", "", 0),
]
for key, t1, t2, sub, tag, crop, *zoom in TABLET if not PICK and os.environ.get("ONLY") not in ("phone", "feature") else []:
    render(f"ipad-{key}", 2064, 2752, f"ipad-{key}.png", t1, t2, sub, tag=tag, crop=crop, zoom=zoom[0] if zoom else (), zoomtop=1500)

# Google Play's feature graphic: the DI survival close-up (saved as JPEG, no transparency).
if not PICK and os.environ.get("ONLY") in (None, "", "feature"):
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, "f.png")
        subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
             "--allow-file-access-from-files", "--virtual-time-budget=8000", "--window-size=1024,500",
             f"--screenshot={png}", f"{(HERE / 'feature.html').as_uri()}?shot=moment-1-di.png"],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        Image.open(png).convert("RGB").save(OUT / "google-feature-graphic-1024x500.jpg", quality=92)
    print("google-feature-graphic-1024x500")

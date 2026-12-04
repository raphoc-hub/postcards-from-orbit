"""Builds the 3D site model used by /visit ("from above" mode).

Inputs (fetched beforehand, all public and key-less, see ORBIT.md):
  parts.xml    Spanish cadastre INSPIRE WFS, BU:BuildingPart, for the core window
  core.jpg     ICGC aerial photo of the core window (2048 x 2048)
  context.jpg  ICGC aerial photo of the wide window (1024 x 1024)
  win.json     the two windows and the window of the generated "after" picture
Plus the generated top-down "after" picture and one generated 360-degree view (for the sky).

  hall.jpg     ICGC aerial photo of the window of the "after" picture alone (2048 x 2048), for close-ups

Outputs, into public/orbit/visit/: twin.json, twin-today.jpg, twin-after.jpg, twin-context.jpg, twin-sky.jpg,
twin-haze.png, twin-light.png (shadows and shading, worked out here once because the sun does not move),
twin-detail-today.jpg, twin-detail-after.jpg

Run:  python tools/build_twin.py <folder with the inputs> <project folder> [<output folder inside the project>]
The output folder defaults to public/orbit/visit (the first site). Another site goes in a folder of its own,
for example public/orbit/visit/61613G2DF2766A. The generated top-down picture is read from after.png in the
inputs folder when it is there. Needs numpy, Pillow and scipy. Nothing is fetched here.
"""
import json, math, re, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

src, proj = Path(sys.argv[1]), Path(sys.argv[2])
first = proj / "public/orbit/visit"
out = proj / sys.argv[3] if len(sys.argv) > 3 else first
out.mkdir(parents=True, exist_ok=True)
after_file = src / "after.png" if (src / "after.png").exists() else proj / "docs/evidence/site-after-topdown.png"
w = json.loads((src / "win.json").read_text())
lat0, lon0, mlat, mlon, half, ctx = w["lat0"], w["lon0"], w["mlat"], w["mlon"], w["half"], w["ctx"]

def local(lon, lat):
    """Metres east (x) and south (z) of the middle of the window."""
    return ((lon - lon0) * mlon, -(lat - lat0) * mlat)

# ---------- building parts ----------
xml = (src / "parts.xml").read_text(encoding="latin1")
def ring(txt):
    v = [float(t) for t in re.search(r"<gml:posList[^>]*>([^<]+)", txt).group(1).split()]
    return [local(v[i + 1], v[i]) for i in range(0, len(v), 2)]  # the register writes lat lon

def area2(r):
    return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r)))

def clean(r):
    """Round to the centimetre first, then drop repeated corners, so no wall is left with no length."""
    r = [(round(x, 2), round(z, 2)) for x, z in r]
    o = []
    for p in r:
        if not o or math.dist(o[-1], p) > 0.05: o.append(p)
    while len(o) > 1 and math.dist(o[0], o[-1]) <= 0.05: o.pop()
    return o

def cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

def inside(p, a, b, c):
    d1, d2, d3 = cross(a, b, p), cross(b, c, p), cross(c, a, p)
    return not ((d1 < 0 or d2 < 0 or d3 < 0) and (d1 > 0 or d2 > 0 or d3 > 0))

def earclip(r):
    """Triangles (index triples) of a simple polygon given counter-clockwise in (x, z)."""
    idx, tris, guard = list(range(len(r))), [], 0
    while len(idx) > 3 and guard < 10000:
        guard += 1
        n, done = len(idx), False
        for k in range(n):
            i, j, l = idx[(k - 1) % n], idx[k], idx[(k + 1) % n]
            a, b, c = r[i], r[j], r[l]
            if cross(a, b, c) <= 1e-9: continue
            if any(inside(r[m], a, b, c) for m in idx if m not in (i, j, l) and math.dist(r[m], a) > 1e-6 and math.dist(r[m], b) > 1e-6 and math.dist(r[m], c) > 1e-6): continue
            tris.append((i, j, l)); idx.pop(k); done = True
            break
        if not done:  # a sliver or a repeated point: drop the flattest corner and go on
            k = min(range(n), key=lambda k: abs(cross(r[idx[(k - 1) % n]], r[idx[k]], r[idx[(k + 1) % n]])))
            idx.pop(k)
    if len(idx) == 3: tris.append(tuple(idx))
    return tris

def height(floors, area):
    """Heights are not in the register. One-floor halls are tall; other floors are about 3.4 m."""
    if floors <= 1: return 8.5 if area > 800 else 4.5
    return round(3.4 * floors + 1.0, 1)

parts, bad = [], []
for m in re.finditer(r"<bu-ext2d:BuildingPart\b[^>]*>([\s\S]*?)</bu-ext2d:BuildingPart>", xml):
    body = m.group(1)
    pid = re.search(r"<base:localId>([^<]+)", body).group(1)
    floors = int(re.search(r"<bu-ext2d:numberOfFloorsAboveGround>(\d+)", body).group(1))
    for p in re.finditer(r"<gml:PolygonPatch\b[^>]*>([\s\S]*?)</gml:PolygonPatch>", body):
        r = clean(ring(re.search(r"<gml:exterior>([\s\S]*?)</gml:exterior>", p.group(1)).group(1)))
        if len(r) < 3: continue
        if area2(r) < 0: r = r[::-1]  # counter-clockwise in (x, z)
        a = abs(area2(r)) / 2
        if a < 12: continue  # sheds and slivers add nothing from the air
        tris = earclip(r)
        got = sum(abs(cross(r[i], r[j], r[l])) / 2 for i, j, l in tris)
        if abs(got - a) > 0.01 * a + 0.5: bad.append((pid, round(a), round(got)))
        parts.append({"id": pid, "floors": floors, "h": height(floors, a), "area": round(a), "ring": [[round(x, 2), round(z, 2)] for x, z in r], "tris": [i for t in tris for i in t]})
print(f"{len(parts)} parts, {sum(len(p['ring']) for p in parts)} corners, {sum(len(p['tris']) for p in parts) // 3} roof triangles; triangulation off by more than 1% on: {bad or 'none'}")

# ---------- pictures ----------
core = Image.open(src / "core.jpg").convert("RGB")
W = core.size[0]
hall = w["hall"]
c = w["core"]
x0 = (hall["minLon"] - c["minLon"]) / (c["maxLon"] - c["minLon"]) * W
x1 = (hall["maxLon"] - c["minLon"]) / (c["maxLon"] - c["minLon"]) * W
y0 = (c["maxLat"] - hall["maxLat"]) / (c["maxLat"] - c["minLat"]) * W
y1 = (c["maxLat"] - hall["minLat"]) / (c["maxLat"] - c["minLat"]) * W
bx = (round(x0), round(y0), round(x1), round(y1))
after_src = Image.open(after_file).convert("RGB").resize((bx[2] - bx[0], bx[3] - bx[1]), Image.LANCZOS)
# Feather the edge of the generated picture so it sits in the real photo without a hard frame.
f = 46
mask = Image.new("L", after_src.size, 0)
mask.paste(255, (f, f, after_src.size[0] - f, after_src.size[1] - f))
mask = mask.filter(ImageFilter.GaussianBlur(f / 2.2))
after = core.copy()
after.paste(after_src, bx[:2], mask)
core.save(out / "twin-today.jpg", quality=86, optimize=True)
after.save(out / "twin-after.jpg", quality=86, optimize=True)
Image.open(src / "context.jpg").convert("RGB").save(out / "twin-context.jpg", quality=80, optimize=True)

# Sky: the upper half of one generated 360-degree view; haze: the colours just above its horizon.
# The sky comes from the site's own roof view, unless win.json says "skyFrom": "first" (used when that view has
# lamp posts or roofs standing in its sky) or the site has no roof view yet.
own_sky = (out / "roof.jpg").exists() and w.get("skyFrom") != "first"
pano = Image.open(out / "roof.jpg" if own_sky else first / "roof.jpg").convert("RGB")
pw, ph = pano.size
sky = pano.crop((0, 0, pw, ph // 2)).resize((2048, 512), Image.LANCZOS)
sky.save(out / "twin-sky.jpg", quality=84, optimize=True)
band = np.asarray(pano.crop((0, int(ph * 0.40), pw, int(ph * 0.47))).resize((256, 16), Image.LANCZOS), dtype=np.float32).mean(axis=0)
k = 25
pad = np.concatenate([band[-k:], band, band[:k]])
smooth = np.stack([np.convolve(pad[:, ch], np.ones(2 * k + 1) / (2 * k + 1), mode="valid") for ch in range(3)], axis=1)
Image.fromarray(np.clip(smooth, 0, 255).astype(np.uint8)[None, :, :]).save(out / "twin-haze.png")
# Where the sun sits in that view (brightest column of the top half), as a longitude in radians.
g = np.asarray(sky.convert("L"), dtype=np.float32)
sun_col = int(np.argmax(np.convolve(g.max(axis=0), np.ones(31) / 31, mode="same")))
sun_lon = (sun_col / g.shape[1] - 0.5) * 2 * math.pi
sun_az = math.radians(255)  # a late-afternoon sun in the west-south-west
sun_el = math.radians(27)
print("sun column", sun_col, "of", g.shape[1], "-> pano longitude", round(sun_lon, 3))

# ---------- trees: found in the pictures, so they can stand up in 3D ----------
mpp = 2 * half / W  # metres per pixel of the core pictures
def to_px(x, z):
    return ((x + half) / mpp, (z + half) / mpp)
H = Image.new("F", (W, W), 0.0)  # how high the buildings stand, on the grid of the core pictures
dH = ImageDraw.Draw(H)
for p in sorted(parts, key=lambda p: p["h"]):
    dH.polygon([to_px(x, z) for x, z in p["ring"]], fill=float(p["h"]))
H = np.asarray(H, dtype=np.float32)

def green(img, loose=False):
    a = np.asarray(img.convert("RGB"), dtype=np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    v = a.max(axis=2)
    if loose:  # the generated picture paints darker crowns than the photo shows
        return (g > r + 4) & (g > b + 7) & (v > 30) & (v < 215)
    return (g > r + 9) & (g > b + 12) & (v > 45) & (v < 215)

def find_trees(mask, on_roof):
    """Crowns are found as the fattest points of green patches: (row, col, radius in metres)."""
    mask = ndimage.binary_opening(mask, iterations=1)
    dist = ndimage.distance_transform_edt(mask) * mpp
    smooth = ndimage.gaussian_filter(dist, 1.2)
    peak = (smooth == ndimage.maximum_filter(smooth, size=int(4.2 / mpp) | 1)) & (dist > (0.6 if on_roof else 1.0))
    out = []
    for r, c in zip(*np.nonzero(peak)):
        rad = float(dist[r, c])
        if rad > 5.5: continue  # a lawn or a field, not a crown
        out.append((int(r), int(c), rad))
    return out

g_today, g_after = green(core), green(after)
ground = H < 0.5
trees = []
def add(found, is_new, roof):
    for r, c, rad in found:
        x, z = c * mpp - half + mpp / 2, r * mpp - half + mpp / 2
        if roof:   # planting on a roof: low shrubs
            trees.append([round(x, 1), round(z, 1), round(float(H[r, c]), 1), round(min(0.9, max(0.5, rad * 0.7)), 2), round(min(1.1, 0.6 + rad * 0.3), 2), 1 if is_new else 0])
        else:
            rr = min(4.2, max(1.5, rad * 1.25))
            trees.append([round(x, 1), round(z, 1), 0.0, round(rr, 2), round(3.2 + rr * 1.5, 2), 1 if is_new else 0])
add(find_trees(g_today & ground, False), False, False)
new_green = green(after, loose=True) & ~ndimage.binary_dilation(green(core, loose=True), iterations=3)
add(find_trees(new_green & ground, False), True, False)
add(find_trees(new_green & ~ground, True), True, True)
print(f"trees: {sum(1 for t in trees if not t[5])} already there, {sum(1 for t in trees if t[5] and t[2] == 0)} new on the ground, {sum(1 for t in trees if t[5] and t[2] > 0)} new roof shrubs")

# ---------- light: shadows and shading, worked out once ----------
# For every point, the height below which it is in shadow: walk toward the sun and keep the tallest
# thing that still stands above the falling sun ray. One picture then shades ground, roofs and walls.
def casters(include):
    c = H.copy()
    yy, xx = np.mgrid[0:W, 0:W]
    for x, z, y0, rad, th, is_new in trees:
        if bool(is_new) != include or y0 > 0: continue
        pc, pr = to_px(x, z)
        k = int(rad / mpp) + 2
        r0, r1, c0, c1 = max(0, int(pr) - k), min(W, int(pr) + k + 1), max(0, int(pc) - k), min(W, int(pc) + k + 1)
        d = np.hypot(yy[r0:r1, c0:c1] - pr, xx[r0:r1, c0:c1] - pc) * mpp
        crown = np.where(d < rad, th - (d / rad) ** 2 * rad * 0.6, 0)
        c[r0:r1, c0:c1] = np.maximum(c[r0:r1, c0:c1], crown)
    return c
def shadow_height(c):
    s = np.zeros_like(c)
    dc, dr = math.sin(sun_az) / mpp, -math.cos(sun_az) / mpp  # pixels per metre toward the sun
    tan = math.tan(sun_el)
    step = 0.3
    for i in range(1, int(c.max() / tan / step) + 2):
        t = i * step
        oc, orow = int(round(dc * t)), int(round(dr * t))
        shifted = np.zeros_like(c)
        src = c[max(0, orow):W + min(0, orow), max(0, oc):W + min(0, oc)]
        shifted[max(0, -orow):W + min(0, -orow), max(0, -oc):W + min(0, -oc)] = src
        s = np.maximum(s, shifted - t * tan)
    return s
with_old = casters(False)
S = ndimage.gaussian_filter(shadow_height(with_old), 0.6)
only_new = np.where(casters(True) > H, casters(True), 0)
S_new = shadow_height(only_new)
new_shadow = ndimage.gaussian_filter(np.clip(S_new / 0.8, 0, 1), 1.0)
near_wall = ndimage.gaussian_filter((H > 0.5).astype(np.float32), 2.4 / mpp)
light = np.zeros((W, W, 3), dtype=np.uint8)
light[..., 0] = np.clip(np.floor(S / 0.2), 0, 255)                # shadow height, 0.2 m steps
light[..., 1] = np.clip(np.where(ground, near_wall, 0) * 2 * 255, 0, 255)  # ground darkening next to walls
light[..., 2] = np.clip(new_shadow * 255, 0, 255)                 # shadows of the trees the plan adds
Image.fromarray(light).save(out / "twin-light.png", optimize=True)
print("in shadow at ground level:", round(float(((S > 0.3) & ground).mean() / max(1e-9, ground.mean())) * 100, 1), "% of open ground")

# ---------- close-up pictures of the window the plan covers ----------
Image.open(src / "hall.jpg").convert("RGB").save(out / "twin-detail-today.jpg", quality=86, optimize=True)
Image.open(after_file).convert("RGB").resize((2048, 2048), Image.LANCZOS).save(out / "twin-detail-after.jpg", quality=86, optimize=True)

# A check picture: the trees found, drawn over the "after" picture.
chk = after.copy()
dc_ = ImageDraw.Draw(chk)
for x, z, y0, rad, th, is_new in trees:
    pc, pr = to_px(x, z)
    k = rad / mpp
    dc_.ellipse([pc - k, pr - k, pc + k, pr + k], outline=(255, 60, 200) if is_new else (255, 230, 0), width=3)
chk.resize((1400, 1400), Image.LANCZOS).save(src / "trees-check.jpg", quality=82)
Image.fromarray(np.clip(S * 12, 0, 255).astype(np.uint8)).resize((1000, 1000)).save(src / "shadow-check.png")

# ---------- standpoints of the eye-level views, placed from their map positions ----------
visit = json.loads((out / "visit.json").read_text()) if (out / "visit.json").exists() else {"nodes": []}
def of_map(mx, my):
    lon = hall["minLon"] + mx * (hall["maxLon"] - hall["minLon"])
    lat = hall["maxLat"] - my * (hall["maxLat"] - hall["minLat"])
    return local(lon, lat)
def roof_height(x, z):
    hs = [p["h"] for p in parts if (lambda r: sum(((r[i][1] > z) != (r[(i + 1) % len(r)][1] > z)) and (x < (r[(i + 1) % len(r)][0] - r[i][0]) * (z - r[i][1]) / (r[(i + 1) % len(r)][1] - r[i][1]) + r[i][0]) for i in range(len(r))) % 2 == 1)(p["ring"])]
    return max(hs) if hs else 0.0
spots = []
for n in visit["nodes"]:
    x, z = of_map(n["map"]["x"], n["map"]["y"])
    spots.append({"id": n["id"], "title": n["title"], "x": round(x, 1), "z": round(z, 1), "y": round(roof_height(x, z), 1)})
print("standpoints:", spots)

twin = {
    "about": "3D model of the site for /visit. Outlines and floor counts: Spanish cadastre (INSPIRE building parts), fetched 3 Dec 2026. Photos: ICGC orthophoto, latest flight (2026), CC BY 4.0. Heights are estimated from the floor counts, not measured. Trees stand where the pictures show green crowns; their size is estimated. Wall surfaces (cladding, windows, doors) are drawn by rule, not taken from photos. Shadows are computed for one fixed late-afternoon sun. The 'after' picture and the sky are generated.",
    "origin": {"lat": lat0, "lon": lon0},
    "core": {"half": half, "today": "twin-today.jpg", "after": "twin-after.jpg"},
    "context": {"half": ctx, "src": "twin-context.jpg"},
    "sky": {"src": "twin-sky.jpg", "haze": "twin-haze.png", "sunLon": round(sun_lon, 4), "sunAz": round(sun_az, 4), "sunEl": round(sun_el, 4), "floor": float(w.get("skyFloor", 0.0))},
    "light": "twin-light.png",
    "detail": {"today": "twin-detail-today.jpg", "after": "twin-detail-after.jpg"},
    "trees": trees,
    "afterWindow": {"x0": round(local(hall["minLon"], hall["maxLat"])[0], 1), "z0": round(local(hall["minLon"], hall["maxLat"])[1], 1), "x1": round(local(hall["maxLon"], hall["minLat"])[0], 1), "z1": round(local(hall["maxLon"], hall["minLat"])[1], 1)},
    "spots": spots,
    "parts": parts,
}
(out / "twin.json").write_text(json.dumps(twin, separators=(",", ":")))
print("twin.json", (out / "twin.json").stat().st_size, "bytes;", {f.name: f.stat().st_size for f in sorted(out.glob("twin-*"))})
after.resize((1000, 1000), Image.LANCZOS).save(src / "after-check.jpg", quality=80)

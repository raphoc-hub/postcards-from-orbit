import json, sys, numpy as np, rasterio
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds
from PIL import Image, ImageDraw
S = json.load(open(sys.argv[1])); lat, lon, out = float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
dlat, dlon = 0.0125, 0.0165   # about 2.8 km square
BBOX = (lon - dlon, lat - dlat, lon + dlon, lat + dlat)
def rgb(scene):
    ch = []
    with rasterio.Env(AWS_NO_SIGN_REQUEST="YES", GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="30", GDAL_HTTP_MAX_RETRY="2"):
        for k in ("red", "green", "blue"):
            with rasterio.open(scene["assets"][k]) as ds:
                w = from_bounds(*transform_bounds("EPSG:4326", ds.crs, *BBOX), transform=ds.transform)
                ch.append(ds.read(1, window=w).astype("float32"))
    h = min(c.shape[0] for c in ch); w_ = min(c.shape[1] for c in ch)
    a = np.clip(np.dstack([c[:h, :w_] for c in ch]) / 2400.0, 0, 1) ** 0.75
    return (a * 255).astype("uint8")
a, b = rgb(S["pre"]), rgb(S["post"])
h = min(a.shape[0], b.shape[0]); w = min(a.shape[1], b.shape[1])
gap = np.full((h, 6, 3), 255, "uint8")
img = Image.fromarray(np.hstack([a[:h, :w], gap, b[:h, :w]])).resize(((2 * w + 6) * 3, h * 3), Image.LANCZOS)
d = ImageDraw.Draw(img)
d.rectangle([0, 0, 250, 22], fill=(0, 0, 0)); d.text((6, 5), f"Sentinel-2, {S['pre']['date']} (before)", fill=(255, 255, 255))
d.rectangle([(w + 6) * 3, 0, (w + 6) * 3 + 250, 22], fill=(0, 0, 0)); d.text(((w + 6) * 3 + 6, 5), f"Sentinel-2, {S['post']['date']} (after)", fill=(255, 255, 255))
img.save(out); print("saved", out, img.size)

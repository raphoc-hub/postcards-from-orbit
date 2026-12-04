import json, sys, numpy as np, rasterio
from rasterio.warp import transform_bounds, transform
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
from scipy import ndimage
from PIL import Image
S = json.load(open(sys.argv[1])); out = sys.argv[2]
BBOX = (2.02, 41.36, 2.20, 41.48)  # lon/lat, Collserola range
def read(href, shape=None):
    with rasterio.Env(AWS_NO_SIGN_REQUEST="YES", GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        with rasterio.open(href) as ds:
            b = transform_bounds("EPSG:4326", ds.crs, *BBOX)
            w = from_bounds(*b, transform=ds.transform)
            if shape is None:
                a = ds.read(1, window=w)
            else:
                a = ds.read(1, window=w, out_shape=shape, resampling=Resampling.bilinear)
            return a.astype("float32"), ds.window_transform(w), ds.crs
def nbr(scene):
    nir, tr, crs = read(scene["assets"]["nir"])
    sw, _, _ = read(scene["assets"]["swir22"], shape=nir.shape)
    scl, _, _ = read(scene["assets"]["scl"], shape=nir.shape)
    v = (nir + sw) > 0
    n = np.where(v, (nir - sw) / np.maximum(nir + sw, 1), np.nan)
    return n, nir, scl, tr, crs
pre, nir_pre, scl_pre, tr, crs = nbr(S["pre"]); post, nir_post, scl_post, _, _ = nbr(S["post"])
h = min(pre.shape[0], post.shape[0]); w = min(pre.shape[1], post.shape[1])
pre, post, scl_pre, scl_post = pre[:h,:w], post[:h,:w], scl_pre[:h,:w], scl_post[:h,:w]
d = pre - post
veg_before = pre > 0.1                                # was vegetated
clear = ~np.isin(np.rint(scl_post), [3, 8, 9, 10, 6]) & ~np.isin(np.rint(scl_pre), [3, 8, 9, 10, 6])  # no cloud/shadow/water
burn = (d > 0.2) & veg_before & clear
burn = ndimage.binary_opening(burn, structure=np.ones((2, 2)))
lab, n = ndimage.label(burn, structure=np.ones((3, 3)))
px_ha = abs(tr.a * tr.e) / 10000.0
res = []
for i in range(1, n + 1):
    m = lab == i; area = m.sum() * px_ha
    if area < 2: continue
    r, c = ndimage.center_of_mass(m)
    x, y = rasterio.transform.xy(tr, r, c)
    lon, lat = transform(crs, "EPSG:4326", [x], [y])
    res.append({"area_ha": round(float(area), 1), "lat": round(lat[0], 4), "lon": round(lon[0], 4), "mean_dNBR": round(float(np.nanmean(d[m])), 2)})
res.sort(key=lambda r: -r["area_ha"])
print("pixel size m:", abs(tr.a), "| grid:", pre.shape, "| pre", S["pre"]["date"], "| post", S["post"]["date"])
print("burn-like patches >= 2 ha:", len(res))
for r in res[:10]: print(r)
json.dump(res, open(out + "/patches3.json", "w"), indent=1)
# picture: post true colour with burn outline
def rgb(scene):
    ch = [read(scene["assets"][k])[0][:h,:w] for k in ("red", "green", "blue")]
    a = np.clip(np.dstack(ch) / 2600.0, 0, 1) ** 0.8
    return (a * 255).astype("uint8")
img_pre, img_post = rgb(S["pre"]), rgb(S["post"])
edge = ndimage.binary_dilation(lab > 0, iterations=2) & ~(lab > 0)
big = np.isin(lab, [i for i in range(1, n + 1) if (lab == i).sum() * px_ha >= 2])
edge = ndimage.binary_dilation(big, iterations=3) & ~ndimage.binary_dilation(big, iterations=1)
o = img_post.copy(); o[edge] = [255, 40, 40]
Image.fromarray(np.hstack([img_pre, o])).save(out + "/collserola_pre_post3.png")
if res:
    r0 = res[0]; rr, cc = [int(v) for v in ndimage.center_of_mass(lab == lab[tuple(np.argwhere(big)[0])])]
    m = np.argwhere(np.isin(lab, [lab[tuple(np.argwhere(big)[0])]]))
    # crop around the largest patch
    sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1)); k = int(np.argmax(sizes)) + 1
    rr, cc = [int(v) for v in ndimage.center_of_mass(lab == k)]
    r1, r2, c1, c2 = max(rr - 150, 0), min(rr + 150, h), max(cc - 150, 0), min(cc + 150, w)
    crop = np.hstack([img_pre[r1:r2, c1:c2], o[r1:r2, c1:c2]])
    Image.fromarray(crop).resize((crop.shape[1] * 3, crop.shape[0] * 3), Image.NEAREST).save(out + "/largest_patch_pre_post3.png")

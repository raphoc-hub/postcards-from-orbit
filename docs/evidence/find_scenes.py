import json, sys, urllib.request
def search(start, end, cloud=15, limit=20):
    body = {"collections": ["sentinel-2-l2a"], "bbox": [2.02, 41.36, 2.20, 41.48],
            "datetime": f"{start}T00:00:00Z/{end}T23:59:59Z", "limit": limit,
            "query": {"eo:cloud_cover": {"lt": cloud}, "grid:code": {"eq": "MGRS-31TDF"}, "s2:nodata_pixel_percentage": {"lt": 2}},
            "sortby": [{"field": "properties.datetime", "direction": "asc"}]}
    req = urllib.request.Request("https://earth-search.aws.element84.com/v1/search", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=40))["features"]
out = {}
for name, (a, b) in {"pre": ("2026-07-10", "2026-08-12"), "post": ("2026-08-27", "2026-09-22")}.items():
    fs = search(a, b)
    print(name, [(f["properties"]["datetime"][:10], round(f["properties"]["eo:cloud_cover"], 1)) for f in fs])
    best = min(fs, key=lambda f: f["properties"]["eo:cloud_cover"])
    out[name] = {"date": best["properties"]["datetime"][:10], "cloud": best["properties"]["eo:cloud_cover"],
                 "assets": {k: best["assets"][k]["href"] for k in ("red", "green", "blue", "nir", "swir22", "scl")}}
json.dump(out, open(sys.argv[1], "w"), indent=1)
print({k: (v["date"], v["cloud"]) for k, v in out.items()})

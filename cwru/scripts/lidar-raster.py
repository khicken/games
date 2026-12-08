# USGS 3DEP LiDAR (OH_Statewide_Phase1_1_2019, EPT on AWS s3://usgs-lidar-public) -> 0.5 m rasters in the game's
# x/z frame for build-campus.mjs: DSM = highest first-return per cell (classes 1 unclassified / 2 ground / 6 building /
# 17 bridge; vegetation, noise and water dropped) and DTM = mean ground (class 2) per cell.
# Output (gitignored cache): scripts/.cache/lidar-dsm.f32, lidar-dtm.f32 (float32, rows x cols, NaN = no data) and
# lidar-grid.json. Needs Python with numpy, laspy, lazrs (pip install numpy laspy lazrs).
# Run: python scripts/lidar-raster.py    (laz nodes are cached in scripts/.cache/ept/)
import json, math, os, sys, urllib.request, concurrent.futures as cf
import numpy as np, laspy

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, ".cache")
EPT = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/OH_Statewide_Phase1_1_2019/"
# Same box / origin / projection as build-campus.mjs
BOX = dict(s=41.4962, n=41.5168, w=-81.6165, e=-81.5958)
ORIGIN = dict(lat=41.50402, lon=-81.60813)
CELL = 0.5
R = 6378137.0


def mpd(lat):
    p = math.radians(lat)
    return (111412.84 * math.cos(p) - 93.5 * math.cos(3 * p) + 0.118 * math.cos(5 * p),
            111132.92 - 559.82 * math.cos(2 * p) + 1.175 * math.cos(4 * p) - 0.0023 * math.cos(6 * p))


MX, MZ = mpd(ORIGIN["lat"])
def xz(lat, lon): return ((lon - ORIGIN["lon"]) * MX, -(lat - ORIGIN["lat"]) * MZ)
def merc(lat, lon): return (math.radians(lon) * R, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R)


PAD = 0.0008
mx0, my0 = merc(BOX["s"] - PAD, BOX["w"] - PAD)
mx1, my1 = merc(BOX["n"] + PAD, BOX["e"] + PAD)
X0, Z1 = xz(BOX["s"] - PAD, BOX["w"] - PAD)
X1, Z0 = xz(BOX["n"] + PAD, BOX["e"] + PAD)
X0, Z0 = math.floor(X0), math.floor(Z0)
COLS = int(math.ceil((X1 - X0) / CELL)); ROWS = int(math.ceil((Z1 - Z0) / CELL))


def get(url, path=None):
    if path and os.path.exists(path):
        with open(path, "rb") as f: return f.read()
    for k in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "campus-map-builder/1.0"}), timeout=120) as r:
                b = r.read()
            if path:
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "wb") as f: f.write(b)
            return b
        except Exception as e:
            print("  retry", url, e, file=sys.stderr)
    raise RuntimeError(url)


meta = json.loads(get(EPT + "ept.json", os.path.join(CACHE, "ept", "ept.json")))
cube = meta["bounds"]


def node_bounds(d, x, y):
    s = (cube[3] - cube[0]) / 2 ** d
    return cube[0] + x * s, cube[1] + y * s, cube[0] + (x + 1) * s, cube[1] + (y + 1) * s


def hits(d, x, y):
    a, b, c, e = node_bounds(d, x, y)
    return not (c < mx0 or a > mx1 or e < my0 or b > my1)


nodes = []
def walk(key):
    h = json.loads(get(EPT + "ept-hierarchy/" + key + ".json", os.path.join(CACHE, "ept", "h-" + key + ".json")))
    sub = []
    for k, n in h.items():
        d, x, y, z = map(int, k.split("-"))
        if not hits(d, x, y): continue
        if n == -1: sub.append(k)
        elif n > 0: nodes.append(k)
    for k in sub: walk(k)


walk("0-0-0-0")
nodes = sorted(set(nodes))
print(len(nodes), "nodes; grid", COLS, "x", ROWS)

dsm = np.full(ROWS * COLS, -np.inf, dtype=np.float32)
gs = np.zeros(ROWS * COLS, dtype=np.float64); gn = np.zeros(ROWS * COLS, dtype=np.int32)


def load(k):
    p = os.path.join(CACHE, "ept", "laz", k + ".laz")
    get(EPT + "ept-data/" + k + ".laz", p)
    return k, p


with cf.ThreadPoolExecutor(8) as ex:
    for i, (k, p) in enumerate(ex.map(load, nodes)):
        las = laspy.read(p)
        mxs = np.asarray(las.x); mys = np.asarray(las.y); zs = np.asarray(las.z)
        cl = np.asarray(las.classification); rn = np.asarray(las.return_number)
        lon = np.degrees(mxs / R); lat = np.degrees(2 * np.arctan(np.exp(mys / R)) - math.pi / 2)
        gx = (lon - ORIGIN["lon"]) * MX; gz = -(lat - ORIGIN["lat"]) * MZ
        c = ((gx - X0) / CELL).astype(np.int64); r = ((gz - Z0) / CELL).astype(np.int64)
        ok = (c >= 0) & (c < COLS) & (r >= 0) & (r < ROWS)
        idx = r * COLS + c
        top = ok & (rn == 1) & np.isin(cl, (1, 2, 6, 17))
        np.maximum.at(dsm, idx[top], zs[top].astype(np.float32))
        g = ok & (cl == 2)
        np.add.at(gs, idx[g], zs[g]); np.add.at(gn, idx[g], 1)
        if i % 50 == 0: print(f"  {i}/{len(nodes)} {k} {len(zs)} pts", flush=True)

dsm[~np.isfinite(dsm)] = np.nan
dtm = np.where(gn > 0, gs / np.maximum(gn, 1), np.nan).astype(np.float32)
dsm.tofile(os.path.join(CACHE, "lidar-dsm.f32")); dtm.tofile(os.path.join(CACHE, "lidar-dtm.f32"))
with open(os.path.join(CACHE, "lidar-grid.json"), "w") as f:
    json.dump(dict(x0=X0, z0=Z0, cell=CELL, cols=COLS, rows=ROWS, source=EPT, units="m NAVD88 (ellipsoid-free, raw Z)"), f)
print("dsm cells", int(np.isfinite(dsm).sum()), "dtm cells", int(gn.astype(bool).sum()))

# USGS 3DEP LiDAR (OH_Statewide_Phase1_1_2019, flown 2019-11-09 and 2019-11-25, leaves mostly off) -> 0.5 m vegetation
# rasters for lidar-trees.mjs. Reads the laz nodes lidar-raster.py cached (scripts/.cache/ept/laz, or the folder given
# as argv[1]) and its grid (lidar-grid.json). Writes to scripts/.cache (gitignored), rows x cols, 0.5 m cells:
#   trees-top.f32   highest return, m NAVD88 (noise dropped)
#   trees-gnd.f32   mean ground return, NaN = none
#   trees-n.u8      first returns per cell        trees-multi.u8  of those, pulses with 2+ returns (a crown, not a roof)
#   trees-ng.u8     ground returns per cell (few under a dense evergreen)
#   trees-all.u8    all returns per cell
# Run: uv run --no-project --with numpy --with laspy --with lazrs python -I scripts/lidar-trees.py [laz folder]
import json, math, os, sys, glob, concurrent.futures as cf
import numpy as np, laspy

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, ".cache")
LAZ = sys.argv[1] if len(sys.argv) > 1 else os.path.join(CACHE, "ept", "laz")
G = json.load(open(os.path.join(LAZ, "..", "..", "lidar-grid.json")))
ORIGIN = dict(lat=41.50402, lon=-81.60813)
R = 6378137.0
p = math.radians(ORIGIN["lat"])
MX = 111412.84 * math.cos(p) - 93.5 * math.cos(3 * p) + 0.118 * math.cos(5 * p)
MZ = 111132.92 - 559.82 * math.cos(2 * p) + 1.175 * math.cos(4 * p) - 0.0023 * math.cos(6 * p)
X0, Z0, CELL, COLS, ROWS = G["x0"], G["z0"], G["cell"], G["cols"], G["rows"]
N = ROWS * COLS
top = np.full(N, -np.inf, np.float32)
gs = np.zeros(N); ng = np.zeros(N, np.int32); n1 = np.zeros(N, np.int32); nm = np.zeros(N, np.int32); na = np.zeros(N, np.int32)


def load(f):
    l = laspy.read(f)
    lon = np.degrees(np.asarray(l.x) / R); lat = np.degrees(2 * np.arctan(np.exp(np.asarray(l.y) / R)) - math.pi / 2)
    c = np.floor(((lon - ORIGIN["lon"]) * MX - X0) / CELL).astype(np.int64)
    r = np.floor((-(lat - ORIGIN["lat"]) * MZ - Z0) / CELL).astype(np.int64)
    cl = np.asarray(l.classification)
    ok = (c >= 0) & (c < COLS) & (r >= 0) & (r < ROWS) & np.isin(cl, (1, 2, 3, 4, 5, 6, 17))
    return (r * COLS + c)[ok], np.asarray(l.z)[ok].astype(np.float32), cl[ok], np.asarray(l.return_number)[ok], np.asarray(l.number_of_returns)[ok]


with cf.ThreadPoolExecutor(6) as ex:
    for i, (ix, z, cl, rn, nr) in enumerate(ex.map(load, sorted(glob.glob(os.path.join(LAZ, "*.laz"))))):
        np.maximum.at(top, ix, z)
        g = cl == 2
        gs += np.bincount(ix[g], z[g], N) if g.sum() > 200000 else 0
        if g.sum() <= 200000:
            np.add.at(gs, ix[g], z[g])
        np.add.at(ng, ix[g], 1); np.add.at(na, ix, 1)
        f = rn == 1
        np.add.at(n1, ix[f], 1); np.add.at(nm, ix[f & (nr > 1)], 1)
        if i % 400 == 0: print(i, flush=True)

top[~np.isfinite(top)] = np.nan
np.where(ng > 0, gs / np.maximum(ng, 1), np.nan).astype(np.float32).tofile(os.path.join(CACHE, "trees-gnd.f32"))
top.tofile(os.path.join(CACHE, "trees-top.f32"))
for nm_, a in (("n", n1), ("multi", nm), ("ng", ng), ("all", na)):
    np.minimum(a, 255).astype(np.uint8).tofile(os.path.join(CACHE, "trees-%s.u8" % nm_))
json.dump(G, open(os.path.join(CACHE, "lidar-grid-trees.json"), "w"))
print("done", int(na.sum()), "returns")

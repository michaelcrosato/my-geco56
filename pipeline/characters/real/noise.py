# Noise over points in space, in numpy.
import numpy as np
from scipy.spatial import cKDTree
def _h(x, y, z, s):
    h = (x.astype(np.uint32) * np.uint32(374761393) + y.astype(np.uint32) * np.uint32(668265263) + z.astype(np.uint32) * np.uint32(2147483647) + np.uint32(s * 1274126177 & 0xffffffff)); h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177); h ^= h >> np.uint32(16); return (h & np.uint32(0xffffff)).astype(np.float32) / 0xffffff * 2 - 1
def noise(p, f=1.0, seed=0):
    """Smooth noise, -1..1. f: waves a metre, one number or three."""
    q = p * np.asarray(f, np.float64) + 1000.5; i = np.floor(q).astype(np.int64); t = (q - i).astype(np.float32); t = t * t * t * (t * (t * 6 - 15) + 10); o = 0
    with np.errstate(over='ignore'):
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): o = o + _h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c, seed) * (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
    return o
def fbm(p, f=1.0, n=4, seed=0, gain=0.5):
    o, a, s = 0, 1.0, 0
    for k in range(n): o = o + a * noise(p, np.asarray(f) * 2.03 ** k, seed + k * 7); s += a; a *= gain
    return o / s * 1.6
def ridge(p, f=1.0, n=3, seed=0):
    """Sharp branching lines, 0..1."""
    o, a, s = 0, 1.0, 0
    for k in range(n): o = o + a * (1 - np.minimum(1, np.abs(noise(p, np.asarray(f) * 2.1 ** k, seed + k * 11)) * 2.2)); s += a; a *= 0.5
    return o / s
def cells(p, size, seed=0):
    """Distance to the border between random cells, in cell sizes: 0 on the cracks."""
    r = np.random.default_rng(seed); lo, hi = p.min(0) - size, p.max(0) + size; n = np.ceil((hi - lo) / size).astype(int); g = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3); c = lo + (g + r.random(g.shape)) * size
    near, _ = cKDTree(p[:: max(1, len(p) // 60000)]).query(c, distance_upper_bound=size * 2.5); c = c[np.isfinite(near)]; d, i = cKDTree(c).query(p, k=2, workers=8); return (d[:, 1] - d[:, 0]) / size, i[:, 0]
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a if b != a else 1e-9), 0, 1))

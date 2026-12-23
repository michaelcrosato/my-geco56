# Noise over points in space, in numpy.
import numpy as np
from scipy.spatial import cKDTree
def noise(p, f=1.0, seed=0):
    """Smooth noise, -1..1. f: waves a metre, one number or three."""
    f = np.broadcast_to(np.asarray(f, np.float64), (3,)); n = len(p); o = np.empty(n, np.float32); s = np.uint32(seed * 1274126177 & 0xffffffff)
    for a in range(0, n, 16384):  # small pieces stay in the cache
        H, T = [], []
        for c, m in enumerate((374761393, 668265263, 2147483647)): q = p[a:a + 16384, c] * f[c] + 1000.5; i = np.floor(q); t = (q - i).astype(np.float32); T.append(t * t * t * (t * (t * 6 - 15) + 10)); h = i.astype(np.int64).astype(np.uint32) * np.uint32(m); H.append((h, h + np.uint32(m)))
        def at(x, y, z): h = H[0][x] + H[1][y]; h += H[2][z]; h += s; h ^= h >> np.uint32(13); h *= np.uint32(1274126177); h ^= h >> np.uint32(16); h &= np.uint32(0xffffff); return h.astype(np.float32) * np.float32(2 / 0xffffff) - 1
        def lx(y, z): u = at(0, y, z); u += (at(1, y, z) - u) * T[0]; return u
        def ly(z): u = lx(0, z); u += (lx(1, z) - u) * T[1]; return u
        u = ly(0); u += (ly(1) - u) * T[2]; o[a:a + 16384] = u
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

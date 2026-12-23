# What grows on bodies and out of them: ice, sheets of skin, a second body.
import numpy as np
from scipy.spatial import cKDTree
from bake import unit
from mh import Piece, normals
from noise import cells, fbm, noise, ridge, step

def rime(at, o):
    """A crust of ice: where, how thick. It lies on what looks up and on the side the wind came from."""
    a = o.get('ice', 0.0); P, N = at.P, at.N
    if not a: return np.zeros(at.n), np.zeros(at.n), np.zeros(at.n)
    f = fbm(P, 6.5, 3, 601) * 0.8 + 0.55 * np.clip(N[:, 1], -0.4, 1) + 0.3 * np.clip(P[:, 0] * 4, -1, 1) - 0.1 * N[:, 2]; w = step(0.62 - a, 0.74 - a, f + 0.12 * fbm(P, 45, 3, 602)); e, i = cells(P + 0.006 * np.stack([noise(P, 40, 603), noise(P, 40, 604), noise(P, 40, 605)], 1), 0.027, 11); lift = np.random.default_rng(5).random(i.max() + 1)[i]; return w, w * (0.0035 + 0.0085 * lift * step(0.02, 0.3, e) + 0.003 * fbm(P, 60, 2, 606)), w * (1 - step(0.0, 0.09, e))

def crystals(b, amount=1.0, seed=3):
    """Real crystals: crooked prisms in clusters on shoulders, head, back and arms, and icicles from what hangs."""
    r = np.random.default_rng(seed); src = [p for p in b.pieces if p.kind in ('skin', 'cloth', 'rag')]; P = np.concatenate([p.P for p in src]); N = np.concatenate([normals(p.P, p.tris(), p.weld()) for p in src]); W = np.concatenate([p.W for p in src]); at = b.base.at; J = b.J; low = J['pelvis'][1]; face = (P[:, 2] > J['head'][2] + 0.03) & (P[:, 1] > J['head'][1] - 0.05); hand = W[:, [at[x] for x in at if x.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]].sum(1) > 0.3
    out = [p for p in range(len(src))]; tree = cKDTree(P); del out; V, F, UV, G, S = [], [], [], [], []
    def prism(q, d, L, R, w):
        k = int(r.integers(5, 7)); d = d / np.linalg.norm(d); u = unit(np.cross(d, [0.31, 0.2, 0.93])); v = np.cross(d, u); a = np.arange(k) / k * 2 * np.pi + r.random(); rad = R * (0.75 + 0.5 * r.random(k)); ring = lambda t, s: q + d * L * t[:, None] + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * (rad * s)[:, None]; tip = q + d * L + (u * r.normal() + v * r.normal()) * R * 0.4; rows = [ring(np.full(k, -0.12), 1.15), ring(0.62 + 0.24 * r.random(k), 0.85)]; n0 = sum(len(x) for x in V); V.append(np.concatenate([*rows, tip[None]])); G.append(np.tile(w, (2 * k + 1, 1))); S.append(np.r_[np.zeros(k), np.full(k, 0.75), 1.0])
        for j in range(k): j2 = (j + 1) % k; F.append(([n0 + j, n0 + j2, n0 + k + j2, n0 + k + j], j / k, (j + 1) / k, 0)); F.append(([n0 + k + j, n0 + k + j2, n0 + 2 * k, n0 + 2 * k], j / k, (j + 1) / k, 1))
        UV.append((n0, L, R, k))
    up = N[:, 1] * 0.9 + 0.35 * np.clip(P[:, 0] * 5, -1, 1) - 0.4 * N[:, 2] + 0.9 * fbm(P, 5, 2, 611) + 0.6 * (P[:, 1] > J['upperarm_l'][1] - 0.1) - 4 * (P[:, 1] > J['head'][1] - 0.03) - 2 * hand - 0.9 * (P[:, 1] < low); c = np.argsort(-up)[: max(40, len(up) // 5)]; seeds = []
    while len(seeds) < int(30 * amount):
        i = c[r.integers(len(c))]
        if all(np.linalg.norm(P[i] - P[j]) > 0.035 for j in seeds): seeds.append(i)
    for i in seeds:
        big = 0.5 + r.random() ** 2; fan = unit(N[i] + [0, 0.35, -0.25])
        for _ in range(int(r.integers(4, 9))): q = P[tree.query(P[i] + r.normal(size=3) * 0.016)[1]]; d = unit(fan + r.normal(size=3) * 0.42); L = (0.012 + 0.032 * r.random() ** 1.8) * big; prism(q, d, L, 0.0028 + 0.1 * L * (0.7 + 0.6 * r.random()), W[i])
    m = b.mouth; hang = [(np.array([x, m['chin'] + 0.004 + abs(x) * 0.35, m['z'] - 0.012 - abs(x) * 0.5]), 0.014 + 0.03 * r.random()) for x in np.linspace(-0.032, 0.032, 11)]; el = [(J[f'lowerarm_{s}'] + [0, -0.03, -0.02] + r.normal(size=3) * 0.02, 0.03 + 0.05 * r.random()) for s in 'lr' for _ in range(4)]
    for q, L in hang + el: i = tree.query(q)[1]; prism(P[i], np.array([r.normal() * 0.08, -1, r.normal() * 0.08]), L, 0.0022 + 0.05 * L, W[i])
    V = np.concatenate(V); G = np.concatenate(G); size = {n0: (L, R, k) for n0, L, R, k in UV}; quads, uv, ft = [], [], []; cur = None; x0 = -0.05
    starts = sorted(size)
    for f, u0, u1, top in F:
        s = max(n for n in starts if n <= f[0]) if len(starts) < 40 else starts[np.searchsorted(starts, f[0], 'right') - 1]; L, R, k = size[s]
        if s != cur: cur = s; x0 += 0.06
        w = R * 6.3; b0 = len(uv); uv += [(x0 + u0 * w, 0), (x0 + u1 * w, 0), (x0 + u1 * w, L * 0.8), (x0 + u0 * w, L * 0.8)] if not top else [(x0 + u0 * w, L * 0.8), (x0 + u1 * w, L * 0.8), (x0 + (u0 + u1) / 2 * w, L), (x0 + (u0 + u1) / 2 * w, L)]; quads.append(f); ft.append([b0, b0 + 1, b0 + 2, b0 + 3])
    p = Piece('ice', V, np.array(uv), np.array(quads), np.array(ft), G, 'grown', detail=2.2, dens=0.9, stiff=True, loose=True); p.o['v_t'] = np.concatenate(S)[p.v]; b.pieces.append(p); return p

def ice(at, c, h, rough, o):
    """Paints a crust over what lies below."""
    w, _, crack = rime(at, o)
    if not w.any(): return c, h, rough
    P = at.P; m = 0.5 + 0.5 * fbm(P, 28, 4, 621); clear = step(0.35, 0.75, m); f = 0.75 * np.array([0.68, 0.73, 0.76])[None] * (0.72 + 0.4 * m)[:, None]; deep = c * np.array([0.42, 0.5, 0.55]) + np.array([0.025, 0.036, 0.044]); k = f + (deep - f) * (clear * 0.72)[:, None]; k = k * (1 - 0.45 * crack)[:, None] + 0.12 * (noise(P, 420, 622) > 0.55)[:, None] * (1 - clear)[:, None]; fr = step(0.05, 0.6, fbm(P, 90, 3, 623) + 0.25) * (1 - w) * o.get('ice', 0) * 0.5; c = c + (np.array([0.5, 0.58, 0.63]) - c) * fr[:, None]
    return c + (k - c) * (w * 0.94)[:, None], h - crack * w * 0.0008 + w * (1 - clear) * 0.0004 * noise(P, 520, 624), rough * (1 - w) + w * (0.5 - 0.4 * clear + 0.1 * crack)

def icy(at):
    P = at.P; m = 0.5 + 0.5 * fbm(P * [1, 1, 1], 70, 3, 631); f = np.array([0.55, 0.61, 0.65]); d = np.array([0.12, 0.17, 0.2]); k = np.clip(0.25 + 0.75 * m, 0, 1) ** 2; c = d + (f - d) * k[:, None]; return dict(col=c, h=0.0004 * fbm(P, 160, 2, 632), rough=0.1 + 0.35 * step(0.55, 0.9, m))

def ribbon(rows, w):
    """A strip from two rows of points and their weights: returns points, picture places in metres, quads."""
    n, m = rows.shape[:2]; u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rows.mean(0), axis=0), axis=1))]); v = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rows.mean(1), axis=0), axis=1))]); i = np.arange(n * m).reshape(n, m); return rows.reshape(-1, 3), np.stack([np.tile(u, n), np.repeat(v, m)], 1), np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4), w.reshape(n * m, -1)
def join(b, name, kind, strips, **o):
    P, U, Q, W = [], [], [], []; n = 0; x = 0.0
    for p, u, q, w in strips: P.append(p); U.append(u + [x, 0]); Q.append(q + n); W.append(w); n += len(p); x += np.ptp(u[:, 0]) + 0.02
    Q = np.concatenate(Q); p = Piece(name, np.concatenate(P), np.concatenate(U), Q, Q, np.concatenate(W).astype(np.float32), kind, **o); b.pieces.append(p); return p

def locks(b, n=16, long=0.34, seed=2, front=1.0, wide=1.0):
    """Wet strands from the crown down over the face and the shoulders, close to the skin."""
    r = np.random.default_rng(seed); sk = next(p for p in b.pieces if p.name == 'skin'); hd = sk.W[:, b.base.at['head']] + sk.W[:, len(b.base.bones):len(b.base.bones) + 8].sum(1) > 0.4; H = sk.P[hd]; tree = cKDTree(H); top = H[:, 1].max(); c = np.array([0, b.eye['l'][1] + 0.02, (H[:, 2].min() + H[:, 2].max()) / 2]); hw = np.zeros((1, sk.W.shape[1])); hw[0, b.base.at['head']] = 1; out = []
    for k in range(n):
        th = (r.random() * 2 - 1) * (1.35 if r.random() < front else 2.9); L = long * (0.55 + 0.6 * r.random()); wd = (0.012 + 0.02 * r.random()) * wide; a = 0.16 + 0.2 * r.random(); rows = []; d0 = np.array([np.sin(th), 0, np.cos(th)]); side = np.array([np.cos(th), 0, -np.sin(th)]); q = np.array([0.0, top + 0.004, c[2]]) + d0 * a * 0.12; m = 15; stp = (L + 0.12) / m; drift = r.normal() * 0.25
        for j in range(m + 1):
            t = j / m; w = wd * (1 - 0.75 * t ** 2) * (0.6 + 0.4 * min(1, j / 3)); rows.append([q - side * w / 2, q, q + side * w / 2])
            i = tree.query(q)[1]; away = q - c; away[1] *= 0.6; away = away / np.linalg.norm(away); g = np.array([0, -1.0, 0]) + side * drift * (0.4 + 0.5 * np.sin(j * 0.9 + k)) * 0.5; on = q[1] > b.mouth['chin'] - 0.01
            if on: g = g - away * (g @ away); g = g / np.linalg.norm(g)
            q = q + g * stp
            if on: h, i = tree.query(q); s = H[i]; o = (s - c); o = o / np.linalg.norm(o); q = q + o * ((s - q) @ o + 0.0065 + 0.004 * (k % 3))
        R = np.array(rows); R[:, 1] += (R[:, 1] - c) * 0.035; out.append(ribbon(R, np.tile(hw, (len(R), 3, 1)).reshape(len(R), 3, -1)))
    return join(b, 'locks', 'hair', out, gen=True, dens=0.8, detail=1.4)
def lank(at, o):
    """Strands that stick together."""
    uv = at.uv; t = np.clip(uv[:, 1] / 0.4, 0, 1); q = np.stack([uv[:, 0], uv[:, 1] * 0.03, 0 * t], 1); s = noise(q, 620, 641) * 0.6 + noise(q, 260, 642) * 0.7 + 0.3 * noise(q, 1500, 643); a = step(-0.25, 0.1, s + 0.35 - 0.9 * t ** 1.5); c = o[None] * (0.55 + 0.6 * step(-0.4, 0.9, s))[:, None]; return dict(col=c, a=a, h=0.0007 * s, rough=0.24 + 0.2 * step(0.3, -0.4, s))
def stringy(at, r):
    """Combed hair falls apart into strands with gaps between them."""
    P = at.P; J = at.J['head']; th = np.arctan2(P[:, 0], P[:, 2] - J[2]); low = step(J[1] + 0.1, J[1] - 0.12, P[:, 1]); q = np.stack([th * 0.12, P[:, 1] * 0.05, 0 * th], 1); s = noise(q, 260, 651) * 0.6 + noise(q, 110, 652) * 0.6 + 0.35 * noise(q, 900, 653); a = r['a'] * step(-0.95, -0.6, s - 0.85 * low); return dict(r, col=r['col'] * (0.45 + 0.7 * step(-0.6, 0.8, s))[:, None], a=a, h=0.0012 * s, rough=0.34 + 0.25 * step(0.3, -0.5, s))

def sails(b, seed=1):
    """Sheets of skin from the arms to the flanks and down to the shins, scalloped between the ribs of it."""
    at, J = b.base.at, b.J; out = []; sk = next(p for p in b.pieces if p.name == 'skin'); tree = cKDTree(sk.P); nb = sk.W.shape[1]
    for s, sg in (('l', 1), ('r', -1)):
        line = lambda pts, n: (lambda A: np.stack([np.interp(np.linspace(0, len(A) - 1, n), np.arange(len(A)), A[:, c]) for c in range(3)], 1))(np.array(pts)); n, m = 26, 16; arm = line([J['upperarm_' + s] + [0, -0.02, -0.02], J['lowerarm_' + s] + [0, -0.012, -0.015], J['hand_' + s], J['pinky_01_' + s], J['pinky_03_' + s]], n); fl = line([J['upperarm_' + s] + [-0.045 * sg, -0.06, -0.03], J['spine_02'] + [0.13 * sg, 0, -0.02], J['pelvis'] + [0.14 * sg, 0, -0.02], J['calf_' + s] + [0.03 * sg, 0, -0.03], J['foot_' + s] + [0.02 * sg, 0.05, -0.04]], n)
        R = np.zeros((n, m, 3)); W = np.zeros((n, m, nb)); wa = np.zeros((n, nb)); wf = np.zeros((n, nb)); wa[:] = sk.W[tree.query(arm)[1]]; wf[:] = sk.W[tree.query(fl)[1]]; wa[:, len(at):] = 0; wf[:, len(at):] = 0
        for i in range(n):
            for j in range(m):
                u = j / (m - 1); v = i / (n - 1); sag = np.sin(u * np.pi) * (0.05 + 0.1 * v); R[i, j] = arm[i] * (1 - u) + fl[i] * u + [0, -sag * 0.25 - 0.11 * np.sin(u * np.pi) * -v, -sag * 0.8 - 0.012 * np.sin(u * 5 * np.pi + v * 3)]; k = u * u * (3 - 2 * u); W[i, j] = wa[i] * (1 - k) + wf[i] * k
        out.append(ribbon(R, W))
    return join(b, 'sails', 'rag', out, dens=0.75, detail=0.9, stiff=True, loose=True, fine=1)
def sheet(at, o):
    """Skin so thin that its veins are the only thick thing about it."""
    P, uv = at.P, at.uv; w = P + 0.05 * np.stack([noise(P, 6, 661), noise(P, 6, 662), noise(P, 6, 663)], 1); v = np.maximum(step(0.8, 0.98, ridge(w, 4.5, 1, 664)), 0.6 * step(0.82, 0.98, ridge(w, 11, 1, 665))); v = np.maximum(v, 0.35 * step(0.85, 0.98, ridge(w, 28, 1, 666))); wr = ridge(P * [1, 0.35, 1], 24, 3, 667); m = 0.5 + 0.5 * fbm(P, 5, 4, 668); a = np.array(o['a']) * (0.6 + 0.6 * m)[:, None]; c = a + (np.array(o['b']) - a) * (v * 0.8)[:, None]; c = c * (0.6 + 0.55 * wr)[:, None]
    hole = step(0.6, 0.57, 0.5 + 0.5 * fbm(P * [1, 0.6, 1], 11, 4, 669) - 0.09 * v); low = P[:, 1] - 0.2 - 0.14 * fbm(np.stack([P[:, 0], 0 * P[:, 1], P[:, 2]], 1), 14, 3, 670); return dict(col=c, h=v * 0.0022 + 0.0024 * wr, rough=np.clip(0.34 + 0.22 * m - 0.1 * v, 0.1, 1), a=np.minimum(hole, step(-0.005, 0.005, low)))

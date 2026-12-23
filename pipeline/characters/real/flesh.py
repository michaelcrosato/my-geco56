# Sculpts a body: what lies under the skin pushes through, what was flesh sinks in. Everything is a way along the normal in metres, computed for
# any point of the unposed body, so the mesh, its fine picture and its colours all follow the same bones.
import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
from mh import normals
from noise import fbm, noise, ridge, step
bump = lambda d, r: np.exp(-(d / r) ** 2)

def subdivide(p, n=1):
    """Finer quads, rounded like a sculptor's (Catmull and Clark); cuts of the picture stay where they are."""
    for _ in range(n):
        w = p.weld(); m = w.max() + 1; Q = p.Q; X = np.zeros((m, 3)); X[w] = p.P; k = len(p.P); a = Q.ravel(); b = np.roll(Q, -1, 1).ravel(); e = np.stack([np.minimum(a, b), np.maximum(a, b)], 1); ue, ei = np.unique(e[:, 0].astype(np.int64) * k + e[:, 1], return_inverse=True); E = np.stack([ue // k, ue % k], 1); ne = len(E); ei = ei.reshape(-1, 4)
        # positions, on the closed surface
        we = w[E]; key = np.minimum(we[:, 0], we[:, 1]).astype(np.int64) * m + np.maximum(we[:, 0], we[:, 1]); uk, ki = np.unique(key, return_inverse=True); WE = np.stack([uk // m, uk % m], 1); fp = X[w[Q]].mean(1); cnt = np.zeros(len(uk)); acc = np.zeros((len(uk), 3)); fe = ki[ei]
        for c in range(4): np.add.at(cnt, fe[:, c], 1); np.add.at(acc, fe[:, c], fp)
        mid = X[WE].mean(1); rim = cnt != 2; ep = np.where(rim[:, None], mid, (mid * 2 + acc) / 4)
        F = np.zeros((m, 3)); nf = np.zeros(m); R = np.zeros((m, 3)); nr = np.zeros(m)
        for c in range(4): np.add.at(F, w[Q[:, c]], fp); np.add.at(nf, w[Q[:, c]], 1)
        for c in range(2): np.add.at(R, WE[:, c], mid); np.add.at(nr, WE[:, c], 1)
        nf = np.maximum(nf, 1)[:, None]; v = np.maximum(nr, 1)[:, None]; V = (F / nf + 2 * R / v + (v - 3) * X) / v; onrim = np.zeros(m, bool); onrim[WE[rim].ravel()] = True; B = np.zeros((m, 3)); nb = np.zeros(m)
        for c in range(2): np.add.at(B, WE[rim][:, c], mid[rim]); np.add.at(nb, WE[rim][:, c], 1)
        V = np.where(onrim[:, None], np.where((nb == 2)[:, None], (B + 2 * X) / 4, X), V); V = np.where((nr < 3)[:, None] & ~onrim[:, None], X, V)
        p.P = np.concatenate([V[w], ep[ki], fp])
        for a_ in ('uv', 'W'): A = getattr(p, a_); setattr(p, a_, np.concatenate([A, A[E].mean(1), A[Q].mean(1)]).astype(A.dtype))
        for a_, A in list(p.o.items()):
            if isinstance(A, np.ndarray) and a_.startswith('v_'): p.o[a_] = np.concatenate([A, A[E].mean(1), A[Q].mean(1)])
        p.v = np.concatenate([p.v, np.full(ne + len(Q), -1)]); f = k + ne + np.arange(len(Q)); p.Q = np.concatenate([np.stack([Q[:, c], k + ei[:, c], f, k + ei[:, (c - 1) % 4]], 1) for c in range(4)])
    return p

def around(p):
    """Averages over neighbours, on the closed surface."""
    w = p.weld(); m = w.max() + 1; e = w[np.concatenate([p.Q[:, [0, 1]], p.Q[:, [1, 2]], p.Q[:, [2, 3]], p.Q[:, [3, 0]]])]; e = e[e[:, 0] != e[:, 1]]; e = np.unique(np.sort(e, 1), axis=0); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr(); d = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    def go(x, n=1, k=0.5):
        y = np.zeros((m,) + x.shape[1:]); y[w] = x; q = d if x.ndim == 1 else d[:, None]
        for _ in range(n): y = y + ((A @ y) / q - y) * k
        return y[w]
    return go

class Marks:
    """Where bones lie under this skin: lines that hug the body as it was before it was sculpted."""
    def __init__(s, body):
        p = next(q for q in body.pieces if q.name == 'skin'); s.J = J = body.J0; s.tree = cKDTree(p.P); s.P = p.P; e, m = body.eye0['l'], body.mouth0; s.k = k = (J['neck_01'][1] - J['pelvis'][1]) / 0.5; s.e, s.m = e, m; s.R = body.eyeR0
        y1 = J['upperarm_l'][1]; s.y1 = y1; T = p.W[:, [body.base.at[b] for b in ('spine_02', 'spine_03')]].sum(1) > 0.6; f = T & (np.abs(p.P[:, 1] - y1 + 0.12) < 0.1); s.zc = float((p.P[f, 2].min() + p.P[f, 2].max()) / 2) if f.any() else J['spine_03'][2]; front = float(p.P[f, 2].max()) if f.any() else 0.1; back = float(p.P[f, 2].min()) if f.any() else -0.1
        hip = J['thigh_l']; L = {}
        L['clavicle'] = [(0.014 * k, y1 + 0.012, front), (0.055 * k, y1 + 0.03, front - 0.02), (0.1 * k, y1 + 0.036, s.zc + 0.02), tuple(J['upperarm_l'] + [0.004, 0.035, 0])]
        L['iliac'] = [(0.1 * k, hip[1] + 0.055 * k, front), (0.125 * k, hip[1] + 0.09 * k, 0.03 + s.zc), (0.13 * k, hip[1] + 0.115 * k, s.zc), (0.09 * k, hip[1] + 0.12 * k, back), (0.045 * k, hip[1] + 0.085 * k, back)]
        L['scapula'] = [(0.055 * k, y1 + 0.015, back), (0.062 * k, y1 - 0.06 * k, back), (0.075 * k, y1 - 0.145 * k, back)]
        L['shoulder'] = [(0.055 * k, y1 + 0.012, back), (0.1 * k, y1 + 0.03, back + 0.02), tuple(J['upperarm_l'] + [0.004, 0.03, -0.03])]
        L['cord'] = [(e[0] + 0.036, e[1] - 0.05, J['head'][2] - 0.005), (0.04, (e[1] - 0.05 + y1) / 2 + 0.005, J['neck_01'][2] + 0.045), (0.012 * k, y1 + 0.02, front)]
        L['cheekbone'] = [(e[0] - 0.004, e[1] - 0.026, e[2] + 0.01), (e[0] + 0.016, e[1] - 0.024, e[2]), (e[0] + 0.034, e[1] - 0.017, e[2] - 0.03), (e[0] + 0.04, e[1] - 0.012, e[2] - 0.055)]
        L['jaw'] = [(0.012, m['chin'] + 0.006, m['z']), (0.04, m['chin'] + 0.014, m['z'] - 0.035), (e[0] + 0.024, m['y'] + 0.004, m['z'] - 0.075)]
        L['brow'] = [(0.012, e[1] + 0.018, e[2] + 0.02), (e[0], e[1] + 0.024, e[2] + 0.015), (e[0] + 0.022, e[1] + 0.016, e[2])]
        a, b = J['calf_l'], J['foot_l']; L['shin'] = [tuple(a + (b - a) * t + [-0.008, 0, 0.05]) for t in (0.08, 0.35, 0.65, 0.95)]
        s.lines = {}
        for n, l in L.items(): l = np.array(l, float); t = np.linspace(0, len(l) - 1, 60); i = np.minimum(t.astype(int), len(l) - 2); q = l[i] + (l[i + 1] - l[i]) * (t - i)[:, None]; q = s.P[s.tree.query(q)[1]]; q = np.apply_along_axis(lambda c: np.convolve(np.pad(c, 4, 'edge'), np.ones(9) / 9, 'valid'), 0, q); s.lines[n] = cKDTree(q)
        D = lambda *q: s.P[s.tree.query(np.array(q, float))[1]]
        s.cheek = D(m['w'] + 0.024, m['y'] + 0.013, e[2] - 0.026); s.temple = D(e[0] + 0.03, e[1] + 0.028, e[2] - 0.034)
    def line(s, n, Q, r): return bump(np.minimum(s.lines[n].query(Q, distance_upper_bound=r * 4, workers=4)[0], 1), r)

RIB = ([0, 0.3, 0.7, 1.5, 2.3, 3.15], [-0.05, -0.085, -0.105, -0.07, -0.02, 0]); ARCH = ([0, 0.25, 0.6, 1.1, 1.8, 2.6, 3.15], [-0.15, -0.185, -0.24, -0.3, -0.325, -0.31, -0.3])
def flesh(at, o):
    """What bones and lost flesh do: D the way along the normal, bone 0..1 where they show, pit 0..1 where it sinks."""
    g = lambda k, d=0.0: o.get(k, d); K = at.body.marks; P, N, M, J = at.P, at.N, at.M, at.J; k = K.k; S = g('starve'); n = at.n; Q = P * [1, 1, 1]; Q = np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1); y1 = K.y1; tor, head, neck = M['torso'], M['head'], M['neck']; bone, D, pit = np.zeros(n), np.zeros(n), np.zeros(n)
    lop = 1 + 0.35 * noise(P, 3.1, 301); y = P[:, 1] + 0.006 * noise(P, 6, 302) + 0.012 * P[:, 0] * g('lop', 1)  # nobody is the same left and right
    if S:
        th = np.arctan2(Q[:, 0], P[:, 2] - K.zc); arch = y1 + np.interp(th, *ARCH) * k; ph = (y - y1 - np.interp(th, *RIB) * k) / (0.0315 * k); r = 0.5 + 0.5 * np.cos(ph * 2 * np.pi); rib = step(0.12, 0.85, r); cage = step(-0.016, 0.012, y - arch) * (1 - step(-0.02, 0.035, y - y1)); st = bump(Q[:, 0], 0.017 * k) * step(0.3, 0.7, N[:, 2]) * step(-0.17 * k, -0.15 * k, y - y1); show = np.interp(th, [0, 0.35, 0.8, 1.6, 2.3, 2.7, 3.15], [0.75, 0.95, 1, 1, 0.7, 0.35, 0.2]) * (0.5 + 0.5 * step(0, -0.1, y - y1))
        belly = (1 - cage) * np.interp(th, [0, 0.9, 1.7, 2.6, 3.15], [0.05, 0.043, 0.03, 0.01, 0.006]) * step(-0.62 * k, -0.45 * k, y - y1); inner = 0.002 + 0.015 * (1 - rib) * show * np.interp(th, [0, 0.3, 0.6], [0.6, 0.85, 1])
        d = -(belly + cage * inner) * lop; b = cage * rib * show
        il = K.line('iliac', Q, 0.017 * k) * tor; d = d * (1 - il) + 0.005 * il; b = np.maximum(b, il)
        sc = np.maximum(K.line('scapula', Q, 0.012 * k), K.line('shoulder', Q, 0.012 * k)) * step(0.1, -0.2, N[:, 2]); plate = step(0.05, 0.066, Q[:, 0] / k) * step(0.135, 0.12, Q[:, 0] / k) * step(-0.15 * k, -0.13 * k, y - y1) * step(0.2, -0.2, N[:, 2]) * tor; d = d * (1 - np.maximum(sc, plate * 0.7)) + sc * 0.009; b = np.maximum(b * (1 - plate * 0.8), sc)
        cl = K.line('clavicle', Q, 0.0085 * k); above = K.line('clavicle', Q - [0, 0.026 * k, 0], 0.017 * k) * (1 - cl); below = K.line('clavicle', Q + [0, 0.026 * k, 0], 0.015 * k) * (1 - cl); d = d * (1 - cl) + cl * 0.006 - above * 0.017 - below * 0.007; b = np.maximum(b, cl)
        b = np.maximum(b, st * 0.8); d = d * (1 - st) - st * 0.003
        back = step(0.0, -0.6, N[:, 2]) * (tor + neck); sp = bump(P[:, 0] + 0.008 * np.sin(y * 9) * g('lop', 1), 0.0125 * k); v = step(0.1, 0.9, 0.5 + 0.5 * np.cos(y / (0.0345 * k) * 2 * np.pi)); d = d * (1 - back * sp) + back * (sp * (0.003 + 0.0085 * v) - 0.011 * bump(Q[:, 0] - 0.033 * k, 0.015 * k)); b = np.maximum(b, back * sp * v)
        w = np.clip(tor + neck, 0, 1); D += d * S * w; bone = np.maximum(bone, b * w); pit = np.maximum(pit, np.maximum(above, cage * (1 - rib) * show * 0.8) * w)
        for A, B, nm, rb, e in (('upperarm', 'lowerarm', 'arm', 0.018, 0.6), ('lowerarm', 'hand', 'arm', 0.017, 0.5), ('thigh', 'calf', 'leg', 0.029, 0.55), ('calf', 'foot', 'leg', 0.024, 0.5)):
            for q in 'lr': t, a, d1 = at.limb(f'{A}_{q}', f'{B}_{q}'); side = (P[:, 0] > 0) == (q == 'l'); full = np.clip(np.sin(np.clip(t, 0, 1) * np.pi), 0, 1) ** 0.6 * step(-0.02, 0.1, t); wv = 1 + 0.25 * np.cos(a * 3 + 5 * t); D -= M[nm] * side * full * e * S * np.maximum(0, d1 - rb) * wv * np.clip(lop, 0.7, 1.2)
        for j, off, r, h in (('lowerarm_l', (0, 0.004, -0.03), 0.02, 0.006), ('calf_l', (0, 0.006, 0.05), 0.027, 0.007), ('calf_l', (0, -0.045, 0.045), 0.014, 0.004), ('hand_l', (0.0, 0.012, -0.022), 0.013, 0.004), ('foot_l', (0.034, 0.004, 0), 0.017, 0.005), ('foot_l', (-0.034, 0.008, 0), 0.017, 0.005)): e = bump(np.linalg.norm(Q - K.P[K.tree.query(J[j] + off)[1]], axis=1), r) * (M['arm'] + M['leg'] + M['hand'] + M['foot']); D += e * h * S; bone = np.maximum(bone, e)
        sh = K.line('shin', Q, 0.009) * M['leg']; bone = np.maximum(bone, sh * 0.6); D += sh * 0.004 * S
        for q in 'lr':
            for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
                for i in (1, 2, 3): e = bump(np.linalg.norm(P - J[f'{f}_0{i}_{q}'], axis=1), 0.0115); D += e * M['hand'] * 0.0022 * S; bone = np.maximum(bone, e * M['hand'] * 0.8)
                A, B = J[f'{f}_01_{q}'], J[f'{f}_03_{q}']; c = B - A; L = np.linalg.norm(c); t = (P - A) @ c / L; D -= M['hand'] * step(0.005, 0.02, t) * 0.0016 * S * (0.5 - 0.5 * np.cos(np.clip(t / L, 0, 1) * 4 * np.pi))
        t, a, d1 = at.limb('neck_01', 'head'); co = K.line('cord', Q, 0.0095) * step(-0.2, 0.3, N[:, 2] + 0.3); th_ = bump(P[:, 0], 0.013) * step(0.3, 0.7, N[:, 2]); wind = th_ * (0.6 + 0.4 * np.cos(y / 0.0085 * 2 * np.pi)); nk = neck * step(-0.05, 0.1, t); D += nk * S * (-0.38 * np.maximum(0, d1 - 0.032) * (1 - 0.95 * co) * (1 - 0.7 * th_) + 0.004 * co + 0.002 * wind); bone = np.maximum(bone, co * nk * 0.7); pit = np.maximum(pit, nk * (1 - co) * 0.4 * step(0.2, 0.6, N[:, 2]) * (1 - th_))
    F = g('face', S)
    if F:
        e = K.e; d1 = np.linalg.norm((Q - e) * [0.92, 1, 1], axis=1); orb = bump(np.maximum(0, d1 - K.R * 1.02), 0.0085) * step(K.R * 0.75, K.R * 1.1, d1); front = head * step(-0.015, 0.03, P[:, 2] - e[2] + 0.055); ck = bump(np.linalg.norm((Q - K.cheek) * [0.8, 1, 0.75], axis=1), 0.021); tm = bump(np.linalg.norm(Q - K.temple, axis=1), 0.019); cb, jw, br = K.line('cheekbone', Q, 0.0095), K.line('jaw', Q, 0.0085), K.line('brow', Q, 0.009); lop2 = np.where(P[:, 0] > 0, 1.12, 0.88)
        D += head * F * (-0.0155 * ck * (1 - jw * 0.8) * (1 - cb) * lop2 - 0.0065 * tm - 0.0075 * orb * (1 - br * 0.6) + 0.0035 * cb + 0.003 * jw + 0.003 * br); bone = np.maximum(bone, head * np.maximum(np.maximum(cb, jw), br * 0.8) * min(1, F)); pit = np.maximum(pit, head * np.maximum(np.maximum(orb, ck * 0.9), tm * 0.5) * min(1, F)); f = head * bump(np.abs(Q[:, 0] - (K.m['w'] * 0.55 + (K.e[1] - P[:, 1]) * -0.24 + 0.018)), 0.0035) * step(K.m['y'] - 0.012, K.m['y'] + 0.004, P[:, 1]) * step(K.e[1] - 0.022, K.e[1] - 0.036, P[:, 1]) * front; D -= f * 0.0022 * F; pit = np.maximum(pit, f * 0.5)
    if g('sockets'):  # eyes that never were: two deep hollows under tight skin
        d1 = np.linalg.norm((Q - K.e - [0, 0.001, 0.008]) * [0.85, 1.12, 0.7], axis=1); s1 = bump(d1, 0.0165) * head; D -= s1 * 0.021 * g('sockets'); pit = np.maximum(pit, s1)
    if g('bloat'):  # water and gas under the skin: it hangs, and folds where it hangs
        lump = fbm(P * [1, 0.8, 1], 9, 2, 311); D += g('bloat') * (tor * 0.012 + M['arm'] * 0.006 + M['leg'] * 0.008 + head * 0.003) * (0.4 + lump); fo = tor * bump(((y + 0.35 * np.abs(P[:, 0]) - (J['spine_01'][1] - 0.02)) / 0.075 + 0.5) % 1 - 0.5, 0.09) * step(0.1, 0.5, np.abs(N[:, 2])) * step(J['spine_02'][1] + 0.1, J['spine_02'][1] - 0.02, y); D -= fo * 0.007 * g('bloat'); pit = np.maximum(pit, fo * 0.7)
    if g('muscle'): lump = ridge(P * [1, 0.45, 1], 9, 2, 321); D += (lump - 0.45) * 0.014 * g('muscle') * (M['arm'] + tor * 0.7 + M['leg'] * 0.5)
    if g('growths'):  # lumps on one shoulder, down one arm, up one side of the neck
        w = step(0.02, 0.2, P[:, 0] + 0.25 * (y - y1)) * (tor + M['arm'] + neck + head * 0.5); c = np.maximum(0, noise(P, 17, 331)) ** 1.3 + 0.6 * np.maximum(0, noise(P, 36, 332)) ** 1.4; D += w * c * 0.034 * g('growths'); pit = np.maximum(pit, w * step(0.12, 0, c) * 0.4)
    return dict(D=D, bone=np.clip(bone, 0, 1), pit=np.clip(pit, 0, 1))

def drape(at, o):
    """Folds of cloth as real shape: they hang from the shoulders, bunch at the waist and ring the arms. crisp: stiff with ice or dirt."""
    g = lambda k, d=0.0: o.get(k, at.p.o.get(k, d)); P, M, J = at.P, at.M, at.J; k = g('drape', 1.0 if at.p.o.get('gen') else 0.45); arm = M['arm']; q = P + 0.035 * np.stack([noise(P, 6, 501), noise(P, 6, 502), noise(P, 6, 503)], 1); el = np.zeros(at.n)
    for s in 'lr':
        for j, r in (('lowerarm_', 0.1), ('upperarm_', 0.12), ('calf_', 0.12)): el = np.maximum(el, bump(np.linalg.norm(P - J[j + s], axis=1), r))
    ax = J['hand_l'] - J['upperarm_l']; ax = ax / np.linalg.norm(ax); d = np.abs(P[:, 0]) * ax[0] + P[:, 1] * ax[1] + P[:, 2] * ax[2]; ring_ = ridge(np.stack([d + 0.35 * P[:, 2] * np.sign(P[:, 0]), 0.3 * P[:, 1], 0.3 * P[:, 2]], 1) + 0.03 * noise(P, 9, 5)[:, None], 13, 2, 506); low = 1 - step(-0.05, 0.35, P[:, 1] - J['pelvis'][1] + 0.12); hang = ridge(q * [1, 0.13, 1], 7.5, 2, 508); waist = bump(P[:, 1] - J['spine_01'][1], 0.1); bunch = ridge(q * [0.35, 1.25, 0.35], 12, 2, 509); D = arm * (0.3 + el) * (ring_ - 0.42) * 0.017 + (1 - arm) * ((hang - 0.42) * (0.008 + 0.02 * low) + waist * (bunch - 0.42) * 0.014 + el * (ring_ - 0.42) * 0.008); cr = ridge(P + 0.02 * noise(P, 13, 511)[:, None], 11, 2, 512); D += (cr - 0.42) * 0.007 * g('crisp', 0.3)
    return dict(D=D * k, bone=np.zeros(at.n), pit=np.zeros(at.n))

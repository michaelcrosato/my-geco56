# Puts a body together and paints it: hiding, posing, one picture for skin and clothes, one with holes for hair and rags. Everything is computed per texel.
import json, os
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from mh import Piece, normals, smooth, wear, read_mhmat
from noise import cells, fbm, noise, ridge, step
FACE = ['eye_l', 'eye_r', 'lids', 'jaw', 'brow_l', 'brow_r', 'mouth_l', 'mouth_r']
NEXT = {'pelvis': 'spine_01', 'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head', **{f'{a}_{s}': f'{b}_{s}' for s in 'lr' for a, b in [('clavicle', 'upperarm'), ('upperarm', 'lowerarm'), ('lowerarm', 'hand'), ('hand', 'middle_01'), ('thigh', 'calf'), ('calf', 'foot'), ('foot', 'ball')] + [(f'{f}_0{i}', f'{f}_0{i + 1}') for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2)]}}
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def mix(a, b, t): t = np.asarray(t)[..., None] if np.ndim(t) else t; return a + (b - a) * t

class Body:
    def __init__(s, base, shape):
        s.base = base; V = base.shape(**shape) * 0.1; V[:, 1] -= V[base.body, 1].min(); s.V = V; s.J = base.joints(V); s.faces(); s.pieces = []; s.hidden = set()
    def faces(s):
        b, V = s.base, s.V; j = lambda n: V[b.jointv[n]].mean(0); s.eye = {'l': j('l-eye'), 'r': j('r-eye')}; g = lambda n: np.unique(b.F[b.G == n]); s.eyeR = float(np.linalg.norm(V[g('helper-l-eye')] - s.eye['l'], axis=1).mean())
        # the corners of the mouth: where lips that go with the jaw touch lips that do not
        B = b.body; f = B[(b.mouthy[B] > 0.3) & (V[B, 2] > s.eye['l'][2] - 0.01)]; k = f[np.argsort(-np.abs(V[f, 0]))[:6]]; lip = V[f]; mid = lip[np.abs(lip[:, 0]) < 0.006]; low = b.jaw[f] > 0.5; up = lip[~low & (np.abs(lip[:, 0]) < 0.006)]; lo = lip[low & (np.abs(lip[:, 0]) < 0.006)]
        c = [x for x in f if 0.2 < b.jaw[x] < 0.8]; y = (V[c, 1].mean() if len(c) else mid[:, 1].mean()); w = np.percentile(np.abs(V[c, 0]), 90) if len(c) else 0.025; del k, up, lo
        chin = V[B[(b.jaw[B] > 0.6) & (np.abs(V[B, 0]) < 0.01)]]; s.mouth = dict(y=float(y), z=float(mid[:, 2].max() - 0.004), w=float(min(w, 0.034)), chin=float(chin[:, 1].min()))
        W = np.zeros((len(V), len(b.bones) + 8), np.float32); W[:, :len(b.bones)] = b.W; m = s.mouth; n = len(b.bones); f = np.zeros((len(V), 8), np.float32); f[:, 3] = b.jaw; f[:, 2] = np.clip(b.lid * 1.15, 0, 1)
        for i, sd in enumerate('lr'):
            e = s.eye[sd]; d = (V - [e[0], e[1] + 0.024, 0]) / [0.03, 0.013, 1]; ok = (V[:, 2] > e[2] - 0.02); f[:, 4 + i] = np.where(ok, 0.75 * np.exp(-(d[:, 0] ** 2 * 0.6 + d[:, 1] ** 2)) * (1 - f[:, 2]), 0)
            d = (V - [(1 - 2 * i) * m['w'], m['y'], 0]) / [0.0135, 0.012, 1]; f[:, 6 + i] = np.where(ok, 0.8 * np.exp(-(d[:, 0] ** 2 + d[:, 1] ** 2)), 0)
        for nme, col in (('helper-l-eye', 0), ('helper-r-eye', 1), ('helper-lower-teeth', 3), ('helper-tongue', 3)): v = g(nme); f[v] = 0; f[v, col] = 1
        v = g('helper-upper-teeth'); f[v] = 0; t = f.sum(1); f /= np.maximum(t, 1)[:, None]; W[:, :n] *= (1 - np.minimum(t, 1))[:, None]; W[:, n:] = f; b.WF = W; s.WF = W
    def skin(s, **o):
        b = s.base; m = b.G == 'body'; p = Piece('skin', s.V, b.T, b.F[m], b.FT[m], s.WF, 'skin', **o); s.pieces.append(p); return p
    def add(s, name, kind='cloth', **o): p, d = wear(s.base, s.V, name, kind, **o); s.pieces.append(p); s.hidden |= d if o.get('hides', True) else set(); return p
    def shell(s, name, hem=0.45, neck=0.0, sleeve=1.0, gap=0.012, legs=0.0, relax=14, open=0, vneck=0.0, flare=0.0, **o):
        """A garment made from the body itself. hem: height in metres. sleeve: 0 none .. 1 wrist. legs: 1 trousers to the ankle. open: metres a coat gapes in front."""
        b, V, J = s.base, s.V, s.J; T = b.G == 'helper-tights'; hip = J['thigh_l'][1]; Fs = []; F = b.F[T]; c = V[F].mean(1); at = {x: i for i, x in enumerate(b.bones)}; w = b.W[F].mean(1); arm = w[:, [at[f'{x}_{y}'] for x in ('upperarm', 'lowerarm', 'hand') for y in 'lr']].sum(1); leg = w[:, [at[f'{x}_{y}'] for x in ('thigh', 'calf', 'foot', 'ball') for y in 'lr']].sum(1)
        a0, a1 = J['upperarm_l'], J['hand_l']; along = ((c * [1, 1, 1] - 0)[:, None] @ (a1 - a0)[None, :, None])[:, 0, 0]; cm = c.copy(); cm[:, 0] = np.abs(cm[:, 0]); along = ((cm - a0) @ (a1 - a0)) / ((a1 - a0) @ (a1 - a0)); top = J['neck_01'][1] + neck
        ok = (c[:, 1] < top) & ((arm < 0.5) | (along < sleeve - 0.02)); ok &= (c[:, 1] > hem) if legs else (c[:, 1] > max(hem, hip - 0.05)); Fs.append(F[ok])
        if not legs and hem < hip: S = b.F[b.G == 'helper-skirt']; cs = V[S].mean(1); Fs.append(S[(cs[:, 1] > hem) & (cs[:, 1] < hip + 0.05)])
        F = np.concatenate(Fs); c = V[F].mean(1)
        if open: F = F[~((np.abs(c[:, 0]) < open) & (c[:, 2] > J['spine_02'][2] + 0.02) & (c[:, 1] < J['spine_03'][1] + 0.02))]; c = V[F].mean(1)
        if vneck: F = F[~((np.abs(c[:, 0]) < (c[:, 1] - (top - vneck)) * 0.55) & (c[:, 2] > J['spine_03'][2]))]
        u, inv = np.unique(F, return_inverse=True); F = inv.reshape(-1, 4); P = V[u].copy(); T3 = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); N = normals(P, T3); W = s.WF[u].copy(); n = len(b.bones); W[:, at['head'] if False else n:] = 0; W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
        P0 = P; P = P + N * gap; body = np.ones(len(P)); eg = np.sort(np.concatenate([F[:, [k, (k + 1) % 4]] for k in range(4)]), 1); eu, ec = np.unique(eg, axis=0, return_counts=True); body[np.unique(eu[ec == 1])] = 0.12; P = smooth(P, F, body * 0.9, relax); d = ((P - P0) * N).sum(1); P += N * np.clip(gap * 0.8 - d, 0, 0.05)[:, None]
        # clean edges: what borders on a cut lies exactly on it
        rim = np.unique(eu[ec == 1]); q = P[rim]; ax = np.abs(q[:, 0])
        if vneck: f = (q[:, 1] - (top - vneck)) * 0.55 - ax; m = (np.abs(f) < 0.05) & (q[:, 2] > J['spine_03'][2]) & (q[:, 1] < top + 0.03); mv = f / (1 + 0.55 ** 2); q[m, 0] += (np.sign(q[:, 0]) * mv)[m]; q[m, 1] -= (0.55 * mv)[m]
        if open: m = (ax < open + 0.03) & (q[:, 2] > 0) & (q[:, 1] < top - vneck + 0.02); q[m, 0] = np.sign(q[m, 0] + 1e-9) * open * 0.6
        m = np.abs(q[:, 1] - hem) < 0.05; q[m, 1] = hem; am = b.W[u][rim][:, [at[f'{x}_{y}'] for x in ('upperarm', 'lowerarm', 'hand') for y in 'lr']].sum(1) > 0.4; d3 = unit(a1 - a0); mq = q * np.where(q[:, :1] < 0, [-1, 1, 1], [1, 1, 1]); al = (mq - a0) @ d3; want = sleeve * np.linalg.norm(a1 - a0); m = am & (np.abs(al - want) < 0.07) & (sleeve > 0); mq = mq + d3 * (want - al)[:, None]; q[m] = (mq * np.where(q[:, :1] < 0, [-1, 1, 1], [1, 1, 1]))[m]; P[rim] = q
        if flare: k = np.clip((hip + 0.1 - P[:, 1]) / 0.5, 0, 1); P[:, 0] *= 1 + flare * k; P[:, 2] = J['pelvis'][2] + (P[:, 2] - J['pelvis'][2]) * (1 + flare * k)
        N = normals(P, T3); fc = P[F].mean(1); fn = N[F].mean(1); wf = b.W[u][F].mean(1); grp = np.zeros(len(F), int); uv = np.zeros((len(F), 4, 2))
        for i, sd in enumerate('lr'):
            am = wf[:, [at[f'{x}_{sd}'] for x in ('upperarm', 'lowerarm', 'hand')]].sum(1) > 0.5; ax = unit(J[f'hand_{sd}'] - J[f'upperarm_{sd}']); up = unit(np.cross(ax, [0, 0, 1.0])); side = (fn @ np.array([0, 0, 1.0]) > 0) + 0; q = P[F]; grp[am] = 2 + i * 2 + side[am]; uv[am] = np.stack([q[am] @ ax, q[am] @ up], -1)
        tr = grp == 0; q = P[F]; grp[tr] = (fn[tr, 2] > 0) + 0; uv[tr] = q[tr][:, :, :2]; k = (F + grp[:, None] * len(P)).ravel(); ku, kf, ki = np.unique(k, return_index=True, return_inverse=True)
        o.setdefault('vtop', top); o.setdefault('vneck', vneck); p = Piece(name, P, uv.reshape(-1, 2)[kf], F, ki.reshape(-1, 4), W, 'cloth', gen=True, **o); s.pieces.append(p); return p
    def layers(s):
        """Hides what is covered and pulls in what pokes through. Pieces later in the list lie further out."""
        for p in s.pieces:
            if p.name != 'skin' or not s.hidden or p.o.get('whole'): continue
            rims = []  # at collars, cuffs and hems the skin goes on a little under the cloth
            for q in s.pieces:
                if q.kind != 'cloth' or q.o.get('loose'): continue
                w = q.weld(); e = np.sort(np.concatenate([w[q.Q[:, [a, (a + 1) % 4]]] for a in range(4)]), 1); e = e[e[:, 0] != e[:, 1]]; eu, ec = np.unique(e, axis=0, return_counts=True); rims.append(q.P[np.isin(w, np.unique(eu[ec == 1]))])
            h = np.isin(p.v, list(s.hidden)) & (cKDTree(np.concatenate(rims)).query(p.P)[0] > 0.03 if rims and len(np.concatenate(rims)) else True); p.keep(~h[p.Q].all(1))
        solid = [p for p in s.pieces if p.kind in ('skin', 'cloth', 'rag') and not (p.o.get('loose') and p.kind == 'cloth')]
        for i, p in enumerate(solid):
            over = [q for q in solid[i + 1:]]
            if not over: continue
            cov = np.zeros(len(p.P), bool); w = p.weld(); N = normals(p.P, p.tris(), w)
            for q in over:
                t = q.tris(); qn = normals(q.P, t, q.weld()); B3 = [(1, 0, 0), (0, 1, 0), (0, 0, 1), (1 / 3,) * 3, (0.5, 0.5, 0), (0.5, 0, 0.5), (0, 0.5, 0.5), (0.6, 0.2, 0.2), (0.2, 0.6, 0.2), (0.2, 0.2, 0.6)]; S = np.concatenate([np.einsum('k,ikj->ij', np.array(b), q.P[t]) for b in B3]); SN = unit(np.concatenate([np.einsum('k,ikj->ij', np.array(b), qn[t]) for b in B3])); e = np.sort(np.concatenate([q.weld()[q.Q[:, [a, (a + 1) % 4]]] for a in range(4)]), 1); e = e[e[:, 0] != e[:, 1]]; eu, ec = np.unique(e, axis=0, return_counts=True); rim = np.unique(eu[ec == 1]); far = cKDTree(q.P[np.isin(q.weld(), rim)]) if len(rim) else None
                d, k = cKDTree(S).query(p.P, distance_upper_bound=0.05); hit = np.isfinite(d); k = np.where(hit, k, 0); out = ((S[k] - p.P) * N).sum(1); same = (SN[k] * N).sum(1) > 0.1; near = hit & same; aside = np.linalg.norm((S[k] - p.P) - out[:, None] * N, axis=1)
                poke = near & (((p.P - S[k]) * SN[k]).sum(1) > -0.003) & (d < 0.022); safe = far.query(p.P)[0] > (0.045 if p.kind == 'skin' else 0.022) if far else np.ones(len(p.P), bool); m = poke & (far.query(p.P)[0] > 0.004 if far else True); p.P[m] = S[k][m] - SN[k][m] * (0.009 if p.kind == 'skin' else 0.0045); cov |= (q.kind != 'rag') & near & safe & (aside < np.where((far.query(p.P)[0] if far else 1) < 0.07, 0.013, 0.04)) & ((out > -0.004) | poke)
            if not p.o.get('whole') and p.kind != 'rag': p.keep(~cov[p.Q].all(1))
        s.pieces = [p for p in s.pieces if len(p.Q)]
    def pose(s, spec):
        """Turns, stretches and thins bones: { bone: dict(rot=(x, y, z) degrees, len=, fat=, move=) }. The clothes go along."""
        for p in s.pieces: p.P0 = p.P.copy()
        s.J0 = dict(s.J)
        if not spec: return
        b = s.base; R, S, J = {}, {}, {}; full = {}
        for k, v in spec.items():
            for n in ([k] if k in s.J else [f'{k}_{x}' for x in 'lr'] if f'{k}_l' in s.J else [x for x in s.J if x[:-2].endswith(('_01', '_02', '_03')) and not x.startswith(('spine', 'neck'))] if k == 'fingers' else [f'{k}_0{i}_{x}' for i in (1, 2, 3) for x in 'lr']): full[n] = {**full.get(n, {}), **v}
        for n in sorted(s.J, key=lambda n: s.depth(n)):
            par = b.rig[n]['parent']; o = full.get(n, {}); x, y, z = np.radians(o.get('rot', (0, 0, 0))); m = -1 if n.endswith('_r') else 1; y *= m; z *= m; cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
            r = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); P = par if par in s.J else None; R[n] = (R[P] if P else np.eye(3)) @ r
            c = NEXT.get(n); d = unit(s.J[c] - s.J[n]) if c else unit(s.J[n] - s.J[P]) if n != 'head' else np.array([0, 1.0, 0]); f, l = o.get('fat', 1), o.get('len', 1); S[n] = np.eye(3) * f + np.outer(d, d) * (l - f)
            J[n] = (J[P] + R[P] @ S[P] @ (s.J[n] - s.J[P]) if P else s.J[n]) + np.array(o.get('move', (0, 0, 0))) * [m, 1, 1]
        hd = len(b.bones); M = np.stack([R[n] @ S[n] for n in b.bones] + [R['head'] @ S['head']] * 8); A = np.stack([s.J[n] for n in b.bones] + [s.J['head']] * 8); B = np.stack([J[n] for n in b.bones] + [J['head']] * 8); go = lambda P, W: np.einsum('vb,bij,vj->vi', W, M, P) + W @ (B - np.einsum('bij,bj->bi', M, A)); del hd
        for p in s.pieces: p.P = go(p.P, p.W)
        one = np.zeros((1, len(M))); one[0, b.at['head']] = 1; H = lambda q: go(np.array([q], float), one)[0]; sc = np.linalg.norm(M[b.at['head']], axis=0).mean(); s.eye = {k: H(v) for k, v in s.eye.items()}; s.eyeR *= sc; m = s.mouth; q = H([m['w'], m['y'], m['z']]); ch = H([0, m['chin'], m['z']]); s.mouth = dict(y=float(q[1]), z=float(q[2]), w=float(q[0]), chin=float(ch[1])); s.J = J
    def depth(s, n):
        k = 0
        while n in s.base.rig and s.base.rig[n]['parent']: n = s.base.rig[n]['parent']; k += 1
        return k
    def ground(s):
        y = min(p.P[:, 1].min() for p in s.pieces)
        for p in s.pieces: p.P[:, 1] -= y
        for k in s.J: s.J[k] = s.J[k] - [0, y, 0]
        s.eye = {k: v - [0, y, 0] for k, v in s.eye.items()}; s.mouth['y'] -= y; s.mouth['chin'] -= y

# ---- the picture ----
def pack(sizes, W, H):
    """Skyline: places boxes, tallest first; None if they do not fit."""
    sky = [[0, 0, W]]; out = [None] * len(sizes)
    for i in sorted(range(len(sizes)), key=lambda i: -sizes[i][1]):
        w, h = sizes[i]; best = None
        for k in range(len(sky)):
            x = sky[k][0]
            if x + w > W: break
            y, j, need = 0, k, w
            while need > 0 and j < len(sky): y = max(y, sky[j][1]); need -= sky[j][2]; j += 1
            if need <= 0 and y + h <= H and (best is None or y < best[1]): best = (x, y)
        if best is None: return None
        x, y = best; out[i] = best; new = []
        for a, b, c in sky:
            if a + c <= x or a >= x + w: new.append([a, b, c]); continue
            if a < x: new.append([a, b, x - a])
            if a + c > x + w: new.append([x + w, b, a + c - x - w])
        new.append([x, y + h, w]); new.sort(); sky = new
    return out

IMG = {}
def picture(f, size=None, mode='RGB'):
    k = (f, size, mode)
    if k not in IMG: im = Image.open(f).convert(mode); im = im.resize((size, size), Image.LANCZOS) if size else im; IMG[k] = np.asarray(im, np.float32) / 255
    return IMG[k]
def sample(im, uv):
    h, w = im.shape[:2]; x = np.clip(uv[:, 0], 0, 1) * w - 0.5; y = (1 - np.clip(uv[:, 1], 0, 1)) * h - 0.5; x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[:, None]; fy = (y - y0)[:, None]; g = lambda a, b: im[np.clip(b, 0, h - 1), np.clip(a, 0, w - 1)].reshape(len(uv), -1)
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy

class At:
    """What a painter knows about each texel."""
    def __init__(s, body, p, P, N, uv, px, M): s.body = body; s.p = p; s.P = P; s.N = N; s.uv = uv; s.px = px; s.M = M; s.J = body.J0; s.n = len(P)
    def limb(s, a, b):
        """Along (0..1), around (-pi..pi, 0 in front) and away from the line between two joints."""
        A, B = s.J[a], s.J[b]; d = B - A; L = np.linalg.norm(d); d = d / L; q = s.P - A; t = q @ d; r = q - t[:, None] * d; f = unit(np.array([0, 0, 1.0]) - d * d[2]); g = np.cross(d, f); return t / L, np.arctan2(r @ g, r @ f), np.linalg.norm(r, axis=1)

def region(base):
    at = base.at; g = lambda *n: [at[x] for x in at if any(x.startswith(k) for k in n)]
    return {'head': g('head') + list(range(len(at), len(at) + 8)), 'neck': g('neck'), 'torso': g('spine', 'pelvis', 'clavicle'), 'arm': g('upperarm', 'lowerarm'), 'hand': g('hand', 'thumb', 'index', 'middle', 'ring', 'pinky'), 'leg': g('thigh', 'calf'), 'foot': g('foot', 'ball')}

def bake(body, paint, size=1024, cut=512, density={}, out="", ql=(86, 88, 80), budget=(560, 90)):
    """Two pictures: 0 closed, 1 with holes. Returns the mesh ready to write."""
    base = body.base; reg = region(base); allP = [p for p in body.pieces]; res = {}
    for p in allP: p.T3 = p.tris(); p.w = p.weld(); p.N = normals(p.P, p.T3, p.w)
    # how open each place is to the light
    sp = np.concatenate([p.P[p.T3].mean(1) for p in allP if p.kind != 'hair']); sn = np.concatenate([p.N[p.T3].mean(1) for p in allP if p.kind != 'hair']); sa = np.concatenate([np.linalg.norm(np.cross(p.P[p.T3[:, 1]] - p.P[p.T3[:, 0]], p.P[p.T3[:, 2]] - p.P[p.T3[:, 0]]), axis=1) / 2 for p in allP if p.kind != 'hair']); r = np.random.default_rng(1); pick = r.choice(len(sp), min(9000, len(sp)), p=sa / sa.sum()); tree = cKDTree(sp[pick]); a1 = sa.sum() / len(pick)
    for p in allP:
        d, i = tree.query(p.P, k=160, distance_upper_bound=0.16, workers=8); ok = np.isfinite(d) & (d > 0.004); i = np.where(ok, i, 0); v = sp[pick][i] - p.P[:, None]; c = np.clip((v * p.N[:, None]).sum(2) / np.maximum(d, 1e-4), 0, 1) * ok; face = np.clip(-(v * sn[pick][i]).sum(2) / np.maximum(d, 1e-4), 0, 1); occ = (c * face * a1 / (np.pi * np.maximum(d, 0.01) ** 2) * (1 - np.where(ok, d, 0) / 0.16)).sum(1); p.ao = np.clip(1 - 1.5 * occ, 0.12, 1)
    for sheet in (0, 1):
        ps = [p for p in allP if (p.kind in ('hair', 'rag')) == (sheet == 1)]
        if not ps: continue
        W = size if sheet == 0 else cut; isl = []
        for p in ps:
            if p.kind == 'hair' and not p.o.get('gen'):  # the maker's own layout stays as it is
                x0, y0 = p.uv.min(0); x1, y1 = p.uv.max(0); p.isl = np.zeros(len(p.uv), int); isl.append([p, 0, x0, y0, x1, y1, p.o.get('share', 0.5) * W / max(x1 - x0, y1 - y0, 1e-6), True]); continue
            e = np.concatenate([p.Q[:, [0, 1]], p.Q[:, [1, 2]], p.Q[:, [2, 3]]]); k, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(p.uv),) * 2), directed=False); p.isl = lab
            t = p.T3; a3 = np.linalg.norm(np.cross(p.P[t[:, 1]] - p.P[t[:, 0]], p.P[t[:, 2]] - p.P[t[:, 0]]), axis=1); e1 = p.uv[t[:, 1]] - p.uv[t[:, 0]]; e2 = p.uv[t[:, 2]] - p.uv[t[:, 0]]; a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); A3 = np.bincount(lab[t[:, 0]], a3, k); A2 = np.bincount(lab[t[:, 0]], a2, k); R = p.W[:, reg['head']].sum(1); hd = np.bincount(lab, R, k) / np.maximum(np.bincount(lab, minlength=k), 1); R = p.W[:, reg['hand']].sum(1); hn = np.bincount(lab, R, k) / np.maximum(np.bincount(lab, minlength=k), 1)
            for i in range(k):
                m = lab == i; x0, y0 = p.uv[m].min(0); x1, y1 = p.uv[m].max(0); f = density.get(p.name, p.o.get('dens', 1.0)) * ((1 + 1.1 * hd[i] + 0.35 * hn[i]) if p.kind == 'skin' else 1); ext = np.linalg.norm(np.ptp(p.P[m], axis=0)); isl.append([p, i, x0, y0, x1, y1, min(np.sqrt(A3[i] / max(A2[i], 1e-12)), 1.25 * ext / max(x1 - x0, y1 - y0, 1e-9)) * f, False])
        lo, hi = 20.0, 4000.0; best = None; pad = 3
        for _ in range(18):
            D = np.sqrt(lo * hi); sz = [(int(np.ceil((q[4] - q[2]) * q[6] * (1 if q[7] else D))) + pad * 2, int(np.ceil((q[5] - q[3]) * q[6] * (1 if q[7] else D))) + pad * 2) for q in isl]; pl = pack(sz, W, W)
            if pl: best = (D, pl); lo = D
            else: hi = D
        if not best: raise SystemExit('no room in the picture')
        D, pl = best; img = {'col': np.zeros((W, W, 3), np.float32), 'h': np.zeros((W, W), np.float32), 'sl': np.zeros((W, W, 2), np.float32), 'rough': np.full((W, W), 0.8, np.float32), 'metal': np.zeros((W, W), np.float32), 'ao': np.ones((W, W), np.float32), 'a': np.zeros((W, W), np.float32), 'px': np.ones((W, W), np.float32)}; mask = np.zeros((W, W), bool)
        for p in ps: p.px = np.zeros((len(p.uv), 2))
        for (p, i, x0, y0, x1, y1, k, fix), (X, Y) in zip(isl, pl): m = p.isl == i; s = k * (1 if fix else D); p.px[m] = (p.uv[m] - [x0, y0]) * s + [X + pad, Y + pad]
        for p in ps:
            t = p.T3; ids, bar, ys, xs = [], [], [], []; q = p.px[t]; q0 = np.floor(q.min(1) - 0.5).astype(int); q1 = np.ceil(q.max(1) + 0.5).astype(int)
            for n in range(len(t)):
                a, b, c = q[n]; det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                if abs(det) < 1e-9: continue
                gx, gy = np.meshgrid(np.arange(max(0, q0[n, 0]), min(W, q1[n, 0] + 1)), np.arange(max(0, q0[n, 1]), min(W, q1[n, 1] + 1))); gx = gx.ravel(); gy = gy.ravel(); u = ((gx + 0.5 - a[0]) * (c[1] - a[1]) - (gy + 0.5 - a[1]) * (c[0] - a[0])) / det; v = ((b[0] - a[0]) * (gy + 0.5 - a[1]) - (b[1] - a[1]) * (gx + 0.5 - a[0])) / det; ok = (u >= -0.02) & (v >= -0.02) & (u + v <= 1.02)
                if ok.any(): u, v = u[ok], v[ok]; ids.append(np.full(len(u), n)); bar.append(np.stack([1 - u - v, u, v], 1)); ys.append(gy[ok]); xs.append(gx[ok])
            if not ids: continue
            ids = np.concatenate(ids); bar = np.concatenate(bar); ys = np.concatenate(ys); xs = np.concatenate(xs); _, first = np.unique(ys * W + xs, return_index=True); ids, bar, ys, xs = ids[first], bar[first], ys[first], xs[first]; I = lambda A: np.einsum('ij,ij...->i...', bar, A[t[ids]])
            # texel size in metres from the triangles themselves
            tri = p.P[t]; ar = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1); pa = np.abs((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])); mp = np.sqrt(ar / np.maximum(pa, 1e-9)); g = np.bincount(p.isl[t[:, 0]], ar) / np.maximum(np.bincount(p.isl[t[:, 0]], pa), 1e-9); mp = np.clip(mp, 0.5 * np.sqrt(g[p.isl[t[:, 0]]]), 2 * np.sqrt(g[p.isl[t[:, 0]]]))
            M = {k: I(p.W[:, v].sum(1)) for k, v in reg.items()}; at = At(body, p, I(p.P0), unit(I(p.N)), I(p.uv), mp[ids], M); at.ao = I(p.ao); r = paint(at)
            img['col'][ys, xs] = np.clip(r['col'], 0, 1); img['h'][ys, xs] = r.get('h', 0); img['sl'][ys, xs] = r.get('sl', 0); img['rough'][ys, xs] = r.get('rough', 0.8); img['metal'][ys, xs] = r.get('metal', 0); img['ao'][ys, xs] = at.ao; img['a'][ys, xs] = r.get('a', 1); img['px'][ys, xs] = at.px; mask[ys, xs] = True
            p.px[:, 0] /= W; p.px[:, 1] /= W
        ix = distance_transform_edt(~mask, return_distances=False, return_indices=True)
        for k in img: img[k] = img[k][ix[0], ix[1]] if k != 'a' else np.where(mask, img[k], 0)
        # rows grow with v here; the file is written upside down, so v up is row down
        h = img['h']; sx = np.gradient(h, axis=1) / img['px'] - img['sl'][..., 0]; sy = np.gradient(h, axis=0) / img['px'] - img['sl'][..., 1]; m = np.maximum(1, np.hypot(sx, sy) / 1.6); n = unit(np.stack([-sx / m, -sy / m, np.ones_like(sx)], -1)); cav = np.clip((gaussian_filter(h, 2.5) - h) / img['px'] * 0.9, -0.12, 0.6); col = img['col'] * (1 - 0.55 * np.clip(cav, 0, 1))[..., None] * (0.72 + 0.28 * img['ao'])[..., None]; ao = np.clip(img['ao'] * (1 - 0.8 * np.clip(cav, 0, 1)), 0, 1)
        sv = lambda a, f, qq, **k: (Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)).save(f, quality=int(qq), method=6, **k), os.path.getsize(f))[1]; f = f'{out}{"_cut" if sheet else ""}'; full = sheet == 0 or any(p.kind == 'rag' for p in ps)
        for less in (1, 0.88, 0.76, 0.64, 0.5):  # until it is small enough
            kb = sv(np.concatenate([col, img['a'][..., None]], -1), f + '_color.webp', ql[0] * less, alpha_quality=80) if sheet else sv(col, f + '_color.webp', ql[0] * less)
            if full: kb += sv(n * 0.5 + 0.5, f + '_normal.webp', ql[1] * less) + sv(np.stack([ao, np.clip(img['rough'], 0.04, 1), img['metal']], -1), f + '_orm.webp', ql[2] * less)
            if kb < budget[sheet] * 1024: break
        res[sheet] = D
    return res

def save(body, path, info):
    """Everything the writer needs: one json with numbers, one file with arrays."""
    b = body.base; blob = []; off = 0; parts = []
    def put(a, t):
        nonlocal off; x = np.ascontiguousarray(a.astype(t)); blob.append(x.tobytes()); o = [off, int(x.size), t]; off += x.nbytes; return o
    for p in body.pieces:
        t = p.T3; j = np.argsort(-p.W, 1)[:, :4]; w = np.take_along_axis(p.W, j, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9); head = p.W[:, region(b)['head']].sum(1)
        parts.append(dict(name=p.name, kind=p.kind, sheet=int(p.kind in ('hair', 'rag')), wear=p.o.get('part', ''), detail=float(p.o.get('detail', 1)), dense=float(p.o.get('dense', 1)), n=len(p.P), pos=put(p.P, 'f4'), nrm=put(p.N, 'f4'), uv=put(np.stack([p.px[:, 0], 1 - p.px[:, 1]], 1), 'f4'), jnt=put(j, 'u2'), wgt=put(w, 'f4'), idx=put(t, 'u4'), head=put(head, 'f4')))
    json.dump(dict(bones=b.bones + FACE + [x['name'] for x in getattr(body, 'extra', [])], extra=getattr(body, 'extra', []), joints={k: v.tolist() for k, v in body.J.items()}, eye={k: v.tolist() for k, v in body.eye.items()}, eyeR=body.eyeR, mouth=body.mouth, parts=parts, **info), open(path + '.json', 'w')); open(path + '.bin', 'wb').write(b''.join(blob))

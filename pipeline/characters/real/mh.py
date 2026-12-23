# Realistic bodies from MakeHuman data (CC0): the base mesh, its targets, clothes, hair and weights, as plain numbers. No code of theirs is run.
import gzip, json, os, re
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

class Src:
    """Where the raw files are: mpfb = a checkout of github.com/makehumancommunity/mpfb2, packs = the unpacked asset packs."""
    def __init__(s, root):
        s.data = root + '/mpfb/src/mpfb/data/'; s.packs = root + '/packs/'; s.index = {}
        for d, _, fs in os.walk(s.packs):
            for f in fs:
                if f.endswith(('.mhclo', '.mhmat')): s.index.setdefault(f.lower(), os.path.join(d, f))
    def find(s, f): return s.index[f.lower()]

def read_obj(path):
    V, T, F, G = [], [], [], []; g = ''
    for l in open(path, encoding='utf8', errors='replace'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1] if len(p) > 1 else ''
        elif p[0] == 'f':
            c = [x.split('/') for x in p[1:]]; vi = [int(x[0]) - 1 for x in c]; ti = [int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in c]
            for k in range(1, len(vi) - 1) if len(vi) != 4 else [0]:
                if len(vi) == 4: F.append((vi, ti))
                else: F.append(([vi[0], vi[k], vi[k + 1], vi[k + 1]], [ti[0], ti[k], ti[k + 1], ti[k + 1]]))
                G.append(g)
    return np.array(V), np.array(T or [[0, 0]]), np.array([f[0] for f in F]), np.array([f[1] for f in F]), np.array(G)

class Base:
    def __init__(s, src):
        s.src = src; s.V, s.T, s.F, s.FT, s.G = read_obj(src.data + '3dobjs/base.obj'); s.cache = {}
        r = json.load(open(src.data + 'rigs/standard/rig.game_engine.json')); s.rig = r.get('bones', r)
        s.bones = [b for b in s.rig if b != 'Root']; s.at = {b: i for i, b in enumerate(s.bones)}
        w = json.load(open(src.data + 'rigs/standard/weights.game_engine.json'))['weights']; W = np.zeros((len(s.V), len(s.bones)), np.float32)
        for b, l in w.items():
            if b in s.at and l: a = np.array(l); W[a[:, 0].astype(int), s.at[b]] = a[:, 1]
        t = W.sum(1); W[t < 1e-6, s.at['pelvis']] = 1; s.W = W / W.sum(1, keepdims=True)
        # which vertices the small bones of a face move, from the finer face rig
        d = json.load(open(src.data + 'rigs/standard/rig.default.json')); d = d.get('bones', d); fw = json.load(open(src.data + 'rigs/standard/weights.default.json'))['weights']
        def under(b, a):
            while b:
                if b == a: return True
                b = d[b]['parent'] if b in d else None
            return False
        def pick(names):
            o = np.zeros(len(s.V), np.float32)
            for n in names:
                if fw[n]: a = np.array(fw[n]); np.add.at(o, a[:, 0].astype(int), a[:, 1])
            return np.clip(o, 0, 1)
        s.jaw = pick([b for b in fw if under(b, 'jaw')]); s.lid = pick(['orbicularis03.L', 'orbicularis03.R']); s.low = pick(['orbicularis04.L', 'orbicularis04.R'])
        s.mouthy = pick([b for b in fw if b.startswith('oris')])
        s.jointv = {g[6:]: np.unique(s.F[s.G == g]) for g in np.unique(s.G) if g.startswith('joint-')}
        s.body = np.unique(s.F[s.G == 'body'])
    def target(s, name):
        if name not in s.cache:
            p = s.src.data + 'targets/' + name + '.target.gz'
            if not os.path.exists(p): s.cache[name] = None
            else:
                a = np.array([[float(x) for x in l.split()] for l in gzip.open(p, 'rt') if l.strip() and not l.startswith('#')]).reshape(-1, 4); s.cache[name] = (a[:, 0].astype(int), a[:, 1:])
        return s.cache[name]
    def shape(s, male=1.0, age=0.5, muscle=0.5, weight=0.5, height=0.5, ideal=0.5, race=(0, 0, 1), more=None):
        """race: african, asian, caucasian. age: 0.19 child, 0.5 young, 1 old. more: { target: amount }, 'l-' targets go for both sides."""
        V = s.V.copy()
        def add(n, w):
            if w and (t := s.target(n)): np.add.at(V, t[0], t[1] * w)
            elif w and ('/' in n) and not n.startswith('macro'): raise SystemExit('no target ' + n)
        ages = {'baby': max(0, 1 - age / 0.1875), 'child': max(0, 1 - abs(age - 0.1875) / (0.1875 if age < 0.1875 else 0.3125)), 'young': max(0, 1 - abs(age - 0.5) / (0.3125 if age < 0.5 else 0.5)), 'old': max(0, (age - 0.5) / 0.5)}
        third = lambda v, n: {f'min{n}': max(0, 1 - 2 * v), f'average{n}': 1 - abs(2 * v - 1), f'max{n}': max(0, 2 * v - 1)}
        for g, gw in (('male', male), ('female', 1 - male)):
            for a, aw in ages.items():
                for r, rw in zip(('african', 'asian', 'caucasian'), race): add(f'macrodetails/{r}-{g}-{a}', gw * aw * rw)
                for m, mw in third(muscle, 'muscle').items():
                    for w, ww in third(weight, 'weight').items():
                        k = gw * aw * mw * ww; n = f'{g}-{a}-{m}-{w}'
                        if k: add(f'macrodetails/universal-{n}', k); add(f'macrodetails/height/{n}-{"max" if height > 0.5 else "min"}height', k * abs(height - 0.5) * 2); add(f'macrodetails/proportions/{n}-{"ideal" if ideal > 0.5 else "uncommon"}proportions', k * abs(ideal - 0.5) * 2)
        for n, w in (more or {}).items():
            add(n, w)
            if '/l-' in n: add(n.replace('/l-', '/r-'), w)
            elif '-left-' in n: add(n.replace('-left-', '-right-'), w)
        return V
    def joints(s, V):
        o = {}
        for b in s.bones:
            h = s.rig[b]['head']; k = h['strategy']
            o[b] = V[s.jointv[h['cube_name'][6:]]].mean(0) if k == 'CUBE' else V[h['vertex_indices']].mean(0) if k == 'MEAN' else V[h['vertex_index']]
        return o

class Piece:
    """A mesh with its picture coordinates. P, W per vertex (split where the picture is cut), Q quads."""
    def __init__(s, name, P, uv, F, FT, W, kind, ref=None, **o):
        key = F.astype(np.int64).ravel() * (len(uv) + 1) + FT.ravel(); u, first, inv = np.unique(key, return_index=True, return_inverse=True)
        s.name = name; s.v = F.ravel()[first]; s.P = P[s.v].astype(np.float64); s.uv = uv[FT.ravel()[first]].astype(np.float64); s.W = W[s.v].astype(np.float32); s.Q = inv.reshape(-1, 4); s.kind = kind; s.o = o
    def tris(s):
        q = s.Q; t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    def keep(s, mask):
        s.Q = s.Q[mask]; u, inv = np.unique(s.Q, return_inverse=True); s.Q = inv.reshape(-1, 4)
        for k in ('P', 'uv', 'W', 'v'): setattr(s, k, getattr(s, k)[u])
        for k, x in list(s.o.items()):
            if isinstance(x, np.ndarray) and k.startswith('v_'): s.o[k] = x[u]
        return s
    def weld(s):
        _, inv = np.unique(np.round(s.P * 2e4).astype(np.int64), axis=0, return_inverse=True); return inv.ravel()

def normals(P, T, weld=None):
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; n = np.cross(b - a, c - a); w = weld if weld is not None else np.arange(len(P)); N = np.zeros((w.max() + 1, 3))
    for k in range(3): np.add.at(N, w[T[:, k]], n)
    N = N[w]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

def smooth(P, Q, mask, n=10, k=0.5, weld=None):
    """Relaxes the vertices of a mask (0..1)."""
    w = weld if weld is not None else np.arange(len(P)); m = w.max() + 1; e = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]); e = w[e]; e = e[e[:, 0] != e[:, 1]]; e = np.unique(np.sort(e, 1), axis=0)
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr(); d = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]
    X = np.zeros((m, 3)); X[w] = P; M = np.zeros(m); M[w] = mask; M = M[:, None] * k
    for _ in range(n): X = X + (A @ X / d - X) * M
    return X[w]

def read_mhclo(src, name):
    f = src.find(name + '.mhclo'); o = {'scale': {}, 'delete': set()}; rows = []; mode = ''
    for l in open(f, encoding='utf8', errors='replace'):
        p = l.split()
        if not p or l.startswith('#'): continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): o['scale']['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]))
        elif p[0] == 'obj_file': o['obj'] = os.path.join(os.path.dirname(f), ' '.join(p[1:]))
        elif p[0] == 'material': o['mat'] = os.path.join(os.path.dirname(f), ' '.join(p[1:]))
        elif p[0] == 'verts': mode = 'v'
        elif p[0] == 'delete_verts': mode = 'd'
        elif mode == 'v' and re.match(r'^-?\d', p[0]):
            rows.append([int(p[0]), int(p[0]), int(p[0]), 1, 0, 0, 0, 0, 0] if len(p) == 1 else [int(x) for x in p[:3]] + [float(x) for x in (p[3:9] + ['0'] * 9)[:6]])
        elif mode == 'd':
            q = l.replace('-', ' - ').split(); i = 0
            while i < len(q):
                if not q[i].isdigit(): i += 1; continue
                if i + 2 < len(q) and q[i + 1] == '-': o['delete'].update(range(int(q[i]), int(q[i + 2]) + 1)); i += 3
                else: o['delete'].add(int(q[i])); i += 1
        elif mode == 'v' and rows: mode = ''
    o['rows'] = np.array(rows, float); return o

def read_mhmat(path):
    o = {}
    if not path or not os.path.exists(path): return o
    for l in open(path, encoding='utf8', errors='replace'):
        p = l.split()
        if len(p) > 1 and p[0].endswith('Texture'): f = os.path.join(os.path.dirname(path), ' '.join(p[1:])); o[p[0]] = f if os.path.exists(f) else None
        elif len(p) > 3 and p[0] == 'diffuseColor': o['color'] = [float(x) for x in p[1:4]]
    return o

def wear(base, V, name, kind='cloth', **o):
    """A piece of clothing, hair or an eye, fitted to a body. Returns the piece and the body vertices it hides."""
    c = read_mhclo(base.src, name); P, T, F, FT, _ = read_obj(c['obj']); r = c['rows']; i = r[:, :3].astype(int); w = r[:, 3:6]; d = r[:, 6:9] * [1 if k in c['scale'] else 0.1 for k in range(3)]
    for k, (a, b, den) in c['scale'].items(): d[:, k] *= abs(V[a, k] - V[b, k]) / den
    X = np.einsum('ij,ijk->ik', w, V[i]) + d; mix = lambda A: np.einsum('ij,ijk->ik', np.clip(w, 0, 1) / np.maximum(np.clip(w, 0, 1).sum(1, keepdims=True), 1e-6), A[i])
    p = Piece(name, X, T, F, FT, mix(base.WF), kind, **{'mat': read_mhmat(c.get('mat')), **o}); return p, c['delete']

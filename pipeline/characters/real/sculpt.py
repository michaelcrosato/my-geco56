# The way of the frightening ones: a dense sculpted body, a light one made from it, and pictures that give the light one the relief of the dense one.
import json, os, subprocess
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from bake import At, hexc, mix, pack, region, save, unit
from grow import ice, rime
from flesh import Marks, around, drape, flesh, subdivide
from mh import normals
from noise import fbm, noise, ridge, step
HERE = os.path.dirname(os.path.abspath(__file__))

def carve(body, o):
    """Finer meshes, then bones, folds and lost flesh as real shape. Before the body is posed."""
    body.J0 = dict(body.J); body.marks = None; reg = region(body.base)
    if any(p.name == 'skin' for p in body.pieces): body.marks = Marks(body)
    for p in body.pieces:
        w = o.get('skin') if p.kind == 'skin' else o.get(p.name, {}); fine = p.o.get('fine', 2 if p.kind == 'skin' else 1 if p.kind in ('cloth', 'rag') else 0)
        while fine and len(p.Q) * 4 ** fine > 330000: fine -= 1
        subdivide(p, fine); p.B0 = p.P.copy(); p.N0 = normals(p.P, p.tris(), p.weld())
        if p.kind not in ('skin', 'cloth', 'rag') or p.o.get('stiff') or p.name.endswith('_hood'): continue
        go = around(p); n = unit(go(p.N0, 3)); at = At(body, p, p.B0, p.N0, p.uv, np.full(len(p.P), 0.005), {k: p.W[:, v].sum(1) for k, v in reg.items()}); f = flesh(at, w) if p.kind == 'skin' else drape(at, w); D = go(f['D'], 1) + rime(at, w or {})[1]; p.P = p.P + n * D[:, None]; p.P = p.P + (go(p.P, 2) - p.P) * np.clip(np.abs(D) / 0.012, 0, 0.8)[:, None]

def raster(q, W, pad=0.02):
    """Which triangle covers each texel, and where in it."""
    a, b, c = q[:, 0], q[:, 1], q[:, 2]; det = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); lo = np.maximum(np.floor(q.min(1) - 0.5).astype(int), 0); hi = np.minimum(np.ceil(q.max(1) + 0.5).astype(int) + 1, W); ok = np.abs(det) > 1e-9; span = np.maximum(hi - lo, 0); K, T, U, V = [], [], [], []
    size = np.maximum(span[:, 0], span[:, 1])
    for s0, s1 in ((0, 2), (2, 3), (3, 4), (4, 6), (6, 9), (9, 16), (16, 40), (40, 100), (100, 5000)):
        t = np.nonzero(ok & (size > s0) & (size <= s1))[0]; m = min(s1, W) if s1 < 5000 else 0
        for part in ([t] if m and len(t) * m * m < 4e7 else np.array_split(t, max(1, len(t) * (m or 400) ** 2 // int(4e7) + 1)) if m else [t[i:i + 1] for i in range(len(t))]):
            if not len(part): continue
            k = m or int(size[part].max()); gx, gy = np.meshgrid(np.arange(k), np.arange(k)); x = lo[part, 0][:, None] + gx.ravel()[None]; y = lo[part, 1][:, None] + gy.ravel()[None]; d = det[part][:, None]; A, B, C = a[part], b[part], c[part]; px, py = x + 0.5 - A[:, :1], y + 0.5 - A[:, 1:]; u = (px * (C[:, 1:] - A[:, 1:]) - py * (C[:, :1] - A[:, :1])) / d; v = ((B[:, :1] - A[:, :1]) * py - (B[:, 1:] - A[:, 1:]) * px) / d; e = pad if pad < 1 else 0.02
            hit = (u >= -e) & (v >= -e) & (u + v <= 1 + e) & (x < W) & (y < W); i, j = np.nonzero(hit); K.append(y[i, j] * W + x[i, j]); T.append(part[i]); U.append(u[i, j]); V.append(v[i, j])
    K, T, U, V = map(np.concatenate, (K, T, U, V)); out = np.maximum(np.maximum(-U, -V), U + V - 1); s = np.lexsort((out > 1e-6, K)); K, T, U, V = K[s], T[s], U[s], V[s]; _, f = np.unique(K, return_index=True); K = K[f]; return K // W, K % W, T[f], np.stack([1 - U[f] - V[f], U[f], V[f]], 1)

def shade(ps):
    """How open each place is to the light, and how hollow or sharp it is there."""
    solid = [p for p in ps if p.kind != 'hair']; sp = np.concatenate([p.P[p.T3].mean(1) for p in solid]); sn = np.concatenate([p.N[p.T3].mean(1) for p in solid]); sa = np.concatenate([np.linalg.norm(np.cross(p.P[p.T3[:, 1]] - p.P[p.T3[:, 0]], p.P[p.T3[:, 2]] - p.P[p.T3[:, 0]]), axis=1) / 2 for p in solid]); r = np.random.default_rng(1); pick = r.choice(len(sp), 9000, p=sa / sa.sum()); tree = cKDTree(sp[pick]); a1 = sa.sum() / len(pick)
    for p in ps:
        out = []
        for c0 in range(0, len(p.P), 20000):
            P, N = p.P[c0:c0 + 20000], p.N[c0:c0 + 20000]; d, i = tree.query(P, k=80, distance_upper_bound=0.13, workers=6); ok = np.isfinite(d) & (d > 0.003); i = np.where(ok, i, 0); v = sp[pick][i] - P[:, None]; c = np.clip((v * N[:, None]).sum(2) / np.maximum(d, 1e-4), 0, 1) * ok; face = np.clip(-(v * sn[pick][i]).sum(2) / np.maximum(d, 1e-4), 0, 1); out.append((c * face * a1 / (np.pi * np.maximum(d, 0.008) ** 2) * (1 - np.where(ok, d, 0) / 0.13)).sum(1))
        p.ao = np.clip(1 - 1.5 * np.concatenate(out), 0.1, 1); p.cv = np.zeros(len(p.P))
        if p.kind in ('skin', 'cloth', 'rag', 'grown'): go = around(p); e = p.P[p.Q[:, 0]] - p.P[p.Q[:, 1]]; L = np.median(np.linalg.norm(e, axis=1)); a = ((go(p.P, 3) - p.P) * p.N).sum(1); b = ((go(p.P, 24) - p.P) * p.N).sum(1); p.cv = np.clip(a / L * 1.6 + b / L * 0.55, -1, 1); p.ao = go(p.ao, 2)

def layout(ps, W, reg, density):
    """Places the pieces of skin and cloth in the picture. Heads and hands get more of it."""
    isl = []
    for p in ps:
        if p.kind == 'hair' and not p.o.get('gen'): x0, y0 = p.uv.min(0); x1, y1 = p.uv.max(0); p.isl = np.zeros(len(p.uv), int); isl.append([p, 0, x0, y0, x1, y1, p.o.get('share', 0.5) * W / max(x1 - x0, y1 - y0, 1e-6), True]); continue
        e = np.concatenate([p.Q[:, [0, 1]], p.Q[:, [1, 2]], p.Q[:, [2, 3]]]); k, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(p.uv),) * 2), directed=False); p.isl = lab; t = p.T3; a3 = np.linalg.norm(np.cross(p.P[t[:, 1]] - p.P[t[:, 0]], p.P[t[:, 2]] - p.P[t[:, 0]]), axis=1); e1 = p.uv[t[:, 1]] - p.uv[t[:, 0]]; e2 = p.uv[t[:, 2]] - p.uv[t[:, 0]]; a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); A3 = np.bincount(lab[t[:, 0]], a3, k); A2 = np.bincount(lab[t[:, 0]], a2, k); n = np.maximum(np.bincount(lab, minlength=k), 1); hd = np.bincount(lab, p.W[:, reg['head']].sum(1), k) / n; hn = np.bincount(lab, p.W[:, reg['hand']].sum(1), k) / n; lo = np.full((k, 2), 1e9); hi = np.full((k, 2), -1e9); np.minimum.at(lo, lab, p.uv); np.maximum.at(hi, lab, p.uv); l3 = np.full((k, 3), 1e9); h3 = np.full((k, 3), -1e9); np.minimum.at(l3, lab, p.P); np.maximum.at(h3, lab, p.P); ext = np.linalg.norm(h3 - l3, axis=1)
        for i in range(k): f = density.get(p.name, p.o.get('dens', 1.0)) * ((1 + 1.0 * hd[i] + 0.3 * hn[i]) if p.kind == 'skin' else 1); isl.append([p, i, *lo[i], *hi[i], min(np.sqrt(A3[i] / max(A2[i], 1e-12)), 1.25 * ext[i] / max(*(hi[i] - lo[i]), 1e-9)) * f, False])
    lo, hi = 20.0, 6000.0; best = None; pad = 3 if W < 1500 else 5
    for _ in range(18):
        D = np.sqrt(lo * hi); sz = [(int(np.ceil((q[4] - q[2]) * q[6] * (1 if q[7] else D))) + pad * 2, int(np.ceil((q[5] - q[3]) * q[6] * (1 if q[7] else D))) + pad * 2) for q in isl]; pl = pack(sz, W, W)
        if pl: best = (D, pl); lo = D
        else: hi = D
    if not best: raise SystemExit('no room in the picture')
    D, pl = best
    for p in ps: p.px = np.zeros((len(p.uv), 2))
    for (p, i, x0, y0, x1, y1, k, fix), (X, Y) in zip(isl, pl): m = p.isl == i; s = k * (1 if fix else D); p.px[m] = (p.uv[m] - [x0, y0]) * s + [X + pad, Y + pad]
    return D

def bake(body, paint, size, cut, out, info, budget, want=(16800, 5000, 1300), ql=(84, 82, 74)):
    reg = region(body.base); ps = body.pieces; res = {}
    for p in ps: p.T3 = p.tris(); p.w = p.weld(); p.N = normals(p.P, p.T3, p.w)
    shade(ps); sheets = {}
    for sheet in (0, 1):
        mine = [p for p in ps if (p.kind in ('hair', 'rag')) == (sheet == 1)]
        if mine: W = size if sheet == 0 else cut; sheets[sheet] = (mine, W); res[sheet] = layout(mine, W, reg, {}); 
    for sheet, (mine, W) in sheets.items():
        for p in mine: p.pxl = p.px; p.px = p.px / W
    save(body, out, info); subprocess.run(['node', os.path.join(HERE, '..', 'thin.mjs'), out, *map(str, want)], check=True); low = json.load(open(out + '.low.json')); blob = open(out + '.low.bin', 'rb').read(); I32 = lambda o: np.frombuffer(blob, '<u4', o[1], o[0]).astype(np.int64).reshape(-1, 3)
    for sheet, (mine, W) in sheets.items():
        img = {'col': np.zeros((W, W, 3), np.float32), 'h': np.zeros((W, W), np.float32), 'sl': np.zeros((W, W, 2), np.float32), 'rough': np.full((W, W), 0.8, np.float32), 'metal': np.zeros((W, W), np.float32), 'ao': np.ones((W, W), np.float32), 'a': np.zeros((W, W), np.float32), 'nd': np.zeros((W, W, 3), np.float32), 'px': np.ones((W, W), np.float32)}; img['nd'][..., 2] = 1; mask = np.zeros((W, W), bool); frame = np.zeros((W, W, 9), np.float32); frame[..., [0, 4, 8]] = 1
        for p in mine:
            t = p.T3; ys, xs, ids, bar = raster(p.pxl[t], W); I = lambda A: np.einsum('ij,ij...->i...', bar, A[t[ids]]); tri = p.P[t]; ar = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1); q = p.pxl[t]; pa = np.abs((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])); g = np.bincount(p.isl[t[:, 0]], ar) / np.maximum(np.bincount(p.isl[t[:, 0]], pa), 1e-9); mp = np.sqrt(ar / np.maximum(pa, 1e-9)); s = np.sqrt(g[p.isl[t[:, 0]]]); mp = np.clip(mp, 0.5 * s, 2 * s)
            at = At(body, p, I(p.B0), unit(I(p.N0)), I(p.uv), mp[ids], {k: I(p.W[:, v].sum(1)) for k, v in reg.items()}); at.ao = I(p.ao); at.cv = I(p.cv); r = crowd(paint, at)
            for k, d in (('col', None), ('h', 0), ('sl', 0), ('rough', 0.8), ('metal', 0), ('a', 1)): img[k][ys, xs] = np.clip(r['col'], 0, 1) if k == 'col' else r.get(k, d)
            img['ao'][ys, xs] = at.ao; img['nd'][ys, xs] = unit(I(p.N)); img['px'][ys, xs] = at.px; mask[ys, xs] = True
            # the frame the light mesh will have there, as the shader works it out
            t = I32(low[p.name][0]); ys, xs, ids, bar = raster(p.pxl[t], W); n = unit(np.einsum('ij,ijk->ik', bar, p.N[t[ids]])); e1, e2 = p.P[t[:, 1]] - p.P[t[:, 0]], p.P[t[:, 2]] - p.P[t[:, 0]]; d1, d2 = p.pxl[t[:, 1]] - p.pxl[t[:, 0]], p.pxl[t[:, 2]] - p.pxl[t[:, 0]]; c2, c1 = np.cross(e2[ids], n), np.cross(n, e1[ids]); T = c2 * d1[ids, :1] + c1 * d2[ids, :1]; B = c2 * d1[ids, 1:] + c1 * d2[ids, 1:]; s = 1 / np.sqrt(np.maximum(np.maximum((T * T).sum(1), (B * B).sum(1)), 1e-20)); frame[ys, xs] = np.concatenate([T * s[:, None], B * s[:, None], n], 1)
            if p.kind == 'hair': img['nd'][ys, xs] = n
        ix = distance_transform_edt(~mask, return_distances=False, return_indices=True)
        for k in img: img[k] = img[k][ix[0], ix[1]] if k != 'a' else np.where(mask, img[k], 0)
        frame = frame[ix[0], ix[1]].astype(np.float64); h = img['h']; sx = np.gradient(h, axis=1) / img['px'] - img['sl'][..., 0]; sy = np.gradient(h, axis=0) / img['px'] - img['sl'][..., 1]; m = np.maximum(1, np.hypot(sx, sy) / 1.3); T, B, n = frame[..., :3], frame[..., 3:6], frame[..., 6:]; nd = img['nd'] - (sx / m)[..., None] * unit(T) - (sy / m)[..., None] * unit(B); M = np.stack([T, B, n], -1) + np.eye(3) * 1e-6; x = np.linalg.solve(M, nd[..., None])[..., 0]; x[..., 2] = np.maximum(x[..., 2], 0.25); x = unit(x)
        cav = np.clip((gaussian_filter(h, 2.5) - h) / img['px'] * 0.9, -0.15, 0.6); col = img['col'] * (1 - 0.6 * np.clip(cav, -0.3, 1))[..., None] * (0.6 + 0.4 * img['ao'])[..., None]; ao = np.clip(img['ao'] * (1 - 0.8 * np.clip(cav, 0, 1)), 0, 1)
        def sv(a, f, qq, small=False, **k):
            im = Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)); im = im.resize((W // 2, W // 2), Image.BOX) if small else im; im.save(f, quality=int(qq), method=5, **k); return os.path.getsize(f)
        f = f'{out}{"_cut" if sheet else ""}'; orm = np.stack([ao, np.clip(img['rough'], 0.04, 1), img['metal']], -1)
        for less in (1, 0.9, 0.8, 0.7, 0.6, 0.48):
            kb = sv(np.concatenate([col, img['a'][..., None]], -1), f + '_color.webp', ql[0] * less, alpha_quality=80) if sheet else sv(col, f + '_color.webp', ql[0] * less); kb += sv(x * 0.5 + 0.5, f + '_normal.webp', ql[1] * less) + sv(orm, f + '_orm.webp', ql[2] * less, W > 1100)
            if kb < budget[sheet] * 1024: break
        print(f'   sheet {sheet}: {W} px, {res[sheet]:.0f} px/m, {kb // 1024} KB', flush=True)
    return res

def crowd(paint, at, k=8):
    """Paints in eight threads: each has every eighth texel, so that all see the same mixture."""
    if at.n < 60000: return paint(at)
    def one(i): c = At(at.body, at.p, at.P[i::k], at.N[i::k], at.uv[i::k], at.px[i::k], {n: m[i::k] for n, m in at.M.items()}); c.ao = at.ao[i::k]; c.cv = at.cv[i::k]; return paint(c)
    with ThreadPoolExecutor(k) as t: rs = list(t.map(one, range(k)))
    out = {}
    for n in rs[0]:
        if not isinstance(rs[0][n], np.ndarray): out[n] = rs[0][n]; continue
        a = np.zeros((at.n,) + rs[0][n].shape[1:], np.float32)
        for i, r in enumerate(rs): a[i::k] = r[n]
        out[n] = a
    return out

def tone(at, o, r):
    """Skin over bone is pale and tight, what sank in is dark: the relief is painted as well, for a torch lights it from where one looks."""
    g = lambda k, d=0.0: o.get(k, d); f = flesh(at, o); P = at.P; c, rough = r['col'], r['rough']; b, pit, cv = f['bone'], f['pit'], at.cv; S = g('tone', 1); dark = hexc(o.get('pit', '#3a2622')); L = c @ np.array([0.3, 0.59, 0.11]); fr = 0.75 + 0.5 * step(-0.4, 0.4, fbm(P, 30, 3, 401))
    c = mix(c, L[:, None] * dark * 2.6 + dark * 0.12, np.clip(pit * 0.5 * fr * S, 0, 0.8)); hollow = np.clip(cv, 0, 1); c = c * (1 - 0.45 * S * hollow)[:, None]; c = mix(c, c * hexc(o.get('deep', '#b06a5a')), hollow * 0.5 * S); sharp = np.clip(-cv, 0, 1); c = c * (1 + 0.35 * S * np.clip(sharp + 0.6 * b, 0, 1))[:, None]; c = mix(c, c @ np.array([0.3, 0.59, 0.11])[:, None] * np.array([1.06, 1.0, 0.9]), b * 0.45 * S)
    rough = np.clip(rough - 0.16 * b * S + 0.14 * pit * S, 0.1, 1); c, h, rough = ice(at, c, r['h'], rough, o); return dict(r, col=c, h=h, rough=rough)

def worn(at, o, r):
    """Cloth: dirt in the folds, wear on their backs, ice on top."""
    cv = at.cv; c = r['col'] * (1 - 0.5 * np.clip(cv, 0, 1))[:, None] * (1 + 0.3 * np.clip(-cv, 0, 1))[:, None]; c, h, rough = ice(at, c, r['h'], r['rough'], o or {}); return dict(r, col=c, h=h, rough=rough)

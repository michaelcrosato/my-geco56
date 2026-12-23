# The arms seen in first person, made from MakeHuman's base mesh (CC0): cut out, given bones that curl round their own x axis, and painted from code.
# blender -b --factory-startup -P pipeline/hands/build.py -- <folder with base.obj, default.mhskel, default_weights.mhw and the two targets> <out folder>
import bpy, bmesh, json, sys, os
sys.path.append(os.environ.get("PY_EXTRA", ""))
import numpy as np
from mathutils import Matrix, Vector
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
rng = np.random.default_rng(7)

# ---- the right arm of a grown man, in a frame of its own: +Z where the knuckles point, +Y to the thumb, +X out of the palm, origin on the skin of the palm
V, F, g = [], [], ''
for l in open(SRC + '/base.obj'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'g': g = p[1]
    elif p[0] == 'f' and g == 'body': F.append([int(q.split('/')[0]) - 1 for q in p[1:]])
V = np.array(V)
for t in ('caucasian-male-young', 'universal-male-young-averagemuscle-averageweight'):
    for l in open(f'{SRC}/{t}.target'):
        p = l.split()
        if len(p) == 4 and p[0].isdigit(): V[int(p[0])] += [float(x) for x in p[1:]]
V *= 0.1
sk = json.load(open(SRC + '/default.mhskel')); W0 = json.load(open(SRC + '/default_weights.mhw'))['weights']
J = lambda b, e='head': V[sk['joints'][sk['bones'][b][e]]].mean(0)
unit = lambda v: v / np.linalg.norm(v)
wrist, idx, pin = J('wrist.R'), J('finger2-1.R'), J('finger5-1.R')
Z = unit((idx + pin) / 2 - wrist); Y = unit((idx - pin) - Z * np.dot(idx - pin, Z)); X = np.cross(Y, Z); M = np.stack([X, Y, Z])
BONES = ['arm', 'hand'] + [f'{f}{i}' for f in ('thumb', 'index', 'middle', 'ring', 'little') for i in (1, 2, 3)]
MAP = {'lowerarm01.R': 0, 'lowerarm02.R': 0, 'wrist.R': 1, **{f'metacarpal{i}.R': 1 for i in (1, 2, 3, 4)}, **{f'finger{f}-{i}.R': 2 + (f - 1) * 3 + i - 1 for f in range(1, 6) for i in (1, 2, 3)}}
w = np.zeros((len(V), len(BONES)))
for b, k in MAP.items():
    for i, x in W0[b]: w[i, k] += x
keep = [q for q in F if all(w[a].sum() > 0.5 for a in q)]; ids = sorted({a for q in keep for a in q}); at = {a: i for i, a in enumerate(ids)}
P = (V[ids] - wrist) @ M.T; w = w[ids]; w /= w.sum(1, keepdims=True); faces = [[at[a] for a in q] for q in keep]
order = np.argsort(-w, 1)[:, 4:]; np.put_along_axis(w, order, 0, 1); w /= w.sum(1, keepdims=True)
loc = lambda p: M @ (p - wrist)
mid = (loc(idx) + loc(pin)) / 2 - np.array([0, 0, 0.014]); near = (np.hypot(P[:, 1] - mid[1], P[:, 2] - mid[2]) < 0.014) & (P[:, 0] > mid[0]); O = np.array([P[near, 0].mean(), mid[1], mid[2]]); P -= O
loc = lambda p: M @ (p - wrist) - O
heads = [loc(J('lowerarm01.R')), loc(J('wrist.R'))] + [loc(J(f'finger{f}-{i}.R')) for f in range(1, 6) for i in (1, 2, 3)]
tails = [loc(J('wrist.R')), loc((idx + pin) / 2)] + [loc(J(f'finger{f}-{i}.R', 'tail')) for f in range(1, 6) for i in (1, 2, 3)]
heads, tails = np.array(heads), np.array(tails)
axes = [np.array([0., 1, 0])] * 2
for f in range(5):
    a, b, c, d = heads[2 + f * 3], heads[3 + f * 3], heads[4 + f * 3], tails[4 + f * 3]; n = np.cross(unit(b - a), unit(d - c)); ref = np.array([0, 1., 0]) if f else np.array([0.25, -0.75, 0.6])
    n = unit(n) if np.linalg.norm(n) > 0.05 else ref; n = n if np.dot(n, ref) > 0 else -n
    axes += [unit(n + ref * (1.6 if f else 0.8))] * 3
frames = []
for i in range(len(BONES)):
    z = unit(tails[i] - heads[i]); x = unit(axes[i] - z * np.dot(axes[i], z)); frames.append(np.stack([x, np.cross(z, x), z], 1))
print('verts', len(P), 'faces', len(faces), 'length', heads[1] - heads[0])

# ---- mesh, normals, two islands: back and palm
def mesh(name, P, faces):
    m = bpy.data.meshes.new(name); m.from_pydata([list(p) for p in P], [], faces); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
arm = mesh('skin', P, faces)
def solo(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
solo(arm); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
# The side a face is on: which way it looks, measured from the middle line of its own finger, so that curled tips stay whole.
bm = bmesh.new(); bm.from_mesh(arm.data); bm.faces.ensure_lookup_table(); bone = w.argmax(1)
def side(f):
    k = np.bincount([bone[v.index] for v in f.verts], minlength=len(BONES)).argmax(); n = np.array(f.normal); return float(n @ (-frames[k][:, 1] if k > 1 else np.array([1., 0, 0])))
s = np.array([side(f) for f in bm.faces])
for _ in range(6): s = np.array([0.5 * s[f.index] + 0.5 * np.mean([s[n.index] for e in f.edges for n in e.link_faces]) for f in bm.faces])
for e in bm.edges: e.seam = bool(len(e.link_faces) == 2 and (s[e.link_faces[0].index] > 0) != (s[e.link_faces[1].index] > 0))
bm.to_mesh(arm.data); bm.free()
solo(arm); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.012); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=0.012, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
# The hand is what one looks at: the forearm gets a third of its share of the picture.
ul = arm.data.uv_layers.active.data
for sgn in (True, False):
    L_ = [(l, arm.data.loops[l].vertex_index) for q in arm.data.polygons if (s[q.index] > 0) == sgn and w[list(q.vertices), :2].sum(1).mean() > 0.97 and P[list(q.vertices), 2].mean() < 0.02 for l in q.loop_indices]; z = np.array([P[v][2] for _, v in L_]); uvs = np.array([ul[l].uv[:] for l, _ in L_]); zw = heads[1][2] - 0.012
    far = z < zw; g_ = unit(uvs[far & (z < zw - 0.1)].mean(0) - uvs[np.abs(z - zw) < 0.02].mean(0)); base = uvs[np.abs(z - zw) < 0.012] @ g_; base = base.mean()
    for (l, v), q in zip(L_, uvs):
        d = q @ g_ - base
        if d > 0: ul[l].uv = q - g_ * d * 0.68
solo(arm); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=0.01, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')

# ---- painting: every texel knows its place in space
def noise(p, s, seed=0):
    q = p * s + seed * 17.3; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f); r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = ((i[:, 0] + dx) * 73856093 ^ (i[:, 1] + dy) * 19349663 ^ (i[:, 2] + dz) * 83492791 ^ seed * 7919) & 0xffffffff; h = (h * 2654435761 & 0xffffffff) ^ (h >> 13); h = (h * 1597334677 & 0xffffffff) / 4294967296
                r = r + h * (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
    return r * 2 - 1
def cells(p, s, seed=0):
    q = p * s; i = np.floor(q).astype(np.int64); a = np.full(len(p), 9.); b = np.full(len(p), 9.)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = i + [dx, dy, dz]; o = []
                for k in range(3): h = (c[:, 0] * 73856093 ^ c[:, 1] * 19349663 ^ c[:, 2] * 83492791 ^ (seed + k) * 15485863) & 0xffffffff; h = (h * 2654435761 & 0xffffffff) ^ (h >> 15); o.append((h * 2246822519 & 0xffffffff) / 4294967296)
                d = np.linalg.norm(c + np.stack(o, 1) - q, axis=1); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return a, b
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
bump = lambda x, r: np.exp(-(x / r) ** 2)
def raster(o, size, extra):
    m = o.data; m.calc_loop_triangles(); uv = np.array([l.uv[:] for l in m.uv_layers.active.data]); pos = np.array([v.co[:] for v in m.vertices]); nor = np.array([v.normal[:] for v in m.vertices]); n = 6 + extra.shape[1]
    buf = np.zeros((size, size, n)); mask = np.zeros((size, size), bool); scale = np.ones((size, size))
    for t in m.loop_triangles:
        T = uv[list(t.loops)] * size - 0.5; vi = list(t.vertices); data = np.concatenate([pos[vi], nor[vi], extra[vi]], 1); lo = np.maximum(np.floor(T.min(0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(T.max(0)).astype(int) + 2, size)
        xs, ys = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); d = (T[1, 1] - T[2, 1]) * (T[0, 0] - T[2, 0]) + (T[2, 0] - T[1, 0]) * (T[0, 1] - T[2, 1])
        if abs(d) < 1e-9: continue
        a = ((T[1, 1] - T[2, 1]) * (xs - T[2, 0]) + (T[2, 0] - T[1, 0]) * (ys - T[2, 1])) / d; b = ((T[2, 1] - T[0, 1]) * (xs - T[2, 0]) + (T[0, 0] - T[2, 0]) * (ys - T[2, 1])) / d; c = 1 - a - b; ok = (a >= -0.02) & (b >= -0.02) & (c >= -0.02)
        buf[ys[ok], xs[ok]] = np.stack([a[ok], b[ok], c[ok]], 1) @ data; mask[ys[ok], xs[ok]] = True
        area = np.linalg.norm(np.cross(pos[vi[1]] - pos[vi[0]], pos[vi[2]] - pos[vi[0]])); scale[ys[ok], xs[ok]] = np.sqrt(max(area, 1e-12) / abs(d))
    return buf, mask, scale
def spread(img, mask, n=14):
    img, m = img.copy(), mask.copy()
    for _ in range(n):
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r, q = np.roll(img, st, ax), np.roll(m, st, ax); add = q & ~m; img[add] = r[add]; m |= add
    img[~m] = img[mask].mean(0); return img
def relief(h, mask, scale):
    H = spread(h[..., None], mask, 6)[..., 0]; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * scale); gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * scale); n = np.stack([-gx, -gy, np.ones_like(H)], -1); n[~mask] = [0, 0, 1]; n /= np.linalg.norm(n, axis=-1, keepdims=True); return spread(n, mask) * 0.5 + 0.5
def save(name, img):
    h, wd = img.shape[:2]; im = bpy.data.images.new(name, wd, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; px = np.ones((h, wd, 4), np.float32); px[..., :3] = np.clip(img, 0, 1); im.pixels.foreach_set(px.ravel()); im.filepath_raw = f'{OUT}/{name}.png'; im.file_format = 'PNG'; im.save()

SIZE = 1024
buf, mask, scale = raster(arm, SIZE, w); D = buf[mask]; p, n, ww = D[:, :3], D[:, 3:6], D[:, 6:]
finger = np.stack([ww[:, 2 + f * 3:5 + f * 3].sum(1) for f in range(5)], 1); fi = finger.argmax(1); isf = smooth(0.35, 0.65, finger.max(1)); hand = 1 - smooth(0.2, 0.8, ww[:, 0])
# along: metres past the first knuckle of its finger, measured joint by joint; back: 1 on the back of it, -1 inside
along = np.zeros(len(p)); back = -n[:, 0].copy(); joints = np.zeros((len(p), 3)); across = np.zeros(len(p)); radius = np.full(len(p), 0.009)
for f in range(5):
    sel = np.where(finger[:, f] > 0.2)[0]; k0 = 2 + f * 3; run = 0; best = np.full(len(sel), 1e9); L = [np.linalg.norm(tails[k0 + i] - heads[k0 + i]) for i in range(3)]
    for i in range(3):
        q = (p[sel] - heads[k0 + i]) @ frames[k0 + i]; t = q[:, 2]; c = np.clip(t, -0.02 if i == 0 else 0, L[i] + (0.02 if i == 2 else 0)); d = np.linalg.norm(q - np.stack([0 * c, 0 * c, c], 1), axis=1); u = d < best; best[u] = d[u]; along[sel[u]] = run + t[u]; back[sel[u]] = (n[sel[u]] @ frames[k0 + i][:, 1]); across[sel[u]] = q[u, 0]; run += L[i]
    joints[sel] = [0, L[0], L[0] + L[1]]
tip = np.array([sum(np.linalg.norm(tails[2 + f * 3 + i] - heads[2 + f * 3 + i]) for i in range(3)) for f in range(5)])[fi]; dorsal, palm = smooth(-0.1, 0.45, back), smooth(-0.1, 0.45, -back)
wob = noise(p, 260, 3) * 0.0011 + noise(p, 700, 4) * 0.0004
def folds(width, lines, seed): # thin creases that run across a finger near its joints
    r = np.zeros(len(p))
    for j, reach in ((1, 1.0), (2, 0.6)):
        x = along - joints[:, j] + wob; near_ = bump(x, width * reach)
        r += near_ * np.maximum(0, np.sin(x * lines + noise(p, 380, seed) * 1.6)) ** 2
    return r * isf
def inner(depth=1): # the deep lines inside the fingers and the palm
    r = np.zeros(len(p))
    for j in range(3): x = along - joints[:, j] - (0.004 if j == 0 else 0) + wob; r += bump(x, 0.0007) + 0.55 * bump(x - 0.0024, 0.0005) * (j > 0)
    r *= isf; q = p + np.stack([wob * 2] * 3, 1)
    for c, rr, wd in (((0.0, 0.052, -0.045), 0.050, 0.0009), ((0.0, 0.105, 0.012), 0.098, 0.0007), ((0.0, -0.075, 0.075), 0.106, 0.0008)): r += bump(np.hypot(q[:, 1] - c[1], q[:, 2] - c[2]) - rr, wd) * (1 - isf) * hand
    return r * palm * depth
knuckle = np.zeros(len(p))
for f in range(1, 5): knuckle += bump(np.linalg.norm(p - heads[2 + f * 3], axis=1), 0.013) * smooth(0.1, 0.6, -n[:, 0]) * (1 - 0.0)
pip = sum(bump(along - joints[:, j], 0.007) for j in (1, 2)) * isf * dorsal; q = p - loc(J('wrist.R'))
wristlines = sum(bump(q[:, 2] - 0.004 - k * 0.0065 + wob * 1.5, 0.0008) for k in range(2)) * smooth(0, 0.5, n[:, 0]) * 0.8
nail = smooth(tip - 0.0135, tip - 0.0125, along) * smooth(0.55, 0.72, back) * isf * smooth(0.0085, 0.0072, np.abs(across)); fold_ = smooth(tip - 0.0152, tip - 0.0135, along) * smooth(0.36, 0.56, back) * isf * (1 - nail)
vein = np.zeros(len(p))
for k in range(5): a = noise(p * [1, 1, 0.45], 62, 40 + k); vein = np.maximum(vein, bump(a, 0.05) * smooth(-0.1, 0.5, noise(p, 30, 60 + k)))
vein *= (1 - isf) * smooth(0.2, 0.7, -n[:, 0]) * smooth(-0.11, 0.02, p[:, 2] + 0.09)
ca, cb = cells(p, 900, 1); skin = np.minimum(1, (cb - ca) * 2.2); pore = noise(p, 1500, 9)
tendon = sum(bump((p[:, 1] - (heads[2 + f * 3][1] * (0.55 + 0.45 * np.clip((p[:, 2] + 0.08) / 0.1, 0, 1)))), 0.0028) for f in range(1, 5)) * (1 - isf) * smooth(0.3, 0.8, -n[:, 0]) * hand
h = skin * 0.00007 * (0.5 + 0.5 * dorsal) + pore * 0.00002 - folds(0.0062, 2300, 5) * dorsal * 0.00042 - inner() * 0.0006 - wristlines * 0.00045 + vein * 0.0005 + tendon * 0.0007
h = h * (1 - nail) + nail * (0.00022 + 0.00004 * np.sin(across * 5200)) - bump(along - (tip - 0.0138), 0.0006) * smooth(0.4, 0.7, back) * isf * 0.0003
def img(c): a = np.zeros((SIZE, SIZE, 3)); a[mask] = c; return spread(a, mask)
def hgt(c): a = np.zeros((SIZE, SIZE)); a[mask] = c; return a
mix = lambda a, b, t: a + (np.asarray(b) - a) * t[:, None]
blot = noise(p, 45, 11) * 0.5 + noise(p, 120, 12) * 0.3 + noise(p, 420, 13) * 0.2
c = np.ones((len(p), 3)) * [0.86, 0.80, 0.78]; c = mix(c, [0.93, 0.80, 0.77], palm * hand * 0.8); c = mix(c, [0.90, 0.62, 0.58], np.clip(knuckle * 0.5 + pip * 0.75, 0, 1) * 0.75); c = mix(c, [0.93, 0.66, 0.62], smooth(tip - 0.016, tip, along) * isf * 0.55)
c = mix(c, [0.70, 0.74, 0.78], vein * 0.38); c *= (1 + blot * 0.045)[:, None]; c = mix(c, [0.93, 0.70, 0.60], smooth(0.25, 0.8, noise(p, 34, 15)) * 0.16)
c *= (1 - np.clip(folds(0.0062, 2300, 5) * dorsal * 0.30 + inner() * 0.3 + wristlines * 0.3 + (1 - skin) * 0.05 + fold_ * 0.12, 0, 0.6))[:, None]
c = mix(c, np.array([0.95, 0.76, 0.72]), nail * 0.8); c = mix(c, [0.98, 0.93, 0.87], nail * smooth(tip - 0.0025, tip - 0.0012, along)); c = mix(c, [0.98, 0.88, 0.84], nail * bump(along - (tip - 0.012), 0.0015) * 0.5); c *= (1 - bump(along - (tip - 0.0138), 0.0005) * smooth(0.4, 0.7, back) * isf * 0.35)[:, None]
grime = smooth(0.1, 0.7, noise(p, 70, 21) + noise(p, 210, 22) * 0.6); c = mix(c, c * [0.74, 0.70, 0.66], grime * 0.13); save('hand_skin', img(c)); save('hand_skin_n', relief(hgt(h), mask, scale))
# Glove: leather, seams along the sides of the fingers, a padded guard over the knuckles, stitches.
ga, gb = cells(p + np.stack([noise(p, 300, 30 + k) * 0.0008 for k in range(3)], 1), 620, 5); grain = np.minimum(1, (gb - ga) * 1.8); seam = bump(back, 0.13) * isf + bump(n[:, 0], 0.1) * (1 - isf) * hand; thread = seam * (np.sin((along * isf + p[:, 2] * (1 - isf)) * 2600) > 0)
pad = smooth(0.0, 0.0035, 0.0165 - np.abs(p[:, 2] - heads[5][2] + 0.002 + (p[:, 1] - heads[5][1]) * -0.42 - 0.004)) * smooth(0.25, 0.5, -n[:, 0]) * smooth(0.0, 0.004, p[:, 1] - heads[14][1] + 0.008) * smooth(0.0, 0.004, heads[5][1] + 0.011 - p[:, 1]); rib = pad * (0.5 + 0.5 * np.sin(p[:, 1] * 760)); edge = pad * (1 - pad) * 4
crease = folds(0.0085, 1250, 33) * dorsal + inner() * 0.5 + bump(noise(p, 75, 35), 0.07) * (1 - isf) * hand * 0.5 * (1 - pad); wear = smooth(0.1, 0.8, noise(p, 90, 36) + noise(p, 330, 37) * 0.5 + pip * 0.7 + knuckle * 0.6 + smooth(tip - 0.012, tip, along) * isf * 0.5)
h = grain * 0.00011 * (1 - pad * 0.7) - crease * 0.0009 - bump(seam - 1, 0.35) * 0.0006 + thread * 0.0003 + pad * 0.0016 + rib * 0.0007 - edge * 0.0006 + noise(p, 130, 38) * 0.0004
c = np.ones((len(p), 3)) * 0.62; c *= (1 + blot * 0.06 - (1 - grain) * 0.16 - np.clip(crease, 0, 1) * 0.38 - bump(seam - 1, 0.3) * 0.3)[:, None]; c = mix(c, [0.86, 0.82, 0.77], wear * 0.24); c = mix(c, [0.80, 0.78, 0.74], thread * 0.4); c = mix(c, c * 0.72, pad * 0.8); c = mix(c, c * [0.8, 0.74, 0.66], grime * 0.22)
save('hand_glove', img(c)); save('hand_glove_n', relief(hgt(h), mask, scale))

# ---- sleeve: a tube of cloth with real folds, wide at the elbow, a stitched cuff at the wrist
R_, S_ = 46, 30; A0, A1 = heads[0], heads[1]; ax = unit(A1 - A0); A0 = A0 - ax * 0.05; e1 = unit(np.array([1., 0, 0]) - ax * ax[0]); e2 = np.cross(ax, e1); LEN = np.linalg.norm(A1 - A0); rel = P - A0; t_ = rel @ ax; r_ = np.linalg.norm(rel - np.outer(t_, ax), axis=1); an = np.arctan2(rel @ e2, rel @ e1)
sv, sf, suv, param = [], [], [], []
for i in range(R_ + 1):
    k = min(i, R_ - 1) / (R_ - 1); last = i == R_
    for jj in range(S_ + 1):
        a = jj / S_ * 2 * np.pi; near_ = (np.abs(t_ - k * LEN) < 0.02) & (np.abs(np.angle(np.exp(1j * (an - a)))) < 0.5); body = r_[near_].max() if near_.any() else 0.045
        param.append((k, a, max(0.027, body), last))
bodyr = np.array([q[2] for q in param]).reshape(R_ + 1, S_ + 1); bodyr[:, -1] = bodyr[:, 0]
for _ in range(5): bodyr[:, :-1] = (bodyr[:, :-1] * 2 + np.roll(bodyr[:, :-1], 1, 1) + np.roll(bodyr[:, :-1], -1, 1)) / 4; bodyr[1:-1] = (bodyr[1:-1] * 2 + bodyr[:-2] + bodyr[2:]) / 4; bodyr[:, -1] = bodyr[:, 0]
def fold3(k, a): # cloth gathers above the cuff and hangs below the arm
    s = np.sin(k * 40 + 1.7 * np.sin(a + 0.7) + 1.1 * np.sin(2 * a + k * 9)) * 0.5 + np.sin(k * 71 + 2.2 * np.sin(a * 2 - 1.3) + 0.8) * 0.32; g_ = smooth(0.1, 0.8, k) * smooth(0.955, 0.86, k); return np.sign(s) * np.abs(s) ** 0.8 * (0.0013 + 0.0037 * g_) * smooth(0.965, 0.93, k)
for i in range(R_ + 1):
    for jj in range(S_ + 1):
        k, a, _, last = param[i * (S_ + 1) + jj]; cuff = smooth(0.93, 0.945, k); r = bodyr[i, jj] + 0.0075 + 0.009 * (1 - k) + fold3(k, a) - 0.0022 * cuff + 0.0022 * bump(k - 0.995, 0.02)
        if last: r -= 0.006; k -= 0.01
        sv.append(A0 + ax * (k * LEN * 0.985) + (e1 * np.cos(a) + e2 * np.sin(a)) * r); suv.append((jj / S_, i / R_))
for i in range(R_):
    for jj in range(S_): a = i * (S_ + 1) + jj; sf.append([a, a + 1, a + S_ + 2, a + S_ + 1])
sleeve = mesh('sleeve', sv, sf); ul = sleeve.data.uv_layers.new()
for l in sleeve.data.loops: ul.data[l.index].uv = suv[l.vertex_index]
sleeve.data.update(); c0 = np.array(sleeve.data.polygons[S_ * 9].center); print('sleeve looks out', np.dot(np.array(sleeve.data.polygons[S_ * 9].normal), (c0 - A0) - ax * ((c0 - A0) @ ax)) > 0)
u, v = np.meshgrid((np.arange(512) + 0.5) / 512, (np.arange(512) + 0.5) / 512); a = u.ravel() * 2 * np.pi; k = v.ravel(); q = np.stack([np.cos(a) * 0.045, np.sin(a) * 0.045, k * LEN], 1)
weave = np.sin(u.ravel() * 512 * np.pi / 2) * np.sin(v.ravel() * 512 * np.pi / 2 + np.pi * u.ravel() * 128); f2 = fold3(k, a); fine = noise(q, 85, 50) * 0.6 + noise(q, 190, 51) * 0.4; stitch = sum(bump(k - x, 0.0022) for x in (0.935, 0.985)) * (np.sin(u.ravel() * 2 * np.pi * 62) > -0.2); groove = bump(k - 0.926, 0.004)
h = weave * 0.00009 + fine * 0.0011 * smooth(0.95, 0.9, k) - stitch * 0.0004 - groove * 0.0009 + bump(np.angle(np.exp(1j * (a - 4.4))), 0.02) * 0.0006
sc = np.full((512, 512), 0.045 * 2 * np.pi / 512); full = np.ones((512, 512), bool); save('hand_sleeve_n', relief(h.reshape(512, 512), full, sc))
c = np.ones((len(k), 3)) * (0.78 + fine * 0.07 + np.clip(f2 / 0.005, -1, 1) * 0.16 + weave * 0.035 + noise(q, 28, 52) * 0.06 - groove * 0.3)[:, None]; c = mix(c, [0.95, 0.93, 0.9], stitch * 0.45); c = mix(c, c * [0.76, 0.70, 0.62], smooth(0.0, 0.8, noise(q, 40, 53) + noise(q, 160, 54) * 0.5 + smooth(0.8, 1, k) * 0.5) * 0.2); save('hand_sleeve', c.reshape(512, 512, 3))

# ---- the same hand as a toy: blown up, melted together, few triangles
toy = mesh('toy', P, faces); solo(toy); me = toy.data; cut = [np.linalg.norm(a) for a in P]
for vtx in me.vertices: f = w[vtx.index, 2:].sum(); vtx.co += vtx.normal * (0.0042 * f + 0.0022)
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary]); bm.to_mesh(me); bm.free()
m = toy.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.0034; s_ = toy.modifiers.new('s', 'SMOOTH'); s_.factor = 0.5; s_.iterations = 9; d_ = toy.modifiers.new('d', 'DECIMATE')
dg = bpy.context.evaluated_depsgraph_get(); d_.ratio = min(1, 1500 / max(1, len(toy.evaluated_get(dg).data.polygons) * 2)); dg.update()
for mod in list(toy.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
from mathutils.kdtree import KDTree
kd = KDTree(len(P)); [kd.insert(Vector(q), i) for i, q in enumerate(P)]; kd.balance(); tw = np.zeros((len(toy.data.vertices), len(BONES)))
for vtx in toy.data.vertices:
    for co, i, d in kd.find_n(vtx.co, 4): tw[vtx.index] += w[i] / (d + 1e-4)
tw /= tw.sum(1, keepdims=True); order = np.argsort(-tw, 1)[:, 4:]; np.put_along_axis(tw, order, 0, 1); tw /= tw.sum(1, keepdims=True)

def dump(o, weights):
    m = o.data; m.calc_loop_triangles(); uvs = m.uv_layers.active; key, pos, nor, uv, jw, idx = {}, [], [], [], [], []
    for t in m.loop_triangles:
        for l, vi in zip(t.loops, t.vertices):
            q = tuple(np.round(uvs.data[l].uv[:], 5)) if uvs else (0, 0); kk = (vi, q)
            if kk not in key: key[kk] = len(pos); pos.append(list(m.vertices[vi].co)); nor.append(list(m.vertices[vi].normal)); uv.append([q[0], 1 - q[1]]); jw.append([float(x) for x in weights[vi]])
            idx.append(key[kk])
    print(o.name, len(pos), 'verts', len(idx) // 3, 'tris'); return dict(pos=pos, nor=nor, uv=uv, w=jw, idx=idx)
one = np.zeros((len(sv), len(BONES))); one[:, 0] = 1
json.dump(dict(bones=BONES, parent=[-1, 0] + [1 if i == 0 else 2 + f * 3 + i - 1 for f in range(5) for i in range(3)], head=heads.tolist(), tail=tails.tolist(), frame=[f.tolist() for f in frames], skin=dump(arm, w), sleeve=dump(sleeve, one), toy=dump(toy, tw)), open(OUT + '/hands.json', 'w'))

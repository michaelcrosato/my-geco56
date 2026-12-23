# How skin, cloth, hair and eyes look, texel by texel. Heights are metres, colours 0..1.
import numpy as np
from scipy.ndimage import gaussian_filter
from bake import IMG, hexc, mix, picture, sample, unit
from noise import cells, fbm, noise, ridge, step
lum = lambda c: c @ np.array([0.3, 0.59, 0.11]); BLOOD = np.array([0.17, 0.012, 0.01]); OLD = np.array([0.13, 0.035, 0.022])
def soft(f, size=1024, s=22):
    k = ('soft', f, size)
    if k not in IMG: im = picture(f, size); IMG[k] = np.stack([gaussian_filter(im[..., c], s) for c in range(3)], -1)
    return IMG[k]
def near(at, p, r): return np.exp(-(np.linalg.norm(at.P - p, axis=1) / r) ** 2)

def skin(at, o):
    """tex: the scanned-like picture. own: a colour of its own instead (creatures). Every other word is an amount, 0..1."""
    g = lambda k, d=0: o.get(k, d); P, N, M, J, n = at.P, at.N, at.M, at.J, at.n; tex = o['tex']; t = sample(picture(tex, 2048), at.uv); s = sample(soft(tex), at.uv); det = np.clip(lum(t) / np.maximum(lum(s), 0.05), 0.35, 1.7); h = np.zeros(n); rough = np.full(n, g('rough', 0.66)); b = at.body; eyes, mouth = b.eye0, b.mouth0; ey = [eyes['l'], eyes['r']]
    face = M['head'] * step(-0.02, 0.05, P[:, 2] - J['head'][2]); hf = np.clip(det - 1, -0.5, 0.25); h += hf * 0.0011 * (1 + face)  # painted wrinkles become real ones
    h += fbm(P, 520, 2, 3) * 0.00007 + fbm(P, [90, 90, 90], 3, 5) * 0.00018 * g('bumpy', 1)
    if 'own' in o:
        a = hexc(o['own']); c = mix(a, hexc(o.get('own2', o['own'])), step(-0.25, 0.45, fbm(P, 7, 4, 11))) * (0.55 + 0.45 * det)[:, None]; keep = g('keep', 0.25); c = mix(c, t, keep)
    else: c = t * g('light', 0.9); c = mix(lum(c)[:, None] * np.ones(3), c, g('sat', 0.95)); c = c * hexc(o['tint']) if 'tint' in o else c
    m = fbm(P, 26, 4, 21); c = c * (1 + 0.16 * g('mottle', 0.3) * m)[:, None]
    if g('blotch'): k = step(0.12, 0.55, fbm(P, 11, 4, 31)) * g('blotch'); c = mix(c, c * hexc(o.get('blotchy', '#a85a5e')) * 1.15, k)
    # bones and what lies on them
    tor = M['torso']; y0, y1 = J['spine_01'][1], J['upperarm_l'][1]; thin = step(-0.3, 0.6, N[:, 2]) * 0 + 1
    if g('ribs'):
        ph = (P[:, 1] + 0.42 * P[:, 2] - 0.55 * np.maximum(0, 0.07 - np.abs(P[:, 0]))) / g('ribgap', 0.031); r = (0.5 + 0.5 * np.cos(ph * 2 * np.pi + 0.5 * noise(P, 9, 8))) ** 0.8; arch = 0.12 * step(0, 0.7, N[:, 2]) * (1 - step(0.02, 0.13, np.abs(P[:, 0]))); k = tor * step(y0 + 0.035, y0 + 0.085, P[:, 1] - arch) * (1 - step(y1 - 0.07, y1 + 0.02, P[:, 1])) * step(0.012, 0.035, np.abs(P[:, 0])) * thin; h += r * k * 0.0085 * g('ribs'); c = c * (1 - 0.38 * (1 - r) * k * g('ribs'))[:, None]
        st = np.exp(-(P[:, 0] / 0.012) ** 2) * tor * step(0.2, 0.6, N[:, 2]); h -= st * 0.003 * g('ribs')
        a, _, d = at.limb('clavicle_l', 'upperarm_l'); del a, d
    if g('spine'):
        back = tor * step(0.1, 0.6, -N[:, 2]) + M['neck'] * step(0.1, 0.6, -N[:, 2]); w = np.exp(-(P[:, 0] / 0.016) ** 2); v = (0.5 + 0.5 * np.cos(P[:, 1] / 0.034 * 2 * np.pi)); h += back * w * (0.004 + 0.009 * v) * g('spine'); c = c * (1 - 0.3 * back * w * (1 - v) * g('spine'))[:, None]; h -= back * np.exp(-((np.abs(P[:, 0]) - 0.035) / 0.014) ** 2) * 0.004 * g('spine')
    if g('sinew'):
        for A, B, nm, cnt in [(f'{x}_{q}', f'{y}_{q}', z, k) for q in 'lr' for x, y, z, k in (('upperarm', 'lowerarm', 'arm', 5), ('lowerarm', 'hand', 'arm', 7), ('thigh', 'calf', 'leg', 6), ('calf', 'foot', 'leg', 6))]:
            t1, a1, d1 = at.limb(A, B); k = M[nm] * step(-0.03, 0.05, t1) * (1 - step(0.95, 1.03, t1)) * ((P[:, 0] > 0) == (B[-1] == 'l')); r = ridge(np.stack([np.cos(a1) * cnt * 0.32, np.sin(a1) * cnt * 0.32, t1 * 1.1], 1), 1.0, 2, 41); h += (step(0.35, 0.95, r)) * k * 0.0042 * g('sinew'); c = c * (1 - 0.25 * k * g('sinew') * (1 - step(0.2, 0.7, r)))[:, None]
        t1, a1, d1 = at.limb('neck_01', 'head'); k = M['neck']; r = ridge(np.stack([np.cos(a1) * 1.9, np.sin(a1) * 1.9, t1 * 0.6], 1), 1, 1, 43); h += step(0.4, 1, r) * k * 0.004 * g('sinew')
        for q in 'lr':
            for f in ('index', 'middle', 'ring', 'pinky'):
                A, B = J[f'hand_{q}'], J[f'{f}_01_{q}']; d = B - A; L = np.linalg.norm(d); d = d / L; v = P - A; t1 = v @ d; e = np.linalg.norm(v - t1[:, None] * d, axis=1); h += np.exp(-(np.maximum(0, e - 0.011) / 0.004) ** 2) * M['hand'] * step(0.01, 0.03, t1) * (1 - step(L, L + 0.015, t1)) * 0.0022 * g('sinew') * step(0, 0.5, np.abs(N[:, 2]))
    if g('veins'):
        w = P + 0.02 * np.stack([noise(P, 14, 51), noise(P, 14, 52), noise(P, 14, 53)], 1); v = np.maximum(step(0.9, 0.985, ridge(w, 13, 1, 54)), 0.7 * step(0.9, 0.99, ridge(w, 27, 1, 55))) * step(-0.5, 0.25, fbm(P, 5, 2, 56)); h += gaussish(v) * 0.0011 * g('veins'); c = mix(c, c * hexc(o.get('vein', '#5a6488')), v * 0.8 * min(1, g('veins')))
    if g('wrinkles'): w = ridge(P + 0.012 * fbm(P, 20, 2, 61)[:, None], [34, 95, 34], 3, 62); h -= step(0.45, 0.95, w) * 0.0016 * g('wrinkles'); c = c * (1 - 0.22 * g('wrinkles') * step(0.5, 0.95, w))[:, None]
    if g('swollen'): w = fbm(P, 24, 3, 65); h += w * 0.004 * g('swollen')
    if g('scales'): e, i = cells(P, g('scale', 0.012), 5); h += step(0, 0.35, e) * 0.0012 * g('scales'); c = c * (0.6 + 0.4 * step(0.02, 0.3, e))[:, None]
    if g('burn'):
        e, i = cells(P + 0.014 * np.stack([fbm(P, 30, 2, 71), fbm(P, 30, 2, 72), fbm(P, 30, 2, 73)], 1), g('plate', 0.034), 7); e2, _ = cells(P, 0.012, 9); deep = 1 - step(0.02, 0.13, e); fine = 1 - step(0.0, 0.12, e2); where = step(-0.35, 0.3, fbm(P, 4, 3, 74) + g('burn') - 0.45); coal = mix(hexc('#191412'), hexc('#3a2d28'), step(-0.2, 0.7, fbm(P, 40, 3, 75))); raw = mix(hexc('#5e1610'), hexc('#8e3a1c'), step(-0.2, 0.6, fbm(P, 60, 2, 76))); c = mix(c * hexc('#a0584a'), coal, where); c = mix(c, raw, deep * where); c = c * (1 - 0.35 * fine * where * (1 - deep))[:, None]; h += where * (step(0.02, 0.2, e) * 0.0032 - fine * 0.0008); rough = mix(rough[:, None], np.where(deep > 0.5, 0.3, 0.82)[:, None], where)[:, 0]
    if g('raw'):  # skin gone, wet flesh below, with strands
        w = step(0.62 - 0.6 * g('raw'), 0.78 - 0.5 * g('raw'), 0.5 + 0.5 * fbm(P, o.get('rawsize', 8), 4, 81)); e = np.clip(4 * w * (1 - w), 0, 1); st = ridge(P, [70, 16, 70], 2, 82); f = mix(hexc('#4a100e'), hexc('#8c2f26'), st) ; c = mix(c, f, w); c = c * (1 - 0.5 * e)[:, None]; h -= w * (0.0022 - 0.0014 * st); rough = np.where(w > 0.5, 0.26, rough)
    if g('seams'):  # a doll: gaps where its parts meet
        cut = np.zeros(n)
        for q in 'lr':
            for A, B, x in (('upperarm', 'lowerarm', 0.0), ('lowerarm', 'hand', 0.0), ('hand', 'middle_01', 0.0), ('thigh', 'calf', 0.12), ('calf', 'foot', 0.0), ('calf', 'foot', 0.93)): t1, _, d1 = at.limb(f'{A}_{q}', f'{B}_{q}'); L = np.linalg.norm(J[f'{B}_{q}'] - J[f'{A}_{q}']); mm = M['arm'] + M['hand'] + M['leg'] + M['foot'] + 0.5 * tor; cut = np.maximum(cut, np.exp(-((t1 - x) * L / 0.0028) ** 2) * (d1 < 0.13) * step(0.3, 0.6, mm) * ((P[:, 0] > 0) == (q == 'l')))
        for y in (J['spine_02'][1] - 0.02, J['neck_01'][1] + 0.035): cut = np.maximum(cut, np.exp(-((P[:, 1] - y) / 0.0028) ** 2) * (1 - M['arm']) * (1 - M['hand']))
        h -= cut * 0.004; c = c * (1 - 0.85 * cut)[:, None]; e, _ = cells(P + 0.02 * fbm(P, 12, 2, 91)[:, None], 0.16, 12); k = (1 - step(0.002, 0.014, e)) * step(0, 0.35, fbm(P, 3.5, 2, 92)); c = c * (1 - 0.75 * k)[:, None]; h -= k * 0.0012; chip = step(0.62, 0.68, fbm(P, 16, 4, 93)); c = mix(c, hexc('#5d5348') * (0.8 + 0.2 * m)[:, None], chip); h -= chip * 0.0009; rough = np.where(chip > 0.5, 0.85, rough + 0.12 * m)
    # hollows of the eyes, lips, nose
    e = np.maximum(near(at, ey[0] + [0, -0.002, 0.012], 0.024), near(at, ey[1] + [0, -0.002, 0.012], 0.024)); c = mix(c, c * hexc(o.get('hollow', '#4a2c34')), np.clip(e * 1.5, 0, 1) * g('hollows', 0.12))
    if g('gore'):  # an old mouthful, running down
        x, y = P[:, 0], P[:, 1]; mw = mouth['w'] * o.get('wide', 1.3); a = np.exp(-(np.maximum(0, np.abs(x) - mw) / 0.008) ** 2); run = step(-0.1, 0.5, noise(P * [1, 0.12, 0.3], 95, 101) + 0.35 * noise(P * [1, 0.2, 0.3], 200, 102) - 0.9 * step(0.02, 0.2 * g('gore') + 0.02, mouth['y'] - y)); k = a * run * (y < mouth['y'] + 0.012) * step(0, 0.03, P[:, 2] - J['head'][2] + 0.02) * (M['head'] + M['neck'] + tor); rim = near(at, np.array([0, mouth['y'], mouth['z']]), mw * 0.95) * step(-0.35, 0.25, fbm(P, 60, 3, 103)); k = np.clip(np.maximum(k, rim), 0, 1) * min(1, g('gore') * 1.6); c = mix(c, mix(BLOOD, OLD, step(-0.3, 0.3, fbm(P, 50, 2, 104))), k * 0.92); rough = rough * (1 - k) + 0.3 * k; h += k * 0.0003
    if g('hands'):  # dark, dirty ends
        k = np.zeros(n)
        for q in 'lr': t1, _, _ = at.limb(f'lowerarm_{q}', f'middle_01_{q}'); k = np.maximum(k, step(0.45, 1.05, t1 + 0.18 * fbm(P, 22, 3, 111)) * ((P[:, 0] > 0) == (q == 'l')) * (M['arm'] + M['hand'])); t1, _, _ = at.limb(f'calf_{q}', f'foot_{q}'); k = np.maximum(k, step(0.6, 1.15, t1 + 0.18 * fbm(P, 22, 3, 112)) * ((P[:, 0] > 0) == (q == 'l')) * (M['leg'] + M['foot']))
        c = mix(c, hexc(o.get('ends', '#1c1512')) * (0.8 + 0.3 * det)[:, None], k * g('hands')); rough = rough + 0.1 * k
    c, h, rough = grime(at, o, c, h, rough)
    lips = o.get('lips'); 
    if lips: k = np.clip(near(at, np.array([0, mouth['y'], mouth['z'] + 0.004]), mouth['w'] * 0.75) * 1.4 - 0.35, 0, 1) * step(0.012, 0.005, np.abs(P[:, 1] - mouth['y'])); c = mix(c, c * hexc(lips) * 1.3, k * 0.6); rough = rough - 0.12 * k
    if 'beard' in o: J0 = J['head']; k = M['head'] * step(0.0, 0.035, P[:, 2] - J0[2]) * (1 - step(mouth['y'] + 0.016, mouth['y'] + 0.03, P[:, 1] - 0.35 * np.maximum(0, np.abs(P[:, 0]) - 0.03))) * (0.8 + 0.2 * fbm(P, 45, 2, 121)); f = 0.5 + 0.5 * noise(P * [1, 0.35, 1], 900, 122); lipz = near(at, np.array([0, mouth['y'], mouth['z'] + 0.004]), 0.021) * step(0.011, 0.006, np.abs(P[:, 1] - mouth['y'])); k = k * (1 - np.clip(lipz * 1.8, 0, 1)); c = mix(c, hexc(o['beard']) * (0.6 + 0.7 * f)[:, None], k * o.get('bearded', 0.45) * (0.55 + 0.45 * f)); h += k * f * 0.0004; rough = rough + 0.15 * k
    if g('wet'): d = fbm(P, 55, 3, 131); rough = rough * (1 - g('wet')) + g('wet') * (0.2 + 0.13 * d); c = c * (1 - 0.18 * g('wet')); drop = step(0.8, 0.95, noise(P * [1, 0.45, 1], 210, 132)); h += drop * 0.0006 * g('wet')
    if g('frost'): k = step(-0.05, 0.9, fbm(P, 30, 5, 141) + 0.6 * np.clip(N[:, 1], -0.3, 1) + g('frost') - 0.7); f = 0.8 + 0.2 * noise(P, 700, 142); c = mix(c, hexc('#93a7b6') * f[:, None], k * 0.7); h += k * (0.001 + 0.0006 * noise(P, 380, 143)); rough = rough * (1 - k) + 0.62 * k
    return dict(col=c, h=h, rough=np.clip(rough, 0.08, 1), metal=0)
gaussish = lambda v: v * v * (3 - 2 * v)

def grime(at, o, c, h, rough):
    g = lambda k, d=0: o.get(k, d); P = at.P
    above = lambda f, share, soft: step(*(np.quantile(f, 1 - min(0.97, share)) + np.array([-soft, soft])), f)  # covers this share of the piece
    if g('dirt'): f = fbm(P, 9, 5, 151) + 0.35 * (1 - step(0, 0.6, P[:, 1])); k = above(f, 0.85 * g('dirt'), 0.6) * (0.35 + 0.65 * g('dirt')); c = mix(c, hexc(o.get('dirty', '#372c20')) * (0.85 + 0.25 * fbm(P, 80, 2, 152))[:, None], k * 0.7); rough = rough * (1 - k) + 0.88 * k
    if g('blood'):  # soaked from the throat down, smeared, spattered
        J = at.J; q = P - (J['spine_03'] + [0, 0.02, 0.1]); f = fbm(P * [1, 0.4, 1], 8, 5, o.get('seed', 0) + 161) + 1.5 * np.exp(-(q[:, 0] / 0.1) ** 2 - (np.maximum(0, -q[:, 1]) / 0.34) ** 2 - (np.maximum(0, q[:, 1]) / 0.12) ** 2) * (at.N[:, 2] > -0.2) + 0.5 * at.M['hand']; k = above(f, 0.42 * g('blood'), 0.13); sp = step(0.72, 0.8, noise(P, 75, 162)) * above(f, 1.1 * g('blood'), 0.2); k = np.clip(np.maximum(k * (1 - 0.9 * at.M['head']), sp * (1 - 0.5 * at.M['head'])), 0, 1); wetb = step(0.3, 0.9, 0.5 + 0.5 * fbm(P, 20, 3, 163)) * k; edge = 4 * k * (1 - k); c = mix(c, c * hexc('#7a2a20'), np.clip(k * 2, 0, 1)); c = mix(c, mix(OLD, BLOOD, wetb), k * (0.86 + 0.08 * wetb)); c = c * (1 - 0.25 * edge)[:, None]; rough = rough * (1 - k) + (0.66 - 0.36 * wetb) * k
    return c, h, rough

def cloth(at, o):
    p = at.p; P, N, M = at.P, at.N, at.M; mat = p.o.get('mat') or {}; f = mat.get('diffuseTexture'); g = lambda k, d=0: o.get(k, p.o.get(k, d)); h = np.zeros(at.n); sl = np.zeros((at.n, 2)); rough = np.full(at.n, g('rough', 0.82)); metal = 0
    c = sample(picture(f, 2048), at.uv) if f else np.tile(np.array(mat.get('color', [0.8] * 3))[None], (at.n, 1)); L = lum(c)
    if g('sat', 1) != 1: c = mix(L[:, None] * np.ones(3), c, g('sat'))
    w = at.J['pelvis'][1] + 0.04 + g('waist', 0); tints = [(g('tint', None), np.ones(at.n)), (g('top', None), step(w - 0.004, w + 0.004, P[:, 1])), (g('bottom', None), 1 - step(w - 0.004, w + 0.004, P[:, 1]))]
    for t, k in tints:
        if t: ref = max(0.06, np.percentile(L[k > 0.5], 60) if (k > 0.5).any() else 0.5); c = mix(c, hexc(t) * np.clip(L / ref, 0.25, 1.7)[:, None], k)
    if mat.get('normalmapTexture'): nn = sample(picture(mat['normalmapTexture'], 2048), at.uv) * 2 - 1; sl = nn[:, :2] / np.maximum(nn[:, 2:3], 0.3) * g('bumps', 1.0)
    if p.o.get('gen') or g('folds'):
        k = g('folds', 1.0); arms = M['arm']; q = P + 0.03 * np.stack([noise(P, 7, 1), noise(P, 7, 2), noise(P, 7, 3)], 1); el = np.zeros(at.n)
        for s in 'lr': el = np.maximum(el, np.maximum(near(at, at.J['lowerarm_' + s], 0.11), near(at, at.J['upperarm_' + s], 0.13)))
        ax = unit(at.J['hand_l'] - at.J['upperarm_l']); d = np.where(P[:, :1] > 0, (P * ax).sum(1, keepdims=True), (P * ax * [-1, 1, 1]).sum(1, keepdims=True))[:, 0]; ringy = np.stack([d * 1.0, 0.25 * P[:, 1], 0.25 * P[:, 2]], 1); h += arms * (0.35 + el) * (ridge(ringy + 0.03 * noise(P, 9, 5)[:, None], 17, 2, 6) - 0.4) * 0.006 * k
        drape = ridge(q * [1, 0.16, 1], 9, 2, 8); low = 1 - step(-0.05, 0.3, P[:, 1] - at.J['pelvis'][1] + 0.1); h += (1 - arms) * (drape - 0.4) * (0.0035 + 0.009 * low) * k; h += (1 - arms) * np.exp(-((P[:, 1] - at.J['spine_01'][1]) / 0.09) ** 2) * (ridge(q * [0.35, 1.2, 0.35], 15, 2, 9) - 0.4) * 0.005 * k; c = c * (0.93 + 0.1 * drape)[:, None]
    if p.o.get('gen') or g('weave'): h += (np.sin(P[:, 1] * 2600) * np.sin((P[:, 0] + P[:, 2]) * 2600)) * 0.00005; c = c * (1 + 0.035 * fbm(P, 60, 3, 171))[:, None]
    for y in g('lines', []): k = np.exp(-((P[:, 1] - y) / 0.0022) ** 2); h -= k * 0.0012; c = c * (1 - 0.35 * k)[:, None]
    if g('button') and g('button')[1] > g('button')[0]:
        y0, y1, step_ = g('button')
        ys = np.arange(y0, y1, step_); i = np.argmin(np.abs(P[:, 1:2] - ys[None]), 1); d = np.hypot(P[:, 0] - g('bx', 0.03), P[:, 1] - ys[i]); k = step(0.0085, 0.007, d) * (N[:, 2] > 0.3); h += k * 0.0025; c = mix(c, hexc(g('buttons', '#d8d4c8')), k); e = np.exp(-((P[:, 0] - g('bx', 0.03) + 0.022) / 0.0018) ** 2) * (N[:, 2] > 0.2); h -= e * 0.0015; c = c * (1 - 0.4 * e)[:, None]
    for (x, y, wd, hg) in g('pockets', []): d = np.maximum(np.abs(P[:, 0] - x) - wd, np.abs(P[:, 1] - y) - hg); k = (N[:, 2] > 0.1); h += step(0.001, -0.001, d) * k * 0.0022; e = np.exp(-((d + 0.004) / 0.0011) ** 2) * k; h -= e * 0.0006; c = c * (1 - 0.3 * np.exp(-(d / 0.0018) ** 2) * k)[:, None]
    if g('lapel'): f = (P[:, 1] - (g('vtop') - g('vneck'))) * 0.55 - np.abs(P[:, 0]); on = (N[:, 2] > -0.2) * (P[:, 1] > g('vtop') - g('vneck') - 0.03); wd = 0.058 * step(-0.02, 0.09, P[:, 1] - (g('vtop') - g('vneck'))); k = step(-0.0015, 0.0015, f + wd) * on; e = np.exp(-((f + wd + 0.001) / 0.0035) ** 2) * on; h += k * 0.0035; c = c * (1 - 0.45 * e + 0.05 * k)[:, None]
    if g('cuffs'): t1 = np.maximum(at.limb('upperarm_l', 'hand_l')[0] * (P[:, 0] > 0), at.limb('upperarm_r', 'hand_r')[0] * (P[:, 0] <= 0)); e = np.exp(-((t1 - g('cuffs')) / 0.006) ** 2) * M['arm']; c = c * (1 - 0.35 * e)[:, None]; h -= e * 0.0012
    if g('badge'): x, y, wd, hg, cc = g('badge'); d = np.maximum(np.abs(P[:, 0] - x) - wd, np.abs(P[:, 1] - y) - hg); k = step(0.0006, -0.0006, d) * (N[:, 2] > 0.1); c = mix(c, hexc(cc) * (0.85 + 0.3 * (np.sin(P[:, 1] * 900) > 0.3) * (np.abs(P[:, 0] - x) < wd * 0.6))[:, None], k); h += k * 0.001; rough = rough * (1 - k) + 0.3 * k
    for (y, hg, cc) in g('bands', []): k = step(hg + 0.0015, hg, np.abs(P[:, 1] - y)); c = mix(c, hexc(cc) * (0.9 + 0.1 * noise(P, 400, 5))[:, None], k); h += k * 0.0006; rough = rough * (1 - k) + 0.45 * k
    if g('camo'): a, b, d = [step(-0.02, 0.02, fbm(P, 9, 3, 180 + i)) for i in range(3)]; q = mix(hexc(g('camo')[0]), hexc(g('camo')[1]), a); q = mix(q, hexc(g('camo')[2]), b * a); q = mix(q, hexc(g('camo')[3]), d * (1 - a)); c = q * np.clip(L / max(0.05, np.median(L)), 0.4, 1.5)[:, None]
    if g('worn'): k = step(0.1, 0.7, fbm(P, 22, 4, 191)) * g('worn'); c = mix(c, lum(c)[:, None] * np.ones(3) * 1.25 + 0.03, k * 0.5)
    c, h, rough = grime(at, {**p.o, **o}, c, h, rough)
    if g('wet'): rough = rough * (1 - g('wet')) + g('wet') * 0.3; c = c * (1 - 0.4 * g('wet'))
    if g('frost'): k = step(-0.1, 0.9, fbm(P, 26, 5, 141) + 0.8 * np.clip(N[:, 1], -0.3, 1) + g('frost') - 0.7); c = mix(c, hexc('#94a6b2') * (0.85 + 0.15 * noise(P, 600, 142))[:, None], k * 0.85); h += k * 0.0012
    a = np.ones(at.n)
    if p.kind == 'rag':  # torn from the hem up, with holes
        up = P[:, 1] - g('hem', P[:, 1].min()); th = np.arctan2(P[:, 0], P[:, 2] - at.J['pelvis'][2]); tear = 0.5 + 0.5 * noise(np.stack([th * 4, 0 * th, up * 0.8], 1), 1.4, 201) * 0.8 + 0.25 * noise(np.stack([th * 15, 0 * th, up * 4], 1), 1.6, 202); a = step(-0.012, 0.012, up - g('torn', 0.3) * np.clip(tear, 0, 1.2)); hole = step(g('holes', 0.62), g('holes', 0.62) - 0.03, 0.5 + 0.5 * fbm(P * [1, 0.55, 1], 12, 4, 203)); a = np.minimum(a, hole)
        e = M['arm'] * step(0.55, 1.05, at.limb('lowerarm_l', 'hand_l')[0] * (P[:, 0] > 0) + at.limb('lowerarm_r', 'hand_r')[0] * (P[:, 0] <= 0)); a = np.minimum(a, 1 - step(0.02, 0.06, e - 0.55 - 0.45 * noise(P, 40, 204))); c = c * (0.65 + 0.35 * a)[:, None]
    return dict(col=c, h=h, sl=sl, rough=np.clip(rough, 0.15, 1), metal=metal, a=a)

def paint(o):
    """o: { skin, eye, hair, <piece name>: words }"""
    def go(at):
        p = at.p; k = p.kind; w = o.get(p.name, {})
        if k == 'skin': return skin(at, o['skin'])
        if k in ('cloth', 'rag'): return cloth(at, w)
        if k == 'eye':
            e = o.get('eye', {}); c = sample(picture(e.get('tex') or p.o['mat']['diffuseTexture'], 1024), at.uv); r = 0.06; m = 0.0
            if e.get('own'): d = np.minimum(np.linalg.norm(at.P - at.body.eye0['l'] - [0, 0, at.body.eyeR0], axis=1), np.linalg.norm(at.P - at.body.eye0['r'] - [0, 0, at.body.eyeR0], axis=1)) / at.body.eyeR0; iris = step(0.62, 0.5, d); c = mix(hexc(e['own']) * (0.85 + 0.15 * fbm(at.P, 200, 3, 3))[:, None], hexc(e.get('iris', e['own'])), iris); c = mix(c, hexc(e.get('pupil', e.get('iris', e['own']))), step(0.24, 0.17, d)); m = e.get('shine', 0) * iris
            else: c = c * 0.92
            up = np.clip((at.P[:, 1] - at.body.eye0['l'][1]) / at.body.eyeR0, 0, 1); return dict(col=c * (1 - 0.35 * up)[:, None], rough=r, metal=m)
        if k == 'mouth': c = sample(picture(p.o['mat']['diffuseTexture'], 512), at.uv) if p.o.get('mat', {}).get('diffuseTexture') else np.tile(np.array([[0.75, 0.68, 0.55]]), (at.n, 1)); t = o.get('teeth'); c = lum(c)[:, None] * hexc(t) * 1.2 if t else c * 0.8; return dict(col=mix(c, BLOOD, o.get('gums', 0) * step(-0.2, 0.4, fbm(at.P, 120, 3, 5))), rough=0.22)
        if k == 'hair':
            f = p.o['mat'].get('diffuseTexture'); im = picture(f, p.o.get('res', 1024), 'RGBA'); s = sample(im, at.uv); c, a = s[:, :3], s[:, 3]; t = p.o.get('tint'); L = lum(c); ok = a > 0.4; ref = np.percentile(L[ok], 65) if ok.any() else 0.5; c = hexc(t) * np.clip(L / max(ref, 0.03), 0.25, 2.0)[:, None] if t else c; return dict(col=c, a=np.clip(a * p.o.get('gain', 1.15), 0, 1), rough=0.5)
        raise SystemExit('nobody paints ' + k)
    return go

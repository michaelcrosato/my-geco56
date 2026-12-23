# python3 -I build.py <raw folder> <out folder> [name …]      raw: mpfb/ and packs/ (see ../real.mjs)
import json, os, sys; sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.environ.get('GECO_PYLIB') or os.path.join(HERE, '..', '..', '..', '.cache', 'pylib')]
import numpy as np
from bake import Body, bake, hexc, save, unit, picture
from mh import Base, Piece, Src, normals, read_mhmat, smooth
from noise import noise, step
import grow, sculpt
from paint import paint, skin
from people import PEOPLE
from monsters import MONSTERS
os.environ['OMP_NUM_THREADS'] = '3'; raw, out = sys.argv[1:3]; src = Src(raw); base = Base(src); os.makedirs(out, exist_ok=True)
tex = lambda n: read_mhmat(src.find(n + '.mhmat'))['diffuseTexture']
GLOVE = 'toigo_gloves_short'
def garment(b, n, w):
    J = b.J; y = J['upperarm_l'][1]; hip = J['thigh_l'][1]
    if n == 'coat': b.shell(n, hem=J['calf_l'][1] + 0.06, sleeve=0.97, gap=0.026, relax=26, open=0.03, vneck=0.2, flare=0.16, part='', **{'mat': {'color': [0.86, 0.87, 0.86]}}); return dict(pockets=[(0.115, hip - 0.02, 0.06, 0.075), (-0.115, hip - 0.02, 0.06, 0.075), (0.09, y - 0.13, 0.042, 0.05)], badge=(0.09, y - 0.105, 0.026, 0.016, '#e9e6da'), lapel=1, cuffs=0.88, dirt=0.04, rough=0.86, folds=1.2, **w)
    if n == 'trench': b.shell(n, hem=J['calf_l'][1] - 0.02, sleeve=0.99, gap=0.03, relax=26, open=0.03, vneck=0.24, flare=0.24, neck=0.012, mat={'color': [0.42, 0.35, 0.26]}); return dict(pockets=[(0.12, hip - 0.0, 0.05, 0.06), (-0.12, hip - 0.0, 0.05, 0.06)], bands=[(J['spine_01'][1], 0.021, '#3a2e20')], lapel=1, cuffs=0.9, dirt=0.12, folds=1.3, rough=0.7, **w)
    if n == 'scrubs': b.shell('trousers', hem=0.075, legs=1, sleeve=0, gap=0.014, relax=10, mat={'color': [0.8] * 3}); b.pieces[-1].keep(b.pieces[-1].P[b.pieces[-1].Q][:, :, 1].mean(1) < hip + 0.12); b.shell(n, hem=hip - 0.09, sleeve=0.42, gap=0.022, relax=18, vneck=0.12, mat={'color': [0.8] * 3}); return dict(pockets=[(0.085, y - 0.14, 0.045, 0.055)], folds=1.1, **w)
    if n == 'fatigues': b.shell(n, hem=hip - 0.07, sleeve=0.97, gap=0.015, relax=10, neck=0.015, mat={'color': [0.8] * 3}); w = dict(w); bt = w.pop('button', 0); return dict(pockets=[(0.085, y - 0.11, 0.05, 0.055), (-0.085, y - 0.11, 0.05, 0.055)], folds=1.2, button=(hip, y, 0.085) if bt else (hip, hip, 1), bx=0.0, buttons='#8d8a80', **w)
    if n == 'vest': b.shell(n, hem=J['spine_01'][1] - 0.03, sleeve=0.06, gap=0.034, relax=16, vneck=0.09, mat={'color': [0.8] * 3}, dens=0.9); y1 = J['spine_01'][1]; return dict(pockets=[(x, y1 + 0.075, 0.032, 0.06) for x in (-0.11, -0.037, 0.037, 0.11)] + [(-0.08, y - 0.1, 0.045, 0.035)], bands=[(y1 + 0.19, 0.008, '#26251f'), (y1 + 0.225, 0.008, '#26251f')], folds=0.35, rough=0.88, weave=1, **w)
    if n == 'gown': b.shell(n, hem=J['calf_l'][1] + 0.02, sleeve=0.45, gap=0.024, relax=24, flare=0.14, mat={'color': [0.8] * 3}); return dict(folds=1.4, **w)
def eyes(b, blind):
    if not blind: b.add('low-poly', 'eye', hides=False); b.pieces[-1].name = 'eyes'
    b.add('teeth_base', 'mouth', hides=False, detail=0.5); b.pieces[-1].name = 'teeth'; b.add('tongue01', 'mouth', hides=False, detail=0.4); b.pieces[-1].name = 'tongue'
def shut(b, blank):
    """Skin grows over the eyes; a doll loses its whole face."""
    p = b.pieces[0]; w = p.weld(); P = p.P; e = [b.eye['l'], b.eye['r']]
    m = np.maximum(*[np.exp(-(np.linalg.norm((P - q - [0, 0.002, 0.008]) / [1.25, 1, 1], axis=1) / 0.021) ** 4) for q in e]); p.P = smooth(P, p.Q, m, 90, 0.6, w)
    for q in e: d = np.linalg.norm((p.P - q) / [1.2, 1, 1], axis=1); p.P[:, 2] -= np.exp(-(d / 0.02) ** 2) * (0.0 if blank else 0.006)
    if blank: j = b.J['head']; f = step(j[1] - 0.01, j[1] + 0.03, p.P[:, 1]) * step(0.015, 0.05, p.P[:, 2] - j[2]) * step(0.078, 0.066, np.abs(p.P[:, 0])); p.P = smooth(p.P, p.Q, f, 260, 0.7, w)
def fangs(b, wide, color_uv):
    """Needles along both lips."""
    m = b.mouth; rows = []; r = np.random.default_rng(4); sk = b.pieces[0]
    for up in (1, 0):
        k = 15 if up else 13
        for i in range(k):
            x = (i / (k - 1) * 2 - 1) * m['w'] * 1.02; q = np.array([x, m['y'] + (0.004 if up else -0.004), m['z']]); L = (0.011 + 0.008 * r.random()) * (1.35 if i in (3, k - 4) else 1); z = m['z'] - 0.0075 - (x / m['w']) ** 2 * 0.016; a = 2 * np.pi * np.arange(4) / 4; R = 0.0021; B = np.stack([x + np.cos(a) * R, np.full(4, m['y'] + (0.0075 if up else -0.0075)), z + np.sin(a) * R], 1); tip = np.array([[x * 0.97 + r.normal() * 0.0012, m['y'] + (0.0075 - L if up else L - 0.0075), z + 0.001]]); rows.append((np.concatenate([B, tip]), up))
    del q; P = np.concatenate([x[0] for x in rows]); F = np.concatenate([[[i * 5 + j, i * 5 + (j + 1) % 4, i * 5 + 4, i * 5 + 4] if up else [i * 5 + (j + 1) % 4, i * 5 + j, i * 5 + 4, i * 5 + 4] for j in range(4)] for i, (_, up) in enumerate(rows)]); n = len(b.base.bones); W = np.zeros((len(P), n + 8), np.float32); u = np.repeat([x[1] for x in rows], 5).astype(bool); W[u, b.base.at['head']] = 1; W[~u, n + 3] = 1; uv = np.stack([P[:, 0] + 0.05 * u, P[:, 1]], 1); p = Piece('fangs', P, uv, F, F, W, 'mouth', detail=2.0); b.pieces.append(p)
def muzzle(b, k):
    """Pulls the lower face forward into a snout."""
    j = b.J['head']; m = b.mouth
    for p in b.pieces:
        f = np.clip((p.W[:, b.base.at['head']] + p.W[:, len(b.base.bones):].sum(1)), 0, 1) * step(0.03, 0.075, p.P[:, 2] - j[2]) * np.exp(-(np.maximum(0, p.P[:, 1] - m['y'] - 0.018) / 0.026) ** 2); p.P[:, 2] += f * (p.P[:, 2] - j[2] - 0.02) * (k - 1); p.P[:, 0] *= 1 - 0.24 * f * (np.abs(p.P[:, 0]) < 0.08)
    b.mouth['z'] += (m['z'] - j[2] - 0.02) * (k - 1)
def make(name):
    pers = name in PEOPLE; s = (PEOPLE if pers else MONSTERS)[name]; shape = {**s['shape'], 'more': dict(s['face'] if pers else s['warp'])}
    b = Body(base, shape); b.tris = 0; o = {}; sk = dict(s['skin']); sk['tex'] = tex(sk['tex']); b.skin(dens=1.0, detail=1); eyes(b, s.get('blind')); o['skin'] = sk
    if pers:
        o['eye'] = dict(tex=tex(s['eye'])); worn = [n for n, _ in s['wear']]
        for n, w in s['wear']:
            w = dict(w); kind = w.pop('kind', 'cloth'); part = w.pop('part', '')
            if n in ('coat', 'trench', 'scrubs', 'fatigues', 'vest', 'gown'): o[n] = garment(b, n, w); o['trousers'] = {k: v for k, v in o[n].items() if k in ('tint', 'dirt', 'folds')} if n == 'scrubs' else {}
            else: n2 = GLOVE if n == 'gloves' else n; b.add(n2, 'cloth', part='glasses' if kind == 'glasses' else part, loose=kind == 'glasses' or part == 'hat', dens=0.8 if 'shoes' in n or 'boots' in n else 1.0, detail=0.7 if 'shoes' in n or 'boots' in n else 1.0); o[n2] = w
        if s['hair']: b.add(s['hair'][0], 'hair', tint=s['hair'][1], share=0.72, part='', hides=False)
        b.add('eyebrow%03d' % (1 + len(name) % 12), 'hair', tint=s['hair'][1] if s['hair'] else '#4a3c30', share=0.24, res=256, hides=False, gain=1.3); b.add('eyelashes01', 'hair', tint='#120d0b', share=0.2, res=256, hides=False, gain=1.4)
    else:
        o['eye'] = s.get('eye', {}); o['teeth'] = s.get('teeth'); o['gums'] = s.get('gums', 0)
        if s.get('blind'): shut(b, s.get('blank'))
        for n, w in s.get('clothes', []): b.add(n, 'cloth', detail=0.7 if 'boots' in n else 1.0); o[n] = w
        if s.get('muzzle'): muzzle(b, s['muzzle'])
        if s.get('fangs'): fangs(b, 1, None)
        if s.get('rags'): r = dict(s['rags']); hem = r.pop('hem') * b.J['spine_03'][1] / 1.32; b.shell('rags', hem=hem, sleeve=r.pop('sleeve'), gap=r.pop('gap', 0.018), relax=20, flare=r.pop('flare', 0.18), vneck=r.pop('vneck', 0.1), open=r.pop('open', 0), neck=r.pop('neck', 0.0), mat={'color': [0.8] * 3}); b.pieces[-1].kind = 'rag'; b.pieces[-1].o['loose'] = True; q = b.pieces[-1]; r.pop('waisted', 0) and q.keep(q.P[q.Q][:, :, 1].mean(1) < b.J['thigh_l'][1] + 0.15); o['rags'] = dict(hem=hem, folds=0.35, **r)
        if s.get('robe'):
            r = dict(s['robe']); b.add('donitz_monk_robe', 'rag', loose=True, detail=0.8); b.add('donitz_monk_robe_hood', 'rag', loose=True)
            for n in ('donitz_monk_robe', 'donitz_monk_robe_hood'): o[n] = dict(r, hem=0.02 if n.endswith('robe') else -9, sat=0.2)
            b.hidden = {v for v in b.hidden if base.V[v, 1] * 0.1 < 0.35 or True}
        if s.get('hair'): b.add(s['hair'][0], 'hair', tint=s['hair'][1], share=0.6 if s.get('rags') else 0.9, hides=False)
    if s.get('grin') or not pers: face(b, s.get('grin', 0), s.get('askew', 1))
    b.layers(); b.eye0 = {k: v.copy() for k, v in b.eye.items()}; b.mouth0 = dict(b.mouth); b.eyeR0 = b.eyeR
    if not pers: return creature(b, s, o, name, out, shape)
    b.pose(s.get('bend')); b.ground(); cut2 = not pers and (s.get('rags') or s.get('robe')); size = 1536 if pers else 1024
    d = bake(b, paint(o), size=size, cut=1024 if cut2 else 512, out=f'{out}/{name}', budget=(340, 180) if cut2 else (560, 90)); save(b, f'{out}/{name}', dict(name=name, tags=s['tags'] + (' person people human' if pers else ' monster horror creature scary enemy'), person=pers, sex='m' if shape['male'] > 0.5 else 'f', moves=s.get('moves', ''), face=s.get('face', ''), double=bool({'coat', 'trench', 'gown'} & set(o)), cutsize=1024 if cut2 else 512, skinc=s['skin'].get('own', '')))
    kb = sum(os.path.getsize(f'{out}/{f}') for f in os.listdir(out) if f.startswith((name + '_color', name + '_normal', name + '_orm', name + '_cut')) ) // 1024; print(f'{name:18} {sum(len(p.T3) for p in b.pieces):6} tris  {kb} KB  {d[0]:.0f} px/m  tall {max(p.P[:, 1].max() for p in b.pieces):.2f}', flush=True)
def face(b, grin, askew):
    """Lips shrink back from the teeth, and no face stays even."""
    m = b.mouth; n = len(b.base.bones); hd = b.base.at['head']
    for p in b.pieces:
        w = np.clip(p.W[:, hd] + p.W[:, n:n + 8].sum(1), 0, 1); P = p.P
        if p.name == 'skin' and grin:
            low = p.W[:, n + 3] > 0.5; d = np.hypot((P[:, 0]) / (m['w'] * 1.15), (P[:, 1] - m['y']) / 0.017); k = np.exp(-d ** 4) * step(m['z'] - 0.045, m['z'] - 0.02, P[:, 2]) * w; p.P[:, 1] += k * np.where(low, -0.006, 0.0075) * grin; p.P[:, 2] -= k * 0.0035 * grin
        if p.name in ('teeth', 'tongue') and grin: p.P[:, 2] += 0.0035 * grin; up = p.W[:, n + 3] < 0.5; p.P[:, 1] += np.where(up, -0.001, 0.0015) * grin
        if askew: q = p.P * 1.0; f = np.stack([noise(q, [5, 9, 5], 701), noise(q, [6, 5, 5], 702), 0.6 * noise(q, 8, 703)], 1) - [[noise(np.array([[0, m['y'] + 0.06, m['z'] - 0.05]]), [5, 9, 5], 701)[0], 0, 0]]; p.P = p.P + f * (0.0085 * askew * w)[:, None]
def creature(b, s, o, name, out, shape):
    """The frightening ones are sculpted."""
    sculpt.carve(b, o)
    if s.get('locks'): grow.locks(b, **s['locks'])
    if s.get('sails'): grow.sails(b)
    if s.get('crystals'): grow.crystals(b, s['crystals'])
    for p in b.pieces:
        if not hasattr(p, 'B0'): p.B0 = p.P.copy(); p.N0 = normals(p.P, p.tris(), p.weld())
    b.pose(s.get('bend')); b.ground(); cut2 = any(k in s for k in ('rags', 'robe', 'sails', 'locks')); old = paint(o); hc = lambda k, d: hexc(s.get(k, d))
    def go(at):
        n = at.p.name
        if n == 'ice': return grow.icy(at)
        if n == 'locks': return grow.lank(at, hc('locktint', '#17130f'))
        if n == 'sails': return grow.sheet(at, dict(a=hc('sheet', '#6b5148'), b=hc('sheetvein', '#2a1210')))
        if at.p.kind == 'skin': return sculpt.tone(at, o['skin'], skin(at, o['skin']))
        r = old(at); return sculpt.worn(at, o.get(n), r) if at.p.kind in ('cloth', 'rag') else grow.stringy(at, r) if at.p.kind == 'hair' and s.get('lank') else r
    size = int(os.environ.get('GECO_SIZE') or s.get('size', 2048))
    d = sculpt.bake(b, go, size=size, cut=1024 if cut2 else 512, out=f'{out}/{name}', budget=(980, 330) if cut2 else (1180, 150), want=s.get('want', (16800, 5000, 1300)), info=dict(name=name, twin=s.get('twin'), stance=s.get('stance', ''), tags=s['tags'] + ' monster horror creature scary enemy', person=False, sex='m' if shape['male'] > 0.5 else 'f', moves=s.get('moves', ''), face=s.get('face', ''), double=False, size=size, cutsize=1024 if cut2 else 512, skinc=s['skin'].get('own', '')))
    print(f'{name:18} {sum(len(p.T3) for p in b.pieces):6} tris  {d[0]:.0f} px/m  tall {max(p.P[:, 1].max() for p in b.pieces):.2f}', flush=True)
if __name__ == '__main__':
    from multiprocessing import Pool
    todo = sys.argv[3:] or [*PEOPLE, *MONSTERS]
    with Pool(min(4, len(todo))) as p: p.map(make, todo, chunksize=1)

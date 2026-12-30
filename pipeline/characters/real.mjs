// Realistic people and frightening creatures: bodies from real/*.py (MakeHuman data, CC0) on the 'universal' skeleton.
//   node pipeline/characters/real.mjs --raw <folder with mpfb/ and packs/> [--only name,name] [--keep]     --keep: the bodies are already baked
// raw: mpfb = git clone --depth 1 https://github.com/makehumancommunity/mpfb2 mpfb; packs = the CC0 packs below from files.makehumancommunity.org, unpacked.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { OUT, UNI, WORK } from './src.mjs'
import { Rig, writeTake } from './rig.mjs'
import { Geo, writeCharacter } from './geo.mjs'
import { UNI_HIPS, fitRig } from './cast.mjs'
import { FACES, MOUTH, faceRig, faceTake, landmarks } from './face.mjs'
import { socketMeta, sockets } from './sockets.mjs'
import { aimPoses } from './universal.mjs'
import { BODY, loadPieces } from './people.mjs'
import { dread } from './dread.mjs'
import { thinned } from './thin.mjs'
import { stances } from './stances.mjs'
import { heardFrom } from '../../engine/char/throats.ts'
export const PACKS = ['makehuman_system_assets', 'suits01', 'suits02', 'shirts01', 'pants01', 'shoes01', 'gloves01', 'glasses01', 'hats02', 'hair01']
const SOURCES = { makehuman: { name: 'MakeHuman base mesh, targets, skins, clothes and hair (CC0 packs)', author: 'Data Collection AB, Joel Palmius, Jonas Hauquier and the MakeHuman community (Margaret Toigo, Cortu, Elvaerwyn, Mindfront, culturalibre, Donitz, namuhekam, MrGreaterThan, kwnet_at, Spamrakuen)', licence: 'CC0-1.0', url: 'https://static.makehumancommunity.org/assets/assetpacks.html' }, geco: { name: 'geco56 faces and gear', author: 'geco56', licence: 'CC0-1.0', url: '' } }
/** What each kind of creature does instead of the usual moves. */
const STAND = { idle: 'twitch', idle_alert: 'listen', attack: 'lunge', attack2: 'lunge', heavy: 'lunge', roar: 'scream', hit: 'hit_head' }, WAYS = {
  lurch: { ...STAND, walk: 'lurch', run: 'rush', sprint: 'rush' }, stalk: { ...STAND, walk: 'stalk', run: 'rush', sprint: 'rush' }, heavy: { idle: 'twitch', idle_alert: 'twitch', walk: 'walk_heavy', roar: 'scream', attack: 'smash', attack2: 'smash', heavy: 'smash' }, glide: { ...STAND, walk: 'stalk', run: 'rush', sprint: 'rush' }, doll: { idle: 'doll_idle', idle_alert: 'doll_idle', walk: 'doll_walk', run: 'rush', sprint: 'rush', attack: 'lunge', attack2: 'lunge' },
  fours: { idle: 'fours_idle', idle_alert: 'fours_idle', walk: 'fours_walk', run: 'fours_run', sprint: 'fours_run', attack: 'fours_lunge', attack2: 'fours_lunge', heavy: 'fours_lunge', roar: 'fours_idle', hit: 'fours_hit', hit_big: 'fours_hit', die: 'fours_fall' } }
/** How each of the new ones moves, from stances.mjs. */
WAYS.stilt = { idle: 'stilt_idle', idle_alert: 'stilt_idle', walk: 'stilt_walk', run: 'stilt_run', sprint: 'stilt_run', attack: 'stilt_stab', attack2: 'stilt_stab', heavy: 'stilt_stab', roar: 'stilt_idle', hit: 'stilt_hit', hit_big: 'stilt_hit', die: 'stilt_fall' }
WAYS.pall = { idle: 'pall_idle', idle_alert: 'pall_idle', walk: 'pall_walk', run: 'pall_run', sprint: 'pall_run', attack: 'pall_wrap', attack2: 'pall_wrap', heavy: 'pall_wrap', roar: 'pall_open', hit: 'hit_head' }
WAYS.yoke = { ...STAND, idle: 'yoke_idle', walk: 'yoke_walk', run: 'rush', sprint: 'rush', roar: 'scream' }
/** What everybody who is not on four legs can do besides: fall in their own way, stand frozen. */
const FALLS = ['fall_knees', 'fall_back', 'fall_side', 'fall_sit', 'fall_heap', 'fall_face'], OWN_FALLS = { fours: ['fours_fall', 'fours_over'], stilt: ['stilt_fall', 'stilt_split'] }, FREEZES = Array.from({ length: 10 }, (_, i) => 'freeze_' + (i + 1))
const between = (a, b) => new Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize()), NEXT = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' }
/** The shared skeleton with this body's own lengths, and where its bones were when the body was modelled (arms half down, legs apart). */
function fit(j) {
  const at = new Map(Object.entries(j.joints).map(([k, v]) => [k, new Vector3().fromArray(v)])), turn = new Map(), rest = new Map(), dir = (a, b) => b.clone().sub(a), uni = (n) => UNI.bone(n).wp
  for (const b of UNI.bones) {
    const n = b.name, par = b.parent, up = turn.get(par) ?? new Quaternion(), [, stem, s] = n.match(/^(.*?)_([lr])$/) ?? [null, n, '']; let q = up.clone()
    if (NEXT[stem]) { const c = `${NEXT[stem]}_${s}`; q = between(dir(at.get(n), at.get(c)).applyQuaternion(up), dir(uni(n), uni(c))).multiply(up) }
    else if (stem === 'foot') q = between(dir(at.get(n), at.get('ball_' + s)).setY(0), dir(uni(n), uni('ball_' + s)).setY(0))
    else if (/^(index|middle|ring|pinky|thumb)_0[12]$/.test(stem)) { const c = `${stem.slice(0, -1)}${+stem.slice(-1) + 1}_${s}`; q = between(dir(at.get(n), at.get(c)).applyQuaternion(up), dir(uni(n), uni(c))).multiply(up) }
    else if (stem === 'hand') { const f = (g) => { const x = dir(g(n), g('middle_01_' + s)).normalize(), k = dir(g('index_01_' + s), g('pinky_01_' + s)), y = new Vector3().crossVectors(x, k).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y))) }; q = f(uni).multiply(f((m) => at.get(m)).invert()) }
    turn.set(n, q); const p = at.get(n) ?? new Vector3(); rest.set(n, par && at.has(par) ? dir(at.get(par), p).applyQuaternion(up).add(rest.get(par)) : p.clone())
  }
  const drop = at.get('foot_l').y - rest.get('foot_l').y; for (const [n, p] of rest) if (n !== 'root') p.y += drop; const rig = fitRig({ bone: (n) => ({ wp: rest.get(n) }) })
  const lift = new Vector3(0, drop, 0), v = (a) => new Vector3().fromArray(a).add(lift), L = { l: { c: v(j.eye.l), r: j.eyeR }, r: { c: v(j.eye.r), r: j.eyeR }, mouth: { ...j.mouth, y: j.mouth.y + drop, chin: j.mouth.chin + drop } }, full = twinned(faceRig(rig, L), j, rest)
  if (j.twin) { const T = turned(j.twin, at.get('spine_01')); for (const b of [...full.bones]) if (b.name.startsWith('twin_')) { const n = b.name.slice(5), wq = full.bone(n).wq, p = (at.get(n) ?? full.bone(n).wp.clone().sub(lift)).clone(), q = at.has(n) ? turn.get(n).clone().invert().multiply(wq) : wq.clone(); at.set(b.name, T.p(p)); turn.set(b.name, b.wq.clone().multiply(T.q.clone().multiply(q).invert())) } }
  return { rig: full, L, bind: (b) => at.has(b.name) ? [at.get(b.name), turn.get(b.name).clone().invert().multiply(b.wq)] : b.name === 'root' ? null : [b.wp.clone().sub(lift), b.wq] }
}
const turned = (t, pivot) => { const q = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), t.roll * Math.PI / 180).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (t.yaw ?? 0) * Math.PI / 180)); return { q, p: (v) => v.clone().sub(pivot).applyQuaternion(q).add(pivot) } }
const UPPER = /^(spine|neck|head|clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb|jaw|lids|eye|brow|mouth)/
/** A second body from the waist up, on bones of its own: twin_… */
function twinned(rig, j, rest) { if (!j.twin) return rig; const T = turned(j.twin, rest.get('spine_01').clone().setY(rig.bone('spine_01').wp.y)), up = rig.bones.filter((b) => UPPER.test(b.name)); return new Rig(rig.name, [...rig.bones.map((b) => ({ name: b.name, parent: b.parent, p: b.p, q: b.q })), ...up.map((b) => { const own = UPPER.test(b.parent), par = rig.bone(b.parent); if (own) return { name: 'twin_' + b.name, parent: 'twin_' + b.parent, p: b.p.clone(), q: b.q.clone() }; const inv = par.wq.clone().invert(); return { name: 'twin_' + b.name, parent: b.parent, p: T.p(b.wp).sub(par.wp).applyQuaternion(inv), q: inv.clone().multiply(T.q).multiply(b.wq) } })]) }
/** The same skin again on the bones of the second body. */
function doubled(g, rig, T) { const up = rig.bones.map((b) => UPPER.test(b.name)), w = new Float32Array(g.n); for (let i = 0; i < g.n; i++) for (let c = 0; c < 4; c++) if (up[g.jnt[i * 4 + c]]) w[i] += g.wgt[i * 4 + c]; const idx = []; for (let i = 0; i < g.idx.length; i += 3) if (w[g.idx[i]] + w[g.idx[i + 1]] + w[g.idx[i + 2]] > 1.2) idx.push(g.idx[i], g.idx[i + 1], g.idx[i + 2]); if (!idx.length) return null; const o = g.pick(Uint32Array.from(idx)), v = new Vector3(), at = rig.bones.map((b) => rig.index.get('twin_' + b.name) ?? rig.index.get('twin_spine_01')); for (let i = 0; i < o.n; i++) { T.p(v.fromArray(o.pos, i * 3)).toArray(o.pos, i * 3); v.fromArray(o.nrm, i * 3).applyQuaternion(T.q).toArray(o.nrm, i * 3); for (let c = 0; c < 4; c++) o.jnt[i * 4 + c] = at[o.jnt[i * 4 + c]] } return o }
function parts(j, dir) {
  const buf = fs.readFileSync(path.join(dir, j.name + '.bin')), A = ([o, n, t]) => { const C = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array }[t]; return new C(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + n * C.BYTES_PER_ELEMENT)) }
  return j.parts.map((p) => { const g = new Geo(p.n, 0); g.pos = A(p.pos); g.nrm = A(p.nrm); g.uv = A(p.uv); g.jnt = Uint16Array.from(A(p.jnt)); g.wgt = A(p.wgt); g.idx = A(p.idx); return { ...p, g, head: A(p.head) } })
}
/** Fewer triangles; faces keep three times their share. */
const thin = (x, want, error, lvl) => x.g.tris <= want ? x.g.clone() : x.g.pick(thinned({ n: x.g.n, pos: x.g.pos, nrm: x.g.nrm, uv: x.g.uv, idx: x.g.idx, head: x.head }, want, error, lvl))
/** Everything realistic is called real_…: 'frozen' and 'brute' are everyday words, and any word in a game's code packs the model of that name. */
const called = (n) => n.startsWith('real_') ? n : 'real_' + n
async function write(j, dir, poses, map) {
  const { rig, bind } = fit(j), scale = rig.bone('pelvis').wp.y / UNI_HIPS, list = parts(j, dir), name = called(j.name), tris = [], worn = new Set(); for (const x of list) { x.g.jnt = x.g.jnt.map((k) => rig.index.get(j.bones[k])); if (x.wear) worn.add(x.wear) }
  const lowf = path.join(dir, j.name + '.low.json'), low0 = fs.existsSync(lowf) ? JSON.parse(fs.readFileSync(lowf)) : null, lowb = low0 && fs.readFileSync(lowf.replace('.json', '.bin')), pre = (x, i) => { const [o, n] = low0[x.name][i]; return x.g.pick(new Uint32Array(lowb.buffer.slice(lowb.byteOffset + o, lowb.byteOffset + o + n * 4))) }
  const levels = [14000, 4200, 1100].flatMap((want, i) => { const all = list.filter((x) => i < 2 || !/tongue|teeth|fangs|eyelash/.test(x.name)), cutN = all.filter((x) => x.sheet).reduce((s, x) => s + x.g.tris, 0), hair = Math.min(cutN, want * 0.36), share = (x) => x.detail * x.g.tris * (1 + 0.5 * x.head.reduce((a, b) => a + b, 0) / x.n), sum = [0, 1].map((k) => all.filter((x) => x.sheet === k).reduce((s, x) => s + share(x), 0)); const by = new Map(); let count = 0
    for (const x of all) { const g = low0 ? pre(x, i) : thin(x, share(x) / sum[x.sheet] * (x.sheet ? hair : want - hair), [0.01, 0.05, 0.3][i], i), twin = j.twin && doubled(g, rig, turned(j.twin, new Vector3().fromArray(j.joints.spine_01))), m = by.get(x.wear) ?? by.set(x.wear, new Map()).get(x.wear), mat = x.sheet ? 'cut' : 'main'; (m.get(mat) ?? m.set(mat, []).get(mat)).push(g, ...(twin ? [twin] : [])); count += g.tris + (twin?.tris ?? 0) }
    tris.push(count); return [...by].sort(([a], [b]) => a < b ? -1 : 1).map(([part, m]) => ({ name: (part || name) + (i ? `_lod${i}` : ''), prims: [...m].map(([mat, gs]) => ({ mat, geo: Geo.merge(gs) })) })) })
  const cut = list.some((x) => x.sheet), pics = {}; for (const f of fs.readdirSync(dir)) { const m = f.match(/^(.*?)(_cut)?_(color|normal|orm)\.webp$/); if (!m || m[1] !== j.name) continue; const file = `textures/characters/${called(f)}`; fs.copyFileSync(path.join(dir, f), path.join(OUT, file)); pics[`${name}${m[2] ?? ''}/${m[3]}`] = { f: file, t: 'webp', b: fs.statSync(path.join(OUT, file)).size, w: m[2] ? j.cutsize : j.person ? 1536 : j.size ?? 1024, tags: 'character people', src: 'makehuman', ...(m[3] === 'color' ? {} : { linear: true }) } }
  const mat = (n) => ({ name: n, rough: 1, metal: pics[n + '/orm'] ? 1 : 0, extras: { map: n + '/color', ...(pics[n + '/normal'] ? { normalMap: n + '/normal', ormMap: n + '/orm' } : {}) }, ...(j.double ? { double: true } : {}), ...(n.endsWith('_cut') ? { double: true, alphaTest: 0.45, ...(pics[n + '/orm'] ? {} : { rough: j.person ? 0.78 : 0.5 }) } : {}) })
  const file = `models/characters/${name}.glb`, w = await writeCharacter(path.join(OUT, file), { rig, scale, levels, name, bind, mats: { main: mat(name), ...(cut ? { cut: mat(name + '_cut') } : {}) }, joints: rig.bones.filter((b) => b.pi >= 0).map((b) => b.name) })
  let top = 0, back = 0, chest = 0, hip = 0; const sy = rig.bone('spine_03').wp.y, py = rig.bone('pelvis').wp.y; for (const x of list) for (let i = 0; i < x.n; i++) { const [a, y, z] = x.g.pos.subarray(i * 3, i * 3 + 3); top = Math.max(top, y); if (Math.abs(a) < 0.1 && Math.abs(y - sy) < 0.08 && x.kind !== 'hair') { back = Math.min(back, z); chest = Math.max(chest, z) } if (Math.abs(y - py) < 0.07 && Math.abs(a) < 0.28) hip = Math.max(hip, Math.abs(a)) }
  const low = j.moves === 'fours' || j.moves === 'stilt', instead = WAYS[j.moves], tall = low ? +(0.62 * w.hi[1]).toFixed(2) : +w.hi[1].toFixed(2), faces = Object.keys(FACES).filter((f) => !j.person || !/^(slack|scream|bite)$/.test(f)); let bytes = w.bytes; for (const p of Object.values(pics)) bytes += p.b
  map[`model:${name}`] = { f: file, t: 'glb', b: w.bytes, type: 'character', style: 'real', rig: 'universal', stride: +scale.toFixed(3), size: [0.62, tall, low ? 1 : Math.max(0.36, Math.min(0.8, w.size[2]))], tris: tris[0], lods: tris, col: 'capsule', tall, eye: +(low ? tall * 0.85 : rig.bone('eye_l').wp.y).toFixed(2), sex: j.sex, ...(worn.size ? { parts: [...worn] } : {}), ...(instead ? { instead } : {}), ...(j.face ? { face: j.face } : {}), ...(j.twin ? { twin: 0.4 } : {}), sockets: socketMeta(sockets(rig, poses, { headTop: top, back: back - 0.01, chest: chest + 0.01, hip: hip + 0.01 }), scale), needs: [...Object.keys(pics).map((k) => 'texture:' + k), ...faces.map((f) => `clip:universal/face_${f}`), ...new Set(Object.values(instead ?? {}).concat(j.person ? [] : ['scream', 'listen', 'die', ...(j.name === 'frozen' || j.moves === 'doll' ? FREEZES : []), ...(j.moves === 'pall' ? ['pall_hang', 'pall_drop', 'fours_walk', 'fours_run'] : [])]).filter((c) => fs.existsSync(path.join(OUT, `clips/universal/${c}.glb`))).map((c) => `clip:universal/${c}`))], tags: j.tags, src: 'makehuman' }
  for (const [k, v] of Object.entries(pics)) map['texture:' + k] = v; console.log(`${name.padEnd(18)} ${(w.bytes / 1024).toFixed(0).padStart(4)} KB mesh, ${(bytes / 1024).toFixed(0)} KB in all, ${tris.join('/')} tris, tall ${tall}`); return rig
}
const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1] }, only = opt('--only')?.split(',').filter(Boolean), raw = opt('--raw'), dir = opt('--baked') ?? path.join(WORK, 'real'), py = path.join(import.meta.dirname, 'real', 'build.py')
if (!raw && !args.includes('--keep')) throw new Error('Where are the raw files?\n  Fix: --raw <folder with mpfb/ and packs/>, see the top of pipeline/characters/real.mjs')
if (!args.includes('--keep')) execFileSync('python3', ['-I', py, path.resolve(raw), dir, ...(only ?? [])], { stdio: 'inherit' })
const file = path.join(OUT, 'catalog/characters-real.json'), cat = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : { assets: {} }, read = (n) => JSON.parse(fs.readFileSync(path.join(dir, n + '.json'))), names = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)); if (!only) cat.assets = {}
{ // the moves first, so that everybody can name them
  const crawler = names.includes('crawler') ? fit(read('crawler')).rig : UNI, like = (rig) => { const k = UNI_HIPS / rig.bone('pelvis').wp.y; return new Rig('universal', UNI.bones.map((b) => ({ name: b.name, parent: b.parent, p: rig.bone(b.name).p.clone().multiplyScalar(b.pi < 0 ? 1 : k), q: b.q }))) }, low = like(crawler), as = (n) => names.includes(n) ? like(fit(read(n)).rig) : UNI
  for (const [take, meta] of [...dread(UNI, low), ...stances(UNI, { stilt: as('stilt'), pall: as('pall') })]) { const f = `clips/universal/${take.name}.glb`, w = await writeTake(take, UNI, path.join(OUT, f), { rest: UNI }); cat.assets[`clip:universal/${take.name}`] = { f, t: 'glb', b: w.bytes, ...meta, src: 'geco' } }
  const rest = faceRig(fitRig(BODY.m), landmarks((await loadPieces())['m.eyes'].geo, MOUTH.m)); for (const n of ['slack', 'scream', 'bite']) { const t = faceTake(n, rest), f = `clips/universal/face_${n}.glb`, w = await writeTake(t, rest, path.join(OUT, f)); cat.assets[`clip:universal/face_${n}`] = { f, t: 'glb', b: w.bytes, dur: +t.dur.toFixed(3), ...(t.loop ? { loop: true } : { hold: true }), only: 'face', tags: 'face expression', src: 'geco' } }
}
const poses = await aimPoses(); for (const n of only ?? names) await write(read(n), dir, poses, cat.assets)
/** A word on each creature, for ./geco find. */
const ABOUT = { gaunt: 'starved, eyeless, arms to the knees', screamer: 'a jaw that opens too far', crawler: 'on all fours, long hair, ceilings', hound: 'flayed, on all fours, packs', husk: 'burnt, glowing cracks', frozen: 'iced over, still or slow', drowned: 'swollen, wet', brute: 'a mass of flesh, two fists', wraith: 'a torn robe and a hood', mannequin: 'no face, walks in jerks', waif: 'small, silent, black eyes', stilt: 'a calm face between four poles, ceilings', pall: 'a coat of skin that opens, hangs', yoke: 'two bodies on one pair of legs' }
// Everybody, also those who were made another day: how they fall and what is heard of them.
for (const [k, m] of Object.entries(cat.assets)) { if (!k.startsWith('model:')) continue; const beast = /monster/.test(m.tags), way = m.instead?.walk ?? ''; if (ABOUT[k.slice(11)]) m.about = ABOUT[k.slice(11)]; m.falls = way === 'fours_walk' ? OWN_FALLS.fours : way === 'stilt_walk' ? OWN_FALLS.stilt : way === 'doll_walk' ? ['fall_heap', 'fall_side', 'fall_face'] : FALLS; m.needs = [...new Set([...m.needs.filter((n) => !/^sfx:|\/fall_/.test(n)), ...m.falls.map((f) => 'clip:universal/' + f), ...heardFrom(k.slice(6), beast, m.sex)])] }
cat.assets = Object.fromEntries(Object.entries(cat.assets).sort(([a], [b]) => a < b ? -1 : 1))
fs.writeFileSync(file, '{\n"sources": ' + JSON.stringify(SOURCES) + ',\n"rigs": {},\n"assets": {\n' + Object.entries(cat.assets).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n}\n')
// Their moves belong to everybody of the family: measured, and into its pack.
for (const f of ['marks', 'pack']) execFileSync(process.execPath, [path.join(import.meta.dirname, f + '.mjs')], { stdio: 'inherit' })

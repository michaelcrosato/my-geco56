// Realistic people and frightening creatures: bodies from real/*.py (MakeHuman data, CC0) on the 'universal' skeleton.
//   node pipeline/characters/real.mjs --raw <folder with mpfb/ and packs/> [--only name,name] [--keep]     --keep: the bodies are already baked
// raw: mpfb = git clone --depth 1 https://github.com/makehumancommunity/mpfb2 mpfb; packs = the CC0 packs below from files.makehumancommunity.org, unpacked.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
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
await MeshoptSimplifier.ready
export const PACKS = ['makehuman_system_assets', 'suits01', 'suits02', 'shirts01', 'pants01', 'shoes01', 'gloves01', 'glasses01', 'hats02', 'hair01']
const SOURCES = { makehuman: { name: 'MakeHuman base mesh, targets, skins, clothes and hair (CC0 packs)', author: 'Data Collection AB, Joel Palmius, Jonas Hauquier and the MakeHuman community (Margaret Toigo, Cortu, Elvaerwyn, Mindfront, culturalibre, Donitz, namuhekam, MrGreaterThan, kwnet_at, Spamrakuen)', licence: 'CC0-1.0', url: 'https://static.makehumancommunity.org/assets/assetpacks.html' }, geco: { name: 'Geco faces and gear', author: 'Geco', licence: 'CC0-1.0', url: '' } }
/** What each kind of creature does instead of the usual moves. */
const STAND = { idle: 'twitch', idle_alert: 'listen', attack: 'lunge', attack2: 'lunge', heavy: 'lunge', roar: 'scream', hit: 'zombie_hit' }, WAYS = {
  lurch: { ...STAND, walk: 'lurch', run: 'rush', sprint: 'rush' }, stalk: { ...STAND, walk: 'stalk', run: 'rush', sprint: 'rush' }, heavy: { idle: 'twitch', idle_alert: 'twitch', walk: 'walk_heavy', roar: 'scream' }, glide: { ...STAND, walk: 'stalk', run: 'rush', sprint: 'rush' }, doll: { idle: 'doll_idle', idle_alert: 'doll_idle', walk: 'doll_walk', run: 'rush', sprint: 'rush', attack: 'lunge', attack2: 'lunge' },
  fours: { idle: 'fours_idle', idle_alert: 'fours_idle', walk: 'fours_walk', run: 'fours_run', sprint: 'fours_run', attack: 'fours_lunge', attack2: 'fours_lunge', heavy: 'fours_lunge', roar: 'fours_idle' } }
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
  const lift = new Vector3(0, drop, 0), v = (a) => new Vector3().fromArray(a).add(lift), L = { l: { c: v(j.eye.l), r: j.eyeR }, r: { c: v(j.eye.r), r: j.eyeR }, mouth: { ...j.mouth, y: j.mouth.y + drop, chin: j.mouth.chin + drop } }, full = faceRig(rig, L)
  return { rig: full, L, bind: (b) => at.has(b.name) ? [at.get(b.name), turn.get(b.name).clone().invert().multiply(b.wq)] : b.name === 'root' ? null : [b.wp.clone().sub(lift), b.wq] }
}
function parts(j, dir) {
  const buf = fs.readFileSync(path.join(dir, j.name + '.bin')), A = ([o, n, t]) => { const C = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array }[t]; return new C(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + n * C.BYTES_PER_ELEMENT)) }
  return j.parts.map((p) => { const g = new Geo(p.n, 0); g.pos = A(p.pos); g.nrm = A(p.nrm); g.uv = A(p.uv); g.jnt = Uint16Array.from(A(p.jnt)); g.wgt = A(p.wgt); g.idx = A(p.idx); return { ...p, g, head: A(p.head) } })
}
/** Fewer triangles; faces keep three times their share. */
function thin(x, want, error, lvl) {
  const g = x.g; if (g.tris <= want) return g.clone(); const n = g.n, big = new Float32Array(n * 3), s = 5, at = new Float32Array(n * s); for (let i = 0; i < n; i++) { const k = 1 + (lvl ? 0.5 : 1.1) * x.head[i]; for (let c = 0; c < 3; c++) { big[i * 3 + c] = g.pos[i * 3 + c] * k; at[i * s + c] = g.nrm[i * 3 + c] } at[i * s + 3] = g.uv[i * 2]; at[i * s + 4] = g.uv[i * 2 + 1] }
  const w = [0.35, 0.12, 0.05][lvl], u = [0.6, 0.25, 0.05][lvl], [idx] = MeshoptSimplifier.simplifyWithAttributes(g.idx, big, 3, at, s, [w, w, w, u, u], null, Math.max(12, Math.round(want)) * 3, error, lvl ? ['Prune', 'Permissive'] : ['Prune']); if (idx.length > want * 4.2 && error < 1) return thin(x, want, error * 4, Math.max(1, lvl)); return idx.length ? g.pick(idx) : g.pick(g.idx.slice(0, 3))
}
/** Everything realistic is called real_…: 'frozen' and 'brute' are everyday words, and any word in a game's code packs the model of that name. */
const called = (n) => n.startsWith('real_') ? n : 'real_' + n
async function write(j, dir, poses, map) {
  const { rig, bind } = fit(j), scale = rig.bone('pelvis').wp.y / UNI_HIPS, list = parts(j, dir), name = called(j.name), tris = [], worn = new Set(); for (const x of list) { x.g.jnt = x.g.jnt.map((k) => rig.index.get(j.bones[k])); if (x.wear) worn.add(x.wear) }
  const levels = [14000, 4200, 1100].flatMap((want, i) => { const all = list.filter((x) => i < 2 || !/tongue|teeth|fangs|eyelash/.test(x.name)), cutN = all.filter((x) => x.sheet).reduce((s, x) => s + x.g.tris, 0), hair = Math.min(cutN, want * 0.36), share = (x) => x.detail * x.g.tris * (1 + 0.5 * x.head.reduce((a, b) => a + b, 0) / x.n), sum = [0, 1].map((k) => all.filter((x) => x.sheet === k).reduce((s, x) => s + share(x), 0)); const by = new Map(); let count = 0
    for (const x of all) { const g = thin(x, share(x) / sum[x.sheet] * (x.sheet ? hair : want - hair), [0.01, 0.05, 0.3][i], i), m = by.get(x.wear) ?? by.set(x.wear, new Map()).get(x.wear), mat = x.sheet ? 'cut' : 'main'; (m.get(mat) ?? m.set(mat, []).get(mat)).push(g); count += g.tris }
    tris.push(count); return [...by].sort(([a], [b]) => a < b ? -1 : 1).map(([part, m]) => ({ name: (part || name) + (i ? `_lod${i}` : ''), prims: [...m].map(([mat, gs]) => ({ mat, geo: Geo.merge(gs) })) })) })
  const cut = list.some((x) => x.sheet), pics = {}; for (const f of fs.readdirSync(dir)) { const m = f.match(/^(.*?)(_cut)?_(color|normal|orm)\.webp$/); if (!m || m[1] !== j.name) continue; const file = `textures/characters/${called(f)}`; fs.copyFileSync(path.join(dir, f), path.join(OUT, file)); pics[`${name}${m[2] ?? ''}/${m[3]}`] = { f: file, t: 'webp', b: fs.statSync(path.join(OUT, file)).size, w: m[2] ? j.cutsize : j.person ? 1536 : 1024, tags: 'character people', src: 'makehuman' } }
  const mat = (n) => ({ name: n, rough: 1, metal: pics[n + '/orm'] ? 1 : 0, extras: { map: n + '/color', ...(pics[n + '/normal'] ? { normalMap: n + '/normal', ormMap: n + '/orm' } : {}) }, ...(j.double ? { double: true } : {}), ...(n.endsWith('_cut') ? { double: true, alphaTest: 0.45, ...(pics[n + '/orm'] ? {} : { rough: j.person ? 0.78 : 0.5 }) } : {}) })
  const file = `models/characters/${name}.glb`, w = await writeCharacter(path.join(OUT, file), { rig, scale, levels, name, bind, mats: { main: mat(name), ...(cut ? { cut: mat(name + '_cut') } : {}) }, joints: rig.bones.filter((b) => b.pi >= 0).map((b) => b.name) })
  let top = 0, back = 0, chest = 0, hip = 0; const sy = rig.bone('spine_03').wp.y, py = rig.bone('pelvis').wp.y; for (const x of list) for (let i = 0; i < x.n; i++) { const [a, y, z] = x.g.pos.subarray(i * 3, i * 3 + 3); top = Math.max(top, y); if (Math.abs(a) < 0.1 && Math.abs(y - sy) < 0.08 && x.kind !== 'hair') { back = Math.min(back, z); chest = Math.max(chest, z) } if (Math.abs(y - py) < 0.07 && Math.abs(a) < 0.28) hip = Math.max(hip, Math.abs(a)) }
  const low = j.moves === 'fours', instead = WAYS[j.moves], tall = low ? +(0.62 * w.hi[1]).toFixed(2) : +w.hi[1].toFixed(2), faces = Object.keys(FACES).filter((f) => !j.person || !/^(slack|scream|bite)$/.test(f)); let bytes = w.bytes; for (const p of Object.values(pics)) bytes += p.b
  map[`model:${name}`] = { f: file, t: 'glb', b: w.bytes, type: 'character', style: 'real', rig: 'universal', stride: +scale.toFixed(3), size: [0.62, tall, low ? 1 : Math.max(0.36, Math.min(0.8, w.size[2]))], tris: tris[0], lods: tris, col: 'capsule', tall, eye: +(low ? tall * 0.85 : rig.bone('eye_l').wp.y).toFixed(2), sex: j.sex, ...(worn.size ? { parts: [...worn] } : {}), ...(instead ? { instead } : {}), ...(j.face ? { face: j.face } : {}), sockets: socketMeta(sockets(rig, poses, { headTop: top, back: back - 0.01, chest: chest + 0.01, hip: hip + 0.01 }), scale), needs: [...Object.keys(pics).map((k) => 'texture:' + k), ...faces.map((f) => `clip:universal/face_${f}`), ...new Set(Object.values(instead ?? {}).concat(j.person ? [] : ['scream', 'listen', 'die']).filter((c) => fs.existsSync(path.join(OUT, `clips/universal/${c}.glb`))).map((c) => `clip:universal/${c}`))], tags: j.tags, src: 'makehuman' }
  for (const [k, v] of Object.entries(pics)) map['texture:' + k] = v; console.log(`${name.padEnd(18)} ${(w.bytes / 1024).toFixed(0).padStart(4)} KB mesh, ${(bytes / 1024).toFixed(0)} KB in all, ${tris.join('/')} tris, tall ${tall}`); return rig
}
const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1] }, only = opt('--only')?.split(','), raw = opt('--raw'), dir = opt('--baked') ?? path.join(WORK, 'real'), py = path.join(import.meta.dirname, 'real', 'build.py')
if (!raw && !args.includes('--keep')) throw new Error('Where are the raw files?\n  Fix: --raw <folder with mpfb/ and packs/>, see the top of pipeline/characters/real.mjs')
if (!args.includes('--keep')) execFileSync('python3', ['-I', py, path.resolve(raw), dir, ...(only ?? [])], { stdio: 'inherit' })
const file = path.join(OUT, 'catalog/characters-real.json'), cat = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : { assets: {} }, read = (n) => JSON.parse(fs.readFileSync(path.join(dir, n + '.json'))), names = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)); if (!only) cat.assets = {}
{ // the moves first, so that everybody can name them
  const crawler = names.includes('crawler') ? fit(read('crawler')).rig : UNI, k = UNI_HIPS / crawler.bone('pelvis').wp.y, low = new Rig('universal', UNI.bones.map((b) => ({ name: b.name, parent: b.parent, p: crawler.bone(b.name).p.clone().multiplyScalar(b.pi < 0 ? 1 : k), q: b.q })))
  for (const [take, meta] of dread(UNI, low)) { const f = `clips/universal/${take.name}.glb`, w = await writeTake(take, UNI, path.join(OUT, f), { rest: UNI }); cat.assets[`clip:universal/${take.name}`] = { f, t: 'glb', b: w.bytes, ...meta, src: 'geco' } }
  const rest = faceRig(fitRig(BODY.m), landmarks((await loadPieces())['m.eyes'].geo, MOUTH.m)); for (const n of ['slack', 'scream', 'bite']) { const t = faceTake(n, rest), f = `clips/universal/face_${n}.glb`, w = await writeTake(t, rest, path.join(OUT, f)); cat.assets[`clip:universal/face_${n}`] = { f, t: 'glb', b: w.bytes, dur: +t.dur.toFixed(3), ...(t.loop ? { loop: true } : { hold: true }), only: 'face', tags: 'face expression', src: 'geco' } }
}
const poses = await aimPoses(); for (const n of only ?? names) await write(read(n), dir, poses, cat.assets)
cat.assets = Object.fromEntries(Object.entries(cat.assets).sort(([a], [b]) => a < b ? -1 : 1))
fs.writeFileSync(file, '{\n"sources": ' + JSON.stringify(SOURCES) + ',\n"rigs": {},\n"assets": {\n' + Object.entries(cat.assets).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n}\n')

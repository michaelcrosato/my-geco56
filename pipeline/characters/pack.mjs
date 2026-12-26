// All clips of a family of skeletons in one piece: assets/clips/<family>.pack. A build cuts out what a game needs (tools/build.mjs), the
// engine unpacks it while it loads (engine/char/motion/clips.ts). A quarter as large as the single files, and nothing parses JSON for it.
//   node pipeline/characters/pack.mjs [universal toy …]     whenever clips have changed; no names: all families that have a pack
//
// A pack is a number (the bytes of the head, 4 bytes), the head as JSON, then the clips one behind the other.
//   head    { rig, bones: [[name, number of its parent, x, y, z, w of its resting turn]], clips: { run: { bytes, frames } } }
//   clip    how many curves, then each: the number of its bone (+ the count of bones: its place, not its turn), how many keys, the
//           pictures from key to key at 30 a second, the first being 0; then x of all keys, y and z, each as what it is off the guess
//   turn    away from the resting turn, q = rest · e, written as axis × angle of e in steps of .0012 rad; a place in tenths of a millimetre
//   guess   on from the key before as it came there from the one before that: nine tenths of that change for each equal stretch of time
//   number  1 byte below 192, 2 below 12,480, else 3. Whatever can be below 0 is folded: 0 -1 1 -2 2 …
import fs from 'node:fs'
import path from 'node:path'

const ASSETS = path.resolve(import.meta.dirname, '../../assets')
/** Radians and metres in one. */
export const ANGLE = 0.0012, PLACE = 1e-4
export const mul = ([a, b, c, d], [x, y, z, w]) => [d * x + a * w + b * z - c * y, d * y - a * z + b * w + c * x, d * z + a * y - b * x + c * w, d * w - a * x - b * y - c * z], back = ([x, y, z, w]) => [-x, -y, -z, w]
const NONE = [0, 0, 0, 1], unit = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l) }

const glb = (file) => { const b = fs.readFileSync(file), n = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n) } }
/** A clip as the library has it: for each curve its bone, 'rotation' or 'translation', the pictures of its keys, and x y z (w) of each key. */
export function readClip(file) {
  const { json, bin } = glb(file), a = json.animations[0], of = (i) => { const x = json.accessors[i], v = json.bufferViews[x.bufferView], n = x.count * { SCALAR: 1, VEC3: 3, VEC4: 4 }[x.type], at = (v.byteOffset ?? 0) + (x.byteOffset ?? 0); return x.componentType === 5126 ? Array.from({ length: n }, (_, k) => bin.readFloatLE(at + k * 4)) : Array.from({ length: n }, (_, k) => bin.readInt16LE(at + k * 2) / 32767) }
  const curves = a.channels.map((c) => { const s = a.samplers[c.sampler]; if (s.interpolation !== 'LINEAR') throw new Error(`${file}: only straight curves can be packed`); return { bone: json.nodes[c.target.node].name, path: c.target.path, t: of(s.input).map((t) => Math.round(t * 30)), v: of(s.output) } })
  return { frames: Math.max(...curves.flatMap((c) => c.t)) + 1, curves }
}
/** The bones of a model, parents first: [name, number of its parent, resting turn], and where each rests in its parent. root stands among them even where it is only what they hang on: is it a bone as well? */
export function readBones(file) {
  const { json } = glb(file), nodes = json.nodes, skin = new Set(json.skins[0].joints), bones = [], places = []
  const visit = (i, up) => { const n = nodes[i], on = skin.has(i) || n.name === 'root'; if (on) bones.push([n.name, up, ...unit(n.rotation ?? NONE).map((x) => +x.toFixed(7))]) && places.push(n.translation ?? [0, 0, 0]); const here = on ? bones.length - 1 : up; for (const c of n.children ?? []) visit(c, here) }
  for (const i of json.scenes[json.scene ?? 0].nodes) visit(i, -1); return { bones, places, rooted: nodes.some((n, i) => n.name === 'root' && skin.has(i)) }
}

/** Whoever was recorded for these stood turned aside. He looks ahead. */
const AHEAD = /^idle_(calm|look)$/
/** Where a curve is at a picture, or between two. */
export const along = ({ path: kind, t, v }, f) => { const n = kind === 'rotation' ? 4 : 3, last = t.length - 1; let k = 0; while (k < last - 1 && t[k + 1] <= f) k++; const j = Math.min(last, k + 1), u = j > k ? Math.max(0, Math.min(1, (f - t[k]) / (t[j] - t[k]))) : 0, a = v.slice(k * n, k * n + n), b = v.slice(j * n, j * n + n), w = n === 4 ? Math.acos(Math.min(1, Math.abs(a.reduce((s, x, i) => s + x * b[i], 0)))) : 0, s = n === 4 && a.reduce((s, x, i) => s + x * b[i], 0) < 0 ? -1 : 1, [p, q] = w > 1e-4 ? [Math.sin((1 - u) * w) / Math.sin(w), Math.sin(u * w) / Math.sin(w)] : [1 - u, u]; return a.map((x, i) => x * p + b[i] * q * s) }
/** The curves of a clip with root at rest: what it turned goes to the hips, or nowhere. */
function planted({ frames, curves }, hips, rest, drop) {
  const root = curves.find((c) => c.bone === 'root' && c.path === 'rotation'), others = curves.filter((c) => c.bone !== 'root'); if (!root || drop) return others
  const still = root.v.every((x, i) => Math.abs(x - root.v[i % 4]) < 1e-4), turned = (f) => mul(back(rest), along(root, f)); if (still && turned(0)[3] ** 2 > 1 - 1e-7) return others
  return others.map((c) => { if (c.bone !== hips) return c; const t = still ? c.t : Array.from({ length: frames }, (_, f) => f); return { ...c, t, v: t.flatMap((f) => { const q = turned(f), x = along(c, f); return c.path === 'rotation' ? mul(q, x) : mul(mul(q, [...x, 0]), back(q)).slice(0, 3) }) } })
}

const number = (v) => v < 192 ? [v] : v < 12480 ? [192 + (v - 192 >> 8), v - 192 & 255] : [240 + (v - 12480 >> 16), v - 12480 >> 8 & 255, v - 12480 & 255], fold = (v) => v < 0 ? -2 * v - 1 : 2 * v
/** One clip as bytes. */
export function packClip({ curves }, bones) {
  const out = [], put = (v) => out.push(...number(v)), index = new Map(bones.map(([n], i) => [n, i])); put(curves.length)
  for (const { bone, path: kind, t, v } of curves) {
    const i = index.get(bone), turn = kind === 'rotation', n = t.length, q = []; if (i === undefined || !turn && kind !== 'translation') throw new Error(`no place for ${kind} of ${bone}`)
    let was, axis = NONE; for (let k = 0; k < n; k++) {
      if (!turn) { q.push(v.slice(k * 3, k * 3 + 3).map((x) => Math.round(x / PLACE))); continue }
      let e = unit(mul(back(bones[i].slice(2)), v.slice(k * 4, k * 4 + 4))); if (was ? e.reduce((s, x, j) => s + x * was[j], 0) < 0 : e[3] < 0) e = e.map((x) => -x); was = e
      // After a whole turn he looks as before, and has come round all the same: about the axis he turned by.
      const s = Math.hypot(e[0], e[1], e[2]); if (s > 1e-6) axis = e.map((x) => x / s); q.push([0, 1, 2].map((j) => Math.round(axis[j] * 2 * Math.atan2(s, e[3]) / ANGLE)))
    }
    put(i + (turn ? 0 : bones.length)); put(n); for (let k = 1; k < n; k++) put(t[k] - t[k - 1])
    for (let a = 0; a < 3; a++) for (let k = 0; k < n; k++) put(fold(q[k][a] - (k ? q[k - 1][a] : 0) - (k > 1 ? Math.round((q[k - 1][a] - q[k - 2][a]) * 0.9 * Math.min(2, (t[k] - t[k - 1]) / (t[k - 1] - t[k - 2]))) : 0)))
  }
  return Buffer.from(out)
}
/** Head and clips as one file. clips: [name, bytes, what the head says of it]. */
export function writePack(rig, bones, clips) {
  const head = Buffer.from(JSON.stringify({ rig, bones, clips: Object.fromEntries(clips.map(([n, b, m]) => [n, { bytes: b.length, ...m }])) })), n = Buffer.alloc(4); n.writeUInt32LE(head.length); return Buffer.concat([n, head, ...clips.map((c) => c[1])])
}
/** The head of a pack, and the bytes of a clip by its name. */
export function readPack(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n)), at = new Map(); let i = 4 + n; for (const [k, c] of Object.entries(head.clips)) { at.set(k, i); i += c.bytes }
  return { head, bytes: (name) => b.subarray(at.get(name), at.get(name) + head.clips[name].bytes) }
}

if (process.argv[1] === import.meta.filename) {
  const assets = {}, rigs = {}, dir = path.join(ASSETS, 'catalog'), clips = path.join(ASSETS, 'clips'); for (const f of fs.readdirSync(dir)) { const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); Object.assign(assets, j.assets); Object.assign(rigs, j.rigs) }
  const asked = process.argv.slice(2); for (const rig of asked.length ? asked : fs.readdirSync(clips).filter((f) => f.endsWith('.pack')).map((f) => f.slice(0, -5))) {
    const names = Object.keys(assets).filter((k) => k.startsWith(`clip:${rig}/`)).sort(), all = names.map((k) => [k.slice(6 + rig.length), assets[k], readClip(path.join(ASSETS, assets[k].f))]), used = new Set(all.flatMap(([, , c]) => c.curves.map((x) => x.bone)))
    // Everybody of a family rests alike, so one with all the bones speaks for all.
    const models = Object.entries(assets).filter(([k, m]) => k.startsWith('model:') && m.rig === rig).map(([, m]) => readBones(path.join(ASSETS, m.f))), has = (m, b) => m.bones.find(([n]) => n === b), one = models.filter((m) => [...used].every((b) => has(m, b))).sort((a, b) => a.bones.length - b.bones.length)[0]; if (!one) throw new Error(`${rig}: nobody has all the bones that its clips move`)
    for (const m of models) for (const [n, , ...q] of m.bones) { const [, , ...r] = has(one, n) ?? [0, 0, ...q]; if (Math.abs(q.reduce((s, x, i) => s + x * r[i], 0)) < 1 - 1e-6) throw new Error(`${rig}: ${n} does not rest alike in all models`) }
    // root is a bone of some models only, and the others never saw its turns: the hips take them over.
    const rooted = models.every((m) => m.rooted), list = all.map(([n, , c]) => [n, packClip(rooted ? c : { curves: planted(c, rigs[rig].bones.hips, one.bones[0].slice(2), AHEAD.test(n)) }, one.bones), { frames: c.frames }])
    const pack = writePack(rig, one.bones, list); fs.writeFileSync(path.join(clips, rig + '.pack'), pack); console.log(`${rig}: ${list.length} clips, ${one.bones.length} bones, ${(pack.length / 1024).toFixed(0)} KB`)
  }
}

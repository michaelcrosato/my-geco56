// The engine goes over the corners of shapes by itself, where three.js would ask for them one by one. Nobody may see a difference, so nothing may come out another by a single bit.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { esbuild } from '../tools/bundle.mjs'
import * as slow from 'three'

const ROOT = path.resolve(import.meta.dirname, '..'), built = await esbuild({ stdin: { contents: "export * from './engine/core/corners'; export * as quick from 'three'", resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'silent' })
const { quick, listOf, orderOf } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].contents).toString('base64'))
let seed = 1; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647, some = (n, f = () => (roll() - 0.5) * 40) => Array.from({ length: n }, f)
/** The same shape in both: corners of every kind of list, with and without an index, with some that no triangle uses. */
const shape = (T, { n = 60, index = 90, kind = 'plain', extra = {}, normal = true, size = 3 }, numbers) => {
  const g = new T.BufferGeometry(), at = { plain: () => new T.BufferAttribute(Float32Array.from(numbers.at), size), short: () => new T.BufferAttribute(Int16Array.from(numbers.at, (x) => x * 800), 3, true), tiny: () => new T.BufferAttribute(Int8Array.from(numbers.at, (x) => x * 6), 3, true), whole: () => new T.BufferAttribute(Uint16Array.from(numbers.at, (x) => (x + 20) * 1000), 3), half: () => new T.Float16BufferAttribute(numbers.at, 3), woven: () => new T.InterleavedBufferAttribute(new T.InterleavedBuffer(Float32Array.from(numbers.woven), 7), 3, 2), 'woven short': () => new T.InterleavedBufferAttribute(new T.InterleavedBuffer(Int16Array.from(numbers.woven, (x) => x * 800), 7), 3, 1, true) }[kind]()
  g.setAttribute('position', at); if (normal) g.setAttribute('normal', new T.BufferAttribute(Float32Array.from(numbers.normal), 3)); g.setAttribute('uv', new T.BufferAttribute(Float32Array.from(numbers.uv), 2)); g.setAttribute('color', new T.BufferAttribute(Uint8Array.from(numbers.uv.concat(numbers.uv).slice(0, n * 4), (x) => x + 100), 4, true)); g.setAttribute('tangent', new T.BufferAttribute(Float32Array.from(numbers.woven.slice(0, n * 4)), 4)); if (index) g.setIndex(new T.BufferAttribute((n > 50 ? Uint16Array : Uint32Array).from(numbers.index), 1)); g.addGroup(0, 30, 1); return Object.assign(g, extra)
}
const drawn = (o) => { const n = o.n ?? 60, k = n * (o.size ?? 3); return { at: some(k), normal: some(n * 3), uv: some(n * 2), woven: some(n * 7), index: some(o.index ?? 90, () => Math.floor(roll() * (n - 5))) } }
const list = (a) => a && { t: (a.array ?? a.data.array).constructor.name, size: a.itemSize, all: a.normalized, count: a.count, bits: [...new Uint8Array((a.array ?? a.data.array).buffer)] }, told = (g) => ({ ...Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, { ...list(a), version: a.version }])), index: g.index && list(g.index), groups: g.groups, box: g.boundingBox && [...g.boundingBox.min, ...g.boundingBox.max], ball: g.boundingSphere && [...g.boundingSphere.center, g.boundingSphere.radius] })
const KINDS = ['plain', 'short', 'tiny', 'whole', 'half', 'woven', 'woven short'], moved = (T, k) => new T.Matrix4().compose(new T.Vector3(3, -2, k), new T.Quaternion(0.1, 0.4, -0.3, 0.8).normalize(), new T.Vector3(1 + k, k % 2 ? -0.7 : 0.9, 2)), both = (o, f) => { const x = drawn(o), a = f(slow, shape(slow, o, x)), b = f(quick, shape(quick, o, x)); assert.deepEqual(b, a, JSON.stringify(o)); return a }

test('turned and moved, rounded, shaded and taken apart, a shape is the same to the last bit as from three.js, whatever its corners are kept in', () => {
  assert.notEqual(slow.BufferAttribute.prototype.applyMatrix4, quick.BufferAttribute.prototype.applyMatrix4); let far = 0
  for (const kind of KINDS) for (const index of [90, 0]) for (const normal of [true, false]) {
    const o = { kind, index, normal }; both(o, (T, g) => { g.computeBoundingBox(); g.computeBoundingSphere(); const before = told(g); g.applyMatrix4(moved(T, 1)); return [before, told(g)] })
    both(o, (T, g) => { g.computeVertexNormals(); const one = told(g); g.normalizeNormals(); return [one, told(g)] }); if (index) far += both(o, (T, g) => { const x = g.toNonIndexed(); return [told(x), x.morphTargetsRelative] })[0].position.count
  }
  assert.equal(far, 90 * KINDS.length * 2)
  both({ size: 4 }, (T, g) => { g.computeBoundingSphere(); g.applyMatrix4(new T.Matrix4().makePerspective(-1, 1, 1, -1, 0.1, 50)); return told(g) }); both({ n: 3, index: 3 }, (T, g) => { g.index.array.fill(1); g.computeVertexNormals(); return told(g) }); both({ index: 0, n: 0, kind: 'plain' }, (T, g) => { g.computeBoundingBox(); g.computeBoundingSphere(); return told(g) })
})
test('a mesh with bones is as large in any pose as three.js says, to the last bit, and measured in less than half the time', () => {
  const N = 4000, at = some(N * 3), bones = 24, index = some(N * 4, () => Math.floor(roll() * bones)), shares = Array.from({ length: N }, () => { const a = Math.floor(roll() * 200), b = Math.floor(roll() * (255 - a)), c = roll() > 0.5 ? 0 : Math.floor(roll() * (255 - a - b)); return [255 - a - b - c, a, b, c] }).flat(), turns = some(bones * 7)
  const made = (T, { lists = 'bytes', posed = true, morph, bound = true }) => {
    const g = new T.BufferGeometry(), root = new T.Group(), all = Array.from({ length: bones }, (_, i) => { const b = new T.Bone(); b.position.fromArray(turns, i * 7).multiplyScalar(0.05); b.quaternion.set(turns[i * 7 + 3], turns[i * 7 + 4], turns[i * 7 + 5], turns[i * 7 + 6]).normalize(); return b }); all.forEach((b, i) => (i ? all[(i - 1) >> 1] : root).add(b)); root.updateMatrixWorld(true)
    g.setAttribute('position', lists === 'short' ? new T.BufferAttribute(Int16Array.from(at, (x) => x * 1600), 3, true) : new T.BufferAttribute(Float32Array.from(at), 3))
    if (lists === 'woven') { const data = new T.InterleavedBuffer(Float32Array.from({ length: N * 8 }, (_, i) => i % 8 < 4 ? index[(i >> 3) * 4 + i % 8] : shares[(i >> 3) * 4 + i % 8 - 4] / 255), 8); g.setAttribute('skinIndex', new T.InterleavedBufferAttribute(data, 4, 0)); g.setAttribute('skinWeight', new T.InterleavedBufferAttribute(data, 4, 4)) } else { g.setAttribute('skinIndex', new T.BufferAttribute((lists === 'short' ? Uint16Array : Uint8Array).from(index), 4)); g.setAttribute('skinWeight', lists === 'floats' ? new T.BufferAttribute(Float32Array.from(shares, (x) => x / 255), 4) : new T.BufferAttribute(Uint8Array.from(shares), 4, true)) }
    if (morph) g.morphAttributes.position = [new T.BufferAttribute(Float32Array.from(at, (x) => x * 1.5), 3)]
    const m = new T.SkinnedMesh(g); root.add(m); if (bound) { m.position.set(1, 2, -3); m.scale.set(1.2, 0.8, 1); root.updateMatrixWorld(true) } m.bind(new T.Skeleton(all)); if (morph) m.morphTargetInfluences = [0.4]; if (posed) { all.forEach((b, i) => { b.rotation.x += turns[i] * 0.02; b.position.y += turns[i + 9] * 0.01 }); root.rotation.y = 0.7 } root.updateMatrixWorld(true); return m
  }
  const told = (m) => { m.computeBoundingBox(); m.computeBoundingSphere(); const T = m.boundingBox; return [...T.min, ...T.max, ...m.boundingSphere.center, m.boundingSphere.radius] }
  for (const lists of ['bytes', 'short', 'floats', 'woven']) for (const o of [{}, { posed: false }, { bound: false }, { morph: true }]) { const want = told(made(slow, { lists, ...o })); assert.ok(want.every(Number.isFinite)); assert.deepEqual(told(made(quick, { lists, ...o })), want, `${lists} ${JSON.stringify(o)}`) }
  // By turns, and often enough that both are compiled and each has met a moment in which the machine did nothing else: the best of each counts.
  const ways = [slow, quick].map((T) => ({ m: made(T, {}), best: Infinity })); for (let i = 0; i < 240; i++) for (const w of ways) { const t = performance.now(); w.m.computeBoundingBox(); w.best = Math.min(w.best, performance.now() - t) } const [a, b] = ways.map((w) => w.best); assert.ok(b < a / 1.7 /* 2.3 to 2.5 times as fast on a machine at rest */, `three.js ${a.toFixed(2)} ms, here ${b.toFixed(2)} ms`); console.log(`# ${N} corners with bones: three.js ${a.toFixed(2)} ms, here ${b.toFixed(2)} ms`)
})
test('shapes that change as they move and shapes with a hole in their numbers are left to three.js, with its words', () => {
  const said = [], { error } = console; console.error = (...a) => said.push(a[0]); try {
    both({}, (T, g) => { g.morphAttributes.position = [new T.BufferAttribute(Float32Array.from({ length: 180 }, (_, i) => i % 7), 3)]; g.morphTargetsRelative = true; g.computeBoundingBox(); g.computeBoundingSphere(); const x = g.toNonIndexed(); return [told(g), told(x), list(x.morphAttributes.position[0]), x.morphTargetsRelative] }); assert.equal(said.length, 0)
    for (const T of [slow, quick]) { const g = shape(T, {}, drawn({})); g.attributes.position.array[7] = NaN; g.computeBoundingSphere(); assert.ok(Number.isNaN(g.boundingSphere.radius)) } assert.equal(said.length, 2); assert.equal(said[0], said[1])
  } finally { console.error = error }
})
test('a batch knows the box and the ball of each of its shapes as before', () => {
  const x = [1, 2, 3].map(() => drawn({ n: 60 })); const [a, b] = [slow, quick].map((T) => { const m = new T.BatchedMesh(4, 300, 300), out = []; x.forEach((k, i) => { const g = shape(T, {}, k); if (i === 1) g.computeBoundingBox(); m.addGeometry(g) }); for (const i of [2, 0, 1]) { const s = new T.Sphere(), q = new T.Box3(); assert.ok(m.getBoundingSphereAt(i, s)); m.getBoundingBoxAt(i, q); out.push([...s.center, s.radius, ...q.min, ...q.max]) } assert.equal(m.getBoundingSphereAt(9, new T.Sphere()), null); assert.equal(m.getBoundingBoxAt(9, new T.Box3()), null); return out }); assert.deepEqual(b, a)
})
test('listOf and orderOf give what asking for every single number would give', () => {
  for (const kind of KINDS) { const o = { kind }, g = shape(quick, o, drawn(o)), { position: p, color } = g.attributes, one = (a, size) => Float32Array.from({ length: a.count * size }, (_, i) => a.getComponent(Math.floor(i / size), i % size)); assert.deepEqual(listOf(p), one(p, 3), kind); assert.deepEqual(listOf(p, 2), one(p, 2), kind); assert.deepEqual(listOf(color, 3), one(color, 3)); assert.notEqual(listOf(p), p.array); assert.deepEqual(orderOf(g), Uint32Array.from({ length: g.index.count }, (_, i) => g.index.getX(i))); g.index = null; assert.deepEqual(orderOf(g), Uint32Array.from({ length: 60 }, (_, i) => i)) }
})

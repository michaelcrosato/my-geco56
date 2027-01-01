// How much of somebody shows in the picture of a camera, counted in Node without a graphics card: her body as it is posed is laid on a small
// grid over the place she has in the picture, and from the eye a line goes to each of its cells; whatever is drawn on that line hides it: walls,
// posts, sills and stones as they are drawn, not what the physics thinks of them. What is thinned out or can be seen through does not count, nor
// do people, grass and plants, which make way by themselves (render/veil.ts).
import path from 'node:path'
import { ROOT } from './games.mjs'
const { bodyOf } = await import(path.join(ROOT, 'tools/strip.mjs'))

const LEAF = 8, OBJ = 28
/** The triangles of a shape as a tree of boxes. */
class Tree {
  constructor(geo, from = 0, count) {
    const p = geo.attributes.position, ix = geo.index, n = Math.floor((count ?? (ix ? ix.count : p.count)) / 3), T = this.T = new Float32Array(n * 9), mid = new Float32Array(n * 3), box = new Float32Array(n * 6)
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const i = ix ? ix.getX(from + t * 3 + k) : from + t * 3 + k; T[t * 9 + k * 3] = p.getX(i); T[t * 9 + k * 3 + 1] = p.getY(i); T[t * 9 + k * 3 + 2] = p.getZ(i) }
    for (let t = 0; t < n; t++) for (let r = 0; r < 3; r++) { const a = T[t * 9 + r], b = T[t * 9 + 3 + r], c = T[t * 9 + 6 + r]; box[t * 6 + r] = Math.min(a, b, c); box[t * 6 + 3 + r] = Math.max(a, b, c); mid[t * 3 + r] = (box[t * 6 + r] + box[t * 6 + 3 + r]) / 2 }
    const order = this.order = Uint32Array.from({ length: n }, (_, i) => i), B = this.B = [], K = this.K = []
    const make = (a, b) => {
      const at = K.length / 2; K.push(0, 0); const o = B.length; B.push(1e9, 1e9, 1e9, -1e9, -1e9, -1e9); for (let i = a; i < b; i++) { const t = order[i] * 6; for (let r = 0; r < 3; r++) { if (box[t + r] < B[o + r]) B[o + r] = box[t + r]; if (box[t + 3 + r] > B[o + 3 + r]) B[o + 3 + r] = box[t + 3 + r] } }
      if (b - a <= LEAF) { K[at * 2] = -a - 1; K[at * 2 + 1] = b - a; return at }
      let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = a; i < b; i++) for (let r = 0; r < 3; r++) { const v = mid[order[i] * 3 + r]; if (v < lo[r]) lo[r] = v; if (v > hi[r]) hi[r] = v } const r = [0, 1, 2].reduce((x, y) => hi[y] - lo[y] > hi[x] - lo[x] ? y : x, 0)
      let m = (a + b) >> 1; const cut = (lo[r] + hi[r]) / 2; let i = a, j = b - 1; while (i <= j) { if (mid[order[i] * 3 + r] < cut) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j-- } } if (i > a && i < b) m = i; else order.subarray(a, b).sort((x, y) => mid[x * 3 + r] - mid[y * 3 + r])
      make(a, m); K[at * 2] = make(m, b); return at
    }; if (n) make(0, n); this.n = n; this.stack = new Int32Array(128)
  }
  /** Is a triangle met before so far along the line? side: 0 only what faces the eye, 1 only what does not, 2 both. */
  hit(o, d, max, side, flip) {
    if (!this.n) return false; const { B, K, T, order, stack } = this, ix = 1 / d[0], iy = 1 / d[1], iz = 1 / d[2]; let sp = 0; stack[sp++] = 0
    while (sp) {
      const at = stack[--sp], b = at * 6, x0 = (B[b] - o[0]) * ix, x1 = (B[b + 3] - o[0]) * ix, y0 = (B[b + 1] - o[1]) * iy, y1 = (B[b + 4] - o[1]) * iy, z0 = (B[b + 2] - o[2]) * iz, z1 = (B[b + 5] - o[2]) * iz
      const near = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), far = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), max); if (!(near <= far)) continue
      const k = K[at * 2]; if (k >= 0) { stack[sp++] = k; stack[sp++] = at + 1; continue }
      for (let i = -k - 1, e = i + K[at * 2 + 1]; i < e; i++) {
        const t = order[i] * 9, ax = T[t], ay = T[t + 1], az = T[t + 2], e1x = T[t + 3] - ax, e1y = T[t + 4] - ay, e1z = T[t + 5] - az, e2x = T[t + 6] - ax, e2y = T[t + 7] - ay, e2z = T[t + 8] - az, px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-12 || side !== 2 && (det > 0) === (side === 1) !== flip) continue; const inv = 1 / det, sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < 0 || u + v > 1) continue; const f = (e2x * qx + e2y * qy + e2z * qz) * inv; if (f > 0.02 && f < max) return true
      }
    } return false
  }
}
const trees = new WeakMap(), treeOf = (geo, from, count) => { let m = trees.get(geo); if (!m) trees.set(geo, m = new Map()); const k = `${from ?? 0}|${count ?? -1}|${geo.attributes.position.version ?? 0}`; let t = m.get(k); if (!t) m.set(k, t = new Tree(geo, from, count)); return t }
/** Sees through it: glass, water, what has thinned out. */ const clear = (m) => !m || m.visible === false || m.transparent || m.opacity < 0.99 || m.blending !== undefined && m.blending !== 1 && m.blending !== 0 || m.colorWrite === false || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial
const det3 = (e) => e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5])

export function drawn(g) {
  let list = [], turn = -1
  /** All that is drawn, each with a ball round it. Walked anew now and then, for games make things while they run. */
  const walk = () => {
    list = []; const people = new Set(); for (const e of g.entities) if (e.actor || e.pivot && e.rig) people.add(e._ob)
    const go = (m, seen) => {
      if (people.has(m) || m.isSprite || m.isLight || m.userData?.effect || m.userData?.skin) return; const on = seen && m.visible; if (!on) return
      if (m.isMesh && !m.isSkinnedMesh && m.geometry?.attributes?.position && !m.geometry.drawnBy && !m.geometry.isInstancedBufferGeometry && !m.isPoints) list.push(m); for (const c of m.children) go(c, on)
    }; go(g.scene, true)
  }
  const mats = (m) => Array.isArray(m.material) ? m.material[0] : m.material, _m = g.camera.three.matrixWorld.clone()
  const near = (c, r, a, b) => { /* does a ball touch the line? */ const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = x * x + y * y + z * z || 1, k = Math.min(1, Math.max(0, ((c[0] - a[0]) * x + (c[1] - a[1]) * y + (c[2] - a[2]) * z) / l)); return (a[0] + x * k - c[0]) ** 2 + (a[1] + y * k - c[1]) ** 2 + (a[2] + z * k - c[2]) ** 2 < (r + 1.4) ** 2 }
  /** Those that may be on a line from a to b, ready to be asked. */
  const about = (a, b) => {
    const out = [], put = (geo, e, from, count, name, side) => { if (!geo.boundingSphere && !geo.attributes.position) return; const inv = _m.fromArray(e).clone().invert().elements; out.push({ tree: treeOf(geo, from, count), inv, name, side: side === 2 ? 2 : side === 1 ? 1 : 0, flip: det3(e) < 0 }) }
    for (const m of list) {
      const mat = mats(m); if (clear(mat) || /^crowd:(?!rock|stone|boulder)|\btree\b|\bbush/.test(m.name)) continue; const geo = m.geometry, side = mat.side ?? 0, name = m.name || mat.name || geo.name || m.type
      if (m.isThrong) {
        const C = m.copies, d = C.gpu.things; for (let i = 0; i < C.n; i++) { if (!C.sizes[i]) continue; const q = i * 4; if (!near([C.balls[q], C.balls[q + 1], C.balls[q + 2]], C.balls[q + 3], a, b)) continue; const s = (C.slot + i) * OBJ; put(geo, [d[s], d[s + 4], d[s + 8], 0, d[s + 1], d[s + 5], d[s + 9], 0, d[s + 2], d[s + 6], d[s + 10], 0, d[s + 3], d[s + 7], d[s + 11], 1], undefined, undefined, name, side) } continue
      }
      if (m.isBatchedMesh) {
        const M = m.matrixWorld.clone(), looks = m.userData.looks, W = m.matrixWorld.elements, own = W[12] || W[13] || W[14] || W[0] !== 1
        ;(m._instanceInfo ?? []).forEach((x, i) => {
          if (!x.active || !x.visible) return; if (looks?.[i] && looks[i].paint.there < 0.5) return; m.getMatrixAt(i, M); if (own) M.premultiply(m.matrixWorld); const s = m.getBoundingSphereAt?.(x.geometryIndex, sphere); if (!s) return; const c = s.center.clone().applyMatrix4(M), k = Math.max(Math.hypot(M.elements[0], M.elements[1], M.elements[2]), Math.hypot(M.elements[4], M.elements[5], M.elements[6]), Math.hypot(M.elements[8], M.elements[9], M.elements[10])); if (!near(c.toArray(), s.radius * k, a, b)) return
          const r = m.getGeometryRangeAt(x.geometryIndex); put(geo, M.elements.slice(), r.start, r.count, name, side)
        }); continue
      }
      if (!geo.boundingSphere) geo.computeBoundingSphere(); const S = geo.boundingSphere; if (!(S.radius < 1e6)) continue
      const one = (e) => { const c = S.center.clone().applyMatrix4(_m.fromArray(e)), k = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); if (k > 0 && near(c.toArray(), S.radius * k, a, b)) put(geo, e, undefined, undefined, name, side) }
      if (m.isInstancedMesh) { const L = m.instanceMatrix.array, M = m.matrixWorld.clone(); for (let i = 0; i < m.count; i++) { M.fromArray(L, i * 16).premultiply(m.matrixWorld); one(M.elements.slice()) } } else { if (m.paint && m.paint.there < 0.5) continue; m.updateWorldMatrix(true, false); one(m.matrixWorld.elements.slice()) }
    } return out
  }
  let sphere = null
  const o = [0, 0, 0], d = [0, 0, 0], meets = (l, eye, to) => {
    for (const x of l) {
      const e = x.inv, w = (p, r) => e[r] * p[0] + e[4 + r] * p[1] + e[8 + r] * p[2] + e[12 + r]; o[0] = w(eye, 0); o[1] = w(eye, 1); o[2] = w(eye, 2); d[0] = w(to, 0) - o[0]; d[1] = w(to, 1) - o[1]; d[2] = w(to, 2) - o[2]
      for (let r = 0; r < 3; r++) if (!d[r]) d[r] = 1e-9; if (x.tree.hit(o, d, 1 - 1e-3, x.side, x.flip)) { l.splice(l.indexOf(x), 1); l.unshift(x); return x.name || '?' }
    } return ''
  }
  return {
    walk, about, meets, all: () => list,
    /** share: of the cells she fills, how many show; tall: how high she is in the picture, 0..1; by: what hides most. */
    seen(h, cam = g.camera.three, high = 40) {
      if (g.clock?.tick !== turn && (turn < 0 || Math.abs(g.clock.tick - turn) > 600)) { turn = g.clock.tick; walk() } sphere ??= new (g.scene.children.find((x) => x.isMesh && x.geometry?.boundingSphere)?.geometry.boundingSphere.constructor ?? Object)()
      cam.updateMatrixWorld(); const at = h._ob.position, eye = cam.position.toArray(), V = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, W = V.map(() => 0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) W[c * 4 + r] += P[k * 4 + r] * V[c * 4 + k]
      const body = bodyOf(h, 2), pts = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
      for (const b of body) { const n = b.P.length / 3, S = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = b.P[i * 3] + at.x, y = b.P[i * 3 + 1] + at.y, z = b.P[i * 3 + 2] + at.z, w = W[3] * x + W[7] * y + W[11] * z + W[15]; if (w < 0.05) { S[i * 3 + 2] = -1; continue } S[i * 3] = (W[0] * x + W[4] * y + W[8] * z + W[12]) / w; S[i * 3 + 1] = (W[1] * x + W[5] * y + W[9] * z + W[13]) / w; S[i * 3 + 2] = w; x0 = Math.min(x0, S[i * 3]); x1 = Math.max(x1, S[i * 3]); y0 = Math.min(y0, S[i * 3 + 1]); y1 = Math.max(y1, S[i * 3 + 1]) } pts.push(S) }
      if (!(x1 > x0) || !h.model.visible) return { share: 0, tall: 0, by: h.model.visible ? 'behind the eye' : 'too near', cells: 0 }
      const aspect = cam.aspect, cell = (y1 - y0) / high, wide = Math.max(4, Math.min(90, Math.ceil((x1 - x0) * aspect / cell))), G = new Float32Array(wide * high).fill(1e9), sx = wide / (x1 - x0), sy = high / (y1 - y0)
      body.forEach((b, k) => { const S = pts[k], I = b.I; for (let t = 0; t < I.length; t += 3) {
        const i = I[t] * 3, j = I[t + 1] * 3, l = I[t + 2] * 3; if (S[i + 2] < 0 || S[j + 2] < 0 || S[l + 2] < 0) continue; const ax = (S[i] - x0) * sx, ay = (S[i + 1] - y0) * sy, bx = (S[j] - x0) * sx, by = (S[j + 1] - y0) * sy, cx = (S[l] - x0) * sx, cy = (S[l + 1] - y0) * sy, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (!area) continue
        const u0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), u1 = Math.min(wide - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), v0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), v1 = Math.min(high - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
        for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) { const px = u + 0.5, py = v + 0.5, a = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, c = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area; if (a < 0 || c < 0 || a + c > 1) continue; const w = a * S[i + 2] + c * S[j + 2] + (1 - a - c) * S[l + 2]; if (w < G[v * wide + u]) G[v * wide + u] = w }
      } })
      // From each cell of hers back into the world, on the line from the eye.
      const L = about(eye, [at.x, at.y + 0.9, at.z]), I = cam.matrixWorld.elements, fy = 1 / P[5], fx = 1 / P[0], who = {}; let all = 0, shows = 0
      for (let v = 0; v < high; v++) for (let u = 0; u < wide; u++) { const w = G[v * wide + u]; if (w > 1e8) continue; all++; const nx = x0 + (u + 0.5) / sx, ny = y0 + (v + 0.5) / sy; if (Math.abs(nx) > 1 || Math.abs(ny) > 1) { who.frame = (who.frame ?? 0) + 1; continue } const vx = nx * fx * w, vy = ny * fy * w, vz = -w, to = [0, 1, 2].map((r) => I[r] * vx + I[4 + r] * vy + I[8 + r] * vz + I[12 + r]); const by = L.length ? meets(L, eye, to) : ''; if (by) who[by] = (who[by] ?? 0) + 1; else shows++ }
      return { share: all ? shows / all : 0, tall: (y1 - y0) / 2, by: Object.entries(who).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '', cells: all }
    },
  }
}

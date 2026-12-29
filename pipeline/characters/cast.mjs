// Puts people together from pieces: proportions, colours, levels of detail.
import path from 'node:path'
import { Quaternion, Vector3 } from 'three'
import { UNI, OUT } from './src.mjs'
import { Rig } from './rig.mjs'
import { Geo, setWeights, writeCharacter } from './geo.mjs'
import { BODY, MID, R, REGIONS, EYES } from './people.mjs'
import { hex, toHex } from './paint.mjs'
import { faceShape, moveMarks, reshape } from './shape.mjs'
import { clip, smooth, tuck } from './gear.mjs'
import { MOUTH, faceRig, faceWeights, landmarks, lashes, teeth } from './face.mjs'

/** A body's own joint places with the shared joint directions, so that shared moves can be played as they are. */
export function fitRig(body, move) {
  const wp = UNI.bones.map((b) => { const p = body.bone(b.name).wp.clone(); if (move) move(b.name, p); return p })
  return new Rig('universal', UNI.bones.map((b, i) => { const par = b.pi, q = b.q.clone(), p = wp[i].clone(); if (par >= 0) p.sub(wp[par]).applyQuaternion(UNI.bones[par].wq.clone().invert()); return { name: b.name, parent: b.parent, p, q } }))
}
export const UNI_HIPS = UNI.bone('pelvis').wp.y
export function paintRegions(g, colors) { for (let i = 0; i < g.n; i++) { const c = colors[REGIONS[g.reg[i]]]; if (g.reg[i] && c) for (let k = 0; k < 3; k++) g.col[i * 3 + k] *= c[k] / MID } return g }

/** Joins the pieces of a recipe. Returns pieces by picture set, the skeleton and its scale. */
export function assemble(lib, means, r) {
  const { P } = lib, sex = r.sex, order = Object.keys(EYES), L0 = landmarks(P[`${sex}.eyes`].geo, MOUTH[sex]), face = r.face ? faceShape(r.face, L0) : null, L = face ? moveMarks(L0, face, r.face) : L0
  let rig = faceRig(fitRig(BODY[r.body ?? sex]), L); const list = [], find = (p) => P[p.includes('.') ? p : `${sex}.${p}`], hat = r.parts.map((p) => find(p)?.hat).find(Boolean), covered = r.parts.some((p) => find(p)?.covers), onHead = /hair|hat_|helmet|cap$|beanie|crown|circlet|mask|glasses|shades|goggles|bandana|headband|eyepatch|hood/
  if (has(r, /^(tshirt|tank|shirt|sweater|mail)/) && !r.parts.includes('chest')) r = { ...r, parts: [...r.parts, 'chest'] }
  if (has(r, LONG)) r = { ...r, parts: r.parts.map((p) => p === 'hands' || p === 'arms' ? 'palms' : p) }
  for (const part of r.parts) {
    if (part === 'palms' && has(r, GLOVES)) continue
    if (covered && /^(eyes|brows|hair|beard|moustache|goatee)/.test(part)) continue
    const piece = P[part.includes('.') ? part : `${sex}.${part}`]; if (!piece) throw new Error(`${r.name}: no piece ${sex}.${part}`)
    let g = piece.geo.clone(); const kind = /eyes$/.test(piece.key) ? 'eyes' : /brows$/.test(piece.key) ? 'brows' : /beard|moustache|goatee/.test(piece.key) ? 'beard' : /\.(head|body)$/.test(piece.key) ? 'skin' : 'stay'
    if (kind === 'eyes') { const k = Math.max(0, order.indexOf(r.eyes ?? 'brown')), done = new Uint8Array(g.n); for (let t = 0; t < g.idx.length; t++) { const v = g.idx[t]; if (done[v]) continue; done[v] = 1; const d = piece.eyeShift[k][piece.gr.of[(t / 3) | 0]]; g.uv[v * 2] += d[0]; g.uv[v * 2 + 1] += d[1] } }
    if (hat && /hair/.test(piece.key)) tuck(g, hat.ring, hat.y, hat.room, lib.P[sex + '.dims'].topY + 0.004)
    if (face && (kind !== 'stay' || onHead.test(piece.key))) g.warp(face)
    faceWeights(g, rig, L, kind); if (kind === 'brows') { const lash = lashes(g, L); for (let i = 0; i < g.n; i++) if (lash[i]) { g.reg[i] = 0; g.col.set([0.045, 0.03, 0.026], i * 3) } }
    g = tailor(part, g, r, P[sex + '.dims']); if (part === 'belt') { let m = 9; for (let i = 0; i < g.n; i++) if (g.reg[i] === R.leather) m = Math.min(m, Math.hypot(g.pos[i * 3], g.pos[i * 3 + 2] + 0.012) + 0.007); g.inner = m }
    if (r.fit?.[part]) r.fit[part](g); paintRegions(g, r.rgb(piece.set)); list.push({ set: piece.set, g, part, detail: DETAIL.find(([re]) => re.test(piece.key))?.[1] ?? 1 }); if (kind === 'eyes') list.push({ set: piece.set, g: teeth(rig, L, P.flat, [0.62, 0.58, 0.5]), part: 'teeth', detail: 9 })
  }
  layers(list); carried(list); hide(list, P[sex + '.dims']); if (r.shape) rig = reshape(rig, list.map((x) => x.g), r.shape)
  return { rig, list, L, scale: rig.bone('pelvis').wp.y / UNI_HIPS }
}
const has = (r, re) => r.parts.some((p) => re.test(p))
/** Small tailoring that depends on what else is worn: tucked shirts, trousers in boots, hands instead of whole arms. */
function tailor(part, g, r, D) {
  if (/^(jeans|trousers|trousers_camo|leggings)$/.test(part) && has(r, /boots_combat|boots_space|ranger_boots|sabatons/)) { g = clip(g, (p) => p.y - 0.17); const top = 0.27; g.warp((p) => { const k = 1 - smooth(top - 0.01, top + 0.13, p.y); if (!k) return; const s = Math.sign(p.x), [ax, cz] = D.shaft(p.y), cx = s * ax, dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), lim = 0.05; if (d > lim) { const q = 1 + (lim / d - 1) * k; p.x = cx + dx * q; p.z = cz + dz * q } }) }
  if (/^(tshirt|tshirt_striped|sweater|shirt_plaid|shirt_long|tank|shirt_camo)$/.test(part) && has(r, /^(robe|skirt|skirt_long|skirt_short)$/)) g = clip(g, (p) => p.y - D.waist + 0.012)
  if (/^(shirt|tshirt|tank|sweater)/.test(part) && has(r, /^(coat|blazer)/)) g = clip(g, (p) => p.y - D.hips - 0.008) // tucked in
  if (part === 'leggings' && has(r, /^(robe|skirt_long)/)) g = clip(g, (p) => D.hips - 0.43 - p.y) // under robes only the lower legs are ever seen
  if (part === 'chest' && !has(r, /^tank/)) g = clip(g, (p) => Math.min(0.125 - Math.abs(p.x), p.y - D.sy + 0.15))
  if (part === 'sleeves' && has(r, /gauntlets/)) g = clip(g, (p) => D.elbowX + 0.075 - Math.abs(p.x))
  if (/^(tshirt|tank|sweater|shirt|jacket|blazer|mail)/.test(part)) for (let i = 0; i < g.n; i++) { const w = new Map(); let moved = 0; for (let c = 0; c < 4; c++) { const j = g.jnt[i * 4 + c], x = g.wgt[i * 4 + c]; if (!x) continue; if (D.LEG.has(j)) { w.set(j, x * 0.45); moved += x * 0.55 } else w.set(j, (w.get(j) ?? 0) + x) } if (moved) { w.set(D.pelvis, (w.get(D.pelvis) ?? 0) + moved); setWeights(g, i, w) } }
  if (/body$/.test(part) && has(r, GLOVES)) g = clip(g, (p) => D.wristX + 0.005 - Math.abs(p.x))
  if (part === 'arms' && has(r, GLOVES)) g = clip(g, (p) => D.wristX - 0.02 - Math.abs(p.x))
  return g
}
const GLOVES = /gloves|gauntlets/
const LONG = /shirt_long|sweater|shirt_plaid|shirt_camo|blazer|^jacket|^coat|^sleeves|suit/
/** Tops hang outside trousers and loose cloth outside everything: moves vertices out along the surface below. */
const OVER = [[/^(tshirt|tank|sweater|shirt|mail)/, /^(jeans|trousers|leggings|shorts)/, 0.007], [/^(jacket|blazer|coat|vest|surcoat|breastplate)/, /^(jeans|trousers|leggings|shorts|tshirt|tank|sweater|shirt|mail)/, 0.007], [/^(tabard|apron|scarf|tie)/, /^(jeans|trousers|leggings|tshirt|tank|sweater|shirt|mail|surcoat|breastplate|skirt|robe|peasant_top|ranger_top)/, 0.008]]
function layers(list) {
  const cell = 0.03, key = (x, y, z) => ((x + 60) * 121 + (y + 5)) * 121 + z + 60
  for (const [up, down, gap] of OVER) for (const { g, part } of list) {
    if (!up.test(part)) continue; const hash = new Map(); for (const b of list) if (b.g !== g && down.test(b.part) && !up.test(b.part)) { const q = b.g; for (let i = 0; i < q.n; i++) { const k = key(Math.floor(q.pos[i * 3] / cell), Math.floor(q.pos[i * 3 + 1] / cell), Math.floor(q.pos[i * 3 + 2] / cell)); (hash.get(k) ?? hash.set(k, []).get(k)).push(q, i) } } if (!hash.size) continue
    const w = g.weld(), move = new Float32Array(g.n * 3); for (let i = 0; i < g.n; i++) { if (w[i] !== i) continue; const o = i * 3, px = g.pos[o], py = g.pos[o + 1], pz = g.pos[o + 2], cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell); let push = 0, best = 0.0006, n = null; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const h = hash.get(key(cx + a, cy + b, cz + c)); if (h) for (let k = 0; k < h.length; k += 2) { const q = h[k], j = h[k + 1] * 3, dx = px - q.pos[j], dy = py - q.pos[j + 1], dz = pz - q.pos[j + 2], d = dx * q.nrm[j] + dy * q.nrm[j + 1] + dz * q.nrm[j + 2], lat = dx * dx + dy * dy + dz * dz - d * d; if (d > -0.035 && lat < best && q.nrm[j + 1] > -0.7) { best = lat; push = Math.max(0, gap - d); n = [q.nrm[j], q.nrm[j + 1], q.nrm[j + 2]] } } } if (n && push) for (let c = 0; c < 3; c++) move[o + c] = n[c] * push }
    // spread the change so that edges stay smooth
    const nb = new Map(); for (let t = 0; t < g.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = w[g.idx[t + e]], b = w[g.idx[t + (e + 1) % 3]]; (nb.get(a) ?? nb.set(a, []).get(a)).push(b); (nb.get(b) ?? nb.set(b, []).get(b)).push(a) } for (let n = 0; n < 3; n++) { const m = move.slice(); for (const [v, l] of nb) for (let c = 0; c < 3; c++) { let s = 0; for (const u of l) s += m[u * 3 + c]; const a = s / l.length; if (Math.abs(a) > Math.abs(m[v * 3 + c])) move[v * 3 + c] = m[v * 3 + c] + (a - m[v * 3 + c]) * 0.7 } } for (let i = 0; i < g.n; i++) for (let c = 0; c < 3; c++) g.pos[i * 3 + c] += move[w[i] * 3 + c]
  }
  // a belt goes around whatever is there
  for (const { g, part } of list) if (part === 'belt') { const N = 36, R2 = new Float32Array(N), cz = -0.012, b = g.bounds(), y0 = b.lo[1] - 0.004, y1 = b.hi[1] + 0.004; for (const x of list) if (x.g !== g && !/hands|palms|arms|gloves|gauntlets|cape|tabard|apron|pouches|teeth|quiver|scarf/.test(x.part)) for (let i = 0; i < x.g.n; i++) { const y = x.g.pos[i * 3 + 1]; if (y < y0 || y > y1 || Math.abs(x.g.pos[i * 3]) > 0.32) continue; const px = x.g.pos[i * 3], pz = x.g.pos[i * 3 + 2] - cz, k = Math.round((Math.atan2(px, pz) / (Math.PI * 2) + 1) * N) % N; R2[k] = Math.max(R2[k], Math.hypot(px, pz)) }
    for (let n = 0; n < 6; n++) { const c = R2.slice(); for (let k = 0; k < N; k++) { const a = (c[(k + N - 1) % N] + c[(k + 1) % N]) / 2; R2[k] = c[k] ? Math.max(c[k], a * 0.998) : a } } g.warp((p) => { const x = p.x, z = p.z - cz, r = Math.hypot(x, z), f = (Math.atan2(x, z) / (Math.PI * 2) + 1) * N, k = Math.floor(f), t = f - k, want = R2[k % N] * (1 - t) + R2[(k + 1) % N] * t; if (!want) return; const flat = Math.hypot(x / 1.07, z) ; void flat; const q = (want + 0.005 + Math.max(0, r - g.inner)) / r; p.x = x * q; p.z = cz + z * q }) }
}
/** Packs rest on whatever is worn on the back. */
function carried(list) { for (const { g, part } of list) if (/^(backpack|pack_space)$/.test(part)) { const b = g.bounds(); let back = 0; for (const x of list) if (!/backpack|pack_space|cape|quiver|hair|arms|sleeves/.test(x.part)) for (let i = 0; i < x.g.n; i++) if (Math.abs(x.g.pos[i * 3]) < 0.09 && x.g.pos[i * 3 + 1] > b.lo[1] + 0.03 && x.g.pos[i * 3 + 1] < b.hi[1] - 0.05) back = Math.min(back, x.g.pos[i * 3 + 2]); const packs = g.pick(g.idx); void packs; let front = -1; for (let i = 0; i < g.n; i++) if (Math.abs(g.pos[i * 3]) < 0.06 && g.pos[i * 3 + 2] < 0) front = Math.max(front, g.pos[i * 3 + 2]); const d = Math.min(0, back - front + 0.004); if (d < 0) g.warp((p) => { p.z += d * smooth(0.02, -0.06, p.z) }, false); straps(g, list) } }
/** The straps of a pack lie on the cloth, over the shoulders and down the chest: each piece of them goes out, or in, until all of it is just clear of what is worn there. */
function straps(g, list) {
  const own = []; let top = -9; for (let i = 0; i < g.n; i++) if (g.reg[i] === R.leather) { own.push(i); top = Math.max(top, g.pos[i * 3 + 1]) } const chest = top - 0.19, tris = [], [a, b, c, o, d, e1, e2, h, q] = Array.from({ length: 9 }, () => new Vector3())
  for (const { g: u, part } of list) if (u !== g && !/cape|quiver|hair|beard|arms|hands|palms|sleeves|head|teeth|eyes|brows|hat|cap$|scarf|hood/.test(part)) for (let t = 0; t < u.idx.length; t += 3) if (u.pos[u.idx[t] * 3 + 1] > top - 0.42 && Math.abs(u.pos[u.idx[t] * 3]) < 0.24) tris.push([u, t])
  const way = (p) => d.set(p.x * 0.65, p.y - Math.min(p.y, chest), p.z + 0.02).normalize(), need = new Float32Array(g.n).fill(-9), out = new Float32Array(g.n)
  for (const i of own) { o.fromArray(g.pos, i * 3); way(o); for (const [u, t] of tris) { a.fromArray(u.pos, u.idx[t] * 3); b.fromArray(u.pos, u.idx[t + 1] * 3); c.fromArray(u.pos, u.idx[t + 2] * 3); e1.subVectors(b, a); e2.subVectors(c, a); h.crossVectors(d, e2); const det = e1.dot(h); if (Math.abs(det) < 1e-10) continue; q.subVectors(o, a); const U = q.dot(h) / det; if (U < 0 || U > 1) continue; q.cross(e1); const W = d.dot(q) / det; if (W < 0 || U + W > 1) continue; const T = e2.dot(q) / det; if (T > -0.05 && T < 0.09) need[i] = Math.max(need[i], T + 0.006) } }
  const near = (i, r, fn) => { for (const j of own) if (Math.hypot(g.pos[i * 3] - g.pos[j * 3], g.pos[i * 3 + 1] - g.pos[j * 3 + 1], g.pos[i * 3 + 2] - g.pos[j * 3 + 2]) < r) fn(j) }
  for (const i of own) { let m = -9; near(i, 0.034, (j) => { m = Math.max(m, need[j]) }); out[i] = m < -1 ? 0 : Math.max(m, -0.012) } const even = out.slice(); for (const i of own) { let sum = 0, n = 0; near(i, 0.03, (j) => { sum += out[j]; n++ }); even[i] = Math.max(out[i], sum / n) }
  const mine = new Set(own); g.warp((p, i) => { if (mine.has(i)) p.addScaledVector(way(p), even[i]) })
}
/** What covers what: skin 0, shirts and trousers 1, then coats, armour, boots and gloves. */
const DEPTH = [[/^(vest|jacket|blazer|coat|breastplate|surcoat|robe|boots|gloves|gauntlets|sabatons|greaves|cuisses|kneecaps|sneakers|shoes|ranger_(boots|bracers|belt)|peasant_boots)/, 4], [/^mail/, 3], [/^(sleeves|peasant_arms|ranger_arms)/, 1], [/^(tshirt|shirt|tank|sweater|peasant_|ranger_|jeans|trousers|shorts|leggings|suit)/, 2], [/head$|chest|arms|hands|fingers|palms|shins|body$/, 0]]
const has2 = (rank, re) => rank.some((r) => re.test(r.x.part))
const depth = (part) => /hood$|pauldron/.test(part) ? -1 : DEPTH.find(([re]) => re.test(part))?.[1] ?? -1
/** Takes away what clothes cover, so that nothing can poke through and no triangle is wasted. */
function hide(list, D) {
  const C = 0.03, key = (x, y, z) => ((x + 60) * 121 + (y + 5)) * 121 + z + 60, rank = list.map((x) => ({ x, d: depth(x.part) })), o = new Vector3(), n = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), e1 = new Vector3(), e2 = new Vector3(), h = new Vector3(), s = new Vector3(), q = new Vector3()
  for (const { x, d } of rank) {
    if (d < 0 || d > 3) continue; const over = rank.filter((r) => r.d > d && r.x !== x); if (!over.length) continue; const g = x.g, cells = new Map(), tris = []
    for (const { x: { g: u, part } } of over) for (let t = 0; t < u.idx.length; t += 3) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const v = u.pos[u.idx[t + k] * 3 + j]; lo[j] = Math.min(lo[j], v); hi[j] = Math.max(hi[j], v) } if (/^(coat|robe)/.test(part) && hi[1] < (hi[2] < 0.04 ? D.hips - 0.12 : D.waist)) continue; const id = tris.length; tris.push([u, t]); for (let i = Math.floor(lo[0] / C); i <= Math.floor(hi[0] / C); i++) for (let j = Math.floor(lo[1] / C); j <= Math.floor(hi[1] / C); j++) for (let k = Math.floor(lo[2] / C); k <= Math.floor(hi[2] / C); k++) { const kk = key(i, j, k); (cells.get(kk) ?? cells.set(kk, []).get(kk)).push(id) } }
    const w = g.weld(), cov = new Uint8Array(g.n), FROM = -0.016, TO = 0.055
    for (let i = 0; i < g.n; i++) { if (w[i] !== i) continue; o.fromArray(g.pos, i * 3); n.fromArray(g.nrm, i * 3); if (d > 1 && o.y < D.hips - (o.z < 0 && has2(rank, /^coat/) ? 0.11 : 0.03) && o.y > 0.36) continue // trousers stay whole under hems that swing
      const seen = new Set(); let hit = false; for (let k = FROM; k <= TO && !hit; k += 0.012) { q.copy(n).multiplyScalar(k).add(o); for (const id of cells.get(key(Math.floor(q.x / C), Math.floor(q.y / C), Math.floor(q.z / C))) ?? []) { if (seen.has(id)) continue; seen.add(id); const [u, t] = tris[id]; a.fromArray(u.pos, u.idx[t] * 3); b.fromArray(u.pos, u.idx[t + 1] * 3); c.fromArray(u.pos, u.idx[t + 2] * 3); e1.subVectors(b, a); e2.subVectors(c, a); h.crossVectors(n, e2); const det = e1.dot(h); if (Math.abs(det) < 1e-10) continue; const f = 1 / det; s.subVectors(o, a); const U = f * s.dot(h); if (U < -0.02 || U > 1.02) continue; q.crossVectors(s, e1); const V2 = f * n.dot(q); if (V2 < -0.02 || U + V2 > 1.02) { q.copy(n).multiplyScalar(k).add(o); continue } const T = f * e2.dot(q); if (T > FROM && T < TO) { hit = true; break } q.copy(n).multiplyScalar(k).add(o) } } if (hit) cov[i] = 1 }
    // keep a strip under every edge
    const near = new Uint8Array(g.n), far = new Float32Array(g.n).fill(9); for (let i = 0; i < g.n; i++) if (!cov[w[i]]) far[w[i]] = 0; for (let more = true, n2 = 0; more && n2 < 12; n2++) { more = false; for (let t = 0; t < g.idx.length; t += 3) for (let e = 0; e < 3; e++) { const p = w[g.idx[t + e]], r = w[g.idx[t + (e + 1) % 3]], l = Math.hypot(g.pos[p * 3] - g.pos[r * 3], g.pos[p * 3 + 1] - g.pos[r * 3 + 1], g.pos[p * 3 + 2] - g.pos[r * 3 + 2]); if (far[p] + l < far[r] - 1e-6) { far[r] = far[p] + l; more = true } if (far[r] + l < far[p] - 1e-6) { far[p] = far[r] + l; more = true } } } for (let i = 0; i < g.n; i++) near[i] = far[w[i]] > 0.018 ? 1 : 0
    const kept = g.filter((t, i, j, k) => !(near[w[i]] && near[w[j]] && near[w[k]])); if (kept.tris < g.tris) x.g = kept.tris ? kept : g.pick(g.idx.slice(0, 3))
  }
}
/** How many triangles a piece keeps compared with the rest: faces matter most, buckles least. */
const DETAIL = [[/chest/, 0.4], [/\.head/, 2.6], [/brows|eyes/, 1.6], [/hair|beard/, 1.5], [/hands|fingers/, 1.1], [/boots|bracers|belt/, 0.55]]
export const matOf = (set) => ({ name: `hero_${set}`, rough: 1, metal: 1, extras: { map: `hero_${set}/color`, normalMap: `hero_${set}/normal`, ormMap: `hero_${set}/orm` } })
/** Things that games may want to take off: they are nodes of their own. */
export const WEARABLE = [[/^cape/, 'cape'], [/hood$/, 'hood'], [/helmet|^hat_|^cap$|beanie|crown|circlet|bandana|headband/, 'hat'], [/^mask/, 'mask'], [/glasses|shades|goggles|eyepatch/, 'glasses'], [/backpack|pack_space/, 'pack'], [/quiver/, 'quiver'], [/pauldron/, 'pauldrons'], [/scarf/, 'scarf'], [/apron|tabard/, 'apron']]
const wornAs = (part) => WEARABLE.find(([re]) => re.test(part))?.[1] ?? ''
/** Shares a number of triangles among pieces by detail and joins what shares a picture. Returns [part name, materials]. */
export function level(list, want, error, o) {
  const total = list.reduce((s, x) => s + x.g.tris * x.detail, 0), by = new Map(); for (const x of list) { const t = Math.max(12, Math.round(want * x.g.tris * x.detail / total)), g = t >= x.g.tris ? x.g.clone() : x.g.simplify(t, error, o); if (!g.tris) continue; const part = wornAs(x.part), sets = by.get(part) ?? by.set(part, new Map()).get(part); (sets.get(x.set) ?? sets.set(x.set, []).get(x.set)).push(g) } return [...by].sort(([p], [q]) => p < q ? -1 : 1).map(([part, sets]) => [part, [...sets].map(([set, l]) => ({ mat: set, geo: Geo.merge(l) }))])
}
export async function writePerson(lib, means, r, { lods = [9800, 3600, 1150] } = {}) {
  const { rig, list, scale } = assemble(lib, means, r), sets = [...new Set(list.map((x) => x.set))], parts = new Set(), count = []
  const levels = lods.flatMap((want, i) => { const l = level(list, want, [0.006, 0.035, 0.2][i], i ? { nrm: [0, 0.25, 0.08][i], uv: [0, 0.12, 0.03][i], col: [0, 0.4, 0.3][i], flags: ['Prune', 'Permissive'] } : { nrm: 0.45, uv: 0.3 }); count.push(l.reduce((s, [, prims]) => s + prims.reduce((t, p) => t + p.geo.tris, 0), 0)); return l.map(([part, prims]) => { if (part) parts.add(part); return { name: (part || r.name) + (i ? `_lod${i}` : ''), prims } }) })
  const out = await writeCharacter(path.join(OUT, `models/characters/${r.name}.glb`), { rig, scale, levels, name: r.name, mats: Object.fromEntries(sets.map((s) => [s, matOf(s)])), regions: REGIONS, joints: rig.bones.filter((b) => b.pi >= 0).map((b) => b.name) }); return { ...out, tris: count, sets, rig, scale, list, parts: [...parts] }
}
void Quaternion; void Vector3; void hex; void toHex; void R

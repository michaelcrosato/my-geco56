// A strip of figures: what a body does while keys are played, from the side and from the front, with a bar for as long as a foot or a hand is
// on its place, and in numbers what an animator would find fault with. The real engine runs, without a browser (bare.mjs), and the figures
// are drawn here: left limbs blue, right limbs red. Seconds, also on a machine that is busy.
//   node tools/strip.mjs adventurer_f "wait 0.2, sprint 0.8, jump 0.3, until land, run 0.5, stop 0.6"
//     --every 3        steps from one figure to the next           --from 0.5 --to 1.2   only this time
//     --fps 144        pictures a second, --slow 0.3 slow motion   --size 74             pixels for a metre
//     --view side,front,back,top                                   --turn                looks at him from his own side, however he turns; water is a blue line
//     --code "g.box({ pos: [0, 0.5, 6], size: [4, 1, 1] })"        what stands there; the hero is hero. What is near him is drawn, half to be seen through, people whole, their left limbs green and the right ones orange; --empty leaves it out
//     --hero "skills: true"   --clips "vault, wave"                his options, and clips that no word of the code brings along
//     --by pad         a controller presses it, or two thumbs (touch), or keys and mouse (keys): all that lies between hand and rules is in it
//     --motion look    only this half is the new one ('before': none)   --out strip.png
//   node tools/strip.mjs --yard drops --from 1.2 --to 2.4         a station of examples/playground: its show, or keys of yours behind the name
//   node tools/strip.mjs adventurer_f --clip roll,jump             recordings as they are, ten pictures of each
//   node tools/strip.mjs goblin --stance skid,belly               poses by hand (stances.ts), through their beat or flight; --beat turn names it, --speed 5.5 is his pace
//   node tools/strip.mjs adventurer_f --gaits 0.44,2,5.5 --way 45  a round of his steps at so many m/s, so many degrees to his left; without numbers nine speeds
// Keys as in tests/motion-kit.mjs: sprint run jog walk stroll creep stop, ahead left right back, turn 45, jump crouch roll dash use attack,
// hold crouch, drop crouch, wait 0.3, until land, until hang; + joins what begins together. face 90: from now on that is ahead.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { bare } from './bare.mjs'
import { ROOT, UsageError } from './build.mjs'
import { thumbs } from './thumbs.mjs'

// ---- drawing ----
const FINE = 2, LIGHT = [-0.42, 0.72, 0.55], BLUE = [92, 134, 214], RED = [222, 98, 78], CLAY = [176, 172, 164], SKIN = [232, 196, 164], THING = [120, 116, 110], GREEN = [86, 164, 112], ORANGE = [226, 152, 62], SLATE = [140, 156, 178], INK = { footL: '#2a62d8', footR: '#d8452a', handL: '#8fb0f0', handR: '#f0a08f' }
/** A sheet of paper on which bodies are drawn without perspective, with outlines, and over them lines and words. */
class Sheet {
  constructor(w, h) { this.w = w = Math.ceil(w); this.h = h = Math.ceil(h); this.W = w * FINE; this.H = h * FINE; const n = this.W * this.H; this.rgb = new Uint8Array(n * 3).fill(244); this.far = new Float32Array(n).fill(-1e9); this.part = new Uint16Array(n); this.under = ''; this.over = ''; this.bodies = 0 }
  /** P: pixels right and down and metres towards the eye. N: normals, y up. C: colours. All for each corner; I: three corners each. */
  /** veil: drawn so that one sees through it, and only that far to both sides of a place, [pixels right, half as wide]. */
  mesh(P, N, C, part, I, body, veil) {
    const { W, H, rgb, far, part: parts } = this, from = veil ? (veil[0] - veil[1]) * FINE : 0, to = veil ? (veil[0] + veil[1]) * FINE : W - 1
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2], ax = P[a * 3] * FINE, ay = P[a * 3 + 1] * FINE, bx = P[b * 3] * FINE, by = P[b * 3 + 1] * FINE, cx = P[c * 3] * FINE, cy = P[c * 3 + 1] * FINE, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (!(area < 0)) continue
      const x0 = Math.max(0, Math.ceil(from), Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(W - 1, Math.floor(to), Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5)); if (x0 > x1 || y0 > y1) continue
      const lit = (i) => 0.5 + 0.5 * Math.max(0, N[i * 3] * LIGHT[0] + N[i * 3 + 1] * LIGHT[1] + N[i * 3 + 2] * LIGHT[2]) + 0.12 * N[i * 3 + 1], la = lit(a), lb = lit(b), lc = lit(c), za = P[a * 3 + 2], zb = P[b * 3 + 2], zc = P[c * 3 + 2], k = 1 / area
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (veil && (x ^ y) & 1) continue; const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * k, v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * k, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue
        const z = u * za + v * zb + w * zc, o = y * W + x; if (z <= far[o]) continue; far[o] = z; parts[o] = body * 16 + part[a] + 1; const l = u * la + v * lb + w * lc; for (let j = 0; j < 3; j++) rgb[o * 3 + j] = Math.min(255, (u * C[a * 3 + j] + v * C[b * 3 + j] + w * C[c * 3 + j]) * l)
      }
    }
  }
  outline() {
    const { W, H, part, far, rgb } = this, dark = []; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x, p = part[o]; if (!p) continue; let k = 0; for (const q of [o + 1, o - 1, o + W, o - W]) k = Math.max(k, !part[q] ? 0.75 : far[o] - far[q] > 0.05 ? 0.7 : part[q] !== p && far[o] >= far[q] ? 0.25 : 0); if (k) dark.push(o * 3, 1 - k) }
    for (let i = 0; i < dark.length; i += 2) for (let j = 0; j < 3; j++) rgb[dark[i] + j] *= dark[i + 1]
  }
  line(x0, y0, x1, y1, color = '#aaa', w = 1, under = false) { const s = `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${color}" stroke-width="${w}"/>`; if (under) this.under += s; else this.over += s }
  rect(x, y, w, h, color) { this.over += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0.5, w).toFixed(1)}" height="${h}" fill="${color}"/>` }
  text(x, y, s, size = 9, color = '#777', anchor = 'middle') { this.over += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" font-family="DejaVu Sans, sans-serif" fill="${color}" text-anchor="${anchor}">${String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</text>` }
  async save(file) {
    this.outline(); const svg = (s) => ({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}">${s}</svg>`) }), n = this.W * this.H, rgba = Buffer.alloc(n * 4); for (let i = 0; i < n; i++) { rgba[i * 4] = this.rgb[i * 3]; rgba[i * 4 + 1] = this.rgb[i * 3 + 1]; rgba[i * 4 + 2] = this.rgb[i * 3 + 2]; rgba[i * 4 + 3] = this.part[i] ? 255 : 0 }
    const figures = await sharp(rgba, { raw: { width: this.W, height: this.H, channels: 4 } }).resize(this.w, this.h).png({ compressionLevel: 1 }).toBuffer(); await sharp({ create: { width: this.w, height: this.h, channels: 3, background: '#f4f4f0' } }).composite([svg(this.under), { input: figures }, svg(this.over)]).toFile(file)
  }
}
const KIND = [[/^clavicle/, 5, CLAY], [/^(thigh|calf|foot|ball|upperleg|lowerleg|toes)_l$/, 0, BLUE], [/^(thigh|calf|foot|ball|upperleg|lowerleg|toes)_r$/, 1, RED], [/_l$/, 2, BLUE], [/_r$/, 3, RED], [/^(head|eye|lids|jaw|brow|mouth)/, 4, SKIN], [/./, 5, CLAY]]
/** All that belongs to somebody as his bones stand now, in the axes of the world, from the place where he is. */
export function bodyOf(h, level = 1) {
  const box = h.levels[Math.min(level, h.levels.length - 1)], out = [], at = h._ob.position; h._ob.updateWorldMatrix(true, true)
  h._ob.traverse((m) => {
    let up = m, seen = true; for (; up && up !== h._ob; up = up.parent) if (!up.visible && up !== box) seen = false; const inBox = (() => { for (let o = m; o; o = o.parent) if (o === box) return true; return false })(); if (!m.isMesh || m.isSkinnedMesh !== true && !seen || m.isSkinnedMesh && !inBox) return
    const g = m.geometry, p = g.attributes.position, q = g.attributes.normal, n = p.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint8Array(n * 3), part = new Uint8Array(n), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = m.isSkinnedMesh ? m.skeleton.bones : [m], kinds = bones.map((b) => m.isSkinnedMesh ? KIND.find(([re]) => re.test(b.name)) : [0, 6, THING])
    const M = bones.map((b, i) => m.isSkinnedMesh ? b.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]).multiply(m.bindMatrix).elements : b.matrixWorld.elements)
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = q ? q.getX(i) : 0, b = q ? q.getY(i) : 1, c = q ? q.getZ(i) : 0, o = i * 3; let most = -1, kind = kinds[0]
      for (let k = 0; k < (sw ? 4 : 1); k++) { const w = sw ? sw.getComponent(i, k) : 1; if (w <= 0) continue; const j = si ? si.getComponent(i, k) : 0, e = M[j]; for (let r = 0; r < 3; r++) { P[o + r] += w * (e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]); N[o + r] += w * (e[r] * a + e[4 + r] * b + e[8 + r] * c) } if (w > most) { most = w; kind = kinds[j] } }
      const l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; P[o] -= at.x; P[o + 1] -= at.y; P[o + 2] -= at.z; for (let r = 0; r < 3; r++) { N[o + r] /= l; C[o + r] = kind[2][r] } part[i] = kind[1]
    }
    out.push({ P, N, C, part, I: g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i) })
  }); return out
}
/** Everybody else who is near him, in colours of their own. */
export function othersOf(g, h, far = 3) {
  const out = [], at = h._ob.position; for (const e of g.entities) {
    if (e === h || !e.levels?.length || !e._ob.visible) continue; const [x, y, z] = [e._ob.position.x - at.x, e._ob.position.y - at.y, e._ob.position.z - at.z]; if (Math.hypot(x, z) > far) continue
    for (const m of bodyOf(e)) { for (let i = 0; i < m.P.length; i += 3) { m.P[i] += x; m.P[i + 1] += y; m.P[i + 2] += z; const k = m.part[i / 3]; m.C.set(k === 0 || k === 2 ? GREEN : k === 1 || k === 3 ? ORANGE : k === 5 ? SLATE : m.C.subarray(i, i + 3), i); m.part[i / 3] += 7 } out.push(m) }
  } return out
}
/** What stands near him, as it is drawn: meshes of their own, and what pools and batches draw. */
export function thingsOf(g, h, far = 2.2) {
  const out = [], at = h._ob.position, near = (e) => Math.hypot(e[12] - at.x, e[14] - at.z) < far + 2, put = (geo, e, from = 0, count = geo.index ? geo.index.count : geo.attributes.position.count) => {
    const p = geo.attributes.position, q = geo.attributes.normal, ix = geo.index, n = count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint8Array(n * 3), keep = []
    for (let k = 0; k < n; k++) { const i = ix ? ix.getX(from + k) : from + k, x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = q.getX(i), b = q.getY(i), c = q.getZ(i), o = k * 3; for (let r = 0; r < 3; r++) { P[o + r] = e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]; N[o + r] = e[r] * a + e[4 + r] * b + e[8 + r] * c; C[o + r] = [196, 158, 112][r] } P[o] -= at.x; P[o + 1] -= at.y; P[o + 2] -= at.z; const l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; for (let r = 0; r < 3; r++) N[o + r] /= l }
    for (let t = 0; t < n; t += 3) { const o = t * 3, d = [0, 1, 2].map((k) => Math.hypot(P[o + k * 3], P[o + k * 3 + 2])), long = Math.max(...[0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((r) => P[o + k * 3 + r] - P[o + (k + 1) % 3 * 3 + r])))); if (Math.min(...d) < far && long < 5) keep.push(t, t + 1, t + 2) } if (keep.length) out.push({ P, N, C, part: new Uint8Array(n).fill(6), I: Uint32Array.from(keep), veil: true })
  }
  g.scene.traverseVisible((m) => { if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || !m.geometry?.attributes?.normal || m.material?.transparent) return; for (let o = m; o; o = o.parent) if (o === h._ob) return; m.updateWorldMatrix(true, false); if (m.isBatchedMesh) { const M = m.matrixWorld.clone(); (m._instanceInfo ?? []).forEach((x, i) => { if (!x.active || !x.visible) return; m.getMatrixAt(i, M); const r = m.getGeometryRangeAt(x.geometryIndex); if (near(M.elements) && r.count < 12000) put(m.geometry, M.elements, r.start, r.count) }) } else if (near(m.matrixWorld.elements) && (m.geometry.index?.count ?? 0) < 30000) put(m.geometry, m.matrixWorld.elements) })
  for (const e of g.entities) if (e !== h && e.slot && e._made && near(e._ob.matrixWorld.elements)) { const r = e._made(); r.position.copy(e._ob.position); r.quaternion.copy(e._ob.quaternion); r.scale.copy(e._ob.scale); r.updateMatrixWorld(true); r.traverse((m) => { if (m.isMesh && m.geometry.attributes.normal && m.geometry.attributes.position.count < 9000) put(m.geometry, m.matrixWorld.elements) }) }
  return out
}
/** Right, and towards the eye, of each way to look at him, when he looks along z: in x and z of the world. */
const VIEWS = { side: [[0, 1], [-1, 0]], front: [[1, 0], [0, 1]], back: [[-1, 0], [0, -1]], top: [[0, 1], [0, 0]] }
/** A way over the ground, x and z, turned with him. */
const turned = ([a, b], yaw) => [a * Math.cos(yaw) + b * Math.sin(yaw), b * Math.cos(yaw) - a * Math.sin(yaw)]
/** Draws such a body with his feet at x, y of the sheet. yaw: turns the eye with him. up: metres that he is over the line. */
function figure(sheet, body, view, x, y, px, yaw = 0, up = 0, wide = 1e4) {
  const [r, e] = VIEWS[view].map((v) => turned(v, yaw)), top = view === 'top', id = sheet.bodies++ % 4000, side = turned([-1, 0], yaw)
  for (const { P, N, C, part, I, veil } of body) {
    const n = P.length / 3, Q = new Float32Array(n * 3), M = new Float32Array(n * 3)
    for (let i = 0; i < n * 3; i += 3) { const X = P[i], Y = P[i + 1] + up, Z = P[i + 2]; Q[i] = x + (X * r[0] + Z * r[1]) * px; M[i] = N[i] * r[0] + N[i + 2] * r[1]; if (top) { Q[i + 1] = y + (X * side[0] + Z * side[1]) * px; Q[i + 2] = Y; M[i + 1] = -(N[i] * side[0] + N[i + 2] * side[1]); M[i + 2] = N[i + 1] } else { Q[i + 1] = y - Y * px; Q[i + 2] = X * e[0] + Z * e[1]; M[i + 1] = N[i + 1]; M[i + 2] = N[i] * e[0] + N[i + 2] * e[1] } }
    sheet.mesh(Q, M, C, part, I, id, veil && [x, wide])
  } return r
}

/** What hangs, stands and runs about him for hands and feet, as lines from where he is: ladders, ropes, poles, bars, rails. */
const GEAR = `import { gearOf } from 'geco/char/skills'\n;(globalThis as any).__gear = gearOf`
function gearLines(g, at) {
  const out = [], G = globalThis.__gear?.(g); if (!G) return out
  const add = (e, a, b) => { const l = [a, b].map((p) => { const v = e.pos.clone().set(...p); if (e.line) { const m = e.line.matrix(true); return [m[4] * v.y + m[12], m[5] * v.y + m[13], m[6] * v.y + m[14]] } return v.applyQuaternion(e._ob.quaternion).add(e._ob.position).toArray() }); out.push([...l.map((p) => p.map((x, i) => x - at[i])), '#c28a10']) }
  for (const { e, kind, h, w, every, first } of G.climb) if (kind === 'rope') add(e, [0, 0, 0], [0, -h, 0]); else { for (const s of [-1, 1]) add(e, [s * w / 2, 0, 0], [s * w / 2, h, 0]); for (let y = first; y < h; y += every) add(e, [-w / 2, y, 0], [w / 2, y, 0]) }
  for (const { e, kind, long, half, rise, every } of G.bars) if (kind === 'pole') for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(e, [x * half, 0, z * half], [x * half, long, z * half]); else { const n = every ? Math.round(long / every) : 0; for (let i = 0; i <= n; i++) add(e, [-half, n && rise * i / n, n && long * i / n], [half, n && rise * i / n, n && long * i / n]); if (n) for (const s of [-1, 1]) add(e, [s * half, 0, 0], [s * half, rise, long]) }
  for (const r of G.rails) for (let i = 1; i < r.points.length; i++) out.push([...[r.points[i - 1], r.points[i]].map((p) => [p.x - at[0], p.y - at[1], p.z - at[2]]), '#c28a10'])
  return out.filter(([a, b]) => Math.min(Math.hypot(...a), Math.hypot(...b)) < 5 || Math.hypot(...a.map((x, i) => x - b[i])) > 5)
}

// ---- keys ----
const PUSH = { stop: 0, creep: 0.15, stroll: 0.35, walk: 0.5, jog: 0.7, run: 1, sprint: 1 }, WAY = { ahead: 0, left: Math.PI / 2, right: -Math.PI / 2, back: Math.PI }, ALSO = { use: 'interact' }, BUTTONS = ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block', 'heavy']
export function parse(text) {
  return text.split(',').map((part) => part.trim()).filter(Boolean).map((part) => {
    const o = { press: [], hold: [], drop: [] }, [, body, time] = /^(.*?)(?:\s+(-?[\d.]+))?$/.exec(part)
    for (const word of body.split('+').map((w) => w.trim())) {
      const [first, second] = word.split(/\s+/), two = /^(until|hold|drop)$/.test(first), known = two || first in PUSH || first in WAY || /^(wait|turn|face)$/.test(first) || BUTTONS.includes(ALSO[first] ?? first); if (!known || two !== !!second) throw new UsageError(`"${part}" is no part of a script.`, "Example: 'sprint 1, jump 0.2, until land, left+run 0.5, hold crouch, stop 0.4'.")
      if (first === 'until') { o.until = second; o.seconds = 3 } else if (two) o[first].push(ALSO[second] ?? second); else if (first === 'turn' || first === 'face') { o[first === 'turn' ? 'way' : 'ahead'] = time * Math.PI / 180; o.seconds = 0; return o } else if (first in PUSH) { o.push = PUSH[first]; o.sprint = first === 'sprint' } else if (first in WAY) o.way = WAY[first]; else if (first !== 'wait') o.press.push(ALSO[first] ?? first)
    } o.seconds ??= time === undefined ? 0.1 : +time; return o
  })
}
const JOINTS = ['pelvis', 'spine_03', 'head', 'hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'], TOYS = { pelvis: 'hips', spine_03: 'chest', hand_l: 'wrist_l', hand_r: 'wrist_r', thigh_l: 'upperleg_l', thigh_r: 'upperleg_r', calf_l: 'lowerleg_l', calf_r: 'lowerleg_r', ball_l: 'toes_l', ball_r: 'toes_r' }
/** Plays keys on hero (g.state.hero) and writes down every picture: joints, what is held, what he does, and for those that take(frame) asks for the whole body. */
export async function film(s, text, { fps = 60, slow = 1, take = () => false, near, by, things = false, phase = 0 /* so far into a step of the rules, 0..1, the first picture falls */ } = {}) {
  const { g, api } = s, h = g.state.hero, i = g.player.input, STEP = 1 / 60, frames = [], held = new Set(), bones = JOINTS.map((n) => h.anim.bones[h.rig.index.get(n) ?? h.rig.index.get(TOYS[n]) ?? 0]), events = [], say = g._emit; g._emit = function (what, e, a) { if (e === h) events.push([g.time, what]); return say.call(this, what, e, a) }
  let push = 0, ahead = 0, way = 0, sprint = false, late = phase / 60, first = true; const hand = by && await thumbs(s, by), says = (o) => hand ? hand.press(o) : i.set(o)
  const shoot = () => {
    s.frame(1 / fps, late / STEP); h._ob.updateWorldMatrix(true, true); const q = h.cues.now, L = h._look.seen, at = h._ob.position.toArray(), f = { t: g.time + late - (first ? 0 : STEP), at, yaw: Math.atan2(2 * (h._ob.quaternion.x * h._ob.quaternion.z + h._ob.quaternion.w * h._ob.quaternion.y), 1 - 2 * (h._ob.quaternion.x ** 2 + h._ob.quaternion.y ** 2)), v: Math.hypot(h.vel.x, h.vel.z), on: q.on, move: h.motion.name, beat: h.motion.beat, job: q.job ? `${q.job.name}${q.job.beat ? `:${q.job.beat}` : ''}` : '', plays: h.anim.actions.filter((a) => !a.ending).map((a) => a.clip.name.replace(/.*\//, '')).join(' '), joints: bones.map((b) => { const m = b.matrixWorld.elements; return [m[12], m[13], m[14]] }), held: L ? { ...L.held } : {}, slip: L?.slip ?? 0, under: L?.under ?? 0, /* How high the place is where he is drawn, and what he is on there: a fall goes on in the picture until he is down. */ high: h.pivot.matrixWorld.elements[13], shows: h._look.at?.on ?? q.on }; first = false
    if (take(f, frames.length)) { f.body = bodyOf(h); if (things) f.body.push(...othersOf(g, h), ...thingsOf(g, h)); f.near = near?.(f) } frames.push(f)
  }; shoot()
  for (const p of parse(text)) {
    if (p.push !== undefined) { push = p.push; sprint = p.sprint } if (p.way !== undefined) way = p.way; if (p.ahead !== undefined) ahead = p.ahead; for (const k of p.hold) held.add(k); for (const k of p.drop) held.delete(k)
    let left = Math.round(p.seconds * 60), begins = true; const done = () => p.until && (p.until === 'land' ? h.grounded : h.doing === p.until || h.motion.name === p.until)
    while (left > 0 && !(p.until && !begins && done())) {
      late += slow / fps; while (late >= STEP - 1e-9 && left > 0) { says({ dir: { x: Math.sin(ahead + way) * push, z: Math.cos(ahead + way) * push }, hold: [...held, ...p.press, ...(sprint ? ['sprint'] : [])], press: begins ? p.press : [] }); begins = false; late -= STEP; left--; await api.tick(1); if (p.until && done()) left = 0 }
      late = Math.max(0, late); shoot()
    }
  } g._emit = say; return { frames, events, fps: fps / slow }
}
/** What an animator would find fault with, in words. */
export function numbers({ frames, fps }) {
  const J = Object.fromEntries(JOINTS.map((n, i) => [n, i])), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), fast = [], jerk = [], knee = [], bob = []
  for (let k = 0; k < frames.length; k++) {
    const C = frames[k].joints, hips = C[J.pelvis], bent = (a, b, c) => { const u = C[J[a]].map((x, i) => x - C[J[b]][i]), v = C[J[c]].map((x, i) => x - C[J[b]][i]); return Math.acos(Math.min(1, Math.max(-1, u.reduce((s, x, i) => s + x * v[i], 0) / Math.hypot(...u) / Math.hypot(...v)))) * 57.3 }; knee.push([bent('thigh_l', 'calf_l', 'foot_l'), 'left', frames[k].t], [bent('thigh_r', 'calf_r', 'foot_r'), 'right', frames[k].t]); if (frames[k].on === 'ground') bob.push(hips[1] - frames[k].at[1])
    const B = frames[k - 1]?.joints, A = frames[k - 2]?.joints; if (B) for (const n of ['hand_l', 'hand_r', 'foot_l', 'foot_r']) fast.push([d(C[J[n]].map((x, i) => x - hips[i]), B[J[n]].map((x, i) => x - B[J.pelvis][i])) * fps, n, frames[k].t]); if (A) JOINTS.forEach((n, j) => jerk.push([Math.hypot(...[0, 1, 2].map((i) => A[j][i] - 2 * B[j][i] + C[j][i])) * fps * fps, n, frames[k].t]))
  }
  const top = (l, f = 0) => { const s = l.sort((a, b) => b[0] - a[0]); return `${s[Math.floor(s.length * 0.05)]?.[0].toFixed(f)} (95 in 100), most ${s.slice(0, 3).map(([v, n, t]) => `${v.toFixed(f)} ${n} at ${t.toFixed(2)}`).join(', ')}` }, most = (k) => frames.reduce((a, f) => f[k] > a[0] ? [f[k], f.t] : a, [0, 0])
  return [`hands and feet against the hips, m/s: ${top(fast, 1)}`, `joints, m/s2: ${top(jerk)}`, `a foot that is held slips ${(most('slip')[0] * 100).toFixed(1)} cm at ${most('slip')[1].toFixed(2)}, soles ${(most('under')[0] * 100).toFixed(1)} cm under the ground at ${most('under')[1].toFixed(2)}, hips go ${bob.length ? ((Math.max(...bob) - Math.min(...bob)) * 100).toFixed(1) : 0} cm up and down, knees ${top(knee)} degrees`]
}

// ---- sheets ----
const WIDTH = 1640, BASE = ['idle_calm', 'walk_cautious', 'walk_relaxed', 'walk', 'walk_happy', 'rifle_run', 'run_woman', 'run', 'sprint', 'crouch', 'crouch_walk', 'jump', 'fall', 'freefall', 'land', 'roll']
const ground = "g.plane({ size: [400, 0, 400], mat: 'olive' }); "
/** The Playground, and in it the hero where a station begins; and what is played there: the show of the station, or other keys. */
export async function yard(id, text, tool) {
  const dir = path.join(ROOT, 'examples/playground'), files = Object.fromEntries(fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.ts') && f !== 'main.ts' && !/^(tests|dist)\b/.test(f)).map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]))
  const s = await bare(`${GEAR}\n${fs.readFileSync(path.join(dir, 'main.ts'), 'utf8')}`, { files, tool: { quality: 'high', ...tool } }), { g } = s, Y = g.state.yard, at = Y.stations.find((x) => x.id === id); if (!at) throw new UsageError(`There is no station "${id}".`, `Stations: ${Y.stations.map((x) => x.id).join(', ')}.`)
  Y.begin(Y.start(id)); await s.run(0.4); g.state.hero = g.player.entity; return { s, text: `face ${((at.face ?? 0) * 180 / Math.PI).toFixed(2)}, ${text ?? at.show}` }
}
/** The keys as a strip. */
async function strip(who, text, o) {
  const place = o.yard && await yard(o.yard, text, o.motion && { motion: o.motion }); if (place) ({ text } = place); const start = place ? place.s.g.time : 0
  const views = (o.view ?? 'side,front').split(','), px = +(o.size ?? 74), every = +(o.every ?? 3) / 60, slow = +(o.slow ?? 1), fps = +(o.fps ?? 60), from = +(o.from ?? 0), to = +(o.to ?? Infinity), names = [...BASE, ...(o.clips ?? '').split(/[\s,]+/).filter(Boolean)]
  const tool = { ...(o.motion && { motion: o.motion }), quality: 'high' }, s = place?.s ?? await bare(`${ground}const hero: any = g.state.hero = g.character('${who}', { pos: [0, 0], control: true, camera: { mode: 'third', yaw: 0 }, ${o.hero ?? ''} })\n${o.code ?? ''}`, { before: GEAR, config: `controls: ${JSON.stringify(BUTTONS)}, assets: ${JSON.stringify(names)}`, tool }), h = s.g.state.hero; if (o.cape === undefined && h.can && /^adventurer_f$/.test(who)) h.wear('cape', false)
  // What he is on, cut through where he is, and the lines of what stands near him. The physics draws the axes of each body too, three lines of half a metre from its middle: those are left out.
  const P = s.g.physics, cw = +(o.wide ?? Math.max(70, px * 1.24)), axes = (v, i) => [0, 6, 12].every((k) => [0, 1, 2].every((j) => v[i + k + j] === v[i + j]) && Math.abs(Math.hypot(v[i + k + 3] - v[i], v[i + k + 4] - v[i + 1], v[i + k + 5] - v[i + 2]) - 0.5) < 1e-3)
  const near = ({ at, yaw }) => {
    const own = new Set(h.body?.colliders.map((c) => c.handle)), { vertices: v } = P.world.debugRender(undefined, (c) => !own.has(c.handle)), lines = gearLines(s.g, at), cuts = {}
    for (let i = 0; i < v.length; i += 6) { if (axes(v, i)) { i += 12; continue } const a = [v[i] - at[0], v[i + 1] - at[1], v[i + 2] - at[2]], b = [v[i + 3] - at[0], v[i + 4] - at[1], v[i + 5] - at[2]]; if (Math.min(Math.hypot(a[0], a[2]), Math.hypot(b[0], b[2])) < 6 || Math.hypot(...a.map((x, k) => x - b[k])) > 6) lines.push([a, b]) }
    for (const view of views) { const [x, z] = turned(VIEWS[view][0], o.turn !== undefined ? yaw : 0), cut = cuts[view] = []; if (view !== 'top') for (let d = -cw / 2 / px; d <= cw / 2 / px; d += 0.02) { const g = P.ground(at[0] + x * d, at[2] + z * d, at[1] + 2.6 * h.height / 1.8, h); cut.push([d, g ? g.y - at[1] : -Infinity]) } }
    const W = s.g.water, wet = W?.depth?.(at[0], at[2]) > 0 ? W.height(at[0], at[2]) - at[1] : undefined; return { lines, cuts, wet }
  }
  let next = from; const f = await film(s, text, { fps, slow, near, by: o.by, things: o.empty === undefined, take: (x) => { const t = x.t - start; if (t < next - 1e-6 || t > to + 1e-6) return false; next = Math.max(next + every, t + every * 0.5); return true } }); for (const x of f.frames) x.t -= start; for (const e of f.events) e[0] -= start; const all = f.frames.filter((x) => x.t >= from - 1e-6 && x.t <= to + 1e-6), pick = all.filter((x) => x.body)
  const per = Math.max(1, Math.floor((WIDTH - 20) / cw)), rows = Math.ceil(pick.length / per), LANES = ['footL', 'footR', 'handL', 'handR'], lines = numbers(f), tall = []
  // As high as he is drawn, not as his joints are: the head of a toy is half of him.
  for (let r = 0; r < rows; r++) { const l = pick.slice(r * per, r * per + per), floor = Math.min(...l.map((x) => x.at[1])); let low = floor, top = floor; for (const x of l) for (const { P } of x.body) for (let i = 1; i < P.length; i += 3) { low = Math.min(low, x.at[1] + P[i]); top = Math.max(top, x.at[1] + P[i]) } tall.push({ l, floor, high: (top - floor) * px + 16, deep: (floor - low) * px + 6 }) }
  const TIME = 46, sheet = new Sheet(per * cw + 20, 34 + lines.length * 12 + tall.reduce((n, t) => n + (t.high + t.deep) * views.length + TIME + 14, 0)); sheet.text(8, 16, `${who}   ${text}`, 12, '#222', 'start'); lines.forEach((l, i) => sheet.text(8, 32 + i * 12, l, 9.5, '#555', 'start')); let y = 30 + lines.length * 12
  for (const { l, floor, high, deep } of tall) {
    for (const view of views) {
      const y0 = (y += high); l.forEach((x, k) => {
        const X = 10 + cw * (k + 0.5), yaw = o.turn !== undefined ? x.yaw : 0, r = figure(sheet, x.body, view, X, view === 'top' ? y0 - high / 2 : y0, px, yaw, view === 'top' ? 0 : x.at[1] - floor, cw / 2 - 1); if (view === 'top') return
        const eye = VIEWS[view][1], c = Math.cos(yaw), n = Math.sin(yaw), away = (p) => p[0] * (eye[0] * c + eye[1] * n) + p[2] * (eye[1] * c - eye[0] * n)
        const cut = x.near.cuts[view].map(([d, v]) => [X + d * px, Math.min(y0 + deep, Math.max(y0 - high, y0 - (v + x.at[1] - floor) * px))]), bends = cut.filter((p, i) => !i || i === cut.length - 1 || Math.abs(cut[i + 1][1] - 2 * p[1] + cut[i - 1][1]) > 0.01)
        bends.forEach((p, i) => { if (i) sheet.line(...bends[i - 1], ...p, '#8f8874', 1, true) }); if (x.near.wet !== undefined) { const h = y0 - (x.near.wet + x.at[1] - floor) * px; if (h > y0 - high && h < y0 + deep) sheet.line(X - cw / 2, h, X + cw / 2, h, '#3f9fd8', 1.4) }
        for (const [a, b, ink = '#b9b4a6'] of x.near.lines) {
          // Of what is before or behind him only what is near.
          const d0 = away(a), d1 = away(b); if (Math.min(Math.abs(d0), Math.abs(d1)) > 1.6 && d0 * d1 > 0) continue
          const A = (a[0] * r[0] + a[2] * r[1]) * px, B = (b[0] * r[0] + b[2] * r[1]) * px, ya = y0 - (a[1] + x.at[1] - floor) * px, yb = y0 - (b[1] + x.at[1] - floor) * px, m = cw / 2; let t0 = 0, t1 = 1, D = B - A; if (Math.abs(D) < 1e-6) { if (Math.abs(A) > m) continue } else { const p = (-m - A) / D, q = (m - A) / D; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 >= t1) continue }
          const at = (t) => [X + A + D * t, ya + (yb - ya) * t], [p, q] = [at(t0), at(t1)]; if (Math.max(p[1], q[1]) < y0 - high || Math.min(p[1], q[1]) > y0 + deep || Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 0.5) continue; sheet.line(p[0], Math.min(y0 + deep, Math.max(y0 - high, p[1])), q[0], Math.min(y0 + deep, Math.max(y0 - high, q[1])), ink, ink[1] === 'c' ? 1.6 : 0.8, true)
        }
        if (view === 'side') { const m = Math.sin(yaw) * x.at[0] + Math.cos(yaw) * x.at[2]; for (let q = Math.ceil(m - cw / px / 2); q < m + cw / px / 2; q++) sheet.line(X + (q - m) * px, y0, X + (q - m) * px, y0 + 4, '#666') }
      }); sheet.line(0, y0, per * cw + 20, y0, '#aaa', 1, true); y += deep
    }
    // The time under the figures: when which limb is on its place, and what he does.
    const t0 = l[0].t, x = (t) => 10 + cw * (0.5 + (t - t0) / (every || 1)), end = 10 + cw * per, own = all.filter((f) => f.t >= t0 - every / 2 && x(f.t) < end), dt = 1 / f.fps; l.forEach((q, k) => sheet.text(10 + cw * (k + 0.5), y + 9, q.t.toFixed(2)))
    LANES.forEach((n, k) => { let a = null; for (const q of [...own, null]) { const on = q?.held[n]; if (on) a ??= q.t; else if (a !== null) { const b = q ? q.t : own.at(-1).t + dt; sheet.rect(x(a), y + 13 + k * 4, x(b) - x(a), 3, INK[n]); a = null } } })
    let was = ''; for (const q of own) { const n = [q.move + (q.beat ? `:${q.beat}` : ''), q.job && `+ ${q.job}`, q.plays && `[${q.plays}]`].filter(Boolean).join(' '); if (n !== was) { sheet.text(x(q.t) + 2, y + 38, n, 8.5, '#333', 'start'); sheet.line(x(q.t), y + 29, x(q.t), y + 40, '#999') } was = n } for (const [t, what] of f.events) if (what !== 'step' && x(t) >= 0 && x(t) < end && t >= t0 - every / 2) sheet.text(x(t), y + 47, what, 7.5, '#a07020', 'start')
    y += TIME + 14
  }
  return { sheet, lines: [...lines, ...s.errors(true)] }
}
/** Recordings as they are, and rounds of steps. */
async function rounds(who, o) {
  const clips = (o.clip ?? o.stance)?.split(','), hand = !!o.stance, speeds = clips ? [] : (o.gaits && o.gaits !== true ? o.gaits : '0.44,0.95,1.4,2,2.9,4,5.5,7,8.25').split(',').map(Number), way = +(o.way ?? 0) * Math.PI / 180, n = +(o.count ?? 10), px = +(o.size ?? 78), views = (o.view ?? 'side,front').split(',')
  const s = await bare(`${ground}g.state.hero = g.character('${who}', { pos: [0, 0] })`, { imports: '', before: `import { Legs } from 'geco/char/motion/gaits'\nimport { stepsAt } from 'geco/char/motion/drive'\nimport { Posture, STANCES, strike } from 'geco/char/motion/stances'\nimport { Note } from 'geco/char/motion/cue'\n;(globalThis as any).__strip = { Legs, stepsAt, Posture, STANCES, strike, Note }`, config: `assets: ${JSON.stringify([...BASE, ...(hand ? [] : clips ?? [])])}`, tool: { quality: 'high' } }), h = s.g.state.hero, L = h._look, { body, pose } = L, cw = Math.max(150, px * 1.9), high = 2.05 * px, list = clips ?? speeds, sheet = new Sheet(n * cw + 110, list.length * (high * views.length + 16) + 10), lines = []; if (/^adventurer_f$/.test(who)) h.wear('cape', false)
  const legs = clips ? null : new globalThis.__strip.Legs(body, (m) => L.clips.get(m)), lay = (v, x) => { legs.lay(pose, v, v, globalThis.__strip.stepsAt(v, h.height), x, way); pose.stand() }
  list.forEach((it, r) => {
    const y = r * (high * views.length + 16) + high - 6, notes = [clips ? it : `${it} m/s`]; let stand = 0; const { STANCES, strike, Posture, Note } = globalThis.__strip, T = hand ? STANCES[it] : clips && L.clips.get(it), show = hand ? (x) => { const q = new Note([]); q.body.beat = o.beat ?? ''; q.body.t = x; q.vel.y = 8 - 16 * x; q.vel.z = +(o.speed ?? 0); const p = new Posture().begin(o.mirror !== undefined); T(p, pose.size, q, x); strike(pose, p, true) } : T ? (x) => L.record(T, x) : (x) => lay(it, x), ball = []; if (clips && !T) throw new UsageError(hand ? `There is no stance "${it}".` : `${who} has no clip "${it}".`, hand ? `Those there are: ${Object.keys(STANCES).join(', ')}.` : './geco find --kind clip shows them.')
    if (T) notes.push(hand ? '' : `${T.dur.toFixed(2)} s`); else {
      const P = pose.P, F = 240, N = globalThis.__strip.stepsAt(it, h.height), long = it * 2 / N, hips = [], knees = []; lay(it, 0); for (let f = 0; f < F; f++) { lay(it, f / F); ball.push([P[51], P[52] - body.toe, P[53]]); hips.push(P[1]); const u = [0, 1, 2].map((j) => P[42 + j] - P[45 + j]), v = [0, 1, 2].map((j) => P[48 + j] - P[45 + j]); knees.push(Math.acos(Math.max(-1, u.reduce((a, x, j) => a + x * v[j], 0) / Math.hypot(...u) / Math.hypot(...v))) * 57.3) }
      stand = legs.go.stand; const down = ball.slice(0, Math.round(stand * F)), X = down.map((b, f) => b[0] + Math.sin(way) * long * f / F), Z = down.map((b, f) => b[2] + Math.cos(way) * long * f / F), span = (l) => Math.max(...l) - Math.min(...l); notes.push(`${N.toFixed(2)} steps a second`, `${(long / 2).toFixed(2)} m a step`, `down ${(stand * 100).toFixed(0)} in 100`, `drift ${(Math.hypot(span(X), span(Z)) * 100).toFixed(1)} cm`, `hips ${(span(hips) * 100).toFixed(0)} cm`, `knee ${Math.max(...knees).toFixed(0)}`); lines.push(notes.join(', '))
    }
    notes.forEach((t, k) => sheet.text(4, y - high + 30 + k * 14, t, k ? 9.5 : 13, k ? '#666' : '#222', 'start'))
    for (let k = 0; k < n; k++) { const at = k / n, X = 110 + cw * (k + 0.5); show(at); body.write(pose); const b = bodyOf(h); views.forEach((v, j) => figure(sheet, b, v, X, y + j * high, px)); sheet.text(X, y + 12, at.toFixed(2)); if (!T) for (const [q, ink] of [[at, INK.footL], [(at + 0.5) % 1, INK.footR]]) if (q < stand) { const b = ball[Math.floor(q * 240)]; sheet.rect(X + b[2] * px - 7, y + 1, 14, 3, ink) } }
    views.forEach((_, j) => sheet.line(100, y + j * high, n * cw + 110, y + j * high, '#aaa', 1, true))
  }); return { sheet, lines: [...lines, ...s.errors(true)] }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const plain = [], o = {}, args = process.argv.slice(2); for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) o[args[i].slice(2)] = args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[++i] : true; else plain.push(args[i])
  try {
    const [who = 'adventurer_f', text] = o.yard ? ['adventurer_f', ...plain] : plain; if (!text && !o.clip && !o.stance && !o.gaits && !o.yard) throw new UsageError('Say what he should do.', 'node tools/strip.mjs adventurer_f "wait 0.2, run 0.8, jump 0.3, until land, stop 0.6", or --gaits, or --clip roll,jump')
    const { sheet, lines } = await (text || o.yard ? strip(who, text, o) : rounds(who, o)), file = path.resolve(o.out ?? path.join(ROOT, '.cache', 'strip.png')); await sheet.save(file); console.log(lines.join('\n')); console.log(`${file}  ${sheet.w} x ${sheet.h}`)
  } catch (e) { console.error(e instanceof UsageError ? e.message : e); process.exitCode = 1 }
}

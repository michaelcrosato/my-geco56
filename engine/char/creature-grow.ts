// Turns a description of a creature into a skeleton, blobs, colour regions and hard pieces.
// Lengths are in "heads-up" units: the top of the head is at about 1. It faces +Z; its left side is +X.
import { noise3 } from '../core/math'
import { add, cross, Field, flip, flipBlob, flipPiece, lathe, march, norm, orb, sheet, slab, slope, tube, turn, type Blob, type Piece, type Shape, type V3 } from './creature-mesh'
import { EYE, GLOSS, GLOWS, HARD, HORN, MATTE, METAL, SCREEN, SLOT, WING } from './creature-slots'

/** Every choice made, no blanks left. See CreatureLookOptions for what they mean. */
export interface Look {
  body: string; plan: string; legs: number; feet: string; arms: string; head: string; neck: number; snout: string; nose: string; ears: string; horns: string; antennae: string; tail: string; wings: string
  fins: string; spikes: string; tuft: string; eyes: string; eyeCount: number; eyeGap: number; eyeUp: number; eyeTilt: number; bulge: number; lids: number; mouth: string; teeth: string; cheeks: number; belly: string; pattern: string; hat: string; extra: string[]; material: string
  sizes: Record<string, number>; seed: number
}
export interface Leg { up: number; low: number; foot: number; side: number; row: number; hip: V3; knee: V3; ankle: V3; phase: number; bend: number; splay: boolean }
export interface Arm { up: number; low: number; side: number; at: V3; mid: V3; end: V3; kind: string }
export interface Chain { bones: number[]; side: number; tip: V3; soft: number; heavy: number; what: string; /** How far each bone is let down at rest, in radians, so that drooping parts are grown apart from the body. */ hang?: number[]; /** The same for curling up. */ curl?: number[] }
/** The skeleton. Every bone rests unturned at its place, so turns are about the creature's own axes. */
export interface Rig {
  name: string[]; parent: number[]; at: V3[]; hips: number; chest: number; neck: number; head: number; jaw: number; belly: number
  legs: Leg[]; arms: Arm[]; chains: Chain[]; wings: { bones: number[]; side: number; kind: string }[]; brows: number[]
  /** Top of the head. */ top: number; /** Half width and half depth of the body. */ wide: number; deep: number; /** Height of the eyes. */ eye: number
  /** Where things are worn or held: bone and point. */ sockets: Record<string, { bone: number; at: V3; turn?: V3 }>
  /** Numbers the face needs. */ face: { mouth: [number, number, number, number]; cheek: [number, number, number, number]; mid: V3; /** Colour of the skin round the eyes. */ under: 'main' | 'belly' | 'second'; /** Where the eyes are, for the brows: across, up, size. */ eyes: [number, number, number] }
}
export interface Plant { rig: Rig; shape: Shape; /** Kept once it was asked for. */ span?: Span }
/** Room a body takes as it is drawn, with legs, wings and tail: half its width, and how far it reaches ahead and behind. */
export interface Span { half: number; ahead: number; behind: number }
/** @internal The same at every quality: it reads the description, not the net of triangles. Arms are grown stretched out, and hang down in everything it does: they count as thick as they are. Legs that splay and wings are mostly air: they count for three quarters. */
export function spanOf(p: Plant): Span {
  if (p.span) return p.span; const { rig, shape } = p, s: Span = p.span = { half: 0, ahead: 0, behind: 0 }, arms = new Set(rig.arms.map((a) => a.up)), airy = new Set([...rig.legs.filter((l) => l.splay).map((l) => l.up), ...rig.wings.map((w) => w.bones[0])]), from = (b: number, of: Set<number>) => { for (; b >= 0; b = rig.parent[b]) if (of.has(b)) return b; return -1 }
  const note = (bone: number, x: number, z: number, rx: number, rz = rx) => { const arm = from(bone, arms), k = from(bone, airy) < 0 ? 1 : 0.75; s.half = Math.max(s.half, arm < 0 ? (Math.abs(x) + rx) * k : Math.abs(rig.at[arm][0]) + rx * 1.5); s.ahead = Math.max(s.ahead, (z + rz) * k); s.behind = Math.max(s.behind, (rz - z) * k) }
  for (const b of shape.blobs) { if (b.carve) continue; const [x, y, z] = b.r; if (b.form === 'limb') { note(b.bone, b.at[0], b.at[2], x); note(b.bone, b.to![0], b.to![2], y ?? x) } else if (b.form === 'ring') note(b.bone, b.at[0], b.at[2], x + y); else if (b.rot) note(b.bone, b.at[0], b.at[2], Math.max(x, y, z)); else note(b.bone, b.at[0], b.at[2], x, z) }
  for (const q of shape.pieces(2)) for (let i = 0; i < q.pos.length; i += 3) note(q.bone, q.pos[i], q.pos[i + 2], 0); return s
}

class Maker {
  name: string[] = []; parent: number[] = []; at: V3[] = []; mirror: number[] = []; blobs: Blob[] = []; paint: Blob[][] = [[], [], [], []]; parts: ((level: number) => Piece[])[] = []
  bone(name: string, parent: number, at: V3) { this.name.push(name); this.parent.push(parent); this.at.push(at); this.mirror.push(this.mirror.length); return this.name.length - 1 }
  /** Two bones, left and right. */
  pair(name: string, parent: number, at: V3): [number, number] { const l = this.bone(name + 'L', parent, at), r = this.bone(name + 'R', this.mirror[parent], flip(at)); this.mirror[l] = r; this.mirror[r] = l; return [l, r] }
  ball(bone: number, at: V3, r: V3, o: Partial<Blob> = {}) { this.blobs.push({ form: 'ball', at, r, bone, ...o }) }
  limb(bone: number, at: V3, to: V3, r: [number, number], o: Partial<Blob> = {}) { this.blobs.push({ form: 'limb', at, to, r, bone, ...o }) }
  box(bone: number, at: V3, r: V3, o: Partial<Blob> = {}) { this.blobs.push({ form: 'box', at, r, bone, ...o }) }
  /** Everything fn adds is added on the other side too. */
  both(fn: () => void) { const n = this.blobs.length, p = this.paint.map((x) => x.length); fn(); for (const b of this.blobs.slice(n)) this.blobs.push(flipBlob(b, this.mirror)); this.paint.forEach((l, i) => { for (const b of l.slice(p[i])) l.push(flipBlob(b, this.mirror)) }) }
  tone(layer: number, form: Blob['form'], at: V3, r: number[], o: Partial<Blob> = {}) { this.paint[layer].push({ form, at, r, bone: 0, k: 0.02, ...o }) }
  piece(fn: (level: number) => Piece[]) { this.parts.push(fn) }
  /** A piece and its mirror image. */
  twin(fn: (level: number) => Piece[]) { this.parts.push((l) => { const p = fn(l); return [...p, ...p.map((x) => flipPiece(x, this.mirror))] }) }
}
/** How far a jaw is open in the shape it is grown in, in radians. */
export const GAPE = 0.46
export const BELLY = 0, SECOND = 1, ACCENT = 2, PATTERN = 3
const hard = (slot: number, flavour = MATTE): V3 => [HARD, slot, flavour]
const seg = (level: number, n: number) => Math.max(5, Math.round(n * [1, 0.62, 0.42][level]))

export function grow(s: Look): Plant {
  const m = new Maker(), S = (k: string) => s.sizes[k] ?? 1, W = S('width'), rig: Rig = { name: m.name, parent: m.parent, at: m.at, hips: 0, chest: 0, neck: 0, head: 0, jaw: -1, belly: -1, legs: [], arms: [], chains: [], wings: [], brows: [], top: 1, wide: 0.2, deep: 0.2, eye: 0.7, sockets: {}, face: { mouth: [0, 0, 0.05, 0], cheek: [0, 0, 0, 0], mid: [0, 0, 0], under: 'main', eyes: [0, 0, 0] } }
  const root = m.bone('root', -1, [0, 0, 0]), four = s.plan === 'quadruped', fish = s.plan === 'swim' && s.body === 'long', squid = s.extra.includes('tentacles'), bug = s.plan === 'crawl' && !squid, noHead = s.head === 'none', robot = s.material === 'metal' && s.body === 'cube', hem = s.extra.includes('hem')
  const legL = (s.legs ? (four ? 0.27 : bug ? 0.1 : 0.1) : squid ? 0.2 : s.plan === 'hop' ? 0 : 0.02) * S('legs')

  // ---- body ----
  let bw = 0.215 * W, bh = 0.2 * S('body'), bd = 0.195 * W, by = 0
  const shape = s.body
  if (four) { bw = 0.17 * W; bh = 0.165 * W; bd = 0.27 * S('body'); by = legL + bh * 0.86 }
  else if (bug) { bw = 0.3 * W; bh = 0.17; bd = 0.23 * W; by = legL + bh * 0.8 }
  else if (fish) { bw = 0.2 * W; bh = 0.27; bd = 0.36 * S('body'); by = 0.42 }
  else {
    if (shape === 'tall') { bw *= 0.86; bh *= 1.5; bd *= 0.86 } else if (shape === 'pear') { bw *= 1.06; bh *= 1.1; bd *= 1.05 } else if (shape === 'drop') { bw *= 1.0; bh *= 1.0 } else if (shape === 'cube') { bw *= 0.95; bh *= 0.95; bd *= 0.88 } else if (shape === 'long') { bw *= 0.8; bh *= 1.7; bd *= 0.8 }
    if (noHead) { const k = shape === 'round' ? 1.75 : shape === 'drop' ? 1.9 : shape === 'cube' ? 1.8 : shape === 'pear' ? 1.8 : shape === 'berry' ? 1.75 : 1.45; bw *= k; bh *= shape === 'round' ? 1.95 : shape === 'cube' ? 2.05 : shape === 'drop' ? 1.7 : shape === 'berry' ? 1.95 : 1.75; bd *= k * 0.98 }
    by = legL + bh * (s.legs ? 0.93 : s.extra.includes('stack') ? 1.45 : 1)
  }
  const hips = rig.hips = m.bone('hips', root, four ? [0, by, -bd * 0.45] : fish ? [0, by, -bd * 0.2] : [0, by - bh * 0.25, 0]), chest = rig.chest = m.bone('chest', hips, four ? [0, by, 0.02] : fish ? [0, by, 0.05] : [0, by + bh * 0.15, 0])
  const spine: Partial<Blob> = four || fish ? { bone2: chest, from: [0, by, -bd * 0.45], till: [0, by, bd * 0.4] } : { bone2: chest, from: [0, by - bh * 0.45, 0], till: [0, by + bh * 0.5, 0] }
  const ribs = s.extra.includes('ribs') ? { ribs: [s.extra.includes('cactus') ? 9 : 10, s.extra.includes('cactus') ? 0.016 : 0.032] as [number, number] } : {}
  if (four) {
    m.ball(hips, [0, by, -0.01], [bw, bh, bd], { ...spine, k: 0.08 }); m.ball(hips, [0, by + 0.005, -bd * 0.56], [bw * 0.96, bh * 0.95, bd * 0.5], { k: 0.1 }); m.ball(chest, [0, by + 0.012, bd * 0.52], [bw * 0.92, bh * 0.98, bd * 0.48], { k: 0.1 })
    rig.belly = m.bone('belly', hips, [0, by - bh * 0.3, 0]); m.ball(rig.belly, [0, by - bh * 0.32, 0], [bw * 0.86, bh * 0.8, bd * 0.62], { k: 0.1 })
  } else if (bug) m.ball(hips, [0, by, 0], [bw, bh, bd], { ...spine, k: 0.05 })
  else if (fish) { m.ball(hips, [0, by, 0.02], [bw, bh, bd * 0.86], { ...spine, k: 0.08 }); m.limb(hips, [0, by, -bd * 0.3], [0, by + 0.01, -bd * 1.05], [bh * 0.62, 0.055], { flat: 0.6, k: 0.12 }) }
  else if (shape === 'cube') m.box(hips, [0, by, 0], [bw, bh, bd], { ...spine, round: robot ? 0.05 : 0.09, k: 0.05 })
  else if (shape === 'drop') {
    m.ball(hips, [0, bh * 0.74, 0], [bw * 1.06, bh * 0.84, bd * 1.06], { ...spine, k: 0.1, cut: [-bh * 0.7, 0.09] }); m.ball(chest, [0, bh * 1.2, 0], [bw * 0.62, bh * 0.5, bd * 0.62], { k: 0.2 }); if (s.tuft === 'drip') m.limb(chest, [0, bh * 1.52, 0], [0, bh * 2.0, -0.02], [0.085, 0.018], { k: 0.13 })
  } else if (hem) m.ball(chest, [0, by + bh * 0.42, 0], [bw * 0.86, bh * 0.58, bd * 0.86], { k: 0.05 })
  else if (shape === 'berry') { m.ball(chest, [0, by + bh * 0.24, 0], [bw * 1.02, bh * 0.7, bd * 1.02], { ...spine, bone: hips, k: 0.08 }); m.ball(hips, [0, by - bh * 0.45, 0], [bw * 0.62, bh * 0.52, bd * 0.62], { k: 0.2 }) }
  else if (shape === 'pear') { m.ball(hips, [0, by - bh * 0.16, 0], [bw, bh * 0.84, bd], { ...spine, k: 0.08, ...ribs }); m.ball(chest, [0, by + bh * 0.45, -0.005], [bw * 0.72, bh * 0.6, bd * 0.72], { k: 0.14 }) }
  else if (shape === 'tall' || shape === 'long') { m.ball(hips, [0, by - bh * 0.2, 0], [bw, bh * 0.8, bd], { ...spine, k: 0.08, ...ribs }); m.ball(chest, [0, by + bh * 0.3, 0], [bw * 0.94, bh * 0.7, bd * 0.94], { k: 0.12, ...ribs }) }
  else m.ball(hips, [0, by, 0], [bw, bh, bd], { ...spine, k: 0.06, ...ribs })
  if (!four && !fish && !bug && !hem && shape !== 'drop' && shape !== 'cube' && shape !== 'berry' && !ribs.ribs) { rig.belly = m.bone('belly', hips, [0, by - bh * 0.15, 0]); m.ball(rig.belly, [0, by - bh * 0.22, bd * 0.2], [bw * 0.86, bh * 0.72, bd * 0.86], { k: 0.08 }) }
  if (hem) m.limb(hips, [0, 0.03, 0], [0, by + bh * 0.42, 0], [bw * 1.06, bw * 0.84], { ...spine, k: 0.03, cut: [0.035, 0.03, 8, 0.03] })
  if (s.extra.includes('stack')) { m.ball(hips, [0, bh * 0.82, 0], [bw * 1.3, bh * 0.9, bd * 1.3], { k: 0.03, cut: [-bh * 0.82, 0.02] }) }
  const bodyTop = four ? by + bh : by + bh * (shape === 'pear' ? 1.04 : shape === 'drop' ? 0.72 : shape === 'berry' ? 0.94 : 1)

  // ---- head ----
  const hs = S('head') * (four ? 0.8 : 1); let hw = 0.265 * hs, hh = 0.225 * hs, hd = 0.235 * hs
  if (s.head === 'wide') { hw *= 1.14; hh *= 0.92 } else if (s.head === 'tall') { hw *= 0.88; hh *= 1.14; hd *= 0.96 } else if (s.head === 'cube') { hw *= 0.95; hh *= 0.92; hd *= 0.88 } else if (s.head === 'small') { hw *= 0.7; hh *= 0.75; hd *= 0.75 }
  const nl = s.neck * 0.3; let C: V3, head: number
  if (noHead) { head = rig.head = m.bone('head', chest, [0, fish ? by : by + bh * 0.1, 0]); C = [0, fish ? by + 0.02 : by + bh * (shape === 'drop' ? 0.02 : 0.16), 0]; hw = bw; hh = bh * 0.9; hd = bd }
  else {
    C = four ? [0, by + bh * 0.62 + hh * 0.62 + nl, bd * 0.86 + hd * 0.42 + nl * 0.35] : bug ? [0, by + bh * 0.4 + hh * 0.4, bd * 0.8] : [0, bodyTop + hh * 0.72 + nl, four ? 0 : 0.012]
    const nb: V3 = four ? [0, by + bh * 0.35, bd * 0.6] : [0, bodyTop - 0.04, 0], pivot: V3 = four ? [0, C[1] - hh * 0.45, C[2] - hd * 0.55] : [0, C[1] - hh * 0.72, -0.01]
    rig.neck = m.bone('neck', chest, nb); head = rig.head = m.bone('head', rig.neck, pivot)
    if (four || nl > 0.02) m.limb(rig.neck, nb, [0, C[1] - hh * 0.2, C[2] - hd * 0.3], [four ? bh * 0.62 : 0.085, four ? hh * 0.55 : 0.075], { k: 0.09, bone2: head, from: add(pivot, [0, -0.05, -0.03]), till: add(pivot, [0, 0.05, 0.03]) })
    const k = robot ? 0.012 : four ? 0.07 : 0.05
    if (s.head === 'cube') m.box(head, C, [hw, hh, hd], { round: robot ? 0.055 : 0.1, k })
    else { m.ball(head, C, [hw, hh, hd], { k }); if (s.head !== 'tall' && s.head !== 'small') m.both(() => m.ball(head, [C[0] + hw * 0.36, C[1] - hh * 0.3, C[2] + hd * 0.16], [hw * 0.62, hh * 0.62, hd * 0.72], { k: 0.09 })) }
  }
  const top = rig.top = noHead ? (s.extra.includes('cap') ? bodyTop + 0.1 : bodyTop) : C[1] + hh; rig.wide = noHead ? bw : Math.max(bw, hw * 0.88); rig.deep = bd; rig.face.mid = C
  let front = new Field(m.blobs); const face = (x: number, y: number): V3 => march(front, [x, y, 2], [0, 0, -1], 3) ?? [x, y, C[2] + hd]
  const side = (y: number, z = 0): number => march(front, [2, y, z], [-1, 0, 0], 3)?.[0] ?? bw

  // ---- snout, nose, mouth ----
  const fs = noHead ? 0.265 * Math.min(1.25, bw / 0.265) / 0.265 : hs, sn = S('snout') * fs, low = C[1] - hh * (noHead ? 0.18 : 0.34); let mouthAt: V3 = [0, low - 0.012 * fs, 0], noseAt: V3 = [0, low + 0.045 * fs, 0], mouthW = 0.05 * fs * S('mouth')
  const f0 = face(0, low)
  if (s.snout === 'muzzle' || s.snout === 'short') {
    const big = s.snout === 'short', r: V3 = big ? [0.115 * sn, 0.085 * sn, 0.105 * sn] : [0.098 * sn, 0.066 * sn, 0.056 * sn], c: V3 = [0, low, f0[2] - (big ? 0.012 : 0.02) * fs]
    m.ball(head, c, r, { k: 0.028 }); m.tone(BELLY, 'ball', add(c, [0, -0.004, 0.012]), [r[0] * 1.07, r[1] * 1.1, r[2] * 1.12]); if (big) m.tone(BELLY, 'ball', add(c, [0, -r[1] * 0.45, 0.004]), [r[0] * 0.94, r[1] * 0.86, r[2] * 0.95]); noseAt = [0, c[1] + r[1] * 0.6, 0]; mouthAt = [0, c[1] - r[1] * (big ? 0.02 : 0.05), 0]; mouthW = r[0] * 0.5 * S('mouth')
  } else if (s.snout === 'long') {
    const tip: V3 = [0, low - 0.012, f0[2] + 0.115 * sn], r1 = 0.05 * sn; m.limb(head, [0, low + 0.01, C[2] + hd * 0.35], tip, [0.125 * hs, r1], { k: 0.05 }); m.tone(BELLY, 'limb', [0, low - 0.055 * hs, C[2] + hd * 0.2], [0.13 * hs, r1 * 1.05], { to: add(tip, [0, -0.024, 0.01]) }); m.both(() => m.tone(BELLY, 'ball', [hw * 0.55, low - 0.03, C[2] + hd * 0.55], [hw * 0.42, hh * 0.36, hd * 0.5])); noseAt = [0, tip[1] + r1 * 0.72, 0]; mouthAt = [0, tip[1] - r1 * 0.15, 0]; mouthW = r1 * 0.95 * S('mouth')
  } else if (s.snout === 'pig') {
    const c: V3 = [0, low + 0.012, f0[2] + 0.006], r = 0.076 * sn; m.limb(head, add(c, [0, 0, -0.05]), add(c, [0, 0, 0.03 * sn]), [r, r * 0.93], { k: 0.025 }); m.tone(ACCENT, 'box', add(c, [0, 0, 0.04 * sn + r]), [r * 1.3, r * 1.3, r * 0.75], { round: 0.02 }); m.box(head, add(c, [0, 0, 0.04 * sn + r * 1.62]), [0.2, 0.2, r * 0.9], { carve: true, k: 0.02, round: 0.005 })
    mouthAt = [0, c[1] - r * 1.35, 0]; mouthW = 0.05 * fs * S('mouth'); noseAt = [0, c[1], 0]
  } else if (s.snout === 'trunk') {
    const p: V3[] = [[0, low + 0.02, f0[2] - 0.035], [0, low - 0.075, f0[2] + 0.075], [0, low - 0.2, f0[2] + 0.1], [0, low - 0.29, f0[2] + 0.165]], b: number[] = []; for (let i = 0; i < 3; i++) b.push(m.bone('trunk' + i, i ? b[i - 1] : head, p[i])); const r = [0.082, 0.062, 0.05, 0.043]
    for (let i = 0; i < 3; i++) m.limb(b[i], p[i], p[i + 1], [r[i] * sn, r[i + 1] * sn], { k: 0.03 }); m.limb(b[2], add(p[3], [0, 0.0, 0.03]), add(p[3], [0, 0.03, 0.09]), [0.022, 0.018], { carve: true, fine: true, k: 0.01 }); rig.chains.push({ bones: b, side: 0, tip: p[3], soft: 0.55, heavy: 0.3, what: 'trunk' }); mouthAt = [0, low - 0.1, 0]
  } else if (s.snout === 'jaws') {
    const L = 0.175 * sn, w = 0.1 * hs * S('mouth'), H: V3 = [0, low - 0.002, C[2] + hd * 0.34], jaw = rig.jaw = m.bone('jaw', head, H), J = (z: number, y = 0, x = 0): V3 => add(H, turn([x, y, z], [GAPE, 0, 0])), tip: V3 = [0, H[1] + 0.052 * hs, C[2] + hd * 0.55 + L], jl = tip[2] - H[2] + 0.02
    m.limb(head, [0, H[1] + 0.075 * hs, C[2] + hd * 0.3], tip, [0.125 * hs, 0.074 * hs], { k: 0.07 }); m.both(() => { m.limb(head, [w * 0.6, H[1] + 0.045 * hs, H[2]], [w * 0.5, H[1] + 0.045 * hs, tip[2] - 0.02], [0.06 * hs, 0.05 * hs], { k: 0.05 }); m.ball(head, add(tip, [0.036 * hs, 0.042 * hs, -0.002]), [0.032 * hs, 0.026 * hs, 0.034 * hs], { k: 0.035 }) })
    m.limb(jaw, J(-0.02, -0.055 * hs), J(jl, -0.042 * hs), [0.075 * hs, 0.052 * hs], { k: 0.04 }); m.both(() => m.limb(jaw, J(0.02, -0.05 * hs, w * 0.6), J(jl - 0.03, -0.04 * hs, w * 0.42), [0.058 * hs, 0.046 * hs], { k: 0.04 }))
    // The gape is a wedge that starts at the hinge, so turning the jaw closes it.
    const far = jl * 1.3, r = far * Math.tan(GAPE / 2), end = add(H, turn([0, 0, far], [GAPE / 2, 0, 0])); m.limb(head, add(H, [0, 0, -0.02]), end, [0.03, r / 0.42], { flat: 0.42, carve: true, k: 0.02 }); m.tone(ACCENT, 'limb', add(H, [0, 0, -0.02]), [0.034, r / 0.42 + 0.004], { to: end, flat: 0.46 })
    m.tone(BELLY, 'limb', J(-0.06, -0.115 * hs), [0.08 * hs, 0.05 * hs], { to: J(jl + 0.02, -0.09 * hs) }); mouthAt = [0, -9, 0]; noseAt = [0, -9, 0]
    if (s.teeth !== 'none') m.twin((l) => l > 1 ? [] : [0, 1, 2].flatMap((i) => { const z = jl * [0.5, 0.7, 0.88][i], x = w * [0.98, 0.86, 0.5][i], h = [0.03, 0.036, 0.044][i] * S('teeth') * hs, hi: V3 = [x, H[1] + 0.004, H[2] + z], lo = J(z - 0.02, -0.004, x * 0.88); return [tube(hard(SLOT.white, GLOSS), head, [add(hi, [0, 0.02, 0]), add(hi, [0, -h, 0.004])], [0.0155 * hs, 0.002], seg(l, 7)), tube(hard(SLOT.white, GLOSS), jaw, [add(lo, [0, -0.018, 0]), add(lo, [0, h * 0.7, 0.01])], [0.014 * hs, 0.002], seg(l, 7))] }))
    m.twin((l) => l > 1 ? [] : [orb(hard(SLOT.dark), head, add(tip, [0.038 * hs, 0.064 * hs, 0.016 * hs]), [0.0095, 0.006, 0.013], [0.6, 0.5, 0], 8)])
  } else if (s.snout === 'beak' || s.snout === 'bill' || s.snout === 'hook') {
    const y = low + (s.snout === 'hook' ? 0.05 : 0.02) * fs, z = face(0, y)[2] - 0.022 * fs, jaw = rig.jaw = m.bone('jaw', head, [0, y - 0.004, z]), w = (s.snout === 'bill' ? 0.1 : s.snout === 'hook' ? 0.05 : 0.056) * sn, l1 = (s.snout === 'bill' ? 0.125 : s.snout === 'hook' ? 0.062 : 0.082) * sn, code = hard(SLOT.accent, GLOSS)
    if (s.snout === 'bill') m.piece((l) => [bill(code, head, [0, y, z], w, l1, 0.055 * sn, 1, seg(l, 20)), bill(code, jaw, [0, y - 0.003, z], w * 0.88, l1 * 0.9, 0.034 * sn, -1, seg(l, 20))])
    else if (s.snout === 'hook') m.piece((l) => [tube(code, head, [[0, y + 0.024 * sn, z - 0.01], [0, y + 0.018 * sn, z + l1 * 0.62], [0, y - 0.034 * sn, z + l1 * 0.86]], [w * 0.72, w * 0.62, 0.006], seg(l, 12), { steps: 7 }), tube(code, jaw, [[0, y - 0.016 * sn, z - 0.01], [0, y - 0.028 * sn, z + l1 * 0.5]], [w * 0.5, 0.008], seg(l, 10))])
    else m.piece((l) => [bill(code, head, [0, y, z], w, l1, 0.044 * sn, 1, seg(l, 16), 0.45), bill(code, jaw, [0, y - 0.003, z], w * 0.88, l1 * 0.78, 0.026 * sn, -1, seg(l, 16), 0.45)])
    mouthAt = [0, -9, 0]; noseAt = [0, -9, 0]
  }
  front = new Field(m.blobs)
  if (noseAt[1] > -5 && s.nose !== 'none') {
    const y = noseAt[1], p = face(0, y), n = norm(add(slope(front, p), [0, 0, 1], 0.6)), k = fs * S('nose')
    if (s.nose === 'nostrils') { const q = face(0.03 * sn, y); m.twin((l) => [orb(hard(SLOT.dark), head, add(q, [0, 0, -0.001]), [0.012 * sn, 0.018 * sn, 0.006], undefined, seg(l, 10))]) }
    else if (s.nose === 'carrot') m.piece((l) => [tube(hard(SLOT.accent), head, [add(p, [0, 0, -0.02]), add(p, [0, 0.004, 0.09 * k]), add(p, [0, -0.006, 0.19 * k])], [0.034 * k, 0.021 * k, 0.005], seg(l, 10), { steps: 9, rings: 4 })])
    else if (s.nose === 'triangle') m.piece((l) => [snub(hard(SLOT.accent, GLOSS), head, add(p, n, -0.002), n, 0.027 * k, 0.019 * k, 0.013 * k, seg(l, 14))])
    else if (s.nose === 'big') m.piece((l) => [orb(hard(SLOT.dark, GLOSS), head, add(p, [0, 0.012 * k, -0.004]), [0.042 * k, 0.06 * k, 0.034 * k], [-0.12, 0, 0], seg(l, 18))])
    else if (s.nose === 'dot') m.piece((l) => [orb(hard(SLOT.dark, GLOSS), head, p, [0.014 * k, 0.012 * k, 0.01 * k], undefined, seg(l, 10))])
    else if (s.nose === 'red') m.piece((l) => [orb(hard(SLOT.accent, GLOSS), head, add(p, [0, 0, 0.012]), [0.036 * k, 0.036 * k, 0.036 * k], undefined, seg(l, 16))])
    else m.piece((l) => [snub(hard(SLOT.dark, GLOSS), head, add(p, n, -0.004), n, 0.04 * k, 0.029 * k, 0.026 * k, seg(l, 18))])
  }
  const nose = noseAt[1] > -5 && s.nose !== 'none' ? face(0, noseAt[1]) : null
  if (mouthAt[1] > -5 && s.mouth !== 'none') rig.face.mouth = [mouthAt[1], C[2], mouthW * (s.mouth === 'jagged' ? 2 : s.mouth === 'o' ? 0.5 : s.mouth === 'cat' ? 0.92 : 1) * (noHead ? 1.35 : 1), { smile: 1, cat: 2, jagged: 3, o: 4 }[s.mouth] ?? 1]

  // ---- eyes ----
  const er = 0.05 * fs * S('eyes') * (noHead ? 1.12 : 1), ey = C[1] + hh * s.eyeUp, gap = hw * s.eyeGap, tall = s.eyes === 'bead' || s.eyes === 'kirby' ? 1.2 : s.eyes === 'led' ? 1.05 : 1.06; rig.eye = ey
  const at: [number, number, number, number][] = [], bald: [V3, number][] = [] // x, y, size, side
  if (s.eyeCount === 1) at.push([0, ey + hh * 0.05, 2.1, 0]); else if (s.eyeCount === 2) at.push([gap, ey, 1, 0], [-gap, ey, 1, 1]); else if (s.eyeCount === 3) at.push([gap, ey, 0.95, 0], [-gap, ey, 0.95, 1], [0, ey + er * 2.1, 1.05, 0]); else { const n = Math.min(8, s.eyeCount); for (let i = 0; i < n; i++) { const k = i >> 1, sgn = i & 1 ? -1 : 1; at.push([sgn * gap * [0.62, 1.32, 0.42, 1.0][k], ey + hh * [0, 0.12, 0.36, 0.5][k], [1.1, 0.72, 0.66, 0.5][k], i & 1]) } }
  let visor = 0
  if (nose) bald.push([nose, 0.03 * fs]); if (rig.face.mouth[3]) bald.push([face(0, rig.face.mouth[0]), rig.face.mouth[2] * 0.75]); if (rig.jaw >= 0) bald.push([m.at[rig.jaw], 0.05 * fs])
  if (s.extra.includes('visor')) { const z = visor = face(0, ey)[2] - 0.004; m.box(head, [0, ey - 0.012, z + 0.02], [hw * 0.8, hh * 0.62, 0.034], { round: 0.02, k: 0.008, carve: true }); m.piece((l) => [slab(hard(SLOT.pupil, SCREEN), head, [0, ey - 0.012, z - 0.013], [hw * 0.79, hh * 0.61, 0.014], undefined, 0.012, l ? 1 : 3)]) }
  if (s.eyes === 'stalk') { for (const e of at) if (e[0] > 0) { const p = march(front, [e[0], 3, C[2] + hd * 0.35], [0, -1, 0], 4) ?? [e[0], C[1] + hh, C[2]]; e[1] = p[1] + 0.13; at[1][1] = e[1]; rig.top = e[1] + er * 1.2; m.both(() => { m.limb(head, add(p, [0, -0.03, 0]), [e[0] * 1.06, e[1] - 0.02, p[2]], [0.03, 0.026], { k: 0.03 }); m.ball(head, [e[0] * 1.06, e[1], p[2]], [er * 1.22, er * 1.22, er * 1.22], { k: 0.02 }) }) } }
  else if (s.bulge > 0.35 && s.eyeCount === 2) { const z = s.eyeUp > 0.5 ? C[2] + hd * 0.3 : face(gap, ey)[2] - er * 0.7; m.both(() => m.ball(head, [gap, ey + er * 0.06, z], [er * 1.34, er * 1.38, er * 1.3], { k: 0.05 })) }
  front = new Field(m.blobs); const stalk = s.eyes === 'stalk'
  for (const [x, y, k, sd] of at) {
    const ex = stalk ? x * 1.06 : x, p: V3 = visor ? [ex, y, visor] : face(ex, y), n0: V3 = visor ? [0, 0, 1] : slope(front, p), n = norm(add(n0, [0, 0, 1], stalk ? 0.3 : 0.55)), rx = er * k / Math.sqrt(tall), ry = er * k * Math.sqrt(tall), rz = er * k * (s.eyes === 'led' ? 0.02 : 0.36 + 0.64 * s.bulge), X = norm(cross([0, 1, 0], n)), Y = cross(n, X), roll = -Math.sign(x) * s.eyeTilt, c = Math.cos(roll), q = Math.sin(roll), X1: V3 = [X[0] * c + Y[0] * q, X[1] * c + Y[1] * q, X[2] * c + Y[2] * q], Y1 = cross(n, X1)
    const rim = (a: number, d: number): V3 => add(add(add(p, X1, rx * Math.cos(a)), Y1, ry * Math.sin(a)), n, d); let sink = s.eyes === 'led' ? -0.012 : 0.002 // deep enough that no edge shows
    if (s.eyes !== 'led') { const all = Array.from({ length: front.n }, (_, i) => i); for (let t = 0; t < 14; t++) { let out = -1; for (let a = 0; a < 12; a++) { const r = rim(a / 12 * 6.283, rz * 0.15 - sink); out = Math.max(out, front.at(r[0], r[1], r[2], all)) } if (out < -0.0015) break; sink += Math.max(0.002, out * 0.8) } sink = Math.min(sink, rz * 0.62 + 0.004) }
    if (x >= 0) bald.push([p, Math.max(rx, ry) * 1.02]); m.piece((l) => [dome([EYE, 0, sd], head, add(p, n, -sink), X1, Y1, n, rx, ry, rz, seg(l, 24), l > 1 ? 2 : l ? 3 : 6)])
  }
  if (s.extra.includes('brows')) { const [bL, bR] = m.pair('brow', head, [gap, ey + er * 1.75, face(gap, ey + er * 1.7)[2]]); rig.brows = [bL, bR]; const a = face(gap - er * 0.85, ey + er * 1.5), b = face(gap, ey + er * 1.86), c = face(gap + er * 0.95, ey + er * 1.62), o: V3 = [0, 0, 0.006]; m.twin((l) => l > 1 ? [] : [tube(hard(SLOT.dark), bL, [add(a, o), add(b, o), add(c, o)], [er * 0.13, er * 0.2, er * 0.09], seg(l, 7), { flat: 0.6 })]) }
  if (s.extra.includes('lashes')) m.twin((l) => l ? [] : [0, 1, 2].map((i) => { const a = 0.35 + i * 0.42, p = face(gap + er * 0.92 * Math.cos(a), ey + er * 1.08 * Math.sin(a)); return tube(hard(SLOT.dark), head, [add(p, [0, 0, 0.006]), add(p, [er * 0.42 * Math.cos(a), er * 0.34 * Math.sin(a) + 0.006, 0.014]), add(p, [er * 0.62 * Math.cos(a), er * 0.72 * Math.sin(a), 0.01])], [er * 0.09, er * 0.07, er * 0.02], 5) }))
  if (s.eyeCount <= 2 && s.eyes !== 'stalk' && s.eyes !== 'led' && s.eyeUp < 0.6 && !fish && !s.extra.includes('brows')) rig.face.eyes = s.eyeCount === 1 ? [er * 0.95, ey + hh * 0.05, er * 1.55] : [gap, ey, er * (tall > 1.1 ? 1.08 : 1)]
  { const x = gap + er * 0.95, y = low + 0.012 * fs, p = face(Math.min(x, hw * 0.8), y); rig.face.cheek = [p[0], p[1], p[2], 0.062 * fs] }

  // ---- belly, collar ----
  if (s.belly === 'patch') { if (four) m.tone(BELLY, 'ball', [0, by - bh * 0.95, 0.02], [bw * 0.86, bh * 0.75, bd * 1.05], { k: 0.05 }); else if (fish) m.tone(BELLY, 'ball', [0, by - bh * 0.85, 0.12], [bw * 1.2, bh * 0.72, bd * 1.0]); else if (noHead) m.tone(BELLY, 'ball', [0, by - bh * 0.52, bd * 0.95], [bw * 0.64, bh * 0.5, bd * 0.8]); else m.tone(BELLY, 'ball', [0, by - bh * 0.08, bd * 0.98], [bw * 0.62, bh * 0.76, bd * 0.75]) }
  if (s.belly === 'face') { m.tone(BELLY, 'ball', [0, by - bh * 0.1, bd * 0.98], [bw * 0.72, bh * 0.95, bd * 0.75]); m.both(() => m.tone(BELLY, 'ball', [gap * 0.82, ey - er * 0.25, C[2] + hd * 0.95], [er * 2.1, er * 2.25, hd * 0.5], { k: 0.05 })); m.tone(BELLY, 'ball', [0, low - 0.01, C[2] + hd], [hw * 0.55, hh * 0.45, hd * 0.6], { k: 0.05 }) }

  // ---- limbs ----
  limbs(m, rig, s, { by, bh, bw, bd, legL, hips, chest, four, bug, fish, noHead, robot, side, S, C, hw, hh, hd, head, root, front })
  crown(m, rig, s, { by, bh, bw, bd, hips, chest, four, bug, fish, noHead, robot, S, C, hw, hh, hd, head, fs, gap, ey, er, low, top, face, front })
  const pattern = patterns(m, s, { low, by, bh, bw, bd, C, hw, hh, hd, gap, ey, er, top, four, noHead, face })
  const lidAt = face(gap + er * 0.2, ey - er * 0.6), over = (l: number) => { const f = new Field(m.paint[l]); return f.n > 0 && f.at(lidAt[0], lidAt[1], lidAt[2], Array.from({ length: f.n }, (_, i) => i)) < 0 }; rig.face.under = over(SECOND) ? 'second' : over(BELLY) ? 'belly' : 'main'
  return { rig, shape: { blobs: m.blobs, paint: m.paint, pattern, inlay: s.extra.includes('cap') || s.spikes === 'shell', bald, rocky: s.material === 'stone' ? 0.026 : 0, guest: noHead ? head : undefined, pieces: (l) => m.parts.flatMap((f) => f(l)), mirror: m.mirror } }
}

/** A smooth closed line through a few points. */
function curve(p: number[][], n: number): [number, number][] {
  return Array.from({ length: n }, (_, k) => { const x = k / n * p.length, i = Math.floor(x), u = x - i, q = (j: number) => p[(i + j + p.length) % p.length], cr = (c: number) => { const [a, b, d, e] = [q(-1)[c], q(0)[c], q(1)[c], q(2)[c]]; return 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u) }; return [cr(0), cr(1)] })
}
/** Half of an eyeball that knows where its own middle is. */
function dome(code: V3, bone: number, c: V3, X: V3, Y: V3, N: V3, rx: number, ry: number, rz: number, seg: number, rings: number): Piece {
  const p: Piece = { pos: [], nor: [], uv: [], idx: [], code, bone }
  for (let i = 0; i <= rings; i++) { const r = Math.sin(i / rings * Math.PI / 2 * 0.985); for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r, h = Math.sqrt(Math.max(0, 1 - r * r)); p.pos.push(...add(add(add(c, X, u * rx), Y, v * ry), N, h * rz)); p.nor.push(...norm(add(add([X[0] * u / rx, X[1] * u / rx, X[2] * u / rx], Y, v / ry), N, h / rz))); p.uv.push(u, v) } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; p.idx.push(a, a + seg, b, b, a + seg, b + seg) }
  return p
}
/** An animal's nose: wide above, narrow below. */
function snub(code: V3, bone: number, c: V3, n: V3, w: number, h: number, d: number, seg: number): Piece {
  const X = norm(cross([0, 1, 0], n)), Y = cross(n, X), p: Piece = { pos: [], nor: [], uv: [], idx: [], code, bone }, rings = Math.max(3, seg >> 1)
  for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) { const t = i / rings * Math.PI * 0.72, a = j / seg * Math.PI * 2, r = Math.sin(t), y = Math.sin(a) * r, x = Math.cos(a) * r * (0.78 + 0.34 * y + 0.0 * r), z = Math.cos(t); p.pos.push(...add(add(add(c, X, x * w), Y, y * h), n, z * d)); p.nor.push(...norm(add(add([X[0] * x / w, X[1] * x / w, X[2] * x / w], Y, y / h), n, z / d))); p.uv.push(x, y) }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; p.idx.push(a, a + seg, b, b, a + seg, b + seg) }
  return p
}
/** One half of a beak: up is 1 for the upper half. point 0 is a round bill, 1 a sharp beak. */
function bill(code: V3, bone: number, c: V3, w: number, len: number, h: number, up: number, seg: number, point = 0): Piece {
  const p: Piece = { pos: [], nor: [], uv: [], idx: [], code, bone }, n = Math.max(5, seg >> 1)
  const at = (u: number, a: number): V3 => { const x = Math.cos(a), y = Math.sin(a), taper = point ? Math.pow(1 - Math.pow(u, 1.5), 0.8) : Math.sqrt(Math.max(0, 1 - Math.pow(u, 5))) * (0.86 + 0.24 * u), rise = (1 - u * (point ? 0.85 : 0.5)) * (up > 0 ? 1 : 1); return [c[0] + x * w * taper, c[1] + up * y * h * rise * Math.min(1, taper * 1.2) + (point ? -0.1 * h * u * u : up > 0 ? 0.35 * h * u * u : 0.2 * h * u * u), c[2] + u * len] }
  const S = seg
  for (let i = 0; i <= n; i++) for (let j = 0; j <= S; j++) { const u = Math.sin(i / n * Math.PI / 2), a = j / S * Math.PI, q = at(u, a), e = 0.02, du = add(at(Math.min(1, u + e), a), at(Math.max(0, u - e), a), -1), da = add(at(u, a + e), at(u, a - e), -1); let nn = cross(da, du); if (Math.hypot(...nn) < 1e-9) nn = [0, 0, 1]; const l = norm(nn), s = l[1] * up < -0.2 ? -1 : 1; p.pos.push(...q); p.nor.push(l[0] * s, l[1] * s, l[2] * s); p.uv.push(u, j / S) }
  const k = S + 1; for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) { const a = i * k + j; up > 0 ? p.idx.push(a, a + 1, a + k, a + 1, a + k + 1, a + k) : p.idx.push(a, a + k, a + 1, a + 1, a + k, a + k + 1) }
  // The flat side that closes it.
  const base = p.pos.length / 3; for (let i = 0; i <= n; i++) for (const a of [0, Math.PI]) { p.pos.push(...at(Math.sin(i / n * Math.PI / 2), a)); p.nor.push(0, -up, 0); p.uv.push(0, 0) }
  for (let i = 0; i < n; i++) { const a = base + i * 2; up > 0 ? p.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : p.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  return p
}

interface Ctx { by: number; bh: number; bw: number; bd: number; hips: number; chest: number; four: boolean; bug: boolean; fish: boolean; noHead: boolean; robot: boolean; S: (k: string) => number; C: V3; hw: number; hh: number; hd: number; head: number; front: Field }
function limbs(m: Maker, rig: Rig, s: Look, c: Ctx & { legL: number; side: (y: number, z?: number) => number; root: number }) {
  const { by, bh, bw, bd, hips, chest, four, bug, fish, S, robot } = c, k = S('legs'), lw = S('legWidth')
  // Legs: hip, knee and foot; feet are planted by the animation.
  const leg = (row: number, parent: number, hip: V3, foot: V3, phase: number, bend: number, knee?: V3, splay = false) => {
    const mid: V3 = knee ?? [(hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2, (hip[2] + foot[2]) / 2 + bend * 0.015], up = m.pair('leg' + row, parent, hip), low = m.pair('shin' + row, up[0], mid), ft = m.pair('foot' + row, low[0], foot)
    for (const i of [0, 1]) { const f = (v: V3) => i ? flip(v) : v; rig.legs.push({ up: up[i], low: low[i], foot: ft[i], side: i ? -1 : 1, row, hip: f(hip), knee: f(mid), ankle: f(foot), phase: (phase + i * 0.5) % 1, bend, splay }) }
    return { up: up[0], low: low[0], ft: ft[0], mid }
  }
  const foot = (b: number, at: V3, r: number) => {
    if (s.feet === 'hoof') { m.limb(b, add(at, [0, 0.01, 0]), [at[0], 0.03, at[2] + 0.006], [r * 0.95, r * 1.12], { k: 0.02, cut: [-9, 0] }); m.tone(ACCENT, 'box', [at[0], -0.02, at[2]], [r * 2, 0.066, r * 2.4], { round: 0.01 }) }
    else if (s.feet === 'web') m.twin((l) => [webbed(hard(SLOT.accent), b, [at[0], 0.0, at[2] - 0.03], r * 1.75 * S('feet'), r * 2.7 * S('feet'), l)])
    else if (s.feet === 'bird') m.twin((l) => [-0.5, 0, 0.5].map((a) => tube(hard(SLOT.accent), b, [[at[0], 0.022, at[2] - 0.01], [at[0] + Math.sin(a) * 0.045, 0.02, at[2] + 0.045], [at[0] + Math.sin(a) * 0.075, 0.012, at[2] + 0.085]], [0.017, 0.015, 0.008], seg(l, 7))).concat([tube(hard(SLOT.accent), b, [[at[0], 0.022, at[2]], [at[0], 0.012, at[2] - 0.05]], [0.015, 0.008], seg(l, 6))]))
    else if (s.feet === 'boot') m.box(b, [at[0], 0.045, at[2] + r * 0.35], [r * 1.1, 0.045, r * 1.6], { round: 0.03, k: 0.012 })
    else if (s.feet !== 'none') {
      const f = S('feet'), fx = r * 1.04 * f, fy = Math.min(0.058, r * 0.72) * f, fz = r * (four ? 1.12 : 1.5) * f, ce: V3 = [at[0], fy * 0.86, at[2] + r * (four ? 0.22 : 0.5)]
      m.ball(b, ce, [fx, fy, fz], { k: 0.028, cut: [-fy * 0.84, 0.012] })
      if (s.feet === 'paw' || s.feet === 'claw') for (const i of [-1, 0, 1]) m.ball(b, [ce[0] + i * fx * 0.6, fy * 0.6, ce[2] + fz * (0.74 - Math.abs(i) * 0.16)], [fx * 0.4, fy * 0.62, fx * 0.44], { k: 0.012 })
      if (s.feet === 'claw') m.twin((l) => l > 1 ? [] : [-1, 0, 1].map((i) => { const p: V3 = [ce[0] + i * fx * 0.62, fy * 0.62, ce[2] + fz * (0.98 - Math.abs(i) * 0.16)]; return tube(hard(SLOT.horn, HORN), b, [p, add(p, [i * 0.005, 0.002, 0.026 * f]), add(p, [i * 0.007, -fy * 0.5, 0.044 * f])], [0.013 * f, 0.01 * f, 0.002], seg(l, 7)) }))
    }
  }
  const socks = (at: V3, r: number, h: number) => m.tone(SECOND, 'limb', [at[0], h, at[2]], [r, r * 1.6], { to: [at[0], -0.05, at[2] + 0.04], k: 0.01 })
  if (four && s.legs) {
    const r = 0.056 * lw, x = bw * 0.6, hy = by - bh * 0.35
    for (const row of [0, 1]) m.both(() => {
      const z = row ? -bd * 0.72 : bd * 0.62, hip: V3 = [x, hy + 0.05, z], ank: V3 = [x * 1.04, 0.05, z + (row ? -0.01 : 0.005)], b = leg(row, row ? hips : chest, hip, ank, row ? 0.5 : 0, row ? -1 : 1)
      m.ball(b.up, add(hip, [0.004, -0.02, 0]), [r * 1.35, r * (row ? 1.9 : 1.6), r * (row ? 1.7 : 1.35)], { k: 0.055 }); m.limb(b.up, add(hip, [0, -0.03, 0]), b.mid, [r * 1.16, r * 0.98], { k: 0.045 }); m.limb(b.low, b.mid, add(ank, [0, 0.012, 0]), [r * 0.98, r * 0.92], { k: 0.03 }); foot(b.ft, ank, r); if (s.pattern === 'socks' || s.extra.includes('socks')) socks(ank, r * 1.5, c.legL * 0.44)
    })
  } else if (bug && s.legs) {
    const n = Math.max(2, Math.round(s.legs / 2)), r = 0.026 * lw
    for (let i = 0; i < n; i++) m.both(() => {
      const u = n > 1 ? i / (n - 1) : 0.5, a = (0.62 - u * 1.36), dx = Math.cos(a), dz = Math.sin(a), hip: V3 = [bw * 0.8 * dx, by - bh * 0.15, bd * 0.85 * dz], reach = 0.2 * k, knee: V3 = [hip[0] + dx * reach * 0.62, by + 0.05 * k, hip[2] + dz * reach * 0.6], ank: V3 = [hip[0] + dx * reach * 1.15, 0.01, hip[2] + dz * reach * 1.25], b = leg(i, hips, hip, ank, i % 2 ? 0.5 : 0, 1, knee, true)
      m.limb(b.up, hip, knee, [r * 1.25, r * 1.05], { k: 0.02 }); m.limb(b.low, knee, ank, [r * 1.05, r * 0.42], { k: 0.012 }); if (s.pattern === 'socks' || s.extra.includes('socks')) m.tone(SECOND, 'ball', ank, [0.07, 0.07, 0.07])
    })
  } else if (s.legs && !fish) {
    const r = (robot ? 0.05 : 0.064) * lw, x = Math.min(bw * 0.5, 0.125) * (c.noHead ? 1.0 : 1), hy = Math.max(by - bh * 0.62, 0.1)
    m.both(() => {
      const hip: V3 = [x, hy, 0], ank: V3 = [x * 1.06, 0.045, 0], b = leg(0, hips, hip, ank, 0, 1)
      if (s.feet === 'bird' || s.feet === 'web') m.twin((l) => [tube(hard(SLOT.accent), b.up, [hip, b.mid], [0.02, 0.019], seg(l, 8)), tube(hard(SLOT.accent), b.low, [b.mid, [ank[0], 0.012, ank[2]]], [0.019, 0.019], seg(l, 8))])
      else { m.limb(b.up, add(hip, [0, 0.03, 0]), b.mid, [r * 1.12, r], { k: robot ? 0.01 : 0.045 }); m.limb(b.low, b.mid, add(ank, [0, 0.01, 0]), [r, r * 0.98], { k: 0.03 }) }
      foot(b.ft, ank, r); if (s.pattern === 'socks' || s.extra.includes('socks')) socks(ank, r * 1.5, Math.max(0.1, hy * 0.78))
    })
  }
  // Arms, or what it has instead.
  if (s.arms !== 'none' && !four && !fish) {
    const la = S('arms'), aw = S('armWidth'), kind = s.arms, y = c.noHead ? by - bh * 0.05 : bug ? by + 0.02 : by + bh * 0.46, z = bug ? bd * 0.72 : 0, sx = bug ? bw * 0.66 : c.side(y, z) - 0.022
    const L1 = (kind === 'long' ? 0.17 : kind === 'flipper' ? 0.1 : 0.088) * la, L2 = (kind === 'long' ? 0.19 : kind === 'flipper' ? 0.12 : 0.078) * la, r = (kind === 'long' ? 0.045 : robot ? 0.04 : 0.05) * aw, drop = kind === 'claw' ? 0.1 : kind === 'twig' ? -0.25 : 0.72, d: V3 = kind === 'claw' ? norm([0.75, 0.12, 0.7]) : [Math.cos(drop), -Math.sin(drop), 0.04]
    const at: V3 = [sx, y, z], mid = add(at, d, L1), d2: V3 = kind === 'claw' ? norm([0.05, 0.25, 1]) : norm([d[0] * 0.92, d[1] * 1.06, 0.1]), end = add(mid, d2, L2)
    const up = m.pair('arm', bug ? hips : chest, at), low = m.pair('hand', up[0], mid)
    for (const i of [0, 1]) { const f = (v: V3) => i ? flip(v) : v; rig.arms.push({ up: up[i], low: low[i], side: i ? -1 : 1, at: f(at), mid: f(mid), end: f(end), kind }) }
    const jk = robot ? 0.008 : 0.04
    if (kind === 'twig') m.twin((l) => [tube(hard(SLOT.dark), up[0], [add(at, d, -0.03), mid], [0.014, 0.012], seg(l, 6)), tube(hard(SLOT.dark), low[0], [mid, end], [0.012, 0.009], seg(l, 6)), tube(hard(SLOT.dark), low[0], [add(mid, d2, L2 * 0.62), add(end, [0.0, 0.05, 0.01])], [0.009, 0.006], 5), tube(hard(SLOT.dark), low[0], [add(mid, d2, L2 * 0.7), add(end, [-0.045, -0.03, 0.02])], [0.009, 0.006], 5)])
    else m.both(() => {
      if (kind === 'flipper') { m.limb(up[0], at, mid, [0.05 * aw, 0.055 * aw], { flat: 0.42, k: 0.035 }); m.limb(low[0], mid, end, [0.055 * aw, 0.028 * aw], { flat: 0.42, k: 0.035 }) }
      else if (kind === 'claw') { m.limb(up[0], add(at, d, -0.03), mid, [0.034 * aw, 0.036 * aw], { k: 0.02 }); m.ball(low[0], add(mid, d2, L2 * 0.6), [0.072 * aw, 0.085 * aw, 0.1 * aw], { k: 0.02, rot: [-0.25, 0, 0] }) }
      else {
        m.limb(up[0], add(at, d, -0.01), mid, [r * 1.02, r * 0.96], { k: jk }); m.limb(low[0], mid, end, [r * 0.96, r * (kind === 'long' ? 1.25 : 1.02)], { k: jk * 0.7 }); m.ball(low[0], add(end, d2, 0.004), [r * 1.14 * S('hands'), r * 1.14 * S('hands'), r * 1.1 * S('hands')], { k: 0.025 })
        if (kind !== 'stub' && !robot) m.ball(low[0], add(end, [-0.01, 0.018, r * 0.95]), [r * 0.44, r * 0.6, r * 0.44], { k: 0.016 })
        if (s.pattern === 'socks' || s.extra.includes('socks')) m.tone(SECOND, 'limb', add(at, d, s.extra.includes('sleeves') ? -0.06 : L1 * 0.7), [r * 1.75, r * 1.9], { to: add(end, d2, 0.12), k: 0.01 })
      }
    })
    if (kind === 'claw') m.twin((l) => [1, -1].map((q) => { const b = add(mid, d2, L2 * 0.95); return tube(hard(SLOT.main), low[0], [add(b, [0, q * 0.028 * aw, -0.01]), add(b, [0.012, q * 0.062 * aw, 0.065 * aw]), add(b, [0.0, q * 0.012 * aw, 0.135 * aw])], [0.042 * aw, 0.036 * aw, 0.008], seg(l, 9), { steps: 6 }) }))
    if (robot) m.twin((l) => [orb(hard(SLOT.second, METAL), up[0], at, [r * 1.35, r * 1.35, r * 1.35], undefined, seg(l, 12)), ...[-0.7, 0.5].map((q) => tube(hard(SLOT.second, METAL), low[0], [add(end, [0, q * 0.03, 0.0]), add(end, [0.03, -0.035 + q * 0.035, 0.012]), add(end, [0.026, -0.075 + q * 0.012, 0.016])], [0.015, 0.014, 0.009], seg(l, 6)))])
    if (s.extra.includes('claws')) m.twin((l) => l > 1 ? [] : [-1, 0, 1].map((i) => { const p = add(end, [0.018, -r * 0.9, i * r * 0.62]); return tube(hard(SLOT.horn, HORN), low[0], [add(p, [-0.004, 0.02, 0]), add(p, [0.012, -0.02, 0.004]), add(p, [0.006, -0.048, 0.016])], [0.0125, 0.01, 0.002], seg(l, 6)) }))
    // The arm hangs down, so a fist held out in front is turned by a right angle; a little less points a blade up and ahead.
    rig.sockets.left = { bone: low[0], at: add(end, [0, 0, 0.01]), turn: [1.0, 0, 0] }; rig.sockets.right = { bone: low[1], at: flip(add(end, [0, 0, 0.01])), turn: [1.0, 0, 0] }
  }
  if (s.arms === 'none' || four || fish) { const p: V3 = [0, c.low ?? c.C[1] - c.hh * 0.4, c.C[2] + c.hd]; rig.sockets.right = rig.sockets.left = { bone: c.head, at: p, turn: [0, 0, -Math.PI / 2] } }
}
interface Ctx { low?: number }
/** A webbed foot, flat on the ground. */
function webbed(code: V3, bone: number, at: V3, w: number, len: number, level: number): Piece {
  const o: [number, number][] = [], n = level ? 10 : 22; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), f = y > 0 ? 1 + 0.13 * Math.cos(Math.atan2(x, y) * 6) : 1; o.push([x * w * (0.56 + 0.44 * (y * 0.5 + 0.5)) * f, (y * 0.5 + 0.42) * len * f]) }
  return sheet(code, bone, add(at, [0, 0.016, 0]), o, [Math.PI / 2, 0, 0], 0.016, -0.004)
}
type Top = Ctx & { fs: number; gap: number; ey: number; er: number; low: number; top: number; face: (x: number, y: number) => V3 }
/** Ears, horns, feelers, tails, wings, fins, spikes and hats. */
function crown(m: Maker, rig: Rig, s: Look, c: Top) {
  const { C, hw, hh, hd, head, S, by, bh, bw, bd, hips, chest, four, fish } = c, h = c.noHead ? c.fs : hw / 0.265
  // A point on the head: a is the angle from straight up towards the left, z how far forward.
  const spot = (a: number, z = 0, lift = 0): V3 => { const d: V3 = [Math.sin(a), Math.cos(a), 0], p = march(c.front, add([0, C[1], C[2] + z * hd], d, 1.4), [-d[0], -d[1], 0], 2) ?? [C[0] + d[0] * hw, C[1] + d[1] * hh, C[2]]; return add(p, d, lift) }
  // ears
  const e = S('ears') * h
  if (s.ears !== 'none') m.both(() => {
    const one = (at: V3) => m.pair('ear', head, at)
    if (s.ears === 'round' || s.ears === 'mouse' || s.ears === 'fluffy' || s.ears === 'monkey') {
      const big = s.ears === 'mouse' ? 1.65 : s.ears === 'fluffy' ? 1.45 : 1.1, a = s.ears === 'round' ? 0.78 : s.ears === 'monkey' ? 1.42 : 0.95, p = spot(a, -0.1), d: V3 = [Math.sin(a), Math.cos(a), 0], r = 0.082 * e * big, q = add(p, d, r * 0.5), b = one(add(p, d, -0.02))
      m.ball(b[0], q, [r, r, r * (big > 1.5 ? 0.3 : 0.5)], { k: 0.028, rot: [0, big > 1 ? -0.25 : -0.12, 0] }); m.ball(b[0], add(q, [r * 0.02, 0, r * 0.52]), [r * 0.66, r * 0.66, r * 0.36], { carve: true, fine: true, k: 0.02, rot: [0, -0.12, 0] }); m.tone(ACCENT, 'ball', add(q, [0, 0, r * 0.42]), [r * 0.68, r * 0.68, r * 0.5]); rig.chains.push({ bones: [b[0]], side: 1, tip: add(q, d, r), soft: 0.35, heavy: 0, what: 'ear' }, { bones: [b[1]], side: -1, tip: flip(add(q, d, r)), soft: 0.35, heavy: 0, what: 'ear' })
    } else if (s.ears === 'horse') { // a leaf: narrow, wide, pointed
      const a = 0.46, p = spot(a, -0.08, -0.03), d = norm([0.24, 1, 0]), mid = add(p, d, 0.085 * e), tip = add(p, d, 0.19 * e), b = one(p), o: V3 = [0.004, 0, 0.034 * e]
      m.limb(b[0], p, mid, [0.036 * e, 0.056 * e], { flat: 0.55, k: 0.02 }); m.limb(b[0], mid, tip, [0.056 * e, 0.024], { flat: 0.62, k: 0.01 }); m.limb(b[0], add(add(p, d, 0.05 * e), o), add(add(p, d, 0.15 * e), o), [0.036 * e, 0.01], { flat: 0.6, k: 0.012, carve: true, fine: true }); m.tone(ACCENT, 'limb', add(add(p, d, 0.045 * e), o), [0.038 * e, 0.008], { to: add(add(p, d, 0.15 * e), o), flat: 0.8 })
      rig.chains.push({ bones: [b[0]], side: 1, tip, soft: 0.3, heavy: 0, what: 'ear' }, { bones: [b[1]], side: -1, tip: flip(tip), soft: 0.3, heavy: 0, what: 'ear' })
    } else if (s.ears === 'cat' || s.ears === 'fox' || s.ears === 'pig') {
      const f = s.ears === 'fox', pig = s.ears === 'pig', a = pig ? 0.72 : 0.66, len = (f ? 0.17 : 0.125) * e, r0 = (f ? 0.082 : pig ? 0.07 : 0.08) * e, p = spot(a, -0.05, -0.03), d = norm([Math.sin(a) * 0.72, 0.9, pig ? 0.35 : 0.02]), tip = add(p, d, len + 0.03), b = one(p)
      if (pig) { const mid = add(p, d, len * 0.62), end = add(mid, norm([0.35, -0.1, 1]), len * 0.62); m.limb(b[0], p, mid, [r0 * 1.05, r0 * 0.9], { flat: 0.5, k: 0.03 }); m.limb(b[0], mid, end, [r0 * 0.9, 0.018], { flat: 0.5, k: 0.05 }); m.tone(ACCENT, 'limb', add(p, [0, 0.02, 0.035]), [r0 * 0.5, r0 * 0.5], { to: add(mid, [0, 0, 0.03]) }) }
      else { m.limb(b[0], p, tip, [r0, 0.02], { flat: 0.56, k: 0.025 }); m.limb(b[0], p, add(p, add(tip, p, -1), 0.72), [r0 * 0.94, r0 * 0.44], { flat: 0.5, k: 0.02 }); const o: V3 = [0, 0.01, r0 * 0.5]; m.limb(b[0], add(p, o), add(tip, [0, -0.035, r0 * 0.28]), [r0 * 0.56, 0.006], { flat: 0.55, k: 0.014, carve: true, fine: true }); m.tone(ACCENT, 'limb', add(p, o), [r0 * 0.6, 0.008], { to: add(tip, [0, -0.034, r0 * 0.3]), flat: 0.8 }); if (f) m.tone(SECOND, 'ball', add(tip, [0, 0.01, 0]), [0.1 * e, 0.082 * e, 0.1]) }
      const t = pig ? add(p, d, len) : tip; rig.chains.push({ bones: [b[0]], side: 1, tip: t, soft: 0.3, heavy: 0, what: 'ear' }, { bones: [b[1]], side: -1, tip: flip(t), soft: 0.3, heavy: 0, what: 'ear' })
    } else if (s.ears === 'long') {
      const a = 0.38, p = spot(a, -0.05, -0.02), d = norm([0.24, 1, -0.06]), mid = add(p, d, 0.15 * e), end = add(mid, norm([0.2, 1, -0.02]), 0.145 * e), b = one(p), t = m.pair('eartip', b[0], mid), r = 0.056 * e
      m.limb(b[0], p, mid, [r * 0.8, r * 1.06], { flat: 0.64, k: 0.022 }); m.limb(t[0], mid, end, [r * 1.06, r * 0.66], { flat: 0.64, k: 0.05 }); m.limb(b[0], add(p, [0, 0.05, r * 0.74]), add(end, [0, -0.02, r * 0.72]), [r * 0.46, r * 0.3], { carve: true, fine: true, flat: 0.6, k: 0.02, bone2: t[0], from: p, till: end }); m.tone(ACCENT, 'limb', add(p, [0, 0.045, r * 0.68]), [r * 0.62, r * 0.42], { to: add(end, [0, -0.012, r * 0.68]), flat: 0.7 })
      rig.chains.push({ bones: [b[0], t[0]], side: 1, tip: end, soft: 0.75, heavy: 0.12, what: 'ear' }, { bones: [b[1], t[1]], side: -1, tip: flip(end), soft: 0.75, heavy: 0.12, what: 'ear' })
    } else if (s.ears === 'floppy') {
      const p = spot(0.86, -0.08, -0.02), mid = add(p, [0.068 * e, 0.012 * e, 0]), end = add(mid, [0.135 * e, -0.045 * e, 0.01]), b = one(p), t = m.pair('eartip', b[0], mid), hang = [-0.42, -0.78]
      m.limb(b[0], add(p, [-0.01, 0, 0]), mid, [0.05 * e, 0.058 * e], { flat: 0.56, k: 0.022 }); m.limb(t[0], mid, end, [0.058 * e, 0.07 * e], { flat: 0.42, k: 0.04 }); m.tone(SECOND, 'limb', add(p, [0.012, 0, 0]), [0.08 * e, 0.09 * e], { to: add(end, [0.06, 0, 0]), k: 0.01 }); rig.chains.push({ bones: [b[0], t[0]], side: 1, tip: end, soft: 0.8, heavy: 0.2, what: 'ear', hang }, { bones: [b[1], t[1]], side: -1, tip: flip(end), soft: 0.8, heavy: 0.2, what: 'ear', hang: hang.map((x) => -x) })
    } else if (s.ears === 'cow') {
      const p = spot(1.02, -0.12, -0.02), end = add(p, norm([1, -0.12, 0.05]), 0.145 * e), mid = add(p, norm([1, 0.06, 0.05]), 0.075 * e), b = one(p); m.limb(b[0], p, mid, [0.03 * e, 0.05 * e], { flat: 0.6, k: 0.025 }); m.limb(b[0], mid, end, [0.05 * e, 0.014 * e], { flat: 0.6, k: 0.03 }); m.tone(ACCENT, 'ball', add(mid, [0.01, -0.004, 0.042 * e]), [0.055 * e, 0.024 * e, 0.03 * e]); rig.chains.push({ bones: [b[0]], side: 1, tip: end, soft: 0.5, heavy: 0.06, what: 'ear' }, { bones: [b[1]], side: -1, tip: flip(end), soft: 0.5, heavy: 0.06, what: 'ear' })
    } else if (s.ears === 'elephant') {
      const p: V3 = [hw * 0.86, C[1] + hh * 0.2, C[2] - hd * 0.18], q = add(p, [0.13 * e, -0.02, -0.02]), b = one(p), t = m.pair('eartip', b[0], q); m.ball(b[0], q, [0.15 * e, 0.185 * e, 0.036 * e], { k: 0.03, rot: [0, 0.42, 0.16], bone2: t[0], from: add(p, [0.04, 0, 0]), till: add(q, [0.07, 0, 0]) }); m.ball(b[0], add(q, [-0.01, -0.01, 0.055 * e]), [0.115 * e, 0.145 * e, 0.036 * e], { carve: true, fine: true, k: 0.03, rot: [0, 0.42, 0.16] }); m.tone(ACCENT, 'ball', add(q, [0.0, -0.01, 0.045 * e]), [0.112 * e, 0.145 * e, 0.05 * e], { rot: [0, 0.42, 0.16] })
      rig.chains.push({ bones: [b[0], t[0]], side: 1, tip: add(q, [0.14 * e, 0, 0]), soft: 0.7, heavy: 0, what: 'ear' }, { bones: [b[1], t[1]], side: -1, tip: flip(add(q, [0.14 * e, 0, 0])), soft: 0.7, heavy: 0, what: 'ear' })
    }
  })
  if (s.extra.includes('earcolor')) for (const c of rig.chains) if (c.what === 'ear') { const i = c.bones[0]; m.tone(SECOND, 'ball', add(m.at[i], add(c.tip, m.at[i], -1), 0.55), [0.12 * e, 0.12 * e, 0.12 * e]) }
  if (s.extra.includes('wool')) {
    m.both(() => { for (const [x, y, z, r] of [[0.72, 0.42, 0.62, 0.1], [0.9, -0.05, 0.42, 0.095], [0.88, 0.2, 0.08, 0.105], [0.9, -0.2, -0.1, 0.095], [0.78, 0.35, -0.48, 0.108], [0.86, -0.2, -0.58, 0.095], [0.36, 0.95, 0.42, 0.1], [0.4, 0.98, -0.06, 0.105], [0.38, 0.92, -0.52, 0.1], [0.4, 0.3, -0.98, 0.105], [0.42, -0.3, -0.9, 0.09], [0.42, -0.25, 0.95, 0.1], [0.32, 0.3, 1.0, 0.1]]) m.ball(z > 0 ? chest : hips, [x * bw * 0.96, by + y * bh * 0.92, z * bd * 0.95], [r, r * 0.94, r], { k: 0.016 }) })
    m.tone(SECOND, 'box', [0, by + bh * 0.3, -0.02], [bw * 1.9, bh * 1.22, bd * 1.6], { round: 0.05 }); m.tone(SECOND, 'ball', add(C, [0, -0.01, 0.03]), [hw * 1.04, hh * 1.06, hd * 1.1], { carve: true, k: 0.01 }); m.tone(SECOND, 'limb', add(m.at[rig.neck], [0, 0, 0]), [hw * 0.6, hw * 0.6], { to: add(C, [0, -hh * 0.4, 0]), carve: true })
  }
  // horns
  const ho = S('horns') * h, H = hard(SLOT.horn, HORN)
  if (s.horns === 'cow') { const p = spot(0.62, -0.1, -0.02); m.twin((l) => [tube(H, head, [p, add(p, [0.052 * ho, 0.022 * ho, 0]), add(p, [0.082 * ho, 0.082 * ho, 0.01])], [0.027 * ho, 0.021 * ho, 0.004], seg(l, 10), { steps: 8 })]) }
  else if (s.horns === 'devil') { const p = spot(0.5, 0.25, -0.02); m.twin((l) => [tube(H, head, [p, add(p, [0.03 * ho, 0.045 * ho, 0.0]), add(p, [0.022 * ho, 0.105 * ho, 0.012])], [0.03 * ho, 0.021 * ho, 0.004], seg(l, 10), { steps: 8 })]) }
  else if (s.horns === 'dragon') { const p = spot(0.48, -0.25, -0.025); m.twin((l) => [tube(H, head, [p, add(p, [0.03 * ho, 0.065 * ho, -0.05 * ho]), add(p, [0.05 * ho, 0.1 * ho, -0.135 * ho]), add(p, [0.045 * ho, 0.155 * ho, -0.2 * ho])], [0.034 * ho, 0.028 * ho, 0.019 * ho, 0.003], seg(l, 10), { steps: l ? 7 : 16, rings: l ? 0 : 5 })]) }
  else if (s.horns === 'ram') { const p = spot(0.72, -0.15, -0.03), r = 0.072 * ho, o = add(p, [0.045 * ho, -0.04 * ho, -0.012]), pts: V3[] = []; for (let i = 0; i <= 9; i++) { const a = Math.PI * 0.62 - i * 0.62, q = r * (1.12 - i * 0.05); pts.push(add(o, [0.012 * i * ho, Math.sin(a) * q, -Math.cos(a) * q * -1])) } m.twin((l) => [tube(H, head, pts, pts.map((_, i) => (0.036 - i * 0.0033) * ho), seg(l, 10), { steps: l ? 12 : 30, rings: l ? 0 : 9 })]) }
  else if (s.horns === 'unicorn') { const p = march(c.front, [0, C[1] + hh * 0.72, C[2] + 1], [0, 0, -1]) ?? spot(0); m.piece((l) => [tube(hard(SLOT.horn, GLOSS), head, [add(p, [0, -0.012, -0.03]), add(p, [0, 0.165 * ho, 0.09 * ho])], [0.031 * ho, 0.003], seg(l, 12), { steps: l ? 6 : 28, rings: l ? 0 : 7 })]) }
  else if (s.horns === 'rhino') { const p = c.face(0, c.low + 0.05); m.piece((l) => [tube(H, head, [add(p, [0, -0.01, -0.02]), add(p, [0, 0.03 * ho, 0.045 * ho]), add(p, [0, 0.105 * ho, 0.062 * ho])], [0.04 * ho, 0.028 * ho, 0.004], seg(l, 10), { steps: 8 })]) }
  else if (s.horns === 'nubs') { const p = spot(0.42, 0, -0.01); m.twin((l) => [tube(hard(SLOT.second), head, [p, add(p, [0.012, 0.07 * ho, 0])], [0.018 * ho, 0.015 * ho], seg(l, 8)), orb(hard(SLOT.dark), head, add(p, [0.013, 0.085 * ho, 0]), [0.028 * ho, 0.026 * ho, 0.028 * ho], undefined, seg(l, 10))]) }
  else if (s.horns === 'antlers') { const p = spot(0.42, -0.1, -0.02), a = add(p, [0.05 * ho, 0.1 * ho, -0.02]), b = add(a, [0.055 * ho, 0.1 * ho, 0.02]); m.twin((l) => [tube(hard(SLOT.horn), head, [p, a, b], [0.02 * ho, 0.017 * ho, 0.008], seg(l, 8), { steps: 7 }), tube(hard(SLOT.horn), head, [add(p, [0.03 * ho, 0.06 * ho, -0.01]), add(p, [0.012 * ho, 0.13 * ho, 0.05 * ho])], [0.015 * ho, 0.006], seg(l, 7)), tube(hard(SLOT.horn), head, [a, add(a, [-0.012 * ho, 0.085 * ho, 0.012])], [0.014 * ho, 0.006], seg(l, 7))]) }
  // feelers
  const f = S('antennae') * h
  if (s.antennae !== 'none') {
    const one = s.antennae === 'single', p = spot(one ? 0 : 0.36, 0.2, -0.015), q = one ? add(p, [0, 0.1 * f, 0.005]) : add(p, [0.045 * f, 0.1 * f, 0.03 * f]), t = one ? add(q, [0, 0.03, 0.0]) : add(q, [0.045 * f, 0.055 * f, 0.055 * f]), glow = s.antennae === 'glow' || (one && s.material === 'metal')
    const code = hard(s.material === 'metal' ? SLOT.second : SLOT.dark, s.material === 'metal' ? METAL : MATTE), tip = hard(glow ? SLOT.iris : s.antennae === 'ball' || one ? SLOT.second : SLOT.dark, glow ? GLOWS : GLOSS), r = (one || s.antennae === 'ball' || glow ? 0.03 : 0.016) * Math.sqrt(f)
    if (one) { const b = m.bone('feeler', head, p); m.piece((l) => [tube(code, b, [p, q], [0.011, 0.01], seg(l, 6)), orb(tip, b, t, [r, r, r], undefined, seg(l, 12))]); rig.chains.push({ bones: [b], side: 0, tip: t, soft: 0.7, heavy: 0, what: 'feeler' }) }
    else { const b = m.pair('feeler', head, p); m.twin((l) => [tube(code, b[0], [p, q, t], [0.011, 0.01, 0.009], seg(l, 6), { steps: 6 }), orb(tip, b[0], t, [r, r, r], undefined, seg(l, 10))]); rig.chains.push({ bones: [b[0]], side: 1, tip: t, soft: 0.7, heavy: 0, what: 'feeler' }, { bones: [b[1]], side: -1, tip: flip(t), soft: 0.7, heavy: 0, what: 'feeler' }) }
  }
  // tuft of hair
  if (s.tuft === 'hair' || s.tuft === 'feathers') {
    const k = S('tuft') * h, hair = s.tuft === 'hair', slot = s.extra.includes('tuftcolor') ? SLOT.second : SLOT.main, p = spot(0, hair ? 0.12 : 0, -0.012)
    m.piece((l) => (hair ? [[-0.62, 0.062, 0.05], [0.55, 0.066, 0.055], [-0.12, 0.092, 0.07], [0.2, 0.05, 0.085]] : [[-0.5, 0.07, -0.02], [0.5, 0.07, -0.02], [0, 0.1, 0.0]]).slice(0, l > 1 ? 3 : 4).map(([a, len, fwd]) => { const q = add(p, [Math.sin(a) * 0.028 * k, 0, -Math.abs(a) * 0.012]), up: V3 = [Math.sin(a) * len * 0.75 * k, len * k, fwd * 0.35 * k]; return tube(hard(slot), head, [q, add(q, up, 0.6), add(add(q, up), [Math.sin(a) * 0.022 * k, hair ? -0.012 * k : 0.004, fwd * 0.55 * k])], [0.027 * k, 0.021 * k, 0.003], seg(l, 9), { steps: l ? 4 : 8 }) }))
  }
  else if (s.tuft === 'mohawk' || s.tuft === 'mane') {
    const k = S('tuft') * h, mane = s.tuft === 'mane'; if (mane && !four) { const p = add(C, [0, -0.02, -hd * 0.3]); m.ball(head, p, [hw * 1.42 * k, hh * 1.46 * k, hd * 0.74], { k: 0.025 }); m.tone(SECOND, 'ball', add(p, [0, 0, -0.02]), [hw * 1.7 * k, hh * 1.75 * k, hd * 0.86]); m.tone(SECOND, 'ball', add(C, [0, 0, hd * 0.32]), [hw * 0.99, hh * 1.0, hd * 0.95], { carve: true, k: 0.03 }) }
    else if (mane) { // from a lock on the forehead over the crown and down the back of the neck
      const nb = m.at[rig.neck], H: V3 = [0, C[1] - hh * 0.2, C[2] - hd * 0.3], ax = norm(add(H, nb, -1)), back: V3 = [0, ax[2], -ax[1]], lump = (bone: number, p: V3, big: number) => { m.ball(bone, p, [0.05 * k * big, 0.078 * k * big, 0.074 * k * big], { k: 0.016 }); m.tone(SECOND, 'ball', add(p, [0, 0.008, 0]), [0.064 * k * big, 0.094 * k * big, 0.09 * k * big]) }
      for (let i = 0; i < 6; i++) { const a = -0.72 + i * 0.4, d: V3 = [0, Math.cos(a), -Math.sin(a)]; lump(head, add([0, C[1] + d[1] * hh * 0.88, C[2] + d[2] * hd * 0.9], d, 0.03 * k), i ? 1 : 0.72) }
      const nn = Math.max(2, Math.round(Math.hypot(H[1] - nb[1], H[2] - nb[2]) / (0.085 * k))); for (let i = 1; i <= nn; i++) { const t = i / (nn + 0.4), r = hh * 0.55 * (1 - t) + bh * 0.62 * t; lump(rig.neck, add([0, H[1] + (nb[1] - H[1]) * t, H[2] + (nb[2] - H[2]) * t], back, r + 0.012 * k), 1.04) }
    }
    else { const pts: V3[] = []; for (let i = 0; i < 5; i++) { const a = -0.55 + i * 0.34, d: V3 = [0, Math.cos(a), -Math.sin(a)]; pts.push(add([0, C[1] + d[1] * hh * 0.9, C[2] + d[2] * hd * 0.92], d, 0.028 * k)) } for (const p of pts) { m.ball(head, p, [0.034 * k, 0.06 * k, 0.052 * k], { k: 0.03 }); m.tone(SECOND, 'ball', add(p, [0, 0.012, 0]), [0.052 * k, 0.076 * k, 0.07 * k]) } }
  } else if (s.tuft === 'wool') { const k = h, p = spot(0, 0.12, 0); for (const [x, y, z, r] of [[0, 0.012, 0.055, 0.08], [0.085, -0.012, 0.02, 0.072], [-0.085, -0.012, 0.02, 0.072], [0.0, 0.01, -0.075, 0.088], [0.1, -0.05, -0.085, 0.08], [-0.1, -0.05, -0.085, 0.08]] as number[][]) { m.ball(head, add(p, [x * k, y * k, z * k]), [r * k, r * 0.86 * k, r * k], { k: 0.014 }); m.tone(SECOND, 'ball', add(p, [x * k, y * k + 0.008, z * k]), [r * 1.04 * k, r * 0.8 * k, r * 1.04 * k]) } }
  else if (s.tuft === 'leaf' || s.tuft === 'stem') { const k = S('tuft') * h, p = spot(0, 0, -0.015); if (s.tuft === 'stem') m.piece((l) => [tube(hard(SLOT.second), head, [p, add(p, [0.006, 0.055 * k, 0]), add(p, [0.036 * k, 0.1 * k, 0.01])], [0.036 * k, 0.024 * k, 0.027 * k], seg(l, 9), { steps: 6 })]); m.piece((l) => leaf(hard(SLOT.second), head, add(p, [0, s.tuft === 'stem' ? 0.03 * k : 0.012, 0]), k, l, s.tuft === 'stem' ? [1] : [1, -1])) }
  else if (s.tuft === 'flower') { const k = S('tuft') * h, p = spot(0.3, 0.3, 0); m.piece((l) => flower(hard(SLOT.accent), hard(SLOT.hat), head, p, 0.05 * k, l)) }
  // tails
  const rear = (x: number, y: number) => march(c.front, [x, y, -2], [0, 0, 1], 3)?.[2] ?? -bd
  const t = S('tail'), base: V3 = fish ? [0, by + 0.01, -bd * 0.95] : four ? [0, by + bh * 0.42, -bd * 0.98] : [0, by - bh * 0.42, rear(0, by - bh * 0.42)]
  const chain = (pts: V3[], r: number[], what: string, soft: number, o: Partial<Blob> = {}, color = -1, curl?: number[]) => { const b: number[] = []; for (let i = 0; i < pts.length - 1; i++) b.push(m.bone('tail' + i, i ? b[i - 1] : hips, pts[i])); for (let i = 0; i < pts.length - 1; i++) { m.limb(b[i], pts[i], pts[i + 1], [r[i], r[i + 1]], { k: i ? 0.05 : 0.04, ...o }); if (color >= 0) m.tone(color, 'limb', pts[i], [Math.max(0.045, r[i] * 1.3), Math.max(0.045, r[i + 1] * 1.3)], { to: pts[i + 1] }) } rig.chains.push({ bones: b, side: 0, tip: pts[pts.length - 1], soft, heavy: 0, what, curl }); return b }
  const P = (y: number, z: number): V3 => add(base, [0, y * t, z * t])
  if (s.tail === 'puff') { const b = m.bone('tail0', hips, base), q = P(0.02, -0.035), r = 0.062 * t; m.ball(b, q, [r, r, r], { k: 0.015 }); if (s.extra.includes('tailcolor')) m.tone(BELLY, 'ball', q, [r * 1.15, r * 1.15, r * 1.15]); rig.chains.push({ bones: [b], side: 0, tip: P(0.02, -0.1), soft: 0.4, heavy: 0, what: 'tail' }) }
  else if (s.tail === 'stub') { const b = m.bone('tail0', hips, base), q = P(0.05, -0.075); m.limb(b, add(base, [0, 0, 0.02]), q, [0.04 * t, 0.02 * t], { k: 0.03 }); rig.chains.push({ bones: [b], side: 0, tip: q, soft: 0.45, heavy: 0, what: 'tail' }) }
  else if (s.tail === 'cat') { chain([add(base, [0, 0, 0.02]), P(0.02, -0.1), P(0.05, -0.21), P(0.08, -0.32), P(0.11, -0.42)], [0.034, 0.03, 0.029, 0.028, 0.026].map((x) => x * Math.sqrt(t)), 'tail', 0.6, {}, -1, [0.12, 0.6, 0.55, -0.35]); if (s.extra.includes('tailtip')) m.tone(SECOND, 'ball', P(0.115, -0.44), [0.07, 0.07, 0.075]) }
  else if (s.tail === 'thin') { chain([add(base, [0, 0, 0.02]), P(-0.02, -0.1), P(0.02, -0.21), P(0.12, -0.27)], [0.017, 0.014, 0.012, 0.007].map((x) => x * Math.sqrt(t)), 'tail', 0.75, {}, ACCENT) }
  else if (s.tail === 'cow' || s.tail === 'horse') { const horse = s.tail === 'horse', b = chain(horse ? [add(base, [0, 0, 0.02]), P(0.02, -0.09), P(-0.09, -0.15), P(-0.23, -0.14)] : [add(base, [0, 0, 0.02]), P(-0.02, -0.06), P(-0.14, -0.085)], horse ? [0.03, 0.052, 0.058, 0.014] : [0.016, 0.014, 0.012], 'tail', 0.8, {}, horse ? SECOND : -1); if (!horse) { m.ball(b[1], P(-0.17, -0.088), [0.026, 0.045, 0.026], { k: 0.015 }); m.tone(SECOND, 'ball', P(-0.18, -0.088), [0.045, 0.05, 0.045]) } }
  else if (s.tail === 'bushy') { chain([add(base, [0, 0, 0.02]), P(0.0, -0.12), P(0.02, -0.25), P(0.05, -0.4)], [0.035, 0.078, 0.09, 0.02].map((x) => x * t), 'tail', 0.65, {}, -1, [0.35, 0.55, 0.5]); m.tone(BELLY, 'ball', P(0.05, -0.39), [0.12 * t, 0.12 * t, 0.085 * t]) }
  else if (s.tail === 'curl') { const p = P(0.02, -0.01), pts: V3[] = []; for (let i = 0; i <= 8; i++) { const a = i * 0.95, r = 0.026 * t; pts.push(add(p, [Math.sin(a) * r, (Math.cos(a) - 1) * -r, -0.012 - i * 0.0075 * t])) } const b = m.bone('tail0', hips, base); m.piece((l) => l > 1 ? [] : [tube(hard(SLOT.main), b, pts, pts.map((_, i) => 0.0125 * (1 - i * 0.055)), seg(l, 7), { steps: l ? 10 : 20 })]); rig.chains.push({ bones: [b], side: 0, tip: add(p, [0, 0, -0.08]), soft: 0.6, heavy: 0, what: 'tail' }) }
  else if (s.tail === 'lizard') { const b = four ? base : add(base, [0, -bh * 0.08, 0.05]), Q = (y: number, z: number): V3 => add(b, [0, y * t, z * t]), r = Math.min(bw, 0.2) * 0.62; chain([add(b, [0, 0, 0.04]), Q(-0.045, -0.12), Q(-0.07, -0.25), Q(-0.04, -0.37), Q(0.02, -0.46)], [r, r * 0.76, r * 0.5, r * 0.3, 0.012], 'tail', 0.35, { k: 0.07 }); m.tone(BELLY, 'limb', add(b, [0, -r * 0.8, 0.02]), [r * 0.62, r * 0.3], { to: Q(-0.12, -0.3) }); if (s.pattern === 'back') m.tone(PATTERN, 'limb', add(b, [0, r * 0.75, 0.05]), [r * 1.05, r * 0.7], { to: Q(0.06, -0.5) }) }
  else if (s.tail === 'bird') { const b = m.bone('tail0', hips, base); m.limb(b, add(base, [0, 0.0, 0.03]), P(0.06, -0.09), [0.055 * t, 0.034 * t], { k: 0.035, flat: 0.55, rot: [0, 0, 0] }); if (s.extra.includes('tailcolor')) m.tone(SECOND, 'ball', P(0.07, -0.1), [0.08, 0.06, 0.06]); rig.chains.push({ bones: [b], side: 0, tip: P(0.06, -0.12), soft: 0.35, heavy: 0, what: 'tail' }) }
  else if (s.tail === 'beaver') { const b = m.bone('tail0', hips, base); m.limb(b, add(base, [0, 0, 0.02]), P(-0.04, -0.22), [0.04 * t, 0.075 * t], { k: 0.03, flat: 0.3, rot: [0, 0, 0] }); m.tone(SECOND, 'limb', P(-0.02, -0.08), [0.09 * t, 0.12 * t], { to: P(-0.04, -0.24) }); rig.chains.push({ bones: [b], side: 0, tip: P(-0.04, -0.24), soft: 0.4, heavy: 0, what: 'tail' }) }
  else if (s.tail === 'stinger') { const b = m.bone('tail0', hips, base); m.piece((l) => [tube(hard(SLOT.dark, GLOSS), b, [add(base, [0, 0, 0.03]), P(-0.012, -0.045), P(-0.03, -0.1)], [0.028 * t, 0.018 * t, 0.002], seg(l, 9), { steps: 6 })]) }
  else if (s.tail === 'fish') {
    const b1 = m.bone('tail0', hips, [0, by, -bd * 0.45]), b2 = m.bone('tail1', b1, base); rig.chains.push({ bones: [b1, b2], side: 0, tip: P(0, -0.2), soft: 0.25, heavy: 0, what: 'fin' }); for (const b of m.blobs) if (b.form === 'limb' && b.bone === hips) b.bone = b1
    m.piece((l) => [sheet(hard(SLOT.second, WING), b2, base, curve([[-0.03, -0.045], [0.1, -0.12], [0.215, -0.2], [0.185, -0.07], [0.135, 0], [0.185, 0.08], [0.225, 0.22], [0.1, 0.13], [-0.03, 0.045]].map(([x, y]) => [x * t, y * t]), l ? 14 : 30), [0, Math.PI / 2, 0], 0.016, 0, undefined, 0.22 * t)])
  }
  // wings
  const w = S('wings')
  if (s.wings !== 'none') {
    const y = four ? by + bh * 0.72 : by + bh * 0.42, p: V3 = four ? [bw * 0.45, y, bd * 0.25] : [0.055, y, rear(0.07, y) + 0.015]
    if (s.wings === 'bat') { const q: V3 = add(p, [0.2 * w, 0.17 * w, -0.05 * w]), b = m.pair('wing', chest, p), t2 = m.pair('wingtip', b[0], q), tip = add(q, [0.2 * w, -0.06 * w, -0.05 * w]); m.twin((l) => batWing(hard(SLOT.accent, WING), hard(SLOT.main), b[0], t2[0], p, q, tip, w, l)); for (const i of [0, 1]) rig.wings.push({ bones: [b[i], t2[i]], side: i ? -1 : 1, kind: 'bat' }) }
    else if (s.wings === 'bee') for (const j of [0, 1]) { const r = (j ? 0.12 : 0.17) * w, b = m.pair('wing' + j, chest, add(p, [0, j ? -0.03 : 0.02, j ? 0.006 : 0])), o: [number, number][] = []; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; o.push([(Math.cos(a) + 1) * r * 0.72, Math.sin(a) * r * 0.5 * (0.75 + 0.35 * Math.cos(a))]) } m.twin((l) => [sheet(hard(SLOT.white, WING), b[0], m.at[b[0]], l ? o.filter((_, i) => i % 2 === 0) : o, [0, 0.5, j ? -0.25 : 0.5], 0.006, 0.01, undefined, r * 1.4)]); for (const i of [0, 1]) rig.wings.push({ bones: [b[i]], side: i ? -1 : 1, kind: 'bee' }) }
    else { // feathers
      const b = m.pair('wing', chest, p), q = add(p, [0.13 * w, 0.03 * w, -0.03]), t2 = m.pair('wingtip', b[0], q), row = (n: number, l0: number, slot: number, off: number, l: number) => Array.from({ length: n }, (_, i) => { const u = i / (n - 1), a = add(p, [0.03 + u * 0.2 * w, 0.03 * w + Math.sin(u * 2.4) * 0.045 * w + off, -0.02 - off * 0.3]), len = l0 * w * (0.75 + 0.5 * Math.sin(u * 2.6)), o: [number, number][] = []; for (let k = 0; k < 10; k++) { const g = k / 10 * Math.PI * 2; o.push([Math.sin(g) * 0.036 * w, -len * 0.5 + Math.cos(g) * len * 0.5]) } return sheet(hard(slot, WING), u < 0.45 ? b[0] : t2[0], a, l ? o.filter((_, k) => k % 2 === 0) : o, [0.15, 0, u * 0.95 - 0.12], 0.009, 0.006, undefined, len) })
      m.twin((l) => l > 1 ? row(4, 0.2, SLOT.white, 0, 1) : [...row(7, 0.21, SLOT.white, 0, l), ...row(6, 0.13, SLOT.white, 0.012, l), tube(hard(SLOT.white), b[0], [p, add(p, [0.09 * w, 0.075 * w, -0.012]), add(p, [0.24 * w, 0.055 * w, -0.02])], [0.024 * w, 0.028 * w, 0.012 * w], seg(l, 8), { bone2: t2[0] })]); for (const i of [0, 1]) rig.wings.push({ bones: [b[i], t2[i]], side: i ? -1 : 1, kind: 'bird' })
    }
  }
  // fins
  if (s.fins !== 'none') {
    const k = S('fins'), fin = (len: number, tall: number): [number, number][] => { const o: [number, number][] = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; o.push([Math.cos(a) * len * (0.8 + 0.2 * Math.sin(a)) - Math.max(0, Math.sin(a)) * len * 0.35, Math.max(-0.02, Math.sin(a) * tall)]) } return o }
    if (s.fins === 'fish' || s.fins === 'back') { const p = march(c.front, [0, 3, fish ? -0.02 : -bd * 0.3], [0, -1, 0], 4) ?? [0, by + bh, 0]; m.piece(() => [sheet(hard(SLOT.second, WING), chest, add(p, [0, -0.02, 0]), fin(0.13 * k, 0.12 * k), [0, Math.PI / 2, 0], 0.014, 0, undefined, 0.14)]); }
    if (s.fins === 'fish' || s.fins === 'side') { const p: V3 = fish ? [march(c.front, [2, by - 0.05, 0.08], [-1, 0, 0], 3)?.[0] ?? bw, by - 0.05, 0.08] : [hw * 0.95, C[1], C[2] - 0.03], b = m.pair('fin', chest, p); m.twin(() => [sheet(hard(SLOT.second, WING), b[0], add(p, [-0.015, 0, 0]), fin(0.07 * k, 0.14 * k), [-0.5, 0.35, -2.0], 0.012, 0.008, undefined, 0.14)]); for (const i of [0, 1]) rig.wings.push({ bones: [b[i]], side: i ? -1 : 1, kind: 'fin' }) }
  }
  // spikes along the back
  if (s.spikes === 'back' || s.spikes === 'plates') {
    const k = S('spikes'), line: [V3, V3, number][] = [], all = new Field(m.blobs), back = (from: V3, dir: V3, bone: number) => { const p = march(all, from, dir, 3); if (p) line.push([p, slope(all, p), bone]) }
    if (!c.noHead) for (const a of [0.15, 0.75]) back([0, C[1] + Math.cos(a) * 1.2, C[2] - Math.sin(a) * 1.2], [0, -Math.cos(a), Math.sin(a)], head)
    if (four) for (const z of [0.5, 0.05, -0.4, -0.8]) back([0, 3, bd * z], [0, -1, 0], z > 0 ? chest : hips); else for (const y of c.noHead ? [0.95, 0.5, 0.05, -0.4] : [0.55, 0.05, -0.4]) back([0, by + bh * y, -2], [0, 0, 1], y > 0.1 ? chest : hips)
    const tail = rig.chains.find((x) => x.what === 'tail'); if (tail && s.tail === 'lizard') for (let i = 0; i < tail.bones.length; i++) { const a = m.at[tail.bones[i]], b = m.at[tail.bones[i + 1]] ?? tail.tip, z = (a[2] + b[2]) / 2; back([0, (a[1] + b[1]) / 2 + 0.16, z], [0, -1, 0], tail.bones[i]) }
    m.piece((l) => line.map(([p, n, b], i) => { const r = (0.05 - 0.0035 * Math.abs(i - line.length * 0.4) * 1.2) * k; const x = s.spikes === 'plates' ? sheet(hard(SLOT.accent), b, add(p, n, -0.02), [[-0.6, 0], [-0.75, 0.55], [0, 1.55], [0.75, 0.55], [0.6, 0]].map(([x, y]) => [x * r, y * r * 1.15]) as any, [0, Math.PI / 2, 0], 0.013, 0) : tube(hard(SLOT.accent, HORN), b, [add(p, n, -0.015), add(add(p, n, r * 0.7), [0, 0, -r * 0.12]), add(add(p, n, r * 1.35), [0, 0, -r * 0.5])], [r * 0.52, r * 0.34, 0.003], seg(l, 8), { steps: 5 }); x.root = p; return x }))
  } else if (s.spikes === 'quills') { // a hedgehog's back
    const all = new Field(m.blobs), pts: [V3, V3][] = [], n = 190; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y), d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r], mid = i % 2 ? c.C : [0, by, 0] as V3, p = march(all, add(mid, d, 1.4), [-d[0], -d[1], -d[2]], 2.4); if (!p) continue; const q = slope(all, p); if (p[2] > (p[1] > c.C[1] - hh * 0.5 ? c.C[2] + hd * 0.1 : -bd * 0.05) || p[1] < by - bh * 0.6 || q[1] < -0.55) continue; pts.push([p, norm(add(q, [0, 0.15, -0.75]))]) }
    const k = S('spikes'); m.piece((l) => pts.filter((_, i) => l < 2 || i % 2 === 0).map(([p, q]) => ({ ...tube(hard(SLOT.horn, HORN), hips, [add(p, q, -0.012), add(p, q, 0.04 * k), add(p, q, 0.088 * k)], [0.017, 0.012, 0.002], l ? 4 : 5, { steps: 2 }), root: p })))
  } else if (s.spikes === 'needles') {
    const all = new Field(m.blobs), pts: [V3, V3][] = [], n = 84; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y), d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r]; if (y < -0.75) continue; const p = march(all, add([0, by + bh * 0.1, 0], d, 1.6), [-d[0], -d[1], -d[2]], 2.5); if (!p) continue; if (p[2] > 0 && Math.abs(p[0]) < c.gap + c.er * 1.8 && p[1] > c.low - 0.09 && p[1] < c.ey + c.er * 2) continue; pts.push([p, slope(all, p)]) }
    const k = S('spikes'); m.piece((l) => l > 1 ? [] : pts.map(([p, q]) => ({ ...tube(hard(SLOT.horn), hips, [add(p, q, -0.004), add(p, q, 0.034 * k)], [0.0055, 0.0008], 4), root: p })))
  } else if (s.spikes === 'shell') { // a hard back
    const z = four ? -0.02 : -bd * 0.35, q: V3 = four ? [0, by + bh * 0.25, z] : [0, by, z]; const r: V3 = four ? [bw * 1.18, bh * 1.15, bd * 1.05] : [bw * 1.05, bh * 1.05, bd * 0.95]; m.ball(four ? hips : chest, q, r, { k: 0.012, ...(four ? { cut: [-bh * 0.25, 0.02] as [number, number] } : {}) }); m.tone(SECOND, 'ball', four ? add(q, [0, bh * 0.55, 0]) : add(q, [0, 0, -bd * 0.5]), four ? [r[0] * 1.2, r[1] * 1.0, r[2] * 1.2] : [r[0] * 1.2, r[1] * 1.2, r[2] * 0.85])
  }
  // special tops
  if (s.extra.includes('cap')) { const y = by + bh * 0.72, R = bw * 1.62; m.ball(head, [0, y + 0.03, 0], [R, bh * 0.82, R * 0.98], { k: 0.03, cut: [-0.012, 0.06] }); m.tone(SECOND, 'ball', [0, y + 0.075, 0], [R * 1.2, bh * 0.9, R * 1.2], { cut: [-0.08, 0] }); rig.top = y + 0.03 + bh * 0.8 }
  if (s.extra.includes('tentacles')) for (let i = 0; i < 4; i++) {
    const a = 0.4 + i / 4 * Math.PI * 0.96, dx = Math.sin(a), dz = Math.cos(a), P = (out: number, y: number): V3 => [dx * out, y, dz * out], p0 = P(bw * 0.42, by - bh * 0.62), p1 = P(bw * 0.86, 0.13), p2 = P(bw * 1.24, 0.036), p3 = P(bw * 1.62, 0.06)
    m.both(() => { const b0 = m.pair('t' + i + 'a', hips, p0), b1 = m.pair('t' + i + 'b', b0[0], p1), b2 = m.pair('t' + i + 'c', b1[0], p2); m.limb(b0[0], p0, p1, [0.085, 0.064], { k: 0.035 }); m.limb(b1[0], p1, p2, [0.064, 0.046], { k: 0.035 }); m.limb(b2[0], p2, p3, [0.046, 0.018], { k: 0.035 }); m.tone(BELLY, 'limb', add(p1, [0, -0.05, 0]), [0.045, 0.03], { to: add(p3, [0, -0.04, 0]) }); for (const j of [0, 1]) rig.chains.push({ bones: [b0[j], b1[j], b2[j]], side: j ? -1 : 1, tip: j ? flip(p3) : p3, soft: 0.5, heavy: 0, what: 'tentacle' }) })
  }
  if (s.extra.includes('buttons')) m.piece((l) => [0.32, 0.02, -0.28].map((u) => { const y = by + bh * u, p = c.face(0, y); return orb(hard(SLOT.dark, GLOSS), y > by ? chest : hips, p, [0.019, 0.019, 0.013], undefined, seg(l, 10)) }))
  if (s.extra.includes('panel')) { const y = by + bh * 0.05, p = c.face(0, y); m.piece((l) => [slab(hard(SLOT.second, METAL), chest, add(p, [0, 0, -0.004]), [bw * 0.52, bh * 0.42, 0.012], undefined, 0.012, l ? 1 : 2), ...(l ? [] : [-1, 0, 1].map((i) => orb(hard([SLOT.accent, SLOT.iris, SLOT.hat][i + 1], GLOWS), chest, add(p, [i * bw * 0.27, 0.012, 0.01]), [0.017, 0.017, 0.01], undefined, 10))), slab(hard(SLOT.dark, GLOSS), chest, add(p, [0, -bh * 0.22, 0.008]), [bw * 0.36, 0.01, 0.005], undefined, 0.004, 1)]) }
  if (s.extra.includes('bolts')) m.twin((l) => [orb(hard(SLOT.second, METAL), head, [hw * 0.98, C[1], C[2]], [0.022, 0.05, 0.05], undefined, seg(l, 12))])
  if (s.extra.includes('gills')) m.twin((l) => [-0.4, 0, 0.4].map((a) => { const p: V3 = [hw * 0.86, C[1] + 0.02, C[2] - hd * 0.12]; return tube(hard(SLOT.accent), head, [p, add(p, [0.07, 0.03 + a * 0.1, -0.012]), add(p, [0.125, 0.05 + a * 0.24, -0.02])], [0.02, 0.018, 0.009], seg(l, 7), { steps: 6 }) }))
  if (s.extra.includes('fangs')) { const mo = rig.face.mouth, p = c.face(mo[2] * 0.62, mo[0] - 0.006); m.twin((l) => l > 1 ? [] : [tube(hard(SLOT.white, GLOSS), head, [add(p, [0, 0.012, -0.004]), add(p, [0.001, -0.034 * S('teeth'), 0.005])], [0.0125 * S('teeth'), 0.002], seg(l, 7))]) }
  if (s.extra.includes('tusks')) { const mo = rig.face.mouth, p = s.snout === 'trunk' ? c.face(0.088 * c.fs, c.low - 0.055) : c.face(mo[2] * 0.95, mo[0] - 0.008); m.twin((l) => l > 1 ? [] : [tube(hard(SLOT.white, GLOSS), head, s.snout === 'trunk' ? [add(p, [0, 0.012, -0.02]), add(p, [0.012, -0.022, 0.045]), add(p, [0.014, 0.006, 0.1])] : [add(p, [0, -0.012, -0.012]), add(p, [0.012, 0.008, 0.024]), add(p, [0.01, 0.052 * S('teeth'), 0.02])], [0.016 * S('teeth'), 0.013 * S('teeth'), 0.002], seg(l, 7), { steps: 5 })]) }
  if (s.extra.includes('whiskers')) { const y = c.low + 0.012; m.twin((l) => l ? [] : [0.16, -0.12].map((a) => { const p = c.face(0.075 * c.fs, y + a * 0.09); return tube(hard(SLOT.dark), head, [add(p, [0, 0, -0.004]), add(p, [0.06 * c.fs, a * 0.09, 0.012]), add(p, [0.125 * c.fs, a * 0.11, -0.012])], [0.0032, 0.0026, 0.001], 4) })) }
  // where things are worn
  const crownAt = c.noHead && s.extra.includes('cap') ? ([0, rig.top, 0] as V3) : spot(0, s.horns === 'unicorn' ? -0.45 : -0.02); rig.sockets.hat = { bone: head, at: crownAt }; rig.sockets.back = { bone: chest, at: four ? [0, by + bh, 0] : [0, by + bh * 0.3, -bd] }; rig.sockets.face = { bone: head, at: c.face(0, c.ey) }; rig.sockets.mouth = { bone: head, at: c.face(0, rig.face.mouth[3] ? rig.face.mouth[0] : c.low) }; rig.sockets.neck = { bone: rig.neck || chest, at: c.noHead ? [0, by - bh * 0.35, 0] : [0, C[1] - hh * 0.86, four ? C[2] - hd * 0.4 : 0] }
  hats(m, s, c, crownAt)
}
function leaf(code: V3, bone: number, at: V3, k: number, level: number, sides: number[]): Piece[] {
  const o: [number, number][] = [], n = level ? 8 : 16; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, u = Math.cos(a) * 0.5 + 0.5; o.push([Math.sin(a) * 0.042 * k * (0.4 + 0.9 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.6), u * 0.15 * k]) }
  return sides.map((s) => sheet(code, bone, at, o, [0.35, 0, -s * 0.95], 0.008, 0.014, undefined, 0.15 * k))
}
function flower(petal: V3, core: V3, bone: number, at: V3, r: number, level: number): Piece[] {
  const n = norm([at[0], 0.6, 0.6]), ax = Math.asin(-n[1]) , ay = Math.atan2(n[0], n[2]), out: Piece[] = []
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, d = turn([Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 0.004], [ax, ay, 0]); out.push(orb(petal, bone, add(at, d), [r * 0.56, r * 0.56, r * 0.22], [ax, ay, 0], seg(level, 9))) }
  out.push(orb(core, bone, add(at, n, 0.008), [r * 0.42, r * 0.42, r * 0.36], [ax, ay, 0], seg(level, 9))); return out
}
/** A leathery wing: three fingers with skin stretched between them. */
function batWing(skin: V3, arm: V3, b0: number, b1: number, p: V3, q: V3, tip: V3, w: number, level: number): Piece[] {
  const f2 = add(q, [0.1 * w, -0.2 * w, -0.03 * w]), f3 = add(q, [-0.03 * w, -0.24 * w, -0.005]), root = add(p, [0.01, -0.13 * w, 0.01]), dip = (a: V3, b: V3): V3 => { const c: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; return add(c, [(q[0] - c[0]) * 0.3, (q[1] - c[1]) * 0.3, (q[2] - c[2]) * 0.3 - 0.01]) }
  const edge = [p, q, tip, dip(tip, f2), f2, dip(f2, f3), f3, dip(f3, root), root], on = [0, 0, 1, 1, 1, 1, 1, 0.5, 0], out: Piece = { pos: [], nor: [], uv: [], idx: [], code: skin, bone: b0, bone2: b1, mix: [] }
  // A fan from the wrist, on both sides.
  for (const s of [1, -1]) { const base = out.pos.length / 3, put = (v: V3, u: number, mx: number, n: V3) => { out.pos.push(...add(v, n, 0.004)); out.nor.push(...n); out.uv.push(u, 0); out.mix!.push(mx) }, n: V3 = norm([0.12, 0.1, s]); put(q, 0.2, 0, n); edge.forEach((v, i) => put(v, i === 0 || i === 1 ? 0.2 : 1, on[i], n)); for (let i = 2; i < edge.length; i++) s > 0 ? out.idx.push(base, base + i + 1, base + i) : out.idx.push(base, base + i, base + i + 1); s > 0 ? out.idx.push(base, base + 1, base + edge.length) : out.idx.push(base, base + edge.length, base + 1) }
  if (level > 1) return [out]
  return [out, tube(arm, b0, [p, add(p, [0.09 * w, 0.12 * w, -0.01]), q], [0.026 * w, 0.021 * w, 0.017 * w], seg(level, 8), { steps: 6 }), ...[tip, f2, f3].map((t) => tube(arm, b1, [q, add([(q[0] + t[0]) / 2, (q[1] + t[1]) / 2, (q[2] + t[2]) / 2], [0.012, 0.012, 0]), t], [0.013 * w, 0.01 * w, 0.004], seg(level, 6), { steps: 5 })), tube(hard(SLOT.horn, HORN), b0, [q, add(q, [0.0, 0.05 * w, 0.012])], [0.012 * w, 0.002], 6)]
}
/** Hats and other things to wear. They are part of the creature, so they cost nothing extra to draw. */
function hats(m: Maker, s: Look, c: Top, at: V3) {
  if (s.hat === 'none') return
  const { hw, hd, S, head, C } = c, k = Math.min(hw, 0.36) / 0.265 * S('hat'), A = hard(SLOT.hat), B = hard(SLOT.hat2), gold = hard(SLOT.hat, METAL), y = (d: number): V3 => add(at, [0, d * k, 0]), n = (l: number, x = 26) => seg(l, x)
  if (s.hat === 'crown') m.piece((l) => [lathe(gold, head, y(-0.045), [[0.098 * k, 0.095 * k], [0.104 * k, 0.099 * k], [0.108 * k, 0.095 * k], [0.1 * k, 0.012 * k], [0.106 * k, 0.0], [0.104 * k, -0.022 * k]], undefined, n(l, 40), (a, i) => i < 3 ? Math.abs(((a / (Math.PI * 2) * 6) % 1) - 0.5) * 2 * 0.075 * k - 0.03 * k : 0), lathe(gold, head, y(-0.045), [[0.1 * k, -0.02 * k], [0.09 * k, 0.012 * k], [0.099 * k, 0.095 * k]], undefined, n(l, 40), (a, i) => i > 1 ? Math.abs(((a / (Math.PI * 2) * 6) % 1) - 0.5) * 2 * 0.075 * k - 0.03 * k : 0), ...(l > 1 ? [] : Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return orb(gold, head, add(y(-0.045), [Math.cos(a) * 0.106 * k, 0.146 * k, Math.sin(a) * 0.106 * k]), [0.013 * k, 0.013 * k, 0.013 * k], undefined, 8) })), ...(l > 1 ? [] : [0, 1, 2, 3, 4, 5].map((i) => { const a = (i + 0.5) / 6 * Math.PI * 2; return orb(hard(SLOT.hat2, GLOSS), head, add(y(-0.045), [Math.cos(a) * 0.105 * k, 0.03 * k, Math.sin(a) * 0.105 * k]), [0.014 * k, 0.017 * k, 0.014 * k], undefined, 8) }))])
  else if (s.hat === 'party') m.piece((l) => [lathe(A, head, y(-0.04), [[0.002, 0.27 * k], [0.05 * k, 0.15 * k], [0.095 * k, 0.03 * k], [0.092 * k, 0.024 * k]], undefined, n(l)), orb(B, head, y(0.235), [0.036 * k, 0.036 * k, 0.036 * k], undefined, n(l, 14)), ...[0.045, 0.115].map((h) => lathe(B, head, y(h - 0.04), [[(0.1055 - h * 0.38) * k, h * 0 + 0.018 * k], [(0.112 - h * 0.38) * k, 0]], undefined, n(l)))])
  else if (s.hat === 'top') m.piece((l) => [lathe(A, head, y(-0.03), [[0.001, 0.175 * k], [0.088 * k, 0.175 * k], [0.097 * k, 0.168 * k], [0.086 * k, 0.02 * k], [0.142 * k, 0.012 * k], [0.15 * k, 0.004 * k], [0.142 * k, -0.004 * k], [0.08 * k, -0.004 * k]], undefined, n(l)), lathe(B, head, y(-0.03), [[0.0895 * k, 0.062 * k], [0.0905 * k, 0.058 * k], [0.0885 * k, 0.022 * k], [0.086 * k, 0.018 * k]], undefined, n(l))])
  else if (s.hat === 'wizard') m.piece((l) => [tube(A, head, [y(-0.02), y(0.1), add(y(0.21), [0.012 * k, 0, -0.03 * k]), add(y(0.275), [0.05 * k, 0, -0.085 * k])], [0.105 * k, 0.066 * k, 0.03 * k, 0.006], n(l, 20), { steps: 10 }), lathe(A, head, y(-0.03), [[0.1 * k, 0.018 * k], [0.19 * k, 0.002 * k], [0.197 * k, -0.005 * k], [0.188 * k, -0.01 * k], [0.08 * k, -0.006 * k]], undefined, n(l, 30), (a, i) => i > 0 && i < 4 ? Math.sin(a * 2) * 0.012 * k : 0), lathe(B, head, y(-0.01), [[0.093 * k, 0.03 * k], [0.106 * k, 0.026 * k], [0.111 * k, 0.0]], undefined, n(l))])
  else if (s.hat === 'cap') m.piece((l) => [orb(A, head, y(-0.1), [0.185 * k, 0.15 * k, 0.185 * k], [-0.1, 0, 0], n(l, 26), 0.52), sheet(B, head, add(y(-0.088), [0, 0, 0.125 * k]), Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2; return [Math.cos(a) * 0.14 * k, (Math.sin(a) + 1) * 0.085 * k * (Math.sin(a) > 0 ? 1.2 : 0.8)] as [number, number] }), [1.42, 0, 0], 0.009, -0.022), orb(B, head, y(0.052), [0.017 * k, 0.011 * k, 0.017 * k], undefined, 8)])
  else if (s.hat === 'beanie') m.piece((l) => [orb(A, head, y(-0.1), [0.186 * k, 0.185 * k, 0.186 * k], undefined, n(l, 26), 0.5), lathe(B, head, y(-0.1), [[0.182 * k, 0.045 * k], [0.198 * k, 0.034 * k], [0.202 * k, 0.0], [0.194 * k, -0.026 * k]], undefined, n(l, 30)), orb(B, head, y(0.105), [0.046 * k, 0.046 * k, 0.046 * k], undefined, n(l, 14))])
  else if (s.hat === 'cowboy') m.piece((l) => [lathe(A, head, y(-0.03), [[0.001, 0.105 * k], [0.055 * k, 0.125 * k], [0.092 * k, 0.115 * k], [0.108 * k, 0.06 * k], [0.12 * k, 0.012 * k], [0.225 * k, 0.012 * k], [0.234 * k, 0.004 * k], [0.22 * k, -0.002], [0.09 * k, -0.002]], undefined, n(l, 34), (a, i) => i > 4 && i < 8 ? (Math.cos(a * 2) * 0.5 + 0.5) * 0.062 * k : 0), lathe(B, head, y(-0.03), [[0.117 * k, 0.04 * k], [0.124 * k, 0.036 * k], [0.127 * k, 0.012 * k]], undefined, n(l))])
  else if (s.hat === 'viking') { m.piece((l) => [orb(hard(SLOT.hat2, METAL), head, y(-0.06), [0.145 * k, 0.14 * k, 0.145 * k], undefined, n(l, 24), 0.5), lathe(gold, head, y(-0.06), [[0.146 * k, 0.03 * k], [0.154 * k, 0.024 * k], [0.156 * k, -0.004], [0.148 * k, -0.012 * k]], undefined, n(l))]); m.twin((l) => [tube(hard(SLOT.horn, HORN), head, [add(y(-0.01), [0.125 * k, 0, 0]), add(y(0.01), [0.2 * k, 0, 0]), add(y(0.1), [0.235 * k, 0, 0.01])], [0.036 * k, 0.027 * k, 0.004], n(l, 11), { steps: 8 })]) }
  else if (s.hat === 'halo') m.piece((l) => [ringPiece(hard(SLOT.hat, GLOWS), head, y(0.075), 0.095 * k, 0.012 * k, n(l, 28), l ? 5 : 8)])
  else if (s.hat === 'bow') m.piece((l) => { const p = add(at, [0.1 * k, -0.02 * k, 0.05 * k]); return [orb(hard(SLOT.hat), head, add(p, [0.05 * k, 0.012 * k, 0]), [0.05 * k, 0.038 * k, 0.022 * k], [0, 0, 0.35], n(l, 14)), orb(hard(SLOT.hat), head, add(p, [-0.045 * k, 0.03 * k, 0]), [0.05 * k, 0.038 * k, 0.022 * k], [0, 0, -0.55], n(l, 14)), orb(hard(SLOT.hat2), head, add(p, [0, 0.016 * k, 0.012 * k]), [0.018 * k, 0.02 * k, 0.018 * k], undefined, n(l, 10))] })
  else if (s.hat === 'flower') m.piece((l) => flower(A, B, head, add(at, [0.1 * k, -0.02 * k, 0.06 * k]), 0.045 * k, l))
  else if (s.hat === 'chef') m.piece((l) => [lathe(hard(SLOT.white), head, y(-0.045), [[0.103 * k, 0.075 * k], [0.108 * k, 0.07 * k], [0.106 * k, 0.0]], undefined, n(l)), ...[0, 1, 2, 3, 4].map((i) => { const a = i / 5 * Math.PI * 2; return orb(hard(SLOT.white), head, add(y(0.07), [Math.cos(a) * 0.06 * k, 0, Math.sin(a) * 0.06 * k]), [0.073 * k, 0.062 * k, 0.073 * k], undefined, n(l, 13)) }), orb(hard(SLOT.white), head, y(0.1), [0.08 * k, 0.05 * k, 0.08 * k], undefined, n(l, 13))])
  else if (s.hat === 'helmet') m.piece((l) => [orb(hard(SLOT.hat, METAL), head, add(C, [0, 0.01, -0.012]), [hw * 1.12, c.hh * 1.14, hd * 1.13], undefined, n(l, 28), 0.44), tube(hard(SLOT.hat2), head, [add(at, [0, 0.012, hd * 0.55]), add(at, [0, 0.055 * k, 0.02]), add(at, [0, 0.03, -hd * 0.75])], [0.018, 0.03, 0.02], n(l, 8), { flat: 0.5, steps: 8 })])
  else if (s.hat === 'headphones') { m.twin((l) => [orb(A, head, [hw * 1.0, C[1] + 0.01, C[2]], [0.034 * k, 0.062 * k, 0.062 * k], undefined, n(l, 16)), orb(B, head, [hw * 1.0 + 0.02 * k, C[1] + 0.01, C[2]], [0.024 * k, 0.04 * k, 0.04 * k], undefined, n(l, 14))]); m.piece((l) => [tube(A, head, Array.from({ length: 9 }, (_, i) => { const a = -1.45 + i / 8 * 2.9; return [Math.sin(a) * hw * 1.04, C[1] + Math.cos(a) * c.hh * 1.09, C[2]] as V3 }), Array(9).fill(0.016 * k), n(l, 8), { steps: l ? 10 : 22 })]) }
}
function ringPiece(code: V3, bone: number, at: V3, R: number, r: number, seg: number, tubeSeg: number): Piece { const p: Piece = { pos: [], nor: [], uv: [], idx: [], code, bone }; for (let i = 0; i <= seg; i++) for (let j = 0; j <= tubeSeg; j++) { const a = i / seg * Math.PI * 2, b = j / tubeSeg * Math.PI * 2, x = Math.cos(b), y = Math.sin(b); p.pos.push(at[0] + Math.cos(a) * (R + r * x), at[1] + r * y, at[2] + Math.sin(a) * (R + r * x)); p.nor.push(Math.cos(a) * x, y, Math.sin(a) * x); p.uv.push(0, 0) } const w = tubeSeg + 1; for (let i = 0; i < seg; i++) for (let j = 0; j < tubeSeg; j++) { const a = i * w + j; p.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) } return p }

/** Stripes, spots and patches: how far inside the pattern a point of the skin is. */
function patterns(m: Maker, s: Look, c: { low: number; by: number; bh: number; bw: number; bd: number; C: V3; hw: number; hh: number; hd: number; gap: number; ey: number; er: number; top: number; four: boolean; noHead: boolean; face: (x: number, y: number) => V3 }): Shape['pattern'] {
  const { C, hw, hh, hd, four, by, bh } = c, k = s.sizes.pattern ?? 1, o = s.seed * 1.37
  if (s.pattern === 'eyes' || s.extra.includes('eyepatch')) m.both(() => { const p = c.face(c.gap * 1.02, c.ey - c.er * 0.12); m.tone(SECOND, 'ball', add(p, [c.er * 0.12, -c.er * 0.22, 0]), [c.er * 1.62, c.er * 2.05, 0.09], { rot: [0, 0, 0.42] }) })
  if (s.extra.includes('band')) { m.tone(SECOND, 'limb', [0, by + bh * 0.62, 0], [c.bw * 1.5, c.bw * 1.5], { to: [0.001, by + bh * 0.6, 0], cut: [-0.1, 0] }) }
  if (s.pattern === 'stripes' || s.pattern === 'rings') {
    // Bands around the body, broken into claw marks on the cheeks and brow; rings go all the way round.
    const rings = s.pattern === 'rings', n = (rings ? 0.19 : 0.105) * k
    return (x, y, z, nx) => {
      const head = !c.noHead && y > C[1] - hh * 0.86 && z > C[2] - hd * 1.35; if (rings) { const u = four ? z : y, w = Math.abs(((u / n + 0.3) % 1 + 1) % 1 - 0.5); return (0.25 - w) * n * 1.0 * (head && !c.noHead ? 0 : 1) - (head ? 0.1 : 0) }
      if (head) { // three marks on the forehead and two on each cheek
        const X = Math.abs(x), top = y - (C[1] + hh * 0.42); let v = -1; if (z > C[2] - hd * 0.3 || y > C[1] + hh * 0.5) for (const i of [0, 1]) { const px = i * hw * 0.3; v = Math.max(v, 0.017 * k * (1 - Math.max(0, -top) / 0.05) - Math.abs(X - px) * 0.9) } if (top < -0.05) v = -1
        for (const i of [0, 1]) { const yy = C[1] - hh * (0.08 + i * 0.34), t = (X - hw * 0.72) / (hw * 0.35); if (t > 0) v = Math.max(v, 0.019 * k * Math.min(1, t * 1.4) - Math.abs(y - yy + t * 0.012)) } return v }
      const u = four ? z : y, w = four ? y - by : x, wob = Math.sin(w * 19 + o) * 0.012 + Math.abs(nx) * 0.004, a = Math.abs(((u + wob) / n + 100.25) % 1 - 0.5), side = four ? Math.min(1, Math.max(0, (y - by + bh * 0.45) / (bh * 0.9))) : Math.min(1, Math.max(0, (Math.atan2(Math.abs(x), z) - 0.75) / 0.9)); return (0.24 * side - a) * n * 0.8 - (side <= 0 ? 0.05 : 0)
    }
  }
  if (s.pattern === 'spots' || s.pattern === 'dots') {
    // Points spread evenly over a ball around the middle, then carried out to the skin.
    const dots = s.pattern === 'dots', n = Math.round((dots ? 26 : 34) / k), pts: [number, number, number, number][] = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + o, r = Math.sqrt(1 - y * y); pts.push([Math.cos(a) * r, y, Math.sin(a) * r, 0.75 + 0.5 * Math.abs(Math.sin(i * 12.9 + o))]) }
    const mid: V3 = [0, c.top * (dots ? 0.62 : 0.52), four ? 0.06 : 0], rad = (dots ? 0.044 : 0.034) * k
    return (x, y, z) => { const dx = x - mid[0], dy = y - mid[1], dz = z - mid[2], l = Math.hypot(dx, dy, dz) || 1; let v = -1; for (const p of pts) { const q = Math.hypot(dx / l - p[0], dy / l - p[1], dz / l - p[2]) * l; v = Math.max(v, rad * p[3] - q) } const face = z > C[2] + hd * 0.35 && Math.abs(x) < hw * 0.8 && y > C[1] - hh * 0.8 && y < C[1] + hh * 0.42; const fx = x / (c.gap + c.er * 1.7), fy = (y - (c.ey + c.low) / 2) / ((c.ey - c.low) / 2 + c.er * 1.7); return face && !dots ? Math.min(v, -0.02) : dots && z > 0 ? Math.min(v, (Math.hypot(fx, fy) - 1) * c.er * 1.5) : v }
  }
  if (s.pattern === 'moss') return (x, y, z, _nx, ny) => { const n = noise3(x * 6 + o, y * 6, z * 6 + 2) * 0.5 + noise3(x * 15, y * 15 + o, z * 15) * 0.25; return (ny - 0.62 + n) * 0.09 }
  if (s.pattern === 'patches') return (x, y, z) => { const q = 5.2 / k, n = noise3(x * q + o + 3.1, y * q * 0.9 + 1.7 + o * 2, z * q * 0.9 + 5.3), e = noise3(x * 11 + 9, y * 11, z * 11 + o) * 0.12; const face = Math.max(0, 1 - Math.hypot(x / hw, (y - C[1] + hh * 0.2) / hh) * 0.9) * (z > C[2] ? 1 : 0); return (n + e - 0.13 - face * 0.55) * 0.11 }
  if (s.pattern === 'mask') { m.tone(PATTERN, 'ball', [0, C[1] + hh * 0.75, C[2]], [hw * 1.4, hh * 1.05, hd * 1.4]); m.tone(PATTERN, 'ball', [0, C[1] + hh * 0.2, C[2] + hd * 1.1], [hw * 0.12, hh * 0.9, hd * 0.6]) }
  if (s.pattern === 'seeds') { const all = new Field(m.blobs); m.piece((l) => l > 1 ? [] : Array.from({ length: 34 }, (_, i): Piece | null => { const y = 0.92 - 1.75 * (i + 0.5) / 34, a = i * 2.39996, r = Math.sqrt(1 - y * y), d: V3 = [Math.cos(a) * r, y, Math.sin(a) * r], p = march(all, add([0, by, 0], d, 1.4), [-d[0], -d[1], -d[2]], 2.4); if (!p || p[2] > 0 && Math.abs(p[0]) < c.gap + c.er * 1.5 && p[1] > C[1] - hh * 0.5 && p[1] < c.ey + c.er * 1.6) return null; const n = slope(all, p); return { ...orb([HARD, SLOT.horn, GLOSS], 0, add(p, n, -0.001), [0.0085, 0.0045, 0.014], [Math.PI / 2 - Math.asin(n[1]) - Math.PI / 2, Math.atan2(n[0], n[2]), 0], 7), root: p } }).filter((x): x is Piece => !!x)) }
  if (s.extra.includes('darkhead')) { m.tone(SECOND, 'ball', [0, C[1], C[2] + hd * 1.15], [hw * 0.98, hh * 1.25, hd * 0.8]); m.tone(SECOND, 'box', [0, by + bh, 0], [0.009, bh, c.bd * 1.2], { round: 0.002 }); m.tone(BELLY, 'ball', [0, C[1] - hh * 0.12, C[2] + hd * 1.05], [hw * 0.74, hh * 0.72, hd * 0.6]) }
  if (s.extra.includes('bandit')) m.both(() => m.tone(SECOND, 'limb', [0, c.ey - c.er * 0.1, C[2] + hd], [c.er * 1.0, c.er * 1.5], { to: [hw * 0.95, c.ey - c.er * 0.9, C[2] + hd * 0.4] }))
  if (s.extra.includes('ringtail')) for (const y of [0.09, 0.2, 0.31, 0.41]) m.tone(SECOND, 'box', [0, by, -c.bd - y * (s.sizes.tail ?? 1)], [0.2, 0.4, 0.026], { round: 0.005 })
  if (s.pattern === 'cap') m.tone(PATTERN, 'ball', [0, C[1] + hh * 0.85, C[2] - hd * 0.25], [hw * 1.2, hh * 0.82, hd * 1.3])
  if (s.pattern === 'back') { if (four) m.tone(PATTERN, 'ball', [0, by + bh * 1.1, -0.02], [c.bw * 1.05, bh * 0.95, c.bd * 1.25]); else m.tone(PATTERN, 'ball', [0, c.top * 0.55, -c.bd * 1.05], [c.bw * 1.35, c.top * 0.72, c.bd * 0.98], { k: 0.04 }) }
  return undefined
}

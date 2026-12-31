// What places leave on him for a while: wet clothes that drip and dry, mud on his boots or all over him, soles that smoke from hot coals, and the
// prints of all that behind him. To be looked at and nothing else: no rule knows of it. Whoever never gets wet or dirty costs nothing, for only
// then his materials get the lines that draw it; until their shader is there he goes on as he is. It is one of his habits (traces), so one word turns it off.
import { Color, Vector3, Vector4, type Material, type SkinnedMesh } from 'three'
import { clamp, fxRng, smooth } from '../../core/math'
import { hook, type Hook } from '../../gpu/shader'
import { puddleAt } from '../../kit/grip'
import type { Entity } from '../../core/entity'
import type { Character } from '../character'
import type { Cue } from './cue'
import type { Limbs } from './limbs'
import { B, type BodyPose, type Build } from './pose'
import { moves } from './trail'

/** Seconds until he is dry again, and until the last mud has fallen off; and seconds that his soles smoke. */
const DRIES = 26, CRUMBLES = 55, SMOKES = 2.6
/** What sticks to his soles, how it looks on the ground (paint is multiplied with what it lies on), how much of it is left there with each step, and for how many seconds one sees it. */
const SOLES = { wet: ['#565b60', 0.045, 7], mud: ['', 0.055, 26], oil: ['#2b2730', 0.05, 24], soot: ['#4a4340', 0.12, 14] } as const
type Sole = keyof typeof SOLES
/** Where a print of water is not to be seen. */
const DRINKS = /grass|leaves|snow|carpet|sand|mud|gravel|dirt/
/** uSoil: heights over his soles up to which he is wet and muddy, and how much; over his boots mud is only splashes. uTall turns a corner of the skin into its height when he stands at rest. */
const SOILED: Omit<Hook, 'uniforms'> = {
  name: 'soiled', vary: 'tall: f32', vertex: 'v.tall = dot(m.uTall, vec4f(in.position, 1.0));', defs: '#include noise', worn: `
  if (m.uSoil.y + m.uSoil.w > 0.0) {
    let rag = noise2(vec2f(v.tall * 7.0 + v.uv.x * 19.0, v.uv.y * 27.0)); let fine = noise2(vec2f(v.tall * 31.0 - v.uv.y * 53.0, v.uv.x * 71.0));
    var wet = m.uSoil.y * smoothstep(m.uSoil.x + 0.03, m.uSoil.x - 0.1, v.tall + 0.12 * (rag - 0.5)); let cloth = mix(1.0, 0.4, smoothstep(m.uNeck - 0.03, m.uNeck + 0.03, v.tall));
    wet *= smoothstep(m.uSea - 0.02, m.uSea + 0.08, spot.at.y); // cloth is dark and shines where air lies on the water in it: under the surface it has its own colours
    s.albedo *= mix(vec3f(1.0), mix(vec3f(0.36), sqrt(max(s.albedo, vec3f(0.0))), 0.35), wet * cloth); s.rough = mix(s.rough, min(s.rough, 0.27), 0.85 * wet); s.sheen *= 1.0 - wet;
    let much = m.uSoil.w * smoothstep(m.uSoil.z + 0.04, m.uSoil.z - 0.16, v.tall + 0.22 * (rag - 0.5)) * mix(1.0, 0.52, smoothstep(0.35, 0.75, v.tall)) * mix(0.8, 1.0, cloth); let mud = smoothstep(1.04 - much, 1.22 - much, 0.62 * rag + 0.38 * fine + 0.24 * much);
    s.albedo = mix(s.albedo, m.uMud * (0.75 + 0.5 * fine), mud); s.rough = mix(s.rough, mix(0.78, 0.4, wet), mud); s.metal *= 1.0 - mud;
  }`,
}

export class Traces {
  /** So wet he is, up to so many metres over his soles; and the same of mud. Metres of his own size. */ private wet = 0; private line = 0; private mud = 0; private high = 0
  /** What is on his soles, and how much; and seconds that they smoke. */ private on?: Sole; private much = 0; private burns = 0; private puffs = 0
  /** Seconds since he came out of the water, and until the next drop. */ private out = 9; private drop = 0
  private readonly soil = { value: new Vector4() }; private readonly dirt = { value: new Color('#5d4029') }; private readonly sea = { value: -1e4 }; private readonly own: Hook; private readonly known = new WeakSet<Material>(); private wears = 0
  /** Which foot was down on the last picture. */ private readonly down = [true, true]
  constructor(private readonly c: Character, private readonly body: Build, private readonly limbs: Limbs) {
    this.own = { ...SOILED, uniforms: { uSoil: this.soil, uTall: { value: body.tall }, uMud: this.dirt, /** How high the water stands that he is in. */ uSea: this.sea, uNeck: { value: 0.98 * body.size.shoulder + 0.02 } } }
  }
  /** On every picture near the camera, when he has been drawn. */
  frame(p: BodyPose, q: Cue, dt: number) {
    const { c } = this, { g } = c, k = p.at[5] || 1, swims = q.on === 'water', feet = p.at[13], wades = q.on === 'ground' ? q.wet / k : 0
    const lies = q.on === 'ground' || q.on === 'down' ? puddleAt(g, c.pos) : undefined, low = q.on === 'down' || /slide|roll|crawl|crouch|belly|knees/.test(q.body.name)
    // In: at once. Out: it runs down him, and dries from the top.
    const water = swims || wades > 0.03 && lies?.kind !== 'mud' && lies?.kind !== 'glue'
    if (water) {
      const top = q.water ? q.water.bed + q.water.depth : c.pos.y + q.wet, head = p.at[1] * p.P[B.head * 3] + k * p.P[B.head * 3 + 1] + feet, up = swims ? top > head + 0.12 * k ? 1.3 * this.body.size.shoulder : 0.97 * this.body.size.shoulder : wades + 0.05
      this.line = Math.max(this.line, up); this.wet = 1; this.out = 0; this.put('wet', 1); if (this.mud) { this.mud = Math.max(0, this.mud - dt * (swims ? 1.6 : 0.5)); if (!this.mud) this.high = 0 }
    } else {
      this.out += dt; const quick = 1 + 0.12 * Math.hypot(q.vel.x + q.wind.x, q.vel.z + q.wind.z); this.wet = Math.max(0, this.wet - dt * quick / DRIES); if (!this.wet) this.line = 0; else this.line = Math.max(0.1, this.line - 0.012 * dt * quick)
      this.mud = Math.max(0, this.mud - dt / CRUMBLES); this.high = this.mud ? Math.max(Math.min(this.high, 0.3), this.high - 0.03 * dt) : 0
    }
    if (q.on === 'ground' || q.on === 'down') {
      if (lies && lies.kind === 'mud') { const up = low ? 1.3 * this.body.size.shoulder : clamp(0.24 + 0.05 * Math.hypot(q.vel.x, q.vel.z), 0.24, 0.55); this.high = Math.max(this.high, up * this.body.size.hip / 0.932); this.mud = Math.min(1, this.mud + dt * (low ? 2.5 : 1.2)); this.dirt.value.copy(lies.hue); this.put('mud', 1) }
      else if (lies && lies.kind === 'oil') this.put('oil', 1); else if (lies && lies.kind === 'water') { this.put('wet', 1); this.wet = Math.max(this.wet, 0.8); this.line = Math.max(this.line, low ? 1 : 0.12) }
      else if (q.floor.host && 'is' in q.floor.host && (q.floor.host as Entity).is('hot')) { this.burns = SMOKES; this.put('soot', 1) }
    }
    this.sea.value = water && q.water ? q.water.bed + q.water.depth : -1e4; const { soil } = this, { value: s } = soil; s.set(this.line, smooth(0, 0.35, this.wet), this.high, this.mud); if (s.y + s.w > 0) this.paint()
    if (g.render?.quality.name !== 'low') this.prints(q); this.drips(p, dt); this.smokes(p, dt)
  }
  private put(what: Sole, much: number) { this.on = what; this.much = much }
  /** Gives his materials, which are his own, the lines that draw it; and now and then those of what he has put on since. */
  private paint() {
    const { c } = this; if (this.wears++ % 30 || c.g.render?.quality.name === 'low') return
    c.model.traverse((o) => { const m = o as SkinnedMesh, x = m.material as Material & { isMeshStandardMaterial?: boolean }; if (m.isSkinnedMesh && x?.isMeshStandardMaterial && !this.known.has(x)) { this.known.add(x); hook(x, this.own) } })
  }
  /** A print where a foot has just come down, for as long as there is something on its sole. */
  private prints(q: Cue) {
    for (let i = 0 as 0 | 1; i < 2; i++) {
      const way = this.limbs.print(i, _a), was = this.down[i]; this.down[i] = way !== undefined; if (way === undefined || was || !this.on || q.on !== 'ground') continue
      // None under water, and none where his feet were before somebody put him elsewhere.
      const { g, pos } = this.c, sea = g.water; if (Math.abs(_a.x - pos.x) + Math.abs(_a.z - pos.z) > this.c.height || sea && sea.depth(_a.x, _a.z) > 0.02 && sea.height(_a.x, _a.z) > _a.y) continue
      const [color, takes, seconds] = SOLES[this.on], long = 0.47 * this.body.size.hip * this.c.scale.y, host = q.floor.host && 'data' in q.floor.host ? q.floor.host : undefined, on = host?.data.surface as string | undefined ?? g.surfaceAt?.(_a.x, _a.z) ?? 'stone'
      if (this.much > 0.06 && !(this.on === 'wet' && (DRINKS.test(on) || (g as Partial<typeof g>).prints?._drips(this.c) /* they are drawn as everybody's */)) && !puddleAt(g, _a)) g.decal?.('foot', [_a.x - Math.sin(way) * 0.2 * long, _a.y, _a.z - Math.cos(way) * 0.2 * long], { size: [0.85 * long, long], rot: way, color: color || this.dirt.value, seconds, opacity: Math.min(1, 1.15 * this.much), on: moves(host) ? host : undefined })
      this.much = Math.max(0, this.much - takes); if (!this.much) this.on = undefined
    }
  }
  /** Water runs off him: in strings at first, then drop by drop, from his hands, his elbows, the hem and his hair. */
  private drips(p: BodyPose, dt: number) {
    if (this.wet < 0.45 || this.line < 0.35 || !this.out || (this.drop -= dt) > 0) return; this.drop = 0.035 + 0.5 * smooth(0.6, 9, this.out) * fxRng.range(0.6, 1.4)
    const i = FROM[Math.floor(fxRng.next() * FROM.length)] * 3, { P, at: e } = p, j = () => fxRng.range(-0.06, 0.06), x = P[i] + j(), y = P[i + 1] - 0.05, z = P[i + 2] + j(); if (y > this.line + 0.1) return
    this.c.g.fx?.('trickle', [e[0] * x + e[8] * z + e[12], e[5] * y + e[13], e[2] * x + e[10] * z + e[14]], { sfx: false })
  }
  private smokes(p: BodyPose, dt: number) {
    if (this.burns <= 0) return; this.burns -= dt; if ((this.puffs -= dt) > 0) return; this.puffs = 0.07; const i = (fxRng.next() < 0.5 ? B.toeL : B.toeR) * 3, { P, at: e } = p, x = P[i], y = P[i + 1], z = P[i + 2]
    this.c.g.fx?.('smoulder', [e[0] * x + e[8] * z + e[12], e[5] * y + e[13], e[2] * x + e[10] * z + e[14]], { scale: 0.5 + 0.5 * this.burns / SMOKES, sfx: false })
  }
  /** He is somebody else's now, or somewhere else. */
  clear() { this.wet = this.line = this.mud = this.high = this.much = this.burns = 0; this.on = undefined; this.soil.value.set(0, 0, 0, 0) }
}
const FROM = [B.handL, B.handR, B.handL, B.handR, B.forearmL, B.forearmR, B.hips, B.hips, B.head], _a = new Vector3()

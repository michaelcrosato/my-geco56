// What a fight over a road looks and sounds like: every kind of tower with a shot, a trail, an impact and a voice of its own, foes that stagger and fall by what hit them, elements that work together, and streaks with a name.
import { Mesh, Quaternion, SphereGeometry, Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity, Hurt } from '../core/entity'
import type { RecipeOptions } from '../audio/dsp'
import type { Built } from './builder'
import type { TurretOptions } from './defense'
import type { TowerName } from './towers'
import { clamp, fxRng, type Place } from '../core/math'
import { t, t as text } from '../ui/lines'

// ---- voices ----
type R = RecipeOptions
const hiss = (seconds: number, filter: R['filter'], cutoff: number, o: R = {}): R => ({ wave: 'noise', seconds, filter, cutoff, ...o }), drum = (freq: number, to: number, seconds: number, o: R = {}): R => ({ wave: 'sine', freq, to, seconds, curve: 4, ...o })
/** All short, each in a corner of its own: strings and glass high, powder low, so that ten towers at once stay apart from each other and from the music. */
const VOICES: Record<string, R> = {
  archer: { volume: 0.65, layers: [{ wave: 'string', freq: 392, seconds: 0.16, ring: 0.3 }, hiss(0.07, 'high', 3800, { volume: 0.5 })] }, archer_hit: { volume: 0.57, layers: [{ body: 'wood', freq: 1150, seconds: 0.06, hit: 0.0007 }, hiss(0.03, 'band', 2600, { volume: 0.6 })] },
  cannon: { volume: 1.18, drive: 0.25, layers: [drum(170, 46, 0.26), hiss(0.16, 'low', 1900, { cutoffTo: 300, volume: 0.8 }), hiss(0.03, 'high', 2500, { volume: 0.5 })] }, cannon_hit: { volume: 1.06, layers: [drum(120, 38, 0.3), hiss(0.34, 'low', 2600, { cutoffTo: 240, volume: 0.9 }), { wave: 'crackle', freq: 90, seconds: 0.3, filter: 'high', cutoff: 1800, volume: 0.8 }] },
  mage: { volume: 0.61, room: 0.12, layers: [{ body: 'glock', freq: 'E5', seconds: 0.4, ring: 0.4, hit: 0.001 }, { wave: 'sine', freq: 420, to: 1500, curve: -1, seconds: 0.17, attack: 0.01, fm: [2, 1.5, 0], volume: 0.5 }] }, mage_hit: { volume: 0.57, room: 0.12, layers: [{ body: 'glock', freq: 'B5', seconds: 0.35, ring: 0.35, hit: 0.0008 }, hiss(0.16, 'band', 3400, { cutoffTo: 900, q: 1.6, volume: 0.7 })] },
  frost: { volume: 0.57, room: 0.1, layers: [{ body: 'glass', freq: 1560, seconds: 0.2, hit: 0.0008 }, hiss(0.2, 'high', 5200, { attack: 0.02, volume: 0.4 })] }, frost_hit: { volume: 0.53, layers: [{ body: 'glass', freq: 2350, seconds: 0.12, hit: 0.0006, repeat: { count: 3, every: 0.035, random: 0.4, pitch: 3 } }, hiss(0.1, 'high', 4200, { volume: 0.5 })] },
  ballista: { volume: 0.95, layers: [{ body: 'box', freq: 210, seconds: 0.16, hit: 0.0015 }, { wave: 'string', freq: 131, seconds: 0.3, ring: 0.5 }, hiss(0.14, 'band', 1700, { cutoffTo: 4200, volume: 0.6 })] }, ballista_hit: { volume: 0.84, layers: [{ body: 'metal', freq: 640, seconds: 0.22, ring: 0.3, hit: 0.0008 }, drum(190, 70, 0.1), hiss(0.05, 'band', 2300)] },
  tesla: { volume: 0.65, drive: 0.35, layers: [{ wave: 'saw', freq: 1500, to: 180, curve: 2, seconds: 0.14, fm: [1.41, 5, 1] }, { wave: 'crackle', freq: 420, seconds: 0.2, filter: 'high', cutoff: 2600, volume: 1.3 }] },
  mortar: { volume: 1.14, layers: [drum(96, 52, 0.22), { body: 'tin', freq: 150, seconds: 0.2, hit: 0.003, volume: 0.6 }, hiss(0.12, 'low', 900, { volume: 0.6 })] }, mortar_hit: { volume: 1.25, drive: 0.2, layers: [drum(88, 28, 0.5), hiss(0.6, 'low', 1800, { cutoffTo: 160 }), { wave: 'crackle', freq: 70, seconds: 0.5, filter: 'high', cutoff: 1400, volume: 0.9 }] },
  fire: { volume: 0.68, layers: [hiss(0.34, 'band', 520, { cutoffTo: 1900, attack: 0.05, q: 0.7, gust: [22, 0.6] }), { wave: 'crackle', freq: 60, seconds: 0.3, filter: 'high', cutoff: 1500, volume: 0.8 }] },
  fall: { volume: 0.65, layers: [{ wave: 'sine', freq: 620, to: 170, curve: 1.5, seconds: 0.13, attack: 0.004, fade: 2 }, hiss(0.06, 'band', 1500, { volume: 0.4 })] }, shatter: { volume: 0.87, room: 0.12, layers: [{ body: 'glass', freq: 1900, seconds: 0.4, hit: 0.0005, repeat: { count: 6, every: 0.045, random: 0.6, pitch: 5, fade: 0.6 } }, hiss(0.16, 'high', 3000)] },
  char: { volume: 0.65, layers: [hiss(0.4, 'high', 2400, { cutoffTo: 900, volume: 0.7 }), { wave: 'crackle', freq: 110, seconds: 0.4, volume: 0.8 }] }, zapped: { volume: 0.65, drive: 0.3, layers: [{ wave: 'saw', freq: 240, to: 90, seconds: 0.2, tremolo: [38, 0.9] }, { wave: 'crackle', freq: 300, seconds: 0.2, filter: 'high', cutoff: 3000 }] },
  streak: { volume: 0.8, room: 0.16, layers: [{ body: 'glock', freq: 'G5', notes: [0], seconds: 0.5, ring: 0.5 }, { body: 'glock', freq: 'D6', delay: 0.07, seconds: 0.6, ring: 0.6 }, hiss(0.3, 'high', 7000, { attack: 0.05, volume: 0.15 })] }, together: { volume: 0.76, room: 0.14, layers: [{ body: 'bell', freq: 880, seconds: 0.35, ring: 0.3 }, drum(240, 80, 0.12)] },
}
const last = new WeakMap<Game, { at: Map<string, number>; recent: number[] }>()
/** One sound of the fight. The same one waits a moment before it comes again, a crowd of them grows softer, and the music steps back while they last. */
export function voice(g: Game, name: string, at: Place | Entity, o: { volume?: number; pitch?: number; gap?: number } = {}) {
  let l = last.get(g); if (!l) last.set(g, l = { at: new Map(), recent: [] }); const now = g.time, was = l.at.get(name); if (was !== undefined && now >= was && now - was < (o.gap ?? 0.16)) return; l.at.set(name, now); l.recent = l.recent.filter((t) => t <= now && now - t < 0.5); const heavy = /cannon|mortar|ballista|streak|together|shatter|roar/.test(name); if (l.recent.length > (heavy ? 5 : 2)) return /* a few clear ones tell more than a carpet of them */; l.recent.push(now)
  g.sfx(VOICES[name] ?? name, { at, range: 340, priority: 6, vary: 0.22, pitch: o.pitch, volume: (o.volume ?? 1) * (1.8 - l.recent.length * 0.15) * (heavy ? 1.15 : /_hit$/.test(name) ? 0.85 : 1) }); if (!g.demo) g.audio.duck(0.5, 0.72)
}

// ---- how the ready towers shoot ----
/** Looks quiet enough that foes stay in sight behind them, at the size of a board. */
const spark = (g: Game, name: string, at: Place | Entity, scale: number, color?: string, dir?: Vector3) => { g.fx(name as any, at as any, { scale, sfx: false, shake: false, light: false, ...(name === 'embers' ? { seconds: 0.5 } : {}) /* they would fly for ever */, ...(color ? { color } : {}), ...(dir ? { dir } : {}) }) }
export function arsenal(g: Game, like: TowerName | undefined, color: string, tall: number, b: Built): Partial<TurretOptions> {
  if (!like) return {}; const ground = (e: any) => !e.is('flying'), S = b.stage, T = () => b.gun!, from = () => b.local(0, tall, 0), tag = () => T().o.at ?? 'enemy'
  /** One bolt: what flies, how it leaves and what it does where it lands. */
  const bolt = (shot: NonNullable<TurretOptions['shot']>, land: (p: Vector3, foe?: any) => void, muzzle: (at: Vector3, dir: Vector3) => void): Partial<TurretOptions> => ({ fire: (foe: any) => {
    const at = from(), dir = foe.pos.clone().sub(at).normalize(), mine = T().o.shot; voice(g, like, b, { pitch: 1.06 - S * 0.06 }); muzzle(at, dir)
    g.shoot({ from: b, pos: at, at: foe, damage: T().o.damage, tag: tag(), lead: true, push: 0, sfx: false, fx: false, ...shot, ...mine, hit: (x: any, p: Vector3, s: any) => { if (x) T().total += T().o.damage; voice(g, like + '_hit', p, { pitch: 1.06 - S * 0.05 }); land(p, x); mine?.hit?.(x, p, s) } } as any)
  } })
  switch (like) {
    case 'archer': return bolt({ speed: 21, r: 0.055, length: 1, color: '#fff0c0', homing: 14 }, (p) => spark(g, 'hit_spark', p, 0.55), (at, dir) => spark(g, 'puff', at, 0.14, '#ffffff', dir))
    case 'mage': return bolt({ speed: 12, r: 0.17, length: 0.9, color, kind: 'magic', homing: 14 }, (p) => { spark(g, 'hit_magic', p, 0.6 + S * 0.08, color); if (S > 2) spark(g, 'pulse', p, 0.3, color) }, (at) => spark(g, 'sparkle', at, 0.4, color))
    case 'frost': return bolt({ speed: 14, r: 0.13, length: 0.7, color, kind: 'frost', homing: 14, afflict: ['slow', { seconds: 1.4 + S * 0.4 }] }, (p) => spark(g, 'frost', p, 0.34 + S * 0.05), (at, dir) => spark(g, 'puff', at, 0.2, '#d8f6ff', dir))
    case 'ballista': return { pick: 'strong', ...bolt({ speed: 34, r: 0.1, length: 2, color: '#ffe9b0', kind: 'pierce', pierce: S - 1, homing: 20 }, (p) => { spark(g, 'hit_crit', p, 0.7); spark(g, 'debris', p, 0.2) }, (at, dir) => { spark(g, 'muzzle', at, 0.5, '#fff0d0', dir) }) }
    case 'cannon': case 'mortar': return { can: ground, fire: (foe: any) => {
      const far = like === 'mortar', at = from(), sec = Math.max(0.35, b.dist(foe) / (far ? 7 : 10)); g.fx('muzzle', at, { dir: foe.pos.clone().sub(at).normalize(), scale: far ? 1.1 : 0.9, sfx: false }); spark(g, 'puff', at, far ? 0.9 : 0.5); voice(g, like, b, { pitch: 1.1 - S * 0.07 })
      lob(g, at, foe, sec, far ? 3.4 : 1.1, 0.12 + S * 0.03, (to) => { voice(g, like + '_hit', to, { pitch: 1.08 - S * 0.06 }); const hit = g.explode(to, { r: far ? 1.7 + S * 0.2 : 1.15 + S * 0.2, damage: T().o.damage, push: 0, from: b, tag: tag(), fx: false, shake: far ? 0.12 : 0.05, sfx: false } as any) as any[]; T().total += T().o.damage * Math.max(0.5, hit?.length ?? 1) * 0.7; g.fx('explosion_small', to, { scale: far ? 1 : 0.62 + S * 0.08, sfx: false, shake: false, light: S > 1 }); if (far) g.decal('scorch', to, { size: 1.5, seconds: 5 }); spark(g, 'dust', to, far ? 0.8 : 0.5) })
    } }
    case 'tesla': return { fire: (foe: any) => { voice(g, 'tesla', b, { pitch: 1.1 - S * 0.06 }); let at: any = from(); spark(g, 'sparks', at, 0.4, color); const hit = new Set<any>(); for (let i = 0, e = foe; e && i < 2 + S + (e.afflicted('slow') ? 1 : 0); i++) { g.beam(at, e, { kind: 'lightning', color, seconds: 0.2, width: 0.17 }); spark(g, 'sparks', e, 0.5, color); hit.add(e); const d = T().o.damage * 0.8 ** i; T().total += d; e.hurt(d, { from: b, kind: 'lightning' }); at = e; e = g.near(e, 2.4, tag()).find((x: any) => !hit.has(x)) } } }
    case 'fire': return { can: ground, fire: () => { g.fx('pulse', [b.pos.x, b.pos.y + 0.25, b.pos.z], { color, scale: T().o.range / 3.4, shake: false, sfx: false }); voice(g, 'fire', b, { gap: 0.2 }); for (const e of g.near(b, T().o.range, tag())) if (ground(e)) { spark(g, 'embers', e, 0.3); T().total += T().o.damage; e.hurt(T().o.damage, { from: b, kind: 'fire' }); e.afflict('burn', { seconds: 2, damage: 2 + S * 2, from: b }) } } }
  } return {}
}
let ball: SphereGeometry | undefined
/** A shell in a high arc. It lands where the foe will be. */
export function lob(g: Game, from: Vector3, foe: any, seconds: number, high: number, r: number, land: (at: Vector3) => void) {
  const to = foe.pos.clone() as Vector3; if (foe._route) { const f = foe._route, a = f.r.at(foe.along + (f.o.speed ?? 2) * foe.haste * foe._slow * seconds); to.copy(a.pos) } else to.addScaledVector(foe.vel, seconds)
  const m = new Mesh(ball ??= new SphereGeometry(1, 14, 10), g.mat({ color: '#2f3238', rough: 0.5 })), start = g.time; m.scale.setScalar(r); m.castShadow = true; m.userData.noCollide = true; g.scene.add(m); m.position.copy(from)
  const off = g.frame(() => { const k = clamp((g.time + g.alpha / 60 - start) / seconds); m.position.lerpVectors(from, to, k); m.position.y += Math.sin(k * Math.PI) * high; if (fxRng.next() < 0.55) g.fx('puff', m.position, { scale: 0.13 + r * 0.3, sfx: false, light: false }) }); g.after(seconds, () => { off(); m.removeFromParent(); land(to) })
}

// ---- elements that work together ----
/** What a blow is made of. */
const element = (kind = '') => /blast|explo/.test(kind) ? 'blast' : /frost|ice|cold/.test(kind) ? 'frost' : /fire|burn/.test(kind) ? 'fire' : /lightning|zap|electric/.test(kind) ? 'lightning' : /magic|holy/.test(kind) ? 'magic' : /pierce|bolt/.test(kind) ? 'pierce' : 'shot'
export interface Together { /** What it is called over the foe. */ name: string; color: string; /** Times the damage. */ times: number }
/** Chilled and then hit hard, chilled and then struck by lightning, burning and then blown up, burning and then struck by magic. */
export const TOGETHER: Record<string, Together> = { 'slow/blast': { name: t`Shatter` /* a word over a foe that was frozen and then struck hard */, color: '#bff0ff', times: 1.4 }, 'slow/pierce': { name: t`Shatter`, color: '#bff0ff', times: 1.3 }, 'slow/lightning': { name: t`Conduct` /* a word over a foe that was wet or frozen when lightning struck */, color: '#ffe96a', times: 1.3 }, 'burn/blast': { name: t`Flashfire` /* a word over a foe that burned and then was blown up */, color: '#ffa24a', times: 1.25 }, 'burn/magic': { name: t`Meltdown` /* a word over a foe that burned and then was struck by magic */, color: '#ff8ae0', times: 1.3 } }
export const STREAKS = [t`Triple` /* three foes fell one right after the other */, t`Rampage` /* five foes fell one right after the other */, t`Avalanche` /* eight foes fell one right after the other */, t`Unstoppable` /* twelve foes fell one right after the other */]
const LEAST = [3, 5, 8, 12], WITHIN = 1.7
type Fall = { e: Entity; how: string; t: number; seconds: number; dir: Vector3; turn: number; y: number }
const _q = new Quaternion(), _axis = new Vector3()

/** The blows of one siege. */
export class Fray {
  /** Foes in a row, each within a moment of the one before. */ row = 0
  /** Foes in the longest row, and how often elements worked together. */ best = 0; joined = 0
  private at = -9; private falls: Fall[] = []; private said = new Map<string, number>()
  constructor(readonly g: Game, readonly names: string[] | false, readonly pay: (n: number, at: Vector3) => void) {}
  /** Listens to what is done to a foe. */
  meet(e: Entity, boss: boolean) {
    const g = this.g
    e.on('incoming', (i: Hurt) => { if (i.soft || !(i.amount > 0)) return; const el = element(i.kind), on = e.afflicted('slow') || e.afflicted('freeze') ? 'slow' : e.afflicted('burn') ? 'burn' : '', t = TOGETHER[`${on}/${el}`]; if (!t) return; i.amount *= t.times; if (this.names === false) return; this.joined++
      if (on === 'burn' && el === 'blast') for (const x of g.near(e, 1.5, 'enemy') as Entity[]) if (x !== e) x.afflict('burn', { seconds: 1.6, damage: 4 }); const now = g.time; if (now - (this.said.get(t.name) ?? -9) < 1.3 || now - (this.said.get('row') ?? -9) < 0.5) return; this.said.set(t.name, now); g.hud.popup(e, t.name, { color: t.color, size: 0.9 }); voice(g, 'together', e, { gap: 0.4 }); spark(g, 'pulse', e, 0.24, t.color) })
    // A blow worth a fifth of its health stops it for a moment; blasts throw it back.
    e.on('hurt', (i: Hurt) => { if (i.soft || boss || !e.alive || g.time < (e._reel ?? -1) + 0.7 || i.amount < e.maxHp * 0.2) return; e._reel = g.time + 0.28; if (element(i.kind) === 'blast') e.along = Math.max(0, e.along - 0.22) })
    e.on('death', (i: Hurt) => { this.fall(e, i, boss); this.count(e) })
  }
  private count(e: Entity) {
    const g = this.g, now = g.time; this.row = now - this.at <= WITHIN ? this.row + 1 : 1; this.at = now; this.best = Math.max(this.best, this.row); const k = LEAST.indexOf(this.row); if (k < 0 || g.demo || this.names === false || !this.names[k]) return
    const n = this.row; this.pay(n, e.pos); this.said.set('row', now); g.hud.popup([e.pos.x, e.pos.y + ((e as any).height ?? 1) + 0.6, e.pos.z], text`${this.names[k]}! +${n}` /* Triple! and so many coins for it */, { color: '#ffd84a', crit: true, size: 1.1 + k * 0.12 }); voice(g, 'streak', e, { pitch: 1 + k * 0.12, gap: 0 }); g.fx('stars', e.pos, { scale: 0.6 + k * 0.15, sfx: false }); g.emit('streak', n)
  }
  /** Everybody goes down by what hit them last. Only looks. */
  private fall(e: Entity, i: Hurt, boss: boolean) {
    const g = this.g, el = element(i?.kind), iced = e.afflicted('freeze') || el === 'frost' || (e.afflicted('slow') && (el === 'blast' || el === 'pierce')), how = boss ? 'boss' : iced ? 'ice' : e.is('flying') ? 'drop' : el, dir = new Vector3(); if (i?.from?.pos) dir.copy(e.pos).sub(i.from.pos).setY(0).normalize(); const h = (e as any).height ?? 1
    const f: Fall = { e, how, t: 0, seconds: how === 'boss' ? 0 : how === 'ice' ? 0.12 : 0.62, dir, turn: fxRng.next() < 0.5 ? -1 : 1, y: e.is('flying') ? e.pos.y - g.groundAt(e.pos.x, e.pos.z) : 0 }; if (f.seconds) this.falls.push(f)
    const mid: [number, number, number] = [e.pos.x, e.pos.y + h * 0.5, e.pos.z]; voice(g, how === 'ice' ? 'shatter' : how === 'fire' ? 'char' : how === 'lightning' ? 'zapped' : 'fall', e, { pitch: clamp(1.45 - h * 0.35, 0.6, 1.4), gap: 0.05 })
    if (how === 'ice') { spark(g, 'debris', mid, 0.5 * h, '#c8f2ff'); spark(g, 'frost', mid, 0.35 * h) } else if (how === 'fire') { spark(g, 'embers', mid, 0.5); spark(g, 'puff', mid, 0.7 * h, '#3a3230'); e._dye('#1c1512', 0.92) } else if (how === 'lightning') { spark(g, 'sparks', mid, 0.8, '#fff0a0'); e._dye('#fff7c0', 0.8) } else if (how === 'magic') { spark(g, 'hit_magic', mid, 0.7); e._dye('#c89aff', 0.6) }
    spark(g, 'coins', mid, 0.32)
  }
  frame(dt: number) {
    for (let k = this.falls.length - 1; k >= 0; k--) {
      const f = this.falls[k], { e } = f, o = e._ob, s = (f.t += dt / f.seconds), u = clamp(s), h = (e as any).height ?? 1; if (!o.parent) { this.falls.splice(k, 1); continue }
      const go = (far: number, up: number, spin: number) => { o.position.x += f.dir.x * far * u; o.position.z += f.dir.z * far * u; o.position.y += Math.sin(u * Math.PI) * up - f.y * u * u; _axis.set(f.dir.z, 0, -f.dir.x); if (_axis.lengthSq() < 0.01) _axis.set(1, 0, 0); o.quaternion.premultiply(_q.setFromAxisAngle(_axis.normalize(), spin * u * f.turn)) }
      if (f.how === 'blast') go(1.5, 1.5, 7) ; else if (f.how === 'pierce') go(1.1, 0.35, 1.5); else if (f.how === 'drop') go(0.7, 0.25, 6); else if (f.how === 'magic') { o.position.y += u * u * 1.3; o.rotateY(u * u * 12); o.scale.multiplyScalar(Math.max(0.02, 1 - u * u)) } else if (f.how === 'lightning') { o.position.x += Math.sin(s * 90) * 0.06 * (1 - u); o.position.y += Math.sin(u * Math.PI) * 0.18 } else if (f.how === 'fire') { o.scale.y *= 1 - 0.75 * u * u; o.scale.x *= 1 - 0.3 * u }
      if (s >= 1) { this.falls.splice(k, 1); if (f.how !== 'shot') { o.visible = false; if (f.how === 'blast' || f.how === 'drop' || f.how === 'pierce') { const y = this.g.groundAt(o.position.x, o.position.z); spark(this.g, 'land', [o.position.x, y, o.position.z], 0.7 * h) } else if (f.how === 'fire' || f.how === 'magic' || f.how === 'lightning') spark(this.g, 'puff', [o.position.x, o.position.y + h * 0.4, o.position.z], 0.5 * h) } }
    }
  }
}

// The fight itself: weight and bellies, shoves, belly flops, food and what it does. Runs in steps, the same on every machine.
import { THREE, vec, type Creature, type Entity, type Game, type Player } from 'geco'
import { ANIMALS, COLORS, ITEMS, MOVE, animal, type Animal, type ItemId } from './data'
import type { Models } from './models'
import type { Live } from './islands'

export interface Fighter {
  p?: Player; c: Creature; a: Animal; color: string; belly: number; wind: number; cool: number; swing: number; dashing: number; flop: boolean; frozen: number; ice?: Entity
  item?: { id: ItemId; uses: number; t: number }; drift: THREE.Vector3; mind: Record<string, any>; age: number; full: boolean; hops: number; /** Falls that are forgiven. */ spare: number
}
interface Drop { id: ItemId; e: Entity; t: number; at: [number, number] }
const len = (x: number, z: number) => Math.hypot(x, z), clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const EDIBLE = Object.keys(ITEMS) as ItemId[]

export class Brawl {
  list: Fighter[] = []; drops: Drop[] = []; island?: Live; running = () => true; next = 3; food = 1; /** How gently the computer treats people now, 0 to 1. */ mercy = 0
  potato?: { e: Entity; by: Fighter; t: number; from?: Fighter; pass: number; tick: number }
  /** What everybody has done in this match, by player. */ tally: { kos: number; eaten: number; flops: number }[] = []
  constructor(readonly g: Game, readonly M: Models) {
    const r = g.fx.recipe('slam'); r.layers = r.layers!.filter((l: any) => l.decal !== 'crack'); g.fx.define('flop', r)
    g.update((dt) => this.before(dt))
  }
  of(who?: Entity | Player | null) { return who ? this.list.find((f) => f.c === who || f.p === who) : undefined }
  weight(f: Fighter) { return f.a.weight * (1 + MOVE.weight * f.belly) }
  /** Clears the last round away. */
  clear() { for (const d of this.drops) d.e.remove(); this.drops = []; this.potato?.e.remove(); this.potato = undefined; for (const f of this.list) f.ice?.remove(); this.list = []; this.next = 3 }

  spawn(p: Player | undefined, at: [number, number], id: string | undefined, o: { hat?: string; color?: string; name?: string } = {}): Creature {
    const { g } = this, a = animal(id) ?? ANIMALS[p?.index ?? 0], color = o.color ?? p?.color ?? COLORS[0]
    const c = g.creature({ ...a.look, hat: (o.hat ?? 'none') as any }, { pos: [at[0], 0.02, at[1]], tall: a.tall, physics: 'ball', mass: 70 * a.weight, speed: a.speed, jump: a.jump, jumps: a.perk === 'jump' ? 2 : 1, fight: false, corpse: 0.9, camera: false, bounce: 0.25, ...(p ? { control: p } : {}), ...(o.name ? { name: o.name } : {}) }) as Creature
    const belt = this.M.belt(color).copy(); const R = (c as any).plant.rig, s = c.socket('hips'); s.add(belt); const wear = () => { const u = (c as any).unit; belt.scale.set(R.wide * u * 1.03, u * 0.62, R.deep * u * 1.12); belt.position.set(0, -0.015 * u, 0.012 * u) }; wear(); g.frame(() => { if (c.alive) wear() })
    const f: Fighter = { p, c, a, color, belly: 0, wind: 0, cool: 0, swing: 0, dashing: 0, flop: false, frozen: 0, drift: vec(0, 0, 0), mind: {}, age: 0, full: false, hops: 0, spare: 0 }
    c.data.fighter = true; c.addTag('sumo'); this.list.push(f); if (a.perk === 'belly') this.fatten(f, 1, true)
    c.update = (dt) => this.after(f, dt)
    c.on('dash', () => { f.dashing = 0.32; const v = len(c.vel.x, c.vel.z), top = 5.2 + c.speed * 0.85; if (v > top) { c.vel.x *= top / v; c.vel.z *= top / v } if (a.perk === 'dash') (c as any).tired *= 0.5 })
    c.on('impact', (i: any) => { const o = this.of(i.other); if (!o || !this.running()) return; this.pass(f, o); if (f.dashing > 0 && o.dashing <= 0) { f.dashing = 0; this.hit(f, o, 0.3); const v = len(o.c.vel.x, o.c.vel.z), top = 7.5 / this.weight(o); if (v > top) { o.c.vel.x *= top / v; o.c.vel.z *= top / v } } else if (i.speed > 4) g.fx('puff', c.center, { scale: 0.7, sfx: false }) })
    return c
  }
  fatten(f: Fighter, n: number, quiet = false) {
    const was = f.belly; f.belly = clamp(f.belly + n, 0, MOVE.most); if (f.belly === was) return false
    f.c.resize(f.a.tall * (1 + MOVE.tall * f.belly), quiet ? 0.05 : 0.4); this.pace(f)
    if (!quiet) { const up = f.belly > was; this.g.sfx(up ? 'powerup' : 'pop', { at: f.c, pitch: up ? 1.15 - f.belly * 0.1 : 0.8, volume: 0.7 }); this.g.fx(up ? 'stars' : 'puff', f.c, { ...(up ? {} : { color: '#ffffff' }), sfx: false }); f.c.expression(up ? 'joy' : 'surprised', 1.2) }
    return true
  }
  private pace(f: Fighter) { f.c.speed = f.a.speed * (1 - MOVE.slow * f.belly) * (f.item?.id === 'chili' ? 1.28 : 1) }

  // ---- every step ----
  private before(dt: number) {
    for (const f of this.list) if (f.c.alive && f.drift.lengthSq() > 0) { f.c.vel.x -= f.drift.x; f.c.vel.z -= f.drift.z; if (!f.c.grounded) f.c.vel.add(f.drift); f.drift.set(0, 0, 0) }
    this.stock(dt); this.fuse(dt)
  }
  private after(f: Fighter, dt: number) {
    const { g, island } = this, c = f.c, i = f.p?.input, on = c.grounded, v = c.vel; if (!c.alive) return
    f.age += dt; f.cool -= dt; f.swing -= dt; f.dashing -= dt
    // What the ground does with them.
    if (on && island) {
      island.drift?.(c.pos.x, c.pos.z, f.drift, f); v.x += f.drift.x; v.z += f.drift.z
      if (island.ice?.(c.pos.x, c.pos.z) && f.a.perk !== 'ice') { const w = (c as any).walker; w.slide = Math.max(w.slide, 0.03); if (i && f.frozen <= 0 && this.running()) { const k = 7.5 * dt, d = i.dir, dx = d.x * c.speed - v.x, dz = d.z * c.speed - v.z, l = len(dx, dz); if (l > 0.01 && d.lengthSq() > 0.01) { v.x += dx / l * Math.min(k, l); v.z += dz / l * Math.min(k, l) } } }
    }
    // Heels dug in: whoever flies along the ground faster than they can run is braked by it.
    const pace = len(v.x, v.z); if (on && f.frozen <= 0 && !(island?.ice?.(c.pos.x, c.pos.z) && f.a.perk !== 'ice') && pace > c.speed * 0.55) { const over = pace - c.speed * (c.rooted > 0 || (c as any).walker.slide > 0 ? 0.55 : 1.02); if (over > 0) { const k = 1 - Math.min(over, 17 * dt) / pace; v.x *= k; v.z *= k } }
    if (f.frozen > 0) { f.frozen -= dt; const w = (c as any).walker; w.slide = Math.max(w.slide, 0.05); f.ice?.pos.copy(c.pos); if (f.frozen <= 0) { f.ice?.remove(); f.ice = undefined; c.tint(null); g.fx('hit_magic', c.center, { color: '#bff0ff' }); g.sfx('break_glass', { at: c, volume: 0.5 }) } }
    if (f.flop && on) this.land(f)
    if (f.item) this.carry(f, dt)
    if (c.pos.y < -1.1 && (f.item?.id === 'cloud' || f.spare > 0) && this.running()) this.rescue(f)
    // The round is over: nobody is to vanish now.
    if (!this.running() && c.pos.y < -0.9 && island) { const to = island.refuge(c.pos.x, c.pos.z); c.pos.set(to[0], 0.6, to[1]); v.set(0, 0, 0) }
    if (!i || !this.running() || c.rooted > 0 || f.frozen > 0) { if (f.wind) { f.wind = 0; c.charge(0); c.pace = 1 } return }
    // Hold to wind up, let go to shove; in the air it is a belly flop.
    if (!on) { f.hops += dt; if (f.wind) { f.wind = 0; c.charge(0); c.pace = 1 } if (i.pressed('bump', 0.05) && !f.flop && f.hops > 0.1) { f.flop = true; v.y = -15; v.x *= 0.4; v.z *= 0.4; void c.play('slam', { speed: 1.2 }); g.sfx('whoosh', { at: c, pitch: 0.7 }) } return } else f.hops = 0
    if (f.cool > 0) return
    if (i.down('bump') || i.pressed('bump')) { f.wind += dt; const k = this.power(f); if (f.wind > 0.12) { c.charge(k); c.pace = 1.75 } if (k >= 1 && !f.full) { f.full = true; g.fx('sparkle', c.center, { color: f.color, sfx: false }); g.sfx('tick', { at: c, pitch: 1.6 }); c.flash('#ffffff', 0.5, 0.12) } }
    else if (f.wind > 0) { const k = this.power(f); f.wind = 0; f.full = false; c.charge(0); c.pace = 1; this.shove(f, k) }
  }
  power(f: Fighter) { return f.item?.id === 'chili' ? 1 : MOVE.tap + (1 - MOVE.tap) * clamp((f.wind - 0.08) / MOVE.wind) }

  // ---- blows ----
  shove(f: Fighter, p: number) {
    const { g } = this, c = f.c, d = f.p?.input.dir, face = d && d.lengthSq() > 0.1 ? vec(d.x, 0, d.z).normalize() : c.forward.clone().setY(0).normalize(); f.cool = MOVE.cool + 0.15 * p; f.swing = 0.18
    c.yaw = Math.atan2(face.x, face.z); void c.play('push', { speed: 1.5 }); g.sfx('whoosh', { at: c, volume: 0.4 + 0.4 * p, pitch: 1.25 - 0.4 * p })
    const ahead = 1.2 + p * 1.4; if (!this.island || this.island.safe(c.pos.x + face.x * ahead, c.pos.z + face.z * ahead)) c.push(face.clone().multiplyScalar(1.8 + 3.4 * p))
    if (f.item?.id === 'fan') { this.gust(f, face, p); return }
    for (const o of this.list) { if (o === f || !o.c.alive || this.friends(f, o)) continue; const dx = o.c.pos.x - c.pos.x, dz = o.c.pos.z - c.pos.z, l = len(dx, dz), gap = l - c.radius - o.c.radius; if (gap > MOVE.range + 0.35 * p || Math.abs(o.c.pos.y - c.pos.y) > c.height * 1.1) continue
      const a = Math.abs(Math.atan2(dx * face.z - dz * face.x, dx * face.x + dz * face.z)); if (l > 0.3 && a > MOVE.arc / 2) continue
      // Two shoves that meet: both fly.
      if (o.swing > 0 && o.c.forward.dot(face) < -0.3) { o.swing = f.swing = 0; g.fx('parry', c.center.lerp(o.c.center, 0.5), { scale: 1.6 }); g.hud.popup(c.center.lerp(o.c.center, 0.5), 'Clash!', { color: '#ffd23f' }); this.hit(f, o, 0.55); this.hit(o, f, 0.55); continue }
      this.hit(f, o, p) }
  }
  friends(a: Fighter, b: Fighter) { return !!a.c.team && a.c.team === b.c.team }
  hit(f: Fighter, o: Fighter, p: number, dir?: { x: number; z: number }) {
    const { g } = this; if (o.c.safe > 0 || !o.c.alive) return; const brace = o.wind > 0.15 ? 1 - (1 - MOVE.brace) * (o.a.perk === 'brace' ? 1.9 : 1) : 1, tired = 1 + clamp((o.age - 14) / 32, 0, 0.9)
    const k = f.a.shove * (1 + MOVE.strong * f.belly) / this.weight(o) * brace * tired * (o.frozen > 0 ? 1.35 : 1) * (f.p?.bot && o.p && !o.p.bot ? 1 - 0.4 * this.mercy : 1), push = (MOVE.push[0] + MOVE.push[1] * p) * k, lift = (MOVE.lift[0] + MOVE.lift[1] * p) * Math.min(1.15, k)
    g.blow(o.c, { from: f.c, power: Math.min(1, p * (0.75 + 0.25 * k)), push, lift, ...(dir ? { dir } : {}) }); o.wind = 0; o.c.charge(0); o.c.pace = 1; o.flop = false; this.pass(f, o)
    if (f.item?.id === 'snow') { this.freeze(o); this.use(f) }
    if (p >= 0.7 && o.belly > 0) { this.fatten(o, -1); if (f.a.perk === 'steal' && f.belly < MOVE.most) { this.fatten(f, 1); g.hud.popup(f.c, 'Yoink!', { color: '#ffd23f' }) } else { const a = g.range(0, 6.28), q = 1.6; this.drop('dumpling', [o.c.pos.x + Math.sin(a) * q, o.c.pos.z + Math.cos(a) * q], o.c.center) } }
  }
  /** Throws everybody near a place. */
  blast(x: number, z: number, r: number, push: number, lift: number, from?: Fighter, o: { edge?: number; self?: boolean; high?: number } = {}) {
    for (const f of this.list) { if (!f.c.alive || f === from && !o.self || from && f !== from && this.friends(from, f)) continue; const dx = f.c.pos.x - x, dz = f.c.pos.z - z, l = len(dx, dz); if (l > r + f.c.radius || f.c.pos.y > (o.high ?? 1.6)) continue
      const k = (1 - (1 - (o.edge ?? 0.5)) * clamp(l / r)) / this.weight(f); this.g.blow(f.c, { ...(from && f !== from ? { from: from.c } : {}), power: clamp(push * k / 13, 0.15, 1), push: push * k, lift: lift * Math.min(1.2, k + 0.2), dir: l > 0.1 ? { x: dx / l, z: dz / l } : { x: Math.sin(f.age), z: Math.cos(f.age) } }); f.wind = 0; f.c.charge(0); f.c.pace = 1 }
  }
  private land(f: Fighter) {
    const { g } = this, c = f.c, W = MOVE.flop, wide = W.r * (f.a.perk === 'flop' ? 1.35 : 1) * (1 + 0.1 * f.belly), k = this.weight(f); f.flop = false; f.cool = 0.35; c.rooted = 0.32; if (!this.running()) return
    g.fx('flop', c.pos, { scale: wide / 2.6, sfx: false }); g.sfx('hit_heavy', { at: c, pitch: 0.8 }); g.sfx('land', { at: c, volume: 1, pitch: 0.6 }); g.shake(0.18 + 0.12 * k, c.pos); this.blast(c.pos.x, c.pos.z, wide, W.push * (0.7 + 0.3 * k), W.lift, f, { high: c.pos.y + 1 }); this.island?.stomp?.(c.pos.x, c.pos.z, wide, k); if (f.p) this.score(f.p).flops++
  }
  private gust(f: Fighter, d: THREE.Vector3, p: number) {
    const { g } = this, c = f.c, from = c.center; for (let i = 1; i <= 3; i++) g.fx('puff', from.clone().addScaledVector(d, i * 1.7), { scale: 0.8 + i * 0.45, color: '#d8fff6', dir: d, sfx: false, light: false }); g.fx('swing', from.clone().addScaledVector(d, 1), { dir: d, scale: 2.2, color: '#8ff2de' }); g.sfx('dash', { at: c, pitch: 0.7, volume: 1 }); g.shake(0.15)
    for (const o of this.list) { if (o === f || !o.c.alive || this.friends(f, o)) continue; const dx = o.c.pos.x - c.pos.x, dz = o.c.pos.z - c.pos.z, l = len(dx, dz); if (l > 6.5 || l > 0.4 && (dx * d.x + dz * d.z) / l < 0.8) continue; this.hit(f, o, (0.55 + 0.45 * p) * (1 - 0.35 * l / 6.5), d) }
    this.use(f)
  }
  freeze(o: Fighter) { const { g } = this; if (o.frozen > 0) { o.frozen = 1.6; return } o.frozen = 1.6; o.c.tint('#9fe4ff', 0.65); o.ice = this.M.ice().put({ pos: o.c.pos.clone(), body: 'none', scale: o.c.radius * 1.5 }) as Entity; g.fx('frost', o.c, { sfx: false }); g.sfx('ice', { at: o.c }) }

  // ---- food ----
  /** One falls from the sky now and then; more of them the longer it takes. */
  private stock(dt: number) {
    const { g, island } = this; if (island && this.running() && (this.next -= dt) <= 0) { this.next = g.range(2.6, 4.2) / this.food; if (this.drops.length < 6) { let sum = 0; for (const k of EDIBLE) sum += ITEMS[k].share; let x = g.range(0, sum), id: ItemId = 'dumpling'; for (const k of EDIBLE) if ((x -= ITEMS[k].share) < 0) { id = k; break } if (id === 'potato' && this.potato) id = 'dumpling'; const at = island.random(); if (at) this.drop(id, at) } }
    for (const d of [...this.drops]) { d.t += dt; if (!d.e.alive) { this.drops.splice(this.drops.indexOf(d), 1); continue } if (island && !island.safe(d.at[0], d.at[1], -1) && d.t > 0.7) { g.fx('puff', d.e.pos, { sfx: false }); d.e.remove() } else if (d.t > 0.8 && island?.moves) { const h = g.physics.ground(d.at[0], d.at[1], 4, d.e); if (h && Math.abs(h.y - d.e.pos.y) > 0.02) d.e.pos.y = h.y } }
  }
  drop(id: ItemId, at: [number, number], from?: THREE.Vector3) {
    const { g } = this, e = g.pickup({ model: this.M[id]().copy(), pos: [at[0], 0.02, at[1]], toss: from ? [from.x, from.y, from.z] : [at[0] + 0.01, 11, at[1]], r: 1.05, life: 14, sfx: false, fx: false, tag: ['food', id], scale: id === 'dumpling' ? 1.35 : 1.55, get: (who) => { const f = this.of(who); if (f) this.take(f, id) } }); this.drops.push({ id, e, t: 0, at }); return e
  }
  take(f: Fighter, id: ItemId) {
    const { g } = this, I = ITEMS[id], c = f.c; if (f.p) this.score(f.p).eaten++; g.emit('ate', f.c, id)
    if (id === 'dumpling') { if (!this.fatten(f, 1)) { g.sfx('eat', { at: c }); g.hud.popup(c, 'Full!', { color: '#fff0d2' }) } else g.hud.popup(c, ['', 'Yum!', 'Bigger!', 'Huge!', 'YOKOZUNA!'][f.belly], { color: '#ffe2a0', crit: f.belly >= 4 }); return }
    g.hud.popup(c, I.label + '!', { color: I.color }); g.sfx('pickup', { at: c, pitch: 0.9 }); g.fx('pickup', c, { color: I.color, sfx: false })
    if (id === 'potato') { this.light(f); return }
    this.lose(f); f.item = { id, uses: I.uses ?? 1, t: I.seconds ?? 99 }
    if (id === 'chili') { this.pace(f); c.tint('#ff3a14', 0.35); f.mind.flame = g.fx('burn', [0, c.height * 0.5, 0], { on: c, scale: 0.8, sfx: false }); g.sfx('flame', { at: c, volume: 0.6 }); c.expression('furious', 7) }
    else if (id === 'cloud') { const o = this.M.cloud().copy(); o.scale.setScalar(0.9); c.hold('back', o, { pos: [0, 0.15, -0.3] }) }
    else c.hold('right', this.M[id]().copy(), { scale: 0.75, pos: [0, 0.05, 0.08] })
  }
  private use(f: Fighter) { if (f.item && --f.item.uses <= 0) this.lose(f) }
  private carry(f: Fighter, dt: number) { const it = f.item!; if ((it.t -= dt) <= 0) { this.lose(f); return } if (it.id === 'chili' && f.c.grounded && f.c.pacing > 4 && Math.floor(it.t * 9) !== Math.floor((it.t + dt) * 9)) this.g.fx('embers', f.c.pos, { seconds: 0.2, scale: 0.6, sfx: false }) }
  private lose(f: Fighter) { const it = f.item; if (!it) return; f.item = undefined; if (it.id === 'chili') { this.pace(f); f.c.tint(null); f.mind.flame?.stop(); f.c.expression('neutral') } else f.c.hold(it.id === 'cloud' ? 'back' : 'right', null) }
  private rescue(f: Fighter) {
    const { g } = this, c = f.c, to = this.island?.refuge(c.pos.x, c.pos.z) ?? [0, 0]; if (f.item?.id === 'cloud') this.lose(f); else f.spare--; f.flop = false; c.safe = Math.max(c.safe, 1.8); c.vel.set((to[0] - c.pos.x) / 1.25, 14.5, (to[1] - c.pos.z) / 1.25); (c as any).walker.knock(1.1); g.fx('puff', c.pos, { scale: 2.6, color: '#ffffff', sfx: false }); g.sfx('bounce', { at: c, volume: 1, pitch: 0.8 }); g.hud.popup(c, 'Lucky!', { color: '#cfe6ff' }); c.expression('joy', 1.5); g.emit('lucky', c)
  }
  // The hot potato goes from hand to hand.
  private light(f: Fighter) { const { g } = this; if (this.potato) { this.potato.by = f; return } const e = this.M.potato().put({ pos: f.c.pos.clone(), body: 'none', tag: 'potato' }) as Entity; this.potato = { e, by: f, t: ITEMS.potato.seconds!, pass: 0.4, tick: 0 }; g.fx('sparks', [0.14, 0.9, 0], { on: e, seconds: 6, sfx: false, amount: 0.5 }) }
  pass(a: Fighter, b: Fighter) { const P = this.potato; if (!P || P.pass > 0) return; const to = P.by === a ? b : P.by === b ? a : undefined; if (!to || !to.c.alive) return; P.from = P.by; P.by = to; P.pass = 0.7; P.t = Math.max(P.t, 1.1); this.g.sfx('bounce', { at: to.c, pitch: 1.3 }); this.g.hud.popup(to.c, 'Hot potato!', { color: '#ffb066' }); to.c.expression('scared', 2) }
  private fuse(dt: number) {
    const P = this.potato, { g } = this; if (!P) return; const c = P.by.c; if (!c.alive || c.pos.y < -2 || !this.running()) { g.fx('puff', P.e.pos); P.e.remove(); this.potato = undefined; return }
    P.t -= dt; P.pass -= dt; P.e.pos.set(c.pos.x, c.pos.y + c.height * 1.06 + Math.abs(Math.sin(P.t * 7)) * 0.16, c.pos.z); P.e.scale.setScalar(0.85 + 0.35 * clamp(1 - P.t / 6) + (P.t < 2 ? 0.12 * Math.sin(P.t * 26) : 0)); if ((P.tick -= dt) <= 0) { P.tick = clamp(P.t * 0.12, 0.09, 0.6); g.sfx('tick', { at: c, pitch: 1.7 - P.t * 0.1 }); if (P.t < 2) P.e.flash('#ff3010', 0.8, 0.06) }
    if (P.t <= 0) { const at = P.e.pos.clone(); P.e.remove(); this.potato = undefined; g.fx('explosion', at, { scale: 1.25 }); g.shake(0.6); g.hitstop(0.07); this.blast(at.x, at.z, 3.6, 15, 6, P.from, { self: true, edge: 0.55, high: 4 }); this.island?.stomp?.(at.x, at.z, 2.4, 1.6) }
  }
  score(p: Player) { return this.tally[p.index] ??= { kos: 0, eaten: 0, flops: 0 } }
}

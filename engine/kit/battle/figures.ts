// The people of a battle, and the playing back of what the rules have decided: walking, blows, shots, shoves, falls.
import { Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three'
import type { Game } from '../../game'
import { clamp, dampAngle, toColor, yawOf } from '../../core/math'
import { lying } from '../../render/lying'
import type { Ability, BattleEvent, BattleRules, BattleKind, BattleUnit } from './rules'
import type { Stage } from './stage'
import { CELL } from './stage'
import { STATES } from './things'
import { num, t as text } from '../../ui/lines'

export interface Figure { e: any; k: string; u: BattleUnit; ring: Mesh; want: number; moving: boolean; gone: boolean; lies: boolean; tall: number; gun: '' | 'rifle' | 'pistol' | 'bow' | 'cross'; fx: Map<string, any>; at: Vector3 }
/** What the playing back asks of the screen and the camera. */
export interface Crew { pop(id: number, text: string, kind: string): void; hp(id: number, n: number): void; look(at: Vector3, strong?: boolean): void; close(a: Vector3, b: Vector3, seconds: number): void; banner(title: string, text?: string, foe?: boolean): void; say(id: number, kind: 'go' | 'hurt' | 'win'): void; card?(f: BattleUnit | null, ab?: Ability): void }
const HELD = { held: true }, _a = new Vector3(), _b = new Vector3()
export const MODEL_TALL: Record<string, number> = { dragon: 1.7, trex: 2.6, kaiju: 3.2, spider: 0.9 }

/** Puts a fighter of the table into the world: a character, a creature, or a thing with a turning head. */
export function makeFigure(g: Game, D: BattleKind, side: string, models?: Stage['models'], extra: any = {}): any {
  const m = D.model ?? 'toy_knight', own = m.startsWith('model:'), beast = m.startsWith('creature:') || (!own && !g.assets.has('model', m)), name = m.replace(/^\w+:/, ''), tall = D.tall ?? (own ? undefined : beast ? 1.2 : MODEL_TALL[name] ?? (/^toon_|^toy_/.test(name) ? 1.75 : 1.8)), voice = D.voice ? { voice: D.voice } : {}
  const e: any = own ? models!(name).put({ body: 'none', tag: side, ...extra }) : beast ? (g as any).creature(name, { tall, tag: side, ...(D.color ? { color: D.color } : {}), ...voice, ...extra }) : (g as any).character(name, { tall, tag: side, ...(D.hold ? { hold: D.hold } : {}), ...voice, ...extra }); e.name = D.name ?? D.title; e.steers = false; e._route = HELD
  if (!own && !beast && D.color) e.tint(D.color, 0.45); return e
}
export class Figures {
  readonly all = new Map<number, Figure>(); /** 1, 2 or 4 times as fast; 0 shows nothing at all. */ speed = 1; busy = false; private skipping = 0; private flip = 0
  constructor(readonly g: Game, readonly stage: Stage, public r: BattleRules, readonly crew: Crew) {}
  of(id: number) { return this.all.get(id) }
  private make(u: BattleUnit): Figure {
    const g = this.g, D = this.r.def(u), e = makeFigure(g, D, u.side, this.stage.models, { pos: this.stage.at(u.i).toArray(), rot: this.stage.yaw(u.face) }), hero = u.side === 'hero', R = D.boss ? 0.86 : 0.58, held = [e.opts?.hold, D.hold].flatMap((h: any) => (typeof h === 'string' ? [h] : Object.values(h ?? {}))).join(' ')
    const ring = new Mesh(new RingGeometry(R - 0.09, R, 40).rotateX(-Math.PI / 2), lying(new MeshBasicMaterial({ color: toColor(D.guest ? '#ffffff' : hero ? '#5fc0ff' : '#ff5647'), opacity: 0.95, fog: false }))); ring.renderOrder = 9; ring.userData.noCollide = true; this.stage.root.add(ring)
    const f: Figure = { e, k: u.k, u, ring, want: this.stage.yaw(u.face), moving: false, gone: false, lies: false, tall: e.height ?? D.tall ?? 1.1, gun: /rifle|sniper|shotgun/.test(held) ? 'rifle' : /pistol/.test(held) ? 'pistol' : /crossbow/.test(held) ? 'cross' : /bow/.test(held) ? 'bow' : '', fx: new Map(), at: new Vector3() }; this.all.set(u.id, f); return f
  }
  /** Makes everybody stand where the rules have them. */
  sync(r = this.r) {
    this.r = r; for (const u of r.S.units) {
      let f = this.all.get(u.id); if (f && f.k !== u.k) { this.forget(u.id); f = undefined } if (!f) { if (u.dead || u.gone) continue; f = this.make(u) } f.u = u; const hide = !!(u.dead || u.gone); f.e.visible = !hide; f.ring.visible = !hide && !u.down; f.gone = hide; f.moving = false
      if (!hide) { this.stage.at(u.i, 0, f.e.pos); f.want = this.stage.yaw(u.face); f.e.yaw = f.want } if (u.down && !f.lies) { f.lies = true; this.move(f, 'die', { hold: true, speed: 9 }) } else if (!u.down && f.lies) { f.lies = false; f.e.stop?.(0) } this.states(f)
    }
    for (const id of [...this.all.keys()]) if (!r.S.units.some((u) => u.id === id)) this.forget(id)
  }
  private forget(id: number) { const f = this.all.get(id); if (!f) return; f.e.remove(); f.ring.removeFromParent(); for (const x of f.fx.values()) x.stop(); this.all.delete(id) }
  /** Lasting signs of what somebody suffers from. */
  private states(f: Figure) {
    const want: Record<string, [string, any]> = {}, s = f.u.st, dead = f.gone || f.u.down; if (!dead) { if (s.burn) want.burn = ['burn', { scale: 0.8 }]; if (s.freeze) want.freeze = ['freeze', {}]; if (s.sleep) want.sleep = ['sleep', {}]; if (s.stun) want.stun = ['dizzy', {}]; if (s.poison) want.poison = ['poison', { scale: 0.7 }]; if (f.u.shield > 0) want.shield = ['shield', { scale: 0.85 }] }
    for (const [k, x] of f.fx) if (!want[k]) { x.stop(); f.fx.delete(k) } for (const k in want) if (!f.fx.has(k)) f.fx.set(k, this.g.fx(want[k][0], f.e, { sfx: false, light: false, ...want[k][1] })); if (f.e.rest !== undefined && f.e.can) f.e.rest = !dead && s.guard && f.e.can('block') ? 'block' : 'idle'; if (s.hidden !== undefined) f.e.object.traverse((m: any) => { void m })
  }
  move(f: Figure, name: string, o: any = {}) { try { if (f.e.can && !f.e.can(name)) name = { bow_shoot: 'throw', rifle_shoot: 'shoot', cast_big: 'cast', cast: 'attack', heavy: 'attack', spin: 'attack', stab: 'attack', punch: 'attack', kick: 'attack', jump_attack: 'attack', summon: 'cast', throw: 'attack', dash_attack: 'attack' }[name] ?? name; return f.e.play?.(name, o) } catch { return undefined } }
  private wait(s: number) { return this.speed && !this.skipping ? this.g.wait(s / this.speed) : Promise.resolve() }
  private async tween(o: any, to: any, s: number, how: any = {}) { if (!this.speed || this.skipping) { if (how.step) how.step(1); else Object.assign(o, to); return } await this.g.tween(o, to, s / this.speed, how) }
  private hitAt(f: Figure, name: string, speed: number) { try { return Math.min(0.75, (f.e.timing?.(name).hit ?? 0.35) / speed) } catch { return 0.3 } }
  tick(dt: number) {
    for (const f of this.all.values()) { if (f.gone) continue; f.e.yaw = dampAngle(f.e.yaw, f.want, 16, dt); if (!f.moving) f.e.vel?.set?.(0, 0, 0); f.ring.position.set(f.e.pos.x, this.floor(f) + 0.02, f.e.pos.z); (f.ring.material as MeshBasicMaterial).opacity = f.u.side === 'hero' && !f.u.act && f.u.left < 1 ? 0.3 : 0.95; if (f.k && this.r.kinds[f.k]?.model === 'model:turret') { const t = this.r.unit(f.u.id); void t } }
  }
  private floor(f: Figure) { const i = this.stage.cellAt(f.e.pos.x, f.e.pos.z); return i >= 0 ? Math.min(this.stage.y(i), f.e.pos.y + 0.02) : f.e.pos.y }
  /** Ends what is being played, at once. */
  skip() { this.skipping++ }

  // ---- playing back
  private async walk(f: Figure, path: number[], how: string) {
    const st = this.stage, fast = how === 'dash' || how === 'rush', secs = how === 'rush' ? clamp(st.at(path[0]).distanceTo(st.at(path[1])) / 15, 0.12, 0.5) : fast ? 0.1 : this.r.def(f.u).boss ? 0.3 : 0.2; f.moving = true; if (fast) this.move(f, 'run', { loop: true, speed: 1.5 })
    for (let n = 1; n < path.length; n++) {
      const a = st.at(path[n - 1]), c = st.at(path[n]), dx = c.x - a.x, dz = c.z - a.z, rise = Math.abs(a.y - c.y) > 0.4 ? Math.abs(a.y - c.y) * 0.5 : 0; f.want = yawOf(dx, dz); f.e.vel?.set?.(dx / secs * 0.55 * this.speed, 0, dz / secs * 0.55 * this.speed); if (n % 2 && !this.skipping) this.g.sfx('land', { at: c, volume: 0.16, pitch: 1.3 }); if (fast && !this.skipping) this.g.fx('dust', a, { sfx: false }); this.crew.look(c)
      await this.tween({ k: 0 }, { k: 1 }, secs, { ease: 'linear', step: (k: number) => { f.e.pos.set(a.x + dx * k, (rise ? a.y + (c.y - a.y) * (c.y > a.y ? Math.min(1, k * 1.7) : Math.max(0, k * 1.7 - 0.7)) : a.y + (c.y - a.y) * k) + Math.sin(k * Math.PI) * rise, a.z + dz * k) } })
    }
    f.moving = false; f.e.vel?.set?.(0, 0, 0); if (fast) f.e.stop?.(0.1); st.at(path[path.length - 1], 0, f.e.pos)
  }
  private async fly(kind: string, from: Vector3, to: Vector3, over: boolean, color: string) {
    const g = this.g, d = from.distanceTo(to); if (this.skipping || !this.speed) return; if (kind === 'beam') { g.beam(from, to, { kind: color === '#8fd0ff' ? 'lightning' : 'laser', color, seconds: 0.3, width: 0.12 } as any); await this.wait(0.12); return } if (kind === 'bullet') { g.beam(from, to, { kind: 'tracer', color: '#ffe0a0', seconds: 0.12 } as any); await this.wait(0.05); return }
    const e: any = this.stage.models(kind === 'orb' ? 'stone' : kind).put({ pos: from.toArray(), body: 'none' }), h = over ? 1.2 + d * 0.22 : kind === 'arrow' ? d * 0.05 : 0.1, tail = kind === 'orb' || kind === 'bolt' ? g.trail(e, { color, width: 0.34 } as any) : kind === 'arrow' ? g.trail(e, { color: '#ffffff', width: 0.06 } as any) : null, glow = kind === 'orb' ? g.fx('fireball', [0, 0, 0], { on: e, color, scale: 0.55, sfx: false }) : null; if (kind === 'orb') e.scale.setScalar(0.4)
    const a = from.clone(), last = new Vector3().copy(from); await this.tween({ k: 0 }, { k: 1 }, clamp(d / (over ? 13 : 24), 0.12, 0.6), { ease: 'linear', step: (k: number) => { e.pos.lerpVectors(a, to, k); e.pos.y += Math.sin(k * Math.PI) * h; const v = _a.copy(e.pos).sub(last); if (v.lengthSq() > 1e-6 && kind !== 'bomb' && kind !== 'stone') e.object.lookAt?.(_b.copy(e.pos).add(v)); last.copy(e.pos) } }); glow?.stop(); (tail as any)?.stop?.(); e.remove()
  }
  /** Shows a list of events, one after another. */
  async play(ev: BattleEvent[]) {
    const g = this.g, st = this.stage, c = this.crew, r = this.r; this.busy = true; const mid = (f: Figure, k = 0.55) => f.e.pos.clone().setY(f.e.pos.y + f.tall * k); let from: Figure | undefined, last: Ability | undefined, shotTo: number[] = []
    for (let n = 0; n < ev.length; n++) {
      const e = ev[n], f = e.id ? this.all.get(e.id) : undefined, quiet = !!this.skipping || !this.speed; if (quiet && !['spawn', 'tile', 'thing', 'fire', 'out', 'smoke'].includes(e.t)) continue; const fx = (name: string, at: any, o: any = {}) => { if (!quiet) g.fx(name, at, o) }, sfx = (name: string, at?: any, o: any = {}) => { if (!quiet) g.sfx(name, { at, ...o }) }
      switch (e.t) {
        case 'turn': c.banner(e.side === 'foe' ? text`Foes` /* it is their turn */ : text`Turn ${e.n}`, '', e.side === 'foe'); if (e.side === 'foe') sfx('swing', undefined, { volume: 0.4 }); await this.wait(e.side === 'foe' ? 0.45 : 0.15); break
        case 'walk': if (f) { c.look(st.at(e.path[e.path.length - 1])); await this.walk(f, e.path, e.how) } break
        case 'use': if (f) {
          const ab = last = r.abilities[e.ab], to = st.at(e.i!, 0.9), D = r.def(f.u), far = ab.max > 1 && ab.shape !== 'cone' && !ab.dash && !ab.leap && ab.shape !== 'around', mv = f.gun === 'rifle' && far && !ab.over ? 'rifle_shoot' : f.gun === 'pistol' && far && !ab.over ? 'shoot' : f.gun === 'cross' && far ? 'rifle_shoot' : ab.move ?? (ab.max > 1 ? 'cast' : 'attack'), pace = 1.35 * Math.max(1, this.speed); from = f; shotTo = e.cells
          if (e.i !== f.u.i || e.answer) f.want = yawOf(to.x - f.e.pos.x, to.z - f.e.pos.z); c.look(e.answer ? to : _a.copy(f.e.pos).lerp(to, 0.5).clone(), true); if (e.answer) c.pop(e.id!, text`Strikes back` /* over a fighter */, 'note'); else if (e.watch) c.pop(e.id!, text`Watch!` /* over a fighter who lay in wait and shoots now */, 'note'); else if (f.u.side === 'foe' || ab.close) c.pop(e.id!, ab.label, f.u.side === 'foe' ? 'foe' : 'note'); if (e.landed) st.region('warn', [], { color: '#ff3a2a' }); if (ab.close && !e.answer) c.close(f.e.pos, to, 0.9); if (!e.answer && !e.watch) c.say(e.id!, 'go')
          f.moving = true; const p0 = f.e.pos.clone(), t = this.hitAt(f, mv, pace); if (D.model !== 'model:turret') this.move(f, mv, { speed: pace }); else { const h = (f.e as any).part('head'); h.rotation.y = yawOf(to.x - p0.x, to.z - p0.z) - f.e.yaw }
          if (ab.shape === 'cone') { const dir = _b.copy(to).sub(p0).setY(0).normalize().clone(); await this.wait(t); const name = ab.fx ?? 'wind'; if (name === 'flamethrower') g.fx(name, mid(f, 0.6), { dir, seconds: 0.5, scale: 1.3 }); else for (const i of e.cells) fx(name, st.at(i, 0.4), { color: ab.color, scale: 0.7, sfx: false }); sfx(ab.element === 'ice' ? 'ice' : ab.element === 'fire' ? 'flame' : 'whoosh', p0) }
          else if (far && ab.shot !== 'none') { const kind = f.gun && !ab.over && ab.shot === 'arrow' ? (f.gun === 'bow' || f.gun === 'cross' ? 'arrow' : /scifi/.test(JSON.stringify(D.hold ?? '')) ? 'bolt' : 'bullet') : ab.shot ?? (ab.element ? 'orb' : ab.over ? 'bomb' : 'arrow'); await this.wait(t * 0.9); sfx(kind === 'arrow' ? 'bow' : kind === 'bullet' ? 'shot_rifle' : kind === 'bolt' ? 'laser' : kind === 'beam' ? (ab.element === 'shock' ? 'lightning' : 'laser_big') : ab.element === 'fire' ? 'fireball' : ab.over ? 'whoosh' : 'magic', p0); const o = mid(f, 0.62).addScaledVector(_b.copy(to).sub(p0).setY(0).normalize(), 0.5); if (kind === 'bullet') fx('muzzle', o, { dir: _b.copy(to).sub(o), sfx: false, scale: 0.7 }); const miss = ev[n + 1]?.t === 'miss' ? ev[n + 1] : null, end = to.clone(); if (miss) { if (miss.i! >= 0) st.at(miss.i!, 0.7, end); else end.x += 0.9 } if (ab.shape === 'chain') { let a = o; for (const i of e.cells) { const b = st.at(i, 0.9); await this.fly('beam', a, b, false, ab.color ?? '#8fd0ff'); a = b } } else await this.fly(kind, o, end, !!ab.over, ab.color ?? '#a7e8ff') }
          else if (!ab.leap && !ab.dash && ab.damage && e.i !== f.u.i) { const lean = _b.copy(to).sub(p0).setY(0).normalize().multiplyScalar(ab.max > 1 ? 0.25 : 0.55).clone(); sfx('swing', p0, { pitch: D.boss ? 0.7 : 1 }); void this.tween(f.e.pos, { x: p0.x + lean.x, z: p0.z + lean.z }, t).then(() => this.tween(f.e.pos, { x: p0.x, z: p0.z }, 0.22)).then(() => { f.moving = false }); await this.wait(t) }
          else { await this.wait(ab.leap || ab.dash ? 0.12 : t); if (ab.element || ab.heal || ab.shield) sfx(ab.heal ? 'heal' : ab.shield ? 'shield' : 'magic', p0) }
          if (ab.fx && ab.shape !== 'cone' && !ab.leap && !quiet) { if (ab.shape === 'blast' || ab.shape === 'one' || ab.shape === 'chain') g.fx(ab.fx, st.at(e.i!, ab.shape === 'blast' ? 0.3 : 0.8), { color: ab.color, scale: ab.shape === 'blast' ? 1.1 : 0.9 }); else for (const i of e.cells) g.fx(ab.fx, st.at(i, 0.2), { color: ab.color, scale: 0.8, sfx: false }) } if (!(!ab.leap && !ab.dash && ab.damage && !far && e.i !== f.u.i)) f.moving = false
        } break
        case 'leap': if (f) { f.moving = true; const a = f.e.pos.clone(), b = st.at(e.i!), h = 1.5 + a.distanceTo(b) * 0.22; if (last?.fx === 'teleport' || last?.id === 'blink') { fx('vanish', mid(f)); await this.wait(0.12); f.e.pos.copy(b); fx('appear', mid(f)); sfx('teleport', b) } else { sfx('whoosh', a); if (e.from >= 0) this.move(f, last?.move ?? 'jump', { speed: 1.2 }); await this.tween({ k: 0 }, { k: 1 }, 0.42, { ease: 'linear', step: (k: number) => { f.e.pos.lerpVectors(a, b, k); f.e.pos.y += Math.sin(k * Math.PI) * h } }); fx(last?.damage ? 'slam' : 'dust', b, { scale: 0.8 }); if (last?.damage) g.shake(0.3) } f.moving = false; c.look(b) } break
        case 'hit': if (f) {
          const p = mid(f), big = e.n > 3, kind = e.kind, soft = kind === 'poison' || (kind === 'fire' && !e.by); c.hp(e.id!, e.left); c.pop(e.id!, e.n ? `-${num(e.n)}` : e.block ? text`Blocked` /* over a fighter */ : num(0), e.n ? (f.u.side === 'hero' ? 'bad' : big ? 'big' : 'dmg') : 'miss'); if (e.block) fx('block', p); if (e.n) { fx(kind === 'fire' ? 'hit' : kind === 'shock' ? 'hit_spark' : ['ice', 'dark', 'holy', 'poison'].includes(kind) ? 'hit_magic' : big ? 'hit_crit' : 'hit', p, { color: kind === 'fire' ? '#ff9a3c' : kind === 'ice' ? '#8fdcff' : kind === 'poison' ? '#a7e04a' : undefined, scale: 0.9 }); f.e.flash('#ffffff', 0.7, 0.12) }
          if (!soft) { sfx(big ? 'hit_heavy' : 'hit', p); if (e.by && this.speed < 3) g.hitstop(big ? 0.09 : 0.05); g.shake(big ? 0.28 : 0.13) } if (e.left > 0 && e.n) { this.move(f, big ? 'hit_big' : 'hit', { speed: 1.3 }); c.say(e.id!, 'hurt') } await this.wait(soft ? 0.12 : 0.2) } break
        case 'miss': if (f) { c.pop(e.id!, e.i! >= 0 ? text`Cover!` /* over a fighter: the shot hit what they stand behind */ : text`Miss`, 'miss'); if (e.i! >= 0) fx('hit_wall', st.at(e.i!, 0.7)); else sfx('whoosh', f.e.pos, { pitch: 1.4 }); this.move(f, 'dodge', { speed: 1.4 }); await this.wait(0.22) } break
        case 'push': if (f) { f.moving = true; const b = st.at(e.i!); if (r.gap(e.i!)) b.y = f.e.pos.y; await this.tween(f.e.pos, { x: b.x, y: Math.max(b.y, Math.min(f.e.pos.y, b.y + 0.3)), z: b.z }, 0.11, { ease: 'out' }); if (!r.gap(e.i!)) f.e.pos.copy(b); fx('dust', b, { scale: 0.7, sfx: false }); f.moving = false } break
        case 'bump': if (f) { if (e.firm) { c.pop(e.id!, text`Stands firm` /* over a fighter who cannot be pushed */, 'miss'); break } f.moving = true; const p0 = f.e.pos.clone(), w = Math.PI * 2 * (e.d ?? 0) / r.dirs; await this.tween(f.e.pos, { x: p0.x - Math.sin(w) * CELL * 0.35, z: p0.z + Math.cos(w) * CELL * 0.35 }, 0.07); fx('hit_blunt', mid(f, 0.5)); sfx('impact_wood', p0); g.shake(0.22); await this.tween(f.e.pos, { x: p0.x, z: p0.z }, 0.12); f.moving = false } break
        case 'fall': if (f && !e.drop) { f.moving = true; f.ring.visible = false; const w = Math.PI * 2 * (e.d ?? 0) / r.dirs, x = e.off ? f.e.pos.x - Math.sin(w) * CELL * 0.8 : this.stage.x(e.i!), z = e.off ? f.e.pos.z + Math.cos(w) * CELL * 0.8 : this.stage.z(e.i!), y = f.e.pos.y; c.look(f.e.pos, true); c.close(f.e.pos, _a.set(x, y - 1, z), 1); this.move(f, 'fall', { loop: true }); c.pop(e.id!, e.water ? text`Into the deep!` /* over a fighter who falls into water */ : text`Over the edge!` /* over a fighter who falls */, 'big'); if (this.speed < 3) g.slowmo(0.45, 0.35); await this.tween(f.e.pos, { x, z, y: y + 0.35 }, 0.16, { ease: 'out' }); await this.tween(f.e.pos, { y: e.water ? y - 1.6 : y - 7 }, e.water ? 0.3 : 0.55, { ease: 'in' }); if (e.water) { fx('splash', [x, st.r.S.h[Math.max(0, e.i!)] * 0.72 - 0.2, z], { scale: 1.5 }); sfx('splash') } else { sfx('hit_heavy', undefined, { volume: 0.4, pitch: 0.6 }) } f.moving = false } else if (f) { g.shake(0.25); fx('land', f.e.pos); c.pop(e.id!, text`Falls!` /* over a fighter */, 'big') } break
        case 'die': case 'down': if (f) {
          f.moving = true; const flat = e.kind === 'fall', F = f, end = r.S.over && !r.team(f.u.side).length; if (!flat) { if (end || r.def(f.u).boss) { c.close(from?.e.pos ?? f.e.pos, f.e.pos, 1.3); if (this.speed < 3) g.slowmo(0.3, 0.7) } this.move(f, 'die', { hold: true, speed: 1.25 }); sfx('die', f.e.pos, { volume: 0.7 }) } f.ring.visible = false; if (e.t === 'down') { F.lies = true; c.pop(e.id!, text`Down!` /* over a fighter who has fallen */, 'bad'); if (flat) st.at(e.i!, 0, f.e.pos), f.e.stop?.(0), this.move(f, 'die', { hold: true, speed: 9 }); f.moving = false; await this.wait(0.4) } else { for (const x of f.fx.values()) x.stop(); f.fx.clear(); const gone = () => { F.gone = true; F.moving = false; F.e.visible = false }; if (flat) gone(); else g.after(0.95, () => { if (F.gone) return; fx('puff', F.e.pos); gone() }); await this.wait(0.22) } } break
        case 'raise': if (f) { f.lies = false; f.e.stop?.(0.1); this.move(f, 'get_up'); fx('levelup', f.e); c.hp(e.id!, e.hp); f.ring.visible = true; await this.wait(0.5) } break
        case 'heal': if (f) { fx('heal', f.e); sfx('heal', f.e.pos); c.hp(e.id!, e.left); if (e.n) c.pop(e.id!, `+${num(e.n)}`, 'good'); await this.wait(0.2) } break
        case 'shield': if (f) { c.pop(e.id!, text`Shield ${e.n}` /* so many blows it takes */, 'good'); sfx('shield', f.e.pos); c.hp(e.id!, f.u.hp); this.states(f) } break
        case 'again': if (f) { fx('buff', f.e); c.pop(e.id!, text`Once more!` /* over a fighter who may act again */, 'good') } break
        case 'rage': if (f) { c.close(f.e.pos, f.e.pos, 1.2); this.move(f, 'roar'); sfx('roar', f.e.pos); c.banner(r.def(f.u).title, text`is furious` /* below the name of a boss */, true); fx('shockwave', f.e.pos); g.shake(0.5); await this.wait(1) } break
        case 'state': if (f) { if (e.n) { const s = STATES[e.k as keyof typeof STATES]; c.pop(e.id!, s.name, s.good ? 'good' : f.u.side === 'hero' ? 'bad' : 'note') } this.states(f) } break
        case 'swap': { const o = this.all.get(e.b), x = f; if (x && o) { fx('teleport', x.e.pos); fx('teleport', o.e.pos); sfx('teleport', x.e.pos); await this.wait(0.15); st.at(e.i!, 0, x.e.pos); st.at(e.from, 0, o.e.pos); await this.wait(0.15) } break }
        case 'spawn': { const u = r.unit(e.id!); if (!u || u.dead) break; const q = this.all.get(u.id) ?? this.make(u); st.at(u.i, 0, q.e.pos); q.e.visible = true; q.ring.visible = true; c.look(q.e.pos); fx(e.by ? 'summon' : 'appear', q.e.pos, { scale: 0.8 }); this.move(q, 'jump'); await this.wait(0.25); break }
        case 'exit': if (f) { fx('vanish', f.e); sfx('checkpoint', f.e.pos); f.gone = true; f.e.visible = f.ring.visible = false; c.pop(e.id!, text`Through!` /* over a fighter who got to the other side */, 'good'); await this.wait(0.3) } break
        case 'mark': if (f) { const ab = r.abilities[e.ab]; f.want = yawOf(st.x(e.i!) - f.e.pos.x, st.z(e.i!) - f.e.pos.z); c.look(_a.copy(f.e.pos).lerp(st.at(e.i!), 0.4).clone()); this.move(f, 'roar', { speed: 1.4 }); c.pop(e.id!, text`${ab.label}: next turn!` /* a blow that is announced */, 'foe'); sfx('alarm', f.e.pos, { volume: 0.35 }); st.region('warn', r.S.marks.flatMap((m) => (r.live(r.unit(m.by)) ? m.cells : [])), { color: '#ff3a2a', fill: 0.34, stripes: true, pulse: true, lift: 3 }); await this.wait(0.55) } break
        case 'wave': c.banner(text`More of them!` /* more foes come */, e.text ?? '', true); sfx('horn'); await this.wait(0.8); break
        case 'boom': { const at = st.at(e.i!, 0.4); fx('explosion', at, { scale: 1.3 }); c.look(at, true); g.shake(0.6); const had = st.drop(e.i!); void had; await this.wait(0.2); break }
        case 'tree': { const x: any = st.drop(e.i!, true), w = Math.PI * 2 * e.d / r.dirs; if (x && !quiet) { x.scale.y = 1; sfx('break_wood', x.pos); const ax = new Vector3(Math.cos(w), 0, Math.sin(w)); await this.tween({ k: 0 }, { k: 1 }, 0.5, { ease: 'in', step: (k: number) => { x.quat.setFromAxisAngle(ax, k * 1.5) } }); g.shake(0.45); for (const i of e.cells) fx('dust', st.at(i), { scale: 1.3 }); sfx('impact_wood', x.pos); await this.wait(0.12) } x?.remove(); break }
        case 'slide': { for (const [k, i] of e.cells.entries()) { fx('explosion_small', st.at(i, 0.3), { color: '#ffffff', sfx: false }); fx('dust', st.at(i), { color: '#ffffff', scale: 2.2, sfx: false }); if (!k) sfx('rocket', st.at(i), { pitch: 0.5 }); await this.wait(0.09) } g.shake(0.4); break }
        case 'thing': {
          if (e.roll) { const x: any = st.drop(e.i!, true); if (x) { sfx('impact_stone', x.pos); for (let k = 1; k < e.roll.length; k++) { const a = x.pos.clone(), b = st.at(e.roll[k]), dx = b.x - a.x, dz = b.z - a.z; c.look(b); if (r.gap(e.roll[k])) b.y = -6; const l = Math.hypot(dx, dz) || 1, ax = new Vector3(dz / l, 0, -dx / l), q0 = x.quat.clone(); await this.tween({ k: 0 }, { k: 1 }, b.y < -4 ? 0.5 : 0.12, { ease: 'linear', step: (t: number) => { x.pos.lerpVectors(a, b, t); x.quat.setFromAxisAngle(ax, t * 2.6).multiply(q0) } }); fx('dust', b, { sfx: false }) } x.remove() } g.shake(0.3) }
          else if (e.open) { const x: any = st.has(e.i!); sfx('door_open', st.at(e.i!)); if (x) await this.tween(x.part('leaf').rotation, { y: -1.7 }, 0.18) } else if (e.gone) { const x: any = st.has(e.i!); if (x && !e.burnt && !['tree', 'pillar'].includes(e.k)) { st.drop(e.i!, true); if (!quiet) g.shatter(x, { from: from?.e.pos } as any); x.remove?.(); sfx(e.k === 'heart' ? 'break_glass' : 'break_wood', st.at(e.i!)) } } else if (e.put) { if (!e.quiet) { sfx('impact_wood', st.at(e.i!)); fx('dust', st.at(e.i!)) } } else { const x: any = st.has(e.i!); if (x) { x.flash('#ffffff', 0.5, 0.1); sfx('impact_wood', x.pos); const p0 = x.pos.x; void this.tween(x.pos, { x: p0 + 0.1 }, 0.05).then(() => this.tween(x.pos, { x: p0 }, 0.08)) } } break }
        case 'fire': st.burn(e.i!, true); if (!quiet) sfx('flame', st.at(e.i!), { volume: 0.5 }); await this.wait(0.05); break
        case 'out': st.burn(e.i!, false, !quiet); break
        case 'smoke': if (e.i !== undefined) st.smoke(e.i, e.n > 0); break
        case 'tile': if (e.to === 'i') fx('frost', st.at(e.i!)); else if (e.to === '~') { fx('splash', st.at(e.i!)); sfx('break_glass', st.at(e.i!)) } break
        case 'over': await this.wait(0.4); break
      }
    }
    void shotTo; void this.flip; this.busy = false; if (this.skipping) this.skipping = 0
  }
  cheer() { for (const f of this.all.values()) if (!f.gone && f.u.side === 'hero' && !f.u.down) this.move(f, 'cheer', { loop: true }) }
}

import { type Game } from 'geco'
import { AT, COL, LEVEL, type P2, type State } from './data'
import { mount, type Models } from './models'

export type Foe = any
interface Kind { hp: number, cinders: number, name: string }
export const KINDS: Record<string, Kind> = {
  husk: { hp: 52, cinders: 2, name: 'Ash Husk' }, hound: { hp: 36, cinders: 2, name: 'Cinder Hound' }, caller: { hp: 42, cinders: 3, name: 'Ashcaller' },
  brute: { hp: 230, cinders: 7, name: 'Cairn Brute' }, alpha: { hp: 260, cinders: 6, name: 'The Pack Mother' }, knight: { hp: 390, cinders: 12, name: 'Ser Aldric, the Oathbroken' },
}

export function foes(g: Game, m: Models) {
  const s = g.state as State, lv = LEVEL[g.option('difficulty') ?? 'Normal'] ?? LEVEL.Normal, faces = [m.mask(0), m.mask(1), m.mask(2)]
  const base = (kind: string, at: P2 | [number, number, number]) => ({ pos: at as any, rot: Math.PI + g.range(-0.6, 0.6), hp: Math.round(KINDS[kind].hp * lv.hp), team: 'ash', name: KINDS[kind].name, corpse: 3 })

  function spawn(kind: string, at: P2, o: { roam?: number, tag?: string } = {}): Foe {
    const b = base(kind, at), tag = ['enemy', kind, ...(o.tag ? [o.tag] : [])], roam = o.roam ?? 2, leash = 34; let e: Foe
    if (kind === 'husk') {
      e = g.character('guard_m_1', { ...b, tag, color: '#a39ba0', speed: 4.2, hold: { right: 'sword_1' }, brain: { kind: 'melee', damage: 12 * lv.hurt, sight: 15, roam, leash, signs: true, windup: 0.55, cooldown: 1.7 } }); e.wear('hat', false); mount(e, /head$/i, faces[0].copy(), 0.1, 0.06, 1.25)
    } else if (kind === 'hound') {
      e = g.creature({ kind: 'wolf', colors: { main: '#39333b', second: '#6b5a58', belly: '#ff7a2a', accent: '#ff7a2a', eyes: '#ffb347' }, spikes: 'back', snout: 'jaws', teeth: 'sharp', eyes: 'glow', ears: 'cat', tuft: 'mane', sizes: { head: 0.82 } as any }, { ...b, tag, tall: 1.4, speed: 7.2, brain: { kind: 'melee', damage: 9 * lv.hurt, sight: 19, roam, leash: 40, attacks: [{ kind: 'leap', r: 2, windup: 0.55, far: 8, damage: 15 * lv.hurt }], cooldown: 1.9, aggression: 0.8 } })
    } else if (kind === 'alpha') {
      e = g.creature({ kind: 'wolf', colors: { main: '#2a2429', second: '#8a4630', belly: '#ff8a3a', accent: '#ff7a2a', eyes: '#ffd060' }, spikes: 'back', snout: 'jaws', teeth: 'sharp', eyes: 'glow', ears: 'cat', tuft: 'mane', sizes: { head: 0.8 } as any }, { ...b, tag, tall: 2.5, speed: 7, brain: { kind: 'melee', damage: 15 * lv.hurt, sight: 40, attacks: ['leap', { kind: 'charge', r: 11, w: 2.2, windup: 0.9 }, { kind: 'ring', r: 6, hole: 2, windup: 1 }], cooldown: 1.7, aggression: 0.9 } })
    } else if (kind === 'caller') {
      e = g.character('assassin_f', { ...b, tag, color: '#a08fa6', speed: 3.6, hold: { right: 'toy_staff_ruby' }, brain: { kind: 'ranged', damage: 10 * lv.hurt, sight: 21, range: 16, roam, leash, signs: true, cooldown: 2.6, shot: { speed: 13, color: COL.ember }, attacks: [{ kind: 'volley', count: 3, r: 1.9, windup: 1.1, damage: 13 * lv.hurt, far: 15, fx: 'explosion_small', cooldown: 4 }] } }); mount(e, /head$/i, faces[1].copy(), 0.1, 0.07, 1.25)
    } else if (kind === 'brute') {
      e = g.character('toy_golem', { ...b, tag, tall: 3.2, color: '#6f6a70', speed: 2.9, brain: { kind: 'melee', damage: 20 * lv.hurt, sight: 14, roam, leash, attacks: [{ kind: 'slam', r: 3.4, windup: 0.95, damage: 24 * lv.hurt, rest: 1.3 }, { kind: 'ring', r: 6.5, hole: 2.2, windup: 1.25, damage: 18 * lv.hurt, rest: 1.5 }], cooldown: 2 } } as any)
      mount(e, /spine|chest|torso/i, m.golemcore.copy(), 0.25, 0.55, 1.5); e.weight = 5; shroud(e)
    } else {
      e = g.character('knight_dark', { ...b, tag, tall: 2.25, speed: 4.4, hold: { right: 'sword_long', left: 'shield_heater' }, brain: { kind: 'melee', damage: 17 * lv.hurt, sight: 17, leash: 24, roam: 0, attacks: [{ kind: 'cone', r: 4, arc: 2.2, windup: 0.75, rest: 0.8 }, { kind: 'charge', r: 11, w: 1.8, windup: 0.9, rest: 1.2 }, { kind: 'leap', r: 3, windup: 0.85, rest: 1.1 }], cooldown: 1.25, aggression: 0.9 } }); mount(e, /head$/i, faces[1].copy(), 0.14, 0.13, 1.7); e.immune = ['freeze']
    }
    e.data.kind = kind; return e
  }

  /** Ash armour: blows glance off until fire takes it away. */
  function shroud(e: Foe) { if (e.data.shroud) return; e.data.shroud = true; const big = e.is('boss'), o = m.shards.copy(); o.scale.setScalar(big ? 1.95 : 1.75); g.scene.add(o); g.frame(() => { if (!e.data.shroud || !e.alive) { o.removeFromParent(); return } o.position.copy(e.pos); o.position.y += Math.sin(g.time * 1.7) * 0.08; o.rotation.y = g.time * 0.7; const c = g.camera.three.position; o.visible = e.object.visible && c.distanceTo(o.position) > (big ? 4.2 : 3) }); e.tint('#b4bac8', 0.55) }
  function strip(e: Foe, seconds = 0) {
    if (!e.data.shroud) return; e.data.shroud = false; e.tint(null); g.fx('debris', e.center ?? e.pos, { scale: 1.6 }); e.data.bare = seconds ? g.time + seconds : Infinity
    g.fx('hit_crit', e.center ?? e.pos, { scale: 2, color: COL.ember }); g.fx('puff', e.center ?? e.pos, { scale: 2.4 }); g.sfx('break_stone', { at: e }); g.shake(0.35, e.pos); g.hitstop(0.09); g.hud.popup(e, 'Ash armour burnt away!', { color: COL.gold }); e.brain?.cancel(); e.brain?.daze(2.2); g.emit('stripped', e)
  }

  g.on('incoming', 'enemy', (e: Foe, i: any) => {
    if (i.kind === 'fire') { strip(e, e.is('boss') ? 13 : 0); return }
    if (!i.soft && i.from?.player) i.amount *= power(); if (e.data.shroud && !i.soft) { i.amount *= 0.3; if (e.data.told !== true || g.chance(0.25)) { e.data.told = true; g.hud.popup(e, 'Ash armour: use fire', { color: '#c4cbe0' }) } g.sfx('hit_metal', { at: e, volume: 0.6 }) }
    if (e.data.shroud === false && !e.is('boss')) i.amount *= 1.25
  })
  const power = () => (1 + 0.15 * (s.up.blade ?? 0)) * (s.relics.sword ? 1.3 : 1)

  g.on('death', 'enemy', (e: Foe) => {
    if (e.is('boss')) return; s.kills++; g.fx('embers', e.center ?? e.pos, { seconds: 1.2, scale: 0.9, sfx: false }); const n = KINDS[e.data.kind]?.cinders ?? 2, hurt = (g.players[0].entity?.hp ?? 100) < 60
    if (hurt && g.chance(0.45)) g.loot(e, { heart: 1 }, (_: string, who: any) => who.heal(15))
    for (let k = 0; k < n; k++) { const a = g.range(0, 6.28), r = g.range(0.8, 1.7), x = e.pos.x + Math.sin(a) * r, z = e.pos.z + Math.cos(a) * r; g.pickup({ shape: 'orb', color: COL.ember, scale: 0.55, pos: [x, Math.max(g.groundAt(x, z), e.pos.y - 1) + 0.45, z], toss: e.center ? [e.pos.x, e.pos.y + 1, e.pos.z] : e.pos, magnet: 6, r: 1.1, life: 40, sfx: false, get: () => { s.cinders += 2; g.sfx('coin', { volume: 0.4, pitch: 0.75 + k * 0.05 }) } }) }
  })

  /** Firelight burns the Ashen and strips their armour. */
  function firelight(fires: { x: number, z: number, r: number }[]) {
    for (const e of g.all('enemy') as Foe[]) for (const f of fires) if (Math.hypot(e.pos.x - f.x, e.pos.z - f.z) < f.r) { if (e.data.shroud) strip(e, e.is('boss') ? 13 : 0); if (!e.afflicted('burn') && !e.is('boss')) e.afflict('burn', { seconds: 1.5, damage: 3 }); break }
  }
  return { spawn, shroud, strip, firelight, lv, faces }
}
export type Foes = ReturnType<typeof foes>
export const inArena = (p: { x: number, z: number }) => Math.hypot(p.x - AT.arena[0], p.z - AT.arena[1]) < 23

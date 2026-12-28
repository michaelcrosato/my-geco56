// What makes each kingdom its own: the toy train, the wandering road, the cold; and the cat, who belongs to nobody.
import { type Built, type Entity, type Game, type Siege, vec, yawOf } from 'geco'
import { voice } from 'geco/kit/fray'
import { TRAIN, WARM, type Kingdom } from './data'
import type { Bramble } from './hero'
import type { Workshop } from './models'
import type { Towers } from './towers'

const isFire = (b: Built) => b.kind === 'fire' || b.kind === 'dragon' || b.kind === 'forge'
export interface Rail { now(): boolean; readonly rest: number }

/** The train that runs when the player says so. */
export function railway(g: Game, S: Siege, K: Kingdom, shop: Workshop): Rail {
  const o = { line: K.rail!, every: 0, damage: TRAIN.damage(1), label: 'The train is coming!', color: '#c8402f' }, T = S.train(o as any); let rest = 0
  const [x, z] = K.signal!, box = shop.signal().put({ pos: [x, g.groundAt(x, z), z], rot: 0.35, tag: ['gate', 'signal'] as any, body: 'none', scale: 0.95 } as any) as any, lamp = shop.lampOn().copy(); box._ob.add(lamp); lamp.position.set(0.56, 1.94, 0); box.data.radius = 0.95; box.name = 'Signal box'
  const now = () => { if (rest > 0 || T.on || g.over) { g.sfx('ui_denied' as any, { volume: 0.4 }); g.hud.popup(box, `${Math.ceil(rest)} s`, { size: 0.9 }); return false } o.damage = TRAIN.damage(Math.max(1, S.n)); if (!T.now()) return false; rest = TRAIN.every; g.sfx('bell', { at: box, volume: 0.6 }); g.emit('signal'); return true }
  box.data.$run = now; box.data.$can = () => rest <= 0 && !g.over; let arm = 0
  g.update((dt) => { rest = Math.max(0, rest - dt) }); g.frame((dt) => { arm += ((rest > 0 ? 0 : 0.75) - arm) * Math.min(1, dt * 6); const a = box.part('arm'); if (a) a.rotation.z = arm; lamp.visible = rest <= 0 && (g.time * 1.6) % 1 < 0.7; lamp.scale.setScalar(1 + Math.sin(g.time * 5) * 0.12) })
  return { now, get rest() { return rest } }
}

/** Towers that cannot shoot for a while: under ice, or asleep. Taps set them free. */
export interface Locks { lock(b: Built, how: 'ice' | 'dust', taps: number, seconds: number): void; free(b: Built): void; readonly list: Built[] }
export function locks(g: Game, shop: Workshop): Locks {
  const on = new Map<Built, { how: string; left: number; until: number; body?: any; fx?: any; hit: number }>()
  const free = (b: Built, tapped = false) => { const L = on.get(b); if (!L) return; on.delete(b); b.free(); if (b.alive && b.gun) b.gun.paused = false; L.body?.removeFromParent(); L.fx?.stop?.(); if (L.how === 'ice') { g.fx('debris', [b.pos.x, b.pos.y + 0.9, b.pos.z], { color: '#c8f0ff', scale: 0.9, sfx: false }); voice(g, 'shatter', b, { gap: 0 }) } if (tapped) g.hud.popup([b.pos.x, b.pos.y + 2.2, b.pos.z], L.how === 'ice' ? 'Thawed!' : 'Awake!', { color: '#bff0ff', crit: true }) }
  g.update(() => { for (const [b, L] of on) { if (!b.alive || g.time > L.until) { free(b); continue } if (b.gun) b.gun.paused = true } })
  g.frame((dt) => { for (const [b, L] of on) { L.hit = Math.max(0, L.hit - dt * 5); if (L.body) { L.body.scale.setScalar(1 + L.hit * 0.1); L.body.position.x = b.pos.x + Math.sin(g.time * 60) * L.hit * 0.05 } } })
  return {
    get list() { return [...on.keys()] }, free: (b) => free(b, true),
    lock(b, how, taps, seconds) {
      if (on.has(b) || !b.gun || !b.ready) return; const L: any = { how, left: taps, until: g.time + seconds, hit: 0 }; on.set(b, L); b.gun.paused = true
      if (how === 'ice') { L.body = shop.ice().copy(); L.body.position.copy(b.pos); L.body.traverse((o: any) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.72; o.castShadow = false } }); g.scene.add(L.body); g.fx('frost', b, { scale: 0.9, sfx: false }); voice(g, 'frost_hit', b, { gap: 0.05 }) } else L.fx = g.fx('sleep' as any, [b.pos.x, b.pos.y + 1.8, b.pos.z], { seconds })
      b.hold('none', { taps, seconds: seconds + 1, press: (left) => { L.left = left; L.hit = 1; g.fx(how === 'ice' ? 'hit_spark' : 'puff', [b.pos.x, b.pos.y + 1.1, b.pos.z], { scale: 0.9, sfx: false }); g.sfx({ body: 'glass', freq: 1300 + (taps - L.left) * 300, seconds: 0.18, hit: 0.001 } as any, { at: b, volume: 0.7 }) }, end: (freed) => free(b, freed) })
    },
  }
}

/** The cold that creeps over Frostholm. */
export function cold(g: Game, S: Siege, T: Towers, L: Locks) {
  const warm = (b: Built) => isFire(b) || T.B.built.some((f) => isFire(f) && f.ready && Math.hypot(f.pos.x - b.pos.x, f.pos.z - b.pos.z) <= WARM)
  const snap = (most = 3 + Math.floor(S.n / 4)) => {
    if (g.over) return; g.hud.banner('Cold snap!', g.ui.touch ? 'Tap a frozen tower to break the ice' : 'Choose a frozen tower to break the ice'); g.sfx('blizzard' as any, { volume: 0.5 }); g.emit('cold'); g.ambience('blizzard' as any); g.after(16, () => g.ambience('tundra' as any))
    for (const f of T.B.built) if (isFire(f) && f.ready) { g.decal('ring', f.pos, { size: WARM * 2, seconds: 6, color: '#ffa040', glow: 1.5 }); g.fx('pulse', f, { color: '#ffb060', scale: WARM / 3.4, sfx: false, shake: false }) }
    const soon = T.B.built.filter((b) => b.gun && b.ready && !warm(b)).sort((a, b) => b.gun!.total - a.gun!.total).slice(0, most)
    for (const b of soon) { const m = g.hud.marker(b, { icon: 'snowflake', color: '#9fe0ff' } as any); g.after(3.2, () => m.remove()) } for (let i = 0; i < 26; i++) g.after(i * 0.13, () => g.fx('wind' as any, [g.range(-13, 13), g.range(0.6, 2.4), g.range(-7, 7)], { color: '#e8f6ff', seconds: 0.6, sfx: false }))
    g.after(3.2, () => { soon.forEach((b, i) => g.after(i * 0.16, () => { if (b.alive && !warm(b)) L.lock(b, 'ice', 2, 13) })); if (soon.length) g.camera.shake(0.12); else if (T.B.built.length) g.hud.toast('All warm. Well built!', { icon: 'fire', kind: 'good' }); g.emit('frozen', soon.length) })
  }
  return { snap, warm }
}

/** What the bosses can do besides walking. */
export function bosses(g: Game, S: Siege, T: Towers, L: Locks, K: Kingdom, chill?: (n?: number) => void) {
  g.on('boss', (e: Entity) => {
    const kind = e.data.kind, line = K.boss[kind]; if (line) g.after(1.2, () => g.say('Grandpa', line, { seconds: 4.5 } as any)); g.music({ style: 'battle' }); e.on('death', () => { if (S.n < S.waves.length) tune(g, K) })
    const at = kind === 'king' ? [0.8, 0.55, 0.3] : kind === 'empress' ? [0.75, 0.4] : [0.7, 0.35]; let done = 0; const road = Math.max(0, S.roads.indexOf((e as any)._route?.r))
    e.on('hurt', () => {
      if (!e.alive || done >= at.length || e.hp > e.maxHp * at[done]) return; done++; (e as any).play?.('roar'); const call = (foe: string, n: number) => { for (let i = 0; i < n; i++) g.after(0.25 + i * 0.28, () => { if (e.alive) { const x = S.spawn(foe, road, Math.max(0.5, e.along - 0.8 + (i % 3) * 0.7), S.waves[S.n - 1]?.hp ?? 1); g.fx('puff', x, { scale: 0.7, sfx: false }) } }) }
      g.camera.shake(0.25); g.fx('shockwave', e, { scale: 0.7, sfx: false })
      if (kind === 'baron') { g.sfx('human_whistle', { at: e, volume: 0.8 }); g.hud.banner('He whistles for his mice', ''); call('mouse', 5); e.data.rush = g.time + 2.4 }
      else if (kind === 'scarab') { g.hud.banner('She curls up', 'Only magic and fire get through the shell'); e.data.shell = g.time + 4; call('beetle', 3) }
      else if (kind === 'empress') { g.hud.banner('Sleeping dust!', g.ui.touch ? 'Tap the sleeping towers' : 'Choose the sleeping towers to wake them'); g.fx('poison', e, { color: '#d8a0ff', scale: 1.4, seconds: 1.5, sfx: false }); for (const b of g.near(e, 5.2, 'building') as any[]) if (b.gun) L.lock(b, 'dust', 2, 8) }
      else if (kind === 'king') { if (done === 2 && chill) { g.hud.banner('He opens the window', ''); chill(6) } else { g.hud.banner('To me, my rats!', ''); call(done === 1 ? 'mouse' : 'beetle', done === 1 ? 6 : 4) } e.data.rush = g.time + 1.6 }
    })
    e.on('incoming', (i: any) => { if (g.time < (e.data.shell ?? 0) && !/magic|fire|frost|burn/.test(i.kind ?? '')) { i.amount *= 0.12; g.fx('sparks', e, { scale: 0.5, sfx: false }) } })
  })
}
export function tune(g: Game, K: Kingdom) { if (K.id === 'vale') g.music({ style: 'folk' }); else if (K.id === 'dunes') g.music({ style: 'eastern' }); else g.music({ style: 'winter' }) }

/** Mittens. In the Vale she swats mice; later she would rather have a tower. */
export function cat(g: Game, S: Siege, K: Kingdom, shop: Workshop) {
  const c = K.cat, W = S.giant({ side: c.side, waves: c.waves, model: () => shop.paw().copy(), label: c.side === 'friend' ? 'Mittens has seen the mice' : 'Mittens wants to play', taps: 4, seconds: 8, damage: 160, r: 2.3, pay: 25 })
  g.on('giant', () => { g.sfx('cat_meow_1', { volume: 0.8 }); if (!g.save.met_cat) { g.save.met_cat = 1; g.after(1.4, () => { if (c.side === 'friend') g.say('Grandpa', 'Oh! That is only Mittens. For once she is useful.', { seconds: 4 } as any); else g.say('Grandpa', 'Mittens, no! Leave that tower alone!', { seconds: 3.5 } as any) }) } }); g.on('giant_gone', (won: boolean) => { if (won) g.sfx('cat_hiss', { volume: 0.6 }) }); return W
}
/** Everything that changes how fast a foe walks and how much it is hurt, in one place. */
export function footwork(g: Game, S: Siege, H: Bramble) {
  g.update(() => { for (const e of S.foes) { if (!e.alive) continue; if (e.is('boss')) { if ((e.data.shell ?? 0) > g.time) e.haste = 0.05; else if ((e.data.rush ?? 0) > g.time) e.haste = 2.2; else if (e.data.rush || e.data.shell) { e.haste = 1; e.data.rush = e.data.shell = 0 } } else e.haste = H.held.has(e) ? 0 : e.data.hexed ? 0.45 : 1 } })
  const spawn = S.spawn.bind(S); (S as any).spawn = (...a: any[]) => { const e = (spawn as any)(...a) as Entity; e.on('incoming', (i: any) => { if (e.data.hexed) i.amount *= 1.6 }); return e }
}
export { vec, yawOf }

// Dame Bramble, the hedgehog knight. The player aims, the castle flings her, she lands as a ball of spikes and holds the road for a while.
import { type Built, type Builder, type Entity, type Game, type Player, type Siege, vec, clamp, yawOf } from 'geco'
import { voice } from 'geco/kit/fray'
import { HERO } from './data'
import type { Workshop } from './models'

export interface Bramble { aim(p?: Player): boolean; cancel(): void; launch(x: number, z: number): boolean; readonly aiming: boolean; readonly rest: number; held: Set<Entity>; who: any; state: string }
const SHOUTS = ['For the cheese!', 'Make way!', 'Mind the spikes!', 'Here I come!', 'Off my table!'], HOME = ['Back to my post.', 'That will teach them.', 'Next, please.']

export function bramble(g: Game, S: Siege, B: Builder, shop: Workshop): Bramble {
  const keep = S.keep!, board = g.boards[0], home = vec(keep.pos.x, 0, keep.pos.z); { let best = -9; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, x = keep.pos.x + Math.cos(a) * 1.75, z = keep.pos.z + Math.sin(a) * 1.75, v = Math.min(1, board.toRoad(x, z)) + Math.min(0.8, board.toEdge(x, z)) - Math.abs(z - keep.pos.z + 1.2) * 0.12; if (v > best) { best = v; home.set(x, g.groundAt(x, z), z) } } }
  const who = g.creature({ kind: 'hedgehog', hat: 'viking', lids: -0.2, mouth: 'smile', extra: ['brows'], colors: { main: '#a06a3c', belly: '#ffe6c4', second: '#5c3820' } } as any, { pos: [home.x, home.y, home.z], tall: 1.5, physics: 'none', team: 'home', tag: 'hero', name: 'Dame Bramble', hold: { right: 'sword_bronze', left: 'shield_round' } } as any) as any
  who.yaw = yawOf(-Math.sign(home.x), 0); const ball = shop.ball().copy(); ball.visible = false; g.scene.add(ball); let trail: any
  const snapOff = vec(); let px = 0, py = 0
  let state = 'home', aiming = false, rest = 0, t0 = 0, blow = 0, by: Player = g.player, speed = 1, from = vec(), to = vec(), leaves = 0, dragged = false, since = 0; const held = new Set<Entity>(), at = vec(), pick = () => (B as any).picker
  const mark = g.model((m) => { m.paint('#ffd84a', 'neon'); m.ring(HERO.reach, 0.05).at(0, 0.06); m.ring(0.35, 0.05).at(0, 0.06); m.around(4, HERO.reach * 0.72, () => m.box(0.08, 0.03, 0.7, 0.01).at(0, 0.05)); m.part('float', [0, 1.6, 0], () => m.cone(0.3, 0.6, 4).turn(Math.PI).at(0, 1.6, 0)) }, { shape: 'none' }).copy(); mark.visible = false; g.scene.add(mark); mark.traverse((o: any) => { o.castShadow = false; if (o.isMesh) o.renderOrder = 4 })
  const snap = (x: number, z: number) => { const [w, d] = board.size; at.set(clamp(x, -w / 2 + 0.8, w / 2 - 0.8), 0, clamp(z, -d / 2 + 0.8, d / 2 - 0.8)); let bd = 2.2, on: any; for (const r of S.roads) { const n = r.near([at.x, 0, at.z] as any); if (n.dist < bd) { bd = n.dist; on = r.at(n.d).pos } } if (on) at.set(on.x, 0, on.z); at.y = g.groundAt(at.x, at.z) }
  const done = () => { aiming = false; mark.visible = false; g.speed = speed; const k = pick(); if (k) k.enabled = true; g.emit('aim', false) }
  const api: Bramble = {
    held, who, get aiming() { return aiming }, get rest() { return rest }, get state() { return state },
    aim(p = g.player) {
      if (aiming) { api.cancel(); return false } if (g.over || g.demo) return false; if (rest > 0 || state !== 'home') { g.sfx('ui_denied' as any, { volume: 0.4 }); g.hud.popup(who, state === 'home' ? `${Math.ceil(rest)} s` : 'Busy!', { size: 0.9 }); return false }
      for (const l of [...((g.ui as any).nav?.layers ?? [])]) if (l.light) l.back?.(); by = p; aiming = true; px = p.input.pointer.x; py = p.input.pointer.y; dragged = false; since = g.time; speed = g.speed; g.speed = 0.4; const k = pick(); if (k) k.enabled = false; let best: Entity | undefined, most = 0; for (const e of S.foes) { if (e.is('flying')) continue; const n = S.foes.reduce((q, x) => q + (x.alive && x.dist(e) < HERO.reach ? 1 : 0), 0) + e.along * 0.001; if (n > most) { most = n; best = e } } const r = S.roads[0].at(S.roads[0].length * 0.6).pos; snap(best ? best.pos.x : r.x, best ? best.pos.z : r.z); const q = p.input.pointer; if (!g.ui.touch && q.active && q.ground && /key|mouse/.test(String(p.device))) snap(q.ground.x, q.ground.z); mark.visible = true; g.sfx('ui_open' as any, { volume: 0.5 }); g.emit('aim', true); return true
    },
    cancel() { if (aiming) done() },
    launch(x, z) {
      if (aiming) done(); if (rest > 0 || state !== 'home' || g.over) return false; snap(x, z); to.copy(at); from.copy(home); state = 'fly'; t0 = g.time; rest = HERO.every; who.visible = false; ball.visible = true; ball.position.copy(from); trail?.remove?.(); trail = g.trail(ball as any, { color: '#ffe2a0', width: 0.35 }) as any
      if (seldom()) g.speak(who, g.pick(SHOUTS)); g.sfx('bounce', { at: keep, volume: 0.8 }); g.sfx('whoosh', { at: keep, volume: 0.8, pitch: 0.8 }); g.fx('puff', home, { scale: 1.4, sfx: false }); g.camera.shake(0.1); void g.telegraph({ shape: 'circle', at: [to.x, to.y, to.z], size: HERO.reach, seconds: 0.85, color: '#ffd84a' }); g.emit('hero', to); return true
    },
  }
  let spoke = -99; const seldom = () => { if (g.time - spoke < 9 && g.time >= spoke) return false; spoke = g.time; return true }
  keep.addTag('gate'); keep.data.$run = () => api.aim(); keep.data.$can = () => rest <= 0 && state === 'home' && !g.over
  const land = () => {
    ball.visible = false; who.visible = true; who.pos.copy(to); state = 'fight'; leaves = g.time + HERO.stay; blow = g.time + 0.7; g.fx('slam', to, { scale: 1.25 }); g.fx('stars', to, { scale: 0.9, sfx: false }); g.decal('crack', to, { size: 3, seconds: 9 }); g.camera.shake(0.45); g.hitstop(0.07); g.inputs && g.input.rumble?.(0.7, 0.25); who.play('stomp')
    for (const e of g.near(to, HERO.reach + 0.3, 'enemy') as any[]) { if (e.is('flying')) continue; e.hurt(HERO.slam(S.n) * (e.is('boss') ? 1.4 : 1), { from: who, kind: 'blast', crit: true }); if (e.alive) e.afflict('stun', { seconds: 1.3 }) }
  }
  g.update((dt) => {
    rest = Math.max(0, rest - dt); if (g.demo) return; const n = S.n
    if (aiming) {
      const i = by.input, p = i.pointer; p.taken = true; (S as any).hand = (S as any).clock /* the view stands still under the finger, and shows the whole board */; { const v = (S as any).view; if (v) { v.share *= 0.72; (S as any).near += (1 - (S as any).near) * 0.28 } } if (g.over) { api.cancel(); return }
      const l = Math.hypot(i.move.x, i.move.y); if (l > 0.12) { const d = i.dir, real = dt / Math.max(0.1, g.speed); snapOff.x += d.x * 11 * real; snapOff.z += d.z * 11 * real; snap(snapOff.x, snapOff.z) } else snapOff.copy(at)
      if (g.time - since > 0.06 && (i.pressed('cancel') || p.alt)) { api.cancel(); return }
      if (l <= 0.12 && p.active && (p.down || p.dragX || p.dragY || !g.ui.touch && Math.abs(p.x - px) + Math.abs(p.y - py) > 0.002) && p.ground) { snap(p.ground.x, p.ground.z); if (p.pressed) dragged = true } px = p.x; py = p.y
      if (g.time - since > 0.06 && ((dragged && p.released) || (p.tap && (dragged || !g.ui.touch)) || i.pressed('confirm'))) { api.launch(at.x, at.z); return }
      mark.position.copy(at); return
    }
    if (state === 'fly' || state === 'back') {
      const T = state === 'fly' ? 0.85 : 0.75, k = clamp((g.time - t0) / T), a = state === 'fly' ? from : to, b = state === 'fly' ? to : home; ball.position.lerpVectors(a, b, k); ball.position.y += 0.4 + Math.sin(k * Math.PI) * 4.2; ball.rotation.x += dt * 17; ball.rotation.y = yawOf(b.x - a.x, b.z - a.z)
      if (k >= 1) { trail?.remove?.(); trail = undefined; if (state === 'fly') land(); else { state = 'home'; ball.visible = false; who.visible = true; who.pos.copy(home); who.yaw = yawOf(-Math.sign(home.x), 0); g.fx('land', home, { scale: 0.9 }); who.play('cheer') } } return
    }
    if (state !== 'fight') { for (const e of held) held.delete(e); return }
    // On the road: whoever comes close is held, a few at a time, and she strikes them all.
    for (const e of held) if (!e.alive || e.dist(who) > 1.7) held.delete(e)
    const close = (g.near(who, 1.9, 'enemy') as Entity[]).filter((e) => !e.is('flying')); for (const e of close) if (held.size < HERO.holds && !e.is('boss') && e.dist(who) < 1.25) held.add(e)
    if (close.length) { const e = close[0]; who.yaw = yawOf(e.pos.x - who.pos.x, e.pos.z - who.pos.z) }
    if (g.time >= blow && close.length) { blow = g.time + 0.62; who.play(g.chance(0.5) ? 'swipe' : 'spin'); g.fx('swing', [who.pos.x, who.pos.y + 0.7, who.pos.z], { dir: who.forward, scale: 0.9, sfx: false }); g.sfx('swing', { at: who, volume: 0.5 }); g.after(0.14, () => { for (const e of close) if (e.alive) { e.hurt(HERO.blow(n) * (e.is('boss') ? 1.5 : 1), { from: who, kind: 'pierce' }); g.fx('hit_slash', e, { scale: 0.6, sfx: false }) } voice(g, 'ballista_hit', who, { volume: 0.7 }) }) }
    if (g.time >= leaves) { held.clear(); state = 'jump'; who.play('salute'); if (g.chance(0.4) && seldom()) g.speak(who, g.pick(HOME)); g.after(0.7, () => { state = 'back'; t0 = g.time; who.visible = false; ball.visible = true; g.fx('puff', who, { scale: 1, sfx: false }); g.sfx('jump', { at: who }) }) }
  })
  g.frame(() => { if (!mark.visible) return; mark.rotation.y = g.time * 1.6; const s = 1 + Math.sin(g.time * 14) * 0.04; mark.scale.set(s, 1, s); mark.position.copy(at) }); return api
}
export type { Built }

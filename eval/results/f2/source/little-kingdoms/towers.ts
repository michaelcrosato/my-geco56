// Six towers that split into twelve: how each fights, and the ring of choices at its fork.
import { type Built, type Builder, type Entity, type Game, type Player, type Siege, type TurretOptions, type BuildKindOptions, vec } from 'geco'
import { lob, voice } from 'geco/kit/fray'
import { BRANCHES, TOWERS, type BranchId, type Step, type TowerId } from './data'
import type { Workshop } from './models'

type Fire = (foe: any, self: any) => void
const ground = (e: any) => !e.is('flying')
export interface Towers { B: Builder; branch(b: Built, id: BranchId, free?: boolean): boolean; branches(b: Built): BranchId[]; price(id: BranchId): number; chickens: Map<Entity, any> }

export function towers(g: Game, shop: Workshop): Towers {
  const quiet = { sfx: false, shake: false, light: false } as const, tell = new Map<string, number>()
  const seldom = (key: string, gap: number) => { const t = tell.get(key) ?? -9; if (g.time - t < gap && g.time >= t) return false; tell.set(key, g.time); return true }
  const mouth = (b: Built, out = 0.35) => { const f = b.gun?.target, p = b.local(0, tall(b), 0); if (f) { const d = vec(f.pos.x - b.pos.x, 0, f.pos.z - b.pos.z).normalize(); p.addScaledVector(d, out) } return p }
  const step = (b: Built): Step => { const id = b.kind as any; return id in TOWERS ? TOWERS[id as TowerId].steps[b.stage - 1] : BRANCHES[id as BranchId].steps[b.stage - 3] }, tall = (b: Built) => step(b)?.tall ?? 1.5
  const hit = (b: Built, e: Entity, amount: number, kind: string) => { b.gun!.total += Math.min(amount, e.hp); e.hurt(amount, { from: b, kind }) }
  const near = (b: Built, r: number, ok?: (e: any) => boolean) => (g.near(b, r + 0.6, 'enemy') as Entity[]).filter((e) => Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) <= r && (!ok || ok(e)))
  const arrow = (b: Built, foe: Entity, damage: number, o: any = {}) => g.shoot({ from: b, pos: mouth(b, 0.25), at: foe, damage, tag: 'enemy', lead: true, push: 0, sfx: false, fx: false, speed: 21, r: 0.055, length: 1, color: '#fff0c0', homing: 14, ...o, hit: (x: any, p: any, s: any) => { if (x) b.gun!.total += damage; g.fx('hit_spark', p, { scale: 0.55, ...quiet }); voice(g, 'archer_hit', p); o.hit?.(x, p, s) } } as any)

  const FIRE: Partial<Record<TowerId | BranchId, Fire>> = {
    longbow: (foe, b) => { voice(g, 'ballista', b, { pitch: 1.35 }); g.fx('puff', mouth(b), { scale: 0.25, ...quiet }); arrow(b, foe, b.gun.o.damage * (ground(foe) ? 1 : 2), { speed: 36, length: 2.2, r: 0.09, pierce: 1, homing: 22, kind: 'pierce', color: '#dfeaff', hit: (x: any, p: any) => { if (x) g.fx('hit_crit', p, { scale: 0.6, ...quiet }) } }) },
    volley: (foe, b) => { voice(g, 'archer', b, { pitch: 0.92 }); const all = near(b, b.gun.o.range).sort((x, y) => y.along - x.along).slice(0, b.stage > 3 ? 5 : 3); if (!all.includes(foe)) all[0] = foe; all.forEach((e, i) => g.after(i * 0.035, () => { if (e.alive && b.alive && b.gun) arrow(b, e, b.gun.o.damage, { color: '#c8ffe8' }) })) },
    mortar: (foe, b) => { const at = mouth(b, 0.2), D = b.gun.o.damage, hot = b.stage > 3; voice(g, 'mortar', b); g.fx('muzzle', at, { dir: vec(0, 1, 0), scale: 1, sfx: false }); g.fx('puff', at, { scale: 0.8, ...quiet }); lob(g, at, foe, Math.max(0.7, b.dist(foe) / 7), 3.6, 0.2, (to) => { voice(g, 'mortar_hit', to); const list = g.explode(to, { r: hot ? 2.3 : 2, damage: D, push: 0, from: b, tag: 'enemy', fx: false, shake: 0.14, sfx: false } as any) as any[]; b.gun!.total += D * 0.7 * Math.max(0.5, list?.length ?? 1); g.fx('explosion_small', to, { scale: 1.1, sfx: false, shake: false }); g.fx('dust', to, { scale: 0.9, ...quiet }); g.decal('scorch', to, { size: 1.8, seconds: 6 }); if (hot) { const f = g.fx('fire', to, { scale: 0.8, seconds: 2.6, sfx: false }); void f; let k = 0; const burn = g.every(0.5, () => { if (++k > 5 || !b.alive) { (burn as any).stop?.(); return } for (const e of (g.near(to, 1.7, 'enemy') as any[]).filter(ground)) e.afflict('burn', { seconds: 1.4, damage: 14, from: b }) }) } }) },
    scatter: (foe, b) => { const at = mouth(b, 0.55), dir = vec(foe.pos.x - b.pos.x, 0, foe.pos.z - b.pos.z).normalize(); voice(g, 'cannon', b, { pitch: 1.25 }); g.fx('muzzle', at, { dir, scale: 1.3, sfx: false }); g.camera.shake(0.03)
      for (const e of near(b, b.gun.o.range, ground)) { const d = vec(e.pos.x - b.pos.x, 0, e.pos.z - b.pos.z).normalize(); if (d.dot(dir) < 0.72) continue; hit(b, e, b.gun.o.damage, 'blast'); if (!e.is('boss') && e.alive) e.along = Math.max(0, e.along - 0.55); g.fx('hit_blunt', e, { scale: 0.6, ...quiet }) }
      const C = ['#4aa8e8', '#f2c14a', '#6fc26a', '#e0455f', '#f4f0e6']; for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.3, d = vec(dir.x * Math.cos(a) - dir.z * Math.sin(a), -0.24, dir.x * Math.sin(a) + dir.z * Math.cos(a)); g.shoot({ from: b, pos: at, dir: d, damage: 0, tag: 'nobody', speed: 15, r: 0.075, length: 0.4, life: b.gun.o.range / 16, color: C[i % 5], sfx: false, fx: false } as any) } },
    prism: (foe, b) => { const D = b.data; if (D.on !== foe) { D.on = foe; D.heat = 0 } D.heat = Math.min(1, (D.heat ?? 0) + 0.055); const k = 1 + D.heat * 3; g.beam(b.local(0, tall(b) - 0.35, 0), foe, { kind: 'laser', color: D.heat > 0.7 ? '#fff0b0' : '#ffb52e', width: 0.07 + D.heat * 0.16, seconds: 0.24, power: 1.6 + D.heat * 2 }); if (seldom('prism' + b.id, 0.55)) voice(g, 'mage', b, { pitch: 0.8 + D.heat * 0.9, volume: 0.6 }); if (D.heat > 0.5 && seldom('sizzle' + b.id, 0.4)) g.fx('sparks', foe, { scale: 0.5, color: '#ffc04a', ...quiet }); hit(b, foe, b.gun.o.damage * k, 'magic') },
    hex: (foe, b) => { voice(g, 'mage', b, { pitch: 1.2 }); g.fx('sparkle', mouth(b), { scale: 0.6, color: '#ff8ad8', ...quiet }); arrow(b, foe, b.gun.o.damage, { speed: 12, r: 0.16, length: 0.9, color: '#ff7ad0', kind: 'magic', hit: (x: any, p: any) => { g.fx('hit_magic', p, { scale: 0.8, color: '#ff7ad0', ...quiet }); if (x?.alive && !x.is('boss')) chicken(x, b.stage > 3 ? 4.5 : 3.2) } }) },
    blizzard: (_f, b) => { const r = b.gun.o.range; voice(g, 'frost', b, { pitch: 0.75 }); g.fx('pulse', [b.pos.x, b.pos.y + 0.3, b.pos.z], { color: '#bfeaff', scale: r / 3.4, shake: false, sfx: false, light: false }); for (const e of near(b, r)) { hit(b, e, b.gun.o.damage, 'frost'); e.afflict('slow', { seconds: 1.8, pace: b.stage > 3 ? 0.42 : 0.5, from: b }) } for (let i = 0; i < 3; i++) { const a = g.range(0, 6.28); g.fx('frost', [b.pos.x + Math.cos(a) * r * 0.6, 0.6, b.pos.z + Math.sin(a) * r * 0.6], { scale: 0.45, ...quiet }) } },
    icicle: (foe, b) => { voice(g, 'frost', b, { pitch: 0.9 }); arrow(b, foe, b.gun.o.damage, { speed: 17, r: 0.14, length: 1, color: '#9fdcff', kind: 'pierce', hit: (x: any, p: any) => { g.fx('frost', p, { scale: 0.6, ...quiet }); voice(g, 'frost_hit', p); if (x?.alive) x.afflict('freeze', { seconds: b.stage > 3 ? 2 : 1.4, from: b }) } }) },
    dragon: (foe, b) => { const at = mouth(b, 0.75), dir = foe.pos.clone().sub(at), d = vec(dir.x, 0, dir.z).normalize(); if (seldom('flame' + b.id, 0.3)) { voice(g, 'fire', b, { gap: 0.3 }); g.fx('flamethrower', at, { dir: dir.normalize(), seconds: 0.42, scale: b.gun.o.range / 5.2, sfx: false, light: b.stage > 3 }) } for (const e of near(b, b.gun.o.range)) { if (vec(e.pos.x - b.pos.x, 0, e.pos.z - b.pos.z).normalize().dot(d) < 0.86) continue; hit(b, e, b.gun.o.damage, 'fire'); e.afflict('burn', { seconds: 1.6, damage: 6 + b.stage * 2, from: b }) } },
  }
  /** Turns a foe into a hen: slow, bare of armour, and easy to hurt. */
  const chickens = new Map<Entity, any>()
  function chicken(e: any, seconds: number) {
    if (e.immune?.includes?.('slow')) { g.hud.popup(e, 'No effect', { size: 0.8 }); return }
    const until = g.time + seconds; if (chickens.has(e)) { chickens.get(e).until = until; return } const body = shop.hen().copy(), kids = e._ob.children.filter((c: any) => c.visible); for (const k of kids) k.visible = false; g.scene.add(body); chickens.set(e, { until, body, kids }); e.data.hexed = true; g.fx('puff', e, { scale: 1.1, color: '#ffd0f0', ...quiet }); g.fx('feathers', e, { scale: 0.7, ...quiet }); if (seldom('cluck', 0.8)) g.sfx('chicken_cluck_1', { at: e, volume: 0.7, pitch: 1.1 })
  }
  g.frame(() => { for (const [e, c] of chickens) { if (!e.alive || g.time > c.until) { chickens.delete(e); c.body.removeFromParent(); g.fx('feathers', e, { scale: 0.6, ...quiet }); e.data.hexed = false; for (const k of c.kids) k.visible = e.alive; continue } const p = (e as any)._ob.position, hop = Math.abs(Math.sin(g.time * 11 + e.id)); c.body.position.set(p.x, p.y + hop * 0.14 - (e.is('flying') ? Math.min(0.5, 0.5) : 0), p.z); c.body.rotation.set(0, (e as any)._ob.rotation.y + Math.sin(g.time * 7 + e.id) * 0.25, Math.sin(g.time * 11 + e.id) * 0.12); for (const k of c.kids) k.visible = false } })

  // ---- the kinds, for the engine's builder ----
  const CAN: Partial<Record<TowerId | BranchId, Partial<TurretOptions>>> = { mortar: {}, dragon: { can: () => true }, prism: { pick: 'strong' }, hex: { pick: 'strong', can: (e: any) => !e.data.hexed }, icicle: { can: (e: any) => !e.afflicted?.('freeze') || e.is('boss') }, longbow: {} }
  const turret = (id: TowerId | BranchId, s: Step): Partial<TurretOptions> | undefined => s.gun && { ...s.gun, ...CAN[id], ...(FIRE[id] ? { fire: FIRE[id] } : {}) }
  const kinds: Record<string, BuildKindOptions> = {}
  for (const [id, T] of Object.entries(TOWERS) as [TowerId, (typeof TOWERS)[TowerId]][]) kinds[id] = { like: id, label: T.label, text: T.text, color: T.color, cost: T.steps[0].cost, earns: T.steps[0].earns, turret: turret(id, T.steps[0]), model: ((n: number) => shop.tower(id, n, T.color)) as any, stages: [{ cost: T.steps[1].cost, text: T.steps[1].text, turret: turret(id, T.steps[1]), earns: T.steps[1].earns, model: (() => shop.tower(id, 2, T.color)) as any }] }
  for (const [id, R] of Object.entries(BRANCHES) as [BranchId, (typeof BRANCHES)[BranchId]][]) {
    const T = TOWERS[R.of], old = (n: number) => ({ cost: T.steps[n].cost, turret: turret(R.of, T.steps[n]), earns: T.steps[n].earns })
    kinds[id] = { like: R.of, label: R.label, text: R.text, color: R.color, cost: T.steps[0].cost, earns: T.steps[0].earns, turret: old(0).turret, model: ((n: number) => shop.tower(id, n, R.color)) as any, stages: [old(1), ...R.steps.map((s, i) => ({ cost: s.cost, text: s.text || R.text, turret: turret(id, s), earns: s.earns, model: (() => shop.tower(id, 3 + i, R.color)) as any }))] }
  }
  const B = g.builder({ kinds, refund: 0.7 })
  // Heights of the muzzles, what a forge lends, and the branches kept out of the ring for a free plot.
  for (const [id, T] of Object.entries(TOWERS)) B.kinds[id].stages.forEach((s, i) => { s.tall = T.steps[i].tall })
  for (const [id, R] of Object.entries(BRANCHES)) { const k = B.kinds[id]; k.stages.forEach((s, i) => { if (i > 1) { s.tall = R.steps[i - 2].tall; s.helps = R.steps[i - 2].helps } }); delete B.kinds[id]; Object.defineProperty(B.kinds, id, { value: k, enumerable: false, configurable: true }) }

  const price = (id: BranchId) => BRANCHES[id].steps[0].cost, branches = (b: Built): BranchId[] => b.kind in TOWERS && b.stage === 2 ? TOWERS[b.kind as TowerId].branches : []
  const branch = (b: Built, id: BranchId, free = false) => {
    if (!b.alive || !b.ready || !branches(b).includes(id)) return false; const cost = price(id); if (!free) { if (!B.afford(cost)) return false; g.state[B.purse] -= cost; b.spent += cost; g.hud.popup([b.pos.x, b.pos.y + 1, b.pos.z], `−${cost}`, { color: '#ffd84a' }) }
    b.kind = id; b.name = BRANCHES[id].label; b.data.heat = 0; const ok = B.upgrade(b, undefined, true); if (!g.demo) { g.fx('levelup', b, { scale: 0.8, color: BRANCHES[id].color }); g.hud.popup([b.pos.x, b.pos.y + 2.6, b.pos.z], BRANCHES[id].label + '!', { color: '#ffe9a0', crit: true }) } return ok
  }
  for (const n of [0, 1]) B.extras.push((b) => {
    const id = branches(b)[n]; if (!id) return; const k = B.kinds[id], now = B.kinds[b.kind].stages[1], next = k.stages[2], R = BRANCHES[id]
    return { item: { id: 'branch' + n, label: R.label, title: R.label, text: R.text, model: shop.tower(id, 3, R.color), ghost: true, cost: next.cost, color: R.color, off: b.ready ? undefined : 'Still building', reach: next.turret?.range ?? next.helps?.[0], facts: (B as any).facts(now, next) }, run: (_p: Player) => { branch(b, id) } }
  })
  g.on('build', (b: Built) => { if (b.kind === 'fire' || b.kind === 'dragon' || b.kind === 'forge') g.after(1, () => { if (!b.alive || b.data.flame) return; b.data.flame = g.fx('torch', [0, b.kind === 'dragon' ? 1.6 : 1, 0], { on: b, scale: 0.7, sfx: false }); b.on('remove', () => b.data.flame?.stop?.()) }) })
  return { B, branch, branches, price, chickens }
}
/** Pig and bounty board. */
export function purses(g: Game, T: Towers, S: Siege) {
  g.on('wave_clear', () => { for (const b of T.B.built) if (b.kind === 'treasury' && b.ready) { const n = Math.min(b.stage > 3 ? 90 : 50, Math.floor(g.state.gold / (b.stage > 3 ? 6 : 10))); if (n > 0) { T.B.earn(n, b.pos); g.hud.popup(b, `Interest +${n}`, { color: '#ffd84a', crit: true }) } } })
  g.on('death', 'enemy', (e: Entity) => { let k = 0; for (const b of T.B.built) if (b.kind === 'bounty' && b.ready && Math.hypot(b.pos.x - e.pos.x, b.pos.z - e.pos.z) <= (b.stage > 3 ? 5.6 : 4.6)) k = Math.max(k, b.stage > 3 ? 1 : 0.5); const pay = Math.round((S.kinds[e.data.kind]?.pay ?? 0) * k); if (pay > 0) { T.B.earn(pay, e.pos); g.hud.popup(e, `+${pay}`, { color: '#ffb87a', size: 0.8 }) } })
}

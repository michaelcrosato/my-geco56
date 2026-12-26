// What stands at both ends of a road: the gate the foes come out of, and what they are after. Ready ones, or models of the game's own. The keep shows how it goes with it.
import type { Object3D } from 'three'
import { Vector3 } from 'three'
import type { Siege } from '../siege'
import type { Route } from '../defense'
import type { BuildModel } from '../builder'
import type { Effect } from '../../fx/effects'
import { Entity } from '../../core/entity'
import { fail } from '../../core/errors'
import { clamp, yawOf } from '../../core/math'
import { Sculpture } from '../../render/sculpt'
import { castle, lean } from '../../world/hamlet'

const _at = { pos: new Vector3(), dir: new Vector3() }
/** A model of the game's own at an end of a road, looking along it (gates) or towards whoever comes (keeps). */
function own(s: Siege, what: BuildModel, where: string, tag: string, r: number): Entity {
  const g = s.g, yaw = tag === 'gate' ? yawOf(_at.dir.x, _at.dir.z) : yawOf(-_at.dir.x, -_at.dir.z), at: [number, number, number] = [_at.pos.x, _at.pos.y, _at.pos.z], made: any = typeof what === 'function' && !(what instanceof Sculpture) ? (what as () => any)() : what
  if (made instanceof Entity) { made.pos.set(...at); made.yaw = yaw; made._snap(); made.addTag(tag); return made } if (typeof made === 'string') return g.prop(made, { pos: at, rot: yaw, body: 'none', tag }) as unknown as Entity
  if (made instanceof Sculpture) return made.put({ pos: at, rot: yaw, body: 'none', tag }) as Entity; const o = (made?.object ?? made) as Object3D | undefined; if (!o?.isObject3D) fail(`${where} is no model.`, 'Give a library name, a g.model, or a function that gives one of them or an entity: keep: g.model((m) => { … }).')
  o.traverse((x: any) => { if (x.isMesh) x.castShadow = x.receiveShadow = true }); return g.add(o, { pos: at, rot: yaw, body: 'none', tag, data: { radius: r } } as any)
}
/** Where they come from. It flares up as each of them steps out. */
export function gate(s: Siege, r: Route, d: number, model?: BuildModel): Entity {
  const g = s.g; r.at(d, _at); const e = model !== undefined ? own(s, model, 'g.siege gate', 'gate', 1.05) : g.model((m) => { lean(m, g.render.quality.name === 'low'); m.paint('#5b5566', 'stone'); m.both(() => { m.box(0.34, 1.5, 0.4, 0.05).at(0.86, 0.75); m.cone(0.2, 0.55, 5).at(0.86, 1.75).to('#8a8296'); m.rock(0.5, 0.36).at(1.08, 0.1, 0.2) }); m.box(2.05, 0.34, 0.42, 0.06).at(0, 1.55); m.paint('#8a8296', 'stone'); m.box(0.5, 0.42, 0.3, 0.1).at(0, 1.85); m.paint('#ff4a3a', 'neon'); m.both(() => m.ball(0.055, 8).at(0.11, 1.87, 0.16)); m.part('glow', [0, 0.7, -0.05], () => { m.paint('#8f3bff', 'glow'); m.box(1.36, 1.36, 0.05, 0.01).at(0, 0.7, -0.05) }) }, { shape: 'none' }).put({ pos: [_at.pos.x, _at.pos.y, _at.pos.z], rot: yawOf(_at.dir.x, _at.dir.z), body: 'none', tag: 'gate' }) as Entity
  e.data.radius ??= 1.05; e.data.$run = () => { if (s.call()) g.save.$gate = 1 }; e.data.$can = () => s.ready; return e
}
/** What they are after. */
export function keep(s: Siege, r: Route, d: number, craft: any, model?: BuildModel): Entity {
  const g = s.g, c = craft ?? { style: 'toy', wall: '#f6ead0', beam: '#7a5236', roofs: ['#3f7fc8'], stone: '#c9c2b4', wood: '#a87a4c', straw: '#e6c35c' }; r.at(d, _at); if (model !== undefined) { const e = own(s, model, 'g.siege keep', 'keep', 1.1); e.data.radius ??= 1.1; return e }
  const e = g.model((m) => { castle(lean(m, g.render.quality.name === 'low'), c, '#3f7fc8') }, { shape: 'none' }).put({ pos: [_at.pos.x, _at.pos.y, _at.pos.z], rot: yawOf(-_at.dir.x, -_at.dir.z) + Math.PI, scale: 1.12, body: 'none', tag: 'keep' }) as Entity; e.data.radius = 1.1; g.boards?.[0]?.life?.flags([[_at.pos.x + 0.02, _at.pos.z + 0.3]], 2.3, '#3f7fc8'); return e
}
/** It shakes with every foe who gets in, smokes when a third of the lives is gone, burns when a third is left, and falls with the last. Only looks. */
export class Harm {
  private shake = 0; private fx: Effect[] = []; private worst = 0
  constructor(readonly s: Siege, readonly keep: Entity) {}
  hit() { this.shake = 1 }
  frame(dt: number) {
    const { s, keep } = this, g = s.g; this.shake = Math.max(0, this.shake - dt * 3); if (this.shake > 0) { const o = keep._ob; o.position.x = keep.pos.x + Math.sin(g.time * 60) * this.shake * 0.05 }
    if (g.demo) return; const left = clamp(g.state.lives / s.most), how = left <= 0 ? 0 : left < 0.34 ? 2 : left < 0.67 ? 1 : 0; if (how === this.worst || left <= 0) return; this.worst = how; for (const f of this.fx) f.stop(); this.fx = []; const h = (keep as any).height ?? 1.7, at = (x: number, y: number, z: number): [number, number, number] => [keep.pos.x + x, keep.pos.y + y, keep.pos.z + z]
    if (how) this.fx.push(g.fx('smoke', at(0.4, h * 0.7, 0.2), { scale: 0.32 + how * 0.12, sfx: false })); if (how > 1) this.fx.push(g.fx('fire', at(-0.5, h * 0.55, -0.1), { scale: 0.42, sfx: false }), g.fx('fire', at(0.55, h * 0.35, -0.35), { scale: 0.32, sfx: false }))
  }
  fall() { const g = this.s.g, k = this.keep; for (const f of this.fx) f.stop(); this.fx = []; g.fx('explosion', k.pos, { scale: 0.9 }); g.after(0.4, () => { g.fx('explosion_small', [k.pos.x + 0.5, 1, k.pos.z], { scale: 1.2 }); g.fx('smoke', k, { scale: 0.7, seconds: 6 }) }); g.tween(k.scale, { y: 0.45 }, 0.9, { ease: 'in' }) }
}

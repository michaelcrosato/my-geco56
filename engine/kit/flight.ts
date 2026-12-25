// Fighting in the air and in space: weapons for vehicles, pilots, turrets, rocks, and the glass a pilot looks through.
import type { Game, Plugin } from '../game'
import { armsTick, armVehicle } from './flight/arms'
import { feel, Wakes } from './flight/feel'
import { Glass } from './flight/glass'
import { leaderOf } from './flight/minds'
import { mount } from './flight/mounts'
import { asteroids } from './flight/rocks'
import type { Player } from '../input/input'
import type { Vehicle, VehicleOptions } from './vehicle'
import { t } from '../ui/lines'

export { Arms } from './flight/arms'
export type { ArmsKind, ArmsOptions } from './flight/arms'
export { Mount } from './flight/mounts'
export type { MountOptions } from './flight/mounts'
export type { AsteroidOptions } from './flight/rocks'

/** Fighting craft that were not told how to look: one shape and one pair of colours for each side, so that friend and foe are told apart at a glance. */
function dress(g: Game, model: unknown, o: VehicleOptions): VehicleOptions {
  if (model !== 'ship' && model !== 'plane') return o; const ours = !!o.control || !!o.team && g.players.some((p) => p.entity?.team === o.team) || (typeof o.brain === 'object' ? o.brain.kind : o.brain) === 'wingman'
  return { style: model === 'plane' ? 'prop' : ours ? 'arrow' : 'fighter', ...(o.color === undefined && o.seed === undefined ? ours ? { color: '#e3e8ee', accent: '#2f8fe0' } : { color: '#5c2630', accent: '#ff5a3c' } : {}), ...o }
}
const glass = new Map<Player, Glass>(); let wakes: Wakes | undefined
/** The wing answers to one button: attack what I aim at, and pressed again, back to me. */
function order(g: Game, v: Vehicle) {
  const mine = g.ai.brains.filter((b) => b.on && b.kind === 'wingman' && leaderOf(b) === v); if (!mine.length) return; const attack = !!v.target && !mine.some((b) => b.mem.order === 'attack' && b.mem.mark === v.target)
  for (const b of mine) attack ? b.order('attack', v.target) : b.order('cover'); if (v.player?.local && !v.player.bot) v.player.hud?.toast(attack ? t`Wing: attack my target` /* an order to those who fly with you */ : t`Wing: cover me` /* an order to those who fly with you */, { icon: 'wings', seconds: 1.6 })
}
export const flightPlugin: Plugin = {
  name: 'flight', order: 6,
  install(g) {
    const make = g.vehicle; g.vehicle = (model, o) => { const brain = o?.brain, v = make(model, o && (o.arms || brain) ? dress(g, model, o) : o); armVehicle(v); if (v.flies) feel(v); if (brain) g.brain(v, brain); return v }
    g.mount = (hull, o) => mount(hull, o); g.asteroids = (o) => asteroids(g, o)
  },
  sceneStart(g) { wakes = new Wakes(g) },
  tick(g, dt) {
    for (const v of g.vehicles) { if (!v.arms?.length) continue; if (v.player && !v.is('player')) v.addTag('player'); armsTick(g, v, dt); if (v.player && g.inputs.index.has('order') && v.player.input.pressed('order')) order(g, v) }
  },
  frame(g, dt) {
    wakes?.frame(dt)
    for (const p of g.players) { const v = p.entity as Vehicle | undefined, want = p.local && !p.bot && v?.arms?.length && v._asked.hud !== false && !v.rig.turret ? v : undefined, old = glass.get(p); if (old && old.v !== want && !(p.entity === old.v || !want && !old.v.alive && !p.entity)) { old.remove(); glass.delete(p) } if (want && !glass.has(p)) glass.set(p, new Glass(g, p, want)); glass.get(p)?.frame(dt) }
  },
  sceneEnd() { for (const x of glass.values()) x.remove(); glass.clear(); wakes?.clear() },
}

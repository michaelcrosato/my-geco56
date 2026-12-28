// The double: somebody see-through who shows beside the player how a thing is done. He is played like anybody else, by presses, so he
// can do exactly what the player can.
import type { Game, THREE } from 'geco'
import { another } from './bodies'
import { bot, type Body, type Driver } from './keys'
import type { Start } from './yard'

/** Lets him begin at a place and do what the driver says. Whoever asks again while he is at it sends him home first. */
export async function double(g: Game, from: Start, driver: Driver) {
  (g.state.double as Body | undefined)?.remove(); let wait = 36, back = 15, dx = 0, dz = 0 // he waits a moment, so that one has time to look at him
  // Whoever stands in his place has made him step aside. He is back on his line as he sets off, and from then on passes through everybody.
  const home = (e: Body) => { if (back === 15) { e.weight = 0; dx = (from.pos[0] - e.pos.x) / 15; dz = (from.pos[2] - e.pos.z) / 15 } back--; e.pos.x += dx; e.pos.z += dz }
  const p = bot(g, (e) => { if (wait-- > 0) return {}; const o = driver(e); if (back > 0 && o?.dir) home(e); return o }), who = another(g, { pos: from.pos, rot: from.yaw, control: p, camera: false, skills: true, handling: 'flow' }); g.state.double = who
  who.removeTag('player'); who.weight = 0.01; who.tint('#8fd4ff', 0.55); g.fx('appear', from.pos, { scale: 0.7 })
  who._ob.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) { m.transparent = true; m.opacity = 0.62 } })
  await g.until(() => !p.think || g.state.double !== who); await g.wait(0.7); if (g.state.double !== who) return
  g.fx('vanish', who.pos, { scale: 0.7 }); who.remove(); g.state.double = undefined; g.inputs.setPlayers(1)
}

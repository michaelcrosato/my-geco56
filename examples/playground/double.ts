// The double: somebody see-through who shows beside the player how a thing is done. He is played like anybody else, by presses, so he
// can do exactly what the player can.
import type { Character, Game } from 'geco'
import { type Body, type Driver } from './keys'
import type { Start } from './yard'

/** Lets him begin at a place and do what the driver says. Whoever asks again while he is at it sends him home first. */
export async function double(g: Game, from: Start, driver: Driver) {
  const old = g.state.double as Body | undefined; if (old) { old.remove(); g.state.double = undefined }
  g.inputs.setPlayers(2); const p = g.players[1], me = g.player.entity as Character; p.bot = true; p.device = 'bot'
  const who = g.character(me?.modelName ?? 'adventurer_f', { pos: from.pos, rot: from.yaw, control: p, camera: false, skills: true, mat: { color: '#a8dcff', opacity: 0.55, glow: '#2f86dd', power: 0.35 } }) as Character & Body
  who.removeTag('player'); who.weight = 0.01; g.state.double = who; g.fx('appear', from.pos, { scale: 0.7 })
  let wait = 36, over = false; p.think = () => { if (over) return; const o = wait > 0 ? (wait--, {}) : driver(who); if (o) p.input.set({ hold: [], ...o }); else { over = true; p.input.set({ dir: null, hold: [] }) } }
  await g.until(() => over || g.state.double !== who); await g.wait(0.7); if (g.state.double !== who) return
  g.fx('vanish', who.pos, { scale: 0.7 }); who.remove(); g.state.double = undefined; g.inputs.setPlayers(1)
}

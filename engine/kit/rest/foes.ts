// Whoever has fallen comes back when somebody rests. Their bodies are not taken out of the world but put away, so everything a game has hung on them, what they hold and how they think, is there again when they rise.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import type { Brain, BrainOptions } from '../../ai/brain'
import { settles } from '../point'

interface Fallen { e: Entity; at: Vector3; yaw: number; asked?: BrainOptions; nth: number }
type Riser = Entity & { revive?(hp?: number): unknown; model?: { position: Vector3 }; play?(m: string, o?: object): unknown; height?: number }
/** Seconds a body lies there before it is put away. */
const LIES = 4

export class Foes {
  private fallen: Fallen[] = []; private listens = false
  constructor(readonly g: Game) {}
  /** From now on nobody is lost. Whoever a wave or a spawner has sent is, for they come by themselves; so are bosses, and whoever is tagged 'once'. */
  watch() {
    if (this.listens) return; this.listens = true; const { g } = this; g.on('death', (e: Riser) => {
      const b = e.brain as (Brain & { arena?: boolean }) | undefined; if (!e.actor && !e._legs || (e as { player?: unknown }).player || typeof e.revive !== 'function' || !b || b.arena || b.def.peaceful || e.is('boss') || b.kind === 'boss' || e.is('once') || !g.entities.includes(e)) return
      const h = e.data.$home as number[] | undefined, nth = e.deaths; e.data.$stays = true; this.fallen.push({ e, at: b.home.clone(), yaw: b.homeYaw || (h?.[3] ?? e.yaw), asked: b.asked, nth })
      const away = () => { if (e.alive || e.deaths !== nth) return; e.visible = false; if (e.body) for (const c of e.body.colliders) c.setEnabled(false) }; g.clock.after(LIES, () => { if (e.alive || e.deaths !== nth) return; if (e.model?.position && !(e as { made?: unknown }).made) g.tween(e.model.position, { y: -(e.height ?? 1.7) * 0.5 }, 1.1, { ease: 'in', done: away }); else { e.play?.('vanish'); g.clock.after(0.35, away) } })
    })
  }
  /** Everybody stands at his place again, whole and thinking of nothing. tag: only those. */
  back(tag?: string): number {
    const { g } = this; let n = 0; const list = this.fallen; this.fallen = []
    for (const f of list) {
      const e = f.e as Riser; if (tag && !e.is(tag)) { this.fallen.push(f); continue } if (!g.entities.includes(e) || e.alive || e.deaths !== f.nth) continue; n++; e.data.$stays = undefined; e.visible = true; e.revive!(e.maxHp); e.vel.set(0, 0, 0); e.pos.copy(f.at); e.yaw = f.yaw; e._snap(); e.cure?.(); e.safe = 0.5; e._ward?.mend(); g.brain(e, { ...f.asked, home: f.at.clone() }); e.brain!.homeYaw = f.yaw; e.emit('reset')
    }
    for (const b of g.ai?.brains ?? []) { const { e } = b; if (!b.on || !e.alive || e.parent || b.def.peaceful || tag && !e.is(tag) || !g.players.some((p) => p.entity && b.hostile(p.entity))) continue; settles(b, true); if (e.maxHp > 0) { e.hp = e.maxHp; e.cure?.() } e._ward?.mend(); if (e._legs && !b.arena && !(e as { _route?: unknown })._route && b.home.distanceTo(e.pos) > 0.5) { e.pos.copy(b.home); e.yaw = b.homeYaw; e.vel.set(0, 0, 0); e._snap() } e.emit('reset') }
    return n
  }
  clear() { this.fallen = []; this.listens = false }
}

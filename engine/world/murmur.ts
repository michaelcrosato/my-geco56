// Running water is heard from its banks: one sound that keeps to wherever it runs nearest to whoever listens, however long the stream is.
import { Vector3 } from 'three'
import type { Sound } from '../audio/mixer'
import type { Game } from '../game'

const _v = new Vector3(), _w = new Vector3()
/** The nearest place on a line; gives back how far it is. */
export function beside(line: readonly { x: number; y?: number; z: number }[], level: number, who: Vector3, out: Vector3): number {
  let best = Infinity; for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], ay = a.y ?? level, x = b.x - a.x, y = (b.y ?? level) - ay, z = b.z - a.z, t = Math.max(0, Math.min(1, ((who.x - a.x) * x + (who.y - ay) * y + (who.z - a.z) * z) / (x * x + y * y + z * z || 1))); _w.set(a.x + x * t, ay + y * t, a.z + z * t)
    const d = _w.distanceToSquared(who); if (d < best) { best = d; out.copy(_w) }
  }
  return Math.sqrt(best)
}
export class Murmur {
  private sound?: Sound; private turn = 0; private mute = false; private readonly at = new Vector3(); private readonly to = new Vector3()
  constructor(readonly g: Game, readonly line: readonly { x: number; y?: number; z: number }[], readonly level: number, readonly o: { name: string; volume: number; range: number; pitch: number }) {}
  frame() {
    const { g, o, at, to } = this; if (this.mute || this.turn++ % 6 && !this.sound) return
    if (this.turn % 6 === 1) {
      let near = Infinity; const hear = (who: Vector3) => { const d = beside(this.line, this.level, who, _v); if (d < near) { near = d; to.copy(_v) } }; for (const p of g.players ?? []) if (p.local && p.entity?.alive) hear(p.entity.drawnAt); if (near === Infinity) for (const e of g.render.eyes.own) hear(e.at)
      if (near > o.range * 1.25) { this.stop(); return }
      if (!this.sound?.playing) { try { this.sound = (g as any).sfx?.(o.name, { at: at.copy(to), loop: true, bus: 'ambience', volume: o.volume, range: o.range, pitch: o.pitch, fade: 0.8 }) } catch { this.mute = true /* this build has no such sound */ } return }
    }
    if (at.distanceToSquared(to) > 1e-4) this.sound!.set({ at: at.lerp(to, at.distanceTo(to) > o.range ? 1 : 0.12) }) // from one bend to the next it glides
  }
  stop() { this.sound?.stop(0.6); this.sound = undefined }
}

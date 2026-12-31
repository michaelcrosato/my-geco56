// What flies when somebody works a field: earth, seeds, water out of the can, and the harvest, which goes in a bow into the hands of whoever
// reaped it, with a note for each in a row. All of it is only seen and heard.
import { Vector3, type Mesh } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { clamp, damp, fxRng } from '../../core/math'
import type { Character } from '../../char/character'
import { eyes } from '../bag/eyes'
import type { Field } from '../field'
import type { Crop } from './crops'
import type { Worker } from './hands'
import type { FieldSquare, FieldWork } from './rules'
import { dyeOf, yieldMesh, type Beds } from './show'
import { ROSE } from './tools'

interface Flight { mesh: Mesh; from: Vector3; to: Entity; t: number; wait: number; long: number; size: number; spin: number }
/** Semitones over the first note that a row climbs by: five steps that always sound well together. */ const STEPS = [0, 2, 4, 7, 9]
/** Seconds of a flight, and between two pieces of one harvest. */ const LONG = 0.52, APART = 0.07
const _v = new Vector3(), _w = new Vector3()
export class Flights {
  private all: Flight[] = []
  constructor(readonly g: Game, readonly beds: Beds) {}
  shows(field: Field, work: FieldWork, s: FieldSquare, who: Entity | undefined, row: number, crop: Crop | undefined, n: number, giant: boolean) {
    const { g } = this; if (!g.fx) return; const at = field.place(s, _v).clone(), up = field.top; at.y += up; const pitch = 2 ** ((STEPS[row % 5] + 12 * Math.min(1, Math.floor(row / 5))) / 12)
    if (work === 'dig' || work === 'clear') g.fx('till', at, { color: field.o.earth ?? '#6b4a30' }); else if (work === 'sow') { g.fx('sow', at); field.nudge(s, 2) } else if (work === 'weed') g.fx('pluck', at, { color: '#7fae4a', scale: 0.7 })
    else if (work === 'water') { field.nudge(s, 3.2); if (!who) g.fx('drip', at) }
    else if (work === 'reap' && crop) {
      g.fx('pluck', at, { sfx: false, scale: giant ? 1.7 : 1 }); g.sfx?.('pluck', { at, pitch: 0.9 * pitch }); if (row > 0) g.sfx?.('coin', { at, volume: 0.22, pitch: 0.5 * pitch })
      if (who) for (let i = 0; i < Math.min(n, 6); i++) { const mesh = yieldMesh(g, crop.look, dyeOf(crop), this.beds.material); mesh.visible = false; g.scene.add(mesh); this.all.push({ mesh, from: at.clone().add(_w.set((i % 3 - 1) * 0.16, 0.1, (Math.floor(i / 3) - 0.5) * 0.16)), to: who, t: 0, wait: i * APART, long: LONG + 0.02 * i, size: giant ? 1.5 : 0.95, spin: (i % 2 ? -1 : 1) * (3 + i) }) }
    }
  }
  frame(dt: number) {
    for (const f of [...this.all]) {
      if ((f.wait -= dt) > 0) continue; f.t += dt / f.long; const u = f.t, m = f.mesh; if (u >= 1 || !f.to.alive) { m.removeFromParent(); this.all.splice(this.all.indexOf(f), 1); continue }
      const p = f.to.drawnAt, h = (f.to as { height?: number }).height ?? 1.6, k = u * u * (3 - 2 * u), own = eyes((f.to as Character).player) /* below his view, not into his face */; m.visible = true; _w.set(p.x, p.y + h * (own ? 0.3 : 0.62), p.z); m.position.lerpVectors(f.from, _w, k); m.position.y += Math.sin(Math.PI * Math.min(1, u * 1.05)) * (own ? 0.4 : 0.75); m.rotation.set(0.4 * Math.sin(u * 5), f.spin * u, 0); m.scale.setScalar(f.size * (u < 0.25 ? 0.5 + 2.4 * u : 1.1 - 0.75 * clamp((u - 0.55) / 0.45)))
    }
  }
  clear() { for (const f of this.all) f.mesh.removeFromParent(); this.all = [] }
}

/** The can bows while somebody waters, and water runs out of its rose for as long. */
export function pours(w: Worker, dt: number) {
  const item = w.tool?.item?.children[0]; if (!item || w.doing !== 'water') { w.tilt = 0; return } const on = w.pouring, own = eyes(w.player) ? (w.e as Character)._fp : undefined, { g } = w.field
  w.tilt = damp(w.tilt, on ? 1 : 0, on ? 9 : 5, dt); item.rotation.x = -Math.PI / 2 + 0.95 * w.tilt; if (on) own?.pour(0.15); if (on && w.tilt > 0.45 && !w.shower) w.shower = g.fx?.('shower', [0, 0, 0], { seconds: 8, ...(own && { scale: 1.25, amount: 2.5 }) })
  const { shower: S } = w; if (!S) return; if (!on) { S.stop(); w.shower = undefined; return } if (!w.at) return
  // Whoever sees through his own eyes stands further off than a drop flies: there they come into being all along their bow.
  item.updateWorldMatrix(true, false); const from = own ? own.outOf(ROSE, _v) : item.localToWorld(_v.copy(ROSE)), u = own ? fxRng.next() * 0.85 : 0; S.dir.subVectors(w.field.place(w.at, _w), from); const bow = own ? 0.7 * S.dir.length() : 0
  S.pos.copy(from).addScaledVector(S.dir, u); S.pos.y += bow * u * (1 - u); S.dir.y += bow * (1 - 2 * u); S.dir.normalize()
}

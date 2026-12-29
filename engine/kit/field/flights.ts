// What flies when somebody works a field: earth, seeds, water out of the can, and the harvest, which goes in a bow into the hands of whoever
// reaped it, with a note for each in a row. All of it is only seen and heard.
import { Vector3, type Mesh } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { clamp, damp } from '../../core/math'
import type { Field } from '../field'
import type { Crop } from './crops'
import type { Worker } from './hands'
import type { FieldSquare, FieldWork } from './rules'
import { yieldMesh, type Beds } from './show'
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
    else if (work === 'water') { field.nudge(s, 3.2); if (!who) g.fx('splash_small' in g.fx ? 'drip' : 'drip', at) }
    else if (work === 'reap' && crop) {
      g.fx('pluck', at, { sfx: false, scale: giant ? 1.7 : 1 }); g.sfx?.('pluck', { at, pitch: 0.9 * pitch }); if (row > 0) g.sfx?.('coin', { at, volume: 0.22, pitch: 0.5 * pitch })
      if (who) for (let i = 0; i < Math.min(n, 6); i++) { const mesh = yieldMesh(g, crop.look, this.beds.material); mesh.visible = false; g.scene.add(mesh); this.all.push({ mesh, from: at.clone().add(_w.set((i % 3 - 1) * 0.16, 0.1, (Math.floor(i / 3) - 0.5) * 0.16)), to: who, t: 0, wait: i * APART, long: LONG + 0.02 * i, size: giant ? 1.5 : 0.95, spin: (i % 2 ? -1 : 1) * (3 + i) }) }
    }
  }
  frame(dt: number) {
    for (const f of [...this.all]) {
      if ((f.wait -= dt) > 0) continue; f.t += dt / f.long; const u = f.t, m = f.mesh; if (u >= 1 || !f.to.alive) { m.removeFromParent(); this.all.splice(this.all.indexOf(f), 1); continue }
      const p = f.to.drawnAt, h = (f.to as { height?: number }).height ?? 1.6, k = u * u * (3 - 2 * u); m.visible = true; _w.set(p.x, p.y + h * 0.62, p.z); m.position.lerpVectors(f.from, _w, k); m.position.y += Math.sin(Math.PI * Math.min(1, u * 1.05)) * 0.75; m.rotation.set(0.4 * Math.sin(u * 5), f.spin * u, 0); m.scale.setScalar(f.size * (u < 0.25 ? 0.5 + 2.4 * u : 1.1 - 0.75 * clamp((u - 0.55) / 0.45)))
    }
  }
  clear() { for (const f of this.all) f.mesh.removeFromParent(); this.all = [] }
}

/** The can bows while somebody waters, and water runs out of its rose for as long. */
export function pours(w: Worker, dt: number) {
  const item = w.tool?.item?.children[0]; if (!item || w.doing !== 'water') { w.tilt = 0; return } const on = w.pouring; w.tilt = damp(w.tilt, on ? 1 : 0, on ? 9 : 5, dt); item.rotation.x = -Math.PI / 2 + 0.95 * w.tilt
  const { g } = w.field; if (on && w.tilt > 0.45 && !w.shower) { item.updateWorldMatrix(true, false); w.shower = g.fx?.('shower', [0, 0, 0], { seconds: 8 }) } if (w.shower) { if (!on) { w.shower.stop(); w.shower = undefined } else if (w.at) { item.updateWorldMatrix(true, false); const from = item.localToWorld(_v.copy(ROSE)), to = w.field.place(w.at, _w); w.shower.pos.copy(from); w.shower.dir?.subVectors(to, from).normalize() } }
}

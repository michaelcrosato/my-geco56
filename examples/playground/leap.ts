// How far was that? Lines of chalk behind an edge, and whoever leaps off it reads his metres where he comes down.
import { t, type Entity } from 'geco'
import type { Body } from './keys'
import type { Yard } from './builder'

/** An edge across a way that goes along z, and which way one leaps from it; lines: metres that are marked on the ground. */
export function leap(y: Yard, edge: number, way: 1 | -1, lines: readonly number[]) {
  const { g } = y, face = way > 0 ? 0 : Math.PI, off = new Set<Entity>(); let best = 0
  for (const far of lines) y.block('chalk', [0, 0.012, edge + way * far], [3.2, 0.03, 0.05], { round: 0, air: true }).paint(`${far}`, [way * 1.95, 0.03, edge + way * far], { flat: true, face, tall: 0.5 })
  g.update(() => {
    for (const { entity } of g.players) {
      const me = entity as Body | undefined; if (!me) continue; const [x, , z] = y.from(me.pos), far = (z - edge) * way; if (!me.grounded) { if (Math.abs(x) > 3) off.delete(me); continue }
      if (off.has(me) && far > lines[0] - 2) {
        const first = !best, more = far > best + 0.05; if (more) best = far; g.hud.popup([me.pos.x, me.pos.y + 1.9, me.pos.z], t`${t.num(far, 1)} m` /* so many metres */, { size: more ? 1.7 : 1.2, color: more && !first ? '#ffc020' : '#ffffff' }); if (more && !first) g.sfx('gem', { at: me }); g.emit('leap', far, me)
      }
      if (Math.abs(x) < 3 && far < 0.3 && far > -2) off.add(me); else off.delete(me)
    }
  })
}

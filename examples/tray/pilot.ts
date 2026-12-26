// Hands that know the way: they wake one house after the other and bring the sun home. For the title, the clips, the tests.
import { T } from './numbers'
import type { Cell, Tray } from './tray'

export interface PilotOptions { /** Metres a second on a straight. */ speed?: number; /** Rolls over all fields before it goes home. */ thorough?: boolean }

const passed = (a: Cell, b: Cell, sun: { x: number; z: number }) => {
  const dx = b.x - a.x, dz = b.z - a.z, x = sun.x - a.x, z = sun.z - a.z
  return Math.hypot(x, z) < 0.24 || (x * dx + z * dz > 0 && Math.abs(x * dz - z * dx) < 0.16)
}

/** Gives how the tray should stand now, to be asked on every step. */
export function pilot(tray: Tray, o: PilotOptions = {}): () => [number, number] {
  let way: Cell[] = [], i = 0, look = 0
  const cost = (c: Cell): number => tray.solid(c) && c.kind !== 'I' || tray.wet(c) || c.kind === 'T' || (c.kind === 'G' && !tray.open) ? 0
    : c.kind === 'I' && c.ice > 0 ? 4 : c.kind === '=' ? 2 : tray.beside(c).some((n) => n.kind === 'o') ? 1.6 : 1
  const snowy = (c: Cell) => { let n = 0; tray.patches(c, (k) => { if (tray.snow[k] > 0) n++ }); return n > 2 }
  const plan = (here: Cell) => {
    const doors = (c: Cell) => tray.houses.some((h) => !h.awake && (h.cell.c === c.c || h.cell.r === c.r) && Math.abs(h.cell.c - c.c) + Math.abs(h.cell.r - c.r) === 1)
    way = (!tray.open && tray.way(here, doors, cost)) || (o.thorough && tray.way(here, snowy, cost)) || (tray.bowl && tray.way(here, (c) => c === tray.bowl, cost)) || []
    i = 0
  }
  let awake = -1
  const rest = tray.bowl ? undefined : tray.at(tray.sun.x, tray.sun.z)      // with nowhere to go it holds out where it began
  return () => {
    const { sun } = tray, here = tray.at(sun.x, sun.z)
    if (!here || sun.under > 0 || sun.home > 0) { awake = -1; return [0, 0] }
    if (awake !== tray.awake || --look < 0 || i >= way.length) { awake = tray.awake; look = 45; plan(here) }
    while (i < way.length - 1 && passed(way[i], way[i + 1], sun)) i++
    const goal = way[i] ?? rest ?? here                    // no way while the ice is broken: wait
    // how far it goes straight on decides how fast
    let far = Math.hypot(goal.x - sun.x, goal.z - sun.z), dx = goal.x - sun.x, dz = goal.z - sun.z
    for (let k = i + 1; k < way.length && (Math.sign(way[k].x - way[k - 1].x) === Math.sign(Math.round(dx)) && Math.sign(way[k].z - way[k - 1].z) === Math.sign(Math.round(dz))); k++) far++
    const top = o.speed ?? 2.8, v = Math.min(top, 0.7 + far * 1.1), d = Math.hypot(dx, dz) || 1
    dx = dx / d * v - sun.vx; dz = dz / d * v - sun.vz
    const push = (want: number, wind: number) => Math.max(-1, Math.min(1, (want * 5 - wind * tray.wind.power * T.wind) / T.roll))
    return [push(dx + sun.vx * T.drag / 5, tray.wind.x), push(dz + sun.vz * T.drag / 5, tray.wind.z)]
  }
}

// What one sees before one plays: behind the title all of the valley from over the lake, and then a flight along the garden that ends behind her.
import type { Game } from 'geco'

/** What every view here has in it. */
const BELL = [22, 17, 38.6] as const
/** For the title, a little to and fro. The writing stands at the left, so the tower is at the right; on an upright phone it is in the middle. */
export function title(g: Game) {
  g.frame(() => { const s = Math.sin(g.time * 0.09), wide = g.camera.three.aspect > 1, x = -40.5 + s * 3, z = -34 - s * 2, yaw = wide ? 0.98 : 0.76; g.camera.look([x, 12.5 + s, z], [x + Math.sin(yaw) * 40, 10.9 + s, z + Math.cos(yaw) * 40], wide ? 46 : 66) })
}
/** Over the roof of the house, past the castle and the harbour, down behind her. Whoever presses anything is there at once. */
export const arrive = (g: Game) => g.camera.arrive([[36, 15, -31], [12, 10, -33], [-12, 6, -28], [-25, 3, -19]], { look: [...BELL], seconds: 3.6 })

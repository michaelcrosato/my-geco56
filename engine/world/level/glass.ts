// The mirrors that hang in rooms of a level by themselves: over basins, over a mantelpiece. Near by they are real ones where the device has power to spare; farther off, and elsewhere, their glass shows the room as polished metal does.
import { Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { flatFront } from '../../kit/views'
import { Pane } from '../../render/panes'
import type { Level } from './level'
import type { LevelThing } from './things'

/** Of what is built here: the middle of the glass and its size. Of models it is found out. */
const GLASS: Record<string, [y: number, z: number, w: number, h: number] | undefined> = { basin: [0.75, 0.024, 0.535, 0.735], real_mirror_ornate: undefined }
/** Metres at which one becomes real, and at which it is given up again; so many at once in a level. */
const NEAR = 7, FAR = 10, MOST = 3
const _v = new Vector3(), UP = new Vector3(0, 1, 0)

export class Glass {
  private readonly all: { thing: LevelThing; pane?: Pane }[]; private turn = 0
  constructor(readonly level: Level) { this.all = level.things.filter((t) => t.name in GLASS).map((thing) => ({ thing })) }
  private get g(): Game { return this.level.g }
  frame() {
    const { g, all } = this; if (!all.length || this.turn++ % 12) return; const { render: r } = g, able = /high|ultra/.test(r.quality.name); let n = 0; for (const x of all) if (x.pane) n++
    for (const x of all) { const d = x.thing.here && able ? r.eyes.near(x.thing.pos) : Infinity; if (x.pane && d > FAR) { r.panes.remove(x.pane); x.pane = undefined; n-- } else if (!x.pane && d < NEAR && n < MOST) { x.pane = this.make(x.thing); if (x.pane) n++ } }
  }
  private make(t: LevelThing): Pane | undefined {
    const { g } = this, own = GLASS[t.name], look = { slant: true }, m = new Matrix4().compose(t.pos, new Quaternion().setFromAxisAngle(UP, t.yaw), _v.set(1, 1, 1)); let p: Pane
    if (own) { const [y, z, w, h] = own; p = new Pane(g, 'glass', new PlaneGeometry(w, h), new Matrix4(), w, h, look); m.multiply(new Matrix4().makeTranslation(0, y, z)) } else { const root = g.assets.model(t.name, 'level mirror').root, f = flatFront(root); if (!f) return; p = new Pane(g, 'glass', f.shape, f.place, f.w, f.h, look); m.multiply(new Matrix4().copy(root.matrixWorld).invert().multiply(f.mesh.matrixWorld)) }
    p.fine = 0.7; m.decompose(p.mesh.position, p.mesh.quaternion, p.mesh.scale); g.scene.add(p.mesh); return g.render.panes.add(p)
  }
  dispose() { for (const x of this.all) if (x.pane) { this.g.render.panes.remove(x.pane); x.pane = undefined } }
}

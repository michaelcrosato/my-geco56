// The shape of a body in three degrees of detail. To knit all of them takes some tenths of a second: threads do it beside the game where there
// are any, and the page helps before the first picture; between visits the browser keeps it. Until then there is a shape with nothing in it, which is filled where it is: whoever
// wears it already has the body in the next picture.
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import { aside, helped, here } from '../../core/aside'
import { digest, fetched, store } from '../../core/stored'
import { asked, soon } from '../../render/late'
import { EDITION, knitted, LEVELS, type Knit, type Plan } from './knit'

const NOTHING: Knit = { pos: new Float32Array(9), nor: new Int16Array(12), col: new Uint16Array(12), mat: new Uint8Array(12), lie: new Int16Array(12), dye: new Uint8Array(12), bone: new Uint8Array(12), wei: new Uint8Array(12), region: new Uint8Array(3), idx: new Uint16Array(3) }
/** Puts numbers into a shape; what they mean stands in knit.ts and look.ts. */
function fill(g: BufferGeometry, k: Knit) {
  const set = (n: string, a: any, size: number, whole = true) => g.setAttribute(n, new BufferAttribute(a, size, whole))
  set('position', k.pos, 3, false); set('normal', k.nor, 4); set('color', k.col, 4); set('gMat', k.mat, 4); set('aLie', k.lie, 4); set('aDye', k.dye, 4); set('skinIndex', k.bone, 4, false); set('skinWeight', k.wei, 4); set('_region', k.region, 1, false); g.setIndex(new BufferAttribute(k.idx, 1))
}
export class Skin {
  /** From fine to coarse. */ readonly shapes: BufferGeometry[]; /** What it is kept under between visits. */ private name = ''
  /** regions: what the numbers of its parts are called. */
  constructor(private plan: Plan | undefined, regions: string[]) { const { tall } = plan!; this.shapes = Array.from({ length: LEVELS }, () => { const g = new BufferGeometry(); fill(g, NOTHING); g.boundingSphere = new Sphere(new Vector3(0, tall / 2, 0), tall); g.userData.regions = regions; g.userData.whole = true; return g }) }
  get there() { return !this.plan }
  /** Finds it as it was kept from the last visit, or has threads do it. Does it here if there are none, or at once. */
  begin(now = false) {
    if (now || !helped('flesh')) { this.finish(); return } asked.add(this); const name = this.name = `flesh ${EDITION} ${digest(this.plan)}`; if (!this.send()) void here.then(() => { if (this.plan && !this.send()) this.finish() }) // they may only have been started
    const old = fetched<Knit[]>(name).then((got) => { soon.delete(old); if (got && this.plan) { this.name = ''; this.put(got) } }); soon.add(old)
  }
  private send() { return aside('flesh', this.plan, (got?: Knit[]) => { if (got) this.put(got); else this.finish() }) }
  /** Does it here and now, whoever else is at it. */
  finish() { if (this.plan) this.put(knitted(this.plan)); return this }
  private put(all: Knit[]) { if (!this.plan) return; this.plan = undefined; asked.delete(this); all.forEach((k, i) => fill(this.shapes[i], k)); if (this.name) void store(this.name, all) }
}

// The shape of a body in three degrees of detail. To knit all of them takes some tenths of a second: threads do it beside the game where there
// are any, and the page helps before the first picture; between visits the browser keeps it. Until then there is a shape with nothing in it, which is filled where it is: whoever
// wears it already has the body in the next picture, coarse at first.
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import { aside, helped, here } from '../../core/aside'
import { digest, fetched, store } from '../../core/stored'
import { asked, soon } from '../../render/late'
import { EDITION, knit, LEVELS, type Knit, type Plan } from './knit'

const NOTHING: Knit = { pos: new Float32Array(9), nor: new Int16Array(12), col: new Uint16Array(12), mat: new Uint8Array(12), lie: new Int16Array(12), dye: new Uint8Array(12), bone: new Uint8Array(12), wei: new Uint8Array(12), region: new Uint8Array(3), idx: new Uint16Array(3) }
/** Puts numbers into a shape; what they mean stands in knit.ts and look.ts. */
function fill(g: BufferGeometry, k: Knit) {
  const set = (n: string, a: any, size: number, whole = true) => g.setAttribute(n, new BufferAttribute(a, size, whole))
  set('position', k.pos, 3, false); set('normal', k.nor, 4); set('color', k.col, 4); set('gMat', k.mat, 4); set('aLie', k.lie, 4); set('aDye', k.dye, 4); set('skinIndex', k.bone, 4, false); set('skinWeight', k.wei, 4); set('_region', k.region, 1, false); g.setIndex(new BufferAttribute(k.idx, 1))
}
export class Skin {
  /** From fine to coarse. */ readonly shapes: BufferGeometry[]; /** What it is kept under between visits. */ private name = ''; private readonly got: (Knit | undefined)[] = Array(LEVELS).fill(undefined)
  /** regions: what the numbers of its parts are called. */
  constructor(private plan: Plan | undefined, regions: string[]) { const { tall } = plan!; this.shapes = Array.from({ length: LEVELS }, () => { const g = new BufferGeometry(); fill(g, NOTHING); g.boundingSphere = new Sphere(new Vector3(0, tall / 2, 0), tall); g.userData.regions = regions; g.userData.whole = true; return g }) }
  get there() { return !this.plan }
  /** Finds it as it was kept from the last visit, or has threads do it. Does it here if there are none, or at once. */
  begin(now = false) {
    if (now || !helped('flesh')) { this.finish(); return } asked.add(this); const name = this.name = `flesh ${EDITION} ${digest(this.plan)}`; if (!this.send(LEVELS - 1)) void here.then(() => { if (this.plan && !this.send(LEVELS - 1)) this.finish() }) // they may only have been started
    const old = fetched<Knit[]>(name).then((got) => { soon.delete(old); if (got && this.plan) { this.name = ''; got.forEach((k, i) => this.put(i, k)) } }); soon.add(old)
  }
  /** The coarse shape is asked for first, and those of all others who are made just now come before the finer ones: so everybody is seen at once. */
  private send(level: number): boolean {
    return aside('flesh', { plan: this.plan, level }, (k?: Knit) => { if (!this.plan) return; if (!k) { this.finish(); return } this.put(level, k); if (level === LEVELS - 1) for (let l = level; l-- && this.plan;) if (!this.send(l)) this.finish() })
  }
  /** Does here and now what is missing, whoever else is at it. */
  finish() { const { plan } = this; if (plan) for (let i = LEVELS; i--;) if (!this.got[i]) this.put(i, knit(plan, i)); return this }
  /** Until a finer shape is there it is as coarse as the next one. */
  private put(level: number, k: Knit) {
    if (!this.plan || this.got[level]) return; this.got[level] = k; fill(this.shapes[level], k); for (let i = level; i-- && !this.got[i];) fill(this.shapes[i], k); if (this.got.some((x) => !x)) return
    this.plan = undefined; asked.delete(this); if (this.name) void store(this.name, this.got.slice()); this.got.length = 0
  }
}

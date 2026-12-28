// The body of a creature in every degree of detail. To grow one takes twenty milliseconds and more, so threads do it beside the game where there are any, the simplest form first, and it is seen as soon as that is there; whoever cannot wait has the rest grown here.
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import { aside } from '../core/aside'
import { asked } from '../render/late'
import type { Look, Plant } from './creature-grow'
import { net, type Net } from './creature-mesh'

/** What the shape of every body consists of: see creature-draw.ts for what it means. */
function form({ pos, nor, bone, wei, pai, par, uv, idx, ball }: Net) {
  const g = new BufferGeometry(), set = (name: string, a: any, n: number, unit = false) => g.setAttribute(name, new BufferAttribute(a, n, unit))
  set('position', pos, 3); set('normal', nor, 4, true); set('skinIndex', bone, 4); set('skinWeight', wei, 4, true); set('aPaint', pai, 4, true); set('aPart', par, 4, true); set('uv', uv, 2, true); g.setIndex(new BufferAttribute(idx, 1)); g.boundingSphere = new Sphere(new Vector3(ball[0], ball[1], ball[2]), ball[3]); return g
}
/** Nobody: a shape like all others with nothing in it, for asking for shaders before anybody was grown, and for whoever has no body yet. */
export const nobody = () => form({ pos: new Float32Array(9), nor: new Int8Array(12), bone: new Uint8Array(12), wei: new Uint8Array(12), pai: new Int8Array(12), par: new Uint8Array(12), uv: new Int16Array(6), idx: new Uint16Array(3), ball: [0, 0, 0, 0] })

/** What a thread is told. */
export interface Order { look: Look; h: number; level: number }
export class Body {
  /** From fine to coarse, those that are there. */ readonly made: (BufferGeometry | undefined)[]; private left: number; private sent = false; private told = new Set<() => void>()
  constructor(readonly plant: Plant, private readonly look: Look, /** How wide a cell of each is. */ private readonly detail: number[]) { this.made = detail.map(() => undefined); this.left = detail.length }
  get there() { return !this.left }
  /** Has it grown by threads. False: it is all there, or there are none. */
  ask(): boolean {
    if (this.there) return false; if (this.sent) return asked.has(this); const { look, detail } = this
    for (let level = detail.length; level--;) if (!aside('body', { look, h: detail[level], level } satisfies Order, (got?: Net) => this.put(level, got))) return false
    asked.add(this); return this.sent = true
  }
  /** Grows one of those that are missing here, the finest first: the threads come to that last. False: there was none. */
  finish(): boolean { const level = this.made.findIndex((g) => !g); if (level < 0) return false; this.put(level); return true }
  /** All of it, and at once. */ whole(): this { while (this.finish()); return this }
  /** Ends when all of it is there. Nothing if nobody has to wait, or if waiting does not help. */
  ready(): Promise<void> | undefined { return this.ask() ? new Promise((done) => { const f = () => { if (this.there) { this.told.delete(f); done() } }; this.told.add(f) }) : undefined }
  /** Hears of every form that comes. */ tell(f: () => void) { this.told.add(f) }
  private put(level: number, got?: Net) { if (this.made[level]) return; this.made[level] = form(got ?? net(this.plant.shape, this.detail[level], level)); if (!--this.left) asked.delete(this); for (const f of [...this.told]) f() }
}

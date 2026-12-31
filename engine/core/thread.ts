// A thread beside the game, in which what takes long is worked out: sounds, simpler shapes, how open the corners of models are, the bodies of creatures and of people of the game's own, pieces of a land of kilometres, and pictures unpacked. aside.ts starts it and hands it orders. The build packs this file, with what it needs, into the game as a part of its own.
import { run } from '../audio/dsp'
import { make, type Order } from '../audio/makers'
import type { Order as Seed } from '../char/creature-body'
import { grow, type Plant } from '../char/creature-grow'
import { net } from '../char/creature-mesh'
import { knit, type Plan } from '../char/flesh/knit'
import { ready, thin, type Job } from '../gpu/thin'
import { block, type Block } from '../fx/swirls'
import { openness, type Spots } from '../render/crease'
import { workOut, type Ground } from '../world/wide/order'
import { inflated, unwrap, type Wrapped } from './unpack'

const lists = (x: unknown): Transferable[] => ArrayBuffer.isView(x) ? [x.buffer as ArrayBuffer] : x instanceof ImageBitmap ? [x] : x && typeof x === 'object' && !(x instanceof Blob) ? Object.values(x).flatMap(lists) : []
const page = self as unknown as Worker
/** A body, and how finely it is to be made. */ interface Shape { plan: Plan; level: number }
/** Those that were grown last: every look is asked for in several degrees of detail. */ const plants = new Map<string, Plant>()
function body({ look, h, level }: Seed) { const key = JSON.stringify(look); let p = plants.get(key); if (!p) { if (plants.size > 7) plants.clear(); plants.set(key, p = grow(look)) } return net(p.shape, h, level) }
page.onmessage = async ({ data: [id, what, order] }: MessageEvent<[number, 'sound' | 'shape' | 'open' | 'body' | 'flesh' | 'picture' | 'land' | 'block' | 'bytes' | 'spent', unknown]>) => {
  if (what === 'spent') { (order as ImageBitmap).close(); return }
  if (what === 'shape' || what === 'flesh') await ready
  const got = what === 'picture' ? await unwrap(order as Wrapped).catch(() => undefined) /* then the page tries, and says what is wrong */ : what === 'open' ? openness(order as Spots) : what === 'land' ? workOut(order as Ground) : what === 'block' ? block(order as Block) : what === 'bytes' ? await inflated(order as string).catch(() => undefined) : what === 'body' ? body(order as Seed) : what === 'flesh' ? knit((order as Shape).plan, (order as Shape).level) : what === 'shape' ? run(thin(order as Job)) : run(make(order as Order)); page.postMessage([id, got], [...new Set(lists(got))])
}
page.postMessage([0]) // it is there

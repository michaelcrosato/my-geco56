// The thread beside the game in which sounds are worked out: aside.ts starts it and hands it orders. The build packs this file, with what it needs, into the game as a part of its own.
import { make, type Order } from './makers'
import { run } from './dsp'

const lists = (x: unknown): ArrayBuffer[] => x instanceof Float32Array ? [x.buffer as ArrayBuffer] : x && typeof x === 'object' ? Object.values(x).flatMap(lists) : []
const page = self as unknown as Worker
page.onmessage = ({ data: [id, order] }: MessageEvent<[number, Order]>) => { const got = run(make(order)); page.postMessage([id, got], [...new Set(lists(got))]) }
page.postMessage([0]) // it is there

// A thread beside the game, in which what takes long is worked out: sounds, and simpler shapes. aside.ts starts it and hands it orders. The build packs this file, with what it needs, into the game as a part of its own.
import { run } from '../audio/dsp'
import { make, type Order } from '../audio/makers'
import { ready, thin, type Job } from '../gpu/thin'

const lists = (x: unknown): ArrayBuffer[] => ArrayBuffer.isView(x) ? [x.buffer as ArrayBuffer] : x && typeof x === 'object' ? Object.values(x).flatMap(lists) : []
const page = self as unknown as Worker
page.onmessage = async ({ data: [id, what, order] }: MessageEvent<[number, 'sound' | 'shape', unknown]>) => { if (what === 'shape') await ready; const got = what === 'shape' ? run(thin(order as Job)) : run(make(order as Order)); page.postMessage([id, got], [...new Set(lists(got))]) }
page.postMessage([0]) // it is there

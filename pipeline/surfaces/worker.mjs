// Runs one job at a time in its own thread.
import { parentPort } from 'node:worker_threads'
const MAKERS = { materials: ['./surface.mjs', 'makeSurface'], hdris: ['./light.mjs', 'makeLight'], flipbooks: ['./flipbook.mjs', 'makeFlipbook'], textures: ['./noise.mjs', 'makeTexture'] }
parentPort.on('message', async ({ part, job, src, out }) => {
  try { const [file, fn] = MAKERS[part]; parentPort.postMessage({ ok: await (await import(file))[fn](job, src, out) }) } catch (e) { parentPort.postMessage({ error: `${job.name}: ${e.stack}` }) }
})

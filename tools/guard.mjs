// A loop that never ends lets a process grow until the computer has no memory left, and then the system ends far more than that process: on
// 31 December 2026 one test took 29 GB within a minute, and the whole terminal went with it, twice. So a thread looks on from beside every
// test (tests/part.mjs) and every game that runs inside Node (bare.mjs): the loop itself would let no timer of its own come to its turn.
import os from 'node:os'
import { Worker } from 'node:worker_threads'

/** Gigabytes that one process may take: most need one, the largest two. */
export const MOST = Math.max(4, Math.min(8, os.totalmem() / 2 ** 30 / 2))
let on = false
/** Ends this process when it has taken more, and says why. */
export function guard(most = +(process.env.GECO_MOST_GB || MOST)) {
  if (on) return; on = true
  new Worker(`const fs = require('node:fs'); setInterval(() => {
    const n = process.memoryUsage.rss() / 2 ** 30; if (n < ${most}) return
    fs.writeSync(2, '\\n✖ Stopped: this process has taken ' + n.toFixed(1) + ' GB of memory, more than the ${most.toFixed(1)} that are enough for any test.\\n  Fix: something in it never ends, and keeps what it makes: a loop that waits for what does not come, most likely in what you changed last. GECO_MOST_GB=12 allows more.\\n'); process.kill(process.pid, 'SIGKILL')
  }, 400)`, { eval: true, execArgv: [], stdout: false, stderr: false }).unref()
}

// Says whether this machine can build, draw and play games, and what to do if not.
import { browser, closeBrowser } from './browser.mjs'
import { advice } from './soft.mjs'
const quiet = process.argv.includes('--quiet')
try {
  const b = await browser(), soft = b.gpu === 'software'; if (!quiet) console.log(`Browser ${b.version()}, drawing with ${soft ? `the processor (no graphics card was found: everything works, but each picture takes seconds${b.keeps ? '; shaders are kept, so a game starts sooner the next time' : ''})` : b.gpu}.`)
  if (!quiet && soft && !b.keeps && advice()) console.log(advice()); await closeBrowser()
} catch (e) { if (!quiet) console.error(e.message); process.exitCode = 1; await closeBrowser().catch(() => {}) }

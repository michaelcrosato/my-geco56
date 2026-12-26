// Says whether this machine can build, draw and play games, and what to do if not. --slow: ends well if the processor draws, and a better driver would help.
import { browser, closeBrowser } from './browser.mjs'
import { advice } from './soft.mjs'
const slow = process.argv.includes('--slow'), quiet = slow || process.argv.includes('--quiet')
try {
  const b = await browser(), soft = b.gpu === 'software'; if (!quiet) console.log(`Browser ${b.version()}, drawing with ${soft ? `the processor (no graphics card was found: everything works, but each picture takes seconds${b.keeps ? '; shaders are kept, so a game starts sooner the next time' : ''})` : b.gpu}.`)
  if (!quiet && soft && !b.keeps && advice()) console.log(advice()); if (slow && !(soft && !b.keeps && advice())) process.exitCode = 1; await closeBrowser()
} catch (e) { if (!quiet) console.error(e.message); process.exitCode = 1; await closeBrowser().catch(() => {}) }

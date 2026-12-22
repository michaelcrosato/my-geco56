// Says whether this machine can build, draw and play games, and what to do if not.
import { browser, closeBrowser } from './browser.mjs'
const quiet = process.argv.includes('--quiet')
try { const b = await browser(); if (!quiet) console.log(`Browser ${b.version()}, drawing with ${b.gpu === 'software' ? 'the processor (no graphics card was found: everything works, but each picture takes seconds)' : b.gpu}.`); await closeBrowser() } catch (e) { if (!quiet) console.error(e.message); process.exitCode = 1; await closeBrowser().catch(() => {}) }

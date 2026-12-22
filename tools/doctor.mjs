// Says whether this machine can build, draw and play games, and what to do if not.
import { browser, closeBrowser } from './browser.mjs'
const quiet = process.argv.includes('--quiet')
try { const b = await browser(); if (!quiet) console.log(`Browser ${b.version()}, drawing with ${b.gpu === 'software' ? 'the processor (no graphics card found; pictures are the same, only slower)' : b.gpu}.`); await closeBrowser() } catch (e) { if (!quiet) console.error(e.message); process.exitCode = 1; await closeBrowser().catch(() => {}) }

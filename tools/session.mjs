// A game opened for playing by script: pilot, pictures, pointer.
import fs from 'node:fs'
import path from 'node:path'
import { openGame } from './browser.mjs'
const pilot = fs.readFileSync(path.join(import.meta.dirname, 'pilot.js'), 'utf8')
export async function openPlay(built, o = {}) {
  const s = await openGame(built, o), shots = []; s.shots = shots
  if (s.state !== 'ready') return s
  await s.page.exposeFunction('__gecoShot', async (label) => { shots.push({ png: await s.page.screenshot(), label }) })
  await s.page.exposeFunction('__gecoPointer', async (kind, x0, y0, x1, y1) => {
    const v = s.page.viewportSize(), m = s.page.mouse
    if (kind === 'tap') { if (o.device && o.device !== 'desktop' && o.device !== 'tv') await s.page.touchscreen.tap(x0 * v.width, y0 * v.height); else await m.click(x0 * v.width, y0 * v.height) }
    else { await m.move(x0 * v.width, y0 * v.height); await m.down(); for (let i = 1; i <= 8; i++) { await m.move((x0 + (x1 - x0) * i / 8) * v.width, (y0 + (y1 - y0) * i / 8) * v.height); await s.page.evaluate(() => window.__geco.tick(2)) } await m.up() }
  })
  await s.page.evaluate(pilot)
  /** Runs a script body with t and g. js is code for the inside of an async function, or a bundled file that sets window.__body. */
  s.pilot = async (js, limit = 90) => {
    const timer = setTimeout(() => s.page.evaluate((n) => { window.__geco.halt = `it was still running after ${n} seconds of real time. Something it waits for never happens, or it asks for hours of play. Give waits an end (t.until(test, 30)), or more time: --limit 300` }, limit).catch(() => {}), limit * 1000)
    try { return await s.page.evaluate(`window.__gecoPilot(async (t, g) => {\n${js}\n})`) } finally { clearTimeout(timer) }
  }
  s.shoot = async (label) => shots.push({ png: await s.page.screenshot(), label })
  return s
}
/** Prints problems, errors first, each with its place in the game's code. */
export function printProblems(given, max = 8) {
  // The same mistake turns up on every device and in every scene: say it once.
  const once = new Map(); for (const p of given) { const key = p.level + p.text.replace(/^scene "[^"]*": /, '').split('\n  At:')[0], was = once.get(key); if (was) was.count = Math.max(was.count ?? 1, p.count ?? 1); else once.set(key, { ...p }) }
  const list = [...once.values()], errors = list.filter((p) => p.level === 'error'), warns = list.filter((p) => p.level !== 'error')
  for (const p of [...errors, ...warns].slice(0, max)) console.log(`${p.level === 'error' ? 'ERROR' : 'warning'}${p.count > 1 ? ` (${p.count} times)` : ''}: ${p.text}`)
  if (list.length > max) console.log(`… and ${list.length - max} more; the first ones usually cause the rest`)
  return errors.length
}

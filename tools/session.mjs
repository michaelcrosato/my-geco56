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
  s.pilot = (js) => s.page.evaluate(`window.__gecoPilot(async (t, g) => {\n${js}\n})`)
  s.shoot = async (label) => shots.push({ png: await s.page.screenshot(), label })
  return s
}
/** Prints problems, errors first, each with its place in the game's code. */
export function printProblems(list, max = 10) {
  const errors = list.filter((p) => p.level === 'error'), warns = list.filter((p) => p.level !== 'error')
  for (const p of [...errors, ...warns].slice(0, max)) console.log(`${p.level === 'error' ? 'ERROR' : 'warning'}${p.count > 1 ? ` (${p.count} times)` : ''}: ${p.text}`)
  if (list.length > max) console.log(`… and ${list.length - max} more`)
  return errors.length
}

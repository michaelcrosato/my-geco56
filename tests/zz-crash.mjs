import { play } from './harness.mjs'
import { closeBrowser } from '../tools/browser.mjs'
const KINDS = process.argv.slice(2)
for (const kind of KINDS) for (const n of [1, 3]) for (const far of [true, false]) {
  const s = await play(`import { game } from 'geco'
game({ title: 'Crash', look: 'horror', controls: ['fire', 'light', 'interact'], play(g) {
  g.plane({ size: [60, 0, 60] }); const s = g.state as any
  const hero = s.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 90 })
  for (let i = 0; i < ${n}; i++) g.character('${kind}', { pos: ${far ? '[12 + i * 3, 20]' : '[12 + i * 0.3, 20]'}, hp: 50, tag: ['enemy'], team: 'foe' })
} })`)
  await s.run(0.5); await s.eval((g) => { for (const e of g.all('enemy')) e.hurt(500) }); await s.run(6); await s.eval((g) => g.checkpoint('A')); await s.run(1); const saved = await s.eval((g) => [g.save.$point?.name, g.save.$point?.gone, g.all('enemy').length])
  await s.eval((g) => { g.go('title') }); await s.run(1.2); await s.eval(() => { document.querySelector('.ui-home .ui-btn[data-id=continue]')?.click() })
  let r = 'fine'; try { await s.run(1.5) } catch (e) { r = String(e.message).split('\n')[0].slice(0, 120) }
  console.log(kind, n, far ? 'apart' : 'together', JSON.stringify(saved), '->', r, JSON.stringify((await s.errors().catch(() => [])).slice(0, 1)).slice(0, 160)); await s.close().catch(() => 0)
}
await closeBrowser(); process.exit(0)

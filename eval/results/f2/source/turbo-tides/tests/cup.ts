import { test } from 'geco/test'
import { pilot } from './pilot'
test('the whole cup: three races, points, the podium, and again', async (t, g) => {
  await t.start('play', { mode: 'cup', difficulty: 'Easy' }); const seen: string[] = []
  for (let k = 0; k < 3; k++) { await t.until(() => (g.state as any).race && !seen.includes((g.state as any).course), 90); seen.push((g.state as any).course); const race = (g.state as any).race, me = pilot(t, g); await t.until(() => race.state === 'over', 260); t.log(seen[k], me.place, me.time.toFixed(1)) }
  t.equal(seen.join(), 'coral,cinder,neon'); await t.until(() => g.sceneName === 'ceremony', 60); t.release(); await t.until(() => g.over, 60); await t.wait(3); await t.shot('end'); t.expect(g.won, 'a good driver stands on the podium on easy'); t.expect((g.save as any).cups.Easy <= 3)
  await t.click('Play again'); await t.until(() => (g.state as any).race?.state === 'run', 60); t.equal((g.state as any).course, 'coral')
}, { limit: 170 })

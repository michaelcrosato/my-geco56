import { test } from 'geco/test'
for (const level of [1, 2]) test(`level ${level} can be finished with every move`, async (t, g) => {
  await t.start('play', { level, auto: true }); const seen = new Set<string>(); g.update(() => { seen.add(g.state.hero.doing) }); await t.until(() => g.over, 150); t.expect(g.won, 'won')
  for (const d of level === 1 ? ['slide', 'wall', 'pull', 'rope', 'climb', 'rail', 'glide'] : ['pull', 'climb', 'zip', 'pound', 'rail', 'rope', 'glide']) t.expect(seen.has(d), `never used: ${d}`)
}, { limit: 200 } as any)

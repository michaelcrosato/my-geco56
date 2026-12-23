import { test } from 'geco/test'
test('the whole road can be won, with a fork and a last stand', async (t, g: any) => {
  await t.start('play', { difficulty: 'Easy' })
  for (let n = 0; n < 40 && !g.over; n++) {
    await t.wait(1); try { await t.read() } catch { /* nobody speaks */ } if (g.over) break
    const b = g.battles[0]; if (b && !b.over) { await t.until(() => b.started, 12); b.auto(); await t.wait(5) }
    for (const word of ['Try again', 'To the camp', 'March']) { try { await t.click(word); await t.wait(1.5) } catch { /* another panel is open */ } }
  }
  t.expect(g.won, 'the campaign is won'); t.expect(!g.save.$campaign, 'and forgotten')
}, { limit: 240 })

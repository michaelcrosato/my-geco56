import { test } from 'geco/test'
test('every guest can be asked, and then all of them dance', async (t, g) => {
  await t.start('play'); for (const guest of g.all('guest')) { await t.use(guest); for (let i = 0; i < 40 && !guest.data.dances; i++) { t.press('interact'); await t.wait(0.3) } t.expect(guest.data.dances, `${guest.name} comes`) }
  await t.until(() => g.won, 40, 'the ball is over')
})

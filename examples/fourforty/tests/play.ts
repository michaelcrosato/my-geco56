import { test } from 'geco/test'
import type { Game } from 'geco'
const heard = (g: Game) => g.audio.mixer.log.filter((x) => x.name.startsWith('note harp'))

for (const level of ['adagio', 'allegro', 'presto']) test(`${level}: whoever plays well gets to the stage, and hears the tune`, async (t, g) => {
  await t.start('play', { level }); g.bot(g.player, 'runner', { skill: 1 }); await t.until(() => g.over, 75); const { hit, all } = g.state; t.log(level, hit, 'of', all, 'notes'); t.expect(g.won, 'won'); t.expect(hit >= all * 0.97, `${hit} of ${all} notes: enough for a standing ovation`); t.equal(g.state.most, hit, 'one after the other: the whole orchestra has joined in')
})
test('the first eight notes of the Ode to Joy, each on its beat', async (t, g) => {
  await t.start('play', { level: 'allegro' }); g.bot(g.player, 'runner', { skill: 1 }); await t.until(() => heard(g).length >= 8, 20)
  t.equal(heard(g).slice(0, 8).map((x) => +x.name.split(' ')[2] - 69).join(' '), '4 4 5 7 7 5 4 2'); const at = heard(g).slice(0, 8).map((x) => x.time); for (let i = 1; i < 8; i++) t.near(at[i] - at[i - 1], 0.5, 0.09)
})
test('whoever stumbles is out of tune, and in tune again after some right notes', async (t, g) => {
  await t.start('play', { level: 'allegro' }); g.bot(g.player, 'runner', { skill: 1 }); await t.until(() => g.state.hit >= 5, 20); g.player.entity!.emit('stumble', 'low'); t.equal(g.state.row, 0); t.expect(g.state.flat > 20); await t.until(() => g.state.flat === 0, 12)
})
test('nobody cheers for whoever only runs straight on', async (t, g) => { await t.start('play', { level: 'adagio' }); await t.until(() => g.over, 75); t.expect(!g.won) })

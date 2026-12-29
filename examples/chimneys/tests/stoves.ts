import { test } from 'geco/test'
import type { Field } from 'geco'

test('a first harvest keeps a neighbour warm, and what grows beside that chimney is green in winter', async (t, g) => {
  await t.wait(0.3); const S = g.state, [tilda, ambrose] = S.$beds as Field[], days = S.$days; t.expect(tilda.warm && !ambrose.warm, 'Tilda has wood for two days')
  await t.explore({ seconds: 330, until: () => S.gifts[0] > 0 }); t.expect(S.gifts[0] > 0, `no gift by ${days.name} ${days.clock}`); t.expect(S.fires[0] >= 3, 'she lights her stove'); await t.shot('the first gift')
  // Beetroot is for autumn: sown on its last day, it stands still in the cold and grows on beside a stove.
  days.day = 5; for (const bed of [tilda, ambrose]) for (const s of bed.squares) { bed.do('clear', s); bed.do('dig', s); bed.do('sow', s, { crop: 'beet' }); bed.do('water', s) }
  days.day = 6; days.hour = 9; S.fires = [3, 0, 0]; const age = (bed: Field) => bed.squares[7].age; await t.wait(2); const was = [age(tilda), age(ambrose)]; await t.wait(20)
  t.expect(age(tilda) > was[0], 'it grows in warm earth'); t.equal(age(ambrose), was[1]); await t.shot('winter')
}, { limit: 420 })

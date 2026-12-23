import { test } from 'geco/test'
// Holds for any game. Add one that plays yours from start to win: ./geco docs testing
test('a minute of random play breaks nothing', async (t, g) => { await t.mash(60); t.expect(g.entities.length > 0, 'something is there') })

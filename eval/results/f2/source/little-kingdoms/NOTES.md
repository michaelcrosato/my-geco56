# Little Kingdoms
Toy kingdoms on an attic workbench, raided by dust bunnies, mice, moths and beetles.

- `data.ts` every number and word: towers, branches, foes, the three kingdoms, `hard` (foe health on the first and last wave).
- `models.ts` all towers, the mouse hole, the cat, the signal box. `towers.ts` how they fight and the fork at tier II. `hero.ts` Dame Bramble: aim, flight, holding the road.
- `twists.ts` the train the player signals (Vale), cold snaps and warm fires (Frostholm), what bosses do, the cat. Duneglass uses the engine's storm.
- `dock.ts` the two round buttons. `tests/bot.ts` three kinds of players.

Balance on Normal: the Vale is won by all three bots, Duneglass by careful and usually casual, Frostholm hangs on the Rat King. Scan with `play(... {level, a, z})`: they override `hard`.

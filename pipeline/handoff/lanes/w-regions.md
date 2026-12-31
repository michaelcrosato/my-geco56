# `w-regions`: regions, names and prints

Built, 28 commits, and ready by its builder's word; **nothing of it is in `main` yet**. Somebody with fresh eyes had just begun to use it and left no report.

**Next**: merge the trunk, let somebody use it who knows only the docs (below), mend, bring it home. The builder never listened to the sounds at the edge of a region, and measured before his last change of the shaders.

## What was asked for

Read the text of this lane in flows/wide-water.js (the third package, "regions, names and prints"), package B and the rules at the top of plans/wide.md, and in the private notes OPPORTUNITIES.md item 23. Ground that burns, freezes, dies and comes back to life under one's feet is among the strongest things a game can show, and an agent should have it in one line; its edge is where the beauty lies (embers, frost creeping, grass standing up again). Everything that stands in the region takes part: ground, grass, trees, rocks, props, houses, water at the shore, flat ground and levels of rooms too. The same numbers for rules as for the picture, the number of places is free, and it holds in worlds of eight kilometres. Prints are clues as well as beauty: guards and hunters can follow them (docs stealth: use what is there), feet, paws, wheels and sledges leave their own, snow and wind fill them, wet feet dry off. g.zone names places: a title at the first visit, the name on the map, music and sky that change softly, g.place for rules. Also asked for by agents: a paved square in one call and flat ground that is not grass (today they guess world.path([[0,0]], { width }) and flat 'paved'), so that a square, a deck, a car park, a dance floor is one plain word. Look at every look (ash, snow, frost, burnt, dry, corrupt, grown, night, and one of your own) by day, at dusk and at night, near and from the air, on low on a phone. Prove it with tests (rules equal the picture, two machines agree, nothing is left behind after a restart), a page of its own under 900 words, and an example small and strong enough that somebody wants to steal the idea.

## What its builder said

**Regions, names and prints: ready to merge.** Branch `wt/w-regions` at `e515e4d7`, with trunk `eb17e836` merged in.

**Calls**
- `g.veil('burnt', { grows: 2, lasts: 14 }).spread([0, 14], { r: 3 })`: fire passes as a ring and the meadow returns. Eight looks or your own. `fill`, `clear`, `at` and `share` do the rest.
- `g.prints.near(hero, 8)`, also `of`, `next`, `lay`. Guards follow prints; other minds need `tracks: true`.
- `g.zone({ pos, r: 17, name: 'Heron Mere', music, sky })` and `g.place(hero)`.
- `g.pave('square', { at, r: 8 })`, or `flat: [{ at, r, ground: 'deck' }]`.

Pages: `docs/regions.md`, `docs/places.md`. Example: `examples/thaw`.

**Proof**
- Every test group I ran passed on its last run; the whole suite was not run.
- Tests cover rules equal to the picture, bit-equal runs, a clean restart and a lost card.
- Two real pages online matched at 15 checkpoints over 8 s. That was a scratch script, not a repository test.
- Late probing found and fixed real bugs:
  - vector places were taken for rooms
  - growth leaked through thin walls and stalled in doors
  - rules found snow under roofs
  - foreseen online steps left prints
- Seventy walkers in snow cost 0.7 ms a picture (median).

**Deviations**
- Seven regions at most at once, though each can lie in any number of places.
- Grass and hard dry earth keep no prints.
- A zone's sky cannot change the hour, because the hour belongs to the whole world.
- Rules remember 1,100 prints, so a crowd's older ones stay visible after rules forget them.
- I changed other lanes' code:
  - `roofAt` ignores ceilings below the asker
  - toys leave tracks
  - crops burn and freeze
- `GUIDE.md` lost a few hints to stay under 11,000 characters.

**Open**
- Checkpoints do not restore regions; a game must lay them again, as Thaw does.
- Fast fires on large lands are uneven: at 4 m/s on 400 m, 1.6 ms a step on average, 13 ms at worst.
- Frame times were measured before the last shader change: seven regions took 10.7–12.8 ms, none 7.7–8.2 ms (1080p, high).
- Edge sounds were never listened to, and phones were only emulated.

## Use it, knowing only the docs

Make a small game with it in which the land itself is the opponent or the prize: something spreads, the player pushes it back, places have names, a hunter follows prints in snow or ash. Play it on foot and from above, by day and at night, on a phone, in split screen. Then try what an agent would try next: a frozen lake that thaws, a room that rots, a paved market square with a fountain.

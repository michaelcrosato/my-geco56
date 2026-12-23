# Sumo Skies
- `data.ts` animals, hats, push strengths, pick-ups. `brawl.ts` the fight. `islands.ts` five islands. `bots.ts` computer players. `dojo.ts` lessons. `scenery.ts` backdrop. `models.ts` hand-built models.
- Weight is the heart of it: dumplings and knock-offs fatten (`Brawl.fatten`), a full shove knocks a dumpling out, and `Brawl.weight` feeds the drum's and the whale's lean and the ice.
- The arena is registered 1.8 m below the floor on purpose: floors that lean would otherwise count as foreign ground.
- The shove action is called `bump`: the engine's own newcomer rules would cancel anything named shove, and our shove strikes on release. `Brawl.mercy` does that job here.
- Moving ground works by `Fighter.drift`: taken off before the walker steps, put back after.

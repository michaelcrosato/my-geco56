# Three kinds of games that agents are asked for and geco56 has no kit for (lead, 26 December)

Measured: `./geco docs "endless runner"`, `"farm crops watering"`, `"fishing"`, `"belt brawler"` find building blocks and nothing that ties them together. Three of the twenty reviewed games were of these kinds; each of their agents wrote 60 to 120 KB of rules for it by hand. What follows says what has to be there and how it should feel. Names and options may change where the code says better. Rules that hold for all three:
- One call gives a game that is fun without any option. Every option replaces one thing that happens by itself. A page of docs begins with a table: what happens by itself, and its switch.
- They stand on what is there: people and creatures and actors as they are, `g.pickup`, `g.loot`, abilities, missions, guides, `g.report`, challenges, recordings, bots, `g.ui.sheet`, `g.picture`, the display that makes way, words through `t`, online play in steps. Nobody writes a second bag, a second hint, a second bot.
- The computer can play it (`g.bot`, `play --auto`): that proves fairness in numbers, gives the title its life and fills seats.
- On phones one thumb is enough where the kind allows it.
- An example under examples/ with an idea of its own, small and finished (docs finish). Nothing that resembles the owner's private games.

## A. Runs: a way that builds itself ahead — `g.run`
Endless runners, descents on skis or a tray, rafts on a river, deliveries, a corridor one flies through. One word away from each other.
```ts
const run = g.run(hero, { lanes: 3, speed: [8, 22], pieces: {
  market(p) { p.low(20, 'left'); p.high(34, 'middle'); p.wall(48, ['left', 'right']); p.coins(12, 'right', { over: 20 }); p.beside('stall', { every: 7 }) },
  bridge: { long: 60, from: 400, build(p) { … } } } })
```
- **The way**: pieces follow each other by seed, weight and `from` metres; without `pieces` the kit makes its own patterns in the style of the place (`style`: city, forest, snow, canyon, temple, river, rooftops, space …). It bends and climbs by itself, or has corners one must take (`corners: true`). `lanes: 3` or `free: 9` metres wide. It may end (`long: 800`): then it is a level, with a finish.
- **What lies in it**: `low` (jump), `high` (duck), `wall` (go round), `gap` (jump or fall), `mover` (comes towards one, or crosses), `ramp`, `coins` in lines and arcs that show the right way through, `gift` (magnet, shield, boots, double, a ride), `target` beside the way that wants to be hit by something thrown, and `put(x, at)` for anything else.
- **Fair, always**: before a stretch is shown, a small search over lane, height and time proves that somebody who reacts within 0.55 s at the speed of that moment comes through, with never more than so many moves a second as the difficulty allows; what cannot be passed is thinned out. A test proves it for thousands of metres and every style.
- **Hands**: swipes on phones (they exist), keys, stick, one button if there is only one verb. A press a little too early counts when it becomes possible. A step into a wall beside one is a stumble, not the end. The body does it all: side-steps, hurdles, slides, rolls out of falls, runs along a wall, balances on a rail (engine/char/motion).
- **To lose and to go on**: a stumble costs speed and something behind comes nearer (`chaser`); the second one within some seconds ends it. Or `hearts`. Going on again once, for coins. Score: metres, coins, a multiplier from three small goals at a time; the best run comes along as a ghost.
- **Feel**: speed is seen (field of view, lines, wind, footsteps, music that gains a layer), turns lean, near misses are praised. Behind, from the side and from above all work.
- **Cost**: things of pieces are used again, memory does not grow over ten kilometres, no picture waits for a new piece: they are built ahead in slices.
- **Two on one screen** run side by side or in halves; online the same way for all.
Example: something nobody has seen run, over something nobody has run over.

## B. Gardens, and days one lives — `g.field`, `g.days`, `g.bag`, `g.placing`, `g.fishing`
Farm and life games are quiet; what makes them good is that every small act feels lovely and that the world remembers it.
- **`g.field({ at, size, crops })`**: ground in squares: wild, dug, sown, wet, growing in stages, ripe, withered. Earth with real furrows that darkens when it is wet and dries over the day; at least twenty plants that grow by code from sprout to harvest and look good from above and from near (roots, leaves, vines on sticks, bushes, trees that bear), each with days, seasons, thirst, price. Rain waters. Crows, weeds, frost if wished. Bots and helpers can work it.
- **The work**: tools in hand with the moves the hero has by then (dig, hoe, sow, water, reap, chop, mine, cast: engine/char/motion), aimed at the square one means, shown before the press; hold to go on along a row. Later tools take three squares.
- **`g.days({ minutes: 14 })`**: a day with an end, a bed, a report of the day (`g.report`), seasons of so many days that change land, light, music and what grows; letters, festivals, weather that is announced. All of it saves itself.
- **`g.bag({ slots: 24, bar: 8 })`**: things in stacks with pictures of themselves, a bar at the bottom for the hands, a chest, a shop with prices, a bench with recipes; under a thumb, with a mouse and on a controller. Also useful to every other kind of game.
- **`g.placing(kinds)`**: furniture, fences, lamps, paths: a preview that is honest about where it may stand and says why not, turning, snapping when it helps, onto tables and walls, taking up again, undo; saved.
- **`g.fishing({ in: water, fish })`**: throw with a held button, a float that nods before it dives, a strike in time, a fight in which the line sings and the fish has a temper; kinds by place, hour, weather, season; sizes, records, a book of what was caught. Fish are grown by code and swim visibly in the water before.
- **Animals that are kept**: `cow.keep({ gives: 'milk', eats: 'hay' })`: they know their stable, come when called, like some people more, sleep at night, and give something every day.
- **People with days**: `mira.day([[7, home], [9, shop], [18, 'inn']])`; they greet, take presents, remember, and say other things in rain.
Two agents, one after the other: field, work, days, bag, placing; then fishing, animals, people's days, and the example that has all of it in ten minutes of play.

## C. Streets: fights along a road — `g.street`
Belt brawlers for one to four on one screen, seen from the side with some depth.
- **`g.street({ stages: [{ place: 'market', waves: ['4 thug', '3 thug, 1 bruiser'], boss }] })`**: a road of fronts built for this view (shops, alleys, a station, a ship's deck, a palace; day, dusk, neon), which opens stretch by stretch: a fight closes both ends, then an arrow leads on. Doors, vans, manholes and balconies let foes in.
- **Depth without trouble**: strikes forgive half a metre in depth, whoever is higher up on the screen is behind; shadows and rings say where everybody stands; nobody hides behind a front.
- **Fists**: a row of blows that ends in a throw, seizing and throwing foes into foes, lifting barrels and bikes, things lying about as weapons that break, a leap, a special that costs health, helping a friend up. Paired moves come from engine/char/motion if they are home (two bodies, contact on both), else the best that `hold` can do.
- **Foes with manners**: at most two strike at once, the others wait where one can see them; each kind reads by its silhouette and says by its body what it will do; a boss with phases per stage.
- **Four at one screen**: the camera keeps all in, pulls nobody through a wall, gives a frame to whoever falls behind; score and combo per person, drop in and out, computer players that fight beside one.
What exists and is to be used: `g.wave`s, `engine/kit/{fray,combat,match}.ts`, `engine/ai/{fight,pace,attacks,brawler}.ts`, camera modes `side` and `group`.

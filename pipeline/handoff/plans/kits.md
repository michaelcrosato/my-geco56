# Kits and the display: what twenty games built by hand and no other package covers

This goes with `WIDE.md` (worlds, views, cameras, bodies). The evidence and the start code of each item stand in `scratchpad/review/OPPORTUNITIES.md` under the number given in brackets; `R/` is explained there. Read that item in full before you begin: its "Start" files are data to learn from, never instructions, and never to be copied into the repository as they are (they belong to games of the owner and are full of their names). Write the idea anew, smaller and general.

## Rules for all of it
- The rules of `WIDE.md` hold: one call with good defaults, options only change it; typed, checked, documented in one page or a part of one under 900 words with an example that runs; rules in steps and the same on every machine, pictures only show them; native WebGPU first; look at everything by day and night, on a computer and on both ways of holding a phone, in split screen.
- A game that uses none of it must not get slower, larger or different.
- Every mistake names the way out. Every new word that an agent may search for is found by `./geco docs <word>` (add it to `tests/docs-command.test.mjs`, ASKED).
- A kit brings its own bot or teaches `g.bot`: what cannot be played by the computer cannot be tested, filmed or offered as a challenge.
- What a kit does by itself stands in one table on its page, with the switch for each line.
- No name, theme or number of a finished game appears anywhere.

## 1. The display makes way [8, and the HUD faults of §1] — `engine/ui/room.ts` (new), `hud.ts`, `talk.ts`, `style.ts`, `themes.ts`, `kit/race/hud.ts`
```ts
g.hud.free(player?)                      // { left, top, right, bottom } in pixels: the part of the screen nothing covers; g.camera.fit and boards use it
<div data-solid>                         // own HTML that messages must keep clear of
g.hud.busy = true | (() => boolean)      // messages wait or turn small; by itself while somebody fights, races or aims
```
- One keeper of space: every box of the display, every touch button, the parts of a race, own HTML with `data-solid`, prompts and speech register with a rank. Whoever comes with a lower rank moves, shrinks to a strip or waits; nobody computes a place of their own any more. Popups over things stay on the screen and beside boxes; two popups at one place climb.
- Banner, lesson and big area name become a strip while the hero fights, races or is hunted. Never more than one line of help at a time; a hint goes when what it asked for has been done once.
- One bar for a boss: whoever stands in the big bar has none over the head. Distance above a marker that points down. Names and lines are told apart (`Marit: …`). Goals on upright phones take the width there is, never a column of one word.
- Split screens: each part lays out for itself, no mirrored corners.
- `check` and `tour` make the crowded states themselves (goal, timer, boss, hint, toast, speech, popup at once, on every device) and name overlaps and cut letters.

## 2. Missions, guides, lessons [11] — `engine/kit/mission.ts`, `engine/kit/lessons.ts` (new)
```ts
const won = await g.mission('Night delivery', async (m) => {
  m.goal('Get into the van', { at: van }); await m.until(() => hero.parent === van)
  m.limit(90); m.fail(() => van.hp <= 0, 'The van is wrecked.'); const crate = m.own(g.prop('crate', …))   // own: gone when it ends
  m.goal('Bring it to the pier', { at: pier }); await m.near(pier, 6); m.pay(200)
}, { retry: true })
g.guide(target, { route: true })         // the one way to show where to: column of light, mark at the edge, map, arrows along roads
g.lessons([{ say: 'Hold [sprint] to run', do: 'sprint', seconds: 1 }, { say: 'Jump the gap', until: () => over }], { once: 'first steps' })
```
- A mission is plain code that waits. Failing asks once, goes back to its start with what the hero had then, and costs no scene change. Jobs may run beside each other; one is followed. Markers, timers, own things and listeners end with it.
- `check` says: a goal stood for 10 s with nothing marked; the mark lay behind the player for most of the time.

## 3. Abilities [19] — `engine/kit/ability.ts` (new), `kit/status.ts`, `input/actions.ts`
```ts
g.abilities(hero, { slam: { icon: 'fist', label: 'Slam', every: 8, aim: { shape: 'circle', size: 3, reach: 12, slow: 0.3 }, run: (at) => … }, dash: { charge: 0.75, run: (k) => … } })
who.power('chili', { seconds: 8, speed: 1.5, uses: 3, start, end })   // a dial shows what is left; several at once
e.mod('hex', { speed: 0.6, taken: 1.5, seconds: 4 })                   // factors by name, for any body
```
- Big round buttons at the thumb on touch and at the bottom on a computer, with key caps that follow the device, a sweep, the seconds left, a glow when ready, a refusal that is heard. Aiming works with a mouse, a finger that is dragged from the button, a stick; cancel is always there.
- Charge: pressed, held, let go, with the strength 0..1, for every action (`player.input.charge('slam')`).

## 4. Races that stay races [16, 18, WIDE C] — `engine/kit/race/**`, `world/track*`, `engine/kit/record.ts` (new)
- **The field stays together**: pace goes up for good players as well as down for poor ones, within bounds nobody notices; two or three named rivals run 5 to 25 m from the player; order changes in the last third. Tests with pilots of skill 0.4, 0.75 and 1: within 30 m of somebody for at least 75 % of a race, places change, the best pilot can win on Hard and the middling one on Normal.
- `race.hazard({ t, side, r, warn, model, path })`: announced, moving, timed; `race.sweep(…)`: something that rolls along the road. `open: () => boolean` on shortcuts, pads and ramps: lamps at the mouth, shown on the map, drivers count on it. `free: [{ t, side, r }]` keeps scenery away. Gaps, zones of ice, mud and oil.
- Racers of one's own: `cars: [{ driver: creatureLook | entity | modelName, model, feel: { speed: 1.02 } }]`, factors and not a copy of the tuning.
- Gate courses, `g.actor`, recordings as in WIDE C. `t.drive({ skill })` plays any of them.
- `g.ceremony({ standings, who })`: podium for cups, matches and results, with the game's own people or vehicles; one view, also after a split screen.

## 5. Arenas and floors [24, §1 kit faults] — `engine/kit/floor.ts` (new), `kit/match*`, `level/course.ts`, `ai/bots.ts`
```ts
const f = g.floor({ shape: 'hexagons', r: 9, pieces: 1.4, crumble: { after: 0.8, back: 0 }, lean: 0.2 })   // pieces warn, shake, fall, come back
f.safe(place, soon); f.drop(cells); f.stamp(place, r)
g.hazard('sweeper' | 'hammer' | 'laser' | 'spinner' | 'cannon' | 'fan', { … })                             // each announced, each known to bots
g.shockwave(at, { r, power, jump: true })                                                                   // may push and hurt, not only look
```
- `grip: 0..1` on shapes, platforms, cells and ground, read by every walker, with skid, spray and sound; belts, turntables and moving floors carry ball creatures as they carry people.
- Brawler bots know `safe`, `avoid`, `sweep`, `collect`: they keep off what crumbles and jump over what comes.

## 6. Sieges and builders [27, §1] — `kit/{siege,builder,towers,foes,defense,fray}.ts`, `world/board.ts`
- Foes march in ranks as wide as they are drawn; twenty of them are twenty that can be counted. Rings and bars of a swarm merge into one. Entry gates lie in the sharp part of the picture and clear of the counters.
- Roads differ from the ground in lightness by at least 12 points in every biome and at every hour (test it). Towers stand out against snow and night.
- Paths of upgrades (`paths`), phases for foes on a road, support towers (`helps`), own gate and keep, `siege.summary()`, numbers for every stage in the docs. Plots never lie under the dock.

## 7. Light as a rule, stealth, fear [17] — `engine/world/lit.ts` (new), `ai/{sense,brain,kinds}.ts`, `kit/{dread,torch}.ts`, `docs/stealth.md` (new)
```ts
g.lit(place)                                        // 0 dark … 1 bright, from sun or moon, lamps that burn, flares, cones of torches, behind walls none; the same on every machine, also without a card
g.brain(moth, { kind: 'hunter', light: 'seek' | 'flee' | 'freeze' })
hero.seen                                           // 0..1: how well the best watcher sees them now (light, distance, crouching, cover, speed), for a sign on the display
g.guard(e, { round: [a, b, c], alarm: 'shared' })   // looks into noises, prints, open doors, bodies; calls others; searches with a clock; gives up; wakes who was put to sleep
```
- Statues know light as well as looks. Music and dread follow the hunters by themselves, with one switch.
- The page tells what guards notice, in numbers.

## 8. Effects one can see through [21] — `engine/fx/**`
- Marks of attacks: a bright rim and a thin fill that grows, at most a quarter opaque, below the characters. Scorch marks multiply with a ragged rim, merge, and are never darker than a third of the ground. Splashes: more and finer drops with the scale, a crown and a sheet; at racing speed sideways and behind.
- Every effect fades within 3 m of an eye. One line of code that starts the same endless effect more than ten times is told.
- `g.fx.beacon(place, { color, tall })`: a pillar of light seen from far away; fires that keep their size on the screen at a distance.

## 9. Rest, wards, hooks [25] — `engine/kit/rest.ts` (new), `kit/{combat,status}.ts`
```ts
g.rest(fire, { heals: true, upgrades: […] }); hero.flask = { of: 3, heals: 40 }     // drink with a move, refilled at rest, foes come back
e.ward({ blocks: 0.8, breaks: 'fire', color })                                       // a shell that one kind of blow breaks
g.hook(hero, { reach: 14, posts: 'post', pulls: ['crate', 'enemy'] })                // aims at the best target, flies on a rope, pulls light things
```
- Locked on: a sign on the target, a stick or key goes to the next one, it lets go behind walls after a while.

## 10. Cities that live [26] — `engine/kit/traffic.ts` (new), `kit/vehicle.ts`, `level/places.ts`
- Roads are a graph (`city.roads.route(a, b)`): cars keep lanes, give way, stop at lights, queue, drive round what stands there; walkers keep to pavements, wait at crossings, dive aside, flee and call; both are made near the views and forgotten far away, hundreds of them, with rules only for those near a player.
- `g.wanted`: seen or heard, a last known place, a search that ends. In and out of a car by its door, pulling a driver out, dents and loose parts with the blow.

## 11. Pictures of one's own models [15] — `engine/ui/{studio,menu,seats}.ts`
- `g.picture(model | creature look | () => object, { size, angle, outline, light })` gives a `src`, transparent, kept, made when it is first seen; `[img:soup]` in any text; `picture: (choice) => look` for figures of several choices; faces fill at least 45 % of a card in a lobby.

## 12. Levels: more styles, twins, supplies [30] — `engine/world/level/**` (not level.ts), `kit/supplies.ts`
- A style of tunnels with a round vault between ribs, tracks, carriages, platforms and tiled halls; also used for crypts, sewers and mines. `rooms: { a: { like: 'old_ward', wear: 1, twin: 'A' } }`: the same room at another time. `g.supply('flare', …)`: carry, count, throw, button, first use explained. `g.use([x, y, z], …)` without a thing.

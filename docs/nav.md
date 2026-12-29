# Getting about: orders, ways, crowds, computer players
> `await e.goTo([12, 4])` walks there round everything you built, upstairs too, and tells you whether it arrived.

Works for characters, creatures and any plain entity. The map of the ground makes itself from what is solid and follows every change.

| Order | |
|---|---|
| `e.goTo(place, { near, speed, walk, look, seconds })` | `await` gives true on arrival, false when there is no way |
| `e.chase(entity, { near, lead })` | keeps after it |
| `e.flee(from, { far })` · `e.wander(r)` · `e.circle(target, r)` | |
| `e.patrol([places], { wait, back })` | over and over |
| `e.stop()` | |

A new order replaces the old one, and giving the same order on every step is fine. Crowds queue at doors, pass on the right and do not lock up. `e.legs` has the details: `speed`, `can.jump`, `fly = 3` (hovers at that height), `dive = 0.5` (swims that deep), `leapTo(place, seconds)`.

```ts
const smith = g.character('blacksmith', { pos: [0, 0] })
const day = async () => { for (;;) {
  await smith.goTo(anvil, { walk: true }); await smith.play('hammer'); await smith.goTo(well, { walk: true }); await smith.play('drink')
} }
day()
g.squad(g.all('soldier'), { formation: 'wedge' }).goTo([20, 6])     // line, column, wedge, block, ring
```

**Asking the map**: `g.path(a, b)` corners or null (to an entity: ends beside it) · `g.nav.random(at, r)` a place that can be reached · `g.nav.reachable(a, b)` · `g.nav.floor(at)` nearest ground · `g.nav.straight(a, b)` · `g.nav.cover(at, from)` a hiding place · `g.roads.route(a, b)` along roads (docs missions). Options `{ as: entity }` or `{ r, h, jump, drop, swim }`.

**Telling the map**
- **Doors** of a level are known. For your own: tag an entity `door` and give it `open(by)`, and `locked` if it can be. Ways lead through it, and walkers open it. Or `g.nav.door(gate, { open: () => gate.lift(), locked: () => !g.state.key })`.
- **Ladders, lifts, portals**: `g.nav.link(foot, top, { use: (who, to) => climb(who, to) })`. Without `use` they hop across.
- **Dear or forbidden ground**: `g.nav.zone([4, 0, 9], 3, { cost: 5 })` or `{ block: true }`; returns `{ remove() }`.
- Changes made straight in the physics world: `g.nav.dirty(place, r)`.

**Look at it**: `g.nav.show()` draws the ground, the ways, what everybody sees and thinks. Use it whenever somebody does not go where you expect: `./geco play game 'g.nav.show(); await t.wait(3); await t.shot()'`.

## Computer players
`players: { max: 4, bots: true }` fills empty places; say how they play:
```ts
for (const p of g.players) if (p.bot) g.bot(p, 'fighter', { skill: 0.6 })
```
`fighter` `shooter` (any game with attack or fire) · `collector` (goes for the tag `pickup`) · `runner` (ahead, over gaps and hurdles) · `brawler` (pushes others off a platform and stays on it) · `follower` · `racer` (a vehicle on a track) · `driver` (through the streets of a city). They press the same buttons as people do, so your rules need nothing extra. Your own: `g.bot(p, (p, pilot, dt) => { pilot.legs.goTo(flag); if (p.entity.dist(foe) < 2) p.input.set({ press: ['attack'] }) })`.

**In tests** the pilot's `goTo`, `fight` and `use` do this for the player's own character: they walk, take run-ups, jump gaps, open doors, block, parry, step out of marks on the ground, choose what can be reached, and fail with the reason: *"could not beat orc: the locked door "gold" is in the way"*. `goTo(exit, { fight: true })` beats whoever attacks on the way. In game code: `await g.autopilot().goTo(exit)`, `.attack('enemy')`, `.reach('chest')`.

`await t.explore({ until: 'boss', seconds: 300 })` plays by itself: fights, takes, uses, answers, visits the rooms and finds the exit. It gives `{ end: 'won' | 'lost' | 'stuck' | 'time' | until, seconds, killedBy, stuckAt, foes: { orc: { met, beaten, seconds, dealt, taken } } }`, which is all you need for balancing: run it over several seeds and log one line each. `until` is a scene, an event, a tag to get to, or a test.

## Pitfalls
- Somebody 0.35 m wide needs a gap of about 0.8 m. Steps up to 0.4 m and slopes up to 50° can be walked.
- Only solid things count: a floor with `body: 'none'` cannot be stood on.
- Loose (`dynamic`) things are not on the map; walkers push light ones and find a way round heavy ones.
- A place in the air means the ground below it.
- Jumping is off unless you allow it: `brain: { jump: true }` or `e.legs.can.jump = 3`. Dropping down 3 m is on.

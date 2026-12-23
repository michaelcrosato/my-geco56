# Horror: realistic people, frightening creatures
> `g.character('real_gaunt', { pos: [0, 14], brain: 'melee', hp: 80, team: 'foe', tag: 'enemy' })` stands twitching, comes, strikes and goes again in its own way.

Hands, torch, hiding: docs guns. Outside: `g.world({ biome: 'pinewood', style: 'real', time: 'night' })`.

## Creatures
| | tall | |
|---|---|---|
| `real_gaunt` | 2.4 | starved, eyeless, arms to the knees; slow |
| `real_screamer` | 1.8 | a jaw that opens too far, torn white dress |
| `real_crawler` · `real_hound` | 1.1 | on all fours: pale, long-haired · flayed; vents, packs |
| `real_husk` · `real_frozen` | 1.8 | burnt, glowing cracks · frost; for groups |
| `real_drowned` | 1.6 | swollen, wet; cellars |
| `real_brute` | 2.3 | a mass of flesh; a boss |
| `real_wraith` | 2.2 | a torn robe, a hood, glinting eyes |
| `real_mannequin` | 1.8 | no face, stands still, walks in jerks |
| `real_waif` | 1.3 | small, silent, black eyes |

**Moves**, also for people: `twitch` `listen` `scream` `lunge` `lurch` `stalk` `rush` `doll_idle` `doll_walk` `fours_idle` `fours_walk` `fours_run` `fours_lunge`.
**Still ones**: `real_frozen`, `real_mannequin` without a brain, or `it.rest = 'frozen'`, turn when nobody looks.

## What frightens
- **Calm, sign, threat, calm.** In the look horror brains do it alone (else `brain: { hunts: true }`): a cry far off, a visit, 20 to 40 s of peace, one at a time; sooner after a new goal or a noise over 24 m (a generator, a shot). A chase you stage: `it.rest = 'listen'`, then `await it.play('scream'); g.brain(it, { kind: 'melee', relentless: true })`; bosses, `g.waves`, `g.spawner` do not wait either. `g.on('hunt', (what, it) => …)`: `'sign' | 'visit' | 'leave'`.
- **Hide it.** First a sound, a door left open; then a shape that goes away; whole and lit once, late.
- **One new rule at a time**: shown where it cannot kill, then needed, then two together.
- **Every aim costs** noise, light or a way back through a changed room. Better five rooms crossed thrice than fifteen.
- **The end** uses the rule learnt first: a run or a choice of 60 to 90 s, then silence and one line that says what it cost: `g.win({ mood: 'bleak' | 'calm' | 'proud', text })`.

## What one works with
`at` a cell is enough: it finds the wall, makes room, moves, sounds, stays done.
```ts
g.device('safe', { at: l.at(1, 1), code: '1934', run: (_, safe) => g.pickup({ shape: 'key', pos: safe.shelf, get: () => { s.key = true; goal() } }) })
g.device('generator', { at: l.at(9, 8), needs: () => !s.fuse && 'A *fuse* is missing.', run: () => { l.power = 0.7; goal(); g.checkpoint('Lights') } })
g.paper({ on: l.thing('desk', { room: 'A' }), title: 'Ward 6', text: 'The year on *pump two*.' })   // or at; wall: true: a notice
g.paper({ at: l.at(3, 2), model: 'real_bottle_wine_1', title: 'Two glasses', text: 'He drank alone, they said.', then: () => s.clues++ })
g.pickup({ shape: 'battery', pos: l.at(3, 3) })   // 'medkit' 'ammo': they do their work themselves
```
`safe` `keypad` (`code`: digits, a safe also a word) `lever` `valve` `fusebox` `generator`; `hold` seconds, `again`, `when`, `label`. Yours: `g.use(x, { label, hold, needs, run })`, `await g.code({ title, answer: 'RAVEN' })`. A model lying there: `g.prop('real_suitcase_1', { pos: [x, desk.top, z] })`.
**Detective**: clues, `g.ask` with what was found as answers, a name as the last code.

## Fair by itself
Also your own creatures, if they strike with `hero.hurt(20, { from: it })`:
- In first person one strikes at a time, from behind only 0.7 s after a growl and a mark; none takes over a third of the health (`hero.die({ amount: 0, from: it })` kills); then a second of safety. `fair: false` in `game()` ends it.
- The world waits for questions, codes and papers (`{ live: true }`: not); death closes them.
- **Checkpoints** come at each new `g.hud.goal` and room while nothing hunts. "Try again" goes on in the same world, after three deaths softer. `checkpoints: false`. Your own `g.checkpoint('Ward 6')` also gives *Continue* on the title. Devices, doors, papers, `g.state` are kept; set the rest right in `g.on('resume', …)`.

## People
`g.character('real_nurse_f', { pos: [2, 3], voice: 'nova', name: 'Ada' })`.
`real_doctor_f` `real_doctor_m` `real_nurse_f` `real_scientist_f` `real_patient_m` · `real_engineer_m` `real_guard_m` `real_soldier_m` `real_detective_m` · `real_casual_f` `real_casual_m` `real_elegant_f` `real_elegant_m` `real_old_m` · `real_survivor_f` `real_survivor_m`

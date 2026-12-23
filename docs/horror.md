# Horror: realistic people, frightening creatures
> `g.character('real_gaunt', { pos: [0, 14], brain: 'melee', hp: 80, team: 'foe', tag: 'enemy' })` twitches, comes, strikes, goes again.

Hands, torch, hiding: docs guns. Outside: `g.world({ biome: 'pinewood', style: 'real', time: 'night' })`.

## Creatures
| | tall | |
|---|---|---|
| `real_gaunt` | 2.4 | starved, eyeless, arms to the knees; slow |
| `real_screamer` | 1.8 | a jaw that opens too far, torn white dress |
| `real_crawler` · `real_hound` | 1.1 | on all fours: pale, long-haired · flayed; packs |
| `real_husk` · `real_frozen` | 1.8 | burnt, glowing · frost; groups |
| `real_drowned` | 1.6 | swollen, wet; cellars |
| `real_brute` | 2.3 | a mass of flesh; a boss |
| `real_wraith` | 2.2 | a torn robe, a hood, glinting eyes |
| `real_mannequin` | 1.8 | no face, stands still, walks in jerks |
| `real_waif` | 1.3 | small, silent, black eyes |

**Moves**, also for people: `twitch` `listen` `scream` `lunge` `lurch` `stalk` `rush` `doll_walk` `fours_run` `fours_lunge`.
**Still ones**: `real_frozen`, `real_mannequin` without a brain, `it.rest = 'frozen'`, turn when nobody looks.

## What frightens
- **Calm, sign, threat, calm.** In the look horror brains do it alone (else `brain: { hunts: true }`): a cry far off, a visit, 20 to 40 s of peace, one at a time; sooner after a new goal, a shot, a generator (noise over 24 m). A chase you stage: `it.rest = 'listen'`, then `await it.play('scream'); g.brain(it, { kind: 'melee', relentless: true })`; bosses, `g.waves`, `g.spawner` do not wait either. `g.on('hunt', (what, it) => …)`: `'sign' | 'visit' | 'leave'`.
- **Hide it**: first a sound, a door left open; then a shape that goes; whole and lit once, late.
- **One new rule at a time**: shown where it cannot kill, then needed.
- **Every aim costs** noise, light or a way back through a changed room. Five rooms crossed thrice beat fifteen.
- **The end** uses the rule learnt first: a run or a choice of 60 to 90 s, silence, one line on what it cost: `g.win({ mood: 'bleak' | 'calm' | 'proud', text })`.

## What one works with
`at` a cell is enough: it finds the wall, makes room, moves, sounds, stays done.
```ts
g.device('safe', { at: l.at(1, 1), code: '1934', run: (_, safe) => g.pickup({ shape: 'key', pos: safe.shelf, get: () => { s.key = true; goal() } }) })
g.device('generator', { at: l.at(9, 8), needs: () => !s.fuse && 'A *fuse* is missing.', run: () => { l.power = 0.7; goal(); g.checkpoint('Lights') } })
g.paper({ on: l.thing('desk', { room: 'A' }), title: 'Ward 6', text: 'The year on *pump two*.' })   // or at; wall: true: a notice
g.paper({ at: l.at(3, 2), model: 'real_bottle_wine_1', title: 'Two glasses', text: 'He drank alone, they said.', then: () => s.clues++ })
g.pickup({ shape: 'battery', pos: l.at(3, 3) })   // 'medkit' 'ammo': they do their work themselves
```
`safe` `keypad` (`code`: digits, a safe also a word) `lever` `valve` `fusebox` `generator`; `hold` seconds, `again`, `when`, `label`. Yours: `g.use(x, { label, hold, needs, run })`, `await g.code({ title, answer: 'RAVEN' })`. A model: `g.prop('real_suitcase_1', { pos: [x, desk.top, z] })`.
**Detective**: clues, `g.ask` with what was found as answers, a name as the last code.

## Fair by itself
Also your own creatures, if they strike with `hero.hurt(20, { from: it })`:
- In first person one strikes at a time, from behind 0.7 s after a growl and a mark; none takes over a third of the health (`hero.die({ amount: 0, from: it })` kills); then a second of safety. `game({ fair: false })` ends it.
- The world waits for questions, codes and papers (`{ live: true }`: not); death closes them.
- **Checkpoints** come at each new `g.hud.goal` and room while nothing hunts. "Try again" goes on in the same world, after three deaths softer. `checkpoints: false`. Your own `g.checkpoint('Ward 6')` also gives *Continue* on the title. Devices, doors, papers, `g.state` are kept; set the rest right in `g.on('resume', …)`.

## People
`g.character('real_nurse_f', { pos: [2, 3], voice: 'nova', name: 'Ada' })`. After `real_`: doctor_f doctor_m nurse_f scientist_f patient_m · engineer_m guard_m soldier_m detective_m · casual_f casual_m elegant_f elegant_m old_m · survivor_f survivor_m.

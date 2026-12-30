# Horror: realistic people, frightening creatures
> `g.character('real_gaunt', { pos: [0, 14], brain: 'melee', hp: 80, team: 'foe', tag: 'enemy' })` breathes, comes, strikes and falls in its own way.

Hands, torch, hiding: docs guns. Mirrors: docs views. Metros, sewers, crypts, one place at two times: docs under. Flares, bandages: docs supplies.

## Creatures
| | tall | |
|---|---|---|
| `real_gaunt` · `real_screamer` | 2.4 · 1.8 | starved, slow · a jaw too wide |
| `real_crawler` · `real_hound` | 1.1 | on all fours: long-haired · flayed; packs |
| `real_husk` · `real_frozen` | 1.8 | burnt · iced over; for groups |
| `real_brute` · `real_wraith` | 2.3 | a boss · a torn robe |
| `real_mannequin` | 1.8 | no face, walks in jerks |
| `real_waif` · `real_drowned` | 1.3 · 1.6 | small, black eyes · swollen |
| `real_stilt` · `real_pall` · `real_yoke` | 1.6 to 2.2 | a face between four poles · a coat of skin · two bodies, two legs |

**Moves**, also for people: `twitch` `listen` `scream` `lunge` `lurch` `stalk` `rush` `smash`.
**Still ones**: `real_frozen`, `real_mannequin` without a brain turn when nobody looks, with `.statue()` they come; ten poses: `it.rest = 'freeze_1'` … `10`. **Ceilings**: `it.cling()`. Light: docs stealth.

## What frightens
- **Calm, sign, threat, calm.** In the look horror brains do it alone (else `brain: { hunts: true }`): a cry far off, a visit, 20 to 40 s of peace, one at a time; sooner after a new goal, a shot, a generator (noise over 24). A chase you stage: `it.rest = 'listen'`, then `await it.play('scream'); g.brain(it, { kind: 'melee', relentless: true })`; bosses and `g.waves` do not wait. `g.on('hunt', (what, it) => …)`: `'sign' | 'visit' | 'leave'`.
- **Hide it**: a sound, an open door; a shape that goes; lit once, late.
- **One new rule at a time**, shown where it cannot kill.
- **Every aim costs** noise, light or a way back through a changed room. Five rooms crossed thrice beat 15.
- **The end** uses the rule learnt first: a run or a choice of 60 to 90 s, one line on what it cost: `g.win({ mood: 'bleak' | 'calm' | 'proud', text })`.

## What one works with
`at` a cell will do: it finds the wall, moves, sounds, stays done.
```ts
g.device('safe', { at: l.at(1, 1), code: '1934', run: (_, safe) => g.pickup({ shape: 'key', pos: safe.shelf, get: () => { s.key = true; goal() } }) })
g.device('generator', { at: l.at(9, 8), needs: () => !s.fuse && 'A *fuse* is missing.', run: () => { l.power = 0.7; g.checkpoint('Lights') } })
g.paper({ on: l.thing('desk', { room: 'A' }), title: 'Ward 6', text: 'The year on *pump two*.' })   // or at; wall: true: a notice
g.paper({ at: l.at(3, 2), model: 'real_bottle_wine_1', title: 'Two glasses', text: 'He drank alone.', then: () => s.clues++ })
g.pickup({ shape: 'battery', pos: l.at(3, 3) })   // 'medkit' 'ammo'
g.supply('flare', { count: 3 }).drop(l.at(7, 4)) // docs supplies
```
`safe` `keypad` (`code`: digits or a word) `lever` `valve` `fusebox` `generator`; `hold` seconds, `again`, `when`, `label`. Yours: `g.use(x | [4, 1.2, 2], { label, hold, needs, run })`, `await g.code({ title, answer: 'RAVEN' })`.
**Detective**: clues, `g.ask` with what was found, a name as the last code.

## Fair by itself
Also your own creatures, if they strike with `hero.hurt(20, { from: it })`:
- In first person one strikes at a time, from behind 0.7 s after a growl and a mark; none takes over a third of the health, on easy a quarter (`hero.die({ amount: 0, from: it })` kills); then a second of safety, two if it came unseen. `game({ fair: false })`: not.
- The world waits for questions, codes, papers (`{ live: true }`: not); death closes them.
- **Checkpoints** come at each new `g.hud.goal` and room while nothing hunts. "Try again" goes on in the same world, after three deaths softer. `checkpoints: false`. `g.checkpoint('Ward 6')` gives *Continue* on the title. Devices, doors, papers, supplies, `g.state` are kept; set the rest right in `g.on('resume', …)`.

## People
`g.character('real_nurse_f', { pos: [2, 3], voice: 'nova', name: 'Ada' })`. After `real_`: doctor_f doctor_m nurse_f scientist_f patient_m · engineer_m guard_m soldier_m detective_m · casual_f casual_m elegant_f elegant_m old_m · survivor_f survivor_m.

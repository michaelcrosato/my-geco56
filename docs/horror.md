# Horror: realistic people, frightening creatures
> `g.character('real_gaunt', { pos: [0, 14], brain: 'melee', hp: 80, team: 'foe', tag: 'enemy' })` breathes, turns its head, comes, strikes and falls in its own way.

Hands, torch, papers, hiding: docs guns. Rooms: docs levels. Outside: `g.world({ biome: 'pinewood', style: 'real', time: 'night' })`.

## Creatures
| | tall | |
|---|---|---|
| `real_gaunt` | 2.4 | starved, eyeless, slow |
| `real_screamer` | 1.8 | a jaw that opens too far, torn white dress |
| `real_crawler` · `real_hound` | 1.1 | on all fours: long-haired · flayed; packs |
| `real_husk` · `real_frozen` | 1.8 | burnt, glowing cracks · frost; for groups |
| `real_drowned` | 1.6 | swollen, wet; cellars |
| `real_brute` | 2.3 | a mass of flesh; a boss |
| `real_wraith` | 2.2 | a torn robe, a hood |
| `real_mannequin` | 1.8 | no face, stands still, walks in jerks |
| `real_waif` | 1.3 | small, silent, black eyes |
| `real_stilt` · `real_pall` · `real_yoke` | 1.6 to 2.2 | a face between four poles · a coat of skin · two bodies, two legs |

**Moves**, also for people: `twitch` `listen` `scream` `lunge` `lurch` `stalk` `rush` `smash` `doll_walk` `fours_run`.
**Still ones**: `real_frozen`, `real_mannequin` without a brain turn when nobody looks, with `.statue()` they come; ten poses: `it.rest = 'freeze_1'` … `10`. **Ceilings**: `it.cling()`.

## What frightens
- **Calm, sign, threat, calm.** In the look horror brains do it alone (else `brain: { hunts: true }`): a cry far off, a visit, 20 to 40 s of peace, one at a time. `relentless: true`: a chase you stage; so are bosses, `g.waves`, `g.spawner`. `g.on('hunt', (what, it) => …)`: `'sign' | 'visit' | 'leave'`.
- **Hide it.** First a sound, a door left open; then a shape that goes away; whole and lit once, late.
- **One new rule at a time**: shown where it cannot kill, then needed, then two together.
- **Every aim costs** noise, light or a way back through a changed room. Better five rooms crossed thrice than fifteen.
- **The end** uses the rule learnt first: a run or a choice of 60 to 90 s, then silence and one line that says what it cost: `g.win({ mood: 'bleak' | 'calm' | 'proud', text })`.

## Fair by itself
Also your own creatures, if they strike with `hero.hurt(20, { from: it })`:
- In first person one strikes at a time, from behind only 0.7 s after a growl and a mark; none takes over a third of the health (`hero.die({ amount: 0, from: it })` kills); then a second of safety. `fair: false` in `game()` ends it.
- The world waits for `g.ask`, `g.read`, `g.menu` (`{ live: true }`: not); death closes them.
- **Checkpoints** come at each new `g.hud.goal` and room while nothing hunts. "Try again" goes on in the same world, after three deaths softer. `checkpoints: false`. Your own `g.checkpoint('Ward 6')` also gives *Continue* on the title. `g.on('resume', …)`: set right what your code changed at the death.
- `g.use(pump, { hold: 4 })` keeps how far it was.
```ts
import { game } from 'geco'
game({ title: 'Ward 6', look: 'horror', controls: ['interact', 'light'], play(g) {
  g.plane({ size: [20, 0, 20] }); const s = g.state, hero = g.character('real_nurse_f', { pos: [0, 0], control: true, camera: 'first', hp: 100 })
  const box = g.box({ pos: [0, 4], size: [0.6, 1.2, 0.3] }), goal = () => g.hud.goal(s.power ? 'Get out' : 'Find the *fuse box*')
  g.use(box, { label: 'Switch on', hold: 2, when: () => !s.power, run: () => { s.power = true; goal(); g.checkpoint('Lights') } })
  goal(); g.on('resume', goal)
  hero.on('death', () => g.lose())
} })
```

## People
`g.character('real_nurse_f', { pos: [2, 3], voice: 'nova', name: 'Ada' })`.
`real_doctor_f` `real_doctor_m` `real_nurse_f` `real_scientist_f` `real_patient_m` · `real_engineer_m` `real_guard_m` `real_soldier_m` `real_detective_m` · `real_casual_f` `real_casual_m` `real_elegant_f` `real_elegant_m` `real_old_m` · `real_survivor_f` `real_survivor_m`

## A corridor
```ts
const it = g.character('real_screamer', { pos: [0, 18], hp: 60, team: 'foe', tag: 'enemy', speed: 4.6 }); it.rest = 'listen'
let seen = false
g.update(async () => { if (seen || hero.dist(it) > 9) return; seen = true; it.look(hero); await it.play('scream'); g.brain(it, { kind: 'melee', damage: 30, relentless: true }) })
```

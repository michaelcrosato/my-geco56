# Horror: realistic people, frightening creatures
> `g.character('real_gaunt', { pos: [0, 14], brain: 'melee', hp: 80, team: 'foe', tag: 'enemy' })` stands twitching, hunts and strikes in its own way. `g.character('real_nurse_f')` is a realistic person. 

Hands, torch, fear, papers, hiding places: docs guns. Worn rooms: docs levels. A frightening place in five lines: docs looks.

## Creatures
```ts
const it = g.character('real_gaunt', { pos: [0, 14], hp: 80, team: 'foe', tag: 'enemy', speed: 4.2, walk: 1, brain: { kind: 'melee', damage: 25 } })
await it.play('scream')                       // it has seen you: then let it run
```
| | tall | |
|---|---|---|
| `real_gaunt` | 2.4 | starved, eyeless, arms to the knees; walks slowly, bent |
| `real_screamer` | 1.8 | a jaw that opens too far, torn white dress |
| `real_crawler` · `real_hound` | 1.1 | on all fours: long-haired and pale · flayed, with a snout; vents, packs |
| `real_husk` · `real_frozen` | 1.8 | burnt, glowing cracks of flesh · covered in frost; for groups |
| `real_drowned` | 1.6 | swollen, wet, long hair; water, cellars |
| `real_brute` | 2.3 | far too much flesh in overalls; a boss |
| `real_wraith` | 2.2 | a torn robe, a hood, glinting eyes |
| `real_mannequin` | 1.8 | no face, stands quite still, walks in jerks |
| `real_waif` | 1.3 | small, silent, black eyes |

**Moves**, for all of them and for people too: `twitch` `listen` `scream` `lunge` `lurch` `stalk` `rush` `doll_idle` `doll_walk` `fours_idle` `fours_walk` `fours_run` `fours_lunge`.
They frighten when seen late: a still shape down a corridor, nearer each time the light comes back; `speed` 4 to 5, one at a time.

## Fair by itself
- **Before a blow** its maker growls, louder behind you, and a pale arc points at it while it is out of view. **After it** a red arc shows the side, and nothing else lands for 0.8 s. Your own rules: `trap.emit('windup', { seconds: 0.6, target: hero })`, then `hero.hurt(20, { from: trap })`.
- A shut door holds a hunter up for a second (`brain: { doors: 3 }`); a hit of a quarter of its health breaks off its blow (`poise`).
- A menu option `difficulty` changes damage (0.7 to 1.2 times), hearing and warning: write the numbers for Normal.

## Checkpoints
`g.checkpoint('Ward 6')` keeps place, health (never below two thirds), guns, torch, papers, `g.state`, what was taken or killed, unlocked doors. It waits while something hunts near by. "Try again" goes on from there in the same world, the title offers *Continue* on another day too.
```ts
import { game } from 'geco'
game({ title: 'Ward 6', look: 'horror', controls: ['interact', 'light'], play(g) {
  g.plane({ size: [20, 0, 20] }); const s = g.state, hero = g.character('real_nurse_f', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); hero.torch()
  const box = g.box({ pos: [0, 4], size: [0.6, 1.2, 0.3] }), goal = () => g.hud.goal(s.power ? 'Get out' : 'Find the *fuse box*')
  g.use(box, { label: 'Switch on', when: () => !s.power, run: () => { s.power = true; goal(); g.checkpoint('Lights') } })
  goal(); g.on('resume', goal)                     // after Try again and Continue
  if (!g.continued) g.speak(hero, 'Hello?')        // the beginning only
  hero.on('death', () => g.lose({ tip: 'Walk, do not run.' }))
} })
```
`g.win()` clears it.

## People
Same calls, same moves; mouths open when they speak; 0.5 to 0.8 MB each. Set beside `real_` models, not painted heroes.
`real_doctor_f` `real_doctor_m` `real_nurse_f` `real_scientist_f` `real_patient_m` · `real_engineer_m` `real_guard_m` `real_soldier_m` `real_detective_m` · `real_casual_f` `real_casual_m` `real_elegant_f` `real_elegant_m` `real_old_m` · `real_survivor_f` `real_survivor_m`

```ts
const nurse = g.character('real_nurse_f', { pos: [2, 3], voice: 'nova', name: 'Ada' })
```

## A corridor
```ts
const it = g.character('real_screamer', { pos: [0, 18], hp: 60, team: 'foe', tag: 'enemy', speed: 4.6, walk: 0.9 })
it.rest = 'listen'
g.light({ pos: [0, 2.6, 18], color: '#ff2412', power: 1.4, range: 8, flicker: 0.5 })   // behind it: first only a shape
let seen = false
g.update(async () => { if (seen || hero.dist(it) > 9) return; seen = true; it.look(hero); await it.play('scream'); g.brain(it, { kind: 'melee', damage: 30 }) })
```

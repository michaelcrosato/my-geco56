# Horror: realistic people, frightening creatures
> `g.character('real_gaunt', { pos: [0, 14], brain: 'melee', hp: 80, team: 'foe', tag: 'enemy' })` stands twitching, comes, strikes and goes again in its own way.

Hands, torch, papers, hiding: docs guns. A place: docs looks.

## Creatures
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

**Moves**, also for people: `twitch` `listen` `scream` `lunge` `lurch` `stalk` `rush` `doll_idle` `doll_walk` `fours_idle` `fours_walk` `fours_run` `fours_lunge`.
They frighten when seen late, one at a time.
**Still ones**: `real_frozen`, `real_mannequin` without a brain, or `it.rest = 'frozen'`: each in another pose, turned to the player when he looks back.

## They come and go
In the look horror every brain follows a rhythm (elsewhere `brain: { hunts: true }`): **a sign** (its cry, far off), **a visit** (it walks and searches near you, runs only after whom it saw or heard), then **20 to 40 s of peace**. One at a time. Never in the first minute, nor for 20 s after a checkpoint or a paper; a new room delays the next. It goes after a blow, and when you hide or break its line of sight for 5 s. Easy stretches all of it, Hard shrinks it. So put it anywhere and let it be: no timers of your own.
`relentless: true`: without mercy, for a chase you stage. Bosses, `g.waves` and `g.spawner` never wait. `g.on('hunt', (what, it) => …)`: `'sign'`, `'visit'`, `'leave'`: lamps, music.
## Fair by itself
- **Before a blow** its maker growls, louder behind you, and a pale arc points at it while it is out of view. **After it** a red arc shows the side, and nothing else lands for 0.8 s. Your own rules: `trap.emit('windup', { seconds: 0.6, target: hero })`, then `hero.hurt(20, { from: trap })`.
- A shut door holds a hunter up for a second (`brain: { doors: 3 }`); a hit of a quarter of its health breaks off its blow (`poise`).
- **Captions** ([growling]) stand at the side a `g.sfx(name, { at })` comes from, one at a time: on in the look horror, else a setting.
- The screen is calm (docs ui). A blow only stops the ring of a `hold` for a moment.
- A menu option `difficulty` changes damage (0.7 to 1.2 times), hearing and warning: write the numbers for Normal.

## Checkpoints
`g.checkpoint('Ward 6')` keeps place, health (never below two thirds), guns, torch, papers, `g.state`, what was taken or killed, unlocked doors. It waits while something hunts near by. Then "Try again" goes on from there, and *Continue* on the title.
```ts
import { game } from 'geco'
game({ title: 'Ward 6', look: 'horror', controls: ['interact', 'light'], play(g) {
  g.plane({ size: [20, 0, 20] }); const s = g.state, hero = g.character('real_nurse_f', { pos: [0, 0], control: true, camera: 'first', hp: 100 })
  const box = g.box({ pos: [0, 4], size: [0.6, 1.2, 0.3] }), goal = () => g.hud.goal(s.power ? 'Get out' : 'Find the *fuse box*')
  g.use(box, { label: 'Switch on', when: () => !s.power, run: () => { s.power = true; goal(); g.checkpoint('Lights') } })
  goal(); g.on('resume', goal)                     // after Try again and Continue
  if (!g.continued) g.speak(hero, 'Hello?')     
  hero.on('death', () => g.lose())
} })
```
`g.win()` clears it. `g.win({ mood: 'bleak' | 'calm' | 'proud' })`: dark looks end bleak.

## People
`g.character('real_nurse_f', { pos: [2, 3], voice: 'nova', name: 'Ada' })`.
`real_doctor_f` `real_doctor_m` `real_nurse_f` `real_scientist_f` `real_patient_m` · `real_engineer_m` `real_guard_m` `real_soldier_m` `real_detective_m` · `real_casual_f` `real_casual_m` `real_elegant_f` `real_elegant_m` `real_old_m` · `real_survivor_f` `real_survivor_m`

## A corridor
```ts
const it = g.character('real_screamer', { pos: [0, 18], hp: 60, team: 'foe', tag: 'enemy', speed: 4.6 }); it.rest = 'listen'
g.light({ pos: [0, 2.6, 18], color: '#ff2412', power: 1.4, range: 8, flicker: 0.5 })   // first only a shape
let seen = false
g.update(async () => { if (seen || hero.dist(it) > 9) return; seen = true; it.look(hero); await it.play('scream'); g.brain(it, { kind: 'melee', damage: 30, relentless: true }) })
```

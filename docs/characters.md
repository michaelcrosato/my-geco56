# Characters
> `g.character(name, { control: true })` is a finished player: runs, jumps, climbs stairs, animates, and the camera follows. Anything can be one: `g.model(…).put({ control: true })`; that, and wall jumps, ledges, ladders, rails: docs heroes.

```ts
const hero = g.character('ranger_f', { pos: [0, 0], control: true, hp: 100, hold: 'sword_1', fight: true })
const guard = g.character('guard_m_1', { pos: [6, 4], team: 'foe', tag: 'enemy', hp: 40, brain: 'melee' })   // brains: docs ai
```
Find people: `./geco find --kind character villager`; look at them: `./geco look ranger_f guard_m_1 --moves attack,roll`.

**Controls work by naming actions** in `game({ controls: ['jump', 'sprint', 'roll', 'dash', 'crouch', 'attack', 'heavy', 'block', 'lock'] })`. Those you list work by themselves, others do not exist; `['hero']` is all of getting about, with the buttons one expects (docs controls). `hero.steers = false` to take over.

**Numbers**: `speed 5.5, walk, sprint, jump 1.5 (metres high), jumps 2 (double jump), air 0.55 (steering in the air), turn, tall` (people and toys are 1.6 to 1.9 m). `skills: ['wall', 'ledge', 'glide']` adds moves of platform games. Whoever is steered in third person gathers speed, turns in arcs and skids when the stick is thrown back; `handling: 'crisp'` has them there at once, as everybody else is.

**Camera**: `camera: 'third' | 'first' | 'top' | 'iso' | 'side' | false` or options (docs: camera). `strafe: true` keeps facing where the camera looks.

**Moves** by shared name, the same for every person: `hero.play('wave')`. Await it, or: `hero.play('cast', { upper: true, speed: 1.3, at: [[0.4, () => g.shoot({ from: hero })]] })`. `upper` keeps the legs walking, `loop` repeats, `hold` stays in the last pose, `stop()` ends it. Names: idle walk run attack attack2 attack3 heavy spin punch kick block throw aim shoot bow_shoot cast summon hit die talk wave yes no cheer clap dance sit sit_idle sleep drink eat point salute bow laugh cry think guard interact pickup chop mine dig hammer plant harvest work roar … `./geco find --kind clip zombie` lists all of them.

**By themselves**, near the camera, they run a hand along walls, catch themselves on them, put their arms out on a beam, look about, stretch when left alone. No rule knows of it. `habits: false`, or docs heroes.

**Doing things**: `move(dir, run)` each step for your own steering · `jumpUp(height)` · `dash({ speed, seconds, move: 'roll', safe: 0.3 })` · `hold('left', 'shield_round')`, or a `g.model` of yours · `look(entity)` turns the head · `rest = 'sit_idle'` changes standing · `wear('cape', false)` hides a part · `part('head')` world position · `aim`, `eyes`, `center` · `strike()`, `arm()`, `stun()` (docs: combat, guns) · `await g.say(guard, 'Halt!')`.

**Events**: `hero.on('land' | 'jump' | 'step' | 'hurt' | 'death' | 'strike' | 'fell', fn)`. `fell`: dropped out of the world and was put back to where they last stood; others who do that die.

**Realistic people and horror creatures** (`real_nurse_f`, `real_gaunt`, 28 more): docs horror. They jolt, bleed, cry out and fall by themselves. **Other bodies**: animals, monsters: `g.creature` (docs: creatures). Any `.glb` with a skeleton in your game's `assets/` works by its file name, its clips by the shared names.

## Pitfalls
- Set `team` on both sides, or enemies hurt each other.
- `hero.vel` and `hero.pos` may be written any time; `hero.push(vec(0, 8, 0))` throws it.
- A round shadow shows where a hero in the air will land; `shadow: 'drop'` gives props one. Behind walls heroes show as a silhouette (iso, top, side).
- A dead character stays for 4 s (`corpse: 0` to vanish, realistic ones 45) but no longer counts in `g.all('enemy')`.

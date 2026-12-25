# Flying: dogfights, space battles, armed vehicles
> `g.vehicle('ship', { control: true, arms: ['pulse', 'missile'], hp: 100, shield: 60 })` with `controls: flightControls('ship')`: mouse, pad or thumb point the nose, and guns, lock-on, brackets, lead mark, radar and gauges are there. Races through rings: `./geco docs gates`.

```ts
import { flightControls, game } from 'geco'
game({
  title: 'Picket', look: 'scifi', controls: flightControls('ship', { order: true }),       // 'plane' for propellers and jets
  play(g) {
    g.sky({ space: 'dusk', planets: [{ rings: true, size: 0.7 }] }); g.asteroids({ count: 120 })
    const me = g.vehicle('ship', { control: true, team: 'us', arms: ['pulse', 'cannon', 'missile'], hp: 100, shield: 60 })
    g.vehicle('ship', { pos: [25, 2, -15], team: 'us', name: 'Juno', brain: 'wingman' })
    for (let i = 0; i < 4; i++) g.vehicle('ship', { pos: [i * 25 - 40, 10, 420], rot: Math.PI, team: 'enemy', tag: 'enemy', hp: 40, name: 'Raider', brain: 'fighter' })
    g.on('death', 'enemy', () => { if (!g.count('enemy')) g.win() }); me.on('death', () => g.after(2, () => g.lose()))
  },
})
```
**Teams decide** who shoots at whom and who gets a bracket: give one to everything that flies, freighters too.

## Arms
`v.arm(kind | options)`, or `arms:` with one or a list.

| kind | |
|---|---|
| `pulse` | steady bolts, 480 m |
| `cannon` | fast tracers, overheats after three seconds |
| `beam` | hits at once at 900 m; hold to charge |
| `rocket` | flies straight, explodes; 16, refilled |
| `missile` | keep the nose near the target for a second, then it follows; 4, refilled |
| `bomb` | falls with your speed |

Change any number: `{ kind: 'cannon', damage: 8, ammo: 300, refill: 0, barrels: [[2, 0, 1], [-2, 0, 1]] }`. The first gun is in hand, `next` changes it, the `missile` action has its own button. By code: `v.fire()`, `v.fire('missile', target)`, `v.arms[2].give(2)`, `v.target`, `v.lock`, `v.leadOf(e)`. On touch screens guns fire by themselves while on target (`autofire`).

## Flying
- **Drift** (hold): the craft keeps its course while the nose turns freely; letting go gives a kick. **Roll**: half a second in which shots miss and missiles lose you. By code `v.drive({ drift: true })`, `v.dodge(1)`.
- A ship keeps 60 % speed with hands off; `cruise` changes that. `steerBy: 'stick'` steers with the stick alone.
- `shield` takes hits first and fills up after four quiet seconds.
- Shot down, ships burst, planes trail smoke into the sea, big hulls burn for three seconds. `v.on('wreck')` comes last.
- `hud: false` removes the glass, for one of your own.

## Pilots: `brain`
`fighter` weaves in, fires bursts, breaks off · `bomber` goes for the biggest thing · `sniper` draws a red line on you, then fires along it: change course · `drone` bursts on contact · `wingman` flies beside the player and covers them · `escort` guards `leader` · `cruiser` holds its course (`patrol: [places]`), its turrets do the talking.

They keep apart, fly round rocks, hills and hulls, and only a few go for a player at once; the first burst goes wide. `{ kind: 'fighter', skill: 0.8, damage: 7, foe: 'convoy', leash: 300 }`; `skill` follows the difficulty option. How fast they are is the vehicle's `speed`.

`wing.brain.order('attack', target)`, `'cover'`, `'form'` (hold fire), `'free'`. With `{ order: true }` a button switches the whole wing between attack and cover.

## Big ships
```ts
const boss = g.vehicle(hullModel, { kind: 'ship', name: 'Gallows', pos: [0, 30, 800], rot: Math.PI, team: 'enemy', hp: 1500, speed: 9, brain: 'cruiser', jets: [[8, 0, -96], [-8, 0, -96]] })
for (const z of [-40, 0, 40]) g.mount(boss, { at: [0, 13, z], hp: 60 })                    // turrets, shot off one by one
g.mount(boss, { kind: 'weak', name: 'Reactor', at: [19, 0, -52], r: 4.6, hp: 220, pays: 0.5 })   // takes half the hull's health with it
g.hud.boss(boss); boss.on('lost', () => g.speak('Juno', 'That one is gone!'))
```
Hulls over 28 m are solid where you see them: fly along and between their parts. Build them with `m.loft` and the surfaces `hull` and `windows` (docs: models). `at` and `jets` are in the model's own metres, front along +Z.

## Events
`fire` {arms, dir} · `target` · `locked` · `lockedon` (somebody has you) · `missile` {from} · `roll` · `drift` · `driftend` · `shield` {amount, left} · `overheat` · `dry` · `draw` · `lost` (hull) · `wreck`.

## Testing
`t.fight('enemy')` and `t.goTo([x, y, z])` fly and fight through the player's own buttons, so a test can win a mission. `g.bot(player, 'fighter')` fills a seat in split screen or online.

## Good to know
- Distances: fights happen within 100 to 300 m. Start enemies at 400 to 600, and near a landmark, so there is something to fly around.
- Planes: `flightControls('plane')` and `g.world({ biome: 'island' })`. Armed planes fly where you look; unarmed ones by stick (docs: vehicles).
- Helicopters: `vehicleControls('heli', { fire: true, next: true, target: true })`. Their guns tilt, so they reach trucks and boats below. `arms` work on cars and boats too.
- `g.speak` with `as: 'radio'` for voices in the ear, `g.music.mood` for the fight.

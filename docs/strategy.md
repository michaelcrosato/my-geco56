# Strategy: building and towers
> Towers, building of every kind, choosing, and the parts. A whole tower defence: page **defense**.

## Ready towers
`g.builder()` alone offers the first six. Harm a second, reach, what else it does; from the third stage on it takes one of two paths, for good:

| Tower, prices I to IV | I/II | III/IV on one path | III/IV on the other |
|---|---|---|---|
| `archer` 50 60 110 170 | 14/26, 4.6/5.1 m | `hunters` 41/76, 6.8/7.5 m, prey hurt 25/35% more, fliers × 1.5 | `rain` 4/6 × 21/34, 5.3/5.7 m |
| `cannon` 80 95 175 270 | 16/33, 4.1/4.5 m, blast 1.4/1.6 m | `shaker` 25/53, 3.5/3.9 m, stuns 0.8/1 s | `cluster` 53/105, 5/5.5 m, blast 1.5/1.6 m, breaks into 4/6 |
| `mage` 90 110 200 305 | 18/36, 4.4/4.8 m | `rift` 32/73, 5/5.5 m, throws back 3.2/4.5 m | `echo` 44/78, 5.1/5.5 m, leaps to 3/5 more |
| `frost` 70 85 155 240 | 5/12, 3.9/4.3 m, slows 1.8/2.2 s | `glacier` 8.4/20, 3.9/4.5 m, freezes 1.5/1.9 s | `floe` 19/44, 5/5.5 m, blast 1.1/1.3 m, ice for 4/6 s |
| `ballista` 110 130 240 375 | 23/48, 6.6/7.2 m | `harpoon` 63/126, 7.7/8.5 m, drags down for 5/8 s, fliers × 2 | `lance` 75/145, 8.2/9 m |
| `tesla` 120 145 265 410 | 15/31, 3.7/4 m, leaps to 2/3 more | `thunder` 69/146, 5.2/5.8 m, stuns 0.9/1.2 s | `coil` 42/78, 4.6/5 m, leaps to 7/11 more |
| `mortar` 130 155 285 440 | 14/29, 7.4/8 m, blast 1.9/2.1 m | `tar` 21/40, 8.3/9.2 m, blast 1.7/1.9 m, tar for 5/7 s | `salvo` 3/4 × 20/36, 8.8/9.6 m, blast 1.8/1.9 m |
| `fire` 85 100 185 290 | 9.6/19, 2.9/3.2 m, burns 4/6 a second | `bearers` 25/44, 3.4/3.8 m, within 3.8/4.6 m burns 9/16 a second | `furnace` 19/34, 3.6/4 m, up to × 2.5/3 |
| `mint` 75 90 165 255 | 50/90 coins a minute | `toll` 130/180 coins a minute, 2/4 from each foe | `yard` within 3.8/4.6 m raised 25/40% cheaper, 110/160 coins a minute |
| `banner` 65 80 145 220 | within 2.9/3.2 m 20/32% faster | `drums` within 4.1/4.9 m 65/100% faster | `lookout` within 3.8/4.5 m 20/30% farther, 20/35% harder |

`cannon`, `mortar` and `fire` cannot hit fliers. Armour stops arrows and shells, bolts less, magic, frost, fire and lightning not at all. Together they hurt 25 to 50% more: chilled + blast, bolt or lightning, burning + blast or magic, tar + fire.

Change any number, later stages follow: `sniper: { like: 'ballista', label: 'Sniper', cost: 120, turret: { range: 9, damage: 80 } }`. Paths of your own, or none (`paths: false`, for a kind or the whole builder):
```ts
g.builder({ kinds: { archer: {}, tent: { label: 'Tent', model: tent, cost: 60, turret: { range: 5, damage: 12, rate: 1.2 }, paths: {
  far: { label: 'Lookout', text: 'Sees far.', cost: 90, turret: { range: 8 } },
  ice: { like: 'glacier', label: 'Cold tent' },
} } } })
```
- **What a shot does** are numbers of its `turret`: `shots` `salvo` `splash` `bursts` `jumps` `round` `leaves: ['burn', { seconds: 3 }]` `spills: ['ice', 4]` `pushes` `marks` `grows` `grounds` `against: { flying: 1.5 }`. The ring shows them, the computer player reckons with them.
- **Towers that help**: `helps: { r: 3.5, rate: 1.2, range: 1.1, damage: 1.2, leaves: 'burn', price: 0.8 }`; threads of light show whom.
- **Out of action**: `b.hold('ice', { seconds: 12, taps: 3 })`, or `'web' 'vines' 'sleep' 'fire'`: players press it free. `b.held`, `b.free()`, events `'held'`, `'freed'`.

## g.builder
For towns, farms and bases too:
```ts
const town = g.builder({
  on: grid, purse: 'coins',                                    // a tag, a list, or a g.grid; money is g.state.coins
  kinds: {
    home: { label: 'Home', text: 'Brings coins.', model: (stage) => homes[stage - 1], cost: 40, earns: [5, 4], stages: [{ cost: 60, earns: [12, 4] }] },
    mill: { label: 'Mill', model: mill, cost: 70, needs: () => farms() ? undefined : 'Needs a farm first' },
  },
  can: (cell) => !cell.data.water || 'Too wet', onBuild: (b) => { if (b.kind === 'home') g.state.people++ },
})
```
`model`: a library name, a `g.model`, or a function of the stage. Parts named `head` (turns to the foe), `barrel` (slides back), `drop`, `spin`, `float` move by themselves. `town.built` lists what stands: `kind stage path site ready gun data`. `town.build(site, 'home')`, `upgrade(b)`, `sell(b)`, `earn(10, place)`, `enabled = false`. Events: `g.on('build', (b, player) => …)`, `'sell'`.

## Parts
```ts
const way = g.route([[-14, -4], [0, 4], [14, 3]]); way.road({ mat: 'dirt' })                         // without a board
foe.follow(way, { speed: 1.8, side: 0.3, height: 0, done: (e) => e.remove() })                       // foe.along, foe.haste
const t = post.turret({ range: 5, rate: 1.5, damage: 8, pick: 'strong', can: (e) => !e.is('flying'), turns: 'head', shot: { color: 'gold' } }); t.o.range += 1
g.picker({ from: 'villager', pick: (e, player) => select(e), miss: (at) => order(at) })                // choose anything on the board
const id = await g.wheel(villager, [{ id: 'chop', icon: 'axe', label: 'Chop', text: 'Wood for the hut' }, { id: 'dig', icon: 'shovel', label: 'Dig', off: 'No clay here' }, { id: 'away', icon: 'exit', label: 'Send away', hold: true }], { money: () => g.state.gold })
```
Several players, on one screen or online, each have a cursor and a ring; `pick` tells who. `controls` needs `pointer`, `confirm` and `cancel`: they show no touch buttons, a tap does it; stick and arrows step from place to place, keys 1 to 9 choose.

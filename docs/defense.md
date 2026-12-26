# Tower defence
> `g.board()` makes the living land (docs boards), `g.builder()` lets the players build on it (docs strategy: all towers with their numbers), `g.siege()` sends the waves. Three calls are a whole game, on every device.

```ts
import { game } from 'geco'
game({
  title: 'Thistledown', look: 'diorama', controls: { pointer: true, confirm: true, cancel: true },
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] } },
  play(g) {
    g.state.gold = 160
    g.board({ paths: [[[-13, -4], [-4, -4], [-2, 2], [4, 4], [6, -3], [13, -2]]], plots: 9 })
    g.builder()                                                // six towers; or { kinds: { archer: {}, mortar: { cost: 120 } } }
    const s = g.siege({ waves: ['7 grunt', '6 grunt, 5 runner', { foes: '7 bat', text: 'Cannons cannot reach them.' }, '5 shell, 3 healer', { foes: '8 grunt, 1 warlord', title: 'King Grumble' }] })
    s.ride(); s.train(); s.storm({ waves: 3 })                 // set pieces, below
  },
})
```
Foes march in ranks as wide as the road; quicker ones pass beside; a heap of them shares one bar with its number. Keys stand on the buttons: N next wave, F speed, B power, 1 to 9 choose.

## What happens by itself
| | Off, or another way |
|---|---|
| Card: who comes, who is left, a red ! on whom nothing that stands can hit, buttons | `card: false` |
| Rings, signs, bars on the foes | `marks: false` |
| After a wave that broke through: who, why, what would help | `why: false` |
| Castle and gate; the castle smokes, burns, falls | `keep` `gate`: `false`, or a model of yours |
| Bosses call others, run, burn towers as their health goes | foe `phases: []` |
| Towers take one of two paths | builder `paths: false` |
| The view leans in for a boss and the last foe, until the player moves it | `lean: false` |
| The hours run from morning to sunset | `day: false` |
| 8 coins back for each life a wave cost (easy 12, hard 0) | `relief: 0` |
| Rows of 3, 5, 8, 12 beaten foes have names and pay as many coins | `streaks: false`, or your names |

## g.siege
**Ready foes**: `grunt` · `runner` fast · `swarm` many · `brute` tough · `shell` armoured · `bat` flies · `healer` · `ghost` cannot be slowed · `slime` bursts into three · bosses `warlord` `drake`. Yours are like one of them, or any creature or library character:
```ts
g.siege({ foes: { wasp: { like: 'bat', hp: 60 }, crab: { model: { kind: 'crab' }, hp: 900, speed: 0.8, armour: 0.5, pay: 90, harm: 5, boss: true, phases: [
  { at: 0.6, title: 'To me!', calls: '4 wasp' }, { at: 0.4, armour: 0.9, seconds: 6 }, { at: 0.2, speed: 1.8, holds: [2, 'web'] },
] } }, waves: ['8 grunt', { foes: '6 wasp, 1 crab', hp: 1.3 }], keep: well, gate: arch, power: { label: 'Ring the bell', icon: 'bell', every: 45, run: (s) => { for (const f of s.foes) f.afflict('freeze') } } })
```
- `waves: 12` invents them: somebody new every wave or two, a boss at the end, later levels of the menu harder.
- More powers, or one aimed at the road: `g.abilities`, page `abilities`.
- `level` follows `g.option('difficulty')`. Two roads: two `paths` on the board; `road: 1` in a wave takes the second only.
- `onWave onClear onLeak onWin onLose`; `onWin` replaces the panel. Events `'wave' 'wave_clear' 'boss' 'phase' 'leak' 'why'`. Read `s.n s.foes s.left g.state.lives`.
- `s.summary()` tells all: `won stars list` (wave by wave) `towers foes text` (what to do better) `stats rows`. `await g.report({ title: 'The night', rows: s.summary().rows })`.

## Set pieces
One call each. They come at good moments; storm and giant take `waves: 4` or `[3, 6]`, `[]` for never by themselves; `.now()` starts one, `.stop()` ends them.
- `s.storm()` **moves the road**, foes and all: towers that stood well may stand badly now. `look: 'rain' | 'sand' | 'snow' | 'quake' | 'magic'`, `to: [[x, z], …]`. It needs free ground beside a bend; free plots change places with the road.
- `s.giant()` **reaches in** and grips the best tower until it is tapped away; `side: 'friend'` smashes the thickest crowd: `run: () => help.now()`. `look: 'hand' | 'claw' | 'tentacle' | 'foot'`, `color`, `cloth`, or a `model`.
- `s.train()` **runs over** every foe on its line, `every: 32` seconds (0: only with `.now()`). `look: 'train' | 'carts' | 'boulder' | 'herd'`, `line`, `cars`, `model`.
- `s.ride()`, after `g.builder`, adds **Ride** to the ring of a tower: a player aims it from right behind for 14 s.

## Balance
`./geco play my-game --auto --each levels --fit` finds the health of every wave: a careful and a casual builder play each level until it presses them as one at its place should; copy the lists it prints. You write who comes: something new in every wave. Without `--fit` three builders play what is there on every difficulty: `Fits`, `Too easy` or `Too hard: jump from level 1 to 2`.
- **Level one** on Normal: the casual builder keeps half the lives or more, the clumsy one a third. **Level two**: the casual one wins just so. **Each later one** costs a little more; **the last** leaves the careful builder about a third.
- Proof: `examples/towers`, four maps fitted this way, three games each. Lives kept on Normal: careful 100 100 100 33 %, casual 73 78 78 2 %, clumsy 87 9 49 0 %; on Easy everybody wins everything. `waves: 10` with `menu.levels`: careful 100 80 100 60 %, casual 93 63 83 0 %.
- By hand: `hp` 1.2 to 2 late in level one, up to 4 in the last, beyond that more foes; 40 to 80 gold more per level. A boss costs 10 lives: his `hp` decides the last wave. A train weighs as much as two towers.

## Pitfalls
- `g.siege` ends the round itself: do not call `g.win` as well. `controls` needs `pointer`, `confirm` and `cancel`.
- A `make` of your own keeps ring and bar; give it a colour that differs from the ground.

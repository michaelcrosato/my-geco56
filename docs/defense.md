# Tower defence
> `g.board()` makes the living land (docs boards), `g.builder()` lets the players build on it (docs strategy), `g.siege()` sends the waves. Three calls are a whole game, on every device.

```ts
import { game } from 'geco'
game({
  title: 'Thistledown', look: 'diorama', controls: { pointer: true, confirm: true, cancel: true },
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] } },
  play(g) {
    g.state.gold = 160
    g.board({ paths: [[[-13, -4], [-4, -4], [-2, 2], [4, 4], [6, -3], [13, -2]]], plots: 9 })              // docs boards
    g.builder({ kinds: { archer: {}, cannon: {}, mage: {}, frost: { cost: 60 }, ballista: {}, tesla: {} } })
    const s = g.siege({ lives: 15, waves: ['7 grunt', '6 grunt, 5 runner', { foes: '7 bat', text: 'Cannons cannot reach them.' }, '5 shell, 3 healer', { foes: '8 grunt, 1 warlord', title: 'King Grumble' }] })
    s.ride(); s.train(); s.storm({ waves: 3 })                                                            // set pieces, below
  },
})
```
By itself: a ring of choices round the plot (on phones a tray at the thumb) with names, prices, damage a second and reach, before and after for each stage; selling; pictures of who comes next; calling them early for coins; speed ×2; a boss with a bar; a view that comes as near as the crowd allows, leans in for the boss and the last foe, and leaves the player alone for 7 s after he moved it; a castle, stars, and at the end what to do better. Keys: N next wave, F speed, B power, 1 to 9 choose, also while a ring is open; they stand on the buttons.

## g.siege
**Ready foes**: `grunt` · `runner` fast · `swarm` many · `brute` tough · `shell` armoured · `bat` flies · `healer` · `ghost` cannot be slowed · `slime` bursts into three · bosses `warlord` `drake`. Yours: `wasp: { like: 'bat', hp: 60, color: '#ffb020' }`, or `{ model: 'crab', hp: 80, speed: 1, armour: 0.5, pay: 9 }` with any creature or library character. Signs over their heads come from the numbers; hurt ones show a bar. They walk two by two and pass a slowed one beside him.

- `waves: 12` invents them: somebody new every wave or two, a boss at the end, later levels of the menu harder. With `foes` only those listed come: `{ grunt: {}, wasp: {…}, warlord: {} }`.
- **Fights**: every tower has a shot, an impact and a sound of its own; the music steps back. A hard blow stops a foe for a moment. Together: chilled + blast or bolt `Shatter`, chilled + lightning `Conduct`, burning + blast `Flashfire`, burning + magic `Meltdown` (25 to 40 % more). Rows of 3, 5, 8, 12 foes pay as many coins; `streaks: ['Nice', …]` names them, `false` ends both names. Event `'streak'`, `(n)`.
- `relief: 8` coins for every life a wave cost (easy 12, hard 0), so that one bad wave is not the end. `lean: false` keeps the view still.
- `power: { label: 'Ring the bell', icon: 'bell', every: 45, run: (s) => { for (const f of s.foes) f.afflict('freeze') } }` gives the castle something to do. More of them, or one that is aimed at the road: `g.abilities(g.player, { star: { every: 24, aim: { size: 2 }, run: (at) => … } })`, page `abilities`.
- `level` follows `g.option('difficulty')`: health, speed, lives and pay change with it.
- `onWave onClear onLeak onWin onLose`; `onWin` replaces the panel. Read `siege.n`, `siege.foes`, `g.state.lives`; events `'wave'`, `'wave_clear'`, `'boss'`, `'leak'`.
- Two roads: two `paths` on the board. `road: 1` in a wave takes the second only.

## Set pieces
One call each, on what `g.siege` gives. Without options they come at good moments; for storm and giant `waves: 4` or `[3, 6]` says when, `waves: []` never by itself; `.now()` starts one, `.stop()` ends them.
- `s.storm()` **moves the road** to another place, foes and all: towers that stood well may stand badly now. `look: 'rain' | 'sand' | 'snow' | 'quake' | 'magic'`, `to: [[x, z], …]` a road of your own. It needs free ground beside a bend (`far: 3.4` metres); free plots change places with the road.
- `s.giant()` **reaches in** and grips the best tower until the players tap it away. `side: 'friend'` smashes the thickest crowd: a fine power, `run: () => help.now()`. `look: 'hand' | 'claw' | 'tentacle' | 'foot'`, `color`, `cloth`, or a `model` of yours.
- `s.train()` **crosses** on rails and runs over every foe on the line, `every: 32` seconds (0: only with `.now()`). `look: 'train' | 'carts' | 'boulder' | 'herd'`, `line`, `cars`, `model`.
- `s.ride()`, called after `g.builder`, adds **Ride** to the ring of a tower: a player aims it from right behind for 14 s.
```ts
const help = s.giant({ side: 'friend', look: 'foot', cloth: '#c0392b', label: 'Grandpa helps' }); s.giant({ look: 'tentacle', waves: [5, 9], label: 'Something from the pond' })
```

## Balance
`./geco play my-game --auto --each levels` plays every level on every difficulty with a careful, a casual and a clumsy builder and says `Fits`, `Too easy` or `Too hard: jump from level 1 to 2`, with the numbers to change. Go on until it fits:
- **Level one** on Normal: the casual builder keeps half the lives or more, the clumsy one a third. **Level two**: the casual one wins just so. **Each later level** costs a little more. **The last one** on Normal leaves the careful builder about a third of the lives; Hard may beat both.
- `waves: 10` follows that curve by itself through `menu.levels` (six towers, 150 gold and 30 more a level, five seeds: careful keeps 100, 77, 87, 31 %, casual 96, 68, 72, 63 %, clumsy 79, 33, 49, 17 %). Your own lists: raise `hp` on late waves (1.2 to 1.6 in level one, up to 2.5 in the last), give 20 to 40 more gold per level.
- One new thing per wave, the tower against it before.
- Set pieces that help weigh as much as two towers: with a train or a friendly giant put `hp` 1.2 higher. A boss costs 10 lives: his `hp` decides the last wave alone, change it in steps of 0.2.

## Pitfalls
- `g.siege` ends the round itself: do not call `g.win` as well.
- `controls` needs `pointer`, `confirm` and `cancel`.
- Foes stand out by themselves (thin ring, shade behind the body, light of their own by night, larger than life). A `make` of your own keeps that; give it a colour that differs from the ground.

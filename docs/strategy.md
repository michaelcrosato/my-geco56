# Strategy: building, towers, sieges
> `g.board()` makes the living land, `g.builder()` lets the players build on it, `g.siege()` sends the waves. Three calls are a whole tower defence, on every device.

```ts
import { game } from 'geco'
game({
  title: 'Thistledown', look: 'diorama', controls: { pointer: true, confirm: true, cancel: true, speed: { label: 'Fast' } },
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] } },
  play(g) {
    g.state.gold = 160
    g.board({ paths: [[[-13, -4], [-4, -4], [-2, 2], [4, 4], [6, -3], [13, -2]]], plots: 9 })              // docs boards
    g.builder({ kinds: { archer: {}, cannon: {}, mage: {}, frost: { cost: 60 }, ballista: {}, tesla: {} } })
    g.siege({ lives: 15, waves: ['7 grunt', '6 grunt, 5 runner', { foes: '7 bat', text: 'Cannons cannot reach them.' }, '5 shell, 3 healer', { foes: '8 grunt, 1 warlord', title: 'King Grumble' }] })
  },
})
```
By itself: a small ring of choices round the plot (a press beside it closes it and does what it hit), prices, stages, selling, pictures of who comes next, a button to call them early for coins, bosses with an entrance, a castle, stars.

## g.builder
**Ready towers**: `archer` quick, hits fliers · `cannon` crowds, ground only · `mage` through armour · `frost` slows · `ballista` far, strong · `tesla` jumps to three · `mortar` lobs very far · `fire` burns all close by · `mint` earns · `banner` speeds up its neighbours. Change any number: `sniper: { like: 'ballista', label: 'Sniper', cost: 120, color: '#c0392b', turret: { range: 9, damage: 80 } }`; later stages follow in proportion.

**Your own**, for towns, farms and bases too:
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
`model`: a library name, a `g.model`, or a function of the stage. A model with parts named `head` (turns to the foe), `barrel` (slides back), `spin`, `float` moves by itself. `town.built` lists what stands: `kind stage site ready gun data`. `town.build(site, 'home')`, `upgrade(b)`, `sell(b)`, `earn(10, place)`, `enabled = false`. Events: `g.on('build', (b, player) => …)`, `'sell'`.

## g.siege
**Ready foes**: `grunt` · `runner` fast · `swarm` many · `brute` tough · `shell` armoured · `bat` flies · `healer` · `ghost` cannot be slowed · `slime` bursts into three · bosses `warlord` `drake`. Yours: `wasp: { like: 'bat', hp: 60, color: '#ffb020' }`, or `{ model: 'crab', hp: 80, speed: 1, armour: 0.5, pay: 9 }` with any creature or library character. Signs and the ring at their feet (it is their health) come from the numbers.

- `waves: 12` invents them: somebody new every wave or two, a boss at the end.
- `power: { label: 'Ring the bell', icon: 'bell', every: 45, run: (s) => { for (const f of s.foes) f.afflict('freeze') } }` gives the castle something to do.
- `level` follows `g.option('difficulty')`: health, speed, lives and pay change with it.
- `onWave onClear onLeak onWin onLose`; `onWin` replaces the panel. Read `siege.n`, `siege.foes`, `g.state.lives`; events `'wave'`, `'wave_clear'`, `'boss'`, `'leak'`.
- Two roads: two `paths` on the board. `road: 1` in a wave takes the second only.

## Balance
`./geco play my-game --auto --each levels` plays every level on every difficulty with a careful and a clumsy builder and says `Fits`, `Too easy` or `Too hard: jump from level 1 to 2`, with the numbers to change. Go on until it fits:
- **Level one**: the clumsy builder wins on Easy and Normal and loses a few lives. **Each later level** costs a little more. **The last one** on Normal leaves the careful builder about a third of the lives; Hard may beat both.
- `waves: 10` follows that curve by itself through `menu.levels`. Your own lists: raise `hp` on late waves (1.2 to 1.6 in level one, up to 2.5 in the last), give 20 to 40 more gold per level.
- One new thing per wave, the tower against it before.

## Parts
```ts
const way = g.route([[-14, -4], [0, 4], [14, 3]]); way.road({ mat: 'dirt' })                         // without a board
foe.follow(way, { speed: 1.8, side: 0.3, height: 0, done: (e) => e.remove() })                       // foe.along, foe.haste
const t = post.turret({ range: 5, rate: 1.5, damage: 8, pick: 'strong', can: (e) => !e.is('flying'), turns: 'head', shot: { color: 'gold' } }); t.o.range += 1
g.picker({ from: 'villager', pick: (e, player) => select(e), miss: (at) => order(at) })                // choose anything on the board
const id = await g.wheel(villager, [{ id: 'chop', icon: 'axe', label: 'Chop', text: 'Wood for the hut' }, { id: 'dig', icon: 'shovel', label: 'Dig', off: 'No clay here' }, { id: 'away', icon: 'exit', label: 'Send away', hold: true }], { money: () => g.state.gold })
```
Several players, on one screen or online, each have a cursor and a ring; `pick` tells who.

## Pitfalls
- `controls` needs `pointer`, `confirm` and `cancel`; they show no touch buttons, a tap does it. Stick, arrows and remote step from place to place, keys 1 to 9 choose.
- `g.siege` ends the round itself: do not call `g.win` as well.

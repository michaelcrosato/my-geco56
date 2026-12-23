# Strategy: building and towers
> `g.board()` makes the living land, `g.builder()` lets the players build on it, `g.siege()` sends the waves: page **defense** is a whole tower defence. Here: building of every kind, choosing, and the parts.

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

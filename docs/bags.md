# Bags, chests, shops, crafting, furniture
> `g.bag({ start: { axe: 1 } })` is an inventory with stacks, a hotbar, money, chests, shops and crafting; `g.placing()` lets players set down fences, lamps and furniture themselves. For every kind of game: a raft, a dungeon, a village, a garden.

## What happens by itself, and its switch

| | |
|---|---|
| 24 slots; eight of them are a bar, the lit one is in the hero's hand | `slots`, `bar: 0`, `hands: false` |
| Keys 1 to 9, wheel, controller or thumb choose; `inventory` opens it | `controls: ['hero', 'bag']` brings the buttons |
| Pictures are taken of the things themselves | `icon: 'berry'` instead of `model` |
| All players share it | `for: player`, one for each |
| What comes in is said over his head; what finds no room is given back | `news: false`; `const left = bag.add('wood', 9)` |
| With `g.days`, and at a checkpoint, it is kept | `keep: 'mine'`: always, in `g.save.mine` |

```ts
import { game } from 'geco'

game({
  title: 'Flotsam', look: 'storybook', controls: ['hero', 'bag', 'placing'],
  play(g) {
    g.world({ biome: 'beach', time: 'golden' })
    const bag = g.bag({
      items: {
        wood: { icon: 'wood_pile' }, shell: { icon: 'shell', price: 4 },                                   // price: what a shop asks
        coconut: { icon: 'coconuts', heals: 20, text: 'Sweet, and full of sand.' },                         // eaten with the item button
        axe: { model: 'axe_small', tool: 'chop', power: 2 },                                                      // one to a slot
        flute: { icon: 'flute', use: (who) => { g.sfx('chirp', { at: who }); return false } },              // false: it is not used up
      },
      start: { axe: 1, coconut: 2 },
      recipes: { plank: { wood: 2 }, chest: { plank: 4 }, lamp: { needs: { plank: 1, shell: 2 }, makes: 2 } },   // a page of the bag
    })
    const home = g.placing({ kinds: { chest: true, lamp: true, fence: true, throne: { model: 'chair', label: 'Throne', seat: true, cost: 90 } } })
    home.put('fence', [3, 4])
    const palm = g.prop('barrel', { pos: [0, 6] })
    g.use(palm, { label: 'Chop', how: 'chop', needs: (who) => !bag.tool('chop', who) && 'You need an *axe*.', run: (who) => bag.spill(palm, { wood: 2 * bag.tool('chop', who)!.item.power! }) })
    const crab = g.creature('crab', { pos: [6, 2] })
    g.use(crab, { label: 'Trade', run: (who) => { void bag.trade({ who, title: 'The crab', sells: { throne: 90, flute: 30 }, buys: { shell: 6 }, stock: { throne: 1 } }) } })
    g.character('adventurer_m', { control: true, camera: 'third', hp: 100 })
  },
})
```

## The bag from your code
- `bag.add('wood', 3)` gives how many found no room. `bag.take('wood', 2)`, `bag.take({ wood: 2, rope: 1 })`: all or nothing, `false` if it is not there. `bag.count('wood')`, `bag.has({ … })`, `bag.room('wood')`, `bag.money += 5`.
- `bag.held(who)` → `{ id, n, item }`. `bag.tool('chop', who)`: the best thing for a work, the one in the hand first.
- `bag.spill(place, { wood: 3 })` lets things fall that fly to whoever comes near.
- **Chest**: `g.bag({ at: thing, slots: 16, start: { … } })`; whoever uses it sees both side by side, and its lid opens.
- **Shop**: `await bag.trade({ sells: ['spade'], buys: 0.5 })`. `sells` with names takes their `price`, or say it: `{ lamp: 40 }`. `buys` is a share of it, a table, or `false`.
- **Bench**: `await bag.make({ title: 'Anvil', recipes: { … } })`; a recipe may have `when: () => hot || 'The fire is out.'`
- Events: `g.on('bag', (id, n, bag) => …)`, `'money'`, `'bought'`, `'sold'`, `'made'`.
- Names of library models work without a table; a kit brings its own: seeds, tools, furniture.
- A single kind with its own button, such as flares: `g.supply` (abilities).

## Furniture, fences, lamps, paths
Fifteen things are ready: `fence gate lamp lantern path bench table stool bed chest shelf picture rug pot scarecrow`. What is lit in the bar is shown where it would stand, in red with the reason where it may not; `item` sets it down, `rotate` turns it, `undo` takes the last one back. With empty hands `item` moves what stands there. Without a bag: `home.choose()` opens a catalogue, paid from `g.state.coins`; `home.hold('lamp')` gives one.

| By itself | Switch, for each kind |
|---|---|
| Stands on the floor | `on: 'wall'`, `'table'`, `'water'`, or a list; `top: true` carries others; `flat: true` one walks on |
| Leans on the wall it is held to, turns by eighths | `turn: Math.PI / 2`, `snap: 1` a grid |
| Fences join end to end, held along the way; so do paths | `joins: 2` metres, `again: true` |
| Lamps burn when it is dark, benches seat, beds are beds for `g.days`, chests hold things, gates open | `lamp: '#ffc27a'`, `seat`, `bed`, `slots: 16`, `opens: 'door'` (a part) |
| Grass under it goes, and comes back | |
| It may stand anywhere there is room | `area: { at: [0, 0], r: 20 }`, or `area: (at) => at.y > 2 \|\| 'Only on the hill.'`; `most: 1` |

`home.put('lamp', [4, 2], { yaw })` for what is there at the start, `home.things` `{ kind, e, pos }`, `home.count('lamp')`, `home.remove(e)`, `made: (thing) => g.use(thing.e, …)` for what it does. Events `'placed'`, `'taken'`.

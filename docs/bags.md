# Bags, chests, shops, crafting, furniture
> `g.bag({ start: { axe: 1 } })` is an inventory with stacks, a hotbar, money, chests, shops and crafting; `g.placing()` lets players set down fences, lamps, furniture and rafts. For any game, not only gardens.

## What happens by itself, and its switch

| | |
|---|---|
| 24 slots; eight of them are a bar, the lit one is in the hero's hand | `slots`, `bar: 0`, `hands: false` |
| Keys 1 to 9, wheel, controller, thumb choose; `inventory` opens it | `controls: ['hero', 'bag']` brings the buttons |
| Pictures are taken of the things themselves | `icon: 'berry'` instead of `model` |
| All players share it | `for: player`, one for each |
| What comes in is said over his head | `news: false` |
| With `g.days`, and at a checkpoint, it is kept | `keep: 'mine'`: always, in `g.save.mine` |

```ts
import { game } from 'geco'

game({
  title: 'Flotsam', look: 'storybook', controls: ['hero', 'bag', 'placing'],
  play(g) {
    g.sky({ time: 'golden' }); g.water({ kind: 'ocean' })
    const bag = g.bag({
      items: {
        wood: { icon: 'wood_pile' }, shell: { icon: 'spiked_shell', price: 4 },                    // price: what a shop asks
        coconut: { icon: 'coconuts', heals: 20 },                                                  // eaten with the item button
        axe: { model: 'axe_small', tool: 'chop', power: 2 },
        flute: { icon: 'flute', use: (who) => { g.sfx('chirp', { at: who }); return false } },     // false: it is not used up
      },
      start: { axe: 1, coconut: 2, deck: 3, shell: 3 },
      recipes: { deck: { wood: 4 }, chest: { wood: 8 }, lamp: { needs: { wood: 2, shell: 2 }, makes: 2 } },   // a page of the bag
    })
    const home = g.placing({ kinds: {
      deck: true, chest: true, lamp: true, fence: true, throne: { model: 'chair', label: 'Throne', seat: true },
      log: { model: 'low_log', made: ({ e }) => g.use(e, { label: 'Chop', how: 'chop', needs: (who) => !bag.tool('chop', who) && 'You need an *axe*.', run: () => bag.spill(e, { wood: 4 }) }) },
    } })
    for (const x of [-2, 0, 2]) for (const z of [0, 2]) home.put('deck', [x, z])   // one raft, which rides the waves
    home.put('log', [2, 2.4]); home.put('fence', [-2, 2.9])
    g.use(g.creature('crab', { pos: [-2.2, 0.4, 0] }), { label: 'Trade', run: (who) => { void bag.trade({ who, title: 'The crab', sells: { throne: 90, flute: 30 }, buys: { shell: 6 }, stock: { throne: 1 } }) } })
    g.character('adventurer_m', { pos: [0, 0.4, 0], control: true, camera: 'third', hp: 100 })
  },
})
```

## The bag from your code
- `bag.give(who, { wood: 3 })`: what finds no room lies before him, and he is told; `bag.add('wood', 3)` only gives how many found none. `bag.spill(place, { wood: 3 })` lets things fall for whoever comes near and has room.
- `bag.take('wood', 2)`, `bag.take({ wood: 2, rope: 1 })`: all or `false`. `bag.count('wood')`, `bag.has({ … })`, `bag.room('wood')`, `bag.money += 5`.
- `bag.held(who)?.id`: `{ id, n, item }`, undefined with an empty hand. `bag.tool('chop', who)`: the best one, that in the hand first.
- **Chest**: `g.bag({ at: thing, slots: 16, start: { … } })`: used, it opens beside the bag.
- **Shop**: `await bag.trade({ sells: ['spade'], buys: 0.5 })`. `sells` with names takes their `price`, or say it: `{ lamp: 40 }`. `buys` is a share of that, a table, or `false`; never more than it asks itself. What was sold can be bought back.
- **Bench**: `await bag.make({ title: 'Anvil', recipes: { … } })`; a recipe may have `when: () => hot || 'The fire is out.'`
- Events: `g.on('bag', (id, n, bag) => …)`, `'money'`, `'bought'`, `'sold'`, `'made'`.
- Library models work by name; kits bring theirs: seeds, tools, furniture.
- One kind with its own button: `g.supply` (abilities).

## Furniture, fences, lamps, rafts
Ready: `fence gate lamp lantern path bench table stool bed chest shelf picture rug pot scarecrow deck`. What is lit in the bar is shown where it would stand, in red with the reason where it may not; `item` sets it down, `rotate` turns it, `undo` takes it back. Empty hands move what stands there. Without a bag: `home.choose()` opens a catalogue, paid from `g.state.coins`; `home.hold('lamp')` gives one.

| By itself | Switch, for each kind |
|---|---|
| Stands on the floor | `on: 'wall'`, `'table'`, `'water'`, or a list; `top: true` carries others; `flat: true` one walks on |
| What stands on water carries people; all that touches is one raft and rides the waves | `floats: false`: a jetty |
| Leans on walls, turns by eighths | `turn: Math.PI / 2`, `snap: 1` a grid |
| Fences join end to end, held along the way; so do paths | `joins: 2` metres, `again: true` |
| Lamps burn when it is dark, benches seat, beds are beds for `g.days`, chests hold things, gates open | `lamp: '#ffc27a'`, `seat`, `bed`, `slots: 16`, `opens: 'door'` (a part) |
| It may stand anywhere there is room | `area: { at: [0, 0], r: 20 }`, or `area: (at) => at.y > 2 \|\| 'Only on the hill.'`; `most: 1` |

`home.put('lamp', [4, 2], { yaw })`, `home.things` `{ kind, e, pos }`, `home.count('lamp')`, `home.remove(e)`; `made` runs for each one. Events `'placed'`, `'taken'`.

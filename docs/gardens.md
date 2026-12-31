# Gardens, farms, and days one lives
> `g.field({ at: [0, 8] })` is ground to dig, sow, water and harvest, with 35 plants that grow by the hour: their seasons and prices on page crops. `g.days({ minutes: 14, bed })` gives it days with a bed, seasons, weather and letters, and saves everything. Bag, shop and furniture: page bags.

## What happens by itself, and its switch

| | |
|---|---|
| `interact` does what the square before him asks for; held, he goes on along the row | `wide: 3` or a `broad_spade` takes three |
| With a `g.bag` the hand decides: a spade digs, a can waters, seeds are sown. An empty one does whatever is due and lights the slot of the tool. Anything picks what is ripe, unless the bag is full | |
| The square is framed; in red, with the reason, where nothing can be done | `frame: false` |
| From above, taps are done in turn, and a finger drawn over a row does all of it | `camera: 'iso'`, `controls: { hero: true, tapToWalk: true }` |
| Dug earth is dark when wet, dry after a day or two; rain waters | `roofed: true`: no rain, no frost, every season is right |
| Plants grow in six steps and bear, some again and again; out of season they sleep | `crops: ['carrot', 'tomato']`; `day: 120` seconds without `g.days` |
| Without water they droop, after three days they die | `withers: false` |
| Pegs and a cord round it in the open; on a floor a raised bed | `edge: false`; `bed: 'planks'`, `'stones'`, `false`; `earth: '#8a8a90'` |
| One plant in thirty is a giant | `giants: false` |
| Not by itself: weeds; crows that eat seeds, unless a thing with the tag `scarecrow` stands there; earth that is warm in winter | `weeds: true`, `crows: true`, `warm: true` |

```ts
import { game } from 'geco'

game({
  title: 'Witch Hazel', look: 'storybook', controls: ['hero', 'bag', 'placing'],
  play(g) {
    g.world({ biome: 'meadow', time: 'morning' })
    const bed = g.field({
      at: [0, 8], size: [8, 5], crows: true,
      crops: { mint: true, mushroom: true, sleepbell: { like: 'moonbell', label: 'Sleepbell', days: 4, price: 45, tint: '#c8b0ff' } },   // like a ready one, with changes
    })
    const bag = g.bag({ start: { spade: 1, can: 1, mint_seeds: 8, sleepbell_seeds: 3 }, money: 20 }), home = g.placing()
    home.put('scarecrow', [5, 5]); home.put('bed', [-6, 4])
    const days = g.days({
      minutes: 12, length: 5, frost: true,
      letters: [{ day: 2, from: 'The miller', text: 'I cannot *sleep*. Have you got something?' }],
      feasts: [{ label: 'Lantern fair', season: 'summer', date: 3 }],
    })
    g.use(g.prop('barrel', { pos: [6, 1] }), { label: 'The miller', needs: () => !bag.has('sleepbell', 2) && 'He would like *two sleepbells*.', run: () => { bag.take('sleepbell', 2); bag.money += 120; days.letter({ from: 'The miller', text: 'I slept like a stone.' }) } })
    g.character('adventurer_f', { control: true, camera: 'third' })
  },
})
```

Seeds are called `mint_seeds`; tools: `spade can broad_spade long_can`.

## From your code
- `bed.do('sow', square, { crop: 'mint' })`, also `dig water weed clear` and `reap`, the harvest. `bed.at([x, z])`, `bed.squares`: `{ dug, wet, crop, age, ripe, dead }`.
- `bed.count('ripe')`, `'water'` (the thirsty ones), `'mint'`. `bed.water(place, 3)` for a sprinkler.
- `bed.help(friend, ['water', 'reap'])`: a friend works there. `g.bot(player, 'gardener')`: the computer plays.
- Without a bag the harvest is in `bed.store`, and seeds are for nothing: `bed.choose('tomato')`.
- Events: `'dug' 'sown' 'watered' 'ripe' 'reaped' 'withered' 'eaten' 'scared'`: `g.on('reaped', (crop, n, who) => …)`.

## Days

| By itself | Switch |
|---|---|
| A clock from six until two at night, with date and weather; it waits while somebody alone reads | `from: 6`, `to: 26`, `hud: false`; `days.stands = true` stops it |
| Whoever uses the bed sleeps, by day only with the button held. The report lets him get up again; everything grows overnight. All must go to bed; in the end they fall asleep | `bed`, a list for several, or `home.put('bed')`; `report: false` |
| Four seasons of seven days: leaves, grass, snow, early dusk, music, what grows | `seasons: ['summer', 'winter']` or `false`, `length`, `land: false`, `music: false` |
| Weather, announced the evening before | `weather: { summer: { clear: 4, storm: 1 } }`, `(day) => 'rain'`, `false`; `frost: true` kills tender plants |
| Harvest, sales, purchases are counted for the report | `days.count('fish', 1, { icon: 'fish', label: 'Fish' })` |
| Letters are read on waking, then a feast shows its title | `letterbox: thing` |
| All is kept: day, place, `g.state`, bags, fields, furniture. The title offers to go on, Restart leads back to this morning. After `g.lose()` one goes on from home, after `g.win()` a new game begins | `keep: false` |

`days.season date year clock name`; `days.day = 22` and `days.hour = 20` go there at once. `days.letter({ from, text, gives: { pea_seeds: 3 }, then })`, `days.each((hours, weather) => …)` for what gets hungry, `await days.sleep()`. Events: `'morning' 'evening' 'dusk' 'hour' 'season' 'feast'`: `g.on('morning', (day) => …)`.

Only plain values of `g.state` are saved, none whose name begins with `$`. What your code makes `play(g)` makes again: let it read `g.state`.

A whole game: `./geco new x --from chimneys`.

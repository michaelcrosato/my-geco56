# Gardens, farms, and days one lives
> `g.field({ at: [0, 8] })` is ground to dig, sow, water and harvest, with 35 plants that grow by the hour. `g.days({ minutes: 14, bed })` gives it days with a bed, seasons, weather and letters, and saves everything. Bag, chest, shop and furniture: page bags.

## What happens by itself, and its switch

| | |
|---|---|
| `interact` does what the square before him asks for; held, he goes on along the row | with a `g.bag` the tool in his hand says what he means; `wide: 3` or a `broad_spade` takes three |
| The square is framed, the tool is in his hand | `frame: false` |
| Earth is dug into furrows, dark when wet, dry after a day or two; rain waters | `roofed: true`: no rain, no frost, every season is right |
| Plants sprout, grow in six steps and bear; some bear again | `crops: ['carrot', 'tomato']`; `day: 120` seconds without `g.days` |
| Without water they hang their leaves, after three days they die | `withers: false` |
| Pegs and a cord round it in open ground; on a floor a raised bed | `edge: false`; `bed: 'planks'`, `'stones'`, `false` |
| One plant in thirty is a giant | `giants: false` |
| Not by itself: weeds, crows that eat seeds until somebody chases them | `weeds: true`, `crows: true`. A thing with the tag `scarecrow` keeps them off |
| Not by itself: earth that is warm in winter, free of snow | `warm: true`, or `field.warm = false` while one plays |

```ts
import { game } from 'geco'

game({
  title: 'Witch Hazel', look: 'storybook', controls: ['hero', 'bag', 'placing'],
  play(g) {
    g.world({ biome: 'meadow', time: 'morning' })
    const bed = g.field({
      at: [0, 8], size: [8, 5], crows: true,
      crops: { mint: true, mushroom: true, sleepbell: { like: 'moonbell', label: 'Sleepbell', days: 4, price: 45, tint: '#c8b0ff' } },   // your own is like a ready one, but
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

**Plants**: roots `carrot radish beet turnip potato onion leek` · leaves `lettuce cabbage kale mint` · on sticks `tomato bean pea cucumber grape` · bushes, runners `pepper eggplant blueberry strawberry pumpkin melon zucchini` · tall `wheat maize sunflower` · flowers `tulip lavender poppy rose` · `mushroom`, `moonbell` (shines, grows by night) · trees `apple orange cherry`. Each has days, seasons, thirst, harvest, price; change one: `carrot: { days: 2, price: 9, gives: [2, 3] }`. Its seeds are `carrot_seeds`; tools: `spade can broad_spade long_can`.

## From your code
- `bed.do('sow', square, { crop: 'mint' })`, also `dig water reap weed clear`. `bed.at([x, z])`, `bed.squares`: `{ dug, wet, crop, age, ripe, dead }`.
- `bed.count('ripe')`, `'water'` (how many are thirsty), `'mint'`. `bed.water(place, 3)` for a sprinkler.
- `bed.help(friend, ['water', 'reap'])`: somebody works there by himself. `g.bot(player, 'gardener')`: the computer plays.
- Without a bag the harvest is in `bed.store`, and seeds are for nothing: `bed.choose('tomato')`.
- Events: `'dug' 'sown' 'watered' 'ripe' 'reaped' 'withered' 'eaten' 'scared'`: `g.on('reaped', (crop, n, who) => …)`.

## Days

| By itself | Switch |
|---|---|
| A clock from six until two in the night; it waits while somebody alone reads. Date, hour and weather in a corner | `from: 6`, `to: 26`, `hud: false`; `days.stands = true` stops it |
| Whoever uses the bed ends the day: a report, everything grows overnight, he wakes beside it. Several players must all go to bed; in the end everybody falls asleep | `bed`, a list for several, or `home.put('bed')`; `report: false` |
| Four seasons of seven days: leaves, grass, snow, early dusk, music, what grows | `seasons: ['summer', 'winter']` or `false`, `length`, `land: false`, `music: false` |
| Weather, announced the evening before | `weather: { summer: { clear: 4, storm: 1 } }`, `(day) => 'rain'`, `false`; `frost: true` kills tender plants |
| The harvest, sold and bought are counted for the report | `days.count('fish', 1, { icon: 'fish', label: 'Fish' })` |
| Letters are read on waking | `letterbox: thing` |
| Everything is kept: day, place, `g.state`, bags, fields, furniture. The title offers to go on; a new game asks first | `keep: false` |

`days.day season date year hour clock name`, `days.letter({ from, text, gives: { pea_seeds: 3 }, then })`, `days.each((hours, weather) => …)` for whatever ripens or gets hungry, `await days.sleep()`. Events: `'morning' 'evening' 'dusk' 'hour' 'season' 'feast'`: `g.on('morning', (day) => …)`.

Only plain values of `g.state` are saved, and none whose name begins with `$`. What your code makes is made again by `play(g)`: let it read `g.state`.

A whole game: `./geco new x --from chimneys`.

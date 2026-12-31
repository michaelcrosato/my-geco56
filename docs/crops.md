# The 35 plants: days, seasons, prices
> Every plant that `g.field` knows, with when it is sown, how long it takes, what it gives and what it costs. Any number can be changed: `crops: { carrot: { days: 2, price: 9 } }`. Fields and days: page gardens. Bag and shop: page bags.

| Plant | `days`, `again` | grows in `seasons` | `thirst` | `gives` | sells for `price` | `seeds` cost | a square earns in a season |
|---|---|---|---|---|---|---|---|
| `radish` | 2 | spring autumn | 1 | 4 | 4 | 6 | 30 |
| `carrot` | 3 | spring autumn | 0.8 | 4 | 7 | 12 | 32 |
| `lettuce` | 3 | spring summer | 1 | 1 | 34 | 14 | 40 |
| `pea` | 4, 2 | spring | 0.9 | 3 to 5 | 7 | 24 | 32 |
| `onion` | 4 | spring summer | 0.6 | 4 | 9 | 16 | 30 |
| `tulip` | 4 | spring | 0.6 | 4 | 10 | 18 | 22 |
| `potato` | 5 | spring summer | 0.6 | 4 to 6 | 10 | 20 | 30 |
| `strawberry` | 5, 2 | spring summer | 1 | 4 to 6 | 8 | 40 | 80 |
| `cabbage` | 6 | spring autumn | 0.8 | 1 | 86 | 32 | 54 |
| `cherry` | 9, 4 | spring summer | 0.3 | 5 to 8 | 11 | 140 | later |
| `rose` | 6, 3 | spring summer | 0.7 | 2 to 3 | 24 | 60 | 60 |
| `mint` | 3, 2 | spring summer autumn | 0.8 | 3 to 4 | 6 | 18 | 57 |
| `tomato` | 4, 2 | summer | 1 | 3 to 5 | 11 | 36 | 52 |
| `bean` | 4, 2 | summer | 0.8 | 4 to 6 | 7 | 30 | 40 |
| `cucumber` | 4, 2 | summer | 1 | 2 to 4 | 12 | 30 | 42 |
| `pepper` | 4, 2 | summer | 0.8 | 3 to 5 | 12 | 38 | 58 |
| `zucchini` | 4, 2 | summer | 1 | 1 to 3 | 16 | 30 | 34 |
| `melon` | 6 | summer | 0.9 | 2 | 60 | 54 | 66 |
| `maize` | 6 | summer autumn | 0.8 | 4 | 16 | 30 | 34 |
| `sunflower` | 6 | summer autumn | 0.5 | 1 | 80 | 34 | 46 |
| `blueberry` | 4, 2 | summer | 0.5 | 6 to 9 | 7 | 64 | 41 |
| `lavender` | 4, 2 | summer | 0.2 | 4 | 11 | 40 | 48 |
| `poppy` | 4 | summer | 0.4 | 4 | 10 | 18 | 22 |
| `orange` | 10, 4 | autumn winter | 0.3 | 4 to 6 | 17 | 150 | later |
| `eggplant` | 5, 2 | summer autumn | 0.9 | 2 to 3 | 15 | 36 | 76 |
| `pumpkin` | 6 | autumn | 0.8 | 1 | 130 | 60 | 70 |
| `grape` | 4, 2 | autumn | 0.5 | 2 to 4 | 22 | 70 | 62 |
| `beet` | 4 | autumn | 0.7 | 4 | 11 | 18 | 26 |
| `turnip` | 3 | autumn winter | 0.6 | 4 | 8 | 13 | 38 |
| `leek` | 5 | autumn winter | 0.6 | 4 | 13 | 22 | 30 |
| `wheat` | 4 | spring summer autumn | 0.3 | 6 to 9 | 3 | 8 | 24 |
| `apple` | 9, 4 | summer autumn | 0.3 | 4 to 7 | 15 | 140 | later |
| `kale` | 4, 2 | autumn winter | 0.6 | 2 to 3 | 13 | 28 | 67 |
| `mushroom` | 4, 2 | autumn winter | 0.8 | 4 to 6 | 7 | 36 | 70 |
| `moonbell` | 6 | all | 0.5 | 4 | 30 | 50 | 70 |

- **`days`** from the seed to the harvest, if it is watered; **`again`**: after so many more it bears once more, and so on. In seasons shorter than seven days (`g.days({ length: 4 })`) ready plants are quicker by as much, so that what is sown on the first days still bears in time. A number of your own stays as you wrote it, and `check` says if it is too long for its season.
- **Out of season** nobody can sow it, and what stands there sleeps: it wants no water and goes on when its season comes. On a field with `roofed: true` or `warm: true`, and with `seasons: false`, every season is right.
- **`thirst`** 1 wants water every day, 0.5 every other day. After three days without it dies (`withers`).
- **`gives`** pieces; a quarter more if it never ran dry, five times as many if it is a giant. One piece sells for **`price`**, the seeds for one square cost **`seeds`**; they are called `carrot_seeds`.
- **The last column** is what one square brings in each season, the seeds paid and sown anew after every harvest. *later*: a tree pays from its second year on, and stays.
- `frost: true` in `g.days` kills tomato, bean, cucumber, pepper, eggplant, melon, zucchini, maize, sunflower, poppy, strawberry, pumpkin and tulip in their first cold night. The moonbell grows by night.
- **Looks**: roots `radish carrot onion potato beet turnip leek` · leaves `lettuce cabbage kale mint` · on sticks `pea tomato bean cucumber grape` · bushes and runners `strawberry blueberry pepper eggplant zucchini melon pumpkin` · tall `wheat maize sunflower` · flowers `tulip rose lavender poppy` · trees `cherry orange apple` · `mushroom` · `moonbell`, which shines.

## Plants of your own
They look like a ready one and take over its numbers, except for the seasons: yours grows in all four unless you say when. `tint` colours what it bears, on the field, in the bag and in the hand; `tall` is its height in metres.

```ts
import { game } from 'geco'

game({
  title: 'Frostroot', look: 'storybook', controls: ['hero', 'bag'],
  play(g) {
    g.world({ biome: 'meadow', time: 'morning' })
    const bed = g.field({
      at: [0, 8], size: [6, 4],
      crops: { carrot: { days: 2 }, lettuce: true, tomato: true, pumpkin: true, frostroot: { like: 'beet', label: 'Frostroot', seasons: ['winter'], days: 4, price: 22, seeds: 30, tint: '#8fc8ff' } },
    })
    const bag = g.bag({ start: { spade: 1, can: 1, carrot_seeds: 6 }, money: 60 }), days = g.days({ minutes: 10 })
    // The stall sells what can be sown today, and buys what grows here.
    g.use(g.prop('market_stall', { pos: [7, 0] }), { label: 'Seeds', run: (who) => bag.trade({ who, title: 'Seeds', sells: [...bed.crops.values()].filter((c) => c.seasons.includes(days.season)).map((c) => `${c.id}_seeds`) }) })
    g.character('adventurer_f', { control: true, camera: 'third' })
  },
})
```

**Is it balanced?** `./geco play my-game --auto --seconds 1500`: the computer gardens, sells and sleeps, and tells every day with its harvest, what it earned and the money left. To look at winter at once: `days.day = 22` (from 1, seven to a season), `days.hour = 20`.

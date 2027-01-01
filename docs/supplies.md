# Supplies: what one carries, counts and uses up
> `g.supply('flare', { count: 3 })` gives everybody three, with a button, a number and one line that explains it.

```ts
import { game } from 'geco'
game({ title: 'Salt', look: 'horror', controls: { interact: true, light: true, flare: true, heal: true, salt: { label: 'Salt', icon: 'salt_shaker', key: 'G' } }, play(g) {
  g.plane({ size: 60 }); const hero = g.character('real_casual_f', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); hero.torch()
  const flares = g.supply('flare', { count: 3, max: 5 }), aid = g.supply('medkit', { count: 1 })
  const salt = g.supply('salt', { count: 0, hint: 'Nothing steps over salt. Lay a line with [salt].',
    run: (who, at) => { const line = g.mist({ at: [at.x, 0.1, at.z], size: [2, 0.2, 0.4] }); g.after(20, () => line.remove()) } })
  flares.drop([4, 9], 2); aid.drop([-4, 9]); salt.drop([0, 6], 3)                      // they lie there until somebody has room
  g.on('death', 'enemy', (e) => { if (g.rng.chance(0.3)) salt.drop(e.pos) })
} })
```

## Known kinds
Name the action in `controls`; one button uses one kind.

| | button | |
|---|---|---|
| `flare` | `flare` | burns 25 s where it falls, ten metres of light; draws or drives off creatures that mind light (docs under) |
| `stone` or `bottle` or `can` | `throw` | hunters go and look where it falls; two of them: `g.supply('can', { action: 'can' })` with a `can` in `controls` |
| `battery` | `battery` | 60 % for the torch |
| `medkit` | `heal` | 40 health; he binds his arm |

`toss: { seconds: 40, noise: 25, land: (at) => … }` for what is thrown.

## Your own
`run: (who, at) => …` does the work; give back `false` and it is not used up. `when: (who) => 'Not here'` says why not. `label` `icon` `model`; without a model it lies there as a tin with its icon.

## Everywhere the same
- `flares.count`, `.give(2)`, `.of(hero)`, `.use()`, `.drop(place, n)`. Every player has their own.
- Whoever drives has them along, and his bag: `who` is the person, `g.player.entity` the car. It is his health that bread and rests mend and saved games keep.
- A **checkpoint** keeps them: after a death everybody has what they had there, or more.
- In first person and dark looks the row rests in a corner like counts and bars: it shows when a number changes, when somebody hunts, with Tab. Whoever has used a thing is not told how any more.
- Computer players throw, heal and change batteries: `bot: false`, or `bot: (me, foes) => foes.length > 1`.
- In tests `t.press('flare')` uses one. In dark looks things are taken by hand: `t.goTo(x)` only stands there, `await t.use(x)` takes it; `drop` gives back `x`.

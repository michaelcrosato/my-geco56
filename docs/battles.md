# Battles in turns
> `g.battle({ place, heroes, foes })` is a finished tactics battle on every device; `g.campaign({ heroes, missions })` a whole game of them; `g.encounter({ heroes, foes })` a party battle for role-playing games; `g.turns({ … })` turns for board and card games.

```ts
import { battleControls, game } from 'geco'
game({ title: 'Cold Pass', look: 'diorama', controls: battleControls(), menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] } }, play(g) {
  g.battle({ place: 'pass', heroes: ['knight', 'archer', { like: 'mage', name: 'Oda' }], foes: '3 raider, 2 bowman, 1 brute' })
} })
```
By itself: a fair field invented from `seed`, chance and damage before every blow, who strikes back, what each foe will do next and in which order, taking back, saving after every step, foes at 1, 2 or 4 times the speed, stars, win and lose.

## Who
- **Heroes**: `knight` throws back, shields · `archer` pins, watches · `rogue` two sides, hook · `mage` fire, frost · `priest` heals, raises · `engineer` barricade, turret · `hunter` hound, marks · `monk` kicks, stuns · `witch` poison, trades places · `bard` strengthens, once more · `berserker` whirls, crashes down · `stormcaller` chains, wind.
- **Foes**, each with a habit on its card: `raider` nearest · `bowman` least cover · `wolf` weakest · `brute` charges down a marked lane · `burner` sets cover on fire · `shieldman` from the front hard to hurt · `drummer` drives the others on · `shaman` heals · `necromancer` raises · `bomber` · `sniper` aims a turn ahead · `thief` slips past you · `trapper` pulls · `golem`. **Bosses**: `warlord` `dragon` `titan` `lich`.
- `world: 'modern' | 'space' | 'animals'` dresses all of them anew (default fantasy).
- **Yours**, or changes to ready ones: `fighters: { knight: { hp: 14 }, ogre: { like: 'brute', title: 'Ogre', model: 'orc', hp: 16, habit: 'hunter', says: 'Hunts the *weakest*.' } }`. Any library character or creature is a `model`.

Hearts are few: heroes 6 to 11, blows 1 to 5.

## Abilities are made of parts
```ts
g.battle({ foes: '3 raider', fighters: { knight: { abilities: ['sword', 'bash', 'quake'] } }, abilities: {                 // the first is the usual blow
  quake: { label: 'Quake', icon: 'mountain', reach: 0, shape: 'around', size: 2, damage: 2, push: 1, state: 'stun', wait: 4 },
  meteor: { like: 'fireball', damage: 5, size: 2, warn: true, uses: 1 },          // warn: marks its squares, lands next turn
} })
```
`reach` (or `[2, 6]`) · `shape` one line cone blast around chain · `damage element pierce flank breaks` · `push pull swap leap dash` · `heal shield cure raise again` · `summon put lay` · `state`, `self`: burn poison freeze sleep stun root slow mark blind taunt guard strong haste hidden · `watch` · `wait uses cost free`. The words on its card write themselves.

## The field
`map` in letters, the far side first, or `size` and `seed`:
```ts
g.battle({ foes: '2 raider', map: ['. . 2T 2. . E', '. r 1. 1E g g', '~ ~ = ~ - ~', '. b . . 1/ .', '. P P P . T'] })      // height and sign; or one sign a square: '..T#'
```
`.` ground `,` path `g` tall grass `~` deep and `-` shallow water `i` ice `=` bridge `#` drop `o` oil `s` snow `/` slope · `T` tree `R` rock `r` stones `C` crate `F` barricade `h` hay `b` powder barrel `B` boulder `W` wall `D` door `O` pillar `S` hanging snow `L` fire basket `K` beacon · `P` heroes `E` foes `N` later ones `X` exit `H` hold `G` guests · your own: `legend: { w: 'wolf' }`.
Trees and pillars fall away from the blow, over a gap they are a bridge. Fire goes with the `wind`. Water carries lightning, frost makes ice of it.
**Places**: pass village ruins forest harbour roofs station dungeon; `time`, `weather`, `hex: true`.

**Aims**: `aim: 'beat'` · `'boss'` · `'reach'` X · `'escort'` `guests` to X · `'protect'` K for `turns` · `'hold'` H for `turns` · `'last'` `turns` · `'break'` K. `waves: [{ turn: 3, foes: '2 wolf', text: 'Wolves!' }]`. `star: { turns: 6 }`, `{ falls: 2 }`, `{ unhurt: true }`, `{ breaks: 3 }` is the third star.

More: `intro: [['Oda', 'They are *here*.']]`, `luck: false` (nothing misses, cover takes damage off), `versus: true` (a second player leads the foes, also online), `onWin`, `onLose`, `onEvent`.

## A campaign
```ts
g.campaign({ heroes: [{ like: 'knight', name: 'Bram' }, 'archer', 'rogue'], items: { ring: { label: 'Oak ring', hp: 3 } }, learn: { Bram: ['whirl'] }, missions: {
  ford: { name: 'The Ford', text: 'Push them in.', place: 'forest', foes: '3 raider', reward: { join: 'mage', item: 'ring' }, camp: [['Bram', 'That was *cold*.']] },
  mill: { name: 'The Mill', place: 'village', aim: 'protect', turns: 6, foes: '3 raider, 1 burner', instead: 'wall' },     // closes the other
  wall: { name: 'The Wall', place: 'ruins', aim: 'hold', foes: '4 raider', after: 'ford' },
  last: { name: 'The Last Stand', place: 'pass', aim: 'boss', foes: '1 warlord, 4 raider', after: ['mill', 'wall'] },
} })
```
One call is the whole `play`: camp, map, squad, wounds, points, things to wear. A mission takes everything `g.battle` takes. `late: '2 wolf'` comes on top if it had to wait. It saves itself; a menu mode with the id `'new'` starts again.

## Party battles
```ts
const r = await g.encounter({ heroes: ['knight', 'mage', 'priest'], foes: '2 wolf, 1 necromancer', view: 'shoulder', items: { tonic: { label: 'Tonic', count: 2, heal: 45 } }, onEnd: () => {} }).done
if (r.won) g.go('valley', { health: r.health })
```
Turns by `speed`; what a foe is `weak` to wears its guard down, a broken guard loses a turn and takes double. Give it a scene of its own. Without `onEnd` it wins or loses the round.

## Turns for other games
```ts
const t = g.turns({ sides: ['white', 'black'], state: { heap: 21 }, moves: (s) => [1, 2, 3].filter((n) => n <= s.heap), play: (s, n) => { s.heap -= n }, onOver: (who) => g.win({ text: who }) })
t.play(2); t.play(t.best({ depth: 6 })!); t.undo(2)
```
State is plain data. `score: (s, side) => …` makes `best` look ahead by points, without it it plays games out. Draw it with `g.grid` (boards).

## Balance and tests
`./geco play my-game --auto` tries every battle eight times with a careful and a careless commander on every difficulty: `Fits`, `Too easy`, `Too hard`, with why. In tests: `g.battles[0].auto()` plays to the end, `order({ id, to, use, at })` gives an order, `rules.S` is all that counts; `g.battleRules(o)` is a battle without pictures.

## Pitfalls
- `controls: battleControls()`; your own beside it: `battleControls({ map: true })`.
- The battle has its own land, sky and camera: no `g.world` or `g.board` beside it.
- It ends the round itself, unless you give `onWin` and `onLose`.
- Names made while running (`'kni' + x`) are not packed: write them once in quotes, or in `assets`.

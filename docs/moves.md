# Moves by name: with somebody else, emotes, ails, toys, work
> `hero.do('hug', friend)` makes a move by its name, for whoever is played and for everybody else. Most of them also come from the words on a prompt.

```ts
const hero = g.character('adventurer_f', { pos: [0, 0], control: true, skills: true, team: 'us' })
const friend = g.character('ranger_m', { pos: [2, 3], skills: true, team: 'us' })
g.use(friend, { label: () => friend.afflicted('sleep') ? 'Help up' : 'Hug', run: () => {} })     // the word makes the move
g.toy('board', { pos: [-2, 1] }); const ball = g.ball({ pos: [1, 0], r: 0.16, body: 'dynamic' }); g.carry(ball)   // thrown, it flies to a friend who looks at you
g.after(1, async () => { friend.afflict('sleep'); await g.wait(3); if (await hero.do('help_up', friend)) friend.do('dance') })
```
`hero.do(move, at)` goes to them, does it, and is `true` when it is over, `false` when it cannot be; what has no end of its own (`dance`, `lead`, `guitar`) is `true` as soon as it goes on. Any button, or the stick pushed anew, ends it for whoever is played.

## With somebody
Both do their half by one clock, hands on each other, however tall the two are. Whom nobody plays waits and turns to whoever comes. Animals too: `pet`, `hug`, `carry`.

| `do(…, friend)` | On a prompt | |
|---|---|---|
| `high_five` `handshake` `hug` `pet` | High five, Shake hands, Hug, Pet | |
| `help_up` | Help up, Revive, Wake | who lies there: asleep, `downed`, knocked down |
| `carry` `shoulder` | Carry, Piggyback, Shoulder | on the back; whoever sleeps, and children, in both arms. `[crouch]` sets them down, their own jump gets them off |
| `lead` | Take hands, Lead | hand in hand, as fast as the one who leads |
| `leg_up`, `boost` | Leg up, Boost | the friend throws you up, over three metres; `boost`: you throw him. `do('cups')` waits for whoever runs into his hands |
| `hand_up` | Pull up | from an edge above him; whom nobody plays leaps at the hand |
| `tackle` `throw` | Tackle, Throw | he lies on his back; what `run` does falls with the blow |
| `catch` | | a thing that flies to him. He does it by himself when a friend throws |

To carry another player or a friend by the button: `g.carry(friend, { hold: 'back' | 'arms' | 'shoulder', throw: 6 })`. `car.board(hero)` drags out a character who sits at the wheel.

`g.buddies(hero, friend)` does all of this for two: the button says what the other one needs, and helps. Whom nobody plays comes along, stands ready at a wall that is too high for one, helps you up, throws back, dances with you. For two players on one screen as well.

## Feelings
They go over whatever the legs do: `dance` (another dance each time) `sing` `cheer` `clap` `laugh` `rage` `weep` `tremble` `bow` `salute` `pray` `wave` `nod` `shake` `shrug` `point` `beckon`. Dances and songs keep to the beat of `g.music`, so all who dance are in step (a whole crowd: `g.dance(list)`). How somebody carries himself for longer: `hero.feel('sad', 0)`.

Alone: `do('cover')` at a wall (docs: guns), `do('listen')`, still and a hand behind his ear until he moves. Blows, guards: docs combat.

## Ails
`e.afflict('dizzy' | 'drunk' | 'sleep' | 'fear')` beside `burn poison slow freeze stun` (docs: combat), with `{ seconds, from }`. A dizzy or drunk one strays from his way and sways; a sleeper lies there until a blow, a friend or, if he is played, any button wakes him; whoever is afraid runs from `from`. Poison bends him over his belly, cold makes him hug himself. Only the look of it, by code: `do('dizzy')` `do('drunk')` `do('sick')` `do('asleep')` `do('cower')`, and `do('downed')`: he sits hurt until a friend helps him up.

## Toys
`g.toy(kind, { pos, color, label, model })` lies there until somebody uses it.
- **`board`** (a skateboard) **`skates` `sledge`**: the stick pushes off and steers in arcs, back brakes, a hill pulls, `[crouch]` goes low, `[jump]` jumps with it; rails and ramps work as always. `[use]`, or `[crouch]` when standing, gets off: `do('gets_off')`. By code `do('ride', board)`. Straight into a wall it stops, and he does not. `board.on('enter' | 'exit', who)`.
- **`guitar` `drum`**: played until `[use]`: `do('guitar', it)` `do('drums', it)`; `tune: ['C4', 'E4', '']` are notes on every half beat. Without a thing they play in the air.
- **`rod`**: `do('fish', rod)` casts onto the water he looks at (`do('fish', pond)` at a thing). `hero.on('bite')`, then one press of `[use]` in a second; `hero.on('fish', …)` when it is out. Whom nobody plays never misses.

## Work
`chop` `mine` `hammer` `saw` `dig` `sweep` `pour` `plant` `pluck`, with the tool as `hold:`. He steps to the right distance, the tool meets the thing, and goes on as long as the button is held. `hero.on('work', (thing, at) => …)` comes at every blow, with its sound; a sound of your own at that moment takes its place.

## Through his own eyes
With `camera: 'first'` a hand opens doors and chests, presses buttons, takes, gives, waves, points, slaps and shakes hands, for prompts and for `do()`. What takes two, and toys, go there as they do from outside.

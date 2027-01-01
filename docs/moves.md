# Moves by name: with somebody else, emotes, ails, toys, work
> `hero.do('hug', friend)` makes a move by its name, for whoever is played and for everybody else. Most of them also come from the words on a prompt.

```ts
const hero = g.character('adventurer_f', { pos: [0, 0], control: true, skills: true, team: 'us' })
const friend = g.character('ranger_m', { pos: [2, 3], skills: true, team: 'us' })
g.use(friend, { label: () => friend.afflicted('sleep') ? 'Help up' : 'Hug', run: () => {} })     // the word makes the move
g.toy('board', { pos: [-2, 1] }); const ball = g.ball({ pos: [1, 0], r: 0.16, body: 'dynamic' }); g.carry(ball)   // thrown, it flies to a friend who looks at you
g.after(1, async () => { friend.afflict('sleep'); await g.wait(3); if (await hero.do('help_up', friend)) friend.do('dance') })
```
`hero.do(move, at)` goes to them, does it, and is `true` when it is done, `false` when it cannot be or was given up: `hero.why('hug')` says what was in the way. What has no end of its own (`dance`, `lead`, `guitar`) is `true` as soon as it goes on: any button or the stick pushed anew ends it for whoever is played, `hero.stop()` for all. `hero.can('hug')`: has this body the move? Monsters on four legs have none.

## With somebody
Both do their half, hands on each other, of any size. He waits for whoever comes. Animals too: `pet`, `hug`, `carry`.

| `do(…, friend)` | On a prompt | |
|---|---|---|
| `high_five` `handshake` `hug` `pet` | High five, Shake hands, Hug, Pet | |
| `help_up` | Help up, Revive, Wake | who lies there: asleep, `downed`, knocked down |
| `carry` `shoulder` | Carry, Piggyback, Shoulder | on the back; whoever sleeps, and children, in both arms. The heavier he is, the slower you go; a giant is not lifted. `[crouch]` sets him down |
| `lead` | Take hands, Lead | hand in hand, as fast as the one who leads |
| `leg_up`, `boost` | Leg up, Boost | at a wall he puts you over an edge of up to `hero.climbs(friend)` metres, a giant higher than a child. Alone it is `hero.climbs()`: what lies between takes both. `boost`: you throw him. `do('cups')` waits for whoever runs into his hands |
| `hand_up`, `take_hand` | Pull up, Take the hand | from an edge above him; he leaps at the hand |
| `tackle` `throw` | Tackle, Throw | he lies on his back; what `run` does falls with the blow |
| `catch` | | a thing that flies to him. He does it by himself when a friend throws |

To carry another player by the button: `g.carry(friend, { hold: 'back' | 'arms' | 'shoulder', throw: 6 })`. Who has whom: `hero.carries`, `friend.carriedBy`. `car.board(hero)` drags out whoever sits at the wheel. Aboard, his `pos` is 0, 0, 0: ask `hero.place`.

`g.buddies(hero, friend)` does all of this for two: the button says what the other one needs, and helps. Whom nobody plays comes along (`near`), gives a leg up where that gets you over, helps you up, throws back, dances with you. `run(what, who, friend)` hears of each deed once. Two players too. An own `g.use(friend, …)` on another `action` stands beside it; on the same one his need comes first, then yours, then a greeting (`prefer: 2`: yours first).

## Feelings
`dance` `sing` `cheer` `clap` `laugh` `rage` `weep` `tremble` `bow` `salute` `pray` `wave` `nod` `shake` `shrug` `point` `beckon`. Half a push of the stick walks on with a dance or a song, a full one ends it (`skills: { all: true, dance: { walks: 1 } }`: never). They keep to the beat of `g.music`, so all are in step (a crowd: `g.dance(list)`). How somebody carries himself for longer: `hero.feel('sad', 0)`.

## Ails
`e.afflict('dizzy' | 'drunk' | 'sleep' | 'fear', { seconds, from })`, health or not (`burn` and `poison` take health: docs combat). A dizzy or drunk one strays from his way; a sleeper lies there until a blow, a friend or, if he is played, any button wakes him; whoever is afraid runs from `from`. In bed: `await npc.do('lie', bed); npc.afflict('sleep')`. Only the look, by code: `do('dizzy')` `do('drunk')` `do('sick')` `do('asleep')` `do('cower')`, and `do('downed')`: he sits hurt until a friend helps him up.

## Toys
`g.toy(kind, { pos, color, label, model })` lies there until somebody uses it; then `[use]` says Get off, Put away, Reel in.
- **`board`** (a skateboard) **`skates` `sledge`**: the stick pushes off and steers in arcs, back brakes, a hill pulls, `[crouch]` goes low, `[jump]` jumps with it. By code `do('ride', board)`, `do('gets_off')`. `board.on('enter' | 'exit', who)`.
- **`guitar` `drum`**: `do('guitar', it)` `do('drums', it)`; `tune: ['C4', 'E4', '']` are notes on every half beat. 
- **`rod`**: `do('fish', rod)` casts onto the water he looks at. At a bite (`hero.on('bite')`) the button says Pull! for a second; `hero.on('fish')` when it is out.

## Work
`chop` `mine` `hammer` `saw` `dig` `sweep` `pour` `plant` `pluck`, with the tool as `hold:`. It goes on while the button is held. `hero.on('work', (thing, at) => …)` comes at every blow, with its sound; one of your own then takes its place.

## Through his own eyes
With `camera: 'first'` your hand opens, presses, takes, gives, waves and points, and meets the other one's in all that takes two. If only a variable says `first`, name the hands: `assets: ['first_person_hands']`.

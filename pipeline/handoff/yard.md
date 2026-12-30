# The Playground as a place

The first half of this page, the place and its signs, is built on the branch `wt/y-yard` ([lanes/y-yard.md](lanes/y-yard.md)); the second, what makes one stay, is [next/y-stay.md](next/y-stay.md). The four areas of the character (ground, air, holds, world) have been mended twice and looked at by fresh critics.

What the old yard was, in a critic's words: "Running the lap is already fun, more than in many finished games, but as a place the Playground is a well-labelled training course: it teaches 66 things, then has nothing to find, nothing to beat, nobody to meet and no reason to come back." The whole list stands at the end of [lanes/y-yard.md](lanes/y-yard.md); some of it is mended since: look first at what is really left.

What it shall be: the garden before the castle. Somebody picks up a controller, has no goal, and half an hour later has not put it down. And an agent who opens its code finds how few lines each of these things takes.

## The place
- **One coherent, beautiful place instead of boxes with signs.** A small half-ruined castle in a garden by the lake: round tower, battlements, a gate, flags, ivy that is the climbing wall, a roof with eaves to hang from, a chimney that is the shaft, bell ropes, a pergola that is the monkey bars, a clothes pole that is the high bar, a water channel that is the slide, an aqueduct or a wall walk for beam and gap, a house with a real roof that opens when one enters. The engine makes castles and houses with an outside from plans of letters now (docs levels, "From outside"): use it, or m.… shapes of your own where the sizes of a station ask for it. What a station needs to work (heights, gaps, lengths: sizes.ts) stays true and tested; where it stands may change, and then lap, shows and tests go along.
- **One landmark that pulls**: seen from everywhere inside, with something on top that one wants to touch (a bell that the whole valley hears). The way up needs ten different moves, and no sign says so. The way down is the reward: under the cloth over the whole garden into the lake.
- **Three lines in which one thing leads to the next** without touching the ground: rope, bars, high bar, rail, roof · hill, chute, lip, a leap whose metres are shown, a second farther bell for who came fast · tower, zip line, dive.
- **The first ten seconds**: three seconds of flight over the garden, then the camera settles behind her on the blue track, sun behind her shoulder, arrows ahead, the landmark in the picture. The title shows the same place at its best.
- **Colours stay a language**: blue is for feet, yellow for hands, red pushes back.
- **Trees are for climbing** (a trunk is a pole up into the crown; she stands on top, leaves rustle and fall). In the engine, for every game with the skill `climb`: engine/world/plants.ts, char/gear.ts, motion/sets/climb.ts. Hands never take the top of a trunk's collider.
- The town behind the garden is a promise: either it is the best secret (one street, a tower to climb, one door that opens, somebody who lives there) or its gate stays shut. Land ends with something one can see.

## The signs
Fewer and lower: one for a group, never two within 3 m, none within 2 m of the middle of the track; one that comes between eye and hero fades, a post that is run into bends and swings back. Texts for the player and nobody else: "you", at most ten words, the keys of the device in hand; surprises are not explained. What a move says to agents (docs) and to players are two texts. "Show me" has a button of its own or appears only when one stands before the sign and holds nothing: the camera goes with the double, the buttons light up beside her as she presses them, then it swings back; any push of the stick ends it.

## What makes one stay
- **The lap is a round against oneself**: a chequered line across the track; stepping over it starts a small clock and the ghost of the best run (g.run); bells mark shaft, roof and hill; home is confetti and the time. Whoever leaves the track simply loses the clock.
- **An album**: every move done for the first time gives a stamp with its picture, name and how it goes (60 and more; the page of the pause menu shows what is still missing, without scolding). Bells rung, farthest leap, best lap are kept for the next visit. When the last bell has rung the big one answers, evening falls and the lamps go on.
- **Eight to twelve secrets** for the curious: on the wall, in a crown, on the lake's bed, behind the waterfall, under the lawn, on the roof of the town. Each answers with something to do or to see, never with a coin alone.
- **Toys that answer differently every time**: a ball to kick, head and carry with a goal; a swing to leap off; a see-saw that throws; a roundabout; a trampoline; a barrel to walk on. They are things a game can have in one call: if the engine lacks one, build it there, small.
- **Life that notices her**: the cat can be stroked and then follows, gulls fly up, ducks swim away in a row, butterflies, fish in the pond, somebody who runs the lap the other way and waves back.
- **A chain that is seen**: the names of moves joined into one line for as long as she flows, gone when she stands. No points.
- **A second player** joins by pressing a button and gets half the picture: race, tag, ball.
- **Sound**: everything that lasts has a running sound whose pitch and loudness go by speed (line, rail, chute, cloth, rope, belt, coals, wind); steps by surface; music that gains layers as she gets faster and higher, and rests when she rests.

## Limits
- main.ts stays short: it is what an agent copies (`./geco new my-game --from playground`). No move lives here; what a game would want too belongs into the engine, with a docs line.
- 60 pictures a second here, and on `--device phone --slow 4` no more late pictures than kart or climb; under 120 draws on low from every station, 200 on high. Things that never move are one thing per quarter of the garden; what is far away runs no rules.
- tests/motion-yard.test.mjs and the rule that every move has its place stay; the lap is run by script with keys, pad and thumbs, by five bodies, there and back.
- Look at it from every side by day and in the evening, at eye level and from above, on a phone both ways, in split screen. It has to be a place one would hang on the wall.

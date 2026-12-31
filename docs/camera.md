# Camera
> Controlled characters and vehicles get a good camera by themselves; `g.camera.follow(target, mode)` does the rest.

```ts
g.camera.follow(hero, 'third')
g.camera.follow(hero, { mode: 'iso', distance: 30, zoom: [16, 44], bounds: [-50, -50, 50, 50] })
g.camera.look([12, 8, 12], [0, 1, 0], 40)                                    // stand there, look at that, 40 degrees wide
```
| Mode | For | Notable options |
|---|---|---|
| third | action, adventure | `distance 5.2, height, pitch, shoulder: 0.6` over the shoulder, `turn: false` never comes round by itself |
| first | shooters, horror | `height` of the eyes, `fov 74` |
| top, iso | twin-stick, strategy, puzzles | `tall 11` metres seen from top to bottom (suits the hero, less on phones) or `distance`, `pitch, yaw`, `pan: true` lets the player drag it, `zoom: [near, far]`, `bounds` |
| side | side-scrollers | `tall` as above; looks ahead by speed (`lead 2.4`), stays calm in jumps up to `slack 1.9` m, `bounds: [left, bottom, right, top]` of what may be seen |
| rail | corridors, bends | `path: [[0, 0], [0, 40], [30, 60]]` the hero's way; behind it, or `from: 'left'` for a side-scroller round corners |
| chase | vehicles | widens with speed |
| group | several players on one screen | pass a list: `g.camera.follow(g.players.map((p) => p.entity!), 'group')`. Whatever is in it stays in the picture: a ball, a landmark behind the arena too |
| orbit | menus, showpieces | `spin 0.12` |
| fixed | from a corner, as in old horror games | stays, turns to the target. What a camera sees on a monitor: page `views` |

- **From behind** it goes by what comes next: small hops stay in the picture while the picture stays, a landing elsewhere is met before it, a long fall shows where it ends, a flight under a cloth the horizon, at a sprint it steps back, down a slope it looks down. Before a wall it has closed up; round the corner of a house it swings after him; where he stands in a corner it goes over the top, and only then round. What hides him for a blink may pass, a signboard as well as a shed; what stays it looks over. Whoever stops or strolls where something hides him is found again: over the top, from nearer, else from the side with more room, in one gentle move, and then the picture is still. It stays above grass and flowers; what is `body: 'none'` it takes for air. Whoever runs towards it gets more to see, and after a while it comes round: a stick that is held goes on meaning the same way meanwhile. By itself it turns on foot alone, never in the air, on a hold or in a skid, nor for whoever holds a mouse. A click of the right stick, X, the middle mouse button or two quick taps put it behind him, if the game has nothing else for them; `g.camera.recenter()` does it from code. Its numbers: `OPERATOR` in engine/render/behind.ts.
- **Feel**: `g.camera.shake(0.4)`, `punch(8)` widens for a moment, `kick(0.02)` recoil, `lock(enemy)` keeps both in view, `cut()` jumps instead of gliding, `lag` how tightly it follows.
- **Seen from above or from the side** heroes and bosses (`tag: 'boss'`) stand out by themselves: a soft edge of light, or of shade on pale ground, where their colours are close to those around them, and behind a wall their player sees them as a pale shape. No rings or lamps needed for that.
- **Parts of a level**: `g.camera.hint({ at: [40, 3, 0], r: 8, distance: 20, look: gate, share: 0.4 })` changes the view while the hero is there: `distance height pitch yaw fov`, or towards something. It glides there and back; whoever holds the stick meanwhile goes on the way he went. `yaw: [0, Math.PI]` suits a lane with two ends, and of two places that overlap the later one counts.
- **Changing**: `follow` with another mode glides over (`blend: 0.7` seconds, 0 cuts).
- **Cutscenes**: `await g.camera.shot(from, to, lookFrom, lookTo, seconds)` (docs: story). An entrance: `await g.camera.portrait(boss, { seconds: 3 })` films a face, or the whole of anything big, from a free place in front of it, without walls or ceilings between.
- **The first seconds**: `g.camera.arrive([[36, 15, -31], [12, 10, -33], [-25, 3, -19]], { look: tower, seconds: 3.6 })` flies in over the level and passes into the game's own view without a cut. Whoever presses anything is there at once.
- **Focus**: `g.render.pipeline.post.dof = 0.7` blurs what is nearer or farther than the target; `post.focus = 4` is sharp at four metres instead.
- **Split screen**: `players: { max: 2, split: true }`, then `player.camera` for each. With three, the free quarter: page `views`.
- **Left and right**: looking along +Z (yaw 0) +X is on the LEFT of the picture; `side` looks along -Z, there +X is on the right. Yaw grows to the left.
- **Your own**: call `g.camera.look(from, at, fov)` in `g.frame` every time; the title keeps such a camera too. With steering, and how far it sees: docs engine.
- **Relative steering** is done for you: `g.input.dir` is the stick turned by the camera.

# Camera
> Controlled characters and vehicles get a good camera by themselves; `g.camera.follow(target, mode)` does the rest.

```ts
g.camera.follow(hero, 'third')
g.camera.follow(hero, { mode: 'iso', distance: 30, zoom: [16, 44], bounds: [-50, -50, 50, 50] })
g.camera.look([12, 8, 12], [0, 1, 0], 40)                                    // stand there, look at that, 40 degrees wide
```
| Mode | For | Notable options |
|---|---|---|
| third | action, adventure | `distance 5.2, height, pitch, shoulder: 0.6` over the shoulder; stays out of walls |
| first | shooters, horror | `height` of the eyes, `fov 74` |
| top, iso | twin-stick, strategy, puzzles | `distance, pitch, yaw`, `pan: true` lets the player drag it, `zoom: [near, far]`, `bounds` |
| side | side-scrollers | looks ahead by speed (`lead 2.4`), stays calm in jumps up to `slack 1.9` m, `bounds: [left, bottom, right, top]` of what may be seen |
| rail | corridors, bends | `path: [[0, 0], [0, 40], [30, 60]]` the hero's way; behind it, or `from: 'left'` for a side-scroller round corners |
| chase | vehicles | widens with speed |
| group | several players on one screen | pass a list: `g.camera.follow(g.players.map((p) => p.entity!), 'group')` |
| orbit | menus, showpieces | `spin 0.12` |
| fixed | security cameras | stays, turns to the target |

- **Feel**: `g.camera.shake(0.4)`, `punch(8)` widens for a moment, `kick(0.02)` recoil, `lock(enemy)` keeps both in view, `cut()` jumps instead of gliding, `lag` how tightly it follows.
- **Parts of a level**: `g.camera.hint({ at: [40, 3, 0], r: 8, distance: 20, look: gate, share: 0.4 })` changes the view while the hero is there: `distance height pitch yaw fov`, or towards something. It glides there and back.
- **Changing**: `follow` with another mode glides over (`blend: 0.7` seconds, 0 cuts).
- **Cutscenes**: `await g.camera.shot(from, to, lookFrom, lookTo, seconds)` (docs: story).
- **Focus**: `g.render.pipeline.post.dof = 0.7` blurs what is nearer or farther than the target.
- **Split screen**: `players: { max: 2, split: true }`, then `player.camera` for each.
- **Your own**: after `g.camera.look(…)` the three.js camera is yours: `g.frame(() => { g.camera.three.position.lerp(…) })`.
- **Relative steering** is done for you: `g.input.dir` is the stick turned by the camera.

# Matches: rounds, points, sudden death, podium
> `g.match({ to: 3, round: (n, m) => m.place(spots, make) })` runs a party or versus game: countdown, who is still in, wins, rematch.

```ts
import { game } from 'geco'
const KINDS = ['panda', 'pig', 'penguin', 'frog'] as const
game({
  title: 'Tumble Top', look: 'candy', controls: ['dash', 'jump'], players: { max: 4, bots: true, online: true },
  menu: { picks: { animal: { label: 'Animal', items: KINDS.map((id) => ({ id, model: id })) } } },
  play(g) {
    g.sky({ time: 'afternoon' })
    let top = g.cylinder({ pos: [0, -1, 0], r: 9, h: 2, mat: '#ffd98a' })
    g.match({
      to: 3, seconds: 40,
      round(n, m) {
        top.scale.setScalar(1)
        m.place([[-5, -5], [5, 5], [5, -5], [-5, 5]], (p, at) => {
          const c = g.creature(p.data.animal ?? KINDS[p.index], { pos: at, physics: 'ball', mass: 60, control: p, camera: false })
          if (p.bot) g.bot(p, 'brawler', { skill: 0.4 + n * 0.1, middle: [0, 0] })
          return c
        })
        g.camera.follow(g.players.map((p) => p.entity!), 'group')
      },
      late: () => g.tween(top.scale, { x: 0.35, z: 0.35 }, 20),              // sudden death: the ground shrinks
    })
  },
})
```
## Blows and replays
```ts
g.update(() => { for (const p of g.players) if (m.running && p.entity?.alive && p.input.pressed('attack')) g.shove(p.entity, { power: 0.6 }) })
g.blow(foe, { from: me, power: 0.9, damage: 10 })                       // one blow; power 0..1 sets push, sound, dust, stop and shake together
g.replay.keep(4)                                                        // at the start of the scene; g.match does it by itself
await g.replay({ of: [ball, scorer], at: 1, seconds: 2.5 })             // a goal, a photo finish, a last kill, one second ago
```
- **The last blow of a round** is shown once more: `replay: 'last'` only for the one that wins the match, `false` never, or options of `g.replay`. Any button ends it (more than half of the people, if there are several). The rules go on meanwhile: hold your own ball and clocks while `g.replay.playing`.
- **Newcomers** are spared at first: computer players take turns, the first fall is forgiven, steps end at the edge. `gentle: false`, or a bot `skill` over 0.75, ends that.
- **Rings and names** in the players' colours, and effects that keep off the fighters, come by themselves (`marks: false`). So do cards, news, score and the winner's circle: draw none of your own.
- **A shove that is wound up, a pepper that makes fast for a while**: `g.abilities(c, { dash: { charge: 0.6, run: (_at, power) => … } })` and `who.power('Pepper', { seconds: 6, speed: 1.5 })`, page `abilities`. Computer players use them as well.

## Rules of your own: tag, hot potato, king of the hill
Nobody is ever out, points decide. They stand beside the names, with the time that is left:
```ts
const m = g.match({ to: 2, points: 40, seconds: 75, still: false, arena: true, round(n, m) { … } })      // 40 points, or the lead after 75 s
g.update((dt) => { if (m.running && s.holder) m.point(s.holder) })                                       // m.point(p, -5) takes some away
g.on('fell', (p, by) => m.point(p, -5))                                                                  // arena: true puts whoever falls back where they began
g.bot(p, 'brawler', { wants: (p) => s.holder === p ? { from: others(p) } : { to: s.gold, dash: true } })   // what a computer player is after just now
```
- With `wants` a brawler plays by your rules; edges, holes, arms and marks it knows. All by yourself: `g.bot(p, (p, pilot, dt) => p.input.set({ dir, press: ['dash'] }))`.
- In a script or a test `g.bot(g.player, …)` plays your seat too: a whole match in seconds.

## Rules
- **The arena** is whatever everybody stands on when the round begins, such as a `g.floor` of pieces that fall (docs arenas: floors, sweepers, hammers, ice). Whoever falls off or lands on something else is out (`die()` is called), and the game says who pushed them. Several parts, or not found? `arena: entity`, `{ at, r }`, `{ at, size: [w, d] }`, `false`.
- **Those who are out** drift over the fight as clouds and blow (`out: 'cloud'`, with more than two players), or `'ghost'`, `'bet'`, `false`.
- **A round always ends**: after `seconds` comes `late`, then a ring of fire closes in.
- **A round ends** when one player (or team) is left. Default for "still in" is a living entity; say it yourself with `still: (p) => p.data.lives > 0`.
- **Your own rule**: `m.end(player)`, or `m.end()` for a draw. `rounds: 5` plays exactly five; `to: 3` until someone has three.
- **Teams**: `team: (p) => p.index % 2 ? 'Blue' : 'Red'`: those of one team cannot hurt each other. Without it everybody fights everybody, with `g.shove` as with swords and guns; once blows cost health, it stands under the names at the top.
- `m.place` makes new bodies every round, so nothing has to be mended. Build the arena once, outside `round`, and only reset what changes. `g.floor` and `g.hazard` begin anew by themselves and wait for "Go!".
- `m.running` is false during the countdown: check it before your own clocks and hazards. `m.time`, `m.left`, `m.wins(p)`, `m.points(p)`.
- Events on `g`: `round` (n), `point` (player, points), `out` and `fell` (player, by), `roundover` (winner, n), `matchover` (winner).
- The end shows the winner in the round, then the result panel with "Again". `done: (winner) => …` replaces that: with `g.ceremony({ standings })`, for example, a podium for everybody (docs: racing).

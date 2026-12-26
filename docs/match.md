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
      },
      late: () => g.tween(top.scale, { x: 0.35, z: 0.35 }, 20),              // sudden death: the ground shrinks
    })
  },
})
```
## Minigames in turn: arenas and races
`g.race` called in `round` makes it a race of everybody who plays: the match counts it in, its places are those of the round, and all of it goes when the next one begins.
```ts
g.match({
  places: [5, 3, 2, 1], who: (p) => ({ kind: p.data.animal ?? KINDS[p.index] }),   // points for places: the most win, on a podium
  round(n, m) {
    if (n % 2 === 0) { g.race({ gates: [[-20, 24], [20, 24], [50, 0], [0, -24]], laps: 2 }); return }
    m.own(g.floor({ r: 8, crumble: true })); m.place([[-4, -4], [4, 4], [4, -4], [-4, 4]])
  },
})
```
- `who`: their bodies at the wheel, on the podium, and for `m.place(spots)` without a function, as balls that shove.
- `m.own(thing)` goes with the round. In a race whoever is behind in the match starts in front.
- `m.end([ada, bo])` ends a round with everybody by their place. A whole game: `examples/party`.

## Blows and replays
```ts
g.update(() => { for (const p of g.players) if (m.running && p.entity?.alive && p.input.pressed('attack')) g.shove(p.entity, { power: 0.6 }) })
g.blow(foe, { from: me, power: 0.9, damage: 10 })                       // one blow; power 0..1 sets push, sound, dust, stop and shake together
g.replay.keep(4)                                                        // at the start of the scene; g.match does it by itself
await g.replay({ of: [ball, scorer], at: 1, seconds: 2.5 })             // a goal, a photo finish, a last kill, one second ago
```
- **The last blow of a round** is shown once more: `replay: 'last'` only for the one that wins the match, `false` never, or options of `g.replay`. Any button ends it. The rules go on meanwhile: hold your own ball and clocks while `g.replay.playing`.
- **Newcomers** are spared at first: computer players take turns, the first fall is forgiven, steps end at the edge. `gentle: false`, or a bot `skill` over 0.75, ends that.
- **Rings and names** in the players' colours, and effects that keep off the fighters, come by themselves (`marks: false`). So do cards, news, score, a picture that keeps everybody in view, and the winner's circle: draw none of your own.
- **A shove that is wound up, a pepper that makes fast for a while**: docs abilities.

## Rules of your own: tag, hot potato, king of the hill
Nobody is ever out, points decide. They stand beside the names, with the time that is left:
```ts
const m = g.match({ to: 2, points: 40, seconds: 75, still: false, arena: true, round(n, m) { … } })      // 40 points, or the lead after 75 s
g.update((dt) => { if (m.running && s.holder) m.point(s.holder) })                                       // m.point(who, -5) takes some away
g.on('fell', (who, by) => m.point(who, -5))                                                              // arena: true puts whoever falls back where they began
g.bot(who, 'brawler', { wants: () => s.holder === who ? { from: others } : { to: s.gold, dash: true } })   // what a computer player is after just now
```
- With `wants` a brawler plays by your rules; edges, arms and marks it knows. All by yourself: `g.bot(who, () => who.input.set({ dir, press: ['dash'] }))`.
- `./geco play my-game --auto --seeds 1-8`: they play whole matches. How long, and is every seat as good? A whole game: `examples/piggy`.

## Rules
- **The arena** is whatever everybody stands on when the round begins, such as a `g.floor` of pieces that fall (docs: arenas). Whoever falls off, swims or lands on something else is out (`die()` is called), and the game says who pushed them. Several parts, or not found? `arena: entity`, `{ at, r }`, `{ at, size: [w, d] }`, `false`.
- **Those who are out** drift over the fight as clouds and blow (`out: 'cloud'`, with more than two players), or `'ghost'`, `'bet'`, `false`.
- **A round ends** when one player (or team) is left alive, or by `still: (p) => p.data.lives > 0`; or when you say so: `m.end(player)`, `m.end()` for a draw. After `seconds` comes `late`, then a ring of fire closes in. `rounds: 5` plays exactly five; `to: 3` until someone has three.
- **Teams**: `team: (p) => p.index % 2 ? 'Blue' : 'Red'`: those of one team cannot hurt each other. Once blows cost health, it stands below the names.
- `m.place` makes new bodies every round. Build the arena once, outside `round`; `g.floor` and `g.hazard` begin anew by themselves and wait for "Go!".
- `m.running` is false during the countdown: ask it before your own clocks and hazards. `m.time`, `m.left`, `m.wins(p)`, `m.points(p)`.
- Events on `g`: `round` (n), `point` (player, points), `out` and `fell` (player, by), `roundover` (winner, n), `matchover` (winner).
- The end shows the winner in the round, then the result panel with "Again", or with `places` the podium. `done: (winner) => …` replaces that.

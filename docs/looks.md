# Looks: the art direction in one word

```ts
game({ title: '…', look: 'storybook', play(g) { … } })
g.look('neon')                         // change it while playing
g.look('cinematic', { bloom: 0.7 })    // with small changes; also game({ post: { … } })
```
A look sets the film curve, colour grade, glow, contact shadows, rim light, haze and the interface theme together. It works with every hour and weather of `g.sky()`.

| look | for |
|---|---|
| `natural` | a safe, sunny start for anything outdoors |
| `storybook` | adventure, farming, cosy games: warm, soft, saturated |
| `cinematic` | action and drama: contrast, teal shadows, warm light |
| `toon` | brawlers and comics: bands of light and ink lines |
| `candy` | party, puzzle and casual games: bright and glossy |
| `diorama` | strategy and board games: a model with shallow focus |
| `neon` | night city, synthwave, arcade racing; wants `time: 'night'` |
| `horror` | dark, cold, grainy; light it with your own lamps |
| `noir` | black and white, hard contrast |
| `dusty` | westerns and wastelands: sun-bleached |
| `frost` | snow and mountains: pale and blue |
| `scifi` | labs and space: cool, clean, bright highlights |
| `dream` | calm or surreal: pastel haze and glow |
| `clay` | friendly builders: matte and soft |
| `retro` | big pixels, few colours |
| `blueprint` | white lines on blue: planning, tactics |

## Fine changes
`g.render.pipeline.post` holds every knob, live: `exposure`, `auto` (how much the eye adapts), `contrast`, `saturation`, `warmth` (-1..1), `bloom`, `bloomFrom`, `ao`, `rays` (sunbeams), `vignette`, `grain`, `fringe`, `ink`, `dof` + `focusRange`, `pixel`, `palette`, `fade`.
```ts
g.tween(g.render.pipeline.post, { saturation: 0.2, vignette: 0.7 }, 0.6)   // near death
g.update(() => { g.render.pipeline.post.rush = kart.speed / 60 })            // speed blur at the edges
```

## What makes it look good
- Light first: `time: 'golden'` with `storybook` or `cinematic` beats any amount of detail at noon.
- Things that glow need `mat: { color: '#111', glow: '#ff6a1a', power: 4 }`; from `power` 2 on they bloom.
- `diorama` blurs far things: use it with `top`, `iso` or `orbit` cameras, not with a horizon.
- Keep colours of the world a little muted, and the things that matter to the player bright.

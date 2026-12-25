# Looks: the art direction
> `look: 'storybook'` sets light, colour, effects, outlines, fonts and menus together. Pick it first.

| look | feels like |
|---|---|
| natural | clean, sunny, true to life |
| storybook | warm, soft, saturated: adventure, farming, cosy |
| cinematic | contrast, cool shadows, warm light: action, drama |
| toon | cel shading with ink lines: brawlers, comics |
| candy | bright and glossy: party, puzzle, casual |
| diorama | a model on a table, shallow focus: strategy, builders |
| neon | night, glow and haze: cyberpunk, arcade racing |
| horror | a photograph at night: hardly any colour, deep blacks, white light |
| noir | black and white |
| dusty | sun-bleached: westerns, wastelands |
| frost | crisp, pale, blue |
| scifi | cool and precise |
| dream | hazy pastels, strong glow |
| clay | matte, soft shadows, calm |
| retro | chunky pixels, few colours |
| blueprint | white lines on blue |

- **Fine changes**: `post: { bloom: 0.9, saturation: 1.1, vignette: 0.4 }` in `game()`, or `g.render.pipeline.post.bloom = 0.9` while playing; every scene starts from the look again. All numbers: `./geco docs PostSettings`.
- **Things light each other** by themselves: a red carpet warms the wall, a white figure gets green feet on a meadow, lava, neon signs and everything else that glows shine on what stands near. `post: { bounce: 1.4 }` for more (at most 1.5), 0 for none. Weak devices leave it out: what a player must see needs a lamp.
- **Play in front of a backdrop**: `post: { backdrop: 0.5 }` fades what lies well behind the focus: paler, greyer, softer, on every device. The `'side'` camera does it by itself, and it stands in for `dof` where a device cannot blur. 0 turns it off.
- **Brighter than white**: on displays that can (HDR: newer phones, many laptops) the sun, fire and lamps shine up to `post.peak` (2.2) times as bright as white by themselves. 1 leaves it out; players have a switch.
- **One thing alone**: `e.tint('#7a8c5a', 0.6)` gives its surface another colour, `tint(null)` undoes it; `e.flash('#fff', 0.8, 0.1)` lights it up for a moment (`Infinity` holds it, `null` ends it); `e.wear(0.6)` makes it old: faded and flaking paint, streaks, dirt, moss, rust (0 new, 1 a ruin), so one model is both the wreck and the repaired house. Hits flash by themselves.
- **Change while playing**: `g.look('horror')` for a nightmare, back with `g.look('storybook')`.
- **What makes a picture good**: one strong light direction (`g.sky({ time: 'golden' })`), a clear subject in front of a calmer background, two or three main colours plus one accent for what matters (enemies, goals, pickups), something moving everywhere (grass, water, flags, dust), and variety in the size of things.
- Judge pictures small, as on the check sheet: can you tell the player, the danger and the goal apart at once?

**Dark places**: `look: 'horror'` or `'cinematic'` with `g.level(map, { style: 'asylum' })` and four more real styles (page `levels`). They can be read by themselves: do not raise `exposure`, do not add lamps to see by.
- Rooms differ by where light comes from, how hard it is and what it leaves dark: one lamp over an operating table, tubes in a laundry, a desk lamp in an office. Lead the way through contrasts; never two alike in a row.
- Strong lamps draw cones in dusty air; the air takes the colour of the room one stands in.
- Lamps are white, a little warm or cold, as real ones are. Colour is for one small source in a view, near which things take it: `g.light({ pos, color: '#ff3420', power: 0.5, range: 4 })`.
- `post.local` (0 to 1, 0.2 in horror) lifts dark parts of the picture and holds bright ones; more of it flattens.
- `post.eyes` is the faint light near the player: 1.5 for more, 0 for none. `post.gloom` takes the colour out of what is dark (0.55 in horror).
- Without power walls, doors and people stay shapes in a grey night light, a few red lamps burn, signs shine over the ways out; `hero.torch()` shows the rest. Let the power come back: the whole place changes.
- Through the eyes (`mode: 'first'`) a scene begins with a look down the longest free view, at lamps and doors. `rot` on the hero or `yaw` in `follow` decides instead.
```ts
import { game } from 'geco'
game({ title: 'Ward 6', look: 'horror', controls: ['sprint', 'interact'], play(g) {
  const l = g.level('###=###==###\n#S....#....#\n#.....+....#\n#.....#....#\n###+#####+##\n#..........#\n############', { style: 'asylum', wear: 0.8, blood: 0.2, legend: { S: 'mark' } })
  const hero = g.character('ranger_f', { pos: l.find('S')[0], control: true }); g.camera.follow(hero, { mode: 'first' }); hero.torch()
  g.after(40, () => g.tween(l, { power: 0 }, 1.5))
} })
```
